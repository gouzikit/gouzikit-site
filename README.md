# GouziKit (`gouzikit.com`)

独立第一方 AI 模型实测榜单、官方服务状态实时监测、订阅额度计算器与 AI 编程实战导航站。

## 核心能力与动态同步架构
- **自动动态同步（`.github/workflows/sync-data.yml` + `scripts/sync-data.mjs`）**：
  - 每 2 小时自动同步 OpenRouter 在售模型定价（1M 输入/输出/3:1 综合价）、上下文窗口与发布日期；
  - 自动拉取 `SWE-bench Verified`、`Aider Polyglot` 公开编码榜单快照；
  - 自动同步 GitHub 热门 AI 编程开源仓库实时 Stars（含 `gouzikit/claude-defender` 与 `gouzikit/loop`）。
- **边缘实时状态探测（`functions/api/live-status.js`）**：
  - Cloudflare Pages Function 实时探测 Claude / OpenAI / Cursor / GitHub 官方 Statuspage JSON（60s 边缘缓存）。
- **零构建纯静态前端（`index.html` + `styles.css` + `charts.js` + `app.js`）**：
  - 交互式五维能力拨盘 & 雷达、6 场景多维榜单（可排序 / 可展开明细列 / 柱状梯队图）、对数刻度帕累托性价比散点图、双模型 PK、用量计算器、CodeFather 式 AI 编程分类导航与右侧滑出评分卡。

## 本地同步与预览
```bash
node scripts/sync-data.mjs
```
更新自测分数或新增模型请直接编辑 `scripts/sync-data.mjs` 中的 `CURATED_MODELS` 后运行同步并推送 `main`，Cloudflare Pages 将在约 20 秒内自动上线。
