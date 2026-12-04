'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
function compile(db){
 const sha=s=>crypto.createHash('sha256').update(s).digest('hex'),catalogHash=sha(JSON.stringify(db));
 const policies=[{id:'feasible-first',source:'nasa-daidalus-method',implementation:'Only checked feasible candidates may be ranked.'},{id:'current-state-recheck',source:'nasa-daidalus-method',implementation:'Use current position and traffic state at confirmation; reuse only a still-valid checked route.'},{id:'unsupported-is-unknown',source:'nist-validation',implementation:'Unavailable predictions stay unavailable; no fabricated success probabilities.'}];
 const body={version:'rules-20261204-v2',aircraft:{id:'generic-unselected',calibrated:false},profiles:db.profiles,numericStatus:'research-assumption',sourceCatalogHash:catalogHash,policyIds:policies.map(p=>p.id)};
 const rules={...body,ruleHash:sha(JSON.stringify(body))},code="(function(r){const d="+JSON.stringify(rules)+";if(typeof module==='object'&&module.exports)module.exports=d;else r.UAVEvidenceData=d;})(typeof window!=='undefined'?window:globalThis);\n";
 fs.writeFileSync(path.join(__dirname,'dist/evidence-rules.js'),code);fs.writeFileSync(path.join(__dirname,'dist/evidence-db.js'),code);
 const report=require('./research/evidence/review.cjs').create(db).referenceCheck();
 const summary={version:rules.version,ruleHash:rules.ruleHash,sourceCatalogHash:catalogHash,aircraft:rules.aircraft,profiles:db.profiles,parameters:db.parameters,policies,sources:db.sources.map(({files,...s})=>({...s,...(files?{modelParts:files.length}:{})})),review:report,limits:['数值阈值和能耗尚未按机型标定','文献支持计算方法和适用条件，不直接证明现有数值正确','完整资料、原始轨迹和离线核对工具在研究存档中，飞行页不加载它们']};
 fs.writeFileSync(path.join(__dirname,'dist/rules-summary.json'),JSON.stringify(summary));
 return {version:rules.version,ruleHash:rules.ruleHash,runtimeRulesBytes:Buffer.byteLength(code),offlineRows:db.trafficReference.rows.length,offlineReviewPassed:report.passed};
}
module.exports=compile;if(require.main===module)console.log(JSON.stringify(compile(JSON.parse(fs.readFileSync(path.join(__dirname,'research/evidence/catalog.json'),'utf8')))));
