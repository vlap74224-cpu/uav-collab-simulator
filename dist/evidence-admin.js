(function(){
 'use strict';
 const d=window.UAVEvidenceData,$=id=>document.getElementById(id);
 const text=(tag,value)=>{const x=document.createElement(tag);x.textContent=value;return x;};
 const policyText={
  'feasible-first':'先检查通行与间隔要求，再比较可行候选路线的长度。',
  'current-state-recheck':'确认或到期执行时，以当时位置及目标运动状态重新检查。',
  'unsupported-is-unknown':'缺少计算或标定依据时保留未知，不补造预测值或成功概率。'
 };
 const parameterText={
  'energy.distanceRate':'每米飞行耗电','energy.hoverRate':'每秒悬停耗电',
  'n2.decisionSeconds':'N2默认决策时限','n2.planningSeconds':'N2规划时间预算','n2.maneuverSeconds':'N2机动时间预算',
  'n2.marginMeters':'N2空间裕度','n2.deceleration':'N2减速度','n2.acceleration':'N2加速度','n2.buildingClearance':'N2建筑间隔',
  'n4.decisionSeconds':'N4默认决策时限','n4.horizon':'N4预测范围','n4.threshold':'N4目标间隔要求',
  'n4.planningClearance':'N4规划间隔','n4.buildingClearance':'N4建筑间隔','n4.planningSeconds':'N4规划时间预算','n4.maneuverSeconds':'N4机动时间预算',
  'resource.reservePercent':'任务电量储备'
 };
 const units={'percentage-point/m':'个百分点/m','percentage-point/s':'个百分点/s','m/s2':'m/s²'};
 function download(name,value){
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function records(){
  try{
   const control=JSON.parse(localStorage.getItem('uav-record-control-v1')||'null');
   if(control&&control.phase!=='ready')return {rows:[],message:'记录正在清空或更新，请稍后再试。'};
   const payload=JSON.parse(localStorage.getItem('uav-collab-v1')||'null');
   if(control&&payload?.recordGeneration!==control.generation)return {rows:[],message:'当前浏览器没有此轮记录。'};
   return {rows:Array.isArray(payload?.records)?payload.records.filter(r=>r&&r.decisionEvidence):[],message:''};
  }catch{return {rows:[],message:'无法读取本浏览器记录，请检查浏览器存储设置。'};}
 }
 const number=(value,unit='')=>Number.isFinite(value)?value+unit:'未记录';
 function paintRecords(){
  const data=records();$('ledger').replaceChildren();
  $('ledgerStatus').textContent=data.message||(data.rows.length?'共 '+data.rows.length+' 条，仅预览最近 '+Math.min(20,data.rows.length)+' 条。':'暂无本浏览器决策依据记录。');
  for(const row of data.rows.slice(-20).reverse()){
   const e=row.decisionEvidence,input=e.inputs||{};
   $('ledger').append(text('li',[
    row.node||'未记录节点',row.type||e.kind||'未记录事件',
    '飞行时间 '+number(input.simTime??row.simTime,'s'),
    '倍率 '+number(input.rate??row.simRate,'×'),
    '来源 '+(input.source||row.operationSource||'未记录'),
    '规则 '+(e.version||'未记录')
   ].join(' · ')));
  }
 }
 $('recordDetails').addEventListener('toggle',()=>{
  if($('recordDetails').open)paintRecords();
  else{$('ledger').replaceChildren();$('ledgerStatus').textContent='尚未读取。';}
 });
 window.addEventListener('storage',event=>{
  if($('recordDetails').open&&(!event.key||['uav-collab-v1','uav-record-control-v1'].includes(event.key)))paintRecords();
 });
 $('records').onclick=()=>{
  const data=records();if(data.message){$('result').textContent=data.message;return;}
  download('uav-decision-evidence.json',{version:d?.version,ruleHash:d?.ruleHash,exportedAt:new Date().toISOString(),records:data.rows});
  $('result').textContent='已导出 '+data.rows.length+' 条决策依据记录，保留原有前后状态。';
 };
 if(!d){$('status').textContent='精简规则包未能加载，请刷新页面。';$('download').disabled=true;return;}
 $('status').textContent=d.version+' · 精简规则包 · 通用机型（未标定）';
 $('download').onclick=()=>download('uav-runtime-rules.json',d);
 for(const id of d.policyIds||[])$('policies').append(text('li',policyText[id]||id));
 let summary=null;
 $('verify').onclick=()=>{
  const r=summary?.review;if(!r){$('result').textContent='尚无离线核对结果。';return;}
  $('result').textContent=(r.passed?'离线核对通过':'离线核对未通过')+'：'+(r.checks?.length||0)+'个时刻的最近接近预测已与官方生成测试轨迹核对。此处显示已保存结果，不在页面重算；它不证明城市无人机间隔阈值或真实飞行安全。';
 };
 fetch('rules-summary.json?v=rules2',{cache:'no-cache'}).then(response=>{
  if(!response.ok)throw Error('summary');return response.json();
 }).then(data=>{
  if(data.ruleHash!==d.ruleHash)throw Error('version');summary=data;
  for(const p of data.parameters||[]){
   const row=document.createElement('tr');row.append(text('td',parameterText[p.id]||p.id),text('td',p.value+' '+(units[p.unit]||p.unit)),text('td',p.status==='research-assumption'?'研究参数 · 未标定':p.status||'未说明'));$('parameters').append(row);
  }
  for(const source of data.sources||[]){
   const row=document.createElement('tr'),cell=document.createElement('td');
   if(source.url){const a=text('a',source.title);a.href=source.url;a.target='_blank';a.rel='noopener';cell.append(a);}else cell.textContent=source.title;
   row.append(cell,text('td',source.scope||'未说明'));$('sources').append(row);
  }
  $('verify').disabled=!data.review;
 }).catch(()=>{$('status').textContent+='；参数依据摘要暂未加载，请刷新重试。';});
})();
