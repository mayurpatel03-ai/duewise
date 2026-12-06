import type {
  Assignment,
  Course,
  NotificationItem,
  StudyBlock,
  UserPreferences,
  UserProfile,
} from '@/src/types';

export const AVATAR_MAYA_LIN = '/src/assets/images/avatar_maya_lin_1796553069620.jpg';
export const HERO_STUDY_DESK = '/src/assets/images/hero_study_desk_1796553069154.jpg';

export interface AvatarPreset {
  id: string;
  label: string;
  url: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'maya-default',
    label: 'Sage Knit',
    url: AVATAR_MAYA_LIN,
  },
  {
    id: 'student-olive',
    label: 'Olive Hoodie',
    url: '/src/assets/images/avatar_student_olive_1796554374653.jpg',
  },
  {
    id: 'student-glasses',
    label: 'Studio Glasses',
    url: '/src/assets/images/avatar_student_glasses_1796554375124.jpg',
  },
  {
    id: 'student-cream',
    label: 'Warm Cream',
    url: '/src/assets/images/avatar_student_cream_1796554375449.jpg',
  },
  {
    id: 'student-navy',
    label: 'Navy Jacket',
    url: '/src/assets/images/avatar_student_navy_1796554375724.jpg',
  },
];

export const COURSES: Course[] = [
  {
    code: 'CS-301',
    name: 'Algorithms',
    fullName: 'CS-301 Algorithms & Complexity',
    colorTone: 'secondary',
    totalHoursLogged: 0,
  },
  {
    code: 'ECON-204',
    name: 'Macroeconomics',
    fullName: 'ECON-204 Macroeconomics Policy',
    colorTone: 'secondary',
    totalHoursLogged: 0,
  },
  {
    code: 'CHEM-212',
    name: 'Organic Chemistry',
    fullName: 'CHEM-212 Organic Chemistry II',
    colorTone: 'primary',
    totalHoursLogged: 0,
  },
  {
    code: 'ENG-118',
    name: 'Technical Writing',
    fullName: 'ENG-118 Technical Writing',
    colorTone: 'error',
    totalHoursLogged: 0,
  },
  {
    code: 'STAT-220',
    name: 'Applied Probability',
    fullName: 'STAT-220 Applied Probability',
    colorTone: 'primary',
    totalHoursLogged: 0,
  },
];

export const DEFAULT_USER_PROFILE: UserProfile = {
  id: 'student-profile',
  fullName: 'Student',
  email: '',
  major: 'Undergraduate Studies',
  classYear: 'Class of 2028',
  shortTagline: 'DueWise Planner',
  term: 'Fall Quarter 2026',
  avatarUrl: AVATAR_MAYA_LIN,
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  weeklyTargetHours: 20,
  defaultReminder: '24h',
  dailyMorningDigest: true,
};

export const INITIAL_ASSIGNMENTS: Assignment[] = [];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

export const CALENDAR_TERM_MILESTONES: Array<{ date: string; label: string }> = [
  { date: '2026-12-14', label: 'Finals Week Begins' },
];

export const INITIAL_STUDY_BLOCKS: StudyBlock[] = [];

export const HISTORICAL_COMPLETED_COUNT = 0;
