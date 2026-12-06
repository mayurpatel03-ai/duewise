import React, { createContext, useContext, useEffect, useState } from 'react';
import { HISTORICAL_COMPLETED_COUNT } from '@/src/data/sampleData';
import { duewiseStorage } from '@/src/services/duewiseStorage';
import type {
  Assignment,
  AssignmentPriority,
  AssignmentStatus,
  Course,
  CourseCode,
  NotificationItem,
  StudyBlock,
  UserPreferences,
  UserProfile,
} from '@/src/types';
import { REFERENCE_TODAY_ISO } from '@/src/utils/dateUtils';

export interface AssignmentInput {
  title: string;
  courseCode: CourseCode;
  status: AssignmentStatus;
  priority: AssignmentPriority;
  dueDate: string;
  dueTime: string;
  estimatedHours: number;
  notes: string;
}

export interface CourseInput {
  code: string;
  name: string;
  colorTone?: Course['colorTone'];
}

interface AppStateContextValue {
  assignments: Assignment[];
  courses: Course[];
  notifications: NotificationItem[];
  profile: UserProfile;
  preferences: UserPreferences;
  studyBlocks: StudyBlock[];
  unreadNotificationCount: number;
  semesterStats: {
    doneCount: number;
    totalCount: number;
    progressPct: number;
    dueIn48HoursCount: number;
    activeHoursRemaining: number;
  };
  addAssignment: (input: AssignmentInput) => Assignment;
  updateAssignment: (id: string, input: AssignmentInput) => void;
  deleteAssignment: (id: string) => void;
  toggleAssignmentComplete: (id: string) => void;
  addCourse: (input: CourseInput) => { ok: boolean; error?: string; course?: Course };
  removeCourse: (code: CourseCode) => { ok: boolean; error?: string };
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  updateProfile: (updates: Partial<UserProfile>) => void;
  updatePreferences: (updates: Partial<UserPreferences>) => void;
  addStudyBlocks: (blocks: Omit<StudyBlock, 'id'>[]) => void;
  resetWorkspace: () => void;
}

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [assignments, setAssignments] = useState<Assignment[]>(() => duewiseStorage.getAssignments());
  const [courses, setCourses] = useState<Course[]>(() => duewiseStorage.getCourses());
  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    duewiseStorage.getNotifications()
  );
  const [profile, setProfile] = useState<UserProfile>(() => duewiseStorage.getProfile());
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    duewiseStorage.getPreferences()
  );
  const [studyBlocks, setStudyBlocks] = useState<StudyBlock[]>(() =>
    duewiseStorage.getStudyBlocks()
  );

  useEffect(() => {
    duewiseStorage.saveAssignments(assignments);
  }, [assignments]);

  useEffect(() => {
    duewiseStorage.saveCourses(courses);
  }, [courses]);

  useEffect(() => {
    duewiseStorage.saveNotifications(notifications);
  }, [notifications]);

  useEffect(() => {
    duewiseStorage.saveProfile(profile);
  }, [profile]);

  useEffect(() => {
    duewiseStorage.savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    duewiseStorage.saveStudyBlocks(studyBlocks);
  }, [studyBlocks]);

  const getCourseName = (code: CourseCode): string => {
    return courses.find((c) => c.code === code)?.name ?? code;
  };

  const addAssignment = (input: AssignmentInput): Assignment => {
    const newItem: Assignment = {
      id: `asg-${Date.now()}`,
      title: input.title.trim(),
      courseCode: input.courseCode,
      courseName: getCourseName(input.courseCode),
      status: input.status,
      priority: input.priority,
      dueDate: input.dueDate,
      dueTime: input.dueTime || '23:59',
      estimatedHours: Number(input.estimatedHours) || 1.5,
      notes: input.notes.trim(),
      submittedAt: input.status === 'completed' ? REFERENCE_TODAY_ISO : undefined,
      createdAt: new Date().toISOString(),
    };
    setAssignments((prev) => [newItem, ...prev]);
    return newItem;
  };

  const updateAssignment = (id: string, input: AssignmentInput) => {
    setAssignments((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          title: input.title.trim(),
          courseCode: input.courseCode,
          courseName: getCourseName(input.courseCode),
          status: input.status,
          priority: input.priority,
          dueDate: input.dueDate,
          dueTime: input.dueTime || '23:59',
          estimatedHours: Number(input.estimatedHours) || 1.5,
          notes: input.notes.trim(),
          submittedAt:
            input.status === 'completed' ? item.submittedAt ?? REFERENCE_TODAY_ISO : undefined,
        };
      })
    );
  };

  const deleteAssignment = (id: string) => {
    setAssignments((prev) => prev.filter((item) => item.id !== id));
  };

  const toggleAssignmentComplete = (id: string) => {
    setAssignments((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextCompleted = item.status !== 'completed';
        return {
          ...item,
          status: nextCompleted ? 'completed' : 'in-progress',
          submittedAt: nextCompleted ? REFERENCE_TODAY_ISO : undefined,
        };
      })
    );
  };

  const addCourse = (input: CourseInput): { ok: boolean; error?: string; course?: Course } => {
    const normalizedCode = input.code.trim().toUpperCase().replace(/\s+/g, '-');
    const trimmedName = input.name.trim();

    if (!normalizedCode) {
      return { ok: false, error: 'Subject code is required (e.g., MATH-240).' };
    }
    if (!trimmedName) {
      return { ok: false, error: 'Subject name is required.' };
    }
    if (courses.some((c) => c.code.toLowerCase() === normalizedCode.toLowerCase())) {
      return { ok: false, error: `${normalizedCode} is already in your subjects.` };
    }

    const newCourse: Course = {
      code: normalizedCode,
      name: trimmedName,
      fullName: `${normalizedCode} ${trimmedName}`,
      colorTone: input.colorTone ?? 'primary',
      totalHoursLogged: 0,
    };
    setCourses((prev) => [...prev, newCourse]);
    return { ok: true, course: newCourse };
  };

  const removeCourse = (code: CourseCode): { ok: boolean; error?: string } => {
    if (courses.length <= 1) {
      return { ok: false, error: 'Keep at least one subject in your planner.' };
    }
    setCourses((prev) => prev.filter((c) => c.code !== code));
    return { ok: true };
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    setProfile((prev) => ({ ...prev, ...updates }));
  };

  const updatePreferences = (updates: Partial<UserPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...updates }));
  };

  const addStudyBlocks = (blocks: Omit<StudyBlock, 'id'>[]) => {
    setStudyBlocks((prev) => {
      const existingTitles = new Set(prev.map((b) => `${b.date}-${b.title}`));
      const fresh = blocks
        .filter((b) => !existingTitles.has(`${b.date}-${b.title}`))
        .map((b, idx) => ({
          ...b,
          id: `blk-${Date.now()}-${idx}`,
        }));
      return [...prev, ...fresh];
    });
  };

  const resetWorkspace = () => {
    setAssignments((prev) => prev.filter((a) => a.status !== 'completed'));
    setStudyBlocks([]);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  // Compute live semester stats matching initial 18 of 23 done (78%)
  const completedInList = assignments.filter((a) => a.status === 'completed').length;
  const doneCount = HISTORICAL_COMPLETED_COUNT + completedInList;
  const totalCount = HISTORICAL_COMPLETED_COUNT + assignments.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const activeAssignments = assignments.filter((a) => a.status !== 'completed');
  const activeHoursRemaining = activeAssignments.reduce((acc, a) => acc + a.estimatedHours, 0);

  // Due within Dec 6 - Dec 8 (48h window from reference Dec 6)
  const dueIn48HoursCount = activeAssignments.filter((a) => {
    const due = new Date(`${a.dueDate}T${a.dueTime || '23:59'}:00`).getTime();
    const refStart = new Date('2026-12-06T00:00:00').getTime();
    const refEnd = new Date('2026-12-08T23:59:59').getTime();
    return due >= refStart && due <= refEnd;
  }).length;

  const unreadNotificationCount = notifications.filter((n) => !n.read).length;

  return (
    <AppStateContext.Provider
      value={{
        assignments,
        courses,
        notifications,
        profile,
        preferences,
        studyBlocks,
        unreadNotificationCount,
        semesterStats: {
          doneCount,
          totalCount,
          progressPct,
          dueIn48HoursCount,
          activeHoursRemaining,
        },
        addAssignment,
        updateAssignment,
        deleteAssignment,
        toggleAssignmentComplete,
        addCourse,
        removeCourse,
        markNotificationRead,
        markAllNotificationsRead,
        updateProfile,
        updatePreferences,
        addStudyBlocks,
        resetWorkspace,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within an AppStateProvider');
  }
  return ctx;
}
