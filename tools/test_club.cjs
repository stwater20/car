// Reuse the two real WebGL pages and their isolated, offline Chrome profiles.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright-core');
const parking = require('./test_parking.cjs');
const drive = require('./test_drive.cjs');

async function club(p, driving) {
  const click = selector => p.locator(selector).click();
  const tab = name => click('#club [data-pane=' + name + ']');
  const choice = name => click('#club [data-option=' + name + ']');
  const kb = p.keyboard;
  const key = driving ? 'formosa.journal' : 'park.journal';
  const errors = [];
  p.on('websocket', socket => errors.push(socket.url()));
  const checkToggle = async name => {
    const input = p.getByRole('switch', { name });
    const before = await input.isChecked();
    await input.click();
    assert.equal(await input.isChecked(), !before);
    await input.click();
    assert.equal(await input.isChecked(), before);
  };
  await click('#driverCentre');
  await choice('twin');
  await choice('gold');
  const plate = p.locator('#clubPlate');
  await plate.fill('test?');
  await kb.press('Enter');
  assert.equal(await p.evaluate(() => dev.atelier.registration || ''), '');
  await plate.fill('tw-123');
  await kb.press('Enter');
  assert.equal(await p.evaluate(() => dev.atelier.registration), 'TW-123');
  await tab('photo');
  await click('#clubTop');
  await checkToggle('加上車名與地點');
  await choice('film');
  const [download] = await Promise.all([p.waitForEvent('download'), click('#clubSave')]);
  const png = await fs.readFile(await download.path());
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  assert(png.length > 18000);
  await tab('book');
  assert.equal(await p.locator('#club .clubBadge.won').count(), 2);
  assert.equal(await p.locator('#club .clubWeek progress').count(), 3);
  await tab('look');
  await choice('pink');
  await tab('tune');
  await checkToggle('開啟音效');
  await checkToggle('顯示幽靈車');
  await choice('low');
  await choice('rain');
  await click('#club [data-pref=left]');
  await click('#club [data-key=KeyW]');
  await kb.press('r'); // Reserved for a reset.
  await kb.press('9');
  await kb.press('Escape');
  await p.reload();
  await p.waitForFunction(() => !!window.dev);
  const prefs = await p.evaluate(key => ({
    ...dev.atelier.current, plateText:dev.atelier.registration, weather:dev.climate.mode,
    key:dev.club.resolve('Digit9'), quality:dev.club.pref.quality, left:dev.club.pref.left,
    photos:JSON.parse(localStorage.getItem(key)).photos
  }), key);
  assert.deepEqual(prefs, {
    stripe:'twin', wheel:'gold', plate:'pink', plateText:'TW-123', weather:'rain',
    key:'KeyW', quality:'low', left:true, photos:1
  });
  if (driving) await click('#go');
  else await p.evaluate(() => dev.startLevel(dev.LEVELS.findIndex(l => l.id === 'gas')));
  await kb.down('9');
  await p.waitForFunction(() => (dev.car.speed ?? dev.car.v) > 1 && dev.climate.wet > .9);
  await kb.press('k');
  await kb.up('9');
  await p.locator('#club[open]').waitFor();
  const position = () => p.evaluate(() => [dev.state, dev.car.x, dev.car.z]);
  const paused = await position();
  assert.equal(paused[0], 'pause');
  await click('#clubTop');
  if (!driving) await p.waitForFunction(() => dev.L.overhead.every(roof => !roof.visible));
  await click('#clubHide');
  await kb.press('Escape');
  assert.deepEqual(await position(), paused);
  await kb.press('Escape');
  assert.equal((await position())[0], driving ? 'drive' : 'play');
  await kb.press('o');
  await choice('clear');
  await p.waitForFunction(() => !dev.climate.wet);
  await kb.press('Escape');
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await chromium.launch({ channel:'chrome', headless:true });
  try {
    for (const driving of [false, true]) {
      const p = driving ? await drive.setup(browser, {width:1100, height:680, mobile:false})
        : await parking.open(browser, 'dev', true);
      await club(p, driving);
      await p.close();
      assert.deepEqual(driving ? drive.errors : parking.errors, []);
      console.log((driving ? 'Drive' : 'Parking') + ' club, photo, medals, remap, wet driving and resume passed');
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
