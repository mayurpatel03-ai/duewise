import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildSupabaseDueDateIso,
  configureSupabaseRuntime,
  getMissingSupabaseClientVars,
  getSupabaseClient,
  isSupabaseConfigured,
  mapRowToAssignment,
  SUPABASE_ASSIGNMENTS_SELECT,
  type SupabaseAssignmentRecord,
} from '@/src/lib/supabase';
import { fetchIntegrationStatus } from '@/src/services/aiAssistantService';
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
import { formatDueDateLabel, getTimeRemainingLabel, parseDueDateTime } from '@/src/utils/dateUtils';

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

export interface SupabaseAuthStatus {
  supabaseConfigured: boolean;
  missingEnvVars: string[];
  loading: boolean;
  authenticated: boolean;
  userId: string | null;
  userEmail: string | null;
  syncing: boolean;
  syncError: string | null;
}

interface AppStateContextValue {
  assignments: Assignment[];
  courses: Course[];
  notifications: NotificationItem[];
  profile: UserProfile;
  preferences: UserPreferences;
  studyBlocks: StudyBlock[];
  unreadNotificationCount: number;
  authStatus: SupabaseAuthStatus;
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
  refreshSupabaseAssignments: () => Promise<void>;
  dismissSyncError: () => void;
  signOutSupabase: () => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] || 'Student';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [assignments, setAssignments] = useState<Assignment[]>(() => {
    duewiseStorage.clearLegacyAssignments();
    return [];
  });
  const [courses, setCourses] = useState<Course[]>(() => duewiseStorage.getCourses());
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() =>
    duewiseStorage.getReadNotificationIds()
  );
  const [profile, setProfile] = useState<UserProfile>(() => duewiseStorage.getProfile());
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    duewiseStorage.getPreferences()
  );
  const [studyBlocks, setStudyBlocks] = useState<StudyBlock[]>(() =>
    duewiseStorage.getStudyBlocks()
  );
  const [supabaseReady, setSupabaseReady] = useState<boolean>(() => isSupabaseConfigured());
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [authUserEmail, setAuthUserEmail] = useState<string | null>(null);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const coursesRef = useRef<Course[]>(courses);
  coursesRef.current = courses;

  const assignmentsRef = useRef<Assignment[]>(assignments);
  assignmentsRef.current = assignments;

  const syncProfileFromAuthUser = (user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  }) => {
    const metadataFullName =
      typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
        ? user.user_metadata.full_name.trim()
        : '';

    setProfile((prev) => {
      const switchingUser = prev.id !== user.id;
      const nextEmail = user.email ?? prev.email;
      const nextFullName =
        metadataFullName ||
        (switchingUser && nextEmail ? deriveNameFromEmail(nextEmail) : prev.fullName);
      return {
        ...prev,
        id: user.id,
        email: nextEmail,
        fullName: nextFullName || 'Student',
      };
    });
  };

  const loadSupabaseAssignmentsForUser = async (userId: string) => {
    const client = getSupabaseClient();
    if (!client) return;
    setSyncing(true);
    setSyncError(null);
    try {
      const { data, error } = await client
        .from('assignments')
        .select(SUPABASE_ASSIGNMENTS_SELECT)
        .eq('user_id', userId)
        .order('due_date', { ascending: true });

      if (error) {
        setSyncError(`Failed to load assignments: ${error.message}`);
        return;
      }

      const mapped = ((data ?? []) as SupabaseAssignmentRecord[]).map((row) =>
        mapRowToAssignment(row, coursesRef.current)
      );
      setAssignments(mapped);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to fetch assignments from Supabase.');
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    let active = true;
    let unsubscribeAuth: (() => void) | null = null;

    const attachSupabaseListeners = () => {
      const client = getSupabaseClient();
      if (!client) {
        if (active) setAuthLoading(false);
        return;
      }
      setSupabaseReady(true);

      client.auth
        .getSession()
        .then(({ data }) => {
          if (!active) return;
          const user = data.session?.user ?? null;
          setAuthUserId(user?.id ?? null);
          setAuthUserEmail(user?.email ?? null);
          if (user?.id) {
            syncProfileFromAuthUser(user);
            void loadSupabaseAssignmentsForUser(user.id);
          } else {
            setAssignments([]);
          }
          setAuthLoading(false);
        })
        .catch(() => {
          if (active) setAuthLoading(false);
        });

      const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
        if (!active) return;
        const user = session?.user ?? null;
        setAuthUserId(user?.id ?? null);
        setAuthUserEmail(user?.email ?? null);
        setAuthLoading(false);
        if (user?.id) {
          syncProfileFromAuthUser(user);
          void loadSupabaseAssignmentsForUser(user.id);
        } else {
          setAssignments([]);
          setSyncError(null);
        }
      });

      unsubscribeAuth = () => listener.subscription.unsubscribe();
    };

    if (isSupabaseConfigured()) {
      attachSupabaseListeners();
    } else {
      fetchIntegrationStatus()
        .then((status) => {
          if (!active) return;
          if (
            status.supabaseConnected &&
            status.supabasePublicConfig?.url &&
            status.supabasePublicConfig?.anonKey
          ) {
            const ok = configureSupabaseRuntime(
              status.supabasePublicConfig.url,
              status.supabasePublicConfig.anonKey
            );
            if (ok) {
              attachSupabaseListeners();
              return;
            }
          }
          setAuthLoading(false);
        })
        .catch(() => {
          if (active) setAuthLoading(false);
        });
    }

    return () => {
      active = false;
      unsubscribeAuth?.();
    };
  }, []);

  useEffect(() => {
    duewiseStorage.saveCourses(courses);
  }, [courses]);

  useEffect(() => {
    duewiseStorage.saveReadNotificationIds(readNotificationIds);
  }, [readNotificationIds]);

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
    const courseName = getCourseName(input.courseCode);
    const tempId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `asg-${Date.now()}`;

    const newItem: Assignment = {
      id: tempId,
      title: input.title.trim(),
      courseCode: input.courseCode,
      courseName,
      status: input.status,
      priority: input.priority,
      dueDate: input.dueDate,
      dueTime: input.dueTime || '23:59',
      estimatedHours: Number(input.estimatedHours) || 1.5,
      notes: input.notes.trim(),
      submittedAt: input.status === 'completed' ? input.dueDate : undefined,
      createdAt: new Date().toISOString(),
    };

    const client = getSupabaseClient();
    if (!client || !authUserId) {
      setSyncError('Please sign in to create assignments in your Supabase account.');
      return newItem;
    }

    setSyncError(null);
    setAssignments((prev) => [newItem, ...prev]);

    const dueDateIso = buildSupabaseDueDateIso(newItem.dueDate, newItem.dueTime);

    client
      .from('assignments')
      .insert({
        id: tempId,
        user_id: authUserId,
        title: newItem.title,
        subject: newItem.courseCode,
        description: newItem.notes,
        due_date: dueDateIso,
        priority: newItem.priority,
        status: newItem.status,
        estimated_hours: newItem.estimatedHours,
      })
      .select(SUPABASE_ASSIGNMENTS_SELECT)
      .single()
      .then(({ data, error }) => {
        if (error) {
          setSyncError(`Unable to create assignment: ${error.message}`);
          setAssignments((prev) => prev.filter((item) => item.id !== tempId));
          return;
        }
        if (data) {
          const confirmed = mapRowToAssignment(
            data as SupabaseAssignmentRecord,
            coursesRef.current
          );
          setAssignments((prev) => prev.map((item) => (item.id === tempId ? confirmed : item)));
        }
      });

    return newItem;
  };

  const updateAssignment = (id: string, input: AssignmentInput) => {
    const client = getSupabaseClient();
    if (!client || !authUserId) {
      setSyncError('Please sign in to edit assignments.');
      return;
    }

    const previousSnapshot = assignmentsRef.current;
    const courseName = getCourseName(input.courseCode);
    const normalizedTitle = input.title.trim();
    const normalizedTime = input.dueTime || '23:59';
    const normalizedHours = Number(input.estimatedHours) || 1.5;
    const normalizedNotes = input.notes.trim();

    setSyncError(null);
    setAssignments((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          title: normalizedTitle,
          courseCode: input.courseCode,
          courseName,
          status: input.status,
          priority: input.priority,
          dueDate: input.dueDate,
          dueTime: normalizedTime,
          estimatedHours: normalizedHours,
          notes: normalizedNotes,
          submittedAt: input.status === 'completed' ? input.dueDate : undefined,
        };
      })
    );

    const dueDateIso = buildSupabaseDueDateIso(input.dueDate, normalizedTime);

    client
      .from('assignments')
      .update({
        title: normalizedTitle,
        subject: input.courseCode,
        description: normalizedNotes,
        due_date: dueDateIso,
        priority: input.priority,
        status: input.status,
        estimated_hours: normalizedHours,
      })
      .eq('id', id)
      .eq('user_id', authUserId)
      .select(SUPABASE_ASSIGNMENTS_SELECT)
      .single()
      .then(({ data, error }) => {
        if (error) {
          setSyncError(`Unable to update assignment: ${error.message}`);
          setAssignments(previousSnapshot);
          return;
        }
        if (data) {
          const confirmed = mapRowToAssignment(
            data as SupabaseAssignmentRecord,
            coursesRef.current
          );
          setAssignments((prev) => prev.map((item) => (item.id === id ? confirmed : item)));
        }
      });
  };

  const deleteAssignment = (id: string) => {
    const client = getSupabaseClient();
    if (!client || !authUserId) {
      setSyncError('Please sign in to delete assignments.');
      return;
    }

    const previousSnapshot = assignmentsRef.current;
    setSyncError(null);
    setAssignments((prev) => prev.filter((item) => item.id !== id));

    client
      .from('assignments')
      .delete()
      .eq('id', id)
      .eq('user_id', authUserId)
      .then(({ error }) => {
        if (error) {
          setSyncError(`Unable to delete assignment: ${error.message}`);
          setAssignments(previousSnapshot);
        }
      });
  };

  const toggleAssignmentComplete = (id: string) => {
    const client = getSupabaseClient();
    if (!client || !authUserId) {
      setSyncError('Please sign in to update assignment status.');
      return;
    }

    const target = assignmentsRef.current.find((item) => item.id === id);
    if (!target) return;

    const previousSnapshot = assignmentsRef.current;
    const nextCompleted = target.status !== 'completed';
    const nextStatus: AssignmentStatus = nextCompleted ? 'completed' : 'in-progress';

    setSyncError(null);
    setAssignments((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: nextStatus,
              submittedAt: nextCompleted ? item.dueDate : undefined,
            }
          : item
      )
    );

    client
      .from('assignments')
      .update({ status: nextStatus })
      .eq('id', id)
      .eq('user_id', authUserId)
      .then(({ error }) => {
        if (error) {
          setSyncError(`Unable to update assignment status: ${error.message}`);
          setAssignments(previousSnapshot);
        }
      });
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

  const notifications: NotificationItem[] = useMemo(() => {
    const readSet = new Set(readNotificationIds);
    const items: NotificationItem[] = [];
    const now = new Date();

    const sortedActive = [...assignments]
      .filter((a) => a.status !== 'completed')
      .sort(
        (a, b) =>
          parseDueDateTime(a.dueDate, a.dueTime).getTime() -
          parseDueDateTime(b.dueDate, b.dueTime).getTime()
      );

    for (const item of sortedActive) {
      const rem = getTimeRemainingLabel(item.dueDate, item.dueTime, now);
      if (rem.hoursLeft <= 72 || item.priority === 'urgent') {
        const id = `due-${item.id}`;
        items.push({
          id,
          title:
            rem.urgency === 'overdue'
              ? `${item.courseCode} ${item.title} is past due`
              : `${item.courseCode} ${item.title} (${rem.label})`,
          message: `${formatDueDateLabel(item.dueDate, item.dueTime)}. Estimated ${item.estimatedHours.toFixed(1)}h remaining.`,
          timestamp: rem.label,
          type: 'deadline',
          read: readSet.has(id),
          actionLabel: 'Open',
          targetRoute: 'edit-assignment',
          targetAssignmentId: item.id,
        });
      }
    }

    return items;
  }, [assignments, readNotificationIds]);

  const markNotificationRead = (id: string) => {
    setReadNotificationIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const markAllNotificationsRead = () => {
    setReadNotificationIds((prev) => {
      const set = new Set(prev);
      for (const n of notifications) set.add(n.id);
      return Array.from(set);
    });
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
    const previousSnapshot = assignmentsRef.current;
    setAssignments((prev) => prev.filter((a) => a.status !== 'completed'));
    const { studyBlocks: freshBlocks } = duewiseStorage.resetWorkspace();
    setStudyBlocks(freshBlocks);

    const client = getSupabaseClient();
    if (client && authUserId) {
      client
        .from('assignments')
        .delete()
        .eq('user_id', authUserId)
        .eq('status', 'completed')
        .then(({ error }) => {
          if (error) {
            setSyncError(`Unable to clear completed assignments: ${error.message}`);
            setAssignments(previousSnapshot);
          }
        });
    }
  };

  // Compute live semester stats strictly from real student assignments
  const doneCount = assignments.filter((a) => a.status === 'completed').length;
  const totalCount = assignments.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const activeAssignments = assignments.filter((a) => a.status !== 'completed');
  const activeHoursRemaining = activeAssignments.reduce((acc, a) => acc + a.estimatedHours, 0);

  const nowMs = Date.now();
  const window48hEnd = nowMs + 48 * 3600 * 1000;
  const dueIn48HoursCount = activeAssignments.filter((a) => {
    const dueMs = parseDueDateTime(a.dueDate, a.dueTime).getTime();
    return dueMs <= window48hEnd;
  }).length;

  const unreadNotificationCount = notifications.filter((n) => !n.read).length;

  const refreshSupabaseAssignments = async () => {
    if (authUserId) {
      await loadSupabaseAssignmentsForUser(authUserId);
    }
  };

  const dismissSyncError = () => {
    setSyncError(null);
  };

  const signOutSupabase = async () => {
    const client = getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    setAuthUserId(null);
    setAuthUserEmail(null);
    setAssignments([]);
    setSyncError(null);
  };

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
        authStatus: {
          supabaseConfigured: supabaseReady,
          missingEnvVars: getMissingSupabaseClientVars(),
          loading: authLoading,
          authenticated: Boolean(authUserId),
          userId: authUserId,
          userEmail: authUserEmail,
          syncing,
          syncError,
        },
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
        refreshSupabaseAssignments,
        dismissSyncError,
        signOutSupabase,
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
