/** 常用接口：只记地址和模型 ID，不记密钥。检测页和题库共用，只存在本机。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GouziPresets = factory();
})(globalThis, () => {
  'use strict';
  const KEY = 'gouzikit-endpoints', MAX = 8;
  const clean = (x) => x && typeof x.base === 'string' && /^https?:\/\/[^\s?#@]{3,200}$/.test(x.base) && typeof x.model === 'string' && /^[\w./:@+-]{1,180}$/.test(x.model) && !/\b(?:sk|key)-[\w-]{12,}/i.test(x.base + ' ' + x.model) ? { base: x.base, model: x.model } : null;
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v.map(clean).filter(Boolean).slice(0, MAX) : []; } catch { return []; } };
  const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } };
  function mount(host, { get, set, esc }) {
    const label = (x) => { let h = x.base; try { h = new URL(x.base).host; } catch { /* 显示原文 */ } return `${h} · ${x.model}`; };
    let say = '';
    function draw() {
      const list = read();
      host.innerHTML = `<div class="ex-presets" role="group" aria-label="常用接口">${list.map((x, i) => `<span><button type="button" data-use="${i}" title="${esc(x.base)}">${esc(label(x))}</button><button type="button" data-drop="${i}" aria-label="删除 ${esc(label(x))}">×</button></span>`).join('')}<button type="button" class="ex-save" data-save>记住这个接口</button><small role="status">${esc(say || (list.length ? '' : '只记地址和模型，不记密钥。'))}</small></div>`; say = '';
    }
    host.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const list = read();
      if (b.dataset.use) { set(list[b.dataset.use]); return; }
      if (b.dataset.drop) { list.splice(Number(b.dataset.drop), 1); write(list); draw(); host.querySelector('button').focus(); return; }
      const now = get(), x = now.key && (now.base.includes(now.key) || now.model.includes(now.key)) ? null : clean(now);
      say = !x ? '请先填好接口地址和模型 ID。' : write([x, ...list.filter((y) => y.base !== x.base || y.model !== x.model)].slice(0, MAX)) ? '已记住。' : '浏览器禁止保存。'; draw(); host.querySelector('[data-save]').focus();
    });
    draw();
  }
  return { mount, clean };
});
