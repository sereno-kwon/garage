/* 물음표 상자 속 코인 달리기. 도도가 저절로 달리고, 누르면 뛴다. 제한시간 동안 모은 코인으로 할인율이 정해진다(data/game.json).
   단위는 미터, x 앞쪽 / y 위. assets/scene.js가 상자를 누를 때만 불러온다 */
window.RubiGame=function(o){
'use strict';
const C=o.C,cfg=o.cfg,GOLD='#f3c653',GOLDD='#b98222',INK=C.ink;
const el=document.createElement('section'); el.id='game'; el.setAttribute('aria-label','도도의 코인 달리기');
el.innerHTML=`<canvas aria-hidden="true"></canvas>
<div class="hud"><p class="time"><b>${cfg.seconds}</b><span>초</span></p><div class="got"><p><i></i><b>0</b></p><u><s></s></u><p class="off">할인 <b>0%</b></p></div><button type="button" class="quit">그만하기</button></div>
<p class="hint">누르면 점프, 길게 누르면 더 높이</p><p class="last" aria-hidden="true"></p>
<div class="end" role="dialog" aria-label="결과" hidden><p class="n"></p><h2></h2><p class="d"></p><p class="code" hidden></p><p class="best"></p><div class="acts"><a hidden>쿠폰 받으러 가기</a><button type="button" class="again">한 번 더</button><button type="button" class="out">창고로 돌아가기</button></div></div>`;
document.body.append(el);
const q=s=>el.querySelector(s),cv=q('canvas'),g=cv.getContext('2d'),ui={time:q('.time b'),coin:q('.got b'),got:q('.got'),bar:q('.got s'),off:q('.off b'),hint:q('.hint'),last:q('.last'),end:q('.end')};
const lerp=(a,b,t)=>a+(b-a)*t,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),rnd=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a);
let W=0,H=0,u=1,base=0,dpr=0,raf=0,last=0,acc=0,slow=0,art=[];

/* ---------- 길 만들기 ---------- */
let pts,coins,things,plats,cx,cy,prev,hold;
const add=(dx,dy,ramp)=>{cx+=dx;cy+=dy;pts.push({x:cx,y:cy,ramp});};
const coin=(x,y,v)=>coins.push({x,y,v:v||1,r:v?.5:.34,p:x*.7});
const thing=(k,x,y)=>things.push({k,x,y,w:{cone:.5,box:1,tire:1.15}[k],h:{cone:.8,box:.95,tire:.8}[k],vx:0,vy:0,a:0});
const arc=(x,y,h,n)=>{for(let i=0;i<n;i++)coin(x+(i-(n-1)/2)*.92,y+h*Math.sin(Math.PI*(i+.5)/n));};
const PARTS={
  // 바닥 코인은 조금만 두고, 뛰어야 먹는 코인을 많이 둔다
  flat(){for(let i=0;i<3;i++)coin(cx+1.8+i*1.1,cy+.7);arc(cx+7.6,cy+1.3,1.5,5);add(12,0);},
  cone(){thing('cone',cx+5.4,cy);arc(cx+5.4,cy+1.15,1.5,7);add(11,0);},
  cones(){thing('cone',cx+4.6,cy);thing('cone',cx+5.5,cy);arc(cx+5.05,cy+1.5,1.4,5);thing('cone',cx+12.4,cy);arc(cx+12.4,cy+1.2,1.4,5);add(17,0);},
  hill(){const x=cx,y=cy,h=rnd(2.6,3.4);add(6.5,h);add(7,-h);for(const d of[2.4,4]){coin(x+d,ground(x+d).y+.75);}arc(x+7.4,y+h+1.5,1.1,5);coin(x+11.6,ground(x+11.6).y+.75);},
  valley(){const x=cx,y=cy,h=rnd(2.4,3.2);add(6.5,-h);add(6.5,h);for(const d of[4.4,5.6]){coin(x+d,ground(x+d).y+.75);}thing('cone',x+8.2,ground(x+8.2).y);arc(x+8,y-h+1.9,1.2,4);coin(x+12,ground(x+12).y+.75);},
  bounce(){const x=cx+4.4;thing('tire',x,cy);for(let i=1;i<8;i++){const t=i/8.4*1.02;coin(x+9*t,cy+1.2+14.5*t-14.2*t*t);}thing('cone',x+5.2,cy);add(16,0);},
  pallets(){const a=cx+4.2,b=cx+8.6;plats.push({x:a,y:cy+1.95,w:3.1},{x:b,y:cy+3.6,w:3.1});for(let i=0;i<3;i++)coin(a+.6+i*.95,cy+2.7);coin(b+1.55,cy+4.55,5);thing('cone',cx+7,cy);thing('cone',cx+11.4,cy);add(16,0);},
  ramp(){const x=cx;add(5.2,1.9,1);coin(x+2.6,ground(x+2.6).y+.75);const lx=cx,ly=cy;add(.3,-1.9);for(let i=2;i<8;i++){const t=i*.13;coin(lx+9*t,ly+1.7+7.4*t-11*t*t);}thing('cone',lx+4.4,cy);add(10.5,0);},
  boxes(){for(const d of[4.6,10]){thing('box',cx+d,cy);arc(cx+d,cy+1.7,1.1,4);}add(13.5,0);},
  slope(){const x=cx,h=rnd(1.6,2.6);add(9,-h);arc(x+5.4,ground(x+5.4).y+1.5,1.3,5);}
};
function grow(to){while(cx<to){const ks=Object.keys(PARTS).filter(k=>!hold.includes(k)&&(cy>-3||k!=='slope'));const k=ks[Math.floor(rnd(ks.length))];PARTS[k]();add(rnd(1.2,2.4),0);hold=[k,hold[0]];}}
let gi=0;
function ground(x){ // 높이와 기울기
  while(gi>0&&pts[gi].x>x)gi--; while(gi<pts.length-2&&pts[gi+1].x<=x)gi++;
  const a=pts[gi],b=pts[gi+1]; if(!b)return{y:a.y,s:0}; const L=b.x-a.x,t=clamp((x-a.x)/L),d=b.y-a.y;
  return b.ramp?{y:a.y+d*t*t,s:2*d*t/L}:{y:a.y+d*(1-Math.cos(Math.PI*t))/2,s:d*Math.PI*Math.sin(Math.PI*t)/2/L};
}

/* ---------- 상태 ---------- */
let S; const key='rubi-game',today=new Date(Date.now()+9*36e5).toISOString().slice(0,10);
const best=()=>{try{const b=JSON.parse(localStorage.getItem(key));return b&&b.d===today?b.p:0;}catch(e){return 0;}};
const step=n=>cfg.steps.filter(s=>s.coins<=n).pop(),next=n=>cfg.steps.find(s=>s.coins>n);
function reset(){
  pts=[{x:-30,y:0},{x:0,y:0}];coins=[];things=[];plats=[];cx=0;cy=0;gi=0;hold=['cone','cones'];add(9,0);PARTS.flat();add(1,0);PARTS.cone();add(2,0);
  S={mode:'drop',x:2,y:9.5,v:6.2,vy:0,air:true,step:0,t:0,left:cfg.seconds,n:0,inv:0,buf:0,coy:0,held:false,spin:0,sit:0,iris:0,cam:{x:0,y:0},bits:[],jumps:0,end:0,squash:0};
  S.cam.x=S.x-view()*.27; ui.end.hidden=true;el.classList.remove('over');ui.hint.classList.add('on');ui.last.textContent='';hud(true);
}
const view=()=>W/u;
function hud(force){
  const s=step(S.n),nx=next(S.n),from=s?s.coins:0,left=Math.ceil(S.left);
  ui.coin.textContent=S.n;ui.off.textContent=(s?s.percent:0)+'%';ui.bar.style.width=(nx?clamp((S.n-from)/(nx.coins-from))*100:100)+'%';
  if(force||ui.time.textContent!==String(left)){ui.time.textContent=left;el.classList.toggle('hurry',left<=5&&S.mode==='run');if(left<=5&&left>0&&S.mode==='run'){ui.last.textContent=left;ui.last.classList.remove('on');void ui.last.offsetWidth;ui.last.classList.add('on');}}
}
const bit=(x,y,vx,vy,r,c,life,k)=>S.bits.push({x,y,vx,vy,r,c,t:0,life,k});
const puff=(n,x,y,s)=>{for(let i=0;i<n;i++)bit(x+rnd(-.3,.3),y+.1,rnd(-2,1)*s,rnd(.4,1.8)*s,rnd(.09,.2),'#fff',rnd(.3,.55),'puff');};
function hurt(t){
  if(S.inv>0)return; S.inv=1.4;S.v*=.4;S.vy=6.2;S.air=true;const lose=Math.min(S.n,5);S.n-=lose;for(let i=0;i<lose;i++)bit(S.x,S.y+.9,rnd(-4,2),rnd(5,9),.3,GOLD,1,'coin');
  if(t){t.hit=true;t.vx=S.v+rnd(3,5);t.vy=rnd(5,8);} hud();
}
function physics(dt){
  S.t+=dt; if(S.inv>0)S.inv-=dt; if(S.buf>0)S.buf-=dt; if(S.coy>0)S.coy-=dt; S.squash*=1-Math.min(1,dt*10);
  const run=S.mode==='run'; if(run){S.left-=dt;if(S.left<=0){S.left=0;S.mode='over';el.classList.remove('hurry');ui.hint.classList.remove('on');ui.last.textContent='';}hud();}
  const want=S.mode==='over'?0:S.mode==='drop'?6.2:8.2+Math.min(1.8,(cfg.seconds-S.left)*.07);
  let G=ground(S.x); const cos=1/Math.hypot(1,G.s);
  if(!S.air){S.v+=(want-S.v)*dt*(S.mode==='over'?2.6:1.5)-26*G.s*cos*dt*.42;} S.v=clamp(S.v,S.mode==='over'?0:3.2,14);
  if(S.mode==='over'&&S.v<.5&&!S.air){S.v=0;S.sit+=dt;if(S.sit>.5&&!S.end){S.end=1;finish();}}
  if(S.buf>0&&(S.coy>0||!S.air)&&S.mode!=='over'){S.buf=S.coy=0;S.vy=11.4+Math.max(0,G.s*S.v*cos*.45);S.air=true;S.plat=null;S.jumps++;S.squash=-.16;puff(3,S.x-.3,S.y,1);if(run)ui.hint.classList.remove('on');}
  const vx=S.air?S.v:S.v*cos,x0=S.x,y0=S.y; S.x+=vx*dt; const N=ground(S.x);
  if(S.air){
    S.vy-=(S.vy>0?(S.held?23:46):31)*dt; S.y+=S.vy*dt; S.plat=null;
    if(S.vy<=0)for(const p of plats)if(S.x>p.x-.25&&S.x<p.x+p.w+.25&&y0>=p.y-.02&&S.y<=p.y){S.y=p.y;land();S.plat=p;break;}
    if(S.air&&S.y<=N.y){S.y=N.y;S.v=clamp(S.v-S.vy*N.s*.25,3.2,14);land();}
  }else if(S.plat){if(S.x>S.plat.x+S.plat.w+.25){S.plat=null;S.air=true;S.vy=0;S.coy=.1;}}
  else{const up=G.s*vx,free=y0+up*dt-13*dt*dt; if(free>N.y+.004&&(up>1.2||N.s<-2.2||G.s-N.s>.25)){S.y=free;S.vy=up;S.air=true;S.coy=.1;}else S.y=N.y;}
  // 부딪힘
  for(const t of things){if(t.hit){t.vy-=26*dt;t.x+=t.vx*dt;t.y+=t.vy*dt;t.a+=9*dt;continue;}if(t.gone||Math.abs(t.x-S.x)>(t.w/2+.36)||S.y>t.y+t.h-.04||S.mode==='over')continue;
    if(t.k==='tire'){S.y=Math.max(S.y,t.y+t.h);S.vy=14.5;S.air=true;S.held=true;S.v=Math.max(S.v,8.6);t.sq=1;puff(4,t.x,t.y+t.h,1.2);}
    else if(t.k==='box'&&S.vy<0&&y0>t.y+t.h*.55){t.gone=true;S.vy=8.6;S.air=true;for(let i=0;i<7;i++)bit(t.x+rnd(-.4,.4),t.y+rnd(.2,.9),rnd(-4,6),rnd(3,9),rnd(.12,.26),i%2?'#f3ead9':'#e0d1b7',.8,'card');for(let i=0;i<3;i++)take({v:1,x:t.x,y:t.y+.8});}
    else hurt(t);}
  for(const c of coins)if(!c.got&&Math.abs(c.x-S.x)<c.r+.62&&Math.abs(c.y-S.y-.62)<c.r+.66&&S.mode!=='over'){c.got=true;take(c);}
  S.step+=dt*(S.air?4:clamp(S.v*2.5,0,30))/15; if(S.mode==='drop')S.spin+=dt*9;
  for(const t of things)if(t.sq)t.sq=Math.max(0,t.sq-dt*4);
  for(const b of S.bits){b.t+=dt;b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.k!=='puff'&&b.k!=='spark')b.vy-=24*dt;else{b.vx*=1-2.5*dt;b.vy*=1-2.5*dt;}} S.bits=S.bits.filter(b=>b.t<b.life);
  if(!S.air&&S.v>10.5&&Math.random()<dt*16)puff(1,S.x-.5,S.y,1);
  const cm=S.cam,tx=S.x-view()*lerp(.3,.22,clamp((S.v-6)/6)),gy=S.plat?S.plat.y-1.9:Math.min(N.y,ground(S.x+3).y); cm.x+=(tx-cm.x)*Math.min(1,dt*9); cm.y+=(gy-cm.y)*Math.min(1,dt*3.2);
  const top=(base-110)/u; if(S.y+1.3-cm.y>top)cm.y+=(S.y+1.3-cm.y-top)*Math.min(1,dt*9);
  if(cx<S.x+view()+30)grow(S.x+view()+45); if(coins.length>260)coins=coins.filter(c=>c.x>S.x-20); if(things.length>60)things=things.filter(t=>t.x>S.x-20); if(plats.length>40)plats=plats.filter(p=>p.x>S.x-20);
}
function land(){const hard=S.vy<-9;S.air=false;S.vy=0;S.squash=hard?.24:.12;puff(hard?6:3,S.x,S.y,hard?1.5:1);if(S.mode==='drop'){S.mode='run';S.spin=0;puff(8,S.x,S.y,2);}}
function take(c){S.n+=c.v;for(let i=0;i<(c.v>1?9:4);i++){const a=rnd(Math.PI*2);bit(c.x,c.y,Math.cos(a)*rnd(2,4),Math.sin(a)*rnd(2,4),rnd(.05,.1),GOLD,.35,'spark');}if(c.v>1)bit(c.x,c.y+.5,S.v*.7,1.6,.6,INK,.8,'+'+c.v);ui.got.classList.remove('pop');void ui.got.offsetWidth;ui.got.classList.add('pop');hud();}
function finish(){
  const s=step(S.n),p=s?s.percent:0,b=Math.max(best(),p),nx=next(S.n); try{localStorage.setItem(key,JSON.stringify({d:today,p:b}));}catch(e){}
  const E=ui.end,t=(k,v)=>{E.querySelector(k).textContent=v;}; t('.n',`코인 ${S.n}개를 모았습니다`);t('h2',p?`${p}% 할인`:'조금만 더');
  t('.d',cfg.sample?'할인을 받는 방법은 준비하고 있습니다.':p?'루비개러지 스마트스토어에서 쓰실 수 있습니다.':`코인 ${cfg.steps[0].coins}개부터 할인을 받으실 수 있습니다.`);
  t('.best',(nx?`${nx.coins-S.n}개만 더 모으면 ${nx.percent}%. `:'')+`오늘 최고 기록 ${b}%`);
  const code=E.querySelector('.code'),a=E.querySelector('a'),live=!cfg.sample&&s; code.hidden=!(live&&s.code);code.textContent=live&&s.code?`쿠폰 번호 ${s.code}`:'';a.hidden=!(live&&(s.url||s.code));a.href=live&&s.url||o.store;
  E.hidden=false;el.classList.add('over'); if(o.keys())setTimeout(()=>E.querySelector('.again').focus({preventScroll:true}),60);
}

/* ---------- 그리기 ---------- */
const X=x=>(x-S.cam.x)*u,Y=y=>base-(y-S.cam.y)*u;
const line=(w,c)=>{g.lineWidth=w;g.strokeStyle=c||INK;g.stroke();},fill=c=>{g.fillStyle=c;g.fill();};
function bake(){ // 돌고 있는 코인을 미리 그려 둔다
  art=[1,.86,.55,.16].map(k=>{const c=document.createElement('canvas'),r=u*.36*dpr,s=Math.ceil(r*2+6);c.width=c.height=s;const m=c.getContext('2d');m.translate(s/2,s/2);
    m.beginPath();m.ellipse(0,0,Math.max(r*k,r*.12),r,0,0,7);m.fillStyle=GOLD;m.fill();m.lineWidth=Math.max(1.3,u*.035)*dpr;m.strokeStyle=INK;m.stroke();
    if(k>.3){m.scale(k,1);m.beginPath();m.arc(0,0,r*.72,0,7);m.lineWidth=dpr;m.strokeStyle=GOLDD;m.stroke();m.fillStyle=INK;m.font=`800 ${r*.95}px "Pretendard Variable",Pretendard,sans-serif`;m.textAlign='center';m.textBaseline='middle';m.fillText('%',0,r*.06);}return c;});
}
const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
function far(k,gap,f){const off=S.cam.x*u*k,i0=Math.floor(off/gap)-1,n=Math.ceil(W/gap)+3;for(let i=i0;i<i0+n;i++)f(i*gap-off,i);}
function back(){
  g.fillStyle=o.weather==='clear'?'#eef4f6':'#e9ecec';g.fillRect(0,0,W,H); const m=Math.min(1.25,Math.max(.62,H/900)),hz=base-S.cam.y*u*.12;
  const sx=W*.8,sy=H*.24;g.beginPath();g.arc(sx,sy,46*m,0,7);fill('#fff');line(1.2,'#c3d6dd');
  far(.05,430*m,(x,i)=>{const y=H*(.12+.17*hash(i)),s=m*(.7+.5*hash(i+9));g.beginPath();for(const [a,b,r] of[[-52,6,20],[-24,-8,28],[10,-13,32],[44,0,24],[66,9,15]])g.moveTo(x+(a+r)*s,y+b*s),g.arc(x+a*s,y+b*s,r*s,0,7);line(2.4,'#c3d6dd');fill('#fff');});
  // 먼 산
  g.beginPath();g.moveTo(0,H);const o1=S.cam.x*u*.09;for(let x=0;x<=W+20;x+=18){const p=(x+o1)/(210*m);g.lineTo(x,hz-(66+38*Math.sin(p)+26*Math.sin(p*2.3+1)+12*Math.sin(p*5.1))*m);}g.lineTo(W+20,H);fill('#dbe7eb');line(1.2,'#b9ced6');
  // 창고와 건물
  far(.22,250*m,(x,i)=>{const h=(70+90*hash(i*3))*m,w=(110+90*hash(i*5+2))*m,k=hash(i*7);g.beginPath();if(k<.5){g.rect(x,hz-h,w,h+H);}else{g.moveTo(x,H);g.lineTo(x,hz-h*.7);g.lineTo(x+w/2,hz-h*1.02);g.lineTo(x+w,hz-h*.7);g.lineTo(x+w,H);g.closePath();}fill('#f4f5f3');line(1.2,'#b4b9ba');
    g.beginPath();if(k<.5)for(let a=0;a<3;a++)for(let b=0;b<3;b++)g.rect(x+w*(.14+a*.27),hz-h+(14+b*24)*m,w*.17,13*m);else{g.rect(x+w*.28,hz-h*.42,w*.44,h);for(let a=1;a<5;a++){g.moveTo(x+w*.28,hz-h*.42+a*11*m);g.lineTo(x+w*.72,hz-h*.42+a*11*m);}}fill('#dfeaee');line(1,'#c0c6c7');});
  // 가로수
  const leaf={spring:'#f7d5dc',summer:'#c9ddd0',autumn:'#ecc99a',winter:'#ffffff'}[o.season]||'#c9ddd0';
  far(.5,300*m,(x,i)=>{const y=base-S.cam.y*u*.5+26*m,s=m*(.85+.4*hash(i+4)),X0=x+90*hash(i*2);g.beginPath();g.rect(X0-3*s,y-76*s,6*s,H);fill('#cdbfa6');line(1.1,'#9a917f');g.beginPath();for(const [a,b,r] of[[-20,-84,22],[20,-86,23],[0,-108,27]])g.moveTo(X0+(a+r)*s,y+b*s),g.arc(X0+a*s,y+b*s,r*s,0,7);line(2.6,'#9aa5a3');fill(leaf);});
}
function land2(){
  const lw=clamp(u*.036,1.4,3.4),x0=S.cam.x-1,x1=S.cam.x+view()+1,keep=gi,top=[]; for(let x=x0;x<=x1;x+=.22)top.push([X(x),Y(ground(x).y)]); 
  for(const p of pts)if(p.x>x0&&p.x<x1)top.push([X(p.x),Y(p.y)]); top.sort((a,b)=>a[0]-b[0]); gi=keep;
  const path=d=>{g.beginPath();top.forEach((p,i)=>g[i?'lineTo':'moveTo'](p[0],p[1]+d));};
  path(0);g.lineTo(W+90,H+60);g.lineTo(-90,H+60);g.closePath();fill('#f3ead9');
  g.save();g.clip();for(const d of[1.15,2.2,3.5]){path(d*u);line(1,'#d9c9ab');}
  for(let i=Math.floor(x0/2.3);i<x1/2.3;i++){const x=i*2.3+hash(i),d=.8+2.6*hash(i+50);g.beginPath();g.ellipse(X(x),Y(ground(x).y-d),(.08+.12*hash(i+7))*u,.07*u,0,0,7);fill('#e0d1b7');}
  path(0);g.lineWidth=u*(o.season==='winter'?.62:.5);g.strokeStyle=o.season==='winter'?'#fff':C.sky;g.stroke();path(u*(o.season==='winter'?.31:.25));line(lw*.6,o.season==='winter'?'#b9ced6':'#4f8499');g.restore(); gi=keep; path(0);line(lw);
}
function box3(x,y,w,h,f,s,t,lw){const a=X(x-w/2),b=X(x+w/2),c=Y(y),d=Y(y+h),k=.2*u;g.beginPath();g.moveTo(a,d);g.lineTo(a+k,d-k*.7);g.lineTo(b+k,d-k*.7);g.lineTo(b,d);g.closePath();fill(t);line(lw);g.beginPath();g.moveTo(b,d);g.lineTo(b+k,d-k*.7);g.lineTo(b+k,c-k*.7);g.lineTo(b,c);g.closePath();fill(s);line(lw);g.beginPath();g.rect(a,d,b-a,c-d);fill(f);line(lw);}
function props(){
  const lw=clamp(u*.026,1.2,2.6),a=S.cam.x-3,b=S.cam.x+view()+3;
  for(const p of plats){if(p.x>b||p.x+p.w<a)continue;const y=p.y,x=p.x+p.w/2;box3(x,y-.09,p.w,.09,'#f3ead9','#e0d1b7','#fbf6ec',lw);for(const k of[.12,.5,.88])box3(p.x+p.w*k,y-.27,.34,.18,'#e0d1b7','#cdbb9b','#e0d1b7',lw);box3(x,y-.35,p.w,.08,'#f3ead9','#e0d1b7','#f3ead9',lw);}
  for(const t of things){if(t.gone||t.x<a||t.x>b||t.y<S.cam.y-14)continue; g.save();if(t.hit){g.translate(X(t.x),Y(t.y+.4));g.rotate(t.a);g.translate(-X(t.x),-Y(t.y+.4));}
    const x=X(t.x),y=Y(t.y);
    if(t.k==='cone'){g.beginPath();g.moveTo(x-.13*u,y-.78*u);g.lineTo(x+.13*u,y-.78*u);g.lineTo(x+.29*u,y-.1*u);g.lineTo(x-.29*u,y-.1*u);g.closePath();fill(C.blue);line(lw);g.beginPath();g.moveTo(x-.19*u,y-.52*u);g.lineTo(x+.19*u,y-.52*u);g.lineTo(x+.24*u,y-.32*u);g.lineTo(x-.24*u,y-.32*u);g.closePath();fill('#fff');line(lw*.8);g.beginPath();g.rect(x-.4*u,y-.12*u,.8*u,.12*u);fill(INK);}
    else if(t.k==='box'){box3(t.x,t.y,t.w,t.h,C.sky,C.skyDeep,'#c6dfe8',lw);g.fillStyle=INK;g.font=`800 ${.55*u}px "Pretendard Variable",Pretendard,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText('%',x,y-.46*u);}
    else{const n=3,h=t.h/n*(1-.35*(t.sq||0));for(let i=0;i<n;i++){g.beginPath();const r=h*u/2;const yy=y-(i+.5)*h*u;g.moveTo(x-.58*u+r,yy-r);g.lineTo(x+.58*u-r,yy-r);g.arc(x+.58*u-r,yy,r,-Math.PI/2,Math.PI/2);g.lineTo(x-.58*u+r,yy+r);g.arc(x-.58*u+r,yy,r,Math.PI/2,Math.PI*1.5);fill(i%2?'#fff':INK);line(lw);}
      const w=Math.sin(S.t*7)*.05;g.beginPath();for(const k of[0,.2]){g.moveTo(x-.24*u,y-(t.h+.22+k+w)*u);g.lineTo(x,y-(t.h+.42+k+w)*u);g.lineTo(x+.24*u,y-(t.h+.22+k+w)*u);}line(lw*1.5,C.blue);}
    g.restore();}
  for(const c of coins){if(c.got||c.x<a||c.x>b)continue;const f=art[[0,1,2,3,2,1][Math.floor(S.t*9+c.p)%6]],k=c.r/.34/dpr,w=f.width*k;g.drawImage(f,X(c.x)-w/2,Y(c.y+.05*Math.sin(S.t*4+c.x))-w/2,w,w);}
}
function dog(){
  if(S.inv>0&&Math.floor(S.inv*14)%2)return; const x=X(S.x),y=Y(S.y),G=S.plat?{s:0}:ground(S.x),sit=S.mode==='over'&&S.v===0;
  const shy=S.plat?S.plat.y:G.y,al=clamp(1-(S.y-shy)/5,.15,1); g.fillStyle=INK;g.globalAlpha=al;g.save();g.translate(x,Y(shy));g.rotate(-Math.atan(G.s));g.beginPath();g.ellipse(0,0,.5*u*(.6+.4*al),.06*u,0,0,7);g.fill();g.restore();g.globalAlpha=1;
  const h=1.32*u,k=h/302; g.save();g.translate(x,y);
  if(S.mode==='drop'){g.translate(0,-h/2);g.rotate(S.spin);g.translate(0,h/2);}else g.rotate(S.air?clamp(-S.vy*.03,-.42,.38):-Math.atan(G.s)*.85);
  g.scale(k*(1+S.squash),k*(1-S.squash));
  if(sit){const i=Math.floor(S.t*15)%12;g.scale(-.88,.88);g.drawImage(o.sit,i%5*400,Math.floor(i/5)*343,400,343,-200,-336,400,343);}
  else{const i=S.air?1:Math.floor((S.step%1)*15)%15;g.drawImage(o.walk,i%5*391,(3+Math.floor(i/5))*316,391,316,-195,-311,391,316);}
  g.restore();
  if(S.v>10&&S.mode==='run'){g.beginPath();for(let i=0;i<4;i++){const d=(S.t*7+i*1.7)%3,yy=y-(.25+i*.28)*u;g.moveTo(x-(1+d)*u,yy);g.lineTo(x-(1.5+d+.3*i%1)*u,yy);}line(clamp(u*.03,1.2,2.6));}
}
function bits(){
  for(const b of S.bits){const q=b.t/b.life,x=X(b.x),y=Y(b.y);g.globalAlpha=1-q*q;
    if(b.k[0]==='+'){g.fillStyle=INK;g.font=`800 ${.62*u}px "Pretendard Variable",Pretendard,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.lineWidth=5;g.strokeStyle='#fff';g.strokeText(b.k,x,y);g.fillText(b.k,x,y);}
    else if(b.k==='coin'){const f=art[Math.floor(b.t*16)%4],w=f.width/dpr;g.drawImage(f,x-w/2,y-w/2,w,w);}
    else if(b.k==='card'){g.save();g.translate(x,y);g.rotate(b.t*11);g.beginPath();g.rect(-b.r*u,-b.r*u*.7,b.r*2*u,b.r*1.4*u);fill(b.c);line(1.2);g.restore();}
    else{g.beginPath();g.arc(x,y,b.r*u*(b.k==='puff'?.7+q:1-q*.5),0,7);fill(b.c);if(b.k==='puff')line(1.2);}}
  g.globalAlpha=1;
}
function draw(){
  el.classList.toggle('dark',S.iris<.8);
  g.setTransform(dpr,0,0,dpr,0,0);g.lineJoin='round';g.lineCap='round';back();land2();props();bits();dog();
  if(S.iris<1){const R=Math.hypot(W,H),e=S.iris*S.iris;g.beginPath();const ix=X(S.x),iy=clamp(Y(S.y+.6),0,H),ir=Math.max(0,R*e);g.rect(0,0,W,H);g.moveTo(ix+ir,iy);g.arc(ix,iy,ir,0,Math.PI*2,true);fill(INK);}
}
/* ---------- 진행 ---------- */
let quitting=0,dead=false;
function tick(t){
  raf=0; if(dead)return; const ms=t-last; last=t; const dt=Math.min(.05,Math.max(0,ms/1000));
  if(ms>34&&ms<500){if(++slow>14&&dpr>1){dpr=1;slow=0;size(true);}}else slow=Math.max(0,slow-1);
  if(quitting){S.iris=clamp(S.iris-dt/.4);if(S.iris<=0){draw();close();return;}}else if(S.iris<1)S.iris=clamp(S.iris+dt/.6);
  acc+=dt;while(acc>=1/120){physics(1/120);acc-=1/120;} draw(); raf=requestAnimationFrame(tick);
}
function size(keep){W=innerWidth;H=innerHeight;if(keep!==true)dpr=Math.min(2,devicePixelRatio||1);u=Math.min(Math.max(W/10.2,34),H/7.6,W/12.5>H/9?H/8:1e9);base=H*(W<H?.68:.74);cv.width=W*dpr;cv.height=H*dpr;bake();}
function close(){dead=true;cancelAnimationFrame(raf);removeEventListener('resize',size);removeEventListener('keydown',down,true);removeEventListener('keyup',up,true);el.remove();o.back({coins:S.n,percent:(step(S.n)||{}).percent||0});}
const press=()=>{S.buf=.13;S.held=true;},release=()=>{S.held=false;};
function down(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();o.quit();return;}if(!ui.end.hidden)return;if([' ','ArrowUp','w','W'].includes(e.key)){if(e.target.closest&&e.target.closest('button')&&e.key===' ')e.target.blur();e.preventDefault();e.stopPropagation();if(!e.repeat)press();}}
function up(e){if([' ','ArrowUp','w','W'].includes(e.key))release();}
cv.addEventListener('pointerdown',e=>{e.preventDefault();press();});for(const n of['pointerup','pointercancel','pointerleave'])cv.addEventListener(n,release);
cv.addEventListener('contextmenu',e=>e.preventDefault()); addEventListener('keydown',down,true);addEventListener('keyup',up,true);addEventListener('resize',size);
q('.quit').addEventListener('click',()=>o.quit());q('.out').addEventListener('click',()=>o.quit());q('.again').addEventListener('click',()=>{reset();S.iris=1;});
size();reset(); last=performance.now();raf=requestAnimationFrame(tick);
if(document.fonts&&document.fonts.load)document.fonts.load('800 20px "Pretendard Variable"','%').then(bake,()=>{});
return{close:()=>{if(!quitting)quitting=1;},kill:()=>{if(!dead){o.back=()=>{};close();}},state:()=>({mode:S.mode,x:S.x,y:S.y,v:S.v,air:S.air,left:S.left,n:S.n,things:things.filter(t=>!t.hit&&!t.gone&&t.x>S.x-1&&t.x<S.x+12).map(t=>[t.k,t.x-S.x]),coins:coins.filter(c=>!c.got&&c.x>S.x&&c.x<S.x+6).map(c=>[c.x-S.x,c.y-S.y])})};
};
