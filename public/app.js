const $ = selector => document.querySelector(selector);
const editor=$('#editor'), form=$('#memory-form'), deletion=$('#delete-dialog');
let editing=null, deleting=null, page=0, total=0, demoMode=false, requestNumber=0;
const pageSize=10;
const initial=new URLSearchParams(location.search);
$('#search').value=(initial.get('q')||'').slice(0,100);
$('#category-filter').value=initial.get('category')||'';
async function api(url,options={}) {
  const response=await fetch(url,options);
  const body=response.status===204?null:await response.json();
  if(!response.ok) throw new Error(body?.error||'The request failed.');
  return body;
}
function json(method,body){return {method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};}
function node(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
function openEditor(item=null) {
  editing=item;form.reset();$('#form-error').textContent='';
  $('#editor-heading').textContent=item?'Edit this memory':'A new memory';
  $('#memory-title').value=item?.title||'';
  $('#memory-date').value=item?.happenedOn||new Date().toLocaleDateString('en-CA');
  $('#memory-category').value=item?.category||'Life';$('#memory-notes').value=item?.notes||'';
  editor.showModal();$('#memory-title').focus();
}
function card(item) {
  const article=node('article',undefined,'memory');
  const meta=node('div',undefined,'memory-meta');
  const date=node('time',new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(item.happenedOn+'T00:00:00Z')));
  date.dateTime=item.happenedOn;const tag=node('span',item.category,'tag');tag.dataset.category=item.category;meta.append(date,tag);
  article.append(meta,node('h3',item.title));if(item.notes)article.append(node('p',item.notes));
  if(!demoMode){const actions=node('div',undefined,'card-actions'), edit=node('button','Edit'), remove=node('button','Delete');
    edit.setAttribute('aria-label','Edit '+item.title);remove.setAttribute('aria-label','Delete '+item.title);
    edit.onclick=()=>openEditor(item);remove.onclick=()=>{deleting=item;$('#delete-error').textContent='';deletion.showModal();};
    actions.append(edit,remove);article.append(actions);}
  return article;
}
async function load() {
  const number=++requestNumber;
  $('#timeline').setAttribute('aria-busy','true');$('#notice').textContent='Loading your memories…';
  const query=new URLSearchParams({q:$('#search').value.trim(),category:$('#category-filter').value,limit:String(pageSize),offset:String(page*pageSize)});
  const share=new URLSearchParams();if(query.get('q'))share.set('q',query.get('q'));if(query.get('category'))share.set('category',query.get('category'));
  history.replaceState(null,'',location.pathname+(share.size?'?'+share:''));
  try{
    const result=await api('/api/memories?'+query);
    if(number!==requestNumber)return;
    if(page>0&&result.items.length===0){page--;return load();}
    total=result.total;$('#count').textContent=total;$('#timeline').replaceChildren(...result.items.map(card));
    if(!result.items.length)$('#timeline').append(node('div',query.get('q')||query.get('category')?'No moments match these filters. Try another search.':'Your first chapter starts here. Add a memory to begin.','empty'));
    $('#notice').textContent=demoMode?'A read-only collection of fictional moments.':`${total} ${total===1?'memory':'memories'} in this view.`;
    $('#page-info').textContent=total?`${page*pageSize+1}–${Math.min((page+1)*pageSize,total)} of ${total}`:'No entries yet';
    $('#previous').disabled=page===0;$('#next').disabled=(page+1)*pageSize>=total;
  }catch(error){if(number===requestNumber)$('#notice').textContent=error.message;}
  finally{if(number===requestNumber)$('#timeline').setAttribute('aria-busy','false');}
}
$('#new-memory').onclick=()=>openEditor();
$('#close-editor').onclick=$('#cancel-editor').onclick=()=>editor.close();
$('#search-form').onsubmit=event=>{event.preventDefault();page=0;load();};
$('#category-filter').onchange=()=>{page=0;load();};
$('#previous').onclick=()=>{page--;load();};$('#next').onclick=()=>{page++;load();};
form.onsubmit=async event=>{
  event.preventDefault();$('#save-memory').disabled=true;$('#form-error').textContent='';
  const body={title:$('#memory-title').value,happenedOn:$('#memory-date').value,category:$('#memory-category').value,notes:$('#memory-notes').value};
  if(editing)body.version=editing.version;
  try{await api('/api/memories'+(editing?'/'+editing.id:''),json(editing?'PUT':'POST',body));editor.close();page=0;await load();}
  catch(error){$('#form-error').textContent=error.message+' Your unsaved text is still here. Close and reopen the entry to reload its latest version.';await load();}
  finally{$('#save-memory').disabled=false;}
};
$('#cancel-delete').onclick=()=>deletion.close();
$('#confirm-delete').onclick=async()=>{
  $('#confirm-delete').disabled=true;
  try{await api('/api/memories/'+deleting.id,json('DELETE',{version:deleting.version}));deletion.close();await load();}
  catch(error){$('#delete-error').textContent=error.message;await load();}
  finally{$('#confirm-delete').disabled=false;}
};
(async()=>{
  try{const config=await api('/api/config');demoMode=config.demoMode;
    if(demoMode){$('#mode').textContent='Read-only demo';$('#new-memory').hidden=true;$('#storage-note').textContent='These are fictional sample entries. Run the app locally to create and edit your own collection.';}
    await load();
  }catch(error){$('#notice').textContent='Could not connect: '+error.message;$('#timeline').setAttribute('aria-busy','false');}
})();
