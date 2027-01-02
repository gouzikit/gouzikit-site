import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import core from '../assets/score-core.js';
import blend from '../assets/blend.js';
import { evaluate } from './evaluate.mjs';
import { readReferences } from './references.mjs';

const ROOT_DIR = fileURLToPath(new URL('../', import.meta.url));
const file = path.join(ROOT_DIR, 'data/live-data.json');
/** 五维分 = 参考站分数（没有则用档案分）+ 本站自测修正。原始档案分留在 archive，重复计算结果不变。 */
export function applyBlend(models, sources, runs) {
  const mine = new Map();
  for (const r of runs) mine.set(r.model, [...(mine.get(r.model) || []), r]);
  return models.map(m => {
    const archive = m.archive !== undefined ? m.archive : m.evaluated ? Object.fromEntries(core.keys.map(k => [k, m.scores[k]])) : null;
    const { scores, basis, complete } = blend.model(m.openrouterId, archive, sources, mine.get(m.openrouterId));
    return { ...m, archive, basis, evaluated: complete, scores: { overall: null, ...(complete ? scores : Object.fromEntries(core.keys.map(k => [k, null]))), value: null } };
  });
}
export async function publishSnapshot(data) {
  const protocol = JSON.parse(await fs.readFile(path.join(ROOT_DIR, 'data/evals/v2.json'), 'utf8'));
  data.official = evaluate(protocol);
  // Keep the same precision during offline migrations and scheduled syncs.
  const catalog = data.models.map(m => {
    const valid = [m.priceInUsd, m.priceOutUsd].every(p => Number.isFinite(p) && p >= 0);
    const blendedUsd = valid ? Number(((m.priceInUsd * 3 + m.priceOutUsd) / 4).toFixed(8)) : null;
    return { ...m, blendedUsd };
  });
  const { sources } = await readReferences();
  const self = JSON.parse(await fs.readFile(path.join(ROOT_DIR, 'data/evals/self.json'), 'utf8'));
  const models = core.recalculate(applyBlend(catalog, sources, self.runs));
  for (const m of models) {
    m.scoreStatus = m.evaluated ? 'legacy' : 'unmeasured';
    if (!m.evaluated) m.officeScores = null;
  }
  models.sort((a,b) => Number(b.evaluated) - Number(a.evaluated) || (a.evaluated
    ? b.algo.weightedBase - a.algo.weightedBase || a.id.localeCompare(b.id)
    : b.releaseDate.localeCompare(a.releaseDate) || a.name.localeCompare(b.name)));
  const legacy = models.filter(m => m.evaluated);
  if (!legacy.length) throw new Error('No complete legacy profiles. Check input before replacing the catalog.');
  data.models = models;
  data.recentDrops = [...legacy].sort((a,b) => b.releaseDate.localeCompare(a.releaseDate)).slice(0,8)
    .map(m => ({ id:m.id, name:m.name, vendor:m.vendor, score:m.scores.overall, releaseDate:m.releaseDate,
      contextLabel:m.contextLength >= 1000000 ? '1M 上下文' : Math.round(m.contextLength / 1024) + 'K' }));
  Object.assign(data.meta, {
    scoreVersion: '2.0', evaluatedCount: legacy.length, legacyCount: legacy.length,
    officialCount: data.official.eligibleCount,
    referencedCount: legacy.filter(m => Object.values(m.basis).some(b => b.parts)).length,
    selfRunCount: self.runs.length,
    selfTestedCount: models.filter(m => Object.values(m.basis).some(b => b.self)).length,
    references: Object.entries(sources).filter(([, s]) => s.fetchedAt).map(([id, s]) => ({ id, name: s.name, url: s.url, license: s.license, axes: s.axes, status: s.status, fetchedAt: s.fetchedAt, publishedAt: s.publishedAt, publication: s.publication })),
    compositeWeights: core.weights(core.developer),
    algorithm: 'Composite v2 · 五维取参考站分数，缺项用历史档案补足，再按本站自测修正后加权，离散度单列。正式成绩见 official。',
    legacySource: 'https://github.com/gouzikit/gouzikit-site/blob/2b644e63dcf291ce19fc919991586ddf307f0b71/scripts/sync-data.mjs#L51-L95',
  });
  data.openBenchmarks.referenceOnly = true;
  data.openBenchmarks.sources = {
    swe: 'https://raw.githubusercontent.com/SWE-bench/swe-bench.github.io/master/data/leaderboards.json',
    aider: 'https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/_data/polyglot_leaderboard.yml'
  };
  return data;
}

export async function writeGuide(data) {
  const { models, meta: { syncedAt, vendorCount, evaluatedCount } } = data;
  const top15 = models.filter((m) => m.evaluated).slice(0, 15);
  const llmsTxt = [
    '# GouziKit (https://gouzikit.com)',
    '',
    '> Open-source AI model catalog with historical profiles, pricing tracker, subscription API-value calculator, degradation monitor, non-semantic model fingerprint detector, and live multi-model arena. Catalog sync every 2 hours is not a benchmark run. SWE-bench and Aider are references only.',
    '',
    `Last synced: ${syncedAt} | Models tracked: ${models.length} across ${vendorCount} vendors (${evaluatedCount} legacy profiles, ${data.official.eligibleCount} officially eligible)`,
    '',
    '## Core Pages',
    '- [Homepage & Top 10 Coding Leaderboard](https://gouzikit.com/): Split precision dial, live official status ticker, Top 10 coding & reasoning rankings, Pareto frontier.',
    '- [Historical profiles & model catalog](https://gouzikit.com/leaderboard/): Filterable & sortable table of all listed OpenRouter models with custom 5-axis weight sliders.',
    '- [AI Office Delivery Leaderboard (PPT / Excel / Word)](https://gouzikit.com/office/): 5-axis estimates derived from legacy profiles comparing PPT slides, Excel formulas/data cleaning, Word reports, visual polish, and format reliability.',
    '- [Multi-Model Comparison Workbench](https://gouzikit.com/compare/): Side-by-side 2-5 model comparison with delta scores, cost ratios, and radar overlay.',
    '- [AI Subscription Quota & Value Tracker](https://gouzikit.com/subscriptions/): Real API-equivalent value and multipliers for 14 global ($20/$100/$200) and China (¥99-¥399) plans.',
    '- [Token Efficiency & Effective Output Price](https://gouzikit.com/token-efficiency/): Reasoning-token consumption multipliers and true effective output price per 1M tokens.',
    '- [Official Status & Degradation Monitor](https://gouzikit.com/status/): Two-hour full-strength rate for GPT, Claude and Gemini against a 14-day baseline, alarm log, official status, API speed, and user votes. Shows "collecting" until samples suffice.',
    '- [Model Fingerprint & Anti-Downgrade Detector](https://gouzikit.com/detector/): Compares 2-3 integer probes with reference fingerprints of 90 models in the browser, with published error rates, no-key manual mode, and optional capability checks.',
    '- [Evaluation Question Bank](https://gouzikit.com/questions/): 59 auto-graded task types in three difficulty levels (including image, long-context, multi-turn and multi-step tool tasks) with randomized values, BYOK one-click runs, sandboxed code tests, and 20 web-build prompts.',
    '- [Model Price & Retirement Log](https://gouzikit.com/changes/): API price changes, new listings and announced retirement dates from the OpenRouter catalogue, checked every 2 hours. JSON at `/data/changes.json`, RSS at `/changes.xml`.',
    '- [Live Evaluation Arena & Benchmark Directory](https://gouzikit.com/arena/): Concurrent BYOK live-stream benchmark PK, playable Sokoban with AI replay, SVG pattern reasoning, 16 high-signal eval prompts, and 10 global benchmark sites.',
    '- [Claude Network & Exit IP Checkup](https://gouzikit.com/network-detector/): Live Cloudflare Edge exit IP, ASN, datacenter/IPv6 detection, and timezone/language alignment check.',
    '- [Methodology & Scoring Formula](https://gouzikit.com/methodology/): Open-source GouziKit Composite v2 weights (28/24/20/14/14 or equal). Dispersion is descriptive. No external score bonus.',
    '- [Open JSON API & Agent Skill](https://gouzikit.com/api-skill/): Free read-only endpoints `/data/live-data.json`, `/data/status-history.json`, `/api/live-status`, `/api/monitor`, `/api/net-check`.',
    '',
    '## Reference-based scores with historical profiles as fallback, not verified results (Composite v2 aggregation)',
    `Reference sources: ${(data.meta.references || []).map(s => `${s.name} (${s.url}, ${s.license})`).join('; ') || 'none'}. Rescaled to this site\'s range.`,
    ...top15.map((m, i) => `${i + 1}. **${m.name}** (${m.vendor}) — Overall: ${m.scores.overall} | Coding: ${m.scores.coding} | Agent: ${m.scores.agent} | Reasoning: ${m.scores.reasoning} | Blended: ${m.blendedUsd == null ? 'unavailable' : '$' + m.blendedUsd + '/1M'} | Context: ${m.contextLength >= 1000000 ? '1M+' : Math.round(m.contextLength / 1024) + 'K'}`),
    '',
    '## Machine-Readable Data Endpoints',
    '- Protocol and evidence: https://gouzikit.com/data/evals/v2.json',
    '- Full Live Dataset JSON: https://gouzikit.com/data/live-data.json',
    '- 14-Day Status Probe History JSON: https://gouzikit.com/data/status-history.json',
    '- Real-Time Official Status Edge API: https://gouzikit.com/api/live-status',
    '- Degradation Monitor API: https://gouzikit.com/api/monitor',
    '- Real-Time Exit IP Check Edge API: https://gouzikit.com/api/net-check',
  ].join('\n') + '\n';
  await fs.writeFile(path.join(ROOT_DIR, 'llms.txt'), llmsTxt, 'utf8');
}

// Offline migration: preserve catalog time, historic inputs, status and provider data.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = await publishSnapshot(JSON.parse(await fs.readFile(file,'utf8')));
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n');
  await writeGuide(data);
}
