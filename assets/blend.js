/* 参考分融合与自测修正。构建端与浏览器共用，不联网，不碰 DOM。 */
(function (root, create) {
  const api = create();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GouziBlend = api;
})(globalThis, () => {
  'use strict';
  const AXES = Object.freeze(['coding', 'agent', 'reasoning', 'webdev', 'antiHallucination']);
  // 题库分类对应的维度。看图题不属于五维中的任何一维，不计入。
  const AXIS_OF = Object.freeze({ code: 'coding', agent: 'agent', tools: 'agent', chat: 'agent', instruct: 'agent', safety: 'agent', logic: 'reasoning', math: 'reasoning', long: 'reasoning', honest: 'antiHallucination', works: 'webdev' });
  // 难度换算到五维分的刻度：能力等于该分数的模型，答对概率为一半。均为经验设定。
  const LEVEL = Object.freeze({ 1: 45, 2: 62, 3: 78, 4: 90 }), SLOPE = 10;
  // spread：对参考分的信任范围；limit：自测最多改动的分数；solo：没有参考分时至少要有的有效题数
  const RULE = Object.freeze({ spread: 6, limit: 12, solo: 6, soloMean: 72, soloSpread: 12, attempts: 5, repeat: 2 });
  const finite = Number.isFinite, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), round = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n;
  const slug = (s) => String(s).toLowerCase().split('/').pop().replace(/:free$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /** 用两边都有的型号，把外部分数的均值和离散程度对齐到本站刻度。 */
  function calibrate(pairs) {
    const p = pairs.filter(([a, b]) => finite(a) && finite(b)), n = p.length;
    if (n < 8) return null;
    const mean = (i) => p.reduce((s, x) => s + x[i], 0) / n, a = mean(0), b = mean(1), sd = (i, m) => Math.sqrt(p.reduce((s, x) => s + (x[i] - m) ** 2, 0) / n), u = sd(0, a), v = sd(1, b);
    return u > 0 && v > 0 ? { from: round(a, 4), to: round(b, 4), slope: round(v / u, 6), n } : null;
  }
  const convert = (raw, c) => clamp(c.to + (raw - c.from) * c.slope, 0, 100);

  /** 各来源加权。来源权重合计不足 1 时由档案分补足；没有档案分时，权重至少 0.5 才出分。 */
  function reference(archive, parts) {
    const sum = parts.reduce((s, x) => s + x.weight, 0), rest = finite(archive) ? Math.max(0, 1 - sum) : 0;
    if (!finite(archive) && sum < 0.5) return null;
    return (parts.reduce((s, x) => s + x.value * x.weight, 0) + (rest ? archive * rest : 0)) / (sum + rest);
  }

  /** 同一题只看最近几次，且最多按两题计，避免反复跑同一题把分数推高。 */
  function observe(runs) {
    const tasks = new Map();
    for (const run of [...runs].sort((a, b) => b.at.localeCompare(a.at))) for (const i of run.items) {
      if (!AXIS_OF[i.cat] || !LEVEL[i.level] || !(i.ok >= 0 && i.ok <= 1)) continue;
      const list = tasks.get(i.id) || []; if (!list.length) tasks.set(i.id, list);
      if (list.length < RULE.attempts) list.push(i);
    }
    const out = {};
    for (const list of tasks.values()) {
      const n = list.length, weight = Math.min(n, RULE.repeat), axis = AXIS_OF[list[0].cat];
      (out[axis] ||= []).push({ level: list[0].level, weight, rate: list.reduce((s, x) => s + x.ok, 0) / n });
    }
    return out;
  }

  /** 以参考分为起点，按题目难度和对错求最可能的能力值。题越多，改动越大。 */
  function adjust(base, seen = []) {
    const n = seen.reduce((s, x) => s + x.weight, 0), has = finite(base);
    if (!n || (!has && n < RULE.solo)) return null;
    const mean = has ? base : RULE.soloMean, spread = has ? RULE.spread : RULE.soloSpread;
    const pull = (t) => (mean - t) / spread ** 2 + seen.reduce((s, x) => s + x.weight * (x.rate - 1 / (1 + Math.exp((LEVEL[x.level] - t) / SLOPE))) / SLOPE, 0);
    let lo = 0, hi = 100;
    for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (pull(mid) > 0) lo = mid; else hi = mid; }
    const value = has ? clamp((lo + hi) / 2, base - RULE.limit, base + RULE.limit) : (lo + hi) / 2;
    return { value: clamp(value, 0, 100), shift: has ? round(value - base) : null, n: round(n), pass: round(seen.reduce((s, x) => s + x.weight * x.rate, 0) / n, 3) };
  }

  /** 一个型号的五维结果。sources 为 references.json 的 sources，runs 为该型号的自测记录。 */
  function model(id, archive, sources = {}, runs = []) {
    const key = slug(id), seen = observe(runs), scores = {}, basis = {};
    for (const axis of AXES) {
      const old = finite(archive?.[axis]) ? archive[axis] : null, parts = [];
      for (const [name, src] of Object.entries(sources)) {
        const row = src.rows?.[key], c = src.calibration?.[axis], raw = row?.raw?.[axis];
        if (c && finite(raw)) parts.push({ source: name, raw, value: round(convert(raw, c)), weight: row.weights?.[axis] ?? row.weight ?? 1 });
      }
      const base = reference(old, parts), self = adjust(base, seen[axis]), v = self ? self.value : base;
      scores[axis] = v === null ? null : round(v);
      if (v !== null) basis[axis] = { ref: base === null ? null : round(base), ...(parts.length ? { parts } : {}), ...(self ? { self: { shift: self.shift, n: self.n, pass: self.pass } } : {}) };
    }
    return { scores, basis, complete: AXES.every((a) => scores[a] !== null) };
  }
  return { AXES, AXIS_OF, LEVEL, RULE, slug, calibrate, convert, reference, observe, adjust, model };
});
