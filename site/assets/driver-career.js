// One offline driver ledger for both games. Guest and mission vehicles keep
// their previous unlock rules and don't charge the player for running costs.
window.createCareer = function createCareer(game) {
  'use strict';
  const $=id=>document.getElementById(id);
  const {drive}=game, KEY='formosa.career';
  const cars={
    gt:['TW-9 GT','雙門跑車',0,0,'#2870ca'],
    kei:['KEI-02','都會小車',0,0,'#d83c3e'],
    coast:['TW-6 Coast','海岸旅行車',8600,0,'#18866d'],
    rs:['TW-7R Sprint','競技跑車',12500,0,'#e5e8ec'],
    trail:['TW-6X Trail','特別版 · 探險旅行車',15500,1,'#db721e'],
    apex:['TW-RS Apex','特別版 · 山道競技',21500,2,'#8342cb']
  };
  const ranks=['C 級 · 新手','B 級 · 熟練','A 級 · 專業','S 級 · 大師'];
  const levels=[0,300,900,2100];
  const parts=[
    ['power','引擎','加速推力',1000],['gears','變速箱','傳動反應',800],
    ['grip','輪胎','抓地力',750],['ride','懸吊','支撐力',850],['brakes','煞車','制動力',700]
  ];
  const fmt=n=>Math.round(n).toLocaleString('en-US');
  const money=n=>'$'+fmt(n);
  const num=(v,lo=0,hi=1e9)=>Math.min(hi,Math.max(lo,Number.isFinite(v)?v:lo));
  const today=()=>Math.floor((Date.now()+28800000)/86400000);
  const week=()=>Math.floor((today()+3)/7);
  function makeCar(used=false){
    return {km:used?231.8:0,fuel:used?62:100,wear:used?30:0,dirt:used?46:0,damage:used?12:0,mods:{}};
  }
  const initial=()=>({version:1,cash:12000,xp:0,km:0,garage:{gt:makeCar(),kei:makeCar()},
    day:{},week:{},history:[],fines:0});
  function parse(value){
    if(!value||value.version!==1||!value.garage?.gt||!value.garage.kei||
      !Number.isFinite(value.cash)||!Number.isFinite(value.xp)||!Array.isArray(value.history))
      throw Error('生涯存檔格式不完整');
    const out=initial();
    for(const k of ['cash','xp','km','fines'])out[k]=num(value[k]);
    for(const k of ['day','week']){
      const d=value[k];
      if(d)out[k]={date:num(d.date),runs:num(d.runs),clean:num(d.clean),km:num(d.km),collected:d.collected===true};
    }
    for(const id of Object.keys(cars)){
      const v=value.garage[id];if(!v)continue;
      const data=out.garage[id]=makeCar();
      data.km=num(v.km);
      for(const k of ['fuel','wear','dirt','damage'])data[k]=num(v[k],0,100);
      for(const [k] of parts)if(v.mods?.[k])data.mods[k]=Math.floor(num(v.mods[k],0,3));
    }
    out.history=value.history.slice(0,48).map(item=>({when:num(item.when,0,9e12),label:String(item.label).slice(0,96),
      cash:num(item.cash,-1e7,1e7),xp:num(item.xp)}));
    return out;
  }
  let saved='',unavailable=false,dirty=false,profile=initial(),nextFlush=5;
  function read(){
    try{
      saved=localStorage.getItem(KEY)||'';
      if(saved)profile=parse(JSON.parse(saved));
      unavailable=false;
    }catch{unavailable=true;}
  }
  read();
  function flush(){
    if(!dirty||unavailable)return;
    try{
      const data=JSON.stringify(profile);
      localStorage.setItem(KEY,data);saved=data;dirty=false;nextFlush=5;
    }catch{unavailable=true;}
  }
  function rollover(){
    for(const [k,date] of [['day',today()],['week',week()]]){
      if(profile[k].date!==date)profile[k]={date,runs:0,km:0,clean:0,collected:false};
    }
  }
  const level=()=>levels.filter(v=>profile.xp>=v).length-1;
  const guests={};let selected=game.id(),openTab='garage',room=null;
  const guest=id=>guests[id]??(guests[id]=makeCar());
  const mine=id=>profile.garage[id];
  const activeId=()=>game.loan()?'loan-'+game.id():game.id();
  const vehicle=()=>mine(activeId())||guest(activeId());
  const tune={power:1,brakes:1,ride:1,grip:1,gears:1,damage:0,dirt:0};
  function refresh(){
    const v=vehicle();
    for(const [id] of parts)tune[id]=1+(v.mods[id]||0)*.03;
    tune.damage=v.damage;tune.dirt=v.dirt;
    if(v.fuel<=0)tune.power*=.55;
    tune.power*=1-.0012*v.wear-.0015*v.damage;
    tune.brakes*=1-.00085*v.wear;
    tune.grip*=1-.0006*v.wear;
    const badge=$('careerBalance');if(badge)badge.textContent=money(profile.cash);
  }
  window.careerTune=()=>tune;
  function entry(label,cash,xp=0){
    const amount=Math.round(Math.max(cash,-profile.cash));
    profile.cash+=amount;profile.xp+=xp;
    profile.history.unshift({when:Date.now(),label,cash:amount,xp});
    profile.history.length=Math.min(48,profile.history.length);
    dirty=true;flush();refresh();
    return amount;
  }
  function reward({label,stars=1,clean=false}){
    if(game.exam()||game.practice())return '';
    rollover();
    const amount=400+Math.floor(num(stars,1,3))*310+(clean?260:0)+Math.round(num(game.bonus(),0,5000));
    const xp=40+Math.floor(num(stars,1,3))*25+(clean?25:0);
    for(const d of [profile.day,profile.week]){d.runs++;if(clean)d.clean++;}
    entry(label,amount,xp);
    return '　+'+money(amount)+' · '+xp+' XP';
  }
  let prevId='',impactDelay=0,units=0;
  function tick(dt,speed,wet=0){
    const id=activeId();
    if(id!==prevId){refresh();prevId=id;}
    impactDelay=Math.max(0,impactDelay-dt);
    const km=num(Math.abs(speed),0,160)*dt*.001;
    if(km>0 && !game.exam()){
      const v=vehicle();
      if(mine(id)){
        v.km+=km;v.fuel=Math.max(0,v.fuel-km*(2.8+Math.abs(speed)*.038));
        v.wear=Math.min(100,v.wear+km*1.1);
      }
      v.dirt=Math.min(100,v.dirt+km*(4+wet*13));
      if(!game.practice()){
        rollover();
        const earned=(profile.km%1)+km>=1;
        profile.km+=km;profile.day.km+=km;profile.week.km+=km;
        if(earned)entry('行駛里程 · '+Math.floor(profile.km)+' km',160,15);
      }
      dirty=true;units+=km;
      if(units>.025){refresh();units=0;}
    }
    if((nextFlush-=dt)<0 && dirty)flush();
  }
  function fine(reason,amount){
    if(game.exam()||game.practice())return 0;
    profile.fines++;
    return -entry('罰單 · '+reason,-amount);
  }
  function impact(speed,x,z,other){
    if(game.exam()||impactDelay>0)return;
    impactDelay=1;
    const v=vehicle(),ours=!other||game.fault(other);
    const damage=Math.round(num(speed*1.4,2,38)*(ours?1:.18));
    v.damage=Math.min(100,v.damage+damage);
    if(mine(activeId())&&!game.practice()){
      entry((other?(ours?'碰撞主責':'遭追撞 · 保險分攤'):'擦撞')+' · 車損 +'+damage+'%',0);
      if(drive && other)game.notice(ours?'碰撞主責':'對方主責','預估維修費 '+money(28*damage));
    }
    refresh();
  }
  window.careerImpact=impact;
  function changeCar(){refresh();}
  addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
  addEventListener('storage',e=>{
    if(e.key!==KEY||!e.newValue||e.newValue===saved)return;
    try{
      const next=parse(JSON.parse(e.newValue));
      // Apply outstanding local distance, without rolling back a purchase in the other game.
      if(dirty && saved){
        const prior=parse(JSON.parse(saved));
        next.km+=Math.max(0,profile.km-prior.km);
        for(const id of Object.keys(cars)){
          const a=prior.garage[id],b=profile.garage[id],c=next.garage[id];
          if(a&&b&&c)for(const k of ['km','wear','dirt','fuel'])c[k]=num(c[k]+b[k]-a[k],0,k==='km'?1e9:100);
        }
      }
      const changed=Object.keys(next.garage).join()!==Object.keys(profile.garage).join();
      saved=e.newValue;profile=next;refresh();
      if(changed)game.refresh?.(profile.garage);
      if(panel.open&&(!room||changed))render();
    }catch{}
  });
  // Only game keys are backed up. Never merge an imported object into state.
  const saveKey=/^(park|formosa)\.(?:academy|advanced|beam|best2|cam|career|chassis|closeRange|clubOptions|coach|coachExam|daily|district|examBest|fails2|fares|harbor|hints|jobs|journal|liv|map|paceEnabled|pace\.v1|practice|priorWins|rally|realCab|sound|stamps|stars2|time|total|tour|trailer|tripDay|trips|tutDone|veh|weather|yard|roads|rivals|city|duels|dayCycle|livery|(?:atelier|paint|pb|livery)\.[a-zA-Z0-9_-]+)$/;
  function exportGame(){
    dirty=true;flush();
    const values={};
    for(const key of Object.keys(localStorage))if(saveKey.test(key))values[key]=JSON.parse(localStorage.getItem(key));
    values[KEY]=profile;
    const file=new Blob([JSON.stringify({game:'formosa-single-v1',values})],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='Formosa-'+new Date().toISOString().slice(0,10)+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  function validate(value,depth=0){
    if(depth>12)throw Error('資料層數異常');
    if(typeof value==='string'&&(/[<>\x00]/.test(value)||value.length>3e6))throw Error('資料格式不符');
    if(typeof value==='number'&&!Number.isFinite(value))throw Error('數字格式不符');
    if(value && typeof value==='object'){
      if(Array.isArray(value)){for(const v of value)validate(v,depth+1);}
      else for(const [k,v] of Object.entries(value)){
        if(!/^[\w.:-]{1,120}$/.test(k)||['__proto__','constructor','prototype'].includes(k))throw Error('欄位格式不符');
        validate(v,depth+1);
      }
    }
  }
  function importGame(file){
    if(!file)return;
    if(file.size>10*1024*1024)return notify('檔案上限 10 MB');
    file.text().then(text=>{
      const data=JSON.parse(text),values=data.values;
      if(data.game!=='formosa-single-v1'||!values?.[KEY]||!panel.open)throw Error();
      validate(values);
      values[KEY]=parse(values[KEY]);
      for(const [k,v] of Object.entries(values)){
        if(!saveKey.test(k)||v==null)throw Error();
        if(/\.(trips|stamps|journal|academy|advanced|district|tour|harbor|daily|rally|fares|trailer|stars2|clubOptions)$/.test(k) && typeof v!=='object')throw Error();
        if(k.endsWith('pace.v1')&&!Array.isArray(v))throw Error();
        if(k.endsWith('journal')&&!(Array.isArray(v.awards)&&Array.isArray(v.runs)))throw Error();
      }
      if(!confirm('匯入 '+money(values[KEY].cash)+' · '+fmt(values[KEY].xp)+' XP 的存檔？會取代兩款遊戲的本機進度，並重新載入。'))return;
      const before=Object.keys(localStorage).filter(k=>saveKey.test(k)).map(k=>[k,localStorage.getItem(k)]);
      try{
        for(const [k] of before)localStorage.removeItem(k);
        for(const [k,v] of Object.entries(values))localStorage.setItem(k,JSON.stringify(v));
      }catch{
        for(const k of Object.keys(values))localStorage.removeItem(k);
        for(const [k,v] of before)localStorage.setItem(k,v);
        notify('儲存空間不足，已還原原存檔');return;
      }
      dirty=false;location.reload();
    }).catch(()=>notify('無法讀取這份遊戲存檔，未修改進度'));
  }
  const panel=document.createElement('dialog');panel.id='career';panel.setAttribute('aria-label','單人生涯');
  const tabs={garage:'收藏車庫',market:'車市',shop:'性能工坊',goals:'駕照任務',save:'帳本與存檔'};
  panel.innerHTML=`<div class="crShell">
    <header><div><small>FORMOSA　/　CAREER</small><strong id="crRank"></strong></div>
    <b id="crMoney"></b><button id="careerClose" aria-label="關閉生涯">×</button></header>
    <nav>${Object.entries(tabs).map(([id,label])=>'<button data-page="'+id+'">'+label+'</button>').join('')}</nav>
    <main>
      <section id="crGallery"><div id="crModel"></div>
      <div class="crBadge"><small id="crStatus"></small><strong id="crName"></strong><span id="crInfo"></span></div>
      <button id="crPrev" aria-label="上一款">‹</button><button id="crNext" aria-label="下一款">›</button>
      <button id="crWalk">走進車庫</button></section>
      <section id="crContent"></section>
    </main>
    <output id="crNotice" hidden></output>
    </div>`;
  document.body.append(panel);
  const box=$('crContent'),gallery=$('crGallery');
  const create=(parent,tag,text,cls='')=>{
    const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
  };
  function btn(parent,id,label,fn,disabled=false,cls=''){
    const b=create(parent,'button',label,cls);b.dataset.cr=id;b.disabled=disabled;b.onclick=fn;return b;
  }
  let timer;
  function notify(message){
    const o=$('crNotice');o.textContent=message;o.hidden=false;clearTimeout(timer);
    timer=setTimeout(()=>o.hidden=true,3100);
  }
  function spend(label,price,action){
    if(price>profile.cash)return notify('餘額不足，完成旅程或停車任務可以賺取獎金。');
    action();entry(label,-price);render();notify(label+'　−'+money(price));
  }
  const resale=id=>{
    const v=mine(id);
    return Math.floor(cars[id][2]*.46*(1-.003*v.wear-.005*v.damage)+parts.reduce((sum,[k,,,cost])=>sum+(v.mods[k]||0)*cost*.18,0));
  };
  function offer(id,used){
    const info=cars[id],price=Math.round(info[2]*(used?.61:1));
    if(mine(id)||level()<info[3])return;
    spend('購入'+(used?'中古車':'新車')+' · '+info[0],price,()=>{
      profile.garage[id]=makeCar(used);
      game.refresh?.(profile.garage);openTab='garage';
    });
  }
  const serviceRows=v=>[
    ['fuel','加油',Math.ceil((100-v.fuel)*4),()=>v.fuel=100],
    ['repair','修復車損',Math.ceil(v.damage*28),()=>v.damage=0],
    ['service','定期保養',Math.ceil(v.wear*14),()=>v.wear=0],
    ['wash','洗車',Math.ceil(v.dirt*1.5),()=>v.dirt=0]
  ];
  function price(id,type,discount){
    const [, ,amount]=serviceRows(mine(id)||guest(id)).find(([key])=>key===type);
    return mine(id)?Math.round(amount*(discount?.6:1)):0;
  }
  function service(id,type,discount=false){
    const v=mine(id)||guest(id);
    const [,name,price,apply]=serviceRows(v).find(([key])=>key===type);
    const fee=mine(id)?Math.round(price*(discount?.6:1)):0;
    if(fee>profile.cash){
      if(type==='fuel'&&v.fuel<8){v.fuel=8;entry('道路救援 · 緊急補油',0);return '已補應急油量 8%';}
      return '餘額不足';
    }
    apply();entry(name+' · '+(cars[id]?.[0]||'公用車'),-fee);
    return name+'完成　−'+money(fee);
  }
  function change(id){
    if(room?.walking)room.walk(false);
    selected=id;render(true);
  }
  function cycle(n){
    const ids=options();
    change(ids[(ids.indexOf(selected)+n+ids.length)%ids.length]);
  }
  const options=()=>Object.keys(cars).filter(id=>openTab==='market'?cars[id][2]:mine(id));
  function line(parent,title,end){
    const row=create(parent,'div','','crLine');create(row,'span',title);create(row,'b',end);return row;
  }
  function gauge(title,value,text){
    line(box,title,text);
    const p=create(box,'progress','');p.max=100;p.value=Math.min(100,Math.max(0,value));
  }
  function render(reset=false){
    rollover();refresh();
    $('crRank').textContent=ranks[level()]+'　·　'+fmt(profile.xp)+' XP';
    $('crMoney').textContent=money(profile.cash);
    for(const b of panel.querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',b.dataset.page===openTab);
    const withModel=['garage','market','shop'].includes(openTab);
    gallery.hidden=!withModel;
    panel.classList.toggle('crWide',!withModel);
    const scroll=reset?0:box.scrollTop;
    box.replaceChildren();
    if(unavailable)create(box,'p','瀏覽器無法儲存，離開前請匯出存檔。','crWarn');
    if(withModel){
      const ids=options();
      if(!ids.includes(selected))selected=ids[0];
      const id=selected,v=mine(id),[name,desc,price,rank]=cars[id];
      $('crName').textContent=name;
      $('crStatus').textContent=(v?'OWNED':'DEALER')+'　 /　0'+(ids.indexOf(id)+1)+'　—　0'+ids.length;
      $('crInfo').textContent=desc+'　·　'+(id==='gt'?'兩款共用':id==='kei'?'停好停滿':'花蓮自由駕駛');
      $('crWalk').hidden=openTab==='market';
      if(!room)room=window.createCollection(game,$('crModel'),cars);
      room.select(id,profile.garage);
      const list=create(box,'div','','crCars');
      for(const k of ids)btn(list,k,cars[k][0],()=>change(k),false,k===id?'current':'');
      if(openTab==='market'){
        create(box,'h3',v?'已收藏':name+' · '+desc);
        if(!v){
          if(level()<rank)create(box,'p','取得 '+ranks[rank]+' 駕照可購買。','crWarn');
          const locked=level()<rank;
          btn(box,'new','全新交車　'+money(price),()=>offer(id,false),locked,'action');
          btn(box,'used','購入中古車　'+money(price*.61),()=>offer(id,true),locked);
          create(box,'p','中古車里程 231.8 km，車損 12%，耗損 30%，油量 62%。性能改裝另計。');
          create(box,'p',id==='apex'?'強化制動和抓地，適合連續髮夾彎。':id==='trail'?'車頂探照燈、越野行李架和穩定的出彎反應。':'原本的車仍可借用。購入後可改裝性能、保養和轉售。');
        }else pageButton('garage','前往收藏車庫');
      }else if(openTab==='garage'){
        const usable=game.canSelect(id);
        const current=game.id()===id;
        line(box,'里程',v.km.toFixed(2)+' km');
        gauge('油量',v.fuel,Math.round(v.fuel)+'%');
        gauge('車身完整度',100-v.damage,Math.ceil(100-v.damage)+'%');
        gauge('機件狀態',100-v.wear,Math.ceil(100-v.wear)+'%');
        if(usable)btn(box,'choose',current?'目前座駕':'選用這台車',()=>{game.select(id);refresh();render();notify('已選擇 '+name);},current,'action');
        else create(box,'p',game.title()?'這台車可在另一款遊戲使用。':'回主畫面後可換車。');
        pageButton('shop','性能改裝與保養');
        if(price && !current && game.title()){
          const amount=resale(id);
          btn(box,'sell','出售　+'+money(amount),()=>{
            if(!confirm('確定以 '+money(amount)+' 出售 '+name+'？改裝零件也會一起出售。'))return;
            delete profile.garage[id];entry('出售 · '+name,amount);selected='gt';game.refresh?.(profile.garage);render();
          },false,'subtle');
        }
      }else shop(v);
    }else if(openTab==='goals')goals();else saves();
    box.scrollTop=scroll;
  }
  function pageButton(key,label){btn(box,'to-'+key,label,()=>tab(key));}
  function shop(v){
    for(const [id,title,desc,base] of parts){
      const n=v.mods[id]||0,price=base*(n+1);
      const row=create(box,'div','','crPart');
      const descBox=create(row,'div','');
      create(descBox,'strong',title+'　'+n+' / 3');create(descBox,'small',desc+' +'+3*n+'%');
      btn(row,id,n===3?'滿級':'+3%　'+money(price),()=>{
        spend(title+' 升級',price,()=>v.mods[id]=n+1);
      },n>=3);
    }
    create(box,'h3','維護座駕');
    for(const [type,name,price] of serviceRows(v)){
      btn(box,type,name+'　'+(price?money(price):'已完成'),()=>{
        const msg=service(selected,type);render();notify(msg);
      },!price);
    }
    create(box,'p','車損、耗損及空油箱會降低動力。到花蓮實體店家下車操作，可享六折。指定任務車和場考使用標準設定。');
  }
  function goals(){
    const next=levels[level()+1];
    create(box,'h3','單人駕照　/　'+ranks[level()]);
    gauge(next?'下一級 · '+ranks[level()+1]:'最高等級',next?profile.xp/next*100:100,fmt(profile.xp)+(next?' / '+fmt(next):'')+' XP');
    create(box,'p','停車與花蓮共用駕照。完賽及無失誤駕駛可獲獎金和經驗。每累積 1 km 加 $160 和 15 XP。');
    for(const [key,title,cash,xp] of [['day','每日出勤',900,60],['week','本週挑戰',3800,240]]){
      const d=profile[key],daily=key==='day',ok=daily?d.runs>=1:(d.clean>=3&&d.km>=3);
      create(box,'h3',title+'　+'+money(cash)+'　·　'+xp+' XP');
      if(daily)gauge('完成任一正式挑戰',100*d.runs,Math.min(d.runs,1)+' / 1');
      else{
        gauge('無輔助停車或零罰時完賽',100*d.clean/3,Math.min(d.clean,3)+' / 3');
        gauge('累計里程',d.km*100/3,Math.min(3,d.km).toFixed(2)+' / 3 km');
      }
      btn(box,key,d.collected?'已領取':ok?'領取獎金':'尚未達成',()=>{
        const date=daily?today():week();
        if(date===d.date && ok && !d.collected){d.collected=true;entry(title,cash,xp);}
        render();
      },!ok||d.collected,'action');
    }
    create(box,'p','依台灣時間每日零點及週一零點更新。B 級開放 TW-6X Trail，A 級開放 TW-RS Apex。');
  }
  function saves(){
    create(box,'h3','本機存檔　/　兩款共用');
    line(box,'總里程 '+profile.km.toFixed(2)+' km','罰單 '+profile.fines+' 張');
    create(box,'p','匯出兩款遊戲的生涯、關卡成績、車輛、最佳車影與操作設定。匯入前請先備份並關閉其他遊戲分頁。');
    const actions=create(box,'div','','crTools');
    btn(actions,'export','匯出 JSON',exportGame,false,'action');
    const input=create(box,'input','');input.type='file';input.accept='.json,application/json';input.hidden=true;
    input.onchange=()=>{importGame(input.files[0]);input.value='';};
    btn(actions,'import','匯入存檔',()=>input.click());
    create(box,'h3','最近收支');
    if(!profile.history.length)create(box,'p','首筆資金 $12,000。完成挑戰後，收入會記在這裡。');
    for(const item of profile.history){
      const row=line(box,item.label,(item.cash>0?'+':'')+money(item.cash)+(item.xp?' · '+item.xp+' XP':''));
      row.title=new Date(item.when).toLocaleString('zh-TW');
      if(item.cash<0)row.classList.add('crWarn');
    }
  }
  function tab(k){
    if(!Object.hasOwn(tabs,k))return;
    if(room?.walking)room.walk(false);
    openTab=k;render(true);
  }
  function open(k){
    if(panel.open||!game.allowed()||document.querySelector('dialog[open]'))return;
    flush();rollover();game.release();
    selected=game.id();if(!cars[selected])selected='gt';
    $('crNotice').hidden=true;
    panel.showModal();tab(k||'garage');$('careerClose').focus();
  }
  function close(){
    if(!panel.open)return;
    if(room?.walking){room.walk(false);return;}
    panel.close();flush();game.release();game.resume?.();
    if(location.hash==='#career')history.replaceState(null,'',location.pathname+location.search);
  }
  function frame(dt){
    if(!panel.open)return false;
    if(!gallery.hidden)room?.frame(dt);
    return true;
  }
  const launch=$('careerOpen');
  launch.onclick=()=>open();$('pCareer').onclick=()=>open();
  $('careerClose').onclick=close;
  panel.oncancel=e=>{e.preventDefault();close();};
  for(const b of panel.querySelectorAll('[data-page]'))b.onclick=()=>tab(b.dataset.page);
  $('crPrev').onclick=()=>cycle(-1);$('crNext').onclick=()=>cycle(1);
  $('crWalk').onclick=()=>room.walk(!room.walking);
  for(const name of ['keydown','keyup'])addEventListener(name,e=>{
    if(!panel.open)return;
    e.stopImmediatePropagation();
    if(e.key==='Escape'){e.preventDefault();if(name==='keydown'&&!e.repeat)close();return;}
    if(room?.walking){room.key(e.code,name==='keydown');if(e.code.startsWith('Arrow'))e.preventDefault();}
  },true);
  const update=()=>{if(location.hash==='#career')open();};
  addEventListener('hashchange',update);
  if(location.hash==='#career')queueMicrotask(update);
  refresh();rollover();
  return {frame,tick,flush,reward,service,price,fine,open,changeCar,vehicle,impact,
    get owned(){return !!mine(activeId());},get active(){return panel.open;},
    has:id=>!!mine(id),get cash(){return profile.cash;},get id(){return activeId();}};
};

// Shared walking input. Drag the view to look, use the four buttons or WASD
// to walk. Local bindings keep the driving controls released while on foot.
window.walkPad=function walkPad(host){
  const pad=document.createElement('div');pad.className='walkPad';pad.hidden=true;
  const keys={},directions=[['W','↑','前進'],['A','←','左移'],['S','↓','後退'],['D','→','右移']];
  let yaw=0,pitch=0,drag;
  for(const [letter,arrow,title] of directions){
    const b=document.createElement('button');b.type='button';b.textContent=arrow;
    b.setAttribute('aria-label',title);const key='Key'+letter;
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys[key]=true;};
    b.onlostpointercapture=()=>keys[key]=false;pad.append(b);
  }
  host.append(pad);
  function release(){for(const k in keys)keys[k]=false;drag=null;}
  window.addEventListener('blur',release);
  host.addEventListener('pointerdown',e=>{
    if(e.target.closest('button'))return;
    host.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,id:e.pointerId};
  });
  host.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    yaw+=(e.clientX-drag.x)*.007;
    pitch=Math.max(-.66,Math.min(.5,pitch-(e.clientY-drag.y)*.005));
    drag.x=e.clientX;drag.y=e.clientY;
  });
  host.addEventListener('lostpointercapture',()=>drag=null);
  return {key(k,value){keys[k]=value;},release,
    set(a,on){release();pad.hidden=!on;yaw=a;pitch=0;},
    get yaw(){return yaw;},get pitch(){return pitch;},
    step(dt){
      yaw+=((keys.ArrowLeft?1:0)-(keys.ArrowRight?1:0))*dt*1.93;
      const z=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
      const x=(keys.KeyA?1:0)-(keys.KeyD?1:0);
      const s=dt*3/Math.max(1,Math.hypot(x,z)),c=Math.cos(yaw),t=Math.sin(yaw);
      return [(x*c+z*t)*s,(z*c-x*t)*s];
    }
  };
};
window.careerEdition=function(THREE,id,parent){
  if(!['trail','apex'].includes(id))return;
  const trim=new THREE.MeshStandardMaterial({color:'#1b2030',roughness:.39,metalness:.75});
  const accent=new THREE.MeshStandardMaterial({color:id==='trail'?'#ffb936':'#69ffeb',metalness:.4});
  const beam=new THREE.MeshBasicMaterial({color:'#e6fcff'});
  function box(x,y,z,w,h,d,mat=trim){
    const part=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    part.position.set(x,y,z);parent.add(part);
  }
  for(const d of [-1,1]){
    box(d*.965,.245,0,.085,.06,1.95);box(d*.985,.255,0,.065,.021,1.97,accent);
    if(id==='trail'){
      box(d*.592,1.68,0,.08,.076,2.46);
      box(d*.622,1.776,.844,.07,.23,.083);
    }else{
      box(d*.491,1.21,-1.94,.055,.35,.107);
      box(d*.977,1.413,-1.98,.025,.254,.547,accent);
      box(d*.852,.232,2.081,.339,.041,.564,accent);
    }
  }
  if(id==='trail'){
    box(0,1.852,.85,1.35,.14,.12);
    for(let j=-5;j<=5;j++)box(j*.109,1.852,.927,.083,.08,.04,beam);
    for(let j=0;j<4;j++)box(0,1.68,j*.56-.99,1.412,.054,.11);
    box(0,.655,2.384,1.025,.09,.095);
    for(const d of [-1,1])box(d*.45,.535,2.388,.075,.41,.073);
  }else{
    box(0,1.374,-1.98,1.957,.05,.396);
    box(0,1.397,-2.148,1.951,.037,.06,accent);
    for(let j=-3;j<=3;j++)box(j*.16,.271,-2.17,.02,.22,.46);
  }
};
window.createCollection=function createCollection(game,host,models){
  const T=game.THREE;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,1,.045,70);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));
  host.append(renderer.domElement);
  const pad=window.walkPad(host),cache=new Map(),placed=[];
  let walking=false,focus='',x=0,z=0,oldW=0,oldH=0;
  const mat=(color,lit)=>lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.56,metalness:.28});
  const mint=mat('#77ffdc',true),stripe=mat('#697f92'),wall=mat('#263043'),floor=mat('#394858'),dark=mat('#101522'),light=mat('#f3fbff',true);
  const unit=new T.BoxGeometry(1,1,1);
  const box=(x,y,z,w,h,d,m)=>{
    const o=new T.Mesh(unit,m);o.position.set(x,y,z);o.scale.set(w,h,d);scene.add(o);return o;
  };
  function sign(label,x,y,z,width,height,reverse=false){
    const c=document.createElement('canvas');c.width=1024;c.height=128;
    const g=c.getContext('2d');g.font='italic 900 96px system-ui';g.fillStyle='#afd4e8';
    g.textAlign='center';g.fillText(label,512,98,1000);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
    const m=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:t,transparent:true}));
    m.position.set(x,y,z);if(reverse)m.rotation.y=Math.PI;scene.add(m);return m;
  }
  scene.background=new T.Color('#1b2939');scene.fog=new T.FogExp2('#132432',.025);
  scene.add(new T.HemisphereLight('#d7eaff','#bfc6d9',1.8));
  const key=new T.DirectionalLight('#fff4d3',2.9);key.position.set(5,9,3);scene.add(key);
  const fill=new T.DirectionalLight('#66ddff',2.2);fill.position.set(-5,3,-4);scene.add(fill);
  const sky=document.createElement('canvas');sky.width=512;sky.height=256;
  const g=sky.getContext('2d');g.fillStyle='#253444';g.fillRect(0,0,512,256);
  g.fillStyle='#bad1df';g.fillRect(0,40,512,59);g.fillStyle='#ffffff';
  for(let n=0;n<8;n++)g.fillRect(n*64,39,50,12);
  g.fillStyle='#6db3c3';g.fillRect(0,124,512,3);
  scene.environment=new T.CanvasTexture(sky);scene.environment.colorSpace=T.SRGBColorSpace;
  scene.environment.mapping=T.EquirectangularReflectionMapping;
  box(0,-.12,0,28,.24,21,floor);box(0,5.15,0,28,.3,21,dark);
  for(let k=-6;k<=6;k++)box(k*2,0,0,.02,.009,21,wall);
  for(let k=-4;k<=4;k++)box(0,0,k*2,28,.01,.023,wall);
  for(const d of [-1,1]){
    box(0,2.5,d*10.5,28,5,.3,wall);box(d*14,2.5,0,.3,5,21,wall);
    box(0,1,d*10.32,28,.107,.04,mint);
    box(d*13.8,2.9,0,.12,.054,21,mint);
    for(let k=-3;k<=3;k++)box(k*4,2.5,d*10.11,.25,5,.38,dark);
    sign('FORMOSA    /    MOTOR WORKS',0,3.11,d*10.06,12,1.25,d>0);
    for(let j=-3;j<=3;j++)box(d*13.77,2.65,j*2.8,.14,3.4,.23,dark);
  }
  for(let k=-3;k<=3;k++){
    box(k*4,4.8,0,.16,.38,21,wall);
    for(const d of [-1,1])box(k*4+d*.49,4.78,0,.16,.09,20,light);
  }
  const podium=new T.Group();scene.add(podium);
  const disk=new T.Mesh(new T.CylinderGeometry(3.35,3.5,.12,96),dark);disk.position.y=.04;podium.add(disk);
  for(const r of [3.14,3.23]){
    const ring=new T.Mesh(new T.RingGeometry(r,r+.025,96),r<3.2?stripe:mint);
    ring.rotation.x=-Math.PI/2;ring.position.y=.102;podium.add(ring);
  }
  const rail=[];
  for(const d of [-1,1])for(let i=-1;i<=1;i++){
    const X=i*6,Z=d*6;
    for(const side of [-1,1])box(X+side*1.88,.01,Z,.07,.01,5.8,stripe);
    box(X,.01,Z+d*2.9,3.82,.016,.082,mint);
    rail.push({x:X,z:Z,yaw:d===1?Math.PI:0});
  }
  function get(id){
    if(!cache.has(id)){
      const model=game.build(id,models[id][4]);
      const root=model.root;scene.add(root);
      root.traverse(o=>o.layers.enable(0));
      cache.set(id,model);
    }
    const model=cache.get(id);model.root.visible=true;
    model.paint.color.set(game.color(id)||models[id][4]);return model.root;
  }
  function arrange(){
    placed.length=0;
    for(const m of cache.values())m.root.visible=false;
    podium.visible=!walking;
    if(!walking){
      const o=get(focus);o.position.set(0,.11,0);o.rotation.y=0;
    }else{
      const ids=[focus,...Object.keys(owned).filter(k=>k!==focus)];
      for(const [i,id] of ids.entries()){
        const {x,z,yaw}=rail[[4,3,5,1,0,2][i]],o=get(id);
        o.position.set(x,.02,z);o.rotation.y=yaw;placed.push({x,z,id});
      }
    }
  }
  let owned;
  function select(id,garage){
    const updated=focus!==id;
    focus=id;owned=garage;
    if(updated&&!walking)pad.set(.79,false);
    arrange();
  }
  function walk(on){
    document.getElementById('crNotice').hidden=true;
    walking=on;
    oldW=0;x=1.98;z=-1.72;pad.set(on?-.25:.79,on);
    document.getElementById('career').classList.toggle('walk',on);
    document.getElementById('crWalk').textContent=on?'離開展間':'走進車庫';
    arrange();
    if(!on)document.getElementById('crName').textContent=models[focus][0];
    document.getElementById('crInfo').textContent=on?'拖曳環顧 · WASD 或方向鍵移動':models[focus][1];
  }
  function frame(dt){
    const w=host.clientWidth,h=host.clientHeight;
    if(!(w&&h))return;
    if(w!==oldW||h!==oldH){
      renderer.setSize(w,h,false);camera.aspect=w/h;oldW=w;oldH=h;
      camera.fov=walking?72:48;camera.updateProjectionMatrix();
    }
    if(walking){
      const [dx,dz]=pad.step(dt);
      const safe=(a,b)=>Math.abs(a)<13.4&&Math.abs(b)<9.9&&!placed.some(p=>Math.abs(a-p.x)<1.33&&Math.abs(b-p.z)<2.73);
      if(safe(x+dx,z))x+=dx;if(safe(x,z+dz))z+=dz;
      camera.position.set(x,1.54,z);
      camera.lookAt(x+Math.sin(pad.yaw),1.40+pad.pitch,z+Math.cos(pad.yaw));
      const nearest=placed.reduce((a,b)=>Math.hypot(x-a.x,z-a.z)<Math.hypot(x-b.x,z-b.z)?a:b);
      document.getElementById('crName').textContent=models[nearest.id][0]+' · '+owned[nearest.id].km.toFixed(1)+' km';
    }else{
      const r=Math.max(6.54,7.08/camera.aspect),e=.249+pad.pitch*.27;
      camera.position.set(Math.sin(pad.yaw)*r,1+e*r,Math.cos(pad.yaw)*r);
      camera.lookAt(0,1.05,0);
    }
    renderer.render(scene,camera);
  }
  return {select,frame,walk,key:pad.key,get walking(){return walking;}};
};
