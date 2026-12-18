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
   let root;
   for(const blob of files){
    const parts=blob.webkitRelativePath.split('/');
    root??=parts[0];
    if(parts.length<2||root!==parts[0]||parts.some(p=>!p||p==='.'||p==='..'||p.includes('\\')))
     throw Error('Choose one extracted folder.');
    const name=parts.slice(1).join('/');
    if(local.paths.has(name))throw Error('Duplicate file path in selection.');
    local.paths.set(name,{size:blob.size,blob});
   }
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
