import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Check,
  CircleDollarSign,
  Coins,
  Download,
  Home,
  Moon,
  Plus,
  Send,
  ShieldCheck,
  Sun,
  Target,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import {
  apiCall,
  getAuthToken,
  logoutSession,
  naira,
  restoreRememberedSession,
  setAuthToken,
  shortDate,
} from './api';
import {
  BankAccount,
  CeloStatus,
  CommunitySummary,
  IncomingCallAlert,
  KycInfo,
  NotificationItem,
  PendingCallLaunch,
  PinFlow,
  ReceiptData,
  ReviewData,
  ScoreEventItem,
  TabName,
  Transaction,
  User,
  WalletBalance,
} from './types';
import { IncomingCallBanner } from './components/IncomingCallBanner';
import {
  initCallAudioUnlock,
  startIncomingRingtone,
  stopCallTones,
} from './utils/callRingtone';
import { AuthView } from './components/AuthView';
import { LegalModal } from './components/LegalModal';
import { markOnboardingSeen } from './utils/onboardingState';
import {
  BankAccountPage,
  FundPage,
  TransactionsPage,
  TransferPage,
  WalletSection,
  WithdrawPage,
} from './components/WalletSection';
import {
  CeloPage,
  UsdcConvertPage,
  UsdcReceivePage,
  formatCrypto,
} from './components/CeloPage';
import {
  CircleDetailView,
  CirclesListView,
  CreateCircleView,
} from './components/CirclesSection';
import {
  LendingSection,
  OfferLendPage,
  RequestLoanPage,
} from './components/LendingSection';
import {
  AjoScoreView,
  ChangePinView,
  ChangeTransactionPinView,
  ProfileView,
  SettingsView,
  UpgradeTierView,
  VerificationView,
} from './components/ProfileAndSettings';
import {
  NotificationsScreen,
  PinScreen,
  ReceiptScreen,
  ReviewScreen,
} from './components/FlowScreens';
import { SetTransactionPinScreen } from './components/SetTransactionPinScreen';
import { BiometricSecurityView } from './components/BiometricSecurityView';
import {
  AjoLogo,
  AllocationDonut,
  CircleSparkline,
  SegmentedRing,
  SuperscriptAmount,
} from './components/AjoLogo';
import { OfflineIndicator, PWAInstallButton } from './components/PWABanners';
import { CustomerCareSection } from './components/CustomerCareSection';
import { CurrencyPickerModal } from './components/CurrencyPickerModal';
import { SpiderEmptyState } from './components/SpiderEmptyState';
import { AgentsSection } from './components/AgentsSection';
import { useCurrency } from './currency/CurrencyContext';
import { summarizeCircleSavings } from './utils/visualMetrics';
import {
  txFullLabel,
  txReceiptDetails,
  txShortLabel,
} from './utils/txDisplay';

function greetingForHour(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export const App: React.FC = () => {
  const { formatParts } = useCurrency();
  const [dark, setDark] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<TabName>('home');
  const [history, setHistory] = useState<TabName[]>([]);
  const [toast, setToast] = useState<{
    text: string;
    title?: string;
    bad?: boolean;
    kind?: 'info' | 'alert';
  } | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const [legal, setLegal] = useState<'terms' | 'privacy' | null>(null);

  const [wallet, setWallet] = useState<WalletBalance>({
    available: 0,
    pending: 0,
    escrow: 0,
    balance: 0,
    usdcBalance: 0,
    currency: 'NGN',
  });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [myCircles, setMyCircles] = useState<CommunitySummary[]>([]);
  const [publicCircles, setPublicCircles] = useState<CommunitySummary[]>([]);
  const [circleQ, setCircleQ] = useState('');
  const [activeCircleId, setActiveCircleId] = useState<string | null>(null);
  const [bank, setBank] = useState<BankAccount | null>(null);
  const [kyc, setKyc] = useState<KycInfo | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [scoreEvents, setScoreEvents] = useState<ScoreEventItem[]>([]);
  const [celoStatus, setCeloStatus] = useState<CeloStatus | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);

  const [reviewFor, setReviewFor] = useState<ReviewData | null>(null);
  const [pinFor, setPinFor] = useState<PinFlow | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [supportRef, setSupportRef] = useState<string | null>(null);
  const [showSetTxPin, setShowSetTxPin] = useState(false);
  const [pendingReviewAfterTxPin, setPendingReviewAfterTxPin] =
    useState<ReviewData | null>(null);
  const [pendingPaystackRef, setPendingPaystackRef] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('paystack_ref') || params.get('reference');
  });

  const [incomingCall, setIncomingCall] = useState<IncomingCallAlert | null>(null);
  const [pendingCallLaunch, setPendingCallLaunch] =
    useState<PendingCallLaunch | null>(null);
  const [activeCallCommunityId, setActiveCallCommunityId] = useState<string | null>(
    null,
  );
  const userWsRef = useRef<WebSocket | null>(null);
  const activeCallCommunityIdRef = useRef<string | null>(null);
  const ringTimeoutRef = useRef<number | undefined>(undefined);
  const dismissedRingsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    initCallAudioUnlock();
  }, []);

  useEffect(() => {
    activeCallCommunityIdRef.current = activeCallCommunityId;
  }, [activeCallCommunityId]);

  const triggerIncomingRing = useCallback((call: IncomingCallAlert) => {
    if (!call?.communityId) return;
    if (activeCallCommunityIdRef.current === call.communityId) return;
    const key = `${call.communityId}:${call.startedAt || ''}`;
    if (dismissedRingsRef.current.has(key)) return;

    setIncomingCall((curr) => {
      if (
        curr &&
        curr.communityId === call.communityId &&
        curr.startedAt === call.startedAt
      ) {
        return curr;
      }
      startIncomingRingtone();
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = window.setTimeout(() => {
        stopCallTones();
        setIncomingCall((latest) =>
          latest?.communityId === call.communityId ? null : latest,
        );
      }, 45_000);
      return call;
    });
  }, []);

  useEffect(() => {
    if (!user?.id) {
      stopCallTones();
      window.clearTimeout(ringTimeoutRef.current);
      dismissedRingsRef.current.clear();
      setIncomingCall(null);
      setPendingCallLaunch(null);
      setActiveCallCommunityId(null);
      return;
    }

    const token = getAuthToken();
    if (!token) return;

    let cancelled = false;
    let heartbeat: number | undefined;
    let reconnectTimer: number | undefined;
    let pollTimer: number | undefined;

    const checkRingingFallback = async () => {
      if (cancelled) return;
      try {
        const res = await apiCall<{ calls: IncomingCallAlert[] }>(
          '/communities/calls/ringing',
        );
        if (cancelled) return;
        const next = res?.calls?.[0];
        if (next) {
          triggerIncomingRing(next);
        }
      } catch {
        // Ignore transient network errors during background poll
      }
    };

    const connectUserInbox = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/video`);
      userWsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        ws.send(JSON.stringify({ type: 'auth-user', token }));
        window.clearInterval(heartbeat);
        heartbeat = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25_000);
      };

      ws.onmessage = (event) => {
        if (cancelled) return;
        let msg: any;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (msg.type === 'incoming-call' && msg.call?.communityId) {
          const call = msg.call as IncomingCallAlert;
          const key = `${call.communityId}:${call.startedAt || ''}`;
          // Allow explicit re-ring from caller unless user declined on server (gateway filters declined users)
          dismissedRingsRef.current.delete(key);
          triggerIncomingRing(call);
        } else if (
          (msg.type === 'call-ended' || msg.type === 'call-dismissed') &&
          typeof msg.communityId === 'string'
        ) {
          setIncomingCall((curr) => {
            if (curr?.communityId === msg.communityId) {
              stopCallTones();
              window.clearTimeout(ringTimeoutRef.current);
              return null;
            }
            return curr;
          });
        }
      };

      ws.onclose = () => {
        window.clearInterval(heartbeat);
        if (userWsRef.current === ws) {
          userWsRef.current = null;
        }
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connectUserInbox, 3_000);
        }
      };
    };

    connectUserInbox();
    void checkRingingFallback();
    pollTimer = window.setInterval(() => {
      void checkRingingFallback();
    }, 8_000);

    return () => {
      cancelled = true;
      window.clearInterval(heartbeat);
      window.clearTimeout(reconnectTimer);
      window.clearInterval(pollTimer);
      window.clearTimeout(ringTimeoutRef.current);
      stopCallTones();
      if (userWsRef.current) {
        userWsRef.current.close();
        userWsRef.current = null;
      }
    };
  }, [user?.id, triggerIncomingRing]);

  const handleAcceptIncomingCall = (mode: 'video' | 'audio') => {
    if (!incomingCall) return;
    const call = incomingCall;
    dismissedRingsRef.current.add(`${call.communityId}:${call.startedAt || ''}`);
    stopCallTones();
    window.clearTimeout(ringTimeoutRef.current);
    setIncomingCall(null);
    setActiveCircleId(call.communityId);
    setPendingCallLaunch({
      communityId: call.communityId,
      mode,
      key: Date.now(),
    });
    navigate('circle');
  };

  const handleDeclineIncomingCall = () => {
    if (!incomingCall) return;
    const targetCommunityId = incomingCall.communityId;
    dismissedRingsRef.current.add(
      `${targetCommunityId}:${incomingCall.startedAt || ''}`,
    );
    stopCallTones();
    window.clearTimeout(ringTimeoutRef.current);
    setIncomingCall(null);
    const ws = userWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'decline-call',
          communityId: targetCommunityId,
        }),
      );
    }
  };

  const handleConsumeCallLaunch = useCallback(() => {
    setPendingCallLaunch(null);
  }, []);

  useEffect(() => {
    if (!pendingPaystackRef || !user) return;
    const ref = pendingPaystackRef;
    setPendingPaystackRef(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('paystack_ref');
    url.searchParams.delete('reference');
    url.searchParams.delete('trxref');
    window.history.replaceState({}, '', url.pathname + url.search);
    apiCall<{ amount: number }>(`/wallet/${user.id}/fund/verify`, {
      method: 'POST',
      body: JSON.stringify({ reference: ref }),
    })
      .then(async (res) => {
        await refreshData(user);
        notify(`Added ${naira(res.amount)} to wallet via Paystack`);
      })
      .catch((err: any) => {
        notify(err.message, true);
      });
  }, [pendingPaystackRef, user?.id]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    document.body.dataset.tab = tab;
  }, [tab]);

  const showBubble = useCallback(
    (next: {
      text: string;
      title?: string;
      bad?: boolean;
      kind?: 'info' | 'alert';
    }) => {
      window.clearTimeout(toastTimerRef.current);
      setToast(next);
      toastTimerRef.current = window.setTimeout(() => {
        setToast((curr) => (curr?.text === next.text && curr?.title === next.title ? null : curr));
      }, next.kind === 'alert' ? 6000 : 4200);
    },
    [],
  );

  const notify = useCallback(
    (text: string, bad = false) => {
      showBubble({ text, bad, kind: 'info' });
    },
    [showBubble],
  );

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      seenNotifIdsRef.current = null;
      return;
    }

    let cancelled = false;
    const pollNotifications = async () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      try {
        const res = await apiCall<{ unread: number; items: NotificationItem[] }>(
          '/notifications',
        );
        if (cancelled) return;
        const items = Array.isArray(res?.items) ? res.items : [];
        const prevSeen = seenNotifIdsRef.current;
        if (prevSeen) {
          const newestUnread = items.find((n) => !n.read && !prevSeen.has(n.id));
          if (newestUnread) {
            showBubble({
              title: newestUnread.title,
              text: newestUnread.body,
              kind: 'alert',
            });
          }
        }
        seenNotifIdsRef.current = new Set(items.map((n) => n.id));
        setNotifications(items);
        setUnreadCount(Number(res?.unread) || 0);
      } catch {
        // Ignore transient network errors during background poll
      }
    };

    const timer = window.setInterval(() => {
      void pollNotifications();
    }, 15_000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void pollNotifications();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [user?.id, showBubble]);

  const navigate = (next: TabName) => {
    if (next === tab) return;
    setHistory((prev) => [...prev.slice(-15), tab]);
    setTab(next);
  };

  const goBack = () => {
    setHistory((prev) => {
      if (prev.length === 0) {
        setTab('home');
        return [];
      }
      const copy = [...prev];
      const last = copy.pop()!;
      setTab(last);
      return copy;
    });
  };

  const refreshData = async (currentUser?: User): Promise<User | null> => {
    const active = currentUser || user;
    if (!active) return null;

    const [
      meRes,
      balRes,
      txRes,
      mineRes,
      pubRes,
      bankRes,
      kycRes,
      notifRes,
      scoreRes,
      celoRes,
      avatarRes,
    ] = await Promise.all([
      apiCall<User>('/auth/me').catch(() => active),
      apiCall<WalletBalance>(`/wallet/${active.id}`),
      apiCall<Transaction[]>(`/wallet/${active.id}/transactions`),
      apiCall<CommunitySummary[]>('/communities/mine'),
      apiCall<CommunitySummary[]>('/communities'),
      apiCall<BankAccount | null>(`/wallet/${active.id}/bank`).catch(
        () => null,
      ),
      apiCall<KycInfo>('/kyc/me').catch(() => null),
      apiCall<{ unread: number; items: NotificationItem[] }>(
        '/notifications',
      ).catch(() => ({ unread: 0, items: [] })),
      apiCall<{ ajoScore: number; events: ScoreEventItem[] }>(
        '/ajo-score/me',
      ).catch(() => ({ ajoScore: active.ajoScore, events: [] })),
      apiCall<CeloStatus>('/celo/status').catch(() => null),
      apiCall<{ url: string | null }>('/storage/avatar').catch(() => ({
        url: null,
      })),
    ]);

    const resolved =
      meRes && typeof meRes === 'object' && 'id' in meRes && meRes.id
        ? meRes
        : active;
    setUser(resolved);
    setWallet(balRes);
    setTransactions(txRes);
    setMyCircles(mineRes);
    setPublicCircles(pubRes);
    setBank(bankRes);
    setKyc(kycRes);
    seenNotifIdsRef.current = new Set((notifRes.items || []).map((n) => n.id));
    setNotifications(notifRes.items);
    setUnreadCount(notifRes.unread);
    setScoreEvents(scoreRes.events);
    setCeloStatus(celoRes);
    setAvatarUrl(avatarRes?.url || null);
    setAvatarBroken(false);
    return resolved;
  };

  const handleAuthSuccess = async (loggedIn: User) => {
    markOnboardingSeen();
    setTab('home');
    setHistory([]);
    setPendingReviewAfterTxPin(null);
    const resolved =
      (await refreshData(loggedIn).catch(() => loggedIn)) || loggedIn;
    setUser((prev) => prev || resolved);
    if (!resolved.hasTransactionPin) {
      setShowSetTxPin(true);
    } else {
      setShowSetTxPin(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const saved = await restoreRememberedSession();
        if (!active || !saved) return;
        setAuthToken(saved.accessToken);
        await handleAuthSuccess(saved.user);
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = () => {
    void logoutSession();
    setAuthToken(null);
    setUser(null);
    setAvatarUrl(null);
    setAvatarBroken(false);
    setShowSetTxPin(false);
    setPendingReviewAfterTxPin(null);
    setReviewFor(null);
    setPinFor(null);
    setReceipt(null);
    setTab('home');
    setHistory([]);
  };

  const reviewThenPin = (data: ReviewData) => {
    if (!user?.hasTransactionPin) {
      setPendingReviewAfterTxPin(data);
      setShowSetTxPin(true);
      notify(
        'Set your 4-digit transaction PIN before any transaction can pass.',
        true,
      );
      return;
    }
    setReviewFor(data);
    navigate('review');
  };

  const openCircle = (id: string) => {
    setActiveCircleId(id);
    navigate('circle');
  };

  const openReceipt = (r: ReceiptData) => {
    setReceipt(r);
    navigate('receipt');
  };

  const handleJoinCircle = async (id: string) => {
    if (!user) return;
    try {
      await apiCall(`/communities/${id}/join/${user.id}`, {
        method: 'POST',
      });
      notify('Joined Ajo circle');
      await refreshData();
      openCircle(id);
    } catch (e: any) {
      notify(e.message, true);
    }
  };

  const handleQuickPayCircle = (c: CommunitySummary) => {
    if (!user) return;
    const amount = Number(c.contributionAmount);
    reviewThenPin({
      screenTitle: 'Review payment',
      summaryVerb: 'Paying into circle',
      summaryTarget: c.name,
      title: `Pay ${naira(amount)} to ${c.name}`,
      subtitle: `Cycle ${c.currentCycle} of ${c.memberLimit}`,
      amount,
      rows: [
        { label: 'Circle', value: c.name },
        { label: 'Cycle', value: String(c.currentCycle) },
        { label: 'Fee', value: naira(0) },
      ],
      back: 'home',
      pinLabel: `to ${c.name}`,
      exec: async (pin) => {
        const res = await apiCall(
          `/communities/${c.id}/contribute/${user.id}`,
          {
            method: 'POST',
            body: JSON.stringify({ pin }),
          },
        );
        await refreshData();
        return {
          title: res.cycleComplete
            ? 'Contribution & payout complete'
            : 'Contribution paid',
          amount,
          reference: res.contribution?.id || 'CONTRIB',
          status: 'COMPLETED',
          fee: naira(0),
          details: [
            { label: 'Circle', value: c.name },
            { label: 'Cycle', value: String(res.contribution?.cycle || '') },
          ],
          back: 'home',
        };
      },
    });
  };

  const rawName = (user?.displayName || user?.username || 'Member').trim();
  const firstName = rawName.split(/\s+/)[0] || user?.username || 'Member';
  const initials = (firstName.charAt(0) || 'M').toUpperCase();

  return (
    <>
      {toast && (
        <div
          role={toast.bad ? 'alert' : 'status'}
          data-testid="app-notification-bubble"
          className={`fixed top-[72px] left-4 right-4 sm:left-auto sm:right-5 sm:w-full sm:max-w-sm z-50 rounded-[20px] p-3.5 backdrop-blur-xl shadow-[0_18px_42px_rgba(0,0,0,0.38)] border flex items-start gap-3 transition-all ${
            toast.bad
              ? 'bg-rose-950/92 text-rose-50 border-rose-500/45'
              : toast.kind === 'alert'
                ? 'bg-[#17211c]/95 text-[#f3f7f4] border-[#c0b0ff]/40'
                : 'bg-[#13261d]/95 text-emerald-50 border-[#3EB37A]/45'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
              toast.bad
                ? 'bg-rose-500/20 text-rose-300'
                : toast.kind === 'alert'
                  ? 'bg-[#c0b0ff]/20 text-[#c0b0ff]'
                  : 'bg-[#3EB37A]/20 text-[#3EB37A]'
            }`}
          >
            {toast.bad ? (
              <AlertCircle className="w-4 h-4" />
            ) : toast.kind === 'alert' ? (
              <Bell className="w-4 h-4" />
            ) : (
              <Check className="w-4 h-4" />
            )}
          </div>
          <div
            onClick={() => {
              if (toast.kind === 'alert' && user) {
                window.clearTimeout(toastTimerRef.current);
                setToast(null);
                navigate('notifications');
              }
            }}
            className={`min-w-0 flex-1 ${toast.kind === 'alert' && user ? 'cursor-pointer' : ''}`}
          >
            {toast.title && (
              <div className="text-xs font-bold leading-snug mb-0.5 truncate">
                {toast.title}
              </div>
            )}
            <div className="text-xs sm:text-[13px] font-medium leading-snug opacity-95">
              {toast.text}
            </div>
            {toast.kind === 'alert' && user && (
              <div className="text-[11px] font-semibold text-[#c0b0ff] mt-1">
                Tap to view alerts
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              window.clearTimeout(toastTimerRef.current);
              setToast(null);
            }}
            aria-label="Dismiss notification"
            className="w-7 h-7 rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <LegalModal kind={legal} onClose={() => setLegal(null)} />
      <CurrencyPickerModal />
      <OfflineIndicator />

      {user && incomingCall && (
        <IncomingCallBanner
          call={incomingCall}
          onAccept={handleAcceptIncomingCall}
          onDecline={handleDeclineIncomingCall}
        />
      )}

      {user && showSetTxPin && !user.hasTransactionPin && (
        <SetTransactionPinScreen
          isModal
          onSuccess={(updatedUser) => {
            setUser(updatedUser);
            setShowSetTxPin(false);
            if (pendingReviewAfterTxPin) {
              const next = pendingReviewAfterTxPin;
              setPendingReviewAfterTxPin(null);
              setReviewFor(next);
              navigate('review');
            }
          }}
          onDismiss={() => setShowSetTxPin(false)}
          onLogout={handleLogout}
          onNotify={notify}
        />
      )}

      {booting ? (
        <div className="min-h-screen flex flex-col items-center justify-center gap-3.5 px-4">
          <AjoLogo size={64} />
          <div className="font-display text-base font-bold">AJO ComFi</div>
          <p className="text-xs text-[var(--c-muted)]">Checking saved session...</p>
        </div>
      ) : !user ? (
        <AuthView
          dark={dark}
          onToggleTheme={() => setDark((d) => !d)}
          onSuccess={handleAuthSuccess}
          onNotify={notify}
          onOpenLegal={setLegal}
        />
      ) : (
        <div className="min-h-screen flex flex-col pb-24 lg:pb-8">
          <header className="sticky top-0 z-30 border-b border-[var(--c-border)] bg-[var(--c-bg)]/90 backdrop-blur-xl">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => navigate('profile')}
                className="flex items-center gap-3 text-left min-w-0 hover:opacity-85 transition-opacity"
                aria-label="Open profile"
              >
                <div className="w-10 h-10 rounded-full surface-muted flex items-center justify-center font-display text-sm font-bold shrink-0 overflow-hidden ring-1 ring-emerald-500/25">
                  {avatarUrl &&
                  (avatarUrl.startsWith('https://') ||
                    avatarUrl.startsWith('http://')) &&
                  !avatarBroken ? (
                    <img
                      src={avatarUrl}
                      alt={firstName}
                      className="w-full h-full object-cover"
                      onError={() => setAvatarBroken(true)}
                    />
                  ) : (
                    initials
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-[var(--c-muted)] leading-tight">
                    {greetingForHour()}
                  </div>
                  <div className="font-display text-sm font-bold truncate leading-tight mt-0.5">
                    {firstName}
                  </div>
                </div>
              </button>

              <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
                {(
                  [
                    ['home', 'Home'],
                    ['circles', 'Circles'],
                    ['wallet', 'Wallet'],
                    ['lending', 'Lending'],
                  ] as const
                ).map(([id, label]) => {
                  const active =
                    tab === id ||
                    (id === 'circles' &&
                      (tab === 'circle' || tab === 'create')) ||
                    (id === 'wallet' &&
                      (tab === 'fund' ||
                        tab === 'transfer' ||
                        tab === 'withdraw' ||
                        tab === 'bank' ||
                        tab === 'transactions' ||
                        tab === 'celo' ||
                        tab === 'receive-usdc' ||
                        tab === 'convert-usdc')) ||
                    (id === 'lending' &&
                      (tab === 'request-loan' || tab === 'offer-lend'));
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => navigate(id)}
                      className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                        active
                          ? 'border-[var(--c-nav-bar)] text-[var(--c-text)] font-semibold'
                          : 'border-transparent text-[var(--c-muted)] hover:text-[var(--c-text)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('score')}
                  className="min-h-[38px] rounded-full surface-card px-3.5 text-xs font-bold flex items-center gap-1.5 hover:bg-[var(--c-surface-2)]"
                  aria-label="Open Ajo Score"
                >
                  <ShieldCheck className="w-4 h-4 text-[var(--c-lilac)]" />
                  <span className="num">{user.ajoScore}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('notifications')}
                  className="relative w-10 h-10 rounded-full surface-card flex items-center justify-center hover:bg-[var(--c-surface-2)]"
                  aria-label={unreadCount > 0 ? `Alerts, ${unreadCount} unread` : 'Alerts'}
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span
                      data-testid="header-unread-bubble"
                      className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#3EB37A] text-white text-[10px] font-extrabold leading-none flex items-center justify-center num ring-2 ring-[var(--c-bg)] shadow-[0_2px_10px_rgba(62,179,122,0.55)]"
                    >
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setDark((d) => !d)}
                  className="hidden sm:flex w-10 h-10 rounded-full surface-card items-center justify-center hover:bg-[var(--c-surface-2)]"
                  aria-label="Toggle theme"
                >
                  {dark ? (
                    <Sun className="w-4 h-4" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-5">
            {tab === 'home' && (() => {
              const savingsSummary = summarizeCircleSavings(myCircles);
              const sparkValues = (() => {
                const chronological = [...transactions].reverse().slice(-10);
                let running = 0;
                const pts: number[] = [];
                for (const t of chronological) {
                  const amt = Number(t.amount) || 0;
                  const isIn =
                    t.type === 'DEPOSIT' ||
                    t.type === 'PAYOUT' ||
                    t.type === 'TRANSFER_IN';
                  running = Math.max(0, running + (isIn ? amt : -amt * 0.4));
                  pts.push(running);
                }
                return pts.length >= 2 ? pts : [0, Math.max(0, savingsSummary.totalSaved)];
              })();
              const parts = formatParts(wallet.available);
              const poolParts = formatParts(savingsSummary.poolTotal);

              return (
              <div className="max-w-2xl mx-auto space-y-4">
                <div className="ajo-hero-matte rounded-[28px] p-5 sm:p-6 space-y-4 text-center relative overflow-hidden">
                  <div className="flex items-center justify-between text-[11px] text-emerald-100/75">
                    <span className="inline-flex items-center gap-1.5 font-semibold tracking-wide">
                      <AjoLogo size={20} />
                      <span>AJO ComFi</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('verification')}
                      className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.12] text-[10px] font-semibold text-white inline-flex items-center gap-1 hover:bg-white/[0.12] transition-colors"
                    >
                      <ShieldCheck className="w-3 h-3 text-[#3EB37A]" />
                      Tier {kyc?.tier ?? 1}
                    </button>
                  </div>

                  <div className="pt-1 pb-1 space-y-1.5">
                    <p className="text-xs font-medium text-[#b5c7bc]">
                      Available balance
                    </p>
                    <div className="flex justify-center">
                      <SuperscriptAmount
                        symbol={parts.symbol}
                        value={parts.value}
                        className="text-[38px] sm:text-[42px] font-extrabold tracking-tight text-white"
                        symbolClassName="text-[0.72em] mr-1 text-emerald-200/85 font-bold"
                        decimalClassName="text-[0.44em] font-semibold text-emerald-100/60 align-top ml-0.5 mt-1"
                      />
                    </div>
                    <div className="text-xs text-[#9cb1a4] flex items-center justify-center gap-2">
                      <span>Pending</span>
                      <span className="num font-semibold text-[#3EB37A]">
                        {naira(wallet.pending)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Split Naira / USDC matte balance strip */}
                <div className="surface-card rounded-[22px] grid grid-cols-2 divide-x divide-[var(--c-border)]">
                  <button
                    type="button"
                    onClick={() => navigate('wallet')}
                    className="p-3.5 sm:p-4 flex items-center gap-3 text-left hover:bg-[var(--c-surface-2)]/60 rounded-l-[22px] transition-colors min-w-0"
                  >
                    <span className="w-9 h-9 rounded-full ajo-icon-emerald flex items-center justify-center shrink-0">
                      <WalletIcon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] text-[var(--c-muted)] truncate">
                        Wallet Balance
                      </div>
                      <SuperscriptAmount
                        symbol={parts.symbol}
                        value={parts.value}
                        className="text-sm sm:text-base font-extrabold text-[var(--c-text)] mt-0.5"
                      />
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('convert-usdc')}
                    className="p-3.5 sm:p-4 flex items-center gap-3 text-left hover:bg-[var(--c-surface-2)]/60 rounded-r-[22px] transition-colors min-w-0"
                  >
                    <span className="w-9 h-9 rounded-full ajo-icon-lilac flex items-center justify-center shrink-0">
                      <Coins className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] text-[var(--c-muted)] truncate">
                        USDC Balance
                      </div>
                      <div className="num text-sm sm:text-base font-extrabold text-[var(--c-text)] mt-0.5 truncate leading-none">
                        {formatCrypto(wallet.usdcBalance, 'USDC').replace(' USDC', '')}
                      </div>
                    </div>
                  </button>
                </div>

                {/* Tactile 4-action row */}
                <div className="grid grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate('fund')}
                    className="btn-primary rounded-[18px] py-3 px-2 flex flex-col items-center justify-center gap-1.5 text-[11px] font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Deposit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('transfer')}
                    className="surface-card rounded-[18px] py-3 px-2 flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold text-[var(--c-text)] hover:bg-[var(--c-surface-2)] transition-colors"
                  >
                    <Send className="w-4 h-4 text-[#3EB37A]" />
                    <span>Send</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('withdraw')}
                    className="surface-card rounded-[18px] py-3 px-2 flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold text-[var(--c-text)] hover:bg-[var(--c-surface-2)] transition-colors"
                  >
                    <Download className="w-4 h-4 text-[var(--c-lilac)]" />
                    <span>Withdraw</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('circles')}
                    className="surface-card rounded-[18px] py-3 px-2 flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold text-[var(--c-text)] hover:bg-[var(--c-surface-2)] transition-colors"
                  >
                    <Target className="w-4 h-4 text-[var(--c-muted)]" />
                    <span>Circles</span>
                  </button>
                </div>

                {/* Two-column visual insight cards */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('circles')}
                    className="surface-card rounded-[24px] p-4 text-left flex flex-col justify-between gap-2 hover:bg-[var(--c-surface-2)]/50 transition-colors"
                  >
                    <div className="text-xs font-bold text-[var(--c-text)]">
                      Ajo Savings
                    </div>
                    <div className="flex justify-center py-0.5">
                      <AllocationDonut
                        size={96}
                        strokeWidth={12}
                        segments={[
                          {
                            label: 'Saved',
                            value: savingsSummary.percent,
                            color: '#3EB37A',
                          },
                          {
                            label: 'Remaining',
                            value: Math.max(0, 100 - savingsSummary.percent),
                            color: '#1b2b22',
                          },
                        ]}
                        centerLabel={
                          <span className="num text-base font-extrabold text-[var(--c-text)]">
                            {savingsSummary.percent}%
                          </span>
                        }
                      />
                    </div>
                    <div className="text-[11px] text-[var(--c-muted)] truncate num">
                      {naira(savingsSummary.totalSaved)} saved
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('transactions')}
                    className="surface-card rounded-[24px] p-4 text-left flex flex-col justify-between gap-2 hover:bg-[var(--c-surface-2)]/50 transition-colors overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-[var(--c-text)]">
                        Circle Pool
                      </span>
                      <span className="text-[10px] font-semibold text-[#3EB37A]">
                        {savingsSummary.activeCount} active
                      </span>
                    </div>
                    <div className="-mx-1">
                      <CircleSparkline values={sparkValues} idSuffix="home" />
                    </div>
                    <SuperscriptAmount
                      symbol={poolParts.symbol}
                      value={poolParts.value}
                      className="text-base sm:text-lg font-extrabold text-[var(--c-text)]"
                    />
                  </button>
                </div>

                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold">
                      Needs you today
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate('circles')}
                      className="text-xs font-semibold text-[var(--c-lilac)] hover:underline"
                    >
                      All circles
                    </button>
                  </div>

                  {myCircles.filter((c) => c.status !== 'CANCELLED' && c.status !== 'ARCHIVED').length === 0 ? (
                    <div className="surface-card rounded-2xl">
                      <SpiderEmptyState
                        compact
                        title="No active circles yet"
                        actionLabel="Go to Circles"
                        onAction={() => navigate('circles')}
                      />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {myCircles
                        .filter((c) => c.status !== 'CANCELLED' && c.status !== 'ARCHIVED')
                        .slice(0, 4)
                        .map((c) => {
                        const paidCount = c.contributedCount ?? 0;
                        const total = c.memberCount || c.memberLimit;
                        const needsPay =
                          c.status === 'ACTIVE' &&
                          Boolean(c.drawnAt) &&
                          !c.iContributed;
                        const unpaidOthers = Math.max(0, total - paidCount - 1);
                        return (
                          <div
                            key={c.id}
                            className="surface-card rounded-2xl p-4 space-y-3.5"
                          >
                            <button
                              type="button"
                              onClick={() => openCircle(c.id)}
                              className="w-full text-left flex items-center gap-3.5"
                            >
                              <SegmentedRing
                                total={total}
                                paidCount={paidCount}
                                minePaid={Boolean(c.iContributed)}
                                size={58}
                                strokeWidth={5}
                                centerLabel={
                                  <span className="num text-xs font-bold">
                                    {paidCount}/{total}
                                  </span>
                                }
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-bold truncate">
                                  {c.name}
                                </div>
                                {needsPay ? (
                                  <>
                                    <div className="text-xs font-semibold mt-0.5 num">
                                      {naira(c.contributionAmount)} due
                                    </div>
                                    <div className="text-xs text-[var(--c-muted)] mt-0.5">
                                      {unpaidOthers > 0
                                        ? `You and ${unpaidOthers} other${unpaidOthers > 1 ? 's' : ''} have not paid`
                                        : 'Waiting for your payment'}
                                    </div>
                                  </>
                                ) : c.iContributed ? (
                                  <>
                                    <div className="text-xs font-semibold text-emerald-400 mt-0.5 inline-flex items-center gap-1">
                                      <Check className="w-3.5 h-3.5" />
                                      You have paid this cycle
                                    </div>
                                    {c.collectionDate && (
                                      <div className="text-xs text-[var(--c-muted)] mt-0.5">
                                        You collect on{' '}
                                        {shortDate(c.collectionDate)}
                                        {typeof c.daysLeft === 'number'
                                          ? `, in ${c.daysLeft} days`
                                          : ''}
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <div className="text-xs text-[var(--c-muted)] mt-0.5">
                                    {c.status === 'FILLING'
                                      ? `${total}/${c.memberLimit} joined · waiting to fill`
                                      : c.status === 'COMPLETED'
                                        ? 'All cycles finished · open chat to join again or exit'
                                        : 'Waiting for payout draw'}
                                  </div>
                                )}
                              </div>
                            </button>

                            {needsPay && (
                              <button
                                type="button"
                                onClick={() => handleQuickPayCircle(c)}
                                className="btn-primary w-full min-h-[44px] rounded-xl text-sm font-semibold"
                              >
                                Pay {naira(c.contributionAmount)}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="space-y-2.5">
                  <h2 className="font-display text-base font-bold">
                    Recent activity
                  </h2>
                  {transactions.length === 0 ? (
                    <div className="surface-card rounded-2xl">
                      <SpiderEmptyState
                        compact
                        title="No recent activity yet"
                      />
                    </div>
                  ) : (
                    <div className="surface-card rounded-2xl divide-y divide-[var(--c-border)]">
                      {transactions.slice(0, 4).map((t) => {
                        const isCryptoTx =
                          (t.type === 'DEPOSIT' &&
                            (t.metadata?.rail === 'CELO_USDC' ||
                              t.metadata?.rail === 'EVM_USDC' ||
                              t.metadata?.rail === 'CELO_USDT' ||
                              t.metadata?.rail === 'CELO_CUSD')) ||
                          (t.type === 'WITHDRAWAL' &&
                            t.metadata?.rail === 'CRYPTO_WITHDRAW');
                        const cryptoSym = t.metadata?.asset || 'USDC';
                        const incoming =
                          t.type === 'DEPOSIT' ||
                          t.type === 'PAYOUT' ||
                          t.type === 'TRANSFER_IN' ||
                          (t.type === 'USDC_CONVERSION' &&
                            t.metadata?.rail !== 'NGN_TO_USDC');
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() =>
                              openReceipt({
                                title: txFullLabel(t),
                                amount: isCryptoTx ? 0 : Number(t.amount),
                                amountDisplay: isCryptoTx
                                  ? formatCrypto(t.amount, cryptoSym)
                                  : undefined,
                                reference: t.reference,
                                status: t.status,
                                date: shortDate(t.createdAt),
                                fee:
                                  t.type === 'USDC_CONVERSION' &&
                                  t.metadata?.feeNgn
                                    ? naira(Number(t.metadata.feeNgn))
                                    : naira(0),
                                details: txReceiptDetails(t),
                                back: 'home',
                              })
                            }
                            className="w-full text-left p-4 flex items-center justify-between gap-3 hover:bg-[var(--c-surface-2)] first:rounded-t-2xl last:rounded-b-2xl"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                                  incoming ? 'ajo-icon-emerald' : 'ajo-icon-lilac'
                                }`}
                              >
                                {incoming ? (
                                  <ArrowDownLeft className="w-4 h-4" />
                                ) : (
                                  <ArrowUpRight className="w-4 h-4" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold truncate">
                                  {txShortLabel(t)}
                                </div>
                                <div className="text-xs text-[var(--c-muted)]">
                                  {shortDate(t.createdAt)}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`num text-sm font-bold shrink-0 ${
                                incoming ? 'text-[#3EB37A]' : 'text-[var(--c-lilac)]'
                              }`}
                            >
                              {incoming ? '+' : '-'}
                              {isCryptoTx
                                ? formatCrypto(t.amount, cryptoSym)
                                : naira(t.amount)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                <PWAInstallButton variant="card" />
              </div>
              );
            })()}

            {tab === 'circles' && (
              <CirclesListView
                myCircles={myCircles}
                publicCircles={publicCircles}
                circleQ={circleQ}
                onSearchChange={setCircleQ}
                onOpenCircle={openCircle}
                onJoinCircle={handleJoinCircle}
                onOpenCreate={() => navigate('create')}
              />
            )}

            {tab === 'create' && (
              <CreateCircleView
                user={user}
                onBack={goBack}
                onCreated={async (id) => {
                  await refreshData();
                  setActiveCircleId(id);
                  setTab('circle');
                }}
                onNotify={notify}
              />
            )}

            {tab === 'circle' && activeCircleId && (
              <CircleDetailView
                communityId={activeCircleId}
                user={user}
                pendingCallLaunch={pendingCallLaunch}
                onConsumeCallLaunch={handleConsumeCallLaunch}
                onCallActiveChange={setActiveCallCommunityId}
                onBack={goBack}
                onRefreshGlobal={() => refreshData()}
                onReviewThenPin={reviewThenPin}
                onNotify={notify}
              />
            )}

            {tab === 'wallet' && (
              <WalletSection
                wallet={wallet}
                transactions={transactions}
                myCircles={myCircles}
                celoStatus={celoStatus}
                onNavigate={navigate}
                onOpenReceipt={openReceipt}
              />
            )}

            {tab === 'fund' && (
              <FundPage
                user={user}
                wallet={wallet}
                celoStatus={celoStatus}
                onBack={goBack}
                onNavigate={navigate}
                onRefresh={() => refreshData()}
                onNotify={notify}
              />
            )}

            {tab === 'transfer' && (
              <TransferPage
                user={user}
                wallet={wallet}
                transactions={transactions}
                onBack={goBack}
                onRefresh={() => refreshData()}
                onReviewThenPin={reviewThenPin}
                onNotify={notify}
              />
            )}

            {tab === 'withdraw' && (
              <WithdrawPage
                user={user}
                wallet={wallet}
                bank={bank}
                celoStatus={celoStatus}
                onBack={goBack}
                onNavigate={navigate}
                onRefresh={() => refreshData()}
                onReviewThenPin={reviewThenPin}
                onNotify={notify}
              />
            )}

            {tab === 'bank' && (
              <BankAccountPage
                user={user}
                bank={bank}
                onBack={goBack}
                onRefresh={() => refreshData()}
                onNotify={notify}
              />
            )}

            {tab === 'transactions' && (
              <TransactionsPage
                user={user}
                transactions={transactions}
                onBack={goBack}
                onRefresh={() => refreshData()}
                onOpenReceipt={openReceipt}
                onNotify={notify}
              />
            )}

            {tab === 'celo' && (
              <CeloPage
                celoStatus={celoStatus}
                onBack={goBack}
                onRefresh={() => refreshData()}
                onReviewThenPin={reviewThenPin}
                onNotify={notify}
              />
            )}

            {tab === 'receive-usdc' && (
              <UsdcReceivePage
                celoStatus={celoStatus}
                wallet={wallet}
                onBack={goBack}
                onNavigate={navigate}
                onRefresh={() => refreshData()}
                onNotify={notify}
              />
            )}

            {tab === 'convert-usdc' && (
              <UsdcConvertPage
                wallet={wallet}
                onBack={goBack}
                onNavigate={navigate}
                onRefresh={() => refreshData()}
                onReviewThenPin={reviewThenPin}
                onNotify={notify}
              />
            )}

            {tab === 'lending' && (
              <LendingSection
                user={user}
                onNavigate={navigate}
                onRefresh={() => refreshData()}
                onReviewThenPin={reviewThenPin}
                onNotify={notify}
              />
            )}

            {tab === 'request-loan' && (
              <RequestLoanPage
                onBack={goBack}
                onRefresh={() => refreshData()}
                onReviewThenPin={reviewThenPin}
              />
            )}

            {tab === 'offer-lend' && (
              <OfferLendPage
                wallet={wallet}
                onBack={goBack}
                onRefresh={() => refreshData()}
                onReviewThenPin={reviewThenPin}
              />
            )}

            {tab === 'score' && (
              <AjoScoreView
                user={user}
                scoreEvents={scoreEvents}
                onBack={goBack}
              />
            )}

            {tab === 'profile' && (
              <ProfileView
                user={user}
                kyc={kyc}
                bank={bank}
                avatarUrl={avatarUrl}
                onAvatarChange={(url) => {
                  setAvatarBroken(false);
                  setAvatarUrl(url);
                }}
                onBack={goBack}
                onNavigate={navigate}
                onRefresh={() => refreshData()}
                onLogout={handleLogout}
                onNotify={notify}
              />
            )}

            {tab === 'verification' && (
              <VerificationView
                kyc={kyc}
                onBack={goBack}
                onUpgrade={() => navigate('upgrade')}
              />
            )}

            {tab === 'upgrade' && (
              <UpgradeTierView
                kyc={kyc}
                onBack={goBack}
                onRefresh={() => refreshData()}
                onNotify={notify}
              />
            )}

            {tab === 'change-pin' && (
              <ChangePinView onBack={goBack} onNotify={notify} />
            )}

            {tab === 'set-tx-pin' && (
              <SetTransactionPinScreen
                onSuccess={(updatedUser) => {
                  setUser(updatedUser);
                  setShowSetTxPin(false);
                  goBack();
                }}
                onDismiss={goBack}
                onNotify={notify}
              />
            )}

            {tab === 'change-tx-pin' && (
              <ChangeTransactionPinView
                onBack={goBack}
                onUpdated={(updatedUser) => setUser(updatedUser)}
                onNotify={notify}
              />
            )}

            {tab === 'biometrics' && (
              <BiometricSecurityView
                user={user}
                onBack={goBack}
                onGoSetTxPin={() => navigate('set-tx-pin')}
                onNotify={notify}
              />
            )}

            {tab === 'settings' && (
              <SettingsView
                userId={user.id}
                dark={dark}
                onSetTheme={setDark}
                onBack={goBack}
                onOpenLegal={setLegal}
                onOpenSupport={() => navigate('support')}
                onOpenAgents={() => navigate('agents')}
                onOpenBiometrics={() => navigate('biometrics')}
                onNotify={notify}
              />
            )}

            {tab === 'agents' && (
              <AgentsSection
                user={user}
                publicCircles={publicCircles}
                myCircles={myCircles}
                onBack={goBack}
                onRefreshGlobal={() => refreshData()}
                onReviewThenPin={(data) => {
                  setReviewFor(data);
                  setTab('review');
                }}
                onNotify={notify}
              />
            )}

            {tab === 'notifications' && (
              <NotificationsScreen
                items={notifications}
                onBack={goBack}
                onRefresh={() => refreshData()}
              />
            )}

            {tab === 'support' && (
              <CustomerCareSection
                user={user}
                initialReference={supportRef}
                onClearInitialReference={() => setSupportRef(null)}
                onNotify={notify}
              />
            )}

            {tab === 'review' && reviewFor && (
              <ReviewScreen
                data={reviewFor}
                onBack={goBack}
                onProceedToPin={(flow) => {
                  if (!user.hasTransactionPin) {
                    setPendingReviewAfterTxPin(reviewFor);
                    setShowSetTxPin(true);
                    notify(
                      'Set your 4-digit transaction PIN before any transaction can pass.',
                      true,
                    );
                    return;
                  }
                  setPinFor(flow);
                  setTab('pin');
                }}
              />
            )}

            {tab === 'pin' && pinFor && (
              <PinScreen
                flow={pinFor}
                onBack={goBack}
                onForgotPin={() => {
                  setPinFor(null);
                  setReviewFor(null);
                  navigate('change-tx-pin');
                  notify(
                    'Reset your 4-digit transaction PIN using your 6-digit login PIN.',
                  );
                }}
                onReceipt={(r) => {
                  setReceipt(r);
                  setPinFor(null);
                  setReviewFor(null);
                  setTab('receipt');
                }}
                onNotify={notify}
              />
            )}

            {tab === 'receipt' && receipt && (
              <ReceiptScreen
                receipt={receipt}
                onReport={() => {
                  const ref = receipt.reference;
                  setReceipt(null);
                  setSupportRef(ref);
                  navigate('support');
                }}
                onDone={() => {
                  const dest = receipt.back || 'home';
                  setReceipt(null);
                  setTab(dest);
                }}
              />
            )}
          </main>

          <nav
            className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--c-border)] bg-[var(--c-surface)]/92 backdrop-blur-xl grid grid-cols-4 h-[68px] pb-safe"
            aria-label="Primary navigation"
          >
            {(
              [
                ['home', 'Home', Home],
                ['circles', 'Circles', Target],
                ['wallet', 'Wallet', WalletIcon],
                ['lending', 'Lending', CircleDollarSign],
              ] as const
            ).map(([id, label, Icon]) => {
              const active =
                tab === id ||
                (id === 'circles' && (tab === 'circle' || tab === 'create')) ||
                (id === 'wallet' &&
                  (tab === 'fund' ||
                    tab === 'transfer' ||
                    tab === 'withdraw' ||
                    tab === 'bank' ||
                    tab === 'transactions' ||
                    tab === 'celo' ||
                    tab === 'receive-usdc' ||
                    tab === 'convert-usdc')) ||
                (id === 'lending' &&
                  (tab === 'request-loan' || tab === 'offer-lend'));
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigate(id)}
                  className={`relative flex flex-col items-center justify-center gap-1 text-[11px] whitespace-nowrap transition-colors ${
                    active
                      ? 'text-[#3EB37A] font-bold'
                      : 'text-[var(--c-muted)] font-medium hover:text-[var(--c-text)]'
                  }`}
                >
                  {active && (
                    <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-b-full bg-gradient-to-r from-[#3EB37A] to-[#c0b0ff]" />
                  )}
                  <Icon className="w-5 h-5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </>
  );
};
