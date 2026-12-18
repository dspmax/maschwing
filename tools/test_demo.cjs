'use strict';
require('./test_views.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const read=f=>fs.readFileSync(__dirname+'/../web/'+f,'utf8');
const html=read('index.html'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
assert.equal(ids.length,new Set(ids).size);
const env=vm.createContext({Blob,TextEncoder,console});
for(const [,f] of html.matchAll(/<script defer src="(.+?)"><\/script>/g)){
 const src=read(f);
 for(const [,id] of src.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id),id+' missing');
 const script=new vm.Script(src,{filename:f});
 if(f!=='app.js')script.runInContext(env)
}
const {localProject,deviceProject,compareProjects,projectStamp,shapePad,tileWalk,renderBar,demoCard,kind,waveData,sorted,zipFiles,groove,drumMidi,readDrumMidi}=env;
(async()=>{
 for(let seed=0;seed<100;seed++){
  const {states,moves}=tileWalk(28,seed);
  assert.equal(states.length,29);
  const restored=states.at(-1).slice();
  for(let k=27;k>=0;k--){
   assert.equal(new Set(states[k+1]).size,16);
   const a=states[k].indexOf(15),b=moves[k];
   assert.equal(restored.indexOf(15),b);
   assert.equal(Math.abs(a%4-b%4)+Math.abs((a>>2)-(b>>2)),1);
   [restored[a],restored[b]]=[restored[b],restored[a]]
  }
  assert.deepEqual(restored,states[0])
 }
 const sim=demoCard(),root=await sim('list');
 assert.equal(root.rows.length,6);
 const {collectInventory,organizeFilter,matchCollection,parseCollection,collectionText}=env;
 const scan=await collectInventory((scan,cancel)=>sim('list',[],'',{scan,cancel}),()=>{},()=>false);
 const index=scan.index;
 const projects={page:'songs',q:''},presets={page:'sounds',q:''};
 assert.equal(organizeFilter(index,projects).length,5);
 assert.equal(organizeFilter(index,presets).length,8);
 assert.equal(organizeFilter(index,{...projects,repeat:true}).length,2);
 assert.equal(organizeFilter(index,{...presets,repeat:true}).length,2);
 const letterIndex=env.organizeIndex(['Synth A','Synth B'].map(x=>({path:['User Content',x,'Orbit.nksf']})));
 assert.equal(organizeFilter(letterIndex,{...presets,q:'orbit synth b'}).length,1);
 assert.equal(organizeFilter(index,{...presets,format:'NKS effects'}).length,1);
 assert.equal(organizeFilter(index,{...presets,folder:'User Content / Massive'}).length,2);
 const matches=organizeFilter(index,{...presets,q:'orbit MONARK'});
 assert.equal(matches.length,1);
 const list=parseCollection(collectionText('Live set',[matches[0],organizeFilter(index,projects)[0]]));
 assert.equal(matchCollection(index,list).allowed.size,2);
 list.members[0].modified++;
 list.members[1].path[0]='Moved';
 const stale=matchCollection(index,list);
 assert.equal(stale.allowed.size,0);assert.equal(stale.exceptions.length,2);
 list.members[1].path[0]='..';
 assert.throws(()=>parseCollection(JSON.stringify(list)));
 assert.throws(()=>parseCollection(collectionText('Repeat',[matches[0],matches[0]])));
 const cancelled=[];
 await assert.rejects(collectInventory(async(token,cancel)=>{
  cancelled.push(cancel);return {rows:[],cursor:'a'.repeat(32),visited:1}
 },()=>{},()=>true),/cancelled/);
 assert.deepEqual(cancelled,[false,true]);
 console.log('Project and preset index, filters, collection matching and cancellation passed.');
 assert.equal((await sim('list',['Night Drive'])).rows.length,12);
 const kicks=(await sim('list',[],'kICk')).rows;
 assert.equal(kicks.length,3);
 assert.equal(sorted(kicks,'Audio','name',1)[0].path.at(-1),'02  Low Kick.wav');
 assert.equal(kind({path:['bass.mxprj']}),'Project');
 const midi=(await sim('list',['MIDI'])).rows[0];assert.equal(kind(midi),'MIDI');
 assert.equal(readDrumMidi(await (await sim('file',midi.path)).arrayBuffer()).hits,1);
 const readItem=r=>sim('file',r.path);
 const data=await (await readItem(kicks[0])).arrayBuffer();
 const info=waveData(data);assert.equal(info.rate,44100);assert.ok(info.peaks.some(x=>x>.2));
 assert.equal(waveData(data.slice(0,65)),null);
 const file=new Blob([data]);file.name='New.wav';
 await sim('upload',[],'',file);await assert.rejects(sim('upload',[],'',file),/exists/);
 const nested=await zipFiles(kicks,readItem,()=>{},true);
 const decoded=spawnSync(process.platform==='win32'?'python':'python3',['-I','-B','-c',
 "import io,zipfile,sys,json;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.testzip() is None;print(json.dumps(z.namelist()))"],
 {input:Buffer.from(await nested.arrayBuffer())});
 assert.equal(decoded.status,0,decoded.stderr?.toString());
 assert.deepEqual(JSON.parse(decoded.stdout),Array.from(kicks,k=>k.path.join('/')));
 for(const paths of [[['..','A.wav']],[['X','CON.wav']],[['A','B.wav'],['a','b.wav']],[['A','B.wav'],['A','B.wav','C.wav']],[['A/B.wav']]]){
  let reads=0;
  await assert.rejects(zipFiles(paths.map(path=>({path,size:5})),()=>{reads++},()=>{},true),/unsafe/);
  assert.equal(reads,0)
 }
 const local=(path,data)=>Object.assign(new Blob([data]),{webkitRelativePath:path,lastModified:1});
 const left=localProject([local('V1/Kit.mxprj','A'),local('V1/Samples/Pad.wav','audio'),local('V1/A.wav','X'),local('V1/no.txt','text')]);
 assert.equal(left.excluded,1);
 const right=localProject([local('V2/Kit.mxprj','B'),local('V2/Samples/Pad.wav','audio'),local('V2/B.wav','X')]);
 const delta=await compareProjects(left,right,r=>r.blob,()=>{});
 const changes=Object.fromEntries(delta.map(r=>[r.name,r.status]));
 assert.deepEqual(changes,{'Kit.mxprj':'Different','Samples/Pad.wav':'Identical','A.wav':'A only','B.wav':'B only'});
 assert.throws(()=>localProject([local('V1/A.mxprj','a'),local('V1/B.mxprj','b')]),/dedicated/);
 const bundle=await zipFiles(left.items,r=>r.blob,()=>{},true);
 const checkProject=spawnSync(process.platform==='win32'?'python':'python3',['-I','-B','-c',
 "import io,zipfile,sys;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.testzip() is None and len(z.namelist())==3 and z.read('V1/Kit.mxprj')==b'A' and z.read('V1/Samples/Pad.wav')==b'audio'"],
 {input:Buffer.from(await bundle.arrayBuffer())});
 assert.equal(checkProject.status,0,checkProject.stderr?.toString());
 const project={path:['Projects','V1','Kit.mxprj'],size:1,modified:100};
 const sub={dir:true,path:['Projects','V1','Samples']};
 const sample={path:[...sub.path,'Pad.wav'],size:5};
 const instrument=await deviceProject(project,async path=>({rows:path.length===2?[project,sub]:[sample]}));
 assert.equal(instrument.paths.get('Samples/Pad.wav').original,sample);
 const alt={...project,path:['Projects','Archive','Kit.mxprj']};
 const older=await deviceProject(alt,async()=>({rows:[alt]}));
 assert.equal(env.comparisonCost(instrument,older),2);
 assert.equal(env.comparisonCost(left,right),0);
 const originals=[];
 const pairDiff=await compareProjects(instrument,older,async item=>{
  originals.push(item.original);return new Blob([item.original===project?'1':'2'])
 },()=>{});
 assert.deepEqual(originals,[project,alt]);
 assert.equal(pairDiff.find(r=>r.name==='Kit.mxprj').status,'Different');
 assert.equal(pairDiff.find(r=>r.name==='Samples/Pad.wav').status,'A only');
 await assert.rejects(deviceProject(project,async()=>({rows:[{...project,modified:101}]})),/changed/);
 await assert.rejects(deviceProject(project,async()=>({rows:[{...project,size:9}]})),/changed/);
 const stamp=projectStamp(instrument);instrument.items[0].modified++;assert.notEqual(stamp,projectStamp(instrument));
 await assert.rejects(deviceProject(project,async()=>({partial:true})),/incomplete/);
 await assert.rejects(deviceProject({...project,path:['Projects','Kit.mxprj']},async()=>({rows:[]})),/root/);
 const out=await zipFiles([...kicks,kicks[0]],readItem,()=>{});
 const verify=spawnSync(process.platform==='win32'?'python':'python3',['-I','-B','-c',
 "import io,zipfile,sys;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.testzip() is None and len(set(z.namelist()))==4 and z.read(z.namelist()[0])==z.read(z.namelist()[3])"],
 {input:Buffer.from(await out.arrayBuffer())});
 assert.equal(verify.status,0,verify.stderr?.toString());
 await assert.rejects(zipFiles(Array(101).fill(kicks[0]),readItem,()=>{}),/100/);
 await assert.rejects(zipFiles([{...kicks[0],size:1}],readItem,()=>{}),/changed/);
 for(const name of ['liquid','half','house']){
  for(const tempo of [40,120,172,240]){
   const bar=groove(name),bytes=drumMidi(bar,tempo),parsed=readDrumMidi(bytes.buffer);
   assert.deepEqual(parsed.bar,bar);assert.equal(parsed.bpm,tempo);assert.equal(parsed.skipped,0);
   assert.throws(()=>readDrumMidi(bytes.slice(0,-3).buffer))
  }
 }
 const allocate=(channels,length,sampleRate)=>{
  const data=Array.from({length:channels},()=>new Float32Array(length));
  return {numberOfChannels:channels,length,sampleRate,getChannelData:i=>data[i]}
 };
 const src=allocate(1,4800,48000);src.getChannelData(0).fill(1);
 const patch={pitch:12,level:50,decay:100,tone:100};
 const tuned=shapePad(src,patch,allocate);
 assert.equal(tuned.length,2400);assert.equal(tuned.getChannelData(0)[100],.5);
 assert.equal(shapePad(src,{...patch,bypass:true},allocate),src);
 assert.ok(shapePad(src,{...patch,decay:1},allocate).getChannelData(0)[2200]<.01);
 assert.ok(shapePad(src,{...patch,tone:1},allocate).getChannelData(0)[0]<.1);
 const wrap=groove('empty');wrap[0][15]=127;
 const mono=new Float32Array(8000);mono[4000]=.5;
 const rendered=await renderBar(wrap,120,Array(4).fill({getChannelData:()=>mono,numberOfChannels:1}),32000).arrayBuffer();
 assert.equal(waveData(rendered).duration,2);assert.equal(waveData(rendered).channels,2);
 assert.ok(new DataView(rendered).getInt16(44,true)>0);
 const bad=drumMidi(groove('half'),98);bad[12]=255;assert.throws(()=>readDrumMidi(bad.buffer));
 const running=Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,2,0,96,77,84,114,107,0,0,0,4,0,255,47,0,
  77,84,114,107,0,0,0,14,0,153,36,64,25,38,100,24,67,100,0,255,47,0]);
 const result=readDrumMidi(running.buffer);
 assert.equal(result.hits,2);assert.equal(result.skipped,1);assert.equal(result.rounded,1);
 console.log('Browser checks passed: UI, search, WAV, offline import, project packaging and comparison, ZIP CRC, MIDI round-trip and invalid input.')
})().catch(e=>{console.error(e);process.exitCode=1});
