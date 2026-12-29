import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  Fingerprint,
  Headset,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  ShieldCheck,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { apiCall, naira, shortDate } from '../api';
import { useCurrency } from '../currency/CurrencyContext';
import {
  AuthorizedAgentCreator,
  AuthorizedAgentCreatorsResponse,
  BankAccount,
  BeeAgentAccess,
  KycInfo,
  ScoreEventItem,
  TabName,
  User,
} from '../types';
import { ScoreGaugeArc } from './AjoLogo';
import { AJO_SCORE_RATINGS, getAjoScoreRating } from '../utils/scoreRating';
import { PWAInstallButton } from './PWABanners';
import { SpiderEmptyState } from './SpiderEmptyState';

export const AjoScoreView: React.FC<{
  user: User;
  scoreEvents: ScoreEventItem[];
  onBack: () => void;
}> = ({ user, scoreEvents, onBack }) => {
  const monthDelta = scoreEvents.reduce((sum, e) => sum + e.delta, 0);
  const loanUnlocked = user.ajoScore >= 600;
  const loanProgress = Math.min(100, Math.round((user.ajoScore / 600) * 100));

  return (
    <div className="max-w-lg mx-auto space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display text-lg font-bold">Ajo Score</h1>
      </div>

      <div className="surface-card rounded-[26px] p-5 sm:p-6 text-center space-y-3 relative overflow-hidden">
        <div className="flex items-center justify-center gap-2.5 text-left pb-1">
          <span className="ajo-accent-bar w-[3.5px] h-8 rounded-full" />
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--c-muted)]">
              Trust Index
            </div>
            <div className="text-xs text-[var(--c-text)] font-medium">
              Live circle &amp; repayment score
            </div>
          </div>
        </div>
        <ScoreGaugeArc score={user.ajoScore} />
        {monthDelta !== 0 && (
          <div className="text-xs font-semibold text-[#3EB37A]">
            {monthDelta > 0
              ? `You gained ${monthDelta} points recently`
              : `${monthDelta} points recently`}
          </div>
        )}
      </div>

      {/* 600+ Loan Eligibility */}
      <div className="surface-card rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold">P2P Loan Eligibility (600+)</div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              loanUnlocked
                ? 'bg-[#3EB37A]/15 text-[#1f7a4c] dark:text-[#7ee2b0]'
                : 'bg-[#c0b0ff]/20 text-[#5a43a8] dark:text-[#d8ceff]'
            }`}
          >
            {loanUnlocked ? 'Unlocked' : `${Math.max(0, 600 - user.ajoScore)} pts away`}
          </span>
        </div>
        <div className="h-2 rounded-full surface-muted overflow-hidden">
          <div
            className="h-full rounded-full bg-[#3EB37A] transition-all"
            style={{ width: `${loanProgress}%` }}
          />
        </div>
        <p className="text-xs text-[var(--c-muted)] leading-snug">
          {loanUnlocked
            ? 'Your score qualifies for peer-to-peer lending inside AJO ComFi.'
            : 'Complete savings cycles and pay on time to reach 600 and unlock P2P loan requests.'}
        </p>
      </div>

      <section className="space-y-2.5">
        <h2 className="font-display text-base font-bold">Recent changes</h2>
        {scoreEvents.length === 0 ? (
          <div className="surface-card rounded-2xl">
            <SpiderEmptyState
              compact
              title="No score changes yet"
              body="Your Ajo Score updates appear here."
            />
          </div>
        ) : (
          <div className="surface-card rounded-2xl divide-y divide-[var(--c-border)]">
            {scoreEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-4 flex items-center justify-between gap-3 text-sm"
              >
                <div>
                  <div className="font-semibold">
                    {(ev.event || 'EVENT').replace(/_/g, ' ')}
                  </div>
                  <div className="text-xs text-[var(--c-muted)]">
                    {shortDate(ev.createdAt)}
                  </div>
                </div>
                <span
                  className={`num font-bold ${
                    ev.delta >= 0 ? 'text-emerald-400' : 'text-[var(--c-muted)]'
                  }`}
                >
                  {ev.delta >= 0 ? `+${ev.delta}` : ev.delta}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2.5">
        <h2 className="font-display text-base font-bold">
          What moves your score
        </h2>
        <div className="surface-card rounded-2xl px-4 divide-y divide-[var(--c-border)] text-sm">
          {[
            ['Completing a cycle', '+15', true],
            ['Early contribution', '+10', true],
            ['Early loan repayment', '+8', true],
            ['Completing a challenge', '+6', true],
            ['On-time loan repayment', '+5', true],
            ['On-time contribution', '+3', true],
            ['Late within grace period', '-10', false],
            ['Late after grace period', '-25', false],
            ['Loan overdue (7+ days)', '-40', false],
            ['Missing a contribution', '-50', false],
            ['Cycle disruption', '-75', false],
            ['Loan default', '-100', false],
          ].map(([rule, delta, pos]) => (
            <div
              key={String(rule)}
              className="py-3 flex items-center justify-between gap-4"
            >
              <span>{rule}</span>
              <span
                className={`num font-bold ${
                  pos ? 'text-emerald-400' : 'text-[var(--c-muted)]'
                }`}
              >
                {delta}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="font-display text-base font-bold">
          Ajo Score rating scale
        </h2>
        <div className="surface-card rounded-2xl divide-y divide-[var(--c-border)]">
          {AJO_SCORE_RATINGS.map((band) => {
            const current = getAjoScoreRating(user.ajoScore).id === band.id;
            return (
              <div
                key={band.id}
                className={`p-3.5 flex items-center justify-between gap-3 ${
                  current ? 'bg-[#3EB37A]/8' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${band.badgeClass}`}
                    >
                      {band.label}
                    </span>
                    <span className="num text-xs font-semibold text-[var(--c-muted)]">
                      {band.range}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--c-muted)] mt-1">
                    {band.summary}
                  </div>
                </div>
                {current && (
                  <span className="text-[10px] font-bold text-[#3EB37A] shrink-0">
                    Current
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_SOURCE_BYTES = 8 * 1024 * 1024;

function isSafeAvatarUrl(url?: string | null): url is string {
  return Boolean(url && (url.startsWith('https://') || url.startsWith('http://')));
}

function readAndResizeAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image'));
      img.onload = () => {
        try {
          const size = 512;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          const side = Math.min(img.width, img.height);
          const sx = Math.max(0, (img.width - side) / 2);
          const sy = Math.max(0, (img.height - side) / 2);
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const ProfileView: React.FC<{
  user: User;
  kyc: KycInfo | null;
  bank: BankAccount | null;
  avatarUrl?: string | null;
  onAvatarChange?: (url: string | null) => void;
  onBack: () => void;
  onNavigate: (tab: TabName) => void;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  onNotify: (msg: string, bad?: boolean) => void;
}> = ({
  user,
  kyc,
  bank,
  avatarUrl,
  onAvatarChange,
  onBack,
  onNavigate,
  onRefresh,
  onLogout,
  onNotify,
}) => {
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(
    user.displayName || user.username || '',
  );
  const [email, setEmail] = useState(user.email || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneDemoCode, setPhoneDemoCode] = useState<string | null>(null);
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [phoneResendSec, setPhoneResendSec] = useState(0);
  const [phoneOtpBusy, setPhoneOtpBusy] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAvatarBroken(false);
  }, [avatarUrl]);

  useEffect(() => {
    if (phoneResendSec <= 0) return;
    const id = setInterval(() => {
      setPhoneResendSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [phoneResendSec]);

  const handleAvatarSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      return onNotify('Choose a JPEG, PNG, or WebP photo', true);
    }
    if (file.size > MAX_AVATAR_SOURCE_BYTES) {
      return onNotify('Photo must be smaller than 8MB', true);
    }
    setAvatarBusy(true);
    try {
      const dataBase64 = await readAndResizeAvatar(file);
      const res = await apiCall<{ url: string }>('/storage/avatar', {
        method: 'POST',
        body: JSON.stringify({ dataBase64 }),
      });
      setAvatarBroken(false);
      onAvatarChange?.(res.url || null);
      onNotify('Profile photo updated');
    } catch (err: any) {
      onNotify(err.message || 'Could not update profile photo', true);
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    try {
      await apiCall('/storage/avatar', { method: 'DELETE' });
      onAvatarChange?.(null);
      setAvatarBroken(false);
      onNotify('Profile photo removed');
    } catch (err: any) {
      onNotify(err.message || 'Could not remove profile photo', true);
    } finally {
      setAvatarBusy(false);
    }
  };

  const safeName = (user.displayName || user.username || 'Member').trim();
  const initials =
    safeName
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'M';

  const normalizePhoneForSave = (raw: string) => {
    const clean = raw.replace(/[\s-]/g, '');
    if (!clean) return '';
    if (clean.startsWith('0') && clean.length === 11) {
      return `+234${clean.slice(1)}`;
    }
    return clean;
  };

  const normalizedPhone = normalizePhoneForSave(phone);
  const phoneChanged = normalizedPhone !== (user.phone || '');
  const needsPhoneVerification =
    Boolean(normalizedPhone) && phoneChanged && verifiedPhone !== normalizedPhone;

  const resetPhoneOtpState = () => {
    setPhoneOtpSent(false);
    setPhoneOtpCode('');
    setPhoneDemoCode(null);
    setVerifiedPhone(null);
    setPhoneResendSec(0);
  };

  const handleSendPhoneOtp = async () => {
    if (!normalizedPhone || !/^\+?[0-9]{10,15}$/.test(normalizedPhone)) {
      return onNotify('Enter a valid phone number (e.g. +2348012345678)', true);
    }
    setPhoneOtpBusy(true);
    try {
      const res = await apiCall<{ sent: boolean; demoCode?: string }>(
        '/auth/send-otp',
        {
          method: 'POST',
          body: JSON.stringify({ phone: normalizedPhone }),
        },
      );
      setPhoneOtpSent(true);
      setPhoneOtpCode('');
      setPhoneDemoCode(res.demoCode || null);
      setVerifiedPhone(null);
      setPhoneResendSec(60);
      onNotify(
        res.demoCode
          ? `Verification code sent (preview code: ${res.demoCode})`
          : 'Verification code sent to your phone number',
      );
    } catch (err: any) {
      onNotify(err.message, true);
    } finally {
      setPhoneOtpBusy(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    if (phoneOtpCode.trim().length !== 6) {
      return onNotify('Enter the 6-digit verification code', true);
    }
    setPhoneOtpBusy(true);
    try {
      await apiCall('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          phone: normalizedPhone,
          code: phoneOtpCode.trim(),
        }),
      });
      setVerifiedPhone(normalizedPhone);
      setPhoneOtpSent(false);
      setPhoneOtpCode('');
      setPhoneDemoCode(null);
      onNotify('Phone number verified');
    } catch (err: any) {
      onNotify(err.message, true);
    } finally {
      setPhoneOtpBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (normalizedPhone && !/^\+?[0-9]{10,15}$/.test(normalizedPhone)) {
      return onNotify('Enter a valid phone number (e.g. +2348012345678)', true);
    }
    if (needsPhoneVerification) {
      return onNotify('Verify your phone number with a 6-digit code first', true);
    }
    setSavingProfile(true);
    try {
      await apiCall('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(phoneChanged ? { phone: normalizedPhone } : {}),
        }),
      });
      await onRefresh();
      resetPhoneOtpState();
      setEditing(false);
      onNotify('Profile updated');
    } catch (err: any) {
      onNotify(err.message, true);
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-display text-xl font-extrabold tracking-tight">
            Profile
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            if (editing) {
              setDisplayName(user.displayName || user.username || '');
              setEmail(user.email || '');
              setPhone(user.phone || '');
              resetPhoneOtpState();
            }
            setEditing((v) => !v);
          }}
          className="min-h-[36px] rounded-full surface-card px-4 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--c-surface-2)]"
        >
          <Pencil className="w-3.5 h-3.5" />
          {editing ? 'Cancel' : 'Edit'}
        </button>
      </div>

      <div className="flex flex-col items-center text-center pt-1">
        <div className="relative">
          <div
            className={`w-20 h-20 rounded-full surface-muted flex items-center justify-center font-display text-2xl font-bold overflow-hidden ${
              editing && !(isSafeAvatarUrl(avatarUrl) && !avatarBroken)
                ? 'border-2 border-dashed border-[var(--c-border)]'
                : ''
            }`}
          >
            {isSafeAvatarUrl(avatarUrl) && !avatarBroken ? (
              <img
                src={avatarUrl}
                alt={safeName}
                className="w-full h-full object-cover"
                onError={() => setAvatarBroken(true)}
              />
            ) : editing ? (
              <Camera className="w-6 h-6 text-[var(--c-muted)]" />
            ) : (
              initials
            )}
          </div>
          {editing && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleAvatarSelected}
              />
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => fileInputRef.current?.click()}
                className="btn-primary absolute -bottom-1 -right-1 w-8 h-8 rounded-full flex items-center justify-center shadow-md disabled:opacity-60"
                aria-label={isSafeAvatarUrl(avatarUrl) ? 'Change profile photo' : 'Upload profile photo'}
              >
                {avatarBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
              </button>
            </>
          )}
        </div>
        <h2 className="font-display text-xl font-bold mt-3">
          {user.displayName || user.username || 'Member'}
        </h2>
        <p className="text-xs text-[var(--c-muted)] mt-0.5">@{user.username}</p>
        {editing && isSafeAvatarUrl(avatarUrl) && !avatarBroken && (
          <button
            type="button"
            disabled={avatarBusy}
            onClick={handleRemoveAvatar}
            className="mt-1.5 text-xs font-medium text-[var(--c-muted)] hover:text-rose-400 disabled:opacity-50"
          >
            Remove photo
          </button>
        )}
      </div>

      <section className="space-y-2">
        <h3 className="font-display text-base font-bold">
          Personal information
        </h3>
        {editing ? (
          <form
            onSubmit={handleSaveProfile}
            className="surface-card rounded-2xl p-4 space-y-3"
          >
            <div>
              <label className="block text-xs text-[var(--c-muted)] mb-1">
                Full name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl surface-muted px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--c-muted)] mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full min-h-[44px] rounded-xl surface-muted px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--c-muted)] mb-1">
                Phone number
              </label>
              <div className="flex gap-2">
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    resetPhoneOtpState();
                  }}
                  placeholder="+2348144635834"
                  className="flex-1 min-h-[44px] rounded-xl surface-muted px-3.5 text-sm num outline-none"
                />
                {phoneChanged && normalizedPhone && (
                  verifiedPhone === normalizedPhone ? (
                    <span className="min-h-[44px] px-3 rounded-xl surface-muted text-emerald-400 text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={phoneOtpBusy || (phoneOtpSent && phoneResendSec > 0)}
                      onClick={handleSendPhoneOtp}
                      className="btn-primary min-h-[44px] rounded-xl px-3.5 text-xs font-semibold shrink-0 disabled:opacity-50"
                    >
                      {phoneOtpBusy
                        ? 'Sending...'
                        : phoneOtpSent && phoneResendSec > 0
                          ? `0:${String(phoneResendSec).padStart(2, '0')}`
                          : phoneOtpSent
                            ? 'Resend'
                            : 'Send code'}
                    </button>
                  )
                )}
              </div>
            </div>

            {phoneChanged && normalizedPhone && phoneOtpSent && verifiedPhone !== normalizedPhone && (
              <div className="space-y-2 rounded-xl surface-muted p-3">
                <label className="block text-xs text-[var(--c-muted)]">
                  6-digit phone verification code
                </label>
                {phoneDemoCode && (
                  <p className="text-xs font-semibold text-[var(--c-lilac)] num">
                    Preview code: {phoneDemoCode}
                  </p>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={phoneOtpCode}
                    onChange={(e) =>
                      setPhoneOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="Enter 6-digit code"
                    className="flex-1 min-h-[42px] rounded-xl surface-card px-3 text-sm num tracking-[0.2em] outline-none"
                  />
                  <button
                    type="button"
                    disabled={phoneOtpBusy || phoneOtpCode.length !== 6}
                    onClick={handleVerifyPhoneOtp}
                    className="btn-primary min-h-[42px] rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
                  >
                    {phoneOtpBusy ? 'Verifying...' : 'Verify'}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={savingProfile || needsPhoneVerification}
              className="btn-primary min-h-[44px] rounded-xl px-5 text-sm font-semibold disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Save changes'}
            </button>
          </form>
        ) : (
          <div className="surface-card rounded-2xl px-4 divide-y divide-[var(--c-border)] text-sm">
            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="text-[var(--c-muted)]">Full name</span>
              <span className="font-medium text-right">
                {user.displayName || user.username || 'Member'}
              </span>
            </div>
            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="text-[var(--c-muted)]">Username</span>
              <span className="font-medium text-right">{user.username}</span>
            </div>
            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="text-[var(--c-muted)]">Email</span>
              {user.email ? (
                <span className="font-medium text-right">{user.email}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="font-semibold text-[var(--c-lilac)] hover:underline"
                >
                  Add email
                </button>
              )}
            </div>
            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="text-[var(--c-muted)]">Phone</span>
              {user.phone ? (
                <span className="num font-medium text-right">{user.phone}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="font-semibold text-[var(--c-lilac)] hover:underline"
                >
                  Add phone number
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="font-display text-base font-bold">Tier verification</h3>
        <div className="surface-card rounded-2xl px-4 divide-y divide-[var(--c-border)] text-sm">
          <button
            type="button"
            onClick={() => onNavigate('verification')}
            className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:opacity-80"
          >
            <span className="text-[var(--c-muted)]">Your tier</span>
            <span className="font-medium inline-flex items-center gap-1">
              Tier {kyc?.tier ?? 1}
              <ChevronRight className="w-4 h-4 text-[var(--c-muted)]" />
            </span>
          </button>
          {kyc?.nextTier && (
            <button
              type="button"
              onClick={() => onNavigate('upgrade')}
              className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:opacity-80"
            >
              <span className="text-[var(--c-muted)]">Upgrade tier</span>
              <span className="font-semibold text-[var(--c-lilac)] inline-flex items-center gap-1">
                Upgrade
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          )}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="font-display text-base font-bold">Account</h3>
        <div className="surface-card rounded-2xl px-4 divide-y divide-[var(--c-border)] text-sm">
          <button
            type="button"
            onClick={() => onNavigate('score')}
            className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:opacity-80"
          >
            <span className="text-[var(--c-muted)]">Ajo Score</span>
            <span className="inline-flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getAjoScoreRating(user.ajoScore).badgeClass}`}
              >
                {getAjoScoreRating(user.ajoScore).label}
              </span>
              <span className="num font-bold">{user.ajoScore}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('bank')}
            className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:opacity-80"
          >
            <span className="text-[var(--c-muted)]">Bank account</span>
            <span className="font-medium text-right inline-flex items-center gap-1">
              {bank && bank.accountNumber
                ? `${bank.bankName || 'Bank'} ····${bank.accountNumber.slice(-4)}`
                : 'Add bank'}
              <ChevronRight className="w-4 h-4 text-[var(--c-muted)]" />
            </span>
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigate(user.hasTransactionPin ? 'change-tx-pin' : 'set-tx-pin')
            }
            className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:opacity-80"
          >
            <span className="text-[var(--c-muted)]">Transaction PIN</span>
            <span className="font-medium text-right inline-flex items-center gap-1.5">
              <span
                className={
                  user.hasTransactionPin ? 'text-emerald-400' : 'text-amber-400'
                }
              >
                {user.hasTransactionPin ? '4 digits · Set' : 'Set 4-digit PIN'}
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--c-muted)]" />
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('biometrics')}
            className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:opacity-80"
          >
            <span className="text-[var(--c-muted)]">Biometric payments</span>
            <span className="font-medium text-right inline-flex items-center gap-1.5">
              <span className="text-xs text-[var(--c-muted)]">Fingerprint &amp; Face ID</span>
              <ChevronRight className="w-4 h-4 text-[var(--c-muted)]" />
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('change-pin')}
            className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:opacity-80"
          >
            <span className="text-[var(--c-muted)]">Change login PIN</span>
            <span className="font-medium text-right inline-flex items-center gap-1.5">
              <span className="text-xs text-[var(--c-muted)]">6 digits</span>
              <ChevronRight className="w-4 h-4 text-[var(--c-muted)]" />
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:opacity-80"
          >
            <span className="text-[var(--c-muted)]">Settings</span>
            <ChevronRight className="w-4 h-4 text-[var(--c-muted)]" />
          </button>
        </div>
      </section>

      <button
        type="button"
        onClick={onLogout}
        className="w-full min-h-[48px] rounded-2xl surface-card text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[var(--c-surface-2)]"
      >
        <LogOut className="w-4 h-4" />
        Log out
      </button>
    </div>
  );
};

type StoredDoc = {
  key: string;
  name: string;
  size: number;
  lastModified: string | null;
};

export const VerificationView: React.FC<{
  kyc: KycInfo | null;
  onBack: () => void;
  onUpgrade: () => void;
}> = ({ kyc, onBack, onUpgrade }) => {
  const tier = kyc?.tier ?? 1;
  const [docs, setDocs] = useState<StoredDoc[]>([]);
  const [uploading, setUploading] = useState(false);
  const [docStatus, setDocStatus] = useState<string | null>(null);

  const loadDocs = async () => {
    try {
      const res = await apiCall<{ items: StoredDoc[] }>('/storage/uploads');
      setDocs(res.items || []);
    } catch {
      // Optional storage feature
    }
  };

  useEffect(() => {
    void loadDocs();
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setDocStatus('File must be under 4MB.');
      return;
    }
    setUploading(true);
    setDocStatus(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      await apiCall('/storage/uploads', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type || 'application/octet-stream',
          dataBase64: base64,
        }),
      });
      setDocStatus('Document uploaded securely.');
      await loadDocs();
    } catch (err: any) {
      setDocStatus(err?.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const openDoc = async (key: string) => {
    try {
      const res = await apiCall<{ url: string }>(
        `/storage/presign?key=${encodeURIComponent(key)}`,
      );
      if (res.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      setDocStatus(err?.message || 'Unable to open document.');
    }
  };

  const removeDoc = async (key: string) => {
    try {
      await apiCall(`/storage/uploads?key=${encodeURIComponent(key)}`, {
        method: 'DELETE',
      });
      await loadDocs();
    } catch (err: any) {
      setDocStatus(err?.message || 'Delete failed.');
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display text-lg font-bold">Verification</h1>
      </div>

      <div className="wallet-hero rounded-2xl p-5 space-y-1">
        <p className="text-xs text-emerald-100/80">Your tier</p>
        <div className="font-display text-3xl font-extrabold">Tier {tier}</div>
        <p className="text-xs text-emerald-100/85">
          {kyc?.verification?.bvnVerified && kyc?.verification?.ninVerified
            ? 'BVN + NIN verified'
            : kyc?.verification?.bvnVerified
              ? 'BVN verified'
              : kyc?.verification?.ninVerified
                ? 'NIN verified'
                : 'Email verified'}
        </p>
      </div>

      {kyc && (
        <div className="surface-card rounded-2xl px-4 divide-y divide-[var(--c-border)] text-sm">
          <div className="py-3.5 flex items-center justify-between">
            <span className="text-[var(--c-muted)]">Per transfer</span>
            <span className="num font-semibold">
              Up to {naira(kyc.limits.single)}
            </span>
          </div>
          <div className="py-3.5 flex items-center justify-between">
            <span className="text-[var(--c-muted)]">Daily limit</span>
            <span className="num font-semibold">
              {naira(kyc.limits.daily)}
            </span>
          </div>
          <div className="py-3.5 flex items-center justify-between">
            <span className="text-[var(--c-muted)]">Higher limits</span>
            <span className="font-medium">
              {kyc.nextTier ? `Tier ${kyc.nextTier} and above` : 'Maximum tier'}
            </span>
          </div>
        </div>
      )}

      {kyc?.verification && (
        <div className="surface-card rounded-2xl px-4 divide-y divide-[var(--c-border)] text-sm">
          <div className="py-3.5 flex items-center justify-between">
            <span className="text-[var(--c-muted)]">BVN</span>
            <span
              className={`num font-medium ${
                kyc.verification.bvnVerified
                  ? 'text-emerald-400'
                  : 'text-[var(--c-muted)]'
              }`}
            >
              {kyc.verification.bvnVerified
                ? `Verified ····${kyc.verification.bvnLast4 || ''}`
                : 'Not verified'}
            </span>
          </div>
          <div className="py-3.5 flex items-center justify-between">
            <span className="text-[var(--c-muted)]">NIN</span>
            <span
              className={`num font-medium ${
                kyc.verification.ninVerified
                  ? 'text-emerald-400'
                  : 'text-[var(--c-muted)]'
              }`}
            >
              {kyc.verification.ninVerified
                ? `Verified ····${kyc.verification.ninLast4 || ''}`
                : 'Not verified'}
            </span>
          </div>
          <div className="py-3.5 flex items-center justify-between">
            <span className="text-[var(--c-muted)]">Phone</span>
            <span
              className={`font-medium ${
                kyc.verification.phoneVerified
                  ? 'text-emerald-400'
                  : 'text-[var(--c-muted)]'
              }`}
            >
              {kyc.verification.phoneVerified ? 'Verified' : 'Not added'}
            </span>
          </div>
        </div>
      )}

      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold">Supporting documents</div>
          </div>
          <label className="min-h-[36px] rounded-full surface-muted px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--c-accent)] hover:text-white transition-colors shrink-0">
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Uploading...' : 'Upload'}
            <input
              type="file"
              className="hidden"
              accept="image/*,.pdf,.txt"
              disabled={uploading}
              onChange={handleFileChange}
            />
          </label>
        </div>

        {docStatus && (
          <div className="text-xs text-[var(--c-muted)]">{docStatus}</div>
        )}

        {docs.length > 0 && (
          <div className="divide-y divide-[var(--c-border)] border-t border-[var(--c-border)] pt-2">
            {docs.map((d) => (
              <div
                key={d.key}
                className="py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-[var(--c-lilac)] shrink-0" />
                  <span className="truncate font-medium">{d.name}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openDoc(d.key)}
                    className="p-1.5 rounded-lg surface-muted hover:opacity-80"
                    title="View"
                    aria-label="View document"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeDoc(d.key)}
                    className="p-1.5 rounded-lg surface-muted hover:opacity-80"
                    title="Delete"
                    aria-label="Delete document"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {kyc?.nextTier && (
        <button
          type="button"
          onClick={onUpgrade}
          className="btn-primary w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
        >
          <ShieldCheck className="w-4 h-4" />
          Upgrade tier
        </button>
      )}
    </div>
  );
};

export const UpgradeTierView: React.FC<{
  kyc: KycInfo | null;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, bad?: boolean) => void;
}> = ({ kyc, onBack, onRefresh, onNotify }) => {
  const nextTier = kyc?.nextTier ?? 2;
  const bvnAlreadyVerified = Boolean(kyc?.verification?.bvnVerified);
  const ninAlreadyVerified = Boolean(kyc?.verification?.ninVerified);
  const [idType, setIdType] = useState<'BVN' | 'NIN'>(
    bvnAlreadyVerified && !ninAlreadyVerified ? 'NIN' : 'BVN',
  );
  const [idNum, setIdNum] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedAlreadyVerified =
    (idType === 'BVN' && bvnAlreadyVerified) ||
    (idType === 'NIN' && ninAlreadyVerified);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNum = idNum.trim();
    if (!selectedAlreadyVerified && !/^\d{11}$/.test(cleanNum)) {
      return onNotify(`Enter your 11-digit ${idType}`, true);
    }
    setBusy(true);
    try {
      await apiCall('/kyc/upgrade', {
        method: 'POST',
        body: JSON.stringify({
          tier: nextTier,
          ...(!selectedAlreadyVerified
            ? idType === 'BVN'
              ? { bvn: cleanNum }
              : { nin: cleanNum }
            : {}),
        }),
      });
      await onRefresh();
      onNotify(
        selectedAlreadyVerified
          ? `Upgraded to Tier ${nextTier}`
          : `${idType} verified · Upgraded to Tier ${nextTier}`,
      );
      onBack();
    } catch (err: any) {
      onNotify(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-lg mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display text-lg font-bold">
            Upgrade to Tier {nextTier}
          </h1>
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs text-[var(--c-muted)]">Verify with</div>
        <div className="flex gap-2">
          {(['BVN', 'NIN'] as const).map((t) => {
            const done =
              (t === 'BVN' && bvnAlreadyVerified) ||
              (t === 'NIN' && ninAlreadyVerified);
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setIdType(t);
                  setIdNum('');
                }}
                className={`min-h-[38px] rounded-full px-5 text-xs font-semibold border inline-flex items-center gap-1.5 ${
                  idType === t
                    ? 'border-[var(--c-lilac)] surface-card text-[var(--c-text)]'
                    : 'border-[var(--c-border)] surface-card text-[var(--c-muted)]'
                }`}
              >
                {t}
                {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          {idType === 'BVN'
            ? 'Bank Verification Number (BVN)'
            : 'National Identification Number (NIN)'}
        </label>
        {selectedAlreadyVerified ? (
          <div className="min-h-[48px] rounded-xl surface-card px-3.5 flex items-center justify-between text-sm">
            <span className="num font-medium">
              •••••••
              {idType === 'BVN'
                ? kyc?.verification?.bvnLast4 || ''
                : kyc?.verification?.ninLast4 || ''}
            </span>
            <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Verified
            </span>
          </div>
        ) : (
          <>
            <input
              type="text"
              inputMode="numeric"
              maxLength={11}
              required
              value={idNum}
              onChange={(e) => setIdNum(e.target.value.replace(/\D/g, '').slice(0, 11))}
              placeholder={`11-digit ${idType}`}
              className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num tracking-[0.12em] outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
            />
          </>
        )}
      </div>

      <button
        type="submit"
        disabled={busy || (!selectedAlreadyVerified && idNum.length !== 11)}
        className="btn-primary w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <Check className="w-4 h-4" />
        {busy
          ? `Verifying ${idType}...`
          : selectedAlreadyVerified
            ? `Upgrade to Tier ${nextTier}`
            : `Verify ${idType} & Upgrade`}
      </button>
    </form>
  );
};

export const ChangePinView: React.FC<{
  onBack: () => void;
  onNotify: (msg: string, bad?: boolean) => void;
}> = ({ onBack, onNotify }) => {
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(currentPin) || !/^\d{6}$/.test(newPin)) {
      return onNotify('Login PIN must be 6 digits', true);
    }
    if (newPin !== confirmPin) {
      return onNotify('New login PINs do not match', true);
    }
    setBusy(true);
    try {
      await apiCall('/auth/change-pin', {
        method: 'POST',
        body: JSON.stringify({ currentPin, newPin }),
      });
      onNotify('6-digit login PIN changed');
      onBack();
    } catch (err: any) {
      onNotify(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-lg mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display text-lg font-bold">Change login PIN</h1>
        </div>
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          Current login PIN
        </label>
        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          required
          value={currentPin}
          onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
          placeholder="6 digits"
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num tracking-[0.2em]"
        />
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          New login PIN
        </label>
        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          required
          value={newPin}
          onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
          placeholder="6 digits"
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num tracking-[0.2em]"
        />
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          Confirm new login PIN
        </label>
        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          required
          value={confirmPin}
          onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
          placeholder="6 digits"
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num tracking-[0.2em]"
        />
      </div>

      <button
        type="submit"
        disabled={busy}
        className="btn-primary w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
      >
        <Check className="w-4 h-4" />
        {busy ? 'Saving...' : 'Save login PIN'}
      </button>
    </form>
  );
};

export const ChangeTransactionPinView: React.FC<{
  onBack: () => void;
  onUpdated: (user: User) => Promise<void> | void;
  onNotify: (msg: string, bad?: boolean) => void;
}> = ({ onBack, onUpdated, onNotify }) => {
  const [mode, setMode] = useState<'change' | 'reset'>('change');
  const [currentPin, setCurrentPin] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin)) {
      return onNotify('Transaction PIN must be exactly 4 digits', true);
    }
    if (newPin !== confirmPin) {
      return onNotify('New transaction PINs do not match', true);
    }

    setBusy(true);
    try {
      if (mode === 'change') {
        if (!/^\d{4}$/.test(currentPin)) {
          return onNotify('Enter your current 4-digit transaction PIN', true);
        }
        const res = await apiCall<{ ok: boolean; user: User }>(
          '/auth/change-transaction-pin',
          {
            method: 'POST',
            body: JSON.stringify({ currentPin, newPin }),
          },
        );
        await onUpdated(res.user);
        onNotify('4-digit transaction PIN updated');
        onBack();
      } else {
        if (!/^\d{6}$/.test(loginPin)) {
          return onNotify('Enter your 6-digit login PIN', true);
        }
        const res = await apiCall<{ ok: boolean; user: User }>(
          '/auth/reset-transaction-pin',
          {
            method: 'POST',
            body: JSON.stringify({ loginPin, newPin }),
          },
        );
        await onUpdated(res.user);
        onNotify('4-digit transaction PIN reset');
        onBack();
      }
    } catch (err: any) {
      onNotify(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-lg mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display text-lg font-bold">Transaction PIN</h1>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 surface-card rounded-2xl p-1.5">
        <button
          type="button"
          onClick={() => setMode('change')}
          className={`min-h-[38px] rounded-xl text-xs font-semibold transition-colors ${
            mode === 'change'
              ? 'bg-[var(--c-accent)] text-white'
              : 'text-[var(--c-muted)] hover:text-[var(--c-text)]'
          }`}
        >
          Change with Tx PIN
        </button>
        <button
          type="button"
          onClick={() => setMode('reset')}
          className={`min-h-[38px] rounded-xl text-xs font-semibold transition-colors ${
            mode === 'reset'
              ? 'bg-[var(--c-accent)] text-white'
              : 'text-[var(--c-muted)] hover:text-[var(--c-text)]'
          }`}
        >
          Reset with login PIN
        </button>
      </div>

      {mode === 'change' ? (
        <div>
          <label className="block text-xs text-[var(--c-muted)] mb-1.5">
            Current 4-digit transaction PIN
          </label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            required
            value={currentPin}
            onChange={(e) =>
              setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))
            }
            placeholder="4 digits"
            className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num tracking-[0.28em]"
          />
        </div>
      ) : (
        <div>
          <label className="block text-xs text-[var(--c-muted)] mb-1.5">
            Your 6-digit login PIN
          </label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            required
            value={loginPin}
            onChange={(e) =>
              setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 6))
            }
            placeholder="6 digits"
            className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num tracking-[0.2em]"
          />
        </div>
      )}

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          New 4-digit transaction PIN
        </label>
        <input
          type="password"
          inputMode="numeric"
          maxLength={4}
          required
          value={newPin}
          onChange={(e) =>
            setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
          }
          placeholder="4 digits"
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num tracking-[0.28em]"
        />
      </div>

      <div>
        <label className="block text-xs text-[var(--c-muted)] mb-1.5">
          Confirm new 4-digit transaction PIN
        </label>
        <input
          type="password"
          inputMode="numeric"
          maxLength={4}
          required
          value={confirmPin}
          onChange={(e) =>
            setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))
          }
          placeholder="4 digits"
          className="w-full min-h-[48px] rounded-xl surface-card px-3.5 text-sm num tracking-[0.28em]"
        />
      </div>

      <button
        type="submit"
        disabled={busy}
        className="btn-primary w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
      >
        <Check className="w-4 h-4" />
        {busy ? 'Saving...' : 'Save 4-digit transaction PIN'}
      </button>
    </form>
  );
};

export const SettingsView: React.FC<{
  userId?: string;
  dark: boolean;
  onSetTheme: (dark: boolean) => void;
  onBack: () => void;
  onOpenLegal: (kind: 'terms' | 'privacy') => void;
  onOpenSupport: () => void;
  onOpenAgents: () => void;
  onOpenBiometrics?: () => void;
  onNotify?: (msg: string, bad?: boolean) => void;
}> = ({
  userId,
  dark,
  onSetTheme,
  onBack,
  onOpenLegal,
  onOpenSupport,
  onOpenAgents,
  onOpenBiometrics,
  onNotify,
}) => {
  const { currency, isAuto, openPicker } = useCurrency();
  const [agentAccess, setAgentAccess] = useState<BeeAgentAccess | null>(null);
  const [adminEmails, setAdminEmails] = useState<string[]>([]);
  const [creators, setCreators] = useState<AuthorizedAgentCreator[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [grantIdentifier, setGrantIdentifier] = useState('');
  const [grantNote, setGrantNote] = useState('');

  const loadAgentSettings = async () => {
    setAgentsLoading(true);
    try {
      const access = await apiCall<BeeAgentAccess>('/agents/access');
      setAgentAccess(access);
      if (access.isAgentAdmin) {
        const res = await apiCall<AuthorizedAgentCreatorsResponse>(
          '/agents/authorized-creators',
        );
        setAdminEmails(res.adminEmails || []);
        setCreators(res.creators || []);
      } else {
        setAdminEmails([]);
        setCreators([]);
      }
    } catch {
      setAgentAccess(null);
      setAdminEmails([]);
      setCreators([]);
    } finally {
      setAgentsLoading(false);
    }
  };

  useEffect(() => {
    void loadAgentSettings();
  }, [userId]);

  const handleGrantCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = grantIdentifier.trim();
    if (!cleaned) return;
    setAuthBusy(true);
    try {
      const res = await apiCall<
        AuthorizedAgentCreator & { alreadyAuthorized?: boolean }
      >('/agents/authorized-creators', {
        method: 'POST',
        body: JSON.stringify({
          identifier: cleaned,
          note: grantNote.trim() || undefined,
        }),
      });
      setGrantIdentifier('');
      setGrantNote('');
      onNotify?.(
        res.alreadyAuthorized
          ? `@${res.username} is already authorized`
          : `Authorized @${res.username} to create agents`,
      );
      await loadAgentSettings();
    } catch (err: any) {
      onNotify?.(err.message || 'Could not authorize member', true);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRevokeCreator = async (creator: AuthorizedAgentCreator) => {
    setAuthBusy(true);
    try {
      await apiCall(`/agents/authorized-creators/${creator.userId}`, {
        method: 'DELETE',
      });
      onNotify?.(`Removed agent access for @${creator.username}`);
      await loadAgentSettings();
    } catch (err: any) {
      onNotify?.(err.message || 'Could not revoke access', true);
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-6 pb-20 lg:pb-16">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display text-lg font-bold">Settings</h1>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-base font-bold">Currency</h2>
        <button
          type="button"
          onClick={openPicker}
          className="w-full surface-card rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--c-surface-2)] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-2xl leading-none" aria-hidden="true">
              {currency.flag}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold flex items-center gap-2">
                <span>
                  {currency.code} ({currency.symbol})
                </span>
                {isAuto && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--c-accent)]/15 text-[var(--c-accent)] text-[10px] font-bold">
                    Auto
                  </span>
                )}
              </div>
              <div className="text-xs text-[var(--c-muted)] truncate">
                {currency.name}
              </div>
            </div>
          </div>
          <span className="text-xs font-semibold text-[var(--c-lilac)] shrink-0">
            Change
          </span>
        </button>
      </section>

      {onOpenBiometrics && (
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold">Security</h2>
          <button
            type="button"
            onClick={onOpenBiometrics}
            data-testid="settings-biometrics-btn"
            className="w-full surface-card rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--c-surface-2)] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#3EB37A]/15 flex items-center justify-center shrink-0">
                <Fingerprint className="w-4 h-4 text-[#3EB37A]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold">Biometric payments</div>
                <div className="text-xs text-[var(--c-muted)] truncate">
                  Fingerprint &amp; Face ID verification
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--c-muted)] shrink-0" />
          </button>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-display text-base font-bold">Agents</h2>
        <div className="surface-card rounded-2xl overflow-hidden divide-y divide-[var(--c-border)]">
          <button
            type="button"
            onClick={onOpenAgents}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--c-surface-2)] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full surface-muted flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-[var(--c-accent)]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold">Ajo Agents</div>
                <div className="text-xs text-[var(--c-muted)] truncate">
                  {agentAccess?.canCreateAgents
                    ? 'Open & manage your account agents'
                    : 'View ecosystem agents'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--c-muted)] shrink-0" />
          </button>

          {agentsLoading ? (
            <div className="px-4 py-3 text-xs text-[var(--c-muted)]">
              Loading agent access...
            </div>
          ) : agentAccess?.isAgentAdmin ? (
            <div className="p-4 space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wide text-[var(--c-muted)]">
                  Authorized to create agents ({adminEmails.length + creators.length})
                </div>
                <p className="text-xs text-[var(--c-muted)]">
                  Only people on this list can create agents to manage their Ajo account.
                </p>
              </div>

              <div className="rounded-xl surface-muted divide-y divide-[var(--c-border)]">
                {adminEmails.map((email) => (
                  <div
                    key={email}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{email}</div>
                      <div className="text-[11px] text-[var(--c-muted)]">
                        Owner · always authorized
                      </div>
                    </div>
                    <span className="text-[10px] font-bold uppercase text-emerald-400 shrink-0">
                      Owner
                    </span>
                  </div>
                ))}
                {creators.map((c) => (
                  <div
                    key={c.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        {c.displayName}{' '}
                        <span className="font-normal text-[var(--c-muted)]">
                          @{c.username}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--c-muted)] truncate">
                        {c.email || `Added ${shortDate(c.createdAt)}`}
                        {c.note ? ` · ${c.note}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => handleRevokeCreator(c)}
                      className="min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold text-rose-400 hover:bg-rose-500/15 inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                    >
                      <UserMinus className="w-3 h-3" />
                      Revoke
                    </button>
                  </div>
                ))}
              </div>

              {creators.length === 0 && (
                <SpiderEmptyState
                  compact
                  title="No extra members authorized yet"
                  body="Add a username or email below to authorize them."
                />
              )}

              <form onSubmit={handleGrantCreator} className="space-y-2.5 pt-1">
                <div className="grid sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={grantIdentifier}
                    onChange={(e) => setGrantIdentifier(e.target.value)}
                    placeholder="@username or email"
                    className="w-full min-h-[40px] rounded-xl surface-muted px-3 text-xs outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
                  />
                  <input
                    type="text"
                    maxLength={120}
                    value={grantNote}
                    onChange={(e) => setGrantNote(e.target.value)}
                    placeholder="Note (optional)"
                    className="w-full min-h-[40px] rounded-xl surface-muted px-3 text-xs outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy || !grantIdentifier.trim()}
                  className="btn-primary min-h-[38px] rounded-xl px-4 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {authBusy ? 'Authorizing...' : 'Authorize member'}
                </button>
              </form>
            </div>
          ) : (
            <div className="px-4 py-3 flex items-center gap-2.5 text-xs">
              {agentAccess?.canCreateAgents ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-[var(--c-text)] font-medium">
                    Authorized to create agents for your Ajo account.
                  </span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-[var(--c-muted)] shrink-0" />
                  <span className="text-[var(--c-muted)]">
                    Invite-only. Ask the AJO owner to authorize your account before creating agents.
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-base font-bold">Appearance</h2>
        <div className="surface-card rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onSetTheme(true)}
              className={`rounded-2xl p-2.5 border-2 transition-colors text-center ${
                dark
                  ? 'border-[var(--c-accent)]'
                  : 'border-[var(--c-border)] opacity-75 hover:opacity-100'
              }`}
            >
              <div className="rounded-xl bg-[#141c17] p-2.5 space-y-1.5 border border-white/10">
                <div className="h-5 rounded-md bg-[#14613b] shadow-[0_3px_8px_rgba(0,0,0,0.45)]" />
                <div className="h-2.5 rounded bg-[#1e2a24] shadow-[0_3px_8px_rgba(0,0,0,0.5)] w-4/5" />
                <div className="h-2.5 rounded bg-[#1e2a24] shadow-[0_3px_8px_rgba(0,0,0,0.5)] w-3/5" />
              </div>
              <div className="mt-2 text-xs font-semibold flex items-center justify-center gap-1">
                <span>Dark</span>
                {dark && <Check className="w-3.5 h-3.5 text-[var(--c-accent)]" />}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSetTheme(false)}
              className={`rounded-2xl p-2.5 border-2 transition-colors text-center ${
                !dark
                  ? 'border-[var(--c-accent)]'
                  : 'border-[var(--c-border)] opacity-75 hover:opacity-100'
              }`}
            >
              <div className="rounded-xl bg-gradient-to-b from-[#edf3df] to-[#e4e9e4] p-2.5 space-y-1.5 border border-black/10">
                <div className="h-5 rounded-md bg-[#135736] shadow-sm" />
                <div className="h-2.5 rounded bg-[#fbfdf9] shadow-[0_2px_6px_rgba(24,48,22,0.12)] w-4/5" />
                <div className="h-2.5 rounded bg-[#fbfdf9] shadow-[0_2px_6px_rgba(24,48,22,0.12)] w-3/5" />
              </div>
              <div className="mt-2 text-xs font-semibold flex items-center justify-center gap-1">
                <span>Light</span>
                {!dark && <Check className="w-3.5 h-3.5 text-[var(--c-accent)]" />}
              </div>
            </button>
          </div>
        </div>
      </section>

      <PWAInstallButton variant="card" />

      <div className="pt-4 text-center space-y-2">
        <div className="text-xs text-[var(--c-muted)] num">
          AJO ComFi · V1.0.0-beta.1 · beta
        </div>
        <div className="flex items-center justify-center gap-4 text-xs text-[var(--c-muted)]">
          <button
            type="button"
            onClick={() => onOpenLegal('terms')}
            className="hover:text-[var(--c-text)] underline"
          >
            Terms of Service
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="hover:text-[var(--c-text)] underline"
          >
            Privacy Policy
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={onOpenSupport}
        aria-label="Open Support"
        className="btn-primary fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 h-12 px-4 rounded-full shadow-lg flex items-center gap-2 text-sm font-semibold hover:opacity-95 active:scale-95 transition-transform"
      >
        <Headset className="w-5 h-5" />
        <span>Support</span>
      </button>
    </div>
  );
};
