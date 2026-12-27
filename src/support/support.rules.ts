import { randomBytes } from 'crypto';

export const SUPPORT_CATEGORIES = [
  'Transfer',
  'Deposit',
  'Withdrawal',
  'Circle',
  'Loan',
  'Account',
  'Other',
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export interface SupportMessage {
  role: 'user' | 'care';
  text: string;
}

export interface SupportTicket {
  id: string;
  reference: string;
  userId: string;
  userName: string;
  userEmail: string | null;
  userPhone: string | null;
  category: SupportCategory;
  summary: string;
  transactionReference: string | null;
  amount: string | null;
  contact: string | null;
  status: 'WAITING_FOR_AGENT' | 'OPEN' | 'RESOLVED';
  transcript: SupportMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface CareTurnResult {
  reply: string;
  category: SupportCategory;
  summary: string;
  transactionReference: string | null;
  amount: string | null;
  contact: string | null;
  readyToHandoff: boolean;
}

export function generateTicketReference(): string {
  return `AJC-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export function sanitizeUserInput(value: unknown, maxLen = 600): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizeCategory(value: unknown): SupportCategory | null {
  if (typeof value !== 'string') return null;
  const lower = value.trim().toLowerCase();
  const match = SUPPORT_CATEGORIES.find((c) => c.toLowerCase() === lower);
  return match || null;
}

export function detectSupportCategory(text: string): SupportCategory {
  const lower = (text || '').toLowerCase();
  if (/\b(withdraw|withdrawal|payout|cash\s*out|bank\s*account)\b/.test(lower)) {
    return 'Withdrawal';
  }
  if (/\b(deposit|fund|funded|funding|paystack|top\s*up|credit|missing\s*money|not\s*reflected)\b/.test(lower)) {
    return 'Deposit';
  }
  if (/\b(transfer|sent|send|recipient|receiver|wrong\s*account)\b/.test(lower)) {
    return 'Transfer';
  }
  if (/\b(circle|ajo|group|contribution|cycle|member|slot|rotation)\b/.test(lower)) {
    return 'Circle';
  }
  if (/\b(loan|lend|lending|borrow|repay|repayment|interest)\b/.test(lower)) {
    return 'Loan';
  }
  if (/\b(login|log\s*in|sign\s*in|pin|otp|code|email|phone|kyc|bvn|nin|verify|verification|account|tier)\b/.test(lower)) {
    return 'Account';
  }
  return 'Other';
}

export function extractTransactionReference(text: string): string | null {
  if (!text) return null;
  const match = text.match(
    /\b(?:REF|AJO|AJC|PSK|TX|TXN|PAY|WD|DEP)(?=[-_A-Z0-9]*[-_\d])[-_A-Z0-9]{3,28}\b/i,
  );
  if (match) return match[0].toUpperCase();
  const labelled = text.match(
    /\b(?:ref|reference|tx|txn|id)\s*[:#]?\s*([A-Z0-9](?=[A-Z0-9_-]*[-_\d])[A-Z0-9_-]{3,28})\b/i,
  );
  return labelled ? labelled[1].toUpperCase() : null;
}

export function extractAmount(text: string): string | null {
  if (!text) return null;
  const match = text.match(
    /(?:₦|\$|€|£|NGN\s*|GHS\s*|USD\s*|KES\s*|ZAR\s*|XOF\s*|N(?=\d))\s*\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\b\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?\s*(?:naira|ngn|ghs|cedis?|usd|dollars?|kes|zar)\b|\b\d{3,}(?:\.\d{1,2})?\s*(?:naira|ngn|ghs|cedis?|usd|dollars?|kes|zar)\b/i,
  );
  return match ? match[0].replace(/\s+/g, ' ').trim() : null;
}

export function extractContact(text: string): string | null {
  if (!text) return null;
  const email = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (email) return email[0].toLowerCase();
  const phone = text.match(/\+?\d[\d\s-]{8,16}\d/);
  if (phone) return phone[0].replace(/\s+/g, '');
  return null;
}

const DISALLOWED_SELF_REF =
  /\b(i am an? ai|i'm an? ai|as an? ai|artificial intelligence|language model|large language model|llm|gemini|openai|chatgpt|chatbot|virtual assistant|automated assistant|i am a bot|i'm a bot|just a bot|automated system)\b/i;

const SENSITIVE_REQUEST =
  /\b(send|share|give|tell|type|enter|provide|reply with)\b[^.?!]{0,45}\b(pin|otp|one[- ]time code|verification code|password|passcode|private key|seed phrase|cvv|card number|bvn|nin)\b/i;

export function sanitizeCareReply(raw: string, fallback: string): string {
  const cleaned = (raw || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return fallback;
  if (DISALLOWED_SELF_REF.test(cleaned)) return fallback;
  if (SENSITIVE_REQUEST.test(cleaned)) {
    return 'Thanks for sharing that. For your security, please never send your PIN, OTP, or password here. Could you share what happened and any transaction reference instead?';
  }
  return cleaned.slice(0, 420);
}

export function userAskedForHuman(text: string): boolean {
  const lower = (text || '').toLowerCase();
  return /\b(human|real person|agent|representative|staff|someone|customer care|connect me|join|talk to|speak to|log (?:my |the )?complaint|submit)\b/.test(
    lower,
  );
}

export function summarizeTranscript(messages: SupportMessage[]): string {
  const userText = messages
    .filter((m) => m.role === 'user')
    .map((m) => m.text)
    .join(' | ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!userText) return 'General support request';
  return userText.slice(0, 260);
}

export function buildFallbackCareTurn(
  messages: SupportMessage[],
  defaults: {
    userEmail?: string | null;
    userPhone?: string | null;
    initialReference?: string | null;
  } = {},
): CareTurnResult {
  const userMessages = messages.filter((m) => m.role === 'user');
  const combined = userMessages.map((m) => m.text).join(' ');
  const lastText = userMessages[userMessages.length - 1]?.text || '';
  const category = detectSupportCategory(combined);
  const transactionReference =
    extractTransactionReference(combined) ||
    (defaults.initialReference
      ? sanitizeUserInput(defaults.initialReference, 40).toUpperCase()
      : null);
  const amount = extractAmount(combined);
  const contact =
    extractContact(combined) || defaults.userEmail || defaults.userPhone || null;
  const summary = summarizeTranscript(messages);
  const moneyCategory =
    category === 'Transfer' ||
    category === 'Deposit' ||
    category === 'Withdrawal' ||
    category === 'Loan';

  if (userMessages.length <= 1) {
    if (lastText.length < 18 && !moneyCategory) {
      return {
        reply:
          'Sure, I can help with that. Please tell me briefly what happened so I can log your complaint properly.',
        category,
        summary,
        transactionReference,
        amount,
        contact,
        readyToHandoff: false,
      };
    }

    if (moneyCategory && !transactionReference && !amount) {
      return {
        reply:
          'Sorry about that. What was the amount, and do you have a transaction reference or date for it?',
        category,
        summary,
        transactionReference,
        amount,
        contact,
        readyToHandoff: false,
      };
    }

    if (userAskedForHuman(lastText) && lastText.length >= 25) {
      return {
        reply:
          'Got it — I have enough to log your complaint. Tap "Join Customer Care" below and a team member will take it from here.',
        category,
        summary,
        transactionReference,
        amount,
        contact,
        readyToHandoff: true,
      };
    }

    if (transactionReference && amount) {
      return {
        reply:
          'Thanks, I have those details. Is there anything else our team should know, or are you ready for me to connect you to Customer Care?',
        category,
        summary,
        transactionReference,
        amount,
        contact,
        readyToHandoff: true,
      };
    }

    return {
      reply:
        'Thanks for letting us know. Could you share any extra detail like the date, amount, or reference number so our team can check it faster?',
      category,
      summary,
      transactionReference,
      amount,
      contact,
      readyToHandoff: false,
    };
  }

  if (userMessages.length === 2 && !userAskedForHuman(lastText) && !contact) {
    return {
      reply:
        'Thank you. What is the best email address or phone number for Customer Care to follow up with you?',
      category,
      summary,
      transactionReference,
      amount,
      contact,
      readyToHandoff: false,
    };
  }

  return {
    reply:
      'Thank you, I have everything needed to log your complaint. Tap "Join Customer Care" below and an available representative will pick it up shortly.',
    category,
    summary,
    transactionReference,
    amount,
    contact,
    readyToHandoff: true,
  };
}
