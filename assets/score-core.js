/* One scoring implementation for Node and the static site. No network or DOM. */
(function (root, create) {
  const api = create();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GouziScore = api;
})(globalThis, () => {
  'use strict';
  const developer = Object.freeze({ coding: 28, agent: 24, reasoning: 20, webdev: 14, antiHallucination: 14 });
  const keys = Object.freeze(Object.keys(developer));
  const equal = Object.freeze(Object.fromEntries(keys.map(k => [k, 20])));
  const validScore = x => Number.isFinite(x) && x >= 0 && x <= 100;
  const total = xs => xs.reduce((s, x) => s + x, 0);
  const round = (x, n) => Math.round(x * 10 ** n) / 10 ** n;
  function weights(w) {
    if (!w || Object.keys(w).length !== keys.length || !keys.every(k => validScore(w[k]))) throw new RangeError('权重范围应为 0–100');
    const sum = total(keys.map(k => w[k]));
    if (!sum) throw new RangeError('至少保留一个正权重');
    return Object.fromEntries(keys.map(k => [k, w[k] / sum]));
  }
  function composite(scores, price, w = developer) {
    const normalized = weights(w);
    const axes = Object.fromEntries(keys.map(k => [k, validScore(scores?.[k]) ? scores[k] : null]));
    const missing = keys.filter(k => axes[k] === null);
    if (missing.length) return { scores: { overall: null, ...axes, value: null }, algo: null, missing };
    const mean = total(keys.map(k => axes[k])) / keys.length;
    const sd = Math.sqrt(total(keys.map(k => (axes[k] - mean) ** 2)) / keys.length);
    // Stabilize machine-level noise for ties. Only displayed scores use 1 decimal.
    const base = round(total(keys.map(k => axes[k] * normalized[k])), 12);
    const value = Number.isFinite(price) && price > 0
      ? Math.max(0, Math.min(100, base - 6.8 * Math.log10(Math.max(0.08, price)) + 4.5)) : null;
    return {
      scores: { overall: round(base, 1), ...axes, value: value === null ? null : round(value, 1) },
      algo: { weightedBase: base, stdDev: round(sd, 2), valueRaw: value === null ? null : round(value, 10) },
      missing,
    };
  }
  function metric(m, key) {
    if (!m.evaluated) return null;
    if (key === 'overall') return m.algo?.weightedBase ?? m.scores.overall;
    if (key === 'value') return m.algo?.valueRaw ?? m.scores.value;
    return m.scores[key];
  }
  function pareto(models, key = 'overall') {
    const ids = new Set();
    const sorted = models.filter(m => m.blendedUsd > 0 && Number.isFinite(metric(m, key)))
      .sort((a, b) => a.blendedUsd - b.blendedUsd || metric(b, key) - metric(a, key));
    let best = -Infinity, cost = -1;
    for (const m of sorted) {
      const v = metric(m, key);
      if (v > best || (v === best && cost === m.blendedUsd)) {
        ids.add(m.id);
        best = v;
        cost = m.blendedUsd;
      }
    }
    return ids;
  }
  function recalculate(models, w = developer) {
    weights(w);
    const next = models.map(m => {
      if (!m.evaluated) return { ...m, algo: null, onPareto: false };
      const { scores, algo } = composite(m.scores, m.blendedUsd, w);
      return { ...m, scores, algo, evaluated: !!algo };
    });
    const ids = pareto(next);
    for (const m of next) m.onPareto = ids.has(m.id);
    return next;
  }
  // 名次范围：默认、等权，以及每个维度单独减半或加五成，共 12 种权重下的最好和最差名次。反映权重影响，不是测量误差。
  function rankSpans(models) {
    const list = models.filter(m => m.evaluated), spans = new Map();
    const cases = [developer, equal, ...keys.flatMap(k => [0.5, 1.5].map(f => ({ ...developer, [k]: developer[k] * f })))];
    for (const w of cases) {
      const scored = recalculate(list, w).filter(m => m.evaluated).map(m => [m.id, metric(m, 'overall')]);
      for (const [id, v] of scored) {
        const rank = 1 + scored.filter(x => x[1] > v).length, had = spans.get(id);
        spans.set(id, had ? [Math.min(had[0], rank), Math.max(had[1], rank)] : [rank, rank]);
      }
    }
    return spans;
  }
  /** 通过率的 95% 区间（Wilson），单位为百分点。 */
  function wilson(percent, n) {
    if (!validScore(percent) || !(n > 0)) return null;
    const p = percent / 100, z = 1.96, d = 1 + z * z / n, mid = (p + z * z / (2 * n)) / d, half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
    return [round((mid - half) * 100, 1), round((mid + half) * 100, 1)];
  }
  return Object.freeze({ developer, equal, keys, weights, composite, metric, pareto, recalculate, rankSpans, wilson });
});
