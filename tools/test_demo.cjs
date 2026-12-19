'use strict';
require('./test_views.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const read=f=>fs.readFileSync(__dirname+'/../web/'+f,'utf8');
const html=read('index.html'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
assert.equal(ids.length,new Set(ids).size);
const env=vm.createContext({Blob,TextEncoder,TextDecoder,setTimeout,console});
for(const [,f] of html.matchAll(/<script defer src="(.+?)"><\/script>/g)){
 const src=read(f);
 for(const [,id] of src.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id),id+' missing');
 const script=new vm.Script(src,{filename:f});
 if(f!=='app.js')script.runInContext(env)
}
const {localProject,deviceProject,compareProjects,projectStamp,shapePad,tileWalk,renderBar,demoCard,kind,waveData,sorted,zipFiles,groove,drumMidi,readDrumMidi}=env;
{
 const p={version:1,scene:'soccer',motion:'dazzle',speed:'glide',lighting:'rainbow'};
 for(const scene of ['soccer','lake'])for(const motion of ['classic','flow','dazzle','trails'])
 for(const speed of ['slow','glide','quick'])for(const lighting of ['rainbow','photo','off']){
  const preset={version:1,scene,motion,speed,lighting};
  assert.deepEqual(env.driftPreset(preset),preset)
 }
 for(const bad of [null,{}, {...p,version:2},{...p,motion:'other'},{...p,scene:'../'},{...p,path:'x'}])
  assert.throws(()=>env.driftPreset(bad))
}
for(const [count,span] of [[4,960],[8,272]])for(let lane=0;lane<count;lane++){
 let last=0;
 for(let i=0;i<=140;i++){
  const offset=env.tileLane(i/10,lane,count,span);
  assert.ok(Number.isInteger(offset)&&Math.abs(offset)>=last&&Math.abs(offset)<=span);
  last=Math.abs(offset)
 }
 assert.equal(last,span)
}
for(let seed=0;seed<12;seed++){
 const walk=tileWalk(28,seed),copy=walk.states[0].slice();
 for(let i=0;i<56;i++){
  const {state,start,dest,f}=env.tileStep(walk,i+.5);
  assert.deepEqual(state,copy);assert.equal(copy[dest],15);
  assert.ok(f>0&&f<1);assert.equal(env.tileStep(walk,i+.99).f,1);
  [copy[start],copy[dest]]=[copy[dest],copy[start]]
 }
 assert.deepEqual(copy,walk.states[0])
}
console.log('Tile Drift row and column travel, forward slides and reverse solves passed.');
{
 const samples=new Uint8ClampedArray(64*32*4);
 for(let i=0;i<64*32;i++)samples.set(i%64<16&&i<512?[255,0,0,255]:[0,255,255,255],i*4);
 const palette=env.tilePalette(samples),walks=[tileWalk(28,712),tileWalk(28,3501)];
 assert.equal(palette[0],0);assert.equal(palette[31],8);
 const first=env.driftFrame(palette,walks,0);
 assert.equal(first[12]&31,0);assert.equal(first[0]&31,8);
 const hues=Array.from({length:24},()=>new Set());
 for(let n=0;n<62*6;n++){
  const row=env.driftFrame(palette,walks,n/6,false,true);
  row.forEach((v,i)=>{if(i<24)hues[i].add(v&31);else assert.equal(v&31,16)})
 }
 assert.ok(hues.every(h=>h.size===16&&!h.has(16)));
 for(const flow of [false,true]){
  const peaks=Array(32).fill(0);
  for(let n=0;n<62*6;n++){
   const lights=env.driftFrame(palette,walks,n/6,flow);
   assert.equal(lights.length,32);
   lights.forEach((v,i)=>{
    assert.ok(Number.isInteger(v)&&v>>5>=1&&v>>5<=3);
    assert.ok(i>=24?(v&31)===16:[0,8].includes(v&31));
    peaks[i]=Math.max(peaks[i],v>>5)
   })
  }
  assert.ok(peaks.slice(16).every(level=>level===3))
 }
}
console.log('Tile colors, pad orientation, all group accents and white screen keys passed.');
for(const [w,h] of [[960,272],[8192,5464],[1200,1900],[5000,800]]){
 for(const zoom of [100,193,250])for(const offset of [0,50,100]){
  const [x,y,width,height]=env.tileCrop(w,h,zoom,offset,100-offset);
  assert.ok(x<=0&&y<=0&&width+x>=960-1e-6&&height+y>=272-1e-6);
  assert.ok(Math.abs(width/height-w/h)<1e-6)
 }
}
async function testInstrument(){
 const {checkFolders,hasStorage}=env,controller=new AbortController();
 const calls=[],results=[];
 let active=0;
 const list=async path=>{
  assert.equal(active++,0);
  await Promise.resolve();
  calls.push(path.join('/'));active--;
  if(!path.length)return {rows:['Missing','Projects','Empty','Sounds','..','Projects'].map(label=>({dir:true,path:[label]}))
   .concat([{dir:true,path:['Projects','Child']}])};
  if(path[0]==='Missing')throw Object.assign(Error(),{status:400});
  if(path[0]==='Projects')return {rows:[{dir:true,path:['Projects','Child']}]};
  return {rows:[],partial:path[0]==='Sounds'}
 };
 const report={root:(_,labels,partial)=>assert.ok(partial),start(){},folder:(label,status)=>results.push(status)};
 await checkFolders(list,controller.signal,report);
 assert.deepEqual(calls,['','Missing','Projects','Empty','Sounds']);
 assert.deepEqual(results,['Unreadable','Readable','Empty · no visible items','Partial list']);
 assert.ok(hasStorage({free:0,total:4})&&!hasStorage({total:1})&&!hasStorage({free:4,total:3}));
 await assert.rejects(checkFolders(async path=>{
  if(path.length)throw Error('lost');
  return list(path)
 },controller.signal,report),/lost/);
 await checkFolders(async path=>{
  if(path.length){controller.abort();return {rows:[]}}
  return list(path)
 },controller.signal,report);
 assert.equal(results.length,4);
 console.log('Instrument checks passed for sequential scope, failures, cancellation and storage.')
}
async function testLibraryActions(){
 const nodes={},chosen=new Map();
 const elem=()=>({append(){},replaceChildren(){this.textContent=''}});
 const $=id=>nodes[id]??=elem();
 const ctx=vm.createContext({$,elem,chosen,TextEncoder,Blob,ended:false,busy:false,state:{page:'sounds'},
  paint(){},drawRows(){},notice(){},page(){},task:(label,fn)=>fn(),setTimeout});
 for(const f of ['library.js','organizer.js','verify.js','projects.js'])vm.runInContext(read(f),ctx);
 ctx.document={getElementById:$,createElement:elem};
 const rows=['First','Latest'].map(s=>({path:['Sounds',s+'.nksf'],size:3,modified:10}));
 let scanning=false;
 const calls=[];
 const library=ctx.libraryOrganizer(async(op,path,q,{cancel})=>{
  calls.push(cancel);
  return {rows,visited:2,cursor:scanning?'b'.repeat(32):null}
 });
 await library.read('sounds',true);
 function open(i){
  let finish;
  const data=new Promise(resolve=>{finish=()=>resolve(ctx.collectionText('Set '+i,[rows[i]]))});
  $('setFile').files=[{size:100,text:()=>data}];
  const done=$('setFile').onchange();return async()=>{finish();await done}
 }
 for(const order of [[0,1],[1,0]]){
  const loads=[open(0),open(1)];
  for(const i of order)await loads[i]();
  assert.equal($('setName').value,'Set 1');
  chosen.clear();$('setCheck').onclick();assert.deepEqual([...chosen.values()],[rows[1]])
 }
 const delayed=open(0);$('setClose').onclick();await delayed();assert.equal($('setActive').hidden,true);
 scanning=true;const scan=library.read('sounds',true);
 await Promise.resolve();$('scanCancel').onclick();
 assert.ok($('refresh').disabled&&$('orgRefresh').disabled);
 await assert.rejects(scan,/cancelled/);assert.deepEqual(calls,[false,false,true]);
 assert.equal($('refresh').disabled,false);assert.equal($('orgRefresh').disabled,false);
 scanning=false;await library.read('sounds',true);
 chosen.clear();
 for(const name of ['A','B'])chosen.set(name,{path:['Projects',name,'Test.mxprj'],size:3,modified:10});
 ctx.simulated=false;ctx.readFile=async()=>new Blob(['abc']);
 let changed=false;
 ctx.call=async(op,path)=>({rows:[{...chosen.get(path[1]),modified:changed?11:10}]});
 $('copyFolder').webkitdirectory=true;
 const handoff=ctx.handoff();await $('inspectPair').onclick();await $('compareSets').onclick();
 assert.match($('diffSummary').textContent,/1 identical/);
 changed=true;await assert.rejects($('packA').onclick(),/changed/);
 assert.equal($('diffSummary').textContent,'');assert.equal($('diffRows').textContent,'');
 ctx.selected=chosen.get('A');
 const downloads=[];
 ctx.saveAs=(blob,name)=>downloads.push({blob,name});
 ctx.call=async(op,path)=>({rows:path.length===2?
  [ctx.selected,{dir:true,path:[...path,'Samples']}]:
  [{path:[...path,'Keys.wav'],size:3,modified:10}]});
 await $('downloadProject').onclick();
 assert.equal(downloads.length,1);assert.equal(downloads[0].name,'A.zip');
 const archive=Buffer.from(await downloads[0].blob.arrayBuffer());
 assert.ok(archive.includes('A/Test.mxprj')&&archive.includes('A/Samples/Keys.wav'));
 assert.equal($('checkCopy').hidden,false);
 const file=(path,data)=>Object.assign(new Blob([data]),{webkitRelativePath:'Renamed/'+path});
 const sample=file('Samples/Keys.wav','abc'),project=file('Test.mxprj','abc');
 ctx.readFile=()=>{throw Error('Verification tried to reread the instrument')};
 $('copyFolder').files=[project,sample];await $('copyFolder').onchange();
 assert.match($('copyStatus').textContent,/2 of 2 copied files match/);assert.equal($('copyIssues').hidden,true);
 ctx.readFile=async()=>new Blob(['abc']);
 await $('downloadProject').onclick();
 $('copyFolder').files=[file('Test.mxprj','abc'),file('Samples/Keys.wav','abd'),file('extra.txt','extra')];
 await $('copyFolder').onchange();
 assert.match($('copyStatus').textContent,/1 of 2 copied files match. 0 missing, 1 changed, 1 extra/);
 assert.equal($('copyIssues').hidden,false);
 await $('downloadProject').onclick();$('copyFolder').files=[project];await $('copyFolder').onchange();
 assert.match($('copyStatus').textContent,/1 missing/);
 $('clearCopy').onclick();assert.ok($('copyCheck').hidden);
 await $('downloadProject').onclick();handoff.clear();assert.ok($('copyCheck').hidden);
 console.log('Integrated extracted copy checks passed.');
 downloads.length=0;
 ctx.readFile=async()=>{throw Error('Wi-Fi disconnected')};
 await assert.rejects($('downloadProject').onclick(),/disconnected/);
 assert.equal(downloads.length,0);
 console.log('Direct project ZIP, nested samples and interrupted transfer passed.');
 console.log('Collection ordering, close, scan retry and stale comparison checks passed.')
}
async function testMirror(){
 let now=0,calls=0,draws=0,handler,receive,abort;
 const timers=new Map(),nodes={};
 function $(id){
  return nodes[id]??={hidden:false,value:'5000',replaceChildren(){},removeAttribute(){},
   classList:{toggle(k,v){this[k]=v}},getContext:()=>({drawImage(){draws++},clearRect(){}})}
 }
 const document={hidden:false,addEventListener(event,fn){if(event==='visibilitychange')handler=fn}};
 class Clock extends Date{constructor(){super(now)}static now(){return now}}
 class Image{constructor(){this.naturalWidth=960;this.naturalHeight=272}async decode(){}}
 const ctx=vm.createContext({$,document,Date:Clock,Image,URL,AbortController,icon:()=>'',performance:{now:()=>now},
  setTimeout(fn,ms){timers.set(fn,now+ms);return fn},clearTimeout(fn){timers.delete(fn)}});
 vm.runInContext(read('mirror.js'),ctx);
 const png=new Blob(['test'],{type:'image/png'});
 const viewer=ctx.createMirror(false,async(op,path,q,scan,signal)=>{
  assert.equal(op,'screen');calls++;abort=signal;
  return calls===2?new Promise(resolve=>{receive=resolve}):png
 });
 viewer.configure(true);viewer.enter();assert.equal(calls,0);
 await $('snap').onclick();
 assert.equal(draws,1);assert.equal($('leftClock').dateTime,new Date(0).toISOString());
 assert.equal($('rightClock').dateTime,$('leftClock').dateTime);
 now=15000;for(const [fn,t] of timers)if(t<=now)fn();
 assert.equal($('viewer').classList.stale,true);assert.equal(calls,1);
 const pending=$('watch').onclick();document.hidden=true;handler();assert.ok(abort.aborted);
 assert.ok($('watch').disabled);
 receive(png);await pending;assert.equal(draws,1);assert.equal(timers.size,0);assert.equal($('watch').disabled,false);
 document.hidden=false;handler();assert.equal(calls,2);assert.equal($('viewer').classList.stale,true);
 await $('watch').onclick();assert.equal(draws,2);assert.equal($('viewer').classList.stale,false);
 document.hidden=true;handler();now+=16000;document.hidden=false;handler();
 assert.equal($('viewer').classList.stale,true);assert.equal(calls,3);
 viewer.clear();assert.equal(timers.size,0);assert.ok($('frameInfo').hidden&&$('png').disabled);
 console.log('Mirror timestamps, expiry, late responses, visibility and teardown passed.')
}
(async()=>{
 await testMirror();
 await testLibraryActions();
 await testInstrument();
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
 const {kitPack,kitCollect,kitPcm,kitDecode,kitLabel}=env;
 const clip=env.makeSound('kick',55,1);
 const original=await clip.arrayBuffer(),blank=Array(16).fill(null);
 const typed=kitPcm(original),audible=kitDecode(original,typed,allocate);
 assert.ok(audible.getChannelData(0).some(n=>Math.abs(n)>.05));
 const riff=original.slice(0,50),riffView=new DataView(riff);
 riffView.setUint32(4,42,true);riffView.setUint16(22,2,true);
 riffView.setUint32(28,44100*6,true);riffView.setUint16(32,6,true);riffView.setUint16(34,24,true);
 riffView.setUint32(40,6,true);new Uint8Array(riff,44).set([0,0,128,255,255,127]);
 const stereo=kitDecode(riff,kitPcm(riff),allocate);
 assert.equal(stereo.getChannelData(0)[0],-1);assert.ok(stereo.getChannelData(1)[0]>.99999);
 assert.throws(()=>kitPcm(original.slice(0,-1)),/PCM/);
 for(const n of ['../mix','mix.','nul','a/b','C:mix',''])assert.throws(()=>kitLabel(n));
 const sound=(id,local)=>({path:[id,'Hit.wav'],size:clip.size,kitId:id,source:id,local});
 const addKit=(pads,items,read=()=>{throw Error('Unexpected network call')},closed=()=>false)=>
   kitCollect(pads,items,15,read,()=>{},closed);
 const mixed=await addKit(blank,[sound('card'),sound('local',clip)],row=>{assert.equal(row.kitId,'card');return clip});
 assert.equal(mixed[15].id,'card');assert.equal(mixed[0].id,'local');assert.ok(blank.every(x=>!x));
 await assert.rejects(addKit(mixed,[sound('card')]),/already/);
 await assert.rejects(addKit(mixed,[sound('new')],()=>new Blob(['bad'])),/changed/);
 await assert.rejects(addKit(mixed,[sound('new',clip),sound('bad',new Blob([new Uint8Array(clip.size)]))]),/PCM/);
 await assert.rejects(addKit(blank,[sound('gone',clip)],null,()=>true),/ended/);
 await assert.rejects(addKit(blank,Array.from({length:17},(_,i)=>sound(String(i)))),/empty slots/);
 await assert.rejects(addKit(blank,Array.from({length:5},(_,i)=>({...sound(String(i)),size:16*1024*1024}))),/64 MiB/);
 assert.equal(mixed.filter(Boolean).length,2);
 const archiveRows=kitPack(mixed,'Test Kit');
 const kitZip=await zipFiles(archiveRows,r=>r.blob,()=>{},true);
 const unpack=spawnSync(process.platform==='win32'?'python':'python3',['-I','-B','-c',
  "import sys,io,zipfile; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); assert z.testzip() is None; assert z.namelist()==['Test Kit/01 Hit.wav','Test Kit/16 Hit.wav']; assert z.read(z.namelist()[0])==z.read(z.namelist()[1]); sys.stdout.buffer.write(z.read(z.namelist()[0]))"],
  {input:Buffer.from(await kitZip.arrayBuffer())});
 assert.equal(unpack.status,0,unpack.stderr?.toString());
 assert.deepEqual(unpack.stdout,Buffer.from(original));
 {
  const rows=['A.mxprj','B.mxprj'].map(name=>({path:['Music','Live',name],size:1,modified:1,dir:false}));
  const list=async()=>({partial:false,rows}),tick=()=>{};
  const many=Array.from({length:41},(_,n)=>({...rows[0],path:['Music',String(n),'A.mxprj']}));
  await assert.rejects(env.inspectBatch(many,()=>assert.fail('No reads over limit'),tick),/40 folders/);
  const plan=await env.inspectBatch(rows,list,tick);
  assert.equal(plan.groups.length,1);
  assert.equal(plan.items.length,2);
  const file=value=>new Blob([value]);
  const digest=await env.copyDigest(file('a'),tick);
  assert.equal(digest,require('node:crypto').createHash('sha256').update('a').digest('hex'));
  let n=0;
  await assert.rejects(env.prepareBatch(rows,plan,list,()=>file(++n>2?'b':'a'),tick,tick),/bytes changed/);
  const manifest=env.batchReference(rows.map(r=>({...r,sha256:digest}))).blob;
  const local=(name,blob)=>Object.assign(blob,{webkitRelativePath:'copy/'+name});
  const results=await env.verifyBatch([local('Maschwing-copy.json',manifest),local(rows[0].path.join('/'),file('b'))],tick,tick);
  assert.equal(results[0].status,'changed');assert.equal(results[1].status,'missing');
  let expected;
  const zip=await env.prepareBatch(rows,plan,list,()=>file('a'),tick,tick,s=>{expected=s});
  const checkZip=(blob,reference)=>env.verifyProjectZip(blob,tick,tick,reference);
  const sample=spawnSync(process.platform==='win32'?'python':'python3',['-I','-B','-c',
   "import runpy,sys;sys.stdout.buffer.write(runpy.run_path('tools/community.py')['changed_sample']())"],{cwd:__dirname+'/..'});
  assert.equal(sample.status,0,sample.stderr.toString());
  const exampleResult=await checkZip(new Blob([sample.stdout]));
  assert.equal(exampleResult.filter(r=>r.status==='matched').length,3);
  assert.equal(exampleResult.filter(r=>r.status==='changed').length,1);
  assert(expected);
  assert.equal((await checkZip(zip,expected)).filter(r=>r.status==='matched').length,2);
  const wrong=await env.prepareBatch(rows,plan,list,()=>file('b'),tick,tick);
  assert((await checkZip(wrong)).every(r=>r.status==='matched'));
  await assert.rejects(checkZip(wrong,expected),/Different copy/);
  await assert.rejects(env.verifyBatch([local('Maschwing-copy.json',manifest)],tick,tick,'other'),/Different copy/);
  const bytes=Buffer.from(await zip.arrayBuffer()),dir=bytes.readUInt32LE(bytes.length-6);
  const flip=i=>{const b=Buffer.from(bytes);b[i]^=1;return new Blob([b])};
  const first=30+bytes.readUInt16LE(26);
  assert.equal((await checkZip(flip(first)))[0].status,'changed');
  // Structural changes must fail even if all payload hashes still match.
  for(const i of [0,6,8,14,18,26,30,dir,dir+8,dir+16,dir+28,dir+42,dir+46,bytes.length-12,bytes.length-1])
   await assert.rejects(checkZip(flip(i)),/unsupported ZIP/);
  await assert.rejects(checkZip(zip.slice(0,-1)),/unsupported ZIP/);
  await assert.rejects(checkZip(new Blob([zip,'x'])),/unsupported ZIP/);
  let cancelled=false;
  await assert.rejects(env.verifyProjectZip(zip,s=>{if(s.startsWith('Checking'))cancelled=true},
   ()=>{if(cancelled)throw Error('Cancelled')}),/Cancelled/);
  assert.equal((await checkZip(zip)).length,2);
  console.log('Store-only ZIP, mismatched reference, damage, cancellation and retry passed.');

  const standalone=spawnSync(process.platform==='win32'?'python':'python3',['-I','-B','-c',
   "import runpy,sys;sys.stdout.buffer.write(runpy.run_path('tools/offline_zip.py')['verifier']())"],{cwd:__dirname+'/..'});
  assert.equal(standalone.status,0);
  const page=standalone.stdout.toString();
  assert(page.includes("connect-src 'none'"));
  new vm.Script(page.split('<script>')[1].split('</script>')[0]);
  console.log('Shared project folders, changed source and offline batch verification passed.')
 }
 console.log('Browser checks passed: UI, search, WAV, import, kit layout and byte preservation, projects, ZIP CRC, MIDI and invalid input.')
})().catch(e=>{console.error(e);process.exitCode=1});
