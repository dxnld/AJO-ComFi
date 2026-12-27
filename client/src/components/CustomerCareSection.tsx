import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Headset,
  MessageSquarePlus,
  Send,
} from 'lucide-react';
import { apiCall, shortDate } from '../api';
import { User } from '../types';
import { SpiderEmptyState } from './SpiderEmptyState';

interface ChatMessage {
  role: 'user' | 'care';
  text: string;
}

interface SupportTicketItem {
  id: string;
  reference: string;
  category: string;
  summary: string;
  transactionReference: string | null;
  amount: string | null;
  contact: string | null;
  status: 'WAITING_FOR_AGENT' | 'OPEN' | 'RESOLVED';
  createdAt: string;
}

interface CustomerCareSectionProps {
  user: User;
  initialReference?: string | null;
  onClearInitialReference?: () => void;
  onNotify: (text: string, bad?: boolean) => void;
}

const QUICK_TOPICS = [
  'Transfer issue',
  'Deposit missing',
  'Withdrawal',
  'Circle issue',
  'Account help',
];

function statusLabel(status: SupportTicketItem['status']): string {
  if (status === 'RESOLVED') return 'Resolved';
  if (status === 'OPEN') return 'In review';
  return 'Waiting for agent';
}

export const CustomerCareSection: React.FC<CustomerCareSectionProps> = ({
  user,
  initialReference,
  onClearInitialReference,
  onNotify,
}) => {
  const firstName = (user.displayName || user.username || 'there').split(' ')[0];

  const greetingFor = (ref?: string | null): string =>
    ref
      ? `Hi ${firstName}, I see you want to report transaction ${ref}. What happened with it?`
      : `Hi ${firstName}, how can we help you today?`;

  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'care', text: greetingFor(initialReference) },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [linkedRef, setLinkedRef] = useState<string | null>(
    initialReference || null,
  );
  const [draft, setDraft] = useState<{
    category: string;
    summary: string;
    transactionReference: string | null;
    amount: string | null;
    contact: string | null;
    readyToHandoff: boolean;
  }>({
    category: 'Other',
    summary: '',
    transactionReference: initialReference || null,
    amount: null,
    contact: user.email || user.phone || null,
    readyToHandoff: false,
  });
  const [connectedTicket, setConnectedTicket] =
    useState<SupportTicketItem | null>(null);
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const prevInitialRef = useRef<string | null | undefined>(initialReference);

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const res = await apiCall<{ items: SupportTicketItem[] }>(
        '/support/tickets',
      );
      setTickets(Array.isArray(res?.items) ? res.items : []);
    } catch {
      // Keep UI quiet on transient load issues
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (initialReference && initialReference !== prevInitialRef.current) {
      prevInitialRef.current = initialReference;
      setLinkedRef(initialReference);
      setConnectedTicket(null);
      setMessages([{ role: 'care', text: greetingFor(initialReference) }]);
      setDraft({
        category: 'Other',
        summary: '',
        transactionReference: initialReference,
        amount: null,
        contact: user.email || user.phone || null,
        readyToHandoff: false,
      });
    }
  }, [initialReference, user.email, user.phone]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, connectedTicket, sending]);

  const hasUserMessage = messages.some((m) => m.role === 'user');

  const sendMessage = async (textToSend?: string) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || sending || connectedTicket) return;

    const nextMessages: ChatMessage[] = [
      ...messages,
      { role: 'user', text: clean },
    ];
    setMessages(nextMessages);
    setInput('');
    setSending(true);

    try {
      const res = await apiCall<{
        reply: string;
        category: string;
        summary: string;
        transactionReference: string | null;
        amount: string | null;
        contact: string | null;
        readyToHandoff: boolean;
      }>('/support/chat', {
        method: 'POST',
        body: JSON.stringify({
          messages: nextMessages,
          initialReference: linkedRef,
        }),
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'care',
          text:
            res?.reply ||
            'Thanks for sharing that. Could you add any extra detail so our team can review it faster?',
        },
      ]);

      setDraft({
        category: res?.category || draft.category,
        summary: res?.summary || draft.summary,
        transactionReference:
          res?.transactionReference || draft.transactionReference || linkedRef,
        amount: res?.amount || draft.amount,
        contact: res?.contact || draft.contact,
        readyToHandoff: Boolean(res?.readyToHandoff),
      });
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'care',
          text: 'Sorry, we hit a brief connection issue. Please try again or tap "Join Customer Care" below to send your complaint to our team.',
        },
      ]);
      setDraft((prev) => ({ ...prev, readyToHandoff: true }));
    } finally {
      setSending(false);
    }
  };

  const handleJoinCare = async () => {
    if (submitting || connectedTicket) return;
    if (!hasUserMessage) {
      onNotify('Tell us briefly what happened first.', true);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiCall<{ ticket: SupportTicketItem }>(
        '/support/tickets',
        {
          method: 'POST',
          body: JSON.stringify({
            category: draft.category,
            summary:
              draft.summary ||
              messages
                .filter((m) => m.role === 'user')
                .map((m) => m.text)
                .join(' | '),
            transactionReference: draft.transactionReference || linkedRef,
            amount: draft.amount,
            contact: draft.contact,
            transcript: messages,
          }),
        },
      );

      if (res?.ticket) {
        setConnectedTicket(res.ticket);
        setTickets((prev) => [
          res.ticket,
          ...prev.filter((t) => t.reference !== res.ticket.reference),
        ]);
        onClearInitialReference?.();
        onNotify(`Complaint logged · ${res.ticket.reference}`);
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Could not log your complaint right now.',
        true,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const startNewComplaint = () => {
    setLinkedRef(null);
    onClearInitialReference?.();
    setConnectedTicket(null);
    setInput('');
    setMessages([{ role: 'care', text: greetingFor(null) }]);
    setDraft({
      category: 'Other',
      summary: '',
      transactionReference: null,
      amount: null,
      contact: user.email || user.phone || null,
      readyToHandoff: false,
    });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-8">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-[var(--c-surface-2)] border border-[var(--c-border)] flex items-center justify-center shrink-0">
            <Headset className="w-5 h-5 text-[var(--c-text)]" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Customer Care</h1>
            <p className="text-xs text-[var(--c-muted)]">
              Log a complaint and connect with a representative
            </p>
          </div>
        </div>
        {connectedTicket && (
          <button
            type="button"
            onClick={startNewComplaint}
            className="min-h-[38px] rounded-full surface-card px-3.5 text-xs font-semibold flex items-center gap-1.5 hover:bg-[var(--c-surface-2)] whitespace-nowrap"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>New</span>
          </button>
        )}
      </div>

      <section className="surface-card rounded-3xl border border-[var(--c-border)] overflow-hidden flex flex-col">
        <div className="p-4 sm:p-5 space-y-3 max-h-[420px] min-h-[260px] overflow-y-auto">
          {messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={idx}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-[var(--c-text)] text-[var(--c-bg)] rounded-br-md'
                      : 'surface-muted border border-[var(--c-border)] text-[var(--c-text)] rounded-bl-md'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex justify-start">
              <div className="surface-muted border border-[var(--c-border)] rounded-2xl rounded-bl-md px-4 py-2.5 text-sm text-[var(--c-muted)]">
                Typing...
              </div>
            </div>
          )}

          {connectedTicket && (
            <div className="mt-2 rounded-2xl border border-[var(--c-border)] bg-[var(--c-surface-2)] p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4 text-[var(--c-accent)] shrink-0" />
                <span>Connected to Customer Care</span>
              </div>
              <p className="text-xs text-[var(--c-muted)] leading-relaxed">
                Your complaint ticket is logged under reference{' '}
                <span className="font-semibold text-[var(--c-text)] num">
                  {connectedTicket.reference}
                </span>{' '}
                and sent to AJO ComFi Customer Care. A team member will respond shortly.
              </p>
              <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-[var(--c-muted)]">
                <span className="rounded-full surface-card border border-[var(--c-border)] px-2.5 py-1">
                  {connectedTicket.category}
                </span>
                {connectedTicket.transactionReference && (
                  <span className="rounded-full surface-card border border-[var(--c-border)] px-2.5 py-1 num">
                    Ref: {connectedTicket.transactionReference}
                  </span>
                )}
                {connectedTicket.amount && (
                  <span className="rounded-full surface-card border border-[var(--c-border)] px-2.5 py-1 num">
                    {connectedTicket.amount}
                  </span>
                )}
              </div>
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        {!connectedTicket && !hasUserMessage && (
          <div className="px-4 sm:px-5 pb-3 flex flex-wrap gap-2">
            {QUICK_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                disabled={sending}
                onClick={() => sendMessage(topic)}
                className="rounded-full border border-[var(--c-border)] surface-muted px-3 py-1.5 text-xs font-medium hover:bg-[var(--c-surface-2)] transition-colors"
              >
                {topic}
              </button>
            ))}
          </div>
        )}

        {!connectedTicket && hasUserMessage && (
          <div className="px-4 sm:px-5 pb-3 flex items-center justify-between gap-3 flex-wrap">
            <div className="text-xs text-[var(--c-muted)] flex items-center gap-2 flex-wrap">
              <span>{draft.category}</span>
              {draft.transactionReference && (
                <span className="num">· {draft.transactionReference}</span>
              )}
              {draft.amount && <span className="num">· {draft.amount}</span>}
            </div>
            <button
              type="button"
              disabled={submitting || sending}
              onClick={handleJoinCare}
              className={`min-h-[38px] rounded-full px-4 text-xs font-semibold flex items-center gap-1.5 transition-opacity ${
                draft.readyToHandoff
                  ? 'bg-[var(--c-text)] text-[var(--c-bg)]'
                  : 'border border-[var(--c-border)] surface-muted text-[var(--c-text)] hover:bg-[var(--c-surface-2)]'
              } disabled:opacity-60`}
            >
              <Headset className="w-3.5 h-3.5" />
              <span>
                {submitting ? 'Connecting...' : 'Join Customer Care'}
              </span>
            </button>
          </div>
        )}

        {!connectedTicket && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="border-t border-[var(--c-border)] p-3 sm:p-4 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Write your message..."
              maxLength={500}
              disabled={sending || submitting}
              className="flex-1 min-h-[42px] rounded-full surface-muted border border-[var(--c-border)] px-4 text-sm outline-none focus:border-[var(--c-text)]"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending || submitting}
              aria-label="Send message"
              className="w-11 h-11 rounded-full bg-[var(--c-text)] text-[var(--c-bg)] flex items-center justify-center shrink-0 disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">My complaints</h2>
        {loadingTickets && tickets.length === 0 ? (
          <div className="surface-card rounded-2xl border border-[var(--c-border)] p-4 text-xs text-[var(--c-muted)]">
            Loading...
          </div>
        ) : tickets.length === 0 ? (
          <div className="surface-card rounded-2xl border border-[var(--c-border)]">
            <SpiderEmptyState
              compact
              title="No complaints logged yet"
            />
          </div>
        ) : (
          <div className="space-y-2">
            {tickets.map((t) => (
              <div
                key={t.reference}
                className="surface-card rounded-2xl border border-[var(--c-border)] p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold num">{t.reference}</span>
                    <span className="text-xs text-[var(--c-muted)]">
                      {t.category}
                    </span>
                    {t.transactionReference && (
                      <span className="text-xs text-[var(--c-muted)] num">
                        · {t.transactionReference}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--c-text)] break-words">
                    {t.summary}
                  </p>
                  <div className="text-[11px] text-[var(--c-muted)]">
                    {shortDate(t.createdAt)}
                  </div>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full surface-muted border border-[var(--c-border)] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap">
                  <Clock className="w-3 h-3" />
                  {statusLabel(t.status)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
