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

  function normalizeVendorKey(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (s.includes('anthropic') || s.includes('claude')) return 'anthropic';
    if (s.includes('openai') || s.includes('chatgpt') || s === 'gpt') return 'openai';
    if (s.includes('google') || s.includes('gemini')) return 'google';
    if (s.includes('deepseek')) return 'deepseek';
    if (s.includes('qwen') || s.includes('alibaba')) return 'qwen';
    if (s.includes('xai') || s.includes('x-ai') || s.includes('grok')) return 'xai';
    if (s.includes('z.ai') || s.includes('zhipu') || s.includes('glm')) return 'zhipu';
    if (s.includes('moonshot') || s.includes('kimi')) return 'moonshot';
    if (s.includes('minimax')) return 'minimax';
    if (s.includes('step')) return 'stepfun';
    if (s.includes('mistral')) return 'mistral';
    if (s.includes('meta') || s.includes('llama')) return 'meta';
    if (s.includes('tencent') || s.includes('hunyuan')) return 'hunyuan';
    if (s.includes('bytedance') || s.includes('seed') || s.includes('doubao')) return 'seed';
    if (s.includes('xiaomi') || s.includes('mimo')) return 'mimo';
    if (s.includes('muse')) return 'muse';
    if (s.includes('amazon') || s.includes('nova')) return 'amazon';
    if (s.includes('nvidia')) return 'nvidia';
    if (s.includes('perplexity')) return 'perplexity';
    if (s.includes('cohere')) return 'cohere';
    if (s.includes('gouzi')) return 'gouzi';
    return 'other';
  }

  // Vivid, self-contained inline vector AI brand marks (zero external CDN dependency)
  const VENDOR_ICON_DEFS = {
    anthropic: {
      bg: '#FDF2EC', border: '#F6D8C8',
      svg: `<svg viewBox="0 0 24 24" fill="none"><g stroke="#D97757" stroke-width="2.1" stroke-linecap="round"><line x1="12" y1="2.8" x2="12" y2="21.2"/><line x1="2.8" y1="12" x2="21.2" y2="12"/><line x1="5.5" y1="5.5" x2="18.5" y2="18.5"/><line x1="18.5" y1="5.5" x2="5.5" y2="18.5"/><line x1="7.4" y1="3.8" x2="16.6" y2="20.2" stroke-width="1.5"/><line x1="20.2" y1="7.4" x2="3.8" y2="16.6" stroke-width="1.5"/></g><circle cx="12" cy="12" r="2.8" fill="#D97757"/></svg>`,
    },
    openai: {
      bg: '#ECFDF5', border: '#C6F0DF',
      svg: `<svg viewBox="0 0 24 24" fill="none"><g stroke="#10A37F" stroke-width="1.75" stroke-linejoin="round"><circle cx="12" cy="7.6" r="4.1"/><circle cx="15.8" cy="9.8" r="4.1"/><circle cx="15.8" cy="14.2" r="4.1"/><circle cx="12" cy="16.4" r="4.1"/><circle cx="8.2" cy="14.2" r="4.1"/><circle cx="8.2" cy="9.8" r="4.1"/></g><polygon points="12,9.2 14.4,10.6 14.4,13.4 12,14.8 9.6,13.4 9.6,10.6" fill="#ECFDF5" stroke="#10A37F" stroke-width="1.4"/></svg>`,
    },
    google: {
      bg: '#EEF4FF', border: '#D4E2FF',
      svg: `<svg viewBox="0 0 24 24" fill="none"><defs><linearGradient id="gemG" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#4285F4"/><stop offset="52%" stop-color="#8E6CE5"/><stop offset="100%" stop-color="#E15A68"/></linearGradient></defs><path d="M12 2.2C13.3 8.2 15.8 10.7 21.8 12C15.8 13.3 13.3 15.8 12 21.8C10.7 15.8 8.2 13.3 2.2 12C8.2 10.7 10.7 8.2 12 2.2Z" fill="url(#gemG)"/><circle cx="18.6" cy="5.4" r="1.4" fill="#34A853"/></svg>`,
    },
    deepseek: {
      bg: '#EEF2FF', border: '#D5DFFF',
      svg: `<svg viewBox="0 0 24 24" fill="none"><path d="M4.2 14.5C4.2 9.8 7.8 6.8 12.6 6.8C16.2 6.8 19.2 8.7 20.5 11.4C21.1 10.3 21.6 9.4 22 8.8C22 11.8 20.7 14.5 18.8 16.3C16.8 18.1 13.8 19 10.5 18.7C6.8 18.4 4.2 16.9 4.2 14.5Z" fill="#4D6BFE"/><path d="M11.6 6.8C11.3 4.8 12.5 3.6 14 3.5C13.6 4.7 13.9 5.9 14.6 6.9" fill="#7D94FF"/><circle cx="9.2" cy="12.2" r="1.25" fill="#FFFFFF"/></svg>`,
    },
    qwen: {
      bg: '#F3F1FF', border: '#DFD9FF',
      svg: `<svg viewBox="0 0 24 24" fill="none"><path d="M12 2.6L15.4 7.4L21 8.5L17.4 13.2L18.2 18.9L12 16.7L5.8 18.9L6.6 13.2L3 8.5L8.6 7.4L12 2.6Z" fill="#615CED"/><polygon points="12,7.2 15.6,12 12,16.8 8.4,12" fill="#FFFFFF"/></svg>`,
    },
    xai: {
      bg: '#F2F4F7', border: '#DDE1E8',
      svg: `<svg viewBox="0 0 24 24" fill="none"><path d="M16.8 4.2L6.6 19.8" stroke="#111827" stroke-width="2.7" stroke-linecap="round"/><path d="M7.2 4.2L13.2 12.4" stroke="#111827" stroke-width="2.4" stroke-linecap="round"/><path d="M14.2 14.2L17.6 19.8" stroke="#111827" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-32 12 12)" stroke="#345DE3" stroke-width="1.35" stroke-opacity="0.75"/></svg>`,
    },
    zhipu: {
      bg: '#EDF3FF', border: '#D1E0FF',
      svg: `<svg viewBox="0 0 24 24" fill="none"><path d="M5.5 6.5H18.5L6 17.5H18.5" stroke="#3B5BFF" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="18.5" cy="6.5" r="2" fill="#06B6D4"/><circle cx="5.5" cy="17.5" r="2" fill="#3B5BFF"/></svg>`,
    },
    moonshot: {
      bg: '#EFF8FF', border: '#CFE8FF',
      svg: `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.2" fill="#0F172A"/><path d="M5.2 9.4H18.8M4.3 12.4H19.7M5.6 15.4H18.4" stroke="#38BDF8" stroke-width="1.6" stroke-linecap="round"/><circle cx="16.4" cy="7.6" r="1.7" fill="#FFFFFF"/></svg>`,
    },
    minimax: {
      bg: '#FFF1F3', border: '#FFD5DC',
      svg: `<svg viewBox="0 0 24 24" fill="none"><defs><linearGradient id="mmG" x1="4" y1="6" x2="20" y2="18" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F43F5E"/><stop offset="100%" stop-color="#FB923C"/></linearGradient></defs><rect x="4" y="10" width="2.4" height="5.5" rx="1.2" fill="url(#mmG)"/><rect x="7.8" y="6.8" width="2.4" height="11" rx="1.2" fill="url(#mmG)"/><rect x="11.6" y="4.5" width="2.4" height="15" rx="1.2" fill="url(#mmG)"/><rect x="15.4" y="7.5" width="2.4" height="9.5" rx="1.2" fill="url(#mmG)"/><rect x="19.2" y="10.2" width="2.4" height="4.8" rx="1.2" fill="url(#mmG)"/></svg>`,
    },
    stepfun: {
      bg: '#EFF6FF', border: '#D1E4FF',
      svg: `<svg viewBox="0 0 24 24" fill="none"><rect x="4.5" y="14.5" width="4.6" height="4.6" rx="1.2" fill="#93C5FD"/><rect x="9.7" y="9.7" width="4.6" height="4.6" rx="1.2" fill="#3B82F6"/><rect x="14.9" y="4.9" width="4.6" height="4.6" rx="1.2" fill="#1D4ED8"/><rect x="14.9" y="14.5" width="4.6" height="4.6" rx="1.2" fill="#60A5FA"/></svg>`,
    },
    mistral: {
      bg: '#FFFBEB', border: '#FDE68A',
      svg: `<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="5" width="3.5" height="2.8" fill="#FACC15"/><rect x="16.5" y="5" width="3.5" height="2.8" fill="#FACC15"/><rect x="4" y="8.2" width="6.5" height="2.8" fill="#F59E0B"/><rect x="13.5" y="8.2" width="6.5" height="2.8" fill="#F59E0B"/><rect x="4" y="11.4" width="16" height="2.8" fill="#F97316"/><rect x="4" y="14.6" width="3.5" height="2.8" fill="#EA580C"/><rect x="10.25" y="14.6" width="3.5" height="2.8" fill="#EA580C"/><rect x="16.5" y="14.6" width="3.5" height="2.8" fill="#EA580C"/><rect x="4" y="17.8" width="5.2" height="2.4" fill="#DC2626"/><rect x="14.8" y="17.8" width="5.2" height="2.4" fill="#DC2626"/></svg>`,
    },
    meta: {
      bg: '#EFF6FF', border: '#CFE2FF',
      svg: `<svg viewBox="0 0 24 24" fill="none"><path d="M5.2 15.8C3.7 13.6 4.8 8.2 7.8 8.2C10.1 8.2 11.4 11.4 12 12.6C12.6 11.4 13.9 8.2 16.2 8.2C19.2 8.2 20.3 13.6 18.8 15.8C17.4 17.8 14.5 16.5 12 12.8C9.5 16.5 6.6 17.8 5.2 15.8Z" stroke="#0668E1" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    },
    hunyuan: {
      bg: '#EEF5FF', border: '#CEE2FF',
      svg: `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.2" stroke="#0052D9" stroke-width="2.2"/><path d="M12 3.8C15.5 3.8 16.5 8 12 12C7.5 16 8.5 20.2 12 20.2C16.5 20.2 20.2 16.5 20.2 12C20.2 7.5 16.5 3.8 12 3.8Z" fill="#0052D9"/><circle cx="12" cy="8.2" r="1.6" fill="#38BDF8"/><circle cx="12" cy="15.8" r="1.6" fill="#FFFFFF"/></svg>`,
    },
    seed: {
      bg: '#ECFEFF', border: '#C7F5FA',
      svg: `<svg viewBox="0 0 24 24" fill="none"><defs><linearGradient id="sdG" x1="5" y1="4" x2="19" y2="20" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#06B6D4"/><stop offset="100%" stop-color="#2563EB"/></linearGradient></defs><path d="M12 3.5C16.5 7.4 18.8 11.4 18.8 14.6C18.8 18.2 15.8 20.6 12 20.6C8.2 20.6 5.2 18.2 5.2 14.6C5.2 11.4 7.5 7.4 12 3.5Z" fill="url(#sdG)"/><path d="M12 9.2V16.8" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>`,
    },
    mimo: {
      bg: '#FFF4ED', border: '#FFD9BF',
      svg: `<svg viewBox="0 0 24 24" fill="none"><rect x="3.5" y="3.5" width="17" height="17" rx="5.5" fill="#FF6900"/><path d="M7.8 15.4V9.4H12.2C13.3 9.4 14 10.1 14 11.2V15.4M10.9 15.4V11.6M16.5 9.4V15.4" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    },
    muse: {
      bg: '#F5F3FF', border: '#DDD6FE',
      svg: `<svg viewBox="0 0 24 24" fill="none"><defs><linearGradient id="msG" x1="4" y1="8" x2="20" y2="16" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#7C3AED"/><stop offset="100%" stop-color="#2563EB"/></linearGradient></defs><path d="M7.6 15.6C5.5 15.6 4 14 4 12C4 10 5.5 8.4 7.6 8.4C10.1 8.4 11.4 11 12 12C12.6 13 13.9 15.6 16.4 15.6C18.5 15.6 20 14 20 12C20 10 18.5 8.4 16.4 8.4C13.9 8.4 12.6 11 12 12C11.4 13 10.1 15.6 7.6 15.6Z" stroke="url(#msG)" stroke-width="2.4" stroke-linecap="round"/></svg>`,
    },
    amazon: {
      bg: '#FFFBEB', border: '#FDE68A',
      svg: `<svg viewBox="0 0 24 24" fill="none"><path d="M5 14.5C8.5 17.5 14.8 17.8 19 15" stroke="#FF9900" stroke-width="2.4" stroke-linecap="round"/><path d="M16.5 13.8L19.6 14.8L18.4 17.6" stroke="#FF9900" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="8.8" r="3.4" fill="#1F2937"/></svg>`,
    },
    nvidia: {
      bg: '#F4FCE3', border: '#D8F5A2',
      svg: `<svg viewBox="0 0 24 24" fill="none"><path d="M4.2 12C6.4 8.2 9.4 6.5 12.8 6.8C16.2 7.1 19 9.5 19.8 12C18.4 15.4 15.4 17.4 12 17.2C8.6 17 6 15 4.2 12Z" stroke="#76B900" stroke-width="2.2" fill="#76B900" fill-opacity="0.16"/><circle cx="12.2" cy="12" r="2.7" fill="#76B900"/></svg>`,
    },
    perplexity: {
      bg: '#ECFEFF', border: '#C7F5FA',
      svg: `<svg viewBox="0 0 24 24" fill="none"><path d="M12 3.5V20.5M4.5 12H19.5M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" stroke="#1FB8CD" stroke-width="2.1" stroke-linecap="round"/><rect x="8.5" y="8.5" width="7" height="7" rx="1.2" fill="#ECFEFF" stroke="#1FB8CD" stroke-width="1.8"/></svg>`,
    },
    cohere: {
      bg: '#F5F3FF', border: '#E4D8F8',
      svg: `<svg viewBox="0 0 24 24" fill="none"><circle cx="9.2" cy="11.2" r="4.5" fill="#39594D"/><circle cx="15.8" cy="13.8" r="3.6" fill="#D18EE2"/></svg>`,
    },
    gouzi: {
      bg: '#161A22', border: '#2D3442',
      svg: `<svg viewBox="0 0 64 64" fill="none"><path d="M 45.2 18.8 A 18.6 18.6 0 1 0 50.6 32.8 H 37.5" stroke="#FFFFFF" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M 32 32 L 49.5 15.2" stroke="#608BFF" stroke-width="7" stroke-linecap="round"/><circle cx="32" cy="32" r="5" fill="#608BFF"/></svg>`,
    },
  };

  function vendorMiniSvg(vendor, size = 18) {
    const key = normalizeVendorKey(vendor);
    const def = VENDOR_ICON_DEFS[key];
    if (def) {
      return def.svg.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block;flex-shrink:0;" `);
    }
    // Colorful hashed geometric fallback for long-tail OpenRouter vendors
    const palette = ['#345DE3', '#0D9488', '#D97757', '#7C3AED', '#2563EB', '#E11D48', '#0284C7'];
    let h = 0;
    const str = String(vendor || 'AI');
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    const c = palette[h % palette.length];
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="display:block;flex-shrink:0;"><rect x="3" y="3" width="18" height="18" rx="6" fill="${c}" fill-opacity="0.16" stroke="${c}" stroke-width="1.6"/><text x="12" y="15.2" text-anchor="middle" fill="${c}" font-family="var(--mono)" font-size="9.5" font-weight="750">${esc(vendorShort(vendor))}</text></svg>`;
  }

  function vendorIconHtml(vendor, size = 34) {
    const key = normalizeVendorKey(vendor);
    const def = VENDOR_ICON_DEFS[key];
    const iconPx = Math.round(size * 0.6);
    if (def) {
      return `<span class="vendor-badge is-vector" style="width:${size}px;height:${size}px;background:${def.bg};border-color:${def.border};" aria-hidden="true">${vendorMiniSvg(vendor, iconPx)}</span>`;
    }
    return `<span class="vendor-badge is-vector" style="width:${size}px;height:${size}px;background:var(--md-card);border-color:var(--md-line-soft);" aria-hidden="true">${vendorMiniSvg(vendor, iconPx + 2)}</span>`;
  }

  function vendorBadgeStyle(vendor) {
    const key = normalizeVendorKey(vendor);
    const def = VENDOR_ICON_DEFS[key];
    return def ? `background:${def.bg};border-color:${def.border};` : '';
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
    vendorMiniSvg,
    vendorIconHtml,
    loadData,
    refreshLiveStatus,
    onUpdate,
  };
})();
