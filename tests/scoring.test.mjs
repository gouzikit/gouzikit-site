import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import core from '../assets/score-core.js';
import { evaluate, normalize } from '../scripts/evaluate.mjs';
import { collectSnapshot } from '../scripts/sync-data.mjs';
import { publishSnapshot } from '../scripts/build-scores.mjs';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url)));
const v2 = read('../data/evals/v2.json');
const axes = Object.fromEntries(core.keys.map(k => [k,50]));
const fixture = () => {
  const p = structuredClone(v2);
  const revision = 'unit-test-only';
  const results = {};
  Object.assign(p,{status:'approved', snapshotId:'test', referenceSet:'ref', referenceModels:Array.from({length:20},(_,i) => 'test-ref-' + i),
    targets:[revision], submissions:[{revision,results}]});
  for (const id of Object.values(p.components).flatMap(Object.keys)) {
    const config = {datasetVersion:'fixture',manifestHash:'manifest/'+id,promptHash:'prompt',agentVersion:'agent',
      toolsHash:'tools',budgetHash:'budget',judgeVersion:'judge',harnessCommit:'commit'};
    p.specs[id] = {...config, tasks:6, repeats:3, low:0, high:1, direction:1};
    const r = results[id] = {...config,status:'verified', modelRevision:revision,protocolId:p.protocolId,
      referenceSet:p.referenceSet, reviewer:'fixture', sourceUrl:'https://example.org/test/'+id,
      artifactUrl:'https://example.org/test/logs/'+id,runAt:'2026-01-01T00:00:00Z',artifactHash:'mock/'+id,
      raw:0.5, nExpected:18,nUnique:6,nValid:18,costUsd:0,observationIds:Array.from({length:18},(_,i)=>id+'-'+i)};
    if (id==='simpleqa') r.outcomes={simpleqa:{n:18,correct:9,wrong:5,unattempted:4,refusals:3}};
    if (id==='grounded_suite') r.outcomes=Object.fromEntries(['answerable','insufficient','must_refuse'].map(k=>[k,{n:6,correct:3,wrong:1,unattempted:2,refusals:2}]));
  }
  return p;
};

test('the catalog and claimed evidence are separate cohorts', async () => {
  const data=read('../data/live-data.json');
  assert.deepEqual(data.official,evaluate(v2));
  assert.equal(data.meta.legacyCount,data.models.filter(m=>m.scoreStatus==='legacy').length);
  assert.equal(data.meta.officialCount,data.official.eligibleCount);
  const again=await publishSnapshot(structuredClone(data));
  assert.deepEqual(again,data);
});
test('no adjustment for dispersion or external ranks',()=>{
  const x = core.composite({...axes, coding:100,agent:0,overall:99,publicBoost:1},1);
  assert.equal(x.scores.overall,52);
  assert.equal(x.algo.stdDev,31.62);
  assert.equal(core.composite({...axes,coding:100,agent:0},1,core.equal).scores.overall,50);
});
test('real zero remains measured; unknown data cannot be hidden by reweighting',()=>{
  assert.equal(core.composite({...axes,agent:0},0).scores.overall,38);
  for(const val of [null,undefined,false,'50',NaN,Infinity,-1,101]){
    const r=core.composite({...axes,agent:val},1,{...core.developer,agent:0});
    assert.equal(r.scores.overall,null);
    assert.equal(r.scores.agent,null);
    assert.equal(r.scores.coding,50);
  }
});
test('a zero-weight axis makes no contribution and all-zero weights are invalid',()=>{
  const w={...core.equal,coding:0};
  assert.equal(core.composite({...axes,coding:0},2,w).scores.overall,50);
  for (const bad of [{},Object.fromEntries(core.keys.map(k=>[k,0])),{...w,agent:-1},{...w,webdev:NaN}])
    assert.throws(()=>core.composite(axes,1,bad),RangeError);
});
test('free and missing price do not create a value score or alter ability',()=>{
  for(const v of [0,null,undefined,NaN,-1]){
    const r=core.composite(axes,v);
    assert.equal(r.scores.value,null);
    assert.equal(r.scores.overall,50);
  }
});
test('reweighting does not mutate cached models; Pareto and raw sort values follow the selector',()=>{
  const ms=[{id:'a',evaluated:true,blendedUsd:1,scores:{...axes,agent:60}},{id:'b',evaluated:true,blendedUsd:2,scores:{...axes,coding:61}}];
  const original=structuredClone(ms);
  assert.equal(core.recalculate(ms)[1].onPareto,true);
  assert.equal(core.recalculate(ms,{...core.developer,coding:0})[1].onPareto,false);
  assert.deepEqual(ms,original);
  assert.equal(core.composite({...axes,agent:50.1},1).algo.weightedBase,50.024);
});
test('frozen scale clips outliers, honors direction and rejects degenerate bounds',()=>{
  assert.equal(normalize(.75,{low:-1,high:0,direction:-1}),25);
  assert.equal(normalize(.2,{low:.4,high:.7,direction:1}),0);
  assert.equal(normalize(.9,{low:.4,high:.7,direction:1}),100);
  assert.throws(()=>normalize(.5,{low:.3,high:.3,direction:1}));
});
test('complete synthetic protocol aggregates all eleven components without a bonus',()=>{
  const p=fixture();
  assert.equal(evaluate(p).rows[0].scores.overall,50);
  p.submissions[0].results.swe.raw=0;
  const v=evaluate(p).rows[0];
  assert.equal(v.scores.coding,15);
  assert.equal(v.scores.overall,40.2);
  assert.equal(v.interval,null);
});
for(const [reason,mutate] of Object.entries({
  'unapproved protocol':p=>p.status='draft',
  'wrong model':p=>p.submissions[0].results.swe.modelRevision='other',
  'unknown data':p=>delete p.submissions[0].results.swe,
  'invalid reference':p=>p.specs.swe.high=0,
  'non-equivalent tool setup':p=>p.submissions[0].results.bfcl.toolsHash='other',
  'different agent':p=>p.submissions[0].results.terminal.agentVersion='other',
  'sample loss':p=>p.submissions[0].results.fix.nValid=17,
  'unreviewed source':p=>p.submissions[0].results.functional.status='pending',
  'shared observations':p=>p.submissions[0].results.reason.observationIds=p.submissions[0].results.fix.observationIds,
  'duplicate within component':p=>p.submissions[0].results.blind.observationIds.fill('one'),
  'unrecorded refusals':p=>delete p.submissions[0].results.simpleqa.outcomes.simpleqa.refusals,
  'incorrect outcome totals':p=>p.submissions[0].results.grounded_suite.outcomes.answerable.wrong=4,
  'bad raw metric':p=>p.submissions[0].results.reason.raw=NaN,
}))test('formal ranking blocks '+reason,()=>{
  const p=fixture();mutate(p);const v=evaluate(p);
  assert.equal(v.eligibleCount,0);assert.equal(v.rows[0].scores.overall,null);
});
test('duplicate revisions and incomplete frozen cohorts are refused',()=>{
  const p=fixture();
  p.submissions.push(p.submissions[0]);assert.throws(()=>evaluate(p));
  p.submissions.pop();p.referenceModels=[];assert.throws(()=>evaluate(p));
});
test('scheduled sync isolates upstream failures, bogus leaders and absent prices',async t=>{
  const input = [
    {id:'anthropic/claude-opus-5.6',name:'Claude Opus 5.6',pricing:{prompt:'0',completion:'0'}},
    {id:'openai/gpt-6.3-astra',name:'GPT-6.3 Astra',pricing:{prompt:'0.01'}},
    {id:'test/no-score',name:'Test fixture',pricing:{prompt:'0.000002',completion:'0.000006'}},
  ];
  let down=false;
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('/api/v1/models'))return Response.json({data:input});
    if(url.endsWith('leaderboards.json'))return down?new Response('',{status:503}):Response.json({leaderboards:[{name:'Verified',results:[{name:'Unrelated',resolved:2}]}]});
    if(url.endsWith('.yml'))return down?new Response('',{status:503}):new Response('- dirname: fake\n  model: other\n  pass_rate_2: 5\n  date: 2000-01-01');
    return Response.json({});
  });
  const a=await collectSnapshot();
  down=true;
  const b=await collectSnapshot();
  assert.deepEqual(a.models,b.models);
  assert.equal(a.openBenchmarks.aiderPolyglotTop[0].date,'2000-01-01');
  const by=Object.fromEntries(a.models.map(m=>[m.openrouterId,m])),opus=by['anthropic/claude-opus-5.6'],astra=by['openai/gpt-6.3-astra'],none=by['test/no-score'];
  assert.equal(core.composite(opus.archive,0).scores.overall,87.9);
  assert.equal(core.composite(astra.archive,0).scores.overall,87);
  for(const m of [opus,astra])assert.equal(m.scores.overall,core.composite(m.scores,0).scores.overall);
  assert.equal(opus.scores.value,null);
  assert.equal(astra.blendedUsd,null);
  assert.equal(none.blendedUsd,3);
  assert.equal(none.scores.overall,null);
});
