import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  generateStudyCoachReply,
  isGeminiApiKeyConfigured,
  type ChatHistoryTurn,
  type CourseSummary,
} from './server/geminiAssistant.ts';
import {
  fetchAuthenticatedStudentAssignments,
  getSupabaseConfigStatus,
  type NormalizedAssignment,
} from './server/supabaseClient.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/integrations/status', (_req, res) => {
    const supabaseStatus = getSupabaseConfigStatus();
    res.json({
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
  });

  app.post('/api/ai/chat', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      const message = typeof body?.message === 'string' ? body.message.trim() : '';

      if (!message) {
        return res.status(400).json({ error: 'Please enter a message for DueWise AI.' });
      }
      if (message.length > 2000) {
        return res.status(400).json({ error: 'Message must be 2,000 characters or fewer.' });
      }

      const courses = sanitizeCourses(body?.courses);
      const courseNameMap = new Map(courses.map((c) => [c.code.toLowerCase(), c.name]));

      const supabaseStatus = getSupabaseConfigStatus();
      let assignments: NormalizedAssignment[] = [];
      let dataSource: 'supabase' | 'local-preview' = 'local-preview';

      if (supabaseStatus.connected) {
        const authResult = await fetchAuthenticatedStudentAssignments(req.headers.authorization);
        if (!authResult.ok) {
          return res.status(authResult.status).json({
            error: authResult.error,
            supabaseConnected: true,
            requiresAuth: authResult.status === 401,
          });
        }
        assignments = authResult.assignments.map((a) => ({
          ...a,
          courseName: courseNameMap.get(a.courseCode.toLowerCase()) ?? a.courseName,
        }));
        dataSource = 'supabase';
      } else {
        assignments = sanitizeAssignments(body?.assignments);
      }

      const history = sanitizeHistory(body?.history);
      const weeklyTargetHours = Math.max(1, Math.min(80, Number(body?.weeklyTargetHours) || 20));
      const studentName =
        typeof body?.studentName === 'string' && body.studentName.trim()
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
        typeof body?.currentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.currentDate)
          ? body.currentDate
          : defaultDate;
      const currentTime =
        typeof body?.currentTime === 'string' && /^\d{2}:\d{2}$/.test(body.currentTime)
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
        return res.status(502).json({
          error: 'Gemini returned an empty response. Please try asking again.',
        });
      }

      return res.json({
        ...result,
        dataSource,
        supabaseConnected: supabaseStatus.connected,
      });
    } catch (err) {
      const status =
        err && typeof err === 'object' && typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;
      const errorMessage =
        err instanceof Error ? err.message : 'Unable to generate AI response right now.';
      return res.status(status).json({ error: errorMessage });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DueWise server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DueWise server:', err);
  process.exit(1);
});
