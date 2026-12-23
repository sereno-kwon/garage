/* 창고 장면. 단위는 미터, x 오른쪽 / y 위 / z 안쪽, 건물 앞면이 z = 0.
   바깥에서 셔터(open 0→1)가 올라가고 카메라(walk 0→1)가 안으로 들어갑니다. */
(() => {
'use strict';
const C = {bg:'#f6f6f4', wall:'#fbfbfa', ink:'#1c1d21', soft:'#a5a7a8', faint:'#dcddd9', floor:'#ecece8', back:'#f1f1ee', sky:'#aacedc', skyDeep:'#8dbccd', blue:'#4a95af', wood:'#f3ead9', woodLine:'#b9ad97', off:'#6fadc4', offLine:'#33748c'};
const D = {w:16, h:7.2, sill:0};                 // 셔터 문
const B = {w:47, h:14};                          // 건물
const R = {w:15, h:11, d:30};                    // 내부 (w는 반폭)
const PAL = {w:2.3, d:1.7, h:.27};
const root = document.documentElement, body = document.body;
const cv = document.getElementById('view'), g = cv.getContext('2d');
const door = document.getElementById('door'), card = document.getElementById('card'), closeBtn = document.getElementById('close');
const lis = [...document.querySelectorAll('#goods li')];
const data = JSON.parse(document.getElementById('week').textContent), items = data.items;
const calm = matchMedia('(prefers-reduced-motion:reduce)');   // 켜져 있으면 카메라가 다가가는 대신 부드럽게 장면만 바뀐다
let W=0, H=0, tall=false, cam={x:0,y:0,z:0,f:1,hy:0};
let open=0, walk=0, near=0, sel=-1, lastSel=0, hot=-1, peek=0, peekTo=0, mx=0, mxTo=0;
let going=null, raf=0, last=0;

items.forEach(it => { if (it.image) { const im = new Image(); im.onload = () => { it.img = im; kick(); }; im.src = it.image; } });

/* ---------- 투영 ---------- */
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const smooth=t=>t*t*t*(t*(t*6-15)+10);
const S=z=>cam.f/(z-cam.z);
const X=(x,z)=>W/2+(x-cam.x)*S(z), Y=(y,z)=>cam.hy-(y-cam.y)*S(z);
const nz=z=>Math.max(z,cam.z+.35);
function poly(pts,fill,stroke,lw){g.beginPath();pts.forEach((p,i)=>{const z=nz(p[2]);g[i?'lineTo':'moveTo'](X(p[0],z),Y(p[1],z));});g.closePath();if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.lineWidth=lw||1;g.stroke();}}
function lines(list,stroke,lw){g.beginPath();for(const [a,b] of list){if(a[2]<cam.z+.35&&b[2]<cam.z+.35)continue;const z1=nz(a[2]),z2=nz(b[2]);g.moveTo(X(a[0],z1),Y(a[1],z1));g.lineTo(X(b[0],z2),Y(b[1],z2));}g.strokeStyle=stroke;g.lineWidth=lw||1;g.stroke();}
const rect=(x1,y1,x2,y2,z,fill,stroke,lw)=>poly([[x1,y1,z],[x2,y1,z],[x2,y2,z],[x1,y2,z]],fill,stroke,lw);

/* ---------- 배치와 카메라 ---------- */
function spots(){
  const wide=[[0,8.4],[-3.7,8.4],[3.7,8.4],[-2.95,13.4],[2.95,13.4]], high=[[-1.4,10],[1.4,10],[-1.5,13.9],[1.5,13.9],[0,18.4]];
  const s=(tall?high:wide).slice(0,items.length);
  for(let i=s.length;i<items.length;i++){const k=i-5;s.push([(k%3-1)*3.6,(tall?22:18)+Math.floor(k/3)*4]);}
  return s;
}
let pos=[];
function camAt(){
  // 바깥
  const far=66, scale=Math.min((tall?.56*W/D.w:.84*W/B.w),.64*H/13); B.h=clamp(.66*H/scale,13,tall?32:19);
  const out={x:0,y:1.7,f:scale*far,ground:tall?.72*H:.8*H};
  // 안쪽
  const inn=tall?{y:8.4,z:1,f:Math.min(1.42*W,.84*H),hy:.17*H}:{y:3.7,z:.6,f:Math.min(.6*W,.92*H),hy:.36*H};
  const ref=9, t=walk, d=Math.exp(lerp(Math.log(far+ref),Math.log(ref-inn.z),t));
  const late=tall?t*t*t*t*t*t:t*t;
  const c={x:0,z:ref-d,y:lerp(out.y,inn.y,late),f:Math.exp(lerp(Math.log(out.f*(far+ref)/far),Math.log(inn.f),t)),hy:lerp(out.ground-scale*1.7,inn.hy,late)};
  if(near>0){
    const p=pos[lastSel], n=near, dist=tall?6.6:5.6, f=c.f;
    c.x=lerp(c.x,p[0]+(tall?0:Math.min(400,.4*W)/2*dist/f),n);
    c.z=lerp(c.z,p[1]-dist,n); c.y=lerp(c.y,tall?3.4:2.3,n);
    c.hy=lerp(c.hy,tall?.3*H-(1.2-3.4)*f/dist*-1:.52*H-(2.3-1.25)*f/dist,n);
  }
  c.x+=mx*lerp(.9,.35,walk);
  return c;
}

/* ---------- 바깥 ---------- */
function facade(){
  const a=B.w/2,d=D.w/2;
  g.beginPath();
  const r=(x1,y1,x2,y2)=>{g.moveTo(X(x1,0),Y(y1,0));g.lineTo(X(x2,0),Y(y1,0));g.lineTo(X(x2,0),Y(y2,0));g.lineTo(X(x1,0),Y(y2,0));g.closePath();};
  r(-a,0,a,B.h); r(-d,0,d,D.h);
  g.fillStyle=C.wall; g.fill('evenodd');
  const ribs=[];
  for(let x=-a+.8;x<a;x+=.8){ if(Math.abs(x)<d+.25){ribs.push([[x,D.h+.6,0],[x,B.h,0]]);} else ribs.push([[x,.7,0],[x,B.h,0]]); }
  lines(ribs,C.faint,1);
  lines([[[-a,.7,0],[-d-.25,.7,0]],[[d+.25,.7,0],[a,.7,0]]],C.soft,1);
  // 고창
  if(!tall)for(const s of[-1,1]){const x1=s<0?-a+2.4:d+2.6,x2=s<0?-d-2.6:a-2.4;rect(x1,B.h-3.6,x2,B.h-2.2,0,C.back,C.ink,1);const m=[];for(let i=1;i<6;i++){const x=lerp(x1,x2,i/6);m.push([[x,B.h-3.6,0],[x,B.h-2.2,0]]);}lines(m,C.soft,1);}
  // 사람 문
  const px=d+(tall?6:4.2); rect(px,0,px+1.1,2.2,0,C.bg,C.ink,1); rect(px+.2,1.3,px+.9,1.95,0,C.back,C.soft,1); lines([[[px+.9,1.05,0],[px+.72,1.05,0]]],C.ink,1.5);
  lines([[[px+.55,2.75,0],[px+.55,2.95,0]],[[px+.3,2.75,0],[px+.8,2.75,0]]],C.ink,1.5);
  // 윤곽, 지붕
  rect(-a,0,a,B.h,0,null,C.ink,1.25);
  rect(-a-.35,B.h,a+.35,B.h+.3,0,C.wall,C.ink,1.25);
  // 문틀, 셔터 박스
  rect(-d-.25,0,-d,D.h,0,C.wall,C.ink,1); rect(d,0,d+.25,D.h,0,C.wall,C.ink,1);
  rect(-d-.45,D.h,d+.45,D.h+.6,0,C.ink);
  // 간판
  const fs=1.75*S(0); g.fillStyle=C.ink; g.textAlign='left'; g.textBaseline='alphabetic';
  g.font=`800 ${fs}px "Pretendard Variable",Pretendard,sans-serif`; try{g.letterSpacing=(-.05*fs)+'px';}catch(e){}
  g.fillText('rubi garage',X(-d-.45,0),Y(D.h+1.75,0)); try{g.letterSpacing='0px';}catch(e){}
  // 볼라드, 세워 둔 자전거
  if(!tall)for(const s of[-1,1])rect(s*(d+.95)-.14,0,s*(d+.95)+.14,1.15,0,C.sky,C.ink,1);
}
function shutter(){
  const lift=clamp(open*(D.h+.1)+peek,0,D.h+.1), d=D.w/2, bot=lift;
  if(bot>=D.h)return;
  rect(-d,bot,d,D.h,0,C.sky);
  const sl=[],pitch=.36;
  for(let y=bot+.42;y<D.h;y+=pitch)sl.push([[-d,y,0],[d,y,0]]);
  if(pitch*S(0)>2.2)lines(sl,C.skyDeep,1);
  rect(-d,bot,d,bot+.3,0,C.sky,C.ink,1.25);
  rect(-.75,bot+.52,.75,bot+.66,0,C.ink);
  // 바닥에 새는 빛
  rect(-d,0,d,D.h,0,null,C.ink,1);
}

/* ---------- 안쪽 ---------- */
let racks=null;
function seed(){let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647;racks=[];for(let z=3;z<27;z+=3)for(let l=0;l<4;l++){let u=.15;while(u<2.5){const w=.45+r()*.6,h=.45+r()*.95;if(u+w>2.85)break;if(r()>.2)racks.push([z+u,z+u+w,l*2.1+.3,l*2.1+.3+h,r()<.13]);u+=w+.06+r()*.2;}}}
function room(){
  const w=R.w,h=R.h,d=R.d,z0=0;
  poly([[-w,0,z0],[w,0,z0],[w,0,d],[-w,0,d]],C.floor);
  poly([[-w,0,z0],[-w,h,z0],[-w,h,d],[-w,0,d]],C.bg); poly([[w,0,z0],[w,h,z0],[w,h,d],[w,0,d]],C.bg);
  poly([[-w,h,z0],[w,h,z0],[w,h,d],[-w,h,d]],C.bg);
  rect(-w,0,w,h,d,C.back,C.soft,1);
  const j=[];for(let x=-12;x<=12;x+=4)j.push([[x,0,z0],[x,0,d]]);for(let z=4;z<d;z+=4)j.push([[-w,0,z],[w,0,z]]);lines(j,'#dfdfda',1);
  lines([[[-w,0,z0],[-w,0,d]],[[w,0,z0],[w,0,d]],[[-w,h,z0],[-w,h,d]],[[w,h,z0],[w,h,d]]],C.soft,1);
  // 뒷벽 글자
  const s=S(d),fs=3.1*s; g.fillStyle=C.sky; g.textAlign='center'; g.textBaseline='alphabetic';
  g.font=`800 ${fs}px "Pretendard Variable",Pretendard,sans-serif`; g.fillText('Week '+data.no,X(0,d),Y(tall?3.4:5.5,d));
  // 트러스
  for(let z=26;z>=2;z-=6){const t=[[[-w,h-.2,z],[w,h-.2,z]],[[-w,h-1.4,z],[w,h-1.4,z]]];for(let x=-w;x<w;x+=2.5){t.push([[x,h-1.4,z],[x+1.25,h-.2,z]],[[x+1.25,h-.2,z],[x+2.5,h-1.4,z]]);}lines(t,'#c6c8c6',1);}
  // 랙
  for(const sd of[-1,1]){const x=sd*10.5,p=[];
    for(const b of racks)poly([[x,b[2],b[0]],[x,b[2],b[1]],[x,b[3],b[1]],[x,b[3],b[0]]],b[4]?C.sky:C.wall,C.soft,1);
    for(let z=3;z<=27;z+=3)p.push([[x,0,z],[x,8.6,z]]);for(let l=0;l<4;l++)p.push([[x,l*2.1+.28,3],[x,l*2.1+.28,27]],[[x,l*2.1+.14,3],[x,l*2.1+.14,27]]);lines(p,'#8f9294',1);}
  // 등
  for(let z=22;z>=6;z-=8)for(const x of[-5,5]){lines([[[x-1,h-1.4,z],[x-1,7.9,z]],[[x+1,h-1.4,z],[x+1,7.9,z]]],C.soft,1);rect(x-1.8,7.65,x+1.8,7.9,z,C.wall,C.ink,1);lines([[[x-1.7,7.55,z],[x+1.7,7.55,z]]],C.blue,2);}
}
function pallet(i){
  const [x,z]=pos[i],w=PAL.w/2,zf=z-PAL.d/2,zb=z+PAL.d/2,h=PAL.h; if(zf<cam.z+.5)return;
  const on=(hot===i&&!near)||(near>0&&lastSel===i), a=on?1:0, off=items[i].channel==='offline', wd=off?C.off:C.wood;
  poly([[x-w-.2,0,zf-.2],[x+w+.2,0,zf-.2],[x+w+.2,0,zb+.2],[x-w-.2,0,zb+.2]],a?C.sky:null,C.blue,1.5);
  // 옆면
  const sd=cam.x>x?1:-1; if(Math.abs(cam.x-x)>w)poly([[x+sd*w,0,zf],[x+sd*w,h,zf],[x+sd*w,h,zb],[x+sd*w,0,zb]],wd,C.ink,1);
  // 앞면: 상판, 블록, 하판
  rect(x-w,h-.07,x+w,h,zf,wd,C.ink,1); rect(x-w,0,x+w,.05,zf,wd,C.ink,1);
  for(const k of[-w,-.17,w-.34])rect(x+k,.05,x+k+.34,h-.07,zf,wd,C.ink,1);
  poly([[x-w,h,zf],[x+w,h,zf],[x+w,h,zb],[x-w,h,zb]],wd,C.ink,1);
  const b=[];for(let k=1;k<6;k++){const q=lerp(zf,zb,k/6);b.push([[x-w,h,q],[x+w,h,q]]);}lines(b,off?C.offLine:C.woodLine,1);
  const it=items[i];
  if(it.img){const iw=it.width||1.7,s=S(z),pw=iw*s,ph=pw*it.img.height/it.img.width;g.drawImage(it.img,X(x,z)-pw/2,Y(h,z)-ph,pw,ph);}
  else sprite(it.draw,x,h,z,it.width||1.7);
  if(off)board(x-w+.12,h,zf);
}
// 오프라인 전용 팻말. 멀리 있어도 읽히도록 최소 크기를 둡니다
function board(x,y,z){
  const s=S(z),k=Math.max(1,walk>.8?66/(.92*s)*(walk-.8)*5:0),bw=.92*k*s,bh=.25*k*s,l=X(x,z),b=Y(y,z)-.03*s;
  g.fillStyle=C.ink;g.fillRect(l,b-bh,bw,bh);g.fillRect(l+bw*.12,b,bw*.05,.03*s);g.fillRect(l+bw*.83,b,bw*.05,.03*s);
  g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font=`600 ${bh*.56}px "Pretendard Variable",Pretendard,sans-serif`;g.fillText('오프라인 전용',l+bw/2,b-bh*.48);
}

/* ---------- 예시 제품 그림: 100 = 기준 폭의 절반, 바닥 가운데가 원점 ---------- */
const P=d=>new Path2D(d);
const circ=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0z`;
const spokes=(x,y,r,n)=>{let s='';for(let i=0;i<n;i++){const a=i*Math.PI/n;s+=`M${x-r*Math.cos(a)} ${y-r*Math.sin(a)}L${x+r*Math.cos(a)} ${y+r*Math.sin(a)}`;}return s;};
const rr=(x,y,w,h)=>`M${x} ${y}h${w}v${h}h${-w}z`;
const O={ // [경로, 채움, 선굵기 배율]
  bicycle:[[circ(-61,-37,37),C.wall],[circ(61,-37,37),C.wall],[circ(-61,-37,33),0,.6],[circ(61,-37,33),0,.6],[spokes(-61,-37,33,8)+spokes(61,-37,33,8),0,.35],
    ['M-61 -37L-12 -34L-27 -88L-61 -37M-12 -34L41 -80M-27 -86L38 -92',0,2.6],['M36 -98L42 -76Q46 -58 61 -37',0,2.6],['M-27 -88L-31 -103',0,1.6],
    ['M-46 -105Q-30 -110 -15 -104L-30 -101z',C.ink],['M36 -98L34 -107L50 -109Q62 -106 57 -96Q54 -90 47 -92',0,1.7],[circ(-12,-34,9),C.sky],['M-12 -34L-3 -18M-8 -17H3',0,1.6]],
  wheels:[[circ(28,-72,72),C.wall],[circ(28,-72,64),C.back,.8],[spokes(28,-72,64,12),0,.4],[circ(28,-72,8),C.wall],
    [circ(-28,-70,70),C.wall],[circ(-28,-70,61),C.sky,.8],[spokes(-28,-70,61,12),0,.4],[circ(-28,-70,11),C.wall],[circ(-28,-70,4),C.ink]],
  drawers:[[rr(-88,-112,176,112),C.wall],[rr(-78,-103,48,27)+rr(-24,-103,48,27)+rr(30,-103,48,27)+rr(-78,-68,48,27)+rr(30,-68,48,27)+rr(-78,-33,48,27)+rr(-24,-33,48,27)+rr(30,-33,48,27),C.back,.8],
    [rr(-24,-73,48,14),C.blue,.8],[rr(-28,-63,56,31),C.wall],['M-60 -90h12M-6 -90h12M48 -90h12M-60 -55h12M-6 -48h12M48 -55h12M-60 -20h12M-6 -20h12M48 -20h12',0,1.8],
    [rr(-62,-128,14,16),C.wall],[rr(-68,-138,26,10),C.wall],['M-62 -121l14 -3M-62 -116l14 -3',0,.6],['M36 -142l13 7v15l-13 8l-13 -8v-15z',C.wall],[circ(36,-127,6),C.back]],
  tires:[[0,-24,1],[1,-48,0],[-2,-72,0],[2,-96,1]].flatMap(([x,y,c])=>[[`M${x-72} ${y}h144a12 12 0 0 1 0 24h-144a12 12 0 0 1 0 -24z`,c?C.sky:C.wall],[Array.from({length:17},(_,i)=>`M${x-74+i*9} ${y+7}l5 5l-5 5`).join(''),0,.5]])
    .concat([[circ(34,-139,43),C.wall],[circ(34,-139,33),C.bg]]),
  boxes:[[rr(-88,-40,104,40),C.wall],[rr(-92,-46,112,14),C.sky],[rr(-80,-84,100,38),C.wall],[rr(-84,-90,108,14),C.wall],[rr(-78,-118,64,28),C.wall],[rr(-81,-123,70,10),C.sky],
    ['M34 0V-36Q36 -44 46 -42Q52 -26 66 -20Q90 -16 94 -8V0z',C.wall],['M34 -8H94',0,.8],['M50 -32l9 -5M56 -25l9 -5M64 -20l8 -5',0,1]]
};
for(const k in O)O[k]=O[k].map(o=>[P(o[0]),o[1],o[2]||1]);
function sprite(name,x,y,z,w){
  const o=O[name]||O.boxes,s=S(z)*w/200,px=S(z)*w; g.save(); g.translate(X(x,z),Y(y,z)); g.scale(s,s); g.lineJoin=g.lineCap='round'; g.strokeStyle=C.ink;
  const lw=clamp(px/150,.7,1.7)/s;
  for(const [p,f,k] of o){if(f){g.fillStyle=f;g.fill(p);} if(k<.7&&px<70)continue; g.lineWidth=lw*k; g.stroke(p);} g.restore();
}

/* ---------- 강아지 ----------
   그림은 루비개러지 릴스의 원화 프레임. dog-walk: 5×6칸(위 3줄 왼쪽, 아래 3줄 오른쪽), dog-sit: 앉기 12칸, 자기 1칸, 반창고 1칸 */
const art=n=>{const im=new Image();im.onload=()=>kick();im.src=document.currentScript?document.currentScript.dataset[n]:'';return im;};
const walkArt=art('walk'), sitArt=art('sit');
const WK={w:391,h:316,base:311,tall:302}, ST={w:400,h:343,base:336};
const dog={x:-11.6,z:-1.2,to:[],mode:'sleep',dir:1,flip:1,step:0,t:0,v:1.9,face:0,band:false,puff:[],mark:null};
const ready=im=>im.complete&&im.naturalWidth>0;
const dogH=z=>lerp(tall?3.6:3.1,tall?1.05:1.2,smooth(clamp((z+2)/7)));           // 바깥에서는 크게, 안에서는 제품에 맞게
const bed=()=>[tall?-10.3:-11.7,-1.2];                                  // 문 옆 잠자리
function dogTo(pts,v,face,done){dog.to=pts.map(p=>[p[0],p[1]]);dog.v=v;dog.face=face||0;dog.done=done||null;dog.mode='walk';dog.t=0;kick();}
function toBed(){[dog.x,dog.z]=bed();dog.to=[];dog.puff=[];dog.dir=dog.flip=1;dog.mode='sleep';dog.t=0;}
function dogStep(dt){
  dog.t+=dt; dog.puff=dog.puff.filter(p=>(p.t+=dt)<.55); if(dog.mark&&(dog.mark.t+=dt)>.7)dog.mark=null;
  if(dog.mode==='walk'&&dog.to.length){
    let left=dog.v*dt;
    while(left>0&&dog.to.length){const [tx,tz]=dog.to[0],dx=tx-dog.x,dz=tz-dog.z,L=Math.hypot(dx,dz);
      if(Math.abs(dx)>.12)dog.dir=dx>0?1:-1;
      if(L<=left){dog.x=tx;dog.z=tz;dog.to.shift();left-=L;}else{dog.x+=dx/L*left;dog.z+=dz/L*left;left=0;}}
    const h=dogH(dog.z),run=dog.v>3; dog.step+=dt*Math.min(run?2.5:1.6,dog.v/(h*(run?.9:.46)));
    if(run&&(dog.pt=(dog.pt||0)+dt)>.1){dog.pt=0;dog.puff.push({x:dog.x-dog.dir*h*.42,z:dog.z,t:0,r:h*(.05+.03*Math.random()),d:-dog.dir});}
    if(!dog.to.length){const f=dog.done;dog.done=null;if(f)f();else{dog.mode='sit';dog.t=0;if(dog.face)dog.dir=dog.face;}}
  }
  if(dog.mode==='sit'&&dog.t>(dog.z<0?1.4:14)&&!near){dog.mode='sleep';dog.t=0;}
  if(dog.mode==='wake'&&dog.t>.42){const f=dog.done;dog.done=null;dog.mode='sit';dog.t=0;if(f)f();}
  const k=dog.dir>0?1:-1; dog.flip+=(k-dog.flip)*(1-Math.exp(-16*dt)); if(Math.abs(k-dog.flip)<.02)dog.flip=k;
}
const dogKey=()=>dog.mode==='walk'?-1:dog.mode==='wake'?-1:dog.mode==='sit'?Math.floor(dog.t*15)%12:100+Math.floor(dog.t*20);
function drawDog(){
  const z=dog.z; if(z<cam.z+.5)return; const s=S(z),h=dogH(z)*s,x=X(dog.x,z),y=Y(0,z)+(z<0?3:0);
  for(const p of dog.puff){const q=p.t/.55,e=1-(1-q)**3,sz=S(p.z);if(p.z<cam.z+.5)continue;g.globalAlpha=1-q*q;g.beginPath();g.arc(X(p.x+p.d*e*.5*dogH(p.z),p.z),Y(p.r+e*.16*dogH(p.z),p.z),p.r*(.6+e)*sz,0,7);g.fillStyle='#fff';g.fill();g.strokeStyle=C.ink;g.lineWidth=clamp(h/90,.8,2.2);g.stroke();}
  g.globalAlpha=1;
  const fx=Math.max(.12,Math.abs(dog.flip)),right=dog.flip>0;
  if(dog.mode==='walk'){
    if(!ready(walkArt))return; const k=h/WK.tall,i=Math.floor((dog.step%1)*15)%15,r=(right?3:0)+Math.floor(i/5);
    g.fillStyle='#262626';g.beginPath();g.ellipse(x+(right?-1:1)*18*k,y,118*k,9*k,0,0,7);g.fill();
    g.drawImage(walkArt,i%5*WK.w,r*WK.h,WK.w,WK.h,x-WK.w/2*k*fx,y-WK.base*k,WK.w*k*fx,WK.h*k);
  }else{
    if(!ready(sitArt))return; const k=h/WK.tall*.88,i=dog.mode==='sleep'?12:Math.floor(dog.t*15)%12,br=dog.mode==='sleep'?1+.012*Math.sin(dog.t*2.2):1;
    const hop=dog.mode==='wake'?Math.sin(Math.PI*clamp(dog.t/.34))*h*.16:0;
    g.save();g.translate(x,y-hop);g.scale((right?-1:1)*fx*k,k*br);
    g.drawImage(sitArt,i%5*ST.w,Math.floor(i/5)*ST.h,ST.w,ST.h,-ST.w/2,-ST.base,ST.w,ST.h);
    if(dog.band)g.drawImage(sitArt,3*ST.w,2*ST.h,ST.w,ST.h,-ST.w/2,-ST.base,ST.w,ST.h);
    g.restore();
    if(dog.mode==='wake'){g.strokeStyle=C.ink;g.lineCap='round';g.lineWidth=clamp(h/40,1.5,5);g.beginPath();for(const a of [-.35,0,.35]){const u=(right?1:-1)*.62+a*(right?1:-1),e=.1*clamp(dog.t/.2);g.moveTo(x+Math.sin(u)*h*(.98+e),y-hop-h*.32-Math.cos(u)*h*(.72+e));g.lineTo(x+Math.sin(u)*h*(1.12+e),y-hop-h*.32-Math.cos(u)*h*(.86+e));}g.stroke();}
    if(dog.mode==='sleep')for(let n=0;n<3;n++){const q=(dog.t*.42+n/3)%1,f=Math.max(8,h*(.1+.11*q));g.globalAlpha=Math.min(1,q*6)*(1-q*q);g.fillStyle=C.ink;g.font=`800 ${f}px "Pretendard Variable",Pretendard,sans-serif`;g.textAlign='center';g.textBaseline='alphabetic';g.fillText('z',x+(right?1:-1)*h*(.42+.28*q)+Math.sin(q*6)*h*.03,y-h*(.95+.42*q));}
    g.globalAlpha=1;
  }
}
// 팔레트를 피해 가는 길: 모서리들을 잇는 최단 경로
function route(ax,az,bx,bz){
  const hw=PAL.w/2+(tall?.1:.55),hd=PAL.d/2+.42,box=pos.map(p=>[p[0]-hw,p[1]-hd,p[0]+hw,p[1]+hd]);
  const inn=(x,z,b)=>x>b[0]+.01&&x<b[2]-.01&&z>b[1]+.01&&z<b[3]-.01;
  for(const b of box)if(inn(bx,bz,b)){const o=[[bz-b[1],bx,b[1]],[bx-b[0]+.5,b[0],bz],[b[2]-bx+.5,b[2],bz],[b[3]-bz+.8,bx,b[3]]].sort((p,q)=>p[0]-q[0])[0];bx=o[1];bz=o[2];}
  const cut=(a,c)=>box.some(b=>{if(inn(a[0],a[1],b))return false;let t0=0,t1=1;for(const [p,d,l,u] of [[a[0],c[0]-a[0],b[0]+.02,b[2]-.02],[a[1],c[1]-a[1],b[1]+.02,b[3]-.02]]){if(Math.abs(d)<1e-6){if(p<=l||p>=u)return false;continue;}let u0=(l-p)/d,u1=(u-p)/d;if(u0>u1)[u0,u1]=[u1,u0];t0=Math.max(t0,u0);t1=Math.min(t1,u1);}return t0<t1-1e-4;});
  const n=[[ax,az],[bx,bz],...box.flatMap(b=>[[b[0],b[1]],[b[2],b[1]],[b[0],b[3]],[b[2],b[3]]]).filter(p=>!box.some(b=>inn(p[0],p[1],b)))];
  const D2=n.map(()=>1e9),pr=[],ok=[];D2[0]=0;
  for(;;){let u=-1;n.forEach((_,i)=>{if(!ok[i]&&D2[i]<1e9&&(u<0||D2[i]<D2[u]))u=i;});if(u<0||u===1)break;ok[u]=1;n.forEach((p,i)=>{if(ok[i])return;const L=Math.hypot(p[0]-n[u][0],p[1]-n[u][1]);if(D2[u]+L<D2[i]&&!cut(n[u],p)){D2[i]=D2[u]+L;pr[i]=u;}});}
  if(D2[1]>=1e9)return[[bx,bz]]; const out=[];for(let i=1;i!==0;i=pr[i])out.unshift(n[i]);return out;
}
const home=()=>tall?[0,8.2]:[-1.86,6.25];
function goTo(x,z,face){dog.band=false;dogTo(route(dog.x,dog.z,x,z),tall?3.4:4.2,face);}
function goToItem(i){const [x,z]=pos[i];tall?goTo(x+.62,z-PAL.d/2-.62,-1):goTo(x+PAL.w/2+.85,z-.45,-1);dog.band=/b grade/i.test(items[i].note||'');}

/* ---------- 그리기 ---------- */
function draw(){
  cam=camAt(); scene();
  if(fade){g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=clamp(1-fade.t/.45);g.drawImage(old,0,0,cv.width,cv.height);g.restore();}
}
function scene(){
  g.fillStyle=C.bg; g.fillRect(0,0,W,H); g.lineJoin='round';
  const outside=cam.z<-.35;
  if(open>0||peek>.001||!outside){
    g.save();
    if(outside){g.beginPath();g.rect(X(-D.w/2,0),Y(D.h,0),D.w*S(0),D.h*S(0));g.clip();}
    room();
    if(dog.mark&&dog.z>0){const m=dog.mark,q=m.t/.7,k=S(m.z)*(.25+.45*q);g.globalAlpha=1-q;g.strokeStyle=C.blue;g.lineWidth=2.5;g.beginPath();g.ellipse(X(m.x,m.z),Y(0,m.z),k,k*.32,0,0,7);g.stroke();g.globalAlpha=1;}
    const q=pos.map((p,i)=>[p[1],()=>{g.globalAlpha=i===lastSel?1:1-.9*near;pallet(i);g.globalAlpha=1;}]);
    if(dog.z>0)q.push([dog.z,drawDog]); q.sort((a,b)=>b[0]-a[0]).forEach(o=>o[1]());
    g.restore();
  }
  if(outside){
    facade(); shutter();
    const y=Y(0,0); g.beginPath(); g.moveTo(0,y); g.lineTo(W,y); g.strokeStyle=C.ink; g.lineWidth=1.25; g.stroke();
    if(dog.z<=0)drawDog();
  }
  // HTML 위치 맞춤
  if(!door.hidden){const s=S(0);Object.assign(door.style,{left:X(-D.w/2,0)+'px',top:Y(D.h,0)+'px',width:D.w*s+'px',height:D.h*s+'px'});}
  if(walk>.9&&near<.5)lis.forEach((li,i)=>{const [x,z]=pos[i],zf=z-PAL.d/2-.2,s=S(zf),b=li.firstElementChild,top=Y(items[i].img?2.3:1.75,z),bot=Y(0,zf);
    li.style.transform=`translate(${X(x,zf)}px,${top}px)`;b.style.width=PAL.w*s+'px';b.style.height=(bot-top+(W>600?44:25))+'px';li.style.zIndex=100-Math.round(z);});
}

/* ---------- 움직임 ---------- */
let fade=null;const old=document.createElement('canvas');
function snapshot(){old.width=cv.width;old.height=cv.height;if(cv.width)old.getContext('2d').drawImage(cv,0,0);fade={t:0};}
let dirty=true;
function kick(){dirty=true;if(!raf){last=performance.now();raf=requestAnimationFrame(tick);}}
function tick(t){
  const dt=Math.max(0,Math.min(.12,(t-last)/1000)); pace(t-last); last=t; let busy=false;
  const ease=(v,to,k)=>{const n=v+(to-v)*(1-Math.exp(-k*dt));if(Math.abs(to-n)<.0008)return to;busy=true;return n;};
  if(going){going.t+=dt;const q=going.t;
    if(going.calm){
      if(going.dir>0){open=Math.max(going.o,smooth(clamp(q/1.9)));if(q>=2.3){snapshot();open=walk=1;[dog.x,dog.z]=home();dog.to=[];dog.done=null;dog.puff=[];dog.mode='sit';dog.t=0;dog.dir=1;going=null;}}
      else{open=1-smooth(clamp((q-.7)/1.8));if(q>=2.5)going=null;}
    }else if(going.dir>0){open=Math.max(going.o,smooth(clamp(q/2.6)));walk=Math.max(going.w,smooth(clamp((q-1.25)/2.9)));if(q>=4.15)going=null;}
    else{walk=Math.min(going.w,1-smooth(clamp(q/2.3)));open=Math.min(going.o,1-smooth(clamp((q-1.5)/2)));if(q>=3.5)going=null;}
    busy=true; if(!going)settle();}
  peek=ease(peek,peekTo,7); mx=ease(mx,mxTo,4); near=calm.matches?(sel>=0?1:0):ease(near,sel>=0?1:0,5.5);
  if(fade&&(fade.t+=dt)>.45)fade=null; if(fade)busy=true;
  let live=false;
  {const a=dogKey();dogStep(dt);const b=dogKey();live=true;if(dog.mode==='walk'||dog.mode==='wake'||a!==b||Math.abs(dog.flip)<1||dog.mark||dog.puff.length)busy=true;}
  if(busy||dirty)draw(); dirty=busy; raf=0; if(busy||live)raf=requestAnimationFrame(tick);
}
function settle(){const inside=open===1;body.classList.toggle('in',inside);door.hidden=inside;if(inside&&focusIn){lis[0].firstElementChild.focus({preventScroll:true});focusIn=false;}if(!inside&&focusOut){door.focus({preventScroll:true});focusOut=false;}}
let focusIn=false,focusOut=false;
// 초점 이동은 키보드로 쓰는 중일 때만. 마우스, 터치에서는 테두리가 보이지 않게 한다
let keys=false;
addEventListener('pointerdown',()=>{keys=false;},true);
addEventListener('keydown',e=>{if(['Tab','Enter',' '].includes(e.key))keys=true;},true);
function go(dir,now){
  peekTo=0; clearTimeout(nudge); pick(-1);
  if(now){dog.to=[];if(dir>0){[dog.x,dog.z]=home();dog.dir=1;dog.mode='sit';dog.t=0;}else toBed();
    open=walk=dir>0?1:0;peek=0;near=0;going=null;settle();kick();return;}
  if(dir<0)body.classList.remove('in'); else door.hidden=true;
  going={dir,t:0,o:open,w:walk,calm:calm.matches};
  // 강아지: 문 옆에서 자다가 깨어나 함께 들어가고, 닫을 때는 먼저 나와 다시 잔다
  const [hx,hz]=home(),enter=()=>dogTo([[0,Math.min(-1,dog.z)*.4]],Math.max(2.4,Math.hypot(dog.x,dog.z+.5)/1.0),0,()=>dogTo([[0,.5],[hx,hz]],Math.hypot(hx,hz)/2.0+.4,1));
  if(dir>0){if(dog.mode==='walk')enter();else{dog.mode='wake';dog.t=0;dog.done=enter;}}
  else if(going.calm){snapshot();walk=0;open=1;near=0;dog.x=0;dog.z=-1.2;dog.puff=[];dogTo([bed()],6.5,1);}
  else dogTo([...route(dog.x,dog.z,0,1.2),[0,-1.2]],Math.max(4,(Math.hypot(dog.x,dog.z)+2)/1.55),0,()=>dogTo([bed()],6.5,1));
  kick();
}
function pick(i){
  const prev=sel; sel=i; if(i>=0){goToItem(i);lastSel=i;const it=items[i];
    card.querySelector('.n').textContent=it.note||'';card.querySelector('h2').textContent=it.name;card.querySelector('.d').textContent=it.desc||'';
    const p=card.querySelector('.price');p.textContent=it.price||'';p.hidden=!it.price;
    const off=it.channel==='offline',a=card.querySelector('.acts a');card.classList.toggle('off',off);
    card.querySelector('.tag').hidden=card.querySelector('.shop').hidden=!off;
    a.href=off?data.shop.url:it.url||data.store;a.textContent=off?'매장 안내 보기':'스마트스토어에서 보기';}
  body.classList.toggle('near',i>=0); if(calm.matches&&(i>=0||prev>=0))snapshot();
  if(!keys){if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();}
  else if(i>=0)setTimeout(()=>card.querySelector('.back').focus({preventScroll:true}),60);else if(prev>=0&&body.classList.contains('in'))setTimeout(()=>lis[prev].firstElementChild.focus({preventScroll:true}),260);
  kick();
}
let q0=2,slow=0;
function pace(ms){if(!going&&dog.mode!=='walk'){slow=0;return;}slow=ms>42&&ms<1000?slow+1:Math.max(0,slow-1);if(slow>7&&q0>.75){q0=q0>1&&(devicePixelRatio||1)>1?1:.75;slow=0;size();}}
function size(){const r=Math.min(devicePixelRatio||1,q0);W=innerWidth;H=innerHeight;tall=W<H;if(dog.z<0&&dog.mode!=='walk')dog.x=bed()[0];cv.width=W*r;cv.height=H*r;g.setTransform(r,0,0,r,0,0);pos=spots();kick();}

const mark=u=>{try{history.pushState(null,'',u);}catch(e){}};
door.addEventListener('click',()=>{focusIn=keys;if(location.hash!=='#open')mark('#open');go(1);});
door.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){peekTo=.55;kick();}});
door.addEventListener('pointerleave',()=>{peekTo=0;kick();});
closeBtn.addEventListener('click',()=>{focusOut=keys;mark(location.pathname+location.search);go(-1);});
card.querySelector('.back').addEventListener('click',()=>pick(-1));
// 바닥을 누르면 강아지가 그 자리로
cv.addEventListener('click',e=>{if(open<1||going)return;const s=Math.max(8,(e.clientY-cam.hy)/cam.y),z=clamp(cam.z+cam.f/s,2,R.d-6),k=S(z),x=clamp(cam.x+(e.clientX-W/2)/k,-9.6,9.6);goTo(x,z);const q=dog.to.length?dog.to[dog.to.length-1]:[x,z];dog.mark={x:q[0],z:q[1],t:0};kick();});
lis.forEach((li,i)=>{const b=li.firstElementChild;b.addEventListener('click',()=>pick(i));
  for(const n of['pointerenter','focus'])b.addEventListener(n,()=>{hot=i;kick();});for(const n of['pointerleave','blur'])b.addEventListener(n,()=>{if(hot===i)hot=-1;kick();});});
addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(sel>=0)pick(-1);else if(open===1)closeBtn.click();});
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&!calm.matches){mxTo=e.clientX/W*2-1;kick();}});
addEventListener('popstate',()=>go(location.hash==='#open'?1:-1));
addEventListener('resize',size);
// 가만히 있으면 셔터가 한 번 살짝 들립니다
let nudge=calm.matches?0:setTimeout(()=>{if(open===0&&!going){peekTo=.5;kick();setTimeout(()=>{if(!door.matches(':hover'))peekTo=0;kick();},520);}},2600);
seed(); size(); cam=camAt();
toBed();
if(location.hash==='#open')go(1,true);
const fonts=()=>{if(!document.fonts||!document.fonts.load)return;['800 40px "Pretendard Variable"','600 20px "Pretendard Variable"'].forEach(f=>document.fonts.load(f,'rubi garage Week 0123456789 오프라인 전용 z').then(kick,()=>{}));};
fonts(); const css=document.getElementById('font'); if(css)css.addEventListener('load',fonts);
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',kick);
window.rubiReady=true; root.className='js';
})();
