import { ethers } from 'ethers';

export const MIN_SWEEP_USD_TOKEN = 0.05;
export const MIN_SWEEP_CNGN = 50;

export function shouldSweepTokenBalance(
  rawBalance: bigint,
  decimals: number,
  minHumanAmount = MIN_SWEEP_USD_TOKEN,
): boolean {
  if (rawBalance <= 0n) return false;
  const amount = Number(ethers.formatUnits(rawBalance, decimals));
  return Number.isFinite(amount) && amount >= minHumanAmount;
}

export function computeRequiredGasWei(
  gasLimit: bigint,
  maxFeePerGas: bigint,
  bufferBps = 13500,
): bigint {
  const safeLimit = gasLimit > 0n ? gasLimit : 80000n;
  const safeFee = maxFeePerGas > 0n ? maxFeePerGas : 1_000_000_000n;
  const base = safeLimit * safeFee;
  return (base * BigInt(Math.max(10000, bufferBps))) / 10000n;
}

export function computeGasTopUpWei(
  depositGasWei: bigint,
  requiredGasWei: bigint,
): bigint {
  if (depositGasWei >= requiredGasWei) return 0n;
  return requiredGasWei - depositGasWei;
}

export function deriveDepositSigner(
  mnemonic: string,
  index: number,
  provider?: ethers.Provider | null,
): ethers.HDNodeWallet {
  const cleanMnemonic = mnemonic.trim();
  if (!cleanMnemonic) {
    throw new Error('CELO_MASTER_MNEMONIC is required to derive deposit signer');
  }
  const safeIndex = Math.max(0, Math.floor(index));
  const wallet = ethers.HDNodeWallet.fromPhrase(
    cleanMnemonic,
    undefined,
    `m/44'/60'/0'/0/${safeIndex}`,
  );
  return provider ? wallet.connect(provider) : wallet;
}

export function pickRecommendedPayoutRouteId(
  routes: Array<{ id: string; chainId: number; payoutReady?: boolean }>,
): string | null {
  if (!routes.length) return null;
  const celoUsdcReady = routes.find(
    (r) => r.id === 'celo_usdc' && r.payoutReady === true,
  );
  if (celoUsdcReady) return celoUsdcReady.id;

  const anyCeloReady = routes.find(
    (r) => r.chainId === 42220 && r.payoutReady === true,
  );
  if (anyCeloReady) return anyCeloReady.id;

  const anyReady = routes.find((r) => r.payoutReady === true);
  if (anyReady) return anyReady.id;

  const celoUsdc = routes.find((r) => r.id === 'celo_usdc');
  return celoUsdc?.id || routes[0].id;
}
