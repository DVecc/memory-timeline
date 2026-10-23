const path = require('node:path');
const fs = require('node:fs');
const { createApp } = require('./app');
const database = process.env.DATABASE_PATH || path.join(__dirname, '../data/memories.sqlite');
fs.mkdirSync(path.dirname(database), { recursive: true });
const host = process.env.HOST || '127.0.0.1';
if (!['127.0.0.1','localhost'].includes(host) && process.env.DEMO_MODE !== '1') {
  throw new Error('Public bindings require DEMO_MODE=1 (read-only synthetic demo).');
}
const { app, close } = createApp({ database, demoMode: process.env.DEMO_MODE === '1' });
const server = app.listen(Number(process.env.PORT || 4000), host, () => {
  console.log(`Memory Timeline: http://${host}:${server.address().port}`);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => { close(); process.exit(0); }));
}

