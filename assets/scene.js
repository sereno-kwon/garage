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
const SELF=document.currentScript, cv = document.getElementById('view'); let g = cv.getContext('2d');
const door = document.getElementById('door'), card = document.getElementById('card'), closeBtn = document.getElementById('close');
const dealBtn = document.getElementById('deal');
const lis = [...document.querySelectorAll('#goods>li')];
const data = JSON.parse(document.getElementById('week').textContent), items = data.items;
const calm = matchMedia('(prefers-reduced-motion:reduce)');   // 켜져 있으면 카메라가 다가가는 대신 부드럽게 장면만 바뀐다
let W=0, H=0, V=0, tall=false, cam={x:0,y:0,z:0,f:1,hy:0};
let open=0, walk=0, near=0, sel=-1, lastSel=0, hot=-1, peek=0, peekTo=0, mx=0, mxTo=0;
let going=null, raf=0, last=0;
let place='main', ajar=0, ajarTo=0;                // 들어간 곳: main 창고, notice 공지사항 방. ajar는 문이 살짝 열린 정도
const ndoor=document.getElementById('ndoor'), notes=document.getElementById('notice');
const ND={w:3.6,h:4.8}, NR={z:6,h:6.4};            // 공지사항 문(강아지가 드나드는 크기)과 방
const ndx=()=>D.w/2+(tall?.85:2.9), ncx=()=>ndx()+ND.w/2;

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
  const wide=[[0,8.4],[-3.7,8.4],[3.7,8.4],[-2.95,13.4],[2.95,13.4]], high=[[-1.4,10],[1.4,10],[-1.5,14.6],[1.5,14.6],[0,20]];
  const s=(tall?high:wide).slice(0,items.length);
  for(let i=s.length;i<items.length;i++){const k=i-5;s.push([(k%3-1)*3.6,(tall?22:18)+Math.floor(k/3)*4]);}
  return s;
}
let pos=[], cardTop=1e4; // 제품 설명이 시작되는 높이. 세로 화면에서는 강아지 발까지 그 위에 들어오게 한다
const seeCard=()=>{cardTop=card.offsetHeight?H-card.offsetHeight:1e4;};
const noticeCam=()=>tall?{y:2.1,z:.5,f:Math.min(.9*W,.5*H),hy:.66*H}:{y:2.1,z:.5,f:Math.min(.62*W,H),hy:.42*H};
// 게시판의 크기는 화면에 맞춰 정하고 미터로 바꿔 벽에 건다
function boardBox(){const c=noticeCam(),s=c.f/(NR.z-c.z),bw=Math.min(tall?.91*W:.84*W,1080)/s,top=Math.max(64,.1*H),bot=c.hy+c.y*s-(tall?38:.085*H);return{x1:ncx()-bw/2,x2:ncx()+bw/2,y1:c.y-(bot-c.hy)/s,y2:c.y-(top-c.hy)/s};}
// 세로 화면: 브라우저 주소창 때문에 화면이 짧아도 맨 앞 팔레트의 이름표와 강아지까지 들어오게 맞춘다. 먼저 위쪽 벽을 줄이고, 그래도 모자라면 전체를 줄인다
const highCam=()=>{const y=8.4,k=y/7.2,f=Math.min(1.42*W,(V-54)/k);return{y,z:1,f,hy:clamp(V-30-k*f,24,.17*H)};};
function camAt(){
  // 바깥
  const far=66, scale=Math.min((tall?.56*W/D.w:.84*W/B.w),.64*H/13); B.h=clamp(.66*H/scale,13,tall?32:19);
  const out={x:0,y:1.7,f:scale*far,ground:tall?.72*H:.8*H};
  // 안쪽
  const inn=place==='notice'?noticeCam():tall?highCam():{y:3.7,z:.6,f:Math.min(.6*W,.92*H),hy:.36*H};
  const ref=9, t=walk, d=Math.exp(lerp(Math.log(far+ref),Math.log(ref-inn.z),t));
  const late=tall?t*t*t*t*t*t:t*t;
  const c={x:0,z:ref-d,y:lerp(out.y,inn.y,late),f:Math.exp(lerp(Math.log(out.f*(far+ref)/far),Math.log(inn.f),t)),hy:lerp(out.ground-scale*1.7,inn.hy,late)};
  if(place==='notice'){const s0=out.f*(far+ref)/far/far,k=1-t;c.x=ncx()-ncx()*s0*k*k*Math.max(.2,-c.z)/c.f;}
  if(near>0){
    const p=aimDrop?[aimDrop.x,aimDrop.z]:pos[lastSel], n=near, dist=tall?6.6:5.6, f=c.f;
    c.x=lerp(c.x,p[0]+(tall?(aimDrop?-.34*aimDrop.c.sd:0):Math.min(400,.4*W)/2*dist/f),n);
    c.z=lerp(c.z,p[1]-dist,n); c.y=lerp(c.y,tall?3.4:2.3,n);
    c.hy=lerp(c.hy,tall?Math.min(.3*H-2.2*f/dist,cardTop-14-3.4*f/(dist-1.47)):.52*H-(2.3-1.25)*f/dist,n);
  }
  if(dive>0&&place==='main'){const n=dive,dist=tall?8.6:6.6,cy=tall?3.3:2.7;c.x=lerp(c.x,0,n);c.z=lerp(c.z,QB.z-dist,n);c.y=lerp(c.y,cy,n);c.hy=lerp(c.hy,.55*H-(cy-1.4)*c.f/dist,n);}
  c.x+=mx*lerp(.9,.35,walk)*(1-dive);
  return c;
}

/* ---------- 바깥 ---------- */
function facade(){
  const a=B.w/2,d=D.w/2;
  g.beginPath();
  const r=(x1,y1,x2,y2)=>{g.moveTo(X(x1,0),Y(y1,0));g.lineTo(X(x2,0),Y(y1,0));g.lineTo(X(x2,0),Y(y2,0));g.lineTo(X(x1,0),Y(y2,0));g.closePath();};
  r(-a,0,a,B.h); r(-d,0,d,D.h); r(ndx(),0,ndx()+ND.w,ND.h);
  g.fillStyle=C.wall; g.fill('evenodd');
  const ribs=[];
  for(let x=-a+.8;x<a;x+=.8){ if(Math.abs(x)<d+.25){ribs.push([[x,D.h+.6,0],[x,B.h,0]]);} else ribs.push([[x,x>ndx()-.2&&x<ndx()+ND.w+.2?ND.h+.16:.7,0],[x,B.h,0]]); }
  lines(ribs,C.faint,1);
  lines([[[-a,.7,0],[-d-.25,.7,0]],[[d+.25,.7,0],[ndx()-.16,.7,0]],[[ndx()+ND.w+.16,.7,0],[a,.7,0]]],C.soft,1);
  // 고창
  if(!tall)for(const s of[-1,1]){const x1=s<0?-a+2.4:d+2.6,x2=s<0?-d-2.6:a-2.4;rect(x1,B.h-3.6,x2,B.h-2.2,0,C.back,C.ink,1);const m=[];for(let i=1;i<6;i++){const x=lerp(x1,x2,i/6);m.push([[x,B.h-3.6,0],[x,B.h-2.2,0]]);}lines(m,C.soft,1);}
  // 공지사항 문: 문틀, 간판과 같은 서체의 notice
  const px=ndx(),pw=ND.w,ph=ND.h; rect(px-.16,0,px,ph+.16,0,C.wall,C.ink,1);rect(px+pw,0,px+pw+.16,ph+.16,0,C.wall,C.ink,1);rect(px-.16,ph,px+pw+.16,ph+.16,0,C.wall,C.ink,1);
  {const f=Math.max(tall?12.5:0,(tall?.98:1.15)*S(0));g.fillStyle=C.ink;g.textAlign='left';g.textBaseline='alphabetic';g.font=`800 ${f}px "Pretendard Variable",Pretendard,sans-serif`;try{g.letterSpacing=(-.05*f)+'px';}catch(e){}
   g.fillText('notice',X(px-.16,0),Y(ph+.16+.66*(tall?.98:1.15),0));try{g.letterSpacing='0px';}catch(e){}}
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
  const lift=clamp((place==='main'?open:0)*(D.h+.1)+peek,0,D.h+.1), d=D.w/2, bot=lift;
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

// 문짝: 왼쪽 경첩으로 안쪽으로 열린다
const leafAngle=()=>(place==='notice'?open*1.5:0)+ajar;
function leaf(){
  const a=leafAngle(),x0=ndx(),q=(u,v)=>[x0+u*Math.cos(a),v,.01+u*Math.sin(a)],w=ND.w,h=ND.h,box=(u1,v1,u2,v2,f,st,lw)=>poly([q(u1,v1),q(u2,v1),q(u2,v2),q(u1,v2)],f,st,lw);
  box(0,0,w,h,C.wall,C.ink,1.25); box(.5,2.55,w-.5,h-.5,C.sky,C.ink,1); lines([[q(w/2,2.55),q(w/2,h-.5)]],C.ink,1);
  box(.5,.45,w-.5,1.95,null,C.soft,1); lines([[q(w-.62,2.25),q(w-.22,2.25)]],C.ink,2.5);
}
/* ---------- 공지사항 방 ---------- */
function noticeRoom(){
  const c=ncx(),w=tall?4.2:5.3,h=NR.h,d=NR.z,b=boardBox();
  poly([[c-w,0,0],[c+w,0,0],[c+w,0,d],[c-w,0,d]],C.floor); poly([[c-w,0,0],[c-w,h,0],[c-w,h,d],[c-w,0,d]],C.bg); poly([[c+w,0,0],[c+w,h,0],[c+w,h,d],[c+w,0,d]],C.bg); poly([[c-w,h,0],[c+w,h,0],[c+w,h,d],[c-w,h,d]],C.bg);
  rect(c-w,0,c+w,h,d,C.back,C.soft,1);
  const j=[];for(let x=-4;x<=4;x+=1.6)if(Math.abs(x)<w)j.push([[c+x,0,0],[c+x,0,d]]);lines(j,'#dfdfda',1);
  lines([[[c-w,0,0],[c-w,0,d]],[[c+w,0,0],[c+w,0,d]],[[c-w,h,0],[c-w,h,d]],[[c+w,h,0],[c+w,h,d]],[[c-w,.22,d],[c+w,.22,d]]],C.soft,1);
  // 게시판과 그 위의 등
  const m=(b.x1+b.x2)/2,l=Math.min(1.7,(b.x2-b.x1)*.3); lines([[[m-l*.7,h,d-.1],[m-l*.7,b.y2+.34,d-.1]],[[m+l*.7,h,d-.1],[m+l*.7,b.y2+.34,d-.1]]],C.soft,1); rect(m-l,b.y2+.2,m+l,b.y2+.34,d-.1,C.wall,C.ink,1); lines([[[m-l+.06,b.y2+.15,d-.1],[m+l-.06,b.y2+.15,d-.1]]],C.blue,2);
  rect(b.x1,b.y1,b.x2,b.y2,d,C.wall,C.ink,1.5); const e=.07; rect(b.x1+e,b.y1+e,b.x2-e,b.y2-e,d,C.wood,C.ink,1);
  footmark(); if(dog.z>0)drawDog();
}
function footmark(){if(!dog.mark||dog.z<=0)return;const m=dog.mark,q=m.t/.7,k=S(m.z)*(.25+.45*q);g.globalAlpha=1-q;g.strokeStyle=C.blue;g.lineWidth=2.5;g.beginPath();g.ellipse(X(m.x,m.z),Y(0,m.z),k,k*.32,0,0,7);g.stroke();g.globalAlpha=1;}

/* ---------- 안쪽 ---------- */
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
  rackSide(-1); rackSide(1);
  // 등
  for(let z=22;z>=6;z-=8)for(const x of[-5,5]){lines([[[x-1,h-1.4,z],[x-1,7.9,z]],[[x+1,h-1.4,z],[x+1,7.9,z]]],C.soft,1);rect(x-1.8,7.65,x+1.8,7.9,z,C.wall,C.ink,1);lines([[[x-1.7,7.55,z],[x+1.7,7.55,z]]],C.blue,2);}
}
/* ---------- 양쪽 랙과 할인 상자 ----------
   랙의 상자를 누르면 통로로 떨어지고, 뚜껑이 열리면서 data/deals.json 의 할인 상품이 나온다 */
const deals=(data.deals||[]).slice(); // 사진은 상자를 열 때, 다음 것까지만 불러온다
const need=it=>{if(!it||!it.image||it.asked)return;it.asked=true;const im=new Image();im.onload=()=>{it.img=im;kick();};im.onerror=()=>{it.asked=false;};im.src=it.image;};
const CR={kraft:['#f3ead9','#e0d1b7','#fbf6ec','#a4957a','#cdbb9b'],white:['#fbfbfa','#e4e5e2','#ffffff','#96999b','#d3d5d2'],sky:['#82b9cd','#6fadc4','#aad2e0','#33748c','#5c9bb3']}; // sky는 블루 팔레트와 같은 뜻으로, 오프라인 전용 할인 // 통로 쪽, 앞, 위, 선, 안쪽
let RK=null, crates=[], bins={}, drops=[], aimDrop=null, hotC=null, moving=false, rv=0, opened=false, hintIn=2.2; const queue={};
const dealsOf=off=>deals.filter(i=>(i.channel==='offline')===off);
function stock(){
  RK=tall?{x:4,dp:1.45,z0:12.6,n:4,bay:3,lv:[.3,2.5],top:4.6}:{x:10.5,dp:1.75,z0:3,n:8,bay:3,lv:[.3,2.4,4.5,6.6],top:8.7};
  const both=dealsOf(true).length&&dealsOf(false).length,only=dealsOf(true).length?'sky':'kraft'; // 한쪽 상품만 있으면 그 색 상자만 둔다
  let s=tall?23:7; const r=()=>(s=(s*16807)%2147483647)/2147483647; crates=[];bins={};drops=[];aimDrop=hotC=null;rv++;
  for(const sd of[-1,1])for(let k=0;k<RK.n;k++)for(let l=0;l<RK.lv.length;l++){let u=.17;const list=bins[[sd,k,l]]=[];
    while(u<2.4){const L=tall?.9+r()*.6:.7+r()*.65,h=tall?.85+r()*.8:.65+r()*.95,t=r();if(u+L>2.86)break;
      if(r()>.1){const c={sd,l,z0:RK.z0+k*RK.bay+u,z1:RK.z0+k*RK.bay+u+L,y:RK.lv[l],h,rec:.05+r()*.22,c:t<.2?(both?'sky':only):t<.5?(only==='sky'&&!both?'sky':'white'):both?'kraft':only,pct:r()<.34,o:0,to:0,out:false};list.push(c);crates.push(c);}
      u+=L+.07+r()*.13;}
    list.sort((a,b)=>b.z0-a.z0);}
}
const faces=c=>{const a=c.sd*(RK.x+c.rec-c.o),b=c.sd*(RK.x+RK.dp-.06-c.o),t=c.y+c.h;return{side:[[a,c.y,c.z0],[a,c.y,c.z1],[a,t,c.z1],[a,t,c.z0]],front:[[a,c.y,c.z0],[b,c.y,c.z0],[b,t,c.z0],[a,t,c.z0]],top:[[a,t,c.z0],[b,t,c.z0],[b,t,c.z1],[a,t,c.z1]],low:[[a,c.y,c.z0],[b,c.y,c.z0],[b,c.y,c.z1],[a,c.y,c.z1]]};};
function crate(c){
  if(c.out||c.z1<cam.z+.6)return; const f=faces(c),k=CR[c.c],on=c===hotC,ln=on?C.ink:k[3],lw=on?1.5:1,t=c.y+c.h,a=f.side[0][0],zc=(c.z0+c.z1)/2,px=S(nz(c.z0))*(c.z1-c.z0);
  if(cam.y>t)poly(f.top,k[2],ln,lw); else if(c.o>.02&&cam.y<c.y)poly(f.low,k[4],ln,lw);
  if(c.z0>cam.z+.4)poly(f.front,k[1],ln,lw); poly(f.side,k[0],ln,lw);
  if(px<13||c.z0<cam.z+.4)return;
  const e=.075; if(cam.y>t)lines([[[a,t,zc-e],[f.top[1][0],t,zc-e]],[[a,t,zc+e],[f.top[1][0],t,zc+e]]],k[3],.7);
  g.beginPath();[[zc-e,t],[zc-e,t-c.h*.26],[zc+e,t-c.h*.26],[zc+e,t]].forEach(([z,y],i)=>g[i?'lineTo':'moveTo'](X(a,z),Y(y,z)));g.strokeStyle=k[3];g.lineWidth=.7;g.stroke();
  if(c.pct||on){ // 옆면에 기울여 찍은 %
    const y=c.y+c.h*.37,m=Math.min((c.z1-c.z0)*.62,c.h*.52),dz=.2*-c.sd,q=[X(a,zc+dz)-X(a,zc-dz),Y(y,zc+dz)-Y(y,zc-dz)].map(v=>v/.4);
    g.save();g.transform(q[0],q[1],0,S(zc),X(a,zc),Y(y,zc));g.scale(m/100,m/100);g.font='800 100px "Pretendard Variable",Pretendard,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=c.c==='sky'?C.ink:C.blue;g.fillText('%',0,4);g.restore();}
}
function rackSide(sd){
  const {x,dp,z0,n,bay,lv,top}=RK,a=sd*x,b=sd*(x+dp),order=lv.map((_,i)=>i).sort((p,q)=>Math.abs(lv[q]-cam.y)-Math.abs(lv[p]-cam.y)),st='#8f9294';
  for(let k=n;k>=0;k--){const z=z0+k*bay;
    if(k<n&&z+bay>cam.z+.6)for(const l of order){const y=lv[l],u=y>cam.y?y-.14:y;
      poly([[a,u,z],[b,u,z],[b,u,z+bay],[a,u,z+bay]],y>cam.y?'#dfe0dd':'#e9eae7',st,.8);
      for(const c of bins[[sd,k,l]])crate(c);
      if(z>cam.z+.4)rect(a,y-.14,b,y,z,'#d9dbd8',st,.8);
      poly([[a,y-.14,z],[a,y-.14,z+bay],[a,y,z+bay],[a,y,z]],C.sky,st,.8);}
    if(z>cam.z+.6){const w=.11;for(const q of[b-sd*w,a])rect(q,0,q+sd*w,top,z,C.wall,st,.8);}}
}
// 화면의 점이 닿은 상자. 손가락일 때는 조금 빗나가도 가까운 것을 고른다
const inPoly=(p,x,y)=>{let r=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)r=!r;}return r;};
const flat=f=>f.map(p=>[X(p[0],nz(p[2])),Y(p[1],nz(p[2]))]);
function crateAt(px,py,slop){
  let best=null,bd=slop||0; for(const c of crates){if(c.out||c.z0<cam.z+.6)continue;const f=faces(c);
    if([f.side,f.front].concat(cam.y>c.y+c.h?[f.top]:[]).some(q=>inPoly(flat(q),px,py))){if(!best||bd>0||c.z0<best.z0){best=c;bd=-1;}}
    else if(bd>0){const q=flat(f.side),mx=(q[0][0]+q[2][0])/2,my=clamp(py,Math.min(q[2][1],q[3][1]),Math.max(q[0][1],q[1][1])),dd=Math.hypot(px-mx,py-my)-Math.abs(q[0][0]-q[2][0])/2;if(dd<bd){bd=dd;best=c;}}}
  return best;
}
function dropAt(px,py){for(const d of drops.slice().sort((a,b)=>a.z-b.z)){if(d.t<d.land||d.gone)continue;const s=S(d.z),x=X(d.x,d.z);if(Math.abs(px-x)<d.w*.62*s&&py<Y(0,d.z)+6&&py>Y(d.h+(d.pop>0?1.35:.1),d.z))return d;}return null;}
const GR=22, KICK=3, SLIDE=.26;
function openCrate(c){
  if(c.out||quest||going||open<1||place!=='main'||drops.some(d=>d.t<d.land))return; opened=true;hotC=null;cv.style.cursor='';
  const live=drops.filter(d=>!d.gone),max=tall?2:4; if(live.length>=max)live[0].gone=.001;
  const zc=(c.z0+c.z1)/2,lo=tall?13.4:11.8,hi=tall?20.6:19.6,x=c.sd*(tall?3.05:7.1),used=drops.filter(d=>!d.gone&&d.c.sd===c.sd).map(d=>d.z);let z=clamp(zc,lo,hi);
  for(const o of[0,1.9,-1.9,3.8,-3.8,5.7,-5.7])if(z+o>=lo&&z+o<=hi&&used.every(u=>Math.abs(u-z-o)>1.7)){z+=o;break;}
  const off=c.c==='sky',qu=queue[off]=queue[off]&&queue[off].length?queue[off]:dealsOf(off); // 파란 상자에서는 오프라인 전용만
  if(!qu.on){for(let i=qu.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[qu[i],qu[j]]=[qu[j],qu[i]];}qu.on=true;}
  const fall=(KICK+Math.sqrt(KICK*KICK+2*GR*c.y))/GR;
  const it=qu.pop(); need(it);need(qu[qu.length-1]);
  drops.push({c,it,t:0,fall,land:SLIDE+fall,x,z,zc,w:tall?1.2:1.35,h:tall?.82:.92,d:tall?1:1.1,turn:c.y>2?-c.sd*Math.PI*2:0,pop:0,flap:0,gone:0,puff:null});
  c.out=true;c.o=c.to=0;rv++;kick();
}
function crateStep(dt){
  let busy=false; moving=false;
  for(const c of crates){c.to=c===hotC||c.hint>0?.5:0;if(c.hint>0)c.hint-=dt;if(c.o!==c.to){const n=c.o+(c.to-c.o)*(1-Math.exp(-11*dt));c.o=Math.abs(n-c.to)<.004?c.to:n;moving=true;if(c.o===c.to)rv++;}}
  for(const d of drops){const was=d.t;d.t+=dt;
    if(was<d.land&&d.t>=d.land){d.puff=Array.from({length:9},(_,i)=>({a:i/8*Math.PI,r:.07+.09*Math.random(),v:.7+.5*Math.random()}));pick(d);}
    const q=d.t-d.land; d.flap=clamp((q-.24)/.62); d.pop=clamp((q-.5)/.7);
    if(d.gone){d.gone+=dt;if(d.gone>.4){d.dead=true;d.c.out=false;d.c.o=.5;}}
    if(q<1.6||d.gone)busy=true;}
  if(drops.some(d=>d.dead)){drops=drops.filter(d=>!d.dead);rv++;}
  // 처음 여는 사람에게: 상자 하나가 이따금 앞으로 나왔다 들어간다
  if(!opened&&!calm.matches&&open===1&&!going&&place==='main'&&near<.01&&(hintIn-=dt)<0){hintIn=3.4;const v=crates.filter(c=>{const x=X(c.sd*RK.x,nz((c.z0+c.z1)/2));return x>30&&x<W-30&&c.z0>cam.z+4&&S(c.z0)>24;});if(v.length)v[Math.floor(Math.random()*v.length)].hint=.55;}
  return busy||moving;
}
const back=t=>1+2.4*(t-1)**3+1.4*(t-1)**2;               // 살짝 넘쳤다 돌아오는 움직임
// 뚜껑이 열리는 상자(flap 0 닫힘 → 1 열림). inner는 안쪽과 앞면 사이에 그린다
function carton(x,y,z,w,h,dp,k,flap,inner,text,size,ink,alpha,lw){
  const l=x-w/2,r=x+w/2,zf=z-dp/2,zb=z+dp/2,t=y+h,a=back(flap)*3.45,ca=Math.cos(a),sa=Math.sin(a),i=.05,m=dp/2,sw=w*.4;
  poly([[l,y,zf],[r,y,zf],[r,y,zb],[l,y,zb]],k[4],C.ink,lw);rect(l,y,r,t,zb,k[4],C.ink,lw);poly([[l,y,zf],[l,t,zf],[l,t,zb],[l,y,zb]],k[4],C.ink,lw);poly([[r,y,zf],[r,t,zf],[r,t,zb],[r,y,zb]],k[4],C.ink,lw);
  if(cam.x<l)poly([[l,y,zf],[l,t,zf],[l,t,zb],[l,y,zb]],k[1],C.ink,lw);if(cam.x>r)poly([[r,y,zf],[r,t,zf],[r,t,zb],[r,y,zb]],k[1],C.ink,lw);
  poly([[l,t,zb],[r,t,zb],[r-i,t+m*sa,zb-m*ca],[l+i,t+m*sa,zb-m*ca]],k[2],C.ink,lw);
  poly([[l,t,zf],[l,t,zb],[l+sw*ca,t+sw*sa,zb-i],[l+sw*ca,t+sw*sa,zf+i]],k[2],C.ink,lw);poly([[r,t,zf],[r,t,zb],[r-sw*ca,t+sw*sa,zb-i],[r-sw*ca,t+sw*sa,zf+i]],k[2],C.ink,lw);
  inner(); rect(l,y,r,t,zf,k[0],C.ink,lw);
  const s=S(zf),ga=g.globalAlpha;g.fillStyle=ink;g.textAlign='center';g.textBaseline='alphabetic';g.font=`800 ${h*size*s}px "Pretendard Variable",Pretendard,sans-serif`;g.globalAlpha=ga*alpha;g.fillText(text,X(x,zf),Y(y+h*(.5-size*.36)-(size<.5?h*.13:0),zf));g.globalAlpha=1;
  poly([[l,t,zf],[r,t,zf],[r-i,t+m*sa*.8,zf+m*ca*.8],[l+i,t+m*sa*.8,zf+m*ca*.8]],k[2],C.ink,lw);
}
// 상자에서 나오는 상품 사진. 흰 종이에 인화한 사진처럼 테두리를 두른다. 사진이 없으면 매장 안내 문구를 적는다
function print(it,x,y,z,w){
  const s=S(z),p=w*s,l=X(x,z)-p/2,t=Y(y,z)-p,m=p*.045; g.fillStyle='#fff';g.strokeStyle=C.ink;g.lineWidth=1.35;g.beginPath();g.rect(l,t,p,p);g.fill();g.stroke();
  if(it.img)g.drawImage(it.img,l+m,t+m,p-2*m,p-2*m);
  else if(!it.image){g.fillStyle=C.offLine;g.textAlign='center';g.textBaseline='middle';g.font=`800 ${p*.15}px "Pretendard Variable",Pretendard,sans-serif`;['오프라인','전용 할인'].forEach((q,i)=>g.fillText(q,l+p/2,t+p*(.41+i*.19)));}
}
function drawDrop(d){
  const c=d.c,k=CR[c.c],q=clamp((d.t-SLIDE)/d.fall),e=smooth(q),lw=1.35; if(d.z-d.d/2<cam.z+.5)return;
  // 크기와 자리: 선반에서의 모양에서 바닥의 모양으로
  const w=lerp(RK.dp-c.rec-.06,d.w,e),dp=lerp(c.z1-c.z0,d.d,e),x0=c.sd*(RK.x+(RK.dp+c.rec)/2),sl=smooth(clamp(d.t/SLIDE)),x=lerp(x0-c.sd*1.1*sl,d.x,q),z=lerp(d.zc,d.z,e); let h=lerp(c.h,d.h,e),y=c.y;
  if(d.t>SLIDE){const u=Math.min(d.t-SLIDE,d.fall);y=Math.max(0,c.y+KICK*u-GR*u*u/2);}
  const L=d.t-d.land; if(L>=0){y=L<.3?.16*Math.sin(L/.3*Math.PI):0;h*=1-.16*Math.exp(-L*9)*Math.cos(L*26);}
  const sh=clamp(1-y/7,.25,1);g.fillStyle='#d9dad5';g.beginPath();g.ellipse(X(x,z),Y(0,z),w*.72*S(z)*sh,w*.72*S(z)*sh*cam.y/(z-cam.z),0,0,7);if(q>0)g.fill();
  if(L<.24){ // 닫힌 상자가 돌면서 떨어진다
    const a=d.turn*smooth(q)+(d.turn?0:.16*Math.sin(q*Math.PI*2)),co=Math.cos(a),si=Math.sin(a),cy=y+h/2,P3=(u,v,m)=>[x+u*w/2*co-v*h/2*si,cy+u*w/2*si+v*h/2*co,z+m*dp/2];
    for(const [n,p,f] of[[[1,0,0],[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],k[1]],[[-1,0,0],[[-1,-1,-1],[-1,1,-1],[-1,1,1],[-1,-1,1]],k[1]],[[0,1,0],[[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]],k[2]],[[0,-1,0],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]],k[4]]]){const m=P3(...n),nx=n[0]*co-n[1]*si,ny=n[0]*si+n[1]*co;if(nx*(m[0]-cam.x)+ny*(m[1]-cam.y)<0)poly(p.map(v=>P3(...v)),f,C.ink,lw);}
    poly([[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1]].map(v=>P3(...v)),k[0],C.ink,lw); poly([[-.1,1,-1],[.1,1,-1],[.1,.5,-1],[-.1,.5,-1]].map(v=>P3(...v)),k[2],k[3],.8);
  }else{
    carton(x,y,z,w,h,dp,k,d.flap,()=>{if(d.pop<=0)return;const t=y+h,p=back(d.pop),it=d.it,pw=(it.width||1.3)*(tall?.9:1)*lerp(.45,1,p),py=lerp(y+.06,t+.16,p);
      if(it.draw)sprite(it.draw,x,py,z,pw);else print(it,x,py,z,pw);},d.it.rate||'쇼룸',d.it.rate?.46:.4,c.c==='sky'?C.ink:'#2f7089',clamp(L*4-1),lw);
  }
  if(d.puff&&L<.6){const u=L/.6,v=1-(1-u)**3,s=S(z);g.globalAlpha=1-u*u;g.fillStyle='#fff';g.strokeStyle=C.ink;g.lineWidth=1;for(const p of d.puff){g.beginPath();g.arc(X(x+Math.cos(p.a)*(w*.55+p.v*v),z),Y(.08+Math.sin(p.a)*.34*v,z),p.r*(.7+v)*s,0,7);g.fill();g.stroke();}g.globalAlpha=1;}
}
/* ---------- 뒷벽 물음표 상자 ----------
   누르면 상자가 열리고 강아지가 뛰어들면서 assets/game.js의 코인 달리기가 시작된다 */
const QB={z:27.1,w:2.6,h:2.1,d:1.9},QC=['#4a95af','#36788f','#7fb9cd','#1c1d21','#2f6e84'],mystery=document.getElementById('mystery');
let quest=null,dive=0,qflap=0,qhop=0,qwait=3.5;
function boxed(){ // 강아지가 상자 안쪽에 그려질 때
  return quest&&(quest.ph==='jump'&&quest.t>.44||quest.ph==='in'||quest.ph==='play'||quest.ph==='out'&&quest.t<.72);
}
function drawMystery(){
  const h=qhop>0?Math.abs(Math.sin(qhop*Math.PI*2))*.26*Math.min(1,qhop*2.4):0,sh=quest&&quest.ph==='in'&&quest.t<.4?Math.sin(quest.t*70)*.07:0,s=S(QB.z);if(QB.z-1<cam.z+.5)return;
  g.fillStyle='#d9dad5';g.beginPath();g.ellipse(X(0,QB.z),Y(0,QB.z),QB.w*.66*s,QB.w*.66*s*Math.max(.05,cam.y/(QB.z-cam.z)),0,0,7);g.fill();
  carton(sh,h,QB.z,QB.w,QB.h,QB.d,QC,qflap,()=>{if(boxed()&&!(quest.ph==='in'||quest.ph==='play'||quest.ph==='out'&&quest.t<.35))drawDog();},'?',.78,'#fff',1,clamp(s/60,1.1,1.8));
}
const loadGame=()=>{if(window.RubiGame||loadGame.on)return;loadGame.on=true;const t=document.createElement('script');t.src=SELF.dataset.game;t.onerror=()=>{loadGame.bad=true;};document.head.append(t);};
function enterBox(){
  if(quest||going||open<1||place!=='main'||near>.02||drops.some(d=>d.t<d.land))return; loadGame(); qwait=1e9; qhop=0; hotC=null; cv.style.cursor='';
  quest={ph:'run',t:0}; body.classList.add('dive'); dog.bark=null; dog.band=false; if(document.activeElement===mystery)mystery.blur();
  const x=-2,z=QB.z-2.7; if(calm.matches){snapshot();dog.x=x-1.6;dog.z=z;} dogTo(route(dog.x,dog.z,x,z),Math.max(4,Math.hypot(dog.x-x,dog.z-z)/1.75),1); kick();
}
function leaveBox(){if(!quest||quest.ph!=='play')return;quest.ph='out';quest.t=0;quest.game=null;last=performance.now();size();}
function dropBox(){if(!quest)return;if(quest.game)quest.game.kill();quest=null;dive=qflap=0;dog.y=0;body.classList.remove('dive');[dog.x,dog.z]=home();dog.to=[];dog.mode='sit';dog.t=0;qwait=8;}
function questStep(dt){
  if(!quest){if(qhop>0){qhop=Math.max(0,qhop-dt);return true;}if(open===1&&!going&&place==='main'&&near<.01&&!calm.matches&&(qwait-=dt)<0){qwait=6.5;qhop=1;return true;}return false;}
  const k=quest; k.t+=dt; const t=k.t;
  if(k.ph==='run'){dive=calm.matches?1:smooth(clamp(t/1.9));qflap=clamp((t-.75)/.6);if(t>1.95&&dog.mode!=='walk'){k.ph='jump';k.t=0;k.x=dog.x;k.z=dog.z;dog.mode='leap';dog.dir=dog.flip=1;}}
  else if(k.ph==='jump'){const u=clamp(t/.72);dog.x=lerp(k.x,0,u);dog.z=lerp(k.z,QB.z,u);dog.y=11.6*u*(1-u)+.1*u;if(u>=1){k.ph='in';k.t=0;}}
  else if(k.ph==='in'){if(t>.95&&window.RubiGame){k.ph='play';k.t=0;if(location.hash!=='#game')mark('#game');k.game=window.RubiGame({C,cfg:data.game,walk:walkArt,sit:sitArt,season:sky.season,weather:sky.weather,store:data.store,keys:()=>keys,quit:quitGame,back:leaveBox});}else if(loadGame.bad||t>8){k.ph='out';k.t=0;loadGame.on=loadGame.bad=false;}}
  else if(k.ph==='out'){const u=clamp((t-.35)/.75);dive=calm.matches?1:1-smooth(clamp((t-1)/1.7));qflap=1-clamp((t-1.2)/.5);dog.x=lerp(0,-2,u);dog.z=lerp(QB.z,QB.z-2.7,u);dog.y=11.6*u*(1-u);dog.mode='leap';dog.dir=dog.flip=-1;
    if(t>=1.1){dog.y=0;if(!k.home){k.home=true;const [hx,hz]=home();dogTo(route(-2,QB.z-2.7,hx,hz),9,1);k.go=true;}}
    if(k.home){dog.mode=dog.to.length?'walk':'sit';}
    if(t>2.75){if(calm.matches)snapshot();quest=null;dive=qflap=0;qwait=12;body.classList.remove('dive');if(keys)setTimeout(()=>mystery.focus({preventScroll:true}),60);}}
  return true;
}
// 게임에서 나가기: 브라우저 뒤로 가기와 같은 길로
function quitGame(){if(!quest||!quest.game)return;if(location.hash==='#game'){try{history.back();}catch(e){}}const k=quest.game;setTimeout(()=>k.close(),60);}
// 카메라가 서 있는 동안에는 방을 한 번만 그려 두고 다시 쓴다
const rc=document.createElement('canvas'); let rcKey='',rcLast='';
function roomView(){
  const key=[cam.x,cam.y,cam.z,cam.f,cam.hy,W,H,cv.width,rv].join(); if(moving||(key!==rcKey&&key!==rcLast)){rcLast=key;room();return;}
  if(key!==rcKey){const m=g,r=cv.width/W;rc.width=cv.width;rc.height=cv.height;g=rc.getContext('2d');g.setTransform(r,0,0,r,0,0);g.lineJoin='round';room();g=m;rcKey=key;}
  g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(rc,0,0);g.restore();
}

function pallet(i){
  const [x,z]=pos[i],w=PAL.w/2,zf=z-PAL.d/2,zb=z+PAL.d/2,h=PAL.h; if(zf<cam.z+.5)return;
  const on=(hot===i&&!near)||(near>0&&!aimDrop&&lastSel===i), a=on?1:0, off=items[i].channel==='offline', wd=off?C.off:C.wood;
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
// 클릿슈즈 옆모습, 앞코가 오른쪽. 길이 100, 바닥은 클릿과 뒤꿈치 패드가 닿는 높이
const cleat=(x,y,k)=>[
  ['M7 -6H29L27 0H10z',C.ink],['M50 -7L83 -8L89 -2Q89 0 86 0H58Q53 0 52 -3z',C.blue],['M60 -4H81',0,.6],
  ['M4 -11Q0 -23 3 -38Q5 -46 11 -47Q18 -38 28 -38Q38 -39 44 -51L53 -48Q61 -39 74 -37Q93 -35 101 -27Q106 -21 103 -16Q86 -10 66 -10Q34 -9 4 -11z',C.wall],
  ['M3 -38Q17 -32 20 -11L4 -11Q0 -23 3 -38z',C.sky],['M11 -47Q18 -38 28 -38Q38 -39 44 -51Q28 -53 11 -47z',C.back],
  ['M89 -34Q80 -23 84 -11',0,.8],['M43 -28L57 -44M46 -25L68 -38M63 -21L79 -36',0,.9],[circ(42,-26,5.5),C.ink],[circ(62,-20,5),C.ink],
  ['M95 -26h.1M92 -21h.1M97 -20h.1',0,1.3],
  ['M3 -12Q1 -5 9 -5H34Q52 -4 71 -6Q91 -8 103 -16Q104 -19 103 -20Q88 -12 68 -12Q36 -10 3 -12z',C.ink]
 ].map(([d,f,w])=>[d,f,w||1,x,y,k]);
const O={ // [경로, 채움, 선굵기 배율], 글자는 ['#글자', 색, 크기, x, y]
  // 에어로 로드: 하이 프로파일 휠, 납작하고 깊은 튜브, 디스크 브레이크, 일체형 핸들바
  bicycle:[...[-60,60].flatMap(x=>[[circ(x,-40,40),C.ink],[circ(x,-40,36.6),C.wall,.3],[circ(x,-40,35.4),C.ink,.3],[circ(x,-40,25),C.wall,.8],[spokes(x,-40,25,7),0,.35],[circ(x,-40,8),0,.6]]),
    ['M-60 -46L-11 -42M-58 -28L-11 -20',0,.8],['M-61 -40L-55 -30L-59 -22',0,2],
    ['M-62 -43L-26 -79L-22 -73L-58 -38z',C.wall],['M-62 -43L-12 -36L-10 -27L-61 -37z',C.wall],
    ['M-32 -90L-37 -112H-31L-25 -91z',C.ink],['M-52 -115Q-36 -120 -16 -114Q-17 -111 -22 -111Q-36 -114 -50 -110z',C.ink],
    ['M37 -84L46 -86Q51 -64 63 -41L58 -38Q44 -60 37 -84z',C.wall],
    ['M-33 -91L36 -103L43 -104L48 -85L38 -76L-4 -25Q-11 -21 -17 -28zM-23 -83L-12 -45L30 -91z',C.wall],
    [circ(-11,-31,11.5),C.ink],[circ(-11,-31,7),C.wall,.6],['M-11 -31L7 -18M2 -17H13',0,2.6],
    ['M35 -103L36 -109L54 -111L55 -107L43 -104z',C.ink],['M53 -109Q71 -110 68 -98Q65 -89 53 -91',0,2.6],['M54 -111L62 -114Q65 -122 69 -119Q70 -113 65 -107L56 -106z',C.ink],['M67 -112Q74 -106 70 -96',0,1.2]],
  wheels:[[circ(28,-72,72),C.wall],[circ(28,-72,64),C.back,.8],[spokes(28,-72,64,12),0,.4],[circ(28,-72,8),C.wall],
    [circ(-28,-70,70),C.wall],[circ(-28,-70,61),C.sky,.8],[spokes(-28,-70,61,12),0,.4],[circ(-28,-70,11),C.wall],[circ(-28,-70,4),C.ink]],
  drawers:[[rr(-88,-112,176,112),C.wall],[rr(-78,-103,48,27)+rr(-24,-103,48,27)+rr(30,-103,48,27)+rr(-78,-68,48,27)+rr(30,-68,48,27)+rr(-78,-33,48,27)+rr(-24,-33,48,27)+rr(30,-33,48,27),C.back,.8],
    [rr(-24,-73,48,14),C.blue,.8],[rr(-28,-63,56,31),C.wall],['M-60 -90h12M-6 -90h12M48 -90h12M-60 -55h12M-6 -48h12M48 -55h12M-60 -20h12M-6 -20h12M48 -20h12',0,1.8],
    [rr(-62,-128,14,16),C.wall],[rr(-68,-138,26,10),C.wall],['M-62 -121l14 -3M-62 -116l14 -3',0,.6],['M36 -142l13 7v15l-13 8l-13 -8v-15z',C.wall],[circ(36,-127,6),C.back]],
  tires:[[0,-24,1],[1,-48,0],[-2,-72,0],[2,-96,1]].flatMap(([x,y,c])=>[[`M${x-72} ${y}h144a12 12 0 0 1 0 24h-144a12 12 0 0 1 0 -24z`,c?C.sky:C.wall],[Array.from({length:17},(_,i)=>`M${x-74+i*9} ${y+7}l5 5l-5 5`).join(''),0,.5]])
    .concat([[circ(34,-139,43),C.wall],[circ(34,-139,33),C.bg]]),
  shoe:cleat(-100,0,2),
  helmet:[['M-92 -30Q-98 -92 -44 -112Q10 -130 58 -104Q94 -82 96 -44Q97 -34 86 -34L-58 -22Q-88 -20 -92 -30z',C.wall],['M-70 -46Q-66 -84 -30 -96L-22 -76Q-46 -66 -50 -44zM-8 -101Q18 -107 40 -98L34 -78Q14 -84 -4 -80zM56 -88Q76 -74 80 -54L56 -52Q52 -66 42 -74z',C.sky],['M-34 -42Q-28 -58 -12 -62L36 -64Q46 -58 48 -48z',C.ink],['M-50 -23L-22 0L-10 -26M-22 0L10 -4',0,1.4]],
  bottle:[['M-62 -24Q-62 0 -40 0H40Q62 0 62 -24V-108Q62 -124 48 -130V-146Q62 -152 62 -170V-226Q62 -246 40 -250H-40Q-62 -246 -62 -226V-170Q-62 -152 -48 -146V-130Q-62 -124 -62 -108z',C.wall],['M-62 -112H62V-40H-62z',C.sky],['M-56 -250H56V-276Q56 -284 46 -284H-46Q-56 -284 -56 -276z',C.ink],['M-20 -284H20V-310Q20 -318 10 -318H-10Q-20 -318 -20 -310z',C.wall],['M-62 -26H62M-54 -200H54M-54 -186H54',0,.8]],
  saddle:[['M-98 -78Q-100 -98 -80 -98Q-34 -94 6 -86Q50 -84 88 -90Q100 -90 98 -78Q96 -66 78 -66Q36 -64 2 -58Q-34 -48 -70 -46Q-94 -50 -98 -78z',C.ink],['M-84 -86Q-34 -84 4 -77Q44 -74 84 -80',0,.01],['M-66 -46Q-62 -16 -36 -14H22Q42 -16 70 -66',0,2.2],['M-20 -22H12V-4H-20z',C.sky]],
  // QUOC 상자 위와 옆에 클릿을 단 로드 슈즈 한 켤레
  shoes:[[rr(-94,-46,118,46),C.wall],[rr(-98,-52,126,16),C.sky],['#QUOC',C.ink,25,-35,-9],[rr(-90,-94,112,42),C.wall],[rr(-94,-100,120,16),C.sky],['#QUOC',C.ink,25,-34,-59],...cleat(-86,-100,1),...cleat(8,0,.98)]
};
for(const k in O)O[k]=O[k].map(o=>{if(o[0][0]==='#')return o;let p=P(o[0]);if(o[5]){const q=new Path2D();q.addPath(p,new DOMMatrix([o[5],0,0,o[5],o[3],o[4]]));p=q;}return[p,o[1],o[2]||1];});
function sprite(name,x,y,z,w){
  const o=O[name]||O.shoes,s=S(z)*w/200,px=S(z)*w; g.save(); g.translate(X(x,z),Y(y,z)); g.scale(s,s); g.lineJoin=g.lineCap='round'; g.strokeStyle=C.ink;
  const lw=clamp(px/150,.7,1.7)/s;
  for(const [p,f,k,tx,ty] of o){if(p[0]==='#'){g.fillStyle=f;g.textAlign='center';g.textBaseline='alphabetic';g.font=`800 ${k}px "Pretendard Variable",Pretendard,sans-serif`;g.fillText(p.slice(1),tx,ty);continue;} if(f){g.fillStyle=f;g.fill(p,'evenodd');} if(k<.7&&px<70)continue; g.lineWidth=lw*k; g.stroke(p);} g.restore();
}

/* ---------- 강아지 ----------
   그림은 루비개러지 릴스의 원화 프레임. dog-walk: 5×6칸(위 3줄 왼쪽, 아래 3줄 오른쪽), dog-sit: 앉기 12칸, 자기 1칸, 반창고 1칸 */
const art=n=>{const im=new Image();im.onload=()=>kick();im.src=document.currentScript?document.currentScript.dataset[n]:'';return im;};
const walkArt=art('walk'), sitArt=art('sit');
const WK={w:391,h:316,base:311,tall:302}, ST={w:400,h:343,base:336};
const dog={x:-11.6,z:-1.2,to:[],mode:'sleep',dir:1,flip:1,step:0,t:0,v:1.9,face:0,band:false,puff:[],mark:null};
const ready=im=>im.complete&&im.naturalWidth>0;
const dogH=z=>lerp(tall?3.6:3.1,tall?.95:1.2,smooth(clamp((z+2)/7)));           // 바깥에서는 크게, 안에서는 제품에 맞게
const bed=()=>[tall?-10.3:-11.7,-1.2];                                  // 문 옆 잠자리
function dogTo(pts,v,face,done){dog.to=pts.map(p=>[p[0],p[1]]);dog.v=v;dog.face=face||0;dog.done=done||null;dog.mode='walk';dog.t=0;kick();}
function toBed(){[dog.x,dog.z]=bed();dog.to=[];dog.puff=[];dog.dir=dog.flip=1;dog.mode='sleep';dog.t=0;}
function dogStep(dt){
  dog.t+=dt; dog.puff=dog.puff.filter(p=>(p.t+=dt)<.55); if(dog.mark&&(dog.mark.t+=dt)>.7)dog.mark=null; if(dog.bark&&(dog.bark.t+=dt)>dog.bark.len)dog.bark=null;
  if(dog.mode==='walk'&&dog.to.length){
    let left=dog.v*dt;
    while(left>0&&dog.to.length){const [tx,tz]=dog.to[0],dx=tx-dog.x,dz=tz-dog.z,L=Math.hypot(dx,dz);
      if(Math.abs(dx)>.12)dog.dir=dx>0?1:-1;
      if(L<=left){dog.x=tx;dog.z=tz;dog.to.shift();left-=L;}else{dog.x+=dx/L*left;dog.z+=dz/L*left;left=0;}}
    const h=dogH(dog.z),run=dog.v>3; dog.step+=dt*Math.min(run?3.1:1.6,dog.v/(h*(run?.9:.46)));
    if(run&&(dog.pt=(dog.pt||0)+dt)>.1){dog.pt=0;dog.puff.push({x:dog.x-dog.dir*h*.42,z:dog.z,t:0,r:h*(.05+.03*Math.random()),d:-dog.dir});}
    if(!dog.to.length){const f=dog.done;dog.done=null;if(f)f();else{dog.mode='sit';dog.t=0;if(dog.face)dog.dir=dog.face;}}
  }
  if(dog.mode==='sit'&&dog.t>(dog.z<0?1.4:14)&&!near&&!dog.bark){dog.mode='sleep';dog.t=0;}
  if(dog.mode==='wake'&&dog.t>.42){const f=dog.done;dog.done=null;dog.mode='sit';dog.t=0;if(f)f();}
  const k=dog.dir>0?1:-1; dog.flip+=(k-dog.flip)*(1-Math.exp(-16*dt)); if(Math.abs(k-dog.flip)<.02)dog.flip=k;
}
const dogKey=()=>dog.mode==='walk'||dog.mode==='leap'?-1:dog.mode==='wake'?-1:dog.mode==='sit'?Math.floor(dog.t*15)%12:100+Math.floor(dog.t*20);
function drawDog(){
  const z=dog.z; if(z<cam.z+.5)return; const s=S(z),h=dogH(z)*s,x=X(dog.x,z),y=Y(dog.y||0,z)+(z<0?3:0);
  for(const p of dog.puff){const q=p.t/.55,e=1-(1-q)**3,sz=S(p.z);if(p.z<cam.z+.5)continue;g.globalAlpha=1-q*q;g.beginPath();g.arc(X(p.x+p.d*e*.5*dogH(p.z),p.z),Y(p.r+e*.16*dogH(p.z),p.z),p.r*(.6+e)*sz,0,7);g.fillStyle='#fff';g.fill();g.strokeStyle=C.ink;g.lineWidth=clamp(h/90,.8,2.2);g.stroke();}
  g.globalAlpha=1;
  const fx=Math.max(.12,Math.abs(dog.flip)),right=dog.flip>0;
  if(dog.mode==='walk'||dog.mode==='leap'){
    if(!ready(walkArt))return; const k=h/WK.tall,i=dog.mode==='leap'?1:Math.floor((dog.step%1)*15)%15,r=(right?3:0)+Math.floor(i/5);
    if(dog.mode==='walk'){g.fillStyle='#262626';g.beginPath();g.ellipse(x+(right?-1:1)*18*k,y,118*k,9*k,0,0,7);g.fill();}
    g.drawImage(walkArt,i%5*WK.w,r*WK.h,WK.w,WK.h,x-WK.w/2*k*fx,y-WK.base*k,WK.w*k*fx,WK.h*k);
  }else{
    if(!ready(sitArt))return; const k=h/WK.tall*.88,i=dog.mode==='sleep'?12:Math.floor(dog.t*15)%12,br=dog.mode==='sleep'?1+.012*Math.sin(dog.t*2.2):1;
    const bq=dog.bark?dog.bark.t:9,hop=dog.mode==='wake'?Math.sin(Math.PI*clamp(dog.t/.34))*h*.16:bq<.6?Math.sin(Math.PI*((bq/.3)%1))*h*.08:0; // 한 마디에 한 번씩 들썩
    g.save();g.translate(x,y-hop);g.scale((right?-1:1)*fx*k,k*br);
    g.drawImage(sitArt,i%5*ST.w,Math.floor(i/5)*ST.h,ST.w,ST.h,-ST.w/2,-ST.base,ST.w,ST.h);
    if(dog.band)g.drawImage(sitArt,3*ST.w,2*ST.h,ST.w,ST.h,-ST.w/2,-ST.base,ST.w,ST.h);
    g.restore();
    if(dog.mode==='wake'){g.strokeStyle=C.ink;g.lineCap='round';g.lineWidth=clamp(h/40,1.5,5);g.beginPath();for(const a of [-.35,0,.35]){const u=(right?1:-1)*.62+a*(right?1:-1),e=.1*clamp(dog.t/.2);g.moveTo(x+Math.sin(u)*h*(.98+e),y-hop-h*.32-Math.cos(u)*h*(.72+e));g.lineTo(x+Math.sin(u)*h*(1.12+e),y-hop-h*.32-Math.cos(u)*h*(.86+e));}g.stroke();}
    if(dog.mode==='sleep')for(let n=0;n<3;n++){const q=(dog.t*.42+n/3)%1,f=Math.max(8,h*(.1+.11*q));g.globalAlpha=Math.min(1,q*6)*(1-q*q);g.fillStyle=C.ink;g.font=`800 ${f}px "Pretendard Variable",Pretendard,sans-serif`;g.textAlign='center';g.textBaseline='alphabetic';g.fillText('z',x+(right?1:-1)*h*(.42+.28*q)+Math.sin(q*6)*h*.03,y-h*(.95+.42*q));}
    g.globalAlpha=1;
  }
}
/* 강아지를 누르면 짖는다. 글자 모양은 Bangers(SIL OFL 1.1)에서 쓰는 글자만 옮긴 것이라 글꼴을 따로 받지 않는다 */
const LG={B:['M9.1 0.5Q4.2 0.5 -0.1 -0.3Q6.3 -23.8 10.1 -47.6Q14 -71.5 17.5 -95.7Q24.5 -97.2 32 -98.3Q39.5 -99.5 47.6 -99.5Q52 -99.5 57 -97.9Q62 -96.4 65.4 -92.4Q68.8 -88.4 68.8 -81.2Q68.8 -74.5 66 -68.8Q63.2 -63.2 58.9 -59.1Q54.6 -55.1 50 -53.4Q51.9 -52.4 54.4 -50Q57 -47.6 58.9 -43.5Q60.8 -39.5 60.8 -33.7Q60.8 -25.7 56 -19.2Q51.2 -12.6 43.3 -8.3Q35.6 -4 26.7 -1.7Q17.9 0.5 9.1 0.5ZM33.1 -64.4Q37.2 -65.2 41 -66.5Q44.8 -67.9 47.1 -69.6Q49.5 -71.4 49.5 -73.4Q49.5 -75.9 47.4 -77.4Q45.4 -78.9 42.6 -79.6Q39.8 -80.2 37.4 -80.2H36Q35.1 -74.9 34.3 -70.9Q33.5 -66.9 33.1 -64.4ZM26.2 -26.6Q28.9 -26.9 32.1 -27.6Q35.3 -28.2 38.3 -29.6Q41.3 -31 43.2 -33.4Q45.2 -35.8 45.2 -39.1Q45.2 -42.3 43 -44.2Q40.9 -46.1 37.8 -47Q34.8 -47.8 32.1 -47.8H31Q30.4 -47.8 30 -47.7Q29.2 -42.7 28.1 -37.2Q27 -31.7 26.2 -26.6Z',57.5],O:['M24.3 0.5Q15.5 0.5 9.8 -6.3Q4.2 -13.2 4.2 -27Q4.2 -34.7 6 -43.1Q7.9 -51.6 11.3 -59.8Q14.7 -68 19.1 -75Q26.2 -86.3 35.5 -93.4Q44.8 -100.5 55 -100.5Q63 -100.5 67.4 -96.4Q71.8 -92.3 73.5 -86Q75.3 -79.6 75.3 -72.7Q75.3 -56.7 70.4 -42.9Q65.5 -29.2 57.7 -19.6Q49.9 -9.8 41.1 -4.6Q32.3 0.5 24.3 0.5ZM31.6 -21.6Q37.6 -21.6 42.3 -25.7Q46.9 -29.7 50.1 -36Q53.4 -42.2 55 -49.1Q56.6 -55.9 56.6 -61.4Q56.6 -63.6 56.2 -66.1Q55.8 -68.5 54.4 -70.4Q53.1 -72.3 50.3 -72.3Q44.1 -72.3 39.1 -67.8Q34.1 -63.3 30.8 -56.5Q27.4 -49.5 25.8 -42.7Q24.2 -36 24.2 -30.5Q24.2 -27.7 26.2 -24.7Q28.2 -21.6 31.6 -21.6Z',66.3],W:['M5.5 0.5 15.7 -94.9Q18.8 -95 21.8 -95.4Q24.9 -95.7 27.7 -96.2Q30.4 -96.8 33.2 -97.1Q36 -97.4 38.7 -97.6L38.3 -94.9Q38.2 -93.5 37.8 -91.9Q37.5 -90.2 37.2 -88Q36.6 -83.3 35.6 -77.3Q34.7 -71.2 33.5 -63.8Q32.7 -59.3 31.7 -52.8Q30.6 -46.4 29.3 -38.2H31.3Q33.1 -44.4 34.5 -49.5Q36 -54.6 37.1 -58.5Q38.2 -62.4 39.2 -65.5Q40.2 -68.7 40.9 -71.2Q43.7 -81.2 45.4 -87.5Q47.2 -93.8 47.7 -95.7H48.9Q52.4 -95.7 56.2 -96.2Q60.1 -96.8 63.2 -97.4Q63 -96.9 62.6 -93Q62.2 -89.1 61.7 -83.5Q61.2 -77.8 60.6 -71.8Q59.7 -60.3 58.9 -51.9Q58.2 -43.4 57.7 -38.2H60.1L72.8 -96L81.9 -97.2Q83.7 -97.4 85.8 -97.7Q87.8 -98 89.9 -98.3Q93.8 -98.8 97.3 -99.5Q93.3 -88.2 89.2 -72.8Q85.2 -57.5 81.2 -41.8Q79 -33.2 76.9 -24.4Q74.9 -15.6 72.8 -6.5L42.5 -1.3L48.4 -53.2H46.8L33.5 -4.4Z',80.8],I:['M-0.8 -0.1Q1.5 -8.1 3.7 -18.1Q5.9 -28.2 8 -38.8Q10.1 -49.3 12 -58.7Q13.7 -67.3 15.3 -76.2Q16.9 -85.1 18.5 -94.1L39.5 -97.4Q37.8 -88.4 36 -79.6Q34.3 -70.8 32.5 -62.1Q30.6 -52.7 28.6 -42.2Q26.6 -31.7 24.7 -21.6Q22.8 -11.4 21.2 -2.7Q18.8 -2.7 15.2 -2.4Q11.6 -2 7.9 -1.5Q4.3 -1.1 1.8 -0.7Q-0.7 -0.3 -0.8 -0.1Z',26.9],D:['M8.1 0.7Q6.2 0.7 4.3 0.5Q2.4 0.3 0.5 0L7.7 -36.2Q9 -43.5 10.6 -51.8Q12.1 -60.1 13.6 -68.2Q15.1 -76.3 16.2 -83.3Q17.3 -90.3 18 -95.2Q23.8 -96.2 29.7 -97.2Q35.6 -98.1 41.8 -98.1Q51.7 -98.1 57.5 -94Q63.3 -89.9 65.9 -83.3Q68.4 -76.6 68.4 -68.7Q68.4 -61.6 66.4 -53.7Q64.4 -45.8 60.7 -38.1Q57 -30.4 51.9 -23.5Q44 -12.9 32.6 -6.1Q21.2 0.7 8.1 0.7ZM24.1 -16.3Q28.8 -19.4 33 -25.7Q37.2 -32 41 -40.9Q44.4 -49.1 46.2 -56.4Q48.1 -63.7 48.1 -68.5Q48.1 -73.5 45.4 -76.3Q42.6 -79.2 36.7 -79.2Q34.5 -67.6 32.3 -57.8Q30.1 -48 28 -38Q25.9 -28.1 24.1 -16.3Z',59.3],A:['M34.8 -0.3Q35.1 -2.6 35.3 -4.7Q35.6 -6.9 35.9 -9L36.7 -16.5Q36.8 -18.4 37 -20Q37.1 -21.6 37.2 -23H25.5L20.2 -3.6Q17.2 -3.2 13.2 -2.8Q9.1 -2.3 5.6 -1.9Q3.5 -1.6 1.4 -1.3Q-0.7 -1.1 -2.8 -0.8L7.8 -36Q9.7 -42.3 12.1 -50.4Q14.5 -58.5 17 -66.9Q19.5 -75.4 21.7 -82.9Q23.9 -90.3 25.3 -95.4Q34.4 -96.1 43.9 -97Q53.4 -98 62.4 -99.6Q61.7 -92.1 61.1 -82.6Q60.5 -73.1 60 -63Q59.5 -53 59 -43.1Q58.7 -33.9 58.3 -24Q57.9 -14.1 57.5 -3.8Q55.5 -3.5 53.5 -3.2Q51.5 -3 49.5 -2.7Q46.1 -2.2 42.1 -1.5Q38 -0.8 34.8 -0.3ZM28.8 -36.4Q29.6 -36.4 31.8 -36.6Q34 -36.7 36 -36.8Q38 -37 38.4 -37Q38.4 -38.7 39 -44.1Q39.5 -49.5 40.1 -55.4Q40.3 -58.9 40.7 -62.6Q41 -66.3 41.4 -70.2L42.2 -81.9L40.2 -81.7L37.1 -70.2Z',58.2],M:['M-4 -0.8Q1.9 -18.8 7.3 -35.9Q9.5 -42.9 12 -50.8Q14.4 -58.7 16.8 -66.7Q19.2 -74.7 21.4 -82.1Q23.5 -89.5 25 -95.3Q32.4 -95.3 39 -96.1Q42.3 -96.5 45.9 -96.9Q49.5 -97.3 53.2 -97.6L52.4 -91Q52.2 -89.1 51.9 -87.2Q51.6 -85.2 51.3 -83.2Q51.1 -81.2 50.7 -79.1Q50.3 -77 50 -74.9Q49.5 -70.7 48.4 -63.2Q47.3 -55.8 45.8 -47H47.6Q51.5 -57.3 54 -64Q56.6 -70.8 58.2 -75.1Q60.5 -81.5 63.2 -87.9Q65.9 -94.4 67.6 -97.8Q70.8 -98.1 75.3 -98.7Q79.8 -99.3 84.5 -100.1Q89.1 -100.9 92.5 -101.5Q90.6 -90.2 89 -78.7Q87.5 -67.2 86.4 -56.8Q85.2 -46.4 84.4 -38Q83.6 -29.7 82.9 -21.6Q82.3 -13.4 81.6 -5.5L58.2 -1.3Q58.2 -1.6 58.6 -7.4Q59 -13.2 59.9 -21.8Q60.9 -30.4 61.8 -38.1Q62.8 -45.8 63.7 -50.8H62.5Q59.1 -40.6 54.4 -28.5Q49.6 -16.4 45 -1.7Q40.3 -1.6 37 -1.4Q33.6 -1.2 29.2 -0.9L33.5 -50.8H31.5Q31.3 -49.3 30.2 -45.1Q29.2 -40.9 27.7 -35.4Q26.2 -30 24.6 -24.6Q18.5 -3.5 18.1 -2.3Z',83.2]};
const talk=document.createElement('div'); talk.id='bark'; talk.setAttribute('aria-hidden','true'); card.before(talk);
const cloud=(()=>{const n=12,p=Array.from({length:n},(_,i)=>{const a=Math.PI*2*i/n-Math.PI/2+.15,j=1+.04*Math.sin(i*2.7+1);return[126+102*j*Math.cos(a),84+63*j*Math.sin(a)];});return p.reduce((d,b,i)=>{const q=p[(i+1)%n],L=Math.hypot(q[0]-b[0],q[1]-b[1])*.6;return d+`A${L.toFixed(1)} ${L.toFixed(1)} 0 0 1 ${q[0].toFixed(1)} ${q[1].toFixed(1)}`;},`M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`)+'z';})();
// 글꼴에 소문자가 따로 없어 소문자는 조금 작게 쓴다
function word(w,cx,base,size,rot,wait){
  const L=[...w].map(c=>{const u=c.toUpperCase();return[...LG[u],size/100*(u===c?1:.8)];}),gap=4;let x=cx-(L.reduce((n,l)=>n+l[1]*l[2],0)+gap*(L.length-1))/2;
  return L.map(([d,a,k],i)=>{const t=`<g transform="translate(${(x+a*k/2).toFixed(1)} ${base+[2,-3,2,-2][i]}) rotate(${rot[i]}) scale(${k.toFixed(3)})"><g class="l" style="animation-delay:${(wait+i*.045).toFixed(3)}s"><path transform="translate(${-a/2} 0)" d="${d}"/></g></g>`;x+=a*k+gap;return t;}).join('');
}
// 누를 때마다 번갈아 말한다. 한동안 누르지 않았으면 처음부터
const LINES=[{len:1.88,make:()=>word('BOW',113,78,46,[-7,2,-3],.05)+word('WOW',131,133,46,[-3,3,5],.36)},
  {len:2.4,make:()=>word('I',84,71,37,[-6],.05)+word('am',133,71,39,[-3,3],.12)+word('DoDo',125,128,49,[-5,3,-3,5],.36)}];
let said=-1,saidAt=-1e9;
function bark(){
  if(dog.mode==='sleep'){dog.mode='wake';dog.t=0;dog.done=null;}
  const now=performance.now(); said=now-saidAt>20000?0:(said+1)%LINES.length; saidAt=now; const l=LINES[said]; dog.bark={t:0,len:l.len};
  talk.innerHTML=`<svg viewBox="0 0 252 206"><g class="c" fill="#fff" stroke="${C.ink}" stroke-width="4.4" stroke-linejoin="round"><path d="M84 128Q86 172 54 202Q114 184 130 136z"/><path d="${cloud}"/><path d="M89 124L124 130L108 150L88 146z" stroke="none"/></g><g fill="${C.ink}">${l.make()}</g></svg>`;
  kick();
}
function placeBark(){ // 꼬리 끝이 강아지 입 쪽에 오게. 화면 밖으로 나가면 반대쪽에 띄운다
  const b=dog.bark; if(!b||dog.z<cam.z+.5){if(talk.style.visibility!=='hidden')talk.style.visibility='hidden';return;}
  const s=S(dog.z),h=dogH(dog.z)*s,x=X(dog.x,dog.z),y=Y(0,dog.z),bw=clamp(h*1.12,tall?112:134,250),k=bw/252,bh=206*k,lim=sel>=0&&!tall?W-card.offsetWidth:W;
  let sd=dog.dir>0?1:-1; const tip=d=>x+d*h*.3,out=d=>d>0?tip(1)+198*k>lim-6:tip(-1)-198*k<6; if(out(sd)&&!out(-sd))sd=-sd;
  const left=clamp(sd>0?tip(1)-54*k:tip(-1)-198*k,6,Math.max(6,lim-bw-6)),top=Math.max(6,y-h*.93-bh);
  const q=b.t,end=b.len-.16,pop=q<.12?lerp(.35,1.12,q/.12):q<.22?lerp(1.12,1,(q-.12)/.1):q>end?lerp(1,.6,clamp((q-end)/.16)):1;
  talk.style.cssText=`visibility:visible;width:${bw}px;height:${bh}px;opacity:${q>end?clamp(1-(q-end)/.16):1};transform-origin:${sd>0?21:79}% 98%;transform:translate(${left}px,${top}px) scale(${calm.matches?1:pop})`;
  talk.firstChild.classList.toggle('flip',sd<0);
}
const dogHit=(px,py,m)=>{const z=dog.z;if(z<cam.z+.5||open>0&&open<1&&z>0)return false;const h=dogH(z)*S(z),w=h*(dog.mode==='walk'?.48:.36)+m,y=Y(0,z);return Math.abs(px-X(dog.x,z))<w&&py<y+4+m&&py>y-h*.97-m;};
// 팔레트를 피해 가는 길: 모서리들을 잇는 최단 경로
function route(ax,az,bx,bz){
  if(place==='notice')return[[bx,bz]];
  const hw=PAL.w/2+(tall?.1:.55),hd=PAL.d/2+.42,box=pos.map(p=>[p[0]-hw,p[1]-hd,p[0]+hw,p[1]+hd]);
  const inn=(x,z,b)=>x>b[0]+.01&&x<b[2]-.01&&z>b[1]+.01&&z<b[3]-.01;
  for(const b of box)if(inn(bx,bz,b)){const o=[[bz-b[1],bx,b[1]],[bx-b[0]+.5,b[0],bz],[b[2]-bx+.5,b[2],bz],[b[3]-bz+.8,bx,b[3]]].sort((p,q)=>p[0]-q[0])[0];bx=o[1];bz=o[2];}
  const cut=(a,c)=>box.some(b=>{if(inn(a[0],a[1],b))return false;let t0=0,t1=1;for(const [p,d,l,u] of [[a[0],c[0]-a[0],b[0]+.02,b[2]-.02],[a[1],c[1]-a[1],b[1]+.02,b[3]-.02]]){if(Math.abs(d)<1e-6){if(p<=l||p>=u)return false;continue;}let u0=(l-p)/d,u1=(u-p)/d;if(u0>u1)[u0,u1]=[u1,u0];t0=Math.max(t0,u0);t1=Math.min(t1,u1);}return t0<t1-1e-4;});
  const n=[[ax,az],[bx,bz],...box.flatMap(b=>[[b[0],b[1]],[b[2],b[1]],[b[0],b[3]],[b[2],b[3]]]).filter(p=>!box.some(b=>inn(p[0],p[1],b)))];
  const D2=n.map(()=>1e9),pr=[],ok=[];D2[0]=0;
  for(;;){let u=-1;n.forEach((_,i)=>{if(!ok[i]&&D2[i]<1e9&&(u<0||D2[i]<D2[u]))u=i;});if(u<0||u===1)break;ok[u]=1;n.forEach((p,i)=>{if(ok[i])return;const L=Math.hypot(p[0]-n[u][0],p[1]-n[u][1]);if(D2[u]+L<D2[i]&&!cut(n[u],p)){D2[i]=D2[u]+L;pr[i]=u;}});}
  if(D2[1]>=1e9)return[[bx,bz]]; const out=[];for(let i=1;i!==0;i=pr[i])out.unshift(n[i]);return out;
}
const home=()=>place==='notice'?tall?[ncx()+1.1,4.2]:[ncx()+2.95,5.2]:tall?[0,8.2]:[-1.86,6.25];
function goTo(x,z,face){dog.band=false;dogTo(route(dog.x,dog.z,x,z),tall?3.4:4.2,face);}
function goToItem(i){const [x,z]=pos[i];tall?goTo(x+.62,z-PAL.d/2-.62,-1):goTo(x+PAL.w/2+.85,z-.45,-1);dog.band=/b grade/i.test(items[i].note||'');}

/* ---------- 계절과 날씨 ----------
   계절은 서울 날짜로, 날씨는 서울 반포의 지금 예보(MET Norway, CC BY 4.0)로 정한다.
   확인용: 주소 뒤에 ?season=spring|summer|autumn|winter 와 ?weather=clear|rain|snow */
const sky={season:'summer',weather:'clear',power:1}; let fxT=0;
const rnd=i=>{const v=Math.sin(i*127.1+311.7)*43758.5453;return v-Math.floor(v);};
const seasonNow=()=>['winter','winter','spring','spring','spring','summer','summer','summer','autumn','autumn','autumn','winter'][new Date(Date.now()+324e5).getUTCMonth()];
const drifting=()=>sky.season==='spring'||sky.weather!=='clear';
const PETAL=new Path2D('M0 -7C4 -5.500 6.500 -1 4.600 3.600C3.800 5.600 2.200 6.600 1.300 6.300L0 3.800L-1.300 6.300C-2.200 6.600 -3.800 5.600 -4.600 3.600C-6.500 -1 -4 -5.500 0 -7z');
const LEAF=[ // 은행잎, 갸름한 잎, 둥근 잎
  [new Path2D('M0 9L.6 2C6 4 11 1 12 -4C9 -8 5 -9.500 1 -9L0 -4L-1 -9C-5 -9.500 -9 -8 -12 -4C-11 1 -6 4 -.6 2z'),'#e9bf55'],
  [new Path2D('M0 12V7C6 5 7.500 -4 0 -12C-7.500 -4 -6 5 0 7M0 7V-7'),'#cf7a42'],
  [new Path2D('M0 11V6C8 6 10 -3 4 -8C2 -9.500 -2 -9.500 -4 -8C-10 -3 -8 6 0 6M0 6V-5'),'#b98b45']];
let leaves=[];
function rake(){ // 셔터 앞 낙엽 더미
  leaves=[]; const n=tall?120:170,w=D.w/2-.2;
  for(let i=0;i<n;i++){const x=(rnd(i)*2-1)*w*(.6+.42*rnd(i+500)),h=.16+.95*Math.exp(-(((x-3.4)/2.5)**2))+.62*Math.exp(-(((x+4.6)/1.9)**2)),y=h*Math.sqrt(rnd(i+900));
    leaves.push({x,y,k:i%7<3?0:i%7<5?1:2,a:rnd(i+40)*6.3,s:(tall?.036:.029)*(.8+.5*rnd(i+77)),vx:0,vy:0,va:0});}
  leaves.sort((p,q)=>q.y-p.y);
}
function leafStep(dt){ // 강아지가 지나가면 흩날린다
  if(sky.season!=='autumn')return false; let on=false;
  for(const l of leaves){
    if(dog.mode==='walk'&&dog.z>-2.5&&dog.z<1.5&&!l.vy&&!l.vx&&Math.abs(l.x-dog.x)<1.1){l.vy=2.5+4.5*Math.random();l.vx=(Math.random()-.35)*5*dog.dir;l.va=(Math.random()-.5)*14;}
    if(l.vx||l.vy){on=true;l.vy-=7*dt;l.vx*=1-1.2*dt;l.x+=l.vx*dt;l.y+=l.vy*dt;l.a+=l.va*dt;if(l.y<=.05&&l.vy<0){l.y=.05*Math.random();l.vx=l.vy=l.va=0;}}
  } return on;
}
function drawLeaves(){
  const z=-.7,s=S(z),al=clamp((-cam.z-2)/7); if(al<=0)return; g.globalAlpha=al; g.lineJoin='round';
  for(const l of leaves){const [q,c]=LEAF[l.k];g.save();g.translate(X(l.x,z),Y(l.y+.12,z));g.rotate(l.a);g.scale(l.s*s,l.s*s);g.fillStyle=c;g.fill(q);g.strokeStyle='#4a3a28';g.lineWidth=.8/(l.s*s);g.stroke(q);g.restore();}
  g.globalAlpha=1;
}
/* 쌓인 눈: 자리마다 칸별 높이(h)를 두고, 커서가 지나가면 깎여 덩어리로 떨어진다. 떨어진 눈은 아래 처마나 바닥에 다시 쌓인다 */
const DX=.14, PACK=.36;                           // 칸 너비(m), 바닥에서 다져지는 비율
let beds=[], clumps=[], snowKey='', settling=0, bonk=0;
const snowy=()=>sky.season==='winter'||sky.weather==='snow';
function layBeds(){
  const d=D.w/2,a=B.w/2,mk=(x1,x2,y,H,seed)=>{const n=Math.max(4,Math.round((x2-x1)/DX)),h=[],top=[];
    for(let i=0;i<=n;i++){const x=i*DX,e=Math.min(1,Math.min(i,n-i)*DX/Math.min(.55,(x2-x1)*.4)),v=H*Math.sqrt(Math.max(0,e*(2-e)))*(.84+.13*Math.sin(x*2.1+seed)+.045*Math.sin(x*5.1+seed*2.7));top.push(v);h.push(v);}
    // 윤곽을 만드는 둥근 눈송이: puff는 위쪽, lobe는 처마 아래로 늘어진 쪽. 자리와 크기는 고정이고 높이만 h를 따라간다
    let q=Math.round(seed*977+13)%2147483647||7;const rn=(a,z)=>a+(z-a)*((q=q*16807%2147483647)/2147483647),w=x2-x1,puff=[],lobe=[];
    const big=Math.min(H?H*.58:.42,w*.34),fit=(list,a,z,lo,hi,gap,f)=>{let x=a;const raw=[];while(true){const r0=rn(lo,hi);raw.push({x:x+r0,r:r0});x+=r0*gap;if(x+r0>=z)break;}const l=raw[raw.length-1],k=raw.length>1?(z-l.r-raw[0].x)/(l.x-raw[0].x):1;for(const o of raw)list.push(f({x:raw[0].x+(o.x-raw[0].x)*k,r:o.r}));};
    fit(puff,x1,x2,big*.86,big*1.5,1.5,o=>({...o,dy:rn(-.07,.08)*(H||.5)}));
    fit(lobe,x1+.02,x2-.02,big*.5,big*.92,1.62,o=>({...o,d:(rn(0,1)<.36?rn(.36,.54):rn(.12,.26))*(H||.5)}));
    return{x1,x2,y,H,h,top,n,puff,lobe};};
  beds=[mk(-a-.45,a+.45,()=>B.h+.3,.62,57),mk(-d-.62,d+.62,()=>D.h+.6,.78,3),mk(ndx()-.35,ndx()+ND.w+.35,()=>ND.h+.16,.46,31)];
  if(!tall)for(const e of[-1,1])beds.push(mk(e*(d+.95)-.24,e*(d+.95)+.24,()=>1.15,.27,80+e));
  const g0=mk(-a-3,a+3,()=>0,0,1);g0.ground=true;beds.push(g0); clumps=[];settling=0;bonk=0;
}
function resetSnow(force){const k=[tall,snowy()].join();if(!snowy()){beds=[];clumps=[];snowKey=k;return;}if(force||k!==snowKey){snowKey=k;layBeds();}}
function drop(x,y,area,vx,vy,from){ // area만큼의 눈을 덩어리로
  while(area>.004&&clumps.length<320){const q=Math.min(area,.022+.075*Math.random()),rr=Math.sqrt(q/Math.PI);clumps.push({x:x+(Math.random()-.5)*.25,y:y+Math.random()*.1,vx:vx*(.6+.6*Math.random())+(Math.random()-.5)*1.1,vy:vy+Math.random()*1.6,a:q,r:rr,from});area-=q;}
}
function sweep(x0,y0,x1,y1,dt){
  if(!beds.length)return; const L=Math.hypot(x1-x0,y1-y0),n=Math.min(60,Math.max(1,Math.ceil(L/.16))),R0=tall?.85:.62,vx=clamp((x1-x0)/Math.max(dt,.012)*.16,-4.5,4.5);
  for(let k=1;k<=n;k++){const x=lerp(x0,x1,k/n),y=lerp(y0,y1,k/n);
    for(const b of beds){const by=b.y();if(x<b.x1-R0||x>b.x2+R0||y<by-(b.ground?.35:.5)||y>by+1.15)continue;
      let cut=0,cx=0,cy=0;const i0=Math.max(0,Math.floor((x-R0-b.x1)/DX)),i1=Math.min(b.n,Math.ceil((x+R0-b.x1)/DX));
      for(let i=i0;i<=i1;i++){const q=(b.x1+i*DX-x)/R0;if(q*q>1)continue;const keep=Math.max(0,y-by-(b.ground?.12:.42)+q*q*.6);if(b.h[i]>keep){const c=b.h[i]-keep;cut+=c*DX;cx+=(b.x1+i*DX)*c;cy+=c;b.h[i]=keep;}}
      if(cut>.0005){drop(cx/cy,Math.max(y,by+.05),b.ground?cut/PACK*.8:cut,vx,b.ground?1.6:.4,b.ground?null:b);settling=1.5;}
    }}
  kick();
}
function shake(b,k){for(let i=0;i<k;i++){const q=Math.floor(Math.random()*b.n),c=Math.min(b.h[q],.3);for(let j=Math.max(0,q-2);j<=Math.min(b.n,q+2);j++)b.h[j]=Math.max(0,b.h[j]-c*.5);drop(b.x1+q*DX,b.y()+.1,c*DX*2.5,0,0,b);}settling=1.5;kick();}
function snowStep(dt){
  if(!beds.length)return false; const falling=sky.weather==='snow';
  for(const c of clumps){c.vy-=15*dt;c.vx*=1-.8*dt;const py=c.y;c.x+=c.vx*dt;c.y+=c.vy*dt;
    if(dog.mode==='sleep'&&dog.z<0&&c.vy<0&&Math.abs(c.x-dog.x)<1&&c.y<dogH(dog.z)*.95&&py>=dogH(dog.z)*.95){bonk+=c.a;if(bonk>.22){bonk=0;dog.mode='wake';dog.t=0;}} // 자는 강아지 머리 위로 떨어지면 깬다
    for(const b of beds){if(b===c.from||c.x<b.x1||c.x>b.x2)continue;const i=Math.round((c.x-b.x1)/DX),t=b.y()+(b.h[i]||0);if(c.vy<0&&c.y<=t&&py>=t-.35){
      const w=Math.max(1,Math.round((b.ground?.3:.16)/DX)),v=c.a*(b.ground?PACK:1)/DX;let sum=0;for(let j=-w;j<=w;j++)sum+=1-Math.abs(j)/(w+1);for(let j=-w;j<=w;j++){const m=i+j;if(m>=0&&m<=b.n)b.h[m]=Math.min(b.h[m]+v*(1-Math.abs(j)/(w+1))/sum,b.ground?1.1:Math.max(b.h[m],b.H*1.6));}c.dead=true;settling=1.2;break;}}
    if(c.y<-3)c.dead=true;}
  clumps=clumps.filter(c=>!c.dead);
  if(falling)for(const b of beds)for(let i=0;i<=b.n;i++){const t=b.ground?.05:b.top[i]*1.15;if(b.h[i]<t)b.h[i]+=(t-b.h[i])*Math.min(1,dt*.05);}
  if(settling>0){settling-=dt;for(const b of beds){const lim=(b.ground?.62:1.25)*DX;for(let p=0;p<2;p++)for(let i=0;i<b.n;i++){const q=b.h[i]-b.h[i+1];if(Math.abs(q)>lim){const m=(Math.abs(q)-lim)*.42*Math.sign(q);b.h[i]-=m;b.h[i+1]+=m;}}}}
  return clumps.length>0||settling>0;
}
// 겹친 동그라미의 바깥 윤곽만 남긴다: 선을 먼저 긋고 그 위를 흰색으로 채운다
const LWS=1.3,lump=(parts)=>{g.lineJoin='round';g.strokeStyle=C.ink;g.lineWidth=LWS*2;for(const p of parts)g.stroke(p);g.fillStyle='#fff';for(const p of parts)g.fill(p);};
const heightAt=(b,x)=>{const i=clamp((x-b.x1)/DX,0,b.n),k=Math.floor(i),f=i-k;return b.h[k]+((b.h[k+1]||0)-b.h[k])*f;};
const SOFT=.075,soft=(a,b)=>{const m=Math.max(a,b);return m+SOFT*Math.log(Math.exp((a-m)/SOFT)+Math.exp((b-m)/SOFT));}; // 두 높이 사이의 골을 둥글게 잇는다
function drawBed(b,z){
  const y0=b.y(),s=S(z),half=W/2/s+1.5,L=Math.max(b.x1,cam.x-half),R=Math.min(b.x2,cam.x+half),body=new Path2D(),full=b.H||.5;
  const up=[],down=[]; // 지금 높이에 맞춘 동그라미들
  for(const p of b.puff){if(p.x<L-1||p.x>R+1)continue;const h=heightAt(b,p.x);if(h<.03)continue;const r=Math.min(p.r,.05+h*.62);up.push({x:p.x,y:Math.max(b.ground?0:-r*.1,h+p.dy*clamp(h/(full*.5))-r*.86),r,v:r*.94});}
  if(!b.ground)for(const p of b.lobe){if(p.x<L-1||p.x>R+1)continue;const q=clamp(heightAt(b,p.x)/(full*.5));if(q<.12)continue;const r=p.r*(.45+.55*q),d=p.d*q,v=Math.max(r*.8,(d+r*.5)/1.5);down.push({x:p.x,y:d-v,r,v});}
  const edge=(list,k,x,base)=>{let m=base;for(let i=k.i;i<list.length&&list[i].x-1<x;i++){const o=list[i],t=(x-o.x)/o.r;if(x-o.x>1){if(i===k.i)k.i++;continue;}if(t*t<1)m=soft(m,o.y+o.v*Math.sqrt(1-t*t));}return m;};
  if(!up.length)return; const st=.035,a={i:0},c={i:0},mix=[1,3,6,7,6,3,1]; let run=[];
  const blur=k=>{const v=run.map(p=>p[k]);run.forEach((p,i)=>{let t=0;for(let n=-3;n<=3;n++)t+=mix[n+3]*v[clamp(i+n,0,v.length-1)];p[k]=t/27;});}; // 골과 꺾인 곳을 한 번 더 부드럽게
  const caps=new Path2D(),cap=(x,m,rx,ry)=>{const q=X(x,z),w=Y(y0+m,z);caps.moveTo(q+rx*s,w);caps.ellipse(q,w,rx*s,ry*s,0,0,Math.PI*2);};
  const close=()=>{const n=run.length;if(n>4){blur(1);blur(2);let l=0,r=n-1;
    if(b.ground){const w=Math.min(.24,n*st/2);run.forEach((p,i)=>{const d=Math.min(i,n-1-i)*st/w;p[1]=Math.max(p[1],.13)*(d<1?Math.sqrt(d*(2-d)):1);});}
    else{const half=i=>(run[i][1]-run[i][2])/2;while(l<n-1&&l*st<half(l))l++;while(r>0&&(n-1-r)*st<half(r))r--; // 끝은 두께만 한 반원으로 마무리
      if(l>=r){const k=n>>1;cap(run[k][0],(run[k][1]+run[k][2])/2,n*st/2,half(k));l=r=k;}
      else for(const k of[l,r])cap(run[k][0],(run[k][1]+run[k][2])/2,half(k)*1.04,half(k));}
    if(r>l){for(let i=l;i<=r;i++)body[i>l?'lineTo':'moveTo'](X(run[i][0],z),Y(y0+run[i][1],z));for(let i=r;i>=l;i--)body.lineTo(X(run[i][0],z),Y(y0+run[i][2],z));body.closePath();}}run=[];};
  for(let x=L;x<=R;x+=st){const h=heightAt(b,x);if(h<.03){close();continue;}run.push([x,edge(up,a,x,h*.6),b.ground?0:-edge(down,c,x,-.02)]);}
  close(); lump([body,caps]);
}
function snowPiles(){
  if(!beds.length)return; const al=clamp((-cam.z-2)/7);
  for(const b of beds)if(b.ground){if(al>0){g.globalAlpha=al;drawBed(b,-.5);g.globalAlpha=1;}}else drawBed(b,0);
  if(al<=0)return; if(!clumps.length)return;g.globalAlpha=al;const s=S(-.2),p=new Path2D();for(const c of clumps){const x=X(c.x,-.2),y=Y(c.y,-.2),q=Math.max(2,c.r*s*1.3);p.moveTo(x+q,y);p.arc(x,y,q,0,Math.PI*2);}lump([p]);g.globalAlpha=1;
}
/* ---------- 눈사람 ----------
   겨울과 눈 오는 날에만 나온다. 눈덩이 두 개가 화면 끝에서 굴러와 눈사람이 되고 사이클링 캡을 쓴다.
   누르면 폴짝 뛰며 모자를 들썩이고, 이어서 한 번 더 누르면 무너졌다가 새 눈덩이가 굴러와 다시 만들어진다.
   PC에서는 공지사항 문 오른쪽 벽 앞, 휴대폰에서는 셔터와 제목을 가리지 않게 앞마당에 선다 */
const BODY=1.25, HEAD=.92, MADE=4.05;                 // 눈덩이 반지름(m), 다 만들어지는 데 걸리는 시간(초)
const snowman={ph:'off',t:0,lean:0,lv:0,puff:[],again:false,taps:0,tapAt:-1e9,heap:0};
const manAt=()=>tall?{x:3.6,z:-1,down:6.6,k:1.32}:{x:18.1,z:-1,down:.15,k:1.12};   // down: 땅 선에서 앞마당 쪽으로 내려온 거리(m)
const manBox=()=>{const m=manAt(),s=S(m.z)*m.k;return{x:X(m.x,m.z),y:Y(0,m.z)+m.down*S(m.z),s};};
function manSet(ph){snowman.ph=ph;snowman.t=0;kick();}
function manSky(){if(!snowy()){snowman.ph='off';snowman.puff=[];return;}if(snowman.ph==='off'){snowman.heap=0;snowman.again=false;manSet(calm.matches?'stand':'wait');}}
const manHit=(px,py,m)=>{if(open>0||going||/off|wait/.test(snowman.ph)||snowman.ph==='make'&&snowman.t<1.2)return false; // 만들어지는 중에 눌러도 셔터가 열리지 않게 한다
 const b=manBox(),y=(b.y-py)/b.s,x=Math.abs(px-b.x)/b.s-m/b.s;return y>-.15&&y<4.4&&x<(y<2.2?1.32:1.05);};
function manTap(){
  const n=snowman,now=performance.now(); if(!/stand|hop/.test(n.ph)||n.ph==='hop'&&n.t<.3)return; n.taps=now-n.tapAt>12000?1:n.taps+1; n.tapAt=now;
  if(n.taps%2){manSet('hop');}else{manSet('fall');}
}
function manPuff(x,n,w){if(calm.matches)return;for(let i=0;i<n;i++){const d=n>1?i/(n-1)*2-1:0;snowman.puff.push({x:x+d*w,d:d||(Math.random()-.5),r:.13+.13*Math.random(),t:-.04*Math.random()});}}
function manPush(x,y,vx){ // 커서나 손가락이 스치면 기우뚱
  if(calm.matches||snowman.ph!=='stand')return; const b=manBox(),px=X(x,0),py=Y(y,0); if(manHit(px,py,0)){snowman.lv=clamp(snowman.lv+vx*.05*clamp((b.y-py)/b.s/3),-2.4,2.4);kick();}
}
function manStep(dt){
  const n=snowman; if(n.ph==='off')return false; const a=n.t; n.t+=dt; const hit=k=>a<k&&n.t>=k;
  if(n.puff.length)n.puff=n.puff.filter(p=>(p.t+=dt)<.6);
  if(n.ph==='wait'&&n.t>.7)manSet('make');
  if(n.ph==='make'){
    if(calm.matches)n.t=MADE;
    if(n.t<1.7&&Math.floor(a*9)!==Math.floor(n.t*9))manPuff(rollX(n.t)+.5,1,0);
    if(hit(2.94))manPuff(0,5,1.1); if(n.t>1.3)n.heap=Math.max(0,n.heap-dt*2.6);
    if(n.t>=MADE){n.heap=0;manSet('stand');}
  }
  if(n.ph==='hop'){if(hit(.56))manPuff(0,6,1.3);if(n.t>1.3)manSet('stand');}
  if(n.ph==='fall'){if(hit(.34))manPuff(0,9,1.7);n.heap=1;n.again=true;if(n.t>(calm.matches?2.2:1.9))manSet(calm.matches?'stand':'make');}
  if(n.lean||n.lv){n.lv+=(-90*n.lean-5.5*n.lv)*dt;n.lean=clamp(n.lean+n.lv*dt,-.2,.2);if(Math.abs(n.lean)<.002&&Math.abs(n.lv)<.02)n.lean=n.lv=0;}
  return n.ph!=='stand'||n.puff.length>0||!!n.lean;
}
// 눈덩이가 굴러오는 자리. 0이 눈사람 자리이고, 오른쪽 화면 끝에서 들어온다
const rollFrom=()=>{const b=manBox();return(W-b.x)/b.s+1.2;}, slow3=q=>1-(1-q)**2.2;
const rollX=t=>rollFrom()*(1-slow3(clamp(t/1.75))), headX=t=>lerp(rollFrom(),BODY+HEAD*.75,slow3(clamp((t-.75)/1.6)));
const ball=(r,seed)=>{const p=new Path2D();for(let i=0;i<=96;i++){const a=Math.PI*2*i/96,q=r*(1+.02*Math.sin(3*a+seed)+.01*Math.sin(5*a+seed*2.3));p[i?'lineTo':'moveTo'](q*Math.cos(a),q*Math.sin(a));}p.closePath();return p;};
const BIG=ball(1,.6),SMALL=ball(1,2.4);
const MP=o=>{for(const k in o)o[k]=new Path2D(o[k]);return o;};
const MAN=MP({ // 반지름 1인 머리 좌표, y는 아래로. 얼굴은 왼쪽(창고 쪽)을 본다
  dome:'M-.86 -.47C-.92 -1.02 -.52 -1.36 .02 -1.36C.56 -1.36 .93 -1.04 .88 -.5C.4 -.72 -.42 -.7 -.86 -.47z',
  band:'M-.36 -1.28C-.2 -1.35 -.06 -1.37 .12 -1.355C.02 -1.14 0 -.88 .03 -.655C-.12 -.655 -.27 -.64 -.4 -.615C-.42 -.86 -.42 -1.1 -.36 -1.28z',
  brim:'M-.9 -.47C-.5 -.7 -.2 -.7 .02 -.66C-.1 -.46 -.42 -.32 -.8 -.27C-1.06 -.24 -1.26 -.32 -1.24 -.42C-1.22 -.5 -1.06 -.46 -.9 -.47z',
  nose:'M-.36 -.02C-.7 .02 -1.0 .1 -1.2 .2C-.96 .27 -.62 .28 -.33 .2C-.25 .13 -.27 .02 -.36 -.02z',
  scarf:'M-.8 .62C-.5 .86 .42 .9 .8 .6C.92 .72 .93 .88 .84 .98C.4 1.24 -.46 1.22 -.86 .98C-.94 .86 -.9 .72 -.8 .62z',
  tail:'M.3 1.04C.44 1.3 .5 1.62 .48 1.94L.84 1.9C.88 1.56 .8 1.2 .64 .96z',
  nut:'M0 -.1L.087 -.05V.05L0 .1L-.087 .05V-.05z'});
function drawMan(){
  const n=snowman; if(n.ph==='off'||n.ph==='wait')return; const al=clamp((-cam.z-2)/7); if(al<=0)return;
  const {x,y,s}=manBox(),t=n.t,mk=n.ph==='make',fall=n.ph==='fall',hop=n.ph==='hop'&&!calm.matches,lw=clamp(s/17,1.1,2)/s,sm=calm.matches;
  const fs=(p,f,k=1)=>{if(f){g.fillStyle=f;g.fill(p);}if(k){g.strokeStyle=C.ink;g.lineWidth=k;g.stroke(p);}};
  const put=(p,px,py,r,a,sx,sy,f,k=1)=>{g.save();g.translate(px,py);g.scale(sx||1,sy||1);g.rotate(a||0);g.scale(r,r);fs(p,f,k*lw/r);g.restore();};
  const back=q=>{q=clamp(q)-1;return 1+2.7*q*q*q+1.7*q*q;}; // 살짝 넘쳤다가 돌아온다
  g.save();g.globalAlpha=al;g.translate(x,y);g.scale(s,s);g.lineJoin=g.lineCap='round';
  // 발밑 그림자
  const shade=(px,w)=>{g.fillStyle='#dfe6e8';g.beginPath();g.ellipse(px,.02,w,w*.13,0,0,7);g.fill();};
  // 무너진 눈 더미
  const heap=h=>{const w=1.75*Math.sqrt(h),p=new Path2D();shade(0,w*1.1);
    for(const [c,r] of[[-.8,.36],[-.44,.56],[.02,.74],[.46,.58],[.82,.38]]){p.moveTo(c*w+r*w*.62,-r*h*.55);p.ellipse(c*w,-r*h*.55,r*w*.62,r*h,0,0,Math.PI*2);}
    g.save();g.beginPath();g.rect(-4,-4,8,4.02);g.clip();fs(p,null,lw*2);fs(p,'#fff',0);g.restore();g.beginPath();g.moveTo(-w*1.0,0);g.lineTo(w*1.03,0);g.strokeStyle=C.ink;g.lineWidth=lw;g.stroke();};
  const bits=()=>{g.save();g.translate(-1.05,-.62);g.rotate(-.5);fs(MAN.nose,'#e39a5b',lw);g.restore();twig(1.15,-.45,-.75,1);};
  let hx=0,hy=0,ha=0,hq=1,capY=0,capA=0,face=1,arms=1,capOn=true,jump=0,sq=1,cap=null,bx=0,br=1,ba=0,up=0;
  if(mk){
    if(n.heap>.02){heap(n.heap);if(n.heap>.55)bits();}
    bx=rollX(t);br=lerp(.42,1,slow3(clamp(t/1.7)));ba=bx/(BODY*.8);
    face=back((t-3.12)/.3);arms=back((t-3.0)/.32);const c=clamp((t-3.3)/.4);capOn=t>3.3;capY=-(1-c*c)*3.2;capA=(1-c)*-.5;
    if(n.again){capOn=t>=3.7;const q=clamp((t-.55)/.45),k=clamp((t-3.25)/.45);cap=k<1?[lerp(lerp(.12,-2.15,q),0,k),lerp(lerp(-.62,-.3,q*q),-2.98,k)-1.1*4*q*(1-q)-1.5*4*k*(1-k),lerp(lerp(.3,-.28,q),0,k)]:null;}
    if(t>3.7)hq=1-.12*Math.sin(Math.PI*clamp((t-3.7)/.3));
  }
  if(hop){const q=clamp((t-.12)/.44);jump=.95*4*q*(1-q);sq=t<.12?1-.16*(t/.12):t<.56?1.05:1-.16*Math.sin(Math.PI*clamp((t-.56)/.26));const c=clamp((t-.16)/.72);capY=-1.25*4*c*(1-c);capA=.5*Math.sin(Math.PI*c);up=clamp(Math.min(t/.16,(1.1-t)/.25));}
  else if(n.ph==='hop'){up=1;capY=-.45;}
  if(fall){
    const q=clamp((t-.12)/.24),e=q*q,wob=sm||t>.2?0:.09*Math.sin(t*60);
    if(sm||q>=1)heap(1);
    else{g.translate(wob,0);shade(0,1.2+e*.7);put(BIG,0,-BODY*.94*(1-e*.55),BODY,0,1+e*.45,1-e*.6,'#fff');put(SMALL,0,-lerp(2.98,1.1,e),HEAD,0,1+e*.3,1-e*.4,'#fff');}
    const c=sm?1:clamp((t-.12)/.42),b=sm?0:clamp((t-.54)/.24);
    if(sm||q>=1)bits(); hat(.12,-lerp(2.98,.62,c*c)-.3*4*b*(1-b),lerp(0,.3,c));
    g.restore();puffs();return;
  }
  function hat(px,py,a){g.save();g.translate(px,py);g.rotate(a);g.scale(HEAD*1.04,HEAD*1.04);const k=lw/HEAD;fs(MAN.dome,C.sky,k);g.save();g.clip(MAN.dome);fs(MAN.band,C.blue,0);g.restore();fs(MAN.dome,null,k);fs(MAN.brim,C.wall,k);g.beginPath();g.arc(.04,-1.38,.06,0,7);g.fillStyle=C.ink;g.fill();g.restore();}
  function twig(px,py,a,k){if(k<=0)return;g.save();g.translate(px,py);g.rotate(a);g.scale(k,k);g.strokeStyle='#5b4734';g.lineWidth=lw*1.9;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(.5,-.08,1.02,.03);g.moveTo(.66,-.03);g.lineTo(.93,-.27);g.moveTo(.78,0);g.lineTo(1.0,.2);g.stroke();g.restore();}
  function puffs(){if(!n.puff.length)return;g.save();g.translate(x,y);g.scale(s,s);for(const p of n.puff){if(p.t<0)continue;const q=p.t/.6,e=1-(1-q)**3;g.globalAlpha=al*(1-q*q);g.beginPath();g.arc(p.x+p.d*e*.8,-p.r-e*.45,p.r*(.7+e),0,7);g.fillStyle='#fff';g.fill();g.strokeStyle=C.ink;g.lineWidth=lw*.8;g.stroke();}g.restore();g.globalAlpha=1;}
  // 몸통
  shade(bx,BODY*br*(1.02-.25*clamp(jump)));
  g.save();g.translate(bx,-jump);g.rotate(n.lean*.45);g.scale(1/Math.sqrt(sq),sq);
  const standing=!mk||t>2.94; if(standing){twig(1.0,-1.62,lerp(-.42,-1.05,up),arms);g.save();g.scale(-1,1);twig(1.0,-1.62,lerp(-.3,-.95,up),arms);g.restore();}
  put(BIG,0,-BODY*.94*br,BODY*br,ba,1,1,'#fff');
  g.strokeStyle='#b9c9cf';g.lineWidth=lw*.9;
  if(mk&&t<1.75){g.save();g.translate(0,-BODY*.94*br);g.rotate(ba);g.scale(BODY*br,BODY*br);g.lineWidth=lw/BODY/br;g.beginPath();g.arc(.05,.02,.62,.3,2.3);g.moveTo(-.18,-.34);g.arc(0,-.1,.3,4.1,5.9);g.stroke();g.restore();}
  else{g.beginPath();g.arc(0,-BODY*.94,BODY*.84,.35,1.25);g.stroke();}
  if(standing)for(const q of[-.92,-1.42]){g.save();g.translate(-.3,q);g.scale(1.25*Math.max(0,face),1.25*Math.max(0,face));fs(MAN.nut,C.soft,lw*.7);g.beginPath();g.arc(0,0,.035,0,7);g.fillStyle=C.ink;g.fill();g.restore();}
  g.restore();
  // 머리
  if(mk&&t<.75){if(cap)hat(...cap);g.restore();puffs();return;}
  if(mk&&t<2.94){const q=clamp((t-2.45)/.49);hx=lerp(headX(t),0,q);hy=lerp(HEAD*.96,2.98,q)+1.15*4*q*(1-q);ha=headX(t)/HEAD*(1-q);if(q<.05)shade(hx,HEAD*.95);hq=1;}
  else{hy=2.98*sq;ha=0;}
  const hr=mk?lerp(.5,1,slow3(clamp((t-.75)/1.5))):1; if(mk&&t<2.45)hy*=hr;
  g.save();g.rotate(n.lean*.45);g.translate(hx,-hy-jump);g.rotate(n.lean*1.3);g.scale(1/Math.sqrt(hq),hq);
  put(SMALL,0,0,HEAD*hr,ha,1,1,'#fff');
  if(mk&&t<2.94){g.save();g.rotate(ha);g.scale(HEAD*hr,HEAD*hr);g.strokeStyle='#b9c9cf';g.lineWidth=lw/HEAD/hr;g.beginPath();g.arc(0,0,.6,.4,2.1);g.moveTo(-.1,-.4);g.arc(.1,-.14,.32,4.1,5.7);g.stroke();g.restore();}
  if(standing&&face>0){
    g.save();g.scale(HEAD,HEAD);const k=lw/HEAD;
    fs(MAN.tail,C.blue,k);fs(MAN.scarf,C.blue,k);
    g.save();g.translate(-.3,.1);g.scale(face,face);g.translate(.3,-.1);
    g.fillStyle=g.strokeStyle=C.ink;
    if(up>.2){g.lineWidth=k*1.7;for(const e of[-.6,.1]){g.beginPath();g.arc(e,-.12,.1,3.4,6.0);g.stroke();}}else for(const e of[-.6,.1]){g.beginPath();g.ellipse(e,-.16,.072,.095,0,0,7);g.fill();}
    g.lineWidth=k*1.5;g.beginPath();g.arc(-.2,.2,.32,.5,1.95);g.stroke();
    g.fillStyle='#f3bcae';g.beginPath();g.ellipse(.34,.12,.13,.08,0,0,7);g.fill();
    fs(MAN.nose,'#e39a5b',k);g.beginPath();g.moveTo(-.62,.06);g.lineTo(-.64,.13);g.moveTo(-.84,.2);g.lineTo(-.85,.14);g.lineWidth=k*.7;g.stroke();
    g.restore();g.restore();
  }
  if(capOn)hat(0,capY,capA);
  g.restore();if(cap)hat(...cap);g.restore();puffs();
}

// 커서나 손가락이 지나간 자리: 겨울에는 눈, 가을에는 낙엽
let brush=null;
function brushTo(e){
  if(cam.z>-20||going){brush=null;return;} const s=S(0),x=cam.x+(e.clientX-W/2)/s,y=cam.y-(e.clientY-cam.hy)/s,t=performance.now(),b=brush; brush={x,y,t};
  if(!b||t-b.t>140)return; const dt=(t-b.t)/1000;
  if(snowy()){sweep(b.x,b.y,x,y,dt);manPush(x,y,(x-b.x)/Math.max(dt,.012));}
  if(sky.season==='autumn'&&y<2.1){const v=clamp((x-b.x)/Math.max(dt,.012)*.2,-6,6);for(const l of leaves)if(!l.vx&&!l.vy&&Math.hypot(l.x-x,l.y-y)<.75){l.vx=v+(Math.random()-.5)*2;l.vy=1.8+2.6*Math.random();l.va=(Math.random()-.5)*12;kick();}}
}

function umbrella(){ // 비 오는 날 자는 강아지에게
  if(sky.weather!=='rain'||dog.mode==='walk'||dog.z>0)return; const s=S(dog.z),x=X(dog.x+(tall?.1:-.15),dog.z),y=Y(0,dog.z),R1=(tall?1.85:2.5)*s,t=y-(tall?4.5:4.1)*s;
  g.lineJoin=g.lineCap='round';g.strokeStyle=C.ink;g.lineWidth=clamp(s/14,1.2,2.5);g.beginPath();g.moveTo(x,t-R1*.62);g.lineTo(x,y);g.stroke();
  g.beginPath();g.moveTo(x-R1,t);g.bezierCurveTo(x-R1*.9,t-R1*.75,x+R1*.9,t-R1*.75,x+R1,t);for(let i=3;i>=0;i--){const u=x-R1+R1*2*(i/4),v=u+R1*.5;g.quadraticCurveTo((u+v)/2,t-R1*.16,u,t);}g.closePath();g.fillStyle=C.sky;g.fill();g.lineWidth=1.25;g.stroke();
  g.beginPath();for(const q of[-.5,0,.5]){g.moveTo(x,t-R1*.555);g.quadraticCurveTo(x+R1*q*.8,t-R1*.45,x+R1*q,t);}g.lineWidth=.9;g.stroke();
}
function air(){ // 화면 앞을 지나는 것들
  const al=1-smooth(clamp(walk*1.7)); if(al<=0)return; const few=calm.matches?.5:1,gy=Y(0,0);
  if(sky.season==='spring'){
    const n=Math.round(clamp(W*H/17000,26,90)*few);
    for(let i=0;i<n;i++){const v=.045+.05*rnd(i+9),p=(rnd(i)+fxT*v)%1,sz=(.7+.8*rnd(i+3))*(tall?.9:1.1),x=((rnd(i+20)*1.3-.15+p*.16)*W+Math.sin(fxT*(.7+rnd(i))+i)*26),y=p*(gy+14)-10,q=fxT*(1+rnd(i+6)*1.5)+i;
      g.save();g.translate(x,y);g.rotate(q*.7);g.scale(sz,sz*(.45+.55*Math.abs(Math.cos(q))));g.globalAlpha=al*clamp((1-p)*14);g.fillStyle='#f9d3dc';g.fill(PETAL);g.strokeStyle='#d68aa0';g.lineWidth=.8;g.stroke(PETAL);g.restore();}
    for(let i=0;i<(tall?26:64);i++){const x=rnd(i+300)*W,y=gy+3+rnd(i+340)**2*(H-gy)*.5;g.save();g.translate(x,y);g.rotate(rnd(i+380)*6);g.scale(.95,.5);g.globalAlpha=al;g.fillStyle='#f9d3dc';g.fill(PETAL);g.strokeStyle='#d68aa0';g.lineWidth=.8;g.stroke(PETAL);g.restore();}
  }
  if(sky.weather==='rain'){
    const n=Math.round(clamp(W/8,60,220)*sky.power*few); g.lineCap='round';g.strokeStyle='#6f98aa';
    for(const L of[0,1]){g.beginPath();for(let i=L;i<n;i+=2){const v=1.25+.7*rnd(i+5),p=(rnd(i)+fxT*v)%1,l=L?24:15,x=(rnd(i+70)*1.15-.02)*W-p*H*.1,y=p*(gy+30+rnd(i+31)*(H-gy)*.7)-l;g.moveTo(x,y);g.lineTo(x-l*.1,y+l);}g.lineWidth=L?1.5:1;g.globalAlpha=al*(L?.75:.5);g.stroke();}
    g.lineWidth=1;for(let i=0;i<n*.4;i++){const q=(rnd(i+800)+fxT*1.7)%1,c=Math.floor(rnd(i+800)+fxT*1.7),x=rnd(i*7+c*13)*W,y=gy+5+rnd(i*3+c*5)*(H-gy)*.72;g.globalAlpha=al*(1-q)*.8;g.beginPath();g.ellipse(x,y,2+8*q,(2+8*q)*.3,0,0,7);g.stroke();}
  }
  if(sky.weather==='snow'){
    const n=Math.round(clamp(W*H/6500,60,240)*sky.power*few); g.fillStyle='#fff';g.strokeStyle='#86a3b1';g.lineWidth=1;
    for(let i=0;i<n;i++){const v=.05+.07*rnd(i+5),p=(rnd(i)+fxT*v)%1,rr=(1.7+3.3*rnd(i+8)**2)*(tall?.9:1.1),x=(rnd(i+50)*1.1-.05)*W+Math.sin(fxT*(.5+rnd(i+2))+i)*18,y=p*(gy+rnd(i+31)*(H-gy)*.6+10)-8;g.globalAlpha=al*clamp((1-p)*12);g.beginPath();g.arc(x,y,rr,0,7);g.fill();g.stroke();}
  }
  g.globalAlpha=1;
}
function setSky(o){Object.assign(sky,o);resetSnow();manSky();if(sky.season==='autumn')rake();C.air=sky.weather==='rain'?'#e4e9eb':sky.weather==='snow'?'#e6ecef':C.bg;kick();}
const asked=new URLSearchParams(location.search), pick1=(k,l)=>l.includes(asked.get(k))?asked.get(k):'';
const wx0=pick1('weather',['clear','rain','snow']);
const readCode=c=>({weather:/snow|sleet/.test(c)?'snow':/rain|thunder/.test(c)?'rain':'clear',power:/^light/.test(c)?.55:/^heavy/.test(c)?1.6:1});
function weather(){
  if(wx0)return; const KEY='rubi-weather',now=Date.now(); let box=null; try{box=JSON.parse(localStorage.getItem(KEY));}catch(e){}
  const use=b=>{if(!b||!b.list)return;let c='';for(const [t,k] of b.list)if(t<=now)c=k;if(c)setSky(readCode(c));};
  if(box&&now-box.at<108e5&&now>=box.at){use(box);return;}
  if(!window.fetch)return;
  fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=37.50&lon=127.01').then(r=>r.ok?r.json():Promise.reject()).then(j=>{
    const list=j.properties.timeseries.slice(0,14).filter(e=>e.data.next_1_hours).map(e=>[Date.parse(e.time),e.data.next_1_hours.summary.symbol_code]); box={at:now,list};
    try{localStorage.setItem(KEY,JSON.stringify(box));}catch(e){} use(box);
  }).catch(()=>use(box));
}

/* ---------- 그리기 ---------- */
function draw(){
  cam=camAt(); scene(); placeBark();
  if(quest&&(quest.ph==='in'||quest.ph==='play'||quest.ph==='out'&&quest.t<.55)){const e=quest.ph==='in'?1-clamp((quest.t-.3)/.55):quest.ph==='play'?0:clamp(quest.t/.55);const ix=X(0,QB.z),iy=Y(QB.h*.8,QB.z),ir=Math.hypot(W,H)*e*e;g.beginPath();g.rect(0,0,W,H);g.moveTo(ix+ir,iy);g.arc(ix,iy,ir,0,Math.PI*2,true);g.fillStyle=C.ink;g.fill();}
  if(fade){g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=clamp(1-fade.t/.45);g.drawImage(old,0,0,cv.width,cv.height);g.restore();}
}
function scene(){
  const outside=cam.z<-.35; g.fillStyle=outside&&C.air||C.bg; g.fillRect(0,0,W,H); g.lineJoin='round';
  const  hole=(x,w,h,f)=>{g.save();if(outside){g.beginPath();g.rect(X(x,0),Y(h,0),w*S(0),h*S(0));g.clip();}f();g.restore();};
  if(outside?(place==='main'&&open>0)||peek>.001:place==='main')hole(-D.w/2,D.w,D.h,()=>{
    roomView(); if(place==='main')footmark();
    const q=pos.map((p,i)=>[p[1],()=>{const al=(aimDrop?1-near:i===lastSel?1:1-.9*near)*(1-dive);if(al<.02)return;g.globalAlpha=al;pallet(i);g.globalAlpha=1;}]);
    for(const d of drops)q.push([d.z,()=>{g.globalAlpha=(d.gone?clamp(1-d.gone/.4):1)*(d===aimDrop||d.t<d.land?1:1-.9*near)*(1-dive);if(g.globalAlpha>.02)drawDrop(d);g.globalAlpha=1;}]);
    if(place==='main')q.push([QB.z,()=>{if(near<.98||!aimDrop)drawMystery();}]);
    if(dog.z>0&&place==='main'&&!boxed())q.push([dog.z,drawDog]); q.sort((a,b)=>b[0]-a[0]).forEach(o=>o[1]());
  });
  if(outside||place==='notice')hole(ndx(),ND.w,ND.h,()=>{if(leafAngle()>.001||!outside)noticeRoom();if(outside)leaf();});
  if(outside){
    facade(); shutter();
    const y=Y(0,0); g.beginPath(); g.moveTo(0,y); g.lineTo(W,y); g.strokeStyle=C.ink; g.lineWidth=1.25; g.stroke();
    snowPiles(); if(sky.season==='autumn')drawLeaves(); umbrella(); if(dog.z<=0)drawDog(); drawMan(); air();
  }
  // HTML 위치 맞춤
  if(!door.hidden){const s=S(0);Object.assign(door.style,{left:X(-D.w/2,0)+'px',top:Y(D.h,0)+'px',width:D.w*s+'px',height:D.h*s+'px'});
    Object.assign(ndoor.style,{left:X(ndx()-.4,0)+'px',top:Y(ND.h+2,0)+'px',width:(ND.w+.8)*s+'px',height:(ND.h+2)*s+'px'});}
  if(place==='notice'&&walk>.9){const b=boardBox(),e=.07,x=X(b.x1+e,NR.z),y=Y(b.y2-e,NR.z);Object.assign(notes.style,{left:x+'px',top:y+'px',width:X(b.x2-e,NR.z)-x+'px',height:Y(b.y1+e,NR.z)-y+'px'});}
  if(place==='main'&&walk>.9&&near<.5&&!quest){const zf=QB.z-QB.d/2,s=S(zf);Object.assign(mystery.style,{left:X(-QB.w/2-.2,zf)+'px',top:Y(QB.h+.45,zf)+'px',width:(QB.w+.4)*s+'px',height:(QB.h+.5)*s+'px'});}
  if(place==='main'&&walk>.9&&near<.5)lis.forEach((li,i)=>{const [x,z]=pos[i],zf=z-PAL.d/2-.2,s=S(zf),b=li.firstElementChild,top=Y(items[i].img?2.3:1.75,z),bot=Y(0,zf);
    li.style.transform=`translate(${X(x,zf)}px,${top}px)`;const small=W<=600||H<=500;b.style.width=PAL.w*s+'px';b.style.height=small?'auto':bot-top+44+'px';b.style.paddingTop=small?bot-top+2+'px':'';
    const t=b.querySelector('b').style,solo=tall&&i===4&&items.length<6;if(small&&solo){b.style.minWidth=b.style.width;b.style.width='max-content';}else b.style.minWidth='';t.maxWidth=small?(solo?.8*W:(i<2?1.85:2.25)*s)+'px':'';li.style.zIndex=100-Math.round(z);});
}

/* ---------- 움직임 ---------- */
let fade=null;const old=document.createElement('canvas');
function snapshot(){old.width=cv.width;old.height=cv.height;if(cv.width)old.getContext('2d').drawImage(cv,0,0);fade={t:0};}
let dirty=true;
function kick(){dirty=true;if(!raf){last=performance.now();raf=requestAnimationFrame(tick);}}
function tick(t){
  if(quest&&quest.ph==='play'){raf=0;last=t;return;} // 게임이 도는 동안 창고는 쉰다
  const dt=Math.max(0,Math.min(.12,(t-last)/1000)); pace(t-last); last=t; let busy=false;
  const ease=(v,to,k)=>{const n=v+(to-v)*(1-Math.exp(-k*dt));if(Math.abs(to-n)<.0008)return to;busy=true;return n;};
  if(going){going.t+=dt;const q=going.t;
    if(going.calm){
      if(going.dir>0){open=Math.max(going.o,smooth(clamp(q/1.9)));if(q>=2.3){snapshot();open=walk=1;[dog.x,dog.z]=home();dog.to=[];dog.done=null;dog.puff=[];dog.mode='sit';dog.t=0;dog.dir=place==='notice'?-1:1;going=null;}}
      else{open=1-smooth(clamp((q-.7)/1.8));if(q>=2.5)going=null;}
    }else if(place==='notice'){
      if(going.dir>0){open=Math.max(going.o,smooth(clamp((q-.15)/1.2)));walk=Math.max(going.w,smooth(clamp((q-1.5)/2.7)));if(q>=4.2)going=null;}
      else{walk=Math.min(going.w,1-smooth(clamp(q/2.2)));open=Math.min(going.o,1-smooth(clamp((q-2)/1)));if(q>=3)going=null;}
    }else if(going.dir>0){open=Math.max(going.o,smooth(clamp(q/2.6)));walk=Math.max(going.w,smooth(clamp((q-1.25)/2.9)));if(q>=4.15)going=null;}
    else{walk=Math.min(going.w,1-smooth(clamp(q/2.3)));open=Math.min(going.o,1-smooth(clamp((q-1.5)/2)));if(q>=3.5)going=null;}
    busy=true; if(!going)settle();}
  peek=ease(peek,peekTo,7); ajar=ease(ajar,ajarTo,8); mx=ease(mx,mxTo,4); near=calm.matches?(sel>=0?1:0):ease(near,sel>=0?1:0,5.5);
  if(fade&&(fade.t+=dt)>.45)fade=null; if(fade)busy=true;
  fxT+=dt*(calm.matches?.5:1); if(crateStep(dt))busy=true; if(questStep(dt))busy=true; if(snowStep(dt))busy=true; if(manStep(dt))busy=true; if(leafStep(dt)||(drifting()&&walk<.6))busy=true;
  let live=false;
  {const a=dogKey();dogStep(dt);const b=dogKey();live=true;if(dog.mode==='walk'||dog.mode==='leap'||dog.mode==='wake'||a!==b||Math.abs(dog.flip)<1||dog.mark||dog.bark||dog.puff.length)busy=true;}
  if(busy||dirty)draw(); dirty=busy; raf=0; if(busy||live)raf=requestAnimationFrame(tick);
}
function settle(){const inside=open===1;if(open===0){for(const d of drops)d.c.out=false;drops=[];aimDrop=null;opened=false;hintIn=2.2;rv++;}const nt=place==='notice';body.classList.toggle('in',inside&&!nt);body.classList.toggle('board',inside&&nt);body.classList.toggle('shut',open===0);door.hidden=ndoor.hidden=inside;if(inside&&focusIn){(nt?closeBtn:lis[0].firstElementChild).focus({preventScroll:true});focusIn=false;}if(!inside&&focusOut){(nt?ndoor:door).focus({preventScroll:true});focusOut=false;}}
let focusIn=false,focusOut=false;
// 초점 이동은 키보드로 쓰는 중일 때만. 마우스, 터치에서는 테두리가 보이지 않게 한다
let keys=false;
addEventListener('pointerdown',()=>{keys=false;},true);
addEventListener('keydown',e=>{if(['Tab','Enter',' '].includes(e.key))keys=true;},true);
function go(dir,now,where){
  dropBox();
  peekTo=ajarTo=0; if(dir>0){place=where||'main';closeBtn.textContent=place==='notice'?'밖으로 나가기':'셔터 내리기';} clearTimeout(nudge); pick(-1);
  if(now){dog.to=[];if(dir>0){[dog.x,dog.z]=home();dog.dir=place==='notice'?-1:1;dog.mode='sit';dog.t=0;}else toBed();
    open=walk=dir>0?1:0;peek=0;near=0;going=null;settle();kick();return;}
  if(dir<0)body.classList.remove('in','board'); else{door.hidden=ndoor.hidden=true;body.classList.remove('shut');}
  going={dir,t:0,o:open,w:walk,calm:calm.matches}; if(dir>0&&place==='main'&&beds[1])shake(beds[1],6); if(dir<0)resetSnow(true);
  // 강아지: 문 옆에서 자다가 깨어나 함께 들어가고, 닫을 때는 먼저 나와 다시 잔다
  const nt=place==='notice',ex=nt?ncx():0,[hx,hz]=home(),enter=()=>dogTo([[ex,Math.min(-1,dog.z)*.4]],Math.max(2.4,Math.hypot(dog.x-ex,dog.z+.5)/(nt?1.3:1)),0,()=>dogTo([[ex,.5],[hx,hz]],Math.hypot(hx-ex,hz)/(nt?1.5:2)+.4,nt?-1:1));
  if(dir>0){if(dog.mode==='walk')enter();else{dog.mode='wake';dog.t=0;dog.done=enter;}}
  else if(going.calm){snapshot();walk=0;open=1;near=0;dog.x=ex;dog.z=-1.2;dog.puff=[];dogTo([bed()],6.5,1);}
  else dogTo([...route(dog.x,dog.z,ex,1.2),[ex,-1.2]],Math.max(4,(Math.hypot(dog.x-ex,dog.z)+2)/1.5),0,()=>dogTo([bed()],nt?11:6.5,1));
  kick();
}
// i: 팔레트 번호, 떨어진 할인 상자, 닫을 때는 -1
// 팔레트에 딸린 상품 목록을 설명 칸으로 옮겨 담는다
const goods=card.querySelector('.goods');
function fill(li){
  const has=li?[...li.querySelectorAll('.more .list,.more .asof')]:[]; goods.replaceChildren(...has.map(n=>n.cloneNode(true))); goods.hidden=!has.length; card.classList.toggle('many',!!has.length); card.classList.toggle('sorted',has.length>0&&!!li.querySelector('[data-k]'));
  const l=goods.querySelector('.list'); if(!l)return; l.scrollTop=l.scrollLeft=0;
  const rows=[...l.children],n=new Map(); rows.forEach(r=>{const k=r.dataset.k;if(k)n.set(k,(n.get(k)||0)+1);}); if(!n.size)return;
  // 브랜드 버튼. "그 외"는 맨 뒤에 둔다
  const rest=n.get('그 외'); if(rest){n.delete('그 외');n.set('그 외',rest);}
  const bar=document.createElement('div'); bar.className='kinds';bar.setAttribute('role','group');bar.setAttribute('aria-label','브랜드별로 보기');
  for(const [k,c] of[['전체',rows.length],...n]){const b=document.createElement('button');b.type='button';b.append(k+' ');const i=document.createElement('i');i.textContent=c;b.append(i);b.setAttribute('aria-pressed',k==='전체');
    b.onclick=()=>{for(const o of bar.children)o.setAttribute('aria-pressed',o===b);rows.forEach(r=>{r.hidden=k!=='전체'&&r.dataset.k!==k;});l.scrollTop=l.scrollLeft=0;bar.scrollTo({left:b.offsetLeft-(bar.clientWidth-b.offsetWidth)/2,behavior:calm.matches?'auto':'smooth'});};bar.append(b);}
  goods.prepend(bar);
}
function pick(i){
  const prev=sel,d=typeof i==='object'?i:null,inside=body.classList.contains('in'),n=items.length; sel=d?n:i;
  if(sel>=0){
    if(d){aimDrop=d;goTo(d.x-d.c.sd*(tall?1.2:1.85),d.z-(tall?.8:.5),d.c.sd);dog.band=false;}else{aimDrop=null;goToItem(i);lastSel=i;}
    const it=d?d.it:items[i],q=x=>card.querySelector(x),off=it.channel==='offline',a=q('.acts a'),p=q('.price'),t=q('.tag');
    q('.n').textContent=it.note||'';q('h2').textContent=it.name;q('.d').textContent=it.desc||'';
    p.textContent=it.price||'';p.hidden=!it.price;fill(d?null:lis[i]);if(d&&it.before){const o=document.createElement('s');o.textContent=it.before;p.prepend(o,' ');}
    t.textContent=d?(it.rate?it.rate+' 할인'+(off?', 오프라인 전용':''):'오프라인 전용 할인'):'오프라인 전용';t.hidden=!d&&!off;q('.shop').hidden=!off;card.classList.toggle('off',off);
    a.href=off?data.shop.url:it.url||data.store;a.textContent=off?'매장 안내 보기':'스마트스토어에서 보기';seeCard();}
  else if(prev===n&&tall&&place==='main'&&inside){aimDrop.gone=.001;goTo(...home(),1);} // 휴대폰에서는 자리가 좁아 상자를 다시 선반에 올린다
  else if(prev>=0&&prev<n&&tall&&place==='main'&&inside){const [x,z]=pos[prev],m=Math.abs(x)>.5;goTo(m?0:x+1.75,z-PAL.d/2-(m?.95:.62),x>0?1:-1);} // 이름표 앞을 비켜 준다
  body.classList.toggle('near',sel>=0); if(calm.matches&&(sel>=0||prev>=0))snapshot();
  if(!keys){if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();}
  else if(sel>=0)setTimeout(()=>card.querySelector('.back').focus({preventScroll:true}),60);else if(prev>=0&&inside)setTimeout(()=>(prev<n?lis[prev].firstElementChild:dealBtn).focus({preventScroll:true}),260);
  kick();
}
let q0=2,slow=0;
function pace(ms){if(!going&&!quest&&dog.mode!=='walk'&&!(drifting()&&walk<.6)){slow=0;return;}slow=ms>42&&ms<1000?slow+1:Math.max(0,slow-1);if(slow>7&&q0>.75){q0=q0>1&&(devicePixelRatio||1)>1?1:.75;slow=0;size();}}
function size(){if(quest&&quest.ph==='play')return;const r=Math.min(devicePixelRatio||1,q0);W=innerWidth;H=innerHeight;const vv=window.visualViewport;V=(vv&&vv.scale<1.02?Math.min(H,vv.height):H)-(parseFloat(getComputedStyle(root).getPropertyValue('--sb'))||0);const was=tall;tall=W<H;if(!RK||was!==tall){if(sel>=items.length)pick(-1);stock();}ND.w=tall?3.1:3.6;if(dog.z<0&&dog.mode!=='walk')dog.x=bed()[0];cv.width=W*r;cv.height=H*r;g.setTransform(r,0,0,r,0,0);pos=spots();seeCard();if(beds.length||snowKey)resetSnow();kick();}

const mark=u=>{try{history.pushState(null,'',u);}catch(e){}};
const enterGarage=()=>{if(going||open>0)return;focusIn=keys;if(location.hash!=='#open')mark('#open');go(1);};
const enterNotice=()=>{if(going||open>0)return;focusIn=keys;if(location.hash!=='#notice')mark('#notice');go(1,false,'notice');};
door.addEventListener('click',enterGarage); ndoor.addEventListener('click',enterNotice);
ndoor.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){ajarTo=.3;kick();}});
ndoor.addEventListener('pointerleave',()=>{ajarTo=0;kick();});
door.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){peekTo=.55;kick();}});
door.addEventListener('pointerleave',()=>{peekTo=0;kick();});
closeBtn.addEventListener('click',()=>{focusOut=keys;mark(location.pathname+location.search);go(-1);});
card.querySelector('.back').addEventListener('click',()=>pick(-1));
// 바닥을 누르면 강아지가 그 자리로
cv.addEventListener('click',e=>{if(!going&&open===0){enterGarage();return;}   // 닫혀 있을 때는 벽, 강아지 어디를 눌러도 열린다
  if(open<1||going||quest)return;
  if(place==='notice'){const s=Math.max(8,(e.clientY-cam.hy)/cam.y),z=clamp(cam.z+cam.f/s,3.2,tall?4.3:5.4),w=tall?1.6:4.2,x=clamp(cam.x+(e.clientX-W/2)/S(z),ncx()-w,ncx()+w);goTo(x,z);dog.mark={x,z,t:0};kick();return;}
  if(near>.5)return;
  {const touch=e.pointerType&&e.pointerType!=='mouse',d=dropAt(e.clientX,e.clientY);if(d){pick(d);return;}const c=crateAt(e.clientX,e.clientY,touch?20:0);if(c){openCrate(c);return;}}
  const s=Math.max(8,(e.clientY-cam.hy)/cam.y),z=clamp(cam.z+cam.f/s,2,R.d-6),k=S(z),x=clamp(cam.x+(e.clientX-W/2)/k,tall?-3.1:-9.6,tall?3.1:9.6);goTo(x,z);const q=dog.to.length?dog.to[dog.to.length-1]:[x,z];dog.mark={x:q[0],z:q[1],t:0};kick();});
mystery.addEventListener('click',enterBox); mystery.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!quest){qhop=.5;kick();}});
lis.forEach((li,i)=>{const b=li.firstElementChild;b.addEventListener('click',()=>{if(!quest)pick(i);});
  for(const n of['pointerenter','focus'])b.addEventListener(n,()=>{hot=i;kick();});for(const n of['pointerleave','blur'])b.addEventListener(n,()=>{if(hot===i)hot=-1;kick();});});
addEventListener('keydown',e=>{if(e.key!=='Escape'||quest)return;if(sel>=0)pick(-1);else if(open===1)closeBtn.click();});
addEventListener('pointermove',brushTo);
cv.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||quest)return;const c=open===1&&!going&&place==='main'&&near<.02&&!drops.some(d=>d.t<d.land)?crateAt(e.clientX,e.clientY):null,p=c||(open===1&&(near<.02&&dropAt(e.clientX,e.clientY)||dogHit(e.clientX,e.clientY,0)));cv.style.cursor=p||manHit(e.clientX,e.clientY,0)?'pointer':'';if(c!==hotC){hotC=c;rv++;kick();}});
cv.addEventListener('pointerleave',()=>{if(hotC){hotC=null;rv++;kick();}});
// 키보드와 화면 낭독기: 아무 상자나 하나 연다
dealBtn.addEventListener('click',()=>{const v=crates.filter(c=>{const x=X(c.sd*RK.x,nz(c.z0));return !c.out&&x>0&&x<W&&c.z0>cam.z+4;});if(v.length&&!quest)openCrate(v[Math.floor(Math.random()*v.length)]);});
addEventListener('pointerup',()=>{brush=null;});
// 눈을 쓸다가 손을 떼는 것은 누른 것으로 치지 않는다
let press=null;
addEventListener('pointerdown',e=>{press={x:e.clientX,y:e.clientY};},true);
addEventListener('click',e=>{if(press&&e.detail&&open===0&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>14){e.stopPropagation();e.preventDefault();}},true);
// 눈사람을 누르면 셔터 대신 눈사람이 움직인다
addEventListener('click',e=>{const t=e.target;if(e.defaultPrevented||!e.detail||quest||!(t===cv||t===door||t===ndoor)||!manHit(e.clientX,e.clientY,e.pointerType&&e.pointerType!=='mouse'?8:0))return;e.stopPropagation();e.preventDefault();manTap();},true);
// 강아지를 바로 누르면 짖는다. 앞에 놓인 제품이나 상자가 가리고 있으면 그쪽이 먼저다
addEventListener('click',e=>{
  const t=e.target,li=t.closest&&t.closest('#goods>li'); if(e.defaultPrevented||!e.detail||quest||!(t===cv||t===door||t===ndoor||t===mystery||li))return;
  if(!dogHit(e.clientX,e.clientY,e.pointerType&&e.pointerType!=='mouse'?5:0))return;
  if(li){const p=pos[lis.indexOf(li)];if(p&&p[1]-PAL.d/2<dog.z-.05)return;} if(open===1&&place==='main'){const d=dropAt(e.clientX,e.clientY);if(d&&d.z<dog.z)return;}
  e.stopPropagation();e.preventDefault();bark();
},true);
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&!calm.matches){mxTo=e.clientX/W*2-1;kick();}});
addEventListener('popstate',()=>{if(quest&&quest.ph==='play'&&location.hash==='#open'){const k=quest.game;setTimeout(()=>k.close(),60);return;} if(location.hash==='#game'&&open===1&&place==='main'){enterBox();return;}
  const w={'#open':'main','#notice':'notice'}[location.hash];if(!w){if(open>0)go(-1);return;}if(open>0&&place!==w)go(-1,true);if(open<1||place!==w)go(1,false,w);});
addEventListener('resize',size); if(window.visualViewport)visualViewport.addEventListener('resize',()=>{if(visualViewport.scale<1.02)size();});
// 가만히 있으면 셔터가 한 번 살짝 들립니다
let nudge=calm.matches?0:setTimeout(()=>{if(open===0&&!going){peekTo=.5;kick();if(beds[1])shake(beds[1],3);setTimeout(()=>{if(!door.matches(':hover'))peekTo=0;kick();},520);}},2600);
size(); cam=camAt();
setSky({season:pick1('season',['spring','summer','autumn','winter'])||seasonNow(),weather:wx0||'clear'}); weather(); setInterval(weather,18e5);
window.rubiSky=setSky;
toBed();
if(location.hash==='#game')try{history.replaceState(null,'','#open');}catch(e){} if(/^#(open|game)$/.test(location.hash))go(1,true); if(location.hash==='#notice')go(1,true,'notice');
const fonts=()=>{if(!document.fonts||!document.fonts.load)return;['800 40px "Pretendard Variable"','600 20px "Pretendard Variable"','700 20px "Pretendard Variable"'].forEach(f=>document.fonts.load(f,'rubi garage Week 0123456789 오프라인 전용 notice z').then(()=>{rv++;kick();},()=>{}));};
fonts(); const css=document.getElementById('font'); if(css)css.addEventListener('load',fonts);
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',()=>{rv++;kick();});
window.rubiReady=true; root.className='js';
})();
