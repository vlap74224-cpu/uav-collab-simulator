(function(root,factory){
 'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else{root.HighfiLive=api;if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>api.mount(root));else api.mount(root);}
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const finite=Number.isFinite,fmt=(n,d=1)=>finite(n)?n.toFixed(d):null;
 const time=n=>finite(n)?Math.ceil(Math.max(0,n))+'秒':null;
 const terminal=s=>['complete','collision'].includes(s.status)||!!s.landed;
 const text=v=>v==null?'':typeof v==='string'||typeof v==='number'?String(v):Array.isArray(v)?v.map(text).filter(Boolean).join('；'):v.kind==='sat-field-values'?text(v.items):v.kind==='conclusion'?v.text:v.kind==='photo-flow'?v.steps.map(x=>x.name).join(' → '):v.kind==='route-flow'?v.steps.map(x=>x.name).join(' → '):v.kind==='free-route-flow'?v.items.map(x=>x.label).join(' → '):v.text||'';
 const rows=(ctx,key)=>(ctx.sat||[]).find(x=>x[0]===key)?.[2]||[];
 const brief=(ctx,key,max=150)=>rows(ctx,key).map(x=>text(x[1])).filter(Boolean).join('；').slice(0,max);
 function clock(ctx={}){
  const s=ctx.state||{},m=ctx.mission||{};if(terminal(s))return{active:false,seconds:null,text:''};
  const d=m.id==='N4'?s.n4Decision:m.id==='N2'?s.noFlyDecision:s.resourceDecision;
  if(d?.status!=='active')return{active:false,seconds:null,text:''};let left=null;
  if(m.id==='N4'&&finite(d.deadlineSimTime)&&finite(s.simTime))left=d.deadlineSimTime-s.simTime;
  else if(m.id!=='N4'&&finite(d.deadline))left=(d.deadline-(finite(ctx.nowMs)?ctx.nowMs:Date.now()))/1000;
  else if(finite(d.seconds))left=d.seconds;
  if(!finite(left))return{active:false,seconds:null,text:''};const seconds=Math.ceil(Math.max(0,left));return{active:true,seconds,text:'剩余'+seconds+'秒'};
 }
 function describe(ctx={}){
  const s=ctx.state||{},m=ctx.mission||{},l=ctx.live||{},mode=ctx.mode||'l123',reason=mode!=='l1',future=mode==='l123';
  const out={node:m.id||null,phase:'normal',title:'待命',action:'加载航线或进入自由驾驶',basis:'',projection:'',clock:clock(ctx),showCandidate:false,warning:false};
  if(!m.id){if(s.freeFlight){out.title='手动自由驾驶';out.action='松开操控后悬停';}return out;}
  if(m.id==='N4'){
   const ended=terminal(s),decision=s.n4Decision,detected=!!(s.conflictAlert||s.n4Detected),pending=detected&&!ended&&!s.n4Action&&!['resolved','ended','manual'].includes(decision?.status),ready=!!(m.n4Plan&&!s.n4Planning&&l.check?.valid&&!l.check.pending&&l.selected&&!l.selected.conflict);
   out.warning=detected&&!ended;out.phase=ended?'ended':pending?(s.n4Planning||!ready?'planning':s.status==='editing'?'editing':'choice'):'normal';
   if(ended){out.title=s.status==='collision'?'发生碰撞，飞行已停止':s.landed?'已着陆':'本段飞行完成';out.action='记录已保存';}
   else if(s.status==='manual'){out.title='手动接手';out.action='自动航线已暂停';out.phase='manual';}
   else if(s.landing||s.n4Action==='emergency'){out.title='正在紧急降落';out.action=s.landing?'下降中，尚未接地':'正在前往可用降落点';out.phase='landing';}
   else if(s.status==='paused'){out.title='飞行已暂停';out.action='继续飞行后恢复已确认航线';}
   else if(decision?.status==='blocked'){out.title='避让方案未通过复核';out.action='请选择有效航线或紧急降落';out.phase='blocked';}
   else if(s.n4AvoidanceComplete){out.title='避让完成';out.action=l.rejoined?'已接回原航线':'继续执行后续航段';out.phase='complete';}
   else if(s.n4Action||s.n4Execution){out.title=decision?.source==='timeout'||s.n4Execution?.source==='timeout'?'决策超时，AI已开始避让':'正在执行避让';out.action=s.n4Action==='user'?'执行你提交的航线':'执行已确认航线';out.phase='executing';}
   else if(detected){out.title='前方出现移动飞行物';out.action=s.status==='editing'?'正在自行规划，尚未提交':s.n4Planning||!ready?'正在核验避让方案':'请选择避让方式';}
   else{out.title=s.status==='review'?'航线待确认':'自动飞行';out.action=s.status==='review'?'确认后开始飞行':'沿已确认航线执行';}
   out.showCandidate=reason&&pending&&ready&&s.status!=='editing';
   if(reason){
    if(pending){const threshold=m.n4Options?.threshold??40,check=l.check;out.basis=s.n4Planning?'正在核验动态冲突与建筑间隔':ready?('原航线存在接近冲突；'+(m.n4Plan.choice||'绕行并接回原航线')+(finite(check?.min)?'；建筑间隔'+fmt(check.min)+'m':'')):(check?.errors?.[0]||m.n4PlanError||'避让路线检查中')+'；间隔要求'+threshold+'m';}
    else if(!detected){const g=ctx.evidence?.A?.geometry;out.basis=g?.status==='done'?(g.collision?'当前航段检查未通过':finite(g.min)?'当前航段建筑间隔'+fmt(g.min)+'m':'当前航段已完成通行检查'):'正在核验当前航段';}
    else out.basis=brief(ctx,'reason',130);
   }
   if(future){
    if(ended)out.projection=s.status==='collision'?'本次碰撞结果核对':finite(s.battery)?'结束余电'+fmt(s.battery)+'%':'';
    else if(s.status==='manual'||s.status==='paused')out.projection=s.status==='manual'?'手动操控中，暂不提供抵达预测':'继续飞行后更新预测';
    else{
     const p=l.selected,f=l.forecast,parts=[];
     if(detected&&p&&finite(p.seconds)&&finite(p.distance))parts.push(time(p.seconds)+'后最近接近，预计间隔'+fmt(p.distance)+'m');
     if(f&&finite(f.seconds)&&finite(f.endBattery))parts.push('抵达约'+time(f.seconds)+'，余电'+fmt(f.endBattery)+'%');
     if(!parts.length)parts.push('预测正在更新');
     out.projection=parts.join('；')+'。'+(detected?(l.condition||'按目标当前运动估计，变速或转向后需更新'):'按当前已知环境估计，未计风况变化');
    }
   }
   return out;
  }
  if(m.id==='N2'){
   const changed=!!(s.noFlyVisible||s.noFlyDetected),pending=changed&&['detected','proposal','rejected'].includes(s.flightEvent?.phase)&&!terminal(s),ready=!!(m.n2Plan&&!s.noFlyPlanning&&!s.noFlyPlanError&&m.n2Plan.check?.valid!==false);
   out.warning=pending;out.phase=pending?(s.noFlyPlanning?'planning':s.status==='editing'?'editing':'choice'):s.flightEvent?.phase==='executing'?'executing':'normal';
   out.title=terminal(s)?'本段飞行完成':pending?'前方新增临时禁飞区':s.noFlyBypassComplete?'已绕过禁飞区':s.flightEvent?.phase==='executing'?(s.noFlyDecision?.resolvedBy==='timeout'?'决策超时，AI已改道':'正在执行绕行'):'自动飞行';
   out.action=pending?s.status==='editing'?'正在修改航线，尚未提交':s.noFlyPlanning?'正在计算绕行方案':s.noFlyDecision?.status==='rejected'?'默认改道已取消，保护处置中':'是否允许更改航线？':s.status==='review'?'确认后开始飞行':'沿已确认航线执行';
   out.showCandidate=reason&&pending&&ready&&s.status!=='editing';
   if(reason)out.basis=pending?(ready?'原航线受禁飞区影响；'+(m.n2Plan.choice||'候选路线从边界外绕行')+(finite(m.n2Plan.check?.min)?'；建筑间隔'+fmt(m.n2Plan.check.min)+'m':''):'绕行通行检查中'):brief(ctx,'reason',130);
   if(future){const f=l.suggested;if(!terminal(s)&&f&&finite(f.seconds)&&finite(f.endBattery))out.projection='抵达约'+time(f.seconds)+'，余电'+fmt(f.endBattery)+'%；按当前速度估计，未计风况变化';else out.projection=brief(ctx,'projection',155);}
   return out;
  }
  const actionRows=rows(ctx,'action').map(x=>text(x[1])).filter(Boolean);
  if(m.id==='N1'){
   const photo=ctx.photo,current=photo?.targetName||photo?.name,done=(s.photoCheckpointIds||[]).length,total=(m.photoCheckpoints||[]).length;
   out.title=terminal(s)?'巡检完成':s.status==='photo'?'已到达，请拍照打卡':s.status==='review'?'巡检计划待确认':'自动巡检';
   out.action=current?(s.status==='photo'?'完成拍照后继续':(s.status==='review'?'下一打卡点：':'正在前往')+current):total?'已打卡'+done+'/'+total:actionRows.slice(0,1).join('');
  }else if(m.id==='N5'){
   const pending=s.resourceDetected&&s.flightEvent?.phase==='proposal'&&!terminal(s);out.warning=pending;out.phase=pending?'choice':s.landing?'landing':terminal(s)?'ended':'normal';
   out.title=s.landed?'已在E着陆':s.landing?'正在下降着陆':s.resourcePlanning?'正在核算剩余电量':pending?'电量不足，需调整任务':s.resourceDetected?'正在前往E降落':'按计划执行任务';
   out.action=pending?'建议取消可选P5，保留降落任务':s.landed?'飞行结束':s.resourcePlanning?'正在检查到E的可用路线':s.landing?'尚未接地':'保留必经P4与指定降落点E';out.showCandidate=reason&&pending&&!!m.candidateRoute;
  }else{out.title=s.status==='review'?'新航线待确认':s.status==='manual'?'手动自由驾驶':s.status==='complete'?'已到达':'自动导航';out.action=actionRows.slice(0,1).join('');out.showCandidate=reason&&s.status==='review'&&!!m.candidateRoute;}
  if(reason)out.basis=brief(ctx,'reason',140);if(future)out.projection=brief(ctx,'projection',170);return out;
 }
 let runtime=null,current=null,context=null,lastPaint=0,mounted=false;
 function mount(win){
  if(mounted||!win.CockpitRuntime)return;mounted=true;runtime=win.CockpitRuntime;
  const doc=win.document,make=(tag,id,textValue)=>{const x=doc.createElement(tag);if(id)x.id=id;if(textValue)x.textContent=textValue;return x;};
  doc.body.classList.add('highfi-live');
  const prompt=make('aside','highfiPrompt');prompt.setAttribute('role','status');prompt.setAttribute('aria-live','polite');
  const head=make('div');head.className='hf-alert-head';const icon=make('span',null,'!');icon.className='hf-warning-icon';icon.setAttribute('aria-hidden','true');const title=make('strong');title.className='hf-alert-title';const deadline=make('output','hfDecisionClock');head.append(icon,title,deadline);
  prompt.append(head,make('p','hfActionText'),make('p','hfDefaultRule'),make('p','hfBasis'),make('p','hfProjection'),make('div','hfTaskFlow'));doc.body.append(prompt);
  const actions=make('nav','highfiActions');actions.setAttribute('aria-label','任务与决策操作');const original=doc.getElementById('decisionPanel');if(original)actions.append(original);doc.body.append(actions);
  const manual=make('button','hfTakeManual','人工接手'),edit=make('button','hfEditRoute','修改航线');manual.type=edit.type='button';manual.onclick=()=>runtime.takeManual();edit.onclick=()=>{const b=doc.getElementById('modify');if(b&&!b.disabled&&!b.hidden)b.click();else if(runtime.read().state.freeFlight)doc.getElementById('toggleFreeDestination').click();else runtime.openEditor();};
  const steering=doc.querySelector('.map-steering .direction-actions');if(steering)steering.prepend(manual,edit);
  const gps=make('span','hfGpsStatus','待命（GPS）');doc.querySelector('.brand')?.after(gps);
  const editor=doc.getElementById('editor');if(editor)editor.prepend(make('p','hfEditorClock'),make('p','hfEditorSummary'));
  setupCamera(win,make);
  win.addEventListener('resize',()=>refresh(true));win.addEventListener('world-ready',()=>refresh(true));doc.addEventListener('click',()=>setTimeout(()=>refresh(true),0));
  setInterval(()=>refresh(),80);refresh(true);
 }
 function setText(el,value){if(el&&el.textContent!==value)el.textContent=value;}
 function refresh(force=false){
  if(!runtime||typeof document==='undefined')return;const now=performance.now();if(!force&&now-lastPaint<70)return;lastPaint=now;context=runtime.read();current=describe(context);
  const doc=document,s=context.state,m=context.mission,prompt=doc.getElementById('highfiPrompt');if(!prompt)return;
  doc.body.dataset.hfPhase=current.phase;doc.body.dataset.hfNode=current.node||'none';doc.body.dataset.hfCandidate=current.showCandidate?'true':'false';
  const legacy=doc.querySelector('.copilot');if(legacy){legacy.setAttribute('aria-hidden',String(!s.freeMapWorkspace));legacy.inert=!s.freeMapWorkspace;}
  const steering=doc.querySelector('.map-steering');if(steering){const height=Math.ceil(steering.getBoundingClientRect().height)+'px';if(doc.body.style.getPropertyValue('--hf-steering-height')!==height)doc.body.style.setProperty('--hf-steering-height',height);}
  prompt.hidden=s.status==='editing'||!!s.freeMapWorkspace;prompt.dataset.phase=current.phase;prompt.dataset.tone=current.warning?'warning':'normal';prompt.dataset.node=current.node||'none';
  setText(prompt.querySelector('.hf-alert-title'),current.title);setText(doc.getElementById('hfActionText'),current.action);
  const deadline=doc.getElementById('hfDecisionClock');deadline.hidden=!current.clock.active;setText(deadline,current.clock.text);deadline.setAttribute('aria-label',current.clock.active?'决策倒计时'+current.clock.seconds+'秒':'无待决策倒计时');
  const rule=doc.getElementById('hfDefaultRule');rule.hidden=!current.clock.active;setText(rule,m?.id==='N4'?'未操作将由AI避让':m?.id==='N2'?'未操作将自动改道':'未操作将由AI接手');
  for(const [id,value]of [['hfBasis',current.basis],['hfProjection',current.projection]]){const node=doc.getElementById(id);node.hidden=!value;setText(node,value);}
  const ec=doc.getElementById('hfEditorClock');if(ec){ec.hidden=s.status!=='editing'||!current.clock.active;setText(ec,current.clock.text+' · 未提交将由AI'+(m?.id==='N4'?'避让':m?.id==='N2'?'改道':'接手'));}
  const es=doc.getElementById('hfEditorSummary');if(es){es.hidden=s.status!=='editing';setText(es,[current.action,current.basis,current.projection].filter(Boolean).join('。'));}
  const gps=doc.getElementById('hfGpsStatus');setText(gps,s.landed?'已着陆（GPS）':s.status==='collision'?'飞行停止':s.status==='manual'?'手动飞行（GPS）':['running','photo','editing','waiting','inspecting','holding'].includes(s.status)?'飞行中（GPS）':s.status==='paused'?'已暂停（GPS）':'待命（GPS）');
  const flow=doc.getElementById('hfTaskFlow');const photo=findKind(context.sat,'photo-flow');if(m?.id==='N1'&&photo){const signature=JSON.stringify(photo.steps.map(x=>[x.id,x.name,x.state]));if(flow.dataset.signature!==signature){flow.dataset.signature=signature;flow.replaceChildren(...photo.steps.map(x=>{const n=doc.createElement('span');n.dataset.state=x.state;n.textContent=({done:'✓',current:'●',pending:'○'})[x.state]+' '+x.name;return n;}));}flow.hidden=false;}else flow.hidden=true;
  syncRoutes(doc,context,current);
  const a=doc.getElementById('highfiActions');a.hidden=!!prompt.hidden||!!doc.getElementById('decisionPanel')?.hidden;
  for(const id of ['hfTakeManual','hfEditRoute']){const b=doc.getElementById(id);if(b)b.disabled=terminal(s)||!m&&!s.freeFlight;}
  if(m?.id==='N4'&&['choice','planning'].includes(current.phase)){const b=doc.getElementById('accept');if(b&&!b.hidden&&!s.n4Planning)setText(b,'AI避让');}
  if(m?.id==='N2'&&['choice','planning'].includes(current.phase)){for(const [id,label]of [['accept','允许改道'],['modify','修改航线'],['reject','暂不改道']]){const b=doc.getElementById(id);if(b&&!b.hidden&&!s.noFlyPlanning)setText(b,label);}}
 }
 function findKind(v,kind){if(!v||typeof v!=='object')return null;if(v.kind===kind)return v;for(const q of Array.isArray(v)?v:Object.values(v)){const hit=findKind(q,kind);if(hit)return hit;}return null;}
 function syncRoutes(doc,ctx,model){
  const s=ctx.state,m=ctx.mission;if(!m)return;const editing=s.status==='editing',pending=['choice','planning','editing'].includes(model.phase),hide=pending&&!editing&&!model.showCandidate;
  for(const id of ['suggestedRoute','remainingRoute']){const el=doc.getElementById(id);if(el)el.classList.toggle('hf-hidden-candidate',hide);}
  const points=doc.getElementById('waypoints');if(points)points.classList.toggle('hf-hidden-candidate',hide&&['N2','N4'].includes(m.id));
  const distance=doc.getElementById('trafficReadout');if(distance&&m.id==='N4')distance.classList.toggle('hf-hide-distance',ctx.mode==='l1');
  if(m.id==='N4'&&ctx.mode==='l1')for(const n of doc.querySelectorAll('[data-traffic-label],#trafficMapLabel,.traffic-target-label strong,.traffic-target-edge-copy strong'))if(/\d|距离|间隔/.test(n.textContent))setText(n,'移动飞行物');
 }
 function readyForDecision(){
  if(!runtime)return false;refresh(true);const p=document.getElementById('highfiPrompt'),accept=document.getElementById('accept');return !!(p&&!p.hidden&&p.getBoundingClientRect().width>0&&current&&['choice','editing'].includes(current.phase)&&accept&&!accept.disabled&&!accept.hidden);
 }
 function snapshot(){return current?{...current,displayMode:context.mode,clock:{...current.clock}}:null;}
 function routeOverlay(){if(!context||!current)return null;const s=context.state,m=context.mission;if(!m)return null;const pending=['choice','planning','editing'].includes(current.phase);return {route:context.draft?.route||(pending?(current.showCandidate?m.candidateRoute:null):s.route),altitude:context.draft?.altitude??s.altitude,pending:pending&&!context.draft,progress:pending||context.draft?0:s.progress,visible:!terminal(s)};}
 function setupCamera(win,make){
  const doc=win.document,tools=doc.querySelector('.camera-tools'),capture=doc.getElementById('capture');if(!tools||!capture)return;
  const mode=make('button','hfCameraMode','拍照'),timer=make('output','hfCameraTimer','单张'),settings=make('button','hfCameraSettings','镜头设置');mode.type=settings.type='button';tools.prepend(mode);tools.append(timer,settings);
  let video=false,recorder=null,started=0,chunks=[],downloadType='webm';const original=capture.onclick;
  const saveVideo=()=>{const blob=new Blob(chunks,{type:recorder.mimeType}),url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download='uav-view-'+Date.now()+'.'+downloadType;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);chunks=[];runtime.note('camera_video_saved',{bytes:blob.size});};
  mode.onclick=()=>{if(recorder?.state==='recording')return;video=!video;mode.textContent=video?'录像':'拍照';doc.body.dataset.hfCamera=video?'video':'photo';capture.setAttribute('aria-label',video?'开始录制当前机载画面':'拍摄当前视角');timer.textContent=video?'00:00':'单张';};
  capture.onclick=()=>{if(!video){const c=runtime.read(),photo=doc.getElementById('photoCheckin');if(c.state.status==='photo'&&photo&&!photo.disabled)photo.click();else original?.call(capture);return;}if(recorder?.state==='recording'){recorder.stop();capture.classList.remove('recording');return;}const canvas=doc.querySelector('#flightView canvas');if(!canvas?.captureStream||!win.MediaRecorder){runtime.toast('当前浏览器不支持录制，请使用拍照');return;}try{const type=['video/webm;codecs=vp9','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));if(!type)throw Error();downloadType=type.includes('mp4')?'mp4':'webm';recorder=new MediaRecorder(canvas.captureStream(25),{mimeType:type});chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=saveVideo;recorder.start();started=performance.now();capture.classList.add('recording');runtime.note('camera_video_started',{});}catch{runtime.toast('当前设备无法开始录制，请使用拍照');}};
  settings.onclick=()=>{const panel=doc.getElementById('photoCameraControls');if(panel){panel.hidden=!panel.hidden;doc.body.classList.toggle('hf-camera-settings-open',!panel.hidden);}};
  setInterval(()=>{if(recorder?.state==='recording'){const t=Math.floor((performance.now()-started)/1000);setText(timer,String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0'));}},250);
  doc.body.dataset.hfCamera='photo';
 }
 return {describe,clock,mount,refresh,readyForDecision,snapshot,routeOverlay};
});
