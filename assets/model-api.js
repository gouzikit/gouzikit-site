/* Browser-direct requests. No site relay, storage, redirects or automatic retry. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GouziModelApi = factory();
})(globalThis, () => {
  'use strict';
  const routes = { 'openai-chat':'chat/completions', 'openai-resp':'responses', anthropic:'messages' };
  function endpoint(base, proto) {
    if (!Object.hasOwn(routes, proto)) throw new Error('请选择接口协议。');
    let url;
    try { url = new URL(base.trim()); } catch { throw new Error('请填写完整的 HTTPS 地址。'); }
    const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    if (!(url.protocol === 'https:' || (local && url.protocol === 'http:')) ||
        url.username || url.password || /[?#\\\s]/.test(base.trim()))
      throw new Error('仅支持 HTTPS 或本机回环地址，请移除账号、参数和片段。');
    let path = url.pathname.replace(/\/+$/, '');
    const full = path.match(/\/(chat\/completions|responses|messages)$/);
    if (full && full[1] !== routes[proto]) throw new Error('完整路径与所选协议不一致，请切换协议或填写基础地址。');
    if (!full) {
      if (!/\/v\d+(?:beta\d*)?$/i.test(path)) path += '/v1';
      path += '/' + routes[proto];
    }
    url.pathname = path;
    return url.href;
  }
  function payload(proto, model, prompt) {
    if (proto === 'openai-resp') return { model, input:prompt, max_output_tokens:2048 };
    const messages = [{role:'user',content:prompt}];
    const limit = proto === 'openai-chat' && /^(?:openai\/)?(?:gpt-[5-9]|o[134])/i.test(model)
      ? 'max_completion_tokens' : 'max_tokens';
    return {model, messages, [limit]:2048};
  }
  function blocks(content) {
    if (typeof content === 'string') return content;
    if (!Array.isArray(content)) return '';
    return content.filter(c => ['text','output_text'].includes(c?.type) && typeof c.text === 'string')
      .map(c=>c.text).join('\n');
  }
  function answer(obj) {
    if (!obj || obj.error || obj.status === 'failed' || obj.status === 'incomplete' ||
        ['length','content_filter'].includes(obj.choices?.[0]?.finish_reason) || obj.stop_reason === 'max_tokens') return '';
    return blocks(obj.choices?.[0]?.message?.content) || blocks(obj.content) || blocks(obj.output_text)
      || (Array.isArray(obj.output) ? obj.output.filter(m=>m?.type === 'message' && (!m.role || m.role === 'assistant'))
        .map(m => blocks(m.content)).filter(Boolean).join('\n') : '');
  }
  function delta(obj) {
    return blocks(obj?.choices?.[0]?.delta?.content) ||
      (obj?.type === 'response.output_text.delta' ? blocks(obj.delta) : blocks(obj?.delta?.text));
  }
  function parse(raw) {
    const text = String(raw || '').trim();
    if (/^data:/m.test(text)) {
      let pieces = '', completed = '';
      for (const line of text.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue;
        const part = line.slice(5).trim();
        if (!part || part === '[DONE]') continue;
        let obj;
        try { obj = JSON.parse(part); } catch { return ''; }
        if (obj?.error || ['error','response.failed','response.incomplete'].includes(obj?.type)
            || ['length','content_filter'].includes(obj?.choices?.[0]?.finish_reason)
            || obj?.delta?.stop_reason === 'max_tokens') return '';
        pieces += delta(obj);
        completed = answer(obj?.response || obj) || completed;
      }
      return pieces || completed;
    }
    if (text.startsWith('{')) {
      try { return answer(JSON.parse(text)); } catch { return ''; }
    }
    return text;
  }
  function status(code) {
    const hint = {
      400:'请核对模型 ID、协议和参数支持情况。',401:'临时 Key 无效或已过期。',403:'请核对模型权限和接口访问限制。',
      404:'请核对接口路径与模型 ID。',405:'接口不支持当前请求方式。',429:'配额不足或请求过快，请查看服务商用量。',
    };
    return 'HTTP ' + code + ' · ' + (hint[code] || '服务商未返回成功状态。');
  }
  async function call({base,key,model,proto,prompt,signal,timeout=90000}) {
    const url = endpoint(base,proto);
    const headers = {'Content-Type':'application/json'};
    if (proto === 'anthropic') {
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
      headers['anthropic-dangerous-direct-browser-access'] = 'true';
    } else headers.Authorization = 'Bearer ' + key;
    const ctrl = new AbortController();
    const stop = () => ctrl.abort();
    if (signal?.aborted) throw new Error('检测已取消。');
    signal?.addEventListener('abort',stop,{once:true});
    const timer = setTimeout(stop,timeout);
    const start = performance.now();
    let raw;
    try {
      const response = await fetch(url,{method:'POST',signal:ctrl.signal,headers,
        body:JSON.stringify(payload(proto,model,prompt)),credentials:'omit',redirect:'error',
        referrerPolicy:'no-referrer',cache:'no-store'});
      if (!response.ok) throw new Error(status(response.status));
      raw = await response.text();
    } catch (err) {
      if (signal?.aborted) throw new Error('检测已取消，已发送的请求仍可能计费。');
      if (ctrl.signal.aborted) throw new Error('请求超时，请确认接口状态。');
      if (/^HTTP \d{3} · /.test(err.message)) throw err;
      throw new Error('无法直连，可能是网络、跨域限制（CORS）、证书或重定向问题。');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort',stop);
    }
    if (!/^(?:\s*\{|(?:event:|data:))/i.test(raw.trim())) throw new Error('接口未返回 JSON 或 SSE，请检查 API 路径。');
    const text = parse(raw);
    if (!text.trim()) throw new Error('没有完整文本，可能已截断、拒答或协议不匹配。');
    let returnedModel;
    if (raw.trim().startsWith('{')) {
      const id = JSON.parse(raw).model;
      if (typeof id === 'string' && /^[\w./:@+-]{1,160}$/.test(id) && !id.includes(key)) returnedModel = id;
    }
    return { text,returnedModel,latencyMs:Math.round(performance.now()-start) };
  }
  return { endpoint,payload,answer,delta,parse,status,call };
});
