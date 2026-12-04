'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const dist=path.join(__dirname,'dist'),read=n=>fs.readFileSync(path.join(dist,n),'utf8'),index=read('index.html');
const archive=fs.readFileSync(path.join(dist,'legacy-text.html'));
assert.equal(crypto.createHash('sha256').update(archive).digest('hex'),'91740eb5e3b6135e9624edd8783706b6c3a2afb4ba7944e2dc9a2c28bc4f082e','legacy text entry remains byte-exact');
assert(!index.includes('cockpit.js')&&!index.includes('satCards')&&!index.includes('highfi-live.js'),'root entry only redirects, without booting either cockpit twice');
assert.match(index,/<a id="openCockpit" href="highfi\.html">/,'usable fallback when automatic navigation is unavailable');
const script=index.match(/<script>([\s\S]*?)<\/script>/)?.[1];assert(script,'root entry includes redirect');
for(const href of [
 'https://vlap74224-cpu.github.io/uav-collab-simulator/',
 'https://vlap74224-cpu.github.io/uav-collab-simulator/?release=rules-3a0e157',
 'https://vlap74224-cpu.github.io/uav-collab-simulator/index.html?node=N4&sat=l12#plan-2',
 'http://127.0.0.1:8765/index.html?qa=%E6%A3%80%E6%9F%A5#%E5%9C%B0%E5%9B%BE'
]){
 const current=new URL(href),fallback={},calls=[];
 const context={URL,window:{location:{href,search:current.search,hash:current.hash,replace:next=>calls.push(next)}},document:{getElementById:id=>{assert.equal(id,'openCockpit');return fallback;}}};
 vm.runInNewContext(script,context);
 const expected=new URL('highfi.html',current);expected.search=current.search;expected.hash=current.hash;
 assert.deepEqual(calls,[expected.href]);assert.equal(fallback.href,expected.href,'fallback uses same query and fragment as automatic redirect');
 assert.equal(new URL(calls[0]).origin,current.origin,'query input cannot change navigation origin');
}
for(const name of ['admin.html','experiment-guide.html']){
 const source=read(name);assert(!source.includes('href="index.html"'),name+' must not return to the old root target');assert(source.includes('href="highfi.html"'),name+' offers the current cockpit');
}
assert.match(read('admin.html'),/href="legacy-text\.html"[^>]*>旧文字版存档/,'archived entry is explicitly named');
const highfi=read('highfi.html');
for(const file of ['highfi-live.css','highfi-live.js','cockpit-highfi.js','evidence-rules.js','evidence-engine.js','lujiazui-world-highfi.js'])assert(highfi.includes(file),'current entry loads '+file);
for(const match of highfi.matchAll(/(?:src|href)="([^"#?]+)(?:\?[^"#]*)?"/g)){
 const file=match[1];if(/^(?:https?:|data:)/.test(file))continue;
 assert(fs.existsSync(path.join(dist,file)),'current entry dependency exists: '+file);
}
console.log('PASS root routes to current highfi with query/fragment and fallback, exact legacy archive, corrected return links, explicitly named archive and shipped highfi dependencies.');
