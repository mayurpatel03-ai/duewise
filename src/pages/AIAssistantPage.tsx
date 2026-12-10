import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { AppShell } from '@/src/components/layout/AppShell';
import { useAppState } from '@/src/context/AppStateContext';
import {
  AIChatError,
  fetchIntegrationStatus,
  sendStudyCoachMessage,
  type AIChatErrorCode,
  type IntegrationStatus,
  type RetryStatusUpdate,
  type StudyBlockSuggestion,
} from '@/src/services/aiAssistantService';
import type { AppRoute, CourseCode } from '@/src/types';
import { toIsoDate } from '@/src/utils/dateUtils';

interface AIAssistantPageProps {
  onNavigate: (route: AppRoute) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  priorityRecommendation?: string;
  studyBlocks?: StudyBlockSuggestion[];
  blocksAdded?: boolean;
}

interface SuggestedQuestionCard {
  id: string;
  title: string;
  subtitle: string;
  prompt: string;
  icon: string;
}

const CHAT_STORAGE_PREFIX = 'duewise_ai_chat_v2_';

const SUGGESTED_CARDS: SuggestedQuestionCard[] = [
  {
    id: 'first',
    title: 'What should I complete first?',
    subtitle: 'Rank tasks by urgency & effort',
    prompt:
      'Which assignment should I complete first based on due dates, priority levels, and estimated hours?',
    icon: 'flag',
  },
  {
    id: 'daily',
    title: 'Generate daily study plan',
    subtitle: 'Focused blocks with short breaks',
    prompt:
      'Create a realistic daily study plan for today with focused study blocks and breaks.',
    icon: 'today',
  },
  {
    id: 'weekly',
    title: 'Build weekly study schedule',
    subtitle: 'Balance load across the week',
    prompt:
      'Generate a balanced weekly study schedule across all my active assignments within my weekly target hours.',
    icon: 'date_range',
  },
  {
    id: 'urgent',
    title: 'Urgent & overdue check',
    subtitle: 'Spot tight 48-hour deadlines',
    prompt:
      'Identify any urgent, overdue, or 48-hour deadlines and tell me how to handle them.',
    icon: 'warning',
  },
  {
    id: 'allocation',
    title: 'Time allocation guide',
    subtitle: 'Split large tasks by hours',
    prompt:
      'Recommend how much time to allocate to each subject based on my estimated assignment hours.',
    icon: 'schedule',
  },
  {
    id: 'progress',
    title: 'Progress & study tips',
    subtitle: 'Completion summary & focus habits',
    prompt:
      'How am I doing on assignment progress, and what productivity tips fit my current workload?',
    icon: 'insights',
  },
];

function createWelcomeMessage(activeCount: number, remainingHours: number): ChatMessage {
  const summary =
    activeCount === 0
      ? 'You currently have 0 active assignments in your planner. Add a deadline anytime, or ask me how to organize your study week.'
      : `You currently have ${activeCount} active ${
          activeCount === 1 ? 'assignment' : 'assignments'
        } (${remainingHours.toFixed(1)}h estimated remaining). Ask me what to tackle first, request a daily or weekly study schedule, or pick a quick card below.`;

  return {
    id: 'welcome-msg',
    sender: 'assistant',
    text: `Hi! I'm your DueWise AI Assistant.\n\n${summary}`,
    timestamp: 'Ready',
  };
}

function formatNowTime(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return 'Just now';
  }
}

function getChatStorageKey(userId: string | null): string {
  return `${CHAT_STORAGE_PREFIX}${userId ?? 'guest'}`;
}

function loadSavedMessages(
  userId: string | null,
  activeCount: number,
  remainingHours: number
): ChatMessage[] {
  try {
    localStorage.removeItem('duewise_ai_chat_v1');
    const raw = localStorage.getItem(getChatStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as ChatMessage[];
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (m) =>
            m &&
            (m.sender === 'user' || m.sender === 'assistant') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0
        );
        if (valid.length > 0) {
          return valid;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return [createWelcomeMessage(activeCount, remainingHours)];
}

export function AIAssistantPage({ onNavigate }: AIAssistantPageProps) {
  const {
    assignments,
    courses,
    profile,
    preferences,
    semesterStats,
    authStatus,
    addStudyBlocks,
  } = useAppState();

  const activeCount = useMemo(
    () => assignments.filter((a) => a.status !== 'completed').length,
    [assignments]
  );

  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadSavedMessages(authStatus.userId, activeCount, semesterStats.activeHoursRemaining)
  );
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [retryStatus, setRetryStatus] = useState<RetryStatusUpdate | null>(null);
  const [apiNotice, setApiNotice] = useState<{
    title: string;
    message: string;
    code: AIChatErrorCode;
  } | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatus | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prevUserIdRef = useRef<string | null>(authStatus.userId);
  const inFlightRef = useRef(false);
  const lastSubmittedRef = useRef<{ text: string; at: number } | null>(null);

  useEffect(() => {
    if (prevUserIdRef.current !== authStatus.userId) {
      prevUserIdRef.current = authStatus.userId;
      setMessages(
        loadSavedMessages(authStatus.userId, activeCount, semesterStats.activeHoursRemaining)
      );
      setApiNotice(null);
      setRetryStatus(null);
      setCooldownSeconds(0);
      setLastFailedPrompt(null);
    }
  }, [authStatus.userId, activeCount, semesterStats.activeHoursRemaining]);

  useEffect(() => {
    if (!authStatus.syncing && messages.length === 1 && messages[0]?.id === 'welcome-msg') {
      setMessages([createWelcomeMessage(activeCount, semesterStats.activeHoursRemaining)]);
    }
  }, [activeCount, semesterStats.activeHoursRemaining, authStatus.syncing]);

  useEffect(() => {
    try {
      localStorage.setItem(getChatStorageKey(authStatus.userId), JSON.stringify(messages.slice(-30)));
    } catch {
      // Ignore storage write errors
    }
  }, [messages, authStatus.userId]);

  useEffect(() => {
    let mounted = true;
    fetchIntegrationStatus()
      .then((status) => {
        if (mounted) setIntegrationStatus(status);
      })
      .catch(() => {
        // Non-blocking status check
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isTyping, retryStatus, apiNotice]);

  const formatNoticeFromError = (err: unknown): {
    title: string;
    message: string;
    code: AIChatErrorCode;
    cooldown?: number;
  } => {
    if (err instanceof AIChatError) {
      switch (err.errorCode) {
        case 'DAILY_QUOTA_EXHAUSTED':
          return {
            title: 'Daily AI quota reached',
            message:
              'This API key has reached its daily Gemini request limit. Please wait for the daily quota reset or switch to a plan with available quota.',
            code: err.errorCode,
          };
        case 'RATE_LIMIT':
          return {
            title: 'Too many requests',
            message: 'Too many requests. Please wait a moment before sending another message.',
            code: err.errorCode,
            cooldown: Math.min(15, err.retryAfterSeconds ?? 5),
          };
        case 'AUTH_ERROR':
          return {
            title: 'Access verification needed',
            message: err.message,
            code: err.errorCode,
          };
        case 'NETWORK_ERROR':
          return {
            title: 'Connection problem',
            message:
              'Unable to reach DueWise AI due to a network interruption. Check your connection and try again.',
            code: err.errorCode,
          };
        case 'SERVICE_UNAVAILABLE':
        case 'MODEL_NOT_FOUND':
          return {
            title: 'AI service temporarily unavailable',
            message: 'AI service is temporarily unavailable. Please try again shortly.',
            code: err.errorCode,
          };
        default:
          return {
            title: 'Could not complete request',
            message: err.message,
            code: err.errorCode,
          };
      }
    }

    return {
      title: 'AI service temporarily unavailable',
      message: 'AI service is temporarily unavailable. Please try again shortly.',
      code: 'SERVICE_UNAVAILABLE',
    };
  };

  const sendPrompt = async (rawText: string, options?: { isManualRetry?: boolean }) => {
    const trimmed = rawText.trim();
    if (!trimmed || inFlightRef.current || isTyping || cooldownSeconds > 0) return;

    const nowMs = Date.now();
    if (
      !options?.isManualRetry &&
      lastSubmittedRef.current &&
      lastSubmittedRef.current.text === trimmed &&
      nowMs - lastSubmittedRef.current.at < 1500
    ) {
      return;
    }

    inFlightRef.current = true;
    lastSubmittedRef.current = { text: trimmed, at: nowMs };
    setApiNotice(null);
    setRetryStatus(null);
    setLastFailedPrompt(null);

    let nextHistorySource = messages;
    if (!options?.isManualRetry) {
      const userMsg: ChatMessage = {
        id: `u-${nowMs}`,
        sender: 'user',
        text: trimmed,
        timestamp: formatNowTime(),
      };
      nextHistorySource = [...messages, userMsg];
      setMessages(nextHistorySource);
      setInput('');
    }

    setIsTyping(true);

    try {
      const now = new Date();
      const currentDate = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
      const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;

      const result = await sendStudyCoachMessage(
        {
          message: trimmed,
          history: nextHistorySource
            .filter((m) => m.id !== 'welcome-msg')
            .slice(-6)
            .map((m) => ({ sender: m.sender, text: m.text })),
          assignments,
          courses,
          weeklyTargetHours: preferences.weeklyTargetHours,
          studentName: profile.fullName,
          currentDate,
          currentTime,
        },
        {
          onRetryStateChange: (status) => {
            setRetryStatus(status);
          },
        }
      );

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        sender: 'assistant',
        text: result.reply,
        timestamp: formatNowTime(),
        priorityRecommendation: result.priorityRecommendation || undefined,
        studyBlocks: result.studyBlocks.length > 0 ? result.studyBlocks : undefined,
        blocksAdded: false,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const notice = formatNoticeFromError(err);
      setApiNotice({
        title: notice.title,
        message: notice.message,
        code: notice.code,
      });
      if (notice.cooldown && notice.cooldown > 0) {
        setCooldownSeconds(notice.cooldown);
      }
      setLastFailedPrompt(trimmed);
    } finally {
      inFlightRef.current = false;
      setRetryStatus(null);
      setIsTyping(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleClearChat = () => {
    if (inFlightRef.current || isTyping) return;
    setApiNotice(null);
    setRetryStatus(null);
    setCooldownSeconds(0);
    setLastFailedPrompt(null);
    const fresh = [createWelcomeMessage(activeCount, semesterStats.activeHoursRemaining)];
    setMessages(fresh);
    inputRef.current?.focus();
  };

  const handleAddBlocksForMessage = (messageId: string, blocks: StudyBlockSuggestion[]) => {
    addStudyBlocks(
      blocks.map((b) => ({
        title: b.title,
        courseCode: b.courseCode as CourseCode,
        date: b.date,
        timeRange: b.timeRange,
        hours: b.hours,
      }))
    );
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, blocksAdded: true } : m))
    );
  };

  const supabaseConnected = integrationStatus?.supabaseConnected ?? authStatus.supabaseConfigured;
  const missingSupabaseVars =
    integrationStatus?.missingSupabaseEnvVars ?? authStatus.missingEnvVars;
  const geminiMissing = integrationStatus !== null && !integrationStatus.geminiConfigured;

  return (
    <AppShell
      title="AI Productivity Assistant"
      currentRoute="assistant"
      onNavigate={onNavigate}
    >
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col gap-5">
        {/* Page Header + Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Smart study coach
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Powered by Gemini AI • {activeCount} active{' '}
              {activeCount === 1 ? 'assignment' : 'assignments'} (
              {semesterStats.activeHoursRemaining.toFixed(1)}h remaining)
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              onClick={handleClearChat}
              disabled={isTyping}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary font-label text-label-md transition-colors duration-150 disabled:opacity-50 dw-focus"
            >
              <Icon name="delete_sweep" className="text-[18px]" />
              <span>Clear chat</span>
            </button>
          </div>
        </div>

        {/* Honest Supabase / Gemini Configuration Banners */}
        {!supabaseConnected ? (
          <section className="p-4 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 text-light-secondary dark:text-dark-secondary shrink-0">
                <Icon name="database" className="text-[20px]" />
              </span>
              <div className="flex flex-col gap-0.5">
                <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Supabase database is not connected yet
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  To fetch real student records with Row Level Security, configure{' '}
                  <span className="font-mono text-mono-sm">
                    {missingSupabaseVars.length > 0
                      ? missingSupabaseVars.join(', ')
                      : 'VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY'}
                  </span>
                  .
                </p>
              </div>
            </div>
          </section>
        ) : !authStatus.authenticated ? (
          <section className="p-4 rounded-md bg-warning-container text-on-warning-container border border-warning/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Icon name="lock" className="text-[20px] shrink-0 mt-0.5" />
              <div className="flex flex-col gap-0.5">
                <p className="font-label text-label-md">Sign in required for Supabase records</p>
                <p className="font-body text-body-sm">
                  Sign in with your student account so DueWise AI can securely load your personal
                  assignments.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('signin')}
              className="px-3.5 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md shrink-0 dw-focus"
            >
              Sign in
            </button>
          </section>
        ) : null}

        {geminiMissing && (
          <section
            role="status"
            className="p-4 rounded-md bg-warning-container text-on-warning-container border border-warning/40 flex items-start gap-3"
          >
            <Icon name="key_off" className="text-[20px] shrink-0 mt-0.5" />
            <div className="flex flex-col gap-0.5">
              <p className="font-label text-label-md">Gemini API key is missing on the server</p>
              <p className="font-body text-body-sm">
                Add <span className="font-mono text-mono-sm">GEMINI_API_KEY</span> in{' '}
                <strong>Settings &gt; Secrets</strong> to generate live AI coaching responses.
              </p>
            </div>
          </section>
        )}

        {/* Suggested Question Cards */}
        <section aria-label="Suggested questions" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SUGGESTED_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              disabled={isTyping || cooldownSeconds > 0}
              onClick={() => void sendPrompt(card.prompt)}
              className="p-3.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary text-left flex items-start gap-3 transition-colors duration-150 disabled:opacity-60 dw-card dw-focus"
            >
              <span className="w-8 h-8 rounded bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                <Icon name={card.icon} className="text-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {card.title}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {card.subtitle}
                </p>
              </div>
            </button>
          ))}
        </section>

        {/* Empty Assignments Guidance */}
        {assignments.length === 0 && !authStatus.syncing && (
          <section className="p-4 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Your assignment list is empty. Add your first syllabus deadline for tailored study plans.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('new-assignment')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md shrink-0 dw-focus"
            >
              <Icon name="add" className="text-[16px]" />
              <span>Add assignment</span>
            </button>
          </section>
        )}

        {/* Chat History Thread */}
        <section
          aria-label="Conversation history"
          className="flex-1 min-h-[340px] max-h-[540px] overflow-y-auto p-5 sm:p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col gap-5"
        >
          {messages.map((msg) =>
            msg.sender === 'user' ? (
              <div
                key={msg.id}
                className="self-end max-w-xl flex flex-col items-end gap-1"
              >
                <div className="p-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary">
                  <p className="font-body text-body-md whitespace-pre-wrap">{msg.text}</p>
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {msg.timestamp}
                </span>
              </div>
            ) : (
              <div
                key={msg.id}
                className="self-start max-w-2xl w-full sm:w-auto flex flex-col items-start gap-1"
              >
                <div className="w-full p-5 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
                      <Icon name="auto_awesome" className="text-[18px]" />
                      <span className="font-label text-label-md">DueWise AI Assistant</span>
                    </div>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {msg.timestamp}
                    </span>
                  </div>

                  {msg.priorityRecommendation && (
                    <div className="p-3 rounded bg-light-surface-variant/60 dark:bg-dark-surface-variant/50 border border-light-outline-variant dark:border-dark-outline-variant flex items-start gap-2.5">
                      <Icon
                        name="flag"
                        className="text-[18px] text-light-primary dark:text-dark-primary shrink-0 mt-0.5"
                      />
                      <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                        {msg.priorityRecommendation}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-col gap-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                    {msg.text.split('\n\n').map((paragraph, idx) => (
                      <p key={idx} className="whitespace-pre-line leading-relaxed">
                        {paragraph}
                      </p>
                    ))}
                  </div>

                  {msg.studyBlocks && msg.studyBlocks.length > 0 && (
                    <div className="pt-2 flex flex-col gap-3">
                      <div className="flex flex-col gap-2">
                        {msg.studyBlocks.map((blk, idx) => (
                          <div
                            key={`${blk.date}-${blk.title}-${idx}`}
                            className="p-3 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                                {idx + 1}. {blk.courseCode} • {blk.title} ({blk.hours.toFixed(1)}h)
                              </p>
                              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                {blk.date} • {blk.timeRange}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => handleAddBlocksForMessage(msg.id, msg.studyBlocks!)}
                          disabled={msg.blocksAdded}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-75 transition-opacity duration-150 dw-focus"
                        >
                          <Icon
                            name={msg.blocksAdded ? 'check_circle' : 'event_available'}
                            className="text-[16px]"
                          />
                          <span>
                            {msg.blocksAdded ? 'Added to calendar' : 'Add blocks to calendar'}
                          </span>
                        </button>

                        {msg.blocksAdded && (
                          <button
                            type="button"
                            onClick={() => onNavigate('calendar')}
                            className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline rounded dw-focus"
                          >
                            Open Calendar →
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          )}

          {/* Visible Loading & Retry Indicator While Gemini Generates */}
          {isTyping && (
            <div
              role="status"
              aria-live="polite"
              className="self-start max-w-lg p-4 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-primary/40 dark:border-dark-primary/40 flex items-center gap-3"
            >
              <span className="w-4 h-4 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin shrink-0" />
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {retryStatus
                    ? retryStatus.message
                    : 'Generating response with DueWise AI...'}
                </span>
                {retryStatus && (
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Waiting {retryStatus.waitSeconds}s before retrying automatically.
                  </span>
                )}
              </div>
              <span className="inline-flex items-center gap-1 ml-auto" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary animate-bounce [animation-delay:300ms]" />
              </span>
            </div>
          )}

          <div ref={threadEndRef} />
        </section>

        {/* Calm Status Notification Banner */}
        {apiNotice && (
          <div
            role="status"
            aria-live="polite"
            className="p-4 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 shrink-0 ${
                  apiNotice.code === 'AUTH_ERROR'
                    ? 'text-light-error dark:text-dark-error'
                    : 'text-light-primary dark:text-dark-primary'
                }`}
              >
                <Icon
                  name={
                    apiNotice.code === 'DAILY_QUOTA_EXHAUSTED'
                      ? 'hourglass_disabled'
                      : apiNotice.code === 'RATE_LIMIT'
                        ? 'schedule'
                        : apiNotice.code === 'NETWORK_ERROR'
                          ? 'wifi_off'
                          : apiNotice.code === 'AUTH_ERROR'
                            ? 'key_off'
                            : 'info'
                  }
                  className="text-[20px]"
                />
              </span>
              <div className="flex flex-col gap-0.5">
                <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {apiNotice.title}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {apiNotice.message}
                  {cooldownSeconds > 0 ? ` Ready in ${cooldownSeconds}s.` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
              {lastFailedPrompt && (
                <button
                  type="button"
                  disabled={isTyping || cooldownSeconds > 0}
                  onClick={() => void sendPrompt(lastFailedPrompt, { isManualRetry: true })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-50 transition-opacity duration-150 dw-focus"
                >
                  <Icon name="refresh" className="text-[16px]" />
                  <span>{cooldownSeconds > 0 ? `Wait ${cooldownSeconds}s` : 'Retry'}</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setApiNotice(null)}
                className="p-1.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface dw-focus"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>
          </div>
        )}

        {/* Message Input Bar */}
        <form onSubmit={handleSubmit} className="flex items-center gap-3">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isTyping}
            maxLength={2000}
            placeholder="Ask DueWise AI what to finish first, or request a daily/weekly plan..."
            aria-label="Ask AI assistant"
            className="flex-1 px-4 py-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isTyping || cooldownSeconds > 0 || !input.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90 disabled:opacity-50 transition-opacity duration-150 shrink-0 whitespace-nowrap dw-focus"
          >
            <Icon name="send" className="text-[18px]" />
            <span className="font-label text-label-lg">
              {isTyping
                ? 'Sending...'
                : cooldownSeconds > 0
                  ? `Wait (${cooldownSeconds}s)`
                  : 'Send'}
            </span>
          </button>
        </form>
      </main>
    </AppShell>
  );
}
