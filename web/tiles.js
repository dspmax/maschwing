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
function tileStudio(){
 const canvas=$('tiles'),view=canvas.getContext('2d'),source=document.createElement('canvas');
 source.width=960;source.height=272;
 const orig=source.getContext('2d',{alpha:false}),length=28;
 let lastDraw=0,walks,elapsed=0,start=0,raf,active=false,version=0;
 function pattern(){
  const seed=Math.floor(Math.random()*4294967296);
  walks=[tileWalk(length,seed),tileWalk(length,seed^0x15787967)]
 }
 function paint(){
  const phase=(elapsed/Number($('pace').value))%(length*2+6);
  view.fillStyle='#090b11';view.fillRect(0,0,960,272);
  const t=phase-3;
  for(let side=0;side<2;side++){
   const offset=side*480;
   if(t<0||t>=length*2){view.drawImage(source,offset,0,480,272,offset,0,480,272);continue}
   const u=length-Math.abs(t-length),a=Math.floor(u),b=Math.min(length,a+1);
   const from=walks[side].states[a],to=walks[side].states[b];
   let f=Math.min(1,(u-a)*1.15);f=f*f*(3-2*f);
   for(let i=0;i<16;i++){
    const tile=from[i];if(tile===15)continue;
    const j=to.indexOf(tile);
    const x=Math.round(offset+(i%4+(j%4-i%4)*f)*120),y=Math.round(((i>>2)+((j>>2)-(i>>2))*f)*68);
    view.drawImage(source,offset+tile%4*120+1,(tile>>2)*68+1,118,66,x+1,y+1,118,66)
   }
  }
  view.fillStyle='#080a0f';view.fillRect(478,0,4,272)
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
 function reset(){
  version++;pattern();elapsed=0;tileScene(orig);paint();notice()
 }
 $('tilePlay').onclick=()=>active?pause():play();
 $('reshuffle').onclick=()=>{pattern();elapsed=Number($('pace').value)*3;paint();play()};
 $('landscape').onclick=reset;
 let interval=Number($('pace').value);
 $('pace').onchange=()=>{elapsed*=Number($('pace').value)/interval;interval=Number($('pace').value);paint()};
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
   const k=Math.max(960/image.width,272/image.height),w=image.width*k,h=image.height*k;
   orig.fillStyle='#08090b';orig.fillRect(0,0,960,272);
   orig.drawImage(image,(960-w)/2,(272-h)/2,w,h);
   elapsed=0;paint();notice('Photo loaded in this tab only. Restore landscape to clear it.')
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
  try{if(document.fullscreenElement)await document.exitFullscreen();else await canvas.requestFullscreen()}
  catch{notice('Full screen unavailable in this browser.')}
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
 return {pause,enter(){if(!walks)reset();paint();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play()},clear(){pause();version++;orig.clearRect(0,0,960,272);view.clearRect(0,0,960,272)}}
}
