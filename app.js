(() => {
  'use strict';

  const state = {
    data: null,
    filter: 'all',
    query: '',
    compareIds: [],
    lastChangedId: null,
  };

  const els = {
    themeToggle: document.getElementById('themeToggle'),
    themeLabel: document.getElementById('themeLabel'),
    batchLabel: document.getElementById('batchLabel'),
    updatedAt: document.getElementById('updatedAt'),
    siteNoticeText: document.getElementById('siteNoticeText'),
    resultSummary: document.getElementById('resultSummary'),
    filterRail: document.getElementById('filterRail'),
    filterIndicator: document.getElementById('filterIndicator'),
    searchInput: document.getElementById('searchInput'),
    leaderboardBody: document.getElementById('leaderboardBody'),
    compareBody: document.getElementById('compareBody'),
    compareCount: document.getElementById('compareCount'),
    clearCompare: document.getElementById('clearCompare'),
    monitorsLedger: document.getElementById('monitorsLedger'),
    projectsColumn: document.getElementById('projectsColumn'),
    roadmapList: document.getElementById('roadmapList'),
    methodologyRules: document.getElementById('methodologyRules'),
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    els.themeToggle.setAttribute('aria-checked', String(isDark));
    els.themeLabel.textContent = isDark ? '暗色' : '亮色';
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

  /* GPU-composited sliding pill indicator (animates transform only; exact width preserves crisp border-radius) */
  function positionFilterIndicator(activeBtn) {
    if (!activeBtn || !els.filterIndicator) return;
    const x = activeBtn.offsetLeft;
    const w = activeBtn.offsetWidth;
    els.filterIndicator.style.width = `${w}px`;
    els.filterIndicator.style.transform = `translate3d(${x}px, 0, 0)`;
    els.filterIndicator.classList.add('is-ready');
  }

  function renderScore(val) {
    if (typeof val !== 'number' || Number.isNaN(val)) {
      return '<span class="score-pending">待测</span>';
    }
    const clamped = Math.max(0, Math.min(100, val));
    return `<span class="score-bar"><span>${clamped.toFixed(1)}</span><span class="bar-track"><span class="bar-fill" style="width:${clamped}%"></span></span></span>`;
  }

  function updateCategoryCounts() {
    if (!state.data) return;
    const models = state.data.models;
    const counts = {
      all: models.length,
      global: models.filter((m) => m.region === 'global').length,
      cn: models.filter((m) => m.region === 'cn').length,
      open: models.filter((m) => m.openWeight).length,
    };
    document.querySelectorAll('.seg-count[data-count]').forEach((node) => {
      const key = node.dataset.count;
      if (key in counts) node.textContent = String(counts[key]);
    });
  }

  function filteredModels() {
    if (!state.data) return [];
    const q = state.query.trim().toLowerCase();
    return state.data.models
      .filter((m) => {
        if (state.filter === 'global' && m.region !== 'global') return false;
        if (state.filter === 'cn' && m.region !== 'cn') return false;
        if (state.filter === 'open' && !m.openWeight) return false;
        if (q) {
          const hay = `${m.name} ${m.vendor} ${m.bestFor} ${m.note}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const sa = typeof a.overall === 'number' ? a.overall : -1;
        const sb = typeof b.overall === 'number' ? b.overall : -1;
        return sb - sa;
      });
  }

  function renderCompare() {
    els.compareCount.textContent = `${state.compareIds.length} / 2`;
    if (!state.data || state.compareIds.length === 0) {
      els.compareBody.innerHTML = '<p class="compare-empty">在下方榜单任意点击两个模型的「加入对比」，即可在此并排对照定位、官方参考价与实测分差。</p>';
      return;
    }

    const picked = state.compareIds
      .map((id) => state.data.models.find((m) => m.id === id))
      .filter(Boolean);

    const cols = picked.map((m) => {
      const flashCls = m.id === state.lastChangedId ? ' is-flashing' : '';
      return `
        <div class="compare-col${flashCls}">
          <div class="compare-col-head">
            <strong>${esc(m.name)}</strong>
            <span class="compare-vendor">${esc(m.vendor)}</span>
          </div>
          <span class="status-pill ${m.status === 'done' ? 'done' : 'pending'}">${esc(m.statusText)}</span>
          <dl class="compare-specs">
            <div><dt>输入 / 输出</dt><dd>${esc(m.priceIn)} / ${esc(m.priceOut)}</dd></div>
            <div><dt>综合 / 编码</dt><dd>${m.overall ?? '待测'} / ${m.coding ?? '待测'}</dd></div>
          </dl>
          <p class="compare-fit">${esc(m.bestFor)}</p>
        </div>
      `;
    });

    if (picked.length === 1) {
      cols.push(`
        <div class="compare-col">
          <div class="compare-col-head">
            <strong>再选 1 个模型</strong>
          </div>
          <p class="compare-fit">点击下方任意模型右侧的「加入对比」，即可完成双模型同场对照。</p>
        </div>
      `);
    }

    els.compareBody.innerHTML = cols.join('');
    state.lastChangedId = null;
  }

  function renderLeaderboard() {
    const list = filteredModels();
    els.resultSummary.textContent = `显示 ${list.length} / ${state.data.models.length} 个模型`;

    if (list.length === 0) {
      els.leaderboardBody.innerHTML = '<tr><td colspan="8" class="empty-cell">没有匹配的模型，按 Esc 或清空搜索词即可查看全部。</td></tr>';
      return;
    }

    els.leaderboardBody.innerHTML = list
      .map((m) => {
        const selected = state.compareIds.includes(m.id);
        const statusCls = m.status === 'done' ? 'done' : 'pending';
        return `
          <tr class="${selected ? 'is-selected' : ''}">
            <td>
              <div class="model-cell-top">
                <strong>${esc(m.name)}</strong>
                <span class="status-pill ${statusCls}">${esc(m.statusText)}</span>
              </div>
              <div class="model-meta">
                <span>${esc(m.vendor)}</span>
                ${m.openWeight ? '<span class="open-badge">开源权重</span>' : ''}
              </div>
            </td>
            <td>${renderScore(m.overall)}</td>
            <td>${renderScore(m.coding)}</td>
            <td>${renderScore(m.agent)}</td>
            <td>${renderScore(m.antiHallucination)}</td>
            <td class="price-cell">${esc(m.priceIn)} / ${esc(m.priceOut)}</td>
            <td class="fit-cell">${esc(m.bestFor)}</td>
            <td class="col-action">
              <button class="compare-toggle ${selected ? 'is-active' : ''}" data-compare="${esc(m.id)}" type="button" aria-pressed="${selected}">
                ${selected ? '已加入' : '加入对比'}
              </button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function renderMonitors() {
    const iconStable = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
    const iconWatch = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
    const iconChevron = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

    els.monitorsLedger.innerHTML = state.data.monitors
      .map((item) => {
        const isWatch = item.state === 'watch';
        return `
          <article class="ledger-item">
            <div>
              <div class="ledger-head">
                <h3>${esc(item.service)}</h3>
                <span class="state-chip ${isWatch ? 'watch' : ''}">
                  ${isWatch ? iconWatch : iconStable}
                  <span>${esc(item.stateLabel)}</span>
                </span>
              </div>
              <p class="ledger-quota" style="margin-top:10px;">${esc(item.quotaNote)}</p>
            </div>
            <div>
              <p class="ledger-risk">${esc(item.riskNote)}</p>
              <a class="ledger-link" href="${esc(item.toolLink)}" target="_blank" rel="noopener">
                <span>${esc(item.toolText)}</span>
                ${iconChevron}
              </a>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderProjectsAndRoadmap() {
    const iconCopy = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
    const iconCheck = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
    const iconOut = '<svg class="icon-nudge" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>';

    els.projectsColumn.innerHTML = state.data.projects
      .map(
        (p) => `
          <article class="project-sheet">
            <div class="project-head">
              <h3>${esc(p.name)}</h3>
              <div class="project-badges">
                <span class="badge-soft">${esc(p.stars)}</span>
                <span class="badge-soft">${esc(p.license)}</span>
              </div>
            </div>
            <p class="project-tagline">${esc(p.tagline)}</p>
            <ul class="project-points">
              ${p.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}
            </ul>
            <div class="project-cmd-row">
              <code>${esc(p.installCmd)}</code>
              <button class="copy-roll-btn" type="button" data-copy="${esc(p.installCmd)}" aria-label="复制 ${esc(p.name)} 安装地址">
                <span class="roll-stack">
                  <span class="roll-face">${iconCopy}<span>复制</span></span>
                  <span class="roll-face">${iconCheck}<span>已复制</span></span>
                </span>
              </button>
            </div>
            <div class="project-actions">
              <a class="keycap-btn keycap-primary" href="${esc(p.repo)}" target="_blank" rel="noopener">
                <span>GitHub 仓库</span>
                ${iconOut}
              </a>
              <a class="keycap-btn" href="${esc(p.extraLink)}" target="_blank" rel="noopener">
                <span>${esc(p.extraText)}</span>
              </a>
            </div>
          </article>
        `,
      )
      .join('');

    els.roadmapList.innerHTML = state.data.roadmap
      .map(
        (r) => `
          <li class="roadmap-step">
            <span class="step-index">${esc(r.step)}</span>
            <div>
              <div class="step-head">
                <h4>${esc(r.title)}</h4>
                <span class="step-tag">${esc(r.tag)}</span>
              </div>
              <p>${esc(r.summary)}</p>
              ${
                r.videoUrl
                  ? `<a class="step-link" href="${esc(r.videoUrl)}" target="_blank" rel="noopener">${esc(r.videoLabel)}</a>`
                  : `<span class="step-muted">${esc(r.videoLabel)}</span>`
              }
            </div>
          </li>
        `,
      )
      .join('');
  }

  function renderMethodology() {
    els.methodologyRules.innerHTML = state.data.methodology
      .map(
        (m) => `
          <article class="rule-col">
            <h3>${esc(m.title)}</h3>
            <p>${esc(m.body)}</p>
          </article>
        `,
      )
      .join('');
  }

  function bindEvents() {
    const segButtons = Array.from(document.querySelectorAll('.seg-btn[data-filter]'));

    segButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        segButtons.forEach((b) => {
          b.classList.remove('is-active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-selected', 'true');
        positionFilterIndicator(btn);
        state.filter = btn.dataset.filter;
        renderLeaderboard();
      });
    });

    /* Keyboard arrow navigation inside segmented rail (DawnUI Mode Switch ergonomics) */
    els.filterRail.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const idx = segButtons.findIndex((b) => b.classList.contains('is-active'));
      if (idx === -1) return;
      e.preventDefault();
      const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + segButtons.length) % segButtons.length;
      segButtons[next].focus();
      segButtons[next].click();
    });

    window.addEventListener('resize', () => {
      const cur = els.filterRail.querySelector('.seg-btn.is-active');
      if (cur) positionFilterIndicator(cur);
    });

    els.searchInput.addEventListener('input', (e) => {
      state.query = e.target.value;
      renderLeaderboard();
    });

    /* Quick '/' focus & Esc clear */
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== els.searchInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = document.activeElement?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          els.searchInput.focus();
        }
      } else if (e.key === 'Escape' && document.activeElement === els.searchInput) {
        els.searchInput.value = '';
        state.query = '';
        renderLeaderboard();
        els.searchInput.blur();
      }
    });

    els.leaderboardBody.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-compare]');
      if (!btn) return;
      const id = btn.dataset.compare;
      if (state.compareIds.includes(id)) {
        state.compareIds = state.compareIds.filter((x) => x !== id);
        state.lastChangedId = null;
      } else {
        if (state.compareIds.length >= 2) state.compareIds.shift();
        state.compareIds.push(id);
        state.lastChangedId = id;
      }
      renderLeaderboard();
      renderCompare();
    });

    els.clearCompare.addEventListener('click', () => {
      state.compareIds = [];
      state.lastChangedId = null;
      renderLeaderboard();
      renderCompare();
    });

    /* Copy Done vertical roll-over feedback */
    els.projectsColumn.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-copy]');
      if (!btn) return;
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
      btn.classList.add('is-copied');
      clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(() => btn.classList.remove('is-copied'), 1800);
    });
  }

  async function boot() {
    initTheme();
    bindEvents();
    const initialActive = els.filterRail.querySelector('.seg-btn.is-active');
    requestAnimationFrame(() => positionFilterIndicator(initialActive));

    try {
      const res = await fetch('data/site-data.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      els.batchLabel.textContent = state.data.site.batchLabel;
      els.updatedAt.textContent = state.data.site.updatedAt;
      els.siteNoticeText.textContent = state.data.site.notice;
      state.compareIds = state.data.models.slice(0, 2).map((m) => m.id);
      updateCategoryCounts();
      renderLeaderboard();
      renderCompare();
      renderMonitors();
      renderProjectsAndRoadmap();
      renderMethodology();
      requestAnimationFrame(() => positionFilterIndicator(els.filterRail.querySelector('.seg-btn.is-active')));
    } catch (err) {
      els.siteNoticeText.textContent = `加载数据失败（${err.message}），请通过本地或线上 HTTP 地址访问本站。`;
    }
  }

  boot();
})();
