'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const UI=require('./dist/highfi-live.js');
const make=(id,mode='l1')=>({mode,state:{status:'running',route:[[0,0],[50,0],[50,80],[100,80]],progress:0,altitude:60,planVersion:3},mission:{id,destination:{name:'实际终点',point:[100,80]}},position:{x:10,y:0},live:{}});
for(const id of ['N1','N2','N4','N5']){
 const ctx=make(id),before=JSON.stringify(ctx),marks=UI.navigationMarks(ctx);
 assert.equal(marks.length,1);assert.deepEqual(marks[0].point,[50,0]);assert.equal(marks[0].source,'executing');assert.equal(marks[0].direction,'right');assert.equal(marks[0].altitude,60);assert.equal(marks[0].kind,'turn');assert.equal(JSON.stringify(ctx),before);
}
const ctx=make('N2');ctx.mission.candidateRoute=[[10,0],[30,0],[30,-40],[100,80]];
for(const mode of ['l1','l12','l123']){
 const marks=UI.navigationMarks({...ctx,mode},{showCandidate:mode!=='l1'});
 assert.equal(marks.filter(x=>x.source==='candidate').length,mode==='l1'?0:1);
 assert.deepEqual(marks[0].point,[50,0]);
 if(mode!=='l1'){assert.deepEqual(marks[1].point,[30,0]);assert.equal(marks[1].direction,'left');assert.equal(marks[1].altitude,60);}
}
const edited=make('N2');edited.state.status='editing';assert.deepEqual(UI.navigationMarks(edited),[]);
for(const status of ['complete','collision']){const ended=make('N1');ended.state.status=status;assert.deepEqual(UI.navigationMarks(ended),[]);}
const ahead=make('N1');ahead.state.route=[[0,0],[20,0],[50,0],[50,80]];assert.deepEqual(UI.navigationMarks(ahead)[0].point,[50,0],'skip collinear internal samples without skipping the next actual turn');
const advanced=make('N1');advanced.state.progress=.5;advanced.position={x:50,y:65};assert.deepEqual(UI.navigationMarks(advanced)[0].point,[50,80],'show the next remaining turn after the prior vertex has been passed');
const same=make('N2','l12');same.mission.candidateRoute=[[10,0],[50,0],[50,-40]];const merged=UI.navigationMarks(same,{showCandidate:true});assert.equal(merged.length,1);assert.equal(merged[0].source,'candidate');
const n4=make('N4');n4.state.route=[[0,0],[100,0]];assert.deepEqual(UI.navigationMarks(n4),[],'N4 L1 never reintroduces the withheld destination label');
// The pending L1 rule must hide only the unconfirmed candidate, never the
// configured later task itinerary or the actual executing path.
const source=fs.readFileSync('./dist/highfi-live.js','utf8'),start=source.indexOf(' function syncRoutes('),end=source.indexOf(' function setupRouteGuidance(',start);
assert(start>=0&&end>start);const nodes=new Map(),classes=new Map();
for(const id of ['suggestedRoute','remainingRoute','waypoints','activeRoute']){const set=new Set(id==='remainingRoute'?['hf-hidden-candidate']:[]);classes.set(id,set);nodes.set(id,{classList:{toggle(k,v){v?set.add(k):set.delete(k);},remove(k){set.delete(k);}},getAttribute(){return '';}});}
const doc={getElementById:id=>nodes.get(id),querySelectorAll:()=>[],querySelector:()=>null,body:{dataset:{}}},sandbox={setText(){},finite:Number.isFinite};vm.createContext(sandbox);vm.runInContext(source.slice(start,end),sandbox);
sandbox.syncRoutes(doc,{mode:'l1',state:{status:'running'},mission:{id:'N2'}},{phase:'choice',showCandidate:false});
assert(classes.get('suggestedRoute').has('hf-hidden-candidate'));assert(!classes.get('remainingRoute').has('hf-hidden-candidate'));assert(!classes.get('activeRoute').has('hf-hidden-candidate'));
const affected={dataset:{},children:[],replaceChildren(...children){this.children=children;}};nodes.set('hfMapAffectedRoute',affected);doc.createElementNS=()=>({attributes:{},setAttribute(k,v){this.attributes[k]=v;}});
const restricted={mode:'l12',state:{status:'running',noFlyVisible:true,route:[[0,0],[100,0],[100,100]]},mission:{id:'N2',hazard:{x:50,y:0,r:10,margin:2}}};
sandbox.syncRoutes(doc,restricted,{phase:'choice',showCandidate:true});assert.equal(affected.children.length,1);assert.equal(affected.children[0].attributes.points,'0,0 100,0');assert.equal(affected.children[0].attributes.class,'hf-map-restricted-segment');
sandbox.syncRoutes(doc,{...restricted,mode:'l1'},{phase:'choice',showCandidate:false});assert.equal(affected.children.length,0,'L1 clears the reason-only restricted segment layer while retaining the actual route');
console.log('PASS four-node normal navigation, actual-height anchors, left/right turns, L1 candidate gating, remaining progress, collinear samples, duplicate anchors, terminal/editor cleanup and map-route visibility');
