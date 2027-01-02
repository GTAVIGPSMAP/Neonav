// Tor jazdy: jedna gładka linia środkiem pasa, po której jedzie auto i po której rysujemy trasę. Czysta logika.
// Załamania z mapy zamieniamy na łuki, jakie da się przejechać; kierunek auta wynika z położenia przedniej i tylnej osi.
import {shiftPath} from './lanes.js?v=151';
const wrap=a=>((a%360)+540)%360-180;
/** Początek siatki stały co `step`, żeby po przeliczeniu te same miejsca wypadały w tych samych punktach. */
export const gridFrom=(at,back,step=4)=>Math.max(0,Math.floor((at-back)/step)*step);
/**
 * pts: [[x wschód, z południe]...] co `step` metrów trasy od `from`, shifts: odsunięcie w prawo, soft: łagodność łuku w metrach.
 * Zwraca {from, xy: punkty co metr}.
 */
export function drivePath(pts,shifts,from,step=4,soft=4.2){
  const s=shiftPath(pts,shifts);if(s.pts.length<2)return null;
  const n=(pts.length-1)*step,raw=[];let k=0;
  for(let d=0;d<=n;d++){const f=d/step;while(k<s.keep.length-2&&s.keep[k+1]<=f)k++;const a=s.keep[k],b=s.keep[k+1],t=Math.max(0,Math.min(1,(f-a)/(b-a||1)));raw.push([s.pts[k][0]+(s.pts[k+1][0]-s.pts[k][0])*t,s.pts[k][1]+(s.pts[k+1][1]-s.pts[k][1])*t])}
  const W=Math.ceil(soft*2.8),g=Array.from({length:W+1},(_,i)=>Math.exp(-i*i/(2*soft*soft))),xy=raw.map((p,i)=>{
    const w=Math.min(W,i,raw.length-1-i);let x=0,z=0,q=0;for(let j=-w;j<=w;j++){const m=g[Math.abs(j)],r=raw[i+j];x+=r[0]*m;z+=r[1]*m;q+=m}return [x/q,z/q]});
  const len=[0];for(let i=1;i<xy.length;i++)len.push(len[i-1]+Math.hypot(xy[i][0]-xy[i-1][0],xy[i][1]-xy[i-1][1]));
  return {from,xy,len};
}
const at=(a,f)=>{f=Math.max(0,Math.min(a.length-1.001,f));const i=Math.floor(f),t=f-i,p=a[i],q=a[i+1];return Array.isArray(p)?[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]:p+(q-p)*t};
export const covers=(P,d)=>!!P&&d>=P.from-.01&&d<=P.from+P.xy.length-1;
/** Położenie i kierunek [stopnie od północy] auta w miejscu d trasy; axle: rozstaw osi. */
export function poseAt(P,d,axle=2.7){
  const f=d-P.from,a=at(P.xy,f-axle/2),b=at(P.xy,f+axle/2),e=at(P.xy,f);let x=b[0]-a[0],z=b[1]-a[1];
  if(Math.hypot(x,z)<.05){const c=at(P.xy,f-4),q=at(P.xy,f+4);x=q[0]-c[0];z=q[1]-c[1]}
  return {p:e,heading:(Math.atan2(x,-z)*180/Math.PI+360)%360,run:at(P.len,f)};
}
/** Kamera skręca łagodniej niż auto i zaczyna odrobinę wcześniej, jak wzrok kierowcy. */
export function createYaw(rate=3.4){
  let v=null,w=0;return {get value(){return v},set(a){v=a;w=0},step(target,dt){
    if(v===null||dt>1){v=target;w=0;return v}const n=Math.max(1,Math.ceil(dt/.02)),h=dt/n;for(let i=0;i<n;i++){w+=(rate*rate*wrap(target-v)-2*rate*w)*h;v+=w*h}
    if(Math.abs(wrap(target-v))<.01&&Math.abs(w)<.02){v=target;w=0}return v=(v%360+360)%360}};
}
/** Ile najwyżej da się jechać w każdym metrze toru: ciasny łuk ogranicza prędkość, a hamować trzeba już przed nim. */
export function speedCaps(P,side=4.2,brake=2.8){
  const n=P.xy.length,v=new Float32Array(n).fill(99),dir=i=>{const a=P.xy[Math.max(0,i-2)],b=P.xy[Math.min(n-1,i+2)];return Math.atan2(b[0]-a[0],a[1]-b[1])};
  for(let i=3;i<n-3;i++){const t=Math.abs(Math.atan2(Math.sin(dir(i+2)-dir(i-2)),Math.cos(dir(i+2)-dir(i-2))))/4;if(t>.004)v[i]=Math.max(3.6,Math.sqrt(side/t))}
  for(let i=n-2;i>=0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*brake));
  return v;
}
export const capAt=(P,d)=>P?.caps&&covers(P,d)?P.caps[Math.max(0,Math.min(P.caps.length-1,Math.round(d-P.from)))]:99;
