// Four contact patches drive both the grip budget and the suspended body.
// Coordinates are metres in local chassis space, +X left, +Z forward.
window.createVehicleDynamics = function createVehicleDynamics(game) {
  const {THREE:T, scene, car, renderer, prefs, road}=game;
  const clamp=T.MathUtils.clamp, damp=T.MathUtils.damp;
  const contacts=[1,-1,1,-1].map((side,i)=>({
    side, front:i<2, travel:0, velocity:0, grip:1, load:1, roadY:0, water:0, height:0
  }));
  const stock={power:1,gears:1,ride:1,brakes:1,grip:1,damage:0,dirt:0};
  let tune=stock;
  const force={contacts,grip:1,brakes:1,power:1,gears:1,steering:1,restore:1,split:0,water:0,
    pitch:0,roll:0,lift:0,slope:0,bank:0,knock:0};
  let longitudinal=0,lateral=0;
  function reset(){
    longitudinal=lateral=force.lift=force.pitch=force.roll=force.knock=0;force.water=0;force.antiRoll=1;
    for(const w of contacts){
      w.height=w.velocity=w.travel=w.water=0;
      w.grip=w.load=1;
    }
  }
  // The rendered patch and its tyre footprint share the same dimensions.
  // Short pools are offset from the centreline. Deep standing water only
  // causes aquaplaning at speed. Potholes remain visible on a dry road.
  const patches=[];
  let puddles,holes;
  if(road) {
    const {rx,rz,re,nx,nz,SEG,roadYaw,inGallery}=road;
    const pool=[],hole=[];
    for(let i=59;i<rx.length-8;i+=37+((i*31)%51)){
      if(inGallery(i))continue;
      const d=patches.length%3===1, side=(i%2?1:-1)*(d?3.8:2.36);
      const p={index:i,x:rx[i]+nx[i]*side,z:rz[i]+nz[i]*side,y:re[i]+.024,
        angle:roadYaw(i),pitch:-Math.atan2(re[i+1]-re[i-1],2*SEG),
        a:d?.47:1.29,b:d?.66:2.85,depth:d?-.057:0};
      p.cos=Math.cos(p.angle);p.sin=Math.sin(p.angle);
      (d?hole:pool).push(p); patches.push(p);
    }
    function build(list,hole){
      const geom=new T.CircleGeometry(1,24);
      const pos=geom.attributes.position;
      for(let i=1;i<pos.count;i++){
        const a=i*2*Math.PI/24,k=.92+.058*Math.cos(a*7)+.071*Math.sin(a*3);
        pos.setXY(i,pos.getX(i)*k,pos.getY(i)*k);
      }
      geom.rotateX(-Math.PI/2);
      const mat=new T.MeshStandardMaterial({color:hole?0x252428:0x425869,
        transparent:true,opacity:hole?.8:.54,roughness:hole?.89:.035,
        metalness:hole?.06:.56,envMapIntensity:1.45,depthWrite:false});
      mat.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
          float rim=distance(vUv,vec2(.5))*2.;
          outgoingLight+=vec3(${hole?'0.047':'0.129'})*smoothstep(.69,.94,rim);
          diffuseColor.a*=1.-smoothstep(.83,1.,rim);
          #include <opaque_fragment>`);
      };
      mat.defines={USE_UV:''};
      mat.customProgramCacheKey=()=>hole?'pothole':'puddle';
      const mesh=new T.InstancedMesh(geom,mat,list.length), tmp=new T.Object3D();
      for(const [i,p] of list.entries()){
        tmp.position.set(p.x,p.y,p.z);tmp.rotation.set(p.pitch,p.angle,0,'YXZ');
        tmp.scale.set(p.a,1,p.b);tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);
      }
      mesh.receiveShadow=true;mesh.renderOrder=1;scene.add(mesh);
      return mesh;
    }
    puddles=build(pool,false);holes=build(hole,true);puddles.visible=false;
  }
  let lot=null;
  function bumps(stage){
    lot=stage;
    const list=stage?.speedBumps||[];
    if(!list.length)return;
    for(const p of list){
      const shape=new T.PlaneGeometry(p.w,p.d,1,12);
      shape.rotateX(-Math.PI/2);
      const attr=shape.attributes.position;
      for(let i=0;i<attr.count;i++)attr.setY(i,.012+p.h*Math.pow(Math.cos(Math.PI*attr.getZ(i)/p.d),2));
      shape.computeVertexNormals();
      const canvas=document.createElement('canvas');canvas.width=384;canvas.height=32;
      const ctx=canvas.getContext('2d');
      for(let i=0;i<12;i++){
        ctx.fillStyle=i%2?'#2b3037':'#efb342';ctx.fillRect(i*32,0,32,32);
        ctx.fillStyle='#a4a6a9';ctx.fillRect(i*32+13,4,5,3);ctx.fillRect(i*32+13,25,5,3);
      }
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
      const mesh=new T.Mesh(shape,new T.MeshStandardMaterial({map,roughness:.73}));
      mesh.position.set(p.x,stage.groundY?.(p.x,p.z)||0,p.z);
      mesh.rotation.y=p.angle||0;mesh.receiveShadow=true;stage.g.add(mesh);
    }
  }
  function step(dt,v,turn,brake,slide=false) {
    const spec=game.spec(), h=road?car.heading:car.h,s=Math.sin(h),c=Math.cos(h),speed=Math.abs(v);
    const accel=road?car.lastAcc:car.accel;
    const rollAcc=road?-car.w*v:-v*v*Math.tan(turn*spec.maxD)/spec.wb;
    const stage=road?null:game.stage(), hazards=road?patches:stage?.speedBumps;
    const wet=game.wet();
    const stiff=(tune.ride||1)*(spec.id==='rs'||spec.id==='apex'?1.12:spec.heavy?.84:1);
    const freq=(road?37:28)*stiff;
    const antiRoll=1/(1+2.1*((tune.ride||1)-1));
    longitudinal=damp(longitudinal,clamp(accel*(road?.014:.026),-.31,.25),10,dt);
    lateral=damp(lateral,clamp(rollAcc*(road?.017:.047)*antiRoll,-.29,.29),9,dt);
    let sum=0,front=0,split=0,wettest=0,heave=0,tilt=0,lean=0;
    for(const w of contacts){
      const {side}=w, end=w.front?1:-1;
      const dx=side*(road?.85:spec.tx), dz=road?end*1.36:(w.front?spec.fz:spec.rz);
      const x=car.x+dx*c+dz*s,z=car.z+dz*c-dx*s;
      const location=road?.ground(x,z);
      w.roadY=location?.h||0;
      let height=0, water=0;
      if(hazards)for(const p of hazards){
        const X=x-p.x,Z=z-p.z;
        if(Math.abs(X)>7||Math.abs(Z)>7)continue;
        const a=p.cos??Math.cos(p.angle||0),b=p.sin??Math.sin(p.angle||0);
        const u=a*X-b*Z,r=b*X+a*Z;
        if(road){
          const q=u*u/(p.a*p.a)+r*r/(p.b*p.b);
          if(q>=1)continue;
          height=p.depth*(1-q);
          if(!p.depth)water=wet*Math.min(1,(1-q)*2);
        }else if(Math.abs(u)<p.w*.5 && Math.abs(r)<p.d*.5){
          height=p.h*Math.pow(Math.cos(Math.PI*r/p.d),2);
        }
      }
      // High-frequency road input is separated from the hill grade. The
      // chassis follows the low-frequency component through four dampers.
      if(road&&!location.onRoad)height+=.035*Math.sin(x*2.7)*Math.sin(z*4.1);
      if(car.grounded===false)height=-.041;
      w.velocity+=(freq*freq*(height-w.travel)-1.36*freq*w.velocity)*dt;
      w.travel+=w.velocity*dt;
      const shock=clamp((height-w.travel)*6-w.velocity*.14,-.43,.48);
      w.load=clamp(1-end*longitudinal+side*lateral+shock,.16,1.83);
      force.knock=Math.max(force.knock,Math.abs(height-w.height)*Math.min(1,speed/4));
      w.height=height; w.water=water;
      const hydro=water*clamp((speed-15)/26,0,1);
      wettest=Math.max(wettest,water);
      const tyre=road&&!location.onRoad?.63:1;
      w.grip=tyre*(1-.49*hydro)*(1-.042*Math.abs(w.load-1))*
        (1-Math.min(.26,Math.abs(shock)*.43))*(slide&&!w.front?.54:1);
      // The friction circle leaves less lateral headroom while braking.
      const available=w.grip*w.load;
      sum+=available;split+=side*available;
      if(w.front)front+=available;
      heave+=w.travel;tilt-=end*w.travel;lean+=side*w.travel;
    }
    const [fl,fr,rl,rr]=contacts;
    force.slope=Math.atan2(fl.roadY+fr.roadY-rl.roadY-rr.roadY,5.44);
    force.bank=Math.atan2(fr.roadY+rr.roadY-fl.roadY-rl.roadY,3.4);
    force.antiRoll=antiRoll;force.lift=heave*.25;force.pitch=tilt/(road?5.44:2*spec.wb);force.roll=lean/(road?3.4:4*spec.tx);
    force.grip=clamp(sum*.25*(tune.grip||1),.3,1.14);
    force.brakes=tune.brakes||1;force.power=tune.power||1;force.gears=tune.gears||1;
    const slip=clamp((speed-7)/20,0,1), effort=Math.abs(turn);
    const reserve=Math.sqrt(1-.36*clamp(brake,0,1)**2);
    const balance=(front/(sum||1)-.5)*.4;
    const push=effort*slip*(.106+(1-reserve)-balance);
    const counter=road&&car.slip*turn>0;
    force.steering=clamp(1-push+balance*slip*.32,.7,1.06);
    force.restore=counter?1+Math.min(.55,Math.abs(car.slip)*.9):1;
    force.split=clamp((split*.25-lateral)*brake*slip*.57,-.15,.15);
    force.water=wettest;
    return force;
  }

  // A narrow, staggered reflection atlas samples the real street on each
  // side of the car. Keep the PMREM for the sky, interior and distant objects.
  const atlas=new T.WebGLRenderTarget(448,96);
  const probe=new T.PerspectiveCamera(82,224/96,.26,108);
  const center=new T.Vector3(), axis=new T.Vector3(), lastPose=new T.Vector3(0,1e6,0);
  const worldToCar={value:new T.Matrix4()}, coat={value:new T.Vector4(0,0,2.34,.98)};
  const strike={value:new T.Vector3(.44,.57,-2.16)}, reflections={value:atlas.texture};
  const sideView={value:0};
  let nextSide=1, ready=0, clock=0, next=0, lastHeading=0;
  function reflect(player,dt,detail){
    clock+=dt;
    if(!detail || !player.root.visible || !player.body.visible){
      sideView.value=0;return;
    }
    if(clock<next||!dt)return;
    next=clock+(prefs.quality==='high'?.081:.144);
    const sign=nextSide;
    nextSide*=-1;
    probe.position.set(0,1.06,0).applyMatrix4(player.body.matrixWorld);
    center.set(sign,0,0).transformDirection(player.body.matrixWorld);
    probe.lookAt(axis.copy(center).add(probe.position));
    if(lastPose.distanceToSquared(probe.position)>2400 || Math.abs((car.h??car.heading)-lastHeading)>.48)ready=0;
    lastPose.copy(probe.position);lastHeading=car.h??car.heading;
    const target=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
    player.root.visible=false;
    renderer.shadowMap.autoUpdate=false;
    atlas.viewport.set(sign>0?224:0,0,224,96);
    atlas.scissor.copy(atlas.viewport);atlas.scissorTest=true;
    renderer.setRenderTarget(atlas);
    renderer.render(scene,probe);
    renderer.setRenderTarget(target);
    renderer.shadowMap.autoUpdate=shadows;
    player.root.visible=true;
    ready=Math.min(2,ready+1);
    sideView.value=ready===2?.25:0;
  }
  // Permanent scuffs are shaded in body space, never painted into a shared
  // traffic mesh or a downloadable livery. Localised vertex displacement
  // buckles the panel and splitter around the point of contact.
  function finish(mat,glass){
    const old=mat.onBeforeCompile;
    mat.onBeforeCompile=function(shader,renderer){
      old.call(this,shader,renderer);
      Object.assign(shader.uniforms,{worldToCar,coat,strike,reflections,sideView});
      const common=`
        varying vec3 panelPoint;
        uniform mat4 worldToCar;
        uniform vec3 strike;
        uniform vec4 coat;
      `;
      shader.vertexShader=common+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        panelPoint=(worldToCar*modelMatrix*vec4(position,1.)).xyz;
        vec3 crumple=(panelPoint-strike)*vec3(1.,1.55,1.);
        float dent=coat.x*(1.-smoothstep(.12,.94,length(crumple)));
        transformed-=normal*dent*(.116+.033*sin(46.*panelPoint.x+11.*panelPoint.y));
      `);
      shader.fragmentShader=common+`
        uniform sampler2D reflections;
        uniform float sideView;
        float paintNoise(vec2 p){
          vec3 h=fract(p.xyx*vec3(.137,.153,.117));
          h+=dot(h,h.yzx+27.34);
          return fract((h.x+h.y)*h.z);
        }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 rayWS=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        vec3 ray=normalize(mat3(worldToCar)*rayWS);
        vec2 q=vec2(ray.z*sign(ray.x)*.243,ray.y*.565)/max(.05,abs(ray.x));
        float edgeMask=1.-smoothstep(.29,.48,max(abs(q.x),abs(q.y)));
        if(sideView>0. && edgeMask>0.){
          vec3 strip=texture2D(reflections,vec2((q.x+.5+step(0.,ray.x))*.5,q.y+.5)).rgb;
          outgoingLight=mix(outgoingLight,strip,sideView*edgeMask*${glass?'1.16':'.67'});
        }
        vec3 panel=panelPoint;
        float seed=paintNoise(floor(vec2(panel.x+panel.z,panel.y)*284.));
        float grime=coat.y*(1.-smoothstep(.21,1.16,panel.y+.18*seed));
        outgoingLight=mix(outgoingLight,vec3(.113,.082,.057),grime*(.2+.51*seed));
        if(coat.x>.004){
          ${glass?`
          vec2 uv=vec2(panel.x-sign(strike.x)*.32,panel.y-1.12);
          float r=length(uv),a=atan(uv.y,uv.x);
          float segment=floor(a*1.8);
          float jag=.015*sin(119.*r)+.035*sin(r*39.+segment);
          float spoke=abs(fract((a+jag)*1.8+.3)-.5)*r;
          float line=1.-smoothstep(.0004,.0026+fwidth(spoke)*.5,spoke);
          float ring=abs(fract(18.*r+.11*sin(a*9.)+.043*sin(23.*a))-.5);
          float crack=max(line,(1.-smoothstep(.004,.037,ring))*step(r,.116));
          float mask=step(.25,panel.z*sign(strike.z))*(1.-smoothstep(.01,.35*coat.x+.021,r));
          outgoingLight+=vec3(.63,.81,1.)*mask*crack*smoothstep(.26,.61,coat.x);
          `:`
          vec3 delta=panel-strike;
          float radius=length(delta*vec3(1.,1.7,.95));
          float damage=(1.-smoothstep(.02,.55+coat.x*.49,radius))*smoothstep(.0,.12,coat.x);
          float streak=delta.y+.13*(delta.z+delta.x)+.007*sin(29.*(delta.x-delta.z));
          float t=sin(92.*streak+sin(streak*146.)*1.9);
          float scraped=(1.-smoothstep(.015,.14,abs(streak)))*smoothstep(.06,.93,seed*.36+t);
          outgoingLight*=1.-damage*(.24+.37*smoothstep(.22,.56,t));
          outgoingLight+=damage*scraped*vec3(.73,.72,.67);
          `}
        }
        #include <opaque_fragment>
      `);
    };
    mat.customProgramCacheKey=()=>('body-panel-'+Number(glass));mat.needsUpdate=true;
  }
  function tread(mat){
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 treadPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ntreadPos=position;');
      shader.fragmentShader='varying vec3 treadPos;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float across=abs(treadPos.x);
        float ring=length(treadPos.yz);
        float angle=atan(treadPos.y,treadPos.z);
        float groove=step(.36,abs(fract(21.5*across)-.5));
        float chevron=smoothstep(.31,.39,abs(fract(angle*8.9127+7.*across)-.5));
        float shoulder=step(.095,across)*smoothstep(.47,.98,cos(ring*412.));
        float lod=1.-smoothstep(.002,.016,fwidth(ring));
        float rubber=max(groove,chevron)*step(.3,ring);
        outgoingLight*=1.+lod*(.21+.17*shoulder-.71*rubber);
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey=()=>'tyre-sipes';mat.needsUpdate=true;
  }
  // Use a single mesh for the axle covers, cooling fins and undertray.
  function undertray(player){
    const vertices=[],box=new T.BoxGeometry();
    const centers=player.wheels.map(w=>w.pivot.position);
    const front=centers.find(v=>v.z>0),back=centers.find(v=>v.z<0);
    if(!front||!back){box.dispose();return;}
    const width=Math.abs(front.x),length=front.z-back.z;
    const point=new T.Vector3();
    function part(x,y,z,w,h,d){
      for(const n of box.index.array){
        point.fromBufferAttribute(box.attributes.position,n);
        vertices.push(x+w*point.x,y+h*point.y,z+d*point.z);
      }
    }
    part(0,.188,(back.z+front.z)/2,width*1.42,.068,length);
    for(const p of [front,back])part(0,p.y,p.z,width*1.98,.108,.096);
    for(let i=-4;i<=4;i++)part(width*i*.166,.158,back.z-.47,.018,.081,.82);
    box.dispose();
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();
    const shell=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0x242933,metalness:.7,roughness:.39}));
    if(road)shell.layers.set(1);
    player.body.add(shell);
  }
  // The rotating wheel rims clear fixed, two-piece calipers. Combine the
  // fins, fasteners and brake shoes in one vertex-coloured draw per wheel.
  function brakeHardware(player){
    const base=new T.BoxGeometry(),p=new T.Vector3();
    const grey=new T.Color(0x3b4149),alloy=new T.Color(0xe5ebf0);
    const shoe=new T.Color(road?0xf4a917:0xd32710);
    const xyz=[],rgb=[];
    function block(x,y,z,w,h,d,color){
      for(const i of base.index.array){
        p.fromBufferAttribute(base.attributes.position,i);
        xyz.push(x+p.x*w,y+p.y*h,z+p.z*d);
        rgb.push(color.r,color.g,color.b);
      }
    }
    block(.078,.046,-.146,.04,.173,.064,grey);
    block(.092,.044,-.142,.029,.142,.072,shoe);
    for(let i=-1;i<2;i++)block(.108,.049+.025*i,-.143,.006,.016,.079,shoe);
    for(const y of [-.018,.11])block(.108,y,-.153,.009,.015,.011,alloy);
    for(let i=0;i<3;i++)block(.112,.027+.022*i,-.134,.005,.007,.037,alloy);
    base.dispose();
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
    const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.52,roughness:.33});
    for(const w of player.wheels){
      const unit=new T.Mesh(geo,mat);
      const p=w.pivot.position;
      unit.scale.set(Math.sign(p.x),1,w.front?1:-1).multiplyScalar(clamp(p.y/.34,.81,1.21));
      if(road)unit.layers.set(1);
      w.pivot.add(unit);w.brakeDetail=unit;
    }
  }
  let current,focusId='',damage=0,hitTimer=0;
  const stored=new Map();
  function mount(player){
    current=player;
    const glass=road?player.kit.glass:game.glass.clone();
    if(!road)player.body.traverse(m=>{if(m.material===game.glass)m.material=glass;});
    finish(player.paint,false);finish(glass,true);
    const rubber=game.tyre.clone();tread(rubber);
    for(const w of player.wheels){
      w.home=w.pivot.position.y;
      w.spin.traverse(m=>{if(m.material===game.tyre)m.material=rubber;});
    }
    undertray(player);
    brakeHardware(player);
    ready=0;sideView.value=0;focusId='';
  }
  function impact(speed,x,z,other){
    if(hitTimer>0)return;
    hitTimer=.42;
    const end=Math.abs(z)>=Math.abs(x);
    strike.value.set(end?Math.sign(x||1)*.46:Math.sign(x)*coat.value.w,
      .565,end?Math.sign(z||1)*(coat.value.z-.17):Math.sign(z||1)*.78);
    damage=clamp(damage+Math.max(.092,speed*.031),0,1);
    stored.set(focusId,{location:strike.value.clone(),damage});
    window.careerImpact?.(speed,Math.sign(x),Math.sign(z),other??null);
  }
  function updateFinish(player){
    if(current!==player)mount(player);
    const v=game.spec();
    if(!road && lot!==game.stage())bumps(game.stage());
    const exam=v.id==='school';
    tune=exam?stock:window.careerTune?.()||stock;
    if(focusId!==v.id){
      coat.value.z=road?2.35:v.hl/player.root.scale.z;
      coat.value.w=road?.963:v.hw/player.root.scale.x;
      const mark=stored.get(v.id);
      if(mark)strike.value.copy(mark.location);
      else strike.value.set(.49,.61,-coat.value.z+.14);
      damage=mark?.damage||0;focusId=v.id;hitTimer=0;
    }
    const amount=Number.isFinite(tune.damage)&&tune!==stock?tune.damage/100:damage;
    coat.value.x=exam?0:Math.sqrt(clamp(amount,0,1));
    coat.value.y=clamp((tune.dirt||0)*.01,0,1);
    if(amount===0&&stored.has(v.id)){stored.delete(v.id);damage=0;}
  }
  function preview(player){
    updateFinish(player);
    player.body.updateWorldMatrix(true,false);
    worldToCar.value.copy(player.body.matrixWorld).invert();
    sideView.value=0;
  }
  function visuals(dt,player,active,budget){
    updateFinish(player);
    const exam=game.spec().id==='school';
    hitTimer=Math.max(0,hitTimer-dt);
    const enabled=active&&!prefs.motion;
    for(const w of player.wheels){
      const p=w.pivot.position;
      const idx=(w.front?0:2)+(p.x<0?1:0);
      p.y=w.home+(enabled?contacts[idx].height:0);
      w.brakeDetail.visible=prefs.quality!=='low';
    }
    if(enabled){
      player.body.position.y+=force.lift;
      player.body.rotation.x+=force.pitch;
      player.body.rotation.z=player.body.rotation.z*(force.antiRoll||1)+force.roll;
    }
    player.body.updateWorldMatrix(true,false);
    worldToCar.value.copy(player.body.matrixWorld).invert();
    if(road){
      puddles.visible=game.wet()>.05;puddles.material.opacity=.66*game.wet();
      holes.visible=true;
    }
    reflect(player,dt,!exam&&active&&prefs.quality!=='low'&&budget);
  }
  return {step,visuals,preview,reset,impact,force,patches,get damage(){return coat.value.x;},
    get wet(){return force.water;},get detail(){return sideView.value;}};
};

// The instrument binnacle and secondary display are genuine cockpit geometry.
// Switch complete instrument styles without allocating new textures per car.
window.createDashTrim=function({THREE:T,cabin,leather,accent,wheel,highway,lab}){
  const themes={
    gt:['TW-9','#52def5','#20293a','GT'],
    rs:['TW-7R','#ff5835','#221e20','SPORT'],
    coast:['TW-6','#71efb6','#3b3429','TOUR'],
    apex:['TW-RS','#d798ff','#22182e','APEX'],
    trail:['TW-6X','#ffab58','#3b251e','TRAIL'],
    kei:['PF-02','#ffcf78','#403942','CITY'],
    wagon:['PF-09','#9cefd2','#293533','TOUR'],
    suv:['PF-72','#69c4fc','#223044','TRAIL'],
    taxi:['TAX-88','#ffd456','#30261b','FARE'],
    truck:['PF-78','#ff9c5a','#3c424a','LOAD'],
    van:['TN-66','#ffb878','#5e4140','CITY'],
    bus:['BUS','#5ef1d1','#183036','TRANSIT'],
    cargo:['CARGO','#e0bd78','#39373f','LOAD'],
    semi:['HAUL','#ffaf69','#373838','LOAD'],
    school:['EDU','#a8f1ff','#202939','SCHOOL']
  };
  const display=document.createElement('canvas');display.width=432;display.height=178;
  const ctx=display.getContext('2d'),tex=new T.CanvasTexture(display);
  tex.colorSpace=T.SRGBColorSpace;tex.minFilter=T.LinearFilter;tex.generateMipmaps=false;
  const screen=new T.Group();
  cabin.add(screen);
  if(highway){
    screen.position.set(.361,-.226,-.568);
    screen.scale.setScalar(.81);
    screen.rotation.set(-.1,-.342,0,'YXZ');
  }else{
    screen.position.set(-.314,-.206,.393);
    screen.rotation.set(-.13,Math.PI-.33,0,'YXZ');
    screen.scale.setScalar(.552);
  }
  const flat=color=>new T.MeshBasicMaterial({color,toneMapped:false});
  const edge=flat('#424851'),black=flat('#080e18');
  const panel=new T.Mesh(new T.PlaneGeometry(.364,.15),new T.MeshBasicMaterial({map:tex,toneMapped:false}));
  screen.add(panel);
  function box(parent,m,x,y,z,w,h,d){
    const part=new T.Mesh(new T.BoxGeometry(w,h,d),m);
    part.position.set(x,y,z);parent.add(part);
    return part;
  }
  box(screen,black,0,0,-.019,.389,.169,.034);
  box(screen,edge,0,0,-.035,.395,.174,.031);
  const inserts=new T.Group();wheel.add(inserts);
  const front=highway?1:-1;
  const marker=flat('#ffb03d');
  for(const side of [-1,1]){
    const strut=box(inserts,edge,side*.048,-.092,-.009*front,.019,.103,.017);
    strut.rotation.z=side*.36;
    box(inserts,marker,side*.051,-.089,.0002*front,.004,.1,.008).rotation.z=strut.rotation.z;
    for(let i=0;i<4;i++)box(wheel,marker,side*(.114+i*.007),.04,.009*front,.002,.018,.007).rotation.z=side*.38;
  }
  const pads=new T.Group();cabin.add(pads);
  const utility=new T.Group();cabin.add(utility);
  for(let i=0;i<5;i++){
    box(pads,marker,(i-2)*.034,-.187,-.674,.028,.006,.011);
  }
  for(const side of [-1,1]){
    const ax=highway?.217:.213;
    box(utility,edge,side*ax,-.263,highway?-.59:.43,.089,.024,.033).rotation.z=side*.18;
    box(utility,black,side*(ax+.038),-.254,highway?-.59:.43,.056,.031,.045);
  }
  let theme,lastTick=0,key='';
  function set(v,rpm,steer,gear,speed){
    const id=v.id;
    const next=themes[id]||themes[v.heavy?'cargo':'gt'];
    if(next!==theme){
      theme=next;
      const color=theme[1];
      leather.color.set(theme[2]);
      if(leather.emissive)leather.emissive.set(theme[2]).multiplyScalar(.21);
      accent.color.set(color);marker.color.set(color);
      inserts.visible=['gt','rs','suv','school','apex'].includes(id);
      utility.visible=!inserts.visible;
      pads.visible=highway&&(id==='rs'||id==='apex');
      wheel.scale.setScalar(id==='rs'||id==='apex'?.955:id==='coast'||id==='trail'||v.heavy?1.04:1);
      lastTick=0;
    }
    // Small touch screens reserve this corner for the accelerator and
    // brake. Keep the instrument cluster and mirrors clear of extra trim.
    screen.visible=innerWidth>=920&&innerHeight>=530&&innerWidth/innerHeight>1.36;
    const now=performance.now();
    if(now-lastTick<50)return theme;
    lastTick=now;
    const {contacts,water}=lab.force;
    const state=theme[0]+gear+Math.round(speed*10)+'|'+Math.round(steer*180/Math.PI)+'|'+Math.round(rpm/112)+'|'+contacts.map(p=>Math.round(p.load*22)).join(',')+Math.round(water*7);
    if(key===state)return theme;
    key=state;
    const [name,color,,type]=theme;
    ctx.fillStyle='#091320';ctx.fillRect(0,0,432,178);
    ctx.fillStyle='#15263c';ctx.fillRect(0,0,432,35);
    ctx.fillStyle=color;ctx.textAlign='left';ctx.font='italic 900 27px sans-serif';ctx.fillText(name,15,27);
    ctx.textAlign='right';ctx.fillStyle='#e7eef7';ctx.font='bold 21px sans-serif';ctx.fillText(type,416,26);
    ctx.strokeStyle='#465d77';ctx.lineWidth=6;
    ctx.beginPath();ctx.moveTo(51,73);ctx.lineTo(146,73);ctx.moveTo(51,140);ctx.lineTo(146,140);
    ctx.moveTo(99,73);ctx.lineTo(99,140);ctx.stroke();
    let grip=0;
    for(const p of contacts){
      const x=p.side>0?46:152,y=p.front?73:140;
      ctx.save();ctx.translate(x,y);
      if(p.front)ctx.rotate(steer);
      ctx.fillStyle='#283849';ctx.fillRect(-15,-24,30,48);
      ctx.fillStyle=p.water>.3?'#65a8ff':p.load>1.4?'#ffc256':color;
      const h=Math.min(46,p.load*33);
      ctx.fillRect(-13,23-h,26,h);ctx.restore();
      grip+=p.grip;
    }
    ctx.textAlign='left';ctx.fillStyle=water>.18?'#94bfff':color;ctx.font='bold 22px sans-serif';
    ctx.fillText(water>.18?'WATER':'TYRE LOAD',196,69);
    ctx.fillStyle='#f2f5ff';ctx.font='bold 44px monospace';
    ctx.fillText((Math.abs(steer)*180/Math.PI).toFixed(0)+'° '+(Math.abs(steer)<.009?'–':steer<0?'L':'R'),194,119);
    ctx.fillStyle='#7f9eb6';ctx.font='bold 20px monospace';ctx.fillText(Math.round(rpm)+' RPM',196,156);
    ctx.fillStyle=color;ctx.fillRect(357,147,Math.max(0,grip*14),8);
    if(pads.visible)pads.children.forEach((p,i)=>{p.material=rpm>3500+i*790?marker:black;});
    tex.needsUpdate=true;
    return theme;
  }
  return set;
};

// Stagger the two door mirrors. Their cameras use the chassis orientation
// even when the head camera is looking into the next corner.
window.createSideGlass=function({THREE:T,renderer,scene,root,player,prefs,block,black,edge}){
  const mirrors=[-1,1].map(side=>{
    const pod=new T.Group(); root.add(pod);
    block(edge,0,0,-.018,.283,.148,.051,.021,pod);
    block(black,0,0,-.003,.277,.143,.037,.015,pod);
    block(black,side*.117,-.075,-.02,.09,.041,.048,.014,pod).rotation.z=-side*.48;
    const buffer=new T.WebGLRenderTarget(256,128);
    buffer.texture.repeat.x=-1;buffer.texture.offset.x=1;
    const face=new T.Mesh(new T.PlaneGeometry(.251,.122),new T.MeshBasicMaterial({map:buffer.texture}));
    pod.add(face);face.position.z=.017;
    const cam=new T.PerspectiveCamera(34,2,.11,2400);
    cam.layers.enable(1);
    return {pod,cam,buffer,side};
  });
  let next=0,index=0,init=0;
  const aim=new T.Vector3(),eye=new T.Vector3();
  return (time,aspect,fov,fresh)=>{
    const h=Math.tan(fov*Math.PI/360);
    const narrow=aspect<1.15, width=h*aspect, scale=Math.min(1.1,width*1.04);
    for(const {pod,side} of mirrors){
      const margin=aspect>1.95?.209:.179;
      const offset=narrow?.055:innerHeight<500?.186:.116;
      pod.position.set(side*(width-margin*scale)*.71,-h*offset*.71-root.position.y/.9,-.71);
      pod.scale.setScalar(scale*.71);
      pod.rotation.y=-side*Math.atan(width)*.23;
    }
    if(fresh)init=0;
    if(time<next&&init>1)return;
    next=time+(prefs.quality==='low'?.078:narrow?.062:.039);
    for(let j=0;j<(init?1:2);j++){
      const {cam,side,buffer}=mirrors[index];index=1-index;
      eye.set(-side*1.08,1.097,.79).applyQuaternion(player.root.quaternion).add(player.root.position);
      aim.set(-side*5.55,-1.43,-19).applyQuaternion(player.root.quaternion).add(player.root.position);
      cam.position.copy(eye);cam.lookAt(aim);
      const old=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
      root.visible=false;renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(buffer);renderer.render(scene,cam);
      renderer.setRenderTarget(old);root.visible=true;renderer.shadowMap.autoUpdate=shadows;
    }
    init++;
  };
};

// Per-car firing order, pulse width and exhaust balance. Reuse the same
// oscillator through gear changes so engine speed does not restart at idle.
window.tuneVehicleAudio=function(audio,id,lab){
  const c=audio.ctx,t=c.currentTime;
  if(id!==audio.motorId){
    const profile={
      gt:[6,.017,1.07],rs:[8,.023,.91],apex:[8,.029,.88],
      coast:[4,.012,1.25],trail:[5,.015,1.17],suv:[5,.013,1.16],
      kei:[3,.006,1.05],wagon:[4,.016,1.15],van:[3,.025,1.29],taxi:[4,.008,1.36],
      truck:[4,.034,.91],bus:[6,.043,1.03],cargo:[6,.04,.96],semi:[6,.047,.88]
    };
    const [cyl,scatter,slope]=profile[id]||[4,.01,1.17];
    const cache=audio.motorWaves??=new Map();
    if(!cache.has(id)){
      const real=new Float32Array(97),imag=new Float32Array(97);
      for(let n=1;n<real.length;n++){
        const weight=Math.pow(1+n/cyl,-slope);
        for(let p=0;p<cyl;p++){
          const u=2*Math.PI*n*(p+scatter*Math.cos(p*4.1))/cyl;
          const power=weight*(.86+.14*Math.sin(p*2.4));
          real[n]+=power*Math.cos(u);imag[n]+=power*Math.sin(u);
        }
      }
      cache.set(id,c.createPeriodicWave(real,imag));
    }
    audio.engine.src.setPeriodicWave(cache.get(id));
    audio.motorId=id;audio.wetContact=false;
  }
  const f=lab.force;
  if(f.knock>.017 && !(audio.nextKnock>t)){
    audio.cue('noise',410,115,.091,Math.min(.18,f.knock*2.05),0,0,audio.outside);
    audio.cue('sine',82,42,.132,Math.min(.08,f.knock),0,0,audio.outside);
    audio.nextKnock=t+.112;
  }
  f.knock=0;
  if(!audio.wetContact && f.water>.35){
    const side=f.contacts[0].water>f.contacts[1].water?-.48:.48;
    audio.cue('noise',2390,605,.37,.143,side,0,audio.outside);
  }
  audio.wetContact=f.water>.23;
};

// Distant traffic keeps the same transform and silhouette, but all its trim,
// windows and wheels collapse to a single vertex-coloured draw. Distances
// use hysteresis and do not modify simulation state or active colliders.
window.createTrafficDetail=function(T){
  const cache=new WeakMap(),base=new T.BoxGeometry(),p=new T.Vector3();
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.67});
  function make(model){
    const xyz=[],rgb=[];
    function piece(color,x,y,z,w,h,d,roof=1){
      for(const i of base.index.array){
        p.fromBufferAttribute(base.attributes.position,i);
        const taper=p.y>0?roof:1;
        xyz.push(x+p.x*w*taper,y+p.y*h,z+p.z*d*taper);
        rgb.push(color.r,color.g,color.b);
      }
    }
    const glass=new T.Color(0x203647),trim=new T.Color(0x161b22);
    piece(model.paint.color,0,.606,0,1.87,.72,4.66,.965);
    piece(glass,0,1.188,-.24,1.76,.49,2.98,.72);
    piece(model.paint.color,0,1.456,-.24,1.33,.075,2.12);
    for(const side of [-1,1]){
      for(const z of [1.42,-1.32])piece(trim,side*.835,.338,z,.24,.63,.66);
      piece(new T.Color(0xf12635),side*.612,.784,-2.312,.434,.134,.066);
      piece(new T.Color(0xe0edf2),side*.601,.711,2.311,.446,.16,.061);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
    const distant=new T.Mesh(geo,material);
    distant.receiveShadow=true;distant.visible=false;model.root.add(distant);
    const pair={distant,parts:[model.body,...model.wheels.map(w=>w.pivot)]};
    cache.set(model,pair);
    return pair;
  }
  return (fleet,low,eye)=>{
    for(const t of fleet){
      const model=t.obj;
      if(!model.root.visible||t.kind!=='car'||!model.paint)continue;
      const {distant,parts}=cache.get(model)||make(model);
      const cutoff=(low?55:107)+(distant.visible?-5:5);
      const far=model.root.position.distanceToSquared(eye)>cutoff*cutoff;
      if(distant.visible===far)continue;
      distant.visible=far;
      for(const p of parts)if(p)p.visible=!far;
    }
  };
};
