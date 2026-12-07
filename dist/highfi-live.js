(function(root,factory){
 'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else{root.HighfiLive=api;const start=()=>{if(root.CockpitRuntime&&document.body)api.mount(root);else{const notice=document.getElementById('highfiBootStatus');if(notice)notice.textContent='飞行界面未能启动，请重新加载页面。';}};if(root.CockpitRuntime&&document.body)start();else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();}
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
   else if(s.n4Action||s.n4Execution){out.title=decision?.source==='timeout'||s.n4Execution?.source==='timeout'?'决策超时，AI已开始避让':'正在执行避让';out.action=s.n4Action==='user'?'执行你提交的航线':'';out.phase='executing';}
   else if(detected){out.title='前方出现移动飞行物';out.action=s.status==='editing'?'正在自行规划，尚未提交':s.n4Planning||!ready?'正在核验避让方案':'请选择避让方式';}
   else{out.title=s.status==='review'?'航线待确认':'自动飞行';out.action=s.status==='review'?'确认后开始飞行':'';}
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
   out.action=pending?s.status==='editing'?'正在修改航线，尚未提交':s.noFlyPlanning?'正在计算绕行方案':s.noFlyDecision?.status==='rejected'?'默认改道已取消，保护处置中':'是否允许更改航线？':s.status==='review'?'确认后开始飞行':'';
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
 const duration=n=>!finite(n)?'待更新':Math.ceil(Math.max(0,n))<60?Math.ceil(Math.max(0,n))+'秒':Math.floor(Math.ceil(n)/60)+'分'+Math.ceil(n)%60+'秒';
 const cleanName=value=>String(value||'').replace(/^[A-E]\s*[·.、]\s*/,'');
 function detourStops(m){const branch=m.n4Plan?.branch||m.n2Plan?.branch,route=branch||m.candidateRoute||[];return route.slice(1).map((point,i,items)=>({point,label:i===items.length-1?'接回点':String(i+1),name:i===items.length-1?'接回原线':'避让点'+(i+1)}));}
 function tailRoute(ctx){
  const s=ctx.state||{},route=ctx.draft?.route||s.route||[];if(ctx.draft||route.length<2)return route;
  const lengths=route.slice(1).map((p,i)=>Math.hypot(p[0]-route[i][0],p[1]-route[i][1])),total=lengths.reduce((a,b)=>a+b,0),at=total*(s.progress||0);let traversed=0,index=1;
  while(index<route.length-1&&traversed+lengths[index-1]<at){traversed+=lengths[index-1];index++;}
  const p=ctx.position;if(p&&finite(p.x)&&finite(p.y))return [[p.x,p.y],...route.slice(index)];
  const a=route[index-1],b=route[index],f=lengths[index-1]?Math.max(0,Math.min(1,(at-traversed)/lengths[index-1])):0;return [[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f],...route.slice(index)];
 }
 function navigationMarks(ctx,model=describe(ctx)){
  const s=ctx.state||{},m=ctx.mission||{},altitude=s.altitude,marks=[];
  if(!m.id||terminal(s)||s.status==='editing'||s.freeMapWorkspace||!finite(altitude))return marks;
  function next(route,source){
   if(!Array.isArray(route)||route.length<2||!route.every(p=>Array.isArray(p)&&p.length>=2&&p.slice(0,2).every(finite)))return;
   for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(length<.5)continue;
    const c=route[i+1],tx=c?c[0]-b[0]:0,ty=c?c[1]-b[1]:0,turn=c?Math.atan2(dx*ty-dy*tx,dx*tx+dy*ty):0;
    if(c&&Math.abs(turn)<Math.PI/24)continue;
    const kind=c?'turn':'target';if(m.id==='N4'&&(ctx.mode||'l123')==='l1'&&kind==='target')return;
    marks.push({id:source+'-'+i,point:b.slice(0,2),altitude,kind,source,direction:Math.abs(turn)<Math.PI/24?'ahead':turn>0?'right':'left',label:source==='candidate'?'建议绕行点':kind==='turn'?'下一转弯点':'下一航点'});return;
   }
  }
  next(tailRoute({...ctx,draft:null}),'executing');
  if((ctx.mode||'l123')!=='l1'&&model.showCandidate)next(m.candidateRoute,'candidate');
  if(marks.length===2&&Math.hypot(marks[0].point[0]-marks[1].point[0],marks[0].point[1]-marks[1].point[1])<.5)marks.shift();
  return marks;
 }
 // Small visual fields read the same route checks and forecasts as the existing panels.
 // Full prose remains available only on demand, within the selected SAT condition.
 function compact(ctx={},model=describe(ctx)){
  const s=ctx.state||{},m=ctx.mission||{},mode=ctx.mode||'l123',reason=mode!=='l1',future=mode==='l123',free=!!s.freeFlight||m.id==='FREE',e=ctx.evidence||{},live=ctx.live||{};
  const out={title:model.title,action:model.action,flow:[],check:null,forecast:null,confirmVisible:!!m.id&&(s.status==='review'||['choice','planning','blocked'].includes(model.phase)),details:[]};
  if(!m.id&&!free)return out;
  const stopFlow=findKind(ctx.sat,'free-route-flow'),photoFlow=findKind(ctx.sat,'photo-flow');
  if(free){
   const dest=m.requestedDestination||m.destination||s.freeRouteUpdate?.destination||s.freeMapDestination,name=cleanName(dest?.shortName||dest?.name),points=(s.freeViaPoints||m.viaStops||[]),visited=s.freeVisitedViaIds||[];
   out.flow=stopFlow?.items?.map(x=>({...x,state:visited.includes(x.id)?'done':x.id==='origin'?'current':'pending'}))||[{id:'origin',label:'当前位置',state:'current'},...points.map((p,i)=>({id:p.id,label:p.shortName||p.name||'途经点'+(i+1),state:visited.includes(p.id)?'done':'pending'})),...(name?[{id:'destination',label:name,state:'pending'}]:[])];
   out.title=s.status==='complete'?'已到达 · '+name:s.status==='manual'?'手动自由驾驶':s.freePlanning?'正在规划航线':s.status==='review'?'航线待确认':m.id?'自动导航 · '+name:'选择目的地';
   out.action=s.status==='running'?'航线执行中 · 已过'+visited.length+'/'+points.length+'个途经点':s.status==='manual'?(m.id?'自动导航已暂停':'尚未选择导航目标'):s.status==='complete'?'已悬停':s.freePlanning?'新路线尚未生成':s.freePanelCheck?.phase==='blocked'?'路线检查未通过':m.id?'新路线尚未执行':'地图点选终点与途经点';
   if(!dest){out.flow=out.flow.filter(x=>x.id!=='destination');out.details=[{key:'action',label:'目标与行动',rows:[{label:'状态',value:out.action}]}];return out;}
  }else if(photoFlow){out.flow=photoFlow.steps.map(x=>({id:x.id,label:x.name,state:x.state}));const done=photoFlow.steps.filter(x=>x.state==='done').length,next=photoFlow.steps.find(x=>x.state==='current');if(s.status==='running')out.title='自动巡检'+(next?' · '+next.name:'');out.action=s.status==='photo'?'已到达 · 请拍照打卡':s.photoSaving?'照片保存中':s.status==='running'?'航线执行中 · 已打卡'+done+'/'+photoFlow.steps.length:s.status==='complete'?'已打卡'+done+'/'+photoFlow.steps.length:'待确认 · 已打卡'+done+'/'+photoFlow.steps.length;}
  const blockedFree=free&&(s.freePlanning||s.freeViaDragging||s.freeDestinationDragging||s.freeRouteUpdate?.phase==='planning'||s.freeRouteUpdate?.phase==='failed'||!s.freePanelCheck?.ready);
  if(reason||m.id==='N1'){
   const c=free?s.freePanelCheck:m.id==='N4'&&(s.n4Detected||s.conflictAlert)?live.check:m.id==='N2'&&(s.noFlyVisible||s.noFlyDetected)?live.draftCheck||live.spatialCheck||s.noFlyPostCheck||m.n2ExecutionCheck||m.n2Plan?.check:null,p=m.id==='N1'?e.leg:e.A||e.leg,g=p?.geometry;
   const min=free?c?.minimum:finite(c?.min)?c.min:g?.status==='done'?g.min:null,threshold=free?c?.threshold:c?c.threshold??ctx.buildingThreshold??p?.threshold??e.threshold:p?.threshold??e.threshold??ctx.buildingThreshold;
   let state=free?c?.phase||'idle':c?c.pending?'checking':c.valid?'ready':'blocked':g?.status==='pending'?'checking':p?.feasible===true?'ready':g?.status==='done'?'blocked':'unavailable';
   if(s.freePlanning||s.freeViaDragging||s.freeDestinationDragging)state='planning';
   if(m.id==='N4'&&model.warning&&(s.n4Planning||!live.selected))state='checking';
   if(m.id==='N4'&&live.selected?.conflict)state='blocked';
   if(m.id==='N4'&&(!model.warning||['executing','complete'].includes(model.phase))&&!c&&g?.status==='done')state=g.collision||p.zone?.intersects||g.min<threshold||live.selected?.conflict?'blocked':'ready';
   if(m.id==='N2'&&s.noFlyPlanning)state='planning';
   out.check={state,minimum:finite(min)?min:null,threshold:finite(threshold)?threshold:null,scope:free&&finite(c?.checkedLegCount)?'已检'+c.checkedLegCount+'段':m.id==='N1'||!e.A&&!c?'当前航段':'所示航线',label:['planning','checking'].includes(state)?'正在检查路线':state==='ready'?'通行检查通过':state==='blocked'?'路线需修改':'检查数据待更新',reason:''};
   const evidenceText=rows(ctx,'reason').map(x=>text(x[1])).join('；');
   if(state==='ready')out.check.reason=/直连.*(建筑|楼体)/.test(evidenceText)?'绕开建筑':/禁区|禁飞/.test(evidenceText)&&model.warning?'避开禁飞区':m.id==='N4'&&model.warning?'避让移动飞行物':free?'按途经点顺序连接':m.id==='N1'?'按既定巡检顺序':'';
   if(state==='blocked')out.check.reason=rows(ctx,'reason').map(x=>text(x[1])).find(x=>/相交|不足|低于|失败|未通过/.test(x))||'请修改航线';
   if(m.id==='N4'&&model.warning&&['choice','editing','planning','blocked'].includes(model.phase)&&finite(live.original?.distance))out.check.reason='原线预计 '+fmt(live.original.distance)+'m '+(live.original.distance<(m.n4Options?.threshold??40)?'<':'≥')+' '+(m.n4Options?.threshold??40)+'m';
   if(m.id==='N4'&&model.phase==='executing'&&finite(live.selected?.distance))out.check.reason='执行路线预计间隔 '+fmt(live.selected.distance)+'m '+(live.selected.distance<(m.n4Options?.threshold??40)?'<':'≥')+' '+(m.n4Options?.threshold??40)+'m';
   if(m.id==='N4'&&model.phase==='complete')out.check.reason='本次避让已完成';
   if(m.id==='N5'&&s.resourceDetected&&finite(e.original?.endBattery??m.resourceEnergy?.original)&&finite(ctx.resourceReserve))out.check.reason='原计划余电 '+fmt(e.original?.endBattery??m.resourceEnergy.original,2)+'% '+((e.original?.endBattery??m.resourceEnergy.original)<ctx.resourceReserve?'<':'≥')+' '+ctx.resourceReserve+'%';
   if(m.id==='N1'&&!reason){out.check.interpret=false;out.check.reason='';out.check.label='建筑间隔';}
  }
  if(future){
   let f=null,target=cleanName(m.destination?.name),condition='未计风况变化',secondary='';
   if(free){
    condition='途经不停留 · 未计风况/转弯';
    if(!blockedFree&&m.id==='FREE'&&!['manual','collision','complete'].includes(s.status)){
     const route=tailRoute(ctx),meters=route.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-route[i][0],p[1]-route[i][1]),0),speed=ctx.draft?.speed??s.speed,vertical=Math.abs((s.targetAltitude??s.altitude)-s.altitude)>.01||Math.abs(s.verticalSpeed||0)>.01;
     if(finite(speed)&&speed>0&&finite(s.battery)&&!vertical)f={seconds:meters/speed,endBattery:Math.max(0,s.battery-meters*.0016-meters/speed*.001)};
    }
   }else if(m.id==='N1'){f=ctx.photoForecast;target=f?.displayName||f?.name||target;condition='拍照20秒/点 · 未计转弯减速';if(finite(f?.taskSeconds))secondary='全程约'+duration(f.taskSeconds);}
   else if(m.id==='N4'){
    const hasEvent=!!(s.n4Detected||s.conflictAlert),executing=model.phase==='executing',complete=!!s.n4AvoidanceComplete,valid=!s.n4Planning&&(executing||complete||live.check?.valid&&!live.check.pending&&live.selected&&!live.selected.conflict);
    f=hasEvent&&!valid?null:live.forecast;
    if(complete)secondary='本次避让已完成';
    else if(hasEvent&&valid&&finite(live.selected?.seconds)&&finite(live.selected?.distance)){f={...f,seconds:live.selected.seconds};target='最近接近';secondary='预计间隔 '+fmt(live.selected.distance)+'m'+(finite(live.forecast?.seconds)?' · 终点约'+duration(live.forecast.seconds):'');}
    condition=s.conflictAlert?'目标变速/转向后需重算':'未计风况变化';
   }else if(m.id==='N2'){f=s.noFlyPlanning?null:live.suggested||e.remaining;condition='按当前速度 · 未计风况变化';if((s.noFlyVisible||s.noFlyDetected)&&finite(f?.seconds)&&finite(live.original?.seconds)){const delta=f.seconds-live.original.seconds;secondary='较原计划'+(delta>=0?'约增加':'约减少')+duration(Math.abs(delta));}}
   else if(m.id==='N5'){f=s.resourcePlanning?null:s.landing&&ctx.landingForecast?{seconds:ctx.landingForecast.seconds,endBattery:finite(ctx.landingForecast.cost)?s.battery-ctx.landingForecast.cost:null}:e.remaining;target='E着陆';condition='含下降耗电 · 未计风况变化';if(model.phase==='choice'&&finite(e.original?.endBattery)&&finite(e.A?.endBattery))secondary='着陆余电 '+fmt(e.original.endBattery,2)+'% → '+fmt(e.A.endBattery,2)+'%';}
   else f=e.remaining;
   if(['manual','paused','collision','complete'].includes(s.status)||s.landed)f=null;
   out.forecast={pending:!f||!finite(f.seconds),eta:f&&finite(f.seconds)?duration(f.seconds):null,seconds:f&&finite(f.seconds)?f.seconds:null,target,landing:m.id==='N5',endBattery:f&&finite(f.endBattery)?f.endBattery:null,taskEndBattery:m.id==='N1'&&finite(f?.taskEndBattery)?f.taskEndBattery:null,condition,secondary,status:terminal(s)?'飞行已结束':s.status==='manual'?'手动飞行，暂无到达预测':s.status==='paused'?'继续飞行后更新预测':blockedFree?'预测待更新':'正在计算预测'};
  }
  for(const [key,label]of [['action','目标与行动'],...(reason?[['reason','决策依据']]:[]),...(future?[['projection','预测条件与记录']]:[])])out.details.push({key,label,rows:key==='action'&&['N2','N4','N5'].includes(m.id)?[{label:'行动',value:out.title},{label:'状态',value:out.action},...(future&&model.clock.active?[{label:'决策',value:model.clock.text}]:[])]:rows(ctx,key).map(x=>({label:x[0],value:text(x[1])}))});
  return out;
 }
 let runtime=null,current=null,context=null,lastPaint=0,mounted=false;
 function mount(win){
  if(mounted||!win.CockpitRuntime)return;mounted=true;runtime=win.CockpitRuntime;
  const doc=win.document,make=(tag,id,textValue)=>{const x=doc.createElement(tag);if(id)x.id=id;if(textValue)x.textContent=textValue;return x;};
  doc.body.classList.add('highfi-live');
  const boot=doc.getElementById('highfiBootStatus');if(boot)boot.hidden=true;
  const prompt=make('aside','highfiPrompt');prompt.setAttribute('role','status');prompt.setAttribute('aria-live','polite');
  const head=make('div');head.className='hf-alert-head';const icon=make('span',null,'!');icon.className='hf-warning-icon';icon.setAttribute('aria-hidden','true');const title=make('strong');title.className='hf-alert-title';const deadline=make('output','hfDecisionClock');head.append(icon,title,deadline);
  prompt.append(head,make('p','hfActionText'),make('p','hfDefaultRule'),make('div','hfTaskFlow'));doc.body.append(prompt);
  const details=make('details','hfInfoDetails');details.append(make('summary',null,'详情'),make('div','hfInfoContent'));prompt.append(details);details.addEventListener('toggle',()=>{refresh(true);runtime.note('explanation_details',{open:details.open,mode:context?.mode,node:context?.mission?.id||'FREE',version:context?.state?.planVersion||0});});
  const evidence=make('aside','highfiEvidence'),gauge=make('div','hfClearanceGauge');gauge.append(make('span'),make('span'));gauge.children[0].className='hf-gauge-fill';gauge.children[1].className='hf-gauge-limit';evidence.append(make('span','hfCheckState'),gauge,make('span','hfClearanceValue'));doc.querySelector('.map-wrap')?.append(evidence);
  const forecast=make('aside','highfiForecast');forecast.append(make('strong','hfEtaValue'),make('span','hfEtaTarget'),make('small','hfForecastLimit'));doc.body.append(forecast);doc.querySelector('.topbar .battery')?.append(make('small','hfEndBattery'));
  const ws=make('section','hfWorkspaceSummary'),wt=make('strong'),st=make('span'),wf=make('div');wt.className='hf-workspace-title';st.className='hf-workspace-state';wf.className='hf-workspace-flow';ws.append(wt,st,wf,make('div','hfWorkspaceCheck'),make('div','hfWorkspaceForecast'));doc.getElementById('freeMapWorkspacePanel')?.append(ws);
  const actions=make('nav','highfiActions');actions.setAttribute('aria-label','任务与决策操作');const original=doc.getElementById('decisionPanel');if(original)actions.append(original);doc.body.append(actions);
  const manual=make('button','hfTakeManual','人工接手'),edit=make('button','hfEditRoute','修改航线');manual.type=edit.type='button';manual.onclick=()=>runtime.takeManual();edit.onclick=()=>{const b=doc.getElementById('modify');if(b&&!b.disabled&&!b.hidden)b.click();else if(runtime.read().state.freeFlight)doc.getElementById('toggleFreeDestination').click();else runtime.openEditor();};
  const steering=doc.querySelector('.map-steering .direction-actions');if(steering)steering.prepend(manual,edit);
  const gps=make('span','hfGpsStatus','待命（GPS）');doc.querySelector('.brand')?.after(gps);
  const editor=doc.getElementById('editor');if(editor)editor.prepend(make('p','hfEditorClock'),make('p','hfEditorSummary'));
  setupCamera(win,make);
  setupRouteGuidance(win,make);
  win.addEventListener('resize',()=>refresh(true));win.addEventListener('world-ready',()=>refresh(true));doc.addEventListener('click',()=>setTimeout(()=>refresh(true),0));
  win.HighfiVisual?.mount(doc);setInterval(()=>refresh(),80);refresh(true);
 }
 function setText(el,value){if(el&&el.textContent!==value)el.textContent=value;}
 function refresh(force=false){
  if(!runtime||typeof document==='undefined')return;const now=performance.now();if(!force&&now-lastPaint<70)return;lastPaint=now;context=runtime.read();current=describe(context);
  const doc=document,s=context.state,m=context.mission,prompt=doc.getElementById('highfiPrompt');if(!prompt)return;
  doc.body.dataset.hfPhase=current.phase;doc.body.dataset.hfNode=current.node||'none';doc.body.dataset.hfCandidate=current.showCandidate?'true':'false';
  const visual=compact(context,current);const legacy=doc.querySelector('.copilot');if(legacy){legacy.setAttribute('aria-hidden','true');legacy.inert=true;}
  const steering=doc.querySelector('.map-steering');if(steering){const height=Math.ceil(steering.getBoundingClientRect().height)+'px';if(doc.body.style.getPropertyValue('--hf-steering-height')!==height)doc.body.style.setProperty('--hf-steering-height',height);}
  prompt.hidden=s.status==='editing'||!!s.freeMapWorkspace;prompt.dataset.phase=current.phase;prompt.dataset.tone=current.warning?'warning':'normal';prompt.dataset.node=current.node||'none';
  setText(prompt.querySelector('.hf-alert-title'),visual.title);setText(doc.getElementById('hfActionText'),visual.action);
  const deadline=doc.getElementById('hfDecisionClock');deadline.hidden=!current.clock.active;setText(deadline,current.clock.text);deadline.setAttribute('aria-label',current.clock.active?'决策倒计时'+current.clock.seconds+'秒':'无待决策倒计时');
  const rule=doc.getElementById('hfDefaultRule');rule.hidden=!current.clock.active;setText(rule,m?.id==='N4'?'未操作将由AI避让':m?.id==='N2'?'未操作将自动改道':'未操作将由AI接手');
  paintVisual(doc,visual,context);
  const ec=doc.getElementById('hfEditorClock');if(ec){ec.hidden=s.status!=='editing'||!current.clock.active;setText(ec,current.clock.text+' · 未提交将由AI'+(m?.id==='N4'?'避让':m?.id==='N2'?'改道':'接手'));}
  const es=doc.getElementById('hfEditorSummary');if(es){es.hidden=s.status!=='editing';const c=visual.check,f=visual.forecast,lines=[visual.action];if(c)lines.push(finite(c.minimum)&&finite(c.threshold)?'采样净距 '+fmt(c.minimum)+'m '+(c.minimum>=c.threshold?'≥':'<')+' '+fmt(c.threshold)+'m':c.label);if(f)lines.push(f.eta?'若执行：'+f.eta+'至'+f.target+(f.endBattery!==null?' · 余电'+fmt(f.endBattery)+'%':''):f.status);setText(es,lines.filter(Boolean).join('\n'));}
  const gps=doc.getElementById('hfGpsStatus');setText(gps,s.landed?'已着陆（GPS）':s.status==='collision'?'飞行停止':s.landing?'降落中（GPS）':s.status==='manual'?'手动飞行（GPS）':s.status==='review'&&s.taskStarted?'悬停（GPS）':['running','photo','editing','waiting','inspecting','holding'].includes(s.status)?'飞行中（GPS）':s.status==='paused'?'已暂停（GPS）':'待命（GPS）');
  const flow=doc.getElementById('hfTaskFlow');paintFlow(doc,flow,visual.flow);flow.hidden=!visual.flow.length;
  syncRoutes(doc,context,current);
  const a=doc.getElementById('highfiActions'),panel=doc.getElementById('decisionPanel'),workspace=doc.getElementById('freeMapWorkspacePanel');
  if(s.freeMapWorkspace&&workspace&&panel?.parentElement!==workspace)workspace.append(panel);else if(!s.freeMapWorkspace&&panel?.parentElement!==a)a.append(panel);
  const activeDecision=current.clock.active||['choice','blocked','planning'].includes(current.phase),showActions=visual.confirmVisible||activeDecision||s.status==='photo';
  if(panel)panel.hidden=!showActions;a.hidden=!!prompt.hidden||!showActions;
  for(const id of ['hfTakeManual','hfEditRoute']){const b=doc.getElementById(id);if(b)b.disabled=terminal(s)||!m&&!s.freeFlight;}
  // Action labels stay owned by the event runtime, avoiding competing refreshes.
  winVisual(doc,visual,context,current);
 }
 function paintFlow(doc,node,items){
  if(!node)return;const signature=JSON.stringify(items);if(node.dataset.signature===signature)return;node.dataset.signature=signature;node.replaceChildren();
  items.forEach((item,index)=>{if(index){const arrow=doc.createElement('span');arrow.className='hf-flow-arrow';arrow.textContent='→';arrow.setAttribute('aria-hidden','true');node.append(arrow);}const stop=doc.createElement('span');stop.className='hf-flow-stop';stop.dataset.state=item.state||'pending';stop.dataset.freeViaId=item.id;stop.classList.toggle('hf-flow-updated',!!item.highlight);const dot=doc.createElement('b');dot.textContent=({done:'✓',current:'●',pending:'○',cancelled:'×'})[item.state]||'○';const label=doc.createElement('span');label.textContent=item.label+(item.tag?'〔'+item.tag+'〕':'');stop.append(dot,label);node.append(stop);});
 }
 function paintVisual(doc,visual,ctx){
  const s=ctx.state||{},check=visual.check,f=visual.forecast,ws=doc.getElementById('hfWorkspaceSummary'),workspace=!!s.freeMapWorkspace;
  if(ws){ws.hidden=!workspace;const form=doc.getElementById('freeDestinationForm');if(workspace&&form.parentElement===ws.parentElement&&form.nextElementSibling!==ws)form.after(ws);setText(ws.querySelector('.hf-workspace-title'),visual.title);setText(ws.querySelector('.hf-workspace-state'),visual.action);paintFlow(doc,ws.querySelector('.hf-workspace-flow'),visual.flow);}
  const badge=doc.getElementById('highfiEvidence'),wc=doc.getElementById('hfWorkspaceCheck');badge.hidden=!check||ctx.mission?.id==='N2'&&!workspace;if(wc)wc.hidden=!check;
  if(check){const label=(check.interpret===false?'':check.state==='ready'?'✓ ':check.state==='blocked'?'! ':'◌ ')+(check.reason||check.label),value=finite(check.minimum)&&finite(check.threshold)?'最小间隔 '+fmt(check.minimum)+'m'+(check.interpret===false?'｜参考 ':' ≥ ')+fmt(check.threshold)+'m':check.label;
   badge.dataset.state=check.state;setText(doc.getElementById('hfCheckState'),check.scope+' · '+label);setText(doc.getElementById('hfClearanceValue'),value.replace(' ≥ ',check.minimum<check.threshold?' < ':' ≥ '));
   const gauge=doc.getElementById('hfClearanceGauge');gauge.hidden=!finite(check.minimum)||!finite(check.threshold);if(!gauge.hidden){const max=Math.max(check.minimum,check.threshold)*1.2;gauge.style.setProperty('--hf-gauge-value',Math.min(100,check.minimum/max*100)+'%');gauge.style.setProperty('--hf-gauge-threshold',check.threshold/max*100+'%');}
   setText(wc,check.scope+' · '+label+'\n'+value.replace(' ≥ ',check.minimum<check.threshold?' < ':' ≥ '));
  }
  const forecast=doc.getElementById('highfiForecast'),end=doc.getElementById('hfEndBattery'),wf=doc.getElementById('hfWorkspaceForecast');forecast.hidden=!f;if(wf)wf.hidden=!f;end.hidden=!f||f.endBattery===null;
  if(f){setText(doc.getElementById('hfEtaValue'),f.eta||f.status);setText(doc.getElementById('hfEtaTarget'),f.eta?(f.target==='最近接近'?'后最近接近':f.landing?'完成 '+f.target:'抵达 '+f.target):'');setText(doc.getElementById('hfForecastLimit'),[f.secondary,f.condition].filter(Boolean).join(' · '));setText(end,f.endBattery===null?'':(f.landing?'着陆预计 ':'终点预计 ')+fmt(f.taskEndBattery??f.endBattery)+'%');
   setText(wf,(f.eta?'约'+f.eta+'至'+f.target+(f.endBattery!==null?' · 余电'+fmt(f.endBattery)+'%':''):f.status)+'\n'+f.condition);
  }
  const details=doc.getElementById('hfInfoDetails');details.hidden=!visual.details.some(x=>x.rows.length);if(workspace){if(details.parentElement!==ws)ws.append(details);}else if(details.parentElement!==doc.getElementById('highfiPrompt'))doc.getElementById('highfiPrompt').append(details);
  const signature=JSON.stringify(visual.details);if(details.dataset.content!==signature){details.dataset.content=signature;const body=doc.getElementById('hfInfoContent');body.replaceChildren(...visual.details.filter(x=>x.rows.length).map(group=>{const section=doc.createElement('section'),h=doc.createElement('strong');h.textContent=group.label;section.append(h);group.rows.forEach(row=>{const p=doc.createElement('p');p.textContent=row.label+'：'+row.value;section.append(p);});return section;}));}
 }
 function navigationCue(ctx,model=describe(ctx),geometry){
  const s=ctx.state||{},m=ctx.mission||{},p=ctx.position;
  if(!['N2','N4'].includes(m.id)||terminal(s)||model.phase!=='choice'||!geometry?.direction||!describe({...ctx,mode:'l12'}).showCandidate||!p)return null;
  if(m.id==='N2'&&(s.noFlyDecision?.status!=='active'||m.n2Plan?.check?.valid!==true)||m.id==='N4'&&(s.n4Decision?.status!=='active'||ctx.live?.check?.valid!==true))return null;
  const heading=finite(s.displayHeading)?s.displayHeading:finite(p.heading)?p.heading:s.heading;
  const cue=geometry.direction({original:tailRoute({...ctx,draft:null}),candidate:m.candidateRoute,position:[p.x,p.y],heading});
  // L1 receives only the action direction, without withheld route coordinates.
  return cue?{direction:cue.direction,label:'建议'+cue.label}:null;
 }
 function n4AcceptLabel(ctx={},geometry){
  const s=ctx.state||{},live=ctx.live||{};if(ctx.mission?.id!=='N4'||!finite(s.planVersion)||!finite(live.version)||s.planVersion!==live.version||!finite(s.simTime)||!finite(live.simTime))return null;
  const age=s.simTime-live.simTime,rate=finite(s.simRate)&&s.simRate>0?s.simRate:1;if(age<-.02||age>Math.max(1,rate))return null;
  const cue=navigationCue({...ctx,mode:'l12'},undefined,geometry);
  return cue?({left:'接受AI向左避让',right:'接受AI向右避让',ahead:'接受AI向前避让',back:'接受AI向后避让'})[cue.direction]||null:null;
 }
 function winVisual(doc,visual,ctx,model){if(typeof window!=='undefined'){window.HighfiVisual?.paint(doc,{...visual,spatialForecast:!!sceneFor(ctx,model)?.conflictForecast&&doc.body.dataset.hfSpatialForecastVisible==='both'},ctx,model);const cue=navigationCue(ctx,model,window.RouteComparisonPlan),old=doc.getElementById('hfRouteComparison');if(old)old.hidden=true;if(window.HighfiVisual?.paintDirection)window.HighfiVisual.paintDirection(doc,cue);else if(cue){const action=doc.getElementById('hfActionText');setText(action,cue.label);if(action)action.hidden=false;}}}
 function findKind(v,kind){if(!v||typeof v!=='object')return null;if(v.kind===kind)return v;for(const q of Array.isArray(v)?v:Object.values(v)){const hit=findKind(q,kind);if(hit)return hit;}return null;}
 function syncRoutes(doc,ctx,model){
  const s=ctx.state,m=ctx.mission;if(!m)return;const editing=s.status==='editing',pending=['choice','planning','editing'].includes(model.phase),hide=pending&&!editing&&!model.showCandidate;
  const suggested=doc.getElementById('suggestedRoute'),candidatePoints=(suggested?.getAttribute('points')||'').trim(),activePoints=(doc.getElementById('activeRoute')?.getAttribute('points')||'').trim(),suppressCandidate=hide||!editing&&s.status==='review'&&!!candidatePoints&&candidatePoints===activePoints;
  if(suggested)suggested.classList.toggle('hf-hidden-candidate',suppressCandidate);
  // This is the configured later task itinerary, never the unconfirmed detour.
  doc.getElementById('remainingRoute')?.classList.remove('hf-hidden-candidate');
  const points=doc.getElementById('waypoints');if(points)points.classList.toggle('hf-hidden-candidate',hide&&['N2','N4'].includes(m.id));
  const affected=doc.getElementById('hfMapAffectedRoute');if(affected){
   const zone=m.id==='N2'&&(s.noFlyVisible||s.noFlyDetected)&&ctx.mode!=='l1'&&!editing?m.hazard:null,route=m.n2Plan?.original||m.interruptedRoute||m.initialRoute||s.route||[],segments=[];
   if(zone&&[zone.x,zone.y,zone.r].every(finite))for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,((zone.x-a[0])*dx+(zone.y-a[1])*dy)/d)):0;if(Math.hypot(a[0]+t*dx-zone.x,a[1]+t*dy-zone.y)<zone.r+(zone.margin||0))segments.push([a,b]);}
   const signature=JSON.stringify(segments);if(affected.dataset.signature!==signature){affected.dataset.signature=signature;affected.replaceChildren(...segments.map(segment=>{const line=doc.createElementNS('http://www.w3.org/2000/svg','polyline');line.setAttribute('class','hf-map-restricted-segment');line.setAttribute('points',segment.map(p=>p.join(',')).join(' '));return line;}));}
  }
  const distance=doc.getElementById('trafficReadout');if(distance&&m.id==='N4')distance.classList.toggle('hf-hide-distance',ctx.mode==='l1');
  if(m.id==='N4'&&ctx.mode==='l1')for(const n of doc.querySelectorAll('[data-traffic-label],#trafficMapLabel,.traffic-target-label strong,.traffic-target-edge-copy strong'))if(/\d|距离|间隔/.test(n.textContent))setText(n,'移动飞行物');
  const rerouted=m.id==='N2'&&(s.flightEvent?.phase==='executing'||!!s.noFlyBypassComplete)||m.id==='N4'&&!!(s.n4Action||s.n4Execution)||m.id==='N5'&&s.resourceDetected&&s.flightEvent?.phase==='executing';
  doc.body.dataset.hfRerouted=rerouted?'true':'false';
  const legend=doc.querySelector('.route-legend');if(legend){
   const comparison=model.phase==='choice'&&model.showCandidate&&ctx.mode!=='l1';
   const items=[{kind:rerouted?'rerouted':'executing',text:comparison?'原航线':s.status==='review'?'待确认航线':rerouted?'执行绕行':'执行航线'}];
   if(!suppressCandidate&&candidatePoints)items.push({kind:'candidate',text:editing?'编辑航线':pending?'建议路线':'待确认航线'});
   items.push({kind:'flown',text:'已飞轨迹'});
   const signature=JSON.stringify(items);if(legend.dataset.hfKey!==signature){legend.dataset.hfKey=signature;legend.replaceChildren(...items.map(item=>{const row=doc.createElement('span'),swatch=doc.createElement('i');row.className='hf-route-key';swatch.dataset.routeKind=item.kind;swatch.setAttribute('aria-hidden','true');row.append(swatch,doc.createTextNode(item.text));return row;}));}
  }
 }
 function setupRouteGuidance(win,make){
  const doc=win.document,active=doc.getElementById('activeRoute'),suggested=doc.getElementById('suggestedRoute');
  if(active&&suggested&&active.parentNode===suggested.parentNode){const layer=doc.createElementNS('http://www.w3.org/2000/svg','g');layer.id='hfMapAffectedRoute';layer.setAttribute('aria-label','原航线受禁飞区影响的航段');suggested.parentNode.insertBefore(layer,suggested);}
  const style=make('style','hf-route-guidance-styles');style.textContent=`
  body.highfi-live #activeRoute{stroke:#ffce83;stroke-width:3;stroke-dasharray:none;vector-effect:non-scaling-stroke;filter:drop-shadow(0 1px 1px #14282e);}
  body.highfi-live[data-hf-rerouted="true"] #activeRoute{stroke:#72e2ef;}
  body.highfi-live #suggestedRoute{stroke:#72e2ef;stroke-width:3;stroke-dasharray:7 5;vector-effect:non-scaling-stroke;filter:drop-shadow(0 1px 1px #14282e);}
  body.highfi-live #originalRoute{stroke:#ffce83;opacity:.45;vector-effect:non-scaling-stroke;}
  body.highfi-live #flownRoute{stroke:#71a9df;stroke-width:2;vector-effect:non-scaling-stroke;}
  body.highfi-live .hf-map-restricted-segment{fill:none;stroke:#ef7777;stroke-width:4;vector-effect:non-scaling-stroke;pointer-events:none;}
  body.highfi-live .route-legend{gap:7px;flex-wrap:wrap;align-items:center;}
  body.highfi-live .hf-route-key{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}
  body.highfi-live .hf-route-key i{display:inline-block;width:17px;height:0;border-top:3px solid #ffce83;}
  body.highfi-live .hf-route-key i:is([data-route-kind="candidate"],[data-route-kind="rerouted"]){border-top-color:#72e2ef;}
  body.highfi-live .hf-route-key i[data-route-kind="candidate"]{border-top-style:dashed;}
  body.highfi-live .hf-route-key i[data-route-kind="flown"]{border-top-color:#71a9df;border-top-width:2px;}
  `;win.document.head.append(style);
 }
 function readyForDecision(){
  if(!runtime)return false;refresh(true);const p=document.getElementById('highfiPrompt'),accept=document.getElementById('accept');return !!(p&&!p.hidden&&p.getBoundingClientRect().width>0&&current&&['choice','editing'].includes(current.phase)&&accept&&!accept.disabled&&!accept.hidden);
 }
 function snapshot(){return current?{...current,presentationVersion:'highfi-route-contrast-10',displayMode:context.mode,clock:{...current.clock},visual:compact(context,current)}:null;}
 function routeOverlay(){if(!context||!current)return null;const s=context.state,m=context.mission;if(!m)return null;const pending=['choice','planning','editing'].includes(current.phase);return {route:context.draft?.route||(pending?(current.showCandidate?m.candidateRoute:null):s.route),altitude:context.draft?.altitude??s.altitude,pending:pending&&!context.draft,progress:pending||context.draft?0:s.progress,visible:!terminal(s)};}
 function spatialClearance(ctx){
  const s=ctx.state||{},m=ctx.mission||{},reason=(ctx.mode||'l123')!=='l1';
  if(m.id==='N1'){const g=ctx.evidence?.leg?.geometry;return g?.status==='done'&&g.measurement?{...g.measurement,minimum:g.min,threshold:ctx.evidence.leg.threshold,interpret:reason}:null;}
  if(m.id!=='N2'||!reason||terminal(s)||s.status==='editing'||s.freeMapWorkspace||s.noFlyPlanning||s.noFlyPlanError||['rejected','blocked'].includes(s.noFlyDecision?.status))return null;
  const c=ctx.live?.spatialCheck,valid=p=>p&&[p.x,p.y,p.altitude].every(finite);
  if(!c?.valid||!finite(c.min)||!finite(c.threshold)||!valid(c.measurement?.from)||!valid(c.measurement?.to)||!valid(c.samplePosition)||!finite(c.altitude)||Math.abs(c.altitude-s.altitude)>.01)return null;
  const pending=['detected','proposal','rejected'].includes(s.flightEvent?.phase),route=pending?m.candidateRoute:tailRoute(ctx);
  if(!Array.isArray(route)||route.length<2||!Array.isArray(c.route)||c.route.length<route.length)return null;
  const distance=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/d)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);},offset=c.route.length-route.length;
  if(!route.slice(1).every((p,i)=>Math.hypot(p[0]-c.route[offset+i+1][0],p[1]-c.route[offset+i+1][1])<.02)||distance(route[0],c.route[offset],c.route[offset+1])>=.02||!route.slice(1).some((p,i)=>distance([c.samplePosition.x,c.samplePosition.y],route[i],p)<.02))return null;
  const a=c.measurement.from,b=c.measurement.to;if(Math.abs(Math.hypot(a.x-b.x,a.y-b.y,a.altitude-b.altitude)-c.min)>.02)return null;
  return {...c.measurement,minimum:c.min,threshold:c.threshold,interpret:true,surface:c.surface||null,entityId:c.entityId,entityType:c.entityType,entityName:c.entityName,scope:'剩余航线采样',routeSegment:Number.isInteger(c.routeSegment)?Math.max(1,c.routeSegment-offset):null,checkedAt:c.checkedAt,planVersion:s.planVersion||0,samplePosition:c.samplePosition};
 }
 function sceneOverlay(){return context&&current?{...sceneFor(context,current),actionCue:navigationCue(context,current,typeof window!=='undefined'?window.RouteComparisonPlan:null)}:null;}
 // Spatial predictions must remain one same-epoch result. This view validates
 // supplied facts; it never invents a crossing point or extrapolates motion.
 function n4SpatialPrediction(ctx,prediction,source){
  const s=ctx.state||{},l=ctx.live||{},point=p=>p&&[p.x,p.y,p.altitude].every(finite),age=s.simTime-l.simTime;
  if(l.version!==(s.planVersion||0)||!finite(l.simTime)||l.simTime<0||!finite(s.simTime)||age<-.02||age>Math.max(1,Number(s.simRate)||1)||!point(prediction?.own)||!point(prediction?.target)||![prediction.seconds,prediction.distance,prediction.threshold].every(finite)||prediction.seconds<0||prediction.distance<0||prediction.threshold<=0)return null;
  const gap=Math.hypot(prediction.own.x-prediction.target.x,prediction.own.y-prediction.target.y,prediction.own.altitude-prediction.target.altitude),conflict=prediction.distance<prediction.threshold;
  if(Math.abs(gap-prediction.distance)>Math.max(1e-6,gap*1e-6)||typeof prediction.conflict==='boolean'&&prediction.conflict!==conflict)return null;
  return {own:{...prediction.own},target:{...prediction.target},seconds:prediction.seconds,distance:prediction.distance,threshold:prediction.threshold,conflict,checkedAt:l.simTime,source};
 }
 function sceneFor(ctx,model=describe(ctx)){
  const s=ctx.state||{},m=ctx.mission;if(!m)return null;const current=model,mode=ctx.mode||'l123',altitude=ctx.draft?.altitude??s.altitude,pending=['choice','planning','editing'].includes(current.phase),editing=s.status==='editing'||s.freeMapWorkspace,reason=mode!=='l1';
  let target=m.destination?.point?{point:m.destination.point,altitude,label:cleanName(m.destination.name),kind:'destination'}:null;
  if(m.id==='N1'&&ctx.photo)target={point:ctx.photo.target||ctx.photo.point,altitude:ctx.photo.target?ctx.photo.targetAltitude??altitude:altitude,label:ctx.photo.targetName||ctx.photo.shortName||ctx.photo.name,kind:'photo'};
  if(m.id==='N4'&&(mode==='l1'||pending))target=null;
  if(m.id==='N5'&&target)target={...target,kind:'landing',altitude:m.landingTargetAltitude??0,label:'E · 指定降落点'};
  const compare=reason&&current.showCandidate&&current.phase==='choice'&&!editing;
  const zone=m.id==='N2'&&(s.noFlyVisible||s.noFlyDetected)?m.hazard:null,candidateRoute=compare?m.candidateRoute:null,actualRoute=tailRoute({...ctx,draft:null}),executingRoute=compare?actualRoute:[],original=ctx.evidence?.original;
  const originalRoute=original?.route||m.n2Plan?.original||m.interruptedRoute||m.initialRoute||s.route||[],affectedSegments=[];
  if(compare&&zone)for(let i=1;i<originalRoute.length;i++){const a=originalRoute[i-1],b=originalRoute[i],dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,((zone.x-a[0])*dx+(zone.y-a[1])*dy)/d)):0;if(Math.hypot(a[0]+t*dx-zone.x,a[1]+t*dy-zone.y)<zone.r+(zone.margin||0))affectedSegments.push([a,b]);}
  let forecastAnchor=target&&{point:target.point,altitude:target.altitude};
  if(m.id==='N1'&&ctx.photoForecast?.point){const next=m.photoCheckpoints?.find(t=>t.id===ctx.photoForecast.target);forecastAnchor={point:next?.target||ctx.photoForecast.point,altitude:next?.target?next.targetAltitude??altitude:altitude};}
  if(m.id==='N4'&&(s.n4Detected||s.conflictAlert)&&s.traffic){const t=s.traffic,x=finite(t.x)&&finite(t.vx)&&finite(t.time)?t.x+t.vx*t.time:null,y=finite(t.y)&&finite(t.vy)&&finite(t.time)?t.y+t.vy*t.time:null;forecastAnchor=finite(x)&&finite(y)?{point:[x,y],altitude:t.altitude??altitude}:null;}
  const clearance=spatialClearance(ctx);
  const executing=current.phase==='executing'||s.flightEvent?.phase==='executing';
  const futureAllowed=m.id==='N4'&&mode==='l123'&&!s.n4Planning&&!editing&&!terminal(s)&&['running','holding'].includes(s.status),dynamicForecast=futureAllowed&&(compare||executing||s.n4AvoidanceComplete)?n4SpatialPrediction(ctx,ctx.live?.selected,'selected'):null;
  const originalForecast=futureAllowed&&compare&&s.n4Decision?.status==='active'?n4SpatialPrediction(ctx,ctx.live?.original,'original'):null,conflictForecast=originalForecast?.conflict?originalForecast:null;
  return {node:m.id,mode,phase:current.phase,altitude,target,forecastAnchor,clearance,zone,dynamicForecast,conflictForecast,comparisonActive:compare,executingRoute,candidateRoute,overviewRoutes:[actualRoute,...(candidateRoute?[candidateRoute]:[])],navigationMarks:compare?navigationMarks(ctx,current):executing?navigationMarks(ctx,{...current,showCandidate:false}):[],originalRoute:[],rerouted:m.id==='N2'&&(s.flightEvent?.phase==='executing'||!!s.noFlyBypassComplete)||m.id==='N4'&&!!(s.n4Action||s.n4Execution)||m.id==='N5'&&s.resourceDetected&&s.flightEvent?.phase==='executing',waypoints:compare&&candidateRoute?detourStops(m).filter(x=>!m.destination?.point||Math.hypot(x.point[0]-m.destination.point[0],x.point[1]-m.destination.point[1])>.5).map(x=>({...x,altitude})):[],affectedRoute:affectedSegments[0]||[],affectedSegments,pending,visible:!editing&&!terminal(s)};
 }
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
 return {describe,compact,clock,mount,refresh,readyForDecision,snapshot,routeOverlay,sceneOverlay,sceneFor,spatialClearance,navigationMarks,navigationCue,n4AcceptLabel};
});
