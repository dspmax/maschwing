'use strict';
function hasStorage({free,total}){
 return Number.isFinite(total)&&total>0&&Number.isFinite(free)&&free>=0&&free<=total
}

// The root response advertises labels only. Never follow a child or submit a search.
async function checkFolders(list,signal,report){
 const root=await list([],signal);
 if(signal.aborted)return;
 const labels=new Set();
 let partial=!!root.partial;
 for(const {dir,path} of root.rows){
  if(!dir||!Array.isArray(path)||path.length!==1||typeof path[0]!=='string'||
     !path[0]||/^[.]|[/\\:\x00-\x1f]/.test(path[0])||labels.has(path[0])||labels.size>=32){
   partial=true;continue
  }
  labels.add(path[0])
 }
 report.root(root,labels,partial);
 for(const label of labels){
  if(signal.aborted)return;
  report.start(label);
  let result;
  try{result=await list([label],signal)}
  catch(error){
   // The service rejects a directory it cannot list with HTTP 400.
   if(error.status!==400)throw error
  }
  if(signal.aborted)return;
  report.folder(label,!result?'Unreadable':result.partial?'Partial list':
   result.rows.length?'Readable':'Empty · no visible items')
 }
}

function instrumentHealth(){
 let job=null,folders=new Map(),partial=false;
 const button=$('checkNow'),message=$('checkState'),area=$('folderChecks');
 function stamp(time){
  const date=new Date();
  time.dateTime=date.toISOString();
  time.textContent=date.toLocaleTimeString()
 }
 function markOld(){
  if($('reply').textContent==='Connected')$('reply').textContent='Previously connected';
  for(const time of $('health').querySelectorAll('time[datetime]')){
   if(!time.classList.contains('old')){
    time.textContent='Old · '+time.textContent;
    time.classList.add('old')
   }
  }
 }
 function observe(id,text){
  $(id).textContent=text;
  const time=$(id+'Time');
  time.classList.remove('old');stamp(time)
 }
 function finish(text){
  job.abort();job=null;
  button.textContent='Check now';button.classList.add('primary');
  message.textContent=text
 }
 function stop(){
  if(job)finish('Stopped. Unfinished folders are marked old or not checked.')
 }
 function library(path,view){
  if(busy||ended)return;
  $('backHealth').hidden=false;
  browse(path,'',view)
 }
 function row(label){
  const line=elem('div','folderCheck'),name=elem('strong','',label);
  const status=elem('span','','Not checked'),time=elem('time');
  const open=btn('Open '+label,()=>library([label],'home'));
  open.textContent='Open';
  line.append(name,status,time,open);
  return {line,status,time,open}
 }
 const report={
  root(result,labels,incomplete){
   partial=incomplete;
   $('health').classList.remove('offlineCheck');
   storage(result);
   observe('reply',simulated?'Demo responded':'Connected');
   observe('capacity',hasStorage(result)?bytes(result.free)+' free of '+bytes(result.total):'Unavailable');
   $('scope').textContent=(partial?'Partial folder list. ':'')+
    (labels.size?'Top level only. Open a folder to see its contents.':'No shared folders were listed.');
   const next=new Map();
   for(const label of labels)next.set(label,folders.get(label)||row(label));
   folders=next;
   area.replaceChildren(...Array.from(folders.values(),r=>r.line))
  },
  start(label){message.textContent='Checking '+label+'…'},
  folder(label,text){
   const r=folders.get(label);
   r.status.textContent=text;
   r.time.classList.remove('old');stamp(r.time);
   r.open.disabled=text==='Unreadable';
   const warning=r.open.disabled||text==='Partial list';
   r.status.className=warning?'attention':'readable';
   partial||=warning
  }
 };
 async function check(){
  if(busy||ended)return;
  if(job)return stop();
  const active=job=new AbortController();
  markOld();
  storage({});
  button.textContent='Stop check';button.classList.remove('primary');
  message.textContent='Waiting for a response…';
  async function list(path,signal){
   const slow=setTimeout(()=>{
    if(signal.aborted)return;
    message.textContent='Slow response. Stop and check again if needed.'
   },3000);
   try{
    const result=await call('list',path,'',undefined,signal);
    if(!signal.aborted)sessionTime(result)
    return result
   }finally{clearTimeout(slow)}
  }
  try{
   await checkFolders(list,active.signal,report);
   if(active.signal.aborted)return;
   finish(partial?'Check incomplete. Some folders or items could not be listed.':
    'Check finished. Times show when this browser received each result.')
  }catch{
   if(active.signal.aborted)return;
   markOld();
   storage({});
   if(!$('replyTime').dateTime)observe('reply','Unavailable');
   $('health').classList.add('offlineCheck');
   message.classList.add('attention');
   finish('Connection unavailable at '+new Date().toLocaleTimeString()+'. Check Wi-Fi and try Check now again, or open a new private link.')
  }
 }
 button.onclick=()=>{message.classList.remove('attention');return check()};
 $('findProject').onclick=()=>library([],'songs');
 $('readSafety').onclick=()=>$('safety').showModal();
 $('backHealth').onclick=()=>$('instrument').click();
 $('resumeLibrary').onclick=()=>{if(!busy&&!ended)page('library')};
 return {stop,clear(){
  stop();folders.clear();area.replaceChildren();
  for(const id of ['checkState','reply','replyTime','capacity','capacityTime','scope']){
   $(id).replaceChildren();$(id).removeAttribute('datetime')
  }
  $('backHealth').hidden=true
 }}
}
