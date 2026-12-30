// Exercise the real game in an isolated, offline browser. See README.md.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const site = process.argv.includes('--built') ? path.join(root, '_site') : path.join(root, 'site');
const source = process.argv.includes('--built') ? path.join(site, 'play/index.html') : path.join(root, 'index.html');
const html = fs.readFileSync(source, 'utf8');
const three = path.resolve(path.dirname(require.resolve('three')), '..');
const errors = [];

async function open(browser, hash, mobile = false) {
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
  await page.goto('http://localhost/play/#' + hash);
  if (hash === 'dev') await page.waitForFunction(() => !!window.dev);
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
  await kb.down('w');
  await p.waitForFunction(() => {
    const match = document.querySelector('#statusTxt').textContent.match(/車尾超出 (\d+) 公分/);
    return match && Number(match[1]) <= 36;
  });
  await kb.down('Space');
  await kb.up('w');
  await p.waitForFunction(() => document.querySelector('#hGear').textContent === 'N');
  await kb.up('Space');
  await p.locator('#result').waitFor();
  assert.equal(await p.locator('#resStars .on').count(), 3);
  await p.close();
  console.log('Public level, keyboard, pause, reverse view and three-star stop passed');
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
  await p.keyboard.down('s');
  await p.locator('#resRewind').waitFor();
  await p.keyboard.up('s');
  assert(await p.evaluate(() => dev.hit() === null && dev.car.v === 0), 'Stop at the last collision-free position');
  await p.locator('#resRewind').tap();
  await p.waitForFunction(() => dev.state === 'play' && dev.car.v === 0 && !dev.hit());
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

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await keyboard(browser);
    await controls(browser);
    if (process.argv.includes('--routes')) await routes(browser);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
