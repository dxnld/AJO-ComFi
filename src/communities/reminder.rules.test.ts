import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReminderNotification,
  canSendReminder,
  selectUnpaidMemberIds,
} from './reminder.rules';

test('selectUnpaidMemberIds returns unique unpaid member ids and respects exclusions', () => {
  const unpaid = selectUnpaidMemberIds(
    ['u1', 'u2', 'u2', 'u3', 'u4'],
    ['u1', 'u3'],
    ['u4'],
  );
  assert.deepEqual(unpaid, ['u2']);
});

test('canSendReminder enforces cooldown window and computes retry seconds', () => {
  const now = 1_000_000;
  assert.deepEqual(canSendReminder(undefined, now, 120_000), {
    allowed: true,
    retryAfterSec: 0,
  });
  assert.deepEqual(canSendReminder(now - 90_000, now, 120_000), {
    allowed: false,
    retryAfterSec: 30,
  });
  assert.deepEqual(canSendReminder(now - 120_000, now, 120_000), {
    allowed: true,
    retryAfterSec: 0,
  });
});

test('buildReminderNotification formats clear reminder title and body', () => {
  const note = buildReminderNotification({
    communityName: 'Family Savings',
    cycle: 3,
    amount: 25000,
    senderName: 'Donald',
  });
  assert.equal(note.title, 'Payment reminder · Family Savings');
  assert.match(note.body, /Donald/);
  assert.match(note.body, /Cycle 3/);
  assert.match(note.body, /25,000/);
});
