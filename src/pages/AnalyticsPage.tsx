import { useMemo, useState } from 'react';
import { AppShell } from '@/src/components/layout/AppShell';
import { useAppState } from '@/src/context/AppStateContext';
import type { AppRoute } from '@/src/types';
import { formatDueDateLabel, parseDueDateTime } from '@/src/utils/dateUtils';

interface AnalyticsPageProps {
  onNavigate: (route: AppRoute) => void;
}

type Timeframe = 'quarter' | '30d' | 'week';

export function AnalyticsPage({ onNavigate }: AnalyticsPageProps) {
  const { courses, assignments, profile } = useAppState();
  const [timeframe, setTimeframe] = useState<Timeframe>('quarter');

  const filteredAssignments = useMemo(() => {
    if (timeframe === 'quarter') return assignments;
    const now = Date.now();
    const daysWindow = timeframe === 'week' ? 7 : 30;
    const minMs = now - daysWindow * 24 * 3600 * 1000;
    const maxMs = now + daysWindow * 24 * 3600 * 1000;
    return assignments.filter((a) => {
      const dueMs = parseDueDateTime(a.dueDate, a.dueTime).getTime();
      return dueMs >= minMs && dueMs <= maxMs;
    });
  }, [assignments, timeframe]);

  const stats = useMemo(() => {
    const total = filteredAssignments.length;
    const completed = filteredAssignments.filter((a) => a.status === 'completed');
    const active = filteredAssignments.filter((a) => a.status !== 'completed');
    const totalHours = filteredAssignments.reduce((sum, a) => sum + a.estimatedHours, 0);
    const completedHours = completed.reduce((sum, a) => sum + a.estimatedHours, 0);
    const remainingHours = active.reduce((sum, a) => sum + a.estimatedHours, 0);
    const completionRate = total > 0 ? Math.round((completed.length / total) * 100) : 0;

    const sub =
      timeframe === 'week'
        ? `${profile.term} • Current 7-day window summary.`
        : timeframe === '30d'
          ? `${profile.term} • 30-day window summary.`
          : `${profile.term} • Full assignment summary.`;

    return {
      sub,
      total,
      completedCount: completed.length,
      activeCount: active.length,
      completionRate,
      totalHours,
      completedHours,
      remainingHours,
    };
  }, [filteredAssignments, timeframe, profile.term]);

  const courseBreakdown = useMemo(() => {
    const knownCodes = new Set(courses.map((c) => c.code));
    const extraCodes = Array.from(
      new Set(
        filteredAssignments
          .map((a) => a.courseCode)
          .filter((code) => !knownCodes.has(code))
      )
    );

    const rows = [
      ...courses.map((course) => ({
        code: course.code,
        fullName: course.fullName,
        colorTone: course.colorTone,
      })),
      ...extraCodes.map((code) => ({
        code,
        fullName: code,
        colorTone: 'primary' as const,
      })),
    ];

    return rows.map((course) => {
      const assignedHours = filteredAssignments
        .filter((a) => a.courseCode === course.code)
        .reduce((sum, a) => sum + a.estimatedHours, 0);
      return {
        ...course,
        displayHours: assignedHours,
      };
    });
  }, [courses, filteredAssignments]);

  const maxCourseHours = Math.max(1, ...courseBreakdown.map((c) => c.displayHours));

  const recentCompleted = useMemo(() => {
    return assignments
      .filter((a) => a.status === 'completed')
      .sort(
        (a, b) =>
          parseDueDateTime(b.dueDate, b.dueTime).getTime() -
          parseDueDateTime(a.dueDate, a.dueTime).getTime()
      )
      .slice(0, 5);
  }, [assignments]);

  const statusBreakdown = useMemo(() => {
    const total = Math.max(1, filteredAssignments.length);
    const notStarted = filteredAssignments.filter((a) => a.status === 'not-started').length;
    const inProgress = filteredAssignments.filter((a) => a.status === 'in-progress').length;
    const completed = filteredAssignments.filter((a) => a.status === 'completed').length;
    return [
      {
        label: 'Not Started',
        count: notStarted,
        pct: Math.round((notStarted / total) * 100),
        barClass: 'bg-light-surface-variant dark:bg-dark-surface-variant',
      },
      {
        label: 'In Progress',
        count: inProgress,
        pct: Math.round((inProgress / total) * 100),
        barClass: 'bg-light-secondary dark:bg-dark-secondary',
      },
      {
        label: 'Completed',
        count: completed,
        pct: Math.round((completed / total) * 100),
        barClass: 'bg-light-primary dark:bg-dark-primary',
      },
    ];
  }, [filteredAssignments]);

  return (
    <AppShell title="Analytics" currentRoute="analytics" onNavigate={onNavigate}>
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Academic productivity
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {stats.sub}
            </p>
          </div>
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as Timeframe)}
            aria-label="Timeframe"
            className="px-3.5 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container font-body text-body-md focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
          >
            <option value="quarter">All assignments</option>
            <option value="30d">±30 days window</option>
            <option value="week">This week (±7 days)</option>
          </select>
        </div>

        {/* KPI Row */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
          <article className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Completion rate
            </span>
            <span className="font-headline text-display-md-mobile md:text-display-md tabular-nums text-light-primary dark:text-dark-primary">
              {stats.completionRate}%
            </span>
            <span className="font-body text-body-sm text-success">
              {stats.completedCount} of {stats.total} assignments completed
            </span>
          </article>

          <article className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total estimated workload
            </span>
            <span className="font-headline text-display-md-mobile md:text-display-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {stats.totalHours.toFixed(1)} hrs
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {stats.remainingHours.toFixed(1)} hrs still active
            </span>
          </article>

          <article className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Completed study hours
            </span>
            <span className="font-headline text-display-md-mobile md:text-display-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {stats.completedHours.toFixed(1)} hrs
            </span>
            <span className="font-body text-body-sm text-success">
              {stats.activeCount} active {stats.activeCount === 1 ? 'task' : 'tasks'} remaining
            </span>
          </article>
        </section>

        {/* Status Distribution */}
        <section className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Assignment status breakdown
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Live breakdown across all assignments synced in your planner
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
              {stats.total} total tracked
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {statusBreakdown.map((item) => (
              <div
                key={item.label}
                className="p-4 rounded bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md">{item.label}</span>
                  <span className="font-mono text-mono-sm tabular-nums">
                    {item.count} ({stats.total > 0 ? `${item.pct}%` : '0%'})
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.barClass}`}
                    style={{ width: `${stats.total > 0 ? item.pct : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Course Workload Breakdown & Recent Completed Milestones */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <article className="lg:col-span-7 p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-5">
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Estimated hours by subject
            </h2>
            <div className="flex flex-col gap-4">
              {courseBreakdown.map((course) => {
                const widthPct = Math.max(
                  course.displayHours > 0 ? 8 : 0,
                  Math.round((course.displayHours / maxCourseHours) * 85)
                );
                const barClass =
                  course.colorTone === 'secondary'
                    ? 'bg-light-secondary dark:bg-dark-secondary'
                    : course.colorTone === 'error'
                      ? 'bg-light-error dark:bg-dark-error'
                      : 'bg-light-primary dark:bg-dark-primary';

                return (
                  <div key={course.code} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between font-body text-body-md">
                      <span>{course.fullName}</span>
                      <span className="font-mono text-mono-md tabular-nums">
                        {course.displayHours.toFixed(1)} hrs
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barClass}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </article>

          <article className="lg:col-span-5 p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-4">
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Completed milestones
            </h2>
            {recentCompleted.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Complete an assignment in your planner to see your finished milestones here.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {recentCompleted.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-label text-label-md truncate">{m.title}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {m.courseCode} • {formatDueDateLabel(m.dueDate, m.dueTime).replace('Due ', '')}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm shrink-0">
                      Done
                    </span>
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>
      </main>
    </AppShell>
  );
}
