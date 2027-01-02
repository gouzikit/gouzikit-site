/** 模型价格变动、上下线记录。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.start(root.GouziShell);
})(globalThis, () => {
  'use strict';
  const DAY = 864e5, local = (t) => new Date(Date.parse(t) + 8 * 36e5).toISOString().slice(0, 10);
  /** 同一型号同一天的多次调价合并为净变化，变回原价的去掉。输入按时间从新到旧。 */
  function daily(events) {
    const out = [], open = new Map();
    for (const e of events) {
      if (e.type !== 'price') { out.push({ ...e, day: local(e.t) }); continue; }
      const key = e.id + local(e.t), had = open.get(key);
      if (had) { had.from = e.from; had.times++; } else { const x = { ...e, day: local(e.t), times: 1 }; open.set(key, x); out.push(x); }
    }
    return out.filter((e) => e.type !== 'price' || e.from.some((v, i) => v !== e.to[i]));
  }
  // 按输入输出 3:1 折算涨跌幅，原价为 0 时不算百分比
  const blend = (p) => (p[0] * 3 + p[1]) / 4, rate = (e) => { const a = blend(e.from), b = blend(e.to); return a > 0 ? (b - a) / a : null; };
  const left = (date, now = Date.now()) => Math.ceil((Date.parse(date + 'T00:00:00Z') - now) / DAY);

  async function start(S) {
    const el = (id) => document.getElementById(id); if (!S || !el('chList')) return;
    const { esc, fmtPrice } = S, link = (e) => `<a href="/model/?id=${encodeURIComponent(e.id)}">${esc(e.name)}</a>`;
    let all = [], ids = new Map(), type = 'all', scope = 'all', query = '', shown = 60;
    const TYPES = [['all', '全部'], ['price', '调价'], ['score', '分数'], ['new', '上架'], ['gone', '移除']], SCOPES = [['all', '全部模型'], ['closed', '闭源'], ['open', '开源'], ['cn', '国产']];
    const switches = () => { for (const [host, list, now] of [['chType', TYPES, type], ['chScope', SCOPES, scope]]) el(host).innerHTML = list.map(([k, n]) => `<button type="button" class="scope-btn ${k === now ? 'is-active' : ''}" aria-pressed="${k === now}" data-v="${k}">${n}</button>`).join(''); };
    const AXES = { coding: '工程', agent: '自主', reasoning: '推理', webdev: '前端', antiHallucination: '抗幻觉' }, WHY = { ref: '参考站更新', src: '参考来源增减', self: '本站自测' }, pt = (v) => v === null ? '未评分' : v.toFixed(1);
    function row(e) {
      const name = ids.has(e.id) ? link(e) : `<span>${esc(e.name)}</span>`, pair = (p) => `${fmtPrice(p[0])} / ${fmtPrice(p[1])}`;
      if (e.type === 'score') {
        const [a] = e.from, [b] = e.to, d = a === null || b === null ? null : Math.round((b - a) * 10) / 10, parts = Object.entries(e.axes || {}).map(([k, v]) => `${AXES[k]} ${pt(v[0])} → ${pt(v[1])}`);
        return `<li><b class="ex-tag">分数</b><div><strong>${ids.has(e.id) ? link(e) : esc(e.name)}</strong><small>${esc([...(e.why || []).map((w) => WHY[w]), ...parts].join(' · '))}</small></div><span class="ex-price"><del>${pt(a)}</del> ${pt(b)}${d ? ` <em class="${d > 0 ? 'down' : 'up'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}</em>` : ''}</span></li>`;
      }
      if (e.type !== 'price') return `<li><b class="ex-tag ${e.type}">${e.type === 'new' ? '上架' : '移除'}</b><div><strong>${name}</strong><small>${esc(e.vendor)}</small></div><span class="ex-price">${e.to?.every(Number.isFinite) ? pair(e.to) : '—'}</span></li>`;
      const r = rate(e), up = r === null ? blend(e.to) > 0 : r > 0;
      return `<li><b class="ex-tag ${up ? 'up' : 'down'}">${up ? '涨价' : '降价'}</b><div><strong>${name}</strong><small>${esc(e.vendor)}${e.times > 1 ? ` · 当天变动 ${e.times} 次` : ''}</small></div><span class="ex-price"><del>${pair(e.from)}</del> ${pair(e.to)}${r === null ? '' : ` <em class="${up ? 'up' : 'down'}">${r > 0 ? '+' : '−'}${Math.abs(r * 100).toFixed(0)}%</em>`}</span></li>`;
    }
    function draw() {
      const q = query.trim().toLowerCase(), list = all.filter((e) => (type === 'all' || e.type === type) && (scope === 'all' || (scope === 'cn' ? e.region === 'cn' : e.open === (scope === 'open'))) && (!q || `${e.name} ${e.vendor}`.toLowerCase().includes(q))), days = new Map();
      for (const e of list.slice(0, shown)) { if (!days.has(e.day)) days.set(e.day, []); days.get(e.day).push(e); }
      el('chList').innerHTML = [...days].map(([d, l]) => `<h3 class="ex-day">${d}</h3><ul class="ex-rows">${l.map(row).join('')}</ul>`).join('') || '<p class="ex-note">没有符合条件的记录。</p>';
      el('chMore').hidden = list.length <= shown;
    }
    switches();
    for (const [host, set] of [['chType', (v) => { type = v; }], ['chScope', (v) => { scope = v; }]]) el(host).addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; set(b.dataset.v); shown = 60; switches(); draw(); el(host).querySelector('.is-active').focus(); });
    el('chSearch').addEventListener('input', (e) => { query = e.target.value; shown = 60; draw(); });
    el('chMore').addEventListener('click', () => { shown += 100; draw(); });
    try {
      const [log, data] = await Promise.all([fetch('/data/changes.json').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }), S.loadData()]);
      ids = new Map(data.models.map((m) => [m.id, m])); all = daily(log.events).map((e) => ({ ...e, open: ids.get(e.id)?.openWeight ?? e.open }));
      el('chNote').textContent = `从 ${local(log.since)} 开始记录，共 ${all.length} 条，最近核对于 ${S.fmtTime(data.meta.syncedAt)}。价格为输入 / 输出，每百万 Token。`;
      const soon = data.models.filter((m) => m.retireDate && left(m.retireDate) >= 0).sort((a, b) => a.retireDate.localeCompare(b.retireDate));
      el('chRetire').hidden = !soon.length;
      el('chRetireList').innerHTML = soon.map((m) => { const n = left(m.retireDate); return `<li class="${n <= 7 ? 'soon' : ''}"><strong>${link(m)}</strong><span>${m.retireDate}</span><small>${n ? `还有 ${n} 天` : '今天'}</small></li>`; }).join('');
      draw(); S.onUpdate?.((kind) => { if (kind !== 'status') draw(); });
    } catch (e) { el('chNote').textContent = `记录读取失败（${e.message}），请稍后刷新。`; }
  }
  return { start, daily, rate, left };
});
