import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  CURRENCIES,
  CURRENCY_BY_CODE,
  resolveCurrencyFromCountry,
} from './fx.data';
import { FxService } from './fx.service';

describe('FX catalog and country detection', () => {
  it('resolves African and global countries to their local currencies', () => {
    assert.equal(resolveCurrencyFromCountry('NG'), 'NGN');
    assert.equal(resolveCurrencyFromCountry('GH'), 'GHS');
    assert.equal(resolveCurrencyFromCountry('KE'), 'KES');
    assert.equal(resolveCurrencyFromCountry('ZA'), 'ZAR');
    assert.equal(resolveCurrencyFromCountry('US'), 'USD');
    assert.equal(resolveCurrencyFromCountry('GB'), 'GBP');
    assert.equal(resolveCurrencyFromCountry('DE'), 'EUR');
    assert.equal(resolveCurrencyFromCountry('CI'), 'XOF');
    assert.equal(resolveCurrencyFromCountry('CM'), 'XAF');
    assert.equal(resolveCurrencyFromCountry('eg'), 'EGP');
    assert.equal(resolveCurrencyFromCountry('AE'), 'AED');
  });

  it('rejects invalid or anonymous country codes', () => {
    assert.equal(resolveCurrencyFromCountry(null), null);
    assert.equal(resolveCurrencyFromCountry(''), null);
    assert.equal(resolveCurrencyFromCountry('XX'), null);
    assert.equal(resolveCurrencyFromCountry('T1'), null);
    assert.equal(resolveCurrencyFromCountry('NGA'), null);
    assert.equal(resolveCurrencyFromCountry('12'), null);
  });

  it('detects currency from proxy geo headers safely', () => {
    const svc = new FxService();
    assert.deepEqual(svc.detectFromHeaders({ 'cf-ipcountry': 'GH' }), {
      country: 'GH',
      currency: 'GHS',
      source: 'header',
    });
    assert.deepEqual(svc.detectFromHeaders({ 'x-vercel-ip-country': 'ke' }), {
      country: 'KE',
      currency: 'KES',
      source: 'header',
    });
    assert.deepEqual(svc.detectFromHeaders({ 'cf-ipcountry': 'XX' }), {
      country: null,
      currency: null,
      source: 'none',
    });
    assert.deepEqual(svc.detectFromHeaders({}), {
      country: null,
      currency: null,
      source: 'none',
    });
  });

  it('contains unique ISO currency codes including NGN and GHS', () => {
    const codes = new Set(CURRENCIES.map((c) => c.code));
    assert.equal(codes.size, CURRENCIES.length);
    assert.ok(CURRENCIES.length > 100);
    assert.equal(CURRENCY_BY_CODE.NGN.symbol, '₦');
    assert.equal(CURRENCY_BY_CODE.GHS.symbol, 'GH₵');
  });

  it('supports converting GHS to NGN and back consistently', async () => {
    const svc = new FxService();
    // Seed cache to avoid network flake in unit tests
    (svc as any).cache = {
      at: Date.now(),
      data: {
        base: 'NGN',
        updatedAt: new Date().toISOString(),
        source: 'fallback',
        rates: { NGN: 1, GHS: 0.01, USD: 0.001 },
      },
    };
    const toNgn = await svc.convert(100, 'GHS', 'NGN');
    assert.equal(toNgn.converted, 10000);
    assert.equal(toNgn.amountNgn, 10000);
    const toGhs = await svc.convert(10000, 'NGN', 'GHS');
    assert.equal(toGhs.converted, 100);
    await assert.rejects(() => svc.convert(-5, 'GHS', 'NGN'));
    await assert.rejects(() => svc.convert(10, 'INVALID', 'NGN'));
  });
});
