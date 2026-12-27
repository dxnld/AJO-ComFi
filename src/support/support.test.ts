import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  buildFallbackCareTurn,
  detectSupportCategory,
  extractAmount,
  extractContact,
  extractTransactionReference,
  generateTicketReference,
  sanitizeCareReply,
} from './support.rules';

import { SupportService } from './support.service';

describe('Customer Care support rules', () => {
  it('generates readable AJC ticket references', () => {
    const ref = generateTicketReference();
    assert.match(ref, /^AJC-[A-F0-9]{6}$/);
  });

  it('detects complaint categories from user messages', () => {
    assert.equal(detectSupportCategory('My deposit via Paystack has not reflected'), 'Deposit');
    assert.equal(detectSupportCategory('I tried to withdraw to my GTBank account'), 'Withdrawal');
    assert.equal(detectSupportCategory('Transfer to my friend failed'), 'Transfer');
    assert.equal(detectSupportCategory('A member missed our circle contribution'), 'Circle');
    assert.equal(detectSupportCategory('Question about my loan repayment'), 'Loan');
    assert.equal(detectSupportCategory('I cannot receive my email OTP'), 'Account');
    assert.equal(detectSupportCategory('Something looks strange'), 'Other');
  });

  it('extracts transaction references, amounts, and contact info', () => {
    const msg = 'My transfer of ₦15,000 failed, ref TX-984321AB. Reach me at ada@example.com';
    assert.equal(extractAmount(msg), '₦15,000');
    assert.equal(extractTransactionReference(msg), 'TX-984321AB');
    assert.equal(extractContact(msg), 'ada@example.com');
  });

  it('never discloses AI wording or asks for sensitive credentials', () => {
    const fallback = 'Could you share a few more details so we can help?';
    assert.equal(sanitizeCareReply('As an AI language model, I can log this.', fallback), fallback);
    assert.equal(sanitizeCareReply('I am a bot helping support.', fallback), fallback);
    const pinReply = sanitizeCareReply('Please send your 4-digit PIN so I can check.', fallback);
    assert.match(pinReply, /never send your PIN/i);
    assert.equal(
      sanitizeCareReply('Sorry about that. What was the amount?', fallback),
      'Sorry about that. What was the amount?',
    );
  });

  it('runs a short natural fallback intake flow and readies handoff', () => {
    const turn1 = buildFallbackCareTurn([
      { role: 'user', text: 'My deposit has not arrived' },
    ]);
    assert.equal(turn1.category, 'Deposit');
    assert.equal(turn1.readyToHandoff, false);
    assert.match(turn1.reply, /amount|reference/i);

    const turn2 = buildFallbackCareTurn([
      { role: 'user', text: 'My deposit has not arrived' },
      { role: 'care', text: turn1.reply },
      { role: 'user', text: 'It was ₦25,000, ref DEP-123456' },
      { role: 'care', text: 'Got it, anything else?' },
      { role: 'user', text: 'Please connect me to customer care' },
    ]);
    assert.equal(turn2.readyToHandoff, true);
    assert.equal(turn2.transactionReference, 'DEP-123456');
    assert.equal(turn2.amount, '₦25,000');
  });

  it('emails complaint ticket and escaped transcript to SUPPORT_EMAIL via Resend', async () => {
    const prevSupport = process.env.SUPPORT_EMAIL;
    const prevResend = process.env.RESEND_API_KEY;
    const prevFetch = global.fetch;

    try {
      const svc = new SupportService({} as any);
      const ticket = {
        id: 'AJC-112233',
        reference: 'AJC-112233',
        userId: 'user-1',
        userName: 'Ada Obi',
        userEmail: 'ada@example.com',
        userPhone: '+2348012345678',
        category: 'Deposit' as const,
        summary: 'Missing <script>alert(1)</script> deposit',
        transactionReference: 'DEP-123456',
        amount: '₦25,000',
        contact: 'ada@example.com',
        status: 'WAITING_FOR_AGENT' as const,
        transcript: [{ role: 'user' as const, text: 'Paid <b>₦25,000</b> ref DEP-123456' }],
        createdAt: '2026-12-27T20:00:00.000Z',
        updatedAt: '2026-12-27T20:00:00.000Z',
      };

      delete process.env.SUPPORT_EMAIL;
      assert.equal(await svc.sendTicketToAjo(ticket, 'adaobi'), false);

      process.env.SUPPORT_EMAIL = 'care@ajotest.com';
      process.env.RESEND_API_KEY = 're_test_key';
      let sentBody: any = null;
      global.fetch = (async (_url: any, init: any) => {
        sentBody = JSON.parse(init.body);
        return { ok: true, status: 200, json: async () => ({ id: 'em_1' }) } as any;
      }) as any;

      assert.equal(await svc.sendTicketToAjo(ticket, 'adaobi'), true);
      assert.deepEqual(sentBody.to, ['care@ajotest.com']);
      assert.equal(sentBody.reply_to, 'ada@example.com');
      assert.match(sentBody.subject, /AJC-112233/);
      assert.match(sentBody.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
      assert.doesNotMatch(sentBody.html, /<script>/);
      assert.match(sentBody.text, /DEP-123456/);
    } finally {
      global.fetch = prevFetch;
      if (prevSupport === undefined) delete process.env.SUPPORT_EMAIL;
      else process.env.SUPPORT_EMAIL = prevSupport;
      if (prevResend === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevResend;
    }
  });
});
