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
  const inspect=review.querySelector('#paceInspect'), repeat=review.querySelector('#paceLoop');
  const trace=createTracePanel(review,drive);
  const threeD=id=>id!=='map'&&id!=='chart';
  inspect.onclick=()=>select(view==='chart'?'map':'chart');
  repeat.onclick=()=>trace.loopAt(+review.querySelector('#paceSeek').value);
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
    if(!threeD(view)&&threeD(next))enter();
    if(threeD(view)&&!threeD(next))leave();
    trace.panel.hidden=next!=='chart';
    inspect.setAttribute('aria-pressed',String(next==='chart'));
    view=next;lastFrame='';gesture=null;
    review.dataset.camera=view;
    document.body.classList.toggle('viewingRun',threeD(view));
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
    else if(hit(2))inspect.click();
    else if(hit(8))repeat.click();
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
    trace.clear();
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
    if(view==='chart'){trace.show(p,time);return true;}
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
  return {draw,reset,pad,cycle,clearLoop:trace.clear,get loop(){return trace.loop;},
    open(run){held=buttons();trace.prepare(run);}};
  // Review the same time samples as the map and chase cameras. Cache the
  // complete trace once. During playback only the cursor and values move.
  function createTracePanel(review,drive){
    const $=id=>review.querySelector('#'+id);
    const panel=document.createElement('section');
    panel.id='paceChart';panel.hidden=true;
    panel.innerHTML=`
      <div class="traceKey"><span id="traceSpeed"></span><span id="traceGas"></span><span id="traceBrake"></span><span id="traceTurn"></span></div>
      <div id="tracePlot">
        <canvas id="traceLines" width="1320" height="410" aria-label="本趟速度、油門、煞車與前輪轉角曲線，拖曳定位"></canvas>
        <i id="traceWindow" hidden></i><i id="traceCursor"></i>
      </div>
      <div id="traceSummary"></div><div id="traceMarks"></div><p id="traceTip"></p>`;
    $('paceMap').before(panel);
    const plot=$('tracePlot'),slider=$('paceSeek'),canvas=$('traceLines');
    const ctx=canvas.getContext('2d'),w=canvas.width;
    const abs=Math.abs, pct=n=>Math.round(n*100)+'%', kmh=v=>(abs(v)*3.6).toFixed(drive?0:1);
    const time=t=>{
      const n=Math.round(t*10);
      return Math.floor(n/600)+':'+(n%600/10).toFixed(1).padStart(4,'0');
    };
    const speed=p=>abs(p.v),wheel=p=>abs(p.turn);
    let run,loop=null;
    function jump(t){
      slider.value=t;
      slider.dispatchEvent(new Event('input'));
    }
    function loopAt(t){
      if(loop){clear();return;}
      const start=Math.max(0,Math.min(t-2,run.time-4));
      const end=Math.min(start+4,run.time);
      loop={start,end};
      $('traceWindow').hidden=false;
      $('traceWindow').style.left=100*start/run.time+'%';
      $('traceWindow').style.width=100*(end-start)/run.time+'%';
      $('paceLoop').setAttribute('aria-pressed','true');
      $('paceLoop').title=time(start)+' – '+time(end)+'，按一下解除';
      jump(start);$('pacePlay').click();
    }
    function clear(){
      loop=null;$('traceWindow').hidden=true;
      $('paceLoop').setAttribute('aria-pressed','false');
      $('paceLoop').title='循環播放前後四秒，手把 Select';
    }
    function seek(e){
      const r=plot.getBoundingClientRect();
      jump(run.time*Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)));
    }
    plot.onpointerdown=e=>{e.preventDefault();plot.setPointerCapture(e.pointerId);seek(e);};
    plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))seek(e);};
    function prepare(data){
      run=data;clear();
      const points=run.points;
      const peak=fn=>points.reduce((a,b)=>fn(b)>fn(a)?b:a);
      const fast=peak(speed),corner=peak(wheel),bend=peak(p=>abs(p.bend||0));
      let metres=0,brake=0,changes=0,previous=0,firstBrake=null;
      for(let n=1;n<points.length;n++){
        const a=points[n-1],b=points[n];
        if(b.cut){previous=0;continue;}
        metres+=Math.hypot(b.x-a.x,b.z-a.z);
        if(a.brake && speed(a)>.05){
          brake+=b.t-a.t;
          if(!firstBrake||speed(a)>speed(firstBrake))firstBrake=a;
        }
        if(speed(b)>.11){
          const sign=Math.sign(b.v);
          if(previous&&previous!==sign)changes++;
          previous=sign;
        }
      }
      const marks=$('traceMarks');marks.replaceChildren();
      function mark(label,p,tip){
        const b=document.createElement('button');b.type='button';
        b.textContent=label+'  '+time(p.t);
        b.onclick=()=>{clear();jump(p.t);$('traceTip').textContent=tip;};
        marks.append(b);
      }
      mark('最高速',fast,'最高 '+kmh(fast.v)+' km/h。'+(drive?'前方有彎時，先在直線收油減速，再平順轉向。':'靠近車位先放開油門，最後一段用慢行對準。'));
      if(firstBrake)mark('煞車點',firstBrake,'在 '+kmh(firstBrake.v)+' km/h 煞車。按「循環」觀察入彎或停車前後的速度變化。');
      if(abs(bend.bend||0)>.06)mark('最大折角',bend,'拖車折角達 '+Math.round(abs(bend.bend)*180/Math.PI)+'°。倒車時折角越來越大，可以先向前拉直。');
      else if(wheel(corner)>.005)mark('最大轉角',corner,'前輪'+(corner.turn>0?'右':'左')+'轉 '+Math.round(wheel(corner)*180/Math.PI)+'°。'+(drive?'出彎逐漸回正再加油，避免突然大幅反打。':'倒車時留意車頭外擺，提早把方向盤回正。'));
      if(marks.children.length===1){
        const lift=points.find((p,i)=>i&&points[i-1].gas>.02&&p.gas<=.02);
        if(lift)mark('首次收油',lift,'留意收油後的滑行距離，提早為停車或轉彎做準備。');
      }
      $('traceSummary').textContent=(metres>999?(metres/1000).toFixed(2)+' km':metres.toFixed(drive?0:1)+' m')+
        '　行進煞車 '+brake.toFixed(1)+' 秒　'+(drive?'均速 '+kmh(metres/run.time)+' km/h':'換向 '+changes+' 次');
      $('traceTip').textContent=(run.rival?'虛線是上次最佳車速。':'')+'拖曳曲線或點時間標記，再切換 3D 視角看同一刻。';
      ctx.clearRect(0,0,w,410);
      ctx.fillStyle='#14263c';ctx.fillRect(0,153,w,128);
      ctx.fillStyle='#aacbef26';
      for(let n=1;n<12;n++)ctx.fillRect(n*w/12,0,2,410);
      ctx.fillRect(0,344,w,2);
      const draw=(samples,color,width,project)=>{
        ctx.beginPath();
        for(const p of samples){
          const x=w*p.t/run.time,y=project(p);
          if(p.cut)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          if(x>w)break;
        }
        ctx.strokeStyle=color;ctx.lineJoin='round';ctx.lineWidth=width;ctx.stroke();
      };
      let top=Math.max(speed(fast),.1),max=Math.max(wheel(corner),.01);
      if(run.rival)for(const p of run.rival.points)if(p.t<=run.time)top=Math.max(top,speed(p));
      const curve=p=>147-speed(p)*135/top;
      if(run.rival){
        ctx.setLineDash([13,10]);draw(run.rival.points,'#b4cad3',3,curve);ctx.setLineDash([]);
      }
      draw(points,'#65e8ff',5,curve);
      draw(points,'#68ecac',5,p=>272-p.gas*109);
      draw(points,'#ff6685',5,p=>p.brake?164:274);
      draw(points,'#ffcd56',5,p=>344+p.turn*57/max);
    }
    function show(p,t){
      const a=p.from||p,b=p.to||p,r=p.frac||0;
      const angle=(a.turn*(1-r)+b.turn*r)*180/Math.PI;
      $('traceSpeed').textContent=kmh(p.v)+' km/h';
      $('traceGas').textContent='油門 '+pct(a.gas*(1-r)+b.gas*r);
      $('traceBrake').textContent=p.brake?'煞車中':'未煞車';
      $('traceTurn').textContent=(abs(angle)<.5?'正':angle>0?'右':'左')+' '+Math.round(abs(angle))+'°';
      $('traceCursor').style.left=100*t/run.time+'%';
    }
    return {panel,prepare,show,loopAt,clear,get loop(){return loop;}};
  }
};
