'use strict';
// One 4/4 bar of drum velocities, sixteenth-note grid. No access to MIDI devices.
const drumNotes=[36,38,42,46];
function blankBar(){return drumNotes.map(()=>Array(16).fill(0))}
function groove(style){
 const lines={
  liquid:['X.........X.....','....X..x....X..x','X.x.X.x.X.x.X.x.','......x.......x.'],
  house:['X...X...X...X...','....X.......X...','x..xx..xx..xx..x','..X...X...X...X.'],
  half:['X.....x...X....x','...x....X....x..','X.xxX.x.X.xxX.x.','.....x........X.']
 }[style];
 return lines?lines.map(line=>Array.from(line,c=>c==='X'?108:c==='x'?58:0)):blankBar()
}
function drumMidi(bar,bpm){
 const events=[],tempo=Math.round(60000000/bpm);
 function add(tick,...bytes){events.push({tick,bytes})}
 add(0,255,81,3,tempo>>16,tempo>>8&255,tempo&255);
 add(0,255,88,4,4,2,24,8);
 bar.forEach((lane,i)=>lane.forEach((v,j)=>{
  if(v){add(120*j,153,drumNotes[i],v);add(120*j+60,137,drumNotes[i],0)}
 }));
 add(1920,255,47,0);
 let last=0;const track=[];
 for(const {tick,bytes} of events.sort((a,b)=>a.tick-b.tick)){
  const d=tick-last;last=tick;
  if(d>127)track.push(128|(d>>7));
  track.push(d&127,...bytes)
 }
 return new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,0,0,track.length>>8,track.length&255,...track])
}
function readDrumMidi(buffer){
 const a=new Uint8Array(buffer),bar=blankBar();
 let p=0,end=a.length,bpm=null,hits=0,skipped=0,rounded=0;
 const assert=ok=>{if(!ok)throw Error('Use a valid type 0 or 1 MIDI file with beat timing (up to 1 MiB).')};
 function num(n){
  assert(p+n<=end);let value=0;
  while(n--)value=value*256+a[p++];return value
 }
 function variable(){
  let x=0;
  for(let i=0;i<4;i++){const b=num(1);x=x*128+(b&127);if(b<128)return x}
  assert(false)
 }
 assert(end<=1048576&&num(4)===0x4d546864&&num(4)===6);
 const type=num(2),tracks=num(2),ppq=num(2);
 assert(type<2&&tracks>0&&tracks<=128&&(type===1||tracks===1)&&ppq>0&&ppq<32768);
 for(let i=0;i<tracks;i++){
  end=a.length;assert(num(4)===0x4d54726b);
  const len=num(4);end=p+len;assert(end<=a.length);
  let t=0,status=0;
  while(p<end){
   t+=variable();
   if(a[p]>=128)status=num(1);
   assert(status);
   if(status===255||status===240||status===247){
    const meta=status===255?num(1):-1,n=variable();
    assert(p+n<=end);
    if(meta===81&&n===3&&t===0&&!bpm){
     const us=num(3);assert(us);bpm=Math.round(60000000/us)
    }else p+=n;
    status=0;continue
   }
   assert(status<240);
   const op=status>>4,key=num(1),v=op===12||op===13?0:num(1);assert(key<128&&v<128);
   if(op!==9||v===0)continue;
   const step=Math.round(4*t/ppq),lane=drumNotes.indexOf(key);
   if(lane<0||step>=16){skipped++;continue}
   if(step*ppq!==4*t)rounded++;
   if(bar[lane][step])skipped++;else hits++;
   bar[lane][step]=Math.max(bar[lane][step],v)
  }
 }
 if(!hits)throw Error('No notes 36, 38, 42 or 46 in the first four beats. Pattern unchanged.');
 return {bar,bpm,hits,skipped,rounded}
}
