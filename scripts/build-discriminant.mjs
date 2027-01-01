// 离线构建指纹判别权重。训练只用上游参照回复，留出回复仅用于核对判定档位。
// 用法：node scripts/build-discriminant.mjs <dubias 固定版本目录>
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import fp from '../assets/fingerprint.js';
import api from '../assets/model-api.js';
const root=process.argv[2];
assert(root,'请提供 dubias 固定版本目录');
const LAMBDA=.1,D=355;
const sha=b=>createHash('sha256').update(b).digest('hex');
const bank=await fp.verify(Buffer.from(read('data/fingerprints-v1.json','utf8').replaceAll('\r\n','\n')));
const verified=(name,hash)=>{const b=Buffer.from(read(join(root,name),'utf8').replaceAll('\r\n','\n'));assert.equal(sha(b),hash,name);return b.toString('utf8');};
const lines=s=>s.trim().split('\n').map(l=>JSON.parse(l));
const reference=lines(verified('data/unified_reference.jsonl',bank.hashes['unified_reference.jsonl']));
const suite=JSON.parse(verified('data/enrollment-suite.json',bank.hashes['enrollment-suite.json']));
const holdout=lines(verified('holdout/samples.jsonl','0fa2d267919ba02e133805244aa25657be4203838ee2a744ae1b8915a2e464af'));
const ids=bank.models.map(m=>m.id),index=new Map(ids.map((id,i)=>[id,i])),K=ids.length;

const train=[];
for(const b of reference)for(const s of b.samples){
  const x=fp.extract(api.parse(s.text));
  if(x.valid&&x.nums.length>=80)train.push({c:index.get(b.model.id),x:fp.embed(fp.profile(x.nums))});
}
const mean=Array.from({length:K},()=>new Float64Array(D)),count=new Float64Array(K);
for(const t of train){count[t.c]++;for(let i=0;i<D;i++)mean[t.c][i]+=t.x[i];}
assert(count.every(n=>n>=3),'每个型号至少需要 3 份可用回复');
mean.forEach((m,c)=>m.forEach((_,i)=>{m[i]/=count[c];}));
// 合并类内协方差，向对角线收缩
const A=new Float64Array(D*D);
for(const t of train)for(let i=0;i<D;i++){
  const a=t.x[i]-mean[t.c][i];
  if(a)for(let j=0;j<=i;j++)A[i*D+j]+=a*(t.x[j]-mean[t.c][j]);
}
let trace=0;
for(let i=0;i<D;i++)for(let j=0;j<=i;j++){A[i*D+j]/=train.length-K;if(i===j)trace+=A[i*D+i];}
for(let i=0;i<D;i++)for(let j=0;j<=i;j++)A[i*D+j]=A[i*D+j]*(1-LAMBDA)+(i===j?LAMBDA*trace/D:0);
const L=new Float64Array(D*D);
for(let i=0;i<D;i++)for(let j=0;j<=i;j++){
  let s=A[i*D+j];for(let k=0;k<j;k++)s-=L[i*D+k]*L[j*D+k];
  L[i*D+j]=i===j?Math.sqrt(s):s/L[j*D+j];
}
const solve=m=>{
  const y=new Float64Array(D),w=new Float64Array(D);
  for(let i=0;i<D;i++){let s=m[i];for(let k=0;k<i;k++)s-=L[i*D+k]*y[k];y[i]=s/L[i*D+i];}
  for(let i=D-1;i>=0;i--){let s=y[i];for(let k=i+1;k<D;k++)s-=L[k*D+i]*w[k];w[i]=s/L[i*D+i];}
  return w;
};
const W=mean.map(solve),bias=W.map((w,c)=>-w.reduce((s,v,i)=>s+v*mean[c][i],0)/2);
const peak=Math.max(...W.map(w=>w.reduce((m,v)=>Math.max(m,Math.abs(v)),0))),scale=peak/32767;
const q=new Int16Array(K*D);
W.forEach((w,c)=>w.forEach((v,i)=>{q[c*D+i]=Math.round(v/scale);}));

// 只收录没有系统提示、没有前缀的公开探针
const probes=suite.filter(p=>!p.system&&!p.user_prefix).map(p=>({id:p.challenge_id,count:p.expected_count,
  lang:/[\u4e00-\u9fff]/.test(p.prompt)?'中文':/[\u0400-\u04ff]/.test(p.prompt)?'Русский':/[\u3040-\u30ff]/.test(p.prompt)?'日本語':'English',prompt:p.prompt}));
assert(probes.length>=6);
const model={schema:1,revision:bank.revision,reference:bank.hashes['unified_reference.jsonl'],lambda:LAMBDA,trained:train.length,
  ids,scale,weights:Buffer.from(q.buffer).toString('base64'),bias:bias.map(v=>Number(v.toFixed(5))),probes};

// 判定档位核对：同一留出型号随机组成 1、2、3 批
const lda=fp.loadDiscriminant(model),first=new Map();
for(const r of holdout){if(r.status!=='accepted')continue;const o=first.get(r.sample_id);if(!o||o.attempt>r.attempt)first.set(r.sample_id,r);}
const by=new Map();
for(const r of first.values()){
  if(!index.has(r.model))continue;
  const x=fp.extract(api.parse(r.text));
  if(!x.valid||!fp.enough(x.nums.length,r.expected_count))continue;
  if(!by.has(r.model))by.set(r.model,[]);
  by.get(r.model).push({counts:fp.profile(x.nums),expected:r.expected_count,valid:true});
}
let seed=7;const rnd=()=>(seed=(seed*1664525+1013904223)>>>0)/2**32;
const calibration={};
for(const k of [1,2,3]){
  const tally={same:{match:0,near:0,mismatch:0},other:{match:0,near:0,mismatch:0},sibling:{match:0,near:0,mismatch:0}};
  let trials=0,top1=0;
  for(const [id,list] of by){
    if(list.length<k)continue;
    const reps=k===1?list.length:Math.min(40,list.length*4);
    for(let t=0;t<reps;t++){
      const pick=new Set(k===1?[t]:[]);while(pick.size<k)pick.add(Math.floor(rnd()*list.length));
      const rows=fp.discriminate(lda,[...pick].map(i=>list[i]));
      trials++;if(rows[0].id===id)top1++;
      for(const target of ids)tally[target===id?'same':fp.family(target)===fp.family(id)?'sibling':'other'][fp.verdict(rows,target,k).kind]++;
    }
  }
  const pct=o=>{const n=o.match+o.near+o.mismatch;return Object.fromEntries(Object.entries(o).map(([key,v])=>[key,Number((v/n*100).toFixed(1))]));};
  calibration[k]={trials,top1:Number((top1/trials*100).toFixed(1)),same:pct(tally.same),sibling:pct(tally.sibling),other:pct(tally.other)};
}
model.calibration={samples:[...by.values()].reduce((n,a)=>n+a.length,0),models:by.size,rounds:calibration};
const out=JSON.stringify(model)+'\n';
write('data/fingerprint-lda-v1.json',out);
console.log('sha256',sha(out),'bytes',out.length,'probes',probes.map(p=>p.id+p.lang).join(' '));
console.log(JSON.stringify(calibration,null,1));
