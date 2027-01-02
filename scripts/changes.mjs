// 模型目录变动：对比前后两次同步，记录价格变化、分数变化、新上架和移除，并生成 RSS。
// 首次从提交历史补录：node scripts/changes.mjs --seed
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const DAYS=365,MAX=3000;
const price=m=>[m.priceInUsd??null,m.priceOutUsd??null];
const known=p=>p.every(Number.isFinite);
const AXES=['coding','agent','reasoning','webdev','antiHallucination'];
/** 综合分变动 0.5 分或任一维度变动 1 分才记录。旧快照没有 basis，口径不同，不比较。 */
export function scoreChange(o,m){
  if(!o.basis||!m.basis)return null;
  const pick=x=>k=>x.scores?.[k]??null,a=pick(o),b=pick(m),axes={};
  for(const k of AXES)if(a(k)!==b(k)&&(a(k)===null||b(k)===null||Math.abs(a(k)-b(k))>=1))axes[k]=[a(k),b(k)];
  const from=a('overall'),to=b('overall');
  if(from===to&&!Object.keys(axes).length)return null;
  if(from!==null&&to!==null&&Math.abs(from-to)<0.5&&!Object.keys(axes).length)return null;
  const self=x=>JSON.stringify(AXES.map(k=>x.basis[k]?.self??null)),ref=x=>JSON.stringify(AXES.map(k=>x.basis[k]?.ref??null)),src=x=>JSON.stringify(AXES.map(k=>(x.basis[k]?.parts||[]).map(p=>p.source).sort()));
  const why=[...(src(o)!==src(m)?['src']:ref(o)!==ref(m)?['ref']:[]),...(self(o)!==self(m)?['self']:[])];
  return {from:[from],to:[to],axes,why};
}
export function diff(before,after,t){
  const old=new Map(before.map(m=>[m.openrouterId,m])),now=new Map(after.map(m=>[m.openrouterId,m])),out=[];
  // 目录突然缺了一大截多半是接口异常，不当作批量下架
  if(!before.length||after.length<before.length*0.8)return out;
  for(const [key,m] of now){
    const o=old.get(key),base={t,id:m.id,name:m.name,vendor:m.vendor,region:m.region,open:!!m.openWeight};
    if(!o)out.push({...base,type:'new',to:price(m)});
    else if(known(price(o))&&known(price(m))&&price(o).some((v,i)=>v!==price(m)[i]))out.push({...base,type:'price',from:price(o),to:price(m)});
    const s=o&&scoreChange(o,m);if(s)out.push({...base,type:'score',...s});
  }
  for(const [key,m] of old)if(!now.has(key))out.push({t,id:m.id,name:m.name,vendor:m.vendor,region:m.region,open:!!m.openWeight,type:'gone',from:price(m)});
  return out;
}
/** 短暂消失又回来的型号不算变动：撤掉 3 天内的移除记录，也不再记新上架。 */
export function merge(events,fresh,t){
  let list=[...events];const keep=[];
  for(const e of fresh){
    const i=e.type==='new'?list.findIndex(x=>x.type==='gone'&&x.id===e.id&&Date.parse(e.t)-Date.parse(x.t)<3*864e5):-1;
    if(i<0){keep.push(e);continue;}
    const [gone]=list.splice(i,1);if(known(gone.from)&&known(e.to)&&gone.from.some((v,k)=>v!==e.to[k]))keep.push({...e,type:'price',from:gone.from});
  }
  return [...keep,...list].filter(e=>Date.parse(t)-Date.parse(e.t)<DAYS*864e5).slice(0,MAX);
}
const esc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'})[c]);
const usd=p=>p?.every(Number.isFinite)?`输入 $${p[0]} / 输出 $${p[1]}（每百万 Token）`:'价格未公布';
export function rss(data){
  const pts=p=>p[0]===null?'未评分':p[0]+' 分';
  const title=e=>e.type==='score'?`${e.name} 分数变化`:e.type==='price'?`${e.name} 调价`:e.type==='new'?`${e.name} 上架`:`${e.name} 已从目录移除`;
  const text=e=>e.type==='score'?`综合 ${pts(e.from)} → ${pts(e.to)}`:e.type==='price'?`${usd(e.from)} → ${usd(e.to)}`:e.type==='new'?usd(e.to):'OpenRouter 目录中已查不到该型号。';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>GouziKit 模型变动</title><link>https://gouzikit.com/changes/</link><description>模型价格变化、分数变化、新上架与移除</description><language>zh-CN</language>\n${data.events.slice(0,60).map(e=>`<item><title>${esc(title(e))}</title><link>https://gouzikit.com/changes/</link><guid isPermaLink="false">${esc(`${e.type}:${e.id}:${e.t}`)}</guid><pubDate>${new Date(e.t).toUTCString()}</pubDate><description>${esc(`${e.vendor} · ${text(e)}`)}</description></item>`).join('\n')}\n</channel></rss>\n`;
}
export function save(data,root){
  fs.writeFileSync(root+'/data/changes.json',JSON.stringify({...data,events:undefined}).slice(0,-1)+',"events":[\n'+data.events.map(e=>JSON.stringify(e)).join(',\n')+'\n]}\n');
  fs.writeFileSync(root+'/changes.xml',rss(data));
}
export function update(before,after,t,root){
  let old={since:t,events:[]};
  try{const v=JSON.parse(fs.readFileSync(root+'/data/changes.json','utf8'));if(Array.isArray(v.events))old=v;}catch{/* 首次运行 */}
  const data={updatedAt:t,since:old.since,events:merge(old.events,diff(before,after,t),t)};save(data,root);return data;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href&&process.argv.includes('--seed')){
  const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:64e6}),root=process.cwd();
  let prev=null,data=null;
  for(const c of git('log','--reverse','--format=%H','--','data/live-data.json').trim().split(/\s+/)){
    let d;try{d=JSON.parse(git('show',c+':data/live-data.json'));}catch{continue;}
    const t=d.meta?.syncedAt;if(!t||!Array.isArray(d.models)||!d.models[0]?.openrouterId)continue;
    if(!data)data={updatedAt:t,since:t,events:[]};else if(Date.parse(t)>Date.parse(data.updatedAt))data={updatedAt:t,since:data.since,events:merge(data.events,diff(prev,d.models,t),t)};
    prev=d.models;
  }
  save(data,root);const n={};for(const e of data.events)n[e.type]=(n[e.type]||0)+1;console.log(data.since,data.updatedAt,n,data.events.filter(e=>e.type==='price').slice(0,4));
}
