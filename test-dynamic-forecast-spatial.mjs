import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire,registerHooks} from 'node:module';
registerHooks({resolve(s,c,next){if(s==='three')return{url:new URL('./dist/vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};return next(s,c);}});
const T=await import('./dist/vendor/three.module.min.js');
const {MeshBVH}=await import('./dist/vendor/three-mesh-bvh.module.js');
const require=createRequire(import.meta.url),N4=require('./dist/n4-decision');
const source=fs.readFileSync(new URL('./dist/lujiazui-world-highfi.js',import.meta.url),'utf8');
const body=(start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a);assert(a>=0&&b>a);return source.slice(a,b);};
const node=()=>({hidden:false,attributes:{},textContent:'',setAttribute(k,v){this.attributes[k]=String(v);}});
const camera=new T.PerspectiveCamera(60,1000/650,.8,2200);camera.position.set(0,60,0);camera.lookAt(0,60,-300);camera.updateMatrixWorld();
const vector=p=>new T.Vector3(p.x-450,p.altitude,p.y-330),viewport={left:0,top:0,right:1000,bottom:650};
const ctx={T,camera,vector,colliders:[],mode:'l123',blockers:[],highfiViewport:viewport,dynamicPreview:node(),dynamicLink:node(),dynamicOwn:node(),dynamicTarget:node(),dynamicText:node(),setSvgHidden:(n,v)=>n.hidden=v};
ctx.spatialMode=()=>ctx.mode;
ctx.clearOfUi=r=>r.left>=8&&r.top>=8&&r.right<=992&&r.bottom<=642&&!ctx.blockers.some(b=>r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top);
ctx.projectWorldPoint=(p,altitude)=>{const q=vector({x:p[0],y:p[1],altitude}).project(camera);if(![q.x,q.y,q.z].every(Number.isFinite)||q.z<=-1||q.z>=1||Math.abs(q.x)>1||Math.abs(q.y)>1)return null;return{x:(q.x+1)*500,y:(1-q.y)*325};};
vm.createContext(ctx);
vm.runInContext(body(' function clearancePointVisible(',' function projectedClearanceFace('),ctx);
vm.runInContext(body(' function updateDynamicForecast(',' function measureHighfiSpace('),ctx);

// Use the actual production CPA packet, rather than fixture-only screen points.
const traffic={x:470,y:230,altitude:60,vx:0,vy:-20,time:0};
const predicted=N4.prediction([[430,130],[430,-270]],10,60,traffic,30,40);
assert.equal(predicted.seconds,10);assert.equal(predicted.distance,40);
const packet={...predicted,checkedAt:12},overlay={node:'N4',visible:true,dynamicForecast:packet},before=JSON.stringify(packet);
ctx.updateDynamicForecast(overlay);
assert(!ctx.dynamicPreview.hidden);
const a=ctx.projectWorldPoint([packet.own.x,packet.own.y],packet.own.altitude),b=ctx.projectWorldPoint([packet.target.x,packet.target.y],packet.target.altitude);
assert.equal(ctx.dynamicLink.attributes.d,`M${a.x} ${a.y}L${b.x} ${b.y}`,'connector terminates at the exact projected same-epoch positions');
assert.equal(Number(ctx.dynamicTarget.attributes.cx),b.x);assert.equal(Number(ctx.dynamicTarget.attributes.cy),b.y);
assert.equal(ctx.dynamicText.textContent,'10秒后 · 40.0m');assert.equal(ctx.dynamicPreview.attributes['data-checked-at'],'12');
assert.match(ctx.dynamicPreview.attributes['aria-label'],/预测位置/);assert.match(ctx.dynamicPreview.attributes['aria-label'],/不是实际位置/);
assert.equal(JSON.stringify(packet),before,'view does not alter the forecast, traffic or coordinates');

for(const mode of ['l1','l12']){ctx.mode=mode;ctx.updateDynamicForecast(overlay);assert(ctx.dynamicPreview.hidden,'no L3 future-position leak into '+mode);}ctx.mode='l123';
for(const bad of [null,{...packet,own:null},{...packet,distance:null},{...packet,seconds:-1},{...packet,checkedAt:NaN},{...packet,distance:packet.distance+1}]){ctx.updateDynamicForecast({...overlay,dynamicForecast:bad});assert(ctx.dynamicPreview.hidden,'missing or internally mismatched packets are withdrawn');}
ctx.updateDynamicForecast({...overlay,node:'N2'});assert(ctx.dynamicPreview.hidden);
ctx.updateDynamicForecast({...overlay,visible:false});assert(ctx.dynamicPreview.hidden);
ctx.blockers=[{left:0,top:0,right:1000,bottom:650}];ctx.updateDynamicForecast(overlay);assert(ctx.dynamicPreview.hidden,'forecast never covers fixed controls');ctx.blockers=[];

const wallGeometry=new T.PlaneGeometry(100,100).translate(0,60,-100);wallGeometry.computeBoundingBox();ctx.colliders.push({bvh:new MeshBVH(wallGeometry),box:wallGeometry.boundingBox.clone(),entityId:'wall'});
ctx.updateDynamicForecast(overlay);assert(ctx.dynamicPreview.hidden,'building-obscured future points do not render through walls');ctx.colliders=[];
camera.lookAt(0,60,300);camera.updateMatrixWorld();ctx.updateDynamicForecast(overlay);assert(ctx.dynamicPreview.hidden,'behind-camera points are not pinned to screen edges');camera.lookAt(0,60,-300);camera.updateMatrixWorld();

const variant=(own,target)=>({...packet,own,target,distance:Math.hypot(own.x-target.x,own.y-target.y,own.altitude-target.altitude)});
ctx.updateDynamicForecast({...overlay,dynamicForecast:variant({x:10000,y:30,altitude:60},packet.target)});assert(ctx.dynamicPreview.hidden,'off-screen world points are not clamped');
ctx.updateDynamicForecast({...overlay,dynamicForecast:variant({x:250,y:30,altitude:60},{x:650,y:30,altitude:60})});assert(ctx.dynamicPreview.hidden,'a viewport-spanning pair is not drawn as another horizon bar');
ctx.updateDynamicForecast({...overlay,dynamicForecast:variant(packet.own,packet.own)});assert(!ctx.dynamicPreview.hidden,'an explicitly predicted zero gap remains meaningful');assert.match(ctx.dynamicText.textContent,/0\.0m/);
ctx.updateDynamicForecast({...overlay,dynamicForecast:null});assert(ctx.dynamicPreview.hidden,'event removal clears prior ghosts');
assert(source.includes('setSvgHidden(dynamicPreview,true);resetForecastAnchor();return;'),'leaving spatial rendering clears dynamic preview too');
console.log('PASS actual N4 CPA ghost endpoints, same-epoch gap consistency, L3-only gating, compact connector, UI/occlusion/offscreen/wide-span clearing, valid zero gap and immutable forecast inputs');
