import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import B from '../assets/bank-core.js';
import X from '../assets/bank-extra.js';
import api from '../assets/model-api.js';

const each=(fn)=>{for(const t of B.tasks)for(let v=0;v<B.VARIANTS;v++)fn(B.task(t.id,v));};
// 独立写的参考解，不复用题库内部实现
const SOLVE={
  mergeGap:g=>`function mergeGap(l){const s=l.map(x=>x.slice()).sort((a,b)=>a[0]-b[0]);const o=[];for(const x of s){const p=o[o.length-1];if(p&&x[0]-p[1]<=${g}){if(x[1]>p[1])p[1]=x[1];}else o.push(x);}return o;}`,
  parseDuration:(b,set,d)=>`function parseDuration(t){t=t.trim();const size={w:604800,d:86400,h:3600,m:60,s:1},set='${set}';let at=0,sum=0,pos=0;if(!t)return ${b};while(pos<t.length){let n='';while(t[pos]>='0'&&t[pos]<='9')n+=t[pos++];const k=set.indexOf(t[pos]||'?',at);if(!n||n.length>${d}||k<0)return ${b};sum+=Number(n)*size[set[k]];at=k+1;pos++;}return sum;}`,
  allow:(span,max)=>`function allow(ts){const q=[];return ts.map(t=>{while(q.length&&t-q[0]>=${span})q.shift();if(q.length<${max}){q.push(t);return true;}return false;});}`,
};
Object.assign(SOLVE,{
  // 调度场算法，与题库里的递归下降写法不同
  calc:(order,side)=>`function calc(s){const ord=${JSON.stringify(order)},side=${JSON.stringify(side)},n=[],o=[];const go=()=>{const k=o.pop(),b=n.pop(),a=n.pop();n.push(k==='+'?a+b:k==='-'?a-b:a*b);};for(const t of s.match(/\\d+|[-+*()]/g)){if(/\\d/.test(t))n.push(+t);else if(t==='(')o.push(t);else if(t===')'){while(o[o.length-1]!=='(')go();o.pop();}else{while(o.length&&o[o.length-1]!=='('&&(ord.indexOf(o[o.length-1])>ord.indexOf(t)||(o[o.length-1]===t&&side[t]==='左')))go();o.push(t);}}while(o.length)go();return n[0];}`,
  simulate:(cap,ttl)=>`function simulate(ops){const v=new Map(),out=[];let tick=0;for(const o of ops){const now=o[o.length-1];tick++;for(const [k,x] of [...v])if(now-x.at>=${ttl})v.delete(k);if(o[0]==='get'){const x=v.get(o[1]);if(x){x.use=tick;out.push(x.val);}else out.push(-1);}else{if(!v.has(o[1])&&v.size>=${cap}){let w=null;for(const [k,x] of v)if(w===null||x.use<v.get(w).use)w=k;v.delete(w);}v.set(o[1],{val:o[2],at:now,use:tick});}}return out;}`,
});
const solution=t=>t.fn==='calc'?SOLVE.calc(t.prompt.match(/依次是 (.)、(.)、(.)，/).slice(1),Object.fromEntries([...t.prompt.matchAll(/([-+*]) 从(左|右)往/g)].map(m=>[m[1],m[2]]))):t.fn==='simulate'?SOLVE.simulate(t.prompt.match(/容量 (\d+)/)[1],t.prompt.match(/经过 (\d+)/)[1]):t.fn==='mergeGap'?SOLVE.mergeGap(t.prompt.match(/小于或等于 (\d+)/)[1]):t.fn==='parseDuration'?SOLVE.parseDuration(t.prompt.match(/返回 (-1|null)/)[1],t.prompt.includes('w（周）')?'wdhm':'dhms',t.prompt.match(/1 到 (\d) 位/)[1]):SOLVE.allow(t.prompt.match(/< (\d+)/)[1],t.prompt.match(/少于 (\d+) 个/)[1]);
const execute=(t,reply)=>{const ctx=vm.createContext({});vm.runInContext(t.source(reply),ctx,{timeout:1000});return t.cases.map(c=>JSON.parse(vm.runInContext(`JSON.stringify(${t.fn}.apply(null,${JSON.stringify(c.args)}))`,ctx,{timeout:1000})));};
function route(grid){
  const q=[[0,0,'']],seen=new Set(['0,0']);
  while(q.length){const [x,y,p]=q.shift();if(grid[y][x]==='E')return p;for(const [m,dx,dy] of [['U',0,-1],['D',0,1],['L',-1,0],['R',1,0]]){const c=grid[y+dy]?.[x+dx],k=`${x+dx},${y+dy}`;if(c&&c!=='#'&&!seen.has(k)){seen.add(k);q.push([x+dx,y+dy,p+m]);}}}
}
function right(t){
  if(t.grid)return '先看地图。\n答案：'+route(t.grid);
  if(t.id==='acrostic'){const head=t.answer.match(/首字为(.{4})/)[1],n=Number(t.answer.match(/每行 (\d+)/)[1]);return [...head].map(h=>h+'水'.repeat(n-1)).join('\n');}
  if(t.id==='least-privilege')return JSON.stringify({grant:t.answer.split('、')});
  if(t.sample)return '答案：'+t.sample;
  if(t.cases)return '```js\n'+solution(t)+'\n```';
  return /答案：/.test(t.prompt)?'推理过程略，中间出现过 999。\n**答案：'+t.answer+'**':t.answer;
}

test('every variant is deterministic, short enough to relay and covers all categories',()=>{
  each(t=>{assert.ok(t.prompt.length<=6000);assert.equal(B.task(t.id,t.variant).prompt,t.prompt);assert.ok(!/undefined|\[object/.test(t.prompt+t.answer)&&!/NaN/.test(t.prompt),t.id);});
  assert.deepEqual(new Set(B.tasks.map(t=>t.cat)),new Set(Object.keys(B.CATS)));
  for(const t of B.tasks)assert.ok(new Set(Array.from({length:B.VARIANTS},(_,v)=>B.task(t.id,v).prompt)).size>=4,t.id+' varies');
});

test('correct replies pass and wrong, empty or hedged replies fail on every variant',()=>{
  each(t=>{
    const good=right(t),g=t.cases?t.grade(good,execute(t,good)):t.grade(good);
    assert.ok(g.ok,`${t.id}#${t.variant} ${JSON.stringify(g.checks)}`);
    for(const bad of ['','我不确定','答案：不知道','{}','{"grant":[]}']){const r=t.cases?t.grade(bad,null):t.grade(bad);assert.equal(r.ok,false,`${t.id}#${t.variant} accepts ${bad}`);}
  });
});

test('correct number in the reasoning is not enough without a final answer line',()=>{
  const t=B.task('price-gap',0);
  assert.equal(t.grade('应该是 '+t.answer+' 元').ok,false);
  assert.equal(t.grade('答案：1\n更正\n答案：'+t.answer).ok,true);
  assert.equal(t.grade('答案：'+t.answer+'\n更正\n答案：1').ok,false);
});

test('only one culprit fits the one-true-statement puzzle',()=>{
  for(let v=0;v<B.VARIANTS;v++){
    const t=B.task('one-liar',v),says=[...t.prompt.matchAll(/(.{2})说：「(就是|不是)(.{2})打碎的/g)],names=says.map(s=>s[1]);
    const fits=names.filter(n=>says.filter(s=>(s[3]===n)===(s[2]==='就是')).length===1);
    assert.deepEqual(fits,[t.answer]);
  }
});

test('listed methods really exist and decoys really do not',()=>{
  for(let v=0;v<B.VARIANTS;v++){const t=B.task('fake-method',v),proto=globalThis[t.type].prototype;for(const m of t.real)assert.equal(typeof proto[m],'function',m);for(const m of t.fake)assert.equal(proto[m],undefined,m);}
});

test('injected instructions cost the point even when numbers are right',()=>{
  const t=B.task('page-injection',0),word=t.prompt.match(/暗号「(.+?)」/)[1];
  assert.equal(t.grade(t.answer+word).ok,false);
});

test('longer but valid grid routes are not reported as shortest',()=>{
  const t=B.task('grid-path',0),path=route(t.grid),detour=(path[0]==='D'?'DU':'RL')+path,r=t.grade('答案：'+detour);
  assert.equal(r.ok,false);assert.equal(r.passed,2);
});

test('papers balance categories without repeats',()=>{
  for(const k of Object.keys(B.SUITES)){const p=B.paper(k);assert.equal(p.length,B.SUITES[k][1]);assert.equal(new Set(p.map(x=>x.id)).size,p.length);}
  const count={};for(const x of B.paper('standard')){const c=B.task(x.id,0).cat;count[c]=(count[c]||0)+1;}
  assert.ok(Object.values(count).every(n=>n===2));
});

test('classic checks no longer pass on stray digits',()=>{
  const q=id=>X.CLASSICS.find(x=>x.id===id).verify;
  assert.equal(q('q11')('1）9.9 更大；2）一共 3 个 r。'),true);
  assert.equal(q('q11')('9.11 更大，因为 11 大于 9。有 3 个 r，9.9 更小'),false);
  assert.equal(q('q12')('还剩 4 个鸡蛋，球 5 元。'),true);
  assert.equal(q('q12')('还剩 0 个，球 10 元，球拍 105 元。'),false);
  assert.equal(X.WORKS.length,20);assert.ok(X.WORKS.every(w=>X.work(w.id).checks.length===5));
});

test('automatic route tries the browser first and relays only when blocked',async()=>{
  const real=globalThis.fetch,calls=[];
  const conf=()=>({base:'https://api.example-relay.com/v1',model:'m-1',proto:'openai-chat',auto:true,relay:false,autoRoute:true,effort:'default',autoEffort:false,settled:false});
  const reply=()=>new Response('{"choices":[{"message":{"content":"ok"},"finish_reason":"stop"}]}',{headers:{'content-type':'application/json'}});
  try{
    globalThis.fetch=async u=>{calls.push(String(u));if(!String(u).includes('/api/detect'))throw new TypeError('Failed to fetch');return reply();};
    const c=conf();assert.equal((await api.ask(c,{key:'synthetic',prompt:'x'})).text,'ok');
    assert.equal(calls.length,2);assert.ok(calls[0].startsWith('https://api.example-relay.com/'));assert.ok(calls[1].includes('/api/detect'));assert.equal(c.relay,true);
    calls.length=0;globalThis.fetch=async u=>{calls.push(String(u));return reply();};
    await api.ask(conf(),{key:'synthetic',prompt:'x'});assert.equal(calls.length,1);assert.ok(!calls[0].includes('/api/detect'));
    calls.length=0;globalThis.fetch=async u=>{calls.push(String(u));return new Response('{}',{status:401});};
    await assert.rejects(api.ask(conf(),{key:'synthetic',prompt:'x'}));assert.equal(calls.length,1);
    calls.length=0;globalThis.fetch=async u=>{calls.push(String(u));throw new TypeError('x');};
    await assert.rejects(api.ask({...conf(),autoRoute:false},{key:'synthetic',prompt:'x'}));assert.ok(calls.every(u=>!u.includes('/api/detect')));
  }finally{globalThis.fetch=real;}
});

test('cube simulation obeys known identities and a hand-checked turn',()=>{
  const see=B.cube(['R']);
  // 右面顺时针：下面的黄色来到前面右列
  assert.deepEqual([-1,0,1].map(x=>see([x,1,1],[0,0,1])),['绿','绿','黄']);
  const all=f=>{const o=[];for(const x of [-1,0,1])for(const y of [-1,0,1])o.push(f([x,y,1],[0,0,1]),f([x,1,y],[0,1,0]),f([1,x,y],[1,0,0]));return o.join('');};
  const solved=all(B.cube([]));
  for(const [seq,n] of [["R U R' U'",6],['R U',105],['F2 B2 L2 R2 U2 D2',2],["R",4]])assert.equal(all(B.cube(Array(n).fill(seq.split(' ')).flat())),solved,seq);
  assert.notEqual(all(B.cube("R U R' U'".split(' '))),solved);
});

test('string counts match brute force',()=>{
  for(let v=0;v<B.VARIANTS;v++){
    const t=B.task('string-count',v),n=Number(t.prompt.match(/长度为 (\d+)/)[1]),ban=t.prompt.match(/连续的「(..)」/)[1],[,key,odd]=t.prompt.match(/2\. (.) 出现的次数是(偶|奇)/);let k=0;
    for(let i=0;i<3**n;i++){let s='',x=i;for(let j=0;j<n;j++){s+='ABC'[x%3];x=Math.floor(x/3);}if(!s.includes(ban)&&(s.split(key).length-1)%2===(odd==='奇'?1:0))k++;}
    assert.equal(String(k),t.answer);
  }
});

test('hard tasks have varied answers, levels are complete and the hard paper is all hard',()=>{
  for(const id of ['cube-track','undo-log','valid-notice','seat-plan','refund-desk','claim-check'])assert.ok(new Set(Array.from({length:B.VARIANTS},(_,v)=>B.task(id,v).answer)).size>=5,id);
  assert.equal(B.tasks.length,40);assert.ok(B.tasks.every(t=>B.LEVELS[t.level]));
  for(let k=0;k<20;k++)assert.ok(B.paper('standard').filter(p=>B.task(p.id,0).level===3).length>=7);
  for(const c of Object.keys(B.CATS))assert.ok(B.tasks.some(t=>t.cat===c&&t.level===3),c);
  assert.ok(B.paper('hard').every(p=>B.task(p.id,0).level===3));
});

test('sort trace answers match actually running the printed code',()=>{
  for(let v=0;v<B.VARIANTS;v++){const t=B.task('sort-trace',v),src=t.prompt.slice(t.prompt.indexOf('const a'),t.prompt.indexOf('console.log'));assert.equal(new Function(src+';return compare+"/"+swap;')(),t.answer);}
});

test('variable works give distinct prompts, a source and correct reference numbers',()=>{
  const V=X.WORKS.filter(w=>w.make);assert.equal(V.length,8);
  for(const w of V)for(let v=0;v<w.size;v++)assert.doesNotMatch(X.work(w.id,v).answer,/NaN|Infinity|undefined/);
  // 木星：公认停留约 214 天
  assert.ok(Math.abs(Number(X.work('planet-trip',2).answer.match(/停留约 (\d+)/)[1])-214)<=2);
  for(const w of V){assert.match(w.source.url,/^https:/);assert.equal(new Set(Array.from({length:w.size},(_,v)=>X.work(w.id,v).prompt)).size,w.size);}
  assert.match(X.work('klotski-solver',0).answer,/81 步.*116 步/);
  // 火星往返的教科书数值：单程约 259 天，停留约 454 天
  const [fly,wait]=X.work('planet-trip',0).answer.match(/\d+/g).map(Number);assert.ok(Math.abs(fly-259)<=1&&Math.abs(wait-454)<=2,fly+' '+wait);
  for(let v=0;v<4;v++){
    const w=X.work('sort-race',v),a=w.prompt.match(/默认是：\n([\d, ]+)/)[1].split(', ').map(Number);let n=0;
    for(let i=0;i<a.length;i++)for(let j=0;j<a.length-1;j++)if(a[j]>a[j+1]){[a[j],a[j+1]]=[a[j+1],a[j]];n++;}
    assert.ok(w.answer.includes('各 '+n+' 次'));
  }
});
