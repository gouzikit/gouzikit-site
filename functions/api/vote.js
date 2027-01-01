// 社区体感反馈。有数据库时统计近 24 小时，同一来源每 90 分钟可投一次。
import {json,sameOrigin,readJson} from '../../lib/edge.js';
import {database,visitor,SYMPTOMS,VOTE_WINDOW} from '../../lib/monitor.js';
const allowed=new Set(['claude','openai','gpt','gemini','deepseek']);
const local=new Map();
const valid=v=>Number.isSafeInteger(v)&&v>=0;
export async function onRequest({request,env}) {
  const write=request.method==='POST';
  if(!write && request.method!=='GET')return json({ok:false},405);
  let model,kind,symptom=null;
  if(write){
    if(!sameOrigin(request))return json({ok:false},403);
    try{
      const input=await readJson(request,512);
      model=input.model;
      kind=input.kind;
      if(input.symptom!==undefined)symptom=input.symptom;
    }catch{return json({ok:false},400);}
    if(!['ok','degraded'].includes(kind)||(symptom!==null&&(kind!=='degraded'||!SYMPTOMS.includes(symptom))))return json({ok:false},400);
  }else model=new URL(request.url).searchParams.get('model')??'claude';
  if(!allowed.has(model))return json({ok:false},400);
  const day=new Date().toISOString().slice(0,10);
  try{
    const db=await database(env);
    if(db){
      const now=Math.floor(Date.now()/1000),provider=model==='openai'?'gpt':model;
      let accepted;
      if(write){
        const who=await visitor(request,db,now);
        const recent=await db.prepare('SELECT 1 x FROM votes WHERE visitor=? AND provider=? AND t>?').bind(who,provider,now-VOTE_WINDOW).first();
        accepted=!recent;
        if(accepted)await db.batch([
          db.prepare('INSERT OR IGNORE INTO votes(t,slot,provider,kind,symptom,visitor) VALUES(?,?,?,?,?,?)').bind(now,Math.floor(now/VOTE_WINDOW),provider,kind,symptom,who),
          db.prepare('DELETE FROM votes WHERE t<?').bind(now-30*86400),
        ]);
      }
      const {results}=await db.prepare('SELECT kind,COUNT(*) n FROM votes WHERE provider=? AND t>? GROUP BY kind').bind(provider,now-86400).all();
      const counts={ok:0,degraded:0};
      for(const r of results)counts[r.kind]=r.n;
      return json({ok:true,model,window:'24h',counts,persisted:true,...(write?{accepted}:{})});
    }
    // New namespace deliberately excludes earlier seeded totals. Local fallback is per isolate.
    const key='pulse:v2:'+day+':'+model,kv=env?.GOUZIKIT_KV;
    if(local.size>12)local.clear();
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
