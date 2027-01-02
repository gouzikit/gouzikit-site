// 检查各家官方套餐页的关键文字是否还在。文字变了只提示「待核实」，不自动改价格和限额。
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), FILE = path.join(ROOT, 'data/quota-watch.json');
const plain = (h) => h.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ');

/** text 为 null 表示没打开。打不开不算改动；上次见过的文字这次缺了才算。 */
export function judge(expect, text, old, now) {
  const base = { checkedAt: now, seen: old?.seen || [] };
  if (text === null) return { ...base, status: 'unreachable', since: old?.status === 'unreachable' ? old.since : now };
  const seen = expect.filter((w) => text.includes(w)), missing = expect.filter((w) => !seen.includes(w));
  // 从没完整读到过的页面多半要脚本渲染，标为无法自动检查
  if (missing.length && !expect.every((w) => base.seen.includes(w))) return { ...base, seen: [...new Set([...base.seen, ...seen])], status: 'unsupported', since: old?.status === 'unsupported' ? old.since : now };
  const status = missing.length ? 'changed' : 'same';
  return { checkedAt: now, seen: missing.length ? base.seen : expect, status, since: old?.status === status ? old.since : now, ...(missing.length ? { missing } : {}) };
}

export async function watchQuota(now = new Date().toISOString()) {
  const { sources } = JSON.parse(await fs.readFile(path.join(ROOT, 'data/subscriptions.json'), 'utf8'));
  let old = {}; try { old = JSON.parse(await fs.readFile(FILE, 'utf8')).pages || {}; } catch { /* 首次运行 */ }
  const pages = Object.fromEntries(await Promise.all(Object.entries(sources).map(async ([id, s]) => {
    let text = null;
    try { const r = await fetch(s.url, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'GouziKit-Sync/2.0', 'Accept-Language': 'en-US,en;q=0.9' } }); if (r.ok) text = plain(await r.text()); } catch { /* 记为打不开 */ }
    return [id, judge(s.expect, text, old[id], now)];
  })));
  await fs.writeFile(FILE, JSON.stringify({ checkedAt: now, pages }, null, 1) + '\n');
  console.log('[quota]', Object.entries(pages).map(([k, v]) => k + ':' + v.status).join(' '));
  return pages;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) watchQuota().catch((e) => { console.error(e.message); process.exit(1); });
