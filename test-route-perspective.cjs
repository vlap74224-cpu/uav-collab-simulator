'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),Plan=require('./dist/route-comparison-plan.js');
let count=0;function test(name,fn){fn();count++;console.log('PASS '+name);}
const base={position:[900,300],heading:180,width:520,height:180,original:[[900,300],[900,900]],candidate:[[900,300],[1050,420],[1050,650],[900,850],[900,900]]};
const clone=x=>JSON.parse(JSON.stringify(x));
test('perspective paths share one near ownship source and one projective plane',()=>{
 const p=Plan.buildPerspective(base);assert.deepEqual(p.origin,[260,151.2]);assert.deepEqual(p.original[0],p.origin);assert.deepEqual(p.candidate[0],p.origin);assert.equal(p.representation,'perspective-route-preview');assert.equal(p.representsFlightAltitude,false);
 const q=p.worldCandidate[1],right=-(q[0]-900),forward=q[1]-300,depth=1/(1+p.perspectiveStrength*forward/p.range);
 assert(Math.abs(p.candidate[1][0]-(p.origin[0]+right*depth*p.scale))<1e-8);assert(Math.abs(p.candidate[1][1]-(p.origin[1]-forward*p.foreshortening*depth*p.scale))<1e-8);
 assert.equal(p.originalDepth.length,p.original.length);assert.equal(p.candidateDepth.length,p.candidate.length);assert.equal(p.candidateDepth[0],1);assert(p.candidateDepth.at(-1)<p.candidateDepth[1]);
});
test('actual south-facing left detour is laid out broad rather than an upright plan',()=>{
 const p=Plan.buildPerspective(base),all=p.original.concat(p.candidate),xs=all.map(q=>q[0]),ys=all.map(q=>q[1]);
 assert(Math.max(...xs)-Math.min(...xs)>150);assert(Math.max(...ys)-Math.min(...ys)<150);assert(p.candidate[1][0]<p.origin[0]);
 const cue=Plan.direction(base);assert.equal(cue.direction,'left');assert.equal(cue.label,'向左避让');assert.equal(cue.frame,'original-local-segment');
});
test('north/east/south/west use consistent forward and left/right conventions',()=>{
 for(const heading of [0,90,180,270]){
  const r=heading*Math.PI/180,world=(right,forward)=>[right*Math.cos(r)+forward*Math.sin(r),right*Math.sin(r)-forward*Math.cos(r)],position=[0,0];
  for(const side of [-1,1]){
   const opts={position,heading,width:520,height:180,original:[position,world(0,200)],candidate:[position,world(side*70,70),world(side*70,140),world(0,200)]};
   const p=Plan.buildPerspective(opts);assert(p.originalEnd[1]<p.origin[1]);assert(Math.abs(p.originalEnd[0]-p.origin[0])<1e-8);assert.equal(Math.sign(p.candidate[1][0]-p.origin[0]),side);assert.equal(Plan.direction(opts).direction,side<0?'left':'right');
  }
 }
});
test('a shared mandatory turn cannot invert the later local avoidance side',()=>{
 const p={position:[0,0],heading:0,original:[[0,0],[0,-50],[100,-50]],candidate:[[0,0],[0,-50],[40,-80],[100,-50]]};
 const cue=Plan.direction(p);assert.equal(cue.direction,'left');assert.equal(cue.referenceHeading,90);assert.deepEqual(cue.from,[0,-50]);assert.deepEqual(cue.to,[40,-80]);
});
test('a common straight entry is skipped and resampling does not invent a cue',()=>{
 const p={position:[0,0],heading:0,original:[[0,0],[0,-100],[0,-200]],candidate:[[0,0],[0,-40],[0,-140],[0,-200]]};assert.equal(Plan.direction(p),null);
 p.candidate=[[0,0],[0,-40],[-60,-80],[0,-200]];assert.equal(Plan.direction(p).direction,'left');assert.deepEqual(Plan.direction(p).from,[0,-40]);
});
test('coincident paths stay identical and an exactly shared suffix is cropped consistently',()=>{
 const a=Plan.buildPerspective({...base,candidate:base.original});assert.deepEqual(a.original,a.candidate);assert.deepEqual(a.originalDepth,a.candidateDepth);assert.equal(Plan.direction({...base,candidate:base.original}),null);
 const opts={...base,original:[[900,300],[900,700],[900,900]],candidate:[[900,300],[1050,420],[1050,650],[900,700],[900,900]]},p=Plan.buildPerspective(opts);assert(p.croppedAtRejoin);assert.deepEqual(p.worldOriginal.at(-1),[900,700]);assert.deepEqual(p.worldCandidate.at(-1),[900,700]);
});
test('both routes remain bounded for all headings, reverse legs and narrow viewports',()=>{
 for(const [width,height]of [[200,140],[320,160],[520,180],[800,240]])for(let heading=0;heading<360;heading+=11){
  const p=Plan.buildPerspective({...base,width,height,heading});assert(p);for(const q of p.original.concat(p.candidate)){assert(q.every(Number.isFinite));assert(q[0]>=12-1e-8&&q[0]<=width-12+1e-8);assert(q[1]>=12-1e-8&&q[1]<=height-12+1e-8);}assert(p.originalDepth.concat(p.candidateDepth).every(d=>Number.isFinite(d)&&d>0));
 }
 const p={position:[0,0],heading:0,original:[[0,0],[0,-100]],candidate:[[0,0],[0,100]]};assert.equal(Plan.direction(p).direction,'back');
});
test('invalid or missing input withdraws the preview and direction rather than defaulting north',()=>{
 for(const change of [{position:null},{heading:NaN},{width:20},{height:NaN},{origin:[0,2]},{candidate:[[900,300],[NaN,0]]},{original:[[900,300],[900,300]]}])assert.equal(Plan.buildPerspective({...base,...change}),null);
 for(const change of [{position:null},{heading:undefined},{candidate:null},{original:[[900,300],[900,300]]}])assert.equal(Plan.direction({...base,...change}),null);
});
test('preview and cue cannot mutate actual flight coordinates or options',()=>{
 const x=clone(base),before=JSON.stringify(x);for(const route of [x.original,x.candidate]){route.forEach(Object.freeze);Object.freeze(route);}Object.freeze(x.position);Object.freeze(x);
 const p=Plan.buildPerspective(x),cue=Plan.direction(x);p.worldCandidate[1][0]=999;p.candidate[0][0]=999;cue.from[0]=999;assert.equal(JSON.stringify(x),before);assert.deepEqual(p.origin,[260,151.2]);
});
test('ribbon taper uses shared perspective depth and continuous screen arc without altering points',()=>{
 const p=Plan.buildPerspective(base),before=JSON.stringify(p),a=Plan.ribbonSegments(p,'original'),b=Plan.ribbonSegments(p,'candidate'),min=Math.min(...p.originalDepth,...p.candidateDepth);
 assert.equal(a.length,p.original.length-1);assert.equal(b.length,p.candidate.length-1);assert.equal(a[0].arc,0);assert.equal(b[0].arc,0);assert(b[0].width>b.at(-1).width);
 let arc=0;for(let i=0;i<b.length;i++){assert(Math.abs(b[i].arc-arc)<1e-8);const expected=3+9*Math.max(0,Math.min(1,((p.candidateDepth[i]+p.candidateDepth[i+1])/2-min)/(1-min)));assert(Math.abs(b[i].width-expected)<1e-8);assert(b[i].width>=3&&b[i].width<=12);arc+=Math.hypot(b[i].b[0]-b[i].a[0],b[i].b[1]-b[i].a[1]);}
 assert.deepEqual(Plan.ribbonSegments(p,'invalid'),[]);assert.deepEqual(Plan.ribbonSegments({...p,candidateDepth:[NaN]},'original'),[]);assert.deepEqual(Plan.ribbonSegments(null,'candidate'),[]);assert.equal(JSON.stringify(p),before);
 b[0].a[0]=999;assert.notEqual(p.candidate[0][0],999);
});
test('the shipped browser helper exposes the same perspective and direction functions',()=>{
 const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('dist/route-comparison-plan.js','utf8'),ctx);const P=ctx.window.RouteComparisonPlan;
 assert.equal(JSON.stringify(P.buildPerspective(base)),JSON.stringify(Plan.buildPerspective(base)));assert.equal(JSON.stringify(P.direction(base)),JSON.stringify(Plan.direction(base)));
});
console.log('PASS perspective route geometry and factual avoidance cue: '+count+' checks.');
