'use strict';
// Loaded only by the local rehearsal alongside the real library.
function installInbox(){
const dialog=$('sampleImport');
const el=id=>$('imp'+id[0].toUpperCase()+id.slice(1));
const session='maschwing-local-rehearsal';
let token=null,batch='',locked=false,closed=false,sending=false;
const MiB=1024*1024;
const tell=msg=>{el('status').textContent=msg};
const errors={
  session:'Open the original private link from the terminal.',
  batch:'Choose up to 16 sounds. A session holds up to 128 files.',
  name:'Use short, plain WAV names without hidden or reserved names.',
  size:'Each WAV must be between 44 bytes and 16 MiB.',
  format:'Use a valid mono or stereo 16/24-bit PCM WAV.',
  conflict:'Remove conflicting names or rename your source copies first.',
  space:'Too little room. Remove some sounds and check again.',
  stale:'The review expired. Recheck before sending.',
  mismatch:'The saved bytes differed from the source. No receipt issued.',
  'publish-unavailable':'This disk cannot publish a new file safely. No overwrite was attempted.',
  'target-changed':'The inbox changed. End this session and start a new one.',
  'short-write':'The temporary disk could not save all bytes.',
  stopped:'Transfer stopped. A file may have landed.',
  interrupted:'Connection lost. A file may have landed.',
  unconfirmed:'A file may have landed, but the disk did not confirm the directory change.',
  unsupported:'This browser needs local SHA-256 support.',
  io:'Storage unavailable. Check the inbox before continuing.'
};
const explain=e=>errors[e.message]||'Could not confirm the result. Check the inbox before continuing.';
let items=[],working=false,request=null,player=null,free=null;
const verified=new Map();
function halt(){
  if(!player)return;
  player.audio.pause();
  URL.revokeObjectURL(player.url);
  player.button.textContent='▶';
  player.button.setAttribute('aria-label','Play '+player.file.name);
  player=null;
}
function listen(file,button){
  const previous=player;
  halt();
  if(previous?.file===file)return;
  const url=URL.createObjectURL(file),audio=new Audio(url);
  player={file,url,audio,button};
  button.textContent='Ⅱ';
  button.setAttribute('aria-label','Stop '+file.name);
  audio.onended=()=>{if(player?.audio===audio)halt()};
  audio.play().catch(()=>{if(player?.audio===audio){halt();tell('This browser could not play the selection.')}});
}

function controls(){
  const ready=items.filter(i=>i.ticket);
  const total=items.reduce((n,i)=>n+i.file.size,0);
  const done=verified.size;
  for(const id of ['browse','kit','clear','check','close'])el(id).disabled=working||closed;
  el('send').disabled=working||closed||!ready.length;
  el('send').hidden=sending||!!done&&!ready.length;
  el('send').textContent=ready.length?'Confirm import · '+ready.length:'Confirm import';
  el('check').hidden=sending||!items.length;
  el('clear').hidden=!items.length;
  el('kit').hidden=el('drop').hidden=!!items.length;
  el('browse').hidden=locked;
  el('open').hidden=el('save').hidden=!done||working;
  el('destination').textContent='Maschwing Imports / '+(batch||'New batch');
  el('stats').textContent=items.length+' selected · '+bytes(total)+' total'+(free===null?'':' · '+bytes(free)+' available')+
    (done?' · '+done+' verified':'');
}
function render(){
  halt();
  controls();
  el('list').replaceChildren(...items.map((item,index)=>{
    const li=document.createElement('li'),num=document.createElement('span'),play=document.createElement('button');
    const info=document.createElement('div'),name=document.createElement('strong'),detail=document.createElement('small');
    const remove=document.createElement('button'),f=item.file;
    num.className='number';num.textContent=String(index+1).padStart(2,'0');
    play.textContent='▶';play.setAttribute('aria-label','Play '+f.name);
    play.onclick=()=>listen(f,play);
    name.textContent=f.name;
    detail.textContent=bytes(f.size)+' · '+item.note;
    info.append(name,detail);
    remove.textContent='×';remove.setAttribute('aria-label','Remove '+f.name);
    remove.disabled=working||closed;
    remove.hidden=locked;
    play.disabled=!item.meta||sending;
    remove.onclick=()=>{items.splice(index,1);if(items.length)review();else reset()};
    li.dataset.state=item.state;
    li.append(num,play,info,remove);
    return li;
  }));
}

async function plan(files){
  const r=await fetch('/plan',{method:'POST',headers:{'X-Maschwing':key,'Content-Type':'application/json'},
    body:JSON.stringify({files,review:token}),signal:AbortSignal.timeout(20000),redirect:'error'});
  const data=await r.json();
  if(!r.ok)throw Error(data.error);
  return data;
}
async function review(){
  if(working||closed||!items.length)return;
  working=true;
  verified.clear();
  for(const i of items)Object.assign(i,{ticket:null,note:'Checking',state:'pending'});
  render();tell('Checking WAVs and available space…');
  try{
    for(const i of items){
      const {name,size}=i.file;
      if(closed)return;
      i.meta=null;
      try{
        if(!/^[^.].*\.wav$/i.test(name)||name.trim()!==name||[...name].length>120||
           new TextEncoder().encode(name).length>240||/[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name)||
           /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *\./i.test(name))throw Error('name');
        if(size<44||size>16*MiB)throw Error('size');
        const buffer=await i.file.arrayBuffer();
        kitPcm(buffer);
        if(!crypto.subtle)throw Error('unsupported');
        const hash=await crypto.subtle.digest('SHA-256',buffer);
        const sha256=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
        i.meta={name,size,sha256};
      }catch(e){
        i.state='error';i.note='Skipped · '+(errors[e.message]||errors.format);
      }
    }
    if(closed)return;
    const valid=items.filter(i=>i.meta),skipped=items.length-valid.length;
    if(!valid.length){free=null;tell('No valid WAV files. Check the file details above.');return}
    const result=await plan(valid.map(i=>i.meta));
    if(closed)return;
    free=result.free;batch=result.batch;token=result.review;
    result.rows.forEach(({state,existing,ticket},index)=>{
      const i=valid[index];
      const notes={duplicate:'Repeated name · remove one',conflict:'Name in use',present:'Verified · skipped',ready:'Ready'};
      Object.assign(i,{state,ticket,note:notes[state]+(existing&&existing!==i.file.name?' as '+existing:'')});
      if(state==='present')verified.set(existing,{...i.meta,name:existing});
    });
    tell((skipped?skipped+' skipped. ':'')+(result.reason?explain(Error(result.reason)):valid.some(i=>i.ticket)?
      'Preview with ▶. Confirm to send only the ready files.':'All accepted files verified. Nothing left to send.'));
  }catch(e){
    for(const i of items)if(i.meta)Object.assign(i,{state:'error',note:'Unchecked',ticket:null});
    free=null;
    if(!closed)tell(explain(e));
  }finally{working=false;if(!closed)render()}
}
function add(files){
  if(working||closed||locked||!files.length)return;
  if(files.length+items.length>16){tell(errors.batch);return}
  items.push(...files.map(file=>({file})));
  review();
}
function transfer(item,done,total){
  return new Promise((resolve,reject)=>{
    const x=request=new XMLHttpRequest();
    x.open('POST','/send');
    x.timeout=55000;
    x.setRequestHeader('Content-Type','audio/wav');
    x.setRequestHeader('X-Maschwing',key);
    x.setRequestHeader('X-Ticket',item.ticket);
    x.upload.onprogress=e=>{if(closed)return;el('progress').value=(done+e.loaded)/total};
    x.onabort=()=>reject(Error('stopped'));
    x.onerror=x.ontimeout=()=>reject(Error('interrupted'));
    x.onload=()=>{
      try{
        const r=JSON.parse(x.responseText);
        if(x.status!==200)throw Error(r.error);
        if(r.state!=='verified'||['name','size','sha256'].some(k=>r[k]!==item.meta[k]))throw Error('mismatch');
        resolve();
      }catch(e){reject(e)}
    };
    x.send(item.file);
  });
}

el('send').onclick=async()=>{
  const todo=items.filter(i=>i.ticket);
  if(working||closed||!todo.length)return;
  working=locked=sending=true;
  const total=todo.reduce((n,i)=>n+i.file.size,0);
  let done=0,current;
  el('progress').value=0;
  el('cancel').hidden=el('progress').hidden=false;
  try{
    for(const [index,i] of todo.entries()){
      current=i;
      i.note='Sending';
      el('progress').value=done/total;
      render();tell('Importing '+(index+1)+' of '+todo.length+' · '+i.file.name);
      el('list').children[items.indexOf(i)].scrollIntoView({block:'nearest'});
      await transfer(i,done,total);
      if(closed)return;
      i.ticket=null;i.note='Verified · SHA-256';i.state='verified';
      verified.set(i.meta.name,i.meta);
      done+=i.file.size;free-=i.file.size;
    }
    tell(verified.size+' verified. '+(items.length-verified.size)+' skipped. Open the folder to listen to the saved sounds.');
  }catch(e){
    if(closed)return;
    for(const i of todo)if(i.ticket){
      i.ticket=null;i.state='error';i.note=i===current?'Unconfirmed':'Not sent';
    }
    free=null;
    tell(verified.size+' verified. '+explain(e)+' Recheck before continuing.');
  }finally{
    request=null;working=sending=false;el('progress').hidden=el('cancel').hidden=true;
    if(!closed)render();
  }
};
function reset(){
  halt();verified.clear();items=[];token=null;batch='';locked=false;free=null;
  el('files').value='';render();tell('Choose WAVs to check names and space. Audio stays here until you confirm.')
}
el('cancel').onclick=()=>request?.abort();
el('check').onclick=review;
el('clear').onclick=reset;
el('close').onclick=()=>dialog.close();
dialog.oncancel=e=>{if(working)e.preventDefault()};
dialog.onclose=halt;
el('open').onclick=()=>{
  if(closed||working||!verified.size)return;
  dialog.close();
  $('clearView').click();
  browse(['Maschwing Imports',batch]);
};
el('browse').onclick=()=>el('files').click();
el('files').onchange=e=>{add(Array.from(e.target.files));e.target.value=''};
for(const event of ['dragover','drop'])window.addEventListener(event,e=>e.preventDefault());
el('tray').ondragover=()=>el('tray').classList.add('over');
el('tray').ondragleave=()=>el('tray').classList.remove('over');
el('tray').ondrop=e=>{el('tray').classList.remove('over');add(Array.from(e.dataTransfer.files))};
el('save').onclick=()=>{
  const link=document.createElement('a');
  const report={target:'temporary local rehearsal',batch,files:[...verified.values()]};
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  link.download='Maschwing-rehearsal.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
};
// A short original percussion kit for exercising the complete flow without personal files.
function drum(name,index){
  const rate=44100,n=[21000,12500,6000][index],buf=new ArrayBuffer(44+2*n),v=new DataView(buf);
  const text=(offset,s)=>[...s].forEach((c,k)=>v.setUint8(offset+k,c.charCodeAt(0)));
  const w=(o,x)=>v.setUint16(o,x,true),d=(o,x)=>v.setUint32(o,x,true);
  text(0,'RIFF');d(4,36+2*n);text(8,'WAVEfmt ');d(16,16);w(20,1);w(22,1);
  d(24,rate);d(28,2*rate);w(32,2);w(34,16);text(36,'data');d(40,2*n);
  let seed=27,last=0;
  for(let i=0;i<n;i++){
    const t=i/rate;
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    const sound=index===0?Math.sin(2*Math.PI*(48*t+2.8*(1-Math.exp(-68*t)))):
      index===1?.62*noise+.38*Math.sin(2*Math.PI*177*t):.45*(noise-last);
    last=noise;
    v.setInt16(44+2*i,Math.round(16000*sound*Math.exp(-7*i/n)),true);
  }
  return new File([buf],name+'.wav',{type:'audio/wav'});
}
el('kit').onclick=()=>add(['Sub kick','Paper snare','Dust hat'].map(drum));

return {
  resume(){try{return sessionStorage.getItem(session)}catch{return null}},
  enable(){
    try{sessionStorage.setItem(session,key)}catch{tell('Keep this tab open. Refresh needs the private link.')}
    $('device').textContent='Local rehearsal';$('mode').textContent='Temporary';
    const entry=btn('Import WAVs',()=>{
      if(busy||working||closed||ended)return;
      deck.pause();dialog.showModal();render();
    });
    entry.id='importSounds';entry.className='primary';
    $('add').before(entry);
  },
  open:()=>dialog.open,
  clear(){
    closed=true;request?.abort();dialog.close();reset();
    $('importSounds')?.remove();
    try{sessionStorage.removeItem(session)}catch{}
  }
};
}
