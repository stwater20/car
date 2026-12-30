// All movement uses the game's normal controller or touch handlers. The
// telemetry hook is read only. The first run deliberately misses gate 1.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { setup, errors, padEmulator, play, frames } = require('./test_drive.cjs');

async function stages(p) {
  const click = s => p.locator(s).click();
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('formosa.rally')));
  const visible = () => p.evaluate(() => dev.traffic.some(t=>t.obj.root.visible));
  await click('#titleRally');
  assert.equal(await p.locator('#paths button').count(), 3);
  await click('#depart');
  await frames(p, 6);
  assert.equal(await visible(), false);
  await p.evaluate(play, { speed:24, seconds:5.6, lane:3.4 });
  assert.equal(await p.evaluate(() => dev.trip.charge), 3);
  await p.keyboard.press('r');
  await p.waitForFunction(() => dev.trip.charge === 7);
  assert.equal(await visible(), false);
  await p.keyboard.press('g');
  await p.locator('#citation').waitFor();
  assert.equal(await p.evaluate(() => dev.trip.charge), 12);
  await p.keyboard.press('j');
  await click('#free');
  assert(await visible());
  assert.equal(await saved(), null);
  await p.keyboard.press('j');
  assert.equal(await p.locator('#paths button').count(), 6);
  await click('#fareTab');
  assert.equal(await p.locator('#paths button').count(), 3);
  await click('#rallyTab');
  const ids=['rally-coast','rally-gorge','rally-ridge'];
  for (const [i,id] of ids.entries()){
    await click(i?'#rallyNext':'#depart');
    await frames(p, 8);
    assert.equal(await visible(), false);
    assert(await p.locator('#rallyCue').isVisible());
    assert.equal(await p.evaluate(()=>dev.trip.charge),0);
    const result=await p.evaluate(play,{speed:[36,31,30][i],seconds:82});
    assert.equal(result.state,'board',JSON.stringify(result.log.slice(-4)));
    const data=await saved(),row=data[id];
    assert.equal(data.runs,i+1);
    assert.equal(row.splits.length,[7,9,8][i]);
    assert.equal(row.splits.at(-1),row.time);
    assert.equal(row.stars,3,JSON.stringify(result.log));
    assert.equal(await p.evaluate(()=>dev.trip.charge),0);
    assert.equal(await p.evaluate(()=>dev.paceGhost.lastTime),row.time);
    assert.match(await p.locator('#summary').textContent(),/獲得[銅銀金]盃/);
    console.log(id,{seconds:row.time,stars:row.stars,offRoad:result.offRoad,impacts:result.impact});
    if(i===0){
      await click('#paceOpen');
      await click('[data-camera=follow]');
      await p.locator('#paceSeek').press('End');
      await frames(p,6);
      assert.equal(await visible(),false);
      await click('#paceClose');
      assert(await visible());
    }
  }
  await p.reload();
  await p.waitForFunction(()=>window.dev);
  await click('#titleRally');
  assert.match(await p.locator('#routeStars').textContent(),/9 \/ 9/);
  assert.match(await p.locator('#rallyRank').textContent(),/金盃/);
  await click('#journeyTab');
  assert.match(await p.locator('#routeStars').textContent(),/0 \/ 18/);
}

async function mobile(p){
  for(const [width,height] of [[320,568],[568,320],[390,844],[844,390]]){
    await p.setViewportSize({width,height});
    await p.locator('#titleRally').tap();
    assert(await p.locator('#rallyTab').isVisible());
    await p.locator('#routeClose').tap();
  }
  await p.evaluate(()=>{location.hash='rally-ridge';});
  await p.locator('#depart').waitFor();
  assert.equal(await p.locator('#routeName').textContent(),'山脊髮夾');
  await p.locator('#depart').tap();
  const gas=await p.locator('[data-k=gas]').boundingBox();
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:gas.x+gas.width/2,y:gas.y+gas.height/2}]});
  await p.waitForFunction(()=>dev.car.speed>6);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.locator('#pauseBtn').tap();
  await p.locator('#pTrips').tap();
  await p.locator('#free').tap();
  assert(await p.evaluate(()=>!dev.trip.active && !dev.trafficCtl.closed));
  console.log('Phone links, touch and exit passed');
}

(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await setup(b,{width:1120,height:700,mobile:false,init:padEmulator});
    await stages(p);await p.close();
    const m=await setup(b,{width:390,height:844,mobile:true});
    await mobile(m);
    assert.deepEqual(errors,[]);
  }finally{await b.close();}
})().catch(e=>{console.error(e,errors.slice(0,4));process.exitCode=1;});
