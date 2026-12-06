import { useState } from 'react';
import { AppShell } from '@/src/components/layout/AppShell';
import { useAppState } from '@/src/context/AppStateContext';
import type { AppRoute } from '@/src/types';

interface AnalyticsPageProps {
  onNavigate: (route: AppRoute) => void;
}

type Timeframe = 'quarter' | '30d' | 'week';

const TIMEFRAME_STATS: Record<
  Timeframe,
  { sub: string; rate: string; hours: string; lead: string }
> = {
  quarter: {
    sub: 'Fall Quarter 2026 • Weeks 1–11 performance summary.',
    rate: '96.2%',
    hours: '16.4 hrs',
    lead: '18.5 hrs',
  },
  '30d': {
    sub: 'Last 30 days • Nov 6 – Dec 6 performance summary.',
    rate: '98.0%',
    hours: '17.2 hrs',
    lead: '21.0 hrs',
  },
  week: {
    sub: 'Week 11 • Dec 1 – Dec 6 performance summary.',
    rate: '100%',
    hours: '15.0 hrs',
    lead: '24.5 hrs',
  },
};

export function AnalyticsPage({ onNavigate }: AnalyticsPageProps) {
  const { courses, assignments } = useAppState();
  const [timeframe, setTimeframe] = useState<Timeframe>('quarter');
  const activeStats = TIMEFRAME_STATS[timeframe];

  const courseBreakdown = courses.map((course) => {
    const assignedHours = assignments
      .filter((a) => a.courseCode === course.code)
      .reduce((sum, a) => sum + a.estimatedHours, 0);
    const hours = course.totalHoursLogged > 0 ? course.totalHoursLogged : assignedHours;
    return {
      ...course,
      displayHours: hours,
    };
  });

  const maxCourseHours = Math.max(1, ...courseBreakdown.map((c) => c.displayHours));

  return (
    <AppShell title="Analytics" currentRoute="analytics" onNavigate={onNavigate}>
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Academic productivity
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {activeStats.sub}
            </p>
          </div>
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as Timeframe)}
            aria-label="Timeframe"
            className="px-3.5 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container font-body text-body-md focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
          >
            <option value="quarter">Fall Quarter 2026</option>
            <option value="30d">Last 30 days</option>
            <option value="week">This week</option>
          </select>
        </div>

        {/* KPI Row */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
          <article className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              On-time submission rate
            </span>
            <span className="font-headline text-display-md-mobile md:text-display-md tabular-nums text-light-primary dark:text-dark-primary">
              {activeStats.rate}
            </span>
            <span className="font-body text-body-sm text-success">+4.1% vs. Spring 2026</span>
          </article>
          <article className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Weekly focus average
            </span>
            <span className="font-headline text-display-md-mobile md:text-display-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {activeStats.hours}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Peak focus: Tue &amp; Thu evenings
            </span>
          </article>
          <article className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Avg. lead time before due
            </span>
            <span className="font-headline text-display-md-mobile md:text-display-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {activeStats.lead}
            </span>
            <span className="font-body text-body-sm text-success">Zero late submissions in Nov</span>
          </article>
        </section>

        {/* Weekly Trend SVG Chart */}
        <section className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                On-time completion trajectory
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Weekly percentage of assignments submitted before deadline (Weeks 6–11)
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
              Steady upward trend
            </span>
          </div>
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 640 160"
              className="w-full min-w-[480px] h-40 text-light-primary dark:text-dark-primary"
              aria-label="On-time completion trajectory chart"
            >
              <line
                x1="40"
                y1="25"
                x2="610"
                y2="25"
                stroke="currentColor"
                strokeOpacity="0.12"
                strokeDasharray="4 4"
              />
              <line
                x1="40"
                y1="70"
                x2="610"
                y2="70"
                stroke="currentColor"
                strokeOpacity="0.12"
                strokeDasharray="4 4"
              />
              <line
                x1="40"
                y1="115"
                x2="610"
                y2="115"
                stroke="currentColor"
                strokeOpacity="0.12"
                strokeDasharray="4 4"
              />
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points="60,105 166,88 272,72 378,56 484,42 590,30"
              />
              <circle cx="60" cy="105" r="5" fill="currentColor" />
              <circle cx="166" cy="88" r="5" fill="currentColor" />
              <circle cx="272" cy="72" r="5" fill="currentColor" />
              <circle cx="378" cy="56" r="5" fill="currentColor" />
              <circle cx="484" cy="42" r="5" fill="currentColor" />
              <circle cx="590" cy="30" r="6" fill="currentColor" />
              <text x="50" y="145" fill="currentColor" fontSize="11" opacity="0.7">
                Wk 6 (86%)
              </text>
              <text x="156" y="145" fill="currentColor" fontSize="11" opacity="0.7">
                Wk 7 (89%)
              </text>
              <text x="262" y="145" fill="currentColor" fontSize="11" opacity="0.7">
                Wk 8 (91%)
              </text>
              <text x="368" y="145" fill="currentColor" fontSize="11" opacity="0.7">
                Wk 9 (93%)
              </text>
              <text x="470" y="145" fill="currentColor" fontSize="11" opacity="0.7">
                Wk 10 (95%)
              </text>
              <text x="568" y="145" fill="currentColor" fontSize="11" fontWeight="600">
                Wk 11 (96%)
              </text>
            </svg>
          </div>
        </section>

        {/* Course Workload Breakdown */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <article className="lg:col-span-7 p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-5">
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Hours invested by course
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
              Recent milestones
            </h2>
            <div className="flex flex-col gap-3">
              {[
                { title: 'Graph Traversal Reflection', sub: 'CS-301 • Dec 4' },
                { title: 'Titration Lab Data Analysis', sub: 'CHEM-212 • Dec 1' },
                { title: 'Fiscal Multiplier Memo', sub: 'ECON-204 • Nov 28' },
              ].map((m) => (
                <div
                  key={m.title}
                  className="p-3.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-between"
                >
                  <div>
                    <p className="font-label text-label-md">{m.title}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {m.sub}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                    On time
                  </span>
                </div>
              ))}
            </div>
          </article>
        </section>
      </main>
    </AppShell>
  );
}
