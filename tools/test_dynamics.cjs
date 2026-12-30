// Run with --built to verify the Pages output. All speed changes use the
// actual keyboard, captured touch pointers or a standard virtual controller.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const parking = require('./test_parking.cjs');
const drive = require('./test_drive.cjs');
const shot = async (p, name) => {
  if (process.env.SHOTS) {
    await drive.frames(p, 4);
    await p.screenshot({path:path.join(process.env.SHOTS, name+'.png')});
  }
};
async function settings(p) {
  await p.keyboard.press('o');
  await p.locator('#club [data-option=smooth]').click();
  await p.locator('#club [data-option=rain]').click();
  await p.keyboard.press('Escape');
}
async function touchPedal(p, key) {
  const target=p.locator('.tb[data-k='+key+']');
  const r=await target.boundingBox();
  const cdp=await p.context().newCDPSession(p);
  const point={id:1,x:r.x+r.width/2,y:r.y+r.height/2};
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',point);
  await send('touchMove',{...point,y:point.y-56});
  await p.waitForFunction(()=>document.querySelector('.tb.act[data-pressure]'));
  const pct=parseInt(await target.getAttribute('data-pressure'));
  assert(pct>=12 && pct<70);
  await send('touchEnd');
  await p.waitForFunction(()=>!document.querySelector('.tb.act'));
}
async function park(b) {
  const p=await parking.open(b,'dev',true);
  await settings(p);
  await p.evaluate(()=>dev.startLevel(dev.LEVELS.findIndex(x=>x.id==='gas')));
  if(!await p.locator('#radarMap').isVisible())await p.locator('#mapToggle').tap();
  await p.locator('#radarMap').tap();
  assert.equal(await p.locator('#radarMap').getAttribute('aria-pressed'),'true');
  await touchPedal(p,'fwd');
  await p.keyboard.down('w');
  await p.waitForFunction(()=>dev.ride.count>0 && dev.car.v>1.48);
  assert((await p.evaluate(()=>dev.car.v))<=1.5);
  await p.keyboard.down('Shift');
  await p.waitForFunction(()=>dev.car.v<.29 && dev.car.v>.27);
  await p.keyboard.up('w');await p.keyboard.up('Shift');
  await shot(p,'park-map');
  await p.keyboard.press('n');
  assert.equal(await p.locator('#radarMap').getAttribute('aria-pressed'),'false');
  await p.reload();await p.waitForFunction(()=>!!window.dev);
  assert.equal(await p.evaluate(()=>dev.club.pref.response),'smooth');
  await p.close();
  assert.deepEqual(parking.errors,[]);
  console.log('Parking close-up, rain spray, touch, custom throttle, 1 km/h creep and persistence passed');
}
async function road(b) {
  const p=await drive.setup(b,{width:1250,height:740,mobile:false,init:drive.padEmulator});
  await settings(p);
  await p.locator('#go').click();
  await p.keyboard.press('l');
  await p.keyboard.down('w');await p.keyboard.down('Shift');
  await p.waitForFunction(()=>dev.car.speed>10.65 && dev.ride.count>0);
  await drive.frames(p,16);
  const speed=await p.evaluate(()=>dev.car.speed*3.6);
  assert(speed>38&&speed<=40.1);
  assert.equal(await p.evaluate(()=>dev.car.boosting),false);
  await p.keyboard.up('w');await p.keyboard.up('Shift');
  await shot(p,'limit');
  await p.keyboard.press('n');
  await p.locator('#guidePlaces button').first().click();
  const x=await p.evaluate(()=>dev.car.x);
  await shot(p,'atlas');
  assert.equal(await p.evaluate(()=>dev.car.x),x);
  await p.locator('#guideSet').click();
  await p.waitForFunction(()=>dev.atlas.destination && dev.atlas.pin.visible);
  // Simulate another tab saving a stamp after setting the destination.
  await p.evaluate(()=>localStorage.setItem('formosa.stamps',JSON.stringify({4:123})));
  // The controller needs one neutral poll after a dialog to release its safety lock.
  await drive.frames(p,4);
  console.log('Rain limiter',speed,'Destination',await p.evaluate(()=>dev.atlas.destination));
  // Follow the road in free drive, braking only as the pin approaches.
  const arrival=await p.evaluate(async()=>{
    const {atlas,car,road,at,M,SEG}=dev;
    const target=atlas.destination.i, start=performance.now();
    while(atlas.destination && performance.now()-start<53000){
      const q=at(),next=road(q.i+5);
      const dx=next.x+next.nx*3.25-car.x,dz=next.z+next.nz*3.25-car.z;
      const diff=car.heading-Math.atan2(dx,dz);
      const turn=Math.max(-1,Math.min(1,Math.sin(diff)*car.speed*car.speed/75+.15*car.w));
      const axis=Math.sign(turn)*(.10+.90*Math.pow(Math.abs(turn),1/1.32));
      const dist=((target-q.t+M*1.5)%M-M/2)*SEG;
      inputPad({axis,buttons:dist<9?{0:1,6:car.speed>2?1:0}:{7:1}});
      await new Promise(requestAnimationFrame);
    }
    inputPad({});
    return {arrived:!atlas.destination,stamps:JSON.parse(localStorage.getItem('formosa.stamps')||'{}'),
      speed:car.speed,at:at().t,side:at().side,state:dev.state};
  });
  assert(arrival.arrived && arrival.stamps[1],JSON.stringify(arrival));
  assert.equal(arrival.stamps[4],123);
  await shot(p,'stamp');
  const press=async k=>{
    await p.evaluate(k=>inputPad({buttons:{[k]:1}}),k);await drive.frames(p,3);
    await p.evaluate(()=>inputPad({}));await drive.frames(p,3);
  };
  await press(15);assert.equal(await p.evaluate(()=>dev.club.pref.limit),60);
  await press(14);await press(13);await press(0);
  assert.equal(await p.locator('#guidePlaces button').first().getAttribute('aria-pressed'),'true');
  await press(1);assert.equal(await p.evaluate(()=>dev.state),'drive');
  await p.keyboard.press('j');await p.locator('#depart').click();
  await p.keyboard.press('n');
  assert(await p.locator('#guideSet').isHidden());
  await p.keyboard.press('Escape');
  await p.close();
  assert.deepEqual(drive.errors,[]);
  console.log('Free-drive road guidance, arrival, stamps and trip isolation passed');
}
async function mobile(b) {
  const p=await drive.setup(b,{width:390,height:844,mobile:true});
  await p.locator('#go').tap();await drive.frames(p,6);
  await p.locator('#limitBtn').tap();await touchPedal(p,'gas');
  for (const [width,height] of [[390,844],[844,390],[320,568],[667,375]]){
    await p.setViewportSize({width,height});await drive.frames(p,5);
    await p.locator('#limitBtn').tap();
    await p.locator('#navBtn').tap();
    await shot(p,'guide-'+width);
    await p.locator('#fullMap').tap();
    await p.locator('#guideSet').tap();
    await p.waitForFunction(()=>dev.atlas.destination);
    await shot(p,'guide-hud-'+width);
    await p.locator('#navBtn').tap();await p.locator('#guideClear').tap();
    assert.equal(await p.evaluate(()=>dev.atlas.destination),null);
    await p.keyboard.press('o');await p.locator('[data-pref=left]').tap();await p.keyboard.press('Escape');
    await p.locator('#limitBtn').tap();await p.locator('#navBtn').tap();await p.locator('#guideBack').tap();
    await shot(p,'left-'+width);
    for(const key of ['gas','brake','boost','hand'])await p.locator('.tb[data-k='+key+']').tap();
    await p.keyboard.press('o');await p.locator('[data-pref=left]').tap();await p.keyboard.press('Escape');
  }
  await p.close();
  assert.deepEqual(drive.errors,[]);
  console.log('Four mobile layouts, mirrored pedals, limit button, custom destination and cancel passed');
}
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const test of [park,road,mobile]){
      if(!process.env.ONLY || process.env.ONLY===test.name)await test(b);
    }
  } finally {await b.close();}
})().catch(e=>{ console.error(e,parking.errors.slice(0,3),drive.errors.slice(0,3));process.exitCode=1; });
