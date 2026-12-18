'use strict';
const $=id=>document.getElementById(id);
const simulated=typeof demoCard==='function';
const key=location.hash.slice(1);
if(!simulated && key)history.replaceState(null,'',location.pathname);
const note=s=>$('message').textContent=s;
let busy=false,folder=[],url,ended=false;
const call=simulated?demoCard():async(op,path=[],q='')=>{
 if(!['list','file','end'].includes(op))throw Error('This session is read only.');
 const headers={'X-Maschwing':key,'Content-Type':'application/json'};
 const r=await fetch('/'+op,{method:'POST',headers,body:JSON.stringify({path,q}),cache:'no-store',redirect:'error'});
 if(!r.ok)throw Error((await r.text()).slice(0,160)||'Session unavailable. Reopen the private link.');
 return op==='file'?r.blob():r.json()
};
function clearAudio(){
 const a=$('audio');a.pause();a.removeAttribute('src');$('preview').hidden=true;
 if(url)URL.revokeObjectURL(url);url=null
}
function button(name,fn,cls=''){
 const b=document.createElement('button');b.textContent=name;b.className=cls;b.onclick=fn;return b
}
async function task(msg,fn){
 if(busy||ended)return;
 busy=true;note(msg);
 document.querySelectorAll('button,input').forEach(b=>b.disabled=true);
 try{await fn()}catch(e){note(e.message==='Failed to fetch'?'Connection lost. Check the device before retrying.':e.message)}
 finally{busy=false;if(!ended)document.querySelectorAll('button,input').forEach(b=>b.disabled=false)}
}
function bytes(n){return n<1048576?Math.ceil(n/1024)+' KiB':(n/1048576).toFixed(1)+' MiB'}
function getFile(item,preview){
 task('Reading file…',async()=>{
  const name=item.path.at(-1), blob=await call('file',item.path);
  if(blob.size!==item.size)throw Error('File changed. Refresh the folder.');
  const src=URL.createObjectURL(blob);
  if(preview){
   clearAudio();url=src;$('track').textContent=name;$('preview').hidden=false;
   $('audio').src=src;await $('audio').play().catch(()=>{});note('')
  }else{
   const a=document.createElement('a');a.href=src;a.download=name;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(src),30000);note('Sent '+name+' to your browser for download.')
  }
 })
}
async function render(path=[],q=''){
 const result=await call('list',path,q);
 clearAudio();folder=path;$('query').value=q;
 $('add').hidden=!simulated;$('mode').textContent=simulated?'Offline demo':'Read only';
 const crumbs=$('crumbs');crumbs.replaceChildren(button('SD card',()=>browse([])));
 path.forEach((part,i)=>crumbs.append(' / ',button(part,()=>browse(path.slice(0,i+1)))));
 if(q)crumbs.append(' / Search results',button('Clear',()=>browse([])));
 const list=$('rows');list.replaceChildren();
 for(const item of result.rows){
  const name=item.path.at(-1),wav=/\.wav$/i.test(name);
  const row=document.createElement('div'),info=document.createElement('div'),type=document.createElement('span');
  row.className='row';info.className='info';type.className='kind'+(item.dir?' dir':'');
  type.textContent=item.dir?'DIR':name.split('.').pop().toUpperCase().slice(0,6);
  info.append(item.dir?button(name,()=>browse(item.path),'folder'):document.createTextNode(name));
  const detail=document.createElement('div');detail.className='detail';
  detail.textContent=[q?['SD',...item.path.slice(0,-1)].join(' / '):'',item.dir?'Folder':bytes(item.size)].filter(Boolean).join(' · ');
  info.append(detail);row.append(type,info);
  if(!item.dir&&item.size>0&&item.size<=64*1024*1024){
   if(wav)row.append(button('Preview',()=>getFile(item,true)));
   row.append(button('Download',()=>getFile(item,false)))
  }
  list.append(row)
 }
 $('count').textContent=result.rows.length+' items';
 $('space').textContent=simulated?'Synthetic samples':'Music folders · 64 MiB per file';
 note(result.partial?'Partial results. Narrow your search or browse a folder.':!result.rows.length?'No matching files or folders.':simulated?'Demo changes stay in memory until you reload.':'')
}
function browse(path,q=''){return task(q?'Searching the card…':'Opening folder…',()=>render(path,q))}
$('search').onsubmit=e=>{e.preventDefault();const q=$('query').value.trim();browse(q?[]:folder,q)};
$('query').onsearch=()=>{if(!$('query').value)browse(folder)};
$('add').onclick=()=>$('file').click();
$('file').onchange=()=>{
 if(!simulated)return;
 const f=$('file').files[0];$('file').value='';
 if(!f)return;
 if(!/\.wav$/i.test(f.name)||f.size<44||f.size>16*1024*1024)return note('Choose a WAV up to 16 MiB.');
 if(!confirm('Add '+f.name+' to the demo in memory? Existing files are kept.'))return;
 task('Reading WAV…',async()=>{
  await call('upload',[],'',f);
  await render(['Maschwing Imports']);
  note('Added to this demo only.')
 })
};
for(const [nav,id] of [['files','library'],['live','displays'],['community','catalog']]){
 $(nav).onclick=()=>{
  if(busy)return;clearAudio();note('');
  document.querySelectorAll('nav button').forEach(n=>n.removeAttribute('aria-current'));
  $(nav).setAttribute('aria-current','page');$('title').textContent=$(nav).textContent;
  for(const s of document.querySelectorAll('section'))s.hidden=s.id!==id;
  $('add').hidden=nav!=='files'||!canUpload;
  if(nav==='live')note('The Windows bridge has an experimental Live View. The read-only web service has no MCP access.')
 }
}
let canUpload=false;
$('live').hidden=!simulated;
$('capture').hidden=true;
$('end').hidden=simulated;
$('end').onclick=()=>task('Ending session…',async()=>{
 await call('end');ended=true;clearAudio();$('rows').replaceChildren();$('crumbs').replaceChildren();
 $('image').removeAttribute('src');$('image').hidden=true;$('query').value='';$('mode').textContent='Disconnected';note('Session closed.')
});
if(simulated||key)task('Opening card…',async()=>{await render();canUpload=!$('add').hidden});
else{$('mode').textContent='Locked';note('Open the private link printed at launch.');$('end').hidden=true}
