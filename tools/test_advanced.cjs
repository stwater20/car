// Play every parking worksite through normal menus and virtual controller
// inputs. Telemetry is read only. The turn controller follows the rear axle.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {open,errors}=require('./test_parking.cjs');
function drive(id){
  const {car:c,L}=dev,pi=Math.PI;
  const pad={mapping:'standard',connected:true,axes:[0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
  const trace=[];
  const turn=['spiral','down','bus'].includes(id),bus=id==='bus',down=id==='down';
  const R=bus?12:11, X=bus?0:11,Z=bus?-6:0,end=bus?pi*.5:pi*1.5;
  const spec=bus?{rear:3.02,wb:6.09,maxD:.64}:dev.VEH.find(v=>v.id===(down?'suv':'gt'));
  let frames=0,maxY=0,lowY=100,completed=0,lastLabel='';
  return new Promise(resolve=>{
    function step(){
      if(dev.state!=='play'||++frames>8100){
        pad.buttons[6].value=pad.buttons[7].value=0;
        resolve({end:document.querySelector('#resTitle').textContent,state:dev.state,maxY,lowY,
          completed,income:L.valetIncome,trace:trace.slice(-8)});
        return;
      }
      const target=L.target;
      if(lastLabel!==target.label){completed++;lastLabel=target.label;}
      const y=L.groundY?.(c.x,c.z)||0;
      maxY=Math.max(y,maxY);lowY=Math.min(y,lowY);
      const x=c.x-Math.sin(c.h)*spec.rear,z=c.z-Math.cos(c.h)*spec.rear;
      const backing=id==='cargo'||id==='semi'||id==='valet'&&Math.cos(c.h)<0;
      let steer=0,distance=(target.cz-(L.tow?L.tow.box.cz:c.z))*(backing&&id!=='valet'?-1:1);
      if(!backing && (id==='market'||id==='valet')){
        const v=dev.VEH.find(v=>v.id===(id==='valet'&&target.cx<0?'suv':'kei'));
        const x=c.x-Math.sin(c.h)*v.rear,z=c.z-Math.cos(c.h)*v.rear;
        const lead=2.65,px=target.cx;
        const side=Math.cos(c.h)*(px-x)-Math.sin(c.h)*lead;
        steer=-Math.atan2(2*v.wb*side,(px-x)**2+lead**2)/v.maxD;
      }
      if(turn){
        const lead=bus?4.55:2.6;
        let a=Math.atan2(z-Z,X-x);
        if(a<0)a+=pi*2;
        if(x<X&&z<Z){
          if(bus||x<X-R/2&&z>Z-R*.61)a=(z-Z)/R;
          else a=end+(X-x)/R;
        }
        if(bus && x>=0)a=end+x/R;
        const k=a+(down?-lead:lead)/R;
        let px=X-R*Math.cos(k),pz=Z+R*Math.sin(k);
        if(k<0){px=X-R;pz=Z+k*R;}
        else if(k>end){px=X+(bus?1:-1)*(k-end)*R;pz=Z+(bus?1:-1)*R;}
        const side=Math.cos(c.h)*(px-x)-Math.sin(c.h)*(pz-z);
        steer=-Math.atan2(2*spec.wb*side,(px-x)**2+(pz-z)**2)/spec.maxD;
        distance=down?(a>.3?30:c.z-target.cz):a<end-.45?30:(target.cx-c.x)*(bus?1:-1);
      }
      const axis=(Math.sqrt(.52**2+1.92*Math.min(1,Math.abs(steer)))-.52)/.96;
      pad.axes[0]=Math.sign(steer)*(.10+.9*axis);
      const demand=distance<.065?0:Math.min(1,Math.sqrt(3.1*distance)/(backing?2:3.2));
      pad.buttons[6].value=backing&&demand?.04+.96*demand:0;
      pad.buttons[7].value=!backing&&demand?.04+.96*demand:0;
      if(frames%12===0)trace.push([c.x,c.z,c.h,c.v,y,steer,distance].map(v=>+v.toFixed(3)));
      requestAnimationFrame(step);
    }
    step();
  });
}
const list=['spiral','down','lift','valet','bus','cargo','semi','market','yard'];
async function challenges(b){
  const p=await open(b,'dev'),click=s=>p.locator(s).click();
  const subset=process.argv.slice(2).filter(id=>list.includes(id));
  const shot=async name=>{
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+name+'.png'});
  };
  await click('#toParking');assert.equal(await p.locator('#parkingRoutes button').count(),9);
  for(const id of subset.length?subset:list){
    await click('[data-parking='+id+']');
    if(id==='yard')await click('#yardGo');
    assert(p.url().endsWith('#parking-'+id));
    await click('#inGo');await shot(id+'-launch');
    const play=p.evaluate(drive,id);
    if(process.env.SHOTS){
      await p.waitForTimeout(id==='lift'?8200:4850);await shot(id+'-drive');
      if(['down','spiral'].includes(id)){await p.waitForTimeout(8900);await shot(id+'-mid');}
    }
    const result=await play;
    assert.equal(result.state,'result',JSON.stringify(result));
    await p.locator('#result').waitFor();
    const stars=await p.locator('#resStars .on').count();
    console.log(id,stars,await p.locator('#resStats').textContent(),result.end,result.income||'');
    if(['down','spiral','lift'].includes(id))assert(result.maxY>5&&result.lowY<.01,JSON.stringify(result));
    if(id==='valet')assert(result.completed===3&&result.income>=900,JSON.stringify(result));
    if(id==='yard')assert(!await p.evaluate(()=>JSON.parse(localStorage.getItem('park.advanced'))?.yard));
    else assert.equal(stars,3,JSON.stringify(result));
    assert.equal(await p.evaluate(()=>dev.goal()),true);
    assert.equal(await p.evaluate(()=>dev.hit()),null);
    if(['lift','semi','valet'].includes(id)){
      await click('#paceOpen');await click('#paceReview [data-camera=follow]');
      await p.locator('#paceSeek').press('End');await p.locator('#paceSeek').press('Home');
      await click('#paceClose');assert(await p.evaluate(()=>dev.goal()));
    }
    await click('#resList');assert.deepEqual(errors,[]);
  }
  if(!subset.length)assert.match(await p.locator('#parkingStars').textContent(),/24 \/ 24/);
  await click('#parkingBack');await p.locator('#toParking').waitFor();
  await p.close();
}
async function editor(b){
  const p=await open(b,'dev',true),tap=s=>p.locator(s).tap();
  const shot=async name=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+name+'.png'});};
  await shot('touch-title');
  await tap('#toParking');await tap('#realCab');
  await tap('[data-parking=yard]');await shot('touch-editor');
  const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('park.yard')));
  const put=async(x,z)=>{
    const el=p.locator('#yardMap');await el.scrollIntoViewIfNeeded();
    const r=await el.boundingBox();
    await el.tap({position:{x:r.width*(.5-x/32),y:r.height*(.5-z/32)}});
  };
  await tap('#yardClear');assert.equal((await read()).length,1);
  await put(0,-11);assert.equal((await read()).length,1);
  await put(0,-3);await tap('#yardRotate');await tap('[data-prop=car]');await put(6,5);
  await tap('[data-prop=bay]');await put(-5,4);
  const scene=await read();
  assert.deepEqual(scene,[['bay',-5,4,1],['cone',0,-3,0],['car',6,5,1]]);
  await tap('[data-prop=erase]');await put(0,-3);assert.equal((await read()).length,2);
  await tap('#yardUndo');assert.deepEqual(await read(),scene);
  await tap('#yardGo');await p.locator('#parkingSpec').selectOption('suv');
  await tap('#inGo');
  assert.deepEqual(await p.evaluate(()=>[dev.L.target.cx,dev.L.target.cz,dev.L.target.rot]),[-5,4,Math.PI/2]);
  assert(await p.locator('#hCam').isHidden());assert(await p.locator('.sensors').isHidden());
  await p.keyboard.press('c');await p.keyboard.press('n');await p.keyboard.press('h');
  await shot('touch-real');assert(await p.locator('#radarMap').isHidden());
  await tap('#hPause');await tap('#pCab');await tap('#pResume');
  assert(await p.locator('#hCam').isVisible());
  await tap('#hPause');await tap('#pList');
  await tap('[data-parking=lift]');
  await p.locator('#parkingSpec').selectOption('cargo');
  assert(await p.locator('#inGo').isDisabled());
  assert.match(await p.locator('#inVeh').textContent(),/限高/);
  await shot('touch-oversize');
  await p.locator('#parkingSpec').selectOption('gt');
  assert(await p.locator('#inGo').isEnabled());
  await tap('#inGo');await p.keyboard.down('w');
  await p.locator('#result').waitFor();await p.keyboard.up('w');
  assert.match(await p.locator('#resTitle').textContent(),/升降柵欄/);
  await tap('#resRewind');await tap('#hPause');await tap('#pRetry');
  assert.equal(await p.evaluate(()=>dev.L.groundY(0,0)),0);
  await tap('#hPause');await tap('#pList');
  await tap('[data-parking=market]');await tap('#inGo');
  const a=await p.evaluate(()=>dev.L.seed);
  await p.keyboard.press('r');assert.notEqual(a,await p.evaluate(()=>dev.L.seed));
  await p.waitForFunction(()=>dev.L.movers[0].r.cz>9 && dev.L.movers[1].r.cz<4);
  console.log('Touch editor, cabin lock, clearance, gate impact, rewind, moving traffic and retry passed');
  await p.close();
}
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true});
  try{
    if(!process.argv.includes('--editor'))await challenges(b);
    if(!process.argv.some(id=>list.includes(id)))await editor(b);
    assert.deepEqual(errors,[]);
  }finally{await b.close();}
})().catch(e=>{console.error(errors.slice(0,2),e);process.exitCode=1;});
