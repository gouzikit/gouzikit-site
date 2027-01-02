/** 降智监测页：满血率走势、报警记录、体感投票、API 速度、官方状态。样本不足时只显示积累进度。 */
(() => {
  'use strict';
  const S=window.GouziShell;
  if(!S||document.body.dataset.page!=='status')return;
  const {esc}=S,el=id=>document.getElementById(id);
  const NAMES={gpt:'GPT',claude:'Claude',gemini:'Gemini'},OFFICIAL={gpt:'openai',claude:'claude',gemini:'gemini'};
  const pct=v=>v===null||v===undefined?'—':Math.round(v*100)+'%';
  const pad=n=>String(n).padStart(2,'0');
  const clock=t=>{const d=new Date(t*1000);return pad(d.getHours())+':'+pad(d.getMinutes());};
  const date=t=>{const d=new Date(t*1000);return pad(d.getMonth()+1)+'-'+pad(d.getDate());};
  const week=t=>'周'+'日一二三四五六'[new Date(t*1000).getDay()];
  const json=async u=>{const r=await fetch(u,{cache:'no-store'});if(!r.ok)throw Error();return r.json();};
  let data=null,live=[],cli={},history=[],who='gpt',range='24h',speedRef='',metric='tps',span='14d';

  /* ---------- 折线图：空值断开，悬停读数 ---------- */
  function chart(host,{points,y0,y1,ticks,format,xs,label,band,tip,base}){
    const W=720,H=250,L=46,R=18,T=16,B=30,x=i=>L+(W-L-R)*(points.length<2?.5:i/(points.length-1)),y=v=>T+(H-T-B)*(1-(Math.max(y0,Math.min(y1,v))-y0)/(y1-y0));
    const runs=key=>{const out=[];let run=[];points.forEach((p,i)=>{if(p[key]===null||p[key]===undefined){if(run.length)out.push(run);run=[];}else run.push([x(i),y(p[key])]);});if(run.length)out.push(run);return out;};
    const path=r=>'M'+r.map(p=>p.map(n=>n.toFixed(1)).join(' ')).join('L'),main=runs('v');
    host.innerHTML=`<svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="${esc(label)}">
      ${band&&band[0]!==null?`<rect class="band" x="${L}" width="${W-L-R}" y="${y(band[1]).toFixed(1)}" height="${Math.max(1,y(band[0])-y(band[1])).toFixed(1)}"/>`:''}
      ${ticks.map(t=>`<path class="grid" d="M${L} ${y(t).toFixed(1)}H${W-R}"/><text class="ax" x="${L-9}" y="${(y(t)+4).toFixed(1)}" text-anchor="end">${esc(format(t))}</text>`).join('')}
      ${xs.map(([i,t],k)=>`<text class="ax" x="${x(i).toFixed(1)}" y="${H-8}" text-anchor="${k===0?'start':k===xs.length-1?'end':'middle'}">${esc(t)}</text>`).join('')}
      ${main.filter(r=>r.length>1).map(r=>`<path class="area" d="${path(r)}L${r.at(-1)[0].toFixed(1)} ${H-B}L${r[0][0].toFixed(1)} ${H-B}Z"/>`).join('')}
      ${base?runs('b').map(r=>`<path class="base" d="${path(r)}"/>`).join(''):''}
      ${main.map(r=>r.length>1?`<path class="line" d="${path(r)}"/>`:`<circle class="dot" cx="${r[0][0]}" cy="${r[0][1]}" r="3"/>`).join('')}
      ${points.map((p,i)=>p.state==='alarm'||p.state==='watch'?`<circle class="${p.state}" cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="5.5"/>`:'').join('')}
      <path class="cursor" d="M0 ${T}V${H-B}" visibility="hidden"/></svg><div class="st-tip" hidden></div>`;
    const svg=host.querySelector('svg'),line=host.querySelector('.cursor'),box=host.querySelector('.st-tip');
    const hide=()=>{box.hidden=true;line.setAttribute('visibility','hidden');};
    svg.onpointermove=e=>{
      const r=svg.getBoundingClientRect(),i=Math.max(0,Math.min(points.length-1,Math.round(((e.clientX-r.left)/r.width*W-L)/(W-L-R)*(points.length-1)))),px=x(i);
      line.setAttribute('transform',`translate(${px.toFixed(1)} 0)`);line.setAttribute('visibility','visible');
      box.innerHTML=tip(points[i]);box.hidden=false;
      box.style.left=Math.max(0,Math.min(r.width-box.offsetWidth,px/W*r.width-box.offsetWidth/2))+'px';
    };
    svg.onpointerleave=hide;
  }

  /* ---------- 满血率 ---------- */
  const word={ok:'表现平稳',watch:'略低于平时',alarm:'明显低于平时',collecting:'积累中'};
  function renderTrend(){
    const p=data?.providers[who],name=NAMES[who];
    el('stTitle').textContent=name+' 降智实测';
    el('stTabs').innerHTML=Object.keys(NAMES).map(k=>{const s=data?.providers[k].state||'collecting';
      return `<button type="button" role="tab" aria-selected="${k===who}" tabindex="${k===who?0:-1}" data-who="${k}"><i class="${s}"></i>${NAMES[k]}${s==='collecting'?'<small>积累中</small>':''}</button>`;}).join('');
    el('stRange').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.range===range)));
    const caught=el('stCaught');caught.hidden=!p?.alarms.length;if(p?.alarms.length)caught.textContent=`近 30 天抓到 ${p.alarms.length} 次 ↓`;
    const banner=el('stBanner');
    if(!p){banner.className='st-banner';banner.textContent=data===false?'监测数据暂时无法读取，请稍后刷新。':'正在读取监测数据…';el('stChart').innerHTML='<div class="st-empty"></div>';el('stFoot').textContent='';return;}
    banner.className='st-banner '+p.state;
    const c=p.current;
    banner.innerHTML=p.state==='collecting'
      ?`<b>样本积累中</b>${data.enabled?`近 24 小时收到 ${p.samples24h} 份。近 2 小时满 ${data.minimum.window} 份、历史满 ${data.minimum.baseline} 份后开始判断。`:'匿名统计尚未开启，暂时没有满血率数据。'}`
      :`<b>近 2 小时${word[p.state]}</b>满血率 ${pct(c.rate)}，平时约 ${pct(c.base)}`;
    const day=range==='24h',src=day?p.points:p.days,has=src.some(x=>x.rate!==null);
    if(!has){el('stChart').innerHTML=`<div class="st-empty"><strong>还没有足够的样本画出走势</strong><p>做一次模型检测，就能为 ${name} 增加一份数据。</p><a class="md-btn sm" href="/detector/">去检测 →</a></div>`;el('stFoot').textContent='';return;}
    const points=src.map(x=>({t:x.t,v:x.rate,b:x.base,n:x.n,state:x.state})),low=Math.min(...points.flatMap(x=>[x.v??1,x.b??1])),y0=Math.max(0,Math.min(.5,Math.floor(low*10-.5)/10)),n=points.length;
    chart(el('stChart'),{points,y0,y1:1,ticks:[y0,(y0+1)/2,1],format:pct,base:day,label:`${name} ${day?'近 24 小时':'近 30 天'}满血率走势`,
      xs:day?[[0,'24 小时前'],[Math.floor(n/2),'12 小时前'],[n-1,clock(points[n-1].t)]]:[[0,date(points[0].t)],[Math.floor(n/2),date(points[Math.floor(n/2)].t)],[n-1,date(points[n-1].t)]],
      tip:x=>`<b>${day?date(x.t)+' '+clock(x.t):date(x.t)}</b>${x.v===null?'样本不足':`满血率 ${pct(x.v)}`}${x.b!=null?`<br>平时 ${pct(x.b)}`:''}<br>${x.n} 份样本`});
    el('stFoot').textContent=`近 24 小时满血率 ${pct(p.day)} · ${p.samples24h} 份`;
  }
  let allAlarms=false;
  function renderAlarms(){
    const host=el('stAlarms'),p=data?.providers[who],list=p?.alarms||[];
    if(!list.length){host.innerHTML=`<p class="st-none">${data?p.state==='collecting'?NAMES[who]+' 的样本还在积累，暂无报警记录。':'近 30 天没有抓到 '+NAMES[who]+' 的群体异常。':'暂无数据。'}</p>`;return;}
    host.innerHTML='<ol>'+list.slice(0,allAlarms?50:5).map(a=>`<li><div><strong>${date(a.start)} ${week(a.start)} ${clock(a.start)}–${clock(a.end)}</strong><small>持续 ${Math.max(1,Math.round((a.end-a.start)/3600))} 小时 · ${a.active?'进行中':'已恢复'}</small></div><span class="${a.level}">${a.level==='severe'?'明显降智':'轻度降智'}</span><p>最低的 2 小时满血率 ${pct(a.low)}，平时约 ${pct(a.base)}</p></li>`).join('')+'</ol>'+(list.length>5&&!allAlarms?`<button type="button" class="st-pill" id="stAll">查看全部 ${list.length} 条记录</button>`:'');
    el('stAll')?.addEventListener('click',()=>{allAlarms=true;renderAlarms();});
  }

  /* ---------- API 速度 ---------- */
  const unit={tps:'tok/s',ttft:'秒'},show=(k,v)=>v===null||v===undefined?'—':k==='tps'?v.toFixed(1):(v/1000).toFixed(2);
  function delta(k,now,old){
    if(now===null||old===null||!old)return '<small>暂无对比</small>';
    const d=Math.round((now/old-1)*100),better=k==='tps'?d>0:d<0;
    return `<small class="${Math.abs(d)<5?'':better?'up':'down'}">${d>0?'↑':d<0?'↓':''} ${Math.abs(d)}% ${Math.abs(d)<5?'基本持平':better?'更快':'更慢'}</small>`;
  }
  const spark=days=>{const v=days.map(d=>d.v),ok=v.filter(x=>x!==null);if(ok.length<2)return '<span class="st-spark none">走势积累中</span>';
    const a=Math.min(...ok),b=Math.max(...ok),pts=v.map((x,i)=>x===null?null:`${(i/13*120).toFixed(1)} ${(30-(x-a)/((b-a)||1)*26).toFixed(1)}`).filter(Boolean);return `<svg class="st-spark" viewBox="0 -1 120 34" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts.join('L')}"/></svg>`;};
  function renderSpeed(){
    const host=el('stSpeed'),list=data?.speeds||[];
    if(!list.length){host.innerHTML=`<p class="st-none">${data===false?'速度数据暂时无法读取。':'还没有型号攒够 5 份 API 检测样本。完成检测后会自动出现在这里。'}</p>`;return;}
    const m=list.find(s=>s.ref===speedRef)||list[0];speedRef=m.ref;
    const v=m[metric],src=span==='14d'?v.days:v.hours,pts=src.map(p=>({t:p.t,v:p.v})),vals=[...pts.map(p=>p.v),v.p25,v.p75].filter(x=>x!==null),peak=vals.length?Math.max(...vals)*1.1:1,unitStep=10**Math.floor(Math.log10(peak)),top=[1,2,3,4,5,6,8,10].map(k=>k*unitStep).find(t=>t>=peak);
    host.innerHTML=`<div class="st-speed"><div class="st-speed-main"><div class="st-bar"><strong>${esc(m.ref)}</strong><div><div class="st-switch" role="group" aria-label="指标"><button type="button" data-metric="tps" aria-pressed="${metric==='tps'}">吐字速度</button><button type="button" data-metric="ttft" aria-pressed="${metric==='ttft'}">首字等待</button></div><div class="st-switch" role="group" aria-label="时间范围"><button type="button" data-span="14d" aria-pressed="${span==='14d'}">近 14 天</button><button type="button" data-span="24h" aria-pressed="${span==='24h'}">近 24 小时</button></div></div></div>
      <div class="st-kpis"><div><small>近 24 小时中位</small><b>${show(metric,v.h24)}</b> ${unit[metric]}</div><div><small>较近 7 天</small>${delta(metric,v.h24,v.d7)}</div><div><small>14 天常见区间</small><span>${v.p25===null?'积累中':show(metric,v.p25)+'–'+show(metric,v.p75)+' '+unit[metric]}</span></div><div><small>样本</small><span>${m.n} 份</span></div></div><div id="stSpeedChart"></div></div>
      <div class="st-models">${list.map(s=>`<button type="button" data-ref="${esc(s.ref)}" aria-pressed="${s.ref===m.ref}"><strong>${S.vendorMiniSvg(s.ref,16)}${esc(s.ref)}</strong><span><b>${show('tps',s.tps.h24)}</b> tok/s ${delta('tps',s.tps.h24,s.tps.d7)}</span>${spark(s.tps.days)}<small>首字 ${show('ttft',s.ttft.h24)} 秒 · 能力快检 ${s.ability.h24===null?'积累中':Math.round(s.ability.h24)+'%'}</small></button>`).join('')}</div></div>`;
    if(pts.some(p=>p.v!==null))chart(el('stSpeedChart'),{points:pts,y0:0,y1:top,ticks:[0,top/2,top],format:x=>show(metric,x).replace(/\.\d+$/,metric==='tps'?'':'$&'),band:[v.p25,v.p75],label:`${m.ref} ${metric==='tps'?'吐字速度':'首字等待'}走势`,
      xs:[[0,span==='14d'?date(pts[0].t):'24 小时前'],[pts.length-1,span==='14d'?date(pts.at(-1).t):clock(pts.at(-1).t)]],tip:p=>`<b>${span==='14d'?date(p.t):date(p.t)+' '+clock(p.t)}</b>${p.v===null?'样本不足':show(metric,p.v)+' '+unit[metric]}`});
    else el('stSpeedChart').innerHTML='<div class="st-empty"><strong>这个时段样本不足</strong></div>';
  }

  /* ---------- 官方状态 ---------- */
  const health={none:['官方正常','ok'],minor:['轻微异常','watch'],maintenance:['维护中','watch'],major:['服务故障','alarm'],critical:['严重故障','alarm'],unknown:['暂未核实','collecting']};
  function renderOfficial(){
    el('stOfficial').innerHTML=Object.keys(NAMES).map(k=>{
      const s=live.find(x=>x.id===OFFICIAL[k]),[text,cls]=health[s?.indicator]||health.unknown,c=cli[k];
      const days=c?.publishedAt?Math.floor((Date.now()-Date.parse(c.publishedAt))/864e5):null;
      return `<details name="official"><summary><i class="${cls}"></i><b>${NAMES[k]}</b>${text}${c?`<small>${esc(c.version)}${days===null?'':` · ${days<1?'今天':days+' 天前'}发版`}</small>`:''}</summary><div><p>${s?.indicator==='none'?'官方状态页没有未结束的事件。':esc(s?.description||'暂时无法核实上游状态')}</p>${(s?.incidents||[]).map(i=>`<p>· ${esc(i.name)}</p>`).join('')}<a href="${esc(s?.pageUrl||'#')}" target="_blank" rel="noopener">官方状态页 ↗</a>${c?`<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)} 更新日志 ↗</a>`:''}</div></details>`;
    }).join('');
  }
  function renderHistory(){
    const since=Date.now()-14*864e5,rows=history.filter(h=>Date.parse(h.t)>=since);
    const list=[['openai','OpenAI'],['claude','Claude'],['gemini','Gemini'],['cursor','Cursor'],['github','GitHub']].map(([id,name])=>({name,cells:rows.filter(r=>r.providers?.[id]).map(r=>({t:Date.parse(r.t)/1000,i:r.providers[id].ind||'unknown'}))})).filter(r=>r.cells.length);
    el('stHistory').innerHTML=list.map(r=>{const known=r.cells.filter(c=>c.i!=='unknown'),good=known.filter(c=>c.i==='none').length;
      return `<div><strong>${r.name}</strong><span class="cells" role="img" aria-label="${r.name} 共 ${r.cells.length} 次采样，${good} 次正常">${r.cells.map(c=>`<i class="${(health[c.i]||health.unknown)[1]}" title="${date(c.t)} ${clock(c.t)} ${(health[c.i]||health.unknown)[0]}"></i>`).join('')}</span><small>${good} / ${known.length} 次正常</small></div>`;}).join('')||'<p class="st-none">暂无采样记录。</p>';
  }

  /* ---------- 投票 ---------- */
  const VKEY='gouzikit-vote-v3';
  const voted=()=>{try{const v=JSON.parse(localStorage.getItem(VKEY)||'{}')[el('stVoteModel').value];return v&&Date.now()-v.t<54e5?v:null;}catch{return null;}};
  let picked=null;
  function renderVote(note){
    const k=el('stVoteModel').value,c=data?.votes?.[k],mine=voted(),sum=c?c.ok+c.degraded:0;
    document.querySelectorAll('.st-vote button').forEach(b=>{b.disabled=!!mine;b.setAttribute('aria-pressed',String((mine?.kind||picked)===b.dataset.kind));b.querySelector('b').textContent=c?c[b.dataset.kind]:'';});
    el('stSymptoms').hidden=picked!=='degraded'||!!mine;
    const names={thinking:'思考变短',memory:'忘记约束',quality:'质量下降',speed:'变慢卡顿',refusal:'频繁拒答'};
    const main=c?Object.entries(c.symptoms).filter(s=>s[1]).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([s,n])=>`${names[s]} ${Math.round(n/Math.max(1,c.degraded)*100)}%`).join(' · '):'';
    el('stVoteNote').textContent=note||(mine?`已收到，${Math.max(1,Math.ceil((54e5-(Date.now()-mine.t))/6e4))} 分钟后可再投。`:'')+(sum?`近 24 小时 ${sum} 票${main?'，报障多为 '+main:''}。`:data&&!data.enabled?'统计尚未开启，投票暂不累计。':'');
  }
  async function vote(kind,symptom){
    const model=el('stVoteModel').value;
    try{
      const r=await fetch('/api/vote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,kind,...(symptom?{symptom}:{})})});
      const j=await r.json();if(!r.ok||!j.ok)throw Error();
      let all={};try{all=JSON.parse(localStorage.getItem(VKEY)||'{}');}catch{}
      all[model]={t:Date.now(),kind};try{localStorage.setItem(VKEY,JSON.stringify(all));}catch{}
      if(data?.votes?.[model]&&j.persisted){Object.assign(data.votes[model],j.counts);if(symptom&&j.accepted)data.votes[model].symptoms[symptom]++;}
      picked=null;renderVote(j.accepted===false?'这个网络 90 分钟内已经投过。':'');
    }catch{renderVote('提交失败，请稍后再试。');}
  }

  /* ---------- 固定题复测：有数据才显示 ---------- */
  function renderCanary(c){
    const rows=Object.keys(NAMES).map(k=>[k,c.state?.[k],(c.points||[]).filter(p=>p.family===k).slice(-28)]).filter(r=>r[2].length);
    el('stCanary').hidden=!rows.length;
    el('stCanaryRows').innerHTML=rows.map(([k,s,list])=>{const rate=x=>x?.total?pct(x.pass/x.total):'—';
      return `<li><div><strong>${NAMES[k]}</strong><small>${esc(s?.model||list.at(-1).model)} · ${list.at(-1).via==='gouzi'?'Gouzi API 中转':'官方接口'}</small></div><b class="${s?.state||'collecting'}">${word[s?.state||'collecting']}</b><span>近 24 小时 ${rate(s?.near)}<small>平时 ${s?.state==='collecting'?'积累中':rate(s?.base)}</small></span><i aria-hidden="true">${list.map(p=>`<u style="height:${Math.max(6,Math.round(p.pass/p.total*100))}%" title="${p.t.slice(5,16).replace('T',' ')} 通过 ${p.pass}/${p.total}"></u>`).join('')}</i></li>`;}).join('');
  }

  /* ---------- 外部每日固定题 ---------- */
  function renderNerf(d){
    const rank={Anthropic:0,OpenAI:1,Google:2},flag={ok:'正常',watch:'低于平时',noisy:'波动大',collecting:'积累中'},rows=[...d.models].sort((a,b)=>(a.state!=='watch')-(b.state!=='watch')||(rank[a.provider]??9)-(rank[b.provider]??9)||b.score-a.score);
    el('stNerf').hidden=!rows.length;
    el('stNerfRows').innerHTML=rows.map(m=>`<li><div><strong>${esc(m.name)}</strong><small>${esc(m.provider)} · ${esc(m.day.slice(5))}</small></div><b class="${m.state}">${flag[m.state]}</b><span>${m.score.toFixed(1)} 分<small>平时 ${m.usual===null?'积累中':m.usual.toFixed(1)}</small></span><i aria-hidden="true">${m.days.map(([t,v])=>`<u style="height:${Math.max(6,Math.round(v))}%" title="${esc(t)}：${v} 分"></u>`).join('')}</i></li>`).join('');
  }

  /* ---------- 加载 ---------- */
  function stamp(){const d=new Date();el('stUpdated').textContent=pad(d.getHours())+':'+pad(d.getMinutes())+' 更新';}
  const all=()=>{renderTrend();renderAlarms();renderSpeed();renderVote();};
  async function refresh(){
    el('stRefresh').classList.add('spin');el('stRefresh').disabled=true;
    await Promise.allSettled([json('/api/monitor').then(d=>{if(!d.ok)throw Error();data=d;},()=>{data=data||false;}).then(all),json('/api/live-status').then(d=>{live=d.statuses||[];},()=>{}).then(renderOfficial)]);
    stamp();el('stRefresh').classList.remove('spin');el('stRefresh').disabled=false;
  }
  function poster(){
    const p=data?.providers?.[who],rows=Object.keys(NAMES).map((k,i)=>{const q=data?.providers?.[k],s=live.find(x=>x.id===OFFICIAL[k]);return {rank:'0'+(i+1),label:NAMES[k],sub:`${(health[s?.indicator]||health.unknown)[0]} · ${word[q?.state||'collecting']}`,pct:Math.round((q?.current?.rate||0)*100),value:q?.current?pct(q.current.rate):'积累中'};});
    window.GouziPoster?.open({filename:'status',badge:'GouziKit 降智监测',title:`${NAMES[who]} ${word[p?.state||'collecting']}`,subtitle:'满血率来自本站匿名检测汇总，不代表厂商官方结论',
      kpis:[{label:'近 2 小时满血率',value:pct(p?.current?.rate),accent:true},{label:'平时水平',value:pct(p?.current?.base)},{label:'近 30 天报警',value:(p?.alarms.length??0)+' 次'}],rows,footerNote:'GouziKit · https://gouzikit.com/status/'});
  }
  const fromHash=()=>{const k=location.hash.slice(1);if(NAMES[k])who=k;};
  fromHash();addEventListener('hashchange',()=>{fromHash();allAlarms=false;renderTrend();renderAlarms();});
  el('stTabs').onclick=e=>{const b=e.target.closest('[data-who]');if(b){who=b.dataset.who;allAlarms=false;renderTrend();renderAlarms();el('stTabs').querySelector(`[data-who=${who}]`).focus();}};
  el('stTabs').onkeydown=e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;e.preventDefault();const k=Object.keys(NAMES);el('stTabs').querySelector(`[data-who=${k[(k.indexOf(who)+d+3)%3]}]`).click();};
  el('stRange').onclick=e=>{const b=e.target.closest('[data-range]');if(b){range=b.dataset.range;renderTrend();}};
  el('stSpeed').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.metric)metric=b.dataset.metric;if(b.dataset.span)span=b.dataset.span;if(b.dataset.ref)speedRef=b.dataset.ref;
    const key=Object.entries(b.dataset)[0];renderSpeed();[...el('stSpeed').querySelectorAll(`[data-${key[0]}]`)].find(x=>x.dataset[key[0]]===key[1])?.focus({preventScroll:true});};
  el('stVoteModel').onchange=()=>{picked=null;renderVote();};
  document.querySelector('.st-vote').onclick=e=>{const b=e.target.closest('[data-kind]');if(!b||b.disabled)return;if(b.dataset.kind==='ok')vote('ok');else{picked='degraded';renderVote();el('stSymptoms').querySelector('button').focus();}};
  el('stSymptoms').onclick=e=>{const b=e.target.closest('[data-symptom]');if(b)vote('degraded',b.dataset.symptom);};
  document.querySelectorAll('[data-copy-from]').forEach(b=>{b.onclick=async()=>{const t=el(b.dataset.copyFrom).textContent;try{await navigator.clipboard.writeText(t);b.textContent='已复制';}catch{getSelection().selectAllChildren(el(b.dataset.copyFrom));b.textContent='已选中';}setTimeout(()=>{b.textContent='复制';},1600);};});
  document.addEventListener('click',e=>{document.querySelectorAll('#stOfficial details[open]').forEach(d=>{if(!d.contains(e.target))d.open=false;});});
  el('stRefresh').onclick=refresh;el('stPoster').onclick=poster;
  renderOfficial();all();refresh();
  setInterval(()=>{if(!document.hidden)refresh();},300000);
  json('/data/canary.json').then(renderCanary,()=>{});
  json('/data/nerfwatch.json').then(renderNerf).catch(()=>{});
  json('/data/status-history.json').then(h=>{history=h.points||[];},()=>{}).then(renderHistory);
  S.loadData().then(d=>{cli=d.cliReleases||{};renderOfficial();}).catch(()=>{});
})();
