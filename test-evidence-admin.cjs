'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const rules=require('./dist/evidence-rules'),summary=JSON.parse(fs.readFileSync(path.join(__dirname,'dist/rules-summary.json'),'utf8'));
const code=fs.readFileSync(path.join(__dirname,'dist/evidence-admin.js'),'utf8');

function mount(metadata=summary){
 const elements=new Map(),listeners={},fetched=[];let reads=0,exported=null;
 function el(tag){return {tag,textContent:'',children:[],events:{},open:false,disabled:tag==='verify',append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v},addEventListener(k,fn){this.events[k]=fn},click(){}};}
 const $=id=>{if(!elements.has(id))elements.set(id,el(id));return elements.get(id);};
 const rows=Array.from({length:30},(_,i)=>({id:i,node:'N4',type:'decision_confirmed',decisionEvidence:{version:rules.version,inputs:{simTime:i,rate:1,source:'user_accept'}},after:{state:{route:[[i,0],[i+1,1]]},mission:{id:'N4'}}}));
 let control={phase:'ready',generation:7};const stored={recordGeneration:7,records:rows};
 const context={
  window:{UAVEvidenceData:rules,addEventListener:(k,fn)=>listeners[k]=fn},
  document:{getElementById:$,createElement:el},
  localStorage:{getItem(k){reads++;return JSON.stringify(k==='uav-record-control-v1'?control:stored);}},
  fetch:(url,options)=>{fetched.push({url,options});return metadata instanceof Error?Promise.reject(metadata):Promise.resolve({ok:true,json:()=>Promise.resolve(metadata)});},
  URL:{createObjectURL(blob){exported=JSON.parse(blob.parts[0]);return 'blob:download';},revokeObjectURL(){}},
  Blob:class{constructor(parts){this.parts=parts;}},setTimeout:fn=>fn(),Date,console
 };
 vm.createContext(context);vm.runInContext(code,context,{filename:'evidence-admin.js'});
 return {$,listeners,fetched,rows,get reads(){return reads;},get exported(){return exported;},set exported(value){exported=value;},set control(value){control=value;}};
}

(async()=>{
 const page=mount(),{$,listeners}=page;await new Promise(resolve=>setImmediate(resolve));
 assert.equal(page.reads,0,'initial load must not read experiment storage');
 assert.equal(page.fetched.length,1);assert.equal(page.fetched[0].url,'rules-summary.json?v=rules2');
 assert.equal(page.fetched[0].options.cache,'no-cache','metadata must be revalidated');
 assert.equal($('parameters').children.length,17);assert.equal($('sources').children.length,summary.sources.length);assert.equal($('policies').children.length,3);
 $('verify').onclick();assert.match($('result').textContent,/已保存结果/);assert.equal(page.reads,0,'view offline review must not parse trial records');
 listeners.storage({key:'uav-collab-v1'});assert.equal(page.reads,0,'closed record section must not read on storage event');
 $('recordDetails').open=true;$('recordDetails').events.toggle();assert.equal(page.reads,2);assert.equal($('ledger').children.length,20);assert.match($('ledger').children[0].textContent,/29s/);
 $('recordDetails').open=false;$('recordDetails').events.toggle();assert.equal($('ledger').children.length,0);assert.equal(page.reads,2);
 $('records').onclick();assert.equal(page.exported.records.length,30);assert.deepEqual(page.exported.records[0].after,page.rows[0].after,'export must preserve original route/state context');
 page.control={phase:'ready',generation:8};page.exported=null;$('records').onclick();assert.equal(page.exported,null);assert.match($('result').textContent,/没有此轮记录/);
 page.control={phase:'clearing',generation:9};const before=page.reads;$('records').onclick();assert.equal(page.reads,before+1,'clear lease prevents reading old payload');assert.equal(page.exported,null);
 $('download').onclick();assert.deepEqual(page.exported,rules);assert(!page.exported.trafficReference);assert(!page.exported.sources);
 const html=fs.readFileSync(path.join(__dirname,'dist/evidence.html'),'utf8');assert(!/evidence-db\.js|evidence-engine\.js|catalog\.json|nasa-H0\.xyz/.test(html));

 const mismatch=mount({...summary,ruleHash:'obsolete-summary'});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(mismatch.$('parameters').children.length,0,'mismatched metadata must not display parameters');
 assert.equal(mismatch.$('sources').children.length,0,'mismatched metadata must not display provenance');
 assert.equal(mismatch.$('verify').disabled,true,'mismatched offline review must remain unavailable');
 assert.match(mismatch.$('status').textContent,/刷新重试/);assert.equal(mismatch.reads,0);
 const unavailable=mount(Error('network unavailable'));await new Promise(resolve=>setImmediate(resolve));
 assert.equal(unavailable.$('verify').disabled,true);assert.match(unavailable.$('status').textContent,/刷新重试/);assert.equal(unavailable.reads,0);
 console.log('PASS evidence admin: rules-only entry; metadata-only fetch; zero eager record reads; recent20 preview; complete context export; generation and clear lease; precomputed offline review; mismatched and unavailable summary handling.');
})().catch(error=>{console.error(error);process.exitCode=1;});
