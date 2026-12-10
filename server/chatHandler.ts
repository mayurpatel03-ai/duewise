import type { IncomingMessage, ServerResponse } from 'http';
import {
  GeminiServiceError,
  generateStudyCoachReply,
  isGeminiApiKeyConfigured,
  type ChatHistoryTurn,
  type CourseSummary,
} from './geminiAssistant.ts';
import {
  fetchAuthenticatedStudentAssignments,
  getSupabaseConfigStatus,
  type NormalizedAssignment,
} from './supabaseClient.ts';

export interface ServerRequestLike extends IncomingMessage {
  body?: unknown;
}

export interface ServerResponseLike extends ServerResponse {
  status?: (code: number) => {
    json: (body: unknown) => void;
    end?: (data?: unknown) => void;
  };
}

// Per-user/key lightweight concurrency + duplicate prompt guard for single-server mode
const activeRequestsByKey = new Set<string>();

function sendJson(res: ServerResponseLike, statusCode: number, payload: unknown): void {
  if (res.writableEnded) return;
  if (typeof res.status === 'function') {
    const chained = res.status(statusCode);
    if (chained && typeof chained.json === 'function') {
      chained.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function getHeaderValue(header: string | string[] | undefined): string | undefined {
  if (Array.isArray(header)) return header[0];
  return header;
}

export async function readJsonBody(req: ServerRequestLike): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  if (Buffer.isBuffer(req.body)) {
    const raw = req.body.toString('utf8').trim();
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const maxBytes = 256 * 1024;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw Object.assign(new Error('Request payload exceeds 256 KB limit.'), { status: 413 });
    }
    chunks.push(buf);
  }

  const rawBody = Buffer.concat(chunks).toString('utf8').trim();
  if (!rawBody) return {};
  return JSON.parse(rawBody) as Record<string, unknown>;
}

function sanitizeAssignments(raw: unknown): NormalizedAssignment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 60)
    .map((item, index) => ({
      id: typeof item.id === 'string' ? item.id.slice(0, 64) : `item-${index}`,
      title: typeof item.title === 'string' ? item.title.slice(0, 160) : 'Untitled assignment',
      courseCode: typeof item.courseCode === 'string' ? item.courseCode.slice(0, 32) : 'COURSE',
      courseName: typeof item.courseName === 'string' ? item.courseName.slice(0, 80) : 'Course',
      status:
        item.status === 'completed' || item.status === 'in-progress' || item.status === 'not-started'
          ? item.status
          : 'not-started',
      priority:
        item.priority === 'low' ||
        item.priority === 'medium' ||
        item.priority === 'high' ||
        item.priority === 'urgent'
          ? item.priority
          : 'medium',
      dueDate: typeof item.dueDate === 'string' ? item.dueDate.slice(0, 20) : '',
      dueTime: typeof item.dueTime === 'string' ? item.dueTime.slice(0, 10) : '23:59',
      estimatedHours: Math.max(0.25, Math.min(100, Number(item.estimatedHours) || 1.5)),
      notes: typeof item.notes === 'string' ? item.notes.slice(0, 200) : '',
    }));
}

function sanitizeCourses(raw: unknown): CourseSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 25)
    .map((item) => ({
      code: typeof item.code === 'string' ? item.code.slice(0, 32) : 'COURSE',
      name: typeof item.name === 'string' ? item.name.slice(0, 80) : 'Course',
    }));
}

function sanitizeHistory(raw: unknown): ChatHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(
          item &&
            typeof item === 'object' &&
            (item.sender === 'user' || item.sender === 'assistant') &&
            typeof item.text === 'string'
        )
    )
    .slice(-6)
    .map((item) => ({
      sender: item.sender as 'user' | 'assistant',
      text: (item.text as string).slice(0, 600),
    }));
}

export function handleIntegrationStatusRequest(
  req: ServerRequestLike,
  res: ServerResponseLike
): void {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
    return;
  }

  const supabaseStatus = getSupabaseConfigStatus();
  sendJson(res, 200, {
    geminiConfigured: isGeminiApiKeyConfigured(),
    supabaseConnected: supabaseStatus.connected,
    missingSupabaseEnvVars: supabaseStatus.missing,
    supabasePublicConfig:
      supabaseStatus.connected && supabaseStatus.url && supabaseStatus.anonKey
        ? {
            url: supabaseStatus.url,
            anonKey: supabaseStatus.anonKey,
          }
        : null,
  });
}

export async function handleChatRequest(
  req: ServerRequestLike,
  res: ServerResponseLike
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'POST, OPTIONS');
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    sendJson(res, 405, { error: 'Method not allowed. Send a POST request with JSON body.' });
    return;
  }

  let lockKey: string | null = null;

  try {
    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch (parseErr) {
      const status =
        parseErr &&
        typeof parseErr === 'object' &&
        typeof (parseErr as { status?: unknown }).status === 'number'
          ? (parseErr as { status: number }).status
          : 400;
      sendJson(res, status, { error: 'Invalid JSON request body.' });
      return;
    }

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      sendJson(res, 400, { error: 'Please enter a message for DueWise AI.' });
      return;
    }
    if (message.length > 2000) {
      sendJson(res, 400, { error: 'Message must be 2,000 characters or fewer.' });
      return;
    }

    const courses = sanitizeCourses(body.courses);
    const courseNameMap = new Map(courses.map((c) => [c.code.toLowerCase(), c.name]));

    const supabaseStatus = getSupabaseConfigStatus();
    const authHeader = getHeaderValue(req.headers?.authorization);
    let assignments: NormalizedAssignment[] = [];
    let dataSource: 'supabase' | 'local-preview' = 'local-preview';
    let userScope = 'guest';

    if (supabaseStatus.connected) {
      const authResult = await fetchAuthenticatedStudentAssignments(authHeader);
      if (!authResult.ok) {
        sendJson(res, authResult.status, {
          error: authResult.error,
          errorCode: authResult.status === 401 ? 'AUTH_ERROR' : 'SERVICE_UNAVAILABLE',
          retryable: false,
          supabaseConnected: true,
          requiresAuth: authResult.status === 401,
        });
        return;
      }
      userScope = authResult.userId;
      assignments = authResult.assignments.map((a) => ({
        ...a,
        courseName: courseNameMap.get(a.courseCode.toLowerCase()) ?? a.courseName,
      }));
      dataSource = 'supabase';
    } else {
      assignments = sanitizeAssignments(body.assignments);
    }

    lockKey = userScope;
    if (activeRequestsByKey.has(lockKey)) {
      res.setHeader('Retry-After', '2');
      sendJson(res, 429, {
        error: 'A response is already being generated. Please wait a moment.',
        errorCode: 'RATE_LIMIT',
        retryable: true,
        retryAfterSeconds: 2,
      });
      lockKey = null;
      return;
    }
    activeRequestsByKey.add(lockKey);

    const history = sanitizeHistory(body.history);
    const weeklyTargetHours = Math.max(1, Math.min(80, Number(body.weeklyTargetHours) || 20));
    const studentName =
      typeof body.studentName === 'string' && body.studentName.trim()
        ? body.studentName.trim().slice(0, 80)
        : 'Student';

    const now = new Date();
    const defaultDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;
    const defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const currentDate =
      typeof body.currentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.currentDate)
        ? body.currentDate
        : defaultDate;
    const currentTime =
      typeof body.currentTime === 'string' && /^\d{2}:\d{2}$/.test(body.currentTime)
        ? body.currentTime
        : defaultTime;

    const result = await generateStudyCoachReply({
      message,
      history,
      assignments,
      courses,
      weeklyTargetHours,
      studentName,
      currentDate,
      currentTime,
    });

    if (!result.reply || !result.reply.trim()) {
      sendJson(res, 502, {
        error: 'AI returned an empty response. Please try again.',
        errorCode: 'BAD_RESPONSE',
        retryable: true,
      });
      return;
    }

    sendJson(res, 200, {
      ...result,
      dataSource,
      supabaseConnected: supabaseStatus.connected,
    });
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      if (err.retryAfterSeconds && err.retryAfterSeconds > 0 && err.status === 429) {
        res.setHeader('Retry-After', String(err.retryAfterSeconds));
      }
      sendJson(res, err.status, {
        error: err.message,
        errorCode: err.errorCode,
        retryable: err.retryable,
        retryAfterSeconds: err.retryAfterSeconds,
      });
      return;
    }

    console.error('[DueWise /api/chat] Unexpected error:', err);
    sendJson(res, 503, {
      error: 'AI service is temporarily unavailable. Please try again shortly.',
      errorCode: 'SERVICE_UNAVAILABLE',
      retryable: true,
    });
  } finally {
    if (lockKey) {
      activeRequestsByKey.delete(lockKey);
    }
  }
}
