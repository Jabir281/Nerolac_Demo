import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Minus, Send, Sparkles } from 'lucide-react';
import { ChatCards } from './ChatCards';
import { chatErrorMessage, ChatError, chatRequest, type AgentPoll, type ChatReply, type ChatUi } from './chat-api';
import './chat.css';

type Message = { id: string; role: 'customer' | 'bot' | 'agent'; text: string | null; ui?: ChatUi | null };
const pollInterval = 5000;

export function ChatPanel({ id, open, onClose }: { id: string; open: boolean; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [waking, setWaking] = useState(false);
  const [error, setError] = useState('');
  const [pollError, setPollError] = useState('');
  const [handoff, setHandoff] = useState(false);
  const [agentReplied, setAgentReplied] = useState(false);
  const [limitedUntil, setLimitedUntil] = useState(0);
  const minimise = useRef<HTMLButtonElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const session = useRef<string>(null);
  const nextId = useRef(0);
  const cursor = useRef(0);
  const sending = useRef(false);
  const scrollPinned = useRef(true);
  const latestBot = messages.filter(item => item.role === 'bot').at(-1);
  const ui = handoff ? null : latestBot?.ui;
  const numeric = ui?.numeric;

  function clearSession() {
    session.current = null;
    cursor.current = 0;
    setMessages([]);
    setHandoff(false);
    setAgentReplied(false);
    setPollError('');
  }

  useLayoutEffect(() => {
    if (!open) return;
    scrollPinned.current = true;
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
    // Let the shell become visible and the touch's synthesized click settle.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const button = minimise.current;
        if (button && !button.closest('.studio-chat-panel')?.contains(document.activeElement)) {
          button.focus({ preventScroll: true });
        }
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useLayoutEffect(() => {
    const element = transcript.current;
    if (!open || !element) return;
    const observer = new ResizeObserver(() => {
      if (scrollPinned.current) element.scrollTop = element.scrollHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [open]);

  useLayoutEffect(() => {
    const element = transcript.current;
    if (open && element && scrollPinned.current) element.scrollTop = element.scrollHeight;
  }, [open, messages, pending, waking, error, pollError, handoff]);

  useEffect(() => {
    if (!limitedUntil) return;
    const timer = window.setTimeout(() => setLimitedUntil(0), Math.max(0, limitedUntil - Date.now()));
    return () => window.clearTimeout(timer);
  }, [limitedUntil]);

  useEffect(() => {
    const currentSession = session.current;
    if (!open || !handoff || !currentSession) return;
    let timer: number | undefined;
    let inFlight: AbortController | undefined;
    let nextPollAt = 0;
    let failures = 0;
    let stopped = false;
    function stop() {
      window.clearTimeout(timer);
      inFlight?.abort();
      inFlight = undefined;
    }
    function schedule(delay: number) {
      window.clearTimeout(timer);
      if (stopped || document.hidden || inFlight) return;
      timer = window.setTimeout(() => void poll(), delay);
    }
    async function poll() {
      if (stopped || document.hidden || inFlight) return;
      const remaining = nextPollAt - Date.now();
      if (remaining > 0) return schedule(remaining);
      const request = new AbortController();
      inFlight = request;
      let delay = pollInterval;
      try {
        const result = await chatRequest<AgentPoll>(`messages?after_id=${cursor.current}`, {
          session: currentSession ?? undefined,
          signal: request.signal,
        });
        if (request.signal.aborted || session.current !== currentSession) return;
        failures = 0;
        const unread = result.messages.filter(item => item.id > cursor.current);
        if (unread.length) {
          setAgentReplied(true);
          setMessages(previous => {
            const seen = new Set(previous.map(item => item.id));
            return [...previous, ...unread.flatMap(({ id, message }) => {
              const key = `agent-${id}`;
              if (seen.has(key)) return [];
              seen.add(key);
              return [{ id: key, role: 'agent' as const, text: message }];
            })];
          });
        }
        cursor.current = Math.max(cursor.current, result.cursor);
        setPollError('');
        if (result.resolved) {
          stopped = true;
          setHandoff(false);
          setAgentReplied(false);
        }
      } catch (err) {
        if (request.signal.aborted || session.current !== currentSession) return;
        if (err instanceof ChatError && err.code === 'session_changed') {
          stopped = true;
          clearSession();
          setError(chatErrorMessage(err, false));
        } else {
          failures++;
          delay = Math.max(Math.min(60000, pollInterval * 2 ** Math.min(failures, 4)),
            err instanceof ChatError ? err.retryAfter * 1000 : 0);
          setPollError('Agent updates are temporarily unavailable.');
        }
      } finally {
        if (inFlight === request) {
          inFlight = undefined;
          nextPollAt = Date.now() + delay;
          schedule(delay);
        }
      }
    }
    function onVisibility() {
      if (document.hidden) stop();
      else schedule(Math.max(0, nextPollAt - Date.now()));
    }
    document.addEventListener('visibilitychange', onVisibility);
    schedule(0);
    return () => {
      stopped = true;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [open, handoff]);

  async function submit(value: string, label?: string) {
    let message = value.trim();
    if (sending.current || limitedUntil > Date.now() || !message) return;
    if (numeric && label === undefined) {
      message = message.replace(/[০-৯]/g, digit => String(digit.charCodeAt(0) - 0x09e6));
      const amount = Number(message);
      if (!/^\d+(?:\.\d+)?$/.test(message) || !Number.isFinite(amount) ||
          (numeric.min !== undefined && amount < numeric.min) || (numeric.max !== undefined && amount > numeric.max)) {
        const range = [numeric.min !== undefined ? `at least ${numeric.min}` : '',
          numeric.max !== undefined ? `at most ${numeric.max}` : ''].filter(Boolean).join(' and ');
        setError(`Enter a number${range ? ` that is ${range}` : ''}.`);
        return;
      }
    }
    if ([...message].length > 2000) {
      setError('Enter a message between 1 and 2,000 characters.');
      return;
    }
    sending.current = true;
    scrollPinned.current = true;
    setPending(true);
    setError('');
    const wakeTimer = window.setTimeout(() => setWaking(true), 15000);
    let submitted = false;
    try {
      if (!session.current) {
        const { session: token } = await chatRequest<{ session: string }>('session');
        if (typeof token !== 'string' || !token) throw new ChatError('chat_unavailable');
        session.current = token;
      }
      const activeSession = session.current;
      const userId = `customer-${++nextId.current}`;
      const botId = `bot-${nextId.current}`;
      setMessages(previous => [...previous, { id: userId, role: 'customer', text: label ?? value.trim() }]);
      if (label === undefined) setDraft('');
      submitted = true;
      const reply = await chatRequest<ChatReply>('message', { session: activeSession, message });
      if (session.current !== activeSession) return;
      setMessages(previous => [...previous, { id: botId, role: 'bot', text: reply.reply, ui: reply.ui }]);
      if (reply.resolved) {
        setHandoff(false);
        setAgentReplied(false);
        setPollError('');
      } else if (reply.escalated || reply.humanTakeover || reply.botSuppressed) {
        setHandoff(true);
      } else if (!reply.reply && !reply.ui) {
        setError('No reply came through. You can continue the conversation below.');
      }
    } catch (err) {
      if (err instanceof ChatError) {
        if (err.code === 'session_changed') clearSession();
        if (err.retryAfter) setLimitedUntil(Date.now() + err.retryAfter * 1000);
      }
      setError(chatErrorMessage(err, submitted));
    } finally {
      window.clearTimeout(wakeTimer);
      setWaking(false);
      setPending(false);
      sending.current = false;
    }
  }

  function submitDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit(draft);
  }

  return (
    <section
      id={id}
      className="studio-chat-panel"
      role="dialog"
      aria-label="Nerolac chat"
      inert={!open}
      onKeyDown={event => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="studio-chat-header">
        <strong><Sparkles size={18} aria-hidden="true" /> Nerolac chat</strong>
        <button ref={minimise} className="studio-chat-icon-button" type="button" aria-label="Minimise chat" onClick={onClose}>
          <Minus size={20} aria-hidden="true" />
        </button>
      </header>
      <div
        ref={transcript}
        className="studio-chat-transcript"
        aria-label="Conversation"
        role="log"
        tabIndex={0}
        onScroll={event => {
          const el = event.currentTarget;
          scrollPinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
        }}
      >
        {!messages.length && <p className="studio-chat-bubble">Hi! Ask me about Nerolac colours, paint or dealers.</p>}
        {messages.map(item => {
          const blocks = item.id === latestBot?.id ? ui : null;
          if (!item.text && !blocks) return null;
          return (
            <div className="studio-chat-entry" data-role={item.role} key={item.id}>
              {item.text && <p className="studio-chat-bubble" dir="auto">
                {item.role === 'agent' && <strong className="studio-chat-agent">Nerolac agent</strong>}
                {item.text}
              </p>}
              {blocks && (
                <>
                  <ChatCards ui={blocks} />
                  {blocks.prompt && blocks.prompt !== item.text && <p className="studio-chat-bubble" dir="auto">{blocks.prompt}</p>}
                  {(blocks.quickReplies.length > 0 || blocks.options.length > 0) && (
                    <div className="studio-chat-options">
                      {[...blocks.quickReplies, ...blocks.options].map((option, index) => (
                        <button key={index} type="button" disabled={pending || !!limitedUntil}
                          onClick={() => void submit(option.value, option.label)} dir="auto">{option.label}</button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
      {handoff && <p className="studio-chat-notice" role="status">
        {pollError || (agentReplied ? 'A Nerolac agent has replied.' : 'Waiting for a Nerolac agent to reply.')}
      </p>}
      {pending && <p className="studio-chat-notice studio-chat-typing" role="status">
        <span aria-hidden="true">•••</span>{waking ? 'The service is waking up. This can take a moment.' : 'Nerolac is typing…'}
      </p>}
      {error && <p className="studio-chat-notice studio-chat-error" role="alert">{error}</p>}
      <form className="studio-chat-form" onSubmit={submitDraft}>
        {numeric && (numeric.label || numeric.unit) && (
          <label htmlFor={`${id}-message`}>{numeric.label || 'Enter a number'}{numeric.unit && ` (${numeric.unit})`}</label>
        )}
        <div>
          <input id={`${id}-message`} aria-label={numeric?.label || (numeric ? 'Numeric answer' : 'Your message')}
            placeholder={numeric?.placeholder || (numeric ? 'Enter a number…' : 'Type your message…')}
            inputMode={numeric ? 'decimal' : 'text'} enterKeyHint="send" autoComplete="off" dir="auto"
            value={draft} onChange={event => setDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault();
            }} />
          <button type="submit" className="studio-chat-icon-button" aria-label="Send message"
            disabled={pending || !!limitedUntil || !draft.trim()}><Send size={18} aria-hidden="true" /></button>
        </div>
      </form>
    </section>
  );
}
