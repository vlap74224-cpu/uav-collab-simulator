const fs=require('node:fs');const dir='dist/';
function change(file,a,b){const p=dir+file,s=fs.readFileSync(p,'utf8');if(s.includes(b))return;if(!s.includes(a))throw Error('Expected integration point missing: '+file);fs.writeFileSync(p,s.replace(a,b));}
change('highfi.html','<script src="core.js','<script src="evidence-db.js?v=evidence1"></script><script src="evidence-engine.js?v=evidence1"></script><script src="core.js');
change('core.js','const workArea={','const workArea=root.UAVEvidence?.db.environment.bounds||{');
change('sequence.js','const points=[','const points=root.UAVEvidence?.db.environment.taskPoints||[');
change('sequence.js','const landmarks=[','const landmarks=root.UAVEvidence?.db.environment.landmarks||[');
change('n2-decision.js','return {...defaults,...values,decisionSeconds:','return {...defaults,...root.UAVEvidence?.parameters(\'n2\'),...values,decisionSeconds:');
change('n2-decision.js','battery-distance*.0016-seconds*.001','battery-(root.UAVEvidence?.energy(distance,seconds)??(distance*.0016+seconds*.001))');
change('n4-decision.js','({...options,...m?.n4Options})','({...options,...root.UAVEvidence?.parameters(\'n4\'),...m?.n4Options})');
change('n4-decision.js','battery-distance*.0016-seconds*.001','battery-(root.UAVEvidence?.energy(distance,seconds)??(distance*.0016+seconds*.001))');
change('resource-mission.js',"revision='n5-p4-enroute-v4',reserve=15","revision='n5-p4-enroute-v4',reserve=root.UAVEvidence?.parameters('resource').reservePercent??15");
change('resource-mission.js','C.length(route)*.0016+C.length(route)/speed*(.001+Math.max(0,extraFlightRate))',"root.UAVEvidence?.energy(C.length(route),C.length(route)/speed,Math.max(0,extraFlightRate))??(C.length(route)*.0016+C.length(route)/speed*(.001+Math.max(0,extraFlightRate)))");
change('n2-runtime-highfi.js','const chosen=plans[0],other=plans[1]','const ranked=window.UAVEvidence?window.UAVEvidence.rank(plans):plans,chosen=ranked[0],other=ranked[1]');
change('n4-runtime-highfi.js','valid.sort((a,b)=>C.length(a.branch)-C.length(b.branch));return','if(window.UAVEvidence)valid.splice(0,valid.length,...window.UAVEvidence.rank(valid));else valid.sort((a,b)=>C.length(a.branch)-C.length(b.branch));return');
change('cockpit-highfi.js',"records.push({presentationVersion:","records.push({decisionEvidence:window.UAVEvidence?.capture(type,{state,mission,position:currentPosition(),live:mission?.id==='N4'?state.n4Snapshot:state.noFlySnapshot})||null,presentationVersion:");
change('admin.html','<main>','<main><p><a href="evidence.html">依据资料库与决策核对 ↗</a></p>');
// All changed shared modules have identical fallback behaviour in the legacy entry.
const changed=['core.js','sequence.js','n2-decision.js','n4-decision.js','resource-mission.js','n2-runtime-highfi.js','n4-runtime-highfi.js','cockpit-highfi.js'];let html=fs.readFileSync(dir+'highfi.html','utf8');for(const f of changed)html=html.replace(new RegExp(f.replaceAll('.','\\.')+'\\?v=[^"<> ]+','g'),f+'?v=evidence1');fs.writeFileSync(dir+'highfi.html',html);
console.log('Evidence registry integrated into configuration, forecasts, candidate ranking and stored decision records.');
