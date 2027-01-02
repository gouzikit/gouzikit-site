/** 订阅额度换算：把官方积分规则和有出处的实测，换成某个套餐用某个模型时的 API 价值和 Token 数。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GouziQuota = api;
})(globalThis, () => {
  'use strict';
  const WEEKS = 365.25 / 12 / 7;
  // 国产平台没有自己的编程用量构成，借用 Codex 的测试任务
  const MIX = { in: .158, cached: .793, write: 0, out: .049 };
  const sumShare = (s, p) => s.in * p[0] + s.cached * p[1] + s.write * 2 * p[0] + s.out * p[2];

  /** 只改缓存命中率，其余各类 Token 保持原来的相对比例。 */
  function shareAt(s, cached) {
    if (typeof cached !== 'number') return s;
    const c = Math.min(.99, cached), k = (1 - c) / (1 - s.cached); return { in: s.in * k, cached: c, write: s.write * k, out: s.out * k };
  }

  const tier = (id) => id.match(/opus|sonnet|haiku|fable|astra|sol|terra|luna|neon|carbon|hydrogen/)?.[0];
  /** 某套餐能查到的全部换算。排在最前的是官方规则，其次是开放授权的实测，再次是引用。 */
  function all(plan, data, auto, prices) {
    const pf = data.platforms.find((p) => p.id === plan.platform), list = [], mine = auto.filter((r) => r.share && data.plans.find((p) => p.id === r.plan)?.platform === pf.id), base = (m) => (mine.find((r) => tier(r.model) === tier(m)) || mine[0])?.share || MIX;
    for (const rule of Object.values(data.rates).filter((r) => r.platform === pf.id)) for (const [model, m] of Object.entries(rule.models)) {
      const credits = rule.credits[plan.id]; if (credits) list.push({ kind: 'official', source: rule.source, model, name: m.name, rule, rate: m.rate, price: m.price, credits, per: rule.per, share: MIX, note: [rule.peakNote, m.note].filter(Boolean).join('') });
    }
    for (const r of [...auto.map((r) => ({ ...r, kind: 'auto' })), ...data.refs.map((r) => ({ ...r, kind: 'quote' }))]) {
      const home = data.plans.find((p) => p.id === r.plan); if (home?.platform !== pf.id) continue;
      const scale = pf.only?.[r.model] || pf.scale || {}, k = r.plan === plan.id ? 1 : r.exact ? 0 : (scale[plan.id] || 0) / (scale[r.plan] || Infinity); if (!(k > 0)) continue;
      const price = data.prices[r.model] || prices[r.model]; if (r.model !== 'mixed' && !price) continue;
      list.push({ ...r, per: r.per || 'week', usd: r.usd * k, tokens: r.tokens ? r.tokens * k : null, scaled: k !== 1, share: r.share || base(r.model), price, note: [r.note, pf.notes?.[r.model]].filter(Boolean).join('') });
    }
    return list;
  }

  /** 换成每周和每月的美元与 Token。官方规则给出高峰到低谷的范围，实测给出误差范围。 */
  function convert(ref, cached, fx) {
    const share = shareAt(ref.share, cached), week = (v) => ref.per === 'week' ? v : v / WEEKS; let usd, tokens, lo, hi;
    if (ref.kind === 'official') {
      // rate 是高峰时段的扣减系数，unit 是一份积分对应的系数总量
      tokens = ref.credits * ref.rule.unit / sumShare(share, ref.rate); usd = tokens * sumShare(share, ref.price) / 1e6 / (ref.rule.currency === 'CNY' ? fx : 1); lo = 1; hi = ref.rule.offPeak;
    } else {
      usd = ref.usd; if (ref.price) tokens = ref.tokens ? ref.tokens * sumShare(ref.share, ref.price) / sumShare(share, ref.price) : usd * 1e6 / sumShare(share, ref.price);
      lo = ref.err ? 1 / (1 + ref.err) : 1; hi = ref.atLeast ? 1 : ref.err ? 1 / (1 - ref.err) : 1;
    }
    const w = { usd: week(usd), tokens: tokens ? week(tokens) : null };
    return { week: w, month: { usd: w.usd * WEEKS, tokens: w.tokens && w.tokens * WEEKS }, lo, hi, share };
  }
  /** 这个平台能切换的模型，按先后去重。 */
  function models(plans, data, auto, prices) { const out = new Map(); for (const p of plans) for (const r of all(p, data, auto, prices)) if (r.model !== 'mixed' && !out.has(r.model)) out.set(r.model, r.name); return out; }
  const best = (plan, model, data, auto, prices) => all(plan, data, auto, prices).filter((r) => r.model === model);
  return { all, best, convert, models, shareAt, WEEKS };
});
