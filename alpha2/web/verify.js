'use strict';
// Classic script alongside library.js and projects.js. One instance per handoff.
function createCopyVerifier(){
 let current;
 function clear(){
  current?.paths.clear();
  current=null;
 }
 function guard(job){
  if(current!==job)throw Error('Copy check cleared or superseded.');
 }
 function notify(job,progress){
  return (n,total)=>{guard(job);progress?.(n,total);guard(job)};
 }
 async function download(items,read,{progress,beforeSave,save}){
  clear();
  const job=current={paths:new Map(),ready:false};
  try{
   const rows=Array.from(items);
   const names=planZip(rows,true);
   const root=names[0].split('/')[0]+'/';
   if(names.some(name=>!name.startsWith(root)))throw Error('Choose one project folder.');
   // zipFiles reads each row once in archive order. Keep only its Blob and relative key.
   let index=0;
   const zip=await zipFiles(rows,async row=>{
    guard(job);
    const blob=await read(row);
    guard(job);
    job.paths.set(names[index++].slice(root.length),{size:blob.size,blob});
    return blob;
   },notify(job,progress),true);
   guard(job);
   await beforeSave?.();
   guard(job);
   save(zip);
   guard(job);
   job.ready=true;
  }catch(error){
   if(current===job)clear();
   throw error;
  }
 }
 async function verify(files,progress){
  const job=current;
  if(!job?.ready)throw Error('Download a project folder ZIP first.');
  job.ready=false;
  const local={paths:new Map()};
  try{
   local.paths=selectedFolder(files);
   const rows=await compareProjects(job,local,row=>{guard(job);return row.blob},notify(job,progress));
   guard(job);
   const labels={'Identical':'matched','A only':'missing','Different':'changed','B only':'extra'};
   const result={total:job.paths.size,matched:0,missing:0,changed:0,extra:0,files:[]};
   for(const {name,status} of rows){
    const label=labels[status];
    if(!label)throw Error('Unknown file comparison result.');
    result[label]++;
    result.files.push({name,status:label});
   }
   return result;
  }finally{
   local.paths.clear();
   if(current===job)clear();
  }
 }
 return {download,verify,clear};
}

function selectedFolder(files){
 if(!files.length||files.length>2000)throw Error('Select one extracted folder with up to 2,000 files.');
 const paths=new Map();
 let root;
 for(const blob of files){
  const parts=blob.webkitRelativePath.split('/');
  root??=parts[0];
  if(parts.length<2||root!==parts[0]||parts.some(p=>!p||p==='.'||p==='..'||p.includes('\\')))
   throw Error('Choose one extracted folder.');
  const name=parts.slice(1).join('/');
  if(paths.has(name))throw Error('Duplicate file path in selection.');
  paths.set(name,{size:blob.size,blob})
 }
 return paths
}

// Web Crypto is generally unavailable on the instrument's private HTTP origin.
// Stream SHA-256 in bounded blocks there. All accepted files are <= 64 MiB.
async function copyDigest(blob,guard){
 guard();
 if(globalThis.crypto?.subtle){
  const bytes=await blob.arrayBuffer();guard();
  const digest=await crypto.subtle.digest('SHA-256',bytes);guard();
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
 }
 const h=Uint32Array.of(0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19);
 const k=Uint32Array.of(
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2);
 const rot=(x,n)=>(x>>>n)|(x<<(32-n)),w=new Uint32Array(64);
 const padded=Math.ceil((blob.size+9)/64)*64;
 for(let pos=0;pos<padded;pos+=524288){
  const chunk=new Uint8Array(Math.min(524288,padded-pos));
  chunk.set(new Uint8Array(await blob.slice(pos,pos+chunk.length).arrayBuffer()));
  guard();
  const view=new DataView(chunk.buffer);
  if(blob.size>=pos&&blob.size<pos+chunk.length)chunk[blob.size-pos]=128;
  if(pos+chunk.length===padded)view.setUint32(chunk.length-4,blob.size*8);
  for(let off=0;off<chunk.length;off+=64){
   for(let i=0;i<16;i++)w[i]=view.getUint32(off+i*4);
   for(let i=16;i<64;i++){
    const x=w[i-15],y=w[i-2];
    w[i]=w[i-16]+(rot(x,7)^rot(x,18)^(x>>>3))+w[i-7]+(rot(y,17)^rot(y,19)^(y>>>10))
   }
   let [a,b,c,d,e,f,g,z]=h;
   for(let i=0;i<64;i++){
    const t=z+(rot(e,6)^rot(e,11)^rot(e,25))+((e&f)^(~e&g))+k[i]+w[i];
    const u=(rot(a,2)^rot(a,13)^rot(a,22))+((a&b)^(a&c)^(b&c));
    z=g;g=f;f=e;e=(d+t)|0;d=c;c=b;b=a;a=(t+u)|0
   }
   h[0]+=a;h[1]+=b;h[2]+=c;h[3]+=d;h[4]+=e;h[5]+=f;h[6]+=g;h[7]+=z
  }
  if(pos+chunk.length<padded)await new Promise(resolve=>setTimeout(resolve,0))
 }
 guard();
 return Array.from(h,x=>x.toString(16).padStart(8,'0')).join('')
}


// A shared folder is copied once, even when selected roots overlap.
const batchManifest='Maschwing-copy.json';
const batchLimit=256*1024;
function batchReference(items){
 const files=items.map(r=>({path:r.path,size:r.size,sha256:r.sha256||'0'.repeat(64)}));
 const blob=new Blob([JSON.stringify({version:1,files})]);
 if(blob.size>batchLimit)throw Error('Manifest too large. Choose fewer folders.');
 return {path:[batchManifest],size:blob.size,blob}
}
function batchPaths(items,reference){
 for(const r of items){
  if(!Array.isArray(r.path)||r.path.length<3||r.path.length>34||
     r.path.some(p=>typeof p!=='string'||p.length>255||/[\ud800-\udfff]/u.test(p))||
     !projectMedia.test(nameOf(r))||!Number.isSafeInteger(r.size)||!transferable(r))
   throw Error('Unsupported path or file size. Each file must be nonempty and at most 64 MiB.')
 }
 if(!items.some(r=>kind(r)==='Project'))throw Error('No projects in this copy.');
 if(items.length>99||items.reduce((s,r)=>s+r.size,reference.size)>128*1024*1024)
  throw Error('Choose fewer folders. Up to 99 files plus the manifest, 128 MiB total.');
 try{planZip([...items,reference],true)}catch{throw Error('Unsafe or conflicting names. Review the folder names.')}
}
function skippedLabel(n){
 return n+' hidden or unsupported '+(n===1?'entry was':'entries were')+' skipped.';
}
async function inspectBatch(selected,list,progress,makeReference=batchReference,parts=false){
 if(!selected.length||selected.length>99)throw Error('Choose 1 to 99 projects.');
 const within=(base,path)=>base.every((s,i)=>path[i]===s);
 const groups=[],items=[],seen=new Set(),found=new Map();
 let visits=0,excluded=0;
 for(const r of [...selected].sort((a,b)=>a.path.length-b.path.length)){
  if(kind(r)!=='Project'||r.path.length<3)throw Error('Choose projects in subfolders. Copying a library root is too broad.');
  const root=r.path.slice(0,-1);
  let group=groups.find(g=>within(g.root,root));
  if(!group){group={root,selected:[],files:[],total:0};groups.push(group)}
  group.selected.push(r)
 }
 let folders=groups.length;
 if(folders>40)throw Error('Choose up to 40 folders.');
 for(const g of groups){
  const queue=[g.root];
  for(const path of queue){
   progress('Checking folder '+(++visits)+' of up to 40 · '+path.join(' / '));
   const result=await list(path);
   if(result.partial!==false||!Array.isArray(result.rows))throw Error('Incomplete scan. No ZIP prepared.');
   const skipped=result.excluded===undefined?0:result.excluded;
   if(!Number.isSafeInteger(skipped)||skipped<0||!Number.isSafeInteger(excluded+skipped))
    throw Error('Invalid skipped count. Scan the folder again.');
   excluded+=skipped;
   for(const r of result.rows){
    if(!Array.isArray(r.path)||r.path.length!==path.length+1||!within(path,r.path)||
       typeof r.dir!=='boolean'||seen.has(idOf(r)))throw Error('Unexpected or duplicate folder entry.');
    seen.add(idOf(r));
    if(r.dir){
     if(++folders>40||r.path.length-g.root.length>10)
      throw Error('Folder too broad. Choose smaller folders (40 folders, 10 levels).');
     queue.push(r.path);continue
    }
    if(!transferable(r))throw Error(nameOf(r)+' cannot be copied. Each file must be nonempty and at most 64 MiB.');
    if(parts&&items.length>=512)throw Error('Over 512 files. Choose a smaller project.');
    if(!parts&&items.length>=99)throw Error('Too many files. Choose up to 99 files plus the manifest.');
    items.push(r);g.files.push(r);g.total+=r.size;found.set(idOf(r),r)
   }
  }
 }
 for(const r of selected){
  const now=found.get(idOf(r));
  if(!now||now.size!==r.size||now.modified!==r.modified)throw Error('Selected project missing or changed. Rescan Projects.')
 }
 const total=items.reduce((n,r)=>n+r.size,0);
 if(parts&&(items.length>99||total>128*1024*1024||total+makeReference(items).size>128*1024*1024)){
  const split=splitPlan(items,selected[0],excluded);
  return {groups,items,total,split,excluded,stamp:excluded+'|'+projectStamp({items})}
 }
 const reference=makeReference(items);
 batchPaths(items,reference);
 return {groups,items,total:items.reduce((n,r)=>n+r.size,0),manifestSize:reference.size,excluded,stamp:excluded+'|'+projectStamp({items})}
}
async function prepareBatch(selected,plan,list,read,progress,guard,rememberManifest){
 const entries=[];
 const check=async()=>{
  guard();
  const fresh=await inspectBatch(selected,list,progress);
  if(fresh.stamp!==plan.stamp)throw Error('Folder changed. Rescan and preview again.');
  guard()
 };
 await check();
 for(const [i,r] of plan.items.entries()){
  guard();progress('Copying '+(i+1)+' of '+plan.items.length+' · '+nameOf(r));
  const blob=await read(r);
  guard();
  if(blob.size!==r.size)throw Error('File size changed. Start again.');
  entries.push({...r,blob,sha256:await copyDigest(blob,guard)})
 }
 const reference=batchReference(entries);
 const zip=await zipFiles([...entries,reference],r=>{guard();return r.blob},
  (n,t)=>progress('Packing '+n+' of '+t),true);
 // Dates can be coarse. Compare a second read even if size and date agree.
 for(const [i,r] of entries.entries()){
  guard();progress('Rechecking source '+(i+1)+' of '+entries.length+' · '+nameOf(r));
  const blob=await read(r);
  guard();
  if(blob.size!==r.size||await copyDigest(blob,guard)!==r.sha256)
   throw Error('Source bytes changed. Save the project and start again.')
 }
 await check();
 if(rememberManifest)rememberManifest(await reference.blob.text());
 return zip
}
async function verifyBatch(files,progress,guard,expected){
 const local=selectedFolder(files);
 const ref=local.get(batchManifest)?.blob;
 if(!ref||ref.size>batchLimit)throw Error('Choose the extracted folder containing '+batchManifest+'.');
 const items=await readBatchManifest(ref,guard,expected);
 local.delete(batchManifest);
 const result=[];
 for(const [i,r] of items.entries()){
  guard();
  const name=r.path.join('/'),file=local.get(name);
  progress('Checking '+(i+1)+' of '+items.length+' · '+name);
  const status=!file?'missing':file.size!==r.size||await copyDigest(file.blob,guard)!==r.sha256?'changed':'matched';
  result.push({name,status});local.delete(name)
 }
 for(const name of local.keys())result.push({name,status:'extra'});
 guard();
 return result
}


async function readBatchManifest(ref,guard,expected){
 const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await ref.arrayBuffer());
 guard();
 let data;
 try{data=JSON.parse(text)}catch{throw Error('Unreadable manifest. Choose the original copy again.')}
 const invalid=()=>{throw Error('Invalid or unsupported copy manifest.')};
 if(data?.version!==1||!Array.isArray(data.files)||!data.files.length||data.files.length>99)invalid();
 const items=data.files;
 for(const r of items){
  if(typeof r?.sha256!=='string'||!/^[a-f0-9]{64}$/.test(r.sha256))invalid()
 }
 const reference={path:[batchManifest],size:ref.size};
 batchPaths(items,reference);
 // v1 uses exactly the compact writer representation. Reject duplicate JSON keys and extra fields.
 if(await batchReference(items).blob.text()!==text)invalid();
 guard();
 if(expected&&text!==expected)throw Error('Different copy. Choose the last project download from this tab or check another copy in the offline verifier.');
 return items
}

// Read only the exact store-only layout emitted by library.js. No extraction.
async function verifyProjectZip(zip,progress,guard,expected,recovery=false){
 const invalid=()=>{throw Error('Incomplete or unsupported ZIP. Choose the original Copy project folders download.')};
 const check=ok=>{if(!ok)invalid()};
 const read=async(at,size)=>{
  guard();
  check(at>=0&&at+size<=zip.size);
  const bytes=await zip.slice(at,at+size).arrayBuffer();
  guard();check(bytes.byteLength===size);
  return new DataView(bytes)
 };
 const u16=(view,at)=>view.getUint16(at,true),u32=(view,at)=>view.getUint32(at,true);
 const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
 const crc=async blob=>{
  let value=-1;
  for(let at=0;at<blob.size;at+=524288){
   guard();
   const part=new Uint8Array(await blob.slice(at,at+524288).arrayBuffer());
   guard();
   for(let i=0;i<part.length;i++)value=crcTable[(value^part[i])&255]^(value>>>8)
  }
  return ~value>>>0
 };
 progress('Reading ZIP directory…');
 check(zip.size>=22&&zip.size<=129*1024*1024);
 const end=await read(zip.size-22,22),count=u16(end,10),length=u32(end,12),start=u32(end,16);
 check(u32(end,0)===0x06054b50&&!u32(end,4)&&!u16(end,20)&&count===u16(end,8)&&count>=2&&count<=100);
 check(length<=batchLimit+46*count+batchManifest.length&&start+length+22===zip.size);
 const dir=await read(start,length),entries=[];
 let pos=0,offset=0,total=0;
 for(let i=0;i<count;i++){
  check(pos+46<=length&&u32(dir,pos)===0x02014b50);
  const size=u32(dir,pos+24),n=u16(dir,pos+28);
  // Writer fixes flags, versions, method, time and date. No extras, comments, disks or attributes.
  check(u16(dir,pos+4)===20&&u16(dir,pos+6)===20&&u16(dir,pos+8)===2048&&!u16(dir,pos+10));
  check(!u16(dir,pos+12)&&u16(dir,pos+14)===33&&u32(dir,pos+20)===size);
  check(!u32(dir,pos+30)&&!u32(dir,pos+34)&&!u32(dir,pos+38)&&u32(dir,pos+42)===offset);
  total+=size;
  check(n>0&&pos+46+n<=length&&size>0&&size<=(i===count-1?batchLimit:64*1024*1024)&&total<=128*1024*1024);
  const data=offset+30+n;
  check(data+size<=start);
  const local=await read(offset,30+n);
  check(u32(local,0)===0x04034b50&&same(new Uint8Array(local.buffer,4,26),new Uint8Array(dir.buffer,pos+6,26)));
  const name=new Uint8Array(dir.buffer,pos+46,n);
  check(same(name,new Uint8Array(local.buffer,30)));
  entries.push({name,blob:zip.slice(data,data+size),checksum:u32(dir,pos+16)});
  pos+=46+n;offset=data+size
 }
 check(pos===length&&offset===start);
 const ref=entries.pop(),encoder=new TextEncoder();
 check(same(ref.name,encoder.encode(batchManifest)));
 if(await crc(ref.blob)!==ref.checksum)throw Error('Damaged ZIP manifest. Download the project folders again.');
 const items=typeof recovery==="function"?await recovery(ref.blob):recovery?await readRecovery(ref.blob,guard):await readBatchManifest(ref.blob,guard,expected);
 check(items.length===entries.length);
 const result=[];
 for(const [i,r] of items.entries()){
  const name=r.path.join('/'),entry=entries[i];
  check(same(entry.name,encoder.encode(name))&&entry.blob.size===r.size);
  progress('Checking '+(i+1)+' of '+items.length+' · '+name);
  const digest=await copyDigest(entry.blob,guard);
  const matched=digest===r.sha256&&await crc(entry.blob)===entry.checksum;
  result.push(recovery?{...r,blob:entry.blob,matched}:{name,status:matched?'matched':'changed'})
 }
 guard();
 return result
}

function batchWorkflow(){
 const dialog=$('copyBatch'),status=$('batchStatus'),summary=$('batchSummary'),list=$('batchDetails');
 const pick=$('batchPicker'),save=$('saveBatch'),choose=$('verifyBatch'),close=$('closeBatch');
 const zipInput=$('projectZip'),zipButton=$('chooseZip'),source=$('checkedSource');
 let controller,plan,selected,expected;
 function reset(){
  plan=null;selected=[];pick.value='';summary.replaceChildren();list.replaceChildren();
  source.textContent=zipInput.value=status.textContent='';save.hidden=choose.hidden=zipButton.hidden=true
 }
 function dismiss(){
  controller?.abort();reset();dialog.close()
 }
 function stop(){
  if(!controller)return dismiss();
  controller.abort();close.disabled=true;progress('Cancelling…')
 }
 dialog.oncancel=e=>{e.preventDefault();stop()};
 close.onclick=stop;
 const progress=text=>{
  status.textContent=text;
  status.classList.toggle('batchWarn',/^(Incomplete|Differences|Cancelled|Partial)/.test(text))
 };
 function run(fn){
  if(busy||ended||controller)return;
  return task('',async()=>{
   const abort=controller=new AbortController();
   const guard=()=>{if(abort.signal.aborted||ended)throw Error('Cancelled.')};
   const folders=async path=>{guard();const data=await call('list',path,'',undefined,abort.signal);guard();return data};
   close.textContent='Cancel';save.hidden=true;zipButton.disabled=choose.disabled=true;
   try{await fn(guard,folders,abort.signal)}
   catch(e){
    if(!ended){
     plan=null;list.replaceChildren();summary.replaceChildren();
     dialog.scrollTop=0;progress(abort.signal.aborted?'Cancelled. No result.':'Incomplete · '+e.message.replace(/^Incomplete /,'Partial '))
    }
   }finally{
    controller=null;close.disabled=zipButton.disabled=choose.disabled=false;close.textContent='Close'
   }
  })
 }
 function open(title){
  reset();$('batchTitle').textContent=title;dialog.showModal();dialog.scrollTop=0
 }
 function offline(){
  zipButton.hidden=false;choose.hidden=!('webkitdirectory' in pick);
  if(expected)source.textContent='Checking against the last download from this tab.'
 }
 $('openVerify').hidden=false;
 $('openVerify').onclick=()=>{
  if(busy||ended)return;
  open('Check a project copy');offline()
 };
 if($('copyProjects'))$('copyProjects').onclick=()=>{
  if(busy||ended)return;
  open('Copy project folders');
  if(partial){progress('Partial scan. Rescan Projects before copying.');return}
  if(chosen.size>99){progress('Choose up to 99 projects.');return}
  selected=[...chosen.values()];
  run(async(guard,folders)=>{
   plan=await inspectBatch(selected,folders,progress);guard();
   progress(selected.length+' selected · '+plan.groups.length+' folders · '+plan.items.length+' files · '+bytes(plan.total)+' + '+bytes(plan.manifestSize)+' manifest');
   if(plan.excluded)summary.append(elem('p','batchWarn',skippedLabel(plan.excluded)));
   for(const g of plan.groups){
    const block=elem('section'),projects=g.files.filter(r=>kind(r)==='Project');
    block.append(elem('strong','',g.root.join(' / ')),elem('div','',g.files.length+' files · '+bytes(g.total)));
    if(projects.length>1)block.append(elem('p','batchWarn','Shared folder · copied once. Includes all '+projects.length+' projects here.'));
    if(g.files.length>20||g.total>32*1024*1024||g.files.some(r=>kind(r)==='Project'&&r.path.length>g.root.length+1))
     block.append(elem('p','batchWarn','Broad folder · review all nested files before copying.'));
    if(!g.files.some(r=>kind(r)==='Audio'))block.append(elem('p','batchWarn','No audio found. Check external samples.'));
    const details=elem('details');details.append(elem('summary','','Review files'));
    for(const r of g.files)details.append(elem('div','',r.path.slice(g.root.length).join('/')+' · '+bytes(r.size)));
    block.append(details);summary.append(block)
   }
   summary.append(elem('p','','Includes all supported music files in these folders. Save with samples first. Keep the projects unchanged during two reads.'));
   save.hidden=false
  })
 };
 save.onclick=()=>run(async(guard,folders,signal)=>{
  if(!plan)throw Error('Preview the folders again.');
  summary.replaceChildren();dialog.scrollTop=0;
  let reference;
  const zip=await prepareBatch(selected,plan,folders,r=>readFile(r,signal),progress,guard,text=>{reference=text});
  guard();saveAs(zip,'Maschwing-projects.zip');expected=reference;
  plan=null;summary.replaceChildren();dialog.scrollTop=0;
  progress('Sent to your browser · not verified. Choose the saved ZIP to check it.');
  offline()
 });
 function bind(button,input,isZip){
  button.onclick=()=>{if(!busy&&!ended){input.value='';input.click()}};
  input.onchange=()=>{
   if(busy||ended||!input.files.length)return;
   dialog.scrollTop=0;list.replaceChildren();summary.replaceChildren();source.textContent='';
   if(input.files.length>(isZip?1:2000)){
    input.value='';progress('Incomplete · Choose one ZIP or a folder with up to 2,000 files.');return
   }
   const files=Array.from(input.files);input.value='';
   source.textContent=isZip?files[0].name:files[0].webkitRelativePath.split('/')[0];
   check(files,isZip)
  }
 }
 bind(choose,pick,false);bind(zipButton,zipInput,true);
 function check(files,isZip){
  run(async guard=>{
   progress('Reading the local manifest…');
   const records=await (isZip?verifyProjectZip(files[0],progress,guard,expected):verifyBatch(files,progress,guard,expected));
   guard();
   const counts=['matched','missing','changed','extra'].map(s=>records.filter(r=>r.status===s).length);
   const ok=counts.slice(1).every(n=>!n);
   const success=expected?'Matches this tab’s last download':isZip?'ZIP matches its manifest':'Folder matches its manifest';
   progress((ok?success:'Differences found')+' · '+counts[0]+' matched · '+counts[1]+' missing · '+counts[2]+' changed · '+counts[3]+' extra');
   for(const r of records.sort((a,b)=>Number(a.status==='matched')-Number(b.status==='matched')))
    list.append(elem('li',r.status==='matched'?'':'batchWarn',r.status+' · '+r.name));
   dialog.scrollTop=0
  })
 };
 return ()=>{expected=null;dismiss()}
}
