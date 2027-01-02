// Pomniki, fontanny, place zabaw, ławki i inne małe obiekty z OpenStreetMap: kafle gałęzi polska-detale (scripts/detale.py).
// Miejsce i rodzaj są z mapy. Kształt jest typowy dla rodzaju, bo mapa nie zna wyglądu konkretnego pomnika.
import {colourOf} from './barwy.js?v=152';
const TAU=Math.PI*2;
// at: punkty obiektu, z których wystarczy jeden w pobliżu (te same kafle mają też tory, patrz tory.js)
export function createDetails({base,fetchJson,cache=null,version='',name='detale',at=o=>[[o[1],o[2]]]}){
  let list=null,asking=null,fail=0;
  return async(origin,radius=430)=>{
    if(!base||Date.now()<fail)return [];
    try{list=await(asking||=fetchJson(`${base}/spis.json?v=${version}`,{timeout:9000}))}catch(e){asking=null;fail=Date.now()+12e4;return []}
    const z=2**list.z,X=l=>Math.floor((l+180)/360*z),Y=l=>Math.floor((1-Math.asinh(Math.tan(l*Math.PI/180))/Math.PI)/2*z),kx=Math.cos(origin[1]*Math.PI/180)*111320,a=radius/kx,b=radius/110574,want=[];
    for(let x=X(origin[0]-a);x<=X(origin[0]+a);x++)for(let y=Y(origin[1]+b);y<=Y(origin[1]-b);y++)if(list.k[x]?.includes(y))want.push(`${list.z}/${x}/${y}`);
    const get=p=>{const load=()=>fetchJson(`${base}/${p}.json?v=${version}`,{timeout:12000});return cache?cache.get(`${name}/${version}/${p}`,load,90*864e5).then(q=>q.data):load()};
    return (await Promise.allSettled(want.map(get))).filter(q=>q.status==='fulfilled').flatMap(q=>q.value).filter(o=>at(o).some(q=>Math.hypot((q[0]-origin[0])*kx,(q[1]-origin[1])*110574)<radius));
  };
}
/** Jaki kształt ma pomnik: z tagów memorial, artwork_type i nazwy. */
export function monumentShape(t){
  const s=[t.memorial,t['memorial:type'],t.artwork_type].filter(Boolean).join(' '),n=(t.name||'').toLowerCase();
  if(/bust/.test(s)||/popiersie/.test(n))return 'bust';if(/obelisk/.test(s)||/obelisk/.test(n))return 'obelisk';if(/column/.test(s)||/kolumna/.test(n))return 'column';
  if(/cross/.test(s)||/krzyż/.test(n))return 'cross';if(/stone|stele|boulder/.test(s)||/głaz|kamień/.test(n))return 'stone';if(/tank/.test(s)||/czołg/.test(n))return 'tank';
  if(/statue/.test(s))return 'statue';if(/sculpture|installation/.test(s))return 'sculpture';
  return /figura|matk[ai] bosk|św\. |święt|jan(a)? pawł|piłsudsk|kościuszk|mickiewicz|chrobr|kopernik|chopin/.test(n)?'statue':'stele';
}
/** m: Mesher; rysuje proste bryły z trójkątów. */
export const kit=m=>{
  const ring=(c,r,y,n,rot=0)=>Array.from({length:n},(_,i)=>[c[0]+Math.cos(i/n*TAU+rot)*r,y,c[1]+Math.sin(i/n*TAU+rot)*r]);
  const tube=(c,r0,r1,y0,y1,col,n=10,top=true,rot=0)=>{const a=ring(c,r0,y0,n,rot),b=ring(c,r1,y1,n,rot);for(let i=0;i<n;i++){const j=(i+1)%n;m.quad(a[i],a[j],b[j],b[i],col);if(top&&r1>.01)m.tri([c[0],y1,c[1]],b[j],b[i],col)}};
  const limb=(p,q,r0,r1,col,n=6)=>{ // walec między dwoma punktami w przestrzeni
    const d=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],l=Math.hypot(...d)||1,w=d.map(v=>v/l),s=Math.abs(w[1])>.9?[1,0,0]:[0,1,0];let u=[w[1]*s[2]-w[2]*s[1],w[2]*s[0]-w[0]*s[2],w[0]*s[1]-w[1]*s[0]];const k=Math.hypot(...u);u=u.map(v=>v/k);const v=[w[1]*u[2]-w[2]*u[1],w[2]*u[0]-w[0]*u[2],w[0]*u[1]-w[1]*u[0]];
    const at=(o,r,i)=>[0,1,2].map(a=>o[a]+(u[a]*Math.cos(i/n*TAU)+v[a]*Math.sin(i/n*TAU))*r);for(let i=0;i<n;i++)m.quad(at(p,r0,i),at(p,r0,i+1),at(q,r1,i+1),at(q,r1,i),col);if(r1>.3)for(let i=0;i<n;i++){m.tri(p,at(p,r0,i),at(p,r0,i+1),col);m.tri(q,at(q,r1,i+1),at(q,r1,i),col)}};
  const ball=(c,rx,ry,col,n=8)=>{const P=(i,j)=>{const f=i/5*Math.PI,g=j/n*TAU;return [c[0]+Math.sin(f)*Math.cos(g)*rx,c[1]+Math.cos(f)*ry,c[2]+Math.sin(f)*Math.sin(g)*rx]};for(let i=0;i<5;i++)for(let j=0;j<n;j++)m.quad(P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1),col)};
  return {tube,limb,ball,box:(c,u,len,wid,y0,y1,col)=>m.box(c[0],c[1],u,len,wid,y0,y1,col)};
};
const STONE='#a7a39a',GRANITE='#77777a',BRONZE='#4f5a4c',WOOD='#8a5f3c',STEEL='#8f959b';
// postać z brązu: u = w którą stronę patrzy
function figure(k,c,u,y,h,col=BRONZE){
  const s=h/1.8,v=[-u[1],u[0]],P=(f,r,t)=>[c[0]+(u[0]*f+v[0]*r)*s,y+t*s,c[1]+(u[1]*f+v[1]*r)*s];
  k.limb(P(.04,-.12,0),P(0,-.1,.9),.1*s,.13*s,col);k.limb(P(-.08,.12,0),P(0,.1,.9),.1*s,.13*s,col); // nogi
  k.limb(P(-.05,0,.5),P(0,0,1.45),.27*s,.2*s,col,8);k.limb(P(0,0,1.4),P(0,0,1.52),.2*s,.08*s,col,8); // płaszcz i barki
  k.limb(P(0,-.24,1.42),P(.06,-.3,.95),.075*s,.06*s,col);k.limb(P(0,.24,1.42),P(.14,.27,1.12),.075*s,.06*s,col);k.limb(P(.14,.27,1.12),P(.34,.14,1.2),.06*s,.05*s,col); // ręce
  k.ball(P(.02,0,1.67),.115*s,.145*s,col);
}
function monument(k,c,u,t,size){
  const kind=monumentShape(t),H=parseFloat(t.height),big=Math.max(1,Math.min(1.5,size/6));
  if(kind==='tank'){tank(k,c,u);return}
  if(size>5){k.box(c,u,Math.min(size,9),Math.min(size,9),.03,.16,'#9d988e');} // plac wokół większego pomnika
  if(kind==='stone'){k.tube(c,.95,.8,.05,.5,GRANITE,7);k.tube(c,.8,.35,.5,1.25,GRANITE,7);k.box([c[0]+u[0]*.72,c[1]+u[1]*.72],u,.05,.6,.45,.85,'#b9b2a0');return}
  if(kind==='obelisk'||kind==='column'){const h=Math.max(3,Math.min(30,H||6.5));k.box(c,u,2.4,2.4,.05,.45,STONE);k.box(c,u,1.6,1.6,.45,1.5,STONE);
    if(kind==='column'){k.tube(c,.42,.36,1.5,h-.35,STONE,14);k.box(c,u,1.1,1.1,h-.35,h,STONE);figure(k,c,u,h,Math.min(3,1.6+h*.06))}else{k.tube(c,.62,.4,1.5,h-.7,STONE,4,true,Math.atan2(u[1],u[0])+Math.PI/4);k.tube(c,.4,.01,h-.7,h,STONE,4,false,Math.atan2(u[1],u[0])+Math.PI/4)}return}
  if(kind==='cross'){const h=Math.max(2.5,Math.min(20,H||4.2));k.box(c,u,1.6,1.6,.05,.6,STONE);k.box(c,u,.24,.3,.6,h,GRANITE);k.box(c,u,.24,h*.42,h*.68,h*.68+.3,GRANITE);return}
  if(kind==='stele'){const h=Math.max(1.8,Math.min(8,H||2.9))*big;k.box(c,u,1.9*big,2.6*big,.05,.35,STONE);k.box(c,u,.55,1.5*big,.35,h,GRANITE);k.box([c[0]+u[0]*.3,c[1]+u[1]*.3],u,.04,.95*big,h*.5,h*.8,'#b3a888');return}
  const ped=kind==='bust'?1.5:kind==='sculpture'?.5:1.9*big;k.box(c,u,2.3*big,2.3*big,.05,.3,STONE);k.box(c,u,1.35*big,1.35*big,.3,ped,STONE);k.box(c,u,1.5*big,1.5*big,ped,ped+.12,STONE);
  k.box([c[0]+u[0]*.7*big,c[1]+u[1]*.7*big],u,.04,.8,ped*.45,ped*.8,'#8c7b4e'); // tablica
  if(kind==='bust'){k.limb([c[0],ped+.1,c[1]],[c[0],ped+.5,c[1]],.3,.22,BRONZE,8);k.ball([c[0]+u[0]*.03,ped+.72,c[1]+u[1]*.03],.17,.21,BRONZE);return}
  if(kind==='sculpture'){const h=Math.max(1.2,Math.min(9,H||2.6));k.limb([c[0]-u[0]*.3,ped,c[1]-u[1]*.3],[c[0]+u[0]*.25,ped+h*.62,c[1]+u[1]*.25],.28,.2,BRONZE,8);k.limb([c[0]+u[0]*.25,ped+h*.6,c[1]+u[1]*.25],[c[0]-u[0]*.1,ped+h,c[1]-u[1]*.1],.2,.07,BRONZE,8);k.ball([c[0]+u[0]*.1,ped+h*.55,c[1]+u[1]*.1],.34,.3,BRONZE);return}
  figure(k,c,u,ped+.12,Math.max(1.9,Math.min(7,(H||0)-ped>1.2?H-ped:2.5*big)));
}
function tank(k,c,u){const v=[-u[1],u[0]],G='#5b6246',at=(f,r)=>[c[0]+u[0]*f+v[0]*r,c[1]+u[1]*f+v[1]*r];k.box(c,u,7.4,4.2,.03,.7,STONE);for(const s of [-1.25,1.25])k.box(at(0,s),u,5.9,.55,.7,1.55,'#3d4036');k.box(c,u,6,2.1,1.1,1.95,G);k.tube(at(.3,0),1.15,.85,1.95,2.65,G,10);k.limb([at(1.1,0)[0],2.3,at(1.1,0)[1]],[at(5,0)[0],2.55,at(5,0)[1]],.1,.08,G)}
function cross(k,c,u,t){const wood=!/stone|metal/.test(t.material||''),h=Math.max(2.2,Math.min(12,parseFloat(t.height)||3.6)),col=wood?'#6b4a31':/metal/.test(t.material)?'#55585b':STONE;k.box(c,u,.7,.7,.03,.35,STONE);k.box(c,u,.16,.18,.35,h,col);k.box(c,u,.16,h*.44,h*.7,h*.7+.18,col)}
function shrine(k,c,u,t){const h=3;k.box(c,u,1.3,1.3,.03,.25,STONE);k.box(c,u,.95,.95,.25,h*.72,'#e6dfce');k.box([c[0]+u[0]*.47,c[1]+u[1]*.47],u,.06,.5,h*.38,h*.64,'#39424c');figure(k,[c[0]+u[0]*.46,c[1]+u[1]*.46],u,h*.39,.6,'#d8d2c4');k.tube(c,.86,.01,h*.72,h,'#7b3f31',4,false,Math.atan2(u[1],u[0])+Math.PI/4);k.box(c,u,.05,.06,h-.05,h+.45,'#4c4f52');k.box(c,u,.05,.28,h+.2,h+.26,'#4c4f52')}
// urządzenia placu zabaw
const TOY={
  swing(k,c,u){const v=[-u[1],u[0]],P=(a,b,y)=>[c[0]+v[0]*a+u[0]*b,y,c[1]+v[1]*a+u[1]*b];for(const s of [-1.7,1.7])for(const d of [-.9,.9])k.limb(P(s,d,0),P(s,0,2.3),.06,.06,'#c8453a');k.limb(P(-1.8,0,2.3),P(1.8,0,2.3),.06,.06,'#c8453a');for(const s of [-.8,.8]){for(const q of [-.2,.2])k.limb(P(s+q,0,2.3),P(s+q,.12,.55),.015,.015,STEEL,4);const p=P(s,.12,0);k.box([p[0],p[2]],v,.5,.2,.5,.55,'#2f3338')}},
  slide(k,c,u){const v=[-u[1],u[0]],P=(a,b,y)=>[c[0]+u[0]*a+v[0]*b,y,c[1]+u[1]*a+v[1]*b];for(const a of [-1.9,-.9])for(const b of [-.5,.5])k.limb(P(a,b,0),P(a,b,2.5),.06,.06,WOOD);k.box([P(-1.4,0,0)[0],P(-1.4,0,0)[2]],u,1.1,1.1,1.25,1.35,WOOD);k.tube([P(-1.4,0,0)[0],P(-1.4,0,0)[2]],.95,.01,2.5,3.1,'#3e7fb5',4,false,Math.atan2(u[1],u[0])+Math.PI/4);
    for(let i=0;i<5;i++)k.limb(P(-2.35+i*.09,-.35,.2+i*.25),P(-2.35+i*.09,.35,.2+i*.25),.03,.03,STEEL,4);const q=[[-.85,1.3],[1.3,.35],[2,.28]];for(let i=1;i<3;i++){const [a,y]=q[i-1],[b,z]=q[i];k.quad(P(a,-.27,y),P(b,-.27,z),P(b,.27,z),P(a,.27,y),'#e3b32f');for(const s of [-.27,.27])k.quad(P(a,s,y),P(b,s,z),P(b,s,z+.18),P(a,s,y+.18),'#d39a1d')}},
  seesaw(k,c,u){const P=(a,y)=>[c[0]+u[0]*a,y,c[1]+u[1]*a];k.tube(c,.16,.1,0,.5,STEEL,8);k.limb(P(-1.5,.32),P(1.5,.72),.07,.07,'#3f8f58');for(const s of [-1.2,1.2])k.limb(P(s,.52+s*.13),P(s,.85+s*.13),.03,.03,STEEL,4)},
  springy(k,c,u){k.tube(c,.1,.1,0,.4,STEEL,6);k.box(c,u,.75,.2,.4,.75,'#e0702f');k.box([c[0]+u[0]*.3,c[1]+u[1]*.3],u,.2,.18,.75,1.05,'#e0702f')},
  roundabout(k,c){k.tube(c,.85,.85,.15,.25,'#3e7fb5',12);k.tube(c,.05,.05,.25,.95,STEEL,6);k.tube(c,.4,.4,.9,.95,'#c8453a',10)},
  climb(k,c,u){const v=[-u[1],u[0]],P=(a,b,y)=>[c[0]+u[0]*a+v[0]*b,y,c[1]+u[1]*a+v[1]*b];for(const a of [-1,1])for(const b of [-.9,.9])k.limb(P(a,b,0),P(a*.55,b*.55,2.3),.05,.05,'#c8453a');for(const y of [.7,1.4,2.2]){const f=1-.45*y/2.3;for(const a of [-1,1]){k.limb(P(a*f,-.9*f,y),P(a*f,.9*f,y),.035,.035,STEEL,4);k.limb(P(-f,a*.9*f,y),P(f,a*.9*f,y),.035,.035,STEEL,4)}}},
  sandpit(k,c,u){k.box(c,u,2.6,2.6,.03,.1,'#d9c08c');const v=[-u[1],u[0]];for(const s of [-1.3,1.3]){k.box([c[0]+v[0]*s,c[1]+v[1]*s],u,2.8,.2,.03,.32,WOOD);k.box([c[0]+u[0]*s,c[1]+u[1]*s],v,2.8,.2,.03,.32,WOOD)}},
};
export const toyOf=s=>/swing|basket/.test(s)?'swing':/slide|structure|playhouse/.test(s)?'slide':/seesaw/.test(s)?'seesaw':/spring/.test(s)?'springy':/roundabout|carousel|spinner/.test(s)?'roundabout':/sand/.test(s)?'sandpit':/climb|net|monkey|bar|balance|teenshelter/.test(s)?'climb':'springy';
const area=r=>{let s=0;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length];s+=a[0]*b[1]-b[0]*a[1]}return Math.abs(s/2)};
const inside=(p,r)=>{let n=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if((r[i][1]>p[1])!==(r[j][1]>p[1])&&p[0]<(r[j][0]-r[i][0])*(p[1]-r[i][1])/(r[j][1]-r[i][1])+r[i][0])n=!n;return n};
/**
 * list: [[rodzaj, lon, lat, tagi, obrys?]...]. XZ: lon/lat → metry. big(x,z), small(x,z): siatki na duże i małe rzeczy, flat: podłoże, wet: woda, spray: strumienie (znikają zimą).
 * face(p): kierunek do najbliższej ulicy. blocked(p): punkt na jezdni albo w budynku.
 */
export function drawDetails(list,{XZ,big,small,flat,wet,spray,face,blocked,plain=(r)=>r,post=null}){
  const n={},toys=list.filter(o=>o[0]==='zabawka').map(o=>XZ(o[1],o[2])),add=k=>{n[k]=(n[k]||0)+1},shapes=(ring,y,col,m)=>plain(ring).forEach(t=>m.tri(...t.map(p=>[p[0],y,p[1]]),col));
  for(const [kind,lon,lat,t,geo] of list){
    const c=XZ(lon,lat),d=Math.hypot(...c),ring=geo?geo.slice(0,-1).map(p=>XZ(...p)):null,tiny=/^(lawka|kosz|rowery|slupek|hydrant|zabawka)$/.test(kind);if(d>(tiny?200:420))continue;
    if(!ring&&blocked(c))continue;
    const dir=parseFloat(t.direction),u=dir>=0?[Math.sin(dir*Math.PI/180),-Math.cos(dir*Math.PI/180)]:kind==='fotoradar'?(f=>[f[1],-f[0]])(face(c)):face(c),v=[-u[1],u[0]],k=kit(tiny?small(...c):big(...c)),size=ring?Math.sqrt(area(ring)):0;
    k.quad=(a,b,q,w,col)=>(tiny||kind==='plac'?small(...c):big(...c)).quad(a,b,q,w,col);
    if(kind==='pomnik'){if(t.building&&t.building!=='no'||size>40)continue;monument(k,c,u,t,size)}
    else if(kind==='tank')tank(k,c,u);
    else if(kind==='cannon'){const P=(f,y)=>[c[0]+u[0]*f,y,c[1]+u[1]*f];for(const s of [-.7,.7])k.limb([c[0]+v[0]*s,.6,c[1]+v[1]*s],[c[0]+v[0]*(s+.1),.6,c[1]+v[1]*(s+.1)],.6,.6,'#4a3a2a',12);k.limb(P(-.8,.7),P(1.7,1),.17,.11,'#3c3f42',8)}
    else if(kind==='locomotive'){k.box(c,u,10,2.6,.5,1.1,'#26282b');k.limb([c[0]-u[0]*2,2,c[1]-u[1]*2],[c[0]+u[0]*4.6,2,c[1]+u[1]*4.6],.85,.85,'#2b2e31',12);k.box([c[0]-u[0]*3.4,c[1]-u[1]*3.4],u,2.6,2.7,1.1,3.7,'#2f4a36');k.tube([c[0]+u[0]*3.8,c[1]+u[1]*3.8],.25,.3,2.8,3.7,'#26282b',8);for(const s of [-1,1])for(let i=-3;i<4;i++){const q=[c[0]+u[0]*i*1.3+v[0]*s*1.05,c[1]+u[1]*i*1.3+v[1]*s*1.05];k.limb([q[0],.55,q[1]],[q[0]+v[0]*.1*s,.55,q[1]+v[1]*.1*s],.5,.5,'#8c2f27',10)}}
    else if(kind==='aircraft'){const P=(f,r,y)=>[c[0]+u[0]*f+v[0]*r,y,c[1]+u[1]*f+v[1]*r],A='#8b949a';k.tube(c,.35,.3,0,1.8,STONE,8);k.limb(P(-5,0,2.9),P(4,0,2.4),.35,.75,A,10);k.limb(P(4,0,2.4),P(5.6,0,2.3),.75,.1,A,10);for(const s of [-1,1]){k.quad(P(1.2,0,2.5),P(-1.6,0,2.5),P(-3,4.6*s,2.5),P(-2,4.6*s,2.5),A);k.quad(P(-4,0,3),P(-5,0,3),P(-5.5,1.7*s,3),P(-5,1.7*s,3),A)}k.quad(P(-3.4,0,3.1),P(-5,0,3.1),P(-5.8,0,4.9),P(-5.1,0,4.9),A)}
    else if(kind==='krzyz')cross(k,c,u,t);
    else if(kind==='kapliczka')shrine(k,c,u,t);
    else if(kind==='fontanna'){
      if(size>45)continue;const r=ring&&size>1.5?ring:Array.from({length:16},(_,i)=>[c[0]+Math.cos(i/16*TAU)*2,c[1]+Math.sin(i/16*TAU)*2]),R=Math.max(.9,Math.sqrt(area(r)/Math.PI)),m=big(...c);
      for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],q=p=>[p[0]+(c[0]-p[0])*Math.min(.3,.35/R),p[1]+(c[1]-p[1])*Math.min(.3,.35/R)],A=q(a),B=q(b);m.quad([a[0],0,a[1]],[b[0],0,b[1]],[b[0],.5,b[1]],[a[0],.5,a[1]],STONE);m.quad([a[0],.5,a[1]],[b[0],.5,b[1]],[B[0],.5,B[1]],[A[0],.5,A[1]],'#bdb8ad');m.quad([A[0],.5,A[1]],[B[0],.5,B[1]],[B[0],.1,B[1]],[A[0],.1,A[1]],STONE)}
      shapes(r,.34,'#5f94a8',wet);
      if(R<7){k.tube(c,.35,.25,.1,1.2,STONE,10);k.tube(c,.2,Math.min(1.1,R*.45),1.2,1.45,STONE,12)}
      const jet=(p,h,w)=>{for(let i=0;i<3;i++){const e=[Math.cos(i*1.05)*w,Math.sin(i*1.05)*w];spray.quad([p[0]-e[0]*.3,.35,p[1]-e[1]*.3],[p[0]+e[0]*.3,.35,p[1]+e[1]*.3],[p[0]+e[0],h,p[1]+e[1]],[p[0]-e[0],h,p[1]-e[1]],'#dcecf2')}};
      jet(c,R<7?2.6:4.5,.22);if(R>1.6)for(let i=0;i<8;i++)jet([c[0]+Math.cos(i/8*TAU)*R*.62,c[1]+Math.sin(i/8*TAU)*R*.62],R<7?1.1:2.2,.1);
    }
    else if(kind==='plac'){
      const s=t.surface||'',col=/grass/.test(s)?null:/rubber|tartan/.test(s)?'#a65a44':'#c9ad7c';if(ring&&col)shapes(ring,.045,col,flat);
      if(!ring||!toys.some(p=>inside(p,ring))){ // mapa nie zna urządzeń: stawiamy zwykły zestaw, tyle, ile się mieści
        const set=['slide','swing','springy','seesaw','sandpit','climb'],q=Math.max(4.6,Math.min(7,(size||9)*.3));let i=0;
        for(const [a,b] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]]){const p=[c[0]+u[0]*a*q+v[0]*b*q,c[1]+u[1]*a*q+v[1]*b*q];if(i>=set.length||(ring?![[0,0],[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]].every(e=>inside([p[0]+e[0],p[1]+e[1]],ring)):i>1)||blocked(p))continue;const g=kit(small(...p));g.quad=(a,b,c,d,col)=>small(...p).quad(a,b,c,d,col);TOY[set[i++]](g,p,a%2?v:u)}
      }
    }
    else if(kind==='zabawka')TOY[toyOf(t.playground)](k,c,u);
    else if(kind==='lawka'){const w=1.7;for(const s of [-.65,.65])k.box([c[0]+v[0]*s,c[1]+v[1]*s],u,.42,.07,0,.43,'#3d4043');k.box(c,u,.42,w,.43,.48,WOOD);if(t.backrest!=='no')k.box([c[0]-u[0]*.2,c[1]-u[1]*.2],u,.05,w,.55,.88,WOOD)}
    else if(kind==='kosz')k.tube(c,.2,.23,.08,.85,'#45494c',8);
    else if(kind==='slupek')k.tube(c,.07,.07,0,.9,colourOf(t)||post||'#5a5e62',6);
    else if(kind==='hydrant'){k.tube(c,.1,.1,0,.85,'#c0332b',8);k.tube(c,.14,.03,.85,1,'#c0332b',8);k.box([c[0],c[1]],v,.36,.1,.58,.7,'#c0332b')}
    else if(kind==='rowery'){const m=Math.min(6,Math.max(2,Math.round((parseInt(t.capacity,10)||6)/2)));for(let i=0;i<m;i++){const p=[c[0]+v[0]*(i-(m-1)/2)*.8,c[1]+v[1]*(i-(m-1)/2)*.8],P=(f,y)=>[p[0]+u[0]*f,y,p[1]+u[1]*f];k.limb(P(-.35,0),P(-.35,.8),.025,.025,STEEL,5);k.limb(P(.35,0),P(.35,.8),.025,.025,STEEL,5);k.limb(P(-.35,.8),P(.35,.8),.025,.025,STEEL,5)}}
    else if(kind==='maszt'){const h=Math.max(5,Math.min(40,parseFloat(t.height)||8));k.tube(c,.07,.04,0,h,'#d5d8da',6);for(const [a,b,col] of [[h-.1,h-.65,'#eceff0'],[h-.65,h-1.2,'#c8102e']])k.quad([c[0],a,c[1]],[c[0]+v[0]*1.7,a,c[1]+v[1]*1.7],[c[0]+v[0]*1.7,b,c[1]+v[1]*1.7],[c[0],b,c[1]],col)}
    else if(kind==='fotoradar'){k.tube(c,.11,.1,0,2.3,'#8b9095',8);k.box(c,u,.62,.68,2.3,3.5,'#f2c200');k.box([c[0]+u[0]*.32,c[1]+u[1]*.32],u,.03,.5,2.95,3.38,'#16181b');k.box([c[0]+u[0]*.32,c[1]+u[1]*.32],u,.03,.34,2.45,2.8,'#2a2e33')}
    else if(kind==='zegar'){k.tube(c,.09,.07,0,3.3,'#2f3336',8);k.box(c,u,.2,.75,3.3,4.05,'#2f3336');for(const s of [-.11,.11])k.box([c[0]+u[0]*s,c[1]+u[1]*s],u,.01,.6,3.38,3.97,'#eeeae0')}
    else if(kind==='paczkomat'){k.box(c,u,.65,3.4,.03,2.1,'#6b7075');for(let i=-4;i<5;i++)k.box([c[0]+u[0]*.33+v[0]*i*.37,c[1]+u[1]*.33+v[1]*i*.37],u,.02,.33,.2,2,i?'#d9dcde':'#33383c')}
    else if(kind==='slup_ogl'){k.tube(c,.65,.65,.03,3,'#d8d3c6',14);k.tube(c,.75,.1,3,3.5,'#4f5a4c',14)}
    else if(kind==='woda'){if(ring&&ring.length>2)shapes(ring,.03,/swimming/.test(t.leisure||'')?'#4fb3cf':'#4c7587',wet)}
    else continue;
    add(kind);
  }
  return n;
}
