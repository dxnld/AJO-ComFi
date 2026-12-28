import { formatMoney, formatMoneyParts } from './currency/store';

let authToken: string | null = null;
let nextBiometricToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setNextPaymentBiometricToken(token: string | null) {
  nextBiometricToken = token;
}

export async function restoreRememberedSession(): Promise<{
  accessToken: string;
  user: any;
} | null> {
  try {
    const res = await fetch('/auth/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'AjoComFi',
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.authenticated === false) return null;
    if (data?.accessToken && data?.user?.id) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export async function logoutSession(): Promise<void> {
  try {
    await fetch('/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'AjoComFi',
      },
    });
  } catch {
    // Ignore network error while clearing local session state
  }
}

const TECHNICAL_ERROR_PATTERN =
  /httpMeta|API error occurred|Settings\s*>\s*Secrets|GEMINI_API_KEY|TERMII_|RESEND_|WHATSAPP_ACCESS_TOKEN|Internal server error|ECONN|ETIMEDOUT|SyntaxError|PrismaClient|SELECT\s+|INSERT\s+|stack trace|\{"|\[\{/i;

function toFriendlyErrorMessage(rawMessage: unknown, status: number): string {
  const text = (Array.isArray(rawMessage) ? rawMessage.join(', ') : String(rawMessage || ''))
    .trim();

  if (text && !TECHNICAL_ERROR_PATTERN.test(text) && !/^\d{3}\s/.test(text)) {
    return text;
  }

  if (status === 401) return 'Please sign in again to continue.';
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 404) return 'We could not find what you were looking for.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status >= 500) return 'Something went wrong on our end. Please try again in a moment.';
  return 'Something went wrong. Please try again.';
}

export async function apiCall<T = any>(
  path: string,
  opts: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'AjoComFi',
    ...((opts.headers as Record<string, string>) || {}),
  };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const method = String(opts.method || 'GET').toUpperCase();
  if (nextBiometricToken && method !== 'GET' && !path.startsWith('/auth/biometrics')) {
    headers['X-Biometric-Token'] = nextBiometricToken;
    nextBiometricToken = null;
  }

  const res = await fetch(path, {
    credentials: 'same-origin',
    ...opts,
    headers,
  });

  const text = await res.text();
  let data: any = null;
  let parseFailed = false;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    parseFailed = true;
    data = { message: text };
  }

  if (!res.ok) {
    throw new Error(toFriendlyErrorMessage(data?.message, res.status));
  }

  if (parseFailed && text.trim()) {
    throw new Error('Unexpected response from server. Please try again.');
  }

  return data as T;
}

export function naira(amount: number | string | null | undefined): string {
  return formatMoney(amount);
}

export { formatMoneyParts };

export function shortDate(d: string | Date | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
