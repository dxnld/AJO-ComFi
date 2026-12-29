import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Landmark,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { apiCall, naira } from '../api';
import {
  MiniPayRampOrderResponse,
  MiniPayRampQuoteResponse,
  MiniPayRampStatus,
} from '../types';
import { detectMiniPayBrowser } from '../utils/minipay';

interface Props {
  onNotify?: (msg: string, bad?: boolean) => void;
  onCheckDeposit?: () => void;
}

interface OrderStatusPollResponse {
  configured: boolean;
  provider: 'partna';
  orderId?: string;
  status?: string;
  completed?: boolean;
  failed?: boolean;
  txHash?: string | null;
  cryptoAmount?: number | null;
  updatedAt?: string | null;
}

const QUICK_AMOUNTS_NGN = [1000, 5000, 10000, 25000];

function formatCountdown(secondsLeft: number): string {
  const s = Math.max(0, Math.floor(secondsLeft));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MiniPayAddCashCard: React.FC<Props> = ({
  onNotify,
  onCheckDeposit,
}) => {
  const [status, setStatus] = useState<MiniPayRampStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [asset, setAsset] = useState<'USDC' | 'USDT' | 'cUSD'>('USDC');
  const [amountInput, setAmountInput] = useState('10000');
  const [quoting, setQuoting] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [checkingOrder, setCheckingOrder] = useState(false);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [quote, setQuote] = useState<MiniPayRampQuoteResponse | null>(null);
  const [order, setOrder] = useState<MiniPayRampOrderResponse | null>(null);
  const [orderState, setOrderState] = useState<OrderStatusPollResponse | null>(null);
  const [copiedField, setCopiedField] = useState<'acct' | 'amt' | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const pollTimerRef = useRef<number | null>(null);
  const isMiniPay = detectMiniPayBrowser();

  useEffect(() => {
    let active = true;
    setLoadingStatus(true);
    apiCall<MiniPayRampStatus>('/celo/minipay/status')
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch(() => {
        if (active) setStatus(null);
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const partnaInfo = useMemo(
    () => status?.providers.find((p) => p.id === 'partna') || null,
    [status],
  );
  const partnaConfigured = Boolean(partnaInfo?.configured);
  const parsedAmount = Number(amountInput);

  // Live countdown timer when waiting for in-app transfer
  useEffect(() => {
    if (step !== 2 || !order?.bankDetails?.expiresAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [step, order?.bankDetails?.expiresAt]);

  const secondsLeft = useMemo(() => {
    if (!order?.bankDetails?.expiresAt) return null;
    const target = Date.parse(order.bankDetails.expiresAt);
    if (!Number.isFinite(target)) return null;
    return Math.max(0, Math.floor((target - nowMs) / 1000));
  }, [order?.bankDetails?.expiresAt, nowMs]);

  const checkPartnaOrderStatus = async (silent = false) => {
    const orderId = order?.providerOrderId;
    if (!orderId) return;
    if (!silent) setCheckingOrder(true);
    try {
      const res = await apiCall<OrderStatusPollResponse>(
        `/celo/minipay/onramp-order/${encodeURIComponent(orderId)}`,
      );
      setOrderState(res);
      if (res.completed) {
        setStep(3);
        onCheckDeposit?.();
        onNotify?.('Payment confirmed — crediting your AJO wallet now.');
      } else if (res.failed) {
        setStep(3);
        if (!silent) onNotify?.(`Transfer status: ${res.status || 'Expired'}`, true);
      } else if (!silent) {
        onNotify?.('Still waiting for your bank transfer confirmation.');
        onCheckDeposit?.();
      }
    } catch (err: any) {
      if (!silent) onNotify?.(err?.message || 'Unable to verify transfer status', true);
    } finally {
      if (!silent) setCheckingOrder(false);
    }
  };

  // Automatic background polling while user stays inside AJO Step 2
  useEffect(() => {
    if (step !== 2 || !order?.providerOrderId || orderState?.completed || orderState?.failed) {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      return;
    }
    pollTimerRef.current = window.setInterval(() => {
      void checkPartnaOrderStatus(true);
    }, 10_000);
    return () => {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [step, order?.providerOrderId, orderState?.completed, orderState?.failed]);

  const handleQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(parsedAmount >= 500 && parsedAmount <= 5_000_000)) {
      onNotify?.('Enter an amount between ₦500 and ₦5,000,000', true);
      return;
    }
    setQuoting(true);
    try {
      const res = await apiCall<MiniPayRampQuoteResponse>(
        '/celo/minipay/onramp-quote',
        {
          method: 'POST',
          body: JSON.stringify({
            provider: 'partna',
            asset,
            amountNgn: parsedAmount,
          }),
        },
      );
      setQuote(res);
      if (!res.configured && res.message) {
        onNotify?.(res.message);
      }
    } catch (err: any) {
      onNotify?.(err?.message || 'Unable to fetch Partna rate', true);
    } finally {
      setQuoting(false);
    }
  };

  const handleStartInAppPayment = async () => {
    if (!(parsedAmount >= 500 && parsedAmount <= 5_000_000)) {
      onNotify?.('Enter an amount between ₦500 and ₦5,000,000', true);
      return;
    }
    setOrdering(true);
    setOrderState(null);
    try {
      const res = await apiCall<MiniPayRampOrderResponse>(
        '/celo/minipay/onramp-order',
        {
          method: 'POST',
          body: JSON.stringify({
            provider: 'partna',
            asset,
            amountNgn: parsedAmount,
          }),
        },
      );
      setOrder(res);
      if (res.configured && res.bankDetails) {
        setStep(2);
        setNowMs(Date.now());
        onNotify?.('Transfer account ready right here inside AJO.');
      } else if (res.configured && !res.bankDetails) {
        onNotify?.('Partna did not return bank transfer details for this order yet.', true);
      } else if (res.message) {
        onNotify?.(res.message);
      }
    } catch (err: any) {
      onNotify?.(err?.message || 'Unable to create in-app payment account', true);
    } finally {
      setOrdering(false);
    }
  };

  const copyText = async (value: string, field: 'acct' | 'amt') => {
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const resetFlow = () => {
    setStep(1);
    setOrder(null);
    setOrderState(null);
  };

  return (
    <section className="surface-card rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl surface-muted flex items-center justify-center text-emerald-400 shrink-0">
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold">
              In-App Bank Transfer (Partna)
            </h2>
            <p className="text-[11px] text-[var(--c-muted)]">
              Pay NGN right inside AJO — never leave the app
            </p>
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
            partnaConfigured
              ? 'bg-emerald-500/15 text-emerald-400'
              : 'surface-muted text-[var(--c-muted)]'
          }`}
        >
          {loadingStatus
            ? 'Checking...'
            : partnaConfigured
              ? partnaInfo?.sandbox
                ? 'Sandbox'
                : 'In-App Ready'
              : 'Key needed'}
        </span>
      </div>

      {/* 3-Step In-App Progress Bar */}
      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-semibold">
        {[
          { num: 1, label: 'Amount' },
          { num: 2, label: 'Transfer' },
          { num: 3, label: 'Confirmed' },
        ].map((item) => {
          const active = step === item.num;
          const done = step > item.num;
          return (
            <div
              key={item.num}
              className={`rounded-lg py-1.5 text-center border transition-colors ${
                done
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : active
                    ? 'border-[var(--c-accent)] bg-emerald-500/10 text-[var(--c-text)]'
                    : 'border-[var(--c-border)] surface-muted text-[var(--c-muted)]'
              }`}
            >
              {item.num}. {item.label}
            </div>
          );
        })}
      </div>

      {isMiniPay && step === 1 && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-200">
          <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            MiniPay detected — pay straight from your MiniPay wallet above in 1 tap, or use Partna bank transfer right here.
          </span>
        </div>
      )}

      {step === 1 && (
        <form onSubmit={handleQuote} className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_AMOUNTS_NGN.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setAmountInput(String(amt))}
                className={`min-h-[30px] rounded-full px-3 text-[11px] font-semibold num border transition-colors ${
                  Number(amountInput) === amt
                    ? 'border-[var(--c-accent)] bg-emerald-500/15 text-emerald-300'
                    : 'border-[var(--c-border)] surface-muted text-[var(--c-muted)] hover:text-[var(--c-text)]'
                }`}
              >
                {naira(amt)}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-[11px] text-[var(--c-muted)] mb-1">
                Amount (NGN · min ₦500)
              </label>
              <input
                type="number"
                min={500}
                max={5_000_000}
                step="100"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="10000"
                className="w-full min-h-[42px] rounded-xl surface-muted px-3 text-sm num outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
              />
            </div>
            <div className="w-28">
              <label className="block text-[11px] text-[var(--c-muted)] mb-1">
                Credit as
              </label>
              <select
                value={asset}
                onChange={(e) => setAsset(e.target.value as 'USDC' | 'USDT' | 'cUSD')}
                className="w-full min-h-[42px] rounded-xl surface-muted px-2.5 text-xs font-semibold outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
              >
                <option value="USDC">USDC</option>
                <option value="USDT">USDT</option>
                <option value="cUSD">cUSD</option>
              </select>
            </div>
          </div>

          {quote?.configured && (
            <div className="rounded-xl surface-muted p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--c-muted)]">You receive (Celo)</span>
                <span className="num font-bold text-emerald-400">
                  ≈ {quote.estimatedAmountCrypto} {quote.asset}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[var(--c-muted)]">
                <span>Live rate</span>
                <span className="num">
                  ₦{Number(quote.rateNgnPerUnit || 0).toLocaleString('en-NG')} / {quote.asset}
                </span>
              </div>
              {quote.feeNgn !== null && quote.feeNgn !== undefined && (
                <div className="flex items-center justify-between text-[11px] text-[var(--c-muted)]">
                  <span>Partna fee</span>
                  <span className="num">{naira(quote.feeNgn)}</span>
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={quoting || !partnaConfigured}
              className="flex-1 min-h-[42px] rounded-xl surface-muted border border-[var(--c-border)] text-xs font-semibold hover:bg-[var(--c-surface-2)] disabled:opacity-50"
            >
              {quoting ? 'Checking rate...' : 'Preview rate'}
            </button>
            <button
              type="button"
              disabled={ordering || !partnaConfigured}
              onClick={() => void handleStartInAppPayment()}
              className="btn-primary flex-1 min-h-[42px] rounded-xl text-xs font-semibold disabled:opacity-50"
            >
              {ordering
                ? 'Preparing account...'
                : partnaConfigured
                  ? 'Pay in-app now'
                  : 'Connect PARTNA_API_KEY'}
            </button>
          </div>
        </form>
      )}

      {step === 2 && order?.bankDetails && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Transfer right inside AJO
            </span>
            {secondsLeft !== null && (
              <span className="num inline-flex items-center gap-1 text-[11px] text-emerald-200">
                <Clock className="w-3.5 h-3.5" />
                {formatCountdown(secondsLeft)}
              </span>
            )}
          </div>

          <div className="rounded-lg bg-black/25 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] text-[var(--c-muted)]">
                  {order.bankDetails.bankName} · {order.bankDetails.accountName}
                </div>
                <div className="num text-lg font-extrabold tracking-wider">
                  {order.bankDetails.accountNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyText(order.bankDetails!.accountNumber, 'acct')}
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                aria-label="Copy bank account number"
              >
                {copiedField === 'acct' ? (
                  <Check className="w-4 h-4 text-emerald-300" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] text-[var(--c-muted)]">
                  Exact amount to send
                </div>
                <div className="num text-sm font-bold text-emerald-300">
                  {naira(order.bankDetails.amountNgn)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyText(String(order.bankDetails!.amountNgn), 'amt')}
                className="min-h-[30px] rounded-lg bg-white/10 hover:bg-white/20 px-2.5 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                {copiedField === 'amt' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-300" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-emerald-200/80 num">
            <span>Ref: {order.reference}</span>
            <span>Auto-checks every 10s</span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={resetFlow}
              className="min-h-[40px] rounded-xl surface-card px-3 text-xs font-semibold hover:bg-[var(--c-surface-2)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={checkingOrder}
              onClick={() => void checkPartnaOrderStatus(false)}
              className="btn-primary flex-1 min-h-[40px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingOrder ? 'animate-spin' : ''}`} />
              {checkingOrder ? 'Checking payment...' : "I've sent the money"}
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div
          className={`rounded-xl border p-4 space-y-3 text-xs ${
            orderState?.failed
              ? 'bg-red-500/10 border-red-500/30'
              : 'bg-emerald-500/10 border-emerald-500/30'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {orderState?.failed ? (
              <XCircle className="w-5 h-5 text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            )}
            <div>
              <div className="font-bold text-sm">
                {orderState?.failed
                  ? `Transfer ${orderState.status || 'expired'}`
                  : 'Payment confirmed in AJO'}
              </div>
              <div className="text-[11px] text-[var(--c-muted)]">
                {orderState?.failed
                  ? 'No funds were debited by AJO. You can generate a fresh transfer account.'
                  : `Settling ${orderState?.cryptoAmount ?? order?.estimatedAmountCrypto ?? ''} ${order?.asset || asset} directly to your Celo deposit wallet.`}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={resetFlow}
            className="btn-primary w-full min-h-[40px] rounded-xl text-xs font-semibold"
          >
            {orderState?.failed ? 'Try again' : 'Make another deposit'}
          </button>
        </div>
      )}

      {!loadingStatus && !partnaConfigured && (
        <div className="rounded-xl surface-muted p-3.5 space-y-1.5 text-[11px] text-[var(--c-muted)] leading-relaxed">
          <div className="font-semibold text-[var(--c-text)]">
            Built for zero-redirect checkout inside AJO
          </div>
          <div>
            Add <span className="num text-[var(--c-text)]">PARTNA_API_KEY</span> (and{' '}
            <span className="num text-[var(--c-text)]">PARTNA_WEBHOOK_SECRET</span>) in server secrets to switch live dynamic Nigerian bank accounts on right here — users stay inside AJO from amount to receipt.
          </div>
        </div>
      )}
    </section>
  );
};
