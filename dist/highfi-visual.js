(function(root,factory){
 'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HighfiVisual=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const finite=Number.isFinite,clamp=n=>Math.max(0,Math.min(1,n));
 const duration=n=>{if(!finite(n)||n<0)return null;const t=Math.ceil(n);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');};
 const paths={camera:[['path',{d:'M14 5l-1.5-2h-5L6 5H3v15h18V5z'}],['circle',{cx:12,cy:12,r:4}]],save:[['path',{d:'M19 21H5a2 2 0 0 1-2-2V3h14l4 4v12a2 2 0 0 1-2 2zM7 3v6h10V3M7 21v-8h10v8'}]],check:[['path',{d:'M5 12l4 4L20 5'}]],clock:[['circle',{cx:12,cy:12,r:9}],['path',{d:'M12 6v6l4 2'}]],ban:[['circle',{cx:12,cy:12,r:9}],['path',{d:'M6 6l12 12'}]],plane:[['path',{d:'M22 2L9 9l-7 1 7 4 4 7 1-7z'}]],battery:[['rect',{x:2,y:6,width:17,height:12,rx:2}],['path',{d:'M22 10v4M6 10v4M10 10v4M14 10v4'}]],wind:[['path',{d:'M3 8h12a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h5a3 3 0 1 1-3 3'}]],turn:[['path',{d:'M7 3v10a4 4 0 0 0 4 4h10M16 12l5 5-5 5'}]],navigation:[['path',{d:'M12 2l8 19-8-5-8 5z'}]],route:[['circle',{cx:5,cy:5,r:2}],['circle',{cx:19,cy:19,r:2}],['path',{d:'M7 5h8a4 4 0 0 1 0 8H9a4 4 0 0 0 0 8h8'}]],flag:[['path',{d:'M4 22V3c5-4 10 4 16 0v11c-6 4-11-4-16 0'}]],landing:[['path',{d:'M4 3l6 10 9 3M7 8l8 1M10 13l-3 4M3 21h18'}]],bot:[['rect',{x:4,y:7,width:16,height:13,rx:3}],['path',{d:'M12 3v4M1 12v5M23 12v5M8 12v2M16 12v2M9 17h6'}]],pause:[['path',{d:'M8 4v16M16 4v16'}]],error:[['circle',{cx:12,cy:12,r:9}],['path',{d:'M12 6v7M12 17h.01'}]]};
 paths.left=[['path',{d:'M18 21v-9a5 5 0 0 0-5-5H3M8 2L3 7l5 5'}]];
 paths.right=[['path',{d:'M6 21v-9a5 5 0 0 1 5-5h10M16 2l5 5-5 5'}]];
 paths.ahead=[['path',{d:'M12 22V2M5 9l7-7 7 7'}]];
 paths.back=[['path',{d:'M18 21V8a5 5 0 0 0-10 0v7M3 10l5 5 5-5'}]];
 function icon(doc,name){const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');for(const[k,v]of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);svg.classList.add('hf-v-icon');for(const[tag,attrs]of paths[name]||paths.navigation){const node=doc.createElementNS('http://www.w3.org/2000/svg',tag);for(const[k,v]of Object.entries(attrs))node.setAttribute(k,v);svg.append(node);}return svg;}
 function paintDirection(doc,cue){
  const node=doc.getElementById('hfActionText');if(!node)return false;if(!cue||!['left','right','ahead','back'].includes(cue.direction)){delete node.dataset.directionKey;node.removeAttribute('aria-label');return false;}
  const label=cue.label.replace(/^建议/,''),key=cue.direction+'|'+label;
  if(node.dataset.directionKey!==key||!node.querySelector('svg')){const text=doc.createElement('span');text.textContent=label;node.replaceChildren(icon(doc,cue.direction),text);node.dataset.directionKey=key;}
  node.hidden=false;node.setAttribute('aria-label',cue.label);return true;
 }
 function model(ctx={},visual={},current={}){
  const s=ctx.state||{},m=ctx.mission||{},mode=ctx.mode||'l123',future=mode==='l123',reason=mode!=='l1',ended=['complete','collision'].includes(s.status)||!!s.landed;
  const out={mode,node:m.id||null,icon:m.id==='N1'?(s.status==='photo'?'camera':ended?'check':'navigation'):m.id==='N2'?'ban':m.id==='N4'?'plane':m.id==='N5'?(s.landing||s.landed?'landing':'battery'):'navigation',title:visual.title||current.title||'',cues:[],conditions:[],forecastChips:[],photoFlow:[],time:null,decision:null,legEta:null,hideAction:false,hideFloatForecast:true,source:null};
  const d=m.id==='N4'?s.n4Decision:m.id==='N2'?s.noFlyDecision:s.resourceDecision;
  if(!ended&&d?.status==='active'&&current.clock?.active){
   let remaining=null,total=null;
   if(m.id==='N4'&&finite(d.deadlineSimTime)&&finite(s.simTime)){remaining=d.deadlineSimTime-s.simTime;if(finite(d.startedAtSimTime))total=d.deadlineSimTime-d.startedAtSimTime;}
   else if(m.id!=='N4'&&finite(d.deadline)){remaining=(d.deadline-(finite(ctx.nowMs)?ctx.nowMs:Date.now()))/1000;if(finite(d.startedAt))total=(d.deadline-d.startedAt)/1000;}
   if(!finite(remaining)&&finite(current.clock.seconds))remaining=current.clock.seconds;
   if(finite(remaining)){const seconds=Math.ceil(Math.max(0,remaining)),ratio=finite(total)&&total>0?clamp(Math.max(0,remaining)/total):null;out.decision={seconds,total:finite(total)&&total>0?total:null,ratio,label:m.id==='N5'?'操作时限':'决策余时'};if(reason)out.time={kind:'decision',visible:true,numeric:future,seconds,ratio,text:future?seconds+'s':'',label:out.decision.label,icon:'clock'};}
  }
  const source=m.id==='N2'?s.noFlyDecision?.resolvedBy||s.noFlyExecution?.source:m.id==='N4'?s.n4Execution?.source||s.n4Decision?.source:s.resourceDecision?.resolvedBy||s.resourceDecision?.source||s.resourceExecutionPrediction?.source;
  if((['executing','complete','landing'].includes(current.phase)||m.id==='N5'&&s.flightEvent?.phase==='executing')&&!ended){
   if(source==='timeout'||source==='ai'){out.source='timeout';out.cues.push({icon:'bot',label:'超时自动执行'});if(m.id==='N2'&&current.phase==='executing'&&!s.noFlyBypassComplete)out.title='正在绕行';if(m.id==='N4'&&current.phase==='executing')out.title='正在避让';}
   else if(['accept','modify','user','operator'].includes(source)){out.source='user';out.cues.push({icon:'check',label:'已确认执行'});}
  }
  if(m.id==='N1'){
   out.hideAction=true;if(s.status==='collision'){out.icon='error';out.title='发生碰撞，飞行已停止';}
   const ids=s.photoCheckpointIds||[],tasks=m.photoCheckpoints||[],total=tasks.length,done=tasks.filter(t=>ids.includes(t.id)).length;
   if(total)out.cues.push({icon:'camera',label:done+'/'+total});
   if(s.status==='photo'||s.photoSaving||s.photoSaveError){
    out.hideAction=true;
    out.photoFlow=[{icon:'camera',label:'拍照',state:s.photoSaving||s.photoSaveError?'done':'current'},{icon:s.photoSaveError?'error':'save',label:s.photoSaveError?'保存失败':s.photoSaving?'保存中':'保存',state:s.photoSaveError?'error':s.photoSaving?'current':'pending'},{icon:'check',label:'计入打卡',state:'pending'}];
   }else if(ended){out.hideAction=true;}
   const f=ctx.photoForecast;
   if(future&&!ended&&finite(f?.taskSeconds)&&f.taskSeconds>=0&&!['manual','paused'].includes(s.status))out.time={kind:'task',visible:true,numeric:true,seconds:f.taskSeconds,ratio:null,text:duration(f.taskSeconds),label:'全程预计',icon:'clock'};
   if(future&&!ended&&finite(f?.seconds)&&f.seconds>=0&&!['manual','paused'].includes(s.status))out.legEta={target:f.target||null,name:f.displayName||f.name||null,seconds:f.seconds,text:Math.ceil(f.seconds)+'s',held:s.status==='photo'};
   if(future&&!ended){const dwell=finite(f?.taskDwellSeconds)&&f.taskDwellSeconds>=0?Math.round(f.taskDwellSeconds*10)/10:null;if(dwell!==null)out.conditions.push({icon:'camera',label:dwell+'s/点',detail:'拍照停留按当前任务估计值计算'});out.conditions.push(s.status==='photo'?{icon:'battery',label:'悬停耗电',detail:'拍照等待期间电量仍持续减少'}:{icon:'turn',label:'机动可延后',detail:'未计转弯减速带来的额外耗时'});}
   const a=s.photoPrediction?.summary;if(future&&ended&&finite(a?.expectedSeconds)&&finite(a?.actualSeconds)){const delta=Math.round((a.actualSeconds-a.expectedSeconds)*10)/10;out.time={kind:'audit',visible:true,numeric:true,seconds:null,ratio:null,text:(delta>0?'+':'')+delta+'s',label:'航段核对',icon:'check'};}
  }else if(future&&!ended){
   if(m.id==='N2')out.conditions.push({icon:'wind',label:'风变未计',detail:'实际时间与余电可能随风况变化'});
   if(m.id==='N5'&&visual.forecast){if(/含下降/.test(visual.forecast.condition||''))out.conditions.push({icon:'landing',label:'含下降',detail:'当前着陆预测包含下降过程'});out.conditions.push({icon:'wind',label:'风变未计',detail:'额外等待和风况变化可能改变结果'});}
  }
  if(future&&m.id!=='N1'&&!ended){
   const f=visual.forecast;
   if(s.status==='paused'){out.forecastChips=[{icon:'pause',label:'预测暂停'}];out.conditions=[];}
   else if(s.status==='manual'){out.forecastChips=[{icon:'navigation',label:'手动控制'}];out.conditions=[];}
   else if(!f||f.pending||!finite(f.seconds)){out.forecastChips=[{icon:'clock',label:'待更新'}];}
   else{
    out.forecastChips.push({icon:f.landing?'landing':'clock',label:f.target==='最近接近'?(f.seconds<=.05?'此刻最近':Math.ceil(f.seconds)+'s 后最近'):(f.landing?'着陆 ':'到达 ')+duration(f.seconds)});
    const gap=m.id==='N4'?ctx.live?.selected?.distance:null;
    if(f.target==='最近接近'&&finite(gap)&&gap>=0)out.forecastChips.push({icon:'route',label:gap.toFixed(1)+'m',detail:'同一时刻的预计最近间隔'});
   }
  }
  if(m.id==='N4'&&current.phase==='choice'&&visual.spatialForecast===true)out.forecastChips=[];
  return out;
 }
 const setText=(el,value)=>{if(el&&el.textContent!==value)el.textContent=value;};
 function mount(doc){
  const prompt=doc.getElementById('highfiPrompt');if(!prompt)return;if(doc.getElementById('hfVisualFill'))return;doc.body.classList.add('highfi-visual');
  const make=(tag,id)=>{const n=doc.createElement(tag);n.id=id;return n;},fill=make('span','hfVisualFill'),time=make('div','hfVisualTime'),cues=make('div','hfVisualCues'),conditions=make('div','hfVisualConditions'),photo=make('div','hfVisualPhoto'),prediction=make('div','hfVisualForecast');
  fill.setAttribute('aria-hidden','true');fill.hidden=time.hidden=cues.hidden=conditions.hidden=photo.hidden=prediction.hidden=true;prediction.setAttribute('aria-label','预期结果');prompt.prepend(fill);time.append(icon(doc,'clock'),make('b','hfVisualTimeValue'),make('small','hfVisualTimeLabel'));prompt.append(time,cues,photo,prediction,conditions);
 }
 function paintChips(doc,node,items){if(!node)return;node.hidden=!items.length;const key=JSON.stringify(items);if(node.dataset.key===key)return;node.dataset.key=key;node.replaceChildren(...items.map(item=>{const span=doc.createElement('span'),label=doc.createElement('span');span.append(icon(doc,item.icon),label);label.textContent=item.label;if(item.detail)span.title=item.detail;return span;}));}
 function paint(doc,visual,ctx,current){
  mount(doc);const prompt=doc.getElementById('highfiPrompt');if(!prompt)return;const v=model(ctx,visual,current),s=ctx.state||{};prompt.dataset.visualTime=v.time?.kind||'none';prompt.dataset.visualNumeric=v.time?.numeric?'true':'false';prompt.dataset.visualComplete=v.node==='N1'&&s.status==='complete'?'true':'false';
  const oldClock=doc.getElementById('hfDecisionClock');if(oldClock){oldClock.hidden=true;oldClock.removeAttribute('aria-label');}
  const fill=doc.getElementById('hfVisualFill'),time=doc.getElementById('hfVisualTime');fill.hidden=!v.time||v.time.ratio===null;fill.style.width=(v.time?.ratio===null||!v.time?0:v.time.ratio*100)+'%';time.hidden=!v.time?.numeric;
  if(v.time){setText(doc.getElementById('hfVisualTimeValue'),v.time.text);setText(doc.getElementById('hfVisualTimeLabel'),v.time.label);time.setAttribute('aria-label',v.time.kind==='decision'?'决策剩余'+v.time.seconds+'秒':v.time.label+' '+v.time.text);}
  else time.removeAttribute('aria-label');
  if(v.time?.kind==='decision'&&v.time.ratio!==null){prompt.setAttribute('data-time-progress',String(v.time.ratio));}else prompt.removeAttribute('data-time-progress');
  const headIcon=prompt.querySelector('.hf-warning-icon');if(headIcon&&headIcon.dataset.icon!==v.icon){headIcon.dataset.icon=v.icon;headIcon.replaceChildren(icon(doc,v.icon));}
  setText(prompt.querySelector('.hf-alert-title'),v.title);
  const action=doc.getElementById('hfActionText');if(action)action.hidden=v.hideAction;
  paintChips(doc,doc.getElementById('hfVisualCues'),v.photoFlow.length?[]:v.cues);paintChips(doc,doc.getElementById('hfVisualConditions'),v.conditions);paintChips(doc,doc.getElementById('hfVisualForecast'),v.forecastChips);
  const flow=doc.getElementById('hfVisualPhoto');flow.hidden=!v.photoFlow.length;const key=JSON.stringify(v.photoFlow);if(flow.dataset.key!==key){flow.dataset.key=key;flow.replaceChildren();v.photoFlow.forEach((item,i)=>{if(i){const a=doc.createElement('span');a.className='hf-v-arrow';a.textContent='→';a.setAttribute('aria-hidden','true');flow.append(a);}const step=doc.createElement('span'),label=doc.createElement('small');step.dataset.state=item.state;step.append(icon(doc,item.icon),label);label.textContent=item.label;flow.append(step);});flow.setAttribute('aria-label',v.photoFlow.map(x=>x.label).join('，')+'；保存成功后才计数');}
  const forecast=doc.getElementById('highfiForecast');if(v.hideFloatForecast&&forecast)forecast.hidden=true;
  for(const n of doc.querySelectorAll('#hfTaskFlow .hf-leg-eta'))n.remove();
  if(v.legEta){const items=visual.flow||[],index=items.findIndex(x=>x.id===v.legEta.target),target=index>=0?index:items.findIndex(x=>x.state==='current'),arrows=prompt.querySelectorAll('#hfTaskFlow .hf-flow-arrow'),stops=prompt.querySelectorAll('#hfTaskFlow .hf-flow-stop'),anchor=target>0?arrows[target-1]:stops[Math.max(0,target)];if(anchor){const eta=doc.createElement('small');eta.className='hf-leg-eta';eta.textContent=v.legEta.text;eta.setAttribute('aria-label',(v.legEta.held?'继续飞行后':'')+'预计'+Math.ceil(v.legEta.seconds)+'秒抵达'+(v.legEta.name||'下一站'));anchor.append(eta);}}
  const editor=doc.getElementById('hfEditorClock');if(editor){editor.classList.add('hf-visual-editor-time');editor.hidden=s.status!=='editing'||!v.decision||v.mode==='l1';editor.style.setProperty('--hf-decision-progress',v.decision?.ratio===null?'0%':(v.decision?.ratio||0)*100+'%');if(!editor.hidden)setText(editor,v.mode==='l123'?v.decision.seconds+'s · 未提交将由AI处置':'决策余时');}
  return v;
 }
  return {model,mount,paint,paintDirection,duration};
});
