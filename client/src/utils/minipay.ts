export interface MiniPayProviderLike {
  isMiniPay?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<any>;
}

export const CELO_MAINNET_CHAIN_ID = 42220;
export const CELO_MAINNET_CHAIN_HEX = '0xa4ec';

export function getInjectedEthereum(): MiniPayProviderLike | null {
  if (typeof window === 'undefined') return null;
  const eth = (window as unknown as { ethereum?: MiniPayProviderLike }).ethereum;
  return eth && typeof eth.request === 'function' ? eth : null;
}

export function detectMiniPayBrowser(): boolean {
  return Boolean(getInjectedEthereum()?.isMiniPay);
}

export async function getConnectedChainId(
  eth: MiniPayProviderLike,
): Promise<number | null> {
  try {
    const raw = await eth.request({ method: 'eth_chainId' });
    if (typeof raw === 'string') return parseInt(raw, 16);
    if (typeof raw === 'number') return raw;
    return null;
  } catch {
    return null;
  }
}

export function encodeErc20TransferData(
  toAddress: string,
  amountStr: string,
  decimals: number,
): string {
  const clean = amountStr.trim();
  if (!/^\d+(\.\d+)?$/.test(clean)) {
    throw new Error('Enter a valid positive amount');
  }
  const [whole, frac = ''] = clean.split('.');
  const paddedFrac = (frac + '0'.repeat(decimals)).slice(0, decimals);
  const units =
    BigInt(whole || '0') * 10n ** BigInt(decimals) + BigInt(paddedFrac || '0');
  if (units <= 0n) {
    throw new Error('Amount must be greater than zero');
  }
  const addrHex = toAddress.replace(/^0x/i, '').toLowerCase().padStart(64, '0');
  const amtHex = units.toString(16).padStart(64, '0');
  return `0xa9059cbb${addrHex}${amtHex}`;
}

export function formatMiniPayError(err: unknown): string {
  const e = err as { code?: number; message?: string } | null;
  if (e?.code === 4001) return 'Transaction cancelled in wallet';
  return e?.message || 'Wallet transfer cancelled';
}
