import { useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { ThemeToggle } from '@/src/components/common/ThemeToggle';
import { HERO_STUDY_DESK } from '@/src/data/sampleData';
import type { AppRoute } from '@/src/types';

interface LandingPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [heroImgError, setHeroImgError] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface">
      {/* Top Site Navigation */}
      <header className="sticky top-0 z-30 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded shrink-0"
          >
            <span className="w-9 h-9 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center">
              <Icon name="school" className="text-[20px]" />
            </span>
            <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
              DueWise
            </span>
          </button>

          <nav aria-label="Marketing navigation" className="hidden md:flex items-center gap-8">
            <a
              href="#features"
              className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-150 whitespace-nowrap"
            >
              Features
            </a>
            <a
              href="#workflow"
              className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-150 whitespace-nowrap"
            >
              How it works
            </a>
            <a
              href="#preview"
              className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-150 whitespace-nowrap"
            >
              Workspace
            </a>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-150 whitespace-nowrap dw-focus rounded"
            >
              Live Demo
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => onNavigate('signin')}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-150 whitespace-nowrap dw-focus"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center justify-center px-4 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-150 whitespace-nowrap dw-focus"
            >
              Open planner
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 flex flex-col gap-6">
              <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary">
                <Icon name="auto_awesome" className="text-[16px]" />
                <span className="font-label text-label-sm">Built for Fall 2026 university terms</span>
              </div>

              <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance">
                Never miss a deadline. Plan your semester with calm precision.
              </h1>

              <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose">
                DueWise brings every syllabus deadline, weekly study workload, and AI-prioritized
                study block into one focused workspace—so you spend less time panicking and more
                time doing great work.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('signin')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90 transition-opacity duration-150 whitespace-nowrap dw-focus"
                >
                  <Icon name="arrow_forward" className="text-[18px]" />
                  <span className="font-label text-label-lg">Start planning free</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-150 whitespace-nowrap dw-focus"
                >
                  <span className="font-label text-label-lg">Explore live dashboard</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-6 pt-6 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <div>
                  <p className="font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    94%
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    On-time submission rate
                  </p>
                </div>
                <div>
                  <p className="font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    4.2 hrs
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Saved weekly planning
                  </p>
                </div>
                <div>
                  <p className="font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    18,400+
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Students across 120 campuses
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-lg overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container shadow-md">
                {!heroImgError ? (
                  <img
                    src={HERO_STUDY_DESK}
                    alt="Calm sunlit university study desk with notebook and laptop"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-72 sm:h-80 object-cover"
                  />
                ) : (
                  <div className="w-full h-72 sm:h-80 dw-gradient-banner flex items-center justify-center text-white">
                    <Icon name="school" className="text-[48px]" />
                  </div>
                )}
                <div className="p-6 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                        CS-301 • Algorithms
                      </span>
                      <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                        Dynamic Programming Problem Set 4
                      </h2>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm shrink-0">
                      High
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-body text-body-sm">Due Dec 8, 11:59 PM</span>
                    <span className="font-mono text-mono-sm tabular-nums text-light-secondary dark:text-dark-secondary">
                      2d 14h left
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section
          id="features"
          className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-y border-light-outline-variant dark:border-dark-outline-variant py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface mb-3">
                Designed around how university terms actually move
              </h2>
              <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                From quiet syllabus weeks to overlapping midterms, DueWise adapts your daily focus
                without the noise.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
              {[
                {
                  icon: 'timer',
                  title: 'Live countdowns',
                  body: 'Monospace remaining-time badges surface urgent deadlines before they sneak up.',
                },
                {
                  icon: 'calendar_month',
                  title: 'Month & week views',
                  body: 'Spot heavy exam clusters weeks ahead and balance study hours across days.',
                },
                {
                  icon: 'psychology',
                  title: 'AI study planner',
                  body: 'Break large term papers into realistic daily milestones based on your energy.',
                },
                {
                  icon: 'insights',
                  title: 'Workload analytics',
                  body: 'Track completion streaks, weekly hours per course, and on-time momentum.',
                },
              ].map((feat) => (
                <article
                  key={feat.title}
                  className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3 h-full"
                >
                  <span className="w-10 h-10 rounded bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary flex items-center justify-center">
                    <Icon name={feat.icon} className="text-[20px]" />
                  </span>
                  <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                    {feat.title}
                  </h3>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {feat.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Workflow & CTA */}
        <section id="workflow" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div
            id="preview"
            className="rounded-lg bg-light-primary dark:bg-dark-surface-container-high text-light-on-primary dark:text-dark-on-surface p-8 lg:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 border border-light-primary dark:border-dark-outline-variant"
          >
            <div className="max-w-xl flex flex-col gap-3">
              <h2 className="font-headline text-headline-lg">
                Ready to organize your Fall 2026 workload?
              </h2>
              <p className="font-body text-body-lg opacity-90">
                Jump straight into Maya Lin’s sample workspace or create your own student account in
                30 seconds.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded bg-light-surface-container-lowest text-light-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-150 whitespace-nowrap dw-focus"
              >
                <span>Launch sample workspace</span>
                <Icon name="arrow_forward" className="text-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('signin')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded border border-light-on-primary dark:border-dark-outline-variant text-light-on-primary dark:text-dark-on-surface font-label text-label-lg hover:opacity-80 transition-opacity duration-150 whitespace-nowrap dw-focus"
              >
                <span>Create account</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-light-outline-variant dark:border-dark-outline-variant py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
              DueWise
            </span>
            <span className="font-body text-body-sm">© 2026 Smart Assignment Deadline Planner</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assignments')}
              className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              Assignments
            </button>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              Calendar
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              AI Assistant
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
