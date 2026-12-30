// The navigator uses the game's sampled centreline in either direction.
// Only reaching a destination in free drive can award a stamp.
window.createRoadGuide = function createRoadGuide(game) {
  const {THREE, scene, car, trip, rx, rz, re, tx, tz, roadQuery, mapBase, store, SEG}=game;
  const M=rx.length, scale=mapBase.width/2800;
  const $=id=>document.getElementById(id);
  const stops=[
    [game.temple,'花蓮市區','廟埕前的街燈與屋瓦'],
    [585,'七星潭','穿過椰林，沿著海岸看浪'],
    [970,'清水斷崖','山壁與太平洋之間的彎道'],
    [game.gorge,'太魯閣峽谷','沿著山谷駛入峽谷口'],
    [1940,'中央山脈','連續彎道上的山林景色']
  ].map(([i,name,desc],j)=>({i,name,desc,id:j+1}));
  let stamps={};
  function refreshStamps(){
    const latest=store.get('stamps',{});
    stamps=latest && typeof latest==='object' && !Array.isArray(latest)?latest:{};
  }
  const count=()=>stops.filter(s=>stamps[s.id]).length;
  const dialog=$('roadGuide'), ctx=$('fullMap').getContext('2d');
  const remaining=(from,to)=>((to-from+1.5*M)%M-M*.5)*SEG;
  const format=m=>Math.abs(m)>=1000?(Math.abs(m)/1000).toFixed(2)+' km':Math.round(Math.abs(m))+' m';
  function station(){
    const q=roadQuery(car.x,car.z);
    if(q.i>=0)return q.t;
    let least=Infinity,closest=0;
    for(let i=0;i<M;i++){
      const d=(rx[i]-car.x)**2+(rz[i]-car.z)**2;
      if(d<least){least=d;closest=i;}
    }
    return closest;
  }
  const pin=new THREE.Group();
  const gold=new THREE.MeshBasicMaterial({color:0xffd445,toneMapped:false});
  const halo=new THREE.Mesh(new THREE.TorusGeometry(.71,.116,8,36),gold);
  const tip=new THREE.Mesh(new THREE.ConeGeometry(.38,.53,4),gold);
  tip.position.y=-1.2;tip.rotation.x=Math.PI;
  const path=new THREE.Group();
  const spot=new THREE.Mesh(new THREE.RingGeometry(2.7,2.89,48),new THREE.MeshBasicMaterial({
    color:0xffdc5e,transparent:true,opacity:.75,depthWrite:false,side:THREE.DoubleSide
  }));
  spot.rotation.x=-Math.PI/2;spot.position.y=-2.97;
  path.add(halo,tip);pin.add(path,spot);scene.add(pin);pin.visible=false;
  let destination=null,selected=null,from=0,prior='',distance=0,turn=0;
  const px=x=>(x+1400)*scale;
  // Plot the shorter arc, including wraps across sample zero.
  function route(c, start, end, width){
    const n=Math.round(start)%M;
    const steps=Math.round(remaining(n,end)/SEG);
    c.beginPath();
    for(let j=0;j<=Math.abs(steps);j++){
      const i=(n+j*Math.sign(steps)+M)%M;
      c.lineTo(px(rx[i]),px(rz[i]));
    }
    c.lineWidth=width;c.strokeStyle='#ffd24c';c.lineCap='round';c.lineJoin='round';c.stroke();
  }
  const size=960,span=2000,boundX=-960,boundZ=-1110;
  const X=x=>(x-boundX)*size/span,Z=z=>(z-boundZ)*size/span;
  function circle(x,y,r,color){
    ctx.fillStyle=color;ctx.strokeStyle='#081426';ctx.lineWidth=5;
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();ctx.stroke();
  }
  function paint(){
    ctx.drawImage(mapBase,px(boundX),px(boundZ),span*scale,span*scale,0,0,size,size);
    ctx.fillStyle='#05162742';ctx.fillRect(0,0,size,size);
    ctx.strokeStyle='#d0e5ff13';ctx.lineWidth=1;
    for(let k=0;k<size;k+=80){
      ctx.beginPath();ctx.moveTo(k,0);ctx.lineTo(k,size);ctx.moveTo(0,k);ctx.lineTo(size,k);ctx.stroke();
    }
    const d=size/(span*scale);
    ctx.save();ctx.setTransform(d,0,0,d,-px(boundX)*d,-px(boundZ)*d);
    if(trip.active)trip.mini(ctx);
    else if(selected)route(ctx,from,selected.i,14);
    ctx.restore();
    ctx.textAlign='center';ctx.textBaseline='middle';
    for(const stop of stops){
      const x=X(rx[stop.i]),y=Z(rz[stop.i]);
      if(selected===stop)circle(x,y,34,'#ffcd61');
      circle(x,y,25,stamps[stop.id]?'#72fadb':'#fcf4e9');
      ctx.fillStyle='#0a192c';ctx.font='900 30px sans-serif';ctx.fillText(stop.id,x,y);
      ctx.fillStyle='white';ctx.strokeStyle='#071b29';ctx.lineWidth=9;ctx.font='900 34px sans-serif';
      const yy=y+(y>size/2?-1:1)*58;
      const xx=Math.max(104,Math.min(size-104,x));
      ctx.strokeText(stop.name,xx,yy);ctx.fillText(stop.name,xx,yy);
    }
    if(selected && !selected.id)circle(X(rx[selected.i]),Z(rz[selected.i]),17,'#ffcb42');
    ctx.save();
    ctx.translate(Math.max(22,Math.min(size-22,X(car.x))),Math.max(22,Math.min(size-22,Z(car.z))));
    ctx.rotate(Math.PI-car.heading);ctx.beginPath();ctx.moveTo(0,-27);
    ctx.lineTo(-18,21);ctx.lineTo(0,12);ctx.lineTo(18,21);ctx.closePath();
    ctx.lineWidth=5;ctx.strokeStyle='#fff';ctx.fillStyle='#ff2763';ctx.fill();ctx.stroke();ctx.restore();
  }
  function choose(s){
    selected=s;
    for(const b of $('guidePlaces').children)b.setAttribute('aria-pressed',String(+b.dataset.stop===s?.id));
    $('guideInfo').textContent=trip.active?'旅程中沿原路線行駛。結束旅程後可自行選擇目的地。':
      s.desc+'　·　'+format(remaining(from,s.i));
    $('guideSet').textContent='導航至'+(s?.name||'');
    paint();
  }
  function open(){
    if(!game.available() || document.querySelector('dialog[open]'))return;
    prior=game.pause();from=station();refreshStamps();
    $('guidePlaces').replaceChildren();
    $('guideCount').textContent='景點章　'+count()+' / 5';
    for(const stop of stops){
      const b=document.createElement('button');b.dataset.stop=stop.id;b.disabled=trip.active;
      b.textContent=stop.id+'　'+stop.name+(stamps[stop.id]?'　✓':'');
      b.title=stop.desc;
      b.onclick=()=>choose(stop);$('guidePlaces').append(b);
    }
    $('guideSet').hidden=trip.active;$('guideClear').hidden=!destination||trip.active;
    $('guideHelp').hidden=trip.active;
    choose(trip.active?null:destination||stops.find(s=>!stamps[s.id])||stops[0]);
    dialog.showModal();dialog.scrollTop=0;$('guideBack').focus({preventScroll:true});
  }
  function close(){
    if(!dialog.open)return;
    dialog.close();game.resume(prior);
  }
  function pad(hit){
    if(hit(1)||hit(9))return close();
    if(hit(0))return document.activeElement?.click();
    const step=hit(12)||hit(14)?-1:hit(13)||hit(15)?1:0;
    if(!step)return;
    const buttons=[...dialog.querySelectorAll('button:not([hidden]):enabled')];
    const i=buttons.indexOf(document.activeElement);
    buttons[(Math.max(0,i)+step+buttons.length)%buttons.length].focus();
  }
  function setDestination(s){
    destination=s;
    pin.visible=!!s;
    if(s){
      pin.position.set(rx[s.i],re[s.i]+3.13,rz[s.i]);
      const i=s.i;
      pin.rotation.y=Math.atan2(tx[i],tz[i]);
      pin.rotation.order='YXZ';
      pin.rotation.x=-Math.atan2(re[(i+1)%M]-re[(i-1+M)%M],2*SEG);
    }
    $('routeHint').hidden=!s;
  }
  $('guideBack').onclick=close;
  $('guideClear').onclick=()=>{setDestination(null);close();};
  $('guideSet').onclick=()=>{if(!trip.active)setDestination(selected);close();};
  $('fullMap').onclick=e=>{
    if(trip.active)return;
    const r=e.currentTarget.getBoundingClientRect();
    const x=(e.clientX-r.left)*span/r.width+boundX,z=(e.clientY-r.top)*span/r.height+boundZ;
    const stop=stops.find(s=>Math.hypot(x-rx[s.i],z-rz[s.i])<82);
    if(stop)return choose(stop);
    let min=Infinity,nearest=0;
    for(let i=0;i<M;i++){
      const d=(x-rx[i])**2+(z-rz[i])**2;
      if(d<min){min=d;nearest=i;}
    }
    choose({i:nearest,name:'自訂地點',desc:'已選最近的公路位置'});
  };
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.code==='KeyN'||e.key==='Escape'){e.preventDefault();if(!e.repeat)close();}
  });
  $('navBtn').onclick=open;
  addEventListener('hashchange',close);
  function update(t){
    if(!destination)return;
    if(trip.active){setDestination(null);return;}
    const q=roadQuery(car.x,car.z),i=q.i;
    const along=i>=0?remaining(q.t,destination.i):0;
    const near=Math.hypot(rx[destination.i]-car.x,rz[destination.i]-car.z);
    const onRoad=i>=0 && q.d<10;
    distance=onRoad?Math.abs(along):near;
    turn=onRoad && (Math.sin(car.heading)*tx[i]+Math.cos(car.heading)*tz[i])*along<0;
    const closeEnough=near<15 && q.d<8.3;
    if(closeEnough && car.speed<1.1){
      const s=destination;
      refreshStamps();
      const fresh=s.id&&!stamps[s.id];
      if(fresh){stamps[s.id]=Date.now();store.set('stamps',stamps);}
      setDestination(null);
      game.toast('抵達'+s.name,fresh?(count()===5?'五站集章完成':'獲得景點章　'+count()+' / 5'):'導航結束');
      return;
    }
    const name=destination.name;
    const action=closeEnough?'停穩抵達':!onRoad?'回到公路':turn?'請迴轉':distance<65?'準備停靠':'沿路行駛';
    $('routeHint').textContent=name+'　'+format(distance)+'　'+action;
    path.rotation.y=Math.atan2(car.x-pin.position.x,car.z-pin.position.z)-pin.rotation.y;
    path.position.y=game.reduced()?0:Math.sin(t*2.4)*.14;
  }
  function mini(c){
    if(!destination||trip.active)return;
    const q=roadQuery(car.x,car.z);
    if(q.i>=0)route(c,q.t,destination.i,5);
    c.fillStyle='#ffe070';c.beginPath();
    c.arc(px(rx[destination.i]),px(rz[destination.i]),8,0,Math.PI*2);c.fill();
  }
  return {open,close,pad,update,mini,pin,clear:()=>setDestination(null),get active(){return dialog.open;},get destination(){return destination;}};
};
