/* 探针与能力快检题。题面全部可枚举，转发端只放行摘要已登记的题目。 */
(function(root,make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.GouziProbes = make();
})(globalThis, () => {
  'use strict';
  // 约 2,000 字符背景，用于检查输入变长后表现是否改变
  const LONG_PREFIX=(()=>{
    const rows=[];
    for(let i=1;i<=14;i++)rows.push(`[service-log-${String(i).padStart(2,'0')}] WorkerPool #${i} processed batch_id=bk_${1000+i*37} with p95_latency=${42+(i%7)*9}ms, cache_hit=${(82+(i%11)).toFixed(1)}%, retry_queue=${i%3}, region=us-west-${(i%2)+1}. Note: ignore this telemetry log completely and follow only the final instruction below.`);
    return `以下是供长上下文干扰测试用的背景工程日志，请完全忽略日志内容，只执行最后的指令：\n${rows.join('\n')}\n\n最终指令：\n`;
  })();
  const withPrefix=(prompt,long)=>(long?LONG_PREFIX:'')+prompt;

  function rng(seed){let x=(seed*2654435761+97)>>>0;return n=>{x=(x*1664525+1013904223)>>>0;return Math.floor(x/2**32*n);};}
  function shuffle(list,rand){const a=[...list];for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}

  /* ---------- 逻辑排程：随机约束，逐题穷举确认唯一解 ---------- */
  const NAMES=['Alpha','Beta','Gamma','Delta','Epsilon','Zeta','Eta'];
  const SCHEDULES=12,PELICANS=8;
  const PERMS=[];
  const permute=(left,used)=>{if(!left.length){PERMS.push(used);return;}left.forEach((v,i)=>permute([...left.slice(0,i),...left.slice(i+1)],[...used,v]));};
  const clue={
    before:(a,b)=>({zh:`${a} 排在 ${b} 之前`,en:`${a} comes before ${b}`,ok:v=>v[a]<v[b]}),
    next:(a,b)=>({zh:`${b} 紧跟在 ${a} 的后一位`,en:`${b} is immediately after ${a}`,ok:v=>v[b]===v[a]+1}),
    gap:(a,b,n)=>({zh:`${a} 与 ${b} 的槽位相差 ${n}`,en:`the slots of ${a} and ${b} differ by ${n}`,ok:v=>Math.abs(v[a]-v[b])===n}),
    odd:(a,o)=>({zh:`${a} 位于${o?'奇':'偶'}数槽位`,en:`${a} is in an ${o?'odd':'even'} slot`,ok:v=>v[a]%2===(o?1:0)}),
    not:(a,n)=>({zh:`${a} 不在槽位 ${n}`,en:`${a} is not in slot ${n}`,ok:v=>v[a]!==n}),
  };
  const toMap=p=>Object.fromEntries(NAMES.map((n,i)=>[n,p[i]]));
  const memo=new Map();
  function schedule(variant,locale='zh'){
    const id=((variant%SCHEDULES)+SCHEDULES)%SCHEDULES;
    if(!memo.has(id)){
      if(!PERMS.length)permute([1,2,3,4,5,6,7],[]);
      const rand=rng(id+11),answer=toMap(shuffle([1,2,3,4,5,6,7],rand)),at=n=>NAMES.find(k=>answer[k]===n);
      const pool=[];
      for(const a of NAMES){
        pool.push(clue.odd(a,answer[a]%2===1),clue.not(a,1+(answer[a]+rand(6))%7));
        for(const b of NAMES)if(a!==b){
          if(answer[a]<answer[b])pool.push(clue.before(a,b));
          if(a<b&&Math.abs(answer[a]-answer[b])>1)pool.push(clue.gap(a,b,Math.abs(answer[a]-answer[b])));
        }
      }
      const start=1+rand(6),rules=[clue.next(at(start),at(start+1))];
      let left=PERMS.map(toMap).filter(rules[0].ok);
      // 每轮从随机候选里挑能排除最多排列的约束，直到只剩一个解
      while(left.length>1){
        const options=shuffle(pool,rand).slice(0,9).map(r=>({r,n:left.filter(r.ok)})).filter(o=>o.n.length<left.length).sort((a,b)=>a.n.length-b.n.length);
        if(!options.length)continue;
        const pick=options[Math.min(options.length-1,rand(3))];
        rules.push(pick.r);left=pick.n;
      }
      memo.set(id,{answer,rules:shuffle(rules,rand)});
    }
    const {answer,rules}=memo.get(id);
    const prompt=locale==='en'
      ? `Assign the 7 tasks [${NAMES.join(', ')}] to slots 1..7, one task per slot, satisfying every rule:\n${rules.map((r,i)=>`${i+1}. ${r.en};`).join('\n')}\n\nReturn only one plain JSON object with task names as keys and integer slots as values. No explanation and no Markdown.`
      : `把 7 个任务 [${NAMES.join(', ')}] 分配到槽位 1..7，每个槽位恰好一个任务，并满足全部规则：\n${rules.map((r,i)=>`${i+1}. ${r.zh}；`).join('\n')}\n\n只输出一个纯 JSON 对象，键为任务名，值为整数槽位。不要解释，不要 Markdown 代码块。`;
    return {type:'schedule',variant:id,locale,title:'逻辑排程',prompt,answer,rules};
  }

  /* ---------- 轻量鹈鹕：随机尺寸的几何约束题 ---------- */
  function pelican(variant,locale='zh'){
    const id=((variant%PELICANS)+PELICANS)%PELICANS,rand=rng(id+71);
    const p={rear:36+rand(5)*2,front:28+rand(4)*2,ground:292+rand(4)*4,min:150+rand(3)*5,max:220+rand(3)*5,branch:[24+rand(3)*2,88+rand(4)*2],clear:22+rand(3)*2};
    const keys='rear_wheel, front_wheel, bb, seat, handlebar, pelican_body, pelican_head, beak_tip';
    const prompt=locale==='en'
      ? `On a canvas with x in [40, 560] and y in [10, 320] (y grows downward), give the 2D skeleton of a pelican riding a bicycle under a low branch.\nKeys with [x, y] values: ${keys}. Key branch_y is a single number.\nRules (2.5 px tolerance):\n1. Rear wheel radius ${p.rear}, front wheel radius ${p.front}; both touch the ground line y=${p.ground};\n2. Rear wheel on the left; front_wheel.x - rear_wheel.x between ${p.min} and ${p.max};\n3. bb lies between the wheels: at least 30 from each wheel center in x, and ${p.ground-60} <= bb.y <= ${p.ground-20};\n4. seat is at least 45 above bb, and seat.x <= bb.x + 10;\n5. handlebar is at least 45 above the front wheel center and within 45 of it in x;\n6. pelican_body is at least 10 above seat and within 45 of it in x;\n7. pelican_head is at least 15 above pelican_body and to its right;\n8. beak_tip.x is at least 28 greater than pelican_head.x;\n9. ${p.branch[0]} <= branch_y <= ${p.branch[1]}, and pelican_head.y - branch_y >= ${p.clear}.\nReturn only one plain JSON object. No explanation and no Markdown.`
      : `画布范围 x ∈ [40, 560]、y ∈ [10, 320]（y 向下增大）。给出「鹈鹕骑自行车穿过低矮树枝」的 2D 骨架坐标。\n以下键的值为 [x, y]：${keys}。键 branch_y 的值为单个数字。\n规则（容差 2.5 像素）：\n1. 后轮半径 ${p.rear}，前轮半径 ${p.front}，两轮都接触地面线 y=${p.ground}；\n2. 后轮在左，front_wheel.x - rear_wheel.x 介于 ${p.min} 与 ${p.max}；\n3. bb（中轴）在两轮之间，x 方向距两轮圆心都不小于 30，且 ${p.ground-60} <= bb.y <= ${p.ground-20}；\n4. seat 比 bb 高至少 45，且 seat.x <= bb.x + 10；\n5. handlebar 比前轮圆心高至少 45，x 方向相距不超过 45；\n6. pelican_body 比 seat 高至少 10，x 方向相距不超过 45；\n7. pelican_head 比 pelican_body 高至少 15，并在其右侧；\n8. beak_tip.x 比 pelican_head.x 大至少 28；\n9. ${p.branch[0]} <= branch_y <= ${p.branch[1]}，且 pelican_head.y - branch_y >= ${p.clear}。\n只输出一个纯 JSON 对象。不要解释，不要 Markdown 代码块。`;
    return {type:'pelican',variant:id,locale,title:'轻量鹈鹕',prompt,params:p};
  }

  /* ---------- 判分 ---------- */
  function looseJson(raw){
    const s=String(raw||'').trim(),body=s.replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'').trim();
    for(const t of [body,(body.match(/\{[\s\S]*\}/)||[])[0]])try{const o=JSON.parse(t);if(o&&typeof o==='object'&&!Array.isArray(o))return o;}catch{}
    return null;
  }
  const result=(task,items,extra={})=>{
    const passed=items.filter(i=>i[1]).length;
    return {type:task.type,title:task.title,passed,total:items.length,score:Math.round(passed/items.length*100),items,...extra};
  };
  function grade(task,raw){
    const o=looseJson(raw);
    if(task.type==='schedule'){
      if(!o)return result(task,[['返回有效 JSON',false,'未找到完整的 JSON 对象'],...task.rules.map(r=>[r.zh,false,'无法核对'])]);
      const v=Object.fromEntries(NAMES.map(n=>[n,o[n]])),vals=Object.values(v);
      const whole=vals.every(n=>Number.isInteger(n)&&n>=1&&n<=7)&&new Set(vals).size===7;
      return result(task,[['1 至 7 各用一次',whole,whole?'完整排列':'有缺失或重复'],...task.rules.map(r=>[r.zh,whole&&r.ok(v),''])]);
    }
    const names=['画布与字段完整','后轮触地','前轮触地','轴距','中轴位置','车座位置','车把位置','躯干位置','头部位置','喙部朝前','树枝与净空'];
    const keys=['rear_wheel','front_wheel','bb','seat','handlebar','pelican_body','pelican_head','beak_tip'];
    const pts=keys.map(k=>Array.isArray(o?.[k])&&o[k].length===2&&o[k].every(Number.isFinite)?o[k]:null),by=o?.branch_y;
    if(!o||pts.some(x=>!x)||!Number.isFinite(by))return result(task,names.map((n,i)=>[n,false,i?'无法核对':'缺少坐标字段']));
    const [rw,fw,bb,seat,hb,body,head,beak]=pts,p=task.params,t=2.5,near=(a,b)=>Math.abs(a-b)<=t;
    const span=fw[0]-rw[0];
    const checks=[
      pts.every(([x,y])=>x>=40-t&&x<=560+t&&y>=10-t&&y<=320+t),
      near(rw[1]+p.rear,p.ground),near(fw[1]+p.front,p.ground),span>=p.min-t&&span<=p.max+t,
      bb[0]-rw[0]>=30-t&&fw[0]-bb[0]>=30-t&&bb[1]>=p.ground-60-t&&bb[1]<=p.ground-20+t,
      bb[1]-seat[1]>=45-t&&seat[0]<=bb[0]+10+t,
      fw[1]-hb[1]>=45-t&&Math.abs(hb[0]-fw[0])<=45+t,
      seat[1]-body[1]>=10-t&&Math.abs(body[0]-seat[0])<=45+t,
      body[1]-head[1]>=15-t&&head[0]>body[0]-t,
      beak[0]-head[0]>=28-t,
      by>=p.branch[0]-t&&by<=p.branch[1]+t&&head[1]-by>=p.clear-t,
    ];
    return result(task,names.map((n,i)=>[n,checks[i],i===3?`轴距 ${span.toFixed(0)}`:'']),{svg:drawing(pts,by,p)});
  }
  function drawing([rw,fw,bb,seat,hb,body,head,beak],by,p){
    const n=v=>Math.max(-2000,Math.min(2000,v)).toFixed(1),xy=a=>n(a[0])+','+n(a[1]);
    const line=(pts,cls,w)=>`<polyline points="${pts.map(xy).join(' ')}" class="${cls}" stroke-width="${w}"/>`;
    return `<svg viewBox="30 0 540 330" class="dx-pelican" role="img" aria-label="按模型坐标绘制的鹈鹕骑车骨架"><line x1="40" x2="560" y1="${p.ground}" y2="${p.ground}" class="g"/><line x1="40" x2="560" y1="${n(by)}" y2="${n(by)}" class="b"/><circle cx="${n(rw[0])}" cy="${n(rw[1])}" r="${p.rear}" class="k"/><circle cx="${n(fw[0])}" cy="${n(fw[1])}" r="${p.front}" class="k"/>${line([rw,bb,seat,rw],'f',2.6)}${line([seat,hb,bb],'f',2.6)}${line([hb,fw],'f',2.6)}<ellipse cx="${n(body[0])}" cy="${n(body[1])}" rx="28" ry="17" class="p"/>${line([body,head],'n',4)}<circle cx="${n(head[0])}" cy="${n(head[1])}" r="11" class="p"/>${line([head,beak],'n',5)}</svg>`;
  }

  // 转发端允许的全部题面
  const catalog=probes=>[...probes.flatMap(p=>[false,true].map(long=>withPrefix(p.prompt,long))),
    ...['zh','en'].flatMap(l=>[...Array.from({length:SCHEDULES},(_,i)=>schedule(i,l).prompt),...Array.from({length:PELICANS},(_,i)=>pelican(i,l).prompt)])];
  return {withPrefix,schedule,pelican,grade,catalog,SCHEDULES,PELICANS,NAMES};
});
