(()=>{
// Skyledger Archipelago — world data: 12 islands, 144 courses, 9 aircraft.
// Everything is generated deterministically from seeds; no external assets.
'use strict';
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const ISLAND_NAMES=['Ember Cay','Ternfall','Verdigris Isle','Cinder Peak','Lagoon Prime','Mistral Rock','Coral Crown','Zephyr Atoll','Basalt Reach','Saffron Dunes','Northlight','Gullharbor'];
const ISLAND_FLAVOR=['volcanic slopes and a black-sand strip','tern colonies over terraced green hills','copper-green cliffs above a sheltered bay','a smoking cone with snow on its shoulders','a ring lagoon around a palm heart','wind-carved rock and a lighthouse point','coral shelves glowing through clear water','a low atoll built for crosswind landings','dark basalt towers and narrow passes','golden dunes rolling to a salt flat','aurora country: pine, snow and still air','the archipelago hub — harbour, tower, traffic'];
const ISLANDS=ISLAND_NAMES.map((name,i)=>{
  const rng=mulberry32(1000+i*7919);
  const col=i%4,row=(i/4)|0;
  return {id:i,name,flavor:ISLAND_FLAVOR[i],
    x:(col-1.5)*3400+(rng()-0.5)*700, z:(row-1)*3400+(rng()-0.5)*700,
    radius:950+rng()*520, peak:210+rng()*300, seed:(rng()*1e9)|0,
    hue:0.24+rng()*0.14, runwayHeading:Math.floor(rng()*36)*10,
    town:8+((rng()*22)|0), trees:60+((rng()*90)|0)};
});
function noise2(x,z,seed){
  const s=Math.sin(x*0.0016+seed)*Math.cos(z*0.0013-seed*1.7)
        +0.55*Math.sin(x*0.0041-z*0.0032+seed*2.3)
        +0.28*Math.sin((x+z)*0.009+seed*4.1);
  return s/1.83; // roughly -1..1
}
function terrainHeight(x,z){
  let h=-26;
  for(const isl of ISLANDS){
    const dx=x-isl.x,dz=z-isl.z,d2=dx*dx+dz*dz,r=isl.radius;
    if(d2>r*r*2.6) continue;
    const fall=Math.exp(-d2/(r*r*0.62));
    let ih=isl.peak*Math.pow(fall,1.35)*(1+0.42*noise2(x,z,isl.seed%97));
    ih+=isl.peak*0.16*Math.exp(-d2/(r*r*0.09)); // summit cone
    // flatten a shelf for the runway on the island's south shore
    const rw=runwayOf(isl), rdx=x-rw.x, rdz=z-rw.z, rd=Math.sqrt(rdx*rdx+rdz*rdz);
    if(rd<520){const t=clamp((rd-190)/330,0,1); ih=lerp(14,ih,t*t);}
    if(ih>h)h=ih;
  }
  return h;
}
function runwayOf(isl){
  const a=isl.runwayHeading*Math.PI/180;
  return {x:isl.x+Math.sin(a)*isl.radius*0.52, z:isl.z+Math.cos(a)*isl.radius*0.52,
          heading:isl.runwayHeading, length:640, width:46, elev:14};
}
const AIRCRAFT=[
 {name:'Kestrel K-1',role:'Trainer',speed:0.82,agility:0.9,climb:0.8,stall:34,color:'#e8b13a',accent:'#274156',desc:'Forgiving trainer with gentle stall manners.'},
 {name:'Tern T-2',role:'Tourer',speed:0.9,agility:0.8,climb:0.85,stall:38,color:'#e8e4da',accent:'#c2452d',desc:'Island-hopping tourer, steady in crosswinds.'},
 {name:'Albatross A-7',role:'Gliderplane',speed:0.78,agility:1.05,climb:0.7,stall:26,color:'#dfe9ee',accent:'#2d7ea6',desc:'Long wings, floats on thermals, sips throttle.'},
 {name:'Viper V-9',role:'Racer',speed:1.28,agility:1.15,climb:1.1,stall:52,color:'#c22e3a',accent:'#16181d',desc:'Ring-race razor. Fast, twitchy, unforgiving.'},
 {name:'Mule M-4',role:'Cargo',speed:0.86,agility:0.62,climb:0.95,stall:40,color:'#7a8b5a',accent:'#3c4630',desc:'Delivery workhorse with a huge cargo bay.'},
 {name:'Comet C-12',role:'Sport',speed:1.12,agility:1.0,climb:1.15,stall:46,color:'#3a6fd8',accent:'#f2f5f9',desc:'Aerobatic sport plane, climbs like a lift.'},
 {name:'Osprey O-3',role:'Seaplane',speed:0.92,agility:0.78,climb:0.9,stall:36,color:'#2e9e8f',accent:'#e8f2ee',desc:'Floats, spray and lagoon landings.'},
 {name:'Falcon F-16X',role:'Interceptor',speed:1.42,agility:0.95,climb:1.35,stall:58,color:'#9aa7b4',accent:'#24303c',desc:'Jet-fast. Blink and the ring is behind you.'},
 {name:'Wren W-0',role:'Ultralight',speed:0.7,agility:1.2,climb:0.65,stall:22,color:'#f28c28',accent:'#5b3a1e',desc:'A kite with an engine. Turns on a coin.'},
];
const MODES=[
 {id:'rings',name:'Ring Race',desc:'Thread every glowing ring in order against the clock.'},
 {id:'timetrial',name:'Time Trial',desc:'Checkpoint gates, split times, one clean line.'},
 {id:'landing',name:'Landing Challenge',desc:'Approach through the gates and grease the touchdown.'},
 {id:'delivery',name:'Cargo Delivery',desc:'Drop cargo on the marked pads across the island.'},
];
const WEATHERS=['Clear','Breezy','Overcast','Golden Hour','Dawn','Dusk','Storm Edge','Trade Winds'];
const COURSE_WORDS=['Spiral','Crown','Needle','Harbour','Summit','Lagoon','Thermal','Crosswind','Lantern','Meridian','Compass','Drift'];
function makeCourse(islandIdx,idx){
  const isl=ISLANDS[islandIdx];
  const seed=hashStr(isl.name+'#'+idx);
  const rng=mulberry32(seed);
  const mode=MODES[idx%4];
  const ringCount=mode.id==='landing'?5:8+((rng()*9)|0); // 8..16
  const rings=[];
  let ang=rng()*Math.PI*2, rad=isl.radius*(0.55+rng()*0.5);
  let px=isl.x+Math.cos(ang)*rad, pz=isl.z+Math.sin(ang)*rad;
  let py=clamp(terrainHeight(px,pz)+190+rng()*220,190,760);
  for(let i=0;i<ringCount;i++){
    rings.push({x:px,y:py,z:pz,r:mode.id==='delivery'?70:58});
    ang+=0.55+rng()*0.85; rad=clamp(rad+(rng()-0.5)*620,isl.radius*0.35,isl.radius*1.25);
    px=isl.x+Math.cos(ang)*rad; pz=isl.z+Math.sin(ang)*rad;
    py=clamp(terrainHeight(px,pz)+170+rng()*300,170,820);
  }
  if(mode.id==='landing'){
    const rw=runwayOf(isl), a=rw.heading*Math.PI/180;
    for(let i=0;i<ringCount;i++){
      const back=1500-i*300;
      rings[i]={x:rw.x-Math.sin(a)*back,y:rw.elev+240-i*48,z:rw.z-Math.cos(a)*back,r:64};
    }
  }
  const par=Math.round(ringCount*(mode.id==='landing'?26:19)*(0.9+rng()*0.3));
  return {id:islandIdx*12+idx,island:islandIdx,idx,seed,mode:mode.id,
    name:isl.name+' '+COURSE_WORDS[idx]+' '+(idx+1),
    weather:WEATHERS[(idx+islandIdx)%WEATHERS.length],
    difficulty:['Calm','Moderate','Sporting','Expert'][(idx+((rng()*2)|0))%4],
    rings,par,wind:Math.round(2+rng()*11),windDir:Math.floor(rng()*36)*10};
}
const COURSES=[];
for(let i=0;i<12;i++)for(let j=0;j<12;j++)COURSES.push(makeCourse(i,j));
window.SkyData={ISLANDS,AIRCRAFT,MODES,WEATHERS,COURSES,terrainHeight,runwayOf,mulberry32,hashStr,clamp,lerp,noise2};

})();
