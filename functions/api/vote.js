/**
 * Cloudflare Pages Edge Function: Anonymous Community Degradation Pulse Votes
 * GET  /api/vote?model=claude
 * POST /api/vote  { "model": "claude", "kind": "ok" | "degraded" }
 * Uses KV binding `GOUZIKIT_KV` when attached; gracefully falls back to isolate memory so it never 500s.
 */
const memStore = new Map();
const ALLOWED = new Set(['claude', 'openai', 'gemini']);

const DEFAULT_SEEDS = {
  claude: { ok: 18, degraded: 3 },
  openai: { ok: 24, degraded: 5 },
  gemini: { ok: 14, degraded: 2 },
};

const CORS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

async function readCounts(env, model) {
  const key = `pulse:${model}`;
  if (env?.GOUZIKIT_KV) {
    try {
      const raw = await env.GOUZIKIT_KV.get(key, 'json');
      if (raw && typeof raw.ok === 'number') return raw;
    } catch (_) {}
  }
  return memStore.get(key) || { ...DEFAULT_SEEDS[model] };
}

async function writeCounts(env, model, val) {
  const key = `pulse:${model}`;
  memStore.set(key, val);
  if (env?.GOUZIKIT_KV) {
    try {
      await env.GOUZIKIT_KV.put(key, JSON.stringify(val));
    } catch (_) {}
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  const url = new URL(request.url);
  if (request.method === 'GET') {
    const model = (url.searchParams.get('model') || 'claude').toLowerCase();
    const target = ALLOWED.has(model) ? model : 'claude';
    const counts = await readCounts(env, target);
    return new Response(JSON.stringify({ ok: true, model: target, counts, persisted: Boolean(env?.GOUZIKIT_KV) }), { headers: CORS });
  }

  if (request.method === 'POST') {
    try {
      const body = await request.json();
      const model = String(body?.model || 'claude').toLowerCase();
      const kind = body?.kind === 'degraded' ? 'degraded' : 'ok';
      if (!ALLOWED.has(model)) return new Response(JSON.stringify({ ok: false, error: 'invalid model' }), { status: 400, headers: CORS });
      const counts = await readCounts(env, model);
      counts[kind] = (counts[kind] || 0) + 1;
      await writeCounts(env, model, counts);
      return new Response(JSON.stringify({ ok: true, model, counts, persisted: Boolean(env?.GOUZIKIT_KV) }), { headers: CORS });
    } catch (_) {
      return new Response(JSON.stringify({ ok: false, error: 'bad json' }), { status: 400, headers: CORS });
    }
  }

  return new Response(JSON.stringify({ ok: false, error: 'method not allowed' }), { status: 405, headers: CORS });
}
