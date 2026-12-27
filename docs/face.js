// The live face from abagraph.com/contact: pull it, poke it, or leave it alone and wait.
{
 const cv=document.getElementById('faceCv'),img=document.getElementById('faceImg'),disc=document.getElementById('disc'),
  hit=document.getElementById('hit'),face=document.getElementById('face'),ghost=document.getElementById('ghost'),sndB=document.getElementById('snd');
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const N=16,PAD=.2,pts=[];let demoOn=false,D=0,O=0,ctx=null,tex=null,ptr=null,cur=null,grab=null,hover=false,touched=false,ow=0,tilt={x:0,y:0,tx:0,ty:0},sound=true,ac=null;
 // frames: one photo per expression or gaze, same framing, switched with no fade
 const FIRST=['smile_warm','smile_big','shock','look_l','look_r','look_u','look_d','look_ul','look_ur','look_dl','look_dr'],
  LATER=['smirk','hmm','neutral','eyeroll','ooh','sleepy','ouch','dizzy','annoyed','yawn_mid','yawn_wide','whistle','blow'],pics={idle:img},texs={};
 let pulses=[],tag=null,sleepy=false,last=performance.now(),sector=null,hits=[],act=null,lastAct=performance.now(),nod=0;
 const nose=[.5,.52],mouth=[.5,.585];// spots on the photo, coords 0..1
 // if a frame has not loaded yet, the nearest one we have stands in
 const FALL={ouch:'shock',dizzy:'sleepy',annoyed:'smirk',yawn_mid:'ooh',yawn_wide:'shock',whistle:'ooh',blow:'ooh'};
 const fly=document.getElementById('fly'),stars=[...document.querySelectorAll('.stars span')];
 function load(id){if(pics[id]!==undefined)return;pics[id]=null;const im=new Image();im.decoding='async';im.onload=()=>{pics[id]=im};im.onerror=()=>{pics[id]=false};im.src='face/'+id+'.webp'}
 function texOf(id){
  const im=pics[id];if(!im||!im.complete||!im.naturalWidth)return null;
  if(!texs[id]){const q=Math.min(im.naturalWidth,1024),c=document.createElement('canvas');c.width=c.height=q;
   const t=c.getContext('2d');t.beginPath();t.arc(q/2,q/2,q*.47,0,7);t.clip();t.drawImage(im,0,0,q,q);texs[id]=c}
  return texs[id];
 }
 function build(){
  const r=disc.getBoundingClientRect(),d=devicePixelRatio||1;D=r.width;if(!D)return false;O=D*PAD;
  const W=D*(1+2*PAD);cv.width=Math.round(W*d);cv.height=Math.round(W*d);ctx=cv.getContext('2d');ctx.setTransform(d,0,0,d,0,0);
  pts.length=0;for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const x=i/N*D,y=j/N*D;pts.push({rx:x,ry:y,x,y,vx:0,vy:0})}
  return true;
 }
 // cursor angle from the avatar center -> one of 8 gaze frames; near the face -> idle
 const LOOK=['look_r','look_dr','look_d','look_dl','look_l','look_ul','look_u','look_ur'];
 function lookOf(c,dz=.6){
  const r=disc.getBoundingClientRect(),dx=c.x-(r.left+r.width/2),dy=c.y-(r.top+r.height/2);
  if(Math.hypot(dx,dy)<r.width*dz){sector=null;return'idle'}
  const a=(Math.atan2(dy,dx)*180/Math.PI+360)%360,s=Math.round(a/45)%8;
  if(sector!==null){const off=Math.abs(((a-sector*45)+540)%360-180);if(off<30)return LOOK[sector]}// hold near a border
  sector=s;return LOOK[s];
 }
 function pick(now){
  const p=pulses.find(q=>now>=q.from&&now<q.until);if(p)return typeof p.id==='function'?p.id():p.id;
  if(ow>.35)return recent(now,5000)>0?'ouch':'shock';
  if(hover||grab)return recent(now,15000)>0?'annoyed':'smile_big';
  if(sleepy)return'sleepy';
  if(tag)return tag;
  return cur?lookOf(cur):'idle';
 }
 function aff(s0,s1,s2,d0,d1,d2){
  const det=s0[0]*(s1[1]-s2[1])+s1[0]*(s2[1]-s0[1])+s2[0]*(s0[1]-s1[1]);
  const sol=k=>{const u0=d0[k],u1=d1[k],u2=d2[k];
   return[(u0*(s1[1]-s2[1])+u1*(s2[1]-s0[1])+u2*(s0[1]-s1[1]))/det,(u0*(s2[0]-s1[0])+u1*(s0[0]-s2[0])+u2*(s1[0]-s0[0]))/det,
    (u0*(s1[0]*s2[1]-s2[0]*s1[1])+u1*(s2[0]*s0[1]-s0[0]*s2[1])+u2*(s0[0]*s1[1]-s1[0]*s0[1]))/det]};
  const a=sol(0),b=sol(1);return[a[0],b[0],a[1],b[1],a[2],b[2]];
 }
 function tri(a,b,c){
  const k=tex.width/D,cx=(a.x+b.x+c.x)/3,cy=(a.y+b.y+c.y)/3,g=p=>{const dx=p.x-cx,dy=p.y-cy,l=Math.hypot(dx,dy)||1;return[p.x+dx/l*.8,p.y+dy/l*.8]};
  const A=g(a),B=g(b),C=g(c);ctx.save();ctx.beginPath();ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);ctx.lineTo(C[0],C[1]);ctx.closePath();ctx.clip();
  const m=aff([a.rx*k,a.ry*k],[b.rx*k,b.ry*k],[c.rx*k,c.ry*k],[a.x,a.y],[b.x,b.y],[c.x,c.y]);ctx.transform(m[0],m[1],m[2],m[3],m[4],m[5]);ctx.drawImage(tex,0,0);ctx.restore();
 }
 const bump=(p,cx,cy,sg)=>{const dx=p.rx-cx,dy=p.ry-cy;return Math.exp(-(dx*dx+dy*dy)/(2*sg*sg))};
 function squeak(f0){
  if(!sound)return;try{ac=ac||new AudioContext();const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;
   o.type='triangle';o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f0*1.9,t+.08);o.frequency.exponentialRampToValueAtTime(f0*.8,t+.2);
   g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.07,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.22);
   o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.25)}catch(e){}
 }
 function step(now){
  if(!sleepy&&now-last>40000){sleepy=true;endAct()}
  let pull=0;
  if(grab){const dx=ptr.x-grab.x,dy=ptr.y-grab.y;pull=Math.min(1,Math.hypot(dx,dy)/(D*.22))}
  ow=Math.max(pull,ow*.96);face.classList.toggle('ow',ow>.35);
  const id=pick(now);tex=texOf(id)||texOf(FALL[id])||texOf('idle');
  if(!act&&!sleepy&&!grab&&!hover&&!demoOn&&now-last>6000&&now-lastAct>7000)startAct(now);
  if(act&&now>act.end)endAct();
  nod+=((sleepy?.07:0)-nod)*.05;
  for(const p of pts){
   let tx=p.rx,ty=p.ry;
   if(ptr&&hover&&!grab){const w=bump(p,ptr.x,ptr.y,D*.12);tx+=(ptr.x-p.rx)*w*.05;ty+=(ptr.y-p.ry)*w*.05}
   if(grab){let dx=ptr.x-grab.x,dy=ptr.y-grab.y;const l=Math.hypot(dx,dy),mx=D*.45;if(l>mx){dx*=mx/l;dy*=mx/l}const w=bump(p,grab.x,grab.y,D*.2);tx+=dx*w;ty+=dy*w}
   const k=grab?.3:.12,dm=grab?.7:.86;p.vx=(p.vx+(tx-p.x)*k)*dm;p.vy=(p.vy+(ty-p.y)*k)*dm;p.x+=p.vx;p.y+=p.vy;
   if(!grab){const lim=D*.08,ex=p.x-p.rx,ey=p.y-p.ry,l=Math.hypot(ex,ey);if(l>lim){p.x=p.rx+ex/l*lim;p.y=p.ry+ey/l*lim;p.vx*=.5;p.vy*=.5}}
  }
  const W=D*(1+2*PAD);ctx.clearRect(0,0,W,W);
  if(tex){ctx.save();ctx.translate(O+D/2,O+D);ctx.rotate(nod);ctx.translate(-D/2,-D);
   for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=pts[j*(N+1)+i],b=pts[j*(N+1)+i+1],c=pts[(j+1)*(N+1)+i],d=pts[(j+1)*(N+1)+i+1];tri(a,b,c);tri(b,d,c)}
   ctx.restore()}
  if(face.classList.contains('ko')){const[cx,cy]=spot(.5,.13),R=disc.getBoundingClientRect().width*.26;
   stars.forEach((e,i)=>{const a=now/260+i*2.094,z=Math.sin(a);e.style.transform=`translate(${cx+Math.cos(a)*R-11}px,${cy+z*R*.22-11}px) scale(${.8+z*.25})`;e.style.zIndex=z>0?7:1})}
  tilt.x+=(tilt.tx-tilt.x)*.08;tilt.y+=(tilt.ty-tilt.y)*.08;
  disc.style.transform=`perspective(700px) rotateY(${tilt.x.toFixed(2)}deg) rotateX(${tilt.y.toFixed(2)}deg)`;
  requestAnimationFrame(step);
 }
 function play(seq){let t=performance.now();pulses=seq.map(([id,ms])=>({id,from:t,until:t+=ms}));return t}
 const show=(id,ms)=>play([[id,ms]]);
 const busy=now=>pulses.some(q=>now<q.until);
 const recent=(now,ms)=>hits.filter(h=>now-h<ms).length;
 // being hit: a poke startles, a pull hurts, three in a row knock him out
 function hurt(kind){
  const now=performance.now();hits=hits.filter(h=>now-h<8000);hits.push(now);endAct();
  dispatchEvent(new CustomEvent('avatar',{detail:{type:hits.length>=3?'ko':kind,hits:hits.length}}));
  if(hits.length>=5){play([['neutral',900],['dizzy',2600],['annoyed',900]]);ko(900,2600)}
  else if(hits.length>=3){play([['dizzy',2400],['ouch',500]]);ko(0,2400)}
  else if(kind==='pull')show('ouch',800);else show('shock',1000);
 }
 function ko(after,ms){setTimeout(()=>{face.classList.add('ko');squeak(260);setTimeout(()=>face.classList.remove('ko'),ms)},after)}
 function wake(){const now=performance.now();if(sleepy){sleepy=false;play([['shock',260],['smile_warm',900]])}if(act&&!act.forced)endAct();last=now}
 const loc=(x,y)=>{const r=disc.getBoundingClientRect();return{x:(x-r.left)/r.width*D,y:(y-r.top)/r.height*D}};
 function poke(){const n=[nose[0]*D,nose[1]*D];for(const p of pts){const w=bump(p,n[0],n[1],D*.15),dx=p.rx-n[0],dy=p.ry-n[1],l=Math.hypot(dx,dy)||1;p.vx-=dx/l*w*D*.05;p.vy-=dy/l*w*D*.05}ow=1;hurt('poke');squeak(520)}
 // a demo hand pulls the cheek once, until the visitor touches it
 function demo(force){
  if(touched&&!force)return;const r0=disc.getBoundingClientRect(),fr=face.getBoundingClientRect();
  const st=[.62*D,.42*D],en=[.95*D,.55*D],place=(x,y)=>{ghost.style.transform=`translate(${(r0.left-fr.left)+x/D*r0.width-10}px,${(r0.top-fr.top)+y/D*r0.height-6}px)`};
  let t0=null;demoOn=true;ghost.classList.add('on');
  const run=ts=>{if(touched&&!force||force&&!act){ghost.classList.remove('on','hold');demoOn=false;return}
   t0=t0||ts;const t=(ts-t0)/1000;
   if(t<.7){const e=t/.7;place(D*1.15-(D*1.15-st[0])*e,D*.9-(D*.9-st[1])*e)}
   else if(t<.9){ghost.classList.add('hold');place(st[0],st[1]);if(!grab){ptr={x:st[0],y:st[1]};grab={...ptr}}}
   else if(t<1.8){const e=Math.sin((t-.9)/.9*Math.PI/2);ptr={x:st[0]+(en[0]-st[0])*e,y:st[1]+(en[1]-st[1])*e};place(ptr.x,ptr.y)}
   else if(t<2.1){grab=null;ghost.classList.remove('hold')}
   else{ghost.classList.remove('on');ptr=null;demoOn=false;return}
   requestAnimationFrame(run)};
  requestAnimationFrame(run);
 }
 // ---- what he does when the page goes quiet: one act every few seconds
 const spot=(u,v)=>{const r=disc.getBoundingClientRect(),f=face.getBoundingClientRect();return[r.left-f.left+u*r.width,r.top-f.top+v*r.height]};
 function fx(cls,html,[u,v],dx){const e=document.createElement('span');e.className='fx '+cls;e.innerHTML=html;e.setAttribute('aria-hidden','true');
  const [x,y]=spot(u,v);e.style.left=x+'px';e.style.top=y+'px';e.style.setProperty('--dx',(dx||0)+'px');face.appendChild(e);e.addEventListener('animationend',()=>e.remove())}
 const PUFF='<svg viewBox="0 0 34 34"><path d="M17 30V12M9 28l-5-12M25 28l5-12" stroke="#111" stroke-width="4.5" stroke-linecap="round" fill="none"/><path d="M17 30V12M9 28l-5-12M25 28l5-12" stroke="#fff" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>';
 let buzz=null;
 function buzzOn(on){
  if(!on){if(buzz){try{buzz.g.gain.setTargetAtTime(0,ac.currentTime,.03);buzz.o.stop(ac.currentTime+.2)}catch(e){}buzz=null}return}
  if(buzz||!sound||!ac||ac.state!=='running')return;
  try{const o=ac.createOscillator(),l=ac.createOscillator(),lg=ac.createGain(),g=ac.createGain();o.type='sawtooth';o.frequency.value=190;l.frequency.value=23;lg.gain.value=40;
   l.connect(lg).connect(o.frequency);g.gain.value=.012;o.connect(g).connect(ac.destination);o.start();l.start();buzz={o,g}}catch(e){}
 }
 // the fly: buzzes around while his eyes follow it, lands on his nose, is blown off twice
 function flyAct(){
  const t0=performance.now(),seed=Math.random()*6,pos={u:1.3,v:-.1};let landed=false,raf=0;
  const at=()=>{const r=disc.getBoundingClientRect();return{x:r.left+pos.u*r.width,y:r.top+pos.v*r.height}};
  const move=()=>{const[x,y]=spot(pos.u,pos.v);fly.style.transform=`translate(${x-11}px,${y-11}px)`};
  const N0=[nose[0]-.005,nose[1]-.035];
  const run=now=>{
   const t=(now-t0)/1000;if(!act||act.name!=='fly'){fly.classList.remove('on','land');buzzOn(false);return}
   if(t<2.8){const a=t*2.3+seed;pos.u=.5+Math.cos(a)*.36+Math.sin(a*2.7)*.06;pos.v=.42+Math.sin(a*1.3)*.3+Math.cos(a*3.1)*.05;buzzOn(true)}
   else if(t<3.3){const e=(t-2.8)/.5;pos.u+=(N0[0]-pos.u)*e*.5;pos.v+=(N0[1]-pos.v)*e*.5}
   else if(t<4.4){pos.u=N0[0];pos.v=N0[1];if(!landed){landed=true;fly.classList.add('land');buzzOn(false)}}
   else if(t<5){const e=(t-4.4)/.6;pos.u=N0[0]+Math.sin(e*Math.PI)*.05;pos.v=N0[1]-Math.sin(e*Math.PI)*.12;fly.classList.toggle('land',e>.95)}
   else if(t<5.7){pos.u=N0[0];pos.v=N0[1]}
   else if(t<6.6){fly.classList.remove('land');buzzOn(true);const e=(t-5.7)/.9;pos.u=N0[0]+e*e*1.2;pos.v=N0[1]-e*.9}
   else{fly.classList.remove('on');buzzOn(false);return}
   move();raf=requestAnimationFrame(run)};
  fly.classList.add('on');move();raf=requestAnimationFrame(run);
  setTimeout(()=>act&&act.name==='fly'&&(fx('puff',PUFF,mouth),squeak(700)),4400);
  setTimeout(()=>act&&act.name==='fly'&&(fx('puff',PUFF,mouth),squeak(760)),5700);
  return play([[()=>lookOf(at(),0),3300],['look_d',1100],['blow',350],['look_d',850],['blow',400],['smile_warm',1000]]);
 }
 const ACTS={
  fly:flyAct,
  yawn:()=>play([['yawn_mid',450],['yawn_wide',1400],['yawn_mid',350],['idle',200]]),
  whistle:()=>{const end=play([['whistle',3000],['idle',200]]);let n=0;const iv=setInterval(()=>{if(!act||act.name!=='whistle'||n++>5)return clearInterval(iv);
   fx('note',n%2?'&#9835;':'&#9834;',[mouth[0]+.12,mouth[1]-.04],18+Math.random()*24)},450);return end},
  shifty:()=>play([['look_l',450],['look_r',450],['look_l',350],['look_r',350],['idle',200]]),
  eyeroll:()=>play([['eyeroll',1200],['neutral',500]]),
  tug:()=>{demo(true);return performance.now()+2300},
 };
 let lastName='',beat=0;
 function startAct(now,forced){
  const q=new URLSearchParams(location.search).get('act'),names=Object.keys(ACTS).filter(n=>n!==lastName);
  const name=forced||ACTS[q]&&q||names[Math.floor(Math.random()*names.length)];lastName=name;
  act={name,forced:!!forced,end:now+9e9};act.end=ACTS[name]();
  dispatchEvent(new CustomEvent('avatar',{detail:{type:'act',name}}));
 }
 function endAct(){if(!act)return;const n=act.name;act=null;lastAct=performance.now();pulses=pulses.filter(q=>q.from>performance.now()+9e9);
  if(n==='fly'){fly.classList.remove('on','land');buzzOn(false)}if(n==='tug'){grab=null;ghost.classList.remove('on','hold');demoOn=false}}
 if(!still){
  // the page can ask for a gesture: dispatchEvent(new CustomEvent('gesture',{detail:'whistle'}))
  addEventListener('gesture',e=>{const name=e.detail;clearInterval(beat);touched=true;pulses=[];endAct();last=performance.now();
   if(name==='ko'){let n=0;hits=[];poke();beat=setInterval(()=>{poke();if(++n>1)clearInterval(beat)},420)}
   else if(ACTS[name]){LATER.forEach(load);startAct(performance.now(),name)}});
  let moved=false,down=null,sy=scrollY,st=performance.now();
  addEventListener('pointermove',e=>{
   wake();if(demoOn&&(!touched||act))return;ptr=loc(e.clientX,e.clientY);if(e.pointerType==='mouse')cur={x:e.clientX,y:e.clientY};
   const r=disc.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
   tilt.tx=Math.max(-8,Math.min(8,(e.clientX-cx)/innerWidth*16));tilt.ty=Math.max(-6,Math.min(6,-(e.clientY-cy)/innerHeight*12));
   if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)moved=true;
  },{passive:true});
  document.addEventListener('pointerleave',()=>{cur=null});
  // hover on marked elements shows that frame: data-avatar="smirk"
  document.addEventListener('pointerover',e=>{const el=e.target.closest&&e.target.closest('[data-avatar]');tag=el?el.dataset.avatar:null;if(tag)load(tag)});
  // fast scroll -> a short "ooh"
  addEventListener('scroll',()=>{wake();const now=performance.now(),v=Math.abs(scrollY-sy)/Math.max(16,now-st);sy=scrollY;st=now;
   if(v>3&&!busy(now))show('ooh',700)},{passive:true});
  addEventListener('keydown',wake);addEventListener('touchstart',wake,{passive:true});
  hit.addEventListener('pointerenter',()=>{touched=true;hover=true});
  hit.addEventListener('pointerleave',()=>{hover=false});
  hit.addEventListener('pointerdown',e=>{touched=true;hit.setPointerCapture(e.pointerId);ptr=loc(e.clientX,e.clientY);grab={...ptr};down=[e.clientX,e.clientY];moved=false;squeak(440)});
  const up=()=>{if(grab&&moved){squeak(330);if(Math.hypot(ptr.x-grab.x,ptr.y-grab.y)>D*.12)hurt('pull')}grab=null;down=null};
  hit.addEventListener('pointerup',up);hit.addEventListener('pointercancel',up);
  hit.addEventListener('click',e=>{if(moved){moved=false;return}poke()});
  sndB.addEventListener('click',()=>{sound=!sound;sndB.setAttribute('aria-pressed',sound);sndB.textContent='Sound: '+(sound?'on':'off')});
  const go=()=>{if(!build())return;FIRST.forEach(load);setTimeout(()=>LATER.forEach(load),1500);
   show('smile_warm',1300);requestAnimationFrame(step);setTimeout(demo,1400)};
  img.complete?go():img.addEventListener('load',go);
  const ro=new ResizeObserver(()=>{if(ctx)build()});ro.observe(disc);
 }
}
