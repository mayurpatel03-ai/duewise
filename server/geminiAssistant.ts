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

const GEMINI_MODEL = 'gemini-4-hydrogen';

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
      message: 'The Gemini API key appears invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 403 || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Permission denied by Gemini API. Please check your GEMINI_API_KEY in Settings > Secrets.',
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
    // If Gemini returned plain readable prose instead of strict JSON, surface it cleanly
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

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateStudyCoachReply(
  req: StudyCoachRequest
): Promise<StudyCoachResult> {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to enable DueWise AI.'
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const assignmentSnapshot =
    req.assignments.length === 0
      ? 'No assignments currently saved for this student.'
      : JSON.stringify(
          req.assignments.map((a) => ({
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
    req.courses.length === 0
      ? 'No subjects configured.'
      : req.courses.map((c) => `${c.code} (${c.name})`).join(', ');

  const systemInstruction = [
    `You are DueWise AI Assistant, a practical academic productivity coach for university student ${req.studentName}.`,
    `Current reference date: ${req.currentDate}, current time: ${req.currentTime}.`,
    `Student weekly study target: ${req.weeklyTargetHours} hours.`,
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

  const recentHistory = req.history
    .slice(-10)
    .map((turn) => `${turn.sender === 'user' ? 'Student' : 'DueWise AI'}: ${turn.text}`)
    .join('\n');

  const promptContent = recentHistory
    ? `Recent conversation:\n${recentHistory}\n\nLatest student question:\n${req.message}`
    : `Student question:\n${req.message}`;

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
        await sleep(350 * Math.pow(2, attempt));
        continue;
      }
      break;
    }
  }

  console.error('[DueWise AI] Gemini request failed:', lastError);
  const mapped = mapGeminiError(lastError);
  const error = new Error(mapped.message) as Error & { status?: number };
  error.status = mapped.status;
  throw error;
}
