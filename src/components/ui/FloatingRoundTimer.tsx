import { useRef, useState, type PointerEvent } from 'react';
import { ArrowLeftRight, Pause, Play, X } from 'lucide-react';
import type { PipPhase } from '../../services/pipTimer';
import { formatClock, formatStopwatch } from '../../utils/date';

interface FloatingRoundTimerProps {
  open: boolean;
  phase: PipPhase;
  remainingSeconds: number;
  totalSeconds: number;
  running: boolean;
  onToggleRun: () => void;
  onSwitchPhase: () => void;
  onClose: () => void;
}

const ORB_R = 68;
const ORB_C = 2 * Math.PI * ORB_R;

export function FloatingRoundTimer({
  open,
  phase,
  remainingSeconds,
  totalSeconds,
  running,
  onToggleRun,
  onSwitchPhase,
  onClose,
}: FloatingRoundTimerProps) {
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 24, y: 24 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    dragging: boolean;
  } | null>(null);

  if (!open) return null;

  const isMarathon = phase === 'marathon' || phase === 'marathon-break';
  const isBreakLike = phase === 'break' || phase === 'marathon-break';

  let ratio = 1;
  if (!isMarathon && totalSeconds > 0) {
    const progress = Math.max(0, Math.min(1, (totalSeconds - remainingSeconds) / totalSeconds));
    ratio = progress === 0 && !running ? 1 : 1 - progress;
  }
  const dashOffset = ORB_C * (1 - ratio);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      dragging: true,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current?.dragging) return;
    const dx = dragRef.current.startX - e.clientX;
    const dy = dragRef.current.startY - e.clientY;
    setPos({
      x: Math.max(12, Math.min(window.innerWidth - 172, dragRef.current.origX + dx)),
      y: Math.max(12, Math.min(window.innerHeight - 172, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    if (dragRef.current) {
      dragRef.current.dragging = false;
    }
  };

  const phaseLabel =
    phase === 'marathon'
      ? 'MARATONA'
      : phase === 'marathon-break'
        ? 'PAUSA'
        : phase === 'study'
          ? 'FOCO'
          : 'DESCANSO';

  return (
    <div
      className={`floating-round-orb ${running ? 'is-running' : ''} ${
        isBreakLike ? 'is-break' : ''
      }`}
      style={{ right: `${pos.x}px`, bottom: `${pos.y}px` }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      role="region"
      aria-label="Cronômetro flutuante circular"
    >
      <svg className="floating-orb-svg" viewBox="0 0 156 156" aria-hidden="true">
        <circle className="floating-orb-track" cx="78" cy="78" r={ORB_R} />
        <circle
          className={`floating-orb-progress ${isBreakLike ? 'is-break' : ''}`}
          cx="78"
          cy="78"
          r={ORB_R}
          strokeDasharray={ORB_C}
          strokeDashoffset={dashOffset}
        />
      </svg>

      <button
        type="button"
        className="floating-orb-close"
        onClick={onClose}
        title="Fechar timer flutuante"
        aria-label="Fechar timer flutuante"
      >
        <X size={11} />
      </button>

      <span className="floating-orb-phase">{phaseLabel}</span>

      <div className="floating-orb-clock">
        {isMarathon ? formatStopwatch(remainingSeconds) : formatClock(remainingSeconds)}
      </div>

      <div className="floating-orb-actions">
        <button
          type="button"
          className="floating-orb-btn primary"
          onClick={onToggleRun}
          title={running ? 'Pausar' : 'Iniciar'}
          aria-label={running ? 'Pausar' : 'Iniciar'}
        >
          {running ? <Pause size={12} /> : <Play size={12} />}
        </button>
        <button
          type="button"
          className="floating-orb-btn"
          onClick={onSwitchPhase}
          title="Alternar modo"
          aria-label="Alternar modo"
        >
          <ArrowLeftRight size={11} />
        </button>
      </div>
    </div>
  );
}
