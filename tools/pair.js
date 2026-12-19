'use strict';
function requestPairing(){
 const panel=document.getElementById('pairing'),form=document.getElementById('pairForm');
 const digits=form.querySelector('input'),label=form.querySelector('label'),button=form.querySelector('button');
 const guide=document.getElementById('pairGuide'),note=document.getElementById('pairNote');
 const match=document.getElementById('pairMatch');
 let ticket='',pending=false;
 return new Promise(resolve=>{
  form.onsubmit=async event=>{
   event.preventDefault();
   if(pending)return;
   pending=true;button.disabled=true;
   try{
    const response=await fetch(ticket?'/claim':'/pair',{method:'POST',cache:'no-store',redirect:'error',
     headers:{'Content-Type':'application/octet-stream'},body:ticket||digits.value});
    digits.value='';
    if(response.status===202){note.textContent='Waiting for confirmation at the terminal.';return}
    if(response.status===403&&!ticket){note.textContent='Check the six digits and try again.';digits.focus();return}
    if(!response.ok)throw Error();
    const result=await response.json();
    if(!ticket){
     ticket=result.ticket;digits.disabled=true;digits.hidden=label.hidden=true;
     match.textContent=result.label;match.hidden=false;
     document.getElementById('pairHeading').textContent='Match the displays';
     guide.textContent='Compare this label with the one in the terminal. If they match, type the label there and press Enter.';
     note.textContent='Confirm within one minute, then open the library.';
     button.textContent='Open library';
    }else{
     ticket='';panel.remove();resolve(result.key)
    }
   }catch{
    digits.value='';ticket='';form.hidden=true;
    guide.textContent='This connection is unavailable. Stop the rehearsal and start a new one.'
   }finally{pending=false;button.disabled=false}
  }
 })
}
