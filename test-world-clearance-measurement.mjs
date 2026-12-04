import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {registerHooks} from 'node:module';

registerHooks({resolve(s,c,next){if(s==='three')return{url:new URL('./dist/vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};return next(s,c);}});
const T=await import('./dist/vendor/three.module.min.js');
const {MeshBVH}=await import('./dist/vendor/three-mesh-bvh.module.js');
const source=fs.readFileSync(new URL('./dist/lujiazui-world-highfi.js',import.meta.url),'utf8');
const before=fs.readFileSync(new URL('./docs/backups/spatial-clearance-20261204/lujiazui-world-highfi.js',import.meta.url),'utf8');
const taskPoint=v=>({x:v.x+450,y:v.z+330,altitude:v.y});
const vector=p=>new T.Vector3(p.x-450,p.z??p.altitude,p.y-330);
const plain=v=>JSON.parse(JSON.stringify(v));
function api(text,colliders){
 const start=text.indexOf(' function nearest('),end=text.indexOf(' window.worldClearance=',start);
 assert(start>=0&&end>start,'extract the actual shipped nearest/clearance functions');
 const context={T,colliders,radius:1.5,vector,window:{}};vm.createContext(context);
 vm.runInContext(text.slice(start,end),context);return context.window;
}
function collider(geometry,label,entityId,entityType){
 geometry.computeBoundingBox();return {bvh:new MeshBVH(geometry,{maxLeafTris:12}),box:geometry.boundingBox.clone(),label,entityId,entityName:entityId,entityType};
}
function verify(result){
 assert(Number.isFinite(result.distance));assert(result.measurement);
 const a=vector(result.measurement.from),b=vector(result.measurement.to);
 assert(Math.abs(a.distanceTo(b)-result.distance)<1e-7,'drawn body-to-obstacle line equals the reported surface gap');
 assert.equal(result.surface.entityId,result.entityId);
 assert.equal(result.surface.entityType,result.entityType);
 assert.equal(result.surface.label,result.label);
 const vertices=result.surface.vertices.map(vector),triangle=new T.Triangle(...vertices),closest=triangle.closestPointToPoint(b,new T.Vector3());
 assert(closest.distanceTo(b)<1e-6,'obstacle endpoint lies on the returned actual mesh triangle');
 const normal=result.surface.normal;
 assert(Math.abs(Math.hypot(normal.x,normal.y,normal.altitude)-1)<1e-6,'surface normal is a unit vector');
}

const building=collider(new T.BoxGeometry(2,12,8).translate(10,6,0),'建筑','collider-0-wall','building');
const tree=collider(new T.BoxGeometry(2,4,2).translate(0,2,0),'树干','collider-1-tree','tree');
const colliders=[building,tree],current=api(source,colliders),previous=api(before,colliders);
for(const pos of [new T.Vector3(5,5,0),new T.Vector3(0,5,0),new T.Vector3(10,13,0),new T.Vector3(8.5,6,0),new T.Vector3(-3,2,0)]){
 const p=taskPoint(pos),result=current.worldPointClearance(p),old=previous.worldPointClearance(p);verify(result);
 assert.deepEqual({distance:result.distance,label:result.label},plain(old),'all-entity queries preserve original distances and selected obstacle class');
 const onlyBuilding=current.worldBuildingClearance(p),oldBuilding=previous.worldBuildingClearance(p);verify(onlyBuilding);
 assert.deepEqual({distance:onlyBuilding.distance,label:onlyBuilding.label,measurement:plain(onlyBuilding.measurement)},plain(oldBuilding),'N1 building-only measurement retains its original {from,to} shape and values');
 assert.equal(onlyBuilding.entityType,'building');
}
const treeHit=current.worldPointClearance(taskPoint(new T.Vector3(0,5,0)));
assert.equal(treeHit.entityType,'tree');assert.equal(treeHit.label,'树干');
assert.equal(current.worldPointClearance(taskPoint(new T.Vector3(8.5,6,0))).distance,0,'contact never yields a negative gap');
const empty=api(source,[]).worldPointClearance({x:450,y:330,altitude:60});
assert.equal(empty.distance,Infinity);assert.equal(empty.label,null);assert(!('measurement' in empty),'missing geometry never fabricates endpoints');
console.log('PASS exact geometry endpoints, 1.5m body radius, contact, missing data, building/tree identity, and old numerical results');

// Exercise real model triangles and BVH index reordering, rather than only
// axis-aligned fixtures. This shipped part has no node transforms.
const bytes=fs.readFileSync(new URL('./dist/assets/lujiazui-9.glb',import.meta.url)),jsonSize=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+jsonSize).toString()),bin=bytes.subarray(28+jsonSize);
const accessor=id=>{const a=gltf.accessors[id],view=gltf.bufferViews[a.bufferView],Ctor={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array}[a.componentType],width={SCALAR:1,VEC3:3}[a.type],offset=(view.byteOffset||0)+(a.byteOffset||0);return new Ctor(bin.buffer,bin.byteOffset+offset,a.count*width);};
const actual=[];for(const node of gltf.nodes){assert(!node.matrix&&!node.translation&&!node.rotation&&!node.scale,'fixture extraction matches production world transform');if(node.mesh===undefined)continue;const mesh=gltf.meshes[node.mesh];for(const primitive of mesh.primitives){const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(accessor(primitive.attributes.POSITION),3));if(primitive.indices!==undefined)geometry.setIndex(new T.BufferAttribute(accessor(primitive.indices),1));actual.push(collider(geometry,'建筑','collider-'+actual.length+'-'+node.name,'building'));}}
const realApi=api(source,actual),oldRealApi=api(before,actual);let checked=0;
for(const mesh of actual){const center=mesh.box.getCenter(new T.Vector3()),size=mesh.box.getSize(new T.Vector3());for(const offset of [new T.Vector3(size.x/2+12,0,0),new T.Vector3(0,size.y/2+8,0)]){const p=taskPoint(center.clone().add(offset)),result=realApi.worldPointClearance(p),old=oldRealApi.worldPointClearance(p);verify(result);assert.equal(result.distance,old.distance);assert.equal(result.label,old.label);assert.equal(result.surface.vertices.length,3);checked++;}}
console.log('PASS '+checked+' queries on '+actual.length+' real model meshes: returned facet contains measured point; original BVH minimum unchanged');
