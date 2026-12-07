import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshBVH} from 'three-mesh-bvh';
import {createPerimeterFacadeStyler} from './perimeter-facades.js?v=facades2';
import {createRouteGuidanceRenderer,computeRouteOverview,isRoutePlanPreview} from './route-guidance-renderer.js?v=decision-plan-footprint1';
import {createNavigationRibbonRenderer,mapNavigationPreviewPoint} from './navigation-ribbon-renderer.js?v=route-contrast10';
const host=document.getElementById('flightView'),notice=document.getElementById('viewStatus');
window.worldReady=false;let state={x:330,y:530,heading:0,altitude:60,status:'ready'},pitch=38,cameraYawOffset=0,focalLength=18,cameraRef=null,overview=false,cameraHeading=null,cameraPitch=null,lastFrame=0,viewDrag=null;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v)),focalToFov=mm=>2*Math.atan(12/mm)*180/Math.PI,cameraPose=()=>({yawOffset:cameraYawOffset,pitch,focalLength,fov:focalToFov(focalLength)}),applyFocal=()=>{if(cameraRef){cameraRef.fov=focalToFov(focalLength);cameraRef.updateProjectionMatrix()}};
function setCamera(next={},notify=false){if(Number.isFinite(Number(next.yawOffset)))cameraYawOffset=((Number(next.yawOffset)+540)%360)-180;if(Number.isFinite(Number(next.pitch)))pitch=clamp(Number(next.pitch),-75,85);if(Number.isFinite(Number(next.focalLength)))focalLength=clamp(Number(next.focalLength),8,55);applyFocal();if(notify)window.dispatchEvent(new CustomEvent('uav-camera-change',{detail:{...cameraPose(),final:!!next.final,source:next.source||'control'}}));return cameraPose()}
window.flightView={update:s=>state=s,pitch:v=>setCamera({pitch:v}),setCamera,nudgeCamera:(yawDelta=0,pitchDelta=0)=>setCamera({yawOffset:cameraYawOffset+Number(yawDelta),pitch:pitch+Number(pitchDelta),source:'button'},true),getCamera:cameraPose};
try{
 const scene=new T.Scene();scene.background=new T.Color('#b9cbd2');scene.fog=new T.Fog('#b9cbd2',650,1450);const surround=new T.Mesh(new T.PlaneGeometry(12000,12000),new T.MeshStandardMaterial({color:0x899488,roughness:1}));surround.rotation.x=-Math.PI/2;surround.position.y=-4;scene.add(surround);const camera=new T.PerspectiveCamera(68,1,.8,2200),renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});cameraRef=camera;applyFocal();renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;host.append(renderer.domElement);scene.add(new T.HemisphereLight(0xe5f5ff,0x8a9271,1.95));const sun=new T.DirectionalLight(0xffffff,3);sun.position.set(-300,700,350);scene.add(sun);
 // Neutral source materials are very pale under the daylight fill. Keep the
 // authored landmark colours, and give untextured concrete a darker mineral palette.
 const stylePerimeterMesh=createPerimeterFacadeStyler(renderer);
 const concreteMaterials=new WeakMap(),concreteTints=[0x9aabb6,0xa8aaa3,0x8f9da5,0xa49c91,0x879aa8];
 function styleModel(root){root.updateMatrixWorld(true);root.traverse(mesh=>{
  if(!mesh.isMesh)return;
  if(stylePerimeterMesh(mesh))return;
  const box=new T.Box3().setFromObject(mesh),building=box.max.y>8&&!/tree|slope/i.test(mesh.name);
  const style=original=>{
   original.metalness=.05;original.roughness=.8;
   // Imported glazing and trim can be almost coplanar. Keep glass behind the
   // authored window frames without moving the mesh or its collision surface.
   const glass=building&&original.color&&original.color.b>original.color.r+.025&&original.color.b>original.color.g;
   if(glass){original.polygonOffset=true;original.polygonOffsetFactor=1;original.polygonOffsetUnits=1;}
   if(!building||!original.color||original.map)return original;
   const c=original.color,bright=Math.max(c.r,c.g,c.b),dim=Math.min(c.r,c.g,c.b);
   if(bright-dim>.055||bright<.22)return original;
   if(concreteMaterials.has(original))return concreteMaterials.get(original);
   let hash=0;for(const char of original.name)hash=(hash*31+char.charCodeAt(0))>>>0;
   const material=original.clone(),tint=new T.Color(concreteTints[hash%concreteTints.length]);
   // Tint in linear space, retaining the original relative lightness.
   material.color.copy(tint).multiplyScalar(.72+Math.min(.9,bright)*.35).lerp(c,.4);
   material.roughness=.94;material.metalness=.02;
   concreteMaterials.set(original,material);return material;
  };
  mesh.material=Array.isArray(mesh.material)?mesh.material.map(style):style(mesh.material);
 });}
 const vector=p=>new T.Vector3(p.x-450,p.z??p.altitude,p.y-330),radius=1.5,colliders=[];
 const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()};addEventListener('resize',resize);resize();
 // Start drawing immediately so the scene does not look blank while the 34 model parts load.
 const drawLoading=()=>{if(window.worldReady)return;const pos=vector(state),heading=(state.heading+cameraYawOffset)*Math.PI/180,p=pitch*Math.PI/180;camera.position.copy(pos);camera.lookAt(pos.clone().add(new T.Vector3(Math.sin(heading)*Math.cos(p),-Math.sin(p),-Math.cos(heading)*Math.cos(p))));renderer.render(scene,camera);requestAnimationFrame(drawLoading)};requestAnimationFrame(drawLoading);
 notice.hidden=false;notice.textContent='正在完整加载陆家嘴模型（含外围完整建筑）…';
 const files=await (await fetch('assets/model-parts.json?v=full1')).json(),models=new Array(files.length),loader=new GLTFLoader();let nextFile=0,loadedFiles=0;
 // Persist immutable model parts across page releases; unavailable storage falls back to HTTP.
 const modelCache=await globalThis.caches?.open('uav-model-full1').catch(()=>null);
 async function loadModel(file){
  const url=new URL('assets/'+file+'?v=full1',location.href).href;
  let response=await modelCache?.match(url).catch(()=>null);
  if(!response){response=await fetch(url);if(!response.ok)throw new Error('模型下载失败 '+response.status);if(modelCache)modelCache.put(url,response.clone()).catch(()=>{});}
  return loader.parseAsync(await response.arrayBuffer(),new URL('assets/',location.href).href);
 }

 // Keep the full mesh, but limit concurrent downloads/decodes so mobile browsers
 // do not receive all 218 MB at once and exhaust memory before the UI appears.
 const constrainedDevice=matchMedia('(max-width: 900px)').matches||(Number(navigator.deviceMemory)||8)<=4,loadConcurrency=Math.min(files.length,constrainedDevice?4:12);
 await Promise.all(Array.from({length:loadConcurrency},async()=>{while(nextFile<files.length){const index=nextFile++,file=files[index],model=await loadModel(file);models[index]=model;styleModel(model.scene);scene.add(model.scene);loadedFiles++;notice.textContent=`正在加载完整陆家嘴模型 ${loadedFiles}/${files.length} · 已显示 ${loadedFiles} 个分片`;await new Promise(resolve=>setTimeout(resolve,0));}}));
 notice.textContent='正在建立全场景碰撞结构…';await new Promise(resolve=>setTimeout(resolve,30));
 const meshes=[];for(const model of models){model.scene.updateMatrixWorld(true);model.scene.traverse(mesh=>{if(mesh.isMesh)meshes.push(mesh)});}let sliceStart=performance.now(),built=0;for(const mesh of meshes){const geometry=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);geometry.computeBoundingBox();const name=mesh.name;const label=name.includes('_tree_')?(name.includes('trunk')?'树干':'树冠'):name.includes('slope')?'缓坡':name.startsWith('source_1227')?'湖面（触水）':geometry.boundingBox.max.y>5?'建筑':'地面';const entityType=label==='建筑'?'building':label==='树干'||label==='树冠'?'tree':label==='缓坡'?'slope':label==='湖面（触水）'?'water':'ground';colliders.push({bvh:new MeshBVH(geometry,{maxLeafTris:12}),box:geometry.boundingBox.clone(),label,entityId:'collider-'+built+'-'+name,entityName:name,entityType});built++;if(performance.now()-sliceStart>24){notice.textContent=`正在准备飞行环境 ${built}/${meshes.length}`;await new Promise(resolve=>setTimeout(resolve,0));sliceStart=performance.now();}}
 const traffic=new T.Group();for(const angle of [0,Math.PI/2]){const arm=new T.Mesh(new T.BoxGeometry(2.6,.25,.25),new T.MeshStandardMaterial({color:'#ff6c35'}));arm.rotation.y=angle;traffic.add(arm)}traffic.add(new T.Mesh(new T.SphereGeometry(.5,12,8),new T.MeshStandardMaterial({color:'#ff9d60'})));scene.add(traffic);traffic.visible=false;
 // A screen-space cue preserves the physical 2.6 m target and its collision body.
 // It marks the target's reported position even when scene geometry hides the mesh.
 const trafficHud=document.createElement('section');trafficHud.className='traffic-awareness';trafficHud.hidden=true;trafficHud.setAttribute('aria-label','移动飞行物位置');trafficHud.innerHTML='<div class="traffic-target-ring" hidden aria-hidden="true"></div><div class="traffic-target-label" hidden><strong></strong><small></small></div><div class="traffic-target-edge" hidden><span class="traffic-target-arrow" aria-hidden="true">➤</span><span class="traffic-target-edge-copy"><strong></strong><span></span></span></div>';document.body.append(trafficHud);
 const trafficRing=trafficHud.querySelector('.traffic-target-ring'),trafficLabel=trafficHud.querySelector('.traffic-target-label'),trafficEdge=trafficHud.querySelector('.traffic-target-edge');
 const legacyTrafficMarker=document.getElementById('trafficMarker');if(legacyTrafficMarker)legacyTrafficMarker.hidden=true;
 const locateTraffic=document.createElement('button');locateTraffic.className='traffic-locate-button';locateTraffic.type='button';locateTraffic.textContent='定位飞行物';locateTraffic.title='将镜头转向移动飞行物的当前位置';locateTraffic.hidden=true;
 function focusTraffic(){
  if(!state.traffic)return false;
  const delta=vector(state.traffic).sub(vector(state)),yaw=Math.atan2(delta.x,-delta.z)*180/Math.PI;
  overview=false;viewButton.textContent='三维地图总览';cameraHeading=null;cameraPitch=null;
  setCamera({yawOffset:yaw-state.heading,pitch:Math.atan2(-delta.y,Math.hypot(delta.x,delta.z))*180/Math.PI,source:'locate-traffic',final:true},true);return true;
 }
 locateTraffic.onclick=focusTraffic;document.querySelector('.camera-strip').append(locateTraffic);
 let trafficSceneViewport=null,trafficSceneObstacles=[],nextTrafficMeasure=0,lastTrafficSight=null,trafficLineClear=false,nextTrafficLineCheck=0;
 function trafficVisibility(target){
  if(!lastTrafficSight||!target||!state.traffic||performance.now()-lastTrafficSight.at>400||Math.hypot(target.x-lastTrafficSight.target.x,target.y-lastTrafficSight.target.y)>8)return{visible:false,rendered:false,reason:'等待实际机载画面'};
  return{...lastTrafficSight};
 }
 const trafficBlockerSelectors='#highfiPrompt,#highfiActions,#cockpitRail,.copilot,.minimap,.map-steering,.direction-console,footer,.topbar,.camera-strip,.camera-tools,#destinationPanel,#trafficReadout,#editor,#freeMapWorkspacePanel';
 const copyRect=r=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom});
 function updateTrafficHud(now,dronePosition){
  const awareness=window.TrafficAwareness,ended=['complete','collision'].includes(state.status);locateTraffic.hidden=!state.traffic||ended;
  if(!state.traffic||!awareness||ended){trafficHud.hidden=true;lastTrafficSight=null;return;}
  if(now>=nextTrafficMeasure){
   nextTrafficMeasure=now+150;trafficSceneViewport=copyRect(renderer.domElement.getBoundingClientRect());
   const vv=window.visualViewport;if(vv&&Math.abs(vv.scale-1)<.02){trafficSceneViewport.left=Math.max(trafficSceneViewport.left,vv.offsetLeft);trafficSceneViewport.top=Math.max(trafficSceneViewport.top,vv.offsetTop);trafficSceneViewport.right=Math.min(trafficSceneViewport.right,vv.offsetLeft+vv.width);trafficSceneViewport.bottom=Math.min(trafficSceneViewport.bottom,vv.offsetTop+vv.height);}
   trafficSceneObstacles=Array.from(document.querySelectorAll(trafficBlockerSelectors)).filter(el=>{const style=getComputedStyle(el);return style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)!==0;}).map(el=>copyRect(el.getBoundingClientRect())).filter(r=>r.right>r.left&&r.bottom>r.top);
  }
  // Projection uses the canvas viewport; the HUD layout uses the visible viewport.
  const elements=camera.matrixWorld.elements,projection=awareness.projectTarget({target:traffic.position,origin:camera.position,referenceOrigin:dronePosition,right:{x:elements[0],y:elements[1],z:elements[2]},up:{x:elements[4],y:elements[5],z:elements[6]},forward:{x:-elements[8],y:-elements[9],z:-elements[10]},fovY:camera.fov,aspect:camera.aspect,near:camera.near,far:camera.far,viewport:{left:0,top:0,right:innerWidth,bottom:innerHeight}});
  const layout=awareness.layoutTarget({projection,viewport:trafficSceneViewport,obstacles:trafficSceneObstacles});
  if(now>=nextTrafficLineCheck){nextTrafficLineCheck=now+150;trafficLineClear=!window.worldCollision?.({x:state.x,y:state.y,z:state.altitude},{x:state.traffic.x,y:state.traffic.y,z:state.traffic.altitude});}
  lastTrafficSight={visible:!overview&&layout.mode==='target'&&trafficLineClear,rendered:false,at:now,target:{x:state.traffic.x,y:state.traffic.y},screenX:projection.screenX,screenY:projection.screenY,distance:projection.distance,bearing:projection.bearing,lineClear:trafficLineClear,viewMode:overview?'overview':'cockpit',camera:cameraPose()};
  trafficHud.hidden=layout.mode==='hidden';trafficHud.dataset.mode=layout.mode;trafficRing.hidden=trafficLabel.hidden=layout.mode!=='target';trafficEdge.hidden=layout.mode!=='edge';
  const distance=projection.distance.toFixed(0)+' m',bearing=String(Math.round(projection.bearing)%360).padStart(3,'0')+'°',prompt=document.body.classList.contains('highfi-live')&&state.trafficDecision?.phase==='decision'?'':awareness.decisionPrompt(state.trafficDecision);
  const minimalHud=document.body.classList.contains('highfi-live')&&document.body.dataset.satDisplay==='l1';trafficHud.setAttribute('aria-label',minimalHud?'移动飞行物':`移动飞行物 · 中心距 ${distance} · 方位 ${bearing}${layout.mode==='edge'?' · 视野外 · '+layout.direction:' · 目标位置'}`);
  if(layout.mode==='target'){
   trafficRing.style.left=layout.x+'px';trafficRing.style.top=layout.y+'px';trafficRing.style.width=trafficRing.style.height=layout.diameter+'px';trafficLabel.style.left=layout.label.left+'px';trafficLabel.style.top=layout.label.top+'px';trafficLabel.querySelector('strong').textContent=minimalHud?'移动飞行物':'移动飞行物 · '+distance;trafficLabel.querySelector('small').textContent=minimalHud?'':prompt;
  }else if(layout.mode==='edge'){
   trafficEdge.style.left=layout.x+'px';trafficEdge.style.top=layout.y+'px';trafficEdge.style.setProperty('--target-angle',layout.angle+'deg');trafficEdge.querySelector('strong').textContent=minimalHud?'移动飞行物':'移动飞行物 · '+layout.direction+' · '+distance;trafficEdge.querySelector('.traffic-target-edge-copy>span').textContent=minimalHud?'':prompt;
  }
 }
 addEventListener('resize',()=>nextTrafficMeasure=0);window.visualViewport?.addEventListener('resize',()=>nextTrafficMeasure=0);window.visualViewport?.addEventListener('scroll',()=>nextTrafficMeasure=0);
 const noFlyVolume=new T.Group(),noFlyWall=new T.Mesh(new T.CylinderGeometry(1,1,150,64,1,true),new T.MeshBasicMaterial({color:'#ff3d35',transparent:true,opacity:.16,side:T.DoubleSide,depthWrite:false}));noFlyVolume.add(noFlyWall);for(const y of [-75,75]){const ring=new T.Mesh(new T.TorusGeometry(1,.025,8,64),new T.MeshBasicMaterial({color:'#ff665d',transparent:true,opacity:.85,depthWrite:false}));ring.rotation.x=Math.PI/2;ring.position.y=y;noFlyVolume.add(ring)}scene.add(noFlyVolume);noFlyVolume.visible=false;
 // The same red volume includes a light footprint and hatch, matching the map
 // boundary without introducing another warning colour or a collision body.
 const noFlyFootprint=new T.Mesh(new T.CircleGeometry(1,64),new T.MeshBasicMaterial({color:0xff554d,transparent:true,opacity:.08,side:T.DoubleSide,depthWrite:false}));noFlyFootprint.rotation.x=-Math.PI/2;noFlyFootprint.position.y=-74.85;noFlyVolume.add(noFlyFootprint);
 const hatchPoints=[];for(let offset=-.75;offset<=.75;offset+=.25){const span=Math.sqrt(1-offset*offset),q=Math.SQRT1_2;hatchPoints.push(new T.Vector3((offset-span)*q,-74.8,(-offset-span)*q),new T.Vector3((offset+span)*q,-74.8,(-offset+span)*q));}noFlyVolume.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(hatchPoints),new T.LineBasicMaterial({color:0xff7770,transparent:true,opacity:.27,depthWrite:false})));
 window.worldCollision=(a,b)=>{
  const pa=vector(a),pb=vector(b),segment=new T.Line3(pa,pb),box=new T.Box3().setFromPoints([pa,pb]).expandByScalar(radius);let best=null;
  for(const c of colliders){if(!box.intersectsBox(c.box))continue;c.bvh.shapecast({intersectsBounds:bounds=>bounds.intersectsBox(box),intersectsTriangle:tri=>{
   if(tri.closestPointToSegment(segment)>radius)return false;
   let lo=0,hi=best?.t??1;const end=pa.clone().lerp(pb,hi),prefix=new T.Line3(pa,end);if(tri.closestPointToSegment(prefix)>radius)return false;
   for(let n=0;n<20;n++){const mid=(lo+hi)/2;prefix.end.copy(pa).lerp(pb,mid);if(tri.closestPointToSegment(prefix)<=radius)hi=mid;else lo=mid}
   if(!best||hi<best.t)best={t:Math.max(0,hi-1e-5),label:c.label};return false;
  }});}return best;
 };
 function nearest(p,category=null){const candidates=category?colliders.filter(c=>c.label===category):colliders;let seed=null,seedDistance=Infinity,best=null,bestDistance=Infinity;for(const c of candidates){const d=c.box.distanceToPoint(p);if(d<seedDistance){seed=c;seedDistance=d}}if(seed){const h=seed.bvh.closestPointToPoint(p,{},0,Infinity);if(h){best={...h,label:seed.label,collider:seed};bestDistance=h.distance}}for(const c of candidates){if(c===seed||c.box.distanceToPoint(p)>=bestDistance)continue;const h=c.bvh.closestPointToPoint(p,{},0,bestDistance);if(h&&h.distance<bestDistance){best={...h,label:c.label,collider:c};bestDistance=h.distance}}return best;}
 function clearanceResult(origin,hit){
  if(!hit)return {distance:Infinity,label:null};
  const c=hit.collider,result={distance:Math.max(0,hit.distance-radius),label:hit.label,entityId:c.entityId,entityName:c.entityName,entityType:c.entityType};
  if(hit.point&&Number.isFinite(hit.distance)){
   // The reported gap has always excluded the 1.5 m body radius. Measure from
   // that same body surface, stopping at the obstacle when already in contact.
   const surface=origin.clone(),delta=hit.point.clone().sub(origin),length=delta.length();if(length>0)surface.addScaledVector(delta,Math.min(radius,length)/length);
   const taskPoint=v=>({x:v.x+450,y:v.z+330,altitude:v.y});result.measurement={from:taskPoint(surface),to:taskPoint(hit.point)};
   // Use the exact nearest BVH triangle, never an inferred box or a screen
   // rectangle. Coordinates use the same world transform as collision checks.
   // Surface metadata is separate so existing {from,to} consumers stay intact.
   const geometry=c.bvh.geometry,position=geometry?.getAttribute('position'),index=geometry?.index,faceIndex=hit.faceIndex;
   if(position&&Number.isInteger(faceIndex)&&faceIndex>=0&&(faceIndex+1)*3<=(index?index.count:position.count)){
    const vertices=Array.from({length:3},(_,i)=>new T.Vector3().fromBufferAttribute(position,index?index.getX(faceIndex*3+i):faceIndex*3+i)),normal=new T.Vector3().subVectors(vertices[1],vertices[0]).cross(new T.Vector3().subVectors(vertices[2],vertices[0]));
    if(normal.lengthSq()>0&&vertices.every(v=>[v.x,v.y,v.z].every(Number.isFinite))){normal.normalize();result.surface={vertices:vertices.map(taskPoint),normal:{x:normal.x,y:normal.z,altitude:normal.y},faceIndex,entityId:c.entityId,entityName:c.entityName,entityType:c.entityType,label:c.label};}
   }
  }
  return result;
 };
 window.worldBuildingClearance=p=>{const origin=vector(p);return clearanceResult(origin,nearest(origin,'建筑'));};
 window.worldPointClearance=p=>{const origin=vector(p);return clearanceResult(origin,nearest(origin));};
 window.worldClearance=(a,b,step=5)=>{const pa=vector(a),pb=vector(b),sample=new T.Vector3(),distance=pa.distanceTo(pb),count=Math.max(1,Math.ceil(distance/Math.max(1,step)));let best={distance:Infinity,label:null,t:0};for(let i=0;i<=count;i++){const t=i/count,h=nearest(sample.lerpVectors(pa,pb,t));if(h&&h.distance-radius<best.distance)best={distance:Math.max(0,h.distance-radius),label:h.label,t}}return best};
 function rayDistance(p,d){const ray=new T.Ray(p,d);let best=null;for(const c of colliders){if(!ray.intersectsBox(c.box))continue;const h=c.bvh.raycastFirst(ray,T.DoubleSide);if(h&&h.distance<=200+radius&&(!best||h.distance<best.distance))best={...h,label:c.label};}return best;}
 // Query the actual surface below the drone once when automatic landing begins.
 window.worldLandingSurface=p=>{const hit=rayDistance(vector(p),new T.Vector3(0,-1,0));return hit?{altitude:hit.point.y,normalY:Math.abs(hit.face.normal.y),label:hit.label}:null};
 const reticle=document.querySelector('.reticle'),panel=document.createElement('section');panel.className='proximity-hud';panel.setAttribute('aria-label','碰撞体净距离，单位米');panel.innerHTML='<span class="proximity-unit">净距 · m</span><span class="proximity-boundary"></span><p class="closest-reading"></p><div class="proximity-grid"></div><p class="proximity-target"></p>';reticle.append(panel);
 const directions=[['前','front'],['右','right'],['后','back'],['左','left'],['上','up'],['下','down']];const rows=directions.map(([label,direction])=>{const div=document.createElement('div');div.className='proximity-reading';div.dataset.direction=direction;div.innerHTML=`<span>${label}</span><b>—</b>`;panel.querySelector('.proximity-grid').append(div);return div});const tag=document.createElement('div');tag.className='surface-distance';tag.hidden=true;document.body.append(tag);let closest=null,lastProbe=0;
 // Mavic 3E/3M reference model: DJI specifies 30 m minimum horizontal braking
 // distance at 21 m/s in Sport mode and 10 m vertically while climbing/descending.
 // Horizontal stopping distance is scaled with v^2; the warning line adds one
 // second of travel and never falls below DJI Pilot 2's 16 m obstacle display band.
 const horizontalLimits=speed=>{const v=Math.max(0,Math.min(21,Number(speed)||0)),danger=Math.max(5,30*(v/21)**2);return{danger,warning:Math.max(16,danger+v)}};
 const verticalLimits=speed=>{const v=Math.abs(Number(speed)||0),danger=v>.05?10:3;return{danger,warning:Math.max(10,danger+v)}};
 const tone=(d,limits)=>d<=limits.danger?'danger':d<=limits.warning?'warning':'normal';
 const flightSpeed=()=>state.status==='manual'?Math.max(0,state.manualSpeed||0):Math.max(0,state.speed||0);
 window.UAVSafetyBoundary={horizontalLimits,verticalLimits,reference:'DJI Mavic 3E/3M'};
 const viewButton=document.createElement('button');viewButton.textContent='三维地图总览';viewButton.onclick=()=>{overview=!overview;overviewBoundsKey='';viewButton.textContent=overview?'返回机载视角':'三维地图总览'};document.querySelector('.camera-strip').append(viewButton);
 window.flightView={update:s=>state=s,pitch:v=>setCamera({pitch:v}),setCamera,nudgeCamera:(yawDelta=0,pitchDelta=0)=>setCamera({yawOffset:cameraYawOffset+Number(yawDelta),pitch:pitch+Number(pitchDelta),source:'button'},true),getCamera:cameraPose,focusTraffic,trafficVisibility,capture:()=>renderer.domElement.toDataURL('image/png')};
 renderer.domElement.addEventListener('pointerdown',e=>{if((state.status!=='photo'&&!state.freeFlight)||e.button!==0||overview)return;e.preventDefault();viewDrag={id:e.pointerId,x:e.clientX,y:e.clientY,start:cameraPose()};renderer.domElement.setPointerCapture(e.pointerId);renderer.domElement.classList.add('camera-dragging')});
 renderer.domElement.addEventListener('pointermove',e=>{if(viewDrag?.id!==e.pointerId)return;e.preventDefault();setCamera({yawOffset:viewDrag.start.yawOffset-(e.clientX-viewDrag.x)*.22,pitch:viewDrag.start.pitch-(e.clientY-viewDrag.y)*.16,source:'drag'},true)});
 function endViewDrag(e){if(viewDrag?.id!==e.pointerId)return;setCamera({...cameraPose(),final:true,source:'drag'},true);viewDrag=null;renderer.domElement.classList.remove('camera-dragging')}
 renderer.domElement.addEventListener('pointerup',endViewDrag);renderer.domElement.addEventListener('pointercancel',endViewDrag);renderer.domElement.addEventListener('lostpointercapture',endViewDrag);

 // All task marks use actual world points. Screen coordinates are only produced
 // after the live camera matrix is current, never copied from a design mockup.
 const routeGuidance=createRouteGuidanceRenderer(T),highfiRouteGroup=routeGuidance.group;scene.add(highfiRouteGroup);
 const navigationRibbon=createNavigationRibbonRenderer(T);scene.add(navigationRibbon.group);
 const spatialStyle=document.createElement('style');spatialStyle.id='hf-world-mark-styles';spatialStyle.textContent=`
 .hf-world-layer{position:fixed;inset:0;pointer-events:none;z-index:17;color:#edf2ef;font:12px/17px "Microsoft YaHei",sans-serif}
 .hf-world-layer[hidden],.hf-world-tag[hidden]{display:none!important}
 .hf-world-tag{position:absolute;width:max-content;max-width:178px;transform:translate(-50%,-12px);text-align:center;text-shadow:0 1px 3px #122723;pointer-events:none}
 .hf-world-symbol{display:grid;place-items:center;width:24px;height:24px;margin:auto;border:1px solid #edf2efdc;border-radius:50%;background:#14242635;font-size:12px;line-height:22px}
 .hf-world-name{display:block;width:max-content;max-width:178px;margin:4px auto 0;padding:2px 5px;border-radius:3px;background:#1424268a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;line-height:17px}
 .hf-world-waypoint .hf-world-name{display:none}.hf-world-waypoint .hf-world-symbol{width:21px;height:21px;line-height:19px;font-size:11px;background:#18362c66}
 .hf-world-zone .hf-world-symbol{display:none}.hf-world-zone{transform:translate(-50%,-50%)}.hf-world-zone .hf-world-name{border-left:2px solid #ef7777;background:#582b2b90}
 .hf-world-landing .hf-world-symbol{width:30px;height:30px;line-height:28px;background:#14242620}
 .hf-world-clearance{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
 .hf-world-clearance[hidden],.hf-world-clearance [hidden]{display:none!important}.hf-world-clearance path{fill:none;stroke:#edf2efc9;stroke-width:1.2;stroke-linecap:butt}
 .hf-world-clearance .hf-clearance-margin{stroke:#edf2ef;stroke-width:2.2}.hf-world-clearance text{fill:#edf2ef;font:12px "Microsoft YaHei",sans-serif;text-anchor:middle;paint-order:stroke;stroke:#1427278c;stroke-width:3px;stroke-linejoin:round}
 .hf-world-clearance .hf-clearance-facade{fill:#edf2ef13;stroke:#edf2efb8;stroke-width:1.4;stroke-linejoin:round}
 .hf-world-clearance .hf-clearance-shadow{stroke:#132a2bd9;stroke-width:4;stroke-linecap:butt}
 .hf-world-clearance .hf-clearance-label-bg{fill:#14282ee8;stroke:none;rx:3px}
 .hf-world-clearance .hf-clearance-value{font-size:15px;font-weight:500;stroke:none;text-anchor:start}
 .hf-world-clearance .hf-clearance-requirement{font-size:12px;stroke:none;text-anchor:start}
 .hf-world-dynamic{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden}
 .hf-world-dynamic[hidden],.hf-world-dynamic [hidden]{display:none!important}
 .hf-world-dynamic path,.hf-world-dynamic circle{fill:none;stroke:#72e2ef;stroke-width:1.5;stroke-linecap:round}
 .hf-world-dynamic .hf-dynamic-link{stroke-width:1.2;stroke-dasharray:4 5;opacity:.8}
 .hf-world-dynamic .hf-dynamic-own,.hf-world-dynamic .hf-dynamic-target{stroke-dasharray:3 2}
 .hf-world-dynamic[data-kind="conflict"] .hf-dynamic-own{fill:#efaa45;stroke:#fff2d5;stroke-width:1.2;stroke-dasharray:none}
 .hf-world-dynamic[data-kind="conflict"] .hf-dynamic-target{stroke:#efaa45;stroke-width:2;stroke-dasharray:none;fill:#efaa451a}
 .hf-world-dynamic[data-kind="conflict"] .hf-dynamic-link{display:none}
 .hf-world-dynamic .hf-dynamic-symbol{fill:#33250f;stroke:none;font-size:13px;font-weight:700}
 .hf-world-dynamic .hf-dynamic-safe{fill:#72e2ef;stroke:#142727;stroke-width:1}
 .hf-world-dynamic .hf-dynamic-safe-text{fill:#b7f6f9}
 .hf-world-dynamic text{fill:#edf2ef;font:12px "Microsoft YaHei",sans-serif;text-anchor:middle;paint-order:stroke;stroke:#142727d9;stroke-width:3px;stroke-linejoin:round}
 `;document.head.append(spatialStyle);
 const spatialLayer=document.createElement('div');spatialLayer.className='hf-world-layer';spatialLayer.hidden=true;spatialLayer.setAttribute('aria-label','任务点与航段空间标注');document.body.append(spatialLayer);
 const navigationKey=document.createElement('div'),navigationOriginalKey=document.createElement('span'),navigationCandidateKey=document.createElement('span');navigationKey.className='hf-navigation-key';navigationKey.textContent='航线预览';navigationOriginalKey.className='hf-navigation-original-key';navigationOriginalKey.textContent='原';navigationCandidateKey.className='hf-navigation-candidate-key';navigationCandidateKey.textContent='建议';navigationKey.append(navigationOriginalKey,navigationCandidateKey);navigationKey.hidden=true;navigationKey.setAttribute('aria-label','航线对比预览：琥珀线为原航线，青色箭头为建议航线；不是当前建筑通道的实景描线');spatialLayer.append(navigationKey);
 const svgNode=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag),clearanceRuler=svgNode('svg'),clearanceLine=svgNode('path'),clearanceTicks=svgNode('path'),clearanceMargin=svgNode('path'),clearanceText=svgNode('text'),clearanceFacade=svgNode('path'),clearanceShadow=svgNode('path'),clearanceLabel=svgNode('g'),clearanceLabelBg=svgNode('rect'),clearanceValue=svgNode('text'),clearanceRequirement=svgNode('text'),setSvgHidden=(node,value)=>node.toggleAttribute('hidden',value);clearanceRuler.classList.add('hf-world-clearance');setSvgHidden(clearanceRuler,true);clearanceRuler.setAttribute('role','img');clearanceMargin.classList.add('hf-clearance-margin');clearanceFacade.classList.add('hf-clearance-facade');clearanceShadow.classList.add('hf-clearance-shadow');clearanceLabelBg.classList.add('hf-clearance-label-bg');clearanceValue.classList.add('hf-clearance-value');clearanceRequirement.classList.add('hf-clearance-requirement');clearanceLabel.append(clearanceLabelBg,clearanceValue,clearanceRequirement);clearanceRuler.append(clearanceFacade,clearanceShadow,clearanceLine,clearanceTicks,clearanceMargin,clearanceText,clearanceLabel);spatialLayer.append(clearanceRuler);
 const dynamicPreview=svgNode('svg'),dynamicLink=svgNode('path'),dynamicOwn=svgNode('path'),dynamicTarget=svgNode('circle'),dynamicText=svgNode('text'),dynamicSymbol=svgNode('text'),dynamicSafe=svgNode('circle'),dynamicSafeText=svgNode('text');dynamicPreview.classList.add('hf-world-dynamic');dynamicPreview.setAttribute('role','img');dynamicLink.classList.add('hf-dynamic-link');dynamicOwn.classList.add('hf-dynamic-own');dynamicTarget.classList.add('hf-dynamic-target');dynamicTarget.setAttribute('r','7');dynamicSymbol.classList.add('hf-dynamic-symbol');dynamicSymbol.textContent='!';dynamicSafe.classList.add('hf-dynamic-safe');dynamicSafe.setAttribute('r','3.5');dynamicSafeText.classList.add('hf-dynamic-safe-text');dynamicPreview.append(dynamicLink,dynamicOwn,dynamicTarget,dynamicText,dynamicSymbol,dynamicSafe,dynamicSafeText);setSvgHidden(dynamicPreview,true);spatialLayer.append(dynamicPreview);
 let clearanceSight={key:'',next:0,from:false,to:false,facade:false};
 const spatialMarks=new Map(),lineObjects=routeGuidance.lines;let highfiSpace=null,navigationModel=null,nextHighfiMeasure=0,highfiViewport=null,highfiCanvasRect=null,highfiBlockers=[],forecastSize={width:228,height:52},landingKey='',landingAltitude=null,forecastLineClear=true,visibleNavigationMarks=[],overviewBoundsKey='',overviewPose=null;
 const landingRing=new T.Mesh(new T.RingGeometry(4.5,5,48),new T.MeshBasicMaterial({color:0xedf2ef,transparent:true,opacity:.8,side:T.DoubleSide,depthWrite:false}));landingRing.rotation.x=-Math.PI/2;landingRing.visible=false;scene.add(landingRing);
 const spatialBlockerSelectors='#highfiPrompt,#highfiActions,#highfiEvidence,#hfRouteStrip,#hfTaskFlow,.minimap,.map-steering,.direction-console,footer,.topbar,.camera-strip,.camera-tools,#destinationPanel,#editor,#freeMapWorkspacePanel';
 const finitePoint=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
 const spatialAllowed=()=>!document.body.classList.contains('sat-editing')&&!document.body.classList.contains('free-map-workspace');
 const spatialMode=()=>document.body.dataset.satDisplay||highfiSpace?.mode||'l123';
 const intersectsRect=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
 const insideViewport=r=>highfiViewport&&r.left>=highfiViewport.left+8&&r.top>=highfiViewport.top+8&&r.right<=highfiViewport.right-8&&r.bottom<=highfiViewport.bottom-8;
 const clearOfUi=r=>insideViewport(r)&&!highfiBlockers.some(b=>intersectsRect(r,b));
 function projectWorldPoint(point,altitude=0){
  if(!finitePoint(point)||!Number.isFinite(altitude))return null;
  const projected=vector({x:point[0],y:point[1],altitude}).project(camera),r=highfiCanvasRect||renderer.domElement.getBoundingClientRect();
  if(!Number.isFinite(projected.x)||!Number.isFinite(projected.y)||projected.z<=-1||projected.z>=1||Math.abs(projected.x)>1||Math.abs(projected.y)>1)return null;
  return {x:r.left+(projected.x+1)*r.width/2,y:r.top+(1-projected.y)*r.height/2};
 }
 function spatialMark(key,kind,label,symbol=''){
  let mark=spatialMarks.get(key);if(!mark){const node=document.createElement('div'),circle=document.createElement('span'),name=document.createElement('span');node.className='hf-world-tag';circle.className='hf-world-symbol';name.className='hf-world-name';node.append(circle,name);node.hidden=true;spatialLayer.append(node);mark={node,circle,name};spatialMarks.set(key,mark);}
  mark.node.className='hf-world-tag hf-world-'+kind;if(mark.name.textContent!==label)mark.name.textContent=label;if(mark.circle.textContent!==symbol)mark.circle.textContent=symbol;mark.node.setAttribute('aria-label',label||symbol);return mark;
 }
 function setSpatialLine(key,segments,altitude,kind,planProjection=false){
  const color=kind==='candidate'||kind==='rerouted'?0x72e2ef:kind==='affected'?0xef7777:0xffce83,opacity=kind==='original'?.5:kind==='affected'||kind==='candidate'||kind==='rerouted'?.94:.8;
  const valid=segments?.length&&Number.isFinite(altitude),points=valid?(kind==='affected'?segments.flat():segments).map(p=>vector({x:p[0],y:p[1],altitude})):[];
  routeGuidance.setLine(key,points,{color,opacity,dashed:kind==='candidate',segments:kind==='affected',planProjection,projectionPlaneY:.2});
 }
 function highfiRoute(){
  const overlay=highfiSpace;navigationModel=navigationRibbon.update({overlay:{...overlay,mode:spatialMode(),overview,visible:spatialAllowed()&&!!overlay?.visible},state});visibleNavigationMarks=[];if(!spatialAllowed()||!overlay?.visible){highfiRouteGroup.visible=false;routeGuidance.setNavigationMarks([]);return;}highfiRouteGroup.visible=true;
  const mode=spatialMode(),route=(overlay.executingRoute||[]).filter(finitePoint),candidate=mode!=='l1'&&(overlay.candidateRoute||[]).filter(finitePoint),affected=mode!=='l1'?(overlay.affectedSegments||[overlay.affectedRoute]).filter(s=>Array.isArray(s)&&s.length===2&&s.every(finitePoint)):[],rerouted=!!overlay.rerouted||overlay.node==='N2'&&overlay.phase==='executing',original=mode!=='l1'&&rerouted?(overlay.originalRoute||[]).filter(finitePoint):[];
  const planProjection=isRoutePlanPreview({...overlay,mode},overview);highfiRouteGroup.userData={representation:planProjection?'screen-route-plan':'actual-flight-route',comparisonActive:!!overlay.comparisonActive};
  if(planProjection){for(const key of ['original','executing','candidate','affected'])setSpatialLine(key,null,overlay.altitude,key);routeGuidance.setNavigationMarks([]);highfiRouteGroup.visible=false;return;}
  setSpatialLine('original',original.length>1?original:null,overlay.altitude,'original',planProjection);setSpatialLine('executing',route.length>1?route:null,overlay.altitude,rerouted?'rerouted':'executing',planProjection);setSpatialLine('candidate',candidate?.length>1?candidate:null,overlay.altitude,'candidate',planProjection);setSpatialLine('affected',affected.length?affected:null,overlay.altitude,'affected',planProjection);
  for(const mark of (planProjection?[]:overlay.navigationMarks||[]).slice(0,2).sort((a,b)=>(b.source==='candidate')-(a.source==='candidate'))){
   if(!finitePoint(mark.point)||mode==='l1'&&mark.source==='candidate')continue;const altitude=Number.isFinite(mark.altitude)?mark.altitude:overlay.altitude,point={x:mark.point[0],y:mark.point[1],altitude},p=projectWorldPoint(mark.point,altitude),bounds=p&&{left:p.x-21,right:p.x+21,top:p.y-27,bottom:p.y+27};
   if(!p||!clearOfUi(bounds)||visibleNavigationMarks.some(n=>Math.abs(n.screenPoint.x-p.x)<42&&Math.abs(n.screenPoint.y-p.y)<54)||!clearancePointVisible(point))continue;
   visibleNavigationMarks.push({...mark,altitude,screenPoint:p,position:vector(point),color:mark.source==='candidate'||rerouted?0x72e2ef:0xffce83});
  }
  routeGuidance.setNavigationMarks(visibleNavigationMarks);routeGuidance.updateCamera(camera,{width:innerWidth,height:innerHeight});
 }
 function taskOverviewPose(){
  const overlay=highfiSpace||window.HighfiLive?.sceneOverlay?.(),routes=(overlay?.overviewRoutes||[overlay?.executingRoute,overlay?.candidateRoute,overlay?.originalRoute]).filter(Array.isArray),altitude=Number.isFinite(overlay?.altitude)?overlay.altitude:state.altitude,zone=overlay?.zone;
  const key=JSON.stringify([overlay?.node,overlay?.phase,routes.map(r=>r.slice(1)),zone,camera.fov,camera.aspect]);if(key===overviewBoundsKey&&overviewPose)return overviewPose;overviewBoundsKey=key;
  const points=routes.flat().filter(finitePoint).map(p=>vector({x:p[0],y:p[1],altitude}));points.push(vector(state));
  if(zone&&[zone.x,zone.y,zone.r].every(Number.isFinite)){const radius=zone.r+(zone.margin||0);for(const [dx,dy]of [[-1,-1],[-1,1],[1,-1],[1,1]])points.push(vector({x:zone.x+dx*radius,y:zone.y+dy*radius,altitude}));}
  overviewPose=computeRouteOverview(T,points,{fov:camera.fov,aspect:camera.aspect});return overviewPose;
 }
 function resetForecastAnchor(){const forecast=document.getElementById('highfiForecast');if(forecast){forecast.dataset.anchored='false';forecast.style.removeProperty('--hf-target-x');forecast.style.removeProperty('--hf-target-y');}}
 // Sight checks use exact surface rays, not the 1.5 m swept collision body:
 // a ray reaching its intended wall must not be mistaken for an obstruction.
 function clearancePointVisible(point,endpointEntityId=null){
  const destination=vector(point),delta=destination.clone().sub(camera.position),distance=delta.length();if(!Number.isFinite(distance)||distance<=camera.near)return false;
  const ray=new T.Ray(camera.position,delta.divideScalar(distance)),epsilon=.06;
  for(const collider of colliders){if(!ray.intersectsBox(collider.box))continue;const hit=collider.bvh.raycastFirst(ray,T.DoubleSide);if(!hit||hit.distance>distance+epsilon)continue;
   if(hit.distance<distance-epsilon)return false;
   if(endpointEntityId&&collider.entityId!==endpointEntityId&&hit.distance<distance-.005)return false;
  }
  return true;
 }
 function projectedClearanceFace(vertices){
  if(!Array.isArray(vertices)||vertices.length!==3)return null;
  let polygon=[];const viewport=highfiViewport||copyRect(renderer.domElement.getBoundingClientRect()),rect=highfiCanvasRect||renderer.domElement.getBoundingClientRect();
  for(const point of vertices){if(!point||![point.x,point.y,point.altitude].every(Number.isFinite))return null;const p=vector(point).project(camera);if(![p.x,p.y,p.z].every(Number.isFinite)||p.z<=-1||p.z>=1)return null;polygon.push({x:rect.left+(p.x+1)*rect.width/2,y:rect.top+(1-p.y)*rect.height/2});}
  // Clip the real projected triangle to the visible viewport, rather than
  // inventing a facade rectangle or pinning an off-screen point to an edge.
  for(const [axis,edge,keepGreater] of [['x',viewport.left,true],['x',viewport.right,false],['y',viewport.top,true],['y',viewport.bottom,false]]){
   const input=polygon;polygon=[];if(!input.length)break;
   for(let i=0;i<input.length;i++){const a=input[i],b=input[(i+1)%input.length],insideA=keepGreater?a[axis]>=edge:a[axis]<=edge,insideB=keepGreater?b[axis]>=edge:b[axis]<=edge;
    if(insideA)polygon.push(a);if(insideA!==insideB){const t=(edge-a[axis])/(b[axis]-a[axis]);polygon.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});}
   }
  }
  return polygon.length>=3?polygon:null;
 }
 function updateN2ClearanceRuler(overlay,c,a,b,now){
  if(spatialMode()==='l1')return;
  const key=JSON.stringify([c.from,c.to,c.entityId,c.surface?.faceIndex]);
  if(key!==clearanceSight.key||now>=clearanceSight.next){
   const vertices=c.entityType==='building'?c.surface?.vertices:null,from=clearancePointVisible(c.from),to=clearancePointVisible(c.to,c.entityId);let facade=false;
   if(from&&to&&vertices?.length===3){
    // Conservative face visibility: an obscured vertex, edge midpoint or
    // centroid suppresses the face fill while retaining a visible endpoint.
    const probes=vertices.concat(vertices.map((p,i)=>{const q=vertices[(i+1)%3];return{x:(p.x+q.x)/2,y:(p.y+q.y)/2,altitude:(p.altitude+q.altitude)/2};}),[{x:vertices.reduce((n,p)=>n+p.x,0)/3,y:vertices.reduce((n,p)=>n+p.y,0)/3,altitude:vertices.reduce((n,p)=>n+p.altitude,0)/3}]);
    facade=probes.every(p=>clearancePointVisible(p,c.entityId));
   }
   clearanceSight={key,next:now+120,from,to,facade};
  }
  if(!clearanceSight.from||!clearanceSight.to)return;
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);if(length<14)return;const nx=-dy/length,ny=dx/length,width=142,height=43,mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
  const lineBounds={left:Math.min(a.x,b.x)-7,right:Math.max(a.x,b.x)+7,top:Math.min(a.y,b.y)-7,bottom:Math.max(a.y,b.y)+7};if(!clearOfUi(lineBounds))return;
  const offset=Math.abs(nx)*width/2+Math.abs(ny)*height/2+9,candidates=[1,-1].map(side=>{const x=mx+side*nx*offset,y=my+side*ny*offset;return{left:x-width/2,top:y-height/2,right:x+width/2,bottom:y+height/2};}),label=candidates.find(clearOfUi);if(!label)return;
  const path='M'+a.x+' '+a.y+'L'+b.x+' '+b.y,tick=p=>'M'+(p.x-nx*6)+' '+(p.y-ny*6)+'L'+(p.x+nx*6)+' '+(p.y+ny*6),ticks=tick(a)+tick(b);
  clearanceShadow.setAttribute('d',path+ticks);setSvgHidden(clearanceShadow,false);clearanceLine.setAttribute('d',path);clearanceTicks.setAttribute('d',ticks);setSvgHidden(clearanceMargin,true);setSvgHidden(clearanceText,true);
  const face=clearanceSight.facade&&projectedClearanceFace(c.surface?.vertices);if(face){const faceBounds={left:Math.min(...face.map(p=>p.x)),right:Math.max(...face.map(p=>p.x)),top:Math.min(...face.map(p=>p.y)),bottom:Math.max(...face.map(p=>p.y))};if(clearOfUi(faceBounds)){clearanceFacade.setAttribute('d',face.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join('')+'Z');setSvgHidden(clearanceFacade,false);}}
  clearanceLabelBg.setAttribute('x',label.left);clearanceLabelBg.setAttribute('y',label.top);clearanceLabelBg.setAttribute('width',width);clearanceLabelBg.setAttribute('height',height);clearanceValue.setAttribute('x',label.left+7);clearanceValue.setAttribute('y',label.top+18);clearanceValue.textContent='航线净距 '+c.minimum.toFixed(1)+'m';clearanceRequirement.setAttribute('x',label.left+7);clearanceRequirement.setAttribute('y',label.top+35);clearanceRequirement.textContent='要求 ≥'+c.threshold.toFixed(1)+'m';setSvgHidden(clearanceLabel,false);
  clearanceRuler.setAttribute('aria-label','剩余航线第'+(c.routeSegment||'?')+'段的采样最小净距'+c.minimum.toFixed(1)+'米，要求至少'+c.threshold.toFixed(1)+'米；端点对应'+(c.entityType==='building'?'受检建筑表面':c.entityType==='tree'?'受检树木表面':'受检实体表面')+'，不是本机实时测距');setSvgHidden(clearanceRuler,false);
 }
 function updateClearanceRuler(overlay,now){
  const c=overlay?.clearance,valid=p=>p&&[p.x,p.y,p.altitude].every(Number.isFinite);setSvgHidden(clearanceRuler,true);
  setSvgHidden(clearanceFacade,true);setSvgHidden(clearanceShadow,true);setSvgHidden(clearanceLabel,true);setSvgHidden(clearanceText,false);
  if(!['N1','N2'].includes(overlay?.node)||!valid(c?.from)||!valid(c?.to)||!Number.isFinite(c.minimum)||!Number.isFinite(c.threshold)||c.minimum<=0||c.threshold<0)return;
  const a=projectWorldPoint([c.from.x,c.from.y],c.from.altitude),b=projectWorldPoint([c.to.x,c.to.y],c.to.altitude);if(!a||!b)return;
  if(overlay.node==='N2'){updateN2ClearanceRuler(overlay,c,a,b,now);return;}
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);if(length<14)return;let nx=-dy/length,ny=dx/length;if(ny>0){nx=-nx;ny=-ny;}
  const interpret=!!c.interpret&&spatialMode()!=='l1',label='净距'+c.minimum.toFixed(1)+'m'+(interpret?(c.minimum>=c.threshold?' ≥ ':' < '):'｜参考')+c.threshold.toFixed(1)+'m',x=(a.x+b.x)/2+nx*17,y=(a.y+b.y)/2+ny*17,labelWidth=Array.from(label).reduce((n,ch)=>n+(ch.charCodeAt(0)>255?12:7),0);
  const bounds={left:Math.min(a.x-8,b.x-8,x-labelWidth/2),right:Math.max(a.x+8,b.x+8,x+labelWidth/2),top:Math.min(a.y-8,b.y-8,y-14),bottom:Math.max(a.y+8,b.y+8,y+5)};if(!clearOfUi(bounds))return;
  const tick=(p,size)=>'M'+(p.x-nx*size)+' '+(p.y-ny*size)+'L'+(p.x+nx*size)+' '+(p.y+ny*size);let ticks=tick(a,7)+tick(b,7),margin='';
  // The reference tick is a world-distance fraction of this measured gap, not
  // a fixed screen mark. A reference beyond the obstacle has no false anchor.
  const ratio=c.threshold/c.minimum;if(ratio>=0&&ratio<=1){const ref={x:c.from.x+(c.to.x-c.from.x)*ratio,y:c.from.y+(c.to.y-c.from.y)*ratio,altitude:c.from.altitude+(c.to.altitude-c.from.altitude)*ratio},q=projectWorldPoint([ref.x,ref.y],ref.altitude);if(q){ticks+=tick(q,4);if(interpret)margin='M'+q.x+' '+q.y+'L'+b.x+' '+b.y;}}
  clearanceLine.setAttribute('d','M'+a.x+' '+a.y+'L'+b.x+' '+b.y);clearanceTicks.setAttribute('d',ticks);clearanceMargin.setAttribute('d',margin);setSvgHidden(clearanceMargin,!margin);clearanceText.setAttribute('x',x);clearanceText.setAttribute('y',y);if(clearanceText.textContent!==label)clearanceText.textContent=label;clearanceRuler.setAttribute('aria-label',label+'，当前已检查航段的实际建筑间隔');setSvgHidden(clearanceRuler,false);
 }
 function updateDynamicForecast(overlay){
  document.body.dataset.hfSpatialForecastVisible='none';
  setSvgHidden(dynamicPreview,true);
  setSvgHidden(dynamicSymbol,true);setSvgHidden(dynamicSafe,true);setSvgHidden(dynamicSafeText,true);dynamicPreview.setAttribute('data-kind','closest-approach');dynamicPreview.setAttribute('data-representation','world-future-positions');
  if(overlay?.comparisonActive&&overlay.phase==='choice'){updateDecisionForecast(overlay);return;}
  const f=overlay?.dynamicForecast,valid=p=>p&&[p.x,p.y,p.altitude].every(Number.isFinite);
  if(overlay?.node!=='N4'||overlay.visible===false||spatialMode()!=='l123'||!valid(f?.own)||!valid(f?.target)||![f.seconds,f.distance,f.threshold,f.checkedAt].every(Number.isFinite)||f.seconds<0||f.distance<0||f.threshold<=0||f.checkedAt<0)return;
  // Both ghosts must belong to the same supplied closest-approach result.
  // A mismatched number/pair is withdrawn; the view never recomputes motion.
  const gap=Math.hypot(f.own.x-f.target.x,f.own.y-f.target.y,f.own.altitude-f.target.altitude);if(Math.abs(gap-f.distance)>Math.max(1e-6,gap*1e-6))return;
  const a=projectWorldPoint([f.own.x,f.own.y],f.own.altitude),b=projectWorldPoint([f.target.x,f.target.y],f.target.altitude);if(!a||!b||!clearancePointVisible(f.own)||!clearancePointVisible(f.target))return;
  const span=Math.hypot(b.x-a.x,b.y-a.y),viewportWidth=highfiViewport?highfiViewport.right-highfiViewport.left:0;
  // A small, endpoint-anchored preview must not become another horizon bar.
  // If this view cannot contain it, retain the numerical forecast elsewhere
  // rather than clipping either ghost to a fabricated screen-edge location.
  if(!viewportWidth||span>Math.min(320,viewportWidth*.4))return;
  const bounds={left:Math.min(a.x,b.x)-10,right:Math.max(a.x,b.x)+10,top:Math.min(a.y,b.y)-10,bottom:Math.max(a.y,b.y)+10};if(!clearOfUi(bounds))return;
  const label=Math.ceil(f.seconds)+'秒后 · '+f.distance.toFixed(1)+'m',width=Array.from(label).reduce((n,ch)=>n+(ch.charCodeAt(0)>255?12:7),0)+8,mx=(a.x+b.x)/2;
  const places=[{x:mx,y:Math.min(a.y,b.y)-17},{x:mx,y:Math.max(a.y,b.y)+25}],spot=places.find(p=>clearOfUi({left:p.x-width/2,right:p.x+width/2,top:p.y-14,bottom:p.y+5}));if(!spot)return;
  const corners=p=>'M'+(p.x-8)+' '+(p.y-3)+'V'+(p.y-8)+'H'+(p.x-3)+'M'+(p.x+3)+' '+(p.y-8)+'H'+(p.x+8)+'V'+(p.y-3)+'M'+(p.x+8)+' '+(p.y+3)+'V'+(p.y+8)+'H'+(p.x+3)+'M'+(p.x-3)+' '+(p.y+8)+'H'+(p.x-8)+'V'+(p.y+3);
  dynamicOwn.setAttribute('d',corners(a));dynamicTarget.setAttribute('cx',b.x);dynamicTarget.setAttribute('cy',b.y);dynamicTarget.setAttribute('r','7');dynamicLink.setAttribute('d','M'+a.x+' '+a.y+'L'+b.x+' '+b.y);dynamicText.setAttribute('x',spot.x);dynamicText.setAttribute('y',spot.y);dynamicText.textContent=label;for(const node of [dynamicOwn,dynamicTarget,dynamicLink,dynamicText])setSvgHidden(node,false);
  dynamicPreview.setAttribute('data-checked-at',f.checkedAt);dynamicPreview.setAttribute('aria-label',Math.ceil(f.seconds)+'秒后同一时刻的预测位置：方括号为本机，圆环为移动飞行物，预计间隔'+f.distance.toFixed(1)+'米，要求至少'+f.threshold.toFixed(1)+'米；不是实际位置');setSvgHidden(dynamicPreview,false);
 }
 function updateNavigationKey(overlay){
  navigationKey.hidden=true;if(overlay?.visible===false||spatialMode()==='l1'||!navigationModel?.transform||navigationModel.representation!=='perspective-route-comparison-preview')return;
  const point=mapNavigationPreviewPoint(navigationModel.transform,navigationModel.transform.origin),p=point&&projectWorldPoint(point,navigationModel.altitude);if(!p)return;
  const y=p.y+12,r={left:p.x-94,right:p.x+94,top:y,bottom:y+20};if(!clearOfUi(r))return;navigationKey.style.left=p.x+'px';navigationKey.style.top=y+'px';navigationKey.hidden=false;
 }
 function updateDecisionForecast(overlay){
  if(overlay?.node!=='N4'||overlay.visible===false||spatialMode()!=='l123'||!navigationModel?.transform||navigationModel.mode!=='l123')return;
  const valid=p=>p&&[p.x,p.y,p.altitude].every(Number.isFinite),packet=f=>{if(!valid(f?.own)||!valid(f?.target)||![f.seconds,f.distance,f.threshold,f.checkedAt].every(Number.isFinite)||f.seconds<0||f.distance<0||f.threshold<=0||f.checkedAt<0)return false;const gap=Math.hypot(f.own.x-f.target.x,f.own.y-f.target.y,f.own.altitude-f.target.altitude);return Math.abs(gap-f.distance)<=Math.max(1e-6,gap*1e-6);};
  const project=p=>{const point=mapNavigationPreviewPoint(navigationModel.transform,[p.x,p.y]);return point&&projectWorldPoint(point,navigationModel.altitude);},risk=overlay.conflictForecast,selected=overlay.dynamicForecast;
  let riskLabel=null,safeLabel=null,riskPoint=null,safePoint=null;
  const labelAt=(p,label,blocked=[])=>{const width=Array.from(label).reduce((n,ch)=>n+(ch.charCodeAt(0)>255?12:7),0)+8;for(const dy of [-23,32]){const spot={x:p.x,y:p.y+dy},bounds={left:spot.x-width/2,right:spot.x+width/2,top:spot.y-14,bottom:spot.y+5};if(clearOfUi(bounds)&&!blocked.some(r=>bounds.left<r.right&&bounds.right>r.left&&bounds.top<r.bottom&&bounds.bottom>r.top))return {...spot,bounds};}return null;};
  if(packet(risk)&&risk.source==='original'&&risk.conflict===true&&risk.distance<risk.threshold){
   const p=project(risk.own),label='预测冲突 · '+Math.ceil(risk.seconds)+'s',spot=p&&labelAt(p,label);
   if(p&&spot&&clearOfUi({left:p.x-17,right:p.x+17,top:p.y-17,bottom:p.y+17})){
    riskPoint=p;riskLabel=spot;dynamicPreview.setAttribute('data-kind','conflict');dynamicOwn.setAttribute('d','M'+p.x+' '+(p.y-10)+'L'+(p.x+9)+' '+(p.y+7)+'L'+(p.x-9)+' '+(p.y+7)+'Z');dynamicTarget.setAttribute('cx',p.x);dynamicTarget.setAttribute('cy',p.y);dynamicTarget.setAttribute('r','16');dynamicLink.setAttribute('d','');dynamicText.setAttribute('x',spot.x);dynamicText.setAttribute('y',spot.y);dynamicText.textContent=label;dynamicSymbol.setAttribute('x',p.x);dynamicSymbol.setAttribute('y',p.y+5);setSvgHidden(dynamicSymbol,false);
   }
  }
  if(packet(selected)&&selected.source==='selected'&&!selected.conflict&&selected.distance>=selected.threshold&&(!riskLabel||selected.checkedAt===risk.checkedAt)){
   const p=project(selected.own),label='↔ '+selected.distance.toFixed(1)+'m',spot=p&&labelAt(p,label,riskLabel?[riskLabel.bounds]:[]);
   if(p&&spot&&clearOfUi({left:p.x-6,right:p.x+6,top:p.y-6,bottom:p.y+6})&&(!riskPoint||Math.hypot(p.x-riskPoint.x,p.y-riskPoint.y)>28)){
    safePoint=p;safeLabel=spot;dynamicSafe.setAttribute('cx',p.x);dynamicSafe.setAttribute('cy',p.y);dynamicSafeText.setAttribute('x',spot.x);dynamicSafeText.setAttribute('y',spot.y);dynamicSafeText.textContent=label;setSvgHidden(dynamicSafe,false);setSvgHidden(dynamicSafeText,false);
   }
  }
  setSvgHidden(dynamicOwn,!riskLabel);setSvgHidden(dynamicTarget,!riskLabel);setSvgHidden(dynamicLink,true);setSvgHidden(dynamicText,!riskLabel);
  if(!riskLabel&&!safeLabel)return;document.body.dataset.hfSpatialForecastVisible=riskLabel&&safeLabel?'both':'partial';
  const summary=[riskLabel?'原航线'+Math.ceil(risk.seconds)+'秒后预计间隔'+risk.distance.toFixed(1)+'米，低于'+risk.threshold.toFixed(1)+'米要求，三角标识预测冲突位置':null,safeLabel?'建议航线预计最近间隔'+selected.distance.toFixed(1)+'米':null].filter(Boolean).join('；');
  dynamicPreview.setAttribute('data-representation','route-comparison-forecast');dynamicPreview.setAttribute('data-checked-at',riskLabel?risk.checkedAt:selected.checkedAt);dynamicPreview.setAttribute('aria-label',summary+'；标记位于航线对比预览中，不是飞行物实际位置，也不表示碰撞已经发生');setSvgHidden(dynamicPreview,false);
 }
 function measureHighfiSpace(now){
  if(now<nextHighfiMeasure)return;nextHighfiMeasure=now+200;highfiSpace=window.HighfiLive?.sceneOverlay?.()||null;
  highfiCanvasRect=renderer.domElement.getBoundingClientRect();highfiViewport=copyRect(highfiCanvasRect);clearanceRuler.setAttribute('viewBox','0 0 '+innerWidth+' '+innerHeight);dynamicPreview.setAttribute('viewBox','0 0 '+innerWidth+' '+innerHeight);const vv=window.visualViewport;if(vv&&Math.abs(vv.scale-1)<.02){highfiViewport.left=Math.max(highfiViewport.left,vv.offsetLeft);highfiViewport.top=Math.max(highfiViewport.top,vv.offsetTop);highfiViewport.right=Math.min(highfiViewport.right,vv.offsetLeft+vv.width);highfiViewport.bottom=Math.min(highfiViewport.bottom,vv.offsetTop+vv.height);}
  highfiBlockers=Array.from(document.querySelectorAll(spatialBlockerSelectors)).filter(el=>{const style=getComputedStyle(el);return !el.hidden&&style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)!==0;}).map(el=>copyRect(el.getBoundingClientRect())).filter(r=>r.right>r.left&&r.bottom>r.top);
  const target=highfiSpace?.target,isLanding=target?.kind==='landing'&&finitePoint(target.point),key=isLanding?JSON.stringify(target.point):'';
  if(key!==landingKey){landingKey=key;landingAltitude=null;if(isLanding){const queryAltitude=Math.max(Number.isFinite(target.altitude)?target.altitude:0,Number.isFinite(state.altitude)?state.altitude:60)+80,surface=window.worldLandingSurface?.({x:target.point[0],y:target.point[1],altitude:queryAltitude});if(surface&&Number.isFinite(surface.altitude))landingAltitude=surface.altitude;}}
  const active=new Set();if(target&&finitePoint(target.point)){const mark=spatialMark('target',isLanding?'landing':'target',String(target.label||''),isLanding?'E':'');mark.point=target.point;mark.altitude=isLanding?landingAltitude:target.altitude??highfiSpace.altitude;active.add('target');}
  if(highfiSpace?.zone){const zone=highfiSpace.zone,mark=spatialMark('zone','zone','临时禁飞区');mark.point=[zone.x,zone.y];mark.altitude=Number.isFinite(highfiSpace.altitude)?highfiSpace.altitude:60;active.add('zone');}
  if(highfiSpace?.mode!=='l1'&&!isRoutePlanPreview({...highfiSpace,mode:spatialMode()},overview))for(const [i,point]of (highfiSpace?.waypoints||[]).entries()){if(!finitePoint(point.point))continue;const key='waypoint-'+i,mark=spatialMark(key,'waypoint',String(point.label||''),String(point.label||i+1).replace(/[^0-9A-Za-z]/g,'').slice(0,3)||String(i+1));mark.point=point.point;mark.altitude=point.altitude??highfiSpace.altitude;active.add(key);}
  for(const [key,mark]of spatialMarks){mark.active=active.has(key);if(!mark.active)mark.node.hidden=true;}
  const forecast=document.getElementById('highfiForecast');if(forecast&&!forecast.hidden){const r=forecast.getBoundingClientRect();if(r.width>0)forecastSize={width:r.width,height:r.height||52};}
  forecastLineClear=true;const anchor=highfiSpace?.forecastAnchor;if(anchor&&finitePoint(anchor.point)&&Number.isFinite(anchor.altitude)){const origin={x:camera.position.x+450,y:camera.position.z+330,z:camera.position.y},hit=window.worldCollision?.(origin,{x:anchor.point[0],y:anchor.point[1],z:anchor.altitude});forecastLineClear=!hit||hit.t>=.985;}
 }
 function updateHighfiSpatial(now){
  measureHighfiSpace(now);const overlay=highfiSpace,visible=spatialAllowed()&&!!overlay?.visible;spatialLayer.hidden=!visible;landingRing.visible=false;if(!visible){document.body.dataset.hfSpatialForecastVisible='none';navigationKey.hidden=true;setSvgHidden(clearanceRuler,true);setSvgHidden(dynamicPreview,true);resetForecastAnchor();return;}
  updateClearanceRuler(overlay,now);
  updateDynamicForecast(overlay);
  updateNavigationKey(overlay);
  const mode=spatialMode();for(const [key,mark]of spatialMarks){if(!mark.active)continue;const hasGate=visibleNavigationMarks.some(n=>Math.hypot(n.point[0]-mark.point[0],n.point[1]-mark.point[1])<.5&&Math.abs(n.altitude-mark.altitude)<.5);mark.circle.style.visibility=hasGate?'hidden':'';if(hasGate&&key.startsWith('waypoint-')||mode==='l1'&&(key.startsWith('waypoint-')||key==='target'&&overlay.node==='N4')){mark.node.hidden=true;continue;}const p=projectWorldPoint(mark.point,mark.altitude),r=p&&{left:p.x-90,top:p.y-14,right:p.x+90,bottom:p.y+(mark.node.classList.contains('hf-world-waypoint')?14:40)};mark.node.hidden=!p||!clearOfUi(r);if(!mark.node.hidden){mark.node.style.left=p.x+'px';mark.node.style.top=p.y+'px';}}
  if(overlay.target?.kind==='landing'&&landingAltitude!==null){landingRing.visible=true;landingRing.position.copy(vector({x:overlay.target.point[0],y:overlay.target.point[1],altitude:landingAltitude+.12}));}
  const forecast=document.getElementById('highfiForecast'),anchor=overlay.forecastAnchor,p=anchor&&projectWorldPoint(anchor.point,anchor.altitude),r=p&&{left:p.x-forecastSize.width/2,top:p.y+40,right:p.x+forecastSize.width/2,bottom:p.y+40+forecastSize.height};
  if(!forecast||forecast.hidden||mode!=='l123'||!p||!forecastLineClear||!clearOfUi(r)){resetForecastAnchor();return;}
  forecast.dataset.anchored='true';forecast.style.setProperty('--hf-target-x',p.x+'px');forecast.style.setProperty('--hf-target-y',p.y+'px');
 }
 const invalidateHighfiMeasure=()=>nextHighfiMeasure=0;addEventListener('resize',invalidateHighfiMeasure);window.visualViewport?.addEventListener('resize',invalidateHighfiMeasure);window.visualViewport?.addEventListener('scroll',invalidateHighfiMeasure);document.addEventListener('click',()=>setTimeout(invalidateHighfiMeasure,0));
 // Optional read-only bridge for other target labels; it never changes the view.
 window.flightView.projectPoint=({point,altitude=0}={})=>projectWorldPoint(point,altitude);
 window.flightView.isOverview=()=>overview;

 function draw(now){requestAnimationFrame(draw);const pos=vector(state),targetHeading=(state.heading+cameraYawOffset)*Math.PI/180,dt=lastFrame?Math.min(.1,(now-lastFrame)/1000):0;lastFrame=now;
  cameraHeading=cameraHeading===null?targetHeading:FlightControls.smoothHeading(cameraHeading,targetHeading,dt*(state.cameraTrackingRate||1),95,5);const heading=cameraHeading,targetPitch=pitch*Math.PI/180;
  cameraPitch=cameraPitch===null?targetPitch:FlightControls.smoothHeading(cameraPitch,targetPitch,dt,60,4);
  if(overview){measureHighfiSpace(now);const pose=taskOverviewPose();if(pose){camera.position.copy(pose.position);camera.lookAt(pose.target);if(camera.far!==pose.far){camera.far=pose.far;camera.updateProjectionMatrix();}}}else{if(camera.far!==2200){camera.far=2200;camera.updateProjectionMatrix();}camera.position.copy(pos);const p=cameraPitch;camera.lookAt(pos.clone().add(new T.Vector3(Math.sin(heading)*Math.cos(p),-Math.sin(p),-Math.cos(heading)*Math.cos(p))))}
  camera.updateMatrixWorld();measureHighfiSpace(now);highfiRoute();updateHighfiSpatial(now);
  traffic.visible=!!state.traffic;if(state.traffic)traffic.position.copy(vector(state.traffic));const zone=highfiSpace?.zone||state.noFlyZone;noFlyVolume.visible=!!zone&&spatialAllowed()&&(!highfiSpace||highfiSpace.visible);if(zone){const r=zone.r+(zone.margin||0);noFlyVolume.position.copy(vector({x:zone.x,y:zone.y,z:75}));noFlyVolume.scale.set(r,1,r)}updateTrafficHud(now,pos);
  if(now-lastProbe>200){lastProbe=now;const horizontal=horizontalLimits(flightSpeed()),vertical=verticalLimits(state.verticalSpeed),conservative={danger:Math.max(horizontal.danger,vertical.danger),warning:Math.max(horizontal.warning,vertical.warning)};panel.querySelector('.proximity-boundary').textContent=`制动 ${horizontal.danger.toFixed(1)} · 预警 ${horizontal.warning.toFixed(1)}`;panel.title=`Mavic 3E/3M 参考边界｜水平速度 ${flightSpeed().toFixed(1)} m/s｜红色 ≤ ${horizontal.danger.toFixed(1)} m｜橙色 ≤ ${horizontal.warning.toFixed(1)} m｜绿色 > ${horizontal.warning.toFixed(1)} m`;closest=nearest(pos);const read=panel.querySelector('.closest-reading');if(closest){const d=Math.max(0,closest.distance-radius);read.textContent=state.landed?`已着陆 · ${closest.label}`:`最近${closest.label} ${d.toFixed(1)} m`;read.dataset.tone=state.landed?'normal':tone(d,conservative)}
   [0,90,180,270,'up','down'].forEach((angle,i)=>{const a=heading+(Number(angle)||0)*Math.PI/180,direction=i<4?new T.Vector3(Math.sin(a),0,-Math.cos(a)):new T.Vector3(0,i===4?1:-1,0),h=rayDistance(pos,direction),d=h?Math.max(0,h.distance-radius):Infinity,limits=i<4?horizontal:vertical;rows[i].querySelector('b').textContent=state.landed&&i===5?'已接地':h?d.toFixed(1):'>200';rows[i].dataset.tone=state.landed&&i===5?'normal':h?tone(d,limits):'normal'});
   const readTraffic=panel.querySelector('.proximity-target');if(state.traffic){const d=Math.max(0,pos.distanceTo(vector(state.traffic))-radius*2),relativeSpeed=flightSpeed()+Math.hypot(state.traffic.vx||0,state.traffic.vy||0),trafficLimits=horizontalLimits(relativeSpeed);readTraffic.textContent='机体净距 '+d.toFixed(1)+' m';readTraffic.dataset.tone=tone(d,trafficLimits);readTraffic.title=`此处为机体表面净距；AI面板为中心间隔。相对闭合速度按 ${relativeSpeed.toFixed(1)} m/s 保守估计`}else{readTraffic.textContent='移动目标：无';readTraffic.dataset.tone='unknown';readTraffic.title=''};
  }
  tag.hidden=true;if(closest){const projection=closest.point.clone().project(camera);if(Math.abs(projection.x)<.95&&Math.abs(projection.y)<.9&&projection.z>-1&&projection.z<1){const limits=horizontalLimits(flightSpeed());tag.style.left=(projection.x+1)*innerWidth/2+'px';tag.style.top=(1-projection.y)*innerHeight/2+'px';tag.textContent=state.landed?`${closest.label} · 已着陆`:`${closest.label} · ${Math.max(0,closest.distance-radius).toFixed(1)} m`;tag.dataset.tone=state.landed?'normal':tone(closest.distance-radius,limits);tag.hidden=false}}
  renderer.render(scene,camera);
  if(lastTrafficSight)lastTrafficSight.rendered=traffic.visible;
 }

 if(new URLSearchParams(location.search).has('qa')){
  const cases=[{"name": "tree sweep", "a": {"x": 464.60179247670806, "y": 504.04996471998845, "z": 2.089772412264062}, "b": {"x": 484.60179247670806, "y": 504.04996471998845, "z": 2.089772412264062}, "expected": ["树干", "树冠"]}, {"name": "hill descent", "a": {"x": 380, "y": 520, "z": 10}, "b": {"x": 380, "y": 520, "z": 0}, "expected": ["缓坡"]}, {"name": "building sweep", "a": {"x": 110, "y": 200, "z": 60}, "b": {"x": 790, "y": 200, "z": 60}, "expected": ["建筑"]}, {"name": "lake descent", "a": {"x": 450, "y": 380, "z": 60}, "b": {"x": 450, "y": 380, "z": -2}, "expected": ["湖面（触水）"]}];const results=cases.map(test=>{const hit=window.worldCollision(test.a,test.b);let clearance=null;if(hit){const a=vector(test.a),b=vector(test.b),q=a.lerp(b,hit.t),n=nearest(q);clearance=n?n.distance-radius:null}return {name:test.name,hit,clearance,pass:!!hit&&test.expected.includes(hit.label)&&Math.abs(clearance)<.05}});
  for(let i=0;i<4;i++){const a=Sequence.points[i].point,b=Sequence.points[i+1].point;results.push({name:'route '+i,pass:!window.worldCollision({x:a[0],y:a[1],z:60},{x:b[0],y:b[1],z:60})})}
  const n1=Sequence.make(0,Sequence.points[0].point,82),clearances=n1.route.slice(1).map((p,i)=>window.worldClearance({x:n1.route[i][0],y:n1.route[i][1],z:60},{x:p[0],y:p[1],z:60},3).distance),minimum=Math.min(...clearances);results.push({name:'N1 warning clearance',minimum,threshold:21.8,segments:clearances,pass:minimum>21.8});
  const n2=Sequence.make(1,Sequence.points[1].point,82),searchStats=[];let zone=null,detours=[];
  for(const probe of Array.from({length:21},(_,i)=>i/20)){const trialZone=Sequence.n2DynamicNoFlyZone(n2.route,n2.plannedNoFlyZone.revealProgress,()=>probe),trigger=UAV.sample(n2.route,trialZone.triggerProgress),trialDetours=Sequence.n2Detours([trigger.x,trigger.y],n2.destination.point,trialZone,n2.route),trialStats=trialDetours.map(route=>{const distances=route.slice(1).map((p,j)=>window.worldClearance({x:route[j][0],y:route[j][1],z:60},{x:p[0],y:p[1],z:60},3).distance),valid=UAV.validate(route,{...n2,hazard:trialZone},60,12).length===0&&!route.slice(1).some((p,j)=>window.worldCollision({x:route[j][0],y:route[j][1],z:60},{x:p[0],y:p[1],z:60}));return{route,minimum:Math.min(...distances),valid}}),safe=trialStats.filter(item=>item.valid&&item.minimum>21.8).map(item=>item.route);searchStats.push({probe,count:safe.length,bestClearance:Math.max(...trialStats.filter(item=>item.valid).map(item=>item.minimum),0)});if(safe.length){zone=trialZone;detours=safe.slice(0,2);break}}
  zone=zone||Sequence.n2DynamicNoFlyZone(n2.route,n2.plannedNoFlyZone.revealProgress,()=>.5);const n2Routes=[n2.initialRoute,...detours];results.push({name:'N2 valid detour candidates',count:detours.length,searchStats,pass:detours.length>0});for(const [i,route] of n2Routes.entries()){const collisions=route.slice(1).map((p,j)=>window.worldCollision({x:route[j][0],y:route[j][1],z:60},{x:p[0],y:p[1],z:60})),clearances=route.slice(1).map((p,j)=>window.worldClearance({x:route[j][0],y:route[j][1],z:60},{x:p[0],y:p[1],z:60},3).distance),zoneDistances=i?route.slice(1).map((p,j)=>UAV.distanceToSegment([zone.x,zone.y],route[j],p)):[];results.push({name:['N2 normal route','N2 AI detour','N2 alternate detour'][i],collisions,clearances,zoneDistances,pass:collisions.every(x=>!x)&&Math.min(...clearances)>21.8&&(!i||Math.min(...zoneDistances)>zone.r+zone.margin)})}
  const report=document.createElement('pre');report.id='modelQa';report.hidden=true;report.textContent=JSON.stringify(results);document.body.append(report);host.dataset.qaPassed=String(results.every(r=>r.pass));
 }
host.dataset.worldSource='Lujiazui fixed mesh';host.dataset.colliderCount=colliders.length;window.worldReady=true;notice.hidden=true;notice.textContent='陆家嘴实体场景已就绪 · 树林与缓坡为实验补建';window.dispatchEvent(new Event('world-ready'));requestAnimationFrame(draw);
}catch(e){notice.hidden=false;notice.textContent='模型加载失败：'+e.message;host.dataset.worldError=e.message;console.error(e)}

