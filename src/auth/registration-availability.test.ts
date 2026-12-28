import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SlidingWindowRateLimiter,
  canonicalPhoneForSubmit,
  normalizeEmailInput,
  normalizePhoneCandidates,
  normalizeUsernameInput,
} from './registration-availability';

test('normalizeEmailInput trims, lowercases, and rejects invalid emails', () => {
  assert.equal(normalizeEmailInput('  Ada@Example.COM '), 'ada@example.com');
  assert.equal(normalizeEmailInput('not-an-email'), undefined);
  assert.equal(normalizeEmailInput(''), undefined);
});

test('normalizeUsernameInput strips leading @ and lowercases', () => {
  assert.equal(normalizeUsernameInput(' @Amina_K '), 'amina_k');
  assert.equal(normalizeUsernameInput('a'), undefined);
});

test('normalizePhoneCandidates matches Nigerian local and E.164 formats', () => {
  const local = normalizePhoneCandidates('0801 234 5678');
  assert.ok(local.includes('+2348012345678'));
  assert.ok(local.includes('08012345678'));

  const intl = normalizePhoneCandidates('+234-801-234-5678');
  assert.ok(intl.includes('08012345678'));
  assert.ok(intl.includes('+2348012345678'));

  assert.deepEqual(normalizePhoneCandidates('12345'), []);
});

test('canonicalPhoneForSubmit converts 11-digit Nigerian numbers to +234', () => {
  assert.equal(canonicalPhoneForSubmit('0801 234 5678'), '+2348012345678');
  assert.equal(canonicalPhoneForSubmit('+447911123456'), '+447911123456');
  assert.equal(canonicalPhoneForSubmit('bad'), undefined);
});

test('SlidingWindowRateLimiter blocks after maxHits inside window and resets after expiry', () => {
  const limiter = new SlidingWindowRateLimiter(2, 1000);
  assert.equal(limiter.allow('ip1', 100), true);
  assert.equal(limiter.allow('ip1', 200), true);
  assert.equal(limiter.allow('ip1', 300), false);
  assert.equal(limiter.allow('ip1', 1200), true);
});
