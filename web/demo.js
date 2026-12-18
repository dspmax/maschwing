// Offline fixtures. No connection or uploads to a real instrument.
function demoCard(){
 const files=new Map();
 function drum(freq){
  const n=22050, bytes=new ArrayBuffer(44+n*2), d=new DataView(bytes);
  const str=(p,s)=>Array.from(s).forEach((c,i)=>d.setUint8(p+i,c.charCodeAt(0)));
  const u=(p,v)=>d.setUint32(p,v,true), w=(p,v)=>d.setUint16(p,v,true);
  str(0,'RIFF');u(4,36+2*n);str(8,'WAVEfmt ');u(16,16);w(20,1);w(22,1);
  u(24,44100);u(28,88200);w(32,2);w(34,16);str(36,'data');u(40,2*n);
  for(let i=0;i<n;i++){const t=i/44100;w(44+i*2,12500*Math.sin(6.283*freq*t+12*(1-Math.exp(-80*t)))*Math.exp(-12*t))}
  return new Blob([bytes],{type:'audio/wav'});
 }
 for(const [path,f] of [['Drums/Low Kick.wav',52],['Drums/Felt Tom.wav',104],['Keys/Glass Bell.wav',880],['Maschwing Imports/Warm Sub.wav',65]])files.set(path,drum(f));
 return async(op,path,q,file)=>{
  const key=path.join('/'),prefix=key?key+'/':'';
  if(op==='file')return files.get(key);
  if(op==='upload'){
   const name='Maschwing Imports/'+file.name;
   if([...files.keys()].some(k=>k.toLowerCase()===name.toLowerCase()))throw Error('That name already exists.');
   files.set(name,file);return {demo:true}
  }
  const rows=[],seen=new Set();
  for(const [name,blob] of files){
   if(!name.startsWith(prefix))continue;
   const parts=name.split('/');
   for(let i=path.length;i<parts.length;i++){
    const p=parts.slice(0,i+1),id=p.join('/');
    if(!seen.has(id)&&parts[i].toLowerCase().includes(q.toLowerCase())){
     rows.push({path:p,dir:i<parts.length-1,size:blob.size});seen.add(id)
    }
    if(!q)break
   }
  }
  return {rows,upload:true,partial:false}
 }
}
