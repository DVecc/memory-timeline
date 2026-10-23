const {test}=require('node:test');
const assert=require('node:assert/strict');
const sharp=require('sharp');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createApp}=require('../app');
const {openStore}=require('../store');
const details={title:'A photo moment',happenedOn:'2026-10-22',category:'Life',notes:'Optional context.'};
async function serve(t,options={}) {
  const instance=createApp(options),server=instance.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));instance.close();});
  return 'http://127.0.0.1:'+server.address().port;
}
async function image() {
  return sharp({create:{width:32,height:24,channels:3,background:'#9977bb'}})
    .withMetadata({orientation:6,exif:{IFD0:{Artist:'Private test metadata'}}}).jpeg().toBuffer();
}
async function upload(base,body,files=[],options={}) {
  const form=new FormData();form.append('memory',JSON.stringify(body));
  for(const [i,file] of files.entries())form.append('photos',new Blob([file],{type:'image/jpeg'}),'photo-'+i+'.jpg');
  return fetch(base+(options.path||'/api/memories'),{method:options.method||'POST',body:form,...(options.headers?{headers:options.headers}:{})});
}
test('photo uploads are oriented, sanitized, thumbnailed and linked to a dated moment',async t=>{
  const base=await serve(t),file=await image();
  const response=await upload(base,details,[file,file]);assert.equal(response.status,201);
  const moment=await response.json();assert.equal(moment.photos.length,2);
  const photo=moment.photos[0];assert.equal(photo.width,24);assert.equal(photo.height,32);
  const full=await fetch(base+photo.url);assert.equal(full.headers.get('content-type'),'image/webp');
  assert.match(full.headers.get('cache-control'),/no-store/);
  const decoded=await sharp(Buffer.from(await full.arrayBuffer())).metadata();
  assert.equal(decoded.exif,undefined);assert.equal(decoded.orientation,undefined);
  const thumb=await fetch(base+photo.thumbnailUrl);assert.equal(thumb.status,200);
  assert.equal((await sharp(Buffer.from(await thumb.arrayBuffer())).metadata()).format,'webp');
  const page=await (await fetch(base+'/api/memories')).json();assert.equal(page.items[0].photos.length,2);
});
test('photo edits retain chosen images, reject stale changes, and delete image data with the moment',async t=>{
  const base=await serve(t),file=await image();
  const first=await (await upload(base,details,[file,file])).json(),url='/api/memories/'+first.id;
  const update=await upload(base,{...details,version:1,keepPhotoIds:[first.photos[1].id]},[file],{method:'PUT',path:url});
  assert.equal(update.status,200);const edited=await update.json();assert.equal(edited.photos.length,2);assert.equal(edited.photos[0].id,first.photos[1].id);
  assert.equal((await fetch(base+first.photos[0].url)).status,404);
  const stale=await upload(base,{...details,version:1,keepPhotoIds:[]},[file],{method:'PUT',path:url});assert.equal(stale.status,409);
  assert.equal((await (await fetch(base+url)).json()).photos.length,2);
  const deleted=await fetch(base+url,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:2})});assert.equal(deleted.status,204);
  for(const photo of edited.photos)assert.equal((await fetch(base+photo.url)).status,404);
});
test('invalid photos, excessive uploads, foreign origins and cross-moment image IDs are rejected',async t=>{
  const base=await serve(t),file=await image();
  assert.equal((await upload(base,details,[Buffer.from('<svg onload="alert(1)"></svg>')])).status,400);
  assert.equal((await upload(base,details,[Buffer.alloc(10*1024*1024+1)])).status,413);
  assert.equal((await upload(base,details,Array(9).fill(file))).status,413);
  assert.equal((await upload(base,details,[file],{headers:{Origin:'https://example.com'}})).status,403);
  assert.equal((await (await fetch(base+'/api/memories')).json()).total,0);
  const first=await (await upload(base,details,[file])).json(),second=await (await upload(base,details,[file])).json();
  const hijack=await upload(base,{...details,version:1,keepPhotoIds:[second.photos[0].id]},[],{method:'PUT',path:'/api/memories/'+first.id});assert.equal(hijack.status,400);
  const duplicate=await upload(base,{...details,version:1,keepPhotoIds:[first.photos[0].id,first.photos[0].id]},[],{method:'PUT',path:'/api/memories/'+first.id});assert.equal(duplicate.status,400);
  assert.equal((await fetch(base+'/api/photos/not-an-id')).status,400);
});
test('photo bytes survive restart and read-only demo never opens personal photos',async t=>{
  const dir=mkdtempSync(path.join(tmpdir(),'timeline-photos-')),database=path.join(dir,'photos.sqlite');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store=openStore(database),data=await sharp(await image()).webp().toBuffer();
  const record=store.create(details,[{data,thumbnail:data,width:32,height:24}]);store.close();
  const reopened=openStore(database);try{assert.equal(reopened.get(record.id).photos.length,1);assert.deepEqual(Buffer.from(reopened.photo(record.photos[0].id).data),data);}finally{reopened.close();}
  const base=await serve(t,{database,demoMode:true});
  assert.equal((await fetch(base+record.photos[0].url)).status,404);
  assert.equal((await upload(base,details,[await image()])).status,403);
});
test('schema migration preserves existing version-one moments',()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'timeline-migration-')),database=path.join(dir,'legacy.sqlite');
  try {
    const legacy=new DatabaseSync(database);
    legacy.exec("CREATE TABLE memories(id INTEGER PRIMARY KEY,title TEXT,happenedOn TEXT,category TEXT,notes TEXT,version INTEGER DEFAULT 1,createdAt TEXT); PRAGMA user_version=1;");
    legacy.prepare('INSERT INTO memories(title,happenedOn,category,notes) VALUES(?,?,?,?)').run(details.title,details.happenedOn,details.category,details.notes);legacy.close();
    const store=openStore(database);try{const item=store.list().items[0];assert.equal(item.title,details.title);assert.deepEqual(item.photos,[]);}finally{store.close();}
  }finally{rmSync(dir,{recursive:true,force:true});}
});
