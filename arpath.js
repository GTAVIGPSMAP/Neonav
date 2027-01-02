// Strzałki w kamerze: gdzie na ziemi leży droga i w którą stronę patrzy telefon. Czysta logika, bez DOM i three.js.
import {pointAt} from './motion.js?v=151';
const D=Math.PI/180,KY=D*6378137,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const wrap=a=>((a%360)+540)%360-180;
/** Metry względem miejsca, w którym stoi pieszy: x na wschód, z na południe. */
export const local=(o,p)=>[(p[0]-o[0])*KY*Math.cos(o[1]*D),-(p[1]-o[1])*KY];
/**
 * Droga przed pieszym co metr. Kończy się kawałek za najbliższym skrętem, bo dalej zasłaniałby ją róg budynku.
 * Gdy pieszy stoi obok trasy dalej, niż wynosi błąd GPS (slack), droga zaczyna się przy nim i prowadzi do trasy.
 */
export function aheadPath({route,at,pos,turnAt=Infinity,len=42,after=9,slack=15}){
  // odległość w bok od trasy, nie od znacznika postępu: ten bywa kilka metrów za pieszym albo przed nim
  const total=route.total??route.cum.at(-1);let join=at,off=Infinity;for(let d=Math.max(0,at-60);d<=Math.min(total,at+60);d+=2){const q=Math.hypot(...local(pos,pointAt(route,d)));if(q<off){off=q;join=d}}
  const away=off>slack,o=away?pos:pointAt(route,at),pts=[],from=away?join:at;
  if(away){const h=local(o,pointAt(route,join)),n=Math.min(len,Math.ceil(off));for(let i=0;i<n;i++)pts.push([h[0]*i/off,h[1]*i/off])}
  const end=Math.min(total,from+len-pts.length,Math.max(from+4,turnAt+after));
  for(let d=from;d<=end;d++)pts.push(local(o,pointAt(route,d)))
  const g=[.4,.3,.16,.06],xy=pts.map((p,i)=>{const w=Math.min(3,i,pts.length-1-i);let x=0,z=0,q=0;for(let j=-w;j<=w;j++){const m=g[Math.abs(j)];x+=pts[i+j][0]*m;z+=pts[i+j][1]*m;q+=m}return [x/q,z/q]});
  return {origin:o,xy,away,off};
}
/** Kierunek [stopnie od północy układu telefonu] i pochylenie kamery z czujników: 0 = poziomo, -90 = w ziemię. */
export function lookOf(a,b,g){
  a*=D;b*=D;g*=D;const x=-(Math.cos(a)*Math.sin(g)+Math.sin(a)*Math.sin(b)*Math.cos(g)),y=-(Math.sin(a)*Math.sin(g)-Math.cos(a)*Math.sin(b)*Math.cos(g)),z=-Math.cos(b)*Math.cos(g);
  return {yaw:(Math.atan2(x,y)/D+360)%360,pitch:Math.asin(clamp(z,-1,1))/D};
}
/** Kompas pokazuje północ magnetyczną. W Polsce prawdziwa leży o kilka stopni obok, więcej na wschodzie kraju. */
export const declination=lon=>clamp(4.6+(lon-14)*.33,3,9);
/**
 * Gdzie jest północ. Żyroskop daje płynny obrót, ale od przypadkowego zera; kompas daje północ, ale skacze przy metalu.
 * Łączymy je, a błąd kompasu poprawia kierunek marszu z GPS albo przesunięcie palcem.
 */
export function createNorth(){
  let base=null,bias=0,n=0,hold=0;
  return {
    get ready(){return base!==null},get offset(){return (base||0)+bias},
    compass({heading,alpha,beta=60,gamma=0,accuracy=15,t=0}){
      if(base!==null&&t<hold)return; // po ręcznym ustawieniu wierzymy żyroskopowi, nie kompasowi
      if(!(heading>=0)||accuracy<0||Math.abs(gamma)>50||beta<15||beta>120)return;const o=wrap(heading+alpha);
      if(base===null){base=o;return}n++;base=wrap(base+wrap(o-base)*(n<60?.12:accuracy>25?.001:.003));
    },
    /** course: kierunek marszu z GPS; yaw: kierunek kamery z lookOf. Ufamy mu tylko, gdy ktoś naprawdę idzie prosto przed siebie. */
    walk({course,yaw,v,accuracy,t}){if(base===null||t<hold||!(v>.9)||accuracy>18)return;const e=wrap(course-yaw-base-bias);if(Math.abs(e)<50)bias=wrap(bias+e*.1)},
    nudge(deg,t,ms=90000){bias=wrap(bias+deg);hold=Math.max(hold,t+ms)},
    /** drobna poprawka z obrazu */
    trim(deg){bias=wrap(bias+deg)}
  };
}
/** Kąt widzenia w pionie dla obrazu z kamery przyciętego do ekranu (object-fit: cover). long: kąt dłuższego boku. */
export function fovOf({vw,vh,w,h,long=64}){
  const t=Math.tan(long*D/2),tv=vh>=vw?t:t*vh/vw,video=vw/vh,screen=w/h;return 2*Math.atan(screen>video?tv*video/screen:tv)/D;
}
/** Podpowiedź, gdy droga jest poza kadrem. turn: o ile stopni trzeba się obrócić (+ w prawo). */
export function hintOf({turn,pitch,half=22}){
  if(pitch<-58)return {kind:'up',text:'Podnieś telefon i skieruj go przed siebie'};
  if(Math.abs(turn)>140)return {kind:'back',text:'Zawróć, trasa jest za Tobą'};
  if(Math.abs(turn)>half+8)return {kind:turn>0?'right':'left',text:turn>0?'Obróć się w prawo':'Obróć się w lewo'};
  return null;
}
export const kindOf=(type='',modifier='')=>type==='arrive'?'arrive':/uturn/.test(modifier)?'uturn':/right/.test(modifier)?(/slight/.test(modifier)?'slight-right':'right'):/left/.test(modifier)?(/slight/.test(modifier)?'slight-left':'left'):'straight';
