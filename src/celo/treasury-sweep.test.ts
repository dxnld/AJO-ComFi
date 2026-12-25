import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { ethers } from 'ethers';
import {
  computeGasTopUpWei,
  computeRequiredGasWei,
  deriveDepositSigner,
  pickRecommendedPayoutRouteId,
  shouldSweepTokenBalance,
} from './treasury-sweep';

const TEST_MNEMONIC =
  'test test test test test test test test test test test junk';

test('shouldSweepTokenBalance skips zero/dust and accepts sweepable balances', () => {
  assert.equal(shouldSweepTokenBalance(0n, 6), false);
  assert.equal(shouldSweepTokenBalance(10_000n, 6), false); // 0.01 USDC < 0.05
  assert.equal(shouldSweepTokenBalance(50_000n, 6), true); // 0.05 USDC
  assert.equal(shouldSweepTokenBalance(1_954_085n, 6), true); // 1.954085 USDC
  assert.equal(shouldSweepTokenBalance(10_000_000n, 6, 50), false); // 10 cNGN < 50
  assert.equal(shouldSweepTokenBalance(100_000_000n, 6, 50), true); // 100 cNGN
});

test('computeRequiredGasWei and computeGasTopUpWei calculate exact gas buffers and shortfall', () => {
  const req = computeRequiredGasWei(65_000n, 200_000_000_000n, 13500);
  // 65000 * 200e9 = 13e15 wei; * 1.35 = 17.55e15 wei (0.01755 CELO)
  assert.equal(req, 17_550_000_000_000_000n);
  assert.equal(computeGasTopUpWei(0n, req), req);
  assert.equal(computeGasTopUpWei(10_000_000_000_000_000n, req), 7_550_000_000_000_000n);
  assert.equal(computeGasTopUpWei(req + 1n, req), 0n);
});

test('deriveDepositSigner derives deterministic EVM addresses by HD index', () => {
  const w0 = deriveDepositSigner(TEST_MNEMONIC, 0);
  const w1 = deriveDepositSigner(TEST_MNEMONIC, 1);
  assert.equal(ethers.isAddress(w0.address), true);
  assert.equal(ethers.isAddress(w1.address), true);
  assert.notEqual(w0.address, w1.address);
  assert.equal(
    w0.address,
    ethers.HDNodeWallet.fromPhrase(TEST_MNEMONIC, undefined, "m/44'/60'/0'/0/0").address,
  );
});

test('pickRecommendedPayoutRouteId prefers ready Celo USDC, then ready Celo, then any ready route', () => {
  assert.equal(
    pickRecommendedPayoutRouteId([
      { id: 'base_usdc', chainId: 8453, payoutReady: false },
      { id: 'celo_usdc', chainId: 42220, payoutReady: true },
    ]),
    'celo_usdc',
  );
  assert.equal(
    pickRecommendedPayoutRouteId([
      { id: 'base_usdc', chainId: 8453, payoutReady: true },
      { id: 'celo_usdc', chainId: 42220, payoutReady: false },
    ]),
    'base_usdc',
  );
  assert.equal(
    pickRecommendedPayoutRouteId([
      { id: 'base_usdc', chainId: 8453, payoutReady: false },
      { id: 'celo_usdc', chainId: 42220, payoutReady: false },
    ]),
    'celo_usdc',
  );
});
