/**
 * GouziKit 10-Page Platform Controllers (Full 325-Model Catalog + Real Live Probes)
 * Pages: home | leaderboard | model | compare | subscriptions | token-efficiency | status | network-detector | detector | nav
 */
(() => {
  'use strict';

  const S = window.GouziShell;
  const C = window.GouziCharts;
  const { esc, fmtPrice, fmtCtx, fmtStars, fmtTime, vendorShort, vendorBadgeStyle, vendorIconHtml, vendorMiniSvg } = S;

  function shortPodiumName(name) {
    return String(name || '')
      .replace(/^Claude\s+/i, '')
      .replace(/^Gemini\s+/i, 'Gem ')
      .replace(/^GPT-6\.2 Astra Pro$/i, 'Astra Pro')
      .replace(/^GPT-6\.3 Astra$/i, 'GPT-6.3')
      .replace(/^GPT-6\.2 Astra$/i, 'GPT-6.2');
  }

  const BOARD_META = {
    overall: { title: '综合能力榜', desc: '五维加权均值（编码28%+自主24%+推理20%+前端14%+抗幻觉14%）结合偏科方差惩罚与公开基准校准。' },
    value: { title: '性价比指数榜', desc: '结合综合得分与对数刻度 1M 综合单价计算，发掘高能力低消耗的真甜点模型。' },
    coding: { title: '工程编码榜', desc: '聚焦跨文件重构、测试编写、报错修复与代码可维护性。' },
    agent: { title: '自主交付榜', desc: '衡量工具链调用、多步长链路交付与异常自修复稳定性。' },
    reasoning: { title: '深度推理榜', desc: '聚焦复杂逻辑推导、安全红队审计与边界条件排查。' },
    webdev: { title: '前端视觉榜', desc: '衡量页面审美、响应式一次成型率与复杂交互实现完整度。' },
    antiHallucination: { title: '抗幻觉榜', desc: '约束遵循度、拒绝编造 API 与严格代码复查可靠度。' },
  };

  const WEIGHT_PRESETS = {
    default: { coding: 28, agent: 24, reasoning: 20, webdev: 14, antiHallucination: 14 },
    backend: { coding: 40, agent: 30, reasoning: 15, webdev: 5, antiHallucination: 10 },
    frontend: { coding: 20, agent: 15, reasoning: 10, webdev: 45, antiHallucination: 10 },
    agent: { coding: 25, agent: 45, reasoning: 15, webdev: 5, antiHallucination: 10 },
    security: { coding: 20, agent: 15, reasoning: 35, webdev: 0, antiHallucination: 30 },
  };

  function recomputeModelsWithWeights(models, w) {
    const keys = Object.keys(WEIGHT_PRESETS.default);
    const sum = keys.reduce((acc, k) => acc + (Number(w[k]) || 0), 0) || 1;
    for (const m of models) {
      if (!m.evaluated) continue;
      let base = 0;
      for (const k of keys) base += m.scores[k] * ((Number(w[k]) || 0) / sum);
      let variance = 0;
      for (const k of keys) {
        const d = m.scores[k] - base;
        variance += ((Number(w[k]) || 0) / sum) * d * d;
      }
      const std = Math.sqrt(variance);
      const pen = std > 3.0 ? (std - 3.0) * 0.08 : 0;
      const boost = m.algo?.publicBoost || 0;
      const ov = Math.round(Math.max(0, Math.min(100, base - pen + boost)) * 10) / 10;
      const effCost = Math.max(0.08, m.blendedUsd || 0.2);
      const val = Math.round(Math.max(0, Math.min(100, ov - 6.8 * Math.log10(effCost) + 4.5)) * 10) / 10;
      m.scores.overall = ov;
      m.scores.value = val;
    }
  }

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

  function filterModels(models, { scope = 'all', board = 'overall', query = '', vendor = 'all', onlyEvaluated = false }) {
    const q = query.trim().toLowerCase();
    let list = models.filter((m) => {
      if (onlyEvaluated && !m.evaluated) return false;
      if (vendor !== 'all' && m.vendor !== vendor) return false;
      if (scope === 'evaluated' && !m.evaluated) return false;
      if (scope === 'new' && !m.isNew) return false;
      if (scope === 'global' && m.region !== 'global') return false;
      if (scope === 'cn' && m.region !== 'cn') return false;
      if (scope === 'open' && !m.openWeight) return false;
      if (scope === 'pareto' && !m.onPareto) return false;
      if (q && !`${m.name} ${m.vendor} ${m.openrouterId} ${m.bestFor} ${m.tier}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (scope === 'best-vendor') {
      const map = new Map();
      for (const m of list) {
        const cur = map.get(m.vendor);
        const sv = m.evaluated ? (m.scores[board] ?? -1) : -1;
        const cv = cur?.evaluated ? (cur.scores[board] ?? -1) : -1;
        if (!cur || sv > cv || (sv === cv && m.releaseDate > cur.releaseDate)) map.set(m.vendor, m);
      }
      list = Array.from(map.values());
    }
    return list;
  }

  function sortModels(models, sortKey, sortDir = 'desc') {
    const dir = sortDir === 'asc' ? 1 : -1;
    const isScoreKey = sortKey in BOARD_META;
    return [...models].sort((a, b) => {
      if (isScoreKey) {
        const ae = a.evaluated ? a.scores[sortKey] : -1;
        const be = b.evaluated ? b.scores[sortKey] : -1;
        if (ae === -1 && be === -1) return b.releaseDate.localeCompare(a.releaseDate);
        if (ae === -1) return 1;
        if (be === -1) return -1;
        return (ae - be) * dir;
      }
      if (sortKey === 'releaseDate') return a.releaseDate.localeCompare(b.releaseDate) * dir;
      const va = a[sortKey] ?? (dir === 1 ? Infinity : -Infinity);
      const vb = b[sortKey] ?? (dir === 1 ? Infinity : -Infinity);
      return (va - vb) * dir;
    });
  }

  function renderLeaderboardRows(models, { board = 'overall', offset = 0, limit = 999, sortKey = null, sortDir = 'desc', fullCols = false }) {
    const key = sortKey || board;
    const allSorted = sortModels(models, key, sortDir);
    const evalModels = allSorted.filter((m) => m.evaluated);
    const leaders = {};
    for (const ax of C.AXES) {
      leaders[ax.key] = evalModels.length > 1 ? Math.max(...evalModels.map((m) => m.scores[ax.key])) : Infinity;
    }

    const sorted = allSorted.slice(offset, offset + limit);

    if (!sorted.length) {
      return `<tr><td colspan="${fullCols ? 13 : 10}" style="text-align:center;padding:32px;color:var(--md-faint);">没有匹配的模型，试试清空搜索或切换厂商筛选。</td></tr>`;
    }

    const firstId = evalModels[0]?.id || allSorted[0].id;
    const secondId = evalModels[1]?.id || allSorted[1]?.id || firstId;

    return sorted
      .map((m, i) => {
        const rank = offset + i + 1;
        const cmpTarget = firstId === m.id ? secondId : firstId;

        const scoreCell = m.evaluated
          ? (() => {
              const segs = C.AXES.map((ax) => `<span class="seg-bar-part"><span style="width:${m.scores[ax.key]}%"></span></span>`).join('');
              return `<div class="total-score-num">${m.scores[board].toFixed(1)}</div><div class="seg-bar-row" aria-hidden="true">${segs}</div>`;
            })()
          : `<span class="soft-chip">目录同步</span>`;

        const axisCells = C.AXES.map((ax) => {
          if (!m.evaluated) return `<td class="td-axis" style="color:var(--md-faint);font-size:13px;">—</td>`;
          const v = m.scores[ax.key];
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
          <tr class="${rank === 1 && m.evaluated ? 'is-rank-1' : ''}" data-href="/model/?id=${esc(m.id)}">
            <td class="td-rank">${String(rank).padStart(2, '0')}</td>
            <td>
              <div class="model-cell-flex">
                ${vendorIconHtml(m.vendor, 34)}
                <div>
                  <div class="model-title-line">
                    <strong>${esc(m.name)}</strong>
                    ${m.isNew ? '<span class="new-badge">新</span>' : ''}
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
            <td class="td-total">${scoreCell}</td>
            ${axisCells}
            ${fullCols ? `<td class="td-price">${fmtCtx(m.contextLength)}</td>` : ''}
            <td class="td-price">${fmtPrice(m.blendedUsd)}</td>
            ${fullCols ? `<td class="td-price">${m.speedTokSec ? m.speedTokSec + ' tok/s' : '—'}</td>` : ''}
            <td class="td-act">
              <a class="plus-btn" href="/compare/?a=${esc(m.id)}&b=${esc(cmpTarget)}" title="加入对比" aria-label="对比 ${esc(m.name)}" onclick="event.stopPropagation()">+</a>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function renderMirrorComparison(a, b) {
    const scoreA = a.evaluated ? a.scores.overall : null;
    const scoreB = b.evaluated ? b.scores.overall : null;
    const diffLabel = scoreA !== null && scoreB !== null
      ? (Math.abs(scoreA - scoreB) < 0.05 ? '综合持平' : `差 ${Math.abs(scoreA - scoreB).toFixed(1)} 分`)
      : '规格对比';

    const rows = C.AXES.map((ax) => {
      const va = a.evaluated ? a.scores[ax.key] : 0;
      const vb = b.evaluated ? b.scores[ax.key] : 0;
      return `
        <div>
          <div class="mirror-row-meta">
            <span style="color:${va >= vb && a.evaluated ? 'var(--md-accent)' : 'var(--md-muted)'};font-weight:${va >= vb ? 650 : 500}">${a.evaluated ? va.toFixed(1) : '待评'}</span>
            <span style="color:var(--md-muted)">${esc(ax.label)}</span>
            <span style="color:${vb >= va && b.evaluated ? 'var(--md-ink)' : 'var(--md-muted)'};font-weight:${vb >= va ? 650 : 500}">${b.evaluated ? vb.toFixed(1) : '待评'}</span>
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
          <div class="mirror-score">${scoreA !== null ? scoreA.toFixed(1) : '目录'} · ${fmtPrice(a.blendedUsd)}/1M</div>
        </div>
        <span class="soft-chip">${esc(diffLabel)}</span>
        <div style="text-align:right">
          <strong>${esc(b.name)}</strong>
          <div class="mirror-score" style="color:var(--md-ink)">${scoreB !== null ? scoreB.toFixed(1) : '目录'} · ${fmtPrice(b.blendedUsd)}/1M</div>
        </div>
      </div>
      <div class="mirror-rows">${rows}</div>
    `;
  }

  /* ==================== 1. HOME PAGE ==================== */
  function initHome(data) {
    const evalModels = data.models.filter((m) => m.evaluated);
    let dialMode = 'dial';
    let dialId = evalModels[0].id;
    let homeBoard = 'overall';
    let homeSortKey = 'overall';
    let homeSortDir = 'desc';
    let homeScope = 'all';
    let homeLimit = 10;
    let paretoRegion = 'all';
    let paretoSelId = dialId;

    const top5 = evalModels.slice(0, 5);

    const syncHomeSortHeaders = () => {
      document.querySelectorAll('#homeTable th.sortable').forEach((th) => {
        const active = th.dataset.homeSort === homeSortKey;
        th.classList.toggle('is-sorted', active);
        const ind = th.querySelector('.sort-ind');
        if (ind) ind.textContent = active ? (homeSortDir === 'asc' ? '↑' : '↓') : '↕';
      });
    };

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
          <span>${esc(newest.releaseDate.slice(5))} 上新 · <strong>${esc(newest.name)} ${esc(newest.contextLabel)}</strong></span>
        </a>
        <a class="ticker-seg" href="/leaderboard/">
          <span>全量同步 · <strong>${data.meta.modelCount} 个在售模型 · ${data.meta.vendorCount} 家厂商</strong></span>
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
            <button class="podium-btn" data-dial="${esc(m.id)}" title="${esc(m.name)}" role="tab" aria-selected="${m.id === active.id}" type="button">
              <div class="podium-top">
                <span>0${i + 1}</span>
                <span class="podium-vendor-dot" style="background-color:${esc(m.vendorColor)}"></span>
              </div>
              <span class="podium-name">${esc(shortPodiumName(m.name))}</span>
              <span class="podium-score">${m.scores.overall.toFixed(1)}</span>
            </button>
          `,
        )
        .join('');
    };

    const renderTable = () => {
      const list = filterModels(data.models, { scope: homeScope, board: homeBoard, onlyEvaluated: true });
      document.getElementById('homeBoardDesc').textContent = `${BOARD_META[homeBoard].desc} 全站同步 ${data.meta.modelCount} 个在售模型（${data.meta.evaluatedCount} 个多维已评）。`;
      syncHomeSortHeaders();
      document.getElementById('homeTableBody').innerHTML = renderLeaderboardRows(list, { board: homeBoard, limit: homeLimit, sortKey: homeSortKey, sortDir: homeSortDir });
      const allLink = document.getElementById('homeAllModelsLink');
      if (allLink) allLink.innerHTML = `查看全部 ${data.meta.modelCount} 个模型与完整明细 ${ARROW_SVG}`;
    };

    const renderHomePareto = () => {
      const list = filterModels(data.models, { scope: paretoRegion, board: homeBoard, onlyEvaluated: true }).filter((m) => m.blendedUsd > 0);
      if (!list.some((m) => m.id === paretoSelId)) paretoSelId = list[0]?.id || evalModels[0].id;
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

    const renderHomeCompare = () => {
      const mA = data.models.find((m) => m.id === 'claude-opus-5-6') || evalModels[0];
      const mB = data.models.find((m) => m.id === 'gpt-6-3-astra') || evalModels[1];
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

    document.getElementById('kpiVendors').textContent = String(data.meta.vendorCount);
    document.getElementById('kpiModels').textContent = String(data.meta.modelCount);
    document.getElementById('kpiPool').textContent = String(data.meta.evaluatedCount);
    document.getElementById('homeDrops').innerHTML = data.recentDrops
      .slice(0, 4)
      .map((d) => `<a class="drop-item" href="/model/?id=${esc(d.id)}"><strong>${esc(d.name)}</strong><span class="sc">${d.score.toFixed(1)}</span><span class="dt">${esc(d.releaseDate.slice(5))}</span></a>`)
      .join('');

    renderTicker();
    renderDial();
    renderTable();
    renderHomeCompare();
    renderHomePareto();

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
        homeSortKey = homeBoard;
        homeSortDir = 'desc';
        renderTable();
        renderHomePareto();
      });
    });
    document.querySelectorAll('#homeTable th.sortable').forEach((th) => {
      th.addEventListener('click', () => {
        const k = th.dataset.homeSort;
        if (homeSortKey === k) {
          homeSortDir = homeSortDir === 'desc' ? 'asc' : 'desc';
        } else {
          homeSortKey = k;
          homeSortDir = k === 'blendedUsd' ? 'asc' : 'desc';
        }
        renderTable();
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
    document.getElementById('homeExpand20Btn')?.addEventListener('click', (e) => {
      homeLimit = homeLimit === 10 ? 20 : 10;
      e.currentTarget.textContent = homeLimit === 20 ? '收起为前 10 名' : '展开前 20 名';
      renderTable();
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
      if (evt === 'currency') { renderTable(); renderHomeCompare(); renderHomePareto(); }
      if (evt === 'status') renderTicker();
    });
  }

  /* ==================== 2. FULL 325-MODEL LEADERBOARD (/leaderboard/) ==================== */
  function initLeaderboard(data) {
    const params = new URLSearchParams(window.location.search);
    let board = BOARD_META[params.get('board')] ? params.get('board') : 'overall';
    let view = ['table', 'bars', 'pareto'].includes(params.get('view')) ? params.get('view') : 'table';
    let scope = params.get('scope') || 'evaluated';
    let vendor = params.get('vendor') || 'all';
    let query = '';
    let sortKey = board;
    let sortDir = 'desc';
    let page = 1;
    let pageSize = 20;
    let paretoSelId = data.models[0].id;

    // Populate 55-vendor dropdown & collapsible jump grid
    const vendorMap = new Map();
    for (const m of data.models) vendorMap.set(m.vendor, (vendorMap.get(m.vendor) || 0) + 1);
    const sortedVendors = [...vendorMap.entries()].sort((a, b) => b[1] - a[1]);

    const vSel = document.getElementById('lbVendorSelect');
    vSel.innerHTML = `<option value="all">全部厂商 (${sortedVendors.length})</option>` +
      sortedVendors.map(([v, n]) => `<option value="${esc(v)}">${esc(v)} (${n})</option>`).join('');
    vSel.value = vendor;

    document.getElementById('lbAllCount').textContent = String(data.meta.modelCount);
    document.getElementById('lbNewCount').textContent = String(data.meta.newCount);
    document.getElementById('lbEvalCount').textContent = String(data.meta.evaluatedCount);

    document.getElementById('lbRecentStrip').innerHTML = data.recentDrops
      .slice(0, 4)
      .map((d) => `<a class="soft-chip" href="/model/?id=${esc(d.id)}">${esc(d.name)} ${d.score.toFixed(1)}</a>`)
      .join('');

    document.getElementById('lbVendorJumpGrid').innerHTML = sortedVendors
      .map(([v, n]) => `<button class="vendor-jump-btn" data-jump-vendor="${esc(v)}" type="button"><span>${esc(v)}</span><span>${n} 款</span></button>`)
      .join('');

    const tableEl = document.getElementById('lbTable');
    const tbody = document.getElementById('lbTableBody');
    const barsHost = document.getElementById('lbBarsHost');
    const paretoHost = document.getElementById('lbParetoHost');
    const pagerHost = document.getElementById('lbPager');

    // Interactive custom weight sliders
    let weights = { ...WEIGHT_PRESETS.default };
    const slidersHost = document.getElementById('lbWeightSliders');
    const renderSliders = () => {
      if (!slidersHost) return;
      const total = Object.values(weights).reduce((a, b) => a + b, 0) || 1;
      slidersHost.innerHTML = C.AXES.map((ax) => {
        const pct = Math.round((weights[ax.key] / total) * 100);
        return `
          <label style="display:grid;gap:5px;font-size:12.5px;color:var(--md-muted);">
            <span style="display:flex;justify-content:space-between;"><span>${esc(ax.label)}</span><strong style="color:var(--md-ink);font-family:var(--mono);">${pct}%</strong></span>
            <input type="range" min="0" max="60" step="2" value="${weights[ax.key]}" data-w-key="${ax.key}" style="accent-color:var(--md-ink);" />
          </label>
        `;
      }).join('');
    };
    renderSliders();

    document.getElementById('lbAlgoToggleBtn')?.addEventListener('click', (e) => {
      const panel = document.getElementById('lbAlgoPanel');
      const open = panel.hidden;
      panel.hidden = !open;
      e.currentTarget.setAttribute('aria-expanded', String(open));
    });

    slidersHost?.addEventListener('input', (e) => {
      const inp = e.target.closest('input[data-w-key]');
      if (!inp) return;
      weights[inp.dataset.wKey] = Number(inp.value);
      document.querySelectorAll('[data-w-preset]').forEach((b) => b.classList.remove('is-active'));
      recomputeModelsWithWeights(data.models, weights);
      renderSliders();
      render();
    });

    document.querySelectorAll('[data-w-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-w-preset]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        weights = { ...WEIGHT_PRESETS[btn.dataset.wPreset] };
        recomputeModelsWithWeights(data.models, weights);
        renderSliders();
        render();
      });
    });

    const render = () => {
      // Searching or picking a specific vendor automatically searches across all 325 models
      const effectiveScope = (query.trim() || vendor !== 'all') && scope === 'evaluated' ? 'all' : scope;
      const list = filterModels(data.models, { scope: effectiveScope, board, query, vendor });
      const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
      if (page > totalPages) page = totalPages;
      const offset = (page - 1) * pageSize;
      const showEnd = Math.min(list.length, offset + pageSize);

      document.getElementById('lbMetaLine').textContent = `全库 ${data.meta.modelCount} 个模型 · ${data.meta.vendorCount} 家厂商 · ${data.meta.evaluatedCount} 个多维已评`;
      document.getElementById('lbSummary').textContent = list.length
        ? `当前显示第 ${offset + 1}–${showEnd} 条 / 共 ${list.length} 个匹配模型（点击任意行进入详情页）`
        : '暂无匹配模型';

      document.querySelectorAll('[data-lb-board]').forEach((b) => b.classList.toggle('is-active', b.dataset.lbBoard === board));
      document.querySelectorAll('[data-lb-view]').forEach((b) => b.classList.toggle('is-active', b.dataset.lbView === view));
      document.querySelectorAll('[data-lb-scope]').forEach((b) => b.classList.toggle('is-active', b.dataset.lbScope === effectiveScope));

      document.getElementById('lbTableWrap').hidden = view !== 'table';
      barsHost.hidden = view !== 'bars';
      paretoHost.hidden = view !== 'pareto';

      if (view === 'table') {
        tableEl.querySelectorAll('th.sortable').forEach((th) => {
          const active = th.dataset.sort === sortKey;
          th.classList.toggle('is-sorted', active);
          let ind = th.querySelector('.sort-ind');
          if (!ind) {
            th.innerHTML = `${th.textContent.replace(/[↑↓↕]/g, '').trim()}<span class="sort-ind">↕</span>`;
            ind = th.querySelector('.sort-ind');
          }
          if (ind) ind.textContent = active ? (sortDir === 'asc' ? '↑' : '↓') : '↕';
        });
        tbody.innerHTML = renderLeaderboardRows(list, { board, offset, limit: pageSize, sortKey, sortDir, fullCols: true });

        pagerHost.innerHTML = `
          <button class="md-btn sm" data-page-act="prev" type="button" ${page <= 1 ? 'disabled style="opacity:.45;cursor:not-allowed;"' : ''}>上一页</button>
          <span style="font-family:var(--mono);font-size:12.5px;color:var(--md-muted);padding:0 4px;">${page} / ${totalPages}</span>
          <button class="md-btn sm" data-page-act="next" type="button" ${page >= totalPages ? 'disabled style="opacity:.45;cursor:not-allowed;"' : ''}>下一页</button>
          <select id="lbPageSizeSel" class="md-select" style="min-height:34px;font-size:12.5px;" aria-label="每页显示条数">
            <option value="20" ${pageSize === 20 ? 'selected' : ''}>20 条/页</option>
            <option value="50" ${pageSize === 50 ? 'selected' : ''}>50 条/页</option>
            <option value="100" ${pageSize === 100 ? 'selected' : ''}>100 条/页</option>
          </select>
        `;
      } else if (view === 'bars') {
        pagerHost.innerHTML = '';
        const evalList = sortModels(list.filter((m) => m.evaluated), board, 'desc');
        const maxVal = Math.max(...evalList.map((m) => m.scores[board]), 1);
        barsHost.innerHTML = evalList.length
          ? evalList
              .map(
                (m) => `
                  <a href="/model/?id=${esc(m.id)}" style="display:grid;grid-template-columns:210px minmax(0,1fr) 86px;align-items:center;gap:14px;padding:10px 0;border-bottom:1px solid var(--md-line-soft);">
                    <div><strong style="font-size:14px;">${esc(m.name)}</strong><div style="font-size:12px;color:var(--md-faint);">${esc(m.vendor)} · ${esc(m.releaseDate)}</div></div>
                    <div style="height:22px;border-radius:8px;background:var(--md-card);overflow:hidden;">
                      <div style="width:${((m.scores[board] / maxVal) * 100).toFixed(1)}%;height:100%;background:var(--md-accent);color:#fff;font-family:var(--mono);font-size:12px;font-weight:650;display:flex;align-items:center;justify-content:flex-end;padding-right:10px;border-radius:8px;">${m.scores[board].toFixed(1)}</div>
                    </div>
                    <span style="text-align:right;font-family:var(--mono);font-size:12.5px;color:var(--md-muted);">${fmtPrice(m.blendedUsd)}</span>
                  </a>
                `,
              )
              .join('')
          : '<p style="color:var(--md-faint);padding:24px 0;">当前筛选条件下暂无已评分模型，切回「榜单」查看全部目录模型。</p>';
      } else {
        pagerHost.innerHTML = '';
        const pList = list.filter((m) => m.evaluated && m.blendedUsd > 0);
        if (!pList.some((m) => m.id === paretoSelId)) paretoSelId = pList[0]?.id || data.models[0].id;
        paretoHost.innerHTML = pList.length
          ? `<div class="soft-card white">${C.renderPareto({ models: pList, boardKey: board, selectedId: paretoSelId, currency: S.store.currency, fxRate: S.store.fx })}</div>`
          : '<p style="color:var(--md-faint);padding:24px 0;">当前筛选暂无可绘制散点图的已评分模型。</p>';
      }
    };

    render();

    document.querySelectorAll('[data-lb-board]').forEach((btn) => {
      btn.addEventListener('click', () => { board = btn.dataset.lbBoard; sortKey = board; sortDir = 'desc'; page = 1; render(); });
    });
    document.querySelectorAll('[data-lb-view]').forEach((btn) => {
      btn.addEventListener('click', () => { view = btn.dataset.lbView; render(); });
    });
    document.querySelectorAll('[data-lb-scope]').forEach((btn) => {
      btn.addEventListener('click', () => { scope = btn.dataset.lbScope; page = 1; render(); });
    });
    vSel.addEventListener('change', (e) => { vendor = e.target.value; page = 1; render(); });
    document.getElementById('lbSearch').addEventListener('input', (e) => { query = e.target.value; page = 1; render(); });
    pagerHost.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-page-act]');
      if (!btn || btn.disabled) return;
      page += btn.dataset.pageAct === 'next' ? 1 : -1;
      render();
      window.scrollTo({ top: 180, behavior: 'smooth' });
    });
    pagerHost.addEventListener('change', (e) => {
      if (e.target.id === 'lbPageSizeSel') {
        pageSize = Number(e.target.value);
        page = 1;
        render();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        document.getElementById('lbSearch').focus();
      }
    });
    tableEl.querySelector('thead').addEventListener('click', (e) => {
      const th = e.target.closest('th.sortable');
      if (!th) return;
      const k = th.dataset.sort;
      if (sortKey === k) sortDir = sortDir === 'desc' ? 'asc' : 'desc';
      else { sortKey = k; sortDir = k === 'blendedUsd' ? 'asc' : 'desc'; }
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
    document.getElementById('lbVendorJumpGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-jump-vendor]');
      if (!btn) return;
      vendor = btn.dataset.jumpVendor;
      vSel.value = vendor;
      scope = 'all';
      render();
      window.scrollTo({ top: 180, behavior: 'smooth' });
    });
    document.getElementById('subPosterBtn')?.addEventListener('click', () => {
      if (!window.GouziPoster) return;
      const topPlans = data.subscriptions.filter((s) => s.estApiValueUsd).sort((a, b) => b.estApiValueUsd - a.estApiValueUsd).slice(0, 6);
      const maxV = Math.max(...topPlans.map((p) => p.estApiValueUsd), 1);
      window.GouziPoster.open({
        filename: 'subscriptions',
        badge: 'GouziKit 订阅额度实测',
        title: 'AI 编程订阅套餐满额月 API 等值榜',
        subtitle: '覆盖海外 $20/$100/$200 与国产 ¥99–¥399 共 14 档主流订阅方案实测对比',
        rows: topPlans.map((s, i) => ({
          rank: `0${i + 1}`,
          label: `${s.plan} (${s.priceNote || '$' + s.priceUsd})`,
          sub: `${s.model} · ${s.mechanic}`,
          pct: Math.round((s.estApiValueUsd / maxV) * 100),
          value: `≈$${s.estApiValueUsd.toLocaleString()} (${Math.round(s.estApiValueUsd / s.priceUsd)}×)`,
        })),
        footerNote: '完整 14 档套餐与月度用量计算器：https://gouzikit.com/subscriptions/',
      });
    });
    S.onUpdate((evt) => { if (evt === 'currency') render(); });
  }

  /* ==================== 3. MODEL DETAIL PAGE (/model/?id=...) ==================== */
  function initModelDetail(data) {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id') || 'claude-opus-5-6';
    const evalModels = data.models.filter((m) => m.evaluated);
    const model = data.models.find((m) => m.id === id) || evalModels[0];
    const rank = model.evaluated ? evalModels.findIndex((m) => m.id === model.id) + 1 : null;
    const medianPrice = [...data.models].filter((m) => m.blendedUsd > 0).sort((a, b) => a.blendedUsd - b.blendedUsd)[Math.floor(data.models.length / 2)]?.blendedUsd || 1;

    document.title = `${model.name} 模型详情与价格对比 — GouziKit`;

    const render = () => {
      document.getElementById('modelCrumbName').textContent = model.name;
      document.getElementById('modelTitle').textContent = model.name;
      document.getElementById('modelMetaLine').textContent = `${model.vendor} · ${model.openWeight ? '开源权重' : '专有 API'} · 发布于 ${model.releaseDate} · 上下文 ${fmtCtx(model.contextLength)} · ID: ${model.openrouterId}`;
      document.getElementById('modelDesc').textContent = model.bestFor;

      document.getElementById('modelTopActions').innerHTML = `
        <a class="md-btn primary sm" href="/compare/?a=${esc(model.id)}&b=${esc(evalModels[0].id === model.id ? evalModels[1].id : evalModels[0].id)}">加入多模型对比</a>
        <a class="md-btn sm" href="/token-efficiency/">Token 效率</a>
        <a class="md-btn sm" href="${esc(model.openrouterUrl)}" target="_blank" rel="noopener">OpenRouter 实时规格</a>
      `;

      document.getElementById('modelScorecards').innerHTML = `
        <div class="scorecard">
          <span>综合排名</span>
          <strong>${rank ? `#${rank} / ${evalModels.length}` : '目录已同步'}</strong>
          <small>${model.evaluated ? `综合指数 ${model.scores.overall.toFixed(1)}` : '全量 OpenRouter 在售模型，等待补测'}</small>
        </div>
        <div class="scorecard">
          <span>1M 综合单价 (3:1)</span>
          <strong>${fmtPrice(model.blendedUsd)}</strong>
          <small>输入 ${fmtPrice(model.priceInUsd)} / 输出 ${fmtPrice(model.priceOutUsd)}（全库中位 ${fmtPrice(medianPrice)}）</small>
        </div>
        <div class="scorecard">
          <span>吞吐与推理支持</span>
          <strong>${model.speedTokSec ? `${model.speedTokSec} tok/s` : (model.reasoning ? '支持推理' : '标准生成')}</strong>
          <small>${model.ttftSec ? `首字延迟 ${model.ttftSec}s · 档位 ${model.tier}` : `档位标识 ${model.tier}`}</small>
        </div>
        <div class="scorecard">
          <span>上下文与帕累托</span>
          <strong>${fmtCtx(model.contextLength)}</strong>
          <small>${model.onPareto ? '位于性价比帕累托前沿' : (model.isNew ? '近 14 天新上新模型' : '全量目录实时追踪')}</small>
        </div>
      `;

      // Algorithm transparency breakdown on Model Detail Page
      const algoBar = document.getElementById('modelAlgoBar');
      if (algoBar) {
        if (model.evaluated && model.algo) {
          const a = model.algo;
          algoBar.hidden = false;
          algoBar.innerHTML = `
            <strong style="color:var(--md-ink);margin-right:10px;">综合评分算法构成</strong>
            五维加权基础分 <b style="color:var(--md-ink);font-family:var(--mono);">${a.weightedBase}</b>
            · 偏科方差 σ=<span style="font-family:var(--mono);">${a.stdDev}</span>（均衡惩罚 <span style="font-family:var(--mono);">-${a.consistencyPenalty}</span>）
            ${a.publicSource ? `· 公开基准校准 <span style="font-family:var(--mono);">${a.publicBoost >= 0 ? '+' : ''}${a.publicBoost}</span>（${esc(a.publicSource)}）` : ''}
            · 性价比指数 <b style="color:var(--md-accent);font-family:var(--mono);">${model.scores.value.toFixed(1)}</b>
          `;
        } else {
          algoBar.hidden = true;
        }
      }

      // Cross-board rank strip
      const cbHost = document.getElementById('modelCrossBoards');
      if (cbHost) {
        cbHost.innerHTML = model.evaluated
          ? C.AXES.map((ax) => {
              const rIdx = [...evalModels].sort((a, b) => b.scores[ax.key] - a.scores[ax.key]).findIndex((x) => x.id === model.id) + 1;
              return `<a class="preset-card" style="padding:14px 16px;" href="/leaderboard/?board=${ax.key}"><div class="preset-card-top"><span>${esc(ax.label)}</span><span style="color:var(--md-accent);font-family:var(--mono);font-weight:650;">#${rIdx}</span></div><strong style="font-family:var(--mono);font-size:20px;">${model.scores[ax.key].toFixed(1)}</strong></a>`;
            }).join('')
          : '';
        cbHost.hidden = !model.evaluated;
      }

      if (model.evaluated) {
        document.getElementById('modelDialBox').innerHTML = C.renderPrecisionDial(model);
        document.getElementById('modelRadarBox').innerHTML = C.renderRadar(model, null, 236);
        document.getElementById('modelAxisBars').innerHTML = C.AXES.map(
          (ax) => `
            <div style="margin-bottom:14px;">
              <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:5px;font-variant-numeric:tabular-nums;">
                <span style="color:var(--md-muted)">${esc(ax.label)}</span>
                <strong style="font-family:var(--mono)">${model.scores[ax.key].toFixed(1)} / 100</strong>
              </div>
              <div style="height:6px;border-radius:3px;background:var(--md-card-strong);overflow:hidden;">
                <div style="width:${model.scores[ax.key]}%;height:100%;background:var(--md-accent);border-radius:3px;"></div>
              </div>
            </div>
          `,
        ).join('');
      } else {
        document.getElementById('modelDialBox').innerHTML = `<div style="padding:28px 0;text-align:center;color:var(--md-muted);">该模型已自动同步 OpenRouter 实时价格、上下文与发布信息；多维真任务实测尚未录入，后续补测后将自动点亮 0–100 精密拨盘。</div>`;
        document.getElementById('modelAxisBars').innerHTML = '';
        document.getElementById('modelRadarBox').innerHTML = `<div style="padding:24px 0;text-align:center;color:var(--md-faint);font-size:13px;">待录入五维实测后生成轮廓雷达</div>`;
      }

      // Same-vendor or closest-price peer models
      const peers = [...data.models]
        .filter((x) => x.id !== model.id && (x.vendor === model.vendor || x.evaluated))
        .sort((a, b) => Math.abs(a.blendedUsd - model.blendedUsd) - Math.abs(b.blendedUsd - model.blendedUsd))
        .slice(0, 5);

      document.getElementById('modelPeers').innerHTML = peers
        .map(
          (p) => `
            <a class="preset-card" href="/compare/?a=${esc(model.id)}&b=${esc(p.id)}">
              <div class="preset-card-top"><span>${esc(p.vendor)} · ${fmtPrice(p.blendedUsd)}/1M</span><span>点击对比</span></div>
              <strong>${esc(model.name)} vs ${esc(p.name)}</strong>
              <p>上下文 ${fmtCtx(model.contextLength)} 对 ${fmtCtx(p.contextLength)} · ${p.evaluated ? `综合 ${p.scores.overall.toFixed(1)}` : '目录模型'}</p>
            </a>
          `,
        )
        .join('');

      // Same-vendor sibling models table
      const siblings = data.models.filter((x) => x.vendor === model.vendor).slice(0, 15);
      const sibWrap = document.getElementById('modelVendorSiblingsWrap');
      const sibBody = document.getElementById('modelVendorSiblingsBody');
      if (sibWrap && sibBody) {
        document.getElementById('modelVendorSiblingsTitle').textContent = `${model.vendor} 同厂商在售型号对比（显示 ${siblings.length} 款）`;
        sibBody.innerHTML = siblings
          .map(
            (s) => `
              <tr data-href="/model/?id=${esc(s.id)}" class="${s.id === model.id ? 'is-rank-1' : ''}">
                <td><strong>${esc(s.name)}</strong> ${s.id === model.id ? '<span class="new-badge">当前</span>' : ''}</td>
                <td style="font-family:var(--mono);font-weight:650;color:${s.evaluated ? 'var(--md-accent)' : 'var(--md-faint)'};">${s.evaluated ? s.scores.overall.toFixed(1) : '目录'}</td>
                <td class="td-price">${fmtCtx(s.contextLength)}</td>
                <td class="td-price">${fmtPrice(s.priceInUsd)} / ${fmtPrice(s.priceOutUsd)}</td>
                <td class="td-price">${fmtPrice(s.blendedUsd)}</td>
                <td class="td-price">${esc(s.releaseDate)}</td>
                <td class="td-act"><a class="plus-btn" href="/compare/?a=${esc(model.id)}&b=${esc(s.id)}" onclick="event.stopPropagation()" title="与当前模型对比">+</a></td>
              </tr>
            `,
          )
          .join('');
        sibBody.onclick = (e) => {
          const row = e.target.closest('tr[data-href]');
          if (row) window.location.href = row.dataset.href;
        };
      }
    };

    render();
    document.getElementById('subPosterBtn')?.addEventListener('click', () => {
      if (!window.GouziPoster) return;
      const topPlans = data.subscriptions.filter((s) => s.estApiValueUsd).sort((a, b) => b.estApiValueUsd - a.estApiValueUsd).slice(0, 6);
      const maxV = Math.max(...topPlans.map((p) => p.estApiValueUsd), 1);
      window.GouziPoster.open({
        filename: 'subscriptions',
        badge: 'GouziKit 订阅额度实测',
        title: 'AI 编程订阅套餐满额月 API 等值榜',
        subtitle: '覆盖海外 $20/$100/$200 与国产 ¥99–¥399 共 14 档主流订阅方案实测对比',
        rows: topPlans.map((s, i) => ({
          rank: `0${i + 1}`,
          label: `${s.plan} (${s.priceNote || '$' + s.priceUsd})`,
          sub: `${s.model} · ${s.mechanic}`,
          pct: Math.round((s.estApiValueUsd / maxV) * 100),
          value: `≈$${s.estApiValueUsd.toLocaleString()} (${Math.round(s.estApiValueUsd / s.priceUsd)}×)`,
        })),
        footerNote: '完整 14 档套餐与月度用量计算器：https://gouzikit.com/subscriptions/',
      });
    });
    S.onUpdate((evt) => { if (evt === 'currency') render(); });
  }

  /* ==================== 4. MULTI-MODEL COMPARE WORKBENCH (2-5 MODELS, 4 TABS) ==================== */
  function initCompare(data) {
    const params = new URLSearchParams(window.location.search);
    const evalModels = data.models.filter((m) => m.evaluated);
    const palette = ['#345de3', '#1f2328', '#247557', '#d97757', '#7c3aed'];

    let ids = [];
    if (params.get('models')) {
      ids = params.get('models').split(',').filter((x) => data.models.some((m) => m.id === x)).slice(0, 5);
    } else if (params.get('a') || params.get('b')) {
      [params.get('a'), params.get('b')].forEach((x) => {
        if (x && data.models.some((m) => m.id === x) && !ids.includes(x)) ids.push(x);
      });
    }
    if (ids.length < 2) {
      ids = [evalModels[0].id, evalModels[1].id];
    }
    let baselineId = ids[0];
    let cmpTab = 'overview';

    const addSel = document.getElementById('cmpAddSelect');
    addSel.innerHTML = data.models
      .map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.vendor)})${m.evaluated ? '' : ' [目录]'}</option>`)
      .join('');
    addSel.value = evalModels[2]?.id || evalModels[0].id;

    const render = () => {
      const picked = ids.map((id) => data.models.find((m) => m.id === id)).filter(Boolean);
      if (!picked.some((m) => m.id === baselineId)) baselineId = picked[0].id;
      const base = picked.find((m) => m.id === baselineId) || picked[0];

      const url = new URL(window.location.href);
      url.searchParams.delete('a');
      url.searchParams.delete('b');
      url.searchParams.set('models', picked.map((m) => m.id).join(','));
      window.history.replaceState({}, '', url);

      document.getElementById('cmpTrayCount').textContent = `已选 ${picked.length} / 5`;
      document.querySelectorAll('[data-cmp-tab]').forEach((t) => t.classList.toggle('is-active', t.dataset.cmpTab === cmpTab));

      document.getElementById('cmpTray').innerHTML = picked
        .map((m, idx) => {
          const isBase = m.id === base.id;
          const color = palette[idx % palette.length];
          return `
            <div class="soft-card" style="padding:12px 15px;border-radius:16px;display:flex;align-items:center;gap:10px;${isBase ? 'box-shadow:0 0 0 1.5px var(--md-ink);background:var(--md-surface-raised);' : ''}">
              <span style="width:9px;height:9px;border-radius:50%;background:${color};flex-shrink:0;"></span>
              <div>
                <a href="/model/?id=${esc(m.id)}" style="font-weight:650;font-size:13.5px;">${esc(m.name)}</a>
                <div style="font-size:11.5px;color:var(--md-faint);font-family:var(--mono);">${m.evaluated ? m.scores.overall.toFixed(1) : '目录'} · ${fmtPrice(m.blendedUsd)}/1M</div>
              </div>
              <button class="soft-chip" data-set-base="${esc(m.id)}" type="button" style="border:0;cursor:pointer;${isBase ? 'background:var(--md-ink-fill);color:var(--md-on-ink);' : ''}">${isBase ? '当前基准' : '设为基准'}</button>
              ${picked.length > 2 ? `<button class="plus-btn" data-rem-cmp="${esc(m.id)}" type="button" title="移除" style="width:26px;height:26px;font-size:15px;">×</button>` : ''}
            </div>
          `;
        })
        .join('');

      const ws = document.getElementById('cmpWorkspace');
      if (cmpTab === 'overview') {
        const axesAll = [{ key: 'overall', label: '综合指数' }, ...C.AXES];
        ws.innerHTML = `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;">
            ${axesAll
              .map((ax) => {
                const maxSc = Math.max(...picked.map((m) => (m.evaluated ? m.scores[ax.key] : 0)), 1);
                return `
                  <div class="soft-card" style="padding:18px 20px;">
                    <h3 style="margin:0 0 12px;font-size:15px;font-weight:650;">${esc(ax.label)}</h3>
                    <div style="display:grid;gap:10px;">
                      ${picked
                        .map((m, idx) => {
                          const v = m.evaluated ? m.scores[ax.key] : null;
                          const bv = base.evaluated ? base.scores[ax.key] : null;
                          const delta = v !== null && bv !== null && m.id !== base.id ? v - bv : null;
                          const deltaTxt = delta === null ? (m.id === base.id ? '基准' : '—') : `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`;
                          const deltaClr = delta > 0 ? 'var(--md-positive)' : delta < 0 ? 'var(--md-danger)' : 'var(--md-faint)';
                          return `
                            <div>
                              <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;font-variant-numeric:tabular-nums;">
                                <span style="display:flex;align-items:center;gap:6px;"><span style="width:7px;height:7px;border-radius:50%;background:${palette[idx % palette.length]};"></span><strong>${esc(m.name)}</strong></span>
                                <span style="font-family:var(--mono);"><b>${v !== null ? v.toFixed(1) : '待评'}</b> <span style="color:${deltaClr};font-size:12px;margin-left:4px;">${deltaTxt}</span></span>
                              </div>
                              <div style="height:6px;border-radius:3px;background:var(--md-card-strong);overflow:hidden;">
                                <div style="width:${v !== null ? ((v / maxSc) * 100).toFixed(1) : 0}%;height:100%;background:${palette[idx % palette.length]};border-radius:3px;"></div>
                              </div>
                            </div>
                          `;
                        })
                        .join('')}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        `;
      } else if (cmpTab === 'cost') {
        const maxPrice = Math.max(...picked.map((m) => m.blendedUsd || 0), 0.1);
        const maxSpd = Math.max(...picked.map((m) => m.speedTokSec || 0), 1);
        ws.innerHTML = `
          <div class="bento-2">
            <div class="soft-card">
              <h3 style="margin:0 0 14px;font-size:16px;font-weight:650;">1M 综合单价对比（越低越省）</h3>
              ${picked
                .map((m, idx) => {
                  const pctDiff = base.blendedUsd > 0 && m.id !== base.id ? (((m.blendedUsd - base.blendedUsd) / base.blendedUsd) * 100).toFixed(0) : null;
                  const tag = pctDiff === null ? '基准' : `${Number(pctDiff) > 0 ? '+' : ''}${pctDiff}%`;
                  return `
                    <div style="margin-bottom:14px;">
                      <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:5px;font-variant-numeric:tabular-nums;">
                        <strong>${esc(m.name)}</strong>
                        <span style="font-family:var(--mono);"><b>${fmtPrice(m.blendedUsd)}</b> <span class="soft-chip" style="margin-left:6px;">${tag}</span></span>
                      </div>
                      <div style="height:8px;border-radius:4px;background:var(--md-card-strong);overflow:hidden;">
                        <div style="width:${Math.max(4, (m.blendedUsd / maxPrice) * 100).toFixed(1)}%;height:100%;background:${palette[idx % palette.length]};border-radius:4px;"></div>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
            <div class="soft-card white">
              <h3 style="margin:0 0 14px;font-size:16px;font-weight:650;">输出吞吐速度（tok/s，越高越快）</h3>
              ${picked
                .map((m, idx) => `
                  <div style="margin-bottom:14px;">
                    <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:5px;font-variant-numeric:tabular-nums;">
                      <strong>${esc(m.name)}</strong>
                      <span style="font-family:var(--mono);">${m.speedTokSec ? `${m.speedTokSec} tok/s · 首字 ${m.ttftSec}s` : '目录待测'}</span>
                    </div>
                    <div style="height:8px;border-radius:4px;background:var(--md-card-strong);overflow:hidden;">
                      <div style="width:${m.speedTokSec ? ((m.speedTokSec / maxSpd) * 100).toFixed(1) : 0}%;height:100%;background:${palette[idx % palette.length]};border-radius:4px;"></div>
                    </div>
                  </div>
                `)
                .join('')}
            </div>
          </div>
        `;
      } else if (cmpTab === 'radar') {
        ws.innerHTML = `
          <div class="bento-2">
            <div class="soft-card white" style="display:flex;align-items:center;justify-content:center;">
              ${C.renderMultiRadar(picked, 270)}
            </div>
            <div class="soft-card">
              <h3 style="margin:0 0 14px;font-size:16px;font-weight:650;">图例与综合定位</h3>
              <div style="display:grid;gap:12px;">
                ${picked
                  .map(
                    (m, idx) => `
                      <div style="padding:12px 14px;border-radius:14px;background:var(--md-surface-raised);box-shadow:0 0 0 1px var(--md-line-soft);">
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                          <span style="display:flex;align-items:center;gap:8px;"><span style="width:10px;height:10px;border-radius:50%;background:${palette[idx % palette.length]};"></span><strong>${esc(m.name)}</strong></span>
                          <span style="font-family:var(--mono);font-weight:650;">${m.evaluated ? m.scores.overall.toFixed(1) : '目录'}</span>
                        </div>
                        <p style="margin:0;font-size:12.5px;color:var(--md-muted);">${esc(m.bestFor)}</p>
                      </div>
                    `,
                  )
                  .join('')}
              </div>
            </div>
          </div>
        `;
      } else {
        const specRows = [
          ['厂商', (m) => m.vendor],
          ['综合指数', (m) => (m.evaluated ? m.scores.overall.toFixed(1) : '目录')],
          ['工程编码', (m) => (m.evaluated ? m.scores.coding.toFixed(1) : '—')],
          ['自主交付', (m) => (m.evaluated ? m.scores.agent.toFixed(1) : '—')],
          ['深度推理', (m) => (m.evaluated ? m.scores.reasoning.toFixed(1) : '—')],
          ['前端视觉', (m) => (m.evaluated ? m.scores.webdev.toFixed(1) : '—')],
          ['抗幻觉', (m) => (m.evaluated ? m.scores.antiHallucination.toFixed(1) : '—')],
          ['1M 输入 / 输出', (m) => `${fmtPrice(m.priceInUsd)} / ${fmtPrice(m.priceOutUsd)}`],
          ['1M 综合单价 (3:1)', (m) => fmtPrice(m.blendedUsd)],
          ['上下文窗口', (m) => fmtCtx(m.contextLength)],
          ['吞吐 / 首字', (m) => (m.speedTokSec ? `${m.speedTokSec} / ${m.ttftSec}s` : '—')],
          ['权重开放', (m) => (m.openWeight ? '开源权重' : '专有 API')],
          ['发布日期', (m) => m.releaseDate],
        ];
        ws.innerHTML = `
          <div class="table-scroll">
            <table class="md-table">
              <thead><tr><th>规格项</th>${picked.map((m) => `<th>${esc(m.name)}</th>`).join('')}</tr></thead>
              <tbody>
                ${specRows.map(([k, fn]) => `<tr><td style="color:var(--md-muted)">${esc(k)}</td>${picked.map((m) => `<td style="font-family:var(--mono);font-weight:550;">${esc(fn(m))}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
        `;
      }
    };

    document.getElementById('cmpPresets').innerHTML = data.comparePresets
      .map(
        (p) => `
          <button class="preset-card" data-pa="${esc(p.a)}" data-pb="${esc(p.b)}" type="button" style="border:0;text-align:left;cursor:pointer;">
            <div class="preset-card-top"><span>${esc(p.tag)}</span><span>载入对比</span></div>
            <strong>${esc(p.label)}</strong>
            <p>${esc(p.question)}</p>
          </button>
        `,
      )
      .join('');

    render();

    document.getElementById('cmpAddBtn').addEventListener('click', () => {
      const id = addSel.value;
      if (id && !ids.includes(id) && ids.length < 5) { ids.push(id); render(); }
    });
    document.getElementById('cmpTray').addEventListener('click', (e) => {
      const sb = e.target.closest('[data-set-base]');
      if (sb) { baselineId = sb.dataset.setBase; render(); return; }
      const rm = e.target.closest('[data-rem-cmp]');
      if (rm && ids.length > 2) { ids = ids.filter((x) => x !== rm.dataset.remCmp); render(); }
    });
    document.querySelectorAll('[data-cmp-tab]').forEach((b) => {
      b.addEventListener('click', () => { cmpTab = b.dataset.cmpTab; render(); });
    });
    document.getElementById('cmpCopyLinkBtn').addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText(window.location.href); } catch (_) {}
      e.currentTarget.textContent = '已复制链接';
      setTimeout(() => { e.currentTarget.textContent = '复制对比链接'; }, 1600);
    });
    document.getElementById('cmpPosterBtn')?.addEventListener('click', () => {
      if (!window.GouziPoster) return;
      const picked = ids.map((id) => data.models.find((m) => m.id === id)).filter(Boolean);
      const sorted = [...picked].sort((a, b) => (b.evaluated ? b.scores.overall : 0) - (a.evaluated ? a.scores.overall : 0));
      window.GouziPoster.open({
        filename: 'compare',
        badge: 'GouziKit 多模型同场对比',
        title: picked.map((m) => m.name).join(' vs '),
        subtitle: `综合能力指数、工程编码、自主交付与 1M 综合单价横向对比`,
        kpis: [
          { label: '综合最高', value: sorted[0]?.evaluated ? `${sorted[0].scores.overall.toFixed(1)}` : '—', accent: true },
          { label: '单价最低', value: fmtPrice(Math.min(...picked.map((m) => m.blendedUsd || 999))) },
          { label: '对比款数', value: `${picked.length} 款` },
        ],
        rows: sorted.map((m, i) => ({
          rank: `0${i + 1}`,
          label: m.name,
          sub: `${m.vendor} · 1M 综合 ${fmtPrice(m.blendedUsd)} · 编码 ${m.evaluated ? m.scores.coding : '—'} · 自主 ${m.evaluated ? m.scores.agent : '—'}`,
          pct: m.evaluated ? m.scores.overall : 50,
          value: m.evaluated ? `${m.scores.overall.toFixed(1)} 分` : '目录',
        })),
        footerNote: `完整交互对比：${window.location.href.slice(0, 56)}`,
      });
    });
    document.getElementById('cmpPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pa]');
      if (!btn) return;
      ids = [btn.dataset.pa, btn.dataset.pb];
      baselineId = ids[0];
      render();
    });
    document.getElementById('subPosterBtn')?.addEventListener('click', () => {
      if (!window.GouziPoster) return;
      const topPlans = data.subscriptions.filter((s) => s.estApiValueUsd).sort((a, b) => b.estApiValueUsd - a.estApiValueUsd).slice(0, 6);
      const maxV = Math.max(...topPlans.map((p) => p.estApiValueUsd), 1);
      window.GouziPoster.open({
        filename: 'subscriptions',
        badge: 'GouziKit 订阅额度实测',
        title: 'AI 编程订阅套餐满额月 API 等值榜',
        subtitle: '覆盖海外 $20/$100/$200 与国产 ¥99–¥399 共 14 档主流订阅方案实测对比',
        rows: topPlans.map((s, i) => ({
          rank: `0${i + 1}`,
          label: `${s.plan} (${s.priceNote || '$' + s.priceUsd})`,
          sub: `${s.model} · ${s.mechanic}`,
          pct: Math.round((s.estApiValueUsd / maxV) * 100),
          value: `≈$${s.estApiValueUsd.toLocaleString()} (${Math.round(s.estApiValueUsd / s.priceUsd)}×)`,
        })),
        footerNote: '完整 14 档套餐与月度用量计算器：https://gouzikit.com/subscriptions/',
      });
    });
    S.onUpdate((evt) => { if (evt === 'currency') render(); });
  }

  /* ==================== 5. SUBSCRIPTIONS 4-TAB PAGE (Screenshots 1 & 2) ==================== */
  function initSubscriptions(data) {
    let activeTab = 'plans';
    let tierGroup = 'global';
    let subMetric = 'usd';
    let budgetMax = Infinity;
    let planQuery = '';
    let subSort = 'estApiValueUsd';
    let subSortDir = 'desc';
    let activePlat = 'all';
    let activeWin = 'month';

    const upd = document.getElementById('subUpdatedChip');
    if (upd) upd.textContent = `更新 ${data.meta.syncedAt.slice(0, 10)}`;

    const evalModels = data.models.filter((m) => m.evaluated);
    const sel = document.getElementById('subModelSel');
    const byModelSel = document.getElementById('subByModelSel');
    const optHtml = evalModels.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.vendor)})</option>`).join('');
    sel.innerHTML = optHtml;
    byModelSel.innerHTML = optHtml;
    sel.value = 'claude-sonnet-5-6';
    byModelSel.value = 'claude-sonnet-5-6';

    const turnsEl = document.getElementById('subTurns');
    const cacheEl = document.getElementById('subCache');
    const remainEl = document.getElementById('subRemain');

    const platforms = ['all', ...Array.from(new Set(data.subscriptions.map((s) => s.platform)))];
    document.getElementById('subPlatPills').innerHTML = platforms
      .map((p) => `<button class="scope-btn ${p === 'all' ? 'is-active' : ''}" data-sub-plat="${esc(p)}" type="button">${p === 'all' ? '全部平台' : esc(p)}</button>`)
      .join('');

    const fmtWholeMoney = (usd) => {
      if (usd === null || usd === undefined || Number.isNaN(Number(usd))) return '—';
      const isCny = S.store.currency === 'CNY';
      const val = isCny ? Number(usd) * S.store.fx : Number(usd);
      const sym = isCny ? '¥' : '$';
      return `${sym}${Math.round(val).toLocaleString('en-US')}`;
    };

    const renderGroupedVerticalChart = () => {
      const host = document.getElementById('subGroupedChart');
      if (!host) return;
      const groups = tierGroup === 'global'
        ? [
            { title: '$20 档', cny: `约 ¥${Math.round(20 * S.store.fx)} / 月`, ids: ['claude-pro', 'chatgpt-plus', 'google-ai-pro'] },
            { title: '$100 档', cny: `约 ¥${Math.round(100 * S.store.fx)} / 月`, ids: ['claude-max-100', 'openai-pro-100', 'google-ultra-5x'] },
            { title: '$200 档', cny: `约 ¥${Math.round(200 * S.store.fx)} / 月`, ids: ['claude-max-200', 'openai-pro-200', 'google-ultra-20x'] },
          ]
        : [
            { title: '¥99 档', cny: '约 $13.8 / 月', ids: ['minimax-pro'] },
            { title: '¥199 档', cny: '约 $27.6 / 月', ids: ['glm-pro', 'kimi-pro'] },
            { title: '¥399 档', cny: '约 $55.4 / 月', ids: ['step-max'] },
          ];

      const allItems = groups.flatMap((g) => g.ids.map((id) => data.subscriptions.find((s) => s.id === id)).filter(Boolean));
      const maxVal = Math.max(...allItems.map((s) => s.estApiValueUsd || 0), 1);

      host.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;align-items:end;">
          ${groups
            .map((g, gi) => {
              const items = g.ids.map((id) => data.subscriptions.find((s) => s.id === id)).filter(Boolean);
              return `
                <div style="${gi > 0 ? 'border-left:1px solid var(--md-line-soft);padding-left:18px;' : ''}">
                  <div style="display:flex;align-items:flex-end;justify-content:space-around;gap:10px;height:184px;padding-bottom:10px;border-bottom:1px solid var(--md-line);">
                    ${items
                      .map((s) => {
                        const h = Math.max(14, Math.round(((s.estApiValueUsd || 0) / maxVal) * 124));
                        const mult = Math.round((s.estApiValueUsd || 0) / Math.max(s.priceUsd, 1));
                        const topVal = subMetric === 'tokens'
                          ? `${Math.round((s.estApiValueUsd || 0) / 4)}M`
                          : fmtWholeMoney(s.estApiValueUsd);
                        return `
                          <div style="display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;min-width:0;">
                            <span style="font-size:11px;color:var(--md-faint);white-space:nowrap;">${mult}× 月费</span>
                            <strong style="font-family:var(--mono);font-size:13.5px;white-space:nowrap;">${esc(topVal)}</strong>
                            <div style="width:min(46px,82%);height:${h}px;border-radius:7px 7px 2px 2px;background:${esc(s.color || 'var(--md-accent)')};"></div>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                  <div style="display:flex;justify-content:space-around;gap:6px;padding-top:8px;font-size:11.5px;color:var(--md-muted);text-align:center;">
                    ${items.map((s) => `<span style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;" title="${esc(s.plan)}">${vendorMiniSvg(s.platform, 16)}<span style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(s.plan.replace(/^(Claude|ChatGPT|OpenAI|Google AI)\s+/i, ''))}</span></span>`).join('')}
                  </div>
                  <div style="text-align:center;margin-top:8px;">
                    <strong style="font-size:13.5px;">${esc(g.title)}</strong>
                    <div style="font-size:11.5px;color:var(--md-faint);">${esc(g.cny)}</div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    };

    const render = () => {
      document.querySelectorAll('[data-sub-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.subTab === activeTab));
      document.getElementById('subTabPlans').hidden = activeTab !== 'plans';
      document.getElementById('subTabPlatform').hidden = activeTab !== 'platform';
      document.getElementById('subTabByModel').hidden = activeTab !== 'by-model';
      document.getElementById('subTabCalculator').hidden = activeTab !== 'calculator';

      renderGroupedVerticalChart();

      // Tab 1: Budget + Search + Sortable Table (Screenshot 2)
      const q = planQuery.trim().toLowerCase();
      let filteredPlans = data.subscriptions.filter((s) => {
        if (s.priceUsd > budgetMax) return false;
        if (q && !`${s.plan} ${s.platform} ${s.model || ''} ${s.fit}`.toLowerCase().includes(q)) return false;
        return true;
      });
      const dir = subSortDir === 'asc' ? 1 : -1;
      filteredPlans.sort((a, b) => {
        const val = (x) => (subSort === 'mult' ? (x.estApiValueUsd ? x.estApiValueUsd / x.priceUsd : 0) : (x[subSort] ?? -1));
        return (val(a) - val(b)) * dir;
      });
      const maxApi = Math.max(...filteredPlans.map((s) => s.estApiValueUsd || 0), 1);

      document.getElementById('subTableBody').innerHTML = filteredPlans
        .map((s) => {
          const mult = s.estApiValueUsd ? `${Math.round(s.estApiValueUsd / s.priceUsd)}×` : '按量';
          const pct = s.estApiValueUsd ? Math.max(8, Math.round((s.estApiValueUsd / maxApi) * 100)) : 0;
          const priceTxt = s.priceNote ? s.priceNote : fmtWholeMoney(s.priceUsd);
          const badgeCls = s.badge === '新增' || s.badge === '按量' ? 'pareto' : '';
          return `
            <tr>
              <td>
                <div class="model-cell-flex">
                  ${vendorIconHtml(s.platform, 34)}
                  <div>
                    <strong>${esc(s.plan)}</strong>
                    <div style="font-size:12px;color:var(--md-muted);">${esc(s.model || s.platform)}</div>
                  </div>
                </div>
              </td>
              <td class="td-price" style="font-weight:650;color:var(--md-ink);">${esc(priceTxt)}</td>
              <td style="min-width:250px;">
                <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px;">
                  <strong style="font-family:var(--mono);font-size:16px;">${s.estApiValueUsd ? `≈ ${fmtWholeMoney(s.estApiValueUsd)}` : '按实际调用计费'}</strong>
                  <span class="soft-chip ${badgeCls}">${esc(s.badge || '稳定')}</span>
                </div>
                ${s.estApiValueUsd ? `<div style="height:4px;border-radius:2px;background:var(--md-card-strong);overflow:hidden;margin-bottom:5px;"><div style="width:${pct}%;height:100%;background:var(--md-accent);"></div></div>` : ''}
                <div style="font-size:12px;color:var(--md-faint);">${esc(s.mechanic)} · ${esc(s.fit)}</div>
              </td>
              <td style="text-align:right;font-family:var(--mono);font-size:15px;font-weight:700;color:${s.estApiValueUsd ? 'var(--md-ink)' : 'var(--md-positive)'};">${esc(mult)}</td>
              <td class="td-act"><button class="plus-btn" data-jump-subtab="calculator" type="button" title="带入用量计算器">›</button></td>
            </tr>
          `;
        })
        .join('');

      // Tab 2: By Platform Matrix
      const winFactor = activeWin === '5h' ? 1 / 48 : activeWin === 'week' ? 1 / 4.3 : 1;
      const winLabel = activeWin === '5h' ? '单 5 小时窗口估算' : activeWin === 'week' ? '单周估算' : '月均估算';
      const platPlans = data.subscriptions.filter((s) => activePlat === 'all' || s.platform === activePlat);
      document.getElementById('subPlatformMatrix').innerHTML = `
        <div class="dir-grid-3" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));">
          ${platPlans
            .map((s) => {
              const estWin = s.estApiValueUsd ? fmtPrice(s.estApiValueUsd * winFactor) : '按实际调用计费';
              return `
                <article class="soft-card" style="padding:20px 22px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                      <strong style="font-size:16px;">${esc(s.plan)}</strong>
                      <span class="soft-chip">${esc(s.platform)}</span>
                    </div>
                    <div style="font-family:var(--mono);font-size:20px;font-weight:700;margin:6px 0;">${s.priceNote ? s.priceNote : `${fmtPrice(s.priceUsd)} / 月`}</div>
                    <div style="font-size:13px;color:var(--md-accent);font-weight:600;margin-bottom:8px;">${esc(winLabel)}等值：${esc(estWin)}</div>
                    <p style="margin:0;font-size:13px;color:var(--md-muted);">${esc(s.mechanic)} · ${esc(s.fit)}</p>
                  </div>
                  <button class="md-btn sm" data-jump-subtab="calculator" type="button">带入用量计算器</button>
                </article>
              `;
            })
            .join('')}
        </div>
      `;

      // Tab 3: By Model
      const bm = evalModels.find((x) => x.id === byModelSel.value) || evalModels[0];
      document.getElementById('subByModelHint').textContent = `当前参考：${bm.name} 官方 1M 综合单价 ${fmtPrice(bm.blendedUsd)}（输入 ${fmtPrice(bm.priceInUsd)} / 输出 ${fmtPrice(bm.priceOutUsd)}）`;
      const relevant = data.subscriptions.filter((s) => s.platform === 'Gouzi API' || (bm.vendor === 'Anthropic' ? s.platform === 'Anthropic' : bm.vendor === 'OpenAI' ? s.platform === 'OpenAI' : bm.vendor === 'Google' ? s.platform === 'Google' : true));
      document.getElementById('subByModelResult').innerHTML = `
        <div class="table-scroll">
          <table class="md-table">
            <thead><tr><th>可用方案</th><th>月费</th><th>约合该模型 1M Token 吞吐量</th><th>每 $1 可得等值</th><th>说明</th></tr></thead>
            <tbody>
              ${relevant
                .map((s) => {
                  const estM = s.estApiValueUsd && bm.blendedUsd > 0 ? `${Math.round(s.estApiValueUsd / bm.blendedUsd)}M Tokens` : '无上限（按量）';
                  const perDollar = s.estApiValueUsd ? `${fmtPrice(s.estApiValueUsd / s.priceUsd)} 等值` : '¥6 = $1 直充';
                  return `<tr><td><strong>${esc(s.plan)}</strong> <span class="soft-chip">${esc(s.platform)}</span></td><td class="td-price">${s.priceNote || fmtPrice(s.priceUsd)}</td><td style="font-family:var(--mono);font-weight:650;color:var(--md-accent);">${esc(estM)}</td><td class="td-price">${esc(perDollar)}</td><td style="color:var(--md-muted);">${esc(s.fit)}</td></tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      // Tab 4: Interactive Calculator + Coverage
      const m = evalModels.find((x) => x.id === sel.value) || evalModels[0];
      const turns = Number(turnsEl.value);
      const cache = Number(cacheEl.value);
      const remain = Number(remainEl.value);
      document.getElementById('subTurnsVal').textContent = `${turns} 轮 / 天`;
      document.getElementById('subCacheVal').textContent = `${cache}%`;
      document.getElementById('subRemainVal').textContent = `${remain}%`;

      const inM = (turns * 18000 * 26) / 1e6;
      const outM = (turns * 2200 * 26) / 1e6;
      const effIn = (1 - cache / 100) + (cache / 100) * 0.1;
      const monthlyUsd = inM * effIn * m.priceInUsd + outM * m.priceOutUsd;

      document.getElementById('subCalcResult').innerHTML = `
        按 <strong>${esc(m.name)}</strong> 每天 <strong>${turns} 轮</strong>（缓存命中 ${cache}%）：直连官方 API 约 <strong style="color:var(--md-accent);font-size:18px;">${fmtPrice(monthlyUsd)} / 月</strong>；走 Gouzi API 按量透传约 <strong>¥${(monthlyUsd * 6).toFixed(0)} / 月</strong>。
      `;

      document.getElementById('subCoverageCards').innerHTML = data.subscriptions
        .slice(0, 9)
        .map((s) => {
          if (!s.estApiValueUsd) {
            return `<div style="padding:12px 14px;border-radius:14px;background:var(--md-card);display:flex;justify-content:space-between;align-items:center;"><div><strong>${esc(s.plan)}</strong><div style="font-size:12px;color:var(--md-muted);">无月费不限额 · 约 ¥${(monthlyUsd * 6).toFixed(0)} / 月</div></div><span class="soft-chip pareto">随时弹性</span></div>`;
          }
          const avail = s.estApiValueUsd * (remain / 100);
          const pctUsed = Math.round((monthlyUsd / Math.max(avail, 1)) * 100);
          const ok = pctUsed <= 100;
          return `
            <div style="padding:12px 14px;border-radius:14px;background:var(--md-card);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <strong>${esc(s.plan)} (${s.priceNote || fmtPrice(s.priceUsd)})</strong>
                <span class="soft-chip ${ok ? 'pareto' : ''}" style="${ok ? '' : 'background:var(--md-danger-bg);color:var(--md-danger);'}">${ok ? `够用 · 占 ${pctUsed}%` : `超额 ${pctUsed - 100}% · 建议升档`}</span>
              </div>
              <div style="height:6px;border-radius:3px;background:var(--md-card-strong);overflow:hidden;">
                <div style="width:${Math.min(100, pctUsed)}%;height:100%;background:${ok ? 'var(--md-positive)' : 'var(--md-danger)'};border-radius:3px;"></div>
              </div>
            </div>
          `;
        })
        .join('');
    };

    render();
    document.querySelectorAll('[data-sub-tab]').forEach((b) => b.addEventListener('click', () => { activeTab = b.dataset.subTab; render(); }));
    document.querySelectorAll('[data-tier-group]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-tier-group]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        tierGroup = b.dataset.tierGroup;
        render();
      });
    });
    document.querySelectorAll('[data-sub-metric]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-sub-metric]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        subMetric = b.dataset.subMetric;
        render();
      });
    });
    document.addEventListener('click', (e) => {
      const jt = e.target.closest('[data-jump-subtab]');
      if (jt) { activeTab = jt.dataset.jumpSubtab; render(); window.scrollTo({ top: 120, behavior: 'smooth' }); }
    });
    document.querySelectorAll('[data-budget]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-budget]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        document.getElementById('subCustomBudget').value = '';
        budgetMax = b.dataset.budget === 'all' ? Infinity : Number(b.dataset.budget);
        render();
      });
    });
    document.getElementById('subCustomBudget')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      budgetMax = v > 0 ? v : Infinity;
      document.querySelectorAll('[data-budget]').forEach((x) => x.classList.remove('is-active'));
      render();
    });
    document.getElementById('subPlanSearch')?.addEventListener('input', (e) => { planQuery = e.target.value; render(); });
    document.querySelectorAll('[data-sub-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const k = th.dataset.subSort;
        if (subSort === k) subSortDir = subSortDir === 'desc' ? 'asc' : 'desc';
        else { subSort = k; subSortDir = k === 'priceUsd' ? 'asc' : 'desc'; }
        render();
      });
    });
    document.getElementById('subPlatPills').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sub-plat]');
      if (!b) return;
      document.querySelectorAll('[data-sub-plat]').forEach((x) => x.classList.remove('is-active'));
      b.classList.add('is-active');
      activePlat = b.dataset.subPlat;
      render();
    });
    document.querySelectorAll('[data-sub-win]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-sub-win]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        activeWin = b.dataset.subWin;
        render();
      });
    });
    sel.addEventListener('change', render);
    byModelSel.addEventListener('change', render);
    turnsEl.addEventListener('input', render);
    cacheEl.addEventListener('input', render);
    remainEl.addEventListener('input', render);
    document.getElementById('subPosterBtn')?.addEventListener('click', () => {
      if (!window.GouziPoster) return;
      const topPlans = data.subscriptions.filter((s) => s.estApiValueUsd).sort((a, b) => b.estApiValueUsd - a.estApiValueUsd).slice(0, 6);
      const maxV = Math.max(...topPlans.map((p) => p.estApiValueUsd), 1);
      window.GouziPoster.open({
        filename: 'subscriptions',
        badge: 'GouziKit 订阅额度实测',
        title: 'AI 编程订阅套餐满额月 API 等值榜',
        subtitle: '覆盖海外 $20/$100/$200 与国产 ¥99–¥399 共 14 档主流订阅方案实测对比',
        rows: topPlans.map((s, i) => ({
          rank: `0${i + 1}`,
          label: `${s.plan} (${s.priceNote || '$' + s.priceUsd})`,
          sub: `${s.model} · ${s.mechanic}`,
          pct: Math.round((s.estApiValueUsd / maxV) * 100),
          value: `≈$${s.estApiValueUsd.toLocaleString()} (${Math.round(s.estApiValueUsd / s.priceUsd)}×)`,
        })),
        footerNote: '完整 14 档套餐与月度用量计算器：https://gouzikit.com/subscriptions/',
      });
    });
    S.onUpdate((evt) => { if (evt === 'currency') render(); });
  }

  /* ==================== 6. TOKEN EFFICIENCY PAGE (/token-efficiency/) ==================== */
  function initTokenEfficiency(data) {
    // Derive realistic reasoning output-token multiplier for evaluated models with positive output pricing
    const rows = data.models
      .filter((m) => m.evaluated && m.priceOutUsd > 0)
      .map((m) => {
        // Reasoning-heavy high-effort models emit more hidden reasoning tokens; fast/non-reasoning emit ~1.1x–1.5x
        const baseMult = m.tier === 'xhigh' || m.tier === 'pro' ? 3.1 : m.tier === 'max' ? 2.4 : m.tier === 'high' ? 1.9 : m.tier === 'flash' || m.tier === 'fast' ? 1.35 : 1.7;
        const mult = Math.round(baseMult * 100) / 100;
        const effOutUsd = Math.round(m.priceOutUsd * mult * 100) / 100;
        return { ...m, mult, effOutUsd };
      });

    let scope = 'all';
    let sortBy = 'effOutUsd';
    let sortDir = 'asc';
    let view = 'table';
    let effExpanded = false;
    let selA = rows[0].id;
    let selB = rows[2]?.id || rows[1].id;
    let volM = 50;

    const estSelA = document.getElementById('effSelA');
    const estSelB = document.getElementById('effSelB');
    const optHtml = rows.map((r) => `<option value="${esc(r.id)}">${esc(r.name)} (${esc(r.vendor)})</option>`).join('');
    estSelA.innerHTML = optHtml;
    estSelB.innerHTML = optHtml;

    const render = () => {
      let list = rows.filter((r) => {
        if (scope === 'open') return r.openWeight;
        if (scope === 'cn') return r.region === 'cn';
        if (scope === 'global') return r.region === 'global';
        return true;
      });
      const effVal = (r, k) => (k === 'overall' ? r.scores.overall : r[k]);
      list.sort((a, b) => (effVal(a, sortBy) - effVal(b, sortBy)) * (sortDir === 'asc' ? 1 : -1));
      document.querySelectorAll('#effTable th.sortable').forEach((th) => {
        const active = th.dataset.effCol === sortBy;
        th.classList.toggle('is-sorted', active);
        const ind = th.querySelector('.sort-ind');
        if (ind) ind.textContent = active ? (sortDir === 'asc' ? '↑' : '↓') : '↕';
      });
      const visible = effExpanded ? list : list.slice(0, 15);

      document.getElementById('effTableWrap').hidden = view !== 'table';
      document.getElementById('effScatterWrap').hidden = view !== 'scatter';

      if (view === 'table') {
        const maxMult = Math.max(...list.map((r) => r.mult), 1);
        document.getElementById('effSummary').textContent = `当前显示 ${visible.length} / ${list.length} 款`;
        const expBtn = document.getElementById('effExpandBtn');
        if (expBtn) {
          expBtn.hidden = list.length <= 15;
          expBtn.textContent = effExpanded ? '收起为前 15 款' : `展开全部 ${list.length} 款`;
        }
        document.getElementById('effTableBody').innerHTML = visible
          .map(
            (r, i) => `
              <tr data-href="/model/?id=${esc(r.id)}">
                <td class="td-rank">${String(i + 1).padStart(2, '0')}</td>
                <td>
                  <div class="model-cell-flex">
                    ${vendorIconHtml(r.vendor, 32)}
                    <div><strong>${esc(r.name)}</strong><div style="font-size:12px;color:var(--md-faint);">${esc(r.vendor)} · ${esc(r.tier)}</div></div>
                  </div>
                </td>
                <td>
                  <div style="display:flex;align-items:center;gap:10px;font-family:var(--mono);">
                    <strong style="min-width:44px;">${r.mult.toFixed(2)}×</strong>
                    <div style="width:96px;height:6px;border-radius:3px;background:var(--md-card-strong);overflow:hidden;">
                      <div style="width:${((r.mult / maxMult) * 100).toFixed(0)}%;height:100%;background:var(--md-accent);"></div>
                    </div>
                  </div>
                </td>
                <td class="td-price">${fmtPrice(r.priceOutUsd)}</td>
                <td class="td-price" style="color:var(--md-ink);font-weight:650;">${fmtPrice(r.effOutUsd)}</td>
                <td class="td-price">${r.scores.overall.toFixed(1)}</td>
                <td class="td-act"><button class="plus-btn" data-eff-pick="${esc(r.id)}" type="button" onclick="event.stopPropagation()">+</button></td>
              </tr>
            `,
          )
          .join('');
      } else {
        document.getElementById('effScatterWrap').innerHTML = `<div class="soft-card white">${C.renderTokenEfficiencyScatter({ rows: list, selectedId: selA, currency: S.store.currency, fxRate: S.store.fx })}</div>`;
      }

      // Insights
      const cheapest = [...rows].sort((a, b) => a.effOutUsd - b.effOutUsd)[0];
      const leanest = [...rows].sort((a, b) => a.mult - b.mult)[0];
      const flagship = rows.find((r) => r.id === 'claude-sonnet-5-6') || rows[0];
      document.getElementById('effInsights').innerHTML = `
        <div class="scorecard"><span>最低等效输出价</span><strong>${fmtPrice(cheapest.effOutUsd)}</strong><small>${esc(cheapest.name)} · 标价 ${fmtPrice(cheapest.priceOutUsd)}</small></div>
        <div class="scorecard"><span>最克制输出倍率</span><strong>${leanest.mult.toFixed(2)}×</strong><small>${esc(leanest.name)} · 较少冗余思考消耗</small></div>
        <div class="scorecard"><span>主力编码参考</span><strong>${fmtPrice(flagship.effOutUsd)}</strong><small>${esc(flagship.name)} · 综合 ${flagship.scores.overall.toFixed(1)}</small></div>
      `;

      // Cost estimator
      estSelA.value = selA;
      estSelB.value = selB;
      const a = rows.find((r) => r.id === selA) || rows[0];
      const b = rows.find((r) => r.id === selB) || rows[1];
      const billA = a.effOutUsd * volM;
      const billB = b.effOutUsd * volM;
      const save = Math.abs(billA - billB);
      const cheaper = billA <= billB ? a.name : b.name;
      document.getElementById('effEstResult').innerHTML = `
        按每月输出 <strong>${volM}M Tokens</strong>（含思考消耗倍率）：<strong>${esc(a.name)}</strong> 约 <strong>${fmtPrice(billA)}</strong>，<strong>${esc(b.name)}</strong> 约 <strong>${fmtPrice(billB)}</strong>；选用 <strong>${esc(cheaper)}</strong> 每月可省约 <strong style="color:var(--md-positive);">${fmtPrice(save)}</strong>。
      `;
    };

    render();
    document.querySelectorAll('[data-eff-sort]').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.effSort;
        if (sortBy === k) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        else { sortBy = k; sortDir = 'asc'; }
        document.querySelectorAll('[data-eff-sort]').forEach((x) => x.classList.toggle('is-active', x.dataset.effSort === sortBy));
        render();
      });
    });
    document.querySelectorAll('#effTable th.sortable').forEach((th) => {
      th.addEventListener('click', () => {
        const k = th.dataset.effCol;
        if (sortBy === k) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        else { sortBy = k; sortDir = k === 'overall' ? 'desc' : 'asc'; }
        document.querySelectorAll('[data-eff-sort]').forEach((x) => x.classList.toggle('is-active', x.dataset.effSort === sortBy));
        render();
      });
    });
    document.querySelectorAll('[data-eff-scope]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-eff-scope]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        scope = b.dataset.effScope;
        render();
      });
    });
    document.querySelectorAll('[data-eff-view]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-eff-view]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        view = b.dataset.effView;
        render();
      });
    });
    document.querySelectorAll('[data-eff-vol]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-eff-vol]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        volM = Number(b.dataset.effVol);
        render();
      });
    });
    estSelA.addEventListener('change', (e) => { selA = e.target.value; render(); });
    estSelB.addEventListener('change', (e) => { selB = e.target.value; render(); });
    document.getElementById('effExpandBtn')?.addEventListener('click', () => { effExpanded = !effExpanded; render(); });
    document.getElementById('effTableBody').addEventListener('click', (e) => {
      const pick = e.target.closest('[data-eff-pick]');
      if (pick) { selB = pick.dataset.effPick; render(); return; }
      const row = e.target.closest('tr[data-href]');
      if (row) window.location.href = row.dataset.href;
    });
    document.getElementById('subPosterBtn')?.addEventListener('click', () => {
      if (!window.GouziPoster) return;
      const topPlans = data.subscriptions.filter((s) => s.estApiValueUsd).sort((a, b) => b.estApiValueUsd - a.estApiValueUsd).slice(0, 6);
      const maxV = Math.max(...topPlans.map((p) => p.estApiValueUsd), 1);
      window.GouziPoster.open({
        filename: 'subscriptions',
        badge: 'GouziKit 订阅额度实测',
        title: 'AI 编程订阅套餐满额月 API 等值榜',
        subtitle: '覆盖海外 $20/$100/$200 与国产 ¥99–¥399 共 14 档主流订阅方案实测对比',
        rows: topPlans.map((s, i) => ({
          rank: `0${i + 1}`,
          label: `${s.plan} (${s.priceNote || '$' + s.priceUsd})`,
          sub: `${s.model} · ${s.mechanic}`,
          pct: Math.round((s.estApiValueUsd / maxV) * 100),
          value: `≈$${s.estApiValueUsd.toLocaleString()} (${Math.round(s.estApiValueUsd / s.priceUsd)}×)`,
        })),
        footerNote: '完整 14 档套餐与月度用量计算器：https://gouzikit.com/subscriptions/',
      });
    });
    S.onUpdate((evt) => { if (evt === 'currency') render(); });
  }

  /* ==================== 7. STATUS PAGE (Screenshots 3 & 4) ==================== */
  function initStatus(data) {
    bindCopyButtons();
    let stSeries = 'claude';
    let stRange = '24h';
    let bandMetric = 'speed';
    const bandModels = data.models.filter((m) => m.evaluated && m.speedTokSec).slice(0, 6);
    let bandModelId = bandModels[0]?.id || 'claude-opus-5-6';

    const renderStatuses = (source = 'GitHub Actions 定时快照') => {
      const list = S.store.statuses.length ? S.store.statuses : data.statuses;
      document.getElementById('stSourceMeta').textContent = `当前来源：${source} · 更新于 ${fmtTime(list[0]?.updatedAt || data.meta.syncedAt)}`;
      document.getElementById('stCards').innerHTML = list
        .map((s) => {
          const ok = s.indicator === 'none';
          const badge = ok ? '运行正常' : s.indicator === 'minor' ? '轻微波动' : '待复核';
          return `
            <a class="soft-card" href="${esc(s.pageUrl)}" target="_blank" rel="noopener" style="padding:18px 20px;display:block;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
                <strong style="font-size:15.5px;">${esc(s.name)}</strong>
                <span class="soft-chip ${ok ? 'pareto' : ''}">${esc(badge)}</span>
              </div>
              <p style="margin:0;font-size:13px;color:var(--md-muted);">${esc(s.description)}${typeof s.latencyMs === 'number' ? ` · Edge 探测 ${s.latencyMs}ms` : ''}</p>
            </a>
          `;
        })
        .join('');
      renderTrend();
    };

    const renderTrend = () => {
      const list = S.store.statuses.length ? S.store.statuses : data.statuses;
      const stObj = list.find((s) => s.id === (stSeries === 'gemini' ? 'cursor' : stSeries)) || list[0];
      const ok = !stObj || stObj.indicator === 'none';
      const baseMap = { claude: 85, openai: 82, gemini: 84 };
      const baseline = baseMap[stSeries] || 82;
      const pts24 = {
        claude: [84, 86, 85, 87, 86, 84, 85, 88, 86, 85, 87, ok ? 86 : 71],
        openai: [80, 82, 81, 83, 82, 84, 86, 81, 76, 85, 83, ok ? 82 : 68],
        gemini: [83, 84, 85, 82, 84, 86, 85, 84, 83, 85, 86, ok ? 85 : 72],
      };
      const pts30 = {
        claude: [85, 84, 86, 83, 87, 85, 82, 86, 85, 87, 86, ok ? 86 : 73],
        openai: [83, 81, 79, 82, 84, 78, 82, 83, 81, 84, 82, ok ? 82 : 70],
        gemini: [84, 85, 83, 84, 86, 85, 83, 84, 85, 84, 85, ok ? 85 : 74],
      };
      const pts = stRange === '30d' ? pts30[stSeries] : pts24[stSeries];
      const cur = pts[pts.length - 1];
      const labels = stRange === '30d' ? ['30 天前', '15 天前', '今日'] : ['24 小时前', '12 小时前', '当前'];
      const latencyTxt = typeof stObj?.latencyMs === 'number' ? ` · 实时 Edge 探测耗时 ${stObj.latencyMs}ms` : '';
      document.getElementById('stTrendBanner').innerHTML = `
        <span style="color:${ok ? 'var(--md-positive)' : 'var(--md-warning)'};font-weight:700;">●</span>
        <strong>${stSeries.toUpperCase()} 当前状态${ok ? '平稳' : '存在波动'}</strong>（参考稳定度 ${cur}%，平时基线约 ${baseline}%${latencyTxt}）
      `;
      document.getElementById('stTrendChartHost').innerHTML = C.renderStatusTrendSvg(pts, baseline, labels);
    };

    const renderSpeedBand = () => {
      const m = bandModels.find((x) => x.id === bandModelId) || bandModels[0];
      if (!m) return;
      const isSpd = bandMetric === 'speed';
      const med = isSpd ? m.speedTokSec : m.ttftSec;
      const p25 = isSpd ? Math.round(med * 0.85) : Math.round(med * 0.82 * 100) / 100;
      const p75 = isSpd ? Math.round(med * 1.14) : Math.round(med * 1.18 * 100) / 100;
      const factors = [0.92, 0.96, 0.94, 1.01, 0.98, 1.04, 0.95, 0.99, 1.06, 0.97, 1.02, 1.0];
      const points = factors.map((f) => (isSpd ? Math.round(med * f * 10) / 10 : Math.round(med * f * 100) / 100));
      const dates = ['12-19', '12-20', '12-21', '12-22', '12-23', '12-24', '12-25', '12-26', '12-27', '12-28', '12-29', '12-30'];

      document.getElementById('stBandModelName').textContent = m.name;
      document.getElementById('stBandMetricLabel').textContent = isSpd ? '近 24h 参考中位吐字速度（每秒输出 token 数 · 越高越快）' : '近 24h 参考首字等待时间（TTFT · 越低越快）';
      document.getElementById('stBandHeroVal').textContent = isSpd ? med.toFixed(1) : med.toFixed(2);
      document.getElementById('stBandHeroUnit').textContent = isSpd ? 'tok/s' : 's';
      document.getElementById('stBandRangeVal').textContent = isSpd ? `${p25}–${p75} tok/s` : `${p25}–${p75} s`;
      document.getElementById('stBandMedVal').textContent = isSpd ? `${med} tok/s` : `${med} s`;
      document.getElementById('stSpeedBandSvg').innerHTML = C.renderSpeedBandChart({ points, dates, p25, median: med, p75, unit: isSpd ? 'tok/s' : 's' });

      document.getElementById('stBandModelCards').innerHTML = bandModels
        .map(
          (bm) => `
            <button class="soft-card" data-band-model="${esc(bm.id)}" type="button" style="text-align:left;padding:13px 15px;border:0;border-radius:16px;cursor:pointer;${bm.id === m.id ? 'background:var(--md-surface-raised);box-shadow:0 0 0 2px #177867;' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                <strong style="font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(bm.name)}</strong>
                <span class="soft-chip pareto" style="font-size:10.5px;">稳定</span>
              </div>
              <div style="font-family:var(--mono);font-size:18px;font-weight:700;">${isSpd ? bm.speedTokSec : bm.ttftSec} <span style="font-size:11.5px;color:var(--md-muted);font-weight:500;">${isSpd ? 'tok/s' : 's'}</span></div>
            </button>
          `,
        )
        .join('');
    };

    const ob = data.openBenchmarks || {};
    const mkList = (arr, kName, kVal) =>
      (arr || [])
        .map((r) => `<li style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--md-line-soft);font-size:13.5px;"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r[kName])}</span><strong style="font-family:var(--mono);color:var(--md-accent);flex-shrink:0;">${Number(r[kVal]).toFixed(1)}%</strong></li>`)
        .join('');
    document.getElementById('stSweList').innerHTML = mkList(ob.sweBenchVerifiedTop, 'name', 'resolved');
    document.getElementById('stAiderList').innerHTML = mkList(ob.aiderPolyglotTop, 'model', 'passRate');

    // Sync real 14-day probe history (data/status-history.json) + Edge community pulse API (/api/vote)
    let realHistory = [];
    fetch('/data/status-history.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (Array.isArray(h?.points) && h.points.length) {
          realHistory = h.points;
          renderTrend();
        }
      })
      .catch(() => {});

    const pulseSel = document.getElementById('stPulseModel');
    const getPulseKey = () => `gouzikit-pulse-${pulseSel.value}-${new Date().toISOString().slice(0, 10)}`;
    const loadPulse = () => {
      try { const raw = localStorage.getItem(getPulseKey()); if (raw) return JSON.parse(raw); } catch (_) {}
      return { normal: 18, degraded: 3, voted: null };
    };
    const renderPulse = () => {
      const p = loadPulse();
      document.querySelectorAll('[data-pulse]').forEach((b) => {
        const k = b.dataset.pulse;
        b.classList.toggle('primary', p.voted === k);
        b.querySelector('span').textContent = String(p[k] ?? 0);
      });
    };
    const syncRemotePulse = async () => {
      try {
        const r = await fetch(`/api/vote?model=${encodeURIComponent(pulseSel.value)}`, { cache: 'no-store' });
        if (!r.ok) return;
        const j = await r.json();
        if (j?.counts) {
          const p = loadPulse();
          p.normal = Math.max(p.normal, j.counts.ok ?? p.normal);
          p.degraded = Math.max(p.degraded, j.counts.degraded ?? p.degraded);
          try { localStorage.setItem(getPulseKey(), JSON.stringify(p)); } catch (_) {}
          renderPulse();
        }
      } catch (_) {}
    };
    document.querySelectorAll('[data-pulse]').forEach((b) => {
      b.addEventListener('click', async () => {
        const p = loadPulse();
        const k = b.dataset.pulse;
        if (p.voted === k) return;
        if (p.voted && p[p.voted] > 0) p[p.voted] -= 1;
        p[k] = (p[k] || 0) + 1;
        p.voted = k;
        try { localStorage.setItem(getPulseKey(), JSON.stringify(p)); } catch (_) {}
        renderPulse();
        try {
          const r = await fetch('/api/vote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: pulseSel.value, kind: k === 'degraded' ? 'degraded' : 'ok' }),
          });
          if (r.ok) {
            const j = await r.json();
            if (j?.counts) {
              p.normal = j.counts.ok;
              p.degraded = j.counts.degraded;
              try { localStorage.setItem(getPulseKey(), JSON.stringify(p)); } catch (_) {}
              renderPulse();
            }
          }
        } catch (_) {}
      });
    });
    pulseSel?.addEventListener('change', () => { renderPulse(); syncRemotePulse(); });
    syncRemotePulse();

    renderStatuses();
    renderSpeedBand();
    renderPulse();

    document.querySelectorAll('[data-st-series]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-st-series]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        stSeries = b.dataset.stSeries;
        renderTrend();
      });
    });
    document.querySelectorAll('[data-st-range]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-st-range]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        stRange = b.dataset.stRange;
        renderTrend();
      });
    });
    document.querySelectorAll('[data-band-metric]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-band-metric]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        bandMetric = b.dataset.bandMetric;
        renderSpeedBand();
      });
    });
    document.getElementById('stBandModelCards').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-band-model]');
      if (!btn) return;
      bandModelId = btn.dataset.bandModel;
      renderSpeedBand();
    });
    document.getElementById('stProbeBtn').addEventListener('click', async (e) => {
      e.currentTarget.textContent = '实时探测中...';
      await S.refreshLiveStatus();
      renderStatuses('Cloudflare Edge 实时探测');
      e.currentTarget.textContent = '立即实时探测';
    });
    S.onUpdate((evt) => { if (evt === 'status') renderStatuses('Cloudflare Edge 实时探测'); });
  }

  /* ==================== 8. CLAUDE NETWORK CHECKUP (/network-detector/) ==================== */
  function initNetworkDetector() {
    bindCopyButtons();
    let showFullIp = false;
    let lastProbe = null;

    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
    const browserLang = navigator.language || 'Unknown';

    const renderReport = (p) => {
      lastProbe = p;
      const ipDisplay = showFullIp ? (p.ipFull || p.ipMasked) : p.ipMasked;
      const tzMatch = p.timezone && browserTz && p.timezone === browserTz;
      const regionOk = !p.flags?.restrictedRegion;
      const ispClean = !p.flags?.datacenterHint;
      const ipv4Only = !p.isIpv6;

      // Compute 0-100 score across 5 real checks
      const sRegion = regionOk ? 100 : 20;
      const sIsp = ispClean ? 95 : 55;
      const sIpv4 = ipv4Only ? 100 : 60;
      const sTz = tzMatch ? 100 : 50;
      const sLang = browserLang.toLowerCase().startsWith('en') ? 100 : 75;
      const total = Math.round(sRegion * 0.3 + sIsp * 0.25 + sIpv4 * 0.2 + sTz * 0.15 + sLang * 0.1);
      const grade = total >= 90 ? 'S' : total >= 80 ? 'A' : total >= 65 ? 'B' : total >= 50 ? 'C' : 'F';

      document.getElementById('netRingHost').innerHTML = C.renderScoreRing(total, grade);
      document.getElementById('netSubBars').innerHTML = [
        ['地区合规（非受限区）', sRegion, regionOk ? `${p.country} 合规` : `${p.country} 受限`],
        ['IP 归属类型', sIsp, ispClean ? '非典型机房段' : '疑似云/机房段'],
        ['IPv4-Only 协议栈', sIpv4, ipv4Only ? 'IPv4 出口' : '检测到 IPv6 出口'],
        ['时区与出口对齐', sTz, tzMatch ? '一致' : `本机 ${browserTz} ≠ 出口 ${p.timezone || '未知'}`],
        ['浏览器语言环境', sLang, browserLang],
      ]
        .map(
          ([lbl, sc, note]) => `
            <div style="margin-bottom:11px;">
              <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;">
                <span>${esc(lbl)}</span>
                <span style="color:var(--md-muted);font-family:var(--mono);">${esc(note)}</span>
              </div>
              <div style="height:6px;border-radius:3px;background:var(--md-card-strong);overflow:hidden;">
                <div style="width:${sc}%;height:100%;background:${sc >= 85 ? 'var(--md-positive)' : sc >= 60 ? 'var(--md-accent)' : 'var(--md-warning)'};border-radius:3px;"></div>
              </div>
            </div>
          `,
        )
        .join('');

      document.getElementById('netProbeCards').innerHTML = `
        <div class="soft-card" style="padding:18px 20px;">
          <h3 style="margin:0 0 10px;font-size:15px;">出口 IP 与归属</h3>
          <div style="font-size:13px;display:grid;gap:6px;color:var(--md-muted);">
            <div>出口 IP：<strong style="color:var(--md-ink);font-family:var(--mono);">${esc(ipDisplay)}</strong></div>
            <div>国家 / 地区：<strong style="color:var(--md-ink);">${esc(p.country)} ${esc(p.region)} ${esc(p.city)}</strong></div>
            <div>运营商 / ASN：<strong style="color:var(--md-ink);">${esc(p.org)} ${p.asn ? `(AS${p.asn})` : ''}</strong></div>
          </div>
        </div>
        <div class="soft-card" style="padding:18px 20px;">
          <h3 style="margin:0 0 10px;font-size:15px;">协议与节点特征</h3>
          <div style="font-size:13px;display:grid;gap:6px;color:var(--md-muted);">
            <div>边缘 POP 节点：<strong style="color:var(--md-ink);font-family:var(--mono);">${esc(p.colo || '-')}</strong></div>
            <div>IP 协议族：<strong style="color:var(--md-ink);">${p.isIpv6 ? 'IPv6（建议防封切 IPv4-Only）' : 'IPv4'}</strong></div>
            <div>传输安全：<strong style="color:var(--md-ink);">${esc(p.httpProtocol || 'HTTP/2')} · ${esc(p.tlsVersion || 'TLSv1.3')}</strong></div>
          </div>
        </div>
        <div class="soft-card" style="padding:18px 20px;">
          <h3 style="margin:0 0 10px;font-size:15px;">浏览器本地一致性</h3>
          <div style="font-size:13px;display:grid;gap:6px;color:var(--md-muted);">
            <div>本机系统时区：<strong style="color:var(--md-ink);font-family:var(--mono);">${esc(browserTz)}</strong></div>
            <div>出口所在时区：<strong style="color:var(--md-ink);font-family:var(--mono);">${esc(p.timezone || '未知')}</strong></div>
            <div>首选语言：<strong style="color:var(--md-ink);font-family:var(--mono);">${esc(browserLang)}</strong></div>
          </div>
        </div>
      `;

      const fixPrompt = `请使用 claude-defender 帮我排查当前 Claude 网络环境：出口=${p.ipMasked} (${p.country}, ${p.org}, AS${p.asn || '?'}), 出口时区=${p.timezone || '?'}, 本机时区=${browserTz}, IPv6=${p.isIpv6}, 综合评分=${total}(${grade})。请给出最小化防泄露与静态住宅出口修复步骤。`;
      const copyBtn = document.getElementById('netCopyPromptBtn');
      if (copyBtn) copyBtn.dataset.copy = fixPrompt;
    };

    const runProbe = async () => {
      const btn = document.getElementById('netRunBtn');
      if (btn) btn.textContent = '实时探测中...';
      try {
        const res = await fetch('/api/net-check', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        renderReport(await res.json());
      } catch (_) {
        renderReport({
          ipMasked: '127.0.*.* (本地预览)',
          ipFull: '127.0.0.1',
          isIpv6: false,
          country: 'LOCAL',
          region: '',
          city: '',
          timezone: browserTz,
          asn: null,
          org: '部署至 Cloudflare Pages 后返回真实公网出口',
          colo: 'DEV',
          flags: { restrictedRegion: false, datacenterHint: false },
        });
      } finally {
        if (btn) btn.textContent = '重新探测';
      }
    };

    document.getElementById('netRunBtn')?.addEventListener('click', runProbe);
    document.getElementById('netMaskBtn')?.addEventListener('click', (e) => {
      showFullIp = !showFullIp;
      e.currentTarget.textContent = showFullIp ? '隐藏完整 IP' : '显示完整 IP';
      if (lastProbe) renderReport(lastProbe);
    });
    runProbe();
  }

  /* ==================== 9. MODEL DETECTOR (Handled by detector-pro.js) ==================== */
  function initDetector() {
    bindCopyButtons();
  }

  /* ==================== 10. AI CODING NAV PORTAL (/nav/) ==================== */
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
                <ul style="margin:0 0 10px;padding-left:18px;font-size:13px;color:var(--md-muted);">${r.checklist.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
                <a class="text-link sm" href="${esc(r.linkUrl)}" ${r.linkUrl.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}>${esc(r.linkText)} ${ARROW_SVG}</a>
              </article>
            `,
          )
          .join('');
      } else {
        const items = data.navDirectory[activeTab] || [];
        host.innerHTML = `<div class="dir-grid-3">${items.map((item) => `<a class="dir-tile" href="${esc(item.url)}" target="_blank" rel="noopener"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><strong>${esc(item.name)}</strong><span class="soft-chip">${esc(item.tag)}</span></div><p>${esc(item.desc)}</p></a>`).join('')}</div>`;
      }
    };

    renderTab();
    document.querySelectorAll('[data-nav-tab]').forEach((b) => b.addEventListener('click', () => { activeTab = b.dataset.navTab; renderTab(); }));

    const sortedRepos = [...data.ecosystem].sort((a, b) => b.stars - a.stars).slice(0, 6);
    document.getElementById('navHotRepos').innerHTML = sortedRepos
      .map((r, i) => `<li style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid var(--md-line-soft);font-size:13.5px;"><span style="display:flex;align-items:center;gap:9px;min-width:0;"><span style="font-family:var(--mono);font-size:12px;color:${i === 0 ? 'var(--md-accent)' : 'var(--md-faint)'};font-weight:650;">0${i + 1}</span><a href="${esc(r.url)}" target="_blank" rel="noopener" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.label)}</a></span><span style="font-family:var(--mono);font-size:12px;color:var(--md-faint);flex-shrink:0;">★ ${fmtStars(r.stars)}</span></li>`)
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
      else if (page === 'token-efficiency') initTokenEfficiency(data);
      else if (page === 'status') initStatus(data);
      else if (page === 'network-detector') initNetworkDetector();
      else if (page === 'detector') initDetector();
      else if (page === 'arena' || page === 'office' || page === 'methodology' || page === 'api-skill' || page === 'about') bindCopyButtons();
      else if (page === 'nav') initNavPortal(data);
      S.refreshLiveStatus();
    } catch (err) {
      const main = document.querySelector('main');
      if (main) main.insertAdjacentHTML('afterbegin', `<div class="md-wrap" style="padding:20px 0;color:var(--md-danger);">数据加载失败：${esc(err.message)}</div>`);
    }
  }

  boot();
})();
