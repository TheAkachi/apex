import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Check,
  Clock,
  FileText,
  Flame,
  ListChecks,
  Music,
  Palette,
  Pencil,
  PictureInPicture2,
  Play,
  Plus,
  Repeat,
  Settings,
  Target,
  Timer,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { AestheticsModal } from './components/Aesthetics/AestheticsModal';
import {
  CUSTOM_WALLPAPER_STORAGE_KEY,
  WallpaperStage,
} from './components/Aesthetics/WallpaperStage';
import { AnalyticsView } from './components/Analytics/AnalyticsView';
import { AudioModal, FloatingEmbedPlayer } from './components/Audio/AudioModal';
import { CalendarView, type CalendarSubView } from './components/Calendar/CalendarView';
import { EventModal } from './components/Calendar/EventModal';
import { FocusView } from './components/Focus/FocusView';
import { MarathonView, type MarathonStatus } from './components/Marathon/MarathonView';
import { SettingsModal } from './components/Settings/SettingsModal';
import { FloatingRoundTimer } from './components/ui/FloatingRoundTimer';
import { SlidingTabs } from './components/ui/SlidingTabs';
import { AMBIENT_SOUND_OPTIONS, brownNoise } from './services/brownNoise';
import { playChime } from './services/chime';
import {
  disconnectCloud,
  getCloudConfig,
  recordDeletedId,
  saveCloudConfig,
  syncWithGitHubGist,
  type CloudSyncConfig,
  type CloudSyncStatus,
} from './services/cloudSync';
import {
  getNotificationStatus,
  requestNotificationPermission,
  sendSystemNotification,
  type NotificationStatus,
} from './services/notifications';
import { pipTimer, type PipPhase } from './services/pipTimer';
import { apexRepo } from './storage/indexedDb';
import {
  DEFAULT_SETTINGS,
  type AmbientSoundId,
  type ApexSettings,
  type AppTab,
  type CalendarEvent,
  type CustomAudioLink,
  type DailyPrioritiesRecord,
  type DailyPriority,
  type RecurringDailyGoal,
  type StudySession,
  type TimerPhase,
} from './types/models';
import {
  addMinutesToTime,
  formatClock,
  formatLocalDate,
  formatStopwatch,
  uid,
} from './utils/date';
import { getEffectiveDailyGoals, toggleDailyGoalItem } from './utils/dailyGoals';
import { getCategoryTone } from './utils/categoryStyle';

interface ToastItem {
  id: string;
  title: string;
  body: string;
  open: boolean;
}

interface PhaseTimer {
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type TimersMap = Record<TimerPhase, PhaseTimer>;

export function App() {
  const [tab, setTab] = useState<AppTab>('focus');
  const [calendarSubView, setCalendarSubView] = useState<CalendarSubView>('agenda');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aestheticsOpen, setAestheticsOpen] = useState(false);
  const [audioModalOpen, setAudioModalOpen] = useState(false);
  const [tasksDrawerOpen, setTasksDrawerOpen] = useState(false);
  const [notesDrawerOpen, setNotesDrawerOpen] = useState(false);
  const [drawerGoalDraft, setDrawerGoalDraft] = useState('');
  const [drawerGoalRecurring, setDrawerGoalRecurring] = useState(false);
  const [activeCustomLink, setActiveCustomLink] = useState<CustomAudioLink | null>(null);
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CUSTOM_WALLPAPER_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [quickEventModalOpen, setQuickEventModalOpen] = useState(false);
  const [quickEditingEvent, setQuickEditingEvent] = useState<CalendarEvent | null>(null);

  // Dados persistidos automaticamente no IndexedDB
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [selectedDate, setSelectedDate] = useState(() => formatLocalDate(new Date()));
  const [allPriorities, setAllPriorities] = useState<DailyPrioritiesRecord[]>([]);
  const [settings, setSettings] = useState<ApexSettings>(DEFAULT_SETTINGS);
  const [notificationStatus, setNotificationStatus] = useState<NotificationStatus>(() =>
    getNotificationStatus()
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Atividade e Descanso possuem timers independentes: trocar de aba nunca para nem zera o outro
  const [viewedPhase, setViewedPhase] = useState<TimerPhase>('study');
  const [timers, setTimers] = useState<TimersMap>(() => ({
    study: {
      totalSeconds: DEFAULT_SETTINGS.defaultStudyMinutes * 60,
      remainingSeconds: DEFAULT_SETTINGS.defaultStudyMinutes * 60,
      running: false,
    },
    break: {
      totalSeconds: DEFAULT_SETTINGS.defaultBreakMinutes * 60,
      remainingSeconds: DEFAULT_SETTINGS.defaultBreakMinutes * 60,
      running: false,
    },
  }));

  const [label, setLabel] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [autoSavedMinutes, setAutoSavedMinutes] = useState(0);
  const [isBlitz, setIsBlitz] = useState(false);
  const [pipOpen, setPipOpen] = useState(false);
  const [brownNoiseOn, setBrownNoiseOn] = useState(false);
  const [rainLayerOn, setRainLayerOn] = useState(false);
  const [cloudConfig, setCloudConfig] = useState<CloudSyncConfig>(() => getCloudConfig());
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('idle');
  const [cloudError, setCloudError] = useState('');
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
    );
  });
  const [checklistDraft, setChecklistDraft] = useState('');
  const [sessionChecklist, setSessionChecklist] = useState<
    { id: string; text: string; done: boolean }[]
  >(() => {
    try {
      const raw = localStorage.getItem('apex_session_checklist_v1');
      return raw ? (JSON.parse(raw) as { id: string; text: string; done: boolean }[]) : [];
    } catch {
      return [];
    }
  });

  // Estado independente do Modo Maratona (Flow State — ambos os timers crescentes)
  const [marathonStatus, setMarathonStatus] = useState<MarathonStatus>('idle');
  const [marathonFlowSeconds, setMarathonFlowSeconds] = useState(0);
  const [marathonCurrentBreakSeconds, setMarathonCurrentBreakSeconds] = useState(0);
  const [marathonTotalBreakSeconds, setMarathonTotalBreakSeconds] = useState(0);
  const [marathonBreakCount, setMarathonBreakCount] = useState(0);
  const [marathonLabel, setMarathonLabel] = useState('');
  const [marathonNotes, setMarathonNotes] = useState('');
  const [marathonAutoSavedMinutes, setMarathonAutoSavedMinutes] = useState(0);

  const marathonFlowBaseRef = useRef(0);
  const marathonFlowStartMsRef = useRef<number | null>(null);
  const marathonBreakBaseRef = useRef(0);
  const marathonBreakStartMsRef = useRef<number | null>(null);
  const marathonSessionIdRef = useRef<string | null>(null);
  const marathonSessionDateRef = useRef<string | null>(null);
  const marathonSavedMinsRef = useRef(0);
  const marathonStatusRef = useRef<MarathonStatus>(marathonStatus);
  const marathonLabelRef = useRef(marathonLabel);
  const marathonNotesRef = useRef(marathonNotes);
  const marathonBreakCountRef = useRef(marathonBreakCount);

  marathonStatusRef.current = marathonStatus;
  marathonLabelRef.current = marathonLabel;
  marathonNotesRef.current = marathonNotes;
  marathonBreakCountRef.current = marathonBreakCount;

  const endTimesRef = useRef<Record<TimerPhase, number | null>>({
    study: null,
    break: null,
  });
  const timersRef = useRef<TimersMap>(timers);
  const viewedPhaseRef = useRef<TimerPhase>(viewedPhase);
  const labelRef = useRef<string>(label);
  const sessionNotesRef = useRef<string>(sessionNotes);
  const settingsRef = useRef<ApexSettings>(settings);

  // Controle de salvamento automático contínuo da sessão de atividade
  const activeSessionIdRef = useRef<string | null>(null);
  const activeSessionDateRef = useRef<string | null>(null);
  const activeSavedMinutesRef = useRef<number>(0);
  const activeCategoryRef = useRef<string | undefined>(undefined);
  const activeEventIdRef = useRef<string | undefined>(undefined);
  const activeIsBlitzRef = useRef<boolean>(false);

  timersRef.current = timers;
  viewedPhaseRef.current = viewedPhase;
  labelRef.current = label;
  activeIsBlitzRef.current = isBlitz;
  sessionNotesRef.current = sessionNotes;
  settingsRef.current = settings;

  const pushToast = useCallback((title: string, body: string) => {
    const id = uid('toast');
    setToasts((prev) => [...prev, { id, title, body, open: false }]);
    requestAnimationFrame(() => {
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, open: true } : t)));
    });
    window.setTimeout(() => {
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, open: false } : t)));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 280);
    }, 5200);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, open: false } : t)));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 260);
  };

  const upsertSession = useCallback(async (session: StudySession) => {
    await apexRepo.saveSession(session);
    setSessions((prev) => {
      const exists = prev.some((s) => s.id === session.id);
      if (exists) {
        return prev.map((s) => (s.id === session.id ? session : s));
      }
      return [session, ...prev];
    });
  }, []);

  const syncActiveStudySession = useCallback(
    async (elapsedMinutes: number, force = false) => {
      if (elapsedMinutes < 1) return;
      if (!force && elapsedMinutes <= activeSavedMinutesRef.current) return;

      if (!activeSessionIdRef.current) {
        activeSessionIdRef.current = uid('sess');
        activeSessionDateRef.current = formatLocalDate(new Date());
      }

      const minutesToSave = Math.max(activeSavedMinutesRef.current, elapsedMinutes);
      activeSavedMinutesRef.current = minutesToSave;
      setAutoSavedMinutes(minutesToSave);

      const trimmedNotes = sessionNotesRef.current.trim();
      const blitzSession = activeIsBlitzRef.current;
      const session: StudySession = {
        id: activeSessionIdRef.current,
        date: activeSessionDateRef.current ?? formatLocalDate(new Date()),
        durationMinutes: minutesToSave,
        label: labelRef.current.trim() || (blitzSession ? 'Blitz (10m)' : 'Atividade'),
        category: activeCategoryRef.current,
        eventId: activeEventIdRef.current,
        notes: trimmedNotes || undefined,
        isBlitz: blitzSession || undefined,
        completedAt: new Date().toISOString(),
        source: blitzSession ? 'blitz' : 'timer',
      };

      await upsertSession(session);
    },
    [upsertSession]
  );

  const resetActiveSessionTracking = useCallback(() => {
    activeSessionIdRef.current = null;
    activeSessionDateRef.current = null;
    activeSavedMinutesRef.current = 0;
    activeCategoryRef.current = undefined;
    activeEventIdRef.current = undefined;
    activeIsBlitzRef.current = false;
    setIsBlitz(false);
    setAutoSavedMinutes(0);
  }, []);

  const syncActiveMarathonSession = useCallback(
    async (flowMinutes: number, totalBreakSecs: number, force = false) => {
      if (flowMinutes < 1) return;
      if (!force && flowMinutes <= marathonSavedMinsRef.current) return;

      if (!marathonSessionIdRef.current) {
        marathonSessionIdRef.current = uid('mar');
        marathonSessionDateRef.current = formatLocalDate(new Date());
      }

      const minutesToSave = Math.max(marathonSavedMinsRef.current, flowMinutes);
      marathonSavedMinsRef.current = minutesToSave;
      setMarathonAutoSavedMinutes(minutesToSave);

      const trimmedNotes = marathonNotesRef.current.trim();
      const session: StudySession = {
        id: marathonSessionIdRef.current,
        date: marathonSessionDateRef.current ?? formatLocalDate(new Date()),
        durationMinutes: minutesToSave,
        label: marathonLabelRef.current.trim() || 'Maratona',
        notes: trimmedNotes || undefined,
        breakCount: marathonBreakCountRef.current,
        breakMinutes: Math.round(totalBreakSecs / 60),
        completedAt: new Date().toISOString(),
        source: 'marathon',
      };

      await upsertSession(session);
    },
    [upsertSession]
  );

  const resetMarathonState = useCallback(() => {
    marathonFlowBaseRef.current = 0;
    marathonFlowStartMsRef.current = null;
    marathonBreakBaseRef.current = 0;
    marathonBreakStartMsRef.current = null;
    marathonSessionIdRef.current = null;
    marathonSessionDateRef.current = null;
    marathonSavedMinsRef.current = 0;
    setMarathonStatus('idle');
    setMarathonFlowSeconds(0);
    setMarathonCurrentBreakSeconds(0);
    setMarathonTotalBreakSeconds(0);
    setMarathonBreakCount(0);
    setMarathonAutoSavedMinutes(0);
  }, []);

  const cloudConfigRef = useRef<CloudSyncConfig>(cloudConfig);
  const cloudSyncingRef = useRef(false);
  const cloudLoadedRef = useRef(false);
  cloudConfigRef.current = cloudConfig;

  const performCloudSync = useCallback(
    async (overrideConfig?: CloudSyncConfig, preferRemoteSettings = false) => {
      const cfg = overrideConfig ?? cloudConfigRef.current;
      if (!cfg.enabled || !cfg.githubToken.trim() || cloudSyncingRef.current) return;

      cloudSyncingRef.current = true;
      setCloudStatus('syncing');
      setCloudError('');

      try {
        const localSnapshot = await apexRepo.exportSnapshot();
        const result = await syncWithGitHubGist(localSnapshot, cfg, preferRemoteSettings);

        const nextConfig: CloudSyncConfig = {
          ...cfg,
          enabled: true,
          gistId: result.gistId,
          lastSyncedAt: result.syncedAt,
        };
        saveCloudConfig(nextConfig);
        setCloudConfig(nextConfig);
        setCloudStatus('synced');

        await apexRepo.importSnapshot(result.merged);
        setSessions(result.merged.sessions);
        setEvents(result.merged.events);
        setAllPriorities(result.merged.priorities);
        setSettings(result.merged.settings);
      } catch (err) {
        setCloudStatus('error');
        setCloudError(
          err instanceof Error ? err.message : 'Falha ao sincronizar com a nuvem.'
        );
      } finally {
        cloudSyncingRef.current = false;
      }
    },
    []
  );

  const loadAllData = useCallback(async () => {
    const [loadedSessions, loadedEvents, loadedPriorities, loadedSettings] = await Promise.all([
      apexRepo.getSessions(),
      apexRepo.getEvents(),
      apexRepo.getAllPriorities(),
      apexRepo.getSettings(),
    ]);

    setSessions(loadedSessions);
    setEvents(loadedEvents);
    setAllPriorities(loadedPriorities);
    setSettings(loadedSettings);
    setTimers({
      study: {
        totalSeconds: loadedSettings.defaultStudyMinutes * 60,
        remainingSeconds: loadedSettings.defaultStudyMinutes * 60,
        running: false,
      },
      break: {
        totalSeconds: loadedSettings.defaultBreakMinutes * 60,
        remainingSeconds: loadedSettings.defaultBreakMinutes * 60,
        running: false,
      },
    });
    cloudLoadedRef.current = true;

    if (cloudConfigRef.current.enabled) {
      void performCloudSync(cloudConfigRef.current, true);
    }
  }, [performCloudSync]);

  useEffect(() => {
    void loadAllData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Captura prompt nativo de instalação PWA (PC Chrome/Edge e Android Chrome)
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsStandalonePwa(true);
      pushToast('Apex instalado!', 'O aplicativo já está disponível no seu dispositivo.');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [pushToast]);

  // Sincronização automática na nuvem ao alterar dados locais ou reabrir o app
  useEffect(() => {
    if (!cloudLoadedRef.current || !cloudConfig.enabled) return;
    const timer = window.setTimeout(() => {
      void performCloudSync();
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [sessions, events, allPriorities, settings, cloudConfig.enabled, performCloudSync]);

  useEffect(() => {
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && cloudConfigRef.current.enabled) {
        void performCloudSync(cloudConfigRef.current, true);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [performCloudSync]);

  // Sincroniza paleta neon e atributo de brilho no documento inteiro (incluindo modais)
  useEffect(() => {
    const palette = settings.accentPalette ?? 'white';
    const neon = settings.neonEnabled ?? true;
    document.documentElement.dataset.palette = palette;
    document.documentElement.dataset.neon = String(neon);
  }, [settings.accentPalette, settings.neonEnabled]);

  useEffect(() => {
    return () => {
      brownNoise.stop();
      brownNoise.stopRainLayer();
      pipTimer.close();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('apex_session_checklist_v1', JSON.stringify(sessionChecklist));
    } catch {
      // ignore
    }
  }, [sessionChecklist]);

  useEffect(() => {
    if (activeSavedMinutesRef.current > 0) {
      const timer = window.setTimeout(() => {
        void syncActiveStudySession(activeSavedMinutesRef.current, true);
      }, 450);
      return () => window.clearTimeout(timer);
    }
  }, [label, sessionNotes, syncActiveStudySession]);

  useEffect(() => {
    if (marathonSavedMinsRef.current > 0) {
      const timer = window.setTimeout(() => {
        const liveBreak =
          marathonBreakBaseRef.current +
          (marathonBreakStartMsRef.current
            ? Math.floor((Date.now() - marathonBreakStartMsRef.current) / 1000)
            : 0);
        void syncActiveMarathonSession(marathonSavedMinsRef.current, liveBreak, true);
      }, 450);
      return () => window.clearTimeout(timer);
    }
  }, [marathonLabel, marathonNotes, syncActiveMarathonSession]);

  // Loop de tick da Maratona (baseado em timestamp real — continua em qualquer aba)
  useEffect(() => {
    if (marathonStatus !== 'flowing' && marathonStatus !== 'resting') return;

    const tick = () => {
      const now = Date.now();
      if (marathonStatusRef.current === 'flowing' && marathonFlowStartMsRef.current !== null) {
        const totalFlow =
          marathonFlowBaseRef.current + Math.floor((now - marathonFlowStartMsRef.current) / 1000);
        setMarathonFlowSeconds(totalFlow);

        const completedMins = Math.floor(totalFlow / 60);
        if (completedMins >= 1 && completedMins > marathonSavedMinsRef.current) {
          void syncActiveMarathonSession(completedMins, marathonBreakBaseRef.current);
        }
      } else if (
        marathonStatusRef.current === 'resting' &&
        marathonBreakStartMsRef.current !== null
      ) {
        const currBreak = Math.floor((now - marathonBreakStartMsRef.current) / 1000);
        setMarathonCurrentBreakSeconds(currBreak);
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [marathonStatus, syncActiveMarathonSession]);

  const handlePhaseComplete = useCallback(
    async (finishedPhase: TimerPhase) => {
      const currentSettings = settingsRef.current;
      endTimesRef.current[finishedPhase] = null;

      if (finishedPhase === 'study') {
        const studiedMins = Math.max(1, Math.round(timersRef.current.study.totalSeconds / 60));
        await syncActiveStudySession(studiedMins, true);
        resetActiveSessionTracking();
        setSessionNotes('');

        if (currentSettings.soundEnabled) playChime('focus-done');
        sendSystemNotification(
          'Apex · Bloco de atividade concluído',
          `Você registrou ${studiedMins} min${labelRef.current ? ` em "${labelRef.current}"` : ''}. Hora do descanso!`
        );
        pushToast(
          'Atividade concluída!',
          `${studiedMins} min salvos automaticamente no seu histórico.`
        );

        const nextStudySecs = currentSettings.defaultStudyMinutes * 60;
        const nextBreakSecs = timersRef.current.break.totalSeconds;

        if (currentSettings.autoStartBreak) {
          endTimesRef.current.break = Date.now() + nextBreakSecs * 1000;
        }

        setViewedPhase('break');
        setTimers((prev) => ({
          study: {
            totalSeconds: nextStudySecs,
            remainingSeconds: nextStudySecs,
            running: false,
          },
          break: {
            totalSeconds: prev.break.totalSeconds,
            remainingSeconds: prev.break.totalSeconds,
            running: currentSettings.autoStartBreak,
          },
        }));
      } else {
        if (currentSettings.soundEnabled) playChime('break-done');
        sendSystemNotification('Apex · Descanso encerrado', 'Pronto para a próxima atividade?');
        pushToast('Descanso encerrado', 'Seu cronômetro já está pronto para a próxima atividade.');

        const nextBreakSecs = currentSettings.defaultBreakMinutes * 60;
        setViewedPhase('study');
        setTimers((prev) => ({
          ...prev,
          break: {
            totalSeconds: nextBreakSecs,
            remainingSeconds: nextBreakSecs,
            running: false,
          },
        }));
      }
    },
    [pushToast, resetActiveSessionTracking, syncActiveStudySession]
  );

  const anyRunning = timers.study.running || timers.break.running;

  // Loop de tick baseado em timestamp real (funciona independente da aba exibida)
  useEffect(() => {
    if (!anyRunning) return;

    const tick = () => {
      const now = Date.now();
      const phases: TimerPhase[] = ['study', 'break'];

      for (const p of phases) {
        const endTs = endTimesRef.current[p];
        if (endTs === null || !timersRef.current[p].running) continue;

        const diffMs = endTs - now;
        const nextSecs = Math.max(0, Math.ceil(diffMs / 1000));

        setTimers((prev) =>
          prev[p].remainingSeconds === nextSecs
            ? prev
            : { ...prev, [p]: { ...prev[p], remainingSeconds: nextSecs } }
        );

        if (p === 'study') {
          const elapsedSecs = Math.max(0, timersRef.current.study.totalSeconds - nextSecs);
          const completedMins = Math.floor(elapsedSecs / 60);
          if (completedMins >= 1 && completedMins > activeSavedMinutesRef.current) {
            void syncActiveStudySession(completedMins);
          }
        }

        if (diffMs <= 0) {
          void handlePhaseComplete(p);
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [anyRunning, handlePhaseComplete, syncActiveStudySession]);

  // Fase prioritária para título da aba e janela flutuante (Maratona ativa, Foco ativo ou aba exibida)
  const useMarathonForDisplay =
    marathonStatus === 'flowing' ||
    marathonStatus === 'resting' ||
    (tab === 'marathon' && !timers.study.running && !timers.break.running);

  const activeDisplayPhase: PipPhase = useMarathonForDisplay
    ? marathonStatus === 'resting'
      ? 'marathon-break'
      : 'marathon'
    : timers.study.running
      ? 'study'
      : timers.break.running
        ? 'break'
        : viewedPhase;

  const activeDisplaySeconds = useMarathonForDisplay
    ? marathonStatus === 'resting'
      ? marathonCurrentBreakSeconds
      : marathonFlowSeconds
    : timers[
        timers.study.running ? 'study' : timers.break.running ? 'break' : viewedPhase
      ].remainingSeconds;

  const activeDisplayTotalSeconds = useMarathonForDisplay
    ? 0
    : timers[
        timers.study.running ? 'study' : timers.break.running ? 'break' : viewedPhase
      ].totalSeconds;

  const activeDisplayRunning = useMarathonForDisplay
    ? marathonStatus === 'flowing' || marathonStatus === 'resting'
    : timers.study.running || timers.break.running;

  const activeDisplayLabel = useMarathonForDisplay ? marathonLabel : label;

  useEffect(() => {
    if (activeDisplayRunning) {
      const isMar =
        activeDisplayPhase === 'marathon' || activeDisplayPhase === 'marathon-break';
      const clockText = isMar
        ? formatStopwatch(activeDisplaySeconds)
        : formatClock(activeDisplaySeconds);
      const modeText =
        activeDisplayPhase === 'marathon'
          ? 'Maratona'
          : activeDisplayPhase === 'marathon-break'
            ? 'Maratona (Pausa)'
            : activeDisplayPhase === 'study'
              ? 'Atividade'
              : 'Descanso';
      document.title = `${clockText} · ${modeText} — Apex`;
    } else {
      document.title = 'Apex';
    }
  }, [activeDisplayRunning, activeDisplaySeconds, activeDisplayPhase]);

  useEffect(() => {
    if (pipTimer.isOpen()) {
      pipTimer.update({
        phase: activeDisplayPhase,
        remainingSeconds: activeDisplaySeconds,
        totalSeconds: activeDisplayTotalSeconds,
        running: activeDisplayRunning,
        label: activeDisplayLabel,
        palette: settings.accentPalette ?? 'white',
      });
    }
  }, [
    pipOpen,
    activeDisplayPhase,
    activeDisplaySeconds,
    activeDisplayTotalSeconds,
    activeDisplayRunning,
    activeDisplayLabel,
    settings.accentPalette,
  ]);

  // Motor de avisos e conclusão automática após o horário previsto de término
  useEffect(() => {
    const checkRemindersAndExpiry = () => {
      const now = new Date();
      const todayKeyLocal = formatLocalDate(now);
      const nowMs = now.getTime();

      events.forEach((ev) => {
        if (ev.completed) return;

        const [y, mo, d] = ev.date.split('-').map(Number);
        const [hh, mm] = ev.time.split(':').map(Number);
        if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return;
        if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;

        const startDate = new Date(y, mo - 1, d, hh, mm, 0);
        const isOpenEndedMarathon =
          ev.mode === 'marathon' && (!ev.endTime || ev.durationMinutes <= 0);
        const endMs = startDate.getTime() + Math.max(1, ev.durationMinutes) * 60 * 1000;

        // 1. Conclusão automática se o horário de término já passou (exceto maratonas sem horário final)
        if (
          !isOpenEndedMarathon &&
          settingsRef.current.autoCompleteExpiredEvents &&
          !ev.manualUncompleted &&
          nowMs >= endMs
        ) {
          const updated: CalendarEvent = { ...ev, completed: true };
          void apexRepo.saveEvent(updated);
          setEvents((prev) => prev.map((item) => (item.id === ev.id ? updated : item)));
          return;
        }

        // 2. Lembrete do dia
        if (ev.notifiedAt || ev.reminderMinutesBefore === null) return;
        if (ev.date !== todayKeyLocal) return;

        const triggerMs = startDate.getTime() - ev.reminderMinutesBefore * 60 * 1000;

        if (nowMs >= triggerMs && nowMs <= startDate.getTime() + 10 * 60 * 1000) {
          const updated: CalendarEvent = { ...ev, notifiedAt: now.toISOString() };
          void apexRepo.saveEvent(updated);
          setEvents((prev) => prev.map((item) => (item.id === ev.id ? updated : item)));

          if (settingsRef.current.soundEnabled) playChime('reminder');
          const msg =
            ev.reminderMinutesBefore === 0
              ? `Agora (${ev.time}) · ${ev.durationMinutes} min`
              : `Começa às ${ev.time} (em ${ev.reminderMinutesBefore} min)`;
          sendSystemNotification(`Apex · ${ev.title}`, msg);
          pushToast(ev.title, msg);
        }
      });
    };

    checkRemindersAndExpiry();
    const id = window.setInterval(checkRemindersAndExpiry, 15000);
    return () => window.clearInterval(id);
  }, [events, pushToast, settings.autoCompleteExpiredEvents]);

  const toggleRunForPhase = useCallback((target: TimerPhase) => {
    const other: TimerPhase = target === 'study' ? 'break' : 'study';
    setTimers((prev) => {
      const curr = prev[target];
      if (curr.running) {
        endTimesRef.current[target] = null;
        return { ...prev, [target]: { ...curr, running: false } };
      }

      // Ao iniciar esta fase, pausa a outra (sem zerar o progresso dela)
      endTimesRef.current[other] = null;
      const secs = curr.remainingSeconds > 0 ? curr.remainingSeconds : curr.totalSeconds;
      endTimesRef.current[target] = Date.now() + secs * 1000;

      return {
        ...prev,
        [other]: { ...prev[other], running: false },
        [target]: { ...curr, remainingSeconds: secs, running: true },
      };
    });
  }, []);

  const handleToggleRun = useCallback(() => {
    toggleRunForPhase(viewedPhaseRef.current);
  }, [toggleRunForPhase]);

  const handlePhaseChange = useCallback(
    (nextPhase: TimerPhase) => {
      // Se estiver em Blitz e clicar em "Atividade", desativa o Blitz e volta para o tempo normal (30:00)
      if (nextPhase === 'study' && activeIsBlitzRef.current) {
        endTimesRef.current.study = null;
        resetActiveSessionTracking();
        const defaultSecs = DEFAULT_SETTINGS.defaultStudyMinutes * 60;
        setTimers((prev) => ({
          ...prev,
          study: {
            totalSeconds: defaultSecs,
            remainingSeconds: defaultSecs,
            running: false,
          },
        }));
      }
      setViewedPhase(nextPhase);
    },
    [resetActiveSessionTracking]
  );

  const handleReset = useCallback(() => {
    const target = viewedPhaseRef.current;
    endTimesRef.current[target] = null;
    if (target === 'study') {
      resetActiveSessionTracking();
      setLabel('');
    }
    const defaultMins =
      target === 'study'
        ? DEFAULT_SETTINGS.defaultStudyMinutes
        : settingsRef.current.defaultBreakMinutes;
    setTimers((prev) => ({
      ...prev,
      [target]: {
        totalSeconds: defaultMins * 60,
        remainingSeconds: defaultMins * 60,
        running: false,
      },
    }));
  }, [resetActiveSessionTracking]);

  const handleSetExactSeconds = useCallback(
    (seconds: number) => {
      const target = viewedPhaseRef.current;
      if (timersRef.current[target].running) return;

      const safeSecs = Math.max(1, Math.min(240 * 60, Math.round(seconds)));
      if (target === 'study') {
        resetActiveSessionTracking();
      }
      setTimers((prev) => ({
        ...prev,
        [target]: {
          totalSeconds: safeSecs,
          remainingSeconds: safeSecs,
          running: false,
        },
      }));

      // Salva automaticamente o novo tempo em minutos inteiros se for múltiplo de 60
      if (safeSecs % 60 === 0) {
        const mins = safeSecs / 60;
        const nextSettings: ApexSettings = {
          ...settingsRef.current,
          defaultStudyMinutes: target === 'study' ? mins : settingsRef.current.defaultStudyMinutes,
          defaultBreakMinutes: target === 'break' ? mins : settingsRef.current.defaultBreakMinutes,
        };
        setSettings(nextSettings);
        void apexRepo.saveSettings(nextSettings);
      }
    },
    [resetActiveSessionTracking]
  );

  const handleQuickStartAntiInertia = useCallback(() => {
    endTimesRef.current.study = null;

    // Se já estiver no modo Blitz, clicar novamente desativa o Blitz e volta para 30:00
    if (activeIsBlitzRef.current) {
      resetActiveSessionTracking();
      const defaultSecs = DEFAULT_SETTINGS.defaultStudyMinutes * 60;
      setViewedPhase('study');
      setTimers((prev) => ({
        ...prev,
        study: {
          totalSeconds: defaultSecs,
          remainingSeconds: defaultSecs,
          running: false,
        },
      }));
      return;
    }

    resetActiveSessionTracking();
    activeIsBlitzRef.current = true;
    setIsBlitz(true);
    setViewedPhase('study');
    setTimers((prev) => ({
      ...prev,
      study: {
        totalSeconds: 10 * 60,
        remainingSeconds: 10 * 60,
        running: false,
      },
    }));
  }, [resetActiveSessionTracking]);

  const handleMarathonStartOrResume = useCallback(() => {
    const now = Date.now();
    if (marathonStatusRef.current === 'resting' && marathonBreakStartMsRef.current !== null) {
      const elapsedBreak = Math.floor((now - marathonBreakStartMsRef.current) / 1000);
      marathonBreakBaseRef.current += elapsedBreak;
      marathonBreakStartMsRef.current = null;
      setMarathonTotalBreakSeconds(marathonBreakBaseRef.current);
      setMarathonCurrentBreakSeconds(0);
    }

    marathonFlowStartMsRef.current = now;
    setMarathonStatus('flowing');
  }, []);

  const handleMarathonPause = useCallback(() => {
    const now = Date.now();
    if (marathonStatusRef.current === 'flowing') {
      if (marathonFlowStartMsRef.current !== null) {
        const elapsedFlow = Math.floor((now - marathonFlowStartMsRef.current) / 1000);
        marathonFlowBaseRef.current += elapsedFlow;
        marathonFlowStartMsRef.current = null;
        setMarathonFlowSeconds(marathonFlowBaseRef.current);
      }
      setMarathonStatus('paused');
    } else if (marathonStatusRef.current === 'resting') {
      if (marathonBreakStartMsRef.current !== null) {
        const elapsedBreak = Math.floor((now - marathonBreakStartMsRef.current) / 1000);
        marathonBreakBaseRef.current += elapsedBreak;
        marathonBreakStartMsRef.current = null;
        setMarathonTotalBreakSeconds(marathonBreakBaseRef.current);
        setMarathonCurrentBreakSeconds(0);
      }
      setMarathonStatus('paused');
    }
  }, []);

  const handleMarathonStartBreak = useCallback(() => {
    if (marathonStatusRef.current !== 'flowing' && marathonStatusRef.current !== 'paused') return;
    const now = Date.now();
    if (marathonStatusRef.current === 'flowing' && marathonFlowStartMsRef.current !== null) {
      const elapsedFlow = Math.floor((now - marathonFlowStartMsRef.current) / 1000);
      marathonFlowBaseRef.current += elapsedFlow;
      marathonFlowStartMsRef.current = null;
      setMarathonFlowSeconds(marathonFlowBaseRef.current);
    }
    marathonBreakStartMsRef.current = now;
    setMarathonBreakCount((c) => c + 1);
    setMarathonCurrentBreakSeconds(0);
    setMarathonStatus('resting');
  }, []);

  const handleLoadEventIntoMarathon = useCallback(
    (ev: CalendarEvent) => {
      setMarathonLabel(ev.title);
      pushToast('Atividade carregada', `"${ev.title}" pronta na Maratona.`);
    },
    [pushToast]
  );

  const handleFinishMarathon = useCallback(async () => {
    const now = Date.now();
    let finalFlowSecs = marathonFlowBaseRef.current;
    if (marathonStatusRef.current === 'flowing' && marathonFlowStartMsRef.current !== null) {
      finalFlowSecs += Math.floor((now - marathonFlowStartMsRef.current) / 1000);
    }

    let finalBreakSecs = marathonBreakBaseRef.current;
    if (marathonStatusRef.current === 'resting' && marathonBreakStartMsRef.current !== null) {
      finalBreakSecs += Math.floor((now - marathonBreakStartMsRef.current) / 1000);
    }

    const finalFlowMins = Math.max(1, Math.round(finalFlowSecs / 60));
    await syncActiveMarathonSession(finalFlowMins, finalBreakSecs, true);

    if (settingsRef.current.soundEnabled) playChime('focus-done');
    pushToast(
      'Maratona concluída!',
      `${finalFlowMins} min em fluxo salvos no seu histórico de constância.`
    );

    resetMarathonState();
    setMarathonNotes('');
  }, [pushToast, resetMarathonState, syncActiveMarathonSession]);

  const handleTogglePip = useCallback(async () => {
    if (pipOpen || pipTimer.isOpen()) {
      pipTimer.close();
      setPipOpen(false);
      return;
    }

    const opened = await pipTimer.open(
      {
        phase: activeDisplayPhase,
        remainingSeconds: activeDisplaySeconds,
        totalSeconds: activeDisplayTotalSeconds,
        running: activeDisplayRunning,
        label: activeDisplayLabel,
        palette: settings.accentPalette ?? 'white',
      },
      {
        onToggleRun: () => {
          if (marathonStatusRef.current === 'flowing') {
            handleMarathonPause();
          } else if (
            marathonStatusRef.current === 'paused' ||
            marathonStatusRef.current === 'resting'
          ) {
            handleMarathonStartOrResume();
          } else {
            const runningPhase: TimerPhase = timersRef.current.study.running
              ? 'study'
              : timersRef.current.break.running
                ? 'break'
                : viewedPhaseRef.current;
            toggleRunForPhase(runningPhase);
          }
        },
        onSwitchPhase: () => {
          if (
            marathonStatusRef.current === 'flowing' ||
            marathonStatusRef.current === 'paused'
          ) {
            handleMarathonStartBreak();
          } else if (marathonStatusRef.current === 'resting') {
            handleMarathonStartOrResume();
          } else {
            const next: TimerPhase = viewedPhaseRef.current === 'study' ? 'break' : 'study';
            setViewedPhase(next);
          }
        },
        onClose: () => setPipOpen(false),
      }
    );

    if (opened) {
      setPipOpen(true);
    } else {
      pushToast(
        'Janela flutuante indisponível',
        'Este navegador não liberou o modo Picture-in-Picture.'
      );
    }
  }, [
    pipOpen,
    activeDisplayPhase,
    activeDisplaySeconds,
    activeDisplayTotalSeconds,
    activeDisplayRunning,
    activeDisplayLabel,
    settings.accentPalette,
    pushToast,
    toggleRunForPhase,
    handleMarathonPause,
    handleMarathonStartBreak,
    handleMarathonStartOrResume,
  ]);

  const handleToggleEventComplete = useCallback((ev: CalendarEvent) => {
    const nextCompleted = !ev.completed;
    const updated: CalendarEvent = {
      ...ev,
      completed: nextCompleted,
      manualUncompleted: nextCompleted ? undefined : true,
    };
    void apexRepo.saveEvent(updated);
    setEvents((prev) => prev.map((e) => (e.id === ev.id ? updated : e)));
  }, []);

  const handleToggleBrownNoise = (next: boolean) => {
    setBrownNoiseOn(next);
    if (next) {
      brownNoise.start(settings.brownNoiseVolume, settings.selectedSound ?? 'rain');
    } else {
      brownNoise.stop();
    }
  };

  const handleSelectAmbientSound = (soundId: AmbientSoundId) => {
    handleUpdateSettings({ selectedSound: soundId });
    setBrownNoiseOn(true);
    brownNoise.start(settings.brownNoiseVolume, soundId);
  };

  const handleBrownNoiseVolumeChange = (vol: number) => {
    brownNoise.setVolume(vol);
    const nextSettings = { ...settings, brownNoiseVolume: vol };
    setSettings(nextSettings);
    void apexRepo.saveSettings(nextSettings);
  };

  const handleToggleRainLayer = (next: boolean) => {
    setRainLayerOn(next);
    if (next) {
      brownNoise.startRainLayer(settings.rainLayerVolume ?? 0.25);
    } else {
      brownNoise.stopRainLayer();
    }
  };

  const handleRainLayerVolumeChange = (vol: number) => {
    brownNoise.setRainLayerVolume(vol);
    const nextSettings = { ...settings, rainLayerVolume: vol };
    setSettings(nextSettings);
    void apexRepo.saveSettings(nextSettings);
  };

  const handleUpdateSettings = (partial: Partial<ApexSettings>) => {
    const next = { ...settings, ...partial };
    setSettings(next);
    void apexRepo.saveSettings(next);
  };

  const handleRequestNotifications = async () => {
    const status = await requestNotificationPermission();
    setNotificationStatus(status);
    if (status === 'granted') {
      pushToast('Avisos ativados', 'Você receberá lembretes do calendário e do timer.');
    }
  };

  const handleSavePriorities = useCallback((date: string, items: DailyPriority[]) => {
    const record: DailyPrioritiesRecord = { date, items };
    setAllPriorities((prev) => {
      const exists = prev.some((r) => r.date === date);
      return exists ? prev.map((r) => (r.date === date ? record : r)) : [...prev, record];
    });
    void apexRepo.savePriorities(record);
  }, []);

  const handleDeletePriorityItem = useCallback((date: string, id: string) => {
    recordDeletedId(id);
    setAllPriorities((prev) => {
      const found = prev.find((r) => r.date === date);
      if (!found) return prev;
      const nextItems = found.items.filter((item) => item.id !== id);
      const record: DailyPrioritiesRecord = { date, items: nextItems };
      void apexRepo.savePriorities(record);
      return prev.map((r) => (r.date === date ? record : r));
    });
  }, []);

  const handleAddRecurringGoal = (goal: RecurringDailyGoal) => {
    const current = settings.recurringDailyGoals ?? [];
    handleUpdateSettings({ recurringDailyGoals: [...current, goal] });
  };

  const handleRemoveRecurringGoal = (id: string) => {
    recordDeletedId(id);
    const current = settings.recurringDailyGoals ?? [];
    handleUpdateSettings({
      recurringDailyGoals: current.filter((g) => g.id !== id),
    });
  };

  const handleStartFocusFromGoal = (goal: DailyPriority) => {
    if (tab === 'marathon') {
      setMarathonLabel(goal.text);
      pushToast('Meta carregada', `"${goal.text}" pronta no modo Maratona.`);
      return;
    }

    endTimesRef.current.study = null;
    resetActiveSessionTracking();
    activeCategoryRef.current = goal.category;
    setViewedPhase('study');
    setLabel(goal.text);
    setTab('focus');
    pushToast('Meta no foco', `"${goal.text}" carregada no cronômetro.`);
  };

  const handleStartFocusFromEvent = (ev: CalendarEvent) => {
    if (ev.mode === 'marathon') {
      setMarathonLabel(ev.title);
      setTab('marathon');
      pushToast('Pronto para a Maratona', `"${ev.title}" carregada no modo Maratona.`);
      return;
    }

    endTimesRef.current.study = null;
    resetActiveSessionTracking();
    activeCategoryRef.current = ev.category;
    activeEventIdRef.current = ev.id;
    setViewedPhase('study');
    setLabel(ev.title);
    setTimers((prev) => ({
      ...prev,
      study: {
        totalSeconds: ev.durationMinutes * 60,
        remainingSeconds: ev.durationMinutes * 60,
        running: false,
      },
    }));
    setTab('focus');
    pushToast('Pronto para focar', `"${ev.title}" (${ev.durationMinutes} min) carregado no timer.`);
  };

  const todayKey = formatLocalDate(new Date());

  const todayStudiedMinutes = useMemo(() => {
    return sessions
      .filter((s) => s.date === todayKey)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
  }, [sessions, todayKey]);

  const todayEvents = useMemo(
    () =>
      events
        .filter((ev) => ev.date === todayKey)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [events, todayKey]
  );

  const todayPriorities = useMemo(
    () => getEffectiveDailyGoals(todayKey, allPriorities, settings.recurringDailyGoals ?? []),
    [allPriorities, settings.recurringDailyGoals, todayKey]
  );

  const currentTimer = timers[viewedPhase];
  const otherPhase: TimerPhase = viewedPhase === 'study' ? 'break' : 'study';
  const otherPhaseTimer = timers[otherPhase];

  const activeSoundMeta =
    AMBIENT_SOUND_OPTIONS.find((s) => s.id === (settings.selectedSound ?? 'rain')) ??
    AMBIENT_SOUND_OPTIONS[0];
  const audioPlaying = brownNoiseOn || rainLayerOn || activeCustomLink !== null;
  const audioTitle = activeCustomLink
    ? activeCustomLink.title
    : brownNoiseOn
      ? activeSoundMeta.title
      : 'Chuva Suave (Camada)';

  // Atalhos globais de teclado (Espaço, B, T, N, M, F, E, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        setTasksDrawerOpen(false);
        setNotesDrawerOpen(false);
        return;
      }

      if (settingsOpen || aestheticsOpen || audioModalOpen || quickEventModalOpen) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (tab === 'marathon') {
          if (marathonStatusRef.current === 'flowing') {
            handleMarathonPause();
          } else {
            handleMarathonStartOrResume();
          }
        } else if (tab === 'focus') {
          handleToggleRun();
        }
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        setTab('focus');
        handleQuickStartAntiInertia();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        setNotesDrawerOpen(false);
        setTasksDrawerOpen((o) => !o);
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setTasksDrawerOpen(false);
        setNotesDrawerOpen((o) => !o);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setAudioModalOpen((o) => !o);
      } else if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        setAestheticsOpen((o) => !o);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void handleTogglePip();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    tab,
    settingsOpen,
    aestheticsOpen,
    audioModalOpen,
    quickEventModalOpen,
    handleToggleRun,
    handleQuickStartAntiInertia,
    handleMarathonPause,
    handleMarathonStartOrResume,
    handleTogglePip,
  ]);

  // Oculta o cabeçalho durante uma atividade ativa (Foco em estudo rodando ou Maratona em fluxo);
  // reaparece imediatamente ao pausar ou entrar em descanso
  const hideHeaderDuringActivity =
    (tab === 'focus' && viewedPhase === 'study' && timers.study.running) ||
    (tab === 'marathon' && marathonStatus === 'flowing');

  const pendingTodayCount =
    todayEvents.filter((e) => !e.completed).length +
    todayPriorities.filter((p) => !p.done).length;

  const isMarathonContext =
    tab === 'marathon' || (marathonStatus !== 'idle' && !timers.study.running);
  const activeNotesValue = isMarathonContext ? marathonNotes : sessionNotes;
  const hasActiveNotes = activeNotesValue.trim().length > 0;

  return (
    <>
      <WallpaperStage
        wallpaper={settings.wallpaper === 'custom' ? 'custom' : 'none'}
        dim={settings.wallpaperDim ?? 0.45}
        ambientEffect={settings.ambientEffect === 'rain' ? 'rain' : 'none'}
        customWallpaperUrl={customWallpaperUrl}
      />

      {/* Barra Vertical Flutuante na Esquerda (Tarefas, Anotações, Música, Flutuante, Estética, Ajustes) */}
      <nav className="left-nav-dock" aria-label="Ações rápidas e ferramentas">
        <button
          type="button"
          className={`left-dock-btn ${tasksDrawerOpen ? 'is-active' : ''}`}
          onClick={() => {
            setNotesDrawerOpen(false);
            setTasksDrawerOpen((o) => !o);
          }}
          title="Pendências de hoje"
          aria-label="Pendências de hoje"
        >
          <ListChecks size={18} />
          <span className="left-dock-label">Tarefas</span>
          {pendingTodayCount > 0 && (
            <span className="left-dock-badge">{pendingTodayCount}</span>
          )}
        </button>

        <button
          type="button"
          className={`left-dock-btn ${notesDrawerOpen ? 'is-active' : ''}`}
          onClick={() => {
            setTasksDrawerOpen(false);
            setNotesDrawerOpen((o) => !o);
          }}
          title="Anotação da sessão"
          aria-label="Anotação da sessão"
        >
          <FileText size={18} />
          <span className="left-dock-label">Notas</span>
          {hasActiveNotes && <span className="left-dock-dot" aria-hidden="true" />}
        </button>

        <button
          type="button"
          className={`left-dock-btn ${audioPlaying || audioModalOpen ? 'is-active' : ''}`}
          onClick={() => setAudioModalOpen(true)}
          title={audioPlaying ? `Tocando: ${audioTitle}` : 'Música e sons ambientes'}
          aria-label="Música e sons ambientes"
        >
          {audioPlaying ? <Volume2 size={18} /> : <Music size={18} />}
          <span className="left-dock-label">Música</span>
          {audioPlaying && <span className="left-dock-dot" aria-hidden="true" />}
        </button>

        <button
          type="button"
          className={`left-dock-btn ${pipOpen ? 'is-active' : ''}`}
          onClick={() => void handleTogglePip()}
          disabled={!pipTimer.isSupported()}
          title="Abrir mini-timer em janela flutuante"
          aria-label="Abrir em janela flutuante"
        >
          <PictureInPicture2 size={18} />
          <span className="left-dock-label">Flutuante</span>
        </button>

        <span className="left-dock-divider" aria-hidden="true" />

        <button
          type="button"
          className={`left-dock-btn ${aestheticsOpen ? 'is-active' : ''}`}
          onClick={() => setAestheticsOpen(true)}
          title="Estética: paleta neon e papel de fundo"
          aria-label="Estética"
        >
          <Palette size={18} />
          <span className="left-dock-label">Estética</span>
        </button>

        <button
          type="button"
          className={`left-dock-btn ${settingsOpen ? 'is-active' : ''}`}
          onClick={() => setSettingsOpen(true)}
          title="Configurações e backup"
          aria-label="Configurações"
        >
          <Settings size={18} />
          <span className="left-dock-label">Ajustes</span>
        </button>
      </nav>

      <div className="app-shell">
        <header className={`topbar ${hideHeaderDuringActivity ? 'is-hidden' : ''}`}>
          <button
            type="button"
            className="brand"
            onClick={() => setTab('focus')}
            title="Ir para Foco"
            aria-label="Apex — ir para Foco"
          >
            <span className="brand-mark" aria-hidden="true">
              <img src="./icon.svg" alt="" width={26} height={26} />
            </span>
            <span className="brand-name">Apex</span>
          </button>

          <SlidingTabs
            ariaLabel="Navegação principal"
            className="nav-tabs"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'focus', label: 'Foco', icon: <Timer size={15} /> },
              { value: 'marathon', label: 'Maratona', icon: <Flame size={15} /> },
              { value: 'calendar', label: 'Calendário', icon: <Calendar size={15} /> },
              { value: 'analytics', label: 'Relatório', icon: <BarChart3 size={15} /> },
            ]}
          />

          <span className="topbar-spacer" aria-hidden="true" />
        </header>

        <main className="main-content">
          {tab === 'focus' && (
            <FocusView
              phase={viewedPhase}
              remainingSeconds={currentTimer.remainingSeconds}
              totalSeconds={currentTimer.totalSeconds}
              running={currentTimer.running}
              isBlitz={isBlitz}
              otherPhaseRunning={otherPhaseTimer.running}
              otherPhaseRemainingSeconds={otherPhaseTimer.remainingSeconds}
              label={label}
              autoSavedMinutes={autoSavedMinutes}
              todayStudiedMinutes={todayStudiedMinutes}
              dailyGoalMinutes={settings.dailyGoalMinutes ?? 120}
              onPhaseChange={handlePhaseChange}
              onToggleRun={handleToggleRun}
              onReset={handleReset}
              onLabelChange={setLabel}
              onSetExactSeconds={handleSetExactSeconds}
              onQuickStartAntiInertia={handleQuickStartAntiInertia}
            />
          )}

          {tab === 'marathon' && (
            <MarathonView
              status={marathonStatus}
              flowSeconds={marathonFlowSeconds}
              currentBreakSeconds={marathonCurrentBreakSeconds}
              totalBreakSeconds={marathonTotalBreakSeconds}
              breakCount={marathonBreakCount}
              label={marathonLabel}
              autoSavedMinutes={marathonAutoSavedMinutes}
              onStartOrResume={handleMarathonStartOrResume}
              onPause={handleMarathonPause}
              onStartBreak={handleMarathonStartBreak}
              onFinishMarathon={() => void handleFinishMarathon()}
              onDiscardMarathon={resetMarathonState}
              onLabelChange={setMarathonLabel}
            />
          )}

        {tab === 'calendar' && (
          <CalendarView
            subView={calendarSubView}
            onSubViewChange={setCalendarSubView}
            events={events}
            sessions={sessions}
            selectedDate={selectedDate}
            allPriorities={allPriorities}
            recurringDailyGoals={settings.recurringDailyGoals ?? []}
            customCategories={settings.customCategories ?? []}
            notificationStatus={notificationStatus}
            onSelectDate={setSelectedDate}
            onSaveEvent={(ev) => {
              void apexRepo.saveEvent(ev);
              setEvents((prev) => {
                const exists = prev.some((e) => e.id === ev.id);
                return exists ? prev.map((e) => (e.id === ev.id ? ev : e)) : [...prev, ev];
              });
            }}
            onDeleteEvent={(id) => {
              recordDeletedId(id);
              void apexRepo.deleteEvent(id);
              setEvents((prev) => prev.filter((e) => e.id !== id));
            }}
            onSavePriorities={handleSavePriorities}
            onAddRecurringGoal={handleAddRecurringGoal}
            onRemoveRecurringGoal={handleRemoveRecurringGoal}
            onDeletePriorityItem={handleDeletePriorityItem}
            onAddCustomCategory={(newCategory) => {
              const trimmed = newCategory.trim();
              if (!trimmed) return;
              const current = settings.customCategories ?? [];
              const exists = current.some((c) => c.toLowerCase() === trimmed.toLowerCase());
              if (exists) return;
              handleUpdateSettings({ customCategories: [...current, trimmed] });
            }}
            onStartFocusFromEvent={handleStartFocusFromEvent}
            onStartFocusFromGoal={handleStartFocusFromGoal}
            onRequestNotificationPermission={() => void handleRequestNotifications()}
          />
        )}

        {tab === 'analytics' && (
          <AnalyticsView
            sessions={sessions}
            events={events}
            todayGoals={todayPriorities}
            customCategories={settings.customCategories ?? []}
            onOpenPending={() => {
              setCalendarSubView('pending');
              setTab('calendar');
            }}
            onOpenGoals={() => {
              setCalendarSubView('goals');
              setTab('calendar');
            }}
            onAddCustomCategory={(newCategory) => {
              const trimmed = newCategory.trim();
              if (!trimmed) return;
              const current = settings.customCategories ?? [];
              const exists = current.some((c) => c.toLowerCase() === trimmed.toLowerCase());
              if (exists) return;
              handleUpdateSettings({ customCategories: [...current, trimmed] });
            }}
            onSaveSession={(sess, isEdit) => {
              void upsertSession(sess);
              pushToast(
                isEdit ? 'Sessão atualizada' : 'Atividade registrada',
                isEdit
                  ? `"${sess.label}" atualizada automaticamente.`
                  : `${sess.durationMinutes} min adicionados ao histórico.`
              );
            }}
            onDeleteSession={(id) => {
              recordDeletedId(id);
              void apexRepo.deleteSession(id);
              setSessions((prev) => prev.filter((s) => s.id !== id));
            }}
          />
        )}
      </main>

        {/* Gaveta Lateral de Organização (Metas Diárias & Pendências de Hoje) */}
        {tasksDrawerOpen && (
          <div
            className="hero-drawer-backdrop"
            onClick={() => setTasksDrawerOpen(false)}
            role="presentation"
          >
            <aside
              className="hero-drawer"
              onClick={(e) => e.stopPropagation()}
              aria-label="Metas diárias e pendências de hoje"
            >
              <div className="hero-drawer-head">
                <h3>Organização de hoje</h3>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setTasksDrawerOpen(false)}
                  aria-label="Fechar organização de hoje"
                >
                  <X size={17} />
                </button>
              </div>

              <div className="hero-drawer-body">
                {/* 1. Card de Metas Diárias */}
                <div className="side-card">
                  <div className="side-card-head">
                    <h2 className="side-card-title">
                      <Target size={16} />
                      <span>Metas diárias</span>
                    </h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="side-card-tag">
                        {todayPriorities.length === 0
                          ? 'Sem metas'
                          : `${todayPriorities.filter((g) => g.done).length}/${todayPriorities.length} concluídas`}
                      </span>
                      <button
                        type="button"
                        className="mini-action"
                        onClick={() => {
                          setTasksDrawerOpen(false);
                          setCalendarSubView('goals');
                          setTab('calendar');
                        }}
                        title="Abrir painel completo de metas diárias"
                      >
                        <span>Gerenciar</span>
                      </button>
                    </div>
                  </div>

                  {todayPriorities.length > 0 && (
                    <div className="goal-progress-track" aria-hidden="true" style={{ marginBottom: 2 }}>
                      <div
                        className="goal-progress-fill"
                        style={{
                          width: `${Math.round(
                            (todayPriorities.filter((g) => g.done).length /
                              todayPriorities.length) *
                              100
                          )}%`,
                        }}
                      />
                    </div>
                  )}

                  <form
                    style={{ display: 'flex', gap: 6 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const text = drawerGoalDraft.trim();
                      if (!text) return;
                      if (drawerGoalRecurring) {
                        handleAddRecurringGoal({
                          id: uid('rgoal'),
                          text,
                          createdDate: todayKey,
                        });
                      } else {
                        const stored =
                          allPriorities.find((r) => r.date === todayKey)?.items ?? [];
                        handleSavePriorities(todayKey, [
                          ...stored,
                          {
                            id: uid('goal'),
                            text,
                            done: false,
                            updatedAt: new Date().toISOString(),
                          },
                        ]);
                      }
                      setDrawerGoalDraft('');
                    }}
                  >
                    <input
                      type="text"
                      className="input"
                      value={drawerGoalDraft}
                      onChange={(e) => setDrawerGoalDraft(e.target.value)}
                      placeholder="Adicionar meta de hoje..."
                      maxLength={90}
                    />
                    <button
                      type="button"
                      className={`mini-action ${drawerGoalRecurring ? 'is-recurring-on' : ''}`}
                      style={{ height: 'auto', padding: '0 10px' }}
                      onClick={() => setDrawerGoalRecurring((v) => !v)}
                      title={
                        drawerGoalRecurring
                          ? 'Repetir todos os dias (ativo)'
                          : 'Clique para repetir esta meta todos os dias'
                      }
                      aria-label="Repetir todos os dias"
                    >
                      <Repeat size={14} />
                    </button>
                    <button
                      type="submit"
                      className="btn btn-secondary"
                      style={{ padding: '0 12px' }}
                      disabled={!drawerGoalDraft.trim()}
                      aria-label="Adicionar meta diária"
                    >
                      <Plus size={16} />
                    </button>
                  </form>

                  {todayPriorities.length > 0 && (
                    <div className="today-pending-list">
                      {todayPriorities.map((goal) => {
                        const tone = getCategoryTone(goal.category);
                        return (
                          <div
                            key={goal.id}
                            className={`today-pending-item ${goal.done ? 'is-done' : ''}`}
                          >
                            <div className="today-pending-left">
                              <button
                                type="button"
                                className={`check-circle ${goal.done ? 'checked' : ''}`}
                                style={{ marginTop: 2 }}
                                onClick={() => {
                                  const stored =
                                    allPriorities.find((r) => r.date === todayKey)?.items ?? [];
                                  handleSavePriorities(
                                    todayKey,
                                    toggleDailyGoalItem(todayKey, goal, stored)
                                  );
                                }}
                                aria-label="Concluir meta diária"
                              >
                                {goal.done && <Check size={12} strokeWidth={3} />}
                              </button>
                              <div className="today-pending-info">
                                <span className="today-pending-title">{goal.text}</span>
                                {(goal.recurringGoalId || goal.category) && (
                                  <div className="today-pending-meta">
                                    {goal.recurringGoalId && (
                                      <span className="goal-recurring-pill">
                                        <Repeat size={9} />
                                        Fixa
                                      </span>
                                    )}
                                    {goal.category && (
                                      <span
                                        className="category-pill"
                                        style={{
                                          color: tone.accent,
                                          background: tone.bg,
                                          borderColor: tone.border,
                                        }}
                                      >
                                        {goal.category}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 5,
                                flexShrink: 0,
                              }}
                            >
                              {!goal.done && (
                                <button
                                  type="button"
                                  className="mini-action accent"
                                  onClick={() => {
                                    setTasksDrawerOpen(false);
                                    handleStartFocusFromGoal(goal);
                                  }}
                                  title="Carregar esta meta no cronômetro"
                                >
                                  <Play size={11} />
                                  <span>Focar</span>
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-ghost"
                                style={{ padding: 4 }}
                                onClick={() => {
                                  if (goal.recurringGoalId) {
                                    handleRemoveRecurringGoal(goal.recurringGoalId);
                                  } else {
                                    handleDeletePriorityItem(todayKey, goal.id);
                                  }
                                }}
                                aria-label="Remover meta"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 2. Card de Pendências com Horário (Agenda de Hoje) */}
                <div className="side-card">
                  <div className="side-card-head">
                    <h2 className="side-card-title">
                      <ListChecks size={16} />
                      <span>Pendências com horário</span>
                    </h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="side-card-tag">
                        {todayEvents.filter((e) => !e.completed).length === 0
                          ? 'Tudo livre'
                          : `${todayEvents.filter((e) => !e.completed).length} ${
                              todayEvents.filter((e) => !e.completed).length === 1
                                ? 'pendente'
                                : 'pendentes'
                            }`}
                      </span>
                      <button
                        type="button"
                        className="mini-action accent"
                        onClick={() => {
                          setQuickEditingEvent(null);
                          setQuickEventModalOpen(true);
                        }}
                        title="Adicionar nova pendência para hoje"
                      >
                        <Plus size={13} />
                        <span>Nova</span>
                      </button>
                    </div>
                  </div>

                  {todayEvents.length === 0 ? (
                    <div className="today-empty">
                      <span>Nenhuma pendência com horário agendada para hoje.</span>
                      <div
                        style={{
                          display: 'flex',
                          gap: 8,
                          flexWrap: 'wrap',
                          justifyContent: 'center',
                        }}
                      >
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '7px 13px', fontSize: '0.8rem' }}
                          onClick={() => {
                            setQuickEditingEvent(null);
                            setQuickEventModalOpen(true);
                          }}
                        >
                          <Plus size={14} />
                          <span>Agendar pendência</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '7px 13px', fontSize: '0.8rem' }}
                          onClick={() => {
                            setTasksDrawerOpen(false);
                            setTab('calendar');
                          }}
                        >
                          <Calendar size={14} />
                          <span>Ver calendário</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="today-pending-list">
                      {todayEvents.map((ev) => {
                        const end = ev.endTime || addMinutesToTime(ev.time, ev.durationMinutes);
                        const tone = getCategoryTone(ev.category);
                        return (
                          <div
                            key={ev.id}
                            className={`today-pending-item ${ev.completed ? 'is-done' : ''}`}
                          >
                            <div className="today-pending-left">
                              <button
                                type="button"
                                className={`check-circle ${ev.completed ? 'checked' : ''}`}
                                style={{ marginTop: 2 }}
                                onClick={() => handleToggleEventComplete(ev)}
                                aria-label="Concluir pendência"
                              >
                                {ev.completed && <Check size={12} strokeWidth={3} />}
                              </button>
                              <div className="today-pending-info">
                                <span className="today-pending-title">{ev.title}</span>
                                <div className="today-pending-meta">
                                  {ev.mode === 'marathon' && (
                                    <span
                                      className="category-pill"
                                      style={{
                                        color: 'var(--accent)',
                                        background: 'var(--accent-soft)',
                                        borderColor: 'var(--border-strong)',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 4,
                                      }}
                                    >
                                      <Flame size={10} />
                                      Maratona
                                    </span>
                                  )}
                                  {ev.category && (
                                    <span
                                      className="category-pill"
                                      style={{
                                        color: tone.accent,
                                        background: tone.bg,
                                        borderColor: tone.border,
                                      }}
                                    >
                                      {ev.category}
                                    </span>
                                  )}
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                    }}
                                  >
                                    <Clock size={11} />
                                    {ev.mode === 'marathon' &&
                                    (!ev.endTime || ev.durationMinutes <= 0)
                                      ? `${ev.time} · Sem limite`
                                      : `${ev.time} – ${end}`}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                flexShrink: 0,
                              }}
                            >
                              <button
                                type="button"
                                className="mini-action"
                                onClick={() => {
                                  setQuickEditingEvent(ev);
                                  setQuickEventModalOpen(true);
                                }}
                                title="Editar pendência"
                                aria-label="Editar pendência"
                              >
                                <Pencil size={12} />
                              </button>
                              {!ev.completed && (
                                <button
                                  type="button"
                                  className="mini-action accent"
                                  onClick={() => {
                                    setTasksDrawerOpen(false);
                                    if (tab === 'marathon' && ev.mode !== 'focus') {
                                      handleLoadEventIntoMarathon(ev);
                                    } else {
                                      handleStartFocusFromEvent(ev);
                                    }
                                  }}
                                  title={
                                    ev.mode === 'marathon'
                                      ? 'Abrir esta pendência no modo Maratona'
                                      : 'Carregar esta pendência no timer'
                                  }
                                >
                                  {ev.mode === 'marathon' ? (
                                    <Flame size={12} />
                                  ) : (
                                    <Play size={12} />
                                  )}
                                  <span>{ev.mode === 'marathon' ? 'Maratona' : 'Focar'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* Gaveta Lateral Dedicada de Anotações (exposta diretamente na barra esquerda) */}
        {notesDrawerOpen && (
          <div
            className="hero-drawer-backdrop"
            onClick={() => setNotesDrawerOpen(false)}
            role="presentation"
          >
            <aside
              className="hero-drawer"
              onClick={(e) => e.stopPropagation()}
              aria-label="Anotações da sessão"
            >
              <div className="hero-drawer-head">
                <h3>{isMarathonContext ? 'Anotação da maratona' : 'Anotação da sessão'}</h3>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setNotesDrawerOpen(false)}
                  aria-label="Fechar anotações"
                >
                  <X size={17} />
                </button>
              </div>

              <div className="hero-drawer-body">
                {/* Checklist rápido de micro-passos da sessão */}
                <div className="side-card">
                  <div className="side-card-head">
                    <h2 className="side-card-title">
                      <ListChecks size={16} />
                      <span>Micro-passos da sessão</span>
                    </h2>
                    {sessionChecklist.some((item) => item.done) && (
                      <button
                        type="button"
                        className="mini-action accent"
                        onClick={() => {
                          const completedLines = sessionChecklist
                            .filter((item) => item.done)
                            .map((item) => `✓ ${item.text}`)
                            .join('\n');
                          if (!completedLines) return;
                          if (isMarathonContext) {
                            setMarathonNotes((prev) =>
                              prev.trim() ? `${prev.trim()}\n${completedLines}` : completedLines
                            );
                          } else {
                            setSessionNotes((prev) =>
                              prev.trim() ? `${prev.trim()}\n${completedLines}` : completedLines
                            );
                          }
                          setSessionChecklist((prev) => prev.filter((item) => !item.done));
                        }}
                        title="Mover itens concluídos para o texto da anotação abaixo"
                      >
                        <Check size={12} />
                        <span>Mover concluídos para nota</span>
                      </button>
                    )}
                  </div>

                  <form
                    style={{ display: 'flex', gap: 8 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const text = checklistDraft.trim();
                      if (!text) return;
                      setSessionChecklist((prev) => [
                        ...prev,
                        { id: uid('chk'), text, done: false },
                      ]);
                      setChecklistDraft('');
                    }}
                  >
                    <input
                      type="text"
                      className="input"
                      value={checklistDraft}
                      onChange={(e) => setChecklistDraft(e.target.value)}
                      placeholder="Adicionar micro-passo para esta sessão..."
                      maxLength={80}
                    />
                    <button
                      type="submit"
                      className="btn btn-secondary"
                      style={{ padding: '0 12px' }}
                      aria-label="Adicionar micro-passo"
                    >
                      <Plus size={16} />
                    </button>
                  </form>

                  {sessionChecklist.length > 0 && (
                    <div className="today-pending-list">
                      {sessionChecklist.map((item) => (
                        <div
                          key={item.id}
                          className={`today-pending-item ${item.done ? 'is-done' : ''}`}
                        >
                          <div className="today-pending-left">
                            <button
                              type="button"
                              className={`check-circle ${item.done ? 'checked' : ''}`}
                              onClick={() =>
                                setSessionChecklist((prev) =>
                                  prev.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c))
                                )
                              }
                              aria-label="Marcar micro-passo"
                            >
                              {item.done && <Check size={12} strokeWidth={3} />}
                            </button>
                            <span className="today-pending-title">{item.text}</span>
                          </div>
                          <button
                            type="button"
                            className="btn-ghost"
                            style={{ padding: 4 }}
                            onClick={() =>
                              setSessionChecklist((prev) => prev.filter((c) => c.id !== item.id))
                            }
                            aria-label="Remover micro-passo"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="side-card">
                  <div className="side-card-head">
                    <h2 className="side-card-title">
                      <FileText size={16} />
                      <span>
                        {isMarathonContext ? 'Notas do fluxo atual' : 'Notas do foco atual'}
                      </span>
                    </h2>
                    <span className="side-card-tag">Opcional · salva automático</span>
                  </div>

                  <textarea
                    className="focus-notes-area"
                    style={{ minHeight: 190 }}
                    value={isMarathonContext ? marathonNotes : sessionNotes}
                    onChange={(e) =>
                      isMarathonContext
                        ? setMarathonNotes(e.target.value)
                        : setSessionNotes(e.target.value)
                    }
                    placeholder="Anote aqui o que quiser sobre este tempo: resumo, onde parou, dúvidas ou próximos passos..."
                    maxLength={500}
                    aria-label="Anotação sobre a sessão atual"
                  />
                </div>
              </div>
            </aside>
          </div>
        )}

        <EventModal
        open={quickEventModalOpen}
        onClose={() => {
          setQuickEventModalOpen(false);
          setQuickEditingEvent(null);
        }}
        editingEvent={quickEditingEvent}
        defaultDate={todayKey}
        defaultStartTime={`${String(new Date().getHours()).padStart(2, '0')}:00`}
        customCategories={settings.customCategories ?? []}
        onSaveEvent={(ev) => {
          const isEdit = events.some((e) => e.id === ev.id);
          void apexRepo.saveEvent(ev);
          setEvents((prev) =>
            isEdit ? prev.map((e) => (e.id === ev.id ? ev : e)) : [...prev, ev]
          );
          pushToast(
            isEdit ? 'Pendência atualizada' : 'Pendência adicionada',
            isEdit
              ? `"${ev.title}" atualizada com sucesso.`
              : `"${ev.title}" salva na sua agenda de hoje.`
          );
        }}
        onDeleteEvent={(id) => {
          recordDeletedId(id);
          void apexRepo.deleteEvent(id);
          setEvents((prev) => prev.filter((e) => e.id !== id));
          pushToast('Pendência excluída', 'A pendência foi removida da sua agenda.');
        }}
        onAddCustomCategory={(newCategory) => {
          const trimmed = newCategory.trim();
          if (!trimmed) return;
          const current = settings.customCategories ?? [];
          const exists = current.some((c) => c.toLowerCase() === trimmed.toLowerCase());
          if (exists) return;
          handleUpdateSettings({ customCategories: [...current, trimmed] });
        }}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        notificationStatus={notificationStatus}
        cloudConfig={cloudConfig}
        cloudStatus={cloudStatus}
        cloudError={cloudError}
        canInstallPwa={deferredInstallPrompt !== null}
        isStandalonePwa={isStandalonePwa}
        onUpdateSettings={handleUpdateSettings}
        onConnectAndSyncCloud={(token) => {
          const nextCfg: CloudSyncConfig = {
            enabled: true,
            githubToken: token,
            gistId: cloudConfig.gistId,
            lastSyncedAt: null,
          };
          saveCloudConfig(nextCfg);
          setCloudConfig(nextCfg);
          void performCloudSync(nextCfg, true);
        }}
        onSyncCloudNow={() => void performCloudSync(cloudConfig, false)}
        onDisconnectCloud={() => {
          disconnectCloud();
          setCloudConfig({ enabled: false, githubToken: '', gistId: '', lastSyncedAt: null });
          setCloudStatus('idle');
          setCloudError('');
          pushToast('Nuvem desconectada', 'Seus dados continuam salvos neste dispositivo.');
        }}
        onInstallPwa={() => {
          if (!deferredInstallPrompt) return;
          void deferredInstallPrompt.prompt();
          void deferredInstallPrompt.userChoice.then(() => {
            setDeferredInstallPrompt(null);
          });
        }}
        onRequestNotifications={() => void handleRequestNotifications()}
      />

        <AestheticsModal
          open={aestheticsOpen}
          onClose={() => setAestheticsOpen(false)}
          accentPalette={settings.accentPalette ?? 'white'}
          neonEnabled={settings.neonEnabled ?? true}
          wallpaper={settings.wallpaper === 'custom' ? 'custom' : 'none'}
          wallpaperDim={settings.wallpaperDim ?? 0.45}
          ambientEffect={settings.ambientEffect === 'rain' ? 'rain' : 'none'}
          customWallpaperUrl={customWallpaperUrl}
          onChangePalette={(accentPalette) => handleUpdateSettings({ accentPalette })}
          onToggleNeon={(neonEnabled) => handleUpdateSettings({ neonEnabled })}
          onChangeWallpaper={(wallpaper) => handleUpdateSettings({ wallpaper })}
          onChangeWallpaperDim={(wallpaperDim) => handleUpdateSettings({ wallpaperDim })}
          onChangeAmbientEffect={(ambientEffect) => handleUpdateSettings({ ambientEffect })}
          onUploadCustomWallpaper={(dataUrl) => {
            try {
              localStorage.setItem(CUSTOM_WALLPAPER_STORAGE_KEY, dataUrl);
              setCustomWallpaperUrl(dataUrl);
              handleUpdateSettings({ wallpaper: 'custom' });
              pushToast('Foto aplicada', 'Seu papel de fundo personalizado foi salvo.');
            } catch {
              pushToast(
                'Imagem muito grande',
                'Escolha uma imagem menor para salvar no armazenamento local.'
              );
            }
          }}
          onClearCustomWallpaper={() => {
            try {
              localStorage.removeItem(CUSTOM_WALLPAPER_STORAGE_KEY);
            } catch {
              // ignore
            }
            setCustomWallpaperUrl(null);
            if (settings.wallpaper === 'custom') {
              handleUpdateSettings({ wallpaper: 'none' });
            }
          }}
        />

        <AudioModal
          open={audioModalOpen}
          onClose={() => setAudioModalOpen(false)}
          playing={brownNoiseOn}
          selectedSound={settings.selectedSound ?? 'rain'}
          volume={settings.brownNoiseVolume}
          rainLayerOn={rainLayerOn}
          rainLayerVolume={settings.rainLayerVolume ?? 0.25}
          customLinks={settings.customAudioLinks ?? []}
          activeCustomLink={activeCustomLink}
          onTogglePlay={() => handleToggleBrownNoise(!brownNoiseOn)}
          onSelectSound={handleSelectAmbientSound}
          onVolumeChange={handleBrownNoiseVolumeChange}
          onToggleRainLayer={handleToggleRainLayer}
          onRainLayerVolumeChange={handleRainLayerVolumeChange}
          onAddCustomLink={(link) => {
            const current = settings.customAudioLinks ?? [];
            handleUpdateSettings({ customAudioLinks: [link, ...current] });
          }}
          onRemoveCustomLink={(id) => {
            const current = settings.customAudioLinks ?? [];
            handleUpdateSettings({
              customAudioLinks: current.filter((item) => item.id !== id),
            });
            if (activeCustomLink?.id === id) {
              setActiveCustomLink(null);
            }
          }}
          onSelectCustomLink={(link) => {
            setActiveCustomLink(link);
          }}
        />

        <FloatingRoundTimer
          open={pipOpen}
          phase={activeDisplayPhase}
          remainingSeconds={activeDisplaySeconds}
          totalSeconds={activeDisplayTotalSeconds}
          running={activeDisplayRunning}
          onToggleRun={() => {
            if (marathonStatusRef.current === 'flowing') {
              handleMarathonPause();
            } else if (
              marathonStatusRef.current === 'paused' ||
              marathonStatusRef.current === 'resting'
            ) {
              handleMarathonStartOrResume();
            } else {
              const runningPhase: TimerPhase = timersRef.current.study.running
                ? 'study'
                : timersRef.current.break.running
                  ? 'break'
                  : viewedPhaseRef.current;
              toggleRunForPhase(runningPhase);
            }
          }}
          onSwitchPhase={() => {
            if (
              marathonStatusRef.current === 'flowing' ||
              marathonStatusRef.current === 'paused'
            ) {
              handleMarathonStartBreak();
            } else if (marathonStatusRef.current === 'resting') {
              handleMarathonStartOrResume();
            } else {
              const next: TimerPhase = viewedPhaseRef.current === 'study' ? 'break' : 'study';
              setViewedPhase(next);
            }
          }}
          onClose={() => {
            pipTimer.close();
            setPipOpen(false);
          }}
        />

        <FloatingEmbedPlayer
          link={activeCustomLink}
          onClose={() => setActiveCustomLink(null)}
        />

        <div className="toast-stack" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast t-toast ${t.open ? 'is-open' : ''}`}>
              <div>
                <div className="toast-title">{t.title}</div>
                <div className="toast-body">{t.body}</div>
              </div>
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: 2 }}
                onClick={() => dismissToast(t.id)}
                aria-label="Fechar aviso"
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export default App;
