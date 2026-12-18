// Synthetic display and instrument for the offline demo only.
if(!window.fixturePost){
 const display=document.createElement('button');
 display.type='button';display.textContent='Show demo code';
 document.querySelector('#pairPanel strong').after(display);
 let code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
 let tries=5,key='',until=performance.now()+120000,revision=0;
 let preset={version:1,scene:'lake',speed:'glide',lighting:'rainbow',motion:'trails'};
 display.onclick=()=>{
  display.textContent=code&&performance.now()<until?'Demo code   '+code:'Reload this page for a new code.';
  document.querySelector('#pairDigits').focus();
 };
 window.fixturePost=async(op,data,token)=>{
  const reply=(status,data={})=>({status,data});
  if(performance.now()>=until)key=code='';
  const details=()=>({device:'Studio North · Demo',scope:'read-plus-tile-drift',remaining:Math.ceil((until-performance.now())/1000),state:code?'ready':key?'busy':'closed'});
  if(op==='pair-status')return reply(200,details());
  if(op==='pair'){
   if(!code)return reply(410);
   if(data.code!==code){if(!--tries)code='';return reply(tries?403:410,{tries})}
   code='';key=Array.from(crypto.getRandomValues(new Uint32Array(8))).join('-');until=performance.now()+1800000;
   return reply(200,{...details(),key});
  }
  if(!key||token!==key)return reply(401);
  if(op==='end'){key='';return reply(200)}
  if(op==='list')return reply(200,{remaining:details().remaining,mirror:false,tileDrift:true,partial:false,upload:false,
   rows:data.path.length?[]:[{path:['Night Drive'],dir:true,size:0,modified:null}]});
  if(op==='tile-drift'){
   if(data.preset){
    if(data.revision!==revision.toString(16).padStart(16,'0'))return reply(409);
    preset=driftPreset(data.preset);revision++;
   }
   return reply(200,{preset,revision:revision.toString(16).padStart(16,'0')});
  }
  return reply(403);
 };
}
window.fetch=async(url,options)=>{
 if(!/^\/(pair-status|pair|list|tile-drift|file|end)$/.test(url)||options.method!=='POST'||options.cache!=='no-store'||options.redirect!=='error')throw Error();
 const r=await window.fixturePost(url.slice(1),JSON.parse(options.body),options.headers['X-Maschwing']||'');
 if(!r)throw TypeError('Dropped response');
 return new Response(JSON.stringify(r.data),{status:r.status,headers:{'Content-Type':'application/json'}});
};
