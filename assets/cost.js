/** API 月费计算：按调用量算出各模型每月花费。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.start(root.GouziShell);
})(globalThis, () => {
  'use strict';
  /** 返回每月美元。没有公布缓存价时，缓存部分按普通输入价计算。 */
  function monthly(m, { calls, input, output, cached }) {
    if (!Number.isFinite(m.priceInUsd) || !Number.isFinite(m.priceOutUsd)) return null;
    const n = calls * 30 / 1e6, hit = Math.min(100, Math.max(0, cached)) / 100, cache = Number.isFinite(m.priceCacheUsd) ? m.priceCacheUsd : m.priceInUsd;
    return n * (input * (1 - hit) * m.priceInUsd + input * hit * cache + output * m.priceOutUsd);
  }
  const PRESETS = [['客服问答', 2000, 1500, 300, 50], ['写代码', 300, 30000, 2000, 80], ['长文总结', 200, 20000, 1000, 0], ['批量分类', 20000, 500, 20, 30]];
  async function start(S) {
    const host = document.getElementById('apiCost'); if (!S || !host) return;
    const { esc } = S, el = (id) => document.getElementById(id), FIELDS = [['calls', '每天请求数', 1e7], ['input', '每次输入 Token', 2e6], ['output', '每次输出 Token', 2e5], ['cached', '缓存命中 %', 100]];
    let models = [], scope = 'rated', fx = 7.2; const use = { calls: 300, input: 30000, output: 2000, cached: 80 };
    const money = (usd) => { const v = S.store.currency === 'CNY' ? usd * fx : usd, s = S.store.currency === 'CNY' ? '¥' : '$'; return s + (v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2)); };
    el('costPresets').innerHTML = PRESETS.map(([n], i) => `<button type="button" class="md-btn sm" data-p="${i}">${n}</button>`).join('');
    el('costFields').innerHTML = FIELDS.map(([k, n, max]) => `<label><span>${n}</span><input class="md-input" type="number" inputmode="numeric" min="0" max="${max}" id="cost-${k}" value="${use[k]}"></label>`).join('');
    function draw() {
      const list = models.filter((m) => scope === 'all' || (scope === 'cn' ? m.region === 'cn' : m.evaluated)).map((m) => [monthly(m, use), m]).filter((x) => x[0] !== null && x[0] > 0).sort((a, b) => a[0] - b[0]), top = list.slice(0, 15), max = Math.max(...top.map((x) => x[0]), 1e-9);
      el('costRows').innerHTML = top.map(([v, m]) => `<li><div><strong><a href="/model/?id=${encodeURIComponent(m.id)}">${esc(m.name)}</a></strong><small>${esc(m.vendor)}${use.cached > 0 && !Number.isFinite(m.priceCacheUsd) ? ' · 未公布缓存价' : ''}</small></div><i><b style="width:${Math.max(1, v / max * 100)}%"></b></i><span>${money(v)}</span></li>`).join('') || '<li>没有符合条件的模型。</li>';
      el('costNote').textContent = `每月 30 天，约输入 ${(use.calls * use.input * 30 / 1e6).toLocaleString('zh-CN', { maximumFractionDigits: 1 })}M、输出 ${(use.calls * use.output * 30 / 1e6).toLocaleString('zh-CN', { maximumFractionDigits: 1 })}M Token。从低到高列出前 ${top.length} 款，共 ${list.length} 款。推理模型的思考 Token 也算输出，请一并填入。`;
    }
    el('costFields').addEventListener('input', () => { for (const [k, , max] of FIELDS) { const v = Number(el('cost-' + k).value); use[k] = Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0; } draw(); });
    el('costPresets').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (!b) return; const p = PRESETS[b.dataset.p]; FIELDS.forEach(([k], i) => { use[k] = p[i + 1]; el('cost-' + k).value = p[i + 1]; }); draw(); });
    el('costScope').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; scope = b.dataset.v; el('costScope').querySelectorAll('button').forEach((x) => { x.classList.toggle('is-active', x === b); x.setAttribute('aria-pressed', x === b); }); draw(); });
    try { const d = S.store.data || await fetch('/data/live-data.json').then((r) => r.json()); models = d.models; fx = d.meta.fxUsdToCny || fx; draw(); S.onUpdate?.((kind) => { if (kind !== 'status') draw(); }); } catch { el('costNote').textContent = '价格数据读取失败，请稍后刷新。'; }
  }
  return { start, monthly };
});
