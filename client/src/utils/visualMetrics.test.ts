import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSparklinePath,
  buildWalletAllocation,
  splitFormattedAmount,
  summarizeCircleSavings,
  summarizeLendingPool,
} from './visualMetrics';

test('splitFormattedAmount separates whole and decimal portions', () => {
  assert.deepEqual(splitFormattedAmount('980,450.00'), {
    whole: '980,450',
    decimals: '.00',
  });
  assert.deepEqual(splitFormattedAmount('12,500'), {
    whole: '12,500',
    decimals: '',
  });
});

test('buildWalletAllocation clamps negatives and preserves real labels', () => {
  const segs = buildWalletAllocation({
    availableNgn: 1000,
    usdcValueNgn: -50,
    escrowNgn: 250,
    pendingNgn: 100,
  });
  assert.deepEqual(
    segs.map((s) => [s.label, s.value]),
    [
      ['Available', 1000],
      ['USDC', 0],
      ['Reserved', 250],
      ['Pending', 100],
    ],
  );
});

test('summarizeCircleSavings ignores archived/cancelled circles and caps percent at 100', () => {
  const res = summarizeCircleSavings([
    { status: 'CANCELLED', contributionAmount: 50000, memberLimit: 5, contributedCount: 5 },
    { status: 'ACTIVE', contributionAmount: 10000, memberLimit: 4, contributedCount: 3 },
  ]);
  assert.equal(res.activeCount, 1);
  assert.equal(res.poolTotal, 40000);
  assert.equal(res.totalSaved, 30000);
  assert.equal(res.percent, 75);
});

test('buildSparklinePath returns valid path for empty and positive series', () => {
  const empty = buildSparklinePath([]);
  assert.ok(empty.linePath.startsWith('M '));
  assert.ok(empty.areaPath.endsWith(' Z'));

  const up = buildSparklinePath([100, 200, 180, 320]);
  assert.ok(up.linePath.includes('C '));
  assert.ok(up.endY < empty.endY);
});

test('summarizeLendingPool categorizes listings and loans cleanly', () => {
  const res = summarizeLendingPool(
    [
      { direction: 'OFFER', amount: 50000 },
      { direction: 'REQUEST', amount: 25000 },
    ],
    [
      { status: 'ACTIVE', principal: 30000 },
      { status: 'REPAID', principal: 15000 },
    ],
  );
  assert.equal(res.totalVolume, 120000);
  assert.equal(res.openOffers, 50000);
  assert.equal(res.openRequests, 25000);
  assert.equal(res.activeLoans, 30000);
  assert.equal(res.repaidLoans, 15000);
});
