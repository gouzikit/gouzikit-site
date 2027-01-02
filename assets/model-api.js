/* Direct by default. Explicit one-action relay only, no redirects or replay. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { require('./relay-policy.js'); module.exports = factory(); }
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
    let path = url.pathname.replace(/\/+$/, '').replace(/\/models$/,'');
    if(/(?:^|\/)\.{1,2}(?:\/|$)|%/i.test(base.trim()))throw new Error('请移除路径跳转或编码字符。');
    const full = path.match(/\/(chat\/completions|responses|messages)$/);
    if (full && full[1] !== routes[proto]) throw new Error('完整路径与所选协议不一致，请切换协议或填写基础地址。');
    if (!full) {
      if (!/\/v\d+(?:beta\d*)?$/i.test(path)) path += '/v1';
      path += '/' + routes[proto];
    }
    url.pathname = path;
    return url.href;
  }
  // effort 为空时沿用接口默认。off 会请求关闭思考，不支持的接口由调用方回退。
  function thinking(proto,effort) {
    if(!effort||effort==='default')return {};
    if(proto==='openai-resp')return {reasoning:{effort:effort==='off'?'none':effort}};
    if(proto==='anthropic')return effort==='off'?{thinking:{type:'disabled'}}:{output_config:{effort}};
    return {reasoning_effort:effort==='off'?'none':effort};
  }
  function payload(proto, model, prompt, effort, image) {
    return {...basePayload(proto,model,prompt,image),...thinking(proto,effort)};
  }
  // image 为 PNG 的 base64。三种接口的图片写法不同。
  function content(proto, text, image) {
    if (!image) return text;
    const url='data:image/png;base64,'+image;
    if (proto === 'anthropic') return [{type:'image',source:{type:'base64',media_type:'image/png',data:image}},{type:'text',text}];
    return proto === 'openai-resp' ? [{type:'input_text',text},{type:'input_image',image_url:url}] : [{type:'text',text},{type:'image_url',image_url:{url}}];
  }
  function basePayload(proto, model, prompt, image) {
    // 多轮对话直接传消息列表
    if (Array.isArray(prompt)) return {...basePayload(proto,model,''),[proto==='openai-resp'?'input':'messages']:prompt.map(({role,content})=>({role,content}))};
    if (proto === 'openai-resp') return { model, input:image?[{role:'user',content:content(proto,prompt,image)}]:prompt, max_output_tokens:2048 };
    const messages = [{role:'user',content:content(proto,prompt,image)}];
    const limit = proto === 'openai-chat' && /^(?:openai\/)?(?:gpt-[5-9]|o[134])/i.test(model)
      ? 'max_completion_tokens' : 'max_tokens';
    return {model, messages, [limit]:2048};
  }
  function blocks(content) {
    if (typeof content === 'string') return content;
    if (!Array.isArray(content)) return '';
    if(content.length && content.every(Number.isSafeInteger))return JSON.stringify(content);
    return content.filter(c => (!c?.type || ['text','output_text'].includes(c.type)) && typeof c?.text === 'string')
      .map(c=>c.text).join('\n');
  }
  function answer(obj) {
    if (!obj || obj.error || ['failed','cancelled','incomplete'].includes(obj.status) ||
        ['length','content_filter'].includes(obj.choices?.[0]?.finish_reason) || obj.stop_reason === 'max_tokens') return '';
    const message=obj.choices?.[0]?.message;
    return blocks(message?.content) || blocks(obj.content) || blocks(obj.output_text) || blocks(obj.output)
      || (Array.isArray(obj.output) ? obj.output.filter(m=>m?.type === 'message' && (!m.role || m.role === 'assistant'))
        .map(m => blocks(m.content)).filter(Boolean).join('\n') : '');
  }
  function unwrap(obj){
    if(!obj||obj.error||['failed','incomplete','cancelled'].includes(obj.status))return obj;
    if(obj.data && !Array.isArray(obj.data) && typeof obj.data==='object' && !obj.choices && !obj.output)return obj.data;
    return obj;
  }
  function delta(obj) {
    return blocks(obj?.choices?.[0]?.delta?.content) ||
      (obj?.type === 'response.output_text.delta' ? blocks(obj.delta) :
        (!obj?.type||obj.type==='content_block_delta') && (!obj?.delta?.type||obj.delta.type==='text_delta') ? blocks(obj?.delta?.text) : '');
  }
  function finalText(obj){
    if(obj.type==='response.output_text.done')return blocks(obj.text);
    return answer(obj.response||obj);
  }
  function parse(raw) {
    const text = String(raw || '').trim();
    if (/^data:/m.test(text)) {
      let pieces = '', completed = '', event='', ended=false;
      for (const line of text.split(/\r?\n/)) {
        if(line.startsWith('event:')){event=line.slice(6).trim();continue;}
        if (!line.startsWith('data:')) continue;
        const part = line.slice(5).trim();
        if (!part)continue;
        if(part==='[DONE]'){ended=true;break;}
        let obj;
        try { obj = unwrap(JSON.parse(part)); } catch { return ''; }
        if(!obj||typeof obj!=='object')return '';
        if(!obj.type&&event)obj.type=event;
        event='';
        if (obj.error || obj.response?.error || ['incomplete','failed','cancelled'].includes(obj.response?.status||obj.status) || ['error','response.failed','response.incomplete','response.cancelled'].includes(obj.type)
            || ['length','content_filter'].includes(obj.choices?.[0]?.finish_reason)
            || obj.delta?.stop_reason === 'max_tokens') return '';
        pieces += delta(obj);
        completed = finalText(obj) || completed;
        if(obj.type==='response.completed'||obj.type==='message_stop'||obj.choices?.[0]?.finish_reason==='stop')ended=true;
      }
      return ended ? completed || pieces : '';
    }
    if (text.startsWith('{')) {
      try {
        const obj=unwrap(JSON.parse(text));
        if(!obj || obj.error || ['failed','incomplete','cancelled'].includes(obj.status))return '';
        if(('choices' in obj && !obj.choices?.every?.(Number.isSafeInteger)) || 'content' in obj || 'output_text' in obj || 'response' in obj ||
          Array.isArray(obj.output)&&obj.output.some(v=>typeof v==='object'))return finalText(obj);
        return JSON.stringify(obj);
      } catch { return ''; }
    }
    return text;
  }
  function status(code) {
    const hint = {
      504:'转发等待服务商响应超时，请稍后核对用量。',502:'上游未返回有效响应，未自动重试。',400:'请核对模型 ID、协议和参数支持情况。',401:'临时 Key 无效或已过期。',403:'请核对模型权限和接口访问限制。',
      402:'请核对服务商余额，未重试。',422:'请检查协议、模型名称和输出限制。',404:'请核对接口路径与模型 ID。',405:'接口不支持当前请求方式。',429:'配额不足或请求过快，请查看服务商用量。',
    };
    return 'HTTP ' + code + ' · ' + (hint[code] || '服务商未返回成功状态。');
  }
  function suggest(base) {
    let u;
    try{u=new URL(base.trim());}catch{return '';}
    const path=u.pathname.replace(/\/+$/,'');
    for(const [id,route] of Object.entries(routes))if(path.endsWith('/'+route))return id;
    if(u.hostname==='api.anthropic.com'||/\/(?:anthropic|claude)(?:\/v\d+)?$/i.test(path))return 'anthropic';
    if(u.hostname==='gouziapi.com')return 'openai-resp';
    return 'openai-chat';
  }
  function root(base,proto) {
    return endpoint(base,proto).slice(0,-routes[proto].length-1);
  }
  const relayFor = (base,proto) => !!globalThis.GouziRelayPolicy?.publicBase(root(base,proto));
  function request(base,proto,key,relay,body,session) {
    const headers={'Content-Type':'application/json'};
    const baseUrl=root(base,proto);
    if (relay) {
      if (!relayFor(base,proto)) throw new Error('请使用公网 HTTPS 域名和标准接口路径，或改用直连。');
      return ['/api/detect',{method:'POST',headers:{...headers,Authorization:'Bearer '+key,'X-GK-Relay':'once'},
        body:JSON.stringify({target:baseUrl,proto,body,...(session?{session}:{})})}];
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
      const rows=Array.isArray(data)?data:data?.data?.models??data?.data??data?.models;
      const ids=Array.isArray(rows)?rows.map(m=>typeof m==='string'?m:m?.id??m?.name)
        .filter(v=>globalThis.GouziRelayPolicy.modelId(v) && !v.includes(key)):[];
      if(!ids.length || ids.length>20000) throw new Error('未返回模型列表，请手动填写 ID。');
      return [...new Set(ids)].sort();
    } catch(e){
      const blocked=e instanceof TypeError&&!ctrl.signal.aborted;
      if(signal?.aborted) throw new Error('已取消。');
      if(ctrl.signal.aborted) throw new Error('目录请求超时，可手动填写型号。');
      if(/^HTTP \d{3} · |^未返回模型/.test(e.message)) throw e;
      throw Object.assign(new Error('模型目录不可用，检查跨域限制或手动填写 ID。'),{blocked});
    } finally {clearTimeout(timer);signal?.removeEventListener('abort',stop);}
  }
  async function call({base,key,model,proto,prompt,image,session,signal,timeout=240000,stream=false,relay=false,
                       onProgress=()=>{},idle=75000,limit=2048,effort}) {
    const body=payload(proto,model,prompt,effort,image);
    for(const k of ['max_completion_tokens','max_output_tokens','max_tokens']) if(k in body) body[k]=limit;
    if(stream) body.stream=true;
    const [url,init]=request(base,proto,key,relay,body,session);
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
    let event='',tokens=null,cached=null,input=null,thought=null;
    function record(obj){
      const id=obj?.model;
      if(globalThis.GouziRelayPolicy?.modelId(id)&&!id.includes(key))returnedModel=id;
      const u=obj?.usage;
      const n=u?.output_tokens??u?.completion_tokens;
      const i=u?.input_tokens??u?.prompt_tokens;
      const t=u?.output_tokens_details?.reasoning_tokens??u?.completion_tokens_details?.reasoning_tokens;
      if(Number.isSafeInteger(i)&&i>=0)input=i;
      if(Number.isSafeInteger(t)&&t>=0)thought=t;
      const c=u?.input_tokens_details?.cached_tokens??u?.prompt_tokens_details?.cached_tokens??u?.cache_read_input_tokens;
      if(Number.isSafeInteger(n)&&n>=0)tokens=n;
      if(Number.isSafeInteger(c)&&c>=0)cached=c;
    }
    function line(text){
      if(text.startsWith('event:')){event=text.slice(6).trim();return;}
      if(!text.startsWith('data:'))return;
      const data=text.slice(5).trim();
      if(!data)return;
      if(data==='[DONE]'){terminal=true;return;}
      let obj;
      try{obj=unwrap(JSON.parse(data));if(!obj.type&&event)obj.type=event;event='';}catch{throw new Error('流式数据格式错误。');}
      if(!obj || obj.error || obj.response?.error || ['failed','cancelled'].includes(obj.status||obj.response?.status) || ['response.failed','response.cancelled','error'].includes(obj.type))throw new Error('接口返回流式错误。');
      if(obj.type==='response.incomplete'||obj.response?.status==='incomplete'||obj.status==='incomplete'||obj.delta?.stop_reason==='max_tokens'||['length','content_filter'].includes(obj.choices?.[0]?.finish_reason))
        throw new Error('生成不完整，请检查输出上限或内容限制。');
      record(obj.response||obj.message||obj);
      full=finalText(obj)||full;
      const d=delta(obj);
      if(d && first===null)first=Math.round(performance.now()-start);
      pieces+=d;
      if(obj.type==='response.completed'||obj.type==='message_stop'||obj.choices?.[0]?.finish_reason==='stop'){
        terminal=true;
      }
    }
    arm();
    try {
      progress('等待响应头');
      const res=await fetch(url,{...safe,...init,signal:ctrl.signal});
      received=true;
      if(!res.ok)throw Object.assign(new Error(status(res.status)),{status:res.status});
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
        if(count>16777216)throw new Error('响应过大，已停止读取。');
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
        try {obj=JSON.parse(raw);} catch {
          if(/^text\/plain/i.test(type) && /^[\s\d,;，；、]+$/u.test(raw))obj={output_text:raw};
          else throw new Error('接口未返回 JSON 或 SSE，请检查 API 路径。');
        }
        obj=unwrap(obj);
        record(obj);
        full=obj && (finalText(obj) || (Array.isArray(obj)&&obj.every(Number.isSafeInteger)?JSON.stringify(obj):''));
        if(!full&&obj && !obj.error && !obj.status && !obj.choices && ['numbers','values','sequence','integers','results'].some(k=>Array.isArray(obj[k])))full=JSON.stringify(obj);
      }
      const text=full||pieces;
      if(typeof text!=='string'||!text.trim())throw new Error('没有完整文本，可能已截断、拒答或协议不匹配。');
      return {text:text.replaceAll(key,'[已隐藏]').replace(/^\s*<think>[\s\S]*?<\/think>/i,''),returnedModel,tokens,cached,input,thought,transport:sse?'SSE':'JSON',latencyMs:Math.round(performance.now()-start),firstMs:first};
    } catch(e){
      if(signal?.aborted)throw new Error('检测已取消，已发送的请求仍可能计费。');
      if(reason)throw new Error(reason+'，未自动重发。');
      if(e instanceof TypeError || e.name==='AbortError')throw Object.assign(new Error('连接中断，可能是网络、跨域限制（CORS）或重定向。'),{blocked:e instanceof TypeError&&!received});
      throw e;
    } finally {
      clearTimeout(deadline);clearTimeout(timer);
      signal?.removeEventListener('abort',stop);
      if(reader)reader.cancel().catch(()=>{});
    }
  }
  const pause=(ms,signal)=>new Promise((ok,no)=>{
    if(signal?.aborted)return no(new Error('检测已取消。'));
    const stop=()=>{clearTimeout(timer);no(new Error('检测已取消。'));};
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);ok();},ms);
    signal?.addEventListener('abort',stop,{once:true});
  });
  /** 首次成功前依次协商连接方式、思考参数和接口格式，结果写回 conf。限流时等待后只重试一次。 */
  async function ask(conf,{key,prompt,image,session,signal,limit=8192,timeout,idle,onProgress,onWait=()=>{}}) {
    let waited=false;
    for(let guard=0;guard<6;guard++){
      try{
        const r=await call({base:conf.base,key,model:conf.model,proto:conf.proto,prompt,image,session,signal,relay:conf.relay,stream:true,limit,timeout,idle,effort:conf.effort,onProgress});
        conf.settled=true;return r;
      }catch(e){
        if(signal?.aborted)throw e;
        if(e.blocked&&!conf.settled&&conf.autoRoute&&!conf.relay){conf.relay=true;continue;}
        if(e.status===429&&!waited){waited=true;onWait();await pause(15000,signal);continue;}
        if(!conf.settled&&conf.autoEffort&&conf.effort==='off'&&[400,422].includes(e.status)){conf.effort='default';continue;}
        if(!conf.settled&&conf.auto&&[400,404,405].includes(e.status)&&!conf.tried){
          conf.tried=true;if(conf.autoEffort)conf.effort='off';
          conf.proto=conf.proto==='openai-chat'?(/claude/i.test(conf.model)?'anthropic':'openai-resp'):'openai-chat';continue;
        }
        throw e;
      }
    }
    throw new Error('接口多次拒绝请求，请手动指定接口格式。');
  }
  return { suggest,endpoint,payload,thinking,answer,delta,parse,status,call,ask,models,relayFor };
});
