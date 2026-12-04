// The isolated high-fidelity modules are now maintained directly. Validate them;
// regenerating them from the legacy text cockpit would discard the reviewed UI.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dist=path.join(__dirname,'dist');
const files=['highfi.html','highfi-live.css','highfi-live.js','cockpit-highfi.js','n2-runtime-highfi.js','n4-runtime-highfi.js','lujiazui-world-highfi.js','route-evidence-highfi.js'];
for(const file of files){if(!fs.existsSync(path.join(dist,file)))throw Error('Missing reviewed source: '+file);if(file.endsWith('.js')&&!file.startsWith('lujiazui-world'))new vm.Script(fs.readFileSync(path.join(dist,file),'utf8'),{filename:file});}
const html=fs.readFileSync(path.join(dist,'highfi.html'),'utf8');
for(const file of files.filter(x=>x!=='highfi.html'))if(!html.includes(file))throw Error('Entry missing '+file);
const world=fs.readFileSync(path.join(dist,'lujiazui-world-highfi.js'),'utf8');
for(const match of world.matchAll(/from\s+['"]\.\/([^'"]+)['"]/g)){const local=match[1].split('?')[0];if(!fs.existsSync(path.join(dist,local)))throw Error('Missing world dependency: '+local);}
console.log('Reviewed high-fidelity sources and entry verified; legacy files unchanged.');
