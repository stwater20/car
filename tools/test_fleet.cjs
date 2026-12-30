// Real WebGL, browser inputs and public garage controls. --trips also
// drives the same road with both new cars to check separate personal ghosts.
const assert=require('node:assert/strict');
const path=require('node:path');
const { chromium }=require('playwright-core');
const {setup,play,padEmulator,frames,errors}=require('./test_drive.cjs');

async function fleet(browser){
  const p=await setup(browser,{width:1280,height:760,mobile:false,init:padEmulator});
  const click=s=>p.locator(s).click();
  const image=async name=>{
    await frames(p,6);
    if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,name+'.png')});
  };
  const choose=id=>click('#club [data-option='+id+']');
  const reload=async()=>{await p.reload();await p.waitForFunction(()=>!!window.dev);};
  const rates={};
  for(const id of ['coast','rs','gt']){
    await click('#driverCentre');
    await choose(id);
    assert.equal(await p.evaluate(()=>dev.atelier.id),id);
    assert.equal(await p.locator('#clubPlate').inputValue(),'');
    if(id!=='gt'){
      await choose(id==='rs'?'twin':'surf');
      await p.locator('#clubPlate').fill('H-'+id.toUpperCase());
      await p.locator('#clubPlate').press('Enter');
    }
    await click('#clubRear');await image('fleet-'+id);
    await click('#clubFront');await image('fleet-front-'+id);
    await click('#clubClose');
    if(id==='coast')await p.locator('#swatches button').nth(2).click();
    await reload();
    assert.equal(await p.evaluate(()=>dev.fleet.selected.id),id);
    assert.equal(await p.evaluate(()=>dev.atelier.registration),id==='gt'?'':'H-'+id.toUpperCase());
    assert.equal(await p.locator('#swatches button[aria-pressed=true]').getAttribute('aria-label'),
      id==='gt'?'PACIFIC BLUE':id==='rs'?'TAROKO MARBLE':'MANGO YELLOW');
    await click('#go');await p.keyboard.down('w');
    await p.waitForFunction(()=>dev.car.speed>7);
    rates[id]=await p.evaluate(()=>dev.car.lastAcc);
    await p.keyboard.up('w');
    await image('drive-'+id);
    await p.keyboard.press('Escape');await click('#pStudio');
    await click('#club [data-pane=look]');
    assert.equal(await p.locator('.clubCars').count(),0);
    await click('#clubClose');await click('#pTitle');
    console.log(id,rates[id]);
  }
  assert(rates.coast<rates.gt&&rates.gt<rates.rs);
  if(process.argv.includes('--trips')){
    for(const id of ['coast','rs']){
      await click('#driverCentre');await choose(id);await click('#clubClose');
      await click('#titleRoutes');
      assert.equal(await p.locator('#routeName .paceBadge').count(),0);
      await click('#depart');await frames(p,5);
      const r=await p.evaluate(play,{speed:34,seconds:75});
      assert.equal(r.state,'board',JSON.stringify(r.log.slice(-2)));
      assert.equal(r.impact,0);assert.equal(r.offRoad,0);
      const keys=await p.evaluate(()=>JSON.parse(localStorage['formosa.pace.v1']).map(a=>a.key));
      assert(keys.includes('pacific:'+id));
      console.log(id,'Trip complete, ghost list',keys);
      await reload();
    }
  }
  await p.close();
  const m=await setup(browser,{width:320,height:568,mobile:true});
  await m.locator('#driverCentre').tap();
  for(const [width,height] of [[320,568],[667,375],[390,844]]){
    await m.setViewportSize({width,height});
    await m.locator('#club [data-option=coast]').tap();
    assert.equal(await m.evaluate(()=>dev.fleet.selected.id),'coast');
    await m.locator('#club [data-option=rs]').tap();
    assert(await m.evaluate(()=>document.querySelector('#clubBody').scrollWidth<=document.querySelector('#clubBody').clientWidth+1));
    if(process.env.SHOTS)await m.screenshot({path:path.join(process.env.SHOTS,'fleet-'+width+'.png')});
  }
  await m.locator('#clubClose').tap();await m.locator('#go').tap();
  await m.close();
  assert.deepEqual(errors,[]);
  console.log('Three cars, handling, separate appearance, old GT, phone and trip lock passed');
}
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true});
  try{await fleet(b);}finally{await b.close();}
})().catch(e=>{console.error(e,errors.slice(0,4));process.exitCode=1;});
