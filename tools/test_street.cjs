// All interactions use the same DOM and keyboard inputs as players. The
// #dev interface only chooses starting points and reads the car/road state.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
const {setup,frames,errors,play,padEmulator}=require('./test_drive.cjs');
async function run(b,mobile){
 const p=await setup(b,{width:mobile?390:1360,height:mobile?844:800,mobile});
 p.setDefaultTimeout(26000);
 const L=s=>p.locator(s),click=s=>mobile?L(s).tap():L(s).click(),k=p.keyboard;
 const shot=async tag=>{
   await frames(p,5);
   if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,(mobile?'touch-':'live-')+tag+'.png')});
 };
 const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('formosa.career')));
 const leave=async()=>{
   await L('#stepOut').waitFor();if(mobile)await click('#stepOut');else await k.press('e');
   await p.waitForFunction(()=>dev.state==='foot');
 };
 try{
   for(const type of mobile?['wash']:['fuel','wash','repair']){
     await p.evaluate(t=>dev.roads.go(t),type);
     await shot('lot-'+type);await leave();
     const start=await p.evaluate(()=>dev.cityLife.position);
     assert(await L('#useBay').isVisible(),type);
     await click('#doorL');await click('#deck');
     await p.waitForTimeout(420);await shot('doors-'+type);
     assert.equal(await L('#deck').getAttribute('aria-pressed'),'true');
     await click('#useBay');await p.waitForTimeout(700);await shot(type);
     await p.waitForFunction(()=>document.querySelector('#walkStatus').textContent.includes('完成'));
     if(type==='repair'){
       await click('#oilBay');
       await p.waitForFunction(()=>document.getElementById('walkStatus').textContent.includes('保養完成'));
     }
     if(!mobile){
       await k.down('a');await p.waitForTimeout(420);await k.up('a');
       const newPos=await p.evaluate(()=>dev.cityLife.position);
       console.log(type,start,newPos);
       assert(Math.hypot(start.x-newPos.x,start.z-newPos.z)>.07);
     }
     if(await L('#walkView').textContent()==='回車旁'){
       await click('#walkView');await p.waitForFunction(()=>document.querySelector('#walkView').textContent==='看車');
     }
     await click('#getIn');await p.waitForFunction(()=>dev.state==='drive');
   }
   if(!mobile){
     const items=await saved();assert.equal(items.history.length,4);
     await p.evaluate(()=>dev.snap(dev.cityLife.marks.speedPoint-20));
     await frames(p,3);await k.down('w');
     await p.waitForFunction(()=>JSON.parse(localStorage.getItem('formosa.career')).history.some(r=>r.label.includes('定點超速')));
     await k.up('w');await shot('speed');
     if(process.argv.includes('--tow')){
       await p.evaluate(()=>dev.snap(dev.cityLife.marks.speedPoint-30));
       await leave();await shot('tow-start');
       await p.waitForFunction(()=>document.getElementById('walkStatus').textContent.includes('違停開單'));
       await shot('parking-ticket');
       await p.waitForFunction(()=>document.getElementById('walkStatus').textContent.includes('拖吊作業'));
       await p.waitForTimeout(2190);await shot('tow');
       await p.waitForFunction(()=>dev.state==='drive');
       assert((await saved()).history.some(x=>x.label.includes('拖吊')));
       assert(await p.evaluate(()=>dev.roads.query(dev.car.x,dev.car.z).lot));
     }
     console.log((await saved()).history);
   }
   assert.deepEqual(errors,[]);console.log(mobile?'Mobile':'Desktop','walking, doors, service and re-entry passed');
 }catch(e){
   console.error(e,errors,await p.evaluate(()=>[dev.state,dev.car.speed,dev.car.x,dev.car.z,document.body.innerText.slice(-350)]));
   await shot('fail');throw e;
 }finally{await p.close();}
}
async function enforcement(b,wrong){
 const p=await setup(b,{width:1360,height:800,mobile:false,init:padEmulator});
 try{
   await p.locator('#go').click();
   await p.evaluate(reverse=>dev.snap(reverse?605:dev.cityLife.marks.enter-26),wrong);
   await frames(p,5);
   // Keep going straight at the port junction. Its district road overlaps
   // the ring between the speed cameras, but must not cancel the reading.
   const r=await p.evaluate(play,wrong?{speed:12,seconds:7,lane:-2.6}:{speed:33,seconds:12,lane:2.6});
   const history=await p.evaluate(()=>JSON.parse(localStorage.getItem('formosa.career'))?.history||[]);
   const ticket=history.find(x=>x.label.includes(wrong?'持續逆向':'區間超速'));
   assert.equal(ticket?.cash,wrong?-560:-650,JSON.stringify([history,r.log]));
   await p.keyboard.down('Space');await p.waitForFunction(()=>dev.car.speed<.24);await p.keyboard.up('Space');
   if(wrong)await p.waitForFunction(()=>document.getElementById('streetRule').textContent.includes('攔查完成'));
   console.log(ticket.label,ticket.cash);
   assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
   for(const wrong of [false,true])await enforcement(browser,wrong);
   for(const mobile of [false,true])await run(browser,mobile);
 }
 finally{await browser.close();}
})().catch(e=>{console.error(e,errors);process.exitCode=1;});
