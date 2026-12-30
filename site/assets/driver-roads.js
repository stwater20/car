// Southern district. Everything shares a single height function and centreline
// index, from the asphalt and the map to wheel samples and vehicle guidance.
window.createHualienRoads=function({THREE,rx,rz,re,mulberry32,clamp,smoothstep,lerp,store}){

  const random=mulberry32(49115),pi=Math.PI, east=pi/2;
  const $=id=>document.getElementById(id);
  const X=[85,250,495,690], Z=[700,870,1040];
  const entrances=X.slice(0,3).map(x=>{
    let i=0;while(rx[i]<x)i++;
    return {x,z:rz[i],y:re[i],i};
  });
  const signals=[{x:250,z:700},{x:495,z:870}], phases=[];
  const services=[
    {type:'parking',name:'站前停車場',x:116,z:795,h:0},
    {type:'fuel',name:'海風加油站',x:277,z:745,h:0},
    {type:'wash',name:'湛藍洗車場',x:469,z:796,h:0},
    {type:'repair',name:'港灣保修廠',x:525,z:1000,h:pi}
  ];
  const landmarks=[
    {type:'station',name:'花蓮車站',x:82,z:754,h:0},
    {type:'market',name:'東大門夜市',x:247,z:902,h:0},
    {type:'docks',name:'花蓮港',x:681,z:1043,h:east},
    {type:'boats',name:'漁船碼頭',x:674,z:703,h:east},
    {type:'hills',name:'山嵐聚落',x:-253,z:681,h:-east}
  ];
  const lots=services.map(s=>({...s,w:Math.abs(X.reduce((x,v)=>Math.abs(v-s.x)<Math.abs(x-s.x)?v:x)-s.x)+2,d:18}));
  lots.push({x:727,z:870,w:35,d:190});
  const roads=[],grid=new Map(),junctions=[],actors=[];
  const key=(x,z)=>Math.floor(x/32)*128+Math.floor(z/32);
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  // Blend three portals into the existing ring. To the west a long gradient
  // climbs into the foothills. The quay gently descends to the Pacific.
  function height(x,z){
    const west=smoothstep(48,-477,x);
    let h=14.2+west*84-11.6*smoothstep(554,711,x);
    if(z<682){
      const portal=x<165?entrances[0]:x<370?entrances[1]:entrances[2];
      const grade=(re[portal.i+2]-re[portal.i-2])/(rx[portal.i+2]-rx[portal.i-2]);
      const k=(1-smoothstep(portal.z+13,680,z))*(1-smoothstep(14,60,Math.abs(x-portal.x)));
      h=lerp(h,portal.y+grade*(x-rx[portal.i]),k);
    }
    return h;
  }
  function terrain(x,z,original){
    if(z<520 || x < -505 || x>903 || z>1220)return original;
    if(x>757&&z>635&&z<1090)return lerp(original,-5,smoothstep(757,766,x)*smoothstep(635,666,z)*smoothstep(1090,1058,z));
    if(x<0&&z>552)return lerp(original,height(x,z)-.19,smoothstep(553,654,z)*smoothstep(1220,1164,z)*smoothstep(-505,-430,x));
    const entry=entrances.find(p=>Math.abs(x-p.x)<42);
    let w=entry ? Math.max(smoothstep(entry.z+10,entry.z+36,z)*(1-smoothstep(16,42,Math.abs(x-entry.x))),smoothstep(628,666,z)) : smoothstep(628,666,z);
    w*=smoothstep(1220,1164,z)*smoothstep(-505,-430,x)*smoothstep(808,760,x);
    return lerp(original,height(x,z)-.19,w);
  }
  function reserved(x,z,pad=0){
    if(z>=647-pad && z<1160+pad && x>-433-pad && x<768+pad) return true;
    return entrances.some(p=>z>p.z-3 && z<680 && Math.abs(p.x-x)<8.9+pad);
  }
  function add(name,coords,width,curve=false){
    const points=coords.map(([x,z])=>new THREE.Vector3(x,0,z));
    const path=curve?new THREE.CatmullRomCurve3(points):new THREE.LineCurve3(points[0],points[1]);
    const r={name,width,pts:[],len:path.getLength()};
    const n=Math.ceil(r.len/2.6);
    const line=path.getSpacedPoints(n);
    for(let i=0;i<=n;i++){
      const {x,z}=line[i],a=line[Math.max(i-1,0)],b=line[Math.min(n,i+1)];
      const yaw=Math.atan2(b.x-a.x,b.z-a.z);
      r.pts.push({x,z,yaw,s:r.len*i/n});
      if(!i)continue;
      const prev=line[i-1],dx=x-prev.x,dz=z-prev.z,stride=Math.hypot(dx,dz);
      const seg={x:prev.x,z:prev.z,dx:dx/stride,dz:dz/stride,stride,width,yaw:Math.atan2(dx,dz),r,i};
      for(let j=Math.floor((x-16)/32);j<=Math.floor((x+16)/32);j++)for(let k=Math.floor((z-16)/32);k<=Math.floor((z+16)/32);k++){
        const hash=j*128+k;
        if(!grid.has(hash))grid.set(hash,[]);
        grid.get(hash).push(seg);
      }
    }
    roads.push(r);
    return r;
  }
  const pass=add('霧林山道',[[85,700],[-23,700],[-100,720],[-164,747],[-232,689],[-293,682],[-390,752],[-363,862],[-258,836],[-168,915],[-230,1034],[-147,1122],[-66,1054],[10,1040],[85,1040]],5.7,true);
  const names=['車站前街','東大門大道','港灣路','濱海路'];
  for(let i=0;i<X.length;i++){
    const x=X[i];
    add(names[i],[[x,i<3?entrances[i].z+6:692],[x,1048]],i===1||i===2?7.2:5.6);
    for(const z of Z)junctions.push({x,z});
  }
  for(const [i,z] of Z.entries())add(['山海東路','市心大道','臨港南路'][i],[[i===1?77:84,z],[760,z]],7.25);
  for(const [i,x] of [174,361,583].entries()){
    add(['站前巷','夜市巷','海風巷'][i],[[x,700],[x,1040]],3.35);
    for(const z of Z)junctions.push({x,z});
  }
  add('老街',[[174,955],[495,955]],3.4);
  for(const x of [174,250,361,495])junctions.push({x,z:955});
  for(const p of services)p.y=height(p.x,p.z);
  let env,sim=0,weatherClock=0,mode=false,activeRace=null;
  const phase=(s,horizontal)=>((sim+s.x*.017+(horizontal?13:0))%26);
  function query(x,z){
    if(z<520 || z>1160 || x< -430 || x>765)return null;
    const group=grid.get(key(x,z));let best=Infinity,hit=null,side=0;
    if(group)for(const p of group){
      const a=x-p.x,b=z-p.z,t=clamp(a*p.dx+b*p.dz,0,p.stride);
      const dd=(a-t*p.dx)**2+(b-t*p.dz)**2;
      if(dd<best){best=dd;hit=p;side=-a*p.dz+b*p.dx;}
    }
    if(!hit || best>(hit.width+.2)**2){
      for(const p of lots)if(Math.abs(x-p.x)<=p.w && Math.abs(z-p.z)<=p.d)return {h:height(x,z),d:0,side:0,yaw:p.h||0,width:p.w,lot:true,name:p.name||'碼頭',noParking:false,red:false};
      return null;
    }
    let red=false;
    if(env && !activeRace)for(const s of signals){
      const along=Math.sin(env.car.heading)*(s.x-x)+Math.cos(env.car.heading)*(s.z-z);
      if(along>6 && along<=10 && Math.abs(s.x-x)<11 && Math.abs(s.z-z)<11 && phase(s,Math.abs(Math.sin(env.car.heading))>.708)>=12)red=true;
    }
    return {h:height(x,z),d:Math.sqrt(best),side,yaw:hit.yaw,width:hit.width,lot:false,noParking:true,red,name:hit.r.name};
  }
  // Position at a given arc length. Positive offset always means driver right.
  function along(path,s,offset=0){
    const pts=path.pts, f=clamp(s/path.len,0,1)*(pts.length-1);
    const i=Math.min(pts.length-2,Math.floor(f)),a=pts[i],b=pts[i+1];
    const h=Math.atan2(b.x-a.x,b.z-a.z),x=lerp(a.x,b.x,f-i)-Math.cos(h)*offset,z=lerp(a.z,b.z,f-i)+Math.sin(h)*offset;
    return {x,z,h,y:height(x,z)};
  }
  function surface(scene,mat){
    // Per-vertex heights across each road preserve camber in the hills.
    const xyz=[],uv=[],idx=[];
    for(const [k,r] of roads.entries()){
      for(let i=0;i<r.pts.length;i++){
        const p=r.pts[i];
        for(let j=0;j<=6;j++){
          const d=(j-3)/3*r.width,x=p.x-d*Math.cos(p.yaw),z=p.z+d*Math.sin(p.yaw);
          const n=xyz.length/3;
          xyz.push(x,height(x,z)+.009+.005*(k>4?1:0),z);uv.push(j/6,p.s/24);
          if(i && j)idx.push(n-8,n-7,n-1,n-7,n,n-1);
        }
      }
    }
    // Paint a strip of clean asphalt over each crossing so the lane
    // markings stop at its edges. The strip uses the main wet-road shader.
    for(const {x,z} of junctions){
      const w=X.includes(x)?(x===85||x===690?5.61:7.23):3.39;
      const d=z===955?3.46:7.28;
      for(let k=0;k<=10;k++)for(let i=0;i<=1;i++){
        const v=x+w*(k*.2-1),u=z+d*(2*i-1),n=xyz.length/3;
        xyz.push(v,height(v,u)+.04,u);
        uv.push(.31+.013*k,u/24);
        if(i&&k)idx.push(n-3,n-2,n-1,n-1,n-2,n);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(idx);geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,mat);mesh.receiveShadow=true;scene.add(mesh);
  }
  function buildTown(){
    const {scenic,flushScenery,gateTex,canvasTex,glow,addObstacle,scene,amberLed,cyanLed,lanternSkin}=env;
    const cube=new THREE.BoxGeometry(1,1,1),leaf=new THREE.IcosahedronGeometry(.5,0),cone=new THREE.ConeGeometry(.5,1,7);
    for(const g of [cube,leaf,cone])g.userData.local=true;
    const ink='#1f313e',glass='#23475b',milk='#ffeecc',white='#ecebe2',iron='#455668',vermilion='#cb3d28';
    const paint=glow('#ff613a','neon',1.82);
    const mats=new Map();
    function sign(zh,en,x,y,z,w,h,yaw=pi,bg='#0b576b'){
      if(!mats.has(zh)){
        const m=glow('#ffffff','sign',1.12);m.map=gateTex(zh,en,bg,'#fff6dc');mats.set(zh,m);
      }
      scenic(mats.get(zh),x,y,z,w,h,.15,yaw);
    }
    function box(color,x,y,z,w,h,d,angle=0,cast=false,geo=cube,roll=0){
      scenic(color,x,y,z,w,h,d,angle,cast,geo,0,roll);
    }
    function solid(color,x,y,z,w,h,d,angle=0){
      box(color,x,y,z,w,h,d,angle,true);
      addObstacle(x,z,w*.5,d*.5,angle);
    }
    function wall(x,z,w,d,h,color){
      const y=height(x,z);
      solid(color,x,y+h/2-1,z,w,h+2,d);
      box(iron,x,y+h+.19,z,w+.6,.42,d+.6);
      return y;
    }
    // Crosswalks and signals on the two through boulevards. Stop bars
    // and the phase used for traffic and enforcement have a common origin.
    for(const s of signals){
      const y=height(s.x,s.z);
      for(let turn=0;turn<4;turn++){
        const a=turn*east,b=Math.sin(a),c=Math.cos(a);
        const x=s.x-7.56*c-8.24*b,z=s.z+7.56*b-8.24*c;
        for(let n=-5;n<=5;n++)box(white,s.x-8.3*b+n*c,y+.034,s.z-8.3*c-n*b,.64,.023,1.5,a);
        box(white,s.x-10.2*b-3*c,y+.033,s.z-10.2*c+3*b,5.6,.024,.34,a);
        box(iron,x,y+2.6,z,.18,5.41,.18);
        box(iron,x+2.2*c,y+5.2,z-2.2*b,4.5,.19,.18,a);
        box(ink,x+4.4*c,y+5.2,z-4.4*b,2.15,.79,.39,a);
        const lamps=[];
        for(let n=-1;n<=1;n++){
          const m=new THREE.Mesh(new THREE.SphereGeometry(.24,9,6),new THREE.MeshBasicMaterial({toneMapped:false}));
          m.position.set(x+(4.4+n*.63)*c-.18*b,y+5.2,z-(4.4+n*.63)*b-.18*c);
          scene.add(m);lamps.push(m);
        }
        phases.push({s,horizontal:!!(turn%2),lamps});
      }
    }
    for(const [i,p] of entrances.entries()){
      const y=height(p.x,p.z+17);
      for(const side of [-1,1])box(iron,p.x+side*7.7,y+2.9,p.z+17,.19,6.6,.19);
      box(iron,p.x,y+6,p.z+17,15.6,.25,.25);
      sign(['車站 ・ 山道','東大門夜市','花蓮港'][i],['STATION   /   RIDGE','DONGDAMEN','HUALIEN PORT'][i],p.x,y+6,p.z+16.76,8.3,1.98);
      sign('花蓮環線','COASTAL LOOP',p.x,y+6,p.z+17.24,8.3,1.98,0);
    }
    // Lamps, roadside trees and shoulder chevrons.
    function tree(x,z,h,pine){
      const y=height(x,z),r=random()*pi;
      box('#5b4437',x,y+.24*h,z,.07*h,.65*h,.07*h,r,true);
      if(pine)for(let j=0;j<3;j++){
        const w=(.59-.11*j)*h;
        box(['#203e38','#307452','#699754'][j],x,y+h*(.45+.21*j),z,w,h*.54,w,r,true,cone);
      }else{
        box('#376545',x,y+.76*h,z,h*.75,h*.63,h*.61,r,true,leaf);
        box('#89aa55',x+.16*h,y+.89*h,z,h*.56,h*.47,h*.63,r,true,leaf);
      }
    }
    for(let i=0;i<roads.length;i++){
      const r=roads[i];
      for(let s=24;s<r.len-6;s+=i?36:25){
        const side=Math.round(s/25)%2?1:-1, p=along(r,s,side*(r.width+1.4));
        if(junctions.some(v=>dist(p,v)<13)||query(p.x,p.z))continue;
        box(iron,p.x,p.y+3,p.z,.15,6.7,.15,p.h);
        box(iron,p.x+Math.cos(p.h)*side,p.y+6.24,p.z-Math.sin(p.h)*side,2.18,.17,.21,p.h);
        box(amberLed,p.x+1.77*Math.cos(p.h)*side,p.y+6.13,p.z-1.77*Math.sin(p.h)*side,.78,.15,.41,p.h);
      }
    }
    for(let i=3;i<pass.pts.length-3;i+=2){
      const p=pass.pts[i],b=pass.pts[i+2];
      for(const sd of [-1,1]){
        const a=along(pass,p.s,sd*6.11),c=along(pass,b.s,sd*6.11);
        const slope=-Math.atan2(c.y-a.y,dist(a,c));
        const dir=Math.atan2(c.x-a.x,c.z-a.z),len=Math.hypot(a.y-c.y,dist(a,c));
        if(a.x<64){
          scenic('#a4a8a5',(a.x+c.x)/2,(a.y+c.y)/2+.57,(a.z+c.z)/2,.19,.39,len+.19,dir,false,cube,slope);
          box(iron,a.x,a.y+.22,a.z,.17,1.13,.31,dir);
          box(amberLed,a.x,a.y+.86,a.z,.17,.16,.24,dir);
          addObstacle((a.x+c.x)/2,(a.z+c.z)/2,.12,dist(a,c)/2,dir);
        }
        const v=along(pass,p.s,(10+19*random())*sd);
        if(v.x<31&&v.z>670&&v.z<1144&&Math.hypot(v.x+254,v.z-686)>39)tree(v.x,v.z,4+random()*12,true);
      }
    }
    // Distant houses have baked tile, shaded balconies, awnings and neon
    // signs drawn in the building atlas, saving thousands of tiny meshes.
    const tiles=['#ede5cd','#8da49d','#d7ae94','#bbc2d4','#decfba','#8792a0'],signs=['滷味','早餐','水果','麻糬','米粉湯','麵店'];
    const walls=tiles.map((color,k)=>{
      const map=canvasTex(256,512,(g,w,h)=>{
        const ink=(c,x,y,a,b)=>{g.fillStyle=c;g.fillRect(x,y,a,b);};
        ink(color,0,0,w,h);
        for(let j=0;j<5;j++){
          const v=13+j*76;
          for(let i=0;i<3;i++){
            const x=17+78*i;
            ink('#263546',x,v,62,52);
            ink(random()>.77?'#fce09e':'#5b7284',x+4,v+4,23,41);
            ink(random()>.83?'#f2b65e':'#374d67',x+31,v+4,27,41);
            for(let a=0;a<6;a++)ink('#888481',x+a*10,v+35,2,19);
          }
          ink('#8e806f',0,v+51,256,5);ink('#ffffff88',0,v+51,256,2);
          ink('#2325374a',0,v+56,256,9);
        }
        ink(['#0f7166','#843033','#1a4688'][k%3],0,383,256,44);
        g.font='900 32px sans-serif';g.fillStyle='#ffeaa3';g.fillText(signs[k],71,417);
        for(let n=0;n<7;n++)ink(n%2?'#f9d986':'#183943',6+n*36,428,33,81);
        ink('#43404b',3,470,252,6);
      });
      return new THREE.MeshStandardMaterial({map,roughness:.81,emissiveMap:map,emissive:'#363230'});
    });
    const forbidden=(x,z)=>[...services,{x:50,z:795},{x:250,z:970}].some(p=>Math.abs(x-p.x)<46&&Math.abs(z-p.z)<54)
      || (x>224&&x<276&&z>881&&z<1045) || (x<91&&z<878);
    for(const x of [85,174,250,361,495,583,690])for(const side of [-1,1]){
      const a=x+side*(X.includes(x)?19:15);
      if(a>690)continue;
      for(const z of [722,743,764,785,806,827,848,893,914,935,976,997,1018]){
        if(forbidden(a,z))continue;
        if(random()<.2){ tree(a,z,5+random()*4,false);continue; }
        const k=Math.floor(random()*6),d=12,h=9+random()*19,w=14+random()*4;
        const y=height(a,z);
        solid(walls[k],a,y+h/2-.8,z,d,h+1.6,w);
        box(iron,a,y+h,z,d+.55,.38,w+.5);
        box('#949590',a,y+h+.83,z+2.6,2.6,1.78,2.5);
        box(tiles[k],a-side*6.4,y+h*.225,z,2.8,.32,w+.09,0,true);
        box(k%2?cyanLed:amberLed,a-side*7.9,y+h*.219,z,.13,.19,w);
        for(const u of [-1,1])box('#9a9893',a-side*7.26,y+h*.093,z+u*(w*.5-.6),.37,h*.26,.39);
      }
    }
    // Open service courts. The rear and sides have collision, the indicated
    // bay is accessible from the avenue. No teleport required to use it.
    for(const [i,p] of lots.entries()){
      const {x,z,w,d,type}=p,y=height(x,z);
      if(!type)continue;
      const color=['#195578','#ac3423','#0c7889','#4f3750'][i];
      const edge=i===2?-1:1;
      for(let a=-w;a<w;a+=2){
        const q=x+a+1;
        if(query(q,z)?.lot)box('#7b8185',q,height(q,z)-.125,z,2.02,.24,d*2);
      }
      for(const u of [-1,1]){
        box(cyanLed,x+u*2.56,y+.02,z,.105,.041,9.5);
        box(cyanLed,x,y+.018,z+u*4.7,5.18,.04,.09);
      }
      const back=x+edge*14;
      wall(back,z,7,34,4.5,color);
      for(const k of [-1,0,1]){
        box(glass,back-edge*3.55,y+1.83,z+k*10,.18,3.54,7);
        for(let n=-3;n<=3;n++)box(white,back-edge*3.68,y+1.9,z+k*10+n,.07,3.6,.09);
      }
      sign(p.name,['P  /  PARK','95   •   98','WASH','SERVICE'][i],x,y+5.43,z-5,8.91,2.23,pi,color);
      sign(p.name,'24 H',x,y+5.43,z-4.78,8.91,2.23,0,color);
      for(const u of [-1,1]){
        solid(iron,x+4.3*u,y+2.63,z-4.84,.22,5.58,.22);
        if(i===0)for(let b=-1;b<=1;b++)box(white,x+10*u,y+.05,z+b*4,7,.06,.11);
        if(i===1){
          solid(white,x+3.82*u,y+.79,z,1.11,1.74,1.04);
          box(vermilion,x+3.82*u,y+1.66,z,1.13,.35,1.08);
          box(ink,x+3.82*u,y+1.19,z-.54,.86,.49,.14);
        }
        if(i===2)for(let n=0;n<6;n++)box(n%2?cyanLed:'#107594',x+3.46*u,y+1.64,z-2+n*1.18,.79,3.5,.95);
        if(i===3)box('#f4b746',x+2.49*u,y+.13,z,.48,.24,6.56);
      }
      // Column, wind flags, illuminated direction boards and pump detail.
      const signX=x-edge*(w-12);
      for(const u of [-1,1]){
        const poleZ=z+u*(d-1);
        solid(iron,signX,y+2.3,poleZ,.13,4.9,.13);
        box(color,signX+u*.73,y+3.23,poleZ,1.47,2.8,.17);
        box(cyanLed,signX+u*.73,y+4.53,poleZ,1.47,.16,.2);
        if(i===1){
          const px=x+u*3.82;
          box(ink,px-u*.62,y+.91,z,.14,1.34,.27);
          box(iron,px-u*.76,y+1.39,z,.16,.35,.28);
          box(cyanLed,px,y+1.31,z-.62,.64,.09,.03);
          box(amberLed,px,y+1.11,z-.62,.44,.07,.03);
          for(let k=-1;k<=1;k++)box(k?vermilion:'#578666',px+k*.23,y+.69,z-.54,.13,.22,.08);
          for(const k of [-1,1])solid('#ffc345',px,y+.47,z+k*1.34,.15,.96,.17);
        }
      }
      sign(p.name,['P  /  PARK','95   •   98','WASH','SERVICE'][i],signX,y+4.19,z+d-1.1,6.41,1.6,pi,color);
      if(i){box(color,x,y+4.16,z,11,.65,11,0,true);box(amberLed,x,y+3.81,z,9.86,.07,9.94);}
    }
    // Hualien Station. Faceted white canopies continue over the rail tracks.
    {
      const y=height(55,783);
      wall(46,790,23,68,8,glass);
      for(let k=-3;k<=3;k++){
        for(const side of [-1,1]){
          box(white,60,y+9.91,790+k*9+side*2.24,30,.91,5.33,0,true,cube,-.006);
          box('#a1b4b5',64,y+4.54,790+k*9+side*4,.41,10.38,.41);
        }
        box('#4d8d7c',58,y+4.27,790+k*9,1.19,7.37,6.75);
        box(amberLed,59,y+6.98,790+k*9,.24,.21,6.28);
        box(milk,66,y+9.21,790+k*9,17,.7,2.76,0,true);
      }
      sign('花蓮車站','HUALIEN STATION',73,y+9.2,790,16,4,east,'#304363');
      for(const x of [20,28]){
        for(const d of [-1,1])box(iron,x+d*.8,height(x,788)+.09,788,.14,.18,145);
        for(let j=-3;j<=3;j++){
          const z=788+j*18;
          solid(white,x,height(x,z)+2.1,z,3.9,3.84,17.7);
          box(glass,x+2,height(x,z)+2.67,z,.08,1.34,15.84);
          box(vermilion,x+2.1,height(x,z)+1.13,z,.11,.69,17.59);
        }
      }
    }
    // Dongdamen stalls on both sides. The east-west alley stays open.
    for(let i=0;i<14;i++){
      const z=890+i*10;
      if(Math.abs(z-955)<13)continue;
      for(const u of [-1,1]){
        const x=250+u*11,y=height(x,z),tone=[vermilion,'#0d6659','#31408b','#e99422'][i%4];
        solid(iron,x,y+.61,z,3.91,1.21,8.58);
        box(tone,x,y+3.26,z,4.31,.37,8.91,0,true);
        for(const j of [-1,1])box('#f99f59',x,y+1.65,z+j*3.69,.12,3.34,.11);
        for(let j=-4;j<=4;j++){
          box(j%2?milk:tone,x-u*2.21,y+2.94,z+j*.97,.29,.51,.94);
          box('#f4c480',x-u,y+1.19,z+j*.74,.91,.31,.59);
        }
        box(amberLed,x-u*1.78,y+2.43,z,.23,.18,8.6);
        const n=(i+(u===1?0:3))%6;
        sign(signs[n],'東大門',x-u*1.86,y+3.99,z,5.1,1.29,-east*u,tone);
      }
      if(i%3===0)for(let j=-6;j<=6;j++){
        const x=250+j*1.7,y=height(250,z)+5.9+j*j*.018;
        box(vermilion,x,y,z,.9,.98,.91,0,false,leaf);
        box(lanternSkin,x,y-.21,z,.73,.38,.74,0,false,leaf);
        box('#44372f',x,y+.69,z,1.86,.048,.048);
      }
    }
    for(const z of [885,1033]){
      const y=height(250,z);
      for(const u of [-1,1])solid(vermilion,250+u*8.32,y+3,z,.8,6.4,.8);
      box('#225058',250,y+7,z,20,.74,1.52);
      box(amberLed,250,y+6.56,z,19,.2,1.22);
      for(const d of [-1,1])sign('東大門夜市','DONGDAMEN NIGHT MARKET',250,y+6.44,z+d*.98,11,2.75,d<0?pi:0,'#822034');
    }
    for(let i=0;i<8;i++){
      const x=-240-i*9,z=656+3*Math.sin(i),y=wall(x,z,8.4,12,4,'#cba775');
      box(i%2?'#a64938':'#5f8886',x,y+4.82,z,10.4,1.74,13.21);
      box(white,x,y+2.8,z+6,6,1.2,.32);
      box(iron,x,y+1.39,z+6.14,1.3,2.85,.24);
    }
    sign('山 嵐','RIDGE VILLAGE',-267,height(-267,666)+4,666,8,2,0,'#31594d');
    // Working quay with alternating fenders, gantry cranes and trawlers.
    const palette=['#2e637c','#cb5c36','#ebbc50','#587353'];
    for(let n=0;n<15;n++){
      const z=675+n*27;
      box('#777c80',730,1.25,z,64,2.68,27.04);
      solid(n%2?ink:'#f3bd50',761,2.91,z,.77,.63,27.15);
      if(z<828){
        const x=777+(n%2)*5;
        box('#14678a',x,.83,z,7.1,2.86,23);
        box(white,x,2.17,z,7.7,.52,23.4);
        box(vermilion,x,2.5,z,7.7,.35,23.4);
        box(white,x,4.08,z+2,6,3.1,6.9);
        box(glass,x,4.5,z+2,6.13,1.3,7.09);
        box(white,x,7.1,z+2,.16,8.7,.16);
        box(amberLed,x,11.65,z+2,.5,.42,.51);
      }else if(z>884&&z<1026){
        const x=745;
        for(let k=0;k<4;k++)for(let l=0;l<1+(k%3);l++){
          const b=x-k*4.24;
          solid(palette[(n+k+l)%4],b,4.21+l*3.2,z,3.96,3.19,17.49);
          for(let r=-8;r<=8;r++)box(iron,b-1.99,4.22+l*3.2,z+r,.11,3,.07);
        }
        if(n%2){
          for(const u of [-1,1])solid('#ebad29',753,15.7,z+u*8,3.01,29.5,2);
          box('#f6b636',769,30.55,z,58,3,3);
          box(iron,783,25,z,.16,10,.16);
          box('#cf4837',783,19,z,2.4,1.2,12);
          box('#bbd5e4',747,33.1,z,8.49,3.75,5.74);
        }
      }
    }
    for(const z of [700,1040]){
      const y=height(672,z);
      sign(z===700?'漁船碼頭':'花蓮港',z===700?'FISHING WHARF':'PORT OF HUALIEN',672,y+5.98,z,10.2,2.55,-east,'#155373');
      for(const u of [-1,1])box(iron,672,y+2.77,z+u*9,.36,7.11,.36);
      box(iron,672.3,y+5.9,z,.35,.42,18.4);
    }
    // Concrete sidewalks, grated driveways and shop-front curbs. Match the
    // changing elevation on Port Road; avoid blocking either end of a bay.
    for(const r of roads.slice(1)){
      const isMain=r.width>4;
      for(let step=2;step<r.len-2;step+=4){
        for(const u of [-1,1]){
          const onRight=u===1,front=along(r,step,u*(r.width+1.31));
          const {x,z,h,y}=front;
          if(z<638||junctions.some(j=>dist(j,front)<11.6)||query(x,z))continue;
          const edge=along(r,step,u*(r.width+.13));
          const grad=(height(x+1,z)-height(x-1,z))/2;
          const pitch=-Math.atan(grad*Math.sin(h)),roll=Math.atan(grad*Math.cos(h));
          scenic(isMain?'#9b9a91':'#88877d',x,y-.087,z,2.49,.225,3.94,h,false,cube,pitch,roll);
          scenic(step%36<20?'#ad473e':'#c9b6a0',edge.x,edge.y-.055,edge.z,.24,.152,4.02,h,false,cube,pitch,roll);
          if(step%32===2 && isMain && z>668 && x>52&&x<707 && Math.abs(x-250)>18){
            const t=along(r,step,u*(r.width+1.93));
            tree(t.x,t.z,3.6+random()*1.8,false);
          }
          if(!onRight || !isMain || step%48!==2)continue;
          box('#616976',x,y+.34,z,.54,.86,.9,h);
          box('#808a89',x,y+.88,z,.62,.32,.98,h);
          box('#353741',x,y+.89,z,.64,.11,.63,h);
        }
      }
    }
    // The southern boulevard has a planted promenade and a cycle lane
    // along the car-free side, not an unbroken strip of empty terrain.
    for(let x=84;x<690;x+=7){
      const y=height(x,1050),slope=Math.atan2(height(x+1,1050)-height(x-1,1050),2);
      box('#577d6f',x,y-.049,1051,7.07,.13,3.72,0,false,cube,slope);
      box('#f5d88a',x,y+.029,1052.64,6.93,.028,.14,0,false,cube,slope);
      box('#496848',x,y+.19,1056,6.7,.63,1.8,0,true,cube,slope);
      if(x%14===0)tree(x,1059+random()*9,5+random()*8,false);
      if(x%35===0){
        box(iron,x,y+1.88,1053.93,.14,4.24,.14);
        box(amberLed,x,y+4.08,1053.93,.65,.82,.65,0,false,leaf);
      }
      if(x%49===0){
        box(iron,x,y+1.72,1058,.11,3.6,.11);
        box(paint,x+.67,y+2.66,1058,1.31,1.53,.14);
      }
    }
    // A low waterfront breakwater, mooring bollards and stacked fish bins.
    for(let i=0;i<33;i++){
      const z=669+12*i;
      box('#46444c',757,2.9,z,.39,.66,.39);
      box('#242830',757,3.18,z,.66,.21,.66);
      if(z<821 && Math.abs(z-700)>15){
        const x=724+random()*19;
        for(let j=0;j<3;j++){
          const zz=z+j*1.22;
          box(['#72bacc','#b2aca2','#477899'][j],x,3.03,zz,2.04,.93,1.22);
          box(white,x,3.51,zz,2.18,.12,1.23);
        }
        addObstacle(x,z+1.2,1.01,1.88,0);
      }
      if(i%5===0){
        box(iron,758,6.6,z,.18,8.74,.18);
        box(white,758,9.8,z,.25,2.62,.25);
        box(amberLed,758,11.1,z,.51,.43,.51);
      }
    }
    // Day or night, give the market some depth beyond the open booths.
    for(let i=0;i<9;i++){
      const z=890+i*16.05;
      if(Math.abs(z-955)<14)continue;
      for(const u of [-1,1]){
        const x=250+u*26,y=height(x,z),h=10+random()*10;
        solid(walls[(i+1)%6],x,y+h/2-.24,z,16,h+.5,15.7);
        box('#80909a',x,y+h+.38,z,17,.57,16.3);
        box(i%2?amberLed:cyanLed,x-u*8.5,y+h,z,.39,.28,16.6);
        box(iron,250+u*8.96,y+.48,z,.56,.94,.56);
        for(let n=0;n<3;n++){
          const cx=250+u*(11.23+n*.43),cz=z-2+n*1.62;
          box(n%2?'#8d4434':'#478ca6',cx,y+1.36,cz,.54,.74,.51);
          box('#e0a879',cx,y+1.97,cz,.43,.45,.43,0,false,leaf);
          box('#292229',cx,y+2.14,cz,.46,.23,.43,0,false,leaf);
          box('#fff9d4',cx-u*.67,y+1.49,cz,.28,.25,.26);
        }
      }
    }
    // Irregular mountain outcrops stay clear of the swept road corridor.
    for(let j=0;j<360;j++){
      const lateral=(j%2?-1:1)*(9+random()*37),v=along(pass,random()*pass.len,lateral);
      if(v.x>-28||v.z<668||v.z>1144||Math.hypot(v.x+254,v.z-686)<48 || query(v.x,v.z))continue;
      const a=1+random()*5;
      box(['#636b5c','#597448','#494e4d','#4d654a'][j%4],v.x,v.y-.26,v.z,a,a*(.52+random()),a*.96,j,false,leaf);
    }
    // Two stepped arched gate frames at the edges of the night market.
    for(const z of [885,1033])for(const u of [-1,1]){
      const y=height(250,z);
      box(vermilion,250+u*6.19,y+5.42,z,5.1,.49,.86);
      box('#386359',250+u*9.22,y+7.64,z,4.39,.55,2.08,0,true,cube,u*.26);
      box('#eab059',250+u*10.97,y+8.14,z,.62,.38,2.2);
      box(white,250+u*7.33,y+3.85,z,.052,2.81,.052);
      box(paint,250+u*7.33,y+3.98,z,1.12,1.62,1.12,0,false,leaf);
    }
    flushScenery();
  }
  // Buses, tipper trucks and bicycles are assembled once into vertex-coloured
  // meshes. Only their wheels and lamps need separate animation.
  function coach(kind,color){
    const root=new THREE.Group(),pieces=[],wheels=[];
    const bike=kind==='bike',truck=kind==='truck';
    const steel='#4e5963',glass='#213f58',rubber='#15212c',white='#efe4d2';
    const small=new THREE.BoxGeometry(1,1,1).toNonIndexed();
    const orb=new THREE.IcosahedronGeometry(.5,1);
    function part(tint,x,y,z,w,h,d,a=0,geo=small){
      const g=geo.clone().scale(w,h,d).rotateX(a).translate(x,y,z);
      const c=new THREE.Color(tint),attr=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
      for(let j=0;j<attr.count;j++)attr.setXYZ(j,c.r,c.g,c.b);
      g.setAttribute('color',attr);pieces.push(g);
    }
    if(bike){
      part(color,0,.58,-.14,.056,.056,.94,-.57);
      part(color,0,.56,.18,.056,.056,.87,.48);
      part(steel,0,.89,-.04,.07,.055,.67);
      part(steel,0,.69,.48,.061,.8,.059,-.23);
      part(steel,0,1.04,.41,.56,.039,.041);
      part(rubber,0,.86,-.22,.18,.073,.31);
      part('#193348',0,1,-.14,.31,.21,.33);
      part(color,0,1.32,-.06,.36,.52,.26,.37);
      part('#b47b59',0,1.66,.065,.25,.31,.28,0,orb);
      part(white,0,1.79,.073,.32,.2,.39,0,orb);
      for(const s of [-1,1]){
        part(color,.19*s,1.26,.21,.093,.10,.59,.78);
        part('#363b4f',.094*s,.77,.043,.13,.43,.15,-.59);
        part('#ad6b55',.095*s,.41,.101,.083,.43,.131,.3);
      }
    }else if(truck){
      part(steel,0,.72,0,2.17,.59,7);
      part(color,0,1.69,2.59,2.41,2.17,2.03);
      part(glass,0,2.11,2.74,2.47,.89,1.87);
      part(steel,0,1.89,-.97,2.59,1.72,5.29);
      part('#796853',0,2.74,-.97,2.35,.47,5.08);
      for(let n=0;n<6;n++)part('#aaa190',0,1.95,.99-.82*n,2.74,1.59,.12);
      part('#f7c147',0,1.31,-3.66,2.16,.18,.071);
      part(rubber,0,1.21,3.62,1.67,.56,.2);
    }else{
      part(color,0,1.9,0,2.49,2.84,9.49);
      part(white,0,3.32,0,2.52,.23,9.48);
      part(white,0,3.52,-1.02,1.9,.28,3.38);
      part(glass,0,2.32,0,2.54,1.37,9.53);
      part(steel,0,2.99,0,2.54,.39,9.58);
      part('#f7c147',0,1.37,0,2.59,.21,9.51);
      for(let k=-4;k<5;k++)part(rubber,0,2.37,k,2.61,1.36,.09);
      part(steel,-1.27,1.75,2.7,.06,2.4,1.51);
      for(const k of [2.3,3.05])part(glass,-1.31,1.76,k,.03,2.17,.538);
    }
    const g=env.mergeGeometries(pieces);
    for(const p of pieces)p.dispose();small.dispose();orb.dispose();
    const body=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55}));
    body.castShadow=true;root.add(body);
    const r=bike?.34:.51,toe=bike?[.58,-.58]:truck?[2.34,-1.43,-2.71]:[3.19,-2.97];
    const tyre=new THREE.MeshStandardMaterial({color:rubber});
    const geo=bike?new THREE.TorusGeometry(r,.029,6,24).rotateY(pi/2):new THREE.CylinderGeometry(r,r,2.55,16).rotateZ(pi/2);
    for(const z of toe){
      const spin=new THREE.Mesh(geo,tyre);spin.position.set(0,r,z);root.add(spin);wheels.push({spin});
    }
    return {root,wheels};
  }
  function carModel(kind,color){
    const obj=kind==='scooter'?env.buildScooter('#d2dcd8',color,'#ffc333'):
      kind==='car'?env.buildCar(color,{sedan:true,caliper:0x333333}):coach(kind,color);
    const [w,l]=({bike:[.35,.94],scooter:[.41,.91],bus:[1.28,4.81],truck:[1.34,3.74],car:[.98,2.21]})[kind];
    const lamps=[];
    for(const u of [-1,1]){
      const off=new THREE.MeshBasicMaterial({color:'#ff9400',toneMapped:false});
      const lamp=new THREE.Mesh(new THREE.BoxGeometry(w*.31,.14,.062),off);
      lamp.position.set(w*.81*u,.84,-l);obj.root.add(lamp);
      lamps.push(lamp);
      const front=lamp.clone();front.position.z=l;obj.root.add(front);lamps.push(front);
    }
    const tail=new THREE.Mesh(new THREE.BoxGeometry(w*1.33,.085,.062),new THREE.MeshBasicMaterial({color:'#a40316',toneMapped:false}));
    tail.position.set(0,.71,-l);obj.root.add(tail);
    obj.root.visible=false;env.scene.add(obj.root);
    return {...obj,lamps,tail,w,l};
  }
  function pose(t,dt){
    const {root,wheels,lamps,tail}=t.obj;
    root.position.set(t.x,t.y+.041,t.z);
    const dx=Math.sin(t.h),dz=Math.cos(t.h);
    const tilt=-Math.atan2(height(t.x+dx,t.z+dz)-height(t.x-dx,t.z-dz),2);
    const roll=Math.atan2(height(t.x+dz,t.z-dx)-height(t.x-dz,t.z+dx),2);
    root.rotation.set(tilt,t.h,roll,'YXZ');
    for(const w of wheels)w.spin.rotation.x+=dt*t.speed/(t.kind==='bus'||t.kind==='truck'?.51:.34);
    lamps.forEach((m,i)=>m.visible=sim%1<.48 && (i<2?t.turn>0:t.turn<0));
    tail.material.color.setRGB(t.braking?4.1:.55,.028,.004);
  }
  // Rectangular itineraries use tangent arcs for each turn. s is always
  // distance, even through a turn, so cycle and coach speeds stay believable.
  function circuit(xa,za,xb,zb,clockwise){
    const pts=[];
    const corners=[[xa,za],[xb,za],[xb,zb],[xa,zb]];
    const r=9.2;
    for(let i=0;i<4;i++){
      const [x,z]=corners[i],cx=x+(i===0||i===3?r:-r),cz=z+(i<2?r:-r);
      for(let k=0;k<=10;k++){
        const a=pi+(i+k/10)*east;
        pts.push(new THREE.Vector3(cx+r*Math.cos(a),0,cz+r*Math.sin(a)));
      }
    }
    if(!clockwise)pts.reverse();
    const path=new THREE.CurvePath();
    pts.forEach((p,i)=>path.add(new THREE.LineCurve3(p,pts[(i+1)%pts.length])));
    const len=path.getLength();
    return {len,pts:path.getSpacedPoints(Math.ceil(len/.86))};
  }
  const fleet=[];
  function traffic(){
    const loops=[circuit(85,700,495,870,true),circuit(250,700,690,1040,false),circuit(85,870,690,1040,true),circuit(250,700,495,1040,true)];
    const paint=['#da7e33','#ae252b','#e8b630','#f7f5ea','#0f8992','#577f9a'];
    for(let k=0;k<21;k++){
      const kind=['bus','truck','car','car','bike','scooter','car','scooter','bike','car'][k%10];
      const path=loops[k%4],obj=carModel(kind,paint[k%6]);
      const t={kind,obj,path,s:(k*.38271+.032)%1*path.len,turn:0,pass:0,speed:0,parked:false,
        cruise:({bus:9,truck:9.2,bike:4.6,scooter:11.4,car:15})[kind]+random()*1.97,
        lane:kind==='bike'?4.6:3.38,nudge:0,hit:0,nextStop:9+random()*31,wait:0};
      Object.assign(t,along(path,t.s,t.lane));
      fleet.push(t);actors.push(t);
    }
  }
  function advance(t,dt){
    const {path,cruise}=t;
    const v=along(path,(t.s+14)%path.len,0);
    const bend=Math.sin(v.h-t.h),dx=Math.sin(t.h),dz=Math.cos(t.h);
    let target=Math.abs(bend)>.09?Math.min(6.8,cruise):cruise;
    t.nudge=Math.max(0,t.nudge-dt);
    t.nextStop-=dt;
    if(t.nextStop<0 && !t.wait && (t.kind==='car'||t.kind==='bus')){
      const shoulder=query(t.x,t.z);
      if(shoulder?.width>7&&!junctions.some(q=>dist(t,q)<34))t.wait=6+random()*4;
    }
    t.pass=Math.max(0,t.pass-dt);
    let blocked=false,pass=false,free=true;
    for(const other of [env.car,...actors,...hazards]){
      if(other===t || Math.abs(t.x-other.x)>43 || Math.abs(t.z-other.z)>43)continue;
      const x=other.x-t.x,z=other.z-t.z;
      const lead=x*dx+z*dz,side=-x*dz+z*dx;
      if(lead> -8 && lead<27 && side<-.45 && side> -4.9)free=false;
      if(lead<=0 || lead>40 || Math.abs(side)>1.69)continue;
      // Resolve simultaneous stops by a stable tie-breaker.
      if(other.path && Math.abs(Math.cos(t.h-other.h))<.2 && lead<6 && other.speed<.12 && t.speed<.12 && t.obj.root.id<other.obj.root.id)continue;
      const gap=lead-t.obj.l-(other.obj?.l||2.31);
      if(other.speed<cruise-2.1&&gap<23&&t.lane>2.5&&t.kind!=='bike')pass=true;
      if(gap<2+t.speed*.47)blocked=true;
      target=Math.min(target,Math.max(0,other.speed+(gap-6)*.7));
    }
    if(free&&pass&&!t.wait&&Math.abs(bend)<.08&&query(t.x,t.z)?.width>6.8)t.pass=4;
    for(const s of signals){
      const x=s.x-t.x,z=s.z-t.z,forward=x*dx+z*dz,gap=forward-10.6-t.obj.l;
      if(Math.abs(-x*dz+z*dx)<7.5&&gap>-.65&&gap<39&&phase(s,Math.abs(dx)>.707)>=10)target=Math.min(target,Math.sqrt(7.4*Math.max(0,gap)));
    }
    if(t.wait>0){
      t.wait-=dt;
      target=Math.min(3,Math.max(0,3*(t.wait-4.5)));
      if(t.wait<=0){t.nextStop=36+random()*21;t.wait=0;}
    }
    const dest=t.kind==='bike'?4.58:t.wait?5.03:t.pass?1.24:3.4;
    t.turn=Math.abs(bend)>.13?-Math.sign(bend):Math.abs(dest-t.lane)>.24?Math.sign(dest-t.lane):0;
    t.lane+=clamp(dest-t.lane,-dt*1.29,dt*1.29);
    if(t.nudge||blocked)target=0;
    t.braking=target<t.speed-.43;
    t.speed+=clamp(target-t.speed,-dt*8.5,dt*2.45);
    t.parked=t.speed<.08&&t.wait>0;
    t.s=(t.s+t.speed*dt)%path.len;
    Object.assign(t,along(path,t.s,t.lane));
    t.obj.root.visible=dist(t,env.car)<178;
    if(t.obj.root.visible)pose(t,dt);
  }
  const hazards=[];
  let nextEvent=0;
  function incidents(){
    for(const kind of ['落石','施工','事故']){
      const root=new THREE.Group(),pieces=[];
      function chunk(color,x,y,z,w,h,d,geo=new THREE.BoxGeometry()){
        const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color}));
        m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;
        root.add(m);pieces.push(m);
      }
      if(kind==='落石'){
        for(let j=0;j<8;j++){
          const a=.39+random()*.69;
          chunk(j%2?'#676564':'#918878',random()*1.73-.85,a*.4,j*.68-2.5,a,a*.88,a*1.2,new THREE.DodecahedronGeometry(1));
        }
      }else{
        if(kind==='事故'){
          const car=env.buildCar('#c24029',{sedan:true});
          car.root.rotation.y=.27;root.add(car.root);
          chunk('#cc2e15',0,1.51,0,.94,.24,.45);
        }else{
          for(const s of [-1,1]){
            chunk('#a6570c',s*1.36,.56,0,.19,1.26,.22);
            for(let j=0;j<7;j++)chunk(j%2?'#24242a':'#ffd02e',-1.33+j*.44,1.18,s*.74,.445,.51,.18);
          }
          chunk('#655e56',0,.43,0,3,.82,1.5);
        }
        for(const s of [-1,1])for(let n=0;n<4;n++){
          chunk('#ef5832',s*(1.63-n*.25),.43,-2-n*1.73,1,1,1,new THREE.ConeGeometry(.27,.94,8));
          chunk('#fffdf4',s*(1.63-n*.25),.46,-2-n*1.73,.28,.21,.28);
        }
      }
      env.scene.add(root);root.visible=false;
      hazards.push({kind,root,x:0,z:0,speed:0,hd:kind==='施工'?1.12:2.77});
    }
    relocate();
  }
  function relocate(){
    nextEvent=sim+72+Math.random()*42;
    const sites=[along(pass,140+Math.random()*(pass.len-255),3.5),
      {x:113+Math.random()*51,z:873.6,h:east},
      {x:515+Math.random()*54,z:696.5,h:-east}];
    for(const [i,t] of hazards.entries()){
      if(t.x&&dist(t,env.car)<185||dist(sites[i],env.car)<153)continue;
      const q=sites[i];Object.assign(t,q,{y:height(q.x,q.z),said:false});
      t.root.position.set(t.x,t.y,t.z);
      t.root.rotation.set(0,t.h,Math.atan2(height(t.x+1,t.z)-height(t.x-1,t.z),2)*Math.cos(t.h),'YXZ');
    }
  }
  function collision(){
    const {car,contact}=env;
    if(car.z<621)return;
    for(const t of activeRace?[rival]:actors){
      if(!t.obj.root.visible || Math.abs(t.x-car.x)>8 || Math.abs(t.z-car.z)>8)continue;
      contact(t.x,t.z,Math.cos(t.h),Math.sin(t.h),t.obj.w,t.obj.l,t);
    }
    for(const t of hazards)if(t.root.visible&&dist(t,car)<8)contact(t.x,t.z,Math.cos(t.h),Math.sin(t.h),1.58,t.hd,null);
  }
  // A district route is a chain of edges between real junctions. Driving
  // past a turn selects a new route instead of pointing across buildings.
  const nodes=[];
  const node=p=>{const n={...p,links:[]};nodes.push(n);return n;};
  function connect(a,b){
    const d=dist(a,b);a.links.push({b,d});b.links.push({b:a,d});
  }
  function graph(){
    for(const q of [...junctions,...entrances])node(q);
    for(const r of roads.slice(1)){
      const a=r.pts[0],b=r.pts.at(-1);
      const list=nodes.filter(p=>Math.abs(dist(a,p)+dist(p,b)-r.len)<.02 || dist(a,p)<7).sort((p,q)=>dist(a,p)-dist(a,q));
      for(let k=1;k<list.length;k++)connect(list[k-1],list[k]);
    }
    let p=nodes.find(q=>q.x===85&&q.z===700);
    for(let i=4;i<pass.pts.length-1;i+=4){const a=node(pass.pts[i]);connect(p,a);p=a;}
    connect(p,nodes.find(q=>q.x===85&&q.z===1040));
    for(const p of services){
      const x=X.reduce((q,v)=>Math.abs(v-p.x)<Math.abs(q-p.x)?v:q);
      const b=node({x,z:p.z});
      for(const a of nodes.filter(a=>a.x===x&&a!==b&&Math.abs(a.z-b.z)<170))connect(a,b);
      connect(b,node(p));
    }
    for(const l of landmarks){
      if(l.type==='hills')continue;
      const p=node(l);
      const xx=l.type==='station'?85:l.type==='market'?250:0;
      if(xx){for(const q of nodes.filter(q=>q.x===xx&&Math.abs(q.z-p.z)<165))connect(p,q);}
      else connect(p,nodes.find(q=>q.x===690&&Math.abs(q.z-p.z)<6));
    }
  }
  let target=null,guide=[],reroute=0,lastSafe=null;
  function plan(){
    guide=[];if(!target)return;
    const nearest=p=>nodes.reduce((a,b)=>dist(a,p)<dist(b,p)?a:b);
    let q=nearest(env.car),goal=nearest(target);
    const cost=new Map([[q,0]]),prev=new Map(),todo=new Set([q]);
    while(todo.size){
      let p;
      for(const t of todo)if(!p||cost.get(t)<cost.get(p))p=t;
      todo.delete(p);
      if(p===goal)break;
      for(const {b,d} of p.links)if(!cost.has(b)||cost.get(p)+d<cost.get(b)){
        cost.set(b,cost.get(p)+d);prev.set(b,p);todo.add(b);
      }
    }
    for(let t=goal;t;t=prev.get(t))guide.unshift(t);
    while(guide.length>1&&dist(guide[1],env.car)<dist(guide[1],guide[0])+1&&Math.abs((guide[1].x-guide[0].x)*(env.car.z-guide[0].z)-(guide[1].z-guide[0].z)*(env.car.x-guide[0].x))<10*dist(guide[1],guide[0]))guide.shift();
    guide.push(target);
  }
  function line(g,path,px,pz,color,size){
    g.strokeStyle=color;g.lineWidth=size;g.lineJoin='round';g.lineCap='round';
    g.beginPath();
    for(const p of path)g.lineTo(px(p.x),pz(p.z));
    g.stroke();
  }
  function dot(g,x,y,r,color){
    g.fillStyle=color;g.strokeStyle='#092044';g.lineWidth=1.9;g.beginPath();g.arc(x,y,r,0,pi*2);g.fill();g.stroke();
  }
  function drawRoads(g,px,pz){
    for(const r of roads)line(g,r.pts,px,pz,'#10182c',r.width+4);
    for(const r of roads)line(g,r.pts,px,pz,r===pass?'#a7d1ba':r.width<4?'#8495a4':'#e5e9ee',r.width+.4);
  }
  function mini(g){
    if(!env||env.car.z<310 || env.trip.active)return;
    const p=x=>(x+1400)*env.MAPS;
    if(guide.length)line(g,[env.car,...guide],p,p,'#ffc837',4.45);
    if(activeRace){
      line(g,activeRace.course.pts.slice(activeRace.index),p,p,'#ff812b',5.2);
      if(activeRace.id!=='hill')dot(g,p(rival.x),p(rival.z),6.1,'#11eed5');
    }else{
      for(const t of actors)if(t.obj.root.visible)dot(g,p(t.x),p(t.z),3.28,'#ffd084');
      for(const t of hazards)dot(g,p(t.x),p(t.z),5,'#ff394a');
      for(const t of services)dot(g,p(t.x),p(t.z),6,'#50f1de');
    }
    if(target)dot(g,p(target.x),p(target.z),7,'#ffcc36');
  }
  // On the closed courses checkpoints follow the road centreline. The
  // opponent accelerates and brakes in anticipation of the next corner.
  const hill=pass.pts.reduce((a,b)=>a.x<b.x?a:b).s;
  const courses=[
    {id:'port',name:'臨港對決',desc:'直線加速賽，搶在藍車前衝線。',len:555,speed:41},
    {id:'chase',name:'山霧追逐',desc:'沿山道追過領先 26 公尺的藍車。',len:hill-22,speed:24},
    {id:'hill',name:'霧林下坡',desc:'從山頂一路下坡，27 秒內完賽拿三星。',len:hill-22,speed:0}
  ];
  for(const c of courses){
    const count=Math.ceil(c.len/23.2);
    c.pts=Array.from({length:count+1},(_,k)=>{
      const s=c.len*k/count;
      if(c.id==='port')return {x:105+s,z:1040,y:height(105+s,1040),h:east,s};
      const p=along(pass,c.id==='hill'?hill-s:22+s);
      if(c.id==='hill')p.h+=pi;
      return {...p,s};
    });
  }
  let rival,gates,beacon;
  function raceAssets(){
    const obj=carModel('car','#00aecc');
    rival={obj,kind:'car',speed:0,turn:0,braking:false};
    gates=new THREE.Group();
    const ring=new THREE.MeshBasicMaterial({color:'#ffb330',toneMapped:false});
    const light=new THREE.MeshBasicMaterial({color:'#66ffeb',toneMapped:false});
    for(const u of [-1,1]){
      const p=new THREE.Mesh(new THREE.BoxGeometry(.23,4.31,.35),ring);
      p.position.set(u*5.45,2,0);gates.add(p);
      const tip=new THREE.Mesh(new THREE.BoxGeometry(1.58,.23,.43),ring);
      tip.position.set(u*4.78,4.02,0);gates.add(tip);
    }
    beacon=new THREE.Mesh(new THREE.BoxGeometry(8.1,.12,.32),light);
    beacon.position.y=4.02;gates.add(beacon);gates.visible=false;
    env.scene.add(gates);
  }
  function coursePoint(c,s,side){
    const f=clamp(s/c.len,0,1)*(c.pts.length-1),k=Math.min(c.pts.length-2,f|0),a=c.pts[k],b=c.pts[k+1];
    if(c.id!=='port'){
      const p=along(pass,c.id==='hill'?hill-s:22+s,c.id==='hill'?-side:side);
      if(c.id==='hill')p.h+=pi;
      return p;
    }
    const x=lerp(a.x,b.x,f-k),z=1040+side;
    return {x,z,y:height(x,z),h:east};
  }
  function mark(){
    const {course,index}=activeRace;
    const p=course.pts[index];
    gates.position.set(p.x,p.y,p.z);
    gates.rotation.set(0,p.h,Math.atan2(height(p.x+1,p.z)-height(p.x-1,p.z),2)*Math.cos(p.h),'YXZ');
    beacon.visible=index===course.pts.length-1;
    gates.visible=true;
  }
  function startRace(course){
    stop();
    mode=true;
    activeRace={id:course.id,course,index:1,time:0,penalty:0,impacts:env.motion.impacts,done:false};
    env.depart(coursePoint(course,0,2.25));
    Object.assign(rival,{s:course.id==='chase'?26:0,speed:0,nudge:0,hit:0},coursePoint(course,course.id==='chase'?26:0,-2.43));
    rival.obj.root.visible=course.id!=='hill';pose(rival,0);mark();
    for(const t of fleet)t.obj.root.visible=false;
    for(const t of hazards)t.root.visible=false;
    env.toast(course.name,'踩油門起跑　·　沿橘門前進');
  }
  function stop(){
    target=null;guide=[];
    if(activeRace){
      activeRace=null;lastSafe=null;
      rival.obj.root.visible=false;gates.visible=false;
      for(const t of fleet)if(dist(t,env.car)<13)t.s=(t.s+28)%t.path.len;
    }
    mode=false;
    if(env&&blending)env.restoreTime();
    // Returning to the title or a scheduled trip hides district traffic.
    for(const t of fleet)t.obj.root.visible=false;
    for(const t of hazards)t.root.visible=false;
    $('districtHUD').hidden=true;
  }
  function finish(){
    const r=activeRace,c=r.course;
    const time=r.time+r.penalty,clean=r.impacts===env.motion.impacts&&r.penalty===0;
    // For a win on the road, penalties can still lower the podium score.
    const stars=c.id==='hill'?time<=27?3:time<=39?2:1:r.rivalTime?(time-r.rivalTime<=5?2:1):r.penalty?2:3;
    const record=store.get('duels',{})||{};
    record[c.id]={time:Math.min(record[c.id]?.time||Infinity,time),stars:Math.max(record[c.id]?.stars||0,stars)};
    store.set('duels',record);
    const bonus=window.driverCareer?.reward({id:'ai-'+r.id,label:c.name,stars,clean})||'';
    const result='★'.repeat(stars)+'　'+c.name+'　'+time.toFixed(2)+' 秒　'+(c.id==='hill'?'目標 27 秒':!r.rivalTime?'率先過線':'對手 '+r.rivalTime.toFixed(2)+' 秒')+'　罰時 '+r.penalty+' 秒';
    stop();mode=true;
    open(result+bonus);
  }
  function raceTick(dt){
    const r=activeRace,c=r.course;
    if(!r.time&&env.car.speed<.16){hud(c.name+'　0.0 秒','踩油門起跑　·　沿橘門前進');return;}
    r.time+=dt;
    if(c.id!=='hill'&&!r.rivalTime){
      const a=coursePoint(c,rival.s,-2.43),b=coursePoint(c,rival.s+22,-2.43);
      const turn=Math.abs(Math.atan2(Math.sin(b.h-a.h),Math.cos(b.h-a.h)));
      const desired=lerp(c.speed,11,smoothstep(.064,.53,turn));
      rival.braking=rival.speed>desired;rival.nudge=Math.max(0,rival.nudge-dt);
      rival.speed+=clamp((rival.nudge?5:desired)-rival.speed,-dt*11.8,dt*(c.id==='port'?7.1:6.9));
      rival.s+=dt*rival.speed;
      Object.assign(rival,coursePoint(c,rival.s,-2.43));
      pose(rival,dt);
      if(rival.s>=c.len){r.rivalTime=r.time;rival.obj.root.visible=false;}
    }
    const p=c.pts[r.index],a=c.pts[r.index-1];
    const d=dist(env.car,p);
    const along=(env.car.x-p.x)*Math.sin(p.h)+(env.car.z-p.z)*Math.cos(p.h);
    if(d<8.5 && along>=-.5){
      if(++r.index===c.pts.length){finish();return;}
      mark();
    }
    const lead=c.id==='hill'?'目標 27 秒':r.rivalTime?'對手已完賽':(rival.s>p.s-d?'落後 ':'領先 ')+Math.round(Math.abs(rival.s-p.s+d))+' m';
    const dir=Math.sin(p.h-a.h),hint=d>35?'按 R 回上道門':Math.abs(dir)<.09?'直行':dir>0?'左轉':'右轉';
    hud(c.name+'　'+(r.time+r.penalty).toFixed(1)+' 秒',hint+' '+Math.round(d)+' m　'+lead);
  }
  function reset(){
    if(!mode||env.trip.active)return false;
    if(activeRace){
      const r=activeRace;r.penalty+=4;
      env.place(coursePoint(r.course,r.course.pts[r.index-1].s,2.18));
      env.toast('回到上一道門','罰時 ＋4 秒');
      return true;
    }
    if(!lastSafe)return false;
    env.place(lastSafe);return true;
  }
  function penalty(n){
    if(activeRace){activeRace.penalty+=n;env.toast('比賽罰時 ＋'+n+' 秒');}
  }
  // The day clock is local to free exploration. A manual time or weather
  // selection always wins and original trip conditions are restored on exit.
  let dynamic=store.get('dayCycle',true)!==false,stage=0,blending=false;
  function local(x,z){
    if(!mode)return null;
    return {rain:smoothstep(365,695,x)*(.57+.4*Math.sin(z*.009+sim*.058)),
      fog:smoothstep(115,-311,x)*(.86+.14*Math.cos(sim*.036))};
  }
  function tickClock(dt){
    if(!mode||!dynamic)return;
    weatherClock=(weatherClock+dt/112)%4;
    const a=(stage+Math.floor(weatherClock))%4;
    env.blendTime(a,(a+1)%4,weatherClock%1);blending=true;
  }
  function syncClock(i){
    stage=i;weatherClock=0;blending=false;
  }
  let before,selected='station',activeTab='city';
  function hud(title,sub){
    $('districtHUD').hidden=false;
    if($('districtNow').textContent!==title)$('districtNow').textContent=title;
    if($('districtCue').textContent!==sub)$('districtCue').textContent=sub;
  }
  const places=[...landmarks,...services];
  function paint(){
    const ctx=$('districtMap').getContext('2d'),px=x=>x+450,pz=z=>z-517;
    const sea=ctx.createLinearGradient(0,0,1280,0);
    sea.addColorStop(0,'#22483f');sea.addColorStop(.43,'#192b39');sea.addColorStop(.936,'#203040');
    sea.addColorStop(.945,'#0c5070');sea.addColorStop(1,'#0d577c');
    ctx.fillStyle=sea;ctx.fillRect(0,0,1280,640);
    ctx.strokeStyle='#c6e2fd14';ctx.lineWidth=1;
    for(let i=0;i<=1280;i+=64){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,640);ctx.moveTo(0,i);ctx.lineTo(1280,i);ctx.stroke();}
    const loop=[];
    for(let i=0;i<370;i++)loop.push({x:rx[i],z:rz[i]});
    line(ctx,loop,px,pz,'#edbe63',9);
    drawRoads(ctx,px,pz);
    ctx.font='900 30px sans-serif';ctx.textBaseline='middle';ctx.fillStyle='#ffd685';ctx.fillText('↖ 花蓮環線',318,89);
    if(activeTab==='races'){
      const pts=courses.find(c=>c.id===selected).pts;
      line(ctx,pts,px,pz,'#ff973c',14);
      for(const [t,text] of [[pts[0],'起點'],[pts.at(-1),'終點']]){
        dot(ctx,px(t.x),pz(t.z),16,'#ffbc6b');ctx.fillStyle='#fff';ctx.fillText(text,px(t.x)-22,pz(t.z)+47);
      }
    }else{
      for(const l of places){
        const active=selected===l.type;
        const x=px(l.x),y=pz(l.z),spot=l.type==='wash'?x-106:x;
        dot(ctx,x,y,active?22:13,active?'#fc9639':'#7bffe2');
        ctx.fillStyle=active?'#ffca91':'#e6ffff';ctx.strokeStyle='#10152a';ctx.lineWidth=8;
        const name=l.name.replace('站前','').replace('海風','').replace('湛藍','').replace('港灣','');
        ctx.strokeText(name,spot+22,y-23);ctx.fillText(name,spot+22,y-23);
      }
      for(const p of hazards)dot(ctx,px(p.x),pz(p.z),9,'#ff6255');
    }
    if(before!=='title')dot(ctx,px(env.car.x),pz(env.car.z),12,'#f9f6ff');
  }
  function pick(id){
    selected=id;
    for(const b of $('districtPlaces').children)b.setAttribute('aria-pressed',String(b.dataset.destination===id));
    const race=courses.find(c=>c.id===id),p=places.find(p=>p.type===id);
    $('districtStart').textContent=race?'開始挑戰':'前往'+p.name;
    $('districtNavigate').hidden=!!race||before==='title'||!!activeRace||!query(env.car.x,env.car.z);
    $('districtHint').textContent=race?race.desc+'　重置加 4 秒、碰撞加 3 秒。':
      ('走環線南側三條支路進城。青色標記可進場，紅點是突發路況。'+(p.type==='hills'?'注意山區濃霧和落石。':''));
    paint();
  }
  function list(tab){
    activeTab=tab;
    const racing=tab==='races';
    $('districtCity').setAttribute('aria-pressed',String(!racing));
    $('districtRaces').setAttribute('aria-pressed',String(racing));
    $('districtPlaces').replaceChildren();
    const record=store.get('duels',{})||{};
    for(const p of racing?courses:places){
      const b=document.createElement('button');
      const id=p.id||p.type;b.dataset.destination=id;b.textContent=p.name;
      if(racing){
        const best=record[id],status=document.createElement('small');
        status.textContent=best?'★'.repeat(clamp(best.stars,0,3))+'　'+Number(best.time).toFixed(2)+' 秒':Math.round(p.len)+' m　'+(p.speed?'AI 對手':'個人計時');
        b.append(status);
      }
      b.onclick=()=>pick(id);$('districtPlaces').append(b);
    }
    pick(racing?courses[0].id:places[0].type);
  }
  function open(result=''){
    if(!env || !['title','drive','pause'].includes(env.state())||document.querySelector('dialog[open]')||env.trip.active)return false;
    before=env.state();env.suspend();
    const dialog=$('district');
    $('districtResult').hidden=!result;$('districtResult').textContent=result;
    $('districtClock').checked=dynamic;
    $('districtExit').hidden=!activeRace&&!target;
    $('districtExit').textContent=activeRace?'結束挑戰':'取消導航';
    dialog.showModal();
    list(result||activeRace?'races':'city');
    dialog.scrollTop=0;
    $('districtClose').focus({preventScroll:true});return true;
  }
  function close(){
    $('district').close();env.resume(before);
  }
  function go(type){
    const p=places.find(t=>t.type===type),c=courses.find(t=>t.id===type);
    if(!p&&!c)return false;
    $('district').close();
    if(c){startRace(c);return true;}
    stop();mode=true;
    const pos=type==='hills'?along(pass,pass.pts.reduce((a,b)=>dist(a,p)<dist(b,p)?a:b).s,2.67):{...p,y:height(p.x,p.z)};
    for(const t of fleet)if(dist(t,pos)<32){t.s=(t.s+74)%t.path.len;Object.assign(t,along(t.path,t.s,t.lane));}
    lastSafe=pos;env.depart(pos);env.toast(p.name,'暫停選單或點左上角可開啟城市地圖');
    return true;
  }
  function mount(bindings){
    env=bindings;
    buildTown();graph();traffic();incidents();raceAssets();
    env.scene.updateMatrixWorld();
    $('explore').onclick=$('cityGuide').onclick=$('districtHUD').onclick=()=>open();
    $('districtClose').onclick=close;
    $('district').oncancel=e=>{e.preventDefault();close();};
    $('districtCity').onclick=()=>list('city');
    $('districtRaces').onclick=()=>list('races');
    $('districtExit').onclick=()=>{stop();mode=true;close();};
    $('districtStart').onclick=()=>go(selected);
    $('districtClock').onchange=()=>{
      dynamic=$('districtClock').checked;store.set('dayCycle',dynamic);
      if(!dynamic && blending)env.restoreTime();
    };
    $('districtNavigate').onclick=()=>{target=places.find(p=>p.type===selected);plan();env.atlas.clear();close();};
    $('districtMap').onclick=e=>{
      if(activeTab==='races')return;
      const rect=$('districtMap').getBoundingClientRect();
      const q={x:(e.clientX-rect.left)*1280/rect.width-450,z:(e.clientY-rect.top)*640/rect.height+517};
      pick(places.reduce((p,t)=>dist(q,p)<dist(q,t)?p:t).type);
    };
  }
  function pad(hit){
    if(hit(1)||hit(9))return close();
    const btn=Array.from($('district').querySelectorAll('button')).filter(b=>b.offsetWidth);
    const n=btn.indexOf(document.activeElement);
    if(hit(0))btn[Math.max(n,0)].click();
    else if(hit(13)||hit(15))btn[(n+1)%btn.length].focus();
    else if(hit(12)||hit(14))btn[(n-1+btn.length)%btn.length].focus();
  }
  function tick(dt){
    const {car}=env;
    if(env.trip.active||car.z<458&&!mode)return;
    sim+=dt;
    const q=query(car.x,car.z);
    if(!mode&&q&&car.z>=615){mode=true;lastSafe=null;env.toast('花蓮南城','點選左上路名開啟城市地圖');}
    if(mode&&car.z<615&&!q&&!activeRace){stop();lastSafe=null;}
    if(mode)tickClock(dt);
    if(!activeRace){
      for(const t of fleet)advance(t,dt);
      if(sim>=nextEvent)relocate();
      for(const t of hazards){
        const d=dist(t,car);
        t.root.visible=!!t.x&&d<240;
        if(d<112&&!t.said){env.toast('前方'+t.kind,t.kind==='落石'?'減速靠內側通行':'變換車道繞行');t.said=true;}
      }
      if(mode){
        if(q&&(!lastSafe||dist(car,lastSafe)>16)&&!hazards.some(h=>dist(h,car)<13)){
          lastSafe={x:car.x,z:car.z,y:q.h,h:car.heading};
        }
        if(target){
          reroute-=dt;
          if(reroute<0){reroute=.67;plan();}
          if(dist(car,target)<10&&car.speed<1.4){env.toast('抵達 '+target.name,'目的地已到達');target=null;guide=[];}
        }
        const hint=target?target.name+'　'+Math.round(dist(car,target))+' m':env.climate.status+'　·　城市地圖';
        hud((q?.name||'花蓮南城')+(dynamic?'　'+$('clockTime').textContent:''),hint);
      }
    }else raceTick(dt);
    for(const {s,horizontal,lamps} of phases){
      const n=phase(s,horizontal),idx=activeRace||n<10?2:n<12?1:0;
      lamps.forEach((m,j)=>m.material.color.setRGB(...(idx!==j?[.055,.07,.09]:[[4,.041,.02],[3,1.4,.04],[.03,3,.66]][j])));
    }
  }
  return {terrain,reserved,query,surface,mount,collision,drawRoads,mini,tick,open,go,pad,reset,stop,penalty,local,syncClock,services,actors,
    get racing(){return !!activeRace;},get entered(){return mode;},get dialog(){return !!$('district')?.open;},
    get debug(){return {activeRace,courses,rival,roads,portals:entrances,target,guide,hazards,dynamic,weatherClock};}};
};
