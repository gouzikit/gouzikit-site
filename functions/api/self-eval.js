// 站长把自测成绩写入仓库。需要在 Cloudflare 后台配置两个密钥：
// SELF_EVAL_KEY 管理口令（至少 20 个字符）；SELF_EVAL_GITHUB_TOKEN 只对本仓库有 Contents 读写权限的令牌。
import { json, sameOrigin, readJson } from '../../lib/edge.js';
import { check, merge, serialize } from '../../lib/self-runs.js';

const URL_FILE = 'https://api.github.com/repos/gouzikit/gouzikit-site/contents/data/evals/self.json';
const digest = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
/** 比较摘要，耗时不随口令内容变化。 */
async function same(a, b) {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
const encode = (s) => { let out = ''; for (const b of new TextEncoder().encode(s)) out += String.fromCharCode(b); return btoa(out); };

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return json({ ok: false }, 405);
  if (!sameOrigin(request)) return json({ ok: false }, 403);
  const secret = env?.SELF_EVAL_KEY || '', token = env?.SELF_EVAL_GITHUB_TOKEN || '';
  if (secret.length < 20 || !token) return json({ ok: false, error: '后台还没有配置管理口令或 GitHub 令牌。' }, 503);
  let input;
  try { input = await readJson(request, 262144); } catch { return json({ ok: false, error: '请求格式不对。' }, 400); }
  if (typeof input?.key !== 'string' || !(await same(input.key, secret))) return json({ ok: false, error: '管理口令不对。' }, 401);
  let runs;
  try { runs = check(input.runs); } catch (e) { return json({ ok: false, error: e.message + '。' }, 400); }
  const headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'gouzikit-site' };
  try {
    // 与定时同步撞上时版本号会过期，重新读取后再试
    for (let n = 0; n < 3; n++) {
      const got = await fetch(URL_FILE + '?ref=main', { headers });
      if (!got.ok) return json({ ok: false, error: `读取仓库失败（GitHub ${got.status}），请检查令牌权限和有效期。` }, 502);
      const file = await got.json(), old = JSON.parse(decode(file.content)).runs, next = merge(old, runs), text = serialize(next);
      if (text === serialize(old)) return json({ ok: true, changed: false, total: next.length });
      const put = await fetch(URL_FILE, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({
        message: `新增 ${[...new Set(runs.map((r) => r.model))].slice(0, 3).join('、')} 的自测成绩`, content: encode(text), sha: file.sha, branch: 'main',
        committer: { name: 'gouzikit-bot', email: 'gouzikit@users.noreply.github.com' } }) });
      if (put.ok) return json({ ok: true, changed: true, total: next.length });
      if (put.status !== 409) return json({ ok: false, error: `写入仓库失败（GitHub ${put.status}），请检查令牌是否有 Contents 写权限。` }, 502);
    }
    return json({ ok: false, error: '仓库正在更新，请稍后再点一次。' }, 409);
  } catch { return json({ ok: false, error: '连接 GitHub 失败，请稍后再试。' }, 502); }
}
