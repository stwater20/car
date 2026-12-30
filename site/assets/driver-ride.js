// The springs change only the sprung mass and cabin. Tyres and collision
// shapes stay on the road. Time steps are bounded independently of the GPU.
window.createRide = function createRide(THREE, scene, prefs, highway) {
  const clamp = THREE.MathUtils.clamp;
  function spring(frequency, damping) {
    const omega = 2*Math.PI*frequency;
    return {
      value:0, speed:0,
      reset(){ this.value=this.speed=0; },
      step(dt, target) {
        this.speed += (omega*omega*(target-this.value)-2*damping*omega*this.speed)*dt;
        this.value += this.speed*dt;
      }
    };
  }
  const pitch = spring(1.93,.66), roll = spring(1.74,.67), lift = spring(2.45,.62);
  let airborne=false, fallSpeed=0;
  function update(dt, acceleration, lateral, vertical=0, grounded=true) {
    if (prefs.motion) {
      pitch.reset(); roll.reset(); lift.reset(); airborne=false;
      return;
    }
    if (grounded && airborne) lift.speed=-Math.min(1.32,Math.abs(fallSpeed)*.11);
    fallSpeed=vertical;
    airborne=!grounded;
    const tilt=grounded ? clamp(-acceleration*(highway ? .0021:.0048),-.032,.043) : 0;
    const lean=grounded ? clamp(lateral*(highway ? .0027:.0053),-.058,.058) : 0;
    const target=grounded ? -.008*Math.min(1,Math.abs(acceleration)*.12) : .053;
    const steps=Math.max(1,Math.ceil(dt*180));
    for(let i=0;i<steps;i++){
      pitch.step(dt/steps,tilt);
      roll.step(dt/steps,lean);
      lift.step(dt/steps,target);
    }
  }
  // One reusable, world-space particle buffer. Launch from the contact
  // patches at interpolated positions so spray stays continuous at low FPS.
  const count=highway?420:160;
  const positions=new Float32Array(count*3), velocity=new Float32Array(count*3);
  const age=new Float32Array(count), life=new Float32Array(count), radius=new Float32Array(count);
  const geometry=new THREE.BufferGeometry();
  const dynamic=(name,data,n)=>geometry.setAttribute(name,new THREE.BufferAttribute(data,n).setUsage(THREE.DynamicDrawUsage));
  dynamic('position',positions,3);
  dynamic('alpha',age,1);
  dynamic('size',radius,1);
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{scale:{value:1}},
    vertexShader:`attribute float alpha,size;
      uniform float scale;
      varying float a;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        a=alpha*smoothstep(.65,1.9,-eye.z);
        gl_PointSize=clamp(size*scale/max(.6,-eye.z),1.,72.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying float a;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float v=max(0.,1.-4.*dot(q,q));
        gl_FragColor=vec4(.69,.82,.93,a*v*v);
      }`
  });
  const spray=new THREE.Points(geometry,material);
  spray.frustumCulled=false; spray.renderOrder=5; spray.visible=false;
  scene.add(spray);
  let cursor=0, fractional=0, alive=0;
  function clear(){
    if(alive)age.fill(0);
    cursor=fractional=alive=0; spray.visible=false;
  }
  const forward=new THREE.Vector3();
  function trail(dt, model, speed, wet, pixels, pool=0) {
    if(prefs.motion || prefs.quality==='low' || !wet){
      clear();return;
    }
    const strength=clamp((Math.abs(speed)-.48)/(highway?17:2.3),0,1)*wet;
    if(!strength && !alive)return;
    const {root,wheels}=model;
    forward.set(0,0,1).applyQuaternion(root.quaternion);
    const s=forward.x,c=forward.z;
    fractional+=strength*dt*(highway?740:260)*(1+1.65*pool);
    const n=Math.floor(fractional);
    fractional-=n;
    const random=Math.random;
    for(let i=0;i<n;i++){
      const k=cursor++%count,j=k*3;
      const p=wheels[k%wheels.length].pivot?.position;
      if(!p)continue;
      const outward=Math.sign(p.x),direction=Math.sign(speed);
      const x=p.x+outward*(.04+random()*.09);
      const z=p.z-direction*.11-speed*dt*i/n;
      positions[j]=root.position.x+s*z+c*x;
      positions[j+1]=root.position.y+.048+forward.y*z;
      positions[j+2]=root.position.z+c*z-s*x;
      const kick=outward*(.27+random()*(highway?2:.82))*strength*(1+1.35*pool);
      const wake=-direction*random()*Math.min(3,Math.abs(speed)*.26);
      velocity[j]=s*wake+c*kick;
      velocity[j+1]=(.62+random()*(highway?1.65:.83))*(.5+.5*strength)*(1+1.24*pool);
      velocity[j+2]=c*wake-s*kick;
      life[k]=.12+random()*(highway ? .32:.17);
      age[k]=strength*(k%3===0 ? .44:.19);
      radius[k]=(k%3===0 ? .023:.082)*(.65+random())*(1+.62*pool);
    }
    alive=0;
    for(let k=0;k<count;k++){
      if(age[k]<=0)continue;
      const j=k*3;
      const t=Math.min(dt,life[k]);
      life[k]-=t;
      age[k]*=life[k]/Math.max(.0001,life[k]+t);
      if(!life[k])continue;
      positions[j]+=velocity[j]*t;
      positions[j+1]+=velocity[j+1]*t;
      positions[j+2]+=velocity[j+2]*t;
      velocity[j+1]-=9.81*t;
      if(k%3)radius[k]+=t*(highway ? .76:.38);
      alive++;
    }
    spray.visible=alive>0;
    material.uniforms.scale.value=pixels;
    for(const field of Object.values(geometry.attributes))field.needsUpdate=true;
  }
  function reset(){
    airborne=false;fallSpeed=0;
    pitch.reset();roll.reset();lift.reset();clear();
  }
  return {update,reset,trail,spray,get count(){return alive;},
    get pitch(){return pitch.value;}, get roll(){return roll.value;}, get heave(){return lift.value;}};
};
