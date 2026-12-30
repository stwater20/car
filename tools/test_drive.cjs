// Offline Chrome tests for the actual Formosa Drive module. The #dev hook
// observes the game and chooses isolated test locations. All mission progress
// comes from simulated driver inputs. See README.md for setup.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const root = path.resolve(__dirname, '..');
const source = path.join(root, process.argv.includes('--built') ? '_site/drive/index.html' : 'drive.html');
const three = path.resolve(path.dirname(require.resolve('three')), '..');
const doc = fs.readFileSync(source, 'utf8').replaceAll('"site/assets/driver-', '"../assets/driver-');
const meta = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
const errors = [];

async function setup(b,{width,height,mobile,init}) {
  const p = await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  p.setDefaultTimeout(25000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await p.route('**/*',route=>{
    const u=new URL(route.request().url()), modules='/npm/three@0.160.0/';
    if(u.hostname==='localhost' && u.pathname==='/drive/') return route.fulfill({
      body:doc.startsWith('<!doctype')?doc:meta+doc,contentType:'text/html; charset=utf-8'
    });
    if(u.hostname==='cdn.jsdelivr.net' && u.pathname.startsWith(modules)) return route.fulfill({
      path:path.join(three,u.pathname.slice(modules.length)),headers:{'Access-Control-Allow-Origin':'*'}
    });
    if(u.hostname==='localhost' && u.pathname.startsWith('/assets/')) return route.fulfill({path:path.join(root,process.argv.includes('--built')?'_site':'site',u.pathname)});
    return route.fulfill({body:'',contentType:'text/css'});
  });
  await p.addInitScript(()=>localStorage.setItem('formosa.tutDone','true'));
  if(init)await p.addInitScript(init);
  await p.goto('http://localhost/drive/#dev');
  await p.waitForFunction(()=>!!window.dev);
  return p;
}
const frames=(p,n)=>p.evaluate(n=>new Promise(resolve=>{
  function tick(){if(--n<=0) resolve(); else requestAnimationFrame(tick);}
  requestAnimationFrame(tick);
}),n);
const padEmulator=()=>{
  const hw={mapping:'standard',connected:true,axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[hw]});
  window.inputPad=({axis=0,buttons={}})=>{
    hw.axes[0]=axis;
    hw.buttons.forEach((b,i)=>{b.value=buttons[i]??0;b.pressed=b.value>.5});
  };
};
const snap=(p,index,dir=1)=>p.evaluate(([i,d])=>dev.snap(i,d),[index,dir]);
async function observe(p){
 return p.evaluate(()=>{
   const c=dev.car;
   return {state:dev.state,gear:c.gear,dash:document.getElementById('gear').textContent,
    speed:c.speed,fwd:c.fwd,boost:c.boost,boosting:c.boosting,steer:c.steer,lock:c.lock,
    slip:c.slip,braking:c.braking,hold:c.hold,reverse:c.reverse,thr:c.thr,
    impacts:dev.motion.impacts,cooldown:dev.motion.cooldown,side:dev.at().side,station:dev.at().i,
    active:[...document.querySelectorAll('.tb.act')].map(e=>e.dataset.k)};
 });
}
const wait=async(p,predicate,arg,timeout=7600)=>{
  await p.waitForFunction(predicate,arg,{timeout});return observe(p);
};
const neutral=p=>wait(p,()=>!dev.car.reverse && dev.car.speed<.04 && dev.car.gear===0 && dev.car.thr<.01);
const log=(name,v={})=>console.log(name,JSON.stringify(v,(_,n)=>typeof n==='number'?Number(n.toFixed(3)):n));
async function keyboard(p){
 const kb=p.keyboard;
 await snap(p,605);
 const initial=await observe(p);
 await kb.down('a'); await wait(p,()=>dev.car.steer<-.26); await kb.up('a');
 await kb.down('ArrowRight'); await wait(p,()=>dev.car.steer>.28); await kb.up('ArrowRight');
 await wait(p,()=>Math.abs(dev.car.lock)<.015);
 await kb.down('Shift');await kb.down('w');
 const peak=await wait(p,()=>dev.car.boosting && dev.car.fwd>11);
 assert(peak.boost<initial.boost-.06);
 await kb.up('Shift');
 await wait(p,()=>!dev.car.boosting&&dev.car.fwd>16);
 await kb.up('w'); await kb.down('s');
 const braking=await wait(p,()=>dev.car.braking && dev.car.fwd>4 && !dev.car.reverse);
 const stopped=await wait(p,()=>dev.car.speed<.04 && !dev.car.reverse && dev.car.gear===0);
 assert(stopped.hold<.38);
 const reverse=await wait(p,()=>dev.car.gear===-1&&dev.car.fwd< -2);
 assert.equal(reverse.dash,'R'); await kb.up('s');
 await kb.down('w'); await wait(p,()=>!dev.car.reverse && dev.car.fwd>2.3);await kb.up('w');
 await kb.down('ArrowDown'); await wait(p,()=>dev.car.speed<.04 && !dev.car.reverse);await kb.up('ArrowDown');
 await p.waitForTimeout(560);
 const rest=await neutral(p);
 assert.equal(rest.dash,'N');assert.equal(rest.hold,0);assert(!rest.boosting);
 await kb.down('s');await wait(p,()=>dev.car.gear===-1 && dev.car.fwd< -1.7);await kb.up('s');
 await kb.down('Space');await neutral(p);await kb.up('Space');
 const released=await wait(p,()=>!dev.car.braking&&dev.car.hold===0);
 assert.equal(released.impacts,initial.impacts);
 log('Keyboard direction, boost, brake, reverse from rolling and stopped, neutral',{peak:peak.speed,brake:braking.fwd,reverse:reverse.fwd,gear:rest.dash});
 await kb.down('w');await wait(p,()=>dev.car.fwd>4);
 await kb.press('Escape');await wait(p,()=>dev.state==='pause');
 const paused=await p.evaluate(()=>[dev.car.x,dev.car.z,dev.traffic[0].s]);
 await p.waitForTimeout(200);
 assert.deepEqual(await p.evaluate(()=>[dev.car.x,dev.car.z,dev.traffic[0].s]),paused);
 await p.locator('#pResume').click();await kb.up('w');
 await wait(p,()=>dev.state==='drive' && dev.car.thr<.02);
 log('Pause freezes car and traffic, resume clears held key');
 await snap(p,697);
 await kb.down('ArrowUp');await wait(p,()=>dev.car.speed>16);
 await kb.down('a');await kb.down('Space');
 const slide=await wait(p,()=>dev.car.speed>8&&dev.car.braking&&Math.abs(dev.car.slip)>.26);
 await kb.up('a'); await kb.up('Space'); await kb.up('ArrowUp');
 const straight=await wait(p,()=>Math.abs(dev.car.steer)<.01&&Math.abs(dev.car.slip)<.09&&!dev.car.braking);
 assert.equal(straight.impacts,slide.impacts);
 log('Handbrake drift and grip recovery',{degrees:slide.slip*180/Math.PI,exit:straight.slip*180/Math.PI,steer:straight.steer});
 const gallery=await p.evaluate(()=>dev.landmarks.gallery);
 const dir=await p.evaluate(i=>dev.road(i).nx>0?1:-1,gallery);
 await snap(p,gallery,dir);
 const before=await observe(p);
 await kb.down('d');await kb.down('w');
 const impact=await wait(p,n=>dev.motion.impacts>n,before.impacts);
 await kb.up('w');await kb.up('d');
 assert(Math.abs(impact.side)<8.22);assert(impact.cooldown>0);
 await kb.press('r');await neutral(p);await frames(p,8);
 const after=await observe(p);
 assert(!after.boosting && !after.braking && !after.reverse && after.hold===0);
 assert.equal(after.impacts,impact.impacts);
 log('Collision limited by guardrail and reset clear',{side:impact.side,speed:impact.speed,impact:impact.impacts,reset:after.speed});
}
async function pad(p){
 const input=(axis=0,buttons={})=>p.evaluate(data=>inputPad(data),{axis,buttons});
 await snap(p,606);
 const cam=await p.evaluate(()=>dev.cam);
 await input(0,{3:1});await wait(p,prior=>dev.cam!==prior,cam);
 const switched=await p.evaluate(()=>dev.cam);
 await frames(p,12);assert.equal(await p.evaluate(()=>dev.cam),switched);
 await input();await frames(p,3);
 await input(0,{8:1});await wait(p,()=>dev.state==='board');
 await input();await frames(p,3);
 await input(0,{8:1});await wait(p,()=>dev.state==='drive');
 await input();await frames(p,3);
 await input(.05,{7:.03});await frames(p,5);
 const quiet=await observe(p);assert(Math.abs(quiet.lock)<.01 && quiet.speed<.03);
 await input(-.52,{7:.65});const analog=await wait(p,()=>dev.car.steer<-.05&&dev.car.fwd>2);
 assert(analog.thr>.4&&analog.thr<.75&&analog.lock>-.55);
 await input(.8,{7:1,5:1});await wait(p,()=>dev.car.steer>.12&&dev.car.boosting);
 await input(0,{6:1});await wait(p,()=>dev.car.braking);
 await wait(p,()=>dev.car.reverse && dev.car.fwd< -1.55);
 await input(0,{0:1});await neutral(p);await input();await frames(p,4);
 await input(0,{9:1,7:1});await wait(p,()=>dev.state==='pause');
 await input(0,{7:1});await frames(p,3);
 await input(0,{9:1,7:1});await wait(p,()=>dev.state==='drive');
 await input(0,{7:1});await frames(p,12);
 const locked=await observe(p);assert(locked.speed<.1 && locked.thr<.01);
 await input();await frames(p,3);await input(0,{7:1});await wait(p,()=>dev.car.fwd>2);
 await input(0,{12:1});await neutral(p);
 await input();await frames(p,2);
 log('Y switches camera once per press, Select opens/closes routes, D-pad up resets',{cam,switched});
 log('Virtual gamepad dead zone, proportional steer/throttle, RB boost, reverse, handbrake, Start pause and input latch',{lock:analog.lock,pedal:analog.thr,latchedSpeed:locked.speed});
}
async function traffic(p){
 // Find a car on a straight stretch of road and start 16 m behind it.
 const target=await p.evaluate(()=>{
  const {traffic,M,SEG,road,snap}=dev;
  const candidates=[];
  traffic.forEach((t,id)=>{
   if(t.kind!=='car'||t.braking||t.speed<4)return;
   const start=(Math.round(t.s-t.dir*16/SEG)+M)%M,r=road(start);
   const score=[];
   for(let u=0;u<90/SEG;u+=2){
    const s=road(start+u*t.dir);
    score.push(Math.abs((s.x-r.x)*r.nx+(s.z-r.z)*r.nz));
   }
   candidates.push({id,start,dir:t.dir,bend:Math.max(...score)});
  });
  const pick=candidates.sort((a,b)=>a.bend-b.bend)[0];
  snap(pick.start,pick.dir);
  return pick;
 });
 const kb=p.keyboard;
 const initial=await observe(p);
 await kb.press('f');await wait(p,id=>dev.traffic[id].courtesy>0,target.id);
 await kb.down('Shift');await kb.down('w');
 await wait(p,id=>dev.traffic[id].shift>.22,target.id);
 const impact=await wait(p,id=>dev.traffic[id].hit>0,target.id);
 await kb.up('Shift');await kb.up('w');await kb.down('Space');
 assert.equal(impact.impacts,initial.impacts+1);
 const pause=await neutral(p);
 await kb.up('Space');
 assert.equal(pause.impacts,impact.impacts);
 log('Horn makes lead car yield, collision with moving traffic is resolved once',{...target,impactSpeed:impact.speed,impacts:pause.impacts});
}
async function touch(p){
 const cdp=await p.context().newCDPSession(p);
 const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 const point=async(selector,id,rx=.5,ry=.5)=>{
  const locator=p.locator(selector);
  const r=await locator.boundingBox();assert(r,selector+' is not visible');
  const pos={x:r.x+rx*r.width,y:r.y+ry*r.height,id};
  assert(await locator.evaluate((el,q)=>el.contains(document.elementFromPoint(q.x,q.y)),pos),selector+' is not touchable');
  return pos;
 };
 for(const [width,height] of [[844,390],[390,844],[667,375],[320,568]]){
  await p.setViewportSize({width,height});await frames(p,5);await snap(p,611);
  const buttons=await p.evaluate(()=>[...document.querySelectorAll('.pedals .tb')].map(b=>{
   const {x,y,width:w,height:h}=b.getBoundingClientRect();
   return {k:b.dataset.k,left:x,right:innerWidth-x-w,top:y,bottom:innerHeight-y-h,minSize:Math.min(h,w)};
  }));
  for(const button of buttons)assert(button.left>=0&&button.right>=0&&button.top>=0&&button.bottom>=0&&button.minSize>=44,JSON.stringify(button));
  const start=await point('#steerZone',1,.42,.69),gas=await point('[data-k=gas]',2);
  const boost=await point('[data-k=boost]',3),hand=await point('[data-k=hand]',4),brake=await point('[data-k=brake]',5);
  const right={...start,x:start.x+55};
  await send('touchStart',start,gas);await send('touchMove',right,gas);
  const steering=await wait(p,()=>dev.car.lock>.33&&dev.car.fwd>1.5);
  await send('touchStart',right,gas,boost);await wait(p,()=>dev.car.boosting);
  await send('touchCancel');
  await wait(p,()=>!document.querySelector('.tb.act') && !dev.car.boosting && Math.abs(dev.car.lock)<.02 && dev.car.thr<.02);
  await send('touchStart',brake);await wait(p,()=>dev.car.gear===-1&&dev.car.fwd< -1.5);
  await send('touchEnd');await send('touchStart',hand);await neutral(p);await send('touchEnd');
  const end=await wait(p,()=>!document.querySelector('.tb.act')&&dev.car.hold===0&&!dev.car.braking);
  assert.equal(end.gear,0);assert.equal(end.reverse,false);
  await p.locator('#pauseBtn').tap();await wait(p,()=>dev.state==='pause');
  await p.locator('#pResume').tap();await wait(p,()=>dev.state==='drive');
  log('Multitouch gas, drag, boost, cancel, reverse, handbrake and pause',{width,height,lock:steering.lock,active:end.active});
 }
}

async function roadside(p){
  await p.keyboard.press('j');
  await p.locator('#depart').click();
  await wait(p,()=>dev.trip.active && dev.state==='drive');
  await p.keyboard.press('g');
  await p.keyboard.press('g');
  await p.waitForSelector('#citation:visible');
  assert.deepEqual(await p.evaluate(()=>[dev.roadside.fines,dev.trip.charge]),[1,5]);
  await p.keyboard.press('r');
  await wait(p,()=>dev.trip.charge===9);
  await p.keyboard.press('j');
  await p.locator('#depart').click();
  await wait(p,()=>dev.trip.active && dev.trip.charge===0 && dev.roadside.fines===0);
  await p.keyboard.press('c');await p.keyboard.press('c');
  await wait(p,()=>dev.cam===4);
  await p.keyboard.down('w');
  await wait(p,()=>dev.car.fwd>4);
  await p.keyboard.up('w');await p.keyboard.press('Escape');
  await p.locator('#pTrips').click();await p.locator('#free').click();
  await wait(p,()=>!dev.trip.active && dev.state==='drive');
  log('Ticket, cooldown, reset, restart, cockpit and return to free drive');
}

// Follow a target on the road with a look-ahead steering controller. Brake
// for curvature, lead cars, crossings and stop boxes. No writes to dev.
const play=async ({speed,seconds,lane})=>{
 const {car:c,M,SEG,road,at,trip,traffic,trafficCtl}=dev;
 let start=performance.now(),dist=0,prev=at().t,log=[],last=0,offRoad=0,err=0,peak=0,impact=dev.motion.impacts;
 let zone=0;
 return new Promise(resolve=>{
  function tick(){
   let q=at(),i=q.i,t=(performance.now()-start)/1000, v=c.speed;
   let ahead=Math.round(Math.max(5,v*.45)/SEG), f=road(i+ahead),side=lane??(trip.active && trip.lane ? trip.lane : 2.24);
   let dx=f.x+f.nx*side-c.x, dz=f.z+f.nz*side-c.z;
   let diff=Math.atan2(Math.sin(c.heading-Math.atan2(dx,dz)),Math.cos(c.heading-Math.atan2(dx,dz)));
   const ay=Math.min(25,15+v*.17);
   let demand=2*Math.sin(diff)*v*v/Math.max(5,Math.hypot(dx,dz))/ay;
   let steer=Math.max(-1,Math.min(1,demand*1.1+.14*c.w));
   const axis=Math.sign(steer)*(.095+.905*Math.pow(Math.abs(steer),1/1.32));
   let goal=speed;
   for(let j=5;j<55;j+=6){
    const a=road(i+j),b=road(i+j+6);
    let radius=6*SEG/Math.max(.001,Math.hypot(a.tx-b.tx,a.tz-b.tz));
    goal=Math.min(goal, Math.sqrt(radius*12+Math.max(0,j*SEG-v*.4)*26));
   }
   if(!trip.rally)for(const a of traffic){
     const d=(a.s-q.t+M)%M*SEG;
     if(d<72 && a.dir===1 && a.kind==='car')goal=Math.min(goal, Math.max(0,a.speed+(d-10)*.85));
   }
   if(!trip.rally)for(const a of trafficCtl.crossings){
    const d=(a.i-q.t+M)%M*SEG;
    if(a.phase!=='green'&& d<60 && d>3)goal=Math.min(goal,Math.max(0,(d-12)*.92));
   }
   if(trip.active && trip.stop && trip.distance<80){goal=Math.min(goal,Math.sqrt(Math.max(0,trip.distance-1)*17));} const hand=trip.stop && trip.distance<4?1:0;
   const gas=goal>v?Math.min(1,(goal-v)*.38+.13):0;
   const brake=goal<v-1?Math.min(1,(v-goal)*.19):0;
   inputPad({axis,buttons:{0:hand,6:brake,7:gas}});
   dist+=((q.t-prev+M*1.5)%M-M/2)*SEG;prev=q.t;
   if(t>last || impact!==dev.motion.impacts || zone!==trip.index){
    zone=trip.index;impact=dev.motion.impacts;last=t+4;
    log.push([t.toFixed(1),i,Math.round(v*3.6),q.side.toFixed(1),Math.round(dist),impact,zone,trip.distance?.toFixed(1),dev.state]);
   }
   if(q.d>7)offRoad++; err=Math.max(err,Math.abs(q.side-side));peak=Math.max(peak,v);
   if(t>seconds || dev.state!=='drive') {
     inputPad({});
     resolve({log,offRoad,err,peak,impact,dist,state:dev.state,result:localStorage['formosa.trips']});return;
   }
   requestAnimationFrame(tick);
  }
  tick();
 })
};

async function tours(p){
  await p.keyboard.press('j');
  const ids=['pacific','postcard','express','line','apex','loop'];
  let firstClean=-1;
  assert.equal(await p.locator('#paths button').count(),ids.length);
  for(let i=0;i<ids.length;i++){
    await p.locator('#paths button').nth(i).click();
    await p.locator('#depart').click();
    await frames(p,6);
    const r=await p.evaluate(play,{speed:[42,29,19,23,27,38][i],seconds:[70,105,115,80,90,360][i]});
    assert.equal(r.state,'board',JSON.stringify(r.log.slice(-5)));
    const saved=JSON.parse(r.result)[ids[i]];
    assert.equal(saved.splits.length,[5,3,3,7,5,24][i]);
    assert(saved.stars>=1 && saved.stars<=3);
    assert.equal(saved.splits.at(-1),saved.time);
    const [charge,ghostTime]=await p.evaluate(()=>[dev.trip.charge,dev.paceGhost.lastTime]);
    assert.equal(ghostTime,charge ? 0 : saved.time,ids[i]+' clean ghost');
    if(!charge && firstClean<0){
      firstClean=i;
      await p.locator('#paceOpen').click();
      await p.locator('#paceRate').selectOption('2');
      await p.locator('#paceSeek').press('End');
      assert.equal(await p.locator('#pacePlay').textContent(),'播放');
      // The range element advances in centiseconds. The stored split and ghost
      // keep full physics precision, checked above.
      const end=Math.round(saved.time*100)/100;
      assert.equal(Number(await p.locator('#paceSeek').getAttribute('max')),end);
      assert.equal(Number(await p.locator('#paceSeek').inputValue()),end);
      await p.locator('#paceClose').click();
    }
    log(ids[i],{time:saved.time,stars:saved.stars,metres:r.dist,offRoad:r.offRoad,impacts:r.impact});
  }
  await p.reload();await p.waitForFunction(()=>!!window.dev);
  await p.locator('#titleRoutes').click();
  assert.equal(await p.locator('#paths button b').count(),ids.length);
  assert.deepEqual(await p.evaluate(()=>Object.keys(JSON.parse(localStorage['formosa.trips']))),ids);
  assert(firstClean>=0,'Expected at least one penalty-free route');
  await p.locator('#paths button').nth(firstClean).click();
  await p.locator('#routeName .paceBadge').waitFor();
  await p.locator('#depart').click();
  await p.keyboard.down('w');await wait(p,()=>dev.car.speed>7);await p.keyboard.up('w');
  await wait(p,()=>dev.paceGhost.active);
  log('Trip replay and restored ghost',{route:ids[firstClean]});
}

async function main(){
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const modes={keyboard,pad,touch,traffic,roadside};
  if(process.argv.includes('--trips')) modes.tours=tours;
  for(const [mode,run] of Object.entries(modes)){
    const mobile=mode==='touch';
    const init=mode==='pad'||mode==='tours'?padEmulator:undefined;
    const p=await setup(browser,{width:mobile?844:1000,height:mobile?390:660,mobile,init});
    try{
      await p.locator('#go').click();await wait(p,()=>dev.state==='drive');await frames(p,6);
      await run(p);
      assert.deepEqual(errors,[]);
    }catch(e){
      log(mode+' failed',await observe(p));throw e;
    }finally{await p.close();}
  }
 }finally{await browser.close();}
}
module.exports={setup,errors,padEmulator,play,frames};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
