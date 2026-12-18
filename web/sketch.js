'use strict';
// Browser-only pattern sketch. No writes, no transport or real-time commands on the instrument.
// Sum repeated samples across the loop boundary, preserving drum tails.
// Web Audio decoded every pad at the same context rate.
function renderBar(bar,bpm,buffers,rate){
 const frames=Math.round(rate*240/bpm),mix=new Float32Array(frames*2);
 for(const [i,lane] of bar.entries()){
  const clip=buffers[i],left=clip.getChannelData(0),right=clip.numberOfChannels>1?clip.getChannelData(1):left;
  for(const [step,v] of lane.entries()){
   if(!v)continue;
   let at=2*Math.round(frames*step/16);
   const amp=.38*v/127;
   for(let n=0;n<left.length;n++){
    mix[at++]+=amp*left[n];mix[at++]+=amp*right[n];
    if(at===mix.length)at=0
   }
  }
 }
 const data=new DataView(new ArrayBuffer(44+frames*4));
 const tag=(p,s)=>[...s].forEach((c,i)=>data.setUint8(p+i,c.charCodeAt(0)));
 const put=(p,n)=>data.setUint32(p,n,true);
 tag(0,'RIFF');put(4,36+frames*4);tag(8,'WAVEfmt ');put(16,16);put(20,0x20001);put(24,rate);
 put(28,rate*4);put(32,0x100004);tag(36,'data');put(40,frames*4);
 let peak=1;
 for(const sample of mix)peak=Math.max(peak,Math.abs(sample));
 for(let i=0;i<mix.length;i++)data.setInt16(44+2*i,Math.round(32767*mix[i]/peak),true);
 return new Blob([data],{type:'audio/wav'})
}
// Render a changed pad once, then reuse its audio for sequencing and WAV export.
function shapePad(src,settings,allocate){
 const {pitch,level,tone,decay,bypass}=settings;
 if(bypass||(!pitch&&level===100&&tone===100&&decay===100))return src;
 const rate=src.sampleRate,ratio=2**(pitch/12);
 const count=Math.min(Math.ceil(src.length/ratio),rate*8);
 const dest=allocate(src.numberOfChannels,count,rate);
 const cutoff=80*250**(tone/100);
 const alpha=tone===100?1:1-Math.exp(-2*Math.PI*cutoff/rate);
 const fall=decay===100?1:Math.exp(-6/(rate*(.03+4*(decay/100)**2)));
 for(let ch=0;ch<src.numberOfChannels;ch++){
  const a=src.getChannelData(ch),out=dest.getChannelData(ch);
  let y=0,amp=level/100;
  for(let i=0;i<count;i++){
   const x=i*ratio,j=Math.floor(x),s=a[j]+((a[j+1]||0)-a[j])*(x-j);
   y+=alpha*(s-y);out[i]=amp*y;amp*=fall
  }
 }
 return dest
}
function createSketch(){
 const labels=['Kick','Snare','Closed hat','Open hat'],colors=['orange','gold','green','violet'];
 const cells=[],pads=[],buffers=[],originals=[],playing=new Set();
 const defaults=()=>({pitch:0,level:100,tone:100,decay:100,bypass:false});
 const shapes=labels.map(defaults),controls=[];
 const selectedLane=()=>$('shapeLane').selectedIndex;
 let redraw;
 function applyTone(i){
  if(!originals[i])return;
  buffers[i]=shapePad(originals[i],shapes[i],(n,len,rate)=>ctx.createBuffer(n,len,rate))
 }
 function updateShape(){
  const i=selectedLane(),s=shapes[i];
  $('shapeName').textContent=labels[i];$('dry').setAttribute('aria-pressed',String(s.bypass));
  for(const [key,input,out,unit] of controls){
   input.value=s[key];out.value=s[key]+unit;input.disabled=s.bypass
  }
 }
 function focusLane(i){$('shapeLane').selectedIndex=i;updateShape()}
 for(const [key,title,min,max,unit] of [['pitch','Tune',-12,12,' st'],['decay','Decay',1,100,'%'],['tone','Tone',0,100,'%'],['level','Level',0,125,'%']]){
  const line=elem('label','',title),out=elem('output'),input=elem('input');
  input.type='range';input.min=min;input.max=max;input.setAttribute('aria-label',title);
  line.append(out,input);$('knobs').append(line);controls.push([key,input,out,unit]);
  input.oninput=()=>{
   const i=selectedLane();shapes[i][key]=+input.value;out.value=input.value+unit;
   clearTimeout(redraw);redraw=setTimeout(()=>applyTone(i),48)
  };
  input.onchange=()=>{clearTimeout(redraw);applyTone(selectedLane());if(!timer)$('listen').click()}
 }
 $('shapeLane').onchange=updateShape;
 $('listen').onclick=()=>run(()=>hit(selectedLane(),110,ctx.currentTime));
 $('dry').onclick=()=>{
  const i=selectedLane();shapes[i].bypass=!shapes[i].bypass;applyTone(i);updateShape()
 };
 $('shapeReset').onclick=()=>{
  const i=selectedLane();shapes[i]=defaults();applyTone(i);updateShape()
 };
 updateShape();
 let bar=groove('liquid'),bpm=172,ctx,out,timer,next=0,tick=0,raf,lit=-1,marks=[],version=0;
 const history=[];
 function remember(){
  history.push({bar:bar.map(row=>row.slice()),bpm});
  if(history.length>64)history.shift();
  $('revert').disabled=false
 }
 function paint(){
  $('tempo').value=bpm;
  cells.forEach((lane,i)=>lane.forEach((cell,j)=>{
   const v=bar[i][j],name=labels[i]+', step '+(j+1)+', '+(v?'velocity '+v:'off');
   cell.classList.toggle('ghost',v>0&&v<80);
   cell.setAttribute('aria-pressed',String(!!v));cell.setAttribute('aria-label',name);cell.title=name
  }))
 }
 function audio(){
  if(!ctx){
   ctx=new AudioContext();
   out=ctx.createGain();out.gain.value=.38;out.connect(ctx.destination);
   for(let i=0;i<4;i++){
    const length=Math.floor(ctx.sampleRate*[.38,.25,.09,.33][i]);
    const b=ctx.createBuffer(1,length,ctx.sampleRate),data=b.getChannelData(0);
    let prev=0;
    for(let n=0;n<length;n++){
     const t=n/ctx.sampleRate,x=Math.random()*2-1;
     const y=i===0?Math.sin(325*t+9*(1-Math.exp(-85*t))):i===1?.7*x+.35*Math.sin(1180*t):(x-prev)*.35;
     data[n]=y*Math.exp(-[14,23,75,17][i]*t);prev=x
    }
    originals[i]=b;applyTone(i)
   }
  }
  return ctx.resume()
 }
 function hit(i,v,when){
  const src=ctx.createBufferSource(),amp=ctx.createGain();
  src.buffer=buffers[i];amp.gain.value=v/127;src.connect(amp);amp.connect(out);
  src.onended=()=>{playing.delete(src);src.disconnect();amp.disconnect()};
  playing.add(src);src.start(when)
 }
 function highlight(j){
  if(lit===j)return;
  for(const lane of cells){lane[lit]?.classList.remove('now');lane[j]?.classList.add('now')}
  lit=j
 }
 function draw(){
  while(marks.length&&marks[0].when<=ctx.currentTime)highlight(marks.shift().step);
  raf=requestAnimationFrame(draw)
 }
 function schedule(){
  if(next<ctx.currentTime-.05)next=ctx.currentTime+.02;
  while(next<ctx.currentTime+.09){
   const step=tick++%16;
   bar.forEach((lane,i)=>{if(lane[step])hit(i,lane[step],next)});
   marks.push({when:next,step});next+=15/bpm
  }
 }
 function stop(){
  version++;clearInterval(timer);timer=null;cancelAnimationFrame(raf);highlight(-1);marks=[];
  for(const src of playing)src.stop();
  $('run').replaceChildren(icon('play'),'Play')
 }
 function run(fn){
  const v=version;
  try{audio().then(()=>{if(v===version)fn()}).catch(()=>notice('Audio could not start. Tap Play again.'))}
  catch{notice('This browser needs Web Audio for playback.')}
 }
 $('run').onclick=()=>{
  if(timer)return stop();
  stop();run(()=>{
   next=ctx.currentTime+.035;tick=0;schedule();timer=setInterval(schedule,25);draw();
   $('run').replaceChildren(icon('pause'),'Stop')
  })
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 for(let i=0;i<4;i++){
  const row=elem('div','lane '+colors[i]),pad=btn(labels[i],()=>{focusLane(i);run(()=>hit(i,108,ctx.currentTime))});
  pad.className='pad';pad.append(elem('small','',drumNotes[i]+' · Synth'));row.append(pad);pads.push(pad);
  const line=elem('div','steps'),lane=[];
  for(let j=0;j<16;j++){
   const b=btn(String(j+1),()=>{
    remember();const v=bar[i][j]=bar[i][j]?0:$('soft').checked?58:108;
    paint();if(v&&!timer)run(()=>hit(i,v,ctx.currentTime))
   });
   b.className='step';line.append(b);lane.push(b)
  }
  cells.push(lane);row.append(line);$('sequencer').append(row)
 }
 $('tempo').onchange=e=>{
  const n=Math.max(40,Math.min(240,Math.round(+e.target.value||bpm)));
  if(bpm!==n){remember();bpm=n}paint()
 };
 $('revert').onclick=()=>{
  if(!history.length)return;
  ({bar,bpm}=history.pop());paint();$('revert').disabled=!history.length;notice()
 };
 for(const b of document.querySelectorAll('[data-groove]'))b.onclick=()=>{
  remember();bar=groove(b.dataset.groove);paint();notice()
 };
 $('bounce').onclick=()=>run(()=>{
  const file=renderBar(bar,bpm,buffers,ctx.sampleRate);
  saveAs(file,'Maschwing-'+bpm+'.wav')
 });
 $('midiSave').onclick=()=>saveAs(new Blob([drumMidi(bar,bpm)],{type:'audio/midi'}),'Maschwing-'+bpm+'.mid');
 $('midiLoad').onclick=()=>$('localMidi').click();
 $('localMidi').onchange=async()=>{
  const file=$('localMidi').files[0];$('localMidi').value='';
  if(file)try{await load(file)}catch(e){notice(e.message)}
 };
 async function load(blob){
  if(blob.size>1048576)throw Error('Choose a MIDI file up to 1 MiB.');
  const info=readDrumMidi(await blob.arrayBuffer());
  if(ended)return;
  remember();bar=info.bar;
  const useTempo=info.bpm>=40&&info.bpm<=240;
  if(useTempo)bpm=info.bpm;
  paint();notice(info.hits+' hits · '+info.rounded+' quantized · '+info.skipped+' skipped or merged.'+(useTempo?'':' Kept current tempo.')+' Undo restores the last bar.')
 }
 async function assign(item,i,read){
  if(item.size>8*1024*1024)throw Error('Choose a short WAV up to 8 MiB.');
  await audio();
  const blob=await read(item),raw=await blob.arrayBuffer(),meta=waveData(raw);
  if(!meta||meta.duration>4||meta.channels>2||meta.rate>192000)throw Error('Choose a mono or stereo PCM WAV up to four seconds long.');
  const sound=await ctx.decodeAudioData(raw);
  if(ended)return;
  originals[i]=sound;applyTone(i);focusLane(i);pads[i].lastChild.textContent=nameOf(item);pads[i].title=nameOf(item);
  hit(i,90,ctx.currentTime)
 }
 function clear(){
  stop();clearTimeout(redraw);originals.length=0;buffers.length=0;history.length=0;
  for(const pad of pads)pad.lastChild.textContent=pad.title='';
  if(ctx)ctx.close()
 }
 paint();return {assign,load,stop,clear}
}
