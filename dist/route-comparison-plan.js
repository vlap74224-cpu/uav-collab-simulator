(function(root){
'use strict';
// View-only, heading-up plan. The two routes share one scale and one ownship
// origin. This is never a world-space flight path or an execution planner.
const EPS=.001;
const finitePoint=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const same=(a,b)=>distance(a,b)<=EPS;
function distinct(route){return route.filter((p,i)=>!i||!same(p,route[i-1])).map(p=>p.slice(0,2));}
function currentTail(route,position){
 if(!Array.isArray(route)||route.length<2||!route.every(finitePoint)||!finitePoint(position))return null;
 const points=distinct(route);if(points.length<2)return null;
 let nearest=null;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy;
  const t=Math.max(0,Math.min(1,((position[0]-a[0])*dx+(position[1]-a[1])*dy)/den));
  const q=[a[0]+dx*t,a[1]+dy*t],gap=distance(position,q);
  if(!nearest||gap<nearest.gap-1e-9)nearest={index:i,t,gap};
 }
 // Consume an old prefix only when the aircraft has actually reached it.
 // A nearby projection across a building does not justify skipping a turn.
 const start=nearest.gap<=EPS?nearest.index:1;
 const tail=distinct([position.slice(0,2),...points.slice(start)]);
 return tail.length>=2?tail:null;
}
function comparisonExtent(original,candidate){
 let oi=original.length-1,ci=candidate.length-1,count=0;
 while(oi>=0&&ci>=0&&same(original[oi],candidate[ci])){oi--;ci--;count++;}
 // A shared destination alone is still needed in full. A proven common
 // suffix can be omitted after its first point, keeping the actual detour
 // legible without inventing a new destination or moving any waypoint.
 const rejoin=count>1&&oi>=0&&ci>=0;
 return {original:rejoin?original.slice(0,oi+2):original,candidate:rejoin?candidate.slice(0,ci+2):candidate,rejoin};
}
function build(options={}){
 const {position,heading,width,height}=options;
 if(!finitePoint(position)||!Number.isFinite(heading)||!Number.isFinite(width)||!Number.isFinite(height)||width<48||height<48)return null;
 const origin=options.origin===undefined?[width*.5,height*.8]:options.origin;
 if(!finitePoint(origin)||origin[0]<=0||origin[0]>=width||origin[1]<=0||origin[1]>=height)return null;
 const padding=options.padding===undefined?12:options.padding;
 if(!Number.isFinite(padding)||padding<0||origin[0]<=padding||origin[0]>=width-padding||origin[1]<=padding||origin[1]>=height-padding)return null;
 const a=currentTail(options.original,position),b=currentTail(options.candidate,position);
 if(!a||!b)return null;
 const extent=comparisonExtent(a,b),radians=heading*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
 // Task x is east and task y is south: north=0, east=90, south=180.
 const rotate=p=>{const dx=p[0]-position[0],dy=p[1]-position[1];return [dx*c+dy*s,dy*c-dx*s];};
 const original=extent.original.map(rotate),candidate=extent.candidate.map(rotate),points=original.concat(candidate);
 let scale=Infinity,span=0;
 for(const p of points){
  span=Math.max(span,Math.hypot(p[0],p[1]));
  if(p[0]>0)scale=Math.min(scale,(width-padding-origin[0])/p[0]);
  else if(p[0]<0)scale=Math.min(scale,(origin[0]-padding)/-p[0]);
  if(p[1]>0)scale=Math.min(scale,(height-padding-origin[1])/p[1]);
  else if(p[1]<0)scale=Math.min(scale,(origin[1]-padding)/-p[1]);
 }
 if(!(span>EPS)||!Number.isFinite(scale)||!(scale>0))return null;
 const screen=route=>route.map((p,i)=>i?[origin[0]+p[0]*scale,origin[1]+p[1]*scale]:origin.slice());
 const out={original:screen(original),candidate:screen(candidate),origin:origin.slice(),width,height,scale,heading,representation:'heading-up-route-comparison',representsFlightAltitude:false,croppedAtRejoin:extent.rejoin,worldOriginal:extent.original.map(p=>p.slice()),worldCandidate:extent.candidate.map(p=>p.slice())};
 out.originalEnd=out.original.at(-1).slice();out.candidateEnd=out.candidate.at(-1).slice();
 return out;
}
const api={build,currentTail};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RouteComparisonPlan=api;
})(typeof window!=='undefined'?window:globalThis);
