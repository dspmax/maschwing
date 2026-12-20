'use strict';
function inspectRecovery(project,list){
 return inspectBatch([project],list,()=>{},items=>{
  if(items.some(r=>!Number.isSafeInteger(r.modified)))
   throw Error('Missing file date. Scan the folder again.');
  // Reserve the exact size of the version 2 manifest before reading audio.
  return recoveryReference(items.map(r=>({...r,sha256:'0'.repeat(64)})))
 },true)
}
function recoveryReference(items){
 const files=items.map(({path,size,modified,sha256})=>({path,size,modified,sha256}));
 const blob=new Blob([JSON.stringify({version:2,files})]);
 if(blob.size>batchLimit)throw Error('Manifest is too large.');
 return {path:[batchManifest],size:blob.size,blob}
}
async function readRecovery(blob,guard){
 const text=await blob.text();guard();
 const d=JSON.parse(text);
 if(d.version!==2||!Array.isArray(d.files)||!d.files.length||
    d.files.some(r=>!Number.isSafeInteger(r.modified)||typeof r.sha256!=='string'||!/^[a-f0-9]{64}$/.test(r.sha256)))
  throw Error('Choose a ZIP from Review & copy.');
 batchPaths(d.files,{size:blob.size,path:[batchManifest]});
 if(await recoveryReference(d.files).blob.text()!==text)throw Error('Invalid copy manifest.');
 guard();return d.files
}
async function checkedMusicFile(r,deep,guard,signal){
 const mode=deep?'deep-v1':'verified-v1';
 const b=await session.request('file',{path:r.path,q:'',mode},signal);
 guard();
 if(b.size!==(deep?0:r.size)+32)throw Error('Missing receipt or incomplete file. Nothing accepted.');
 const bytes=new Uint8Array(await b.slice(-32).arrayBuffer());
 const digest=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
 guard();
 if(deep)return digest;
 const blob=b.slice(0,r.size);
 if(await copyDigest(blob,guard)!==digest)throw Error('Receipt mismatch. File rejected.');
 guard();return {...r,blob,sha256:digest}
}
function installRecovery(){
 const ui=id=>$('rc'+id),dialog=$('recovery'),say=s=>ui('Message').textContent=s;
 function state(label,tone=''){
  ui('State').textContent=label;ui('State').dataset.tone=tone
 }
 let parts=null;
 let delivered=false,plan,project,entries=[],opened=false,job,folder;
 const list=async path=>call('list',path,'',undefined,job.signal);
 function render(){
  if(parts)return parts.render(job);
  ui('Version').hidden=true;ui('Open').textContent='Open saved ZIP';
  ui('Input').multiple=false;ui('Keep').textContent='Save partial ZIP';
  const n=entries.length,all=plan?.items.length||0;
  ui('Scope').hidden=!plan;
  ui('Skipped').hidden=!plan?.excluded;
  ui('Skipped').textContent=plan?.excluded?skippedLabel(plan.excluded):'';
  ui('Progress').hidden=!n||n===all;
  ui('Progress').max=all||1;ui('Progress').value=n;
  ui('Files').replaceChildren(...(plan?.items||[]).map(r=>{
   const li=document.createElement('li'),stat=document.createElement('span');
   li.append(r.path.slice(project.path.length-1).join('/'),stat);
   stat.textContent=entries.some(e=>idOf(e)===idOf(r))?(opened?'Reopened':'Received'):bytes(r.size);
   return li
  }));
  ui('Cancel').hidden=!job;ui('Close').disabled=!!job;
  ui('Start').hidden=!!job||!all||(n===all&&opened)||ended;
  ui('Start').textContent=n===all?'Retry ZIP':n?'Resume copy':'Copy & verify';
  ui('Keep').hidden=!!job||!n||n===all;
  ui('Open').hidden=!!job||!plan;
  for(const key of ['Quick','Deep'])ui(key).hidden=!!job||!opened||ended;
  ui('Start').classList.toggle('primary',!delivered);
  ui('Open').classList.toggle('primary',delivered);
  ui('Deep').classList.toggle('primary',opened&&n===all);
  if(!job){
   const first=ui(delivered?'Open':opened&&n===all?'Deep':'Start');
   first.parentNode.prepend(first)
  }
 }
 async function run(label,fn,local=false){
  if(job)return;
  state(label);say('');
  const token=job=new AbortController();
  const guard=()=>{if(token.signal.aborted||job!==token||(!local&&ended))throw Error('Stopped.')};
  render();
  const timer=setTimeout(()=>token.abort(),parts?600000:120000);
  try{guard();await fn(guard)}
  catch(e){
   const kept=entries.length;
   const why=token.signal.aborted?'Cancelled.':e.status===400?'Receipts unavailable. Use Download folder ZIP for an ordinary copy.':e instanceof TypeError?'Connection interrupted.':e.message;
   state(token.signal.aborted?'Stopped':label==='Opening ZIP'?'ZIP not accepted':'Check needed','issue');
   if(parts){
    const message=e.status===429?'Busy. Wait for the other copy, then retry.':why;
    say(message+(label==='Opening ZIP'?' Selection unchanged.':' Saved parts stay on disk.'));
    return
   }
   say(why+(label==='Opening ZIP'&&opened?' Previous ZIP still selected.':'')+(plan?' '+kept+' of '+plan.items.length+' files in this tab.':'')+
    (kept===plan?.items.length&&!opened&&!delivered?' No ZIP sent. Retry ZIP while paired.':kept&&kept<plan.items.length?' Save a partial ZIP before refresh. Pair again, choose this folder and open that ZIP. The incomplete file will restart.' :''))
  }finally{clearTimeout(timer);job=null;render()}
 }
 async function versioned(guard){
  const fresh=await inspectRecovery(project,path=>session.request('list',{path,q:'',changes:'v1'},job.signal));
  guard();
  if(!fresh.split||fresh.stamp!==plan.stamp)throw Error('Folder changed. Close and rescan before copying.');
  return fresh.split.ordered.map(r=>{
   if(!/^[0-9a-f]{32}$/.test(r.change))throw Error('Change records unavailable. No part prepared.');
   return r.change
  })
 }
 async function preview(guard){
  const fresh=await inspectRecovery(project,list);guard();
  fresh.items.sort((a,b)=>Number(idOf(b)===idOf(project))-Number(idOf(a)===idOf(project))||idOf(a).localeCompare(idOf(b)));
  return fresh
 }
 async function same(guard){
  const fresh=await preview(guard);
  if(fresh.stamp!==plan.stamp)throw Error('Folder changed. Close and scan again.')
 }
 const fetchFile=(r,deep,guard)=>checkedMusicFile(r,deep,guard,job.signal);
 async function deepCheck(guard){
  for(const r of entries){
   say('Rechecking '+nameOf(r)+' against the source…');
   if(await fetchFile(r,true,guard)!==r.sha256)throw Error('Source differs · '+nameOf(r)+'. Keep the versions separate.')
  }
  await same(guard)
 }
 async function pack(guard){
  const rows=[...entries,recoveryReference(entries)];
  const z=await zipFiles(rows,r=>{guard();return r.blob},(i,n)=>{guard();say('Packing '+i+' of '+n+'…')},true);
  guard();return z
 }
 function save(zip,partial){
  const name=nameOf(project).replace(/\.mxprj$/i,'')+' - '+folder+' - '+(partial?'partial':'copy')+' - '+new Date().toISOString().replace(/\D/g,'')+'.zip';
  saveAs(zip,name);delivered=!partial;
  state(partial?'Partial copy · '+entries.length+' of '+plan.items.length:'Download requested');
  say(partial?'Save the partial ZIP before refreshing. Reopen it in this folder to resume.':'Open the saved ZIP to check the files on disk. If the download failed, choose Retry ZIP.')
 }
 $('recover').onclick=()=>{
  if(!selected||busy||ended||job)return;
  parts=null;delivered=false;project=selected;folder=project.path.at(-2);entries=[];opened=false;plan=null;
  ui('Title').textContent=nameOf(project).replace(/\.mxprj$/i,'');
  ui('Folder').textContent=project.path.slice(0,-1).join(' / ')+' · '+dates.format(project.modified*1000);
  dialog.showModal();
  run('Reading folder…',async guard=>{
   plan=await preview(guard);
   const count=plan.items.filter(r=>kind(r)==='Audio').length;
   ui('Audio').textContent=count?(count+' audio '+(count===1?'file':'files')+' in folder'):'No audio in folder';
   if(plan.split){
    parts=partCopy(plan,project,{ui,state,say,same,fetchFile,versioned});
    state(plan.items.length+' files · '+bytes(plan.total)+' · '+plan.split.groups.length+' ZIP parts');
    say('Keep the folder unchanged. Each part checks transferred files. Reopen all parts and recheck the source when done.');
    return
   }
   state(plan.items.length+(plan.items.length===1?' file':' files')+' · '+bytes(plan.total));
   say('Copy this folder or check a ZIP you saved earlier.')
  })
 };
 dialog.oncancel=e=>{e.preventDefault();if(job)job.abort();else ui('Close').click()};
 ui('Close').onclick=()=>{if(!job){parts=null;entries=[];plan=null;opened=false;dialog.close()}};
 ui('Cancel').onclick=()=>job?.abort();
 ui('Keep').onclick=()=>parts?parts.retry():run('Saving partial copy',async guard=>save(await pack(guard),true),true);
 ui('Start').onclick=()=>parts?(parts.hasReady()?parts.save():run('Preparing part',parts.prepare)):run('Copying folder',async guard=>{
  if(entries.length)await deepCheck(guard);else await same(guard);
  opened=false;delivered=false;
  for(const r of plan.items){
   if(entries.some(e=>idOf(e)===idOf(r)))continue;
   say('Receiving '+(entries.length+1)+' of '+plan.items.length+' · '+nameOf(r));
   const entry=await fetchFile(r,false,guard);
   guard();entries.push(entry);render()
  }
  const z=await pack(guard);
  await same(guard);guard();save(z,false)
 });
 ui('Open').onclick=()=>ui('Input').click();
 ui('Input').onchange=()=>{
  const files=Array.from(ui('Input').files),f=files[0];ui('Input').value='';
  if(!f||job||!plan||!dialog.open)return;
  run('Opening ZIP',async guard=>{
   if(parts)return parts.open(files,guard);
   const restored=await verifyProjectZip(f,say,guard,undefined,true);
   guard();
   if(restored.some(r=>!r.matched))throw Error('ZIP bytes do not match. Copy rejected.');
   if(!restored.some(r=>idOf(r)===idOf(project))||restored.some(r=>!plan.items.some(x=>idOf(x)===idOf(r))))throw Error('Different folder or file set. Choose the matching version.');
   entries=restored;opened=true;delivered=false;
   state(entries.length<plan.items.length?'Partial ZIP':'ZIP verified on disk');
   say('Reopened from disk · '+entries.length+' of '+plan.items.length+' files match the ZIP manifest. '+(entries.length<plan.items.length?'Resume rechecks these files first.':'Use Recheck source for current content.'))
  },true)
 };
 ui('Quick').onclick=()=>run('Checking sizes and dates',async guard=>{
  const fresh=await preview(guard);
  if(fresh.excluded!==plan.excluded)throw Error('Skipped count changed. Close and scan again.');
  if(fresh.stamp!==plan.stamp)throw Error('Folder changed. Close and scan again.');
  if(entries.some(r=>!fresh.items.some(x=>idOf(x)===idOf(r)&&x.size===r.size&&x.modified===r.modified)))throw Error('Metadata differs.');
  state('Sizes and dates only');
  say('Metadata matches for '+entries.length+' of '+plan.items.length+' files. Content was not checked.')
 });
 ui('Deep').onclick=()=>run('Comparing with source',async guard=>{
  if(parts)return parts.compare(guard);
  await deepCheck(guard);guard();
  const full=entries.length===plan.items.length;
  state(full?(plan.excluded?'Listed files verified':'Folder verified'):'Partial ZIP · '+entries.length+' of '+plan.items.length,full?'match':'');
  say('Source content matches all '+entries.length+' reopened files.'+(full?'':' Resume to copy the remaining files.'))
 })
}


// Parts use the same receipt transport and stored ZIP dialect as v2.
// Full inventory is repeated, so the user never needs a separate index file.
function splitPlan(items,project,excluded,legacy=false){
 const MiB=1048576,limit=128*MiB;
 if(items.length>512||items.reduce((s,r)=>s+r.size,0)>2048*MiB)
  throw Error('This folder exceeds 512 files or 2 GiB. Choose a smaller project.');
 for(const r of items){
  if(!Number.isSafeInteger(r.modified)||!Number.isSafeInteger(r.size)||!transferable(r)||
     !projectMedia.test(nameOf(r))||r.path.length>34||
     r.path.some(p=>typeof p!=='string'||p.length>255||/[\ud800-\udfff]/u.test(p)))
   throw Error('Unsupported name, date or size. Each file must fit 64 MiB.');
 }
 archivePaths(items);
 const key=idOf(project);
 const ordered=[...items].sort((a,b)=>Number(idOf(b)===key)-Number(idOf(a)===key)||
  (idOf(a)<idOf(b)?-1:1));
 const zero='0'.repeat(64),encoder=new TextEncoder();
 const inventory=(hashes,run,changes)=>legacy?
  {version:3,project:project.path,excluded,files:ordered.map(({path,size,modified},i)=>({path,size,modified,sha256:hashes[i]}))}:
  {version:4,run,project:project.path,excluded,files:ordered.map(({path,size,modified},i)=>({path,size,modified,change:changes[i],sha256:hashes[i]}))};
 const fingerprint=(index,guard)=>copyDigest(new Blob([JSON.stringify(index)]),guard);
 const manifest=(index,revision,number,count)=>{
  const blob=new Blob([JSON.stringify({index,revision,number,count})]);
  if(blob.size>batchLimit)throw Error('The common inventory exceeds 256 KiB. Choose a smaller folder.');
  return {path:[batchManifest],size:blob.size,blob}
 };
 const reserve=manifest(inventory(ordered.map(()=>zero),zero.slice(0,32),ordered.map(()=>zero.slice(0,32))),zero,512,512);
 const overhead=r=>76+2*encoder.encode(r.path.join('/')).length;
 const fixed=22+reserve.size+overhead(reserve);
 const groups=[];
 for(const [i,r] of ordered.entries()){
  const n=r.size+overhead(r);
  let g=groups.at(-1);
  if(!g||g.size+n>limit||g.items.length===99){
   g={items:[],offset:i,size:fixed,total:0};groups.push(g)
  }
  g.items.push(r);g.size+=n;g.total+=r.size
 }
 for(const g of groups)planZip([...g.items,reserve],true);
 return {groups,ordered,inventory,manifest,fingerprint,size:reserve.size}
}
function partCopy(plan,project,ctx){
 const {ui,say,state,same,fetchFile,versioned}=ctx;
 let {groups,ordered,inventory,manifest,fingerprint}=plan.split;
 let count=groups.length;
 let resumed=false,version=null,requested=new Set(),verified=new Set(),ready=null,blocked=false;
 const missing=()=>groups.findIndex((_,i)=>!requested.has(i));
 const mismatch=()=>{blocked=true;throw Error('Source changed. Keep the saved ZIPs separate. Close and rescan for a new set.')};
 const status=()=>verified.size+' of '+count+' reopened';
 function render(job){
  const next=missing(),complete=verified.size===count;
  ui('Scope').hidden=false;ui('Skipped').hidden=!plan.excluded;
  ui('Skipped').textContent=plan.excluded?skippedLabel(plan.excluded):'';
  ui('Files').replaceChildren(...groups.map((g,i)=>{
   const li=document.createElement('li'),label=document.createElement('strong'),badge=document.createElement('span');
   const tag=verified.has(i)?'Verified on disk':requested.has(i)?'Requested':ready?.i===i?'Ready':i===next?'Next':'Missing';
   label.textContent='Part '+(i+1);badge.textContent=tag;
   li.append(label,document.createTextNode(g.items.length+' files · '+bytes(g.total)),badge);
   if(i===next)li.dataset.next='yes';
   return li
  }));
  ui('Version').hidden=false;
  ui('Version').textContent=(version?'Set '+version.id.slice(0,12)+' · ':'')+status();
  ui('Progress').hidden=false;ui('Progress').max=count;ui('Progress').value=verified.size;
  ui('Open').textContent='Reopen saved parts';ui('Input').multiple=true;
  ui('Open').hidden=!!job;ui('Quick').hidden=true;
  ui('Deep').hidden=!!job||!complete||ended;
  ui('Keep').hidden=!!job||requested.size===verified.size||complete||!!ready||blocked||ended;
  ui('Keep').textContent='Retry last part';
  ui('Start').hidden=!!job||next<0||blocked||ended;
  ui('Start').textContent=ready?'Save part '+(next+1):requested.size?'Continue · part '+(next+1):'Prepare part 1';
  ui('Start').classList.add('primary');
  ui('Open').classList.toggle('primary',next<0&&!complete);
  ui('Deep').classList.toggle('primary',complete);
  ui('Cancel').hidden=!job;ui('Close').disabled=!!job;
 }
 // A run ID links parts. Only non-null hashes are receipts. Future files have
 // metadata hints, never fabricated content identities. Receipts are cumulative.
 async function stable(guard){
  if(version?.legacy){await same(guard);return}
  const hints=await versioned(guard);
  if(!version){
   const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
   version={id,hints,hashes:ordered.map(()=>null),legacy:false}
  }else if(hints.some((v,i)=>v!==version.hints[i]))mismatch()
 }
 async function compareReceipts(guard,complete){
  for(const [i,r] of ordered.entries()){
   const hash=version.hashes[i];
   if(!hash){
    if(complete)throw Error('Part missing. Reopen all saved ZIPs together.');
    continue
   }
   say('Checking source '+(i+1)+' of '+ordered.length+' · '+nameOf(r));
   if(await fetchFile(r,true,guard)!==hash)mismatch()
  }
 }
 async function compareAll(guard){
  if(verified.size!==count)throw Error('Reopen every part first.');
  await same(guard);
  await compareReceipts(guard,true);
  await same(guard)
 }
 async function prepare(guard){
  const i=missing(),g=groups[i];if(!g||blocked)return;
  await stable(guard);
  if(resumed){
   // On new input, check every recorded receipt once before fetching a gap.
   await compareReceipts(guard,false);
   await stable(guard)
  }
  const hashes=version.hashes.slice(),rows=[];
  for(const [j,r] of g.items.entries()){
   say('Part '+(i+1)+' · '+(j+1)+' of '+g.items.length+' · '+nameOf(r));
   const file=await fetchFile(r,false,guard),pos=g.offset+j;
   if(hashes[pos]&&file.sha256!==hashes[pos])mismatch();
   hashes[pos]=file.sha256;rows.push(file)
  }
  const end=g.offset+g.items.length;
  if(hashes.slice(0,end).includes(null))throw Error('Earlier part required.');
  const index=inventory(version.legacy?hashes:hashes.map((h,k)=>k<end?h:null),version.id,version.hints);
  const revision=await fingerprint(index,guard);
  rows.push(manifest(index,revision,i+1,count));
  const blob=await zipFiles(rows,r=>{guard();return r.blob},(n,total)=>{guard();say('Packing '+n+' of '+total)},true);
  await stable(guard);guard();
  if(blob.size>g.size)throw Error('Part size changed. Rescan.');
  version.hashes=hashes;resumed=false;
  ready={i,blob};state('Ready to save · '+bytes(blob.size));
  say('Save this ZIP before leaving. Source recheck still needed.')
 }

 function save(){
  if(!ready||ended)return;
  const {i,blob}=ready;
  const name=nameOf(project).replace(/\.[^.]+$/,'').slice(0,60)+' - '+version.id.slice(0,12)+' - '+String(i+1).padStart(2,'0')+' of '+count+'.zip';
  const link=document.createElement('a'),url=URL.createObjectURL(blob);
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
  ready=null;requested.add(i);
  state('Part '+(i+1)+' download requested');
  say(missing()<0?'Reopen all saved ZIPs together to verify the set.':'Check your downloads, then continue. After a break reopen all saved parts together.');
  render(false)
 }
 async function open(files,guard){
  if(files.length>512)throw Error('Too many parts. Select each part once.');
  const found=new Set();let set=null,layout;
  for(const [k,file] of files.entries()){
   let part;
   const decode=async blob=>{
    const text=await blob.text();guard();
    const {index,revision,number,count:n}=JSON.parse(text);
    const legacy=index?.version===3;
    if(!legacy&&index?.version!==4)throw Error('Unsupported part version.');
    if(set&&set.legacy!==legacy)throw Error('Mixed versions. Choose one set.');
    layout??=legacy?splitPlan(plan.items,project,plan.excluded,true):plan.split;
    if(files.length>layout.groups.length||!Number.isInteger(number)||number<1||number>n||
       n!==layout.groups.length||!Array.isArray(index.files)||index.files.length!==ordered.length||
       typeof revision!=='string'||!/^[0-9a-f]{64}$/.test(revision))throw Error('Wrong project or part count.');
    part=number-1;
    const g=layout.groups[part],end=g.offset+g.items.length;
    const id=legacy?revision:index.run;
    const hints=legacy?null:index.files.map(r=>r.change);
    const hex=h=>typeof h==='string'&&/^[0-9a-f]{32}$/.test(h);
    if(!legacy&&(!hex(id)||!hints.every(hex)))throw Error('Invalid set identity.');
    const hashes=index.files.map(r=>r.sha256);
    if(!hashes.every((h,i)=>!legacy&&i>=end?h===null:typeof h==='string'&&/^[0-9a-f]{64}$/.test(h)))
     throw Error('Missing or unexpected receipt.');
    const expected=layout.inventory(hashes,id,hints);
    if(await manifest(expected,revision,number,n).blob.text()!==text||await fingerprint(expected,guard)!==revision)
     throw Error('Different project or invalid part inventory. Keep versions separate.');
    if(!set)set={id,legacy,hints,hashes:hashes.slice()};
    if(set.id!==id||(!legacy&&hints.some((h,i)=>h!==set.hints[i])))throw Error('Mixed versions. Choose parts from one set.');
    for(const [i,h] of hashes.entries()){
     if(h&&set.hashes[i]&&set.hashes[i]!==h)throw Error('Mixed versions. Conflicting file receipts.');
     if(h)set.hashes[i]=h
    }
    if(found.has(part))throw Error('Duplicate part. Select each ZIP once.');
    if(file.size>g.size)throw Error('Part size mismatch.');
    return expected.files.slice(g.offset,end)
   };
   const rows=await verifyProjectZip(file,s=>say('ZIP '+(k+1)+' of '+files.length+' · '+s),guard,undefined,decode);
   if(rows.some(r=>!r.matched))throw Error('Damaged part. Select intact ZIPs and retry the missing part.');
   guard();found.add(part)
  }
  guard();
  groups=layout.groups;inventory=layout.inventory;count=groups.length;
  ready=null;version=set;verified=found;requested=new Set(found);blocked=false;resumed=true;
  state(found.size===count?'ZIPs intact · source unchecked':'Partial set · '+status());
  say(found.size===count?'Run Recheck source before relying on this copy. Files may have changed between parts.':
   'Missing '+groups.flatMap((g,i)=>found.has(i)?[]:[i+1]).join(', ')+'. Continue checks saved receipts. Recheck the complete set at the end.')
 }

 return {render,save,prepare,open,hasReady:()=>!!ready,
  retry(){const i=[...requested].reverse().find(i=>!verified.has(i));if(i===undefined)return;
   requested.delete(i);render(false);state('Part '+(i+1)+' needed');say('Continue to prepare it again.')},
  async compare(guard){await compareAll(guard);guard();state(plan.excluded?'Listed files verified':'Folder verified','match');say('All '+ordered.length+' files matched during recheck. This is not a snapshot.')}}
}
