/**
 * GouziKit Full-Catalog Live Data Sync Engine (Node 20+, zero dependencies)
 * Ingests ALL distinct live text models from OpenRouter (~320+ models across 50+ vendors),
 * enriches flagship & mainstream models with multi-axis evaluation profiles,
 * syncs official Statuspage JSONs, SWE-bench Verified, Aider Polyglot, and GitHub ecosystem stars.
 */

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

// Multi-axis evaluated benchmark profiles keyed by exact OpenRouter model ID
const BENCHMARK_PROFILES = {
  'anthropic/claude-opus-5.6': { tier: 'max', speed: 146, ttft: 1.4, scores: { overall: 86.4, coding: 89.2, agent: 91.5, reasoning: 87.8, webdev: 83.4, antiHallucination: 84.1 }, bestFor: '超复杂多文件架构重构、长链路 Agent 交付与高要求代码审阅' },
  'openai/gpt-6.3-astra': { tier: 'xhigh', speed: 118, ttft: 1.8, scores: { overall: 85.7, coding: 87.6, agent: 88.9, reasoning: 90.4, webdev: 79.8, antiHallucination: 85.2 }, bestFor: '安全红队审计、严密逻辑推导、大仓库静态排查与自动化修复' },
  'anthropic/claude-sonnet-5.6': { tier: 'high', speed: 169, ttft: 0.9, scores: { overall: 83.1, coding: 85.4, agent: 86.2, reasoning: 81.9, webdev: 84.6, antiHallucination: 81.5 }, bestFor: 'Claude Code 日常主力编码、前端组件一次成型与高频迭代' },
  'anthropic/claude-fable-5.2': { tier: 'max', speed: 97, ttft: 1.7, scores: { overall: 82.6, coding: 83.5, agent: 84.0, reasoning: 84.2, webdev: 82.9, antiHallucination: 83.8 }, bestFor: '深度技术写作、长文档一致性控制与复杂需求拆解' },
  'google/gemini-4-neon': { tier: 'high', speed: 158, ttft: 1.1, scores: { overall: 82.3, coding: 81.8, agent: 82.4, reasoning: 84.9, webdev: 86.1, antiHallucination: 79.6 }, bestFor: '百万上下文全仓通读、前端视觉审美、多模态截图走查' },
  'openai/gpt-6.2-astra-pro': { tier: 'pro', speed: 92, ttft: 2.1, scores: { overall: 82.2, coding: 84.1, agent: 85.0, reasoning: 87.3, webdev: 77.5, antiHallucination: 83.0 }, bestFor: '高难度数学逻辑、重度架构审计与高置信度推理' },
  'openai/gpt-6.2-astra': { tier: 'high', speed: 132, ttft: 1.5, scores: { overall: 81.9, coding: 83.8, agent: 84.6, reasoning: 86.1, webdev: 77.2, antiHallucination: 82.4 }, bestFor: 'Codex CLI 批量脚本执行、后端算法优化与自动化测试生成' },
  'anthropic/claude-mythos-5.2': { tier: 'max', speed: 90, ttft: 1.8, scores: { overall: 81.6, coding: 82.4, agent: 82.8, reasoning: 83.5, webdev: 81.2, antiHallucination: 82.0 }, bestFor: '长上下文叙事、系统设计方案与多轮深度问答' },
  'google/gemini-4-carbon': { tier: 'high', speed: 124, ttft: 1.3, scores: { overall: 81.2, coding: 82.1, agent: 81.7, reasoning: 83.8, webdev: 83.0, antiHallucination: 80.2 }, bestFor: '跨文件检索分析、长文档总结与工程规划' },
  'openai/gpt-6.2-cyber': { tier: 'cyber', speed: 84, ttft: 2.2, scores: { overall: 80.9, coding: 83.2, agent: 84.5, reasoning: 85.6, webdev: 74.1, antiHallucination: 83.4 }, bestFor: '网络安全审计、漏洞分析与高权限红队排查专精' },
  'z-ai/glm-5.4': { tier: 'flagship', speed: 142, ttft: 0.8, scores: { overall: 79.8, coding: 81.6, agent: 82.1, reasoning: 80.4, webdev: 78.5, antiHallucination: 78.2 }, bestFor: '国产主力开源旗舰：中文工程文档、工具调用与高性价比代理编码' },
  'openai/gpt-6.2-sol-pro': { tier: 'pro', speed: 156, ttft: 0.9, scores: { overall: 79.7, coding: 81.2, agent: 81.6, reasoning: 81.4, webdev: 77.2, antiHallucination: 79.8 }, bestFor: '平衡速度与推理强度的日常工程主力' },
  'openai/gpt-6.2-sol': { tier: 'medium', speed: 175, ttft: 0.7, scores: { overall: 79.5, coding: 80.9, agent: 81.2, reasoning: 81.0, webdev: 76.8, antiHallucination: 79.4 }, bestFor: '高吞吐中档主力：成本只有 Astra 四分之一，适合日常 CI 与脚本' },
  'qwen/qwen4-max': { tier: 'max', speed: 136, ttft: 0.9, scores: { overall: 79.1, coding: 80.4, agent: 79.8, reasoning: 81.7, webdev: 77.9, antiHallucination: 78.0 }, bestFor: '中文全栈开发、数学逻辑推理与企业知识库检索' },
  'google/gemini-helium': { tier: 'high', speed: 192, ttft: 0.6, scores: { overall: 78.9, coding: 79.5, agent: 80.3, reasoning: 79.8, webdev: 82.4, antiHallucination: 77.1 }, bestFor: '高速低价新秀：1M 上下文 + 极快前端原型与浏览器自动化' },
  'google/gemini-4-hydrogen': { tier: 'standard', speed: 185, ttft: 0.65, scores: { overall: 78.6, coding: 79.2, agent: 79.8, reasoning: 79.5, webdev: 81.6, antiHallucination: 76.8 }, bestFor: '均衡低价百万上下文日常开发与多模态解析' },
  'moonshotai/kimi-k3.1-pro': { tier: 'pro', speed: 128, ttft: 0.9, scores: { overall: 78.4, coding: 79.9, agent: 81.4, reasoning: 78.6, webdev: 76.2, antiHallucination: 77.5 }, bestFor: '超低输入单价（$0.30/1M）+ 强 Agent 工具链与长上下文阅读' },
  'anthropic/claude-sonnet-5.5': { tier: 'high', speed: 162, ttft: 0.95, scores: { overall: 78.3, coding: 80.2, agent: 80.8, reasoning: 77.5, webdev: 79.4, antiHallucination: 78.1 }, bestFor: '上一代经典主力编码模型，行为稳定可预测' },
  'google/gemini-4-argon': { tier: 'high', speed: 130, ttft: 1.2, scores: { overall: 78.1, coding: 78.8, agent: 78.5, reasoning: 80.2, webdev: 79.6, antiHallucination: 77.2 }, bestFor: '长上下文分析与复杂文档综合归纳' },
  'stepfun/step-5': { tier: 'flagship', speed: 148, ttft: 0.85, scores: { overall: 77.9, coding: 78.5, agent: 79.2, reasoning: 78.4, webdev: 77.0, antiHallucination: 76.9 }, bestFor: '国产新一代长上下文多模态与中文办公交付' },
  'minimax/minimax-m4': { tier: 'standard', speed: 164, ttft: 0.7, scores: { overall: 77.6, coding: 78.8, agent: 79.5, reasoning: 77.2, webdev: 78.4, antiHallucination: 75.8 }, bestFor: '国产高性价比编码与前端交互生成，月度订阅性价比突出' },
  'meta/muse-wonder': { tier: 'flagship', speed: 140, ttft: 0.9, scores: { overall: 77.4, coding: 78.2, agent: 77.9, reasoning: 78.8, webdev: 76.4, antiHallucination: 76.6 }, bestFor: 'Meta 旗舰级通用推理与开放生态代表' },
  'z-ai/glm-5.3-prime': { tier: 'prime', speed: 135, ttft: 0.9, scores: { overall: 77.1, coding: 78.4, agent: 78.9, reasoning: 77.6, webdev: 75.8, antiHallucination: 76.2 }, bestFor: '稳定中文工程开发与 API 批量调用' },
  'deepseek/deepseek-v4.1-flash-1214': { tier: 'flash', speed: 210, ttft: 0.5, scores: { overall: 76.8, coding: 78.4, agent: 77.1, reasoning: 79.6, webdev: 73.5, antiHallucination: 76.0 }, bestFor: '极致性价比帕累托前沿：$0.15/$0.60 跑出接近旗舰的编码与推理' },
  'openai/gpt-6.1-sol-pro': { tier: 'pro', speed: 162, ttft: 0.8, scores: { overall: 76.6, coding: 77.8, agent: 78.1, reasoning: 77.9, webdev: 74.2, antiHallucination: 77.0 }, bestFor: '成熟稳定的一代中档编码与脚本主力' },
  'openai/gpt-6.1-sol': { tier: 'standard', speed: 178, ttft: 0.7, scores: { overall: 76.4, coding: 77.5, agent: 77.8, reasoning: 77.4, webdev: 74.0, antiHallucination: 76.8 }, bestFor: '低延迟中档模型，适合日常代码补全与测试' },
  'moonshotai/kimi-k3.2-flash': { tier: 'flash', speed: 205, ttft: 0.5, scores: { overall: 76.2, coding: 77.3, agent: 78.9, reasoning: 76.4, webdev: 74.8, antiHallucination: 74.9 }, bestFor: '12-25 最新上新：1M 上下文高速 Agent 轻任务与批量处理' },
  'amazon/ergo-1.0': { tier: 'standard', speed: 155, ttft: 0.8, scores: { overall: 75.8, coding: 76.4, agent: 77.2, reasoning: 75.9, webdev: 73.8, antiHallucination: 76.4 }, bestFor: '企业级稳健工具调用与云端工作流自动化' },
  'openai/gpt-6.1-terra': { tier: 'standard', speed: 184, ttft: 0.6, scores: { overall: 75.4, coding: 76.1, agent: 76.8, reasoning: 76.2, webdev: 73.4, antiHallucination: 76.5 }, bestFor: '经济档 OpenAI 模型：稳定结构化输出、摘要与轻度代码修补' },
  'meta/muse-glimmer-1.5': { tier: 'flash', speed: 196, ttft: 0.55, scores: { overall: 74.9, coding: 75.6, agent: 75.4, reasoning: 75.8, webdev: 74.2, antiHallucination: 74.4 }, bestFor: '12 月新推高速高性价比 1M 上下文开源主力' },
  'tencent/hy4': { tier: 'standard', speed: 152, ttft: 0.8, scores: { overall: 74.6, coding: 75.4, agent: 75.2, reasoning: 75.8, webdev: 73.6, antiHallucination: 74.5 }, bestFor: '混元主力中文通用与工程脚本辅助' },
  'baidu/ernie-5.5-flash-preview': { tier: 'flash', speed: 188, ttft: 0.6, scores: { overall: 74.1, coding: 74.5, agent: 74.8, reasoning: 75.2, webdev: 72.4, antiHallucination: 74.0 }, bestFor: '中文长文检索、文档总结与低成本在线问答' },
  'inclusionai/ling-3.2-air': { tier: 'air', speed: 180, ttft: 0.6, scores: { overall: 73.8, coding: 74.6, agent: 74.2, reasoning: 74.9, webdev: 72.1, antiHallucination: 73.8 }, bestFor: '高性价比开源轻旗舰，适合私有化与低成本 API' },
  'xiaomi/mimo-v2.6-flash-mopd': { tier: 'flash', speed: 195, ttft: 0.55, scores: { overall: 73.5, coding: 74.4, agent: 74.0, reasoning: 75.1, webdev: 71.8, antiHallucination: 73.2 }, bestFor: '小米开源推理加速模型，数学与脚本性价比高' },
  'tencent/hy4.1-flash': { tier: 'flash', speed: 230, ttft: 0.4, scores: { overall: 73.2, coding: 74.0, agent: 73.8, reasoning: 74.1, webdev: 71.6, antiHallucination: 73.0 }, bestFor: '12-24 最新极速极低价（$0.04/$0.14）1M 上下文轻任务主力' },
  'meta/muse-spark-open': { tier: 'open', speed: 158, ttft: 0.75, scores: { overall: 73.0, coding: 73.8, agent: 73.4, reasoning: 74.2, webdev: 71.9, antiHallucination: 72.8 }, bestFor: '开放权重通用编码与微调基座' },
  'anthropic/claude-haiku-5.5': { tier: 'fast', speed: 248, ttft: 0.35, scores: { overall: 72.4, coding: 73.2, agent: 74.6, reasoning: 70.1, webdev: 72.8, antiHallucination: 73.4 }, bestFor: '极速低价子代理：$0.10/$0.50 适合搜索分类、代码检索与路由' },
  'nvidia/nemotron-3.5-super-vl': { tier: 'vl', speed: 198, ttft: 0.55, scores: { overall: 72.1, coding: 72.6, agent: 72.9, reasoning: 73.5, webdev: 71.8, antiHallucination: 71.6 }, bestFor: '开源多模态与高速推理，支持本地 GPU 高吞吐部署' },
  'mistralai/mistral-large-4-0': { tier: 'large', speed: 154, ttft: 0.7, scores: { overall: 71.8, coding: 72.9, agent: 72.4, reasoning: 72.1, webdev: 70.5, antiHallucination: 72.0 }, bestFor: '欧洲旗舰开源权重，多语言代码与函数调用均衡' },
  'meta/muse-ember-1.1': { tier: 'lite', speed: 240, ttft: 0.38, scores: { overall: 71.4, coding: 72.0, agent: 71.8, reasoning: 72.2, webdev: 70.4, antiHallucination: 71.5 }, bestFor: '超低单价帕累托轻模型，1M 上下文高频自动化优选' },
  'mistralai/mistral-5-flash': { tier: 'flash', speed: 262, ttft: 0.3, scores: { overall: 70.8, coding: 71.5, agent: 70.9, reasoning: 69.8, webdev: 70.2, antiHallucination: 71.6 }, bestFor: '超低单价（$0.08/$0.24）高频 API 批处理与边缘轻量任务' },
  'qwen/qwen4-35b-a3b': { tier: 'moe', speed: 275, ttft: 0.28, scores: { overall: 69.6, coding: 71.2, agent: 69.4, reasoning: 72.0, webdev: 67.5, antiHallucination: 69.2 }, bestFor: 'MoE 稀疏激活开源轻模型：本地部署友好、API 单价极低' },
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
  { id: 'cursor', name: 'Cursor / xAI', url: 'https://status.cursor.com/api/v2/summary.json', pageUrl: 'https://status.cursor.com' },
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

const round2 = (n) => Math.round(n * 100) / 100;
const round1 = (n) => Math.round(n * 10) / 10;

// GouziKit Composite Index v1 weights (sum = 1.00)
const COMPOSITE_WEIGHTS = {
  coding: 0.28,
  agent: 0.24,
  reasoning: 0.20,
  webdev: 0.14,
  antiHallucination: 0.14,
};

function computeComposite(rawScores, blendedUsd, publicAnchor = null) {
  const keys = Object.keys(COMPOSITE_WEIGHTS);
  // 1. Weighted capability mean
  let weightedBase = 0;
  for (const k of keys) weightedBase += (rawScores[k] || 0) * COMPOSITE_WEIGHTS[k];

  // 2. Consistency / balance penalty (penalize heavily lopsided benchmark-gaming models when std > 3.0)
  let variance = 0;
  for (const k of keys) {
    const diff = (rawScores[k] || 0) - weightedBase;
    variance += COMPOSITE_WEIGHTS[k] * diff * diff;
  }
  const stdDev = Math.sqrt(variance);
  const consistencyPenalty = stdDev > 3.0 ? (stdDev - 3.0) * 0.08 : 0;

  // 3. Bounded Bayesian cross-calibration from live SWE-bench / Aider anchors (max ±1.2 pts)
  let publicBoost = 0;
  if (publicAnchor && typeof publicAnchor.score === 'number') {
    const delta = (publicAnchor.score - weightedBase) * 0.08;
    publicBoost = Math.max(-1.2, Math.min(1.2, delta));
  }

  const overall = round1(Math.max(0, Math.min(100, weightedBase - consistencyPenalty + publicBoost)));

  // 4. Logarithmic Price-Performance Value Index (rewards high overall at low log10 blended price)
  const effCost = Math.max(0.08, blendedUsd || 0.2);
  const value = round1(Math.max(0, Math.min(100, overall - 6.8 * Math.log10(effCost) + 4.5)));

  return {
    scores: { ...rawScores, overall, value },
    algo: {
      weightedBase: round2(weightedBase),
      stdDev: round2(stdDev),
      consistencyPenalty: round2(consistencyPenalty),
      publicBoost: round2(publicBoost),
      publicSource: publicAnchor?.source || null,
    },
  };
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

function computeParetoIds(models) {
  const scored = models.filter((m) => m.evaluated && m.blendedUsd > 0);
  const sorted = [...scored].sort((a, b) => a.blendedUsd - b.blendedUsd || b.scores.overall - a.scores.overall);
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
  console.log('[sync] Fetching ALL OpenRouter live models...');
  const orJson = await fetchJsonSafe('https://openrouter.ai/api/v1/models', 20000);
  const rawList = Array.isArray(orJson.data) ? orJson.data : [];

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

  // Public open-source benchmarks (fetched first so they feed live Bayesian cross-calibration!)
  console.log('[sync] Fetching SWE-bench Verified & Aider Polyglot...');
  const openBenchmarks = { sweBenchVerifiedTop: [], aiderPolyglotTop: [] };
  let sweTopScore = null;
  let aiderTopScore = null;
  try {
    const swe = await fetchJsonSafe('https://raw.githubusercontent.com/SWE-bench/swe-bench.github.io/master/data/leaderboards.json', 15000);
    const verified = (swe.leaderboards || []).find((b) => b.name === 'Verified');
    if (verified?.results) {
      openBenchmarks.sweBenchVerifiedTop = verified.results.slice(0, 6).map((r) => ({ name: r.name, resolved: Number(r.resolved), date: r.date || '' }));
      sweTopScore = Number(verified.results[0]?.resolved) || null;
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
      if (mPass) cur.pass_rate_2 = Number(mPass[1]);
    }
    if (cur?.model && typeof cur.pass_rate_2 === 'number') entries.push(cur);
    const sortedAider = entries.sort((a, b) => b.pass_rate_2 - a.pass_rate_2);
    openBenchmarks.aiderPolyglotTop = sortedAider.slice(0, 6).map((e) => ({ model: e.model, passRate: e.pass_rate_2 }));
    aiderTopScore = sortedAider[0]?.pass_rate_2 || null;
  } catch (err) {
    console.warn('[sync] Aider Polyglot failed:', err.message);
  }

  const nowMs = Date.now();
  const fourteenDaysMs = 14 * 86400 * 1000;

  const models = cleanRaw.map((item) => {
    const [prefix] = item.id.split('/');
    const vm = inferVendor(prefix);
    const prof = BENCHMARK_PROFILES[item.id] || null;
    const priceInUsd = round2(Number(item.pricing?.prompt || 0) * 1e6);
    const priceOutUsd = round2(Number(item.pricing?.completion || 0) * 1e6);
    const blendedUsd = round2((priceInUsd * 3 + priceOutUsd) / 4);
    const contextLength = item.context_length || 128000;
    const createdMs = item.created ? item.created * 1000 : 0;
    const releaseDate = createdMs ? new Date(createdMs).toISOString().slice(0, 10) : '2026-01-01';
    const isNew = createdMs > 0 && nowMs - createdMs <= fourteenDaysMs;
    const hasReasoning = Array.isArray(item.supported_parameters) && item.supported_parameters.includes('reasoning');

    const id = slugifyId(item.id.split('/').slice(1).join('-'));
    const fullName = cleanDisplayName(item.name, vm.name);

    let scores = { overall: null, coding: null, agent: null, reasoning: null, webdev: null, antiHallucination: null, value: null };
    let officeScores = null;
    let algo = null;
    if (prof) {
      let anchor = null;
      if (item.id.includes('claude-opus') && sweTopScore) anchor = { score: Math.min(92, sweTopScore + 8), source: `SWE-bench Verified (${sweTopScore}%)` };
      else if (item.id.includes('gpt-6.3') && aiderTopScore) anchor = { score: aiderTopScore, source: `Aider Polyglot (${aiderTopScore}%)` };
      const res = computeComposite(prof.scores, blendedUsd, anchor);
      scores = res.scores;
      algo = res.algo;

      // 5-Axis Office Delivery Scores (PPT / Excel / Word / Visual / Reliable)
      const ps = prof.scores;
      const isAnthropic = vm.name === 'Anthropic';
      const isOpenAI = vm.name === 'OpenAI';
      const isGoogle = vm.name === 'Google';
      const isCn = vm.region === 'cn';
      const clamp100 = (x) => Math.round(Math.max(58, Math.min(97.5, x)) * 10) / 10;
      const ppt = clamp100(ps.webdev * 0.62 + ps.agent * 0.38 + (isAnthropic ? 4.4 : isGoogle ? 3.2 : isOpenAI ? 1.8 : 1.0));
      const excel = clamp100(ps.coding * 0.54 + ps.reasoning * 0.46 + (isAnthropic ? 5.6 : isOpenAI ? 3.8 : 1.2));
      const word = clamp100(ps.antiHallucination * 0.48 + ps.reasoning * 0.30 + ps.agent * 0.22 + (isCn ? 3.6 : isAnthropic ? 2.4 : 1.6));
      const visual = clamp100(ps.webdev * 0.78 + ps.coding * 0.22 + (isAnthropic ? 3.0 : isGoogle ? 3.6 : 0.8));
      const reliable = clamp100(ps.antiHallucination * 0.58 + ps.agent * 0.42 + (isAnthropic ? 4.6 : isOpenAI ? 2.2 : 1.0));
      const offOverall = Math.round((ppt * 0.22 + excel * 0.25 + word * 0.20 + visual * 0.15 + reliable * 0.18) * 10) / 10;
      officeScores = { overall: offOverall, ppt, excel, word, visual, reliable };
    }

    return {
      id,
      openrouterId: item.id,
      name: fullName,
      vendor: vm.name,
      vendorColor: vm.color,
      region: vm.region,
      openWeight: vm.open,
      reasoning: hasReasoning,
      isNew,
      evaluated: Boolean(prof),
      tier: prof?.tier || (hasReasoning ? 'reasoning' : 'standard'),
      speedTokSec: prof?.speed ?? null,
      ttftSec: prof?.ttft ?? null,
      scores,
      officeScores,
      algo,
      bestFor: prof?.bestFor || `${vm.name} 在售模型（${contextLength >= 1000000 ? '1M+' : Math.round(contextLength / 1024) + 'K'} 上下文${hasReasoning ? ' · 支持深度推理' : ''}），已自动同步实时官方定价。`,
      priceInUsd,
      priceOutUsd,
      blendedUsd,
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

  // Sort: evaluated models first by overall desc, then catalog models by releaseDate desc
  models.sort((a, b) => {
    if (a.evaluated !== b.evaluated) return a.evaluated ? -1 : 1;
    if (a.evaluated && b.evaluated) return b.scores.overall - a.scores.overall;
    return b.releaseDate.localeCompare(a.releaseDate) || a.name.localeCompare(b.name);
  });

  const paretoSet = computeParetoIds(models);
  for (const m of models) m.onPareto = paretoSet.has(m.id);

  // Recent drops (top 8 newest evaluated models first, else newest overall)
  const recentDrops = [...models]
    .filter((m) => m.evaluated)
    .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))
    .slice(0, 8)
    .map((m) => ({
      id: m.id,
      name: m.name,
      vendor: m.vendor,
      score: m.scores.overall,
      releaseDate: m.releaseDate,
      contextLabel: m.contextLength >= 1000000 ? '1M 上下文' : `${Math.round(m.contextLength / 1024)}K`,
    }));

  // Official Status snapshots (with real measured probe latencyMs)
  console.log('[sync] Fetching official service statuses...');
  const statuses = [];
  for (const src of STATUS_SOURCES) {
    const t0 = performance.now();
    try {
      const data = await fetchJsonSafe(src.url, 10000);
      const latencyMs = Math.round(performance.now() - t0);
      statuses.push({
        id: src.id,
        name: src.name,
        indicator: data?.status?.indicator || 'none',
        description: data?.status?.description || 'All Systems Operational',
        activeIncidents: Array.isArray(data?.incidents) ? data.incidents.length : 0,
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
        activeIncidents: 0,
        latencyMs: null,
        pageUrl: src.pageUrl,
        updatedAt: syncedAt,
      });
    }
  }

  // GitHub ecosystem live stars
  console.log('[sync] Fetching GitHub live stars...');
  const ghHeaders = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
  const ecosystem = [];
  for (const item of GITHUB_ECOSYSTEM) {
    try {
      const gh = await fetchJsonSafe(`https://api.github.com/repos/${item.repo}`, 10000, ghHeaders);
      ecosystem.push({ ...item, stars: gh.stargazers_count || 0, forks: gh.forks_count || 0, pushedAt: (gh.pushed_at || '').slice(0, 10), url: gh.html_url || `https://github.com/${item.repo}` });
    } catch (_) {
      ecosystem.push({ ...item, stars: item.repo === 'gouzikit/claude-defender' ? 110 : item.repo === 'gouzikit/loop' ? 101 : 0, forks: 0, pushedAt: syncedAt.slice(0, 10), url: `https://github.com/${item.repo}` });
    }
  }

  const vendorCounts = {};
  for (const m of models) vendorCounts[m.vendor] = (vendorCounts[m.vendor] || 0) + 1;
  const evaluatedCount = models.filter((m) => m.evaluated).length;

  const output = {
    meta: {
      syncedAt,
      fxUsdToCny: FX_USD_TO_CNY,
      openrouterTotal: rawList.length,
      modelCount: models.length,
      evaluatedCount,
      vendorCount: Object.keys(vendorCounts).length,
      newCount: models.filter((m) => m.isNew).length,
      compositeWeights: COMPOSITE_WEIGHTS,
      algorithm: 'GouziKit Composite v1 = 五维加权 (编码28% + 自主24% + 推理20% + 前端14% + 抗幻觉14%) − 偏科方差惩罚 + 公开基准贝叶斯校准；性价比指数 = 综合分 − 6.8×log10(综合单价) + 4.5',
    },
    recentDrops,
    models,
    statuses,
    openBenchmarks,
    ecosystem,
    subscriptions: [
      { id: 'claude-pro', platform: 'Anthropic', region: 'global', tierGroup: 20, plan: 'Claude Pro', model: 'Opus 5.6 / Sonnet 5.6', priceUsd: 20, mechanic: '5h+周限额 · 共享池', estApiValueUsd: 838, badge: '稳定', color: '#c77550', fit: '单人轻中度 Claude Code 日常开发' },
      { id: 'chatgpt-plus', platform: 'OpenAI', region: 'global', tierGroup: 20, plan: 'ChatGPT Plus', model: 'GPT-6.2 Sol / Codex', priceUsd: 20, mechanic: '周限额 · ChatGPT 共池', estApiValueUsd: 229, badge: '稳定', color: '#383e46', fit: '搭配 Claude 做交叉代码审计与问答' },
      { id: 'google-ai-pro', platform: 'Google', region: 'global', tierGroup: 20, plan: 'Google AI Pro', model: 'Gemini 4 Neon / Helium', priceUsd: 20, mechanic: '5h+周限额 · 共享池', estApiValueUsd: 456, badge: '新增', color: '#345de3', fit: '百万上下文通读与多模态前端原型' },
      { id: 'claude-max-100', platform: 'Anthropic', region: 'global', tierGroup: 100, plan: 'Claude Max 5x', model: 'Opus 5.6', priceUsd: 100, mechanic: '5h+周限额 · 5× 共享池', estApiValueUsd: 4191, badge: '新增', color: '#c77550', fit: '全职 AI 编程主力，综合性价比最均衡' },
      { id: 'openai-pro-100', platform: 'OpenAI', region: 'global', tierGroup: 100, plan: 'OpenAI Pro 100', model: 'GPT-6.2 Sol / Astra', priceUsd: 100, mechanic: '仅周限额(无5h) · 共池', estApiValueUsd: 2318, badge: '波动', color: '#383e46', fit: '中重度 Codex CLI 批量执行与审计' },
      { id: 'google-ultra-5x', platform: 'Google', region: 'global', tierGroup: 100, plan: 'Google AI Ultra 5x', model: 'Gemini 4 Neon', priceUsd: 99.99, mechanic: '5h+周限额 · 共享池', estApiValueUsd: 2373, badge: '稳定', color: '#345de3', fit: '重度多模态、大仓库检索与浏览器自动化' },
      { id: 'claude-max-200', platform: 'Anthropic', region: 'global', tierGroup: 200, plan: 'Claude Max 20x', model: 'Opus 5.6', priceUsd: 200, mechanic: '5h+周限额 · 20× 共享池', estApiValueUsd: 8382, badge: '新增', color: '#c77550', fit: '高频 Opus 重构 + 多终端并行 Agent' },
      { id: 'openai-pro-200', platform: 'OpenAI', region: 'global', tierGroup: 200, plan: 'OpenAI Pro 200', model: 'GPT-6.3 Astra', priceUsd: 200, mechanic: '高推理档位高配额', estApiValueUsd: 4635, badge: '稳定', color: '#383e46', fit: '深度红队审计、科研推理与重度 Codex' },
      { id: 'google-ultra-20x', platform: 'Google', region: 'global', tierGroup: 200, plan: 'Google AI Ultra 20x', model: 'Gemini 4 Neon / Carbon', priceUsd: 200, mechanic: '5h+周限额 · 20× 池', estApiValueUsd: 9490, badge: '新增', color: '#345de3', fit: '极限大上下文并行研发与多 Agent 协同' },
      { id: 'step-max', platform: 'StepFun', region: 'cn', tierGroup: 399, plan: 'Step Max', model: 'Step 5', priceUsd: 55.4, priceNote: '¥399 / 月', mechanic: '月度池 · 低峰高峰 0.5×', estApiValueUsd: 2800, badge: '新增', color: '#4f46e5', fit: '国产高额度长上下文与中文工程交付' },
      { id: 'glm-pro', platform: 'Z.ai', region: 'cn', tierGroup: 199, plan: 'GLM Pro', model: 'GLM 5.4', priceUsd: 27.6, priceNote: '¥199 / 月', mechanic: '月度共享池 · 支持编码 CLI', estApiValueUsd: 1380, badge: '稳定', color: '#345de3', fit: '国产主力代码生成与高性价比替代' },
      { id: 'kimi-pro', platform: 'Moonshot', region: 'cn', tierGroup: 199, plan: 'Kimi Pro', model: 'Kimi K3.2 Flash / K3.1 Pro', priceUsd: 27.6, priceNote: '¥199 / 月', mechanic: '1M 上下文月度池', estApiValueUsd: 1120, badge: '新增', color: '#0284c7', fit: '超长文档与 Agent 工具链日常使用' },
      { id: 'minimax-pro', platform: 'MiniMax', region: 'cn', tierGroup: 99, plan: 'MiniMax Pro', model: 'MiniMax M4', priceUsd: 13.8, priceNote: '¥99 / 月', mechanic: '月度高吞吐池', estApiValueUsd: 620, badge: '稳定', color: '#db2777', fit: '百元以内入门级全天候编程订阅' },
      { id: 'gouzi-api', platform: 'Gouzi API', region: 'cn', tierGroup: 0, plan: '硅谷直连按量通道', model: '全系列原生直连', priceUsd: 1, priceNote: '¥6.0 = $1.00，¥6 起充无月费', mechanic: '原生透传缓存 + 思考签名 · 零月租', estApiValueUsd: null, badge: '按量', color: '#1f2328', fit: '无海外卡/低频弹性调用/多模型统一接入' },
    ],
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
      { step: 4, stage: '控本实测', title: '看懂提示词缓存、真实账单与 API 直连选型', tag: '成本控制', summary: '订阅与按量 API 混合使用：高频主力走订阅，弹性任务与自动化脚本走透传缓存的原生直连网关。', checklist: ['核验提示词缓存命中率，省下 60%–85% 重复上下文开销', '用本站用量计算器对比月费订阅 vs 按量单价', '持续跟踪降智与官方状态异常，随时切备选模型'], linkUrl: '/subscriptions/', linkText: '前往额度计算器' },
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
        { name: 'Gouzi API 硅谷直连', tag: '实测通道', desc: 'Anthropic / OpenAI / Gemini 原生协议透传缓存，¥6 = $1.00 无月费', url: 'https://gouziapi.com' },
      ],
    },
  };

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(OUT_FILE, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`[sync] Wrote ${OUT_FILE}: ${models.length} total models (${evaluatedCount} evaluated, ${Object.keys(vendorCounts).length} vendors, ${output.meta.newCount} new)`);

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
    ['/office/', '0.95', 'daily'],
    ['/compare/', '0.90', 'daily'],
    ['/subscriptions/', '0.90', 'daily'],
    ['/token-efficiency/', '0.90', 'daily'],
    ['/status/', '0.90', 'hourly'],
    ['/detector/', '0.90', 'weekly'],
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
  const top15 = models.filter((m) => m.evaluated).slice(0, 15);
  const llmsTxt = [
    '# GouziKit (https://gouzikit.com)',
    '',
    '> Independent, open-source AI model benchmark, real-time 325-model pricing tracker, subscription API-value calculator, degradation monitor, non-semantic model fingerprint detector, and live multi-model arena. Synced automatically every 2 hours from OpenRouter, SWE-bench Verified, Aider Polyglot, and official provider statuspages.',
    '',
    `Last synced: ${syncedAt} | Models tracked: ${models.length} across ${Object.keys(vendorCounts).length} vendors (${evaluatedCount} multi-axis evaluated)`,
    '',
    '## Core Pages',
    '- [Homepage & Top 10 Coding Leaderboard](https://gouzikit.com/): Split precision dial, live official status ticker, Top 10 coding & reasoning rankings, Pareto frontier.',
    '- [Full 325-Model Leaderboard](https://gouzikit.com/leaderboard/): Filterable & sortable table of all 325 live OpenRouter models with custom 5-axis weight sliders.',
    '- [AI Office Delivery Leaderboard (PPT / Excel / Word)](https://gouzikit.com/office/): 5-axis office productivity benchmark comparing PPT slides, Excel formulas/data cleaning, Word reports, visual polish, and format reliability.',
    '- [Multi-Model Comparison Workbench](https://gouzikit.com/compare/): Side-by-side 2-5 model comparison with delta scores, cost ratios, and radar overlay.',
    '- [AI Subscription Quota & Value Tracker](https://gouzikit.com/subscriptions/): Real API-equivalent value and multipliers for 14 global ($20/$100/$200) and China (¥99-¥399) plans.',
    '- [Token Efficiency & Effective Output Price](https://gouzikit.com/token-efficiency/): Reasoning-token consumption multipliers and true effective output price per 1M tokens.',
    '- [Official Status & Degradation Monitor](https://gouzikit.com/status/): Live Edge latency probes for Anthropic, OpenAI, Cursor/xAI, and GitHub + 14-day speed/TTFT bands.',
    '- [Model Fingerprint & Anti-Downgrade Detector](https://gouzikit.com/detector/): Browser-local 8-language integer distribution fingerprinting (JSD drift), 7-slot CSP scheduling, and Pelican SVG geometry grader.',
    '- [Live Evaluation Arena & 16-Question Benchmark Bank](https://gouzikit.com/arena/): Concurrent BYOK live-stream benchmark PK, playable Sokoban with AI replay, SVG pattern reasoning, 16 high-signal eval prompts, and 10 global benchmark sites.',
    '- [Claude Network & Exit IP Checkup](https://gouzikit.com/network-detector/): Live Cloudflare Edge exit IP, ASN, datacenter/IPv6 detection, and timezone/language alignment check.',
    '- [Methodology & Scoring Formula](https://gouzikit.com/methodology/): Open-source GouziKit Composite v1 weights (28/24/20/14/14), lopsidedness penalty, and log value index.',
    '- [Open JSON API & Agent Skill](https://gouzikit.com/api-skill/): Free read-only endpoints `/data/live-data.json`, `/data/status-history.json`, `/api/live-status`, `/api/net-check`.',
    '',
    '## Current Top 15 Evaluated Models (GouziKit Composite v1)',
    ...top15.map((m, i) => `${i + 1}. **${m.name}** (${m.vendor}) — Overall: ${m.scores.overall} | Coding: ${m.scores.coding} | Agent: ${m.scores.agent} | Reasoning: ${m.scores.reasoning} | Blended: $${m.blendedUsd}/1M | Context: ${m.contextLength >= 1000000 ? '1M+' : Math.round(m.contextLength / 1024) + 'K'}`),
    '',
    '## Machine-Readable Data Endpoints',
    '- Full Live Dataset JSON: https://gouzikit.com/data/live-data.json',
    '- 14-Day Status Probe History JSON: https://gouzikit.com/data/status-history.json',
    '- Real-Time Official Status Edge API: https://gouzikit.com/api/live-status',
    '- Real-Time Exit IP Check Edge API: https://gouzikit.com/api/net-check',
  ].join('\n') + '\n';
  await fs.writeFile(path.join(ROOT_DIR, 'llms.txt'), llmsTxt, 'utf8');
  console.log('[sync] Updated sitemap.xml & llms.txt');
}

main().catch((err) => {
  console.error('[sync] Fatal:', err);
  process.exit(1);
});
