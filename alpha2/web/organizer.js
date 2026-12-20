'use strict';
// All classification and collection matching happens in the browser.
// Imported references are display data only. Only scanned rows can reach the player or download code.
function organizeIndex(rows){
 const counts=new Map(),seen=new Map(),existing=new Map(),pages={songs:[],sounds:[]};
 for(const row of rows){
  const id=idOf(row),name=nameOf(row),type=resourceType(row);
  if(!type||existing.has(id))continue;
  const page=kind(row)==='Project'?'songs':'sounds';
  const file=name.normalize('NFC').toUpperCase(),folder=row.path.slice(0,-1).join(' / ');
  const entry={row,id,file,folder,type,family:familyByType.get(type)?.label,text:row.path.join(' ').normalize('NFC').toLowerCase()};
  if(page==='sounds')counts.set(type,(counts.get(type)||0)+1);
  existing.set(id,row);pages[page].push(entry);seen.set(file,(seen.get(file)||0)+1)
 }
 return {pages,existing,seen,counts}
}
function organizeFilter(index,state,allowed=null){
 const words=state.q.normalize('NFC').toLowerCase().trim().split(/\s+/);
 return index.pages[state.page].filter(e=>
  (!allowed||allowed.has(e.id))&&(!state.format||e.type===state.format||'family:'+e.family===state.format)&&
  (!state.folder||e.folder===state.folder)&&(!state.repeat||index.seen.get(e.file)>1)&&
  words.every(w=>w.length===1&&words.length>1?e.text.split(/[^\p{L}\p{N}]+/u).includes(w):(e.text.includes(w)||songsUI.getTags(e.row).normalize('NFC').toLowerCase().includes(w)))).map(e=>e.row)
}
function collectionText(name,items){
 if(!name.trim()||name.length>48||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name))throw Error('Enter a short name for this list.');
 if(!items.length||items.length>500)throw Error('Check between 1 and 500 projects or presets.');
 const text=JSON.stringify({version:1,name:name.trim(),members:items.map(({path,size,modified})=>({path,size,modified}))});
 if(new TextEncoder().encode(text).length>512*1024)throw Error('This list is too large. Save a smaller selection.');
 return text
}
function parseCollection(text){
 const list=JSON.parse(text);
 if(list?.version!==1||typeof list.name!=='string'||!Array.isArray(list.members))throw Error();
 const ids=new Set();
 for(const item of list.members){
  if(!Array.isArray(item?.path)||item.path.length<2||item.path.length>33||
   !item.path.every(p=>typeof p==='string'&&p.length>0&&p.length<=510&&!p.startsWith('.')&&
    !/[/\\:\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(p))||
   !Number.isSafeInteger(item.size)||item.size<0||!Number.isSafeInteger(item.modified)||ids.has(idOf(item)))throw Error();
  ids.add(idOf(item))
 }
 return JSON.parse(collectionText(list.name,list.members))
}
function matchCollection(index,list){
 const allowed=new Set(),exceptions=[];
 for(const member of list.members){
  const id=idOf(member),row=index.existing.get(id);
  if(row&&row.size===member.size&&row.modified===member.modified)allowed.add(id);
  else exceptions.push((row?'Metadata changed':'Not found in scan')+' · '+member.path.join(' / '))
 }
 return {allowed,exceptions}
}
async function collectInventory(fetchPage,progress,cancelled){
 let cursor='begin',partial=false,visited=0;
 const rows=[];
 async function cancelScan(){
  if(cursor)await fetchPage(cursor,true).catch(()=>{});
  throw Error('Scan cancelled. Previous results kept.')
 }
 do{
  const part=await fetchPage(cursor,false);
  cursor=part.cursor;
  if(cancelled())return cancelScan();
  if(!Array.isArray(part.rows)||!Number.isSafeInteger(part.visited)||part.visited<visited||
     (cursor&&part.visited===visited)||part.visited>80000||rows.length+part.rows.length>20000||
     !(cursor===null||typeof cursor==='string'&&/^[a-f0-9]{32}$/.test(cursor)))throw Error('Unexpected scan response.');
  rows.push(...part.rows);visited=part.visited;partial||=part.partial;
  progress(visited,rows.length);
  if(cursor){
   await new Promise(resolve=>setTimeout(resolve,35));
   if(cancelled())return cancelScan()
  }
 }while(cursor);
 return {index:organizeIndex(rows),partial}
}
function libraryOrganizer(call){
 let collectionVersion=0;
 let cached=null,active=null,match=null,optionsFor='',cancelled=false,scannedAt='';
 const isPage=p=>p==='songs'||p==='sounds';
 const selectedItems=()=>[...chosen.values()].filter(r=>['Project','Preset'].includes(kind(r)));
 function selection(){
  const n=selectedItems().length;
  $('setSave').disabled=n<1||n>500;
  $('setSummary').textContent=state.page!=='songs'&&n?'· '+n+' checked':'';
 }
 function reconcile(){
  match=active?matchCollection(cached.index,active):null;
  $('setActive').hidden=!active;
  $('setTitle').textContent=active?active.name+' · '+match.allowed.size+' of '+active.members.length+' matched across both views'+(match.exceptions.length?' · Review missing or changed entries in Collections':''):'';
  if(match?.exceptions.length)$('collections').open=true;
  $('setExceptions').replaceChildren(...(match?.exceptions||[]).map(t=>elem('li','',t)));
  $('setReport').textContent=active?'Matched by path, size and date. Contents were not compared. Changed or missing files are excluded.':'';
 }
 function clear(){
  collectionVersion++;
  cancelled=true;cached=active=match=null;optionsFor='';
  for(const id of ['orgRoot','orgType','setReport','setTitle','setExceptions','orgStatus','projectCount','presetCount','orgPath','scanProgress','setSummary'])$(id).replaceChildren();
  $('setName').value='';$('setFile').value='';$('scanLine').hidden=true
 }
 async function read(target,force){
  collectionVersion++;
  if(!cached||force){
   $('scanCancel').disabled=false;$('refresh').disabled=$('orgRefresh').disabled=true;
   cancelled=false;$('scanLine').hidden=false;$('scanProgress').textContent='Reading project and preset names…';
   try{
    const data=await collectInventory((scan,cancel)=>call('list',[],'',{scan,cancel}),
     (visited,n)=>{$('scanProgress').textContent=n+' files found · '+visited+' entries checked'},()=>cancelled||ended);
    if(ended)return;
    songsUI.reset();cached=data;optionsFor='';scannedAt=new Date().toLocaleTimeString();
    for(const [p,id] of [['songs','projectCount'],['sounds','presetCount']]){
     $(id).textContent=cached.index.pages[p].length+(cached.partial?'+':'')
    }
    let dropped=0;
    for(const row of selectedItems()){
     const now=cached.index.existing.get(idOf(row));
     if(!now||now.size!==row.size||now.modified!==row.modified){chosen.delete(idOf(row));dropped++}
    }
    cached.dropped=dropped;reconcile()
   }catch(e){
    if(cancelled)throw e;
    throw Error('Could not finish the scan. Check the connection and retry in 20 seconds. '+e.message)
   }finally{$('scanLine').hidden=true;$('refresh').disabled=$('orgRefresh').disabled=false}
  }
  return {rows:cached.index.pages[target].map(e=>e.row),partial:cached.partial}
 }
 function options(id,all,key,field){
  const select=$(id),names=new Set(cached.index.pages[state.page].map(r=>r[key]));
  const option=(s,v)=>{const o=elem('option','',s);o.value=v;return o};
  select.replaceChildren(option(all,''),...[...names].sort(compare.compare).map(s=>option(['Instruments','Effects'].includes(s)?'Maschine '+s.toLowerCase():s,s)));
  if(key==='type'&&state.page==='sounds'){
   for(const f of presetFamilies){
    if(f.types.filter(t=>names.has(t)).length<2)continue;
    const value='family:'+f.label;
    select.append(option('All '+f.label.toLowerCase()+'s',value));names.add(value)
   }
  }
  if(!names.has(state[field]))state[field]=''
 }
 function filter(){
  if(optionsFor!==state.page){
   options('orgType','All types','type','format');options('orgRoot','All folders','folder','folder');
   optionsFor=state.page
  }
  $('orgType').value=state.format;$('orgRoot').value=state.folder;
  $('orgNames').setAttribute('aria-pressed',String(state.repeat));
  $('orgStatus').textContent=(cached.partial?'Partial scan. Some folders or files could not be listed. ':'')+
   (cached.dropped?cached.dropped+' changed or unavailable items unchecked. ':'')+
   'Scanned at '+scannedAt+' · '+(state.repeat?'Matching filenames across folders. Contents may differ.':state.page==='songs'?'By folder':'Search by name or folder. Rescan after saving on Maschine+.');
  const items=organizeFilter(cached.index,state,match?.allowed);
  return sorted(items,'All',state.by,state.order)
 }
 function reset(){
  Object.assign(state,{q:'',folder:'',format:'',repeat:false});$('query').value='';paint()
 }
 $('orgType').onchange=()=>{state.format=$('orgType').value;paint()};
 $('orgRoot').onchange=()=>{state.folder=$('orgRoot').value;paint()};
 $('orgNames').onclick=()=>{state.repeat=!state.repeat;if(state.repeat){state.by='name';state.order=1}paint()};
 $('orgReset').onclick=reset;
 $('orgRefresh').onclick=()=>navigate({...state},'refresh');
 $('scanCancel').onclick=()=>{
  cancelled=true;$('scanCancel').disabled=true;$('scanProgress').textContent='Cancelling scan...'
 };
 $('setSave').onclick=()=>{
  try{
   const name=$('setName').value.trim(),text=collectionText(name,selectedItems());
   saveAs(new Blob([text],{type:'application/json'}),'Maschwing-'+name.replace(/[^a-z0-9 _-]+/ig,'_')+'.json');
   $('setReport').textContent='List sent to your browser. Keep it private. This download contains no music files.'
  }catch(e){$('setReport').textContent=e.message}
 };
 $('setOpen').onclick=()=>$('setFile').click();
 $('setFile').onchange=async()=>{
  const file=$('setFile').files[0];$('setFile').value='';
  if(!file||busy||ended)return;
  const version=++collectionVersion;
  const current=()=>version===collectionVersion&&!ended&&isPage(state.page)&&!busy;
  try{
   if(file.size>512*1024)throw Error();
   const text=await file.text();
   if(!current())return;
   const list=parseCollection(text);
   active=list;$('setName').value=list.name;reconcile();reset()
  }catch{if(current())$('setReport').textContent='Choose a valid Maschwing collection up to 512 KiB.'}
 };
 $('setClose').onclick=()=>{collectionVersion++;active=null;reconcile();reset()};
 $('setCheck').onclick=()=>{
  if(!match||busy||ended)return;
  for(const id of match.allowed){
   const row=cached.index.existing.get(id);
   if(transferable(row))chosen.set(id,row)
  }
  syncCheckedProject();drawRows();notice('Added matching files within transfer limits. Review all checked files before downloading.')
 };
 function presetButtons(){
  const area=$('filters'),counts=cached.index.counts;
  const choices=[{label:'All',value:'',count:cached.index.pages.sounds.length}];
  for(const f of presetFamilies){
   const formats=f.types.filter(t=>counts.has(t));
   if(formats.length)choices.push({label:f.label+'s',icon:f.icon,
    count:formats.reduce((n,t)=>n+counts.get(t),0),
    value:formats.length>1?'family:'+f.label:formats[0]})
  }
  area.replaceChildren(...choices.map(({label,value,icon:mark,count})=>{
   const b=btn(label,()=>{
    if(busy||ended)return;
    state.format=value;paint();
    [...area.children].find(el=>el.dataset.format===value)?.focus({preventScroll:true})
   });
   b.dataset.format=value;
   b.replaceChildren(elem('span','familyName',label));
   if(mark){b.dataset.voice=mark;b.prepend(icon(mark,17))}
   b.append(elem('span','tally',String(count)));
   b.setAttribute('aria-pressed',String(state.format===value));
   b.title=label+' · '+count+' in this scan';
   return b
  }))
 }
 return {isPage,read,filter,selection,clear,presetButtons}
}
