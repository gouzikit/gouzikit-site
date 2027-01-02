# GouziKit

[模型目录与参考分](https://gouzikit.com/leaderboard/) · [正式榜](https://gouzikit.com/leaderboard/?track=official) · [评测方法](https://gouzikit.com/methodology/)

站点提供模型对比、价格、订阅估算、官方服务状态、编程工具和挑战题。静态页面位于各目录的 `index.html`，共享代码位于 `assets/`。`functions/api/` 由 Cloudflare Pages Functions 运行。

## Composite v2

- `scripts/sync-data.mjs` 通过 OpenRouter 模型 ID 关联 `BENCHMARK_PROFILES` 历史档案。该表没有公开逐题记录，禁止作为正式实测输入，只用来补足没有参考站数据的维度。SWE-bench Verified 和 Aider 只在评测方法页展示，来源元数据随快照存档。
- `assets/score-core.js` 是构建端与浏览器共用的五维计算函数。工程、自主、推理、前端、抗幻觉依次为 28/24/20/14/14 或等权。五维完整才计算，标准差单列。零价或缺价不生成性价比指数。
- `data/live-data.json` 保留旧接口。`models[].evaluated` 与 `meta.evaluatedCount` 仅指档案可用。读取 `scoreStatus` 区分 `legacy` 和 `unmeasured`。正式排名只看 `official.rows` 中 `eligible=true` 的记录。`meta.syncedAt` 是目录同步时间。
- [v1 历史快照](https://github.com/gouzikit/gouzikit-site/blob/2b644e63dcf291ce19fc919991586ddf307f0b71/data/live-data.json) 保留原始分数。v2 删除了与被评模型不匹配的榜首修正和离散度扣分。档案不提供虚构的样本量或区间。

## 参考分与自测

- `scripts/references.mjs` 每次同步时读取参考站：LiveBench 2.0（CC BY 4.0，工程、自主、推理、前端）、ModelDial（CC BY 4.0，工程、自主、前端）、Arena 官方数据集（CC BY 4.0，自主、前端）、Epoch AI 自测的 SimpleQA Verified（CC BY 4.0，抗幻觉）、Artificial Analysis 免费接口（推理，密钥放在 Actions 密钥 `AA_API_KEY`）、zyarena 公开天梯（前端，低权重）。结果存入 `data/references.json`，失败或型号骤减时沿用上次数据。页面须保留来源署名。
- `assets/blend.js` 负责换算、融合和自测修正，构建端与浏览器共用。`models[].archive` 是档案原始分，`models[].basis` 是每一维的来源。
- 自测成绩存于 `data/evals/self.json`。站长在 `/questions/#admin` 输入管理口令后，可用「同步到全站」提交，随后 `self-eval.yml` 重算分数。也可以在本地执行 `node scripts/self-eval.mjs <导出的 JSON>`。
- 同步按钮需要在 Cloudflare Pages 的正式环境配置两个加密变量：`SELF_EVAL_KEY`（管理口令，至少 20 个字符）和 `SELF_EVAL_GITHUB_TOKEN`（细粒度令牌，只选本仓库，只给 Contents 读写）。

## 本地验证与同步

使用 Node 22 或更新版本，无须安装生产依赖。在仓库根目录执行以下命令。

```sh
node scripts/build-scores.mjs
node --test tests/*.test.mjs
```

第一条只重算仓库内快照及 `llms.txt`，不刷新采集时间。测试包含合成数据与模拟上游请求。使用静态 HTTP 服务预览页面。需要更新目录时运行 `node scripts/sync-data.mjs`，它会联网并生成目录、状态历史、站点地图和 `llms.txt`。定时任务每两小时执行。修改 SEO 后可按页面执行 `node scripts/apply-seo.mjs leaderboard/index.html`。

## 正式榜准入

`data/evals/v2.json` 目前为草案。不要从销售名称、外榜名次或档案值补齐正式记录。封存每个协议版本的清单，记录所有目标模型 revision、独立参照集和子项配置。变更题集、预算、锚点或权重时分配新版本并保留旧快照。系统组合另设协议。

1. 在隔离环境运行固定题目和重复次数，记录题目簇、首次尝试、错误类别、预算与费用。为每个可计分断言分配稳定的 `observationIds`，包括前端同一产物上的不同断言。禁止把同一观察再次用于其他子项或外部修正。
2. 每项用 `specs` 锁定数据版本、清单、提示、工具、Agent、预算、裁判、执行器、计划题数、重复次数、方向与参照上下界。原始指标是 0 到 1 的比例，锚点已按方向变换。
3. `submissions[].results` 提交原始比例、逐项配置、版本、覆盖数、运行日期、公开证据及审核人。事实性与拒答需分组记录。示例结构见 `tests/scoring.test.mjs` 的合成 fixture，禁止发布测试数据作为真实成绩。
4. `scripts/evaluate.mjs` 仅校验记录结构、配置、覆盖、重复和算术。审核者另行验证原始日志与哈希、版权、隐私、任务近重复、参照隔离、盲评与统计区间。不得提交密钥、用户数据或未脱敏轨迹。人工审核后才可将独立协议标为 approved。未估计的区间保持 null。
5. 复算并检查档案、正式榜、详情页、比较页和公开 JSON。GitHub main 变更会触发现有生产发布流程。

## 模型检测与降智监测

算法、误差、隐私和统计口径见 [模型检测与后端复核](docs/detector-review.md)。降智监测使用 D1 数据库，绑定写在 `wrangler.toml` 中，变量名为 `GOUZIKIT_DB`。未绑定时检测照常可用，满血率、报警和投票不会累计。公开接口为 `/api/monitor`，Skill 位于 `skill/SKILL.md`。

## 订阅额度

- 套餐、价格、限额、来源和变化记录都在 `data/subscriptions.json`。没有来源的数字不写；官方没公布价格时 `price` 填 `null`、`basis` 填 `none`。
- `scripts/quota-watch.mjs` 随定时同步运行，检查每个来源页面里 `expect` 列出的文字还在不在。缺了就在额度页标「待核实」，不会自动改数字。人工核对后更新 `subscriptions.json` 的内容、`expect` 和 `verifiedAt`。
- 增删套餐时同步修改 `lib/quota.js` 的 `PLANS`，测试会检查两边一致。
- 用户匿名提交的实测额度存在 D1 的 `quota` 表，近 30 天满 5 份才显示中位数。

## 外部实测

`scripts/outside.mjs` 随定时同步运行，只读三份允许转载的数据：tokenusage.dev 的套餐额度（`data/quota-refs.json`）和每日固定题（`data/nerfwatch.json`），都是 CC BY 4.0；Epoch AI 的综合能力指数（`data/epoch-eci.json`），CC BY。读不到时保留旧文件。外部数据只用于额度换算和对照，不计入模型分数，也不混进满血率。

没有开放授权的来源只在 `data/subscriptions.json` 的 `refs` 里手工引用少量数字，写明出处和日期。官方积分规则写在 `rates`。

## 固定题复测（默认不运行）

`.github/workflows/canary.yml` 每天两次用同一套 8 道困难题请求接口，和同型号、同线路过去 14 天的通过率比较，结果显示在降智监测页。在仓库 Secrets 填 `ANTHROPIC_API_KEY`、`OPENAI_API_KEY`、`GEMINI_API_KEY` 中任意几个，或只填 `GOUZI_API_KEY`（三家都走作者自营的 Gouzi API 中转，页面会标明），即可生效，会产生 API 费用。两种都填时官方优先。型号可用仓库变量 `CANARY_CLAUDE_MODEL`、`CANARY_GPT_MODEL`、`CANARY_GEMINI_MODEL` 覆盖。

## 改完文件以后

- 改了 `assets/` 里的脚本或样式：运行 `node scripts/apply-seo.mjs`，按文件内容更新所有页面的版本号。
- 改了题库或探针：运行 `node scripts/pin-detector.mjs`，重新生成转发白名单。
- 支持地区名单在 `lib/regions.js`，对照三家官方页面更新。
- 测试：`node --test tests/*.test.mjs`。
