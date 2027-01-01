import {test} from 'node:test';
import assert from 'node:assert/strict';
import api from '../assets/model-api.js';

const root='https://gateway.example/api';
test('no repeated version or route for the three supported protocols',()=>{
  for (const [proto,path] of Object.entries({'openai-chat':'chat/completions','openai-resp':'responses',anthropic:'messages'})) {
    const url=root+'/v1/'+path;
    for(const base of [root,root+'/',root+'/v1/',url,url+'///']) assert.equal(api.endpoint(base,proto),url);
  }
  assert.equal(api.endpoint('http://127.0.0.1:8000/v1','openai-chat'),'http://127.0.0.1:8000/v1/chat/completions');
  assert.equal(api.endpoint(root+'/v2','anthropic'),root+'/v2/messages');
});
test('reject ambiguous paths, credentials, URL parameters and insecure remote destinations',()=>{
  for(const url of ['http://gateway.example',root+'?a=b',root+'#a','https://a:b@example.org',root+'/v1/messages','']) {
    assert.throws(()=>api.endpoint(url,'openai-resp'));
  }
});
test('extract only returned text without ids, usage, reasoning, tool calls or errors',()=>{
  const response={id:'123',usage:{total_tokens:456},output:[{type:'reasoning',text:'secret'},{type:'message',content:[{type:'output_text',text:'1,2,3'}]}]};
  assert.equal(api.parse(JSON.stringify(response)),'1,2,3');
  assert.equal(api.answer({content:[{type:'thinking',thinking:'unrelated'},{type:'text',text:'ok'}]}),'ok');
  assert.equal(api.answer({choices:[{message:{content:[{type:'text',text:'test'}]}}]}),'test');
  assert.equal(api.parse('{"error":{"message":"1 2 3"}}'),'');
  assert.equal(api.parse('[1,2,3]'),'[1,2,3]');
  assert.equal(api.answer({...response,status:'incomplete'}),'');
});
test('manual SSE parser handles all protocols, does not duplicate final text',()=>{
  for(const obj of [{choices:[{delta:{content:'ok'}}]},{delta:{text:'ok'}},{type:'response.output_text.delta',delta:'ok'}]){
    assert.equal(api.parse('data: '+JSON.stringify(obj)+'\r\ndata: {"response":{"output_text":"ok"}}\ndata: [DONE]'),'ok');
  }
  assert.equal(api.parse('data: {"error":{"code":402}}'),'');
});
const options={base:root+'/v1/',model:'fixture',key:'inert-test-input',prompt:'test',proto:'openai-resp'};
test('direct transport stays at the selected host and never retries',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async(url,req)=>{
    assert.equal(url, root+'/v1/responses');
    assert.equal(req.redirect,'error');
    assert.equal(req.credentials,'omit');
    assert.equal(req.referrerPolicy,'no-referrer');
    assert.equal(JSON.parse(req.body).input,'test');
    return Response.json({output:[{type:'message',content:[{type:'output_text',text:'ok'}]}]});
  });
  assert.equal((await api.call(options)).text,'ok');
  assert.equal(mock.mock.callCount(),1);
});
test('avoid reflecting upstream errors and stop on malformed replies',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>new Response('untrusted input',{status:401}));
  await assert.rejects(api.call(options),e=>e.message.includes('401')&&!e.message.includes('untrusted'));
  mock.mock.mockImplementation(async()=>new Response('<html>200</html>'));
  await assert.rejects(api.call(options),/JSON/);
  mock.mock.mockImplementation(async()=>Response.json({model:'fixture'}));
  await assert.rejects(api.call(options),/完整文本/);
  assert.equal(mock.mock.callCount(),3);
});
test('timeout and cancellation do not dispatch further requests',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason))));
  await assert.rejects(api.call({...options,timeout:10}),/超时/);
  const ctrl=new AbortController();
  const req=api.call({...options,signal:ctrl.signal});
  ctrl.abort();
  await assert.rejects(req,/取消/);
  await assert.rejects(api.call({...options,signal:ctrl.signal}),/取消/);
  assert.equal(mock.mock.callCount(),2);
});
