'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('./dist/core.js'),N2Decision=require('./dist/n2-decision.js'),UI=require('./dist/highfi-live.js');
const route=[[100,100],[160,100],[160,150]],state={status:'running',noFlyVisible:true,altitude:60,speed:12,battery:82,simTime:10,planVersion:2,route,progress:0,flightEvent:{phase:'proposal'}};
const mission={id:'N2',battery:82,n2Options:{buildingClearance:5},candidateRoute:route};
const query=p=>{const distance=10+Math.abs(p.x-130)+(p.y-100);return {distance,label:'建筑',entityId:'mesh-test',entityType:'building',entityName:'fixture-building',measurement:{from:{x:p.x,y:p.y+1.5,altitude:p.z},to:{x:p.x,y:p.y+1.5+distance,altitude:p.z}},surface:{vertices:[{x:p.x-5,y:p.y+1.5+distance,altitude:55},{x:p.x+5,y:p.y+1.5+distance,altitude:55},{x:p.x,y:p.y+1.5+distance,altitude:65}],entityType:'building'}};};
const context={C,N2Decision,state,mission,performance,setTimeout,Date,window:{worldReady:true,worldPointClearance:query,worldCollision:()=>null}};
vm.createContext(context);vm.runInContext(fs.readFileSync('dist/n2-runtime-highfi.js','utf8'),context);
const clone=v=>JSON.parse(JSON.stringify(v));
(async()=>{
 const check=clone(await context.n2Check(route,60,12));
 assert.equal(check.valid,true);assert.equal(check.min,10);assert.equal(check.threshold,5);assert.equal(check.samplePosition.x,130);assert.equal(check.routeSegment,1);assert.equal(check.entityId,'mesh-test');
 assert.equal(check.measurement.from.x,130);assert.equal(check.measurement.to.y,111.5);assert.equal(check.surface.vertices.length,3);
 assert.equal(Math.hypot(check.measurement.from.x-check.measurement.to.x,check.measurement.from.y-check.measurement.to.y),check.min);
 const ctx={mode:'l12',state:{...clone(state)},mission:{...clone(mission)},live:{spatialCheck:check},position:{x:100,y:100}};
 assert.equal(UI.spatialClearance(ctx).minimum,10);
 for(const mode of ['l1','l12','l123'])assert.equal(!!UI.spatialClearance({...ctx,mode}),mode!=='l1');
 // Trimming the old start is valid until the measured sample itself is passed.
 ctx.mission.candidateRoute=[[120,100],...route.slice(1)];assert.equal(UI.spatialClearance(ctx).entityId,'mesh-test');
 ctx.mission.candidateRoute=[[140,100],...route.slice(1)];assert.equal(UI.spatialClearance(ctx),null,'passed minimum cannot be drawn as an upcoming clearance');
 assert.equal(context.n2SpatialRouteCovered(ctx.mission.candidateRoute,check),false);
 ctx.mission.candidateRoute=[[120,100],[155,110],[160,150]];assert.equal(UI.spatialClearance(ctx),null,'edited geometry cannot inherit the old measurement');
 ctx.mission.candidateRoute=route;
 for(const field of ['measurement','samplePosition']){const invalid=clone(check);delete invalid[field];assert.equal(UI.spatialClearance({...ctx,live:{spatialCheck:invalid}}),null);}
 const mismatched=clone(check);mismatched.min=24.1;assert.equal(UI.spatialClearance({...ctx,live:{spatialCheck:mismatched}}),null,'displayed value must match actual endpoint distance');
 for(const status of ['editing','complete','collision'])assert.equal(UI.spatialClearance({...ctx,state:{...ctx.state,status}}),null);
 for(const status of ['rejected','blocked'])assert.equal(UI.spatialClearance({...ctx,state:{...ctx.state,noFlyDecision:{status}}}),null);
 for(const flag of ['noFlyPlanning','noFlyPlanError','freeMapWorkspace'])assert.equal(UI.spatialClearance({...ctx,state:{...ctx.state,[flag]:true}}),null);
 // An actual new minimum lacking endpoints must erase the earlier face identity.
 context.window.worldPointClearance=p=>p.x===130?{distance:1,label:'树冠'}:{...query(p),distance:20};
 const missing=clone(await context.n2Check(route,60,12));assert.equal(missing.min,1);assert.equal(missing.measurement,null);assert.equal(missing.surface,null);assert.equal(missing.valid,false);
 context.window.worldPointClearance=query;mission.n2Plan={check};state.noFlyDecision={status:'active',deadline:123456,startedAt:108456};
 mission.candidateRoute=[[140,100],...route.slice(1)];assert.equal(context.n2SpatialCheck(mission.candidateRoute),null);const job=state.n2SpatialEvidence;
 for(let i=0;i<30&&job.pending;i++)await new Promise(r=>setTimeout(r,0));
 assert.equal(job.pending,false);assert.equal(job.check.valid,true);assert.equal(job.check.samplePosition.x,140);assert.equal(state.noFlyDecision.deadline,123456);assert.equal(state.noFlyDecision.startedAt,108456);assert.equal(state.planVersion,2);
 console.log('PASS N2 true minimum identity/endpoints; L1/L2/L3 gating; moving-origin retention; passed/edited/invalid measurement suppression; asynchronous remaining-route recalculation preserves decision clock and plan version');
})().catch(e=>{console.error(e);process.exitCode=1;});
