import { Transaction } from '../types';

export function isUsdcDepositTx(t: Transaction): boolean {
  return (
    t.type === 'DEPOSIT' &&
    (t.metadata?.rail === 'CELO_USDC' ||
      t.metadata?.rail === 'EVM_USDC' ||
      t.metadata?.rail === 'CELO_USDT' ||
      t.metadata?.rail === 'CELO_CUSD')
  );
}

export function isCryptoWithdrawTx(t: Transaction): boolean {
  return t.type === 'WITHDRAWAL' && t.metadata?.rail === 'CRYPTO_WITHDRAW';
}

/**
 * Concise, scannable label for transaction list rows.
 * The direction icon conveys deposit vs withdrawal; extra details live on the receipt.
 */
export function txShortLabel(t: Transaction): string {
  const m = t.metadata || {};
  if (t.type === 'PAYOUT' || t.type === 'CONTRIBUTION') {
    return m.communityName ? String(m.communityName) : 'Circle';
  }
  if (t.type === 'TRANSFER_OUT') {
    return m.toUsername ? `@${m.toUsername}` : 'Transfer';
  }
  if (t.type === 'TRANSFER_IN') {
    return m.fromUsername ? `@${m.fromUsername}` : 'Transfer';
  }
  if (t.type === 'USDC_CONVERSION') {
    return 'USDC';
  }
  if (t.type === 'DEPOSIT') {
    if (isUsdcDepositTx(t)) {
      return String(m.asset || 'USDC');
    }
    return m.rail === 'CELO_CNGN' ? 'cNGN' : 'NGN';
  }
  if (t.type === 'WITHDRAWAL') {
    if (isCryptoWithdrawTx(t)) {
      return String(m.asset || 'USDC');
    }
    if (m.rail === 'CELO_CNGN') return 'cNGN';
    return 'Bank';
  }
  return (t.type || 'Transaction').replace(/_/g, ' ');
}

/**
 * Descriptive title used inside receipts and detail views.
 */
export function txFullLabel(t: Transaction): string {
  const m = t.metadata || {};
  if (t.type === 'PAYOUT') {
    return m.communityName ? `Payout from ${m.communityName}` : 'Circle payout';
  }
  if (t.type === 'CONTRIBUTION') {
    return m.communityName ? `Paid into ${m.communityName}` : 'Circle contribution';
  }
  if (t.type === 'TRANSFER_OUT') {
    return m.toUsername ? `Sent to @${m.toUsername}` : 'Transfer sent';
  }
  if (t.type === 'TRANSFER_IN') {
    return m.fromUsername ? `From @${m.fromUsername}` : 'Transfer received';
  }
  if (t.type === 'USDC_CONVERSION') {
    return m.rail === 'NGN_TO_USDC'
      ? 'Converted Naira to USDC'
      : 'Converted USDC to Naira';
  }
  if (t.type === 'DEPOSIT') {
    if (isUsdcDepositTx(t)) {
      const sym = m.asset || 'USDC';
      const net = m.shortNetwork || m.network || 'Celo';
      return `${sym} received (${net})`;
    }
    return m.rail === 'CELO_CNGN' ? 'cNGN deposit (Celo)' : 'Added money';
  }
  if (t.type === 'WITHDRAWAL') {
    if (isCryptoWithdrawTx(t)) {
      const sym = m.asset || 'USDC';
      const net = m.shortNetwork || m.network || 'Crypto';
      return `${sym} withdrawal (${net})`;
    }
    if (m.rail === 'CELO_CNGN') return 'cNGN withdrawal (Celo)';
    return m.bankName ? `Withdrawal to ${m.bankName}` : 'Bank withdrawal';
  }
  return (t.type || 'TRANSACTION').replace(/_/g, ' ');
}

/**
 * Structured detail rows shown when a user opens a transaction receipt.
 */
export function txReceiptDetails(
  t: Transaction,
): Array<{ label: string; value: string }> {
  const m = t.metadata || {};
  const details: Array<{ label: string; value: string }> = [
    { label: 'Category', value: (t.type || 'TRANSACTION').replace(/_/g, ' ') },
  ];

  if (isUsdcDepositTx(t) || isCryptoWithdrawTx(t)) {
    const sym = String(m.asset || 'USDC');
    const net = String(m.network || m.shortNetwork || 'Celo Mainnet');
    details.push({ label: 'Asset', value: sym });
    details.push({ label: 'Network', value: net });
  } else if (m.rail === 'CELO_CNGN') {
    details.push({ label: 'Asset', value: 'cNGN' });
    details.push({ label: 'Network', value: 'Celo Mainnet' });
  }

  if (m.toAddress) {
    details.push({ label: 'Destination', value: String(m.toAddress) });
  }
  if (m.txHash) {
    details.push({ label: 'Tx hash', value: String(m.txHash) });
  }
  if (m.toUsername) {
    details.push({ label: 'Recipient', value: `@${m.toUsername}` });
  }
  if (m.fromUsername) {
    details.push({ label: 'Sender', value: `@${m.fromUsername}` });
  }
  if (m.bankName) {
    details.push({ label: 'Bank', value: String(m.bankName) });
  }
  if (m.communityName) {
    details.push({ label: 'Circle', value: String(m.communityName) });
  }
  if (t.type === 'USDC_CONVERSION' && m.rateNgnPerUsdc) {
    details.push({
      label: 'Exchange rate',
      value: `1 USDC = ₦${Number(m.rateNgnPerUsdc || 0).toLocaleString('en-NG')}`,
    });
  }

  return details;
}
