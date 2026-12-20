// Browser only. Match a narrow, observed MXPRJ record. Never open a project-supplied path.
function sampleRecords(data,library){
 const bytes=new Uint8Array(data),decode=new TextDecoder('utf-8',{fatal:true});
 const audio=/\.(?:wav|aiff?|flac|ogg|mp3)$/i;
 const prefix='/run/media/mmcblk0p1/';
 const references=new Map(),notes=new Map();
 const sizes=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 // A plug-in can retain old absolute paths in its state. Show a redacted
 // hint once per unique string. These must never turn into file requests.
 function noteAbsolute(end){
  for(let start=end-5;start>=Math.max(4,end-1024);start--){
   if(bytes[start]!==47||sizes.getUint32(start-4,true)!==end-start)continue;
   let path;
   try{path=decode.decode(bytes.subarray(start,end))}catch{continue}
   if(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(path))continue;
   const source=path.startsWith(prefix)?'SD path':/^\/(?:Users|Volumes|home)\//.test(path)?'Computer path':'';
   if(!source)continue;
   if(!notes.has(path))notes.set(path,{source,name:path.split('/').at(-1),mentions:0});
   notes.get(path).mentions++;
   return true
  }
  return false
 }
 let uncertain=0,hits=0;
 // Binary view gives one code unit per byte including non-ASCII path names.
 const view=new TextDecoder('windows-1252').decode(bytes);
 for(const hit of view.matchAll(/\.(?:wav|aiff?|flac|ogg|mp3)/ig)){
  if(++hits>1024)throw Error('Too many sample references to check.');
  const end=hit.index+hit[0].length;
  let after=end;
  if(!bytes[after]&&!bytes[after+1])after+=2;
  const length=bytes[after+1];
  if(bytes[after]!==1||!length||length>127||after+2+length>bytes.length){
   if(!noteAbsolute(end))uncertain++;
   continue
  }
  let base;
  try{base=decode.decode(bytes.subarray(after+2,after+2+length))}catch{uncertain++;continue}
  if(!base.startsWith(prefix)){uncertain++;continue}
  // The short path record observed on M+ starts with 01 01 01 and a byte count.
  // A space in "… Samples/" can itself look like a 32-byte length prefix.
  // Select the record boundary BEFORE checking allowed roots. Never fall back
  // to a suffix of a framed path that is unavailable or fails validation.
  const frames=[],lengths=[],candidates=[];
  for(let n=5;n<=Math.min(127,end-1);n++){
   const pos=end-n-1;
   if(bytes[pos]!==n)continue;
   lengths.push(n);
   if(pos>=3&&bytes[pos-1]===1&&bytes[pos-2]===1&&bytes[pos-3]===1)frames.push(n)
  }
  if(frames.length>1){uncertain++;continue}
  for(const n of frames.length?frames:lengths){
   let rel;
   try{rel=decode.decode(bytes.subarray(end-n,end))}catch{continue}
   const path=rel.split('/');
   if(!audio.test(rel)||path.length<2||path.length>12||path.some(s=>!s||s.startsWith('.')||/[\x00-\x1f\x7f\\:\u202a-\u202e\u2066-\u2069]/.test(s)))continue;
   const location=base.slice(prefix.length)+'/'+path[0];
   for(const root of library){
    if(root.dir&&root.location===location&&/^(Projects|Samples|Recordings|Exports)$/.test(path[0])){
     candidates.push([nameOf(root),...path.slice(1)])
    }
   }
  }
  if(candidates.length!==1){uncertain++;continue}
  const path=candidates[0];
  references.set(pathKey(path),path);
  if(references.size>499)throw Error('Over 499 sample paths. Use a dedicated folder copy.')
 }
 return {paths:[...references.values()],uncertain,notes:[...notes.values()]}
}

function projectLibrary(){
 const reports=new Map(),tags=new Map();
 const dialog=$('samplesDialog'),status=$('samplesStatus'),save=$('samplesSave');
 const key=r=>JSON.stringify([r.path,r.size,r.modified]);
 const getTags=r=>tags.get(key(r))||'';
 let job=null;
 const isProject=r=>r&&kind(r)==='Project';
 const supported=r=>isProject(r)&&/\.mxprj$/i.test(nameOf(r))&&transferable(r)&&r.size<=8388608;
 const inFolder=r=>isProject(r)&&r.path.length>2;
 function grouped(items){
  const groups=new Map();
  for(const r of items){
   const k=pathKey(r.path.slice(0,-1));
   if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(r)
  }
  return [...groups.values()].flat()
 }
 function label(r){
  const check=reports.get(key(r));
  if(!check)return supported(r)?'Unchecked':'Unknown';
  if(check.error)return 'Check failed';
  const count=check.found.length;
  if(check.missing||check.unknown)return count+' found · review';
  if(!count)return 'No paths detected';
  return count+(count===1?' sample':' samples')
 }
 function rowInfo(r,info,frag,prev){
  const folder=r.path.slice(0,-1).join(' / ');
  if(!prev||prev.path.slice(0,-1).join(' / ')!==folder){
   const heading=elem('div','projectGroup');
   heading.append(icon('files'),elem('strong','',folder));
   frag.append(heading)
  }
  const hint=elem('span','projectHint');
  hint.append(elem('span','sampleState',label(r)));
  if(getTags(r))hint.append(elem('span','localTags',getTags(r)));
  info.append(hint)
 }
 function selection(){
  const songs=state.page==='songs',items=[...chosen.values()];
  const projects=items.length>0&&items.every(isProject);
  const single=projects&&items.length===1?items[0]:null;
  const checked=songs&&items.length;
  const target=checked?single:selected;
  const folder=inFolder(target);
  $('copyProjects').hidden=!songs||!projects||items.length<2||items.length>99||partial||!items.every(inFolder);
  $('copyProjects').textContent='Review '+items.length+' project folders';
  $('inspectPair').hidden=!projects||items.length!==2||!items.every(inFolder);
  $('batch').hidden=!items.length||!!(songs&&single&&visible.some(r=>idOf(r)===idOf(single)));
  if(projects)$('batch').replaceChildren(icon('download'),'Files only ('+items.length+')');
  $('projectScan').hidden=!songs||!!(single&&selected&&idOf(selected)===idOf(single));
  const scope=!songs?[]:checked?items:visible;
  let eligible=0;
  for(const r of scope)if(supported(r))eligible++;
  $('projectScan').textContent=eligible<scope.length?
   'Check '+eligible+' of '+scope.length+(checked?' selected':' shown'):checked?'Check selected':'Check all samples';
  $('projectScan').disabled=!eligible;
  $('projectInfo').hidden=!songs;
  const hidden=checked?items.length-visible.reduce((n,r)=>n+Number(chosen.has(idOf(r))),0):0;
  $('selectionName').textContent=checked?items.length+' checked'+(hidden?' · '+hidden+' outside results':'')+
   (single?' · '+single.path.join(' / '):''):'';
  $('selectionName').hidden=!checked;
  $('projectActions').hidden=!isProject(selected);
  $('recover').hidden=$('otherCopies').hidden=!folder;
  $('sampleOne').hidden=!supported(target);
  $('sampleOne').textContent=target&&reports.get(key(target))?.found?.length?'Review sample ZIP':'Find samples';
  $('copyHint').textContent=isProject(target)?(supported(target)?label(target)+' · ':'')+
   (folder?'Folder ZIP includes files inside this folder only.':supported(target)?'Sample ZIP preserves the card folders.':'Sample check needs an MXPRJ file up to 8 MiB.'):'';
  if(checked&&(!single||!selected||idOf(selected)!==idOf(single)))$('deck').hidden=true;
  if(isProject(selected)){
   $('tagEdit').value=getTags(selected);
   $('tagEditor').open=false;
   $('tagEditor').querySelector('summary').textContent=getTags(selected)||'Add tags';
   if(songs)$('orgLocation').hidden=true
  }
 }
 // Requests descend via exact entries returned by the allowlisted library. No basename search.
 async function resolve(path,ctx){
  let parent=roots.find(r=>r.dir&&r.path[0]===path[0]);
  for(let i=1;parent&&i<path.length;i++){
   if(!parent.dir)return null;
   const id=idOf(parent);
   if(!ctx.dirs.has(id)){
    if(ctx.dirs.size>=80)throw Error('Too many folders. Check fewer songs.');
    const listing=await call('list',parent.path,'',undefined,ctx.abort.signal);
    ctx.guard();
    if(listing.partial)throw Error('Folder listing incomplete. Refresh and try again.');
    ctx.entries+=listing.rows.length;
    if(ctx.entries>30000)throw Error('Large library. Check fewer songs.');
    ctx.dirs.set(id,new Map(listing.rows.map(r=>[idOf(r),r])))
   }
   parent=ctx.dirs.get(id).get(pathKey(path.slice(0,i+1)))
  }
  return parent
 }
 async function check(r,ctx){
  const {blob,sha256}=await checkedMusicFile(r,false,ctx.guard,ctx.abort.signal);
  const records=sampleRecords(await blob.arrayBuffer(),roots);
  ctx.guard();
  const found=[],missing=[];
  for(const path of records.paths){
   const row=await resolve(path,ctx);
   ctx.guard();
   if(row&&kind(row)==='Audio'&&transferable(row))found.push(row);
   else missing.push(path)
  }
  const report={found,missing:missing.length,unknown:records.uncertain+records.notes.length,sha256};
  reports.set(key(r),report);
  return {...report,missingPaths:missing,notes:records.notes,unread:records.uncertain}
 }
 function close(){
  job?.abort.abort();job=null;
  save.hidden=true;
  $('sampleList').replaceChildren();status.textContent='';
  $('samplesTitle').textContent='';
  if(dialog.open)dialog.close()
 }
 function clear(){
  close();reports.clear();tags.clear();$('tagEdit').value='';
  $('tagEditor').querySelector('summary').textContent='Add tags';
  $('selectionName').textContent=$('copyHint').textContent=''
 }
 function show(r,report){
  const item=elem('details','sampleItem'),summary=elem('summary');
  summary.append(elem('b','',r.path.join(' / ')),elem('span','',label(r)));
  item.append(summary);
  if(report.error)item.append(elem('p','',report.error));
  else{
   if(report.notes.length){
    item.append(elem('p','','Other paths in the file · usage unknown, excluded from ZIP'));
    for(const n of report.notes)item.append(elem('div','unavailable',n.source+' · '+n.name+(n.mentions>1?' ('+n.mentions+' mentions)':'')))
   }
   if(report.unread)item.append(elem('p','',report.unread+' unreadable audio '+(report.unread===1?'reference':'references')+' · excluded from ZIP'));
   if(!report.found.length&&!report.missing)item.append(elem('p','','No supported sample paths detected. This project may still use sounds from a library or plug-in.'));
   for(const path of report.missingPaths)item.append(elem('div','unavailable','Unavailable · '+path.join(' / ')));
   for(const f of report.found)item.append(elem('div','samplePath',f.path.join(' / ')+' · '+bytes(f.size)))
  }
  $('sampleList').append(item)
 }
 async function inspect(items,single){
  if(ended||busy||job||!items.length)return;
  const ctx=job={abort:new AbortController(),dirs:new Map(),entries:0};
  ctx.guard=()=>{if(ended||job!==ctx||ctx.abort.signal.aborted)throw Error('Stopped.')};
  $('samplesTitle').textContent=single?items[0].path.join(' / '):'Check samples';
  save.hidden=true;$('samplesNote').hidden=true;
  dialog.showModal();
  if(items.length>32||items.reduce((n,r)=>n+r.size,0)>32*1048576){
   status.textContent='Select up to 32 projects totaling 32 MiB or less.';return
  }
  ctx.hashes=new Map();ctx.samples=new Map();ctx.missing=0;ctx.unknown=0;
  let found=0;
  try{
   for(const [i,r] of items.entries()){
    ctx.guard();
    status.textContent='Checking '+(i+1)+' of '+items.length+' · '+nameOf(r);
    let report;
    try{report=await check(r,ctx)}
    catch(e){ctx.guard();report={error:e.message||'Could not check this project.'};reports.set(key(r),report)}
    show(r,report);
    if(report.error)continue;
    found+=report.found.length;
    ctx.hashes.set(idOf(r),report.sha256);
    for(const f of report.found)ctx.samples.set(idOf(f),f);
    ctx.missing+=report.missing;ctx.unknown+=report.unknown
   }
   const count=ctx.samples.size;
   if(!single)status.textContent=items.length+' checked · '+found+' matches across projects';
   if(ctx.hashes.size!==items.length){
    status.textContent='Check failed. Review the projects below.';return
   }
   if(!single&&(!chosen.size||chosen.size!==items.length||!count)){$('samplesNote').hidden=false;return}
   ctx.project=items[0];ctx.single=single;
   if(!count){
    ctx.fileOnly=items[0];
    status.textContent='No matched samples';
    save.textContent='Download project file only'
   }else{
    ctx.items=[...items,...ctx.samples.values()].map(source=>{
     const root=roots.find(v=>nameOf(v)===source.path[0]);
     return {...source,source,path:[...(root.location||source.path[0]).split('/'),...source.path.slice(1)]}
    });
    planZip(ctx.items,true,500);
    const size=ctx.items.reduce((n,r)=>n+r.size,0);
    let i=0;
    for(const f of ctx.samples.values()){
     ctx.guard();
     status.textContent='Checking sample '+(++i)+' of '+count;
     const digest=await checkedMusicFile(f,true,ctx.guard,ctx.abort.signal);
     ctx.guard();ctx.hashes.set(idOf(f),digest)
    }
    status.textContent=(single?'':items.length+' checked · ')+count+' matched · '+bytes(size)+' total';
    save.textContent='Export '+(single?'project':items.length+' projects')+' + '+count+' matched '+(count===1?'sample':'samples')
   }
   if(ctx.missing)status.textContent+=' · '+ctx.missing+' unavailable';
   if(ctx.unknown)status.textContent+=' · '+ctx.unknown+' to review';
   save.hidden=false;save.disabled=false;
   $('samplesNote').hidden=false
  }catch(e){if(ctx===job)status.textContent=e.message}
  finally{if(ctx===job){ctx.dirs.clear();drawRows()}}
 }
 save.onclick=async()=>{
  const ctx=job;
  if(save.disabled)return;
  if(!ctx?.project&&!ctx?.fileOnly)return;
  save.disabled=true;
  try{
   async function read(source){
    ctx.guard();
    const file=await checkedMusicFile(source,false,ctx.guard,ctx.abort.signal);
    ctx.guard();
    if(file.sha256!==ctx.hashes.get(idOf(source)))throw Error((isProject(source)?'Project':'Sample')+' changed. Check samples again.');
    return file.blob
   }
   if(ctx.fileOnly){
    const blob=await read(ctx.fileOnly);
    ctx.guard();
    saveAs(blob,nameOf(ctx.fileOnly));remember(ctx.fileOnly);close();return
   }
   const blob=await zipFiles(ctx.items,item=>read(item.source),(n,t)=>{ctx.guard();status.textContent='Packing '+n+' of '+t},true,500);
   ctx.guard();
   saveAs(blob,!ctx.single?'Projects - matched samples.zip':nameOf(ctx.project).replace(/\.mxprj$/i,'')+' - matched samples.zip');
   status.textContent='ZIP sent to your browser. Reopen the project to check its sounds.';
   save.hidden=true
  }catch(e){if(ctx===job){
   save.hidden=true;
   status.textContent=e instanceof TypeError?'Transfer interrupted. Check the connection and try again.':e.message
  }}
 };
 $('samplesClose').onclick=close;
 dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
 $('sampleOne').onclick=()=>{if(supported(selected))inspect([selected],true)};
 $('projectScan').onclick=()=>{
  const list=chosen.size?[...chosen.values()]:visible;
  const targets=list.filter(supported);
  if(targets.length)inspect(targets,targets.length===1)
 };
 $('tagForm').onsubmit=e=>{
  e.preventDefault();
  if(!isProject(selected))return;
  const value=$('tagEdit').value.trim().replace(/\s+/g,' ');
  if(value)tags.set(key(selected),value);else tags.delete(key(selected));
  paint()
 };
 return {grouped,rowInfo,selection,clear,getTags,label,reset:()=>reports.clear()}
}

// A rotary continuous control and a stepped time window. No framework or timer.
class StudioDial extends HTMLElement {
 connectedCallback(){
  if(this.ready)return;
  this.ready=true;
  const input=this.querySelector('input'),btn=(text,label)=>{
   const b=document.createElement('button');b.type='button';b.textContent=text;
   b.setAttribute('aria-label',label);return b
  };
  const name=input.getAttribute('aria-label'),minus=btn('−','Lower '+name),plus=btn('+','Raise '+name);
  const knob=btn('',name);knob.className='rotor';knob.setAttribute('role','slider');
  const read=()=>Number(input.value),lo=+input.min,hi=+input.max;
  const paint=()=>{
   const angle=270*(read()-lo)/(hi-lo);
   knob.style.setProperty('--turn',angle+'deg');
   for(const [k,v] of Object.entries({valuenow:read(),valuemin:lo,valuemax:hi,valuetext:read()+'%'}))knob.setAttribute('aria-'+k,v);
   minus.disabled=read()<=lo;plus.disabled=read()>=hi
  };
  const set=v=>{
   const next=Math.max(lo,Math.min(hi,Math.round(v)));
   if(next!==read()){input.value=next;input.dispatchEvent(new Event('input',{bubbles:true}))}
  };
  minus.onclick=()=>set(read()-1);plus.onclick=()=>set(read()+1);
  knob.onkeydown=e=>{
   const d={ArrowUp:1,ArrowDown:-1,ArrowLeft:-1,ArrowRight:1,PageUp:10,PageDown:-10,Home:lo-read(),End:hi-read()};
   if(Object.hasOwn(d,e.key)){e.stopPropagation();e.preventDefault();set(read()+d[e.key])}
  };
  let y=0,v=0;
  knob.onpointerdown=e=>{y=e.clientY;v=read();knob.setPointerCapture(e.pointerId)};
  knob.onpointermove=e=>{if(knob.hasPointerCapture(e.pointerId))set(v+(y-e.clientY)/(e.shiftKey?6:1.6))};
  knob.onwheel=e=>{if(document.activeElement===knob){e.preventDefault();set(read()-Math.sign(e.deltaY))}};
  input.addEventListener('input',paint);this.append(minus,knob,plus);paint()
 }
}
class TakeWindow extends HTMLElement{
 connectedCallback(){
  if(this.ready)return;
  this.ready=true;
  const value=this.querySelector('input'),strip=this.querySelector('.time'),end=this.querySelector('output');
  const buttons=this.querySelectorAll('button');
  const set=v=>{
   if(value.disabled)return;
   const s=Math.min(Math.floor(+value.max*10)/10,Math.max(0,Math.round(v*10)/10));
   if(s===+value.value)return;
   value.value=s;value.dispatchEvent(new Event('input',{bubbles:true}))
  };
  this.paint=()=>{
   const n=+value.max,t=+value.value;
   end.textContent=t.toFixed(1)+' s';
   strip.style.setProperty('--back',(n?t/n*100:0)+'%');
   strip.style.setProperty('--length',(n?Math.min(8,n-t)/n*100:100)+'%');
   buttons[0].disabled=t+.1>n+1e-6;buttons[1].disabled=t<=0
  };
  buttons[0].onclick=()=>set(+value.value+.1);buttons[1].onclick=()=>set(+value.value-.1);
  value.addEventListener('input',this.paint);
  strip.onpointerdown=e=>{strip.setPointerCapture(e.pointerId);seek(e)};
  function seek(e){const box=strip.getBoundingClientRect();set((box.right-e.clientX)*value.max/box.width)}
  strip.onpointermove=e=>{if(strip.hasPointerCapture(e.pointerId))seek(e)};
  this.paint()
 }
}
customElements.define('studio-dial',StudioDial);
customElements.define('take-window',TakeWindow);

'use strict';
// Only a palette name is saved. Storage is optional on local files and private tabs.
{
 const choice=document.getElementById('colorSet');
 if(choice){
  const key='maschwing.palette.v1';
  try{const saved=localStorage.getItem(key);if(['sundown','voltage','solar','ultra'].includes(saved))choice.value=saved}catch{}
  const apply=()=>{document.documentElement.dataset.palette=choice.value};
  apply();choice.addEventListener('change',()=>{apply();try{localStorage.setItem(key,choice.value)}catch{}})
 }
}
for(const node of document.querySelectorAll('[data-icon]')){
 node.prepend(icon(node.dataset.icon));
 if(node.title)node.setAttribute('aria-label',node.title)
}
const simulated=typeof demoCard==='function';
const rehearsal=!simulated&&typeof installInbox==='function'?installInbox():null;
let session;
const call=async(op,path=[],q='',page,signal)=>{
 if(!session||!['list','file','end'].includes(op))throw Error('Unavailable in read-only mode.');
 return session.request(op,op==='list'&&page?page:{path,q},signal)
};
const state={page:'home',path:[],q:'',filter:'All',by:'name',order:1};
let rows=[],visible=[],selected=null,limit=100,partial=false,busy=false,ended=false,screen='library';
let undo=[],redo=[],roots=[];
const favorites=new Map(),recent=new Map(),chosen=new Map();
const selectable=r=>r.dir||transferable(r);
const folderCopy=folderDownloads();
const filters=['All','Audio','Project','Preset','MIDI'];
const nav={home:'All files',songs:'Projects',sounds:'Presets',stars:'Favorites',recent:'Recent',live:'Screen mirror',community:'Community'};
const organizer=libraryOrganizer(call);
let docked=false;
const dates=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'});
const views=MaschwingViews.install(()=>rows.filter(r=>state.filter==='All'||kind(r)===state.filter),()=>{if(!ended)paint()});
const health=instrumentHealth();
const songsUI=projectLibrary();
const projectView=handoff();
const closeBatchCopy=batchWorkflow();
const tilePreview=tileStudio();
const sketch=simulated?createSketch():null;
const deck=createPlayer(readFile,remember,skip);
const mirror=createMirror(simulated,call,()=>selected&&nameOf(selected));
const kit=kitPrep({simulated,readFile,locked:()=>busy||ended,isClosed:()=>ended,
 show:()=>page('kitPrep'),back:()=>page('library'),task});
function remember(r){
 if(ended)return;
 recent.delete(idOf(r));recent.set(idOf(r),r);
 if(recent.size>75)recent.delete(recent.keys().next().value)
}
async function readFile(item,signal){
 if(!transferable(item))throw Error('Choose a non-empty file up to 64 MiB.');
 const blob=await call('file',item.path,'',undefined,signal);
 if(ended)throw Error('Session ended.');
 if(blob.size!==item.size)throw Error('File size changed. Refresh before downloading.');
 return blob
}
async function task(label,fn){
 if(busy||ended)return;
 health.stop();
 busy=true;notice(label);
 try{await fn()}catch(e){if(!ended)notice(e.message)}
 finally{busy=false}
}
function songDownload(r){
 return r&&!r.dir&&r.size>67108864&&r.size<=134217728&&r.path.length===2&&/\.wav$/i.test(nameOf(r))&&
  roots.some(root=>nameOf(root)===r.path[0]&&root.location==='Native Instruments/Maschine 2/Exports')
}
function download(item){
 if(songDownload(item))return task('Checking WAV…',async()=>{
  const {ticket}=await session.request('song',{path:item.path,size:item.size});
  if(ended)return;
  const a=document.createElement('a');
  a.href='/maschwing/resume/song/'+ticket;a.download=nameOf(item);a.click();
  notice('Check browser downloads for completion. If interrupted, download again.')
 });
 if(!item)return;
 task('Reading '+nameOf(item)+'…',async()=>{
  const blob=await readFile(item);saveAs(blob,nameOf(item));remember(item);notice('Sent '+nameOf(item)+' to your browser for download.')
 })
}
function updateSelected(){
 $('kitOne').hidden=!transferable(selected)||!/[.]wav$/i.test(nameOf(selected));
 const canSave=transferable(selected)||songDownload(selected);
 $('save').disabled=!canSave;
 const project=selected&&kind(selected)==='Project';
 $('projectActions').hidden=!project;
 $('otherCopies').open=false;
 const label=project?'Download file only':'Download';
 $('save').replaceChildren(icon('download'),label);
 $('save').title=label;$('save').setAttribute('aria-label',label);
 $('orgLocation').hidden=!selected||selected.dir||selected.path.length<2||(!state.q&&state.page==='home'&&state.path.length>0);
 $('play').hidden=!playable(selected);
 $('orgPath').textContent=selected?selected.path.slice(0,-1).join(' / '):'';
 if(sketch){
 const midi=canSave&&kind(selected)==='MIDI';
 $('sendBar').hidden=!canSave||!(midi||/\.wav$/i.test(nameOf(selected)));
 $('lane').hidden=!!midi;
 $('toBar').replaceChildren(icon('midi'),midi?'Load first bar':'Use in beat');
 }
 $('favorite').disabled=!selected;
 $('favorite').classList.toggle('marked',!!selected&&favorites.has(idOf(selected)));
 $('favorite').title=selected&&favorites.has(idOf(selected))?'Remove favorite (F)':'Add to favorites (F)';
 $('favorite').setAttribute('aria-label',$('favorite').title);
 $('deck').hidden=!selected||selected.dir;
 songsUI.selection();
 $('favCount').textContent=favorites.size||'';
 $('nextTrack').disabled=$('prevTrack').disabled=visible.filter(playable).length<2
}
function choose(item,play=false){
 if(busy||ended)return;
 selected=item;notice();updateSelected();
 for(const row of $('rows').children)row.classList.toggle('current',visible[Number(row.dataset.index)]===item);
 if(item)deck.select(item,play);else deck.reset()
}
function skip(step){
 const sounds=visible.filter(playable);
 if(!sounds.length)return;
 const r=sounds[(sounds.indexOf(selected)+step+sounds.length)%sounds.length];
 focusRow(r,true)
}
function focusRow(r,play){
 const i=visible.indexOf(r);if(i<0)return;
 if(i>=limit){limit=i+100;drawRows()}
 choose(r,play);
 $('rows').querySelector('[data-index="'+i+'"]')?.scrollIntoView({block:'nearest'})
}
function star(r){
 if(!r||busy)return;
 const id=idOf(r);
 if(favorites.has(id))favorites.delete(id);else favorites.set(id,r);
 if(state.page==='stars'){rows=Array.from(favorites.values());paint()}
 else{updateSelected();drawRows()}
}
function updateBatch(){
 organizer.selection();
 
 const items=visible.filter(selectable),n=items.filter(i=>chosen.has(idOf(i))).length;
 $('all').checked=n>0&&n===items.length;$('all').indeterminate=n>0&&n<items.length;
 $('all').disabled=!items.length;
 $('batch').hidden=$('clear').hidden=!chosen.size;
 
 $('kitMany').hidden=!chosen.size||![...chosen.values()].every(r=>!r.dir&&/[.]wav$/i.test(nameOf(r)));
 $('kitMany').textContent='Add checked ('+chosen.size+') to kit';
 $('batch').replaceChildren(icon('download'),'Review ('+chosen.size+')');
 songsUI.selection();
 $('detail').textContent=chosen.size?chosen.size+' selected · '+([...chosen.values()].some(r=>r.dir)?'Review for size':bytes([...chosen.values()].reduce((s,r)=>s+r.size,0))):
  (partial?'Partial results · ':'')+visible.length+' of '+rows.length+' items';
}
function syncCheckedProject(){
 if(state.page!=='songs'||busy||ended)return;
 const r=chosen.size===1?visible.find(v=>chosen.has(idOf(v))):null;
 choose(r||null)
}
function drawRows(){
 const area=$('rows'),frag=document.createDocumentFragment();
 for(const [i,r] of visible.slice(0,limit).entries()){
  const name=nameOf(r),type=kind(r),row=elem('div','row'+(selected===r?' current':''));
  row.dataset.index=i;
  const box=elem('input');box.type='checkbox';box.checked=chosen.has(idOf(r));box.disabled=!selectable(r);
  box.setAttribute('aria-label','Select '+name);
  box.onchange=()=>{if(box.checked)chosen.set(idOf(r),r);else chosen.delete(idOf(r));
   if(state.page==='songs')syncCheckedProject();
   updateBatch()};
  const title=btn(name,()=>activate(r));title.className='name';title.replaceChildren();
  if(organizer.isPage(state.page)){
   const location=r.path.slice(0,-1).join(' / ');
   title.setAttribute('aria-label',name+' in '+location);
   box.setAttribute('aria-label','Select '+name+' in '+location)
  }
  const family=presetFamily(r),label=family?.label||type;
  const tile=elem('span','tile '+type.toLowerCase());
  if(family){
   row.dataset.voice=family.icon;
   title.setAttribute('aria-description',label+' · '+resourceType(r));
   box.setAttribute('aria-description',label)
  }
  tile.append(icon(family?.icon||({Audio:'audio',Folder:'files',Project:'grid',Preset:'preset',MIDI:'midi'})[type]));
  const info=elem('span','info');info.append(elem('b','',r.location?r.location.split('/').at(-1):name));
  if(r.location)info.append(elem('span','path',r.location));
  if(state.page==='songs')songsUI.rowInfo(r,info,frag,visible[i-1]);
  else if((state.q||state.page!=='home')&&r.path.length>1)info.append(elem('span','path',r.path.slice(0,-1).join(' / ')));
  if(family){
   const sub=info.querySelector('.path')||elem('span','path narrowType');
   const hint=elem('span','mobileType',label+(sub.textContent?' · ':''));
   if(sub.textContent){
    const parent=elem('span','presetParent',sub.textContent);
    sub.replaceChildren(hint,parent)
   }else sub.append(hint);
   if(!sub.parentNode)info.append(sub)
  }
  title.title=(family?label+' · ':'')+r.path.join(' / ');title.append(tile,info);
  const actions=elem('div','actions'),saved=favorites.has(idOf(r));
  const fav=btn((saved?'Unfavorite ':'Favorite ')+name,()=>star(r),'star');
  fav.classList.toggle('marked',saved);fav.setAttribute('aria-pressed',String(saved));actions.append(fav);
  const action=r.dir?'Download folder '+name:type==='Project'?'Project file only · '+name:'Download '+name;
  const get=btn(action,()=>{
   if(ended||busy)return;
   if(r.dir)folderCopy.open([r]);
   else download(r)
  },'download');
  get.disabled=!r.dir&&!transferable(r)&&!songDownload(r);actions.append(get);
  row.append(box,title,elem('span','fileType',label),elem('span','',r.modified?dates.format(r.modified*1000):'—'),elem('span','bytes',r.dir?'—':bytes(r.size)),actions);
  row.onclick=e=>{if(!e.target.closest('button,input'))activate(r)};
  frag.append(row)
 }
 area.replaceChildren(frag);$('more').hidden=visible.length<=limit;
 $('empty').hidden=!!visible.length;
 $('empty').textContent=organizer.isPage(state.page)?'No matches in this scan. Check filters and any open collection.':!$('activeView').hidden?'No files match. Clear the view or try another folder.':state.filter!=='All'||state.q?'No matches. Try another file type or name.':
  state.page==='stars'?'Star files and folders to find them here during this session.':
  state.page==='recent'?'Sounds you play and files you download will appear here.':'No supported files in this folder.';
 updateBatch()
}
function activate(r){
 if(state.page==='songs'&&chosen.size&&!busy){
  if(chosen.has(idOf(r)))chosen.delete(idOf(r));else if(selectable(r))chosen.set(idOf(r),r);
  syncCheckedProject();drawRows();return
 }
 if(r.dir)return browse(r.path);
 if(r===selected&&playable(r)&&deck.cached(r)){deck.toggle();return}
 choose(r,$('audition').checked)
}
function paint(){
 document.body.toggleAttribute('data-songs',state.page==='songs');
 document.body.toggleAttribute('data-root',state.page==='home'&&!state.path.length&&!state.q);
 const previous=selected;
 const indexed=organizer.isPage(state.page);
 $('organizer').hidden=!indexed;$('openViews').hidden=indexed;
 $('filters').hidden=state.page==='songs';
 $('filters').classList.toggle('presetTypes',state.page==='sounds');
 $('add').hidden=!simulated||indexed;
 const prompt=state.page==='songs'?'Search projects, folders or tags':indexed?'Search '+nav[state.page].toLowerCase()+' and folders':'Search all folders';
 $('query').placeholder=prompt;$('query').setAttribute('aria-label',prompt);
 $('search').querySelector('button').setAttribute('aria-label',prompt);
 $('search').querySelector('button').title=prompt;
 visible=indexed?organizer.filter():sorted(rows,state.filter,state.by,state.order);
 if(state.page==='recent'&&state.by==='recent')visible=rows.filter(r=>state.filter==='All'||kind(r)===state.filter);
 if(indexed)$('activeView').hidden=true;else visible=views.filter(visible);
 if(state.page==='songs')visible=songsUI.grouped(visible);
 limit=100;selected=visible.find(r=>r===previous)||null;
 if(state.page==='songs'&&chosen.size){
  selected=chosen.size===1?visible.find(r=>chosen.has(idOf(r)))||null:null;
  if(selected&&selected!==previous)deck.select(selected)
 }
 if(!selected&&previous)deck.reset();
 $('title').textContent=indexed?nav[state.page]:state.q?'Results for "'+state.q+'"':state.path.at(-1)||nav[state.page];
 $('count').textContent=visible.length+(partial?'+':'')+(visible.length===1&&!partial?' item':' items');
 if(state.page==='sounds')organizer.presetButtons();
 else $('filters').replaceChildren(...filters.map(type=>{
  const b=btn(type==='Project'||type==='Preset'?type+'s':type,()=>{if(!busy){state.filter=type;paint()}});
  if(type===state.filter)b.setAttribute('aria-current','true');return b
 }));
 for(const b of document.querySelectorAll('[data-by]')){
  b.classList.toggle('sorted',b.dataset.by===state.by);
  b.textContent=({name:'Name',kind:'Type',size:'Size',modified:'Modified'})[b.dataset.by]+(b.dataset.by===state.by?(state.order===1?'  ↑':'  ↓'):'')
 }
 updateSelected();drawRows()
}
function menu(open){document.body.classList.toggle('open',open)}
function syncDock(){
 const show=screen==='library'&&docked;
 document.querySelector('main').classList.toggle('docked',show);
 $('displays').hidden=!show&&screen!=='displays';
 $('undock').hidden=!show;
 $('dock').hidden=show||(!simulated&&$('rate').disabled);
 $('dock').setAttribute('aria-pressed',String(show));
 if(!show&&screen!=='displays')mirror.pause()
}
function page(id){
 if(id!=='kitPrep')kit.stop();
 if(id!=='health')health.stop();
 menu(false);screen=id;tilePreview.pause();notice();
 if(id!=='library')deck.pause();
 if(id!=='studio')sketch?.stop();
 for(const s of document.querySelectorAll('main>section'))s.hidden=s.id!==id;
 syncDock();
 document.querySelectorAll('nav button,#roots button').forEach(b=>b.removeAttribute('aria-current'));
 const active=id==='health'?'instrument':id==='handoff'?'projects':id==='utility'?'utilities':id==='studio'?'jam':id==='displays'?'live':id==='communityPage'?'community':state.page;
 $(id==='kitPrep'?'kits':active)?.setAttribute('aria-current','page');
 if(id==='library'&&state.path.length){
  const i=roots.findIndex(r=>r.path[0]===state.path[0]);$('roots').children[i]?.setAttribute('aria-current','page')
 }
 if(id!=='library')window.scrollTo(0,0);
 if(id==='utility')tilePreview.enter();
 if(id==='displays')mirror.enter()
 for(const b of document.querySelectorAll('[data-tab]')){
   if($(b.dataset.tab).hasAttribute('aria-current'))b.setAttribute('aria-current','page');
   else b.removeAttribute('aria-current')
 }
}
function updateRoots(result){
 roots=result.rows.filter(r=>r.dir);
 $('roots').replaceChildren(...roots.map(r=>{
  const title=r.location?.split('/').at(-1)||nameOf(r);
  const repeated=roots.filter(v=>(v.location?.split('/').at(-1)||nameOf(v))===title).length>1;
  const b=btn(nameOf(r),()=>browse(r.path));b.title=r.location||nameOf(r);
  b.replaceChildren(icon('files',16),elem('span','',repeated?nameOf(r):title));return b
 }))
}
function storage(result){
 if(hasStorage(result)){
  const used=Math.round(100*(1-result.free/result.total));
  $('usage').value=used;$('usage').hidden=false;$('used').textContent=used+'%';
  $('space').textContent=bytes(result.free)+' free of '+bytes(result.total)
 }
 else{$('usage').hidden=true;$('used').textContent='';$('space').textContent='Space unavailable'}
}
function status(result){
 storage(result);
 if(!ended&&result.tileDrift===true&&!simulated){
  $('mode').textContent='Library read only / Tile Drift settings';
  tilePreview.connect(data=>call('tile-drift',data))
 }
 if(ended)return;
 mirror.configure(result.mirror)
 $('dock').hidden=!simulated&&!result.mirror;
 if($('dock').hidden)docked=false
}
function navigate(next,history='push'){
 return task('Reading library…',async()=>{
  const local=next.page!=='home',indexed=organizer.isPage(next.page);
  if(indexed)menu(false);
  const result=indexed?await organizer.read(next.page,history==='refresh'):
   local?{rows:next.page==='stars'?[...favorites.values()]:[...recent.values()].reverse()}:
   await call('list',next.path,next.q);
  if(ended)return;
  if(history==='push'){undo.push({...state});redo=[]}
  if(history==='back'){undo.pop();redo.push({...state})}
  if(history==='forward'){redo.pop();undo.push({...state})}
  $('back').disabled=!undo.length;$('forward').disabled=!redo.length;
  Object.assign(state,next);
  if(!local){
   status(result);if(ended)return;
   if(!state.path.length&&!state.q)updateRoots(result)
  }
  deck.reset();selected=null;page('library');
  rows=result.rows;partial=!!result.partial;$('query').value=state.q;
  const crumbs=$('crumbs');crumbs.replaceChildren(btn('SD card',()=>browse([])));
  for(const [i,part] of state.path.entries())crumbs.append(icon('right',13),btn(part,()=>browse(state.path.slice(0,i+1))));
  if(state.q||local)crumbs.append(icon('right',13),elem('span','',indexed?nav[state.page]:state.q?'Search':nav[state.page]));
  crumbs.scrollLeft=crumbs.scrollWidth;
  paint();window.scrollTo(0,0);
  if(partial)notice('Some entries were skipped or the scan limit was reached. Refine your search or browse by folder.')
 })
}
function browse(path=[],q='',page='home',history='push'){
 const next={page,path,q,filter:'All',format:'',folder:'',repeat:false,by:page==='songs'?'modified':page==='recent'?'recent':'name',order:page==='songs'?-1:1};
 return navigate(next,history)
}
function shutdown(){
 songsUI.clear();
 folderCopy.cancel();
 closeBatchCopy();rehearsal?.clear();
 health.clear();
 organizer.clear();docked=false;document.querySelector('main').classList.remove('docked');
 kit.clear();
 ended=true;session?.clear();
 $('transfers').close();$('transferList').replaceChildren();mirror.clear();views.clear();projectView.clear();tilePreview.clear();sketch?.clear();deck.reset();menu(false);
 for(const el of document.querySelectorAll('main>section'))el.hidden=el.id!=='closed';
 for(const id of ['rows','roots','crumbs','format','track','space','used','session','detail','title','count','favCount'])$(id).replaceChildren();
 $('usage').hidden=true;$('query').value='';$('mode').textContent='Disconnected';$('end').hidden=true;
 document.querySelectorAll('aside button,header button').forEach(b=>b.disabled=true);
 Object.assign(state,{path:[],q:'',folder:''});
 rows=[];visible=[];roots=[];selected=null;undo=[];redo=[];chosen.clear();recent.clear();favorites.clear();notice()
}
$('end').onclick=()=>{
 if(ended||!confirm('Disconnect this browser from Maschine+?'))return;
 mirror.pause();
 const closing=call('end'); // Send with the current key, then clear this tab immediately.
 shutdown();
 closing.catch(()=>notice('Disconnect unconfirmed. Use '+(session.multiple?'END ALL':'END')+' on Maschine+ to revoke access.'))
};
$('menu').onclick=()=>menu(true);$('dismiss').onclick=$('shade').onclick=()=>menu(false);
for(const id of ['home','stars','recent','songs','sounds'])$(id).onclick=()=>browse([],'',id);
$('reveal').onclick=()=>{if(selected)browse(selected.path.slice(0,-1))};
$('dock').onclick=$('undock').onclick=()=>{
 docked=!docked;syncDock();if(docked)mirror.enter()
};
$('projects').onclick=()=>{if(!busy)page('handoff')};
$('kits').onclick=()=>{if(!busy)page('kitPrep')};
$('kitOne').onclick=()=>{if(selected)kit.load([selected])};
$('kitMany').onclick=()=>kit.load([...chosen.values()]);
$('utilities').onclick=()=>{if(!busy)page('utility')};
if(sketch){
$('jam').onclick=()=>{if(!busy)page('studio')};
$('return').onclick=()=>{page('library');window.scrollTo(0,0)};
$('toBar').onclick=()=>task('Loading into the browser…',async()=>{
 const item=selected;
 deck.pause();
 if(kind(item)==='MIDI'){
  if(item.size>1048576)throw Error('Choose a MIDI file up to 1 MiB.');
  const blob=await readFile(item);
  page('studio');await sketch.load(blob)
 }else{
  await sketch.assign(item,$('lane').selectedIndex,r=>deck.cached(r)||readFile(r));
  if(!ended)page('studio')
 }
});
}
$('instrument').onclick=()=>{if(!busy&&!ended){page('health');$('checkNow').focus()}};
$('live').onclick=()=>{if(!busy)page('displays')};$('community').onclick=()=>{if(!busy)page('communityPage')};
$('risk').onclick=()=>$('safety').showModal();
$('keys').onclick=()=>$('shortcuts').showModal();
$('favorite').onclick=()=>star(selected);$('save').onclick=()=>download(selected);
$('back').onclick=()=>{if(undo.length)navigate(undo.at(-1),'back')};
$('forward').onclick=()=>{if(redo.length)navigate(redo.at(-1),'forward')};
$('refresh').onclick=()=>navigate({...state},'refresh');
function searchIndex(){
 state.q=$('query').value;paint()
}
$('search').onsubmit=e=>{e.preventDefault();if(organizer.isPage(state.page))searchIndex();else browse([],$('query').value.trim())};
$('query').oninput=()=>{if(organizer.isPage(state.page))searchIndex();else if(!$('query').value&&state.q)browse([])};
$('all').onchange=()=>{
 for(const r of visible)if(selectable(r)){
  if($('all').checked)chosen.set(idOf(r),r);else chosen.delete(idOf(r))
 }
 syncCheckedProject();drawRows()
};
$('clear').onclick=()=>{chosen.clear();syncCheckedProject();drawRows()};
function reviewSelection(){
 const items=[...chosen.values()],folders=$('folders').checked;
 if(!items.length){$('transfers').close();return}
 $('totals').textContent=items.length+' / 100 files · '+bytes(items.reduce((sum,r)=>sum+r.size,0))+' / 128 MiB';
 let names;
 try{
  names=planZip(items,folders);$('exportZip').disabled=false;
  $('zipInfo').textContent=(folders?'Paths start at the library folders shown here. ':'Files get numbered prefixes. ')+'Only checked files are included. Project samples must be selected separately.'
 }catch(e){$('exportZip').disabled=true;$('zipInfo').textContent=e.message}
 $('transferList').replaceChildren(...items.map((r,i)=>{
  const row=elem('div','flex'),info=elem('div','copyPath');
  info.append(elem('b','',nameOf(r)),elem('span','',r.path.slice(0,-1).join(' / ')));
  if(!folders&&names)info.append(elem('span','', '→ '+names[i]));
  const remove=btn('Remove '+r.path.join(' / '),()=>{
   chosen.delete(idOf(r));drawRows();reviewSelection();
   if(chosen.size)$('transferList').children[Math.min(i,chosen.size-1)]?.querySelector('button').focus()
  },'close');
  row.append(info,elem('span','bytes',bytes(r.size)),remove);return row
 }))
}
$('folders').onchange=reviewSelection;
$('batch').onclick=()=>{if(busy||!chosen.size)return;
 if(chosen.size===1&&kind([...chosen.values()][0])==='Project')return download([...chosen.values()][0]);
 const items=[...chosen.values()];
 if(items.some(r=>r.dir))return folderCopy.open(items);
 reviewSelection();$('transfers').showModal()};
$('exportZip').onclick=()=>folderCopy.active()?folderCopy.download():task('Preparing ZIP…',async()=>{
 const items=[...chosen.values()],folders=$('folders').checked;
 $('transfers').close();
 const blob=await zipFiles(items,readFile,(n,t)=>notice('Preparing ZIP · '+n+' of '+t),folders);
 if(!ended){saveAs(blob,'Maschwing-selection.zip');notice('Selection sent to your browser. Project samples must be selected separately.')}
});
$('density').onclick=()=>$('density').setAttribute('aria-pressed',String($('table').classList.toggle('compact')));
$('more').onclick=()=>{limit+=100;drawRows()};
for(const b of document.querySelectorAll('[data-by]'))b.onclick=()=>{
 state.order=b.dataset.by===state.by?-state.order:b.dataset.by==='modified'||b.dataset.by==='size'?-1:1;
 state.by=b.dataset.by;paint()
};
document.addEventListener('keydown',e=>{
 if(e.target.closest('summary,#tagForm')||$('samplesDialog').open||$('copyBatch').open)return;
 if($('recovery').open||rehearsal?.open()||ended||busy||e.ctrlKey||e.metaKey||e.altKey||$('viewsDialog').open||$('transfers').open||$('safety').open||$('shortcuts').open)return;
 if(e.key==='Escape'){menu(false);if(screen!=='library')return;if(state.q&&organizer.isPage(state.page)){$('query').value='';searchIndex()}else if(state.q)browse([]);else $('clear').click();return}
 if(e.target.closest('input,select,textarea'))return;
 if(e.key==='?'){$('keys').click();return}
 if(screen==='studio'&&e.key===' '&&!e.target.closest('button')){e.preventDefault();$('run').click();return}
 if(screen!=='library')return;
 if(e.key==='/'){$('query').focus();$('query').select()}
 else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
  const i=visible.indexOf(selected),d=e.key==='ArrowDown'?1:-1;
  if(visible.length)focusRow(visible[Math.max(0,Math.min(visible.length-1,i+d))],$('audition').checked)
 }else if(e.key===' '&&selected)deck.toggle();
 else if(e.key==='Enter'&&selected&&!e.target.closest('button'))activate(selected);
 else if(e.key.toLowerCase()==='l')$('loop').click();
 else if(e.key.toLowerCase()==='f')star(selected);
 else if(e.key==='Backspace'&&state.path.length)browse(state.path.slice(0,-1));
 else return;
 e.preventDefault()
});
async function init(){
 $('end').hidden=simulated;$('add').hidden=!simulated;
 $('device').textContent=simulated?'Maschwing demo':'Maschine+';
 $('mode').textContent=simulated?'Offline':'Read only';
 $('deck').hidden=true;
 if(simulated){
  $('add').onclick=()=>$('file').click();
  $('file').onchange=async()=>{
   const items=[...$('file').files];$('file').value='';
   let added=0;
   for(const file of items){
    if(!/\.wav$/i.test(file.name)||file.size>64*1024*1024||file.size<44)continue;
    try{await call('upload',[],'',file);added++}catch{}
   }
   updateRoots(await call('list',[]));
   if(added)await browse(['Imports']);
   notice(added+' of '+items.length+' added to this demo only. Duplicate or unsupported files were skipped.')
  };
  updateRoots(await call('list',[]));await browse(['Night Drive'],'','home','initial');
  $('dock').hidden=false;
  if(visible.length)choose(visible[0]);
  if(document.body.hasAttribute('data-tile-preview'))page('utility')
 }else if(session){
  await browse([],'','home','initial');
  if(!ended&&document.body.hasAttribute('data-tile-editor'))page('utility')
 }else{shutdown();$('closed').querySelector('h1').textContent='Private link required'}
}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>$(b.dataset.tab).click();
$('gain').addEventListener('input',e=>$('level').textContent=e.target.value+'%');
pairSession($('pairPanel'),sessionTransport,shutdown).then(async client=>{
 session=client;
 if(client.multiple)$('closed').querySelector('p').firstChild.textContent='Choose ADD or BROWSE on Maschine+ and ';
 document.body.removeAttribute('data-locked');
 await init();
 $('device').textContent=client.device||'Maschine+';
 installRecovery();
}).then(()=>{
 if(!ended&&roots.length)rehearsal?.enable()
}).catch(e=>notice(e.message));
