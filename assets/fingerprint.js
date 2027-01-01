/* Exploratory matching against Dubias aggregate counts. No model identity or confidence inference. */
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
  return {verify,extract,profile,rank};
});
