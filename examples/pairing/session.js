'use strict';
async function sessionTransport(op, body, key, signal) {
 const headers={'Content-Type':'application/json'};
 if(key)headers['X-Maschwing']=key;
 const r=await fetch('/'+op,{method:'POST',headers,body:JSON.stringify(body),signal,
  credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
 return {status:r.status,data:r.ok&&op==='file'?await r.blob():
  r.headers.get('Content-Type')==='application/json'?await r.json():{}};
}

function pairSession(panel, send, shutdown) {
 const form=panel.querySelector('form'), input=form.querySelector('input');
 const note=panel.querySelector('output'), button=form.querySelector('button');
 const retry=panel.querySelector('[data-refresh]');
 let key='', busy=false, closed=false, until=0, timer;
 function clear(){
  key='';closed=true;input.value='';clearInterval(timer);
 }
 function close(){
  if(!closed){clear();shutdown()}
 }
 addEventListener('pagehide',close,{once:true});
 async function request(op,body,signal){
  if(!key||performance.now()>=until){close();throw Error('Session ended.')}
  if(!['list','file','tile-drift','end'].includes(op))throw Error('Unavailable in paired mode.');
  let r;
  try{r=await send(op,body,key,signal)}
  catch(e){
   if(op==='tile-drift')throw Error('Connection lost. Read saved before trying again.');
   throw e;
  }
  if(r.status===401)close();
  if(r.status!==200)throw Object.assign(Error(({401:'Session ended.',403:'Access unavailable.',
   409:'Settings changed. Read saved before applying again.',503:'Save unconfirmed. Read saved before trying again.'})[r.status]||'Request unavailable.'),{status:r.status});
  if(closed&&op!=='end')throw Error('Session ended.');
  return r.data;
 }
 const lock=msg=>{
  input.value='';form.hidden=true;retry.hidden=false;note.textContent=msg;
 };
 function tick(){
  const left=Math.ceil((until-performance.now())/1000);
  if(key){if(left<=0)close();return}
  if(!busy&&!form.hidden){
   if(left<=0)lock('Code expired. Reload this page for a new code.');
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
   panel.querySelector('strong').textContent=data.scope==='read-plus-tile-drift'?'Try Tile Drift on a simulated instrument.':'Library read only';
   if(data.state!=='ready')return lock(data.state==='busy'?'Already paired. End the session on the instrument to switch browsers.':'Open pairing on the instrument, then check again.');
   until=start+data.remaining*1000;
   form.hidden=false;note.textContent='';input.focus();
  }catch{lock('Instrument unavailable. Check your Wi-Fi and try again.')}
  finally{busy=false;tick()}
 }
 retry.onclick=()=>location.reload();
 input.onpaste=e=>{
  e.preventDefault();
  const digits=e.clipboardData.getData('text').replace(/[\s-]/g,'');
  input.value=/^[0-9]{6}$/.test(digits)?digits:'';
  note.textContent=input.value?'':'Paste all six digits.';
 };
 timer=setInterval(tick,500);
 return new Promise(resolve=>{
  form.onsubmit=async e=>{
   e.preventDefault();
   if(closed||busy||form.hidden)return;
   if(!/^[0-9]{6}$/.test(input.value)){note.textContent='Enter all six digits.';input.focus();return}
   busy=input.disabled=button.disabled=true;
   note.textContent='Connecting…';
   const start=performance.now();
   try{
    const pending=exchange('pair',{code:input.value});
    input.value='';
    const {status,data}=await pending;
    if(closed)return;
    if(status===403&&data.tries){
     note.textContent='Incorrect code. Attempts left '+data.tries+'.';return
    }
    if(status===410)return lock('Code expired, used or locked. Reload this page for a new code.');
    if(status!==200||!data.key||!(data.remaining>0&&data.remaining<=1800))throw Error();
    key=data.key;until=start+data.remaining*1000;
    panel.remove();
    resolve({request,clear,device:data.device,remaining:data.remaining});
   }catch{lock('Connection unconfirmed. Reopen pairing on the instrument for a fresh code.')}
   finally{busy=input.disabled=button.disabled=false;if(!key&&!form.hidden)input.focus()}
  };
  refresh();
 });
}
