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

const GEMINI_MODEL = 'gemini-4-hydrogen';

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

function isGeminiApiKeyConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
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
  | { ok: true; assignments: NormalizedAssignment[] }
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

  return { ok: true, assignments };
}

function sanitizeAssignments(raw: unknown): NormalizedAssignment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 100)
    .map((item, index) => ({
      id: typeof item.id === 'string' ? item.id.slice(0, 64) : `item-${index}`,
      title: typeof item.title === 'string' ? item.title.slice(0, 200) : 'Untitled assignment',
      courseCode: typeof item.courseCode === 'string' ? item.courseCode.slice(0, 32) : 'COURSE',
      courseName: typeof item.courseName === 'string' ? item.courseName.slice(0, 120) : 'Course',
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
      notes: typeof item.notes === 'string' ? item.notes.slice(0, 500) : '',
    }));
}

function sanitizeCourses(raw: unknown): CourseSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 40)
    .map((item) => ({
      code: typeof item.code === 'string' ? item.code.slice(0, 32) : 'COURSE',
      name: typeof item.name === 'string' ? item.name.slice(0, 100) : 'Course',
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
    .slice(-12)
    .map((item) => ({
      sender: item.sender as 'user' | 'assistant',
      text: (item.text as string).slice(0, 2000),
    }));
}

function isRetryableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = (err as { status?: number }).status;
  const msg = String((err as { message?: string }).message ?? '').toLowerCase();
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('timeout') ||
    msg.includes('network') ||
    msg.includes('unavailable') ||
    msg.includes('fetch failed')
  );
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const status =
    err && typeof err === 'object' && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 500;
  const rawMessage =
    err && typeof err === 'object' && typeof (err as { message?: unknown }).message === 'string'
      ? (err as { message: string }).message
      : 'Unexpected error communicating with Gemini AI.';

  if (status === 400 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('API key not valid')) {
    return {
      status: 400,
      message: 'The Gemini API key appears invalid. Please verify GEMINI_API_KEY in server environment settings.',
    };
  }
  if (status === 403 || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Permission denied by Gemini API. Please check GEMINI_API_KEY in server environment settings.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }
  if (status === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 502,
      message: `Configured Gemini model (${GEMINI_MODEL}) was unavailable. Please try again shortly.`,
    };
  }
  return {
    status: 502,
    message: `Unable to reach Gemini AI right now (${rawMessage.slice(0, 140)}). Please try again in a moment.`,
  };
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
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to your server environment variables to enable DueWise AI.'
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const assignmentSnapshot =
    params.assignments.length === 0
      ? 'No assignments currently saved for this student.'
      : JSON.stringify(
          params.assignments.map((a) => ({
            id: a.id,
            title: a.title,
            courseCode: a.courseCode,
            courseName: a.courseName,
            status: a.status,
            priority: a.priority,
            dueDate: a.dueDate,
            dueTime: a.dueTime,
            estimatedHours: a.estimatedHours,
            notes: a.notes,
          })),
          null,
          2
        );

  const coursesSnapshot =
    params.courses.length === 0
      ? 'No subjects configured.'
      : params.courses.map((c) => `${c.code} (${c.name})`).join(', ');

  const systemInstruction = [
    `You are DueWise AI Assistant, a practical academic productivity coach for university student ${params.studentName}.`,
    `Current reference date: ${params.currentDate}, current time: ${params.currentTime}.`,
    `Student weekly study target: ${params.weeklyTargetHours} hours.`,
    `Enrolled subjects: ${coursesSnapshot}.`,
    '',
    'Student Assignments Data (ground truth from Supabase — never invent fake assignments):',
    assignmentSnapshot,
    '',
    'Your capabilities and rules:',
    '1. Recommend which assignment to complete first based on overdue status, closest due date/time, priority level, and estimated hours.',
    '2. Generate actionable daily study plans with realistic focused sessions (60–120 min blocks with breaks).',
    '3. Generate balanced weekly study schedules aligned with the weekly target hours.',
    '4. Clearly flag any urgent or overdue assignments relative to the current date and time.',
    '5. Recommend exact time allocation based on estimated hours and split large tasks (>2.5h) across sessions.',
    '6. Answer questions about assignment completion progress, remaining hours, and subject workload accurately using the data above.',
    '7. Provide concrete, evidence-based productivity advice tailored to the student’s actual deadlines.',
    '8. If the assignments list is empty, clearly state that no assignments are currently scheduled and offer helpful ways to plan or add deadlines without inventing fake tasks.',
    '9. ALWAYS populate `reply` with a helpful, non-empty plain-text coaching answer formatted with short paragraphs and numbered or hyphenated lines (avoid raw markdown asterisks `**` or HTML).',
    '10. Populate `priorityRecommendation` with a concise 1-sentence headline of the top next action (or empty string if no active assignments).',
    '11. Populate `studyBlocks` ONLY when the student asks for a plan, schedule, time allocation, or task breakdown (otherwise return an empty array `[]`). Each block must use YYYY-MM-DD dates on or after the current reference date and valid courseCode strings from the student’s courses/assignments.',
  ].join('\n');

  const recentHistory = params.history
    .slice(-10)
    .map((turn) => `${turn.sender === 'user' ? 'Student' : 'DueWise AI'}: ${turn.text}`)
    .join('\n');

  const promptContent = recentHistory
    ? `Recent conversation:\n${recentHistory}\n\nLatest student question:\n${params.message}`
    : `Student question:\n${params.message}`;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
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
                    timeRange: { type: Type.STRING, description: 'e.g., 4:00 PM – 5:30 PM' },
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
      const errMsg = err instanceof Error ? err.message : '';
      const errStatus =
        err && typeof err === 'object' && typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 0;

      const isSchemaOrFormatIssue =
        errMsg.includes('readable message content') ||
        (errStatus === 400 &&
          !errMsg.includes('API_KEY_INVALID') &&
          !errMsg.includes('API key not valid'));

      if (isSchemaOrFormatIssue) {
        try {
          const plainResponse = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: promptContent,
            config: {
              systemInstruction: `${systemInstruction}\n\nRespond directly in clean, helpful plain text (do not wrap in JSON).`,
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

      if (attempt < 2 && isRetryableError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 350 * Math.pow(2, attempt)));
        continue;
      }
      break;
    }
  }

  console.error('[DueWise /api/chat] Gemini request failed:', lastError);
  const mapped = mapGeminiError(lastError);
  const error = new Error(mapped.message) as Error & { status?: number };
  error.status = mapped.status;
  throw error;
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  try {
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

    if (supabaseConfig.connected && supabaseConfig.url && supabaseConfig.anonKey) {
      const authResult = await fetchAuthenticatedAssignments(
        authHeader,
        supabaseConfig.url,
        supabaseConfig.anonKey
      );
      if (!authResult.ok) {
        console.warn('[DueWise /api/chat] Auth/Supabase rejection:', {
          status: authResult.status,
          error: authResult.error,
        });
        sendJson(res, authResult.status, {
          error: authResult.error,
          supabaseConnected: true,
          requiresAuth: authResult.status === 401,
        });
        return;
      }
      assignments = authResult.assignments.map((a) => ({
        ...a,
        courseName: courseNameMap.get(a.courseCode.toLowerCase()) ?? a.courseName,
      }));
      dataSource = 'supabase';
    } else {
      assignments = sanitizeAssignments(body.assignments);
    }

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

    console.info('[DueWise /api/chat] Invoking Gemini:', {
      dataSource,
      assignmentCount: assignments.length,
      geminiConfigured: isGeminiApiKeyConfigured(),
    });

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
      console.error('[DueWise /api/chat] Gemini returned empty reply');
      sendJson(res, 502, {
        error: 'Gemini returned an empty response. Please try asking again.',
      });
      return;
    }

    sendJson(res, 200, {
      ...result,
      dataSource,
      supabaseConnected: supabaseConfig.connected,
    });
  } catch (err) {
    const status =
      err && typeof err === 'object' && typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const errorMessage =
      err instanceof Error ? err.message : 'Unable to generate AI response right now.';
    console.error('[DueWise /api/chat] Handler error:', { status, errorMessage });
    sendJson(res, status, { error: errorMessage });
  }
}
