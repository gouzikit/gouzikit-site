import {json,sameOrigin,readJson} from '../../lib/edge.js';
const allowed=new Set(['claude','openai','gemini','deepseek']);
const local=new Map();
const valid=v=>Number.isSafeInteger(v)&&v>=0;
export async function onRequest({request,env}) {
  const write=request.method==='POST';
  if(!write && request.method!=='GET')return json({ok:false},405);
  let model,kind;
  if(write){
    if(!sameOrigin(request))return json({ok:false},403);
    try{
      const input=await readJson(request,512);
      model=input.model;
      kind=input.kind;
    }catch{return json({ok:false},400);}
    if(!['ok','degraded'].includes(kind))return json({ok:false},400);
  }else model=new URL(request.url).searchParams.get('model')??'claude';
  if(!allowed.has(model))return json({ok:false},400);
  const day=new Date().toISOString().slice(0,10);
  // New namespace deliberately excludes earlier seeded totals. Local fallback is per isolate.
  const key='pulse:v2:'+day+':'+model,kv=env?.GOUZIKIT_KV;
  if(local.size>12)local.clear();
  try{
    const counts=(kv?await kv.get(key,'json'):local.get(key))??{ok:0,degraded:0};
    if(!valid(counts.ok)||!valid(counts.degraded))throw Error();
    const next={ok:counts.ok,degraded:counts.degraded};
    if(write){
      next[kind]++;
      if(kv)await kv.put(key,JSON.stringify(next),{expirationTtl:172800});
      else local.set(key,next);
    }
    return json({ok:true,model,day,counts:next,persisted:!!kv});
  }catch{return json({ok:false,error:'storage unavailable'},503);}
}
