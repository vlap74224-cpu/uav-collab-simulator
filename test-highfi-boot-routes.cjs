'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),UI=require('./dist/highfi-live');
// The actual browser entry must mount before DOMContentLoaded, which may wait
// on the world module's top-level model loading. No browser clock is recreated.
const source=fs.readFileSync('dist/highfi-live.js','utf8'),sentinel=Error('actual mount reached'),calls=[];
const doc={readyState:'loading',getElementById:()=>null,body:{classList:{add(c){calls.push(c);throw sentinel;}}},addEventListener(){throw Error('must not wait for model-dependent DOMContentLoaded');}};
const context={document:doc,window:{document:doc,CockpitRuntime:{}}};vm.createContext(context);assert.throws(()=>vm.runInContext(source,context),e=>e===sentinel);assert.deepEqual(calls,['highfi-live']);
let onReady;const missingDoc={readyState:'loading',body:{},getElementById:()=>({set textContent(v){calls.push(v);}}),addEventListener(type,fn){assert.equal(type,'DOMContentLoaded');onReady=fn;}},missing={document:missingDoc,window:{document:missingDoc}};vm.createContext(missing);vm.runInContext(source,missing);onReady();assert(calls.at(-1).includes('未能启动'),'missing runtime is explicit rather than silently exposing legacy UI');
const make=(id,mode='l123')=>({mode,state:{status:'running',route:[[0,0],[50,0],[50,80],[100,80]],progress:0,altitude:60,planVersion:3},mission:{id,destination:{name:'实际终点',point:[100,80]}},position:{x:10,y:0},live:{}});
for(const id of ['N1','N2','N4','N5','FREE']){
 const ctx=make(id),before=JSON.stringify(ctx),scene=UI.sceneFor(ctx);
 assert.deepEqual(scene.executingRoute,[],id+' normal main view has no continuous route');assert.equal(scene.candidateRoute,null);assert.deepEqual(scene.navigationMarks,[]);assert.deepEqual(scene.overviewRoutes[0][0],[10,0]);assert.equal(JSON.stringify(ctx),before);
 if(id==='N1')assert(scene.target,'N1 retains its actual goal marker');
}
for(const id of ['N2','N4','N5']){
 const ctx=make(id);ctx.mission.candidateRoute=[[10,0],[30,-50],[100,80]];
 if(id==='N2'){ctx.state.noFlyVisible=true;ctx.state.flightEvent={phase:'proposal'};ctx.mission.hazard={x:60,y:0,r:10};ctx.mission.n2Plan={check:{valid:true}};}
 if(id==='N4'){ctx.state.n4Detected=true;ctx.state.n4Decision={status:'active',deadlineSimTime:15};ctx.state.simTime=1;ctx.mission.n4Plan={};ctx.live={check:{valid:true},selected:{conflict:false}};}
 if(id==='N5'){ctx.state.resourceDetected=true;ctx.state.flightEvent={phase:'proposal'};}
 for(const mode of ['l1','l12','l123']){
  const before=JSON.stringify(ctx),scene=UI.sceneFor({...ctx,mode});assert.equal(scene.comparisonActive,mode!=='l1');
  assert.equal(scene.executingRoute.length>1,mode!=='l1');assert.equal(!!scene.candidateRoute,mode!=='l1');assert.equal(scene.overviewRoutes.length,mode==='l1'?1:2);assert.equal(JSON.stringify(ctx),before);
  const detail=UI.compact({...ctx,mode}, {...UI.describe({...ctx,mode}),clock:{active:true,seconds:10,text:'剩余10秒'}}).details;
  assert.equal(JSON.stringify(detail).includes('剩余10秒'),mode==='l123','expanded details follow the same numeric-time condition');
 }
 if(id==='N4'){ctx.state.n4Action='ai';ctx.state.n4Decision.status='resolved';}else ctx.state.flightEvent.phase='executing';
 const executing=UI.sceneFor(ctx);assert.equal(executing.comparisonActive,false);assert.deepEqual(executing.executingRoute,[]);assert.equal(executing.candidateRoute,null);assert(executing.navigationMarks.every(m=>m.source==='executing'));
 ctx.state.status='collision';assert.equal(UI.sceneFor(ctx).visible,false);
 assert.deepEqual(UI.compact(ctx).flow,[],id+' does not add a redundant text route strip');
}
const future=make('N4');future.state.n4Detected=true;future.state.n4Action='user';future.state.simTime=10;future.mission.n4Plan={};future.live={version:3,simTime:10,selected:{own:{x:40,y:0,altitude:60},target:{x:40,y:80,altitude:60},seconds:4,distance:80,threshold:40}};
for(const mode of ['l1','l12','l123']){const q=UI.sceneFor({...future,mode});assert.equal(!!q.dynamicForecast,mode==='l123');if(q.dynamicForecast){assert.deepEqual(q.dynamicForecast.own,future.live.selected.own);assert.deepEqual(q.dynamicForecast.target,future.live.selected.target);assert.equal(q.dynamicForecast.checkedAt,10);}}
assert.equal(UI.sceneFor({...future,live:{...future.live,version:2}}).dynamicForecast,null);assert.equal(UI.sceneFor({...future,state:{...future.state,n4Planning:true}}).dynamicForecast,null);assert.equal(UI.sceneFor({...future,live:{...future.live,selected:{...future.live.selected,own:null}}}).dynamicForecast,null);
console.log('PASS actual highfi mounts before model-dependent DOMContentLoaded; explicit boot failure; normal main view hides routes; L2+ decision comparison; execution next marks; same-snapshot N4 future pairs only in L3; map data and flight state preserved.');
