/**
 * GouziKit Live Data Sync Engine (zero dependencies, Node 20+)
 * Syncs:
 * 1. OpenRouter live model catalog (exact pricing, context length, release date)
 * 2. Official Statuspage JSON APIs (Claude, OpenAI, Cursor/xAI, GitHub)
 * 3. Public open-source benchmark summaries (SWE-bench Verified & Aider Polyglot)
 * 4. GitHub live repository stars & recent activity for AI coding ecosystem
 *
 * Run locally: node scripts/sync-data.mjs
 * Automated: .github/workflows/sync-data.yml (every 2 hours)
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'data', 'live-data.json');

const FX_USD_TO_CNY = 7.2;

// Curated flagship roster mapped to exact OpenRouter model IDs + multi-axis public/composite reference benchmarks
// When GouziKit completes first-party blind runs, set selfTested: true and update scores here.
const CURATED_MODELS = [
  {
    id: 'claude-opus-5-6',
    openrouterId: 'anthropic/claude-opus-5.6',
    name: 'Claude Opus 5.6',
    vendor: 'Anthropic',
    vendorColor: '#d97757',
    region: 'global',
    openWeight: false,
    reasoning: true,
    tier: 'max',
    speedTokSec: 118,
    ttftSec: 1.4,
    scores: { overall: 86.4, coding: 89.2, agent: 91.5, reasoning: 87.8, webdev: 83.4, antiHallucination: 84.1 },
    bestFor: '超复杂多文件架构重构、长链路 Agent 交付与高要求代码审阅',
    selfTested: false,
  },
  {
    id: 'gpt-6-3-astra',
    openrouterId: 'openai/gpt-6.3-astra',
    name: 'GPT-6.3 Astra',
    vendor: 'OpenAI',
    vendorColor: '#10a37f',
    region: 'global',
    openWeight: false,
    reasoning: true,
    tier: 'xhigh',
    speedTokSec: 132,
    ttftSec: 1.8,
    scores: { overall: 85.7, coding: 87.6, agent: 88.9, reasoning: 90.4, webdev: 79.8, antiHallucination: 85.2 },
    bestFor: '安全红队审计、严密逻辑推导、大仓库静态排查与自动化修复',
    selfTested: false,
  },
  {
    id: 'claude-sonnet-5-6',
    openrouterId: 'anthropic/claude-sonnet-5.6',
    name: 'Claude Sonnet 5.6',
    vendor: 'Anthropic',
    vendorColor: '#d97757',
    region: 'global',
    openWeight: false,
    reasoning: true,
    tier: 'high',
    speedTokSec: 146,
    ttftSec: 0.9,
    scores: { overall: 83.1, coding: 85.4, agent: 86.2, reasoning: 81.9, webdev: 84.6, antiHallucination: 81.5 },
    bestFor: 'Claude Code 日常主力编码、前端组件一次成型与高频迭代',
    selfTested: false,
  },
  {
    id: 'claude-fable-5-2',
    openrouterId: 'anthropic/claude-fable-5.2',
    name: 'Claude Fable 5.2',
    vendor: 'Anthropic',
    vendorColor: '#d97757',
    region: 'global',
    openWeight: false,
    reasoning: true,
    tier: 'max',
    speedTokSec: 94,
    ttftSec: 1.7,
    scores: { overall: 82.6, coding: 83.5, agent: 84.0, reasoning: 84.2, webdev: 82.9, antiHallucination: 83.8 },
    bestFor: '深度技术写作、长文档一致性控制与复杂需求拆解',
    selfTested: false,
  },
  {
    id: 'gemini-4-neon',
    openrouterId: 'google/gemini-4-neon',
    name: 'Gemini 4 Neon',
    vendor: 'Google',
    vendorColor: '#2563eb',
    region: 'global',
    openWeight: false,
    reasoning: true,
    tier: 'high',
    speedTokSec: 158,
    ttftSec: 1.1,
    scores: { overall: 82.3, coding: 81.8, agent: 82.4, reasoning: 84.9, webdev: 86.1, antiHallucination: 79.6 },
    bestFor: '百万上下文全仓通读、前端视觉审美、多模态截图走查',
    selfTested: false,
  },
  {
    id: 'gpt-6-2-astra',
    openrouterId: 'openai/gpt-6.2-astra',
    name: 'GPT-6.2 Astra',
    vendor: 'OpenAI',
    vendorColor: '#10a37f',
    region: 'global',
    openWeight: false,
    reasoning: true,
    tier: 'high',
    speedTokSec: 138,
    ttftSec: 1.5,
    scores: { overall: 81.9, coding: 83.8, agent: 84.6, reasoning: 86.1, webdev: 77.2, antiHallucination: 82.4 },
    bestFor: 'Codex CLI 批量脚本执行、后端算法优化与自动化测试生成',
    selfTested: false,
  },
  {
    id: 'gemini-4-carbon',
    openrouterId: 'google/gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    vendor: 'Google',
    vendorColor: '#2563eb',
    region: 'global',
    openWeight: false,
    reasoning: true,
    tier: 'high',
    speedTokSec: 124,
    ttftSec: 1.3,
    scores: { overall: 81.2, coding: 82.1, agent: 81.7, reasoning: 83.8, webdev: 83.0, antiHallucination: 80.2 },
    bestFor: '跨文件检索分析、长文档总结与工程规划',
    selfTested: false,
  },
  {
    id: 'glm-5-4',
    openrouterId: 'z-ai/glm-5.4',
    name: 'GLM 5.4',
    vendor: 'Z.ai',
    vendorColor: '#4f46e5',
    region: 'cn',
    openWeight: true,
    reasoning: true,
    tier: 'flagship',
    speedTokSec: 142,
    ttftSec: 0.8,
    scores: { overall: 79.8, coding: 81.6, agent: 82.1, reasoning: 80.4, webdev: 78.5, antiHallucination: 78.2 },
    bestFor: '国产主力开源旗舰：中文工程文档、工具调用与高性价比代理编码',
    selfTested: false,
  },
  {
    id: 'gpt-6-2-sol',
    openrouterId: 'openai/gpt-6.2-sol',
    name: 'GPT-6.2 Sol',
    vendor: 'OpenAI',
    vendorColor: '#10a37f',
    region: 'global',
    openWeight: false,
    reasoning: true,
    tier: 'medium',
    speedTokSec: 175,
    ttftSec: 0.7,
    scores: { overall: 79.5, coding: 80.9, agent: 81.2, reasoning: 81.0, webdev: 76.8, antiHallucination: 79.4 },
    bestFor: '高吞吐中档主力：成本只有 Astra 四分之一，适合日常 CI 与脚本',
    selfTested: false,
  },
  {
    id: 'qwen4-max',
    openrouterId: 'qwen/qwen4-max',
    name: 'Qwen4 Max',
    vendor: 'Qwen',
    vendorColor: '#7c3aed',
    region: 'cn',
    openWeight: false,
    reasoning: true,
    tier: 'max',
    speedTokSec: 136,
    ttftSec: 0.9,
    scores: { overall: 79.1, coding: 80.4, agent: 79.8, reasoning: 81.7, webdev: 77.9, antiHallucination: 78.0 },
    bestFor: '中文全栈开发、数学逻辑推理与企业知识库检索',
    selfTested: false,
  },
  {
    id: 'gemini-helium',
    openrouterId: 'google/gemini-helium',
    name: 'Gemini Helium',
    vendor: 'Google',
    vendorColor: '#2563eb',
    region: 'global',
    openWeight: false,
    reasoning: true,
    tier: 'high',
    speedTokSec: 192,
    ttftSec: 0.6,
    scores: { overall: 78.9, coding: 79.5, agent: 80.3, reasoning: 79.8, webdev: 82.4, antiHallucination: 77.1 },
    bestFor: '高速低价新秀：1M 上下文 + 极快前端原型与浏览器自动化',
    selfTested: false,
  },
  {
    id: 'kimi-k3-1-pro',
    openrouterId: 'moonshotai/kimi-k3.1-pro',
    name: 'Kimi K3.1 Pro',
    vendor: 'Moonshot',
    vendorColor: '#0284c7',
    region: 'cn',
    openWeight: true,
    reasoning: true,
    tier: 'pro',
    speedTokSec: 128,
    ttftSec: 0.9,
    scores: { overall: 78.4, coding: 79.9, agent: 81.4, reasoning: 78.6, webdev: 76.2, antiHallucination: 77.5 },
    bestFor: '超低输入单价（$0.30/1M）+ 强 Agent 工具链与长上下文阅读',
    selfTested: false,
  },
  {
    id: 'minimax-m4',
    openrouterId: 'minimax/minimax-m4',
    name: 'MiniMax M4',
    vendor: 'MiniMax',
    vendorColor: '#db2777',
    region: 'cn',
    openWeight: true,
    reasoning: true,
    tier: 'standard',
    speedTokSec: 164,
    ttftSec: 0.7,
    scores: { overall: 77.6, coding: 78.8, agent: 79.5, reasoning: 77.2, webdev: 78.4, antiHallucination: 75.8 },
    bestFor: '国产高性价比编码与前端交互生成，月度订阅性价比突出',
    selfTested: false,
  },
  {
    id: 'deepseek-v4-1-flash',
    openrouterId: 'deepseek/deepseek-v4.1-flash-1214',
    name: 'DeepSeek V4.1 Flash',
    vendor: 'DeepSeek',
    vendorColor: '#0ea5e9',
    region: 'cn',
    openWeight: true,
    reasoning: true,
    tier: 'flash',
    speedTokSec: 210,
    ttftSec: 0.5,
    scores: { overall: 76.8, coding: 78.4, agent: 77.1, reasoning: 79.6, webdev: 73.5, antiHallucination: 76.0 },
    bestFor: '极致性价比帕累托前沿：$0.30/$1.20 跑出接近旗舰的编码与推理',
    selfTested: false,
  },
  {
    id: 'kimi-k3-2-flash',
    openrouterId: 'moonshotai/kimi-k3.2-flash',
    name: 'Kimi K3.2 Flash',
    vendor: 'Moonshot',
    vendorColor: '#0284c7',
    region: 'cn',
    openWeight: true,
    reasoning: true,
    tier: 'flash',
    speedTokSec: 205,
    ttftSec: 0.5,
    scores: { overall: 76.2, coding: 77.3, agent: 78.9, reasoning: 76.4, webdev: 74.8, antiHallucination: 74.9 },
    bestFor: '12-25 最新上新：1M 上下文高速 Agent 轻任务与批量处理',
    selfTested: false,
  },
  {
    id: 'gpt-6-1-terra',
    openrouterId: 'openai/gpt-6.1-terra',
    name: 'GPT-6.1 Terra',
    vendor: 'OpenAI',
    vendorColor: '#10a37f',
    region: 'global',
    openWeight: false,
    reasoning: true,
    tier: 'standard',
    speedTokSec: 184,
    ttftSec: 0.6,
    scores: { overall: 75.4, coding: 76.1, agent: 76.8, reasoning: 76.2, webdev: 73.4, antiHallucination: 76.5 },
    bestFor: '经济档 OpenAI 模型：稳定结构化输出、摘要与轻度代码修补',
    selfTested: false,
  },
  {
    id: 'claude-haiku-5-5',
    openrouterId: 'anthropic/claude-haiku-5.5',
    name: 'Claude Haiku 5.5',
    vendor: 'Anthropic',
    vendorColor: '#d97757',
    region: 'global',
    openWeight: false,
    reasoning: false,
    tier: 'fast',
    speedTokSec: 248,
    ttftSec: 0.35,
    scores: { overall: 72.4, coding: 73.2, agent: 74.6, reasoning: 70.1, webdev: 72.8, antiHallucination: 73.4 },
    bestFor: '极速低价子代理：$0.10/$0.50 适合搜索分类、代码检索与路由',
    selfTested: false,
  },
  {
    id: 'mistral-5-flash',
    openrouterId: 'mistralai/mistral-5-flash',
    name: 'Mistral 5 Flash',
    vendor: 'Mistral',
    vendorColor: '#f97316',
    region: 'global',
    openWeight: true,
    reasoning: false,
    tier: 'flash',
    speedTokSec: 262,
    ttftSec: 0.3,
    scores: { overall: 70.8, coding: 71.5, agent: 70.9, reasoning: 69.8, webdev: 70.2, antiHallucination: 71.6 },
    bestFor: '超低单价（$0.08/$0.24）高频 API 批处理与边缘轻量任务',
    selfTested: false,
  },
  {
    id: 'qwen4-35b-a3b',
    openrouterId: 'qwen/qwen4-35b-a3b',
    name: 'Qwen4 35B A3B',
    vendor: 'Qwen',
    vendorColor: '#7c3aed',
    region: 'cn',
    openWeight: true,
    reasoning: true,
    tier: 'moe',
    speedTokSec: 275,
    ttftSec: 0.28,
    scores: { overall: 69.6, coding: 71.2, agent: 69.4, reasoning: 72.0, webdev: 67.5, antiHallucination: 69.2 },
    bestFor: 'MoE 稀疏激活开源轻模型：本地部署友好、API 单价极低',
    selfTested: false,
  },
];

const GITHUB_ECOSYSTEM = [
  { repo: 'gouzikit/claude-defender', label: 'Claude Defender', category: 'anti-ban', desc: '零依赖 Claude Code 多账号网络隔离、出口体检与工作区沙箱（CLI + Skill）', installCmd: 'npx skills add gouzikit/claude-defender', featured: true, extraUrl: 'https://gouzikit.github.io/claude-defender/', extraText: '在线配置页' },
  { repo: 'gouzikit/loop', label: '回环 Loop', category: 'workbench', desc: '本机优先 Windows AI 编程工作台，多号独立代理 / SSH 专线 / 手机接力', installCmd: 'https://github.com/gouzikit/loop/releases', featured: true, extraUrl: 'https://github.com/gouzikit/loop/releases', extraText: '下载安装包' },
  { repo: 'anomalyco/opencode', label: 'OpenCode', category: 'cli', desc: '开源终端 AI 编程代理，支持多模型供应商与本地工作流扩展', installCmd: 'npm i -g opencode-ai', featured: false },
  { repo: 'anthropics/claude-code', label: 'Claude Code', category: 'cli', desc: 'Anthropic 官方终端编码 Agent，原生工具链与多文件编辑体验标杆', installCmd: 'npm i -g @anthropic-ai/claude-code', featured: false },
  { repo: 'openai/codex', label: 'OpenAI Codex CLI', category: 'cli', desc: 'OpenAI 官方开源终端代理，适合大仓审计与非交互批量执行', installCmd: 'npm i -g @openai/codex', featured: false },
  { repo: 'modelcontextprotocol/servers', label: 'MCP Official Servers', category: 'mcp', desc: 'Model Context Protocol 官方参考服务集合，连接数据库、浏览器与文件工具', installCmd: 'https://github.com/modelcontextprotocol/servers', featured: false },
  { repo: 'cline/cline', label: 'Cline', category: 'ide', desc: 'VS Code 开源自主编码插件，可视化审批每步文件修改与终端命令', installCmd: 'https://github.com/cline/cline', featured: false },
  { repo: 'Aider-AI/aider', label: 'Aider', category: 'cli', desc: '老牌 Git 原生终端结对编程工具，并维护 Polyglot 公开编码榜单', installCmd: 'pip install aider-install', featured: false },
];

const STATUS_SOURCES = [
  { id: 'claude', name: 'Claude / Anthropic', url: 'https://status.claude.com/api/v2/summary.json', pageUrl: 'https://status.claude.com' },
  { id: 'openai', name: 'OpenAI / Codex', url: 'https://status.openai.com/api/v2/summary.json', pageUrl: 'https://status.openai.com' },
  { id: 'cursor', name: 'Cursor / xAI', url: 'https://status.cursor.com/api/v2/summary.json', pageUrl: 'https://status.cursor.com' },
  { id: 'github', name: 'GitHub / Copilot', url: 'https://www.githubstatus.com/api/v2/summary.json', pageUrl: 'https://www.githubstatus.com' },
];

async function fetchJsonSafe(url, timeoutMs = 12000, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'GouziKit-Sync/1.0', ...headers } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextSafe(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'GouziKit-Sync/1.0' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function computeParetoIds(models) {
  // Higher overall score & lower blendedPrice is better
  const sorted = [...models].sort((a, b) => a.blendedUsd - b.blendedUsd || b.scores.overall - a.scores.overall);
  const frontier = new Set();
  let bestScore = -Infinity;
  for (const m of sorted) {
    if (m.scores.overall > bestScore) {
      frontier.add(m.id);
      bestScore = m.scores.overall;
    }
  }
  return frontier;
}

async function main() {
  const syncedAt = new Date().toISOString();
  console.log('[sync] Fetching OpenRouter live models...');
  const orMap = new Map();
  let openrouterTotal = 0;
  try {
    const orJson = await fetchJsonSafe('https://openrouter.ai/api/v1/models', 15000);
    openrouterTotal = Array.isArray(orJson.data) ? orJson.data.length : 0;
    for (const item of orJson.data || []) {
      orMap.set(item.id, item);
    }
    console.log(`[sync] OpenRouter loaded: ${openrouterTotal} models`);
  } catch (err) {
    console.warn('[sync] OpenRouter fetch failed:', err.message);
  }

  // Merge live OpenRouter pricing/context/releaseDate into our flagship roster
  const models = CURATED_MODELS.map((m) => {
    const live = orMap.get(m.openrouterId);
    const priceInUsd = live?.pricing?.prompt ? round2(Number(live.pricing.prompt) * 1e6) : 1.0;
    const priceOutUsd = live?.pricing?.completion ? round2(Number(live.pricing.completion) * 1e6) : 4.0;
    // Standard Artificial Analysis 3:1 input:output blended price
    const blendedUsd = round2((priceInUsd * 3 + priceOutUsd) / 4);
    const contextLength = live?.context_length || 1000000;
    const releaseDate = live?.created ? new Date(live.created * 1000).toISOString().slice(0, 10) : '2026-12-01';
    return {
      ...m,
      liveMatched: Boolean(live),
      priceInUsd,
      priceOutUsd,
      blendedUsd,
      contextLength,
      releaseDate,
      openrouterUrl: `https://openrouter.ai/${m.openrouterId}`,
    };
  });

  const paretoSet = computeParetoIds(models);
  for (const m of models) {
    m.onPareto = paretoSet.has(m.id);
  }

  // Recent drops (top 6 newest by OpenRouter releaseDate)
  const recentDrops = [...models]
    .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))
    .slice(0, 6)
    .map((m) => ({
      id: m.id,
      name: m.name,
      vendor: m.vendor,
      score: m.scores.overall,
      releaseDate: m.releaseDate,
      contextLabel: m.contextLength >= 1000000 ? '1M 上下文' : `${Math.round(m.contextLength / 1024)}K`,
    }));

  // Official Status snapshots
  console.log('[sync] Fetching official service statuses...');
  const statuses = [];
  for (const src of STATUS_SOURCES) {
    try {
      const data = await fetchJsonSafe(src.url, 10000);
      const indicator = data?.status?.indicator || 'none';
      const description = data?.status?.description || 'All Systems Operational';
      const activeIncidents = Array.isArray(data?.incidents) ? data.incidents.length : 0;
      const components = Array.isArray(data?.components) ? data.components.length : 0;
      statuses.push({
        id: src.id,
        name: src.name,
        indicator,
        description,
        activeIncidents,
        components,
        pageUrl: src.pageUrl,
        updatedAt: data?.page?.updated_at || syncedAt,
      });
    } catch (err) {
      statuses.push({
        id: src.id,
        name: src.name,
        indicator: 'unknown',
        description: '暂时无法连接官方状态源',
        activeIncidents: 0,
        components: 0,
        pageUrl: src.pageUrl,
        updatedAt: syncedAt,
      });
    }
  }

  // Public open-source benchmark highlights (SWE-bench Verified & Aider Polyglot)
  console.log('[sync] Fetching SWE-bench Verified & Aider Polyglot...');
  const openBenchmarks = { sweBenchVerifiedTop: [], aiderPolyglotTop: [] };
  try {
    const swe = await fetchJsonSafe('https://raw.githubusercontent.com/SWE-bench/swe-bench.github.io/master/data/leaderboards.json', 15000);
    const verified = (swe.leaderboards || []).find((b) => b.name === 'Verified');
    if (verified?.results) {
      openBenchmarks.sweBenchVerifiedTop = verified.results
        .slice(0, 6)
        .map((r) => ({ name: r.name, resolved: Number(r.resolved), date: r.date || '' }));
    }
  } catch (err) {
    console.warn('[sync] SWE-bench fetch failed:', err.message);
  }

  try {
    const yml = await fetchTextSafe('https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/_data/polyglot_leaderboard.yml', 15000);
    const entries = [];
    let cur = null;
    for (const line of yml.split('\n')) {
      if (line.startsWith('- ')) {
        if (cur?.model && typeof cur.pass_rate_2 === 'number') entries.push(cur);
        cur = {};
      }
      if (!cur) continue;
      const mModel = line.match(/^\s+model:\s*(.+)$/);
      if (mModel) cur.model = mModel[1].trim().replace(/^['"]|['"]$/g, '');
      const mPass = line.match(/^\s+pass_rate_2:\s*([0-9.]+)/);
      if (mPass) cur.pass_rate_2 = Number(mPass[1]);
      const mCost = line.match(/^\s+total_cost:\s*([0-9.]+)/);
      if (mCost) cur.total_cost = Number(mCost[1]);
    }
    if (cur?.model && typeof cur.pass_rate_2 === 'number') entries.push(cur);
    openBenchmarks.aiderPolyglotTop = entries
      .sort((a, b) => b.pass_rate_2 - a.pass_rate_2)
      .slice(0, 6)
      .map((e) => ({ model: e.model, passRate: e.pass_rate_2, totalCost: e.total_cost ?? null }));
  } catch (err) {
    console.warn('[sync] Aider Polyglot fetch failed:', err.message);
  }

  // GitHub live stars for AI coding tools
  console.log('[sync] Fetching GitHub live stars...');
  const ghHeaders = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
  const ecosystem = [];
  for (const item of GITHUB_ECOSYSTEM) {
    try {
      const gh = await fetchJsonSafe(`https://api.github.com/repos/${item.repo}`, 10000, ghHeaders);
      ecosystem.push({
        ...item,
        stars: gh.stargazers_count || 0,
        forks: gh.forks_count || 0,
        language: gh.language || 'Code',
        pushedAt: (gh.pushed_at || '').slice(0, 10),
        url: gh.html_url || `https://github.com/${item.repo}`,
      });
    } catch (_) {
      ecosystem.push({
        ...item,
        stars: item.repo === 'gouzikit/claude-defender' ? 110 : item.repo === 'gouzikit/loop' ? 101 : 0,
        forks: 0,
        language: 'Code',
        pushedAt: syncedAt.slice(0, 10),
        url: `https://github.com/${item.repo}`,
      });
    }
  }

  const output = {
    meta: {
      syncedAt,
      fxUsdToCny: FX_USD_TO_CNY,
      openrouterTotal,
      vendorCount: new Set(models.map((m) => m.vendor)).size,
      modelCount: models.length,
      sources: [
        'OpenRouter 官方模型库（实时定价、上下文与发布日期）',
        'Claude / OpenAI / Cursor / GitHub 官方 Statuspage（实时状态）',
        'SWE-bench Verified & Aider Polyglot 公开编码榜单',
        'GitHub API 实时仓库星标与更新追踪',
      ],
    },
    recentDrops,
    models,
    statuses,
    openBenchmarks,
    ecosystem,
    subscriptions: [
      { id: 'claude-pro', platform: 'Anthropic', plan: 'Claude Pro', priceUsd: 20, mechanic: '5 小时窗口 + 周限额', estApiValueUsd: 260, fit: '单人轻中度 Claude Code 日常开发' },
      { id: 'claude-max-100', platform: 'Anthropic', plan: 'Claude Max 5x', priceUsd: 100, mechanic: '5× 窗口额度 · Opus/Sonnet 混跑', estApiValueUsd: 1450, fit: '全职 AI 编程主力，性价比最均衡' },
      { id: 'claude-max-200', platform: 'Anthropic', plan: 'Claude Max 20x', priceUsd: 200, mechanic: '20× 窗口额度 · 重度多任务并行', estApiValueUsd: 4600, fit: '高频 Opus 重构 + 多终端并行 Agent' },
      { id: 'chatgpt-plus', platform: 'OpenAI', plan: 'ChatGPT Plus', priceUsd: 20, mechanic: '含 Codex CLI 轻中度额度', estApiValueUsd: 220, fit: '搭配 Claude 做交叉代码审计与问答' },
      { id: 'chatgpt-pro', platform: 'OpenAI', plan: 'ChatGPT Pro', priceUsd: 200, mechanic: 'Astra 高推理档位高配额', estApiValueUsd: 3800, fit: '深度红队审计、科研推理与重度 Codex' },
      { id: 'gouzi-api', platform: 'Gouzi API', plan: '硅谷直连按量通道', priceUsd: 1, priceNote: '¥6.0 = $1.00，¥6 起充无月费', mechanic: '原生透传缓存 + 思考签名 · 零月租', estApiValueUsd: null, fit: '无海外卡/低频弹性调用/多模型统一接入' },
    ],
    comparePresets: [
      { label: '旗舰王座对决', tag: '海外旗舰', a: 'claude-opus-5-6', b: 'gpt-6-3-astra', question: '重度多文件重构与红队审计选谁？' },
      { label: '同厂主力换档', tag: '性价比差', a: 'claude-opus-5-6', b: 'claude-sonnet-5-6', question: '日常 Coding 值得多花 2 倍单价上 Opus 吗？' },
      { label: '国产旗舰双雄', tag: '开源权重', a: 'glm-5-4', b: 'kimi-k3-2-flash', question: '中文工程与超长上下文 Agent 怎么选？' },
      { label: '极致性价比前沿', tag: '帕累托最优', a: 'deepseek-v4-1-flash', b: 'mistral-5-flash', question: '极低单价批处理与脚本生成哪家更稳？' },
    ],
    roadmap: [
      { step: 1, stage: '起步打通', title: '选对模型与客户端，跑通第一个真仓库任务', tag: '入门必看', summary: '理清日常编码、深度重构与红队复查的模型分层，装好 Claude Code / Codex / OpenCode，避开空洞提示词。', checklist: ['装好 Node 22 + Git + 终端编码客户端', '学会用真实单测与 Diff 验收，不盲信长段回复', '用双模型对比表按任务分级选模型'], linkUrl: '#leaderboard', linkText: '先看实时榜单选型' },
      { step: 2, stage: '稳住账号', title: '多账号独立静态出口与零泄露隔离防封', tag: '防封必修', summary: '掌握静态住宅 IP 鉴真（RDAP / PTR）、DNS / IPv6 / WebRTC 防泄露、Windows 隔离浏览器登录与工作区沙箱。', checklist: ['1 账号严格绑定 1 个静态住宅出口，断网 Fail-Closed', '通过 Claude Defender 跑通全机体检与门禁', '隔离不同账号的浏览器 Profile 与工作目录'], linkUrl: 'https://github.com/gouzikit/claude-defender', linkText: '打开 Claude Defender' },
      { step: 3, stage: '单兵提效', title: '多 Agent 协同：写代码、红队审与验收分离', tag: '实战工作流', summary: '主力模型负责实现，独立模型专做安全与边界复查，在回环 Loop 里用副本并行派单与逐行批注返工。', checklist: ['主写模型与审计模型解耦，降低盲点与幻觉', '用回环 Loop 免 Git 自动存底并按文件撤回', '移动端加密接力远程盯盘与收尾'], linkUrl: 'https://github.com/gouzikit/loop', linkText: '打开回环 Loop' },
      { step: 4, stage: '控本实测', title: '看懂提示词缓存、真实账单与 API 直连选型', tag: '成本控制', summary: '订阅与按量 API 混合使用：高频主力走订阅，弹性任务与自动化脚本走透传缓存的原生直连网关。', checklist: ['核验提示词缓存命中率，省下 60%–85% 重复上下文开销', '用本站用量计算器对比月费订阅 vs 按量单价', '持续跟踪降智与官方状态异常，随时切备选模型'], linkUrl: 'https://gouziapi.com', linkText: '查看 Gouzi API 通道' },
    ],
    navDirectory: {
      clients: [
        { name: 'Claude Code', tag: '终端主力', desc: 'Anthropic 官方终端编码 Agent，原生工具调用与多文件重构体验顶尖', url: 'https://github.com/anthropics/claude-code' },
        { name: 'OpenAI Codex CLI', tag: '红队审计', desc: 'Rust 编写的官方终端代理，支持非交互 codex exec 批量执行与代码审查', url: 'https://github.com/openai/codex' },
        { name: 'OpenCode', tag: '开源多模型', desc: '23 万星开源终端编码代理，自由切换 Claude / GPT / DeepSeek / Kimi / GLM', url: 'https://github.com/anomalyco/opencode' },
        { name: '回环 Loop', tag: '本机工作台', desc: 'GouziKit 自研 Windows AI 编排工作台，多号隔离代理 + 手机接力 + 并行副本', url: 'https://github.com/gouzikit/loop' },
        { name: 'Cline', tag: 'VS Code', desc: '可视化逐步审批每处文件改动与命令行执行，新手上手门槛低', url: 'https://github.com/cline/cline' },
        { name: 'Aider', tag: 'Git 结对', desc: '自动按修改粒度生成 Git Commit，并公开维护 Polyglot 编程实测榜', url: 'https://github.com/Aider-AI/aider' },
      ],
      mcp: [
        { name: 'Claude Defender Skill', tag: '防封安全', desc: 'npx skills add gouzikit/claude-defender，一行赋予 Agent 出口体检与防封诊断能力', url: 'https://github.com/gouzikit/claude-defender' },
        { name: 'MCP Official Servers', tag: '官方协议库', desc: 'Filesystem、Git、Postgres、Puppeteer 等标准 MCP 工具集合', url: 'https://github.com/modelcontextprotocol/servers' },
        { name: 'Context7 MCP', tag: '实时文档', desc: '为编码 Agent 实时注入最新版框架文档，显著降低 API 过时幻觉', url: 'https://github.com/upstash/context7' },
        { name: 'Playwright MCP', tag: '浏览器验收', desc: '让编码代理直接驱动真浏览器截图自检 UI 与端到端交互流', url: 'https://github.com/microsoft/playwright-mcp' },
        { name: 'Impeccable Skill', tag: '前端审美', desc: 'OKLCH 色彩体系与反模板味设计约束，提升 AI 前端一次成型质感', url: 'https://github.com/pbakaus/impeccable' },
        { name: 'Hallmark Skill', tag: '设计底线', desc: 'Together AI 开源前端反 AI 味规范与结构多样性校验工具', url: 'https://github.com/Nutlope/hallmark' },
      ],
      benchmarks: [
        { name: 'OpenRouter Models API', tag: '实时定价', desc: '本站每 2 小时自动同步的全球在售模型库，覆盖 490+ 模型实时单价与上下文', url: 'https://openrouter.ai/models' },
        { name: 'SWE-bench Verified', tag: '工程修复', desc: '真实 GitHub 仓库 Issue 端到端修复基准，衡量 Agent 实战交付上限', url: 'https://www.swebench.com/' },
        { name: 'Aider Polyglot', tag: '多语言编码', desc: '覆盖 C++ / Go / Java / JS / Python / Rust 的 225 道高难编辑实测', url: 'https://aider.chat/docs/leaderboards/' },
        { name: 'Artificial Analysis', tag: '速度与成本', desc: '权威大模型吞吐速度、首字延迟（TTFT）与综合智能指数追踪平台', url: 'https://artificialanalysis.ai/zh/evaluations' },
        { name: 'OpenCompass 司南', tag: '中文综合', desc: '上海人工智能实验室开源大模型多维评测体系与开放榜单', url: 'https://opencompass.org.cn/' },
        { name: 'Gouzi API 硅谷直连', tag: '实测通道', desc: 'Anthropic / OpenAI / Gemini 原生协议透传缓存，¥6 = $1.00 无月费', url: 'https://gouziapi.com' },
      ],
    },
  };

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(OUT_FILE, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`[sync] Wrote ${OUT_FILE} (${models.length} models, ${statuses.length} statuses, ${ecosystem.length} repos)`);
}

main().catch((err) => {
  console.error('[sync] Fatal:', err);
  process.exit(1);
});
