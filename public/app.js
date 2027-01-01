const $=id=>document.getElementById(id);
const text=(id,value)=>$(id).textContent=value;
const namespace=()=> $('namespace').value.trim()||'default';
const url=path=>path+'?namespace='+encodeURIComponent(namespace());
async function api(path,opts){
  const res=await fetch(path,opts);
  const data=await res.json();
  if(!res.ok)throw new Error(data.error||'Request failed');
  return data;
}
function label(kind){return {exact:'EXACT HIT',semantic:'SIMILAR HIT',miss:'MISS'}[kind]||kind;}
function pill(kind){const el=document.createElement('span');el.className='pill'+(kind!=='miss'?' hit':'');el.textContent=label(kind);return el;}
async function refresh(){
  const current=namespace();
  const s=await api(url('/api/stats'));
  if(current!==namespace())return;
  text('total',s.total);text('hitRate',Math.round(s.hitRate*100)+'%');$('hitBar').style.width=Math.round(s.hitRate*100)+'%';
  text('avoided',s.exact+s.semantic);text('breakdown',s.exact+' exact · '+s.semantic+' similar');text('entries',s.entryCount);
  const ms=v=>v===null?'—':v.toFixed(1)+' ms';
  text('missMs',ms(s.timing.missMs));text('hitMs',ms(s.timing.hitMs));
  text('inputTokens',s.timing.promptTokens?.toLocaleString()??'—');text('outputTokens',s.timing.completionTokens?.toLocaleString()??'—');
  const h=$('history');h.replaceChildren();
  if(!s.events.length){const r=h.insertRow();const c=r.insertCell();c.colSpan=5;c.textContent='No requests yet. Run a prompt to begin.';return;}
  for(const event of s.events){
    const r=h.insertRow();r.insertCell().textContent=event.prompt;r.insertCell().append(pill(event.kind));
    r.insertCell().textContent=event.score===null?'—':(event.score*100).toFixed(1)+'%';
    r.insertCell().textContent=event.latency+' ms';r.insertCell().textContent=new Date(event.created).toLocaleTimeString();
  }
}
$('threshold').addEventListener('input',()=>text('thresholdValue',Number($('threshold').value).toFixed(2)));
$('examples').addEventListener('click',e=>{if(e.target.dataset.example){$('prompt').value=e.target.dataset.example;$('prompt').focus();}});
$('namespace').addEventListener('change',()=>{refresh().catch(e=>text('error',e.message));$('resultBody').hidden=true;$('empty').hidden=false;});
$('promptForm').addEventListener('submit',async e=>{
  e.preventDefault();text('error','');$('run').disabled=true;$('run').textContent='Running…';$('namespace').disabled=true;$('clear').disabled=true;
  try{
    const r=await api('/api/query',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:$('prompt').value,namespace:namespace(),threshold:Number($('threshold').value),ttl:Number($('ttl').value),strategy:$('strategy').value})});
    $('empty').hidden=true;$('resultBody').hidden=false;document.querySelector('.trace').classList.add('active');
    text('resultKind',label(r.kind));$('resultKind').className='pill'+(r.hit?' hit':'');text('latency',r.latency+' ms');
    text('match',r.matched||'No candidate found');text('similarity',r.score===null?'No score':(r.score*100).toFixed(1)+'% similarity');text('answer',r.answer);
    await refresh();
  }catch(e){text('error',e.message);}
  finally{$('run').disabled=false;$('run').textContent='Run request ↗';$('namespace').disabled=false;$('clear').disabled=false;}
});
$('clear').addEventListener('click',async()=>{
  if(!confirm('Delete all stored prompts and history in this namespace?'))return;
  try{await api(url('/api/cache'),{method:'DELETE'});$('resultBody').hidden=true;$('empty').hidden=false;document.querySelector('.trace').classList.remove('active');await refresh();}
  catch(e){text('error',e.message);}
});
try{
  const c=await api('/api/config');
  text('provider',c.embeddingMode==='demo'?'DEMO EMBEDDINGS':c.embeddingMode==='local'?'LOCAL EMBEDDINGS':'REMOTE EMBEDDINGS');
  text('notice',(c.embeddingMode==='demo'?'Token-based demo vectors':c.embeddingModel+' trained embedding model')+' · '+(c.generationMode==='demo'?'Canned responses; no actual LLM generation.':c.chatModel+' generation.')+' Similarity is not proof of equivalent intent.');
  await refresh();
}catch(e){text('provider','DISCONNECTED');text('notice',e.message);}
