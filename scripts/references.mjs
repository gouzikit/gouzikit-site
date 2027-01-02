// 参考站分数同步。每个来源单独抓取、单独校验；失败时沿用上次数据，不当作下架。
// 只抓取对方明确开放的数据：ModelDial 的 Radar 数据集（CC BY 4.0）、zyarena 公开天梯页、Artificial Analysis 免费接口。
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import blend from '../assets/blend.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const FILE = path.join(ROOT, 'data/references.json');
const { slug } = blend, ok = (x) => typeof x === 'number' && Number.isFinite(x);
const mix = (...xs) => xs.every(([v]) => ok(v)) ? Math.round(xs.reduce((s, [v, w]) => s + v * w, 0) * 100) / 100 : null;
const clean = (raw) => Object.fromEntries(Object.entries(raw).filter(([, v]) => ok(v)));

async function get(url, headers = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'GouziKit-Sync/2.0', ...headers } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

/** 同一型号有多个思考档位时取总分最高的一档。hiddenModelIds 是对方已撤下的型号。 */
export function parseModelDial(data) {
  const entries = data?.snapshot?.entries;
  if (!Array.isArray(entries) || !entries.length) throw new Error('缺少 snapshot.entries');
  const hidden = new Set(data.hiddenModelIds || []), best = new Map();
  for (const e of entries) {
    if (hidden.has(e.model_id) || !ok(e.overall_score)) continue;
    const label = data.displayNames?.[e.model_id] || e.model_id;
    // knowledge 一项接近满分且新型号未测，不用于推理维度
    const raw = clean({ coding: mix([e.backend_score, 0.7], [e.maintainability_score, 0.3]), agent: mix([e.mainline_closure_score, 1]), webdev: mix([e.frontend_score, 0.6], [e.aesthetic_score, 0.4]) });
    if (!Object.keys(raw).length) continue;
    for (const key of new Set([slug(e.model_id), slug(label)])) {
      const old = best.get(key);
      if (!old || e.overall_score > old.top) best.set(key, { top: e.overall_score, row: { label, effort: e.reasoning_effort || null, raw } });
    }
  }
  return { publication: data.snapshot.batch_id, publishedAt: data.snapshot.published_at || null, protocol: data.scoringRelease?.release_id || data.qualityPolicy?.policy_id || 'unknown', rows: Object.fromEntries([...best].map(([k, v]) => [k, v.row])) };
}

/** 匿名盲测天梯。分数只在同一比较组内有意义，只取型号最多的一组；场次越少权重越低。 */
export function parseZyarena(html) {
  const groups = new Map();
  for (const [, tr] of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const c = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    const score = Number(c[3]), games = Number(c[5]);
    if (c.length !== 7 || !c[3] || !ok(score) || !(games >= 10)) continue;
    if (!groups.has(c[0])) groups.set(c[0], {});
    groups.get(c[0])[slug(c[2])] = { label: c[2], games, provisional: c[1] === '暂定', weight: Math.round(50 * games / (games + 100)) / 100, raw: { webdev: score } };
  }
  const rows = [...groups.values()].sort((a, b) => Object.keys(b).length - Object.keys(a).length)[0];
  if (!rows) throw new Error('没有读到天梯表格');
  return { publication: null, publishedAt: null, protocol: 'davidson-bt-1000', rows };
}

/** 免费接口只提供综合智能指数，用于推理维度。 */
/** 实测速度、首字延迟（秒）和每题花费（美元，含思考 Token）。没测的留空。 */
function perfOf(m) {
  const num = (...l) => l.find((v) => typeof v === 'number' && Number.isFinite(v) && v > 0) ?? null, fix = (v, d) => v === null ? null : Number(v.toFixed(d)), a = m.performance_v3 || {}, b = m.performance || {};
  return { speed: fix(num(a.mean_output_tokens_per_second, b.median_output_tokens_per_second), 0), ttft: fix(num(a.mean_time_to_first_token_seconds, b.median_time_to_first_token_seconds), 1), taskUsd: fix(num(m.artificial_analysis_intelligence_index_cost?.cost_per_task?.total_cost), 4) };
}
export function parseArtificialAnalysis(pages) {
  const best = new Map();
  for (const m of pages.flatMap((p) => p.data || [])) {
    const v = m.evaluations?.artificial_analysis_intelligence_index;
    if (!ok(v)) continue;
    const label = String(m.name || m.slug).replace(/\s*\([^)]*\)\s*$/, '');
    for (const key of new Set([slug(label), slug(m.slug || label)])) if (!(best.get(key)?.raw.reasoning >= v)) best.set(key, { label: m.name || m.slug, raw: { reasoning: v }, perf: perfOf(m) });
  }
  if (!best.size) throw new Error('接口没有返回分数');
  return { publication: null, publishedAt: null, protocol: 'intelligence-index-' + pages[0].intelligence_index_version, rows: Object.fromEntries(best) };
}

async function aaKey() {
  if (process.env.AA_API_KEY) return process.env.AA_API_KEY.trim();
  if (process.env.AA_API_KEY_FILE) return (await fs.readFile(process.env.AA_API_KEY_FILE, 'utf8')).trim();
  return '';
}

export const SOURCES = {
  modeldial: {
    name: 'ModelDial', url: 'https://modeldial.com/leaderboard/coding', license: 'CC BY 4.0', axes: ['coding', 'agent', 'webdev'],
    load: async () => parseModelDial(await (await get('https://modeldial.com/data/overview.json')).json()),
  },
  zyarena: {
    name: 'zyarena', url: 'https://zycode.work/leaderboard', license: '按站方引用说明注明来源', axes: ['webdev'],
    load: async () => parseZyarena(await (await get('https://zycode.work/leaderboard')).text()),
  },
  aa: {
    name: 'Artificial Analysis', url: 'https://artificialanalysis.ai/', license: '免费接口，须注明来源', axes: ['reasoning'],
    load: async () => {
      const key = await aaKey(); if (!key) return null;
      const pages = [];
      for (let page = 1; page <= 10; page++) {
        const p = await (await get('https://artificialanalysis.ai/api/v2/language/models/free?page=' + page, { 'x-api-key': key })).json();
        pages.push(p); if (!p.pagination?.has_more) break;
      }
      return parseArtificialAnalysis(pages);
    },
  },
};

/** 合并一次抓取结果。换算关系只在对方更换评分协议时重算，平时对方改几分就跟着动几分。 */
export function settle(meta, old, fresh, archive, now, error = null) {
  const info = { name: meta.name, url: meta.url, license: meta.license, axes: meta.axes };
  const keep = (status, why) => ({ ...(old || { rows: {}, calibration: {} }), ...info, status: old?.fetchedAt ? status : 'off', checkedAt: now, note: why });
  if (error) return keep('stale', error);
  if (!fresh) return keep('stale', '未配置密钥');
  const had = Object.keys(old?.rows || {}).length, n = Object.keys(fresh.rows).length;
  // 型号突然少了一大截多半是页面改版或接口异常，不当作批量撤下
  if (had && n < had * 0.7) return keep('stale', `型号从 ${had} 个减到 ${n} 个，疑似异常，沿用上次数据`);
  let calibration = old?.protocol === fresh.protocol ? old.calibration || {} : {};
  for (const axis of meta.axes) if (!calibration[axis]) {
    const c = blend.calibrate(Object.entries(archive).map(([id, s]) => [fresh.rows[slug(id)]?.raw[axis], s[axis]]));
    if (c) calibration = { ...calibration, [axis]: c };
  }
  return { ...info, status: 'ok', checkedAt: now, fetchedAt: now, publication: fresh.publication, publishedAt: fresh.publishedAt, protocol: fresh.protocol, calibration, rows: fresh.rows };
}

export async function readReferences() {
  try { const v = JSON.parse(await fs.readFile(FILE, 'utf8')); return v?.sources ? v : { sources: {} }; } catch (e) { if (e.code === 'ENOENT') return { sources: {} }; throw e; }
}

export async function updateReferences(archive, now = new Date().toISOString()) {
  const old = await readReferences();
  const sources = Object.fromEntries(await Promise.all(Object.entries(SOURCES).map(async ([id, meta]) => {
    let fresh = null, error = null;
    try { fresh = await meta.load(); } catch (e) { error = String(e.cause?.code || e.message).slice(0, 120); }
    const next = settle(meta, old.sources[id], fresh, archive, now, error);
    console.log(`[ref] ${meta.name}: ${next.status}, ${Object.keys(next.rows).length} models${next.note ? ' · ' + next.note : ''}`);
    return [id, next];
  })));
  const out = { updatedAt: now, sources };
  await fs.writeFile(FILE, JSON.stringify(out, null, 1) + '\n', 'utf8');
  return out;
}
