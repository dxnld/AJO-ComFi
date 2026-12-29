import { createHmac, timingSafeEqual } from 'crypto';

export type MiniPayRampProvider = 'partna' | 'fonbnk';
export type MiniPayRampAsset = 'USDC' | 'USDT' | 'cUSD';

export interface MiniPayRampProviderStatus {
  id: MiniPayRampProvider;
  label: string;
  role: string;
  configured: boolean;
  sandbox: boolean;
  envVarsNeeded: string[];
  setupUrl: string;
  supportsDynamicBankAccount: boolean;
}

export interface MiniPayRampStatus {
  chainId: number;
  network: string;
  primaryMethod: 'minipay_direct' | 'partna' | 'fonbnk';
  preferredProvider: MiniPayRampProvider;
  anyFiatRampConfigured: boolean;
  depositAddressConfigured: boolean;
  supportedAssets: MiniPayRampAsset[];
  minAmountNgn: number;
  maxAmountNgn: number;
  providers: MiniPayRampProviderStatus[];
  onramperConfigured: boolean;
  directWalletSupported: boolean;
  depositNotice: string;
}

export interface MiniPayQuoteRequest {
  provider?: MiniPayRampProvider;
  asset: MiniPayRampAsset;
  amountNgn: number;
}

export interface MiniPayQuoteResult {
  configured: true;
  provider: MiniPayRampProvider;
  asset: MiniPayRampAsset;
  amountNgn: number;
  estimatedAmountCrypto: number;
  rateNgnPerUnit: number;
  feeNgn: number | null;
  network: 'CELO';
  chainId: 42220;
  expiresAt: string | null;
  rawOfferId: string | null;
}

export interface MiniPayOrderRequest {
  provider?: MiniPayRampProvider;
  asset: MiniPayRampAsset;
  amountNgn: number;
  destinationAddress: string;
  customerEmail?: string;
  customerName?: string;
  reference: string;
}

export interface MiniPayOrderResult {
  configured: true;
  provider: MiniPayRampProvider;
  asset: MiniPayRampAsset;
  amountNgn: number;
  estimatedAmountCrypto: number | null;
  reference: string;
  providerOrderId: string | null;
  destinationAddress: string;
  network: 'CELO';
  chainId: 42220;
  bankDetails: {
    bankName: string;
    accountNumber: string;
    accountName: string;
    amountNgn: number;
    expiresAt: string | null;
  } | null;
  checkoutUrl: string | null;
  status: string;
}

export interface MiniPayOrderStatusResult {
  configured: true;
  provider: 'partna';
  orderId: string;
  status: string;
  completed: boolean;
  failed: boolean;
  txHash: string | null;
  cryptoAmount: number | null;
  updatedAt: string | null;
}

export interface UnconfiguredRampResult {
  configured: false;
  provider: MiniPayRampProvider;
  message: string;
  envVarsNeeded: string[];
  setupUrl: string;
}

const ALLOWED_RAMP_HOSTS = new Set<string>([
  'api.getpartna.com',
  'sandbox-api.getpartna.com',
  'api.fonbnk.com',
  'sandbox-api.fonbnk.com',
]);

export const MIN_RAMP_AMOUNT_NGN = 500;
export const MAX_RAMP_AMOUNT_NGN = 5_000_000;
export const SUPPORTED_MINIPAY_ASSETS: MiniPayRampAsset[] = ['USDC', 'USDT', 'cUSD'];

const DEFAULT_PARTNA_BASE_URL = 'https://api.getpartna.com';
const DEFAULT_FONBNK_BASE_URL = 'https://sandbox-api.fonbnk.com';

export function validateRampBaseUrl(rawUrl: string | undefined, fallback: string): string {
  const candidate = (rawUrl || '').trim() || fallback;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error(`Invalid on-ramp base URL: ${candidate}`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('On-ramp base URL must use HTTPS');
  }
  if (!ALLOWED_RAMP_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Host ${parsed.hostname} is not in the allowed on-ramp provider list`);
  }
  return parsed.origin;
}

export function isValidEvmAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test((address || '').trim());
}

export function validateRampAmountNgn(amountNgn: number): number {
  const n = Number(amountNgn);
  if (!Number.isFinite(n) || n < MIN_RAMP_AMOUNT_NGN || n > MAX_RAMP_AMOUNT_NGN) {
    throw new Error(
      `Amount must be between ₦${MIN_RAMP_AMOUNT_NGN.toLocaleString('en-NG')} and ₦${MAX_RAMP_AMOUNT_NGN.toLocaleString('en-NG')}`,
    );
  }
  return Math.round(n * 100) / 100;
}

export function normalizeRampAsset(asset?: string): MiniPayRampAsset {
  const upper = (asset || 'USDC').trim().toUpperCase();
  if (upper === 'USDC') return 'USDC';
  if (upper === 'USDT') return 'USDT';
  if (upper === 'CUSD') return 'cUSD';
  throw new Error('Supported assets are USDC, USDT, and cUSD');
}

export function resolvePreferredProvider(
  env: NodeJS.ProcessEnv = process.env,
): MiniPayRampProvider {
  const requested = (env.MINIPAY_ONRAMP_PROVIDER || '').trim().toLowerCase();
  if (requested === 'fonbnk') return 'fonbnk';
  if (requested === 'partna') return 'partna';
  if ((env.PARTNA_API_KEY || '').trim()) return 'partna';
  if ((env.FONBNK_CLIENT_ID || '').trim() && (env.FONBNK_SIGNATURE_SECRET || '').trim()) {
    return 'fonbnk';
  }
  return 'partna';
}

export function getMiniPayRampStatus(
  env: NodeJS.ProcessEnv = process.env,
): MiniPayRampStatus {
  const partnaKey = (env.PARTNA_API_KEY || '').trim();
  const partnaBase = (env.PARTNA_BASE_URL || DEFAULT_PARTNA_BASE_URL).trim();
  const fonbnkClientId = (env.FONBNK_CLIENT_ID || '').trim();
  const fonbnkSecret = (env.FONBNK_SIGNATURE_SECRET || '').trim();
  const fonbnkBase = (env.FONBNK_API_BASE_URL || DEFAULT_FONBNK_BASE_URL).trim();
  const onramperKey = (env.ONRAMPER_API_KEY || env.VITE_ONRAMPER_API_KEY || '').trim();

  const providers: MiniPayRampProviderStatus[] = [
    {
      id: 'partna',
      label: 'Partna (by Payourse)',
      role: 'Dynamic Nigerian bank account → Celo stablecoin',
      configured: Boolean(partnaKey),
      sandbox: partnaBase.toLowerCase().includes('sandbox'),
      envVarsNeeded: ['PARTNA_API_KEY'],
      setupUrl: 'https://getpartna.com/',
      supportsDynamicBankAccount: true,
    },
    {
      id: 'fonbnk',
      label: 'Fonbnk Instant Pay',
      role: 'Local bank transfer & P2P on-ramp → Celo USDC',
      configured: Boolean(fonbnkClientId && fonbnkSecret),
      sandbox: fonbnkBase.toLowerCase().includes('sandbox'),
      envVarsNeeded: ['FONBNK_CLIENT_ID', 'FONBNK_SIGNATURE_SECRET'],
      setupUrl: 'https://docs.fonbnk.com/',
      supportsDynamicBankAccount: false,
    },
  ];

  const preferredProvider = resolvePreferredProvider(env);
  const anyFiatRampConfigured = providers.some((p) => p.configured);
  const activeFiat = providers.find((p) => p.id === preferredProvider && p.configured) ||
    providers.find((p) => p.configured);

  return {
    chainId: 42220,
    network: 'Celo Mainnet',
    primaryMethod: activeFiat ? activeFiat.id : 'minipay_direct',
    preferredProvider,
    anyFiatRampConfigured,
    depositAddressConfigured: Boolean((env.CELO_MASTER_MNEMONIC || '').trim()),
    supportedAssets: [...SUPPORTED_MINIPAY_ASSETS],
    minAmountNgn: MIN_RAMP_AMOUNT_NGN,
    maxAmountNgn: MAX_RAMP_AMOUNT_NGN,
    providers,
    onramperConfigured: Boolean(onramperKey),
    directWalletSupported: true,
    depositNotice: activeFiat
      ? `NGN bank-transfer auto-funding runs via ${activeFiat.label} into your Celo deposit address.`
      : 'Direct MiniPay / Celo stablecoin deposits are live. Add PARTNA_API_KEY or FONBNK_CLIENT_ID + FONBNK_SIGNATURE_SECRET on the server to enable automatic NGN bank-transfer orders.',
  };
}

export function buildFonbnkSignature(
  secret: string,
  timestamp: string,
  endpointPathWithQuery: string,
): string {
  const payload = `${timestamp}:${endpointPathWithQuery}`;
  return createHmac('sha256', secret).update(payload).digest('base64');
}

export function isValidOrderId(orderId: string): boolean {
  return /^[a-zA-Z0-9_-]{3,80}$/.test((orderId || '').trim());
}

export function verifyPartnaWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string | undefined,
): boolean {
  const cleanSecret = (secret || '').trim();
  const cleanSig = (signatureHeader || '').trim().replace(/^sha256=/i, '');
  if (!cleanSecret || !cleanSig) return false;
  const expected = createHmac('sha256', cleanSecret)
    .update(rawBody, 'utf8')
    .digest('hex');
  try {
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(cleanSig, 'hex');
    if (a.length !== b.length || a.length === 0) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function fetchPartnaOrderStatus(
  orderId: string,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<MiniPayOrderStatusResult | UnconfiguredRampResult> {
  const cleanId = (orderId || '').trim();
  if (!isValidOrderId(cleanId)) {
    throw new Error('Invalid Partna order ID format');
  }
  const apiKey = (env.PARTNA_API_KEY || '').trim();
  if (!apiKey) {
    return buildUnconfiguredResult('partna');
  }

  const baseUrl = validateRampBaseUrl(env.PARTNA_BASE_URL, DEFAULT_PARTNA_BASE_URL);
  const res = await fetchImpl(`${baseUrl}/v4/ramp/${encodeURIComponent(cleanId)}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'x-api-key': apiKey,
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Partna status check failed (HTTP ${res.status})${body ? `: ${body.slice(0, 180)}` : ''}`);
  }

  const json: any = await res.json();
  const payload = json?.data ?? json;
  const rawStatus = String(payload?.status || 'PENDING_TRANSFER').toUpperCase();
  const completed = ['COMPLETED', 'SUCCESS', 'SUCCEEDED', 'PAID', 'SETTLED', 'DELIVERED'].some(
    (s) => rawStatus.includes(s),
  );
  const failed = ['FAILED', 'EXPIRED', 'CANCELLED', 'CANCELED', 'REJECTED'].some(
    (s) => rawStatus.includes(s),
  );

  return {
    configured: true,
    provider: 'partna',
    orderId: cleanId,
    status: rawStatus,
    completed,
    failed,
    txHash:
      typeof payload?.txHash === 'string'
        ? payload.txHash
        : typeof payload?.transactionHash === 'string'
          ? payload.transactionHash
          : null,
    cryptoAmount: Number.isFinite(Number(payload?.cryptoAmount ?? payload?.receiveAmount))
      ? Number(Number(payload?.cryptoAmount ?? payload?.receiveAmount).toFixed(6))
      : null,
    updatedAt: typeof payload?.updatedAt === 'string' ? payload.updatedAt : null,
  };
}

function buildUnconfiguredResult(
  provider: MiniPayRampProvider,
): UnconfiguredRampResult {
  if (provider === 'fonbnk') {
    return {
      configured: false,
      provider: 'fonbnk',
      message:
        'Fonbnk is not connected yet. Add FONBNK_CLIENT_ID and FONBNK_SIGNATURE_SECRET in server environment secrets to enable live quotes and checkout orders.',
      envVarsNeeded: ['FONBNK_CLIENT_ID', 'FONBNK_SIGNATURE_SECRET'],
      setupUrl: 'https://docs.fonbnk.com/',
    };
  }
  return {
    configured: false,
    provider: 'partna',
    message:
      'Partna is not connected yet. Add PARTNA_API_KEY in server environment secrets to generate real Nigerian bank transfer accounts that settle Celo stablecoins into your wallet.',
    envVarsNeeded: ['PARTNA_API_KEY'],
    setupUrl: 'https://getpartna.com/',
  };
}

function extractSafeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function fetchMiniPayRampQuote(
  req: MiniPayQuoteRequest,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<MiniPayQuoteResult | UnconfiguredRampResult> {
  const amountNgn = validateRampAmountNgn(req.amountNgn);
  const asset = normalizeRampAsset(req.asset);
  const provider: MiniPayRampProvider = req.provider || resolvePreferredProvider(env);

  if (provider === 'fonbnk') {
    const clientId = (env.FONBNK_CLIENT_ID || '').trim();
    const secret = (env.FONBNK_SIGNATURE_SECRET || '').trim();
    if (!clientId || !secret) {
      return buildUnconfiguredResult('fonbnk');
    }

    const baseUrl = validateRampBaseUrl(env.FONBNK_API_BASE_URL, DEFAULT_FONBNK_BASE_URL);
    const params = new URLSearchParams({
      network: 'CELO',
      asset: asset === 'cUSD' ? 'CUSD' : asset,
      countryIsoCode: 'NG',
      paymentChannel: 'bank',
      amount: String(amountNgn),
      currency: 'NGN',
    });
    const pathWithQuery = `/api/onramp/best-offer?${params.toString()}`;
    const timestamp = Date.now().toString();
    const signature = buildFonbnkSignature(secret, timestamp, pathWithQuery);

    const res = await fetchImpl(`${baseUrl}${pathWithQuery}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'x-client-id': clientId,
        'x-timestamp': timestamp,
        'x-signature': signature,
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Fonbnk quote failed (HTTP ${res.status})${body ? `: ${body.slice(0, 180)}` : ''}`);
    }

    const data: any = await res.json();
    const cryptoOut = Number(
      data?.amountOut ?? data?.cryptoAmount ?? data?.offer?.amountOut ?? 0,
    );
    const rate =
      Number(data?.exchangeRate ?? data?.rate ?? data?.offer?.rate ?? 0) ||
      (cryptoOut > 0 ? amountNgn / cryptoOut : 0);

    return {
      configured: true,
      provider: 'fonbnk',
      asset,
      amountNgn,
      estimatedAmountCrypto: Number(cryptoOut.toFixed(6)),
      rateNgnPerUnit: Number(rate.toFixed(2)),
      feeNgn:
        data?.fee !== undefined && Number.isFinite(Number(data.fee))
          ? Number(data.fee)
          : null,
      network: 'CELO',
      chainId: 42220,
      expiresAt: typeof data?.expiresAt === 'string' ? data.expiresAt : null,
      rawOfferId:
        typeof data?.offerId === 'string'
          ? data.offerId
          : typeof data?.id === 'string'
            ? data.id
            : null,
    };
  }

  // Partna quote endpoint
  const apiKey = (env.PARTNA_API_KEY || '').trim();
  if (!apiKey) {
    return buildUnconfiguredResult('partna');
  }

  const baseUrl = validateRampBaseUrl(env.PARTNA_BASE_URL, DEFAULT_PARTNA_BASE_URL);
  const res = await fetchImpl(`${baseUrl}/v4/ramp/quote`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: JSON.stringify({
      type: 'onramp',
      fiatCurrency: 'NGN',
      fiatAmount: amountNgn,
      cryptoCurrency: asset,
      network: 'CELO',
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Partna quote failed (HTTP ${res.status})${body ? `: ${body.slice(0, 180)}` : ''}`);
  }

  const json: any = await res.json();
  const payload = json?.data ?? json;
  const cryptoOut = Number(payload?.cryptoAmount ?? payload?.receiveAmount ?? 0);
  const rate =
    Number(payload?.rate ?? payload?.exchangeRate ?? 0) ||
    (cryptoOut > 0 ? amountNgn / cryptoOut : 0);

  return {
    configured: true,
    provider: 'partna',
    asset,
    amountNgn,
    estimatedAmountCrypto: Number(cryptoOut.toFixed(6)),
    rateNgnPerUnit: Number(rate.toFixed(2)),
    feeNgn:
      payload?.feeNgn !== undefined && Number.isFinite(Number(payload.feeNgn))
        ? Number(payload.feeNgn)
        : payload?.fee !== undefined && Number.isFinite(Number(payload.fee))
          ? Number(payload.fee)
          : null,
    network: 'CELO',
    chainId: 42220,
    expiresAt: typeof payload?.expiresAt === 'string' ? payload.expiresAt : null,
    rawOfferId: typeof payload?.quoteId === 'string' ? payload.quoteId : null,
  };
}

export async function createMiniPayRampOrder(
  req: MiniPayOrderRequest,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<MiniPayOrderResult | UnconfiguredRampResult> {
  const amountNgn = validateRampAmountNgn(req.amountNgn);
  const asset = normalizeRampAsset(req.asset);
  if (!isValidEvmAddress(req.destinationAddress)) {
    throw new Error('A valid Celo 0x deposit address is required');
  }
  const provider: MiniPayRampProvider = req.provider || resolvePreferredProvider(env);

  if (provider === 'fonbnk') {
    const clientId = (env.FONBNK_CLIENT_ID || '').trim();
    const secret = (env.FONBNK_SIGNATURE_SECRET || '').trim();
    if (!clientId || !secret) {
      return buildUnconfiguredResult('fonbnk');
    }

    const baseUrl = validateRampBaseUrl(env.FONBNK_API_BASE_URL, DEFAULT_FONBNK_BASE_URL);
    const endpointPath = '/api/onramp/create-order';
    const timestamp = Date.now().toString();
    const signature = buildFonbnkSignature(secret, timestamp, endpointPath);

    const res = await fetchImpl(`${baseUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'x-client-id': clientId,
        'x-timestamp': timestamp,
        'x-signature': signature,
      },
      body: JSON.stringify({
        network: 'CELO',
        asset: asset === 'cUSD' ? 'CUSD' : asset,
        countryIsoCode: 'NG',
        paymentChannel: 'bank',
        amount: amountNgn,
        currency: 'NGN',
        address: req.destinationAddress,
        orderParams: req.reference,
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Fonbnk order failed (HTTP ${res.status})${body ? `: ${body.slice(0, 180)}` : ''}`);
    }

    const json: any = await res.json();
    const payload = json?.data ?? json;
    const bank = payload?.bankDetails ?? payload?.paymentDetails;

    return {
      configured: true,
      provider: 'fonbnk',
      asset,
      amountNgn,
      estimatedAmountCrypto: Number.isFinite(Number(payload?.cryptoAmount))
        ? Number(Number(payload.cryptoAmount).toFixed(6))
        : null,
      reference: req.reference,
      providerOrderId: typeof payload?.orderId === 'string' ? payload.orderId : typeof payload?.id === 'string' ? payload.id : null,
      destinationAddress: req.destinationAddress,
      network: 'CELO',
      chainId: 42220,
      bankDetails:
        bank?.accountNumber && bank?.bankName
          ? {
              bankName: String(bank.bankName),
              accountNumber: String(bank.accountNumber),
              accountName: String(bank.accountName || 'Fonbnk Settlement'),
              amountNgn,
              expiresAt: typeof bank.expiresAt === 'string' ? bank.expiresAt : null,
            }
          : null,
      checkoutUrl: extractSafeHttpsUrl(payload?.checkoutUrl ?? payload?.redirectUrl ?? payload?.paymentUrl),
      status: String(payload?.status || 'PENDING_PAYMENT'),
    };
  }

  // Partna dynamic bank account → Celo stablecoin order
  const apiKey = (env.PARTNA_API_KEY || '').trim();
  if (!apiKey) {
    return buildUnconfiguredResult('partna');
  }

  const baseUrl = validateRampBaseUrl(env.PARTNA_BASE_URL, DEFAULT_PARTNA_BASE_URL);
  const res = await fetchImpl(`${baseUrl}/v4/ramp`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: JSON.stringify({
      type: 'onramp',
      fiatCurrency: 'NGN',
      fiatAmount: amountNgn,
      cryptoCurrency: asset,
      network: 'CELO',
      walletAddress: req.destinationAddress,
      reference: req.reference,
      paymentMethod: 'bank_transfer',
      ...(req.customerEmail ? { customerEmail: req.customerEmail } : {}),
      ...(req.customerName ? { customerName: req.customerName } : {}),
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Partna order failed (HTTP ${res.status})${body ? `: ${body.slice(0, 180)}` : ''}`);
  }

  const json: any = await res.json();
  const payload = json?.data ?? json;
  const bank = payload?.bankDetails ?? payload?.virtualAccount ?? payload?.paymentInstructions;

  return {
    configured: true,
    provider: 'partna',
    asset,
    amountNgn,
    estimatedAmountCrypto: Number.isFinite(Number(payload?.cryptoAmount ?? payload?.receiveAmount))
      ? Number(Number(payload.cryptoAmount ?? payload.receiveAmount).toFixed(6))
      : null,
    reference: req.reference,
    providerOrderId: typeof payload?.id === 'string' ? payload.id : typeof payload?.orderId === 'string' ? payload.orderId : null,
    destinationAddress: req.destinationAddress,
    network: 'CELO',
    chainId: 42220,
    bankDetails:
      bank?.accountNumber && bank?.bankName
        ? {
            bankName: String(bank.bankName),
            accountNumber: String(bank.accountNumber),
            accountName: String(bank.accountName || 'Partna Settlement'),
            amountNgn,
            expiresAt: typeof bank.expiresAt === 'string' ? bank.expiresAt : null,
          }
        : null,
    // Partna runs strictly in-app inside AJO ComFi — never redirect users outside AJO
    checkoutUrl: null,
    status: String(payload?.status || 'PENDING_TRANSFER'),
  };
}
