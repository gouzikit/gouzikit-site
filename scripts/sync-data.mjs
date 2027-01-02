/**
 * GouziKit Full-Catalog Live Data Sync Engine (Node 20+, zero dependencies)
 * Ingests ALL distinct live text models from OpenRouter (~320+ models across 50+ vendors),
 * enriches flagship & mainstream models with multi-axis evaluation profiles,
 * syncs official Statuspage JSONs, SWE-bench Verified, Aider Polyglot, and GitHub ecosystem stars.
 */

import { update as recordChanges } from './changes.mjs';
import { googleSummary } from '../functions/api/live-status.js';
import { publishSnapshot, writeGuide } from './build-scores.mjs';
import { updateReferences } from './references.mjs';
import { watchQuota } from './quota-watch.mjs';
import { syncOutside } from './outside.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'data', 'live-data.json');
const FX_USD_TO_CNY = 7.2;

const VENDOR_META = {
  anthropic: { name: 'Anthropic', region: 'global', color: '#d97757', open: false },
  openai: { name: 'OpenAI', region: 'global', color: '#10a37f', open: false },
  google: { name: 'Google', region: 'global', color: '#2563eb', open: false },
  deepseek: { name: 'DeepSeek', region: 'cn', color: '#0ea5e9', open: true },
  'z-ai': { name: 'Z.ai', region: 'cn', color: '#4f46e5', open: true },
  moonshotai: { name: 'Moonshot', region: 'cn', color: '#0284c7', open: true },
  qwen: { name: 'Qwen', region: 'cn', color: '#7c3aed', open: true },
  minimax: { name: 'MiniMax', region: 'cn', color: '#db2777', open: true },
  tencent: { name: 'Tencent', region: 'cn', color: '#059669', open: true },
  'bytedance-seed': { name: 'ByteDance Seed', region: 'cn', color: '#0891b2', open: true },
  bytedance: { name: 'ByteDance', region: 'cn', color: '#0891b2', open: false },
  stepfun: { name: 'StepFun', region: 'cn', color: '#6366f1', open: true },
  baidu: { name: 'Baidu', region: 'cn', color: '#2563eb', open: true },
  inclusionai: { name: 'InclusionAI', region: 'cn', color: '#0d9488', open: true },
  xiaomi: { name: 'Xiaomi', region: 'cn', color: '#ea580c', open: true },
  mistralai: { name: 'Mistral', region: 'global', color: '#f97316', open: true },
  meta: { name: 'Meta', region: 'global', color: '#0284c7', open: true },
  'meta-llama': { name: 'Meta Llama', region: 'global', color: '#0284c7', open: true },
  'x-ai': { name: 'xAI', region: 'global', color: '#1f2328', open: false },
  amazon: { name: 'Amazon', region: 'global', color: '#d97706', open: false },
  nvidia: { name: 'Nvidia', region: 'global', color: '#16a34a', open: true },
  cohere: { name: 'Cohere', region: 'global', color: '#0f766e', open: true },
  perplexity: { name: 'Perplexity', region: 'global', color: '#0891b2', open: false },
  upstage: { name: 'Upstage', region: 'global', color: '#7c3aed', open: false },
  thinkingmachines: { name: 'ThinkingMachines', region: 'global', color: '#475569', open: false },
  microsoft: { name: 'Microsoft', region: 'global', color: '#0284c7', open: true },
  'ibm-granite': { name: 'IBM Granite', region: 'global', color: '#1d4ed8', open: true },
  liquid: { name: 'Liquid AI', region: 'global', color: '#0284c7', open: true },
  'prime-intellect': { name: 'Prime Intellect', region: 'global', color: '#4f46e5', open: true },
  subquadratic: { name: 'Subquadratic', region: 'global', color: '#64748b', open: true },
  rekaai: { name: 'Reka', region: 'global', color: '#7c3aed', open: false },
};

// Legacy profile estimates keyed by exact OpenRouter model ID
const BENCHMARK_PROFILES = {
  'anthropic/claude-opus-5.6': { tier: 'max', scores: { coding: 89.2, agent: 91.5, reasoning: 87.8, webdev: 83.4, antiHallucination: 84.1 }, bestFor: '超复杂多文件架构重构、长链路 Agent 交付与高要求代码审阅' },
  'openai/gpt-6.3-astra': { tier: 'xhigh', scores: { coding: 87.6, agent: 88.9, reasoning: 90.4, webdev: 79.8, antiHallucination: 85.2 }, bestFor: '安全红队审计、严密逻辑推导、大仓库静态排查与自动化修复' },
  'anthropic/claude-sonnet-5.6': { tier: 'high', scores: { coding: 85.4, agent: 86.2, reasoning: 81.9, webdev: 84.6, antiHallucination: 81.5 }, bestFor: 'Claude Code 日常主力编码、前端组件一次成型与高频迭代' },
  'anthropic/claude-fable-5.2': { tier: 'max', scores: { coding: 83.5, agent: 84.0, reasoning: 84.2, webdev: 82.9, antiHallucination: 83.8 }, bestFor: '深度技术写作、长文档一致性控制与复杂需求拆解' },
  'google/gemini-4-neon': { tier: 'high', scores: { coding: 81.8, agent: 82.4, reasoning: 84.9, webdev: 86.1, antiHallucination: 79.6 }, bestFor: '百万上下文全仓通读、前端视觉审美、多模态截图走查' },
  'openai/gpt-6.2-astra-pro': { tier: 'pro', scores: { coding: 84.1, agent: 85.0, reasoning: 87.3, webdev: 77.5, antiHallucination: 83.0 }, bestFor: '高难度数学逻辑、重度架构审计与高置信度推理' },
  'openai/gpt-6.2-astra': { tier: 'high', scores: { coding: 83.8, agent: 84.6, reasoning: 86.1, webdev: 77.2, antiHallucination: 82.4 }, bestFor: 'Codex CLI 批量脚本执行、后端算法优化与自动化测试生成' },
  'anthropic/claude-mythos-5.2': { tier: 'max', scores: { coding: 82.4, agent: 82.8, reasoning: 83.5, webdev: 81.2, antiHallucination: 82.0 }, bestFor: '长上下文叙事、系统设计方案与多轮深度问答' },
  'google/gemini-4-carbon': { tier: 'high', scores: { coding: 82.1, agent: 81.7, reasoning: 83.8, webdev: 83.0, antiHallucination: 80.2 }, bestFor: '跨文件检索分析、长文档总结与工程规划' },
  'openai/gpt-6.2-cyber': { tier: 'cyber', scores: { coding: 83.2, agent: 84.5, reasoning: 85.6, webdev: 74.1, antiHallucination: 83.4 }, bestFor: '网络安全审计、漏洞分析与高权限红队排查专精' },
  'z-ai/glm-5.4': { tier: 'flagship', scores: { coding: 81.6, agent: 82.1, reasoning: 80.4, webdev: 78.5, antiHallucination: 78.2 }, bestFor: '国产主力开源旗舰：中文工程文档、工具调用与高性价比代理编码' },
  'openai/gpt-6.2-sol-pro': { tier: 'pro', scores: { coding: 81.2, agent: 81.6, reasoning: 81.4, webdev: 77.2, antiHallucination: 79.8 }, bestFor: '平衡速度与推理强度的日常工程主力' },
  'openai/gpt-6.2-sol': { tier: 'medium', scores: { coding: 80.9, agent: 81.2, reasoning: 81.0, webdev: 76.8, antiHallucination: 79.4 }, bestFor: '高吞吐中档主力：成本只有 Astra 四分之一，适合日常 CI 与脚本' },
  'qwen/qwen4-max': { tier: 'max', scores: { coding: 80.4, agent: 79.8, reasoning: 81.7, webdev: 77.9, antiHallucination: 78.0 }, bestFor: '中文全栈开发、数学逻辑推理与企业知识库检索' },
  'google/gemini-helium': { tier: 'high', scores: { coding: 79.5, agent: 80.3, reasoning: 79.8, webdev: 82.4, antiHallucination: 77.1 }, bestFor: '高速低价新秀：1M 上下文 + 极快前端原型与浏览器自动化' },
  'google/gemini-4-hydrogen': { tier: 'standard', scores: { coding: 79.2, agent: 79.8, reasoning: 79.5, webdev: 81.6, antiHallucination: 76.8 }, bestFor: '均衡低价百万上下文日常开发与多模态解析' },
  'moonshotai/kimi-k3.1-pro': { tier: 'pro', scores: { coding: 79.9, agent: 81.4, reasoning: 78.6, webdev: 76.2, antiHallucination: 77.5 }, bestFor: '超低输入单价（$0.30/1M）+ 强 Agent 工具链与长上下文阅读' },
  'anthropic/claude-sonnet-5.5': { tier: 'high', scores: { coding: 80.2, agent: 80.8, reasoning: 77.5, webdev: 79.4, antiHallucination: 78.1 }, bestFor: '上一代经典主力编码模型，行为稳定可预测' },
  'google/gemini-4-argon': { tier: 'high', scores: { coding: 78.8, agent: 78.5, reasoning: 80.2, webdev: 79.6, antiHallucination: 77.2 }, bestFor: '长上下文分析与复杂文档综合归纳' },
  'stepfun/step-5': { tier: 'flagship', scores: { coding: 78.5, agent: 79.2, reasoning: 78.4, webdev: 77.0, antiHallucination: 76.9 }, bestFor: '国产新一代长上下文多模态与中文办公交付' },
  'minimax/minimax-m4': { tier: 'standard', scores: { coding: 78.8, agent: 79.5, reasoning: 77.2, webdev: 78.4, antiHallucination: 75.8 }, bestFor: '国产高性价比编码与前端交互生成，月度订阅性价比突出' },
  'meta/muse-wonder': { tier: 'flagship', scores: { coding: 78.2, agent: 77.9, reasoning: 78.8, webdev: 76.4, antiHallucination: 76.6 }, bestFor: 'Meta 旗舰级通用推理与开放生态代表' },
  'z-ai/glm-5.3-prime': { tier: 'prime', scores: { coding: 78.4, agent: 78.9, reasoning: 77.6, webdev: 75.8, antiHallucination: 76.2 }, bestFor: '稳定中文工程开发与 API 批量调用' },
  'deepseek/deepseek-v4.1-flash-1214': { tier: 'flash', scores: { coding: 78.4, agent: 77.1, reasoning: 79.6, webdev: 73.5, antiHallucination: 76.0 }, bestFor: '极致性价比帕累托前沿：$0.15/$0.60 跑出接近旗舰的编码与推理' },
  'openai/gpt-6.1-sol-pro': { tier: 'pro', scores: { coding: 77.8, agent: 78.1, reasoning: 77.9, webdev: 74.2, antiHallucination: 77.0 }, bestFor: '成熟稳定的一代中档编码与脚本主力' },
  'openai/gpt-6.1-sol': { tier: 'standard', scores: { coding: 77.5, agent: 77.8, reasoning: 77.4, webdev: 74.0, antiHallucination: 76.8 }, bestFor: '低延迟中档模型，适合日常代码补全与测试' },
  'moonshotai/kimi-k3.2-flash': { tier: 'flash', scores: { coding: 77.3, agent: 78.9, reasoning: 76.4, webdev: 74.8, antiHallucination: 74.9 }, bestFor: '1M 上下文高速 Agent 轻任务与批量处理' },
  'amazon/ergo-1.0': { tier: 'standard', scores: { coding: 76.4, agent: 77.2, reasoning: 75.9, webdev: 73.8, antiHallucination: 76.4 }, bestFor: '企业级稳健工具调用与云端工作流自动化' },
  'openai/gpt-6.1-terra': { tier: 'standard', scores: { coding: 76.1, agent: 76.8, reasoning: 76.2, webdev: 73.4, antiHallucination: 76.5 }, bestFor: '经济档 OpenAI 模型：稳定结构化输出、摘要与轻度代码修补' },
  'meta/muse-glimmer-1.5': { tier: 'flash', scores: { coding: 75.6, agent: 75.4, reasoning: 75.8, webdev: 74.2, antiHallucination: 74.4 }, bestFor: '高速高性价比 1M 上下文开源主力' },
  'tencent/hy4': { tier: 'standard', scores: { coding: 75.4, agent: 75.2, reasoning: 75.8, webdev: 73.6, antiHallucination: 74.5 }, bestFor: '混元主力中文通用与工程脚本辅助' },
  'baidu/ernie-5.5-flash-preview': { tier: 'flash', scores: { coding: 74.5, agent: 74.8, reasoning: 75.2, webdev: 72.4, antiHallucination: 74.0 }, bestFor: '中文长文检索、文档总结与低成本在线问答' },
  'inclusionai/ling-3.2-air': { tier: 'air', scores: { coding: 74.6, agent: 74.2, reasoning: 74.9, webdev: 72.1, antiHallucination: 73.8 }, bestFor: '高性价比开源轻旗舰，适合私有化与低成本 API' },
  'xiaomi/mimo-v2.6-flash-mopd': { tier: 'flash', scores: { coding: 74.4, agent: 74.0, reasoning: 75.1, webdev: 71.8, antiHallucination: 73.2 }, bestFor: '小米开源推理加速模型，数学与脚本性价比高' },
  'tencent/hy4.1-flash': { tier: 'flash', scores: { coding: 74.0, agent: 73.8, reasoning: 74.1, webdev: 71.6, antiHallucination: 73.0 }, bestFor: '极速极低价（$0.04/$0.14）1M 上下文轻任务主力' },
  'meta/muse-spark-open': { tier: 'open', scores: { coding: 73.8, agent: 73.4, reasoning: 74.2, webdev: 71.9, antiHallucination: 72.8 }, bestFor: '开放权重通用编码与微调基座' },
  'anthropic/claude-haiku-5.5': { tier: 'fast', scores: { coding: 73.2, agent: 74.6, reasoning: 70.1, webdev: 72.8, antiHallucination: 73.4 }, bestFor: '极速低价子代理：$0.10/$0.50 适合搜索分类、代码检索与路由' },
  'nvidia/nemotron-3.5-super-vl': { tier: 'vl', scores: { coding: 72.6, agent: 72.9, reasoning: 73.5, webdev: 71.8, antiHallucination: 71.6 }, bestFor: '开源多模态与高速推理，支持本地 GPU 高吞吐部署' },
  'mistralai/mistral-large-4-0': { tier: 'large', scores: { coding: 72.9, agent: 72.4, reasoning: 72.1, webdev: 70.5, antiHallucination: 72.0 }, bestFor: '欧洲旗舰开源权重，多语言代码与函数调用均衡' },
  'meta/muse-ember-1.1': { tier: 'lite', scores: { coding: 72.0, agent: 71.8, reasoning: 72.2, webdev: 70.4, antiHallucination: 71.5 }, bestFor: '超低单价帕累托轻模型，1M 上下文高频自动化优选' },
  'mistralai/mistral-5-flash': { tier: 'flash', scores: { coding: 71.5, agent: 70.9, reasoning: 69.8, webdev: 70.2, antiHallucination: 71.6 }, bestFor: '超低单价（$0.08/$0.24）高频 API 批处理与边缘轻量任务' },
  'qwen/qwen4-35b-a3b': { tier: 'moe', scores: { coding: 71.2, agent: 69.4, reasoning: 72.0, webdev: 67.5, antiHallucination: 69.2 }, bestFor: 'MoE 稀疏激活开源轻模型：本地部署友好、API 单价极低' },
};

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
  { id: 'gemini', name: 'Gemini / Vertex AI', url: 'https://status.cloud.google.com/incidents.json', pageUrl: 'https://status.cloud.google.com', google: true },
  { id: 'cursor', name: 'Cursor', url: 'https://status.cursor.com/api/v2/summary.json', pageUrl: 'https://status.cursor.com' },
  { id: 'github', name: 'GitHub / Copilot', url: 'https://www.githubstatus.com/api/v2/summary.json', pageUrl: 'https://www.githubstatus.com' },
];

async function fetchJsonSafe(url, timeoutMs = 15000, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'GouziKit-Sync/2.0', ...headers } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextSafe(url, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'GouziKit-Sync/2.0' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function slugifyId(openrouterId) {
  return openrouterId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function cleanDisplayName(rawName, vendorName) {
  if (!rawName) return 'Unknown Model';
  const idx = rawName.indexOf(':');
  const trimmed = idx > 0 && idx < 28 ? rawName.slice(idx + 1).trim() : rawName.trim();
  return trimmed || rawName;
}

function inferVendor(prefix) {
  const key = prefix.toLowerCase();
  if (VENDOR_META[key]) return VENDOR_META[key];
  const title = key
    .split(/[-_]+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
  return { name: title || prefix, region: 'global', color: '#64748b', open: true };
}

export async function collectSnapshot() {
  const syncedAt = new Date().toISOString();
  console.log('[sync] Fetching ALL OpenRouter live models...');
  const orJson = await fetchJsonSafe('https://openrouter.ai/api/v1/models', 20000);
  const rawList = Array.isArray(orJson.data) ? orJson.data : [];

  if (!rawList.length) throw new Error('Empty OpenRouter catalog');

  // Keep ALL real distinct text models; drop only duplicate variants (:batch/:tee/:free/:extended) and ~ aliases
  const cleanRaw = rawList.filter((m) => {
    if (!m?.id || m.id.startsWith('~') || m.id.startsWith('openrouter/')) return false;
    if (/:(free|batch|tee|extended|beta|nitro|floor)$/.test(m.id)) return false;
    const pin = Number(m.pricing?.prompt ?? 0);
    const pout = Number(m.pricing?.completion ?? 0);
    if (pin < 0 || pout < 0) return false;
    const outMod = m.architecture?.output_modalities || [];
    if (outMod.length && !outMod.includes('text')) return false;
    return true;
  });

  // Reference snapshots only. External observations cannot affect either ranking.
  console.log('[sync] Fetching SWE-bench Verified & Aider Polyglot...');
  const openBenchmarks = { sweBenchVerifiedTop: [], aiderPolyglotTop: [] };
  try {
    const swe = await fetchJsonSafe('https://raw.githubusercontent.com/SWE-bench/swe-bench.github.io/master/data/leaderboards.json', 15000);
    const verified = (swe.leaderboards || []).find((b) => b.name === 'Verified');
    if (verified?.results) {
      openBenchmarks.sweBenchVerifiedTop = verified.results.slice(0, 6).map((r) => ({ name: r.name, resolved: Number(r.resolved), date: r.date || null, model: r.model_display ?? null, agent: r.agent ?? null, effort: r.reasoning_effort ?? null, submission: r.logs ?? null, checked: r.checked ?? null }));
    }
  } catch (err) {
    console.warn('[sync] SWE-bench failed:', err.message);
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
      const field = line.match(/^\s+(date|versions|test_cases|commit_hash|edit_format|reasoning_effort|pass_num_2):\s*(.+)$/);
      if (field) cur[field[1]] = field[2].trim();
      if (mPass) cur.pass_rate_2 = Number(mPass[1]);
    }
    if (cur?.model && typeof cur.pass_rate_2 === 'number') entries.push(cur);
    const sortedAider = entries.sort((a, b) => b.pass_rate_2 - a.pass_rate_2);
    openBenchmarks.aiderPolyglotTop = sortedAider.slice(0, 6).map((e) => ({ model: e.model, passRate: e.pass_rate_2, date: e.date, version: e.versions, commit: e.commit_hash, format: e.edit_format, effort: e.reasoning_effort ?? null, tasks: Number(e.test_cases) || null, passed: Number(e.pass_num_2) || null }));
  } catch (err) {
    console.warn('[sync] Aider Polyglot failed:', err.message);
  }

  const nowMs = Date.now();
  const fourteenDaysMs = 14 * 86400 * 1000;

  const models = cleanRaw.map((item) => {
    const [prefix] = item.id.split('/');
    const vm = inferVendor(prefix);
    const prof = BENCHMARK_PROFILES[item.id] || null;
    const parsePrice = raw => raw == null || String(raw).trim() === '' || !Number.isFinite(Number(raw))
      ? null : Number((Number(raw) * 1e6).toFixed(8));
    const priceInUsd = parsePrice(item.pricing?.prompt);
    const priceOutUsd = parsePrice(item.pricing?.completion);
    const priceCacheUsd = parsePrice(item.pricing?.input_cache_read);
    const retireDate = /^\d{4}-\d{2}-\d{2}/.test(item.expiration_date || '') ? item.expiration_date.slice(0, 10) : null;
    const contextLength = item.context_length || 128000;
    const createdMs = item.created ? item.created * 1000 : 0;
    const releaseDate = createdMs ? new Date(createdMs).toISOString().slice(0, 10) : '2026-01-01';
    const isNew = createdMs > 0 && nowMs - createdMs <= fourteenDaysMs;
    const hasReasoning = Array.isArray(item.supported_parameters) && item.supported_parameters.includes('reasoning');

    const id = slugifyId(item.id.split('/').slice(1).join('-'));
    const fullName = cleanDisplayName(item.name, vm.name);

    let scores = { overall: null, coding: null, agent: null, reasoning: null, webdev: null, antiHallucination: null, value: null };
    if (prof) {
      scores = { ...prof.scores };
    }

    return {
      id,
      openrouterId: item.id,
      name: fullName,
      vendor: vm.name,
      vendorColor: vm.color,
      region: vm.region,
      openWeight: typeof item.is_open_weight === 'boolean' ? item.is_open_weight : vm.open,
      reasoning: hasReasoning,
      isNew,
      evaluated: Boolean(prof),
      archive: prof ? { ...prof.scores } : null,
      tier: prof?.tier || (hasReasoning ? 'reasoning' : 'standard'),
      scores,
      bestFor: prof?.bestFor || `${vm.name} 在售模型（${contextLength >= 1000000 ? '1M+' : Math.round(contextLength / 1024) + 'K'} 上下文${hasReasoning ? ' · 支持深度推理' : ''}），已自动同步实时官方定价。`,
      priceInUsd,
      priceOutUsd,
      ...(priceCacheUsd === null ? {} : { priceCacheUsd }),
      ...(retireDate ? { retireDate } : {}),
      contextLength,
      releaseDate,
      openrouterUrl: `https://openrouter.ai/${item.id}`,
    };
  });

  // Deduplicate any accidental id collision by appending vendor slug
  const seen = new Set();
  for (const m of models) {
    if (seen.has(m.id)) {
      m.id = slugifyId(m.openrouterId);
    }
    seen.add(m.id);
  }

  // Official Status snapshots (with real measured probe latencyMs)
  console.log('[sync] Fetching official service statuses...');
  const statuses = [];
  for (const src of STATUS_SOURCES) {
    const t0 = performance.now();
    try {
      const raw = await fetchJsonSafe(src.url, 10000);
      const data = src.google ? googleSummary(raw) : raw;
      if(!['none','minor','major','critical','maintenance'].includes(data?.status?.indicator)
          || typeof data.status.description!=='string' || !data.status.description.trim()) throw Error('invalid status');
      const latencyMs = Math.round(performance.now() - t0);
      statuses.push({
        id: src.id,
        name: src.name,
        indicator: data.status.indicator,
        description: data.status.description,
        activeIncidents: Array.isArray(data?.incidents) ? data.incidents.length : null,
        latencyMs,
        pageUrl: src.pageUrl,
        updatedAt: data?.page?.updated_at || syncedAt,
      });
    } catch (_) {
      statuses.push({
        id: src.id,
        name: src.name,
        indicator: 'unknown',
        description: '暂时无法连接官方状态源',
        activeIncidents: null,
        latencyMs: null,
        pageUrl: src.pageUrl,
        updatedAt: syncedAt,
      });
    }
  }

  // GitHub ecosystem live stars
  console.log('[sync] Fetching GitHub live stars...');
  const ghHeaders = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
  // 命令行工具最新版本，供降智监测页对照发版时间
  const cliReleases = {};
  for (const [id, name, repo] of [['gpt', 'Codex CLI', 'openai/codex'], ['claude', 'Claude Code', 'anthropics/claude-code'], ['gemini', 'Gemini CLI', 'google-gemini/gemini-cli']]) {
    try {
      const r = await fetchJsonSafe(`https://api.github.com/repos/${repo}/releases/latest`, 10000, ghHeaders);
      const version = String(r.tag_name || '').match(/\d+\.\d+\.\d+[\w.-]*/)?.[0];
      if (version && !Number.isNaN(Date.parse(r.published_at))) cliReleases[id] = { name, version: 'v' + version, publishedAt: r.published_at, url: `https://github.com/${repo}/releases` };
    } catch (_) {}
  }
  const ecosystem = [];
  let knownRepos = [];
  try { knownRepos = JSON.parse(await fs.readFile(OUT_FILE, 'utf8')).ecosystem || []; } catch (_) {}
  for (const item of GITHUB_ECOSYSTEM) {
    try {
      const gh = await fetchJsonSafe(`https://api.github.com/repos/${item.repo}`, 10000, ghHeaders);
      ecosystem.push({ ...item, stars: gh.stargazers_count || 0, forks: gh.forks_count || 0, pushedAt: (gh.pushed_at || '').slice(0, 10), url: gh.html_url || `https://github.com/${item.repo}` });
    } catch (_) {
      // 读不到就沿用上次的真实数字，没有旧数据时留空
      const old = knownRepos.find((r) => r.repo === item.repo);
      ecosystem.push({ ...item, stars: old?.stars ?? null, forks: old?.forks ?? null, pushedAt: old?.pushedAt ?? '', url: `https://github.com/${item.repo}` });
    }
  }

  const vendorCounts = {};
  for (const m of models) vendorCounts[m.vendor] = (vendorCounts[m.vendor] || 0) + 1;


  const output = {
    meta: {
      syncedAt,
      fxUsdToCny: FX_USD_TO_CNY,
      openrouterTotal: rawList.length,
      modelCount: models.length,
      vendorCount: Object.keys(vendorCounts).length,
      newCount: models.filter((m) => m.isNew).length,
    },
    models,
    statuses,
    cliReleases,
    openBenchmarks,
    ecosystem,
    comparePresets: [
      { label: '旗舰王座对决', tag: '海外旗舰', a: 'claude-opus-5-6', b: 'gpt-6-3-astra', question: '重度多文件重构与红队审计选谁？' },
      { label: '同厂主力换档', tag: '性价比差', a: 'claude-opus-5-6', b: 'claude-sonnet-5-6', question: '日常 Coding 值得多花 2 倍单价上 Opus 吗？' },
      { label: '国产旗舰双雄', tag: '开源权重', a: 'glm-5-4', b: 'kimi-k3-2-flash', question: '中文工程与超长上下文 Agent 怎么选？' },
      { label: '极致性价比前沿', tag: '帕累托最优', a: 'deepseek-v4-1-flash-1214', b: 'hy4-1-flash', question: '极低单价批处理与 1M 上下文轻任务哪家更稳？' },
    ],
    roadmap: [
      { step: 1, stage: '起步打通', title: '选对模型与客户端，跑通第一个真仓库任务', tag: '入门必看', summary: '理清日常编码、深度重构与红队复查的模型分层，装好 Claude Code / Codex / OpenCode，避开空洞提示词。', checklist: ['装好 Node 22 + Git + 终端编码客户端', '学会用真实单测与 Diff 验收，不盲信长段回复', '用双模型对比表按任务分级选模型'], linkUrl: '/leaderboard/', linkText: '先看完整榜单选型' },
      { step: 2, stage: '稳住账号', title: '多账号独立静态出口与零泄露隔离防封', tag: '防封必修', summary: '掌握静态住宅 IP 鉴真（RDAP / PTR）、DNS / IPv6 / WebRTC 防泄露、Windows 隔离浏览器登录与工作区沙箱。', checklist: ['1 账号严格绑定 1 个静态住宅出口，断网 Fail-Closed', '通过 Claude Defender 跑通全机体检与门禁', '隔离不同账号的浏览器 Profile 与工作目录'], linkUrl: 'https://github.com/gouzikit/claude-defender', linkText: '打开 Claude Defender' },
      { step: 3, stage: '单兵提效', title: '多 Agent 协同：写代码、红队审与验收分离', tag: '实战工作流', summary: '主力模型负责实现，独立模型专做安全与边界复查，在回环 Loop 里用副本并行派单与逐行批注返工。', checklist: ['主写模型与审计模型解耦，降低盲点与幻觉', '用回环 Loop 免 Git 自动存底并按文件撤回', '移动端加密接力远程盯盘与收尾'], linkUrl: 'https://github.com/gouzikit/loop', linkText: '打开回环 Loop' },
      { step: 4, stage: '控本实测', title: '看懂提示词缓存、真实账单与 API 直连选型', tag: '成本控制', summary: '订阅与按量 API 混合使用：高频主力走订阅，弹性任务与自动化脚本走透传缓存的原生直连网关。', checklist: ['核验提示词缓存命中率，省下 60%–85% 重复上下文开销', '用本站月费计算对比订阅和按量单价', '持续跟踪降智与官方状态异常，随时切备选模型'], linkUrl: '/token-efficiency/#costTitle', linkText: '打开 API 月费计算' },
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
        { name: 'OpenRouter Models API', tag: '实时定价', desc: '本站每 2 小时自动同步的全球在售模型库，覆盖 320+ 去重在售模型实时单价与上下文', url: 'https://openrouter.ai/models' },
        { name: 'SWE-bench Verified', tag: '工程修复', desc: '真实 GitHub 仓库 Issue 端到端修复基准，衡量 Agent 实战交付上限', url: 'https://www.swebench.com/' },
        { name: 'Aider Polyglot', tag: '多语言编码', desc: '覆盖 C++ / Go / Java / JS / Python / Rust 的 225 道高难编辑实测', url: 'https://aider.chat/docs/leaderboards/' },
        { name: 'Artificial Analysis', tag: '速度与成本', desc: '权威大模型吞吐速度、首字延迟（TTFT）与综合智能指数追踪平台', url: 'https://artificialanalysis.ai/zh/evaluations' },
        { name: 'OpenCompass 司南', tag: '中文综合', desc: '上海人工智能实验室开源大模型多维评测体系与开放榜单', url: 'https://opencompass.org.cn/' },
        { name: 'Gouzi API', tag: '作者自营', desc: 'Anthropic / OpenAI / Gemini 原生协议透传缓存，¥6 = $1.00 无月费', url: 'https://gouziapi.com' },
      ],
    },
  };

  return publishSnapshot(output);
}

async function main() {
  await Promise.all([watchQuota().catch((e) => console.warn('[quota]', e.message)), syncOutside()]);
  await updateReferences(Object.fromEntries(Object.entries(BENCHMARK_PROFILES).map(([id, p]) => [id, p.scores])));
  const output = await collectSnapshot();
  const { models, statuses, meta: { syncedAt, vendorCount } } = output;
  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  let before = [];
  try { before = JSON.parse(await fs.readFile(OUT_FILE, 'utf8')).models || []; } catch (_) {}
  await fs.writeFile(OUT_FILE, JSON.stringify(output, null, 2) + '\n', 'utf8');
  const log = recordChanges(before, models, syncedAt, path.resolve(path.dirname(OUT_FILE), '..'));
  console.log(`[sync] Change log: ${log.events.length} events since ${log.since}`);
  console.log(`[sync] Wrote ${OUT_FILE}: ${models.length} total models (${output.meta.legacyCount} legacy, ${vendorCount} vendors, ${output.meta.newCount} new)`);

  // Append rolling 14-day real probe telemetry history (168 points @ 2h interval)
  const ROOT_DIR = path.resolve(path.dirname(OUT_FILE), '..');
  const HIST_FILE = path.join(path.dirname(OUT_FILE), 'status-history.json');
  let history = { updatedAt: syncedAt, points: [] };
  try {
    const prev = JSON.parse(await fs.readFile(HIST_FILE, 'utf8'));
    if (Array.isArray(prev.points)) history.points = prev.points;
  } catch (_) {}
  const snapEntry = {
    t: syncedAt,
    providers: Object.fromEntries(statuses.map((s) => [s.id, { ok: s.indicator === 'none', ms: s.latencyMs, ind: s.indicator }])),
  };
  history.points.push(snapEntry);
  if (history.points.length > 168) history.points = history.points.slice(-168);
  history.updatedAt = syncedAt;
  await fs.writeFile(HIST_FILE, JSON.stringify(history, null, 2) + '\n', 'utf8');
  console.log(`[sync] Updated ${HIST_FILE}: ${history.points.length} real probe points`);

  // Auto-refresh sitemap.xml for SEO
  const today = syncedAt.slice(0, 10);
  const routes = [
    ['/', '1.0', 'hourly'],
    ['/leaderboard/', '0.95', 'hourly'],
    ['/leaderboard/overall/', '0.9', 'hourly'],
    ['/office/', '0.95', 'daily'],
    ['/compare/', '0.90', 'daily'],
    ['/subscriptions/', '0.90', 'daily'],
    ['/changes/', '0.90', 'hourly'],
    ['/token-efficiency/', '0.90', 'daily'],
    ['/status/', '0.90', 'hourly'],
    ['/detector/', '0.90', 'weekly'],
    ['/questions/', '0.90', 'weekly'],
    ['/arena/', '0.90', 'weekly'],
    ['/network-detector/', '0.85', 'weekly'],
    ['/nav/', '0.85', 'weekly'],
    ['/methodology/', '0.80', 'monthly'],
    ['/api-skill/', '0.80', 'monthly'],
    ['/about/', '0.70', 'monthly'],
    ['/model/', '0.75', 'daily'],
  ];
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes
    .map(([p, prio, freq]) => `  <url>\n    <loc>https://gouzikit.com${p}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${freq}</changefreq>\n    <priority>${prio}</priority>\n  </url>`)
    .join('\n')}\n</urlset>\n`;
  await fs.writeFile(path.join(ROOT_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

  // Auto-refresh llms.txt for GEO (AI Search Engine Optimization: ChatGPT / Perplexity / Claude / Google AI Overviews)
  await writeGuide(output);
  console.log('[sync] Updated sitemap.xml & llms.txt');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((err) => {
  console.error('[sync] Fatal:', err);
  process.exit(1);
});
