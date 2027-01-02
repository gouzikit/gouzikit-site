// 外部实测的解析、额度换算和来源标注
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Q from '../assets/quota-refs.js';
import { csv, epochRows, modelId, nerfRows, quotaRows } from '../scripts/outside.mjs';

const root = new URL('../', import.meta.url), read = (f) => fs.readFileSync(new URL(f, root), 'utf8'), json = (f) => JSON.parse(read(f));
const data = json('data/subscriptions.json'), auto = json('data/quota-refs.json').rows, prices = {};
for (const m of json('data/live-data.json').models) if (m.priceInUsd > 0) prices[m.id.toLowerCase().replace(/\./g, '-')] = [m.priceInUsd, m.priceCacheUsd ?? m.priceInUsd, m.priceOutUsd];
const plan = (id) => data.plans.find((p) => p.id === id), near = (a, b, tol) => assert.ok(Math.abs(a / b - 1) <= tol, `${a} 与 ${b} 相差过大`);

test('csv: quotes, commas, CRLF and a missing final newline', () => {
  assert.deepEqual(csv('a,b\r\n"x, ""y""",2\r\n3,4'), [{ a: 'x, "y"', b: '2' }, { a: '3', b: '4' }]);
  assert.equal(modelId('GPT-6.3 Astra'), 'gpt-6-3-astra'); assert.equal(modelId('Qwen3.8 Max (0902)'), 'qwen3-8-max');
});

test('plan capacity: coding text rows only, shares add up, lower bounds kept', () => {
  const head = 'plan,model,category,meterStepPoints,bound,weeklyPoints,inputTokens,cachedInputTokens,cacheWrite5mTokens,cacheWrite1hTokens,outputTokens,totalTokens,measuredTo,weeklyUnit,weeklyCapacity,monthlyApiValueUsd\n';
  const rows = quotaRows(head + 'claude:pro,claude-opus-5-5,coding,1,,5,900,700,0,150,100,1000,2026-10-12T06:15:34Z,tokens,74000000,990\nplus,gpt-6-luna,image,1,lower,1,1,1,0,0,1,2,2026-10-12T00:00:00Z,images,5,\nclaude:pro,claude-haiku-5-5,coding,1,lower,1,900,700,0,150,100,1000,2026-10-12T06:15:34Z,tokens,1000000000,300');
  assert.equal(rows.length, 2); assert.equal(rows[0].plan, 'claude-pro'); near(rows[0].usd, 990 / Q.WEEKS, .001); assert.equal(rows[0].err, .2); assert.equal(rows[1].atLeast, true); assert.equal(rows[1].err, .5);
  near(Object.values(rows[0].share).reduce((a, b) => a + b), 1, .001);
  assert.throws(() => quotaRows(head + 'plus,x,coding,1,,5,9,7,0,0,1,0,2026-10-12T00:00:00Z,tokens,1,1'));
});

test('daily fixed questions: flag only a clear new low on the same suite', () => {
  const day = (i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10), now = Date.UTC(2026, 11, 20);
  const make = (last, past = 15, v = 'a') => ({ models: [{ model: 'm', name: 'M', provider: 'P', latest: { day: day(18), score: last, suiteVersion: 'a' }, history: [...Array.from({ length: past }, (_, i) => ({ day: day(17 - i), score: i % 2 ? 90 : 96, suiteVersion: v })).reverse(), { day: day(18), score: last, suiteVersion: 'a' }] }] });
  const state = (...x) => nerfRows(make(...x), now)[0].state;
  assert.equal(state(70), 'watch'); assert.equal(state(91), 'ok'); assert.equal(state(89), 'ok', '低一点点不算'); assert.equal(state(70, 5), 'collecting'); assert.equal(state(70, 15, 'old'), 'collecting', '换题后重新积累');
  const wild = make(40); wild.models[0].history.forEach((h, i) => { if (i % 3 === 0) h.score = 60; }); assert.equal(nerfRows(wild, now)[0].state, 'noisy', '平时就大起大落的不判断');
  assert.equal(nerfRows(make(70), now + 10 * 864e5).length, 0, '停测的型号不显示');
});

test('epoch index: keeps the interval and drops broken rows', () => {
  const rows = epochRows('Model,eci,eci_ci_low,eci_ci_high\nClaude Opus 5.6,176.46,171.72,181.76\nBroken,,1,2\n'); assert.deepEqual(rows, { 'claude-opus-5-6': { name: 'Claude Opus 5.6', eci: 176.5, low: 171.7, high: 181.8 } });
});

test('converter: scaling, cache share and official credit rules', () => {
  const get = (p, m, c = null) => { const r = Q.best(plan(p), m, data, auto, prices)[0]; return { r, ...Q.convert(r, c, 7.2) }; };
  const pro = get('claude-pro', 'claude-opus-5-5'), ultra = get('claude-ultra-20x', 'claude-opus-5-5');
  near(ultra.week.usd, pro.week.usd * 10, .001); assert.equal(pro.r.scaled, false); assert.equal(ultra.r.scaled, true);
  const raw = auto.find((r) => r.plan === 'claude-pro' && r.model === 'claude-opus-5-5'); near(pro.week.tokens, raw.tokens, .001);
  const more = get('claude-pro', 'claude-opus-5-5', .95); assert.ok(more.week.tokens > pro.week.tokens * 1.5); near(more.week.usd, pro.week.usd, .001);
  assert.equal(get('claude-max-5x', 'claude-fable-5-1').r.scaled, true); assert.equal(Q.best(plan('claude-pro'), 'claude-fable-5-1', data, auto, prices).length, 0, 'Pro 不含 Fable');
  // 智谱官方给出的每周 Token 表：缓存 95% 时 Lite 为 72–146M，96% 时 75–149M
  for (const [c, lo, hi] of [[.95, 72, 146], [.96, 75, 149]]) { const g = get('glm-lite', 'glm-5-4', c); near(g.week.tokens / 1e6, lo, .05); near(g.week.tokens * g.hi / 1e6, hi, .05); }
  const step = get('step-plus', 'step-5'); near(step.month.usd * step.hi, 1600 / 7.2, .001);
  near(Object.values(Q.shareAt({ in: .1, cached: .8, write: .05, out: .05 }, .9)).reduce((a, b) => a + b), 1, 1e-9);
});

test('independent sources agree within a factor of two on the same plan and model', () => {
  let n = 0;
  for (const p of data.plans) for (const model of Q.models([p], data, auto, prices).keys()) { const l = Q.best(p, model, data, auto, prices).map((r) => Q.convert(r, null, 7.2).week.usd); if (l.length > 1) { n++; assert.ok(Math.max(...l) / Math.min(...l) < 2, `${p.id} ${model} 各来源差一倍以上，需要人工核对`); } }
  assert.ok(n >= 6);
});

test('every quoted number names a source, a date and a known plan', () => {
  const ids = new Set(data.plans.map((p) => p.id));
  for (const r of data.refs) { assert.ok(data.refSources[r.source]?.url.startsWith('https://'), r.source); assert.match(r.date, /^20\d\d-\d\d-\d\d$/); assert.ok(ids.has(r.plan), r.plan); assert.ok(r.usd > 0); assert.ok(r.model === 'mixed' || data.prices[r.model] || prices[r.model], r.model + ' 没有单价');
    if (r.source === 'aicodingdaily' && /^claude/.test(r.plan) && r.date >= '2026-12-21' && r.date <= '2027-01-03') assert.match(r.note || '', /折半/, '节日半价期间的实测必须说明折半'); }
  for (const pf of data.platforms) assert.ok(Q.models(data.plans.filter((p) => p.platform === pf.id), data, auto, prices).has(pf.model), pf.id + ' 的默认模型没有数据');
  for (const f of ['quota-refs', 'nerfwatch', 'epoch-eci']) { const s = json(`data/${f}.json`).source; assert.match(s.license, /^CC BY/); assert.match(s.url, /^https:/); }
});
