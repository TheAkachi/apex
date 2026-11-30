import { useId, useState } from 'react';
import { CheckCircle2, Coffee, Pause, Play, RotateCcw } from 'lucide-react';
import { formatStopwatch } from '../../utils/date';
import { Modal } from '../ui/Modal';
import './MarathonView.css';

export type MarathonStatus = 'idle' | 'flowing' | 'paused' | 'resting';

interface MarathonViewProps {
  status: MarathonStatus;
  flowSeconds: number;
  currentBreakSeconds: number;
  totalBreakSeconds: number;
  breakCount: number;
  label: string;
  autoSavedMinutes: number;
  onStartOrResume: () => void;
  onPause: () => void;
  onStartBreak: () => void;
  onFinishMarathon: () => void;
  onDiscardMarathon: () => void;
  onLabelChange: (label: string) => void;
}

const RING_RADIUS = 142;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function MarathonView({
  status,
  flowSeconds,
  currentBreakSeconds,
  totalBreakSeconds,
  breakCount,
  label,
  autoSavedMinutes,
  onStartOrResume,
  onPause,
  onStartBreak,
  onFinishMarathon,
  onDiscardMarathon,
  onLabelChange,
}: MarathonViewProps) {
  const gradUid = useId();
  const ringGradId = `marathon-ring-grad-${gradUid}`;

  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);

  const hasStarted = status !== 'idle' || flowSeconds > 0;
  const displayedBreakTotal = totalBreakSeconds + (status === 'resting' ? currentBreakSeconds : 0);

  return (
    <section className="hero-focus-stage" aria-label="Modo Maratona">
      <div className="hero-instrument">
        {/* Pílulas discretas de resumo da maratona no topo */}
        <div className="marathon-hero-stats">
          <span className="marathon-hero-chip">
            <span>Em fluxo:</span>
            <strong>{formatStopwatch(flowSeconds)}</strong>
          </span>
          <span className="marathon-hero-chip">
            <span>Pausas:</span>
            <strong>{breakCount}</strong>
          </span>
          <span className="marathon-hero-chip">
            <span>Descanso:</span>
            <strong>{formatStopwatch(displayedBreakTotal)}</strong>
          </span>
        </div>

        {/* Mostrador Circular Neon Central */}
        <div className="focus-ring-wrap">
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
              className={`focus-ring-progress ${status === 'resting' ? 'is-break' : ''}`}
              cx="158"
              cy="158"
              r={RING_RADIUS}
              stroke={`url(#${ringGradId})`}
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={0}
            />
          </svg>

          <div className="focus-clock-center">
            <div className={`marathon-clock-primary ${status === 'resting' ? 'is-resting' : ''}`}>
              {formatStopwatch(status === 'resting' ? currentBreakSeconds : flowSeconds)}
            </div>

            <div className={`hero-status-pill ${status === 'resting' ? 'is-break' : ''}`}>
              <span className="hero-status-dot" aria-hidden="true" />
              <span>
                {status === 'resting'
                  ? `Descansando · Fluxo ${formatStopwatch(flowSeconds)}`
                  : status === 'flowing'
                    ? 'Maratona em andamento'
                    : status === 'paused'
                      ? 'Cronômetro pausado'
                      : 'Modo Maratona · Tempo livre'}
              </span>
            </div>
          </div>
        </div>

        {/* Campo discreto do título da maratona */}
        <div className="hero-label-wrap">
          <input
            type="text"
            className="hero-label-input"
            value={label}
            onChange={(e) => onLabelChange(e.target.value)}
            placeholder="No que você está imerso agora? (opcional)"
            maxLength={60}
            aria-label="Título da maratona"
          />
          {autoSavedMinutes > 0 && (
            <div className="hero-subtle-meta">
              Progresso protegido automaticamente ({autoSavedMinutes} min salvos)
            </div>
          )}
        </div>

        {/* Controles extras da Maratona (Descansar / Concluir) quando iniciada */}
        {status !== 'idle' && (
          <div className="marathon-sub-actions">
            {(status === 'flowing' || status === 'paused') && (
              <button
                type="button"
                className="hero-blitz-pill"
                onClick={onStartBreak}
                title="Iniciar pausa de descanso crescente"
              >
                <Coffee size={14} />
                <span>Descansar</span>
              </button>
            )}
            <button
              type="button"
              className="hero-blitz-pill is-finish"
              onClick={() => setConfirmFinishOpen(true)}
              title="Concluir e salvar maratona no histórico"
            >
              <CheckCircle2 size={14} />
              <span>Concluir maratona</span>
            </button>
          </div>
        )}

        {/* Apenas Começar / Pausar + Zerar centralizados abaixo do relógio */}
        <div className="hero-primary-controls" role="toolbar" aria-label="Controles da maratona">
          {status === 'flowing' ? (
            <button type="button" className="dock-start-btn" onClick={onPause}>
              <Pause size={18} />
              <span>Pausar</span>
            </button>
          ) : (
            <button type="button" className="dock-start-btn" onClick={onStartOrResume}>
              <Play size={18} />
              <span>
                {status === 'resting'
                  ? 'Retomar fluxo'
                  : status === 'paused' || flowSeconds > 0
                    ? 'Retomar'
                    : 'Começar'}
              </span>
            </button>
          )}

          {hasStarted && (
            <button
              type="button"
              className="dock-icon-btn"
              onClick={onDiscardMarathon}
              title="Zerar cronômetro da maratona"
              aria-label="Zerar cronômetro da maratona"
            >
              <RotateCcw size={16} />
            </button>
          )}
        </div>
      </div>

      <Modal
        open={confirmFinishOpen}
        onClose={() => setConfirmFinishOpen(false)}
        title="Encerrar maratona?"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
            Tem certeza que deseja encerrar e salvar esta maratona agora?
          </p>

          <div className="marathon-stats-strip">
            <div className="marathon-stat">
              <span className="marathon-stat-label">Em fluxo</span>
              <span className="marathon-stat-val">{formatStopwatch(flowSeconds)}</span>
            </div>
            <div className="marathon-stat">
              <span className="marathon-stat-label">Pausas</span>
              <span className="marathon-stat-val">{breakCount}</span>
            </div>
            <div className="marathon-stat">
              <span className="marathon-stat-label">Descanso</span>
              <span className="marathon-stat-val">{formatStopwatch(displayedBreakTotal)}</span>
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setConfirmFinishOpen(false)}
            >
              Continuar na maratona
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setConfirmFinishOpen(false);
                onFinishMarathon();
              }}
            >
              Sim, encerrar
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
