/** 测评题库页：出题、自动运行、判分、沙箱预览。成绩只保存在本机。 */
(() => {
  'use strict';
  const S = window.GouziShell, B = window.GouziBankMax, X = window.GouziBankExtra, api = window.GouziModelApi;
  if (!S || !B || document.body.dataset.page !== 'questions') return;
  const { esc } = S, el = (id) => document.getElementById(id), HIST = 'gouzikit-bank-v1';
  const store = { get() { try { const v = JSON.parse(localStorage.getItem(HIST)); return Array.isArray(v) ? v : []; } catch { return []; } }, set(v) { try { localStorage.setItem(HIST, JSON.stringify(v)); } catch { /* 隐私模式下不保存 */ } } };
  const mark = (checks) => `<ul class="qb-checks">${checks.map(([n, ok]) => `<li class="${ok ? 'ok' : 'bad'}">${ok ? '✓' : '✗'} ${esc(n)}</li>`).join('')}</ul>`;
  const copy = async (text, btn) => { const was = btn.textContent; try { await navigator.clipboard.writeText(text); btn.textContent = '已复制'; } catch { btn.textContent = '请手动选中复制'; } setTimeout(() => { btn.textContent = was; }, 1600); };

  /* ---------- 沙箱：独立来源、禁止联网 ---------- */
  const frame = (host, cls) => new Promise((ok, no) => {
    const f = document.createElement('iframe'), timer = setTimeout(() => { removeEventListener('message', hear); no(new Error('沙箱没有响应')); }, 8000);
    const hear = (e) => { if (e.source === f.contentWindow && e.data?.kind === 'ready') { clearTimeout(timer); removeEventListener('message', hear); ok(f); } };
    addEventListener('message', hear);
    f.setAttribute('sandbox', 'allow-scripts allow-pointer-lock'); f.title = '沙箱预览'; f.className = cls || ''; f.src = '/sandbox/'; host.append(f);
  });
  let serial = 0;
  async function runCode(task, reply) {
    const f = await frame(document.body, 'qb-sand'), id = ++serial;
    try {
      return await new Promise((ok) => {
        const timer = setTimeout(() => done(null), 7000);
        const done = (r) => { clearTimeout(timer); removeEventListener('message', hear); ok(r); };
        const hear = (e) => { if (e.source === f.contentWindow && e.data?.kind === 'result' && e.data.id === id) done(Array.isArray(e.data.results) ? e.data.results.map((r) => { try { return r?.ok ? JSON.parse(r.json) : undefined; } catch { return undefined; } }) : null); };
        addEventListener('message', hear);
        f.contentWindow.postMessage({ kind: 'code', id, fn: task.fn, source: task.source(reply), cases: task.cases.map((c) => c.args) }, '*');
      });
    } finally { f.remove(); }
  }
  const grade = async (task, reply) => task.cases ? task.grade(reply, await runCode(task, reply)) : task.grade(reply);

  /* ---------- 自动测试 ---------- */
  let suite = 'quick', active = null, last = null;
  const SUITE_NOTE = { quick: '每类 1 题，看接口今天是否正常', standard: '每类 2 题，至少 1 道困难题', hard: '只考困难题，比较强模型用这套', max: '步骤最长的 10 题，给最强的模型用', full: '全部文字题各 1 题，耗时较长', vision: '模型需支持图片输入', long: '每题约 5 千到 2.8 万字，输入费用最高', chat: '每题连续聊 5 到 11 轮，约 44 次请求', tools: '每题最多操作 16 次，约 40 次请求' };
  // 长文本只显示开头，复制和发送仍用全文
  const brief = (text) => text.length > 3000 ? `${text.slice(0, 500)}\n\n……（全文 ${text.length.toLocaleString('zh-CN')} 字，复制得到全文）……\n\n${text.slice(-400)}` : text;
  const picture = (t) => t.image ? `<img class="qb-pic" src="data:image/png;base64,${t.image}" alt="${esc(t.title)}的题图" loading="lazy">` : '';
  function suites() {
    el('qbSuites').innerHTML = Object.entries(B.SUITES).map(([k, [name, n]]) => `<button type="button" role="radio" aria-checked="${k === suite}" tabindex="${k === suite ? 0 : -1}" data-suite="${k}"><strong>${name} · ${n} 题</strong><small>${SUITE_NOTE[k]}</small></button>`).join('');
  }
  const note = (text, bad) => { el('qbNote').textContent = text; el('qbNote').className = bad ? 'bad' : ''; };
  async function run() {
    const base = el('qbBase').value.trim(), key = el('qbKey').value.trim(), model = el('qbModel').value.trim();
    for (const [v, id, msg] of [[base, 'qbBase', '请填写接口地址。'], [key, 'qbKey', '请填写 API Key。'], [model, 'qbModel', '请填写模型 ID。']]) if (!v) { note(msg, true); el(id).focus(); return; }
    if (!window.GouziRelayPolicy.modelId(model)) { note('模型 ID 含有无法识别的字符。', true); return; }
    if (key.length >= 8 && (base.includes(key) || model.includes(key))) { note('请不要把密钥填进接口地址或模型名。', true); return; }
    const proto = /anthropic\.com/i.test(base) ? 'anthropic' : 'openai-chat';
    try { api.endpoint(base, proto); } catch (e) { note(e.message, true); return; }
    el('qbKey').value = '';
    let relayable = false; try { relayable = !!api.relayFor(base, proto); } catch { /* 本机地址只能直连 */ }
    const conf = { base, model, proto, auto: true, relay: false, autoRoute: relayable && !el('qbDirect').checked, effort: 'default', autoEffort: false, settled: false };
    active = new AbortController(); const signal = active.signal;
    const job = { at: new Date().toISOString(), model, suite, items: B.paper(suite).map((p) => ({ ...p, task: B.task(p.id, p.variant), state: 'wait' })) };
    last = job; lock(true); el('qbReport').hidden = false; draw(job); el('qbReport').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    let fatal = null;
    const one = async (item) => {
      if (signal.aborted || fatal) return;
      item.state = 'run'; draw(job);
      try {
        const send = (prompt, session) => api.ask(conf, { key, prompt, session, image: item.task.image, signal, ...(item.task.level === 4 ? { limit: 32768, timeout: 900000, idle: 240000 } : {}), onWait: () => note('接口限流，15 秒后继续。') });
        if (item.task.session) await converse(item, send, () => draw(job));
        else { const r = await send(item.task.prompt); item.reply = r.text; item.ms = r.latencyMs; item.tokens = r.tokens; item.result = await grade(item.task, r.text); }
        item.state = 'done';
      } catch (e) {
        item.state = signal.aborted ? 'wait' : 'fail'; item.error = e.message;
        // 第一题就被拒绝时停止，避免带着错误配置继续计费
        if (!conf.settled && !signal.aborted) fatal = e;
      }
      if (active && !fatal) note(`已完成 ${job.items.filter((i) => i.state === 'done' || i.state === 'fail').length} / ${job.items.length} 题 · ${conf.relay ? 'GouziKit 转发' : '浏览器直连'}`);
      draw(job);
    };
    const queue = [...job.items];
    await one(queue.shift());
    await Promise.all([0, 1].map(async () => { while (queue.length && !signal.aborted && !fatal) await one(queue.shift()); }));
    const stopped = signal.aborted; active = null; lock(false);
    const done = job.items.filter((i) => i.state === 'done').length, failed = job.items.filter((i) => i.state === 'fail').length;
    if (fatal) { note(fatal.message + (suite === 'vision' && [400, 404, 415, 422].includes(fatal.status) ? '该模型或接口也可能不支持图片。' : ''), true); if (!done) { el('qbReport').hidden = true; return; } } else note(stopped ? '已停止。已发出的请求仍可能计费。' : failed ? `完成，${failed} 题请求失败，未计入成绩。` : '测试完成。', stopped || failed > 0);
    draw(job);
    const kept = done && window.GouziSelf?.record(job.items.filter((i) => i.state === 'done').map((i) => ({ id: i.id, cat: i.task.cat, level: i.task.level, ok: i.result.ok ? 1 : 0 })), { at: job.at, model });
    if (kept) el('qbSelfNote').textContent = `这次的 ${done} 题已记到 ${kept.name}。`;
    else if (done && window.GouziSelf) el('qbSelfNote').textContent = '这次成绩没有计入：请先在上面选好对应的模型，再测一次。';
    if (!stopped && done === job.items.length) { const list = store.get().filter((h) => h.at !== job.at); list.unshift({ at: job.at, model, suite, pass: passed(job), total: done }); store.set(list.slice(0, 30)); }
  }
  /** 逐轮对话：模型每答一次，由题目决定下一句，直到结束。 */
  async function converse(item, send, step) {
    item.replies = []; item.ms = 0; item.tokens = null;
    for (let messages; (messages = B.transcript(item.id, item.variant, item.replies)) && messages.length < item.task.max * 2;) {
      const r = await send(messages, { id: item.id, variant: item.variant });
      item.replies.push(r.text.slice(0, B.MAX_REPLY)); item.ms += r.latencyMs; if (r.tokens !== null) item.tokens = (item.tokens || 0) + r.tokens; step();
    }
    item.result = item.task.grade(item.replies);
  }
  const dialogue = (t, replies) => `<ol class="qb-talk">${replies.map((a, i) => `<li><b>${i && t.cat === 'tools' ? '工具' : '用户'}</b><pre>${esc(i ? t.next(replies.slice(0, i)) : t.prompt)}</pre><b>模型</b><pre>${esc(a)}</pre></li>`).join('')}</ol>`;
  const passed = (job) => job.items.filter((i) => i.result?.ok).length;
  function lock(on) { el('qbStart').disabled = on; el('qbStop').hidden = !on; for (const id of ['qbBase', 'qbKey', 'qbModel', 'qbDirect']) el(id).disabled = on; el('qbSuites').querySelectorAll('button').forEach((b) => { b.disabled = on; }); }
  // 分难度显示，避免基础题全对时把总分看高
  const levels = (job) => Object.entries(B.LEVELS).map(([k, name]) => { const l = job.items.filter((i) => i.task.level === Number(k) && i.state === 'done'); return l.length ? `${name} ${l.filter((i) => i.result.ok).length} / ${l.length}` : ''; }).filter(Boolean).join(' · ');
  const cats = (job) => Object.entries(B.CATS).map(([id, name]) => { const l = job.items.filter((i) => i.task.cat === id && i.state === 'done'); return { id, name, n: l.length, ok: l.filter((i) => i.result.ok).length }; }).filter((c) => job.items.some((i) => i.task.cat === c.id));
  const trend = (l) => `<span class="ex-spark" role="img" aria-label="最近几次通过率：${l.map((h) => Math.round(h.pass / (h.total || 1) * 100) + '%').join('、')}">${l.map((h) => `<i style="height:${Math.max(8, h.pass / (h.total || 1) * 100)}%"></i>`).join('')}</span>`;
  function draw(job) {
    const done = job.items.filter((i) => i.state === 'done').length, open = new Set([...el('qbReport').querySelectorAll('details[open]')].map((d) => d.dataset.i)), before = store.get().filter((h) => h.model === job.model && h.suite === job.suite && h.at !== job.at);
    const icon = { wait: ['·', 'wait'], run: ['…', 'wait'], fail: ['!', 'bad'] };
    el('qbReport').innerHTML = `<div class="qb-sum"><div class="qb-total"><b>${passed(job)}<small> / ${done} 题通过</small></b><p>${esc(job.model)} · ${B.SUITES[job.suite][0]}</p><p>${levels(job)}</p>${before.length ? `<p>上次 ${before[0].pass} / ${before[0].total}（${esc(before[0].at.slice(0, 10))}），共测过 ${before.length} 次${trend([...before.slice(0, 7).reverse(), { pass: passed(job), total: done }])}</p>` : ''}</div>
      <ul class="qb-bars">${cats(job).map((c) => `<li><span>${c.name}</span><i><b style="width:${c.n ? (c.ok / c.n) * 100 : 0}%"></b></i><span>${c.n ? `${c.ok} / ${c.n}` : '—'}</span></li>`).join('')}</ul></div>
      <ul class="qb-rows">${job.items.map((i, k) => { const [t, c] = i.state === 'done' ? (i.result.ok ? ['✓', 'ok'] : ['✗', 'bad']) : icon[i.state]; return `<li><details data-i="${k}" ${open.has(String(k)) ? 'open' : ''}><summary><b class="${c}">${t}</b><span>${esc(i.task.title)} <em>${B.LEVELS[i.task.level]}</em></span><small>${i.state === 'done' ? `${i.result.passed} / ${i.result.total} 项${i.ms ? ` · ${(i.ms / 1000).toFixed(1)} 秒` : ''}` : { wait: '等待', run: i.replies ? `第 ${i.replies.length + 1} 轮` : '作答中', fail: '请求失败' }[i.state]}</small></summary><div>
        ${i.error ? `<p class="bad">${esc(i.error)}</p>` : ''}${i.result ? mark(i.result.checks) : ''}${i.task.session ? `<h4>对话</h4>${dialogue(i.task, i.replies || [])}` : `<h4>题目</h4>${picture(i.task)}<pre>${esc(brief(i.task.prompt))}</pre>`}<h4>参考答案</h4><pre>${esc(i.task.explain || i.task.answer)}</pre>${i.reply ? `<h4>模型回答</h4><pre>${esc(i.reply)}</pre>` : ''}</div></details></li>`; }).join('')}</ul>
      ${active || !done ? '' : '<div class="qb-go"><button type="button" class="md-btn primary sm" id="qbShare">分享结果</button><button type="button" class="md-btn sm" id="qbExport">导出 JSON</button><span>题量小，相差一两题属于正常波动。</span></div>'}`;
    el('qbShare')?.addEventListener('click', () => window.GouziPoster?.open({ filename: 'bank', badge: 'GouziKit 测评题库', title: `${job.model} · 通过 ${passed(job)} / ${done} 题`, subtitle: `${B.SUITES[job.suite][0]}测试，题目数字随机生成，结果仅供参考`,
      kpis: [{ label: '通过', value: `${passed(job)} / ${done}`, accent: true }, { label: '题量', value: B.SUITES[job.suite][0] }, { label: '日期', value: job.at.slice(0, 10) }],
      rows: cats(job).filter((c) => c.n).map((c, n) => ({ rank: '0' + (n + 1), label: c.name, sub: `${c.n} 题`, pct: Math.max(3, (c.ok / c.n) * 100), value: `${c.ok} / ${c.n}` })), footerNote: 'GouziKit · https://gouzikit.com/questions/' }));
    el('qbExport')?.addEventListener('click', () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ schema: 'gouzikit-bank/1', at: job.at, model: job.model, suite: job.suite, items: job.items.map((i) => ({ id: i.id, variant: i.variant, state: i.state, prompt: i.task.prompt, answer: i.task.answer, reply: i.reply, replies: i.replies, checks: i.result?.checks, ms: i.ms, tokens: i.tokens })) }, null, 2)], { type: 'application/json' }));
      a.download = `gouzikit-bank-${job.at.slice(0, 16).replace(/[:T]/g, '-')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }

  /* ---------- 题目列表 ---------- */
  const variant = new Map(B.tasks.map((t) => [t.id, Math.floor(Math.random() * B.VARIANTS)]));
  const NOTES = { all: '点「换一组」更换数字和条件。复制题目发给模型，再把回答粘贴回来判分。', chat: '在同一个对话里逐轮发送。模型每答一次，粘贴回来，页面给出下一句。', tools: '模型每次发一条指令，由页面模拟执行并返回结果。用文字约定指令，不走接口自带的工具调用。', vision: '手动测时，把图片和题目一起发给模型。图片由程序生成，每组都不同。', long: '考长材料里的查找、汇总和更正。复制题目得到全文，输入量较大，请留意费用。', works: '让模型写出作品，粘贴到沙箱里运行，再按检查点打分。标着「可变」的题能换参数，并附标准答案。适合比较两个模型的动手能力。', classic: '这些题已公开多年，新模型可能背过答案。答错值得留意，答对不能说明什么。' };
  let cat = 'all', query = '';
  function tabs() {
    const n = (c) => B.tasks.filter((t) => t.cat === c).length;
    el('qbCats').innerHTML = [['all', '自动判分', B.tasks.length], ...Object.entries(B.CATS).map(([k, v]) => [k, v, n(k)]), ['works', '网页作品', X.WORKS.length], ['classic', '经典题', X.CLASSICS.length]].map(([k, v, c]) => `<button type="button" role="tab" class="scope-btn ${k === cat ? 'is-active' : ''}" aria-selected="${k === cat}" data-cat="${k}">${v} ${c}</button>`).join('');
    el('qbCatNote').textContent = NOTES[cat] || NOTES.all;
  }
  // 手动测多轮题：一轮一轮复制、粘贴
  const manual = new Map();
  const chatCard = (t) => { const a = manual.get(t.id) || [], q = a.length ? t.next(a) : t.prompt, over = q === null, r = over ? t.grade(a) : null; return `<article class="qb-card" id="q-${t.id}" data-task="${t.id}"><header><h3>${esc(t.title)}</h3><small>${B.LEVELS[t.level]} · ${B.CATS[t.cat]}</small></header><p>${esc(t.tests)}</p>
    ${over ? `<div class="qb-out" role="status"><strong class="${r.ok ? 'ok' : 'bad'}">${r.ok ? '通过' : '未通过'} · ${r.passed} / ${r.total} 项</strong>${mark(r.checks)}参考答案：${esc(t.answer)}</div>` : `<small class="qb-round">第 ${a.length + 1} 轮，最多 ${t.max} 轮</small><pre>${esc(q)}</pre>`}
    <div class="qb-acts">${over ? '' : '<button type="button" class="md-btn primary sm" data-act="copy">复制这一轮</button>'}${a.length ? '<button type="button" class="md-btn sm" data-act="reset">重新开始</button>' : ''}<button type="button" class="md-btn sm" data-act="next">换一组</button></div>
    ${over ? '' : `<details ${a.length ? 'open' : ''}><summary>粘贴回答，进入下一轮</summary><textarea aria-label="模型回答" placeholder="粘贴模型这一轮的完整回答"></textarea><button type="button" class="md-btn sm" data-act="turn">下一轮</button><div class="qb-out" role="status"></div></details>`}</article>`; };
  const card = (meta) => { const t = B.task(meta.id, variant.get(meta.id)); if (t.session) return chatCard(t); return `<article class="qb-card" id="q-${t.id}" data-task="${t.id}"><header><h3>${esc(t.title)}</h3><small>${B.LEVELS[t.level]} · ${B.CATS[t.cat]}</small></header><p>${esc(t.tests)}</p>${picture(t)}<pre>${esc(brief(t.prompt))}</pre>
    <div class="qb-acts"><button type="button" class="md-btn primary sm" data-act="copy">复制题目</button>${t.image ? '<button type="button" class="md-btn sm" data-act="image">下载图片</button>' : ''}<button type="button" class="md-btn sm" data-act="next">换一组</button></div>
    <details><summary>粘贴回答判分</summary><textarea aria-label="模型回答" placeholder="粘贴模型的完整回答"></textarea><button type="button" class="md-btn sm" data-act="grade">判分</button><div class="qb-out" role="status"></div></details></article>`; };
  const work = ({ id }) => { const w = X.work(id, variant.get(id) || 0); return `<article class="qb-card" id="q-${w.id}" data-work="${w.id}"><header><h3>${esc(w.title)}</h3><small>${esc(w.kind)}</small></header><pre>${esc(w.prompt)}</pre><div class="qb-acts"><button type="button" class="md-btn primary sm" data-act="copy">复制题目</button>${w.size ? '<button type="button" class="md-btn sm" data-act="next">换一组</button>' : ''}<button type="button" class="md-btn sm" data-act="stage">运行并打分</button></div>${w.source ? `<p class="qb-source">改编自 <a href="${w.source.url}" target="_blank" rel="noopener noreferrer">${esc(w.source.name)}</a></p>` : ''}</article>`; };
  const classic = (q) => `<article class="qb-card" id="q-${q.id}" data-classic="${q.id}"><header><h3>${esc(q.title)}</h3><small>${esc(q.diff)}</small></header><pre>${esc(q.prompt)}</pre><div class="qb-acts"><button type="button" class="md-btn primary sm" data-act="copy">复制题目</button></div>
    <details><summary>看答案与判分</summary><p>${esc(q.answer)}</p><p>常见错误：${esc(q.pitfall)}</p><textarea aria-label="模型回答" placeholder="粘贴模型的完整回答"></textarea><button type="button" class="md-btn sm" data-act="grade">粗略判分</button><div class="qb-out" role="status"></div></details></article>`;
  function list() {
    const q = query.trim().toLowerCase(), hit = (...s) => !q || s.join(' ').toLowerCase().includes(q);
    el('qbLevels').hidden = ['works', 'classic'].includes(cat);
    el('qbLevels').innerHTML = [['0', '全部难度'], ...Object.entries(B.LEVELS)].map(([k, n]) => `<button type="button" class="scope-btn ${Number(k) === level ? 'is-active' : ''}" aria-pressed="${Number(k) === level}" data-level="${k}">${n}</button>`).join('');
    const html = cat === 'works' ? X.WORKS.filter((w) => hit(w.title, w.kind, X.work(w.id).prompt)).map(work) : cat === 'classic' ? X.CLASSICS.filter((c) => hit(c.title, c.tag, c.prompt)).map(classic) : B.tasks.filter((t) => (cat === 'all' || t.cat === cat) && (!level || t.level === level) && hit(t.title, t.tests, B.CATS[t.cat], B.LEVELS[t.level])).map(card);
    el('qbList').innerHTML = html.join('') || '<p class="qb-catnote">没有找到匹配的题目。</p>';
  }
  let level = 0;
  el('qbLevels').addEventListener('click', (e) => { const b = e.target.closest('[data-level]'); if (!b) return; level = Number(b.dataset.level); list(); el('qbLevels').querySelector('.is-active').focus(); });
  window.GouziPresets?.mount(el('qbPresets'), { esc, get: () => ({ base: el('qbBase').value.trim(), model: el('qbModel').value.trim(), key: el('qbKey').value.trim() }), set: (x) => { if (active) return; el('qbBase').value = x.base; el('qbModel').value = x.model; el('qbKey').focus(); } });
  const choose = (c) => { cat = c; tabs(); list(); };
  // 手动测的成绩：上面选了模型才记
  const keep = (t, ok, reply) => window.GouziSelf?.target() ? window.GouziSelf.record([{ id: t.id, cat: t.cat, level: t.level, ok }], { token: [t.id, t.variant, reply].join('|') }) : null;
  async function act(btn) {
    const box = btn.closest('.qb-card'), { task, work: w, classic: c } = box.dataset, kind = btn.dataset.act;
    const current = task ? B.task(task, variant.get(task)) : w ? X.work(w, variant.get(w) || 0) : X.CLASSICS.find((x) => x.id === c);
    const redraw = (focus) => { const t = document.createElement('template'); t.innerHTML = card({ id: task }); box.replaceWith(t.content.firstElementChild); el('q-' + task).querySelector(focus)?.focus({ preventScroll: true }); };
    if (kind === 'reset') { manual.delete(task); return redraw('[data-act=copy]'); }
    if (kind === 'turn') { const text = box.querySelector('textarea').value.trim(); if (!text) { box.querySelector('.qb-out').innerHTML = '<span class="bad">请先粘贴模型回答。</span>'; return; } const told = [...(manual.get(task) || []), text.slice(0, B.MAX_REPLY)]; manual.set(task, told); if (current.next(told) === null) keep(current, current.grade(told).ok ? 1 : 0, told.join('\n')); return redraw('[data-act=copy]'); }
    if (kind === 'copy') return copy(current.session && manual.get(task)?.length ? current.next(manual.get(task)) : current.prompt, btn);
    if (kind === 'stage') return stage(current);
    if (kind === 'image') { const a = document.createElement('a'); a.href = box.querySelector('.qb-pic').src; a.download = `gouzikit-${current.id}-${current.variant + 1}.png`; a.click(); return; }
    if (kind === 'next') { const id = task || w; manual.delete(id); variant.set(id, ((variant.get(id) || 0) + 1) % (current.size || B.VARIANTS)); const t = document.createElement('template'); t.innerHTML = (task ? card : work)({ id }); box.replaceWith(t.content.firstElementChild); el('q-' + id).querySelector('[data-act=next]').focus({ preventScroll: true }); return; }
    const out = box.querySelector('.qb-out'), reply = box.querySelector('textarea').value;
    if (!reply.trim()) { out.innerHTML = '<span class="bad">请先粘贴模型回答。</span>'; return; }
    if (c) { const ok = current.verify(reply); out.innerHTML = `<strong class="${ok ? 'ok' : 'bad'}">${ok ? '命中关键点' : '没有命中关键点'}</strong>按关键词粗略判断，请对照答案复核。`; return; }
    btn.disabled = true; out.textContent = current.cases ? '正在沙箱里运行…' : '';
    try { const r = await grade(current, reply), kept = keep(current, r.ok ? 1 : 0, reply); out.innerHTML = `<strong class="${r.ok ? 'ok' : 'bad'}">${r.ok ? '通过' : '未通过'} · ${r.passed} / ${r.total} 项</strong>${mark(r.checks)}参考答案：${esc(current.explain || current.answer)}${kept ? `<p>已记到 ${esc(kept.name)}。</p>` : ''}`; } catch (e) { out.innerHTML = `<span class="bad">${esc(e.message)}，请重试。</span>`; }
    btn.disabled = false;
  }

  /* ---------- 作品预览 ---------- */
  let staged = null;
  function stage(w) {
    staged = w; el('qbStageTitle').textContent = w.title; el('qbStageCode').value = ''; el('qbStageFrame').replaceChildren();
    el('qbStageChecks').innerHTML = `<legend>检查点 <span id="qbStageScore">0 / ${w.checks.length}</span></legend>${w.checks.map((c) => `<label><input type="checkbox">${esc(c)}</label>`).join('')}${w.answer ? `<p>标准答案：${esc(w.answer)}</p>` : ''}`;
    el('qbStageSave').disabled = false; el('qbStageNote').textContent = '勾完检查点再记。';
    el('qbStage').showModal();
  }
  async function play() {
    const raw = el('qbStageCode').value, block = raw.match(/```(?:html|svg|xml)?\s*\n([\s\S]*?)```/i), body = (block ? block[1] : raw).trim();
    if (!body) { el('qbStageCode').focus(); return; }
    const html = /^<svg[\s>]/i.test(body) ? `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%}svg{display:block;width:100%;height:100%}</style>${body}` : body;
    el('qbStageFrame').replaceChildren();
    try { (await frame(el('qbStageFrame'))).contentWindow.postMessage({ kind: 'page', html }, '*'); } catch (e) { el('qbStageFrame').textContent = e.message + '，请重试。'; }
  }

  suites(); tabs();
  const from = location.hash.slice(1); if (['works', 'classic', ...Object.keys(B.CATS)].includes(from)) { choose(from); el('list').scrollIntoView(); } else { list(); if (from) el('q-' + from)?.scrollIntoView(); }
  el('qbSuites').onclick = (e) => { const b = e.target.closest('[data-suite]'); if (b && !active) { suite = b.dataset.suite; suites(); el('qbSuites').querySelector('[aria-checked=true]').focus(); } };
  el('qbSuites').onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], k = Object.keys(B.SUITES); if (!d || active) return; e.preventDefault(); suite = k[(k.indexOf(suite) + d + k.length) % k.length]; suites(); el('qbSuites').querySelector('[aria-checked=true]').focus(); };
  el('qbForm').onsubmit = (e) => { e.preventDefault(); if (!active) run(); };
  el('qbStop').onclick = () => active?.abort();
  el('qbCats').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (b) choose(b.dataset.cat); };
  el('qbSearch').oninput = (e) => { query = e.target.value; list(); };
  el('qbList').onclick = (e) => { const b = e.target.closest('[data-act]'); if (b) act(b); };
  el('qbStageSave').onclick = () => {
    const note = el('qbStageNote'); if (!staged) return;
    if (!el('qbStageCode').value.trim()) { note.textContent = '请先粘贴并运行作品。'; return; }
    if (!window.GouziSelf?.target()) { note.textContent = '请先关闭窗口，在「我的自测」里选好模型。'; return; }
    const got = el('qbStageChecks').querySelectorAll(':checked').length, kept = window.GouziSelf.record([{ id: 'work-' + staged.id, cat: 'works', level: 2, ok: got / staged.checks.length }], { token: 'work|' + staged.id + '|' + el('qbStageCode').value });
    note.textContent = kept ? `已记到 ${kept.name}：${got} / ${staged.checks.length}。` : '没有记上，请重试。'; if (kept) el('qbStageSave').disabled = true;
  };
  el('qbStageRun').onclick = play; el('qbStageClose').onclick = () => el('qbStage').close();
  el('qbStage').addEventListener('close', () => { el('qbStageFrame').replaceChildren(); staged = null; });
  el('qbStageChecks').onchange = () => { if (staged) el('qbStageScore').textContent = `${el('qbStageChecks').querySelectorAll(':checked').length} / ${staged.checks.length}`; };
  addEventListener('beforeunload', (e) => { if (active) e.preventDefault(); });
})();
