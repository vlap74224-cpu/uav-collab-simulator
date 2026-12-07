import assert from 'node:assert/strict';
import * as T from './dist/vendor/three.module.min.js';
import {arrowGeometry,directionArrow,buildNavigationRibbon,createNavigationRibbonRenderer} from './dist/navigation-ribbon-renderer.js';
const state={x:450,y:330,heading:0,altitude:60,status:'running'},overlay={visible:true,mode:'l123',phase:'choice',actionCue:{direction:'right'}};
let count=0;const test=(name,fn)=>{fn();count++;console.log('PASS '+name);};
test('all SAT modes share one direction cue and never read full routes',()=>{
 const shapes=[];
 for(const mode of ['l1','l12','l123']){
  const cue={...overlay,mode};for(const key of ['executingRoute','candidateRoute'])Object.defineProperty(cue,key,{get(){throw Error('full route was read');}});
  const m=buildNavigationRibbon({state,overlay:cue});assert(m);assert.equal(m.ribbon.role,'direction');assert.deepEqual(m.original,[]);shapes.push(m.ribbon);
 }
 assert.deepEqual(shapes[0],shapes[1]);assert.deepEqual(shapes[1],shapes[2]);
});
test('direction rotates with real heading and remains a compact categorical cue',()=>{
 for(const heading of [0,90,180,270]){
  const s={...state,heading},r=heading*Math.PI/180,side=q=>(q[0]-s.x)*Math.cos(r)+(q[1]-s.y)*Math.sin(r);
  assert(side(directionArrow(s,'left').at(-1))<0);assert(side(directionArrow(s,'right').at(-1))>0);
  for(const d of ['left','right','ahead','back'])assert(directionArrow(s,d).every(p=>Math.hypot(p[0]-s.x,p[1]-s.y)<32));
 }
});
test('normal flight, editing, overview and unavailable cues leave no camera guide',()=>{
 const changes=[{overlay:{visible:false}},{overlay:{phase:'normal'}},{overlay:{phase:'planning'}},{overlay:{phase:'executing'}},{overlay:{overview:true}},{overlay:{actionCue:null}},{overlay:{actionCue:{direction:'unknown'}}},{state:{status:'editing'}},{state:{status:'complete'}},{state:{status:'collision'}},{state:{landed:true}},{state:{overview:true}},{state:{freeMapWorkspace:true}},{state:{altitude:NaN}}];
 for(const c of changes)assert.equal(buildNavigationRibbon({state:{...state,...c.state},overlay:{...overlay,...c.overlay}}),null,JSON.stringify(c));
});
test('arrow geometry is finite and filled',()=>{
 const m=arrowGeometry(directionArrow(state,'right'),{width:2.4,headLength:4});assert(m);assert(m.vertices.every(p=>p.every(Number.isFinite)));assert(m.indices.every(i=>i>=0&&i<m.vertices.length));assert.deepEqual(m.vertices.at(-1),m.path.at(-1));
 assert.equal(arrowGeometry([[0,0],[Infinity,1]]),null);
});
test('world renderer respects scene occlusion and never changes physical altitude',()=>{
 const r=createNavigationRibbonRenderer(T),input=JSON.stringify({state,overlay}),m=r.update({state,overlay});
 assert(r.group.visible&&r.direction.visible&&!r.candidate.visible&&!r.original.visible);const material=r.direction.material,p=r.direction.geometry.attributes.position;
 assert.equal(material.depthTest,true);assert.equal(material.depthWrite,false);assert.equal(material.transparent,true);assert.equal(material.opacity,.5);assert.equal(material.toneMapped,false);assert.equal(material.color.getHex(),0x29b89a);
 assert.equal(m.actualAltitude,60);assert.equal(m.displayAltitudeOffset,-6);for(let i=0;i<p.count;i++)assert.equal(p.getY(i),54);
 assert.equal(JSON.stringify({state,overlay}),input);assert.equal(r.group.userData.representsFlightAltitude,false);r.dispose();
});
test('actual camera projects a visible horizontal area instead of a vertical billboard',()=>{
 const r=createNavigationRibbonRenderer(T);r.update({state,overlay});const camera=new T.PerspectiveCamera(2*Math.atan(12/18)*180/Math.PI,1024/820,.8,2200);camera.position.set(0,60,0);camera.lookAt(0,60-Math.tan(12*Math.PI/180)*100,-100);camera.updateMatrixWorld();
 const mesh=r.direction.geometry,p=mesh.attributes.position,xy=Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i).project(camera)).map(q=>[q.x*512,q.y*410,q.z]);assert(xy.every(q=>q[2]>-1&&q[2]<1));
 let area=0;for(let i=0;i<mesh.index.count;i+=3){const[a,b,c]=Array.from(mesh.index.array.slice(i,i+3),j=>xy[j]);area+=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;}assert(area>200);
 const atEye=Array.from({length:p.count},(_,i)=>new T.Vector3(p.getX(i),60,p.getZ(i)).project(camera));assert(Math.max(...atEye.map(q=>q.y))-Math.min(...atEye.map(q=>q.y))<1e-10);r.dispose();
});
test('mode switches reuse one guide; leaving decision disposes it',()=>{
 const r=createNavigationRibbonRenderer(T);r.update({state,overlay});const geometry=r.direction.geometry;
 for(const mode of ['l1','l12','l123']){r.update({state,overlay:{...overlay,mode}});assert.equal(r.direction.geometry,geometry);assert(!r.candidate.visible&&!r.original.visible);}
 r.update({state,overlay:{...overlay,phase:'executing'}});assert(!r.group.visible);assert.equal(r.direction.geometry.attributes.position,undefined);r.dispose();assert.equal(r.group.children.length,0);
});
console.log('PASS world navigation ribbon: '+count+' checks.');
