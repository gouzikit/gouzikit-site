/** 我的自测：记录每道题的对错，按题目难度推算对五维分的影响。只存题号和对错，保存在本机。 */
(() => {
  'use strict';
  const S = window.GouziShell, L = window.GouziBlend, C = window.GouziScore, host = document.getElementById('qbSelf');
  if (!S || !L || !C || !host) return;
  const { esc } = S, KEY = 'gouzikit-self-v1', el = (id) => document.getElementById(id);
  const NAMES = { coding: '工程编码', agent: '自主交付', reasoning: '深度推理', webdev: '前端视觉', antiHallucination: '抗幻觉' };
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
  const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v.slice(-400))); return true; } catch { return false; } };
  const seen = new Set(); let models = [], site = [];
  const find = (text) => { const t = text.trim(); if (!t) return null; const exact = models.find((m) => m.openrouterId === t || m.name === t); if (exact) return exact; const l = models.filter((m) => L.slug(m.openrouterId) === L.slug(t)); return l.length === 1 ? l[0] : null; };
  const target = () => find(el('qbTarget').value);
  // 已并入全站的记录不再重复计算
  const local = (id) => read().filter((r) => r.model === id && !site.some((s) => s.at === r.at && s.model === r.model));
  // 站长在 /questions/#admin 启用一次后，这台电脑才显示同步按钮；口令由后端核对
  const ADMIN = 'gouzikit-self-admin', key = () => { try { return localStorage.getItem(ADMIN) || ''; } catch { return ''; } };
  let busy = false;
  const note = (t) => { el('qbSelfNote').textContent = t; };
  async function publish() {
    const m = target(), runs = m ? local(m.openrouterId) : []; if (!runs.length || busy) return;
    busy = true; draw(); note('正在写入仓库…');
    try {
      const res = await fetch('/api/self-eval', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key(), runs }) });
      const r = await res.json().catch(() => ({}));
      if (!r.ok) { if (res.status === 401) el('qbAdmin').hidden = false; throw new Error(r.error || `同步失败（HTTP ${res.status}）。`); }
      note(`已写入仓库，正在重算并发布 ${m.name}，通常要几分钟，可以离开本页。`);
      for (let n = 0; n < 40; n++) {
        await new Promise((ok) => setTimeout(ok, 15000));
        const data = await fetch('/data/live-data.json', { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
        if (!(data?.meta?.selfRunCount >= r.total)) continue;
        const self = await fetch('/data/evals/self.json', { cache: 'no-store' }).then((x) => x.json()); models = data.models; site = self.runs;
        const now = models.find((x) => x.openrouterId === m.openrouterId); note(`${m.name} 已同步到全站，所有人都能看到。公开综合分：${one(now?.scores.overall)}。`); return;
      }
      note('成绩已写入仓库，但 10 分钟内没等到新版页面。请到 GitHub Actions 看看是否报错。');
    } catch (e) { note(e.message); } finally { busy = false; draw(); }
  }
  const one = (v) => v === null || v === undefined ? '—' : v.toFixed(1);

  function draw() {
    const m = target(), typed = el('qbTarget').value.trim();
    el('qbSelfTools').hidden = !read().length; el('qbPublish').hidden = !key(); el('qbPublish').disabled = busy || !m || !local(m.openrouterId).length;
    if (!m) { el('qbSelfBody').innerHTML = `<p class="qb-catnote">${typed ? '目录里没有这个型号，请从下拉列表里选。' : '选好模型后，自动测试、粘贴判分和网页作品的结果都会记到它名下。'}</p>`; return; }
    const mine = local(m.openrouterId), obs = L.observe([...site.filter((r) => r.model === m.openrouterId), ...mine]), refs = {}, next = {};
    const rows = L.AXES.map((k) => {
      const ref = refs[k] = m.basis?.[k]?.ref ?? null, seenHere = obs[k] || [], self = L.adjust(ref, seenHere), v = self ? self.value : ref;
      next[k] = v === null ? null : Math.round(v * 10) / 10;
      const n = seenHere.reduce((s, x) => s + x.weight, 0), pass = n && seenHere.reduce((s, x) => s + x.weight * x.rate, 0) / n, d = self?.shift;
      return `<tr><th scope="row">${NAMES[k]}</th><td>${one(ref)}</td><td>${n ? `${n} 题 · ${Math.round(pass * 100)}%` : '未测'}</td><td><b>${next[k] === null && n ? `还差 ${Math.ceil(L.RULE.solo - n)} 题` : one(next[k])}</b>${d ? ` <em class="${d > 0 ? 'ok' : 'bad'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}</em>` : ''}</td></tr>`;
    }).join('');
    const before = C.composite(refs, m.blendedUsd).scores.overall, after = C.composite(next, m.blendedUsd).scores.overall;
    el('qbSelfBody').innerHTML = `<div class="qb-self-scroll"><table class="qb-self-table"><thead><tr><th scope="col">维度</th><th scope="col">参考分</th><th scope="col">自测通过率</th><th scope="col">调整后</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">综合</th><td>${one(before)}</td><td>本机 ${mine.length} 次</td><td><b>${after === null ? '五维不全' : one(after)}</b></td></tr></tfoot></table></div>
      <p class="qb-catnote">同一题反复测最多按两题计，每个维度最多改动 ${L.RULE.limit} 分。本机成绩先只在这里显示。</p>`;
  }
  /** 记一组成绩，返回记到的型号；没有记则返回 null。token 防止同一份回答重复计入。 */
  function record(items, { at = new Date().toISOString(), model = '', token = '' } = {}) {
    const m = target() || (el('qbTarget').value.trim() ? null : find(model));
    const list = items.filter((i) => L.AXIS_OF[i.cat] && L.LEVEL[i.level] && i.ok >= 0 && i.ok <= 1).map(({ id, cat, level, ok }) => ({ id, cat, level, ok }));
    if (!m || !list.length) return null;
    const mark = token && m.openrouterId + '|' + token;
    if (mark && seen.has(mark)) return m;
    if (!write([...read(), { at, model: m.openrouterId, items: list }])) return null;
    if (mark) seen.add(mark);
    if (!target()) el('qbTarget').value = m.openrouterId;
    draw(); return m;
  }
  el('qbTarget').addEventListener('input', () => { el('qbSelfNote').textContent = ''; draw(); });
  el('qbSelfExport').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ schema: 'gouzikit-self/1', runs: read() }, null, 1)], { type: 'application/json' }));
    a.download = `gouzikit-self-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  el('qbSelfClear').addEventListener('click', () => {
    const m = target(), n = m ? read().filter((r) => r.model === m.openrouterId).length : 0;
    if (!n) { el('qbSelfNote').textContent = '请先选择一个有本机成绩的模型。'; return; }
    if (!confirm(`删除 ${m.name} 在本机的 ${n} 次自测成绩？删除后不能恢复。`)) return;
    write(read().filter((r) => r.model !== m.openrouterId)); draw(); el('qbSelfNote').textContent = '已删除。';
  });
  el('qbPublish').addEventListener('click', publish);
  const admin = () => { if (location.hash === '#admin') { el('qbAdmin').hidden = false; host.scrollIntoView(); } };
  addEventListener('hashchange', admin); admin();
  el('qbAdmin').addEventListener('submit', (e) => {
    e.preventDefault(); const v = el('qbAdminKey').value.trim(); if (!v) return;
    try { localStorage.setItem(ADMIN, v); } catch { note('浏览器不允许保存口令。'); return; }
    el('qbAdminKey').value = ''; el('qbAdmin').hidden = true; note('已启用。有本机成绩时会出现「同步到全站」按钮。'); draw();
  });
  el('qbAdminOff').addEventListener('click', () => { try { localStorage.removeItem(ADMIN); } catch { /* 无需处理 */ } el('qbAdmin').hidden = true; note('已停用。'); draw(); });
  window.GouziSelf = { record, target };
  Promise.all([S.loadData(), fetch('/data/evals/self.json').then((r) => r.ok ? r.json() : { runs: [] }).catch(() => ({ runs: [] }))]).then(([data, self]) => {
    models = data.models; site = self.runs || [];
    el('qbTargets').innerHTML = models.map((m) => `<option value="${esc(m.openrouterId)}">${esc(m.name)}</option>`).join('');
    const last = read().at(-1); if (last && !el('qbTarget').value) el('qbTarget').value = last.model;
    draw();
  }).catch(() => { el('qbSelfBody').innerHTML = '<p class="qb-catnote">模型目录读取失败，成绩暂时无法记录，请刷新重试。</p>'; });
})();
