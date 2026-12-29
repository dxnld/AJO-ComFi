export type AjoScoreBandId = 'AT_RISK' | 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';

export interface AjoScoreRating {
  id: AjoScoreBandId;
  label: string;
  range: string;
  min: number;
  max: number;
  summary: string;
  strokeColor: string;
  badgeClass: string;
}

// Matches Ajo PRD v2.0 Section 11.3 Score Tiers
export const AJO_SCORE_RATINGS: AjoScoreRating[] = [
  {
    id: 'AT_RISK',
    label: 'At Risk',
    range: '0–199',
    min: 0,
    max: 199,
    summary: 'High Risk · Limited features; cannot borrow; community access restricted',
    strokeColor: '#e11d48',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  {
    id: 'BRONZE',
    label: 'Bronze',
    range: '200–399',
    min: 200,
    max: 399,
    summary: 'Needs Improvement · Reduced loan eligibility; early withdrawal disabled',
    strokeColor: '#9ca3af',
    badgeClass: 'bg-[var(--c-surface-2)] text-[var(--c-muted)]',
  },
  {
    id: 'SILVER',
    label: 'Silver',
    range: '400–599',
    min: 400,
    max: 599,
    summary: 'Building Trust · Standard limits; visible progress toward Gold',
    strokeColor: '#c0b0ff',
    badgeClass: 'bg-[#c0b0ff]/20 text-[#5a43a8] dark:text-[#d8ceff]',
  },
  {
    id: 'GOLD',
    label: 'Gold',
    range: '600–799',
    min: 600,
    max: 799,
    summary: 'Reliable · High loan limits; can join score-gated communities',
    strokeColor: '#3EB37A',
    badgeClass: 'bg-[#3EB37A]/15 text-[#1f7a4c] dark:text-[#7ee2b0]',
  },
  {
    id: 'PLATINUM',
    label: 'Platinum',
    range: '800–1,000',
    min: 800,
    max: 1000,
    summary: 'Highly Trusted · Highest loan limits; featured in feed; priority support',
    strokeColor: '#1f7a4c',
    badgeClass: 'bg-[#3EB37A]/20 text-[#1f7a4c] dark:text-[#7ee2b0]',
  },
];

export function getAjoScoreRating(score: number): AjoScoreRating {
  const clamped = Math.max(0, Math.min(1000, Math.round(Number(score) || 0)));
  return (
    AJO_SCORE_RATINGS.find((band) => clamped >= band.min && clamped <= band.max) ||
    AJO_SCORE_RATINGS[2]
  );
}
