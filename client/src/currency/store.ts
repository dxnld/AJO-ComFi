export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  flag: string;
  decimals: number;
  popular?: boolean;
}

export const DEFAULT_CURRENCIES: CurrencyInfo[] = [
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', flag: '🇳🇬', decimals: 2, popular: true },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: 'GH₵', flag: '🇬🇭', decimals: 2, popular: true },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', flag: '🇰🇪', decimals: 2, popular: true },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', flag: '🇿🇦', decimals: 2, popular: true },
  { code: 'USD', name: 'US Dollar', symbol: '$', flag: '🇺🇸', decimals: 2, popular: true },
  { code: 'GBP', name: 'British Pound', symbol: '£', flag: '🇬🇧', decimals: 2, popular: true },
  { code: 'EUR', name: 'Euro', symbol: '€', flag: '🇪🇺', decimals: 2, popular: true },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', flag: '🇨🇦', decimals: 2, popular: true },
  { code: 'XOF', name: 'West African CFA Franc', symbol: 'CFA', flag: '🇨🇮', decimals: 0, popular: true },
  { code: 'XAF', name: 'Central African CFA Franc', symbol: 'FCFA', flag: '🇨🇲', decimals: 0, popular: true },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', flag: '🇪🇬', decimals: 2, popular: true },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', flag: '🇦🇪', decimals: 2, popular: true },
  { code: 'TZS', name: 'Tanzanian Shilling', symbol: 'TSh', flag: '🇹🇿', decimals: 0 },
  { code: 'UGX', name: 'Ugandan Shilling', symbol: 'USh', flag: '🇺🇬', decimals: 0 },
  { code: 'RWF', name: 'Rwandan Franc', symbol: 'RF', flag: '🇷🇼', decimals: 0 },
  { code: 'ZMW', name: 'Zambian Kwacha', symbol: 'ZK', flag: '🇿🇲', decimals: 2 },
  { code: 'BWP', name: 'Botswana Pula', symbol: 'P', flag: '🇧🇼', decimals: 2 },
  { code: 'MAD', name: 'Moroccan Dirham', symbol: 'MAD', flag: '🇲🇦', decimals: 2 },
  { code: 'ETB', name: 'Ethiopian Birr', symbol: 'Br', flag: '🇪🇹', decimals: 2 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', flag: '🇮🇳', decimals: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', flag: '🇯🇵', decimals: 0 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', flag: '🇨🇳', decimals: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', flag: '🇦🇺', decimals: 2 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', flag: '🇨🇭', decimals: 2 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', flag: '🇧🇷', decimals: 2 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', flag: '🇲🇽', decimals: 2 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR', flag: '🇸🇦', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', flag: '🇸🇬', decimals: 2 },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺', flag: '🇹🇷', decimals: 2 },
];

export const DEFAULT_RATES: Record<string, number> = {
  NGN: 1,
  GHS: 0.0085,
  KES: 0.083,
  ZAR: 0.0118,
  USD: 0.000645,
  GBP: 0.00051,
  EUR: 0.000595,
  CAD: 0.00089,
  XOF: 0.39,
  XAF: 0.39,
  EGP: 0.032,
  AED: 0.00237,
  TZS: 1.72,
  UGX: 2.38,
  RWF: 0.89,
  ZMW: 0.0175,
  BWP: 0.0088,
  MAD: 0.0064,
  ETB: 0.081,
  INR: 0.055,
  JPY: 0.098,
  CNY: 0.00468,
  AUD: 0.00099,
  CHF: 0.00057,
  BRL: 0.0038,
  MXN: 0.013,
  SAR: 0.00242,
  SGD: 0.00087,
  TRY: 0.0225,
};

const TIMEZONE_TO_CURRENCY: Record<string, string> = {
  'Africa/Lagos': 'NGN',
  'Africa/Accra': 'GHS',
  'Africa/Nairobi': 'KES',
  'Africa/Johannesburg': 'ZAR',
  'Africa/Cairo': 'EGP',
  'Africa/Abidjan': 'XOF',
  'Africa/Dakar': 'XOF',
  'Africa/Bamako': 'XOF',
  'Africa/Ouagadougou': 'XOF',
  'Africa/Lome': 'XOF',
  'Africa/Porto-Novo': 'XOF',
  'Africa/Niamey': 'XOF',
  'Africa/Bissau': 'XOF',
  'Africa/Douala': 'XAF',
  'Africa/Libreville': 'XAF',
  'Africa/Brazzaville': 'XAF',
  'Africa/Ndjamena': 'XAF',
  'Africa/Bangui': 'XAF',
  'Africa/Malabo': 'XAF',
  'Africa/Dar_es_Salaam': 'TZS',
  'Africa/Kampala': 'UGX',
  'Africa/Kigali': 'RWF',
  'Africa/Lusaka': 'ZMW',
  'Africa/Gaborone': 'BWP',
  'Africa/Casablanca': 'MAD',
  'Africa/Tunis': 'TND',
  'Africa/Algiers': 'DZD',
  'Africa/Addis_Ababa': 'ETB',
  'Africa/Harare': 'ZWL',
  'Africa/Luanda': 'AOA',
  'Africa/Maputo': 'MZN',
  'Africa/Windhoek': 'NAD',
  'Africa/Monrovia': 'LRD',
  'Africa/Freetown': 'SLE',
  'Africa/Banjul': 'GMD',
  'Africa/Kinshasa': 'CDF',
  'Africa/Lubumbashi': 'CDF',
  'Africa/Bujumbura': 'BIF',
  'Africa/Conakry': 'GNF',
  'Africa/Khartoum': 'SDG',
  'Africa/Tripoli': 'LYD',
  'Africa/Mogadishu': 'SOS',
  'Europe/London': 'GBP',
  'Europe/Dublin': 'EUR',
  'Europe/Paris': 'EUR',
  'Europe/Berlin': 'EUR',
  'Europe/Madrid': 'EUR',
  'Europe/Rome': 'EUR',
  'Europe/Amsterdam': 'EUR',
  'Europe/Brussels': 'EUR',
  'Europe/Lisbon': 'EUR',
  'Europe/Vienna': 'EUR',
  'Europe/Athens': 'EUR',
  'Europe/Helsinki': 'EUR',
  'Europe/Zurich': 'CHF',
  'Europe/Stockholm': 'SEK',
  'Europe/Oslo': 'NOK',
  'Europe/Copenhagen': 'DKK',
  'Europe/Warsaw': 'PLN',
  'Europe/Prague': 'CZK',
  'Europe/Budapest': 'HUF',
  'Europe/Bucharest': 'RON',
  'Europe/Istanbul': 'TRY',
  'Europe/Moscow': 'RUB',
  'Europe/Kiev': 'UAH',
  'Europe/Kyiv': 'UAH',
  'America/New_York': 'USD',
  'America/Chicago': 'USD',
  'America/Denver': 'USD',
  'America/Los_Angeles': 'USD',
  'America/Phoenix': 'USD',
  'America/Anchorage': 'USD',
  'Pacific/Honolulu': 'USD',
  'America/Toronto': 'CAD',
  'America/Vancouver': 'CAD',
  'America/Edmonton': 'CAD',
  'America/Montreal': 'CAD',
  'America/Winnipeg': 'CAD',
  'America/Halifax': 'CAD',
  'America/Mexico_City': 'MXN',
  'America/Sao_Paulo': 'BRL',
  'America/Argentina/Buenos_Aires': 'ARS',
  'America/Bogota': 'COP',
  'America/Lima': 'PEN',
  'America/Santiago': 'CLP',
  'America/Jamaica': 'JMD',
  'America/Port_of_Spain': 'TTD',
  'Asia/Dubai': 'AED',
  'Asia/Riyadh': 'SAR',
  'Asia/Qatar': 'QAR',
  'Asia/Kuwait': 'KWD',
  'Asia/Bahrain': 'BHD',
  'Asia/Muscat': 'OMR',
  'Asia/Amman': 'JOD',
  'Asia/Jerusalem': 'ILS',
  'Asia/Kolkata': 'INR',
  'Asia/Calcutta': 'INR',
  'Asia/Karachi': 'PKR',
  'Asia/Dhaka': 'BDT',
  'Asia/Tokyo': 'JPY',
  'Asia/Shanghai': 'CNY',
  'Asia/Hong_Kong': 'HKD',
  'Asia/Taipei': 'TWD',
  'Asia/Seoul': 'KRW',
  'Asia/Singapore': 'SGD',
  'Asia/Kuala_Lumpur': 'MYR',
  'Asia/Bangkok': 'THB',
  'Asia/Jakarta': 'IDR',
  'Asia/Manila': 'PHP',
  'Asia/Ho_Chi_Minh': 'VND',
  'Australia/Sydney': 'AUD',
  'Australia/Melbourne': 'AUD',
  'Australia/Perth': 'AUD',
  'Australia/Brisbane': 'AUD',
  'Pacific/Auckland': 'NZD',
};

const LOCALE_REGION_TO_CURRENCY: Record<string, string> = {
  NG: 'NGN', GH: 'GHS', KE: 'KES', ZA: 'ZAR', US: 'USD', GB: 'GBP', CA: 'CAD',
  AU: 'AUD', NZ: 'NZD', EG: 'EGP', AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD',
  IN: 'INR', PK: 'PKR', BD: 'BDT', JP: 'JPY', CN: 'CNY', KR: 'KRW', SG: 'SGD',
  MY: 'MYR', PH: 'PHP', ID: 'IDR', TH: 'THB', VN: 'VND', TR: 'TRY', BR: 'BRL',
  MX: 'MXN', AR: 'ARS', CO: 'COP', CL: 'CLP', PE: 'PEN', CH: 'CHF', SE: 'SEK',
  NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', RU: 'RUB',
  UA: 'UAH', IL: 'ILS', MA: 'MAD', TN: 'TND', DZ: 'DZD', ET: 'ETB', TZ: 'TZS',
  UG: 'UGX', RW: 'RWF', ZM: 'ZMW', BW: 'BWP', ZW: 'ZWL', AO: 'AOA', MZ: 'MZN',
  NA: 'NAD', CI: 'XOF', SN: 'XOF', ML: 'XOF', BF: 'XOF', TG: 'XOF', BJ: 'XOF',
  NE: 'XOF', CM: 'XAF', GA: 'XAF', CG: 'XAF', TD: 'XAF', CF: 'XAF', GQ: 'XAF',
  DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', PT: 'EUR', NL: 'EUR', BE: 'EUR',
  AT: 'EUR', IE: 'EUR', FI: 'EUR', GR: 'EUR', LU: 'EUR',
};

export function detectCurrencyFromBrowser(): { code: string; label?: string } | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_TO_CURRENCY[tz]) {
      const city = tz.split('/').pop()?.replace(/_/g, ' ');
      return { code: TIMEZONE_TO_CURRENCY[tz], label: city };
    }
  } catch {
    // ignore
  }

  try {
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const lang of langs) {
      if (!lang) continue;
      const parts = lang.split(/[-_]/);
      const region = parts.length > 1 ? parts[parts.length - 1].toUpperCase() : '';
      if (region && LOCALE_REGION_TO_CURRENCY[region]) {
        return { code: LOCALE_REGION_TO_CURRENCY[region], label: region };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

// Synchronous module-level store read by `naira()` in `api.ts`
let activeCode = 'NGN';
let activeCurrencies: Record<string, CurrencyInfo> = Object.fromEntries(
  DEFAULT_CURRENCIES.map((c) => [c.code, c]),
);
let activeRates: Record<string, number> = { ...DEFAULT_RATES };

export function syncCurrencyStore(
  code: string,
  rates: Record<string, number>,
  currencies: CurrencyInfo[],
) {
  if (currencies.length > 0) {
    activeCurrencies = Object.fromEntries(currencies.map((c) => [c.code, c]));
  }
  activeRates = { ...DEFAULT_RATES, ...rates, NGN: 1 };
  const clean = (code || 'NGN').toUpperCase();
  activeCode = activeCurrencies[clean] ? clean : 'NGN';
}

export function getActiveCurrency(): CurrencyInfo {
  return activeCurrencies[activeCode] || DEFAULT_CURRENCIES[0];
}

export function convertFromNgn(amountNgn: number | string | null | undefined, targetCode?: string): number {
  const n = Number(amountNgn || 0);
  if (!Number.isFinite(n)) return 0;
  const code = (targetCode || activeCode).toUpperCase();
  if (code === 'NGN') return n;
  const rate = activeRates[code];
  if (!rate || !Number.isFinite(rate) || rate <= 0) return n;
  return n * rate;
}

export function convertToNgn(localAmount: number | string | null | undefined, sourceCode?: string): number {
  const n = Number(localAmount || 0);
  if (!Number.isFinite(n)) return 0;
  const code = (sourceCode || activeCode).toUpperCase();
  if (code === 'NGN') return n;
  const rate = activeRates[code];
  if (!rate || !Number.isFinite(rate) || rate <= 0) return n;
  return n / rate;
}

export function formatMoneyParts(
  amountNgn: number | string | null | undefined,
  codeOverride?: string,
): { symbol: string; value: string; code: string } {
  const code = (codeOverride || activeCode).toUpperCase();
  const info = activeCurrencies[code] || activeCurrencies.NGN || DEFAULT_CURRENCIES[0];
  const converted = convertFromNgn(amountNgn, info.code);
  const abs = Math.abs(converted);
  const maxDigits = info.decimals === 0 ? 0 : abs > 0 && abs < 1 ? Math.max(info.decimals, 4) : info.decimals;
  const formatted = converted.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  });
  return {
    symbol: info.symbol,
    value: formatted,
    code: info.code,
  };
}

export function formatMoney(
  amountNgn: number | string | null | undefined,
  codeOverride?: string,
): string {
  const parts = formatMoneyParts(amountNgn, codeOverride);
  const isNegative = parts.value.startsWith('-');
  const absVal = isNegative ? parts.value.slice(1) : parts.value;
  const spacer = /^[A-Z]{2,}$/.test(parts.symbol) ? ' ' : '';
  return `${isNegative ? '-' : ''}${parts.symbol}${spacer}${absVal}`;
}

export function formatRawNgn(amountNgn: number | string | null | undefined): string {
  const n = Number(amountNgn || 0);
  return '₦' + n.toLocaleString('en-NG', { maximumFractionDigits: 2 });
}
