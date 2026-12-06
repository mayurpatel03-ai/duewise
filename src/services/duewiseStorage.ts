import {
  COURSES,
  DEFAULT_USER_PREFERENCES,
  DEFAULT_USER_PROFILE,
  INITIAL_ASSIGNMENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_STUDY_BLOCKS,
} from '@/src/data/sampleData';
import type {
  Assignment,
  Course,
  NotificationItem,
  StudyBlock,
  UserPreferences,
  UserProfile,
} from '@/src/types';

/**
 * Clean repository abstraction for DueWise persistence.
 * Currently backed by localStorage; structured as async-ready methods
 * so Supabase queries/mutations can drop in without altering UI components.
 */
const STORAGE_KEYS = {
  assignments: 'duewise_assignments_v1',
  courses: 'duewise_courses_v1',
  notifications: 'duewise_notifications_v1',
  profile: 'duewise_profile_v1',
  preferences: 'duewise_preferences_v1',
  studyBlocks: 'duewise_study_blocks_v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted frames
  }
}

export const duewiseStorage = {
  getAssignments(): Assignment[] {
    return readJson<Assignment[]>(STORAGE_KEYS.assignments, INITIAL_ASSIGNMENTS);
  },

  saveAssignments(assignments: Assignment[]): void {
    writeJson(STORAGE_KEYS.assignments, assignments);
  },

  getCourses(): Course[] {
    return readJson<Course[]>(STORAGE_KEYS.courses, COURSES);
  },

  saveCourses(courses: Course[]): void {
    writeJson(STORAGE_KEYS.courses, courses);
  },

  getNotifications(): NotificationItem[] {
    return readJson<NotificationItem[]>(STORAGE_KEYS.notifications, INITIAL_NOTIFICATIONS);
  },

  saveNotifications(notifications: NotificationItem[]): void {
    writeJson(STORAGE_KEYS.notifications, notifications);
  },

  getProfile(): UserProfile {
    return readJson<UserProfile>(STORAGE_KEYS.profile, DEFAULT_USER_PROFILE);
  },

  saveProfile(profile: UserProfile): void {
    writeJson(STORAGE_KEYS.profile, profile);
  },

  getPreferences(): UserPreferences {
    return readJson<UserPreferences>(STORAGE_KEYS.preferences, DEFAULT_USER_PREFERENCES);
  },

  savePreferences(preferences: UserPreferences): void {
    writeJson(STORAGE_KEYS.preferences, preferences);
  },

  getStudyBlocks(): StudyBlock[] {
    return readJson<StudyBlock[]>(STORAGE_KEYS.studyBlocks, INITIAL_STUDY_BLOCKS);
  },

  saveStudyBlocks(blocks: StudyBlock[]): void {
    writeJson(STORAGE_KEYS.studyBlocks, blocks);
  },

  resetWorkspace(): {
    assignments: Assignment[];
    notifications: NotificationItem[];
    studyBlocks: StudyBlock[];
  } {
    const freshAssignments = INITIAL_ASSIGNMENTS.filter((a) => a.status !== 'completed');
    const freshNotifications = INITIAL_NOTIFICATIONS;
    const freshBlocks: StudyBlock[] = [];
    writeJson(STORAGE_KEYS.assignments, freshAssignments);
    writeJson(STORAGE_KEYS.notifications, freshNotifications);
    writeJson(STORAGE_KEYS.studyBlocks, freshBlocks);
    return {
      assignments: freshAssignments,
      notifications: freshNotifications,
      studyBlocks: freshBlocks,
    };
  },
};
