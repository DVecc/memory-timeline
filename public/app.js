const $=s=>document.querySelector(s);
const editor=$('#editor'),form=$('#memory-form'),deletion=$('#delete-dialog'),viewer=$('#photo-viewer');
let editing=null,deleting=null,page=0,total=0,demoMode=false,requestNumber=0,saving=false;
let selectedFiles=[],keptPhotos=[],viewing=null,photoIndex=0,maxPhotos=8,maxUploadBytes=10*1024*1024;
const pageSize=10;
const dateLabel=value=>new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
const initial=new URLSearchParams(location.search);
$('#search').value=(initial.get('q')||'').slice(0,100);$('#category-filter').value=initial.get('category')||'';
let sessionVersion;
async function api(url,options={}){
 if(options.method && sessionVersion) options.headers={...options.headers,'X-Timeline':'demo','X-Session-Version':sessionVersion};
 const r=await fetch(url,options),body=r.status===204?null:await r.json();if(!r.ok)throw new Error(body?.error||'The request failed.');return body;}
function json(method,body){return {method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};}
function node(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
function releasePreviews(){selectedFiles.forEach(item=>URL.revokeObjectURL(item.url));selectedFiles=[];}
function showPreviews(){
 const previews=$('#photo-previews');previews.replaceChildren();
 [...keptPhotos.map(photo=>({photo,url:photo.thumbnailUrl})),...selectedFiles].forEach((entry,index)=>{
  const tile=node('div',undefined,'photo-preview'),image=node('img');image.src=entry.url;image.alt=entry.file?.name||'Saved photo '+(index+1);
  const remove=node('button','×');remove.type='button';remove.setAttribute('aria-label','Remove photo '+(index+1));
  remove.onclick=()=>{if(entry.photo)keptPhotos=keptPhotos.filter(p=>p.id!==entry.photo.id);else{URL.revokeObjectURL(entry.url);selectedFiles=selectedFiles.filter(i=>i!==entry);}showPreviews();};
  tile.append(image,remove);previews.append(tile);
 });
}
function addFiles(files){
 $('#form-error').textContent='';const incoming=Array.from(files);
 if(incoming.some(file=>!['image/jpeg','image/png','image/webp'].includes(file.type))){$('#form-error').textContent='Choose JPG, PNG or WebP photos. Convert HEIC photos to JPG first.';return;}
 if(keptPhotos.length+selectedFiles.length+incoming.length>maxPhotos){$('#form-error').textContent='Choose up to 8 photos per moment.';return;}
 if([...selectedFiles.map(i=>i.file),...incoming].reduce((sum,file)=>sum+file.size,0)>maxUploadBytes){$('#form-error').textContent='Choose photos totaling 10 MB or less.';return;}
 selectedFiles.push(...incoming.map(file=>({file,url:URL.createObjectURL(file)})));showPreviews();
}
function openEditor(item=null){
 editing=item;form.reset();releasePreviews();keptPhotos=[...(item?.photos||[])];$('#form-error').textContent='';
 $('#editor-heading').textContent=item?'Edit this moment':'Add a photo moment';$('#memory-title').value=item?.title||'';
 $('#memory-date').value=item?.happenedOn||new Date().toLocaleDateString('en-CA');$('#memory-category').value=item?.category||'Life';$('#memory-notes').value=item?.notes||'';
 showPreviews();editor.showModal();$('#memory-photos').focus();
}
function showPhoto(item,index){
 viewing=item;photoIndex=index;const photo=item.photos[index];$('#viewer-image').src=photo.url;$('#viewer-image').alt=item.title+' — photo '+(index+1);
 $('#viewer-caption').textContent=item.title;$('#viewer-date').textContent=dateLabel(item.happenedOn);$('#viewer-position').textContent=`${index+1} / ${item.photos.length}`;
 $('#viewer-previous').disabled=index===0;$('#viewer-next').disabled=index===item.photos.length-1;if(!viewer.open)viewer.showModal();
}
function card(item){
 const article=node('article',undefined,'memory'),photos=item.photos||[];
 if(photos.length){article.classList.add('has-photos');const gallery=node('div',undefined,'photo-grid');gallery.dataset.count=String(photos.length);
  photos.forEach((photo,index)=>{const button=node('button',undefined,'photo-open'),image=node('img');button.type='button';button.setAttribute('aria-label',`View photo ${index+1} of ${photos.length}: ${item.title}`);
   image.src=photo.thumbnailUrl;image.alt=item.title+' — photo '+(index+1);image.loading='lazy';image.decoding='async';image.width=photo.width;image.height=photo.height;
   button.append(image);button.onclick=()=>showPhoto(item,index);gallery.append(button);});article.append(gallery);}
 const content=node('div',undefined,'memory-content'),meta=node('div',undefined,'memory-meta'),date=node('time',dateLabel(item.happenedOn));date.dateTime=item.happenedOn;
 const tag=node('span',item.category,'tag');tag.dataset.category=item.category;meta.append(date,tag);content.append(meta,node('h3',item.title));if(item.notes)content.append(node('p',item.notes));
 if(!photos.length)content.append(node('p','An earlier moment. Edit it to add your photos.','legacy-hint'));
 if(!demoMode){const actions=node('div',undefined,'card-actions'),edit=node('button','Edit moment'),remove=node('button','Delete');edit.setAttribute('aria-label','Edit '+item.title);remove.setAttribute('aria-label','Delete '+item.title);
  edit.onclick=()=>openEditor(item);remove.onclick=()=>{deleting=item;$('#delete-error').textContent='';deletion.showModal();};actions.append(edit,remove);content.append(actions);}
 article.append(content);return article;
}
async function load(){
 const number=++requestNumber;$('#timeline').setAttribute('aria-busy','true');$('#notice').textContent='Loading your photos…';
 const query=new URLSearchParams({q:$('#search').value.trim(),category:$('#category-filter').value,limit:String(pageSize),offset:String(page*pageSize)});
 const share=new URLSearchParams();if(query.get('q'))share.set('q',query.get('q'));if(query.get('category'))share.set('category',query.get('category'));history.replaceState(null,'',location.pathname+(share.size?'?'+share:''));
 try{const result=await api('/api/memories?'+query);if(number!==requestNumber)return;if(page>0&&!result.items.length){page--;return load();}
  total=result.total;$('#count').textContent=total;$('#timeline').replaceChildren(...result.items.map(card));
  if(!result.items.length){const empty=node('div',undefined,'empty photo-empty');if(query.get('q')||query.get('category'))empty.append(node('h3','No moments found'),node('p','Try another search or chapter.'));
   else{empty.append(node('span','▧','empty-photo-icon'),node('h3','Start with a photo.'),node('p','The people, places and little things you want to remember.'));
    if(!demoMode){const button=node('button','Add your first photos','primary');button.onclick=()=>openEditor();empty.append(button);}}$('#timeline').append(empty);}
  $('#notice').textContent=demoMode && !sessionVersion?'A read-only collection of fictional moments.':`${total} ${total===1?'moment':'moments'} · newest first`;
  $('#page-info').textContent=total?`${page*pageSize+1}–${Math.min((page+1)*pageSize,total)} of ${total} moments`:'';$('.pagination').hidden=total<=pageSize;
  $('#previous').disabled=page===0;$('#next').disabled=(page+1)*pageSize>=total;
 }catch(error){if(number===requestNumber)$('#notice').textContent=error.message;}finally{if(number===requestNumber)$('#timeline').setAttribute('aria-busy','false');}
}
$('#new-memory').onclick=()=>openEditor();$('#close-editor').onclick=$('#cancel-editor').onclick=()=>{if(!saving)editor.close();};
editor.addEventListener('cancel',event=>{if(saving)event.preventDefault();});editor.addEventListener('close',()=>{releasePreviews();keptPhotos=[];});
$('#memory-photos').onchange=event=>{addFiles(event.target.files);event.target.value='';};
const drop=$('#photo-drop');drop.ondragover=event=>{event.preventDefault();drop.classList.add('drag-over');};drop.ondragleave=()=>drop.classList.remove('drag-over');
drop.ondrop=event=>{event.preventDefault();drop.classList.remove('drag-over');if(!saving)addFiles(event.dataTransfer.files);};
$('#search-form').onsubmit=event=>{event.preventDefault();page=0;load();};$('#category-filter').onchange=()=>{page=0;load();};$('#previous').onclick=()=>{page--;load();};$('#next').onclick=()=>{page++;load();};
$('#close-viewer').onclick=()=>viewer.close();viewer.addEventListener('close',()=>{$('#viewer-image').removeAttribute('src');viewing=null;});
$('#viewer-previous').onclick=()=>showPhoto(viewing,photoIndex-1);$('#viewer-next').onclick=()=>showPhoto(viewing,photoIndex+1);
viewer.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'&&photoIndex>0){event.preventDefault();showPhoto(viewing,photoIndex-1);}if(event.key==='ArrowRight'&&photoIndex<viewing.photos.length-1){event.preventDefault();showPhoto(viewing,photoIndex+1);}});
form.onsubmit=async event=>{
 event.preventDefault();if(saving)return;$('#form-error').textContent='';
 if(!keptPhotos.length&&!selectedFiles.length&&(!editing||editing.photos?.length)){$('#form-error').textContent='Choose at least one photo for this moment.';return;}
 const date=$('#memory-date').value,body={title:$('#memory-title').value.trim()||dateLabel(date),happenedOn:date,category:$('#memory-category').value,notes:$('#memory-notes').value,keepPhotoIds:keptPhotos.map(p=>p.id)};
 if(editing)body.version=editing.version;const data=new FormData();data.append('memory',JSON.stringify(body));selectedFiles.forEach(item=>data.append('photos',item.file));
 saving=true;$('#save-memory').disabled=true;$('#save-memory').textContent='Saving photos…';$('#memory-photos').disabled=true;$('#photo-previews').inert=true;
 try{await api('/api/memories'+(editing?'/'+editing.id:''),{method:editing?'PUT':'POST',body:data});editor.close();page=0;await load();}
 catch(error){$('#form-error').textContent=error.message+' Your selected photos and text are still here.';await load();}
 finally{saving=false;$('#save-memory').disabled=false;$('#save-memory').textContent='Save moment';$('#memory-photos').disabled=false;$('#photo-previews').inert=false;}
};
$('#cancel-delete').onclick=()=>deletion.close();$('#confirm-delete').onclick=async()=>{ $('#confirm-delete').disabled=true;
 try{await api('/api/memories/'+deleting.id,json('DELETE',{version:deleting.version}));deletion.close();await load();}catch(error){$('#delete-error').textContent=error.message;await load();}finally{$('#confirm-delete').disabled=false;}
};
(async()=>{try{const config=await api('/api/config');demoMode=config.demoMode;maxPhotos=config.maxPhotos;maxUploadBytes=config.maxUploadBytes;
 if(demoMode){$('#mode').textContent='Read-only demo';$('#new-memory').hidden=true;$('#storage-note').textContent='These are fictional sample entries. Run locally to add your own photos.';}
 if(config.interactive){
   const active=!!config.version;
   sessionVersion=config.version || 'preview';
   $('#mode').textContent=active?'Temporary session':'Interactive demo';
   const hint=$('.collection-hint');
   hint.textContent=active?'Uploads go to the demo server. Use sample photos only. Changes disappear after 15 minutes or a server restart.':'Try uploading, editing and deleting in a temporary copy. Other visitors keep their own timeline.';
   $('#storage-note').textContent='Shared by tabs in this browser. Up to 25 moments and 5 MiB of stored data. No backups.';
   $('.upload-hint').textContent='Up to 8 JPG, PNG or WebP photos · 16 MP each · 10 MB per upload · 5 MiB stored per session';
   const button=node('button',active?'Reset demo':'Try editing',active?'':'primary');
   button.type='button';
   if(active){
     hint.append(' ',button);
     setTimeout(()=>location.reload(),Math.max(1000,config.remainingMs+500));
   }else $('#new-memory').replaceWith(button);
   button.onclick=async()=>{
     if(active && !confirm('Discard changes in this browser and restore the samples?'))return;
     button.disabled=true;
     try{await api('/api/session',json(active?'DELETE':'POST',{}));location.reload();}
     catch(error){button.disabled=false;$('#notice').textContent=error.message;}
   };
 }
 await load();
}catch(error){$('#notice').textContent='Could not connect: '+error.message;$('#timeline').setAttribute('aria-busy','false');}})();

