/** 实际花费页：用 Artificial Analysis 实测的每题费用比较模型，已含思考 Token。没有实测数据的模型不列出。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.start(root.GouziShell);
})(globalThis, () => {
  'use strict';
  /** 没有别的模型「更便宜且分数不低」，就在前沿上。按花费升序返回 id。 */
  function frontier(rows) {
    const out = []; let best = -Infinity;
    for (const r of [...rows].sort((a, b) => a.taskUsd - b.taskUsd || b.score - a.score)) if (r.score > best) { out.push(r.id); best = r.score; }
    return out;
  }
  const rowsOf = (models) => models.filter((m) => m.taskUsd > 0 && Number.isFinite(m.scores?.overall)).map((m) => ({ id: m.id, name: m.name, vendor: m.vendor, region: m.region, open: m.openWeight, out: m.priceOutUsd, taskUsd: m.taskUsd, speed: m.speedTokSec, ttft: m.ttftSec, score: m.scores.overall, from: m.perfFrom }));

  async function start(S) {
    const el = (id) => document.getElementById(id); if (!S || !el('efRows')) return;
    const { esc } = S; let all = [], scope = 'all', sort = 'taskUsd', dir = 1, view = 'table', full = false;
    const money = (usd) => { if (!(usd >= 0) || usd === null) return '—'; const cny = S.store.currency === 'CNY', v = usd * (cny ? S.store.fx : 1); return (cny ? '¥' : '$') + (v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(v < .1 ? 4 : 2)); };
    try { all = rowsOf((await S.loadData()).models); } catch { el('efNote').textContent = '数据没有读到，请刷新页面重试。'; return; }
    S.refreshLiveStatus();
    if (all.length < 2) { el('efNote').textContent = '实测花费暂时没有读到，等下一次同步后再来看。'; el('efTable').hidden = true; return; }
    const pick = () => all.filter((r) => scope === 'all' || (scope === 'open' ? r.open : r.region === scope));
    function scatter(list, edge) {
      const W = 920, H = 430, L = 52, R = 26, T = 22, B = 46, xs = list.map((r) => Math.log10(r.taskUsd)), x0 = Math.min(...xs) - .12, x1 = Math.max(...xs) + .12, ys = list.map((r) => r.score), y0 = Math.floor(Math.min(...ys) - 2), y1 = Math.ceil(Math.max(...ys) + 2);
      const X = (v) => L + (Math.log10(v) - x0) / (x1 - x0) * (W - L - R), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B), ticks = [.001, .003, .01, .03, .1, .3, 1, 3, 10, 30, 100].filter((v) => Math.log10(v) > x0 && Math.log10(v) < x1), line = edge.map((id) => list.find((r) => r.id === id));
      // 名字先放右侧，再试左侧；要避开所有点、已经放好的名字和画布边缘，都放不下就不标（悬停仍能看到）。
      const placed = list.map((r) => [X(r.taskUsd) - 6, Y(r.score) - 6, 12, 12]);
      const hit = (b) => b[0] < L || b[0] + b[2] > W || b[1] < 0 || placed.some((p) => b[0] < p[0] + p[2] && p[0] < b[0] + b[2] && b[1] < p[1] + p[3] && p[1] < b[1] + b[3]);
      const tag = (r) => {
        const w = r.name.length * 7.6, x = X(r.taskUsd), y = Y(r.score);
        for (const [side, dy] of [[1, 4], [-1, 4], [1, -9], [-1, -9], [1, 18], [-1, 18], [-1, -24], [1, 32]]) {
          const b = [side > 0 ? x + 10 : x - 10 - w, y + dy - 11, w, 14];
          if (!hit(b)) { placed.push(b); return `<text class="nm" x="${(x + side * 10).toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${side > 0 ? 'start' : 'end'}">${esc(r.name)}</text>`; }
        }
        return '';
      };
      return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="每题花费与综合分散点图，越靠左上越划算">${[0, 1, 2, 3].map((k) => { const v = y0 + (y1 - y0) * k / 3; return `<path class="gd" d="M${L} ${Y(v).toFixed(1)}H${W - R}"/><text x="${L - 9}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${v.toFixed(0)}</text>`; }).join('')}${ticks.map((v) => `<text x="${X(v).toFixed(1)}" y="${H - 24}" text-anchor="middle">${money(v)}</text>`).join('')}<text x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">每题花费（每格约 3 倍）</text><path class="fr" d="M${line.map((r) => X(r.taskUsd).toFixed(1) + ' ' + Y(r.score).toFixed(1)).join('L')}"/>${list.map((r) => `<a href="/model/?id=${encodeURIComponent(r.id)}"><circle class="${edge.includes(r.id) ? 'on' : ''}" cx="${X(r.taskUsd).toFixed(1)}" cy="${Y(r.score).toFixed(1)}" r="5.5"><title>${esc(r.name)}：每题 ${money(r.taskUsd)}，综合 ${r.score.toFixed(1)}</title></circle></a>`).join('')}${line.map(tag).join('')}</svg>`;
    }
    function draw() {
      const list = pick().sort((a, b) => ((a[sort] ?? Infinity) - (b[sort] ?? Infinity)) * dir || b.score - a.score), edge = frontier(list), max = Math.max(...list.map((r) => r.taskUsd), 0), show = full ? list : list.slice(0, 15);
      el('efTable').hidden = view !== 'table'; el('efPlot').hidden = view !== 'plot';
      document.querySelectorAll('#efTable [data-sort]').forEach((b) => { const on = b.dataset.sort === sort; b.closest('th').setAttribute('aria-sort', on ? (dir > 0 ? 'ascending' : 'descending') : 'none'); b.querySelector('i').textContent = on ? (dir > 0 ? '↑' : '↓') : '↕'; });
      el('efRows').innerHTML = show.map((r) => `<tr><th scope="row"><a href="/model/?id=${encodeURIComponent(r.id)}">${S.vendorIconHtml(r.vendor, 30)}<span>${esc(r.name)}<small>${esc(r.vendor)}${edge.includes(r.id) ? ' · <em>同价位最强</em>' : ''}</small></span></a></th><td><b>${money(r.taskUsd)}</b><i class="ef-bar"><i style="width:${Math.max(2, r.taskUsd / max * 100).toFixed(1)}%"></i></i></td><td>${money(r.out)}</td><td>${r.score.toFixed(1)}</td><td>${r.speed ? Math.round(r.speed) + ' tok/s' : '—'}</td><td>${Number.isFinite(r.ttft) ? r.ttft.toFixed(1) + ' 秒' : '—'}</td></tr>`).join('');
      el('efMore').hidden = list.length <= 15; el('efMore').textContent = full ? '只看前 15 款' : `展开全部 ${list.length} 款`;
      if (view === 'plot') el('efPlot').innerHTML = list.length > 1 ? scatter(list, edge) : '<p class="ef-none">这个范围内的模型太少，画不出图。</p>';
      const a = all.find((r) => r.id === el('efA').value), b = all.find((r) => r.id === el('efB').value), n = Math.max(0, Number(el('efN').value) || 0), [lo, hi] = a.taskUsd <= b.taskUsd ? [a, b] : [b, a];
      el('efOut').innerHTML = `<p>${esc(a.name)}<strong>${money(a.taskUsd * n)}</strong></p><p>${esc(b.name)}<strong>${money(b.taskUsd * n)}</strong></p><p class="ef-say">${a.id === b.id ? '请选两个不同的模型。' : `${esc(hi.name)} 的花费是 ${esc(lo.name)} 的 ${(hi.taskUsd / lo.taskUsd).toFixed(1)} 倍，综合分${hi.score >= lo.score ? '高' : '低'} ${Math.abs(hi.score - lo.score).toFixed(1)} 分。`}</p>`;
    }
    el('efA').innerHTML = el('efB').innerHTML = [...all].sort((a, b) => b.score - a.score).map((r) => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
    const top = [...all].sort((a, b) => b.score - a.score); el('efA').value = top[0].id; el('efB').value = (top.find((r) => r.taskUsd < top[0].taskUsd / 3) || top[1]).id;
    el('efNote').innerHTML = `共 ${all.length} 款有实测花费。数据来自 <a class="text-link" href="https://artificialanalysis.ai/" target="_blank" rel="noopener">Artificial Analysis</a>，是它跑完整套智能指数测试后平均到每道题的费用，思考 Token 已算在内。同一模型有多个思考档位时，取得分最高的一档，所以「出字前等待」包含思考时间。`;
    draw();
    const group = (attr, set) => document.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener('click', () => { document.querySelectorAll(`[${attr}]`).forEach((x) => { const on = x === b; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on); }); set(b.getAttribute(attr)); draw(); }));
    group('data-scope', (v) => { scope = v; }); group('data-view', (v) => { view = v; });
    document.querySelectorAll('#efTable [data-sort]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.sort; if (sort === k) dir = -dir; else { sort = k; dir = ['score', 'speed'].includes(k) ? -1 : 1; } draw(); }));
    el('efMore').addEventListener('click', () => { full = !full; draw(); }); ['efA', 'efB', 'efN'].forEach((id) => el(id).addEventListener('input', draw));
    S.onUpdate((e) => { if (e === 'currency') draw(); });
  }
  return { frontier, rowsOf, start };
});
