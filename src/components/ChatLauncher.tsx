import { useEffect, useLayoutEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { GripVertical, Sparkles } from 'lucide-react';
import { ChatPanel } from './ChatPanel';

type Position = { x: number; y: number };
type Drag = { id: number; pointer: Position; origin: Position; position: Position | null };
type MobileState = 'collapsed' | 'expanded' | 'chat';

const positionKey = 'nerolac.chat-launcher.position';
const mobileQuery = '(width < 768px)';

function readPosition(): Position | null {
  try {
    const saved = JSON.parse(localStorage.getItem(positionKey) ?? 'null');
    if (!Number.isFinite(saved?.x) || !Number.isFinite(saved?.y)) return null;
    // Existing saved positions use the top-left corner.
    return saved.anchor ? saved : { x: saved.x + (window.matchMedia(mobileQuery).matches ? 48 : 218), y: saved.y + 48 };
  } catch {
    return null;
  }
}

function savePosition(position: Position) {
  try {
    localStorage.setItem(positionKey, JSON.stringify({ ...position, anchor: true }));
  } catch {
    // Dragging still works when browser storage is unavailable.
  }
}

export function ChatLauncher() {
  const [position, setPosition] = useState(readPosition);
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(mobileQuery).matches);
  const [mobileState, setMobileState] = useState<MobileState>('collapsed');
  const shell = useRef<HTMLDivElement>(null);
  const prompt = useRef<HTMLButtonElement>(null);
  const promptId = useId();
  const panelId = useId();
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const media = window.matchMedia(mobileQuery);
    const updateBreakpoint = () => {
      drag.current = null;
      setDragging(false);
      setIsMobile(media.matches);
      if (!media.matches) setMobileState('collapsed');
      else setDesktopOpen(false);
    };
    updateBreakpoint();
    media.addEventListener('change', updateBreakpoint);
    return () => media.removeEventListener('change', updateBreakpoint);
  }, []);

  useLayoutEffect(() => {
    if (!isMobile) return;
    const viewport = window.visualViewport;
    const element = shell.current;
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
      for (const part of ['left', 'top', 'width', 'height']) element?.style.removeProperty(`--chat-viewport-${part}`);
    };
  }, [isMobile]);

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;

    const { right, bottom } = (shell.current ?? event.currentTarget).getBoundingClientRect();
    suppressClick.current = false;
    drag.current = {
      id: event.pointerId,
      pointer: { x: event.clientX, y: event.clientY },
      origin: { x: right, y: bottom },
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
      const { right, bottom } = (shell.current ?? event.currentTarget).getBoundingClientRect();
      setPosition({ x: right, y: bottom });
      savePosition({ x: right, y: bottom });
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
      setDesktopOpen(false);
      if (mobileState === 'chat') setMobileState('expanded');
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;

    event.preventDefault();
    const { right, bottom, width, height } = (shell.current ?? event.currentTarget).getBoundingClientRect();
    const viewport = isMobile ? window.visualViewport : null;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    const maxX = left + (viewport?.width ?? document.documentElement.clientWidth) - 8;
    const maxY = top + (viewport?.height ?? window.innerHeight) - 8;
    const x = right + (event.key === 'ArrowLeft' ? -20 : event.key === 'ArrowRight' ? 20 : 0);
    const y = bottom + (event.key === 'ArrowUp' ? -20 : event.key === 'ArrowDown' ? 20 : 0);
    const next = {
      x: Math.max(left + width + 8, Math.min(x, maxX)),
      y: Math.max(top + height + 8, Math.min(y, maxY)),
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

  const expanded = mobileState !== 'collapsed';
  const chatOpen = isMobile ? mobileState === 'chat' : desktopOpen;
  function closeChat() {
    if (isMobile) setMobileState('expanded');
    else setDesktopOpen(false);
    requestAnimationFrame(() => {
      if (!prompt.current?.closest('[inert]')) prompt.current?.focus({ preventScroll: true });
    });
  }
  const showChat = () => {
    if (isMobile) setMobileState('chat');
    else setDesktopOpen(true);
  };
  const toggleLauncher = () => setMobileState(value => value === 'collapsed' ? 'expanded' : 'collapsed');

  return (
    <div
      ref={shell}
      className={`studio-chat-launcher${isMobile ? ' studio-chat-launcher-mobile' : ''}`}
      data-state={chatOpen ? 'chat' : !isMobile || expanded ? 'expanded' : 'collapsed'}
      data-dragging={dragging || undefined}
      style={position ? {
        '--chat-anchor-x': `${position.x}px`,
        '--chat-anchor-y': `${position.y}px`,
      } as CSSProperties : undefined}
    >
      <div className="studio-chat-launcher-content" inert={chatOpen}>
        <button
          ref={prompt}
          id={promptId}
          className="studio-chat-prompt"
          type="button"
          inert={isMobile && !expanded}
          aria-controls={panelId}
          aria-expanded={chatOpen}
          aria-description={!isMobile ? 'Drag or use the arrow keys to move the chat launcher.' : undefined}
          {...dragHandlers}
          onPointerUp={event => finishDrag(event, showChat)}
          onClick={event => {
            if (event.detail === 0 || !suppressClick.current) showChat();
          }}
        >
          <Sparkles size={19} aria-hidden="true" />
          <span>Ask me anything...</span>
          {!isMobile && <GripVertical size={17} aria-hidden="true" />}
        </button>
        {isMobile && (
          <button
            className="studio-chat-grip"
            type="button"
            aria-label={expanded ? 'Collapse chat launcher' : 'Expand chat launcher'}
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
        )}
      </div>
      <ChatPanel id={panelId} open={chatOpen} onClose={closeChat} />
    </div>
  );
}
