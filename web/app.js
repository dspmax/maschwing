'use strict';
for(const node of document.querySelectorAll('[data-icon]')){
 node.prepend(icon(node.dataset.icon));
 if(node.title)node.setAttribute('aria-label',node.title)
}
const simulated=typeof demoCard==='function';
const rehearsal=!simulated&&typeof installInbox==='function'?installInbox():null;
let key=location.hash.slice(1);
if(!key&&rehearsal)key=rehearsal.resume()||'';
if(!simulated&&key)history.replaceState(null,'',location.pathname);
const call=simulated?demoCard():async(op,path=[],q='',scanPage,signal)=>{
 if(!['list','file','end','screen','tile-drift'].includes(op))throw Error('Read-only session.');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),op==='file'?120000:20000);
 const cancel=()=>controller.abort();
 if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});
 try{
  const res=await fetch('/'+op,{method:'POST',headers:{'X-Maschwing':key,'Content-Type':'application/json'},
   body:JSON.stringify(op==='tile-drift'?path:op==='list'&&scanPage?{scan:scanPage.scan,cancel:scanPage.cancel}:{path,q}),cache:'no-store',redirect:'error',signal:controller.signal});
  if(!res.ok)throw Object.assign(Error((await res.text()).slice(0,160)||'Session unavailable.'),{status:res.status});
  return await (op==='file'||op==='screen'?res.blob():res.json())
 }catch(e){
  if(e.name==='AbortError')throw Error('Request timed out. Try again or restart the session.');
  if(e instanceof TypeError)throw Error('Connection lost. Check the unit or open a new private link.');
  throw e
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
};
const state={page:'home',path:[],q:'',filter:'All',by:'name',order:1};
let rows=[],visible=[],selected=null,limit=100,partial=false,busy=false,ended=false,screen='library',deadline;
let undo=[],redo=[],roots=[];
const favorites=new Map(),recent=new Map(),chosen=new Map();
const filters=['All','Audio','Project','Preset','MIDI'];
const nav={home:'All files',songs:'Projects',sounds:'Presets',stars:'Favorites',recent:'Recent',live:'Screen mirror',community:'Community'};
const organizer=libraryOrganizer(call);
let docked=false;
const dates=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'});
const views=MaschwingViews.install(()=>rows.filter(r=>state.filter==='All'||kind(r)===state.filter),()=>{if(!ended)paint()});
const health=instrumentHealth();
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
function download(item){
 if(!item)return;
 task('Reading '+nameOf(item)+'…',async()=>{
  const blob=await readFile(item);saveAs(blob,nameOf(item));remember(item);notice('Sent '+nameOf(item)+' to your browser for download.')
 })
}
function updateSelected(){
 $('kitOne').hidden=!transferable(selected)||!/[.]wav$/i.test(nameOf(selected));
 const canSave=transferable(selected);
 $('save').disabled=!canSave;
 const project=selected&&kind(selected)==='Project';
 $('projectActions').hidden=!project;
 const label=project?'Project file only':'Download';
 $('save').replaceChildren(icon('download'),label);
 $('save').title=label;$('save').setAttribute('aria-label',label);
 $('orgLocation').hidden=!selected||selected.dir||selected.path.length<2;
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
 $('rows').children[i]?.scrollIntoView({block:'nearest'})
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
 $('copyProjects').hidden=state.page!=='songs'||!chosen.size||![...chosen.values()].every(r=>kind(r)==='Project');
 $('copyProjects').textContent='Copy project folders ('+chosen.size+')';
 const items=visible.filter(transferable),n=items.filter(i=>chosen.has(idOf(i))).length;
 $('all').checked=n>0&&n===items.length;$('all').indeterminate=n>0&&n<items.length;
 $('all').disabled=!items.length;
 $('batch').hidden=$('clear').hidden=!chosen.size;
 $('inspectPair').hidden=chosen.size!==2||![...chosen.values()].every(r=>kind(r)==='Project');
 $('kitMany').hidden=!chosen.size||![...chosen.values()].every(r=>/[.]wav$/i.test(nameOf(r)));
 $('kitMany').textContent='Add checked ('+chosen.size+') to kit';
 $('batch').replaceChildren(icon('download'),'Review ('+chosen.size+')');
 $('detail').textContent=chosen.size?chosen.size+' selected · '+bytes([...chosen.values()].reduce((s,r)=>s+r.size,0)):
  (partial?'Partial results · ':'')+visible.length+' of '+rows.length+' items';
}
function drawRows(){
 const area=$('rows'),frag=document.createDocumentFragment();
 for(const [i,r] of visible.slice(0,limit).entries()){
  const name=nameOf(r),type=kind(r),row=elem('div','row'+(selected===r?' current':''));
  row.dataset.index=i;
  const box=elem('input');box.type='checkbox';box.checked=chosen.has(idOf(r));box.disabled=!transferable(r);
  box.setAttribute('aria-label','Select '+name);
  box.onchange=()=>{if(box.checked)chosen.set(idOf(r),r);else chosen.delete(idOf(r));updateBatch()};
  const title=btn(name,()=>activate(r));title.className='name';title.replaceChildren();
  if(organizer.isPage(state.page)){
   const location=r.path.slice(0,-1).join(' / ');
   title.setAttribute('aria-label',name+' in '+location);
   box.setAttribute('aria-label','Select '+name+' in '+location)
  }
  const tile=elem('span','tile '+type.toLowerCase());tile.append(icon(({Audio:'audio',Folder:'files',Project:'grid',Preset:'preset',MIDI:'midi'})[type]));
  const info=elem('span','info');info.append(elem('b','',name));
  if((state.q||state.page!=='home')&&r.path.length>1)info.append(elem('span','path',r.path.slice(0,-1).join(' / ')));
  title.title=r.path.join(' / ');title.append(tile,info);
  const actions=elem('div','actions'),saved=favorites.has(idOf(r));
  const fav=btn((saved?'Unfavorite ':'Favorite ')+name,()=>star(r),'star');
  fav.classList.toggle('marked',saved);fav.setAttribute('aria-pressed',String(saved));actions.append(fav);
  const get=btn(r.dir?'Open '+name:'Download '+name,()=>r.dir?activate(r):download(r),r.dir?'right':'download');
  get.disabled=!r.dir&&!transferable(r);actions.append(get);
  row.append(box,title,elem('span','',type),elem('span','',r.modified?dates.format(r.modified*1000):'—'),elem('span','bytes',r.dir?'—':bytes(r.size)),actions);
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
 if(r.dir)return browse(r.path);
 if(r===selected&&playable(r)&&deck.cached(r)){deck.toggle();return}
 choose(r,$('audition').checked)
}
function paint(){
 const previous=selected;
 const indexed=organizer.isPage(state.page);
 $('organizer').hidden=!indexed;$('filters').hidden=$('openViews').hidden=indexed;
 $('add').hidden=!simulated||indexed;
 const prompt=indexed?'Search '+nav[state.page].toLowerCase()+' and folders':'Search all folders';
 $('query').placeholder=prompt;$('query').setAttribute('aria-label',prompt);
 $('search').querySelector('button').setAttribute('aria-label',prompt);
 $('search').querySelector('button').title=prompt;
 visible=indexed?organizer.filter():sorted(rows,state.filter,state.by,state.order);
 if(state.page==='recent'&&state.by==='recent')visible=rows.filter(r=>state.filter==='All'||kind(r)===state.filter);
 if(indexed)$('activeView').hidden=true;else visible=views.filter(visible);
 limit=100;selected=visible.find(r=>r===previous)||null;
 if(!selected&&previous)deck.reset();
 $('title').textContent=indexed?nav[state.page]:state.q?'Results for "'+state.q+'"':state.path.at(-1)||nav[state.page];
 $('count').textContent=visible.length+(partial?'+':'')+(visible.length===1&&!partial?' item':' items');
 $('filters').replaceChildren(...filters.map(type=>{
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
}
function updateRoots(result){
 roots=result.rows.filter(r=>r.dir);
 $('roots').replaceChildren(...roots.map(r=>{
  const b=btn(nameOf(r),()=>browse(r.path));b.replaceChildren(icon('files',16),elem('span','',nameOf(r)));return b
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
function sessionTime(result){
 // Recover the clock after a failed initial listing. Never extend an existing session.
 if(result.remaining!==undefined){deadline=Math.min(deadline??Infinity,Date.now()+result.remaining*1000);tick()}
}
function status(result){
 storage(result);
 sessionTime(result);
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
 closeBatchCopy();rehearsal?.clear();
 health.clear();
 organizer.clear();docked=false;document.querySelector('main').classList.remove('docked');
 kit.clear();
 ended=true;key='';
 $('transfers').close();$('transferList').replaceChildren();deadline=null;mirror.clear();views.clear();projectView.clear();tilePreview.clear();sketch?.clear();deck.reset();menu(false);
 for(const el of document.querySelectorAll('main>section'))el.hidden=el.id!=='closed';
 for(const id of ['rows','roots','crumbs','format','track','space','used','session','detail','title','count','favCount'])$(id).replaceChildren();
 $('usage').hidden=true;$('query').value='';$('mode').textContent='Disconnected';$('end').hidden=true;
 document.querySelectorAll('aside button,header button').forEach(b=>b.disabled=true);
 Object.assign(state,{path:[],q:'',folder:''});
 rows=[];visible=[];roots=[];selected=null;undo=[];redo=[];chosen.clear();recent.clear();favorites.clear();notice()
}
function tick(){
 if(!deadline||ended)return;
 const mins=Math.ceil((deadline-Date.now())/60000);
 if(mins<=0)return shutdown();
 $('session').textContent=mins+' min left'
}
$('end').onclick=()=>{
 if(busy||ended||!confirm('End this session for all connected browsers?'))return;
 mirror.pause();
 const closing=call('end'); // Send with the current key, then clear this tab immediately.
 shutdown();
 closing.catch(()=>notice('This tab is closed. Could not confirm that other sessions ended.'))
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
 for(const r of visible)if(transferable(r)){
  if($('all').checked)chosen.set(idOf(r),r);else chosen.delete(idOf(r))
 }
 drawRows()
};
$('clear').onclick=()=>{chosen.clear();drawRows()};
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
$('batch').onclick=()=>{if(!busy&&chosen.size){reviewSelection();$('transfers').showModal()}};
$('exportZip').onclick=()=>task('Preparing ZIP…',async()=>{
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
 if($('copyBatch').open)return;
 if(rehearsal?.open()||ended||busy||e.ctrlKey||e.metaKey||e.altKey||$('viewsDialog').open||$('transfers').open||$('safety').open||$('shortcuts').open)return;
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
 }else if(key){
  await browse([],'','home','initial');setInterval(tick,10000);
  if(!ended&&document.body.hasAttribute('data-tile-editor'))page('utility')
 }else{shutdown();$('closed').querySelector('h1').textContent='Private link required'}
}
init().then(()=>{
 if(!ended&&roots.length)rehearsal?.enable()
}).catch(e=>notice(e.message));
