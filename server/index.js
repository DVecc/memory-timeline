const path = require('node:path');
const fs = require('node:fs');
const { createApp } = require('./app');
const database = process.env.DATABASE_PATH || path.join(__dirname, '../data/memories.sqlite');
fs.mkdirSync(path.dirname(database), { recursive: true });
const host = process.env.HOST || '127.0.0.1';
if (!['127.0.0.1','localhost'].includes(host) && process.env.DEMO_MODE !== '1') {
  throw new Error('Public bindings require DEMO_MODE=1 (synthetic demo).');
}
async function landscapes() {
  const sharp = require('sharp');
  const { preparePhotos } = require('./photos');
  const scenes = [
    ['#42275e','#ff9472','#392357',720],
    ['#147996','#ffe9ab','#104662',310],
    ['#152454','#988ccc','#192646',550]
  ];
  return Promise.all(scenes.map(async ([sky, horizon, ridge, x]) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="720">
      <defs><linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="${sky}"/><stop offset=".64" stop-color="${horizon}"/>
        <stop offset="1" stop-color="${sky}"/></linearGradient></defs>
      <rect width="1080" height="720" fill="url(#sky)"/>
      <circle cx="${x}" cy="232" r="84" fill="#fff4d5"/>
      <g fill="${ridge}">
        <path opacity=".48" d="M0 400 L230 194 490 387 810 274 1080 430 V460 H0Z"/>
        <path d="M0 260 Q280 480 515 464 H0Z M1080 187 Q910 420 630 464 H1080Z"/>
        <path d="M0 520 Q180 620 740 720 H0Z M1080 560 L600 720 H1080Z"/>
      </g>
      <path stroke="#fff4d5" stroke-width="5" opacity=".8"
        d="M${x-62} 478 h124 m-95 18 h72 m-55 24 h46 m-40 26 h22"/>
    </svg>`;
    return preparePhotos([{buffer: await sharp(Buffer.from(svg)).png().toBuffer()}]);
  }));
}

async function start() {
  const demoPhotos = process.env.DEMO_MODE === '1' ? await landscapes() : [];
  const sandboxOrigin = process.env.RENDER_EXTERNAL_URL;
  const { app, close } = createApp({ database, demoPhotos, sandboxOrigin, demoMode: process.env.DEMO_MODE === '1' });
  const server = app.listen(Number(process.env.PORT || 4000), host, () => {
    console.log(`Memory Timeline: http://${host}:${server.address().port}`);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => server.close(() => { close(); process.exit(0); }));
  }
}
start().catch(error => { console.error(error); process.exitCode = 1; });
