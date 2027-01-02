/**
 * GouziKit SEO + GEO Structured Metadata & JSON-LD Injector
 * Ensures all 14 HTML pages have:
 * - Canonical URL, robots max-image-preview:large, targeted Chinese+English keywords
 * - Full OpenGraph + Twitter summary_large_image pointing to https://gouzikit.com/og-card.png
 * - Tailored JSON-LD @graph (WebSite, Organization, Dataset, FAQPage, BreadcrumbList, WebApplication)
 * - ?v= 取静态文件内容的摘要，文件变了版本号才变
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BASE = 'https://gouzikit.com';
const OG_IMG = `${BASE}/og-card.png?v=17`;
const stamp = (name) => createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'assets', name), 'utf8').replaceAll('\r\n', '\n')).digest('hex').slice(0, 8);

const PAGE_SEO = {
  'index.html': {
    route: '/',
    name: '首页',
    keywords: 'AI模型评测,大模型榜单,大模型排名,Claude评测,GPT评测,Gemini评测,DeepSeek评测,AI编程模型排行,模型降智检测,订阅额度对比,LLM Benchmark,GouziKit',
    ldType: 'home',
  },
  'leaderboard/index.html': {
    route: '/leaderboard/',
    name: '模型档案与正式榜',
    keywords: 'AI模型排行榜,模型参考分,大模型价格对比,编程大模型排行,开源大模型榜单,OpenRouter定价,帕累托前沿,LLM Leaderboard',
    ldType: 'dataset',
  },
  'office/index.html': {
    route: '/office/',
    name: 'AI 办公交付榜 (PPT / Excel / Word)',
    keywords: 'AI办公榜单,AI做PPT哪个好,AI写Excel公式,AI写Word方案,办公大模型排名,上班族AI工具推荐,办公交付榜,Claude做PPT,GPT写Excel',
    ldType: 'dataset',
  },
  'compare/index.html': {
    route: '/compare/',
    name: '多模型深度对比工作台',
    keywords: 'AI模型对比,Claude vs GPT,DeepSeek vs Claude,Gemini对比,大模型价格速度对比,LLM Compare',
    ldType: 'webapp',
  },
  'subscriptions/index.html': {
    route: '/subscriptions/',
    name: 'AI 订阅额度参考',
    keywords: 'Claude Pro额度,Claude Max 5x,Claude Ultra 20x,ChatGPT Plus额度,OpenAI Pro 200,Google AI Ultra,国产大模型包月,AI订阅性价比,订阅额度变化',
    ldType: 'dataset',
  },
  'token-efficiency/index.html': {
    route: '/token-efficiency/',
    name: 'AI 模型每题实际花费',
    keywords: 'AI模型花费对比,思考Token费用,每题成本,AI API省钱,API月费计算',
    ldType: 'dataset',
  },
  'changes/index.html': {
    route: '/changes/',
    name: 'AI 模型价格变动与下线预警',
    keywords: '大模型API调价,AI模型降价,模型下线时间,OpenRouter价格变化,新模型上架,API价格监控',
    ldType: 'dataset',
  },
  'status/index.html': {
    route: '/status/',
    name: 'GPT、Claude、Gemini 降智监测',
    keywords: 'Claude降智监测,ChatGPT降智,OpenAI官方状态,Anthropic状态探测,大模型吐字速度,TTFT首字延迟,AI模型波动监控',
    ldType: 'webapp',
  },
  'detector/index.html': {
    route: '/detector/',
    name: '模型指纹检测',
    keywords: 'AI模型检测,中转站掺假检测,API偷换模型检测,ChatGPT降智检测,Claude满血检测,lm-detector,分布指纹检测,鹈鹕骑车测试',
    ldType: 'webapp',
  },
  'arena/index.html': {
    route: '/arena/',
    name: 'AI 模型实战挑战赛与测评站导航',
    keywords: '大模型测评题库,AI降智测试题,推箱子AI挑战赛,SimpleBench题库,IFEval测试,多模型并发实测,AI直播测评工具,权威大模型测评网站',
    ldType: 'webapp',
  },
  'questions/index.html': {
    route: '/questions/',
    name: 'AI 模型测评题库',
    keywords: '大模型测评题库,AI降智测试题,大模型测试题目,AI编程测试题,提示词测试,模型能力测试,防刷题测评',
    ldType: 'webapp',
  },
  'network-detector/index.html': {
    route: '/network-detector/',
    name: 'AI 服务网络环境检测',
    keywords: 'Claude支持地区,ChatGPT支持地区,Gemini支持地区,AI网络环境检测,出口IP检测,IPv6检测',
    ldType: 'webapp',
  },
  'nav/index.html': {
    route: '/nav/',
    name: 'AI 编程实战导航与开源生态',
    keywords: 'AI编程导航,Claude Code工具,Codex CLI,OpenCode,MCP插件大全,AI编程学习路线,Claude Defender,回环Loop',
    ldType: 'collection',
  },
  'model/index.html': {
    route: '/model/',
    name: '模型单卡详情与定价规格',
    keywords: 'AI模型详情,大模型上下文长度,API输入输出价格,模型五维评分卡,LLM Specs',
    ldType: 'dataset',
  },
  'methodology/index.html': {
    route: '/methodology/',
    name: '评测方法与综合评分算法',
    keywords: 'AI评测方法,大模型评分算法,防数据污染评测,帕累托性价比公式,非语义指纹原理,GouziKit Composite',
    ldType: 'article',
  },
  'api-skill/index.html': {
    route: '/api-skill/',
    name: '开放数据 API 与 Agent Skill',
    keywords: '免费AI榜单API,大模型定价JSON接口,Claude Code Skill,Codex开工检查Skill,OpenRouter同步数据',
    ldType: 'article',
  },
  'about/index.html': {
    route: '/about/',
    name: '关于 GouziKit 与合作联系',
    keywords: '关于GouziKit,独立AI评测站,开源模型榜单,AI自媒体测评工具',
    ldType: 'about',
  },
};

function buildJsonLd(meta, title, desc) {
  const url = `${BASE}${meta.route}`;
  const org = {
    '@type': 'Organization',
    '@id': `${BASE}/#organization`,
    name: 'GouziKit',
    url: BASE,
    logo: { '@type': 'ImageObject', url: `${BASE}/favicon.svg` },
    sameAs: [
      'https://space.bilibili.com/3769064868548107',
      'https://www.douyin.com/user/MS4wLjABAAAA2LTBSZUqVlfQkFCNIkUf2-WPvkEzt7ULNCw7-4FopEsxEuk8f1f1b0dpuRsdkT2c',
      'https://github.com/gouzikit',
      'https://x.com/gouzikit',
      'https://t.me/dogclass01',
    ],
  };
  const graph = [org];

  if (meta.ldType === 'home') {
    graph.push({
      '@type': 'WebSite',
      '@id': `${BASE}/#website`,
      name: 'GouziKit — AI 模型参考分、订阅额度与降智监测',
      url: BASE,
      publisher: { '@id': `${BASE}/#organization` },
      inLanguage: ['zh-CN', 'en'],
      potentialAction: {
        '@type': 'SearchAction',
        target: `${BASE}/leaderboard/?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    });
    graph.push({
      '@type': 'Dataset',
      name: 'GouziKit AI Model Profiles & Pricing Dataset',
      description: desc,
      url: `${BASE}/data/live-data.json`,
      creator: { '@id': `${BASE}/#organization` },
      license: 'https://opensource.org/licenses/MIT',
      distribution: { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${BASE}/data/live-data.json` },
    });
    graph.push({
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: '如何检测第三方 API 中转站有没有偷偷换模型或降智？',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '可在 GouziKit 模型检测页（gouzikit.com/detector/）选择声称型号并发送 2 到 3 次探针，页面会把回答与 90 款模型的参照指纹比对，给出一致、接近或不一致的结论。结果在浏览器本地计算，不保存 API Key；没有 Key 时可以用手动模式。结论是统计判断，存在误判可能，建议复测后再下定论。',
          },
        },
        {
          '@type': 'Question',
          name: 'Claude Max、OpenAI Pro 和国产包月订阅哪个更划算？',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'GouziKit 订阅额度页（gouzikit.com/subscriptions/）列出各家套餐的官方价格与限额，并按同一平台内的额度倍数计算同样的钱能买多少。不同平台的额度口径不同，不能直接比较。每项数据都附来源和核对日期。',
          },
        },
        {
          '@type': 'Question',
          name: '推理模型的思考 Token 会多花多少钱？',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '思考 Token 按输出价收费，写得越多花得越多，所以单价低的模型不一定省钱。GouziKit 在 gouzikit.com/token-efficiency/ 列出 Artificial Analysis 实测的每题费用，思考 Token 已算在内。',
          },
        },
        {
          '@type': 'Question',
          name: 'GouziKit 的模型定价和榜单数据多久更新一次？',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '通过 GitHub Actions 每 2 小时自动同步 OpenRouter 在售模型定价、上下文窗口与官方 Statuspage 状态，全部数据开放免 Key 访问（gouzikit.com/data/live-data.json）。',
          },
        },
      ],
    });
  } else {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '首页', item: `${BASE}/` },
        { '@type': 'ListItem', position: 2, name: meta.name, item: url },
      ],
    });
    const typeMap = {
      webapp: 'WebApplication',
      dataset: 'Dataset',
      article: 'TechArticle',
      about: 'AboutPage',
      collection: 'CollectionPage',
    };
    const item = {
      '@type': typeMap[meta.ldType] || 'WebPage',
      name: title,
      description: desc,
      url,
      inLanguage: 'zh-CN',
      publisher: { '@id': `${BASE}/#organization` },
    };
    if (meta.ldType === 'webapp') {
      item.applicationCategory = 'DeveloperApplication';
      item.operatingSystem = 'Web';
      item.offers = { '@type': 'Offer', price: '0', priceCurrency: 'USD' };
    }
    graph.push(item);
  }

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
}

const versioned = (html) => html.replace(/\/assets\/([\w.-]+\.(?:js|css))(?:\?v=\w+)?(?=")/g, (_, name) => `/assets/${name}?v=${stamp(name)}`);
// 自带页头信息的页面只更新版本号
for (const rel of ['leaderboard/overall/index.html', 'sandbox/index.html']) fs.writeFileSync(path.join(ROOT, rel), versioned(fs.readFileSync(path.join(ROOT, rel), 'utf8')), 'utf8');

for (const [rel, meta] of Object.entries(PAGE_SEO)) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(rel)) continue;
  const fullPath = path.join(ROOT, rel);
  if (!fs.existsSync(fullPath)) continue;
  let html = fs.readFileSync(fullPath, 'utf8');

  html = versioned(html);

  // Strip any previously injected SEO block so script is 100% idempotent
  html = html.replace(/\s*<!-- GOUZIKIT-SEO-START -->[\s\S]*?<!-- GOUZIKIT-SEO-END -->/g, '');

  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  const title = (titleMatch?.[1] || 'GouziKit').trim();
  const desc = (descMatch?.[1] || 'GouziKit AI 模型参考分、订阅额度与降智监测').trim();
  const canonical = `${BASE}${meta.route}`;
  const jsonLd = buildJsonLd(meta, title, desc);

  const preload = rel === 'subscriptions/index.html'
    ? '\n  <link rel="preload" href="/data/subscriptions.json" as="fetch" crossorigin="anonymous" />'
    : /\/assets\/(?:pages|office|overall|status)\.js/.test(html)
    ? '\n  <link rel="preload" href="/data/live-data.json" as="fetch" crossorigin="anonymous" />'
    : '';

  const seoBlock = `
  <!-- GOUZIKIT-SEO-START -->
  <meta name="keywords" content="${meta.keywords}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <meta name="author" content="GouziKit" />
  <link rel="canonical" href="${canonical}" />
  <link rel="alternate" hreflang="zh-CN" href="${canonical}" />
  <link rel="alternate" hreflang="x-default" href="${canonical}" />
  <meta property="og:type" content="${meta.ldType === 'article' ? 'article' : 'website'}" />
  <meta property="og:site_name" content="GouziKit" />
  <meta property="og:locale" content="zh_CN" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:title" content="${title.replace(/"/g, '&quot;')}" />
  <meta property="og:description" content="${desc.replace(/"/g, '&quot;')}" />
  <meta property="og:image" content="${OG_IMG}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@gouzikit" />
  <meta name="twitter:title" content="${title.replace(/"/g, '&quot;')}" />
  <meta name="twitter:description" content="${desc.replace(/"/g, '&quot;')}" />
  <meta name="twitter:image" content="${OG_IMG}" />
  <script type="application/ld+json">${jsonLd}</script>${preload}
  <!-- GOUZIKIT-SEO-END -->`;

  html = html.replace(/\s*<\/head>/, `${seoBlock}\n</head>`);
  fs.writeFileSync(fullPath, html, 'utf8');
  console.log('[seo] Enhanced:', rel);
}
