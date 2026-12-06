export type AssignmentPriority = 'low' | 'medium' | 'high' | 'urgent';

export type AssignmentStatus = 'not-started' | 'in-progress' | 'completed';

export type CourseCode = string;

export interface Course {
  code: CourseCode;
  name: string;
  fullName: string;
  colorTone: 'primary' | 'secondary' | 'error';
  totalHoursLogged: number;
}

export interface Assignment {
  id: string;
  title: string;
  courseCode: CourseCode;
  courseName: string;
  status: AssignmentStatus;
  priority: AssignmentPriority;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm
  estimatedHours: number;
  notes: string;
  submittedAt?: string;
  createdAt: string;
}

export interface StudyBlock {
  id: string;
  title: string;
  courseCode: CourseCode;
  date: string; // YYYY-MM-DD
  timeRange: string;
  hours: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'deadline' | 'ai' | 'milestone';
  read: boolean;
  actionLabel?: string;
  targetRoute?: AppRoute;
  targetAssignmentId?: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  major: string;
  classYear: string;
  shortTagline: string;
  term: string;
  avatarUrl: string;
}

export interface UserPreferences {
  weeklyTargetHours: number;
  defaultReminder: '12h' | '24h' | '48h';
  dailyMorningDigest: boolean;
}

export type AppRoute =
  | 'landing'
  | 'signin'
  | 'dashboard'
  | 'assignments'
  | 'new-assignment'
  | 'edit-assignment'
  | 'calendar'
  | 'analytics'
  | 'assistant'
  | 'notifications'
  | 'settings';
