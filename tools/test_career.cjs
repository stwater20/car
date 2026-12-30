// Exercise the public career UI in isolated Chrome profiles.
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright-core');
const drive=require('./test_drive.cjs'),park=require('./test_parking.cjs');
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
  for(const road of [true,false]){
    const p=road?await drive.setup(b,{width:1360,height:800,mobile:false}):await park.open(b,'dev',true);
    const L=s=>p.locator(s),click=s=>road?L(s).click():L(s).tap(),page=k=>click('[data-page='+k+']'),act=k=>click('[data-cr='+k+']');
    const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('formosa.career')));
    const shot=async name=>{
      await drive.frames(p,6);
      if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,(road?'drive-':'park-')+name+'.png')});
    };
    await shot('start');await click('#careerOpen');await shot('collection');
    await page('market');await act('trail');assert(await L('[data-cr=new]').isDisabled());
    await page('market');await act('coast');await act('used');
    let data=await save();assert.equal(data.cash,12000-5246);assert.equal(data.garage.coast.damage,12);
    await click('#crWalk');await p.keyboard.down('w');await drive.frames(p,6);await p.keyboard.up('w');
    await shot('walk');await click('#crWalk');
    await page('shop');await act('power');await act('brakes');await act('repair');
    data=await save();assert.equal(data.cash,12000-5246-1000-700-336);assert.equal(data.garage.coast.damage,0);
    assert.equal(data.garage.coast.mods.power,1);
    await page('garage');await shot('used');
    if(road){
      await act('choose');assert.equal(await p.evaluate(()=>dev.fleet.selected.id),'coast');
      assert(Math.abs(await p.evaluate(()=>careerTune().power)-1.03*(1-.0012*30))<.0001);
    }
    await page('save');
    const dl=p.waitForEvent('download');await act('export');const file=await (await dl).path();
    await L('#crContent input').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"foo":42}')});
    await p.waitForFunction(()=>document.getElementById('crNotice').textContent.includes('無法'));
    assert.deepEqual(await save(),data);
    await page('garage');if(road){await act('gt');await act('choose');await act('coast');}
    p.once('dialog',d=>d.accept());await act('sell');assert.equal((await save()).garage.coast,undefined);
    await page('save');p.once('dialog',d=>d.accept());
    await Promise.all([p.waitForEvent('load'),L('#crContent input').setInputFiles(file)]);
    await p.waitForFunction(()=>window.dev&&window.driverCareer);
    assert.deepEqual(await save(),data);
    if(road){
      await click('#go');await p.keyboard.down('w');await p.waitForFunction(()=>dev.car.speed>14);
      await p.keyboard.up('w');await p.keyboard.press('Escape');await click('#pCareer');
      data=await save();assert(data.km>0);assert(data.garage.coast.fuel<100);
      await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>dev.state),'pause');
      // Use a separate high-rank fixture to cover instant edition availability.
      await p.evaluate(()=>{
        const profile=JSON.parse(localStorage.getItem('formosa.career'));
        profile.xp=2200;profile.cash=55000;
        localStorage.setItem('formosa.career',JSON.stringify(profile));
      });
      await p.reload();await p.waitForFunction(()=>!!window.dev);
      for(const id of ['trail','apex']){
        await click('#careerOpen');await page('market');await act(id);await act('new');
        await act('choose');await click('#careerClose');
        assert.equal(await p.evaluate(()=>dev.fleet.selected.id),id);
        await click('#go');await p.keyboard.down('w');await p.waitForFunction(()=>dev.car.speed>10);
        await p.keyboard.up('w');await shot(id);
        await p.reload();await p.waitForFunction(()=>!!window.dev);
        assert.equal(await p.evaluate(()=>dev.fleet.selected.id),id);
      }
      assert.equal((await save()).cash,55000-15500-21500);
      console.log('Edition locks, immediate driving and reload passed');
    }
    await p.close();console.log(road?'Drive':'Parking','ownership, upgrades, repairs, showroom, resale and offline save round trip passed');
  }
  assert.deepEqual(drive.errors.concat(park.errors),[]);
 }finally{await b.close();}
})().catch(e=>{console.error(e,drive.errors,park.errors);process.exitCode=1;});
