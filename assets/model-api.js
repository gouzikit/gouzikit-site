/* Direct by default. Explicit one-action relay only, no redirects or replay. */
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
      504:'转发等待服务商响应超时，请稍后核对用量。',502:'上游未返回有效响应，未自动重试。',400:'请核对模型 ID、协议和参数支持情况。',401:'临时 Key 无效或已过期。',403:'请核对模型权限和接口访问限制。',
      404:'请核对接口路径与模型 ID。',405:'接口不支持当前请求方式。',429:'配额不足或请求过快，请查看服务商用量。',
    };
    return 'HTTP ' + code + ' · ' + (hint[code] || '服务商未返回成功状态。');
  }
  const hosts = ['https://gouziapi.com/v1','https://api.openai.com/v1','https://api.anthropic.com/v1',
                 'https://openrouter.ai/api/v1','https://api.deepseek.com/v1'];
  function root(base,proto) {
    return endpoint(base,proto).slice(0,-routes[proto].length-1);
  }
  const relayFor = (base,proto) => hosts.includes(root(base,proto));
  function request(base,proto,key,relay,body) {
    const headers={'Content-Type':'application/json'};
    const baseUrl=root(base,proto);
    if (relay) {
      if (!hosts.includes(baseUrl)) throw new Error('转发仅支持列出的固定服务商。');
      return ['/api/detect',{method:'POST',headers:{...headers,Authorization:'Bearer '+key,'X-GK-Relay':'once'},
        body:JSON.stringify({target:baseUrl,proto,body})}];
    }
    if (proto==='anthropic') {
      headers['x-api-key']=key;
      headers['anthropic-version']='2023-06-01';
      headers['anthropic-dangerous-direct-browser-access']='true';
    } else headers.Authorization='Bearer '+key;
    return body ? [endpoint(base,proto),{method:'POST',headers,body:JSON.stringify(body)}]
                : [baseUrl+'/models',{method:'GET',headers}];
  }
  const safe={credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'};
  async function models({base,key,proto,relay=false,signal}) {
    const [url,init]=request(base,proto,key,relay,null);
    const ctrl=new AbortController(),stop=()=>ctrl.abort();
    if(signal?.aborted) throw new Error('已取消。');
    signal?.addEventListener('abort',stop,{once:true});
    const timer=setTimeout(stop,20000);
    try {
      const res=await fetch(url,{...init,...safe,signal:ctrl.signal});
      if(!res.ok) throw new Error(status(res.status));
      const data=await res.json();
      const ids=Array.isArray(data?.data)?data.data.map(m=>m?.id)
        .filter(v=>typeof v==='string' && /^[a-zA-Z0-9_./:@+-]{1,180}$/.test(v) && !v.includes(key)):[];
      if(!ids.length) throw new Error('未返回模型列表，请手动填写 ID。');
      return [...new Set(ids)].sort();
    } catch(e){
      if(signal?.aborted) throw new Error('已取消。');
      if(ctrl.signal.aborted) throw new Error('目录请求超时，可手动填写型号。');
      if(/^HTTP \d{3} · |^未返回模型/.test(e.message)) throw e;
      throw new Error('模型目录不可用，检查跨域限制或手动填写 ID。');
    } finally {clearTimeout(timer);signal?.removeEventListener('abort',stop);}
  }
  async function call({base,key,model,proto,prompt,signal,timeout=240000,stream=false,relay=false,
                       onProgress=()=>{},idle=75000,limit=2048}) {
    const body=payload(proto,model,prompt);
    for(const k of ['max_completion_tokens','max_output_tokens','max_tokens']) if(k in body) body[k]=limit;
    if(stream) body.stream=true;
    const [url,init]=request(base,proto,key,relay,body);
    const ctrl=new AbortController(),stop=()=>ctrl.abort();
    if(signal?.aborted) throw new Error('检测已取消。');
    signal?.addEventListener('abort',stop,{once:true});
    let received=false, reason='', timer, reader;
    let raw='',count=0,first=null,returnedModel,full='',pieces='',terminal=false,buf='';
    const start=performance.now();
    const expire=why=>{reason=why;stop();};
    const deadline=setTimeout(()=>expire('请求超时（总时限）'),timeout);
    const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>expire(received?'等待后续数据超时':'等待响应头超时'),Math.min(idle,timeout));};
    const progress=stage=>onProgress({stage,count,first,elapsed:Math.round(performance.now()-start)});
    function record(id){
      if(typeof id==='string' && /^[\w./:@+-]{1,180}$/.test(id)&&!id.includes(key))returnedModel=id;
    }
    function line(text){
      if(!text.startsWith('data:'))return;
      const data=text.slice(5).trim();
      if(!data)return;
      if(data==='[DONE]'){terminal=true;return;}
      let obj;
      try{obj=JSON.parse(data);}catch{throw new Error('流式数据格式错误。');}
      if(!obj || obj.error || obj.response?.error || ['response.failed','error'].includes(obj.type))throw new Error('接口返回流式错误。');
      if(obj.type==='response.incomplete'||obj.delta?.stop_reason==='max_tokens'||['length','content_filter'].includes(obj.choices?.[0]?.finish_reason))
        throw new Error('生成不完整，请检查输出上限或内容限制。');
      record(obj.model||obj.response?.model||obj.message?.model);
      if(obj.type==='response.output_text.done' && !pieces && typeof obj.text==='string')full=obj.text;
      const d=delta(obj);
      if(d && first===null)first=Math.round(performance.now()-start);
      pieces+=d;
      if(obj.type==='response.completed'||obj.type==='message_stop'||obj.choices?.[0]?.finish_reason==='stop'){
        full=answer(obj.response||obj)||full;
        terminal=true;
      }
    }
    arm();
    try {
      progress('等待响应头');
      const res=await fetch(url,{...safe,...init,signal:ctrl.signal});
      received=true;
      if(!res.ok)throw new Error(status(res.status));
      const type=res.headers.get('content-type')||'';
      if(/text\/html/i.test(type)||!res.body)throw new Error('接口未返回 JSON 或 SSE，请检查 API 路径。');
      reader=res.body.getReader();
      const dec=new TextDecoder();
      let sse=type.includes('text/event-stream');
      arm(); progress('已连接，等待正文');
      while(!terminal){
        const {done,value}=await reader.read();
        if(done){if(sse)line((buf+dec.decode()).trim());else raw+=dec.decode();break;}
        arm();
        count+=value.byteLength;
        if(count>4194304)throw new Error('响应过大，已停止读取。');
        const chunk=dec.decode(value,{stream:true});
        if(!sse){
          raw+=chunk;
          if(/^\s*(data:|event:|:)/.test(raw)){sse=true;buf=raw;raw='';}
        }else buf+=chunk;
        if(sse){
          const lines=buf.split(/\r?\n/);buf=lines.pop();
          for(const part of lines){line(part);if(terminal)break;}
        }
        progress(first===null?'正在接收数据':'正在生成');
      }
      if(sse&&!terminal)throw new Error('流式回复提前断开，未作匹配。');
      if(!sse){
        let obj;
        try {obj=JSON.parse(raw);} catch {throw new Error('接口未返回 JSON 或 SSE，请检查 API 路径。');}
        record(obj?.model);
        full=answer(obj);
      }
      const text=full||pieces;
      if(!text.trim())throw new Error('没有完整文本，可能已截断、拒答或协议不匹配。');
      return {text,returnedModel,latencyMs:Math.round(performance.now()-start),firstMs:first};
    } catch(e){
      if(signal?.aborted)throw new Error('检测已取消，已发送的请求仍可能计费。');
      if(reason)throw new Error(reason+'，未自动重发。');
      if(e instanceof TypeError || e.name==='AbortError')throw new Error('连接中断，可能是网络、跨域限制（CORS）或重定向。');
      throw e;
    } finally {
      clearTimeout(deadline);clearTimeout(timer);
      signal?.removeEventListener('abort',stop);
      if(reader)reader.cancel().catch(()=>{});
    }
  }
  return { endpoint,payload,answer,delta,parse,status,call,models,relayFor };
});
