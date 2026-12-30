// Exercise the district map and drive the courses with gamepad inputs. The
// centreline read by the steering controller is the same one used to render.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const lib=require('./test_drive.cjs');
const path=require('node:path');

async function drive(){
  const {roads,car:c}=dev;
  const {activeRace,roads:list}=roads.debug;
  const id=activeRace.id;
  const points=id==='port'?activeRace.course.pts:list[0].pts.filter(p=>p.s>=21&&p.s<=activeRace.course.len+23);
  if(id==='hill')points.reverse();
  const step=activeRace.course.len/(points.length-1);
  const begin=performance.now(),log=[];
  let n=0,off=0;
  const before=dev.motion.impacts;
  return new Promise(resolve=>{
    function tick(){
      if(dev.state!=='drive'||performance.now()-begin>88000){
        inputPad({});resolve({state:dev.state,log,off,impacts:dev.motion.impacts-before});return;
      }
      const distance=p=>Math.hypot(p.x-c.x,p.z-c.z);
      while(n<points.length-1&&distance(points[n+1])<distance(points[n]))n++;
      const look=k=>points[Math.min(points.length-1,n+Math.round(k/step))];
      const v=c.speed,target=look(Math.max(5,v*.47)),h=target.yaw+(id==='hill'?Math.PI:0);
      const dx=target.x-(id==='port'?0:2.06*Math.cos(h))-c.x;
      const dz=target.z+(id==='port'?2.25:2.06*Math.sin(h))-c.z;
      const diff=c.heading-Math.atan2(dx,dz);
      const effort=Math.max(-1,Math.min(1,2*Math.sin(diff)*v*v/Math.max(5,Math.hypot(dx,dz))*1.09/(15+v*.17)+.13*c.w));
      const axis=Math.sign(effort)*(.095+.905*Math.pow(Math.abs(effort),1/1.32));
      let goal=id==='port'?51:28;
      if(id!=='port'){
        for(let i=4;i<=75;i+=5){
          const d=look(i+10).yaw-look(i).yaw;
          const radius=10/Math.max(.001,Math.abs(Math.atan2(Math.sin(d),Math.cos(d))));
          goal=Math.min(goal,Math.sqrt(radius*10.1+Math.max(0,i-v*.43)*20));
        }
      }
      const gas=goal>v?Math.min(1,(goal-v)*.38+.14):0,brake=v>goal+1?Math.min(1,(v-goal)*.2):0;
      inputPad({axis,buttons:{6:brake,7:gas}});
      if(!c.onRoad)off++;
      const t=(performance.now()-begin)/1000;
      if(!log.length||log.at(-1)[1]!==activeRace.index||t-log.at(-1)[0]>3){
        log.push([Math.floor(t),activeRace.index,n,Math.round(v*3.6),Math.round(c.x),Math.round(c.z),off]);
      }
      requestAnimationFrame(tick);
    }
    tick();
  });
}

async function races(browser){
  const p=await lib.setup(browser,{width:1220,height:730,init:lib.padEmulator});
  const click=s=>p.locator(s).click();
  await click('#explore');await click('#districtRaces');
  for(const id of ['port','chase','hill']){
    if(process.env.RACE&&process.env.RACE!==id)continue;
    await click('[data-destination='+id+']');await click('#districtStart');
    await lib.frames(p,5);
    const result=await p.evaluate(drive);
    console.log(id,result.state,result.off,result.impacts,result.log.slice(-6));
    assert.equal(result.state,'district');
    const record=await p.evaluate(id=>JSON.parse(localStorage['formosa.duels'])[id],id);
    assert(record.time>0);
    assert.equal(record.stars,3);
    assert.equal(result.impacts,0);
    assert.equal(result.off,0);
    console.log(await p.locator('#districtResult').textContent(),record);
    assert.equal(await p.evaluate(()=>dev.roads.racing),false);
  }
  await click('#districtClose');
  await p.keyboard.press('Escape');
  await click('#pTitle');
  assert.equal(await p.evaluate(()=>dev.roads.entered),false);
  await p.close();
}
async function captures(p,id){
  if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,id+'.png')});
}
async function city(browser,mobile){
  const p=await lib.setup(browser,{width:mobile?390:1210,height:mobile?844:750,mobile});
  const click=s=>mobile?p.locator(s).tap():p.locator(s).click();
  await p.waitForTimeout(800);
  await captures(p,'city-title'+mobile);
  await click('#explore');
  await captures(p,'city-map'+mobile);
  await click('[data-destination=market]');
  await click('#districtStart');await p.waitForTimeout(2000);
  assert.equal(await p.evaluate(()=>dev.roads.entered),true);
  await captures(p,'city-market'+mobile);
  await click('#navBtn');await click('[data-destination=fuel]');await click('#districtNavigate');
  await p.waitForFunction(()=>dev.roads.debug.guide.length>1);
  await click('#districtHUD');await click('#districtExit');
  assert.equal(await p.evaluate(()=>dev.roads.debug.target),null);
  if(mobile){
    await p.setViewportSize({width:844,height:390});await lib.frames(p,4);
    await click('#districtHUD');await captures(p,'district-wide');await click('#districtRaces');
    await click('#districtStart');await lib.frames(p,8);
    await captures(p,'district-race');
    await click('#pauseBtn');await click('#cityGuide');await click('#districtExit');
    assert.equal(await p.evaluate(()=>dev.roads.racing),false);
    await p.close();return;
  }
  const actors=await p.evaluate(()=>dev.roads.actors.map(t=>t.kind));
  assert(await p.evaluate(()=>dev.roads.debug.weatherClock>0));
  for(const k of ['bus','truck','bike','car','scooter'])assert(actors.includes(k));
  for(const id of ['fuel','repair','wash','parking','station','boats','hills','docks']){
    await click('#districtHUD');await click('[data-destination='+id+']');await click('#districtStart');
    await lib.frames(p,7);
    const pos=await p.evaluate(()=>{const {x,z,onRoad}=dev.car;return {q:dev.roads.query(x,z),onRoad,wet:dev.climate.wet};});
    assert(pos.q&&pos.onRoad,id);
    if(id==='boats')assert(pos.wet>0);
    if(id==='hills')assert.equal(pos.wet,0);
    await captures(p,id+'-visit');
  }
  await p.close();
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  if(!process.argv.includes('--city'))await races(b);
  if(!process.argv.includes('--races'))for(const mobile of [false,true])await city(b,mobile);
  assert.deepEqual(lib.errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e,lib.errors.slice(0,3));process.exitCode=1;});
