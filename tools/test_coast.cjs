// Drive the three passenger jobs using the same gamepad and road follower as
// the six original trips. All stops, points and fares come from the game.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { setup, errors, padEmulator, play, frames } = require('./test_drive.cjs');

async function jobs(page) {
  const click = selector => page.locator(selector).click();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('formosa.fares')));
  await click('#titleTaxi');
  assert.equal(await page.locator('#paths button').count(), 3);
  await click('#journeyTab');
  assert.equal(await page.locator('#paths button').count(), 6);
  await click('#fareTab');
  await click('#depart');
  await page.keyboard.press('g');
  await page.locator('#citation').waitFor();
  assert.match(await page.locator('#fareLive').textContent(), /服務 80/);
  await page.keyboard.press('r');
  await page.waitForFunction(() => dev.trip.charge === 9);
  await page.keyboard.press('j');
  await click('#depart');
  await page.waitForFunction(() => dev.trip.charge === 0);
  assert.match(await page.locator('#fareLive').textContent(), /服務 100/);
  await page.keyboard.press('Escape');
  await click('#pTrips');
  await click('#free');
  assert.equal(await saved(), null);
  assert(await page.locator('#leg').isHidden());
  await page.keyboard.press('j');
  await click('#fareTab');
  const ids = ['taxi-city', 'taxi-coast', 'taxi-gorge'];
  let income = 0;
  for (const [i,id] of ids.entries()) {
    await page.locator('#paths button').nth(i).click();
    await click('#depart');
    await frames(page, 6);
    const run = await page.evaluate(play, { speed:[17.2,21.4,19][i], seconds:115 });
    assert.equal(run.state, 'board', JSON.stringify(run.log.slice(-6)));
    const records = await saved();
    const row = records[id];
    assert.equal(records.rides, i + 1);
    assert(records.income > income);
    income = records.income;
    assert.equal(row.splits.length, [2,3,2][i]);
    assert.equal(row.splits.at(-1), row.time);
    assert.equal(row.stars, 1 + Number(row.points >= 65) + Number(row.points >= 85));
    assert.match(await page.locator('#summary').textContent(), /服務 .*分/);
    assert(await page.locator('#paceOpen').isVisible());
    assert.equal(await page.evaluate(() => localStorage.getItem('formosa.trips')), null);
    console.log(id, { stars:row.stars, score:row.points, income, impacts:run.impact });
  }
  await page.reload();
  await page.waitForFunction(() => !!window.dev);
  await click('#titleTaxi');
  assert.equal((await saved()).income, income);
  assert.equal(await page.locator('#paths b').count(), 3);
  await click('#journeyTab');
  assert.match(await page.locator('#routeStars').textContent(), /0 \/ 18/);
}

(async () => {
  const browser = await chromium.launch({channel:'chrome', headless:true});
  try {
    const page = await setup(browser, {width:1024,height:680,mobile:false,init:padEmulator});
    await jobs(page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
