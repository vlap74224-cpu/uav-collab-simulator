'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const source=fs.readFileSync('test-n2-continuous-highfi.cjs','utf8');
assert(source.includes('window:{worldReady:true'),'controlled runtime fixture must expose its actual browser environment');
new Function('require',source.replace('window:{worldReady:true','window:{UAVEvidence:require("./dist/evidence-engine"),worldReady:true'))(require);
