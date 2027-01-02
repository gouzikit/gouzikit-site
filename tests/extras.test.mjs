import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {diff,merge,rss} from '../scripts/changes.mjs';
import changes from '../assets/changes.js';
import cost from '../assets/cost.js';
import presets from '../assets/presets.js';
import score from '../assets/score-core.js';

const m=(id,a,b,x={})=>({id,openrouterId:'v/'+id,name:id,vendor:'V',region:'cn',openWeight:true,priceInUsd:a,priceOutUsd:b,...x});
const T=n=>new Date(Date.UTC(2027,0,1,n)).toISOString();

test('change log: price, new, gone, outages and brief disappearances',()=>{
  const a=[m('a',1,2),m('b',1,2),m('c',1,2),m('d',1,2),m('e',1,2)],b=[m('a',1,2),m('b',2,2),m('c',1,2),m('d',1,2),m('f',3,4)];
  const d=diff(a,b,T(1));assert.deepEqual(d.map(e=>e.type+e.id).sort(),['gonee','newf','priceb']);
  assert.deepEqual(d.find(e=>e.id==='b').to,[2,2]);
  assert.deepEqual(diff(a,a.slice(0,2),T(1)),[],'partial catalogue is not a mass removal');
  assert.deepEqual(diff([m('a',null,2)],[m('a',1,2)],T(1)),[]);
  const gone=diff(a,a.slice(0,4),T(1)),back=diff(a.slice(0,4),a,T(3));assert.deepEqual(merge(gone,back,T(3)),[]);
  const dearer=diff(a.slice(0,4),[...a.slice(0,4),m('e',9,9)],T(3));assert.equal(merge(gone,dearer,T(3))[0].type,'price');
  assert.match(rss({events:[{...d[0],name:'A & <B>'}]}),/A &amp; &lt;B&gt;/);
});

test('change page merges same-day flips and drops round trips',()=>{
  const e=(h,from,to)=>({t:T(h),type:'price',id:'x',name:'x',vendor:'v',from,to});
  assert.deepEqual(changes.daily([e(5,[2,2],[1,1]),e(3,[1,1],[2,2])]),[]);
  const d=changes.daily([e(5,[2,2],[3,3]),e(3,[1,1],[2,2])]);assert.equal(d.length,1);assert.deepEqual([d[0].from,d[0].to,d[0].times],[[1,1],[3,3],2]);
  assert.equal(changes.rate(d[0]),2);assert.equal(changes.rate({from:[0,0],to:[1,1]}),null);
  assert.equal(changes.left('2027-01-10',Date.UTC(2027,0,8,12)),2);
});

test('seeded log is real, ordered and consistent with its feed',()=>{
  const d=JSON.parse(fs.readFileSync('data/changes.json','utf8'));assert.ok(d.events.length>20);
  for(let i=1;i<d.events.length;i++)assert.ok(d.events[i-1].t>=d.events[i].t);
  for(const e of d.events)assert.ok(['price','new','gone','score'].includes(e.type)&&e.name&&(e.type!=='price'||e.from.some((v,i)=>v!==e.to[i])));
  assert.equal((fs.readFileSync('changes.xml','utf8').match(/<item>/g)||[]).length,Math.min(60,d.events.length));
});

test('monthly cost uses cache price when published',()=>{
  const use={calls:1000,input:1000,output:100,cached:50};
  assert.equal(cost.monthly(m('a',2,10),use),30*(1*2+0.1*10));
  assert.equal(cost.monthly(m('a',2,10,{priceCacheUsd:0.2}),use),30*(0.5*2+0.5*0.2+0.1*10));
  assert.equal(cost.monthly(m('a',null,10),use),null);
});

test('saved endpoints never keep credentials',()=>{
  assert.deepEqual(presets.clean({base:'https://a.com/v1',model:'gpt-6',key:'x'}),{base:'https://a.com/v1',model:'gpt-6'});
  for(const x of [{base:'https://u:p@a.com/v1',model:'m'},{base:'https://a.com/v1?key=1',model:'m'},{base:'https://a.com/v1',model:'sk-abcdefghijklmnop'},{base:'javascript:1',model:'m'},null])assert.equal(presets.clean(x),null);
});

test('rank spans cover the default rank; intervals match reference values',()=>{
  const models=JSON.parse(fs.readFileSync('data/live-data.json','utf8')).models,spans=score.rankSpans(models),list=score.recalculate(models).filter(x=>x.evaluated);
  assert.equal(spans.size,list.length);
  for(const x of list){const r=1+list.filter(y=>score.metric(y,'overall')>score.metric(x,'overall')).length,[a,b]=spans.get(x.id);assert.ok(a<=r&&r<=b);}
  // 教科书例子：50/100 的 Wilson 区间为 40.4–59.6
  assert.deepEqual(score.wilson(50,100),[40.4,59.6]);assert.equal(score.wilson(null,100),null);
});
