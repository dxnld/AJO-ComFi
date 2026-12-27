import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  formatResendOtpError,
  formatTermiiEmailOtpError,
  normalizeOtpTargetInput,
  normalizeTermiiBaseUrl,
  sanitizeSecretEnv,
} from './otp-errors';

test('normalizeOtpTargetInput rejects plain usernames with actionable message', () => {
  const res = normalizeOtpTargetInput({ phone: 'terh2' });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.match(res.message, /usernames cannot receive/i);
  }
});

test('normalizeOtpTargetInput normalizes valid email and phone targets', () => {
  const emailRes = normalizeOtpTargetInput({ email: '  Terh@Example.com ' });
  assert.deepEqual(emailRes, {
    ok: true,
    value: { key: 'terh@example.com', channel: 'email' },
  });

  const phoneRes = normalizeOtpTargetInput({ phone: '+2348012345678' });
  assert.deepEqual(phoneRes, {
    ok: true,
    value: { key: '+2348012345678', channel: 'phone' },
  });
});

test('formatResendOtpError translates Resend sandbox mode errors cleanly', () => {
  const msg = formatResendOtpError(403, {
    message: 'You can only send testing emails to your own email address.',
  });
  assert.match(msg, /sandbox mode/i);
});

test('normalizeTermiiBaseUrl allows only Termii HTTPS hosts', () => {
  assert.equal(normalizeTermiiBaseUrl(undefined), 'https://api.termii.com');
  assert.equal(
    normalizeTermiiBaseUrl('https://v3.api.termii.com/'),
    'https://v3.api.termii.com',
  );
  assert.equal(
    normalizeTermiiBaseUrl('https://api.ng.termii.com'),
    'https://api.ng.termii.com',
  );
  assert.equal(
    normalizeTermiiBaseUrl('http://api.termii.com'),
    'https://api.termii.com',
  );
  assert.equal(
    normalizeTermiiBaseUrl('https://evil.example.com'),
    'https://api.termii.com',
  );
});

test('formatTermiiEmailOtpError handles auth, config, and balance errors cleanly', () => {
  assert.match(
    formatTermiiEmailOtpError(401, { message: 'Invalid api key' }),
    /TERMII_API_KEY/,
  );
  const cfgErr = formatTermiiEmailOtpError(400, {
    message: 'Invalid email configuration id 00e6dd8a-ecff-4f9d-a256-d0840e15c9c9',
  });
  assert.match(cfgErr, /TERMII_EMAIL_CONFIG_ID/);
  assert.match(cfgErr, /\[id\]/);
  assert.ok(!cfgErr.includes('00e6dd8a-ecff-4f9d-a256-d0840e15c9c9'));
  assert.match(
    formatTermiiEmailOtpError(400, { message: 'Insufficient balance' }),
    /balance/i,
  );
  assert.equal(sanitizeSecretEnv('  "abc-123"  '), 'abc-123');
});
