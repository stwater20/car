// Complete a parking stop and a road trip using the same input helpers as
// the main regression suites. Observe state and check the actual GL output.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const parking = require('./test_parking.cjs');
const drive = require('./test_drive.cjs');

async function review(p, driving) {
  const click = selector => p.locator(selector).click();
  const camera = name => click('#paceReview [data-camera=' + name + ']');
  const seek = p.locator('#paceSeek');
  const dialog = p.locator('#paceReview');
  const state = () => p.evaluate(() => ({
    x:dev.car.x, z:dev.car.z, state:dev.state, records:dev.paceGhost.count,
    time:dev.trip?.time, weather:dev.climate.mode, wet:dev.climate.wet,
    actors:dev.L ? dev.L.movers.map(m => m.t) :
      dev.traffic.map(t => [t.obj.root.visible, ...t.obj.root.position.toArray()]),
    best:localStorage.getItem(dev.L ? 'park.best2' : 'formosa.trips')
  }));
  const view = async () => {
    await drive.frames(p, 3);
    const { width, height } = p.viewportSize();
    return p.screenshot({clip:{x:100,y:120,width:width-200,height:height-280}});
  };
  await p.locator('#paceOpen').waitFor();
  const before = await state();
  assert.equal(before.records, 1);
  await click('#paceOpen');
  await p.locator('#paceMap').waitFor();
  await seek.press('End');
  await seek.press('Home');
  await camera('follow');
  assert.equal(await dialog.getAttribute('data-camera'), 'follow');
  assert(!await p.locator('#paceMap').isVisible());
  const start = await view();
  await click('#paceInspect');
  assert.equal(await dialog.getAttribute('data-camera'),'chart');
  assert.match(await p.locator('#traceSummary').textContent(), /行進煞車/);
  const plot=await p.locator('#tracePlot').boundingBox();
  await p.mouse.click(plot.x+plot.width*.5,plot.y+plot.height*.6);
  const mid=Number(await seek.inputValue()),total=Number(await seek.getAttribute('max'));
  assert(Math.abs(mid-total/2)<.2);
  await p.locator('#traceMarks button').first().click();
  const fastest=Number(await seek.inputValue());
  assert(fastest>0 && fastest<=total);
  assert.match(await p.locator('#traceTip').textContent(),/最高/);
  const shot=async size=>{
    if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,(driving?'road-':'park-')+size+'.png')});
  };
  await shot('chart');
  const original=p.viewportSize();
  for(const [width,height] of [[320,568],[667,375],[390,844]]){
    await p.setViewportSize({width,height});await drive.frames(p,3);
    await shot('chart-'+width);
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'chart horizontal overflow '+width);
  }
  await p.setViewportSize(original);
  await p.locator('#paceRate').selectOption('8');
  await click('#paceLoop');await camera('side');
  await p.waitForTimeout(930);
  const value=Number(await seek.inputValue());
  const from=Math.max(0,Math.min(fastest-2,total-4));
  assert(value>=from-.02&&value<=from+4.02);
  assert.equal(await p.locator('#paceLoop').getAttribute('aria-pressed'),'true');
  await click('#paceLoop');await camera('follow');
  await seek.press('Home');
  assert.equal(await p.locator('#paceLoop').getAttribute('aria-pressed'),'false');
  console.log(driving?'Road':'Parking','trace scrubbing, marker and 4 second loop passed');
  await seek.press('End');
  const end = await view();
  assert.notDeepEqual(end, start, 'Scrubbing moves the camera and car');
  await camera('side');
  assert.notDeepEqual(await view(), end, 'Roadside view is a separate shot');
  await p.keyboard.press('c');
  assert.equal(await dialog.getAttribute('data-camera'), 'orbit');
  const orbit = await view();
  await p.mouse.move(460, 290);
  await p.mouse.down();
  await p.mouse.move(625, 360, {steps:5});
  await p.mouse.up();
  assert.notDeepEqual(await view(), orbit, 'Drag to orbit the parked car');
  await p.locator('#paceRate').selectOption('2');
  await click('#pacePlay');
  await p.waitForFunction(() => {
    const s = document.querySelector('#paceSeek');
    return +s.value > .15 && +s.value < +s.max;
  });
  await click('#pacePlay');
  const paused = await seek.inputValue();
  await drive.frames(p, 5);
  assert.equal(await seek.inputValue(), paused);
  for (const [width,height] of [[390,844],[667,375],[320,568]]) {
    await p.setViewportSize({width,height});
    await drive.frames(p, 4);
    assert(await dialog.evaluate(el => [...el.querySelectorAll('button,select,input')].every(node => {
      const r = node.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
    })), 'On-screen controls at ' + width + 'x' + height);
  }
  await camera('map');
  await p.locator('#paceMap').waitFor();
  await camera('follow');
  if (driving) {
    await p.evaluate(() => inputPad({buttons:{3:1}}));
    await drive.frames(p, 4);
    assert.equal(await dialog.getAttribute('data-camera'), 'side');
    await p.evaluate(() => inputPad({buttons:{1:1}}));
    await drive.frames(p, 4);
    await p.evaluate(() => inputPad({}));
  } else await p.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await drive.frames(p, 3);
  assert.deepEqual(await state(), before, 'No simulation or scoring during replay');
  await click('#paceOpen');
  await p.locator('#paceMap').waitFor();
  await click('#paceClose');
  assert.deepEqual(driving ? drive.errors : parking.errors, []);
  console.log(driving ? 'Hualien' : 'Parking', '3D replay, cameras, seeking, resize and scene restoration passed');
}

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const p = await parking.open(browser, 'dev');
    await p.keyboard.press('o');
    await p.locator('[data-option=rain]').click();
    await p.keyboard.press('Escape');
    await p.evaluate(() => dev.startLevel(dev.LEVELS.findIndex(l => l.id === 'gas')));
    await parking.parkAtPump(p);
    await review(p, false);
    await p.close();
    const road = await drive.setup(browser, {width:1100,height:680,mobile:false,init:drive.padEmulator});
    await road.locator('#titleRoutes').click();
    await road.locator('#depart').click();
    await drive.frames(road, 6);
    const result = await road.evaluate(drive.play, {speed:37,seconds:75});
    assert.equal(result.state, 'board');
    await review(road, true);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
