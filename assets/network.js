/** 环境检测页：出口地区是否在三家官方支持名单里，时区是否一致，出口属于什么网络。只列事实，不打总分。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.start(root.GouziShell);
})(globalThis, () => {
  'use strict';
  const LINKS = { claude: ['Claude', 'https://www.anthropic.com/supported-countries'], chatgpt: ['ChatGPT', 'https://help.openai.com/en/articles/7947663-chatgpt-supported-countries'], gemini: ['Gemini API', 'https://ai.google.dev/gemini-api/docs/available-regions'] };
  const MARK = { ok: '正常', warn: '留意', bad: '不支持', info: '参考' };
  /** 某时区此刻与 UTC 相差几分钟；时区名无法识别时返回 null。 */
  function offset(tz, at = new Date()) {
    try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at).map((x) => [x.type, Number(x.value)])); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at.getTime()) / 60000); } catch { return null; }
  }
  /** 把探测结果整理成逐项结论。同一时差的不同城市名算一致。 */
  function review(p, tz, lang, at) {
    const place = [p.country, p.region, p.city].filter(Boolean).join(' '), rows = [];
    for (const [id, [name, url]] of Object.entries(LINKS)) { const s = p.services?.[id]; rows.push({ id, name: `${name} 支持地区`, state: s === true ? 'ok' : s === false ? 'bad' : 'info', text: s === true ? `官方名单包含 ${p.country}` : s === false ? `官方名单没有 ${p.country}` : '官方名单没有单独列出这个地区', url }); }
    const a = p.timezone ? offset(p.timezone, at) : null, b = offset(tz, at), h = a === null || b === null ? null : Math.abs(a - b) / 60;
    rows.push({ id: 'tz', name: '时区', state: h === null ? 'info' : h ? 'warn' : 'ok', text: h === null ? '出口时区未知，无法比较' : h ? `本机 ${tz}，出口 ${p.timezone}，相差 ${h} 小时。网站能同时看到这两项` : `本机与出口时间一致（${tz}）` });
    rows.push({ id: 'net', name: '出口网络', state: p.flags?.datacenterHint ? 'warn' : 'ok', text: p.flags?.datacenterHint ? `${p.org} 像云服务商。这类出口常被多人共用，更容易遇到人机验证或限流。只按运营商名称判断，可能误判` : `${p.org}，名称不像云服务商` });
    rows.push({ id: 'ip', name: 'IP 协议', state: 'info', text: p.isIpv6 ? '这次走的是 IPv6。如果代理只接管 IPv4，IPv6 可能直接从本地网络出去，建议核对两者的出口地区' : '这次走的是 IPv4' });
    rows.push({ id: 'lang', name: '浏览器语言', state: 'info', text: `${lang}，网站可以看到，没有对错` });
    const no = rows.filter((r) => r.state === 'bad').map((r) => r.name.replace(' 支持地区', '')), warn = rows.filter((r) => r.state === 'warn').length, sure = Object.values(p.services || {}).every((x) => x === true);
    return { place, rows, bad: no.length > 0, title: no.length ? `${no.join('、')} 的官方支持名单里没有你的出口地区` : sure ? '三家服务都支持你的出口地区' : '出口地区无法和官方名单对上', note: no.length ? '从这个地区使用可能被拒绝访问，也可能违反服务条款，请以官方说明为准。' : warn ? `另有 ${warn} 项需要留意。` : '其余项目没有发现异常。' };
  }

  async function start(S) {
    const el = (id) => document.getElementById(id); if (!S || !el('ntRows')) return;
    const { esc } = S, tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '', lang = navigator.language || '未知'; let full = false, seq = 0;
    const copy = async (btn) => { const old = btn.textContent; try { await navigator.clipboard.writeText(btn.dataset.copy); btn.textContent = '已复制'; } catch { btn.textContent = '复制失败，请手动选中'; } setTimeout(() => { btn.textContent = old; }, 1600); };
    document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copy(b)));
    async function probe() {
      const my = ++seq, btn = el('ntRun'); btn.disabled = true; btn.textContent = '正在检测…';
      try {
        const r = await fetch('/api/net-check' + (full ? '?full=1' : ''), { cache: 'no-store' }); if (!r.ok) throw Error(); const p = await r.json(); if (!p.ipMasked || p.ipMasked === '-' || !p.flags) throw Error(); if (my !== seq) return;
        const v = review(p, tz, lang);
        el('ntHead').className = 'nt-head ' + (v.bad ? 'is-bad' : 'is-ok'); el('ntHead').innerHTML = `<h2>${esc(v.title)}</h2><p>${esc(v.note)}</p>`;
        el('ntFacts').innerHTML = [['出口 IP', p.ipFull || p.ipMasked], ['地区', v.place], ['运营商', p.org + (p.asn ? `（AS${p.asn}）` : '')], ['Cloudflare 节点', p.colo || '未知']].map(([k, x]) => `<div><dt>${k}</dt><dd>${esc(x)}</dd></div>`).join('');
        el('ntRows').innerHTML = v.rows.map((x) => `<li><b class="is-${x.state}">${MARK[x.state]}</b><div><strong>${esc(x.name)}</strong><p>${esc(x.text)}${x.url ? ` <a href="${x.url}" target="_blank" rel="noopener">查看</a>` : ''}</p></div></li>`).join('');
        const ask = el('ntAsk'); ask.hidden = false; ask.dataset.copy = `请用 claude-defender 只读检查我的网络环境，先说明发现，不要改动设置。已知：出口 ${p.ipMasked}（${p.country}，${p.org}），出口时区 ${p.timezone || '未知'}，本机时区 ${tz}，IPv6 ${p.isIpv6 ? '有' : '无'}。`;
      } catch { if (my !== seq) return; el('ntHead').className = 'nt-head'; el('ntHead').innerHTML = '<h2>这次没有读到出口信息</h2><p>请检查网络后重新检测。没有数据时不给结论。</p>'; el('ntFacts').innerHTML = el('ntRows').innerHTML = ''; el('ntAsk').hidden = true; } finally { if (my === seq) { btn.disabled = false; btn.textContent = '重新检测'; } }
    }
    el('ntRun').addEventListener('click', probe);
    el('ntMask').addEventListener('click', (e) => { full = !full; e.currentTarget.textContent = full ? '隐藏完整 IP' : '显示完整 IP'; e.currentTarget.setAttribute('aria-pressed', full); probe(); });
    const WORD = { none: ['ok', '官方状态正常'], minor: ['warn', '官方报告小故障'], major: ['bad', '官方报告大故障'], critical: ['bad', '官方报告严重故障'], maintenance: ['warn', '官方维护中'], unknown: ['info', '官方状态暂时读不到'] };
    probe();
    try { const r = await fetch('/api/live-status'); if (!r.ok) throw Error(); const list = (await r.json()).statuses || []; el('ntStatus').innerHTML = ['claude', 'openai', 'gemini'].map((id) => list.find((s) => s.id === id)).filter(Boolean).map((s) => { const [c, t] = WORD[s.indicator] || WORD.unknown; return `<li><i class="is-${c}"></i><a href="${esc(s.pageUrl)}" target="_blank" rel="noopener">${esc(s.name)}</a><span>${t}</span></li>`; }).join(''); } catch { el('ntStatus').innerHTML = '<li><span>官方状态暂时读不到，请稍后刷新。</span></li>'; }
    S.loadData().catch(() => null);
  }
  return { offset, review, start };
});
