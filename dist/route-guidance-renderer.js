// View-only guidance. Actual routes and waypoints retain true world points.
// An explicitly selected plan preview may use a horizontal footprint; its
// geometry and metadata are kept distinct from the real flight altitude.
export function isRoutePlanPreview(overlay,overview=false){
 const valid=route=>Array.isArray(route)&&route.length>=2&&route.every(p=>Array.isArray(p)&&p.length>=2&&p.slice(0,2).every(Number.isFinite));
 return !overview&&overlay?.visible!==false&&overlay?.comparisonActive===true&&overlay.phase==='choice'&&['l12','l123'].includes(overlay.mode)&&valid(overlay.executingRoute)&&valid(overlay.candidateRoute);
}
export function projectRouteFootprint(points,planeHeight=.2){
 if(!Number.isFinite(planeHeight)||!Array.isArray(points)||!points.every(p=>p&&[p.x,p.y,p.z].every(Number.isFinite)))return[];
 return points.map(p=>({x:p.x,y:planeHeight,z:p.z}));
}
export function createRouteGuidanceRenderer(T){
 const group=new T.Group(),lines=new Map(),marks=new Map();group.name='actual-route-guidance';
 const resolution=new T.Vector2(1,1),width=3,outlineWidth=6;
 const lineVertex=`
  uniform vec2 uResolution;uniform float uWidth;uniform float uNear;
  attribute vec3 segmentStart;attribute vec3 segmentEnd;
  attribute float along;attribute float side;
  varying float vArc;varying float vClipW;varying float vVisible;
  void main(){
   vec4 a=modelViewMatrix*vec4(segmentStart,1.0),b=modelViewMatrix*vec4(segmentEnd,1.0);
   float nearPlane=-max(uNear,0.001);vVisible=1.0;
   if(a.z>nearPlane&&b.z>nearPlane){gl_Position=vec4(2.0,2.0,2.0,1.0);vArc=0.0;vClipW=1.0;vVisible=0.0;return;}
   if(a.z>nearPlane)a=mix(a,b,(nearPlane-a.z)/(b.z-a.z));
   if(b.z>nearPlane)b=mix(b,a,(nearPlane-b.z)/(a.z-b.z));
   vec4 ca=projectionMatrix*a,cb=projectionMatrix*b;
   vec2 pixelDelta=(cb.xy/cb.w-ca.xy/ca.w)*uResolution*0.5;
   float screenLength=length(pixelDelta);
   if(screenLength<0.05){gl_Position=vec4(2.0,2.0,2.0,1.0);vArc=0.0;vClipW=1.0;vVisible=0.0;return;}
   vec2 normal=vec2(-pixelDelta.y,pixelDelta.x)/screenLength;
   vec4 clip=mix(ca,cb,along);clip.xy+=normal*side*uWidth/uResolution*clip.w;
   gl_Position=clip;vArc=along*screenLength*clip.w;vClipW=clip.w;
  }`;
 const lineFragment=`
  uniform vec3 uColor;uniform float uOpacity;uniform float uDashed;
  varying float vArc;varying float vClipW;varying float vVisible;
  void main(){if(vVisible<0.5)discard;float arc=vArc/vClipW;
   if(uDashed>0.5&&mod(arc,24.0)>14.0)discard;
   gl_FragColor=vec4(uColor,uOpacity);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`;
 const markVertex=`
  uniform vec2 uResolution;attribute vec2 pixelOffset;
  void main(){vec4 clip=projectionMatrix*modelViewMatrix*vec4(position,1.0);
   if(clip.w<=0.0){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}
   clip.xy+=pixelOffset*2.0/uResolution*clip.w;gl_Position=clip;
  }`;
 const markFragment=`uniform vec3 uColor;uniform float uOpacity;void main(){gl_FragColor=vec4(uColor,uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
 function material(color,opacity,stroke,dashed=false,mark=false){
  return new T.ShaderMaterial({uniforms:{uResolution:{value:resolution},uWidth:{value:stroke},uNear:{value:.8},uColor:{value:new T.Color(color)},uOpacity:{value:opacity},uDashed:{value:dashed?1:0}},vertexShader:mark?markVertex:lineVertex,fragmentShader:mark?markFragment:lineFragment,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide});
 }
 const finitePoint=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
 function lineGeometry(points,segments){
  const starts=[],ends=[],position=[],along=[],side=[],pairs=[];
  if(segments){for(let i=0;i+1<points.length;i+=2)pairs.push([points[i],points[i+1]]);}
  else for(let i=1;i<points.length;i++)pairs.push([points[i-1],points[i]]);
  for(const [a,b]of pairs){if(a.distanceToSquared(b)<1e-12)continue;for(const [at,sign]of [[0,-1],[1,-1],[1,1],[0,-1],[1,1],[0,1]]){starts.push(a.x,a.y,a.z);ends.push(b.x,b.y,b.z);const p=at?b:a;position.push(p.x,p.y,p.z);along.push(at);side.push(sign);}}
  const geometry=new T.BufferGeometry();for(const [name,array,size]of [['position',position,3],['segmentStart',starts,3],['segmentEnd',ends,3],['along',along,1],['side',side,1]])geometry.setAttribute(name,new T.Float32BufferAttribute(array,size));geometry.computeBoundingSphere();return geometry;
 }
 function setLine(key,points,style={}){
  const actual=Array.isArray(points)?points:[],planProjection=style.planProjection===true&&Number.isFinite(style.projectionPlaneY),input=planProjection?projectRouteFootprint(actual,style.projectionPlaneY).map(p=>new T.Vector3(p.x,p.y,p.z)):actual,valid=actual.length>=2&&actual.every(finitePoint)&&input.length===actual.length,color=style.color??0xffce83,opacity=style.opacity??.9,dashed=!!style.dashed;
  let holder=lines.get(key);if(!holder){const outline=new T.Mesh(new T.BufferGeometry(),material(0x12292b,.85,outlineWidth,dashed)),object=new T.Mesh(new T.BufferGeometry(),material(color,opacity,width,dashed)),node=new T.Group();outline.frustumCulled=object.frustumCulled=false;outline.renderOrder=4;object.renderOrder=5;node.add(outline,object);group.add(node);holder={node,outline,object,signature:'',style:{}};lines.set(key,holder);}
  holder.valid=valid;holder.node.visible=valid;holder.object.visible=holder.outline.visible=valid;holder.style={color,opacity,dashed,width,outlineWidth,segments:!!style.segments,planProjection};
  holder.node.userData={representation:planProjection?'horizontal-route-plan':'actual-flight-route',representsFlightAltitude:!planProjection,projectionPlaneY:planProjection?style.projectionPlaneY:null,actualRoute:valid?actual.map(p=>[p.x,p.y,p.z]):[]};
  for(const mesh of [holder.outline,holder.object]){mesh.material.depthTest=!planProjection;mesh.renderOrder=planProjection?(mesh===holder.outline?20:21):(mesh===holder.outline?4:5);}
  holder.planeHeight=valid&&input.every(p=>Math.abs(p.y-input[0].y)<.01)?input[0].y:null;
  if(!valid)return holder;
  for(const mesh of [holder.outline,holder.object])mesh.material.uniforms.uDashed.value=dashed?1:0;
  holder.object.material.uniforms.uColor.value.setHex(color);holder.object.material.uniforms.uOpacity.value=opacity;holder.outline.material.uniforms.uOpacity.value=Math.min(.85,opacity+.12);
  const signature=JSON.stringify([input.map(p=>[p.x,p.y,p.z]),!!style.segments]);if(signature!==holder.signature){holder.signature=signature;const geometry=lineGeometry(input,!!style.segments);holder.object.geometry.dispose();holder.outline.geometry.dispose();holder.object.geometry=geometry;holder.outline.geometry=geometry.clone();}
  return holder;
 }
 function markerPaths(mark){
  const paths=[[[-16,-11],[-16,-22],[-6,-22]],[[6,-22],[16,-22],[16,-11]],[[-16,11],[-16,22],[-6,22]],[[6,22],[16,22],[16,11]]];
  const arrow=mark.direction==='left'?[[4,-6],[-3,0],[4,6]]:mark.direction==='right'?[[-4,-6],[3,0],[-4,6]]:[[-6,-3],[0,4],[6,-3]];paths.push(arrow);return paths;
 }
 function markerGeometry(mark,stroke){
  const position=[],offset=[],half=stroke/2;
  for(const path of markerPaths(mark))for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),nx=-dy/length*half,ny=dx/length*half;
   for(const [at,side]of [[0,-1],[1,-1],[1,1],[0,-1],[1,1],[0,1]]){const p=at?b:a;position.push(mark.position.x,mark.position.y,mark.position.z);offset.push(p[0]+nx*side,p[1]+ny*side);}
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('pixelOffset',new T.Float32BufferAttribute(offset,2));return geometry;
 }
 function setNavigationMarks(input=[]){
  const active=new Set();for(const mark of input.slice(0,2)){if(!finitePoint(mark.position))continue;const key=String(mark.id),color=mark.color??0xffce83;active.add(key);let holder=marks.get(key);
   if(!holder){const outline=new T.Mesh(new T.BufferGeometry(),material(0x12292b,.9,5,false,true)),object=new T.Mesh(new T.BufferGeometry(),material(color,.98,2,false,true)),node=new T.Group();outline.frustumCulled=object.frustumCulled=false;outline.renderOrder=6;object.renderOrder=7;node.add(outline,object);group.add(node);holder={node,outline,object,signature:''};marks.set(key,holder);}
   holder.node.visible=true;holder.object.material.uniforms.uColor.value.setHex(color);const signature=JSON.stringify([mark.position,mark.direction]);if(signature!==holder.signature){holder.signature=signature;holder.outline.geometry.dispose();holder.object.geometry.dispose();holder.outline.geometry=markerGeometry(mark,5);holder.object.geometry=markerGeometry(mark,2);}
   holder.node.userData={id:key,kind:mark.kind,direction:mark.direction,label:mark.label,source:mark.source,position:mark.position.clone(),symbol:'navigation-bracket',representsSafeCorridor:false};
  }
  for(const[key,holder]of marks)if(!active.has(key))holder.node.visible=false;
 }
 function updateCamera(camera,viewport){
  resolution.set(Math.max(1,viewport.width),Math.max(1,viewport.height));
  for(const holder of lines.values()){
   // Keep a true coplanar flight path from becoming a horizon bar. A labelled
   // decision-plan footprint has its own explicit reference plane; it never
   // changes or masquerades as the aircraft's physical altitude.
   const eyeLevel=holder.planeHeight!==null&&Math.abs(camera.position.y-holder.planeHeight)<.01;
   holder.node.visible=!!holder.valid&&!eyeLevel;
   holder.node.userData.strokeSuppressed=eyeLevel?'coplanar-eye-level':null;
   for(const mesh of [holder.outline,holder.object])mesh.material.uniforms.uNear.value=Math.max(.001,camera.near);
  }
 }
 function dispose(){for(const holder of [...lines.values(),...marks.values()]){for(const mesh of [holder.outline,holder.object]){mesh.geometry.dispose();mesh.material.dispose();}group.remove(holder.node);}lines.clear();marks.clear();}
 return{group,lines,marks,setLine,setNavigationMarks,updateCamera,dispose};
}

// Fit the real route/zone bounds only after the existing overview control is
// selected. This does not alter the aircraft, route or cockpit camera pose.
export function computeRouteOverview(T,points,{fov=60,aspect=16/9}={}){
 const valid=points.filter(p=>p&&[p.x,p.y,p.z].every(Number.isFinite));if(!valid.length)return null;
 const box=new T.Box3().setFromPoints(valid),sphere=box.getBoundingSphere(new T.Sphere()),radius=Math.max(24,sphere.radius),halfY=fov*Math.PI/360,halfX=Math.atan(Math.tan(halfY)*Math.max(.1,aspect)),distance=radius/Math.sin(Math.min(halfX,halfY)) *1.16,target=sphere.center.clone(),direction=new T.Vector3(.6,1.15,.9).normalize();
 return{target,position:target.clone().addScaledVector(direction,distance),far:Math.max(2200,distance+radius*2),radius,distance};
}
