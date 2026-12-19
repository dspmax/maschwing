'use strict';
function createMirror(simulated,call,title){
 const canvas=$('panel'),ctx=canvas.getContext('2d');
 let running=false,loading=false,version=0,timer,count=0,enabled=simulated;
 const staleAfter=15000;
 let received=null,expiry,request;
 function freshness(){
  clearTimeout(expiry);
  const age=received?Math.max(Date.now()-received.wall,performance.now()-received.tick):0;
  const stale=age>=staleAfter;
  $('viewer').classList.toggle('stale',stale);
  $('frameInfo').hidden=!received;
  $('frameAge').textContent=!received?'':stale?'Old snapshot · Refresh to check the screens':
   simulated?'Simulated snapshot':'Snapshot · Browser receipt time';
  if(received&&!stale&&!document.hidden)expiry=setTimeout(freshness,staleAfter-age)
 }
 function clearFrame(){
  received=null;freshness();
  ctx.clearRect(0,0,960,272);$('png').disabled=true;$('waiting').hidden=false;
  for(const id of ['leftClock','rightClock']){$(id).textContent='';$(id).removeAttribute('datetime')}
 }
 function stamp(){
  const date=new Date();
  received={wall:date.getTime(),tick:performance.now()};
  for(const id of ['leftClock','rightClock']){
   $(id).textContent=date.toLocaleTimeString(undefined,{hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
   $(id).dateTime=date.toISOString()
  }
  freshness()
 }
 function restore(){
  $('watch').replaceChildren(icon(running?'pause':'play'),running?'Pause':'Start mirror');
  $('signal').textContent=running?'Updating':'Paused'
 }
 function pause(){
  clearTimeout(timer);running=false;version++;request?.abort();
  $('watch').disabled=loading||!enabled;restore()
 }
 async function capture(){
  if(loading||!enabled||document.hidden||$('displays').hidden)return;
  loading=true;const n=version,start=performance.now();
  $('snap').disabled=true;$('watch').disabled=!running;
  $('stats').textContent='Capturing both displays…';
  try{
   if(simulated)demoFrame(canvas,title(),count);
   else{
    request=new AbortController();
    const blob=await call('screen',[],'',undefined,request.signal);
    if(n!==version)return;
    if(blob.type!=='image/png'||blob.size>3145728)throw Error('Unexpected screenshot format.');
    const url=URL.createObjectURL(blob);
    try{
     const image=new Image();image.src=url;await image.decode();
     if(n!==version)return;
     if(image.naturalWidth!==960||image.naturalHeight!==272)throw Error('Unexpected display size.');
     ctx.drawImage(image,0,0)
    }finally{URL.revokeObjectURL(url)}
   }
   count++;stamp();$('waiting').hidden=true;$('png').disabled=false;
   $('stats').textContent=Math.round(performance.now()-start)+' ms · 960 × 272';
  }catch(e){
   if(n===version){
    pause();$('signal').textContent='Unavailable';$('stats').textContent=e.message;
    clearFrame();$('waiting').textContent='No current frame'
   }
  }finally{
   request=null;loading=false;$('watch').disabled=$('snap').disabled=!enabled;
   if(running&&n===version)timer=setTimeout(capture,Number($('rate').value));
   else if(n!==version&&$('stats').textContent.startsWith('Capturing'))$('stats').textContent='Paused.'
  }
 }
 $('watch').onclick=()=>{if(running)return pause();if(loading||!enabled||document.hidden||$('displays').hidden)return;running=true;restore();return capture()};
 $('snap').onclick=()=>{pause();return capture()};
 $('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await $('viewer').requestFullscreen()}
  catch{$('stats').textContent='Full screen unavailable in this browser.'}
 };
 $('png').onclick=()=>canvas.toBlob(blob=>{if(blob)saveAs(blob,(simulated?'Demo':'Maschine')+'-'+Date.now()+'.png')});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();freshness()});
 function configure(available){
  enabled=simulated||available===true;
  $('watch').disabled=!enabled||loading&&!running;
  $('snap').disabled=!enabled||loading;$('rate').disabled=!enabled;
  $('mirrorInfo').textContent=simulated?'Simulated displays for layout testing. No instrument connected.':
   enabled?'Read-only snapshots. Auto refresh pauses when this tab is hidden. NI’s MCP server accepts unauthenticated network requests. Turn it off when finished.':
   'This session was launched without mirroring. End the session and start device/launch.py with --mirror on trusted Wi-Fi. Enable MCP on the instrument only while using the mirror.';
  $('waiting').textContent=enabled?'Capture a frame or start the mirror':'Mirror disabled for this session'
 }
 configure(false);
 return {configure,pause,enter(){freshness();if(simulated&&!count)capture()},clear(){
  pause();enabled=false;count=0;clearFrame();$('stats').textContent='';$('waiting').textContent='Session ended';
  $('watch').disabled=$('snap').disabled=$('rate').disabled=true
 }}
}
