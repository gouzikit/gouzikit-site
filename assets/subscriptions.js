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

  const short = (n) => n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + 'B' : n >= 1e6 ? Math.round(n / 1e6) + 'M' : Math.round(n / 1e3) + 'K';
  // 只留两位有效数字，实测误差本来就有一成左右
  const two = (n) => Number(n.toPrecision(2)), cn = (n) => two(n) >= 1e8 ? two(n) / 1e8 + ' 亿' : (two(n) / 1e4).toLocaleString('en-US') + ' 万';

  async function start(S) {
    const el = (id) => document.getElementById(id); if (!S || !el('sbPlans')) return;
    const { esc } = S, get = (u) => fetch(u).then((r) => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); });
    const q = new URLSearchParams(location.search), view = { region: ['global', 'cn'].includes(q.get('region')) ? q.get('region') : 'all', max: Number(q.get('max')) > 0 ? Number(q.get('max')) : 0 };
    let data, watch = { pages: {} }, real = { plans: {}, enabled: null }, auto = [], prices = {}, names = {};
    const Q = globalThis.GouziQuota, calc = { plan: '', model: {}, cached: null };
    const live = S.loadData().catch(() => null);
    try { data = await get('/data/subscriptions.json'); } catch (e) { el('sbPlans').innerHTML = `<p class="sb-empty" role="alert">套餐数据没有读到（${esc(e.message)}），请刷新页面重试。</p>`; return; }
    const fx = () => S.store.fx || 7.2, src = (id) => data.sources[id], day = (t) => String(t || '').slice(0, 10);
    const sum = (v) => '$' + (v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(v >= 10 ? 1 : 2));
    const price = (p) => p.price === null ? '未查到' : (p.currency === 'CNY' ? '¥' : '$') + p.price;
    const approx = (p) => p.price === null || p.currency === S.store.currency ? '' : `约 ${S.store.currency === 'CNY' ? '¥' + Math.round(p.price * fx()) : '$' + (p.price / fx()).toFixed(1)}`;

    const srcOf = (r) => r.kind === 'official' ? src(r.source) : r.source === 'tokenusage' ? { name: 'tokenusage.dev', url: 'https://tokenusage.dev/method', how: '固定编程任务跑前后读用量表，CC BY 4.0 授权。' } : data.refSources[r.source];
    const round = (v) => v >= 1000 ? Math.round(v / 10) * 10 : v >= 100 ? Math.round(v) : v, span = (v, c, r) => r.kind === 'official' ? `${sum(round(v))}–${sum(round(v * c.hi)).slice(1)}` : sum(round(v));
    const label = (id, name) => name || names[id] || id;
    const modelOf = (p) => calc.model[p.platform] || data.platforms.find((x) => x.id === p.platform).model;
    const refFor = (p) => Q.best(p, modelOf(p), data, auto, prices)[0];
    const modelList = (pf) => [...Q.models(data.plans.filter((p) => p.platform === pf), data, auto, prices)].map(([id, n]) => [id, label(id, n)]);
    const modelSelect = (pf, now) => modelList(pf).map(([id, n]) => `<option value="${esc(id)}"${id === now ? ' selected' : ''}>${esc(n)}</option>`).join('');

    function drawCalc() {
      const p = data.plans.find((x) => x.id === calc.plan), pf = data.platforms.find((x) => x.id === p.platform), id = modelOf(p), list = Q.best(p, id, data, auto, prices), ref = list[0], out = el('sbCalcOut');
      el('sbCalcPlan').value = p.id; el('sbCalcModel').innerHTML = modelSelect(p.platform, id); el('sbCalcModel').disabled = !el('sbCalcModel').options.length;
      if (!ref) { out.innerHTML = `<p class="sb-empty">${esc(p.name)} 用 ${esc(label(id))} 能跑多少，目前没有查到可靠数据。${modelList(p.platform).length > 1 ? '可以换一个模型看看。' : ''}</p>`; el('sbCache').disabled = true; return; }
      el('sbCache').disabled = false; const c = Q.convert(ref, calc.cached, fx()), pct = Math.round(c.share.cached * 100); el('sbCache').value = pct; el('sbCacheOut').textContent = pct + '%' + (calc.cached === null ? '（测试任务的实际值）' : '');
      const weekly = ref.per === 'week', fee = usd(p, fx()), rows = [['缓存命中', c.share.cached, 'c'], ['新输入', c.share.in + c.share.write, 'i'], ['输出', c.share.out, 'o']], main = c[weekly ? 'week' : 'month'];
      const others = [...list.slice(1), ...Q.all(p, data, auto, prices).filter((r) => r.model === 'mixed')];
      const range = ref.kind === 'official' ? '低谷时段用得越多，越接近上限' : ref.atLeast ? '用量表只动了一格，真实值可能更高' : ref.err ? `误差约 ${sum(round(main.usd * c.lo))}–${sum(round(main.usd * c.hi))}` : ref.err === 0 ? '用量表读数误差不到 1%' : '来源没有给出误差';
      out.innerHTML = `<div class="sb-big"><div><span>${weekly ? '每周' : '每月'}额度，折合 API 价格</span><b>${ref.atLeast ? '至少 ' : ''}${span(main.usd, c, ref)}</b><small>${range}</small></div>
        <div><span>${weekly ? '每周' : '每月'}能用的 Token</span><b>${short(main.tokens)}${ref.kind === 'official' ? '–' + short(main.tokens * c.hi) : ''}</b><small>约 ${cn(main.tokens)}${ref.kind === 'official' ? '到 ' + cn(main.tokens * c.hi) : ''}</small></div>
        <div><span>用满一个月，是月费的</span><b>${fee ? `${(c.month.usd / fee).toFixed(c.month.usd / fee < 10 ? 1 : 0)}${ref.kind === 'official' ? '–' + (c.month.usd * c.hi / fee).toFixed(c.month.usd * c.hi / fee < 10 ? 1 : 0) : ''} 倍` : '—'}</b><small>${fee ? `折合 API ${span(c.month.usd, c, ref)}，月费 ${price(p)}` : '没有查到月费'}</small></div></div>
        <div class="sb-mix" role="img" aria-label="${rows.map(([n, v]) => n + ' ' + Math.round(v * 100) + '%').join('，')}">${rows.map(([, v, k]) => `<i class="is-${k}" style="width:${(v * 100).toFixed(1)}%"></i>`).join('')}</div>
        <ul class="sb-mixlist">${rows.map(([n, v, k]) => `<li class="is-${k}">${n} <b>${short(main.tokens * v)}</b></li>`).join('')}</ul>
        ${[ref.note, ref.scaled ? `这一档没有直接测过，由 ${data.plans.find((x) => x.id === ref.plan).name} 的实测按倍数推算。${pf.scaleNote || ''}` : ''].filter(Boolean).map((t) => `<p class="sb-note">${esc(t)}</p>`).join('')}
        <table class="sb-src"><caption>数据来源与对照</caption><thead><tr><th scope="col">来源</th><th scope="col">${weekly ? '每周' : '每月'}折合 API</th><th scope="col">测试日期</th></tr></thead><tbody>${[ref, ...others].map((r) => { const s = srcOf(r), x = Q.convert(r, null, fx()); return `<tr><th scope="row"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>${r === ref ? '<em>上面采用</em>' : ''}${r.model === 'mixed' ? '<em>混合模型</em>' : ''}<small>${esc(s.how || '官方公布的积分扣减规则。')}</small></th><td>${span(x[weekly ? 'week' : 'month'].usd, x, r)}${r.scaled ? '<small>按倍数推算</small>' : ''}</td><td>${r.date || data.verifiedAt}</td></tr>`; }).join('')}</tbody></table>`;
    }

    const measured = (p) => {
      const wins = real.plans[p.id] || {}, hit = ['week', '5h', 'month'].find((w) => wins[w]?.median);
      const own = hit ? `<small>本站用户实测 ${sum(wins[hit].median)}，${WIN[hit]}，${wins[hit].n} 份的中位数</small>` : '';
      const ref = refFor(p); if (!ref) return own || '<small>没有查到可靠数据</small>';
      const c = Q.convert(ref, calc.cached, fx()), per = ref.per === 'month' ? 'month' : 'week';
      return `<b>${ref.atLeast ? '至少 ' : ''}${span(c[per].usd, c, ref)}</b><small>${WIN[per]}，约 ${cn(c[per].tokens)}${ref.kind === 'official' ? '到 ' + cn(c[per].tokens * c.hi) : ''} Token</small><small>${ref.kind === 'official' ? '按官方积分规则' : esc(srcOf(ref).name) + (ref.scaled ? ' 实测推算' : ref.source === 'benchleader' ? ' 推算' : ' 实测')}</small>${own}`;
    };
    function drawPlans() {
      const list = pick(data, view, fx()), best = Math.max(1, ...data.plans.map((p) => value(p, data.plans) || 0));
      el('sbCount').textContent = `${list.length} 个套餐`;
      el('sbPlans').innerHTML = data.platforms.map((pf) => {
        const mine = list.filter((p) => p.platform === pf.id); if (!mine.length) return '';
        const s = src(mine[0].source), st = watch.pages[mine[0].source];
        return `<section class="sb-plat"><header><h3>${S.vendorMiniSvg(pf.vendor, 20)}${esc(pf.name)}</h3><p><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>${st ? `<span class="sb-watch is-${esc(st.status)}">${WATCH[st.status] || ''} · ${day(st.checkedAt)}</span>` : ''}</p>${modelList(pf.id).length ? `<label class="sb-model">按哪个模型算<select class="md-select" data-model="${pf.id}"${modelList(pf.id).length < 2 ? ' disabled' : ''}>${modelSelect(pf.id, calc.model[pf.id] || pf.model)}</select></label>` : ''}</header>
          <table><thead><tr><th scope="col">套餐</th><th scope="col">月费</th><th scope="col">官方限额</th><th scope="col">同样的钱能买多少</th><th scope="col">折合 API 额度</th></tr></thead><tbody>${mine.map((p) => {
            const v = value(p, data.plans);
            return `<tr><th scope="row">${esc(p.name)}<button type="button" class="sb-open" data-calc="${p.id}">看换算明细</button></th><td data-k="月费"><b>${price(p)}</b><small>${approx(p)}${p.basis === 'thirdparty' ? ` <a href="${esc(p.priceSource)}" target="_blank" rel="noopener">第三方价格</a>` : ''}</small></td><td data-k="官方限额"><span>${esc(p.limit)}</span><small>限额周期：${esc(p.window)}</small></td>
              <td data-k="同样的钱能买多少">${v === null ? '<small>官方信息不足，无法比较</small>' : `<b>${v.toFixed(v < 1.05 ? 1 : 2)} 倍</b><i class="sb-bar"><i style="width:${Math.round(v / best * 100)}%"></i></i>`}</td><td data-k="折合 API 额度">${measured(p)}</td></tr>`;
          }).join('')}</tbody></table>${pf.unit ? `<p class="sb-unit">${esc(pf.unit)}。倍数只能在这一家内部比较。</p>` : ''}</section>`;
      }).join('') || '<p class="sb-empty">这个预算内没有查到价格的套餐。<button type="button" class="md-btn sm" id="sbReset">清除条件</button></p>';
    }
    function drawChanges() {
      const today = new Date().toISOString().slice(0, 10), plats = Object.fromEntries(data.platforms.map((p) => [p.id, p.name]));
      const auto = Object.entries(watch.pages).filter(([, p]) => p.status === 'changed').map(([id, p]) => ({ date: day(p.since), platform: data.plans.find((x) => x.source === id)?.platform, text: `官网页面上「${(p.missing || []).join('」「')}」不见了，价格或限额可能已经调整，本站正在核实。`, source: id, open: true }));
      el('sbChanges').innerHTML = [...auto, ...data.changes].sort((a, b) => b.date.localeCompare(a.date)).map((c) => `<li><time datetime="${c.date}">${c.date}</time><div><strong>${esc(plats[c.platform] || '')}</strong>${c.open ? '<em class="is-open">待核实</em>' : c.date > today ? '<em>即将生效</em>' : c.found ? '<em>发现日期</em>' : ''}<p>${esc(c.text)}</p><a href="${esc(src(c.source).url)}" target="_blank" rel="noopener">${esc(src(c.source).name)}</a></div></li>`).join('');
    }
    function drawTrend() {
      const id = el('sbTrendPlan').value, w = el('sbTrendWin').value, r = real.plans[id]?.[w], weeks = r?.weeks || [], host = el('sbTrend');
      if (weeks.filter((x) => x.v !== null).length < 2) { host.innerHTML = `<p class="sb-empty">${real.enabled === false ? '实测统计暂未开放。' : `这个套餐${WIN[w]}的样本还不够画走势，近 30 天有 ${r?.n || 0} 份。同一周满 3 份才会出现一个点。`}</p>`; return; }
      const W = 600, H = 170, { d, dots, top } = path(weeks, W, H), date = (t) => new Date(t * 1000).toISOString().slice(5, 10);
      host.innerHTML = `<svg viewBox="-46 -12 ${W + 62} ${H + 40}" role="img" aria-label="近 26 周实测额度中位数，最近一次 ${sum(dots.at(-1)[2].v)}">${[0, .5, 1].map((k) => `<line x1="0" x2="${W}" y1="${H * (1 - k)}" y2="${H * (1 - k)}"/><text x="-8" y="${H * (1 - k) + 4}" text-anchor="end">${sum(top * k)}</text>`).join('')}<path d="${d}"/>${dots.map(([x, y, p]) => `<circle cx="${x}" cy="${y}" r="4"><title>${date(p.t)} 前一周：${sum(p.v)}，${p.n} 份</title></circle>`).join('')}<text x="0" y="${H + 22}">${date(weeks[0].t)}</text><text x="${W}" y="${H + 22}" text-anchor="end">${date(weeks.at(-1).t)}</text></svg>`;
    }
    const options = data.platforms.map((pf) => `<optgroup label="${esc(pf.name)}">${data.plans.filter((p) => p.platform === pf.id).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</optgroup>`).join('');
    el('sbTrendPlan').innerHTML = el('sbPlan').innerHTML = el('sbCalcPlan').innerHTML = options;
    el('sbTrendPlan').value = el('sbPlan').value = 'claude-max-5x';
    el('sbMax').value = view.max || '';
    calc.plan = data.plans.some((p) => p.id === q.get('plan')) ? q.get('plan') : 'claude-max-5x';
    if (/^[\w-]{3,60}$/.test(q.get('model') || '')) calc.model[data.plans.find((p) => p.id === calc.plan).platform] = q.get('model');
    const marks = () => document.querySelectorAll('[data-region]').forEach((b) => { const on = b.dataset.region === view.region; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on); });
    const draw = () => { marks(); drawCalc(); drawPlans(); drawChanges(); drawTrend(); };
    const save = () => { const p = new URLSearchParams(); if (view.region !== 'all') p.set('region', view.region); if (view.max) p.set('max', view.max); if (calc.touched) { p.set('plan', calc.plan); p.set('model', modelOf(data.plans.find((x) => x.id === calc.plan))); } history.replaceState(null, '', location.pathname + (p.size ? '?' + p : '') + location.hash); marks(); drawPlans(); };
    const [refs, lib] = await Promise.all([get('/data/quota-refs.json').catch(() => null), live]); auto = refs?.rows || [];
    for (const m of lib?.models || []) { const id = m.id.toLowerCase().replace(/\./g, '-'); names[id] = m.name; if (m.priceInUsd > 0) prices[id] = [m.priceInUsd, m.priceCacheUsd ?? m.priceInUsd, m.priceOutUsd]; }
    for (const pf of data.platforms) if (calc.model[pf.id] && !modelList(pf.id).some(([id]) => id === calc.model[pf.id])) delete calc.model[pf.id];
    el('sbVerified').textContent = `价格与限额最近一次人工核对：${data.verifiedAt}`;
    draw();

    const setModel = (pf, id) => { calc.model[pf] = id; calc.touched = true; drawCalc(); save(); };
    el('sbCalcPlan').addEventListener('change', (e) => { calc.plan = e.target.value; calc.touched = true; drawCalc(); save(); });
    el('sbCalcModel').addEventListener('change', (e) => setModel(data.plans.find((p) => p.id === calc.plan).platform, e.target.value));
    el('sbCache').addEventListener('input', (e) => { calc.cached = Number(e.target.value) / 100; drawCalc(); drawPlans(); });
    el('sbCacheReset').addEventListener('click', () => { calc.cached = null; drawCalc(); drawPlans(); });
    el('sbPlans').addEventListener('change', (e) => { const pf = e.target.dataset.model; if (pf) { setModel(pf, e.target.value); document.querySelector(`[data-model="${pf}"]`)?.focus(); } });
    el('sbPlans').addEventListener('click', (e) => { const id = e.target.dataset.calc; if (id) { calc.plan = id; calc.touched = true; drawCalc(); save(); el('sbCalc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); el('sbCalcPlan').focus({ preventScroll: true }); } });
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
