'use strict';
// WAV previews use the original file. Sample a bounded number of PCM peaks for drawing.
function waveData(buffer){
 const v=new DataView(buffer),tag=p=>String.fromCharCode(...new Uint8Array(buffer,p,4));
 if(v.byteLength<44||tag(0)!=='RIFF'||tag(8)!=='WAVE')return null;
 let fmt,channels,rate,bits,block,pos,length;
 for(let i=12;i+8<=v.byteLength;){
  const name=tag(i),n=v.getUint32(i+4,true);i+=8;
  if(i+n>v.byteLength)return null;
  if(name==='fmt '&&n>=16){
   fmt=v.getUint16(i,true);channels=v.getUint16(i+2,true);rate=v.getUint32(i+4,true);
   block=v.getUint16(i+12,true);bits=v.getUint16(i+14,true);
   if(fmt===65534&&n>=40)fmt=v.getUint16(i+24,true)
  }
  if(name==='data'){pos=i;length=n;break}
  i+=n+(n&1)
 }
 if(!pos||!length||!rate||!channels||channels>16||block!==channels*bits/8||
   !(fmt===1&&[8,16,24,32].includes(bits)||fmt===3&&bits===32))return null;
 const samples=Math.floor(length/block),peaks=new Float32Array(1600);
 if(!samples)return null;
 const step=Math.max(1,Math.floor(samples/750000));
 for(let i=0;i<samples;i+=step){
  let peak=0;
  for(let ch=0;ch<Math.min(channels,2);ch++){
   const p=pos+i*block+ch*bits/8;
   const value=fmt===3?v.getFloat32(p,true):bits===8?(v.getUint8(p)-128)/128:bits===16?v.getInt16(p,true)/32768:
    bits===24?(v.getInt16(p+1,true)*256+v.getUint8(p))/8388608:v.getInt32(p,true)/2147483648;
   if(Number.isFinite(value))peak=Math.max(peak,Math.min(1,Math.abs(value)))
  }
  const b=Math.floor(i/samples*peaks.length);peaks[b]=Math.max(peaks[b],peak)
 }
 return {peaks,rate,bits,channels,duration:samples/rate}
}
function clock(s){s=Number.isFinite(s)?Math.max(0,s):0;return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')+'.'+Math.floor(s*10)%10}
function createPlayer(read,remember,skip){
 const audio=$('audio'),wave=$('wave'),ctx=wave.getContext('2d');
 let pending,lastPaint=0,active=null,url,request=0,profile=null,source=null,raf;
 audio.volume=.65;
 function paint(){
  const w=wave.clientWidth,h=wave.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(2,window.devicePixelRatio||1);
  if(wave.width!==Math.round(w*scale)||wave.height!==Math.round(h*scale)){
   wave.width=Math.round(w*scale);wave.height=Math.round(h*scale);ctx.setTransform(scale,0,0,scale,0,0)
  }
  const duration=Number.isFinite(audio.duration)?audio.duration:profile?.duration||0;
  const ratio=duration?audio.currentTime/duration:0;
  $('seek').value=Math.round(ratio*1000);
  $('time').textContent=clock(audio.currentTime)+' / '+clock(duration);
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle='#38383d';
  for(let i=0;i<=16;i++)ctx.fillRect(Math.floor(i*w/16),4,1,h-8);
  const n=Math.floor(w/3),peaks=profile?.peaks;
  for(let i=0;i<n;i++){
   let level=0;
   if(peaks)for(let k=Math.floor(i/n*peaks.length);k<Math.ceil((i+1)/n*peaks.length);k++)level=Math.max(level,peaks[k]||0);
   const height=peaks?Math.max(2,Math.pow(level,.7)*(h-6)):3;
   ctx.fillStyle=i/n<ratio?'#ffe0c2':peaks?'#ff9550':'#77777e';
   ctx.fillRect(i*3,(h-height)/2,2,height)
  }
  ctx.fillStyle='#fff2e4';ctx.fillRect(Math.round((w-1)*ratio),0,1,h);
  ctx.fillRect(Math.round((w-1)*ratio)-2,0,5,5)
 }
 function animate(now=0){
  cancelAnimationFrame(raf);
  if(!now||now-lastPaint>=33||audio.paused){paint();lastPaint=now}
  if(!audio.paused&&!document.hidden)raf=requestAnimationFrame(animate)
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active)animate()})
 function reset(){
  pending?.abort();pending=null;
  request++;audio.pause();audio.removeAttribute('src');audio.load();
  if(url)URL.revokeObjectURL(url);
  url=null;source=null;profile=null;active=null;cancelAnimationFrame(raf);
  $('wavearea').hidden=$('transport').hidden=true;$('play').disabled=true;
  $('play').replaceChildren(icon('play'));$('track').textContent='Choose a file';$('format').textContent='Select a sound to preview it.'
 }
 async function play(){
  try{await audio.play()}catch(e){if(e.name!=='AbortError')notice(e.name==='NotAllowedError'?'Press Play to start audio.':'This browser could not play the file. You can still download it.')}
 }
 async function select(item,autoplay=false){
  if(active&&idOf(active)===idOf(item)&&source){if(autoplay){audio.currentTime=0;await play()}return}
  reset();active=item;const stamp=request;
  $('track').textContent=nameOf(item);
  const label=(presetFamily(item)?typeLabel(item)+' · ':'')+nameOf(item).split('.').pop().toUpperCase()+'  ·  '+bytes(item.size);
  $('format').textContent=item.dir?'Folder':!transferable(item)?label+'  ·  Outside transfer limit':label;
  if(!playable(item))return;
  $('format').textContent=label+'  ·  Loading…';
  try{
   // Coalesce rapid keyboard navigation before requesting audio from the card.
   const controller=new AbortController();pending=controller;
   await new Promise(resolve=>setTimeout(resolve,120));
   if(request!==stamp)return;
   const blob=await read(item,controller.signal);
   if(request===stamp)pending=null;
   if(request!==stamp)return;
   if(blob.size<=32*1024*1024&&/\.wav$/i.test(nameOf(item))){
    const parsed=waveData(await blob.arrayBuffer());
    if(request!==stamp)return;
    profile=parsed
   }
   source=blob;url=URL.createObjectURL(blob);audio.src=url;
   $('format').textContent=profile?[label,(profile.rate/1000)+' kHz',profile.bits+' bit',profile.channels===1?'Mono':profile.channels===2?'Stereo':profile.channels+' channels'].join('  ·  '):label+'  ·  Browser playback';
   $('wavearea').hidden=$('transport').hidden=false;$('play').disabled=false;paint();
   if(autoplay)await play()
  }catch(e){if(request===stamp){$('format').textContent=label;notice(e.message)}}
 }
 function toggle(){if(!source)return;audio.paused?play():audio.pause()}
 audio.onplaying=()=>{if(active)remember(active);$('play').replaceChildren(icon('pause'));animate()};
 audio.onpause=audio.onended=()=>{$('play').replaceChildren(icon('play'));animate()};
 audio.onloadedmetadata=audio.onseeked=paint;
 audio.onerror=()=>{if(source)notice('Audio format unavailable in this browser. Download is still available.')};
 $('play').onclick=toggle;
 $('gain').oninput=()=>{audio.volume=Number($('gain').value)/100;audio.muted=false};
 $('mute').onclick=()=>audio.muted=!audio.muted;
 audio.onvolumechange=()=>$('mute').replaceChildren(icon(audio.muted||audio.volume===0?'mute':'volume'));
 $('seek').oninput=()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number($('seek').value)/1000*audio.duration;paint()};
 $('loop').onclick=()=>{audio.loop=!audio.loop;$('loop').setAttribute('aria-pressed',String(audio.loop))};
 $('prevTrack').onclick=()=>skip(-1);$('nextTrack').onclick=()=>skip(1);
 new ResizeObserver(paint).observe(wave);
 return {select,reset,toggle,pause:()=>audio.pause(),cached:r=>active&&idOf(active)===idOf(r)?source:null}
}
