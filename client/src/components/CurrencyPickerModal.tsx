import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, MapPin, Search, X } from 'lucide-react';
import { useCurrency } from '../currency/CurrencyContext';
import { CurrencyInfo } from '../currency/store';

function formatRateHint(code: string, rates: Record<string, number>): string {
  if (code === 'NGN') return 'Base';
  const r = rates[code];
  if (!r || !Number.isFinite(r) || r <= 0) return '—';
  const ngnPerUnit = 1 / r;
  if (ngnPerUnit >= 1) {
    return `1 ${code} ≈ ₦${ngnPerUnit.toLocaleString('en-US', { maximumFractionDigits: ngnPerUnit >= 100 ? 0 : 2 })}`;
  }
  return `₦1 ≈ ${r.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${code}`;
}

export const CurrencyPickerModal: React.FC = () => {
  const {
    currency,
    currencies,
    rates,
    isAuto,
    detectedCurrency,
    detectedLabel,
    pickerOpen,
    closePicker,
    setCurrency,
    setAuto,
  } = useCurrency();

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePicker();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen, closePicker]);

  const { popular, rest } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? currencies.filter(
          (c) =>
            c.code.toLowerCase().includes(q) ||
            c.name.toLowerCase().includes(q) ||
            c.symbol.toLowerCase().includes(q),
        )
      : currencies;

    if (q) {
      return { popular: [] as CurrencyInfo[], rest: filtered };
    }
    return {
      popular: filtered.filter((c) => c.popular),
      rest: filtered.filter((c) => !c.popular),
    };
  }, [currencies, query]);

  if (!pickerOpen) return null;

  const renderRow = (c: CurrencyInfo) => {
    const selected = currency.code === c.code;
    return (
      <button
        key={c.code}
        type="button"
        onClick={() => setCurrency(c.code)}
        className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--c-surface-2)] ${
          selected ? 'bg-[var(--c-surface-2)]/70' : ''
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xl leading-none shrink-0" aria-hidden="true">
            {c.flag}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold">{c.code}</span>
              <span className="text-xs font-semibold text-[var(--c-muted)]">
                {c.symbol}
              </span>
            </div>
            <div className="text-xs text-[var(--c-muted)] truncate">{c.name}</div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-[var(--c-muted)] num hidden sm:inline">
            {formatRateHint(c.code, rates)}
          </span>
          {selected && (
            <span className="w-6 h-6 rounded-full bg-[var(--c-accent)] text-white flex items-center justify-center">
              <Check className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={closePicker}
      role="dialog"
      aria-modal="true"
      aria-label="Choose currency"
    >
      <div
        className="surface-card w-full sm:max-w-md max-h-[85vh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden border border-[var(--c-border)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3 shrink-0">
          <h2 className="font-display text-lg font-bold">Select currency</h2>
          <button
            type="button"
            onClick={closePicker}
            className="w-9 h-9 rounded-full surface-muted flex items-center justify-center hover:opacity-80"
            aria-label="Close currency picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pb-3 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--c-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search currency, code, or symbol"
              className="w-full min-h-[44px] rounded-xl surface-muted pl-10 pr-3.5 text-sm outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
            />
          </div>

          {!query && detectedCurrency && (
            <button
              type="button"
              onClick={setAuto}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                isAuto
                  ? 'border-[var(--c-accent)] bg-[var(--c-accent)]/10'
                  : 'border-[var(--c-border)] surface-muted hover:opacity-90'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-[var(--c-accent)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">
                    Auto ({detectedCurrency.flag} {detectedCurrency.code}
                    {detectedLabel ? ` · ${detectedLabel}` : ''})
                  </div>
                </div>
              </div>
              {isAuto && <Check className="w-4 h-4 text-[var(--c-accent)] shrink-0" />}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--c-border)] border-t border-[var(--c-border)]">
          {popular.length > 0 && (
            <div>
              <div className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--c-muted)] bg-[var(--c-bg)]/40">
                Popular
              </div>
              <div className="divide-y divide-[var(--c-border)]">
                {popular.map(renderRow)}
              </div>
            </div>
          )}

          {rest.length > 0 ? (
            <div>
              {popular.length > 0 && (
                <div className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--c-muted)] bg-[var(--c-bg)]/40">
                  All currencies
                </div>
              )}
              <div className="divide-y divide-[var(--c-border)]">
                {rest.map(renderRow)}
              </div>
            </div>
          ) : (
            <div className="py-10 px-4 text-center text-sm text-[var(--c-muted)]">
              No matching currency.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
