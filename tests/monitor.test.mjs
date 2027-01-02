import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import fp from '../assets/fingerprint.js';
import probes from '../assets/probes.js';
import taskBank from '../assets/bank-core.js';
import plusBank from '../assets/bank-plus.js';
import maxBank from '../assets/bank-max.js';
import {allowed} from '../lib/probe-pins.js';
import {ids} from '../lib/reference-ids.js';
import {series,speeds,tail,isFull,ballots,FULL_SQL,validDetection,HOUR,MIN_WINDOW} from '../lib/monitor.js';
import {onRequest as detections} from '../functions/api/detections.js';
import {onRequest as monitor} from '../functions/api/monitor.js';
import {onRequest as vote} from '../functions/api/vote.js';
import {googleSummary} from '../functions/api/live-status.js';

const site='https://gouzikit.test';
const read=name=>Buffer.from(readFileSync(new URL('../data/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n'));
const ldaBytes=read('fingerprint-lda-v1.json'),lda=await fp.verifyDiscriminant(ldaBytes);
const bank=await fp.verify(read('fingerprints-v1.json'));
const mulberry=seed=>()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
/** 用 node:sqlite 模拟 D1，直接执行线上同一套 SQL。 */
function d1(){
  const sql=new DatabaseSync(':memory:');
  const stmt=(q,args=[])=>({bind:(...a)=>stmt(q,a),all:async()=>({results:sql.prepare(q).all(...args)}),first:async()=>sql.prepare(q).get(...args)??null,
    run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}}),
    exec:()=>/^\s*SELECT/i.test(q)?{results:sql.prepare(q).all(...args)}:{results:[],meta:{changes:Number(sql.prepare(q).run(...args).changes)}}});
  return {sql,GOUZIKIT_DB:{prepare:q=>stmt(q),batch:async list=>list.map(s=>s.exec())}};
}
const send=(path,body,ip='198.51.100.1',origin=site)=>new Request(site+path,{method:'POST',headers:{origin,'Content-Type':'application/json','cf-connecting-ip':ip},body:JSON.stringify(body)});
const sample={method:'api',ref:'claude-opus-5.5',verdict:'match',top:'claude-opus-5.5',ability:90,tps:60,ttft:900,thought:0};

test('discriminant weights are pinned and share the reference catalogue',async()=>{
  const damaged=Buffer.from(ldaBytes);damaged[200]^=1;
  await assert.rejects(fp.verifyDiscriminant(damaged));
  assert.deepEqual([...lda.ids].sort(),bank.models.map(m=>m.id).sort());
  assert.deepEqual([...ids].sort(),[...lda.ids].sort());
});

test('discriminant separates synthetic draws by model and family',()=>{
  const rand=mulberry(7);let first=0,foreign=0,caught=0;
  for(const m of bank.models){
    const batch=()=>{const counts=Array(355).fill(0);for(let k=0;k<300;k++){let u=rand()*m.total,i=0;while((u-=m.counts[i])>=0&&i<354)i++;counts[i]++;}return {counts,expected:300,valid:true};};
    const rows=fp.discriminate(lda,[batch(),batch()]);
    assert.equal(rows.length,90);assert.equal(rows[0].gap,0);
    if(fp.family(rows[0].id)===fp.family(m.id))first++;
    const other=bank.models.find(o=>fp.family(o.id)!==fp.family(m.id)&&rand()<.1)||bank.models.find(o=>fp.family(o.id)!==fp.family(m.id));
    foreign++;if(fp.verdict(rows,other.id).kind!=='match')caught++;
  }
  // 合成抽样混合了多个渠道，只用于防止算法退化；真实误差见 data 中的 calibration
  assert.ok(first>=70,`same-family first place ${first}/90`);
  assert.ok(caught/foreign>=.9,`foreign model flagged ${caught}/${foreign}`);
});

test('verdict thresholds and insufficient input are explicit',()=>{
  const rows=[{id:'a',gap:0},{id:'b',gap:fp.MATCH_GAP},{id:'c',gap:fp.NEAR_GAP},{id:'d',gap:fp.NEAR_GAP+.1}];
  assert.deepEqual(['a','b','c','d','x'].map(id=>fp.verdict(rows,id).kind),['match','match','near','mismatch','unset']);
  assert.equal(fp.verdict([],'a').kind,'invalid');
  assert.deepEqual(fp.discriminate(lda,[{counts:Array(355).fill(0),expected:300}]),[]);
  assert.deepEqual(fp.discriminate(lda,[]),[]);
});

test('reference suggestion normalises relay spellings without guessing',()=>{
  const list=['claude-opus-5.5','gpt-6.2-sol','gpt-6.2'];
  assert.equal(fp.suggestReference(list,'anthropic/claude-opus-5-5-20261101'),'claude-opus-5.5');
  assert.equal(fp.suggestReference(list,'claude-opus-5-5-thinking'),'claude-opus-5.5');
  assert.equal(fp.suggestReference(list,'GPT-6.2'),'gpt-6.2');
  assert.equal(fp.suggestReference(list,'some-private-model'),'');
  assert.equal(fp.suggestReference(list,''),'');
});

test('every relayable prompt is pinned, and nothing else is',()=>{
  const hashes=new Set([...probes.catalog(lda.probes),...taskBank.catalog(),...plusBank.catalog(),...maxBank.catalog()].map(p=>createHash('sha256').update(p).digest('hex')));
  assert.deepEqual([...hashes].sort(),[...allowed].sort());
});

test('scheduling tasks have exactly one solution and strict grading',()=>{
  const perms=[];(function walk(left,used){if(!left.length)perms.push(used);left.forEach((v,i)=>walk(left.toSpliced(i,1),[...used,v]));})([1,2,3,4,5,6,7],[]);
  for(let id=0;id<probes.SCHEDULES;id++){
    const task=probes.schedule(id,id%2?'en':'zh');
    const hits=perms.map(p=>Object.fromEntries(probes.NAMES.map((n,i)=>[n,p[i]]))).filter(v=>task.rules.every(r=>r.ok(v)));
    assert.equal(hits.length,1);assert.deepEqual(hits[0],task.answer);
    assert.equal(probes.grade(task,'```json\n'+JSON.stringify(task.answer)+'\n```').score,100);
  }
  const task=probes.schedule(0);
  assert.equal(probes.grade(task,'not json').score,0);
  assert.equal(probes.grade(task,JSON.stringify(Object.fromEntries(probes.NAMES.map(n=>[n,1])))).score,0);
});

test('pelican tasks are solvable and the drawing cannot inject markup',()=>{
  for(let id=0;id<probes.PELICANS;id++){
    const task=probes.pelican(id),p=task.params,g=p.ground,x=120,w=Math.round((p.min+p.max)/2);
    const branch=Math.round((p.branch[0]+p.branch[1])/2),head=branch+p.clear+6;
    const good={rear_wheel:[x,g-p.rear],front_wheel:[x+w,g-p.front],bb:[x+w/2,g-40],seat:[x+w/2-10,g-110],handlebar:[x+w-20,g-p.front-60],
      pelican_body:[x+w/2-5,g-130],pelican_head:[x+w/2+20,Math.min(head,g-150)],beak_tip:[x+w/2+60,Math.min(head,g-150)+4],branch_y:branch};
    const r=probes.grade(task,JSON.stringify(good));
    assert.equal(r.score,100,JSON.stringify(r.items.filter(i=>!i[1])));
  }
  const bad=probes.grade(probes.pelican(0),'{"rear_wheel":["<script>",1],"branch_y":"<img>"}');
  assert.equal(bad.score,0);assert.ok(!bad.svg);
});

test('full-strength rule and input validation reject anything unexpected',()=>{
  assert.equal(isFull({verdict:'match',ability:null}),true);
  assert.equal(isFull({verdict:'match',ability:40}),false);
  assert.equal(isFull({verdict:'near',ability:null}),false);
  assert.equal(isFull({verdict:'near',ability:70}),true);
  assert.equal(isFull({verdict:'mismatch',ability:100}),false);
  const known=new Set(ids);
  assert.ok(validDetection(sample,known));
  for(const bad of [{...sample,key:'x'},{...sample,ref:'made-up'},{...sample,tps:'60'},{...sample,ability:101},{...sample,verdict:'full'},{...sample,verdict:'unset'},null,[]])assert.equal(validDetection(bad,known),null);
});

test('series stays silent on thin data and reports a real drop',()=>{
  assert.ok(Math.abs(tail(5,10,.5)-.623046875)<1e-9);
  const now=500000,rows=[];
  for(let h=now-400;h<=now;h++)rows.push({hour:h,n:20,full:h>now-4?8:17});
  const {points,alarms}=series(rows,now);
  assert.equal(points.at(-1).state,'alarm');
  assert.equal(alarms.length,1);assert.equal(alarms[0].active,true);assert.equal(alarms[0].level,'severe');
  assert.equal(series(rows.filter(r=>r.hour<=now-4),now).alarms.length,0);
  const thin=series([{hour:now,n:MIN_WINDOW-1,full:0}],now).points.at(-1);
  assert.equal(thin.rate,null);assert.equal(thin.state,'none');
  const noBase=series([{hour:now,n:MIN_WINDOW,full:0}],now).points.at(-1);
  assert.equal(noBase.rate,0);assert.equal(noBase.base,null);assert.equal(noBase.state,'ok');
});

test('speed table needs five samples and uses medians',()=>{
  const row=(ref,tps)=>({ref,hour:1000,tps,ttft:null,ability:null});
  const list=speeds([...[10,20,30,40,500].map(v=>row('a',v)),row('b',9)],1000);
  assert.deepEqual(list.map(m=>m.ref),['a']);
  assert.equal(list[0].tps.h24,30);assert.equal(list[0].ttft.h24,null);
});

test('detections are same-origin, deduplicated and never store the address',async()=>{
  const env=d1(),post=(body,ip,origin)=>detections({request:send('/api/detections',body,ip,origin),env});
  assert.equal((await post(sample,undefined,'https://evil.test')).status,403);
  assert.equal((await post({...sample,note:'x'})).status,400);
  assert.equal((await (await post(sample)).json()).counted,true);
  assert.equal((await (await post(sample)).json()).counted,false);
  assert.equal((await (await post(sample,'198.51.100.2')).json()).counted,true);
  const dump=JSON.stringify(env.sql.prepare('SELECT * FROM detections').all());
  assert.ok(!dump.includes('198.51.100'));
  const body=await (await detections({request:new Request(site+'/api/detections'),env})).json();
  assert.equal(body.enabled,true);
  const off=await (await detections({request:send('/api/detections',sample),env:{}})).json();
  assert.equal(off.enabled,false);
});

test('one source is capped at 40 detections a day',async()=>{
  const env=d1();let counted=0;
  for(const ref of ids.slice(0,45))if((await (await detections({request:send('/api/detections',{...sample,ref,top:ref}),env})).json()).counted)counted++;
  assert.equal(counted,40);
});

test('monitor reports collecting until evidence exists, then a rate',async()=>{
  const get=async env=>(await monitor({request:new Request(site+'/api/monitor'),env})).json();
  const off=await get({});
  assert.equal(off.enabled,false);assert.equal(off.providers.claude.state,'collecting');assert.equal(off.providers.claude.current,null);
  const env=d1();await get(env);
  const hour=Math.floor(Date.now()/1000/HOUR),ins=env.sql.prepare('INSERT INTO detections VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');let k=0;
  const add=(h,full)=>ins.run(h*HOUR,h,'api','claude-opus-5.5','claude',full?'match':'mismatch','claude-opus-5.5',null,50,900,null,'v'+k++);
  for(let h=hour-100;h<hour-3;h++)for(let i=0;i<4;i++)add(h,i>0);
  for(let i=0;i<20;i++)add(hour,i<2);
  const on=await get(env);
  assert.equal(on.providers.claude.state,'alarm');assert.equal(on.providers.claude.current.rate,.1);
  assert.equal(on.providers.claude.alarms.length,1);assert.equal(on.providers.gpt.state,'collecting');
  assert.equal(on.speeds[0].ref,'claude-opus-5.5');
});

test('one source cannot trigger or hide an alarm by testing many models',async()=>{
  const get=async env=>(await monitor({request:new Request(site+'/api/monitor'),env})).json();
  const env=d1();await get(env);
  const hour=Math.floor(Date.now()/1000/HOUR),ins=env.sql.prepare('INSERT INTO detections VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');let k=0;
  for(let h=hour-100;h<hour-3;h++)for(let i=0;i<4;i++)ins.run(h*HOUR,h,'api','claude-opus-5.5','claude',i?'match':'mismatch','claude-opus-5.5',null,50,900,null,'v'+k++);
  for(let i=0;i<30;i++)ins.run(hour*HOUR,hour,'api','m'+i,'claude','mismatch','claude-opus-5.5',null,50,900,null,'flood');
  let p=(await get(env)).providers.claude;
  assert.equal(p.state,'collecting');assert.equal(p.alarms.length,0);assert.equal(p.points.at(-1).n,1);
  for(let i=0;i<14;i++)ins.run(hour*HOUR,hour,'api','claude-opus-5.5','claude','match','claude-opus-5.5',null,50,900,null,'real'+i);
  p=(await get(env)).providers.claude;assert.equal(p.state,'ok');assert.equal(p.current.n,15);
  assert.deepEqual(ballots([{hour:1,good:3,n:4},{hour:1,good:1,n:2},{hour:2,good:1,n:1}]),[{hour:1,full:1,n:2},{hour:2,full:1,n:1}]);
});

test('the SQL and JS definitions of full strength agree',()=>{
  const env=d1();
  for(const verdict of ['match','near','mismatch'])for(const ability of [null,0,49,50,69,70,100])
    assert.equal(!!env.sql.prepare('SELECT '+FULL_SQL+' AS ok FROM (SELECT ? AS verdict,? AS ability)').get(verdict,ability).ok,isFull({verdict,ability}),verdict+ability);
});

test('votes accept one report per source in 90 minutes',async()=>{
  const env=d1(),cast=async(body,ip)=>(await vote({request:send('/api/vote',body,ip),env}));
  const a=await (await cast({model:'claude',kind:'degraded',symptom:'memory'})).json();
  assert.equal(a.accepted,true);assert.equal(a.persisted,true);assert.equal(a.counts.degraded,1);
  const b=await (await cast({model:'claude',kind:'ok'})).json();
  assert.equal(b.accepted,false);assert.equal(b.counts.ok,0);
  assert.equal((await (await cast({model:'claude',kind:'ok'},'198.51.100.9')).json()).accepted,true);
  assert.equal((await cast({model:'claude',kind:'ok',symptom:'memory'})).status,400);
  assert.equal((await cast({model:'claude',kind:'degraded',symptom:'other'})).status,400);
});

test('Google incidents only count open Gemini or Vertex events',()=>{
  const item=(title,end,severity='medium')=>({end,severity,external_desc:'x',affected_products:[{title}]});
  assert.equal(googleSummary([]).status.indicator,'none');
  assert.equal(googleSummary([item('Cloud Storage'),item('Vertex Gemini API','2026-01-01')]).status.indicator,'none');
  assert.equal(googleSummary([item('Vertex Gemini API')]).status.indicator,'minor');
  assert.equal(googleSummary([item('Vertex Gemini API',undefined,'high')]).status.indicator,'major');
  assert.throws(()=>googleSummary({}));
});
