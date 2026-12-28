import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Check,
  Coins,
  Fingerprint,
  Lock,
  ScanFace,
  ShieldCheck,
} from 'lucide-react';
import { apiCall, naira, setNextPaymentBiometricToken, shortDate } from '../api';
import { NotificationItem, PinFlow, ReceiptData, ReviewData } from '../types';
import {
  BiometricModality,
  fetchBiometricStatus,
  verifyBiometricForPayment,
} from '../utils/biometrics';
import { SpiderEmptyState } from './SpiderEmptyState';

export const ReviewScreen: React.FC<{
  data: ReviewData;
  onBack: () => void;
  onProceedToPin: (flow: PinFlow) => void;
}> = ({ data, onBack, onProceedToPin }) => {
  return (
    <div className="max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display text-lg font-bold">
          {data.screenTitle || 'Review'}
        </h1>
      </div>

      <div className="wallet-hero rounded-2xl p-5 space-y-1">
        <p className="text-xs text-emerald-100/80">
          {data.summaryVerb || data.subtitle}
        </p>
        <div className="num text-3xl font-extrabold tracking-tight">
          {data.amountDisplay || naira(data.amount)}
        </div>
        <p className="text-xs text-emerald-100/85">
          {data.summaryTarget || data.title}
        </p>
      </div>

      <div className="surface-card rounded-2xl px-5 divide-y divide-[var(--c-border)]">
        {data.rows.map((r) => (
          <div
            key={r.label}
            className="py-3.5 flex items-center justify-between gap-4 text-sm"
          >
            <span className="text-[var(--c-muted)]">{r.label}</span>
            <span className="font-semibold text-right break-all">
              {r.value}
            </span>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() =>
          onProceedToPin({
            title: data.title,
            summaryVerb: data.summaryVerb || data.subtitle,
            summaryTarget: data.summaryTarget || data.title,
            amount: data.amount,
            amountDisplay: data.amountDisplay,
            label: data.pinLabel,
            back: data.back,
            exec: data.exec,
          })
        }
        className="btn-primary w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
      >
        <Lock className="w-4 h-4" />
        Continue to PIN
      </button>
    </div>
  );
};

export const PinScreen: React.FC<{
  flow: PinFlow;
  onBack: () => void;
  onForgotPin: () => void;
  onReceipt: (receipt: ReceiptData) => void;
  onNotify: (msg: string, bad?: boolean) => void;
}> = ({ flow, onBack, onForgotPin, onReceipt, onNotify }) => {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [bioMethods, setBioMethods] = useState<BiometricModality[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    let active = true;
    void fetchBiometricStatus().then((st) => {
      if (!active || !st.enabled) return;
      const uniq = Array.from(
        new Set((st.credentials || []).map((c) => c.modality)),
      );
      setBioMethods(uniq);
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const handleBiometricVerify = async () => {
    if (busy || bioBusy) return;
    if (bioMethods.length === 0) {
      onNotify('Enable Fingerprint or Face ID in Profile → Biometric payments.');
      inputRef.current?.focus();
      return;
    }
    setBioBusy(true);
    setPinError(null);
    try {
      const verified = await verifyBiometricForPayment();
      setNextPaymentBiometricToken(verified.biometricToken);
      const receipt = await flow.exec('');
      setPin('');
      onReceipt(receipt);
    } catch (e: any) {
      setNextPaymentBiometricToken(null);
      setPinError(e.message || 'Biometric verification failed. Use your 4-digit PIN.');
      onNotify(e.message || 'Biometric verification failed', true);
    } finally {
      setNextPaymentBiometricToken(null);
      setBioBusy(false);
    }
  };

  const submitPin = async (code: string) => {
    if (busy || code.length !== 4) return;
    setBusy(true);
    setPinError(null);
    try {
      const receipt = await flow.exec(code);
      setPin('');
      onReceipt(receipt);
    } catch (e: any) {
      setPinError(e.message || 'That transaction PIN is not right.');
      onNotify(e.message, true);
      setPin('');
      window.setTimeout(() => inputRef.current?.focus(), 80);
    } finally {
      setBusy(false);
    }
  };

  const handlePinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (busy) return;
    const next = e.target.value.replace(/\D/g, '').slice(0, 4);
    setPinError(null);
    setPin(next);
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-6 py-2">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display text-lg font-bold">Confirm transaction PIN</h1>
      </div>

      <div className="surface-card rounded-2xl p-5 text-center space-y-1">
        <p className="text-xs text-[var(--c-muted)]">
          {flow.summaryVerb || flow.label}
        </p>
        {(typeof flow.amount === 'number' || flow.amountDisplay) && (
          <div className="num text-3xl font-extrabold tracking-tight">
            {flow.amountDisplay || naira(flow.amount ?? 0)}
          </div>
        )}
        <p className="text-xs text-[var(--c-muted)]">
          {flow.summaryTarget || flow.title}
        </p>
      </div>

      <div className="text-center space-y-5">
        <p
          className={`text-xs font-medium ${
            pinError ? 'text-red-400' : 'text-[var(--c-muted)]'
          }`}
        >
          {pinError || 'Enter your 4-digit transaction PIN'}
        </p>

        <div
          className="relative flex items-center justify-center gap-4 py-3 cursor-text"
          onClick={() => inputRef.current?.focus()}
        >
          <input
            ref={inputRef}
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            maxLength={4}
            autoFocus
            disabled={busy}
            value={pin}
            onChange={handlePinChange}
            aria-label="4-digit transaction PIN"
            className="absolute inset-0 w-full h-full opacity-0 cursor-text"
          />
          {Array.from({ length: 4 }).map((_, idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className={`w-4 h-4 rounded-full transition-colors border pointer-events-none ${
                  pinError
                    ? 'bg-red-400 border-red-400'
                    : filled
                      ? 'bg-[var(--c-lilac)] border-[var(--c-lilac)]'
                      : 'border-[var(--c-muted)]/50 bg-transparent'
                }`}
              />
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-4 pt-2">
          <div className="flex items-center justify-center gap-3">
            {(bioMethods.length === 0 || bioMethods.includes('fingerprint') || bioMethods.includes('device')) && (
              <button
                type="button"
                disabled={busy || bioBusy}
                onClick={() => void handleBiometricVerify()}
                aria-label="Verify with fingerprint"
                data-testid="pin-fingerprint-btn"
                className={`min-h-[56px] rounded-full surface-card flex items-center justify-center gap-2 text-[#3EB37A] hover:bg-[var(--c-surface-2)] active:scale-95 transition-all disabled:opacity-50 ${
                  bioMethods.includes('fingerprint') || bioMethods.includes('device')
                    ? 'px-5 ring-1 ring-[#3EB37A]/40'
                    : 'w-14 h-14 text-[var(--c-lilac)]'
                }`}
              >
                <Fingerprint className="w-6 h-6" />
                {(bioMethods.includes('fingerprint') || bioMethods.includes('device')) && (
                  <span className="text-xs font-semibold">
                    {bioBusy ? 'Verifying...' : 'Fingerprint'}
                  </span>
                )}
              </button>
            )}

            {bioMethods.includes('face') && (
              <button
                type="button"
                disabled={busy || bioBusy}
                onClick={() => void handleBiometricVerify()}
                aria-label="Verify with Face ID"
                data-testid="pin-face-btn"
                className="min-h-[56px] px-5 rounded-full surface-card flex items-center justify-center gap-2 text-[#c0b0ff] ring-1 ring-[#c0b0ff]/40 hover:bg-[var(--c-surface-2)] active:scale-95 transition-all disabled:opacity-50"
              >
                <ScanFace className="w-6 h-6" />
                <span className="text-xs font-semibold">
                  {bioBusy ? 'Verifying...' : 'Face ID'}
                </span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onForgotPin}
            className="text-xs font-semibold text-[var(--c-lilac)] hover:underline"
          >
            Forgot transaction PIN?
          </button>
        </div>
      </div>
    </div>
  );
};

export const ReceiptScreen: React.FC<{
  receipt: ReceiptData;
  onDone: () => void;
  onReport?: () => void;
}> = ({ receipt, onDone, onReport }) => {
  return (
    <div className="max-w-md mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onDone}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display text-lg font-bold">Receipt</h1>
      </div>

      <div className="text-center space-y-2 py-2">
        <div className="w-12 h-12 rounded-full surface-card mx-auto flex items-center justify-center text-[var(--c-lilac)]">
          <Check className="w-6 h-6" />
        </div>
        <div className="num text-3xl font-extrabold tracking-tight">
          {receipt.amountDisplay || naira(receipt.amount)}
        </div>
        <p className="text-xs font-medium text-[var(--c-muted)]">
          {receipt.status === 'SUCCESS' || receipt.status === 'COMPLETED'
            ? 'Successful'
            : receipt.status}
        </p>
      </div>

      <div className="surface-card rounded-2xl px-5 divide-y divide-[var(--c-border)] text-sm">
        <div className="py-3.5 flex justify-between gap-3">
          <span className="text-[var(--c-muted)]">Type</span>
          <span className="font-medium text-right">{receipt.title}</span>
        </div>
        {receipt.details.map((d) => (
          <div key={d.label} className="py-3.5 flex justify-between gap-3">
            <span className="text-[var(--c-muted)]">{d.label}</span>
            <span className="font-medium text-right break-all">{d.value}</span>
          </div>
        ))}
        <div className="py-3.5 flex justify-between gap-3">
          <span className="text-[var(--c-muted)]">Date</span>
          <span className="font-medium text-right">
            {receipt.date || shortDate(new Date())}
          </span>
        </div>
        <div className="py-3.5 flex justify-between gap-3">
          <span className="text-[var(--c-muted)]">Fee</span>
          <span className="num font-medium text-right">{receipt.fee || naira(0)}</span>
        </div>
        <div className="py-3.5 flex justify-between gap-3">
          <span className="text-[var(--c-muted)]">Reference</span>
          <span className="num font-medium text-right break-all">
            {receipt.reference}
          </span>
        </div>
      </div>

      <div className="space-y-2.5 pt-2">
        {onReport && (
          <button
            type="button"
            onClick={onReport}
            className="w-full min-h-[46px] rounded-xl surface-card text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[var(--c-surface-2)]"
          >
            <AlertCircle className="w-4 h-4 text-[var(--c-muted)]" />
            Report a problem
          </button>
        )}
        <button
          type="button"
          onClick={onDone}
          className="btn-primary w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
        >
          <ShieldCheck className="w-4 h-4" />
          Done
        </button>
      </div>
    </div>
  );
};

export const NotificationsScreen: React.FC<{
  items: NotificationItem[];
  onBack: () => void;
  onRefresh: () => Promise<void>;
}> = ({ items, onBack, onRefresh }) => {
  const [filter, setFilter] = useState<'all' | 'tx' | 'cycles' | 'app'>('all');
  const [markingId, setMarkingId] = useState<string | null>(null);

  const markAllRead = async () => {
    await apiCall('/notifications/read', { method: 'POST' });
    await onRefresh();
  };

  const markOneRead = async (item: NotificationItem) => {
    if (item.read || markingId === item.id) return;
    setMarkingId(item.id);
    try {
      await apiCall(`/notifications/${item.id}/read`, { method: 'POST' });
      await onRefresh();
    } finally {
      setMarkingId((curr) => (curr === item.id ? null : curr));
    }
  };

  const classify = (n: NotificationItem): 'tx' | 'cycles' | 'app' => {
    const text = `${n.title} ${n.body}`.toLowerCase();
    if (
      text.includes('reminder') ||
      text.includes('unpaid') ||
      text.includes('draw') ||
      text.includes('cycle') ||
      text.includes('ajo') ||
      text.includes('contribution')
    ) {
      return 'cycles';
    }
    if (
      text.includes('transfer') ||
      text.includes('deposit') ||
      text.includes('payout') ||
      text.includes('withdraw') ||
      text.includes('loan') ||
      text.includes('usdc') ||
      text.includes('cngn')
    ) {
      return 'tx';
    }
    return 'app';
  };

  const filtered = items.filter((n) => (filter === 'all' ? true : classify(n) === filter));
  const unreadCount = items.filter((n) => !n.read).length;

  return (
    <div className="max-w-lg mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-lg font-bold">Alerts</h1>
            {unreadCount > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#3EB37A] text-white text-[11px] font-bold flex items-center justify-center num">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </div>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="text-xs font-semibold text-[var(--c-lilac)] hover:underline"
          >
            Mark all read
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'All'],
            ['tx', 'Transactions'],
            ['cycles', 'Cycles'],
            ['app', 'App'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`min-h-[36px] rounded-full px-4 text-xs font-semibold transition-colors ${
              filter === id
                ? 'btn-lilac'
                : 'surface-card text-[var(--c-muted)] hover:text-[var(--c-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl">
          <SpiderEmptyState
            title="Nothing here yet"
            body="Your alerts and updates will appear here."
          />
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => {
            const kind = classify(n);
            const Icon = kind === 'cycles' ? Bell : kind === 'tx' ? Coins : ShieldCheck;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => void markOneRead(n)}
                className={`w-full text-left surface-card rounded-2xl p-4 flex items-start gap-3 transition-all ${
                  n.read
                    ? 'opacity-70'
                    : 'ring-1 ring-[#3EB37A]/35 hover:ring-[#3EB37A]/60'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    kind === 'cycles'
                      ? 'bg-[#c0b0ff]/15 text-[#c0b0ff]'
                      : kind === 'tx'
                        ? 'bg-[#3EB37A]/15 text-[#3EB37A]'
                        : 'surface-muted text-[var(--c-muted)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold leading-snug">{n.title}</div>
                    {!n.read && (
                      <span
                        className="mt-1.5 w-2.5 h-2.5 rounded-full bg-[#3EB37A] shrink-0 shadow-[0_0_8px_rgba(62,179,122,0.75)]"
                        aria-label="Unread"
                      />
                    )}
                  </div>
                  <p className="text-xs text-[var(--c-muted)] leading-relaxed">
                    {n.body}
                  </p>
                  <div className="text-[11px] text-[var(--c-muted)] pt-0.5 num">
                    {shortDate(n.createdAt)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
