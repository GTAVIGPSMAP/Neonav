// Niweleta dróg: mosty i wiadukty nad terenem, płynne najazdy, drogi pod spodem zostają na ziemi. Czysta logika.
// Układ [x wschód, z południe] w metrach. Dane nie podają wysokości mostu, więc wynika ona z layer i z tego, co jest pod spodem.
import {clean,measure} from './roadgeom.js?v=153';
export const CLEAR=6.2,LOW=2.4,RAMP=18,LONG=50; // LONG: łagodny najazd autostrady, skrajnia nad drogą na jeden poziom, most bez drogi pod spodem, długość najazdu = wysokość × RAMP
export const isBridge=t=>!!(t?.bridge&&t.bridge!=='no')||t?.structure==='bridge';
export const isTunnel=t=>!!(t?.tunnel&&t.tunnel!=='no');
/** Poziom z tagów: layer, potem level; most bez opisu to 1, reszta to teren. */
export const layerOf=t=>{const n=parseInt(t.layer,10)||parseInt(t.level,10)||0;return isBridge(t)?Math.max(1,Math.min(5,n)):0};
export const nodeKey=p=>p.key??Math.round(p[0]*5)+':'+Math.round(p[1]*5); // punkt przesunięty na środek jezdni pamięta swój węzeł
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)},dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function cross(a,b,c,d){
  const rx=b[0]-a[0],rz=b[1]-a[1],sx=d[0]-c[0],sz=d[1]-c[1],k=rx*sz-rz*sx;if(Math.abs(k)<1e-6)return null;
  const t=((c[0]-a[0])*sz-(c[1]-a[1])*sx)/k,u=((c[0]-a[0])*rz-(c[1]-a[1])*rx)/k;
  return t>=0&&t<=1&&u>=0&&u<=1?{t,u}:null;
}
function dense(pts,step){const o=[pts[0]];for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(dist(a,b)/step));for(let k=1;k<=n;k++)o.push(k===n?b:[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])}return o}
/** ways: [{pts, half, bridge, layer, walk}] → dopisuje h (wysokość w każdym punkcie), H (płyta mostu), over (czy coś przechodzi dołem). */
export function elevate(ways){const g=elevateSteps(ways);while(!g.next().done);return ways}
/** To samo w kawałkach, żeby budowanie miasta nie zatrzymywało obrazu. */
export function* elevateSteps(ways){
  let n=0;
  for(const w of ways){w.pts=clean(w.pts);w.h=w.pts.map(()=>0);w.H=0;w.pins=[]}
  const list=ways.filter(w=>w.pts.length>1),decks=list.filter(w=>w.bridge);if(!decks.length)return ways;
  const box=p=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const [x,z] of p){a=Math.min(a,x);b=Math.min(b,z);c=Math.max(c,x);d=Math.max(d,z)}return [a,b,c,d]};
  for(const w of list)w.box=box(w.pts);
  for(const b of decks){
    yield;b.len=measure(b.pts).at(-1);b.over=0;const own=new Set(b.pts.map(nodeKey));
    for(const o of list){
      if(o===b||o.layer>=b.layer||o.box[0]>b.box[2]||o.box[2]<b.box[0]||o.box[1]>b.box[3]||o.box[3]<b.box[1])continue;
      const shared=o.pts.filter(q=>own.has(nodeKey(q)));
      for(let i=1;i<b.pts.length;i++)for(let j=1;j<o.pts.length;j++){const x=cross(b.pts[i-1],b.pts[i],o.pts[j-1],o.pts[j]);if(!x)continue;
        const p=[o.pts[j-1][0]+(o.pts[j][0]-o.pts[j-1][0])*x.u,o.pts[j-1][1]+(o.pts[j][1]-o.pts[j-1][1])*x.u];
        if(own.has(nodeKey(p))&&o.pts.some(q=>nodeKey(q)===nodeKey(p)))continue; // wspólny węzeł to skrzyżowanie, nie przejazd dołem
        if(shared.some(q=>dist(q,p)<60))continue; // zjazd odchodzący z tego mostu
        if(!o.walk||o.bridge)b.over++;
        if(!o.bridge&&!o.walk)o.pins.push({p,room:b.half+3})}
    }
  }
  // estakada pocięta w danych na kawałki ma jedną wysokość
  const at=new Map(),put=(k,w)=>at.has(k)?at.get(k).push(w):at.set(k,[w]);
  for(const b of decks)for(const p of [b.pts[0],b.pts.at(-1)])put(nodeKey(p),b);
  const unit=b=>b.over?CLEAR:b.len<14?.8:LOW;for(const b of decks)b.unit=unit(b);
  for(let again=true,k=0;again&&k<30;k++){again=false;for(const g of at.values())for(const a of g)for(const b of g)if(a.layer===b.layer&&a.unit<b.unit){a.unit=b.unit;again=true}}
  for(const b of decks)b.H=b.unit*b.layer;
  const ends=new Map(); // węzeł → wysokość na końcu mostu
  for(const [k,g] of at)ends.set(k,g.reduce((s,b)=>s+b.H,0)/g.length);
  for(const b of decks){
    b.pts=dense(b.pts,6);const cum=measure(b.pts),L=cum.at(-1),a=ends.get(nodeKey(b.pts[0]))-b.H,z=ends.get(nodeKey(b.pts.at(-1)))-b.H;
    const ra=Math.min(L,Math.abs(a)*(b.slow||1)*RAMP)||1,rz=Math.min(L,Math.abs(z)*(b.slow||1)*RAMP)||1;
    b.h=cum.map(s=>b.H+a*ease(1-s/ra)+z*ease(1-(L-s)/rz));
  }
  // sieć dróg na ziemi: najazdy rozchodzą się od końców mostów wzdłuż jezdni
  const heads=[];for(const b of decks)if(!b.walk)for(const p of [b.pts[0],b.pts.at(-1)])heads.push({p,k:nodeKey(p),H:ends.get(nodeKey(p))});
  const ground=list.filter(w=>!w.bridge&&!w.walk),plain=new Set(ground.filter(w=>!w.fast&&!w.slow).flatMap(w=>w.pts.map(nodeKey)));
  // łącznica opada tak łagodnie jak autostrada obok, ale przy zwykłej ulicy ma być już na ziemi
  for(const w of ground)if(w.slow)for(const q of [w.pts[0],w.pts.at(-1)])if(plain.has(nodeKey(q)))w.pins.push({p:q,room:4});
  const reach=Math.max(0,...heads.map(h=>h.H))*RAMP+10,far=w=>w.slow?reach*w.slow:reach,graph=new Map(),link=(a,b,l)=>graph.has(a)?graph.get(a).push([b,l]):graph.set(a,[[b,l]]);
  for(const w of ground){
    if(!heads.some(h=>h.p[0]>w.box[0]-far(w)&&h.p[0]<w.box[2]+far(w)&&h.p[1]>w.box[1]-far(w)&&h.p[1]<w.box[3]+far(w)))continue;
    for(const q of w.pins){let best=null;for(let i=1;i<w.pts.length;i++){const a=w.pts[i-1],b=w.pts[i],e=dist(a,q.p)+dist(q.p,b)-dist(a,b);if(!best||e<best.e)best={e,i}}if(dist(w.pts[best.i],q.p)>.1&&dist(w.pts[best.i-1],q.p)>.1)w.pts.splice(best.i,0,q.p)}
    if(++n%25===0)yield;
    w.pts=dense(w.pts,6);w.live=true;
    for(let i=1;i<w.pts.length;i++){const a=nodeKey(w.pts[i-1]),b=nodeKey(w.pts[i]),l=dist(w.pts[i-1],w.pts[i])/(w.slow||1);if(a!==b){link(a,b,l);link(b,a,l)}}
  }
  const spread=(from,limit)=>{ // Dijkstra z prostą kolejką; zasięg jest mały
    const d=new Map(from),open=[...from];
    while(open.length){let m=0;for(let i=1;i<open.length;i++)if(open[i][1]<open[m][1])m=i;const [k,v]=open[m];open[m]=open.at(-1);open.pop();if(v>d.get(k))continue;for(const [n,l] of graph.get(k)||[]){const nv=v+l;if(nv<limit&&nv<(d.get(n)??1/0)){d.set(n,nv);open.push([n,nv])}}}
    return d;
  };
  const pins=spread(ground.flatMap(w=>w.pins.map(q=>[nodeKey(q.p),-q.room/(w.slow||1)])),reach*2),height=new Map();
  yield;
  for(const s of new Map(heads.map(h=>[h.k,h])).values()){
    yield;
    const R=s.H*RAMP;
    for(const [k,d] of spread([[s.k,0]],R)){const p=Math.max(0,pins.get(k)??1/0),f=Math.min(1-d/R,p===1/0?1:p/(p+d||1)),h=s.H*ease(f);if(h>(height.get(k)||0))height.set(k,h)}
  }
  for(const w of ground)if(w.live)w.h=w.pts.map(p=>height.get(nodeKey(p))||0);
  return ways;
}
/** Wysokość na danym metrze łamanej. */
export function heightAlong(cum,h,s){let i=1;while(i<cum.length-1&&cum[i]<s)i++;const t=Math.max(0,Math.min(1,(s-cum[i-1])/(cum[i]-cum[i-1]||1)));return h[i-1]+(h[i]-h[i-1])*t}
/** Kamera podniesiona razem z autem: ten sam kąt, środek mapy dalej w przód i odpowiednio mniejsze przybliżenie. */
export function raiseCamera({zoom,pitch,lift,height,lat,fov=.6435}){
  if(!(lift>.01))return {zoom,ahead:0};
  const p=Math.min(84,pitch)*Math.PI/180,perPx=40075016.7*Math.cos(lat*Math.PI/180)/(512*2**zoom),d=.5/Math.tan(fov/2)*height*perPx;
  return {zoom:zoom-Math.log2(1+lift/Math.cos(p)/d),ahead:lift*Math.tan(p)};
}
