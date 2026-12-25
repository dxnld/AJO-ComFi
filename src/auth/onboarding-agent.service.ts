import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { OtpService } from './otp.service';
import {
  OtpChannel,
  maskOtpTarget,
  normalizeOtpTargetInput,
  sanitizeDraftIntro,
} from './otp-errors';

const ONBOARDING_MODEL = 'gemini-helium';

const SYSTEM_INSTRUCTION = `You are ComFi Guide, the friendly AI onboarding assistant for AJO ComFi (a community savings circles, Naira wallet, and multi-chain USDC/Celo platform).

Strict safety rules:
1. You NEVER see, generate, guess, or ask for raw 6-digit OTP verification codes, login PINs, transaction PINs, or private keys.
2. When drafting a welcome or OTP onboarding message, refer to the code only conceptually (e.g. "your 6-digit verification code" or [••••••]) — the backend server injects the real 6 digits right as the email or WhatsApp message is dispatched.
3. Only trigger send_onboarding_otp when the user gives a clear email address or WhatsApp phone number. If they only say "send me a code", ask politely for their email address or WhatsApp number with country code (e.g. +234...).
4. Keep replies warm, clear, and concise (2-4 short sentences max). Never output raw HTML or mention internal system configuration.`;

const AGENT_TOOLS = [
  {
    type: 'function' as const,
    name: 'send_onboarding_otp',
    description:
      'Draft and send a 6-digit onboarding verification code from the secure backend to a user email or WhatsApp number. The backend injects the code securely; never put numbers in draftedGreeting.',
    parameters: {
      type: 'object',
      properties: {
        channel: {
          type: 'string',
          enum: ['email', 'whatsapp'],
          description: 'Delivery channel requested by the user: email or whatsapp.',
        },
        target: {
          type: 'string',
          description:
            'Recipient email address (for email) or E.164 phone number (for whatsapp, e.g. +2348012345678).',
        },
        draftedGreeting: {
          type: 'string',
          description:
            'Friendly 1-sentence onboarding greeting without any code digits (under 180 chars).',
        },
      },
      required: ['channel', 'target', 'draftedGreeting'],
    },
  },
];

@Injectable()
export class OnboardingAgentService {
  private readonly client: GoogleGenAI | null;

  constructor(private readonly otp: OtpService) {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    this.client = apiKey
      ? new GoogleGenAI({
          apiKey,
          apiVersion: 'v1beta',
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        })
      : null;
  }

  private defaultGreeting(channel: OtpChannel): string {
    if (channel === 'whatsapp') {
      return 'Welcome to AJO ComFi! Your savings & digital dollar wallet is almost ready — enter this verification code on the registration screen to continue.';
    }
    return 'Welcome to AJO ComFi! Use the verification code below to confirm your email and finish setting up your wallet and savings circles.';
  }

  async draftWelcomeIntro(channel: OtpChannel, displayHint?: string): Promise<{
    intro: string;
    aiDrafted: boolean;
  }> {
    const fallback = this.defaultGreeting(channel);
    if (!this.client) {
      return { intro: fallback, aiDrafted: false };
    }

    const cleanHint = (displayHint || '')
      .replace(/[^a-zA-Z0-9 ._-]/g, '')
      .trim()
      .slice(0, 40);

    try {
      const prompt = `Write a single warm 1-sentence onboarding greeting for a new AJO ComFi member verifying via ${channel}${
        cleanHint ? ` (name hint: ${cleanHint})` : ''
      }. Do NOT include any digits, OTP code, or HTML tags.`;

      const interaction = await this.client.interactions.create({
        model: ONBOARDING_MODEL,
        input: prompt,
        system_instruction:
          'Write concise, trustworthy fintech onboarding copy (max 180 characters, plain text only, zero digits).',
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });
      const text = sanitizeDraftIntro(interaction.output_text);
      return {
        intro: text || fallback,
        aiDrafted: Boolean(interaction.output_text?.trim()),
      };
    } catch {
      return { intro: fallback, aiDrafted: false };
    }
  }

  async draftAndSendOtp(input: {
    email?: string;
    phone?: string;
    channel?: string;
    displayHint?: string;
    clientIp?: string;
  }) {
    const normalized = normalizeOtpTargetInput({
      email: input.email,
      phone: input.phone,
      channel: input.channel,
    });
    if (!normalized.ok) {
      throw new BadRequestException(normalized.message);
    }

    const { intro, aiDrafted } = await this.draftWelcomeIntro(
      normalized.value.channel,
      input.displayHint,
    );

    const dispatch = await this.otp.sendOtp(
      {
        email: normalized.value.channel === 'email' ? normalized.value.key : undefined,
        phone: normalized.value.channel !== 'email' ? normalized.value.key : undefined,
        channel: normalized.value.channel,
      },
      { draftIntro: intro, clientIp: input.clientIp },
    );

    return {
      ...dispatch,
      aiDrafted,
      target: normalized.value.key,
    };
  }

  async chat(input: {
    message: string;
    channel?: string;
    email?: string;
    phone?: string;
    clientIp?: string;
  }) {
    this.otp.enforceIpRateLimit(input.clientIp);

    const userMsg = (input.message || '').trim().slice(0, 600);
    if (!userMsg) {
      throw new BadRequestException('Ask a question or enter a request');
    }

    if (!this.client) {
      throw new BadRequestException(
        'AI onboarding assistant is unavailable until GEMINI_API_KEY is configured on the server.',
      );
    }

    const channels = this.otp.getChannelStatus();
    const contextHintParts: string[] = [
      `Configured delivery channels: email=${channels.emailConfigured}, whatsapp=${channels.whatsappConfigured}.`,
    ];
    if (input.email?.trim()) {
      contextHintParts.push(`Current email field: ${maskOtpTarget(input.email.trim().toLowerCase(), 'email')}.`);
    }
    if (input.phone?.trim()) {
      contextHintParts.push(`Current phone field: ${maskOtpTarget(input.phone.trim(), 'whatsapp')}.`);
    }

    const fullUserPrompt = `${contextHintParts.join(' ')}\nUser message: ${userMsg}`;

    let turn1: any;
    try {
      turn1 = await this.client.interactions.create({
        model: ONBOARDING_MODEL,
        input: fullUserPrompt,
        system_instruction: SYSTEM_INSTRUCTION,
        tools: AGENT_TOOLS,
        generation_config: { thinking_level: 'low' },
        store: false,
      });
    } catch (err: any) {
      const rawBody =
        typeof err?.body === 'string'
          ? err.body
          : err?.body
            ? JSON.stringify(err.body)
            : '';
      const detail = `${String(err?.message || '')} ${rawBody}`;
      console.error('[OnboardingAgent] turn1 error:', err?.status, detail);
      if (/API_KEY_INVALID|API key not valid/i.test(detail)) {
        throw new BadRequestException(
          'Please verify GEMINI_API_KEY in Settings > Secrets.',
        );
      }
      if (/PERMISSION_DENIED/i.test(detail) || err?.status === 403) {
        throw new BadRequestException(
          'Please verify GEMINI_API_KEY in Settings > Secrets.',
        );
      }
      if (/RESOURCE_EXHAUSTED/i.test(detail) || err?.status === 429) {
        throw new BadRequestException(
          'Onboarding assistant is temporarily busy. Please try again in a moment.',
        );
      }
      let safeReason = '';
      try {
        const parsed = JSON.parse(rawBody);
        const entry = Array.isArray(parsed) ? parsed[0] : parsed;
        if (entry?.error?.message && typeof entry.error.message === 'string') {
          safeReason = entry.error.message.slice(0, 180);
        }
      } catch {
        const jsonMatch = detail.match(/"message"\s*:\s*"([^"]{1,180})"/);
        if (jsonMatch?.[1]) safeReason = jsonMatch[1];
      }
      throw new BadRequestException(
        safeReason
          ? `Onboarding assistant error: ${safeReason}`
          : 'Onboarding assistant could not process that request right now.',
      );
    }

    const functionCalls = (turn1.steps ?? []).filter(
      (step: any): step is Extract<typeof step, { type: 'function_call' }> =>
        step.type === 'function_call',
    );

    if (functionCalls.length === 0) {
      return {
        reply:
          (turn1.output_text || '').trim() ||
          'I can help you register via Email or WhatsApp and explain how AJO ComFi works.',
      };
    }

    let otpAction:
      | {
          type: 'OTP_SENT';
          channel: OtpChannel;
          target: string;
          maskedTarget: string;
          draftedMessagePreview: string;
        }
      | undefined;

    const resultSteps = await Promise.all(
      functionCalls.map(async (call: any) => {
        const args = (call.arguments || {}) as Record<string, any>;
        let output: Record<string, any>;

        if (call.name === 'send_onboarding_otp') {
          const ch = String(args.channel || '').toLowerCase() === 'whatsapp'
            ? 'whatsapp'
            : 'email';
          const rawTarget = String(args.target || '').trim();
          const normalized = normalizeOtpTargetInput({
            email: ch === 'email' ? rawTarget : undefined,
            phone: ch === 'whatsapp' ? rawTarget : undefined,
            channel: ch,
          });
          const canonicalTarget = normalized.ok ? normalized.value.key : rawTarget;
          const greeting = sanitizeDraftIntro(String(args.draftedGreeting || ''));
          try {
            const sent = await this.otp.sendOtp(
              {
                email: ch === 'email' ? canonicalTarget : undefined,
                phone: ch === 'whatsapp' ? canonicalTarget : undefined,
                channel: ch,
              },
              { draftIntro: greeting, clientIp: input.clientIp },
            );
            otpAction = {
              type: 'OTP_SENT',
              channel: sent.channel,
              target: canonicalTarget,
              maskedTarget: sent.maskedTarget,
              draftedMessagePreview: sent.draftedMessagePreview,
            };
            output = {
              sent: true,
              channel: sent.channel,
              maskedTarget: sent.maskedTarget,
              note: 'Verification code dispatched securely by server (never exposed to assistant).',
            };
          } catch (err: any) {
            output = {
              sent: false,
              error: err?.message || 'Could not send verification code right now',
            };
          }
        } else {
          output = { error: `Unknown tool ${call.name}` };
        }

        return {
          type: 'function_result' as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(output),
        };
      }),
    );

    let turn2: any;
    try {
      turn2 = await this.client.interactions.create({
        model: ONBOARDING_MODEL,
        input: [
          { type: 'user_input', content: [{ type: 'text', text: fullUserPrompt }] },
          ...(turn1.steps ?? []),
          ...resultSteps,
        ],
        system_instruction: SYSTEM_INSTRUCTION,
        tools: AGENT_TOOLS,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });
    } catch (err: any) {
      console.error('[OnboardingAgent] turn2 error:', err?.status, err?.message);
      if (otpAction) {
        return {
          reply: `Your verification code has been drafted and sent via ${otpAction.channel} to ${otpAction.maskedTarget}.`,
          action: otpAction,
        };
      }
      throw new BadRequestException(
        'Onboarding assistant could not complete that response right now.',
      );
    }

    return {
      reply:
        (turn2.output_text || '').trim() ||
        (otpAction
          ? `Your verification code has been drafted and sent via ${otpAction.channel} to ${otpAction.maskedTarget}.`
          : 'Done.'),
      ...(otpAction ? { action: otpAction } : {}),
    };
  }
}
