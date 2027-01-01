// GET /api/monitor：降智监测公开只读接口。样本不足时明确返回 collecting，不估算。
import {headers,json} from '../../lib/edge.js';
import {database,series,speeds,isFull,PROVIDERS,SYMPTOMS,HOUR,MIN_WINDOW,MIN_BASE} from '../../lib/monitor.js';
const note='满血率来自本站匿名检测汇总，仅反映群体表现，不代表厂商官方结论。';
export async function onRequest({request,env}){
  if(request.method!=='GET')return json({ok:false},405);
  const now=Math.floor(Date.now()/1000),hour=Math.floor(now/HOUR);
  const empty=()=>({state:'collecting',current:null,day:null,samples24h:0,points:[],alarms:[]});
  const body={ok:true,enabled:false,generatedAt:new Date(now*1000).toISOString(),minimum:{window:MIN_WINDOW,baseline:MIN_BASE},note,
    providers:Object.fromEntries(PROVIDERS.map(p=>[p,empty()])),votes:{},speeds:[]};
  try{
    const db=await database(env);
    if(db){
      body.enabled=true;
      const [rows,votes,api]=(await db.batch([
        db.prepare("SELECT family,hour,verdict,ability,COUNT(*) n FROM detections WHERE hour>? AND family IN ('gpt','claude','gemini') AND verdict!='unset' GROUP BY family,hour,verdict,ability").bind(hour-720-15*24),
        db.prepare('SELECT provider,kind,symptom,COUNT(*) n FROM votes WHERE t>? GROUP BY provider,kind,symptom').bind(now-86400),
        db.prepare("SELECT ref,hour,tps,ttft,ability FROM detections WHERE method='api' AND verdict IN ('match','near') AND hour>? ORDER BY t DESC LIMIT 20000").bind(hour-14*24),
      ])).map(r=>r.results);
      for(const p of PROVIDERS){
        const grouped=new Map();
        for(const r of rows){
          if(r.family!==p)continue;
          const g=grouped.get(r.hour)||{hour:r.hour,full:0,n:0};
          g.n+=r.n;if(isFull(r))g.full+=r.n;grouped.set(r.hour,g);
        }
        const list=[...grouped.values()],{points,alarms}=series(list,hour),last=points.at(-1);
        const day=list.filter(r=>r.hour>hour-24).reduce((a,r)=>({full:a.full+r.full,n:a.n+r.n}),{full:0,n:0});
        body.providers[p]={state:last.rate===null||last.base===null?'collecting':last.state,current:last.rate===null?null:last,
          day:day.n>=MIN_WINDOW?day.full/day.n:null,samples24h:day.n,
          points:points.slice(-24),
          days:Array.from({length:30},(_,i)=>{const end=hour-(29-i)*24,w=list.filter(r=>r.hour>end-24&&r.hour<=end).reduce((a,r)=>({full:a.full+r.full,n:a.n+r.n}),{full:0,n:0});
            return {t:end*HOUR,rate:w.n>=MIN_WINDOW?w.full/w.n:null,n:w.n,state:alarms.some(a=>a.end>(end-24)*HOUR&&a.start<=end*HOUR)?'alarm':w.n>=MIN_WINDOW?'ok':'none'};}),
          alarms:alarms.slice(0,50)};
        const mine=votes.filter(v=>v.provider===p),total=k=>mine.filter(v=>v.kind===k).reduce((a,v)=>a+v.n,0);
        body.votes[p]={ok:total('ok'),degraded:total('degraded'),symptoms:Object.fromEntries(SYMPTOMS.map(s=>[s,mine.filter(v=>v.symptom===s).reduce((a,v)=>a+v.n,0)]))};
      }
      body.speeds=speeds(api,hour);
    }
    return new Response(JSON.stringify(body),{headers:{...headers,'Cache-Control':'public, max-age=60','Access-Control-Allow-Origin':'*','Cross-Origin-Resource-Policy':'cross-origin'}});
  }catch{return json({ok:false,error:'storage unavailable'},503);}
}
