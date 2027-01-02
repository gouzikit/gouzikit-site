// 按自测成绩重算全站分数：
//   node scripts/self-eval.mjs                 只重算（网页上点「同步到全站」后由 GitHub Actions 执行）
//   node scripts/self-eval.mjs <导出的 JSON>    先并入题库页导出的成绩，再重算
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import blend from '../assets/blend.js';
import { SCHEMA, check, merge, serialize } from '../lib/self-runs.js';
import { publishSnapshot, writeGuide } from './build-scores.mjs';
import { update as recordChanges } from './changes.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const FILE = path.join(ROOT, 'data/evals/self.json'), LIVE = path.join(ROOT, 'data/live-data.json');
const read = async (f) => JSON.parse(await fs.readFile(f, 'utf8'));

async function main() {
  const files = process.argv.slice(2);
  for (const f of files) {
    const v = await read(f); if (v?.schema !== SCHEMA) throw new Error(f + ' 不是题库页导出的自测成绩');
    await fs.writeFile(FILE, serialize(merge((await read(FILE)).runs, check(v.runs))));
  }
  const live = await read(LIVE), before = structuredClone(live.models), next = await publishSnapshot(live);
  await fs.writeFile(LIVE, JSON.stringify(next, null, 2) + '\n'); await writeGuide(next);
  recordChanges(before, next.models, new Date().toISOString(), path.resolve(ROOT));
  for (const b of next.models) {
    const a = before.find((m) => m.openrouterId === b.openrouterId);
    if (blend.AXES.some((x) => JSON.stringify(a.basis?.[x]?.self) !== JSON.stringify(b.basis[x]?.self))) console.log(`${b.name}：综合 ${a.scores.overall ?? '—'} → ${b.scores.overall ?? '五维不全'}`);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.message); process.exit(1); });
