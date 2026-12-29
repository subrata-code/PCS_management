import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LifeBuoy, Send, Sparkles, Trash2, X } from 'lucide-react';
import type { AskHrCitation, Role } from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { aiApi } from '@/lib/aiApi';
import { cn } from '@/lib/cn';

export interface SuggestedQuestion {
  label: string;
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
  buttonOffsetClass?: string;
}

const TRIGGER_STYLE: Record<'peacock' | 'brick' | 'leaf', string> = {
  peacock: 'bg-[#111717] text-white border border-white/15 hover:bg-[#1A2424]',
  brick: 'bg-[#18181B] text-white border border-black/10 hover:bg-[#27272A]',
  leaf: 'bg-[#16201F] text-white border border-black/10 hover:bg-[#223230]',
};

const DOT_COLOR: Record<'peacock' | 'brick' | 'leaf', string> = {
  peacock: 'text-[#5EC2B7]',
  brick: 'text-[#E07A62]',
  leaf: 'text-[#6BC482]',
};

/**
 * Refined Executive "Ask me anything" floating assistant.
 * Sleek minimal trigger, hairline borders, soft ambient shadow, Escape to close,
 * full-screen on mobile. Zero backend changes.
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
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: 'user', text: trimmed }]);

    if (localAnswer) {
      setTyping(true);
      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, sender: 'assistant', text: localAnswer(), source: 'live' },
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
            'fixed z-40 inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium shadow-[0_8px_24px_rgba(16,24,40,0.18)] transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-500',
            TRIGGER_STYLE[accent],
            buttonOffsetClass,
          )}
        >
          <Sparkles className={cn('h-4 w-4 shrink-0', DOT_COLOR[accent])} aria-hidden="true" />
          <span>Ask me anything</span>
        </button>
      ) : null}

      {open ? (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="Office Pulse AI Assistant"
          className="fixed inset-0 z-50 flex flex-col border border-black/[0.08] bg-white text-[#171717] shadow-[0_24px_48px_rgba(16,24,40,0.18)] sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[520px] sm:w-[380px] sm:rounded-2xl dark:border-white/10 dark:bg-[#141717] dark:text-[#F2F4F3]"
        >
          <header className="flex items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-3.5 dark:border-white/10">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#111717] text-white dark:bg-white/10">
                <Sparkles className={cn('h-4 w-4', DOT_COLOR[accent])} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold">Ask me anything</p>
                <p className="truncate text-[11px] text-[#6B7280] capitalize dark:text-[#9CA3AF]">
                  {role} brief &amp; policy assistant
                </p>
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
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                title="Close (Esc)"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                  Ask a policy question or run a quick status check from your live workspace data.
                </p>
                <div className="flex flex-col gap-1.5">
                  {suggestedQuestions.map((sq) => (
                    <button
                      key={sq.label}
                      type="button"
                      onClick={() => void sendQuestion(sq.label, sq.localAnswer)}
                      className="rounded-xl border border-black/[0.08] bg-[#F9FAFB] px-3.5 py-2.5 text-left text-sm font-medium text-[#1F2937] transition-colors hover:border-black/20 hover:bg-[#F3F4F6] dark:border-white/10 dark:bg-white/5 dark:text-[#E5E7EB] dark:hover:bg-white/10"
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
                      'max-w-[88%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-line',
                      m.sender === 'user'
                        ? 'bg-[#111717] text-white dark:bg-[#2A9D8F] dark:text-[#0B1413]'
                        : 'border border-black/[0.06] bg-[#F7F8F9] text-[#1F2937] dark:border-white/10 dark:bg-white/[0.06] dark:text-[#E5E7EB]',
                    )}
                  >
                    <p>{m.text}</p>
                    {m.citations && m.citations.length > 0 ? (
                      <ul className="mt-2 space-y-1 border-t border-black/[0.08] pt-2 text-xs text-[#6B7280] dark:border-white/10 dark:text-[#9CA3AF]">
                        {m.citations.map((c) => (
                          <li key={c.policyId}>
                            <span className="font-medium text-[#111827] dark:text-white">
                              {c.title}
                            </span>{' '}
                            · {c.sectionTitle}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {m.suggestTicket ? (
                      <Link
                        to="/helpdesk"
                        onClick={() => setOpen(false)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#111717] px-2.5 py-1.5 text-xs font-medium text-white dark:bg-white dark:text-[#111717]"
                      >
                        <LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />
                        Raise a Helpdesk ticket
                      </Link>
                    ) : null}
                  </div>
                  {m.source ? (
                    <span className="px-1 text-[10px] font-medium text-[#9CA3AF]">
                      {m.source === 'live'
                        ? 'Live workspace snapshot'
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
                className="inline-flex items-center gap-1.5 rounded-2xl border border-black/[0.06] bg-[#F7F8F9] px-3.5 py-2.5 text-xs text-[#6B7280] dark:border-white/10 dark:bg-white/5 dark:text-[#9CA3AF]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current motion-safe:animate-pulse" />
                <span className="h-1.5 w-1.5 rounded-full bg-current motion-safe:animate-pulse" />
                <span className="h-1.5 w-1.5 rounded-full bg-current motion-safe:animate-pulse" />
              </div>
            ) : null}

            {error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </div>
            ) : null}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="flex items-center gap-2 border-t border-black/[0.06] p-3 dark:border-white/10"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything…"
              aria-label="Ask the assistant a question"
              className="flex-1 rounded-xl border border-black/[0.1] bg-[#F9FAFB] px-3.5 py-2 text-sm text-[#171717] placeholder:text-[#9CA3AF] focus:border-black/30 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white dark:focus:border-white/30"
            />
            <button
              type="submit"
              disabled={typing || !input.trim()}
              aria-label="Send question"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#111717] text-white transition-opacity disabled:opacity-40 dark:bg-white dark:text-[#111717]"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      ) : null}
    </>
  );
}
