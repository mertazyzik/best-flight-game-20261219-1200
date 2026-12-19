(()=>{
// Skyledger Archipelago renderer: software 3D on Canvas2D, painter-sorted.
// Shaded island terrain, water, sky/sun/clouds, runways, glowing rings,
// a detailed chase-view aircraft and a lit cockpit instrument panel.
'use strict';
const {ISLANDS,terrainHeight,runwayOf,mulberry32,clamp,lerp}=window.SkyData;
const PALETTES={
  'Clear':      {skyT:'#2f6fb8',skyH:'#bfe0f2',fog:[191,224,242],sun:'#fff6d8',water1:'#1d6f9e',water2:'#3fa7c4',amb:1.0,sunEl:0.9},
  'Breezy':     {skyT:'#3577b5',skyH:'#cfeaf5',fog:[207,234,245],sun:'#fff3cf',water1:'#1a6a96',water2:'#45a9c9',amb:1.0,sunEl:0.8},
  'Overcast':   {skyT:'#5d7285',skyH:'#c3ccd2',fog:[195,204,210],sun:'#e8ecec',water1:'#3d6474',water2:'#5d8b96',amb:0.82,sunEl:0.6},
  'Golden Hour':{skyT:'#3a4a8f',skyH:'#ffb066',fog:[255,196,150],sun:'#ffd98a',water1:'#274b7d',water2:'#c97e4e',amb:0.95,sunEl:0.16},
  'Dawn':       {skyT:'#4a5fa5',skyH:'#ffc9a3',fog:[255,214,188],sun:'#ffe3b0',water1:'#2c5a8a',water2:'#7fb0c9',amb:0.95,sunEl:0.22},
  'Dusk':       {skyT:'#2c2f63',skyH:'#f08a5d',fog:[240,170,140],sun:'#ffb37a',water1:'#1f3f6e',water2:'#8a5a78',amb:0.88,sunEl:0.1},
  'Storm Edge': {skyT:'#3d4a5c',skyH:'#9fb2ba',fog:[160,178,186],sun:'#dfe6e6',water1:'#2c4f60',water2:'#4d7d88',amb:0.78,sunEl:0.45},
  'Trade Winds':{skyT:'#2a7ab8',skyH:'#d6f0ee',fog:[214,240,238],sun:'#fff8dc',water1:'#14708f',water2:'#35b5b0',amb:1.02,sunEl:0.95},
};
// Precomputed scenery: trees + houses per island (seeded, stable).
const TREES=[],HOUSES=[];
for(const isl of ISLANDS){
  const rng=mulberry32(isl.seed);
  for(let i=0;i<isl.trees;i++){
    const a=rng()*Math.PI*2,r=isl.radius*(0.15+rng()*0.75);
    const x=isl.x+Math.cos(a)*r,z=isl.z+Math.sin(a)*r,h=terrainHeight(x,z);
    if(h>6&&h<300)TREES.push({x,y:h,z,s:0.7+rng()*0.9,c:rng()});
  }
  const rw=runwayOf(isl);
  for(let i=0;i<isl.town;i++){
    const x=rw.x+(rng()-0.5)*560,z=rw.z+(rng()-0.5)*560,h=terrainHeight(x,z);
    if(h>4)HOUSES.push({x,y:h,z,s:0.8+rng()*0.8,c:rng()});
  }
}
const CLOUDS=[];
{const rng=mulberry32(4242);
 for(let i=0;i<130;i++)CLOUDS.push({x:(rng()-0.5)*15000,y:620+rng()*520,z:(rng()-0.5)*12000,s:260+rng()*620,a:0.35+rng()*0.45});}
function hexRgb(h){return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];}
function mixc(c1,c2,t){return [lerp(c1[0],c2[0],t),lerp(c1[1],c2[1],t),lerp(c1[2],c2[2],t)];}
function css(c){return `rgb(${c[0]|0},${c[1]|0},${c[2]|0})`;}
function terrainColor(h,slope,pal,dist){
  let c;
  if(h<3)c=[232,214,160];            // sand
  else if(h<26)c=[126,184,92];       // shore grass
  else if(h<120)c=[74,152,74];       // green hills
  else if(h<230)c=[52,118,66];       // forest
  else if(h<300)c=[128,118,106];      // rock
  else c=[240,244,248];              // snow
  if(slope>0.85&&h>20)c=mixc(c,[140,128,114],0.5);
  const shade=clamp(0.62+slope*0.1,0.55,1.08)*pal.amb;
  c=[c[0]*shade,c[1]*shade,c[2]*shade];
  const fogT=clamp(1-Math.exp(-dist/5200),0,0.88);
  return css(mixc(c,pal.fog,fogT));
}
function makeProjector(W,H,cam){
  const focal=H*0.98;
  const ch=Math.cos(cam.yaw),sh=Math.sin(cam.yaw),cp=Math.cos(cam.pitch),sp=Math.sin(cam.pitch);
  const fwd=[sh*cp,sp,-ch*cp],right=[ch,0,sh];
  const up=[right[1]*fwd[2]-right[2]*fwd[1],right[2]*fwd[0]-right[0]*fwd[2],right[0]*fwd[1]-right[1]*fwd[0]];
  const rollA=cam.rollView||0,cr=Math.cos(rollA),sr=Math.sin(rollA);
  return function(x,y,z){
    const dx=x-cam.x,dy=y-cam.y,dz=z-cam.z;
    const cz=dx*fwd[0]+dy*fwd[1]+dz*fwd[2];
    if(cz<4)return null;
    let sx=(dx*right[0]+dy*right[1]+dz*right[2])/cz*focal;
    let sy=-(dx*up[0]+dy*up[1]+dz*up[2])/cz*focal;
    const rx=sx*cr-sy*sr,ry=sx*sr+sy*cr;
    return {x:W/2+rx,y:H/2+ry,z:cz,s:focal/cz};
  };
}
let CLIPW=1280,CLIPH=720;
function clipPts(pts){
  // Sutherland-Hodgman against a slightly expanded screen rect. Projected
  // near-camera polygons can span tens of thousands of pixels; software
  // rasterisers choke on them, so bound every fill before it is drawn.
  const M=160;let out=pts;
  const edges=[
    [p=>p.x>=-M,(a,b)=>{const t=(-M-a.x)/(b.x-a.x);return{x:-M,y:a.y+(b.y-a.y)*t};}],
    [p=>p.x<=CLIPW+M,(a,b)=>{const t=(CLIPW+M-a.x)/(b.x-a.x);return{x:CLIPW+M,y:a.y+(b.y-a.y)*t};}],
    [p=>p.y>=-M,(a,b)=>{const t=(-M-a.y)/(b.y-a.y);return{x:a.x+(b.x-a.x)*t,y:-M};}],
    [p=>p.y<=CLIPH+M,(a,b)=>{const t=(CLIPH+M-a.y)/(b.y-a.y);return{x:a.x+(b.x-a.x)*t,y:CLIPH+M};}],
  ];
  for(const [inside,cross] of edges){
    if(!out.length)break;
    const inp=out;out=[];
    for(let i=0;i<inp.length;i++){
      const cur=inp[i],prev=inp[(i+inp.length-1)%inp.length];
      if(inside(cur)){if(!inside(prev))out.push(cross(prev,cur));out.push(cur);}
      else if(inside(prev))out.push(cross(prev,cur));
    }
  }
  return out;
}
function poly(ctx,pts,fill){
  const c=clipPts(pts);
  if(c.length<3)return;
  ctx.beginPath();ctx.moveTo(c[0].x,c[0].y);
  for(let i=1;i<c.length;i++)ctx.lineTo(c[i].x,c[i].y);
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();
}
function drawSky(ctx,W,H,pal,cam,t){
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,pal.skyT);g.addColorStop(0.55,pal.skyH);g.addColorStop(1,pal.skyH);
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  // sun disc + glow, positioned by heading relative to a fixed sun azimuth
  const sunAz=2.35,rel=((sunAz-cam.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;
  if(Math.abs(rel)<1.5){
    const sx=W/2+Math.tan(rel)*H*0.98,sy=H/2-(pal.sunEl-cam.pitch)*H*0.98;
    for(const [rr,aa] of [[0.34,0.1],[0.2,0.16],[0.1,0.28]]){
      ctx.beginPath();ctx.arc(sx,sy,H*rr,0,7);
      ctx.fillStyle=`rgba(255,226,160,${aa})`;ctx.fill();
    }
    ctx.beginPath();ctx.arc(sx,sy,H*0.045,0,7);ctx.fillStyle=pal.sun;ctx.fill();
  }
}
function drawWater(ctx,W,H,pal,cam,proj,t){
  // horizon-aware water: fill from projected horizon line down
  const hz=proj(cam.x+Math.sin(cam.yaw)*9000,0,cam.z-Math.cos(cam.yaw)*9000);
  const hy=hz?clamp(hz.y,-H,H):H*0.55;
  const g=ctx.createLinearGradient(0,hy,0,H);
  g.addColorStop(0,pal.water2);g.addColorStop(0.25,pal.water1);g.addColorStop(1,pal.water1);
  ctx.fillStyle=g;ctx.fillRect(0,Math.max(0,hy),W,H-Math.max(0,hy));
  // sun glitter / wave sparkle: deterministic dashes on the water plane
  ctx.strokeStyle='rgba(255,255,255,0.35)';ctx.lineWidth=1.4;
  const rng=mulberry32(99);
  ctx.beginPath();
  for(let i=0;i<240;i++){
    const a=rng()*Math.PI*2,r=180+rng()*5200;
    const x=cam.x+Math.cos(a)*r+Math.sin(t*0.4+i)*6,z=cam.z+Math.sin(a)*r;
    const p=proj(x,0.5,z);if(!p||p.y<hy||p.x<-60||p.x>CLIPW+60||p.y>CLIPH+40)continue;
    const w=clamp(p.s*14,1,26);
    ctx.moveTo(p.x-w/2,p.y);ctx.lineTo(p.x+w/2,p.y);
  }
  ctx.stroke();
}
function drawTerrain(ctx,W,H,pal,cam,proj){
  const step=165,size=44;
  const fx=Math.sin(cam.yaw),fz=-Math.cos(cam.yaw);
  const cx=cam.x+fx*1950,cz=cam.z+fz*1950;
  const gx=Math.round(cx/step)*step,gz=Math.round(cz/step)*step;
  const quads=[];
  if(!drawTerrain.cache)drawTerrain.cache=new Map();
  const hCache=drawTerrain.cache;
  if(hCache.size>90000)hCache.clear();
  const Hgt=(x,z)=>{const k=(x/step)*100003+(z/step);let v=hCache.get(k);if(v===undefined){v=terrainHeight(x,z);hCache.set(k,v);}return v;};
  const ffx=Math.sin(cam.yaw),ffz=-Math.cos(cam.yaw);
  for(let i=-size/2;i<size/2;i++)for(let j=-size/2;j<size/2;j++){
    const x0=gx+i*step,z0=gz+j*step;
    const h00=Hgt(x0,z0),h10=Hgt(x0+step,z0),h01=Hgt(x0,z0+step),h11=Hgt(x0+step,z0+step);
    const hMax=Math.max(h00,h10,h01,h11);
    if(hMax<-8)continue; // open water handled by water layer
    const mx=x0+step/2,mz=z0+step/2;
    const dist=Math.hypot(mx-cam.x,mz-cam.z);
    if(dist>6400)continue;
    if((mx-cam.x)*ffx+(mz-cam.z)*ffz<70)continue; // behind/near camera: huge overdraw
    quads.push({x0,z0,h00,h10,h01,h11,dist});
  }
  quads.sort((a,b)=>b.dist-a.dist);
  for(const q of quads){
    const p00=proj(q.x0,Math.max(q.h00,-4),q.z0),p10=proj(q.x0+step,Math.max(q.h10,-4),q.z0);
    const p11=proj(q.x0+step,Math.max(q.h11,-4),q.z0+step),p01=proj(q.x0,Math.max(q.h01,-4),q.z0+step);
    if(!p00||!p10||!p11||!p01)continue;
    if(p00.x<-W&&p10.x<-W&&p11.x<-W&&p01.x<-W)continue;
    if(p00.x>2*W&&p10.x>2*W&&p11.x>2*W&&p01.x>2*W)continue;
    const bw=Math.max(p00.x,p10.x,p11.x,p01.x)-Math.min(p00.x,p10.x,p11.x,p01.x);
    const bh=Math.max(p00.y,p10.y,p11.y,p01.y)-Math.min(p00.y,p10.y,p11.y,p01.y);
    if(bw>W*1.35&&bh>H*0.9)continue;
    const hAvg=(q.h00+q.h10+q.h01+q.h11)/4;
    const slope=Math.max(Math.abs(q.h10-q.h00),Math.abs(q.h01-q.h00))/step;
    // two triangles with slightly different shade for relief
    poly(ctx,[p00,p10,p11],terrainColor(hAvg,slope+0.12,pal,q.dist));
    poly(ctx,[p00,p11,p01],terrainColor(hAvg,slope-0.1,pal,q.dist));
  }
}
function drawRunways(ctx,pal,cam,proj,t){
  for(const isl of ISLANDS){
    const rw=runwayOf(isl);
    if(Math.hypot(rw.x-cam.x,rw.z-cam.z)>6500)continue;
    const a=rw.heading*Math.PI/180,fx=Math.sin(a),fz=-Math.cos(a),rx=Math.cos(a),rz=Math.sin(a);
    const L=rw.length/2,Wd=rw.width/2,y=rw.elev+1.2;
    const corner=(s,w)=>proj(rw.x+fx*s*L+rx*w*Wd,y,rw.z+fz*s*L+rz*w*Wd);
    const c=[corner(-1,-1),corner(-1,1),corner(1,1),corner(1,-1)];
    if(c.some(p=>!p))continue;
    poly(ctx,c,'#3a3f45');
    // threshold + centreline dashes
    ctx.strokeStyle='rgba(255,255,255,0.9)';
    for(let i=-5;i<=5;i++){
      const p1=proj(rw.x+fx*i*52,y+0.4,rw.z+fz*i*52),p2=proj(rw.x+fx*(i*52+26),y+0.4,rw.z+fz*(i*52+26));
      if(p1&&p2){ctx.lineWidth=clamp(p1.s*3.2,1,7);ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();}
    }
    // edge lights
    for(let i=-6;i<=6;i++)for(const s of[-1,1]){
      const p=proj(rw.x+fx*i*50+rx*s*(Wd+4),y+1,rw.z+fz*i*50+rz*s*(Wd+4));
      if(p){ctx.beginPath();ctx.arc(p.x,p.y,clamp(p.s*2.2,1,4),0,7);
        ctx.fillStyle=(Math.floor(t*2)+i)%2?'#ffd76a':'#fff3c4';ctx.fill();}
    }
    // tower + beacon near runway
    const tx=rw.x+rx*(Wd+70),tz=rw.z+rz*(Wd+70),th=terrainHeight(tx,tz);
    const b=proj(tx,th,tz),top=proj(tx,th+58,tz);
    if(b&&top){ctx.strokeStyle='#d8dde2';ctx.lineWidth=clamp(b.s*7,1,9);
      ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(top.x,top.y);ctx.stroke();
      ctx.beginPath();ctx.arc(top.x,top.y,clamp(top.s*6,1.5,7),0,7);
      ctx.fillStyle=Math.floor(t*1.6)%2?'#ff5a4e':'#ffb3ab';ctx.fill();}
  }
}
function drawScenery(ctx,pal,cam,proj){
  const items=[];
  for(const tr of TREES){const d=Math.hypot(tr.x-cam.x,tr.z-cam.z);if(d<2700)items.push({k:'t',o:tr,d});}
  for(const hs of HOUSES){const d=Math.hypot(hs.x-cam.x,hs.z-cam.z);if(d<3800)items.push({k:'h',o:hs,d});}
  items.sort((a,b)=>b.d-a.d);
  for(const it of items.slice(0,200)){
    const o=it.o,p=proj(o.x,o.y,o.z);if(!p||p.x<-90||p.x>CLIPW+90||p.y<-90||p.y>CLIPH+90)continue;
    if(it.k==='t'){
      const hgt=clamp(p.s*26*o.s,1.5,60),w=hgt*0.42;
      ctx.fillStyle=o.c>0.8?'#2e7d4f':'#256b3c';
      ctx.beginPath();ctx.moveTo(p.x,p.y-hgt);ctx.lineTo(p.x-w/2,p.y);ctx.lineTo(p.x+w/2,p.y);ctx.closePath();ctx.fill();
      ctx.fillStyle='rgba(255,255,255,0.14)';
      ctx.beginPath();ctx.moveTo(p.x,p.y-hgt);ctx.lineTo(p.x,p.y);ctx.lineTo(p.x+w/2,p.y);ctx.closePath();ctx.fill();
    }else{
      const w=clamp(p.s*30*o.s,2,70),h=w*0.62;
      ctx.fillStyle=['#e8ddc8','#d9c8a8','#cbb7d9','#b8d2e0'][Math.floor(o.c*4)%4];
      ctx.fillRect(p.x-w/2,p.y-h,w,h);
      ctx.fillStyle=['#a34a32','#7d4a2d','#5d6b7a'][Math.floor(o.c*3)%3];
      ctx.beginPath();ctx.moveTo(p.x-w/2-2,p.y-h);ctx.lineTo(p.x,p.y-h-w*0.34);ctx.lineTo(p.x+w/2+2,p.y-h);ctx.closePath();ctx.fill();
      if(p.s>0.25){ctx.fillStyle='rgba(255,214,120,0.95)';ctx.fillRect(p.x-w*0.28,p.y-h*0.62,w*0.18,h*0.3);ctx.fillRect(p.x+w*0.1,p.y-h*0.62,w*0.18,h*0.3);}
    }
  }
}
function drawClouds(ctx,W,H,pal,cam,proj,t,behind){
  let drawn=0;
  for(const c of CLOUDS){
    if(drawn>=30)break;
    // wrap clouds around the camera so the sky is never empty
    let x=c.x,z=c.z;
    x=cam.x+(((x-cam.x+7500)%15000+15000)%15000-7500);
    z=cam.z+(((z-cam.z+6000)%12000+12000)%12000-6000);
    const p=proj(x+Math.sin(t*0.02+c.s)*40,c.y,z);
    if(!p||p.z<800||p.x<-W*0.45||p.x>W*1.45||p.y<-H*0.4||p.y>H*0.95)continue;
    const w=clamp(p.s*c.s,10,W*0.36),h=w*0.3;
    ctx.fillStyle=`rgba(255,255,255,${c.a*(behind?0.75:0.5)})`;
    for(const [ox,oy,r] of [[-0.32,0.08,0.3],[0,-0.1,0.42],[0.34,0.06,0.32],[0.1,0.14,0.36]]){
      ctx.beginPath();ctx.ellipse(p.x+ox*w,p.y+oy*h,r*w,r*h*1.5,0,0,7);ctx.fill();
    }
    drawn++;
    ctx.fillStyle=`rgba(180,200,220,${c.a*0.35})`;
    ctx.beginPath();ctx.ellipse(p.x,p.y+h*0.28,w*0.42,h*0.4,0,0,7);ctx.fill();
  }
}
function drawRings(ctx,state,proj,t){
  const rings=state.course?state.course.rings:[];
  const sorted=rings.map((r,i)=>({r,i,d:Math.hypot(r.x-state.plane.x,r.z-state.plane.z)}))
    .sort((a,b)=>b.d-a.d);
  for(const {r,i} of sorted){
    if(r.d>7200)continue;
    const next=state.ringIdx===i,done=i<state.ringIdx;
    // ring plane faces along course direction
    const prev=rings[Math.max(0,i-1)],nxt=rings[Math.min(rings.length-1,i+1)];
    let nx=nxt.x-prev.x,nz=nxt.z-prev.z;const nl=Math.hypot(nx,nz)||1;nx/=nl;nz/=nl;
    const rx=-nz,rz=nx; // horizontal ring axis
    const pts=[];
    for(let k=0;k<=28;k++){
      const a=k/28*Math.PI*2;
      const p=proj(r.x+rx*Math.cos(a)*r.r,r.y+Math.sin(a)*r.r,r.z+rz*Math.cos(a)*r.r);
      if(!p){pts.length=0;break;}
      pts.push(p);
    }
    if(!pts.length)continue;
    if(pts[0].s*r.r>CLIPW*0.85)continue; // ring engulfs camera: skip the giant stroke
    const pulse=next?1+Math.sin(t*5)*0.16:1;
    ctx.lineJoin='round';
    ctx.strokeStyle=done?'rgba(90,220,140,0.16)':next?'rgba(255,190,60,0.35)':'rgba(64,224,208,0.28)';
    ctx.lineWidth=clamp(pts[0].s*11*pulse,2,26);
    ctx.beginPath();pts.forEach((p,k)=>k?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();
    ctx.strokeStyle=done?'rgba(90,220,140,0.45)':next?'#ffcf4d':'#4fe3d0';
    ctx.lineWidth=clamp(pts[0].s*4.4*pulse,1.2,11);
    ctx.beginPath();pts.forEach((p,k)=>k?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();
    // chevrons on the next ring + light pillar
    if(next){
      const c=proj(r.x,r.y,r.z);
      if(c){
        ctx.fillStyle='#ffcf4d';
        const s=clamp(c.s*16,5,26),bob=Math.sin(t*4)*4;
        ctx.beginPath();ctx.moveTo(c.x-s,c.y-s*1.7+bob);ctx.lineTo(c.x+s,c.y-s*1.7+bob);ctx.lineTo(c.x,c.y-s*0.8+bob);ctx.closePath();ctx.fill();
        const base=proj(r.x,Math.max(0,terrainHeight(r.x,r.z)),r.z);
        if(base){const g=ctx.createLinearGradient(c.x,c.y,c.x,base.y);
          g.addColorStop(0,'rgba(255,207,77,0.4)');g.addColorStop(1,'rgba(255,207,77,0)');
          ctx.strokeStyle=g;ctx.lineWidth=clamp(c.s*7,1.5,10);
          ctx.beginPath();ctx.moveTo(c.x,c.y);ctx.lineTo(base.x,base.y);ctx.stroke();}
      }
    }
  }
}
function shade(hex,f){const c=hexRgb(hex);return css([clamp(c[0]*f,0,255),clamp(c[1]*f,0,255),clamp(c[2]*f,0,255)]);}
function drawAircraft(ctx,W,H,state,t){
  const ac=state.aircraft,pl=state.plane;
  const cx=W/2,cy=H*0.62+Math.sin(t*2.1)*3-pl.pitch*46;
  const S=H/720;
  ctx.save();ctx.translate(cx,cy);ctx.rotate(-pl.roll*0.92);ctx.scale(S,S);
  // shadow hint handled in world pass; here: detailed rear three-quarter plane
  const body=ac.color,acc=ac.accent;
  // tail fin + horizontal stabilisers
  poly(ctx,[{x:-16,y:-46},{x:0,y:-108},{x:20,y:-104},{x:16,y:-44}],shade(acc,1.0));
  poly(ctx,[{x:0,y:-108},{x:20,y:-104},{x:16,y:-44},{x:2,y:-46}],shade(acc,0.78));
  poly(ctx,[{x:-96,y:-30},{x:-14,y:-42},{x:14,y:-42},{x:96,y:-30},{x:88,y:-16},{x:-88,y:-16}],shade(body,0.82));
  // main wings with dihedral, aileron split, tip lights
  poly(ctx,[{x:-238,y:6},{x:-34,y:-20},{x:-30,y:16},{x:-222,y:30}],shade(body,0.94));
  poly(ctx,[{x:238,y:6},{x:34,y:-20},{x:30,y:16},{x:222,y:30}],shade(body,1.06));
  poly(ctx,[{x:-238,y:6},{x:-222,y:30},{x:-196,y:28},{x:-210,y:8}],shade(acc,1.0));
  poly(ctx,[{x:238,y:6},{x:222,y:30},{x:196,y:28},{x:210,y:8}],shade(acc,1.0));
  ctx.strokeStyle='rgba(0,0,0,0.25)';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(-150,-4);ctx.lineTo(-146,22);ctx.moveTo(150,-4);ctx.lineTo(146,22);ctx.stroke();
  const blink=Math.floor(t*2.4)%2===0;
  ctx.beginPath();ctx.arc(-236,10,6,0,7);ctx.fillStyle=blink?'#ff4b3e':'#8a2a22';ctx.fill();
  ctx.beginPath();ctx.arc(236,10,6,0,7);ctx.fillStyle=blink?'#3eff7a':'#1e7a3c';ctx.fill();
  // fuselage (tapered, shaded sides + spine highlight)
  poly(ctx,[{x:-30,y:-44},{x:0,y:-58},{x:30,y:-44},{x:36,y:34},{x:16,y:66},{x:-16,y:66},{x:-36,y:34}],shade(body,1.0));
  poly(ctx,[{x:0,y:-58},{x:30,y:-44},{x:36,y:34},{x:16,y:66},{x:0,y:66}],shade(body,0.8));
  poly(ctx,[{x:-30,y:-44},{x:0,y:-58},{x:0,y:66},{x:-16,y:66},{x:-36,y:34}],shade(body,1.12));
  // cheatline stripe
  poly(ctx,[{x:-34,y:8},{x:34,y:8},{x:35,y:22},{x:-35,y:22}],shade(acc,1.05));
  // canopy glass with sky reflection
  const cg=ctx.createLinearGradient(0,-70,0,-8);
  cg.addColorStop(0,'#cfeaff');cg.addColorStop(0.5,'#4a7fa8');cg.addColorStop(1,'#22384c');
  ctx.beginPath();ctx.ellipse(0,-34,21,34,0,0,7);ctx.fillStyle=cg;ctx.fill();
  ctx.beginPath();ctx.ellipse(-7,-48,7,16,-0.4,0,7);ctx.fillStyle='rgba(255,255,255,0.65)';ctx.fill();
  ctx.strokeStyle='rgba(20,30,40,0.55)';ctx.lineWidth=2.5;
  ctx.beginPath();ctx.ellipse(0,-34,21,34,0,0,7);ctx.stroke();
  // nose + spinning propeller blur
  ctx.beginPath();ctx.ellipse(0,62,17,12,0,0,7);ctx.fillStyle=shade(acc,0.9);ctx.fill();
  if(pl.throttle>0.03||pl.speed>20){
    ctx.save();ctx.translate(0,64);ctx.rotate(t*38);
    ctx.fillStyle='rgba(30,34,40,0.35)';
    ctx.beginPath();ctx.ellipse(0,0,52,6,0,0,7);ctx.fill();
    ctx.beginPath();ctx.ellipse(0,0,6,52,0,0,7);ctx.fill();ctx.restore();
    ctx.beginPath();ctx.arc(0,64,8,0,7);ctx.fillStyle='#e8e2d4';ctx.fill();
  }
  // exhaust wisps at high throttle
  if(pl.throttle>0.75){
    ctx.fillStyle='rgba(255,255,255,0.35)';
    for(let i=0;i<5;i++){const yy=74+i*13+((t*60+i*7)%9);
      ctx.beginPath();ctx.ellipse((i%2?9:-9),yy,6+i*2.4,4+i*1.6,0,0,7);ctx.fill();}
  }
  ctx.restore();
}
function gauge(ctx,x,y,r,label,value,min,max,unit,fmt){
  ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fillStyle='#141a20';ctx.fill();
  ctx.lineWidth=3;ctx.strokeStyle='#8fa3b3';ctx.stroke();
  for(let i=0;i<=10;i++){
    const a=Math.PI*0.75+i/10*Math.PI*1.5;
    ctx.strokeStyle=i%5===0?'#e8f0f6':'#5d7182';ctx.lineWidth=i%5===0?2.4:1.2;
    ctx.beginPath();
    ctx.moveTo(x+Math.cos(a)*r*0.8,y+Math.sin(a)*r*0.8);
    ctx.lineTo(x+Math.cos(a)*r*0.94,y+Math.sin(a)*r*0.94);ctx.stroke();
  }
  const t=clamp((value-min)/(max-min),0,1),a=Math.PI*0.75+t*Math.PI*1.5;
  ctx.strokeStyle='#ffb84d';ctx.lineWidth=3.4;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*r*0.78,y+Math.sin(a)*r*0.78);ctx.stroke();
  ctx.beginPath();ctx.arc(x,y,r*0.1,0,7);ctx.fillStyle='#e8f0f6';ctx.fill();
  ctx.fillStyle='#bcd2e2';ctx.font=`600 ${Math.max(10,r*0.24)}px system-ui`;ctx.textAlign='center';
  ctx.fillText(label,x,y+r*0.52);
  ctx.fillStyle='#fff';ctx.font=`700 ${Math.max(11,r*0.3)}px system-ui`;
  ctx.fillText(fmt?fmt(value):Math.round(value)+unit,x,y-r*0.34);
}
function drawCockpit(ctx,W,H,state,t){
  const pl=state.plane,S=H/720;
  // frame pillars + glareshield
  ctx.fillStyle='#20262e';
  poly(ctx,[{x:0,y:0},{x:W*0.075,y:0},{x:W*0.16,y:H},{x:0,y:H}],'#20262e');
  poly(ctx,[{x:W,y:0},{x:W*0.925,y:0},{x:W*0.84,y:H},{x:W,y:H}],'#20262e');
  poly(ctx,[{x:0,y:0},{x:W,y:0},{x:W,y:H*0.055},{x:0,y:H*0.055}],'#262d36');
  // instrument panel
  const py=H*0.755;
  const g=ctx.createLinearGradient(0,py,0,H);
  g.addColorStop(0,'#2c343f');g.addColorStop(1,'#171c22');
  ctx.fillStyle=g;ctx.fillRect(W*0.1,py,W*0.8,H-py);
  ctx.fillStyle='#39434f';ctx.fillRect(W*0.1,py,W*0.8,5);
  const cy=py+(H-py)*0.52,r=(H-py)*0.36;
  const xs=[0.228,0.362,0.5,0.638,0.772].map(f=>W*f);
  gauge(ctx,xs[0],cy,r,'SPEED kt',pl.speed*1.94,0,320,'');
  gauge(ctx,xs[1],cy,r,'ALTITUDE ft',Math.max(0,pl.y*3.28),0,8000,'',v=>Math.round(v/10)*10);
  // artificial horizon (centre)
  ctx.save();
  ctx.beginPath();ctx.arc(xs[2],cy,r,0,7);ctx.clip();
  ctx.translate(xs[2],cy);ctx.rotate(pl.roll);
  const off=clamp(pl.pitch*160,-r,r);
  ctx.fillStyle='#3a7cc4';ctx.fillRect(-r*1.6,-r*1.6+off,r*3.2,r*1.6);
  ctx.fillStyle='#7a5a38';ctx.fillRect(-r*1.6,off,r*3.2,r*1.6);
  ctx.fillStyle='#fff';ctx.fillRect(-r*1.6,off-1.5,r*3.2,3);
  ctx.restore();
  ctx.beginPath();ctx.arc(xs[2],cy,r,0,7);ctx.lineWidth=3;ctx.strokeStyle='#8fa3b3';ctx.stroke();
  ctx.strokeStyle='#ffcf4d';ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(xs[2]-r*0.55,cy);ctx.lineTo(xs[2]-r*0.16,cy);
  ctx.moveTo(xs[2]+r*0.16,cy);ctx.lineTo(xs[2]+r*0.55,cy);ctx.stroke();
  ctx.beginPath();ctx.arc(xs[2],cy,4,0,7);ctx.fillStyle='#ffcf4d';ctx.fill();
  gauge(ctx,xs[3],cy,r,'HEADING',((pl.heading%360)+360)%360,0,360,'°');
  gauge(ctx,xs[4],cy,r,'VSI ft/m',pl.vspeed*197,-2000,2000,'',v=>(v>0?'+':'')+Math.round(v/50)*50);
  // throttle quadrant + warning lamps
  const tx=W*0.862,ty=py+14,th=H-py-30;
  ctx.fillStyle='#141a20';ctx.fillRect(tx,ty,16,th);
  ctx.fillStyle='#ffb84d';ctx.fillRect(tx,ty+th*(1-pl.throttle),16,th*pl.throttle);
  ctx.fillStyle='#bcd2e2';ctx.font=`600 ${11*S+4}px system-ui`;ctx.textAlign='center';
  ctx.fillText('THR',tx+8,ty-4);
  const stall=pl.speed<state.aircraft.stall&&pl.y>terrainHeight(pl.x,pl.z)+24;
  const lamps=[[stall,'STALL','#ff4b3e'],[pl.throttle>0.9,'PWR','#ffb84d'],[true,'NAV','#3eff7a']];
  lamps.forEach(([on,label,col],i)=>{
    const lx=W*0.125,ly=py+22+i*30*S;
    ctx.beginPath();ctx.arc(lx,ly,7*S+2,0,7);
    ctx.fillStyle=on?col:'#333c46';ctx.fill();
    ctx.fillStyle='#bcd2e2';ctx.textAlign='left';ctx.font=`600 ${11*S+4}px system-ui`;
    ctx.fillText(label,lx+14,ly+4);
  });
  // yoke
  ctx.save();ctx.translate(W/2,H*0.97);ctx.rotate(-pl.roll*0.7);
  ctx.strokeStyle='#10141a';ctx.lineWidth=13*S;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-90*S,-26*S);ctx.quadraticCurveTo(0,16*S,90*S,-26*S);ctx.stroke();
  ctx.restore();
}
function drawParticles(ctx,state,proj){
  for(const p of state.particles||[]){
    const s=proj(p.x,p.y,p.z);if(!s||s.x<-40||s.x>CLIPW+40||s.y<-40||s.y>CLIPH+40)continue;
    ctx.globalAlpha=clamp(p.life,0,1);
    ctx.fillStyle=p.color;
    ctx.beginPath();ctx.arc(s.x,s.y,clamp(s.s*p.size,1,14),0,7);ctx.fill();
  }
  ctx.globalAlpha=1;
}
function render(ctx,W,H,state,t){
  CLIPW=W;CLIPH=H;
  const pal=PALETTES[state.weather]||PALETTES.Clear;
  const pl=state.plane;
  const chase=state.camera==='chase';
  const back=chase?64:0,up=chase?17:3.2;
  const cam={x:pl.x-Math.sin(pl.yaw)*back,y:pl.y+up,z:pl.z+Math.cos(pl.yaw)*back,
    yaw:pl.yaw,pitch:pl.pitch-(chase?0.055:0),rollView:-pl.roll*(chase?0.5:0.92)};
  const proj=makeProjector(W,H,cam);
  drawSky(ctx,W,H,pal,cam,t);
  drawClouds(ctx,W,H,pal,cam,proj,t,true);
  drawWater(ctx,W,H,pal,cam,proj,t);
  drawTerrain(ctx,W,H,pal,cam,proj);
  drawRunways(ctx,pal,cam,proj,t);
  drawScenery(ctx,pal,cam,proj);
  drawRings(ctx,state,proj,t);
  drawParticles(ctx,state,proj);
  if(chase){
    // aircraft ground shadow
    const gy=Math.max(0,terrainHeight(pl.x,pl.z));
    const sp=proj(pl.x,gy+1,pl.z);
    if(sp&&pl.y-gy<700){
      ctx.fillStyle=`rgba(10,20,30,${clamp(0.34-(pl.y-gy)/2200,0.05,0.34)})`;
      ctx.beginPath();ctx.ellipse(sp.x,sp.y,clamp(sp.s*46,4,90),clamp(sp.s*13,2,26),0,0,7);ctx.fill();
    }
    drawAircraft(ctx,W,H,state,t);
  }else drawCockpit(ctx,W,H,state,t);
  return {cam,proj};
}
function drawMinimap(ctx,size,state){
  const pl=state.plane,scale=size/15000;
  ctx.clearRect(0,0,size,size);
  ctx.fillStyle='rgba(16,44,66,0.88)';
  ctx.beginPath();ctx.arc(size/2,size/2,size/2-1,0,7);ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(size/2,size/2,size/2-1,0,7);ctx.clip();
  for(const isl of ISLANDS){
    const x=size/2+(isl.x-pl.x)*scale,y=size/2+(isl.z-pl.z)*scale;
    ctx.fillStyle='#4d9e5f';
    ctx.beginPath();ctx.arc(x,y,Math.max(3,isl.radius*scale*0.8),0,7);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.75)';ctx.font='8px system-ui';ctx.textAlign='center';
    if(state.course&&isl.id===state.course.island)ctx.fillText(isl.name,x,y+2);
  }
  if(state.course)state.course.rings.forEach((r,i)=>{
    const x=size/2+(r.x-pl.x)*scale,y=size/2+(r.z-pl.z)*scale;
    ctx.beginPath();ctx.arc(x,y,i===state.ringIdx?4.5:2.6,0,7);
    ctx.fillStyle=i<state.ringIdx?'#5adc8c':i===state.ringIdx?'#ffcf4d':'#4fe3d0';ctx.fill();
  });
  // plane arrow
  ctx.save();ctx.translate(size/2,size/2);ctx.rotate(pl.yaw);
  ctx.fillStyle='#fff';
  ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(5,6);ctx.lineTo(0,3);ctx.lineTo(-5,6);ctx.closePath();ctx.fill();
  ctx.restore();
  ctx.fillStyle='#fff';ctx.font='700 10px system-ui';ctx.textAlign='center';
  ctx.fillText('N',size/2,12);
  ctx.restore();
  ctx.beginPath();ctx.arc(size/2,size/2,size/2-1,0,7);
  ctx.strokeStyle='rgba(255,255,255,0.5)';ctx.lineWidth=1.5;ctx.stroke();
}
window.SkyRender={render,drawMinimap,PALETTES};

})();
