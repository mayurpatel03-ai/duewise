import {
  COURSES,
  DEFAULT_USER_PREFERENCES,
  DEFAULT_USER_PROFILE,
  INITIAL_STUDY_BLOCKS,
} from '@/src/data/sampleData';
import type {
  Assignment,
  Course,
  StudyBlock,
  UserPreferences,
  UserProfile,
} from '@/src/types';

const STORAGE_KEYS = {
  assignments: 'duewise_assignments_v1',
  courses: 'duewise_courses_v1',
  readNotifications: 'duewise_read_notifications_v1',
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
    return [];
  },

  clearLegacyAssignments(): void {
    try {
      localStorage.removeItem(STORAGE_KEYS.assignments);
    } catch {
      // Ignore storage access errors
    }
  },

  getCourses(): Course[] {
    return readJson<Course[]>(STORAGE_KEYS.courses, COURSES);
  },

  saveCourses(courses: Course[]): void {
    writeJson(STORAGE_KEYS.courses, courses);
  },

  getReadNotificationIds(): string[] {
    return readJson<string[]>(STORAGE_KEYS.readNotifications, []);
  },

  saveReadNotificationIds(ids: string[]): void {
    writeJson(STORAGE_KEYS.readNotifications, ids);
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

  resetWorkspace(): { studyBlocks: StudyBlock[] } {
    const freshBlocks: StudyBlock[] = [];
    writeJson(STORAGE_KEYS.studyBlocks, freshBlocks);
    return { studyBlocks: freshBlocks };
  },
};
