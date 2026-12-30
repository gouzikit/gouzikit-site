/**
 * GouziKit Shared Multi-Page Shell
 * Renders the exact ModelDial floating pill header, mobile drawer, 4-column footer,
 * handles theme/currency persistence, loads /data/live-data.json and /api/live-status.
 */
(() => {
  'use strict';

  const NAV_ITEMS = [
    { key: 'leaderboard', label: '榜单', href: '/leaderboard/' },
    { key: 'compare', label: '对比', href: '/compare/' },
    { key: 'subscriptions', label: '额度实测', href: '/subscriptions/' },
    { key: 'token-efficiency', label: 'Token 效率', href: '/token-efficiency/' },
    { key: 'status', label: '降智监测', href: '/status/' },
    { key: 'detector', label: '模型检测', href: '/detector/' },
    { key: 'arena', label: '挑战赛', href: '/arena/' },
    { key: 'network-detector', label: 'Claude 检测', href: '/network-detector/' },
    { key: 'nav', label: '导航', href: '/nav/' },
  ];

  const store = {
    data: null,
    statuses: [],
    currency: 'USD',
    fx: 7.2,
    listeners: new Set(),
  };

  try {
    const savedCur = localStorage.getItem('gouzikit-currency');
    if (savedCur === 'CNY' || savedCur === 'USD') store.currency = savedCur;
  } catch (_) {}

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtPrice(usd) {
    if (typeof usd !== 'number' || Number.isNaN(usd)) return '-';
    if (store.currency === 'CNY') {
      const cny = usd * store.fx;
      return `¥${cny < 10 ? cny.toFixed(2) : cny.toFixed(1)}`;
    }
    return `$${usd < 10 ? usd.toFixed(2) : usd.toFixed(1)}`;
  }

  function fmtCtx(n) {
    if (!n) return '-';
    return n >= 1000000 ? `${(n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 2)}M` : `${Math.round(n / 1024)}K`;
  }

  function fmtStars(n) {
    if (!n) return '0';
    return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
  }

  function fmtTime(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const p = (x) => String(x).padStart(2, '0');
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function vendorShort(vendor) {
    const map = {
      Anthropic: 'A\\',
      OpenAI: 'OA',
      Google: 'G',
      'Z.ai': 'Z',
      Qwen: 'Q',
      Moonshot: 'K',
      MiniMax: 'M',
      DeepSeek: 'DS',
      Mistral: 'Mi',
      xAI: 'xA',
      StepFun: 'ST',
      Tencent: 'HY',
      Meta: 'Me',
    };
    return map[vendor] || vendor.slice(0, 2).toUpperCase();
  }

  function vendorBadgeStyle(vendor) {
    const map = {
      Anthropic: 'color:#c96442;background:color-mix(in srgb,#c96442 12%,var(--md-card));border-color:color-mix(in srgb,#c96442 22%,transparent);',
      OpenAI: 'color:var(--md-ink);background:var(--md-card-strong);border-color:var(--md-line);',
      Google: 'color:#345de3;background:color-mix(in srgb,#345de3 11%,var(--md-card));border-color:color-mix(in srgb,#345de3 22%,transparent);',
      DeepSeek: 'color:#2563eb;background:color-mix(in srgb,#2563eb 11%,var(--md-card));border-color:color-mix(in srgb,#2563eb 22%,transparent);',
      Qwen: 'color:#6d28d9;background:color-mix(in srgb,#6d28d9 11%,var(--md-card));border-color:color-mix(in srgb,#6d28d9 22%,transparent);',
      Moonshot: 'color:#0f766e;background:color-mix(in srgb,#0f766e 12%,var(--md-card));border-color:color-mix(in srgb,#0f766e 22%,transparent);',
      'Z.ai': 'color:#0284c7;background:color-mix(in srgb,#0284c7 11%,var(--md-card));border-color:color-mix(in srgb,#0284c7 22%,transparent);',
      MiniMax: 'color:#be185d;background:color-mix(in srgb,#be185d 11%,var(--md-card));border-color:color-mix(in srgb,#be185d 22%,transparent);',
      xAI: 'color:var(--md-ink);background:var(--md-card-strong);border-color:var(--md-line);',
      StepFun: 'color:#4f46e5;background:color-mix(in srgb,#4f46e5 11%,var(--md-card));border-color:color-mix(in srgb,#4f46e5 22%,transparent);',
    };
    return map[vendor] || '';
  }

  const BRAND_MARK_SVG = `
    <svg width="26" height="26" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="var(--md-ink-fill)"/>
      <path d="M 45.2 18.8 A 18.6 18.6 0 1 0 50.6 32.8 H 37.5" stroke="var(--md-on-ink)" stroke-width="7.8" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 32 32 L 49.5 15.2" stroke="var(--md-accent)" stroke-width="6.4" stroke-linecap="round"/>
      <circle cx="32" cy="32" r="4.8" fill="var(--md-accent)"/>
      <circle cx="32" cy="32" r="2.1" fill="var(--md-ink-fill)"/>
    </svg>
  `;

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    try { localStorage.setItem('gouzikit-theme', isDark ? 'dark' : 'light'); } catch (_) {}
    const btn = document.getElementById('mdThemeBtn');
    if (btn) btn.setAttribute('aria-pressed', String(isDark));
  }

  function mountHeaderAndFooter() {
    const page = document.body.dataset.page || 'home';
    const headerHost = document.getElementById('siteHeaderHost');
    const footerHost = document.getElementById('siteFooterHost');

    const navHtml = NAV_ITEMS.map(
      (item) => `<a href="${item.href}" class="${page === item.key ? 'is-current' : ''}">${item.label}</a>`,
    ).join('');

    if (headerHost) {
      headerHost.innerHTML = `
        <header class="site-header" id="siteHeader">
          <div class="header-pill">
            <a class="brand-mark" href="/">
              <span class="brand-glyph" aria-hidden="true">${BRAND_MARK_SVG}</span>
              <span>gouzikit</span>
            </a>

            <nav class="desktop-nav" aria-label="主导航">${navHtml}</nav>

            <div class="header-utils">
              <a class="live-pill-link" href="/status/" title="查看官方实时状态">
                <span class="live-dot" id="headerLiveDot"></span>
                <span id="headerLiveText">动态</span>
              </a>
              <button id="mdCurrBtn" class="util-pill-btn" type="button" title="切换计价币种">${store.currency === 'CNY' ? '¥ CNY' : '$ USD'}</button>
              <button id="mdThemeBtn" class="icon-pill-btn" type="button" aria-label="切换深浅色模式">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
              </button>
              <button id="mdMobileBtn" class="icon-pill-btn mobile-menu-btn" type="button" aria-label="打开导航菜单" aria-expanded="false">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
              </button>
            </div>
          </div>
          <nav id="mdMobileDrawer" class="mobile-nav-drawer" aria-label="移动端导航" hidden>
            <a href="/" class="${page === 'home' ? 'is-current' : ''}">首页总览</a>
            ${navHtml}
          </nav>
        </header>
      `;
    }

    if (footerHost) {
      footerHost.innerHTML = `
        <footer class="site-footer">
          <div class="md-wrap">
            <div class="footer-grid">
              <div class="footer-col">
                <a class="brand-mark" href="/" style="margin-bottom:10px;">
                  <span class="brand-glyph" aria-hidden="true" style="width:24px;height:24px;">${BRAND_MARK_SVG}</span>
                  <span>gouzikit</span>
                </a>
                <p style="margin:0;font-size:13px;color:var(--md-muted);max-width:26em;">
                  独立 AI 模型实测榜单、订阅额度与官方状态监测，以及开源 AI 编程实战导航。每 2 小时自动同步 OpenRouter 在售模型与公开基准数据。
                </p>
              </div>
              <div class="footer-col">
                <h3>模型评测</h3>
                <ul>
                  <li><a href="/leaderboard/">全量 325 模型榜单</a></li>
                  <li><a href="/compare/">多模型同场对比</a></li>
                  <li><a href="/subscriptions/">订阅额度与用量计算</a></li>
                  <li><a href="/token-efficiency/">Token 效率与等效价</a></li>
                </ul>
              </div>
              <div class="footer-col">
                <h3>监测与排障</h3>
                <ul>
                  <li><a href="/status/">官方状态与降智监测</a></li>
                  <li><a href="/detector/">模型指纹与防降智检测</a></li>
                  <li><a href="/arena/">实战挑战赛与测评题库</a></li>
                  <li><a href="/network-detector/">Claude 网络环境体检</a></li>
                  <li><a href="/nav/">AI 编程实战导航</a></li>
                </ul>
              </div>
              <div class="footer-col">
                <h3>数据源与支持</h3>
                <ul>
                  <li><a href="https://github.com/gouzikit/gouzikit-site" target="_blank" rel="noopener">本站开源仓库</a></li>
                  <li><a href="https://openrouter.ai/models" target="_blank" rel="noopener">OpenRouter 实时定价源</a></li>
                  <li><a href="https://gouziapi.com" target="_blank" rel="noopener">Gouzi API（作者自营通道）</a></li>
                  <li><a href="https://afdian.com/a/gouzikit" target="_blank" rel="noopener">爱发电支持维护</a></li>
                </ul>
              </div>
            </div>
            <div class="footer-bottom">
              <span>GouziKit (gouzikit.com) · 实时同步 OpenRouter / SWE-bench / Aider / 官方 Statuspage</span>
              <span id="footerSyncMeta">数据同步中...</span>
            </div>
          </div>
        </footer>
      `;
    }

    // Sticky scroll glass elevation (ModelDial [data-nav-stuck])
    const hdr = document.getElementById('siteHeader');
    if (hdr) {
      const onScroll = () => hdr.classList.toggle('is-stuck', window.scrollY > 14);
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }

    // Theme init (always default light unless explicitly toggled)
    let savedTheme = null;
    try { savedTheme = localStorage.getItem('gouzikit-theme'); } catch (_) {}
    applyTheme(savedTheme === 'dark' ? 'dark' : 'light');

    document.getElementById('mdThemeBtn')?.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });

    document.getElementById('mdCurrBtn')?.addEventListener('click', (e) => {
      store.currency = store.currency === 'USD' ? 'CNY' : 'USD';
      try { localStorage.setItem('gouzikit-currency', store.currency); } catch (_) {}
      e.currentTarget.textContent = store.currency === 'CNY' ? '¥ CNY' : '$ USD';
      store.listeners.forEach((fn) => fn('currency'));
    });

    const mobBtn = document.getElementById('mdMobileBtn');
    const mobDrawer = document.getElementById('mdMobileDrawer');
    mobBtn?.addEventListener('click', () => {
      const open = mobDrawer.hidden;
      mobDrawer.hidden = !open;
      mobBtn.setAttribute('aria-expanded', String(open));
    });
  }

  async function loadData() {
    const res = await fetch('/data/live-data.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    store.data = await res.json();
    store.fx = store.data?.meta?.fxUsdToCny || 7.2;
    store.statuses = store.data?.statuses || [];
    const fMeta = document.getElementById('footerSyncMeta');
    if (fMeta) fMeta.textContent = `最近自动同步：${fmtTime(store.data.meta.syncedAt)}`;
    return store.data;
  }

  async function refreshLiveStatus() {
    try {
      const res = await fetch('/api/live-status', { cache: 'no-store' });
      if (!res.ok) return store.statuses;
      const json = await res.json();
      if (Array.isArray(json.statuses) && json.statuses.length) {
        store.statuses = json.statuses;
        const anyWarn = json.statuses.some((s) => s.indicator && s.indicator !== 'none');
        const dot = document.getElementById('headerLiveDot');
        if (dot) dot.classList.toggle('warn', anyWarn);
        store.listeners.forEach((fn) => fn('status'));
      }
    } catch (_) {}
    return store.statuses;
  }

  function onUpdate(fn) {
    store.listeners.add(fn);
  }

  mountHeaderAndFooter();

  window.GouziShell = {
    store,
    esc,
    fmtPrice,
    fmtCtx,
    fmtStars,
    fmtTime,
    vendorShort,
    vendorBadgeStyle,
    loadData,
    refreshLiveStatus,
    onUpdate,
  };
})();
