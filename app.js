{
const $=i=>document.getElementById(i),R=Math.PI/180,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),EYE=1.58;
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
// ---- where a visitor can stand (E, N rectangles in metres, with floor height) ----
const ZONES=[[.8,1.5,.25,4.95,0],[1.05,3.6,.1,1.35,0],[3.0,3.62,.1,5.0,0],[.9,3.62,4.78,5.05,0],[1.45,2.55,4.78,5.75,0],[2.12,2.6,5.3,8.0,0],[.62,2.6,7.35,7.9,0],[.62,.95,5.55,7.9,0],
 [1.98,4.5,-1.38,.35,'s'],[1.98,2.55,-4.7,-.4,.31],[4.05,4.5,-4.7,-.4,.31]];
const level=n=>n>-.18?0:n>-.42?.155:.31;
const inside=(e,n)=>ZONES.some(z=>e>=z[0]&&e<=z[1]&&n>=z[2]&&n<=z[3]);
const nearest=(e,n)=>{let b=null;for(const z of ZONES){const p=[clamp(e,z[0],z[1]),clamp(n,z[2],z[3])],d=Math.hypot(p[0]-e,p[1]-n);if(!b||d<b.d)b={d,p}}return b.p};
// ---- tour stops: position, heading, pitch, caption ----
const TOUR=[[[3.42,.55],-27,-7,'Kitchen. The stone island is about 3 m long, with seating for four.'],[[1.1,1.0],14,-9,'Working side of the island: range, prep space and sink within a few steps.'],[[1.35,4.9],38,-10,'Living room, with sliding doors to the north-facing patio.'],[[1.0,7.75],146,-7,'Looking back from the patio doors along the whole main floor.'],[[3.35,4.85],196,-5,'Past the open stair and island towards the dining room.'],[[4.25,.1],213,-8,'Dining room, a step above the kitchen, facing 23rd Avenue.']];
const ROOMS=[['Living',2.3,6.9],['Kitchen',1.9,.75],['Dining',3.2,-2.7]];
const UP=[[16,'Primary bedroom'],[17,'Primary bedroom'],[18,'Ensuite'],[19,'Bedroom'],[21,'Bedroom'],[23,'Bathroom'],[14,'Powder room'],[25,'Patio and yard'],[0,'From the street']];
let S,cam={e:TOUR[0][0][0],n:TOUR[0][0][1],h:EYE,yaw:TOUR[0][1]*R,pitch:TOUR[0][2]*R},fly=null,tour=-1,tourT=0,shot=null,mix=0,inf=0,measuring=false,marks=[],keys={},dirty=true,lastPlan='';
const c=$('c'),say=t=>{$('say').textContent=t||''},press=(b,v)=>$(b).setAttribute('aria-pressed',v);
const near=(a,b)=>{let d=(b-a)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return a+d};
function goTo(e,n,yaw,pitch,ms=1300){if(still)ms=1;fly={t0:performance.now(),ms,a:{...cam},b:{e,n,h:level(n)+EYE,yaw:near(cam.yaw,yaw),pitch}}}
function focal(){const a=c.width/c.height;return a>1?.56:.56+(1-a)*.42}
function camera(){
  if(shot){const k=shot.c,W=c.width,H=c.height,ph=687/1024,s=Math.max(W,H/ph),ox=(k.cx-.5)*2*s/W,oy=(ph/2-k.cy)*2*s/H;return {p:k.C,yaw:0,pitch:0,R:k.R,f:k.f*s/W,ox,oy,s:[s/W,s*ph/H]}}
  return {p:[cam.e,cam.n,cam.h],yaw:cam.yaw,pitch:cam.pitch,f:focal()}
}
// ---- measuring ----
const fmt=m=>{const i=Math.round(m*39.3701);return `about ${Math.floor(i/12)}′ ${i%12}″ (${m.toFixed(2)} m)`};
function drawMarks(s){
  const g=s.gl;g.disable(g.DEPTH_TEST);const b=s.basis,eye=s.eyeP,disc=(p,r,col)=>{const d=Math.hypot(...V.sub(p,eye)),q=r*d,o=[],f=t=>p.map((v,i)=>v+q*(b.r[i]*Math.cos(t)+b.u[i]*Math.sin(t)));for(let i=0;i<20;i++)o.push(p,f(i*Math.PI/10),f((i+1)*Math.PI/10));s.prim(g.TRIANGLES,o,col)};
  if(marks.length===2){const [p,q]=marks,l=V.sub(q,p);for(const [w,col] of [[.007,[0,0,0,1]],[.0042,[1,.9,0,1]]]){const n=V.norm(V.cross(l,V.sub(p,eye))),a=w*Math.hypot(...V.sub(p,eye)),z=w*Math.hypot(...V.sub(q,eye));const P=(v,k)=>v.map((x,i)=>x+n[i]*k);s.prim(g.TRIANGLES,[P(p,a),P(p,-a),P(q,z),P(q,z),P(p,-a),P(q,-z)],col)}}
  for(const p of marks){disc(p,.013,[0,0,0,1]);disc(p,.0095,[1,.9,0,1])}
  g.enable(g.DEPTH_TEST);
}
function pick(x,y){const r=c.getBoundingClientRect(),k=camera(),d=S.ray(k,(x-r.left)/r.width,(y-r.top)/r.height);return {h:S.hit(k.p,d),d,p:k.p}}
function tap(x,y){
  if(shot)return;const {h,d,p}=pick(x,y);
  if(measuring){if(!h)return;if(marks.length===2)marks=[];marks.push(h.p);say(marks.length===2?fmt(Math.hypot(...V.sub(marks[0],marks[1])))+'. Tap again to start over.':'Now tap the second point.');dirty=true;return}
  stopTour();let t=h&&/^(floor|dfloor|step_t)/.test(h.n)?h.p:null;
  if(!t){const L=Math.hypot(d[0],d[1])||1,far=h?Math.max(.4,Math.hypot(h.p[0]-p[0],h.p[1]-p[1])-.9):1.5;t=[p[0]+d[0]/L*Math.min(far,3),p[1]+d[1]/L*Math.min(far,3)]}
  const q=nearest(t[0],t[1]);goTo(q[0],q[1],cam.yaw,cam.pitch,900);say('');
}
// ---- modes ----
function stopTour(){if(tour>=0){tour=-1;press('bTour',false);say('')}}
function stop(i){tour=i;const [p,y,t,s]=TOUR[i];goTo(p[0],p[1],y*R,t*R,2600);tourT=performance.now()+7600;say(s)}
function leavePhoto(){if(!shot)return;const k=shot.c,f=k.R[2],q=nearest(k.C[0],k.C[1]);cam.yaw=Math.atan2(f[0],f[1]);cam.pitch=Math.asin(clamp(f[2],-1,1));cam.e=q[0];cam.n=q[1];cam.h=level(q[1])+EYE;shot=null;fly=null;$('shots').classList.remove('on');press('bPhoto',false);say('');dirty=true}
function setMeasure(v){measuring=v;marks=[];press('bMeas',v);c.classList.toggle('measure',v);say(v?'Tap two points to measure between them.':'');dirty=true}
const cache={};
function openShot(i){const k=S.d.cams.find(x=>x.i===i);shot={c:k,t:null};[...$('strip').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.i==i));
  const use=t=>{if(shot&&shot.c===k){shot.t=t;dirty=true}};if(cache[i])use(cache[i]);else{const m=new Image;m.onload=()=>use(cache[i]=S.texture(m,false));m.src=`p/${String(i).padStart(2,'0')}.jpg`}dirty=true}
$('bTour').onclick=()=>{leavePhoto();setMeasure(false);if(tour>=0)stopTour();else{press('bTour',true);stop(0)}};
$('bPhoto').onclick=()=>{if(shot)return leavePhoto();stopTour();setMeasure(false);$('shots').classList.add('on');press('bPhoto',true);mix=0;$('mix').value=0;let b=null;for(const k of S.d.cams){const d=Math.hypot(k.C[0]-cam.e,k.C[1]-cam.n)+(1-Math.sin(cam.yaw)*k.R[2][0]-Math.cos(cam.yaw)*k.R[2][1]);if(!b||d<b.d)b={d,i:k.i}}openShot(b.i)};
$('mix').oninput=e=>{mix=e.target.value/100;dirty=true};
$('bMeas').onclick=()=>{leavePhoto();stopTour();setMeasure(!measuring)};
$('bInf').onclick=()=>{inf=inf?0:1;press('bInf',!!inf);if(inf&&tour<0&&!measuring&&!shot)say('Blue areas were not visible in any photo. Plain-coloured furniture is modelled.');else if(!inf&&tour<0&&!measuring)say('');dirty=true};
$('bFull').onclick=()=>{(document.fullscreenElement?document.exitFullscreen():$('view').requestFullscreen()).catch(()=>say('Full screen is not available here.'))};
document.addEventListener('fullscreenchange',()=>press('bFull',!!document.fullscreenElement));
// ---- pointer: drag to look, two fingers to walk, tap to go ----
const P=new Map();let moved=0;
c.addEventListener('pointerdown',e=>{c.focus({preventScroll:true});c.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);if(P.size===1)moved=0;c.classList.add('drag')});
c.addEventListener('pointermove',e=>{const a=P.get(e.pointerId);if(!a)return;const dx=e.clientX-a[0],dy=e.clientY-a[1];P.set(e.pointerId,[e.clientX,e.clientY]);moved+=Math.abs(dx)+Math.abs(dy);if(shot||moved<6)return;fly=null;stopTour();
  if(P.size>1){walk(-dy*-.006,-dx*.006);return}const k=1/(focal()*c.clientWidth);cam.yaw-=dx*k;cam.pitch=clamp(cam.pitch+dy*k,-1.1,1.0);dirty=true});
const up=e=>{if(!P.delete(e.pointerId))return;if(!P.size)c.classList.remove('drag');if(moved<6&&e.type==='pointerup'&&!P.size)tap(e.clientX,e.clientY)};c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);
function walk(f,s){const sy=Math.sin(cam.yaw),cy=Math.cos(cam.yaw),e=cam.e+sy*f+cy*s,n=cam.n+cy*f-sy*s;if(inside(e,n)){cam.e=e;cam.n=n}else if(inside(e,cam.n))cam.e=e;else if(inside(cam.e,n))cam.n=n;else if(!inside(cam.e,cam.n))[cam.e,cam.n]=nearest(e,n);dirty=true}
const KEY={KeyW:'f',ArrowUp:'f',KeyS:'b',ArrowDown:'b',KeyA:'l',KeyD:'r',ArrowLeft:'tl',ArrowRight:'tr',KeyQ:'tl',KeyE:'tr'};
c.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const k=KEY[e.code];if(k){if(!shot){keys[k]=1;fly=null;stopTour()}e.preventDefault()}});
addEventListener('keyup',e=>{const k=KEY[e.code];if(k)keys[k]=0});addEventListener('blur',()=>keys={});
addEventListener('keydown',e=>{if(e.key==='Escape'){leavePhoto();stopTour();setMeasure(false)}});
// ---- plan ----
function plan(){const r=(a,b,d,e,f)=>`<rect x="${a}" y="${-e}" width="${b-a}" height="${e-d}" fill="${f}"/>`;
  $('plan').innerHTML=r(0,4.72,0,8.34,'var(--plane)')+r(1.7,4.72,-5,0,'var(--plane)')+r(0,.65,0,5.23,'var(--soft)')+r(1.67,2.635,1.52,4.59,'var(--soft)')+r(3.83,4.72,1.08,4.6,'color-mix(in srgb,var(--soft) 45%,transparent)')+r(2.74,3.5,5.62,8.04,'color-mix(in srgb,var(--soft) 45%,transparent)')
  +`<ellipse cx="3.363" cy="2.637" rx=".546" ry=".927" fill="color-mix(in srgb,var(--soft) 45%,transparent)"/><path d="M.63 -8.34H4.13M1.84 5H4.65" stroke="var(--ink)" stroke-width=".1"/>`
  +'<g id="me"><path d="M0 0L-.75 -1.5A1.7 1.7 0 0 1 .75 -1.5Z" fill="#ffe600" fill-opacity=".75"/><circle r=".27" fill="var(--ink)" stroke="var(--bg)" stroke-width=".09"/></g>'}
$('plan').addEventListener('click',e=>{const s=$('plan'),q=new DOMPoint(e.clientX,e.clientY).matrixTransform(s.getScreenCTM().inverse()),p=nearest(q.x,-q.y);leavePhoto();stopTour();goTo(p[0],p[1],cam.yaw,cam.pitch,1100)});
$('plan').addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;e.preventDefault();leavePhoto();stopTour();const i=TOUR.reduce((b,t,j)=>Math.hypot(t[0][0]-cam.e,t[0][1]-cam.n)<Math.hypot(TOUR[b][0][0]-cam.e,TOUR[b][0][1]-cam.n)?j:b,0),t=TOUR[(i+1)%TOUR.length];goTo(t[0][0],t[0][1],t[1]*R,t[2]*R)});
// ---- frame loop ----
let last=0;
function frame(t){
  requestAnimationFrame(frame);const dt=Math.min(.05,(t-last)/1000);last=t;
  const w=Math.round(c.clientWidth*Math.min(devicePixelRatio||1,2)),h=Math.round(c.clientHeight*Math.min(devicePixelRatio||1,2));if(!w||!h)return;if(c.width!==w||c.height!==h){c.width=w;c.height=h;dirty=true}
  if(fly){const k=clamp((performance.now()-fly.t0)/fly.ms,0,1),q=k*k*(3-2*k);for(const i in fly.b)cam[i]=fly.a[i]+(fly.b[i]-fly.a[i])*q;if(k>=1)fly=null;dirty=true}
  else if(!shot){const f=(keys.f||0)-(keys.b||0),s=(keys.r||0)-(keys.l||0),q=(keys.tr||0)-(keys.tl||0);if(f||s)walk(f*dt*1.7,s*dt*1.4);if(q){cam.yaw+=q*dt*1.3;dirty=true}
    const g=level(cam.n)+EYE;if(Math.abs(g-cam.h)>.002){cam.h+=(g-cam.h)*Math.min(1,dt*7);dirty=true}}
  if(tour>=0&&performance.now()>tourT)stop((tour+1)%TOUR.length);
  if(!dirty&&!S.dirty)return;dirty=S.dirty=false;const k=camera();S.eyeP=k.p;
  S.draw(k,{inferred:inf,photo:shot&&shot.t&&mix>0?{t:shot.t,k:mix,s:k.s}:null,marks:marks.length?drawMarks:null});
  const e=shot?shot.c.C[0]:cam.e,n=shot?shot.c.C[1]:cam.n,y=shot?Math.atan2(shot.c.R[2][0],shot.c.R[2][1]):cam.yaw,tr=`translate(${e.toFixed(2)} ${(-n).toFixed(2)}) rotate(${(y/R).toFixed(1)})`;if(tr!==lastPlan){$('me').setAttribute('transform',tr);lastPlan=tr}
}
// ---- loading ----
const FILES=[['scene.json',524],['atlas0.jpg',830],['atlas1.jpg',805],['cover0.png',20],['cover1.png',15],['splats.json',186]];
async function load(){
  const got=FILES.map(()=>0),all=FILES.reduce((a,f)=>a+f[1]*1024,0),tick=()=>{$('lb').style.width=Math.min(100,got.reduce((a,b)=>a+b)/all*100)+'%'};
  const B=await Promise.all(FILES.map(async([f],i)=>{const r=await fetch(f);if(!r.ok&&f==='splats.json')return new Blob;if(!r.ok)throw new Error(f+' did not load');const rd=r.body.getReader(),o=[];for(;;){const {done,value}=await rd.read();if(done)break;o.push(value);got[i]+=value.length;tick()}return new Blob(o)}));
  S=new Scene(c,JSON.parse(await B[0].text()));const img=b=>new Promise((r,j)=>{const u=URL.createObjectURL(b),m=new Image;m.onload=()=>{r(m);URL.revokeObjectURL(u)};m.onerror=j;m.src=u});
  const I=await Promise.all([1,2,3,4].map(i=>img(B[i])));S.T0=S.texture(I[0]);S.T1=S.texture(I[1]);S.C0=S.texture(I[2],false);S.C1=S.texture(I[3],false);
  if(B[5].size)S.setSplats(Uint8Array.from(atob(JSON.parse(await B[5].text()).data),x=>x.charCodeAt(0)).buffer);
  $('strip').innerHTML=S.d.cams.map(k=>`<button data-i="${k.i}" aria-label="Photo ${k.i}" aria-pressed="false" style="background-image:url(p/${String(k.i).padStart(2,'0')}.jpg)"></button>`).join('');$('strip').onclick=e=>{const b=e.target.closest('button');if(b)openShot(+b.dataset.i)};
  cam.h=level(cam.n)+EYE;$('load').remove();say(matchMedia('(pointer:coarse)').matches?'Drag to look around. Tap where you want to go.':'Drag to look. Click the floor to move, or walk with W A S D.');setTimeout(()=>{if($('say').textContent.startsWith('Drag'))say('')},9000);requestAnimationFrame(frame);
  window.tourDebug={cam,get S(){return S},goTo,openShot,set mix(v){mix=v;dirty=true}};
}
plan();$('up').innerHTML=UP.map(([i,t])=>`<figure><img loading="lazy" src="p/${String(i).padStart(2,'0')}.jpg" alt="${t}"><figcaption>${t}</figcaption></figure>`).join('');
const slide=d=>$('up').scrollBy({left:d*$('up').firstElementChild.offsetWidth,behavior:still?'auto':'smooth'});$('prev').onclick=()=>slide(-1);$('next').onclick=()=>slide(1);$('up').onkeydown=e=>{if(e.key==='ArrowRight'){slide(1);e.preventDefault()}if(e.key==='ArrowLeft'){slide(-1);e.preventDefault()}};
load().catch(e=>{$('lt').textContent=/WebGL2/.test(e.message)?'This browser cannot show 3D graphics. Try a recent version of Chrome, Safari or Edge.':'The walkthrough could not load. Reload the page to try again.';console.error(e)});
}
