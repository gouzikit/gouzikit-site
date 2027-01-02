// 实测额度。POST：匿名提交「用掉百分之几、折合多少美元」。GET：各套餐近 30 天中位数和每周走势，样本不足不给数字。
import { json, headers, sameOrigin, readJson, cached } from '../../lib/edge.js';
import { database, visitor } from '../../lib/monitor.js';
import { PLANS, sample, summarize } from '../../lib/quota.js';

export function onRequest({ request, env, waitUntil }) {
  if (!['GET', 'POST'].includes(request.method)) return json({ ok: false }, 405);
  return request.method === 'GET' ? cached(request, waitUntil, () => handle(request, env)) : handle(request, env);
}
async function handle(request, env) {
  let row = null;
  if (request.method === 'POST') {
    if (!sameOrigin(request)) return json({ ok: false }, 403);
    try { row = sample(await readJson(request, 512)); } catch { /* 格式不对 */ }
    if (!row) return json({ ok: false, error: '数值超出可接受范围。' }, 400);
  }
  try {
    const db = await database(env), now = Math.floor(Date.now() / 1000);
    if (!db) return json({ ok: true, enabled: false, plans: {} });
    if (row) {
      const who = await visitor(request, db, now);
      const done = await db.prepare('INSERT OR IGNORE INTO quota(t,day,plan,win,total,visitor) VALUES(?,?,?,?,?,?)').bind(now, Math.floor(now / 86400), row.plan, row.window, row.total, who).run();
      await db.prepare('DELETE FROM quota WHERE t<?').bind(now - 190 * 86400).run();
      return json({ ok: true, enabled: true, counted: !!done.meta.changes, total: row.total });
    }
    const { results } = await db.prepare('SELECT t,plan,win,total FROM quota WHERE t>? ORDER BY t DESC LIMIT 20000').bind(now - 182 * 86400).all();
    return new Response(JSON.stringify({ ok: true, enabled: true, asOf: new Date(now * 1000).toISOString(), plans: summarize(results.filter((r) => PLANS.has(r.plan)), now) }), { headers: { ...headers, 'Cache-Control': 'public, max-age=300' } });
  } catch { return json({ ok: false, error: 'storage unavailable' }, 503); }
}
