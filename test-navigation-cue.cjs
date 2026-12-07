'use strict';
const assert=require('node:assert/strict'),UI=require('./dist/highfi-live.js'),Geometry=require('./dist/route-comparison-plan.js');
const clone=x=>JSON.parse(JSON.stringify(x));let count=0;function test(name,fn){fn();count++;console.log('PASS '+name);}
function make(id='N4',mode='l1'){
 const state={status:'running',altitude:60,battery:81,speed:12,route:[[0,0],[0,-100],[0,-300]],progress:0,simTime:10,planVersion:1},mission={id,destination:{name:'实际终点',point:[0,-300]},candidateRoute:[[0,0],[40,-80],[40,-200],[0,-300]]};
 if(id==='N4'){state.n4Detected=true;state.conflictAlert=true;state.n4Decision={status:'active',startedAtSimTime:10,deadlineSimTime:25};mission.n4Plan={check:{valid:true}};}
 if(id==='N2'){state.noFlyVisible=true;state.noFlyDetected=true;state.noFlyDecision={status:'active',startedAt:1000,deadline:16000};state.flightEvent={phase:'proposal'};mission.n2Plan={check:{valid:true}};mission.hazard={x:0,y:-150,r:20};}
 return {mode,state,mission,position:{x:0,y:0,heading:0},live:{check:{valid:true,pending:false},selected:{conflict:false}}};
}
test('N2 and N4 expose only the same checked direction and short action in all SAT conditions',()=>{
 for(const id of ['N2','N4'])for(const mode of ['l1','l12','l123']){
  const ctx=make(id,mode),cue=UI.navigationCue(ctx,UI.describe(ctx),Geometry);assert.deepEqual(cue,{direction:'right',label:'建议向右避让'});assert.deepEqual(Object.keys(cue).sort(),['direction','label']);
  const scene=UI.sceneFor(ctx);assert.equal(scene.comparisonActive,mode!=='l1');if(mode==='l1'){assert.deepEqual(scene.executingRoute,[]);assert.equal(scene.candidateRoute,null);assert.equal(scene.waypoints.length,0);}
 }
});
test('the direction follows actual route departure, not the location or bearing of traffic',()=>{
 const ctx=make();ctx.state.traffic={x:-200,y:20,vx:10,vy:0,altitude:60};const right=UI.navigationCue(ctx,undefined,Geometry);assert.equal(right.direction,'right');ctx.state.traffic={x:200,y:-200,vx:-10,vy:0,altitude:60};assert.deepEqual(UI.navigationCue(ctx,undefined,Geometry),right);
 ctx.mission.candidateRoute=[[0,0],[-40,-80],[-40,-200],[0,-300]];assert.equal(UI.navigationCue(ctx,undefined,Geometry).direction,'left');
});
test('planning, unvalidated routes, unresolved checks and conflicts withdraw the cue',()=>{
 const variants=[
  ['N4',ctx=>{ctx.state.n4Planning=true;}],['N4',ctx=>{ctx.live.check.valid=false;}],['N4',ctx=>{ctx.live.check.pending=true;}],['N4',ctx=>{ctx.live.selected.conflict=true;}],['N4',ctx=>{delete ctx.live.check;}],['N4',ctx=>{delete ctx.mission.n4Plan;}],
  ['N2',ctx=>{ctx.state.noFlyPlanning=true;}],['N2',ctx=>{ctx.state.noFlyPlanError='尚未通过检查';}],['N2',ctx=>{ctx.mission.n2Plan.check.valid=false;}],['N2',ctx=>{delete ctx.mission.n2Plan.check;}],['N2',ctx=>{delete ctx.mission.n2Plan;}]
 ];
 for(const [id,change]of variants){const ctx=make(id);change(ctx);assert.equal(UI.navigationCue(ctx,undefined,Geometry),null,id+' '+String(change));}
});
test('a missing or resolved active decision does not revive a prior direction',()=>{
 for(const id of ['N2','N4'])for(const status of [null,'resolved','ended','manual']){
  const ctx=make(id),key=id==='N4'?'n4Decision':'noFlyDecision';if(status===null)delete ctx.state[key];else ctx.state[key].status=status;assert.equal(UI.navigationCue(ctx,undefined,Geometry),null,id+' '+status);
 }
});
test('editing, terminal, completed avoidance and actual execution withdraw initial choices',()=>{
 for(const id of ['N2','N4'])for(const status of ['editing','complete','collision']){const ctx=make(id);ctx.state.status=status;assert.equal(UI.navigationCue(ctx,undefined,Geometry),null,id+' '+status);}
 for(const id of ['N2','N4']){
  const ctx=make(id);if(id==='N4'){ctx.state.n4Action='ai';ctx.state.n4Decision.status='resolved';}else{ctx.state.flightEvent.phase='executing';ctx.state.noFlyDecision.status='resolved';}assert.equal(UI.navigationCue(ctx,undefined,Geometry),null,id+' execution');
  if(id==='N4'){delete ctx.state.n4Action;ctx.state.n4AvoidanceComplete=true;}else{ctx.state.flightEvent.phase='complete';ctx.state.noFlyBypassComplete=true;}assert.equal(UI.navigationCue(ctx,undefined,Geometry),null,id+' completed');
 }
});
test('unavailable data, unchanged paths and other task nodes never invent an avoidance arrow',()=>{
 const bad=[ctx=>{delete ctx.position;},ctx=>{delete ctx.position.heading;},ctx=>{ctx.mission.candidateRoute=null;},ctx=>{ctx.mission.candidateRoute=[[0,0],[NaN,20]];},ctx=>{ctx.mission.candidateRoute=clone(ctx.state.route);}];
 for(const change of bad){const ctx=make();change(ctx);assert.equal(UI.navigationCue(ctx,undefined,Geometry),null);}
 for(const id of ['N1','N5','FREE']){const ctx=make();ctx.mission.id=id;assert.equal(UI.navigationCue(ctx,undefined,Geometry),null);}
 assert.equal(UI.navigationCue(make(),undefined,null),null);
});
test('actual displayed heading and sampled heading are accepted without changing flight state',()=>{
 for(const id of ['N2','N4']){const ctx=make(id),before=JSON.stringify(ctx);ctx.state.displayHeading=2;assert(UI.navigationCue(ctx,undefined,Geometry));delete ctx.state.displayHeading;assert(UI.navigationCue(ctx,undefined,Geometry));assert.equal(JSON.stringify(ctx),before);}
});
console.log('PASS checked navigation direction: '+count+' checks; actual departure, minimal L1 payload, consistent SAT cue, active-ready gates, withheld stale data, immutable state.');
