/**
 * GouziKit Multi-Page Controllers (8 dedicated pages)
 * Pages: home | leaderboard | model | compare | subscriptions | status | detector | nav
 */
(() => {
  'use strict';

  const S = window.GouziShell;
  const C = window.GouziCharts;
  const { esc, fmtPrice, fmtCtx, fmtStars, fmtTime, vendorShort } = S;

  const BOARD_META = {
    overall: { title: '编程能力榜', desc: '综合多文件工程、自主交付、推理深度与真实单价，衡量日常主力编程表现。' },
    coding: { title: '工程编码榜', desc: '聚焦跨文件重构、测试编写、报错修复与代码可维护性。' },
    agent: { title: '自主执行榜', desc: '衡量工具链调用、多步长链路交付与异常自修复稳定性。' },
    reasoning: { title: '深度推理榜', desc: '聚焦复杂逻辑推导、安全红队审计与边界条件排查。' },
    webdev: { title: '前端视觉榜', desc: '衡量页面审美、响应式一次成型率与复杂交互实现完整度。' },
    antiHallucination: { title: '抗幻觉榜', desc: '约束遵循度、拒绝编造 API 与严格代码复查可靠度。' },
  };

  const ARROW_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';

  function bindCopyButtons(root = document) {
    root.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-copy]');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const text = btn.dataset.copy;
      try {
        await navigator.clipboard.writeText(text);
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      const prev = btn.textContent;
      btn.textContent = '已复制';
      clearTimeout(btn._t);
      btn._t = setTimeout(() => { btn.textContent = prev; }, 1600);
    });
  }

  function filterModels(models, { scope = 'all', board = 'overall', query = '' }) {
    const q = query.trim().toLowerCase();
    let list = models.filter((m) => {
      if (scope === 'global' && m.region !== 'global') return false;
      if (scope === 'cn' && m.region !== 'cn') return false;
      if (scope === 'open' && !m.openWeight) return false;
      if (scope === 'pareto' && !m.onPareto) return false;
      if (q && !`${m.name} ${m.vendor} ${m.bestFor} ${m.tier}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (scope === 'best-vendor') {
      const map = new Map();
      for (const m of list) {
        const cur = map.get(m.vendor);
        if (!cur || m.scores[board] > cur.scores[board]) map.set(m.vendor, m);
      }
      list = Array.from(map.values());
    }
    return list;
  }

  function renderLeaderboardRows(models, { board = 'overall', limit = 999, sortKey = null, sortDir = 'desc' }) {
    const key = sortKey || board;
    const dir = sortDir === 'asc' ? 1 : -1;
    const sorted = [...models]
      .sort((a, b) => {
        const va = key in a.scores ? a.scores[key] : a[key] ?? 0;
        const vb = key in b.scores ? b.scores[key] : b[key] ?? 0;
        return (va - vb) * dir;
      })
      .slice(0, limit);

    if (!sorted.length) {
      return '<tr><td colspan="11" style="text-align:center;padding:28px;color:var(--md-faint);">没有匹配的模型</td></tr>';
    }

    const leaders = {};
    for (const ax of C.AXES) {
      leaders[ax.key] = Math.max(...sorted.map((m) => m.scores[ax.key]));
    }

    return sorted
      .map((m, i) => {
        const rank = i + 1;
        const segs = C.AXES.map((ax) => `<span class="seg-bar-part"><span style="width:${m.scores[ax.key]}%"></span></span>`).join('');
        const axisCells = C.AXES.map((ax) => {
          const v = m.scores[ax.key];
          const isLead = sorted.length > 1 && v >= leaders[ax.key];
          return `<td class="td-axis ${isLead ? 'is-leader' : ''}">${v.toFixed(1)}</td>`;
        }).join('');
        return `
          <tr class="${rank === 1 ? 'is-rank-1' : ''}" data-href="/model/?id=${esc(m.id)}">
            <td class="td-rank">${String(rank).padStart(2, '0')}</td>
            <td>
              <div class="model-cell-flex">
                <span class="vendor-badge" aria-hidden="true">${esc(vendorShort(m.vendor))}</span>
                <div>
                  <div class="model-title-line">
                    <strong>${esc(m.name)}</strong>
                    <span class="soft-chip">${esc(m.tier)}</span>
                    ${m.onPareto ? '<span class="soft-chip pareto">帕累托</span>' : ''}
                  </div>
                  <div class="model-sub-line">
                    <span>${esc(m.vendor)}</span>
                    <span>${esc(m.releaseDate)}</span>
                  </div>
                </div>
              </div>
            </td>
            <td class="td-total">
              <div class="total-score-num">${m.scores[board].toFixed(1)}</div>
              <div class="seg-bar-row" aria-hidden="true">${segs}</div>
            </td>
            ${axisCells}
            <td class="td-price">${fmtPrice(m.blendedUsd)}</td>
            <td class="extra-col td-price">${m.speedTokSec} / ${m.ttftSec}s</td>
            <td class="extra-col td-price">${fmtCtx(m.contextLength)}</td>
            <td class="td-act">
              <a class="plus-btn" href="/compare/?a=${esc(m.id)}&b=${esc(sorted[0].id === m.id && sorted[1] ? sorted[1].id : sorted[0].id)}" title="加入双模型对比" aria-label="对比 ${esc(m.name)}" onclick="event.stopPropagation()">+</a>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function renderMirrorComparison(a, b) {
    const diff = a.scores.overall - b.scores.overall;
    const diffLabel = Math.abs(diff) < 0.05 ? '综合持平' : `差 ${Math.abs(diff).toFixed(1)} 分`;
    const rows = C.AXES.map((ax) => {
      const va = a.scores[ax.key];
      const vb = b.scores[ax.key];
      return `
        <div>
          <div class="mirror-row-meta">
            <span style="color:${va >= vb ? 'var(--md-accent)' : 'var(--md-muted)'};font-weight:${va >= vb ? 650 : 500}">${va.toFixed(1)}</span>
            <span style="color:var(--md-muted)">${esc(ax.label)}</span>
            <span style="color:${vb >= va ? 'var(--md-ink)' : 'var(--md-muted)'};font-weight:${vb >= va ? 650 : 500}">${vb.toFixed(1)}</span>
          </div>
          <div class="mirror-bars-pair">
            <div class="mirror-track left"><div class="mirror-bar-a" style="width:${va}%"></div></div>
            <div class="mirror-track"><div class="mirror-bar-b" style="width:${vb}%"></div></div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="mirror-head">
        <div>
          <strong>${esc(a.name)}</strong>
          <div class="mirror-score">${a.scores.overall.toFixed(1)} · ${fmtPrice(a.blendedUsd)}/1M</div>
        </div>
        <span class="soft-chip">${esc(diffLabel)}</span>
        <div style="text-align:right">
          <strong>${esc(b.name)}</strong>
          <div class="mirror-score" style="color:var(--md-ink)">${b.scores.overall.toFixed(1)} · ${fmtPrice(b.blendedUsd)}/1M</div>
        </div>
      </div>
      <div class="mirror-rows">${rows}</div>
    `;
  }

  /* ==================== 1. HOME PAGE ==================== */
  function initHome(data) {
    let dialMode = 'dial';
    let dialId = [...data.models].sort((a, b) => b.scores.overall - a.scores.overall)[0].id;
    let homeBoard = 'overall';
    let homeScope = 'all';
    let paretoRegion = 'all';
    let paretoSelId = dialId;

    const top5 = [...data.models].sort((a, b) => b.scores.overall - a.scores.overall).slice(0, 5);

    const renderTicker = () => {
      const host = document.getElementById('homeTicker');
      if (!host) return;
      const st = S.store.statuses || [];
      const claude = st.find((x) => x.id === 'claude');
      const openai = st.find((x) => x.id === 'openai');
      const allOk = (!claude || claude.indicator === 'none') && (!openai || openai.indicator === 'none');
      const newest = data.recentDrops[0];
      host.innerHTML = `
        <a class="ticker-seg" href="/status/">
          <span class="live-dot ${allOk ? '' : 'warn'}"></span>
          <span>官方状态 · <strong>${allOk ? 'Claude / OpenAI 正常' : '检测到官方波动'}</strong></span>
        </a>
        <a class="ticker-seg" href="/model/?id=${esc(newest.id)}">
          <span>${esc(newest.releaseDate.slice(5))} 同步 · <strong>${esc(newest.name)} ${esc(newest.contextLabel)}</strong></span>
        </a>
        <a class="ticker-seg" href="/nav/">
          <span>AI 编程导航 · <strong>${data.ecosystem.length} 个热门开源实时追踪</strong></span>
        </a>
      `;
    };

    const renderDial = () => {
      const active = top5.find((m) => m.id === dialId) || top5[0];
      document.getElementById('homeDialSvg').innerHTML =
        dialMode === 'radar' ? C.renderRadar(active, null, 236) : C.renderPrecisionDial(active);

      document.getElementById('homePodium').innerHTML = top5
        .map(
          (m, i) => `
            <button class="podium-btn" data-dial="${esc(m.id)}" role="tab" aria-selected="${m.id === active.id}" type="button">
              <div class="podium-top">
                <span>0${i + 1}</span>
                <span class="podium-vendor-dot" style="background-color:${esc(m.vendorColor)}"></span>
              </div>
              <span class="podium-name">${esc(m.name)}</span>
              <span class="podium-score">${m.scores.overall.toFixed(1)}</span>
            </button>
          `,
        )
        .join('');
    };

    const renderTable = () => {
      const list = filterModels(data.models, { scope: homeScope, board: homeBoard });
      document.getElementById('homeBoardDesc').textContent = `${BOARD_META[homeBoard].desc} 当前覆盖 ${data.models.length} 个旗舰模型。`;
      document.getElementById('homeTableBody').innerHTML = renderLeaderboardRows(list, { board: homeBoard, limit: 10 });
    };

    const renderHomePareto = () => {
      const list = filterModels(data.models, { scope: paretoRegion, board: homeBoard });
      if (!list.some((m) => m.id === paretoSelId)) paretoSelId = list[0]?.id || data.models[0].id;
      const sel = list.find((m) => m.id === paretoSelId) || list[0];
      document.getElementById('homeParetoSvg').innerHTML = C.renderPareto({
        models: list,
        boardKey: homeBoard,
        selectedId: sel.id,
        currency: S.store.currency,
        fxRate: S.store.fx,
      });
      document.getElementById('homeParetoInspector').innerHTML = `
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
            <strong style="font-size:18px;">${esc(sel.name)}</strong>
            ${sel.onPareto ? '<span class="soft-chip pareto">位于帕累托前沿</span>' : '<span class="soft-chip">在售参考</span>'}
          </div>
          <div style="font-size:13px;color:var(--md-muted);margin-bottom:16px;">${esc(sel.vendor)} · ${fmtCtx(sel.contextLength)} 上下文 · ${esc(sel.releaseDate)}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:14px 0;border-top:1px solid var(--md-line-soft);border-bottom:1px solid var(--md-line-soft);margin-bottom:14px;font-variant-numeric:tabular-nums;">
            <div><span style="font-size:12px;color:var(--md-faint);display:block;">${esc(BOARD_META[homeBoard].title)}</span><b style="font-size:22px;">${sel.scores[homeBoard].toFixed(1)}</b></div>
            <div><span style="font-size:12px;color:var(--md-faint);display:block;">1M 综合单价</span><b style="font-size:22px;">${fmtPrice(sel.blendedUsd)}</b></div>
          </div>
          <p style="margin:0 0 18px;font-size:13.5px;color:var(--md-muted);">${esc(sel.bestFor)}</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <a class="md-btn primary sm" href="/model/?id=${esc(sel.id)}">查看完整评分卡</a>
          <a class="md-btn sm" href="/compare/?a=${esc(sel.id)}&b=gpt-6-3-astra">加入对比</a>
        </div>
      `;
    };

    const renderHomeCompareAndBento = () => {
      const mA = data.models.find((m) => m.id === 'claude-opus-5-6') || data.models[0];
      const mB = data.models.find((m) => m.id === 'gpt-6-3-astra') || data.models[1];
      document.getElementById('homeCompareHero').innerHTML = `
        <div style="margin-bottom:12px;"><span class="soft-chip">旗舰对决</span></div>
        ${renderMirrorComparison(mA, mB)}
        <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--md-line-soft);">
          <a class="text-link sm" href="/compare/?a=${esc(mA.id)}&b=${esc(mB.id)}">旗舰编码任务选 ${esc(mA.name)} 还是 ${esc(mB.name)}？ ${ARROW_SVG}</a>
        </div>
      `;

      document.getElementById('homeComparePresets').innerHTML = data.comparePresets
        .slice(1, 4)
        .map(
          (p) => `
            <a class="preset-card" href="/compare/?a=${esc(p.a)}&b=${esc(p.b)}">
              <div class="preset-card-top"><span>${esc(p.tag)}</span><span>进入对比</span></div>
              <strong>${esc(p.label)}</strong>
              <p>${esc(p.question)}</p>
            </a>
          `,
        )
        .join('');
    };

    // KPI counts & Drops
    document.getElementById('kpiVendors').textContent = String(data.meta.vendorCount);
    document.getElementById('kpiModels').textContent = String(data.meta.modelCount);
    document.getElementById('kpiPool').textContent = String(data.meta.openrouterTotal || 491);
    document.getElementById('homeDrops').innerHTML = data.recentDrops
      .slice(0, 4)
      .map(
        (d) => `<a class="drop-item" href="/model/?id=${esc(d.id)}"><strong>${esc(d.name)}</strong><span class="sc">${d.score.toFixed(1)}</span><span class="dt">${esc(d.releaseDate)}</span></a>`,
      )
      .join('');

    renderTicker();
    renderDial();
    renderTable();
    renderHomeCompareAndBento();
    renderHomePareto();

    // Events
    document.getElementById('dialToggleBtn').addEventListener('click', (e) => {
      dialMode = dialMode === 'dial' ? 'radar' : 'dial';
      e.currentTarget.textContent = dialMode === 'dial' ? '拆开看雷达' : '回到拨盘';
      renderDial();
    });

    document.getElementById('homePodium').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dial]');
      if (!btn) return;
      dialId = btn.dataset.dial;
      renderDial();
    });

    document.querySelectorAll('[data-home-board]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-home-board]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        homeBoard = btn.dataset.homeBoard;
        renderTable();
        renderHomePareto();
      });
    });

    document.querySelectorAll('[data-home-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-home-scope]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        homeScope = btn.dataset.homeScope;
        renderTable();
      });
    });

    document.querySelectorAll('[data-pareto-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-pareto-scope]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        paretoRegion = btn.dataset.paretoScope;
        renderHomePareto();
      });
    });

    document.getElementById('homeParetoSvg').addEventListener('click', (e) => {
      const dot = e.target.closest('[data-pareto-id]');
      if (!dot) return;
      paretoSelId = dot.dataset.paretoId;
      renderHomePareto();
    });

    document.getElementById('homeTableBody').addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-href]');
      if (row) window.location.href = row.dataset.href;
    });

    S.onUpdate((evt) => {
      if (evt === 'currency') {
        renderTable();
        renderHomeCompareAndBento();
        renderHomePareto();
      }
      if (evt === 'status') renderTicker();
    });
  }

  /* ==================== 2. LEADERBOARD PAGE (/leaderboard/) ==================== */
  function initLeaderboard(data) {
    const params = new URLSearchParams(window.location.search);
    let board = BOARD_META[params.get('board')] ? params.get('board') : 'overall';
    let view = ['table', 'bars', 'pareto'].includes(params.get('view')) ? params.get('view') : 'table';
    let scope = 'all';
    let query = '';
    let sortKey = board;
    let sortDir = 'desc';
    let showExtra = false;
    let paretoSelId = data.models[0].id;

    const tableEl = document.getElementById('lbTable');
    const tbody = document.getElementById('lbTableBody');
    const barsHost = document.getElementById('lbBarsHost');
    const paretoHost = document.getElementById('lbParetoHost');

    const render = () => {
      const list = filterModels(data.models, { scope, board, query });
      document.getElementById('lbSummary').textContent = `${BOARD_META[board].title} · 显示 ${list.length} / ${data.models.length} 个模型（点击任意行进入模型独立详情页）`;

      document.querySelectorAll('[data-lb-board]').forEach((b) => b.classList.toggle('is-active', b.dataset.lbBoard === board));
      document.querySelectorAll('[data-lb-view]').forEach((b) => b.classList.toggle('is-active', b.dataset.lbView === view));

      document.getElementById('lbTableWrap').hidden = view !== 'table';
      barsHost.hidden = view !== 'bars';
      paretoHost.hidden = view !== 'pareto';

      if (view === 'table') {
        tableEl.classList.toggle('show-extra', showExtra);
        tableEl.querySelectorAll('th.sortable').forEach((th) => th.classList.toggle('is-sorted', th.dataset.sort === sortKey));
        tbody.innerHTML = renderLeaderboardRows(list, { board, sortKey, sortDir });
      } else if (view === 'bars') {
        const sorted = [...list].sort((a, b) => b.scores[board] - a.scores[board]);
        const maxVal = Math.max(...sorted.map((m) => m.scores[board]), 1);
        barsHost.innerHTML = sorted
          .map(
            (m) => `
              <a href="/model/?id=${esc(m.id)}" style="display:grid;grid-template-columns:190px minmax(0,1fr) 82px;align-items:center;gap:14px;padding:10px 0;border-bottom:1px solid var(--md-line-soft);">
                <div><strong style="font-size:14px;">${esc(m.name)}</strong><div style="font-size:12px;color:var(--md-faint);">${esc(m.vendor)}</div></div>
                <div style="height:22px;border-radius:8px;background:var(--md-card);overflow:hidden;">
                  <div style="width:${((m.scores[board] / maxVal) * 100).toFixed(1)}%;height:100%;background:var(--md-accent);color:#fff;font-family:var(--mono);font-size:12px;font-weight:650;display:flex;align-items:center;justify-content:flex-end;padding-right:10px;border-radius:8px;">${m.scores[board].toFixed(1)}</div>
                </div>
                <span style="text-align:right;font-family:var(--mono);font-size:12.5px;color:var(--md-muted);">${fmtPrice(m.blendedUsd)}</span>
              </a>
            `,
          )
          .join('');
      } else {
        if (!list.some((m) => m.id === paretoSelId)) paretoSelId = list[0]?.id || data.models[0].id;
        paretoHost.innerHTML = `
          <div class="soft-card white">
            ${C.renderPareto({ models: list, boardKey: board, selectedId: paretoSelId, currency: S.store.currency, fxRate: S.store.fx })}
          </div>
        `;
      }
    };

    render();

    document.querySelectorAll('[data-lb-board]').forEach((btn) => {
      btn.addEventListener('click', () => {
        board = btn.dataset.lbBoard;
        sortKey = board;
        sortDir = 'desc';
        render();
      });
    });

    document.querySelectorAll('[data-lb-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        view = btn.dataset.lbView;
        render();
      });
    });

    document.querySelectorAll('[data-lb-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-lb-scope]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        scope = btn.dataset.lbScope;
        render();
      });
    });

    document.getElementById('lbSearch').addEventListener('input', (e) => {
      query = e.target.value;
      render();
    });

    document.getElementById('lbExpandBtn').addEventListener('click', (e) => {
      showExtra = !showExtra;
      e.currentTarget.classList.toggle('is-active', showExtra);
      e.currentTarget.textContent = showExtra ? '收起明细列' : '展开速度与上下文';
      render();
    });

    tableEl.querySelector('thead').addEventListener('click', (e) => {
      const th = e.target.closest('th.sortable');
      if (!th) return;
      const k = th.dataset.sort;
      if (sortKey === k) sortDir = sortDir === 'desc' ? 'asc' : 'desc';
      else {
        sortKey = k;
        sortDir = k === 'blendedUsd' ? 'asc' : 'desc';
      }
      render();
    });

    tbody.addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-href]');
      if (row) window.location.href = row.dataset.href;
    });

    paretoHost.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-pareto-id]');
      if (dot) window.location.href = `/model/?id=${dot.dataset.paretoId}`;
    });

    S.onUpdate((evt) => { if (evt === 'currency') render(); });
  }

  /* ==================== 3. MODEL DETAIL PAGE (/model/?id=...) ==================== */
  function initModelDetail(data) {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id') || 'claude-opus-5-6';
    const sorted = [...data.models].sort((a, b) => b.scores.overall - a.scores.overall);
    const model = sorted.find((m) => m.id === id) || sorted[0];
    const rank = sorted.findIndex((m) => m.id === model.id) + 1;

    document.title = `${model.name} 深度评分卡与价格对比 — GouziKit`;

    const medianOverall = sorted[Math.floor(sorted.length / 2)].scores.overall;
    const medianPrice = [...data.models].sort((a, b) => a.blendedUsd - b.blendedUsd)[Math.floor(data.models.length / 2)].blendedUsd;

    const render = () => {
      document.getElementById('modelCrumbName').textContent = model.name;
      document.getElementById('modelTitle').textContent = model.name;
      document.getElementById('modelMetaLine').textContent = `${model.vendor} · ${model.openWeight ? '开源权重' : '专有模型'} · 发布于 ${model.releaseDate} · 上下文 ${fmtCtx(model.contextLength)}`;
      document.getElementById('modelDesc').textContent = model.bestFor;

      document.getElementById('modelTopActions').innerHTML = `
        <a class="md-btn primary sm" href="/compare/?a=${esc(model.id)}&b=${esc(sorted[0].id === model.id ? sorted[1].id : sorted[0].id)}">与榜首 / 竞品对比</a>
        <a class="md-btn sm" href="${esc(model.openrouterUrl)}" target="_blank" rel="noopener">OpenRouter 实时规格</a>
      `;

      document.getElementById('modelScorecards').innerHTML = `
        <div class="scorecard">
          <span>综合排名</span>
          <strong>#${rank} / ${data.models.length}</strong>
          <small>综合指数 ${model.scores.overall.toFixed(1)}（高于中位数 ${(model.scores.overall - medianOverall).toFixed(1)}）</small>
        </div>
        <div class="scorecard">
          <span>1M 综合单价 (3:1)</span>
          <strong>${fmtPrice(model.blendedUsd)}</strong>
          <small>输入 ${fmtPrice(model.priceInUsd)} / 输出 ${fmtPrice(model.priceOutUsd)}（中位数 ${fmtPrice(medianPrice)}）</small>
        </div>
        <div class="scorecard">
          <span>吞吐与首字延迟</span>
          <strong>${model.speedTokSec} tok/s</strong>
          <small>首字响应约 ${model.ttftSec} 秒 · 推理档位 ${esc(model.tier)}</small>
        </div>
        <div class="scorecard">
          <span>上下文与定位</span>
          <strong>${fmtCtx(model.contextLength)}</strong>
          <small>${model.onPareto ? '位于性价比帕累托前沿' : '常规旗舰梯队'}</small>
        </div>
      `;

      document.getElementById('modelDialBox').innerHTML = C.renderPrecisionDial(model);
      document.getElementById('modelRadarBox').innerHTML = C.renderRadar(model, null, 236);

      document.getElementById('modelAxisBars').innerHTML = C.AXES.map(
        (ax) => `
          <div style="margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:5px;font-variant-numeric:tabular-nums;">
              <span style="color:var(--md-muted)">${esc(ax.label)}</span>
              <strong style="font-family:var(--mono)">${model.scores[ax.key].toFixed(1)} / 100</strong>
            </div>
            <div style="height:7px;border-radius:4px;background:var(--md-card-strong);overflow:hidden;">
              <div style="width:${model.scores[ax.key]}%;height:100%;background:var(--md-accent);border-radius:4px;"></div>
            </div>
          </div>
        `,
      ).join('');

      // Peer models closest in blended price
      const peers = [...data.models]
        .filter((x) => x.id !== model.id)
        .sort((a, b) => Math.abs(a.blendedUsd - model.blendedUsd) - Math.abs(b.blendedUsd - model.blendedUsd))
        .slice(0, 4);

      document.getElementById('modelPeers').innerHTML = peers
        .map(
          (p) => `
            <a class="preset-card" href="/compare/?a=${esc(model.id)}&b=${esc(p.id)}">
              <div class="preset-card-top"><span>${esc(p.vendor)} · ${fmtPrice(p.blendedUsd)}/1M</span><span>同价位 PK</span></div>
              <strong>${esc(model.name)} vs ${esc(p.name)}</strong>
              <p>综合 ${model.scores.overall.toFixed(1)} 对 ${p.scores.overall.toFixed(1)} · 编码 ${model.scores.coding.toFixed(1)} 对 ${p.scores.coding.toFixed(1)}</p>
            </a>
          `,
        )
        .join('');
    };

    render();
    S.onUpdate((evt) => { if (evt === 'currency') render(); });
  }

  /* ==================== 4. COMPARE PAGE (/compare/) ==================== */
  function initCompare(data) {
    const params = new URLSearchParams(window.location.search);
    let idA = data.models.some((m) => m.id === params.get('a')) ? params.get('a') : 'claude-opus-5-6';
    let idB = data.models.some((m) => m.id === params.get('b')) ? params.get('b') : 'gpt-6-3-astra';

    const selA = document.getElementById('cmpSelA');
    const selB = document.getElementById('cmpSelB');
    const opts = data.models.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.vendor)})</option>`).join('');
    selA.innerHTML = opts;
    selB.innerHTML = opts;

    const render = () => {
      selA.value = idA;
      selB.value = idB;
      const a = data.models.find((m) => m.id === idA) || data.models[0];
      const b = data.models.find((m) => m.id === idB) || data.models[1];

      const url = new URL(window.location.href);
      url.searchParams.set('a', a.id);
      url.searchParams.set('b', b.id);
      window.history.replaceState({}, '', url);

      document.getElementById('cmpMirrorHost').innerHTML = renderMirrorComparison(a, b);
      document.getElementById('cmpRadarHost').innerHTML = C.renderRadar(a, b, 240);

      const specs = [
        ['综合指数', a.scores.overall.toFixed(1), b.scores.overall.toFixed(1)],
        ['1M 输入 / 输出', `${fmtPrice(a.priceInUsd)} / ${fmtPrice(a.priceOutUsd)}`, `${fmtPrice(b.priceInUsd)} / ${fmtPrice(b.priceOutUsd)}`],
        ['1M 综合单价 (3:1)', fmtPrice(a.blendedUsd), fmtPrice(b.blendedUsd)],
        ['吞吐速度', `${a.speedTokSec} tok/s`, `${b.speedTokSec} tok/s`],
        ['首字延迟 (TTFT)', `${a.ttftSec}s`, `${b.ttftSec}s`],
        ['上下文窗口', fmtCtx(a.contextLength), fmtCtx(b.contextLength)],
        ['权重开放', a.openWeight ? '开源权重' : '专有 API', b.openWeight ? '开源权重' : '专有 API'],
        ['发布日期', a.releaseDate, b.releaseDate],
      ];

      document.getElementById('cmpSpecRows').innerHTML = specs
        .map(
          ([k, va, vb]) => `
            <tr>
              <td style="color:var(--md-muted)">${esc(k)}</td>
              <td style="font-family:var(--mono);font-weight:600;color:var(--md-accent)">${esc(va)}</td>
              <td style="font-family:var(--mono);font-weight:600;">${esc(vb)}</td>
            </tr>
          `,
        )
        .join('');
    };

    document.getElementById('cmpPresets').innerHTML = data.comparePresets
      .map(
        (p) => `
          <button class="preset-card" data-pa="${esc(p.a)}" data-pb="${esc(p.b)}" type="button" style="border:0;text-align:left;cursor:pointer;">
            <div class="preset-card-top"><span>${esc(p.tag)}</span><span>切换对比</span></div>
            <strong>${esc(p.label)}</strong>
            <p>${esc(p.question)}</p>
          </button>
        `,
      )
      .join('');

    render();

    selA.addEventListener('change', (e) => { idA = e.target.value; render(); });
    selB.addEventListener('change', (e) => { idB = e.target.value; render(); });
    document.getElementById('cmpSwapBtn').addEventListener('click', () => { [idA, idB] = [idB, idA]; render(); });
    document.getElementById('cmpPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pa]');
      if (!btn) return;
      idA = btn.dataset.pa;
      idB = btn.dataset.pb;
      render();
    });
    S.onUpdate((evt) => { if (evt === 'currency') render(); });
  }

  /* ==================== 5. SUBSCRIPTIONS PAGE (/subscriptions/) ==================== */
  function initSubscriptions(data) {
    const sel = document.getElementById('subModelSel');
    sel.innerHTML = data.models.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.vendor)})</option>`).join('');
    sel.value = 'claude-sonnet-5-6';

    const turnsEl = document.getElementById('subTurns');
    const cacheEl = document.getElementById('subCache');

    const render = () => {
      const m = data.models.find((x) => x.id === sel.value) || data.models[0];
      const turns = Number(turnsEl.value);
      const cache = Number(cacheEl.value);
      document.getElementById('subTurnsVal').textContent = `${turns} 轮 / 天`;
      document.getElementById('subCacheVal').textContent = `${cache}%`;

      const inM = (turns * 18000 * 26) / 1e6;
      const outM = (turns * 2200 * 26) / 1e6;
      const effIn = (1 - cache / 100) + (cache / 100) * 0.1;
      const monthlyUsd = inM * effIn * m.priceInUsd + outM * m.priceOutUsd;

      document.getElementById('subCalcResult').innerHTML = `
        按 <strong>${esc(m.name)}</strong> 每天 <strong>${turns} 轮</strong>（缓存命中 ${cache}%）估算：官方直连 API 月耗约 <strong style="color:var(--md-accent);font-size:18px;">${fmtPrice(monthlyUsd)}</strong>；若使用按量直连通道（¥6 = $1）约 <strong>¥${(monthlyUsd * 6).toFixed(0)} / 月</strong>。
      `;

      // Value multiplier horizontal bars
      const paidPlans = data.subscriptions.filter((s) => s.estApiValueUsd);
      const maxVal = Math.max(...paidPlans.map((p) => p.estApiValueUsd));
      document.getElementById('subBarsHost').innerHTML = paidPlans
        .map((p) => {
          const mult = Math.round(p.estApiValueUsd / p.priceUsd);
          return `
            <div style="margin-bottom:14px;">
              <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:5px;font-variant-numeric:tabular-nums;">
                <span><strong>${esc(p.plan)}</strong> <span style="color:var(--md-faint)">${fmtPrice(p.priceUsd)}/月</span></span>
                <span style="color:var(--md-accent);font-weight:650;">${mult}× 月费 · 约 ${fmtPrice(p.estApiValueUsd)} 等值</span>
              </div>
              <div style="height:10px;border-radius:5px;background:var(--md-card-strong);overflow:hidden;">
                <div style="width:${((p.estApiValueUsd / maxVal) * 100).toFixed(1)}%;height:100%;background:var(--md-accent);border-radius:5px;"></div>
              </div>
            </div>
          `;
        })
        .join('');

      document.getElementById('subTableBody').innerHTML = data.subscriptions
        .map((s) => {
          const mult = s.estApiValueUsd ? `${Math.round(s.estApiValueUsd / s.priceUsd)}× API 等值` : '零月租按量';
          const priceTxt = s.priceNote || `${fmtPrice(s.priceUsd)} / 月`;
          return `
            <tr>
              <td><strong>${esc(s.plan)}</strong><div style="font-size:12px;color:var(--md-faint);">${esc(s.platform)}</div></td>
              <td class="td-price">${esc(priceTxt)}</td>
              <td><span class="soft-chip pareto">${esc(mult)}</span></td>
              <td style="color:var(--md-muted)">${esc(s.mechanic)}</td>
              <td style="color:var(--md-muted)">${esc(s.fit)}</td>
            </tr>
          `;
        })
        .join('');
    };

    render();
    sel.addEventListener('change', render);
    turnsEl.addEventListener('input', render);
    cacheEl.addEventListener('input', render);
    S.onUpdate((evt) => { if (evt === 'currency') render(); });
  }

  /* ==================== 6. STATUS PAGE (/status/) ==================== */
  function initStatus(data) {
    const renderStatuses = (source = 'GitHub Actions 定时快照') => {
      const list = S.store.statuses.length ? S.store.statuses : data.statuses;
      document.getElementById('stSourceMeta').textContent = `当前来源：${source} · 更新于 ${fmtTime(list[0]?.updatedAt || data.meta.syncedAt)}`;
      document.getElementById('stCards').innerHTML = list
        .map((s) => {
          const ok = s.indicator === 'none';
          const badge = ok ? '运行正常' : s.indicator === 'minor' ? '轻微波动' : '待复核';
          return `
            <a class="soft-card" href="${esc(s.pageUrl)}" target="_blank" rel="noopener" style="padding:20px 22px;display:block;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                <strong style="font-size:16px;">${esc(s.name)}</strong>
                <span class="soft-chip ${ok ? 'pareto' : ''}">${esc(badge)}</span>
              </div>
              <p style="margin:0;font-size:13.5px;color:var(--md-muted);">${esc(s.description)}${typeof s.latencyMs === 'number' ? ` · 探测 ${s.latencyMs}ms` : ''}</p>
            </a>
          `;
        })
        .join('');
    };

    const renderOpenBench = () => {
      const ob = data.openBenchmarks || {};
      const mkList = (arr, kName, kVal) =>
        (arr || [])
          .map(
            (r) => `
              <li style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--md-line-soft);font-size:13.5px;">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r[kName])}</span>
                <strong style="font-family:var(--mono);color:var(--md-accent);flex-shrink:0;">${Number(r[kVal]).toFixed(1)}%</strong>
              </li>
            `,
          )
          .join('');
      document.getElementById('stSweList').innerHTML = mkList(ob.sweBenchVerifiedTop, 'name', 'resolved');
      document.getElementById('stAiderList').innerHTML = mkList(ob.aiderPolyglotTop, 'model', 'passRate');
    };

    // Local pulse check-in
    const pKey = `gouzikit-pulse-${new Date().toISOString().slice(0, 10)}`;
    let pulse = { normal: 12, slow: 3, degraded: 1, voted: null };
    try { const raw = localStorage.getItem(pKey); if (raw) pulse = JSON.parse(raw); } catch (_) {}
    const renderPulse = () => {
      document.querySelectorAll('[data-pulse]').forEach((b) => {
        const k = b.dataset.pulse;
        b.classList.toggle('primary', pulse.voted === k);
        b.querySelector('span').textContent = String(pulse[k] ?? 0);
      });
    };
    document.querySelectorAll('[data-pulse]').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.pulse;
        if (pulse.voted === k) return;
        if (pulse.voted && pulse[pulse.voted] > 0) pulse[pulse.voted] -= 1;
        pulse[k] = (pulse[k] || 0) + 1;
        pulse.voted = k;
        try { localStorage.setItem(pKey, JSON.stringify(pulse)); } catch (_) {}
        renderPulse();
      });
    });

    renderStatuses();
    renderOpenBench();
    renderPulse();

    document.getElementById('stProbeBtn').addEventListener('click', async (e) => {
      e.currentTarget.textContent = '实时探测中...';
      await S.refreshLiveStatus();
      renderStatuses('Cloudflare Edge 实时探测');
      e.currentTarget.textContent = '立即实时探测';
    });

    S.onUpdate((evt) => { if (evt === 'status') renderStatuses('Cloudflare Edge 实时探测'); });
  }

  /* ==================== 7. DETECTOR PAGE (/detector/) ==================== */
  function initDetector() {
    bindCopyButtons();
    const out = document.getElementById('detOutput');
    document.getElementById('detRunBtn')?.addEventListener('click', async () => {
      const base = document.getElementById('detBaseUrl').value.trim().replace(/\/+$/, '');
      const key = document.getElementById('detApiKey').value.trim();
      const model = document.getElementById('detModel').value.trim();
      if (!base || !key || !model) {
        out.textContent = '请填写 Base URL、API Key 与待测模型名（请求完全由你的浏览器直连目标接口，绝不经过本站服务器）。';
        return;
      }
      out.textContent = '正在从本地浏览器直连探测首字延迟（TTFT）与返回头...';
      const t0 = performance.now();
      try {
        const res = await fetch(`${base}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, max_tokens: 48, temperature: 0, messages: [{ role: 'user', content: 'Reply with your exact model identifier and the SHA-like hex string 7f3a only.' }] }),
        });
        const elapsed = ((performance.now() - t0) / 1000).toFixed(2);
        const json = await res.json();
        const returnedModel = json.model || '未返回 model 字段';
        const reply = json.choices?.[0]?.message?.content || JSON.stringify(json.error || json);
        const usage = json.usage ? `prompt=${json.usage.prompt_tokens}, completion=${json.usage.completion_tokens}` : '无 usage 字段';
        out.innerHTML = `
          <div><strong>HTTP 状态：</strong>${res.status} · <strong>总耗时：</strong>${elapsed}s</div>
          <div style="margin-top:6px;"><strong>接口声明模型：</strong><code>${esc(returnedModel)}</code></div>
          <div style="margin-top:6px;"><strong>Token 计费：</strong><code>${esc(usage)}</code></div>
          <div style="margin-top:6px;"><strong>原始回复：</strong>${esc(reply)}</div>
        `;
      } catch (err) {
        out.textContent = `浏览器直连失败（常见原因是目标接口未放开浏览器 CORS 跨域）：${err.message}。建议改用右侧的终端 curl 命令检测。`;
      }
    });
  }

  /* ==================== 8. AI CODING NAV PORTAL (/nav/) ==================== */
  function initNavPortal(data) {
    bindCopyButtons();
    let activeTab = 'tools';
    const host = document.getElementById('navTabBody');

    const renderTab = () => {
      document.querySelectorAll('[data-nav-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.navTab === activeTab));
      if (activeTab === 'tools') {
        const featured = data.ecosystem.filter((e) => e.featured);
        const others = data.ecosystem.filter((e) => !e.featured);
        host.innerHTML = `
          <div class="bento-2" style="margin-bottom:18px;">
            ${featured
              .map(
                (f) => `
                  <article class="soft-card" style="padding:20px 22px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                    <div>
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                        <strong style="font-size:16px;">${esc(f.label)}</strong>
                        <span class="soft-chip">★ ${fmtStars(f.stars)}</span>
                      </div>
                      <p style="margin:0 0 12px;font-size:13.5px;color:var(--md-muted);">${esc(f.desc)}</p>
                      <div class="copy-inline">
                        <code>${esc(f.installCmd)}</code>
                        <button class="md-btn sm" data-copy="${esc(f.installCmd)}" type="button">复制</button>
                      </div>
                    </div>
                    <div style="display:flex;gap:10px;flex-wrap:wrap;">
                      <a class="md-btn primary sm" href="${esc(f.url)}" target="_blank" rel="noopener">GitHub 仓库</a>
                      ${f.extraUrl ? `<a class="md-btn sm" href="${esc(f.extraUrl)}" target="_blank" rel="noopener">${esc(f.extraText)}</a>` : ''}
                    </div>
                  </article>
                `,
              )
              .join('')}
          </div>
          <div class="dir-grid-3">
            ${others
              .map(
                (item) => `
                  <a class="dir-tile" href="${esc(item.url)}" target="_blank" rel="noopener">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <strong>${esc(item.label)}</strong>
                      <span class="soft-chip">★ ${fmtStars(item.stars)}</span>
                    </div>
                    <p>${esc(item.desc)}</p>
                  </a>
                `,
              )
              .join('')}
          </div>
        `;
      } else if (activeTab === 'roadmap') {
        host.innerHTML = data.roadmap
          .map(
            (r) => `
              <article class="soft-card" style="padding:18px 22px;margin-bottom:12px;">
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;">
                  <span class="soft-chip" style="background:var(--md-ink-fill);color:var(--md-on-ink);">0${r.step}</span>
                  <strong style="font-size:15.5px;">${esc(r.title)}</strong>
                  <span class="soft-chip">${esc(r.tag)}</span>
                </div>
                <p style="margin:0 0 10px;font-size:13.5px;color:var(--md-muted);">${esc(r.summary)}</p>
                <ul style="margin:0 0 10px;padding-left:18px;font-size:13px;color:var(--md-muted);">
                  ${r.checklist.map((c) => `<li>${esc(c)}</li>`).join('')}
                </ul>
                <a class="text-link sm" href="${esc(r.linkUrl)}" ${r.linkUrl.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}>${esc(r.linkText)} ${ARROW_SVG}</a>
              </article>
            `,
          )
          .join('');
      } else {
        const items = data.navDirectory[activeTab] || [];
        host.innerHTML = `
          <div class="dir-grid-3">
            ${items
              .map(
                (item) => `
                  <a class="dir-tile" href="${esc(item.url)}" target="_blank" rel="noopener">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <strong>${esc(item.name)}</strong>
                      <span class="soft-chip">${esc(item.tag)}</span>
                    </div>
                    <p>${esc(item.desc)}</p>
                  </a>
                `,
              )
              .join('')}
          </div>
        `;
      }
    };

    renderTab();
    document.querySelectorAll('[data-nav-tab]').forEach((b) => {
      b.addEventListener('click', () => { activeTab = b.dataset.navTab; renderTab(); });
    });

    const sortedRepos = [...data.ecosystem].sort((a, b) => b.stars - a.stars).slice(0, 6);
    document.getElementById('navHotRepos').innerHTML = sortedRepos
      .map(
        (r, i) => `
          <li style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid var(--md-line-soft);font-size:13.5px;">
            <span style="display:flex;align-items:center;gap:9px;min-width:0;">
              <span style="font-family:var(--mono);font-size:12px;color:${i === 0 ? 'var(--md-accent)' : 'var(--md-faint)'};font-weight:650;">0${i + 1}</span>
              <a href="${esc(r.url)}" target="_blank" rel="noopener" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.label)}</a>
            </span>
            <span style="font-family:var(--mono);font-size:12px;color:var(--md-faint);flex-shrink:0;">★ ${fmtStars(r.stars)}</span>
          </li>
        `,
      )
      .join('');
  }

  /* ==================== BOOT ==================== */
  async function boot() {
    const page = document.body.dataset.page || 'home';
    try {
      const data = await S.loadData();
      if (page === 'home') initHome(data);
      else if (page === 'leaderboard') initLeaderboard(data);
      else if (page === 'model') initModelDetail(data);
      else if (page === 'compare') initCompare(data);
      else if (page === 'subscriptions') initSubscriptions(data);
      else if (page === 'status') initStatus(data);
      else if (page === 'detector') initDetector(data);
      else if (page === 'nav') initNavPortal(data);
      S.refreshLiveStatus();
    } catch (err) {
      const main = document.querySelector('main');
      if (main) main.insertAdjacentHTML('afterbegin', `<div class="md-wrap" style="padding:20px 0;color:var(--md-danger);">数据加载失败：${esc(err.message)}</div>`);
    }
  }

  boot();
})();
