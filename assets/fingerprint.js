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
  function extract(clean,maxVal=355) {
    const matches = clean.match(/-?\d+/g) || [];
    const nums = matches.map((s) => Number(s)).filter((n) => Number.isInteger(n) && n >= 1 && n <= maxVal);
    const valid = /^[\s\[\],，、;；0-9]+$/u.test(clean) && nums.length===matches.length;
    return { nums, valid };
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
