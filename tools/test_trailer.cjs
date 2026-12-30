const assert = require('node:assert/strict');
const { chromium }=require('playwright-core');
const { open,errors }=require('./test_parking.cjs');

// Supply stick and trigger input through the standard Gamepad API. Only read
// the rendered game's telemetry to follow the line and stop at the bay.
function drive(id){
  const { car:c,L,VEH }=dev;
  const tow=L.tow, suv=VEH.find(v=>v.id==='suv');
  const pad={mapping:'standard',connected:true,axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
  const trace=[];let frames=0, peak=0;
  return new Promise(resolve=>{
    function step(){
      if(dev.state!=='play'||++frames>4800){
        pad.buttons[6].value=pad.buttons[7].value=0;
        resolve({end:document.querySelector('#resTitle').textContent,state:dev.state,peak,trace:trace.slice(-6)});
        return;
      }
      const x=c.x-Math.sin(c.h)*suv.rear,z=c.z-Math.cos(c.h)*suv.rear;
      const r=tow.box;
      const turn=id==='orchard',swerve=id==='festival';
      const backing=id==='lake'||(swerve&&tow.check);
      let px=x,pz=z+3;
      if(turn){
        const radius=9,a=x>=-1 ? Math.PI/2+(x+1)/radius : z<=1 ? (z-1)/radius : Math.atan2(z-1,-1-x);
        const t=a+3/radius;
        if(t<=0){px=-10;}
        else if(t>=Math.PI/2){px=-1+(t-Math.PI/2)*radius;pz=10;}
        else{px=-1-radius*Math.cos(t);pz=1+radius*Math.sin(t);}
      }else if(swerve&&!tow.check){
        const t=Math.max(0,Math.min(1,(pz+14)/18));
        px=-4+8*t*t*(3-2*t);
      }
      const side=Math.cos(c.h)*(px-x)-Math.sin(c.h)*(pz-z);
      const steer=backing?0:-Math.atan2(2*suv.wb*side,(px-x)**2+(pz-z)**2)/suv.maxD;
      const axis=(Math.sqrt(.52**2+1.92*Math.min(1,Math.abs(steer)))-.52)/.96;
      pad.axes[0]=Math.sign(steer)*(.10+.9*axis);
      const distance=turn?11.8-r.cx:swerve&&!tow.check?12.85-r.cz:r.cz-L.target.cz;
      const demand=distance<.065?0:Math.min(1,Math.sqrt(3.2*distance)/(backing?2:3.2));
      pad.buttons[6].value=backing&&demand ? .04+.96*demand:0;
      pad.buttons[7].value=!backing&&demand ? .04+.96*demand:0;
      peak=Math.max(peak,Math.abs(c.h-r.rot)*180/Math.PI);
      if(frames%20===0)trace.push([c.x,c.z,c.h,r.cx,r.cz,r.rot,steer,c.v,distance].map(v=>+v.toFixed(3)));
      requestAnimationFrame(step);
    }
    step();
  });
}

async function challenges(browser){
  const page=await open(browser,'dev');
  const click=s=>page.locator(s).click();
  await click('#toTrailer');
  assert.equal(await page.locator('#trailerRoutes button').count(),3);
  for(const id of ['lake','orchard','festival']){
    await click(id==='lake'?'[data-trailer=lake]':'#resNext');
    assert(page.url().endsWith('#trailer-'+id));
    await click('#inGo');
    const result=await page.evaluate(drive,id);
    assert.equal(result.state,'result',JSON.stringify(result));
    await page.locator('#result').waitFor();
    assert.equal(await page.locator('#resStars .on').count(),3,JSON.stringify(result));
    assert.equal(await page.evaluate(()=>dev.goal()),true);
    assert.equal(await page.evaluate(()=>dev.hit()),null);
    if(id!=='lake')assert(result.peak>10 && result.peak<62);
    console.log(id,await page.locator('#resStats').textContent(),await page.locator('#resJob').textContent());
    if(id==='orchard'){
      const pose=()=>page.evaluate(()=>[dev.L.tow.box,dev.L.tow.spin,dev.car.x,dev.car.z]);
      const before=await pose();
      await click('#paceOpen');await click('#paceReview [data-camera=follow]');
      await page.locator('#paceSeek').press('End');
      await page.locator('#paceSeek').press('Home');
      await click('#paceReview [data-camera=side]');
      await click('#paceClose');assert.deepEqual(await pose(),before);
    }
  }
  await click('#resList');
  assert.match(await page.locator('#trailerStars').textContent(),/9 \/ 9/);
  await page.reload();
  await page.waitForFunction(()=>document.getElementById('trailerStars').textContent.includes('9 / 9'));
  assert.match(await page.locator('#trailerPrize').textContent(),/已解鎖.*珊瑚橙/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('park.academy')),null);
  await page.close();
}

async function rewind(browser){
  // Drive straight past the green bay by holding the touch pedal. Only
  // the trailer can reach the guardrail from this position.
  const p=await open(browser,'trailer-lake',true);
  const cdp=await p.context().newCDPSession(p);
  const r=await p.locator('.tb[data-k=rev]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:r.x+r.width/2,y:r.y+r.height/2}]});
  await p.locator('#pip').waitFor();
  await p.locator('#result').waitFor({timeout:60000});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.match(await p.locator('#resTitle').textContent(),/拖車撞到護欄/);
  await p.locator('#resRewind').tap();
  await p.locator('#hPause').tap();await p.locator('#pRetry').tap();
  assert.match(await p.locator('#hName').textContent(),/折角 0°/);
  await p.locator('#hPause').tap();await p.locator('#pList').tap();
  assert.match(await p.locator('#trailerStars').textContent(),/0 \/ 9/);
  console.log('Trailer touch reverse, impact, rewind, restart and stage select passed');
  await p.close();
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await challenges(browser);
    await rewind(browser);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e,errors.slice(0,3));process.exitCode=1;});
