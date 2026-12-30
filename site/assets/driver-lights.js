// Shared driving lamps. The existing spotlight lights buildings and vehicles.
// The two asymmetric pools and wet reflections are computed on the road itself,
// so they follow slopes, road bends and camera movement without a second pass.
window.createDriverLights = function createDriverLights(game) {
  const {THREE, scene, headSpot, store, highway}=game;
  const bar=document.getElementById('roadActions');
  const names=['自動','近光','遠光'];
  const saved=store.get('beam',0);
  let mode=[0,1,2].includes(saved)?saved:0;
  let warning=false,phase=0,held=0,lastDisplay=-1;
  const oldKeys=Object.values(store.get('clubOptions',{})?.keys||{});
  const reserved=['KeyI','KeyV'].filter(k=>!oldKeys.includes(k));
  function button(id,key,icon,label) {
    const b=document.createElement('button');
    b.type='button';b.id=id;b.className='auxLamp';
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icon+'</svg><span>'+label+'</span>'+
      (reserved.includes('Key'+key)?'<kbd>'+key+'</kbd>':'');
    bar.appendChild(b);return b;
  }
  const beam=button('beamMode','I','<path d="M11 5Q22 5 22 12T11 19Q7 12 11 5Z"/><path class="beamRays"/>','自動');
  const flash=button('hazards','V','<path d="M12 3L23 21H1ZM12 10L16 17H8Z"/>','雙黃燈');
  flash.title='雙黃燈';flash.setAttribute('aria-label','開關雙黃燈');
  bar.classList.add(highway?'roadLamps':'parkLamps');
  function refresh(lit){
    const code=mode+4*Number(lit)+8*Number(warning);
    if(lastDisplay===code)return;
    lastDisplay=code;
    const label=mode?names[mode]+'燈':'自動車燈 · '+(lit?'近光':'日行燈');
    beam.title=label+'，切換至'+names[(mode+1)%3];
    beam.setAttribute('aria-label',beam.title);
    beam.querySelector('span').textContent=names[mode];
    beam.dataset.beam=['auto','low','high'][mode];
    beam.dataset.on=String(lit);
    beam.querySelector('.beamRays').setAttribute('d',mode===2?'M1 7H6 M1 12H6 M1 17H6':'M1 10L6 7 M1 15L6 12 M1 20L6 17');
    flash.setAttribute('aria-pressed',String(warning));
  }
  function change(key){
    if(!game.available())return;
    if(key==='KeyI'){
      mode=(mode+1)%3;
      store.set('beam',mode);
    }else if(key==='KeyV'){
      warning=!warning;phase=0;
    }
  }
  beam.onclick=()=>change('KeyI');
  flash.onclick=()=>change('KeyV');
  refresh(false);
  function pad(left,right){
    const now=(+left)|(+right<<1), edges=now&~held;
    if(edges&1)change('KeyI');
    if(edges&2)change('KeyV');
    held=now;
  }
  // Lateral positions, actual lengths and lever arms in unscaled body space.
  // A single instanced, depth-tested translucent quad per lens handles the
  // warning strip and soft halo without adding lights to the scene program.
  const local={value:new THREE.Matrix4()};
  const beamData={value:new THREE.Vector4()};
  const rearData={value:new THREE.Vector4()};
  const dims={value:new THREE.Vector4()};
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{beamData,rearData},
    vertexShader:`
      varying vec2 offset;
      varying float isFront;
      varying float facing;
      void main(){
        vec4 center=instanceMatrix*vec4(0.,0.,0.,1.);
        isFront=step(0.,center.z);
        vec4 eye=modelViewMatrix*center;
        vec3 dir=normalize(mat3(modelViewMatrix)*vec3(0.,0.,sign(center.z)));
        facing=smoothstep(.04,.56,dot(normalize(-eye.xyz),dir));
        offset=uv-.5;
        gl_Position=projectionMatrix*(eye+vec4(position.xy*.94,0.,0.));
      }`,
    fragmentShader:`
      uniform vec4 beamData,rearData;
      varying vec2 offset;
      varying float isFront;
      varying float facing;
      void main(){
        vec2 d=abs(offset);
        float glow=exp(-dot(d,d)*30.);
        float strip=1.-smoothstep(.78,1.,max(d.x/.118,d.y/.045));
        float amber=rearData.z;
        vec3 rgb=mix(vec3(1.35,.025,.012),vec3(.77,.92,1.)*1.3,isFront);
        float alpha=glow*mix(.19+.35*rearData.x,.48*beamData.x,isFront);
        float streak=exp(-dot(d*d,vec2(19.,820.)))*.26;
        alpha+=streak*mix(rearData.x,beamData.x,isFront);
        rgb=mix(rgb,vec3(1.63,.52,.012),amber);
        alpha=mix(alpha,max(strip,glow*.52),amber);
        gl_FragColor=vec4(rgb,clamp(alpha*facing,0.,1.));
      }`
  });
  const lenses=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),mat,4);
  lenses.frustumCulled=false;lenses.matrixAutoUpdate=false;
  if(highway)lenses.layers.set(1);
  scene.add(lenses);
  const pose=new THREE.Matrix4();
  let fitted=null;
  function fit(body,type){
    fitted=body;
    const van=type==='van',truck=type==='truck';
    const xf=van ? .57:truck ? .62:.643;
    const yf=van ? .84:truck ? .86:.67;
    const zf=van?1.969:truck?2.384:2.31;
    const xr=van ? .69:truck ? .715:.664;
    const yr=van ? .58:truck ? .62:highway ? .777:type==='gt' ? .785:.82;
    const zr=van?1.95:truck?2.398:2.351;
    dims.value.set(xf,zf,xr,zr);
    for(let i=0;i<2;i++){
      const s=i*2-1;
      lenses.setMatrixAt(i,pose.makeTranslation(s*xf,yf,zf));
      lenses.setMatrixAt(i+2,pose.makeTranslation(s*xr,yr,-zr));
    }
    lenses.instanceMatrix.needsUpdate=true;
  }

  function update(dt,player,type,dark,cloud,covered,brake,reverse,steer,replay){
    if(!player)return;
    const exam=type==='school';
    if(!replay && game.reset()){warning=false;phase=0;held=0;}
    if(!replay && warning && game.available())phase=(phase+dt)%.78;
    const bits=replay?.lampBits??capture();
    const selected=exam?0:(bits&3), high=selected===2;
    const blink=!exam && !!(bits&4);
    const on=!exam && (!!selected||dark||cloud>.12||covered>.35);
    const level=on?(dark||covered>.35?1:.38+cloud*.57):0;
    if(!replay)refresh(on);
    const {root,body}=player;
    if(fitted!==body)fit(body,type);
    lenses.visible=root.visible && !exam;
    root.updateMatrix();body.updateMatrix();
    lenses.matrix.multiplyMatrices(root.matrix,body.matrix);
    lenses.matrixWorldNeedsUpdate=true;
    local.value.copy(root.matrix).invert();
    if(on && !highway)scan(root,game.level());
    const bend=THREE.MathUtils.clamp(-steer*(highway ? .52:.29),-.17,.17);
    beamData.value.set(level,+high,bend,highway?1:0);
    rearData.value.set(+brake,+reverse,+blink,exam?0:dark?1:.22);
    const reach=highway?(high?48:18):(high?22:9);
    headSpot.angle=high ? .375:.61;
    headSpot.penumbra=high ? .64:.75;
    headSpot.color.setHex(high?0xe0f2ff:0xffefd6);
    headSpot.intensity=level*(highway?(high?168:77):(high?95:40));
    if(highway){
      headSpot.target.position.set(bend*reach,high ? .28:0,reach);
      game.tailGlow.color.setHex(reverse?0xe1f2ff:blink?0xff750b:0xff2332);
      game.tailGlow.intensity=(dark?1:.28)*(reverse?4:blink?3.2:brake?4.4:1.15);
    }else if(!exam){
      const nose=dims.value.y;
      headSpot.position.set(0,.74,nose+.04).applyMatrix4(root.matrix);
      headSpot.target.position.set(bend*reach,high?-.13:-.53,reach).applyMatrix4(root.matrix);
    }
  }
  function capture(){return mode|(warning && phase<.405?4:0);}
  // A single scan line clips the parking beam against parked vehicles,
  // dividers and moving obstacles. Each texel stores forward range in 12 cm
  // increments. No additional shadow-map render or per-frame geometry.
  const rays=128, distances=new Uint8Array(rays);
  const mask=highway?null:new THREE.DataTexture(distances,rays,1,THREE.RedFormat);
  if(mask){
    mask.minFilter=mask.magFilter=THREE.LinearFilter;
    distances.fill(255);mask.needsUpdate=true;
  }
  function scan(root,level){
    if(!mask || !level)return;
    const side=root.matrix.elements, front=dims.value.y;
    const x=root.position.x+side[8]*front,z=root.position.z+side[10]*front;
    distances.fill(255);
    for(const obstacles of [level.solids,level.movers])for(const {r,off} of obstacles){
      if(!r || off || r.hw+r.hl<.3)continue;
      const dx=x-r.cx,dz=z-r.cz;
      if(-dx*side[8]-dz*side[10]<-r.hw-r.hl)continue;
      const c=Math.cos(r.rot),s=Math.sin(r.rot);
      const left=-r.hw-dx*c+dz*s,right=left+2*r.hw;
      const near=-r.hl-dx*s-dz*c,far=near+2*r.hl;
      const vx=side[8]*c-side[10]*s,vz=side[8]*s+side[10]*c;
      const wx=side[0]*c-side[2]*s,wz=side[0]*s+side[2]*c;
      for(let i=0;i<rays;i++){
        const slope=2.6*((i+.5)/rays-.5);
        const ax=vx+wx*slope||1e-7,az=vz+wz*slope||1e-7;
        const enter=Math.max(0,(ax>0?left:right)/ax,(az>0?near:far)/az);
        if(enter*8>=distances[i])continue;
        const exit=Math.min((ax>0?right:left)/ax,(az>0?far:near)/az);
        if(exit>enter)distances[i]=Math.round(enter*8);
      }
    }
    mask.needsUpdate=true;
  }
  function shade(shader){
    const point=highway?'vRoad':'roadPos';
    const wetness=highway?'wet':'max(roadWet,.87*reflectAmount)';
    // Reflective road studs run at 8 m intervals. Stretch the footprint by
    // a pixel in the distance so they don't strobe as the driver advances.
    const studs=highway?`
      float across=abs(vLine.x-.5)*15.556;
      vec2 delta=vec2(min(across,abs(across-6.78)),abs(fract(vLine.y*3.+.5)-.5)*8.);
      vec2 size=vec2(.085,.12)+min(studPixel*.63,vec2(.11,.54));
      vec2 spot=delta/size;
      float lens=1.-smoothstep(.22,1.3,dot(spot,spot));
      vec3 studColor=mix(vec3(1.,.49,.045),vec3(.78,.9,1.),step(1.,across));
      outgoingLight+=lens*studColor*edge*lampFace.x*.91;
    `:'';
    Object.assign(shader.uniforms,{lampTransform:local,lampFace:beamData,lampRear:rearData,lampDims:dims});
    if(mask)shader.uniforms.lampMask={value:mask};
    shader.fragmentShader=`
      uniform mat4 lampTransform;
      uniform vec4 lampFace,lampRear,lampDims;
      ${mask?'uniform sampler2D lampMask;':''}
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      ${highway?"vec2 studPixel=fwidth(vec2(vLine.x*15.556,vLine.y*24.));":""}
      vec3 ls=(lampTransform*vec4(${point},1.)).xyz;
      float lampWet=${wetness};
      if(abs(ls.x)<14. && abs(ls.y)<4.5){
        float head=ls.z-lampDims.y;
        float tail=-ls.z-lampDims.w;
        if(head>.0 && head<65. && lampFace.x>.0){
          float high=lampFace.y;
          float reach=mix(11.+14.*high,27.+34.*high,lampFace.w);
          float x=ls.x-head*lampFace.z;
          float spread=.72+head*mix(.255,.116,high);
          vec2 ray=(x+vec2(-1.,1.)*(lampDims.x+.045*head))/spread;
          vec2 soft=exp(-ray*ray*1.9);
          // Low beams have a shorter left cutoff towards oncoming traffic.
          float end=reach*(1.+(1.-high)*.135*smoothstep(-.3,1.,-x));
          float edge=(1.-smoothstep(end*.46,end,head))*smoothstep(.07,1.5,head);
          edge*=1.-smoothstep(.6,3.8,abs(ls.y));
          ${mask?`float limit=texture2D(lampMask,vec2(.5+ls.x/(2.6*max(head,.001)),.5)).r*31.875;
          edge*=1.-smoothstep(limit-.27,limit+.26,head);`:''}
          float power=(soft.x+soft.y)*edge*lampFace.x;
          vec3 tint=mix(vec3(1.,.934,.784),vec3(.73,.899,1.),high);
          vec3 sheen=vec3(.009+.027*lampWet);
          outgoingLight+=power*tint*(diffuseColor.rgb*(1.36+high*.58)+sheen);
          ${studs}
        }
        if(tail>0. && tail<6. && lampRear.w>.0){
          float ripple=${highway?'texture2D(rainMap,vRoad.xz*vec2(.39,.72)).g':'texture2D(map,roadPos.xz*vec2(.17,.71)).g'};
          float x=abs(ls.x)-lampDims.z+(ripple-.35)*.36*lampWet;
          float width=.21+.085*tail;
          float band=exp(-x*x/(width*width))*smoothstep(.01,.42,tail);
          float lengthScale=mix(.66,2.7,lampWet);
          band*=exp(-tail/lengthScale)*lampRear.w*(.25+lampWet*(.21+ripple*.83));
          vec3 tailLight=vec3(.86,.012,.004)*(.27+lampRear.x);
          tailLight+=lampRear.y*vec3(.42,.49,.57);
          tailLight+=lampRear.z*vec3(.57,.18,.006);
          outgoingLight+=band*tailLight;
        }
      }
      #include <opaque_fragment>`);
  }
  return {update,shade,pad,reserved,capture,change,
    get intensity(){return headSpot.intensity;},get warning(){return warning;},get mode(){return mode;}};
};
