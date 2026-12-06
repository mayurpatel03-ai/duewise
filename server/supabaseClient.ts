import { createClient } from '@supabase/supabase-js';

export interface SupabaseAssignmentRow {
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

export interface NormalizedAssignment {
  id: string;
  title: string;
  courseCode: string;
  courseName: string;
  status: 'not-started' | 'in-progress' | 'completed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate: string;
  dueTime: string;
  estimatedHours: number;
  notes: string;
}

export interface SupabaseConfigStatus {
  connected: boolean;
  missing: string[];
  url: string | null;
  anonKey: string | null;
}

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

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const rawUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const rawAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();

  const url = isValidSupabaseUrl(rawUrl) ? rawUrl : '';
  const anonKey = isValidSupabaseKey(rawAnonKey) ? rawAnonKey : '';

  const missing: string[] = [];
  if (!url) missing.push('VITE_SUPABASE_URL');
  if (!anonKey) missing.push('VITE_SUPABASE_ANON_KEY');

  return {
    connected: Boolean(url && anonKey),
    missing,
    url: url || null,
    anonKey: anonKey || null,
  };
}

function normalizeStatus(value: string): NormalizedAssignment['status'] {
  if (value === 'completed' || value === 'in-progress' || value === 'not-started') {
    return value;
  }
  return 'not-started';
}

function normalizePriority(value: string): NormalizedAssignment['priority'] {
  if (value === 'low' || value === 'medium' || value === 'high' || value === 'urgent') {
    return value;
  }
  return 'medium';
}

function parseDueDateTimestamp(raw: string): { dueDate: string; dueTime: string } {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { dueDate: trimmed, dueTime: '23:59' };
  }
  const dateObj = new Date(trimmed);
  if (Number.isNaN(dateObj.getTime())) {
    return { dueDate: trimmed.slice(0, 10), dueTime: '23:59' };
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

export async function fetchAuthenticatedStudentAssignments(authHeader?: string): Promise<
  | {
      ok: true;
      userId: string;
      userEmail: string | null;
      assignments: NormalizedAssignment[];
    }
  | {
      ok: false;
      status: number;
      error: string;
    }
> {
  const config = getSupabaseConfigStatus();
  if (!config.connected || !config.url || !config.anonKey) {
    return {
      ok: false,
      status: 503,
      error: `Supabase is not configured. Missing: ${config.missing.join(', ')}.`,
    };
  }

  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Please sign in with your student account to access assignments.',
    };
  }

  // Request-scoped Supabase client carrying the student's JWT so RLS policies apply natively.
  const supabase = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData?.user) {
    return {
      ok: false,
      status: 401,
      error: 'Your student session has expired or is invalid. Please sign in again.',
    };
  }

  const { data, error } = await supabase
    .from('assignments')
    .select('id, user_id, title, subject, description, due_date, priority, status, estimated_hours, created_at')
    .eq('user_id', userData.user.id)
    .order('due_date', { ascending: true });

  if (error) {
    return {
      ok: false,
      status: 500,
      error: `Unable to load your Supabase assignments: ${error.message}`,
    };
  }

  const rows = (data ?? []) as SupabaseAssignmentRow[];
  const assignments: NormalizedAssignment[] = rows.map((row) => {
    const parsedDue = parseDueDateTimestamp(String(row.due_date ?? ''));
    const subjectCode = String(row.subject ?? '').trim() || 'COURSE';
    return {
      id: String(row.id),
      title: String(row.title ?? 'Untitled assignment'),
      courseCode: subjectCode,
      courseName: subjectCode,
      status: normalizeStatus(String(row.status ?? 'not-started')),
      priority: normalizePriority(String(row.priority ?? 'medium')),
      dueDate: parsedDue.dueDate,
      dueTime: parsedDue.dueTime,
      estimatedHours: Number(row.estimated_hours ?? 1.5) || 1.5,
      notes: String(row.description ?? ''),
    };
  });

  return {
    ok: true,
    userId: userData.user.id,
    userEmail: userData.user.email ?? null,
    assignments,
  };
}
