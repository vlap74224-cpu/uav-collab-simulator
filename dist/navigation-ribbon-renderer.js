// View-only AR navigation guides. All meshes lie in a horizontal world plane;
// their display offset never changes aircraft altitude, checked paths or state.
/* BEGIN PURE NAVIGATION RIBBON MODEL */
const EPS=1e-6;
const finitePoint=p=>Array.isArray(p)&&p.length>=2&&p.slice(0,2).every(Number.isFinite);
const length=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function clean(route){return Array.isArray(route)&&route.length>=2&&route.every(finitePoint)?route.filter((p,i)=>!i||length(p,route[i-1])>EPS).map(p=>p.slice(0,2)):[];}
export function previewNearRoute(route,{startDistance=16,maxDistance=130}={}){
 const points=clean(route);if(points.length<2||!Number.isFinite(startDistance)||!Number.isFinite(maxDistance)||startDistance<0||maxDistance<=startDistance)return [];
 const out=[];let arc=0;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],span=length(a,b),end=arc+span;
  if(end>startDistance+EPS&&arc<maxDistance-EPS){
   const lo=Math.max(0,(startDistance-arc)/span),hi=Math.min(1,(maxDistance-arc)/span);
   const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],from=at(lo),to=at(hi);
   if(!out.length||length(out.at(-1),from)>EPS)out.push(from);if(length(out.at(-1),to)>EPS)out.push(to);
  }
  arc=end;if(arc>=maxDistance)break;
 }
 return out.length>=2?out:[];
}
export function arrowGeometry(route,{width=3,headLength=8,miterLimit=2}={}){
 const points=clean(route);if(points.length<2||![width,headLength,miterLimit].every(Number.isFinite)||width<=0||headLength<=0||miterLimit<1)return null;
 const spans=points.slice(1).map((p,i)=>length(points[i],p)),total=spans.reduce((sum,n)=>sum+n,0),last=spans.at(-1),tip=points.at(-1),before=points.at(-2),head=Math.min(headLength,last*.8,total*.45);
 const stem=previewNearRoute(points,{startDistance:0,maxDistance:total-head});if(stem.length<2)return null;
 const vertices=[],indices=[],half=width/2,normals=stem.slice(1).map((p,i)=>{const a=stem[i],d=length(a,p);return [-(p[1]-a[1])/d,(p[0]-a[0])/d];});
 for(let i=0;i<stem.length;i++){
  const a=normals[Math.max(0,i-1)],b=normals[Math.min(i,normals.length-1)],sum=[a[0]+b[0],a[1]+b[1]],size=Math.hypot(...sum),normal=size>EPS?[sum[0]/size,sum[1]/size]:b;
  const dot=normal[0]*b[0]+normal[1]*b[1],offset=Math.min(half/Math.max(.05,Math.abs(dot)),width*miterLimit),p=stem[i];
  vertices.push([p[0]+normal[0]*offset,p[1]+normal[1]*offset],[p[0]-normal[0]*offset,p[1]-normal[1]*offset]);
  if(i){const j=(i-1)*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}
 }
 const dx=(tip[0]-before[0])/last,dy=(tip[1]-before[1])/last,base=[tip[0]-dx*head,tip[1]-dy*head],index=vertices.length;
 vertices.push([base[0]-dy*width,base[1]+dx*width],[base[0]+dy*width,base[1]-dx*width],tip.slice());indices.push(index,index+1,index+2);
 return {path:points,vertices,indices,width,headLength:head,headWidth:width*2};
}
export function directionArrow(state,direction){
 if(!state||![state.x,state.y,state.heading].every(Number.isFinite)||!['left','right','ahead','back'].includes(direction))return [];
 // These short categorical arrow shapes convey only the chosen action. They
 // are never read from a hidden L2 route or represented as a checked corridor.
 const shapes={left:[[0,18],[0,24],[-2,26],[-4,26]],right:[[0,18],[0,24],[2,26],[4,26]],ahead:[[0,18],[0,30]],back:[[0,30],[0,18]]};
 const a=state.heading*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
 return shapes[direction].map(([right,forward])=>[state.x+right*c+forward*s,state.y+right*s-forward*c]);
}
function gapToRoute(p,route){
 let gap=Infinity;
 for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den));gap=Math.min(gap,Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t));}
 return gap;
}
export function navigationPreviewEnd(originalRoute,candidateRoute,{maxDistance=130,afterDeparture=30,beforeRejoin=8}={}){
 const original=clean(originalRoute),candidate=clean(candidateRoute);if(original.length<2||candidate.length<2||![maxDistance,afterDeparture,beforeRejoin].every(Number.isFinite)||maxDistance<=16||afterDeparture<0||beforeRejoin<0)return null;
 let arc=0,departureEnd=null,rejoin=null;
 for(let i=1;i<candidate.length;i++){
  const a=candidate[i-1],b=candidate[i],span=length(a,b),end=arc+span;
  if(departureEnd===null&&[.25,.5,.75,1].some(t=>gapToRoute([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],original)>EPS))departureEnd=end;
  if(departureEnd!==null&&gapToRoute(b,original)<=EPS){rejoin=end;break;}
  arc=end;
 }
 // The warning may precede a long common entry leg. Reach the actual first
 // deviation instead of ending the guide before the avoidance even starts.
 // Stop short of its rejoin so the preview does not draw a closed route loop.
 let end=departureEnd===null?maxDistance:Math.max(maxDistance,departureEnd+afterDeparture);
 if(rejoin!==null)end=Math.min(end,Math.max(17,rejoin-beforeRejoin));
 return {end,departureEnd,rejoin};
}
export function buildNavigationRibbon({overlay,state}={}){
 if(!overlay||!state||overlay.visible===false||overlay.phase!=='choice'||overlay.overview||state.overview||state.freeMapWorkspace||state.status==='editing'||['complete','collision','landed'].includes(state.status)||state.landed||![state.x,state.y,state.heading,state.altitude].every(Number.isFinite))return null;
 const mode=overlay.mode;if(!['l1','l12','l123'].includes(mode))return null;
 const cue=overlay.actionCue?.direction,altitude=state.altitude-6;
 if(['left','right','ahead','back'].includes(cue)){
  const path=directionArrow(state,cue),ribbon=arrowGeometry(path,{width:2.4,headLength:4});
  return ribbon?{mode,altitude,actualAltitude:state.altitude,displayAltitudeOffset:-6,ribbon:{...ribbon,role:'direction'},original:[]}:null;
 }
 // The camera view communicates the same intended manoeuvre in every SAT
 // condition. Detailed old/new paths remain in the existing map from L2.
 return null;
}
/* END PURE NAVIGATION RIBBON MODEL */
export function createNavigationRibbonRenderer(T){
 const group=new T.Group();group.name='ar-navigation-ribbon';group.visible=false;
 const material=()=>new T.MeshBasicMaterial({color:0x29b89a,opacity:.50,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
 const candidate=new T.Mesh(new T.BufferGeometry(),material()),direction=new T.Mesh(new T.BufferGeometry(),material()),original=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xc6a77a,opacity:.42,transparent:true,depthTest:true,depthWrite:false}));
 for(const node of [original,candidate,direction]){node.visible=false;node.renderOrder=5;node.userData={representation:'world-navigation-guide',representsFlightAltitude:false,displayAltitudeOffset:-6,path:[]};group.add(node);}
 const signatures=new Map(),world=(p,altitude)=>[p[0]-450,altitude,p[1]-330];
 function clear(node){node.visible=false;if(signatures.get(node)){node.geometry.dispose();node.geometry=new T.BufferGeometry();signatures.delete(node);node.userData.path=[];}}
 function mesh(node,shape,altitude){
  const signature=JSON.stringify([shape.vertices,shape.indices,altitude]);if(signatures.get(node)!==signature){const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(shape.vertices.flatMap(p=>world(p,altitude)),3));geometry.setIndex(shape.indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();node.geometry.dispose();node.geometry=geometry;signatures.set(node,signature);}
  node.userData.path=shape.path.map(p=>p.slice());node.userData.altitude=altitude;node.visible=true;
 }
 function line(points,altitude){
  const signature=JSON.stringify([points,altitude]);if(signatures.get(original)!==signature){const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(p=>world(p,altitude)),3));geometry.computeBoundingSphere();original.geometry.dispose();original.geometry=geometry;signatures.set(original,signature);}
  original.userData.path=points.map(p=>p.slice());original.userData.altitude=altitude;original.visible=true;
 }
 function update(packet){
  const model=buildNavigationRibbon(packet);group.visible=!!model;if(!model){for(const node of [original,candidate,direction])clear(node);return null;}
  if(model.ribbon.role==='direction'){clear(candidate);clear(original);mesh(direction,model.ribbon,model.altitude);}
  else{clear(direction);mesh(candidate,model.ribbon,model.altitude);line(model.original,model.altitude);}
  group.userData={representation:'horizontal-world-navigation-guide',mode:model.mode,representsFlightAltitude:false,displayAltitudeOffset:-6};return model;
 }
 function dispose(){for(const node of [original,candidate,direction]){node.geometry.dispose();node.material.dispose();group.remove(node);}signatures.clear();group.visible=false;}
 return {group,update,dispose,candidate,direction,original};
}
