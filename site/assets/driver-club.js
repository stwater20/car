// Shared by both Three.js games. Each adapter supplies a scoped store and
// scene hooks. No render loop, polling or game state is shared between tabs.
window.createDriverClub = function createDriverClub(game) {
  'use strict';
  const {drive, store, pace, atelier, climate, canvas} = game;
  const $ = id => document.getElementById(id);
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const defaultPrefs = {quality:'auto', response:'normal', limit:0, steer:100, dead:10, volume:100, engine:100, left:false,
    motion:matchMedia('(prefers-reduced-motion:reduce)').matches, feather:true, contrast:false, fps:false, keys:{}};
  const pref = game.pref;
  const stored=store.get('clubOptions',{}) || {};
  Object.assign(pref,defaultPrefs,{keys:{}});
  for(const k of ['left','motion','contrast','fps','feather']){
    if(typeof stored[k]==='boolean')pref[k]=stored[k];
  }
  for(const [k,a,b] of [['steer',60,150],['dead',4,26],['volume',0,100],['engine',0,100]]){
    if(Number.isFinite(stored[k]))pref[k]=clamp(stored[k],a,b);
  }
  if(['low','high','auto'].includes(stored.quality))pref.quality=stored.quality;
  if(['normal','smooth','sport'].includes(stored.response))pref.response=stored.response;
  const limits=[0,40,60,80];
  const persist = () => store.set('clubOptions',pref);
  if(drive && limits.includes(stored.limit))pref.limit=stored.limit;
  function setLimit(value) {
    if(pref.limit!==value){pref.limit=value;persist();}
    const signal=$('limitSignal');
    signal.hidden=!value;
    signal.textContent=value?'LIM '+value:'';
  }
  if(drive && $('limitSignal'))setLimit(pref.limit);
  const fmt = n => Math.round(n).toLocaleString('zh-TW');
  const time = n => {
    const t=Math.round(n*100);
    return Math.floor(t/6000)+':'+(t%6000/100).toFixed(2).padStart(5,'0');
  };
  const km = m => m<1000 ? fmt(m)+' m' : (m/1000).toFixed(2)+' km';
  const totals=['metres','rain','seconds','clean','perfect','visits','photos','respond'];
  const readBook=()=>{
    const row=store.get('journal',{})||{};
    const data={custom:!!row.custom,awards:[],runs:[],week:0};
    for(const k of [...totals,'max'])data[k]=Number.isFinite(row[k])?Math.max(0,row[k]):0;
    if(Array.isArray(row.awards))data.awards=[...new Set(row.awards.filter(s=>/^(0[1-9]|1[0-2])$/.test(s)))];
    if(Array.isArray(row.runs))data.runs=row.runs.filter(r=>r && typeof r.id==='string' &&
      Number.isFinite(r.when) && Number.isFinite(r.seconds) && Number.isFinite(r.penalty) &&
      Number.isInteger(r.stars) && r.stars>=0 && r.stars<=3).slice(0,80);
    if(['metres','clean','visits'].every(k=>Number.isFinite(row.monday?.[k]))){
      data.week=row.week;data.monday=row.monday;
    }
    return data;
  };
  const book=readBook();
  // Merge only this tab's increments. An idle tab closing after a finish
  // in a second tab must never restore the old mileage or leaderboard.
  let baseline={...book};
  function save(){
    const remote=readBook();
    for(const k of totals) book[k]=remote[k]+Math.max(0,book[k]-baseline[k]);
    book.max=Math.max(book.max,remote.max);
    book.custom ||= remote.custom;
    book.awards=[...new Set([...book.awards,...remote.awards])];
    const rows=new Map();
    for(const r of [...book.runs,...remote.runs])rows.set(r.id+'-'+r.when,r);
    book.runs=[...rows.values()].sort((a,b)=>b.when-a.when).slice(0,80);
    if(remote.week===book.week)book.monday=remote.monday;
    baseline={...book};
    store.set('journal',book);
  }
  // Monday midnight in Taiwan. A new week never resets career totals.
  function rollover(){
    const week=Math.floor((Date.now()+8*3600000+3*86400000)/604800000);
    if(book.week!==week){
      book.week=week; book.monday={metres:book.metres,clean:book.clean,visits:book.visits};
    }
  }
  rollover();
  let checkpoint=0, fpsSamples=0, fpsTime=0;
  function achievements() {
    const tier=game.progress(book.visits);
    const progress=[
      ['01','初次出發',drive?'完成一條旅程':'完成一個正式停車關卡',tier.wins||book.visits,1],
      ['02','公路留影','下載一張遊戲照片',book.photos,1],
      ['03','我的車庫','套用自訂外觀',+book.custom,1],
      ['04','雨中漫遊','在濕路累積 '+km(drive?1500:80),book.rain,drive?1500:80],
      ['05','一路平安',drive?'零罰時完賽三次':'無輔助、無罰單過關三次',book.clean,3],
      ['06','里程勳章','累積駕駛 '+km(drive?10000:500),book.metres,drive?10000:500],
      ['07','追逐自己','留下兩筆最佳幽靈紀錄',pace.count,2],
      ['08','摘星好手','累積 '+(drive?9:18)+' 顆星',tier.stars,drive?9:18],
      ['09',drive?'路口守護者':'委託達人',drive?'在紅燈前成功停讓三次':'完成三份車手委託',drive?book.respond:tier.jobs,3],
      ['10',drive?'環線車手':'環島車手',drive?'完成一圈花東環線':'集滿四枚環島章',tier.tour,drive?1:4],
      ['11',drive?'海岸快車':'完美停車',drive?'時速達 200 公里':'無輔助過關，左右偏移不超過 10 公分',drive?book.max:book.perfect,drive?200:1],
      ['12','雙棲車手','兩款遊戲各完成一項正式挑戰',tier.both?1:0,1]
    ];
    const newly=[];
    for(const [id,label,,n,goal] of progress){
      if(n>=goal && !book.awards.includes(id)){book.awards.push(id);newly.push(label);}
    }
    if(newly.length)save();
    return {progress,newly,tier};
  }
  function record({id,label,seconds,stars,penalty,clean,perfect,metric}) {
    rollover();
    book.visits++; if(clean) book.clean++; if(perfect) book.perfect++;
    book.runs.unshift({id,label,seconds,stars,penalty,clean,metric,when:Date.now(),
      weather:climate.status,vehicle:game.model(),wet:climate.wet>.28});
    book.runs.length=Math.min(book.runs.length,80);
    const {newly}=achievements();
    save();
    const earned=window.driverCareer?.reward({id,label,stars,clean})||'';
    const summary=$('clubMedal');
    if(summary){
      summary.hidden=false;
      summary.textContent=(newly.length?'獲得勳章　'+newly.join(' · '):'本週完成 '+(book.visits-book.monday.visits)+' 趟')+
        (clean?'　✓ '+(drive?'零罰時':'無輔助完賽'):'')+earned+'　›';
    }
  }
  function tick(dt,speed){
    if(!(dt>0 && Number.isFinite(speed))) return;
    rollover();
    const metres=dt*Math.abs(speed);
    book.metres+=metres; book.seconds+=dt;
    if(climate.wet>.28) book.rain+=metres;
    book.max=Math.max(book.max,Math.abs(speed)*3.6);
    if((checkpoint+=dt)>7){checkpoint=0;save();}
  }
  function frameTime(dt){
    if(!pref.fps || dt>.25 || dt<=0 || active) return;
    fpsSamples++;fpsTime+=dt;
    if(fpsTime<.7) return;
    $('clubFps').textContent=Math.round(fpsSamples/fpsTime)+' FPS';
    fpsSamples=fpsTime=0;
  }
  function flush(){if(checkpoint>0){save();checkpoint=0;}}
  addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
  addEventListener('storage',e=>{
    if(e.key!==(drive?'formosa.':'park.')+'journal')return;
    flush();Object.assign(book,readBook());baseline={...book};rollover();
  });
  const dialog=document.createElement('dialog');
  dialog.id='club';
  dialog.setAttribute('aria-label','車手中心');
  dialog.innerHTML=`
    <div id="clubOrbit" aria-label="拖曳旋轉，雙指或滾輪調整遠近"></div>
    <section class="clubDock">
      <header><div><small>${drive?'FORMOSA DRIVE':'PARK FORMOSA'}　/　DRIVER</small>
      <h2>車手中心</h2></div><button id="clubClose" title="返回遊戲" aria-label="關閉車手中心">✕</button></header>
      <nav><button data-pane="look">改裝</button><button data-pane="photo">拍照</button><button data-pane="book">成就</button><button data-pane="stats">紀錄</button><button data-pane="tune">設定</button></nav>
      <section id="clubBody"></section>
    </section>
    <div id="clubTools">
      <button id="clubFront" title="前方">車頭</button><button id="clubRear">車尾</button>
      <button id="clubTop">俯拍</button><button id="clubHide">全景</button>
    </div>
    <div id="clubMessage" role="status"></div>`;
  document.body.append(dialog);
  const meter=document.createElement('span');meter.id='clubFps';meter.hidden=true;
  document.body.append(meter);
  const content=$('clubBody');
  let active=false, pane='', waiting='', source=null, tabOpen='', noticeTimer, scrollFocus;
  let angle=.77, pitch=.28, zoom=1, tilt=0, focus=0, pending=false, filter='none', stamp=true, grid=false;
  const filters={none:'none', amber:'sepia(.22) saturate(1.24) contrast(1.07)',mono:'grayscale(1) contrast(1.18)',film:'saturate(.84) contrast(1.13) hue-rotate(-12deg)'};
  const keys={KeyW:'油門',KeyS:drive?'煞車 / 倒車':'倒車',KeyA:'左轉',KeyD:'右轉',Space:drive?'手煞車':'煞車',
    KeyC:'視角',KeyF:'鳴笛',[drive?'KeyG':'KeyT']:'丟東西'};
  for(const k of Object.keys(keys)){
    const v=stored.keys?.[k];
    if(/^(Key[A-Z]|Digit[0-9]|Space)$/.test(v) && !game.reserved.includes(v))pref.keys[k]=v;
  }
  const codeOf=key=>pref.keys[key]||key;
  if(new Set(Object.keys(keys).map(codeOf)).size!==Object.keys(keys).length)pref.keys={};
  const keyName=code=>code==='Space'?'空白':code.replace(/^(Key|Digit)/,'');
  const label=key=>keyName(codeOf(key));
  const resolve=code=>{
    const target=Object.keys(keys).find(k=>codeOf(k)===code);
    return target || (keys[code]?'':code);
  };
  function notify(text){
    const output=$('clubMessage');
    output.textContent=text;output.classList.add('visible');
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>output.classList.remove('visible'),2600);
  }
  function updateLabels(root){
    for(const b of root.querySelectorAll('kbd,.road-actions button[aria-label]')){
      const keycap=b.tagName==='KBD';
      b.dataset.original??=keycap?b.textContent:b.getAttribute('aria-label');
      const value=b.dataset.original.replace(/\b[WASDCFGT]\b|SPACE|空白鍵/g,k=>{
        const key=k.length===1?'Key'+k:'Space';
        return pref.keys[key]?label(key):k;
      });
      if(keycap)b.textContent=value;
      else b.setAttribute('aria-label',value);
    }
  }
  let lastView='';
  function apply(change){
    lastView='';
    document.body.classList.toggle('clubLeft',!!pref.left);
    document.body.classList.toggle('clubContrast',!!pref.contrast);
    document.body.classList.toggle('clubCalm',!!pref.motion);
    meter.hidden=!pref.fps;
    climate.setReduced(!!pref.motion);
    game.refresh(change);
    if(change!=='init')persist();
    updateLabels(document);
  }
  const rewards={pink:[2,'櫻花粉車牌'],bronze:[4,'古銅色輪圈'],rally:[6,'拉力賽事塗裝']};
  function block(title){
    const group=document.createElement('div');group.className='clubBlock';
    const caption=document.createElement('h3');caption.textContent=title;group.append(caption);content.append(group);
    return group;
  }
  function text(parent,label,tag='p'){
    const el=document.createElement(tag);el.textContent=label;parent.append(el);return el;
  }
  function button(parent,label,action){
    const b=text(parent,label,'button');b.onclick=action;return b;
  }
  function choices(title,options,selected,fn){
    const group=block(title), optionsBox=text(group,'','div');optionsBox.className='clubChoices';
    for(const [v,label] of options){
      const reward=rewards[v], locked=reward&&book.awards.length<reward[0];
      const b=button(optionsBox,locked?'◇ '+label+' · '+reward[0]+' 章':label,()=>{
        if(locked){notify('累積 '+reward[0]+' 枚成就勳章即可使用');return;}
        fn(v);
        for(const item of optionsBox.children)item.setAttribute('aria-pressed',String(item===b));
      });
      b.dataset.option=v;
      if(locked){b.classList.add('locked');b.setAttribute('aria-disabled','true');}
      b.setAttribute('aria-pressed',String(selected===v));
    }
    return group;
  }
  function toggle(parent,title,value,fn){
    const b=button(parent,'',()=>{
      fn(!value);
      value=!value;b.setAttribute('aria-checked',String(value));
    });
    b.className='clubSwitch';b.setAttribute('role','switch');b.setAttribute('aria-checked',String(value));
    text(b,title,'span');text(b,'','i');return b;
  }
  function slider(parent,label,value,min,max,fn,unit='%'){
    const row=text(parent,'','label');row.className='clubSlider';
    text(row,label,'span');
    const inp=document.createElement('input');inp.type='range';inp.min=min;inp.max=max;inp.value=value;
    row.append(inp);const display=text(row,value+unit,'output');
    inp.oninput=()=>{ display.textContent=inp.value+unit;fn(+inp.value); };
    return inp;
  }
  function rerender(){
    const y=content.scrollTop;
    render();content.scrollTop=y;
  }
  function stylePanel(){
    if(game.fleet?.enabled){
      const fleet=game.fleet;
      const group=choices('選擇座駕',fleet.list.map(c=>[c.id,c.label]),fleet.selected.id,id=>{
        fleet.select(id);
        rerender();
        content.querySelector('[data-option="'+id+'"]')?.focus({preventScroll:true});
      });
      group.classList.add('clubCars');
      text(group,game.model(),'strong');
      text(group,fleet.selected.note);
      const stats=text(group,'','div');
      for(const [label,key] of [['加速','power'],['煞車','brake'],['轉向','rack']]){
        const row=text(stats,'','label');text(row,label,'span');
        const m=document.createElement('meter');m.min=.5;m.max=1.2;m.value=fleet.selected[key];row.append(m);
      }
      text(group,'拖曳看車。車色、改裝與最佳殘影分車款保存。');
    }else{
      const name=block(game.model());
      text(name,drive?'回主畫面可換車。拖曳預覽轉動車身。':'拖曳預覽轉動車身。外觀依車款自動保存。');
    }
    function sync(){if(atelier.modified){book.custom=true;achievements();save();}}
    for(const [id,label] of [['stripe','車身彩繪'],['wheel','輪圈表面'],['plate','車牌底色']]){
      choices(label,atelier.options[id],atelier.current[id],value=>{
        atelier.set(id,value);sync();rerender();
      });
    }
    const group=block('自訂車牌'), form=text(group,'','form');
    const plate=document.createElement('input');
    plate.value=atelier.registration||'';plate.placeholder='原廠車牌';plate.id='clubPlate';
    plate.autocomplete='off';plate.maxLength=7;plate.setAttribute('aria-label','自訂車牌');
    form.append(plate);text(form,'套用','button');
    form.onsubmit=e=>{
      e.preventDefault();const value=plate.value.trim().toUpperCase();
      if(value && !/^[A-Z0-9]+(?:-[A-Z0-9]+)?$/.test(value)){notify('請用英文字母、數字及一個連字號');return;}
      atelier.setRegistration(value);plate.value=atelier.registration||'';sync();
      notify(value?'已套用車牌':'已恢復原廠號碼');plate.blur();
    };
    text(group,'最多七碼英數字，可加一個連字號。留白可恢復原廠號碼。');
    button(group,'恢復這台車的原廠配件',()=>{atelier.reset();rerender();});
  }
  function photoPanel(){
    const group=block('相機位置');
    text(group,'拖曳環視，滾輪或雙指縮放。拍攝時會隱藏操作介面。');
    slider(group,'遠近',Math.round(zoom*100),68,170,n=>zoom=n/100).id='clubZoom';
    slider(group,'仰俯',Math.round(pitch*180/Math.PI),3,87,n=>pitch=n*Math.PI/180,'°').id='clubPitch';
    slider(group,'高度',Math.round(focus*100),-50,110,n=>focus=n/100,' cm');
    slider(group,'傾角',tilt,-18,18,n=>tilt=n,'°');
    choices('色調',[['none','原色'],['amber','日光'],['film','海風'],['mono','黑白']],filter,k=>{
      filter=k; canvas.style.filter=filters[k];
    });
    const options=block('照片');
    toggle(options,'構圖格線',grid,n=>{grid=n;dialog.classList.toggle('grid',n);});
    toggle(options,'加上車名與地點',stamp,n=>stamp=n);
    button(options,'儲存 PNG 照片',()=>{pending=true;}).id='clubSave';
  }
  function bar(parent,n,max){
    const meter=text(parent,'','progress');meter.max=max;meter.value=clamp(n,0,max);return meter;
  }
  function metrics(parent,list){
    const row=text(parent,'','div');row.className='clubMetrics';
    for(const [label,value] of list){const el=text(row,'','div');text(el,label,'small');text(el,value,'b');}
  }
  function journal(){
    rollover();
    const {progress,tier}=achievements(), badges=book.awards.length;
    metrics(content,[['已收集',badges+' / '+progress.length],['最佳星等','★ '+tier.stars],['里程',km(book.metres)]]);
    const weekly=block('本週挑戰　·　週一更新');
    weekly.classList.add('clubWeek');
    for(const [label,n,goal] of [['跑完三趟',book.visits-book.monday.visits,3],
      [drive?'零罰時':'無輔助',book.clean-book.monday.clean,2],
      ['行駛 '+km(drive?5000:250),book.metres-book.monday.metres,drive?5000:250]]){
      const item=text(weekly,'','div');text(item,label,'span');bar(item,n,goal);
      text(item,n>=goal?'✓':Math.floor(100*n/goal)+'%','b');
    }
    const gift=block('勳章解鎖');
    for(const [need,name] of Object.values(rewards)){
      const row=text(gift,'','div');row.className='clubGift';
      text(row,need+' 枚　'+name,'span');text(row,badges>=need?'已解鎖':'還差 '+(need-badges)+' 枚','b');
    }
    const wall=block('永久成就');
    for(const [id,name,detail,n,goal] of progress){
      const item=text(wall,'','div'), won=book.awards.includes(id);
      item.className='clubBadge'+(won?' won':'');
      text(item,won?'★':id,'i');
      const main=text(item,'','div');text(main,name,'strong');text(main,detail,'p');
      if(!won)bar(main,n,goal);
    }
    text(wall,'里程、相片和行車數據自本次改版起累計。星等及通關勳章會採用既有進度。');
  }
  function records(){
    const {tier}=achievements();
    metrics(content,[['累積時間',Math.floor(book.seconds/60)+' 分'],['完賽',fmt(book.visits)],['最佳車影',pace.count+' 筆']]);
    const recap=block('最佳成績');
    for(const {name,stars,best} of tier.times){
      const row=text(recap,'','div');row.className='clubResult';
      text(row,name,'span');text(row,'★'.repeat(stars),'em');text(row,best?time(best):'—','b');
    }
    const list=block('個人排行 · 單人模式');
    text(list,'只顯示本機紀錄。依挑戰列出最近 80 趟正式完賽中的最快五筆，已含罰時。');
    const ids=new Set(book.runs.map(r=>r.id));
    if(!ids.size){text(list,'完成挑戰後，這裡會顯示車款、天候與時間。');return;}
    if(!ids.has(tabOpen))tabOpen=book.runs[0].id;
    const sel=document.createElement('select');
    sel.setAttribute('aria-label','篩選個人紀錄');
    for(const id of ids)sel.add(new Option(book.runs.find(r=>r.id===id).label,id));
    sel.value=tabOpen;sel.onchange=()=>{tabOpen=sel.value;rerender();};list.append(sel);
    const selected=book.runs.filter(r=>r.id===tabOpen);
    const recent=selected[0];
    selected.sort((a,b)=>a.seconds-b.seconds).slice(0,5).forEach((r,i)=>{
      const item=text(list,'','div');item.className='clubBadge'+(i?'':' won');
      text(item,'0'+(i+1),'i');
      const main=text(item,'','div');
      text(main,time(r.seconds)+'　'+'★'.repeat(r.stars)+(r===recent?'　最近':' '),'strong');
      text(main,[r.vehicle,r.weather,new Date(r.when).toLocaleDateString('zh-TW')].join(' · '),'p');
      text(main,[r.metric,r.penalty?'罰時 '+r.penalty.toFixed(1)+' 秒':r.clean?'乾淨完賽':''].filter(Boolean).join('　'),'p');
    });
  }
  function settings(){
    const exam=game.exam();
    const w=choices('道路天候',climate.options,climate.mode,k=>{climate.setMode(k);rerender();});
    text(w,exam?'考照維持原本的考場條件。此選擇會套用到一般關卡。':climate.status+'　·　濕路請預留煞車距離。');
    const ghost=block('最佳紀錄');
    toggle(ghost,'顯示幽靈車',pace.enabled,on=>pace.setEnabled(on)).id='clubGhost';
    text(ghost,exam?'考照不顯示幽靈車。':(pace.lastTime?'目前最佳 '+time(pace.lastTime)+'。':'')+
      (drive?'零罰時完成旅程':'無輔助、無罰單完成關卡')+'，下次就能跟自己的最佳紀錄比賽。');
    const response=choices('駕駛調校',[['normal','標準'],['smooth',drive?'舒適':'精細'],['sport','靈敏']],pref.response,
      v=>{pref.response=v;persist();});
    text(response,drive?'舒適讓起步與轉向更平順，適合載客。靈敏讓油門和方向盤更快回應。':
      '精細限制低速挪車的速度，慢行時約 1 km/h。靈敏加快起步和打方向盤的反應。場考維持標準調校。');
    if(drive){
      const cap=choices('限速輔助',limits.map(v=>[String(v),v?v+' km/h':'關閉']),String(pref.limit),v=>setLimit(+v));
      text(cap,'按 L 或點時速表循環切換。接近設定速度會收油，超速時會逐漸減速。啟用時無法噴射。');
    }
    choices('畫面品質',[['auto','自動'],['low','流暢'],['high','精緻']],pref.quality,v=>{pref.quality=v;apply('quality');});
    const display=block('顯示輔助');
    for(const [field,title] of [['contrast','強化儀表與提示對比'],['motion','減少晃動與閃光'],['fps','顯示畫面更新率']]){
      const b=toggle(display,title,pref[field],on=>{pref[field]=on;apply(field);});
      b.dataset.pref=field;
    }
    const sound=block('音量');
    toggle(sound,'開啟音效',game.sound(),on=>game.sound(on));
    for(const [key,label] of [['volume','總音量'],['engine','引擎音量']]){
      slider(sound,label,pref[key],0,100,n=>{pref[key]=n;apply(key);}).dataset.pref=key;
    }
    const control=block('駕駛控制');
    slider(control,'轉向反應',pref.steer,60,150,n=>{pref.steer=n;apply('steer');}).dataset.pref='steer';
    slider(control,'搖桿死區',pref.dead,4,26,n=>{pref.dead=n;apply('dead');}).dataset.pref='dead';
    toggle(control,'左手踩踏板',pref.left,n=>{pref.left=n;apply('left');}).dataset.pref='left';
    toggle(control,'滑動微調油門',pref.feather,n=>{pref.feather=n;persist();}).dataset.pref='feather';
    text(control,'按住油門向上滑可減輕力道，往下滑恢復。'+(drive?'煞車踏板也能微調。':'倒車也能微調，場考維持原操作。'));
    text(control,drive?'手把 RT 油門、LT 煞車、A 甩尾、B 加速、X 鳴笛、Y 視角。十字左開導航、右切換限速。':'手把 RT 前進、LT 倒車、A 煞車、LB 慢行、X 鳴笛、Y 丟東西。');
    const binding=block('自訂鍵盤');
    text(binding,'點選功能後按英數鍵，Esc 取消。方向鍵也能隨時駕駛。');
    const btns=text(binding,'','div');btns.className='clubKeys';
    for(const [code,label] of Object.entries(keys)){
      const b=button(btns,label,()=>{
        if(waiting===code){waiting='';rerender();return;}
        waiting=code;
        for(const el of btns.children){
          el.querySelector('b').textContent=el===b?'按鍵…':keyName(codeOf(el.dataset.key));
        }
      });
      b.dataset.key=code;text(b,keyName(codeOf(code)),'b');
    }
    const storage=block('管理設定');
    button(storage,'恢復預設設定',()=>{
      Object.assign(pref,defaultPrefs,{keys:{}});
      if(drive)setLimit(0);
      climate.setMode('auto');pace.setEnabled(true);game.sound(true);apply('quality');rerender();
    });
    text(storage,'不影響車庫、成就或最佳成績。紀錄存放於此瀏覽器。');
    if(pace.count){
      const clear=button(storage,'清除 '+pace.count+' 筆幽靈路線',()=>{
        clear.hidden=true; const ask=text(storage,'確定只刪除本遊戲的幽靈路線？此操作無法復原。','div');
        button(ask,'取消',rerender);button(ask,'確定刪除',()=>{pace.clear();rerender();});
      });
    }
  }
  function render(){
    lastView='';
    waiting='';content.replaceChildren();
    dialog.dataset.tab=pane;
    dialog.classList.toggle('grid',pane==='photo' && grid);
    dialog.classList.remove('full');
    $('clubHide').textContent='全景';
    $('clubTools').hidden=!['photo','look'].includes(pane);
    for(const btn of dialog.querySelectorAll('[data-pane]')){
      btn.setAttribute('aria-pressed',String(btn.dataset.pane===pane));
      btn.disabled=game.exam()&&['photo','look'].includes(btn.dataset.pane);
    }
    canvas.style.filter=pane==='photo'?filters[filter]:'';
    ({look:stylePanel,photo:photoPanel,stats:records,book:journal,tune:settings})[pane]();
    content.scrollTop=0;
  }
  function press(e){
    if(active){
      if(e.type==='keyup')return;
      if(e.key==='Escape'){
        e.preventDefault();
        if(waiting){waiting='';rerender();}
        else if(dialog.classList.contains('full'))$('clubHide').click();
        else close();
        return;
      }
      if(waiting && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey){
        e.preventDefault();
        const code=e.code;
        if(!/^(Key[A-Z]|Digit[0-9]|Space)$/.test(code)||game.reserved.includes(code)){
          notify('這個按鍵已保留，請改用其他英數鍵');return;
        }
        const from=codeOf(waiting),other=Object.keys(keys).find(k=>codeOf(k)===code);
        if(other)pref.keys[other]=from;
        pref.keys[waiting]=code;apply('keys');rerender();
      }
      return;
    }
    if(e.type==='keydown' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey &&
        (e.code==='KeyO'||e.code==='KeyK') && !document.querySelector('dialog[open]')){
      if(open(e.code==='KeyK'?'photo':'tune'))e.preventDefault();
    }
  }
  addEventListener('keydown',press,true);
  dialog.oncancel=e=>{e.preventDefault();if(active)close();};
  $('clubClose').onclick=close;
  for(const btn of dialog.querySelectorAll('[data-pane]'))btn.onclick=()=>{pane=btn.dataset.pane;render();};
  // Sample the same controller as the road menu. Carry held buttons across
  // both boundaries so a single press can't open and close two screens.
  let clubBits=0, repeatAt=Infinity;
  function readClubPad(){
    try{
      const p=Array.from(navigator.getGamepads?.()||[]).find(p=>p && p.connected!==false);
      return p ? p.buttons.reduce((bits,b,i)=>b.pressed ? bits|(1<<i) : bits,0) : 0;
    }catch{return 0;}
  }
  function padMenu(){
    const bits=readClubPad(), edges=bits&~clubBits, now=performance.now();
    clubBits=bits;
    const hit=i=>!!(edges&(1<<i)), held=i=>Number(!!(bits&(1<<i)));
    const dirs=bits&0xf000, move=dirs && ((edges&dirs)||now>=repeatAt);
    if(!dirs || document.hidden)repeatAt=Infinity;
    if(document.hidden || !(hit(0)||hit(1)||hit(9)||move))return;
    if(move)repeatAt=now+((edges&dirs)?390:105);
    dialog.classList.add('pad');
    if(hit(9))return close();
    const controls=()=>[...dialog.querySelectorAll('button:enabled,input:enabled,select:enabled')].filter(b=>b.offsetHeight);
    const list=controls(), el=document.activeElement, i=list.indexOf(el);
    const focusTab=()=>dialog.querySelector('nav [aria-pressed=true]').focus();
    if(hit(1)){
      if(waiting){rerender();focusTab();}
      else if(dialog.classList.contains('full'))$('clubHide').click();
      else close();
      return;
    }
    if(i<0)return focusTab();
    if(waiting && !hit(0))return;
    const dx=held(15)-held(14), dy=held(13)-held(12);
    if(hit(0))el.click();
    else if(dx && el.type==='range'){
      el.stepUp(dx);
      el.dispatchEvent(new Event('input',{bubbles:true}));
    }else if(dx && el.tagName==='SELECT'){
      el.selectedIndex=clamp(el.selectedIndex+dx,0,el.length-1);
      el.dispatchEvent(new Event('change',{bubbles:true}));
    }else{
      if(dy && (pane==='book'||pane==='stats') && (el.dataset.pane===pane||content.contains(el))){
        const y=content.scrollTop;
        content.scrollTop+=dy*content.clientHeight*.65;
        if(y!==content.scrollTop)return;
      }
      const tabs=list.filter(b=>b.dataset.pane);
      if(el.dataset.pane){
        if(dx)return tabs[(tabs.indexOf(el)+tabs.length+dx)%tabs.length].focus();
        return (dy>0 && list[1+tabs.length] || $('clubClose')).focus();
      }
      if((dy>0 && i===0)||(dy<0 && i===1+tabs.length))return focusTab();
      return list[(i+list.length+(dy||dx))%list.length].focus();
    }
    // Applying a paint choice, weather or record filter rebuilds the panel.
    if(active && (!el.isConnected || !el.offsetHeight))controls()[i]?.focus();
  }
  function open(next){
    if(active || !game.allowed() || document.querySelector('dialog[open]'))return false;
    if(game.exam() && ['look','photo'].includes(next))return false;
    scrollFocus=document.activeElement;
    source=game.enter();
    active=true;pane=next;
    achievements();game.studio(true);pace.setPhoto(true);climate.setPhoto(true);
    document.body.classList.add('clubOpen');
    render();
    clubBits=readClubPad();repeatAt=Infinity;
    dialog.classList.toggle('pad',!!(clubBits&1));
    dialog.showModal();
    (clubBits&1?dialog.querySelector('nav [aria-pressed=true]'):$('clubClose')).focus({preventScroll:true});
    if(clubBits&1)notify('方向鍵 選擇　A 確定　B 返回');
    return true;
  }
  function close(){
    if(!active)return;
    active=false;pending=false;waiting='';pointers.clear();
    dialog.close();dialog.classList.remove('grid','full','pad');
    document.body.classList.remove('clubOpen');
    canvas.style.filter='';game.camera.clearViewOffset();
    climate.setPhoto(false);pace.setPhoto(false);
    game.studio(false);game.leave(source,readClubPad());
    if(scrollFocus?.isConnected)scrollFocus.focus({preventScroll:true});
    save();
  }
  window.addEventListener('hashchange',close,true);
  for(const el of document.querySelectorAll('[data-club]'))el.onclick=()=>open(el.dataset.club);

  const orbit=$('clubOrbit'),pointers=new Map();
  function sliders(){
    if($('clubZoom'))$('clubZoom').value=String(Math.round(zoom*100));
    if($('clubPitch'))$('clubPitch').value=String(Math.round(pitch*180/Math.PI));
    for(const input of content.querySelectorAll('input[type=range]')){
      const value=input.nextElementSibling;
      value.textContent=input.value+value.textContent.replace(/^-?\d+/,'');
    }
  }
  const spread=()=>{
    const [a,b]=pointers.values();
    return Math.max(3,Math.hypot(a.x-b.x,a.y-b.y));
  };
  orbit.onpointerdown=e=>{
    orbit.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  };
  orbit.onpointermove=e=>{
    const last=pointers.get(e.pointerId);if(!last)return;
    const d=pointers.size===2?spread():0;
    if(!d){
      angle-=(e.clientX-last.x)*.009;
      pitch=clamp(pitch+(e.clientY-last.y)*.005,.053,1.52);
    }
    last.x=e.clientX;last.y=e.clientY;
    if(d)zoom=clamp(zoom*d/spread(),.68,1.7);
    sliders();
  };
  orbit.onpointerup=orbit.onpointercancel=orbit.onlostpointercapture=e=>pointers.delete(e.pointerId);
  orbit.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.68,1.7);sliders();};
  function preset(y,v){angle=y;pitch=v;zoom=1;focus=tilt=0;rerender();}
  $('clubFront').onclick=()=>preset(.79,.27);
  $('clubRear').onclick=()=>preset(2.61,.24);
  $('clubTop').onclick=()=>{preset(0,1.51);zoom=1.1;sliders();};
  $('clubHide').onclick=()=>{
    $('clubHide').textContent=dialog.classList.toggle('full')?'返回操作':'全景';
  };
  function capture(){
    const out=document.createElement('canvas');
    out.width=canvas.width;out.height=canvas.height;
    const ctx=out.getContext('2d'), w=out.width,h=out.height;
    ctx.filter=filters[filter];ctx.drawImage(canvas,0,0);ctx.filter='none';
    if(stamp){
      const gradient=ctx.createLinearGradient(0,h*.76,0,h);
      gradient.addColorStop(0,'#10132100');gradient.addColorStop(1,'#0b0f1ed9');
      ctx.fillStyle=gradient;ctx.fillRect(0,h*.76,w,h*.24);
      const size=Math.min(w*.065,h*.052);
      ctx.fillStyle='white';ctx.font='italic 900 '+size+'px sans-serif';
      ctx.fillText(game.model(),w*.04,h-size*1.65,w*.92);
      ctx.fillStyle='#8df5e0';ctx.font='bold '+(size*.53)+'px sans-serif';
      ctx.fillText((drive?'FORMOSA DRIVE':'PARK FORMOSA')+'   /   '+game.place(),w*.04,h-size*.71,w*.92);
    }
    const a=document.createElement('a');a.download=(drive?'Hualien-':'Formosa-')+Date.now()+'.png';
    a.href=out.toDataURL('image/png');a.click();
    book.photos++;const {newly}=achievements();save();
    notify((newly.length?'獲得勳章　'+newly.join(' · ')+'　':'')+'已匯出 '+w+' × '+h);
  }
  function renderFrame(){
    padMenu();
    if(!active)return;
    const {camera}=game;
    const w=innerWidth,h=innerHeight;
    const full=dialog.classList.contains('full');
    const dock=dialog.querySelector('.clubDock').getBoundingClientRect();
    const side=dock.left<2 && dock.top<2 && dock.height>=h*.95;
    const offsetX=full?0:side?dock.width*.5:0;
    const offsetY=full?0:side?0:dock.height*.5;
    const view=[w,h,canvas.width,canvas.height,offsetX,offsetY,pitch,angle,zoom,focus,tilt].join(',');
    if(!pending && view===lastView)return;
    lastView=view;
    const ratio=Math.min(1,Math.max(.32,(w-offsetX*2)/h),Math.max(.32,1-offsetY*2/h));
    camera.aspect=w/h;camera.near=.07;camera.fov=43;
    const y=game.yaw()+angle;
    const d=game.size()*zoom/ratio, a=d*Math.cos(pitch);
    const target=game.target(),cx=target.x,cy=target.y+game.eye()+focus,cz=target.z;
    camera.position.set(cx+Math.sin(y)*a,Math.max(target.y+.17,cy+Math.sin(pitch)*d),cz+Math.cos(y)*a);
    camera.lookAt(cx,cy,cz);camera.rotateZ(tilt*Math.PI/180);
    if(pending){
      // Render without the composition offset, using the same optical centre.
      camera.clearViewOffset();camera.updateProjectionMatrix();game.draw();
      try{capture();}catch{notify('無法儲存照片，請檢查瀏覽器下載權限');}
      pending=false;
    }
    camera.setViewOffset(w,h,-offsetX,offsetY,w,h);game.draw();
  }
  // A tap always gives the original full pedal. Dragging a captured touch
  // upward feathers that pedal without affecting the other finger's turn.
  for(const name of drive?['gas','brake']:['fwd','rev']){
    const btn=document.querySelector('.tb[data-k="'+name+'"]');
    let id=null, y=0;
    btn.addEventListener('pointerdown',e=>{
      delete btn.dataset.pressure;
      id=e.pointerId;y=e.clientY;
    });
    btn.addEventListener('pointermove',e=>{
      if(!pref.feather || game.exam() || e.pointerId!==id || !btn.classList.contains('act'))return;
      const value=1-clamp((y-e.clientY-9)/clamp(innerHeight*.15,65,112),0,.88);
      game.pedals[name]=value;
      if(value<.999)btn.dataset.pressure=Math.round(value*100)+'%';
      else delete btn.dataset.pressure;
    });
    btn.addEventListener('lostpointercapture',e=>{
      if(id===e.pointerId){delete btn.dataset.pressure;id=null;}
    });
  }
  apply('init');
  return {open,close,tick,record,resolve,label,updateLabels,frameTime,renderFrame,
    cycleLimit(){
      setLimit(limits[(limits.indexOf(pref.limit)+1)%limits.length]);
      return pref.limit;
    },
    yielded(){book.respond++;},
    get active(){return active;}, get pref(){return pref;}};
};
