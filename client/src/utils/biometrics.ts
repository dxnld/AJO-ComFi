import { apiCall } from '../api';

export type BiometricModality = 'fingerprint' | 'face' | 'device';

export interface BiometricCredentialSummary {
  id: string;
  label: string;
  modality: BiometricModality;
  createdAt: string;
  lastUsedAt?: string | null;
}

export interface BiometricStatusResponse {
  enabled: boolean;
  credentials: BiometricCredentialSummary[];
}

export interface BiometricSupportInfo {
  supported: boolean;
  platformAvailable: boolean;
  suggestedLabel: string;
  suggestedModality: BiometricModality;
}

function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUint8Array(value: string): Uint8Array {
  const clean = value.replace(/-/g, '+').replace(/_/g, '/');
  const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4));
  const binary = atob(clean + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function friendlyBiometricError(err: any): string {
  const name = String(err?.name || '');
  const msg = String(err?.message || '');

  if (name === 'NotAllowedError') {
    return 'Biometric prompt was cancelled or blocked in this browser view. Use your 4-digit PIN or open in your phone browser.';
  }
  if (name === 'SecurityError') {
    return 'Device biometrics cannot run in this embedded view. Open in your device browser or use your 4-digit PIN.';
  }
  if (name === 'NotSupportedError') {
    return 'This device or browser does not support fingerprint or Face ID verification.';
  }
  if (name === 'InvalidStateError') {
    return 'This biometric method is already registered on your device.';
  }
  return msg || 'Biometric verification failed. Please use your 4-digit PIN.';
}

export async function detectBiometricSupport(): Promise<BiometricSupportInfo> {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isApple = /iPhone|iPad|Macintosh/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const suggestedModality: BiometricModality = isApple
    ? 'face'
    : isAndroid
      ? 'fingerprint'
      : 'device';
  const suggestedLabel = isApple
    ? 'Face ID / Touch ID'
    : isAndroid
      ? 'Fingerprint'
      : 'Device biometrics';

  const supported =
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials?.create && navigator.credentials?.get);

  if (!supported) {
    return {
      supported: false,
      platformAvailable: false,
      suggestedLabel,
      suggestedModality,
    };
  }

  let platformAvailable = false;
  try {
    platformAvailable =
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
        ? await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        : false;
  } catch {
    platformAvailable = false;
  }

  return {
    supported,
    platformAvailable,
    suggestedLabel,
    suggestedModality,
  };
}

export async function fetchBiometricStatus(): Promise<BiometricStatusResponse> {
  try {
    return await apiCall<BiometricStatusResponse>('/auth/biometrics/status');
  } catch {
    return { enabled: false, credentials: [] };
  }
}

export async function enrollBiometric(input: {
  pin: string;
  modality: BiometricModality;
  label?: string;
}): Promise<BiometricStatusResponse> {
  const opts = await apiCall<any>('/auth/biometrics/register/options', {
    method: 'POST',
    body: JSON.stringify({ pin: input.pin }),
  });

  const publicKey: PublicKeyCredentialCreationOptions = {
    challenge: base64UrlToUint8Array(opts.challenge) as BufferSource,
    rp: opts.rp,
    user: {
      id: base64UrlToUint8Array(opts.user.id) as BufferSource,
      name: opts.user.name,
      displayName: opts.user.displayName,
    },
    pubKeyCredParams: opts.pubKeyCredParams,
    authenticatorSelection: opts.authenticatorSelection,
    timeout: opts.timeout || 60000,
    attestation: 'none',
    excludeCredentials: (opts.excludeCredentials || []).map((c: any) => ({
      id: base64UrlToUint8Array(c.id) as BufferSource,
      type: 'public-key',
    })),
  };

  let created: PublicKeyCredential | null;
  try {
    created = (await navigator.credentials.create({
      publicKey,
    })) as PublicKeyCredential | null;
  } catch (err) {
    throw new Error(friendlyBiometricError(err));
  }

  if (!created) {
    throw new Error('Biometric setup was cancelled.');
  }

  const response = created.response as AuthenticatorAttestationResponse;
  return apiCall<BiometricStatusResponse>('/auth/biometrics/register/verify', {
    method: 'POST',
    body: JSON.stringify({
      credentialId: bufferToBase64Url(created.rawId),
      clientDataJSON: bufferToBase64Url(response.clientDataJSON),
      attestationObject: bufferToBase64Url(response.attestationObject),
      modality: input.modality,
      label: input.label,
    }),
  });
}

export async function verifyBiometricForPayment(): Promise<{
  biometricToken: string;
  label: string;
  modality: BiometricModality;
}> {
  const opts = await apiCall<any>('/auth/biometrics/verify/options', {
    method: 'POST',
  });

  const publicKey: PublicKeyCredentialRequestOptions = {
    challenge: base64UrlToUint8Array(opts.challenge) as BufferSource,
    rpId: opts.rpId,
    timeout: opts.timeout || 60000,
    userVerification: 'required',
    allowCredentials: (opts.allowCredentials || []).map((c: any) => ({
      id: base64UrlToUint8Array(c.id) as BufferSource,
      type: 'public-key',
    })),
  };

  let assertion: PublicKeyCredential | null;
  try {
    assertion = (await navigator.credentials.get({
      publicKey,
    })) as PublicKeyCredential | null;
  } catch (err) {
    throw new Error(friendlyBiometricError(err));
  }

  if (!assertion) {
    throw new Error('Biometric verification was cancelled.');
  }

  const response = assertion.response as AuthenticatorAssertionResponse;
  const res = await apiCall<{
    verified: boolean;
    biometricToken: string;
    label: string;
    modality: BiometricModality;
  }>('/auth/biometrics/verify', {
    method: 'POST',
    body: JSON.stringify({
      credentialId: bufferToBase64Url(assertion.rawId),
      clientDataJSON: bufferToBase64Url(response.clientDataJSON),
      authenticatorData: bufferToBase64Url(response.authenticatorData),
      signature: bufferToBase64Url(response.signature),
    }),
  });

  if (!res?.biometricToken) {
    throw new Error('Could not complete biometric verification.');
  }
  return {
    biometricToken: res.biometricToken,
    label: res.label,
    modality: res.modality,
  };
}

export async function removeBiometricCredential(id: string): Promise<BiometricStatusResponse> {
  return apiCall<BiometricStatusResponse>(`/auth/biometrics/${id}`, {
    method: 'DELETE',
  });
}
