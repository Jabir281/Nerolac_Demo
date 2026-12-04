import { useLayoutEffect, useRef, type FormEvent } from 'react';
import { Minus, Send, Sparkles } from 'lucide-react';
import './chat.css';

const unavailableMessage = 'Live chat is temporarily unavailable. Please try again later.';

export function ChatPanel({ id, open, onClose }: { id: string; open: boolean; onClose: () => void }) {
  const minimise = useRef<HTMLButtonElement>(null);
  const transcript = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    scrollToLatest();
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

  function scrollToLatest() {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    // The live backend is intentionally not wired up yet.
    event.preventDefault();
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
      >
        <p className="studio-chat-bubble">Hi! Ask me about Nerolac colours, paint or dealers.</p>
      </div>
      <p id={`${id}-status`} className="studio-chat-notice studio-chat-error" role="status">{unavailableMessage}</p>
      <form className="studio-chat-form" onSubmit={submit}>
        <div>
          <input id={`${id}-message`} aria-label="Your message" aria-describedby={`${id}-status`}
            placeholder="Type your message..." enterKeyHint="send" autoComplete="off" dir="auto" />
          <button type="submit" className="studio-chat-icon-button" aria-label="Send message">
            <Send size={18} aria-hidden="true" />
          </button>
        </div>
      </form>
    </section>
  );
}
