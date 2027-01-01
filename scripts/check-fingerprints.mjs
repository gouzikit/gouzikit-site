// Offline diagnostic. The held-out data must never be enrolled into the reference library.
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import fp from '../assets/fingerprint.js';
import api from '../assets/model-api.js';
const digest=x=>createHash('sha256').update(x).digest('hex');
const lines=b=>b.toString('utf8').trim().split('\n').map(l=>JSON.parse(l));
const bank=await fp.verify(Buffer.from(read('data/fingerprints-v1.json','utf8').replaceAll('\r\n','\n')));
const ref=read(process.argv[2]),holdout=read(process.argv[3]);
assert.equal(digest(ref),bank.hashes['unified_reference.jsonl']);
assert.equal(digest(holdout),'0fa2d267919ba02e133805244aa25657be4203838ee2a744ae1b8915a2e464af');
const seen=new Set(lines(ref).flatMap(b=>b.samples.map(s=>digest(s.text))));
const known=new Set(bank.models.map(m=>m.id));
const first=new Map();
const attempts=lines(holdout);
for(const r of attempts){
  assert.equal(r.purpose,'holdout');
  if(r.status!=='accepted')continue;
  assert.equal(digest(r.text),r.text_sha256);
  assert(!seen.has(r.text_sha256));
  const old=first.get(r.sample_id);
  if(!old || old.attempt>r.attempt)first.set(r.sample_id,r);
}
const totals={attempts:attempts.length,acceptedUnique:first.size,outside:0,invalid:0,scored:0,top1:0,top5:0};
for(const r of first.values()){
  if(!known.has(r.model)){totals.outside++;continue;}
  const {nums,valid}=fp.extract(api.parse(r.text));
  const ranking=fp.rank(bank,[{expected:r.expected_count,valid,counts:fp.profile(nums)}]);
  if(!ranking.length){totals.invalid++;continue;}
  totals.scored++;
  const pos=ranking.findIndex(m=>m.id===r.model);
  assert(pos>=0);
  if(pos===0)totals.top1++;
  if(pos<5)totals.top5++;
}
console.log(totals);
