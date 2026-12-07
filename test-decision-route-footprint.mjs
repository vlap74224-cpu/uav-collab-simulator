import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as T from './dist/vendor/three.module.min.js';
import {createRouteGuidanceRenderer,isRoutePlanPreview,projectRouteFootprint} from './dist/route-guidance-renderer.js';
import {createNavigationRibbonRenderer} from './dist/navigation-ribbon-renderer.js';

const actual=[new T.Vector3(-30,60,-170),new T.Vector3(60,60,-210),new T.Vector3(0,60,-330)],candidate=[actual[0].clone(),new T.Vector3(10,60,-150),new T.Vector3(110,60,-260),actual.at(-1).clone()],before=JSON.stringify([actual,candidate]);
const original2d=actual.map(p=>[p.x+450,p.z+330]),candidate2d=candidate.map(p=>[p.x+450,p.z+330]);
const packet={node:'N4',mode:'l12',phase:'choice',visible:true,comparisonActive:true,altitude:60,executingRoute:original2d,candidateRoute:candidate2d};
for(const mode of ['l1','l12','l123'])assert.equal(isRoutePlanPreview({...packet,mode}),mode!=='l1');
for(const change of [{comparisonActive:false},{phase:'normal'},{phase:'executing'},{visible:false},{mode:null},{candidateRoute:null},{candidateRoute:[[0,0],[NaN,1]]},{executingRoute:[]}])assert(!isRoutePlanPreview({...packet,...change}),'an unavailable/non-decision/withheld route cannot become a preview');
assert(!isRoutePlanPreview(packet,true),'explicit overview uses actual world altitude');
assert.deepEqual(projectRouteFootprint(actual,.2),actual.map(p=>({x:p.x,y:.2,z:p.z})));
assert.deepEqual(projectRouteFootprint(actual,NaN),[]);

const camera=new T.PerspectiveCamera(60,1024/720,.8,2200);camera.position.set(0,60,0);camera.lookAt(0,40,-100);camera.updateMatrixWorld();
const physical=actual.map(p=>p.clone().project(camera));
assert(Math.max(...physical.map(p=>p.y))-Math.min(...physical.map(p=>p.y))<1e-12,'fixture reproduces the true eye-plane collapse');
const guidance=createRouteGuidanceRenderer(T),orange=guidance.setLine('executing',actual,{color:0xffce83,planProjection:true,projectionPlaneY:.2}),cyan=guidance.setLine('candidate',candidate,{color:0x72e2ef,dashed:true,planProjection:true,projectionPlaneY:.2});
guidance.updateCamera(camera,{width:1024,height:720});assert(orange.node.visible&&cyan.node.visible,'both decision paths stay visible in the ordinary aircraft camera');
for(const [holder,input]of [[orange,actual],[cyan,candidate]]){
 assert.equal(holder.node.userData.representation,'horizontal-route-plan');assert.equal(holder.node.userData.representsFlightAltitude,false);assert.deepEqual(holder.node.userData.actualRoute,input.map(p=>p.toArray()));
 assert.equal(holder.object.material.depthTest,false,'only explicitly diagrammatic paths are allowed to remain readable over scene facades');
 assert.equal(holder.style.width,3);assert.equal(holder.object.material.depthWrite,false);
 const points=projectRouteFootprint(input,.2).map(p=>new T.Vector3(p.x,p.y,p.z).project(camera));
 assert(points.every(p=>Math.abs(p.x)<1&&Math.abs(p.y)<1&&p.z>-1&&p.z<1),'example route is actually visible, not merely marked visible outside the view');
 assert((Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y)))*360>35,'decision footprint has legible depth rather than one horizon stripe');
 const a=points[0],b=points[1],c=points.at(-1),area=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))*512*360/2;assert(area>250,'actual bends retain non-collinear projected geometry');
 for(let i=0;i<holder.object.geometry.attributes.position.count;i++)assert(Math.abs(holder.object.geometry.attributes.position.getY(i)-.2)<1e-6);
}
assert.equal(orange.object.material.uniforms.uColor.value.getHex(),0xffce83);assert.equal(cyan.object.material.uniforms.uColor.value.getHex(),0x72e2ef);assert.equal(cyan.object.material.uniforms.uDashed.value,1);

// Exercise the shipped world adapter, not a duplicate of its display formula.
const source=fs.readFileSync('dist/lujiazui-world-highfi.js','utf8'),start=source.indexOf(' function setSpatialLine('),end=source.indexOf(' function taskOverviewPose(',start);assert(start>=0&&end>start);
const ctx={T,state:{x:original2d[0][0],y:original2d[0][1],altitude:60,heading:0},navigationRibbon:createNavigationRibbonRenderer(T),routeGuidance:guidance,highfiRouteGroup:guidance.group,highfiSpace:{...packet,navigationMarks:[{point:[450,100],source:'candidate'}]},isRoutePlanPreview,overview:false,visibleNavigationMarks:[],innerWidth:1024,innerHeight:720,camera,spatialAllowed:()=>true,spatialMode:()=>ctx.highfiSpace.mode,finitePoint:p=>Array.isArray(p)&&p.length>=2&&p.slice(0,2).every(Number.isFinite),vector:p=>new T.Vector3(p.x-450,p.altitude,p.y-330)};
vm.createContext(ctx);const poseBefore=camera.matrixWorld.clone();vm.runInContext(source.slice(start,end),ctx);ctx.highfiRoute();assert.equal(guidance.group.userData.representation,'screen-route-plan');assert(!guidance.group.visible,'centred screen diagram replaces ground-projected spaghetti in the cockpit');assert.equal(guidance.lines.get('executing').node.userData.actualRoute.length,0);assert.equal(guidance.marks.size,0,'plan preview does not leave floating true-height turn brackets disconnected from its route');
assert.deepEqual(camera.matrixWorld.elements,poseBefore.elements,'the preview never moves the physical flight camera');
ctx.overview=true;ctx.highfiSpace.navigationMarks=[];camera.position.y=100;camera.lookAt(0,60,-230);camera.updateMatrixWorld();ctx.highfiRoute();
assert.equal(guidance.lines.get('executing').node.userData.representation,'actual-flight-route');assert.equal(guidance.lines.get('executing').object.material.depthTest,true);assert.equal(guidance.lines.get('candidate').object.material.depthTest,true);
for(let i=0;i<guidance.lines.get('executing').object.geometry.attributes.position.count;i++)assert.equal(guidance.lines.get('executing').object.geometry.attributes.position.getY(i),60,'overview restores true route altitude');
assert.equal(JSON.stringify([actual,candidate]),before,'no route input, flight altitude or checks are mutated');
guidance.setLine('executing',[],{planProjection:false});guidance.setLine('candidate',[],{planProjection:false});guidance.updateCamera(camera,{width:1024,height:720});assert(!guidance.lines.get('executing').node.visible&&!guidance.lines.get('candidate').node.visible,'leaving the comparison clears its diagram');
guidance.dispose();
console.log('PASS decision-only L2/L3 route plan: centred diagram clears cockpit ground paths; explicit overview restores true-altitude lines; camera and actual route data remain unchanged.');
