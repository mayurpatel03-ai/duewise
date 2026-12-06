import React, { useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { useAppState } from '@/src/context/AppStateContext';
import type { Course } from '@/src/types';

interface SubjectManagerProps {
  onCourseAdded?: (course: Course) => void;
}

const COLOR_TONE_OPTIONS: Array<{
  value: Course['colorTone'];
  label: string;
  dotClass: string;
}> = [
  {
    value: 'primary',
    label: 'Forest',
    dotClass: 'bg-light-primary dark:bg-dark-primary',
  },
  {
    value: 'secondary',
    label: 'Amber',
    dotClass: 'bg-light-secondary dark:bg-dark-secondary',
  },
  {
    value: 'error',
    label: 'Coral',
    dotClass: 'bg-light-error dark:bg-dark-error',
  },
];

export function SubjectManager({ onCourseAdded }: SubjectManagerProps) {
  const { courses, assignments, addCourse, removeCourse } = useAppState();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [colorTone, setColorTone] = useState<Course['colorTone']>('primary');
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [confirmRemoveCode, setConfirmRemoveCode] = useState<string | null>(null);

  const assignmentCountByCourse = assignments.reduce<Record<string, number>>((acc, item) => {
    acc[item.courseCode] = (acc[item.courseCode] ?? 0) + 1;
    return acc;
  }, {});

  const showNotice = (message: string) => {
    setError(null);
    setStatusNotice(message);
    window.setTimeout(() => setStatusNotice(null), 2400);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addCourse({ code, name, colorTone });
    if (!res.ok) {
      setError(res.error ?? 'Could not add subject.');
      return;
    }
    setCode('');
    setName('');
    setColorTone('primary');
    if (res.course) {
      onCourseAdded?.(res.course);
      showNotice(`Added ${res.course.code} ${res.course.name}`);
    }
  };

  const handleRemove = (courseCode: string) => {
    const linkedCount = assignmentCountByCourse[courseCode] ?? 0;
    if (linkedCount > 0 && confirmRemoveCode !== courseCode) {
      setConfirmRemoveCode(courseCode);
      setError(null);
      return;
    }

    const res = removeCourse(courseCode);
    if (!res.ok) {
      setError(res.error ?? 'Could not remove subject.');
      return;
    }
    setConfirmRemoveCode(null);
    showNotice(`Removed ${courseCode}`);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Add Subject Form */}
      <form
        onSubmit={handleAdd}
        className="p-4 rounded bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
      >
        <label className="sm:col-span-3 flex flex-col gap-1.5">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Subject code
          </span>
          <input
            type="text"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g., MATH-240"
            maxLength={16}
            className="w-full px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-mono text-mono-md uppercase placeholder:normal-case focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
          />
        </label>

        <label className="sm:col-span-5 flex flex-col gap-1.5">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Subject name
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g., Linear Algebra"
            maxLength={60}
            className="w-full px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
          />
        </label>

        <label className="sm:col-span-2 flex flex-col gap-1.5">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Color
          </span>
          <select
            value={colorTone}
            onChange={(e) => setColorTone(e.target.value as Course['colorTone'])}
            className="w-full px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
          >
            {COLOR_TONE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity duration-150 whitespace-nowrap dw-focus"
          >
            <Icon name="add" className="text-[18px]" />
            <span>Add</span>
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="font-label text-label-sm text-light-error dark:text-dark-error">
          {error}
        </p>
      )}
      {statusNotice && !error && (
        <p className="font-label text-label-sm text-success">{statusNotice}</p>
      )}

      {/* Active Subjects List */}
      <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
        {courses.map((course) => {
          const count = assignmentCountByCourse[course.code] ?? 0;
          const dotClass =
            COLOR_TONE_OPTIONS.find((opt) => opt.value === course.colorTone)?.dotClass ??
            'bg-light-primary dark:bg-dark-primary';
          const isConfirming = confirmRemoveCode === course.code;
          const isLastSubject = courses.length <= 1;

          return (
            <div
              key={course.code}
              className="px-4 py-3 bg-light-surface-container-lowest dark:bg-dark-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotClass}`} />
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary shrink-0">
                    {course.code}
                  </span>
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                    {course.name}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    ({count} {count === 1 ? 'assignment' : 'assignments'})
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                {isConfirming ? (
                  <>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Keep tasks &amp; remove?
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemove(course.code)}
                      className="px-2.5 py-1 rounded bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error font-label text-label-sm hover:opacity-90 dw-focus"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveCode(null)}
                      className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant dw-focus"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isLastSubject}
                    onClick={() => handleRemove(course.code)}
                    aria-label={`Remove ${course.code} ${course.name}`}
                    title={isLastSubject ? 'Keep at least one subject' : `Remove ${course.code}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:border-light-error dark:hover:border-dark-error disabled:opacity-40 disabled:pointer-events-none transition-colors duration-150 font-label text-label-sm dw-focus"
                  >
                    <Icon name="delete" className="text-[15px]" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface ManageSubjectsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCourseAdded?: (course: Course) => void;
}

export function ManageSubjectsModal({
  isOpen,
  onClose,
  onCourseAdded,
}: ManageSubjectsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-inverse-surface/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-subjects-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-lg p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2
              id="manage-subjects-modal-title"
              className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Manage subjects
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Add new courses or remove subjects from your Fall Quarter planner.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subjects modal"
            className="p-1.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface dw-focus"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </div>

        <SubjectManager onCourseAdded={onCourseAdded} />

        <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 dw-focus"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
