import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { PriorityBadge } from '@/src/components/common/PriorityBadge';
import { AppShell } from '@/src/components/layout/AppShell';
import { useAppState } from '@/src/context/AppStateContext';
import type { AppRoute, CourseCode } from '@/src/types';
import {
  formatDueDateLabel,
  getPriorityWeight,
  getTimeRemainingLabel,
  parseDueDateTime,
  toIsoDate,
} from '@/src/utils/dateUtils';

interface DashboardPageProps {
  onNavigate: (route: AppRoute, options?: { assignmentId?: string; prefillDate?: string }) => void;
}

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const {
    assignments,
    courses,
    profile,
    preferences,
    studyBlocks,
    semesterStats,
    authStatus,
    addAssignment,
    toggleAssignmentComplete,
  } = useAppState();

  const [searchQuery, setSearchQuery] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCourse, setQuickCourse] = useState<CourseCode>(courses[0]?.code ?? 'CS-301');
  const [recentlyAddedIds, setRecentlyAddedIds] = useState<Set<string>>(new Set());

  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(
    () => toIsoDate(today.getFullYear(), today.getMonth(), today.getDate()),
    [today]
  );
  const tomorrowIso = useMemo(() => {
    const t = new Date(today);
    t.setDate(t.getDate() + 1);
    return toIsoDate(t.getFullYear(), t.getMonth(), t.getDate());
  }, [today]);

  const greetingLabel = useMemo(() => {
    const hour = today.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, [today]);

  const todayDisplay = useMemo(
    () =>
      today.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }),
    [today]
  );

  useEffect(() => {
    if (courses.length > 0 && !courses.some((c) => c.code === quickCourse)) {
      setQuickCourse(courses[0].code);
    }
  }, [courses, quickCourse]);

  const activeAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assignments
      .filter((a) => a.status !== 'completed')
      .filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.courseCode.toLowerCase().includes(q) ||
          a.courseName.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const aRecent = recentlyAddedIds.has(a.id) ? 1 : 0;
        const bRecent = recentlyAddedIds.has(b.id) ? 1 : 0;
        if (aRecent !== bRecent) return bRecent - aRecent;
        const timeDiff =
          parseDueDateTime(a.dueDate, a.dueTime).getTime() -
          parseDueDateTime(b.dueDate, b.dueTime).getTime();
        if (timeDiff !== 0) return timeDiff;
        return getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
      });
  }, [assignments, searchQuery, recentlyAddedIds]);

  const priorityTasks = useMemo(() => {
    const prioritized = [...activeAssignments].sort((a, b) => {
      const aRecent = recentlyAddedIds.has(a.id) ? 1 : 0;
      const bRecent = recentlyAddedIds.has(b.id) ? 1 : 0;
      if (aRecent !== bRecent) return bRecent - aRecent;
      return (
        parseDueDateTime(a.dueDate, a.dueTime).getTime() -
        parseDueDateTime(b.dueDate, b.dueTime).getTime()
      );
    });
    return prioritized.slice(0, 4);
  }, [activeAssignments, recentlyAddedIds]);

  const upcomingDeadlines = useMemo(() => {
    return assignments
      .filter((a) => a.status !== 'completed')
      .sort(
        (a, b) =>
          parseDueDateTime(a.dueDate, a.dueTime).getTime() -
          parseDueDateTime(b.dueDate, b.dueTime).getTime()
      )
      .slice(0, 3);
  }, [assignments]);

  const urgentTodayCount = useMemo(() => {
    return assignments.filter(
      (a) => a.status !== 'completed' && a.dueDate === todayIso
    ).length;
  }, [assignments, todayIso]);

  const weeklyWorkloadDays = useMemo(() => {
    const dow = today.getDay(); // 0=Sun..6=Sat
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(today);
    monday.setDate(today.getDate() + mondayOffset);

    const rawDays = WEEKDAY_NAMES.map((day, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const iso = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
      const assignmentHours = assignments
        .filter((a) => a.status !== 'completed' && a.dueDate === iso)
        .reduce((sum, a) => sum + a.estimatedHours, 0);
      const blockHours = studyBlocks
        .filter((b) => b.date === iso)
        .reduce((sum, b) => sum + b.hours, 0);
      const hours = Number((assignmentHours + blockHours).toFixed(1));
      const primaryCourse =
        assignments.find((a) => a.status !== 'completed' && a.dueDate === iso)?.courseCode ??
        studyBlocks.find((b) => b.date === iso)?.courseCode ??
        'No tasks';

      return {
        day,
        iso,
        hours,
        course: primaryCourse,
      };
    });

    const maxHours = Math.max(0, ...rawDays.map((d) => d.hours));
    return rawDays.map((d) => ({
      ...d,
      isPeak: maxHours > 0 && d.hours === maxHours,
      isMuted: d.hours === 0,
    }));
  }, [assignments, studyBlocks, today]);

  const nextDue = upcomingDeadlines[0];
  const firstName = profile.fullName.split(' ')[0] || 'Student';
  const totalChartHours = weeklyWorkloadDays.reduce((sum, d) => sum + d.hours, 0);
  const maxDayHours = Math.max(3.5, ...weeklyWorkloadDays.map((d) => d.hours));
  const dailyGoal = Number((preferences.weeklyTargetHours / 7).toFixed(1));

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    const created = addAssignment({
      title: trimmed,
      courseCode: quickCourse,
      status: 'in-progress',
      priority: 'medium',
      dueDate: tomorrowIso,
      dueTime: '23:59',
      estimatedHours: 1.5,
      notes: 'Added via Dashboard quick-add.',
    });
    setRecentlyAddedIds((prev) => new Set(prev).add(created.id));
    setQuickTitle('');
  };

  return (
    <AppShell
      title="Dashboard"
      currentRoute="dashboard"
      onNavigate={onNavigate}
      showSearch
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col gap-8">
        {/* Personalized Greeting + Quick-Add Task Bar */}
        <section className="p-6 rounded-md dw-gradient-hero border border-light-outline-variant dark:border-dark-outline-variant flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
              {todayDisplay} • {profile.term}
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {greetingLabel}, {firstName}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {authStatus.syncing
                ? 'Syncing your assignments from Supabase...'
                : `You have ${activeAssignments.length} active ${
                    activeAssignments.length === 1 ? 'deadline' : 'deadlines'
                  } and ${semesterStats.activeHoursRemaining.toFixed(1)} estimated study hours remaining.`}
            </p>
          </div>

          <form
            onSubmit={handleQuickAdd}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto"
          >
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Quick-add assignment title..."
              aria-label="Quick add assignment title"
              className="sm:w-72 px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
            />
            <select
              value={quickCourse}
              onChange={(e) => setQuickCourse(e.target.value as CourseCode)}
              aria-label="Course"
              className="px-3 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
            >
              {courses.map((course) => (
                <option key={course.code} value={course.code}>
                  {course.code}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-150 shrink-0 whitespace-nowrap dw-focus"
            >
              <Icon name="bolt" className="text-[18px]" />
              <span>Quick add</span>
            </button>
          </form>
        </section>

        {/* Assignment Statistics & Progress Overview */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          <article className="p-5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col justify-between gap-3 h-full">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Semester progress
              </span>
              <span className="text-light-primary dark:text-dark-primary">
                <Icon name="trending_up" className="text-[20px]" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {semesterStats.progressPct}%
              </span>
              <span className="font-body text-body-sm text-success tabular-nums">
                {semesterStats.doneCount} of {semesterStats.totalCount} done
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-200"
                style={{ width: `${semesterStats.progressPct}%` }}
              />
            </div>
          </article>

          <article className="p-5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col justify-between gap-3 h-full">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Due in 48 hours
              </span>
              <span className="text-light-secondary dark:text-dark-secondary">
                <Icon name="schedule" className="text-[20px]" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {semesterStats.dueIn48HoursCount}
              </span>
              <span className="font-body text-body-sm text-light-secondary dark:text-dark-secondary tabular-nums">
                {urgentTodayCount} due today
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {nextDue ? `Next: ${nextDue.courseCode} ${nextDue.title}` : 'No upcoming deadlines'}
            </p>
          </article>

          <article className="p-5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col justify-between gap-3 h-full">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Active workload
              </span>
              <span className="text-light-primary dark:text-dark-primary">
                <Icon name="hourglass_top" className="text-[20px]" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {semesterStats.activeHoursRemaining.toFixed(1)}h
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                / {preferences.weeklyTargetHours}h target
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Across {activeAssignments.length} active{' '}
              {activeAssignments.length === 1 ? 'task' : 'tasks'}
            </p>
          </article>

          <article className="p-5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col justify-between gap-3 h-full">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Completed tasks
              </span>
              <span className="text-success">
                <Icon name="task_alt" className="text-[20px]" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {semesterStats.doneCount}
              </span>
              <span className="font-body text-body-sm text-success">
                {semesterStats.totalCount === 0 ? 'Ready to start' : `${semesterStats.progressPct}% done`}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {courses.length} active {courses.length === 1 ? 'subject' : 'subjects'} tracked
            </p>
          </article>
        </section>

        {/* Main Grid: Priority Task List + Upcoming Deadlines & Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Priority Task List (7 cols) */}
          <section className="lg:col-span-7 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Priority task list
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('assignments')}
                className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline dw-focus rounded"
              >
                View all {activeAssignments.length} active
              </button>
            </div>

            {priorityTasks.length === 0 ? (
              <div className="p-8 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col items-center text-center gap-3">
                <span className="w-11 h-11 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary flex items-center justify-center">
                  <Icon name="task_alt" className="text-[22px]" />
                </span>
                <p className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                  {searchQuery
                    ? 'No matching active tasks'
                    : assignments.length === 0
                      ? 'No assignments saved yet'
                      : 'All priority deadlines complete'}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {searchQuery
                    ? 'Try clearing your search or checking completed assignments.'
                    : 'Use quick-add above or create a new assignment to plan ahead.'}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('new-assignment')}
                  className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity duration-150 dw-focus"
                >
                  <Icon name="add" className="text-[16px]" />
                  <span>Create assignment</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {priorityTasks.map((task) => {
                  const remaining = getTimeRemainingLabel(task.dueDate, task.dueTime);
                  const isNewlyAdded = recentlyAddedIds.has(task.id);
                  const remainingColor =
                    remaining.urgency === 'overdue' || remaining.urgency === 'today'
                      ? 'text-light-error dark:text-dark-error'
                      : remaining.urgency === 'soon'
                        ? 'text-light-secondary dark:text-dark-secondary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant';

                  return (
                    <article
                      key={task.id}
                      className={`p-5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border dw-card dw-card-interactive flex flex-col gap-3 ${
                        isNewlyAdded
                          ? 'border-light-primary dark:border-dark-primary'
                          : 'border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-col gap-1 min-w-0">
                          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                            {task.courseCode} • {task.courseName}
                          </span>
                          <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                            {task.title}
                          </h3>
                        </div>
                        <PriorityBadge priority={task.priority} status={task.status} />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          <span className="font-body text-body-sm">
                            {formatDueDateLabel(task.dueDate, task.dueTime)}
                          </span>
                          <span className={`font-mono text-mono-sm tabular-nums ${remainingColor}`}>
                            {remaining.label}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onNavigate('edit-assignment', { assignmentId: task.id })}
                            aria-label={`Edit ${task.title}`}
                            className="p-1.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface dw-focus"
                          >
                            <Icon name="edit" className="text-[18px]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleAssignmentComplete(task.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary hover:text-light-on-primary dark:hover:bg-dark-primary dark:hover:text-dark-on-primary transition-colors duration-150 whitespace-nowrap dw-focus"
                          >
                            <Icon name="check_circle" className="text-[16px]" />
                            <span className="font-label text-label-md">Mark complete</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Column: Weekly Workload Chart, Completion Summary & Upcoming Deadlines (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            {/* Weekly Workload Chart */}
            <section className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                    This week’s workload
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Due hours &amp; study blocks vs. {dailyGoal}h daily goal
                  </p>
                </div>
                <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap">
                  {totalChartHours.toFixed(1)}h total
                </span>
              </div>

              <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4 border-b border-light-outline-variant dark:border-dark-outline-variant pb-2">
                {weeklyWorkloadDays.map((entry) => {
                  const heightPx =
                    entry.hours > 0 ? Math.max(8, Math.round((entry.hours / maxDayHours) * 96)) : 4;
                  const barColor = entry.isPeak
                    ? 'bg-light-secondary dark:bg-dark-secondary'
                    : entry.isMuted
                      ? 'bg-light-surface-variant dark:bg-dark-surface-variant'
                      : 'bg-light-primary dark:bg-dark-primary';
                  const valueColor = entry.isPeak
                    ? 'text-light-secondary dark:text-dark-secondary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant';

                  return (
                    <div
                      key={entry.day}
                      className="flex flex-col items-center gap-1.5 h-full justify-end"
                      title={`${entry.day} (${entry.iso}): ${entry.hours.toFixed(1)}h (${entry.course})`}
                    >
                      <span className={`font-mono text-mono-sm tabular-nums ${valueColor}`}>
                        {entry.hours.toFixed(1)}h
                      </span>
                      <div
                        className={`dw-bar w-full rounded-t-sm ${barColor}`}
                        style={{ height: `${heightPx}px` }}
                      />
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {entry.day}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Completion Summary & Upcoming Deadlines */}
            <section className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                  Completion overview
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline dw-focus rounded"
                >
                  Full report
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 p-3.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-high">
                <div className="flex flex-col gap-0.5">
                  <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    {semesterStats.totalCount === 0
                      ? 'Add your first deadline'
                      : `${semesterStats.doneCount} of ${semesterStats.totalCount} assignments completed`}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Synced with your personal Supabase account
                  </p>
                </div>
                <span className="font-mono text-mono-md tabular-nums text-success shrink-0">
                  {semesterStats.progressPct}%
                </span>
              </div>

              <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2.5">
                <h3 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Upcoming deadlines
                </h3>
                {upcomingDeadlines.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No upcoming deadlines.
                  </p>
                ) : (
                  upcomingDeadlines.map((item) => {
                    const rem = getTimeRemainingLabel(item.dueDate, item.dueTime);
                    const tone =
                      rem.urgency === 'today' || rem.urgency === 'overdue'
                        ? 'text-light-error dark:text-dark-error'
                        : rem.urgency === 'soon'
                          ? 'text-light-secondary dark:text-dark-secondary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onNavigate('edit-assignment', { assignmentId: item.id })}
                        className="w-full flex items-center justify-between gap-3 text-body-sm text-left hover:underline dw-focus rounded"
                      >
                        <span className="font-body text-light-on-surface dark:text-dark-on-surface truncate">
                          {item.courseCode} {item.title}
                        </span>
                        <span className={`font-mono text-mono-sm tabular-nums shrink-0 ${tone}`}>
                          {formatDueDateLabel(item.dueDate, item.dueTime).replace('Due ', '')}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
