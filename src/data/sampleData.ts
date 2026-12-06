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
    totalHoursLogged: 48.5,
  },
  {
    code: 'ECON-204',
    name: 'Macroeconomics',
    fullName: 'ECON-204 Macroeconomics Policy',
    colorTone: 'secondary',
    totalHoursLogged: 28.0,
  },
  {
    code: 'CHEM-212',
    name: 'Organic Chemistry',
    fullName: 'CHEM-212 Organic Chemistry II',
    colorTone: 'primary',
    totalHoursLogged: 39.0,
  },
  {
    code: 'ENG-118',
    name: 'Technical Writing',
    fullName: 'ENG-118 Technical Writing',
    colorTone: 'error',
    totalHoursLogged: 16.5,
  },
  {
    code: 'STAT-220',
    name: 'Applied Probability',
    fullName: 'STAT-220 Applied Probability',
    colorTone: 'primary',
    totalHoursLogged: 21.5,
  },
];

export const DEFAULT_USER_PROFILE: UserProfile = {
  id: 'student-maya-lin',
  fullName: 'Maya Lin',
  email: 'maya.lin@stanford.edu',
  major: 'B.S. Computer Science & Economics',
  classYear: 'Class of 2028',
  shortTagline: 'CS & Econ • Junior',
  term: 'Fall Quarter 2026',
  avatarUrl: AVATAR_MAYA_LIN,
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  weeklyTargetHours: 20,
  defaultReminder: '24h',
  dailyMorningDigest: true,
};

export const INITIAL_ASSIGNMENTS: Assignment[] = [
  {
    id: 'asg-1',
    title: 'Peer Review: Ethics in Autonomous Systems',
    courseCode: 'ENG-118',
    courseName: 'Technical Writing',
    status: 'in-progress',
    priority: 'high',
    dueDate: '2026-12-06',
    dueTime: '23:59',
    estimatedHours: 1.5,
    notes: 'Review two peer drafts using the IEEE rubric and upload inline margin feedback before midnight.',
    createdAt: '2026-12-01T09:00:00Z',
  },
  {
    id: 'asg-2',
    title: 'Monetary Policy Case Brief',
    courseCode: 'ECON-204',
    courseName: 'Macroeconomics Policy',
    status: 'in-progress',
    priority: 'urgent',
    dueDate: '2026-12-07',
    dueTime: '17:00',
    estimatedHours: 3.0,
    notes: 'Finalize Taylor rule sensitivity table and write 2-page policy recommendation memo.',
    createdAt: '2026-12-01T10:30:00Z',
  },
  {
    id: 'asg-3',
    title: 'Dynamic Programming Problem Set 4',
    courseCode: 'CS-301',
    courseName: 'Algorithms & Complexity',
    status: 'in-progress',
    priority: 'high',
    dueDate: '2026-12-08',
    dueTime: '23:59',
    estimatedHours: 4.5,
    notes: 'Complete memoization proof for Q3 and verify runtime complexity bounds before uploading PDF to Gradescope.',
    createdAt: '2026-12-02T11:00:00Z',
  },
  {
    id: 'asg-4',
    title: 'Synthesis Lab Report: Esterification',
    courseCode: 'CHEM-212',
    courseName: 'Organic Chemistry II',
    status: 'not-started',
    priority: 'medium',
    dueDate: '2026-12-10',
    dueTime: '23:59',
    estimatedHours: 3.5,
    notes: 'Include IR spectroscopy peak assignments, percent yield calculation, and discussion of side reactions.',
    createdAt: '2026-12-02T14:00:00Z',
  },
  {
    id: 'asg-5',
    title: 'Markov Chains & Bayesian HW',
    courseCode: 'STAT-220',
    courseName: 'Applied Probability',
    status: 'not-started',
    priority: 'low',
    dueDate: '2026-12-12',
    dueTime: '23:59',
    estimatedHours: 2.5,
    notes: 'Solve stationary distribution matrix problems 1–5 and attach R simulation plot.',
    createdAt: '2026-12-03T08:15:00Z',
  },
  {
    id: 'asg-6',
    title: 'Graph Traversal Midterm Reflection',
    courseCode: 'CS-301',
    courseName: 'Algorithms',
    status: 'completed',
    priority: 'medium',
    dueDate: '2026-12-04',
    dueTime: '23:59',
    estimatedHours: 2.0,
    notes: 'Submitted annotated Dijkstra & BFS proof corrections.',
    submittedAt: '2026-12-04',
    createdAt: '2026-11-28T16:00:00Z',
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'ENG-118 Peer Review is due tonight',
    message: 'Due Dec 6 at 11:59 PM. Estimated 1.5h remaining to complete.',
    timestamp: '2 hours ago',
    type: 'deadline',
    read: false,
    actionLabel: 'Open',
    targetRoute: 'edit-assignment',
    targetAssignmentId: 'asg-1',
  },
  {
    id: 'notif-2',
    title: 'AI Study Plan ready for Week 11',
    message: 'DueWise AI split CS-301 DP Problem Set 4 into two 2.25h study blocks.',
    timestamp: '5 hours ago',
    type: 'ai',
    read: false,
    actionLabel: 'View plan',
    targetRoute: 'assistant',
  },
  {
    id: 'notif-3',
    title: '14-day on-time streak unlocked',
    message: 'You submitted Graph Traversal Midterm Reflection 18 hours early.',
    timestamp: 'Dec 4',
    type: 'milestone',
    read: true,
  },
];

export const WEEKLY_WORKLOAD_DAYS = [
  { day: 'Mon', hours: 2.5, course: 'ECON-204', isPeak: false, isMuted: false },
  { day: 'Tue', hours: 3.5, course: 'CS-301', isPeak: true, isMuted: false },
  { day: 'Wed', hours: 2.0, course: 'CHEM-212', isPeak: false, isMuted: false },
  { day: 'Thu', hours: 3.0, course: 'CHEM-212', isPeak: false, isMuted: false },
  { day: 'Fri', hours: 1.5, course: 'STAT-220', isPeak: false, isMuted: true },
  { day: 'Sat', hours: 1.0, course: 'STAT-220', isPeak: false, isMuted: true },
  { day: 'Sun', hours: 1.5, course: 'ENG-118', isPeak: false, isMuted: false },
];

export const CALENDAR_TERM_MILESTONES: Array<{ date: string; label: string }> = [
  { date: '2026-12-14', label: 'Finals Week Begins' },
];

export const INITIAL_STUDY_BLOCKS: StudyBlock[] = [];

// Historical completed assignments prior to Week 11 so semester progress reflects 18 of 23 done initially
export const HISTORICAL_COMPLETED_COUNT = 17;
