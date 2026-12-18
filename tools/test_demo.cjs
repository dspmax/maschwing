const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const load=name=>fs.readFileSync(path.join(__dirname,'..','web',name),'utf8');
const html=load('index.html');
const nodes=new Map();
class Element {
 constructor(){this.children=[];this.value='';this.hidden=false;this.disabled=false}
 append(...items){this.children.push(...items)}
 replaceChildren(...items){this.children=items}
 pause(){} removeAttribute(){} setAttribute(){}
}
for(const [,id] of html.matchAll(/id="([^"]+)"/g)){
 assert(!nodes.has(id));nodes.set(id,new Element())
}
const doc={getElementById(id){assert(nodes.has(id),id);return nodes.get(id)},
 createElement:()=>new Element(),createTextNode:s=>s,querySelectorAll:()=>[]};
const ctx=vm.createContext({document:doc,location:{protocol:'file:',hash:''},Blob});
const simulate=vm.runInContext(load('demo.js')+'\ndemoCard()',ctx);
(async()=>{
 const found=(await simulate('list',[],'kick')).rows;
 assert.equal(found.length,1);
 const blob=await simulate('file',found[0].path);
 assert.equal(await blob.slice(0,4).text(),'RIFF');
 await simulate('upload',[],'',{name:'Bass.wav',size:64});
 await assert.rejects(simulate('upload',[],'',{name:'bass.WAV',size:64}));
 vm.runInContext(load('app.js'),ctx);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(nodes.get('mode').textContent,'Offline demo');
 assert.equal(nodes.get('rows').children.length,3);
 await vm.runInContext("browse([],'kick')",ctx);
 assert.equal(nodes.get('rows').children.length,1);
 // The server replaces demo.js with an empty file. No simulated data on the device.
 let route;
 const hardware=vm.createContext({document:doc,location:{protocol:'http:',hash:'#temporary',pathname:'/'},
   history:{replaceState(){}},fetch:async(url,options)=>{
    route=url;assert.equal(options.headers['X-Maschwing'],'temporary');
    return {ok:true,json:async()=>({rows:[],partial:false,upload:false})}
   }});
 vm.runInContext(load('app.js'),hardware);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(route,'/list');
 assert.equal(nodes.get('mode').textContent,'Read only');
 assert(nodes.get('add').hidden && nodes.get('live').hidden);
 console.log('Offline WAV, search, duplicate names and read-only device view passed.');
})().catch(error=>{console.error(error);process.exitCode=1});
