/* 与公开参照库做行为相似度比较。三档判定按留出样本核对过误差，但不构成身份证明。 */
(function(root,make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.GouziFingerprint = make();
})(globalThis, () => {
  const pin='6fb92f45419b214f1d77f0ce74e36ebc0b44611703f408f571301454f5fa5d1f';
  async function verify(bytes) {
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
    if (hash!==pin) throw new Error('参照库校验失败');
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  // Extract a single list. Never harvest arbitrary numbers from descriptive text.
  function extract(clean,maxVal=355) {
    const fail=reason=>({nums:[],valid:false,reason});
    if(typeof clean!=='string'||clean.length>128000)return fail('正文为空或过长');
    let s=clean.replace(/[０-９，；：［］]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248))
      .replace(/[\u200b\ufeff]/g,'').replace(/^\s*<think>[\s\S]*?<\/think>/i,'').trim();
    if(!s || /<\/?(think|reasoning)\b/i.test(s))return fail('没有可用的最终回答');
    const fences=s.split('\x60\x60\x60');
    if(fences.length!==1){
      if(fences.length!==3||/[\[\]{}]|\d\s*[,、]\s*\d/.test(fences[0]+fences[2]))return fail('代码块不完整或存在多组序列');
      s=fences[1].replace(/^\s*(?:json|text|plaintext|python|js|javascript)\b/i,'').trim();
    }
    if(s.startsWith('{')){
      let obj;
      try{obj=JSON.parse(s);}catch{return fail('JSON 对象不完整');}
      const fields=['numbers','integers','sequence','values','choices','result','results','data','answer','output','list','array','数字','整数'];
      const lists=fields.map(k=>obj?.[k]).filter(Array.isArray);
      if(obj.error||obj.status==='incomplete'||lists.length!==1||!lists[0].every(Number.isSafeInteger))
        return fail('未找到唯一的整数数组');
      s=lists[0].join(',');
    }else if(/[\[\]]/.test(s)){
      const a=s.indexOf('['),b=s.indexOf(']');
      if(a<0||b<=a||a!==s.lastIndexOf('[')||b!==s.lastIndexOf(']'))return fail('数组不完整或有多组数组');
      const extra=s.slice(0,a)+' '+s.slice(b+1);
      if(/[{}]|[\d]\s*[,、]\s*\d/.test(extra))return fail('正文含多组数据');
      s=s.slice(a+1,b).trim();
    }else{
      s=s.replace(/^[^\n\d{}]{1,90}[:\n]\s*/,'').replace(/[。.!?？！]\s*$/,'').trim();
    }
    if(!s||!(/^[\d\s,;、]+$/u.test(s)))return fail('正文混有非整数、说明或省略符');
    const entries=s.match(/\d+/g)||[];
    if(!entries.length||entries.length>2048)return fail('数字数量异常');
    const nums=entries.map(Number).filter(n=>n>=1&&n<=maxVal);
    const excluded=entries.length-nums.length;
    if(excluded>entries.length*.02)return fail('有 '+excluded+' 个数超出 1–'+maxVal+'，超过 2%');
    return {nums,valid:true,excluded};
  }

  function profile(nums) {
    const counts=Array(355).fill(0);
    for(const n of nums) if(Number.isInteger(n)&&n>0&&n<=355) counts[n-1]++;
    return counts;
  }
  function rank(bank,batches) {
    if (!bank || !batches.length || batches.some(b=>b.counts.length!==355 ||
        b.valid===false || b.counts.reduce((a,v)=>a+v,0)<Math.max(80,Math.ceil(.55*b.expected)))) return [];
    const hist=Array(355).fill(0);
    for(const b of batches) b.counts.forEach((v,i)=>hist[i]+=v);
    const total=hist.reduce((a,v)=>a+v,0);
    return bank.models.map(({id,counts,n,total:size})=>{
      let distance=0;
      for(let i=0;i<355;i++){
        const p=hist[i]/total,q=counts[i]/size,m=(p+q)/2;
        if(p) distance+=p*Math.log2(p/m)/2;
        if(q) distance+=q*Math.log2(q/m)/2;
      }
      return {id,n,distance:Math.max(0,distance)};
    }).sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));
  }
  const ldaPin='2f480a347814cc95219cab3c5b92814288ded2e4318ab3e43ac3a2484e7f0916';
  async function verifyDiscriminant(bytes) {
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
    if (hash!==ldaPin) throw new Error('判别权重校验失败');
    return loadDiscriminant(JSON.parse(new TextDecoder().decode(bytes)));
  }
  function loadDiscriminant(data) {
    const raw=atob(data.weights),buf=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)buf[i]=raw.charCodeAt(i);
    const view=new DataView(buf.buffer),weights=new Float64Array(buf.length/2);
    for(let i=0;i<weights.length;i++)weights[i]=view.getInt16(i*2,true)*data.scale;
    if(weights.length!==data.ids.length*355)throw new Error('判别权重维度不符');
    return {...data,weights};
  }
  const enough=(n,expected)=>n>=Math.max(80,Math.ceil(.55*expected));
  function embed(counts) {
    const n=counts.reduce((a,v)=>a+v,0);
    return Float64Array.from(counts,v=>Math.sqrt(v/n));
  }
  // 返回按匹配度降序的候选。gap 是与第一名的证据差，批数越多差距越可信。
  function discriminate(lda,batches) {
    if(!lda||!batches.length||batches.some(b=>b.valid===false||b.counts.length!==355||
        !enough(b.counts.reduce((a,v)=>a+v,0),b.expected)))return [];
    const x=new Float64Array(355);
    for(const b of batches)embed(b.counts).forEach((v,i)=>{x[i]+=v/batches.length;});
    const rows=lda.ids.map((id,c)=>{
      let s=lda.bias[c];
      for(let i=0;i<355;i++)s+=lda.weights[c*355+i]*x[i];
      return {id,score:s*batches.length};
    }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
    return rows.map(r=>({id:r.id,gap:rows[0].score-r.score}));
  }
  const family=id=>{
    const s=String(id||'').toLowerCase().split('/').pop();
    const hit=[['claude',/^claude/],['gpt',/^(gpt|chatgpt|codex|o\d)/],['gemini',/^gemini/],['deepseek',/^deepseek/],['grok',/^grok/],
      ['qwen',/^(qwen|qwq)/],['glm',/^(glm|chatglm)/],['kimi',/^(kimi|moonshot)/],['minimax',/^(minimax|abab)/],['mimo',/^mimo/],
      ['seed',/^(seed|doubao)/],['step',/^step/],['hunyuan',/^(hy\d|hunyuan)/],['muse',/^muse/],['mistral',/^(mistral|magistral|devstral)/]].find(([,re])=>re.test(s));
    return hit?hit[0]:s.split('-')[0];
  };
  const MATCH_GAP=8,NEAR_GAP=30;
  function verdict(rows,target) {
    if(!rows.length)return {kind:'invalid',rank:-1,gap:null};
    const pos=rows.findIndex(r=>r.id===target);
    if(pos<0)return {kind:'unset',rank:-1,gap:null};
    const gap=rows[pos].gap;
    return {kind:pos===0||gap<=MATCH_GAP?'match':gap<=NEAR_GAP?'near':'mismatch',rank:pos+1,gap};
  }
  // 中转站常改写型号写法：去掉供应商前缀、日期、思考后缀，并统一小数点。
  const canon=id=>String(id||'').toLowerCase().trim().split('/').pop().replace(/^\[[^\]]*\]\s*/,'').replace(/[:@].*$/,'')
    .replace(/(\d)[-_](?=\d{1,2}(?:\D|$))/g,'$1.').replace(/-(20\d{6}|20\d\d-\d\d-\d\d|latest|thinking|reasoning|max|xhigh|high|medium|low)$/,'');
  function suggestReference(ids,model) {
    const raw=String(model||'').toLowerCase().trim();
    if(!raw)return '';
    if(ids.includes(raw))return raw;
    const key=canon(raw),hits=ids.filter(id=>id===key||canon(id)===key);
    return hits.length===1?hits[0]:hits.includes(key)?key:'';
  }
  return {verify,extract,profile,rank,verifyDiscriminant,loadDiscriminant,enough,embed,discriminate,verdict,family,suggestReference,MATCH_GAP,NEAR_GAP};
});
