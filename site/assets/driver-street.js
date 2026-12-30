// The road law zones are game rules for free driving, independent of
// the timed speed gates and closed courses in the arcade modes.
window.createStreetLife=function createStreetLife(env){
  'use strict';
  const {THREE:T,scene,camera,car,player,career,traffic,ground,nearby,rx,rz,re,nx,nz,roadYaw,SEG,spawn,M}=env;
  const $=id=>document.getElementById(id);
  const district=()=>window.hualienRoads;
  const free=()=>!env.mission()&&!district()?.racing;
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const wrap=i=>(i+M)%M;
  const diff=(a,b)=>((a-b+M*1.5)%M-M*.5)*SEG;
  const unit=new T.BoxGeometry(1,1,1);
  const mat=(color,lit=false)=>lit?new T.MeshBasicMaterial({color,toneMapped:false}):new T.MeshStandardMaterial({color,roughness:.49,metalness:.18});
  const ink=mat('#12202d'),rubber=mat('#101318'),metal=mat('#adb8bc'),glass=mat('#18374d'),paper=mat('#eaf3eb'),amber=mat('#ffb22e',true),police=mat('#1254af'),red=mat('#e32f42',true),blue=mat('#388bff',true);
  function box(parent,m,x,y,z,w,h,d){
    const part=new T.Mesh(unit,m);part.position.set(x,y,z);part.scale.set(w,h,d);parent.add(part);return part;
  }
  function group(parent){const g=new T.Group();parent.add(g);return g;}
  function board(parent,text,bg,w,h,x,y,z,a=0){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;
    const g=canvas.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,512,160);
    g.strokeStyle='#ffffff';g.lineWidth=6;g.strokeRect(7,7,498,146);
    g.fillStyle='#fff';g.textAlign='center';g.font='900 78px system-ui';g.fillText(text,256,107,464);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture,toneMapped:false}));
    face.rotation.y=a;face.position.set(x,y,z);parent.add(face);return face;
  }
  const posts=[];
  const speedPoint=wrap(spawn+73),enter=wrap(spawn+106),exit=wrap(spawn+204);
  for(const [i,label] of [[speedPoint,'測速 60'],[enter,'區間 70'],[exit,'區間終點']]){
    const post=group(scene);posts.push(post);
    post.position.set(rx[i]+nx[i]*7.57,re[i],rz[i]+nz[i]*7.57);
    post.rotation.y=roadYaw(i);
    box(post,metal,0,1.72,0,.14,3.62,.14);
    box(post,ink,.42,3.48,0,.94,.106,.11);
    box(post,amber,.83,3.67,0,.54,.55,.67);
    box(post,ink,.83,3.67,-.348,.27,.27,.05);
    box(post,ink,.83,3.67,.349,.27,.27,.05);
    for(const d of [-1,1])board(post,label,'#ad301c',2.34,.74,.43,2.64,d*.1,d<0?Math.PI:0);
  }
  // Mark actual AI traffic as patrol cars. They obey the same queues and signals.
  const patrols=traffic.filter(t=>t.kind==='car').filter((_,i)=>i%4===1);
  const blinkers=[];
  function markPatrol(root,paint){
    paint?.color.set('#e5f2fa');
    box(root,ink,0,1.528,-.02,1.1,.092,.26);
    for(const d of [-1,1]){
      const light=box(root,d===1?red:blue,d*.34,1.637,-.02,.389,.137,.226);
      blinkers.push([light,d]);
      board(root,'POLICE','#1756ad',1.48,.31,d*.984,.674,0,d*Math.PI/2);
    }
    board(root,'公路巡邏','#184890',1.085,.268,0,.72,-2.309,Math.PI);
  }
  for(const t of patrols)markPatrol(t.obj.root,t.obj.paint);
  const officer=group(scene);officer.visible=false;
  const skin=mat('#dc936a'),vest=mat('#dcfa50',true);
  box(officer,ink,0,.44,0,.31,.82,.247);
  box(officer,police,0,1.128,0,.48,.64,.3);
  for(const d of [-1,1]){
    box(officer,vest,d*.157,1.167,.158,.08,.537,.027);
    box(officer,rubber,d*.118,.06,.061,.161,.14,.295);
    const arm=box(officer,police,d*.309,1.237,0,.13,.51,.158);
    arm.rotation.z=d===1?-.62:-.11;
    box(officer,skin,d===1?.504:-.344,d===1?1.49:.93,.059,.147,.185,.124);
    box(officer,ink,d*.063,1.655,.148,.029,.034,.023);
  }
  box(officer,skin,0,1.631,0,.28,.338,.279);
  box(officer,ink,0,1.809,.037,.371,.132,.389);
  box(officer,amber,0,1.81,.238,.056,.069,.014);
  box(officer,red,.494,1.726,.064,.041,.419,.051);
  const panel=document.createElement('aside');panel.id='streetRule';panel.hidden=true;panel.setAttribute('aria-live','polite');
  $('hud').append(panel);
  const exitKey=document.createElement('button');exitKey.id='stepOut';exitKey.hidden=true;
  exitKey.textContent='下車'+(env.touch?'':'　E');$('hud').append(exitKey);
  let pending='',displayFor=0,stopped=0,remaining=0,debt=0,clock=0,lastPos=null,measured=null,wrong=0,illegal=0,redEdge=false;
  const issued=new Map();
  function note(text,t=3.4){pending=text;displayFor=t;}
  function charge(label,amount){
    const cost=career.fine(label,amount);
    env.ticket();note('警察開單　'+label+'　−$'+cost,4);return cost;
  }
  function issue(reason,amount,intercept=false){
    if(!free()||env.state()!=='drive'||clock-(issued.get(reason)??-50)<12)return;
    issued.set(reason,clock);
    charge(reason,amount);
    if(intercept && !remaining){
      debt=amount;remaining=20;stopped=0;
    }
  }
  function clear(){
    lastPos=measured=null;remaining=stopped=wrong=illegal=displayFor=0;
    redEdge=false;officer.visible=false;exitKey.hidden=panel.hidden=true;
    issued.clear();
  }
  function onStreet(){
    const q=district()?.query(car.x,car.z);
    if(q)return q.noParking;
    const a=env.query(car.x,car.z);return a.i>=0&&a.d<7.35;
  }
  function enforcement(dt,kmh){
    // The city spurs overlap the ring at junctions. Keep measuring while
    // the driver stays on the ring, just as ground() prioritises that road.
    const a=env.query(car.x,car.z);
    const ring=a.d<7.5&&a.i>=0;
    const q=ring?null:district()?.query(car.x,car.z);
    let sign='',inLane=false;
    if(ring){
      redEdge=false;
      const ahead=diff(speedPoint,a.t),onward=Math.cos(roadYaw(a.i)-car.heading);
      inLane=a.side*onward< -1.3;
      if(ahead>0&&ahead<100)sign='測速照相　60 km/h　·　'+Math.round(ahead)+' m';
      if(lastPos!==null&&Math.abs(diff(a.t,lastPos))<15){
        const crossed=(i,d)=>diff(i,lastPos)*d>0&&diff(i,a.t)*d<=0;
        if((crossed(speedPoint,1)||crossed(speedPoint,-1))&&kmh>63)issue('定點超速',420);
        for(const d of [1,-1]){
          if(crossed(d>0?enter:exit,d))measured={start:clock,d};
          if(measured?.d===d&&crossed(d>0?exit:enter,d)){
            const avg=Math.round(diff(exit,enter)*3.6/Math.max(.05,clock-measured.start));
            if(avg>73)issue('區間超速 · '+avg+' km/h',650);else note('區間均速　'+avg+' km/h');
            measured=null;
          }
        }
      }else measured=null;
      if(measured){
        const left=diff(measured.d>0?exit:enter,a.t)*measured.d;
        if(left>diff(exit,enter)+2||left<0)measured=null;
        else sign='區間 70　均速 '+Math.round(Math.max(0,diff(exit,enter)-left)*3.6/Math.max(.1,clock-measured.start))+'　·　'+Math.ceil(left)+' m';
      }
      lastPos=a.t;
    }else{
      lastPos=measured=null;
      if(q&&!q.lot){
        const align=Math.cos(q.yaw-car.heading);
        inLane=q.side*align< -1.35;
        if(q.red&&!redEdge && kmh>5)issue('闖紅燈',680,true);
        redEdge=q.red;
        if(q.name&&!q.name.includes('山')&&kmh>54)sign='市區巡邏　限速 60 km/h';
        if(kmh>66&&district().actors.some(t=>t.patrol && distance(car,t)<55))issue('巡邏超速',400,true);
      }else redEdge=false;
    }
    wrong=inLane&&car.fwd>2?wrong+dt:0;
    if(wrong>.7)sign='逆向！請靠右行駛';
    if(wrong>2.6)issue('持續逆向',560,true);
    if(!q && kmh>94 && patrols.some(t=>distance(car,t)<38))issue('巡邏超速',460,true);
    if(remaining){
      remaining=Math.max(0,remaining-dt);
      sign='巡警攔查　請靠邊停穩 2 秒　·　'+Math.ceil(remaining)+' s';
      stopped=kmh<2?stopped+dt:0;
      if(stopped>.18){
        const s=Math.sin(car.heading),c=Math.cos(car.heading);
        officer.visible=true;officer.position.set(car.x+4.1*s+1.38*c,car.y,car.z+4.1*c-1.38*s);
        officer.rotation.y=car.heading+Math.PI;
        sign='核對駕照　'+Math.ceil(clamp(stopped/2,0,1)*100)+'%';
      }else officer.visible=false;
      if(stopped>=2){remaining=0;note('攔查完成　可以離開');}
      else if(!remaining)charge('未停車受檢',Math.min(500,debt));
      if(!remaining){officer.visible=false;sign='';}
    }
    return sign;
  }
  // Driver-side door, passenger door and rear deck are separate hinged
  // pieces, rendered only while parked. The exterior stays on its own layers.
  const walk=document.createElement('section');walk.id='streetWalk';walk.hidden=true;
  walk.innerHTML=`<div id="walkGuide"><b id="onFoot">步行</b><span id="walkStatus"></span></div>
    <div class="walkTools"><button id="getIn">上車　E</button><button id="walkView">看車</button></div>
    <div class="walkControls"><button id="doorL">左車門</button><button id="doorR">右車門</button>
    <button id="deck">後車廂</button><button id="useBay" hidden></button><button id="oilBay" hidden>定期保養</button></div>`;
  document.body.append(walk);
  const pad=window.walkPad(walk),attachments=group(scene);
  const finish=mat('#edeae7'),handles=[],deck=group(attachments);
  attachments.visible=false;
  const windows=new T.MeshPhysicalMaterial({color:'#7498ac',transparent:true,opacity:.52,metalness:.28,roughness:.16});
  function hinge(id,part,inside,axis,open){
    const b=$(id),h={b,part,inside,axis,open,angle:0,on:false};
    b.onclick=()=>{
      if(action||tow)return;
      h.on=!h.on;b.setAttribute('aria-pressed',h.on);
    };
    handles.push(h);
  }
  for(const d of [1,-1]){
    const door=group(attachments);
    door.position.set(d*.933,.635,.776);
    box(door,finish,0,-.025,-.731,.115,.517,1.47);
    box(door,ink,-d*.061,-.031,-.731,.061,.435,1.398);
    box(door,metal,d*.059,.087,-1.295,.043,.037,.23);
    box(door,metal,-d*.124,.024,-.923,.067,.054,.488);
    box(door,windows,-d*.067,.415,-.768,.04,.38,1.257).rotation.z=d*.278;
    box(door,ink,-d*.109,.612,-.827,.054,.047,1.114);
    box(door,ink,-d*.054,.429,-1.392,.055,.405,.065).rotation.z=d*.268;
    box(door,ink,-d*.054,.418,-.16,.059,.469,.058).rotation.x=-.55;
    const jamb=group(attachments);
    box(jamb,rubber,d*.967,.637,0,.081,.542,1.446);
    box(jamb,ink,d*1.016,.603,-.13,.024,.421,.877);
    box(jamb,metal,d*1.014,.386,0,.037,.041,1.394);
    hinge(d>0?'doorL':'doorR',door,jamb,'y',-d*1.055);
  }
  deck.position.set(0,.954,-1.37);
  box(deck,finish,0,0,-.427,1.676,.094,.859);
  box(deck,ink,0,-.06,-.41,1.52,.061,.682);
  box(deck,finish,0,-.127,-.83,1.625,.279,.115);
  box(deck,red,0,-.051,-.897,.691,.044,.025);
  const opening=group(attachments);
  box(opening,rubber,0,.791,-2.313,1.466,.342,.098);
  box(opening,ink,0,.674,-2.356,1.075,.121,.055);
  hinge('deck',deck,opening,'x',1.17);
  function animatePanels(dt,reset=false){
    attachments.position.copy(player.root.position);attachments.quaternion.copy(player.root.quaternion);
    finish.color.copy(player.paint.color);
    for(const h of handles){
      if(reset){h.angle=0;h.on=false;h.b.setAttribute('aria-pressed','false');}
      h.angle+=((h.on?h.open:0)-h.angle)*(1-Math.exp(-9*dt));
      h.part.rotation[h.axis]=h.angle;
      h.part.visible=Math.abs(h.angle)>.015;h.inside.visible=Math.abs(h.angle)>.12;
    }
  }
  let x=0,z=0,action=null,tow=0,court=null,message='',msgTime=0,serviceFx;
  const truck=group(scene);truck.visible=false;
  const yellow=mat('#df7821');
  box(truck,yellow,0,1.28,2.12,2.42,2.46,2.12);
  box(truck,glass,0,1.83,2.15,2.46,1.04,2.12);
  box(truck,amber,0,2.625,2.1,1.39,.147,.22);
  box(truck,ink,0,.94,1.04,2.41,1.12,.21);
  box(truck,glass,0,1.81,1.045,2.31,.92,.09);
  for(const d of [-1,1]){
    box(truck,metal,d*.93,1.81,1,.076,.96,.08);
    box(truck,red,d*.88,.66,-2.54,.31,.136,.056);
  }
  board(truck,'道路救援','#164976',1.55,.46,0,1.02,.91,Math.PI);
  box(truck,ink,0,.615,-.674,2.48,.46,3.67);
  for(const d of [-1,1]){
    box(truck,metal,d*.889,.19,-3.38,.167,.12,3.96);
    box(truck,yellow,d*1.17,.864,-.606,.132,.33,3.477);
    for(const a of [1.93,-1.5]){
      const tire=new T.Mesh(new T.CylinderGeometry(.486,.486,.312,16),rubber);
      tire.rotation.z=Math.PI/2;tire.position.set(d*1.144,.486,a);truck.add(tire);
    }
    board(truck,'道路救援','#153e6a',1.76,.487,d*1.22,.958,2.066,d*Math.PI/2);
  }
  function findBay(){
    return district()?.services?.find(p=>{
      const dx=car.x-p.x,dz=car.z-p.z;
      return Math.abs(dx)<2.45&&Math.abs(dz)<4.55;
    });
  }
  function say(text,time=3){message=text;msgTime=time;}
  function leaveCar(){
    if(!free()||!['drive','pause'].includes(env.state())||env.blocked()||remaining>0)return;
    if(car.speed>.54){env.toast('先停穩再下車','請讓車速降至 1 km/h 以下');return;}
    Object.assign(car,{speed:0,vx:0,vz:0,fwd:0,w:0,thr:0,boosting:false,braking:true});
    showKey();env.freeze();walk.hidden=false;exitKey.hidden=true;
    attachments.visible=true;animatePanels(0,true);
    court=findBay();position(true);msgTime=0;illegal=0;tow=0;
    if(court?.type==='parking')say('已停妥 · 可以安心逛逛');
    refreshBay();
  }
  function boardCar(forced=false){
    if(env.state()!=='foot'||action||tow)return;
    if(!forced&&Math.hypot(x-car.x,z-car.z)>5.3){say('走到車旁再上車，或按「回車旁」。');return;}
    pad.release();attachments.visible=false;walk.hidden=true;
    env.resume();illegal=0;
  }
  function blocked(a,b){
    if(Math.abs(a-car.x)>75||Math.abs(b-car.z)>75)return true;
    const u=a-car.x,v=b-car.z,c=Math.cos(car.heading),s=Math.sin(car.heading);
    if(Math.abs(c*u-s*v)<1.24&&Math.abs(s*u+c*v)<2.55)return true;
    const walls=nearby(a,b);
    if(walls)for(const o of walls){
      const dx=a-o.x,dz=b-o.z;
      if(Math.abs(dx*o.c-dz*o.s)<o.hw+.25&&Math.abs(dx*o.s+dz*o.c)<o.hd+.25)return true;
    }
    const surface=ground(a,b);
    return surface.water||Math.abs(surface.h-ground(x,z).h)>.68;
  }
  function position(reset=false){
    if(reset){
      x=car.x;z=car.z;
      for(const [side,f] of [...(court?.type==='wash'?[[1.91,-4.8]]:[]),[3.6,-2.9],[-3.6,-2.9],[2.84,-1.2],[-2.84,-1.2],[1.97,-.85],[0,-4.35],[0,3.56]]){
        const a=car.x+side*Math.cos(car.heading)+f*Math.sin(car.heading);
        const b=car.z-side*Math.sin(car.heading)+f*Math.cos(car.heading);
        if(!blocked(a,b)){x=a;z=b;break;}
      }
      if(x===car.x&&z===car.z){x+=1.85*Math.cos(car.heading);z-=1.85*Math.sin(car.heading);}
    }
    pad.set(Math.atan2(car.x-x,car.z-z),true);
  }
  function refreshBay(){
    const type=court?.type;
    const label={fuel:'加油',wash:'洗車',repair:'修車'}[type];
    $('useBay').hidden=!label;$('oilBay').hidden=type!=='repair';
    if(!label)return;
    for(const [key,b] of [[type,$('useBay')],['service',$('oilBay')]]){
      const name=key==='service'?'保養':label;
      const fee=career.price(career.id,key,true);
      b.textContent=name+(fee?' $'+fee:' · 免費');
      b.onclick=()=>work(key,name);
    }
  }
  function work(type,name){
    if(action||tow)return;
    if(Math.hypot(car.x-x,car.z-z)>6)return say('請先走到車旁');
    action={type,name,t:0};serviceFx=group(scene);
    serviceFx.position.set(car.x,car.y,car.z);serviceFx.rotation.y=car.heading;
    for(const h of handles)h.b.setAttribute('aria-pressed',h.on=false);
    if(type==='wash'){
      for(let i=0;i<94;i++){
        const m=box(serviceFx,i%3===0?paper:blue,(i%2?1:-1)*(1+.39*Math.sin(i)),.3+i%18*.14,(i%31)*.162-2.43,.024,.19,.024);
        m.rotation.z=i%2?.17:-.17;
      }
    }else if(type==='fuel'){
      const hose=new T.CatmullRomCurve3([new T.Vector3(3.76,1.32,-.545),new T.Vector3(2.16,.24,-1.34),new T.Vector3(.98,.779,-1.41)]);
      const m=new T.Mesh(new T.TubeGeometry(hose,20,.044,8),rubber);serviceFx.add(m);
      box(serviceFx,amber,1.059,.8,-1.399,.271,.15,.186);
    }else for(const d of [-1,1])box(serviceFx,yellow,d*.62,.13,0,.18,.26,3.6);
  }
  function operate(dt){
    const k=action;k.t+=dt;
    const progress=clamp(k.t/2.85,0,1);
    if(k.type==='wash'){
      for(const m of serviceFx.children)m.position.y=(m.position.y+2.8-dt*4.2)%2.8;
    }else if(k.type!=='fuel'){
      const rise=Math.sin(progress*Math.PI)*.71;
      serviceFx.scale.y=1+rise/.26;player.root.position.y=car.y+rise;
    }
    if(progress===1){
      player.root.position.y=car.y;
      for(const m of serviceFx.children)if(m.geometry!==unit)m.geometry.dispose();
      scene.remove(serviceFx);serviceFx=null;action=null;
      say(career.service(career.id,k.type,true));refreshBay();
    }
    return k.name+'中　'+Math.floor(progress*100)+'%';
  }
  function towCar(dt){
    tow+=dt;
    const s=Math.sin(car.heading),c=Math.cos(car.heading),d=5.64+Math.max(0,1.63-tow)*4.26;
    truck.visible=true;truck.position.set(car.x+s*d,car.y,car.z+c*d);
    truck.rotation.set(-car.pitch,car.heading,-car.roll,'YXZ');
    const u=clamp((tow-1.64)/1.25,0,1);
    player.root.position.y=car.y+u*.315;
    // syncCar restores the road quaternion before each tow frame. Tilt in local space.
    player.root.rotateX(-u*.161);
    if(tow>4.2){
      truck.visible=false;tow=0;
      career.fine('拖吊移置',560);
      boardCar(true);clear();district().go('parking');
      env.toast('違停車輛移置','已移至站前停車場 · 拖吊費 $560');
    }
    return '拖吊作業中 · 移至站前停車場';
  }
  function stroll(dt){
    if(document.hidden)return;
    const [dx,dz]=pad.step(dt);
    if(!tow){
      if(dx&&!blocked(x+dx,z))x+=dx;
      if(dz&&!blocked(x,z+dz))z+=dz;
    }
    const meters=Math.hypot(x-car.x,z-car.z);
    const guide=$('onFoot'),status=$('walkStatus');
    guide.textContent=(court?.name||'花蓮 · 步行')+'　'+meters.toFixed(1)+' m';
    $('walkView').textContent=meters>5.2?'回車旁':'看車';
    let hint='拖曳環顧　·　WASD 移動';
    if(meters>5.3)hint='可在車輛附近走動　·　按「回車旁」返回';
    else if(court&&court.type!=='parking')hint='在服務區可直接操作　·　自有車六折';
    if(!court&&onStreet()){
      illegal+=dt;
      if(illegal>=10&&illegal-dt<10){charge('違規停車',280);say('違停開單　−$280　請移車',2.8);}
      if(illegal>=25&&!tow){tow=.001;position(true);}
      hint='禁止停車　·　'+(illegal<10?Math.ceil(10-illegal)+' 秒後開單':Math.ceil(25-illegal)+' 秒後拖吊');
    }
    if(msgTime>0){msgTime-=dt;hint=message;}
    if(action)hint=operate(dt);
    if(tow)hint=towCar(dt);
    if(env.state()!=='foot')return;
    status.textContent=hint;
    $('getIn').disabled=!!action||!!tow;
    for(const h of handles)h.b.disabled=meters>5.3||!!tow||!!action;
    camera.near=.065;camera.fov=innerWidth>innerHeight?72:80;
    camera.layers.enable(1);camera.updateProjectionMatrix();
    const y=ground(x,z).h+1.57;
    camera.position.set(x,y,z);
    camera.lookAt(x+Math.sin(pad.yaw),y-.152+pad.pitch,z+Math.cos(pad.yaw));
    animatePanels(dt);
  }
  for(const t of district()?.actors.filter(t=>t.kind==='car').slice(0,2)||[]){
    t.patrol=true;markPatrol(t.obj.root,t.obj.paint);
  }
  function tick(dt){
    clock+=dt;
    for(const post of posts)post.visible=free()&&distance(car,post.position)<245;
    for(const [lamp,d] of blinkers)lamp.visible=!remaining||(Math.sin(clock*14)*d>0);
    if(env.state()!=='drive'||!free()||env.blocked()){
      if((env.state()==='title'||!free())&&(remaining||illegal||measured||issued.size||lastPos!==null))clear();
      exitKey.hidden=panel.hidden=true;return;
    }
    const kmh=car.speed*3.6;
    const rule=enforcement(dt,kmh);
    const bay=findBay();
    const stopped=kmh<1.6;
    exitKey.hidden=!stopped||remaining>0;
    if(!exitKey.hidden){
      exitKey.textContent=bay?'下車 · '+bay.name:env.touch||!useKey()?'下車':'下車　E';
    }
    displayFor=Math.max(0,displayFor-dt);
    const v=career.vehicle();
    let text=displayFor>0?pending:rule;
    if(!text&&v.fuel<12)text=v.fuel<=0?'備用油 · 動力降低，請加油':'油量剩 '+Math.ceil(v.fuel)+'%';
    if(!text&&stopped&&bay)text='油量 '+Math.ceil(v.fuel)+'%　車損 '+Math.round(v.damage)+'%';
    panel.hidden=!text;
    if(text&&panel.textContent!==text)panel.textContent=text;
  }
  $('walkView').onclick=()=>position(Math.hypot(car.x-x,car.z-z)>5.2);
  $('getIn').onclick=()=>boardCar();
  exitKey.onclick=leaveCar;
  $('pWalk').onclick=leaveCar;
  const useKey=()=>!Object.values(env.keys()||{}).includes('KeyE');
  function showKey(){
    $('getIn').textContent=useKey()&&!env.touch?'上車　E':'上車';
    $('pWalk').textContent=useKey()&&!env.touch?'下車步行　E':'下車步行';
  }
  showKey();
  function input(e){
    const down=e.type==='keydown';
    if(env.state()==='foot'){
      e.stopImmediatePropagation();
      if(e.code.startsWith('Arrow'))e.preventDefault();
      if(down&&!e.repeat){
        if(e.code==='Escape')boardCar(true);
        else if(useKey()&&e.code==='KeyE')boardCar();
        else if(e.code==='KeyQ')$('doorL').click();
        else if(e.code==='KeyT')$('deck').click();
      }
      pad.key(e.code,down);
    }else if(down&&useKey()&&e.code==='KeyE'&&!e.repeat&&env.state()==='drive'&&free()&&!env.blocked()&&!document.querySelector('dialog[open]')){
      e.stopImmediatePropagation();leaveCar();
    }
  }
  addEventListener('keydown',input,true);addEventListener('keyup',input,true);
  return {tick,clear,stroll,issue,walk:leaveCar,
    pause(){
      showKey();$('pWalk').hidden=!free()||env.blocked()||car.speed>.54||!!remaining;
    },
    get position(){return {x,z,angle:pad.yaw};},
    get marks(){return {speedPoint,enter,exit};}};
};
