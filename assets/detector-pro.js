/**
 * 模型检测页控制器。
 * 流程：连接 → 协商接口格式与思考强度 → 逐次发探针 → 本地比对 → 三档结论 → 可选补测、分享、保存。
 * 比对全部在浏览器完成。密钥只在请求期间存在于内存，发送前即清空输入框。
 */
(() => {
  'use strict';
  const S=window.GouziShell;
  if(!S||document.body.dataset.page!=='detector')return;
  const {esc}=S,api=window.GouziModelApi,fp=window.GouziFingerprint,P=window.GouziProbes;
  const el=id=>document.getElementById(id);
  const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}}};
  const toast=(btn,text)=>{const s=btn.querySelector('span')||btn;btn.dataset.label??=s.textContent;s.textContent=text;clearTimeout(btn._t);btn._t=setTimeout(()=>{s.textContent=btn.dataset.label;},1600);};
  async function copy(btn,text){
    try{await navigator.clipboard.writeText(text);}
    catch{const t=document.createElement('textarea');t.value=text;t.style.cssText='position:fixed;opacity:0';document.body.append(t);t.select();document.execCommand('copy');t.remove();}
    toast(btn,'已复制');
  }

  const FAMILIES=[['claude','Claude'],['gpt','GPT'],['gemini','Gemini'],['deepseek','DeepSeek'],['grok','Grok'],['qwen','Qwen'],['glm','GLM'],['kimi','Kimi'],
    ['minimax','MiniMax'],['mimo','MiMo'],['seed','Seed'],['step','Step'],['hunyuan','Hunyuan'],['muse','Muse'],['mistral','Mistral'],['ergo','Amazon Ergo'],['swe','SWE']];
  const PROVIDERS=[['','自定义／中转站'],['https://api.openai.com/v1','OpenAI','openai-resp'],['https://api.anthropic.com/v1','Anthropic','anthropic'],['https://api.deepseek.com/v1','DeepSeek','openai-chat'],
    ['https://api.x.ai/v1','xAI（Grok）','openai-chat'],['https://openrouter.ai/api/v1','OpenRouter','openai-chat'],['https://api.moonshot.cn/v1','Kimi','openai-chat'],['https://gouziapi.com/v1','Gouzi API','openai-resp']];
  const SHELLS=[['clean','常规单批','按上方次数测一次，日常核对最快'],['double','连测两批','共 6 次，查是否时真时假、随机掺假'],['long','长输入测指纹','探针前加约 2,000 字背景，查输入变长后是否换模型'],['drift','短输入对比长输入','先短后长共 6 次，查聊长了才换模型']];
  const EFFORTS=[['auto','自动（推荐）'],['off','关闭思考'],['default','跟随默认'],['low','低'],['medium','中'],['high','高']];
  const FORMATS=[['auto','自动识别'],['openai-chat','OpenAI Chat'],['openai-resp','OpenAI Responses'],['anthropic','Claude Messages']];
  const ROUTES=[['auto','自动（推荐）'],['direct','只用浏览器直连'],['relay','GouziKit 转发']];
  const FORMAT_NAME=Object.fromEntries(FORMATS);
  const KIND={match:['指纹一致','match'],near:['指纹相近','near'],mismatch:['比对不一致','mismatch'],unset:['未指定对照','unset'],invalid:['无法分析','unset']};
  const QUICK=['claude-opus-5.6','claude-sonnet-5.6','gpt-6.3-astra','gpt-6.2-sol','gemini-4-neon','deepseek-v4.1-flash','grok-4.7'];

  const ui={mode:'api',provider:'',rounds:2,shell:'clean',effort:'auto',format:'auto',route:'auto',locale:'zh',refTouched:false};
  let lda=null,active=null,report=null,pending=null,order=[3,4,5],ability=[0,0],models=[];

  /* ---------- 通用控件 ---------- */
  // 单选组：方向键切换，只有选中项进入 Tab 序列
  function radios(host,current,onPick){
    const list=()=>[...host.querySelectorAll('[role=radio]')];
    const set=b=>{list().forEach(x=>{x.setAttribute('aria-checked',String(x===b));x.tabIndex=x===b?0:-1;});};
    host.addEventListener('click',e=>{const b=e.target.closest('[role=radio]');if(!b||b.disabled)return;set(b);onPick(b.dataset.value,b);});
    host.addEventListener('keydown',e=>{
      const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];if(!step)return;
      const all=list().filter(b=>!b.disabled),i=all.indexOf(document.activeElement);if(i<0)return;
      e.preventDefault();const b=all[(i+step+all.length)%all.length];b.focus();b.click();
    });
    set(list().find(b=>b.dataset.value===current)||list()[0]);
    return v=>set(list().find(b=>b.dataset.value===v)||list()[0]);
  }
  const fillRadios=(id,items,tpl=([v,t])=>`<button type="button" role="radio" data-value="${esc(v)}">${esc(t)}</button>`)=>{el(id).innerHTML=items.map(tpl).join('');};
  // 可搜索选择框，键盘：↑↓ 选择，Enter 确认，Esc 关闭
  function combo(input,source,onPick){
    const list=document.createElement('div');
    list.className='dx-pop';list.id=input.id+'List';list.setAttribute('role','listbox');list.hidden=true;
    input.after(list);
    input.setAttribute('role','combobox');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');input.setAttribute('aria-autocomplete','list');
    let at=-1,typed=false;
    const close=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');at=-1;};
    const open=()=>{
      const q=typed?input.value.trim().toLowerCase():'',items=source().filter(o=>o.always||!q||(o.value+' '+(o.group||'')).toLowerCase().includes(q)).slice(0,300);
      if(!items.length)return close();
      let group='';
      list.innerHTML=items.map((o,i)=>{const head=o.group&&o.group!==group?`<div class="dx-pop-group">${esc(group=o.group)}</div>`:'';
        return head+`<div role="option" id="${list.id}-${i}" data-value="${esc(o.value)}" aria-selected="${o.value===input.value}">${esc(o.label||o.value)}${o.note?`<small>${esc(o.note)}</small>`:''}</div>`;}).join('');
      list.hidden=false;input.setAttribute('aria-expanded','true');at=-1;
    };
    const mark=i=>{const all=[...list.querySelectorAll('[role=option]')];if(!all.length)return;at=(i+all.length)%all.length;
      all.forEach((o,j)=>o.classList.toggle('is-at',j===at));all[at].scrollIntoView({block:'nearest'});input.setAttribute('aria-activedescendant',all[at].id);};
    const pick=o=>{input.value=o.dataset.value;typed=false;close();onPick(input.value,true);};
    input.addEventListener('focus',()=>{typed=false;open();});
    input.addEventListener('click',()=>{if(list.hidden)open();});
    input.addEventListener('input',()=>{typed=true;open();onPick(input.value.trim(),false);});
    input.addEventListener('keydown',e=>{
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden)open();mark(at+(e.key==='ArrowDown'?1:at<0?0:-1));}
      else if(e.key==='Enter'&&!list.hidden&&at>=0){e.preventDefault();pick(list.querySelectorAll('[role=option]')[at]);}
      else if(e.key==='Escape'&&!list.hidden){e.preventDefault();close();}
    });
    input.addEventListener('blur',()=>setTimeout(close,120));
    list.addEventListener('mousedown',e=>{e.preventDefault();const o=e.target.closest('[role=option]');if(o)pick(o);});
  }

  /* ---------- 指纹库与统计 ---------- */
  const familyName=id=>(FAMILIES.find(([k])=>k===fp.family(id))||[0,fp.family(id)])[1];
  const sorted=()=>[...lda.ids].sort((a,b)=>FAMILIES.findIndex(([k])=>k===fp.family(a))-FAMILIES.findIndex(([k])=>k===fp.family(b))||b.localeCompare(a,'en',{numeric:true}));
  async function loadLibrary(){
    try{
      const r=await fetch('/data/fingerprint-lda-v1.json',{cache:'no-cache',credentials:'omit'});
      if(!r.ok)throw Error();
      lda=await fp.verifyDiscriminant(await r.arrayBuffer());
    }catch{
      el('dxStatText').textContent='指纹库载入失败，请刷新重试';
      el('dxCoverNote').textContent='载入失败';ready();return;
    }
    const groups=FAMILIES.map(([k,n])=>[k,n,lda.ids.filter(id=>fp.family(id)===k).length]).filter(g=>g[2]);
    el('dxCoverNote').textContent=`${groups.length} 个系列 · ${lda.ids.length} 个型号`;
    el('dxStatText').textContent=`${lda.ids.length} 个型号 · ${lda.trained.toLocaleString('zh-CN')} 份参照回答`;
    el('dxFamilies').innerHTML=groups.map(([k,n,c])=>`<button type="button" data-family="${k}" aria-label="${esc(n)}，查看 ${c} 个已收录型号">${S.vendorMiniSvg(n,16)}${esc(n)}</button>`).join('');
    const tab=groups.map(([k,n])=>`<button type="button" data-family="${k}">${esc(n)}</button>`).join('');
    el('dxCoverTabs').innerHTML='<button type="button" data-family="">全部系列</button>'+tab;
    const c=lda.calibration.rounds;
    el('dxCalib').innerHTML=`<strong>实测误差</strong><p>用 ${lda.calibration.samples} 份未参与训练的公开回答核对：</p><table><thead><tr><th>探针</th><th>真型号被误判</th><th>别家模型被识别</th><th>同系列被识别</th></tr></thead><tbody>${[1,2,3].map(k=>`<tr><td>${k} 次</td><td>${c[k].same.mismatch}%</td><td>${c[k].other.mismatch}%</td><td>${c[k].sibling.mismatch}%</td></tr>`).join('')}</tbody></table><p>判定阈值也参考了这批样本，实际误差可能更高。</p>`;
    suggest();renderManual();ready();loadStats();
  }
  async function loadStats(){
    const pop=el('dxStatPop');
    try{
      const d=await (await fetch('/api/detections',{cache:'no-store'})).json();
      const judged=d.enabled?d.verdicts.match+d.verdicts.near+d.verdicts.mismatch:0;
      if(!d.enabled||judged<50){
        pop.innerHTML=`<p>${d.enabled?`已收到 ${d.total} 次检测，满 50 次有效比对后公布一致率。`:'全站统计尚未开启，当前只显示指纹库规模。'}</p>`;return;
      }
      const rate=n=>(n/judged*100).toFixed(1)+'%';
      el('dxStatText').innerHTML=`<b>${d.total.toLocaleString('zh-CN')}</b> 次检测<u></u><b class="bad">${rate(d.verdicts.mismatch)}</b> 比对不一致`;
      let shown=10;
      const rows=d.models.filter(m=>m.match+m.near+m.mismatch>=10);
      const draw=()=>{pop.innerHTML=`<p>GouziKit 全站匿名汇总，覆盖不同服务。更新于 ${esc(S.fmtTime(d.asOf))}</p><table><thead><tr><th>对照型号</th><th>比对次数</th><th>不一致</th></tr></thead><tbody>${rows.slice(0,shown).map(m=>{const n=m.match+m.near+m.mismatch;
        return `<tr><td>${esc(m.ref)}<span class="dx-mix"><i style="flex:${m.match}"></i><i style="flex:${m.near}"></i><i style="flex:${m.mismatch}"></i></span></td><td>${n.toLocaleString('zh-CN')}</td><td>${Math.round(m.mismatch/n*100)}%</td></tr>`;}).join('')}</tbody></table>${shown<rows.length?'<button type="button" class="dx-link">加载更多</button>':''}<p class="dx-mixkey"><i></i>一致<i></i>相近<i></i>不一致</p>`;
        pop.querySelector('button')?.addEventListener('click',()=>{shown+=10;draw();});};
      draw();
    }catch{pop.innerHTML='<p>统计暂时无法读取。</p>';}
  }
  function openCoverage(family=''){
    const dialog=el('dxCoverDialog');
    dialog.dataset.family=family;el('dxCoverSearch').value='';drawCoverage();
    if(!dialog.open)dialog.showModal();
  }
  function drawCoverage(){
    if(!lda)return;
    const fam=el('dxCoverDialog').dataset.family,q=el('dxCoverSearch').value.trim().toLowerCase();
    el('dxCoverTabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.family===fam)));
    const list=sorted().filter(id=>(!fam||fp.family(id)===fam)&&(!q||(id+' '+familyName(id)).toLowerCase().includes(q)));
    el('dxCoverItems').innerHTML=list.map(id=>`<button type="button" data-ref="${esc(id)}">${S.vendorMiniSvg(familyName(id),16)}<span>${esc(id)}</span><small>设为对照</small></button>`).join('')||'<p>没有匹配的型号。</p>';
  }

  /* ---------- 表单状态 ---------- */
  const proto=()=>ui.format==='auto'?api.suggest(el('dxBase').value)||'openai-chat':ui.format;
  const relayable=()=>{try{return api.relayFor(el('dxBase').value,proto());}catch{return false;}};
  const useRelay=()=>ui.route==='relay'&&relayable();
  const reference=()=>lda?.ids.includes(el('dxRef').value.trim())?el('dxRef').value.trim():'';
  const plan=()=>{
    const n=ui.shell==='clean'||ui.shell==='long'?ui.rounds:3;
    return ui.shell==='double'?[{label:'第一批',n,long:false},{label:'第二批',n,long:false}]
      :ui.shell==='drift'?[{label:'短输入',n,long:false},{label:'长输入',n,long:true}]
      :[{label:ui.shell==='long'?'长输入':'',n,long:ui.shell==='long'}];
  };
  function suggest(){
    if(!lda)return;
    const hit=fp.suggestReference(lda.ids,el('dxModel').value);
    if(!ui.refTouched)el('dxRef').value=hit;
    el('dxRefReset').hidden=!(ui.refTouched&&hit&&hit!==el('dxRef').value);
    const now=reference(),typed=el('dxRef').value.trim();
    el('dxRefNote').textContent=now?(now===hit?'已按待测模型自动匹配。':'将以它为准判断是否一致。'):typed?'指纹库没有这个型号，请从列表选择。':el('dxModel').value.trim()&&ui.mode==='api'?'库内没有同名型号，可手动选择，或只看最接近的型号。':'不指定时，只列出最接近的型号。';
  }
  function ready(){
    const total=plan().reduce((n,b)=>n+b.n,0)+(el('dxAbility').checked?2:0);
    const name=ui.shell==='clean'?(ui.rounds===2?'标准检测':'精准核验'):SHELLS.find(s=>s[0]===ui.shell)[1];
    el('dxRun').textContent=active?'检测中…':'开始'+(ui.shell==='clean'?name:'「'+name+'」');
    el('dxCost').textContent=`将发送 ${total} 次请求 · 每次约 2,000 Token，由你的账户计费`;
    el('dxAdvNow').textContent=['连接：'+(ui.route==='auto'?'自动':useRelay()||(!el('dxBase').value&&ui.route==='relay')?'转发':'直连'),'格式：'+(ui.format==='auto'?'自动':FORMAT_NAME[ui.format]),'思考：'+EFFORTS.find(e=>e[0]===ui.effort)[1].replace('（推荐）','')].join(' · ');
    const base=el('dxBase').value.trim();
    el('dxRouteNote').textContent=ui.mode==='manual'?'粘贴的回答只在你的浏览器里分析，不会上传。':ui.route==='auto'&&(!base||relayable())
      ?'优先从浏览器直连，密钥不经过本站。接口不允许网页访问时，才由 GouziKit 临时转发，不写入数据库、缓存或日志。开始检测后立即清空输入框。'
      :ui.route==='relay'&&(!base||relayable())
      ?'密钥经 GouziKit 临时转发到你填写的接口，不写入数据库、缓存或日志。开始检测后立即清空输入框。'
      :ui.route==='relay'?'这个地址不支持转发，将从浏览器直连。密钥不经过本站。':'只从浏览器直接请求接口，密钥不经过本站。接口需允许跨域访问。';
    let miss=null;
    if(!lda)miss=['指纹库尚未就绪。',null,''];
    else if(!base)miss=['请先填写 API 地址。','dxBase','前往填写'];
    else{
      try{api.endpoint(base,proto());}catch(e){miss=[e.message,'dxBase','前往修改'];}
      if(!miss&&!el('dxModel').value.trim())miss=['请选择或输入待测模型。','dxModel','前往选择'];
      if(!miss&&!el('dxKey').value.trim())miss=['请填写临时 API Key。','dxKey','前往填写'];
    }
    el('dxRun').disabled=!!miss||!!active;
    const box=el('dxReady'),btn=box.querySelector('button');
    box.hidden=!!active;box.classList.toggle('ok',!miss);
    box.querySelector('span').textContent=miss?miss[0]:'已就绪，可以开始。';
    btn.hidden=!miss?.[1];btn.textContent=miss?.[2]||'';btn.dataset.to=miss?.[1]||'';
  }
  function lock(on){
    el('dxApi').querySelectorAll('input,button,select').forEach(x=>{x.disabled=on;});
    el('dxModeManual').disabled=el('dxModeApi').disabled=on;
    ready();
  }
  function setMode(mode,focus){
    ui.mode=mode;
    const isApi=mode==='api';
    el('dxApi').hidden=!isApi;el('dxManual').hidden=isApi;
    for(const [id,on] of [['dxModeApi',isApi],['dxModeManual',!isApi]]){el(id).setAttribute('aria-checked',String(on));el(id).tabIndex=on?0:-1;}
    if(!isApi)el('dxKey').value='';
    // 两种方式共用同一个对照选择器
    const field=el('dxRef').closest('.dx-field');
    el(isApi?'dxApiRefSlot':'dxManualRefSlot').append(field);
    suggest();ready();
    if(focus)el('dxStart').scrollIntoView({behavior:'smooth',block:'start'});
  }

  /* ---------- 手动模式 ---------- */
  const probe=i=>lda.probes[order[i%order.length]];
  function renderManual(){
    if(!lda)return;
    const old=[0,1,2].map(i=>el('dxReply'+i)?.value||'');
    el('dxProbes').innerHTML=[0,1,2].map(i=>{
      const p=probe(i),inner=`<div class="dx-probe-head"><strong>探针 ${i+1}</strong><small>${esc(p.lang)} · ${p.count} 个整数</small><button type="button" class="md-btn sm" data-copy-probe="${i}">复制探针 ${i+1}</button></div>
        <details class="dx-raw"><summary>查看原始提示词</summary><pre>${esc(p.prompt)}</pre></details>
        <textarea id="dxReply${i}" rows="3" aria-label="探针 ${i+1} 的回答" placeholder="在这里粘贴完整回答"></textarea><small class="dx-count" id="dxCount${i}"></small>`;
      return i<2?`<div class="dx-probe">${inner}</div>`:`<details class="dx-probe dx-third"><summary>补充探针 3（可选，结果更稳）</summary>${inner}</details>`;
    }).join('');
    old.forEach((v,i)=>{el('dxReply'+i).value=v;countReply(i);});
    renderAbility();renderCurl();
  }
  const tasks=()=>[P.schedule(ability[0],ui.locale),P.pelican(ability[1],ui.locale)];
  function renderAbility(){
    el('dxAbilityTasks').innerHTML=tasks().map((t,i)=>`<div class="dx-probe"><div class="dx-probe-head"><strong>${esc(t.title)}</strong><button type="button" class="md-btn sm" data-copy-task="${i}">复制题目</button></div><details class="dx-raw"><summary>查看原始提示词</summary><pre>${esc(t.prompt)}</pre></details><textarea id="dxTask${i}" rows="3" aria-label="${esc(t.title)}的回答" placeholder="粘贴完整的 JSON 回答（选填）"></textarea></div>`).join('');
  }
  function countReply(i){
    const raw=el('dxReply'+i).value,out=el('dxCount'+i);
    if(!raw.trim()){out.textContent='';return;}
    const x=fp.extract(api.parse(raw)),ok=x.valid&&fp.enough(x.nums.length,probe(i).count);
    out.textContent=x.valid?ok?`识别到 ${x.nums.length} 个整数`:`只有 ${x.nums.length} 个整数，至少需要 ${Math.max(80,Math.ceil(.55*probe(i).count))} 个`:x.reason;
    out.className='dx-count '+(ok?'ok':'bad');
  }
  function analyzeManual(){
    const texts=[0,1,2].map(i=>el('dxReply'+i).value),answers=[0,1].map(i=>el('dxTask'+i)?.value||'');
    const note=el('dxManualNote');note.textContent='';
    const used=texts.map((t,i)=>({t,i})).filter(x=>x.t.trim());
    const graded=tasks().map((t,i)=>answers[i].trim()?P.grade(t,api.parse(answers[i])):null).filter(Boolean);
    if(!used.length&&!graded.length){note.textContent='请先粘贴至少一份回答。';el('dxReply0').focus();return;}
    const items=used.map(({t,i})=>item(i,api.parse(t),null));
    const bad=items.find(x=>!x.ok);
    if(bad){note.textContent=`探针 ${bad.slot+1} 的回答无法分析：${bad.reason}。`;el('dxReply'+bad.slot).focus();return;}
    const claimed=el('dxClaimed').value.trim();
    finish({method:'manual',model:claimed||reference()||'手动检测',ref:reference(),shell:'clean',order:[...order],batches:items.length?[{label:'',long:false,items}]:[],ability:graded});
  }
  function item(slot,text,result,p=probe(slot)){
    const x=fp.extract(text),ok=x.valid&&fp.enough(x.nums.length,p.count);
    return {slot,probe:p.id,expected:p.count,ok,nums:x.nums,excluded:x.excluded||0,
      reason:ok?'':x.reason||`只识别到 ${x.nums.length} 个整数，至少需要 ${Math.max(80,Math.ceil(.55*p.count))} 个`,meta:result?slim(result):null};
  }
  const slim=r=>({returned:r.returnedModel||'',tokens:r.tokens,input:r.input,cached:r.cached,thought:r.thought,latency:r.latencyMs,first:r.firstMs,transport:r.transport});

  function renderCurl(){
    const code=el('dxCurlCode'),btn=el('dxCurlCopy'),base=el('dxCurlBase').value.trim(),model=el('dxCurlModel').value.trim(),kind=el('dxCurlProto').value,pwsh=el('dxCurlShell').value==='pwsh';
    btn.disabled=true;
    if(!lda||!base||!model){code.textContent='填写接口地址和模型 ID 后生成命令。';return;}
    let url;try{url=api.endpoint(base,kind);}catch(e){code.textContent=e.message;return;}
    const quote=t=>"'"+t.replaceAll("'",pwsh?"''":"'\"'\"'")+"'",body=quote(JSON.stringify({...api.payload(kind,model,probe(Number(el('dxCurlProbe').value)).prompt)}));
    const claude=kind==='anthropic',auth=claude?'x-api-key: ':'Authorization: Bearer ';
    const args=' -sS '+quote(url)+(claude?" -H 'anthropic-version: 2023-06-01'":'')+" -H 'Content-Type: application/json' --data-binary @-";
    code.textContent=pwsh?`& { $OutputEncoding = [Text.UTF8Encoding]::new($false); $k = Read-Host 'API Key' -AsSecureString | ConvertFrom-SecureString -AsPlainText; ${body} | curl.exe -q${args} -H "${auth}$k" }`
      :`( read -rsp 'API Key: ' k && echo && printf '%s' ${body} | curl -q${args} -H "${auth}$k" )`;
    btn.disabled=false;
  }

  /* ---------- 自动检测 ---------- */
  async function run(extra){
    const key=(extra?el('dxMoreKey'):el('dxKey')).value.trim();
    const conf=extra?extra.conf:{base:el('dxBase').value.trim(),model:el('dxModel').value.trim(),relay:useRelay(),autoRoute:ui.route==='auto'&&!!relayable(),proto:proto(),auto:ui.format==='auto',effort:ui.effort==='auto'?'off':ui.effort,autoEffort:ui.effort==='auto',settled:false};
    (extra?el('dxMoreKey'):el('dxKey')).value='';
    if(!key)return;
    if(!globalThis.GouziRelayPolicy.modelId(conf.model))return fail('模型 ID 含有无法识别的字符，请检查。');
    if(key.length>=8&&(conf.base.includes(key)||conf.model.includes(key)))return fail('请不要把密钥填进接口地址或模型名。');
    active=new AbortController();pending=null;lock(true);
    const signal=active.signal;
    const job=extra?extra.job:{method:'api',model:conf.model,ref:reference(),shell:ui.shell,order:[...order],conf,batches:plan().map(b=>({label:b.label,long:b.long,n:b.n,items:[]})),ability:[],wantAbility:el('dxAbility').checked};
    if(extra)job.batches.at(-1).n++;
    job.conf=conf;
    const total=job.batches.reduce((n,b)=>n+b.n,0);
    el('dxResult').scrollIntoView({behavior:'smooth',block:'start'});
    el('dxBody').innerHTML='';
    const done=()=>job.batches.reduce((n,b)=>n+b.items.length,0);
    const say=(title,text)=>{el('dxSay').innerHTML=`<h3>${esc(title)}</h3><p>${esc(text)}</p><button type="button" class="md-btn sm" id="dxCancel">取消检测</button>`;el('dxCancel').onclick=()=>active?.abort();};
    state('检测中','run');
    async function ask(prompt,title,quiet){
      const started=performance.now();
      let s={stage:'连接中'},held=false;
      const tick=()=>{if(!quiet&&!held)say(title,`${conf.relay?'GouziKit 转发':'浏览器直连'} · ${s.stage} · ${Math.floor((performance.now()-started)/1000)} 秒`);};
      tick();const timer=setInterval(tick,1000);
      try{return await api.ask(conf,{key,prompt,signal,onProgress:x=>{s=x;held=false;},onWait:()=>{held=true;if(!quiet)say(title,'接口限流，15 秒后重试一次');}});}
      finally{clearInterval(timer);}
    }
    try{
      for(const b of job.batches)while(b.items.length<b.n){
        const slot=b.items.length,i=done();
        dial({steps:total,done:i,busy:true});
        const title=`探针 ${i+1} / ${total}${b.label?' · '+b.label:''}`;
        const p=lda.probes[job.order[slot%job.order.length]];
        const r=await ask(P.withPrefix(p.prompt,b.long),title);
        const x=item(slot,r.text,r,p);
        if(!x.ok)throw Object.assign(new Error(`探针 ${i+1} 已收到回答，但无法分析：${x.reason}。`),{soft:true});
        b.items.push(x);
      }
      dial({steps:total,done:total,busy:true});
      if(job.wantAbility&&!job.ability.length){
        say('能力快检','两道题并行进行中');
        const two=[P.schedule(Math.floor(Math.random()*P.SCHEDULES),'zh'),P.pelican(Math.floor(Math.random()*P.PELICANS),'zh')];
        const got=await Promise.allSettled(two.map(t=>ask(t.prompt,'能力快检',true)));
        if(signal.aborted)throw new Error('检测已取消。');
        job.ability=got.map((g,i)=>g.status==='fulfilled'?P.grade(two[i],g.value.text):{title:two[i].title,failed:g.reason.message});
      }
      active=null;lock(false);finish(job,!!extra);
    }catch(e){
      const cancelled=signal.aborted;active=null;lock(false);
      pending=job;fail(e.message,cancelled,job,!conf.relay&&/跨域|连接中断/.test(e.message));
    }
  }
  function state(text,kind=''){const s=el('dxState');s.textContent=text;s.className='dx-tag '+kind;}
  function fail(message,cancelled,job,cors){
    state(cancelled?'已取消':'未完成','bad');
    const got=job?.batches.reduce((n,b)=>n+b.items.length,0)||0;
    dial({steps:Math.max(1,job?.batches.reduce((n,b)=>n+b.n,0)||1),done:got});
    el('dxSay').innerHTML=`<h3>${cancelled?'检测已取消':'检测没有完成'}</h3><p>${esc(message)}${cors&&relayable()?' 可在高级设置里改用 GouziKit 转发。':''}</p><div class="dx-acts">${got?`<button type="button" class="md-btn primary sm" id="dxPartial">分析已收到的 ${got} 份回答</button>`:''}<button type="button" class="md-btn sm" id="dxFallback">改用手动检测</button></div>`;
    el('dxPartial')?.addEventListener('click',()=>{pending.batches=pending.batches.filter(b=>b.items.length);finish(pending);});
    el('dxFallback').onclick=()=>{if(job?.ref){el('dxRef').value=job.ref;ui.refTouched=true;}setMode('manual',true);
      // 已收到的回答带到手动区，不必重新请求
      const kept=job?.batches[0]?.long?[]:job?.batches[0]?.items||[];
      if(kept.length){order=[...job.order];renderManual();kept.forEach(x=>{el('dxReply'+x.slot).value=x.nums.join(', ');countReply(x.slot);});}};
  }

  /* ---------- 分析与展示 ---------- */
  function analyze(job){
    // 判定阈值按 1 至 3 批核对，更多批次折算回 3 批的尺度
    const score=items=>fp.discriminate(lda,items.map(x=>({counts:fp.profile(x.nums),expected:x.expected,valid:true}))).map(r=>({...r,gap:r.gap*Math.min(1,3/items.length)}));
    const all=job.batches.flatMap(b=>b.items),rows=score(all);
    job.rows=rows.slice(0,12);job.count=all.length;job.verdict=fp.verdict(rows,job.ref);
    if(job.ref&&job.verdict.rank>12)job.rows.push(rows[job.verdict.rank-1]);
    job.parts=job.batches.length>1?job.batches.map(b=>{const r=score(b.items);return {label:b.label,top:r[0],verdict:fp.verdict(r,job.ref)};}):[];
    return job;
  }
  // 用探针长度估出输入 Token 上限。明显超出时，接口可能加了系统提示或虚报用量。
  function padding(job){
    const over=job.batches.flatMap(b=>b.items.filter(x=>x.meta?.input>0).map(x=>{
      const text=P.withPrefix(lda.probes[job.order[x.slot%job.order.length]].prompt,b.long),ascii=(text.match(/[\x00-\x7f]/g)||[]).length;
      return x.meta.input-Math.ceil(ascii/2.5+(text.length-ascii)*1.6+80);
    }));
    if(!over.length)return '未返回用量';
    const mid=over.sort((a,b)=>a-b)[over.length>>1];
    return mid>200?`多出至少 ${fmt(mid)}`:'未见异常';
  }
  function finish(job,extended){
    if(job.batches.flatMap(b=>b.items).length)analyze(job);else{job.rows=[];job.parts=[];job.count=0;job.verdict={kind:'invalid',rank:-1,gap:null};}
    job.at??=new Date().toISOString();
    report=job;show(job);
    el('dxResult').scrollIntoView({behavior:'smooth',block:'start'});
    if(!job.imported&&!extended&&job.count)share(job);
  }
  const closeness=gap=>Math.round(100*Math.exp(-gap/26));
  function words(job){
    const v=job.verdict,top=job.rows[0]?.id,ref=job.ref,split=job.parts.length&&(new Set(job.parts.map(p=>p.verdict.kind)).size>1||(!ref&&fp.family(job.parts[0].top.id)!==fp.family(job.parts[1].top.id)));
    if(!job.count)return ['能力快检已完成','没有粘贴探针回答，本次只有能力题得分，不能判断型号。'];
    if(split)return [`${job.parts[0].label}与${job.parts[1].label}表现不同`,`${job.parts.map(p=>`${p.label}最接近 ${p.top.id}（${KIND[p.verdict.kind][0]}）`).join('，')}。${job.shell==='drift'?'输入变长后可能换了模型':'可能存在随机混用'}，建议换个时间再测一次。`];
    if(v.kind==='match')return ['与对照型号一致',v.rank===1?`回答最接近 ${ref}，没有发现换模型的迹象。`:`回答与 ${ref} 的差距很小，和 ${top} 难以区分，按一致处理。`];
    if(v.kind==='near')return ['与对照型号相近，还不能确定',`最接近的是 ${top}，${ref} 排第 ${v.rank}。两者差距不大，建议补测一次。`];
    if(v.kind==='mismatch')return ['与对照型号不一致',`回答更像 ${top}，${ref} 排第 ${v.rank}，差距明显。${job.count<2?'只测了一次，请先补测再下结论。':'请先换一组探针复测，再找服务商核实。'}`];
    return [`最接近 ${top}`,'没有指定对照型号，无法判断是否一致。在上方选择对照后可重新分析。'];
  }
  const fmt=(v,d=0)=>v===null||v===undefined?'—':Number(v).toLocaleString('zh-CN',{maximumFractionDigits:d});
  const middle=list=>{const a=list.filter(v=>v!==null&&Number.isFinite(v)).sort((x,y)=>x-y);return a.length?a[a.length>>1]:null;};
  const speed=m=>m&&m.first!==null&&m.tokens>20&&m.latency-m.first>200?(m.tokens-(m.thought||0))*1000/(m.latency-m.first):null;
  function telemetry(job){
    const meta=job.batches.flatMap(b=>b.items).map(x=>x.meta).filter(Boolean);
    return {meta,tps:middle(meta.map(speed)),ttft:middle(meta.map(m=>m.first)),thought:middle(meta.map(m=>m.thought))};
  }
  function show(job){
    const v=job.verdict,[label,cls]=KIND[v.kind],[title,text]=words(job),t=telemetry(job);
    state(job.imported?'导入的记录':job.count?label:'能力快检',cls);
    el('dxResultSub').textContent=`${job.method==='api'?'API 自动检测':'手动检测'} · ${job.count} 份回答 · ${S.fmtTime(job.at)}`;
    dial({steps:Math.max(1,job.count),done:job.count,kind:cls,value:v.gap===null?null:closeness(v.gap)});
    const canMore=job.count&&job.count<3&&job.batches.length===1&&!job.imported;
    el('dxSay').innerHTML=`<span class="dx-kind v-${cls}">${esc(job.count?label:'能力快检')}</span><h3>${esc(title)}</h3><p>${esc(text)}</p>
      <dl class="dx-pair"><div><dt>待测型号</dt><dd>${esc(job.model)}</dd></div><div><dt>对照参考</dt><dd>${esc(job.ref||'未指定')}</dd></div>${t.meta[0]?.returned?`<div><dt>接口返回</dt><dd>${esc(t.meta[0].returned)}</dd></div>`:''}</dl>
      <div class="dx-acts">${canMore?`<button type="button" class="md-btn ${v.kind==='near'||v.kind==='mismatch'?'primary ':''}sm" id="dxMore">补充探针 ${job.count+1}</button>`:''}<button type="button" class="md-btn sm" id="dxAgain">换模型／再测一次</button></div>
      <form class="dx-more" id="dxMoreForm" hidden><label class="dx-field"><span>重新输入 API Key</span><input class="dx-input" id="dxMoreKey" type="password" autocomplete="off" placeholder="输入测试专用的临时 API Key"></label><button class="md-btn primary sm">继续检测</button><small>已完成的回答会保留，只多发 1 次请求。</small></form>`;
    const peak=job.rows.at(-1)?.gap||1;
    const bars=(list)=>list.map((r,i)=>`<li class="${r.id===job.ref?'is-ref':''}"><span>${esc(r.id)}${r.id===job.ref?'<em>对照</em>':''}</span><i><b style="width:${Math.max(3,closeness(r.gap))}%"></b></i><code>${i?'−'+r.gap.toFixed(1):'最接近'}</code></li>`).join('');
    const graded=job.ability.length?`<section class="dx-block"><h3>能力快检 <small>按规则判分，不影响指纹结论</small></h3><div class="dx-abil">${job.ability.map(a=>a.failed?`<div><strong>${esc(a.title)}</strong><p>未完成：${esc(a.failed)}</p></div>`:`<div><header><strong>${esc(a.title)}</strong><b class="${a.score>=80?'ok':'bad'}">${a.passed} / ${a.total}</b></header>${a.svg||''}<details class="dx-raw"><summary>查看逐条判定</summary><ul>${a.items.map(([n,ok,d])=>`<li class="${ok?'ok':'bad'}">${ok?'✓':'✗'} ${esc(n)}${d?` <small>${esc(d)}</small>`:''}</li>`).join('')}</ul></details></div>`).join('')}</div></section>`:'';
    const health=t.meta.length?`<section class="dx-block"><h3>接口体检 <small>受网络和网关影响，只作参考</small></h3><div class="dx-tiles"><div><small>吐字速度</small><strong>${fmt(t.tps,1)}</strong> tok/s</div><div><small>首字等待</small><strong>${t.ttft===null?'—':(t.ttft/1000).toFixed(2)}</strong> 秒</div><div><small>思考 Token</small><strong>${fmt(t.thought)}</strong></div><div><small>附加输入</small><strong class="sm">${esc(padding(job))}</strong></div><div><small>缓存命中</small><strong>${t.meta.some(m=>m.cached>0)?'有':t.meta.some(m=>m.cached===0)?'无':'—'}</strong></div></div>
      <details class="dx-raw"><summary>逐次请求明细</summary><div class="dx-scroll"><table><thead><tr><th>探针</th><th>有效整数</th><th>输入</th><th>输出</th><th>首字</th><th>总耗时</th><th>传输</th></tr></thead><tbody>${job.batches.flatMap(b=>b.items.map(x=>`<tr><td>${esc(b.label)} ${x.slot+1}</td><td>${x.nums.length}${x.excluded?`（剔除 ${x.excluded}）`:''}</td><td>${fmt(x.meta?.input)}</td><td>${fmt(x.meta?.tokens)}</td><td>${x.meta?.first==null?'—':fmt(x.meta.first)+' ms'}</td><td>${fmt(x.meta?.latency)} ms</td><td>${esc(x.meta?.transport||'—')}</td></tr>`)).join('')}</tbody></table></div>${job.conf?`<p>实际使用：${esc(FORMAT_NAME[job.conf.proto])} · ${job.conf.relay?'GouziKit 转发':'浏览器直连'} · 思考${esc({off:'已关闭',default:'跟随默认',low:'低',medium:'中',high:'高'}[job.conf.effort])}</p>`:''}</details></section>`:'';
    el('dxBody').innerHTML=(job.count?`<section class="dx-block"><h3>指纹匹配排序 <small>条越长越接近，是库内相对值，不是概率</small></h3><ol class="dx-rank" id="dxRank">${bars(job.rows.slice(0,5))}</ol>${job.rows.length>5?'<button type="button" class="dx-link" id="dxRankAll">展开更多候选</button>':''}</section>
      ${job.parts.length?`<section class="dx-block"><h3>分批对照</h3><div class="dx-tiles">${job.parts.map(p=>`<div><small>${esc(p.label)}</small><strong class="sm">${esc(p.top.id)}</strong><span class="dx-kind v-${KIND[p.verdict.kind][1]}">${esc(KIND[p.verdict.kind][0])}</span></div>`).join('')}</div>${job.batches.some(b=>b.long)?'<p class="dx-sub">长输入的误差没有单独校准，请以两批是否一致为主要参考。</p>':''}</section>`:''}`:'')
      +graded+health+`<div class="dx-tools"><button type="button" class="md-btn primary sm" id="dxShare">分享结果</button><button type="button" class="md-btn sm" id="dxSave"><span>保存检测记录</span></button><button type="button" class="md-btn sm" id="dxExport">导出 JSON</button><a class="dx-link" href="/status/">查看降智监测 →</a><a class="dx-link" href="/leaderboard/">查看模型榜单 →</a></div>`;
    el('dxRankAll')?.addEventListener('click',e=>{el('dxRank').innerHTML=bars(job.rows);e.target.remove();});
    el('dxAgain').onclick=()=>{setMode(job.method,true);(job.method==='api'?el('dxModel'):el('dxReply0')).focus({preventScroll:true});};
    el('dxMore')?.addEventListener('click',()=>{
      if(job.method==='manual'){setMode('manual',true);const d=document.querySelector('.dx-third');if(job.count>=2)d.open=true;el('dxReply'+Math.min(2,job.count)).focus({preventScroll:true});return;}
      el('dxMoreForm').hidden=false;el('dxMoreKey').focus();
    });
    el('dxMoreForm').onsubmit=e=>{e.preventDefault();if(!active)run({job,conf:job.conf});};
    el('dxShare').onclick=()=>poster(job);
    el('dxSave').onclick=e=>{const list=store.get(HIST,[]).filter(h=>h.at!==job.at);list.unshift(portable(job));toast(e.currentTarget,store.set(HIST,list.slice(0,20))?'已保存':'浏览器禁止保存');history();};
    el('dxExport').onclick=()=>download(portable(job));
  }
  // 表盘：检测中按次数分段点亮，完成后指针指向接近度
  function dial({steps=2,done=0,busy=false,kind='',value=null}){
    const R=84,A=-220,B=40,pt=(deg,r)=>[110+r*Math.cos(deg*Math.PI/180),108+r*Math.sin(deg*Math.PI/180)].map(v=>v.toFixed(2)).join(' ');
    const arc=(a,b)=>`M ${pt(a,R)} A ${R} ${R} 0 ${b-a>180?1:0} 1 ${pt(b,R)}`,gap=steps>1?5:0,w=(B-A-gap*(steps-1))/steps;
    const segs=Array.from({length:steps},(_,i)=>{const a=A+i*(w+gap);return `<path d="${arc(a,a+w)}" class="seg ${i<done?'on '+kind:i===done&&busy?'busy':''}"/>`;}).join('');
    const ticks=Array.from({length:27},(_,i)=>{const d=A+i*10;return `<path d="M ${pt(d,70)} L ${pt(d,i%5?66:62)}" class="tick"/>`;}).join('');
    const turn=A+(B-A)*(value??0)/100;
    el('dxDial').innerHTML=`<svg viewBox="0 0 220 180" role="img" aria-label="${value===null?`已完成 ${done} / ${steps} 次`:`与对照的接近度 ${value}，库内相对值`}">${segs}${ticks}${value===null?'':`<path d="M ${pt(turn,48)} L ${pt(turn,76)}" class="hand"/>`}
      <text x="110" y="${value===null?112:110}" class="num">${value===null?`${done}<tspan class="of"> / ${steps}</tspan>`:value}</text><text x="110" y="132" class="cap">${value===null?'探针进度':'与对照的接近度'}</text></svg>`;
  }

  /* ---------- 统计、分享、记录 ---------- */
  function share(job){
    if(!el('dxOptIn').checked||!['match','near','mismatch','unset'].includes(job.verdict.kind))return;
    const t=telemetry(job),scores=job.ability.filter(a=>!a.failed).map(a=>a.score);
    fetch('/api/detections',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,credentials:'omit',body:JSON.stringify({method:job.method,ref:job.ref,verdict:job.verdict.kind,top:job.rows[0].id,
      ability:scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):null,tps:t.tps===null?null:Number(t.tps.toFixed(1)),ttft:t.ttft||null,thought:t.thought})}).catch(()=>{});
  }
  function poster(job){
    if(!window.GouziPoster)return;
    const t=telemetry(job),[title]=words(job);
    window.GouziPoster.open({filename:'detector',badge:'GouziKit 模型检测',title:`${job.ref||job.model} · ${title}`,
      subtitle:`${job.count} 份回答与 ${lda.ids.length} 个型号比对，结果仅供参考`,
      kpis:[{label:'判定',value:KIND[job.verdict.kind][0],accent:true},{label:'最接近',value:(job.rows[0]?.id||'—').slice(0,18)},{label:t.tps?'吐字速度':'有效回答',value:t.tps?t.tps.toFixed(0)+' tok/s':String(job.count)}],
      rows:job.rows.slice(0,5).map((r,i)=>({rank:'0'+(i+1),label:r.id,sub:r.id===job.ref?'对照型号':'候选型号',pct:Math.max(3,closeness(r.gap)),value:i?'−'+r.gap.toFixed(1):'最接近'})),
      footerNote:'GouziKit · https://gouzikit.com/detector/'});
  }
  const HIST='gouzikit-detector-records-v3';
  const portable=job=>({schema:'gouzikit-detection/1',at:job.at,method:job.method,model:job.model,ref:job.ref,shell:job.shell,order:job.order,
    batches:job.batches.map(b=>({label:b.label,long:b.long,items:b.items.map(x=>({slot:x.slot,probe:x.probe,expected:x.expected,nums:x.nums,excluded:x.excluded,meta:x.meta}))})),
    ability:job.ability.map(({svg,...a})=>a),conf:job.conf?{proto:job.conf.proto,relay:job.conf.relay,effort:job.conf.effort}:null,verdict:job.verdict?.kind,top:job.rows[0]?.id||''});
  function download(data){
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    a.download=`gouzikit-detection-${data.at.slice(0,16).replace(/[:T]/g,'-')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  // 导入内容逐项校验后重新计算，不采信文件里的结论
  function restore(d){
    const str=(v,n)=>typeof v==='string'?v.slice(0,n):'',num=v=>Number.isFinite(v)&&v>=0?v:null;
    if(d?.schema!=='gouzikit-detection/1'||!Array.isArray(d.batches)||d.batches.length>2)throw Error();
    const batches=d.batches.map(b=>({label:str(b.label,12),long:b.long===true,items:b.items.slice(0,6).map(x=>{
      if(!Number.isInteger(x.slot)||x.slot<0||x.slot>5||!Number.isInteger(x.expected)||x.expected<100||x.expected>400||!Array.isArray(x.nums)||x.nums.length>2048||!x.nums.every(n=>Number.isInteger(n)&&n>0&&n<=355)||!fp.enough(x.nums.length,x.expected))throw Error();
      const m=x.meta;return {slot:x.slot,probe:str(x.probe,20),expected:x.expected,nums:x.nums,excluded:num(x.excluded)||0,ok:true,meta:m?{returned:str(m.returned,180),tokens:num(m.tokens),input:num(m.input),cached:num(m.cached),thought:num(m.thought),latency:num(m.latency),first:num(m.first),transport:str(m.transport,8)}:null};})}));
    const proto=Object.hasOwn(FORMAT_NAME,d.conf?.proto)?d.conf.proto:null;
    return {method:d.method==='api'?'api':'manual',model:str(d.model,180)||'未命名',ref:lda.ids.includes(d.ref)?d.ref:'',shell:str(d.shell,8),order:[3,4,5],at:Number.isNaN(Date.parse(d.at))?new Date().toISOString():d.at,batches,imported:true,
      ability:(Array.isArray(d.ability)?d.ability:[]).slice(0,2).filter(a=>!a.failed&&Array.isArray(a.items)).map(a=>({title:str(a.title,20),passed:num(a.passed)||0,total:num(a.total)||0,score:num(a.score)||0,items:a.items.slice(0,20).map(i=>[str(i[0],80),i[1]===true,str(i[2],80)])})),
      conf:proto?{proto,relay:d.conf.relay===true,effort:['off','default','low','medium','high'].includes(d.conf.effort)?d.conf.effort:'default'}:null};
  }
  function history(){
    const list=store.get(HIST,[]),group=new Map();
    if(Array.isArray(list))for(const h of list)group.set(h.model,[h,...(group.get(h.model)||[])]);
    // 同一型号保存过多次时，按时间从左到右显示结论变化
    const trend=[...group].filter(([,l])=>l.length>1).map(([m,l])=>`<span>${esc(m)} ${l.map(h=>`<i class="${{match:'good',near:'warn',mismatch:'bad'}[h.verdict]||''}" title="${esc(S.fmtTime(h.at))} ${esc((KIND[h.verdict]||KIND.unset)[0])}"></i>`).join('')}</span>`).join('');
    el('dxHistory').innerHTML=(trend?`<div class="ex-trend" aria-label="同型号多次检测的结论变化">${trend}</div>`:'')+(Array.isArray(list)&&list.length?list.map((h,i)=>`<div class="dx-rec"><button type="button" data-open="${i}"><strong>${esc(h.model)}</strong><small>${esc(S.fmtTime(h.at))} · ${h.method==='api'?'API':'手动'} · 最接近 ${esc(h.top||'—')}</small></button><span class="dx-kind v-${(KIND[h.verdict]||KIND.unset)[1]}">${esc((KIND[h.verdict]||KIND.unset)[0])}</span><button type="button" class="dx-link" data-drop="${i}" aria-label="删除 ${esc(h.model)} 的记录">删除</button></div>`).join(''):'<p class="dx-empty">还没有保存的检测。结果不会自动保存。</p>');
  }

  // 示例：按指纹库里的数字分布随机抽样，走和真实检测相同的分析流程，不上报统计
  async function demo(kind){
    if(!lda||active)return;
    const all=(await fetch('/data/fingerprints-v1.json').then(r=>r.json())).models,pick=re=>all.find(m=>re.test(m.id)&&m.total>4000)||all[0];
    const claim=pick(/^gpt-6/),real=kind==='match'?claim:pick(/^deepseek/);
    const draw=n=>Array.from({length:n},()=>{let k=Math.random()*real.total,i=0;while(i<354&&(k-=real.counts[i])>=0)i++;return i+1;});
    finish(restore({schema:'gouzikit-detection/1',method:'manual',model:'示例（模拟数据）',ref:claim.id,at:new Date().toISOString(),batches:[{label:'示例',long:false,items:[0,1,2].map(slot=>({slot,probe:'示例',expected:280,nums:draw(280),excluded:0}))}]}));
    state('示例','');el('dxResult').scrollIntoView({behavior:'smooth'});
  }

  /* ---------- 事件绑定 ---------- */
  function init(){
    fillRadios('dxProviders',PROVIDERS);
    fillRadios('dxShell',SHELLS,([v,t,d])=>`<button type="button" role="radio" data-value="${v}"><strong>${esc(t)}</strong><small>${esc(d)}</small></button>`);
    fillRadios('dxEffort',EFFORTS);fillRadios('dxFormat',FORMATS);fillRadios('dxRoute',ROUTES);fillRadios('dxLocale',[['zh','中文'],['en','English']]);
    el('dxRounds').querySelectorAll('button').forEach(b=>{b.dataset.value=b.dataset.rounds;});
    const setProvider=radios(el('dxProviders'),'',v=>{el('dxBase').value=v;el('dxKey').value='';models=[];if(!v)el('dxBase').focus();ready();});
    radios(el('dxRounds'),'2',v=>{ui.rounds=Number(v);ready();});
    radios(el('dxShell'),ui.shell,v=>{ui.shell=v;ready();});radios(el('dxEffort'),ui.effort,v=>{ui.effort=v;ready();});
    radios(el('dxFormat'),ui.format,v=>{ui.format=v;ready();});radios(el('dxRoute'),ui.route,v=>{ui.route=v;ready();});
    radios(el('dxLocale'),ui.locale,v=>{ui.locale=v;renderAbility();});
    radios(document.querySelector('.dx-modes'),'',(_,b)=>setMode(b.id==='dxModeApi'?'api':'manual'));
    el('dxModeApi').setAttribute('aria-checked','true');
    combo(el('dxModel'),()=>models.length?models.map(id=>({value:id})):QUICK.map(id=>({value:id,note:'常测型号，请核对服务商写法'})),()=>{suggest();ready();});
    combo(el('dxRef'),()=>lda?[{value:'',label:'暂不指定',note:'只看最接近的型号',always:true},...sorted().map(id=>({value:id,group:familyName(id)}))]:[],()=>{ui.refTouched=true;suggest();ready();});
    el('dxRefReset').onclick=()=>{ui.refTouched=false;suggest();};
    el('dxBase').addEventListener('input',()=>{const v=el('dxBase').value.trim();el('dxKey').value='';models=[];setProvider(PROVIDERS.some(p=>p[0]===v)?v:'');ready();});
    el('dxKey').addEventListener('input',ready);el('dxAbility').addEventListener('change',ready);
    el('dxReady').querySelector('button').onclick=e=>{const t=el(e.target.dataset.to);t.focus();t.scrollIntoView({behavior:'smooth',block:'center'});};
    el('dxApi').addEventListener('submit',e=>{e.preventDefault();if(!active&&!el('dxRun').disabled)run();});
    el('dxList').onclick=async()=>{
      const key=el('dxKey').value.trim(),base=el('dxBase').value.trim(),note=el('dxListNote');
      if(!base||!key){note.textContent='请先填写接口地址和临时 Key。';el(base?'dxKey':'dxBase').focus();return;}
      if(active)return;
      active=new AbortController();lock(true);note.textContent='正在查询模型目录…';
      const list=relay=>api.models({base,key,proto:proto(),relay,signal:active.signal});
      try{models=await list(useRelay()).catch(e=>{if(e.blocked&&ui.route==='auto'&&relayable()&&!active.signal.aborted)return list(true);throw e;});note.textContent=`已获取 ${models.length} 个模型，点击输入框选择。`;}
      catch(e){note.textContent=e.message+' 也可以直接输入模型 ID。';}
      active=null;lock(false);if(models.length)el('dxModel').focus();
    };
    el('dxSay').addEventListener('click',e=>{const b=e.target.closest('[data-demo]');if(b){b.disabled=true;demo(b.dataset.demo).catch(()=>{b.disabled=false;toast(b,'示例读取失败');});}});
    window.GouziPresets?.mount(el('dxPresets'),{esc,get:()=>({base:el('dxBase').value.trim(),model:el('dxModel').value.trim(),key:el('dxKey').value.trim()}),set:x=>{if(active)return;for(const [id,v] of [['dxBase',x.base],['dxModel',x.model]]){el(id).value=v;el(id).dispatchEvent(new Event('input',{bubbles:true}));}suggest();ready();el('dxKey').focus();}});
    el('dxToManual').onclick=()=>setMode('manual',true);
    el('dxManualQuick').innerHTML=QUICK.map(id=>`<button type="button" data-quick="${id}">${S.vendorMiniSvg(familyName(id),15)}${id}</button>`).join('');
    el('dxManualQuick').onclick=e=>{const b=e.target.closest('[data-quick]');if(!b)return;el('dxRef').value=b.dataset.quick;ui.refTouched=true;suggest();};
    el('dxNewProbes').onclick=()=>{
      if(!lda||([0,1,2].some(i=>el('dxReply'+i).value.trim())&&!confirm('更换探针会清空已粘贴的回答，继续吗？')))return;
      const rest=lda.probes.map((_,i)=>i).filter(i=>!order.includes(i));order=[0,1,2].map(()=>rest.splice(Math.floor(Math.random()*rest.length),1)[0]);
      [0,1,2].forEach(i=>{el('dxReply'+i).value='';});renderManual();
    };
    el('dxNewAbility').onclick=()=>{ability=[ability[0]+1,ability[1]+1];renderAbility();};
    el('dxManual').addEventListener('click',e=>{
      const b=e.target.closest('[data-copy-probe],[data-copy-task]');if(!b)return;
      copy(b,b.dataset.copyProbe!==undefined?probe(Number(b.dataset.copyProbe)).prompt:tasks()[Number(b.dataset.copyTask)].prompt);
    });
    el('dxProbes').addEventListener('input',e=>{const m=e.target.id.match(/^dxReply(\d)$/);if(m)countReply(Number(m[1]));});
    el('dxAnalyze').onclick=()=>{if(lda)analyzeManual();};
    for(const id of ['dxCurlShell','dxCurlProto','dxCurlProbe','dxCurlBase','dxCurlModel'])el(id).addEventListener('input',renderCurl);
    el('dxCurlCopy').onclick=e=>copy(e.currentTarget,el('dxCurlCode').textContent);
    el('dxSharePage').onclick=async e=>{const b=e.currentTarget,url='https://gouzikit.com/detector/';if(navigator.share&&matchMedia('(pointer:coarse)').matches)try{await navigator.share({title:'GouziKit 模型检测',url});return;}catch{return;}copy(b,url);};
    el('dxFamilies').onclick=e=>{const b=e.target.closest('[data-family]');if(b)openCoverage(b.dataset.family);};
    el('dxCoverAll').onclick=()=>{if(lda)openCoverage();};
    el('dxCoverClose').onclick=()=>el('dxCoverDialog').close();
    el('dxCoverDialog').addEventListener('click',e=>{if(e.target===el('dxCoverDialog'))el('dxCoverDialog').close();});
    el('dxCoverTabs').onclick=e=>{const b=e.target.closest('[data-family]');if(b){el('dxCoverDialog').dataset.family=b.dataset.family;drawCoverage();}};
    el('dxCoverSearch').addEventListener('input',drawCoverage);
    el('dxCoverItems').onclick=e=>{const b=e.target.closest('[data-ref]');if(!b||active)return;el('dxRef').value=b.dataset.ref;ui.refTouched=true;suggest();el('dxCoverDialog').close();el('dxRef').closest('.dx-field').scrollIntoView({behavior:'smooth',block:'center'});};
    document.addEventListener('click',e=>{const d=el('dxStat');if(d.open&&!d.contains(e.target))d.open=false;});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')el('dxStat').open=false;});
    el('dxOptIn').checked=store.get('gouzikit-detector-stats',true)!==false;
    el('dxOptIn').addEventListener('change',e=>store.set('gouzikit-detector-stats',e.target.checked));
    el('dxHistory').onclick=e=>{
      const open=e.target.closest('[data-open]'),drop=e.target.closest('[data-drop]'),list=store.get(HIST,[]);
      if(drop){list.splice(Number(drop.dataset.drop),1);store.set(HIST,list);history();}
      else if(open&&lda&&!active)try{finish(restore(list[Number(open.dataset.open)]));}catch{el('dxResultSub').textContent='这条记录已损坏，无法打开。';}
    };
    el('dxImport').addEventListener('change',async e=>{
      const f=e.target.files[0];e.target.value='';if(!f||!lda||active)return;
      try{if(f.size>1e6)throw Error();finish(restore(JSON.parse(await f.text())));}
      catch{state('导入失败','bad');el('dxSay').innerHTML='<h3>无法导入这个文件</h3><p>请选择由本页导出的检测 JSON。</p>';el('dxResult').scrollIntoView({behavior:'smooth'});}
    });
    // 支持从降智监测页带着型号跳转
    const want=new URLSearchParams(location.search).get('ref');
    if(want&&/^[\w.-]{2,60}$/.test(want)){el('dxModel').value=want;}
    if(location.hash==='#manual')setMode('manual');
    dial({steps:2,done:0});history();ready();loadLibrary();
  }
  init();
})();
