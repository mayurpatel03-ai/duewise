import React, { useEffect, useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { ThemeToggle } from '@/src/components/common/ThemeToggle';
import { ManageSubjectsModal } from '@/src/components/subjects/SubjectManager';
import { useAppState } from '@/src/context/AppStateContext';
import type {
  AppRoute,
  AssignmentPriority,
  AssignmentStatus,
  CourseCode,
} from '@/src/types';
import { REFERENCE_TODAY_ISO } from '@/src/utils/dateUtils';

interface AssignmentFormPageProps {
  mode: 'create' | 'edit';
  assignmentId?: string;
  prefillDate?: string;
  onNavigate: (route: AppRoute) => void;
}

const PRIORITY_OPTIONS: Array<{ value: AssignmentPriority; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export function AssignmentFormPage({
  mode,
  assignmentId,
  prefillDate,
  onNavigate,
}: AssignmentFormPageProps) {
  const { assignments, courses, addAssignment, updateAssignment } = useAppState();
  const [subjectsModalOpen, setSubjectsModalOpen] = useState(false);

  const existing =
    mode === 'edit' && assignmentId
      ? assignments.find((a) => a.id === assignmentId)
      : undefined;

  const defaultCourseCode = courses[0]?.code ?? 'CS-301';

  const [title, setTitle] = useState(existing?.title ?? '');
  const [courseCode, setCourseCode] = useState<CourseCode>(
    existing?.courseCode ?? defaultCourseCode
  );
  const [status, setStatus] = useState<AssignmentStatus>(
    existing?.status ?? (mode === 'create' ? 'not-started' : 'in-progress')
  );
  const [dueDate, setDueDate] = useState(existing?.dueDate ?? prefillDate ?? '2026-12-09');
  const [dueTime, setDueTime] = useState(existing?.dueTime ?? '23:59');
  const [estimatedHours, setEstimatedHours] = useState<string>(
    String(existing?.estimatedHours ?? 2.5)
  );
  const [priority, setPriority] = useState<AssignmentPriority>(existing?.priority ?? 'high');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [titleError, setTitleError] = useState(false);

  useEffect(() => {
    if (existing) {
      setTitle(existing.title);
      setCourseCode(existing.courseCode);
      setStatus(existing.status);
      setDueDate(existing.dueDate);
      setDueTime(existing.dueTime);
      setEstimatedHours(String(existing.estimatedHours));
      setPriority(existing.priority);
      setNotes(existing.notes);
      setTitleError(false);
    } else if (mode === 'create') {
      setTitle('');
      setCourseCode(courses[0]?.code ?? 'CS-301');
      setStatus('not-started');
      setDueDate(prefillDate ?? REFERENCE_TODAY_ISO);
      setDueTime('23:59');
      setEstimatedHours('2.5');
      setPriority('medium');
      setNotes('');
      setTitleError(false);
    }
  }, [existing, mode, prefillDate]);

  useEffect(() => {
    if (
      mode === 'create' &&
      courses.length > 0 &&
      !courses.some((c) => c.code === courseCode)
    ) {
      setCourseCode(courses[0].code);
    }
  }, [courses, courseCode, mode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError(true);
      return;
    }
    setTitleError(false);

    const payload = {
      title: title.trim(),
      courseCode,
      status,
      priority,
      dueDate: dueDate || REFERENCE_TODAY_ISO,
      dueTime: dueTime || '23:59',
      estimatedHours: Math.max(0.5, Number(estimatedHours) || 1.5),
      notes,
    };

    if (mode === 'edit' && existing) {
      updateAssignment(existing.id, payload);
    } else {
      addAssignment(payload);
    }
    onNavigate('assignments');
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Focused Task Flow Header */}
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('assignments')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-150 whitespace-nowrap dw-focus"
          >
            <Icon name="arrow_back" className="text-[18px]" />
            <span>Back to assignments</span>
          </button>
        </div>

        <ThemeToggle />
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-8 lg:py-12">
        <div className="p-6 sm:p-8 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col gap-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                {mode === 'edit' ? 'Edit assignment' : 'Create assignment'}
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {mode === 'edit'
                  ? 'Update deadline details, priority level, and estimated study hours.'
                  : 'Add a syllabus deadline, priority level, and estimated study hours.'}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant font-mono text-mono-sm text-light-primary dark:text-dark-primary shrink-0">
              {courseCode}
            </span>
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Assignment title
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (e.target.value.trim()) setTitleError(false);
                }}
                placeholder="e.g., Dynamic Programming Problem Set 4"
                aria-invalid={titleError}
                className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
              />
              {titleError && (
                <span role="alert" className="font-body text-body-sm text-light-error dark:text-dark-error">
                  Assignment title is required.
                </span>
              )}
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="assignment-course-select"
                    className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                  >
                    Subject / Course
                  </label>
                  <button
                    type="button"
                    onClick={() => setSubjectsModalOpen(true)}
                    className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline rounded dw-focus"
                  >
                    Add / remove
                  </button>
                </div>
                <select
                  id="assignment-course-select"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value as CourseCode)}
                  className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
                >
                  {courses.map((course) => (
                    <option key={course.code} value={course.code}>
                      {course.fullName}
                    </option>
                  ))}
                  {existing && !courses.some((c) => c.code === existing.courseCode) && (
                    <option value={existing.courseCode}>
                      {existing.courseCode} {existing.courseName} (archived subject)
                    </option>
                  )}
                </select>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Status
                </span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AssignmentStatus)}
                  className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
                >
                  <option value="not-started">Not Started</option>
                  <option value="in-progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Due date
                </span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Due time
                </span>
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Estimated hours
                </span>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={estimatedHours}
                  onChange={(e) => setEstimatedHours(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-mono text-mono-md tabular-nums focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
                />
              </label>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Priority level
              </legend>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRIORITY_OPTIONS.map((opt) => {
                  const selected = priority === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`flex items-center justify-center gap-2 p-2.5 rounded border cursor-pointer transition-colors duration-150 ${
                        selected
                          ? 'border-light-primary dark:border-dark-primary bg-light-surface-variant dark:bg-dark-surface-variant'
                          : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low'
                      }`}
                    >
                      <input
                        type="radio"
                        name="priority"
                        value={opt.value}
                        checked={selected}
                        onChange={() => setPriority(opt.value)}
                        className="accent-light-primary dark:accent-dark-primary"
                      />
                      <span className="font-label text-label-md">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Notes &amp; submission checklist
              </span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add rubric requirements, submission portal, or study milestones..."
                className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
              />
            </label>

            <div className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => onNavigate('assignments')}
                className="px-4 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-150 dw-focus"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-150 dw-focus"
              >
                {mode === 'edit' ? 'Save assignment' : 'Create assignment'}
              </button>
            </div>
          </form>
        </div>
      </main>

      <ManageSubjectsModal
        isOpen={subjectsModalOpen}
        onClose={() => setSubjectsModalOpen(false)}
        onCourseAdded={(course) => setCourseCode(course.code)}
      />
    </div>
  );
}
