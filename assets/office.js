/**
 * GouziKit AI Office Delivery Leaderboard Controller (/office/)
 * 5 Axes: PPT (22%) / Excel (25%) / Word (20%) / Visual (15%) / Reliable (18%)
 * Supports full-column asc/desc sorting, leader blue dots, scope filters, search & Shareable Poster PNG!
 */
(() => {
  'use strict';

  const S = window.GouziShell;
  if (!S || document.body.dataset.page !== 'office') return;
  const { esc, fmtPrice, vendorIconHtml } = S;

  const OFF_AXES = [
    { key: 'ppt', label: 'PPT' },
    { key: 'excel', label: 'Excel' },
    { key: 'word', label: 'Word' },
    { key: 'visual', label: '视觉呈现' },
    { key: 'reliable', label: '交付可靠' },
  ];

  let activeAxis = 'overall';
  let sortKey = 'overall';
  let sortDir = 'desc';
  let scope = 'all';
  let query = '';
  let allModels = [];

  function getFiltered() {
    const q = query.trim().toLowerCase();
    let list = allModels.filter((m) => {
      if (!m.evaluated || !m.officeScores) return false;
      if (scope === 'open' && !m.openWeight) return false;
      if (scope === 'cn' && m.region !== 'cn') return false;
      if (scope === 'global' && m.region !== 'global') return false;
      if (q && !`${m.name} ${m.vendor} ${m.tier}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (scope === 'best-vendor') {
      const map = new Map();
      for (const m of list) {
        const cur = map.get(m.vendor);
        if (!cur || m.officeScores[activeAxis] > cur.officeScores[activeAxis]) map.set(m.vendor, m);
      }
      list = Array.from(map.values());
    }
    const dir = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      const va = sortKey === 'blendedUsd' ? (a.blendedUsd ?? 999) : (a.officeScores[sortKey] ?? 0);
      const vb = sortKey === 'blendedUsd' ? (b.blendedUsd ?? 999) : (b.officeScores[sortKey] ?? 0);
      return (va - vb) * dir;
    });
    return list;
  }

  function renderHighlights() {
    const host = document.getElementById('offHighlights');
    if (!host) return;
    const evals = allModels.filter((m) => m.evaluated && m.officeScores);
    if (!evals.length) return;
    const topAll = [...evals].sort((a, b) => b.officeScores.overall - a.officeScores.overall)[0];
    const topVisual = [...evals].sort((a, b) => b.officeScores.visual - a.officeScores.visual)[0];
    const topCn = [...evals].filter((m) => m.region === 'cn').sort((a, b) => b.officeScores.overall - a.officeScores.overall)[0] || topAll;
    host.innerHTML = `
      <a class="scorecard" href="/model/?id=${esc(topAll.id)}" style="display:block;">
        <span>综合办公 &amp; Excel 旗舰首选</span>
        <strong style="font-size:20px;">${esc(topAll.name)}</strong>
        <small>综合 ${topAll.officeScores.overall.toFixed(1)} · Excel ${topAll.officeScores.excel.toFixed(1)} · ${fmtPrice(topAll.blendedUsd)}/1M</small>
      </a>
      <a class="scorecard" href="/model/?id=${esc(topVisual.id)}" style="display:block;">
        <span>PPT 视觉排版与美观首选</span>
        <strong style="font-size:20px;">${esc(topVisual.name)}</strong>
        <small>视觉 ${topVisual.officeScores.visual.toFixed(1)} · PPT ${topVisual.officeScores.ppt.toFixed(1)} · ${fmtPrice(topVisual.blendedUsd)}/1M</small>
      </a>
      <a class="scorecard" href="/model/?id=${esc(topCn.id)}" style="display:block;">
        <span>国产中文公文 &amp; 高性价比首选</span>
        <strong style="font-size:20px;">${esc(topCn.name)}</strong>
        <small>办公 ${topCn.officeScores.overall.toFixed(1)} · Word ${topCn.officeScores.word.toFixed(1)} · ${fmtPrice(topCn.blendedUsd)}/1M</small>
      </a>
    `;
  }

  function renderTable() {
    const list = getFiltered();
    const tbody = document.getElementById('offTableBody');
    const summary = document.getElementById('offSummary');
    if (!tbody) return;

    // Sync sort headers
    document.querySelectorAll('#offTable th.sortable').forEach((th) => {
      const active = th.dataset.offSort === sortKey;
      th.classList.toggle('is-sorted', active);
      const ind = th.querySelector('.sort-ind');
      if (ind) ind.textContent = active ? (sortDir === 'asc' ? '↑' : '↓') : '↕';
    });

    const leaders = {};
    for (const ax of OFF_AXES) {
      leaders[ax.key] = list.length > 1 ? Math.max(...list.map((m) => m.officeScores[ax.key])) : Infinity;
    }

    const firstId = list[0]?.id || 'claude-opus-5-6';
    const secondId = list[1]?.id || 'gpt-6-3-astra';

    tbody.innerHTML = list.length
      ? list
          .map((m, i) => {
            const rank = i + 1;
            const os = m.officeScores;
            const cmpTarget = firstId === m.id ? secondId : firstId;
            const segs = OFF_AXES.map((ax) => `<span class="seg-bar-part"><span style="width:${os[ax.key]}%"></span></span>`).join('');
            const cells = OFF_AXES.map((ax) => {
              const v = os[ax.key];
              const isLead = v >= leaders[ax.key];
              return `
                <td class="td-axis ${isLead ? 'is-leader' : ''}">
                  <span class="axis-num-wrap">
                    <span class="axis-val">${v.toFixed(1)}</span>
                    <span class="axis-micro-track"><span class="axis-micro-fill" style="width:${v}%"></span></span>
                  </span>
                </td>
              `;
            }).join('');

            return `
              <tr class="${rank === 1 ? 'is-rank-1' : ''}" data-href="/model/?id=${esc(m.id)}">
                <td class="td-rank">${String(rank).padStart(2, '0')}</td>
                <td>
                  <div class="model-cell-flex">
                    ${vendorIconHtml(m.vendor, 34)}
                    <div>
                      <div class="model-title-line">
                        <strong>${esc(m.name)}</strong>
                        ${m.isNew ? '<span class="new-badge">新</span>' : ''}
                        <span class="soft-chip">${esc(m.tier)}</span>
                      </div>
                      <div class="model-sub-line"><span>${esc(m.vendor)}</span><span>${esc(m.releaseDate)}</span></div>
                    </div>
                  </div>
                </td>
                <td class="td-total">
                  <div class="total-score-num">${os[activeAxis].toFixed(1)}</div>
                  <div class="seg-bar-row" aria-hidden="true">${segs}</div>
                </td>
                ${cells}
                <td class="td-price">${fmtPrice(m.blendedUsd)}</td>
                <td class="td-act">
                  <a class="plus-btn" href="/compare/?a=${esc(m.id)}&b=${esc(cmpTarget)}" title="加入对比" onclick="event.stopPropagation()">+</a>
                </td>
              </tr>
            `;
          })
          .join('')
      : '<tr><td colspan="10" style="text-align:center;padding:30px;color:var(--md-faint);">没有匹配的模型</td></tr>';

    if (summary) summary.textContent = `当前共展示 ${list.length} 款已评模型的 5 维办公交付实测（点击任意行查看模型详情与定价）`;
  }

  async function init() {
    try {
      const data = S.store.data || (await S.loadData());
      allModels = data.models || [];
      renderHighlights();
      renderTable();

      document.querySelectorAll('[data-off-axis]').forEach((b) => {
        b.addEventListener('click', () => {
          document.querySelectorAll('[data-off-axis]').forEach((x) => x.classList.remove('is-active'));
          b.classList.add('is-active');
          activeAxis = b.dataset.offAxis;
          sortKey = activeAxis;
          sortDir = 'desc';
          renderTable();
        });
      });

      document.querySelectorAll('[data-off-scope]').forEach((b) => {
        b.addEventListener('click', () => {
          document.querySelectorAll('[data-off-scope]').forEach((x) => x.classList.remove('is-active'));
          b.classList.add('is-active');
          scope = b.dataset.offScope;
          renderTable();
        });
      });

      document.querySelectorAll('#offTable th.sortable').forEach((th) => {
        th.addEventListener('click', () => {
          const k = th.dataset.offSort;
          if (sortKey === k) sortDir = sortDir === 'desc' ? 'asc' : 'desc';
          else { sortKey = k; sortDir = k === 'blendedUsd' ? 'asc' : 'desc'; }
          renderTable();
        });
      });

      document.getElementById('offSearch')?.addEventListener('input', (e) => { query = e.target.value; renderTable(); });
      document.getElementById('offTableBody')?.addEventListener('click', (e) => {
        const row = e.target.closest('tr[data-href]');
        if (row) window.location.href = row.dataset.href;
      });

      document.getElementById('offPosterBtn')?.addEventListener('click', () => {
        if (!window.GouziPoster) return;
        const top = getFiltered().slice(0, 6);
        window.GouziPoster.open({
          filename: 'office-leaderboard',
          badge: 'GouziKit AI 办公交付榜',
          title: '上班族 AI 办公交付榜（PPT · Excel · Word）',
          subtitle: '横向实测 PPT 汇报、Excel 公式清洗、Word 公文改稿、视觉呈现与交付可靠度',
          kpis: [
            { label: '办公综合第 1', value: top[0]?.name.slice(0, 14) || '—', accent: true },
            { label: '综合最高分', value: top[0] ? `${top[0].officeScores.overall.toFixed(1)}` : '—' },
            { label: '参与对比', value: `${allModels.filter((m) => m.officeScores).length} 款主力` },
          ],
          rows: top.map((m, i) => ({
            rank: `0${i + 1}`,
            label: m.name,
            sub: `PPT ${m.officeScores.ppt} · Excel ${m.officeScores.excel} · Word ${m.officeScores.word} · ${fmtPrice(m.blendedUsd)}/1M`,
            pct: m.officeScores.overall,
            value: `${m.officeScores.overall.toFixed(1)} 分`,
          })),
          footerNote: '完整 5 维办公榜与 3 道上班族盲测题：https://gouzikit.com/office/',
        });
      });

      S.onUpdate((evt) => { if (evt === 'currency') { renderHighlights(); renderTable(); } });
    } catch (err) {
      console.error(err);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
