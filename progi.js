// Progi zwalniające z OpenStreetMap: miejsce i rodzaj są z mapy, wymiary typowe dla polskich przepisów (U-16). Czysta geometria, bez three.js.
const BLOCK=/^(paving_stones|sett|cobblestone|unhewn_cobblestone|bricks|paved|concrete:plates)$/,RUBBER=/^(plastic|rubber|cushion|metal)$/,TAR=/^(asphalt|concrete)$/;
export const RODZAJE_PROGU=new Set(['bump','hump','table','cushion','yes']);
const SIZE={bump:{len:.9,h:.07},hump:{len:3.7,h:.1},table:{len:6,h:.1,ramp:1},cushion:{len:2,h:.065,ramp:.35,wide:1.8}};
/** Z opisu węzła: {kind, len, h, ramp, stuff: 'rubber' | 'block' | 'tar', side}; null, gdy to nie próg. side: 1 albo -1, gdy dotyczy jednego kierunku linii. */
export function bumpOf(t,len=0){
  let kind=t?.traffic_calming;if(!RODZAJE_PROGU.has(kind))return null;if(kind==='yes')kind='bump';
  const S={...SIZE[kind]},s=t.surface||t.material||'';if(len>2&&kind!=='cushion'){S.len=Math.min(len,40);if(kind==='hump'&&len>5){kind='table';S.ramp=1}}
  const stuff=BLOCK.test(s)?'block':RUBBER.test(s)?'rubber':TAR.test(s)?'tar':kind==='bump'||kind==='cushion'?'rubber':'block';
  return {kind,...S,stuff,side:/^(bump|hump|cushion)$/.test(kind)?t.direction==='forward'?1:t.direction==='backward'?-1:0:0};
}
const TONE={block:'#94695c',tar:'#55565a',rubber:'#2a2b2e'},YELLOW='#dcae16',RED='#8c3a35',WHITE='#eceae4';
/** Wysokość nad jezdnią na metrze s od początku progu. */
export const bumpHeight=(b,s)=>{if(s<0||s>b.len)return 0;if(b.ramp)return b.h*Math.min(1,s/b.ramp,(b.len-s)/b.ramp);const k=2*s/b.len-1;return b.h*(1-k*k)};
/**
 * Bryła w układzie progu: s wzdłuż jazdy (środek w 0), x w prawo od osi jezdni, y nad jezdnią.
 * → [{m:'solid'|'block'|'tar'|'paint', c: kolor, p: [[s,x,y] × 3 albo 4]}]. half: połowa jezdni, lanes: liczba pasów, zebra: na płycie jest przejście.
 */
export function bumpShape(b,{half,lanes=2,zebra=false}){
  const out=[],add=(m,c,...p)=>out.push({m,c,p}),L=b.len/2,at=s=>bumpHeight(b,s+L),mat=b.stuff==='rubber'?'solid':b.stuff;
  // ząbki P-25 na najeździe: podstawa na dole, czubek ku górze progu
  const teeth=(x0,x1)=>{const run=b.ramp||Math.min(1.1,b.len*.3),n=Math.max(1,Math.round((x1-x0)/.7)),w=(x1-x0)/n;for(const d of [-1,1])for(let i=0;i<n;i++){const s0=d*(L-run*.06),s1=d*(L-run*.94),x=x0+w*i;add('paint',WHITE,[s0,x+w*.1,at(s0)+.012],[s0,x+w*.9,at(s0)+.012],[s1,x+w*.5,at(s1)+.012])}};
  if(b.kind==='cushion'){
    const n=Math.max(1,lanes),lw=half*2/n,wide=Math.min(b.wide,lw-.7),r=b.ramp,c=b.stuff==='rubber'?RED:TONE[b.stuff];if(wide<.9)return out;
    for(let i=0;i<n;i++){const x=-half+lw*(i+.5);if(b.side&&x*b.side<0)continue;
      const w=wide/2,A=[[-L,x-w,0],[L,x-w,0],[L,x+w,0],[-L,x+w,0]],B=[[-L+r,x-w+r,b.h],[L-r,x-w+r,b.h],[L-r,x+w-r,b.h],[-L+r,x+w-r,b.h]];
      add(mat,c,...B);for(let k=0;k<4;k++)add(mat,c,A[k],A[(k+1)%4],B[(k+1)%4],B[k]);
      for(const d of [-1,1])for(const q of [-.5,.5])add('paint',WHITE,[d*(L-.04),x+q*w*.9-w*.3,.016],[d*(L-.04),x+q*w*.9+w*.3,.016],[d*(L-r),x+q*w*.9,b.h+.012])}
    return out;
  }
  const edge=half-.22,x0=b.side>0?.05:-edge,x1=b.side<0?-.05:edge; // przy krawężniku zostaje ściek
  const cuts=b.ramp?[-L,-L+b.ramp,L-b.ramp,L]:Array.from({length:b.len>2?7:5},(_,i,)=>-L+b.len*i/(b.len>2?6:4));
  const parts=b.stuff==='rubber'?Math.max(2,Math.round((x1-x0)/.5)):1,w=(x1-x0)/parts;
  for(let i=0;i<parts;i++)for(let k=1;k<cuts.length;k++){const a=cuts[k-1],e=cuts[k],p=x0+w*i,q=p+w;add(mat,b.stuff==='rubber'&&i%2?YELLOW:TONE[b.stuff],[a,p,at(a)],[e,p,at(e)],[e,q,at(e)],[a,q,at(a)])}
  for(const [x,o] of [[x0,x0-.16],[x1,x1+.16]])for(let k=1;k<cuts.length;k++){const a=cuts[k-1],e=cuts[k];add(mat,TONE[b.stuff],[a,x,at(a)],[e,x,at(e)],[e,o,0],[a,o,0])} // skosy po bokach
  if(b.stuff!=='rubber')teeth(x0,x1);
  if(zebra)for(let x=-half+.5;x<half-.3;x+=1)add('paint',WHITE,[-1.6,x-.25,b.h+.012],[1.6,x-.25,b.h+.012],[1.6,x+.25,b.h+.012],[-1.6,x+.25,b.h+.012]);
  return out;
}
/** Wszystkie progi okolicy bez powtórek: z listy ulic (przejścia, krótkie odcinki) i z kafli z ostrzeżeniami. */
export function calmNodes(elements,extra=[]){
  const seen=new Set(),out=[];for(const e of [...elements,...extra]){if(e.type!=='node'||!e.tags||!RODZAJE_PROGU.has(e.tags.traffic_calming)||seen.has(e.id))continue;seen.add(e.id);out.push(e)}return out;
}
/** Wysokość jezdni z progami pod punktem. bumps: [{x,z,u,half,b}] w układzie okolicy. */
export function groundAt(bumps,x,z){
  let h=0;for(const q of bumps){const dx=x-q.x,dz=z-q.z;if(Math.abs(dx)+Math.abs(dz)>q.b.len+q.half*2)continue;const across=-dx*q.u[1]+dz*q.u[0];if(Math.abs(across)>q.half||q.b.side&&across*q.b.side<0)continue;h=Math.max(h,bumpHeight(q.b,dx*q.u[0]+dz*q.u[1]+q.b.len/2))}return h;
}
/** Przejazd auta przez próg: najpierw unosi się przód, potem tył, a nadwozie dobuja na zawieszeniu. → {y, pitch, sway}: metry i radiany; sway to sam ruch nadwozia względem kół. */
export function createBumpRide({base=2.68,w=10.5,damp=.3}={}){
  let pos=0,vel=0,last=0;const out={y:0,pitch:0,sway:0};
  return {step({bumps=[],x=0,z=0,dir=[0,-1],dt}){
    const a=base/2,f=bumps.length?groundAt(bumps,x+dir[0]*a,z+dir[1]*a):0,r=bumps.length?groundAt(bumps,x-dir[0]*a,z-dir[1]*a):0,goal=Math.atan2(f-r,base);
    if(!f&&!r&&!last&&Math.abs(pos)<1e-5&&Math.abs(vel)<1e-4){pos=vel=0;out.y=out.pitch=out.sway=0;return out}
    const n=Math.max(1,Math.ceil(dt/.008)),h=dt/n;for(let i=0;i<n;i++){const t=last+(goal-last)*(i+1)/n;vel+=(w*w*(t-pos)-2*damp*w*vel)*h;pos+=vel*h}
    last=goal;out.y=(f+r)/2;out.pitch=goal;out.sway=Math.max(-.05,Math.min(.05,(pos-goal)*.9));return out;
  }};
}
