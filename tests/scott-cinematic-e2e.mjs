// Decorative motion only; synthetic data, with every backend request intercepted.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, extname} from 'node:path';
import {chromium,webkit} from 'playwright';
const root=resolve(import.meta.dirname,'..');
const source=await readFile(resolve(root,'tests/scott-e2e.mjs'),'utf8');
const fixture=new Function(source.slice(source.indexOf('function freshFixture()'),source.indexOf('let state = freshFixture()'))+'return freshFixture();')();
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://local').pathname;const file=resolve(root,'.'+(path.endsWith('/')?path+'index.html':path));if(!file.startsWith(root+'/'))throw Error();const data=await readFile(file);res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp4':'video/mp4','.webm':'video/webm','.jpg':'image/jpeg','.webp':'image/webp'})[extname(file)]||'application/octet-stream');res.end(data);}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=process.env.SCOTT_VISUAL_URL||`http://127.0.0.1:${server.address().port}/scott/`;
const engines=process.env.SCOTT_BROWSER_CHANNEL?[['chrome',()=>chromium.launch({channel:process.env.SCOTT_BROWSER_CHANNEL})]]:[['chromium',()=>chromium.launch({args:['--enable-unsafe-swiftshader']})],['webkit',()=>webkit.launch()]];
await mkdir(resolve(root,'.playwright/scott-cinematic'),{recursive:true});
const TODAY=new Date().toDateString();
// motion: the live street. film: a phone without WebGL2 keeps the filmed loop. The rest must stay completely still.
const MODES=['motion','film','opening','reduced','save-data','paused'];
try{
 for(const [engine,launch] of engines){
  const browser=await launch();
  for(const mode of MODES){
   const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:mode==='reduced'?'reduce':'no-preference'});
   let videoRequests=0,writes=0;const errors=[];
   await context.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.hostname.endsWith('.workers.dev')){if(req.method()==='GET'&&u.pathname==='/state')return route.fulfill({json:fixture});writes++;return route.abort();}if(/\.(mp4|webm)$/.test(u.pathname))videoRequests++;if(u.origin===new URL(base).origin)return route.continue();return route.abort();});
   await context.addInitScript(({mode,TODAY})=>{
    if(!localStorage.getItem('scott_token')){localStorage.setItem('scott_token','synthetic-preview-only');if(mode!=='opening')localStorage.setItem('scott_film_open',TODAY);if(mode==='paused')localStorage.setItem('scott_motion_paused','1');}
    if(mode==='save-data')Object.defineProperty(navigator,'connection',{value:{saveData:true,addEventListener(){}}});
    if(mode==='film'){const real=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...rest){return kind==='webgl2'?null:real.call(this,kind,...rest);};}
   },{mode,TODAY});
   const page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
   const shot=name=>page.screenshot({path:resolve(root,`.playwright/scott-cinematic/${engine}-${name}.png`)});
   await page.goto(base,{waitUntil:'commit'});
   const video=page.locator('#ambient-video'),button=page.locator('#motion-toggle');
   const moving=()=>page.evaluate(async()=>{const a=window.street.state.clock;await new Promise(r=>setTimeout(r,400));return window.street.state.clock>a;});
   if(mode==='opening'){
    // tap where a dose's one-tap button sits underneath: the film ends and nothing is recorded
    await page.waitForFunction(()=>window.street?.filming&&document.querySelector('[data-act="quicklog"],.dose'));
    const spot=await page.evaluate(()=>{const r=document.querySelector('[data-act="quicklog"],.dose').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});
    await shot('opening');await page.mouse.click(spot.x,spot.y);
    await page.waitForFunction(()=>!window.street.filming);
    await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>document.querySelector('#sheet').inert),true,'the skipping tap opened nothing');assert.equal(await page.locator('#moment').isHidden(),true);
    assert.equal(await page.evaluate(()=>document.querySelector('.cinema-frame').className.includes('wide')||document.documentElement.classList.contains('curtain')),false);
    await page.reload();await page.waitForFunction(()=>window.street);assert.equal(await page.evaluate(()=>window.street.filming),false,'once a day');
    // the finale, on request, returns the page exactly as it was
    await page.goto(base+'?film=done');await page.waitForFunction(()=>window.street?.filming);await page.waitForTimeout(1500);await shot('finale');
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!window.street.filming);assert.equal(await page.evaluate(()=>document.querySelector('.cinema-frame').style.clipPath),'');
   }else{
    await page.getByRole('tab',{name:'Today',exact:true}).waitFor();await page.evaluate(()=>document.fonts.ready);
    if(mode==='motion'){
     await page.waitForFunction(()=>window.street?.playing);assert.equal(await moving(),true);assert.equal(videoRequests,0,'the live street replaces the film download');
     await button.click();await page.waitForFunction(()=>!window.street.playing);assert.equal(await moving(),false);assert.equal(await button.textContent(),'Play background');
     await button.click();await page.waitForFunction(()=>window.street.playing);await shot('mobile-synthetic');
     // Short Today pages may leave part of the hero visible even at the bottom: make sure it is really off screen.
     await page.evaluate(()=>{document.body.style.minHeight=`${innerHeight*3}px`;scrollTo(0,document.body.scrollHeight);});
     await page.waitForFunction(()=>document.querySelector('#street-canvas').getBoundingClientRect().bottom<=0&&!window.street.playing);
     await page.evaluate(()=>{document.body.style.minHeight='';scrollTo(0,0);});await page.waitForFunction(()=>window.street.playing);
     await page.setViewportSize({width:1440,height:1000});await shot('desktop-synthetic');
     for(const label of ['Stacks','Labs','Progress','More']){await page.getByRole('tab',{name:label,exact:true}).click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
     await button.click();await page.reload();await page.waitForFunction(()=>window.street);await page.waitForTimeout(700);assert.equal(await moving(),false,'pause survives a reload');assert.equal(await button.textContent(),'Play background');
    }else if(mode==='film'){
     await page.waitForFunction(()=>document.querySelector('#ambient-video').getAttribute('src'));assert.equal(await page.evaluate(()=>!!window.street),false);
     if(engine!=='webkit'){await page.waitForFunction(()=>document.querySelector('#ambient-video').currentTime>0.1);await button.click();await page.waitForFunction(()=>document.querySelector('#ambient-video').paused);}
     assert.equal(await video.evaluate(v=>v.muted&&v.loop&&v.playsInline),true);
    }else{
     await page.waitForLoadState('networkidle');await page.waitForTimeout(700);assert.equal(await video.getAttribute('src'),null);assert.equal(videoRequests,0);assert.equal(await video.evaluate(v=>v.paused),true);
     assert.equal(await button.textContent(),mode==='paused'?'Play background':'Motion off');
     assert.equal(await page.evaluate(()=>!!window.street),mode!=='save-data','data saving downloads no street');
     if(mode!=='save-data')assert.equal(await moving(),false);
     assert.equal(await page.evaluate(()=>window.street?.allowed??false),false,'no film may start');
     await shot(mode+'-synthetic');
    }
   }
   assert.deepEqual(errors,[]);assert.equal(writes,0);await context.close();console.log(`PASS ${engine} ${mode}`);
  }
  await browser.close();
 }
}finally{await new Promise(r=>server.close(r));}
