// Offline only. Input: checkout of Ikaleio/dubias or a flat directory of its 4 pinned files.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=process.argv[2];
assert(root,'Provide a local Dubias data directory');
const revision='a83878c97a1f4a99168e02ad1b4f760ea99dde1e';
const hashes={
  'LICENSE':'238afb57e498990742f84b9ce6167b4e256ac06104a9938ce953bc41c14bea51',
  'unified_bank.json':'25029b7342d9236babfe37312906c0eb3a56eee93d4d52c3dda695149c5a70b6',
  'unified_reference.jsonl':'c336b7a51751903e2d43523a4e265e58aed0395609ccd98fbd47089da03d2a93',
  'enrollment-suite.json':'18ccae737392254cbe3bc274a01d5adc8f896a64e79d2bacac0d3ac1444f40c9',
};
function verified(name){
  let b;
  try{b=read(join(root,name));}catch{b=read(join(root,'data',name));}
  assert.equal(createHash('sha256').update(b).digest('hex'),hashes[name],name);
  return b.toString('utf8');
}
const license=verified('LICENSE');
const bank=JSON.parse(verified('unified_bank.json'));
assert.equal(bank.reference_sha256,hashes['unified_reference.jsonl']);
const batches=verified('unified_reference.jsonl').trim().split('\n').map(line=>JSON.parse(line));
const count=new Map();
for(const b of batches){
  assert.equal(b.purpose,'reference');
  count.set(b.model.id,(count.get(b.model.id)||0)+b.samples.length);
}
const models=bank.models.map(({id,response_count:n,valid_number_count:total,counts})=>{
  assert.equal(count.get(id),n);
  assert.equal(counts.length,355);
  assert(counts.every(v=>Number.isSafeInteger(v)&&v>=0));
  assert.equal(counts.reduce((s,v)=>s+v,0),total);
  count.delete(id);
  return {id,n,total,counts};
});
assert.equal(count.size,0);
const prompts=JSON.parse(verified('enrollment-suite.json')).slice(3,6).map(q=>{
  assert(!q.system && !q.user_prefix && /^query-0[456]$/.test(q.challenge_id));
  return {id:q.challenge_id,count:q.expected_count,prompt:q.prompt};
});
write('data/fingerprints-v1.json',JSON.stringify({schema:1,revision,hashes,source:'https://github.com/Ikaleio/dubias/tree/'+revision,
  built:bank.built_at,models,prompts})+'\n');
write('data/DUBIAS-LICENSE.txt',license.replace(/\r\n/g,'\n'));
console.log(models.length,models.reduce((n,m)=>n+m.n,0));
