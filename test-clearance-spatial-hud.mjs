import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {registerHooks} from 'node:module';

registerHooks({resolve(s,c,next){if(s==='three')return{url:new URL('./dist/vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};return next(s,c);}});
const T=await import('./dist/vendor/three.module.min.js');
const {MeshBVH}=await import('./dist/vendor/three-mesh-bvh.module.js');
const source=fs.readFileSync(new URL('./dist/lujiazui-world-highfi.js',import.meta.url),'utf8');
const start=source.indexOf(' function clearancePointVisible('),end=source.indexOf(' function measureHighfiSpace(',start);
assert(start>=0&&end>start,'exercise the actual shipped visibility, projection and clearance drawing functions');
const taskPoint=v=>({x:v.x+450,y:v.z+330,altitude:v.y}),vector=p=>new T.Vector3(p.x-450,p.z??p.altitude,p.y-330);
const node=()=>({hidden:false,attributes:{},textContent:'',setAttribute(k,v){this.attributes[k]=String(v);}});
const camera=new T.PerspectiveCamera(60,1000/650,.8,2200);
camera.position.set(0,10,10);camera.lookAt(10,10,0);camera.updateMatrixWorld();
const surfaceGeometry=new T.PlaneGeometry(4,4).rotateY(Math.PI/2).translate(10,10,0);
surfaceGeometry.computeBoundingBox();
const wall={bvh:new MeshBVH(surfaceGeometry),box:surfaceGeometry.boundingBox.clone(),entityId:'wall'};
const context={T,vector,camera,colliders:[wall],mode:'l12',highfiViewport:{left:0,top:0,right:1000,bottom:650},highfiCanvasRect:{left:0,top:0,width:1000,height:650},
  clearanceSight:{key:'',next:0},blockers:[],clearanceRuler:node(),clearanceLine:node(),clearanceTicks:node(),clearanceMargin:node(),clearanceText:node(),clearanceFacade:node(),clearanceShadow:node(),clearanceLabel:node(),clearanceLabelBg:node(),clearanceValue:node(),clearanceRequirement:node(),
  setSvgHidden:(n,h)=>{n.hidden=h;}};
context.spatialMode=()=>context.mode;
context.clearOfUi=r=>r.left>=8&&r.top>=8&&r.right<=992&&r.bottom<=642&&!context.blockers.some(b=>r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top);
context.projectWorldPoint=(p,altitude)=>{const q=vector({x:p[0],y:p[1],altitude}).project(camera);if(![q.x,q.y,q.z].every(Number.isFinite)||q.z<=-1||q.z>=1||Math.abs(q.x)>1||Math.abs(q.y)>1)return null;return{x:(q.x+1)*500,y:(1-q.y)*325};};
vm.createContext(context);vm.runInContext(source.slice(start,end),context);
const from=taskPoint(new T.Vector3(6,10,0)),to=taskPoint(new T.Vector3(10,10,0));
const surface={entityId:'wall',vertices:[taskPoint(new T.Vector3(10,8,-2)),taskPoint(new T.Vector3(10,12,-2)),taskPoint(new T.Vector3(10,8,2))],faceIndex:0};
const clearance={from,to,minimum:4,threshold:2,entityId:'wall',entityType:'building',surface,routeSegment:2};
const overlay={node:'N2',clearance};
assert(context.clearancePointVisible(from));
assert(context.clearancePointVisible(to,'wall'),'the intended terminal wall surface is visible, rather than counted as an obstruction');
context.updateClearanceRuler(overlay,0);
assert(!context.clearanceRuler.hidden,'visible world endpoints produce one ruler');
assert(!context.clearanceLabel.hidden);
assert.equal(context.clearanceValue.textContent,'航线净距 4.0m');
assert.equal(context.clearanceRequirement.textContent,'要求 ≥2.0m');
assert(context.clearanceRuler.attributes['aria-label'].includes('不是本机实时测距'));
assert(!context.clearanceFacade.hidden,'a fully visible actual building triangle is highlighted');

context.mode='l1';context.updateClearanceRuler(overlay,1);
assert(context.clearanceRuler.hidden,'L1 never exposes the N2 explanation ruler');
assert(context.clearanceFacade.hidden);
context.mode='l123';context.updateClearanceRuler(overlay,2);
assert(!context.clearanceRuler.hidden,'L3 retains the same evidence as L2');

context.blockers=[{left:0,top:0,right:1000,bottom:650}];context.updateClearanceRuler(overlay,3);
assert(context.clearanceRuler.hidden,'measurement never covers the permanent UI');context.blockers=[];

const barrierGeometry=new T.PlaneGeometry(20,20).rotateY(Math.PI/2).translate(4,10,0);barrierGeometry.computeBoundingBox();
context.colliders.push({bvh:new MeshBVH(barrierGeometry),box:barrierGeometry.boundingBox.clone(),entityId:'intervening-wall'});
assert(!context.clearancePointVisible(from),'a different foreground wall blocks the route endpoint');
assert(!context.clearancePointVisible(to,'wall'),'the intended endpoint entity never excuses an earlier intervening wall');
context.updateClearanceRuler(overlay,200);
assert(context.clearanceRuler.hidden,'an obscured measurement disappears instead of appearing through a building');context.colliders.pop();

const solidGeometry=new T.BoxGeometry(2,20,20).translate(10,10,0);solidGeometry.computeBoundingBox();
context.colliders[0]={bvh:new MeshBVH(solidGeometry),box:solidGeometry.boundingBox.clone(),entityId:'wall'};
assert(!context.clearancePointVisible(taskPoint(new T.Vector3(11,10,0)),'wall'),'an earlier face of the same building still blocks the far face');context.colliders[0]=wall;

camera.lookAt(-10,10,10);camera.updateMatrixWorld();context.updateClearanceRuler(overlay,400);
assert(context.clearanceRuler.hidden,'points behind the camera are not pinned to the viewport edge');camera.lookAt(10,10,0);camera.updateMatrixWorld();
context.updateClearanceRuler({...overlay,clearance:{...clearance,entityType:'tree'}},600);
assert(!context.clearanceRuler.hidden,'a genuine tree gap can still display its endpoints');
assert(context.clearanceFacade.hidden,'tree geometry is never presented as a building facade');
context.updateClearanceRuler({...overlay,clearance:null},601);
assert(context.clearanceRuler.hidden,'missing or withdrawn measurements clear prior labels');
console.log('PASS visible/occluded/terminal/same-entity-far-face rays, exact projected triangle, UI avoidance, L1/L2/L3 gating, tree identity, off-screen and missing geometry');

const routeStart=source.indexOf(' function setSpatialLine('),routeEnd=source.indexOf(' function resetForecastAnchor(',routeStart);
assert(routeStart>=0&&routeEnd>routeStart);
Object.assign(context,{lineObjects:new Map(),highfiRouteGroup:new T.Group(),spatialAllowed:()=>true,finitePoint:p=>Array.isArray(p)&&p.length>=2&&p.every(Number.isFinite),highfiSpace:{node:'N2',mode:'l12',phase:'choice',pending:true,visible:true,altitude:60,executingRoute:[[450,330],[470,330]],candidateRoute:[[450,330],[465,345],[470,330]],originalRoute:[[450,330],[470,330]],affectedSegments:[[[455,330],[460,330]]]}});
vm.runInContext(source.slice(routeStart,routeEnd),context);context.mode='l12';context.highfiRoute();
assert.equal(context.lineObjects.get('executing').object.material.color.getHex(),0xffce83,'unconfirmed candidate never recolours the actually executing original route');
assert.equal(context.lineObjects.get('candidate').object.material.color.getHex(),0x72e2ef);
assert(context.lineObjects.get('candidate').object.material.isLineDashedMaterial);
assert.equal(context.lineObjects.get('affected').object.material.color.getHex(),0xef7777);
context.highfiSpace.phase='executing';context.highfiSpace.pending=false;context.highfiSpace.rerouted=true;context.highfiSpace.executingRoute=context.highfiSpace.candidateRoute;context.highfiSpace.candidateRoute=null;context.highfiRoute();
assert.equal(context.lineObjects.get('executing').object.material.color.getHex(),0x72e2ef,'confirmed detour becomes a cyan solid route');
assert(!context.lineObjects.get('executing').object.material.isLineDashedMaterial);
assert(context.lineObjects.get('original').object.visible,'L2 retains the orange original route for comparison');
context.mode='l1';context.highfiRoute();
assert(context.lineObjects.get('executing').object.visible,'all conditions retain the actual executing route');
assert.equal(context.lineObjects.get('executing').object.material.color.getHex(),0x72e2ef);
assert(!context.lineObjects.get('original').object.visible);
assert(!context.lineObjects.get('candidate').object.visible);
assert(!context.lineObjects.get('affected').object.visible);
console.log('PASS original orange, candidate cyan dashed, executed detour cyan solid, restricted red, and consistent L1 execution without explanation leakage');
