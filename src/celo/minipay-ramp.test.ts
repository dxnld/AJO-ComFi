import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildFonbnkSignature,
  createMiniPayRampOrder,
  fetchMiniPayRampQuote,
  getMiniPayRampStatus,
  isValidEvmAddress,
  normalizeRampAsset,
  validateRampAmountNgn,
  validateRampBaseUrl,
} from './minipay-ramp';

test('validateRampBaseUrl enforces HTTPS and provider host allowlist', () => {
  assert.equal(
    validateRampBaseUrl('https://api.getpartna.com/v4', 'https://api.getpartna.com'),
    'https://api.getpartna.com',
  );
  assert.equal(
    validateRampBaseUrl('https://sandbox-api.fonbnk.com', 'https://sandbox-api.fonbnk.com'),
    'https://sandbox-api.fonbnk.com',
  );
  assert.throws(() =>
    validateRampBaseUrl('http://api.getpartna.com', 'https://api.getpartna.com'),
  );
  assert.throws(() =>
    validateRampBaseUrl('https://evil.example.com', 'https://api.getpartna.com'),
  );
  assert.throws(() =>
    validateRampBaseUrl('https://127.0.0.1:8080', 'https://api.getpartna.com'),
  );
});

test('amount, asset, and EVM address validators accept valid inputs and reject bad ones', () => {
  assert.equal(validateRampAmountNgn(5000), 5000);
  assert.equal(validateRampAmountNgn(12500.556), 12500.56);
  assert.throws(() => validateRampAmountNgn(100));
  assert.throws(() => validateRampAmountNgn(10_000_000));
  assert.throws(() => validateRampAmountNgn(NaN));

  assert.equal(normalizeRampAsset('usdc'), 'USDC');
  assert.equal(normalizeRampAsset('USDT'), 'USDT');
  assert.equal(normalizeRampAsset('cusd'), 'cUSD');
  assert.throws(() => normalizeRampAsset('BTC'));

  assert.equal(isValidEvmAddress('0xcebA9300f2b948710d2653dD7B07f33A8B32118C'), true);
  assert.equal(isValidEvmAddress('not-an-address'), false);
  assert.equal(isValidEvmAddress('0x1234'), false);
});

test('getMiniPayRampStatus reports unconfigured providers honestly when env vars are absent', () => {
  const status = getMiniPayRampStatus({});
  assert.equal(status.chainId, 42220);
  assert.equal(status.anyFiatRampConfigured, false);
  assert.equal(status.primaryMethod, 'minipay_direct');
  assert.equal(status.providers.length, 2);
  assert.equal(status.providers[0].configured, false);
  assert.equal(status.providers[1].configured, false);
});

test('getMiniPayRampStatus activates Partna when PARTNA_API_KEY is present', () => {
  const status = getMiniPayRampStatus({
    PARTNA_API_KEY: 'test-key-placeholder',
    CELO_MASTER_MNEMONIC: 'word '.repeat(12).trim(),
  });
  assert.equal(status.anyFiatRampConfigured, true);
  assert.equal(status.primaryMethod, 'partna');
  assert.equal(status.depositAddressConfigured, true);
});

test('buildFonbnkSignature produces deterministic HMAC-SHA256 base64 digest', () => {
  const sigA = buildFonbnkSignature('secret', '1700000000000', '/api/onramp/best-offer?a=1');
  const sigB = buildFonbnkSignature('secret', '1700000000000', '/api/onramp/best-offer?a=1');
  const sigC = buildFonbnkSignature('other', '1700000000000', '/api/onramp/best-offer?a=1');
  assert.equal(sigA, sigB);
  assert.notEqual(sigA, sigC);
  assert.ok(sigA.length > 20);
});

test('quote and order return unconfigured status cleanly when API keys are missing (never fake accounts)', async () => {
  const quote = await fetchMiniPayRampQuote(
    { provider: 'partna', asset: 'USDC', amountNgn: 10000 },
    {},
  );
  assert.equal(quote.configured, false);
  if (!quote.configured) {
    assert.deepEqual(quote.envVarsNeeded, ['PARTNA_API_KEY']);
  }

  const order = await createMiniPayRampOrder(
    {
      provider: 'fonbnk',
      asset: 'USDC',
      amountNgn: 10000,
      destinationAddress: '0xcebA9300f2b948710d2653dD7B07f33A8B32118C',
      reference: 'AJO-MP-TEST-1',
    },
    {},
  );
  assert.equal(order.configured, false);
  if (!order.configured) {
    assert.deepEqual(order.envVarsNeeded, ['FONBNK_CLIENT_ID', 'FONBNK_SIGNATURE_SECRET']);
  }
});

test('Partna quote and order call HTTPS endpoint and normalize dynamic bank details', async () => {
  const mockQuoteFetch = async () =>
    new Response(
      JSON.stringify({
        data: {
          cryptoAmount: 6.25,
          rate: 1600,
          feeNgn: 150,
          quoteId: 'q_123',
        },
      }),
      { status: 200 },
    );

  const quote = await fetchMiniPayRampQuote(
    { provider: 'partna', asset: 'USDC', amountNgn: 10000 },
    { PARTNA_API_KEY: 'pk_test' },
    mockQuoteFetch as typeof fetch,
  );
  assert.equal(quote.configured, true);
  if (quote.configured) {
    assert.equal(quote.estimatedAmountCrypto, 6.25);
    assert.equal(quote.rateNgnPerUnit, 1600);
    assert.equal(quote.rawOfferId, 'q_123');
  }

  const mockOrderFetch = async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body || '{}'));
    assert.equal(body.network, 'CELO');
    assert.equal(body.walletAddress, '0xcebA9300f2b948710d2653dD7B07f33A8B32118C');
    return new Response(
      JSON.stringify({
        data: {
          id: 'ord_999',
          status: 'PENDING_TRANSFER',
          cryptoAmount: 6.25,
          bankDetails: {
            bankName: 'Wema Bank',
            accountNumber: '0123456789',
            accountName: 'Partna Checkout',
          },
          checkoutUrl: 'http://insecure.example.com/should-be-dropped',
        },
      }),
      { status: 200 },
    );
  };

  const order = await createMiniPayRampOrder(
    {
      provider: 'partna',
      asset: 'USDC',
      amountNgn: 10000,
      destinationAddress: '0xcebA9300f2b948710d2653dD7B07f33A8B32118C',
      reference: 'AJO-MP-TEST-2',
    },
    { PARTNA_API_KEY: 'pk_test' },
    mockOrderFetch as typeof fetch,
  );

  assert.equal(order.configured, true);
  if (order.configured) {
    assert.equal(order.providerOrderId, 'ord_999');
    assert.equal(order.bankDetails?.bankName, 'Wema Bank');
    assert.equal(order.checkoutUrl, null); // Partna stays strictly in-app (no external redirect)
  }
});

test('isValidOrderId rejects path traversal and accepts clean IDs', async () => {
  const { isValidOrderId, fetchPartnaOrderStatus, verifyPartnaWebhookSignature } = await import('./minipay-ramp');
  assert.equal(isValidOrderId('ord_999-abc'), true);
  assert.equal(isValidOrderId('../admin'), false);
  assert.equal(isValidOrderId('a/b'), false);
  assert.equal(isValidOrderId('x'), false);

  const mockStatusFetch = async () =>
    new Response(
      JSON.stringify({
        data: {
          status: 'COMPLETED',
          txHash: '0xabc123',
          cryptoAmount: 6.25,
          updatedAt: '2026-12-29T09:00:00Z',
        },
      }),
      { status: 200 },
    );

  const statusRes = await fetchPartnaOrderStatus(
    'ord_999',
    { PARTNA_API_KEY: 'pk_test' },
    mockStatusFetch as typeof fetch,
  );
  assert.equal(statusRes.configured, true);
  if (statusRes.configured) {
    assert.equal(statusRes.completed, true);
    assert.equal(statusRes.failed, false);
    assert.equal(statusRes.txHash, '0xabc123');
    assert.equal(statusRes.cryptoAmount, 6.25);
  }

  const crypto = await import('node:crypto');
  const rawBody = JSON.stringify({ event: 'ramp.completed', orderId: 'ord_999' });
  const secret = 'whsec_test_123';
  const validSig = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  assert.equal(verifyPartnaWebhookSignature(rawBody, validSig, secret), true);
  assert.equal(verifyPartnaWebhookSignature(rawBody, `sha256=${validSig}`, secret), true);
  assert.equal(verifyPartnaWebhookSignature(rawBody, 'deadbeef', secret), false);
  assert.equal(verifyPartnaWebhookSignature(rawBody, validSig, ''), false);
});
