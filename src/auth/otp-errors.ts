export type OtpChannel = 'email' | 'whatsapp' | 'phone';

export type NormalizedOtpTarget = {
  key: string;
  channel: OtpChannel;
};

export function normalizeWhatsAppDigits(raw: string): string | null {
  const cleaned = (raw || '').replace(/[\s\-().]/g, '').trim();
  if (!cleaned) return null;
  if (/^0[7-9][0-1]\d{8}$/.test(cleaned)) {
    return `+234${cleaned.slice(1)}`;
  }
  if (/^\+[0-9]{10,15}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^[1-9][0-9]{9,14}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return null;
}

export function normalizeOtpTargetInput(
  target: string | { email?: string; phone?: string; channel?: string },
): { ok: true; value: NormalizedOtpTarget } | { ok: false; message: string } {
  const explicitChannel =
    typeof target === 'object' ? (target.channel || '').trim().toLowerCase() : '';

  const rawEmail =
    typeof target === 'string'
      ? target.includes('@')
        ? target.trim().toLowerCase()
        : ''
      : (target.email || '').trim().toLowerCase();

  if (rawEmail && explicitChannel !== 'whatsapp' && explicitChannel !== 'phone') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return { ok: false, message: 'Enter a valid email address' };
    }
    return { ok: true, value: { key: rawEmail, channel: 'email' } };
  }

  const rawPhone =
    typeof target === 'string'
      ? !target.includes('@')
        ? target.trim()
        : ''
      : (target.phone || '').trim();

  if (rawPhone) {
    if (rawPhone.includes('@')) {
      const lower = rawPhone.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower)) {
        return { ok: false, message: 'Enter a valid email address' };
      }
      return { ok: true, value: { key: lower, channel: 'email' } };
    }
    if (explicitChannel === 'whatsapp') {
      const wa = normalizeWhatsAppDigits(rawPhone);
      if (!wa) {
        return {
          ok: false,
          message:
            'Enter a valid WhatsApp number with country code (e.g. +2348012345678)',
        };
      }
      return { ok: true, value: { key: wa, channel: 'whatsapp' } };
    }
    const stripped = rawPhone.replace(/[\s\-()]/g, '');
    if (/^\+?[0-9]{10,15}$/.test(stripped)) {
      return { ok: true, value: { key: stripped, channel: 'phone' } };
    }
    if (/[a-zA-Z]/.test(rawPhone)) {
      return {
        ok: false,
        message:
          'Enter your account email address (usernames cannot receive verification codes)',
      };
    }
    return {
      ok: false,
      message: 'Enter a valid phone number (10-15 digits) or email address',
    };
  }

  if (explicitChannel === 'whatsapp') {
    return {
      ok: false,
      message:
        'Enter your WhatsApp number with country code (e.g. +2348012345678)',
    };
  }

  return { ok: false, message: 'Enter an email address' };
}

export function formatResendOtpError(
  status: number,
  body?: { message?: string; name?: string } | null,
): string {
  const msg = (body?.message || '').trim();
  if (/only send testing emails/i.test(msg) || (status === 403 && /resend/i.test(msg))) {
    return 'Email verification provider is in sandbox mode and could not deliver to this address yet. Please try with a verified email or contact support.';
  }
  return msg || 'Failed to send verification email';
}

export function normalizeTermiiBaseUrl(raw?: string | null): string {
  const fallback = 'https://api.termii.com';
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return fallback;
  try {
    const u = new URL(cleaned.startsWith('http') ? cleaned : `https://${cleaned}`);
    if (u.protocol !== 'https:') return fallback;
    const host = u.hostname.toLowerCase();
    if (host !== 'termii.com' && !host.endsWith('.termii.com')) return fallback;
    return `https://${host}`;
  } catch {
    return fallback;
  }
}

export function sanitizeSecretEnv(raw?: string | null): string {
  return (raw || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
}

export function formatTermiiEmailOtpError(
  status: number,
  body?: { message?: string; error?: string } | null,
): string {
  const raw = String(body?.message || body?.error || '')
    .replace(/\bTL[A-Za-z0-9]{15,}\b/g, '[redacted]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]')
    .trim()
    .slice(0, 180);
  if (status === 401 || /invalid api key|unauthorized/i.test(raw)) {
    return 'Termii API key looks invalid. Update TERMII_API_KEY in Settings > Secrets.';
  }
  if (/email.?config|configuration/i.test(raw)) {
    const detail = raw ? ` (${raw})` : '';
    return `Termii email configuration ID was rejected${detail}. Copy the exact UUID Email Configuration ID from your Termii dashboard (not an email address or sender ID) into TERMII_EMAIL_CONFIG_ID in Settings > Secrets.`;
  }
  if (/insufficient balance|balance/i.test(raw)) {
    return 'Termii account balance is too low to send verification emails. Top up your Termii wallet.';
  }
  return raw || 'Failed to send verification email via Termii';
}

export function formatWhatsAppOtpError(
  status: number,
  body?: { error?: { message?: string; code?: number } } | null,
): string {
  const msg = (body?.error?.message || '').trim();
  const code = body?.error?.code;
  if (code === 131030 || /recipient phone number not in allowed list/i.test(msg)) {
    return 'WhatsApp provider is in sandbox mode; add this recipient number to your Meta WhatsApp test list or switch to production access.';
  }
  if (code === 132001 || /template name does not exist/i.test(msg)) {
    return 'WhatsApp authentication template is not approved yet for this language/account.';
  }
  if (code === 131047 || /re-engagement/i.test(msg)) {
    return 'Send a quick "Hi" on WhatsApp to your Meta test number first to open the 24-hour test window, or use an approved WhatsApp authentication template.';
  }
  if (status === 401 || code === 190) {
    const safeMsg = msg.replace(/\bEAA[A-Za-z0-9_-]{20,}\b/g, '[redacted]').slice(0, 180);
    if (/expired/i.test(msg)) {
      return `WhatsApp access token has expired (${safeMsg}). Update WHATSAPP_ACCESS_TOKEN in Settings > Secrets and republish/restart.`;
    }
    if (/cannot parse|malformed|invalid oauth access token/i.test(msg)) {
      return `WhatsApp access token format looks invalid (${safeMsg}). Copy the full token again with no extra spaces.`;
    }
    return safeMsg
      ? `WhatsApp credentials error: ${safeMsg}`
      : 'WhatsApp delivery credentials need to be refreshed on the server.';
  }
  return msg || 'Failed to send WhatsApp verification message';
}

export function sanitizeDraftIntro(raw?: string | null): string {
  const cleaned = String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\{\{\s*(OTP_CODE|CODE)\s*\}\}/gi, '')
    .replace(/\b\d{6}\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!cleaned) {
    return 'Welcome to AJO ComFi! Use your verification code below to confirm your account and get started safely.';
  }
  return cleaned.slice(0, 220);
}

export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function maskOtpTarget(key: string, channel: OtpChannel): string {
  if (channel === 'email') {
    const [local, domain] = key.split('@');
    if (!domain) return '***';
    const vis = local.length <= 2 ? local[0] || '*' : `${local.slice(0, 2)}***`;
    return `${vis}@${domain}`;
  }
  if (key.length <= 6) return '***';
  return `${key.slice(0, 4)}****${key.slice(-3)}`;
}

export function buildMaskedDraftPreview(
  draftIntro: string,
  channel: OtpChannel,
  maskedTarget: string,
): string {
  const via =
    channel === 'whatsapp'
      ? `WhatsApp (${maskedTarget})`
      : channel === 'phone'
        ? `SMS (${maskedTarget})`
        : `email (${maskedTarget})`;
  return `${sanitizeDraftIntro(draftIntro)} Verification code [••••••] was delivered to your ${via} (valid for 5 minutes).`;
}
