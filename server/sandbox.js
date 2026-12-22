const { randomBytes } = require('node:crypto');
const sharp = require('sharp');

// One process, no disk storage. Only allocate a database on explicit opt-in.
function sandboxes(create, origin, ttl = 15 * 60_000) {
  const sessions = new Map();
  const cookie = '__Host-timeline';
  const options = {httpOnly:true, secure:true, sameSite:'strict', path:'/'};
  let uploading = false;
  sharp.cache(false);
  sharp.concurrency(1);
  function drop(key, session) {
    sessions.delete(key);
    session.close();
  }
  function sweep() {
    for (const [key,s] of sessions) if (s.until <= Date.now()) drop(key,s);
  }
  const timer = setInterval(sweep, 10000);
  timer.unref();
  function route(req,res,next) {
    if (!req.path.startsWith('/api/')) return next();
    res.set({'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin'});
    const write = !['GET','HEAD'].includes(req.method);
    if (write && (req.get('Origin') !== origin || req.get('X-Timeline') !== 'demo'))
      return res.status(403).json({error:'Open the demo in its original tab.'});
    sweep();
    const key = req.headers.cookie?.match(/(?:^|; *)__Host-timeline=([a-f0-9]{64})(?:;|$)/)?.[1];
    const s = sessions.get(key);
    if (req.path === '/api/session' && req.method === 'POST') {
      if (s) return res.sendStatus(204);
      if (sessions.size >= 20) return res.status(503).json({error:'All editing sessions are busy. Please try later.'});
      const id = randomBytes(32).toString('hex');
      sessions.set(id,{...create(),until:Date.now()+ttl,version:randomBytes(16).toString('hex'),writes:0});
      return res.cookie(cookie,id,{...options,maxAge:ttl}).sendStatus(204);
    }
    if (!s) {
      if (write) return res.status(410).json({error:'Session ended. Reload to start again.'});
      return next();
    }
    if (write) {
      if (req.get('X-Session-Version') !== s.version)
        return res.status(409).json({error:'Session changed. Reload this tab.'});
      if (req.method === 'DELETE' && req.path === '/api/session') {
        drop(key,s);
        return res.clearCookie(cookie,options).sendStatus(204);
      }
      if (++s.writes > 60) return res.status(429).json({error:'Editing limit reached. Reset the demo.'});
      if (req.is('multipart/form-data')) {
        const length = Number(req.get('Content-Length'));
        if (!length || length > 10*1024*1024+65536)
          return res.status(413).json({error:'Choose a smaller upload (10 MB max).'});
        if (uploading) return res.status(429).json({error:'Another upload is processing. Try again shortly.'});
        uploading = true;
        res.once('close',()=>{uploading=false;});
      }
    }
    req.sessionVersion = s.version;
    req.expires = s.until;
    return s.app(req,res);
  }
  return {route,close(){clearInterval(timer);for(const [k,s] of sessions) drop(k,s);}};
}
module.exports = {sandboxes};
