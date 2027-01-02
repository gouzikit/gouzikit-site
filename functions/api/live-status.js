/**
 * Cloudflare Pages Function: GET /api/live-status
 * Fetches real-time official status JSON from Claude, OpenAI, Cursor/xAI, and GitHub
 * with 60s edge caching so visitors see live service health without CORS issues.
 */

import { cached } from '../../lib/edge.js';

const SOURCES = [
  { id: 'claude', name: 'Claude / Anthropic', url: 'https://status.claude.com/api/v2/summary.json', pageUrl: 'https://status.claude.com' },
  { id: 'openai', name: 'OpenAI / Codex', url: 'https://status.openai.com/api/v2/summary.json', pageUrl: 'https://status.openai.com' },
  { id: 'gemini', name: 'Gemini / Vertex AI', url: 'https://status.cloud.google.com/incidents.json', pageUrl: 'https://status.cloud.google.com', google: true },
  { id: 'cursor', name: 'Cursor', url: 'https://status.cursor.com/api/v2/summary.json', pageUrl: 'https://status.cursor.com' },
  { id: 'github', name: 'GitHub / Copilot', url: 'https://www.githubstatus.com/api/v2/summary.json', pageUrl: 'https://www.githubstatus.com' },
];

// Google Cloud 没有汇总接口，从公开事件表筛选仍未结束的 Vertex AI / Gemini 事件
export function googleSummary(list) {
  if (!Array.isArray(list)) throw Error();
  const open = list.filter((i) => !i.end && (i.affected_products || []).some((p) => /gemini|vertex/i.test(p?.title || '')));
  const rank = { high: 'major', medium: 'minor', low: 'minor' };
  return {
    status: {
      indicator: open.length ? (open.some((i) => i.severity === 'high') ? 'major' : rank[open[0].severity] || 'minor') : 'none',
      description: open.length ? String(open[0].external_desc || 'Service incident').slice(0, 160) : 'No active Gemini incidents',
    },
    incidents: open.map((i) => ({ name: String(i.external_desc || '').slice(0, 160), status: 'investigating', impact: i.severity || '', updated_at: i.modified || '' })),
    page: { updated_at: new Date().toISOString() },
  };
}

async function fetchOne(src) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5500);
  try {
    const t0 = Date.now();
    const res = await fetch(src.url, {
      signal: ctrl.signal, redirect:'error',
      headers: { 'User-Agent': 'GouziKit-LiveStatus/1.0' },
    });
    const latencyMs = Date.now() - t0;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = src.google ? googleSummary(await res.json()) : await res.json();
    if(!['none','minor','major','critical','maintenance'].includes(data?.status?.indicator)
        || typeof data.status.description!=='string' || !data.status.description.trim()) throw Error();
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
      indicator: data.status.indicator,
      description: data.status.description,
      activeIncidents: Array.isArray(data?.incidents) ? data.incidents.length : null,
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
      description: '暂时无法核实上游状态',
      activeIncidents: null,
      incidents: [],
      latencyMs: null,
      pageUrl: src.pageUrl,
      updatedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

export const onRequest = ({ request, waitUntil }) => request.method === 'GET' ? cached(request, waitUntil, report) : new Response(null, { status: 405 });
async function report() {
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
        'Cache-Control': 'public, max-age=60',
        'Access-Control-Allow-Origin': '*',
      },
    },
  );
}
