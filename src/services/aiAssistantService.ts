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

export type AIChatErrorCode =
  | 'RATE_LIMIT'
  | 'DAILY_QUOTA_EXHAUSTED'
  | 'AUTH_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'MODEL_NOT_FOUND'
  | 'BAD_RESPONSE'
  | 'VALIDATION_ERROR';

export interface RetryStatusUpdate {
  attempt: number;
  maxAttempts: number;
  waitSeconds: number;
  message: string;
}

export class AIChatError extends Error {
  status: number;
  errorCode: AIChatErrorCode;
  retryable: boolean;
  retryAfterSeconds?: number;

  constructor(options: {
    message: string;
    status: number;
    errorCode: AIChatErrorCode;
    retryable: boolean;
    retryAfterSeconds?: number;
  }) {
    super(options.message);
    this.name = 'AIChatError';
    this.status = options.status;
    this.errorCode = options.errorCode;
    this.retryable = options.retryable;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

const MAX_CLIENT_RETRY_ATTEMPTS = 3;

function parseRetryAfterHeaderSeconds(res: Response, bodyRetryAfter?: number): number | undefined {
  const header = res.headers.get('Retry-After');
  if (header) {
    const asNumber = Number(header.trim());
    if (Number.isFinite(asNumber) && asNumber > 0) {
      return Math.ceil(asNumber);
    }
    const asDate = Date.parse(header);
    if (!Number.isNaN(asDate)) {
      const diff = Math.ceil((asDate - Date.now()) / 1000);
      if (diff > 0) return diff;
    }
  }
  if (typeof bodyRetryAfter === 'number' && Number.isFinite(bodyRetryAfter) && bodyRetryAfter > 0) {
    return Math.ceil(bodyRetryAfter);
  }
  return undefined;
}

function mapHttpFailureToError(
  res: Response,
  data: Partial<AIChatResponse> & {
    error?: string;
    errorCode?: AIChatErrorCode;
    retryable?: boolean;
    retryAfterSeconds?: number;
  },
  rawBody: string
): AIChatError {
  const retryAfterSeconds = parseRetryAfterHeaderSeconds(res, data.retryAfterSeconds);

  if (data.errorCode === 'DAILY_QUOTA_EXHAUSTED') {
    return new AIChatError({
      status: 429,
      errorCode: 'DAILY_QUOTA_EXHAUSTED',
      retryable: false,
      retryAfterSeconds,
      message:
        data.error ||
        'Daily Gemini AI request quota is exhausted for this API key. Please wait for the daily quota reset or switch to a plan with available quota.',
    });
  }

  if (res.status === 429 || data.errorCode === 'RATE_LIMIT') {
    return new AIChatError({
      status: 429,
      errorCode: 'RATE_LIMIT',
      retryable: data.retryable ?? true,
      retryAfterSeconds: retryAfterSeconds ?? 5,
      message: data.error || 'Too many requests. Please wait a moment.',
    });
  }

  if (res.status === 401 || res.status === 403 || data.errorCode === 'AUTH_ERROR') {
    return new AIChatError({
      status: res.status,
      errorCode: 'AUTH_ERROR',
      retryable: false,
      message:
        data.error ||
        'Unable to verify access right now. Please check your sign-in session or server API key.',
    });
  }

  if (res.status >= 500 || data.errorCode === 'SERVICE_UNAVAILABLE') {
    return new AIChatError({
      status: res.status,
      errorCode: 'SERVICE_UNAVAILABLE',
      retryable: data.retryable ?? true,
      retryAfterSeconds: retryAfterSeconds ?? 3,
      message:
        data.error || 'AI service is temporarily unavailable. Please try again shortly.',
    });
  }

  const plainFallback =
    rawBody && !rawBody.trim().startsWith('<') && rawBody.length < 200 ? rawBody.trim() : '';

  return new AIChatError({
    status: res.status,
    errorCode: 'VALIDATION_ERROR',
    retryable: false,
    message: data.error || plainFallback || 'Could not complete your request. Please try again.',
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchIntegrationStatus(): Promise<IntegrationStatus> {
  const res = await fetch('/api/integrations/status');
  if (!res.ok) {
    throw new Error('Could not check server integration status.');
  }
  return (await res.json()) as IntegrationStatus;
}

export async function sendStudyCoachMessage(
  payload: AIChatRequestPayload,
  options?: {
    onRetryStateChange?: (status: RetryStatusUpdate | null) => void;
  }
): Promise<AIChatResponse> {
  const session = await getActiveSupabaseSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  // Keep outgoing payload lean to minimize token usage and latency
  const compactPayload: AIChatRequestPayload = {
    ...payload,
    history: payload.history
      .slice(-6)
      .map((turn) => ({ sender: turn.sender, text: turn.text.slice(0, 600) })),
  };

  let lastError: AIChatError | null = null;

  for (let attempt = 0; attempt <= MAX_CLIENT_RETRY_ATTEMPTS; attempt++) {
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify(compactPayload),
      });

      const rawBody = await res.text();
      let data: Partial<AIChatResponse> & {
        error?: string;
        errorCode?: AIChatErrorCode;
        retryable?: boolean;
        retryAfterSeconds?: number;
      } = {};
      try {
        data = rawBody
          ? (JSON.parse(rawBody) as Partial<AIChatResponse> & {
              error?: string;
              errorCode?: AIChatErrorCode;
              retryable?: boolean;
              retryAfterSeconds?: number;
            })
          : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        throw mapHttpFailureToError(res, data, rawBody);
      }

      const replyText = typeof data.reply === 'string' ? data.reply.trim() : '';
      if (!replyText) {
        throw new AIChatError({
          status: 502,
          errorCode: 'BAD_RESPONSE',
          retryable: true,
          message: 'DueWise AI returned an empty response. Please try again.',
        });
      }

      options?.onRetryStateChange?.(null);

      return {
        reply: replyText,
        priorityRecommendation:
          typeof data.priorityRecommendation === 'string'
            ? data.priorityRecommendation.trim()
            : '',
        studyBlocks: Array.isArray(data.studyBlocks) ? data.studyBlocks : [],
        dataSource: data.dataSource === 'supabase' ? 'supabase' : 'local-preview',
        supabaseConnected: Boolean(data.supabaseConnected),
      };
    } catch (err) {
      const typedError =
        err instanceof AIChatError
          ? err
          : new AIChatError({
              status: 0,
              errorCode: 'NETWORK_ERROR',
              retryable: true,
              message:
                'Connection problem while reaching DueWise AI. Please check your internet connection and try again.',
            });

      lastError = typedError;

      if (attempt < MAX_CLIENT_RETRY_ATTEMPTS && typedError.retryable) {
        const expDelayMs = 1500 * Math.pow(2, attempt);
        const retryAfterMs = typedError.retryAfterSeconds
          ? Math.min(12000, typedError.retryAfterSeconds * 1000)
          : 0;
        const waitMs = Math.max(expDelayMs, retryAfterMs);
        const waitSeconds = Math.max(1, Math.ceil(waitMs / 1000));

        options?.onRetryStateChange?.({
          attempt: attempt + 1,
          maxAttempts: MAX_CLIENT_RETRY_ATTEMPTS,
          waitSeconds,
          message:
            typedError.errorCode === 'RATE_LIMIT'
              ? `AI is temporarily busy. Retrying your request... (${attempt + 1}/${MAX_CLIENT_RETRY_ATTEMPTS})`
              : typedError.errorCode === 'NETWORK_ERROR'
                ? `Connection interrupted. Retrying your request... (${attempt + 1}/${MAX_CLIENT_RETRY_ATTEMPTS})`
                : `AI service is temporarily busy. Retrying your request... (${attempt + 1}/${MAX_CLIENT_RETRY_ATTEMPTS})`,
        });

        await sleep(waitMs);
        continue;
      }

      break;
    }
  }

  options?.onRetryStateChange?.(null);
  throw (
    lastError ??
    new AIChatError({
      status: 503,
      errorCode: 'SERVICE_UNAVAILABLE',
      retryable: true,
      message: 'AI service is temporarily unavailable. Please try again shortly.',
    })
  );
}
