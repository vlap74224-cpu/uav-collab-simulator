// View-only navigation previews. These camera-relative horizontal meshes are
// diagrams, not building-registered flight corridors or checked route geometry.
// Their display transform never changes aircraft altitude, paths or state.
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
export function smoothDisplayRoute(route,maxRadius=1.2){
 const points=clean(route);if(points.length<3)return points;
 const out=[points[0].slice()];
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1],ab=length(a,b),bc=length(b,c),trim=Math.min(maxRadius,ab*.22,bc*.22);
  if(trim<EPS){out.push(b.slice());continue;}
  const enter=[b[0]+(a[0]-b[0])*trim/ab,b[1]+(a[1]-b[1])*trim/ab],exit=[b[0]+(c[0]-b[0])*trim/bc,b[1]+(c[1]-b[1])*trim/bc];
  out.push(enter);
  for(let j=1;j<=10;j++){const t=j/10,u=1-t;out.push([u*u*enter[0]+2*u*t*b[0]+t*t*exit[0],u*u*enter[1]+2*u*t*b[1]+t*t*exit[1]]);}
 }
 out.push(points.at(-1).slice());return clean(out);
}
export function bandGeometry(route,{width=.46}={}){
 const points=clean(route);if(points.length<2||!Number.isFinite(width)||width<=0)return null;
 const vertices=[],indices=[],half=width/2,normals=points.slice(1).map((p,i)=>{const a=points[i],span=length(a,p);return[-(p[1]-a[1])/span,(p[0]-a[0])/span];});
 for(let i=0;i<points.length;i++){
  const a=normals[Math.max(0,i-1)],b=normals[Math.min(i,normals.length-1)],nx=a[0]+b[0],ny=a[1]+b[1],span=Math.hypot(nx,ny),n=span>EPS?[nx/span,ny/span]:b,offset=Math.min(half/Math.max(.2,Math.abs(n[0]*b[0]+n[1]*b[1])),width),p=points[i];
  vertices.push([p[0]+n[0]*offset,p[1]+n[1]*offset],[p[0]-n[0]*offset,p[1]-n[1]*offset]);
  if(i){const j=(i-1)*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}
 }
 return{path:points,vertices,indices,width};
}
export function directionArrow(state,direction){
 if(!state||![state.x,state.y,state.heading].every(Number.isFinite)||!['left','right','ahead','back'].includes(direction))return [];
 // These short categorical arrow shapes convey only the chosen action. They
 // are never read from a hidden L2 route or represented as a checked corridor.
 const shapes={left:[[0,18],[0,23],[-3,27],[-9,27]],right:[[0,18],[0,23],[3,27],[9,27]],ahead:[[0,18],[0,34]],back:[[0,32],[0,18]]};
 const a=state.heading*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
 return smoothDisplayRoute(shapes[direction].map(([right,forward])=>[state.x+right*c+forward*s,state.y+right*s-forward*c]),1.5);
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
function currentRouteTail(route,position){
 const points=clean(route);if(points.length<2||!finitePoint(position))return[];
 let nearest=null;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,t=Math.max(0,Math.min(1,((position[0]-a[0])*dx+(position[1]-a[1])*dy)/den)),at=[a[0]+dx*t,a[1]+dy*t],gap=length(position,at);
  if(!nearest||gap<nearest.gap)nearest={index:i,gap};
 }
 return clean([position,...points.slice(nearest.gap<.01?nearest.index:1)]);
}
function currentStraightLeg(route){
 const points=clean(route);if(points.length<3)return points;
 const a=points[0],b=points[1],dx=b[0]-a[0],dy=b[1]-a[1],span=length(a,b);
 for(let i=2;i<points.length;i++){
  const p=points[i-1],q=points[i],qx=q[0]-p[0],qy=q[1]-p[1],next=length(p,q);
  if(Math.abs(dx*qy-dy*qx)>EPS*span*next||dx*qx+dy*qy<=0)return points.slice(0,i);
 }
 return points;
}
export function mapNavigationPreviewPoint(transform,point){
 if(!transform||!finitePoint(transform.origin)||!finitePoint(point)||![transform.heading,transform.scale,transform.forwardOffset].every(Number.isFinite)||transform.scale<=0)return null;
 const {origin,heading,scale,forwardOffset}=transform,a=heading*Math.PI/180,s=Math.sin(a),c=Math.cos(a),dx=(point[0]-origin[0])*scale,dy=(point[1]-origin[1])*scale;
 return[origin[0]+dx+forwardOffset*s,origin[1]+dy-forwardOffset*c];
}
function comparisonPreview(overlay,state,altitude){
 if(!overlay.comparisonActive)return null;
 const origin=[state.x,state.y],original=currentRouteTail(overlay.executingRoute,origin),candidate=currentRouteTail(overlay.candidateRoute,origin);if(original.length<2||candidate.length<2)return null;
 const extent=navigationPreviewEnd(original,candidate,{maxDistance:400,afterDeparture:100,beforeRejoin:8});if(!extent)return null;
 // N4 compares the currently threatened straight leg with its local bypass.
 // Showing the later mission corner here made the original appear to perform
 // an avoidance turn too. Keep its real next turn point as the endpoint; never
 // straighten later route coordinates or alter the actual executing route.
 const originalWindow=overlay.node==='N4'?currentStraightLeg(original):original;
 const sourceOriginal=previewNearRoute(originalWindow,{startDistance:0,maxDistance:extent.end}),sourceCandidate=previewNearRoute(candidate,{startDistance:0,maxDistance:extent.end});if(sourceOriginal.length<2||sourceCandidate.length<2)return null;
 const a=state.heading*Math.PI/180,s=Math.sin(a),c=Math.cos(a),local=sourceOriginal.concat(sourceCandidate).map(p=>{const dx=p[0]-state.x,dy=p[1]-state.y;return[dx*c+dy*s,dx*s-dy*c];}),side=Math.max(...local.map(p=>Math.abs(p[0]))),forward=Math.max(...local.map(p=>p[1])),back=Math.min(...local.map(p=>p[1]));
 // One uniform scale preserves the true relative geometry. This bounded,
 // camera-relative plane is explicitly a route preview, never a checked
 // building corridor or the actual aircraft altitude.
 const scale=Math.min(1,side>EPS?10/side:1,forward>EPS?26/forward:1,back<-EPS?5/-back:1),transform={origin,heading:state.heading,scale,forwardOffset:18,displayAltitudeOffset:-8};
 const candidatePath=smoothDisplayRoute(sourceCandidate.map(p=>mapNavigationPreviewPoint(transform,p)),Math.min(1.4,20*scale)),originalPath=smoothDisplayRoute(sourceOriginal.map(p=>mapNavigationPreviewPoint(transform,p)),Math.min(1.1,16*scale));
 const ribbon=arrowGeometry(candidatePath,{width:.90,headLength:2.5}),originalRibbon=bandGeometry(originalPath,{width:1.50});if(!ribbon||!originalRibbon)return null;
 return{mode:overlay.mode,altitude,actualAltitude:state.altitude,displayAltitudeOffset:-8,representation:'perspective-route-comparison-preview',representsFlightAltitude:false,originalScope:overlay.node==='N4'?'current-straight-leg':'comparison-window',transform,sourceOriginal,sourceCandidate,nearEndDistance:extent.end,ribbon:{...ribbon,role:'candidate'},original:originalPath,originalRibbon};
}
export function buildNavigationRibbon({overlay,state}={}){
 if(!overlay||!state||overlay.visible===false||overlay.phase!=='choice'||overlay.overview||state.overview||state.freeMapWorkspace||state.status==='editing'||['complete','collision','landed'].includes(state.status)||state.landed||![state.x,state.y,state.heading,state.altitude].every(Number.isFinite))return null;
 const mode=overlay.mode;if(!['l1','l12','l123'].includes(mode))return null;
 const cue=overlay.actionCue?.direction,altitude=state.altitude-8;
 if(mode!=='l1')return comparisonPreview(overlay,state,altitude);
 if(['left','right','ahead','back'].includes(cue)){
  const path=directionArrow(state,cue),ribbon=arrowGeometry(path,{width:1.15,headLength:3});
  return ribbon?{mode,altitude,actualAltitude:state.altitude,displayAltitudeOffset:-8,representation:'perspective-direction-preview',representsFlightAltitude:false,ribbon:{...ribbon,role:'direction'},original:[]}:null;
 }
 return null;
}
/* END PURE NAVIGATION RIBBON MODEL */
export function createNavigationRibbonRenderer(T){
 const group=new T.Group();group.name='ar-navigation-ribbon';group.visible=false;
 const material=(color,opacity)=>new T.MeshBasicMaterial({color,opacity,transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,toneMapped:false});
 const candidate=new T.Mesh(new T.BufferGeometry(),material(0x16c5ff,.94)),direction=new T.Mesh(new T.BufferGeometry(),material(0x16c5ff,.90)),original=new T.Mesh(new T.BufferGeometry(),material(0xffa62b,1));
 // The broader orange baseline remains visible on either side of the narrower
 // blue guide on shared entry legs. Explicit order keeps transparent sorting
 // from intermittently hiding either route; their centreline is not offset.
 for(const node of [original,candidate,direction]){node.visible=false;node.renderOrder=node===original?5:6;node.userData={representation:'perspective-navigation-preview',representsFlightAltitude:false,displayAltitudeOffset:-8,path:[]};group.add(node);}
 const signatures=new Map(),world=(p,altitude)=>[p[0]-450,altitude,p[1]-330];
 function clear(node){node.visible=false;if(signatures.get(node)){node.geometry.dispose();node.geometry=new T.BufferGeometry();signatures.delete(node);node.userData.path=[];}}
 function mesh(node,shape,altitude){
  const signature=JSON.stringify([shape.vertices,shape.indices,altitude]);if(signatures.get(node)!==signature){const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(shape.vertices.flatMap(p=>world(p,altitude)),3));geometry.setIndex(shape.indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();node.geometry.dispose();node.geometry=geometry;signatures.set(node,signature);}
  node.userData.path=shape.path.map(p=>p.slice());node.userData.altitude=altitude;node.visible=true;
 }
 function update(packet){
  const model=buildNavigationRibbon(packet);group.visible=!!model;if(!model){for(const node of [original,candidate,direction])clear(node);return null;}
  if(model.ribbon.role==='direction'){clear(candidate);clear(original);mesh(direction,model.ribbon,model.altitude);}
  else{clear(direction);mesh(original,model.originalRibbon,model.altitude);mesh(candidate,model.ribbon,model.altitude);}
  group.userData={representation:model.representation,mode:model.mode,representsFlightAltitude:false,displayAltitudeOffset:-8,transform:model.transform};return model;
 }
 function dispose(){for(const node of [original,candidate,direction]){node.geometry.dispose();node.material.dispose();group.remove(node);}signatures.clear();group.visible=false;}
 return {group,update,dispose,candidate,direction,original};
}
