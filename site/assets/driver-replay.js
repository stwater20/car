// Both games replay only the last run's sampled transforms. The compact
// personal-best trace on disk contains no traffic, lighting or camera data.
window.createDriverReplay = function createDriverReplay(game) {
  'use strict';
  const {drive,camera,sky,sun,composer,climate,review,pointAt,render}=game;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const lerp=(x,y,u)=>x+(y-x)*u;
  const rad=Math.PI/180;
  const area=review.querySelector('#paceOrbit');
  const tabs=review.querySelectorAll('[data-camera]');
  const badge=review.querySelector('#paceAction');
  let view='map', undo=[], gesture=null, lights;
  let azimuth=.88, altitude=.31, zoom=1, lastFrame='', held=0;
  // Save transforms, not meshes. This keeps the actual paint, wheels, plate,
  // lighting and shadows, and avoids allocating a second scene or GL context.
  function remember(object,...fields){
    for(const key of fields){
      const v=object[key];
      if(v?.clone && !v.isMaterial){
        const backup=v.clone();
        undo.push(()=>object[key].copy(backup));
      }else undo.push(()=>{object[key]=v;});
    }
  }
  function hide(object){
    if(!object)return;
    remember(object,'visible');object.visible=false;
  }
  function enter(){
    const car=game.player();
    lights={phase:climate.phase,weather:climate.mode};
    remember(camera,'position','quaternion','up','fov','near','visible');
    remember(camera.layers,'mask');
    remember(sky,'position');
    remember(sun,'position');remember(sun.target,'position');
    remember(climate.clock,'value');
    remember(car.root,'position','quaternion','visible');
    remember(car.body,'position','quaternion');
    remember(car.tailMat,'color');
    for(const w of car.wheels){
      remember(w.spin,'quaternion');remember(w.pivot,'quaternion');
    }
    game.enter(remember,hide,fn=>undo.push(fn));
    car.root.visible=true;
    camera.visible=false;camera.layers.enable(1);camera.near=.12;
    camera.up.set(0,1,0);
  }
  function leave(){
    for(let i=undo.length-1;i>=0;i--)undo[i]();
    undo=[];
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    climate.step(0,lights);
    game.restore();
  }
  function select(next){
    if(view==='map' && next!=='map')enter();
    if(view!=='map' && next==='map')leave();
    view=next;lastFrame='';gesture=null;
    review.dataset.camera=view;
    document.body.classList.toggle('viewingRun',view!=='map');
    for(const b of tabs)b.setAttribute('aria-pressed',String(view===b.dataset.camera));
    if(review.open)render();
  }
  for(const b of tabs)b.onclick=()=>select(b.dataset.camera);
  // Latch held buttons on entry so the A that opens replay can't pause it
  // immediately. Return the held mask before re-enabling the route board.
  function buttons(){
    try{
      const p=Array.from(navigator.getGamepads?.()||[]).find(p=>p && p.connected!==false);
      return p?p.buttons.reduce((bits,b,i)=>b.pressed?bits|(1<<i):bits,0):0;
    }catch{return 0;}
  }
  function cycle(step=1){
    const index=Array.from(tabs).findIndex(b=>b.dataset.camera===view);
    tabs[(index+step+tabs.length)%tabs.length].click();
  }
  function pad(){
    const bits=buttons(),pressed=bits&~held;held=bits;
    if(!pressed || document.hidden)return;
    const hit=i=>!!(pressed&(1<<i));
    if(hit(1)||hit(9))review.querySelector('#paceClose').click();
    else if(hit(0))review.querySelector('#pacePlay').click();
    else if(hit(3)||hit(5)||hit(4))cycle(hit(4)?-1:1);
    else if(hit(14)||hit(15)){
      const slider=review.querySelector('#paceSeek');
      slider.value=Number(slider.value)+(hit(14)?-1:1)*Math.max(1,slider.max/30);
      slider.dispatchEvent(new Event('input'));
    }else if(hit(12)||hit(13)){
      const rate=review.querySelector('#paceRate');
      rate.selectedIndex=clamp(rate.selectedIndex+(hit(12)?1:-1),0,rate.length-1);
    }
  }
  function reset(){
    if(view!=='map')select('map');
    azimuth=.88;altitude=.31;zoom=1;
    game.releasePad(buttons());
  }
  area.onpointerdown=e=>{
    if(view!=='orbit'||gesture)return;
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY};
    area.setPointerCapture(e.pointerId);
  };
  area.onpointermove=e=>{
    if(!gesture || gesture.id!==e.pointerId)return;
    azimuth-=(e.clientX-gesture.x)*.009;
    altitude=clamp(altitude+(e.clientY-gesture.y)*.006,.075,1.46);
    gesture.x=e.clientX;gesture.y=e.clientY;
    render();
  };
  area.onpointerup=area.onlostpointercapture=area.onpointercancel=e=>{
    if(gesture?.id===e.pointerId)gesture=null;
  };
  area.onwheel=e=>{
    if(view!=='orbit')return;
    e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.7,1.62);render();
  };
  area.ondblclick=()=>{
    if(view!=='orbit')return;
    azimuth=.88;altitude=.31;zoom=1;render();
  };
  // All cameras are functions of recorded time. Seeking backward, changing
  // playback rate or dropping a frame never integrates a different path.
  function position(run,p,time){
    const aspect=camera.aspect=innerWidth/innerHeight;
    const slim=clamp(1-aspect,0,.67);
    const size=game.scale();
    const hx=Math.sin(p.h),hz=Math.cos(p.h),height=p.y+.74*size;
    const at=t=>pointAt(run.points,t);
    let aimX=p.x,aimY=height,aimZ=p.z,x,y,z,fov;
    if(view==='orbit'){
      const angle=p.h+azimuth+(game.calm()?0:time*.17);
      const length=7.45*zoom*size/Math.min(1,aspect*1.18);
      const reach=Math.cos(altitude)*length;
      x=p.x+Math.sin(angle)*reach;z=p.z+Math.cos(angle)*reach;
      y=height+Math.sin(altitude)*length;
      fov=43;
    }else if(view==='side'){
      // A sequence of stationary roadside cameras pans as the car passes.
      const interval=drive?2.25:4.5, n=Math.floor(time/interval);
      const anchor=at(Math.min(run.time,(n+.56)*interval));
      const angle=anchor.h+(n%2 ? 1 : -1)*1.26;
      const reach=(drive?5.9:7.2)*size*(1+.82*slim);
      x=anchor.x+Math.sin(angle)*reach;z=anchor.z+Math.cos(angle)*reach;
      y=anchor.y+(drive?1.64:3.31)*size;
      const distance=Math.hypot(x-p.x,y-height,z-p.z);
      // If we cross a respawn cut or pass too close, use a local shot.
      if(distance>60 || distance<size*3.8){
        x=p.x+Math.sin(p.h+1.16)*reach;z=p.z+Math.cos(p.h+1.16)*reach;
        y=height+1.45*size;
      }
      fov=clamp(2*Math.atan((3.25*size)/Math.hypot(x-p.x,y-height,z-p.z)/Math.min(aspect,1))/rad,15,83);
    }else{
      const turn=at(time+.28).h-p.h;
      const lead=drive?2.85:1.14;
      const bend=clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-.53,.53);
      const accel=clamp(Math.abs(p.v)/53,0,1);
      const reach=(drive?6.92+accel:7.22)*size*(1+slim*.7);
      x=p.x-Math.sin(p.h-bend*.48)*reach;z=p.z-Math.cos(p.h-bend*.48)*reach;
      y=p.y+(drive?2.56:3.67)*size-Math.sin(p.pitch)*reach;
      aimX+=hx*lead;aimZ+=hz*lead;aimY+=Math.sin(p.pitch)*lead-(drive ? .52:.12);
      fov=52+slim*13;
    }
    const limit=game.clearance(p,x,y,z);
    if(limit<1){
      x=lerp(p.x,x,limit);z=lerp(p.z,z,limit);
      y=Math.max(y,p.y+(drive?3.1:4.6)*size);
      aimX=lerp(p.x,aimX,limit);aimZ=lerp(p.z,aimZ,limit);
      fov=Math.max(fov,62);
    }
    camera.position.set(x,game.elevation(p,x,y,z),z);
    // Leave space for the transport bar on short landscape screens.
    const inset=clamp((690-innerHeight)/350,0,1)*.085;
    const distance=Math.hypot(x-aimX,y-aimY,z-aimZ);
    camera.lookAt(aimX,aimY-inset*distance,aimZ);
    camera.fov=fov;camera.updateProjectionMatrix();
  }
  function draw(run,p,time){
    if(view==='map')return false;
    const key=[time,innerWidth,innerHeight,azimuth,altitude,zoom].join(',');
    if(lastFrame===key)return true;
    lastFrame=key;
    const car=game.player(), root=car.root;
    const a=p.from||p,b=p.to||p,f=p.frac||0;
    const mix=k=>lerp(a[k],b[k],f);
    root.position.set(p.x,p.y,p.z);root.rotation.set(-p.pitch,p.h,-p.roll,'YXZ');
    car.body.rotation.set(mix('lean'),0,mix('sway'));
    car.body.position.y=mix('heave');
    for(const w of car.wheels){
      w.spin.rotation.x=mix('spin');
      if(w.front)w.pivot.rotation.y=game.steer(w,p.steer);
    }
    car.tailMat.color.setRGB(p.brake?5:drive?2.2:1.15,p.brake ? .15:.06,p.brake ? .2:.06);
    const action=p.brake?'煞車':p.v<-.03?'倒車':a.boost?'噴射':Math.abs(p.v)<.04?'停穩':'行駛';
    badge.textContent=action;badge.classList.toggle('stopping',p.brake);
    position(run,p,time);
    sky.position.copy(camera.position);
    const shadow=drive?300:120;
    sun.position.copy(game.sunDirection).multiplyScalar(shadow).add(root.position);
    sun.position.y=Math.max(sun.position.y,p.y+shadow*.15);
    sun.target.position.copy(root.position);
    climate.clock.value=mix('rainTime');
    climate.step(0,a);
    game.pose(p,a,b,f);
    composer.render();
    game.after?.();
    return true;
  }
  addEventListener('resize',()=>{if(view!=='map')requestAnimationFrame(()=>{if(review.open)render();});});
  return {draw,reset,pad,cycle,open(){held=buttons();}};
};
