(() => {
  'use strict';

  const BOARD_LABELS = {
    overall: '综合总榜',
    coding: '工程编码',
    agent: 'Agent 自主',
    reasoning: '深度推理',
    webdev: '前端视觉',
    antiHallucination: '抗幻觉复查',
  };

  const state = {
    data: null,
    currency: 'USD',
    dialMode: 'gauge',
    dialModelId: null,
    board: 'overall',
    sortKey: 'overall',
    sortDir: 'desc',
    scope: 'all',
    lbView: 'table',
    expandCols: false,
    query: '',
    paretoRegion: 'all',
    paretoSelectedId: null,
    compareA: 'claude-opus-5-6',
    compareB: 'gpt-6-3-astra',
    portalTab: 'tools',
  };

  const els = {
    themeToggle: document.getElementById('themeToggle'),
    tickerStatus: document.getElementById('tickerStatus'),
    syncStamp: document.getElementById('syncStamp'),
    refreshLiveBtn: document.getElementById('refreshLiveBtn'),
    refreshStatusCardBtn: document.getElementById('refreshStatusCardBtn'),
    kpiVendors: document.getElementById('kpiVendors'),
    kpiModels: document.getElementById('kpiModels'),
    kpiPool: document.getElementById('kpiPool'),
    kpiPareto: document.getElementById('kpiPareto'),
    heroDialCanvas: document.getElementById('heroDialCanvas'),
    dialTabs: document.getElementById('dialTabs'),
    recentDropsList: document.getElementById('recentDropsList'),
    boardRail: document.getElementById('boardRail'),
    boardIndicator: document.getElementById('boardIndicator'),
    expandColsBtn: document.getElementById('expandColsBtn'),
    searchInput: document.getElementById('searchInput'),
    benchTable: document.getElementById('benchTable'),
    tableViewContainer: document.getElementById('tableViewContainer'),
    barsViewContainer: document.getElementById('barsViewContainer'),
    leaderboardBody: document.getElementById('leaderboardBody'),
    tableSummary: document.getElementById('tableSummary'),
    fxNote: document.getElementById('fxNote'),
    paretoInspector: document.getElementById('paretoInspector'),
    paretoLegend: document.getElementById('paretoLegend'),
    paretoSvgHost: document.getElementById('paretoSvgHost'),
    compareSelectA: document.getElementById('compareSelectA'),
    compareSelectB: document.getElementById('compareSelectB'),
    compareMainPanel: document.getElementById('compareMainPanel'),
    comparePresetList: document.getElementById('comparePresetList'),
    statusGrid: document.getElementById('statusGrid'),
    statusMeta: document.getElementById('statusMeta'),
    openBenchLists: document.getElementById('openBenchLists'),
    pulseNote: document.getElementById('pulseNote'),
    calcModelSelect: document.getElementById('calcModelSelect'),
    calcTurnsSlider: document.getElementById('calcTurnsSlider'),
    calcTurnsVal: document.getElementById('calcTurnsVal'),
    calcCacheSlider: document.getElementById('calcCacheSlider'),
    calcCacheVal: document.getElementById('calcCacheVal'),
    calcSummary: document.getElementById('calcSummary'),
    subscriptionList: document.getElementById('subscriptionList'),
    portalTabBody: document.getElementById('portalTabBody'),
    hotReposList: document.getElementById('hotReposList'),
    drawerBackdrop: document.getElementById('drawerBackdrop'),
    modelDrawer: document.getElementById('modelDrawer'),
    drawerModelName: document.getElementById('drawerModelName'),
    drawerModelMeta: document.getElementById('drawerModelMeta'),
    drawerContent: document.getElementById('drawerContent'),
    closeDrawerBtn: document.getElementById('closeDrawerBtn'),
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fx() {
    return state.data?.meta?.fxUsdToCny || 7.2;
  }

  function fmtPrice(usd) {
    if (typeof usd !== 'number' || Number.isNaN(usd)) return '-';
    if (state.currency === 'CNY') {
      const cny = usd * fx();
      return `¥${cny < 10 ? cny.toFixed(2) : cny.toFixed(1)}`;
    }
    return `$${usd < 1 ? usd.toFixed(2) : usd < 10 ? usd.toFixed(2) : usd.toFixed(1)}`;
  }

  function fmtCtx(n) {
    if (!n) return '-';
    return n >= 1000000 ? `${(n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 2)}M` : `${Math.round(n / 1024)}K`;
  }

  function fmtStars(n) {
    if (!n) return '0';
    return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
  }

  function fmtTimeShort(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const pad = (x) => String(x).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /* Theme */
  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    els.themeToggle.setAttribute('aria-checked', String(isDark));
    try { localStorage.setItem('gouzikit-theme', isDark ? 'dark' : 'light'); } catch (_) {}
  }

  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem('gouzikit-theme'); } catch (_) {}
    applyTheme(saved === 'dark' ? 'dark' : 'light');
    els.themeToggle.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });
  }

  /* GPU-composited sliding segmented rail indicator */
  function positionBoardIndicator(activeBtn) {
    if (!activeBtn || !els.boardIndicator) return;
    els.boardIndicator.style.width = `${activeBtn.offsetWidth}px`;
    els.boardIndicator.style.transform = `translate3d(${activeBtn.offsetLeft}px, 0, 0)`;
    els.boardIndicator.classList.add('is-ready');
  }

  /* Live Status & Ticker */
  function renderTickerAndStatus(statuses, sourceLabel = '静态同步快照') {
    const statusLabel = (ind) => {
      if (ind === 'none') return { cls: 'ok', text: '运行正常' };
      if (ind === 'minor') return { cls: 'warn', text: '轻微波动' };
      if (ind === 'major' || ind === 'critical') return { cls: 'danger', text: '服务异常' };
      return { cls: 'warn', text: '待探测' };
    };

    els.tickerStatus.innerHTML = statuses
      .slice(0, 3)
      .map((s) => {
        const st = statusLabel(s.indicator);
        return `<span class="ticker-item"><strong class="${st.cls === 'ok' ? 'ticker-ok' : 'ticker-warn'}">${esc(s.name.split(' ')[0])}</strong> ${esc(st.text)}</span>`;
      })
      .join('');

    els.statusMeta.textContent = `数据源：${sourceLabel}（最近更新 ${fmtTimeShort(statuses[0]?.updatedAt || state.data?.meta?.syncedAt)}）`;

    els.statusGrid.innerHTML = statuses
      .map((s) => {
        const st = statusLabel(s.indicator);
        const latency = typeof s.latencyMs === 'number' ? ` · 探测 ${s.latencyMs}ms` : '';
        return `
          <a class="status-row-card" href="${esc(s.pageUrl)}" target="_blank" rel="noopener">
            <div class="status-row-top">
              <strong>${esc(s.name)}</strong>
              <span class="status-pill ${st.cls}">${esc(st.text)}</span>
            </div>
            <p class="status-desc">${esc(s.description)}${s.activeIncidents ? `（活跃事件 ${s.activeIncidents}）` : ''}${latency}</p>
          </a>
        `;
      })
      .join('');
  }

  async function refreshLiveStatus() {
    els.refreshLiveBtn.textContent = '探测中...';
    els.refreshStatusCardBtn.textContent = '探测中...';
    try {
      const res = await fetch('/api/live-status', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (Array.isArray(json.statuses) && json.statuses.length) {
        renderTickerAndStatus(json.statuses, 'Cloudflare Edge 实时探测');
        els.syncStamp.textContent = `实时探测：${fmtTimeShort(json.fetchedAt)}`;
      }
    } catch (_) {
      if (state.data?.statuses) {
        renderTickerAndStatus(state.data.statuses, 'GitHub Actions 定时快照');
      }
    } finally {
      els.refreshLiveBtn.textContent = '刷新状态';
      els.refreshStatusCardBtn.textContent = '立即探测';
    }
  }

  /* Hero Interactive 5-Axis Dial Gauge */
  function renderHeroDial() {
    if (!state.data) return;
    const top5 = [...state.data.models].sort((a, b) => b.scores.overall - a.scores.overall).slice(0, 5);
    if (!state.dialModelId || !top5.some((m) => m.id === state.dialModelId)) {
      state.dialModelId = top5[0].id;
    }
    const active = top5.find((m) => m.id === state.dialModelId) || top5[0];

    els.heroDialCanvas.innerHTML =
      state.dialMode === 'radar'
        ? window.GouziCharts.renderRadarChart(active, null, 200)
        : window.GouziCharts.renderDialGauge(active);

    els.dialTabs.innerHTML = top5
      .map(
        (m, idx) => `
          <button class="dial-tab ${m.id === active.id ? 'is-active' : ''}" data-dial-id="${esc(m.id)}" role="tab" aria-selected="${m.id === active.id}" type="button">
            <span class="dial-tab-rank"><span>0${idx + 1}</span><span>${m.scores.overall.toFixed(1)}</span></span>
            <span class="dial-tab-name">${esc(m.name)}</span>
          </button>
        `,
      )
      .join('');
  }

  /* Recent Drops Strip */
  function renderRecentDrops() {
    if (!state.data?.recentDrops) return;
    els.recentDropsList.innerHTML = state.data.recentDrops
      .map(
        (d) => `
          <button class="drop-chip" data-open-model="${esc(d.id)}" type="button">
            <strong>${esc(d.name)}</strong>
            <span class="drop-score">${d.score.toFixed(1)}</span>
            <span class="drop-date">${esc(d.releaseDate.slice(5))}</span>
          </button>
        `,
      )
      .join('');
  }

  /* Filtered & Sorted Leaderboard Models */
  function getLeaderboardModels() {
    if (!state.data) return [];
    const q = state.query.trim().toLowerCase();
    let list = state.data.models.filter((m) => {
      if (state.scope === 'global' && m.region !== 'global') return false;
      if (state.scope === 'cn' && m.region !== 'cn') return false;
      if (state.scope === 'open' && !m.openWeight) return false;
      if (state.scope === 'pareto' && !m.onPareto) return false;
      if (q) {
        const hay = `${m.name} ${m.vendor} ${m.bestFor} ${m.tier}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.scope === 'best-vendor') {
      const bestMap = new Map();
      for (const m of list) {
        const cur = bestMap.get(m.vendor);
        const val = m.scores[state.board] ?? m.scores.overall;
        if (!cur || val > (cur.scores[state.board] ?? cur.scores.overall)) {
          bestMap.set(m.vendor, m);
        }
      }
      list = Array.from(bestMap.values());
    }

    const dir = state.sortDir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      const getVal = (item, key) => (key in item.scores ? item.scores[key] : item[key] ?? 0);
      return (getVal(a, state.sortKey) - getVal(b, state.sortKey)) * dir;
    });
  }

  function renderLeaderboard() {
    const list = getLeaderboardModels();
    els.tableSummary.textContent = `当前榜单「${BOARD_LABELS[state.board]}」显示 ${list.length} / ${state.data.models.length} 个模型，点击任意行展开全维度评分卡。`;
    els.fxNote.textContent = `定价同步自 OpenRouter（${fmtTimeShort(state.data.meta.syncedAt)}），综合单价采用 3:1 输入输出加权，参考汇率 1 USD = ${fx().toFixed(2)} CNY。`;

    document.querySelectorAll('.bench-table th.sortable').forEach((th) => {
      th.classList.toggle('is-sorted', th.dataset.sort === state.sortKey);
    });

    // Find per-column max leaders for cobalt highlighting
    const maxOf = {};
    for (const key of Object.keys(BOARD_LABELS)) {
      maxOf[key] = Math.max(...list.map((m) => m.scores[key] || 0));
    }

    if (list.length === 0) {
      els.leaderboardBody.innerHTML = '<tr><td colspan="13" style="text-align:center;padding:24px;color:var(--ink-muted);">没有匹配的模型，清空筛选词即可恢复。</td></tr>';
      els.barsViewContainer.innerHTML = '<p style="text-align:center;color:var(--ink-muted);">暂无匹配模型</p>';
      return;
    }

    els.leaderboardBody.innerHTML = list
      .map((m, idx) => {
        const rank = idx + 1;
        const medalCls = rank === 1 ? 'top-1' : rank === 2 ? 'top-2' : rank === 3 ? 'top-3' : '';
        const isCmp = m.id === state.compareA || m.id === state.compareB;
        const segs = window.GouziCharts.AXES.map((ax) => `<span class="micro-seg"><span style="width:${Math.min(100, m.scores[ax.key])}%"></span></span>`).join('');
        const scCell = (k) => {
          const v = m.scores[k];
          const lead = v >= maxOf[k] && list.length > 1 ? ' is-leader' : '';
          return `<td class="score-cell${lead}">${v.toFixed(1)}</td>`;
        };
        return `
          <tr class="${isCmp ? 'is-compared' : ''}" data-open-model="${esc(m.id)}">
            <td class="col-rank"><span class="rank-medal ${medalCls}">${String(rank).padStart(2, '0')}</span></td>
            <td>
              <div class="model-cell">
                <span class="vendor-stripe" style="background-color:${esc(m.vendorColor)}"></span>
                <div class="model-name-row">
                  <strong>${esc(m.name)}</strong>
                  <span class="tier-tag">${esc(m.tier)}</span>
                  ${m.onPareto ? '<span class="pareto-tag">帕累托</span>' : ''}
                </div>
                <div class="model-sub-row">
                  <span>${esc(m.vendor)}</span>
                  <span>${m.openWeight ? '开源权重' : '专有 API'}</span>
                  <span>${esc(m.releaseDate)}</span>
                </div>
              </div>
            </td>
            <td class="overall-cell">
              <div class="overall-num">${m.scores.overall.toFixed(1)}</div>
              <div class="micro-segments" aria-hidden="true">${segs}</div>
            </td>
            ${scCell('coding')}
            ${scCell('agent')}
            ${scCell('reasoning')}
            ${scCell('webdev')}
            ${scCell('antiHallucination')}
            <td class="price-cell">${fmtPrice(m.blendedUsd)}</td>
            <td class="extra-col score-cell">${m.speedTokSec}</td>
            <td class="extra-col score-cell">${m.ttftSec}s</td>
            <td class="extra-col score-cell">${fmtCtx(m.contextLength)} / ${esc(m.releaseDate.slice(5))}</td>
            <td class="col-action">
              <button class="cmp-btn ${isCmp ? 'is-active' : ''}" data-pick-compare="${esc(m.id)}" type="button">${isCmp ? '对比中' : '+ 对比'}</button>
            </td>
          </tr>
        `;
      })
      .join('');

    // Render Bar Chart view
    const maxScore = Math.max(...list.map((m) => m.scores[state.board] || m.scores.overall), 1);
    els.barsViewContainer.innerHTML = list
      .map((m) => {
        const val = m.scores[state.board] || m.scores.overall;
        const pct = Math.max(20, (val / maxScore) * 100);
        return `
          <div class="bar-row" data-open-model="${esc(m.id)}">
            <div class="bar-label">
              <strong>${esc(m.name)}</strong>
              <span>${esc(m.vendor)} ${m.openWeight ? '开源' : '专有'}</span>
            </div>
            <div class="bar-rail">
              <div class="bar-fill-h" style="width:${pct.toFixed(1)}%;background-color:${esc(m.vendorColor)}">${val.toFixed(1)}</div>
            </div>
            <span class="bar-price">${fmtPrice(m.blendedUsd)}</span>
          </div>
        `;
      })
      .join('');
  }

  /* Pareto Frontier Scatter + Inspector */
  function renderPareto() {
    if (!state.data) return;
    const filtered = state.data.models.filter((m) => {
      if (state.paretoRegion === 'global') return m.region === 'global';
      if (state.paretoRegion === 'cn') return m.region === 'cn';
      if (state.paretoRegion === 'open') return m.openWeight;
      return true;
    });
    if (!state.paretoSelectedId || !filtered.some((m) => m.id === state.paretoSelectedId)) {
      state.paretoSelectedId = filtered[0]?.id || state.data.models[0].id;
    }
    const sel = filtered.find((m) => m.id === state.paretoSelectedId) || filtered[0];

    // Legend
    const vendors = Array.from(new Map(filtered.map((m) => [m.vendor, m.vendorColor])).entries());
    els.paretoLegend.innerHTML = vendors
      .map(([v, c]) => `<span class="legend-item"><span class="legend-swatch" style="background-color:${esc(c)}"></span>${esc(v)}</span>`)
      .join('');

    els.paretoSvgHost.innerHTML = window.GouziCharts.renderParetoScatter({
      models: filtered,
      boardKey: state.board,
      selectedId: sel.id,
      currency: state.currency,
      fxRate: fx(),
    });

    els.paretoInspector.innerHTML = `
      <div class="inspector-top">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <h3>${esc(sel.name)}</h3>
          ${sel.onPareto ? '<span class="pareto-tag">帕累托前沿</span>' : '<span class="tier-tag">参考点</span>'}
        </div>
        <div class="inspector-vendor">${esc(sel.vendor)} · ${sel.openWeight ? '开源权重' : '专有 API'} · ${fmtCtx(sel.contextLength)} 上下文</div>
        <div class="inspector-kpis">
          <div class="inspector-kpi"><span>${esc(BOARD_LABELS[state.board])}</span><strong>${sel.scores[state.board].toFixed(1)}</strong></div>
          <div class="inspector-kpi"><span>综合单价 (1M)</span><strong>${fmtPrice(sel.blendedUsd)}</strong></div>
          <div class="inspector-kpi"><span>输入 / 输出</span><strong>${fmtPrice(sel.priceInUsd)} / ${fmtPrice(sel.priceOutUsd)}</strong></div>
          <div class="inspector-kpi"><span>吞吐 / 首字</span><strong>${sel.speedTokSec} / ${sel.ttftSec}s</strong></div>
        </div>
        <p class="inspector-fit">${esc(sel.bestFor)}</p>
      </div>
      <div class="inspector-actions">
        <button class="keycap-btn keycap-primary" data-pick-compare="${esc(sel.id)}" type="button">加入双模型对比</button>
        <button class="keycap-btn" data-open-model="${esc(sel.id)}" type="button">查看评分卡</button>
      </div>
    `;
  }

  /* Flagship Head-to-Head Compare + Overlay Radar */
  function renderCompareSection() {
    if (!state.data) return;
    const models = state.data.models;
    const a = models.find((m) => m.id === state.compareA) || models[0];
    const b = models.find((m) => m.id === state.compareB) || models[1];

    els.compareSelectA.value = a.id;
    els.compareSelectB.value = b.id;

    const diff = a.scores.overall - b.scores.overall;
    const diffText = Math.abs(diff) < 0.05 ? '综合平分' : `${diff > 0 ? a.name : b.name} 领先 ${Math.abs(diff).toFixed(1)} 分`;
    const priceRatio = b.blendedUsd > 0 ? (a.blendedUsd / b.blendedUsd).toFixed(1) : '1.0';

    const mirrorRows = window.GouziCharts.AXES.map((ax) => {
      const va = a.scores[ax.key];
      const vb = b.scores[ax.key];
      return `
        <div>
          <div class="mirror-row-head">
            <strong style="color:${va >= vb ? 'var(--accent)' : 'var(--ink-secondary)'}">${va.toFixed(1)}</strong>
            <span>${esc(ax.label)}</span>
            <strong style="color:${vb >= va ? 'var(--ok)' : 'var(--ink-secondary)'}">${vb.toFixed(1)}</strong>
          </div>
          <div class="mirror-track">
            <div class="mirror-half left"><div class="mirror-fill-a" style="width:${va}%"></div></div>
            <div class="mirror-half"><div class="mirror-fill-b" style="width:${vb}%"></div></div>
          </div>
        </div>
      `;
    }).join('');

    els.compareMainPanel.innerHTML = `
      <div class="compare-summary-row">
        <div class="cmp-model-head">
          <strong style="color:var(--accent)">${esc(a.name)}</strong>
          <span>综合 ${a.scores.overall.toFixed(1)} · ${fmtPrice(a.blendedUsd)}/1M</span>
        </div>
        <span class="cmp-diff-pill">${esc(diffText)}</span>
        <div class="cmp-model-head right">
          <strong style="color:var(--ok)">${esc(b.name)}</strong>
          <span>综合 ${b.scores.overall.toFixed(1)} · ${fmtPrice(b.blendedUsd)}/1M</span>
        </div>
      </div>
      <div class="compare-body-grid">
        <div class="mirror-bars">${mirrorRows}</div>
        <div>${window.GouziCharts.renderRadarChart(a, b, 210)}</div>
      </div>
      <div class="table-foot" style="margin-top:12px;">
        <span>单价比：${esc(a.name)} 为 ${esc(b.name)} 的 ${priceRatio}×（输入输出 3:1 加权）</span>
        <span>实线蓝：${esc(a.name)} / 虚线绿：${esc(b.name)}</span>
      </div>
    `;

    els.comparePresetList.innerHTML = state.data.comparePresets
      .map(
        (p) => `
          <button class="preset-btn" data-preset-a="${esc(p.a)}" data-preset-b="${esc(p.b)}" type="button">
            <div class="preset-top">
              <strong>${esc(p.label)}</strong>
              <span class="tier-tag">${esc(p.tag)}</span>
            </div>
            <p class="preset-q">${esc(p.question)}</p>
          </button>
        `,
      )
      .join('');
  }

  /* Public Benchmarks Snapshot & Local Pulse Check-in */
  function renderOpenBenchmarks() {
    const ob = state.data?.openBenchmarks;
    if (!ob) return;
    const sweItems = (ob.sweBenchVerifiedTop || [])
      .slice(0, 4)
      .map((r) => `<li><span title="${esc(r.name)}">${esc(r.name)}</span><strong>${r.resolved.toFixed(1)}%</strong></li>`)
      .join('');
    const aiderItems = (ob.aiderPolyglotTop || [])
      .slice(0, 4)
      .map((r) => `<li><span title="${esc(r.model)}">${esc(r.model)}</span><strong>${r.passRate.toFixed(1)}%</strong></li>`)
      .join('');

    els.openBenchLists.innerHTML = `
      <div class="open-bench-col">
        <h4>SWE-bench Verified Top 4</h4>
        <ul>${sweItems || '<li><span>暂无数据</span><strong>-</strong></li>'}</ul>
      </div>
      <div class="open-bench-col">
        <h4>Aider Polyglot Top 4</h4>
        <ul>${aiderItems || '<li><span>暂无数据</span><strong>-</strong></li>'}</ul>
      </div>
    `;
  }

  function initPulseCheckin() {
    const key = `gouzikit-pulse-${new Date().toISOString().slice(0, 10)}`;
    let saved = { normal: 12, slow: 3, degraded: 1, voted: null };
    try {
      const raw = localStorage.getItem(key);
      if (raw) saved = JSON.parse(raw);
    } catch (_) {}

    const syncUI = () => {
      document.querySelectorAll('.pulse-btn').forEach((btn) => {
        const k = btn.dataset.pulse;
        btn.classList.toggle('is-voted', saved.voted === k);
        const span = btn.querySelector(`[data-pcount="${k}"]`);
        if (span) span.textContent = String(saved[k] ?? 0);
      });
      if (saved.voted) {
        els.pulseNote.textContent = '已记录你今日体感（仅存于本机浏览器）';
      }
    };
    syncUI();

    document.querySelectorAll('.pulse-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.pulse;
        if (saved.voted === k) return;
        if (saved.voted && saved[saved.voted] > 0) saved[saved.voted] -= 1;
        saved[k] = (saved[k] || 0) + 1;
        saved.voted = k;
        try { localStorage.setItem(key, JSON.stringify(saved)); } catch (_) {}
        syncUI();
      });
    });
  }

  /* Interactive Subscription Quota Value Calculator */
  function renderQuotaCalculator() {
    if (!state.data) return;
    const model = state.data.models.find((m) => m.id === els.calcModelSelect.value) || state.data.models[0];
    const turns = Number(els.calcTurnsSlider.value);
    const cachePct = Number(els.calcCacheSlider.value);
    els.calcTurnsVal.textContent = `${turns} 轮 / 天`;
    els.calcCacheVal.textContent = `${cachePct}%`;

    // Assume 18k input tokens + 2.2k output tokens per heavy coding turn across 26 active days/month
    // Cached input billed at ~10% of normal prompt token rate
    const monthlyInputM = (turns * 18000 * 26) / 1e6;
    const monthlyOutputM = (turns * 2200 * 26) / 1e6;
    const effectiveInputFactor = (1 - cachePct / 100) + (cachePct / 100) * 0.1;
    const estApiMonthlyUsd = monthlyInputM * effectiveInputFactor * model.priceInUsd + monthlyOutputM * model.priceOutUsd;
    const gouziApiCny = estApiMonthlyUsd * 6.0; // Gouzi API ¥6 = $1.00

    els.calcSummary.innerHTML = `
      按 <strong>${esc(model.name)}</strong> 每天 <strong>${turns} 轮</strong>（缓存命中 ${cachePct}%）估算：直连官方 API 约 <strong>${fmtPrice(estApiMonthlyUsd)} / 月</strong>；走 Gouzi API 按量透传缓存约 <strong>¥${gouziApiCny.toFixed(0)} / 月</strong>（无月租）。
    `;

    els.subscriptionList.innerHTML = state.data.subscriptions
      .map((s) => {
        const mult = s.estApiValueUsd ? `${Math.round(s.estApiValueUsd / s.priceUsd)}× API 等值` : '无月租按量';
        const priceDisplay = s.priceNote ? s.priceNote : `${fmtPrice(s.priceUsd)} / 月`;
        return `
          <div class="sub-plan-row">
            <div class="sub-plan-main">
              <strong>${esc(s.plan)} · ${esc(s.platform)}</strong>
              <span>${esc(s.mechanic)} — ${esc(s.fit)}</span>
            </div>
            <div class="sub-plan-right">
              <strong>${esc(priceDisplay)}</strong>
              <span>${esc(mult)}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* CodeFather-Style Portal (Tabs + Copy Done + Live Hot Repos) */
  function renderPortal() {
    if (!state.data) return;
    const tab = state.portalTab;

    if (tab === 'tools') {
      const featured = state.data.ecosystem.filter((e) => e.featured);
      const others = state.data.ecosystem.filter((e) => !e.featured);
      els.portalTabBody.innerHTML = `
        <div class="featured-tools-grid">
          ${featured
            .map(
              (f) => `
                <article class="tool-hero-box">
                  <div>
                    <div class="tool-hero-top">
                      <h3>${esc(f.label)}</h3>
                      <span class="star-pill">★ ${fmtStars(f.stars)}</span>
                    </div>
                    <p style="margin:6px 0 10px;font-size:13px;color:var(--ink-secondary);">${esc(f.desc)}</p>
                    <div class="tool-cmd-row">
                      <code>${esc(f.installCmd)}</code>
                      <button class="copy-roll-btn" data-copy="${esc(f.installCmd)}" type="button">
                        <span class="roll-stack">
                          <span class="roll-face">复制</span>
                          <span class="roll-face">已复制</span>
                        </span>
                      </button>
                    </div>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:4px;">
                    <a class="keycap-btn keycap-primary" href="${esc(f.url)}" target="_blank" rel="noopener">GitHub 仓库</a>
                    ${f.extraUrl ? `<a class="keycap-btn" href="${esc(f.extraUrl)}" target="_blank" rel="noopener">${esc(f.extraText)}</a>` : ''}
                  </div>
                </article>
              `,
            )
            .join('')}
        </div>
        <div class="dir-grid">
          ${others
            .map(
              (item) => `
                <a class="dir-card" href="${esc(item.url)}" target="_blank" rel="noopener">
                  <div class="dir-card-top">
                    <strong>${esc(item.label)}</strong>
                    <span class="star-pill">★ ${fmtStars(item.stars)}</span>
                  </div>
                  <p>${esc(item.desc)}</p>
                </a>
              `,
            )
            .join('')}
        </div>
      `;
    } else if (tab === 'roadmap') {
      els.portalTabBody.innerHTML = `
        <div class="roadmap-stack">
          ${state.data.roadmap
            .map(
              (r) => `
                <article class="rm-card">
                  <span class="rm-num">${r.step}</span>
                  <div>
                    <div class="rm-head">
                      <h4>${esc(r.title)}</h4>
                      <span class="tier-tag">${esc(r.tag)}</span>
                    </div>
                    <p style="margin:0;font-size:13px;color:var(--ink-secondary);">${esc(r.summary)}</p>
                    <ul class="rm-checks">${r.checklist.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
                    <a href="${esc(r.linkUrl)}" ${r.linkUrl.startsWith('http') ? 'target="_blank" rel="noopener"' : ''} style="font-size:12.5px;font-weight:650;">${esc(r.linkText)}</a>
                  </div>
                </article>
              `,
            )
            .join('')}
        </div>
      `;
    } else {
      const items = state.data.navDirectory[tab] || [];
      els.portalTabBody.innerHTML = `
        <div class="dir-grid">
          ${items
            .map(
              (item) => `
                <a class="dir-card" href="${esc(item.url)}" target="_blank" rel="noopener">
                  <div class="dir-card-top">
                    <strong>${esc(item.name)}</strong>
                    <span class="tier-tag">${esc(item.tag)}</span>
                  </div>
                  <p>${esc(item.desc)}</p>
                </a>
              `,
            )
            .join('')}
        </div>
      `;
    }

    // Hot GitHub Repos sidebar
    const sortedRepos = [...state.data.ecosystem].sort((a, b) => b.stars - a.stars).slice(0, 6);
    els.hotReposList.innerHTML = sortedRepos
      .map((r, idx) => {
        const medal = idx === 0 ? 'top-1' : idx === 1 ? 'top-2' : idx === 2 ? 'top-3' : '';
        return `
          <li>
            <div class="hot-rank-left">
              <span class="rank-medal ${medal}">${idx + 1}</span>
              <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.label)}</a>
            </div>
            <span class="hot-stars">★ ${fmtStars(r.stars)}</span>
          </li>
        `;
      })
      .join('');
  }

  /* Slide-Over Model Detail Drawer */
  function openDrawer(modelId) {
    const m = state.data?.models.find((x) => x.id === modelId);
    if (!m) return;
    const rankAll = [...state.data.models].sort((a, b) => b.scores.overall - a.scores.overall).findIndex((x) => x.id === m.id) + 1;

    els.drawerModelName.textContent = m.name;
    els.drawerModelMeta.textContent = `${m.vendor} · ${m.openWeight ? '开源权重' : '专有 API'} · 发布于 ${m.releaseDate} · 上下文 ${fmtCtx(m.contextLength)}`;

    const bars = window.GouziCharts.AXES.map(
      (ax) => `
        <div>
          <div class="drawer-bar-head"><span>${esc(ax.label)}</span><strong>${m.scores[ax.key].toFixed(1)}</strong></div>
          <div class="drawer-bar-rail"><div class="drawer-bar-fill" style="width:${m.scores[ax.key]}%;background-color:${esc(m.vendorColor)}"></div></div>
        </div>
      `,
    ).join('');

    els.drawerContent.innerHTML = `
      <div class="drawer-kpis">
        <div class="drawer-kpi"><span>全榜排名</span><strong>#${rankAll} / ${state.data.models.length}</strong></div>
        <div class="drawer-kpi"><span>综合指数</span><strong>${m.scores.overall.toFixed(1)}</strong></div>
        <div class="drawer-kpi"><span>输入 / 输出 (1M)</span><strong>${fmtPrice(m.priceInUsd)} / ${fmtPrice(m.priceOutUsd)}</strong></div>
        <div class="drawer-kpi"><span>吞吐 / 首字延迟</span><strong>${m.speedTokSec} / ${m.ttftSec}s</strong></div>
      </div>
      <div>
        <h3 style="margin:0 0 8px;font-size:14px;">最适合的任务场景</h3>
        <p style="margin:0;font-size:13.5px;color:var(--ink-secondary);">${esc(m.bestFor)}</p>
      </div>
      <div>
        <h3 style="margin:0 0 10px;font-size:14px;">五维能力拆解</h3>
        <div class="drawer-bars">${bars}</div>
      </div>
      <div>${window.GouziCharts.renderRadarChart(m, null, 200)}</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;padding-top:6px;">
        <button class="keycap-btn keycap-primary" data-pick-compare="${esc(m.id)}" type="button">加入双模型对比</button>
        <a class="keycap-btn" href="${esc(m.openrouterUrl)}" target="_blank" rel="noopener">查看 OpenRouter 实时规格</a>
        <a class="keycap-btn" href="https://gouziapi.com" target="_blank" rel="noopener">在 Gouzi API 调用</a>
      </div>
    `;

    els.drawerBackdrop.hidden = false;
    els.modelDrawer.hidden = false;
    els.closeDrawerBtn.focus();
  }

  function closeDrawer() {
    els.drawerBackdrop.hidden = true;
    els.modelDrawer.hidden = true;
  }

  function pickForCompare(id) {
    if (state.compareA === id || state.compareB === id) return;
    state.compareA = state.compareB;
    state.compareB = id;
    renderLeaderboard();
    renderCompareSection();
  }

  function bindEvents() {
    // Currency toggle
    document.querySelectorAll('.curr-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.curr-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        state.currency = btn.dataset.currency;
        renderLeaderboard();
        renderPareto();
        renderCompareSection();
        renderQuotaCalculator();
      });
    });

    // Live refresh
    els.refreshLiveBtn.addEventListener('click', refreshLiveStatus);
    els.refreshStatusCardBtn.addEventListener('click', refreshLiveStatus);

    // Dial mode toggle + top 5 tab click
    document.querySelectorAll('[data-dial-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-dial-mode]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        state.dialMode = btn.dataset.dialMode;
        renderHeroDial();
      });
    });

    els.dialTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dial-id]');
      if (!btn) return;
      state.dialModelId = btn.dataset.dialId;
      renderHeroDial();
    });

    // Board tabs (segmented rail)
    const segBtns = Array.from(els.boardRail.querySelectorAll('.seg-btn'));
    segBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        segBtns.forEach((b) => {
          b.classList.remove('is-active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-selected', 'true');
        positionBoardIndicator(btn);
        state.board = btn.dataset.board;
        state.sortKey = btn.dataset.board;
        state.sortDir = 'desc';
        renderLeaderboard();
        renderPareto();
      });
    });

    window.addEventListener('resize', () => {
      const active = els.boardRail.querySelector('.seg-btn.is-active');
      if (active) positionBoardIndicator(active);
    });

    // Table vs Bars view toggle
    document.querySelectorAll('[data-lb-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-lb-view]').forEach((b) => {
          b.classList.remove('is-active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-selected', 'true');
        state.lbView = btn.dataset.lbView;
        els.tableViewContainer.hidden = state.lbView !== 'table';
        els.barsViewContainer.hidden = state.lbView !== 'bars';
      });
    });

    // Scope filters
    document.querySelectorAll('[data-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-scope]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        state.scope = btn.dataset.scope;
        renderLeaderboard();
      });
    });

    // Expand extra columns (Artificial Analysis pattern)
    els.expandColsBtn.addEventListener('click', () => {
      state.expandCols = !state.expandCols;
      els.benchTable.classList.toggle('show-extra', state.expandCols);
      els.expandColsBtn.classList.toggle('is-active', state.expandCols);
      els.expandColsBtn.setAttribute('aria-pressed', String(state.expandCols));
      els.expandColsBtn.textContent = state.expandCols ? '收起明细列' : '展开明细列';
    });

    // Column sorting
    els.benchTable.querySelector('thead').addEventListener('click', (e) => {
      const th = e.target.closest('th.sortable');
      if (!th) return;
      const key = th.dataset.sort;
      if (state.sortKey === key) {
        state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
      } else {
        state.sortKey = key;
        state.sortDir = key === 'blendedUsd' || key === 'ttftSec' ? 'asc' : 'desc';
      }
      renderLeaderboard();
    });

    // Search + '/' shortcut
    els.searchInput.addEventListener('input', (e) => {
      state.query = e.target.value;
      renderLeaderboard();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== els.searchInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
          e.preventDefault();
          els.searchInput.focus();
        }
      } else if (e.key === 'Escape') {
        if (!els.modelDrawer.hidden) {
          closeDrawer();
        } else if (document.activeElement === els.searchInput) {
          els.searchInput.value = '';
          state.query = '';
          renderLeaderboard();
          els.searchInput.blur();
        }
      }
    });

    // Pareto filters & dot clicks
    document.querySelectorAll('[data-pareto-region]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-pareto-region]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        state.paretoRegion = btn.dataset.paretoRegion;
        renderPareto();
      });
    });

    els.paretoSvgHost.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-pareto-id]');
      if (!dot) return;
      state.paretoSelectedId = dot.dataset.paretoId;
      renderPareto();
    });

    // Compare dropdowns & presets
    els.compareSelectA.addEventListener('change', (e) => {
      state.compareA = e.target.value;
      renderLeaderboard();
      renderCompareSection();
    });
    els.compareSelectB.addEventListener('change', (e) => {
      state.compareB = e.target.value;
      renderLeaderboard();
      renderCompareSection();
    });
    els.comparePresetList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset-a]');
      if (!btn) return;
      state.compareA = btn.dataset.presetA;
      state.compareB = btn.dataset.presetB;
      renderLeaderboard();
      renderCompareSection();
    });

    // Quota calculator events
    els.calcModelSelect.addEventListener('change', renderQuotaCalculator);
    els.calcTurnsSlider.addEventListener('input', renderQuotaCalculator);
    els.calcCacheSlider.addEventListener('input', renderQuotaCalculator);

    // CodeFather Portal tabs
    document.querySelectorAll('.ptab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.ptab-btn').forEach((b) => {
          b.classList.remove('is-active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-selected', 'true');
        state.portalTab = btn.dataset.ptab;
        renderPortal();
      });
    });

    // Delegated clicks: Compare pick, Open drawer, Copy roll-over
    document.addEventListener('click', async (e) => {
      const cmpBtn = e.target.closest('[data-pick-compare]');
      if (cmpBtn) {
        e.stopPropagation();
        pickForCompare(cmpBtn.dataset.pickCompare);
        return;
      }

      const copyBtn = e.target.closest('button[data-copy]');
      if (copyBtn) {
        e.stopPropagation();
        const txt = copyBtn.dataset.copy;
        try {
          await navigator.clipboard.writeText(txt);
        } catch (_) {
          const ta = document.createElement('textarea');
          ta.value = txt;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        copyBtn.classList.add('is-copied');
        clearTimeout(copyBtn._t);
        copyBtn._t = setTimeout(() => copyBtn.classList.remove('is-copied'), 1700);
        return;
      }

      const openEl = e.target.closest('[data-open-model]');
      if (openEl) {
        openDrawer(openEl.dataset.openModel);
      }
    });

    els.closeDrawerBtn.addEventListener('click', closeDrawer);
    els.drawerBackdrop.addEventListener('click', closeDrawer);
  }

  async function boot() {
    initTheme();
    initPulseCheckin();
    bindEvents();
    requestAnimationFrame(() => positionBoardIndicator(els.boardRail.querySelector('.seg-btn.is-active')));

    try {
      const res = await fetch('data/live-data.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();

      // KPIs
      els.kpiVendors.textContent = `${state.data.meta.vendorCount} 家`;
      els.kpiModels.textContent = `${state.data.meta.modelCount} 个`;
      els.kpiPool.textContent = `${state.data.meta.openrouterTotal || 491} 个`;
      els.kpiPareto.textContent = `${state.data.models.filter((m) => m.onPareto).length} 个`;
      els.syncStamp.textContent = `数据同步：${fmtTimeShort(state.data.meta.syncedAt)}`;
      const allCount = document.querySelector('[data-scount="all"]');
      if (allCount) allCount.textContent = String(state.data.models.length);

      // Populate selects
      const opts = state.data.models.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.vendor)})</option>`).join('');
      els.compareSelectA.innerHTML = opts;
      els.compareSelectB.innerHTML = opts;
      els.calcModelSelect.innerHTML = opts;
      els.calcModelSelect.value = 'claude-sonnet-5-6';

      renderTickerAndStatus(state.data.statuses, 'GitHub Actions 定时快照');
      renderHeroDial();
      renderRecentDrops();
      renderLeaderboard();
      renderPareto();
      renderCompareSection();
      renderOpenBenchmarks();
      renderQuotaCalculator();
      renderPortal();
      requestAnimationFrame(() => positionBoardIndicator(els.boardRail.querySelector('.seg-btn.is-active')));

      // Non-blocking real-time probe via Cloudflare Pages Function (/api/live-status)
      refreshLiveStatus();
    } catch (err) {
      els.tickerStatus.innerHTML = `<span class="ticker-item ticker-warn">加载 data/live-data.json 失败：${esc(err.message)}</span>`;
    }
  }

  boot();
})();
