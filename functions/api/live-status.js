/**
 * Cloudflare Pages Function: GET /api/live-status
 * Fetches real-time official status JSON from Claude, OpenAI, Cursor/xAI, and GitHub
 * with 60s edge caching so visitors see live service health without CORS issues.
 */

const SOURCES = [
  { id: 'claude', name: 'Claude / Anthropic', url: 'https://status.claude.com/api/v2/summary.json', pageUrl: 'https://status.claude.com' },
  { id: 'openai', name: 'OpenAI / Codex', url: 'https://status.openai.com/api/v2/summary.json', pageUrl: 'https://status.openai.com' },
  { id: 'cursor', name: 'Cursor / xAI', url: 'https://status.cursor.com/api/v2/summary.json', pageUrl: 'https://status.cursor.com' },
  { id: 'github', name: 'GitHub / Copilot', url: 'https://www.githubstatus.com/api/v2/summary.json', pageUrl: 'https://www.githubstatus.com' },
];

async function fetchOne(src) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5500);
  try {
    const t0 = Date.now();
    const res = await fetch(src.url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'GouziKit-LiveStatus/1.0' },
    });
    const latencyMs = Date.now() - t0;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const incidents = Array.isArray(data?.incidents)
      ? data.incidents.slice(0, 3).map((inc) => ({
          name: inc.name || '',
          status: inc.status || '',
          impact: inc.impact || '',
          updatedAt: inc.updated_at || '',
        }))
      : [];
    return {
      id: src.id,
      name: src.name,
      indicator: data?.status?.indicator || 'none',
      description: data?.status?.description || 'All Systems Operational',
      activeIncidents: incidents.length,
      incidents,
      latencyMs,
      pageUrl: src.pageUrl,
      updatedAt: data?.page?.updated_at || new Date().toISOString(),
    };
  } catch (err) {
    return {
      id: src.id,
      name: src.name,
      indicator: 'unknown',
      description: '状态源请求超时',
      activeIncidents: 0,
      incidents: [],
      latencyMs: null,
      pageUrl: src.pageUrl,
      updatedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestGet() {
  const statuses = await Promise.all(SOURCES.map(fetchOne));
  return new Response(
    JSON.stringify({
      fetchedAt: new Date().toISOString(),
      statuses,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=30, s-maxage=60',
        'Access-Control-Allow-Origin': '*',
      },
    },
  );
}
