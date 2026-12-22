const express = require('express');
const path = require('node:path');
const { openStore } = require('./store');
const {parsePhotos,preparePhotos,maxPhotos,maxUploadBytes,badRequest} = require('./photos');
const categories = ['Life', 'Creative', 'Travel', 'Milestone'];
function validDate(value) {
  if (typeof value !== 'string' || !/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10) === value;
}
function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Expected a JSON object.';
  if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 100) return 'Title must contain 1–100 characters.';
  if (!validDate(body.happenedOn)) return 'Enter a real date between 1900 and 2199.';
  if (!categories.includes(body.category)) return 'Choose a supported category.';
  if (typeof body.notes !== 'string' || body.notes.length > 2000) return 'Notes must be text, at most 2,000 characters.';
  return null;
}
function createApp({database = ':memory:', demoMode = false, demoPhotos = [], sandboxOrigin, session = false, ttl} = {}) {
  const app = express();
  // Public demo never opens the supplied database: only synthetic in-memory records.
  const store = openStore(demoMode ? ':memory:' : database);
  const pool = demoMode && sandboxOrigin && !session
    ? require('./sandbox').sandboxes(()=>createApp({demoMode:true, session:true, sandboxOrigin, demoPhotos}),sandboxOrigin,ttl)
    : null;
  if (pool) app.use(pool.route);
  if (session) store.limitDemo();
  if (demoMode) {
    let index = 0;
    for (const memory of [
      {title:'The first working prototype',happenedOn:'2026-09-12',category:'Creative',notes:'A tiny idea became something I could use. Synthetic demo entry.'},
      {title:'A weekend by the water',happenedOn:'2026-08-03',category:'Travel',notes:'A slow afternoon, a notebook, and a new perspective. Synthetic demo entry.'},
      {title:'Learning something difficult',happenedOn:'2026-06-18',category:'Milestone',notes:'Small steps added up. Synthetic demo entry.'},
    ]) store.create(memory, demoPhotos[index++] || []);
  }
  app.disable('x-powered-by');
  app.use((req,res,next) => {
    res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
    if (req.path.startsWith('/api')) res.set('Cache-Control','no-store');
    if (!demoMode && !['127.0.0.1','localhost'].includes(req.hostname)) return res.status(403).json({error:'Local host required.'});
    if (['POST','PUT','DELETE','PATCH'].includes(req.method)) {
      if (demoMode && !session) return res.status(403).json({error:'This public demo is read-only. Run locally to add your own memories.'});
      const origin = req.get('Origin');
      if (!session && origin && origin !== `${req.protocol}://${req.get('Host')}`) return res.status(403).json({error:'Cross-origin writes are not allowed.'});
      const photoWrite = ['POST','PUT'].includes(req.method) && /^\/api\/memories(?:\/\d+)?$/.test(req.path) && req.is('multipart/form-data');
      if (!req.is('application/json') && !photoWrite) return res.status(415).json({error:'Use JSON or a photo upload form.'});
    }
    next();
  });
  app.use(express.json({limit:'16kb',strict:true}));
  app.get('/health',(_req,res)=>res.json({ok:true}));
  app.get('/api/config',(_req,res)=>res.json({demoMode:demoMode && !session,interactive:!!pool || session,version:_req.sessionVersion,remainingMs:session ? _req.expires-Date.now() : undefined,categories,maxPhotos,maxUploadBytes}));
  app.get(['/api/photos/:photoId','/api/photos/:photoId/thumbnail'],(req,res)=>{
    if (!/^[1-9]\d*$/.test(req.params.photoId) || !Number.isSafeInteger(+req.params.photoId)) return res.status(400).json({error:'Invalid photo ID.'});
    const photo=store.photo(+req.params.photoId,req.path.endsWith('/thumbnail'));
    if (!photo) return res.status(404).json({error:'Photo not found.'});
    res.set({'Content-Type':'image/webp','Cache-Control':'private, no-store','Content-Disposition':'inline'}).send(Buffer.from(photo.data));
  });
  app.get('/api/memories',(req,res)=>{
    const {q='',category='',limit='50',offset='0'}=req.query;
    if (typeof q !== 'string' || q.length > 100 || typeof category !== 'string' || (category && !categories.includes(category)) ||
        typeof limit !== 'string' || !/^\d+$/.test(limit) || +limit < 1 || +limit > 100 ||
        typeof offset !== 'string' || !/^\d+$/.test(offset) || !Number.isSafeInteger(+offset))
      return res.status(400).json({error:'Invalid search, category or pagination.'});
    res.json(store.list({q:q.trim(),category,limit:+limit,offset:+offset}));
  });
  function validatePhotoSelection(body,existing,files) {
    const ids=body.keepPhotoIds;
    if(ids!==undefined && (!Array.isArray(ids) || ids.some(id=>!Number.isSafeInteger(id)||id<1) || new Set(ids).size!==ids.length))
      throw badRequest('Invalid photo selection.');
    const existingIds=(existing?.photos||[]).map(photo=>photo.id);
    if(ids?.some(id=>!existingIds.includes(id))) throw badRequest('A selected photo does not belong to this moment.');
    if((ids??existingIds).length+(files||[]).length>maxPhotos) throw badRequest('Choose up to 8 photos per moment.');
  }
  app.post('/api/memories',parsePhotos,async(req,res,next)=>{
    try {
      const error=validate(req.body); if(error) return res.status(400).json({error});
      validatePhotoSelection(req.body,null,req.files);
      const photos=await preparePhotos(req.files,session);
      if(session && store.list({limit:1}).total >= 25) return res.status(413).json({error:'Limit of 25 moments. Delete a moment or reset.'});
      const memory=store.create({...req.body,title:req.body.title.trim()},photos);
      res.location('/api/memories/'+memory.id).status(201).json(memory);
    } catch(error) {next(error);}
  });
  app.param('id',(req,res,next,id)=>{
    if (!/^[1-9]\d*$/.test(id)||!Number.isSafeInteger(+id)) return res.status(400).json({error:'Invalid memory ID.'});
    req.memoryId=+id; next();
  });
  app.get('/api/memories/:id',(req,res)=>{
    const item=store.get(req.memoryId); if(!item) return res.status(404).json({error:'Memory not found.'}); res.json(item);
  });
  function conflict(req,res) {
    const exists=!!store.get(req.memoryId);
    res.status(exists?409:404).json({error:exists?'This memory changed. Reload it before trying again.':'Memory not found.'});
  }
  app.put('/api/memories/:id',parsePhotos,async(req,res,next)=>{
    try {
    const error=validate(req.body);
    if(error||!Number.isSafeInteger(req.body.version)||req.body.version<1) return res.status(400).json({error:error||'A positive version is required.'});
    const current=store.get(req.memoryId);
    if(!current) return conflict(req,res);
    if(current.version!==req.body.version) return conflict(req,res);
    validatePhotoSelection(req.body,current,req.files);
    const photos=await preparePhotos(req.files,session);
    const item=store.update(req.memoryId,req.body.version,{...req.body,title:req.body.title.trim()},req.body.keepPhotoIds??null,photos);
    if(item) return res.json(item); conflict(req,res);
    } catch(error) {next(error);}
  });
  app.delete('/api/memories/:id',(req,res)=>{
    const version=req.body?.version;
    if(!Number.isSafeInteger(version)||version<1) return res.status(400).json({error:'A positive version is required.'});
    if(store.remove(req.memoryId,version)) return res.status(204).end(); conflict(req,res);
  });
  app.use('/api',(_req,res)=>res.status(404).json({error:'Endpoint not found.'}));
  app.use(express.static(path.join(__dirname,'../public')));
  app.use((_req,res)=>res.status(404).json({error:'Not found.'}));
  app.use((error,_req,res,_next)=>{
    if(session && error.errcode===13) return res.status(413).json({error:'Session full (5 MiB). Delete photos or reset.'});
    if(error.name==='MulterError') return res.status(413).json({error:'Choose up to 8 photos totaling 10 MB or less, with one set of moment details.'});
    if(error.status && [400,413,415].includes(error.status)) return res.status(error.status).json({error:error.message});
    const status=error.type==='entity.too.large'?413:error.type==='entity.parse.failed'?400:500;
    if(status===500) console.error(error);
    res.status(status).json({error:status===413?'Request too large.':status===400?'Invalid JSON.':'Unexpected server error.'});
  });
  return {app,close:()=>{pool?.close();store.close();}};
}
module.exports={createApp,validDate};

