// Exercise the real game in an isolated, offline browser. See README.md.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const site = process.argv.includes('--built') ? path.join(root, '_site') : path.join(root, 'site');
const source = process.argv.includes('--built') ? path.join(site, 'play/index.html') : path.join(root, 'index.html');
const html = fs.readFileSync(source, 'utf8').replaceAll('"site/assets/driver-', '"../assets/driver-');
const three = path.resolve(path.dirname(require.resolve('three')), '..');
const errors = [];

async function open(browser, hash, mobile = false, date) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1100, height: 680 },
    isMobile: mobile, hasTouch: mobile
  });
  page.setDefaultTimeout(25000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'localhost' && url.pathname === '/play/') {
      const meta = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
      return route.fulfill({ body: html.startsWith('<!doctype') ? html : meta + html, contentType: 'text/html' });
    }
    const modules = '/npm/three@0.160.0/';
    if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith(modules)) {
      return route.fulfill({ path: path.join(three, url.pathname.slice(modules.length)), headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    if (url.hostname === 'localhost' && url.pathname.startsWith('/assets/')) {
      return route.fulfill({ path: path.join(site, url.pathname) });
    }
    return route.fulfill({ body: '', contentType: 'text/css' });
  });
  await page.addInitScript(() => {
    localStorage.setItem('park.coach', 'true');
    localStorage.setItem('park.coachExam', 'true');
  });
  if (date) await page.addInitScript(ms => { Date.now = () => ms; }, date);
  await page.goto('http://localhost/play/#' + hash);
  if (hash === 'dev') await page.waitForFunction(() => !!window.dev);
  else if (hash === 'dispatch') await page.locator('#dailyCard').waitFor();
  else await page.locator('#inGo').click();
  return page;
}

async function keyboard(browser) {
  // The public deep link and the production HUD must work without the dev hook.
  const p = await open(browser, 'lv-gas');
  const kb = p.keyboard;
  await kb.down('Shift');
  await kb.down('w');
  await p.waitForFunction(() => document.querySelector('#hSpeed').textContent === '2.0');
  await kb.up('w');
  await kb.up('Shift');
  await kb.press('Escape');
  await p.locator('#pResume').click();
  await kb.press('r');
  await kb.down('s');
  await p.locator('#pip').waitFor();
  await kb.up('s');
  await p.waitForFunction(() => document.querySelector('#hGear').textContent === 'N');
  assert(await p.locator('#pip').isVisible(), 'Keep the rear view while settling');
  await p.locator('#pip').waitFor({ state: 'hidden' });
  await kb.press('r');
  await parkAtPump(p);
  assert.equal(await p.locator('#resStars .on').count(), 3);
  await p.locator('#paceOpen').click();
  await p.locator('#paceSeek').press('End');
  assert.equal(await p.locator('#pacePlay').textContent(), '播放');
  const duration = (await p.locator('#paceTime').textContent()).split(' / ')[1];
  await p.locator('#paceSeek').press('Home');
  assert.equal(await p.locator('#paceTime').textContent(), '0:00.0 / ' + duration);
  await p.locator('#paceClose').click();
  // Observe the restored car only after the public run has finished.
  await p.evaluate(() => { location.hash = 'dev'; });
  await p.reload();
  await p.waitForFunction(() => !!window.dev);
  await p.evaluate(() => { location.hash = 'lv-gas'; });
  assert((await p.locator('#inRules .paceBadge').textContent()).endsWith(duration));
  await p.locator('#inGo').click();
  await p.waitForFunction(() => dev.paceGhost.active);
  assert.equal(await p.evaluate(() => dev.paceGhost.count), 1);
  await p.close();
  console.log('Public level, keyboard, pause, reverse view, three-star stop, replay and restored ghost passed');
}

// Use the same slow approach as a player. A busy GPU can add one or two
// frames between the HUD update and Playwright sending the next key.
async function enterBay(p) {
  const kb = p.keyboard;
  await kb.down('w');
  await p.waitForFunction(() => {
    const match = document.querySelector('#statusTxt').textContent.match(/車尾超出 (\d+) 公分/);
    return match && Number(match[1]) <= 270;
  });
  await kb.down('Shift');
  await p.waitForFunction(() => /在框內了|全車已入框/.test(document.querySelector('#statusTxt').textContent));
  await kb.down('Space');
  await kb.up('w');
  await kb.up('Shift');
  await p.waitForFunction(() => document.querySelector('#hGear').textContent === 'N');
  await kb.up('Space');
}

async function parkAtPump(p) {
  await enterBay(p);
  await p.locator('#result').waitFor();
}

async function controls(browser) {
  const p = await open(browser, 'dev', true);
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const centre = async (selector, id) => {
    const r = await p.locator(selector).boundingBox();
    return { x: r.x + r.width/2, y: r.y + r.height/2, id };
  };
  for (const [width, height] of [[390,844], [667,375]]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => dev.startLevel(0));
    await p.locator('#creep').tap();
    const wheel = await centre('#wheel', 1);
    const forward = await centre('[data-k=fwd]', 2);
    const brake = await centre('[data-k=brake]', 3);
    const top = { ...wheel, y: wheel.y-55 }, right = { ...wheel, x: wheel.x+55 };
    await touch('touchStart', top, forward);
    await touch('touchMove', right, forward);
    await p.waitForFunction(() => dev.car.steer > .3 && dev.car.v > .54);
    assert(await p.evaluate(() => dev.car.slow && dev.car.v <= 2/3.6));
    await touch('touchStart', right, forward, brake);
    await p.waitForFunction(() => dev.car.braking && dev.car.v === 0);
    await touch('touchCancel');
    await p.waitForFunction(() => !dev.car.braking && !document.querySelector('.tb.act'));
    assert(await p.evaluate(() => dev.car.steer > .3));
    await p.locator('#centerWheel').tap();
    await p.waitForFunction(() => dev.car.steer === 0);
  }
  await p.evaluate(() => dev.startLevel(0));
  await p.locator('#toss').tap();
  await p.locator('#citation').waitFor();
  await p.keyboard.down('s');
  await p.locator('#resRewind').waitFor();
  await p.keyboard.up('s');
  assert(await p.evaluate(() => dev.hit() === null && dev.car.v === 0), 'Stop at the last collision-free position');
  await p.locator('#resRewind').tap();
  await p.waitForFunction(() => dev.state === 'play' && dev.car.v === 0 && !dev.hit());
  await p.keyboard.press('Escape');
  assert.match(await p.locator('#pauseFine').textContent(), /1 張.*5 秒/);
  await p.close();
  console.log('Multi-touch in both orientations, collision and rewind passed');
}

async function routes(browser) {
  const p = await open(browser, 'dev');
  const tests = await p.evaluate(() => dev.VEH.filter(v => !v.hidden).flatMap(v =>
    dev.LEVELS.flatMap((level,i) => level.noVeh?.includes(v.id) ? [] : [[v.id,i]])));
  for (const [id, i] of tests) {
    const result = await p.evaluate(([id,i]) => dev.solve(i,id), [id,i]);
    assert(result.ok, id + ' cannot find a path in level ' + (i+1));
  }
  await p.close();
  console.log(tests.length + ' permitted vehicle/level combinations passed');
}

async function tickets(browser) {
  const p = await open(browser, 'lv-gas');
  const kb = p.keyboard;
  for (const [i,item] of ['飲料杯','汽水罐','外帶盒'].entries()) {
    await kb.press('t');
    await kb.press('t'); // No double ticket during a single throw.
    await p.locator('#citation').waitFor();
    assert.equal(await p.locator('#reason').textContent(), '亂丟' + item + ' ・ 第 ' + (i+1) + ' 張');
    await p.locator('#citation').waitFor({state:'hidden'});
  }
  await kb.press('Escape');
  await kb.press('t');
  assert.match(await p.locator('#pauseFine').textContent(), /3 張.*15 秒/);
  await kb.press('Escape');
  await parkAtPump(p);
  assert.match(await p.locator('#resFine').textContent(), /3 張.*15 秒/);
  assert.match(await p.locator('#resJob').textContent(), /罰單/);
  assert.match(await p.locator('#paceNote').textContent(), /僅供回放/);
  assert.equal(await p.evaluate(() => localStorage.getItem('park.pace.v1')), null);
  assert((await p.evaluate(() => JSON.parse(localStorage.getItem('park.best2')).gas)) >= 15);
  await kb.press('r');
  await kb.press('Escape');
  assert(await p.locator('#pauseFine').isHidden());
  await p.close();
  console.log('Three throws, cooldown, penalty time, job and restart passed');
}

async function dispatch(browser) {
  // Pin a day whose loan goes to the petrol station. Taiwan midnight is UTC 16:00.
  const day = 21080; // GT, petrol station, 12 cm precision
  const p = await open(browser, 'dispatch', false, day * 86400000);
  assert.equal(await p.locator('.route-card').count(), 3);
  await p.locator('#dailyCard').click();
  assert.equal(await p.locator('#inName').textContent(), '加油站');
  await p.locator('#inGo').click();
  await parkAtPump(p);
  const save = await p.evaluate(day => {
    const daily = JSON.parse(localStorage.getItem('park.daily'));
    return [daily[day].medal, daily[day].stars, localStorage.getItem('park.stars2'), localStorage.getItem('park.jobs')];
  }, day);
  assert.deepEqual(save, [true,3,null,null]);
  await p.locator('#resList').click();
  assert.match(await p.locator('#dailyCard').textContent(), /已得獎章/);
  await p.locator('.route-card').first().click();
  await p.locator('#inGo').click();
  const kb = p.keyboard;
  await kb.press('f');
  assert.match(await p.locator('#hName').textContent(), /叫門/);
  await enterBay(p);
  await kb.press('f');
  await p.waitForFunction(() => document.querySelector('#hName').textContent.includes('送餐'));
  await kb.press('r');
  assert.match(await p.locator('#hName').textContent(), /叫門/);
  await p.close();
  console.log('Daily loan, isolated medal save and bakery horn gate passed');
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await keyboard(browser);
    await controls(browser);
    if (process.argv.includes('--street')) {
      await tickets(browser);
      await dispatch(browser);
    }
    if (process.argv.includes('--routes')) await routes(browser);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
module.exports = { open, errors, parkAtPump };
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
