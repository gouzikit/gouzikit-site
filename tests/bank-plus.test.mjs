import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync,crc32} from 'node:zlib';
import B from '../assets/bank-core.js';
import P from '../assets/bank-plus.js';
import api from '../assets/model-api.js';
import {onRequest} from '../functions/api/detect.js';

const V=Array.from({length:P.VARIANTS},(_,v)=>v);
// 独立解码，不复用题库里的编码逻辑
function decode(b64){
  const f=Buffer.from(b64,'base64');assert.equal(f.subarray(1,4).toString(),'PNG');let at=8,w,h,data;
  while(at<f.length){const n=f.readUInt32BE(at),type=f.subarray(at+4,at+8).toString(),body=f.subarray(at+8,at+8+n);assert.equal(crc32(f.subarray(at+4,at+8+n)),f.readUInt32BE(at+8+n),type);if(type==='IHDR'){w=body.readUInt32BE(0);h=body.readUInt32BE(4);}if(type==='IDAT')data=inflateSync(body);at+=12+n;}
  assert.equal(data.length,(w+1)*h);return {w,h,at:(x,y)=>data[y*(w+1)+1+x]};
}
const answer=t=>/^[{[]/.test(t.answer)?t.answer:'答案：'+(t.sample||t.answer);

test('plus tasks: valid, varied, self-consistent and reject wrong answers',()=>{
  assert.equal(P.tasks.length,50);assert.equal(P.paper('full').length,40);assert.equal(P.paper('vision').length,6);assert.equal(P.paper('long').length,4);
  assert.deepEqual(P.task('needle',3).prompt,B.task('needle',3).prompt);
  for(const id of P.extra){
    const seen=new Set();
    for(const v of V){const t=P.task(id,v);seen.add(t.image||t.prompt);assert.ok(t.grade(answer(t)).ok,id+v);assert.ok(!t.grade('不知道').ok&&!t.grade('{}').ok&&!t.grade('答案：1').ok,id+v);assert.doesNotMatch(t.prompt+t.answer,/undefined|NaN|\[object/);}
    assert.equal(seen.size,P.VARIANTS,id);
  }
});

test('images are valid PNG, small enough to relay, and maze walls match the grader',()=>{
  for(const id of P.extra.filter(id=>P.task(id,0).image))for(const v of V){const t=P.task(id,v);assert.ok(t.image.length<60000,id+t.image.length);decode(t.image);}
  const D={U:[0,-1],D:[0,1],L:[-1,0],R:[1,0]};
  for(const v of V){
    const t=P.task('see-maze',v),img=decode(t.image);let x=-1,y=-1;
    for(let j=0;j<9;j++)if(img.at(20+11,20+j*50+11)===6){x=0;y=j;}
    assert.equal(x,0);let bumped=null;const walk=[];
    for(const m of t.sample){
      for(const k of 'UDLR')if(!bumped){const [a,b]=D[k];if(img.at(20+x*50+25+a*25,20+y*50+25+b*25)===1)bumped=[...walk,k].join('');}
      const [a,b]=D[m];assert.notEqual(img.at(20+x*50+25+a*25,20+y*50+25+b*25),1,'path crosses a drawn wall');x+=a;y+=b;walk.push(m);
    }
    assert.equal(img.at(20+x*50+11,20+y*50+11),5);
    assert.equal(t.grade('答案：'+bumped).checks[1][1],false);
  }
});

test('chart, clock and ladder answers can be read back from the pixels',()=>{
  for(const v of V){
    let t=P.task('see-bars',v),img=decode(t.image);const top=(x,c)=>{let n=0;for(let y=0;y<370;y++)if(img.at(x,y)===c)n++;return n/3;};
    const a=[0,1,2,3,4,5].map(i=>top(70+22+i*90+14,4)),b=[0,1,2,3,4,5].map(i=>top(70+22+i*90+46,6)),d=a.map((n,i)=>n-b[i]),o=JSON.parse(t.answer),[,i,j]=t.prompt.match(/第 (\d) 组 A.*第 (\d) 组 B/);
    assert.deepEqual(o,{a:a[i-1],b:b[j-1],group:d.indexOf(Math.max(...d))+1,over:d.filter(n=>n>0).length});
    // 分针为蓝色，取离圆心最远的蓝点求角度
    t=P.task('see-clocks',v);img=decode(t.image);JSON.parse(t.answer).times.forEach((s,k)=>{const cx=120+k*225,pts=[];for(let y=20;y<220;y++)for(let x=cx-100;x<cx+100;x++)if(img.at(x,y)===4){const r=Math.hypot(x-cx,y-120);if(r>70)pts.push([x-cx,y-120]);}const mx=pts.reduce((n,p)=>n+p[0],0)/pts.length,my=pts.reduce((n,p)=>n+p[1],0)/pts.length,m=((Math.atan2(mx,-my)*30/Math.PI)+60)%60;assert.ok(Math.abs(m-Number(s.slice(3)))<0.6,s+' '+m);});
    // 梯子：沿像素逐行下行
    t=P.task('see-ladder',v);img=decode(t.image);const glyph=i=>{let s='';for(let y=516;y<544;y+=4)for(let x=0;x<20;x+=4)s+=img.at(55+i*90-9+x+1,y+1)===3?1:0;return s;},end=[0,1,2,3,4,5].map(i=>{let at=i;for(let k=0;k<16;k++){const y=75+k*25+2;if(at<5&&img.at(55+at*90+45,y)===1)at++;else if(at>0&&img.at(55+at*90-45,y)===1)at--;}return at;});
    const names={};end.forEach((at,i)=>{names[glyph(at)]??=t.answer[i];assert.equal(names[glyph(at)],t.answer[i]);});assert.equal(new Set(end.map(glyph)).size,6);glyphs.push(names);
  }
  // 同一数字在所有图里的字形必须一致
  const all={};for(const g of glyphs)for(const [k,n] of Object.entries(g)){all[k]??=n;assert.equal(all[k],n);}assert.equal(Object.keys(all).length,6);
});
const glyphs=[];

test('long tasks: answers recomputed from the printed text',()=>{
  for(const v of V){
    let t=P.task('long-stock',v),s={};const rows=[];
    for(const l of t.prompt.split('\n')){let m;if(m=l.match(/^([A-Z]{2}\d{3})：(\d+) 件$/))s[m[1]]=Number(m[2]);else if(m=l.match(/^\d{4} \S+ (入库|出库) (\S+) (\d+) 件$/))rows.push([m[2],(m[1]==='入库'?1:-1)*m[3]]);else if(m=l.match(/^\d{4} \S+ 更正：第 (\d{4}) 条作废$/)){rows.push(null);assert.ok(rows[m[1]-1]);rows[m[1]-1]=null;}}
    assert.equal(rows.length,900);for(const x of rows)if(x)s[x[0]]+=x[1];
    for(const [k,n] of Object.entries(JSON.parse(t.answer)))assert.equal(s[k],n);

    t=P.task('long-chain',v);const next=new Map([...t.prompt.matchAll(/【档案 (\S+)】.*?在 (\d+) 号柜。续查档案 (\S+?)。/g)].map(m=>[m[1],[m[2],m[3]]]));assert.equal(next.size,480);
    let [,at,hops]=t.prompt.match(/从档案 (\S+) 开始.*?跳转 (\d+) 次/);for(let i=0;i<hops;i++)at=next.get(at)[1];assert.equal(next.get(at)[0],t.answer);

    t=P.task('long-rules',v);const base=Object.fromEntries([...t.prompt.matchAll(/^第 (\d+) 条　.*为 (\d+)。$/gm)].map(m=>[m[1],Number(m[2])])),edits=[...t.prompt.matchAll(/^第 (\d+) 号修订：(.*)。$/gm)].map(m=>m[2]),gone=new Set(edits.map(e=>e.match(/^撤销第 (\d+) 号/)?.[1]).filter(Boolean));
    assert.equal(Object.keys(base).length,240);assert.equal(edits.length,160);
    edits.forEach((e,i)=>{const m=e.match(/^第 (\d+) 条的数值改为 (\d+)$/);if(m&&!gone.has(String(i+1)))base[m[1]]=Number(m[2]);});
    for(const [k,n] of Object.entries(JSON.parse(t.answer)))assert.equal(base[k],n);

    t=P.task('long-missing',v);const [a,b]=t.prompt.split('实到名单').map(x=>new Set(x.match(/[A-Z]{2}\d{3}/g))),want=JSON.parse(t.answer);
    assert.deepEqual([...a].filter(x=>!b.has(x)).sort(),[...want.missing].sort());assert.deepEqual([...b].filter(x=>!a.has(x)),want.extra);
  }
});

test('relay rebuilds pinned images for all three formats and rejects anything else',async()=>{
  const t=P.task('see-clocks',1),real=globalThis.fetch;let sent=null;
  globalThis.fetch=async(u,o)=>{sent=JSON.parse(o.body);return new Response('{"ok":1}',{headers:{'content-type':'application/json'}});};
  const post=(proto,body)=>onRequest({request:new Request('https://gouzikit.com/api/detect',{method:'POST',headers:{'content-type':'application/json',origin:'https://gouzikit.com',authorization:'Bearer sk-test','x-gk-relay':'once'},body:JSON.stringify({target:proto==='anthropic'?'https://api.anthropic.com/v1':'https://api.openai.com/v1',proto,body})})});
  try{
    for(const proto of ['openai-chat','openai-resp','anthropic']){
      const body=api.payload(proto,'m-1',t.prompt,'default',t.image);sent=null;
      assert.equal((await post(proto,body)).status,200,proto);assert.deepEqual(proto==='openai-resp'?sent.input:sent.messages,proto==='openai-resp'?body.input:body.messages);
      const long=P.task('long-chain',2);assert.equal((await post(proto,api.payload(proto,'m-1',long.prompt))).status,200,proto+' long');
      for(const bad of [api.payload(proto,'m-1','随便写的题面','default',t.image),api.payload(proto,'m-1',t.prompt,'default',t.image.slice(0,-4)+'AAAA')]){sent=null;assert.equal((await post(proto,bad)).status,400);assert.equal(sent,null);}
      const extra=structuredClone(body);(proto==='openai-resp'?extra.input:extra.messages)[0].content.push({type:'text',text:'附加内容'});assert.equal((await post(proto,extra)).status,400);
    }
  }finally{globalThis.fetch=real;}
});
