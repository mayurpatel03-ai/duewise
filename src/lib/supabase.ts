import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type { Assignment, AssignmentPriority, AssignmentStatus, Course } from '@/src/types';

function isValidSupabaseUrl(value: string): boolean {
  if (!value || value.includes('your_project_url')) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidSupabaseKey(value: string): boolean {
  return (
    value.length >= 20 &&
    !value.includes('your_publishable_key') &&
    !value.includes('your_anon_key')
  );
}

const buildUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const buildKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

let activeUrl = isValidSupabaseUrl(buildUrl) ? buildUrl : '';
let activeKey = isValidSupabaseKey(buildKey) ? buildKey : '';

let clientInstance: SupabaseClient | null =
  activeUrl && activeKey
    ? createClient(activeUrl, activeKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;

export function configureSupabaseRuntime(url: string, anonKey: string): boolean {
  const cleanUrl = url.trim();
  const cleanKey = anonKey.trim();
  if (!isValidSupabaseUrl(cleanUrl) || !isValidSupabaseKey(cleanKey)) {
    return false;
  }
  if (clientInstance && activeUrl === cleanUrl && activeKey === cleanKey) {
    return true;
  }
  activeUrl = cleanUrl;
  activeKey = cleanKey;
  clientInstance = createClient(activeUrl, activeKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  return true;
}

export function getSupabaseClient(): SupabaseClient | null {
  return clientInstance;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(clientInstance);
}

export function getMissingSupabaseClientVars(): string[] {
  const missing: string[] = [];
  if (!activeUrl) missing.push('VITE_SUPABASE_URL');
  if (!activeKey) missing.push('VITE_SUPABASE_ANON_KEY');
  return missing;
}

export const SUPABASE_ASSIGNMENTS_SELECT =
  'id, user_id, title, subject, description, due_date, priority, status, estimated_hours, created_at';

export interface SupabaseAssignmentRecord {
  id: string;
  user_id: string;
  title: string;
  subject: string | null;
  description: string | null;
  due_date: string;
  priority: string;
  status: string;
  estimated_hours: number | null;
  created_at?: string | null;
}

function toAssignmentStatus(val: string): AssignmentStatus {
  if (val === 'completed' || val === 'in-progress' || val === 'not-started') {
    return val;
  }
  return 'not-started';
}

function toAssignmentPriority(val: string): AssignmentPriority {
  if (val === 'low' || val === 'medium' || val === 'high' || val === 'urgent') {
    return val;
  }
  return 'medium';
}

export function buildSupabaseDueDateIso(dueDate: string, dueTime: string): string {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dueDate)
    ? dueDate
    : new Date().toISOString().slice(0, 10);
  const cleanTime = /^\d{2}:\d{2}/.test(dueTime) ? dueTime.slice(0, 5) : '23:59';
  const parsed = new Date(`${cleanDate}T${cleanTime}:00`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(`${cleanDate}T23:59:00`).toISOString();
  }
  return parsed.toISOString();
}

export function parseSupabaseDueDate(raw: string): { dueDate: string; dueTime: string } {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { dueDate: trimmed, dueTime: '23:59' };
  }
  const dateObj = new Date(trimmed);
  if (Number.isNaN(dateObj.getTime())) {
    return {
      dueDate: trimmed.slice(0, 10) || new Date().toISOString().slice(0, 10),
      dueTime: '23:59',
    };
  }
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  const hours = String(dateObj.getHours()).padStart(2, '0');
  const minutes = String(dateObj.getMinutes()).padStart(2, '0');
  return {
    dueDate: `${year}-${month}-${day}`,
    dueTime: `${hours}:${minutes}`,
  };
}

export function mapRowToAssignment(
  row: SupabaseAssignmentRecord,
  courses: Course[] = []
): Assignment {
  const subjectCode = (row.subject ?? '').trim() || 'COURSE';
  const matchedCourse = courses.find(
    (c) => c.code.toLowerCase() === subjectCode.toLowerCase()
  );
  const parsedDue = parseSupabaseDueDate(row.due_date);
  const status = toAssignmentStatus(row.status);

  return {
    id: String(row.id),
    title: row.title,
    courseCode: subjectCode,
    courseName: matchedCourse?.name ?? subjectCode,
    status,
    priority: toAssignmentPriority(row.priority),
    dueDate: parsedDue.dueDate,
    dueTime: parsedDue.dueTime,
    estimatedHours: Number(row.estimated_hours ?? 1.5) || 1.5,
    notes: row.description ?? '',
    submittedAt: status === 'completed' ? parsedDue.dueDate : undefined,
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

export async function getActiveSupabaseSession(): Promise<Session | null> {
  if (!clientInstance) return null;
  const { data } = await clientInstance.auth.getSession();
  return data.session ?? null;
}
