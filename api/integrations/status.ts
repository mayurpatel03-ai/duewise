import type { IncomingMessage, ServerResponse } from 'http';

interface VercelResponseLike extends ServerResponse {
  status?: (code: number) => {
    json: (body: unknown) => void;
    end?: (data?: unknown) => void;
  };
}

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

export default function handler(req: IncomingMessage, res: VercelResponseLike): void {
  try {
    if (req.method && req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const geminiConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');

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

    const missingSupabaseEnvVars: string[] = [];
    if (!url) missingSupabaseEnvVars.push('VITE_SUPABASE_URL');
    if (!anonKey) missingSupabaseEnvVars.push('VITE_SUPABASE_ANON_KEY');

    const supabaseConnected = Boolean(url && anonKey);

    sendJson(res, 200, {
      geminiConfigured,
      supabaseConnected,
      missingSupabaseEnvVars,
      supabasePublicConfig: supabaseConnected
        ? {
            url,
            anonKey,
          }
        : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to check server status.';
    console.error('[DueWise /api/integrations/status] Error:', message);
    sendJson(res, 500, { error: message });
  }
}
