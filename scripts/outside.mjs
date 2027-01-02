// 同步允许转载的外部实测：tokenusage.dev（CC BY 4.0）的套餐额度与每日固定题，Epoch AI（CC BY）的综合能力指数。
// 读不到或格式变了就保留旧文件，不写半份数据。
import fs from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const at = (f) => fileURLToPath(new URL('../data/' + f, import.meta.url)), DAY = 864e5;
export const WEEKS_PER_MONTH = 365.25 / 12 / 7;
export const modelId = (s) => String(s).toLowerCase().replace(/\s*\([^)]*\)/g, '').trim().replace(/[.\s_]+/g, '-');
const PLAN = { 'claude:pro': 'claude-pro', 'claude:max-5x': 'claude-max-5x', 'claude:max-20x': 'claude-ultra-20x', 'claude:ultra': 'claude-ultra-20x', plus: 'chatgpt-plus', 'gemini:pro': 'google-pro', 'gemini:ultra-20x': 'google-ultra-20x' };

/** 带引号的简单 CSV。 */
export function csv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; continue; }
    if (c === '"') quoted = true;
    else if (c === ',' || c === '\n' || c === undefined) { row.push(cell.replace(/\r$/, '')); cell = ''; if (c !== ',') { if (row.length > 1) rows.push(row); row = []; } } else cell += c;
  }
  const head = rows.shift() || []; return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

/** 只取编程任务的文字额度。share 是这次测试里各类 Token 的占比，err 是用量表刻度带来的误差。 */
export function quotaRows(text) {
  return csv(text).filter((r) => r.category === 'coding' && r.weeklyUnit === 'tokens' && PLAN[r.plan]).map((r) => {
    const n = (k) => Number(r[k]) || 0, total = n('totalTokens'), write = n('cacheWrite5mTokens') + n('cacheWrite1hTokens'), month = n('monthlyApiValueUsd'), points = n('weeklyPoints');
    if (!(total > 0) || !(month > 0) || !(n('weeklyCapacity') > 0)) throw Error('额度表里有无效数字：' + r.model);
    const part = (v) => Math.round(v / total * 1e4) / 1e4;
    return { source: 'tokenusage', plan: PLAN[r.plan], model: modelId(r.model), usd: Math.round(month / WEEKS_PER_MONTH * 10) / 10, tokens: n('weeklyCapacity'),
      share: { in: part(n('inputTokens') - n('cachedInputTokens') - write), cached: part(n('cachedInputTokens')), write: part(write), out: part(n('outputTokens')) },
      err: points > 0 ? Math.min(.5, Math.round(n('meterStepPoints') / points * 100) / 100) : null, ...(r.bound === 'lower' ? { atLeast: true } : {}), date: r.measuredTo.slice(0, 10) };
  });
}

/** 近 3 天仍在测的型号。与此前 14 次（同一版题目）比：低于其中最低一次，且比平均低 5 分以上，才标为偏低。
 * 平时最高和最低就差 25 分以上的型号，单日分数说明不了问题，标为波动大。 */
export function nerfRows(json, now) {
  return json.models.filter((m) => m.latest && now - Date.parse(m.latest.day) < 4 * DAY && !/ultrafast/.test(m.model)).map((m) => {
    const same = m.history.filter((h) => h.suiteVersion === m.latest.suiteVersion), past = same.filter((h) => h.day < m.latest.day).slice(-14).map((h) => h.score), mean = past.length ? past.reduce((a, b) => a + b, 0) / past.length : null;
    const state = past.length < 7 ? 'collecting' : Math.max(...past) - Math.min(...past) >= 25 ? 'noisy' : m.latest.score < Math.min(...past) && mean - m.latest.score >= 5 ? 'watch' : 'ok';
    return { model: modelId(m.model), name: m.name, provider: m.provider, day: m.latest.day, score: m.latest.score, usual: mean === null ? null : Math.round(mean * 100) / 100, state, days: same.slice(-30).map((h) => [h.day.slice(5), h.score]) };
  });
}

export function epochRows(text) {
  const out = {};
  for (const r of csv(text)) { const v = [r.eci, r.eci_ci_low, r.eci_ci_high].map(Number), id = modelId(r.Model); if (v.every((x) => x > 0) && v[1] <= v[0] && v[0] <= v[2] && !out[id]) out[id] = { name: r.Model, eci: Math.round(v[0] * 10) / 10, low: Math.round(v[1] * 10) / 10, high: Math.round(v[2] * 10) / 10 }; }
  return out;
}

const SOURCES = [
  ['quota-refs.json', 'https://tokenusage.dev/data/plan-capacity.csv', { name: 'tokenusage.dev', url: 'https://tokenusage.dev/method', license: 'CC BY 4.0' }, (t) => { const rows = quotaRows(t); if (rows.length < 5) throw Error('额度行太少'); return { rows }; }],
  ['nerfwatch.json', 'https://tokenusage.dev/api/nerfwatch', { name: 'tokenusage.dev Nerf Watch', url: 'https://tokenusage.dev/nerfwatch', license: 'CC BY 4.0' }, (t, now) => { const models = nerfRows(JSON.parse(t), now); if (!models.length) throw Error('没有近期结果'); return { models }; }],
  ['epoch-eci.json', 'https://epoch.ai/data/eci_scores.csv', { name: 'Epoch AI', url: 'https://epoch.ai/eci', license: 'CC BY 4.0' }, (t) => { const models = epochRows(t); if (Object.keys(models).length < 100) throw Error('型号太少'); return { models }; }],
];
const pull = async (url, left = 2) => { try { const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'GouziKit-Sync/2.0' } }); if (!r.ok) throw Error('HTTP ' + r.status); return await r.text(); } catch (e) { if (!left) throw e; await new Promise((ok) => setTimeout(ok, 2000)); return pull(url, left - 1); } };
export async function syncOutside(now = Date.now()) {
  await Promise.all(SOURCES.map(async ([file, url, source, make]) => {
    try {
      const body = make(await pull(url), now), old = JSON.parse(await fs.readFile(at(file), 'utf8').catch(() => '{}'));
      // 内容没变就不改时间，避免每次同步都产生提交
      if (JSON.stringify(Object.values(body)[0]) !== JSON.stringify(old[Object.keys(body)[0]])) await fs.writeFile(at(file), JSON.stringify({ updatedAt: new Date(now).toISOString(), source, ...body }, null, 1).replace(/\[\n\s+("[\d-]+"),\n\s+([\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
      console.log('[outside]', file, 'ok');
    } catch (e) { console.warn('[outside]', file, '保留旧数据：', e.message); }
  }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await syncOutside();
