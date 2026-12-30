// Parking worksites, driven by the same input, collision and replay systems as the main game.
window.createParking=function createParking(game){
  'use strict';
  const {THREE,car,VEH,store,Rect,overlap,detail,metalPaint,glassMat,rubber,chromeMat,tyreMat,
    MAT,buildCar,moveTarget,setStatus,toast,advance,clamp,plateMat,shadowMat,gateTex}=game;
  const $=id=>document.getElementById(id);
  const pi=Math.PI,half=pi/2, sin=Math.sin,cos=Math.cos;
  const stages=[
    ['spiral','天空車庫','新北・環形坡道','gt',38,'左轉上二樓，靠外側停妥。','進坡後沿虛線持續左轉，過三個彎再回正。','day'],
    ['down','夜歸下坡','新北・環形坡道','suv',42,'從二樓右轉下坡，停進地面層。','下坡多點煞車。看到出口箭頭就準備回正。','night'],
    ['lift','機械車塔','台中・立體車塔','kei',28,'停進升降台，升到二樓再開出。','車道限寬 2.5 m、限高 1.9 m。先擺正再進入。','sunset'],
    ['valet','星光代泊','高雄・港景飯店','kei',43,'連停三台房客車，依時間與擦撞結算。','第一台向左前方慢靠，第二台倒車，第三台向右前方慢靠。','night'],
    ['bus','末班進站','桃園・客運總站','bus',36,'左轉繞過分隔島，開進月台。','車身長 10.8 m，等後軸靠近轉角再打方向盤。','sunset'],
    ['cargo','冷鏈交貨','新竹・物流園區','cargo',34,'駕駛八米貨車倒進冷藏月台。','先沿藍色標線拉直車身，再對正月台。','day'],
    ['semi','聯結車倒庫','基隆・貨櫃場','semi',37,'用曳引車把長拖板倒進裝卸格。','留意拖板的折角。角度太大時先前進拉直。','sunset'],
    ['market','搶停市集','嘉義・假日市集','kei',38,'每次重排空位，與其他車輛一起找車位。','其他車會倒出、搶先入庫。找亮綠燈的格子，先進格就能保留車位。','day'],
    ['yard','自由練習場','自訂・訓練基地','gt',600,'自己放車、擺路錐、移動停車格。','可反覆重試。從列表回到編輯器就能移動車格，配置自動存檔。','day']
  ].map(([id,name,place,car,par,task,hint,light])=>({
    id,name,place,car,par,task,light,time:id==='yard'?3600:par*4,
    desc:task,tips:[hint,id==='lift'?'停妥後鬆開所有踏板，等到二樓綠燈再駛出。':id==='valet'?'每台起薪 300 元，越快小費越多，每次擦撞扣 120 元。':'慢行微調，車身完全入框後放開踏板一秒。'],
    rules:id==='yard'?['自由練習']:id==='valet'?['連停三車','擦撞扣薪']:id==='semi'?['拖板入框','折角達 62° 失敗']:['全車入框','碰撞失敗']
  }));
  const settings=$('realCab');
  settings.checked=store.get('realCab',false)===true;
  settings.onchange=()=>store.set('realCab',settings.checked);
  const marks=[
    'M14 44V27A18 18 0 1 1 32 45H19M14 26l-5 6m5-6 5 6',
    'M19 45H32a18 18 0 1 0-18-18v17m0 0-5-6m5 6 5-6',
    'M11 9v38m36-38v38M16 38h26M29 32V11m-7 8 7-8 7 8',
    'M7 37V12h11v25zm17 7V19h11v25zM41 37V12h11v25z',
    'M12 43V17Q12 9 20 9H39Q47 9 47 17V43H12M13 28H46M20 35h1m17 0h1M18 44v4m22-4v4',
    'M6 37V12h29v25zm29 0V20h9l8 10v7zm-20 0a5 5 0 1 0 10 0m13 0a5 5 0 1 0 10 0',
    'M7 11H39V28H7zM29 28l14 8m-7 2 8-8 9 10-8 8zM12 17v5m7-5v5m7-5v5',
    'M6 20H52M6 38H52M12 10v10m17-10v10m17-10v10M12 38v10m17-10v10m17-10v10M13 29h20l-5-5m5 5-5 5',
    'M8 10H50V48H8zM22 29h14m-7-7v14'
  ];
  function open(){
    const records=store.get('advanced',{})||{};
    const grid=$('parkingRoutes');
    grid.replaceChildren();
    let sum=0;
    for(const [i,lv] of stages.entries()){
      const b=document.createElement('button'),custom=lv.id==='yard',row=records[lv.id];
      const n=clamp(row?.stars|0,0,3);
      if(!custom)sum+=n;
      b.dataset.parking=lv.id;
      b.style.setProperty('--tint',['#66edd4','#ffb86a','#8bc2ff'][Math.floor(i/3)]);
      b.innerHTML='<svg viewBox="0 0 58 58" aria-hidden="true"><path d="'+marks[i]+'"/></svg><div><small>'+lv.place+'</small><strong>'+lv.name+
        '</strong><span>'+(custom?'編輯場地 →':'★'.repeat(n)+'☆'.repeat(3-n)+'　'+(row?.best?'最佳 '+game.clock(row.best):'目標 '+lv.par+' 秒'))+'</span></div>';
      b.onclick=()=>custom?edit():game.enter(lv);
      grid.appendChild(b);
    }
    $('parkingStars').textContent='★ '+sum+' / 24';
    $('yardEditor').hidden=true;$('parkingBoard').hidden=false;
  }

  // Field coordinates face the driver's direction. Limit props to the lot,
  // avoid overlapping geometry, and keep the starting car unobstructed.
  const start=[0,-11,0],extent=16;
  const initial=[['bay',0,10,0],['cone',-2,5,0],['cone',2,5,0],['car',-4,10,0],['car',4,10,0]];
  const dimensions={bay:[1.62,3.16],cone:[.23,.23],car:[1.05,2.32]};
  const shape=([id,x,z,r])=>Rect(x,z,...dimensions[id],r*half);
  function valid(row,list){
    if(!Array.isArray(row) || row.length!==4)return false;
    const [id,x,z,r]=row;
    if(typeof id!=='string'||!Object.hasOwn(dimensions,id)||!Number.isFinite(x)||!Number.isFinite(z)||![0,1,2,3].includes(r))return false;
    const [a,b]=dimensions[id],bounds=r%2?[b,a]:[a,b],box=shape(row);
    return Math.abs(x)+bounds[0]<extent-.2 && Math.abs(z)+bounds[1]<extent-.2 &&
      !overlap(box,Rect(0,-11,1.24,2.65,0)) && !list.some(item=>overlap(box,shape(item)));
  }
  function savedLayout(){
    const data=store.get('yard',null);
    if(!Array.isArray(data)||data.length>36||data[0]?.[0]!=='bay')return initial.slice();
    for(let i=0;i<data.length;i++)if((i>0&&data[i]?.[0]==='bay')||!valid(data[i],data.slice(0,i)))return initial.slice();
    return data;
  }
  let layout,tool,rotation,undo;
  const canvas=$('yardMap');
  function draw(){
    const p=canvas.getContext('2d');
    p.setTransform(1,0,0,1,0,0);
    p.fillStyle='#0b1528';p.fillRect(0,0,640,640);
    p.translate(320,320);
    for(let i=-320;i<=320;i+=20){
      p.fillStyle=i%100?'#182539':'#2c3e57';p.fillRect(-320,i,640,1.5);p.fillRect(i,-320,1.5,640);
    }
    function item([id,x,z,turn],driver=false){
      p.save();p.translate(-x*20,-z*20);p.rotate(-turn*half);
      const [w,h]=dimensions[id].map(n=>n*20);
      if(id==='cone'){
        p.fillStyle='#ff9554';p.beginPath();p.arc(0,0,7,0,2*pi);p.fill();
        p.fillStyle='white';p.fillRect(-2,-2,4,4);
      }else{
        p.fillStyle=id==='bay'?'#16453d':driver?'#1d76db':'#718299';
        p.strokeStyle=id==='bay'?'#4df5ac':'#c7e0ff';p.lineWidth=2;
        p.fillRect(-w,-h,2*w,2*h);p.strokeRect(-w,-h,2*w,2*h);
        p.fillStyle='#fff';p.textAlign='center';p.font='bold 26px sans-serif';p.fillText('↑',0,-h*.45);
        p.fillRect(-w*.73,-h*.28,w*1.46,7);
      }
      p.restore();
    }
    item(['car',0,-11,0],true);layout.forEach(v=>item(v));
    $('yardUndo').disabled=!undo.length;
    $('yardRotate').textContent='轉向 '+['↑','←','↓','→'][rotation];
    for(const b of document.querySelectorAll('[data-prop]'))b.setAttribute('aria-pressed',String(b.dataset.prop===tool));
    store.set('yard',layout);
  }
  function edit(){
    layout=savedLayout();tool='cone';rotation=0;undo=[];
    $('yardEditor').hidden=false;$('parkingBoard').hidden=true;
    $('parking').scrollTop=0;draw();
  }
  function commit(next){
    if(undo.length>=36)undo.shift();
    undo.push(layout);layout=next;draw();
  }
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect();
    const x=Math.round((.5-(e.clientX-r.left)/r.width)*64)/2;
    const z=Math.round((.5-(e.clientY-r.top)/r.height)*64)/2;
    if(tool==='erase'){
      const i=layout.findIndex((v,n)=>n>0&&overlap(shape(v),Rect(x,z,.5,.5,0)));
      if(i>0)commit(layout.filter((v,n)=>i!==n));
      else toast('點車輛或三角錐移除');
      return;
    }
    const item=[tool,x,z,rotation],rest=tool==='bay'?layout.slice(1):layout;
    if(rest.length>=36)return toast('已放滿，請先移除物件');
    if(!valid(item,rest))return toast('場地超出範圍或物件重疊');
    commit(tool==='bay'?[item,...rest]:[...rest,item]);
  };
  for(const b of document.querySelectorAll('[data-prop]'))b.onclick=()=>{tool=b.dataset.prop;draw();};
  $('yardRotate').onclick=()=>{rotation=(rotation+1)%4;draw();};
  $('yardUndo').onclick=()=>{if(undo.length){layout=undo.pop();draw();}};
  $('yardClear').onclick=()=>commit([layout[0]]);
  $('yardGo').onclick=()=>game.enter(stages.at(-1));
  $('yardBack').onclick=open;

  const lit=(r,g,b)=>new THREE.MeshBasicMaterial({color:new THREE.Color(r,g,b),toneMapped:false});
  const enamel=color=>new THREE.MeshStandardMaterial({color,metalness:.24,roughness:.54});
  function label(parent,t1,t2,color,x,y,z,w,h,rot=pi){
    const tag=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:gateTex(t1,t2,color,'#ffffff')}));
    tag.position.set(x,y,z);tag.rotation.y=rot;parent.add(tag);return tag;
  }
  function wheels(root,axles,radius,track){
    const list=[];
    const shape=new THREE.CylinderGeometry(radius,radius,.29,28).rotateZ(half);
    const rim=new THREE.CylinderGeometry(radius*.66,radius*.66,.301,24).rotateZ(half);
    const hub=new THREE.CylinderGeometry(radius*.31,radius*.31,.32,20).rotateZ(half);
    for(const [i,z] of axles.entries())for(const side of [-1,1]){
      const pivot=new THREE.Group(),spin=new THREE.Group();
      root.add(pivot);pivot.add(spin);pivot.position.set(side*track,radius,z);
      spin.add(new THREE.Mesh(shape,tyreMat),new THREE.Mesh(rim,MAT.steel),new THREE.Mesh(hub,chromeMat));
      for(let a=0;a<pi*2-.1;a+=pi/3)detail(spin,rubber,side*.152,sin(a)*.24,cos(a)*.24,.011,.061,.061);
      list.push({pivot,spin,front:i===0});
    }
    return list;
  }
  function underbody(root,hw,hl){
    const m=new THREE.Mesh(new THREE.PlaneGeometry(hw*2+1.6,hl*2+2),shadowMat);
    m.rotation.x=-half;m.position.y=.024;root.add(m);
  }
  function container(group,w,h,d,y,z,paint){
    const box=(m,x,a,b,l,t,u)=>detail(group,m,x,y+a,z+b,l,t,u);
    box(paint,0,0,0,w,h,d);
    for(const s of [-1,1]){
      const x=s*(w*.5+.01);
      for(let i=.16;i<d-.1;i+=.32)box(paint,x,0,i-d/2,.035,h-.15,.105);
      for(const a of [-1,1])box(MAT.steel,x,a*h*.49,0,.04,.07,d);
      box(MAT.steel,s*w*.244,0,-d*.5-.024,.057,h,.032);
      box(chromeMat,s*w*.176,-.16,-d*.5-.053,.34,.044,.04);
    }
    box(rubber,0,0,-d*.5-.012,.025,h,.02);
    box(MAT.hazard,0,-h*.5+.084,-d*.5-.016,w,.14,.024);
  }
  function truckModel(v){
    const root=new THREE.Group(),body=new THREE.Group();
    root.add(body);
    const bus=v.id==='bus',cargo=v.id==='cargo',L=v.hl,W=v.hw;
    body.userData.lampFit=[W-.328,.99,L+.047,W-.25,.861,L+.063];
    const paint=metalPaint(bus?'#098783':cargo?'#2768cd':'#d4332f');
    const tailMat=lit(1,.05,.01),beam=lit(2.7,2.5,2.2),marker=lit(2,.64,.06);
    const box=(m,...args)=>detail(body,m,...args);
    const axles=bus||cargo?[v.fz,v.rz]:[v.fz,v.rz+.54,v.rz-.54];
    underbody(root,W,L);
    box(rubber,0,.72,0,1.54,.48,L*2-.27);
    box(paint,0,1.17,0,W*2-.04,.41,L*2-.05,.07);
    const depth=bus?2*L:2.16, mid=L-depth/2;
    box(paint,0,1.98,mid,2*W-.045,1.74,depth-.034,.145);
    box(glassMat,0,2.12,mid,W*2,1.12,depth,.137);
    box(paint,0,2.82,mid,2*W-.01,.38,depth,.13);
    box(MAT.wall,0,3.015,mid,W*2-.11,.13,depth-.064,.057);
    box(chromeMat,0,.69,L-.04,W*2-.12,.32,.11,.053);
    box(rubber,0,1.156,L-.02,1.24,.523,.053,.016);
    for(let j=0;j<4;j++)box(chromeMat,0,.984+j*.097,L+.019,1.21,.045,.034);
    box(plateMat(bus?'BUS-88':cargo?'ICE-08':'PF-55'),0,.681,L+.023,.58,.19,.019);
    box(plateMat(bus?'BUS-88':cargo?'ICE-08':'PF-55'),0,.704,-L-.012,.58,.19,.022);
    for(const s of [-1,1]){
      const x=s*(W-.019);
      box(beam,s*(W-.328),.984,L-.024,.41,.15,.08,.031);
      box(marker,s*(W-.328),1.118,L-.021,.41,.05,.075);
      box(tailMat,s*(W-.251),.863,-L+.012,.32,.19,.092,.03);
      box(MAT.dark,x,2.545,L-.28,.35,.081,.089);
      box(rubber,x+s*.168,2.284,L-.24,.17,.497,.16,.043);
      box(chromeMat,x+s*.168,2.284,L-.332,.137,.42,.035);
      for(let j=.19;j<depth;j+=1.41)box(MAT.dark,x,2.104,L-j,.061,1.152,.087);
      for(let j=-L+.36;j<L;j+=1.37)box(marker,x,1.056,j,.053,.071,.164);
      for(const z of axles){
        box(MAT.dark,s*(W-.1),1.013,z,.232,.144,1.21,.038);
        box(rubber,s*(W-.152),.619,z-.594,.269,.64,.08);
      }
    }
    if(bus){
      label(body,'88　機場快線','AIRPORT EXPRESS','#152230',0,2.806,L+.02,1.89,.33,0);
      label(body,'88　客運總站','CITY TERMINAL','#152230',0,2.806,-L-.02,1.95,.33);
      box(MAT.wall,0,3.19,-1.28,1.68,.28,3.03,.105);
      for(let i=0;i<11;i++)box(MAT.dark,0,3.334,-2.5+i*.235,1.23,.009,.095);
      for(const s of [-1,1]){
        box(MAT.yellow,s*W,1.435,0,.032,.119,depth-.21);
        for(const z of [-4.373,.477,4.39])box(paint,s*(W-.023),.666,z,.091,.75,1.58);
      }
      for(const z of [4.482,.31]){
        box(rubber,-W,1.599,z,.03,2.383,1.25);
        for(const s of [-1,1])box(glassMat,-W-.026,1.705,z+s*.302,.027,1.98,.54);
      }
      for(let i=0;i<5;i++)box(MAT.dark,0,1.105+i*.079,-L-.008,1.36,.029,.034);
    }else if(cargo){
      container(body,W*2-.073,2.37,L*2-2.42,2.53,-1.2,MAT.wall);
      label(body,'海風冷鏈','COLD CHAIN 08','#14548f',0,2.99,-L-.081,1.77,.79);
      box(MAT.steel,0,3.283,L-1.286,1.537,.39,.81,.042);
      box(MAT.dark,0,3.31,L-.877,1.327,.245,.059);
    }else{
      box(paint,0,3.28,L-1.414,2.268,.535,1.427,.169);
      box(chromeMat,0,1.39,-1.454,1.124,.15,1.31,.07);
    }
    const tires=wheels(root,axles,v.wr,v.tx);
    body.traverse(m=>{if(m.isMesh)m.castShadow=true;});
    return {root,body,paint,tailMat,wheels:tires};
  }
  const rigs=[
    ['bus','PF-88 城際客運',1.245,5.4,3.07,3.02,.64,1.068,.487,2.17,4.43],
    ['cargo','PF-08 冷藏貨車',1.22,4,2.42,2.04,.62,1.037,.46,2.11,3.14],
    ['semi','PF-55 聯結車',1.235,2.92,1.84,1.42,.635,1.05,.453,2.14,2.07]
  ].map(([id,name,hw,hl,fz,rear,maxD,tx,wr,eye,seat])=>{
    const v={id,name,hw,hl,fz,rear,rz:-rear,wb:fz+rear,maxD,tx,wr,eye,seat,heavy:true,hidden:true};
    v.build=()=>truckModel(v);
    return v;
  });
  // Measure the assembled car before admitting it to the lift. The listed
  // width is also the actual collision gap between the two steel guide rails.
  function preview(lv,K,player){
    const v=game.spec(),select=$('parkingSpec');
    const cars=VEH.filter(v=>!v.hidden);
    if(lv.id==='lift')cars.push(...rigs.slice(0,2));
    select.replaceChildren(...cars.map(c=>new Option(c.name,c.id)));
    select.value=v.id;
    select.onchange=()=>{
      lv.car=select.value;
      game.enter(lv);
    };
    const box=new THREE.Box3().setFromObject(player.root,true);
    const h=box.max.y-player.root.position.y;
    const width=2*v.hw,len=2*v.hl;
    $('fitResult').textContent='寬 '+width.toFixed(2)+' m　高 '+h.toFixed(2)+' m';
    if(lv.id==='lift'){
      const reasons=[];
      if(width>2.5)reasons.push('超過限寬 2.5 m');
      if(h>1.9)reasons.push('超過限高 1.9 m');
      if(len>5.6)reasons.push('超過台長 5.6 m');
      K.clearanceError=reasons.length?v.name+reasons.join('、')+'，請換車。':'';
    }
  }
  function trailerBody(K,length,hw,hl){
    const root=new THREE.Group();
    K.g.add(root);
    const steel=enamel('#9ca8af'),paint=metalPaint('#078493'),tail=lit(1,.03,.01),reverse=lit(2,2,2);
    underbody(root,hw,hl);
    detail(root,MAT.dark,0,.835,0,2*hw,.29,2*hl);
    detail(root,steel,0,1.046,0,2*hw,.176,2*hl);
    detail(root,steel,0,.884,length-.682,.246,.184,1.734);
    container(root,2*hw-.088,2.37,2*hl-.1,2.315,0,paint);
    label(root,'港務運輸','KAOHSIUNG  •  TW','#113856',0,2.755,-hl-.018,1.619,.638);
    detail(root,plateMat('PF-55'),0,.804,-hl-.03,.64,.224,.019);
    const tireSet=wheels(root,[.57,-.57],.431,1.051);
    for(const s of [-1,1]){
      detail(root,tail,.993*s,.918,-hl-.018,.34,.154,.061,.019);
      const m=detail(root,reverse,s*.734,.917,-hl-.018,.131,.155,.055);
      m.userData.lens=true;
    }
    root.traverse(m=>{if(m.isMesh&&!m.material.transparent)m.castShadow=true;});
    const ghost=new THREE.Mesh(new THREE.BoxGeometry(2*hw,2.48,2*hl),new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,color:0x8aebff,opacity:.19,wireframe:true}));
    K.g.add(ghost);ghost.visible=false;
    return {
      update(r,w,rev,braking){
        root.position.set(r.cx,0,r.cz);root.rotation.y=r.rot;
        for(const obj of tireSet)obj.spin.rotation.x=w;
        for(const m of root.children)if(m.userData.lens)m.visible=rev;
        tail.color.setRGB(braking?4:1,.05,.02);
      },
      showGhost(r){ghost.visible=!!r;if(r){ghost.position.set(r.cx,2.15,r.cz);ghost.rotation.y=r.rot;}}
    };
  }

  const bay=(x,z,w=3.14,l=6.12,rot=0,label='車頭朝前')=>({cx:x,cz:z,w,l,rot,label,tol:9});
  function furnish(K){
    const mint=lit(.21,1.5,.93),amber=lit(2,.61,.05),white=lit(1.74,1.88,2.1);
    function box(m,x,y,z,w,h,d,rot=0){
      const o=detail(K.g,m,x,y+h/2,z,w,h,d);
      o.rotation.y=rot;o.castShadow=h>.15;o.receiveShadow=true;K.fixed.push(o);return o;
    }
    function barrier(x,z,w,d,y=0){
      box(MAT.concrete,x,y,z,w,.648,d);
      box(MAT.yellow,x,y+.648,z,w,.064,d);
      K.solid(Rect(x,z,w/2,d/2,0),'防撞牆');
    }
    function fence(hw,hl){
      for(const s of [-1,1]){
        barrier(s*hw,0,.306,hl*2);barrier(0,s*hl,hw*2,.306);
        for(let k=-hl+1;k<hl;k+=3.5)box(MAT.pole,s*hw,.72,k,.151,.71,.151);
      }
    }
    function surface(w,d){
      const ground=K.ground(w,d,new THREE.MeshStandardMaterial({color:0xa3a9b4,map:game.asphaltTex,roughness:.87}));
      ground.material.map.repeat.set(w/9,d/9);
    }
    function town(w,d){
      const blocks=[];
      for(const s of [-1,1])for(let i=-5;i<=5;i++){
        const h=6+((i+5)*13+(s+1)*17)%21;
        blocks.push({x:s*(w+6),z:i*10,w:8.9,d:9.8,h,rot:half,solid:false});
        blocks.push({x:i*9,z:s*(d+9),w:8.83,d:8.8,h:h*.61,solid:false});
      }
      K.houses(blocks);
      for(const s of [-1,1])for(let i=-2;i<=2;i++)K.tree(s*(w-3.6),i*d*.4,.83+i*.049,s>0);
    }
    function deck(x,y,z,w,d){
      box(MAT.concrete,x,y-.42,z,w,.41,d);
      const f=K.ground(w,d,new THREE.MeshStandardMaterial({map:game.concreteTex,roughness:.97,color:0x9196a2}),x,z,y);
      f.material.map.repeat.set(w/12,d/12);
    }
    const sign=(a,b,x,z,y,rot=pi,base='#145787')=>label(K.g,a,b,base,x,y,z,4.3,1.05,rot);
    function lane(x,z,w,d,y=0){
      for(const s of [-1,1])K.line(x+s*w/2,z-d/2,x+s*w/2,z+d/2,{y,w:.106});
    }
    return {box,barrier,fence,surface,town,deck,sign,lane,mint,white,amber};
  }
  function spiral(K,kit,descending){
    const {box,barrier,deck,sign,mint,amber}=kit;
    const R=11,outer=14.48,inner=7.52,rise=5.2,turn=3*half;
    const angle=(x,z)=>{
      if(z<=0&&x<R)return z< -7.45?turn:0;
      const a=Math.atan2(z,R-x);return clamp(a<0?a+2*pi:a,0,turn);
    };
    // Ease the grade at the entrance and exit. Mesh and contact heights use
    // the same function, including the transition onto the upper deck.
    const height=a=>{
      const t=a/turn;
      return rise*(t<.08?t*t/.16:t>.92?.92-(1-t)**2/.16:t-.04)/.92;
    };
    const groundY=(x,z)=>height(angle(x,z));
    K.groundY=groundY;
    K.grade=(x,z,h)=>(groundY(x+sin(h)*.65,z+cos(h)*.65)-groundY(x-sin(h)*.65,z-cos(h)*.65))/1.3;
    const point=(a,r,y=0)=>[R-r*cos(a),height(a)+y,r*sin(a)];
    const segments=96;
    function rail(a,b,lo,hi,mat,paved=false){
      const pos=[],uv=[],indices=[];
      for(let i=0;i<=segments;i++){
        const t=turn*i/segments;
        pos.push(...point(t,a,lo),...point(t,b,hi));
        uv.push(0,i/16,1,i/16);
        const k=2*i;
        if(i)indices.push(k-2,k-1,k,k,k-1,k+1);
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geo.setIndex(indices);geo.computeVertexNormals();
      const m=new THREE.Mesh(geo,mat);
      K.g.add(m);m.receiveShadow=true;
      if(paved)K.pavement.push(m);
    }
    const pavement=new THREE.MeshStandardMaterial({map:game.concreteTex.clone(),color:'#8a9199',side:THREE.DoubleSide});
    rail(inner,outer,0,0,pavement,true);
    const wall=new THREE.MeshStandardMaterial({color:'#b9c3cf',side:THREE.DoubleSide});
    const rim=new THREE.MeshStandardMaterial({color:'#1b4f75',side:THREE.DoubleSide});
    for(const r of [outer,inner]){
      const edge=r===outer?.21:-.21;
      rail(r,r,-.49,.59,wall);rail(r+edge,r+edge,-.49,.59,rim);rail(r,r+edge,.59,.59,rim);
      rail(r+edge,r,.612,.612,r===outer?mint:amber);
      rail(r-edge*2.65,r-edge*1.83,.025,.025,MAT.yellow);
      for(let i=0;i<48;i++){
        const a=turn*(i+.5)/48,[x,y,z]=point(a,r+edge/2);
        K.solid(Rect(x,z,.157,r*turn/96+.022,a),'坡道護欄');
        if(i%3===1)box(MAT.pole,x,y+.61,z,.105,.473,.106,a);
      }
    }
    for(let i=0;i<38;i++){
      const a=turn*(i+.5)/38,[x,y,z]=point(a,R,.018);
      const o=box(MAT.white,x,y,z,.116,.026,.55,a);
      o.rotateX(-Math.atan(rise/(turn*R)));
      if(i%5===3)for(const s of [-1,1]){
        const [ax,ay,az]=point(a+(descending?.021:-.021),R+.27*s,.023);
        box(descending?amber:mint,ax,ay,az,.205,.036,.846,a+s*(descending?-.68:.68)).rotateX(-.09);
      }
      if(i%6===4){
        const [bx,by,bz]=point(a,R);
        box(MAT.wall,bx,-.1,bz,.92,Math.max(.2,by-.235),.92,a);
        if(descending)K.light(bx,by+2.6,bz,0x80bcff,14,8);
      }
    }
    deck(-5.5,rise,-11,33,6.96);
    for(const s of [-1,1]){
      barrier(-5.5,-11+s*3.48,33,.25,rise);
      barrier(3.48*s,-3.73,.25,7.46);
      K.line(3*s,-7.48,3*s,0,{mat:MAT.yellow});
      for(const x of [-19,-8,6]){
        box(MAT.wall,x,0,-11+s*2.4,.75,rise-.4,.75);
        box(MAT.hazard,x,.59,-11+s*2.4,.78,1.1,.78);
      }
      K.line(-21,-11+s*2.8,11,-11+s*2.8,{y:rise,mat:MAT.yellow});
    }
    barrier(-22,-11,.26,6.97,rise);barrier(0,-7.47,6.96,.2);
    for(let i=-21;i<11;i+=2)K.line(i,-11,i+.9,-11,{y:rise,w:.1});
    K.sign(-21.7,-11,half,'空中車庫　2F','SKY PARKING','#005173','#f4ffce',4.4,1.22,rise+1.42);
    sign('出口　1F','GROUND FLOOR',0,-7.32,1.32,0,'#197268');
    // The lift core stays inside the spiral and never enters the driving lane.
    const tower=enamel('#174869');
    box(tower,11,.01,0,6.36,8,6.35);
    for(const side of [-1,1])for(const x of [-2,0,2]){
      box(MAT.steel,11+x,.06,3.21*side,.18,7.9,.15);
      box(mint,11+x+.106,.06,3.21*side,.069,7.9,.17);
    }
    for(let i=0;i<4;i++){
      const a=i*half;
      sign('P　停車場','RAMP  1F / 2F',11+3.35*sin(a),3.35*cos(a),6.72,a);
    }
    for(let i=-4;i<=4;i++){
      for(const z of [-22,23])K.car(i*3.3,z,0);
      K.line(i*3.3+1.65,19,i*3.3+1.65,26);
    }
    K.car(-18.24,-11,-half,'#bba152').root.position.y=rise;
    K.light(-9,rise+4,-11,0xb8ebff,66,13);
    K.light(0,3,-3,0xfdebc5,28,8);
    K.limitCamera=pos=>{
      // Duck below the return deck instead of looking through its underside.
      if(car.z>-7.4 && Math.abs(car.x)<5)pos.y=Math.min(pos.y,4.11+Math.max(0,pos.z+6.47)*.62);
    };
    K.targetY=descending?0:rise;
    K.duty.hint=()=>{
      const y=groundY(car.x,car.z);
      if(descending)return y<.15?'對正出口車格':'靠中央虛線右轉下坡';
      return y>5.03?'回正，直行到綠框':'跟著箭頭左轉上坡';
    };
    K.duty.evaluate=()=>{
      const y=groundY(car.x,car.z);
      $('hName').textContent=(y<.18?'1F':y>5.06?'2F':'坡道')+'　'+y.toFixed(1)+' m';
      if(Math.abs(K.targetY-y)<.15)return false;
      setStatus(K.duty.hint());return true;
    };
    return {target:descending?bay(0,-4.21,3.25,5.87,pi):bay(-11,-11,3.4,6.48,-half),
      start:descending?[-10,-11,half]:[0,-4.15,0],cam:{h:5.58,dist:7.49}};
  }

  function lift(K,{box,deck,barrier,lane,mint,white,sign}){
    K.lift=true;
    const landing=5.24,steel=enamel('#365478');
    const cage=new THREE.Group();
    K.g.add(cage);
    deck(0,landing,11.4,11.8,16.28);
    const target=bay(0,0,2.5,5.6,0,'電梯定位'),upper=bay(0,13.2,3,5.86,0,'二樓  07');
    detail(cage,MAT.steel,0,-.176,0,3.38,.4,6.5);
    const gate=detail(cage,MAT.hazard,0,.4,3.16,3.18,.65,.11);
    const light=lit(3,.07,.025);
    const exit={r:Rect(0,3.16,1.59,.07,0),label:'升降柵欄'};
    const entry={r:Rect(0,-3.32,1.59,.05,0),label:'升降台邊緣',off:true,t:0,update(){}};
    K.movers.push(entry);
    lane(0,-8.25,2.5,10);lane(0,11.5,3.02,16.42,landing);
    barrier(0,19.46,12,.25,landing);barrier(0,-17,8,.32);
    sign('停車塔　2F','EXIT ↑',0,19.03,landing+1.33);
    for(const s of [-1,1]){
      barrier(5.9*s,11.37,.266,16.22,landing);barrier(4.6*s,-9.94,.24,13.47);
      box(steel,3.67*s,0,10,1.32,landing,1.46);
      box(MAT.hazard,3.67*s,.634,10,1.35,.62,1.49);
      K.car(3.3*s,13.2,0).root.position.y=landing;
      K.car(3.3*s,7.2,pi).root.position.y=landing;
      for(const z of [-3.22,0,3.22]){
        box(steel,1.75*s,0,z,.347,landing+3.31,.34);
        box(MAT.hazard,1.75*s,.15,z,.363,1.831,.358);
        box(white,1.579*s,.5,z,.037,landing+2.6,.079);
        K.solid(Rect(1.75*s,z,.172,.17),'塔架');
      }
      for(const y of [.08,1,2.96,landing,landing+2.56]){
        box(steel,1.789*s,y,0,.213,.23,6.59);
        box(white,1.789*s,y,0,.214,.059,6.59);
      }
      detail(cage,MAT.hazard,s*1.41,.105,0,.319,.191,6.462);
      detail(cage,white,s*.996,.039,0,.095,.03,6.311);
      detail(cage,light,s*1.469,1.29,3.164,.197,.269,.114);
      K.solid(Rect(1.41*s,0,.1595,3.231,0),'限寬導軌');
    }
    const beam=detail(K.g,steel,0,2.345,-3.195,3.44,.734,.12);
    const tag=label(K.g,'限高 1.9 m','W 2.5 m   /   H 1.9 m','#ab4314',0,2.352,-3.274,2.83,.67);
    K.overhead=[beam,tag];K.ceiling=1.916;
    K.light(0,landing+3,.11,0xffffdd,26,11);
    let phase=0;
    const lift={
      ...exit,t:0,off:false,
      update(dt){
        if(phase===1)this.t=Math.min(3.8,this.t+dt);
        const f=clamp(this.t/3.3,0,1),n=clamp((this.t-3.3)/.5,0,1);
        cage.position.y=landing*f*f*(3-2*f);
        gate.position.y=.4-n*.81;gate.visible=n<1;
        this.off=n>=1;entry.off=!this.t;
        light.color.setRGB(n>=1?.1:2,n>=1?2:.075,.028);
      }
    };
    K.movers.push(lift);
    K.groundY=(x,z)=>z>3.26?landing:z< -3.26?0:cage.position.y;
    K.duty.hint=()=>phase===2?'亮綠燈，直行至 07 號':phase===1?'升降中，等待二樓綠燈':'對正窄軌，停進電梯';
    K.duty.evaluate=(dt,inside,ang)=>{
      if(phase===2)return false;
      if(phase===1){
        const y=cage.position.y;K.goal.position.y=y;
        setStatus('升降中　'+y.toFixed(1)+' m','ok',lift.t/3.8);
        if(lift.off){
          phase=2;K.lockDrive=false;K.targetY=landing;
          advance(upper);$('hName').textContent='二樓 07 號';
          toast('2F · 綠燈放行');
        }
        return true;
      }
      if(!game.hold(dt,inside&&ang<=target.tol,'電梯定位中'))return false;
      if(game.ready()){
        K.lockDrive=true;phase=1;game.freeze();toast('定位成功，平台上升');
      }
      return true;
    };
    return {start:[0,-11.95,0],target,cam:{h:4.16,dist:6.71}};
  }
  function valet(K,{box,fence,lane,sign,amber,mint,white}){
    fence(17,19);
    K.valet=true;
    const jobs=[['kei',5,0,2.38],['gt',0,pi,0],['suv',-5,0,-2.38]];
    const goals=jobs.map(([id,x,a],i)=>bay(x,11,3.24,6.22,a,'房號 10'+(i+1)));
    const gold=enamel('#cd9656'),roof=enamel('#462540');
    box(roof,0,0,16.9,26,6.2,2.8);
    for(let i=-5;i<=5;i++){
      box(MAT.dark,i*2.23,.1,15.43,2.18,4.75,.15);
      box(gold,i*2.23+1.097,.1,15.32,.08,4.57,.124);
      box(amber,i*2.23-.944,.513,15.32,.052,3.266,.157);
    }
    box(roof,0,4.54,14.52,23.55,.35,2.24);
    box(amber,0,4.57,13.38,23.518,.09,.105);
    K.solid(Rect(0,16.9,13,1.57),'飯店外牆',5.5);
    sign('星　光　大　飯　店','HARBOR  GRAND  HOTEL',0,13.312,5.09,pi,'#784828').scale.x=1.98;
    for(const x of [-8.2,8.2]){
      K.tree(x,12.26,.97);K.light(x,4,9,0xffb151,79,14);
      K.sign(x,-6.8,pi,'代客泊車','VALET','#682640','#ffe4b4',2.3,.69,2.13);
      for(const z of [-2,4,9])K.lantern(x,2.467,z);
    }
    K.light(0,3.9,-9.51,0xd9d6ff,62,14);
    const reserved=[];
    for(const [i,[id,x,a,px]] of jobs.entries()){
      lane(x,11,3.22,6.39);
      lane(px,-10,2.35,6.3);
      if(i!==1){
        for(let j=0;j<9;j++){
          const t=(j+.5)/9,w=t*t*(3-2*t);
          box(MAT.white,px+(x-px)*w,.013,-6.9+14*t,.099,.012,.483,Math.atan((x-px)*6*t*(1-t)/14));
        }
      }
      box(mint,x,.012,14.13,3.21,.042,.133);
      sign('10'+(i+1),'VALET',x,15.23,2.661,pi,'#64422f').scale.x=.62;
      const model=game.loan(id).build();
      model.root.visible=false;K.g.add(model.root);
      const parked={model,r:Rect(x,11,1.12,2.47,a),label:'住客車輛',t:0,off:true,update(){
        this.off=this.t===0;model.root.visible=!this.off;
        if(!this.off)for(const wheel of model.wheels)wheel.pivot.rotation.y=0;
        model.root.position.set(this.r.cx,.01,this.r.cz);model.root.rotation.y=this.r.rot;
      }};
      K.movers.push(parked);reserved.push(parked);
    }
    for(const s of [-1,1])for(let i=-4;i<=4;i++)K.car(s*13.4,i*3.5,half*s);
    // In a valet replay the two previously parked copies stand in for
    // their original player models. Actor clocks also restore the final lot.
    K.reviewCar=(p,player)=>{
      const n=reserved.findIndex(r=>r.off);
      player.root.visible=n<0||n>=2;
      if(player.root.visible)return;
      const {model}=reserved[n];
      model.root.visible=true;model.root.position.copy(player.root.position);
      model.root.rotation.copy(player.root.rotation);
      for(const wheel of model.wheels)if(wheel.front)wheel.pivot.rotation.y=-p.steer*.59;
    };
    let stage=0;
    function paint(){
      $('hName').textContent='代泊 '+(stage+1)+'/3　擦撞 '+game.damage();
    }
    K.duty.paint=paint;
    K.duty.hint=()=>stage===1?'倒車入庫 · 車頭朝外':(stage?'靠右向前停入 103':'靠左向前停入 101');
    K.duty.evaluate=(dt,inside,ang)=>{
      paint();
      if(!game.hold(dt,inside&&ang<=9,'交車確認'))return false;
      if(game.ready()){
        if(stage===2){
          const bonus=Math.round(Math.max(0,60-game.seconds())*6);
          K.valetIncome=Math.max(0,900+bonus-120*game.damage());
          game.finish();
        }else{
          const parked=reserved[stage];
          parked.r=Rect(car.x,car.z,game.spec().hw,game.spec().hl,car.h);parked.t=1;parked.update(0);
          stage++;
          const [id,,h,px]=jobs[stage];
          game.swap(id,[px,-10,h]);advance(goals[stage]);
          toast('已交車 · '+(stage===1?'換跑車倒入 102':'換休旅車開進 103'));
        }
      }
      return true;
    };
    return {target:goals[0],start:[jobs[0][3],-10,0]};
  }
  let lastSeed=0;
  function market(K,{box,fence,lane,sign,mint}){
    fence(22,23);
    const seed=((lastSeed+Math.floor(Math.random()*899999))%900000)+1;
    lastSeed=seed;
    const rand=game.random(seed);
    K.seed=seed;
    const cells=Array.from({length:9},(_,i)=>(i-4)*3.49);
    for(let i=8;i;i--){
      const n=Math.floor(rand()*(i+1));
      [cells[i],cells[n]]=[cells[n],cells[i]];
    }
    const active=cells.slice(0,3).sort((a,b)=>Math.abs(a)-Math.abs(b));
    const occupancy=[];
    const occupied=lit(1,.043,.012);
    for(const y of [16.73,-20.51])for(let i=-3;i<=3;i++){
      const x=i*5.57;
      const color=[MAT.flame,MAT.island,MAT.leaf][(i+4)%3];
      box(MAT.trunk,x,.02,y,4.66,.96,1.55);
      for(let n=0;n<9;n++)box(n%2?MAT.wall:color,x+(n-4)*.56,2.392,y,.58,.133,3.119).rotateX(.076);
      for(const s of [-1,1])box(MAT.steel,x+s*2.13,.02,y,.1,2.39,.11);
      for(let n=0;n<5;n++)box(n%2?MAT.yellow:MAT.cone,x+(n-2)*.823,.97,y,.749,.268,1.16);
      K.solid(Rect(x,y,2.37,1.14,0),'市集攤位');
    }
    for(const x of cells){
      lane(x,10.9,3.454,6);
      box(MAT.steel,x,0,14.23,.121,1.79,.12);
      const lamp=box(active.includes(x)?mint:occupied,x,1.78,14.23,.92,.219,.16);
      if(active.includes(x)){
        occupancy[active.indexOf(x)]={goal:bay(x,10.89,3.13,5.91,0,'空位'),lamp};
        K.fixed.pop(); // Each occupancy light changes independently.
      }else K.car(x,10.89,rand()>.5?0:pi);
      K.solid(Rect(x,14.23,.07,.08,0),'空位指示燈');
    }
    for(const s of [-1,1])for(const z of [-11,-8,-5])K.car(s*18.1,z,s*half);
    // Keep every random layout solvable. Leave a clear corridor for the
    // approach and the three rival vehicles, including their reverse path.
    for(let i=0,attempt=0;i<5&&attempt<72;attempt++){
      const x=(i%2?1:-1)*(7+rand()*14),z=-13.5+rand()*10;
      if(active.some(cx=>Math.abs(cx-x)<2.3))continue;
      const prop=Rect(x,z,.5,.5);
      if(K.solids.some(o=>overlap(prop,o.r)))continue;
      K.cone(x,z);i++;
    }
    sign('假日市集','WEEKEND MARKET',0,15.29,3.288);
    // Two rivals drive forward into free bays. A third starts parked and
    // reverses out. Each waits for the player's swept envelope to clear.
    const drivers=[];
    function rival(index,color,from,to,delay,rate,h){
      const c=buildCar(color,{sedan:true}),x=active[index];
      K.g.add(c.root);
      const unit={t:0,r:Rect(x,from,1.03,2.32,h),label:'找車位的車',update(dt){
        const next=this.t+dt;
        const f=clamp((next-delay)*rate/Math.abs(to-from),0,1);
        const z=from+(to-from)*f*f*(3-2*f);
        if(dt && overlap(Rect(x,z,1.32,2.63,h),game.body()))return;
        this.t=next;this.r.cz=z;c.root.position.set(x,0,z);c.root.rotation.y=h;
        for(const w of c.wheels)w.spin.rotation.x=(z-from)/.34;
        c.tailMat.color.setRGB(f===1?3:.67,.04,.03);
      }};
      drivers.push(unit);K.movers.push(unit);
    }
    rival(1,'#d11338',-2,10.89,.55,2.14,0);
    rival(2,'#5e80c6',10.89,-4.81,1.9,1.91,0);
    rival(0,'#edc948',-16.21,10.89,4+rand()*3,2.16,0);
    const ingress=active[0];
    // The first vacant spot is deliberately offset from the approach. Keep
    // that initial bend on the side clear of the other two moving cars.
    const side=ingress?-Math.sign(ingress):active.includes(3.49)?-1:1;
    const delta=side*(active.includes(ingress+side*3.49)?1.12:2.25);
    const top=occupancy[0].goal;
    K.speedBumps=[{x:ingress+delta*.5,z:-3,h:.073,angle:0,w:3.11,d:.47}];
    K.duty.hint=()=>'綠燈可停 · 留意後方黃車';
    K.duty.evaluate=(dt,inside,ang)=>{
      let target=top,best=Infinity,n=0;
      for(const [i,spot] of occupancy.entries()){
        const o=spot.goal;
        const blocked=drivers[i?i-1:2].r.cz>5.5;
        spot.lamp.material=blocked?occupied:mint;
        if(blocked)continue;
        const d=Math.hypot(o.cx-car.x,o.cz-car.z);
        if(d<best){best=d;target=o;}
        n++;
      }
      $('hName').textContent='空位 '+n+'／9';
      if(!n){game.clearHold();setStatus('等藍車倒出再入庫');return true;}
      if(target!==K.target){
        moveTarget(target);game.clearHold();toast('已標示最近的空位');return true;
      }
      return false;
    };
    return {target:top,start:[ingress+delta,-11,0]};
  }
  function depot(K,{box,lane,fence,barrier,sign,mint,white,amber},lv){
    const bus=lv.id==='bus',semi=lv.id==='semi';
    fence(26,27);
    if(bus){
      const island=enamel('#28879a');
      barrier(9,-2,20,2.65);
      for(let i=-5;i<=5;i++){
        const x=9+i*1.69;
        box(island,x,.683,-2,.13,3.79,.128);
        box(white,x,3.767,-2.114,1.214,.123,.142);
      }
      box(island,9,4.27,-2,21.8,.214,2.88);
      label(K.g,'B3　客運總站','BAY 03','#154f85',12,3.173,-.681,5,1.054,0);
      for(const z of [2.47,9.53]){
        K.line(1,z,22,z,{mat:MAT.white});
        for(let i=0;i<13;i++)box(mint,1+i*1.62,.027,z,.299,.051,.099);
      }
      for(let i=0;i<18;i++){
        const a=(i+.5)*half/18;
        box(MAT.white,-12*cos(a),.014,-6+12*sin(a),.129,.021,.572,a);
      }
      for(const x of [-15.5,-8.5])K.line(x,-24,x,-6);
      const busSpec=rigs[0];
      for(const z of [15,21]){
        const coach=truckModel(busSpec);
        coach.root.position.set(9,0,z);coach.root.rotation.y=half;
        coach.paint.color.set(z===15?'#b64738':'#4686b0');
        K.g.add(coach.root);K.fixed.push(coach.root);K.solid(Rect(9,z,5.4,1.245,0),'客運',3.36);
      }
      K.sign(22,6,-half,'月台 B3','ARRIVALS','#035057','#ffffff',5.13,1.13,3.24);
      K.duty.hint=()=>'沿虛線左轉，進入 B3 月台';
      return {start:[-12,-18,0],target:bay(12,6,4.16,13.1,half,'客運 B3'),cam:{h:9.25,dist:14,look:1.67}};
    }
    const paint=enamel(semi?'#167d98':'#4e6da1');
    box(paint,0,0,-22.7,44,7.7,7.56);
    K.solid(Rect(0,-22.7,22,3.78,0),'倉庫外牆',7.7);
    for(let i=-3;i<=3;i++){
      const x=i*5.65;
      box(MAT.steel,x,.012,-18.811,4.74,4.807,.242);
      for(let n=0;n<16;n++)box(MAT.wall,x,n*.28,-18.67,4.64,.154,.072);
      for(const s of [-1,1]){
        box(MAT.hazard,x+2.2*s,0,-18.535,.351,4.838,.227);
        box(rubber,x+1.125*s,.112,-18.38,.38,.95,.32);
      }
      box(i===0?mint:amber,x,4.732,-18.59,4.26,.179,.117);
      sign(i===0?(semi?'聯結車專用':'冷鏈月台'):'0'+(i+4),'DOCK 0'+(i+4),x,-18.803,5.815,0);
      lane(x,-10.49,4.094,15.25);
      if(i!==0){
        const c=new THREE.Group();
        c.position.set(x,0,-11.946);
        K.g.add(c);K.fixed.push(c);
        container(c,2.587,2.69,10.91,1.368,0,i%2?paint:MAT.flame);
        K.solid(Rect(x,-11.946,1.31,5.476,0),'貨櫃',2.68);
      }
    }
    K.line(0,-2,0,19,{mat:MAT.yellow});
    for(const s of [-1,1])for(let j=0;j<5;j++)K.cone(3.12*s,1+j*4.64);
    if(semi){
      const spec=game.buildTrailer(K,{id:lv.id,bay:[0,-11.41,0],start:[0,18,0]});
      spec.cam={h:12.59,dist:20.42,look:.618};
      return spec;
    }
    return {target:bay(0,-12,3.68,10.16,0,'冷鏈 04'),start:[0,11.32,0],cam:{h:7.23,dist:10.28,look:1.15}};
  }
  function build(K,lv){
    const kit=furnish(K);
    K.advanced=true;
    K.duty={horn(){return '';},paint(){},reset(){},evaluate(){return false;},hint:()=>lv.task};
    kit.surface(104,100);
    kit.town(34,34);
    if(lv.id==='spiral'||lv.id==='down')return spiral(K,kit,lv.id==='down');
    if(lv.id==='lift')return lift(K,kit);
    if(lv.id==='valet')return valet(K,kit);
    if(lv.id==='market')return market(K,kit);
    if(lv.id==='yard'){
      K.freeYard=true;
      const [[,x,z,r],...items]=savedLayout();
      kit.fence(16,16);
      for(const [id,x,z,r] of items){
        if(id==='cone')K.cone(x,z);
        else K.car(x,z,r*half);
      }
      K.sign(-6,17,pi,'自由練習場','TRAINING GROUNDS','#124965','#fff');
      return {start,target:bay(x,z,3.24,6.32,r*half,'自訂格')};
    }
    return depot(K,kit,lv);
  }
  return {stages,rigs,build,open,trailerBody,preview};
};
