// Exercise live lighting, control priorities and both touch layouts in Chrome.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright-core');
const park=require('./test_parking.cjs'),road=require('./test_drive.cjs');
const wait=p=>road.frames(p,5);

async function check(browser,highway,mobile){
  const name=highway?'drive':'park';
  console.log('Opening',name,mobile?'touch':'keyboard');
  const p=highway?await road.setup(browser,{width:mobile?390:1180,height:mobile?844:720,mobile,init:road.padEmulator}):await park.open(browser,'dev',mobile);
  const key=k=>p.keyboard.press(k);
  const shot=async id=>{
    if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,name+'-'+id+'.png')});
  };
  const lamps=()=>p.evaluate(()=>{
    const l=dev.roadLamps;
    return {mode:l.mode,power:l.intensity,warning:l.warning};
  });
  await key('o');await p.locator('[data-option=rain]').click();await key('Escape');
  if(highway){
    await p.evaluate(()=>dev.applyTime(3));
    await p.locator('#go').click();
  }else await p.evaluate(()=>dev.startLevel(dev.LEVELS.findIndex(x=>x.id==='night')));
  await wait(p);
  const normal=await lamps();
  assert.equal(normal.mode,0);assert(normal.power>0);
  if(mobile){
    for(const [width,height] of [[390,844],[844,390],[320,568],[667,375],[568,320],[390,844],[667,375]]){
      if(width===568){
        await key('o');await p.locator('[data-pref=left]').tap();await key('Escape');
      }
      await p.setViewportSize({width,height});await wait(p);
      await p.locator('#beamMode').tap();
      await p.locator('#hazards').tap();await wait(p);
      assert((await lamps()).warning);
      await shot((await p.evaluate(()=>dev.club.pref.left)?'left-':'mobile-')+width);
      await p.locator('#hazards').tap();
      for(const id of ['horn','toss','beamMode','hazards']){
        assert(await p.locator('#'+id).evaluate(b=>{
          const r=b.getBoundingClientRect();
          return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&
            b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
        }),name+' '+width+' '+id);
      }
      console.log('  Touch controls',width,height);
    }
  }else{
    if(!highway){
      // The keyboard strip fades after eight seconds, but must fit at launch.
      for(const width of [1100,1141,1180,1280,1360,1440,1641,1920]){
        await p.setViewportSize({width,height:720});
        assert(await p.evaluate(()=>{
          const rect=id=>document.getElementById(id).getBoundingClientRect();
          const keys=rect('keys'),controls=rect('roadActions');
          return !keys.width || keys.bottom<=controls.top || keys.left>=controls.right;
        }),'Overlapping parking key guide at '+width);
      }
      await p.setViewportSize({width:1100,height:680});await wait(p);
    }
    await shot('auto');
    await key('i');await wait(p);assert.equal((await lamps()).mode,1);
    await key('i');await wait(p);assert((await lamps()).power>normal.power);
    await key('v');await p.waitForFunction(()=>dev.roadLamps.capture()&4);
    await shot('high');
    await p.waitForFunction(()=>!(dev.roadLamps.capture()&4));
    await p.waitForFunction(()=>dev.roadLamps.capture()&4);
    await key('Escape');await key('i');await key('v');await wait(p);
    assert.equal((await lamps()).mode,2);assert((await lamps()).warning);
    await key('Escape');await key('v');await wait(p);
    assert(!(await lamps()).warning);
    await p.keyboard.down('w');
    await p.waitForFunction(()=>Math.abs(dev.car.speed??dev.car.v)>1.4);
    await p.keyboard.up('w');await shot('moving');
    await key('c');await key('c');await wait(p);await shot('cockpit');
    if(highway){
      await p.evaluate(()=>dev.snap(dev.landmarks.gallery));
      await p.evaluate(()=>inputPad({buttons:{10:1,11:1}}));
      await wait(p);
      await p.evaluate(()=>inputPad({}));await wait(p);
      assert.equal((await lamps()).mode,0);assert((await lamps()).warning);
      await p.evaluate(()=>{dev.applyTime(1);dev.climate.setMode('clear');});
      await wait(p);assert((await lamps()).power>0);
      await shot('gallery');
      await p.evaluate(()=>dev.snap(dev.landmarks.city));await wait(p);
      assert.equal((await lamps()).power,0);
    }else{
      await p.evaluate(()=>dev.ex.startExam(0,false));
      await p.locator('#inGo').click();await key('i');await key('v');await wait(p);
      assert(await p.locator('#hazards').isHidden());
      assert.equal((await lamps()).power,0);
      assert(!(await lamps()).warning);
      assert.equal(await p.evaluate(()=>dev.ex.X.sig),0);
    }
    const mode=(await lamps()).mode;
    await p.reload();await p.waitForFunction(()=>!!window.dev);
    assert.equal((await lamps()).mode,mode);
    assert(!(await lamps()).warning);
  }
  await p.close();
  assert.deepEqual(highway?road.errors:park.errors,[]);
  console.log(name,mobile?'Mobile':'Keyboard','passed');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const mobile of [false,true])for(const highway of [false,true]){
      if(process.env.CASE&&process.env.CASE!==(highway?'drive':'park')+(mobile?'-mobile':''))continue;
      await check(browser,highway,mobile);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e,park.errors.slice(0,2),road.errors.slice(0,2));process.exitCode=1;});
