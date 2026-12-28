import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'crypto';
import {
  BiometricTokenAuthority,
  ChallengeStore,
  coseKeyToSpki,
  fromBase64Url,
  parseAuthenticatorData,
  parseClientData,
  toBase64Url,
  verifyAssertionSignature,
  verifyRpIdHash,
} from './biometric-crypto';

function encodeCborBytes(b: Buffer): Buffer {
  const len = b.length;
  if (len < 24) return Buffer.concat([Buffer.from([0x40 + len]), b]);
  return Buffer.concat([Buffer.from([0x58, len]), b]);
}

function encodeCborInt(n: number): Buffer {
  if (n >= 0 && n < 24) return Buffer.from([n]);
  if (n < 0 && -1 - n < 24) return Buffer.from([0x20 + (-1 - n)]);
  throw new Error(`Test helper unsupported int: ${n}`);
}

test('ChallengeStore issues single-use challenges bound to user and purpose', () => {
  const store = new ChallengeStore();
  store.save('u1', 'verify', 'abc123');
  assert.equal(store.consume('u2', 'verify', 'abc123'), false);
  store.save('u1', 'verify', 'abc123');
  assert.equal(store.consume('u1', 'verify', 'wrong'), false);
  store.save('u1', 'verify', 'abc123');
  assert.equal(store.consume('u1', 'verify', 'abc123'), true);
  assert.equal(store.consume('u1', 'verify', 'abc123'), false);
});

test('BiometricTokenAuthority enforces single-use and strict user binding', () => {
  const auth = new BiometricTokenAuthority('unit-test-secret');
  const token = auth.issue('user-A');
  assert.equal(auth.consume(token, 'user-B'), false);
  assert.equal(auth.consume(token, 'user-A'), true);
  assert.equal(auth.consume(token, 'user-A'), false);
  assert.equal(auth.consume('tampered.sig', 'user-A'), false);
});

test('ES256 COSE key conversion and assertion signature verification succeed and reject tampering', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  const jwk = publicKey.export({ format: 'jwk' }) as any;
  const x = fromBase64Url(jwk.x);
  const y = fromBase64Url(jwk.y);

  // Build CBOR map: { 1: 2, 3: -7, -1: 1, -2: x, -3: y }
  const coseKey = Buffer.concat([
    Buffer.from([0xa5]),
    encodeCborInt(1),
    encodeCborInt(2),
    encodeCborInt(3),
    encodeCborInt(-7),
    encodeCborInt(-1),
    encodeCborInt(1),
    encodeCborInt(-2),
    encodeCborBytes(x),
    encodeCborInt(-3),
    encodeCborBytes(y),
  ]);

  const converted = coseKeyToSpki(coseKey);
  assert.equal(converted.algorithm, -7);

  const rpId = 'ajocomfi.app';
  const rpIdHash = createHash('sha256').update(rpId).digest();
  const flags = Buffer.from([0x05]); // UP + UV
  const signCount = Buffer.alloc(4);
  signCount.writeUInt32BE(7, 0);
  const authData = Buffer.concat([rpIdHash, flags, signCount]);

  const parsedAuth = parseAuthenticatorData(authData);
  assert.equal(parsedAuth.userPresent, true);
  assert.equal(parsedAuth.userVerified, true);
  assert.equal(parsedAuth.signCount, 7);
  assert.equal(verifyRpIdHash(parsedAuth.rpIdHash, rpId), true);
  assert.equal(verifyRpIdHash(parsedAuth.rpIdHash, 'evil.example'), false);

  const clientDataJSON = Buffer.from(
    JSON.stringify({
      type: 'webauthn.get',
      challenge: 'chal-1',
      origin: 'https://ajocomfi.app',
    }),
    'utf8',
  );
  const parsedClient = parseClientData(toBase64Url(clientDataJSON));
  assert.equal(parsedClient.type, 'webauthn.get');
  assert.equal(parsedClient.challenge, 'chal-1');

  const clientDataHash = createHash('sha256').update(clientDataJSON).digest();
  const sig = sign('sha256', Buffer.concat([authData, clientDataHash]), privateKey);

  assert.equal(
    verifyAssertionSignature({
      publicKeySpkiBase64: converted.spkiBase64,
      algorithm: -7,
      authData,
      clientDataJSON,
      signature: sig,
    }),
    true,
  );

  const badClient = Buffer.from(
    JSON.stringify({
      type: 'webauthn.get',
      challenge: 'chal-tampered',
      origin: 'https://ajocomfi.app',
    }),
    'utf8',
  );
  assert.equal(
    verifyAssertionSignature({
      publicKeySpkiBase64: converted.spkiBase64,
      algorithm: -7,
      authData,
      clientDataJSON: badClient,
      signature: sig,
    }),
    false,
  );
});
