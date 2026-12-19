(()=>{
// Skyledger Archipelago — game state, flight model, screens, input.
// 144 procedurally generated courses over 12 islands, 9 aircraft, 4 modes
// (Ring Race, Time Trial, Landing Challenge, Cargo Delivery) + Free Flight.
'use strict';
const D=window.SkyData,{ISLANDS,AIRCRAFT,MODES,COURSES,terrainHeight,runwayOf,clamp,lerp}=D;
const $=id=>document.getElementById(id);
const canvas=$('game'),ctx=canvas.getContext('2d');
let W=1280,H=720;
const store={
  get(k,d){try{const v=localStorage.getItem('skyledger.'+k);return v?JSON.parse(v):d;}catch(e){return d;}},
  set(k,v){try{localStorage.setItem('skyledger.'+k,JSON.stringify(v));}catch(e){}}
};
const S={
  screen:'title',course:COURSES[0],aircraft:AIRCRAFT[3],aircraftIdx:3,
  weather:'Golden Hour',camera:'chase',ringIdx:0,time:0,score:0,particles:[],
  selIsland:0,selMode:'all',selCourse:0,paused:false,finished:false,crashed:false,
  msg:'',msgUntil:0,splitMsg:'',autopilot:true,shotMode:false,
  settings:Object.assign({sound:true,quality:'high',invertY:false,mouseSteer:false},store.get('settings',{})),
  progress:store.get('progress',{best:{},medals:{},flights:0,landings:0,rings:0}),
  plane:{x:0,y:420,z:0,yaw:0,pitch:0,roll:0,heading:0,speed:56,throttle:0.65,vspeed:0},
  wind:{dir:0,speed:0},keys:{},mouse:{x:0,y:0,down:false},
};
function saveProgress(){store.set('progress',S.progress);}
function saveSettings(){store.set('settings',S.settings);SkyAudio.setMuted(!S.settings.sound);}
function fmtTime(s){const m=Math.floor(s/60),ss=(s%60);return m+':'+(ss<10?'0':'')+ss.toFixed(1);}
function medalFor(course,time){
  if(time<=course.par*0.82)return'🥇 Gold';
  if(time<=course.par)return'🥈 Silver';
  if(time<=course.par*1.3)return'🥉 Bronze';
  return'—';
}
function showMsg(txt,secs){S.msg=txt;S.msgUntil=performance.now()/1000+(secs||2.2);
  const el=$('msg');el.textContent=txt;el.style.opacity=1;}
// ---------------- flight setup ----------------
function placePlane(x,y,z,yaw,speed,throttle){
  Object.assign(S.plane,{x,y,z,yaw,pitch:0,roll:0,speed,throttle,vspeed:0,heading:(yaw*180/Math.PI+360)%360});
}
function startCourse(courseIdx,aircraftIdx){
  const course=COURSES[courseIdx];
  S.course=course;S.aircraftIdx=aircraftIdx;S.aircraft=AIRCRAFT[aircraftIdx];
  S.weather=course.weather;S.ringIdx=0;S.time=0;S.score=0;S.particles=[];
  S.paused=false;S.finished=false;S.crashed=false;S.autopilot=false;S.screen='flight';
  S.wind={dir:course.windDir,speed:course.wind};
  const r0=course.rings[0],r1=course.rings[1]||r0;
  const dx=r0.x-r1.x,dz=r0.z-r1.z,dl=Math.hypot(dx,dz)||1;
  const sx=r0.x+dx/dl*950,sz=r0.z+dz/dl*950;
  const yaw=Math.atan2(r0.x-sx,-(r0.z-sz));
  placePlane(sx,Math.max(r0.y,terrainHeight(sx,sz)+170),sz,yaw,56,0.66);
  S.progress.flights++;saveProgress();
  $('screen').innerHTML='';$('hud').classList.remove('hidden');
  SkyAudio.ensure();
  updateHUD();showMsg(course.name+' — '+MODES.find(m=>m.id===course.mode).name,3);
}
function startFreeFlight(){
  S.course=null;S.weather='Clear';S.ringIdx=0;S.time=0;S.score=0;S.particles=[];
  S.paused=false;S.finished=false;S.crashed=false;S.autopilot=false;S.screen='flight';
  S.wind={dir:240,speed:6};
  const isl=ISLANDS[11],rw=runwayOf(isl),a=rw.heading*Math.PI/180;
  placePlane(rw.x-Math.sin(a)*1100,rw.elev+230,rw.z+Math.cos(a)*1100,a,54,0.62);
  $('screen').innerHTML='';$('hud').classList.remove('hidden');
  SkyAudio.ensure();showMsg('Free Flight over Gullharbor — Esc for menu',3);
}
function demoScene(weather,courseIdx,camera){
  S.course=COURSES[courseIdx||0];S.weather=weather||'Golden Hour';
  S.camera=camera||'chase';S.ringIdx=0;S.autopilot=true;S.particles=[];
  S.wind={dir:S.course.windDir,speed:S.course.wind};
  const isl=ISLANDS[S.course.island],r0=S.course.rings[0];
  const yaw=Math.atan2(r0.x-isl.x,-(r0.z-isl.z))+2.6;
  placePlane(r0.x-Math.sin(yaw)*780,r0.y+26,r0.z+Math.cos(yaw)*780,yaw,58,0.7);
  S.plane.roll=0.24;
}
// ---------------- physics ----------------
function burst(x,y,z,color,n,spread){
  for(let i=0;i<(n||26);i++){
    const a=Math.random()*Math.PI*2,e=(Math.random()-0.5)*1.6,sp=(spread||16)*(0.4+Math.random());
    S.particles.push({x,y,z,vx:Math.cos(a)*sp,vy:Math.sin(e)*sp,vz:Math.sin(a)*sp,
      life:0.9+Math.random()*0.7,color,size:2.2+Math.random()*2.6});
  }
}
function finishFlight(kind,detail){
  if(S.finished)return;S.finished=true;S.screen='results';
  SkyAudio.update(0,0,false);
  let title,medal='',extra='';
  if(kind==='complete'){
    title='🏁 COURSE COMPLETE';SkyAudio.fanfare();
    medal=medalFor(S.course,S.time);
    const prev=S.progress.best[S.course.id];
    if(!prev||S.time<prev){S.progress.best[S.course.id]=S.time;extra='New personal best! ';}
    const rank={'🥇 Gold':3,'🥈 Silver':2,'🥉 Bronze':1,'—':0};
    if(rank[medal]>(rank[S.progress.medals[S.course.id]]||0))S.progress.medals[S.course.id]=medal;
    saveProgress();
  }else if(kind==='landed'){
    title='🛬 TOUCHDOWN';SkyAudio.fanfare();S.progress.landings++;saveProgress();
    if(S.course&&S.course.mode==='landing'&&S.ringIdx>=S.course.rings.length){
      medal=medalFor(S.course,S.time);
      const prev=S.progress.best[S.course.id];
      if(!prev||S.time<prev){S.progress.best[S.course.id]=S.time;extra='New personal best! ';}
      S.progress.medals[S.course.id]=medal;saveProgress();
    }
  }else{title='💥 CRASHED';SkyAudio.thud();}
  $('hud').classList.add('hidden');
  $('screen').innerHTML=`<div class="panel center" style="max-width:640px">
    <div class="medalbig">${medal?medal.split(' ')[0]:kind==='crashed'?'💥':'🛩️'}</div>
    <div class="bigresult">${title}</div>
    <p class="subtitle">${detail||''}</p>
    <div class="stats" style="justify-content:center">
      <div class="stat"><b>${S.course?fmtTime(S.time):'—'}</b><span>TIME</span></div>
      <div class="stat"><b>${S.course?fmtTime(S.course.par):'—'}</b><span>PAR</span></div>
      <div class="stat"><b>${S.score}</b><span>SCORE</span></div>
      <div class="stat"><b>${medal||'—'}</b><span>MEDAL</span></div>
    </div>
    <p class="tagline">${extra}${S.course?S.course.name+' · '+S.aircraft.name:''}</p>
    <div class="btnrow" style="justify-content:center">
      ${S.course?`<button onclick="Act.retry()">↻ Fly Again (R)</button>`:''}
      <button class="ghost" onclick="Act.go('select')">Choose Course</button>
      <button class="ghost" onclick="Act.go('title')">Main Menu</button>
    </div></div>`;
}
function stepFlight(dt){
  const pl=S.plane,ac=S.aircraft,k=S.keys;
  if(S.autopilot){
    // gentle scenic circuit for menu / screenshot backdrops
    const target=S.course?S.course.rings[S.ringIdx%S.course.rings.length]:null;
    if(target){
      const want=Math.atan2(target.x-pl.x,-(target.z-pl.z));
      let diff=((want-pl.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;
      pl.roll=clamp(lerp(pl.roll,clamp(diff*1.1,-0.62,0.62),dt*1.6),-0.7,0.7);
      pl.yaw+=Math.sin(pl.roll)*0.34*dt;
      pl.pitch=clamp(lerp(pl.pitch,clamp((target.y-pl.y)/420,-0.3,0.3),dt*1.4),-0.4,0.4);
      pl.speed=lerp(pl.speed,58,dt*0.5);pl.throttle=0.7;
      if(Math.hypot(target.x-pl.x,target.y-pl.y,target.z-pl.z)<95)
        S.ringIdx=(S.ringIdx+1)%S.course.rings.length;
    }
    pl.heading=(pl.yaw*180/Math.PI+360)%360;
    pl.x+=Math.sin(pl.yaw)*Math.cos(pl.pitch)*pl.speed*dt;
    pl.z+=-Math.cos(pl.yaw)*Math.cos(pl.pitch)*pl.speed*dt;
    pl.vspeed=Math.sin(pl.pitch)*pl.speed;pl.y+=pl.vspeed*dt;
    return;
  }
  S.time+=dt;
  // throttle
  if(k.KeyW||k.ShiftLeft||k.ShiftRight)pl.throttle=clamp(pl.throttle+dt*0.55,0,1);
  if(k.KeyS||k.ControlLeft||k.ControlRight)pl.throttle=clamp(pl.throttle-dt*0.55,0,1);
  // pitch & roll (arrows / A,D), mouse steer optional
  const inv=S.settings.invertY?-1:1;
  let pitchIn=0,rollIn=0;
  if(k.ArrowUp)pitchIn+=1;if(k.ArrowDown)pitchIn-=1;
  if(k.ArrowLeft||k.KeyA)rollIn-=1;if(k.ArrowRight||k.KeyD)rollIn+=1;
  if(S.settings.mouseSteer||S.mouse.down){
    rollIn+=clamp(S.mouse.x*1.6,-1,1);pitchIn+=clamp(-S.mouse.y*1.6,-1,1);
  }
  pl.pitch=clamp(pl.pitch+pitchIn*inv*0.85*ac.agility*dt,-0.85,0.85);
  if(!pitchIn)pl.pitch=lerp(pl.pitch,0,dt*0.55);
  pl.roll=clamp(pl.roll+rollIn*1.9*ac.agility*dt,-1.25,1.25);
  if(!rollIn)pl.roll=lerp(pl.roll,0,dt*1.5);
  if(k.KeyQ)pl.yaw-=0.32*dt;if(k.KeyE)pl.yaw+=0.32*dt;
  // speed: thrust vs drag vs gravity along flight path
  const maxSpeed=92*ac.speed;
  const target=pl.throttle*maxSpeed;
  pl.speed+=((target-pl.speed)*0.32-Math.sin(pl.pitch)*9.4)*dt;
  pl.speed=clamp(pl.speed,0,150);
  const stalled=pl.speed<ac.stall;
  if(stalled){pl.pitch=lerp(pl.pitch,-0.42,dt*1.8);}
  // banking turn
  const turnRate=Math.sin(pl.roll)*9.8/Math.max(26,pl.speed)*1.55;
  pl.yaw+=turnRate*dt;
  pl.heading=(pl.yaw*180/Math.PI+360)%360;
  const windA=S.wind.dir*Math.PI/180,windMs=S.wind.speed*0.514;
  const vx=Math.sin(pl.yaw)*Math.cos(pl.pitch)*pl.speed+Math.sin(windA)*windMs;
  const vz=-Math.cos(pl.yaw)*Math.cos(pl.pitch)*pl.speed-Math.cos(windA)*windMs;
  let vy=Math.sin(pl.pitch)*pl.speed*(0.55+0.45*ac.climb);
  if(stalled)vy-=(ac.stall-pl.speed)*0.55;
  if(pl.speed<ac.stall*1.25)vy-=(ac.stall*1.25-pl.speed)*0.16; // mushy lift
  pl.vspeed=vy;
  pl.x+=vx*dt;pl.z+=vz*dt;pl.y+=vy*dt;
  pl.y=Math.min(pl.y,2600);
  // rings / gates / cargo pads
  if(S.course&&S.ringIdx<S.course.rings.length){
    const r=S.course.rings[S.ringIdx];
    const d=Math.hypot(r.x-pl.x,r.y-pl.y,r.z-pl.z);
    if(d<r.r*0.98){
      S.ringIdx++;S.progress.rings++;saveProgress();
      const bonus=Math.max(60,Math.round(240-d*1.6));
      S.score+=bonus;SkyAudio.chime();
      burst(r.x,r.y,r.z,S.course.mode==='delivery'?'#7be495':'#ffcf4d',30,18);
      const label=S.course.mode==='delivery'?'📦 Cargo dropped!':
        S.course.mode==='timetrial'?`⏱ Split ${fmtTime(S.time)}`:
        S.course.mode==='landing'?`Gate ${S.ringIdx}/${S.course.rings.length} — line up the runway`:
        `◎ Ring ${S.ringIdx}/${S.course.rings.length}  +${bonus}`;
      showMsg(label,1.9);
      if(S.ringIdx>=S.course.rings.length&&S.course.mode!=='landing'){
        S.score+=Math.max(0,Math.round((S.course.par*1.35-S.time)*14));
        finishFlight('complete','Every '+(S.course.mode==='delivery'?'cargo pad':'ring')+' cleared over '+ISLANDS[S.course.island].name+'.');
        return;
      }
      if(S.ringIdx>=S.course.rings.length&&S.course.mode==='landing')
        showMsg('🛬 Final approach — touch down gently on the runway',3.4);
    }
  }
  // ground contact: landing vs crash
  const ground=terrainHeight(pl.x,pl.z);
  if(pl.y<=ground+2.2){
    pl.y=ground+2.2;
    let onRunway=false,aligned=false;
    for(const isl of ISLANDS){
      const rw=runwayOf(isl),a=rw.heading*Math.PI/180;
      const dx=pl.x-rw.x,dz=pl.z-rw.z;
      const along=dx*Math.sin(a)-dz*Math.cos(a),across=dx*Math.cos(a)+dz*Math.sin(a);
      if(Math.abs(along)<rw.length/2&&Math.abs(across)<rw.width/2+8){
        onRunway=true;
        let hd=Math.abs(((pl.heading-rw.heading+540)%360)-180);
        aligned=hd<26||hd>154;
      }
    }
    const gentle=pl.vspeed>-7.5&&Math.abs(pl.roll)<0.42;
    if(ground<1){finishFlight('crashed','You ditched in the sea. The '+S.aircraft.name+' is now a reef.');S.crashed=true;return;}
    if(onRunway&&gentle&&aligned&&pl.speed<62){
      S.score+=Math.round(clamp(600+pl.vspeed*55,120,600));
      finishFlight('landed','Greased it onto the strip at '+ISLANDS[S.course?S.course.island:11].name+
        ' — touchdown '+(Math.abs(pl.vspeed*197)|0)+' ft/min.');
      return;
    }
    if(!gentle||pl.speed>66){burst(pl.x,pl.y+4,pl.z,'#ff8a5d',44,24);
      finishFlight('crashed',onRunway?'Hard arrival — the gear folded on the runway.':'You flew into the terrain of '+(S.course?ISLANDS[S.course.island].name:'the archipelago')+'.');
      S.crashed=true;return;}
    // rough field landing: roll to a stop
    pl.speed=Math.max(0,pl.speed-26*dt);pl.pitch=lerp(pl.pitch,0,dt*3);pl.roll=lerp(pl.roll,0,dt*3);
    if(pl.speed<3){finishFlight('landed','A rough field landing — plane intact, pride dented.');return;}
  }
  SkyAudio.update(pl.throttle,pl.speed,true);
}
// ---------------- HUD ----------------
function compassText(hdg){
  const pts=['N','NE','E','SE','S','SW','W','NW'];
  let s='';
  for(let o=-60;o<=60;o+=15){
    const h=((Math.round((hdg+o)/15)*15)%360+360)%360;
    const lab=h%45===0?pts[(h/45)%8]:String(Math.floor(h/10)).padStart(2,'0');
    s+=(o===0?` <b>▼${lab}</b> `:` ${lab} `);
  }
  return s;
}
function updateHUD(){
  const pl=S.plane;
  $('h-alt').textContent=Math.max(0,Math.round(pl.y*3.28)).toLocaleString();
  $('h-spd').textContent=Math.round(pl.speed*1.94);
  $('h-hdg').textContent=String(Math.round(pl.heading)%360).padStart(3,'0');
  $('h-vsi').textContent=(pl.vspeed>=0?'+':'')+Math.round(pl.vspeed*197/10)*10;
  $('h-thr').textContent=Math.round(pl.throttle*100);
  $('h-wind').textContent=S.wind.speed+'@'+String(S.wind.dir).padStart(3,'0');
  $('thrfill').style.width=(pl.throttle*100)+'%';
  $('compass').innerHTML=compassText(pl.heading);
  const ground=terrainHeight(pl.x,pl.z);
  $('stall').classList.toggle('hidden',!(pl.speed<S.aircraft.stall&&pl.y>ground+26&&!S.autopilot));
  let obj;
  if(!S.course)obj='Free Flight · '+fmtTime(S.time)+' · Esc menu';
  else if(S.ringIdx<S.course.rings.length){
    const r=S.course.rings[S.ringIdx];
    const d=Math.round(Math.hypot(r.x-pl.x,r.y-pl.y,r.z-pl.z));
    const what=S.course.mode==='delivery'?'Cargo pad':S.course.mode==='landing'?'Gate':'Ring';
    obj=`${what} <span class="gold">${S.ringIdx+1}/${S.course.rings.length}</span> · ${d} m · Time ${fmtTime(S.time)} / par ${fmtTime(S.course.par)} · Score ${S.score}`;
  }else obj=`🛬 Land on the runway · Time ${fmtTime(S.time)} · Score ${S.score}`;
  $('objective').innerHTML=obj;
  if(performance.now()/1000>S.msgUntil)$('msg').style.opacity=0;
  const mm=$('minimap').getContext('2d');
  SkyRender.drawMinimap(mm,168,S);
}
// ---------------- screens ----------------
function progressStats(){
  const p=S.progress,medals=Object.values(p.medals);
  return {done:Object.keys(p.best).length,
    gold:medals.filter(m=>m.includes('Gold')).length,
    silver:medals.filter(m=>m.includes('Silver')).length,
    bronze:medals.filter(m=>m.includes('Bronze')).length};
}
const Act={
  go(screen){
    S.screen=screen;S.paused=false;
    $('hud').classList.add('hidden');SkyAudio.update(0,0,false);
    if(screen==='title'){demoScene('Golden Hour',5,'chase');renderTitle();}
    else if(screen==='select'){demoScene('Clear',S.selCourse,'chase');renderSelect();}
    else if(screen==='help')renderHelp();
    else if(screen==='settings')renderSettings();
    else if(screen==='logbook')renderLogbook();
    SkyAudio.click();
  },
  fly(){startCourse(S.selCourse,S.aircraftIdx);},
  free(){startFreeFlight();},
  retry(){if(S.course)startCourse(S.course.id,S.aircraftIdx);},
  pickIsland(i){S.selIsland=i;S.selCourse=COURSES.find(c=>c.island===i&&(S.selMode==='all'||c.mode===S.selMode)).id;renderSelect();},
  pickMode(m){S.selMode=m;const c=COURSES.find(c=>c.island===S.selIsland&&(m==='all'||c.mode===m));if(c)S.selCourse=c.id;renderSelect();},
  pickCourse(id){S.selCourse=id;S.selIsland=COURSES[id].island;demoScene(COURSES[id].weather,id,'chase');renderSelect();},
  pickAircraft(i){S.aircraftIdx=i;S.aircraft=AIRCRAFT[i];renderSelect();},
  pauseToggle(){
    if(S.screen!=='flight')return;
    S.paused=!S.paused;
    if(S.paused){
      $('screen').innerHTML=`<div class="panel center" style="max-width:520px">
        <h2>⏸ Paused</h2><p class="tagline">${S.course?S.course.name:'Free Flight'} · ${S.aircraft.name} · ${fmtTime(S.time)}</p>
        <div class="btnrow" style="justify-content:center">
          <button onclick="Act.pauseToggle()">▶ Resume (P)</button>
          <button class="ghost" onclick="Act.retry()">↻ Restart (R)</button>
          <button class="ghost" onclick="Act.go('select')">Courses</button>
          <button class="ghost" onclick="Act.go('title')">Main Menu</button>
        </div></div>`;
    }else $('screen').innerHTML='';
  },
  setSetting(k,v){S.settings[k]=v;saveSettings();renderSettings();},
  toggleCamera(){S.camera=S.camera==='chase'?'cockpit':'chase';},
  toggleMute(){S.settings.sound=!S.settings.sound;saveSettings();
    showMsg(S.settings.sound?'🔊 Sound on':'🔇 Muted',1.2);},
};
window.Act=Act;
function renderTitle(){
  const st=progressStats();
  $('screen').innerHTML=`<div class="panel">
    <h1 class="title">Skyledger Archipelago</h1>
    <p class="subtitle">144 Ring Courses over 12 Islands · 9 Aircraft · 4 Flight Modes</p>
    <p class="tagline">Thread glowing rings over volcanic islands, grease crosswind landings,
    drop cargo on lagoon pads and chase gold medals from dawn patrol to dusk storm-edge.
    Real flight model: throttle, pitch, roll, rudder, stall, wind and banking turns.</p>
    <div class="stats">
      <div class="stat"><b>144</b><span>COURSES</span></div>
      <div class="stat"><b>12</b><span>ISLANDS</span></div>
      <div class="stat"><b>9</b><span>AIRCRAFT</span></div>
      <div class="stat"><b>${st.done}</b><span>COMPLETED</span></div>
      <div class="stat"><b>🥇 ${st.gold}</b><span>GOLD MEDALS</span></div>
      <div class="stat"><b>${S.progress.rings}</b><span>RINGS FLOWN</span></div>
    </div>
    <div class="btnrow">
      <button onclick="Act.go('select')">🛫 Choose Course &amp; Fly</button>
      <button class="ghost" onclick="Act.free()">Free Flight</button>
      <button class="ghost" onclick="Act.go('logbook')">📖 Logbook &amp; Codex</button>
      <button class="ghost" onclick="Act.go('help')">Controls</button>
      <button class="ghost" onclick="Act.go('settings')">Settings</button>
    </div>
    <p class="tagline" style="margin-top:16px"><kbd>W</kbd>/<kbd>S</kbd> throttle · <kbd>↑</kbd><kbd>↓</kbd> pitch ·
    <kbd>←</kbd><kbd>→</kbd> roll · <kbd>Q</kbd>/<kbd>E</kbd> rudder · <kbd>C</kbd> cockpit/chase · <kbd>P</kbd> pause</p>
  </div>`;
}
function renderSelect(){
  const isl=ISLANDS[S.selIsland];
  const courses=COURSES.filter(c=>c.island===S.selIsland&&(S.selMode==='all'||c.mode===S.selMode));
  const course=COURSES[S.selCourse];
  $('screen').innerHTML=`<div class="panel">
    <h2>🗺️ Choose your course</h2>
    <p class="tagline">144 courses = 12 islands × 12 routes · Ring Race, Time Trial, Landing Challenge, Cargo Delivery ·
    8 weathers from Dawn to Storm Edge. Selected: <b style="color:#ffcf4d">${course.name}</b> ·
    ${MODES.find(m=>m.id===course.mode).name} · ${course.rings.length} ${course.mode==='delivery'?'pads':'rings'} ·
    par ${fmtTime(course.par)} · ${course.weather} · wind ${course.wind} kt @ ${course.windDir}° · ${course.difficulty}</p>
    <div class="tabs">${ISLANDS.map((x,i)=>`<div class="tab ${i===S.selIsland?'sel':''}" onclick="Act.pickIsland(${i})">${x.name}</div>`).join('')}</div>
    <p class="tagline">${isl.name} — ${isl.flavor}. Runway heading ${String(isl.runwayHeading).padStart(3,'0')}°.</p>
    <div class="tabs"><div class="tab ${S.selMode==='all'?'sel':''}" onclick="Act.pickMode('all')">All modes</div>
      ${MODES.map(m=>`<div class="tab ${S.selMode===m.id?'sel':''}" onclick="Act.pickMode('${m.id}')">${m.name}</div>`).join('')}</div>
    <div class="grid">${courses.map(c=>`<div class="card ${c.id===S.selCourse?'sel':''}" onclick="Act.pickCourse(${c.id})">
      <div class="nm">${c.name}</div>
      <div class="sub">${MODES.find(m=>m.id===c.mode).name} · ${c.rings.length} ${c.mode==='delivery'?'pads':'rings'}<br>
      ${c.weather} · ${c.difficulty} · wind ${c.wind} kt<br>Par ${fmtTime(c.par)}
      ${S.progress.best[c.id]?`· Best <b>${fmtTime(S.progress.best[c.id])}</b> <span class="medal">${S.progress.medals[c.id]||''}</span>`:'· Not flown yet'}</div></div>`).join('')}</div>
    <h3>✈️ Aircraft — pick your mount (9)</h3>
    <div class="grid">${AIRCRAFT.map((a,i)=>`<div class="card ${i===S.aircraftIdx?'sel':''}" onclick="Act.pickAircraft(${i})">
      <div class="swatch" style="background:linear-gradient(90deg,${a.color} 55%,${a.accent})"></div>
      <div class="nm">${a.name}</div><div class="sub">${a.role} · ${a.desc}</div>
      <div class="barlab"><span>SPEED</span><span>${Math.round(a.speed*100)}</span></div><div class="bar"><i style="width:${a.speed/1.5*100}%"></i></div>
      <div class="barlab"><span>AGILITY</span><span>${Math.round(a.agility*100)}</span></div><div class="bar"><i style="width:${a.agility/1.3*100}%"></i></div>
      <div class="barlab"><span>CLIMB</span><span>${Math.round(a.climb*100)}</span></div><div class="bar"><i style="width:${a.climb/1.45*100}%"></i></div>
      <div class="sub">Stall ${Math.round(a.stall*1.94)} kt</div></div>`).join('')}</div>
    <div class="btnrow">
      <button onclick="Act.fly()">🛫 Take Off — ${course.name}</button>
      <button class="ghost" onclick="Act.free()">Free Flight</button>
      <button class="ghost" onclick="Act.go('title')">← Main Menu</button>
    </div></div>`;
}
function renderHelp(){
  $('screen').innerHTML=`<div class="panel" style="max-width:820px">
    <h2>🎛️ How to fly</h2>
    <p class="tagline">You start airborne, lined up on the first ring. Fly through rings in order —
    the gold ring is next. Mind your airspeed: below stall speed the nose drops and you sink.
    Bank to turn, rudder to tidy up, and flare gently for landings.</p>
    <div class="keys">
      <div><kbd>W</kbd> / <kbd>Shift</kbd> throttle up</div><div><kbd>S</kbd> / <kbd>Ctrl</kbd> throttle down</div>
      <div><kbd>↑</kbd> climb · <kbd>↓</kbd> descend</div><div><kbd>←</kbd><kbd>→</kbd> or <kbd>A</kbd>/<kbd>D</kbd> roll / bank</div>
      <div><kbd>Q</kbd> / <kbd>E</kbd> rudder yaw</div><div><kbd>C</kbd> chase ⇄ cockpit camera</div>
      <div><kbd>P</kbd> / <kbd>Esc</kbd> pause</div><div><kbd>R</kbd> restart course</div>
      <div><kbd>M</kbd> mute sound</div><div>Mouse: hold + move to steer (or enable in Settings)</div>
    </div>
    <h3>Modes</h3>
    ${MODES.map(m=>`<p class="tagline" style="margin:2px 0"><b style="color:#ffcf4d">${m.name}</b> — ${m.desc}</p>`).join('')}
    <p class="tagline" style="margin:2px 0"><b style="color:#ffcf4d">Free Flight</b> — no clock, no rings, twelve islands to explore and land on.</p>
    <h3>Medals</h3>
    <p class="tagline">Beat 82% of par for 🥇 Gold, par for 🥈 Silver, 130% of par for 🥉 Bronze.
    Best times and medals for all 144 courses live in your Logbook.</p>
    <div class="btnrow"><button onclick="Act.go('select')">Choose Course</button>
    <button class="ghost" onclick="Act.go('title')">← Main Menu</button></div></div>`;
}
function renderSettings(){
  const s=S.settings;
  $('screen').innerHTML=`<div class="panel" style="max-width:620px">
    <h2>⚙️ Settings</h2>
    <label class="set">Sound (engine, wind, chimes)
      <button class="small ghost" onclick="Act.setSetting('sound',${!s.sound})">${s.sound?'🔊 On':'🔇 Off'}</button></label>
    <label class="set">Graphics quality
      <select onchange="Act.setSetting('quality',this.value)">
        <option value="high" ${s.quality==='high'?'selected':''}>High</option>
        <option value="low" ${s.quality==='low'?'selected':''}>Low (faster)</option></select></label>
    <label class="set">Invert pitch (stick-style)
      <button class="small ghost" onclick="Act.setSetting('invertY',${!s.invertY})">${s.invertY?'Inverted':'Normal'}</button></label>
    <label class="set">Mouse steering always on
      <button class="small ghost" onclick="Act.setSetting('mouseSteer',${!s.mouseSteer})">${s.mouseSteer?'On':'Off (hold mouse)'}</button></label>
    <label class="set">Camera
      <button class="small ghost" onclick="Act.toggleCamera();Act.go('settings')">${S.camera==='chase'?'Chase view':'Cockpit view'}</button></label>
    <div class="btnrow"><button onclick="Act.go('title')">← Main Menu</button></div></div>`;
}
function renderLogbook(){
  const st=progressStats();
  $('screen').innerHTML=`<div class="panel">
    <h2>📖 Logbook &amp; Codex</h2>
    <p class="tagline">${st.done}/144 courses completed · 🥇 ${st.gold} · 🥈 ${st.silver} · 🥉 ${st.bronze} ·
    ${S.progress.flights} flights · ${S.progress.landings} landings · ${S.progress.rings} rings flown.</p>
    <h3>12 Islands</h3>
    <div class="scroll"><table><tr><th>Island</th><th>Character</th><th>Runway</th><th>Courses done</th></tr>
    ${ISLANDS.map(isl=>`<tr><td><b>${isl.name}</b></td><td>${isl.flavor}</td>
      <td>${String(isl.runwayHeading).padStart(3,'0')}°</td>
      <td>${COURSES.filter(c=>c.island===isl.id&&S.progress.best[c.id]).length}/12</td></tr>`).join('')}
    </table></div>
    <h3>9 Aircraft</h3>
    <div class="scroll"><table><tr><th>Aircraft</th><th>Role</th><th>Speed</th><th>Agility</th><th>Climb</th><th>Stall</th></tr>
    ${AIRCRAFT.map(a=>`<tr><td><b>${a.name}</b></td><td>${a.role}</td><td>${Math.round(a.speed*100)}</td>
      <td>${Math.round(a.agility*100)}</td><td>${Math.round(a.climb*100)}</td><td>${Math.round(a.stall*1.94)} kt</td></tr>`).join('')}
    </table></div>
    <h3>144 Courses — best times</h3>
    <div class="scroll"><table><tr><th>Course</th><th>Mode</th><th>Weather</th><th>Par</th><th>Best</th><th>Medal</th></tr>
    ${COURSES.map(c=>`<tr><td>${c.name}</td><td>${MODES.find(m=>m.id===c.mode).name}</td><td>${c.weather}</td>
      <td>${fmtTime(c.par)}</td><td>${S.progress.best[c.id]?fmtTime(S.progress.best[c.id]):'—'}</td>
      <td>${S.progress.medals[c.id]||'—'}</td></tr>`).join('')}
    </table></div>
    <div class="btnrow"><button onclick="Act.go('select')">Choose Course</button>
    <button class="ghost" onclick="Act.go('title')">← Main Menu</button></div></div>`;
}
// ---------------- input ----------------
window.addEventListener('keydown',e=>{
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  S.keys[e.code]=true;
  if(e.repeat)return;
  SkyAudio.ensure();
  if(e.code==='KeyM')Act.toggleMute();
  if(S.screen==='flight'){
    if(e.code==='KeyP'||e.code==='Escape')Act.pauseToggle();
    if(e.code==='KeyC'){S.camera=S.camera==='chase'?'cockpit':'chase';
      showMsg(S.camera==='chase'?'Chase camera':'Cockpit camera',1.2);}
    if(e.code==='KeyR'&&S.course)Act.retry();
  }else if(S.screen==='results'&&e.code==='KeyR')Act.retry();
  else if(e.code==='Enter'&&S.screen==='title')Act.go('select');
});
window.addEventListener('keyup',e=>{S.keys[e.code]=false;});
canvas.addEventListener('mousedown',e=>{S.mouse.down=true;SkyAudio.ensure();});
window.addEventListener('mouseup',()=>{S.mouse.down=false;});
window.addEventListener('mousemove',e=>{
  S.mouse.x=(e.clientX/window.innerWidth-0.5)*2;
  S.mouse.y=(e.clientY/window.innerHeight-0.5)*2;
});
function resize(){
  const scale=S.settings.quality==='high'?0.85:0.62;
  W=Math.round(window.innerWidth*scale);H=Math.round(window.innerHeight*scale);
  canvas.width=W;canvas.height=H;
  ctx.setTransform(1,0,0,1,0,0);
}
window.addEventListener('resize',resize);
// ---------------- main loop ----------------
let last=performance.now();
function frame(now){
  requestAnimationFrame(frame);
  const dt=clamp((now-last)/1000,0,0.5);last=now;
  const t=now/1000;
  if(!S.paused&&(S.screen==='flight'||S.autopilot)){
    let rem=dt;
    while(rem>0){const h=Math.min(rem,1/30);stepFlight(h);rem-=h;}
  }
  for(const p of S.particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=6*dt;}
  S.particles=S.particles.filter(p=>p.life>0);
  SkyRender.render(ctx,W,H,S,t);
  if(S.screen==='flight'&&now-(frame.lastHud||0)>90){frame.lastHud=now;updateHUD();}
}
// ---------------- boot / screenshot staging ----------------
const params=new URLSearchParams(location.search);
const seedParam=params.get('seed');
resize();saveSettings();
const shot=params.get('shot');
if(shot){
  S.shotMode=true;
  if(shot==='cover'){ // chase view, gold ring ahead over Ember Cay at golden hour
    S.screen='flight';demoScene('Golden Hour',5,'chase');S.autopilot=true;
    $('hud').classList.remove('hidden');
  }else if(shot==='cockpit'){ // cockpit on final approach to a runway
    S.screen='flight';S.weather='Clear';S.camera='cockpit';S.autopilot=false;
    let bestC=null,bestScore=1e9;
    for(const c of COURSES.filter(x=>x.mode==='landing')){
      const i2=ISLANDS[c.island],r2=runwayOf(i2),a2=r2.heading*Math.PI/180;
      let sc=0;
      for(const back of[500,900,1300])sc+=Math.max(0,terrainHeight(r2.x-Math.sin(a2)*back,r2.z+Math.cos(a2)*back));
      if(sc<bestScore){bestScore=sc;bestC=c;}
    }
    S.course=bestC;S.ringIdx=S.course.rings.length-1;
    S.wind={dir:S.course.windDir,speed:S.course.wind};
    const isl=ISLANDS[S.course.island],rw=runwayOf(isl),a=rw.heading*Math.PI/180;
    placePlane(rw.x-Math.sin(a)*1150,rw.elev+150,rw.z+Math.cos(a)*1150,a,52,0.55);
    S.plane.pitch=-0.1;S.time=74;S.score=1240;updateHUD();
    $('hud').classList.remove('hidden');
  }else if(shot==='select'){
    S.screen='select';demoScene('Clear',0,'chase');renderSelect();
  }else if(shot==='dusk'){ // dusk ring race, banking toward the next ring
    S.screen='flight';demoScene('Dusk',17,'chase');S.autopilot=true;S.ringIdx=2;
    S.time=48.2;S.score=860;
    $('hud').classList.remove('hidden');
  }else{ // title
    S.screen='title';demoScene('Golden Hour',5,'chase');renderTitle();
  }
}else{
  S.screen='title';demoScene('Golden Hour',5,'chase');renderTitle();
}
requestAnimationFrame(frame);
window.__sky={S,Act,startCourse,startFreeFlight,COURSES,ISLANDS,AIRCRAFT,MODES,terrainHeight,fmtTime};
window.renderSettings=renderSettings;

})();
