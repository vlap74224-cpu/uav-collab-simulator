import {registerHooks,createRequire} from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';

registerHooks({resolve(s,c,next){if(s==='three')return{url:new URL('./dist/vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};return next(s,c);}});
const T=await import('./dist/vendor/three.module.min.js'),{MeshBVH}=await import('./dist/vendor/three-mesh-bvh.module.js');
const require=createRequire(import.meta.url),C=require('./dist/core.js'),Sequence=require('./dist/sequence.js'),N2Decision=require('./dist/n2-decision.js');
const colliders=[],vector=p=>new T.Vector3(p.x-450,p.z??p.altitude,p.y-330);
const plain=value=>JSON.parse(JSON.stringify(value));
const near=(a,b,tolerance=1e-6)=>Math.hypot(a[0]-b[0],a[1]-b[1])<tolerance;

// Read all 34 production GLB parts. Apply each node's world transform exactly
// as the production collision builder does; use the same primitive BVH data.
const files=JSON.parse(fs.readFileSync(new URL('./dist/assets/model-parts.json',import.meta.url),'utf8'));
for(const file of files){
 const bytes=fs.readFileSync(new URL('./dist/assets/'+file,import.meta.url)),jsonSize=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+jsonSize).toString()),bin=bytes.subarray(28+jsonSize);
 const accessor=id=>{const a=gltf.accessors[id],view=gltf.bufferViews[a.bufferView],Ctor={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array}[a.componentType],width={SCALAR:1,VEC3:3}[a.type],offset=(view.byteOffset||0)+(a.byteOffset||0);assert(!a.sparse&&!view.byteStride,'fixture supports the actual tightly packed production accessors');return new Ctor(bin.buffer,bin.byteOffset+offset,a.count*width);};
 function visit(index,parent){
  const node=gltf.nodes[index],local=new T.Matrix4();
  if(node.matrix)local.fromArray(node.matrix);else local.compose(new T.Vector3().fromArray(node.translation||[0,0,0]),new T.Quaternion().fromArray(node.rotation||[0,0,0,1]),new T.Vector3().fromArray(node.scale||[1,1,1]));
  const world=parent.clone().multiply(local);
  if(node.mesh!==undefined)for(const primitive of gltf.meshes[node.mesh].primitives){
   const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(accessor(primitive.attributes.POSITION),3));if(primitive.indices!==undefined)geometry.setIndex(new T.BufferAttribute(accessor(primitive.indices),1));geometry.applyMatrix4(world);geometry.computeBoundingBox();
   const name=node.name||gltf.meshes[node.mesh].name||'',label=name.includes('_tree_')?(name.includes('trunk')?'树干':'树冠'):name.includes('slope')?'缓坡':name.startsWith('source_1227')?'湖面（触水）':geometry.boundingBox.max.y>5?'建筑':'地面',entityType=label==='建筑'?'building':label==='树干'||label==='树冠'?'tree':label==='缓坡'?'slope':label==='湖面（触水）'?'water':'ground';
   colliders.push({bvh:new MeshBVH(geometry,{maxLeafTris:12}),box:geometry.boundingBox.clone(),label,entityId:'collider-'+colliders.length+'-'+name,entityName:name,entityType});
  }
  for(const child of node.children||[])visit(child,world);
 }
 for(const index of gltf.scenes[gltf.scene||0].nodes)visit(index,new T.Matrix4());
}
assert.equal(files.length,34);
const byId=new Map(colliders.map(c=>[c.entityId,c]));
console.log('Production world loaded:',files.length,'parts,',colliders.length,'collision meshes');

const worldSource=fs.readFileSync(new URL('./dist/lujiazui-world-highfi.js',import.meta.url),'utf8'),worldStart=worldSource.indexOf(' window.worldCollision='),worldEnd=worldSource.indexOf(' window.worldClearance=',worldStart);
assert(worldStart>=0&&worldEnd>worldStart);
const world={T,colliders,radius:1.5,vector,window:{worldReady:true}};vm.createContext(world);vm.runInContext(worldSource.slice(worldStart,worldEnd),world);
const cockpit=fs.readFileSync(new URL('./dist/cockpit-highfi.js',import.meta.url),'utf8'),planStart=cockpit.indexOf('async function planNoFlyRoutes('),planEnd=cockpit.indexOf('function revealNoFlyZone()',planStart);
assert(planStart>=0&&planEnd>planStart);
const mission=Sequence.make(1,Sequence.points[1].point,82),original=C.clone(mission.route),reveal=.12,zone=Sequence.n2DynamicNoFlyZone(original,reveal,()=>0);
mission.hazard=zone;
const o=N2Decision.config(mission.n2Options),entry=N2Decision.entryDistance(original,zone),anchorDistance=entry-12*o.maneuverSeconds-o.marginMeters,anchor=C.sample(original,anchorDistance/C.length(original));
const state={status:'running',noFlyVisible:true,progress:reveal,route:original,altitude:60,speed:12,battery:82,simTime:reveal*C.length(original)/12,planVersion:1,flightEvent:{phase:'proposal'},noFlyDecision:{status:'active',startedAt:1000,deadline:16000}};
const job={mission,route:original,altitude:60,speed:12},context={C,Sequence,N2Decision,mission,state,noFlyPlanJob:job,performance,setTimeout,Date,window:world.window};
vm.createContext(context);vm.runInContext(cockpit.slice(planStart,planEnd),context);vm.runInContext(fs.readFileSync(new URL('./dist/n2-runtime-highfi.js',import.meta.url),'utf8'),context);
const planningStarted=performance.now(),branches=await context.planNoFlyRoutes(job,zone,[anchor.x,anchor.y]);
assert(branches.length>0,'production planner must find a real-mesh detour');
const plan=mission.n2Plan={original,anchorDistance,branch:C.clone(branches[0])};
console.log('Production planner generated',branches.length,'detour(s) in',Math.round(performance.now()-planningStarted),'ms');

function verify(check,route){
 assert.equal(check.valid,true,check.errors.join('; '));assert(check.min>=o.buildingClearance);assert(check.measurement&&check.surface&&check.samplePosition);
 assert.deepEqual(plain(check.route),plain(route));
 assert.equal(check.entityId,check.surface.entityId);assert.equal(check.entityType,check.surface.entityType);
 assert.equal(check.label,check.surface.label);assert(byId.has(check.entityId),'returned ID resolves to the loaded collision mesh');
 const p=check.samplePosition,from=vector(check.measurement.from),to=vector(check.measurement.to),center=vector(p),surface=check.surface;
 assert.equal(p.altitude,60);assert(C.nearestPointOnRoute(route,[p.x,p.y]).distance<1e-7,'minimum sample lies on this checked route');
 assert(Math.abs(from.distanceTo(to)-check.min)<1e-7,'displayed gap equals the actual line endpoints');
 assert(Math.abs(center.distanceTo(from)-1.5)<1e-7,'line begins at the 1.5m body surface at the route sample');
 const a=route[check.routeSegment-1],b=route[check.routeSegment],count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3)),length=Math.hypot(b[0]-a[0],b[1]-a[1]),fraction=length?Math.hypot(p.x-a[0],p.y-a[1])/length:0;
 assert(Math.abs(fraction*count-Math.round(fraction*count))<1e-7,'minimum belongs to the actual <=3m sampling grid');
 const triangle=new T.Triangle(...surface.vertices.map(vector));assert(triangle.closestPointToPoint(to,new T.Vector3()).distanceTo(to)<1e-6,'wall endpoint lies on the returned actual facet');
 const collider=byId.get(check.entityId),geometry=collider.bvh.geometry,positions=geometry.getAttribute('position'),indices=geometry.index;
 for(let i=0;i<3;i++){const actual=new T.Vector3().fromBufferAttribute(positions,indices?indices.getX(surface.faceIndex*3+i):surface.faceIndex*3+i);assert(actual.distanceTo(vector(surface.vertices[i]))<1e-7,'highlight vertices are the same production collision triangle');}
 const fresh=world.window.worldPointClearance(p);assert.equal(check.min,fresh.distance);assert.equal(check.entityId,fresh.entityId);assert.deepEqual(plain(check.measurement),plain(fresh.measurement));
 // Independently enumerate the checking scope so a stale minimum or a later
 // sample accidentally overwriting the identity would be detected.
 let min=Infinity;for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3));assert.equal(world.window.worldCollision({x:a[0],y:a[1],z:60},{x:b[0],y:b[1],z:60}),null);assert(C.distanceToSegment([zone.x,zone.y],a,b)>=zone.r+zone.margin);for(let j=0;j<=count;j++){const t=j/count;min=Math.min(min,world.window.worldPointClearance({x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t,z:60}).distance);}}
 assert.equal(check.min,min,'evidence is the true minimum over the exact checked scope');
}
const checks=[];
for(const seconds of [0,5,15]){
 state.progress=reveal+12*seconds/C.length(original);state.simTime=reveal*C.length(original)/12+seconds;
 const actual=C.sample(original,state.progress),route=N2Decision.attach(plan,state.progress),check=await context.n2Check(route,60,12);verify(check,route);
 assert(near(route[0],[actual.x,actual.y]),'moving pending route starts at current aircraft position');
 if(seconds)assert(!near(route[0],N2Decision.attach(plan,reveal)[0]),'moving route never jumps back to the planning origin');
 mission.candidateRoute=route;checks.push({seconds,phase:'waiting',routeLength:C.length(route),min:check.min,entityId:check.entityId,start:route[0]});
 if(seconds===0)plan.check=check;
}
// Confirm at the moved 15s origin, then move along the selected route itself.
const executed=C.clone(mission.candidateRoute),executionOrigin=executed[0];
mission.n2ExecutionCheck=await context.n2Check(executed,60,12);state.route=executed;state.flightEvent.phase='executing';state.progress=0;state.noFlyDecision.status='resolved';const executionStarted=state.simTime;
for(const seconds of [5,15]){
 state.progress=12*seconds/C.length(executed);state.simTime=executionStarted+seconds;
 const actual=C.sample(executed,state.progress),route=N2Decision.cut(executed,12*seconds),check=await context.n2Check(route,60,12);verify(check,route);
 assert(near(route[0],[actual.x,actual.y]));assert(!near(route[0],executionOrigin),'execution scope moves forward without returning to the accepted route origin');
 let displayed=context.n2SpatialCheck(route);
 if(!displayed){const pending=state.n2SpatialEvidence;assert(pending?.pending,'uncovered route schedules a fresh production spatial check');for(let i=0;i<2000&&pending.pending;i++)await new Promise(resolve=>setTimeout(resolve,1));assert(!pending.pending,'asynchronous remaining-route check completes');displayed=context.n2SpatialCheck(route);}
 assert(displayed?.valid);assert(context.n2SpatialRouteCovered(route,displayed),'displayed evidence still covers current remaining route');
 assert(C.nearestPointOnRoute(route,[displayed.samplePosition.x,displayed.samplePosition.y]).distance<1e-7,'displayed sample is ahead on remaining route');
 assert.equal(state.noFlyDecision.startedAt,1000);assert.equal(state.noFlyDecision.deadline,16000);assert.equal(state.planVersion,1,'evidence refresh never changes plan version');
 checks.push({seconds,phase:'executing',routeLength:C.length(route),min:check.min,displayedMinimum:displayed.min,entityId:check.entityId,start:route[0]});
}
// Force the aircraft past the old minimum while still en route. The old
// facade must disappear until the production asynchronous check has a valid
// new ahead-of-aircraft sample; a UI refresh must not restart the decision.
const oldSample=mission.n2ExecutionCheck.samplePosition,oldNear=C.nearestPointOnRoute(executed,[oldSample.x,oldSample.y]),pastMinimum=N2Decision.along(executed,oldNear)+6;
assert(pastMinimum<C.length(executed)-3,'this real route has a minimum before its destination, permitting a passed-sample integration check');
state.progress=pastMinimum/C.length(executed);state.simTime=executionStarted+pastMinimum/12;
const remaining=N2Decision.cut(executed,pastMinimum);
assert.equal(context.n2SpatialRouteCovered(remaining,mission.n2ExecutionCheck),false,'a passed minimum cannot remain the displayed building gap');
assert.equal(context.n2SpatialCheck(remaining),null,'old measurement is hidden while updating');
const refresh=state.n2SpatialEvidence;assert(refresh?.pending);
for(let i=0;i<2000&&refresh.pending;i++)await new Promise(resolve=>setTimeout(resolve,1));
assert(!refresh.pending);const fresh=context.n2SpatialCheck(remaining);assert(fresh&&fresh!==mission.n2ExecutionCheck);verify(fresh,remaining);
assert(C.nearestPointOnRoute(remaining,[oldSample.x,oldSample.y]).distance>.02);
assert.equal(state.noFlyDecision.startedAt,1000);assert.equal(state.noFlyDecision.deadline,16000);assert.equal(state.planVersion,1);
checks.push({phase:'passed-minimum-refresh',distanceFlown:pastMinimum,min:fresh.min,entityId:fresh.entityId,start:remaining[0],sample:plain(fresh.samplePosition)});
console.log('PASS actual 34-part N2 detour: current-origin joins at 0/5/15s, exact minimum sample/facet/body-gap evidence, no-fly/mesh checks, and execution remaining-route evidence at 5/15s');
console.log('PASS passed minimum is suppressed and asynchronously replaced with actual remaining-route geometry without resetting clock/version');
console.log(JSON.stringify({parts:files.length,colliders:colliders.length,checks}));
