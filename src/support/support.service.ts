import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { PrismaService } from '../prisma.service';
import {
  CareTurnResult,
  SupportCategory,
  SupportMessage,
  SupportTicket,
  buildFallbackCareTurn,
  detectSupportCategory,
  extractAmount,
  extractContact,
  extractTransactionReference,
  generateTicketReference,
  normalizeCategory,
  sanitizeCareReply,
  sanitizeUserInput,
  summarizeTranscript,
} from './support.rules';
import { escapeHtml, sanitizeSecretEnv } from '../auth/otp-errors';

const CARE_MODEL = 'gemini-helium';
const MAX_MESSAGES = 20;

const CARE_SYSTEM_INSTRUCTION = `You are a helpful, calm, human Customer Care agent for AJO ComFi (a savings circles, wallet, and lending app).

Strict rules:
1. NEVER say, hint, or admit that you are AI, a bot, a language model, automated, or virtual. Speak naturally as a member of AJO ComFi Customer Care.
2. Keep replies warm, simple, and short (1-2 sentences max).
3. Ask ONLY one simple question at a time to collect the complaint details needed before joining the user to an available representative:
   - What happened
   - Amount, date, circle name, or transaction reference (if relevant)
   - Best email or phone number (only if not already known)
4. NEVER ask for PINs, OTP verification codes, passwords, BVN, NIN, CVV, full card numbers, or private keys.
5. Once you have enough details to log the complaint (usually after 2-3 user messages, or immediately if the user gives clear details or asks to speak to someone), set readyToHandoff to true and let them know they can tap "Join Customer Care" to log the complaint and connect with a team member.
6. Return ONLY valid JSON with these exact keys:
{"reply":"string","category":"Transfer|Deposit|Withdrawal|Circle|Loan|Account|Other","summary":"short 1-sentence complaint summary","transactionReference":"string or null","amount":"string or null","contact":"string or null","readyToHandoff":boolean}`;

const CARE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    category: {
      type: 'string',
      enum: [
        'Transfer',
        'Deposit',
        'Withdrawal',
        'Circle',
        'Loan',
        'Account',
        'Other',
      ],
    },
    summary: { type: 'string' },
    transactionReference: { type: 'string' },
    amount: { type: 'string' },
    contact: { type: 'string' },
    readyToHandoff: { type: 'boolean' },
  },
  required: ['reply', 'category', 'summary', 'readyToHandoff'],
};

function formatGeminiError(err: unknown): string {
  const e = err as any;
  const status = e?.statusCode ?? e?.status ?? '';
  let detail = '';
  const body = e?.body;
  if (typeof body === 'string' && body.trim()) {
    try {
      const parsed = JSON.parse(body);
      const entry = Array.isArray(parsed) ? parsed[0] : parsed;
      if (typeof entry?.error?.message === 'string') {
        detail = entry.error.message;
      } else if (typeof entry?.message === 'string') {
        detail = entry.message;
      }
    } catch {
      detail = body.slice(0, 220);
    }
  }
  if (!detail && typeof e?.message === 'string') {
    detail = e.message.replace(/\{[\s\S]*"httpMeta"[\s\S]*\}/g, '').trim();
  }
  const safe = (detail || 'request failed')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]')
    .replace(/__AIST[0-9A-Za-z_-]{10,}/g, '[redacted]')
    .slice(0, 220);
  return status ? `${status} ${safe}` : safe;
}

@Injectable()
export class SupportService {
  private readonly logger = new Logger(SupportService.name);
  private cachedKey = '';
  private cachedClient: GoogleGenAI | null = null;
  private readonly ticketsByUser = new Map<string, SupportTicket[]>();

  constructor(private readonly prisma: PrismaService) {}

  private getClient(): GoogleGenAI | null {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) return null;
    if (this.cachedClient && this.cachedKey === apiKey) {
      return this.cachedClient;
    }
    this.cachedKey = apiKey;
    this.cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    return this.cachedClient;
  }

  private normalizeMessages(raw: unknown): SupportMessage[] {
    if (!Array.isArray(raw)) return [];
    const cleaned: SupportMessage[] = [];
    for (const item of raw.slice(-MAX_MESSAGES)) {
      if (!item || typeof item !== 'object') continue;
      const role = (item as any).role === 'care' ? 'care' : 'user';
      const text = sanitizeUserInput((item as any).text, 600);
      if (!text) continue;
      cleaned.push({ role, text });
    }
    return cleaned;
  }

  private parseJsonTurn(raw: string): Partial<CareTurnResult> | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : trimmed;
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    try {
      const parsed = JSON.parse(candidate.slice(start, end + 1));
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async handleChat(
    userId: string,
    body: { messages?: unknown; initialReference?: unknown },
  ): Promise<CareTurnResult> {
    const messages = this.normalizeMessages(body?.messages);
    if (!messages.some((m) => m.role === 'user')) {
      throw new BadRequestException('Please describe your issue first.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { displayName: true, username: true, email: true, phone: true },
    });

    const initialRef = sanitizeUserInput(body?.initialReference, 40) || null;
    const fallback = buildFallbackCareTurn(messages, {
      userEmail: user?.email || null,
      userPhone: user?.phone || null,
      initialReference: initialRef,
    });

    const client = this.getClient();
    if (!client) {
      return fallback;
    }

    const transcriptText = messages
      .map((m) => `${m.role === 'user' ? 'User' : 'Care'}: ${m.text}`)
      .join('\n');

    const contextLine = [
      user?.displayName ? `Customer first name: ${user.displayName.split(' ')[0]}` : null,
      user?.email ? `Email on file: ${user.email}` : null,
      user?.phone ? `Phone on file: ${user.phone}` : null,
      initialRef ? `Transaction reference linked from receipt: ${initialRef}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await client.interactions.create({
        model: CARE_MODEL,
        input: `${contextLine ? `${contextLine}\n\n` : ''}Conversation:\n${transcriptText}`,
        system_instruction: CARE_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CARE_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const parsed = this.parseJsonTurn(interaction.output_text || '');
      if (!parsed) return fallback;

      const reply = sanitizeCareReply(
        typeof parsed.reply === 'string' ? parsed.reply : '',
        fallback.reply,
      );
      const category: SupportCategory =
        normalizeCategory(parsed.category) || fallback.category;
      const summary =
        sanitizeUserInput(parsed.summary, 260) || fallback.summary;
      const transactionReference =
        sanitizeUserInput(parsed.transactionReference, 40) ||
        fallback.transactionReference;
      const amount = sanitizeUserInput(parsed.amount, 40) || fallback.amount;
      const contact =
        sanitizeUserInput(parsed.contact, 120) || fallback.contact;
      const readyToHandoff =
        typeof parsed.readyToHandoff === 'boolean'
          ? parsed.readyToHandoff
          : fallback.readyToHandoff;

      return {
        reply,
        category,
        summary,
        transactionReference:
          transactionReference && transactionReference.toLowerCase() !== 'null'
            ? transactionReference.toUpperCase()
            : null,
        amount:
          amount && amount.toLowerCase() !== 'null' ? amount : null,
        contact:
          contact && contact.toLowerCase() !== 'null' ? contact : null,
        readyToHandoff,
      };
    } catch (err) {
      this.logger.warn(
        `Customer Care intake fallback used: ${formatGeminiError(err)}`,
      );
      return fallback;
    }
  }

  async createTicket(
    userId: string,
    body: {
      category?: unknown;
      summary?: unknown;
      transactionReference?: unknown;
      amount?: unknown;
      contact?: unknown;
      transcript?: unknown;
    },
  ): Promise<SupportTicket> {
    const transcript = this.normalizeMessages(body?.transcript);
    const rawSummary = sanitizeUserInput(body?.summary, 400);
    const summary = rawSummary || summarizeTranscript(transcript);
    if (!summary || summary === 'General support request' && transcript.length === 0) {
      throw new BadRequestException('Please share a brief note about your complaint.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { displayName: true, username: true, email: true, phone: true },
    });

    const combined = `${summary} ${transcript
      .filter((m) => m.role === 'user')
      .map((m) => m.text)
      .join(' ')}`;

    const category =
      normalizeCategory(body?.category) || detectSupportCategory(combined);
    const transactionReference =
      sanitizeUserInput(body?.transactionReference, 40).toUpperCase() ||
      extractTransactionReference(combined);
    const amount =
      sanitizeUserInput(body?.amount, 40) || extractAmount(combined);
    const contact =
      sanitizeUserInput(body?.contact, 120) ||
      extractContact(combined) ||
      user?.email ||
      user?.phone ||
      null;

    const now = new Date().toISOString();
    const reference = generateTicketReference();
    const ticket: SupportTicket = {
      id: reference,
      reference,
      userId,
      userName: user?.displayName || user?.username || 'AJO Member',
      userEmail: user?.email || null,
      userPhone: user?.phone || null,
      category,
      summary,
      transactionReference: transactionReference || null,
      amount: amount || null,
      contact,
      status: 'WAITING_FOR_AGENT',
      transcript,
      createdAt: now,
      updatedAt: now,
    };

    const existing = this.ticketsByUser.get(userId) || [];
    this.ticketsByUser.set(userId, [ticket, ...existing].slice(0, 50));

    try {
      const refSuffix = ticket.transactionReference
        ? ` · Ref: ${ticket.transactionReference}`
        : '';
      await this.prisma.notification.create({
        data: {
          userId,
          title: `Support ticket ${ticket.reference}`,
          body: `${ticket.category}: ${ticket.summary.slice(0, 180)}${refSuffix}. Our Customer Care team will reach out shortly.`,
        },
      });
    } catch (err) {
      this.logger.warn(
        `Could not save support notification for ${ticket.reference}: ${(err as Error)?.message || 'error'}`,
      );
    }

    this.logger.log(
      `New Customer Care ticket ${ticket.reference} (${ticket.category}) for user ${userId}`,
    );

    await this.sendTicketToAjo(ticket, user?.username || null);

    return ticket;
  }

  async sendTicketToAjo(
    ticket: SupportTicket,
    username: string | null,
  ): Promise<boolean> {
    const toEmail = sanitizeSecretEnv(
      process.env.SUPPORT_EMAIL || process.env.AJO_SUPPORT_EMAIL,
    );
    const resendKey = sanitizeSecretEnv(process.env.RESEND_API_KEY);
    const fromEmail =
      sanitizeSecretEnv(process.env.RESEND_FROM) ||
      'AJO ComFi <onboarding@resend.dev>';

    if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
      this.logger.warn(
        `Ticket ${ticket.reference} saved in app; set SUPPORT_EMAIL in Settings > Secrets to receive complaint emails.`,
      );
      return false;
    }

    if (!resendKey) {
      this.logger.warn(
        `Ticket ${ticket.reference} saved in app; RESEND_API_KEY is missing so support email was skipped.`,
      );
      return false;
    }

    const transcriptRows =
      ticket.transcript.length > 0
        ? ticket.transcript
            .map((m) => {
              const label = m.role === 'user' ? 'Customer' : 'Care Intake';
              return `<p style="margin:6px 0"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(m.text)}</p>`;
            })
            .join('')
        : '<p style="margin:6px 0;color:#666">No chat transcript attached.</p>';

    const transcriptText =
      ticket.transcript.length > 0
        ? ticket.transcript
            .map((m) => `${m.role === 'user' ? 'Customer' : 'Care Intake'}: ${m.text}`)
            .join('\n')
        : 'No chat transcript attached.';

    const replyTo =
      ticket.contact && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ticket.contact)
        ? ticket.contact
        : ticket.userEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ticket.userEmail)
          ? ticket.userEmail
          : undefined;

    const subject = `[AJO Complaint ${ticket.reference}] ${ticket.category}${
      ticket.amount ? ` · ${ticket.amount}` : ''
    }`;

    const html = `<div style="font-family:system-ui,-apple-system,sans-serif;line-height:1.5;color:#111;max-width:640px">
      <h2 style="margin:0 0 12px">New AJO ComFi Complaint Ticket</h2>
      <table style="border-collapse:collapse;width:100%;font-size:14px;margin-bottom:16px">
        <tr><td style="padding:4px 8px;color:#555">Ticket Ref</td><td style="padding:4px 8px"><strong>${escapeHtml(ticket.reference)}</strong></td></tr>
        <tr><td style="padding:4px 8px;color:#555">Category</td><td style="padding:4px 8px">${escapeHtml(ticket.category)}</td></tr>
        <tr><td style="padding:4px 8px;color:#555">Summary</td><td style="padding:4px 8px">${escapeHtml(ticket.summary)}</td></tr>
        <tr><td style="padding:4px 8px;color:#555">Transaction Ref</td><td style="padding:4px 8px">${escapeHtml(ticket.transactionReference || '—')}</td></tr>
        <tr><td style="padding:4px 8px;color:#555">Amount</td><td style="padding:4px 8px">${escapeHtml(ticket.amount || '—')}</td></tr>
        <tr><td style="padding:4px 8px;color:#555">Member</td><td style="padding:4px 8px">${escapeHtml(ticket.userName)}${username ? ` (@${escapeHtml(username)})` : ''}</td></tr>
        <tr><td style="padding:4px 8px;color:#555">User ID</td><td style="padding:4px 8px">${escapeHtml(ticket.userId)}</td></tr>
        <tr><td style="padding:4px 8px;color:#555">Account Email</td><td style="padding:4px 8px">${escapeHtml(ticket.userEmail || '—')}</td></tr>
        <tr><td style="padding:4px 8px;color:#555">Account Phone</td><td style="padding:4px 8px">${escapeHtml(ticket.userPhone || '—')}</td></tr>
        <tr><td style="padding:4px 8px;color:#555">Preferred Contact</td><td style="padding:4px 8px">${escapeHtml(ticket.contact || '—')}</td></tr>
        <tr><td style="padding:4px 8px;color:#555">Submitted At</td><td style="padding:4px 8px">${escapeHtml(ticket.createdAt)}</td></tr>
      </table>
      <h3 style="margin:16px 0 8px;font-size:15px">Conversation</h3>
      <div style="background:#f6f7f9;padding:12px;border-radius:8px;font-size:13px">${transcriptRows}</div>
    </div>`;

    const text = [
      `New AJO ComFi Complaint Ticket`,
      `Ticket Ref: ${ticket.reference}`,
      `Category: ${ticket.category}`,
      `Summary: ${ticket.summary}`,
      `Transaction Ref: ${ticket.transactionReference || '—'}`,
      `Amount: ${ticket.amount || '—'}`,
      `Member: ${ticket.userName}${username ? ` (@${username})` : ''}`,
      `User ID: ${ticket.userId}`,
      `Account Email: ${ticket.userEmail || '—'}`,
      `Account Phone: ${ticket.userPhone || '—'}`,
      `Preferred Contact: ${ticket.contact || '—'}`,
      `Submitted At: ${ticket.createdAt}`,
      ``,
      `Conversation:`,
      transcriptText,
    ].join('\n');

    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          ...(replyTo ? { reply_to: replyTo } : {}),
          subject,
          html,
          text,
        }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as
          | { message?: string }
          | null;
        this.logger.warn(
          `Could not email complaint ticket ${ticket.reference} (${res.status}): ${String(
            errBody?.message || 'provider rejected request',
          ).slice(0, 180)}`,
        );
        return false;
      }
      this.logger.log(`Complaint ticket ${ticket.reference} sent to AJO support inbox.`);
      return true;
    } catch (err) {
      this.logger.warn(
        `Could not email complaint ticket ${ticket.reference}: ${formatGeminiError(err)}`,
      );
      return false;
    }
  }

  async listTickets(userId: string): Promise<SupportTicket[]> {
    const inMemory = this.ticketsByUser.get(userId) || [];
    const seen = new Set(inMemory.map((t) => t.reference));

    try {
      const rows = await this.prisma.notification.findMany({
        where: {
          userId,
          title: { contains: 'Support ticket AJC-' },
        },
        orderBy: { createdAt: 'desc' },
        take: 25,
      });

      const restored: SupportTicket[] = [];
      for (const row of rows) {
        const refMatch = row.title.match(/AJC-[A-Z0-9]{6}/);
        const reference = refMatch ? refMatch[0] : row.id;
        if (seen.has(reference)) continue;
        const colonIdx = row.body.indexOf(':');
        const category =
          colonIdx > 0
            ? normalizeCategory(row.body.slice(0, colonIdx)) || 'Other'
            : 'Other';
        const cleanedSummary = (colonIdx > 0 ? row.body.slice(colonIdx + 1) : row.body)
          .replace(/\. Our Customer Care team will reach out shortly\.?$/i, '')
          .trim();
        restored.push({
          id: reference,
          reference,
          userId,
          userName: 'You',
          userEmail: null,
          userPhone: null,
          category,
          summary: cleanedSummary,
          transactionReference: extractTransactionReference(row.body),
          amount: extractAmount(row.body),
          contact: null,
          status: 'WAITING_FOR_AGENT',
          transcript: [],
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.createdAt.toISOString(),
        });
      }
      return [...inMemory, ...restored].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      );
    } catch {
      return inMemory;
    }
  }
}
