'use strict';
// Exercise the actual browser code with synthetic metadata. Input files are parsed as JSON only.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const ctx=vm.createContext({TextEncoder,Blob});
for(const name of ['library','views']){
 const code=fs.readFileSync(path.join(root,'web',name+'.js'),'utf8');
 new vm.Script(code,{filename:name+'.js'}).runInContext(ctx)
}
const {parse,compile,defaults}=vm.runInContext('MaschwingViews',ctx);
const {makeView}=vm.runInContext('MaschwingViews',ctx);
const rows=[
 {path:['A','Kick 01.WAV'],size:700},
 {path:['B','kick 01.wav'],size:720},
 {path:['B','Soft Snare.wav'],size:600},
 {path:['C','Break.wav'],size:8388609},
 {path:['D','Bass.mxprj'],size:9},
 {path:['A','Kick Drum'],dir:true,size:0},
 {path:['B','Kick.midi'],size:200},
 {path:['B','Bright.nksf'],size:80}
];
function checkView(file){
 if(fs.statSync(file).size>8192)throw Error('View exceeds 8 KiB.');
 const view=parse(fs.readFileSync(file,'utf8'));
 return compile(view)(rows)
}
const example=path.join(root,'examples/views/liquid-drums.json');
const matches=checkView(example);
const draft={name:'Drum hunt',type:'Audio',terms:' Kick, Snare, KICK ',repeated:true};
const created=makeView(draft,new Set(['my-drum-hunt']));
assert.equal(created.id,'my-drum-hunt-2');
assert.equal(JSON.stringify(created.contains),'["kick","snare"]');
assert.equal(compile(parse(JSON.stringify(created)))(rows).length,2);
assert.equal(compile(makeView({...draft,type:'Preset',terms:'',repeated:false},new Set()))(rows).length,1);
assert.throws(()=>makeView({...draft,type:'',terms:'',repeated:false},new Set()));
assert.throws(()=>makeView({...draft,terms:'<script>'},new Set()));
assert.throws(()=>makeView({...draft,terms:Array.from({length:25},(_,i)=>i).join(',')},new Set()));
assert.deepEqual(Array.from(matches,r=>rows.indexOf(r)),[0,1,2]);
assert.equal(new Set(defaults.map(v=>v.id)).size,defaults.length);
for(const v of defaults)compile(parse(JSON.stringify(v)))(rows);
assert.equal(compile(defaults.find(v=>v.id==='same-names'))(rows).length,2);
const template={version:1,id:'one',name:'One',kinds:['Audio']};
for(const extra of [{version:2},{id:'../view'},{name:'<svg>'},{contains:[]},{minBytes:12,maxBytes:8},
 {url:'ignored'},{onload:'ignored'},{script:'ignored'},{extensions:['*']},{kinds:['Device']},{repeatedName:'yes'},{contains:['x'.repeat(4096)]}]){
 assert.throws(()=>parse(JSON.stringify({...template,...extra})))
}
for(const raw of ['{}','null','[]','not json',' '.repeat(8193),'{"version":1,"__proto__":{}}'])assert.throws(()=>parse(raw));
assert.equal(compile(parse(JSON.stringify({...template,minBytes:700,maxBytes:700})))(rows).length,1);
console.log('Library view contract passed. Example matched 3 synthetic drum files.');
if(require.main===module){
 for(const file of process.argv.slice(2)){
  try{console.log('Custom view valid. Matches in test set:',checkView(file).length)}
  catch(e){console.error('View rejected:',e.code||e.message);process.exitCode=1}
 }
}
