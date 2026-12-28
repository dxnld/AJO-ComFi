export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export interface WalletAllocationInput {
  availableNgn: number;
  usdcValueNgn: number;
  escrowNgn: number;
  pendingNgn: number;
}

export interface CircleSavingsSummary {
  totalSaved: number;
  targetTotal: number;
  poolTotal: number;
  percent: number;
  activeCount: number;
}

export interface LendingPoolSummary {
  openRequests: number;
  openOffers: number;
  activeLoans: number;
  repaidLoans: number;
  totalVolume: number;
}

export interface SplitAmountParts {
  whole: string;
  decimals: string;
}

/**
 * Splits a formatted currency number string (e.g. "980,450.00") into
 * whole ("980,450") and decimal (".00") segments for superscript rendering.
 */
export function splitFormattedAmount(value: string): SplitAmountParts {
  const clean = (value || '0').trim();
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx === -1) {
    return { whole: clean, decimals: '' };
  }
  return {
    whole: clean.slice(0, dotIdx),
    decimals: clean.slice(dotIdx),
  };
}

/**
 * Builds wallet allocation donut segments from real balances only.
 */
export function buildWalletAllocation(
  input: WalletAllocationInput,
): DonutSegment[] {
  const available = Math.max(0, Number(input.availableNgn) || 0);
  const usdc = Math.max(0, Number(input.usdcValueNgn) || 0);
  const reserved = Math.max(0, Number(input.escrowNgn) || 0);
  const pending = Math.max(0, Number(input.pendingNgn) || 0);

  return [
    { label: 'Available', value: available, color: '#3EB37A' },
    { label: 'USDC', value: usdc, color: '#c0b0ff' },
    { label: 'Reserved', value: reserved, color: '#1f7a4c' },
    { label: 'Pending', value: pending, color: '#45594e' },
  ];
}

/**
 * Summarizes real savings progress & pool total across non-archived circles.
 */
export function summarizeCircleSavings(
  circles: Array<{
    status?: string;
    contributionAmount?: number | string;
    memberLimit?: number;
    memberCount?: number;
    contributedCount?: number;
    currentCycle?: number;
  }>,
): CircleSavingsSummary {
  const active = circles.filter(
    (c) => c.status !== 'CANCELLED' && c.status !== 'ARCHIVED',
  );
  if (active.length === 0) {
    return {
      totalSaved: 0,
      targetTotal: 0,
      poolTotal: 0,
      percent: 0,
      activeCount: 0,
    };
  }

  let totalSaved = 0;
  let targetTotal = 0;
  let poolTotal = 0;

  for (const c of active) {
    const contrib = Math.max(0, Number(c.contributionAmount) || 0);
    const limit = Math.max(1, Number(c.memberLimit) || 1);
    const paid = Math.max(0, Number(c.contributedCount) || 0);
    const cyclePool = contrib * limit;
    poolTotal += cyclePool;
    targetTotal += cyclePool;
    totalSaved += Math.min(cyclePool, contrib * paid);
  }

  const percent =
    targetTotal > 0 ? Math.min(100, Math.round((totalSaved / targetTotal) * 100)) : 0;

  return {
    totalSaved,
    targetTotal,
    poolTotal,
    percent,
    activeCount: active.length,
  };
}

/**
 * Builds an SVG smooth sparkline path from a chronological series of amounts.
 * Returns a calm horizontal baseline when there is no transaction history.
 */
export function buildSparklinePath(
  values: number[],
  width = 160,
  height = 56,
  pad = 6,
): { linePath: string; areaPath: string; endX: number; endY: number } {
  const clean = values.filter((v) => Number.isFinite(v));
  const series = clean.length >= 2 ? clean : clean.length === 1 ? [0, clean[0]] : [0, 0];

  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min;
  const usableW = Math.max(1, width - pad * 2);
  const usableH = Math.max(1, height - pad * 2);

  const pts = series.map((v, i) => {
    const x = pad + (i / (series.length - 1)) * usableW;
    const norm = span === 0 ? 0.5 : (v - min) / span;
    const y = height - pad - norm * usableH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i += 1) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const cx = Number(((prev.x + curr.x) / 2).toFixed(1));
    d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
  }

  const last = pts[pts.length - 1];
  const area = `${d} L ${last.x} ${height} L ${pts[0].x} ${height} Z`;

  return { linePath: d, areaPath: area, endX: last.x, endY: last.y };
}

/**
 * Summarizes real P2P lending volumes into clean chart segments.
 */
export function summarizeLendingPool(
  listings: Array<{ direction?: string; amount?: number | string }>,
  loans: Array<{ status?: string; principal?: number | string; totalRepayment?: number | string }>,
): LendingPoolSummary & { segments: DonutSegment[] } {
  let openRequests = 0;
  let openOffers = 0;
  let activeLoans = 0;
  let repaidLoans = 0;

  for (const l of listings) {
    const amt = Math.max(0, Number(l.amount) || 0);
    if (l.direction === 'OFFER') {
      openOffers += amt;
    } else {
      openRequests += amt;
    }
  }

  for (const loan of loans) {
    const amt = Math.max(0, Number(loan.principal ?? loan.totalRepayment) || 0);
    if (loan.status === 'REPAID') {
      repaidLoans += amt;
    } else {
      activeLoans += amt;
    }
  }

  const totalVolume = openRequests + openOffers + activeLoans + repaidLoans;

  return {
    openRequests,
    openOffers,
    activeLoans,
    repaidLoans,
    totalVolume,
    segments: [
      { label: 'Offers', value: openOffers, color: '#3EB37A' },
      { label: 'Requests', value: openRequests, color: '#c0b0ff' },
      { label: 'Active', value: activeLoans, color: '#1f7a4c' },
      { label: 'Repaid', value: repaidLoans, color: '#45594e' },
    ],
  };
}
