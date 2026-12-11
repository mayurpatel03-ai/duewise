import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI, ThinkingLevel, Type, type GenerateContentResponse } from '@google/genai';
import { createClient } from '@supabase/supabase-js';

interface VercelRequestLike extends IncomingMessage {
  body?: unknown;
}

interface VercelResponseLike extends ServerResponse {
  status?: (code: number) => {
    json: (body: unknown) => void;
    end?: (data?: unknown) => void;
  };
}

interface SupabaseAssignmentRow {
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

interface NormalizedAssignment {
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

interface ChatHistoryTurn {
  sender: 'user' | 'assistant';
  text: string;
}

interface CourseSummary {
  code: string;
  name: string;
}

interface StudyBlockSuggestion {
  title: string;
  courseCode: string;
  date: string;
  timeRange: string;
  hours: number;
}

interface StudyCoachResult {
  reply: string;
  priorityRecommendation: string;
  studyBlocks: StudyBlockSuggestion[];
}

type GeminiErrorCode =
  | 'RATE_LIMIT'
  | 'DAILY_QUOTA_EXHAUSTED'
  | 'AUTH_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'MODEL_NOT_FOUND'
  | 'BAD_RESPONSE';

class GeminiServiceError extends Error {
  status: number;
  errorCode: GeminiErrorCode;
  retryable: boolean;
  retryAfterSeconds?: number;

  constructor(options: {
    message: string;
    status: number;
    errorCode: GeminiErrorCode;
    retryable: boolean;
    retryAfterSeconds?: number;
  }) {
    super(options.message);
    this.name = 'GeminiServiceError';
    this.status = options.status;
    this.errorCode = options.errorCode;
    this.retryable = options.retryable;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

const GEMINI_MODEL = 'gemini-4-hydrogen';
const MAX_SERVER_RETRIES = 2;
const activeRequestsByKey = new Set<string>();

function sendJson(res: VercelResponseLike, statusCode: number, payload: unknown): void {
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

function getSupabaseConfig(): {
  connected: boolean;
  missing: string[];
  url: string | null;
  anonKey: string | null;
} {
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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function readJsonBody(req: VercelRequestLike): Promise<Record<string, unknown>> {
  const preParsed = req.body;
  if (preParsed !== undefined && preParsed !== null) {
    if (typeof preParsed === 'object' && !Buffer.isBuffer(preParsed)) {
      return preParsed as Record<string, unknown>;
    }
    if (typeof preParsed === 'string') {
      const trimmed = preParsed.trim();
      return trimmed ? (JSON.parse(trimmed) as Record<string, unknown>) : {};
    }
    if (Buffer.isBuffer(preParsed)) {
      const raw = preParsed.toString('utf8').trim();
      return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    }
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

async function fetchAuthenticatedAssignments(
  authHeader: string | undefined,
  supabaseUrl: string,
  supabaseAnonKey: string
): Promise<
  | { ok: true; userId: string; assignments: NormalizedAssignment[] }
  | { ok: false; status: number; error: string }
> {
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Please sign in with your student account to access assignments.',
    };
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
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
    .select(
      'id, user_id, title, subject, description, due_date, priority, status, estimated_hours, created_at'
    )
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

  return { ok: true, userId: userData.user.id, assignments };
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

function getRawErrorStatus(err: unknown): number {
  if (err && typeof err === 'object' && typeof (err as { status?: unknown }).status === 'number') {
    return (err as { status: number }).status;
  }
  return 0;
}

function getRawErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && typeof (err as { message?: unknown }).message === 'string') {
    return (err as { message: string }).message;
  }
  return String(err ?? '');
}

function parseRetryAfterSeconds(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;

  const maybeHeaders =
    (err as { headers?: { get?: (k: string) => string | null } | Record<string, unknown> }).headers ??
    (err as { response?: { headers?: { get?: (k: string) => string | null } | Record<string, unknown> } })
      .response?.headers;

  let headerVal: string | null | undefined;
  if (maybeHeaders) {
    if (typeof (maybeHeaders as { get?: unknown }).get === 'function') {
      headerVal = (maybeHeaders as { get: (k: string) => string | null }).get('retry-after');
    } else {
      const rec = maybeHeaders as Record<string, unknown>;
      const raw = rec['retry-after'] ?? rec['Retry-After'];
      if (typeof raw === 'string') headerVal = raw;
    }
  }

  if (headerVal) {
    const num = Number(headerVal.trim());
    if (Number.isFinite(num) && num > 0) {
      return Math.ceil(num);
    }
    const dateMs = Date.parse(headerVal);
    if (!Number.isNaN(dateMs)) {
      const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
      if (diffSec > 0) return diffSec;
    }
  }

  const msg = getRawErrorMessage(err);
  const retryDelayMatch = msg.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (retryDelayMatch?.[1]) {
    const parsed = Math.ceil(Number(retryDelayMatch[1]));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }

  const humanSecondsMatch = msg.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  if (humanSecondsMatch?.[1]) {
    const parsed = Math.ceil(Number(humanSecondsMatch[1]));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }

  return undefined;
}

function isDailyQuotaExhausted(err: unknown, retryAfterSeconds?: number): boolean {
  const msg = getRawErrorMessage(err).toLowerCase();
  return (
    msg.includes('generaterequestsperday') ||
    msg.includes('generate_content_free_tier_requests') ||
    msg.includes('per day limit') ||
    msg.includes('perday') ||
    msg.includes('daily limit') ||
    (typeof retryAfterSeconds === 'number' && retryAfterSeconds > 300)
  );
}

function isTransientRetryableError(err: unknown, retryAfterSeconds?: number): boolean {
  const status = getRawErrorStatus(err);
  const msg = getRawErrorMessage(err).toLowerCase();

  if (status === 429 || msg.includes('resource_exhausted') || msg.includes('rate limit')) {
    if (isDailyQuotaExhausted(err, retryAfterSeconds)) {
      return false;
    }
    return !retryAfterSeconds || retryAfterSeconds <= 4;
  }

  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('timeout') ||
    msg.includes('network') ||
    msg.includes('unavailable') ||
    msg.includes('fetch failed') ||
    msg.includes('econnreset')
  );
}

function mapGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err;

  const status = getRawErrorStatus(err);
  const rawMessage = getRawErrorMessage(err);
  const lower = rawMessage.toLowerCase();
  const retryAfterSeconds = parseRetryAfterSeconds(err);

  if (
    status === 400 &&
    (rawMessage.includes('API_KEY_INVALID') || lower.includes('api key not valid'))
  ) {
    return new GeminiServiceError({
      status: 403,
      errorCode: 'AUTH_ERROR',
      retryable: false,
      message: 'The server Gemini API key is invalid. Please check your server configuration.',
    });
  }

  if (status === 401 || status === 403 || rawMessage.includes('PERMISSION_DENIED')) {
    return new GeminiServiceError({
      status: 403,
      errorCode: 'AUTH_ERROR',
      retryable: false,
      message:
        'Unable to authenticate with the AI service. Please verify the server Gemini API key permissions.',
    });
  }

  if (
    status === 429 ||
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    if (isDailyQuotaExhausted(err, retryAfterSeconds)) {
      return new GeminiServiceError({
        status: 429,
        errorCode: 'DAILY_QUOTA_EXHAUSTED',
        retryable: false,
        retryAfterSeconds,
        message:
          'Daily Gemini AI request quota has been reached for this API key. Please wait for the daily quota reset or switch to a plan with available quota.',
      });
    }

    return new GeminiServiceError({
      status: 429,
      errorCode: 'RATE_LIMIT',
      retryable: true,
      retryAfterSeconds: retryAfterSeconds ?? 5,
      message: 'Too many requests to the AI service right now. Please wait a moment and try again.',
    });
  }

  if (status === 404 || rawMessage.includes('NOT_FOUND')) {
    return new GeminiServiceError({
      status: 503,
      errorCode: 'MODEL_NOT_FOUND',
      retryable: false,
      message: 'AI service is temporarily unavailable. Please try again shortly.',
    });
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    lower.includes('timeout') ||
    lower.includes('network') ||
    lower.includes('fetch failed')
  ) {
    return new GeminiServiceError({
      status: 503,
      errorCode: 'SERVICE_UNAVAILABLE',
      retryable: true,
      retryAfterSeconds: retryAfterSeconds ?? 3,
      message: 'AI service is temporarily unavailable. Please try again shortly.',
    });
  }

  return new GeminiServiceError({
    status: 502,
    errorCode: 'BAD_RESPONSE',
    retryable: false,
    message: 'Unable to generate an AI response right now. Please try again shortly.',
  });
}

function extractResponseText(response: GenerateContentResponse): string {
  const direct = (response.text ?? '').trim();
  if (direct) return direct;

  const parts = response.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const joined = parts
      .filter(
        (part): part is { text: string; thought?: boolean } =>
          Boolean(part && typeof part.text === 'string' && !part.thought)
      )
      .map((part) => part.text)
      .join('\n')
      .trim();
    if (joined) return joined;
  }

  return '';
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fencedMatch && fencedMatch[1]) {
    return fencedMatch[1].trim();
  }
  return trimmed;
}

function sanitizeStudyBlocks(rawBlocks: unknown): StudyBlockSuggestion[] {
  if (!Array.isArray(rawBlocks)) return [];
  return rawBlocks
    .filter(
      (b): b is Record<string, unknown> =>
        Boolean(
          b &&
            typeof b === 'object' &&
            typeof (b as { title?: unknown }).title === 'string' &&
            typeof (b as { courseCode?: unknown }).courseCode === 'string' &&
            typeof (b as { date?: unknown }).date === 'string' &&
            typeof (b as { timeRange?: unknown }).timeRange === 'string'
        )
    )
    .slice(0, 8)
    .map((b) => ({
      title: String(b.title).trim(),
      courseCode: String(b.courseCode).trim(),
      date: String(b.date).trim(),
      timeRange: String(b.timeRange).trim(),
      hours: Math.max(0.5, Math.min(8, Number(b.hours) || 1.5)),
    }));
}

function parseCoachPayload(rawText: string): StudyCoachResult {
  const cleaned = stripJsonCodeFences(rawText);

  try {
    const parsed = JSON.parse(cleaned) as Partial<StudyCoachResult>;
    const replyText = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    const priorityText =
      typeof parsed.priorityRecommendation === 'string'
        ? parsed.priorityRecommendation.trim()
        : '';
    const blocks = sanitizeStudyBlocks(parsed.studyBlocks);

    if (replyText) {
      return {
        reply: replyText,
        priorityRecommendation: priorityText,
        studyBlocks: blocks,
      };
    }

    if (priorityText) {
      return {
        reply: priorityText,
        priorityRecommendation: '',
        studyBlocks: blocks,
      };
    }
  } catch {
    if (cleaned && !cleaned.startsWith('{') && !cleaned.startsWith('[')) {
      return {
        reply: cleaned,
        priorityRecommendation: '',
        studyBlocks: [],
      };
    }
  }

  throw new Error('Gemini returned a response without readable message content.');
}

function buildCompactAssignmentSnapshot(assignments: NormalizedAssignment[]): string {
  if (assignments.length === 0) {
    return 'No assignments saved yet.';
  }

  const active = assignments.filter((a) => a.status !== 'completed');
  const completedCount = assignments.length - active.length;

  const compactActive = active.slice(0, 40).map((a) => {
    const entry: Record<string, unknown> = {
      title: a.title.slice(0, 120),
      course: a.courseCode,
      status: a.status,
      priority: a.priority,
      due: `${a.dueDate} ${a.dueTime}`,
      hours: a.estimatedHours,
    };
    const trimmedNotes = a.notes.trim();
    if (trimmedNotes) {
      entry.notes = trimmedNotes.slice(0, 140);
    }
    return entry;
  });

  const completedSummary =
    completedCount > 0
      ? `Completed: ${completedCount} (${assignments
          .filter((a) => a.status === 'completed')
          .slice(0, 8)
          .map((a) => `${a.courseCode}:${a.title.slice(0, 40)}`)
          .join(', ')})`
      : 'Completed: 0';

  return `Active (${active.length}): ${JSON.stringify(compactActive)}\n${completedSummary}`;
}

async function generateStudyCoachReply(params: {
  message: string;
  history: ChatHistoryTurn[];
  assignments: NormalizedAssignment[];
  courses: CourseSummary[];
  weeklyTargetHours: number;
  studentName: string;
  currentDate: string;
  currentTime: string;
}): Promise<StudyCoachResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new GeminiServiceError({
      status: 503,
      errorCode: 'AUTH_ERROR',
      retryable: false,
      message:
        'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to your server environment variables to enable DueWise AI.',
    });
  }

  const assignmentSnapshot = buildCompactAssignmentSnapshot(params.assignments);
  const coursesSnapshot =
    params.courses.length === 0
      ? 'None'
      : params.courses
          .slice(0, 20)
          .map((c) => `${c.code}:${c.name}`)
          .join(', ');

  const systemInstruction = [
    `You are DueWise AI Assistant for student ${params.studentName}.`,
    `Now: ${params.currentDate} ${params.currentTime}. Weekly target: ${params.weeklyTargetHours}h. Subjects: ${coursesSnapshot}.`,
    'Student assignments (from Supabase; never invent tasks):',
    assignmentSnapshot,
    'Rules:',
    '1. Rank what to do first using overdue status, due date/time, priority, and hours.',
    '2. Build practical daily (60-120m focus blocks + breaks) or weekly plans aligned to target hours.',
    '3. Flag overdue/urgent (<48h) deadlines and split >2.5h tasks across sessions.',
    '4. Answer progress, remaining hours, and workload questions accurately; if empty, state no assignments are scheduled.',
    '5. Set `reply` to clean plain text (short paragraphs/numbered lines, no `**` markdown/HTML); set `priorityRecommendation` to 1-sentence top action (or ""); populate `studyBlocks` (YYYY-MM-DD >= today, valid courseCode) ONLY when asked for a plan/schedule/breakdown, else `[]`.',
  ].join('\n');

  const recentHistory = params.history
    .slice(-6)
    .map((turn) => `${turn.sender === 'user' ? 'Student' : 'AI'}: ${turn.text.slice(0, 600)}`)
    .join('\n');

  const promptContent = recentHistory
    ? `Recent chat:\n${recentHistory}\n\nQuestion:\n${params.message}`
    : `Question:\n${params.message}`;

  let lastError: unknown;
  for (let attempt = 0; attempt <= MAX_SERVER_RETRIES; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: promptContent,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            required: ['reply', 'priorityRecommendation', 'studyBlocks'],
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Required non-empty helpful coaching answer in plain readable text.',
              },
              priorityRecommendation: {
                type: Type.STRING,
                description: 'Optional 1-sentence top priority callout, or empty string.',
              },
              studyBlocks: {
                type: Type.ARRAY,
                description:
                  'Actionable study blocks when generating a daily/weekly plan or task breakdown; empty array otherwise.',
                items: {
                  type: Type.OBJECT,
                  required: ['title', 'courseCode', 'date', 'timeRange', 'hours'],
                  properties: {
                    title: { type: Type.STRING },
                    courseCode: { type: Type.STRING },
                    date: { type: Type.STRING, description: 'YYYY-MM-DD date' },
                    timeRange: { type: Type.STRING, description: 'e.g., 4:00 PM - 5:30 PM' },
                    hours: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const rawText = extractResponseText(response);
      if (!rawText) {
        const finishReason = response.candidates?.[0]?.finishReason;
        throw new Error(
          finishReason
            ? `Gemini returned no text output (finishReason: ${String(finishReason)}).`
            : 'Gemini returned an empty response.'
        );
      }

      return parseCoachPayload(rawText);
    } catch (err) {
      lastError = err;
      const errStatus = getRawErrorStatus(err);
      const errMsg = getRawErrorMessage(err);
      const retryAfterSeconds = parseRetryAfterSeconds(err);

      const isSchemaOrFormatIssue =
        errMsg.includes('readable message content') ||
        (errStatus === 400 &&
          !errMsg.includes('API_KEY_INVALID') &&
          !errMsg.toLowerCase().includes('api key not valid'));

      if (isSchemaOrFormatIssue) {
        try {
          const plainResponse = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: promptContent,
            config: {
              systemInstruction: `${systemInstruction}\n\nRespond directly in clean plain text (no JSON).`,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          const plainText = extractResponseText(plainResponse);
          if (plainText) {
            return {
              reply: plainText,
              priorityRecommendation: '',
              studyBlocks: [],
            };
          }
        } catch (fallbackErr) {
          lastError = fallbackErr;
        }
      }

      if (attempt < MAX_SERVER_RETRIES && isTransientRetryableError(lastError, retryAfterSeconds)) {
        const headerDelayMs = retryAfterSeconds ? retryAfterSeconds * 1000 : 0;
        const expBackoffMs = 700 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
        const waitMs = Math.min(4000, Math.max(headerDelayMs, expBackoffMs));
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }
      break;
    }
  }

  const mapped = mapGeminiError(lastError);
  if (mapped.status === 429) {
    console.warn('[DueWise /api/chat] Gemini quota/rate limit:', {
      errorCode: mapped.errorCode,
      retryAfterSeconds: mapped.retryAfterSeconds,
    });
  } else {
    console.error('[DueWise /api/chat] Gemini request failed:', {
      status: getRawErrorStatus(lastError),
      errorCode: mapped.errorCode,
      message: getRawErrorMessage(lastError).slice(0, 300),
    });
  }
  throw mapped;
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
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

    const supabaseConfig = getSupabaseConfig();
    const authHeader = getHeaderValue(req.headers?.authorization);
    let assignments: NormalizedAssignment[] = [];
    let dataSource: 'supabase' | 'local-preview' = 'local-preview';
    let userScope = 'guest';

    if (supabaseConfig.connected && supabaseConfig.url && supabaseConfig.anonKey) {
      const authResult = await fetchAuthenticatedAssignments(
        authHeader,
        supabaseConfig.url,
        supabaseConfig.anonKey
      );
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
      supabaseConnected: supabaseConfig.connected,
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
