(() => {
  'use strict';
  const S = window.GouziShell, core = window.GouziScore;
  const el = id => document.getElementById(id);
  const presets = {
    index: { coding: 35, agent: 25, reasoning: 20, webdev: 15, antiHallucination: 5 },
    developer: core.developer, equal: core.equal,
  };
  const labels = ['工程','自主','推理','前端','抗幻觉'];
  const url = new URL(location.href);
  let preset = url.searchParams.get('preset');
  if (!Object.hasOwn(presets, preset)) preset = 'index';
  const valid = n => Number.isFinite(n) && n >= 0;
  function estimate(m, input, output) {
    if (m.contextLength > 0 && input + output > m.contextLength) return { cost:null, time:null };
    const cost = (!input || valid(m.priceInUsd)) && valid(m.priceOutUsd)
      ? ((input ? m.priceInUsd * input : 0) + m.priceOutUsd * output) / 1e6 : null;
    const time = valid(m.ttftSec) && Number.isFinite(m.speedTokSec) && m.speedTokSec > 0
      ? m.ttftSec + (output - 1) / m.speedTokSec : null;
    return { cost, time };
  }
  function money(n) {
    if (n === null) return '—';
    const cny = S.store.currency === 'CNY';
    const v = n * (cny ? S.store.fx : 1);
    return (cny ? '¥' : '$') + (v > 0 && v < .0001 ? '&lt;0.0001' : v.toFixed(4));
  }
  function mount(data) {
    const models = data.models.filter(m => m.evaluated && m.scoreStatus === 'legacy');
    const input = el('ixIn'), output = el('ixOut'), order = el('ixOrder');
    function draw() {
      const w = presets[preset], query = el('ixSearch').value.trim().toLowerCase();
      document.querySelectorAll('[data-ix]').forEach(b => {
        b.classList.toggle('is-active', b.dataset.ix === preset);
        b.setAttribute('aria-pressed', String(b.dataset.ix === preset));
      });
      el('ixWeights').innerHTML = core.keys.map((k,i) => '<span>' + labels[i] + ' <b>' + w[k] + '%</b></span>').join('');
      if (![input, output].every(x => x.value && x.validity.valid)) {
        el('ixCount').textContent = '请输入整数，输入量可为 0，输出量至少为 1，单项上限 100 万。';
        el('ixRows').replaceChildren();
        return;
      }
      const rows = core.recalculate(models, w)
        .filter(m => m.evaluated && [m.name,m.vendor,m.id].some(v => v.toLowerCase().includes(query)))
        .map(m => ({ m, score:m.algo.weightedBase, ...estimate(m,+input.value,+output.value) }));
      const by = order.value;
      rows.sort((a,b) => (by === 'score' ? 0 : (a[by] ?? Infinity) - (b[by] ?? Infinity)) || b.score - a.score);
      el('ixCount').textContent = rows.length ? rows.length + ' 款已评分 · 目录 ' + data.meta.syncedAt.slice(0,10) : '没有匹配项，请换个关键词';
      el('ixRows').innerHTML = rows.map(({m,score,cost,time},i) => `
        <li><a class="ix-grid" href="/model/?id=${encodeURIComponent(m.id)}&amp;w=${core.keys.map(k=>w[k]).join(',')}">
          <div class="ix-name"><span>${String(i+1).padStart(2,'0')}</span>${S.vendorIconHtml(m.vendor,36)}
            <div><strong>${S.esc(m.name)}</strong><small>${S.esc(m.vendor)}</small></div></div>
          <div class="ix-score"><small>综合指数</small><b>${score.toFixed(1)}</b><i style="--score:${score}%"></i></div>
          <div><small>费用估算</small>${money(cost)}</div>
          <div><small>耗时估算</small>${time === null ? '—' : time.toFixed(2) + ' s'}</div>
        </a></li>`).join('');
    }
    document.querySelectorAll('[data-ix]').forEach(b => b.addEventListener('click', () => {
      preset = b.dataset.ix;
      url.searchParams.set('preset',preset);
      history.replaceState(null,'',url);
      draw();
    }));
    [input,output,order,el('ixSearch')].forEach(x => x.addEventListener('input', draw));
    S.onUpdate(draw);
    draw();
  }
  S.loadData().then(mount).catch(() => { el('ixCount').textContent = '分数加载失败，请刷新重试。'; });
})();
