// 参考站分数同步。每个来源单独抓取、单独校验；失败时沿用上次数据，不当作下架。
// 只抓取对方明确开放的数据：ModelDial 的 Radar 数据集、LiveBench 成绩文件、Arena 榜单数据集、Epoch AI 自测数据（均为 CC BY 4.0），
// 以及 zyarena 公开天梯页和 Artificial Analysis 免费接口。
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import blend from '../assets/blend.js';
import { csv } from './outside.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const FILE = path.join(ROOT, 'data/references.json');
const { slug } = blend, ok = (x) => typeof x === 'number' && Number.isFinite(x);
const mix = (...xs) => xs.every(([v]) => ok(v)) ? Math.round(xs.reduce((s, [v, w]) => s + v * w, 0) * 100) / 100 : null;
const clean = (raw) => Object.fromEntries(Object.entries(raw).filter(([, v]) => ok(v)));

async function get(url, headers = {}) {
  for (let left = 2; ; left--) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'GouziKit-Sync/2.0', ...headers } });
      if (res.ok) return res;
      throw Object.assign(new Error(`HTTP ${res.status}`), { final: res.status < 500 && res.status !== 429 });
    } catch (e) { if (e.final || left <= 0) throw e; await new Promise((r) => setTimeout(r, 1500)); }
  }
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

// 各站对同一型号的写法不同，只收录核对过的
const ALIAS = { 'muse-wonder-1-0': 'muse-wonder', 'nemotron-super-vl-3-5': 'nemotron-3-5-super-vl' };
const keyOf = (name) => { const k = slug(name); return ALIAS[k] || k; };
const num = (v) => v === '' || v === null || v === undefined ? NaN : Number(v);

/** LiveBench 2.0：在沙箱里独立完成任务，结果可核对，题目不公开。自主一项按对方自己的权重，长任务占 2、浏览器占 1。
 * 推理项多数型号挤在 80 到 94 分之间，换算时误差会被放大，权重减半。 */
export function parseLiveBench(text, release) {
  const rows = {};
  for (const r of csv(text)) {
    const raw = clean({ coding: mix([num(r.coding), 1]), agent: mix([num(r.long_agentic), 2 / 3], [num(r.browser), 1 / 3]), reasoning: mix([num(r.reasoning), 1]), webdev: mix([num(r.design), 1]) });
    if (r.model && Object.keys(raw).length) rows[keyOf(r.model)] = { label: r.model, weights: { reasoning: 0.5 }, raw };
  }
  if (Object.keys(rows).length < 8) throw new Error('成绩表格式有变');
  return { publication: release, publishedAt: release.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'), protocol: 'livebench-' + release, rows };
}
/** 成绩文件按发布日期存放，日期列表写在对方的页面脚本里。 */
export function liveBenchRelease(js) {
  const days = [...js.matchAll(/\[((?:"20\d{6}",?)+)\]/g)].flatMap((m) => m[1].match(/20\d{6}/g));
  if (!days.length) throw new Error('没有找到发布日期'); return days.sort().at(-1);
}

/** Arena：真人使用后的结果。同一型号取最高的思考档位；网页榜少于 300 票的不用。 */
export function parseArena({ agent, webdev }) {
  const rows = {}, days = [];
  for (const [axis, list, field] of [['agent', agent, 'score'], ['webdev', webdev, 'rating']]) for (const r of list) {
    if (r.category !== 'overall' || !ok(r[field]) || (axis === 'webdev' && !(r.vote_count >= 300))) continue;
    const key = keyOf(r.model_name.replace(/\s*\([^)]*\)\s*$/, '')), row = rows[key] ||= { label: r.model_name.replace(/\s*\([^)]*\)\s*$/, ''), raw: {} }, v = Math.round(r[field] * 1e4) / 1e4;
    days.push(r.leaderboard_publish_date); if (!(row.raw[axis] >= v)) row.raw[axis] = v;
  }
  for (const axis of ['agent', 'webdev']) if (Object.values(rows).filter((r) => ok(r.raw[axis])).length < 8) throw new Error('榜单数据不完整：' + axis);
  const day = days.sort().at(-1); return { publication: day, publishedAt: day, protocol: 'arena-ips-bt-1', rows };
}

/** 从 zip 中取一个文件，只用 Node 自带的解压。 */
export function unzip(buf, name) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); if (end < 0) throw new Error('不是有效的 zip');
  for (let i = 0, p = buf.readUInt32LE(end + 16); i < buf.readUInt16LE(end + 10); i++) {
    const n = buf.readUInt16LE(p + 28), file = buf.toString('utf8', p + 46, p + 46 + n);
    if (file.split('/').pop() === name) { const o = buf.readUInt32LE(p + 42), s = o + 30 + buf.readUInt16LE(o + 26) + buf.readUInt16LE(o + 28), d = buf.subarray(s, s + buf.readUInt32LE(p + 20)); return (buf.readUInt16LE(p + 10) ? zlib.inflateRawSync(d) : d).toString('utf8'); }
    p += 46 + n + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  throw new Error('压缩包里没有 ' + name);
}
/** SimpleQA Verified：有标准答案的事实问答，由 Epoch 自己运行。只测答对多少，不单独奖励“不知道就说不知道”，因此权重 0.6，其余由档案分补足。 */
export function parseSimpleQA(text) {
  const rows = {}; let day = '';
  for (const r of csv(text)) {
    const v = num(r.mean_score), id = String(r['Model version']).replace(/_[^_]*$/, '').replace(/-20\d\d-?\d\d-?\d\d$/, ''), key = keyOf(id);
    if (!id || !(v >= 0 && v <= 1)) continue;
    const at = String(r['Started at'] || '').slice(0, 10); if (at > day) day = at;
    const raw = Math.round(v * 1000) / 10; if (!(rows[key]?.raw.antiHallucination >= raw)) rows[key] = { label: r['Model version'], weight: 0.6, raw: { antiHallucination: raw } };
  }
  if (Object.keys(rows).length < 8) throw new Error('成绩表格式有变');
  return { publication: day || null, publishedAt: day || null, protocol: 'simpleqa-verified', rows };
}

async function arenaRows(config) {
  const page = async (offset) => (await get(`https://datasets-server.huggingface.co/rows?dataset=lmarena-ai%2Fleaderboard-dataset&config=${config}&split=latest&offset=${offset}&length=100`)).json();
  const first = await page(0), rest = [];
  for (let offset = 100; offset < Math.min(first.num_rows_total, 3000); offset += 100) rest.push(await page(offset));
  const rows = [first, ...rest].flatMap((p) => p.rows.map((x) => x.row)); if (rows.length < Math.min(first.num_rows_total, 3000)) throw new Error('榜单没有读全');
  return rows;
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

Object.assign(SOURCES, {
  livebench: {
    name: 'LiveBench', url: 'https://livebench.ai/', license: 'CC BY 4.0', axes: ['coding', 'agent', 'reasoning', 'webdev'],
    load: async () => {
      const site = 'https://livebench.ai/', main = (await (await get(site)).text()).match(/static\/js\/main\.\w+\.js/)?.[0]; if (!main) throw new Error('页面结构有变');
      const release = liveBenchRelease(await (await get(site + main)).text());
      return parseLiveBench(await (await get(`${site}data/${release}/table.csv`)).text(), release);
    },
  },
  arena: {
    name: 'Arena', url: 'https://arena.ai/leaderboard', license: 'CC BY 4.0', axes: ['agent', 'webdev'],
    load: async () => { const [agent, webdev] = await Promise.all(['agent', 'webdev'].map(arenaRows)); return parseArena({ agent, webdev }); },
  },
  epoch: {
    name: 'Epoch AI · SimpleQA Verified', url: 'https://epoch.ai/benchmarks/simpleqa-verified', license: 'CC BY 4.0', axes: ['antiHallucination'],
    load: async () => parseSimpleQA(unzip(Buffer.from(await (await get('https://epoch.ai/data/benchmark_data.zip')).arrayBuffer()), 'simpleqa_verified.csv')),
  },
});

/** 合并一次抓取结果。换算关系只在对方更换评分协议时重算，平时对方改几分就跟着动几分。 */
export function settle(meta, old, fresh, archive, now, error = null) {
  const info = { name: meta.name, url: meta.url, license: meta.license, axes: meta.axes };
  const keep = (status, why) => ({ ...(old || { rows: {}, calibration: {} }), ...info, status: old?.fetchedAt ? status : 'off', checkedAt: now, note: why });
  if (error) return keep('stale', error);
  if (!fresh) return keep('stale', '未配置密钥');
  const had = Object.keys(old?.rows || {}).length, n = Object.keys(fresh.rows).length;
  // 型号突然少了一大截多半是页面改版或接口异常，不当作批量撤下。对方换新一期题目时会淘汰旧型号，放宽到四成
  if (had && n < had * (old.protocol === fresh.protocol ? 0.7 : 0.4)) return keep('stale', `型号从 ${had} 个减到 ${n} 个，疑似异常，沿用上次数据`);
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
