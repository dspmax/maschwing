'use strict';
// A folder is the unit of exchange. No project parsing, network upload or project writes.
const projectMedia=/\.(?:wav|aif|aiff|flac|mp3|ogg|mid|midi|mxprj|mprj|mxgrp|mxsnd|mxfx|mxinst|mxpreset|mxkit|mxpat|mxscene|nksf|nksfx|mgrp|msnd)$/i;
function projectSet(rows,origin){
 const items=rows.filter(r=>projectMedia.test(nameOf(r))&&!r.path.some(s=>s.startsWith('.')));
 const projects=items.filter(r=>kind(r)==='Project');
 if(projects.length!==1||projects[0].path.length!==2)
  throw Error('Choose a dedicated folder with one .mxprj or .mprj file directly inside it. Use Save Project with Samples first.');
 const root=projects[0].path[0];
 if(items.some(r=>r.path[0]!==root))throw Error('Choose one folder at a time.');
 if(items.some(r=>!transferable(r)))throw Error('Each included file must be nonempty and at most 64 MiB.');
 try{planZip(items,true)}catch(e){
  if(e.message.includes('unsafe'))throw Error('Conflicting or unsupported paths. Review the names in a separate copy before packaging.');
  throw e
 }
 const paths=new Map(items.map(item=>[item.path.slice(1).join('/'),item]));
 return {origin,root,items,paths,project:nameOf(projects[0]),excluded:rows.length-items.length,
  total:items.reduce((n,r)=>n+r.size,0),audio:items.filter(r=>kind(r)==='Audio').length}
}
function localProject(files){
 if(files.length>2000)throw Error('Choose a smaller, dedicated project folder.');
 return projectSet(Array.from(files,file=>({
  path:file.webkitRelativePath.split('/'),size:file.size,modified:file.lastModified/1000,blob:file
 })),'Computer')
}
async function deviceProject(project,list){
 const root=project.path.slice(0,-1);
 if(root.length<2)throw Error('This project is at a library root. Choose a dedicated subfolder or select its files individually.');
 const stack=[root],items=[];
 let visited=0;
 while(stack.length){
  const path=stack.pop();
  if(++visited>40||path.length-root.length>10)throw Error('Too many subfolders. Choose a smaller project.');
  const result=await list(path);
  if(result.partial)throw Error('The folder scan was incomplete. No archive prepared.');
  for(const row of result.rows){
   if(row.path.length!==path.length+1||path.some((s,i)=>row.path[i]!==s))throw Error('Unexpected folder response.');
   if(row.dir){stack.push(row.path);continue}
   if(kind(row)==='Project'&&idOf(row)!==idOf(project))throw Error('Multiple projects found. Use one dedicated folder per project.');
   if(kind(row)==='Project'&&(row.size!==project.size||row.modified!==project.modified))
    throw Error('Project changed since selection. Rescan Projects before continuing.');
   items.push({...row,original:row,path:row.path.slice(root.length-1)});
   if(items.length>100)throw Error('Project exceeds the 100-file limit. No archive prepared.')
  }
 }
 return projectSet(items,'Instrument')
}
function projectStamp(set){
 return JSON.stringify(set.items.map(r=>[r.path.join('/'),r.size,r.modified]).sort((a,b)=>a[0]<b[0]?-1:1))
}
async function compareProjects(a,b,read,progress){
 const names=new Set([...a.paths.keys(),...b.paths.keys()]),report=[];
 let n=0;
 for(const name of names){
  progress(++n,names.size);
  const left=a.paths.get(name),right=b.paths.get(name);
  let status=left?'A only':'B only';
  if(left&&right){
   status='Different';
   if(left.size===right.size){
    const x=await read(left),y=await read(right);
    if(x.size!==left.size||y.size!==right.size)throw Error('File size changed. Choose the folders again.');
    status='Identical';
    for(let off=0;off<x.size;off+=262144){
     const bytesA=new Uint8Array(await x.slice(off,off+262144).arrayBuffer());
     const bytesB=new Uint8Array(await y.slice(off,off+262144).arrayBuffer());
     let i=0;while(i<bytesA.length&&bytesA[i]===bytesB[i])i++;
     if(i!==bytesA.length){status='Different';break}
    }
   }
  }
  report.push({name,status})
 }
 return report.sort((a,b)=>Number(a.status==='Identical')-Number(b.status==='Identical')||compare.compare(a.name,b.name))
}
function comparisonCost(a,b){
 let total=0;
 for(const [name,left] of a.paths){
  const right=b.paths.get(name);
  if(right&&left.size===right.size)total+=(left.original?left.size:0)+(right.original?right.size:0)
 }
 return total
}
function handoff(){
 const sets=[null,null];
 let generation=0;
 const copy=createCopyVerifier(),picker=$('copyFolder');
 function clearCopy(){
  copy.clear();picker.value='';$('copyCheck').hidden=true;
  $('copyName').textContent=$('copyStatus').textContent='';
  $('copyIssues').replaceChildren();$('copyIssues').hidden=true
 }
 $('clearCopy').onclick=()=>{if(!busy)clearCopy()};
 $('checkCopy').onclick=()=>{if(!busy&&!ended)picker.click()};
 picker.onchange=()=>{
  const files=Array.from(picker.files);picker.value='';
  if(!files.length||busy||ended)return;
  if(files.length>2000){
   $('copyStatus').textContent='Choose just the extracted project folder.';return
  }
  return task('Checking the extracted copy.',async()=>{
   const v=generation;
   $('clearCopy').disabled=true;$('checkCopy').hidden=true;
   try{
    const result=await copy.verify(files,(n,t)=>{$('copyStatus').textContent='Checking file '+n+' of '+t});
    guard(v);
    const issues=result.files.filter(r=>r.status!=='matched');
    $('copyStatus').textContent=result.matched+' of '+result.total+' copied files match. '+
     result.missing+' missing, '+result.changed+' changed, '+result.extra+' extra. '+
     'Open the project in Maschine to check external samples and plug-ins.';
    $('copyIssues').replaceChildren(...issues.map(r=>elem('li','',r.status+' · '+r.name)));
    $('copyIssues').hidden=!issues.length;notice()
   }catch(e){
    if(v===generation&&!ended){$('copyStatus').textContent='Copy check incomplete. Download the folder ZIP again to retry.';notice(e.message)}
   }finally{$('clearCopy').disabled=false}
  })
 };
 function resetDiff(){
  $('diffRows').replaceChildren();$('diffSummary').textContent='';
  $('compareCost').textContent=sets.every(Boolean)&&sets.some(s=>s.source)?
   'Matching paths of equal size require reading '+bytes(comparisonCost(...sets))+' from '+(simulated?'the demo.':'the instrument.'):'';
  $('compareSets').disabled=!sets.every(Boolean)
 }
 function show(i,set){
  sets[i]=set;resetDiff();
  const suffix=i?'B':'A',node=$('set'+suffix);
  node.replaceChildren();
  if(set){
   node.append(elem('strong','',set.project),elem('p','',set.origin+' · '+(set.source?set.source.path.slice(0,-1).join(' / '):set.root)),
    elem('div','sizeLine',set.items.length+(set.items.length===1?' file':' files')+' · '+bytes(set.total)+' · '+set.audio+' audio'));
   if(set.excluded)node.append(elem('p','',set.excluded+' hidden or unsupported files excluded.'));
   if(!set.audio)node.append(elem('p','warn','No audio in this folder. Check for external samples.'));
   const details=elem('details'),line=elem('summary','','Review files');
   details.append(line);
   for(const [path,item] of set.paths)details.append(elem('div','fileLine',path+' · '+bytes(item.size)));
   node.append(details)
  }else node.append(elem('p','',i?'Choose a second folder to compare.':'Choose a folder, or select a project in the library and choose Inspect project folder.'));
  $('pack'+suffix).disabled=$('drop'+suffix).disabled=!set
 }
 function guard(v){if(v!==generation||ended)throw Error('Session closed.')}
 async function scan(r,v){
  return deviceProject(r,async path=>{
   guard(v);notice('Inspecting '+path.at(-1)+'…');
   const result=await call('list',path);guard(v);return result
  })
 }
 async function check(set,v){
  guard(v);
  if(set.source&&projectStamp(await scan(set.source,v))!==projectStamp(set))
   throw Error('The instrument folder changed. Inspect it again before continuing.')
 }
 async function read(item,v){
  guard(v);
  const blob=item.blob||await readFile(item.original);guard(v);return blob
 }
 async function downloadFolder(set,v,fresh=false){
  resetDiff();clearCopy();
  if(!fresh)await check(set,v);
  guard(v);
  await copy.download(set.items,r=>read(r,v),{
   progress:(n,t)=>notice('Packing '+n+' of '+t+'…'),
   beforeSave:async()=>{await check(set,v);guard(v)},
   save:zip=>saveAs(zip,set.root+'.zip')
  });
  guard(v);notice();
  $('copyCheck').hidden=false;$('copyName').textContent=set.root+'.zip · '+set.audio+' audio file'+(set.audio===1?'':'s');
  $('checkCopy').hidden=!('webkitdirectory' in picker);
  $('copyStatus').textContent=$('checkCopy').hidden?
   'Sent to your browser. Extract and open the project in Maschine. This browser cannot select folders.':
   'Extract the ZIP, then choose the folder containing the project file. Files stay in this tab for one comparison.';
  if($('checkCopy').hidden)copy.clear();
  $('copyCheck').scrollIntoView?.({block:'nearest'})
 }
 $('downloadProject').onclick=()=>task('Inspecting project folder.',async()=>{
  const project=selected,v=generation;
  if(!project||kind(project)!=='Project')return;
  const set=await scan(project,v);guard(v);set.source=project;
  await downloadFolder(set,v,true)
 });
 for(const [i,s] of ['A','B'].entries()){
  show(i,null);
  const input=$('folder'+s);
  $('pick'+s).onclick=()=>{if(!busy)input.click()};
  input.onchange=()=>{
   if(busy||ended||!input.files.length)return;
   show(i,null);notice();
   try{show(i,localProject(input.files))}catch(e){notice(e.message)}
   finally{input.value=''}
  };
  $('drop'+s).onclick=()=>{if(!busy){show(i,null);notice()}};
  $('pack'+s).onclick=()=>task('Checking folder…',()=>downloadFolder(sets[i],generation))
 }
 $('backToLibrary').onclick=()=>{if(!busy)page('library')};
 $('inspectPair').onclick=()=>task('Inspecting project folders.',async()=>{
  const pair=[...chosen.values()],v=generation;
  if(pair.length!==2||!pair.every(r=>kind(r)==='Project'))throw Error('Check exactly two project files.');
  const prepared=[];
  for(const r of pair){
   const set=await scan(r,v);guard(v);set.source=r;
   if(simulated)set.origin='Demo';
   prepared.push(set)
  }
  page('handoff');show(0,prepared[0]);show(1,prepared[1]);notice()
 });
 $('inspectProject').onclick=()=>task('Inspecting project…',async()=>{
  const r=selected,v=generation;
  page('handoff');show(0,null);
  const set=await scan(r,v);guard(v);set.source=r;
  if(simulated)set.origin='Demo';
  show(0,set);notice()
 });
 $('compareSets').onclick=()=>task('Comparing…',async()=>{
  const v=generation;resetDiff();const [a,b]=sets;
  await check(a,v);await check(b,v);guard(v);
  const report=await compareProjects(a,b,r=>read(r,v),(n,t)=>notice('Comparing '+n+' of '+t+'…'));
  await check(a,v);await check(b,v);guard(v);
  const same=report.filter(r=>r.status==='Identical').length;
  $('diffSummary').textContent=same+' identical · '+(report.length-same)+' different or missing';
  for(const r of report){
   const line=elem('div','diffLine');
   line.append(elem('span','',r.name),elem('strong',r.status==='Identical'?'equal':'warn',r.status));
   $('diffRows').append(line)
  }
  notice()
 });
 return {clear(){generation++;clearCopy();show(0,null);show(1,null)}}
}
