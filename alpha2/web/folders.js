'use strict';

// Expand only on Review. Use the same allowlisted /list and /file operations
// as ordinary navigation. Never ask the instrument to build or store a ZIP.
const folderFileLimit=500;
async function reviewFolders(selected,list,progress,guard,locations=new Map()){
 const roots=[],explicit=new Map(),files=new Map(),pending=[],seen=new Set();
 const under=(path,base)=>base.every((part,i)=>path[i]===part);
 const tooLarge=()=>{throw Error('Choose a smaller folder. Up to 500 files, 128 MiB and 128 folders per ZIP.')};
 let total=0,excluded=0,empty=0;
 function add(r){
  if(!transferable(r)||!Number.isSafeInteger(r.size))
   throw Error(nameOf(r)+' is empty or exceeds 64 MiB. Select smaller files.');
  if(files.has(idOf(r)))throw Error('Duplicate folder entry. Refresh and try again.');
  files.set(idOf(r),r);total+=r.size;
  if(files.size>folderFileLimit||total>128*1024*1024)tooLarge()
 }
 for(const r of [...selected].sort((a,b)=>a.path.length-b.path.length)){
  if(!r.dir)explicit.set(idOf(r),r);
  if(roots.some(root=>under(r.path,root)))continue;
  if(!r.dir){add(r);continue}
  if(roots.length>=128)tooLarge();
  roots.push(r.path);pending.push(r.path)
 }
 for(const path of pending){
  guard();
  if(seen.has(pathKey(path)))throw Error('Duplicate folder. Refresh and try again.');
  seen.add(pathKey(path));
  progress(path,seen.size);
  const result=await list(path);guard();
  if(result.partial!==false||!Array.isArray(result.rows))throw Error('Incomplete listing. Choose a smaller folder.');
  excluded+=result.excluded||0;
  if(!result.rows.length)empty++;
  for(const r of result.rows){
   if(!Array.isArray(r.path)||r.path.length!==path.length+1||!under(r.path,path)||typeof r.dir!=='boolean')
    throw Error('Unexpected folder entry.');
   if(!r.dir){add(r);continue}
   if(pending.length>=128||r.path.length>32)tooLarge();
   pending.push(r.path)
  }
 }
 for(const [id,r] of explicit){
  const actual=files.get(id);
  if(!actual||actual.size!==r.size||actual.modified!==r.modified)throw Error('Selection changed. Refresh and select again.')
 }
 if(!files.size)throw Error('No supported music files in this selection.');
 const single=roots.length===1&&[...files.values()].every(r=>under(r.path,roots[0]));
 const cardPath=([label,...tail])=>[...(locations.get(label)||label).split('/'),...tail];
 const base=single?cardPath(roots[0]):[];
 const items=[...files.values()].map(source=>({
  ...source,source,path:cardPath(source.path).slice(single?base.length-1:0)
 }));
 try{planZip(items,true,folderFileLimit)}
 catch{throw Error('Some names conflict or cannot be unpacked safely. Choose a smaller selection.')}
 const stamp=JSON.stringify([excluded,[...seen].sort(),items.map(r=>JSON.stringify([r.source.path,r.size,r.modified])).sort()]);
 return {items,total,excluded,empty,stamp,name:single?base.at(-1):'Maschwing-selection'}
}

function folderDownloads(){
 const dialog=$('transfers'),list=$('transferList'),info=$('zipInfo'),totals=$('totals');
 const save=$('exportZip'),bar=$('zipProgress'),cancelButton=$('cancelCopy');
 let current=null;
 function cancel(){
  if(!current)return;
  current.controller.abort();current=null;
  list.replaceChildren();info.textContent=totals.textContent='';
  $('transferTitle').textContent='Download selection';
  $('folderOption').hidden=false;bar.hidden=cancelButton.hidden=true;save.disabled=false
 }
 dialog.addEventListener('close',()=>{if(!dialog.open)cancel()});
 cancelButton.onclick=()=>{cancel();dialog.close()};
 function fail(job,error){
  if(current!==job)return;
  totals.textContent='No ZIP created';
  info.textContent=(error.status===400?'Folder unavailable. Refresh the library.':error.message)+' Close and review again.';
  bar.hidden=true;cancelButton.textContent='Close';save.disabled=true
 }
 function inspect(job){
  return reviewFolders(job.selected,path=>call('list',path,'',undefined,job.controller.signal),
   (path,n)=>{totals.textContent=(job.plan?'Rechecking ':'Reading ')+n+' · '+path.at(-1)},job.guard,job.locations)
 }
 async function open(selected){
  if(busy||ended||dialog.open)return;
  cancel();
  const job=current={controller:new AbortController(),selected,locations:new Map(roots.map(r=>[nameOf(r),r.location]))};
  job.guard=()=>{if(job!==current||ended||!dialog.open||job.controller.signal.aborted)throw Error('Stopped.')};
  $('transferTitle').textContent=selected.length===1?nameOf(selected[0]):'Download selection';
  $('folderOption').hidden=true;save.disabled=true;
  cancelButton.hidden=false;cancelButton.textContent='Cancel';
  bar.removeAttribute('value');bar.hidden=false;
  info.textContent='Checking supported files and subfolders before transfer.';
  dialog.showModal();
  try{
   const plan=await inspect(job);job.guard();job.plan=plan;
   const {items,total,excluded,empty}=plan;
   totals.textContent=items.length+(items.length===1?' file':' files')+' · '+bytes(total);
   list.replaceChildren(...items.map(r=>{
    const row=elem('div','flex'),path=elem('div','copyPath');
    path.append(elem('b','',nameOf(r)),elem('span','',r.path.slice(0,-1).join(' / ')));
    row.append(path,elem('span','bytes',bytes(r.size)));return row
   }));
   info.textContent=(excluded?excluded+' hidden or unsupported entries skipped. ':'')+
    (empty?empty+' folders without visible files omitted. ':'')+
    'Keeps subfolders and verifies each transfer. Samples outside your selection and installed plug-ins are excluded.';
   bar.hidden=true;save.disabled=false
  }catch(e){fail(job,e)}
 }
 async function download(){
  const job=current;
  if(!job?.plan||save.disabled)return;
  const {items,name,stamp}=job.plan;
  save.disabled=true;bar.max=items.length;bar.value=0;bar.hidden=false;
  try{
   const zip=await zipFiles(items,async r=>{
    job.guard();
    const {blob}=await checkedMusicFile(r.source,false,job.guard,job.controller.signal);
    job.guard();bar.value++;return blob
   },(n,total)=>{job.guard();totals.textContent='Verifying '+n+' of '+total+' · '+nameOf(items[n-1])},true,folderFileLimit);
   job.guard();
   if((await inspect(job)).stamp!==stamp)throw Error('The folder changed during the copy.');
   job.guard();saveAs(zip,name+'.zip');
   cancel();dialog.close();notice('Verified '+items.length+' files and sent '+name+'.zip to your browser.')
  }catch(e){fail(job,e)}
 }
 return {open,download,cancel,active:()=>!!current}
}
