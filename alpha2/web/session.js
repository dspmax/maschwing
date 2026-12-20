'use strict';
async function sessionTransport(op, body, key, signal) {
 const headers={'Content-Type':'application/json'};
 if(key)headers['X-Maschwing']=key;
 const r=await fetch('/'+op,{method:'POST',headers,body:JSON.stringify(body),signal,
  credentials:['pair','maschwing/resume','end'].includes(op)?'same-origin':'omit',
  redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
 return {status:r.status,data:r.ok&&op==='file'?await r.blob():
  r.headers.get('Content-Type')==='application/json'?await r.json():{}};
}

function pairSession(panel, send, shutdown) {
 const form=panel.querySelector('form'), input=form.querySelector('input');
 const note=panel.querySelector('output'), button=form.querySelector('button');
 const retry=panel.querySelector('[data-refresh]');
 let key='', busy=false, closed=false, until=0, timer, pulse, checking=false;
 let connected;
 const connection=new Promise(resolve=>{connected=resolve});
 const badge=document.getElementById('session');
 function clear(){
  key='';closed=true;input.value='';clearInterval(timer);clearInterval(pulse);
 }
 function close(){
  if(!closed){clear();shutdown()}
 }
 function status(text){if(!closed&&badge)badge.textContent=text}
 // Page navigation, tab suspension and explicit disconnect are different events.
 async function check(){
  if(!key||closed||checking)return;
  checking=true;
  const ctrl=new AbortController(), timeout=setTimeout(()=>ctrl.abort(),10000);
  try{
   const r=await send('presence',{},key,ctrl.signal);
   if(closed)return;
   if(r.status===401)return close();
   status(r.status===200?'Connected':'Check connection')
  }catch{status('Reconnecting…')}
  finally{checking=false;clearTimeout(timeout)}
 }
 function activate(data){
  if(typeof data.key!=='string'||!/^[-_A-Za-z0-9]{43}$/.test(data.key)||
     data.state!=='busy'||data.scope!=='read-only')throw Error();
  key=data.key;clearInterval(timer);panel.remove();status('Connected');
  pulse=setInterval(check,60000);
  connected({request,clear,device:data.device,multiple:data.multiple});
 }
 addEventListener('online',check);
 addEventListener('pageshow',e=>{if(e.persisted){if(key)check();else refresh()}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&key)check()});
 async function request(op,body,signal){
  if(!key||closed)throw Error('Session ended.');
  if(!['list','file','song','tile-drift','end'].includes(op))throw Error('Unavailable in paired mode.');
  let r;
  try{
   r=await send(op,body,key,signal);
   // Stagger simultaneous folder opens without queuing work on the device.
   if(op==='list'&&!body.scan){
    for(const delay of [120,320,650]){
     if(r.status!==429||closed||signal?.aborted)break;
     await new Promise(resolve=>setTimeout(resolve,delay+Math.random()*80));
     if(closed||signal?.aborted)throw Error('Navigation cancelled.');
     r=await send(op,body,key,signal);
    }
   }
  }
  catch(e){
   if(op==='tile-drift')throw Error('Connection lost. Read saved before trying again.');
   throw e;
  }
  if(r.status===401)close();
  if(r.status!==200)throw Object.assign(Error(({401:'Session ended.',403:'Access unavailable.',
   429:['file','song'].includes(op)?'Another transfer is in progress. Try again when it finishes.':'Library scan in progress. Try again shortly.',
   409:'Settings changed. Read saved before applying again.',503:'Save unconfirmed. Read saved before trying again.'})[r.status]||'Request unavailable.'),{status:r.status});
  if(closed&&op!=='end')throw Error('Session ended.');
  status('Connected');
  return r.data;
 }
 const lock=msg=>{
  input.value='';form.hidden=true;retry.hidden=false;note.textContent=msg;
 };
 function tick(){
  const left=Math.ceil((until-performance.now())/1000);
  if(key)return;
  if(!busy&&!form.hidden){
   if(left<=0)lock('Code expired. Open pairing again on the instrument.');
   else panel.querySelector('time').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  }
 }
 async function exchange(op,body){
  const ctrl=new AbortController(), timeout=setTimeout(()=>ctrl.abort(),10000);
  try{return await send(op,body,'',ctrl.signal)}finally{clearTimeout(timeout)}
 }
 async function refresh(){
  if(busy||closed)return;
  busy=true;retry.hidden=form.hidden=true;note.textContent='Checking instrument…';
  const start=performance.now();
  try{
   const {status,data}=await exchange('pair-status',{});
   if(closed)return;
   if(status!==200)throw Error();
   panel.querySelector('h1').textContent=data.device||'Maschwing';
   panel.querySelector('strong').textContent=data.scope==='read-plus-tile-drift'?'Library read only · Tile Drift editing':'Library read only';
   if(data.paired||data.state==='busy'){
    note.textContent='Returning to your library…';
    const restored=await exchange('maschwing/resume',{});
    if(closed)return;
    if(restored.status===200)return activate(restored.data);
    if(restored.status!==401)throw Error();
    if(!data.multiple)return lock('Already paired. Use the original browser and address, or press END then BROWSE on Maschine+.');
    if(data.full)return lock('All 3 browsers are paired. Disconnect one, then press ADD on Maschine+ and check again.');
    if(data.state!=='ready')return lock('Press ADD on Maschine+ for a new code, then check again.');
   }
   if(data.state!=='ready')return lock('Open pairing on the instrument, then check again.');
   until=start+data.remaining*1000;
   form.hidden=false;note.textContent='';input.focus();
  }catch{lock('Instrument unavailable. Check your Wi-Fi and try again.')}
  finally{busy=false;tick()}
 }
 retry.onclick=refresh;
 input.onpaste=e=>{
  e.preventDefault();
  const digits=e.clipboardData.getData('text').replace(/[\s-]/g,'');
  input.value=/^[0-9]{6}$/.test(digits)?digits:'';
  note.textContent=input.value?'':'Paste all six digits.';
 };
 timer=setInterval(tick,500);
  form.onsubmit=async e=>{
   e.preventDefault();
   if(closed||busy||form.hidden)return;
   if(!/^[0-9]{6}$/.test(input.value)){note.textContent='Enter all six digits.';input.focus();return}
   busy=input.disabled=button.disabled=true;
   note.textContent='Connecting…';
   try{
    const pending=exchange('pair',{code:input.value});
    input.value='';
    const {status,data}=await pending;
    if(closed)return;
    if(status===403&&data.tries){
     note.textContent='Incorrect code. Attempts left '+data.tries+'.';return
    }
    if(status===410)return lock('Code expired, used or locked. Open pairing again on the instrument.');
    if(status!==200)throw Error();
    activate(data);
   }catch{lock('Connection unconfirmed. Reopen pairing on the instrument for a fresh code.')}
   finally{busy=input.disabled=button.disabled=false;if(!key&&!form.hidden)input.focus()}
  };
  panel.querySelector('#pairStartup')?.remove();
  refresh();
 return connection;
}
