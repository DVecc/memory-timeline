const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {createApp}=require('../app');
const sample={title:'First prototype',happenedOn:'2026-09-12',category:'Creative',notes:'A working idea.'};
async function serve(t,options={}) {
  const instance=createApp(options),server=instance.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));instance.close();});
  const base='http://127.0.0.1:'+server.address().port;
  return async(url,method='GET',body,headers={})=>{
    // Fetch controls Host itself; use the HTTP client for a real spoofed-host request.
    if(headers.Host) return new Promise((resolve,reject)=>{
      const request=require('node:http').request(base+url,{method,headers:{'Content-Type':'application/json',...headers}},response=>{
        let raw='';response.on('data',chunk=>raw+=chunk);
        response.on('end',()=>resolve({status:response.statusCode,body:JSON.parse(raw)}));
      });request.on('error',reject);request.end(JSON.stringify(body));
    });
    const response=await fetch(base+url,{method,headers:{'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})});
    return {status:response.status,headers:response.headers,body:response.status===204?null:await response.json()};
  };
}
test('create, read, edit and delete with stable versions',async t=>{
  const request=await serve(t);
  const created=await request('/api/memories','POST',sample);assert.equal(created.status,201);assert.equal(created.body.version,1);
  const url='/api/memories/'+created.body.id;
  assert.equal((await request(url)).body.title,sample.title);
  const updated=await request(url,'PUT',{...sample,title:'Updated',version:1});assert.equal(updated.body.version,2);
  assert.equal((await request(url,'DELETE',{version:2})).status,204);
  assert.equal((await request(url)).status,404);
});
test('stale clients cannot overwrite or delete newer data',async t=>{
  const request=await serve(t);const item=(await request('/api/memories','POST',sample)).body;
  const url='/api/memories/'+item.id;
  const results=await Promise.all([
    request(url,'PUT',{...sample,title:'Writer A',version:1}),
    request(url,'PUT',{...sample,title:'Writer B',version:1})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal((await request(url,'DELETE',{version:1})).status,409);
  assert.equal((await request(url)).body.version,2);
});
test('invalid dates, input, body size and pagination are rejected',async t=>{
  const request=await serve(t);
  for(const body of [{...sample,title:' '},{...sample,happenedOn:'2026-02-30'},{...sample,category:'Unknown'},{...sample,notes:'x'.repeat(2001)},[],null])
    assert.equal((await request('/api/memories','POST',body)).status,400);
  assert.equal((await request('/api/memories','POST','{')).status,400);
  assert.equal((await request('/api/memories','POST',{...sample,notes:'x'.repeat(18000)})).status,413);
  for(const query of ['limit=0','offset=-1','category=Bad','q[a]=b','limit=101'])
    assert.equal((await request('/api/memories?'+query)).status,400);
  assert.equal((await request('/api/memories/nope')).status,400);
  assert.equal((await request('/api/memories/123','PUT',{...sample,version:1})).status,404);
});
test('search, category filtering and pagination use the database',async t=>{
  const request=await serve(t);
  await request('/api/memories','POST',sample);
  await request('/api/memories','POST',{...sample,title:'A journey',category:'Travel',happenedOn:'2026-10-01'});
  const result=await request('/api/memories?limit=1');assert.equal(result.body.total,2);assert.equal(result.body.items[0].title,'A journey');
  assert.equal((await request('/api/memories?offset=1&limit=1')).body.items[0].title,sample.title);
  assert.equal((await request('/api/memories?q=WORKING&category=Creative')).body.total,1);
  assert.equal((await request('/api/memories?q=%27%20OR%201%3D1--')).body.total,0);
});
test('records survive closing and reopening the database',async()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'memory-'));const database=path.join(dir,'journal.sqlite');
  try{
    const first=createApp({database});first.close();
    const {openStore}=require('../store');const store=openStore(database);store.create(sample);store.close();
    const reopened=openStore(database);try{assert.equal(reopened.list().items[0].title,sample.title);}finally{reopened.close();}
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('public demo is read-only and cannot expose a personal database',async t=>{
  const dir=mkdtempSync(path.join(tmpdir(),'private-memory-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const database=path.join(dir,'journal.sqlite');const {openStore}=require('../store');const store=openStore(database);
  store.create({...sample,title:'PRIVATE RECORD'});store.close();
  const request=await serve(t,{database,demoMode:true});
  const all=await request('/api/memories');assert.equal(all.body.total,3);assert.ok(!JSON.stringify(all.body).includes('PRIVATE RECORD'));
  assert.equal((await request('/api/config')).body.demoMode,true);
  for(const method of ['POST','PUT','DELETE'])assert.equal((await request('/api/memories/1',method,{...sample,version:1})).status,403);
});
test('local writes reject foreign origins, unexpected hosts and non-JSON requests',async t=>{
  const request=await serve(t);
  assert.equal((await request('/api/memories','POST',sample,{Origin:'https://example.com'})).status,403);
  assert.equal((await request('/api/memories','POST',sample,{Host:'example.com'})).status,403);
  assert.equal((await request('/api/memories','POST',sample,{'Content-Type':'text/plain'})).status,415);
  const read=await request('/api/config');assert.match(read.headers.get('content-security-policy'),/frame-ancestors 'none'/);
});
