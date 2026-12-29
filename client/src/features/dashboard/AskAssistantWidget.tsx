import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LifeBuoy, Send, Sparkles, Trash2, X } from 'lucide-react';
import type { AskHrCitation, Role } from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { aiApi } from '@/lib/aiApi';
import { cn } from '@/lib/cn';
import { Button, InlineBanner } from '@/components/ui';

export interface SuggestedQuestion {
  label: string;
  /** Optional real-data answer read ONLY from already-loaded dashboard queries. */
  localAnswer?: () => string;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  source?: 'live' | 'gemini' | 'policy';
  citations?: AskHrCitation[];
  suggestTicket?: boolean;
}

export interface AskAssistantWidgetProps {
  role: Role;
  accent?: 'peacock' | 'brick' | 'leaf';
  suggestedQuestions: SuggestedQuestion[];
  /** Extra Tailwind bottom positioning (e.g. to clear Employee floating dock). */
  buttonOffsetClass?: string;
}

const BUTTON_ACCENT: Record<'peacock' | 'brick' | 'leaf', string> = {
  peacock: 'bg-marigold text-marigold-on border-border-strong',
  brick: 'bg-brick text-brick-on border-border-strong',
  leaf: 'bg-leaf text-leaf-on border-border-strong',
};

const HEADER_ACCENT: Record<'peacock' | 'brick' | 'leaf', string> = {
  peacock: 'bg-peacock text-peacock-on',
  brick: 'bg-brick text-brick-on',
  leaf: 'bg-leaf text-leaf-on',
};

/**
 * Floating "Ask me anything" AI assistant shared across all three dashboards.
 * - Connects to existing POST /api/ai/ask-hr (no backend changes).
 * - Answers role-specific live-data chips strictly from already-loaded dashboard data.
 * - Full-screen panel on mobile, closes on Escape.
 */
export function AskAssistantWidget({
  role,
  accent = 'peacock',
  suggestedQuestions,
  buttonOffsetClass = 'bottom-5 right-4 sm:right-6',
}: AskAssistantWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(t);
    };
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messages, typing]);

  const sendQuestion = async (text: string, localAnswer?: () => string) => {
    const trimmed = text.trim();
    if (!trimmed || typing) return;
    setError(null);
    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);

    if (localAnswer) {
      setTyping(true);
      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            sender: 'assistant',
            text: localAnswer(),
            source: 'live',
          },
        ]);
        setTyping(false);
      }, 180);
      return;
    }

    setTyping(true);
    try {
      const res = await aiApi.askHr(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: res.answer,
          source: res.mode === 'gemini' ? 'gemini' : 'policy',
          citations: res.citations,
          suggestTicket: res.suggestTicket,
        },
      ]);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Assistant is temporarily unavailable. Please try again.',
      );
    } finally {
      setTyping(false);
    }
  };

  return (
    <>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask me anything"
          className={cn(
            'fixed z-40 inline-flex items-center gap-2 rounded-full border-[1.5px] px-4 py-2.5 text-sm font-bold shadow-paper-md transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marigold',
            BUTTON_ACCENT[accent],
            buttonOffsetClass,
          )}
        >
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Ask me anything</span>
        </button>
      ) : null}

      {open ? (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="Office Pulse AI Assistant"
          className="fixed inset-0 z-50 flex flex-col border-[1.5px] border-border-strong bg-surface text-ink shadow-paper-lg sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[540px] sm:w-[380px] sm:rounded-[10px]"
        >
          <header
            className={cn(
              'flex items-center justify-between gap-2 border-b-[1.5px] border-border-strong px-4 py-3 sm:rounded-t-[8px]',
              HEADER_ACCENT[accent],
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold">Ask me anything</p>
                <p className="tabular-mono text-[11px] opacity-90 uppercase">{role} assistant</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setError(null);
                  }}
                  aria-label="Clear chat"
                  title="Clear chat"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-current/25 hover:bg-black/15"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                title="Close (Esc)"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-current/25 hover:bg-black/15"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm text-ink-muted">
                  Ask a question about company policies, or pick a quick check below using your
                  current dashboard data.
                </p>
                <div className="flex flex-col gap-2">
                  {suggestedQuestions.map((sq) => (
                    <button
                      key={sq.label}
                      type="button"
                      onClick={() => void sendQuestion(sq.label, sq.localAnswer)}
                      className="rounded-[6px] border-[1.5px] border-border-strong bg-surface-sunk px-3 py-2 text-left text-sm font-semibold text-ink transition-colors duration-150 hover:bg-surface-hover"
                    >
                      {sq.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    'flex flex-col gap-1',
                    m.sender === 'user' ? 'items-end' : 'items-start',
                  )}
                >
                  <div
                    className={cn(
                      'max-w-[90%] rounded-[8px] border-[1.5px] border-border-strong px-3 py-2 whitespace-pre-line',
                      m.sender === 'user'
                        ? 'bg-peacock text-peacock-on'
                        : 'bg-surface-sunk text-ink',
                    )}
                  >
                    <p>{m.text}</p>
                    {m.citations && m.citations.length > 0 ? (
                      <ul className="mt-2 space-y-1 border-t border-border-subtle pt-1.5 text-xs text-ink-muted">
                        {m.citations.map((c) => (
                          <li key={c.policyId}>
                            <span className="font-semibold text-ink">{c.title}</span> ·{' '}
                            {c.sectionTitle}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {m.suggestTicket ? (
                      <Link
                        to="/helpdesk"
                        onClick={() => setOpen(false)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-[4px] border border-border-strong bg-marigold px-2.5 py-1 text-xs font-bold text-marigold-on"
                      >
                        <LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />
                        Raise a Helpdesk ticket
                      </Link>
                    ) : null}
                  </div>
                  {m.source ? (
                    <span className="tabular-mono text-[10px] text-ink-muted uppercase">
                      {m.source === 'live'
                        ? 'Live dashboard snapshot'
                        : m.source === 'gemini'
                          ? 'Gemini AI · Policy KB'
                          : 'Policy KB search'}
                    </span>
                  ) : null}
                </div>
              ))
            )}

            {typing ? (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 rounded-[8px] border-[1.5px] border-border-strong bg-surface-sunk px-3 py-2 text-xs text-ink-muted"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-peacock motion-safe:animate-pulse" />
                <span className="h-1.5 w-1.5 rounded-full bg-marigold motion-safe:animate-pulse" />
                <span className="h-1.5 w-1.5 rounded-full bg-leaf motion-safe:animate-pulse" />
                <span>Thinking…</span>
              </div>
            ) : null}

            {error ? <InlineBanner tone="error">{error}</InlineBanner> : null}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="flex items-center gap-2 border-t-[1.5px] border-border-strong bg-surface-sunk p-3 sm:rounded-b-[8px]"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about policies…"
              aria-label="Ask the assistant a question"
              className="flex-1 rounded-[4px] border-[1.5px] border-border-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-peacock"
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={typing}
              aria-label="Send question"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        </section>
      ) : null}
    </>
  );
}
