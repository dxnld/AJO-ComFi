import { BadRequestException, Injectable } from '@nestjs/common';
import {
  CURRENCIES,
  CURRENCY_BY_CODE,
  CurrencyInfo,
  FALLBACK_RATES_FROM_NGN,
  PAYSTACK_SUPPORTED_CURRENCIES,
  resolveCurrencyFromCountry,
} from './fx.data';

export interface FxRatesResponse {
  base: 'NGN';
  updatedAt: string;
  source: 'live' | 'fallback';
  rates: Record<string, number>;
  currencies: CurrencyInfo[];
  paystackCurrencies: string[];
}

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

@Injectable()
export class FxService {
  private cache: {
    at: number;
    data: Omit<FxRatesResponse, 'currencies' | 'paystackCurrencies'>;
  } | null = null;

  isSupported(code?: string | null): boolean {
    if (!code) return false;
    return Boolean(CURRENCY_BY_CODE[code.trim().toUpperCase()]);
  }

  normalizeCode(code?: string | null): string {
    const clean = (code || '').trim().toUpperCase();
    if (!CURRENCY_BY_CODE[clean]) {
      throw new BadRequestException(`Unsupported currency: ${clean || 'empty'}`);
    }
    return clean;
  }

  getCurrency(code?: string | null): CurrencyInfo {
    const clean = (code || 'NGN').trim().toUpperCase();
    return CURRENCY_BY_CODE[clean] || CURRENCY_BY_CODE.NGN;
  }

  isPaystackSupported(code?: string | null): boolean {
    return PAYSTACK_SUPPORTED_CURRENCIES.has((code || '').trim().toUpperCase());
  }

  detectFromHeaders(headers: Record<string, any> | undefined): {
    country: string | null;
    currency: string | null;
    source: 'header' | 'none';
  } {
    if (!headers) {
      return { country: null, currency: null, source: 'none' };
    }
    const candidates = [
      headers['cf-ipcountry'],
      headers['x-vercel-ip-country'],
      headers['x-appengine-country'],
      headers['cloudfront-viewer-country'],
      headers['x-country-code'],
      headers['x-geo-country'],
    ];

    for (const raw of candidates) {
      const value = Array.isArray(raw) ? raw[0] : raw;
      if (typeof value !== 'string') continue;
      const clean = value.trim().toUpperCase();
      if (!/^[A-Z]{2}$/.test(clean) || clean === 'XX' || clean === 'T1') continue;
      const currency = resolveCurrencyFromCountry(clean);
      if (currency) {
        return { country: clean, currency, source: 'header' };
      }
    }

    return { country: null, currency: null, source: 'none' };
  }

  private async fetchFromOpenErApi(): Promise<Record<string, number> | null> {
    const res = await fetch('https://open.er-api.com/v6/latest/NGN', {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => null)) as {
      result?: string;
      rates?: Record<string, number>;
    } | null;
    if (json?.result !== 'success' || !json.rates || typeof json.rates !== 'object') {
      return null;
    }
    const clean: Record<string, number> = { NGN: 1 };
    for (const [k, v] of Object.entries(json.rates)) {
      const code = k.toUpperCase();
      const rate = Number(v);
      if (CURRENCY_BY_CODE[code] && Number.isFinite(rate) && rate > 0) {
        clean[code] = rate;
      }
    }
    return Object.keys(clean).length > 5 ? clean : null;
  }

  private async fetchFromFrankfurter(): Promise<Record<string, number> | null> {
    const res = await fetch('https://api.frankfurter.dev/v1/latest?base=NGN', {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => null)) as {
      rates?: Record<string, number>;
    } | null;
    if (!json?.rates || typeof json.rates !== 'object') return null;
    const clean: Record<string, number> = { ...FALLBACK_RATES_FROM_NGN, NGN: 1 };
    for (const [k, v] of Object.entries(json.rates)) {
      const code = k.toUpperCase();
      const rate = Number(v);
      if (CURRENCY_BY_CODE[code] && Number.isFinite(rate) && rate > 0) {
        clean[code] = rate;
      }
    }
    return clean;
  }

  async getRates(): Promise<FxRatesResponse> {
    if (this.cache && Date.now() - this.cache.at < CACHE_TTL_MS) {
      return {
        ...this.cache.data,
        currencies: CURRENCIES,
        paystackCurrencies: Array.from(PAYSTACK_SUPPORTED_CURRENCIES),
      };
    }

    let rates: Record<string, number> | null = null;
    try {
      rates = await this.fetchFromOpenErApi();
    } catch {
      rates = null;
    }
    if (!rates) {
      try {
        rates = await this.fetchFromFrankfurter();
      } catch {
        rates = null;
      }
    }

    const payload: Omit<FxRatesResponse, 'currencies' | 'paystackCurrencies'> = rates
      ? {
          base: 'NGN',
          updatedAt: new Date().toISOString(),
          source: 'live',
          rates: { ...FALLBACK_RATES_FROM_NGN, ...rates, NGN: 1 },
        }
      : this.cache?.data || {
          base: 'NGN',
          updatedAt: new Date().toISOString(),
          source: 'fallback',
          rates: { ...FALLBACK_RATES_FROM_NGN, NGN: 1 },
        };

    this.cache = {
      at: Date.now(),
      data: payload,
    };

    return {
      ...payload,
      currencies: CURRENCIES,
      paystackCurrencies: Array.from(PAYSTACK_SUPPORTED_CURRENCIES),
    };
  }

  async convert(amount: number, fromCode: string, toCode: string) {
    const cleanAmount = Number(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount < 0) {
      throw new BadRequestException('Amount must be a valid non-negative number');
    }
    const from = this.normalizeCode(fromCode);
    const to = this.normalizeCode(toCode);
    const { rates, source, updatedAt } = await this.getRates();

    const fromRate = rates[from];
    const toRate = rates[to];
    if (!fromRate || !toRate || fromRate <= 0 || toRate <= 0) {
      throw new BadRequestException(`Exchange rate unavailable for ${from}/${to}`);
    }

    const inNgn = from === 'NGN' ? cleanAmount : cleanAmount / fromRate;
    const converted = to === 'NGN' ? inNgn : inNgn * toRate;
    const decimals = this.getCurrency(to).decimals;
    const factor = 10 ** decimals;

    return {
      amount: cleanAmount,
      from,
      to,
      rate: Number((toRate / fromRate).toFixed(8)),
      converted: Math.round(converted * factor) / factor,
      amountNgn: Number(inNgn.toFixed(2)),
      source,
      updatedAt,
    };
  }
}
