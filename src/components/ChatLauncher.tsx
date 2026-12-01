import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { GripVertical, Sparkles } from 'lucide-react';

type Position = { x: number; y: number };
type Drag = { id: number; pointer: Position; origin: Position; position: Position | null };

const positionKey = 'nerolac.chat-launcher.position';
const unavailableMessage = 'Chat is unavailable';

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
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;

    const { left, top } = event.currentTarget.getBoundingClientRect();
    suppressClick.current = false;
    drag.current = {
      id: event.pointerId,
      pointer: { x: event.clientX, y: event.clientY },
      origin: { x: left, y: top },
      position: null,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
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

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;

    drag.current = null;
    if (current.position) {
      const { left, top } = event.currentTarget.getBoundingClientRect();
      setPosition({ x: left, y: top });
      savePosition({ x: left, y: top });
      setDragging(false);
    }
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape') setShowStatus(false);
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;

    event.preventDefault();
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const x = left + (event.key === 'ArrowLeft' ? -20 : event.key === 'ArrowRight' ? 20 : 0);
    const y = top + (event.key === 'ArrowUp' ? -20 : event.key === 'ArrowDown' ? 20 : 0);
    const next = {
      x: Math.max(8, Math.min(x, document.documentElement.clientWidth - width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
    };
    setPosition(next);
    savePosition(next);
  }

  return (
    <>
      <button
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
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        onKeyDown={handleKey}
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
