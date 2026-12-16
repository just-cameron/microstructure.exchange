const $=id=>document.getElementById(id);
const demo=location.pathname.startsWith('/review-2027/demo');
const token=new URLSearchParams(location.hash.slice(1)).get('token');
const demoKey='tme-review-demo-w27';
let example;
async function simulate(body){
 example??=await (await fetch('/review-2027/example.json')).json();
 const state=body?JSON.parse(body):JSON.parse(localStorage.getItem(demoKey)||'null')||{answers:{},removed:false,keywords:example.keywords,revision:0};
 if(body){state.revision++;localStorage.setItem(demoKey,JSON.stringify(state))}
 const count=Object.keys(state.answers).length;
 return {...example,state,revision:state.revision,count,complete:count===Object.keys(example.papers).length};
}
let state,revision,busy=false,dirty=false,failed=false;
const content=$('content'),remove=$('remove'),retry=$('retry'),dialog=$('confirm');
function message(text,error=false){
 $('status').textContent=text;
 $('bar').classList.toggle('warning',error);
 retry.hidden=!error;
}
async function request(body){
 if(demo)return simulate(body);
 if(!token)throw 403;
 const response=await fetch('./review',{method:body?'PUT':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body,signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw response.status;
 return response.json()
}
function receipt(data){
 failed=false;
 message(data.state.removed?'You have been removed from the reviewer list.':data.complete?'Thank you. All '+data.count+' responses received. You can still make changes.':data.count+' of '+Object.keys(data.papers).length+' responses received'+(data.revision?' · Changes saved':''));
 if(demo)$('status').textContent=data.state.removed?'Demo reviewer removed in this browser.':data.complete?'Thank you. All 4 test responses saved locally.':data.count+' of 4 test responses saved locally';
 document.querySelectorAll('article').forEach(el=>{
  const answer=data.state.answers[el.dataset.id];
  el.querySelector('small').textContent=answer==='conflict'?'Conflict recorded':answer?'Rating received':'';
 })
}
async function save(){
 dirty=true;
 message('Saving changes…');
 if(busy)return;
 busy=true;
 try{
  while(dirty){
   dirty=false;
   const data=await request(JSON.stringify({...state,revision}));
   revision=data.revision;
   if(!dirty)receipt(data)
  }
 }catch(e){
  failed=true;
  if(e===409){
   message('Changes were saved in another tab. Reload to see them. Your latest edit here was not saved.',true);
   retry.textContent='Reload';retry.onclick=()=>location.reload();
   content.inert=true;remove.disabled=true;
  }else message('Changes have not been confirmed. Please retry before leaving.',true)
 }finally{busy=false}
}
window.addEventListener('beforeunload',e=>{if(busy||failed){e.preventDefault();e.returnValue=true}});
function membership(){
 content.hidden=state.removed;
 remove.textContent=state.removed?'Rejoin the reviewer list':'Remove me from the list of reviewers'
}
function changeMembership(){
 state.removed=!state.removed;membership();save()
}
remove.onclick=()=>state.removed?changeMembership():dialog.showModal();
dialog.onclose=()=>{if(dialog.returnValue==='remove')changeMembership();dialog.returnValue=''};
retry.onclick=()=>state?save():location.reload();
function paper(id,title){
 const card=document.createElement('article');
 card.className='paper';card.dataset.id=id;
 const link='./paper/'+encodeURIComponent(id)+'.pdf';
 card.innerHTML='<div><h3 class="paper-title"></h3><a class="paper-link" download>Download PDF</a><small></small></div>'+
 '<div class="rating-block"><div class="rating-label">Rating</div><div class="rating-options" role="radiogroup" >'+[1,2,3,4,5].map(n=>'<label class="rating-option"><input type="radio" name="p'+id+'" value="'+n+'"><span>'+n+'</span></label>').join('')+'</div><div class="scale"><span>Reject</span><span>Definitely<br>include</span></div><div class="actions"><label><input type="checkbox"> Conflict of interest</label><button>Clear</button></div></div>';
 card.querySelector('h3').textContent=title;
 card.querySelector('.rating-options').setAttribute('aria-label','Rating for '+title);
 card.querySelector('a').setAttribute('aria-label','Download PDF for '+title);
 const download=card.querySelector('a');
 download.href=demo?'./'+id+'.pdf':link;
 download.download='TME-'+id+'.pdf';
 if(!demo)download.onclick=async event=>{
  event.preventDefault();
  if(download.getAttribute('aria-busy')==='true')return;
  download.setAttribute('aria-busy','true');
  download.textContent='Downloading…';
  try{
   const result=await fetch(link,{headers:{Authorization:'Bearer '+token}});
   if(!result.ok||!result.headers.get('Content-Type')?.includes('application/pdf'))throw Error();
   const a=document.createElement('a');
   a.href=URL.createObjectURL(await result.blob());
   a.download=download.download;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),60000);
   download.textContent='Download PDF';
  }catch{download.textContent='Download failed · Retry'}
  finally{download.removeAttribute('aria-busy')}
 };
 const clear=card.querySelector('button');
 function display(){
  card.querySelectorAll('input').forEach(x=>x.checked=state.answers[id]===(x.type==='radio'?+x.value:'conflict'));
  clear.hidden=!state.answers[id];
 }
 function answer(val){
  if(val)state.answers[id]=val;else delete state.answers[id];
  card.querySelector('small').textContent='';
  display();save()
 }
 clear.onclick=()=>answer(null);
 card.onchange=e=>answer(e.target.type==='radio'?+e.target.value:e.target.checked?'conflict':null);
 display();$('papers').append(card)
}
function group(name,words){
 const field=document.createElement('fieldset'),legend=document.createElement('legend');
 legend.textContent=name;field.append(legend);
 for(const word of words){
  const label=document.createElement('label'),box=document.createElement('input');
  box.type='checkbox';box.checked=state.keywords.includes(word);
  box.onchange=()=>{
   state.keywords=box.checked?[...state.keywords,word]:state.keywords.filter(w=>w!==word);
   save()
  };
  label.append(box,word);field.append(label)
 }
 $('groups').append(field)
}
try{
 const data=await request();
 state=data.state;revision=data.revision;
 $('comment').value=state.comment||'';
 $('comment').oninput=()=>{state.comment=$('comment').value;save()};
 $('welcome').textContent=demo?'Fictional papers · Changes stay in this browser only.':'Welcome, '+data.name+'.';
 for(const [id,title] of Object.entries(data.papers))paper(id,title);
 for(const [name,words] of Object.entries(data.vocab))group(name,words);
 remove.hidden=false;membership();receipt(data)
}catch(e){
 if(e===403)message('Please use the private review link from the organizers.');
 else message('Unable to load your assignments.',true)
}