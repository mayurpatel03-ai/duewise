import React, { useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { AppShell } from '@/src/components/layout/AppShell';
import { useAppState } from '@/src/context/AppStateContext';
import type { AppRoute, CourseCode } from '@/src/types';

interface AIAssistantPageProps {
  onNavigate: (route: AppRoute) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  hasPlan?: boolean;
}

const PROMPT_CHIPS = [
  'Plan my next 48 hours',
  'Break down CS-301 DP Set 4',
  'Balance finals week workload',
];

export function AIAssistantPage({ onNavigate }: AIAssistantPageProps) {
  const { assignments, addStudyBlocks } = useAppState();
  const [input, setInput] = useState('');
  const [blocksAdded, setBlocksAdded] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'm1',
      sender: 'user',
      text: 'How should I sequence ENG-118, ECON-204, and CS-301 over the next 48 hours without burning out?',
    },
    {
      id: 'm2',
      sender: 'assistant',
      text: 'Based on your remaining hours and due times, tackle the quick-win deadline tonight so Monday stays clear for deep analytical work:',
      hasPlan: true,
    },
  ]);

  const activeCount = assignments.filter((a) => a.status !== 'completed').length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;

    const nextActive = assignments.filter((a) => a.status !== 'completed')[0];
    const replyText = nextActive
      ? `Based on your ${activeCount} active assignments, prioritize ${nextActive.courseCode} ${nextActive.title} (${nextActive.estimatedHours}h) first, then reserve a 90-minute deep-work block tomorrow morning.`
      : 'All your active deadlines are complete! Consider previewing Finals Week milestones on your calendar.';

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: trimmed },
      { id: `a-${Date.now() + 1}`, sender: 'assistant', text: replyText },
    ]);
    setInput('');
  };

  const handleAddBlocks = () => {
    addStudyBlocks([
      {
        title: 'ENG-118 Peer Review',
        courseCode: 'ENG-118' as CourseCode,
        date: '2026-12-06',
        timeRange: '4:00 PM – 5:30 PM',
        hours: 1.5,
      },
      {
        title: 'ECON-204 Policy Brief',
        courseCode: 'ECON-204' as CourseCode,
        date: '2026-12-07',
        timeRange: '9:30 AM – 12:30 PM',
        hours: 3.0,
      },
      {
        title: 'CS-301 DP Set 4 (Q1–Q2)',
        courseCode: 'CS-301' as CourseCode,
        date: '2026-12-07',
        timeRange: '3:00 PM – 5:00 PM',
        hours: 2.0,
      },
      {
        title: 'CS-301 DP Set 4 (Q3–Q4)',
        courseCode: 'CS-301' as CourseCode,
        date: '2026-12-08',
        timeRange: '10:00 AM – 12:30 PM',
        hours: 2.5,
      },
    ]);
    setBlocksAdded(true);
  };

  return (
    <AppShell
      title="AI Productivity Assistant"
      currentRoute="assistant"
      onNavigate={onNavigate}
    >
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col gap-6">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Smart study coach
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Ask DueWise AI to sequence your week, break down heavy problem sets, or rebalance
            deadlines.
          </p>
        </div>

        {/* Suggested Prompt Chips */}
        <div className="flex flex-wrap gap-2">
          {PROMPT_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setInput(chip)}
              className="px-3.5 py-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 dw-focus"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Conversation Thread */}
        <section className="flex-1 p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col gap-5">
          {messages.map((msg) =>
            msg.sender === 'user' ? (
              <div
                key={msg.id}
                className="self-end max-w-xl p-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
              >
                <p className="font-body text-body-md">{msg.text}</p>
              </div>
            ) : (
              <div
                key={msg.id}
                className="self-start max-w-2xl p-5 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-4"
              >
                <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
                  <Icon name="auto_awesome" className="text-[18px]" />
                  <span className="font-label text-label-md">DueWise Study Plan</span>
                </div>
                <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {msg.text}
                </p>

                {msg.hasPlan && (
                  <>
                    <div className="flex flex-col gap-2.5">
                      <div className="p-3 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3">
                        <div>
                          <p className="font-label text-label-md">1. ENG-118 Peer Review (1.5h)</p>
                          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Today, 4:00 PM – 5:30 PM • Submit before dinner
                          </p>
                        </div>
                        <span className="font-mono text-mono-sm text-light-error dark:text-dark-error whitespace-nowrap">
                          Due tonight
                        </span>
                      </div>

                      <div className="p-3 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3">
                        <div>
                          <p className="font-label text-label-md">
                            2. ECON-204 Policy Brief (3.0h)
                          </p>
                          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Mon, 9:30 AM – 12:30 PM • 4.5h buffer before 5 PM
                          </p>
                        </div>
                        <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary whitespace-nowrap">
                          Due Dec 7
                        </span>
                      </div>

                      <div className="p-3 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3">
                        <div>
                          <p className="font-label text-label-md">
                            3. CS-301 DP Problem Set 4 (4.5h split)
                          </p>
                          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Mon 3–5 PM (Q1–Q2) + Tue 10 AM–12:30 PM (Q3–Q4)
                          </p>
                        </div>
                        <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary whitespace-nowrap">
                          Due Dec 8
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={handleAddBlocks}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity duration-150 dw-focus"
                      >
                        <Icon name="event_available" className="text-[16px]" />
                        <span>
                          {blocksAdded ? 'Added to December calendar' : 'Add blocks to calendar'}
                        </span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )
          )}
        </section>

        {/* Prompt Input */}
        <form onSubmit={handleSubmit} className="flex items-center gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask DueWise AI to adjust your schedule..."
            aria-label="Ask AI assistant"
            className="flex-1 px-4 py-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90 transition-opacity duration-150 shrink-0 whitespace-nowrap dw-focus"
          >
            <Icon name="send" className="text-[18px]" />
            <span className="font-label text-label-lg">Generate plan</span>
          </button>
        </form>
      </main>
    </AppShell>
  );
}
