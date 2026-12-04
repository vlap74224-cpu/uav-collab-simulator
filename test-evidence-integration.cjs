'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const path = require('node:path');
const E = require('./dist/evidence-engine');
const N4 = require('./dist/n4-decision');
const db = JSON.parse(fs.readFileSync('research/evidence/catalog.json', 'utf8'));
const review = require('./research/evidence/review.cjs').create(db);
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

// The pinned generated encounter is an offline computational regression source,
// not a set of urban drone flight observations or a source of numeric thresholds.
const raw = fs.readFileSync('research/evidence/nasa-H0.xyz');
assert.equal(crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob ' + raw.length + '\0'), raw])).digest('hex'), 'c867283f8e9ea71a0fc6e40c99eeff6e75f89a74', 'official source bytes match pinned Git blob');
assert.equal(sha256(raw), '2b771034ebcdc9370912ea87c3ffbc699f14c0e371f59f3f4df75ccd62586886');
assert.equal(db.trafficReference.rows.length, 242);
const lines = raw.toString('utf8').split(/\r?\n/).filter(line => /^(Ownship|Intruder),/.test(line));
for (const [index, line] of lines.entries()) {
  const [id, ...values] = line.split(',').map(value => value.trim());
  const [east, north, feet, track, knots, fpm, time] = values.map(Number);
  const row = db.trafficReference.rows[index], heading = track * Math.PI / 180;
  assert.equal(row.id, id); assert.equal(row.time, time);
  assert.equal(row.x, east * 1852); assert(Math.abs(row.y + north * 1852) < 1e-10);
  assert.equal(row.altitude, feet * .3048);
  assert(Math.abs(row.vx - Math.sin(heading) * knots * 1852 / 3600) < 1e-10);
  assert(Math.abs(row.vy + Math.cos(heading) * knots * 1852 / 3600) < 1e-10);
  assert.equal(row.vz, fpm * .3048 / 60);
}
assert(review.referenceCheck().passed);
for (const t of [0, 30, 60]) {
  const own = db.trafficReference.rows.find(row => row.id === 'Ownship' && row.time === t);
  const target = db.trafficReference.rows.find(row => row.id === 'Intruder' && row.time === t);
  const horizon = 120 - t, speed = Math.hypot(own.vx, own.vy);
  const route = [[own.x, own.y], [own.x + own.vx * horizon, own.y + own.vy * horizon]];
  const prediction = N4.prediction(route, speed, own.altitude, {...target, time: 0}, horizon, 40);
  const reference = review.cpa(own, target, horizon);
  assert(Math.abs(prediction.distance - reference.distance) < 1e-6);
  assert(Math.abs(prediction.seconds - reference.seconds) < 1e-6);
  const audit = review.auditRoute(route, speed, own.altitude, {...target, time: 0}, horizon);
  assert(Math.abs(audit.sampledMinimum - reference.distance) < .1);
}

// The flying application loads compiled parameters, not archives or audit tools.
const html = fs.readFileSync('dist/highfi.html', 'utf8');
assert(html.includes('evidence-rules.js'));
assert(!html.includes('evidence-db.js'));
assert(!html.includes('rules-summary.json'));
assert(!html.includes('data/evidence/'));
for (const name of ['trafficReference', 'sources', 'parameters', 'environment']) assert.equal(E.db[name], undefined);
for (const name of ['referenceCheck', 'cpa', 'auditRoute']) assert.equal(E[name], undefined);
assert.deepEqual(E.db.profiles, db.profiles, 'compilation preserves current experiment parameters');
assert(fs.statSync('dist/evidence-rules.js').size <= 1500);
assert(fs.statSync('dist/evidence-rules.js').size + fs.statSync('dist/evidence-engine.js').size <= 6500);
assert.equal(E.db.sourceCatalogHash, sha256(JSON.stringify(db)));
const {ruleHash, ...body} = E.db;
assert.equal(ruleHash, sha256(JSON.stringify(body)), 'rule hash identifies exact compiled contents');

// Compile into memory to check reproducibility without mutating released files.
function compileInMemory() {
  const files = new Map();
  const sandbox = {module: {exports: {}}, __dirname, console, Buffer, require(name) {
    if (name === 'node:fs') return {writeFileSync(file, content) { files.set(path.basename(file), content); }};
    return require(name);
  }};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('compile-runtime-rules.cjs', 'utf8'), sandbox);
  sandbox.module.exports(db);
  return files;
}
const compiled = compileInMemory(), repeated = compileInMemory();
assert.deepEqual([...compiled], [...repeated], 'same offline input produces byte-identical artifacts');
assert.equal(compiled.get('evidence-rules.js'), fs.readFileSync('dist/evidence-rules.js', 'utf8'));
assert.equal(compiled.get('rules-summary.json'), fs.readFileSync('dist/rules-summary.json', 'utf8'));

// Production planning consumes the compiled profile and energy function.
const C = require('./dist/core');
const sandbox = {UAV: C, UAVEvidence: {parameters: group => ({...E.parameters(group), buildingClearance: 28}), energy: () => 7}};
sandbox.window = sandbox; vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('dist/n2-decision.js', 'utf8'), sandbox);
assert.equal(sandbox.N2Decision.config().buildingClearance, 28);
assert.equal(sandbox.N2Decision.forecast([[0, 0], [120, 0]], 82, 12).endBattery, 75);
const cockpit = fs.readFileSync('dist/cockpit-highfi.js', 'utf8');
let energyCalls = 0;
const batteryRuntime = {state: null, mission: {id: 'N5', battery: 82}, window: {UAVEvidence: {energy(...args) { energyCalls++; return E.energy(...args); }}}};
vm.createContext(batteryRuntime);
vm.runInContext(cockpit.slice(cockpit.indexOf('function consumeFlightBattery('), cockpit.indexOf("$('collisionTrial').onclick=")), batteryRuntime);
function flyBattery(status, seconds, extra = {}, step = 1 / 60) {
  batteryRuntime.state = {status, battery: 23, speed: 12, altitude: 60, targetAltitude: 60, ...extra};
  for (let t = 0; t < Math.round(seconds / step); t++) batteryRuntime.consumeFlightBattery(step);
  return batteryRuntime.state.battery;
}
const cruiseBattery = flyBattery('running', 10), hoverBattery = flyBattery('manual', 10);
assert(cruiseBattery < hoverBattery && hoverBattery < 23, 'actual highfi movement and hovering both consume compiled energy');
assert(Math.abs(cruiseBattery - flyBattery('running', 10, {}, 4 / 60)) < 1e-9, 'actual highfi energy is invariant for equal flight time at 1x/4x');
assert(flyBattery('running', 10, {targetAltitude: 65}) < cruiseBattery);
assert(flyBattery('running', 10, {resourceExtraFlightRate: .01}) < cruiseBattery);
assert(flyBattery('running', 10, {landing: {}, verticalSpeed: -2}) < 23);
assert.equal(flyBattery('paused', 10), 23); assert.equal(flyBattery('running', 10, {landed: true}), 23);
assert.equal(flyBattery('running', 10, {battery: .001}), 0);
assert(energyCalls > 0, 'the active highfi controller calls the compact engine');
const oldCore = {module: {exports: {}}}; vm.createContext(oldCore);
vm.runInContext(fs.readFileSync('docs/backups/evidence-import-20261204/core.js', 'utf8'), oldCore);
for (const scenario of C.scenarios) assert.equal(JSON.stringify(C.validate(C.base, scenario)), JSON.stringify(oldCore.module.exports.validate(C.base, scenario)), 'legacy validation remains numerically identical without registry');
const dataCore = {module: {exports: {}}, UAVEvidence: {db: {environment: {bounds: {minX: -12, maxX: 12, minY: -5, maxY: 5}}}}};
vm.createContext(dataCore); vm.runInContext(fs.readFileSync('dist/core.js', 'utf8'), dataCore);
assert.equal(dataCore.module.exports.workArea.maxX, 12, 'explicit scene bounds override still works');
const compactCore = {module: {exports: {}}, UAVEvidence: {db: E.db}};
vm.createContext(compactCore); vm.runInContext(fs.readFileSync('dist/core.js', 'utf8'), compactCore);
assert.equal(JSON.stringify(compactCore.module.exports.workArea), JSON.stringify(C.workArea), 'compact rules use original scene configuration');
const safe = {branch: [[0, 0], [3, 0]], check: {valid: true}};
assert.deepEqual(E.rank([safe, {branch: [[0, 0], [1, 0]], check: {valid: false}}, {branch: [[0, 0], [.5, 0]]}]), [safe], 'unsafe or unchecked candidates cannot enter recommendation ranking');
assert.deepEqual(E.rank([{route: [[0, 0], [1, 0]], check: {valid: false}}]), []);

// Capture changing live inputs and mission overrides, referencing full context
// already saved in the original record instead of duplicating entire routes.
const state = {simTime: 2, battery: 80, route: [[0, 0], [100, 0]], altitude: 60, speed: 12};
const mission = {id: 'N4', n4Options: {planningSeconds: 3, maneuverSeconds: 6}};
const a = E.capture('decision_confirmed', {state, mission, position: {x: 24, y: 0}});
const b = E.capture('decision_confirmed', {state: {...state, simTime: 12, battery: 79.8}, mission, position: {x: 144, y: 0}});
assert.notDeepEqual(a.inputs, b.inputs);
assert.equal(a.ruleHash, E.db.ruleHash); assert.equal(a.sourceCatalogHash, E.db.sourceCatalogHash);
assert.equal(a.effectiveOptions.planningSeconds, 3); assert.equal(a.effectiveOptions.maneuverSeconds, 6);
assert.equal(a.effectiveOptions.threshold, E.parameters('n4').threshold);
assert.equal(a.recordLinks.route, 'after.state.route'); assert.equal(a.recordLinks.mission, 'after.mission');
assert.equal(a.inputs.route, undefined); assert.equal(a.route, undefined); assert.equal(a.mission, undefined);
assert.equal(a.modelCalibrated, false); assert(a.parameterIds.includes('n4.threshold'));
assert.equal(E.capture('frame', {}), null); assert.equal(E.energy(NaN, 1), null); assert.equal(E.energy(-1, 1), null);
assert.equal(db.parameters.length, 17);
assert(db.parameters.every(parameter => parameter.status === 'research-assumption'));
assert.equal(E.db.numericStatus, 'research-assumption'); assert.equal(E.db.aircraft.calibrated, false);

// N1 performance text must be based on actual completed-leg observations, not
// an arbitrary success percentage. Use production baseline/arrival recording.
const Photo = require('./dist/photo-mission');
const n1 = require('./test-highfi-compact-fixtures.cjs').n1Context();
const performance = () => Photo.projection(n1.mission, n1.state, n1.position).find(row => row[0] === '表现')[1];
assert.match(performance(), /暂无已完成航段记录/);
assert(!performance().includes('97%')); assert(!performance().includes('成功率'));
Photo.predictionFrame(n1.mission, n1.state, n1.position, 12);
n1.state.progress = 120 / C.length(n1.state.route);
n1.state.simTime = 10; n1.state.battery = 81.8; n1.state.status = 'photo';
n1.position = {x: 120, y: 0};
const observation = Photo.observeArrival(n1.mission, n1.state, 'checkin-0', [120, 0]);
assert.equal(observation.type, 'n1_forecast_observed');
assert.equal(Photo.statistics(n1.state).count, 1);
assert.match(performance(), /此前已完成1段飞行/);
assert(!performance().includes('97%')); assert(!performance().includes('成功率'));
console.log('PASS 242 pinned offline reference rows, production N4/reference CPA, compact deterministic rule compilation, unchanged parameter/energy use, feasible-only ranking, current-state provenance, explicit uncalibrated status and observed-only N1 performance');
