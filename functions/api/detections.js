// GET：全站检测汇总。POST：提交一条匿名检测结果，不含密钥、接口地址、型号原名和回答正文。
import {json,sameOrigin,readJson} from '../../lib/edge.js';
import {database,visitor,validDetection,HOUR} from '../../lib/monitor.js';
import {ids as known} from '../../lib/reference-ids.js';
const ids=new Set(known);
export async function onRequest({request,env}){
  if(!['GET','POST'].includes(request.method))return json({ok:false},405);
  let row;
  if(request.method==='POST'){
    if(!sameOrigin(request))return json({ok:false},403);
    try{row=validDetection(await readJson(request,1024),ids);}catch{}
    if(!row)return json({ok:false},400);
  }
  try{
    const db=await database(env);
    if(!db)return json({ok:true,enabled:false});
    if(row){
      const now=Math.floor(Date.now()/1000);
      const who=await visitor(request,db,now);
      // 同一来源一天最多计入 40 条；同一小时、同一型号只计一次
      const used=await db.prepare('SELECT COUNT(*) n FROM detections WHERE visitor=?').bind(who).first();
      if(used.n>=40)return json({ok:true,enabled:true,counted:false});
      const done=await db.prepare('INSERT OR IGNORE INTO detections(t,hour,method,ref,family,verdict,top,ability,tps,ttft,thought,visitor) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(now,Math.floor(now/HOUR),row.method,row.ref,row.family,row.verdict,row.top,row.ability,row.tps,row.ttft,row.thought,who).run();
      if(!done.meta.changes)return json({ok:true,enabled:true,counted:false});
      await db.batch([
        db.prepare('INSERT INTO totals(ref,family,verdict,n) VALUES(?,?,?,1) ON CONFLICT(ref,verdict) DO UPDATE SET n=n+1').bind(row.ref,row.family,row.verdict),
        db.prepare('DELETE FROM detections WHERE t<?').bind(now-50*86400),
      ]);
      return json({ok:true,enabled:true,counted:true});
    }
    const {results}=await db.prepare('SELECT ref,verdict,n FROM totals').all();
    const models=new Map(),verdicts={match:0,near:0,mismatch:0,unset:0};
    for(const r of results){
      if(!Object.hasOwn(verdicts,r.verdict))continue;
      verdicts[r.verdict]+=r.n;
      if(!r.ref)continue;
      if(!models.has(r.ref))models.set(r.ref,{ref:r.ref,match:0,near:0,mismatch:0});
      models.get(r.ref)[r.verdict]+=r.n;
    }
    return json({ok:true,enabled:true,asOf:new Date().toISOString(),total:Object.values(verdicts).reduce((a,b)=>a+b,0),verdicts,
      models:[...models.values()].sort((a,b)=>b.match+b.near+b.mismatch-a.match-a.near-a.mismatch).slice(0,60)});
  }catch{return json({ok:false,error:'storage unavailable'},503);}
}
