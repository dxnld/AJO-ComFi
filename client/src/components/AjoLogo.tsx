import React from 'react';
import { getAjoScoreRating } from '../utils/scoreRating';
import {
  DonutSegment,
  buildSparklinePath,
  splitFormattedAmount,
} from '../utils/visualMetrics';

export const AjoLogo: React.FC<{ size?: number }> = ({ size = 40 }) => (
  <span
    className="inline-flex items-center justify-center rounded-full overflow-hidden bg-[#070d09] border border-emerald-500/35 shrink-0"
    style={{ width: size, height: size }}
  >
    <img
      src="/ajo-emblem-512.png"
      alt="AJO ComFi"
      className="w-full h-full object-cover"
    />
  </span>
);

export const SegmentedRing: React.FC<{
  total: number;
  paidCount: number;
  minePaid: boolean;
  size?: number;
  strokeWidth?: number;
  centerLabel?: React.ReactNode;
}> = ({
  total,
  paidCount,
  minePaid,
  size = 64,
  strokeWidth = 6,
  centerLabel,
}) => {
  const safeTotal = Math.max(1, Math.min(total || 1, 16));
  const scaledPaid =
    total > 16
      ? Math.round((paidCount / total) * safeTotal)
      : Math.min(paidCount, safeTotal);
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circ = 2 * Math.PI * r;
  const gap = safeTotal > 1 ? 4 : 0;
  const segLen = Math.max(2, circ / safeTotal - gap);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {Array.from({ length: safeTotal }).map((_, idx) => {
          const rot = -90 + (360 / safeTotal) * idx;
          const isMeSeg = minePaid && idx === 0 && scaledPaid > 0;
          const isPaid = idx < scaledPaid;
          const stroke = isMeSeg
            ? 'var(--c-lilac)'
            : isPaid
              ? 'currentColor'
              : 'var(--c-border)';
          return (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={stroke}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${segLen} ${circ}`}
              transform={`rotate(${rot} ${cx} ${cy})`}
              opacity={isPaid || isMeSeg ? 1 : 0.8}
            />
          );
        })}
      </svg>
      {centerLabel && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          {centerLabel}
        </div>
      )}
    </div>
  );
};

export const ScoreGaugeArc: React.FC<{ score: number }> = ({ score }) => {
  const clamped = Math.max(0, Math.min(1000, score));
  const pct = clamped / 1000;
  // Semi-circle arc from 180deg (left) to 0deg (right), center (120, 110), radius 86
  const cx = 120;
  const cy = 110;
  const r = 86;
  const startAngle = Math.PI;
  const endAngle = 0;
  const currentAngle = Math.PI * (1 - pct);
  const dotX = cx + r * Math.cos(currentAngle);
  const dotY = cy - r * Math.sin(currentAngle);

  const arcPath = (a1: number, a2: number) => {
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy - r * Math.sin(a1);
    const x2 = cx + r * Math.cos(a2);
    const y2 = cy - r * Math.sin(a2);
    return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
  };

  const rating = getAjoScoreRating(clamped);

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-[240px] h-[132px]">
        <svg viewBox="0 0 240 132" className="w-full h-full">
          <path
            d={arcPath(startAngle, endAngle)}
            fill="none"
            stroke="var(--c-surface-2)"
            strokeWidth="12"
            strokeLinecap="round"
          />
          {pct > 0.01 && (
            <path
              d={arcPath(startAngle, currentAngle)}
              fill="none"
              stroke={rating.strokeColor}
              strokeWidth="12"
              strokeLinecap="round"
            />
          )}
          <circle
            cx={dotX}
            cy={dotY}
            r="8"
            fill={rating.strokeColor}
            stroke="var(--c-surface)"
            strokeWidth="3"
          />
        </svg>
        <div className="absolute inset-x-0 bottom-3 flex flex-col items-center">
          <div className="num text-4xl font-extrabold tracking-tight leading-none">
            {clamped}
          </div>
          <span
            data-testid="ajo-score-rating-badge"
            className={`text-[11px] font-bold mt-1.5 px-2.5 py-0.5 rounded-full ${rating.badgeClass}`}
          >
            {rating.label}
          </span>
        </div>
      </div>
      <div className="w-[200px] flex justify-between text-xs text-[var(--c-muted)] num -mt-1">
        <span>0</span>
        <span>600</span>
        <span>1,000</span>
      </div>
    </div>
  );
};

export const SuperscriptAmount: React.FC<{
  symbol?: string;
  value: string;
  className?: string;
  symbolClassName?: string;
  decimalClassName?: string;
}> = ({
  symbol,
  value,
  className = '',
  symbolClassName = 'opacity-75 font-bold',
  decimalClassName = 'text-[0.48em] font-semibold opacity-65 align-top ml-[1px]',
}) => {
  const { whole, decimals } = splitFormattedAmount(value);
  return (
    <span className={`num inline-flex items-baseline leading-none ${className}`}>
      {symbol ? <span className={symbolClassName}>{symbol}</span> : null}
      <span>{whole}</span>
      {decimals ? <span className={decimalClassName}>{decimals}</span> : null}
    </span>
  );
};

export const AllocationDonut: React.FC<{
  segments: DonutSegment[];
  size?: number;
  strokeWidth?: number;
  centerLabel?: React.ReactNode;
}> = ({ segments, size = 112, strokeWidth = 17, centerLabel }) => {
  const r = (size - strokeWidth) / 2 - 2;
  const cx = size / 2;
  const cy = size / 2;
  const circ = 2 * Math.PI * r;
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const gap = 3;

  let offsetAcc = 0;
  const rendered = total > 0 ? segments.filter((s) => s.value > 0) : [];

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="var(--c-surface-2)"
          strokeWidth={strokeWidth}
        />
        {rendered.map((seg) => {
          const rawLen = (seg.value / total) * circ;
          const segLen = Math.max(2, rawLen - (rendered.length > 1 ? gap : 0));
          const dashOffset = -offsetAcc;
          offsetAcc += rawLen;
          return (
            <circle
              key={seg.label}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${segLen} ${circ}`}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${cx} ${cy})`}
            />
          );
        })}
      </svg>
      {centerLabel && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
          {centerLabel}
        </div>
      )}
    </div>
  );
};

export const CircleSparkline: React.FC<{
  values: number[];
  idSuffix?: string;
}> = ({ values, idSuffix = 'main' }) => {
  const { linePath, areaPath, endX, endY } = buildSparklinePath(values, 160, 58, 7);
  const gradLine = `ajoSparkLine-${idSuffix}`;
  const gradFill = `ajoSparkFill-${idSuffix}`;

  return (
    <svg viewBox="0 0 160 58" className="w-full h-[58px] block" aria-hidden="true">
      <defs>
        <linearGradient id={gradLine} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1f7a4c" />
          <stop offset="55%" stopColor="#3EB37A" />
          <stop offset="100%" stopColor="#c0b0ff" />
        </linearGradient>
        <linearGradient id={gradFill} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3EB37A" stopOpacity="0.28" />
          <stop offset="55%" stopColor="#796EE6" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#0f1913" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradFill})`} />
      <path
        d={linePath}
        fill="none"
        stroke={`url(#${gradLine})`}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={endX} cy={endY} r="3.5" fill="#c0b0ff" />
    </svg>
  );
};
