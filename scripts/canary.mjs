// 固定题复测：每次用同一套题、同一批数字请求接口，和它自己过去 14 天比。
// 填了官方密钥的厂商走官方接口；没填但有 GOUZI_API_KEY 的走 Gouzi API（作者自营中转），记录里写明线路。
// 只测填了密钥的厂商，一个都没填就直接结束。密钥只从环境变量读，不写入文件和日志。
import fs from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import api from '../assets/model-api.js';
import bank from '../assets/bank-plus.js';
import { tail } from '../lib/monitor.js';

const FILE = fileURLToPath(new URL('../data/canary.json', import.meta.url)), DAY = 864e5;
// 只用能直接判分的困难题。改动题目、题目版本、型号或线路都会让旧基线作废，所以一起写进 key
export const TASKS = [['cube-track', 3], ['string-count', 3], ['undo-log', 3], ['sort-trace', 3], ['grid-path', 3], ['stock-state', 3], ['claim-check', 3], ['seat-plan', 3]];
export const TARGETS = [
  { family: 'claude', env: 'ANTHROPIC_API_KEY', model: process.env.CANARY_CLAUDE_MODEL || 'claude-opus-5-6', base: 'https://api.anthropic.com', proto: 'anthropic' },
  { family: 'gpt', env: 'OPENAI_API_KEY', model: process.env.CANARY_GPT_MODEL || 'gpt-6.3-astra', base: 'https://api.openai.com/v1', proto: 'openai-chat' },
  { family: 'gemini', env: 'GEMINI_API_KEY', model: process.env.CANARY_GEMINI_MODEL || 'gemini-4-neon', base: 'https://generativelanguage.googleapis.com/v1beta/openai', proto: 'openai-chat' },
];
const GOUZI = 'https://gouziapi.com/v1';
/** 官方密钥优先，其次中转；都没有就不测这一家。 */
export function route(t, env) {
  if (env[t.env]) return { ...t, via: 'official', secret: env[t.env] };
  if (env.GOUZI_API_KEY) return { ...t, base: GOUZI, via: 'gouzi', secret: env.GOUZI_API_KEY };
  return null;
}
export const MIN_NOW = 12, MIN_BASE = 90;

/** 最近 24 小时对比此前 14 天。只和同型号、同一套题的记录比。 */
export function verdict(points, now) {
  const last = points.at(-1); if (!last) return { state: 'collecting' };
  const mine = points.filter((p) => p.key === last.key), sum = (l) => l.reduce((a, p) => ({ pass: a.pass + p.pass, total: a.total + p.total }), { pass: 0, total: 0 });
  const near = sum(mine.filter((p) => Date.parse(p.t) > now - DAY)), base = sum(mine.filter((p) => Date.parse(p.t) <= now - DAY && Date.parse(p.t) > now - 15 * DAY)), out = { model: last.model, via: last.via, near, base };
  if (near.total < MIN_NOW || base.total < MIN_BASE) return { ...out, state: 'collecting' };
  const usual = Math.min(.97, base.pass / base.total), rate = near.pass / near.total, p = rate < usual ? tail(near.pass, near.total, usual) : 1;
  return { ...out, state: p < 1e-3 && usual - rate >= .15 ? 'alarm' : p < .02 && usual - rate >= .1 ? 'watch' : 'ok' };
}

async function probe(t) {
  const conf = { base: t.base, model: t.model, proto: t.proto, auto: false, relay: false, effort: 'default', settled: true }; let pass = 0, total = 0, failed = 0; const tokens = [];
  const queue = [...TASKS], worker = async () => { while (queue.length) { const [id, v] = queue.shift(), task = bank.task(id, v); try { const r = await api.ask(conf, { key: t.secret, prompt: task.prompt, limit: 8192 }); total++; if (task.grade(r.text).ok) pass++; if (r.tokens !== null) tokens.push(r.tokens); } catch (e) { failed++; console.log(`[canary] ${t.family} ${id} 请求失败：${String(e.message).split(t.secret).join('***')}`); } } };
  // 中转按分钟限流，同时发多题会大量 429，所以逐题来
  await Promise.all(Array.from({ length: t.via === 'gouzi' ? 1 : 3 }, worker)); tokens.sort((a, b) => a - b);
  return { t: new Date().toISOString(), family: t.family, model: t.model, via: t.via, key: t.via + '|' + t.model + '|' + TASKS.map((x) => x.join(':')).join(','), pass, total, failed, tokens: tokens[tokens.length >> 1] ?? null };
}

async function main() {
  const on = TARGETS.map((t) => route(t, process.env)).filter(Boolean); if (!on.length) { console.log('[canary] 没有配置密钥，跳过。'); return; }
  const store = JSON.parse(await fs.readFile(FILE, 'utf8')), fresh = await Promise.all(on.map(probe)), now = Date.now();
  for (const p of fresh) console.log(`[canary] ${p.family} ${p.model}（${p.via}）: ${p.pass}/${p.total}，失败请求 ${p.failed}`);
  const points = [...store.points, ...fresh.filter((p) => p.total)].filter((p) => Date.parse(p.t) > now - 45 * DAY);
  const state = Object.fromEntries(TARGETS.map((t) => [t.family, verdict(points.filter((p) => p.family === t.family), now)]));
  await fs.writeFile(FILE, `{"schema":"gouzikit-canary/1","updatedAt":"${new Date(now).toISOString()}","state":${JSON.stringify(state)},"points":[\n${points.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error('[canary]', e.message); process.exit(1); });
