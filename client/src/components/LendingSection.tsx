import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { apiCall, naira, shortDate } from '../api';
import {
  LendingStatus,
  LendLoanItem,
  LoanListingItem,
  ReviewData,
  TabName,
  User,
  WalletBalance,
} from '../types';
import { SpiderEmptyState } from './SpiderEmptyState';
import { AjoSelect } from './AjoSelect';
import { AllocationDonut, SuperscriptAmount } from './AjoLogo';
import { summarizeLendingPool } from '../utils/visualMetrics';

export const LendingSection: React.FC<{
  user: User;
  onNavigate: (tab: TabName) => void;
  onRefresh: () => Promise<void>;
  onReviewThenPin: (data: ReviewData) => void;
  onNotify: (msg: string, bad?: boolean) => void;
}> = ({ user, onNavigate, onRefresh, onReviewThenPin, onNotify }) => {
  const [status, setStatus] = useState<LendingStatus | null>(null);
  const [listings, setListings] = useState<LoanListingItem[]>([]);
  const [myLoans, setMyLoans] = useState<LendLoanItem[]>([]);
  const [interestRange, setInterestRange] = useState<'any' | '0' | '1-5' | '6-15' | '16-30'>('any');
  const [minScoreFilter, setMinScoreFilter] = useState<'any' | '600' | '700' | '800'>('any');
  const [amountRange, setAmountRange] = useState<'any' | 'under-25k' | '25k-100k' | '100k-250k' | '250k-plus'>('any');

  const load = async () => {
    try {
      const st = await apiCall<LendingStatus>('/lending/status');
      if (st.enabled && user.ajoScore >= st.minScore) {
        const [ls, ml] = await Promise.all([
          apiCall<LoanListingItem[]>('/lending/listings'),
          apiCall<LendLoanItem[]>('/lending/my-loans'),
        ]);
        setListings(ls);
        setMyLoans(ml);
      }
      setStatus(st);
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  useEffect(() => {
    void load();
  }, [user.ajoScore]);

  const filteredListings = useMemo(() => {
    return listings.filter((l) => {
      const rate = Number(l.interestRate);
      const amt = Number(l.amount);
      const score = Number(l.creatorScore);

      if (interestRange !== 'any') {
        if (interestRange === '0' && rate !== 0) return false;
        if (interestRange === '1-5' && (rate <= 0 || rate > 5)) return false;
        if (interestRange === '6-15' && (rate < 6 || rate > 15)) return false;
        if (interestRange === '16-30' && (rate < 16 || rate > 30)) return false;
      }

      if (minScoreFilter !== 'any' && score < Number(minScoreFilter)) {
        return false;
      }

      if (amountRange === 'under-25k' && amt >= 25000) return false;
      if (amountRange === '25k-100k' && (amt < 25000 || amt > 100000)) return false;
      if (amountRange === '100k-250k' && (amt <= 100000 || amt > 250000)) return false;
      if (amountRange === '250k-plus' && amt <= 250000) return false;

      return true;
    });
  }, [listings, interestRange, minScoreFilter, amountRange]);

  const poolSummary = useMemo(
    () => summarizeLendingPool(listings, myLoans),
    [listings, myLoans],
  );

  const hasActiveFilter =
    interestRange !== 'any' ||
    minScoreFilter !== 'any' ||
    amountRange !== 'any';

  const resetFilters = () => {
    setInterestRange('any');
    setMinScoreFilter('any');
    setAmountRange('any');
  };

  if (!status) {
    return (
      <div className="max-w-lg mx-auto surface-card rounded-2xl p-6 text-sm text-[var(--c-muted)]">
        Loading...
      </div>
    );
  }

  if (!status.enabled || user.ajoScore < status.minScore) {
    const disabledByFlag = !status.enabled;
    return (
      <div className="max-w-lg mx-auto space-y-5">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          P2P Lending
        </h1>

        <div className="surface-card rounded-2xl py-10 px-6 flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-full surface-muted flex items-center justify-center mb-4 text-[var(--c-lilac)]">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg font-bold">
            {disabledByFlag ? 'Lending is not open yet' : 'Lending is locked'}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[var(--c-muted)] max-w-xs leading-relaxed">
            {disabledByFlag
              ? 'Opens after beta (600+ Ajo Score required).'
              : `Requires Ajo Score ${status.minScore}+. Yours is ${user.ajoScore}.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('score')}
          className="btn-primary w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
        >
          <ShieldCheck className="w-4 h-4" />
          See my Ajo Score
        </button>
      </div>
    );
  }

  const handleBid = async (listingId: string) => {
    try {
      await apiCall(`/lending/listings/${listingId}/bid`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      onNotify('Application sent');
      await load();
    } catch (e: any) {
      onNotify(e.message, true);
    }
  };

  const handleAcceptBid = (bidId: string, listing: LoanListingItem) => {
    onReviewThenPin({
      screenTitle: 'Review loan',
      summaryVerb: 'Funding loan',
      summaryTarget: `${listing.termDays} days · ${listing.interestRate}%`,
      title: `Fund ${naira(listing.amount)} loan`,
      subtitle: `${listing.interestRate}% · ${listing.termDays} days`,
      amount: listing.amount,
      rows: [
        { label: 'Principal', value: naira(listing.amount) },
        { label: 'Interest', value: `${listing.interestRate}%` },
        { label: 'Term', value: `${listing.termDays} days` },
      ],
      back: 'lending',
      pinLabel: 'Confirm loan funding',
      exec: async (pin) => {
        const res = await apiCall(`/lending/bids/${bidId}/accept`, {
          method: 'POST',
          body: JSON.stringify({ pin }),
        });
        await Promise.all([load(), onRefresh()]);
        return {
          title: 'Loan activated',
          amount: listing.amount,
          reference: res.reference,
          status: 'ACTIVE',
          details: [{ label: 'Term', value: `${listing.termDays} days` }],
          back: 'lending',
        };
      },
    });
  };

  const handleRepay = (loan: LendLoanItem) => {
    onReviewThenPin({
      screenTitle: 'Review repayment',
      summaryVerb: 'Repaying loan',
      summaryTarget: `to @${loan.lenderUsername}`,
      title: `Repay ${naira(loan.totalRepayment)} loan`,
      subtitle: `To @${loan.lenderUsername}`,
      amount: loan.totalRepayment,
      rows: [
        { label: 'Principal', value: naira(loan.principal) },
        { label: 'Total repayment', value: naira(loan.totalRepayment) },
        { label: 'Lender', value: `@${loan.lenderUsername}` },
      ],
      back: 'lending',
      pinLabel: `to @${loan.lenderUsername}`,
      exec: async (pin) => {
        const res = await apiCall(`/lending/loans/${loan.id}/repay`, {
          method: 'POST',
          body: JSON.stringify({ pin }),
        });
        await Promise.all([load(), onRefresh()]);
        return {
          title: 'Loan repaid',
          amount: loan.totalRepayment,
          reference: res.reference,
          status: 'REPAID',
          details: [{ label: 'Lender', value: `@${loan.lenderUsername}` }],
          back: 'lending',
        };
      },
    });
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <h1 className="font-display text-2xl font-extrabold tracking-tight">
        P2P Lending
      </h1>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('request-loan')}
          className="btn-primary min-h-[48px] rounded-[16px] text-sm font-bold"
        >
          Request a loan
        </button>
        <button
          type="button"
          onClick={() => onNavigate('offer-lend')}
          className="ajo-outline-lilac min-h-[48px] rounded-[16px] text-sm font-bold"
        >
          Offer to lend
        </button>
      </div>

      <section className="surface-card rounded-[22px] p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-[var(--c-muted)] mb-1">
              Interest rate
            </label>
            <AjoSelect
              value={interestRange}
              onChange={(val) => setInterestRange(val as typeof interestRange)}
              ariaLabel="Filter by interest rate"
              options={[
                { value: 'any', label: 'All rates' },
                { value: '0', label: 'Halal' },
                { value: '1-5', label: '1% – 5%' },
                { value: '6-15', label: '6% – 15%' },
                { value: '16-30', label: '16% – 30%' },
              ]}
            />
          </div>

          <div>
            <label className="block text-[11px] text-[var(--c-muted)] mb-1">
              Ajo Score
            </label>
            <AjoSelect
              value={minScoreFilter}
              onChange={(val) =>
                setMinScoreFilter(val as typeof minScoreFilter)
              }
              ariaLabel="Filter by minimum Ajo Score"
              options={[
                { value: 'any', label: 'Any score' },
                { value: '600', label: '600+' },
                { value: '700', label: '700+' },
                { value: '800', label: '800+' },
              ]}
            />
          </div>

          <div>
            <label className="block text-[11px] text-[var(--c-muted)] mb-1">
              Amount
            </label>
            <AjoSelect
              value={amountRange}
              onChange={(val) => setAmountRange(val as typeof amountRange)}
              ariaLabel="Filter by loan amount"
              options={[
                { value: 'any', label: 'Any amount' },
                { value: 'under-25k', label: `Under ${naira(25000)}` },
                {
                  value: '25k-100k',
                  label: `${naira(25000)} – ${naira(100000)}`,
                },
                {
                  value: '100k-250k',
                  label: `${naira(100000)} – ${naira(250000)}`,
                },
                { value: '250k-plus', label: `Over ${naira(250000)}` },
              ]}
            />
          </div>
        </div>

        {hasActiveFilter && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[var(--c-lilac)] hover:underline whitespace-nowrap"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      <section className="space-y-2.5">
        <h2 className="font-display text-base font-bold">
          Open requests & offers
        </h2>
        {filteredListings.length === 0 ? (
          <div className="surface-card rounded-2xl">
            <SpiderEmptyState
              compact
              title={
                hasActiveFilter
                  ? 'No loans match your filters'
                  : 'No open requests right now'
              }
              actionLabel={hasActiveFilter ? 'Clear filters' : undefined}
              onAction={hasActiveFilter ? resetFilters : undefined}
            />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredListings.map((l) => {
              const rateIsHalal = Number(l.interestRate) === 0;
              const formattedAmt = naira(l.amount);
              const sym = formattedAmt.replace(/[\d,.\s]+$/, '').replace(/\d.*/, '') || '₦';
              const numVal = formattedAmt.replace(/^[^\d]+/, '');
              return (
              <div
                key={l.id}
                className="surface-card rounded-[22px] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                        l.direction === 'OFFER' ? 'ajo-icon-emerald' : 'ajo-icon-lilac'
                      }`}
                    >
                      {(l.creatorDisplayName || 'M').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">
                        {l.creatorDisplayName}
                      </div>
                      <div className="text-[11px] text-[var(--c-muted)]">
                        {l.direction === 'OFFER' ? 'Offer to lend' : 'Loan request'} · {l.termDays} days
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                      rateIsHalal
                        ? 'ajo-icon-lilac'
                        : 'ajo-icon-emerald'
                    }`}
                  >
                    {rateIsHalal ? 'Halal' : `${l.interestRate}%`}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1 border-t border-[var(--c-border)]">
                  <div className="space-y-1">
                    <SuperscriptAmount
                      symbol={sym}
                      value={numVal}
                      className="text-xl font-extrabold text-[var(--c-text)]"
                    />
                    <div className="text-[11px] text-[var(--c-muted)]">
                      Score <span className="num font-bold text-[var(--c-text)]">{l.creatorScore}</span>
                    </div>
                  </div>
                  {!l.isMine ? (
                    <button
                      type="button"
                      onClick={() => handleBid(l.id)}
                      className="btn-primary min-h-[38px] rounded-xl px-4 inline-flex items-center gap-1 text-xs font-bold shrink-0"
                    >
                      <span>{l.direction === 'OFFER' ? 'Apply' : 'Fund'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiCall(`/lending/listings/${l.id}/cancel`, {
                          method: 'POST',
                        });
                        await Promise.all([load(), onRefresh()]);
                      }}
                      className="min-h-[36px] rounded-xl px-3 surface-muted text-xs font-semibold text-red-400 hover:bg-red-500/10 shrink-0"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {l.isMine &&
                  l.bids.filter((b) => b.status === 'PENDING').length > 0 && (
                    <div className="space-y-2 pt-1">
                      {l.bids
                        .filter((b) => b.status === 'PENDING')
                        .map((b) => (
                          <div
                            key={b.id}
                            className="surface-muted rounded-xl p-3 flex items-center justify-between gap-3 text-xs"
                          >
                            <span>
                              @{b.bidderUsername} (Score{' '}
                              <span className="num">{b.bidderScore}</span>)
                            </span>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleAcceptBid(b.id, l)}
                                className="btn-primary px-3 py-1.5 rounded-lg font-semibold"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiCall(`/lending/bids/${b.id}/reject`, {
                                    method: 'POST',
                                  });
                                  await load();
                                }}
                                className="surface-card px-3 py-1.5 rounded-lg font-semibold"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
              </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5">
        <AllocationDonut
          segments={poolSummary.segments}
          size={112}
          strokeWidth={16}
          centerLabel={
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--c-muted)]">
              Pool
            </span>
          }
        />
        <div className="flex-1 min-w-0 w-full space-y-2.5 text-center sm:text-left">
          <div>
            <div className="text-xs text-[var(--c-muted)]">
              Lending Pool Overview
            </div>
            <div className="num text-xl font-extrabold text-[var(--c-text)] mt-0.5">
              {naira(poolSummary.totalVolume)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            {poolSummary.segments.map((seg) => (
              <div key={seg.label} className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="text-[var(--c-muted)] truncate">{seg.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="font-display text-base font-bold">My loans</h2>
        {myLoans.length === 0 ? (
          <div className="surface-card rounded-2xl">
            <SpiderEmptyState
              compact
              title="No active loans yet"
            />
          </div>
        ) : (
          <div className="surface-card rounded-2xl divide-y divide-[var(--c-border)]">
            {myLoans.map((loan) => (
              <div
                key={loan.id}
                className="p-4 flex items-center justify-between gap-4"
              >
                <div>
                  <div className="text-sm font-bold">
                    {loan.role === 'BORROWER' ? 'Borrowed from' : 'Lent to'} @
                    {loan.role === 'BORROWER'
                      ? loan.lenderUsername
                      : loan.borrowerUsername}
                  </div>
                  <div className="text-xs text-[var(--c-muted)]">
                    Total{' '}
                    <span className="num font-semibold text-[var(--c-text)]">
                      {naira(loan.totalRepayment)}
                    </span>{' '}
                    · Due {shortDate(loan.dueAt)} · {loan.status}
                  </div>
                </div>
                {loan.role === 'BORROWER' &&
                  (loan.status === 'ACTIVE' || loan.status === 'LATE') && (
                    <button
                      type="button"
                      onClick={() => handleRepay(loan)}
                      className="btn-primary min-h-[40px] rounded-xl px-4 text-xs font-semibold"
                    >
                      Repay
                    </button>
                  )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const RequestLoanPage: React.FC<{
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onReviewThenPin: (data: ReviewData) => void;
}> = ({ onBack, onRefresh, onReviewThenPin }) => {
  const [amount, setAmount] = useState('50000');
  const [termDays, setTermDays] = useState('30');
  const [interestRate, setInterestRate] = useState('5');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount);
    const numRate = Number(interestRate);
    const numTerm = Number(termDays);

    onReviewThenPin({
      screenTitle: 'Review request',
      summaryVerb: 'Requesting loan',
      summaryTarget: `${numRate}% max interest · ${numTerm} days`,
      title: `Request ${naira(numAmt)} loan`,
      subtitle: `${numRate}% interest · ${numTerm} days`,
      amount: numAmt,
      rows: [
        { label: 'Amount', value: naira(numAmt) },
        { label: 'Repay within', value: `${numTerm} days` },
        { label: 'Highest interest', value: `${numRate}%` },
      ],
      back: 'request-loan',
      pinLabel: 'Confirm loan request',
      exec: async (pin) => {
        const created = await apiCall('/lending/listings', {
          method: 'POST',
          body: JSON.stringify({
            direction: 'REQUEST',
            amount: numAmt,
            interestRate: numRate,
            termDays: numTerm,
            pin,
          }),
        });
        await onRefresh();
        return {
          title: 'Loan request posted',
          amount: numAmt,
          reference: created.id,
          status: 'OPEN',
          details: [{ label: 'Term', value: `${numTerm} days` }],
          back: 'lending',
        };
      },
    });
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-lg mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display text-lg font-bold">Request a loan</h1>
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          Amount (₦)
        </label>
        <input
          type="number"
          min={1000}
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
        />
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          Repay within (days)
        </label>
        <input
          type="number"
          min={1}
          max={90}
          required
          value={termDays}
          onChange={(e) => setTermDays(e.target.value)}
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
        />
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          Highest interest you accept (%)
        </label>
        <input
          type="number"
          min={0}
          max={30}
          required
          value={interestRate}
          onChange={(e) => setInterestRate(e.target.value)}
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
        />
      </div>

      <button
        type="submit"
        className="btn-primary w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
      >
        <Check className="w-4 h-4" />
        Post request
      </button>
    </form>
  );
};

export const OfferLendPage: React.FC<{
  wallet: WalletBalance;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onReviewThenPin: (data: ReviewData) => void;
}> = ({ wallet, onBack, onRefresh, onReviewThenPin }) => {
  const [amount, setAmount] = useState('100000');
  const [interestRate, setInterestRate] = useState('4');
  const [termDays, setTermDays] = useState('30');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount);
    const numRate = Number(interestRate);
    const numTerm = Number(termDays);

    onReviewThenPin({
      screenTitle: 'Review loan offer',
      summaryVerb: 'Offering to lend',
      summaryTarget: `${numRate}% interest · up to ${numTerm} days`,
      title: `Escrow ${naira(numAmt)} loan offer`,
      subtitle: `${numRate}% interest · ${numTerm} days`,
      amount: numAmt,
      rows: [
        { label: 'Amount to lend', value: naira(numAmt) },
        { label: 'Interest you ask', value: `${numRate}%` },
        { label: 'Longest term', value: `${numTerm} days` },
      ],
      back: 'offer-lend',
      pinLabel: 'Confirm lender offer (escrow)',
      exec: async (pin) => {
        const created = await apiCall('/lending/listings', {
          method: 'POST',
          body: JSON.stringify({
            direction: 'OFFER',
            amount: numAmt,
            interestRate: numRate,
            termDays: numTerm,
            pin,
          }),
        });
        await onRefresh();
        return {
          title: 'Loan offer published',
          amount: numAmt,
          reference: created.id,
          status: 'OPEN',
          details: [{ label: 'Longest term', value: `${numTerm} days` }],
          back: 'lending',
        };
      },
    });
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-lg mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display text-lg font-bold">Offer to lend</h1>
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          Amount to lend (₦)
        </label>
        <input
          type="number"
          min={1000}
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
        />
        <p className="text-[11px] text-[var(--c-muted)] mt-1 num">
          Available: {naira(wallet.available)}
        </p>
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          Interest you ask (%)
        </label>
        <input
          type="number"
          min={0}
          max={30}
          required
          value={interestRate}
          onChange={(e) => setInterestRate(e.target.value)}
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
        />
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          Longest term (days)
        </label>
        <input
          type="number"
          min={1}
          max={90}
          required
          value={termDays}
          onChange={(e) => setTermDays(e.target.value)}
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
        />
      </div>

      <button
        type="submit"
        className="btn-primary w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
      >
        <Lock className="w-4 h-4" />
        Continue to PIN
      </button>
    </form>
  );
};
