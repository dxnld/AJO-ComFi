import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'crypto';

export type BiometricModality = 'fingerprint' | 'face' | 'device';

export interface ParsedClientData {
  type: string;
  challenge: string;
  origin: string;
}

export interface ParsedAuthData {
  rpIdHash: Buffer;
  flags: number;
  userPresent: boolean;
  userVerified: boolean;
  attestedDataIncluded: boolean;
  signCount: number;
  credentialId?: Buffer;
  cosePublicKeyBytes?: Buffer;
}

export function toBase64Url(input: Buffer | Uint8Array): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function fromBase64Url(input: string): Buffer {
  const clean = (input || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4));
  return Buffer.from(clean + pad, 'base64');
}

export function randomChallenge(): string {
  return toBase64Url(randomBytes(32));
}

export function parseClientData(clientDataJsonB64u: string): ParsedClientData {
  const raw = fromBase64Url(clientDataJsonB64u).toString('utf8');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid clientDataJSON');
  }
  return {
    type: String(parsed.type || ''),
    challenge: String(parsed.challenge || ''),
    origin: String(parsed.origin || ''),
  };
}

export function parseAuthenticatorData(authData: Buffer): ParsedAuthData {
  if (!Buffer.isBuffer(authData) || authData.length < 37) {
    throw new Error('Authenticator data is too short');
  }
  const rpIdHash = authData.subarray(0, 32);
  const flags = authData[32];
  const userPresent = Boolean(flags & 0x01);
  const userVerified = Boolean(flags & 0x04);
  const attestedDataIncluded = Boolean(flags & 0x40);
  const signCount = authData.readUInt32BE(33);

  const result: ParsedAuthData = {
    rpIdHash,
    flags,
    userPresent,
    userVerified,
    attestedDataIncluded,
    signCount,
  };

  if (attestedDataIncluded) {
    if (authData.length < 55) {
      throw new Error('Attested credential data is truncated');
    }
    const credIdLen = authData.readUInt16BE(53);
    const credEnd = 55 + credIdLen;
    if (authData.length <= credEnd) {
      throw new Error('Attested credential payload is truncated');
    }
    result.credentialId = authData.subarray(55, credEnd);
    result.cosePublicKeyBytes = authData.subarray(credEnd);
  }

  return result;
}

export function verifyRpIdHash(rpIdHash: Buffer, rpId: string): boolean {
  const expected = createHash('sha256').update(rpId.trim().toLowerCase()).digest();
  if (rpIdHash.length !== expected.length) return false;
  return timingSafeEqual(rpIdHash, expected);
}

export function resolveRpContext(headers: Record<string, any> | undefined): {
  rpId: string;
  allowedOrigins: string[];
} {
  const originHeader = String(headers?.origin || '').trim();
  const forwardedHost = String(headers?.['x-forwarded-host'] || '')
    .split(',')[0]
    .trim();
  const hostHeader = String(headers?.host || '').trim();
  const rawHost = forwardedHost || hostHeader || 'localhost';
  const hostOnly = rawHost.replace(/:\d+$/, '').toLowerCase();

  let rpId = hostOnly || 'localhost';
  const allowed = new Set<string>();

  if (originHeader) {
    try {
      const u = new URL(originHeader);
      allowed.add(u.origin);
      const originHost = u.hostname.toLowerCase();
      if (
        originHost === hostOnly ||
        originHost.endsWith(`.${hostOnly}`) ||
        hostOnly.endsWith(`.${originHost}`)
      ) {
        rpId = originHost;
      }
    } catch {
      // ignore malformed origin header
    }
  }

  if (rawHost) {
    allowed.add(`https://${rawHost}`);
    allowed.add(`http://${rawHost}`);
  }

  if (process.env.APP_URL) {
    try {
      const appUrl = new URL(process.env.APP_URL);
      allowed.add(appUrl.origin);
    } catch {
      // ignore malformed APP_URL
    }
  }

  return { rpId, allowedOrigins: Array.from(allowed) };
}

/**
 * Minimal deterministic CBOR decoder supporting maps, arrays, ints, byte/text strings.
 * Enough to decode WebAuthn attestationObject and COSE public keys without external deps.
 */
function readCborLength(buf: Buffer, offset: number, additional: number): [number, number] {
  if (additional < 24) return [additional, offset];
  if (additional === 24) {
    if (offset + 1 > buf.length) throw new Error('Truncated CBOR uint8');
    return [buf[offset], offset + 1];
  }
  if (additional === 25) {
    if (offset + 2 > buf.length) throw new Error('Truncated CBOR uint16');
    return [buf.readUInt16BE(offset), offset + 2];
  }
  if (additional === 26) {
    if (offset + 4 > buf.length) throw new Error('Truncated CBOR uint32');
    return [buf.readUInt32BE(offset), offset + 4];
  }
  throw new Error(`Unsupported CBOR length encoding: ${additional}`);
}

export function decodeCbor(buf: Buffer, start = 0): { value: any; offset: number } {
  if (start >= buf.length) throw new Error('Unexpected end of CBOR buffer');
  const initial = buf[start];
  const major = initial >> 5;
  const additional = initial & 0x1f;
  let offset = start + 1;

  if (major === 0) {
    const [val, next] = readCborLength(buf, offset, additional);
    return { value: val, offset: next };
  }
  if (major === 1) {
    const [val, next] = readCborLength(buf, offset, additional);
    return { value: -1 - val, offset: next };
  }
  if (major === 2) {
    const [len, next] = readCborLength(buf, offset, additional);
    const end = next + len;
    if (end > buf.length) throw new Error('Truncated CBOR bytes');
    return { value: Buffer.from(buf.subarray(next, end)), offset: end };
  }
  if (major === 3) {
    const [len, next] = readCborLength(buf, offset, additional);
    const end = next + len;
    if (end > buf.length) throw new Error('Truncated CBOR string');
    return { value: buf.subarray(next, end).toString('utf8'), offset: end };
  }
  if (major === 4) {
    const [len, next] = readCborLength(buf, offset, additional);
    offset = next;
    const arr: any[] = [];
    for (let i = 0; i < len; i++) {
      const item = decodeCbor(buf, offset);
      arr.push(item.value);
      offset = item.offset;
    }
    return { value: arr, offset };
  }
  if (major === 5) {
    const [len, next] = readCborLength(buf, offset, additional);
    offset = next;
    const map = new Map<any, any>();
    for (let i = 0; i < len; i++) {
      const k = decodeCbor(buf, offset);
      const v = decodeCbor(buf, k.offset);
      map.set(k.value, v.value);
      offset = v.offset;
    }
    return { value: map, offset };
  }
  if (major === 7) {
    if (additional === 20) return { value: false, offset };
    if (additional === 21) return { value: true, offset };
    if (additional === 22) return { value: null, offset };
  }
  throw new Error(`Unsupported CBOR major type ${major}`);
}

export function extractAuthDataFromAttestation(attestationObjectB64u: string): Buffer {
  const buf = fromBase64Url(attestationObjectB64u);
  const { value } = decodeCbor(buf);
  if (!(value instanceof Map)) {
    throw new Error('Invalid attestationObject');
  }
  const authData = value.get('authData');
  if (!Buffer.isBuffer(authData)) {
    throw new Error('Missing authData in attestationObject');
  }
  return authData;
}

export function coseKeyToSpki(coseKeyBytes: Buffer): {
  spkiBase64: string;
  algorithm: number;
} {
  const { value } = decodeCbor(coseKeyBytes);
  if (!(value instanceof Map)) {
    throw new Error('Invalid COSE public key');
  }

  const kty = value.get(1);
  const alg = value.get(3);

  // ES256 (EC2, P-256)
  if (kty === 2 && value.get(-1) === 1 && (alg === -7 || alg === undefined)) {
    const x = value.get(-2);
    const y = value.get(-3);
    if (!Buffer.isBuffer(x) || !Buffer.isBuffer(y)) {
      throw new Error('Invalid EC2 COSE key coordinates');
    }
    const pub = createPublicKey({
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: toBase64Url(x),
        y: toBase64Url(y),
      },
      format: 'jwk',
    });
    const der = pub.export({ type: 'spki', format: 'der' });
    return { spkiBase64: Buffer.from(der).toString('base64'), algorithm: -7 };
  }

  // RS256 (RSA)
  if (kty === 3 && (alg === -257 || alg === undefined)) {
    const n = value.get(-1);
    const e = value.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e)) {
      throw new Error('Invalid RSA COSE key parameters');
    }
    const pub = createPublicKey({
      key: {
        kty: 'RSA',
        n: toBase64Url(n),
        e: toBase64Url(e),
      },
      format: 'jwk',
    });
    const der = pub.export({ type: 'spki', format: 'der' });
    return { spkiBase64: Buffer.from(der).toString('base64'), algorithm: -257 };
  }

  throw new Error('Unsupported biometric key algorithm');
}

export function verifyAssertionSignature(input: {
  publicKeySpkiBase64: string;
  algorithm: number;
  authData: Buffer;
  clientDataJSON: Buffer;
  signature: Buffer;
}): boolean {
  const pubKey = createPublicKey({
    key: Buffer.from(input.publicKeySpkiBase64, 'base64'),
    format: 'der',
    type: 'spki',
  });
  const clientDataHash = createHash('sha256').update(input.clientDataJSON).digest();
  const signedPayload = Buffer.concat([input.authData, clientDataHash]);
  if (input.algorithm === -7 || input.algorithm === -257) {
    return verify('sha256', signedPayload, pubKey, input.signature);
  }
  return false;
}

export class ChallengeStore {
  private entries = new Map<string, { challenge: string; purpose: 'register' | 'verify'; expiresAt: number }>();

  save(userId: string, purpose: 'register' | 'verify', challenge: string, ttlMs = 5 * 60 * 1000) {
    this.entries.set(`${purpose}:${userId}`, {
      challenge,
      purpose,
      expiresAt: Date.now() + ttlMs,
    });
  }

  consume(userId: string, purpose: 'register' | 'verify', expectedChallenge: string): boolean {
    const key = `${purpose}:${userId}`;
    const entry = this.entries.get(key);
    this.entries.delete(key);
    if (!entry) return false;
    if (Date.now() > entry.expiresAt) return false;
    const a = Buffer.from(entry.challenge);
    const b = Buffer.from(expectedChallenge || '');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }
}

export class BiometricTokenAuthority {
  private readonly secret: Buffer;
  private readonly usedNonces = new Map<string, number>();

  constructor(secretSeed?: string) {
    this.secret = secretSeed
      ? createHash('sha256').update(secretSeed).digest()
      : randomBytes(32);
  }

  issue(userId: string, ttlMs = 2 * 60 * 1000): string {
    const payload = {
      sub: userId,
      jti: toBase64Url(randomBytes(16)),
      exp: Date.now() + ttlMs,
      typ: 'bio_pay',
    };
    const encoded = toBase64Url(Buffer.from(JSON.stringify(payload), 'utf8'));
    const sig = toBase64Url(createHmac('sha256', this.secret).update(encoded).digest());
    return `${encoded}.${sig}`;
  }

  consume(token: string, expectedUserId: string): boolean {
    if (typeof token !== 'string' || !token.includes('.')) return false;
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return false;

    const expectedSig = toBase64Url(createHmac('sha256', this.secret).update(encoded).digest());
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

    let payload: any;
    try {
      payload = JSON.parse(fromBase64Url(encoded).toString('utf8'));
    } catch {
      return false;
    }

    const now = Date.now();
    if (
      !payload ||
      payload.typ !== 'bio_pay' ||
      payload.sub !== expectedUserId ||
      typeof payload.jti !== 'string' ||
      typeof payload.exp !== 'number' ||
      now > payload.exp
    ) {
      return false;
    }

    if (this.usedNonces.has(payload.jti)) return false;
    this.usedNonces.set(payload.jti, payload.exp);

    if (this.usedNonces.size > 2000) {
      for (const [nonce, exp] of this.usedNonces.entries()) {
        if (now > exp) this.usedNonces.delete(nonce);
      }
    }

    return true;
  }
}
