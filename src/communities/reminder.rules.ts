export const REMINDER_COOLDOWN_MS = 2 * 60 * 1000;

export function selectUnpaidMemberIds(
  activeMemberIds: string[],
  paidUserIds: string[],
  excludeUserIds: string[] = [],
): string[] {
  const paid = new Set(paidUserIds.filter(Boolean));
  const excluded = new Set(excludeUserIds.filter(Boolean));
  const result = new Set<string>();

  for (const id of activeMemberIds) {
    if (!id || paid.has(id) || excluded.has(id)) continue;
    result.add(id);
  }

  return Array.from(result);
}

export function canSendReminder(
  lastSentAtMs: number | undefined,
  nowMs = Date.now(),
  cooldownMs = REMINDER_COOLDOWN_MS,
): { allowed: boolean; retryAfterSec: number } {
  if (!lastSentAtMs || lastSentAtMs <= 0) {
    return { allowed: true, retryAfterSec: 0 };
  }
  const elapsed = nowMs - lastSentAtMs;
  if (elapsed >= cooldownMs) {
    return { allowed: true, retryAfterSec: 0 };
  }
  return {
    allowed: false,
    retryAfterSec: Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000)),
  };
}

export function buildReminderNotification(input: {
  communityName: string;
  cycle: number;
  amount: number;
  senderName?: string;
}): { title: string; body: string } {
  const name = (input.communityName || 'your Ajo circle').trim();
  const who = (input.senderName || 'Your Ajo admin').trim();
  const formattedAmount = `₦${Math.max(0, Number(input.amount) || 0).toLocaleString('en-NG')}`;
  return {
    title: `Payment reminder · ${name}`,
    body: `${who} sent a reminder for Cycle ${input.cycle} (${formattedAmount}). Please contribute when you can.`,
  };
}
