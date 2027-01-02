/** 订阅额度页：官方价格与限额、变化记录、匿名实测额度。没有来源的数字不显示。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.start(root.GouziShell);
})(globalThis, () => {
  'use strict';
  const WIN = { '5h': '每 5 小时', week: '每周', month: '每月' };
  const WATCH = { same: '官网文字未变', changed: '官网有改动，待核实', unreachable: '官网这次没打开', unsupported: '需要人工核对' };

  /** 同样的钱，额度是同平台入门档的几倍。缺价格或缺倍数时返回 null。 */
  function value(plan, plans) {
    const list = plans.filter((p) => p.platform === plan.platform && p.price && p.units), base = list[0];
    if (!base || list.length < 2 || !plan.price || !plan.units || plan.currency !== base.currency) return null;
    return (plan.units / plan.price) / (base.units / base.price);
  }
  const usd = (p, fx) => p.price === null ? null : p.currency === 'CNY' ? p.price / fx : p.price;
  /** 预算按美元比较。没有价格的套餐只在不限预算时出现。 */
  function pick(data, { region, max }, fx) {
    const ok = new Set(data.platforms.filter((p) => region === 'all' || p.region === region).map((p) => p.id));
    return data.plans.filter((p) => ok.has(p.platform) && (!max || (p.price !== null && usd(p, fx) <= max)));
  }
  /** 走势折线：样本不足的周断开，不连线。 */
  function path(weeks, w, h) {
    const vals = weeks.map((x) => x.v).filter((v) => v !== null), top = Math.max(...vals) * 1.15;
    let d = '', pen = false;
    const dots = [];
    weeks.forEach((x, i) => {
      if (x.v === null) { pen = false; return; }
      const px = Math.round(i / (weeks.length - 1) * w * 10) / 10, py = Math.round((1 - x.v / top) * h * 10) / 10;
      d += (pen ? 'L' : 'M') + px + ' ' + py; pen = true; dots.push([px, py, x]);
    });
    return { d, dots, top };
  }

  async function start(S) {
    const el = (id) => document.getElementById(id); if (!S || !el('sbPlans')) return;
    const { esc } = S, get = (u) => fetch(u).then((r) => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); });
    const q = new URLSearchParams(location.search), view = { region: ['global', 'cn'].includes(q.get('region')) ? q.get('region') : 'all', max: Number(q.get('max')) > 0 ? Number(q.get('max')) : 0 };
    let data, watch = { pages: {} }, real = { plans: {}, enabled: null };
    const live = S.loadData().catch(() => null);
    try { data = await get('/data/subscriptions.json'); } catch (e) { el('sbPlans').innerHTML = `<p class="sb-empty" role="alert">套餐数据没有读到（${esc(e.message)}），请刷新页面重试。</p>`; return; }
    const fx = () => S.store.fx || 7.2, src = (id) => data.sources[id], day = (t) => String(t || '').slice(0, 10);
    const sum = (v) => '$' + (v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(v >= 10 ? 1 : 2));
    const price = (p) => p.price === null ? '未查到' : (p.currency === 'CNY' ? '¥' : '$') + p.price;
    const approx = (p) => p.price === null || p.currency === S.store.currency ? '' : `约 ${S.store.currency === 'CNY' ? '¥' + Math.round(p.price * fx()) : '$' + (p.price / fx()).toFixed(1)}`;

    const measured = (p) => {
      const wins = real.plans[p.id] || {}, hit = ['week', '5h', 'month'].find((w) => wins[w]?.median);
      if (hit) return `<b>${sum(wins[hit].median)}</b><small>${WIN[hit]}，${wins[hit].n} 份的中位数</small>`;
      const n = Math.max(0, ...Object.values(wins).map((w) => w.n));
      return `<small>${real.enabled === false ? '实测暂未开放' : n ? `已有 ${n} 份，满 5 份显示` : '还没有样本'}</small>`;
    };
    function drawPlans() {
      const list = pick(data, view, fx()), best = Math.max(1, ...data.plans.map((p) => value(p, data.plans) || 0));
      el('sbCount').textContent = `${list.length} 个套餐`;
      el('sbPlans').innerHTML = data.platforms.map((pf) => {
        const mine = list.filter((p) => p.platform === pf.id); if (!mine.length) return '';
        const s = src(mine[0].source), st = watch.pages[mine[0].source];
        return `<section class="sb-plat"><header><h3>${S.vendorMiniSvg(pf.vendor, 20)}${esc(pf.name)}</h3><p><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>${st ? `<span class="sb-watch is-${esc(st.status)}">${WATCH[st.status] || ''} · ${day(st.checkedAt)}</span>` : ''}</p></header>
          <table><thead><tr><th scope="col">套餐</th><th scope="col">月费</th><th scope="col">官方限额</th><th scope="col">同样的钱能买多少</th><th scope="col">实测总额度</th></tr></thead><tbody>${mine.map((p) => {
            const v = value(p, data.plans);
            return `<tr><th scope="row">${esc(p.name)}</th><td data-k="月费"><b>${price(p)}</b><small>${approx(p)}${p.basis === 'thirdparty' ? ` <a href="${esc(p.priceSource)}" target="_blank" rel="noopener">第三方价格</a>` : ''}</small></td><td data-k="官方限额"><span>${esc(p.limit)}</span><small>限额周期：${esc(p.window)}</small></td>
              <td data-k="同样的钱能买多少">${v === null ? '<small>官方信息不足，无法比较</small>' : `<b>${v.toFixed(v < 1.05 ? 1 : 2)} 倍</b><i class="sb-bar"><i style="width:${Math.round(v / best * 100)}%"></i></i>`}</td><td data-k="实测总额度">${measured(p)}</td></tr>`;
          }).join('')}</tbody></table>${pf.unit ? `<p class="sb-unit">${esc(pf.unit)}。倍数只能在这一家内部比较。</p>` : ''}</section>`;
      }).join('') || '<p class="sb-empty">这个预算内没有查到价格的套餐。<button type="button" class="md-btn sm" id="sbReset">清除条件</button></p>';
    }
    function drawChanges() {
      const today = new Date().toISOString().slice(0, 10), names = Object.fromEntries(data.platforms.map((p) => [p.id, p.name]));
      const auto = Object.entries(watch.pages).filter(([, p]) => p.status === 'changed').map(([id, p]) => ({ date: day(p.since), platform: data.plans.find((x) => x.source === id)?.platform, text: `官网页面上「${(p.missing || []).join('」「')}」不见了，价格或限额可能已经调整，本站正在核实。`, source: id, open: true }));
      el('sbChanges').innerHTML = [...auto, ...data.changes].sort((a, b) => b.date.localeCompare(a.date)).map((c) => `<li><time datetime="${c.date}">${c.date}</time><div><strong>${esc(names[c.platform] || '')}</strong>${c.open ? '<em class="is-open">待核实</em>' : c.date > today ? '<em>即将生效</em>' : c.found ? '<em>发现日期</em>' : ''}<p>${esc(c.text)}</p><a href="${esc(src(c.source).url)}" target="_blank" rel="noopener">${esc(src(c.source).name)}</a></div></li>`).join('');
    }
    function drawTrend() {
      const id = el('sbTrendPlan').value, w = el('sbTrendWin').value, r = real.plans[id]?.[w], weeks = r?.weeks || [], host = el('sbTrend');
      if (weeks.filter((x) => x.v !== null).length < 2) { host.innerHTML = `<p class="sb-empty">${real.enabled === false ? '实测统计暂未开放。' : `这个套餐${WIN[w]}的样本还不够画走势，近 30 天有 ${r?.n || 0} 份。同一周满 3 份才会出现一个点。`}</p>`; return; }
      const W = 600, H = 170, { d, dots, top } = path(weeks, W, H), date = (t) => new Date(t * 1000).toISOString().slice(5, 10);
      host.innerHTML = `<svg viewBox="-46 -12 ${W + 62} ${H + 40}" role="img" aria-label="近 26 周实测额度中位数，最近一次 ${sum(dots.at(-1)[2].v)}">${[0, .5, 1].map((k) => `<line x1="0" x2="${W}" y1="${H * (1 - k)}" y2="${H * (1 - k)}"/><text x="-8" y="${H * (1 - k) + 4}" text-anchor="end">${sum(top * k)}</text>`).join('')}<path d="${d}"/>${dots.map(([x, y, p]) => `<circle cx="${x}" cy="${y}" r="4"><title>${date(p.t)} 前一周：${sum(p.v)}，${p.n} 份</title></circle>`).join('')}<text x="0" y="${H + 22}">${date(weeks[0].t)}</text><text x="${W}" y="${H + 22}" text-anchor="end">${date(weeks.at(-1).t)}</text></svg>`;
    }
    const options = data.platforms.map((pf) => `<optgroup label="${esc(pf.name)}">${data.plans.filter((p) => p.platform === pf.id).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</optgroup>`).join('');
    el('sbTrendPlan').innerHTML = el('sbPlan').innerHTML = options;
    el('sbTrendPlan').value = el('sbPlan').value = 'claude-max-5x';
    el('sbMax').value = view.max || '';
    const marks = () => document.querySelectorAll('[data-region]').forEach((b) => { const on = b.dataset.region === view.region; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on); });
    const draw = () => { marks(); drawPlans(); drawChanges(); drawTrend(); };
    const save = () => { const p = new URLSearchParams(); if (view.region !== 'all') p.set('region', view.region); if (view.max) p.set('max', view.max); history.replaceState(null, '', location.pathname + (p.size ? '?' + p : '') + location.hash); marks(); drawPlans(); };
    el('sbVerified').textContent = `价格与限额最近一次人工核对：${data.verifiedAt}`;
    draw();

    document.querySelectorAll('[data-region]').forEach((b) => b.addEventListener('click', () => { view.region = b.dataset.region; save(); }));
    el('sbMax').addEventListener('input', (e) => { view.max = Math.max(0, Number(e.target.value) || 0); save(); });
    el('sbPlans').addEventListener('click', (e) => { if (e.target.id === 'sbReset') { view.region = 'all'; view.max = 0; el('sbMax').value = ''; save(); } });
    ['sbTrendPlan', 'sbTrendWin'].forEach((id) => el(id).addEventListener('change', drawTrend));
    const input = () => ({ plan: el('sbPlan').value, window: el('sbWin').value, from: Number(el('sbFrom').value), to: Number(el('sbTo').value), usd: Number(el('sbUsd').value) });
    const guess = () => { const x = input(), ok = x.to - x.from >= 10 && x.usd > 0; el('sbGuess').textContent = ok ? `推算${WIN[x.window]}总额度约 ${sum(x.usd / (x.to - x.from) * 100)}` : ''; return ok; };
    el('sbForm').addEventListener('input', guess);
    el('sbForm').addEventListener('submit', async (e) => {
      e.preventDefault(); const msg = el('sbMsg'), btn = el('sbSend');
      if (!guess()) { msg.textContent = '用量至少要涨 10 个百分点，花费要大于 0，否则误差太大。'; return; }
      btn.disabled = true; msg.textContent = '正在提交…';
      try {
        const r = await fetch('/api/quota', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input()) }), j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw Error(j.error || '服务器暂时没有收下，请稍后再试。');
        msg.textContent = j.enabled === false ? '实测统计暂未开放，这份没有保存。' : j.counted ? '已收到，谢谢。汇总最多 5 分钟后更新。' : '这个套餐今天已经提交过，明天可以再交一份。';
      } catch (err) { msg.textContent = err instanceof TypeError ? '网络断了，没有提交成功。' : err.message; } finally { btn.disabled = false; }
    });
    el('sbPoster').addEventListener('click', () => {
      const rows = data.plans.map((p) => [value(p, data.plans), p]).filter(([v, p]) => v && v > 1.01 && p.price).sort((a, b) => b[0] - a[0]).slice(0, 6), top = rows[0]?.[0] || 1;
      window.GouziPoster?.open({ filename: 'subscriptions', badge: 'GouziKit 订阅额度参考', title: '升档以后，同样的钱多买多少额度', subtitle: '以各家入门档为 1 倍，按公开价格和限额计算，不同平台之间不能互相比较', rows: rows.map(([v, p], i) => ({ rank: '0' + (i + 1), label: `${p.name}（${price(p)}）`, sub: p.limit, pct: Math.round(v / top * 100), value: v.toFixed(2) + ' 倍' })), footerNote: `${data.verifiedAt} 核对，来源见 https://gouzikit.com/subscriptions/` });
    });
    S.onUpdate((evt) => { if (evt === 'currency') drawPlans(); });
    const [w, r] = await Promise.all([get('/data/quota-watch.json').catch(() => null), get('/api/quota').catch(() => null), live]);
    if (w) watch = w; if (r?.ok) real = r; draw(); S.refreshLiveStatus();
  }
  return { value, pick, path, start };
});
