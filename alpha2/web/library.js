'use strict';
const $=id=>document.getElementById(id);
const symbols={
 pads:'M4 4h2v2H4z M11 4h2v2h-2z M18 4h2v2h-2z M4 11h2v2H4z M11 11h2v2h-2z M18 11h2v2h-2z M4 18h2v2H4z M11 18h2v2h-2z M18 18h2v2h-2z',
 tone:'M2 12h3l2-6 3 13 3-16 3 13 2-7 1 3h3',
 keys:'M2 5h20v14H2z M7 12v7m5-7v7m5-7v7 M6 5v7h2V5m8 0v7h2V5',
 pedal:'M5 2.5h14v19H5z M8.5 7h.1m6.9 0h.1 M8 11h8 M14 16a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
 drums:'M3 7c0-5 18-5 18 0s-18 5-18 0v10c0 5 18 5 18 0V7 M7 11l5 9 5-9',
 steps:'M3 5h5v3H3z M10 11h4v3h-4z M16 5h5v3h-5z M3 19h18',
 scene:'M5 21V3m0 1h14l-4 5 4 5H5',
 files:'M3 5h7l2 3h9v12H3z M3 10h18',star:'M12 2l3 6.5 7 1-5 5 1.3 7L12 18l-6.3 3.5 1.3-7-5-5 7-1z',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l4 2',
 screens:'M2 5h20v13H2z M12 5v13 M8 21h8',grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 card:'M5 7l5-5h9v20H5z M10 6v3m3-3v3m3-3v3',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
 close:'M6 6l12 12M6 18L18 6',plus:'M5 12h14M12 5v14',menu:'M3 6h18M3 12h18M3 18h18',
 refresh:'M20 10a8.2 8.2 0 1 0-.7 6 M20 4v6h-6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
 power:'M12 2v10 M6 5a9 9 0 1 0 12 0',keyboard:'M2 5h20v14H2z M6 9h.2m3 0h.2m3 0h.2m3 0h.2m3 0h.2 M7 12h.2m3 0h.2m3 0h.2m3 0h.2 M8 15h8',
 download:'M12 3v12m-5-5 5 5 5-5 M4 16v5h16v-5',list:'M4 5h16M4 10h16M4 15h16M4 20h16',
 play:'M7 4l13 8-13 8z',pause:'M6 5h4v14H6z M14 5h4v14h-4z',prev:'M18 5L7 12l11 7zM5 5v14',next:'M6 5l11 7-11 7zM19 5v14',
 loop:'M4 11V8q0-3 3-3h13l-3-3M20 5l-3 3 M20 13v3q0 3-3 3H4l3 3m-3-3 3-3',
 volume:'M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6m3-9q6 6 0 12',mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
 audio:'M3 10v4 M7.5 5v14 M12 8v8 M16.5 3v18 M21 10v4',midi:'M3 6h6 M11 10h9 M6 14h6 M14 18h6',
 preset:'M3 6h18M3 12h18M3 18h18M8 4v4M16 10v4M10 16v4',expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'
};
function icon(id,size=18){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',height:size,width:size,fill:['play','pause','prev','next'].includes(id)?'currentColor':'none',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
 const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',symbols[id]);svg.append(p);return svg
}
function elem(tag,cls='',s=''){const e=document.createElement(tag);e.className=cls;e.textContent=s;return e}
function btn(title,fn,id){
 const b=elem('button',id?'icon':'');b.type='button';b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;
 if(id)b.append(icon(id));else b.textContent=title;
 return b
}
function notice(s=''){$('message').hidden=!s;$('message').textContent=s}
function bytes(n){return n>=1073741824?(n/1073741824).toFixed(1)+' GiB':n>=1048576?(n/1048576).toFixed(1)+' MiB':n>=1024?Math.ceil(n/1024)+' KiB':n+' B'}
function saveAs(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
const pathKey=p=>JSON.stringify(p),nameOf=r=>r.path.at(-1),idOf=r=>pathKey(r.path);
function kind(r){
 if(r.dir)return 'Folder';
 const ext=nameOf(r).split('.').pop().toLowerCase();
 if(/^(wav|aiff?|ogg|mp3|flac)$/.test(ext))return 'Audio';
 if(/^midi?$/.test(ext))return 'MIDI';
 if(/^(mxprj|mprj)$/.test(ext))return 'Project';
 return 'Preset'
}
// File extensions hint at a resource family, never a specific synth or compatibility.
const resourceTypes={
 mxprj:'Projects',mprj:'Legacy projects',mxgrp:'Groups',mgrp:'Groups',mxkit:'Kits',
 mxsnd:'Sounds',msnd:'Sounds',nksf:'NKS instruments',nksfx:'NKS effects',mxfx:'Effects',
 mxinst:'Instruments',mxpreset:'Presets',mxpat:'Patterns',mxscene:'Scenes'
};
const presetFamilies=[
 {label:'Group',icon:'pads',types:['Groups']},
 {label:'Sound',icon:'tone',types:['Sounds']},
 {label:'Instrument',icon:'keys',types:['Instruments','NKS instruments']},
 {label:'Effect',icon:'pedal',types:['Effects','NKS effects']},
 {label:'Kit',icon:'drums',types:['Kits']},
 {label:'Pattern',icon:'steps',types:['Patterns']},
 {label:'Scene',icon:'scene',types:['Scenes']},
 {label:'Preset',icon:'preset',types:['Presets']}
];
const familyByType=new Map(presetFamilies.flatMap(f=>f.types.map(t=>[t,f])));
function resourceType(r){
 if(r.dir)return '';
 const name=nameOf(r),dot=name.lastIndexOf('.');
 const ext=dot<0?'':name.slice(dot+1).toLowerCase();
 return Object.hasOwn(resourceTypes,ext)?resourceTypes[ext]:''
}
function presetFamily(r){return familyByType.get(resourceType(r))}
function typeLabel(r){return presetFamily(r)?.label||kind(r)}
const transferable=r=>r&&!r.dir&&r.size>0&&r.size<=64*1024*1024;
const playable=r=>transferable(r)&&kind(r)==='Audio';
const compare=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
function sorted(rows,filter,by,order){
 return rows.filter(r=>filter==='All'||kind(r)===filter).sort((a,b)=>{
  if(a.dir!==b.dir)return a.dir?-1:1;
  const delta=by==='name'?compare.compare(nameOf(a),nameOf(b)):by==='kind'?compare.compare(typeLabel(a),typeLabel(b)):(a[by]||0)-(b[by]||0);
  return (delta||compare.compare(nameOf(a),nameOf(b)))*order
 })
}
// Store-only ZIP. Use a numbered prefix to avoid collisions, traversal and reserved names.
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c
});
// Library paths are display aliases. Refuse unsafe or ambiguous names, including
// shared folder names that differ only by case, before requesting any file.
function archivePaths(items,folders){
 if(!folders)return items.map((r,i)=>String(i+1).padStart(3,'0')+'-'+nameOf(r).replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e]/g,'_'));
 const seen=new Map();
 const fail=()=>{throw Error('A name is unsafe or ambiguous on unpacking. Uncheck Keep library folders for numbered files.')};
 return items.map(r=>{
  const parts=[];
  for(const [n,part] of r.path.entries()){
   if(!part||/^[. ]|[. ]$|[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(part)||
    /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?: *\.|$)/i.test(part))fail();
   parts.push(part);
   const path=parts.join('/'),key=path.normalize('NFC').toUpperCase(),file=n===r.path.length-1;
   if(seen.has(key)&&(file||seen.get(key)!==path))fail();
   seen.set(key,file?null:path)
  }
  const name=parts.join('/');
  if(!name||new TextEncoder().encode(name).length>65535)fail();
  return name
 })
}
function planZip(items,folders,limit=100){
 if(!items.length||items.length>limit||items.some(i=>!transferable(i))||items.reduce((n,r)=>n+r.size,0)>128*1024*1024)
  throw Error('Select up to '+limit+' files totaling 128 MiB or less.');
 return archivePaths(items,folders)
}
async function zipFiles(items,read,progress,folders=false,limit=100){
 const names=planZip(items,folders,limit);
 let offset=0,centralSize=0;const body=[],central=[];
 for(const [i,item] of items.entries()){
  progress(i+1,items.length);
  const blob=await read(item);
  if(blob.size!==item.size)throw Error('File changed. Refresh and retry.');
  const name=new TextEncoder().encode(names[i]);
  let crc=-1;
  for(let start=0;start<blob.size;start+=524288){
   const part=new Uint8Array(await blob.slice(start,start+524288).arrayBuffer());
   for(let j=0;j<part.length;j++)crc=crcTable[(crc^part[j])&255]^(crc>>>8)
  }
  const h=new DataView(new ArrayBuffer(30)),c=new DataView(new ArrayBuffer(46));
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,2048,true);
  h.setUint16(12,33,true);h.setUint32(14,~crc,true);h.setUint32(18,blob.size,true);h.setUint32(22,blob.size,true);h.setUint16(26,name.length,true);
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);
  new Uint8Array(c.buffer).set(new Uint8Array(h.buffer,4),6);c.setUint32(42,offset,true);
  body.push(h,name,blob);central.push(c,name);offset+=30+name.length+blob.size;centralSize+=46+name.length
 }
 const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);
 for(const pos of [8,10])e.setUint16(pos,items.length,true);
 e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...body,...central,e],{type:'application/zip'})
}
