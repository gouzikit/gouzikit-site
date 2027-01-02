// 实测额度的校验与汇总。套餐 id 与 data/subscriptions.json 一致，由测试保证。
export const PLANS = new Set(['claude-pro', 'claude-max-5x', 'claude-ultra-20x', 'chatgpt-plus', 'chatgpt-pro-100', 'chatgpt-pro-200', 'chatgpt-pro-500', 'google-pro', 'google-ultra-5x', 'google-ultra-20x', 'glm-lite', 'glm-pro', 'glm-max', 'step-plus', 'step-pro', 'step-max', 'minimax-go', 'minimax-explore', 'minimax-build', 'minimax-scale', 'kimi-go', 'kimi-plus', 'kimi-pro', 'kimi-max', 'kimi-ultra']);
export const WINDOWS = ['5h', 'week', 'month'];
export const MIN_SAMPLES = 5, MIN_WEEK = 3, MIN_SPAN = 10;
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** 用掉的百分比至少 10 个点，否则界面取整带来的误差太大。 */
export function sample(x) {
  if (!x || !PLANS.has(x.plan) || !WINDOWS.includes(x.window) || !num(x.from, 0, 100) || !num(x.to, 0, 100) || !num(x.usd, 0.1, 20000) || x.to - x.from < MIN_SPAN) return null;
  return { plan: x.plan, window: x.window, total: Math.round(x.usd / (x.to - x.from) * 1e4) / 100 };
}
const quantile = (l, p) => { const a = [...l].sort((x, y) => x - y), i = (a.length - 1) * p, k = Math.floor(i); return Math.round((a[k] + (a[Math.min(k + 1, a.length - 1)] - a[k]) * (i - k)) * 100) / 100; };

export function summarize(rows, now) {
  const out = {};
  for (const r of rows) ((out[r.plan] ||= {})[r.win] ||= []).push(r);
  for (const wins of Object.values(out)) for (const [w, list] of Object.entries(wins)) {
    const near = list.filter((r) => r.t > now - 30 * 86400).map((r) => r.total);
    wins[w] = { n: near.length, ...(near.length >= MIN_SAMPLES ? { median: quantile(near, 0.5), p25: quantile(near, 0.25), p75: quantile(near, 0.75) } : {}),
      weeks: Array.from({ length: 26 }, (_, i) => { const end = now - (25 - i) * 604800, l = list.filter((r) => r.t <= end && r.t > end - 604800).map((r) => r.total); return { t: end, n: l.length, v: l.length >= MIN_WEEK ? quantile(l, 0.5) : null }; }) };
  }
  return out;
}
