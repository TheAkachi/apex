import { useMemo, useState, type FormEvent } from 'react';
import {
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
  Trash2,
} from 'lucide-react';
import type { NotificationStatus } from '../../services/notifications';
import type {
  CalendarEvent,
  DailyPrioritiesRecord,
  DailyPriority,
  StudySession,
} from '../../types/models';
import { getCategoryTone } from '../../utils/categoryStyle';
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

interface CalendarViewProps {
  subView: CalendarSubView;
  onSubViewChange: (next: CalendarSubView) => void;
  events: CalendarEvent[];
  sessions: StudySession[];
  selectedDate: string;
  allPriorities: DailyPrioritiesRecord[];
  customCategories: string[];
  notificationStatus: NotificationStatus;
  onSelectDate: (date: string) => void;
  onSaveEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
  onSavePriorities: (date: string, items: DailyPriority[]) => void;
  onAddCustomCategory: (category: string) => void;
  onStartFocusFromEvent: (event: CalendarEvent) => void;
  onRequestNotificationPermission: () => void;
}

type CalendarSubView = 'agenda' | 'pending';
type PendingFilter = 'open' | 'resolved' | 'all';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function CalendarView({
  subView,
  onSubViewChange,
  events,
  sessions,
  selectedDate,
  allPriorities,
  customCategories,
  notificationStatus,
  onSelectDate,
  onSaveEvent,
  onDeleteEvent,
  onSavePriorities,
  onAddCustomCategory,
  onStartFocusFromEvent,
  onRequestNotificationPermission,
}: CalendarViewProps) {
  const todayStr = formatLocalDate(new Date());
  const selectedParsed = parseLocalDate(selectedDate);
  const [pendingFilter, setPendingFilter] = useState<PendingFilter>('open');
  const [viewYear, setViewYear] = useState(selectedParsed.getFullYear());
  const [viewMonth, setViewMonth] = useState(selectedParsed.getMonth());
  const [priorityDraft, setPriorityDraft] = useState('');

  // Modal de criar / editar pendência (reutiliza EventModal)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [modalDefaultDate, setModalDefaultDate] = useState(selectedDate);
  const [modalDefaultStartTime, setModalDefaultStartTime] = useState('09:00');

  const priorities = useMemo(
    () => allPriorities.find((r) => r.date === selectedDate)?.items ?? [],
    [allPriorities, selectedDate]
  );

  const eventDatesSet = useMemo(() => new Set(events.map((e) => e.date)), [events]);
  const studyDatesSet = useMemo(() => new Set(sessions.map((s) => s.date)), [sessions]);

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

  const handleAddPriority = (e: FormEvent) => {
    e.preventDefault();
    const text = priorityDraft.trim();
    if (!text || priorities.length >= 3) return;
    onSavePriorities(selectedDate, [...priorities, { id: uid('prio'), text, done: false }]);
    setPriorityDraft('');
  };

  const handleTogglePriorityForDate = (date: string, id: string) => {
    const list = allPriorities.find((r) => r.date === date)?.items ?? [];
    onSavePriorities(
      date,
      list.map((p) => (p.id === id ? { ...p, done: !p.done } : p))
    );
  };

  const handleDeletePriorityForDate = (date: string, id: string) => {
    const list = allPriorities.find((r) => r.date === date)?.items ?? [];
    onSavePriorities(
      date,
      list.filter((p) => p.id !== id)
    );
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
                    borderColor: 'rgb(232 80 2 / 35%)',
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

  return (
    <section className="calendar-wrapper" aria-label="Calendário e pendências">
      <div className="calendar-top-bar">
        <SlidingTabs
          ariaLabel="Visão do calendário"
          value={subView}
          onChange={onSubViewChange}
          items={[
            { value: 'agenda', label: 'Mês', icon: <CalendarIcon size={14} /> },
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
          onClick={() => openNewEventModal(subView === 'pending' ? todayStr : selectedDate)}
        >
          <Plus size={16} />
          <span>Agendar bloco</span>
        </button>
      </div>

      {subView === 'pending' ? (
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
                <span>Top 3 do dia</span>
                <span>{priorities.length}/3</span>
              </p>

              <div className="priority-list">
                {priorities.map((item) => (
                  <div key={item.id} className={`priority-item ${item.done ? 'is-done' : ''}`}>
                    <button
                      type="button"
                      className={`check-circle ${item.done ? 'checked' : ''}`}
                      onClick={() => handleTogglePriorityForDate(selectedDate, item.id)}
                      aria-label="Marcar prioridade"
                    >
                      {item.done && <Check size={12} strokeWidth={3} />}
                    </button>
                    <span className="priority-text">{item.text}</span>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: 4 }}
                      onClick={() => handleDeletePriorityForDate(selectedDate, item.id)}
                      aria-label="Remover prioridade"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              {priorities.length < 3 && (
                <form className="priority-form" onSubmit={handleAddPriority}>
                  <input
                    type="text"
                    className="input"
                    value={priorityDraft}
                    onChange={(e) => setPriorityDraft(e.target.value)}
                    placeholder="Adicionar prioridade essencial..."
                    maxLength={70}
                  />
                  <button
                    type="submit"
                    className="btn btn-secondary"
                    aria-label="Adicionar prioridade"
                  >
                    <Plus size={16} />
                  </button>
                </form>
              )}
            </div>

            <div className="card">
              <p className="section-label">
                <span>Blocos e avisos</span>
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
