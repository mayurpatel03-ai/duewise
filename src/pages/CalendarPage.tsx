import { useMemo, useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { AppShell } from '@/src/components/layout/AppShell';
import { useAppState } from '@/src/context/AppStateContext';
import { CALENDAR_TERM_MILESTONES } from '@/src/data/sampleData';
import type { AppRoute, Assignment, Course } from '@/src/types';
import {
  formatFullDisplayDate,
  formatMonthYear,
  formatTime12h,
  getMonthGrid,
  getWeekDates,
  REFERENCE_TODAY_ISO,
} from '@/src/utils/dateUtils';

interface CalendarPageProps {
  onNavigate: (route: AppRoute, options?: { assignmentId?: string; prefillDate?: string }) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getEventChipClasses(
  assignment: Assignment,
  courseToneMap: Map<string, Course['colorTone']>
): string {
  if (assignment.status === 'completed') {
    return 'bg-success-container text-on-success-container';
  }
  const tone = courseToneMap.get(assignment.courseCode);
  if (tone === 'error' || assignment.priority === 'urgent') {
    return 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container';
  }
  if (tone === 'secondary') {
    return 'bg-warning-container text-on-warning-container';
  }
  return 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface';
}

export function CalendarPage({ onNavigate }: CalendarPageProps) {
  const { assignments, courses, studyBlocks } = useAppState();

  const courseToneMap = useMemo(() => {
    const map = new Map<string, Course['colorTone']>();
    for (const c of courses) {
      map.set(c.code, c.colorTone);
    }
    return map;
  }, [courses]);

  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [year, setYear] = useState(2026);
  const [monthIndex, setMonthIndex] = useState(11); // December (0-indexed)
  const [selectedDate, setSelectedDate] = useState(REFERENCE_TODAY_ISO);

  const monthCells = useMemo(() => getMonthGrid(year, monthIndex), [year, monthIndex]);
  const weekDays = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const assignmentsByDate = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const item of assignments) {
      const list = map.get(item.dueDate) ?? [];
      list.push(item);
      map.set(item.dueDate, list);
    }
    return map;
  }, [assignments]);

  const handlePrev = () => {
    if (viewMode === 'month') {
      if (monthIndex === 0) {
        setYear((y) => y - 1);
        setMonthIndex(11);
      } else {
        setMonthIndex((m) => m - 1);
      }
    } else {
      const d = new Date(`${selectedDate}T12:00:00`);
      d.setDate(d.getDate() - 7);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      setSelectedDate(iso);
      setYear(d.getFullYear());
      setMonthIndex(d.getMonth());
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      if (monthIndex === 11) {
        setYear((y) => y + 1);
        setMonthIndex(0);
      } else {
        setMonthIndex((m) => m + 1);
      }
    } else {
      const d = new Date(`${selectedDate}T12:00:00`);
      d.setDate(d.getDate() + 7);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      setSelectedDate(iso);
      setYear(d.getFullYear());
      setMonthIndex(d.getMonth());
    }
  };

  const handleToday = () => {
    setYear(2026);
    setMonthIndex(11);
    setSelectedDate(REFERENCE_TODAY_ISO);
  };

  const selectedDayAssignments = assignmentsByDate.get(selectedDate) ?? [];
  const selectedDayBlocks = studyBlocks.filter((b) => b.date === selectedDate);
  const selectedDayHours = selectedDayAssignments.reduce((acc, a) => acc + a.estimatedHours, 0);

  return (
    <AppShell title="Calendar" currentRoute="calendar" onNavigate={onNavigate}>
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {formatMonthYear(year, monthIndex)}
            </h1>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous"
                className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high dw-focus"
              >
                <Icon name="chevron_left" className="text-[18px]" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container font-label text-label-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high dw-focus"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next"
                className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high dw-focus"
              >
                <Icon name="chevron_right" className="text-[18px]" />
              </button>
            </div>
          </div>

          {/* Month / Week View Switcher */}
          <div
            role="tablist"
            aria-label="Calendar view"
            className="inline-flex items-center gap-1 p-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant self-start"
          >
            <button
              role="tab"
              type="button"
              aria-selected={viewMode === 'month'}
              onClick={() => setViewMode('month')}
              className={
                viewMode === 'month'
                  ? 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm font-label text-label-lg whitespace-nowrap dw-focus'
                  : 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-lg whitespace-nowrap dw-focus'
              }
            >
              <Icon name="calendar_month" className="text-[16px]" />
              <span>Month</span>
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={viewMode === 'week'}
              onClick={() => setViewMode('week')}
              className={
                viewMode === 'week'
                  ? 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm font-label text-label-lg whitespace-nowrap dw-focus'
                  : 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-lg whitespace-nowrap dw-focus'
              }
            >
              <Icon name="view_week" className="text-[16px]" />
              <span>Week</span>
            </button>
          </div>
        </div>

        {/* Month View */}
        {viewMode === 'month' ? (
          <section
            role="tabpanel"
            aria-label="Month calendar"
            className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant overflow-x-auto shadow-sm"
          >
            <div className="min-w-[700px]">
              <div className="grid grid-cols-7 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
                {WEEKDAYS.map((day) => (
                  <div
                    key={day}
                    className="py-2.5 text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 divide-x divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {monthCells.map((cell) => {
                  const dayAssignments = assignmentsByDate.get(cell.isoDate) ?? [];
                  const dayMilestones = CALENDAR_TERM_MILESTONES.filter(
                    (m) => m.date === cell.isoDate
                  );
                  const dayBlocks = studyBlocks.filter((b) => b.date === cell.isoDate);
                  const isSelected = selectedDate === cell.isoDate;

                  return (
                    <div
                      key={cell.isoDate}
                      onClick={() => setSelectedDate(cell.isoDate)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedDate(cell.isoDate);
                        }
                      }}
                      className={`min-h-24 p-2 flex flex-col gap-1.5 cursor-pointer transition-colors duration-150 text-left ${
                        cell.isToday
                          ? 'bg-light-surface-variant/40 dark:bg-dark-surface-variant/30'
                          : isSelected
                            ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high'
                            : 'hover:bg-light-surface-container-low/60 dark:hover:bg-dark-surface-container-high/40'
                      } ${
                        isSelected
                          ? 'ring-1 ring-inset ring-light-primary dark:ring-dark-primary'
                          : ''
                      }`}
                    >
                      <span
                        className={
                          cell.isToday
                            ? 'inline-flex items-center justify-center w-6 h-6 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-mono text-mono-sm'
                            : `font-mono text-mono-sm ${
                                cell.inCurrentMonth
                                  ? 'text-light-on-surface dark:text-dark-on-surface'
                                  : 'text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/50'
                              }`
                        }
                      >
                        {cell.dayNumber}
                      </span>

                      {dayAssignments.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigate('edit-assignment', { assignmentId: item.id });
                          }}
                          title={`${item.courseCode} ${item.title}`}
                          className={`w-full text-left px-2 py-1 rounded-sm font-label text-label-sm truncate hover:opacity-85 ${getEventChipClasses(
                            item,
                            courseToneMap
                          )}`}
                        >
                          {item.courseCode} {item.title}
                        </button>
                      ))}

                      {dayBlocks.map((blk) => (
                        <span
                          key={blk.id}
                          className="px-2 py-1 rounded-sm bg-light-primary/15 dark:bg-dark-primary/20 text-light-primary dark:text-dark-primary font-label text-label-sm truncate"
                        >
                          Study: {blk.courseCode}
                        </span>
                      ))}

                      {dayMilestones.map((m) => (
                        <span
                          key={m.label}
                          className="px-2 py-1 rounded-sm bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm truncate"
                        >
                          {m.label}
                        </span>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : (
          /* Week View */
          <section
            role="tabpanel"
            aria-label="Week calendar"
            className="grid grid-cols-1 md:grid-cols-7 gap-3"
          >
            {weekDays.map((day) => {
              const dayAssignments = assignmentsByDate.get(day.isoDate) ?? [];
              const dayBlocks = studyBlocks.filter((b) => b.date === day.isoDate);
              const isSelected = selectedDate === day.isoDate;

              return (
                <div
                  key={day.isoDate}
                  onClick={() => setSelectedDate(day.isoDate)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedDate(day.isoDate);
                    }
                  }}
                  className={`p-4 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border flex flex-col gap-3 cursor-pointer transition-colors duration-150 ${
                    day.isToday || isSelected
                      ? 'border-light-primary dark:border-dark-primary'
                      : 'border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  <span
                    className={`font-label text-label-md ${
                      day.isToday || isSelected
                        ? 'text-light-primary dark:text-dark-primary'
                        : 'text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    {day.label}
                  </span>

                  {dayAssignments.length === 0 && dayBlocks.length === 0 ? (
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      No deadlines
                    </span>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {dayAssignments.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigate('edit-assignment', { assignmentId: item.id });
                          }}
                          className={`p-2.5 rounded text-left flex flex-col gap-1 hover:opacity-90 ${getEventChipClasses(
                            item,
                            courseToneMap
                          )}`}
                        >
                          <span className="font-mono text-mono-sm">
                            {formatTime12h(item.dueTime)}
                          </span>
                          <span className="font-label text-label-md line-clamp-2">
                            {item.courseCode} {item.title}
                          </span>
                        </button>
                      ))}
                      {dayBlocks.map((blk) => (
                        <div
                          key={blk.id}
                          className="p-2.5 rounded bg-light-primary/15 dark:bg-dark-primary/20 text-light-primary dark:text-dark-primary flex flex-col gap-1"
                        >
                          <span className="font-mono text-mono-sm">{blk.timeRange}</span>
                          <span className="font-label text-label-md">{blk.title}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* Course Legend */}
        <div className="flex flex-wrap items-center gap-4 px-1">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Subjects:
          </span>
          {courses.map((course) => {
            const dotClass =
              course.colorTone === 'error'
                ? 'bg-light-error dark:bg-dark-error'
                : course.colorTone === 'secondary'
                  ? 'bg-light-secondary dark:bg-dark-secondary'
                  : 'bg-light-primary dark:bg-dark-primary';
            return (
              <span key={course.code} className="inline-flex items-center gap-1.5 font-body text-body-sm">
                <span className={`w-2.5 h-2.5 rounded-full ${dotClass}`} />
                {course.code}
              </span>
            );
          })}
        </div>

        {/* Selected Day Inspector */}
        <section className="p-5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
              Selected day
            </span>
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              {formatFullDisplayDate(selectedDate)}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {selectedDayAssignments.length === 0 && selectedDayBlocks.length === 0
                ? 'No deadlines scheduled for this day. Great window to get ahead on upcoming coursework.'
                : `${selectedDayAssignments.length} deadline${
                    selectedDayAssignments.length === 1 ? '' : 's'
                  } due: ${selectedDayAssignments
                    .map((a) => `${a.courseCode} ${a.title} (${formatTime12h(a.dueTime)})`)
                    .join(', ')}${
                    selectedDayHours > 0
                      ? ` • ${selectedDayHours.toFixed(1)}h estimated remaining.`
                      : '.'
                  }`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('new-assignment', { prefillDate: selectedDate })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity duration-150 shrink-0 whitespace-nowrap dw-focus"
          >
            <Icon name="add" className="text-[16px]" />
            <span>Add deadline</span>
          </button>
        </section>
      </main>
    </AppShell>
  );
}
