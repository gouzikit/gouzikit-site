/**
 * GouziKit Shared Multi-Page Shell
 * Renders the exact ModelDial floating pill header, mobile drawer, 4-column footer,
 * handles theme/currency persistence, loads /data/live-data.json and /api/live-status.
 */
(() => {
  'use strict';

  const NAV_ITEMS = [
    { key: 'compare', label: '对比', href: '/compare/' },
    { key: 'subscriptions', label: '额度实测', href: '/subscriptions/' },
    { key: 'status', label: '降智监测', href: '/status/' },
    { key: 'detector', label: '模型检测', href: '/detector/' },
    { key: 'network-detector', label: 'Claude 检测', href: '/network-detector/' },
  ];

  const BOARD_NAV_KEYS = new Set(['overall', 'leaderboard', 'office', 'token-efficiency', 'arena']);
  const RESOURCE_KEYS = new Set(['methodology', 'api-skill', 'about', 'nav', 'questions']);

  const store = {
    data: null,
    statuses: [],
    currency: 'USD',
    lang: 'zh',
    fx: 7.2,
    listeners: new Set(),
  };

  try {
    const savedCur = localStorage.getItem('gouzikit-currency');
    if (savedCur === 'CNY' || savedCur === 'USD') store.currency = savedCur;
    const savedLang = localStorage.getItem('gouzikit-lang');
    if (savedLang === 'en' || savedLang === 'zh') store.lang = savedLang;
  } catch (_) {}

  const EN_UI_MAP = {
    '综合指数': 'Overall Index',
    '榜单': 'Leaderboard',
    '对比': 'Compare',
    '额度实测': 'Subscriptions',
    'Token 效率': 'Token Efficiency',
    '降智监测': 'Status',
    '模型检测': 'Detector',
    '挑战赛': 'Arena',
    'Claude 检测': 'Claude Net',
    '导航': 'Directory',
    '资源': 'Resources',
    '动态': 'Live',
    '交流群': 'Community',
    '查看完整榜单': 'Full Leaderboard',
    '实战挑战赛': 'Challenge Arena',
    '编程能力榜': 'Coding Overall',
    '工程编码榜': 'Engineering',
    '自主执行榜': 'Agentic',
    '深度推理榜': 'Reasoning',
    '前端视觉榜': 'Web & UI',
    '抗幻觉榜': 'Anti-Hallucination',
    '综合 Top 10': 'Top 10',
    '每厂最佳': 'Best / Vendor',
    '开源': 'Open Weight',
    '国产': 'China',
    '海外': 'Global',
    '全部': 'All',
    '排名': 'Rank',
    '模型': 'Model',
    '综合': 'Overall',
    '工程编码': 'Coding',
    '自主交付': 'Agent',
    '深度推理': 'Reasoning',
    '前端视觉': 'WebDev',
    '抗幻觉': 'Reliability',
    '1M 单价': '1M Price',
    '实付月费': 'Monthly',
    '热门旗舰与档位对比': 'Popular Flagship Comparisons',
    '实测工具与 AI 编程导航': 'Benchmarks, Tools & Coding Directory',
    '表现与消耗': 'Performance vs Cost',
    '新模型同步': 'New Drops',
    '全部入榜': 'All Models',
    '完整榜单': 'Full Table',
    '梯队图': 'Tier Bars',
    '展开前 20 名': 'Show Top 20',
    '收起为前 10 名': 'Collapse to 10',
    '生成分享海报': 'Share Poster',
    '生成对比海报': 'Share Poster',
    '生成体检海报': 'Share Poster',
    '生成直播战报海报': 'Battle Poster',
    '能力主榜': 'Main Benchmarks',
    '专题实测': 'Special Arenas',
    '评测体系': 'Evaluation System',
    '更多资源': 'More Resources',
    '评测方法': 'Methodology',
    '模型目录': 'Model Catalog',
    'API 与 Skill': 'API & Agent Skill',
    '关于与合作联系': 'About & Contact',
    '模型评测': 'Benchmarks',
    '监测与排障': 'Monitoring & Tools',
    '数据源与支持': 'Data & Support',
    '全量模型榜单': 'All models',
    '多模型同场对比': 'Model Compare',
    '订阅额度与用量计算': 'Subscription Quotas',
    'Token 效率与等效价': 'Token Efficiency',
    '官方状态与降智监测': 'Status & Degradation',
    '模型指纹与防降智检测': 'Fingerprint Detector',
    '实战挑战赛与测评题库': 'Arena & Eval Bank',
    'Claude 网络环境体检': 'Claude Network Check',
    'AI 编程实战导航': 'AI Coding Directory',
    '本站开源仓库': 'Open-Source Repo',
    'OpenRouter 实时定价源': 'OpenRouter Pricing',
    '订阅套餐怎么选？': 'AI Subscription Quotas',
    '官方状态与降智实时监测': 'Live Status & Degradation',
    '模型实战挑战赛与测评题库': 'Live Eval Arena & Question Bank',
    '多模型深度对比工作台': 'Multi-Model Compare Workbench',
    'Token 效率与等效输出价': 'Token Efficiency & Effective Cost',
    '全量 AI 模型多维榜单': 'Full 325-Model Leaderboard',
    '评测方法与综合评分算法': 'Evaluation Methodology & Formula',
    '开放数据 API 与 Agent Skill': 'Public JSON API & Agent Skill',
    '关于 GouziKit': 'About GouziKit',
    '拆开看雷达': 'Radar View',
    '回到拨盘': 'Dial View',
    '立即实时探测': 'Probe Live',
    '开始检测': 'Start Detection',
  };

  function applyLangToDom() {
    const isEn = store.lang === 'en';
    document.documentElement.lang = isEn ? 'en' : 'zh-CN';
    const zhSpan = document.getElementById('langZhSpan');
    const enSpan = document.getElementById('langEnSpan');
    if (zhSpan) zhSpan.classList.toggle('is-active', !isEn);
    if (enSpan) enSpan.classList.toggle('is-active', isEn);
    document.querySelectorAll('[data-i18n-zh]').forEach((el) => {
      el.textContent = isEn ? (el.dataset.i18nEn || el.dataset.i18nZh) : el.dataset.i18nZh;
    });
    // Translate common leaf text labels cleanly without breaking HTML structure
    document.querySelectorAll('a, button, h1, h2, h3, th, .drops-lead, .res-group-label').forEach((el) => {
      if (el.tagName === 'H1' && el.innerHTML.includes('<br')) {
        if (!el.dataset.origHtml) el.dataset.origHtml = el.innerHTML;
        if (isEn && el.dataset.origHtml.includes('比较模型能力与价格')) {
          el.innerHTML = 'Compare AI models<br />Track quotas &amp; drift';
        } else if (!isEn && el.dataset.origHtml) {
          el.innerHTML = el.dataset.origHtml;
        }
        return;
      }
      if (el.tagName === 'TH' && el.querySelector('.sort-ind')) {
        const textNode = [...el.childNodes].find((n) => n.nodeType === 3);
        if (!textNode) return;
        const raw = (el.dataset.origText || textNode.nodeValue || '').trim();
        if (!el.dataset.origText && EN_UI_MAP[raw]) el.dataset.origText = raw;
        if (el.dataset.origText && EN_UI_MAP[el.dataset.origText]) {
          textNode.nodeValue = isEn ? EN_UI_MAP[el.dataset.origText] : el.dataset.origText;
        }
        return;
      }
      if (el.children.length > 0) return;
      const raw = (el.dataset.origText || el.textContent || '').trim();
      if (!el.dataset.origText && EN_UI_MAP[raw]) el.dataset.origText = raw;
      const key = el.dataset.origText;
      if (key && EN_UI_MAP[key]) {
        el.textContent = isEn ? EN_UI_MAP[key] : key;
      }
    });
  }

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
    if (s.includes('claude')) return 'claude';
    if (s.includes('anthropic')) return 'anthropic';
    if (s.includes('openai') || s.includes('chatgpt') || s.startsWith('gpt')) return 'openai';
    if (s.includes('gemini')) return 'gemini';
    if (s.includes('google')) return 'google';
    if (s.includes('deepseek')) return 'deepseek';
    if (s.includes('qwen')) return 'qwen';
    if (s.includes('alibaba')) return 'alibaba';
    if (s.includes('grok')) return 'grok';
    if (s.includes('xai') || s.includes('x-ai')) return 'xai';
    if (s.includes('z.ai') || s.includes('zhipu') || s.includes('glm')) return 'zhipu';
    if (s.includes('moonshot') || s.includes('kimi')) return 'moonshot';
    if (s.includes('minimax')) return 'minimax';
    if (s.includes('step')) return 'stepfun';
    if (s.includes('mistral')) return 'mistral';
    if (s.includes('meta') || s.includes('llama')) return 'meta';
    if (s.includes('tencent') || s.includes('hunyuan') || /^hy\d/.test(s)) return 'hunyuan';
    if (s.includes('bytedance') || s.includes('seed') || s.includes('doubao')) return 'doubao';
    if (s.includes('amazon') || s.includes('nova') || s.includes('bedrock')) return 'amazon';
    if (s.includes('nvidia')) return 'nvidia';
    if (s.includes('perplexity')) return 'perplexity';
    if (s.includes('cohere')) return 'cohere';
    if (s.includes('microsoft')) return 'microsoft';
    if (s.includes('baichuan')) return 'baichuan';
    if (s.includes('01.ai') || s === 'yi') return 'yi';
    if (s.includes('internlm')) return 'internlm';
    if (s.includes('gouzi')) return 'gouzi';
    return 'other';
  }

  // Self-hosted official original SVGs from @lobehub/icons-static-svg (zero external CDN dependency)
  const OFFICIAL_ICON_FILES = {
    anthropic: '/assets/icons/anthropic.svg',
    claude: '/assets/icons/claude.svg',
    openai: '/assets/icons/openai.svg',
    google: '/assets/icons/google.svg',
    gemini: '/assets/icons/gemini.svg',
    deepseek: '/assets/icons/deepseek.svg',
    qwen: '/assets/icons/qwen.svg',
    alibaba: '/assets/icons/alibaba.svg',
    grok: '/assets/icons/grok.svg',
    xai: '/assets/icons/xai.svg',
    zhipu: '/assets/icons/zhipu.svg',
    moonshot: '/assets/icons/moonshot.svg',
    minimax: '/assets/icons/minimax.svg',
    stepfun: '/assets/icons/stepfun.svg',
    mistral: '/assets/icons/mistral.svg',
    meta: '/assets/icons/meta.svg',
    hunyuan: '/assets/icons/hunyuan.svg',
    doubao: '/assets/icons/doubao.svg',
    amazon: '/assets/icons/amazon.svg',
    nvidia: '/assets/icons/nvidia.svg',
    perplexity: '/assets/icons/perplexity.svg',
    cohere: '/assets/icons/cohere.svg',
    microsoft: '/assets/icons/microsoft.svg',
    baichuan: '/assets/icons/baichuan.svg',
    yi: '/assets/icons/yi.svg',
    internlm: '/assets/icons/internlm.svg',
    gouzi: '/favicon.svg?v=13',
  };

  // Mono-black official SVGs that need subtle inversion in dark mode
  const MONO_OFFICIAL_KEYS = new Set(['anthropic', 'openai', 'grok', 'xai', 'moonshot']);

  function vendorMiniSvg(vendor, size = 18) {
    const key = normalizeVendorKey(vendor);
    const src = OFFICIAL_ICON_FILES[key];
    if (src) {
      const monoCls = MONO_OFFICIAL_KEYS.has(key) ? ' is-mono-svg' : '';
      return `<img class="vendor-official-img${monoCls}" src="${src}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" style="width:${size}px;height:${size}px;display:block;object-fit:contain;flex-shrink:0;" />`;
    }
    const palette = ['#345DE3', '#0D9488', '#D97757', '#7C3AED', '#2563EB', '#E11D48', '#0284C7'];
    let h = 0;
    const str = String(vendor || 'AI');
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    const c = palette[h % palette.length];
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="display:block;flex-shrink:0;"><circle cx="12" cy="12" r="10" fill="${c}" fill-opacity="0.14"/><text x="12" y="15.2" text-anchor="middle" fill="${c}" font-family="var(--mono)" font-size="9.5" font-weight="750">${esc(vendorShort(vendor))}</text></svg>`;
  }

  function vendorIconHtml(vendor, size = 34) {
    const iconPx = Math.round(size * 0.58);
    return `<span class="vendor-badge is-official" style="width:${size}px;height:${size}px;" aria-hidden="true">${vendorMiniSvg(vendor, iconPx)}</span>`;
  }

  function vendorBadgeStyle() {
    return '';
  }

  // Free-standing 3D Sculpted Folded-Ribbon G Brand Mark (no flat box, real Z-depth & studio light)
  const BRAND_MARK_SVG = `
    <svg width="30" height="30" viewBox="8 8 50 50" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="gzRibBack" x1="12" y1="8" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#455064"/>
          <stop offset="48%" stop-color="#1E232B"/>
          <stop offset="100%" stop-color="#0C0F14"/>
        </linearGradient>
        <linearGradient id="gzRibFront" x1="18" y1="48" x2="54" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#141820"/>
          <stop offset="55%" stop-color="#2E3747"/>
          <stop offset="100%" stop-color="#4E5B70"/>
        </linearGradient>
        <linearGradient id="gzBlueTop" x1="26" y1="30" x2="56" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#7BA3FF"/>
          <stop offset="55%" stop-color="#3B68F0"/>
          <stop offset="100%" stop-color="#2246C8"/>
        </linearGradient>
        <linearGradient id="gzBlueSide" x1="30" y1="34" x2="54" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#1B399E"/>
          <stop offset="100%" stop-color="#0E1E5E"/>
        </linearGradient>
        <filter id="gzLogoDrop" x="-16%" y="-16%" width="136%" height="136%">
          <feDropShadow dx="0" dy="1.8" stdDeviation="1.6" flood-color="#0F172A" flood-opacity="0.22"/>
        </filter>
      </defs>
      <g filter="url(#gzLogoDrop)">
        <path class="gz-rib-back" d="M 47.5 18.2 C 42.6 12.6 34.8 10.2 26.8 12.0 C 16.4 14.3 10.2 23.8 11.4 34.6 C 12.4 43.4 18.4 50.4 27.0 52.6 C 21.8 48.2 19.8 41.2 20.6 33.8 C 21.6 25.0 28.0 19.4 36.2 19.8 C 40.4 20.0 43.8 21.6 46.2 23.8 C 48.2 22.2 49.0 19.9 47.5 18.2 Z" fill="url(#gzRibBack)"/>
        <path class="gz-rib-front" d="M 15.2 42.4 C 19.4 50.6 28.8 55.2 38.8 53.0 C 47.6 51.0 53.4 43.8 54.0 34.2 C 54.2 31.6 52.4 30.0 49.8 30.0 L 43.4 30.0 C 44.2 36.6 41.4 42.8 34.8 44.6 C 27.8 46.6 20.2 43.2 16.4 36.6 C 15.0 38.6 14.4 40.8 15.2 42.4 Z" fill="url(#gzRibFront)"/>
        <path d="M 19.8 46.6 C 25.6 51.8 34.2 53.2 41.6 49.8 C 47.4 47.2 51.2 41.6 52.2 34.8" stroke="#FFFFFF" stroke-opacity="0.26" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M 29.8 34.4 L 46.8 34.4 C 50.8 34.4 53.4 32.8 54.2 29.4 L 54.2 34.2 C 53.6 38.0 50.6 40.2 46.2 40.2 L 32.4 40.2 C 29.6 40.2 28.2 37.6 29.8 34.4 Z" fill="url(#gzBlueSide)"/>
        <path d="M 30.6 29.6 L 50.4 22.8 C 52.8 22.0 55.2 23.8 54.8 26.4 L 54.0 31.2 C 53.5 34.0 51.2 35.6 48.0 35.6 L 31.6 35.6 C 28.6 35.6 27.6 30.6 30.6 29.6 Z" fill="url(#gzBlueTop)"/>
        <path d="M 31.8 30.5 L 50.4 24.2" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="1.45" stroke-linecap="round"/>
      </g>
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

            <nav class="desktop-nav" aria-label="主导航">
              <div class="hdr-pop-wrap">
                <button id="mdBoardBtn" class="nav-drop-btn ${BOARD_NAV_KEYS.has(page) ? 'is-current' : ''}" type="button" aria-expanded="false">
                  <span>榜单</span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                </button>
                <div id="mdBoardPop" class="hdr-popover res-popover" hidden>
                  <div class="res-group-label">能力主榜</div>
                  <div class="res-list">
                    <a class="res-item" href="/leaderboard/overall/" ${page === 'overall' ? 'aria-current="page"' : ''}>
                      <strong>综合指数</strong>
                      <small>五维加权 35/25/20/15/5 · 比较得分、预计费用与耗时</small>
                    </a>
                    <a class="res-item" href="/leaderboard/?board=overall">
                      <strong>编程能力榜</strong>
                      <small>历史档案、独立正式榜与在售模型目录</small>
                    </a>
                    <a class="res-item" href="/office/">
                      <strong>办公交付榜</strong>
                      <small>PPT、Excel 与 Word 真实办公交付与改稿可靠度</small>
                    </a>
                    <a class="res-item" href="/leaderboard/?board=coding">
                      <strong>工程编码榜</strong>
                      <small>跨文件重构、测试修复与工程代码可维护性</small>
                    </a>
                    <a class="res-item" href="/leaderboard/?board=agent">
                      <strong>自主执行榜</strong>
                      <small>多步工具链执行、排险与端到端闭环交付</small>
                    </a>
                    <a class="res-item" href="/leaderboard/?board=reasoning">
                      <strong>深度推理榜</strong>
                      <small>复杂逻辑推演、排程约束与红队代码审计</small>
                    </a>
                    <a class="res-item" href="/leaderboard/?board=webdev">
                      <strong>前端视觉榜</strong>
                      <small>页面排版审美、响应式布局与复杂交互成型率</small>
                    </a>
                    <a class="res-item" href="/leaderboard/?board=antiHallucination">
                      <strong>抗幻觉榜</strong>
                      <small>硬格式约束遵循、拒绝编造 API 与事实核验</small>
                    </a>
                  </div>
                  <div class="res-divider"></div>
                  <div class="res-group-label">专题实测</div>
                  <div class="res-list">
                    <a class="res-item" href="/token-efficiency/">
                      <strong>Token 效率</strong>
                      <small>含思考 Token 实测：谁更省量、实际更省钱</small>
                    </a>
                    <a class="res-item" href="/changes/">
                      <strong>价格与上下线</strong>
                      <small>模型调价、新上架和即将下线的型号</small>
                    </a>
                    <a class="res-item" href="/arena/">
                      <strong>挑战赛</strong>
                      <small>多模型同场推箱子、图形推理与代码排雷回放</small>
                    </a>
                  </div>
                </div>
              </div>
              ${navHtml}
              <div class="hdr-pop-wrap">
                <button id="mdResBtn" class="nav-drop-btn ${RESOURCE_KEYS.has(page) ? 'is-current' : ''}" type="button" aria-expanded="false">
                  <span>资源</span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                </button>
                <div id="mdResPop" class="hdr-popover res-popover" hidden>
                  <div class="res-group-label">评测体系</div>
                  <div class="res-list">
                    <a class="res-item" href="/questions/">
                      <strong>测评题库</strong>
                      <small>59 种会换数字的自动判分题、20 道网页作品题</small>
                    </a>
                    <a class="res-item" href="/methodology/">
                      <strong>评测方法</strong>
                      <small>五维权重、证据来源、均衡度与正式榜准入</small>
                    </a>
                  </div>
                  <div class="res-divider"></div>
                  <div class="res-group-label">更多资源</div>
                  <div class="res-list">
                    <a class="res-item" href="/leaderboard/?scope=all">
                      <strong>模型目录</strong>
                      <small>浏览在售模型与思考档位</small>
                    </a>
                    <a class="res-item" href="/network-detector/">
                      <strong>Claude 网络体检</strong>
                      <small>实时探测出口 IP、ASN、IPv6 与时区语言一致性</small>
                    </a>
                    <a class="res-item" href="/nav/">
                      <strong>选型解读与编程导航</strong>
                      <small>四步路线、Claude Defender、回环 Loop 与客户端生态</small>
                    </a>
                    <a class="res-item" href="/api-skill/">
                      <strong>API 与 Skill</strong>
                      <small>公开实时 JSON 数据源与开工前 Agent Skill 集成</small>
                    </a>
                    <a class="res-item" href="/about/">
                      <strong>关于与合作联系</strong>
                      <small>起源初心、中立透明立场、里程碑与合作反馈</small>
                    </a>
                  </div>
                </div>
              </div>
            </nav>

            <div class="header-utils">
              <button id="mdCmdBtn" class="icon-pill-btn" type="button" title="全局搜索模型与工具 (Ctrl+K)" aria-label="全局搜索">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
              </button>
              <div class="hdr-pop-wrap">
                <button id="mdCommunityBtn" class="util-pill-btn" type="button" aria-expanded="false" title="关注与交流群">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px;"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                  <span>交流群</span>
                </button>
                <div id="mdCommunityPop" class="hdr-popover" hidden>
                  <div class="hdr-pop-title">GouziKit 交流与更新</div>
                  <p class="hdr-pop-sub">获取第一手新模型情报、降智预警与订阅实测变动推送</p>
                  <div class="hdr-pop-list">
                    <a class="hdr-pop-item" href="https://space.bilibili.com/3769064868548107" target="_blank" rel="noopener">
                      <span><strong>发起人 B 站频道</strong><small>程序员狗子-GouziKit · 录播与直播实测</small></span>
                      <span>↗</span>
                    </a>
                    <a class="hdr-pop-item" href="https://www.douyin.com/user/MS4wLjABAAAA2LTBSZUqVlfQkFCNIkUf2-WPvkEzt7ULNCw7-4FopEsxEuk8f1f1b0dpuRsdkT2c" target="_blank" rel="noopener">
                      <span><strong>发起人抖音号</strong><small>程序员狗子-GouziKit · 每日 AI 模型直播</small></span>
                      <span>↗</span>
                    </a>
                    <a class="hdr-pop-item" href="https://github.com/gouzikit" target="_blank" rel="noopener">
                      <span><strong>GitHub 开源主页</strong><small>@gouzikit · Claude Defender / Loop</small></span>
                      <span>↗</span>
                    </a>
                    <a class="hdr-pop-item" href="https://x.com/gouzikit" target="_blank" rel="noopener">
                      <span><strong>官方 X (Twitter)</strong><small>@gouzikit</small></span>
                      <span>↗</span>
                    </a>
                    <a class="hdr-pop-item" href="https://t.me/dogclass01" target="_blank" rel="noopener">
                      <span><strong>Telegram 交流频道</strong><small>@dogclass01</small></span>
                      <span>↗</span>
                    </a>
                  </div>
                  <div class="hdr-pop-foot">
                    <span>微信 <strong>tinygou</strong> · QQ <strong>992932</strong></span>
                    <button id="mdCopyContactBtn" class="hdr-pop-copy" type="button">复制微信号</button>
                  </div>
                </div>
              </div>
              <button id="mdCurrBtn" class="util-pill-btn" type="button" title="切换计价币种">${store.currency === 'CNY' ? '¥ CNY' : '$ USD'}</button>
              <button id="mdThemeBtn" class="icon-pill-btn" type="button" aria-label="切换深浅色模式">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
              </button>
              <button id="mdLangBtn" class="lang-pill-btn" type="button" title="切换语言 / Switch Language">
                <span id="langZhSpan" class="${store.lang !== 'en' ? 'is-active' : ''}">简中</span>
                <span class="lang-sep">/</span>
                <span id="langEnSpan" class="${store.lang === 'en' ? 'is-active' : ''}">EN</span>
              </button>
              <button id="mdMobileBtn" class="icon-pill-btn mobile-menu-btn" type="button" aria-label="打开导航菜单" aria-expanded="false">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
              </button>
            </div>
          </div>
          <nav id="mdMobileDrawer" class="mobile-nav-drawer" aria-label="移动端导航" hidden>
            <a href="/" class="${page === 'home' ? 'is-current' : ''}">首页总览</a>
            <a href="/leaderboard/overall/" class="${page === 'overall' ? 'is-current' : ''}">综合指数</a>
            <a href="/leaderboard/" class="${page === 'leaderboard' ? 'is-current' : ''}">全量榜单</a>
            <a href="/office/" class="${page === 'office' ? 'is-current' : ''}">办公交付榜</a>
            <a href="/token-efficiency/" class="${page === 'token-efficiency' ? 'is-current' : ''}">Token 效率</a>
            <a href="/arena/" class="${page === 'arena' ? 'is-current' : ''}">实战挑战赛</a>
            ${navHtml}
            <a href="/network-detector/" class="${page === 'network-detector' ? 'is-current' : ''}">Claude 网络体检</a>
            <a href="/methodology/" class="${page === 'methodology' ? 'is-current' : ''}">评测方法</a>
            <a href="/api-skill/" class="${page === 'api-skill' ? 'is-current' : ''}">API 与 Skill</a>
            <a href="/nav/" class="${page === 'nav' ? 'is-current' : ''}">编程导航</a>
            <a href="/about/" class="${page === 'about' ? 'is-current' : ''}">关于与联系</a>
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
                  AI 模型历史档案与独立正式榜、订阅额度与官方状态监测，以及开源 AI 编程实战导航。每 2 小时自动同步 OpenRouter 在售模型与公开基准数据。
                </p>
              </div>
              <div class="footer-col">
                <h3>模型评测</h3>
                <ul>
                  <li><a href="/leaderboard/">全量模型榜单</a></li>
                  <li><a href="/office/">办公交付榜 (PPT/Excel/Word)</a></li>
                  <li><a href="/compare/">多模型同场对比</a></li>
                  <li><a href="/subscriptions/">订阅额度与用量计算</a></li>
                  <li><a href="/token-efficiency/">Token 效率与等效价</a></li>
                  <li><a href="/changes/">价格与上下线</a></li>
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
                  <li><a href="https://space.bilibili.com/3769064868548107" target="_blank" rel="noopener">B 站 · 程序员狗子-GouziKit</a></li>
                  <li><a href="https://www.douyin.com/user/MS4wLjABAAAA2LTBSZUqVlfQkFCNIkUf2-WPvkEzt7ULNCw7-4FopEsxEuk8f1f1b0dpuRsdkT2c" target="_blank" rel="noopener">抖音 · 程序员狗子-GouziKit</a></li>
                  <li><a href="https://github.com/gouzikit/gouzikit-site" target="_blank" rel="noopener">本站开源仓库</a></li>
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

    // Language toggle (简中 / EN)
    document.getElementById('mdLangBtn')?.addEventListener('click', () => {
      store.lang = store.lang === 'zh' ? 'en' : 'zh';
      try { localStorage.setItem('gouzikit-lang', store.lang); } catch (_) {}
      applyLangToDom();
      store.listeners.forEach((fn) => fn('lang'));
    });

    // Boards, Resources & Community popovers toggle + click-outside dismiss
    const comBtn = document.getElementById('mdCommunityBtn');
    const comPop = document.getElementById('mdCommunityPop');
    const resBtn = document.getElementById('mdResBtn');
    const resPop = document.getElementById('mdResPop');
    const brdBtn = document.getElementById('mdBoardBtn');
    const brdPop = document.getElementById('mdBoardPop');
    const popPairs = [
      [brdBtn, brdPop],
      [resBtn, resPop],
      [comBtn, comPop],
    ];
    const closeAllPops = () => {
      popPairs.forEach(([b, p]) => {
        if (p) p.hidden = true;
        b?.setAttribute('aria-expanded', 'false');
      });
    };
    popPairs.forEach(([b, p]) => {
      b?.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = p.hidden;
        closeAllPops();
        p.hidden = !willOpen;
        b.setAttribute('aria-expanded', String(willOpen));
      });
    });
    document.addEventListener('click', (e) => {
      popPairs.forEach(([b, p]) => {
        if (p && !p.hidden && !p.contains(e.target) && e.target !== b) {
          p.hidden = true;
          b?.setAttribute('aria-expanded', 'false');
        }
      });
    });
    document.getElementById('mdCopyContactBtn')?.addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText('tinygou'); } catch (_) {}
      e.currentTarget.textContent = '已复制 ✓';
      setTimeout(() => { e.currentTarget.textContent = '复制微信号'; }, 1600);
    });

    // Global Cmd+K / Ctrl+K Quick Search Palette (325 Models + 14 Tools)
    const QUICK_PAGES = [
      { title: '综合指数', sub: '比较五维历史得分、费用与耗时估算', href: '/leaderboard/overall/', tag: '榜单' },
      { title: '全量模型榜单', sub: '多维排序、自定义五维权重与帕累托前沿', href: '/leaderboard/', tag: '榜单' },
      { title: 'AI 办公交付榜 (PPT / Excel / Word)', sub: '专为上班族打造的 5 维办公估算榜与 3 道盲测题', href: '/office/', tag: '办公榜' },
      { title: '测评题库', sub: '会换数字的自动判分题，接上 API 一键测一套', href: '/questions/', tag: '题库' },
      { title: '直播并发实测打擂台', sub: '2–4 模型同场流式 PK、推箱子回放与测评站导航', href: '/arena/', tag: '直播/挑战' },
      { title: '模型检测', sub: '核对中转站或 API 是否换了模型，支持免 Key 手动检测', href: '/detector/', tag: '检测' },
      { title: '14 档中外订阅套餐额度实测', sub: '海外 $20/$100/$200 与国产 ¥99–¥399 API 等值与计算器', href: '/subscriptions/', tag: '额度' },
      { title: 'Token 效率与等效输出价', sub: '含思考 Token 消耗倍率与双对数成本散点图', href: '/token-efficiency/', tag: '效率' },
      { title: '模型价格与上下线', sub: '调价、新上架与即将下线的型号，可用 RSS 订阅', href: '/changes/', tag: '价格' },
      { title: 'API 月费计算', sub: '填调用量，算各模型每月花多少钱', href: '/token-efficiency/#apiCost', tag: '价格' },
      { title: '降智监测', sub: 'GPT / Claude / Gemini 满血率、报警记录与官方状态', href: '/status/', tag: '监测' },
      { title: '多模型深度对比工作台', sub: '2–5 模型同场切换基准看分差、价格倍率与海报导出', href: '/compare/', tag: '对比' },
      { title: 'Claude 网络环境与出口体检', sub: '实时测出口 IP、ASN、IPv6 与时区一致性', href: '/network-detector/', tag: '防封' },
      { title: '开放数据 API 与 Agent Skill', sub: '免 Key 公开 JSON 数据源与开工前自动体检 Skill', href: '/api-skill/', tag: 'API' },
      { title: '评测方法与综合评分算法', sub: 'Composite v2 公开公式与证据规则', href: '/methodology/', tag: '方法' },
    ];

    let cmdModal = null;
    const ensureCmdModal = () => {
      if (cmdModal) return cmdModal;
      const el = document.createElement('div');
      el.id = 'gzCmdModal';
      el.className = 'gz-modal-backdrop';
      el.hidden = true;
      el.innerHTML = `
        <div class="gz-cmd-card" role="dialog" aria-modal="true" aria-label="全局快捷搜索">
          <div class="gz-cmd-input-wrap">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <input id="gzCmdInput" type="search" placeholder="搜索 AI 模型、厂商或站内工具... (Esc 关闭)" autocomplete="off" />
            <kbd>ESC</kbd>
          </div>
          <div id="gzCmdResults" class="gz-cmd-results"></div>
        </div>
      `;
      document.body.appendChild(el);
      cmdModal = el;
      el.addEventListener('click', (e) => { if (e.target === el) el.hidden = true; });
      const inp = el.querySelector('#gzCmdInput');
      const resHost = el.querySelector('#gzCmdResults');

      const renderCmdList = (qRaw = '') => {
        const q = qRaw.trim().toLowerCase();
        const models = (store.data?.models || []).filter((m) => !q || `${m.name} ${m.vendor} ${m.openrouterId}`.toLowerCase().includes(q)).slice(0, q ? 10 : 5);
        const pages = QUICK_PAGES.filter((p) => !q || `${p.title} ${p.sub} ${p.tag}`.toLowerCase().includes(q)).slice(0, q ? 5 : 6);
        resHost.innerHTML = `
          ${models.length ? `<div class="gz-cmd-sec">模型直达（共 ${store.data?.models?.length || 325} 款）</div>` + models.map((m) => `
            <a class="gz-cmd-row" href="/model/?id=${esc(m.id)}">
              <span style="display:flex;align-items:center;gap:10px;min-width:0;">
                ${vendorMiniSvg(m.vendor, 18)}
                <span style="min-width:0;"><strong style="display:block;font-size:13.5px;">${esc(m.name)}</strong><small style="color:var(--md-faint);font-size:11.5px;">${esc(m.vendor)} · ${fmtCtx(m.contextLength)} · ${fmtPrice(m.blendedUsd)}/1M</small></span>
              </span>
              <span class="soft-chip" style="font-family:var(--mono);">${m.evaluated ? m.scores.overall.toFixed(1) : '目录'}</span>
            </a>
          `).join('') : ''}
          ${pages.length ? `<div class="gz-cmd-sec">站内工具与页面</div>` + pages.map((p) => `
            <a class="gz-cmd-row" href="${p.href}">
              <span><strong style="display:block;font-size:13.5px;">${esc(p.title)}</strong><small style="color:var(--md-faint);font-size:11.5px;">${esc(p.sub)}</small></span>
              <span class="soft-chip">${esc(p.tag)}</span>
            </a>
          `).join('') : ''}
          ${!models.length && !pages.length ? '<div style="padding:24px;text-align:center;color:var(--md-faint);font-size:13px;">未找到匹配模型或工具</div>' : ''}
        `;
      };

      inp.addEventListener('input', () => renderCmdList(inp.value));
      el._open = () => {
        el.hidden = false;
        inp.value = '';
        renderCmdList('');
        setTimeout(() => inp.focus(), 20);
      };
      return el;
    };

    document.getElementById('mdCmdBtn')?.addEventListener('click', () => ensureCmdModal()._open());
    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ensureCmdModal()._open();
      } else if (e.key === 'Escape' && cmdModal && !cmdModal.hidden) {
        cmdModal.hidden = true;
      }
    });
    setTimeout(applyLangToDom, 60);

    const mobBtn = document.getElementById('mdMobileBtn');
    const mobDrawer = document.getElementById('mdMobileDrawer');
    mobBtn?.addEventListener('click', () => {
      const open = mobDrawer.hidden;
      mobDrawer.hidden = !open;
      mobBtn.setAttribute('aria-expanded', String(open));
    });
  }

  async function loadData() {
    const res = await fetch('/data/live-data.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    store.data = await res.json();
    store.fx = store.data?.meta?.fxUsdToCny || 7.2;
    store.statuses = store.data?.statuses || [];
    const fMeta = document.getElementById('footerSyncMeta');
    if (fMeta) fMeta.innerHTML = `最近自动同步：${esc(fmtTime(store.data.meta.syncedAt))}${(store.data.meta.references || []).length ? ` · 能力参考分来自 ${store.data.meta.references.map((r) => `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name)}</a>${/^CC/.test(r.license) ? `（${esc(r.license)}）` : ''}`).join('、')}，经本站换算` : ''}`;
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
