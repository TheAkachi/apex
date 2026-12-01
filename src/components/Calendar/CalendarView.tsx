import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bell,
  Calendar as CalendarIcon,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clock,
  Flame,
  Pencil,
  Play,
  Plus,
  Repeat,
  Target,
  Trash2,
} from 'lucide-react';
import type { NotificationStatus } from '../../services/notifications';
import {
  DEFAULT_CATEGORIES,
  type CalendarEvent,
  type DailyPrioritiesRecord,
  type DailyPriority,
  type RecurringDailyGoal,
  type StudySession,
} from '../../types/models';
import { getCategoryTone } from '../../utils/categoryStyle';
import {
  getCarryOverGoals,
  getEffectiveDailyGoals,
  toggleDailyGoalItem,
} from '../../utils/dailyGoals';
import {
  addMinutesToTime,
  formatDateLongPt,
  formatLocalDate,
  formatMinutesHuman,
  formatMonthYearPt,
  parseLocalDate,
  uid,
} from '../../utils/date';
import { SlidingTabs } from '../ui/SlidingTabs';
import { EventModal } from './EventModal';
import { WeekSchedule } from './WeekSchedule';
import './CalendarView.css';

export type CalendarSubView = 'agenda' | 'goals' | 'pending';

interface CalendarViewProps {
  subView: CalendarSubView;
  onSubViewChange: (next: CalendarSubView) => void;
  events: CalendarEvent[];
  sessions: StudySession[];
  selectedDate: string;
  allPriorities: DailyPrioritiesRecord[];
  recurringDailyGoals: RecurringDailyGoal[];
  customCategories: string[];
  notificationStatus: NotificationStatus;
  onSelectDate: (date: string) => void;
  onSaveEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
  onSavePriorities: (date: string, items: DailyPriority[]) => void;
  onAddRecurringGoal: (goal: RecurringDailyGoal) => void;
  onRemoveRecurringGoal: (id: string) => void;
  onDeletePriorityItem: (date: string, id: string) => void;
  onAddCustomCategory: (category: string) => void;
  onStartFocusFromEvent: (event: CalendarEvent) => void;
  onStartFocusFromGoal: (goal: DailyPriority) => void;
  onRequestNotificationPermission: () => void;
}

type PendingFilter = 'open' | 'resolved' | 'all';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function CalendarView({
  subView,
  onSubViewChange,
  events,
  sessions,
  selectedDate,
  allPriorities,
  recurringDailyGoals,
  customCategories,
  notificationStatus,
  onSelectDate,
  onSaveEvent,
  onDeleteEvent,
  onSavePriorities,
  onAddRecurringGoal,
  onRemoveRecurringGoal,
  onDeletePriorityItem,
  onAddCustomCategory,
  onStartFocusFromEvent,
  onStartFocusFromGoal,
  onRequestNotificationPermission,
}: CalendarViewProps) {
  const todayStr = formatLocalDate(new Date());
  const selectedParsed = parseLocalDate(selectedDate);
  const [pendingFilter, setPendingFilter] = useState<PendingFilter>('open');
  const [viewYear, setViewYear] = useState(selectedParsed.getFullYear());
  const [viewMonth, setViewMonth] = useState(selectedParsed.getMonth());

  // Campos para adicionar meta no painel lateral do dia (visão Mês)
  const [sidebarGoalDraft, setSidebarGoalDraft] = useState('');
  const [sidebarGoalRecurring, setSidebarGoalRecurring] = useState(false);

  // Campos para adicionar meta na visão dedicada de Metas Diárias
  const [mainGoalDraft, setMainGoalDraft] = useState('');
  const [mainGoalCategory, setMainGoalCategory] = useState('');
  const [mainGoalRecurring, setMainGoalRecurring] = useState(false);

  // Modal de criar / editar pendência (reutiliza EventModal)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [modalDefaultDate, setModalDefaultDate] = useState(selectedDate);
  const [modalDefaultStartTime, setModalDefaultStartTime] = useState('09:00');

  const availableCategories = useMemo(() => {
    const merged: string[] = [...DEFAULT_CATEGORIES];
    for (const c of customCategories) {
      if (!merged.some((item) => item.toLowerCase() === c.toLowerCase())) {
        merged.push(c);
      }
    }
    return merged;
  }, [customCategories]);

  const selectedDayGoals = useMemo(
    () => getEffectiveDailyGoals(selectedDate, allPriorities, recurringDailyGoals),
    [selectedDate, allPriorities, recurringDailyGoals]
  );

  const todayGoals = useMemo(
    () => getEffectiveDailyGoals(todayStr, allPriorities, recurringDailyGoals),
    [todayStr, allPriorities, recurringDailyGoals]
  );

  const carryOverGoals = useMemo(
    () => getCarryOverGoals(todayStr, allPriorities),
    [todayStr, allPriorities]
  );

  const openTodayGoalsCount = useMemo(
    () => todayGoals.filter((g) => !g.done).length,
    [todayGoals]
  );

  const doneTodayGoalsCount = useMemo(
    () => todayGoals.filter((g) => g.done).length,
    [todayGoals]
  );

  const eventDatesSet = useMemo(() => new Set(events.map((e) => e.date)), [events]);
  const studyDatesSet = useMemo(() => new Set(sessions.map((s) => s.date)), [sessions]);
  const goalDatesSet = useMemo(() => {
    const set = new Set<string>();
    for (const r of allPriorities) {
      if (r.items.length > 0) set.add(r.date);
    }
    return set;
  }, [allPriorities]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const cells: { dateStr: string; day: number; outside: boolean }[] = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, prevMonthDays - i);
      cells.push({ dateStr: formatLocalDate(d), day: d.getDate(), outside: true });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(viewYear, viewMonth, d);
      cells.push({ dateStr: formatLocalDate(dateObj), day: d, outside: false });
    }

    const trailing = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= trailing; d++) {
      const dateObj = new Date(viewYear, viewMonth + 1, d);
      cells.push({ dateStr: formatLocalDate(dateObj), day: d, outside: true });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const dayEvents = useMemo(
    () =>
      events
        .filter((e) => e.date === selectedDate)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [events, selectedDate]
  );

  const pendingEventsCount = useMemo(
    () => events.filter((e) => !e.completed).length,
    [events]
  );

  const resolvedEventsCount = useMemo(
    () => events.filter((e) => e.completed).length,
    [events]
  );

  const overdueEventsCount = useMemo(
    () => events.filter((e) => !e.completed && e.date < todayStr).length,
    [events, todayStr]
  );

  const filteredReportEvents = useMemo(() => {
    const list =
      pendingFilter === 'open'
        ? events.filter((e) => !e.completed)
        : pendingFilter === 'resolved'
          ? events.filter((e) => e.completed)
          : events;
    return [...list].sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  }, [events, pendingFilter]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const jumpToToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    onSelectDate(formatLocalDate(now));
  };

  const handleAddSidebarGoal = (e: FormEvent) => {
    e.preventDefault();
    const text = sidebarGoalDraft.trim();
    if (!text) return;

    if (sidebarGoalRecurring) {
      onAddRecurringGoal({
        id: uid('rgoal'),
        text,
        createdDate: selectedDate < todayStr ? selectedDate : todayStr,
      });
    } else {
      const stored = allPriorities.find((r) => r.date === selectedDate)?.items ?? [];
      onSavePriorities(selectedDate, [
        ...stored,
        { id: uid('goal'), text, done: false, updatedAt: new Date().toISOString() },
      ]);
    }
    setSidebarGoalDraft('');
  };

  const handleAddMainGoal = (e: FormEvent) => {
    e.preventDefault();
    const text = mainGoalDraft.trim();
    if (!text) return;

    const category = mainGoalCategory || undefined;
    if (mainGoalRecurring) {
      onAddRecurringGoal({
        id: uid('rgoal'),
        text,
        category,
        createdDate: todayStr,
      });
    } else {
      const stored = allPriorities.find((r) => r.date === todayStr)?.items ?? [];
      onSavePriorities(todayStr, [
        ...stored,
        {
          id: uid('goal'),
          text,
          category,
          done: false,
          updatedAt: new Date().toISOString(),
        },
      ]);
    }

    setMainGoalDraft('');
  };

  const handleToggleGoal = (date: string, goal: DailyPriority) => {
    const stored = allPriorities.find((r) => r.date === date)?.items ?? [];
    onSavePriorities(date, toggleDailyGoalItem(date, goal, stored));
  };

  const handleDeleteGoal = (date: string, goal: DailyPriority) => {
    if (goal.recurringGoalId) {
      onRemoveRecurringGoal(goal.recurringGoalId);
      return;
    }
    onDeletePriorityItem(date, goal.id);
  };

  const handleMoveGoalToToday = (fromDate: string, goal: DailyPriority) => {
    // Remove da data antiga e adiciona em hoje
    onDeletePriorityItem(fromDate, goal.id);
    const todayStored = allPriorities.find((r) => r.date === todayStr)?.items ?? [];
    onSavePriorities(todayStr, [
      ...todayStored,
      {
        ...goal,
        id: uid('goal'),
        done: false,
        updatedAt: new Date().toISOString(),
      },
    ]);
  };

  const handleMoveAllCarryOverToToday = () => {
    if (carryOverGoals.length === 0) return;
    const byDate = new Map<string, Set<string>>();
    for (const entry of carryOverGoals) {
      const set = byDate.get(entry.date) ?? new Set<string>();
      set.add(entry.goal.id);
      byDate.set(entry.date, set);
    }

    for (const [date, idsToRemove] of byDate.entries()) {
      for (const id of idsToRemove) {
        onDeletePriorityItem(date, id);
      }
    }

    const todayStored = allPriorities.find((r) => r.date === todayStr)?.items ?? [];
    const movedItems: DailyPriority[] = carryOverGoals.map(({ goal }) => ({
      ...goal,
      id: uid('goal'),
      done: false,
      updatedAt: new Date().toISOString(),
    }));
    onSavePriorities(todayStr, [...todayStored, ...movedItems]);
  };

  const getEventEndTime = (ev: CalendarEvent): string =>
    ev.endTime || addMinutesToTime(ev.time, ev.durationMinutes);

  const openNewEventModal = (defaultDate = selectedDate, defaultStartTime = '09:00') => {
    setEditingEvent(null);
    setModalDefaultDate(defaultDate);
    setModalDefaultStartTime(defaultStartTime);
    setModalOpen(true);
  };

  const openEditEventModal = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setModalDefaultDate(ev.date);
    setModalDefaultStartTime(ev.time);
    setModalOpen(true);
  };

  const reminderLabel = (mins: number | null) => {
    if (mins === null) return null;
    if (mins === 0) return 'Na hora';
    return `${mins} min antes`;
  };

  const formatShortDateChip = (dateStr: string) => {
    if (dateStr === todayStr) return 'Hoje';
    return parseLocalDate(dateStr).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });
  };

  const renderGoalItem = (goal: DailyPriority, date: string) => {
    const tone = getCategoryTone(goal.category);
    return (
      <div key={goal.id} className={`priority-item ${goal.done ? 'is-done' : ''}`}>
        <button
          type="button"
          className={`check-circle ${goal.done ? 'checked' : ''}`}
          onClick={() => handleToggleGoal(date, goal)}
          aria-label="Concluir meta diária"
        >
          {goal.done && <Check size={12} strokeWidth={3} />}
        </button>

        <div className="goal-item-body">
          <span className="priority-text">{goal.text}</span>
          {(goal.category || goal.recurringGoalId) && (
            <div className="goal-item-badges">
              {goal.recurringGoalId && (
                <span className="goal-recurring-pill" title="Meta fixa que se repete todos os dias">
                  <Repeat size={10} />
                  <span>Todos os dias</span>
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

        <div className="goal-item-actions">
          {!goal.done && (
            <button
              type="button"
              className="mini-action accent"
              onClick={() => onStartFocusFromGoal(goal)}
              title="Focar nesta meta agora"
            >
              <Play size={11} />
              <span>Focar</span>
            </button>
          )}
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: 4 }}
            onClick={() => handleDeleteGoal(date, goal)}
            title={
              goal.recurringGoalId
                ? 'Remover meta fixa diária'
                : 'Remover meta deste dia'
            }
            aria-label="Remover meta"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    );
  };

  const renderEventCard = (ev: CalendarEvent, showDateChip = false) => {
    const remText = reminderLabel(ev.reminderMinutesBefore);
    const end = getEventEndTime(ev);
    const tone = getCategoryTone(ev.category);
    const isOverdue = !ev.completed && ev.date < todayStr;
    const isToday = ev.date === todayStr;

    return (
      <div key={ev.id} className={`event-item ${ev.completed ? 'is-done' : ''}`}>
        <div className="event-left">
          <button
            type="button"
            className={`check-circle ${ev.completed ? 'checked' : ''}`}
            style={{ marginTop: 2 }}
            onClick={() =>
              onSaveEvent({
                ...ev,
                completed: !ev.completed,
                manualUncompleted: !ev.completed ? undefined : true,
              })
            }
            aria-label="Concluir bloco"
          >
            {ev.completed && <Check size={12} strokeWidth={3} />}
          </button>

          <div className="event-info">
            <div className="event-title">{ev.title}</div>
            <div className="event-meta">
              {showDateChip && (
                <span
                  className={`date-chip ${isOverdue ? 'is-overdue' : isToday ? 'is-today' : ''}`}
                >
                  {formatShortDateChip(ev.date)}
                </span>
              )}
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
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Clock size={12} />
                {ev.mode === 'marathon' && (!ev.endTime || ev.durationMinutes <= 0)
                  ? `${ev.time} · Sem limite`
                  : `${ev.time} – ${end} · ${formatMinutesHuman(ev.durationMinutes)}`}
              </span>
              {remText && (
                <span className="event-badge">
                  <Bell size={11} />
                  {remText}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="event-actions">
          <button
            type="button"
            className="mini-action accent"
            onClick={() => onStartFocusFromEvent(ev)}
            title={
              ev.mode === 'marathon'
                ? 'Iniciar esta pendência na Maratona'
                : 'Iniciar este bloco no Timer'
            }
          >
            {ev.mode === 'marathon' ? <Flame size={12} /> : <Play size={12} />}
            <span>{ev.mode === 'marathon' ? 'Maratona' : 'Focar'}</span>
          </button>
          <button
            type="button"
            className="mini-action"
            onClick={() => openEditEventModal(ev)}
            title="Editar horário e detalhes"
            aria-label="Editar compromisso"
          >
            <Pencil size={13} />
          </button>
          <button
            type="button"
            className="mini-action"
            onClick={() => onDeleteEvent(ev.id)}
            aria-label="Excluir compromisso"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    );
  };

  const selectedGoalsDoneCount = selectedDayGoals.filter((g) => g.done).length;
  const selectedGoalsPct =
    selectedDayGoals.length > 0
      ? Math.round((selectedGoalsDoneCount / selectedDayGoals.length) * 100)
      : 0;

  const todayGoalsPct =
    todayGoals.length > 0 ? Math.round((doneTodayGoalsCount / todayGoals.length) * 100) : 0;

  return (
    <section className="calendar-wrapper" aria-label="Calendário, metas diárias e pendências">
      <div className="calendar-top-bar">
        <SlidingTabs
          ariaLabel="Visão do calendário"
          value={subView}
          onChange={onSubViewChange}
          items={[
            { value: 'agenda', label: 'Mês', icon: <CalendarIcon size={14} /> },
            {
              value: 'goals',
              label:
                openTodayGoalsCount > 0
                  ? `Metas (${openTodayGoalsCount})`
                  : 'Metas diárias',
              icon: <Target size={14} />,
            },
            {
              value: 'pending',
              label: pendingEventsCount > 0 ? `Pendências (${pendingEventsCount})` : 'Pendências',
              icon: <CalendarRange size={14} />,
            },
          ]}
        />

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => openNewEventModal(subView === 'agenda' ? selectedDate : todayStr)}
        >
          <Plus size={16} />
          <span>Agendar bloco</span>
        </button>
      </div>

      {subView === 'goals' ? (
        <div className="pending-section-stack">
          <div className="pending-summary-grid">
            <div className="pending-stat-card">
              <div className="pending-stat-info">
                <span className="pending-stat-label">
                  <Target size={14} /> Metas de hoje concluídas
                </span>
                <span className="pending-stat-sub">
                  {todayGoals.length === 0
                    ? 'Adicione suas metas para guiar o dia'
                    : openTodayGoalsCount === 0
                      ? '100% das metas de hoje cumpridas!'
                      : `Faltam ${openTodayGoalsCount} ${
                          openTodayGoalsCount === 1 ? 'meta' : 'metas'
                        } hoje`}
                </span>
              </div>
              <span className="pending-stat-value accent">
                {doneTodayGoalsCount}/{todayGoals.length}
              </span>
            </div>

            <div className="pending-stat-card">
              <div className="pending-stat-info">
                <span className="pending-stat-label">
                  <Repeat size={14} /> Metas fixas (Todos os dias)
                </span>
                <span className="pending-stat-sub">
                  {recurringDailyGoals.length > 0
                    ? 'Renovadas automaticamente a cada novo dia'
                    : 'Hábitos ou metas que valem para todo dia'}
                </span>
              </div>
              <span className="pending-stat-value">{recurringDailyGoals.length}</span>
            </div>
          </div>

          {/* Card Principal: Metas Diárias de Hoje */}
          <div className="card">
            <div className="pending-report-head">
              <div>
                <h3 className="pending-report-title">Metas diárias de hoje</h3>
                <p className="day-sub" style={{ marginTop: 3 }}>
                  Diferente das pendências com horário marcado, suas metas organizam o que importa
                  concluir ao longo do dia.
                </p>
              </div>
              {todayGoals.length > 0 && (
                <span className="event-badge">
                  <CheckCircle2 size={12} />
                  {todayGoalsPct}% concluído
                </span>
              )}
            </div>

            {todayGoals.length > 0 && (
              <div className="goal-progress-track" aria-hidden="true">
                <div
                  className="goal-progress-fill"
                  style={{ width: `${todayGoalsPct}%` }}
                />
              </div>
            )}

            <form className="goal-creator-box" onSubmit={handleAddMainGoal}>
              <div className="goal-creator-row">
                <input
                  type="text"
                  className="input"
                  value={mainGoalDraft}
                  onChange={(e) => setMainGoalDraft(e.target.value)}
                  placeholder="Ex: Estudar 2 capítulos, revisar código, ler 20 páginas..."
                  maxLength={90}
                  aria-label="Nova meta diária"
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!mainGoalDraft.trim()}
                >
                  <Plus size={16} />
                  <span>Adicionar meta</span>
                </button>
              </div>

              <div className="goal-creator-options">
                <div className="category-chips">
                  <button
                    type="button"
                    className={`category-chip ${mainGoalCategory === '' ? 'is-active' : ''}`}
                    onClick={() => setMainGoalCategory('')}
                  >
                    Sem categoria
                  </button>
                  {availableCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`category-chip ${mainGoalCategory === cat ? 'is-active' : ''}`}
                      onClick={() => setMainGoalCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className={`category-chip ${mainGoalRecurring ? 'is-active' : ''}`}
                  onClick={() => setMainGoalRecurring((v) => !v)}
                  title="Quando ativado, esta meta aparece automaticamente todos os dias"
                >
                  <Repeat size={12} style={{ marginRight: 5, verticalAlign: '-1px' }} />
                  {mainGoalRecurring ? 'Repetir todos os dias' : 'Apenas hoje'}
                </button>
              </div>
            </form>

            {todayGoals.length === 0 ? (
              <div className="empty-state" style={{ marginTop: 14 }}>
                Nenhuma meta definida para hoje ainda. Digite acima o que você quer realizar hoje!
              </div>
            ) : (
              <div className="priority-list" style={{ marginTop: 14 }}>
                {todayGoals.map((goal) => renderGoalItem(goal, todayStr))}
              </div>
            )}
          </div>

          {/* Metas não concluídas de dias anteriores */}
          {carryOverGoals.length > 0 && (
            <div className="card">
              <div className="pending-report-head">
                <div>
                  <h3 className="pending-report-title">
                    Metas pendentes de dias anteriores ({carryOverGoals.length})
                  </h3>
                  <p className="day-sub" style={{ marginTop: 2 }}>
                    Traga para hoje com 1 clique ou conclua/descarte o que ficou para trás.
                  </p>
                </div>
                {carryOverGoals.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                    onClick={handleMoveAllCarryOverToToday}
                  >
                    <ArrowRight size={14} />
                    <span>Trazer todas para hoje</span>
                  </button>
                )}
              </div>

              <div className="priority-list">
                {carryOverGoals.map(({ date, goal }) => (
                  <div key={`${date}_${goal.id}`} className="priority-item">
                    <button
                      type="button"
                      className="check-circle"
                      onClick={() => handleToggleGoal(date, goal)}
                      aria-label="Concluir meta"
                    />
                    <div className="goal-item-body">
                      <span className="priority-text">{goal.text}</span>
                      <div className="goal-item-badges">
                        <span className="date-chip is-overdue">{formatShortDateChip(date)}</span>
                        {goal.category && (
                          <span className="date-chip">{goal.category}</span>
                        )}
                      </div>
                    </div>
                    <div className="goal-item-actions">
                      <button
                        type="button"
                        className="mini-action accent"
                        onClick={() => handleMoveGoalToToday(date, goal)}
                        title="Mover esta meta para a lista de hoje"
                      >
                        <ArrowRight size={12} />
                        <span>Para hoje</span>
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ padding: 4 }}
                        onClick={() => onDeletePriorityItem(date, goal.id)}
                        aria-label="Excluir meta antiga"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : subView === 'pending' ? (
        <div className="pending-section-stack">
          <div className="pending-summary-grid">
            <button
              type="button"
              className={`pending-stat-card ${pendingFilter === 'open' ? 'is-selected' : ''}`}
              onClick={() => setPendingFilter('open')}
            >
              <div className="pending-stat-info">
                <span className="pending-stat-label">
                  <CircleDot size={14} /> Pendências em aberto
                </span>
                <span className="pending-stat-sub">
                  {overdueEventsCount > 0
                    ? `${overdueEventsCount} ${overdueEventsCount === 1 ? 'atrasada' : 'atrasadas'}`
                    : pendingEventsCount > 0
                      ? 'Dentro do prazo'
                      : 'Tudo em dia'}
                </span>
              </div>
              <span className="pending-stat-value accent">{pendingEventsCount}</span>
            </button>

            <button
              type="button"
              className={`pending-stat-card ${pendingFilter === 'resolved' ? 'is-selected' : ''}`}
              onClick={() => setPendingFilter('resolved')}
            >
              <div className="pending-stat-info">
                <span className="pending-stat-label">
                  <CheckCircle2 size={14} /> Pendências resolvidas
                </span>
                <span className="pending-stat-sub">
                  {events.length > 0
                    ? `${Math.round((resolvedEventsCount / events.length) * 100)}% do total concluído`
                    : 'Nenhuma registrada'}
                </span>
              </div>
              <span className="pending-stat-value">{resolvedEventsCount}</span>
            </button>
          </div>

          <div className="card">
            <div className="pending-report-head">
              <h3 className="pending-report-title">Relatório de pendências</h3>
              <div className="pending-filter-pills" role="group" aria-label="Filtrar pendências">
                <button
                  type="button"
                  className={`pending-filter-pill ${pendingFilter === 'open' ? 'is-active' : ''}`}
                  onClick={() => setPendingFilter('open')}
                >
                  Em aberto ({pendingEventsCount})
                </button>
                <button
                  type="button"
                  className={`pending-filter-pill ${pendingFilter === 'resolved' ? 'is-active' : ''}`}
                  onClick={() => setPendingFilter('resolved')}
                >
                  Resolvidas ({resolvedEventsCount})
                </button>
                <button
                  type="button"
                  className={`pending-filter-pill ${pendingFilter === 'all' ? 'is-active' : ''}`}
                  onClick={() => setPendingFilter('all')}
                >
                  Todas ({events.length})
                </button>
              </div>
            </div>

            {filteredReportEvents.length === 0 ? (
              <div className="empty-state">
                {pendingFilter === 'open'
                  ? 'Nenhuma pendência em aberto no momento.'
                  : pendingFilter === 'resolved'
                    ? 'Nenhuma pendência resolvida ainda.'
                    : 'Nenhuma pendência registrada.'}
              </div>
            ) : (
              <div className="pending-report-list">
                {filteredReportEvents.map((ev) => renderEventCard(ev, true))}
              </div>
            )}
          </div>

          <WeekSchedule
            events={events}
            anchorDate={selectedDate}
            onSelectSlot={(date, startTime) => openNewEventModal(date, startTime)}
            onEditEvent={openEditEventModal}
            onToggleComplete={(ev) =>
              onSaveEvent({
                ...ev,
                completed: !ev.completed,
                manualUncompleted: !ev.completed ? undefined : true,
              })
            }
            onStartFocusFromEvent={onStartFocusFromEvent}
          />
        </div>
      ) : (
        <div className="calendar-layout">
          <div className="card calendar-panel">
            <div className="calendar-header">
              <div className="calendar-month-nav">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Mês anterior"
                >
                  <ChevronLeft size={18} />
                </button>
                <h2 className="calendar-month-title">{formatMonthYearPt(viewYear, viewMonth)}</h2>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => shiftMonth(1)}
                  aria-label="Próximo mês"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              <button type="button" className="btn btn-secondary" onClick={jumpToToday}>
                Hoje
              </button>
            </div>

            <div className="calendar-weekdays">
              {WEEKDAYS.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>

            <div className="calendar-grid">
              {calendarCells.map((cell) => {
                const isSelected = cell.dateStr === selectedDate;
                const isToday = cell.dateStr === todayStr;
                const hasEvent = eventDatesSet.has(cell.dateStr);
                const hasStudy = studyDatesSet.has(cell.dateStr);
                const hasGoal = goalDatesSet.has(cell.dateStr);

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    className={[
                      'cal-day',
                      cell.outside ? 'is-outside' : '',
                      isToday ? 'is-today' : '',
                      isSelected ? 'is-selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => {
                      onSelectDate(cell.dateStr);
                      if (cell.outside) {
                        const parsed = parseLocalDate(cell.dateStr);
                        setViewYear(parsed.getFullYear());
                        setViewMonth(parsed.getMonth());
                      }
                    }}
                  >
                    <span>{cell.day}</span>
                    <span className="cal-dots" aria-hidden="true">
                      {hasEvent && <span className="cal-dot" />}
                      {hasGoal && <span className="cal-dot goal" />}
                      {hasStudy && <span className="cal-dot study" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="cal-legend">
              <span>
                <span className="cal-dot" /> Agenda / aviso
              </span>
              <span>
                <span className="cal-dot goal" /> Meta diária
              </span>
              <span>
                <span className="cal-dot study" /> Atividade registrada
              </span>
            </div>
          </div>

          <aside className="day-sidebar">
            {notificationStatus === 'default' && (
              <div className="notif-banner">
                <span>Ative os avisos para receber lembretes na área de trabalho.</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                  onClick={onRequestNotificationPermission}
                >
                  Ativar
                </button>
              </div>
            )}

            <div className="card">
              <div className="day-header">
                <div>
                  <h3 className="day-title">{formatDateLongPt(selectedDate)}</h3>
                  <p className="day-sub">
                    {selectedDayGoals.length > 0
                      ? `${selectedGoalsDoneCount}/${selectedDayGoals.length} metas · `
                      : ''}
                    {dayEvents.length === 0
                      ? 'Nenhum bloco agendado'
                      : `${dayEvents.length} ${dayEvents.length === 1 ? 'bloco agendado' : 'blocos agendados'}`}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => openNewEventModal(selectedDate)}
                >
                  <Plus size={15} />
                  <span>Novo</span>
                </button>
              </div>
            </div>

            <div className="card">
              <p className="section-label">
                <span>Metas diárias</span>
                <span>
                  {selectedDayGoals.length > 0
                    ? `${selectedGoalsDoneCount}/${selectedDayGoals.length} (${selectedGoalsPct}%)`
                    : 'Livre'}
                </span>
              </p>

              {selectedDayGoals.length > 0 && (
                <>
                  <div className="goal-progress-track" aria-hidden="true">
                    <div
                      className="goal-progress-fill"
                      style={{ width: `${selectedGoalsPct}%` }}
                    />
                  </div>
                  <div className="priority-list">
                    {selectedDayGoals.map((item) => renderGoalItem(item, selectedDate))}
                  </div>
                </>
              )}

              <form className="priority-form" onSubmit={handleAddSidebarGoal}>
                <input
                  type="text"
                  className="input"
                  value={sidebarGoalDraft}
                  onChange={(e) => setSidebarGoalDraft(e.target.value)}
                  placeholder="Adicionar meta para este dia..."
                  maxLength={90}
                />
                <button
                  type="button"
                  className={`mini-action ${sidebarGoalRecurring ? 'is-recurring-on' : ''}`}
                  style={{ height: 'auto', padding: '0 10px' }}
                  onClick={() => setSidebarGoalRecurring((v) => !v)}
                  title={
                    sidebarGoalRecurring
                      ? 'Meta fixa ativa: aparecerá todos os dias'
                      : 'Clique para repetir esta meta todos os dias'
                  }
                  aria-label="Repetir meta todos os dias"
                >
                  <Repeat size={14} />
                </button>
                <button
                  type="submit"
                  className="btn btn-secondary"
                  disabled={!sidebarGoalDraft.trim()}
                  aria-label="Adicionar meta diária"
                >
                  <Plus size={16} />
                </button>
              </form>
            </div>

            <div className="card">
              <p className="section-label">
                <span>Pendências com horário</span>
              </p>

              {dayEvents.length === 0 ? (
                <div className="empty-state">
                  Nenhum compromisso neste dia. Clique em <strong>Agendar bloco</strong> para definir
                  horário de início, término e aviso.
                </div>
              ) : (
                <div className="event-list">{dayEvents.map((ev) => renderEventCard(ev))}</div>
              )}
            </div>
          </aside>
        </div>
      )}

      <EventModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingEvent={editingEvent}
        defaultDate={modalDefaultDate}
        defaultStartTime={modalDefaultStartTime}
        customCategories={customCategories}
        onSaveEvent={onSaveEvent}
        onDeleteEvent={onDeleteEvent}
        onAddCustomCategory={onAddCustomCategory}
      />
    </section>
  );
}
