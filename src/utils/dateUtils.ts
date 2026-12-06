import type { AssignmentPriority } from '@/src/types';

function computeTodayIso(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${da}`;
}

export const REFERENCE_TODAY_ISO = computeTodayIso();
export const REFERENCE_NOW = new Date();

export function parseDueDateTime(dueDate: string, dueTime: string): Date {
  const safeTime = dueTime && dueTime.includes(':') ? dueTime : '23:59';
  return new Date(`${dueDate}T${safeTime}:00`);
}

export function formatDueDateLabel(dueDate: string, dueTime: string): string {
  const dateObj = parseDueDateTime(dueDate, dueTime);
  if (Number.isNaN(dateObj.getTime())) return `${dueDate}`;
  const monthDay = dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const timeStr = dateObj.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `Due ${monthDay}, ${timeStr}`;
}

export function formatTime12h(dueTime: string): string {
  const dateObj = parseDueDateTime(computeTodayIso(), dueTime);
  if (Number.isNaN(dateObj.getTime())) return dueTime;
  return dateObj.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatShortSubmittedDate(dateStr: string): string {
  const dateObj = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(dateObj.getTime())) return dateStr;
  return `Submitted ${dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })}`;
}

export function getTimeRemainingLabel(
  dueDate: string,
  dueTime: string,
  referenceNow: Date = new Date()
): { label: string; urgency: 'overdue' | 'today' | 'soon' | 'normal'; hoursLeft: number } {
  const target = parseDueDateTime(dueDate, dueTime);
  const diffMs = target.getTime() - referenceNow.getTime();
  const totalMinutes = Math.floor(diffMs / 60000);
  const hoursLeft = diffMs / 3600000;
  const todayIso = computeTodayIso(referenceNow);

  if (totalMinutes < 0) {
    return { label: 'Past due', urgency: 'overdue', hoursLeft };
  }

  if (dueDate === todayIso) {
    return { label: 'Today', urgency: 'today', hoursLeft };
  }

  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);

  if (days === 0) {
    return { label: `${Math.max(1, hours)}h left`, urgency: 'today', hoursLeft };
  }

  const urgency = days <= 2 ? 'soon' : 'normal';
  return { label: `${days}d ${hours}h left`, urgency, hoursLeft };
}

export function formatFullDisplayDate(dateIso: string): string {
  const d = new Date(`${dateIso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateIso;
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatMonthYear(year: number, monthIndex: number): string {
  const d = new Date(year, monthIndex, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  const d = new Date(year, monthIndex, day);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${da}`;
}

export interface CalendarCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function getMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startDow = firstDay.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(year, monthIndex, 1 - startDow + i);
    const iso = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
    cells.push({
      isoDate: iso,
      dayNumber: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
      isToday: iso === REFERENCE_TODAY_ISO,
    });
  }
  return cells;
}

export function getWeekDates(anchorIso: string): Array<{ isoDate: string; label: string; isToday: boolean }> {
  const base = new Date(`${anchorIso}T12:00:00`);
  const dow = base.getDay();
  const sunday = new Date(base);
  sunday.setDate(base.getDate() - dow);

  const days: Array<{ isoDate: string; label: string; isToday: boolean }> = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + i);
    const iso = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
    const label = d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    days.push({
      isoDate: iso,
      label,
      isToday: iso === REFERENCE_TODAY_ISO,
    });
  }
  return days;
}

export function getPriorityWeight(priority: AssignmentPriority): number {
  switch (priority) {
    case 'urgent':
      return 4;
    case 'high':
      return 3;
    case 'medium':
      return 2;
    case 'low':
      return 1;
  }
}
