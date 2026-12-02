import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { GripVertical, Sparkles } from 'lucide-react';

type Position = { x: number; y: number };
type Drag = { id: number; pointer: Position; origin: Position; position: Position | null };
type MobileState = 'collapsed' | 'expanded' | 'chat';

const positionKey = 'nerolac.chat-launcher.position';
const unavailableMessage = 'Chat is unavailable';
const mobileQuery = '(width < 768px)';

function readPosition(): Position | null {
  try {
    const saved = JSON.parse(localStorage.getItem(positionKey) ?? 'null');
    return Number.isFinite(saved?.x) && Number.isFinite(saved?.y) ? saved : null;
  } catch {
    return null;
  }
}

function savePosition(position: Position) {
  try {
    localStorage.setItem(positionKey, JSON.stringify(position));
  } catch {
    // Dragging still works when browser storage is unavailable.
  }
}

export function ChatLauncher() {
  const [position, setPosition] = useState(readPosition);
  const [showStatus, setShowStatus] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(mobileQuery).matches);
  const [mobileState, setMobileState] = useState<MobileState>('collapsed');
  const mobileLauncher = useRef<HTMLDivElement>(null);
  const promptId = useId();
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const media = window.matchMedia(mobileQuery);
    const updateBreakpoint = () => {
      drag.current = null;
      setDragging(false);
      setIsMobile(media.matches);
      if (!media.matches) setMobileState('collapsed');
    };
    updateBreakpoint();
    media.addEventListener('change', updateBreakpoint);
    return () => media.removeEventListener('change', updateBreakpoint);
  }, []);

  useEffect(() => {
    if (!isMobile) return;
    const viewport = window.visualViewport;
    const element = mobileLauncher.current;
    const updateViewport = () => {
      if (!viewport || !element) return;
      element.style.setProperty('--chat-viewport-left', `${viewport.offsetLeft}px`);
      element.style.setProperty('--chat-viewport-top', `${viewport.offsetTop}px`);
      element.style.setProperty('--chat-viewport-width', `${viewport.width}px`);
      element.style.setProperty('--chat-viewport-height', `${viewport.height}px`);
    };
    updateViewport();
    viewport?.addEventListener('resize', updateViewport);
    viewport?.addEventListener('scroll', updateViewport);
    return () => {
      viewport?.removeEventListener('resize', updateViewport);
      viewport?.removeEventListener('scroll', updateViewport);
    };
  }, [isMobile]);

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;

    const { left, top } = (mobileLauncher.current ?? event.currentTarget).getBoundingClientRect();
    suppressClick.current = false;
    drag.current = {
      id: event.pointerId,
      pointer: { x: event.clientX, y: event.clientY },
      origin: { x: left, y: top },
      position: null,
    };
    // Mobile touch already captures to the pressed button.
    if (!isMobile || event.pointerType === 'mouse') {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;

    const x = event.clientX - current.pointer.x;
    const y = event.clientY - current.pointer.y;
    if (!current.position) {
      if (Math.hypot(x, y) < 6) return;
      suppressClick.current = true;
      setShowStatus(false);
      setDragging(true);
    }
    current.position = { x: current.origin.x + x, y: current.origin.y + y };
    setPosition(current.position);
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>, onTap?: () => void) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;

    drag.current = null;
    if (current.position) {
      const { left, top } = (mobileLauncher.current ?? event.currentTarget).getBoundingClientRect();
      setPosition({ x: left, y: top });
      savePosition({ x: left, y: top });
      setDragging(false);
    } else if (onTap && event.pointerType === 'touch') {
      const distance = Math.hypot(event.clientX - current.pointer.x, event.clientY - current.pointer.y);
      // Handle the touch once, even if the browser also sends a click.
      suppressClick.current = true;
      if (distance < 6) onTap();
    }
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape') {
      setShowStatus(false);
      if (mobileState === 'chat') setMobileState('expanded');
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;

    event.preventDefault();
    const { left, top, width, height } = (mobileLauncher.current ?? event.currentTarget).getBoundingClientRect();
    const x = left + (event.key === 'ArrowLeft' ? -20 : event.key === 'ArrowRight' ? 20 : 0);
    const y = top + (event.key === 'ArrowUp' ? -20 : event.key === 'ArrowDown' ? 20 : 0);
    const next = {
      x: Math.max(8, Math.min(x, document.documentElement.clientWidth - width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
    };
    setPosition(next);
    savePosition(next);
  }

  const dragHandlers = {
    onPointerDown: startDrag,
    onPointerMove: moveDrag,
    onPointerUp: finishDrag,
    onPointerCancel: finishDrag,
    onLostPointerCapture: finishDrag,
    onKeyDown: handleKey,
  };

  if (isMobile) {
    const expanded = mobileState !== 'collapsed';
    const chatOpen = mobileState === 'chat';
    const toggleChat = () => setMobileState(chatOpen ? 'expanded' : 'chat');
    const toggleLauncher = () => {
      if (!chatOpen) setMobileState(expanded ? 'collapsed' : 'expanded');
    };
    return (
      <>
        <div
          key="mobile"
          ref={mobileLauncher}
          className="studio-chat-launcher studio-chat-launcher-mobile"
          data-expanded={expanded || undefined}
          data-dragging={dragging || undefined}
          style={position ? {
            '--launcher-right': `calc(100% - ${position.x}px - var(--launcher-width))`,
            '--launcher-y': `${position.y}px`,
          } as CSSProperties : undefined}
        >
          <button
            id={promptId}
            className="studio-chat-prompt"
            type="button"
            inert={!expanded}
            aria-label={chatOpen ? 'Close chat' : undefined}
            {...dragHandlers}
            onPointerUp={event => finishDrag(event, toggleChat)}
            onClick={event => {
              if (event.detail === 0 || !suppressClick.current) toggleChat();
            }}
          >
            <Sparkles size={19} aria-hidden="true" />
            <span>{chatOpen ? unavailableMessage : 'Ask me anything...'}</span>
          </button>
          <button
            className="studio-chat-grip"
            type="button"
            aria-label={chatOpen ? 'Move chat launcher' : expanded ? 'Collapse chat launcher' : 'Expand chat launcher'}
            aria-description="Drag or use the arrow keys to move the chat launcher."
            aria-controls={promptId}
            aria-expanded={expanded}
            {...dragHandlers}
            onPointerUp={event => finishDrag(event, toggleLauncher)}
            onClick={event => {
              if (event.detail === 0 || !suppressClick.current) toggleLauncher();
            }}
          >
            <GripVertical size={17} aria-hidden="true" />
          </button>
        </div>
        <span className="sr-only" role="status">{chatOpen ? unavailableMessage : ''}</span>
      </>
    );
  }

  return (
    <>
      <button
        key="desktop"
        className="studio-chat-launcher"
        type="button"
        aria-label="Ask me anything..."
        aria-description="Drag or use the arrow keys to move the chat launcher."
        data-dragging={dragging || undefined}
        style={position ? {
          left: `clamp(8px, ${position.x}px, 100% - var(--launcher-width) - 8px)`,
          top: `clamp(8px, ${position.y}px, 100dvh - var(--launcher-height) - 8px)`,
          right: 'auto',
          bottom: 'auto',
        } : undefined}
        {...dragHandlers}
        onClick={event => {
          if (event.detail === 0 || !suppressClick.current) setShowStatus(value => !value);
        }}
      >
        <Sparkles size={19} aria-hidden="true" />
        <span aria-hidden="true">{showStatus ? unavailableMessage : 'Ask me anything...'}</span>
        <GripVertical size={17} aria-hidden="true" />
      </button>
      <span className="sr-only" role="status">{showStatus ? unavailableMessage : ''}</span>
    </>
  );
}
