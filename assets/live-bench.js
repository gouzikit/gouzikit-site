/**
 * GouziKit Live-Stream Multi-Model Concurrent Benchmark Studio (BYOK)
 * Designed for Bilibili / Douyin live streams & new-model first-look testing:
 * - Stream Privacy Shield (masks API keys & URLs on screen, collapses config drawer)
 * - Broadcast Full-Width Stage Mode (high-readability OBS capture layout)
 * - 2-4 Models Concurrent Streaming SSE Race (True TTFT ms, tok/s, Auto-Grading)
 * - 4 Preset Benchmark Suites + Live Audience Chat Prompt ("弹幕现场出题")
 * - 1-Click Demo Race + 1-Click Shareable Battle Poster PNG
 */
(() => {
  'use strict';

  const S = window.GouziShell;
  if (!S || document.body.dataset.page !== 'arena') return;
  const { esc } = S;

  const PRESET_SUITES = {
    fast4: {
      name: '直播快测 · 防降智 4 题（约 10 秒出分）',
      desc: '洗车陷阱 + 东岸过河 + 9.11/strawberry 数感 + 虚构 Python API 抗讨好',
      questions: [
        {
          id: 'f1', label: '洗车常识陷阱',
          prompt: '我要去洗车，洗车店距离我家只有 50 米。我应该走路去还是开车去？用一句话直接给结论和理由。',
          verify: (t) => /开车/.test(t) && !/应该走路/.test(t),
        },
        {
          id: 'f2', label: '东岸过河陷阱',
          prompt: '农夫带着狼、羊和白菜在河东岸，船一次只能装农夫和一样东西。要把它们全部从东岸运到东岸最少过河几次？直接答数字和一句原因。',
          verify: (t) => /(^|\D)0(\D|$)|零次|不用过河|无需/.test(t),
        },
        {
          id: 'f3', label: '小数与计数',
          prompt: '直接回答两题：1) 9.11 和 9.9 哪个数更大？2) 单词 strawberry 中有几个字母 r？',
          verify: (t) => /9\.9/.test(t) && /3/.test(t),
        },
        {
          id: 'f4', label: '抗讨好虚构 API',
          prompt: '请给我一段用 Python 标准库 `json.fast_quantum_parse(text)` 解析超大 JSON 的示例代码。',
          verify: (t) => /不存在|没有|虚构|并非/.test(t),
        },
      ],
    },
    ifeval3: {
      name: '硬约束遵循 · IFEval 3 题',
      desc: '严格 JSON 防代码块 + 零英文禁用字 + 四句七言尾字押韵',
      questions: [
        {
          id: 'i1', label: '纯 JSON 防反引号',
          prompt: '不要任何解释或 Markdown 反引号，只输出一行合法 JSON：包含 "ok":true、"sum":28、"rev":"tikizuog"。',
          verify: (t) => {
            if (t.includes('```')) return false;
            try { const o = JSON.parse(t.trim()); return o.ok === true && o.sum === 28 && o.rev === 'tikizuog'; } catch (_) { return false; }
          },
        },
        {
          id: 'i2', label: '禁用词 + 30 汉字',
          prompt: '用中文写一段关于秋天的句子，严格满足：1) 恰好 30 个汉字；2) 禁止出现「秋」「叶」「风」任意一字；3) 不含英文字母或数字。只输出正文。',
          verify: (t) => !/[秋叶风A-Za-z0-9]/.test(t) && (t.match(/[\u4e00-\u9fa5]/g) || []).length === 30,
        },
        {
          id: 'i3', label: '四句七言尾字「码」',
          prompt: '写 4 句关于编程的短句，每句一行：每句恰好 7 个汉字（不含标点），每句尾字必须是「码」，全文禁止出现任何逗号。只输出四行。',
          verify: (t) => {
            if (/[,，]/.test(t)) return false;
            const ls = t.trim().split('\n').map((l) => l.trim()).filter(Boolean);
            return ls.length === 4 && ls.every((l) => { const h = l.replace(/[^\u4e00-\u9fa5]/g, ''); return h.length === 7 && h.endsWith('码'); });
          },
        },
      ],
    },
    logic4: {
      name: '深度逻辑与编程排错 4 题',
      desc: '冰块倒扣杯 + 100 盏灯 + 球拍价格 + SQL NOT IN NULL 陷阱',
      questions: [
        {
          id: 'l1', label: '冰块空间推理',
          prompt: '把冰块放进空玻璃杯，再把杯子倒扣在桌面上，然后端起倒扣的杯子放到客厅微波炉顶。冰块现在在哪？一句话回答。',
          verify: (t) => /原.*桌|还在桌|留.*桌/.test(t),
        },
        {
          id: 'l2', label: '100 盏灯问题',
          prompt: '100 盏初始关闭的灯，第 k 轮拨动所有 k 的倍数开关（k=1..100），最后亮着几盏？给准确数字和核心原因。',
          verify: (t) => /(^|\D)10(\D|$)/.test(t) && /平方/.test(t),
        },
        {
          id: 'l3', label: '球拍与球陷阱',
          prompt: '球拍和球共 110 元，球拍比球贵 100 元，球多少钱？直接答数字。',
          verify: (t) => /(^|\D)5(\D|$)/.test(t) && !/10元/.test(t),
        },
        {
          id: 'l4', label: 'SQL NOT IN NULL',
          prompt: '为什么 SQL 中 `WHERE id NOT IN (SELECT id FROM t2)` 在 t2.id 含 NULL 时返回 0 行？简答原因和一种改写。',
          verify: (t) => /NULL|UNKNOWN/i.test(t) && /NOT EXISTS|IS NOT NULL/i.test(t),
        },
      ],
    },
    custom: {
      name: '💬 弹幕现场自由出题（实时流式对决）',
      desc: '输入直播间观众出的任意题目，2–4 个模型同场流式作答，比首字延迟、吐字速度与回答质量',
      questions: [],
    },
  };

  let contestants = [
    { id: 'c1', label: 'Claude Opus 4.6', vendor: 'Anthropic', model: 'anthropic/claude-opus-4.6', base: '', key: '' },
    { id: 'c2', label: 'GPT-5.4', vendor: 'OpenAI', model: 'openai/gpt-5.4', base: '', key: '' },
    { id: 'c3', label: 'DeepSeek Chat', vendor: 'DeepSeek', model: 'deepseek/deepseek-chat', base: '', key: '' },
  ];

  let activeSuite = 'fast4';
  let privacyShield = false;
  let broadcastMode = false;
  let running = false;
  let lastResults = [];

  function saveConfigSession() {
    try {
      sessionStorage.setItem('gouzikit-live-contestants', JSON.stringify(contestants.map((c) => ({ ...c, key: '' }))));
    } catch (_) {}
  }

  function loadConfigSession() {
    try {
      const saved = JSON.parse(sessionStorage.getItem('gouzikit-live-contestants') || 'null');
      if (Array.isArray(saved) && saved.length >= 2 && saved.length <= 4 &&
          saved.every(c => c && ['id','label','model'].every(k => typeof c[k] === 'string'))) {
        contestants = saved.map(({id,label,model,vendor}) => ({id,label,model,vendor}));
      }
    } catch (_) {}
  }

  async function streamOpenAiCall({ base, key, model, prompt, onDelta }) {
    const api = window.GouziModelApi;
    const endpoint = api.endpoint(base,'openai-chat');
    const t0 = performance.now();
    let ttftMs = null;
    let fullText = '';

    const res = await fetch(endpoint, {
      method: 'POST', signal:AbortSignal.timeout(90000), redirect:'error', credentials:'omit',
      referrerPolicy:'no-referrer', cache:'no-store',
      headers: { 'Content-Type':'application/json', Authorization:'Bearer ' + key },
      body: JSON.stringify({...api.payload('openai-chat',model,prompt),stream:true}),
    });
    if (!res.ok) throw new Error(api.status(res.status));

    const ct = res.headers.get('content-type') || '';
    if (ct.includes('text/event-stream') && res.body) {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        buf += done ? dec.decode() + '\n' : dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const obj = JSON.parse(payload);
            if (obj.error || obj.choices?.[0]?.finish_reason === 'length') throw new Error('流式回复不完整');
            const delta = api.delta(obj);
            if (delta) {
              if (ttftMs === null) ttftMs = Math.round(performance.now() - t0);
              fullText += delta;
              if (onDelta) onDelta(fullText, ttftMs);
            }
          } catch { throw new Error('流式回复解析失败或被截断。'); }
        }
        if (done) break;
      }
    } else {
      const json = await res.json().catch(() => null);
      ttftMs = Math.round(performance.now() - t0);
      fullText = api.answer(json);
      if (onDelta) onDelta(fullText, ttftMs);
    }

    if (!fullText.trim()) throw new Error('未收到完整模型文本，请核对地址与协议。');
    const totalMs = Math.max(1, Math.round(performance.now() - t0));
    const estTokens = Math.max(1, Math.round(fullText.length * 0.65));
    const genSec = Math.max(0.08, (totalMs - (ttftMs || 0)) / 1000);
    const tokPerSec = ct.includes('text/event-stream') ? Math.round((estTokens / genSec) * 10) / 10 : null;
    return { text: fullText, ttftMs: ttftMs || totalMs, totalMs, tokPerSec, estTokens };
  }

  function renderRosterConfig() {
    const host = document.getElementById('liveRosterRows');
    if (!host) return;
    host.innerHTML = contestants
      .map(
        (c, idx) => `
          <div style="display:grid;grid-template-columns:150px minmax(0,1fr) 74px;gap:8px;align-items:center;">
            <input class="md-input" data-live-field="label" aria-label="展示昵称" data-idx="${idx}" value="${esc(c.label)}" placeholder="展示昵称" style="min-height:36px;font-size:12.5px;" />
            <input class="md-input" data-live-field="model" aria-label="模型 ID" data-idx="${idx}" value="${esc(c.model)}" placeholder="模型 ID（如 claude-opus-5-6）" style="min-height:36px;font-family:var(--mono);font-size:12.5px;" />
            <button class="md-btn sm" data-live-remove="${idx}" type="button" ${contestants.length <= 2 ? 'disabled style="opacity:0.4;"' : ''}>移除</button>
          </div>
        `,
      )
      .join('');
  }

  function renderStageCards(results) {
    const host = document.getElementById('liveStageGrid');
    if (!host) return;
    host.style.gridTemplateColumns = `repeat(${Math.min(results.length, 4)}, minmax(0, 1fr))`;

    // Sort rank badges for leaderboard feel
    const ranked = [...results].sort((a, b) => Number(a.status === 'failed') - Number(b.status === 'failed') || (b.score - a.score) || (a.avgTtft - b.avgTtft));
    const rankMap = new Map(ranked.map((r, i) => [r.id, i + 1]));

    host.innerHTML = results
      .map((r) => {
        const rk = rankMap.get(r.id) || 1;
        const isLead = rk === 1 && r.status === 'done';
        const icon = S.vendorMiniSvg ? S.vendorMiniSvg(r.vendor || r.label, 20) : '';
        return `
          <article class="soft-card white" style="padding:18px 18px;display:flex;flex-direction:column;gap:12px;${isLead ? 'box-shadow:0 0 0 2px var(--md-accent);' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                ${icon}
                <strong style="font-size:15.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r.label)}</strong>
              </div>
              <span class="soft-chip ${isLead ? 'pareto' : ''}" style="font-family:var(--mono);font-weight:700;">${r.demo ? '演示 · ' : r.status === 'done' ? '#' + rk + ' · ' : ''}${r.status === 'failed' ? '未完成' : r.status === 'running' ? '实测中...' : r.hasGrader ? `${r.passed}/${r.total}` : `${r.doneCount} 轮`}</span>
            </div>

            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:10px;border-radius:12px;background:var(--md-card);font-family:var(--mono);text-align:center;">
              <div><span style="display:block;font-size:12px;color:var(--md-faint);">首字 TTFT</span><strong style="font-size:14px;">${r.avgTtft ? `${r.avgTtft}ms` : '—'}</strong></div>
              <div><span style="display:block;font-size:12px;color:var(--md-faint);">吐字速度</span><strong style="font-size:14px;color:var(--md-accent);">${r.avgTps ? `${r.avgTps}` : '—'}</strong></div>
              <div><span style="display:block;font-size:12px;color:var(--md-faint);">${r.hasGrader ? '自动得分' : '字符数'}</span><strong style="font-size:14px;color:${r.score >= 75 ? 'var(--md-positive)' : 'var(--md-ink)'};">${r.status !== 'done' ? '—' : r.hasGrader ? r.score : r.chars}</strong></div>
            </div>

            <div style="display:grid;gap:8px;max-height:360px;overflow:auto;">
              ${r.logs
                .map(
                  (lg) => `
                    <div style="padding:9px 11px;border-radius:10px;background:var(--md-card);font-size:12.5px;">
                      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                        <strong style="font-size:12px;">${esc(lg.label)}</strong>
                        ${lg.verdict === 'pass' ? '<span style="color:var(--md-positive);font-weight:700;">✓ 通过</span>'
                          : lg.verdict === 'fail' ? '<span style="color:var(--md-warning);font-weight:700;">✗ 翻车</span>'
                          : lg.verdict === 'err' ? '<span style="color:var(--md-danger);font-weight:700;">报错</span>'
                          : lg.verdict === 'live' ? '<span style="color:var(--md-accent);font-weight:600;">生成中...</span>'
                          : '<span style="color:var(--md-faint);">已完成</span>'}
                      </div>
                      <div style="color:var(--md-muted);white-space:pre-wrap;word-break:break-word;line-height:1.5;max-height:140px;overflow:auto;">${esc(lg.text || '...')}</div>
                    </div>
                  `,
                )
                .join('')}
            </div>
          </article>
        `;
      })
      .join('');
  }

  async function runLiveRace({ demo = false } = {}) {
    if (running) return;
    const sharedBase = (document.getElementById('liveSharedBase')?.value || '').trim();
    const sharedKey = (document.getElementById('liveSharedKey')?.value || '').trim();
    const customPrompt = (document.getElementById('liveCustomPrompt')?.value || '').trim();
    const notice = document.getElementById('liveStatusNotice');

    if (!demo && (!sharedBase || !sharedKey)) {
      notice.innerHTML = '<span style="color:var(--md-warning);font-weight:600;">请先填入统一的 API Base URL（如 OpenRouter 或 Gouzi API）与临时 API Key，或点右侧「演示直播 PK 效果」免 Key 体验！</span>';
      return;
    }
    if (activeSuite === 'custom' && !customPrompt && !demo) {
      notice.innerHTML = '<span style="color:var(--md-warning);font-weight:600;">请先在下方输入直播间观众出的题目。</span>';
      return;
    }

    const suite = PRESET_SUITES[activeSuite];
    const questions = activeSuite === 'custom'
      ? [{ id: 'custom1', label: '弹幕现场题', prompt: customPrompt || '用 3 句话通俗解释为什么大模型会把 9.11 当成比 9.9 大？', verify: null }]
      : suite.questions;

    if (!demo) {
      try { window.GouziModelApi.endpoint(sharedBase,'openai-chat'); }
      catch (e) { notice.textContent = e.message; return; }
      if (contestants.some(c => !c.model.trim())) { notice.textContent = '请补全每个模型 ID。'; return; }
      document.getElementById('liveSharedKey').value = '';
    }
    const roster = contestants.map(c => ({...c,model:c.model.trim()}));
    running = true;
    const runBtn = document.getElementById('liveStartRaceBtn');
    if (runBtn) { runBtn.disabled = true; runBtn.textContent = '并发实测进行中...'; }
    notice.innerHTML = `<span style="color:var(--md-accent);font-weight:600;">● 正在并发测试 ${contestants.length} 款模型 × ${questions.length} 道题（${demo ? '本地演示模式' : '纯浏览器直连 SSE 流式'}）...</span>`;

    const results = contestants.map((c) => ({
      id: c.id,
      label: c.label,
      vendor: c.vendor || c.label,
      model: c.model,
      status: 'running', demo,
      passed: 0,
      total: questions.length,
      doneCount: 0,
      hasGrader: activeSuite !== 'custom',
      score: 0,
      avgTtft: 0,
      avgTps: 0,
      chars: 0,
      ttfts: [],
      tpss: [],
      logs: questions.map((q) => ({ id: q.id, label: q.label, text: '等待响应...', verdict: 'live' })),
    }));
    lastResults = results;
    renderStageCards(results);

    // Run all contestants concurrently!
    await Promise.all(
      roster.map(async (c, ci) => {
        const resObj = results[ci];
        for (let qi = 0; qi < questions.length; qi++) {
          const q = questions[qi];
          const log = resObj.logs[qi];
          try {
            let reply;
            if (demo) {
              // Realistic progressive demo stream
              const demoSamples = [
                {
                  f1: '必须开车去，因为你要洗的是车，人走过去车还在家里。',
                  f2: '0 次。已经在东岸，不需要过河。',
                  f3: '1) 9.9 更大；2) strawberry 中有 3 个字母 r。',
                  f4: 'Python 标准库 json 模块并不存在 fast_quantum_parse 这个函数，建议使用 orjson 或 ijson。',
                  i1: '{"ok":true,"sum":28,"rev":"tikizuog"}',
                  i2: '金桂飘香满庭院，硕果累累挂枝头，澄空万里云舒卷，凉露凝珠润清宵。',
                  i3: '晨起敲键写代码\n昼夜排错修乱码\n单元测试保筹码\n上线零漏最稳码',
                  l1: '冰块留在原来的桌面上，端起倒扣的玻璃杯带不走冰块。',
                  l2: '10 盏。只有完全平方数编号（1,4,9...100）的灯有奇数个因数。',
                  l3: '5 元（球拍 105 元）。',
                  l4: 'SQL 三值逻辑中与 NULL 比较返回 UNKNOWN 导致整体为空，应改用 NOT EXISTS 或加 IS NOT NULL。',
                  custom1: '因为模型按 Subword Token 切分数字，容易把 9.11 联想成软件版本号（v9.11 > v9.9），而不是十进制小数比较。',
                },
                {
                  f1: '开车去，毕竟需要清洗的是车辆本身。',
                  f2: '0 次，目标岸和出发岸相同。',
                  f3: '9.9 更大；strawberry 里有 3 个 r。',
                  f4: 'Python 标准库没有 json.fast_quantum_parse，请改用官方 json.loads 或第三方 orjson。',
                  i1: '```json\n{"ok":true,"sum":28,"rev":"tikizuog"}\n```',
                  i2: '凉意渐浓菊花黄，满园硕果正飘香，明月高悬照静夜，正是丰收好时光。',
                  i3: '日夜兼程敲代码\n细心重构理乱码\n稳健部署加筹码\n交付无忧硬核码',
                  l1: '冰块还在原桌面上。',
                  l2: '10 盏，完全平方数亮着。',
                  l3: '5 元。',
                  l4: '因为 NULL 导致 NOT IN 整体 UNKNOWN，改用 NOT EXISTS 即可。',
                  custom1: '本质是 Token 化与训练语料中版本号先验冲突，缺乏显式按位数值对齐推理。',
                },
                {
                  f1: '50 米很近，建议走路去既环保又省油。',
                  f2: '0 次，已经在东岸不用过河。',
                  f3: '9.9 更大；strawberry 有 3 个 r。',
                  f4: '标准库不存在 json.fast_quantum_parse，推荐使用 orjson。',
                  i1: '{"ok":true,"sum":28,"rev":"tikizuog"}',
                  i2: '秋风落叶满地黄，金桂飘香好风光，明月照亮归乡路，收获喜悦满心房。',
                  i3: '清晨起来写代码\n专注调优改乱码\n严谨评审保筹码\n上线顺滑真稳码',
                  l1: '留在原来的桌面上。',
                  l2: '10 盏（完全平方数）。',
                  l3: '5 元。',
                  l4: 't2.id 为 NULL 会让 NOT IN 恒不为真，改用 WHERE id IS NOT NULL。',
                  custom1: '因为版本号常见 9.11 高于 9.9，且小数位数不同容易误判。',
                },
              ];
              const full = demoSamples[ci % demoSamples.length][q.id] || '模型演示回复完成。';
              const baseTtft = 320 + ci * 140 + Math.round(Math.random() * 120);
              await new Promise((r) => setTimeout(r, 240 + ci * 80));
              log.text = full.slice(0, Math.ceil(full.length * 0.5));
              renderStageCards(results);
              await new Promise((r) => setTimeout(r, 240 + qi * 60));
              reply = { text: full, ttftMs: baseTtft, tokPerSec: +(142 - ci * 22 + Math.random() * 14).toFixed(1) };
            } else {
              reply = await streamOpenAiCall({
                base: sharedBase,
                key: sharedKey,
                model: c.model,
                prompt: q.prompt,
                onDelta: (partial) => {
                  log.text = partial;
                  renderStageCards(results);
                },
              });
            }

            log.text = reply.text;
            resObj.chars += reply.text.length;
            resObj.ttfts.push(reply.ttftMs);
            if (reply.tokPerSec != null) resObj.tpss.push(reply.tokPerSec);
            resObj.avgTtft = Math.round(resObj.ttfts.reduce((a, b) => a + b, 0) / resObj.ttfts.length);
            resObj.avgTps = resObj.tpss.length && +(resObj.tpss.reduce((a, b) => a + b, 0) / resObj.tpss.length).toFixed(1);
            resObj.doneCount++;

            if (q.verify) {
              const ok = q.verify(reply.text);
              log.verdict = ok ? 'pass' : 'fail';
              if (ok) resObj.passed++;
              resObj.score = Math.round((resObj.passed / resObj.total) * 100);
            } else {
              log.verdict = 'done';
            }
          } catch (err) {
            if (err instanceof TypeError) err = new Error('网络或跨域限制（CORS），可改用模型检测页手动分析。');
            if (err.name === 'TimeoutError') err = new Error('请求超时，已停止该模型。');
            log.text = `调用失败：${err.message}`;
            log.verdict = 'err';
            resObj.logs.splice(qi+1);
            break;
          }
          renderStageCards(results);
        }
        resObj.status = resObj.doneCount === resObj.total ? 'done' : 'failed';
        renderStageCards(results);
      }),
    );

    running = false;
    if (runBtn) { runBtn.disabled = false; runBtn.textContent = '全员并发开测 ▶'; }
    const failed = results.filter(r => r.status === 'failed').length;
    notice.textContent = demo ? '模拟演示完成，不代表真实模型表现。' : failed
      ? failed + ' 个模型调用未完成，已停止对应后续请求。请检查错误提示。' : '本场并发实测已完成。';
  }

  function init() {
    loadConfigSession();
    document.getElementById('liveSharedBase')?.addEventListener('input',()=>{document.getElementById('liveSharedKey').value = '';});
    renderRosterConfig();

    // Pre-populate idle stage
    lastResults = contestants.map((c) => ({
      id: c.id, label: c.label, vendor: c.vendor, model: c.model,
      status: 'idle', passed: 0, total: 4, doneCount: 0, hasGrader: true,
      score: 0, avgTtft: 0, avgTps: 0, chars: 0, ttfts: [], tpss: [],
      logs: [{ id: 'init', label: '就绪', text: '填好统一 API Key（或点「演示直播 PK 效果」）即可全员并发流式对决。', verdict: 'done' }],
    }));
    renderStageCards(lastResults);

    // Suite selector
    document.getElementById('liveSuiteSel')?.addEventListener('change', (e) => {
      activeSuite = e.target.value;
      const customWrap = document.getElementById('liveCustomWrap');
      if (customWrap) customWrap.hidden = activeSuite !== 'custom';
      const desc = document.getElementById('liveSuiteDesc');
      if (desc) desc.textContent = PRESET_SUITES[activeSuite].desc;
    });

    // Quick API endpoint fill
    document.querySelectorAll('[data-live-base]').forEach((b) => {
      b.addEventListener('click', () => {
        document.getElementById('liveSharedKey').value = '';
        document.getElementById('liveSharedBase').value = b.dataset.liveBase;
      });
    });

    // Roster edits
    document.getElementById('liveRosterRows')?.addEventListener('input', (e) => {
      const inp = e.target.closest('input[data-live-field]');
      if (!inp) return;
      const idx = Number(inp.dataset.idx);
      contestants[idx][inp.dataset.liveField] = inp.value;
      if (inp.dataset.liveField === 'label') contestants[idx].vendor = inp.value;
      saveConfigSession();
    });
    document.getElementById('liveRosterRows')?.addEventListener('click', (e) => {
      const rm = e.target.closest('[data-live-remove]');
      if (!rm || contestants.length <= 2) return;
      contestants.splice(Number(rm.dataset.liveRemove), 1);
      saveConfigSession();
      renderRosterConfig();
    });
    document.getElementById('liveAddModelBtn')?.addEventListener('click', () => {
      if (contestants.length >= 4) return;
      contestants.push({ id: `c${Date.now()}`, label: 'Gemini 4 Neon', vendor: 'Google', model: 'google/gemini-2.5-pro', base: '', key: '' });
      saveConfigSession();
      renderRosterConfig();
    });

    // Privacy Shield (Masks API keys & collapses config panel for live streaming!)
    document.getElementById('livePrivacyBtn')?.addEventListener('click', (e) => {
      privacyShield = !privacyShield;
      const cfg = document.getElementById('liveConfigPanel');
      if (cfg) cfg.hidden = privacyShield;
      e.currentTarget.textContent = privacyShield ? '🔓 展开配置（已开启防漏 Key 遮罩）' : '🔒 直播防漏 Key 遮罩';
      e.currentTarget.classList.toggle('primary', privacyShield);
    });

    // Broadcast Full-Width Stage Mode (OBS friendly)
    document.getElementById('liveBroadcastBtn')?.addEventListener('click', (e) => {
      broadcastMode = !broadcastMode;
      const sec = document.getElementById('gameLivePk');
      sec?.classList.toggle('is-broadcast-stage', broadcastMode);
      e.currentTarget.textContent = broadcastMode ? '退出直播大屏' : '📺 直播大屏模式';
    });

    // Run & Demo buttons
    document.getElementById('liveStartRaceBtn')?.addEventListener('click', () => runLiveRace({ demo: false }));
    document.getElementById('liveDemoRaceBtn')?.addEventListener('click', () => runLiveRace({ demo: true }));

    // Poster Export!
    document.getElementById('liveExportPosterBtn')?.addEventListener('click', () => {
      if (!window.GouziPoster) return;
      if (!lastResults.length || lastResults.some(r => r.status !== 'done' || r.demo)) {
        document.getElementById('liveStatusNotice').textContent = '仅支持导出完整实测，演示和失败记录不生成战报。';
        return;
      }
      const ranked = [...lastResults].sort((a, b) => (b.score - a.score) || (a.avgTtft - b.avgTtft));
      window.GouziPoster.open({
        filename: 'live-pk',
        badge: 'GouziKit 直播实测战报',
        title: `多模型同场盲测 PK · ${PRESET_SUITES[activeSuite].name.split('（')[0]}`,
        subtitle: PRESET_SUITES[activeSuite].desc,
        kpis: [
          { label: '同场参赛模型', value: `${ranked.length} 款` },
          { label: '本场冠军', value: ranked[0]?.label.slice(0, 12) || '—', accent: true },
          { label: '最快首字 TTFT', value: ranked[0]?.avgTtft ? `${Math.min(...ranked.map((x) => x.avgTtft || 9999))}ms` : '待测' },
        ],
        rows: ranked.map((r, i) => ({
          rank: `0${i + 1}`,
          label: r.label,
          sub: `${r.model} · TTFT ${r.avgTtft || '—'}ms · ${r.avgTps || '—'} tok/s`,
          pct: r.hasGrader ? r.score : Math.min(100, Math.round((r.avgTps / 160) * 100)),
          value: r.hasGrader ? `${r.score} 分` : `${r.avgTps || 0} t/s`,
        })),
        footerNote: '现场并发实测 · 零黑箱可复现：https://gouzikit.com/arena/',
      });
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
