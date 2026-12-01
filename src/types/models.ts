export type TimerPhase = 'study' | 'break';

export type AppTab = 'focus' | 'marathon' | 'calendar' | 'analytics';

export type AccentPaletteId =
  | 'orange'
  | 'violet'
  | 'blue'
  | 'teal'
  | 'lime'
  | 'rose'
  | 'amber'
  | 'white';

export type WallpaperId = 'none' | 'custom';

export type AmbientEffectId = 'none' | 'rain';

export type AmbientSoundId =
  | 'rain'
  | 'brown'
  | 'pink'
  | 'fire'
  | 'ocean'
  | 'alpha'
  | 'lofi-beats'
  | 'synthwave';

export interface CustomAudioLink {
  id: string;
  title: string;
  url: string;
  kind: 'youtube' | 'spotify' | 'audio';
}

export interface StudySession {
  id: string;
  /** Data local no formato YYYY-MM-DD */
  date: string;
  /** Duração efetiva em minutos */
  durationMinutes: number;
  /** Etiqueta/atividade opcional */
  label: string;
  /** Categoria / tag opcional */
  category?: string;
  /** ID do bloco do calendário caso tenha vindo de uma pendência */
  eventId?: string;
  /** Anotação livre sobre o que foi feito */
  notes?: string;
  /** Tempo total de descanso acumulado (para sessões de Maratona) */
  breakMinutes?: number;
  /** Quantidade de pausas feitas (para sessões de Maratona) */
  breakCount?: number;
  /** Indica se a sessão foi realizada no modo Blitz (10 min) */
  isBlitz?: boolean;
  /** Timestamp ISO do término ou registro */
  completedAt: string;
  /** Origem da sessão */
  source: 'timer' | 'manual' | 'marathon' | 'blitz';
}

export const DEFAULT_CATEGORIES = ['Estudo', 'Trabalho', 'Família', 'Amigos'] as const;

export interface CalendarEvent {
  id: string;
  /** Data local no formato YYYY-MM-DD */
  date: string;
  /** Horário de início no formato HH:MM */
  time: string;
  /** Previsão de término no formato HH:MM */
  endTime?: string;
  title: string;
  /** Categoria / nicho da pendência (ex: Estudo, Trabalho, Família, Amigos ou personalizada) */
  category?: string;
  /** Modo de execução da pendência: Foco (timer regressivo) ou Maratona (fluxo livre) */
  mode?: 'focus' | 'marathon';
  /** Duração planejada em minutos (calculada ou usada na ponte para o Timer) */
  durationMinutes: number;
  /** Quantos minutos antes avisar (0 = na hora exata, null = sem aviso) */
  reminderMinutesBefore: number | null;
  completed: boolean;
  /** Se o usuário desmarcou manualmente uma pendência já vencida, evita remarcar sozinho */
  manualUncompleted?: boolean;
  /** Evita disparar o mesmo aviso duas vezes */
  notifiedAt?: string;
}

export interface RecurringDailyGoal {
  id: string;
  text: string;
  category?: string;
  /** Data local YYYY-MM-DD a partir da qual a meta fixa passa a valer */
  createdDate: string;
}

export interface DailyPriority {
  id: string;
  text: string;
  done: boolean;
  category?: string;
  /** Se vinculada a uma meta diária fixa ("Todos os dias"), guarda o ID da regra */
  recurringGoalId?: string;
  /** Timestamp ISO da última alteração para sincronização na nuvem */
  updatedAt?: string;
}

export interface DailyPrioritiesRecord {
  /** Data local no formato YYYY-MM-DD */
  date: string;
  items: DailyPriority[];
}

export interface ApexSettings {
  defaultStudyMinutes: number;
  defaultBreakMinutes: number;
  dailyGoalMinutes?: number;
  autoStartBreak: boolean;
  autoCompleteExpiredEvents: boolean;
  soundEnabled: boolean;
  brownNoiseVolume: number;
  rainLayerVolume?: number;
  demoModeActive: boolean;
  customCategories: string[];
  recurringDailyGoals?: RecurringDailyGoal[];
  accentPalette?: AccentPaletteId;
  neonEnabled?: boolean;
  wallpaper?: WallpaperId;
  wallpaperDim?: number;
  ambientEffect?: AmbientEffectId;
  selectedSound?: AmbientSoundId;
  customAudioLinks?: CustomAudioLink[];
}

export interface ApexSnapshot {
  version: 1;
  exportedAt: string;
  sessions: StudySession[];
  events: CalendarEvent[];
  priorities: DailyPrioritiesRecord[];
  settings: ApexSettings;
}

export const DEFAULT_SETTINGS: ApexSettings = {
  defaultStudyMinutes: 30,
  defaultBreakMinutes: 10,
  dailyGoalMinutes: 120,
  autoStartBreak: false,
  autoCompleteExpiredEvents: true,
  soundEnabled: true,
  brownNoiseVolume: 0.35,
  rainLayerVolume: 0.25,
  demoModeActive: false,
  customCategories: [],
  recurringDailyGoals: [],
  accentPalette: 'white',
  neonEnabled: true,
  wallpaper: 'none',
  wallpaperDim: 0.45,
  ambientEffect: 'rain',
  selectedSound: 'rain',
  customAudioLinks: [],
};
