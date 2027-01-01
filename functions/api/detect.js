import {json,headers,sameOrigin,readJson} from '../../lib/edge.js';
import {allowed} from '../../lib/probe-pins.js';

import '../../assets/relay-policy.js';
const {publicBase,modelId}=globalThis.GouziRelayPolicy;
const pinned=new Set(allowed);
// Custom names rely on Cloudflare edge fetch's network-level private address block.
// Outside that runtime only fixed production endpoints can be reached.
const presets = new Set(['https://gouziapi.com/v1','https://api.openai.com/v1','https://api.anthropic.com/v1',
  'https://openrouter.ai/api/v1','https://api.deepseek.com/v1','https://api.x.ai/v1','https://api.moonshot.cn/v1']);
const bursts=new Map();
function throttled(request){
  const client=request.headers.get('cf-connecting-ip');
  if(!client || !request.cf?.colo)return false;
  const minute=Math.floor(Date.now()/60000);
  let slot=bursts.get(client);
  if(slot?.minute!==minute){
    if(bursts.size>=2048)bursts.delete(bursts.keys().next().value);
    slot={minute,count:0};
    bursts.set(client,slot);
  }
  return ++slot.count>24;
}
const paths={'openai-chat':'chat/completions','openai-resp':'responses',anthropic:'messages'};
async function validatedBody(body,proto) {
  if(body===null)return null;
  if(!modelId(body?.model))throw Error();
  const input=proto==='openai-resp'?body.input:body.messages?.[0]?.content;
  if(typeof input!=='string'||input.length>6000)throw Error();
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input));
  if(!pinned.has(Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')))throw Error();
  const limit=proto==='openai-resp'?'max_output_tokens':proto==='openai-chat'&&'max_completion_tokens' in body?'max_completion_tokens':'max_tokens';
  if(![2048,4096,8192].includes(body[limit]))throw Error();
  const levels=['none','low','medium','high'],extra={};
  if(proto==='openai-chat'&&levels.includes(body.reasoning_effort))extra.reasoning_effort=body.reasoning_effort;
  if(proto==='openai-resp'&&levels.includes(body.reasoning?.effort))extra.reasoning={effort:body.reasoning.effort};
  if(proto==='anthropic'&&body.thinking?.type==='disabled')extra.thinking={type:'disabled'};
  if(proto==='anthropic'&&levels.slice(1).includes(body.output_config?.effort))extra.output_config={effort:body.output_config.effort};
  return {model:body.model,[limit]:body[limit],stream:body.stream===true,...extra,
    ...(proto==='openai-resp'?{input}:{messages:[{role:'user',content:input}]})};
}
export async function onRequest({request}) {
  if(request.method!=='POST'){
    const res=json({error:'POST required'},405);
    res.headers.set('Allow','POST');
    res.headers.set('X-GK-Relay-Scope',request.cf?.colo?'public-https':'presets');
    return res;
  }
  if(!sameOrigin(request)||request.headers.get('X-GK-Relay')!=='once')return json({error:'consent required'},403);
  const auth=request.headers.get('Authorization')||'';
  if(!/^Bearer [!-~]{1,1024}$/.test(auth))return json({error:'temporary key required'},401);
  let input,body;
  try{
    input=await readJson(request,18000);
    if(!publicBase(input.target)||!Object.hasOwn(paths,input.proto))throw Error();
    const host=new URL(input.target).hostname;
    if(host===new URL(request.url).hostname || (!request.cf?.colo && !presets.has(input.target)))throw Error();
    if(host==='api.anthropic.com'&&input.proto!=='anthropic')throw Error();
    body=await validatedBody(input.body,input.proto);
  }catch{return json({error:'unsupported settings or probe'},400);}
  if(throttled(request))return json({error:'relay rate limit'},429);
  const url=input.target+'/'+(body===null?'models':paths[input.proto]);
  const authHeaders=input.proto==='anthropic'
    ? {'x-api-key':auth.slice(7),'anthropic-version':'2023-06-01'}:{Authorization:auth};
  const ctrl=new AbortController();
  const cancel=()=>ctrl.abort();
  const timer=setTimeout(cancel,65000);
  request.signal?.addEventListener('abort',cancel,{once:true});
  try{
    const res=await fetch(url,{method:body===null?'GET':'POST',redirect:'error',signal:ctrl.signal,
      headers:{...authHeaders,'Content-Type':'application/json','Cache-Control':'no-store'},
      ...(body?{body:JSON.stringify(body)}:{})});
    if(!res.ok){
      res.body?.cancel().catch(()=>{});
      return json({error:'upstream rejected request'},[400,401,402,403,404,405,413,422,429,503,504].includes(res.status)?res.status:502);
    }
    const type=(res.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    if(!['application/json','text/event-stream','text/plain','application/octet-stream'].includes(type)||!res.body){
      res.body?.cancel().catch(()=>{});
      return json({error:'unexpected upstream response'},502);
    }
    // Never pass Set-Cookie, access control, Location or response metadata to the client.
    let length=0;
    const reader=res.body.getReader();
    const bounded=new ReadableStream({
      async pull(controller){
        const {value,done}=await reader.read();
        if(done)return controller.close();
        length+=value.byteLength;
        if(length>4194304){
          controller.error(new Error('Response too large'));
          return reader.cancel();
        }
        controller.enqueue(value);
      },
      cancel(){return reader.cancel();}
    });
    return new Response(bounded,{headers:{...headers,'Content-Type':type,'Content-Security-Policy':"default-src 'none'; sandbox"}});
  }catch{return json({error:'upstream unavailable'},ctrl.signal.aborted?504:502);}
  finally{clearTimeout(timer);request.signal?.removeEventListener('abort',cancel);}
}
