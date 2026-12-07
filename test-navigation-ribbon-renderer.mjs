import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from './dist/vendor/three.module.min.js';
import {arrowGeometry,bandGeometry,directionArrow,smoothDisplayRoute,mapNavigationPreviewPoint,buildNavigationRibbon,createNavigationRibbonRenderer} from './dist/navigation-ribbon-renderer.js';
const d=JSON.parse(fs.readFileSync('docs/n4-preview-checkpoint.json','utf8')),state={...d.position,altitude:60,status:'running'},overlay={node:'N4',visible:true,mode:'l123',phase:'choice',comparisonActive:true,actionCue:{direction:'left'},executingRoute:d.originalRoute,candidateRoute:d.candidateRoute};
const clone=q=>JSON.parse(JSON.stringify(q));let count=0;const test=(name,fn)=>{fn();count++;console.log('PASS '+name);};
function cameraFor(s){const a=s.heading*Math.PI/180,camera=new T.PerspectiveCamera(2*Math.atan(12/18)*180/Math.PI,1024/600,.8,2200);camera.position.set(s.x-450,s.altitude,s.y-330);camera.lookAt(camera.position.clone().add(new T.Vector3(Math.sin(a)*100,-Math.tan(12*Math.PI/180)*100,-Math.cos(a)*100)));camera.updateMatrixWorld();return camera;}
function projected(point,model,s=state){const p=new T.Vector3(point[0]-450,model.altitude,point[1]-330).project(cameraFor(s));return[(p.x+1)/2,(1-p.y)/2,p.z];}
test('L1 receives one smooth categorical direction, never withheld route coordinates',()=>{
 const cue={...overlay,mode:'l1'};for(const key of ['executingRoute','candidateRoute'])Object.defineProperty(cue,key,{get(){throw Error('withheld full route was read');}});
 const m=buildNavigationRibbon({state,overlay:cue});assert(m);assert.equal(m.ribbon.role,'direction');assert.deepEqual(m.original,[]);assert.equal(m.representation,'perspective-direction-preview');assert(m.ribbon.path.length>12);assert(!m.transform);assert(!m.sourceCandidate);
});
test('actual N4 checkpoint shows old and new routes from one ownship origin in L2 and L3',()=>{
 const a=buildNavigationRibbon({state,overlay:{...overlay,mode:'l12'}}),b=buildNavigationRibbon({state,overlay});assert(a&&b);assert.deepEqual(a.ribbon,b.ribbon);assert.deepEqual(a.originalRibbon,b.originalRibbon);assert.deepEqual(a.transform,b.transform);assert.deepEqual(a.ribbon.path[0],a.original[0]);assert.equal(a.ribbon.role,'candidate');assert.equal(a.representation,'perspective-route-comparison-preview');assert.equal(a.representsFlightAltitude,false);assert(a.sourceCandidate.length>=4,'include actual first bypass bend after the 188m shared entry');assert(a.nearEndDistance>=400);assert.equal(a.ribbon.width,.90);assert.equal(a.originalRibbon.width,1.50);
 const directionSide=a.sourceCandidate.at(-1)[0]-a.sourceOriginal.at(-1)[0];assert(Math.abs(directionSide)>100,'the preview cannot silently crop before the actual divergence');
});

test('N4 original remains its real current straight leg and retains the predicted conflict point',()=>{
 const packet=clone({state,overlay}),before=JSON.stringify(packet),m=buildNavigationRibbon(packet),start=[state.x,state.y],nextTurn=d.originalRoute[d.position.next];
 assert.equal(m.originalScope,'current-straight-leg');assert.deepEqual(m.sourceOriginal,[start,nextTurn],'do not include the later mission corner or replace it with an invented straight extension');assert.equal(m.original.length,2);
 assert.deepEqual(m.original[0],mapNavigationPreviewPoint(m.transform,start));assert.deepEqual(m.original[1],mapNavigationPreviewPoint(m.transform,nextTurn));
 const risk=[d.original.own.x,d.original.own.y],dx=nextTurn[0]-start[0],dy=nextTurn[1]-start[1],qx=risk[0]-start[0],qy=risk[1]-start[1],span=dx*dx+dy*dy,t=(qx*dx+qy*dy)/span;
 assert(t>=0&&t<=1,'actual predicted original conflict remains inside the displayed straight leg');assert(Math.abs(dx*qy-dy*qx)/Math.sqrt(span)<1e-7);assert.equal(JSON.stringify(packet),before,'display cropping cannot alter the executing route or candidate');
 for(const node of ['N2','N5']){const other=buildNavigationRibbon({state,overlay:{...overlay,node}});assert.equal(other.originalScope,'comparison-window');assert(other.sourceOriginal.length>2,'other task nodes retain their full local route comparison');}
});
test('real checkpoint projection stays central, low and above decision buttons',()=>{
 const m=buildNavigationRibbon({state,overlay}),origin=projected(m.ribbon.path[0],m);assert(origin[0]>.49&&origin[0]<.51);assert(origin[1]>.56&&origin[1]<.70);
 for(const geometry of [m.ribbon,m.originalRibbon])for(const point of geometry.vertices){const[x,y,z]=projected(point,m);assert(x>.15&&x<.85&&y>.38&&y<.72&&z>-1&&z<1,'bounded perspective preview stays in the open camera area');}
 const width=route=>Math.max(...route.map(p=>projected(p,m)[0]))-Math.min(...route.map(p=>projected(p,m)[0]));assert(width(m.ribbon.vertices)>.12,'actual bypass has clear lateral separation');
 const future=mapNavigationPreviewPoint(m.transform,[d.original.own.x,d.original.own.y]);assert(future);const[x,y]=projected(future,m);assert(x>.48&&x<.52&&y>.45&&y<.66,'original CPA lies on the visible original preview leg');
});
test('one uniform display transform maps actual prediction and both routes consistently',()=>{
 const m=buildNavigationRibbon({state,overlay}),a=d.candidateRoute[0],b=d.candidateRoute[1],pa=mapNavigationPreviewPoint(m.transform,a),pb=mapNavigationPreviewPoint(m.transform,b);assert(Math.abs(Math.hypot(pb[0]-pa[0],pb[1]-pa[1])/Math.hypot(b[0]-a[0],b[1]-a[1])-m.transform.scale)<1e-10);
 assert.equal(mapNavigationPreviewPoint(null,a),null);assert.equal(mapNavigationPreviewPoint(m.transform,[NaN,2]),null);
 const before=JSON.stringify({state,overlay});m.sourceCandidate[0][0]=999;m.ribbon.path[0][0]=999;assert.equal(JSON.stringify({state,overlay}),before);
});
test('display roundings are finite and leave true corners and input routes intact',()=>{
 const route=[[0,0],[0,20],[20,20],[20,40]],before=JSON.stringify(route),smooth=smoothDisplayRoute(route,1);assert(smooth.length>20);assert.deepEqual(smooth[0],route[0]);assert.deepEqual(smooth.at(-1),route.at(-1));assert.equal(JSON.stringify(route),before);
 for(const m of [arrowGeometry(smooth,{width:.82,headLength:2.5}),bandGeometry(smooth)]){assert(m);assert(m.vertices.every(p=>p.every(Number.isFinite)));assert(m.indices.every(i=>i>=0&&i<m.vertices.length));}
 assert.equal(arrowGeometry([[0,0],[Infinity,1]]),null);assert.equal(bandGeometry([[0,0]]),null);
});
test('direction remains relative to real aircraft heading with a distinct left or right arrow',()=>{
 for(const heading of [0,90,180,270]){const s={...state,heading},r=heading*Math.PI/180,side=q=>(q[0]-s.x)*Math.cos(r)+(q[1]-s.y)*Math.sin(r);assert(side(directionArrow(s,'left').at(-1))<-8);assert(side(directionArrow(s,'right').at(-1))>8);}
});
test('planning, unavailable routes, execution and terminal states cannot revive the initial preview',()=>{
 const changes=[{overlay:{visible:false}},{overlay:{phase:'normal'}},{overlay:{phase:'planning'}},{overlay:{phase:'executing'}},{overlay:{overview:true}},{overlay:{comparisonActive:false}},{overlay:{candidateRoute:null}},{overlay:{executingRoute:[[0,0],[NaN,1]]}},{state:{status:'editing'}},{state:{status:'complete'}},{state:{status:'collision'}},{state:{landed:true}},{state:{overview:true}},{state:{freeMapWorkspace:true}},{state:{altitude:NaN}}];
 for(const c of changes)assert.equal(buildNavigationRibbon({state:{...state,...c.state},overlay:{...overlay,...c.overlay}}),null,JSON.stringify(c));
 assert.equal(buildNavigationRibbon({state,overlay:{...overlay,mode:'l1',actionCue:null}}),null);
});
test('renderer uses readable preview meshes, reuses buffers and never mutates physical input',()=>{
 const r=createNavigationRibbonRenderer(T),packet=clone({state,overlay}),before=JSON.stringify(packet),m=r.update(packet);assert(r.group.visible&&r.candidate.visible&&r.original.visible&&!r.direction.visible);assert(r.original.isMesh);assert.equal(r.group.userData.representation,m.representation);
 for(const mesh of [r.candidate,r.original,r.direction]){assert.equal(mesh.material.depthTest,false);assert.equal(mesh.material.depthWrite,false);assert.equal(mesh.material.toneMapped,false);assert.equal(mesh.material.transparent,true);}
 assert.equal(r.candidate.material.color.getHex(),0x16c5ff);assert.equal(r.original.material.color.getHex(),0xffa62b);assert.equal(r.candidate.material.opacity,.94);assert.equal(r.original.material.opacity,1);assert(r.candidate.renderOrder>r.original.renderOrder,'blue centre renders over the wider orange shared leg in a deterministic order');for(let i=0;i<r.candidate.geometry.attributes.position.count;i++)assert.equal(r.candidate.geometry.attributes.position.getY(i),52);
 const projectedWidth=shape=>{const a=projected(shape.vertices[0],m),b=projected(shape.vertices[1],m);return Math.hypot((a[0]-b[0])*1024,(a[1]-b[1])*600);};assert(projectedWidth(m.originalRibbon)-projectedWidth(m.ribbon)>4,'the shared entry exposes visible orange edges instead of concealing the original');
 const geometry=r.candidate.geometry;r.update(packet);assert.equal(r.candidate.geometry,geometry);assert.equal(JSON.stringify(packet),before);
 r.update({state,overlay:{...overlay,mode:'l1'}});assert(r.direction.visible&&!r.original.visible&&!r.candidate.visible);assert.equal(r.original.geometry.attributes.position,undefined);assert.equal(r.candidate.geometry.attributes.position,undefined);
 r.update({state,overlay:{...overlay,phase:'executing'}});assert(!r.group.visible);assert.equal(r.direction.geometry.attributes.position,undefined);r.dispose();assert.equal(r.group.children.length,0);
});
console.log('PASS perspective navigation preview: '+count+' checks.');
