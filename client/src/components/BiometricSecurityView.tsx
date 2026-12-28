import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Fingerprint,
  ScanFace,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { shortDate } from '../api';
import { User } from '../types';
import {
  BiometricCredentialSummary,
  BiometricModality,
  BiometricSupportInfo,
  detectBiometricSupport,
  enrollBiometric,
  fetchBiometricStatus,
  removeBiometricCredential,
} from '../utils/biometrics';

export const BiometricSecurityView: React.FC<{
  user: User;
  onBack: () => void;
  onGoSetTxPin: () => void;
  onNotify: (msg: string, bad?: boolean) => void;
  onStatusChange?: (enabled: boolean, count: number) => void;
}> = ({ user, onBack, onGoSetTxPin, onNotify, onStatusChange }) => {
  const [support, setSupport] = useState<BiometricSupportInfo | null>(null);
  const [credentials, setCredentials] = useState<BiometricCredentialSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [setupModality, setSetupModality] = useState<BiometricModality | null>(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const [sup, st] = await Promise.all([
        detectBiometricSupport(),
        fetchBiometricStatus(),
      ]);
      setSupport(sup);
      setCredentials(st.credentials || []);
      onStatusChange?.(st.enabled, (st.credentials || []).length);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupModality) return;
    if (!/^\d{4}$/.test(pin)) {
      onNotify('Enter your 4-digit transaction PIN first', true);
      return;
    }
    setBusy(true);
    try {
      const label =
        setupModality === 'face'
          ? 'Face ID'
          : setupModality === 'fingerprint'
            ? 'Fingerprint'
            : support?.suggestedLabel || 'Device biometrics';
      const updated = await enrollBiometric({
        pin,
        modality: setupModality,
        label,
      });
      setCredentials(updated.credentials || []);
      onStatusChange?.(updated.enabled, (updated.credentials || []).length);
      setPin('');
      setSetupModality(null);
      onNotify(`${label} enabled for payments`);
    } catch (err: any) {
      onNotify(err.message || 'Could not enable biometrics', true);
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (cred: BiometricCredentialSummary) => {
    setBusy(true);
    try {
      const updated = await removeBiometricCredential(cred.id);
      setCredentials(updated.credentials || []);
      onStatusChange?.(updated.enabled, (updated.credentials || []).length);
      onNotify(`Removed ${cred.label}`);
    } catch (err: any) {
      onNotify(err.message || 'Could not remove biometric method', true);
    } finally {
      setBusy(false);
    }
  };

  const hasFingerprint = credentials.some((c) => c.modality === 'fingerprint');
  const hasFace = credentials.some((c) => c.modality === 'face');

  return (
    <div className="max-w-lg mx-auto space-y-5 pb-16">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display text-lg font-bold">Biometric payments</h1>
      </div>

      <section className="surface-card rounded-2xl p-4 flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-[#3EB37A]/15 text-[#3EB37A] flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <div className="text-sm font-bold">Fingerprint &amp; Face ID</div>
          <p className="text-xs text-[var(--c-muted)] leading-relaxed">
            Approve transfers, withdrawals, contributions, and loans using your device lock. Biometric data never leaves your device, and your 4-digit PIN always works as backup.
          </p>
        </div>
      </section>

      {!user.hasTransactionPin && (
        <section className="surface-card rounded-2xl p-4 space-y-3">
          <p className="text-xs text-[var(--c-muted)] leading-relaxed">
            Set your 4-digit transaction PIN first before enabling fingerprint or Face ID.
          </p>
          <button
            type="button"
            onClick={onGoSetTxPin}
            className="btn-primary w-full min-h-[44px] rounded-xl text-sm font-semibold"
          >
            Set 4-digit PIN
          </button>
        </section>
      )}

      {user.hasTransactionPin && !loading && support && !support.supported && (
        <section className="surface-card rounded-2xl p-4 text-xs text-[var(--c-muted)] leading-relaxed">
          Your current browser does not support built-in fingerprint or Face ID verification. Open AJO ComFi in Safari, Chrome, or Edge on your phone to set it up.
        </section>
      )}

      {user.hasTransactionPin && (
        <section className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy || loading}
            onClick={() => {
              setPin('');
              setSetupModality('fingerprint');
            }}
            data-testid="enroll-fingerprint-btn"
            className={`surface-card rounded-2xl p-4 text-left space-y-2.5 transition-all hover:bg-[var(--c-surface-2)] disabled:opacity-50 ${
              setupModality === 'fingerprint' ? 'ring-2 ring-[#3EB37A]' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-full bg-[#3EB37A]/15 text-[#3EB37A] flex items-center justify-center">
                <Fingerprint className="w-5 h-5" />
              </div>
              {hasFingerprint && (
                <CheckCircle2 className="w-4 h-4 text-[#3EB37A]" />
              )}
            </div>
            <div>
              <div className="text-sm font-bold">Fingerprint</div>
              <div className="text-[11px] text-[var(--c-muted)]">
                {hasFingerprint ? 'Add another' : 'Tap to set up'}
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={busy || loading}
            onClick={() => {
              setPin('');
              setSetupModality('face');
            }}
            data-testid="enroll-face-btn"
            className={`surface-card rounded-2xl p-4 text-left space-y-2.5 transition-all hover:bg-[var(--c-surface-2)] disabled:opacity-50 ${
              setupModality === 'face' ? 'ring-2 ring-[#c0b0ff]' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-full bg-[#c0b0ff]/15 text-[#c0b0ff] flex items-center justify-center">
                <ScanFace className="w-5 h-5" />
              </div>
              {hasFace && <CheckCircle2 className="w-4 h-4 text-[#3EB37A]" />}
            </div>
            <div>
              <div className="text-sm font-bold">Face ID</div>
              <div className="text-[11px] text-[var(--c-muted)]">
                {hasFace ? 'Add another' : 'Tap to set up'}
              </div>
            </div>
          </button>
        </section>
      )}

      {setupModality && (
        <form onSubmit={handleEnroll} className="surface-card rounded-2xl p-4 space-y-3.5">
          <div className="flex items-center gap-2.5">
            {setupModality === 'face' ? (
              <ScanFace className="w-5 h-5 text-[#c0b0ff]" />
            ) : (
              <Fingerprint className="w-5 h-5 text-[#3EB37A]" />
            )}
            <div className="text-sm font-bold">
              Confirm PIN to enable {setupModality === 'face' ? 'Face ID' : 'Fingerprint'}
            </div>
          </div>

          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            required
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="4-digit transaction PIN"
            className="w-full min-h-[48px] rounded-xl surface-muted px-3.5 text-sm num tracking-[0.3em] outline-none focus:ring-2 focus:ring-[#3EB37A]"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSetupModality(null);
                setPin('');
              }}
              className="min-h-[44px] rounded-xl surface-muted text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || pin.length !== 4}
              className="btn-primary min-h-[44px] rounded-xl text-xs font-semibold disabled:opacity-50"
            >
              {busy ? 'Waiting for device...' : 'Continue'}
            </button>
          </div>
        </form>
      )}

      <section className="space-y-2.5">
        <h2 className="font-display text-sm font-bold text-[var(--c-muted)] uppercase tracking-wide">
          Enabled methods ({credentials.length})
        </h2>
        {loading ? (
          <div className="surface-card rounded-2xl p-4 text-xs text-[var(--c-muted)]">
            Loading biometric settings...
          </div>
        ) : credentials.length === 0 ? (
          <div className="surface-card rounded-2xl p-4 text-xs text-[var(--c-muted)]">
            No fingerprint or Face ID method is set up yet.
          </div>
        ) : (
          <div className="surface-card rounded-2xl divide-y divide-[var(--c-border)]">
            {credentials.map((cred) => (
              <div key={cred.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      cred.modality === 'face'
                        ? 'bg-[#c0b0ff]/15 text-[#c0b0ff]'
                        : 'bg-[#3EB37A]/15 text-[#3EB37A]'
                    }`}
                  >
                    {cred.modality === 'face' ? (
                      <ScanFace className="w-4 h-4" />
                    ) : (
                      <Fingerprint className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{cred.label}</div>
                    <div className="text-[11px] text-[var(--c-muted)] num">
                      Added {shortDate(cred.createdAt)}
                      {cred.lastUsedAt ? ` · Used ${shortDate(cred.lastUsedAt)}` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRemove(cred)}
                  className="w-9 h-9 rounded-full surface-muted flex items-center justify-center text-rose-400 hover:bg-rose-500/15 disabled:opacity-50"
                  aria-label={`Remove ${cred.label}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
