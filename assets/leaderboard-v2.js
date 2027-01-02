/* View state only. All numerical work goes through score-core.js. */
(() => {
  'use strict';
  const core = window.GouziScore;
  const { esc } = window.GouziShell;
  const byId = id => document.getElementById(id);
  const params = () => new URL(location.href);
  const vector = w => core.keys.map(k => w[k]).join(',');
  function readWeights() {
    const v = params().searchParams.get('w')?.split(',');
    if (!v || v.length !== 5 || !v.every(n => /^\d{1,3}$/.test(n) && Number(n) <= 100) || !v.some(Number))
      return { ...core.developer };
    return Object.fromEntries(core.keys.map((k,i) => [k, Number(v[i])]));
  }
  function suffix(w = readWeights()) {
    return vector(w) === vector(core.developer) ? '' : '&w=' + vector(w);
  }
  function summary(w) {
    const normalized = core.weights(w);
    const label = suffix(w) ? (core.keys.every(k => normalized[k] === 0.2) ? '均衡' : '自定义') : '开发者';
    return label + ' · ' + core.keys.map(k => Number((normalized[k] * 100).toFixed(1)) + '%').join(' / ');
  }
  function displayTrack(data, official) {
    const frozen = data.official;
    const rows = frozen?.status === 'approved' ? frozen.rows.filter(r => r.eligible && r.algo) : [];
    byId('archiveCount').textContent = data.meta.legacyCount;
    byId('officialCount').textContent = rows.length;
    byId('archiveBoard').hidden = official;
    byId('officialBoard').hidden = !official;
    document.querySelectorAll('[data-track]').forEach(b => {
      b.setAttribute('aria-pressed', String((b.dataset.track === 'official') === official));
    });
    byId('scoreSource').textContent = official ? '统一协议 · 仅收录审核通过的完整结果' : `五维取自 ${(data.meta.references || []).map(r => r.name).join('、') || '历史档案'}，缺项用历史档案补足，再按本站自测调整`;
    byId('scoreCoverage').textContent = official
      ? (frozen?.targetCount ? `合格 ${rows.length} / ${frozen.targetCount} · ${frozen.protocolId}` : '候选协议待验证，尚未锁定参评清单')
      : `已评分 ${data.meta.legacyCount} / ${data.models.length}，其中 ${data.meta.referencedCount ?? 0} 款有参考站数据 · 目录同步 ${data.meta.syncedAt.slice(0,10)} UTC`;
    if (!official) return;
    const evidence = '<a class="text-link sm" href="/data/evals/v2.json">查看协议与证据 ↗</a>';
    const table = rows.sort((a,b) => b.algo.weightedBase - a.algo.weightedBase).map(r =>
      `<tr><td>${esc(r.revision)}</td><td>${r.scores.overall.toFixed(1)}</td>${core.keys.map(k => `<td>${r.scores[k].toFixed(1)}</td>`).join('')}<td>${r.algo.stdDev}</td><td>未估计</td></tr>`).join('');
    byId('officialBoard').innerHTML = rows.length
      ? `<h2>正式测评 · 开发者权重</h2><p>${esc(frozen.protocolId)} · ${esc(frozen.snapshotId)}</p><div class="table-scroll"><table class="md-table"><thead><tr><th>模型版本</th><th>综合</th><th>工程</th><th>自主</th><th>推理</th><th>前端</th><th>抗幻觉</th><th>σ</th><th>区间</th></tr></thead><tbody>${table}</tbody></table></div>${evidence}`
      : `<span class="soft-chip">Composite v2</span><h2>暂无符合条件的正式成绩</h2>
         <p>正式榜要求五维的 11 个子项均有同协议记录，模型版本、原始日志、样本与参照锚点可核验。未测项留空，历史档案单独展示。</p>
         <button type="button" class="md-btn sm" id="showArchive">浏览历史档案</button> ${evidence}`;
    byId('showArchive')?.addEventListener('click', () => document.querySelector('[data-track="legacy"]').click());
  }
  function setup(data, presets, changed) {
    const original = data.models;
    let w = readWeights();
    const host = byId('lbWeightSliders');
    const alert = byId('weightAlert');
    const choose = track => {
      const url = params();
      if (track === 'official') url.searchParams.set('track', track);
      else url.searchParams.delete('track');
      history.replaceState(null, '', url);
      displayTrack(data, track === 'official');
    };
    document.querySelectorAll('[data-track]').forEach(b => b.addEventListener('click', () => choose(b.dataset.track)));
    displayTrack(data, params().searchParams.get('track') === 'official');
    host.innerHTML = window.GouziCharts.AXES.map(ax =>
      `<label><span>${esc(ax.label)} <b data-pct="${ax.key}"></b></span><input type="range" min="0" max="100" step="1" data-w-key="${ax.key}" aria-label="${esc(ax.label)}权重"></label>`).join('');
    function apply(update) {
      const normalized = core.weights(w);
      alert.textContent = '';
      for (const inp of host.querySelectorAll('input')) {
        const k = inp.dataset.wKey;
        inp.value = w[k];
        const pct = Number((normalized[k] * 100).toFixed(1)) + '%';
        host.querySelector(`[data-pct="${k}"]`).textContent = pct;
        inp.setAttribute('aria-valuetext', pct);
      }
      byId('weightSummary').textContent = summary(w);
      document.querySelectorAll('[data-w-preset]').forEach(b => {
        const selected = vector(w) === vector(presets[b.dataset.wPreset]);
        b.classList.toggle('is-active', selected);
        b.setAttribute('aria-pressed', String(selected));
      });
      const url = params();
      if (suffix(w)) url.searchParams.set('w', vector(w));
      else url.searchParams.delete('w');
      history.replaceState(null, '', url);
      data.models = core.recalculate(original,w);
      byId('lbRecentStrip').innerHTML = data.recentDrops.slice(0,4).map(d => {
        const m = data.models.find(m => m.id === d.id);
        return m?.evaluated ? `<a class="soft-chip" href="/model/?id=${esc(m.id)}${suffix(w)}">${esc(m.name)} ${m.scores.overall.toFixed(1)}</a>` : '';
      }).join('');
      if (update) changed();
    }
    host.addEventListener('input', e => {
      const key = e.target.dataset.wKey;
      if (!core.keys.includes(key)) return;
      const next = { ...w, [key]: Number(e.target.value) };
      try { core.weights(next); }
      catch (err) { e.target.value = w[key]; alert.textContent = err.message; return; }
      w = next;
      apply(true);
    });
    document.querySelectorAll('[data-w-preset]').forEach(b => b.addEventListener('click', () => {
      w = { ...presets[b.dataset.wPreset] };
      apply(true);
    }));
    apply(false);
  }
  function companion(data) {
    const w = readWeights();
    const models = core.recalculate(data.models, w);
    models.sort((a,b) => (core.metric(b,'overall') ?? -1) - (core.metric(a,'overall') ?? -1));
    const banner = document.createElement('div');
    banner.className = 'gk-weight-line';
    banner.innerHTML = `<span>参考分 · ${summary(w)} · 无逐题置信区间</span><a class="text-link sm" href="/methodology/">评分说明 ↗</a>`;
    document.querySelector('main .page-hero, main .breadcrumb')?.after(banner);
    return { ...data, models };
  }
  window.GouziBoard = { setup, suffix, companion };
})();
