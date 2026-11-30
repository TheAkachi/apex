import type { AmbientSoundId } from '../types/models';

export interface SoundOptionMeta {
  id: AmbientSoundId;
  title: string;
  subtitle: string;
  category: 'music' | 'nature' | 'noise';
}

export const AMBIENT_SOUND_OPTIONS: SoundOptionMeta[] = [
  {
    id: 'lofi-beats',
    title: 'Lofi Study Chord',
    subtitle: 'Acordes quentes de piano elétrico + textura de vinil',
    category: 'music',
  },
  {
    id: 'synthwave',
    title: 'Cyber Synth Pad',
    subtitle: 'Ambiente espacial analógico para foco noturno',
    category: 'music',
  },
  {
    id: 'rain',
    title: 'Chuva na Janela',
    subtitle: 'Chuva contínua com gotas suaves ao fundo',
    category: 'nature',
  },
  {
    id: 'fire',
    title: 'Lareira Aconchegante',
    subtitle: 'Calor grave com estalos suaves de lenha',
    category: 'nature',
  },
  {
    id: 'ocean',
    title: 'Ondas do Mar',
    subtitle: 'Maré calma indo e voltando em ciclo lento',
    category: 'nature',
  },
  {
    id: 'brown',
    title: 'Ruído Marrom',
    subtitle: 'Grave e envolvente — bloqueia ruídos externos',
    category: 'noise',
  },
  {
    id: 'pink',
    title: 'Ruído Rosa',
    subtitle: 'Suave como brisa constante em folhagens',
    category: 'noise',
  },
  {
    id: 'alpha',
    title: 'Binaural Alpha (10 Hz)',
    subtitle: 'Harmônico de baixa frequência para estado de fluxo',
    category: 'noise',
  },
];

/**
 * Estúdio de Áudio Ambiente via Web Audio API (100% offline, 0 KB de arquivos externos).
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private cleanupNodes: (() => void) | null = null;
  private active = false;
  private volume = 0.35;
  private currentSound: AmbientSoundId = 'rain';

  // Segunda camada independente de mixagem (Chuva Suave sobre Lofi / Synthwave / YouTube / Spotify)
  private rainLayerGain: GainNode | null = null;
  private rainLayerSource: AudioBufferSourceNode | null = null;
  private rainLayerActive = false;
  private rainLayerVolume = 0.25;

  start(volume = this.volume, soundId: AmbientSoundId = this.currentSound): void {
    this.volume = Math.max(0, Math.min(1, volume));
    const soundChanged = soundId !== this.currentSound;
    this.currentSound = soundId;

    if (this.active && !soundChanged) {
      this.setVolume(this.volume);
      return;
    }

    if (this.active && soundChanged) {
      this.stopImmediate();
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = this.ctx ?? new AudioCtx();
    this.ctx = ctx;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, this.volume * 0.55),
      ctx.currentTime + 0.35
    );
    masterGain.connect(ctx.destination);

    this.masterGain = masterGain;
    this.cleanupNodes = this.buildSoundGraph(ctx, masterGain, soundId);
    this.active = true;
  }

  setSound(soundId: AmbientSoundId): void {
    if (this.currentSound === soundId && !this.active) return;
    this.currentSound = soundId;
    if (this.active) {
      this.start(this.volume, soundId);
    }
  }

  getSound(): AmbientSoundId {
    return this.currentSound;
  }

  private createLoopedNoiseBuffer(
    ctx: AudioContext,
    seconds: number,
    mode: 'brown' | 'pink' | 'rain' | 'fire'
  ): AudioBuffer {
    const bufferSize = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (mode === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.8;
      }
    } else if (mode === 'pink' || mode === 'rain') {
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        let sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;

        if (mode === 'rain' && Math.random() < 0.0018) {
          // Gotas suaves de chuva
          sample += (Math.random() * 2 - 1) * 0.42;
        }
        data[i] = sample;
      }
    } else {
      // Lareira: base grave quente + estalos esparsos suaves
      let lastOut = 0;
      let crackleEnv = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.03 * white) / 1.03;
        if (Math.random() < 0.00075) {
          crackleEnv = 0.55 + Math.random() * 0.45;
        }
        crackleEnv *= 0.985;
        data[i] = lastOut * 2.1 + white * crackleEnv * 0.45;
      }
    }

    const fadeSamples = Math.floor(ctx.sampleRate * 0.06);
    for (let i = 0; i < fadeSamples; i++) {
      const ratio = i / fadeSamples;
      data[i] *= ratio;
      data[bufferSize - 1 - i] *= ratio;
    }

    return buffer;
  }

  private buildSoundGraph(
    ctx: AudioContext,
    destination: AudioNode,
    soundId: AmbientSoundId
  ): () => void {
    const disposables: { stop?: () => void; disconnect: () => void }[] = [];
    let intervalId: number | null = null;

    if (soundId === 'brown' || soundId === 'pink' || soundId === 'rain' || soundId === 'fire') {
      const buffer = this.createLoopedNoiseBuffer(ctx, 5, soundId);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      if (soundId === 'brown') {
        filter.type = 'lowpass';
        filter.frequency.value = 420;
      } else if (soundId === 'pink') {
        filter.type = 'lowpass';
        filter.frequency.value = 1150;
      } else if (soundId === 'rain') {
        filter.type = 'bandpass';
        filter.frequency.value = 1100;
        filter.Q.value = 0.55;
      } else {
        filter.type = 'lowpass';
        filter.frequency.value = 780;
      }

      source.connect(filter);
      filter.connect(destination);
      source.start();
      disposables.push(source, filter);
    } else if (soundId === 'ocean') {
      const buffer = this.createLoopedNoiseBuffer(ctx, 6, 'brown');
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;

      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.45;

      // LFO lento simulando o ciclo das ondas (0.14 Hz ~ 7 segundos por onda)
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14;

      const lfoFilterDepth = ctx.createGain();
      lfoFilterDepth.gain.value = 260;

      const lfoGainDepth = ctx.createGain();
      lfoGainDepth.gain.value = 0.32;

      lfo.connect(lfoFilterDepth);
      lfoFilterDepth.connect(filter.frequency);

      lfo.connect(lfoGainDepth);
      lfoGainDepth.connect(waveGain.gain);

      source.connect(filter);
      filter.connect(waveGain);
      waveGain.connect(destination);

      source.start();
      lfo.start();
      disposables.push(source, lfo, filter, waveGain, lfoFilterDepth, lfoGainDepth);
    } else if (soundId === 'alpha') {
      // Drone harmônico suave (200 Hz + 210 Hz = pulso Alpha de 10 Hz + sub 100 Hz)
      const freqs = [100, 200, 210, 300];
      const gains = [0.22, 0.28, 0.28, 0.1];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = gains[idx];
        osc.connect(g);
        g.connect(destination);
        osc.start();
        disposables.push(osc, g);
      });
    } else if (soundId === 'synthwave') {
      // Pad analógico quente com filtro lento e detune estéreo
      const chord = [110, 164.81, 220, 261.63, 329.63]; // Am7
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 540;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.09;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 240;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      filter.connect(destination);
      disposables.push(lfo, lfoGain, filter);

      chord.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = f;
        osc.detune.value = (idx - 2) * 6;
        const g = ctx.createGain();
        g.gain.value = 0.085;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        disposables.push(osc, g);
      });
    } else if (soundId === 'lofi-beats') {
      // Textura de vinil suave + progressão de acordes Rhodes Lofi (Dm9 -> G13 -> Cmaj9 -> A7alt)
      const vinylBuf = this.createLoopedNoiseBuffer(ctx, 4, 'fire');
      const vinylSrc = ctx.createBufferSource();
      vinylSrc.buffer = vinylBuf;
      vinylSrc.loop = true;
      const vinylFilter = ctx.createBiquadFilter();
      vinylFilter.type = 'bandpass';
      vinylFilter.frequency.value = 950;
      const vinylGain = ctx.createGain();
      vinylGain.gain.value = 0.16;
      vinylSrc.connect(vinylFilter);
      vinylFilter.connect(vinylGain);
      vinylGain.connect(destination);
      vinylSrc.start();
      disposables.push(vinylSrc, vinylFilter, vinylGain);

      const chords = [
        [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
        [98.0, 174.61, 246.94, 293.66, 329.63], // G13
        [130.81, 164.81, 196.0, 246.94, 293.66], // Cmaj9
        [110.0, 164.81, 196.0, 261.63, 311.13], // A7#9
      ];

      let chordIdx = 0;
      const oscs: OscillatorNode[] = [];

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      filter.connect(destination);
      disposables.push(filter);

      // Vibrato lento de fita cassete (wow/flutter)
      const wow = ctx.createOscillator();
      wow.frequency.value = 0.55;
      const wowGain = ctx.createGain();
      wowGain.gain.value = 4.5;
      wow.connect(wowGain);
      wow.start();
      disposables.push(wow, wowGain);

      chords[0].forEach((freq) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        wowGain.connect(osc.detune);
        const g = ctx.createGain();
        g.gain.value = 0.11;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        oscs.push(osc);
        disposables.push(osc, g);
      });

      intervalId = window.setInterval(() => {
        chordIdx = (chordIdx + 1) % chords.length;
        const nextChord = chords[chordIdx];
        const now = ctx.currentTime;
        oscs.forEach((osc, i) => {
          osc.frequency.setTargetAtTime(nextChord[i], now, 0.25);
        });
      }, 3600);
    }

    return () => {
      if (intervalId !== null) window.clearInterval(intervalId);
      for (const node of disposables) {
        try {
          node.stop?.();
        } catch {
          // ignore
        }
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      }
    };
  }

  private stopImmediate(): void {
    const cleanup = this.cleanupNodes;
    const masterGain = this.masterGain;
    this.cleanupNodes = null;
    this.masterGain = null;
    this.active = false;
    try {
      cleanup?.();
      masterGain?.disconnect();
    } catch {
      // ignore
    }
  }

  stop(): void {
    if (!this.active || !this.ctx || !this.masterGain) {
      this.stopImmediate();
      return;
    }

    const ctx = this.ctx;
    const gain = this.masterGain;
    const cleanup = this.cleanupNodes;
    this.active = false;
    this.masterGain = null;
    this.cleanupNodes = null;

    try {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      setTimeout(() => {
        try {
          cleanup?.();
          gain.disconnect();
        } catch {
          // ignore
        }
      }, 250);
    } catch {
      try {
        cleanup?.();
      } catch {
        // ignore
      }
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.active && this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.volume * 0.55),
        this.ctx.currentTime,
        0.06
      );
    }
  }

  isRunning(): boolean {
    return this.active;
  }

  /**
   * Liga uma camada secundária de Chuva Suave que pode tocar simultaneamente
   * com qualquer estação (ex.: Lofi, Synthwave, Alpha) ou link externo (YouTube/Spotify).
   */
  startRainLayer(volume = this.rainLayerVolume): void {
    this.rainLayerVolume = Math.max(0, Math.min(1, volume));
    if (this.rainLayerActive) {
      this.setRainLayerVolume(this.rainLayerVolume);
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = this.ctx ?? new AudioCtx();
    this.ctx = ctx;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const buffer = this.createLoopedNoiseBuffer(ctx, 5, 'rain');
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1050;
    filter.Q.value = 0.55;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, this.rainLayerVolume * 0.48),
      ctx.currentTime + 0.3
    );

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.rainLayerSource = source;
    this.rainLayerGain = gain;
    this.rainLayerActive = true;
  }

  stopRainLayer(): void {
    if (!this.rainLayerActive || !this.ctx || !this.rainLayerGain || !this.rainLayerSource) {
      this.rainLayerActive = false;
      return;
    }
    const ctx = this.ctx;
    const gain = this.rainLayerGain;
    const source = this.rainLayerSource;
    this.rainLayerActive = false;
    this.rainLayerGain = null;
    this.rainLayerSource = null;

    try {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      setTimeout(() => {
        try {
          source.stop();
          source.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      }, 240);
    } catch {
      try {
        source.stop();
      } catch {
        // ignore
      }
    }
  }

  setRainLayerVolume(volume: number): void {
    this.rainLayerVolume = Math.max(0, Math.min(1, volume));
    if (this.rainLayerActive && this.ctx && this.rainLayerGain) {
      this.rainLayerGain.gain.setTargetAtTime(
        Math.max(0.0001, this.rainLayerVolume * 0.48),
        this.ctx.currentTime,
        0.06
      );
    }
  }

  isRainLayerRunning(): boolean {
    return this.rainLayerActive;
  }
}

export const brownNoise = new AmbientAudioEngine();
