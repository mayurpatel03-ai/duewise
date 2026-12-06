import { getActiveSupabaseSession } from '@/src/lib/supabase';
import type { Assignment, Course } from '@/src/types';

export interface IntegrationStatus {
  geminiConfigured: boolean;
  supabaseConnected: boolean;
  missingSupabaseEnvVars: string[];
  supabasePublicConfig?: {
    url: string;
    anonKey: string;
  } | null;
}

export interface StudyBlockSuggestion {
  title: string;
  courseCode: string;
  date: string;
  timeRange: string;
  hours: number;
}

export interface AIChatResponse {
  reply: string;
  priorityRecommendation?: string;
  studyBlocks: StudyBlockSuggestion[];
  dataSource: 'supabase' | 'local-preview';
  supabaseConnected: boolean;
}

export interface AIChatRequestPayload {
  message: string;
  history: Array<{ sender: 'user' | 'assistant'; text: string }>;
  assignments: Assignment[];
  courses: Course[];
  weeklyTargetHours: number;
  studentName: string;
  currentDate: string;
  currentTime: string;
}

export async function fetchIntegrationStatus(): Promise<IntegrationStatus> {
  const res = await fetch('/api/integrations/status');
  if (!res.ok) {
    throw new Error('Could not check server integration status.');
  }
  return (await res.json()) as IntegrationStatus;
}

export async function sendStudyCoachMessage(
  payload: AIChatRequestPayload
): Promise<AIChatResponse> {
  const session = await getActiveSupabaseSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const res = await fetch('/api/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const rawBody = await res.text();
  let data: Partial<AIChatResponse> & { error?: string } = {};
  try {
    data = rawBody ? (JSON.parse(rawBody) as Partial<AIChatResponse> & { error?: string }) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    const plainFallback =
      rawBody && !rawBody.trim().startsWith('<') && rawBody.length < 240 ? rawBody.trim() : '';
    throw new Error(
      data.error || plainFallback || `Request failed (${res.status}). Please try again.`
    );
  }

  const replyText = typeof data.reply === 'string' ? data.reply.trim() : '';
  if (!replyText) {
    throw new Error('DueWise AI returned an empty response. Please try again.');
  }

  return {
    reply: replyText,
    priorityRecommendation:
      typeof data.priorityRecommendation === 'string' ? data.priorityRecommendation.trim() : '',
    studyBlocks: Array.isArray(data.studyBlocks) ? data.studyBlocks : [],
    dataSource: data.dataSource === 'supabase' ? 'supabase' : 'local-preview',
    supabaseConnected: Boolean(data.supabaseConnected),
  };
}
