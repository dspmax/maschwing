'use strict';
// Deterministic synthetic samples for offline development. No networking.
function makeSound(type,frequency,beats){
 const rate=44100,beat=60/172,n=Math.round(rate*beats*beat),buffer=new ArrayBuffer(44+2*n),v=new DataView(buffer);
 const chars=(at,str)=>[...str].forEach((s,i)=>v.setUint8(at+i,s.charCodeAt(0)));
 const u=(p,x)=>v.setUint32(p,x,true),w=(p,x)=>v.setUint16(p,x,true);
 chars(0,'RIFF');u(4,36+n*2);chars(8,'WAVEfmt ');u(16,16);w(20,1);w(22,1);u(24,rate);u(28,rate*2);w(32,2);w(34,16);chars(36,'data');u(40,2*n);
 let seed=frequency,previous=0;
 const sin=Math.sin,exp=Math.exp,tau=Math.PI*2;
 for(let i=0;i<n;i++){
  const t=i/rate,step=Math.floor(4*t/beat),s=step%16,x=t-step*beat/4;
  const noise=(seed=seed*16807%2147483647)/1073741824-1,hp=(noise-previous)/2;previous=noise;
  const kick=z=>sin(tau*frequency*z+10*(1-exp(-90*z)))*exp(-16*z);
  const snare=z=>(.56*noise+.4*sin(tau*183*z))*exp(-20*z);
  let a;
  if(type==='break'){
   const k=(t%(4*beat)),q=k%beat;
   a=.76*kick(k)+.64*kick(Math.max(0,k-2.5*beat))+.85*snare(t%(2*beat)>=beat?q:1);
   a+=hp*(s%2?.16:.34)*exp(-(s===6?26:70)*x);
   if([3,7,13,15].includes(s))a+=snare(x)*.23;
   if(step>=28&&s%2===0)a+=snare(x)*.46
  }else if(type==='kick')a=kick(t);
  else if(type==='hat')a=hp*exp(-frequency*t);
  else if(type==='snare')a=snare(t);
  else if(type==='pad')a=[1,1.2,1.5,1.8].reduce((z,m)=>z+sin(tau*frequency*m*t+.35*sin(t*m*6)),0)*.25*Math.min(t*4,1)*exp(-t*.5);
  else a=(sin(tau*frequency*t)+.23*sin(2*tau*frequency*t+3*exp(-4*t)))*.75*exp(-t*3);
  w(44+2*i,Math.max(-1,Math.min(1,a))*23800*Math.min(1,(n-i)/300))
 }
 return new Blob([buffer],{type:'audio/wav'})
}
function demoCard(){
 const files=new Map(),stamp=1765872000;
 const add=(name,blob)=>files.set(name,{blob,modified:stamp-files.size*59000});
 for(const [name,type,hz,beats] of [
  ['01  Nightfall Break 172','break',54,8],['02  Low Kick','kick',52,2],['03  Glass Snare','snare',177,2],
  ['04  Air Hat','hat',32,1],['05  Warm Sub F','bass',44,4],['06  Rhodes Mist','pad',220,8],
  ['07  Distant Keys','pad',147,12],['08  Liquid Break 172','break',72,8],
  ['09  Soft Rim','snare',212,1],['10  Midnight Bass','bass',65,5],['11  Velvet Kick','kick',43,2],
  ['12  Short Hat','hat',62,1]
 ])add('Night Drive/'+name+'.wav',makeSound(type,hz,beats));
 add('Drums/One Shots/Deep Kick.wav',makeSound('kick',49,2));
 add('Drums/One Shots/Tight Snare.wav',makeSound('snare',194,1));
 add('Drums/Breaks/Half Light.wav',makeSound('break',60,8));
 add('Synths/Minor Nine.wav',makeSound('pad',196,10));
 add('Synths/Bell E.wav',makeSound('bell',329,4));
 add('MIDI/Two Steps.mid',new Blob([Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,12,0,144,36,100,96,128,36,0,0,255,47,0])]));
 // Synthetic file entries for exercising the organizer. No instrument content.
 for(const path of ['Projects/Night Drive/Night Drive.mxprj','Projects/Live/Night Drive.mxprj',
   'Projects/Archive/Glass.mprj','Projects/Live/Glass VIP.mxprj','Projects/Sketches/First Snow.mxprj',
   'User Content/Massive/Glacier.nksf','User Content/Massive/Low Orbit.nksf','User Content/Monark/Low Orbit.nksf',
   'User Content/FX/Afterglow.nksfx','User Content/Groups/Ghost Notes.mxgrp','User Content/Sounds/Sub A.mxsnd',
   'User Content/Sounds/Sub B.mxsnd','User Content/FX/Tape.mxfx']){
  add(path,new Blob(['Maschwing demo placeholder only: '+path]))
 }
 add('Projects/Night Drive/Samples/Half Light.wav',makeSound('break',60,8));
 return async(op,path=[],q='',file)=>{
  if(op==='list'&&file?.scan){
   const rows=[];
   for(const [key,{blob,modified}] of files){
    const r={path:key.split('/'),dir:false,size:blob.size,modified};
    if(['Project','Preset'].includes(kind(r)))rows.push(r)
   }
   return {rows,cursor:null,partial:false,visited:files.size}
  }
  if(op==='file'){const f=files.get(path.join('/'));if(!f)throw Error('File missing.');return f.blob}
  if(op==='upload'){
   const target='Imports/'+file.name;
   if([...files.keys()].some(k=>k.toLowerCase()===target.toLowerCase()))throw Error('That name already exists.');
   files.set(target,{blob:file,modified:Date.now()/1000});return
  }
  const rows=[],seen=new Set(),prefix=path.length?path.join('/')+'/':'';
  for(const [name,{blob,modified}] of files){
   if(!name.startsWith(prefix))continue;
   const parts=name.split('/');
   for(let i=path.length;i<parts.length;i++){
    const p=parts.slice(0,i+1),id=p.join('/'),dir=i<parts.length-1;
    if(!seen.has(id)&&parts[i].toLowerCase().includes(q.toLowerCase())){
     rows.push({path:p,dir,size:dir?0:blob.size,modified});seen.add(id)
    }
    if(!q)break
   }
  }
  return {rows,mirror:true,upload:true,partial:false,total:128*2**30,free:79.4*2**30}
 }
}
function demoFrame(canvas,title,tick){
 const g=canvas.getContext('2d');
 function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
 function label(x,y,s,color='#d6d6d9',size=13){g.fillStyle=color;g.font='600 '+size+'px monospace';g.fillText(s,x,y)}
 rect(0,0,960,272,'#111319');
 for(let i=0;i<2;i++){
  const x=i*480;rect(x,0,480,32,'#27292d');
  label(x+16,21,i?'PATTERN 01':'SAMPLE',i?'#85ddc2':'#ff9d59');label(x+345,21,'SIMULATION','#aaacb3');
 }
 label(16,64,(title||'Nightfall Break 172').slice(0,35),'white',19);
 for(let i=0;i<148;i++){
  const h=5+Math.sin(i*8)**2*26+32*Math.exp(-(i%18)*.23);
  rect(17+3*i,142-h,2,h*2,'#ff9c56')
 }
 rect(17+(tick%16)*27,80,2,128,'#fff');label(16,244,'172.0 BPM      4/4      2 BARS');
 for(let i=0;i<16;i++){
  const x=503+i*27;
  if(i===tick%16)rect(x-2,60,26,174,'#475359');
  for(let j=0;j<4;j++)rect(x,69+j*41,22,34,[(i===0||i===10),i%8===4,i%2===0,i%7===0][j]?['#ff9555','#ffca76','#80dec7','#aaa1f6'][j]:'#292c31')
 }
 rect(478,0,4,272,'#060709');label(502,250,'01     02     03     04');
}
