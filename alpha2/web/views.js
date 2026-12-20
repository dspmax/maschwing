'use strict';
// Library views v1. Input is JSON data, never JavaScript, regular expressions or markup.
const MaschwingViews=(()=>{
 const fields=['version','id','name','kinds','extensions','contains','minBytes','maxBytes','repeatedName'];
 const types=['Audio','Preset','MIDI','Project'];
 const limit=8192;
 function require(ok,message){if(!ok)throw Error(message)}
 function label(s,n){
  return typeof s==='string'&&s.length>0&&s.length<=n&&s.trim()===s&&!/[\x00-\x1f\x7f<>\\/\u202a-\u202e\u2066-\u2069]/.test(s)
 }
 function validate(v){
  require(v&&Object.getPrototypeOf(v)!==null&&typeof v==='object'&&!Array.isArray(v),'Expected one view object.');
  require(v.version===1,'Expected Maschwing library view version 1.');
  require(Object.keys(v).every(k=>fields.includes(k)),'Unknown field. Only library filters are allowed.');
  require(typeof v.id==='string'&&/^[a-z][a-z0-9-]{0,39}$/.test(v.id),'Use a short lowercase ID with letters, digits or hyphens.');
  require(label(v.name,48),'Choose a view name up to 48 characters.');
  for(const [key,valid] of [['kinds',s=>types.includes(s)],['extensions',s=>typeof s==='string'&&/^[a-z0-9]{1,12}$/.test(s)],['contains',s=>label(s,48)]]){
   if(!Object.hasOwn(v,key))continue;
   const list=v[key];
   require(Array.isArray(list)&&list.length>0&&list.length<=24&&list.every(valid)&&new Set(list).size===list.length,'Invalid '+key+' list.');
  }
  for(const key of ['minBytes','maxBytes'])if(Object.hasOwn(v,key))
   require(Number.isSafeInteger(v[key])&&v[key]>=0,'Size must be a nonnegative whole number of bytes.');
  require((v.minBytes??0)<=(v.maxBytes??Number.MAX_SAFE_INTEGER),'Minimum size exceeds maximum.');
  if(Object.hasOwn(v,'repeatedName'))require(typeof v.repeatedName==='boolean','repeatedName must be true or false.');
  require(v.kinds||v.extensions||v.contains||v.repeatedName||v.minBytes!==undefined||v.maxBytes!==undefined,'Add at least one filter.');
  return v
 }
 function parse(raw){
  require(typeof raw==='string'&&new TextEncoder().encode(raw).length<=limit,'Choose a JSON view up to 8 KiB.');
  let value;
  try{value=JSON.parse(raw)}catch{throw Error('Unable to read JSON. Choose a Maschwing view file.')}
  return validate(value)
 }
 const fold=s=>s.normalize('NFC').toLowerCase();
 function compile(view){
  const v=validate(view),terms=(v.contains||[]).map(fold);
  return rows=>{
   const hits=rows.filter(r=>{
    if(r.dir)return false;
    const name=fold(nameOf(r));
    return (!v.kinds||v.kinds.includes(kind(r)))&&(!v.extensions||v.extensions.includes(name.split('.').pop()))&&
     (!terms.length||terms.some(t=>name.includes(t)))&&r.size>=(v.minBytes??0)&&r.size<=(v.maxBytes??Number.MAX_SAFE_INTEGER)
   });
   if(!v.repeatedName)return hits;
   const counts=new Map();
   for(const r of hits){const k=fold(nameOf(r));counts.set(k,(counts.get(k)||0)+1)}
   return hits.filter(r=>counts.get(fold(nameOf(r)))>1)
  }
 }
 const defaults=[
  {version:1,id:'drum-hits',name:'Drum hits',kinds:['Audio'],contains:['kick','snare','hat','rim','clap']},
  {version:1,id:'breaks',name:'Breaks and loops',kinds:['Audio'],contains:['break','loop']},
  {version:1,id:'same-names',name:'Repeated filenames',repeatedName:true},
  {version:1,id:'large-audio',name:'Audio from 10 MiB',kinds:['Audio'],minBytes:10485760}
 ];
 function describe(v){
  return [v.kinds?.join(' / '),v.extensions?.join(', '),v.contains&&'Name includes any of '+v.contains.join(', '),
    v.minBytes!==undefined&&'At least '+bytes(v.minBytes),v.maxBytes!==undefined&&'At most '+bytes(v.maxBytes),
    v.repeatedName&&'Matching names only. Contents may differ.'].filter(Boolean).join(' · ')
 }
 function makeView({name,type,terms,repeated},taken){
  const base='my-'+(name.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,32).replace(/^-+|-+$/g,'')||'view');
  let id=base;
  for(let n=2;taken.has(id);n++)id=base+'-'+n;
  const v={version:1,id,name:name.trim()};
  const words=[...new Set(terms.split(',').map(s=>s.trim()).filter(Boolean).map(fold))];
  require(words.length<=24&&words.every(s=>label(s,48)),'Use up to 24 phrases of 48 characters each. Leave out slashes and angle brackets.');
  if(type)v.kinds=[type];
  if(words.length)v.contains=words;
  if(repeated)v.repeatedName=true;
  return parse(JSON.stringify(v))
 }
 function install(current,refresh){
  const registry=new Map(),dialog=$('viewsDialog');
  let active=null;
  function add(v,stock=false){
   const run=compile(v);
   require(!registry.has(v.id),'View ID already in use. Change the ID or remove the existing imported view.');
   require(registry.size<20,'Remove a custom view before adding more.');
   registry.set(v.id,{v,run,stock})
  }
  defaults.forEach(v=>add(v,true));
  function choose(entry){
   active=entry;dialog.close();refresh()
  }
  function render(){
   $('viewChoices').replaceChildren();
   for(const [id,entry] of registry){
    const {v,run,stock}=entry,group=elem('div','viewEntry'),use=btn(v.name,()=>choose(entry));
    use.setAttribute('aria-pressed',String(active===entry));
    const info=elem('span','viewLabel');
    info.append(elem('b','',v.name),elem('span','',describe(v)));
    use.className='viewPick';use.replaceChildren(info,elem('span','viewHits',String(run(current()).length)));
    const save=btn('Save '+v.name+' view',()=>saveAs(new Blob([JSON.stringify(v,null,2)+'\n'],{type:'application/json'}),id+'.json'),'download');
    group.append(use,save);
    if(!stock)group.append(btn('Remove '+v.name,()=>{
     registry.delete(id);if(active===entry){active=null;refresh()}render()
    },'close'));
    $('viewChoices').append(group)
   }
  }
  const input=$('viewFile'),maker=$('viewMaker');
  function edit(on){
   maker.reset();maker.hidden=!on;$('viewShelf').hidden=on;dialog.scrollTop=0;
   $('viewsTitle').textContent=on?'New library view':'Library views';
   $('viewExamples').replaceChildren();$('viewCount').textContent='';
   if(on){preview();$('viewName').focus()}
  }
  function draft(previewOnly){
   const name=$('viewName').value.trim()||(previewOnly?'Preview':'');
   return makeView({name,type:$('viewKind').value,terms:$('viewTerms').value,repeated:$('viewRepeated').checked},registry)
  }
  function preview(){
   const examples=$('viewExamples'),status=$('viewCount');
   examples.replaceChildren();
   try{
    const hits=compile(draft(true))(current());
    status.textContent=hits.length+' '+(hits.length===1?'match':'matches')+' in this list';
    for(const r of hits.slice(0,4))examples.append(elem('li','',r.path.join(' / ')));
    if(hits.length>4)examples.append(elem('li','', '+ '+(hits.length-4)+' more'));
    if(!hits.length)examples.append(elem('li','','Try a different term or use this view in another folder.'))
   }catch(e){status.textContent=e.message}
  }
  $('newView').onclick=()=>edit(true);
  $('backViews').onclick=()=>{edit(false);$('newView').focus()};
  maker.oninput=preview;
  maker.onsubmit=e=>{
   e.preventDefault();
   if(!dialog.open||maker.hidden)return;
   try{
    const v=draft(false);add(v);edit(false);choose(registry.get(v.id))
   }catch(e){$('viewExamples').replaceChildren();$('viewCount').textContent=e.message}
  };
  dialog.addEventListener('close',()=>edit(false));
  $('openViews').onclick=()=>{
   edit(false);$('viewError').textContent='';render();dialog.showModal()
  };
  $('clearView').onclick=()=>choose(null);
  $('loadView').onclick=()=>input.click();
  input.onchange=async()=>{
   const file=input.files[0];input.value='';if(!file)return;
   const feedback=$('viewError');
   try{
    require(file.size<=limit,'Choose a JSON view up to 8 KiB.');
    const v=parse(await file.text());
    if(!dialog.open)return;
    add(v);render();feedback.textContent='Added '+v.name+' for this tab. Choose it below.'
   }catch(e){feedback.textContent=e.message}
  };
  function filter(rows){
   $('activeView').hidden=!active;
   if(!active)return rows;
   const matches=active.run(rows);
   $('viewLabel').textContent=active.v.name+' · '+matches.length+' matching files';
   return [...rows.filter(r=>r.dir),...matches]
  }
  function clear(){
   dialog.close();active=null;registry.clear();$('viewChoices').replaceChildren();
   $('viewError').textContent=$('viewLabel').textContent=''
  }
  return {filter,clear}
 }
 return {parse,compile,defaults,install,makeView}
})();
