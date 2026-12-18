'use strict';
// A legal walk from the solved board. Replay it backwards to restore the photo.
function tileWalk(length,seed){
 const order=Array.from({length:16},(_,i)=>i),states=[order.slice()],moves=[];
 let hole=15,last=-1;
 for(let n=0;n<length;n++){
  const options=[hole-4,hole+4,hole-1,hole+1].filter(i=>i>=0&&i<16&&i!==last&&
   (Math.abs(hole-i)===4||Math.floor(hole/4)===Math.floor(i/4)));
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const next=options[Math.floor(seed/4294967296*options.length)];
  moves.push(next);order[hole]=order[next];order[next]=15;
  states.push(order.slice());last=hole;hole=next
 }
 return {states,moves}
}
function tileScene(g){
 const sky=g.createLinearGradient(0,0,0,272);
 ['#18234a','#695b9d','#ff9264','#fed998'].forEach((c,i)=>sky.addColorStop(i/3,c));
 g.fillStyle=sky;g.fillRect(0,0,960,272);
 for(let n=1;n<145;n++){
  g.fillStyle='rgba(255,255,235,.66)';g.fillRect(n*379%960,n*n*31%123,1.5,1.5)
 }
 g.fillStyle='#ffebbc';g.beginPath();g.arc(674,124,68,0,Math.PI*2);g.fill();
 for(let i=0;i<10;i++){
  g.beginPath();g.moveTo(0,272);
  for(let x=0;x<=960;x++){
   const y=146+i*13+Math.cos(x/83+1.1*i)*29+14*Math.sin(x/36+i*.78)+4*Math.sin(x/9+i);
   g.lineTo(x,y)
  }
  g.lineTo(960,272);g.fillStyle='hsl('+(262-6*i)+' 38% '+(53-4.5*i)+'%)';g.fill();
  g.lineWidth=1;g.strokeStyle='rgba(255,200,160,.36)';g.stroke()
 }
}
function tileCrop(width,height,zoom,x,y){
 const scale=Math.max(960/width,272/height)*zoom/100;
 const w=Math.max(960,width*scale),h=Math.max(272,height*scale);
 return [(960-w)*x/100,(272-h)*y/100,w,h]
}
// Each lane returns to the same photograph. Stagger the starts, then wrap
// complete tiles at the outer edges rather than stretching the image.
function tileLane(t,lane,lanes,span){
 const f=Math.max(0,Math.min(1,(t-1-2*lane/(lanes-1))/10));
 return Math.round(span*f*f*(3-2*f))*(lane%2?-1:1)
}
function tileFlow(g,source,t){
 const vertical=Math.floor(t/14)%2,phase=t%14;
 if(phase<=1||phase>=13){g.drawImage(source,0,0);return}
 const span=vertical?272:960,lanes=vertical?8:4;
 for(let lane=0;lane<lanes;lane++){
  const shift=tileLane(phase,lane,lanes,span);
  for(let col=0;col<(vertical?4:8);col++){
   const x=(vertical?lane:col)*120,y=(vertical?col:lane)*68;
   const d=((vertical?y:x)+shift+span)%span;
   g.drawImage(source,x+1,y+1,118,66,(vertical?x:d)+1,(vertical?d:y)+1,118,66);
   if(d+(vertical?68:120)>span)
    g.drawImage(source,x+1,y+1,118,66,(vertical?x:d-span)+1,(vertical?d-span:y)+1,118,66)
  }
 }
}
// A single timeline drives the puzzle and its light. No retained frame buffers.
function tileStep(walk,t){
 const length=walk.moves.length,step=Math.floor(t),forward=step<length;
 const k=forward?step:2*length-step;
 const state=walk.states[k],dest=state.indexOf(15);
 const start=walk.states[k+(forward?1:-1)].indexOf(15);
 const f=Math.min(1,(t-step)*1.15);
 return {state,start,dest,f:f*f*(3-2*f)}
}
function tileWake(g,source,offset,start,dest,tile,f,look){
 const dx=dest%4-start%4,dy=(dest>>2)-(start>>2);
 const w=dx?120:68,h=dx?68:120;
 const s=offset+start%4*120,r=(start>>2)*68;
 const x=s+60+dx*(f-.5)*w,y=r+34+dy*(f-.5)*w;
 // Point the local x-axis in the direction of travel. The light only
 // occupies the space vacated by the moving tile.
 g.save();
 g.globalAlpha=.25*(1-f);
 g.drawImage(source,offset+tile%4*120+1,(tile>>2)*68+1,118,66,s+1,r+1,118,66);
 g.translate(x,y);g.rotate(Math.atan2(dy,dx));
 g.beginPath();g.rect(-f*w,-h/2,f*w+1,h);g.clip();
 g.globalCompositeOperation='lighter';
 const glow=g.createLinearGradient(-w,0,0,0);
 glow.addColorStop(0,'#15112a00');glow.addColorStop(.55,'#623cee60');glow.addColorStop(1,'#00d6ffb0');
 g.globalAlpha=Math.sin(Math.PI*f)*.63;
 g.fillStyle=glow;g.fillRect(-w,-h/2,w,h);
 if(look==='trails'){
  for(let i=0;i<9;i++){
   const len=w*f*(.45+.55*((i*7+tile)%9)/8),v=h*(i-4)/10;
   const line=g.createLinearGradient(-len,0,0,0);
   line.addColorStop(0,'#30206e00');line.addColorStop(.65,i%3?'#00b2ee':'#ff588b');line.addColorStop(1,'#e0ffff');
   g.fillStyle=line;g.globalAlpha=.82*Math.sin(Math.PI*f);
   g.fillRect(-len,v,len,i%3===1?2:1)
  }
 }else{
  for(let i=0;i<19;i++){
   const u=((i*17+tile)%23)/23,v=((i*7+tile)%19)/19-.5;
   const life=Math.sin(Math.PI*f)*Math.sin(Math.PI*((u+f)%1))**2;
   tileStar(g,-(3+f*w*u),v*h*(.7+.3*f),1+life*7,life,i)
  }
 }
 g.restore()
}
function tileStar(g,x,y,size,alpha,i){
 g.globalAlpha=alpha;g.fillStyle=['#ffaf62','#78faff','#ff93dc','#fff4c2'][i%4];
 g.beginPath();g.moveTo(x-size,y);g.lineTo(x-size*.15,y-size*.15);
 g.lineTo(x,y-size*1.45);g.lineTo(x+size*.15,y-size*.15);
 g.lineTo(x+size,y);g.lineTo(x+size*.15,y+size*.15);
 g.lineTo(x,y+size*1.45);g.lineTo(x-size*.15,y+size*.15);g.closePath();g.fill()
}
function tileGleam(g,progress){
 const x=progress*1300-170;
 g.save();g.globalCompositeOperation='lighter';
 const light=g.createLinearGradient(x-56,0,x+120,62);
 light.addColorStop(0,'#7358ed00');light.addColorStop(.46,'#75dafe33');
 light.addColorStop(.5,'#fff7cd45');light.addColorStop(.63,'#ffad6e22');light.addColorStop(1,'#ff895500');
 g.fillStyle=light;g.fillRect(0,0,960,272);
 for(let i=0;i<48;i++){
  const a=(i*283+32)%960,b=(i*103+43)%272;
  const u=Math.max(0,1-Math.abs(a+.35*b-x-39)/90);
  if(u)tileStar(g,a,b,u*(5+i%8),u*u,i)
 }
 g.restore()
}
// Browser swatches approximate the indexed pad colors. Sample the image only
// when its framing changes. The local Lua builder uses this same frame model.
const driftColors=['#ff493c','#ff7627','#ff9e46','#ffd052','#fff533','#a0f02c','#46e66c','#23edaf','#2ddfff','#42b7ff','#618aff','#7d6aff','#a563ff','#dd65ff','#fd62c7','#ff5284','#fffbed'];
function tileHue(r,g,b){
 const hi=Math.max(r,g,b),d=hi-Math.min(r,g,b);
 if(d<10||d<hi*.18)return 16;
 const h=((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360;
 return [10,24,36,50,67,100,144,171,193,211,232,255,277,299,324,348,360].findIndex(v=>h<v)%16
}
function tilePalette(samples){
 const map=[];
 for(let j=0;j<4;j++)for(let i=0;i<8;i++){
  const counts=new Float32Array(17);
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
   const k=4*((j*8+y)*64+i*8+x),r=samples[k],g=samples[k+1],b=samples[k+2];
   const hi=Math.max(r,g,b),sat=hi-Math.min(r,g,b);
   counts[tileHue(r,g,b)]+=1+sat*sat+hi*hi*.1
  }
  map.push(counts.indexOf(Math.max(...counts)))
 }
 return map
}
// 16 pads in hardware order, groups A-H, then eight white screen keys.
// Pack level in the upper bits and palette index in the low five bits.
function driftFrame(colors,walks,time,flow=false,rainbow=false){
 const len=walks[0].moves.length,t=time%(2*len+6)-3,hold=t<0||t>=len*2;
 const tiles=colors.slice(),lights=Array(32).fill(0);
 const sweep=flow?time%14/14*8:hold?(t<0?t+6:t-2*len)/6*8:time%8;
 const cell=(side,index)=>(index>>2)*8+side*4+index%4;
 function hit(col,row,c,level){
  const p=(3-row)*4+(col>>1);
  if(level>=lights[p]>>5)lights[p]=level*32+c;
  if(level>lights[16+col]>>5)lights[16+col]=level*32+c;
  lights[24+col]=Math.max(lights[24+col],level*32+16)
 }
 if(flow){
  const vertical=Math.floor(time/14)%2;
  for(let i=0;i<32;i++){
   const col=i%8,row=i>>3,lane=vertical?col:row;
   const offset=tileLane(time%14,lane,vertical?8:4,vertical?272:960);
   const x=vertical?col:(col+8+Math.round(offset/120))%8;
   const y=vertical?(row+4+Math.round(offset/68))%4:row;
   tiles[y*8+x]=colors[i]
  }
 }else if(!hold){
  for(let s=0;s<2;s++){
   const {state,start,dest,f}=tileStep(walks[s],t);
   for(let i=0;i<16;i++)tiles[cell(s,i)]=state[i]===15?-1:colors[cell(s,state[i])];
   const a=cell(s,start),b=cell(s,dest),color=tiles[a];
   if(f>=.5){tiles[b]=color;tiles[a]=-1}
   hit(a%8,a>>3,color,f<.5?3:2);hit(b%8,b>>3,color,f<.5?2:3)
  }
 }
 for(let col=0;col<8;col++){
  const lit=col===Math.floor(sweep),row=Math.floor(time+col/2)%4;
  const c=tiles[row*8+col];
  if(c>=0)hit(col,row,c,lit?3:1);
  if(!lights[16+col])lights[16+col]=32+colors[col];
  if(!lights[24+col])lights[24+col]=48;
  if(lit)lights[24+col]=112
 }
 for(let i=0;i<16;i++)if(!lights[i]){
  const a=(3-(i>>2))*8+(i%4)*2;
  lights[i]=32+(tiles[a]<0?tiles[a+1]:tiles[a])
 }
 if(rainbow){
  // Eight trips around the palette, including the solved holds.
  const hue=Math.floor(time*128/(len*2+6));
  for(let i=0;i<24;i++){
   const row=i<16?3-(i>>2):0,col=i<16?(i%4)*2:i-16;
   const level=lights[i]>>5;
   lights[i]=32*Math.max(2,level)+((col*2+row*2-hue)&15)
  }
 }
 return lights
}
function tileLighting(source){
 const sampler=document.createElement('canvas');sampler.width=64;sampler.height=32;
 const ctx=sampler.getContext('2d',{willReadFrequently:true});
 const nodes=[],toggle=$('tileLights');
 let enabled=true,colors,previous=[],last=-1;
 const palette=$('tilePalette');
 function lamp(root,id,label){
  const light=document.createElement('i');light.textContent=label;root.append(light);nodes[id]=light
 }
 for(let i=0;i<16;i++){const p=i^12;lamp($('tilePads'),p,p+1)}
 for(let i=0;i<8;i++){lamp($('tileGroups'),16+i,'ABCDEFGH'[i]);lamp($('tileTop'),24+i,'')}
 return {
  change(){colors=null;last=-1},
  toggle(){enabled=!enabled;palette.disabled=!enabled;toggle.setAttribute('aria-pressed',String(enabled));$('tileStage').classList.toggle('unlit',!enabled);last=-1},
  render(walks,time,flow){
   if(!enabled)return;
   const frame=Math.floor(time*6);
   if(frame===last)return;
   last=frame;
   if(!colors){ctx.drawImage(source,0,0,64,32);colors=tilePalette(ctx.getImageData(0,0,64,32).data)}
   const next=driftFrame(colors,walks,time,flow,palette.value==='rainbow');
   next.forEach((value,i)=>{
    if(previous[i]===value)return;
    const color=driftColors[value&31],level=value>>5,style=nodes[i].style;
    style.setProperty('--lamp',color+['00','64','b8','ff'][level]);
    style.setProperty('--halo',color+['00','00','32','9a'][level])
   });
   previous=next
  }
 }
}
function driftPreset(value){
 if(!value||Object.keys(value).sort().join(',')!=='lighting,motion,scene,speed,version'||value.version!==1||
    !['soccer','lake'].includes(value.scene)||!['classic','trails','dazzle','flow'].includes(value.motion)||
    !['slow','glide','quick'].includes(value.speed)||!['rainbow','photo','off'].includes(value.lighting))
   throw Error('Choose a Tile Drift preset for one of the two included scenes.');
 return value
}
function tileStudio(){
 const canvas=$('tiles'),view=canvas.getContext('2d'),source=document.createElement('canvas');
 source.width=960;source.height=272;
 const orig=source.getContext('2d',{alpha:false}),length=28;
 const lighting=tileLighting(source);
 $('tileLights').onclick=()=>{lighting.toggle();paint();describe()};
 $('tilePalette').onchange=()=>{lighting.change();paint();describe()};
 let lastDraw=0,walks,elapsed=0,start=0,raf,active=false,version=0,look='trails';
 function pattern(){
  lighting.change();
  const seed=Math.floor(Math.random()*4294967296);
  walks=[tileWalk(length,seed),tileWalk(length,seed^0x15787967)]
 }
 function paint(){
  const time=elapsed/Number($('pace').value),phase=time%(length*2+6);
  view.fillStyle='#090b11';view.fillRect(0,0,960,272);
  const t=phase-3;
  if(look==='flow')tileFlow(view,source,time);
  else if(t<0||t>=length*2){
   view.drawImage(source,0,0);
   if(look==='dazzle'&&elapsed>0)tileGleam(view,(t<0?t+6:t-length*2)/6)
  }else for(let side=0;side<2;side++){
   const offset=side*480,{state:from,start,dest,f}=tileStep(walks[side],t);
   if(look!=='classic'&&f>0&&f<1)tileWake(view,source,offset,start,dest,from[start],f,look);
   for(let i=0;i<16;i++){
    const tile=from[i];if(tile===15)continue;
    const j=i===start?dest:i;
    const x=Math.round(offset+(i%4+(j%4-i%4)*f)*120),y=Math.round(((i>>2)+((j>>2)-(i>>2))*f)*68);
    view.drawImage(source,offset+tile%4*120+1,(tile>>2)*68+1,118,66,x+1,y+1,118,66)
    if(look==='dazzle'&&i===start&&f>0&&f<1){
     view.save();view.beginPath();view.rect(x+1,y+1,118,66);view.clip();
     view.globalCompositeOperation='lighter';
     const band=view.createLinearGradient(x+192*f-64,y,x+192*f-16,y+16);
     band.addColorStop(0,'#ffd7fa00');band.addColorStop(.5,'#fff1a761');band.addColorStop(1,'#63dafa00');
     view.fillStyle=band;view.fillRect(x,y,120,68);view.restore()
    }
   }
  }
  view.fillStyle='#080a0f';view.fillRect(478,0,4,272)
  lighting.render(walks,time,look==='flow')
 }
 function loop(now){
  if(!active)return;
  elapsed+=Math.max(0,Math.min(90,now-start));start=now;
  if(now-lastDraw>=33){paint();lastDraw=now}
  raf=requestAnimationFrame(loop)
 }
 function pause(){
  active=false;cancelAnimationFrame(raf);$('tilePlay').replaceChildren(icon('play'),'Play')
 }
 function play(){
  if(active||document.hidden||$('utility').hidden)return;
  active=true;start=performance.now();$('tilePlay').replaceChildren(icon('pause'),'Pause');raf=requestAnimationFrame(loop)
 }
 let photo=null;
 const examples=[$('tileLake'),$('tileMatch')];
 const speeds={slow:'1300',glide:'620',quick:'280'};
 function preset(){
  const chosen=examples.findIndex(b=>b?.getAttribute('aria-pressed')==='true');
  if(chosen<0)return null;
  return driftPreset({version:1,scene:chosen?'soccer':'lake',motion:look,
   speed:Object.keys(speeds).find(name=>speeds[name]===$('pace').value),
   lighting:$('tilePalette').disabled?'off':$('tilePalette').value})
 }
 let remote=null,current=null,prior=null,working=false,unlocked=false;
 const label=p=>p?[p.scene==='soccer'?'Under the Lights':'Afterglow',p.motion,p.speed,
  p.lighting==='off'?'lights off':p.lighting==='photo'?'photo colors':'rainbow'].join(' · '):'';
 const message=(msg,error=false)=>{
  $('driftMessage').textContent=msg;$('driftMessage').dataset.error=String(error)
 };
 async function showPreset(p){
  const v=version,index=p.scene==='lake'?0:1;
  await example(index);
  if(ended||v+1!==version||examples[index].getAttribute('aria-pressed')!=='true')return false;
  $('pace').value=speeds[p.speed];$('pace').onchange();
  if($('tilePalette').disabled!==(p.lighting==='off'))lighting.toggle();
  if(p.lighting!=='off')$('tilePalette').value=p.lighting;
  walks=[tileWalk(length,712),tileWalk(length,3501)];
  [...looks].find(b=>b.dataset.look===p.motion).click();
  elapsed=0;lighting.change();paint();describe();return true
 }
 async function exchange(action){
  if(!remote||working||ended)return;
  const read=action==='read',undo=action==='undo',p=undo?prior:preset(),pin=paired?'':$('driftPin').value;
  if(!read&&(!current||!p))return;
  if(!paired&&!read&&!/^[0-9]{6}$/.test(pin)){
   message('Enter the six digits shown in the launcher.',true);$('driftPin').focus();return
  }
  working=true;describe();message(read?'Reading saved settings…':'Saving and checking…');
  try{
   const next=await remote(read?{}:{preset:p,revision:current.revision,...(paired?{}:{pin})});
   if(ended)return;
   const saved=driftPreset(next.preset);
   if(!/^[0-9a-f]{16}$/.test(next.revision)||(!read&&label(saved)!==label(p)))throw Error('Readback failed. Choose Read saved.');
   if(!read){prior=undo?null:current.preset;unlocked=true}
   else if(next.revision!==current?.revision)prior=null;
   current=next;
   if(read||undo)await showPreset(saved);
   if(!ended)message(read?'Preview a change, then apply it. Only Tile Drift settings can be saved.':
    (undo?'Restored. ':'Saved and verified. ')+($('driftRemote').dataset.test?'Simulation only.':'Wake the screensaver and start it again.'))
  }catch(e){
   if(ended)return;
   if(!paired&&e.status===403){unlocked=false;$('driftPin').value=''}
   if(![403,429].includes(e.status)){current=null;prior=null}
   message(e.message,true)
  }finally{working=false;if(!ended)describe()}
 }
 function connect(send){
  if(remote)return;
  remote=send;$('driftRemote').hidden=false;
  $('driftTitle').textContent=$('driftRemote').dataset.test?'Offline demo':'Wi-Fi settings';
  $('driftApply').onclick=()=>exchange('apply');
  $('driftRevert').onclick=()=>exchange('undo');
  $('driftSync').onclick=()=>exchange('read');
  if(!paired)$('driftPin').onkeydown=e=>{if(e.key==='Enter'&&!$('driftApply').disabled)exchange('apply')};
  describe()
 }
 function describe(){
  if(remote&&!ended){
   const next=preset();
   $('driftCurrent').textContent=label(current?.preset)||'Read saved settings to begin';
   $('driftNext').textContent=label(next)||'Preview only. Choose Under the Lights or Afterglow to apply.';
   $('driftApply').disabled=working||!current||!next||label(next)===label(current.preset);
   if(!paired)$('driftGate').hidden=unlocked;
   $('driftSync').disabled=working;
   $('driftRevert').hidden=!prior;$('driftRevert').disabled=working;
  }
  if(!$('driftSave'))return;
  const p=preset(),summary=$('driftSummary');
  $('driftSave').disabled=!p;summary.dataset.blocked=String(!p);
  summary.textContent=p?[p.scene==='soccer'?'Under the Lights':'Afterglow',p.motion,p.speed,
   p.lighting==='off'?'lights off':p.lighting==='photo'?'photo colors':'rainbow'].join(' · '):
   'Personal photos and the drawn landscape are preview only. Pick Afterglow or Under the Lights to save a device preset.'
 }
 function release(){
  photo?.close();photo=null;$('tileFrame').hidden=true;
  for(const button of examples)button?.removeAttribute('aria-pressed')
  describe()
 }
 function frame(){
  if(!photo)return;
  pause();elapsed=0;
  const rect=tileCrop(photo.width,photo.height,+$('tileZoom').value,+$('tileX').value,+$('tileY').value);
  $('tileX').disabled=rect[2]<961;$('tileY').disabled=rect[3]<273;
  orig.fillStyle='#08090b';orig.fillRect(0,0,960,272);
  orig.imageSmoothingQuality='high';orig.drawImage(photo,...rect);lighting.change();paint()
 }
 function center(){
  $('tileZoom').value='100';$('tileX').value=$('tileY').value='50';frame()
 }
 for(const id of ['tileX','tileY','tileZoom'])$(id).oninput=frame;
 $('tileCenter').onclick=center;
 function reset(){
  version++;release();pattern();elapsed=0;tileScene(orig);paint();notice()
 }
 async function example(index){
  const v=++version;
  const image=new Image();
  try{
   image.src=driftArt[index];await image.decode();
   if(ended||v!==version)return;
   release();pattern();elapsed=0;orig.drawImage(image,0,0,960,272);paint();notice();
   examples[index].setAttribute('aria-pressed','true');describe();
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play()
  }catch{if(!ended&&v===version)notice('Could not load this example. Try another image.')}
 }
 examples.forEach((button,index)=>{if(button)button.onclick=()=>example(index)});
 $('tilePlay').onclick=()=>active?pause():play();
 const captions={classic:'Two 15-tile puzzles shuffle, then solve themselves.',
  flow:'Rows glide past each other, then columns take a turn.',
  trails:'Moving tiles leave ribbons of light behind them.',
  dazzle:'Sparks follow each slide. A glint crosses the photo when it comes back together.'};
 const looks=$('tileLooks').querySelectorAll('button');
 for(const button of looks)button.onclick=()=>{
  const previous=look;look=button.dataset.look;
  for(const b of looks)b.setAttribute('aria-pressed',String(b===button));
  $('tileCaption').textContent=captions[look];
  $('reshuffle').replaceChildren(icon('refresh'),look==='flow'?'Restart':'Shuffle');
  if(active&&(previous==='flow'||look==='flow'||elapsed===0))elapsed=Number($('pace').value)*3;
  lighting.change();paint();describe()
 };
 $('reshuffle').onclick=()=>{if(look!=='flow')pattern();elapsed=Number($('pace').value)*(look==='flow'?1:3);paint();play()};
 $('landscape').onclick=reset;
 let interval=Number($('pace').value);
 $('pace').onchange=()=>{elapsed*=Number($('pace').value)/interval;interval=Number($('pace').value);paint();describe()};
 if($('driftSave')){
  $('driftSave').onclick=()=>{
   const value=preset();if(!value)return;
   saveAs(new Blob([JSON.stringify(value)],{type:'application/json'}),'Tile-Drift-'+value.scene+'-'+value.motion+'.json');
   notice('Preset saved on this computer. Open it here to try the same look again.')
  };
  $('driftLoad').onclick=()=>$('driftFile').click();
  $('driftFile').onchange=async()=>{
   const file=$('driftFile').files[0];$('driftFile').value='';if(!file)return;
   const v=version;
   try{
    if(file.size>512)throw Error();
    const p=driftPreset(JSON.parse(await file.text()));
    if(ended||v!==version)return;
    if(await showPreset(p))notice('Preset opened in this tab.')
   }catch{if(!ended)notice('Choose a valid Tile Drift preset JSON file.')}
  }
 }
 $('photoButton').onclick=()=>$('photo').click();
 $('photo').onchange=async()=>{
  const file=$('photo').files[0];$('photo').value='';if(!file)return;
  const v=++version;
  let image;
  try{
   if(!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>12*1024*1024)throw Error();
   image=await createImageBitmap(file);
   if(v!==version||ended)return;
   if(image.width*image.height>50000000)throw Error();
   const scale=Math.min(1,2400/image.width,1800/image.height);
   if(scale<1){
    const small=await createImageBitmap(image,{resizeWidth:Math.max(1,Math.round(image.width*scale)),resizeHeight:Math.max(1,Math.round(image.height*scale)),resizeQuality:'high'});
    image.close();image=small
   }
   if(v!==version||ended)return;
   release();photo=image;image=null;$('tileFrame').hidden=false;center();
   notice('Adjust the crop, then press Play. Restore landscape clears the photo.')
  }catch{if(!ended&&v===version)notice('Use a JPEG, PNG or WebP up to 12 MiB and 50 megapixels.')}
  finally{image?.close()}
 };
 $('tileSave').onclick=()=>task('Preparing display images…',async()=>{
  const blobs=[];
  const config={version:1,layout:'two 480x272 displays',columns:4,rows:4,empty:15,
   stepMs:Number($('pace').value),holdSteps:6,slides:walks.map(w=>w.moves),returnPath:'reverse the slides'};
  const sideCanvas=document.createElement('canvas');sideCanvas.width=480;sideCanvas.height=272;
  const c=sideCanvas.getContext('2d');
  const work=[];
  for(let s=0;s<2;s++){
   c.drawImage(source,s*480,0,480,272,0,0,480,272);
   work.push(new Promise(resolve=>sideCanvas.toBlob(resolve,'image/png')))
  }
  blobs.push(...await Promise.all(work),new Blob([JSON.stringify(config,null,2)]));
  if(ended)return;
  const items=blobs.map((blob,i)=>({path:[['Left.png','Right.png','Moves.json'][i]],size:blob.size,blob}));
  const zip=await zipFiles(items,r=>r.blob,()=>{});
  if(!ended){saveAs(zip,'Maschwing-Tile-Drift.zip');notice('Two PNGs and a motion plan saved for development. No installer or executable code.')}
 });
 $('tileFull').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await $('tileStage').requestFullscreen()}
  catch{notice('Full screen unavailable in this browser.')}
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
 return {pause,connect,enter(){
  if(remote&&!current){if(!walks)reset();exchange('read');return}
  if(!walks){
   reset();
   if(examples[0]&&typeof driftArt!=='undefined'){example(0);return}
  }
  paint();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play()
 },clear(){pause();version++;remote=current=prior=null;if(!paired)$('driftPin').value='';release();orig.clearRect(0,0,960,272);view.clearRect(0,0,960,272)}}
}
