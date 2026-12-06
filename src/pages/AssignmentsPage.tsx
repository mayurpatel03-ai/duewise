import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { Modal } from '@/src/components/common/Modal';
import { PriorityBadge } from '@/src/components/common/PriorityBadge';
import { AppShell } from '@/src/components/layout/AppShell';
import { ManageSubjectsModal } from '@/src/components/subjects/SubjectManager';
import { useAppState } from '@/src/context/AppStateContext';
import type { AppRoute, AssignmentStatus } from '@/src/types';
import {
  formatDueDateLabel,
  formatShortSubmittedDate,
  getPriorityWeight,
  getTimeRemainingLabel,
  parseDueDateTime,
} from '@/src/utils/dateUtils';

interface AssignmentsPageProps {
  onNavigate: (route: AppRoute, options?: { assignmentId?: string; prefillDate?: string }) => void;
}

type StatusFilter = 'all' | AssignmentStatus;
type SortMode = 'due-soonest' | 'priority-highest' | 'hours-most';

export function AssignmentsPage({ onNavigate }: AssignmentsPageProps) {
  const { assignments, courses, deleteAssignment, toggleAssignmentComplete } = useAppState();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('due-soonest');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewEmpty, setPreviewEmpty] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [subjectsModalOpen, setSubjectsModalOpen] = useState(false);

  useEffect(() => {
    if (courseFilter !== 'all' && !courses.some((c) => c.code === courseFilter)) {
      setCourseFilter('all');
    }
  }, [courses, courseFilter]);

  const counts = useMemo(() => {
    return {
      all: assignments.length,
      'in-progress': assignments.filter((a) => a.status === 'in-progress').length,
      'not-started': assignments.filter((a) => a.status === 'not-started').length,
      completed: assignments.filter((a) => a.status === 'completed').length,
    };
  }, [assignments]);

  const activeCourseCount = courses.length;

  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assignments
      .filter((item) => {
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (courseFilter !== 'all' && item.courseCode !== courseFilter) return false;
        if (q) {
          const hay = `${item.title} ${item.courseCode} ${item.courseName} ${item.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === 'priority-highest') {
          return getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
        }
        if (sortMode === 'hours-most') {
          return b.estimatedHours - a.estimatedHours;
        }
        // due-soonest
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (b.status === 'completed' && a.status !== 'completed') return -1;
        return (
          parseDueDateTime(a.dueDate, a.dueTime).getTime() -
          parseDueDateTime(b.dueDate, b.dueTime).getTime()
        );
      });
  }, [assignments, statusFilter, courseFilter, searchQuery, sortMode]);

  const handleToggleLoading = () => {
    setPreviewLoading((prev) => !prev);
    setPreviewEmpty(false);
  };

  const handleToggleEmpty = () => {
    setPreviewEmpty((prev) => !prev);
    setPreviewLoading(false);
  };

  const statusTabs: Array<{ key: StatusFilter; label: string }> = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'in-progress', label: `In Progress (${counts['in-progress']})` },
    { key: 'not-started', label: `Not Started (${counts['not-started']})` },
    { key: 'completed', label: `Completed (${counts.completed})` },
  ];

  const statusLabel = (status: AssignmentStatus) => {
    if (status === 'completed') return 'Done';
    if (status === 'in-progress') return 'In Progress';
    return 'Not Started';
  };

  return (
    <AppShell
      title="Assignments"
      currentRoute="assignments"
      onNavigate={onNavigate}
      showSearch
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              All assignments
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {assignments.length} assignments across {activeCourseCount}{' '}
              {activeCourseCount === 1 ? 'subject' : 'subjects'}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubjectsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary font-label text-label-md transition-colors duration-150 whitespace-nowrap dw-focus"
            >
              <Icon name="menu_book" className="text-[16px]" />
              <span>Manage subjects</span>
            </button>
            <button
              type="button"
              onClick={handleToggleLoading}
              aria-pressed={previewLoading}
              className={`px-3 py-1.5 rounded border font-label text-label-md transition-colors duration-150 whitespace-nowrap dw-focus ${
                previewLoading
                  ? 'border-light-primary dark:border-dark-primary bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                  : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              Preview loading
            </button>
            <button
              type="button"
              onClick={handleToggleEmpty}
              aria-pressed={previewEmpty}
              className={`px-3 py-1.5 rounded border font-label text-label-md transition-colors duration-150 whitespace-nowrap dw-focus ${
                previewEmpty
                  ? 'border-light-primary dark:border-dark-primary bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                  : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              Preview empty
            </button>
          </div>
        </div>

        {/* Filters & Sorting Bar */}
        <section className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <div
            role="tablist"
            aria-label="Status filter"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
          >
            {statusTabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPreviewEmpty(false);
                  }}
                  className={
                    active
                      ? 'px-3 py-1.5 rounded-sm bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md whitespace-nowrap dw-focus'
                      : 'px-3 py-1.5 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-md whitespace-nowrap dw-focus'
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              aria-label="Filter by course"
              className="px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            >
              <option value="all">All courses</option>
              {courses.map((course) => (
                <option key={course.code} value={course.code}>
                  {course.code} {course.name}
                </option>
              ))}
            </select>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Sort assignments"
              className="px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            >
              <option value="due-soonest">Sort: Due date (soonest)</option>
              <option value="priority-highest">Sort: Priority (highest)</option>
              <option value="hours-most">Sort: Estimated hours</option>
            </select>
          </div>
        </section>

        {/* Loading Skeleton State */}
        {previewLoading ? (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="p-5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant animate-pulse flex flex-col gap-4"
              >
                <div className="h-4 w-24 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high" />
                <div className="h-6 w-3/4 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high" />
                <div className="h-4 w-1/2 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high" />
              </div>
            ))}
          </section>
        ) : previewEmpty || filteredAssignments.length === 0 ? (
          /* Empty State */
          <section className="p-12 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center text-center gap-4">
            <span className="w-12 h-12 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary flex items-center justify-center">
              <Icon name="task_alt" className="text-[24px]" />
            </span>
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              No assignments match this filter
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
              Clear your search or add a new syllabus deadline to keep your Fall Quarter plan up to
              date.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {(searchQuery || statusFilter !== 'all' || courseFilter !== 'all' || previewEmpty) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setCourseFilter('all');
                    setPreviewEmpty(false);
                  }}
                  className="px-4 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container font-label text-label-lg text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high dw-focus"
                >
                  Clear filters
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('new-assignment')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-150 dw-focus"
              >
                Add assignment
              </button>
            </div>
          </section>
        ) : (
          /* Assignment Cards Grid */
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {filteredAssignments.map((item) => {
              const isCompleted = item.status === 'completed';
              const remaining = getTimeRemainingLabel(item.dueDate, item.dueTime);
              const remainingColor = isCompleted
                ? 'text-success'
                : remaining.urgency === 'overdue' || remaining.urgency === 'today'
                  ? 'text-light-error dark:text-dark-error'
                  : remaining.urgency === 'soon'
                    ? 'text-light-secondary dark:text-dark-secondary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant';

              return (
                <article
                  key={item.id}
                  className="p-5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm dw-card flex flex-col justify-between gap-4 h-full"
                >
                  <header className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                        {item.courseCode} • {item.courseName}
                      </span>
                      <h2
                        className={`font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface ${
                          isCompleted ? 'line-through opacity-75' : ''
                        }`}
                      >
                        {item.title}
                      </h2>
                    </div>
                    <PriorityBadge priority={item.priority} status={item.status} />
                  </header>

                  <div className="flex items-center justify-between gap-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-body text-body-sm">
                      {isCompleted && item.submittedAt
                        ? formatShortSubmittedDate(item.submittedAt)
                        : formatDueDateLabel(item.dueDate, item.dueTime)}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {item.estimatedHours.toFixed(1)}h est.
                      </span>
                      <span className={`font-mono text-mono-sm tabular-nums ${remainingColor}`}>
                        {isCompleted ? 'On time' : remaining.label}
                      </span>
                    </div>
                  </div>

                  <footer className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
                    <span
                      className={`font-label text-label-sm ${
                        isCompleted
                          ? 'text-success'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {statusLabel(item.status)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onNavigate('edit-assignment', { assignmentId: item.id })}
                        aria-label={`Edit ${item.title}`}
                        className="p-1.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface dw-focus"
                      >
                        <Icon name="edit" className="text-[18px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="p-1.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error dw-focus"
                      >
                        <Icon name="delete" className="text-[18px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleAssignmentComplete(item.id)}
                        className={
                          isCompleted
                            ? 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-success-container text-on-success-container font-label text-label-md transition-colors duration-150 whitespace-nowrap dw-focus'
                            : 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary hover:text-light-on-primary dark:hover:bg-dark-primary dark:hover:text-dark-on-primary font-label text-label-md transition-colors duration-150 whitespace-nowrap dw-focus'
                        }
                      >
                        <Icon name="check_circle" className="text-[16px]" />
                        <span>{isCompleted ? 'Completed' : 'Done'}</span>
                      </button>
                    </div>
                  </footer>
                </article>
              );
            })}
          </section>
        )}
      </main>

      <ManageSubjectsModal
        isOpen={subjectsModalOpen}
        onClose={() => setSubjectsModalOpen(false)}
      />

      <Modal
        isOpen={pendingDeleteId !== null}
        title="Delete this assignment?"
        description="This will permanently remove the assignment and its study reminders from your planner."
        confirmLabel="Delete"
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => {
          if (pendingDeleteId) {
            deleteAssignment(pendingDeleteId);
          }
          setPendingDeleteId(null);
        }}
      />
    </AppShell>
  );
}
