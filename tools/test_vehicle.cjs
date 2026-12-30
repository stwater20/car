// Input-driven test of suspension, tyre loads, puddles, lighting, damage
// and cockpit cameras. Driving inputs follow the ordinary control path.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const drive=require('./test_drive.cjs'),park=require('./test_parking.cjs');
const photo=async(p,name)=>{
  if(process.env.SHOTS)await p.screenshot({path:require('node:path').join(process.env.SHOTS,'vehicle-'+name+'.png')});
};
async function garage(browser){
  const p=await park.open(browser,'dev');
  await p.setViewportSize({width:1360,height:790});
  await p.evaluate(()=>{
    const list=[...dev.LEVELS,...dev.PORT,...dev.TOUR,...dev.DISTRICT,...dev.ACADEMY,...dev.TRAILER,...dev.ADVANCED];
    dev.startLevel(list.findIndex(stage=>stage.id==='market'));
  });
  await drive.frames(p,6);
  assert(await p.evaluate(()=>dev.L.speedBumps.length>0));
  await photo(p,'market');
  const k=p.keyboard;
  await k.down('w');
  await p.waitForFunction(()=>dev.car.v>1&&dev.vehicleLab.force.contacts[2].load>1.01);
  // The market is randomised. Its offset approach can lift just one
  // side of the car. Read the axle pair in the same animation frame.
  const front=await (await p.waitForFunction(()=>{
    const wheels=dev.vehicleLab.force.contacts;
    return Math.max(wheels[0].travel,wheels[1].travel)>.014&&wheels.map(w=>w.travel);
  })).jsonValue();
  assert(Math.max(front[0],front[1])>.012);
  assert(Math.max(Math.abs(front[2]),Math.abs(front[3]))<.01);
  await p.waitForFunction(()=>dev.vehicleLab.force.contacts.slice(2).some(w=>w.travel>.014));
  await k.up('w');await k.down('Space');
  await p.waitForFunction(()=>Math.abs(dev.car.v)<.01);
  await k.up('Space');
  await p.evaluate(()=>{dev.setCam(2);dev.climate.setMode('rain')});
  await drive.frames(p,9);
  await photo(p,'park');
  await p.evaluate(()=>{dev.setCam(0);dev.startLevel(0);});
  await k.down('s');
  await p.locator('#resRewind').waitFor();
  await k.up('s');
  await p.waitForFunction(()=>dev.vehicleLab.damage>0);
  await photo(p,'scrape');
  await p.locator('#resRewind').click();
  await p.waitForFunction(()=>dev.state==='play');
  assert(await p.evaluate(()=>dev.vehicleLab.damage>0));
  await photo(p,'rewound');
  console.log('Speed bump wheel travel in metres',front,'collision and rewind passed');
  await p.close();
  assert.deepEqual(park.errors,[]);
}
async function highway(browser){
  const p=await drive.setup(browser,{width:1360,height:790,mobile:false,init:drive.padEmulator});
  const key=x=>p.keyboard.press(x);
  await p.locator('#titleRally').click();
  await p.locator('#depart').click();
  await p.waitForFunction(()=>dev.state==='drive');
  await p.evaluate(()=>{
    dev.applyTime(1);dev.climate.setMode('rain');dev.snap(669);
    window.wetRun={wet:0,min:1,speed:0,max:0};
    const scan=()=>{
      const w=window.wetRun,l=dev.vehicleLab;
      const patch=l.force.contacts;
      w.wet=Math.max(w.wet,l.wet);
      if(l.wet>.1)w.speed=Math.max(w.speed,dev.car.speed);
      w.min=Math.min(w.min,...patch.map(p=>p.grip));
      w.max=Math.max(w.max,...patch.map(p=>p.load));
      if(!w.stop)requestAnimationFrame(scan);
    };
    scan();
  });
  const patch=await p.evaluate(()=>dev.vehicleLab.patches.map(p=>p.depth));
  assert(patch.includes(0)&&patch.some(v=>v<0));
  const outcome=await p.evaluate(drive.play,{speed:38,seconds:7.2,lane:3.07});
  const stats=await p.evaluate(()=>{window.wetRun.stop=true;return window.wetRun;});
  console.log('Wet run',stats,'peak',outcome.peak);
  assert(stats.wet>.28&&stats.min<.92&&stats.speed>19&&stats.max>1.06);
  await p.locator('#roadTrips').click();await p.locator('#free').click();
  await p.evaluate(()=>dev.snap(dev.landmarks.city));
  await key('c');await key('c');
  await p.waitForFunction(()=>dev.cam===4);
  await drive.frames(p,16);await photo(p,'road');
  await p.evaluate(()=>dev.snap(dev.landmarks.gallery));
  await p.waitForFunction(()=>dev.climate.exposure>1.09);
  await photo(p,'tunnel');
  await p.evaluate(()=>dev.snap(dev.landmarks.city));
  await p.waitForFunction(()=>dev.climate.exposure<1.03);
  await p.setViewportSize({width:390,height:844});await drive.frames(p,8);
  await photo(p,'portrait');
  await p.setViewportSize({width:844,height:390});await drive.frames(p,8);
  await photo(p,'landscape');
  await p.close();
  assert.deepEqual(drive.errors,[]);
  console.log('Tyre grip, cameras, rain and exposure recovery passed');
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  if(!process.argv.includes('--drive'))await garage(b);
  if(!process.argv.includes('--park'))await highway(b);
 }finally{await b.close();}
})().catch(err=>{console.error(err,park.errors.slice(0,4),drive.errors.slice(0,4));process.exitCode=1;});
