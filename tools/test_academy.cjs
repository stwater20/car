// Complete the three driving-school courses with a standard gamepad emulator.
// The dev hook supplies telemetry only. All motion, triggers and scoring go
// through the same frame loop as normal play.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { open, errors } = require('./test_parking.cjs');

function drive(id) {
  const { car, VEH, ACADEMY } = dev;
  const stage = ACADEMY.find(l => l.id === id);
  const model = VEH.find(v => v.id === stage.car);
  const pad = {
    mapping:'standard', axes:[0,0,0,0],
    buttons:Array.from({length:17}, () => ({value:0, pressed:false}))
  };
  Object.defineProperty(navigator, 'getGamepads', { configurable:true, value:()=>[pad] });
  const trace = [];
  // Look ahead from the rear axle, shortening the distance as we leave
  // the hairpin. The reverse legs line up with the parking bays.
  function aim(t) {
    const x = car.x - Math.sin(car.h)*model.rear;
    const z = car.z - Math.cos(car.h)*model.rear;
    const look = id==='beacon' && x < -6.3 && !t.rev ? 1.9 : 3.4;
    let px = 0, pz = z + look;
    if (id === 'ridge') {
      if (t.rev) { px = 2.35; pz = z - look; }
      else {
        const k = Math.max(0,Math.min(1,(pz+12)/20));
        px = -2.35 + 4.7*k*k*(3-2*k);
      }
    }
    if (id === 'beacon' && t.rot) {
      const r = 6.3, corner = 5-r;
      if (x <= -r || t.rev) { px=x+(t.rev?look:-look); pz=5; }
      else {
        const arc = z < corner ? z-corner : Math.atan2(z-corner,x+r)*r;
        if (arc + look > 0) {
          const angle = Math.min(Math.PI/2,(arc+look)/r);
          px = r*Math.cos(angle)-r-Math.max(0,arc+look-r*Math.PI/2);
          pz = corner + r*Math.sin(angle);
        }
      }
    }
    const lateral = Math.cos(car.h)*(px-x) - Math.sin(car.h)*(pz-z);
    const steer = -Math.atan(2*model.wb*lateral/((px-x)**2+(pz-z)**2))/model.maxD;
    const axis = (Math.sqrt(.52**2+1.92*Math.min(1,Math.abs(steer)))-.52)/.96;
    return Math.sign(steer)*(.1+.9*axis);
  }
  return new Promise(resolve=>{
    let frames = 0;
    function update(){
      if (dev.state !== 'play' || ++frames>6500) {
        resolve({state:dev.state, trace:trace.slice(-6), x:car.x,z:car.z,h:car.h});
        return;
      }
      const t=dev.L.target;
      const d=(t.rev?-1:1)*(Math.sin(t.rot)*(t.cx-car.x)+Math.cos(t.rot)*(t.cz-car.z));
      if(frames%24===0)trace.push([t.label,car.x,car.z,car.h,d]);
      pad.axes[0]=aim(t);
      const speed = t.rev?2:3.2;
      const pressure = d < .055 ? 0 : Math.min(1,Math.max(.13,Math.sqrt(3.65*d)/speed));
      pad.buttons[6].value=t.rev && pressure ? .04+.96*pressure : 0;
      pad.buttons[7].value=!t.rev && pressure ? .04+.96*pressure : 0;
      requestAnimationFrame(update);
    }
    update();
  });
}

// Enter the public URL on a phone, deliberately overshoot every stop, and
// check that the recovery controls, photo studio and route list remain usable.
async function recovery(browser) {
  const p=await open(browser,'academy-runway',true);
  const tap=s=>p.locator(s).tap();
  await p.keyboard.down('w');
  await p.locator('#result').waitFor({timeout:60000});
  await p.keyboard.up('w');
  assert.match(await p.locator('#resTitle').textContent(),/護欄/);
  await tap('#resRewind');
  await tap('#hPause');
  await tap('#pRetry');
  assert.match(await p.locator('#hName').textContent(),/A.*1\/3/);
  await tap('#hPause');
  await tap('#pStudio');
  await p.locator('#clubBody').waitFor();
  await tap('#clubClose');
  await tap('#pList');
  await p.locator('#academy').waitFor();
  assert.match(await p.locator('#academyStars').textContent(),/0 \/ 9/);
  console.log('手機直達、擦撞、倒帶、重試、拍照、返回駕訓列表通過');
  await p.close();
}

async function main(){
  const browser = await chromium.launch({ channel:'chrome', headless:true });
  try {
    const p = await open(browser,'dev');
    p.on('pageerror', e=>console.error('Page error',e));
    await p.locator('#toAcademy').click();
    assert.equal(await p.locator('#academyRoutes button').count(),3);
    for(const id of ['runway','ridge','beacon']){
      if(id==='runway')await p.locator('[data-course=runway]').click();
      else await p.locator('#resNext').click();
      assert(p.url().endsWith('#academy-'+id));
      await p.locator('#inGo').click();
      const result=await p.evaluate(drive,id);
      assert.equal(result.state,'result',JSON.stringify(result));
      await p.locator('#result').waitFor();
      console.log(id,await p.locator('#resTitle').textContent(),await p.locator('#resJob').textContent(),await p.locator('#resStats').textContent());
      assert.equal(await p.locator('#resStars .on').count(),3,JSON.stringify(result));
      assert.equal(await p.locator('#paceOpen').isVisible(),true);
    }
    await p.locator('#resList').click();
    assert.match(await p.locator('#academyStars').textContent(),/9 \/ 9/);
    await p.reload();
    await p.locator('#academy').waitFor();
    assert.match(await p.locator('#academyStars').textContent(),/9 \/ 9/);
    const saved=await p.evaluate(()=>[JSON.parse(localStorage['park.academy']),localStorage.getItem('park.stars2'),localStorage.getItem('park.district'),localStorage.getItem('park.daily')]);
    assert.deepEqual(Object.keys(saved[0]), ['runway','ridge','beacon']);
    assert.deepEqual(saved.slice(1), [null,null,null]);
    await p.locator('[data-course=runway]').click();
    await p.reload();
    await p.locator('#inRules .paceBadge').waitFor();
    await p.locator('#inBack').click();
    await p.locator('#academyBack').click();
    await p.locator('#driverCentre').click();
    await p.locator('[data-pane=stats]').click();
    for(const name of ['三段煞停','山城折返','夜港倒庫']){
      assert.match(await p.locator('.clubResult').filter({hasText:name}).textContent(),/★★★/);
    }
    assert.equal(await p.locator('#clubBody select option').count(),3);
    await p.locator('#clubClose').click();
    await p.locator('#toGarage').click();
    assert(await p.getByRole('button',{name:/極光靛/}).isEnabled());
    await p.close();
    await recovery(browser);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
