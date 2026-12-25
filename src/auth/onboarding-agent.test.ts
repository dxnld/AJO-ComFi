import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { createInMemoryPrisma } from '../prisma.in-memory';
import { OtpService } from './otp.service';
import { OnboardingAgentService } from './onboarding-agent.service';
import { AuthService } from '../auth.service';
import {
  buildMaskedDraftPreview,
  normalizeOtpTargetInput,
  sanitizeDraftIntro,
} from './otp-errors';

test('normalizeOtpTargetInput supports WhatsApp channel normalization including local 080 numbers', () => {
  const res = normalizeOtpTargetInput({
    phone: '0801 234 5678',
    channel: 'whatsapp',
  });
  assert.deepEqual(res, {
    ok: true,
    value: { key: '+2348012345678', channel: 'whatsapp' },
  });
});

test('sanitizeDraftIntro strips HTML, 6-digit numbers, and template placeholders', () => {
  const cleaned = sanitizeDraftIntro(
    '<b>Hello!</b> Use {{OTP_CODE}} or 998877 to join AJO ComFi.',
  );
  assert.doesNotMatch(cleaned, /<b>|<\/b>|998877|OTP_CODE/);
  assert.match(cleaned, /Hello!/);
});

test('buildMaskedDraftPreview masks OTP digits cleanly', () => {
  const preview = buildMaskedDraftPreview(
    'Welcome!',
    'whatsapp',
    '+234****678',
  );
  assert.match(preview, /\[\u2022{6}\]/);
  assert.match(preview, /WhatsApp \(\+234\*\*\*\*678\)/);
});

test('OtpService hashes codes, never leaks demoCode by default, enforces 5-attempt lockout and cooldown', async () => {
  const prisma = createInMemoryPrisma();
  const otp = new OtpService(prisma as any);

  const prevNodeEnv = process.env.NODE_ENV;
  const prevResend = process.env.RESEND_API_KEY;
  const prevAllow = process.env.ALLOW_DEV_OTP_PREVIEW;
  const prevFetch = global.fetch;

  try {
    process.env.NODE_ENV = 'production';
    delete process.env.RESEND_API_KEY;
    delete process.env.ALLOW_DEV_OTP_PREVIEW;

    // Missing provider in production refuses cleanly without leaking any code
    await assert.rejects(
      () => otp.sendOtp({ email: 'alice@example.com' }),
      /temporarily unavailable/i,
    );

    // Mock Resend API to inspect outgoing code without exposing it in API response
    let capturedBody: any = null;
    process.env.RESEND_API_KEY = 're_test_key';
    global.fetch = (async (_url: any, init: any) => {
      capturedBody = JSON.parse(init.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 'email_1' }),
      } as any;
    }) as any;

    const sendRes: any = await otp.sendOtp(
      { email: 'alice@example.com' },
      { draftIntro: 'Welcome aboard AJO ComFi!' },
    );
    assert.equal(sendRes.sent, true);
    assert.equal(sendRes.channel, 'email');
    assert.equal('demoCode' in sendRes, false);
    assert.match(sendRes.draftedMessagePreview, /\[\u2022{6}\]/);

    const codeMatch = String(capturedBody?.text || '').match(/\b(\d{6})\b/);
    assert.ok(codeMatch, 'Email body should contain 6-digit code');
    const rawCode = codeMatch[1];

    // DB stores keyed HMAC hash, not plain-text code
    const storedRow = await prisma.otp.findFirst({
      where: { phone: 'alice@example.com' },
    });
    assert.ok(storedRow);
    assert.notEqual(storedRow.code, rawCode);
    assert.equal(storedRow.code.length, 64);

    // Resend cooldown enforced within 60s
    await assert.rejects(
      () => otp.sendOtp({ email: 'alice@example.com' }),
      /wait a minute/i,
    );

    // 5 wrong attempts lock out the code cleanly with identical generic error
    for (let i = 0; i < 5; i += 1) {
      await assert.rejects(
        () => otp.verifyOtp({ email: 'alice@example.com' }, '000000'),
        /Invalid or expired code/i,
      );
    }
    // Even the real code now fails identically once locked
    await assert.rejects(
      () => otp.verifyOtp({ email: 'alice@example.com' }, rawCode),
      /Invalid or expired code/i,
    );
  } finally {
    global.fetch = prevFetch;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevResend === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevResend;
    if (prevAllow === undefined) delete process.env.ALLOW_DEV_OTP_PREVIEW;
    else process.env.ALLOW_DEV_OTP_PREVIEW = prevAllow;
  }
});

test('WhatsApp OTP dispatch + verified registration + replay protection', async () => {
  const prisma = createInMemoryPrisma();
  const otp = new OtpService(prisma as any);
  const agent = new OnboardingAgentService(otp);
  const jwtStub = { sign: ({ sub }: { sub: string }) => `jwt-${sub}` };
  const auth = new AuthService(prisma as any, jwtStub as any);

  const prevWaToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const prevWaId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const prevWaText = process.env.WHATSAPP_USE_TEXT_FALLBACK;
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevFetch = global.fetch;

  try {
    delete process.env.GEMINI_API_KEY;
    process.env.WHATSAPP_ACCESS_TOKEN = 'wa_test_token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1234567890';
    process.env.WHATSAPP_USE_TEXT_FALLBACK = 'true';

    let waPayload: any = null;
    global.fetch = (async (_url: any, init: any) => {
      waPayload = JSON.parse(init.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ messages: [{ id: 'wamid.1' }] }),
      } as any;
    }) as any;

    const dispatch = await agent.draftAndSendOtp({
      phone: '08098765432',
      channel: 'whatsapp',
    });
    assert.equal(dispatch.sent, true);
    assert.equal(dispatch.channel, 'whatsapp');
    assert.equal(dispatch.target, '+2348098765432');
    assert.equal(waPayload.to, '2348098765432');
    assert.equal(waPayload.type, 'text');

    const codeMatch = String(waPayload?.text?.body || '').match(/\b(\d{6})\b/);
    assert.ok(codeMatch, 'WhatsApp message should contain 6-digit code');

    const verified = await otp.verifyOtp(
      { phone: '+2348098765432', channel: 'whatsapp' },
      codeMatch[1],
    );
    assert.equal(verified.verified, true);

    // Registration succeeds with verified WhatsApp number without unverified email
    const reg = await auth.register(
      undefined,
      'wa_member',
      'WhatsApp Member',
      '246810',
      '+2348098765432',
    );
    assert.equal(reg.user.phone, '+2348098765432');
    assert.equal(reg.user.email, null);

    // Login works by username only (phone numbers are for contact and OTP, not login)
    const loginByUsername = await auth.login('wa_member', '246810');
    assert.equal(loginByUsername.user.username, 'wa_member');
    await assert.rejects(
      () => auth.login('08098765432', '246810'),
      /Invalid credentials/i,
    );
    await assert.rejects(
      () => auth.login('+2348098765432', '246810'),
      /Invalid credentials/i,
    );

    // Replay with same consumed OTP is rejected
    await assert.rejects(
      () =>
        auth.register(
          undefined,
          'wa_member_2',
          'WhatsApp Member 2',
          '246810',
          '+2348098765432',
        ),
      /not verified/i,
    );
  } finally {
    global.fetch = prevFetch;
    if (prevWaToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
    else process.env.WHATSAPP_ACCESS_TOKEN = prevWaToken;
    if (prevWaId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    else process.env.WHATSAPP_PHONE_NUMBER_ID = prevWaId;
    if (prevWaText === undefined) delete process.env.WHATSAPP_USE_TEXT_FALLBACK;
    else process.env.WHATSAPP_USE_TEXT_FALLBACK = prevWaText;
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
  }
});

test('WhatsApp OTP falls back to text delivery when default template is not created yet', async () => {
  const prisma = createInMemoryPrisma();
  const otp = new OtpService(prisma as any);

  const prevWaToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const prevWaId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const prevWaText = process.env.WHATSAPP_USE_TEXT_FALLBACK;
  const prevTemplate = process.env.WHATSAPP_OTP_TEMPLATE_NAME;
  const prevFetch = global.fetch;

  try {
    process.env.WHATSAPP_ACCESS_TOKEN = 'wa_test_token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1593385150513792';
    delete process.env.WHATSAPP_USE_TEXT_FALLBACK;
    delete process.env.WHATSAPP_OTP_TEMPLATE_NAME;

    const payloads: any[] = [];
    global.fetch = (async (_url: any, init: any) => {
      const body = JSON.parse(init.body);
      payloads.push(body);
      if (payloads.length === 1) {
        return {
          ok: false,
          status: 400,
          json: async () => ({
            error: { code: 132001, message: 'Template name does not exist in the translation' },
          }),
        } as any;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ messages: [{ id: 'wamid.fallback' }] }),
      } as any;
    }) as any;

    const res = await otp.sendOtp(
      { phone: '+2348144635834', channel: 'whatsapp' },
      { draftIntro: 'Welcome to AJO ComFi!' },
    );
    assert.equal(res.sent, true);
    assert.equal(res.channel, 'whatsapp');
    assert.equal(payloads.length, 2);
    assert.equal(payloads[0].type, 'template');
    assert.equal(payloads[1].type, 'text');
    assert.match(payloads[1].text.body, /\b\d{6}\b/);
  } finally {
    global.fetch = prevFetch;
    if (prevWaToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
    else process.env.WHATSAPP_ACCESS_TOKEN = prevWaToken;
    if (prevWaId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    else process.env.WHATSAPP_PHONE_NUMBER_ID = prevWaId;
    if (prevWaText === undefined) delete process.env.WHATSAPP_USE_TEXT_FALLBACK;
    else process.env.WHATSAPP_USE_TEXT_FALLBACK = prevWaText;
    if (prevTemplate === undefined) delete process.env.WHATSAPP_OTP_TEMPLATE_NAME;
    else process.env.WHATSAPP_OTP_TEMPLATE_NAME = prevTemplate;
  }
});
