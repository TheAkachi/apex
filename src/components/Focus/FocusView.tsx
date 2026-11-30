import { useId, useRef, useState, type FormEvent } from 'react';
import { Pause, Play, RotateCcw, Zap } from 'lucide-react';
import type { TimerPhase } from '../../types/models';
import { formatClock, formatMinutesHuman } from '../../utils/date';
import { SlidingTabs } from '../ui/SlidingTabs';
import './FocusView.css';

interface FocusViewProps {
  phase: TimerPhase;
  remainingSeconds: number;
  totalSeconds: number;
  running: boolean;
  isBlitz: boolean;
  otherPhaseRunning: boolean;
  otherPhaseRemainingSeconds: number;
  label: string;
  autoSavedMinutes: number;
  todayStudiedMinutes: number;
  dailyGoalMinutes: number;
  onPhaseChange: (phase: TimerPhase) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onLabelChange: (label: string) => void;
  onSetExactSeconds: (seconds: number) => void;
  onQuickStartAntiInertia: () => void;
}

const RING_RADIUS = 142;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function FocusView({
  phase,
  remainingSeconds,
  totalSeconds,
  running,
  isBlitz,
  otherPhaseRunning,
  otherPhaseRemainingSeconds,
  label,
  autoSavedMinutes,
  todayStudiedMinutes,
  dailyGoalMinutes,
  onPhaseChange,
  onToggleRun,
  onReset,
  onLabelChange,
  onSetExactSeconds,
  onQuickStartAntiInertia,
}: FocusViewProps) {
  const gradUid = useId();
  const ringGradId = `focus-ring-grad-${gradUid}`;

  const [editingClock, setEditingClock] = useState(false);
  const [clockMinDraft, setClockMinDraft] = useState('');
  const [clockSecDraft, setClockSecDraft] = useState('');
  const secInputRef = useRef<HTMLInputElement>(null);

  const progress =
    totalSeconds > 0
      ? Math.max(0, Math.min(1, (totalSeconds - remainingSeconds) / totalSeconds))
      : 0;
  const visualRatio = progress === 0 && !running ? 1 : 1 - progress;
  const dashOffset = RING_CIRCUMFERENCE * (1 - visualRatio);

  const openClockEditor = () => {
    if (running) return;
    const mins = Math.floor(remainingSeconds / 60);
    const secs = remainingSeconds % 60;
    setClockMinDraft(String(mins).padStart(2, '0'));
    setClockSecDraft(String(secs).padStart(2, '0'));
    setEditingClock(true);
  };

  const commitClockEditor = (e?: FormEvent) => {
    e?.preventDefault();
    const minTrim = clockMinDraft.trim();
    const secTrim = clockSecDraft.trim();

    if (!minTrim && !secTrim) {
      const fallbackMins = phase === 'study' ? 30 : 10;
      onSetExactSeconds(fallbackMins * 60);
      setEditingClock(false);
      return;
    }

    const mins = minTrim ? Math.min(240, parseInt(minTrim, 10) || 0) : 0;
    const secs = secTrim ? Math.min(59, parseInt(secTrim, 10) || 0) : 0;
    const total = mins * 60 + secs;

    if (total >= 1) {
      onSetExactSeconds(total);
    } else {
      const fallbackMins = phase === 'study' ? 30 : 10;
      onSetExactSeconds(fallbackMins * 60);
    }
    setEditingClock(false);
  };

  const otherPhaseName = phase === 'study' ? 'Descanso' : 'Atividade';

  return (
    <section className="hero-focus-stage" aria-label="Timer de atividade e descanso">
      <div className="hero-instrument">
        {/* Topo enxuto: Abas de modo + Blitz */}
        <div className="hero-mode-row">
          <SlidingTabs
            ariaLabel="Modo do cronômetro"
            value={isBlitz && phase === 'study' ? null : phase}
            onChange={(next) => {
              setEditingClock(false);
              onPhaseChange(next);
            }}
            items={[
              { value: 'study', label: 'Atividade' },
              { value: 'break', label: 'Descanso' },
            ]}
          />

          <button
            type="button"
            aria-pressed={isBlitz && phase === 'study'}
            className={`hero-blitz-pill ${isBlitz && phase === 'study' ? 'is-active' : ''}`}
            onClick={() => {
              setEditingClock(false);
              onQuickStartAntiInertia();
            }}
            title={
              isBlitz && phase === 'study'
                ? 'Clique para desativar o Modo Blitz e voltar para 30:00'
                : 'Modo Blitz: ajustar o timer para 10 minutos'
            }
          >
            <Zap size={13} />
            <span>Blitz</span>
          </button>
        </div>

        {otherPhaseRunning && (
          <button
            type="button"
            className="chip-btn active"
            style={{ padding: '5px 12px', fontSize: '0.75rem' }}
            onClick={() => onPhaseChange(phase === 'study' ? 'break' : 'study')}
          >
            <span>
              {otherPhaseName} em andamento: {formatClock(otherPhaseRemainingSeconds)}
            </span>
          </button>
        )}

        {/* Mostrador Circular Neon Central */}
        <div className={`focus-ring-wrap ${running ? 'is-running' : ''}`}>
          <svg className="focus-ring-svg" viewBox="0 0 316 316" aria-hidden="true">
            <defs>
              <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.94" />
                <stop offset="45%" stopColor="var(--accent-bright)" />
                <stop offset="100%" stopColor="var(--accent)" />
              </linearGradient>
            </defs>
            <circle className="focus-ring-track" cx="158" cy="158" r={RING_RADIUS} />
            <circle
              className={`focus-ring-progress ${phase === 'break' ? 'is-break' : ''}`}
              cx="158"
              cy="158"
              r={RING_RADIUS}
              stroke={`url(#${ringGradId})`}
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
            />
          </svg>

          <div className="focus-clock-center">
            {editingClock ? (
              <form
                className="focus-clock-edit-form"
                onSubmit={commitClockEditor}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    commitClockEditor();
                  }
                }}
              >
                <div className="focus-clock-split">
                  <input
                    type="text"
                    inputMode="numeric"
                    className="focus-clock-part"
                    value={clockMinDraft}
                    placeholder={phase === 'study' ? '30' : '10'}
                    onChange={(e) =>
                      setClockMinDraft(e.target.value.replace(/\D/g, '').slice(0, 3))
                    }
                    onKeyDown={(e) => {
                      if (e.key === ':' || e.key === 'ArrowRight') {
                        e.preventDefault();
                        secInputRef.current?.focus();
                        secInputRef.current?.select();
                      }
                    }}
                    autoFocus
                    aria-label="Minutos"
                  />
                  <span className="focus-clock-colon" aria-hidden="true">
                    :
                  </span>
                  <input
                    ref={secInputRef}
                    type="text"
                    inputMode="numeric"
                    className="focus-clock-part"
                    value={clockSecDraft}
                    placeholder="00"
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                      const num = parseInt(digits, 10);
                      setClockSecDraft(
                        digits !== '' && Number.isFinite(num) && num > 59 ? '59' : digits
                      );
                    }}
                    aria-label="Segundos"
                  />
                </div>
                <button type="submit" style={{ display: 'none' }} aria-hidden="true" />
                <span className="focus-edit-caption">Min : Seg · Enter para confirmar</span>
              </form>
            ) : (
              <button
                type="button"
                className="focus-clock-button"
                onClick={openClockEditor}
                disabled={running}
                title={running ? 'Pause para editar o tempo' : 'Clique para digitar o tempo'}
              >
                {formatClock(remainingSeconds)}
              </button>
            )}

            <div
              className={`hero-status-pill ${phase === 'break' ? 'is-break' : ''} ${
                isBlitz && phase === 'study' ? 'is-blitz' : ''
              }`}
            >
              {isBlitz && phase === 'study' ? (
                <Zap size={12} style={{ color: 'var(--accent)' }} />
              ) : (
                <span className="hero-status-dot" aria-hidden="true" />
              )}
              <span>
                {phase === 'study'
                  ? isBlitz
                    ? running
                      ? 'Modo Blitz em andamento'
                      : 'Modo Blitz · 10 min'
                    : running
                      ? 'Sessão de Foco'
                      : 'Pronto para Focar'
                  : running
                    ? 'Em Descanso'
                    : 'Pausa / Descanso'}
              </span>
            </div>
          </div>
        </div>

        {/* Campo discreto do título da sessão atual */}
        <div className="hero-label-wrap">
          <input
            type="text"
            className="hero-label-input"
            value={label}
            onChange={(e) => onLabelChange(e.target.value)}
            placeholder="No que você vai focar agora? (opcional)"
            maxLength={60}
            aria-label="Atividade atual"
          />
          <div className="hero-subtle-meta">
            {autoSavedMinutes > 0 ? (
              <span>Salvo automaticamente: {autoSavedMinutes} min nesta sessão · </span>
            ) : null}
            <span>
              {todayStudiedMinutes >= dailyGoalMinutes && dailyGoalMinutes > 0
                ? `✓ Meta diária concluída (${formatMinutesHuman(todayStudiedMinutes)} / ${formatMinutesHuman(dailyGoalMinutes)})`
                : `Meta de hoje: ${formatMinutesHuman(todayStudiedMinutes)} / ${formatMinutesHuman(dailyGoalMinutes)} (${Math.min(100, Math.round((todayStudiedMinutes / Math.max(1, dailyGoalMinutes)) * 100))}%)`}
            </span>
          </div>
        </div>

        {/* Apenas Começar / Pausar + Reiniciar centralizados abaixo do relógio */}
        <div className="hero-primary-controls" role="toolbar" aria-label="Controles do cronômetro">
          <button type="button" className="dock-start-btn" onClick={onToggleRun}>
            {running ? <Pause size={18} /> : <Play size={18} />}
            <span>{running ? 'Pausar' : 'Começar'}</span>
          </button>

          <button
            type="button"
            className="dock-icon-btn"
            onClick={onReset}
            title="Reiniciar cronômetro para 30:00"
            aria-label="Reiniciar cronômetro"
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}
