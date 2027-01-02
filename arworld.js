// Co stoi wokół pieszego: jezdnie, chodniki, przejścia, ściany i nazwane miejsca z danych OSM. Czysta logika dla AR (metry: x wschód, z południe).
import {local,wrap} from './arpath.js?v=152';
const FOOT=/^(footway|path|pedestrian|steps|cycleway|track|bridleway|corridor|platform)$/,OUT=/^(service|proposed|construction|raceway|elevator)$/,HALF={motorway:7,trunk:6.5,primary:4.5,secondary:4,tertiary:3.5,residential:3,unclassified:3,living_street:2.6};
const D=Math.PI/180,num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return Number.isFinite(n)?n:0};
export function halfWidth(t){const w=num(t.width),l=num(t.lanes);return w>2&&w<40?w/2:l?Math.min(12,l*3.1/2+.3):HALF[String(t.highway).replace('_link','')]||3}
/** Punkt p względem odcinka: {d: odległość, side: + po prawej, u: kierunek, t}. */
export function toSeg(p,a,b){const x=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(x,z)||1,t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(l*l))),q=[a[0]+x*t,a[1]+z*t],s=((p[1]-a[1])*x-(p[0]-a[0])*z)/l;return {d:Math.hypot(p[0]-q[0],p[1]-q[1]),side:s,u:[x/l,z/l],t,q}}
const cross=(a,b,c,d)=>{const r=[b[0]-a[0],b[1]-a[1]],s=[d[0]-c[0],d[1]-c[1]],k=r[0]*s[1]-r[1]*s[0];if(Math.abs(k)<1e-9)return null;const t=((c[0]-a[0])*s[1]-(c[1]-a[1])*s[0])/k,u=((c[0]-a[0])*r[1]-(c[1]-a[1])*r[0])/k;return t>=0&&t<=1&&u>=0&&u<=1?{t,u,angle:Math.abs(k)/(Math.hypot(...r)*Math.hypot(...s)||1)}:null};

/** elements: surowe OSM; o: [lon,lat] początku układu; radius w metrach. */
export function buildWorld(elements,o,radius=130){
  const w={o,roads:[],walks:[],zebras:[],walls:[],places:[]},seen=new Set(),near=p=>Math.abs(p[0])<radius&&Math.abs(p[1])<radius,xy=g=>g.map(q=>local(o,[q.lon,q.lat]));
  for(const e of elements||[]){
    const t=e.tags||{},g=e.geometry;
    if(e.type==='node'){if(e.lon===undefined)continue;const p=local(o,[e.lon,e.lat]);if(!near(p))continue;if(t.highway==='crossing')w.zebras.push({p,marked:t.crossing!=='unmarked'&&!/^no$/.test(t['crossing:markings']||''),lights:/traffic_signals/.test(t.crossing||'')||t['crossing:signals']==='yes'});place(w,seen,t,p);continue}
    if(!g?.length)continue;const pts=xy(g);if(!pts.some(near))continue;
    if(t.highway){
      if(OUT.test(t.highway)||num(t.layer)<0&&t.tunnel)continue;const foot=FOOT.test(t.highway),half=foot?0:halfWidth(t),tag=t.sidewalk,s=k=>/yes|separate|right|left|both/.test(t['sidewalk:'+k]||t['sidewalk:both']||'')||tag==='both'||tag==='yes'||tag===k;
      for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];if(!near(a)&&!near(b)&&toSeg([0,0],a,b).d>radius)continue;foot?w.walks.push({a,b,crossing:t.footway==='crossing'}):w.roads.push({a,b,half,name:t.name||'',right:s('right'),left:s('left')})}
    }else if(t.building&&t.building!=='roof'){for(let i=1;i<pts.length;i++)if(toSeg([0,0],pts[i-1],pts[i]).d<70)w.walls.push([pts[i-1],pts[i]])}
    if(t.name&&!t.highway)place(w,seen,t,pts.slice(0,-1).reduce((s,p)=>[s[0]+p[0]/(pts.length-1),s[1]+p[1]/(pts.length-1)],[0,0]));
  }
  w.zebraWalks=w.walks.filter(s=>s.crossing);return w;
}
const KIND={supermarket:'Sklep',convenience:'Sklep',bakery:'Piekarnia',hairdresser:'Fryzjer',restaurant:'Restauracja',fast_food:'Fast food',cafe:'Kawiarnia',bar:'Bar',pub:'Pub',pharmacy:'Apteka',bank:'Bank',atm:'Bankomat',fuel:'Stacja paliw',school:'Szkoła',kindergarten:'Przedszkole',doctors:'Przychodnia',clinic:'Przychodnia',hospital:'Szpital',dentist:'Dentysta',post_office:'Poczta',place_of_worship:'Kościół',library:'Biblioteka',townhall:'Urząd',police:'Policja',fire_station:'Straż pożarna',theatre:'Teatr',cinema:'Kino',museum:'Muzeum',hotel:'Hotel',clothes:'Odzież',florist:'Kwiaciarnia',mall:'Galeria handlowa',car_repair:'Warsztat',parcel_locker:'Paczkomat'};
function place(w,seen,t,p){
  const kind=t.shop||t.amenity||t.tourism||t.office||t.craft||t.healthcare||t.leisure,name=t.name||t.brand;if(!name||!kind||/^(parking|bench|waste_basket|parking_space|bicycle_parking|vending_machine|recycling)$/.test(kind)&&t.amenity!=='parcel_locker')return;
  const key=name.toLowerCase()+Math.round(p[0]/25)+Math.round(p[1]/25);if(seen.has(key))return;seen.add(key);w.places.push({name,kind:KIND[kind]||(t.shop?'Sklep':t.office?'Biuro':t.craft?'Usługi':''),p,big:/^(mall|supermarket|school|hospital|townhall|place_of_worship|museum|theatre|hotel|fuel)$/.test(kind)});
}
/**
 * Trasa piesza biegnie czasem środkiem jezdni. Tam, gdzie mapa zna chodnik, przesuwamy strzałki na niego.
 * side: 1 prawa, -1 lewa, 0 = wybierz sam. Zwraca {xy, side}. Tam, gdzie mapa nie zna chodnika, nic nie zmieniamy.
 */
export function toSidewalk(xy,world,side=0){
  if(xy.length<3||!world)return {xy,side};
  const info=xy.map((p,i)=>{
    const a=xy[Math.max(0,i-1)],b=xy[Math.min(xy.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,u=[(b[0]-a[0])/l,(b[1]-a[1])/l];let best=null;
    for(const r of world.roads){const q=toSeg(p,r.a,r.b);if(q.d<r.half+.4&&(!best||q.d<best.q.d)&&Math.abs(q.u[0]*u[0]+q.u[1]*u[1])>.8)best={q,r}}
    if(!best)return null;const same=best.q.u[0]*u[0]+best.q.u[1]*u[1]>0,sides={};
    for(const k of [1,-1]){
      const n=[-u[1]*k,u[0]*k],want=best.r.half+1.4,off=(best.q.side*(same?1:-1))*k; // off: ile już jesteśmy po tej stronie osi
      let hit=null;for(const w of world.walks){if(w.crossing)continue;const x=cross(p,[p[0]+n[0]*(best.r.half+7),p[1]+n[1]*(best.r.half+7)],w.a,w.b);if(x&&x.angle>.75){const d=x.t*(best.r.half+7);if(d>best.r.half-off-.5&&(hit===null||d<hit))hit=d}}
      const tagged=(k===1)===same?best.r.right:best.r.left;sides[k]=hit??(tagged?Math.max(0,want-off):null);
    }
    return {u,sides};
  });
  const on=info.filter(Boolean);if(!on.length)return {xy,side};
  const score=k=>on.filter(x=>x.sides[k]!==null).length;if(!side||score(side)<score(-side)*.5)side=score(1)>=score(-1)?1:-1;if(!score(side))return {xy,side:0};
  const off=info.map(x=>x&&x.sides[side]!==null?x.sides[side]:0),soft=off.map((_,i)=>{let s=0,n=0;for(let j=-3;j<=3;j++)if(off[i+j]!==undefined){s+=off[i+j];n++}return s/n});
  return {side,xy:xy.map((p,i)=>{const u=info[i]?.u||info[Math.max(0,i-1)]?.u||info[Math.min(xy.length-1,i+1)]?.u;return u&&soft[i]>.05?[p[0]-u[1]*side*soft[i],p[1]+u[0]*side*soft[i]]:p})};
}
/** Gdzie droga pieszego wchodzi na jezdnię: {from, to, marked, lights} w metrach drogi albo null. */
export function crossingAhead(xy,world,reach=22){
  if(!world)return null;let d=0;
  for(let i=1;i<xy.length&&d<reach;i++){
    const a=xy[i-1],b=xy[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(const r of world.roads){const x=cross(a,b,r.a,r.b);if(!x||x.angle<.5)continue;
      // droga musi naprawdę przejść na drugą stronę: 3 m przed i 3 m za osią po przeciwnych stronach
      const s0=toSeg(xy[Math.max(0,i-4)],r.a,r.b).side,s1=toSeg(xy[Math.min(xy.length-1,i+3)],r.a,r.b).side;if(!(s0*s1<0)||Math.min(Math.abs(s0),Math.abs(s1))<.6)continue;const c=d+l*x.t,p=[a[0]+(b[0]-a[0])*x.t,a[1]+(b[1]-a[1])*x.t],half=r.half/Math.max(.5,x.angle),z=world.zebras.filter(q=>Math.hypot(q.p[0]-p[0],q.p[1]-p[1])<Math.max(5,r.half+2)),marked=z.some(q=>q.marked);
      return {from:Math.max(0,c-half),to:c+half,marked,lights:z.some(q=>q.lights),at:p,name:r.name}}
    d+=l;
  }
  return null;
}
/** Czy między pieszym a punktem stoi ściana. slack: ile metrów przed punktem jej nie liczymy (błąd GPS i obrys budynku). */
export function hidden(p,world,slack=2.5,eye=[0,0]){
  const l=Math.hypot(...p);if(!world||l<slack+1.5)return false;const q=[eye[0]+p[0]*(1-slack/l),eye[1]+p[1]*(1-slack/l)],s=[eye[0]+p[0]*1.5/l,eye[1]+p[1]*1.5/l];return world.walls.some(([a,b])=>cross(s,q,a,b));
}
/** Kierunek ulicy lub trasy najbliższy temu, gdzie patrzy telefon: do przycisku „Ustaw”. Zwraca stopnie albo null. */
export function streetAlong(face,xy,world,eye=[0,0]){
  const list=[],add=(x,z)=>{const h=(Math.atan2(x,-z)/D+360)%360;list.push(h)};
  if(xy?.length>6){const e=xy[Math.min(xy.length-1,10)];add(e[0]-xy[0][0],e[1]-xy[0][1])}
  for(const r of world?.roads||[]){if(toSeg(eye,r.a,r.b).d>r.half+14||Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])<6)continue;add(r.b[0]-r.a[0],r.b[1]-r.a[1]);add(r.a[0]-r.b[0],r.a[1]-r.b[1])}
  let best=null;for(const h of list)if(best===null||Math.abs(wrap(h-face))<Math.abs(wrap(best-face)))best=h;return best!==null&&Math.abs(wrap(best-face))<=60?best:null;
}
/** Podpisy: najwyżej limit, bez nakładania w poziomie; większe i bliższe pierwsze. */
export function pickPlaces(world,face,{half=24,reach=110,limit=4,me=[0,0]}={}){
  const list=(world?.places||[]).map(q=>{const p=[q.p[0]-me[0],q.p[1]-me[1]],d=Math.hypot(...p);return {...q,p,d,a:wrap(Math.atan2(p[0],-p[1])/D-face)}}).filter(q=>q.d>7&&q.d<reach&&Math.abs(q.a)<half).sort((a,b)=>a.d*(a.big?.6:1)-b.d*(b.big?.6:1)),out=[];
  for(const q of list){if(out.every(k=>Math.abs(k.a-q.a)>11))out.push(q);if(out.length>=limit)break}return out;
}
/** Opuszczony telefon pokazuje mapę, podniesiony kamerę. Progi z zapasem i opóźnieniem, żeby widok nie migał. */
export function createFold({down=-54,up=-34,wait=.7}={}){
  let folded=false,t=0;return {get folded(){return folded},reset(){folded=false;t=0},step(pitch,dt){const want=folded?pitch>up:pitch<down;t=want?t+dt:0;if(t<wait)return false;folded=!folded;t=0;return true}};
}
/**
 * Kotwica z obrazu: gdy pieszy stoi, zapamiętujemy, jak wygląda otoczenie w każdym kierunku, i prostujemy dryf kompasu.
 * Profil: jasność kolumn obrazu od lewej do prawej, fov: poziomy kąt widzenia profilu. feed() zwraca poprawkę w stopniach albo null.
 */
export function createAnchor(step=.5){
  const N=Math.round(360/step);let sum=new Float32Array(N),cnt=new Float32Array(N);
  const reset=()=>{sum=new Float32Array(N);cnt=new Float32Array(N)};
  return {reset,feed(profile,yaw,fov){
    const n=Math.round(fov/step),v=new Float32Array(n);let mean=0;for(let i=0;i<n;i++){const f=i/(n-1)*(profile.length-1),k=Math.floor(f);v[i]=profile[k]+((profile[k+1]??profile[k])-profile[k])*(f-k);mean+=v[i]/n}
    let dev=0;for(let i=0;i<n;i++){v[i]-=mean;dev+=v[i]*v[i]}dev=Math.sqrt(dev/n);if(dev<4)return null;for(let i=0;i<n;i++)v[i]/=dev; // gładka ściana albo niebo: nie ma się czego trzymać
    const first=Math.round((yaw-fov/2)/step),R=Math.round(10/step),at=i=>((i%N)+N)%N;let best=null,zero=0,known=0;for(let i=0;i<n;i++)if(cnt[at(first+i)]>2)known++;
    if(known>n*.7)for(let s=-R;s<=R;s++){let c=0,q=0;for(let i=0;i<n;i++){const j=at(first+i+s);if(cnt[j]>2){c+=v[i]*sum[j]/cnt[j];q++}}c=q>n*.6?c/q:-1;if(s===0)zero=c;if(!best||c>best.c)best={c,s}}
    const err=best&&best.c>.72&&best.c>zero+.02?best.s*step:best&&best.c>.72?0:null,base=first+(err?Math.round(err/step):0);
    if(!best||best.c>.72)for(let i=0;i<n;i++){const j=at(base+i);if(cnt[j]>30){sum[j]*=.5;cnt[j]*=.5}sum[j]+=v[i];cnt[j]++}
    return err;
  }};
}
