import test from 'node:test';
import assert from 'node:assert/strict';
import { txFullLabel, txReceiptDetails, txShortLabel } from './txDisplay';
import { Transaction } from '../types';

const makeTx = (overrides: Partial<Transaction>): Transaction => ({
  id: 'tx-1',
  reference: 'REF-1',
  type: 'WITHDRAWAL',
  amount: 1.94,
  status: 'COMPLETED',
  createdAt: '2026-12-17T12:00:00Z',
  metadata: {},
  ...overrides,
});

test('crypto withdrawal row shows only asset symbol while receipt keeps full details', () => {
  const tx = makeTx({
    type: 'WITHDRAWAL',
    metadata: {
      rail: 'CRYPTO_WITHDRAW',
      asset: 'USDC',
      network: 'Celo Mainnet',
      shortNetwork: 'Celo',
      toAddress: '0xabc123',
      txHash: '0xhash',
    },
  });
  assert.equal(txShortLabel(tx), 'USDC');
  assert.equal(txFullLabel(tx), 'USDC withdrawal (Celo)');
  const details = txReceiptDetails(tx);
  assert.ok(details.some((d) => d.label === 'Network' && d.value === 'Celo Mainnet'));
  assert.ok(details.some((d) => d.label === 'Destination' && d.value === '0xabc123'));
  assert.ok(details.some((d) => d.label === 'Tx hash' && d.value === '0xhash'));
});

test('all common transaction types use concise list labels', () => {
  assert.equal(
    txShortLabel(makeTx({ type: 'DEPOSIT', metadata: { rail: 'CELO_USDC', asset: 'USDC' } })),
    'USDC',
  );
  assert.equal(
    txShortLabel(makeTx({ type: 'DEPOSIT', metadata: { rail: 'CELO_CNGN' } })),
    'cNGN',
  );
  assert.equal(
    txShortLabel(makeTx({ type: 'WITHDRAWAL', metadata: { rail: 'CELO_CNGN' } })),
    'cNGN',
  );
  assert.equal(
    txShortLabel(makeTx({ type: 'DEPOSIT', metadata: {} })),
    'NGN',
  );
  assert.equal(
    txShortLabel(makeTx({ type: 'WITHDRAWAL', metadata: { bankName: 'GTBank' } })),
    'Bank',
  );
  assert.equal(
    txShortLabel(makeTx({ type: 'TRANSFER_OUT', metadata: { toUsername: 'terh' } })),
    '@terh',
  );
  assert.equal(
    txShortLabel(makeTx({ type: 'TRANSFER_IN', metadata: { fromUsername: 'ada' } })),
    '@ada',
  );
  assert.equal(
    txShortLabel(makeTx({ type: 'CONTRIBUTION', metadata: { communityName: 'Market Women' } })),
    'Market Women',
  );
  assert.equal(
    txShortLabel(makeTx({ type: 'PAYOUT', metadata: { communityName: 'Market Women' } })),
    'Market Women',
  );
});
