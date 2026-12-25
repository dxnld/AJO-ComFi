import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  CurrencyInfo,
  DEFAULT_CURRENCIES,
  DEFAULT_RATES,
  convertFromNgn,
  convertToNgn,
  detectCurrencyFromBrowser,
  formatMoney,
  formatMoneyParts,
  syncCurrencyStore,
} from './store';

const STORAGE_CURRENCY_KEY = 'ajo_display_currency';
const STORAGE_RATES_KEY = 'ajo_fx_rates_cache_v1';

interface CurrencyContextValue {
  currency: CurrencyInfo;
  currencies: CurrencyInfo[];
  rates: Record<string, number>;
  rateSource: 'live' | 'fallback';
  isAuto: boolean;
  detectedCurrency: CurrencyInfo | null;
  detectedLabel: string | null;
  pickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
  setCurrency: (code: string) => void;
  setAuto: () => void;
  format: (amountNgn: number | string | null | undefined) => string;
  formatParts: (amountNgn: number | string | null | undefined) => {
    symbol: string;
    value: string;
    code: string;
  };
  fromNgn: (amountNgn: number | string | null | undefined) => number;
  toNgn: (localAmount: number | string | null | undefined) => number;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

function readCachedRates(): {
  rates: Record<string, number>;
  currencies: CurrencyInfo[];
  source: 'live' | 'fallback';
} {
  try {
    const raw = localStorage.getItem(STORAGE_RATES_KEY);
    if (!raw) return { rates: DEFAULT_RATES, currencies: DEFAULT_CURRENCIES, source: 'fallback' };
    const parsed = JSON.parse(raw);
    if (parsed?.rates && typeof parsed.rates === 'object') {
      return {
        rates: { ...DEFAULT_RATES, ...parsed.rates, NGN: 1 },
        currencies:
          Array.isArray(parsed.currencies) && parsed.currencies.length > 0
            ? parsed.currencies
            : DEFAULT_CURRENCIES,
        source: parsed.source === 'live' ? 'live' : 'fallback',
      };
    }
  } catch {
    // ignore storage read issues
  }
  return { rates: DEFAULT_RATES, currencies: DEFAULT_CURRENCIES, source: 'fallback' };
}

function readSavedCurrency(): string | null {
  try {
    const v = localStorage.getItem(STORAGE_CURRENCY_KEY);
    if (v && /^[A-Z]{3}$/i.test(v.trim())) {
      return v.trim().toUpperCase();
    }
  } catch {
    // ignore
  }
  return null;
}

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialCache = useMemo(() => readCachedRates(), []);
  const initialSaved = useMemo(() => readSavedCurrency(), []);
  const initialBrowserDetect = useMemo(() => detectCurrencyFromBrowser(), []);

  const [currencies, setCurrencies] = useState<CurrencyInfo[]>(initialCache.currencies);
  const [rates, setRates] = useState<Record<string, number>>(initialCache.rates);
  const [rateSource, setRateSource] = useState<'live' | 'fallback'>(initialCache.source);

  const [manualCode, setManualCode] = useState<string | null>(initialSaved);
  const [detectedCode, setDetectedCode] = useState<string>(initialBrowserDetect?.code || 'NGN');
  const [detectedLabel, setDetectedLabel] = useState<string | null>(
    initialBrowserDetect?.label || null,
  );
  const [pickerOpen, setPickerOpen] = useState(false);

  const activeCode = manualCode || detectedCode || 'NGN';
  const activeCodeRef = useRef(activeCode);
  activeCodeRef.current = activeCode;

  // Synchronously keep api.ts naira() store aligned before render
  syncCurrencyStore(activeCode, rates, currencies);

  useEffect(() => {
    let alive = true;

    // Fetch live FX rates & full ISO currency catalog
    fetch('/fx/rates', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data?.rates) return;
        const nextRates = { ...DEFAULT_RATES, ...data.rates, NGN: 1 };
        const nextCurrencies =
          Array.isArray(data.currencies) && data.currencies.length > 0
            ? (data.currencies as CurrencyInfo[])
            : DEFAULT_CURRENCIES;
        const nextSource = data.source === 'live' ? 'live' : 'fallback';
        syncCurrencyStore(activeCodeRef.current, nextRates, nextCurrencies);
        setRates(nextRates);
        setCurrencies(nextCurrencies);
        setRateSource(nextSource);
        try {
          localStorage.setItem(
            STORAGE_RATES_KEY,
            JSON.stringify({
              rates: nextRates,
              currencies: nextCurrencies,
              source: nextSource,
              at: Date.now(),
            }),
          );
        } catch {
          // ignore quota error
        }
      })
      .catch(() => {});

    // Ask server for proxy IP geo country header (falls back to browser detection)
    fetch('/fx/detect', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive) return;
        if (data?.source === 'header' && typeof data.currency === 'string' && data.currency) {
          setDetectedCode(data.currency.toUpperCase());
          setDetectedLabel(data.country ? String(data.country).toUpperCase() : null);
        }
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, []);

  const byCode = useMemo(
    () => Object.fromEntries(currencies.map((c) => [c.code, c])),
    [currencies],
  );

  const currency = byCode[activeCode] || byCode.NGN || DEFAULT_CURRENCIES[0];
  const detectedCurrency = byCode[detectedCode] || byCode.NGN || null;

  const setCurrency = useCallback(
    (code: string) => {
      const clean = code.trim().toUpperCase();
      syncCurrencyStore(clean, rates, currencies);
      setManualCode(clean);
      try {
        localStorage.setItem(STORAGE_CURRENCY_KEY, clean);
      } catch {
        // ignore
      }
      setPickerOpen(false);
    },
    [rates, currencies],
  );

  const setAuto = useCallback(() => {
    syncCurrencyStore(detectedCode || 'NGN', rates, currencies);
    setManualCode(null);
    try {
      localStorage.removeItem(STORAGE_CURRENCY_KEY);
    } catch {
      // ignore
    }
    setPickerOpen(false);
  }, [detectedCode, rates, currencies]);

  const value = useMemo<CurrencyContextValue>(
    () => ({
      currency,
      currencies,
      rates,
      rateSource,
      isAuto: manualCode === null,
      detectedCurrency,
      detectedLabel,
      pickerOpen,
      openPicker: () => setPickerOpen(true),
      closePicker: () => setPickerOpen(false),
      setCurrency,
      setAuto,
      format: (amountNgn) => formatMoney(amountNgn, currency.code),
      formatParts: (amountNgn) => formatMoneyParts(amountNgn, currency.code),
      fromNgn: (amountNgn) => convertFromNgn(amountNgn, currency.code),
      toNgn: (localAmount) => convertToNgn(localAmount, currency.code),
    }),
    [
      currency,
      currencies,
      rates,
      rateSource,
      manualCode,
      detectedCurrency,
      detectedLabel,
      pickerOpen,
      setCurrency,
      setAuto,
    ],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
};

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error('useCurrency must be used within CurrencyProvider');
  }
  return ctx;
}
