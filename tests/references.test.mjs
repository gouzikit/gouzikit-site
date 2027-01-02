import { test } from 'node:test';
import assert from 'node:assert/strict';
import blend from '../assets/blend.js';
import zlib from 'node:zlib';
import { parseModelDial, parseZyarena, parseArtificialAnalysis, parseLiveBench, liveBenchRelease, parseArena, parseSimpleQA, unzip, settle, SOURCES } from '../scripts/references.mjs';
import efficiency from '../assets/efficiency.js';
import { applyBlend } from '../scripts/build-scores.mjs';
import { check, merge, serialize, CATS } from '../lib/self-runs.js';
import { onRequest } from '../functions/api/self-eval.js';
import { diff, rss } from '../scripts/changes.mjs';

const archive = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['v/m-' + i, { coding: 70 + i, agent: 70 + i, reasoning: 70 + i, webdev: 70 + i, antiHallucination: 70 + i }]));
const entry = (id, v, more = {}) => ({ model_id: id, reasoning_effort: 'max', overall_score: v, backend_score: v, maintainability_score: v, mainline_closure_score: v, frontend_score: v, aesthetic_score: v, ...more });
const dial = (change = {}) => ({ snapshot: { batch_id: 'b1', entries: Array.from({ length: 12 }, (_, i) => entry('m-' + i, change[i] ?? 40 + i * 2)) }, scoringRelease: { release_id: 'r1' }, displayNames: {}, hiddenModelIds: [] });
const T = '2027-01-01T00:00:00.000Z', meta = SOURCES.modeldial;
const sync = (old, data, now = T) => settle(meta, old, parseModelDial(data), archive, now);

test('取最高档位、按显示名补别名、剔除对方已撤下的型号', () => {
  const d = { snapshot: { batch_id: 'b', entries: [entry('haiku-5.5', 30), entry('haiku-5.5', 50, { reasoning_effort: 'high' }), entry('old-1', 60)] }, displayNames: { 'haiku-5.5': 'Claude Haiku 5.5' }, hiddenModelIds: ['old-1'] };
  const { rows } = parseModelDial(d);
  assert.equal(rows['claude-haiku-5-5'].effort, 'high');
  assert.equal(rows['claude-haiku-5-5'].raw.coding, 50);
  assert.equal(rows['old-1'], undefined);
  assert.throws(() => parseModelDial({}));
});
test('参考站改分，本站对应维度同步变化，其他型号不受影响', () => {
  const a = sync(null, dial()), b = sync(a, dial({ 5: 70 }));
  assert.deepEqual(a.calibration, b.calibration);
  const score = (src, i) => blend.model('v/m-' + i, archive['v/m-' + i], { modeldial: src }).scores;
  assert.ok(score(b, 5).coding > score(a, 5).coding + 5);
  assert.deepEqual(score(a, 4), score(b, 4));
  assert.equal(score(a, 5).reasoning, 75); // 该来源不含推理，仍用档案
});
test('更换评分协议后重新换算；抓取失败或大量缺失时沿用旧数据', () => {
  const a = sync(null, dial()), d = dial(); d.scoringRelease.release_id = 'r2'; for (const e of d.snapshot.entries) for (const k of Object.keys(e)) if (k.endsWith('_score')) e[k] /= 2;
  assert.notDeepEqual(sync(a, d).calibration, a.calibration);
  const fail = settle(meta, a, null, archive, '2027-01-02T00:00:00.000Z', 'HTTP 500');
  assert.equal(fail.status, 'stale'); assert.equal(fail.fetchedAt, T); assert.deepEqual(fail.rows, a.rows);
  const few = dial(); few.snapshot.entries.length = 3;
  assert.equal(sync(a, few).status, 'stale'); assert.deepEqual(sync(a, few).rows, a.rows);
});
test('参考站撤下型号后退回档案分；没有档案的新型号只给出部分维度，不参与排名', () => {
  const a = sync(null, dial()), d = dial(); d.hiddenModelIds = ['m-3']; const b = sync(a, d);
  assert.equal(blend.model('v/m-3', archive['v/m-3'], { modeldial: b }).scores.coding, 73);
  const n = blend.model('v/m-3', null, { modeldial: a });
  assert.equal(n.complete, false); assert.ok(n.scores.coding > 0); assert.equal(n.scores.reasoning, null);
});
test('盲测榜按场次给权重，少于 10 场不用，不能单独决定分数', () => {
  const row = (g, n, s, k) => `<tr><td>${g}</td><td>暂定</td><th scope="row">${n}</th><td>${s}</td><td>50%</td><td>${k}</td><td>样本不足</td></tr>`;
  const { rows } = parseZyarena(`<table>${row(1, 'A 1', 1100, 100)}${row(1, 'B 2', 1000, 9)}${row(1, 'C 3', 990, 900)}${row(2, 'D 4', 999, 50)}</table>`);
  assert.deepEqual(Object.keys(rows), ['a-1', 'c-3']); assert.equal(rows['a-1'].weight, 0.25); assert.ok(rows['c-3'].weight < 0.5);
  assert.equal(blend.reference(null, [{ value: 80, weight: 0.45 }]), null);
  assert.equal(blend.reference(70, [{ value: 90, weight: 0.25 }]), 75);
  assert.throws(() => parseZyarena('<html></html>'));
});
test('AA 接口取同型号最高分，忽略空值', () => {
  const m = (name, slug, v) => ({ name, slug, evaluations: { artificial_analysis_intelligence_index: v } });
  const r = parseArtificialAnalysis([{ intelligence_index_version: 5.1, data: [m('GLM-5.4 (Max)', 'glm-5-4', 40), m('GLM-5.4 (Low)', 'glm-5-4-low', 30), m('X', 'x', null)] }]);
  assert.equal(r.rows['glm-5-4'].raw.reasoning, 40); assert.equal(r.rows.x, undefined); assert.equal(r.protocol, 'intelligence-index-5.1');
});

const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
test('LiveBench：取最新一期，长任务权重加倍，推理权重减半，缺项不当 0 分', () => {
  assert.equal(liveBenchRelease('x=["2026-06-25"],y=["20261014","20261216"],z=1'), '20261216'); assert.throws(() => liveBenchRelease('none'));
  const head = 'model,long_agentic,reasoning,coding,browser,data_analysis,research,design\n', r = parseLiveBench(head + many(9, (i) => `m-${i},60,80,70,90,1,1,50`).join('\n') + '\nmuse-wonder-1.0,,80,,90,1,1,50', '20261216');
  assert.deepEqual(r.rows['m-0'].raw, { coding: 70, agent: 70, reasoning: 80, webdev: 50 }); assert.equal(r.publishedAt, '2026-12-16');
  assert.deepEqual(r.rows['muse-wonder'].raw, { reasoning: 80, webdev: 50 });
  const c = { from: 80, to: 80, slope: 1, n: 9 }, m = blend.model('v/m-0', { coding: 60, agent: 60, reasoning: 60, webdev: 60, antiHallucination: 60 }, { livebench: { rows: r.rows, calibration: { reasoning: c } } });
  assert.equal(m.scores.reasoning, 70); assert.equal(m.scores.antiHallucination, 60);
  assert.throws(() => parseLiveBench('<!doctype html>', '20261216'));
});
test('Arena：取最高思考档位，票数太少的网页成绩不用，缺一个榜就整体放弃', () => {
  const row = (n, f, v, more = {}) => ({ model_name: n, category: 'overall', vote_count: 900, leaderboard_publish_date: '2026-12-29', [f]: v, ...more });
  const agent = [...many(8, (i) => row('M ' + i + ' (High)', 'score', 0.1)), row('M 0 (Max)', 'score', 0.3), row('M 1 (Max)', 'score', 0.9, { category: 'chat' })], webdev = [...many(8, (i) => row('M ' + i, 'rating', 1500)), row('New', 'rating', 1900, { vote_count: 20 })];
  const r = parseArena({ agent, webdev }); assert.equal(r.rows['m-0'].raw.agent, 0.3); assert.equal(r.rows['m-1'].raw.agent, 0.1); assert.equal(r.rows.new, undefined); assert.equal(r.publishedAt, '2026-12-29');
  assert.throws(() => parseArena({ agent, webdev: [] }));
});
test('SimpleQA：从压缩包取出，去掉档位和日期后缀，取最高分', () => {
  const text = 'Model version,mean_score,Started at\n' + many(8, (i) => `a-${i}_max,0.5,2026-12-20T00:00:00Z`).join('\n') + '\nclaude-haiku-4-5-20251001_16K,0.2,2026-12-29T00:00:00Z\na-0_high,0.7,\nbad,,\n';
  const name = Buffer.from('benchmarks/simpleqa_verified.csv'), body = zlib.deflateRawSync(text), local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt16LE(name.length, 26); central.writeUInt16LE(8, 10); central.writeUInt32LE(body.length, 20); central.writeUInt16LE(name.length, 28); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + body.length, 16);
  const zip = Buffer.concat([local, name, body, central, name, end]); assert.equal(unzip(zip, 'simpleqa_verified.csv'), text); assert.throws(() => unzip(zip, 'other.csv')); assert.throws(() => unzip(Buffer.from('<html>'), 'x'));
  const r = parseSimpleQA(text); assert.equal(r.rows['a-0'].raw.antiHallucination, 70); assert.equal(r.rows['claude-haiku-4-5'].raw.antiHallucination, 20); assert.equal(r.rows.bad, undefined); assert.equal(r.publishedAt, '2026-12-29');
});
test('对方换新一期题目、淘汰旧型号时照常更新，同一期骤减才视为异常', () => {
  const rows = (n) => Object.fromEntries(many(n, (i) => ['m-' + i, { label: 'x', raw: { coding: 40 + i } }])), m = SOURCES.livebench, got = (protocol, n) => ({ publication: protocol, publishedAt: null, protocol, rows: rows(n) });
  const a = settle(m, null, got('p1', 20), archive, T); assert.equal(a.status, 'ok');
  assert.equal(settle(m, a, got('p1', 10), archive, T).status, 'stale'); assert.equal(settle(m, a, got('p2', 10), archive, T).status, 'ok'); assert.equal(settle(m, a, got('p2', 5), archive, T).status, 'stale');
});

const items = (cat, level, oks) => oks.map((ok, i) => ({ id: `${cat}-${level}-${i}`, cat, level, ok }));
const run = (list, at = T) => ({ at, items: list });
const shift = (base, list) => blend.adjust(base, blend.observe([run(list)])[blend.AXIS_OF[list[0].cat]])?.shift;
test('自测：答对难题加分，答错简单题扣分，题越多影响越大且有上限', () => {
  assert.ok(shift(75, items('code', 3, [1, 1, 1])) > 0);
  assert.ok(shift(75, items('code', 1, [0, 0, 0])) < 0);
  assert.ok(Math.abs(shift(75, items('code', 3, [1]))) < 2.5);
  assert.ok(shift(75, items('code', 3, Array(8).fill(1))) > shift(75, items('code', 3, [1, 1])));
  assert.ok(Math.abs(shift(75, items('code', 3, [1]))) > Math.abs(shift(75, items('code', 1, [1]))));
  assert.equal(shift(90, items('code', 1, Array(60).fill(0))), -blend.RULE.limit);
});
test('自测只影响题目所属维度；看图题不计；同一题反复测不累加', () => {
  const r = blend.model('v/m-1', archive['v/m-1'], {}, [run([...items('code', 2, [0, 0]), ...items('vision', 2, [0, 0])])]);
  assert.ok(r.scores.coding < 71); for (const k of ['agent', 'reasoning', 'webdev', 'antiHallucination']) assert.equal(r.scores[k], 71);
  const many = Array.from({ length: 30 }, (_, i) => run(items('code', 3, [1]), new Date(Date.parse(T) + i * 6e4).toISOString()));
  assert.equal(blend.observe(many).coding[0].weight, blend.RULE.repeat);
});
test('没有参考分的维度，自测满 6 题才出分', () => {
  assert.equal(blend.adjust(null, blend.observe([run(items('honest', 2, Array(5).fill(1)))]).antiHallucination), null);
  const r = blend.adjust(null, blend.observe([run(items('honest', 2, Array(6).fill(1)))]).antiHallucination);
  assert.ok(r.value > blend.RULE.soloMean); assert.equal(r.shift, null);
});
test('重复计算结果不变', () => {
  const models = [{ id: 'm-5', openrouterId: 'v/m-5', evaluated: true, scores: archive['v/m-5'] }], src = { modeldial: sync(null, dial({ 5: 70 })) }, runs = [{ model: 'v/m-5', ...run(items('code', 3, [1, 1])) }];
  const once = applyBlend(models, src, runs); assert.deepEqual(applyBlend(once, src, runs), once);
  assert.equal(applyBlend(once, {}, [])[0].scores.coding, 75);
});
const good = { at: T, model: 'v/m-5', items: [{ id: 'a', cat: 'code', level: 2, ok: 1 }] };
test('自测记录：只留题号和对错，格式不对整体拒绝，重复提交只算一次', () => {
  assert.deepEqual([...CATS].sort(), Object.keys(blend.AXIS_OF).sort());
  assert.deepEqual(check([{ ...good, items: [{ ...good.items[0], prompt: 'x', reply: 'y' }] }]), [good]);
  for (const bad of [{ at: 'x' }, { at: '2999-01-01' }, { model: '../x' }, { items: [] }, { items: [{ ...good.items[0], ok: 2 }] }, { items: [{ ...good.items[0], cat: 'vision' }] }, { items: [{ ...good.items[0], level: 9 }] }]) assert.throws(() => check([good, { ...good, ...bad }]));
  assert.equal(merge([good], [good]).length, 1); assert.deepEqual(JSON.parse(serialize([good])).runs, [good]); assert.deepEqual(JSON.parse(serialize([])).runs, []);
});
test('同步接口：口令不对或未配置时不碰仓库；版本冲突会重试；重复提交不产生提交', async (t) => {
  const env = { SELF_EVAL_KEY: 'k'.repeat(24), SELF_EVAL_GITHUB_TOKEN: 'token' }, calls = [];
  let text = serialize([]), conflict = 1;
  t.mock.method(globalThis, 'fetch', async (url, o = {}) => {
    calls.push(o.method || 'GET'); assert.match(String(url), /^https:\/\/api\.github\.com\/repos\/gouzikit\/gouzikit-site\/contents\/data\/evals\/self\.json/); assert.equal(o.headers.Authorization, 'Bearer token');
    if (o.method !== 'PUT') return Response.json({ sha: 's', content: Buffer.from(text).toString('base64') });
    if (conflict-- > 0) return new Response('{}', { status: 409 });
    const b = JSON.parse(o.body); assert.equal(b.sha, 's'); assert.equal(b.branch, 'main'); text = Buffer.from(b.content, 'base64').toString(); return Response.json({});
  });
  const send = (body, e = env, origin = 'https://gouzikit.com') => onRequest({ env: e, request: new Request('https://gouzikit.com/api/self-eval', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) }) });
  const key = env.SELF_EVAL_KEY;
  assert.equal((await send({ key: 'wrong', runs: [good] })).status, 401);
  assert.equal((await send({ runs: [good] })).status, 401);
  assert.equal((await send({ key, runs: [good] }, env, 'https://evil.example')).status, 403);
  assert.equal((await send({ key: '', runs: [good] }, {})).status, 503);
  assert.equal((await send({ key: 'short', runs: [good] }, { ...env, SELF_EVAL_KEY: 'short' })).status, 503);
  assert.equal((await send({ key, runs: [{ ...good, model: 'bad' }] })).status, 400);
  assert.equal(calls.length, 0);
  assert.deepEqual(await (await send({ key, runs: [good] })).json(), { ok: true, changed: true, total: 1 });
  assert.deepEqual(calls, ['GET', 'PUT', 'GET', 'PUT']); assert.deepEqual(JSON.parse(text).runs, [good]);
  assert.deepEqual(await (await send({ key, runs: [good] })).json(), { ok: true, changed: false, total: 1 });
});
test('分数变化写入变更记录；首次启用参考分不刷屏', () => {
  const m = (v, more = {}) => ({ id: 'a', openrouterId: 'v/a', name: 'A', vendor: 'V', region: 'cn', priceInUsd: 1, priceOutUsd: 2, scores: { overall: v, coding: v, agent: 70, reasoning: 70, webdev: 70, antiHallucination: 70 }, basis: { coding: { ref: v } }, ...more });
  const [e] = diff([m(70)], [m(72)], T);
  assert.equal(e.type, 'score'); assert.deepEqual([e.from, e.to, e.axes, e.why], [[70], [72], { coding: [70, 72] }, ['ref']]);
  assert.match(rss({ events: [e] }), /综合 70 分 → 72 分/);
  assert.deepEqual(diff([m(70)], [m(72, { basis: { coding: { ref: 72, parts: [{ source: 'arena' }] } } })], T)[0].why, ['src']);
  assert.deepEqual(diff([m(70)], [m(70.3)], T), []); assert.deepEqual(diff([m(70, { basis: undefined })], [m(75)], T), []);
});

test('速度和每题花费只取实测值，没有就留空', () => {
  const m = (slug, v, x) => ({ name: slug, slug, evaluations: { artificial_analysis_intelligence_index: v }, ...x });
  const { rows } = parseArtificialAnalysis([{ intelligence_index_version: 5, data: [m('a', 50, { performance_v3: { mean_output_tokens_per_second: 115.4, mean_time_to_first_token_seconds: 9.37 }, artificial_analysis_intelligence_index_cost: { cost_per_task: { total_cost: 1.62 } } }), m('b', 40, { performance: { median_output_tokens_per_second: 0 } })] }]);
  assert.deepEqual(rows.a.perf, { speed: 115, ttft: 9.4, taskUsd: 1.62 }); assert.deepEqual(rows.b.perf, { speed: null, ttft: null, taskUsd: null });
  const [x, y] = applyBlend([{ openrouterId: 'v/a', speedTokSec: 999, archive: null }, { openrouterId: 'v/none', speedTokSec: 999, ttftSec: 1, archive: null }], { aa: { rows, calibration: {}, axes: ['reasoning'] } }, []);
  assert.equal(x.speedTokSec, 115); assert.equal(x.taskUsd, 1.62); assert.equal(x.perfFrom, 'a'); assert.equal(y.speedTokSec, null); assert.equal(y.ttftSec, null);
});
test('花费前沿：更贵且分数不更高的模型不算', () => {
  const r = (id, taskUsd, score) => ({ id, taskUsd, score }); assert.deepEqual(efficiency.frontier([r('c', 3, 60), r('a', 1, 50), r('b', 2, 50), r('d', 4, 70), r('e', 1, 40)]), ['a', 'c', 'd']);
  assert.deepEqual(efficiency.rowsOf([{ id: 'x', taskUsd: null, scores: { overall: 5 } }, { id: 'y', taskUsd: 1, scores: { overall: null } }]), []);
});
