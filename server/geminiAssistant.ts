import { GoogleGenAI, ThinkingLevel, Type, type GenerateContentResponse } from '@google/genai';
import type { NormalizedAssignment } from './supabaseClient.ts';

export interface ChatHistoryTurn {
  sender: 'user' | 'assistant';
  text: string;
}

export interface CourseSummary {
  code: string;
  name: string;
}

export interface StudyBlockSuggestion {
  title: string;
  courseCode: string;
  date: string;
  timeRange: string;
  hours: number;
}

export interface StudyCoachResult {
  reply: string;
  priorityRecommendation: string;
  studyBlocks: StudyBlockSuggestion[];
}

export interface StudyCoachRequest {
  message: string;
  history: ChatHistoryTurn[];
  assignments: NormalizedAssignment[];
  courses: CourseSummary[];
  weeklyTargetHours: number;
  studentName: string;
  currentDate: string;
  currentTime: string;
}

export type GeminiErrorCode =
  | 'RATE_LIMIT'
  | 'DAILY_QUOTA_EXHAUSTED'
  | 'AUTH_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'MODEL_NOT_FOUND'
  | 'BAD_RESPONSE';

export class GeminiServiceError extends Error {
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
const MAX_SERVER_RETRIES = 2; // Up to 2 fast server retries; client handles extended backoff retries (max 3)

export function isGeminiApiKeyConfigured(): boolean {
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

  // Check HTTP headers if exposed on SDK error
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

  // Parse Google RetryInfo ("retryDelay":"70290s" or "Please retry in 12.4s")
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
    // Only sleep inside the server if the suggested wait fits within a quick serverless budget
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

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateStudyCoachReply(
  req: StudyCoachRequest
): Promise<StudyCoachResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new GeminiServiceError({
      status: 503,
      errorCode: 'AUTH_ERROR',
      retryable: false,
      message:
        'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in server environment settings to enable DueWise AI.',
    });
  }

  const assignmentSnapshot = buildCompactAssignmentSnapshot(req.assignments);
  const coursesSnapshot =
    req.courses.length === 0
      ? 'None'
      : req.courses
          .slice(0, 20)
          .map((c) => `${c.code}:${c.name}`)
          .join(', ');

  const systemInstruction = [
    `You are DueWise AI Assistant for student ${req.studentName}.`,
    `Now: ${req.currentDate} ${req.currentTime}. Weekly target: ${req.weeklyTargetHours}h. Subjects: ${coursesSnapshot}.`,
    'Student assignments (from Supabase; never invent tasks):',
    assignmentSnapshot,
    'Rules:',
    '1. Rank what to do first using overdue status, due date/time, priority, and hours.',
    '2. Build practical daily (60-120m focus blocks + breaks) or weekly plans aligned to target hours.',
    '3. Flag overdue/urgent (<48h) deadlines and split >2.5h tasks across sessions.',
    '4. Answer progress, remaining hours, and workload questions accurately; if empty, state no assignments are scheduled.',
    '5. Set `reply` to clean plain text (short paragraphs/numbered lines, no `**` markdown/HTML); set `priorityRecommendation` to 1-sentence top action (or ""); populate `studyBlocks` (YYYY-MM-DD >= today, valid courseCode) ONLY when asked for a plan/schedule/breakdown, else `[]`.',
  ].join('\n');

  // Keep conversation context lean (last 6 turns, trimmed) to avoid TPM/quota bloat
  const recentHistory = req.history
    .slice(-6)
    .map((turn) => `${turn.sender === 'user' ? 'Student' : 'AI'}: ${turn.text.slice(0, 600)}`)
    .join('\n');

  const promptContent = recentHistory
    ? `Recent chat:\n${recentHistory}\n\nQuestion:\n${req.message}`
    : `Question:\n${req.message}`;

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

      // Only retry plain-text fallback on schema/format errors (never on 429/401/403/503)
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
        await sleep(waitMs);
        continue;
      }
      break;
    }
  }

  const mapped = mapGeminiError(lastError);
  if (mapped.status === 429) {
    console.warn('[DueWise AI] Gemini quota/rate limit:', {
      errorCode: mapped.errorCode,
      retryAfterSeconds: mapped.retryAfterSeconds,
    });
  } else {
    console.error('[DueWise AI] Gemini request failed:', {
      status: getRawErrorStatus(lastError),
      errorCode: mapped.errorCode,
      message: getRawErrorMessage(lastError).slice(0, 300),
    });
  }
  throw mapped;
}
