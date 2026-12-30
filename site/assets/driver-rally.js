// A stage uses the same road samples for route marks, timing beams and pace
// notes. Lane offsets are metres to the right of the centreline.
window.createRoadRally=function createRoadRally(game){
  'use strict';
  const {THREE,scene,rx,rz,re,nx,nz,roadYaw,SEG,store,fmtTime}=game;
  const $=id=>document.getElementById(id);
  const stages=[
    {id:'rally-coast',name:'七星潭變線',type:'海岸衝刺',start:430,width:5.75,targets:[25,37],
      via:[465,512,560,600,641,683,732],lanes:[-2.8,3,-3,3,-3,3,0],
      hint:'沿海岸穿過交錯橘門。提早移到亮色路面標記上，過門就準備下一次變線。'},
    {id:'rally-gorge',name:'峽谷連彎',type:'連續反打',start:1200,width:5.2,targets:[40,56],
      via:[1240,1278,1325,1376,1434,1498,1545,1595,1640],lanes:[-2.7,3,1,-3,-1,3,1,-3,0],
      hint:'入彎前先煞車，過彎心再加速。左上路書預告彎向與建議時速，紅色代表該收油。'},
    {id:'rally-ridge',name:'山脊髮夾',type:'高山決勝',start:1776,width:4.6,targets:[36,54],
      via:[1815,1878,1937,1984,2030,2078,2119,2175],lanes:[2.8,-3,-2,3,2.5,1,-3,0],
      hint:'在右髮夾彎前重煞並往右切，修正方向穿過窄門。最後左彎盡量貼近內側紅白路肩。'}
  ];
  for(const r of stages)r.rally=true;
  const prizes=[1500,3000,6000], ranks=['參賽','銅盃','銀盃','金盃'];
  const read=()=>store.get('rally',{})||{};
  let saved=read();
  const stars=()=>stages.reduce((n,r)=>n+(saved[r.id]?.stars||0),0);
  const count=()=>stages.reduce((n,r)=>n+Number(!!saved[r.id]),0);
  const rank=()=>Math.floor(stars()/3);
  const total=()=>stages.reduce((n,r)=>n+(saved[r.id]?.time||0),0);
  function refresh(){
    saved=read();
    const level=rank();
    const badge=level===3?'金盃全制霸':ranks[level+1]+'還差 '+((level+1)*3-stars())+' 星';
    $('rallyRank').textContent=(count()===3?'三段最佳合計 '+fmtTime(total()):'已完賽 '+count()+' / 3')+'　'+badge;
  }
  function finish(r,time,charge,splits,misses){
    saved=read();
    const score=time+charge, prior=saved[r.id], pb=!prior||score<prior.time;
    const earned=1+Number(score<=r.targets[1])+Number(score<=r.targets[0] && !misses);
    const prev=rank();
    saved[r.id]={time:pb?score:prior.time,stars:Math.max(earned,prior?.stars||0),splits:pb?splits:prior.splits};
    saved.runs=(saved.runs||0)+1;
    const bonus=rank()>prev?prizes[prev]:0;
    const points=earned*750+bonus;
    store.set('rally',saved);
    const mid=Math.floor(splits.length/2)-1;
    $('summary').textContent=r.name+'　'+fmtTime(score)+'　'+'★'.repeat(earned)+(pb?'　新紀錄':'')+
      (bonus?'　獲得'+ranks[rank()]:'');
    $('breakdown').textContent='前段 '+fmtTime(splits[mid])+'　後段 '+fmtTime(score-splits[mid])+
      '　漏門 '+misses+'　罰時 '+charge+' 秒　＋'+points+' 分'+(bonus?'（含獎盃 '+bonus+'）':'');
    return {points,earned};
  }

  // Keep complete stages available for scrubbing in 3D replay. These static
  // objects use one instanced draw per stage. Only the active stage is visible.
  const courses=new Map();
  const unit=new THREE.BoxGeometry(1,1,1);
  const material=new THREE.MeshBasicMaterial({toneMapped:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4});
  const orange='#ff673c',dark='#151f35',cream='#fff4d9',gold='#ffd161';
  function build(r){
    const items=[], part=new THREE.Object3D();
    const end=r.via.at(-1);
    function tile(i,side,h,w,y,d,color,lean=0){
      const slope=Math.atan2(re[i+1]-re[i-1],2*SEG);
      part.position.set(rx[i]+side*nx[i],re[i]+h,rz[i]+side*nz[i]);
      part.rotation.set(-slope,roadYaw(i),lean,'YXZ');
      part.scale.set(w,y,d);part.updateMatrix();
      items.push([part.matrix.clone(),new THREE.Color(color)]);
    }
    // Striped rumble strips around bends, pennants and reflective bollards.
    for(let i=r.start-6;i<=end+6;i++){
      const turn=roadYaw(i+5)-roadYaw(i-5);
      for(const sign of [-1,1]){
        if(Math.abs(Math.sin(turn))>.047 || i<r.start+8 || i>end-7){
          tile(i,sign*6.77,.036,.42,.062,SEG*1.06,i%2?cream:orange);
        }
        if(i%9===0){
          tile(i,sign*7.04,.49,.13,.98,.13,dark);
          tile(i,sign*7.04,.82,.15,.21,.15,gold);
        }
        if(i%39===0 || i===r.start+6 || i===end+3){
          tile(i,sign*7.09,1.93,.077,3.86,.077,dark);
          tile(i,sign*6.78,2.81,.57,2.26,.09,sign===1?orange:dark);
          for(let k=0;k<3;k++)tile(i,sign*6.78,2.21+k*.42,.58,.16,.105,cream,.48*sign);
        }
      }
    }
    // Low flags stay visible ahead of the active timing arch, including in
    // cockpit view. Dashed racing line marks the approach to each gate.
    function portal(i,c,w,finish){
      for(const s of [-1,1]){
        const x=c+s*w*.5;
        tile(i,x,.06,.50,.12,.50,dark);
        tile(i,x,1.12,.14,2.2,.14,dark);
        for(let k=0;k<6;k++)tile(i,x,.36+k*.31,.19,.30,.19,k%2?cream:orange);
        tile(i,x+s*.36,1.81,.65,.7,.09,finish?dark:orange);
        tile(i,x+s*.36,1.95,.65,.086,.1,cream);
      }
      if(finish){
        for(let k=0;k<32;k++)for(let j=0;j<2;j++){
          tile(i-j,(k-15.5)*w/32,.059,w/32,.044,SEG,(k+j)%2?cream:dark);
        }
      }else tile(i,c,.052,w,.048,.38,orange);
    }
    portal(r.start+7,0,13.2,true);
    r.via.forEach((i,j)=>{
      const c=r.lanes[j],last=j===r.via.length-1;
      portal(i,c,last?13.2:r.width,last);
      for(let k=2;k<=15;k+=2){
        const p=i-k;
        tile(p,c,.064,.18,.066,2.1,k<8?gold:cream);
      }
    });
    const stage=new THREE.InstancedMesh(unit,material,items.length);
    items.forEach(([matrix,color],i)=>{stage.setMatrixAt(i,matrix);stage.setColorAt(i,color);});
    stage.computeBoundingSphere();
    scene.add(stage);courses.set(r.id,stage);return stage;
  }
  function show(route){
    if(route?.rally && !courses.has(route.id))build(route);
    for(const [id,mesh] of courses)mesh.visible=id===route?.id;
  }
  function replay(key,keep){
    for(const [id,mesh] of courses){
      keep(mesh,'visible');mesh.visible=key===id||key.startsWith(id+':');
    }
  }

  // Rotate the course along its start-to-finish bearing. The coloured
  // checkpoint dots include the required lane, even for coastal slaloms.
  function map(c,r){
    const start=r.start,end=r.via.at(-1),points=[];
    const dx=rx[end]-rx[start],dz=rz[end]-rz[start],len=Math.hypot(dx,dz);
    const xy=(i,lane=0)=>{
      const x=rx[i]+nx[i]*lane-rx[start],z=rz[i]+nz[i]*lane-rz[start];
      return [(x*dx+z*dz)/len,(z*dx-x*dz)/len];
    };
    let lo=Infinity,hi=-Infinity,bottom=Infinity,top=-Infinity;
    for(let i=start;i<=end;i++){
      const p=xy(i);points.push(p);
      lo=Math.min(lo,p[1]);hi=Math.max(hi,p[1]);bottom=Math.min(bottom,re[i]);top=Math.max(top,re[i]);
    }
    const X=x=>78+x*844/len,Y=z=>217+(z-(hi+lo)/2)*Math.min(246/Math.max(hi-lo,1),4.5);
    c.save();
    c.fillStyle='#142438';c.fillRect(0,0,1000,440);
    c.strokeStyle='#95c7e41b';c.lineWidth=1;
    c.beginPath();
    for(let m=0;m<1000;m+=40){c.moveTo(m,0);c.lineTo(m,440);c.moveTo(0,m);c.lineTo(1000,m);}
    c.stroke();c.strokeStyle='#436981';c.lineCap='round';c.lineJoin='round';
    c.beginPath();
    for(const [x,z] of points)c.lineTo(X(x),Y(z));
    c.lineWidth=45;c.stroke();
    c.strokeStyle=dark;c.lineWidth=37;c.stroke();
    c.strokeStyle=orange;c.lineWidth=7;c.stroke();
    c.textAlign='center';c.textBaseline='middle';
    c.font='900 26px sans-serif';
    for(const [j,i] of [start,...r.via].entries()){
      const [x,z]=xy(i,r.lanes[j-1]||0),goal=i===end;
      c.beginPath();c.arc(X(x),Y(z),21,0,Math.PI*2);
      c.fillStyle=goal?cream:j?gold:'#78ffda';c.fill();
      c.strokeStyle=dark;c.lineWidth=4;c.stroke();
      c.fillStyle=dark;c.fillText(goal?'F':j||'S',X(x),Y(z)+1);
    }
    c.textAlign='left';c.fillStyle=cream;c.font='italic 900 32px sans-serif';
    c.fillText('SS 0'+(stages.indexOf(r)+1)+'   /   '+Math.round((end-start)*SEG)+' M',36,44);
    c.textAlign='right';c.fillStyle=gold;c.font='800 28px sans-serif';
    c.fillText('門寬 '+r.width+' m',960,45);
    c.beginPath();c.moveTo(0,440);
    for(let i=start;i<=end;i++)c.lineTo((i-start)/(end-start)*1000,423-44*(re[i]-bottom)/Math.max(1,top-bottom));
    c.lineTo(1000,440);c.fillStyle='#51b6c644';c.fill();
    c.lineWidth=3;c.strokeStyle='#62dce6';c.stroke();
    c.restore();
  }

  // Build a pace book from signed curvature measured over a 32 m chord.
  // Merge near-duplicate extrema on the same bend to avoid flickering calls.
  for(const r of stages){
    const list=[];
    for(let i=r.start;i<=r.via.at(-1);i++){
      const turn=roadYaw(i-8)-roadYaw(i+8);
      const angle=Math.atan2(Math.sin(turn),Math.cos(turn));
      const k=Math.abs(angle)/(16*SEG);
      if(k<.0026)continue;
      const prev=list.at(-1);
      const replace=prev && i-prev.i<46 && Math.sign(angle)===Math.sign(prev.angle);
      if(replace && prev.k>=k)continue;
      if(replace)list.pop();
      const pace=Math.min(195,Math.floor(Math.sqrt(11.5/k)*3.6/5)*5);
      list.push({i,k,angle,pace});
    }
    r.bends=list;
  }
  function cue(r,index,q,speed,wet){
    const d=r.bends.find(b=>b.i>q.t-5 && b.i<q.t+110);
    const el=$('rallyCue');
    let text='直線　穩住油門',red=false;
    if(d){
      const m=Math.max(0,Math.round((d.i-q.t)*SEG));
      const target=Math.round(d.pace*(1-.15*wet)/5)*5;
      const direction=d.angle>0?'右':'左',type=d.k>.014?'髮夾':d.k>.01?'急彎':'彎';
      const brake=(speed*speed-target*target)/(2*11*3.6*3.6);
      red=speed>target+4 && m<brake+speed*.26+10;
      text=(red?'收油 ':m+'m ')+direction+type+' · '+target+' km/h';
    }else if(index===r.via.length-1)text='直線　衝過終點';
    if(el.textContent!==text)el.textContent=text;
    el.classList.toggle('warn',red);
  }
  return {stages,show,cue,finish,refresh,replay,map,record:r=>saved[r.id]};
};
