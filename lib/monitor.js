// 匿名检测统计与降智时序判断。计算函数不依赖存储，便于测试复算。
import fingerprint from '../assets/fingerprint.js';
export const PROVIDERS=['gpt','claude','gemini'];
export const SYMPTOMS=['thinking','memory','quality','speed','refusal'];
export const HOUR=3600;
// 近 2 小时窗口至少 12 份、基线至少 60 份，才给出满血率。份数按来源去重：同一来源在一小时内对同一家只算一份
export const MIN_WINDOW=12,MIN_BASE=60,VOTE_WINDOW=5400;

const SCHEMA=[
  `CREATE TABLE IF NOT EXISTS detections(t INTEGER NOT NULL,hour INTEGER NOT NULL,method TEXT NOT NULL,ref TEXT NOT NULL,family TEXT NOT NULL,
    verdict TEXT NOT NULL,top TEXT NOT NULL,ability INTEGER,tps REAL,ttft INTEGER,thought INTEGER,visitor TEXT NOT NULL,UNIQUE(visitor,hour,ref,method))`,
  'CREATE INDEX IF NOT EXISTS detections_hour ON detections(family,hour)',
  'CREATE TABLE IF NOT EXISTS totals(ref TEXT NOT NULL,family TEXT NOT NULL,verdict TEXT NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(ref,verdict))',
  'CREATE TABLE IF NOT EXISTS votes(t INTEGER NOT NULL,slot INTEGER NOT NULL,provider TEXT NOT NULL,kind TEXT NOT NULL,symptom TEXT,visitor TEXT NOT NULL,UNIQUE(visitor,slot,provider))',
  'CREATE INDEX IF NOT EXISTS votes_t ON votes(provider,t)',
  'CREATE TABLE IF NOT EXISTS quota(t INTEGER NOT NULL,day INTEGER NOT NULL,plan TEXT NOT NULL,win TEXT NOT NULL,total REAL NOT NULL,visitor TEXT NOT NULL,UNIQUE(visitor,day,plan,win))',
  'CREATE INDEX IF NOT EXISTS quota_t ON quota(t)',
  'CREATE TABLE IF NOT EXISTS salts(day INTEGER PRIMARY KEY,salt TEXT NOT NULL)',
];
const ready=new WeakSet();
export async function database(env){
  const db=env?.GOUZIKIT_DB;
  if(!db)return null;
  if(!ready.has(db)){await db.batch(SCHEMA.map(q=>db.prepare(q)));ready.add(db);}
  return db;
}
// 仅用于同一天内去重。盐值每天随机生成，次日删除，之后无法还原或关联来源。
export async function visitor(request,db,now){
  const ip=request.headers.get('cf-connecting-ip')||'local',day=Math.floor(now/86400);
  const fresh=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  await db.batch([db.prepare('INSERT OR IGNORE INTO salts(day,salt) VALUES(?,?)').bind(day,fresh),db.prepare('DELETE FROM salts WHERE day<?').bind(day)]);
  const {salt}=await db.prepare('SELECT salt FROM salts WHERE day=?').bind(day).first();
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(salt),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const mac=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(mac).slice(0,12),x=>x.toString(16).padStart(2,'0')).join('');
}

const finite=(v,min,max)=>v===null||v===undefined?null:typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:undefined;
export function validDetection(input,ids){
  const allowed=['method','ref','verdict','top','ability','tps','ttft','thought'];
  if(!input||typeof input!=='object'||Object.keys(input).some(k=>!allowed.includes(k)))return null;
  if(!['api','manual'].includes(input.method)||!['match','near','mismatch','unset'].includes(input.verdict))return null;
  if(!ids.has(input.top)||(input.verdict==='unset'?input.ref!=='':!ids.has(input.ref)))return null;
  const ability=finite(input.ability,0,100),tps=finite(input.tps,.1,5000),ttft=finite(input.ttft,1,240000),thought=finite(input.thought,0,1e6);
  if([ability,tps,ttft,thought].includes(undefined))return null;
  return {method:input.method,ref:input.ref,verdict:input.verdict,top:input.top,ability:ability===null?null:Math.round(ability),
    tps,ttft:ttft===null?null:Math.round(ttft),thought:thought===null?null:Math.round(thought),family:fingerprint.family(input.ref||input.top)};
}

// 满血：指纹一致，或相近且能力快检达到 70 分。能力快检低于 50 分一律不算。
export const isFull=r=>(r.verdict==='match'&&(r.ability===null||r.ability>=50))||(r.verdict==='near'&&r.ability!==null&&r.ability>=70);

// 与 isFull 相同的判断，供数据库直接计数
export const FULL_SQL="((verdict='match' AND (ability IS NULL OR ability>=50)) OR (verdict='near' AND ability>=70))";

// 二项分布下尾概率 P(X<=k)，样本少时比正态近似可靠
export function tail(k,n,p){
  let term=n*Math.log(1-p),sum=Math.exp(term);
  for(let i=1;i<=k;i++){term+=Math.log((n-i+1)/i*p/(1-p));sum+=Math.exp(term);}
  return Math.min(1,sum);
}

/** 每行是一个来源在一小时内对一家的检测：good 为满血条数，占多数才算满血，一人一票。返回 {hour,full,n}。 */
export function ballots(rows){
  const hours=new Map();
  for(const r of rows){
    const g=hours.get(r.hour)||{hour:r.hour,full:0,n:0};
    g.n++;if(r.good*2>r.n)g.full++;hours.set(r.hour,g);
  }
  return [...hours.values()];
}

/** rows: {hour,full,n}，hour 为 Unix 小时序号。返回每小时的 2 小时窗口满血率、基线与报警段。 */
export function series(rows,nowHour,span=720){
  const first=nowHour-span-15*24,size=nowHour-first+2,full=new Float64Array(size),n=new Float64Array(size);
  for(const r of rows){const i=r.hour-first+1;if(i>0&&i<size){full[i]+=r.full;n[i]+=r.n;}}
  for(let i=1;i<size;i++){full[i]+=full[i-1];n[i]+=n[i-1];}
  const sum=(from,to)=>{const a=Math.max(0,from-first),b=to-first+1;return {full:full[b]-full[a],n:n[b]-n[a]};};
  const points=[];
  for(let h=nowHour-span+1;h<=nowHour;h++){
    const w=sum(h-1,h),b=sum(h-2-14*24,h-2);
    const rate=w.n>=MIN_WINDOW?w.full/w.n:null,base=b.n>=MIN_BASE?b.full/b.n:null;
    let state='none';
    if(rate!==null)state='ok';
    if(rate!==null&&base!==null){
      const drop=base-rate,p=drop>=.06?tail(w.full,w.n,Math.min(.97,base)):1;
      // 30 天约 720 个窗口，按此阈值纯随机误报平均每月不到一次
      if(p<2e-4&&drop>=.1)state='alarm';
      else if(p<.02)state='watch';
    }
    points.push({t:h*HOUR,rate,base,n:w.n,state});
  }
  const alarms=[];
  for(const p of points){
    if(p.state!=='alarm')continue;
    const last=alarms.at(-1);
    // 间隔不超过 1 小时视为同一次
    if(last&&p.t-last.end<=2*HOUR){last.end=p.t;if(p.rate<last.low){last.low=p.rate;last.base=p.base;}}
    else alarms.push({start:p.t-HOUR,end:p.t,low:p.rate,base:p.base});
  }
  for(const a of alarms){a.level=a.base-a.low>=.2?'severe':'mild';a.active=a.end>=(nowHour-1)*HOUR;a.end+=HOUR;}
  return {points,alarms:alarms.reverse()};
}
export function median(list){
  const a=[...list].sort((x,y)=>x-y),m=a.length>>1;
  return a.length?a.length%2?a[m]:(a[m-1]+a[m])/2:null;
}
export const quantile=(list,p)=>{const a=[...list].sort((x,y)=>x-y);return a.length?a[Math.min(a.length-1,Math.floor(p*a.length))]:null;};

/** rows: {ref,hour,tps,ttft,ability}。只含指纹一致或相近的 API 样本。 */
export function speeds(rows,nowHour){
  const MIN=5,groups=new Map();
  for(const r of rows){if(!groups.has(r.ref))groups.set(r.ref,[]);groups.get(r.ref).push(r);}
  const pick=(list,key)=>list.map(r=>r[key]).filter(v=>v!==null&&v!==undefined);
  const mid=list=>list.length>=MIN?median(list):null;
  return [...groups].map(([ref,list])=>{
    const since=h=>list.filter(r=>r.hour>nowHour-h);
    const metric=key=>({h24:mid(pick(since(24),key)),d7:mid(pick(since(168),key)),d14:mid(pick(list,key)),
      p25:list.length>=20?quantile(pick(list,key),.25):null,p75:list.length>=20?quantile(pick(list,key),.75):null,
      days:Array.from({length:14},(_,i)=>{const end=nowHour-(13-i)*24;return {t:end*HOUR,v:mid(pick(list.filter(r=>r.hour>end-24&&r.hour<=end),key))};}),
      hours:Array.from({length:24},(_,i)=>{const h=nowHour-23+i;return {t:h*HOUR,v:mid(pick(list.filter(r=>r.hour>h-2&&r.hour<=h),key))};})});
    const avg=a=>a.length>=MIN?a.reduce((s,v)=>s+v,0)/a.length:null;
    return {ref,n:list.length,tps:metric('tps'),ttft:metric('ttft'),ability:{h24:avg(pick(since(24),'ability')),d7:avg(pick(since(168),'ability'))}};
  }).filter(m=>m.n>=MIN).sort((a,b)=>b.n-a.n).slice(0,12);
}
