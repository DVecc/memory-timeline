// Optional: npm install --no-save playwright (in server/), then install its Chromium browser.
// This starts isolated in-memory apps and never opens your personal database.
const {chromium}=require(require.resolve('playwright',{paths:[__dirname+'/../server',...require.resolve.paths('playwright')]}));
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sharp=require('../server/node_modules/sharp');
const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'timeline-ui-'));
const fixture=path.join(temp,'photo.png');
const {createApp}=require('../server/app');
(async()=>{
  const running=[];let browser;
  async function serve(options){const instance=createApp(options),server=instance.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));running.push({server,...instance});return 'http://127.0.0.1:'+server.address().port;}
  try{
    await sharp({create:{width:160,height:120,channels:3,background:'#a48abc'}}).png().toFile(fixture);
    const demo=await serve({demoMode:true}),local=await serve({});
    browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});
    const page=await browser.newPage({viewport:{width:1440,height:1150}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(demo);await page.waitForSelector('.memory');
    assert.equal(await page.locator('.memory').count(),3);
    assert.equal(await page.locator('#new-memory').isVisible(),false);
    const docs=path.join(__dirname,'../docs');fs.mkdirSync(docs,{recursive:true});
    await page.screenshot({path:path.join(docs,'demo-desktop.png'),fullPage:true});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.screenshot({path:path.join(docs,'demo-mobile.png'),fullPage:true});
    await page.goto(local);await page.getByRole('button',{name:'+ Add photos',exact:true}).click();
    await page.locator('#memory-photos').setInputFiles(fixture);
    await page.getByLabel('Caption optional',{exact:true}).fill('A browser-tested memory');
    await page.getByLabel('When was it?').fill('2026-10-22');
    await page.getByLabel('The story behind it optional',{exact:true}).fill('<script>literal text, never HTML</script>');
    await page.getByRole('button',{name:'Save moment',exact:true}).click();
    await page.waitForSelector('.memory');
    assert.ok((await page.locator('.memory').textContent()).includes('<script>literal text'));
    await page.reload();await page.waitForSelector('.memory');
    await page.getByRole('button',{name:'Edit A browser-tested memory',exact:true}).click();
    await page.getByLabel('Caption optional',{exact:true}).fill('An edited memory');
    await page.getByRole('button',{name:'Save moment',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('.memory h3')?.textContent==='An edited memory');
    await page.getByRole('searchbox').fill('does not match');await page.getByRole('button',{name:'Search',exact:true}).click();await page.waitForSelector('.empty');
    await page.getByRole('searchbox').fill('');await page.getByRole('button',{name:'Search',exact:true}).click();await page.waitForSelector('.memory');
    await page.getByRole('button',{name:'Delete An edited memory',exact:true}).click();
    await page.getByRole('button',{name:'Delete moment',exact:true}).click();await page.waitForSelector('.empty');
    assert.deepEqual(errors,[]);
    console.log('PASS: photo upload, demo desktop/mobile, no horizontal overflow, create, literal HTML text, reload, edit, search, delete; zero browser errors');
  }finally{
    if(browser)await browser.close();
    fs.rmSync(temp,{recursive:true,force:true});
    for(const instance of running){await new Promise(resolve=>instance.server.close(resolve));instance.close();}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
