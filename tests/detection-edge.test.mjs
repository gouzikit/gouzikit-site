import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import fp from '../assets/fingerprint.js';
import api from '../assets/model-api.js';
import {onRequest as detect} from '../functions/api/detect.js';
import {onRequest as net} from '../functions/api/net-check.js';
import {onRequest as vote} from '../functions/api/vote.js';
import {onRequest as status} from '../functions/api/live-status.js';
const local='https://gouzikit.test';
const target='https://gouziapi.com/v1';
const bytes=Buffer.from(readFileSync(new URL('../data/fingerprints-v1.json',import.meta.url),'utf8').replaceAll('\r\n','\n'));
const bank=await fp.verify(bytes);
const options={model:'gpt-6.3-astra',proto:'openai-resp',base:target,prompt:bank.prompts[0].prompt,stream:true};
const envelope={target,proto:options.proto,body:{...api.payload(options.proto,options.model,options.prompt),stream:true}};
const post=(body,overrides={})=>new Request(local+'/api/detect',{method:'POST',headers:{
  origin:local,'Content-Type':'application/json','X-GK-Relay':'once',Authorization:'Bearer synthetic-input',...overrides
},body:JSON.stringify(body)});
test('fingerprint bank is pinned, auditable and fails closed',async()=>{
  assert.equal(bank.models.length,90);
  assert.equal(bank.models.reduce((n,m)=>n+m.n,0),4393);
  const damaged=Buffer.from(bytes); damaged[50]^=1;
  await assert.rejects(fp.verify(damaged));
  for(const m of bank.models){
    assert.equal(m.counts.length,355);
    assert.equal(m.counts.reduce((a,b)=>a+b),m.total);
    const ranked=fp.rank(bank,[{counts:m.counts,expected:m.total}]);
    assert.equal(ranked[0].id,m.id);
    assert.equal(ranked[0].distance,0);
  }
});
test('insufficient or malformed batches do not rank',()=>{
  const a={counts:fp.profile(Array(120).fill(1)),expected:223};
  assert.deepEqual(fp.rank(bank,[a]),[]);
  assert.deepEqual(fp.rank(bank,[{...a,expected:200,valid:false}]),[]);
  assert.deepEqual(fp.rank(bank,[{...a,expected:200},a]),[]);
});
test('reject offsite, unapproved or oversized relay input before upstream access',async t=>{
  const stub=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected');});
  for(const [req,code] of [[new Request(local),405],[post(envelope,{origin:'https://other.example'}),403],
    [post(envelope,{'X-GK-Relay':''}),403],[post(envelope,{Authorization:''}),401],
    [post({...envelope,target:'https://other.example'}),400],
    [post({...envelope,body:{...envelope.body,input:'not a probe'}}),400],
    [post({...envelope,body:{...envelope.body,max_output_tokens:8888}}),400],
    [post({...envelope,body:'x'.repeat(18001)}),400]]){
    assert.equal((await detect({request:req})).status,code);
  }
  assert.equal(stub.mock.callCount(),0);
});
test('end-to-end Responses over relay, fixed host and headers, closes on terminal event without EOF',async t=>{
  let cancelled=false;
  const server=async(url,init)=>{
    assert.equal(url,target+'/responses');
    assert.equal(init.redirect,'error');
    assert.equal(JSON.parse(init.body).input,options.prompt);
    assert.equal(init.headers.Cookie,undefined);
    return new Response(new ReadableStream({start(c){
      for(const part of ['event: response.output_text.delta\ndata: {"type":"response.out','put_text.delta","delta":"[2,5]"}\n\n','data: {"type":"response.completed"}\n\n'])
        c.enqueue(new TextEncoder().encode(part));
    },cancel(){cancelled=true;}}),{headers:{'Content-Type':'text/event-stream','Set-Cookie':'unused'}});
  };
  const mock=t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(url!=='/api/detect')return server(url,init);
    const req=new Request(local+url,{...init,headers:{...init.headers,origin:local}});
    const res=await detect({request:req});
    assert.equal(res.headers.get('Set-Cookie'),null);
    assert.match(res.headers.get('cache-control'),/no-store/);
    return res;
  });
  const result=await api.call({...options,key:'fixture',relay:true,timeout:1500});
  assert.equal(result.text,'[2,5]');
  assert.equal(mock.mock.callCount(),2);
  assert(cancelled);
});
test('catalog fetch uses GET, redacts upstream errors; partial stream cannot be scored',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,target+'/models');assert.equal(init.method,'GET');
    return new Response('private upstream failure',{status:401});
  });
  const res=await detect({request:post({...envelope,body:null})});
  assert.equal(res.status,401);assert(!(await res.text()).includes('private'));
  mock.mock.mockImplementation(async()=>new Response('data: {"type":"response.output_text.delta","delta":"partial"}\n',{headers:{'content-type':'text/event-stream'}}));
  await assert.rejects(api.call({...options,key:'fixture'}),/提前断开/);
});
test('net check masks by default and does not expose full address cross-site',async()=>{
  const req=(suffix='',site='same-origin')=>new Request(local+'/api/net-check'+suffix,{headers:{'CF-Connecting-IP':'192.0.2.4','Sec-Fetch-Site':site}});
  const result=await (await net({request:req()})).json();
  assert.equal(result.ipMasked,'192.0.*.*');assert(!('ipFull' in result));
  assert.equal((await net({request:req('?full=1','cross-site')})).status,403);
  assert.equal((await (await net({request:req('?full=1')})).json()).ipFull,'192.0.2.4');
  const from=async country=>{const r=req();Object.defineProperty(r,'cf',{value:{country,asOrganization:'X'}});return (await (await net({request:r})).json());};
  assert.deepEqual((await from('US')).services,{claude:true,chatgpt:true,gemini:true});assert.deepEqual((await from('YE')).services,{claude:false,chatgpt:true,gemini:true});
  assert.deepEqual((await from('XX')).services,{claude:null,chatgpt:null,gemini:null});assert.equal((await from('CN')).flags.restrictedRegion,true);
});
test('vote has no seeds, rejects unknown input and reports persistence failures',async()=>{
  const req=m=>new Request(local+'/api/vote?model='+m);
  assert.equal((await vote({request:req('other')})).status,400);
  assert.deepEqual((await (await vote({request:req('deepseek')})).json()).counts,{ok:0,degraded:0});
  assert.equal((await vote({request:post({model:'deepseek',kind:'unknown'})})).status,400);
  const ok=await (await vote({request:post({model:'deepseek',kind:'ok'})})).json();
  assert.equal(ok.counts.ok,1);assert.equal(ok.persisted,false);
  assert.equal((await vote({request:req('openai'),env:{GOUZIKIT_KV:{get:async()=>{throw Error();}}}})).status,503);
});
test('unusable status payloads stay unknown',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({}));
  const data=await (await status({request:new Request(local)})).json();
  assert(data.statuses.every(s=>s.indicator==='unknown'&&s.activeIncidents===null));
});

test('one unambiguous numeric answer survives gateway formatting without collecting metadata',()=>{
  const nums=Array.from({length:223},(_,i)=>(i*37%355)+1),raw=JSON.stringify(nums);
  for(const input of [
    '<think>123, 456</think>\nHere are 223 numbers:\n\x60\x60\x60json\n'+raw+'\n\x60\x60\x60',
    'Here are 223 choices: '+raw+' (223 total)',
    JSON.stringify({id:999,numbers:nums,usage:{output_tokens:200}}),
    JSON.stringify({data:{output:[{type:'reasoning',text:'123'},{type:'message',content:[{text:raw}]}]}}),
    nums.join('，')+'。', '答案：'+nums.join('、')
  ]) assert.deepEqual(fp.extract(api.parse(input)),{valid:true,nums,excluded:0});
  const one=fp.extract(JSON.stringify([...nums,356]));
  assert.equal(one.excluded,1);assert.deepEqual(one.nums,nums);
  for(const bad of ['{}','<think>'+raw,raw+raw,'1.5, 2, 3','-7, 2','1,2,0','[1,2','[1,2] 3,4',
    '{"error":{"data":[1,2]}}','{"numbers":[1,2],"values":[3,4]}','{"status":"incomplete","output_text":"1,2,3"}',
    'data: {"choices":[{"delta":{"content":"[1,2]"}}]}'])assert.equal(fp.extract(api.parse(bad)).valid,false,bad);
});
test('Responses event names, usage and full snapshots do not duplicate deltas',async t=>{
  const body='event: response.output_text.delta\ndata: {"delta":"[1,"}\n\nevent: response.output_text.done\ndata: {"text":"[1,2]"}\n\nevent: response.completed\ndata: {"response":{"model":"custom/模型 A","usage":{"output_tokens":5,"input_tokens_details":{"cached_tokens":0}}}}\n\n';
  assert.equal(api.parse(body),'[1,2]');
  t.mock.method(globalThis,'fetch',async()=>new Response(body,{headers:{'Content-Type':'text/event-stream'}}));
  const r=await api.call({...options,key:'fixture'});
  assert.equal(r.text,'[1,2]');assert.equal(r.returnedModel,'custom/模型 A');
  assert.equal(r.transport,'SSE');assert.equal(r.tokens,5);assert.equal(r.cached,0);
});
function edge(input){
  const request=post(input);
  Object.defineProperty(request,'cf',{value:{colo:'TEST'}});
  return detect({request});
}
test('custom public relays preserve the chosen namespace and approved protocol only',async t=>{
  const target='https://models.vendor.com/proxy/tenant/v1';
  assert.equal((await detect({request:post({...envelope,target})})).status,400);
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls.push({url,init});return Response.json({data:[]});
  });
  for(const [proto,tail] of [['openai-chat','chat/completions'],['openai-resp','responses'],['anthropic','messages']]){
    const full=target+'/'+tail;
    assert.equal(api.suggest(full),proto);
    assert(api.relayFor(full,proto));
    const body=api.payload(proto,'[高并发] vendor/model:latest',options.prompt);
    const res=await edge({target,proto,body:{...body,unexpected:1}});
    assert.equal(res.status,200);await res.json();
    const {url,init}=calls.at(-1);
    assert.equal(url,full);assert.equal(init.redirect,'error');assert(!('unexpected' in JSON.parse(init.body)));
    assert.equal(!!init.headers['x-api-key'],proto==='anthropic');
    assert.equal(!!init.headers.Authorization,proto!=='anthropic');
  }
  await (await edge({...envelope,target,body:null})).json();
  assert.equal(calls.at(-1).url,target+'/models');assert.equal(calls.at(-1).init.method,'GET');
  assert.equal(calls.length,4);
});
test('custom relay blocks ambiguous destinations, private hosts and unsupported requests',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected request');});
  for(const target of ['http://models.vendor.com','https://127.1','https://2130706433','https://[::1]','https://internal',
    'https://gouzikit.com','https://test.local','https://a.internal','https://a.example','https://x.lan','https://127.0.0.1.nip.io',
    'https://relay.vendor.com:22','https://a@relay.vendor.com','https://relay.vendor.com/a/../b','https://relay.vendor.com?a',
    'https://relay.vendor.com/#dev','https://relay.vendor.com/a%2fb','https://relay.vendor.com//a']){
    assert.equal((await edge({...envelope,target})).status,400,target);
  }
  assert.equal((await edge({...envelope,proto:'unlisted'})).status,400);
  assert.equal((await edge({...envelope,body:{...envelope.body,model:'bad\nid'}})).status,400);
  assert.equal(mock.mock.callCount(),0);
});
