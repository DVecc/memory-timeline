const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const {createApp} = require('../app');
const origin='https://example.org';
async function setup(t,ttl){
  const app=createApp({demoMode:true,sandboxOrigin:origin,ttl});
  const server=app.app.listen(0,'127.0.0.1');
  t.after(()=>{server.close(); app.close();});
  await new Promise(resolve=>server.once('listening',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/api/';
  return async function visitor(){
    let cookie='', version='';
    async function request(path,method='GET',body,extra={}){
      const headers={cookie,origin,'X-Timeline':'demo','X-Session-Version':version,...extra};
      if(body && !(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
      return fetch(base+path,{method,body,headers});
    }
    const response=await request('session','POST',{});
    assert.equal(response.status,204);
    cookie=response.headers.get('set-cookie').split(';')[0];
    version=(await (await request('config')).json()).version;
    assert.ok(version);
    return request;
  };
}
test('sandbox isolates images and edits, rejects foreign writes and resets',async t=>{
  const visitor=await setup(t), a=await visitor(), b=await visitor();
  const entry={title:'Sample',category:'Life',happenedOn:'2026-12-20',notes:''};
  const data=new FormData();
  data.append('memory',JSON.stringify(entry));
  data.append('photos',new Blob([await sharp({create:{width:48,height:48,channels:3,background:'blue'}}).png().toBuffer()],{type:'image/png'}),'sample.png');
  const r=await a('memories','POST',data);
  const item=await r.json();
  assert.equal(r.status,201,JSON.stringify(item));
  for(const url of [item.photos[0].url,item.photos[0].thumbnailUrl]){
    assert.equal((await a(url.slice(5))).status,200);
    assert.equal((await b(url.slice(5))).status,404);
  }
  assert.equal((await b('memories/'+item.id)).status,404);
  assert.equal((await a('memories','POST',entry,{origin:'https://other.example'})).status,403);
  assert.equal((await a('memories/1','PUT',{...entry,version:1})).status,200);
  assert.equal((await a('memories/1','DELETE',{version:2})).status,204);
  assert.equal((await b('memories/1')).status,200);
  assert.equal((await a('session','DELETE',{})).status,204);
  assert.equal((await a('memories/'+item.id)).status,404);
  assert.equal((await a('memories','POST',entry)).status,410);
  assert.equal((await b('memories','POST',entry)).status,201);
});
test('expired cookie cannot write or retrieve its session',async t=>{
  const a=await (await setup(t,150))();
  await new Promise(resolve=>setTimeout(resolve,180));
  assert.equal((await (await a('config')).json()).demoMode,true);
  assert.equal((await a('session','DELETE',{})).status,410);
});
