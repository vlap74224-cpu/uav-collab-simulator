'use strict';
const assert=require('node:assert/strict');
const Hud=require('./dist/route-comparison-hud');
const Geometry=require('./dist/route-comparison-plan');

// Exercise the shipped DOM adapter, not a second implementation of its layout.
// The small DOM below preserves nesting and selector matching used by mount.
class Element {
 constructor(doc,tag){this.doc=doc;this.tagName=tag;this.children=[];this.attributes={};this.style={};this.dataset={};this.hidden=false;this.className='';this._text='';}
 set id(value){this.attributes.id=value;this.doc.ids.set(value,this);} get id(){return this.attributes.id;}
 setAttribute(key,value){this.attributes[key]=String(value);if(key==='class')this.className=String(value);}
 append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
 get lastElementChild(){return this.children.at(-1)||null;}
 remove(){if(this.parentNode){const i=this.parentNode.children.indexOf(this);if(i>=0)this.parentNode.children.splice(i,1);this.parentNode=null;}}
 set innerHTML(value){
  this.children=[];const stack=[this];
  for(const token of value.match(/<[^>]+>|[^<]+/g)||[]){
   if(token.startsWith('</')){stack.pop();continue;}
   if(token.startsWith('<')){
    const name=token.match(/^<([\w-]+)/)[1],node=this.doc.createElement(name);
    for(const [,key,v]of token.matchAll(/([\w-]+)="([^"]*)"/g))node.setAttribute(key,v);
    stack.at(-1).append(node);if(!token.endsWith('/>'))stack.push(node);
   }else stack.at(-1)._text+=token;
  }
 }
 set textContent(value){this._text=String(value);this.children=[];}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
 querySelectorAll(selector){
  const [tag,cssClass]=selector.split('.'),out=[];
  function visit(node){for(const child of node.children){if((!tag||child.tagName===tag)&&(!cssClass||child.className.split(/\s+/).includes(cssClass)))out.push(child);visit(child);}}
  visit(this);return out;
 }
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 getBoundingClientRect(){return this.rect;}
}
function documentAt(rect){
 const doc={ids:new Map(),createElement(tag){return new Element(this,tag);},createElementNS(ns,tag){return new Element(this,tag);},getElementById(id){return this.ids.get(id)||null;},defaultView:{flightView:{isOverview:()=>false}}};
 doc.body=new Element(doc,'body');const canvas=doc.createElement('div');canvas.id='flightView';canvas.rect=rect;doc.body.append(canvas);return doc;
}
const ctx={mode:'l123',state:{status:'running',heading:180},position:{x:0,y:0}};
const overlay={visible:true,comparisonActive:true,phase:'choice',executingRoute:[[0,0],[0,100],[75,220],[75,360]],candidateRoute:[[0,0],[85,80],[75,220],[75,360]]};
const clone=value=>JSON.parse(JSON.stringify(value));
let count=0;
function check(name,fn){fn();count++;}
for(const rect of [{left:0,top:0,width:1024,height:820},{left:0,top:0,width:1296,height:880},{left:31,top:67,width:1024,height:700}]){
 check('shared centred origin in '+JSON.stringify(rect),()=>{
  const doc=documentAt(rect),before=JSON.stringify([ctx,overlay]),plan=Hud.paint(doc,ctx,overlay,Geometry),node=doc.getElementById('hfRouteComparison');
  assert(plan,'real geometry is available');assert.equal(node.hidden,false);assert.equal(node.dataset.representation,'perspective-route-preview');
  assert.equal(Number(node.dataset.originX),rect.left+rect.width/2);assert.equal(Number(node.dataset.originY),rect.top+rect.height*.62);
  assert(Number.parseFloat(node.style.width)<=520);assert(Number.parseFloat(node.style.height)<=180);
  const drawn=plan.original.concat(plan.candidate),verticalSpan=Math.max(...drawn.map(p=>p[1]))-Math.min(...drawn.map(p=>p[1])),horizontalSpan=Math.max(...drawn.map(p=>p[0]))-Math.min(...drawn.map(p=>p[0]));assert(verticalSpan<=150,'the virtual horizontal plan is vertically foreshortened');assert(horizontalSpan>180,'actual detour remains readable in the broad perspective plane');
  const origin=node.querySelector('circle'),x=Number(origin.attributes.cx),y=Number(origin.attributes.cy);
  for(const kind of ['original','candidate']){
   const colour=node.querySelector('g.hf-plan-'+kind+'-line'),outline=node.querySelector('g.hf-plan-'+kind+'-under'),segments=Geometry.ribbonSegments(plan,kind);assert.equal(colour.children.length,segments.length);assert.equal(outline.children.length,segments.length,'outline and colour segments are both updated');
   const starts=[colour.children[0],outline.children[0]].map(path=>path.attributes.d.match(/^M([-\d.]+) ([-\d.]+)/).slice(1).map(Number));
   for(const start of starts)assert.deepEqual(start,[x,y],'both routes start at the one ownship dot, including their outline');
   for(let i=0;i<segments.length;i++){assert.equal(Number(colour.children[i].attributes['stroke-width']),segments[i].width);assert.equal(Number(outline.children[i].attributes['stroke-width']),segments[i].width+3);assert(Math.abs(Number(colour.children[i].attributes['stroke-dashoffset'])+segments[i].arc)<1e-8);}
   if(segments.length>1)assert(segments[0].width>segments.at(-1).width,'near strokes are wider than far strokes');
   for(const p of plan[kind])assert(p[0]>=0&&p[0]<=Number.parseFloat(node.style.width)&&p[1]>=0&&p[1]<=Number.parseFloat(node.style.height),'route remains inside its readable plan area');
  }
  assert(node.textContent.includes('航线预览'));assert(node.textContent.includes('原航线'));assert(node.textContent.includes('建议路线'));
  Hud.mount(doc);Hud.paint(doc,ctx,overlay,Geometry);assert.equal(doc.body.children.filter(x=>x.id==='hfRouteComparison').length,1,'repainting does not add duplicate diagrams');
  assert.equal(JSON.stringify([ctx,overlay]),before,'view adapter does not alter flight state, routes or checking inputs');
 });
}
check('withdraw withheld, stale and unavailable plans after a displayed choice',()=>{
 const variants=[
  ['L1',{...ctx,mode:'l1'},overlay,Geometry],
  ['planning',ctx,{...overlay,phase:'planning'},Geometry],
  ['executing',ctx,{...overlay,phase:'executing'},Geometry],
  ['editing',{...ctx,state:{...ctx.state,status:'editing'}},overlay,Geometry],
  ['map workspace',{...ctx,state:{...ctx.state,freeMapWorkspace:true}},overlay,Geometry],
  ['non-comparison',ctx,{...overlay,comparisonActive:false},Geometry],
  ['invisible scene',ctx,{...overlay,visible:false},Geometry],
  ['missing geometry',ctx,overlay,null],
  ['missing original',ctx,{...overlay,executingRoute:null},Geometry],
  ['missing candidate',ctx,{...overlay,candidateRoute:null},Geometry],
  ['single-point candidate',ctx,{...overlay,candidateRoute:[[0,0]]},Geometry],
  ['nonfinite original',ctx,{...overlay,executingRoute:[[0,0],[NaN,2]]},Geometry]
 ];
 for(const [name,changedCtx,changedOverlay,geometry]of variants){
  const doc=documentAt({left:0,top:0,width:1024,height:820});assert(Hud.paint(doc,ctx,overlay,Geometry));
  assert.equal(Hud.paint(doc,changedCtx,changedOverlay,geometry),null,name);assert.equal(doc.getElementById('hfRouteComparison').hidden,true,name+' does not leave the prior paths visible');
 }
});
check('overview, missing viewport and too-small viewport are withheld',()=>{
 const doc=documentAt({left:0,top:0,width:1024,height:820});assert(Hud.paint(doc,ctx,overlay,Geometry));doc.defaultView.flightView.isOverview=()=>true;
 assert.equal(Hud.paint(doc,ctx,overlay,Geometry),null);assert(doc.getElementById('hfRouteComparison').hidden);
 doc.defaultView.flightView.isOverview=()=>false;doc.ids.delete('flightView');assert.equal(Hud.paint(doc,ctx,overlay,Geometry),null);
 const narrow=documentAt({left:0,top:0,width:320,height:300});assert.equal(Hud.paint(narrow,ctx,overlay,Geometry),null);assert(narrow.getElementById('hfRouteComparison').hidden);
});
check('L2 has the identical route diagram without disclosing L3 values',()=>{
 const doc=documentAt({left:0,top:0,width:1024,height:820}),l2=Hud.paint(doc,{...ctx,mode:'l12'},overlay,Geometry),l3=Hud.paint(doc,ctx,overlay,Geometry);
 assert.deepEqual(l2,l3);assert(!/最近|预计|\d+s|余电/.test(doc.getElementById('hfRouteComparison').textContent),'route comparison does not duplicate forecast chips or countdown');
});
check('L1 shows the checked direction alone and clears old routes and legend',()=>{
 const doc=documentAt({left:0,top:0,width:1024,height:820});assert(Hud.paint(doc,ctx,overlay,Geometry));
 const cue={direction:'left',label:'建议向左避让'},l1={...ctx,mode:'l1'},minimal={visible:true,phase:'choice',comparisonActive:false,actionCue:cue};
 const result=Hud.paint(doc,l1,minimal,Geometry),node=doc.getElementById('hfRouteComparison');assert.deepEqual(result.actionCue,cue);assert.equal(node.hidden,false);assert.equal(node.dataset.representation,'avoidance-direction');assert.equal(node.querySelector('div').style.display,'none');
 for(const kind of ['original','candidate'])for(const layer of ['under','line'])assert.equal(node.querySelector('g.hf-plan-'+kind+'-'+layer).children.length,0,'L1 has no withheld route coordinates');
 assert(node.querySelector('g.hf-turn-glyph').querySelector('path').attributes.d.length>0);assert.equal(node.querySelector('text').textContent,cue.label);assert.equal(node.querySelector('circle').style.display,'none');
 assert.equal(Hud.paint(doc,l1,{...minimal,actionCue:null},Geometry),null);assert.equal(node.hidden,true,'missing actual action cue leaves no invented arrow');
});
check('all conditions share one checked action cue without adding prediction text',()=>{
 const doc=documentAt({left:0,top:0,width:1024,height:820}),actionCue={direction:'right',label:'建议向右避让'};let glyph;
 for(const mode of ['l1','l12','l123']){const scene={...overlay,comparisonActive:mode!=='l1',actionCue};assert(Hud.paint(doc,{...ctx,mode},scene,Geometry));const node=doc.getElementById('hfRouteComparison'),path=node.querySelector('g.hf-turn-glyph').querySelector('path').attributes.d;if(glyph)assert.equal(path,glyph);glyph=path;assert.equal(node.querySelector('text').textContent,actionCue.label);assert.equal(node.dataset.direction,'right');assert(!/最近|预计|\d+s|余电/.test(node.querySelector('text').textContent));}
});
check('stable repaint reuses segments and shorter paths remove stale ones',()=>{
 const doc=documentAt({left:0,top:0,width:1024,height:820});Hud.paint(doc,ctx,overlay,Geometry);const node=doc.getElementById('hfRouteComparison'),group=node.querySelector('g.hf-plan-candidate-line'),first=group.children[0];Hud.paint(doc,ctx,overlay,Geometry);assert.equal(group.children[0],first);
 Hud.paint(doc,ctx,{...overlay,executingRoute:[[0,0],[0,100]],candidateRoute:[[0,0],[0,100]]},Geometry);assert.equal(group.children.length,1);assert.equal(group.children[0],first);
});
check('coincident real routes do not get an invented visual separation',()=>{
 const doc=documentAt({left:0,top:0,width:1024,height:820}),same={...overlay,candidateRoute:clone(overlay.executingRoute)},plan=Hud.paint(doc,ctx,same,Geometry);
 assert.deepEqual(plan.original,plan.candidate);
});
check('actual cockpit heading is read from sampled position or smoothed display',()=>{
 const doc=documentAt({left:0,top:0,width:1024,height:820}),live=clone(ctx);delete live.state.heading;live.position.heading=180;
 const sampled=Hud.paint(doc,live,overlay,Geometry);assert(sampled);assert.equal(sampled.heading,180);
 live.state.displayHeading=179;assert.equal(Hud.paint(doc,live,overlay,Geometry).heading,179);
});
console.log('PASS perspective navigation HUD: '+count+' checks; actual DOM adapter, horizontal perspective, shared source at lower centre, near/far taper, L1 direction only, SAT/phase/overview/invalid-data withdrawal, stable repaint, immutable inputs.');
