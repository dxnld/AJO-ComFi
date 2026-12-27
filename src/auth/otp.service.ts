import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma.service';
import {
  OtpChannel,
  buildMaskedDraftPreview,
  escapeHtml,
  formatResendOtpError,
  formatTermiiEmailOtpError,
  formatWhatsAppOtpError,
  maskOtpTarget,
  normalizeOtpTargetInput,
  normalizeTermiiBaseUrl,
  sanitizeDraftIntro,
  sanitizeSecretEnv,
} from './otp-errors';

export const OTP_RESEND_COOLDOWN_MS = 60_000;
export const OTP_HOURLY_TARGET_LIMIT = 5;
export const OTP_IP_WINDOW_MS = 10 * 60_000;
export const OTP_IP_LIMIT = 20;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_EXPIRY_MS = 5 * 60_000;

@Injectable()
export class OtpService {
  private readonly fallbackSecret = randomBytes(32).toString('hex');
  private readonly attemptsByOtpId = new Map<string, number>();
  private readonly ipHits = new Map<string, number[]>();

  constructor(private prisma: PrismaService) {}

  private getOtpSecret(): string {
    return (
      (process.env.OTP_SECRET || '').trim() ||
      (process.env.JWT_SECRET || '').trim() ||
      this.fallbackSecret
    );
  }

  hashOtpCode(targetKey: string, rawCode: string): string {
    return createHmac('sha256', this.getOtpSecret())
      .update(`${targetKey}:${rawCode}`)
      .digest('hex');
  }

  verifyOtpHash(targetKey: string, rawCode: string, storedHex: string): boolean {
    if (!/^\d{6}$/.test(rawCode) || !/^[0-9a-f]{64}$/i.test(storedHex)) {
      return false;
    }
    const expectedHex = this.hashOtpCode(targetKey, rawCode);
    const a = Buffer.from(expectedHex, 'hex');
    const b = Buffer.from(storedHex, 'hex');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  enforceIpRateLimit(clientIp?: string) {
    const ip = (clientIp || '').trim();
    if (!ip) return;
    const now = Date.now();
    const cutoff = now - OTP_IP_WINDOW_MS;

    if (this.ipHits.size > 5000) {
      for (const [k, list] of this.ipHits.entries()) {
        const recent = list.filter((ts) => ts > cutoff);
        if (recent.length === 0) this.ipHits.delete(k);
        else this.ipHits.set(k, recent);
      }
    }

    const recent = (this.ipHits.get(ip) || []).filter((ts) => ts > cutoff);
    if (recent.length >= OTP_IP_LIMIT) {
      throw new HttpException(
        'Too many verification requests from this connection. Please wait a few minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    recent.push(now);
    this.ipHits.set(ip, recent);
  }

  getChannelStatus() {
    const termiiKey = Boolean(sanitizeSecretEnv(process.env.TERMII_API_KEY));
    const termiiConfigRaw = sanitizeSecretEnv(process.env.TERMII_EMAIL_CONFIG_ID);
    const termiiEmailConfigFormat = !termiiConfigRaw
      ? 'missing'
      : /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            termiiConfigRaw,
          )
        ? 'uuid'
        : termiiConfigRaw.includes('@')
          ? 'email'
          : 'other';
    const termiiEmailConfigured =
      termiiKey &&
      Boolean(termiiConfigRaw) &&
      process.env.TERMII_EMAIL_ENABLED !== 'false';
    const resendConfigured = Boolean((process.env.RESEND_API_KEY || '').trim());
    const emailConfigured = termiiEmailConfigured || resendConfigured;
    const metaWaConfigured = Boolean(
      (process.env.WHATSAPP_ACCESS_TOKEN || '').trim() &&
        (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim(),
    );
    const termiiWaConfigured =
      termiiKey && process.env.TERMII_WHATSAPP_ENABLED === 'true';
    const whatsappConfigured = metaWaConfigured || termiiWaConfigured;
    const smsConfigured = termiiKey;
    const aiAssistantConfigured = Boolean(
      (process.env.GEMINI_API_KEY || '').trim(),
    );

    const resendFrom = (process.env.RESEND_FROM || 'AJO ComFi <onboarding@resend.dev>').trim();
    const resendUsingSandboxSender =
      resendConfigured && /onboarding@resend\.dev/i.test(resendFrom);

    return {
      emailConfigured,
      termiiEmailConfigured,
      termiiEmailConfigFormat,
      resendConfigured,
      resendUsingSandboxSender,
      whatsappConfigured,
      smsConfigured,
      aiAssistantConfigured,
    };
  }

  private normalizeTarget(
    target: string | { email?: string; phone?: string; channel?: string },
  ): {
    key: string;
    channel: OtpChannel;
  } {
    const res = normalizeOtpTargetInput(target);
    if (!res.ok) {
      throw new BadRequestException(res.message);
    }
    return res.value;
  }

  @Cron('0 3 * * *')
  async cleanupExpiredOtps() {
    try {
      const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
      await this.prisma.otp.deleteMany({
        where: { createdAt: { lt: cutoff } },
      });
    } catch {
      // ignore cleanup failures
    }
  }

  async sendOtp(
    target: string | { email?: string; phone?: string; channel?: string },
    opts?: { draftIntro?: string; clientIp?: string },
  ) {
    this.enforceIpRateLimit(opts?.clientIp);

    const { key, channel } =
      typeof target === 'string'
        ? this.normalizeTarget(
            target.includes('@') ? { email: target } : { phone: target },
          )
        : this.normalizeTarget(target);

    const now = Date.now();
    const oneHourAgo = new Date(now - 60 * 60 * 1000);

    const latest = await this.prisma.otp.findFirst({
      where: { phone: key },
      orderBy: { createdAt: 'desc' },
    });
    if (latest && now - new Date(latest.createdAt).getTime() < OTP_RESEND_COOLDOWN_MS) {
      throw new HttpException(
        'Please wait a minute before requesting another code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const recentRows = await this.prisma.otp.findMany({
      where: { phone: key, createdAt: { gte: oneHourAgo } },
      select: { id: true },
    });
    if (recentRows.length >= OTP_HOURLY_TARGET_LIMIT) {
      throw new HttpException(
        'Too many verification requests for this account. Please try again in an hour.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = String(randomInt(100000, 1000000));
    const hashedCode = this.hashOtpCode(key, code);
    const expiresAt = new Date(now + OTP_EXPIRY_MS);
    const safeIntro = sanitizeDraftIntro(opts?.draftIntro);
    const maskedTarget = maskOtpTarget(key, channel);
    const draftedMessagePreview = buildMaskedDraftPreview(
      safeIntro,
      channel,
      maskedTarget,
    );

    const created = await this.prisma.otp.create({
      data: { phone: key, code: hashedCode, expiresAt },
    });

    const rollbackUndelivered = async () => {
      await this.prisma.otp.delete({ where: { id: created.id } }).catch(() => {});
    };

    try {
      if (channel === 'email') {
        const termiiKey = sanitizeSecretEnv(process.env.TERMII_API_KEY);
        const termiiEmailConfigId = sanitizeSecretEnv(
          process.env.TERMII_EMAIL_CONFIG_ID,
        );
        const termiiEmailEnabled =
          Boolean(termiiKey && termiiEmailConfigId) &&
          process.env.TERMII_EMAIL_ENABLED !== 'false';
        const resendKey = (process.env.RESEND_API_KEY || '').trim();

        let termiiErrorMsg: string | null = null;
        if (termiiEmailEnabled) {
          if (termiiEmailConfigId.includes('@')) {
            console.warn(
              '[OtpService] TERMII_EMAIL_CONFIG_ID is set to an email address instead of a UUID.',
            );
            await rollbackUndelivered();
            throw new BadRequestException(
              'We could not send your verification code right now. Please try again shortly.',
            );
          }
          const baseUrl = normalizeTermiiBaseUrl(process.env.TERMII_BASE_URL);
          const termiiRes = await fetch(`${baseUrl}/api/email/otp/send`, {
            method: 'POST',
            signal: AbortSignal.timeout(10_000),
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              api_key: termiiKey,
              email_address: key,
              code,
              email_configuration_id: termiiEmailConfigId,
            }),
          });
          if (termiiRes.ok) {
            return {
              sent: true,
              channel: 'email' as const,
              maskedTarget,
              draftedMessagePreview,
            };
          }
          const errBody = (await termiiRes.json().catch(() => null)) as
            | { message?: string; error?: string }
            | null;
          termiiErrorMsg = formatTermiiEmailOtpError(termiiRes.status, errBody);
          console.warn(
            `[OtpService] Termii email OTP failed (${termiiRes.status}): ${termiiErrorMsg}`,
          );
          const resendFrom = (
            process.env.RESEND_FROM || 'AJO ComFi <onboarding@resend.dev>'
          ).trim();
          const resendIsSandbox = /onboarding@resend\.dev/i.test(resendFrom);
          if (!resendKey || resendIsSandbox) {
            await rollbackUndelivered();
            throw new BadRequestException(
              'We could not send your verification code right now. Please try again shortly.',
            );
          }
        }

        if (resendKey) {
          const escapedIntro = escapeHtml(safeIntro);
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            signal: AbortSignal.timeout(10_000),
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendKey}`,
            },
            body: JSON.stringify({
              from: process.env.RESEND_FROM || 'AJO ComFi <onboarding@resend.dev>',
              to: [key],
              subject: 'Your AJO ComFi verification code',
              html: `<div style="font-family:system-ui,-apple-system,sans-serif;line-height:1.5;color:#111"><p>${escapedIntro}</p><p style="margin:16px 0">Your AJO ComFi verification code is <strong style="font-size:20px;letter-spacing:3px">${code}</strong>.</p><p style="color:#555;font-size:13px">It expires in 5 minutes. Never share this code with anyone.</p></div>`,
              text: `${safeIntro}\n\nYour AJO ComFi verification code is ${code}. Valid for 5 minutes. Never share this code with anyone.`,
            }),
          });
          if (!res.ok) {
            const errBody = (await res.json().catch(() => null)) as
              | { message?: string; name?: string }
              | null;
            console.warn(
              `[OtpService] Resend email OTP failed (${res.status}): ${formatResendOtpError(res.status, errBody)}`,
            );
            await rollbackUndelivered();
            throw new BadRequestException(
              'We could not send your verification code right now. Please try again shortly.',
            );
          }
          return {
            sent: true,
            channel: 'email' as const,
            maskedTarget,
            draftedMessagePreview,
          };
        }
      } else if (channel === 'whatsapp') {
        const waToken = (process.env.WHATSAPP_ACCESS_TOKEN || '')
          .trim()
          .replace(/^['"]|['"]$/g, '')
          .replace(/^Bearer\s+/i, '')
          .trim();
        const waPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '')
          .trim()
          .replace(/^['"]|['"]$/g, '')
          .trim();
        const waRecipient = key.replace(/^\+/, '');

        if (waToken && waPhoneId) {
          const explicitTemplate = (
            process.env.WHATSAPP_OTP_TEMPLATE_NAME || ''
          ).trim();
          const useTextFallback =
            process.env.WHATSAPP_USE_TEXT_FALLBACK === 'true';
          const templateName = explicitTemplate || 'ajo_comfi_otp';
          const templateLang =
            (process.env.WHATSAPP_OTP_TEMPLATE_LANG || '').trim() || 'en_US';

          const textPayload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: waRecipient,
            type: 'text',
            text: {
              preview_url: false,
              body: `${safeIntro}\n\nYour AJO ComFi verification code is *${code}*. Valid for 5 minutes. Never share this code.`,
            },
          };

          const templatePayload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: waRecipient,
            type: 'template',
            template: {
              name: templateName,
              language: { code: templateLang },
              components: [
                {
                  type: 'body',
                  parameters: [{ type: 'text', text: code }],
                },
                {
                  type: 'button',
                  sub_type: 'url',
                  index: '0',
                  parameters: [{ type: 'text', text: code }],
                },
              ],
            },
          };

          const sendMeta = (body: Record<string, unknown>) =>
            fetch(
              `https://graph.facebook.com/v21.0/${encodeURIComponent(waPhoneId)}/messages`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${waToken}`,
                },
                body: JSON.stringify(body),
              },
            );

          let res = await sendMeta(
            useTextFallback ? textPayload : templatePayload,
          );
          let errBody: { error?: { message?: string; code?: number } } | null =
            null;

          if (!res.ok) {
            errBody = (await res.json().catch(() => null)) as {
              error?: { message?: string; code?: number };
            } | null;

            const templateMissing =
              !useTextFallback &&
              !explicitTemplate &&
              (errBody?.error?.code === 132001 ||
                /template name does not exist/i.test(
                  errBody?.error?.message || '',
                ));

            if (templateMissing) {
              res = await sendMeta(textPayload);
              errBody = res.ok
                ? null
                : ((await res.json().catch(() => null)) as {
                    error?: { message?: string; code?: number };
                  } | null);
            }
          }

          if (!res.ok) {
            const errCode = (errBody as any)?.error?.code;
            const metaExpired = res.status === 401 || errCode === 190;
            const termiiFallbackReady =
              Boolean((process.env.TERMII_API_KEY || '').trim()) &&
              process.env.TERMII_WHATSAPP_ENABLED === 'true';

            if (!(metaExpired && termiiFallbackReady)) {
              await rollbackUndelivered();
              throw new BadRequestException(
                formatWhatsAppOtpError(res.status, errBody),
              );
            }
          } else {
            return {
              sent: true,
              channel: 'whatsapp' as const,
              maskedTarget,
              draftedMessagePreview,
            };
          }
        }

        const termiiKey = (process.env.TERMII_API_KEY || '').trim();
        if (termiiKey && process.env.TERMII_WHATSAPP_ENABLED === 'true') {
          const res = await fetch('https://api.ng.termii.com/api/sms/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: waRecipient,
              from: process.env.TERMII_SENDER_ID || 'AjoComFi',
              sms: `${safeIntro}\n\nYour AJO ComFi verification code is ${code}. Valid for 5 minutes.`,
              type: 'plain',
              channel: 'whatsapp',
              api_key: termiiKey,
            }),
          });
          if (!res.ok) {
            const errBody = (await res.json().catch(() => null)) as
              | { message?: string }
              | null;
            await rollbackUndelivered();
            throw new BadRequestException(
              errBody?.message || 'Failed to send WhatsApp OTP',
            );
          }
          return {
            sent: true,
            channel: 'whatsapp' as const,
            maskedTarget,
            draftedMessagePreview,
          };
        }
      } else {
        const termiiKey = (process.env.TERMII_API_KEY || '').trim();
        if (termiiKey) {
          const res = await fetch('https://api.ng.termii.com/api/sms/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: key,
              from: process.env.TERMII_SENDER_ID || 'AjoComFi',
              sms: `${safeIntro} Your AJO ComFi verification code is ${code}. Valid for 5 minutes.`,
              type: 'plain',
              channel: 'generic',
              api_key: termiiKey,
            }),
          });
          if (!res.ok) {
            const errBody = (await res.json().catch(() => null)) as
              | { message?: string }
              | null;
            await rollbackUndelivered();
            throw new BadRequestException(
              errBody?.message || 'Failed to send OTP SMS',
            );
          }
          return {
            sent: true,
            channel: 'phone' as const,
            maskedTarget,
            draftedMessagePreview,
          };
        }
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
      await rollbackUndelivered();
      throw new ServiceUnavailableException(
        'Verification service is temporarily unavailable. Please try again shortly.',
      );
    }

    if (
      process.env.NODE_ENV !== 'production' &&
      process.env.ALLOW_DEV_OTP_PREVIEW === 'true'
    ) {
      return {
        sent: true,
        channel,
        maskedTarget,
        draftedMessagePreview,
        demoCode: code,
      };
    }

    await rollbackUndelivered();
    const channelLabel =
      channel === 'whatsapp'
        ? 'WhatsApp verification'
        : channel === 'phone'
          ? 'SMS verification'
          : 'Email verification';
    throw new ServiceUnavailableException(
      `${channelLabel} is temporarily unavailable on the server. Configure the messaging provider or try another channel.`,
    );
  }

  async verifyOtp(
    target: string | { email?: string; phone?: string; channel?: string },
    code: string,
    opts?: { clientIp?: string },
  ) {
    this.enforceIpRateLimit(opts?.clientIp);

    const { key } =
      typeof target === 'string'
        ? this.normalizeTarget(
            target.includes('@') ? { email: target } : { phone: target },
          )
        : this.normalizeTarget(target);

    const cleanCode = (code || '').trim();
    const otp = await this.prisma.otp.findFirst({
      where: { phone: key, verified: false },
      orderBy: { createdAt: 'desc' },
    });

    if (!otp || new Date(otp.expiresAt) < new Date()) {
      throw new BadRequestException('Invalid or expired code');
    }

    const fails = this.attemptsByOtpId.get(otp.id) || 0;
    if (fails >= OTP_MAX_ATTEMPTS) {
      await this.prisma.otp
        .update({ where: { id: otp.id }, data: { expiresAt: new Date(0) } })
        .catch(() => {});
      this.attemptsByOtpId.delete(otp.id);
      throw new BadRequestException('Invalid or expired code');
    }

    const ok = this.verifyOtpHash(key, cleanCode, otp.code);
    if (!ok) {
      const nextFails = fails + 1;
      if (nextFails >= OTP_MAX_ATTEMPTS) {
        this.attemptsByOtpId.delete(otp.id);
        await this.prisma.otp
          .update({ where: { id: otp.id }, data: { expiresAt: new Date(0) } })
          .catch(() => {});
      } else {
        this.attemptsByOtpId.set(otp.id, nextFails);
      }
      throw new BadRequestException('Invalid or expired code');
    }

    this.attemptsByOtpId.delete(otp.id);
    await this.prisma.otp.update({
      where: { id: otp.id },
      data: { verified: true },
    });

    return { verified: true };
  }
}
