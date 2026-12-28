export function normalizeEmailInput(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const clean = raw.trim().toLowerCase();
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return undefined;
  return clean;
}

export function normalizeUsernameInput(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const clean = raw.trim().replace(/^@+/, '').toLowerCase();
  if (clean.length < 2) return undefined;
  return clean;
}

/**
 * Normalizes a phone string and returns plausible stored variants
 * (e.g. +2348012345678, 2348012345678, 08012345678) so duplicate checks
 * match regardless of local vs E.164 formatting.
 */
export function normalizePhoneCandidates(raw?: string): string[] {
  if (typeof raw !== 'string') return [];
  const compact = raw.trim().replace(/[\s\-().]+/g, '');
  if (!/^\+?[0-9]{10,15}$/.test(compact)) return [];

  const digits = compact.replace(/^\+/, '');
  const set = new Set<string>([compact, digits, `+${digits}`]);

  if (digits.startsWith('0') && digits.length === 11) {
    const ng = `234${digits.slice(1)}`;
    set.add(ng);
    set.add(`+${ng}`);
  } else if (digits.startsWith('234') && digits.length === 13) {
    set.add(`0${digits.slice(3)}`);
  }

  return Array.from(set);
}

/**
 * Picks the canonical E.164-friendly phone string when submitting registration.
 */
export function canonicalPhoneForSubmit(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const compact = raw.trim().replace(/[\s\-().]+/g, '');
  if (!/^\+?[0-9]{10,15}$/.test(compact)) return undefined;
  if (compact.startsWith('+')) return compact;
  if (compact.startsWith('0') && compact.length === 11) {
    return `+234${compact.slice(1)}`;
  }
  return `+${compact}`;
}

export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly maxHits: number,
    private readonly windowMs: number,
  ) {}

  allow(key: string, now = Date.now()): boolean {
    const safeKey = key || 'unknown';
    const cutoff = now - this.windowMs;
    const prev = this.hits.get(safeKey) || [];
    const recent = prev.filter((ts) => ts > cutoff);
    if (recent.length >= this.maxHits) {
      this.hits.set(safeKey, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(safeKey, recent);

    if (this.hits.size > 5000) {
      for (const [k, list] of this.hits.entries()) {
        if (!list.some((ts) => ts > cutoff)) {
          this.hits.delete(k);
        }
      }
    }
    return true;
  }
}
