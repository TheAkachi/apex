import type { AccentPaletteId, TimerPhase } from '../types/models';
import { formatClock, formatStopwatch } from '../utils/date';

export type PipPhase = TimerPhase | 'marathon' | 'marathon-break';

export interface PipTimerState {
  phase: PipPhase;
  remainingSeconds: number;
  totalSeconds: number;
  running: boolean;
  label: string;
  palette?: AccentPaletteId;
}

export interface PipTimerCallbacks {
  onToggleRun: () => void;
  onSwitchPhase: () => void;
  onClose: () => void;
}

interface PaletteColors {
  accent: string;
  accentBright: string;
  onAccent: string;
  accentSoft: string;
}

export const PIP_PALETTES: Record<AccentPaletteId, PaletteColors> = {
  white: {
    accent: '#f9f9fb',
    accentBright: '#ffffff',
    onAccent: '#060609',
    accentSoft: 'rgba(249, 249, 251, 0.14)',
  },
  orange: {
    accent: '#e85002',
    accentBright: '#ff6b1a',
    onAccent: '#ffffff',
    accentSoft: 'rgba(232, 80, 2, 0.18)',
  },
  violet: {
    accent: '#a78bfa',
    accentBright: '#c4b5fd',
    onAccent: '#0d081c',
    accentSoft: 'rgba(167, 139, 250, 0.18)',
  },
  blue: {
    accent: '#60a5fa',
    accentBright: '#93c5fd',
    onAccent: '#071324',
    accentSoft: 'rgba(96, 165, 250, 0.18)',
  },
  teal: {
    accent: '#2dd4bf',
    accentBright: '#5eead4',
    onAccent: '#051b18',
    accentSoft: 'rgba(45, 212, 191, 0.18)',
  },
  lime: {
    accent: '#a3e635',
    accentBright: '#bef264',
    onAccent: '#0e1a04',
    accentSoft: 'rgba(163, 230, 53, 0.18)',
  },
  rose: {
    accent: '#fb7185',
    accentBright: '#fda4af',
    onAccent: '#1f060b',
    accentSoft: 'rgba(251, 113, 133, 0.18)',
  },
  amber: {
    accent: '#f2c879',
    accentBright: '#fde68a',
    onAccent: '#1c1304',
    accentSoft: 'rgba(242, 200, 121, 0.18)',
  },
};

function resolveLivePalette(palette?: AccentPaletteId): PaletteColors {
  const activeAttr =
    (typeof document !== 'undefined'
      ? (document.documentElement.dataset.palette as AccentPaletteId | undefined)
      : undefined) ||
    palette ||
    'white';

  const base = PIP_PALETTES[activeAttr] ?? PIP_PALETTES.white;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const computed = window.getComputedStyle(document.documentElement);
    const liveAccent = computed.getPropertyValue('--accent').trim();
    const liveBright = computed.getPropertyValue('--accent-bright').trim();
    const liveOnAccent = computed.getPropertyValue('--on-accent').trim();
    if (liveAccent) {
      return {
        accent: liveAccent,
        accentBright: liveBright || base.accentBright,
        onAccent: liveOnAccent || base.onAccent,
        accentSoft: base.accentSoft,
      };
    }
  }

  return base;
}

interface DocumentPiP {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
  window: Window | null;
}

function getDocumentPiP(): DocumentPiP | null {
  const w = window as unknown as { documentPictureInPicture?: DocumentPiP };
  return w.documentPictureInPicture ?? null;
}

const PIP_RING_R = 76;
const PIP_RING_C = 2 * Math.PI * PIP_RING_R;

/**
 * Controlador de Timer Flutuante Circular e Transparente (Desktop & Mobile).
 */
class PipTimerController {
  private pipWindow: Window | null = null;
  private callbacks: PipTimerCallbacks | null = null;

  isSupported(): boolean {
    return true;
  }

  isOpen(): boolean {
    return this.pipWindow !== null && !this.pipWindow.closed;
  }

  async open(state: PipTimerState, callbacks: PipTimerCallbacks): Promise<boolean> {
    this.callbacks = callbacks;

    if (this.isOpen()) {
      this.update(state);
      return true;
    }

    const docPiP = getDocumentPiP();
    if (docPiP) {
      try {
        const win = await docPiP.requestWindow({ width: 204, height: 204 });
        this.pipWindow = win;
        this.mountDocumentPiP(win, state);
        return true;
      } catch {
        // Segue usando o widget flutuante circular in-app (desktop & mobile)
      }
    }

    return true;
  }

  update(state: PipTimerState): void {
    const paletteColors = resolveLivePalette(state.palette);

    if (this.pipWindow && !this.pipWindow.closed) {
      const doc = this.pipWindow.document;
      const rootStyle = doc.documentElement.style;
      rootStyle.setProperty('--pip-accent', paletteColors.accent);
      rootStyle.setProperty('--pip-accent-bright', paletteColors.accentBright);
      rootStyle.setProperty('--pip-on-accent', paletteColors.onAccent);
      rootStyle.setProperty('--pip-accent-soft', paletteColors.accentSoft);

      const clockEl = doc.getElementById('pip-clock');
      const phaseEl = doc.getElementById('pip-phase');
      const toggleEl = doc.getElementById('pip-toggle');
      const ringEl = doc.getElementById('pip-ring-progress');

      const isMarathon = state.phase === 'marathon' || state.phase === 'marathon-break';
      const isBreakLike = state.phase === 'break' || state.phase === 'marathon-break';

      if (clockEl) {
        clockEl.textContent = isMarathon
          ? formatStopwatch(state.remainingSeconds)
          : formatClock(state.remainingSeconds);
      }
      if (phaseEl) {
        phaseEl.textContent =
          state.phase === 'marathon'
            ? 'MARATONA'
            : state.phase === 'marathon-break'
              ? 'PAUSA'
              : state.phase === 'study'
                ? 'FOCO'
                : 'DESCANSO';
        phaseEl.setAttribute('data-phase', isBreakLike ? 'break' : 'study');
      }
      if (toggleEl) {
        if (state.phase === 'marathon-break') {
          toggleEl.textContent = 'Retomar';
        } else {
          toggleEl.textContent = state.running ? 'Pausar' : 'Iniciar';
        }
      }
      if (ringEl) {
        let ratio = 1;
        if (!isMarathon && state.totalSeconds > 0) {
          const progress = Math.max(
            0,
            Math.min(1, (state.totalSeconds - state.remainingSeconds) / state.totalSeconds)
          );
          ratio = progress === 0 && !state.running ? 1 : 1 - progress;
        }
        ringEl.style.strokeDashoffset = `${PIP_RING_C * (1 - ratio)}`;
        ringEl.setAttribute('data-phase', isBreakLike ? 'break' : 'study');
      }
    }
  }

  close(): void {
    if (this.pipWindow && !this.pipWindow.closed) {
      this.pipWindow.close();
      this.pipWindow = null;
    }
  }

  private mountDocumentPiP(win: Window, state: PipTimerState): void {
    const doc = win.document;
    doc.title = 'Apex';

    const style = doc.createElement('style');
    style.textContent = `
      :root {
        --pip-accent: #f9f9fb;
        --pip-accent-bright: #ffffff;
        --pip-on-accent: #060609;
        --pip-accent-soft: rgba(249, 249, 251, 0.14);
      }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 100%; height: 100%;
        background: #040408;
        color: #f9f9fb;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        overflow: hidden;
        user-select: none;
        display: grid;
        place-items: center;
      }
      .orb {
        position: relative;
        width: 176px;
        height: 176px;
        border-radius: 50%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        background: radial-gradient(circle at 50% 35%, var(--pip-accent-soft), rgba(10, 11, 18, 0.42) 72%);
        backdrop-filter: blur(16px);
        opacity: 0.76;
        transition: opacity 200ms ease, transform 200ms ease;
      }
      body:hover .orb {
        opacity: 1;
      }
      .ring-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        transform: rotate(-90deg);
        pointer-events: none;
      }
      .ring-track {
        fill: none;
        stroke: rgba(255, 255, 255, 0.12);
        stroke-width: 5.5;
      }
      .ring-progress {
        fill: none;
        stroke: var(--pip-accent);
        stroke-width: 6;
        stroke-linecap: round;
        filter: drop-shadow(0 0 6px var(--pip-accent-soft));
        transition: stroke-dashoffset 250ms linear, stroke 200ms ease;
      }
      .ring-progress[data-phase="break"] {
        stroke: #d9c3ab;
      }
      .phase {
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.16em;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--pip-accent-soft);
        color: var(--pip-accent-bright);
      }
      .phase[data-phase="break"] {
        background: rgba(217, 195, 171, 0.14);
        color: #d9c3ab;
      }
      .clock {
        font-size: 34px;
        font-weight: 700;
        letter-spacing: -0.04em;
        font-variant-numeric: tabular-nums;
        text-align: center;
        line-height: 1;
        color: #ffffff;
      }
      .actions {
        display: flex;
        align-items: center;
        gap: 5px;
        margin-top: 2px;
      }
      button {
        height: 24px;
        padding: 0 10px;
        border-radius: 999px;
        font: inherit;
        font-size: 10.5px;
        font-weight: 600;
        cursor: pointer;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(18, 19, 28, 0.72);
        color: #f9f9fb;
        transition: filter 150ms ease;
      }
      button.primary {
        background: var(--pip-accent);
        color: var(--pip-on-accent);
        border-color: var(--pip-accent);
      }
      button:hover { filter: brightness(1.08); }
    `;
    doc.head.appendChild(style);

    doc.body.innerHTML = `
      <div class="orb">
        <svg class="ring-svg" viewBox="0 0 176 176" aria-hidden="true">
          <circle class="ring-track" cx="88" cy="88" r="${PIP_RING_R}" />
          <circle
            id="pip-ring-progress"
            class="ring-progress"
            cx="88"
            cy="88"
            r="${PIP_RING_R}"
            stroke-dasharray="${PIP_RING_C}"
            stroke-dashoffset="0"
          />
        </svg>
        <span id="pip-phase" class="phase"></span>
        <div id="pip-clock" class="clock"></div>
        <div class="actions">
          <button id="pip-toggle" class="primary"></button>
          <button id="pip-switch">Trocar</button>
        </div>
      </div>
    `;

    doc.getElementById('pip-toggle')?.addEventListener('click', () => {
      this.callbacks?.onToggleRun();
    });
    doc.getElementById('pip-switch')?.addEventListener('click', () => {
      this.callbacks?.onSwitchPhase();
    });

    win.addEventListener('pagehide', () => {
      this.pipWindow = null;
      this.callbacks?.onClose();
    });

    this.update(state);
  }
}

export const pipTimer = new PipTimerController();
