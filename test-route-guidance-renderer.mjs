import assert from 'node:assert/strict';
import * as T from './dist/vendor/three.module.min.js';
import {createRouteGuidanceRenderer,computeRouteOverview} from './dist/route-guidance-renderer.js';

const renderer=createRouteGuidanceRenderer(T),points=[new T.Vector3(-40,60,-100),new T.Vector3(40,60,-140),new T.Vector3(0,60,-220)];
const holder=renderer.setLine('executing',points,{color:0xffce83});
assert(holder.object.isMesh,'route strokes use triangles rather than platform-dependent WebGL line widths');
assert.equal(holder.style.width,3);assert.equal(holder.style.outlineWidth,6);
const geometry=holder.object.geometry;
assert.equal(geometry.attributes.position.count,12);
for(let i=0;i<geometry.attributes.position.count;i++)assert.equal(geometry.attributes.position.getY(i),60,'the route is never lowered to fake a readable camera view');
assert.equal(holder.object.material.depthTest,true,'buildings keep their actual depth occlusion');assert.equal(holder.object.material.depthWrite,false);
assert(!holder.object.frustumCulled,'near-plane segment clipping is handled by the actual shader');
assert(holder.object.material.vertexShader.includes('uWidth/uResolution*clip.w'),'line width is expressed in screen pixels, not world metres');
assert(holder.object.material.vertexShader.includes('nearPlane-a.z'),'segments crossing the near plane are clipped before perspective division');
for(const chunk of ['tonemapping_fragment','colorspace_fragment'])assert(T.ShaderChunk[chunk],'colour conversion shader chunks exist in the shipped Three version');

const camera=new T.PerspectiveCamera(60,1280/720,.8,2200);camera.position.set(0,60,0);camera.lookAt(0,58,-10);camera.updateMatrixWorld();
const projected=points.map(p=>p.clone().project(camera));
assert(Math.max(...projected.map(p=>p.y))-Math.min(...projected.map(p=>p.y))<1e-12,'the test reproduces the real coplanar route collapse');
renderer.updateCamera(camera,{width:1280,height:720});assert.deepEqual(holder.object.material.uniforms.uResolution.value.toArray(),[1280,720]);
assert(!holder.node.visible,'a true coplanar path is not misrepresented as a full-width horizon bar');
assert.equal(holder.node.userData.strokeSuppressed,'coplanar-eye-level');
for(let i=0;i<geometry.attributes.position.count;i++)assert.equal(geometry.attributes.position.getY(i),60,'suppression never changes route altitude to fake a readable path');
renderer.setLine('executing',points,{color:0x72e2ef,dashed:false});assert.equal(holder.object.material.uniforms.uColor.value.getHex(),0x72e2ef);assert.equal(holder.object.material.uniforms.uDashed.value,0);
renderer.setLine('candidate',points,{color:0x72e2ef,dashed:true});assert.equal(renderer.lines.get('candidate').object.material.uniforms.uDashed.value,1);
assert(renderer.lines.get('candidate').object.material.fragmentShader.includes('mod(arc,24.0)>14.0'),'candidate dashes use legible screen intervals');
renderer.updateCamera(camera,{width:1280,height:720});
assert(!holder.node.visible&&!renderer.lines.get('candidate').node.visible,'both coplanar comparison paths use the same geometric rule');
camera.position.y=100;camera.lookAt(0,60,-140);camera.updateMatrixWorld();renderer.updateCamera(camera,{width:1280,height:720});
assert(holder.node.visible&&renderer.lines.get('candidate').node.visible,'a real view above the route plane restores both current and candidate paths');
assert.equal(holder.node.userData.strokeSuppressed,null);
assert.equal(holder.object.material.uniforms.uColor.value.getHex(),0x72e2ef);
assert.equal(renderer.lines.get('candidate').object.material.uniforms.uDashed.value,1,'camera changes preserve candidate semantics');
const climbing=renderer.setLine('climb',[new T.Vector3(-40,58,-100),new T.Vector3(40,70,-140)],{});
camera.position.y=60;camera.lookAt(0,58,-10);camera.updateMatrixWorld();renderer.updateCamera(camera,{width:1280,height:720});
assert(climbing.node.visible,'genuine non-horizontal geometry is not suppressed as a horizontal horizon bar');
renderer.setLine('affected',[points[0],points[1],points[1],points[2]],{color:0xef7777,segments:true});assert.equal(renderer.lines.get('affected').object.geometry.attributes.position.count,12,'separate affected segments are not accidentally connected');

renderer.setNavigationMarks([{id:'next',position:points[1],source:'executing',direction:'left',kind:'turn',label:'下一转弯点'}]);
const mark=renderer.marks.get('next'),pixels=mark.object.geometry.attributes.pixelOffset,centres=mark.object.geometry.attributes.position;
assert(mark.node.visible);assert.equal(mark.node.userData.representsSafeCorridor,false,'a navigation symbol never declares a safe corridor');
for(let i=0;i<centres.count;i++)assert.deepEqual([centres.getX(i),centres.getY(i),centres.getZ(i)],points[1].toArray(),'all gate vertices stay anchored at the true next waypoint');
const y=Array.from({length:pixels.count},(_,i)=>pixels.getY(i));assert(Math.max(...y)-Math.min(...y)>=44,'the vertical bracket does not collapse into the route plane');
assert(mark.object.material.vertexShader.includes('pixelOffset*2.0/uResolution*clip.w'),'navigation symbol size remains readable with range');
renderer.updateCamera(camera,{width:1280,height:720});assert(mark.node.visible,'the real next waypoint remains available when its route stroke is coplanar');
renderer.setNavigationMarks([]);assert(!mark.node.visible,'a removed or occluded mark disappears instead of leaving a stale symbol');
renderer.setLine('executing',[],{});assert(!holder.node.visible,'an ended/withdrawn route clears its stroke');

const coverage=[new T.Vector3(-400,60,-330),new T.Vector3(800,60,700),new T.Vector3(220,180,300),new T.Vector3(500,60,-80)];
for(const aspect of [16/9,4/3,9/16]){
 const pose=computeRouteOverview(T,coverage,{fov:60,aspect}),view=new T.PerspectiveCamera(60,aspect,.8,pose.far);view.position.copy(pose.position);view.lookAt(pose.target);view.updateMatrixWorld();
 for(const p of coverage){const q=p.clone().project(view);assert(Math.abs(q.x)<1&&Math.abs(q.y)<1&&q.z>-1&&q.z<1,'the user-selected overview frames actual task bounds at every supported aspect');}
}
assert.equal(computeRouteOverview(T,[]),null);
renderer.dispose();assert.equal(renderer.group.children.length,0);
console.log('PASS true-coordinate route meshes, coplanar horizon suppression and overview restoration, screen dashes, near-plane shader contract, anchored waypoint symbols, and task overview fit');
