'use strict';
// Kit Prep keeps original bytes in the browser. Library items have a read-only adapter.
const kitLimit=64*1024*1024, kitEach=16*1024*1024;
const kitNumber=i=>String(i+1).padStart(2,'0');
function kitLabel(name){
 const title=name.trim().normalize('NFC');
 if(!title||title.length>48||/^[.]|[. ]$|[\\/:*?"<>|\x00-\x1f\x7f\ud800-\udfff\u202a-\u202e\u2066-\u2069]/u.test(title))
  throw Error('Use a short pack name without path characters or a trailing dot.');
 archivePaths([{path:[title,'01.wav']}],true);
 return title
}
function kitPack(pads,title){
 const root=kitLabel(title);
 const rows=[];
 pads.forEach((sample,i)=>{
  if(!sample)return;
  let stem=sample.name.replace(/\.wav$/i,'').normalize('NFC')
   .replace(/[\\/:*?"<>|\x00-\x1f\x7f\ud800-\udfff\u202a-\u202e\u2066-\u2069]/gu,'_').trim();
  stem=Array.from(stem).slice(0,54).join('')||'Sound';
  rows.push({path:[root,kitNumber(i)+' '+stem+'.wav'],size:sample.blob.size,blob:sample.blob});
 });
 planZip(rows,true);
 return rows
}
function kitPcm(buffer){
 const v=new DataView(buffer),size=v.byteLength;
 const need=ok=>{if(!ok)throw Error('Choose a complete mono or stereo 16/24-bit PCM WAV.')};
 const u32=i=>v.getUint32(i,true),u16=i=>v.getUint16(i,true);
 const tag=i=>v.getUint32(i,false);
 need(size>=44&&size<=kitEach&&tag(0)===0x52494646&&u32(4)===size-8&&tag(8)===0x57415645);
 let offset=12,channels,rate,bits,stride,begin,frames;
 for(let chunks=0;chunks<128&&offset<size;chunks++){
  need(offset+8<=size);
  const id=tag(offset),n=u32(offset+4),p=offset+8;
  offset=p+n+(n&1);
  need(offset<=size);
  if(id===0x666d7420){ // fmt
   need(!stride&&(n===16||(n===18&&u16(p+16)===0))&&u16(p)===1);
   channels=u16(p+2);rate=u32(p+4);stride=u16(p+12);bits=u16(p+14);
   need([1,2].includes(channels)&&[16,24].includes(bits)&&rate>=8000&&rate<=192000&&
    stride===channels*bits/8&&u32(p+8)===rate*stride);
  }else if(id===0x64617461){ // data
   need(stride&&n&&!begin&&n%stride===0);
   begin=p;frames=n/stride;
  }
 }
 need(offset===size&&begin);
 return {begin,frames,stride,channels,bits,rate}
}
function kitDecode(buffer,fmt,allocate){
 const v=new DataView(buffer),out=allocate(fmt.channels,fmt.frames,fmt.rate);
 for(let ch=0;ch<fmt.channels;ch++){
  const channel=out.getChannelData(ch);
  let at=fmt.begin+ch*fmt.bits/8;
  for(let i=0;i<fmt.frames;i++,at+=fmt.stride)
   channel[i]=fmt.bits===16?v.getInt16(at,true)/32768:(v.getInt16(at+1,true)*256+v.getUint8(at))/8388608;
 }
 return out
}
async function kitCollect(pads,items,start,read,report,closed){
 if(!items.length||items.length>16-pads.filter(Boolean).length)throw Error('Choose only as many WAVs as there are empty slots.');
 const seen=new Set(pads.filter(Boolean).map(p=>p.id));
 let size=pads.reduce((n,p)=>n+(p?.blob.size||0),0);
 for(const r of items){
  if(!/\.wav$/i.test(nameOf(r))||!transferable(r)||r.size>kitEach)throw Error('Choose WAVs only, up to 16 MiB each.');
  if(seen.has(r.kitId))throw Error(nameOf(r)+' is already in the kit. Uncheck it before adding more.');
  seen.add(r.kitId);size+=r.size
 }
 if(size>kitLimit)throw Error('This kit would exceed 64 MiB. Choose fewer sounds.');
 // Keep the original layout if any read or format check fails.
 const result=pads.slice();
 let next=start;
 for(const [i,r] of items.entries()){
  if(closed())throw Error('Session ended.');
  report(i+1,items.length,nameOf(r));
  const blob=r.local||await read(r);
  if(blob.size!==r.size)throw Error('File size changed. Reselect the source.');
  const buffer=await blob.arrayBuffer();
  if(closed())throw Error('Session ended.');
  let fmt;
  try{fmt=kitPcm(buffer)}catch(e){throw Error(nameOf(r)+' · '+e.message)}
  while(result[next])next=(next+1)%16;
  result[next]={id:r.kitId,name:nameOf(r),source:r.source,blob:new Blob([buffer],{type:'audio/wav'}),
   fmt,peaks:waveData(buffer).peaks};
 }
 return result
}
function kitPrep({simulated,readFile,show,back,locked,isClosed,task}){
 const keys='zxcvasdfqwer1234',buttons=[],voices=new Map(),cache=new Map();
 let pads=Array(16).fill(null),current=0,move=null,context,level,epoch=0;
 const say=msg=>{$('kitStatus').textContent=msg};
 const tip='Tap to audition. Choose an empty pad for the next sound. Save before closing.';
 function stop(){
  epoch++;move=null;
  for(const v of voices.values())v.stop();
  voices.clear();buttons.forEach(b=>b.classList.remove('hit'));
  $('kitSwap').textContent='Move / swap';
  if($('kitStatus').textContent.startsWith('Tap another pad'))say(tip);
 }
 function draw(canvas,peaks){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  if(!peaks)return;
  ctx.fillStyle=canvas.closest('#kitPads')&&document.documentElement.dataset.palette==='sundown'?'#24254e':'#ffae51';
  for(let x=0;x<w;x+=4){
   let y=0;
   for(let i=Math.floor(x*peaks.length/w);i<Math.min(peaks.length,(x+4)*peaks.length/w);i++)y=Math.max(y,peaks[i]);
   const tall=Math.max(2,y*h);
   ctx.fillRect(x,(h-tall)/2,3,tall)
  }
 }
 function detail(){
  const item=pads[current];
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(current===i)));
  $('kitSlot').textContent='PAD '+kitNumber(current)+'   /   '+keys[current].toUpperCase();
  $('kitName').textContent=item?.name||'Empty pad';
  $('kitSource').textContent=item?.source||'Choose WAVs here or add checked sounds from the library.';
  $('kitFormat').textContent=item?[(item.fmt.frames/item.fmt.rate).toFixed(2)+' s',item.fmt.channels===1?'Mono':'Stereo',
   item.fmt.bits+' bit',item.fmt.rate/1000+' kHz',bytes(item.blob.size)].join(' · '):'';
  draw($('kitWave'),item?.peaks);
  $('kitRemove').disabled=$('kitSwap').disabled=!item;
  $('kitSwap').textContent=move===null?'Move / swap':'Cancel move';
 }
 function paint(){
  for(const [i,b] of buttons.entries()){
   const item=pads[i];
   b.classList.toggle('loaded',!!item);
   b.setAttribute('aria-label','Pad '+kitNumber(i)+' '+(item?.name||'empty'));
   b.lastChild.textContent=item?.name.replace(/\.wav$/i,'')||'';
   draw(b.querySelector('canvas'),item?.peaks);
  }
  const used=pads.filter(Boolean),total=used.reduce((n,p)=>n+p.blob.size,0);
  $('kitInfo').textContent=used.length+' / 16 · '+bytes(total)+' / 64 MiB';
  $('kitCount').textContent=used.length?' · '+used.length:'';
  $('kitExample').hidden=!simulated||!!used.length;
  $('kitLocal').disabled=used.length===16;
  $('kitZip').disabled=$('kitEmpty').disabled=!used.length;
  detail()
 }
 async function play(i){
  const item=pads[i],ticket=epoch;
  if(!item)return;
  try{
   if(!context){
    context=new AudioContext();
    level=context.createGain();level.gain.value=.32;level.connect(context.destination)
   }
   if(context.state!=='running')await context.resume();
   let buffer=cache.get(item);
   if(!buffer){
    const raw=await item.blob.arrayBuffer();
    if(ticket!==epoch||pads[i]!==item)return;
    buffer=kitDecode(raw,item.fmt,(channels,frames,rate)=>context.createBuffer(channels,frames,rate));
    if(cache.size>=4)cache.delete(cache.keys().next().value);
    cache.set(item,buffer)
   }
   if(ticket!==epoch||pads[i]!==item)return;
   voices.get(i)?.stop();
   if(voices.size>=4&&!voices.has(i)){
    const first=voices.keys().next().value;voices.get(first).stop();voices.delete(first);buttons[first].classList.remove('hit')
   }
   const source=context.createBufferSource();
   source.buffer=buffer;source.connect(level);
   source.onended=()=>{if(voices.get(i)===source){voices.delete(i);buttons[i].classList.remove('hit')}};
   source.start();voices.set(i,source);buttons[i].classList.add('hit')
  }catch{if(ticket===epoch)say('Playback unavailable for this WAV. The original can still be exported.')}
 }
 function tap(i){
  if(locked())return;
  if(move!==null){
   const from=move;
   stop();[pads[from],pads[i]]=[pads[i],pads[from]];current=i;paint();
   say(i===from?'Move cancelled.':'Layout updated. The exported numbers follow the pad positions.');
   return
  }
  current=i;detail();
  say(pads[i]?tip:'Next sound starts on pad '+kitNumber(i)+'.');
  play(i)
 }
 for(let i=0;i<16;i++){
  const b=btn('Pad '+kitNumber(i),()=>tap(i));
  const line=elem('span','kitPadTop',kitNumber(i));line.append(elem('kbd','',keys[i].toUpperCase()));
  const wave=elem('canvas');wave.width=224;wave.height=56;wave.setAttribute('aria-hidden','true');
  b.replaceChildren(line,wave,elem('span','kitPadName'));
  b.style.gridRow=String(4-Math.floor(i/4));b.style.gridColumn=String(i%4+1);
  b.dataset.row=Math.floor((kitNumber(i)-1)/4);buttons.push(b);$('kitPads').append(b)
 }
 document.addEventListener('keydown',e=>{
  if($('kitPrep').hidden||locked()||e.ctrlKey||e.altKey||e.metaKey||e.repeat||
    e.target.closest('input,textarea,select')||document.querySelector('dialog[open]'))return;
  const i=keys.indexOf(e.key.toLowerCase());
  if(e.key==='Escape'){stop();say(tip)}
  else if(i>=0&&e.key.length===1){e.preventDefault();tap(i)}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 function load(rows){
  if(locked())return;
  stop();show();
  const inputs=rows.map(r=>r.local?r:{...r,source:r.path.slice(0,-1).join(' / '),kitId:'library:'+idOf(r)});
  return task('',async()=>{
   try{
    const next=await kitCollect(pads,inputs,current,readFile,(n,total,name)=>say('Reading '+n+' / '+total+' · '+name),isClosed);
    if(isClosed())return;
    current=next.findIndex(x=>x?.id===inputs[0].kitId);
    pads=next;paint();say('Added '+inputs.length+'. '+tip)
   }catch(e){if(!isClosed())say(e.message+' Kit unchanged.')}
  })
 }
 function clear(){
  stop();cache.clear();pads.fill(null);current=0;
  $('kitTitle').value='My Kit';$('kitFiles').value='';paint();
  say('Choose local WAVs or add sounds from the library. Files stay in this tab until you export.');
  if(isClosed()&&context){context.close().catch(()=>{});context=null}
 }
 function local(files){
  if(!files.length||locked())return;
  load(files.map(f=>({path:[f.name],source:'Local file',local:f,size:f.size,kitId:JSON.stringify([f.name,f.size,f.lastModified])})))
 }
 $('kitBrowse').onclick=()=>{if(!locked())back()};
 $('kitLocal').onclick=()=>{if(!locked())$('kitFiles').click()};
 $('kitFiles').onchange=e=>{local(Array.from(e.target.files));e.target.value=''};
 $('kitExample').onclick=()=>{
  if(!simulated||locked())return;
  const sounds=[['Low kick','kick',51],['Glass snare','snare',189],['Dust hat','hat',43],['Open hat','hat',12],
   ['Warm sub','bass',55],['Soft rim','snare',248],['Keys','pad',220],['Break 172','break',72]];
  load(sounds.map(([name,type,freq],i)=>{
   const blob=makeSound(type,freq,i===7?8:i>=4?3:1);
   return {path:[name+'.wav'],source:'Example kit',local:blob,size:blob.size,kitId:'demo:'+i}
  }))
 };
 $('kitStop').onclick=()=>{stop();say(tip)};
 $('kitSwap').onclick=()=>{
  if(locked())return;
  const cancel=move!==null;stop();move=cancel?null:current;detail();
  say(cancel?tip:'Tap another pad to move there or swap sounds.')
 };
 $('kitRemove').onclick=()=>{
  if(locked())return;
  stop();cache.delete(pads[current]);pads[current]=null;paint();say('Pad cleared. Original untouched.')
 };
 $('kitEmpty').onclick=()=>{if(!locked()&&confirm('Clear these pads? Your original files will stay in place.'))clear()};
 $('kitZip').onclick=()=>task('',async()=>{
  stop();
  try{
   const rows=kitPack(pads,$('kitTitle').value);
   const blob=await zipFiles(rows,r=>r.blob,(n,total)=>say('Packing '+n+' / '+total),true);
   if(!isClosed()){saveAs(blob,rows[0].path[0]+'.zip');say('Sent '+rows.length+' numbered WAVs to your browser for download.')}
  }catch(e){if(!isClosed())say(e.message)}
 });
 clear();
 return {load,clear,stop}
}
