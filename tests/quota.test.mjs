import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import page from '../assets/subscriptions.js';
import { PLANS, sample, summarize } from '../lib/quota.js';
import { judge } from '../scripts/quota-watch.mjs';
import { office } from '../scripts/build-scores.mjs';
import { cached } from '../lib/edge.js';
import { onRequest } from '../functions/api/quota.js';
import bank from '../assets/bank-plus.js';
import net from '../assets/network.js';
import { TARGETS, TASKS, route, verdict } from '../scripts/canary.mjs';

const root = new URL('../', import.meta.url), read = (f) => fs.readFileSync(new URL(f, root), 'utf8'), data = JSON.parse(read('data/subscriptions.json')), site = 'https://gouzikit.test';
function d1() {
  const sql = new DatabaseSync(':memory:'), stmt = (q, a = []) => ({ bind: (...x) => stmt(q, x), all: async () => ({ results: sql.prepare(q).all(...a) }), first: async () => sql.prepare(q).get(...a) ?? null, run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...a).changes) } }), exec: () => ({ results: [], meta: { changes: Number(sql.prepare(q).run(...a).changes) } }) });
  return { sql, GOUZIKIT_DB: { prepare: (q) => stmt(q), batch: async (l) => l.map((s) => s.exec()) } };
}

test('every plan has a source, a price basis and an id the API accepts', () => {
  const ids = data.plans.map((p) => p.id), platforms = new Set(data.platforms.map((p) => p.id));
  assert.equal(new Set(ids).size, ids.length); assert.deepEqual(new Set(ids), PLANS);
  for (const p of data.plans) {
    assert.ok(platforms.has(p.platform) && data.sources[p.source], p.id); assert.equal(p.price === null, p.basis === 'none', p.id);
    if (p.basis === 'thirdparty') assert.match(p.priceSource, /^https:\/\//);
  }
  for (const s of Object.values(data.sources)) { assert.match(s.url, /^https:\/\//); assert.ok(s.expect.length); }
  for (const c of data.changes) { assert.match(c.date, /^\d{4}-\d\d-\d\d$/); assert.ok(platforms.has(c.platform) && data.sources[c.source]); }
  assert.doesNotMatch(read('data/subscriptions.json') + read('assets/pages.js') + read('scripts/sync-data.mjs') + read('data/live-data.json'), /estApiValueUsd/);
});

test('value compares only inside one platform and budget filter skips unknown prices', () => {
  const plan = (id) => data.plans.find((p) => p.id === id), v = (id) => page.value(plan(id), data.plans);
  assert.equal(v('claude-pro'), 1); assert.equal(v('claude-ultra-20x'), 1); assert.ok(Math.abs(v('glm-max') - 14 / 168 * 18) < 1e-9); assert.equal(v('chatgpt-plus'), null); assert.ok(Math.abs(v('minimax-scale') - 11.5 / 1299 * 49) < 1e-9); assert.equal(v('kimi-plus'), null);
  const list = page.pick(data, { region: 'all', max: 20 }, 7); assert.ok(list.every((p) => p.price !== null)); assert.ok(list.some((p) => p.id === 'step-plus'), '人民币按汇率折算'); assert.ok(!list.some((p) => p.id === 'step-pro'));
  const free = { ...data, plans: [...data.plans, { id: 'x', platform: 'kimi', price: null, currency: 'CNY' }] }; assert.ok(page.pick(free, { region: 'cn', max: 0 }, 7).some((p) => p.id === 'x')); assert.ok(!page.pick(free, { region: 'cn', max: 1e6 }, 7).some((p) => p.id === 'x'));
  const { d, dots } = page.path([{ v: 1 }, { v: null }, { v: 2 }, { v: 2 }], 90, 10); assert.equal(dots.length, 3); assert.equal(d.match(/M/g).length, 2, '缺样本的周要断开');
});

test('samples: validation, minimum counts and weekly medians', () => {
  const ok = { plan: 'claude-pro', window: 'week', from: 10, to: 30, usd: 12 }; assert.deepEqual(sample(ok), { plan: 'claude-pro', window: 'week', total: 60 });
  for (const bad of [{ plan: 'x' }, { window: 'day' }, { to: 19 }, { to: 101 }, { usd: 0 }, { usd: '12' }, { from: NaN }]) assert.equal(sample({ ...ok, ...bad }), null);
  const now = 2e9, row = (ago, total) => ({ t: now - ago * 86400, plan: 'p', win: 'week', total });
  assert.equal(summarize([1, 2, 3, 4].map((x) => row(x, x)), now).p.week.median, undefined);
  const s = summarize([row(1, 10), row(2, 20), row(3, 30), row(4, 40), row(5, 1000), row(9, 7)], now).p.week; assert.equal(s.median, 25); assert.equal(s.n, 6); assert.equal(s.weeks.at(-1).v, 30); assert.equal(s.weeks.at(-2).v, null); assert.equal(s.weeks.at(-2).n, 1);
});

test('quota API: same-origin only, one sample per source, plan and day', async () => {
  const env = d1(), body = { plan: 'claude-pro', window: 'week', from: 0, to: 50, usd: 30 };
  const post = (b, ip = '192.0.2.1', origin = site) => onRequest({ env, request: new Request(site + '/api/quota', { method: 'POST', headers: { 'Content-Type': 'application/json', origin, 'cf-connecting-ip': ip }, body: JSON.stringify(b) }) });
  const get = async (e = env) => (await onRequest({ env: e, request: new Request(site + '/api/quota') })).json();
  assert.equal((await post(body, '192.0.2.1', 'https://evil.test')).status, 403); assert.equal((await post({ ...body, usd: -1 })).status, 400);
  assert.equal((await (await post(body)).json()).counted, true); assert.equal((await (await post(body)).json()).counted, false);
  for (let i = 2; i < 6; i++) await post(body, '192.0.2.' + i);
  const s = (await get()).plans['claude-pro'].week; assert.equal(s.n, 5); assert.equal(s.median, 60);
  assert.ok(!JSON.stringify(env.sql.prepare('SELECT * FROM quota').all()).includes('192.0.2')); assert.equal((await get({})).enabled, false);
});

test('page watcher flags only words that disappeared after being seen', () => {
  const a = judge(['x', 'y'], 'x and y', undefined, 'd1'); assert.equal(a.status, 'same');
  const b = judge(['x', 'y'], 'just x', a, 'd2'); assert.deepEqual([b.status, b.missing, b.since], ['changed', ['y'], 'd2']);
  const c = judge(['x', 'y'], 'just x', b, 'd3'); assert.equal(c.since, 'd2'); assert.equal(judge(['x', 'y'], null, c, 'd4').status, 'unreachable');
  assert.equal(judge(['x', 'y'], 'just x', judge(['x', 'y'], null, c, 'd4'), 'd5').status, 'changed', '中途打不开不丢记录');
  assert.equal(judge(['x'], 'nothing', undefined, 'd1').status, 'unsupported');
});

test('office scores use one formula for every vendor', () => {
  const s = { coding: 80, agent: 80, reasoning: 80, webdev: 80, antiHallucination: 80 }; assert.deepEqual(office(s), { overall: 80, ppt: 80, excel: 80, word: 80, visual: 80, reliable: 80 });
  for (const m of JSON.parse(read('data/live-data.json')).models) if (m.evaluated) assert.deepEqual(m.officeScores, office(m.scores), m.id);
  assert.doesNotMatch(read('scripts/sync-data.mjs'), /isAnthropic|stars: 1\d\d/);
});

test('edge cache: serves hits, ignores query strings and never stores failures', async () => {
  const box = new Map(), old = globalThis.caches; globalThis.caches = { default: { match: async (k) => box.get(k.url)?.clone(), put: async (k, v) => { box.set(k.url, v); } } };
  try {
    let n = 0; const make = (status = 200) => async () => new Response(String(++n), { status, headers: { 'Cache-Control': 'public, max-age=60' } }), hit = async (q, status) => (await cached(new Request(site + '/api/a' + q), undefined, make(status))).text();
    assert.equal(await hit('', 503), '1'); assert.equal(await hit(''), '2'); assert.equal(await hit('?bust=1'), '2'); assert.equal(n, 2);
  } finally { globalThis.caches = old; }
});

test('asset versions in every page match the file contents', () => {
  const pages = fs.readdirSync(root, { withFileTypes: true }).flatMap((d) => d.isDirectory() && fs.existsSync(new URL(d.name + '/index.html', root)) ? [d.name + '/index.html'] : []).concat('index.html', 'leaderboard/overall/index.html'); let n = 0;
  for (const f of pages) for (const [, name, v] of read(f).matchAll(/\/assets\/([\w.-]+\.(?:js|css))(?:\?v=(\w+))?"/g)) { n++; assert.equal(v, createHash('sha256').update(read('assets/' + name).replaceAll('\r\n', '\n')).digest('hex').slice(0, 8), `${f} 的 ${name} 版本过期，请运行 node scripts/apply-seo.mjs`); }
  assert.ok(n > 60);
});

test('fixed question canary: graded text tasks, own baseline per model and question set', () => {
  for (const [id, v] of TASKS) { const t = bank.task(id, v); assert.ok(!t.cases && !t.image, id); assert.equal(t.level, 3, id); } assert.equal(TASKS.length, 8);
  const now = Date.UTC(2027, 0, 20), at = (h, pass, key = 'k') => ({ t: new Date(now - h * 36e5).toISOString(), family: 'gpt', model: 'm', key, pass, total: 8 }), old = (n) => Array.from({ length: 24 }, (_, i) => at(30 + (23 - i) * 12, n));
  assert.equal(verdict([], now).state, 'collecting'); assert.equal(verdict([...old(7), at(13, 7), at(1, 7)], now).state, 'ok'); assert.equal(verdict([...old(7), at(13, 2), at(1, 3)], now).state, 'alarm');
  assert.equal(verdict([...old(7), at(13, 2, 'new'), at(1, 3, 'new')], now).state, 'collecting', '换型号或换题后重新积累');
  const [claude, gpt] = TARGETS, env = { GOUZI_API_KEY: 'g', ANTHROPIC_API_KEY: 'a' };
  assert.equal(route(claude, {}), null); assert.deepEqual([route(claude, env).via, route(claude, env).secret, route(claude, env).base], ['official', 'a', claude.base]);
  assert.deepEqual([route(gpt, env).via, route(gpt, env).secret, route(gpt, env).base], ['gouzi', 'g', 'https://gouziapi.com/v1'], '中转密钥只发给中转，官方密钥只发给官方');
});

test('network review: same offset counts as aligned and unsupported regions are named', () => {
  const at = new Date('2027-01-02T00:00:00Z'), p = { country: 'US', org: 'Example ISP', timezone: 'America/New_York', services: { claude: true, chatgpt: true, gemini: true }, flags: {} }, row = (v, id) => v.rows.find((r) => r.id === id).state;
  assert.equal(net.offset('Asia/Shanghai', at), 480); assert.equal(net.offset('Not/AZone', at), null);
  assert.equal(row(net.review(p, 'America/Detroit', 'zh-CN', at), 'tz'), 'ok'); assert.equal(row(net.review(p, 'Asia/Shanghai', 'zh-CN', at), 'tz'), 'warn'); assert.equal(net.review(p, 'America/Detroit', 'en', at).bad, false);
  const v = net.review({ ...p, country: 'YE', services: { claude: false, chatgpt: true, gemini: true } }, 'Asia/Aden', 'en', at); assert.match(v.title, /^Claude 的官方/); assert.ok(v.bad);
});
