// Pojazdy komunikacji w 3D: bus 8 m, autobusy 11/12 m, przegubowiec 18 m, trolejbus, tramwaje i pociąg.
// Własne bryły o typowych wymiarach, bez znaków i wzorów producentów. Przód to -z, jednostki: metry.
// Rodzaj pojazdu podaje rozkład (scripts/ztm.py, vehicles_ext GZM), a napis na tablicy to linia i kierunek kursu.
import * as THREE from 'three';
import {shadowTexture,makeBeam,carEnv} from './car.js?v=151';

/* ---------- wymiary ---------- */
// s: człony [długość, osie, drzwi po prawej, opcje]; gap: przegub między członami
// y: próg, dół okien, góra okien, koniec ściany, dach, podłoga
const BUS={w:2.55,y:[.29,1.02,2.3,2.72,3.02,.36],rc:.42,rb:.2,bow:.16,rake:.2,wheel:.48,seat:.78};
const TRAM={w:2.4,y:[.2,1.12,2.45,2.86,3.3,.38],rc:.6,rb:.07,bow:.5,rake:.62,rail:true,seat:.85};
export const TYPES={
  b8:{...BUS,w:2.3,y:[.28,1.0,2.18,2.56,2.84,.34],wheel:.4,name:'autobus ok. 8 m',s:[[7.9,[-2.0,2.05],[[-3.55,-2.65],[-.35,.85]]]]},
  b11:{...BUS,name:'autobus ok. 11 m',s:[[10.7,[-2.65,2.5],[[-4.95,-3.8],[-1.1,.15]]]]},
  b12:{...BUS,name:'autobus ok. 12 m',s:[[12,[-3.25,2.65],[[-5.6,-4.4],[-1.5,-.25],[3.75,5.0]]]]},
  b18:{...BUS,name:'autobus przegubowy ok. 18 m',gap:1.2,s:[[10.6,[-2.55,3.35],[[-4.9,-3.7],[-.75,.5]],{back:'join'}],[6.2,[.55],[[-2.35,-1.1],[1.5,2.5]],{front:'join'}]]},
  e12:{...BUS,name:'autobus elektryczny ok. 12 m',packs:3,s:[[12,[-3.25,2.65],[[-5.6,-4.4],[-1.5,-.25],[3.75,5.0]]]]},
  r12:{...BUS,name:'trolejbus ok. 12 m',packs:2,poles:true,s:[[12,[-3.25,2.65],[[-5.6,-4.4],[-1.5,-.25],[3.75,5.0]]]]},
  t:{...TRAM,name:'tramwaj niskopodłogowy',gap:.7,panto:1,s:[[10.8,[1.2],[[-2.9,-1.6],[3.0,4.3]],{back:'join'}],[7.6,[0],[[-2.9,-1.6],[1.6,2.9]],{front:'join',back:'join'}],[10.8,[1.2],[[-2.9,-1.6],[3.0,4.3]],{back:'join',turn:true}]]},
  h:{...TRAM,name:'tramwaj wysokopodłogowy',rc:.35,bow:.1,rake:.3,y:[.34,1.55,2.5,2.78,3.08,.92],panto:0,s:[[13.4,[-3,3],[[-5.7,-4.75],[-1.9,-.75],[1.5,2.65],[4.75,5.7]]]]},
  hh:{...TRAM,name:'dwa wagony wysokopodłogowe',rc:.35,bow:.1,rake:.3,y:[.34,1.55,2.5,2.78,3.08,.92],panto:0,gap:.9,loose:true,s:[[13.4,[-3,3],[[-5.7,-4.75],[-1.9,-.75],[1.5,2.65],[4.75,5.7]]],[13.4,[-3,3],[[-5.7,-4.75],[-1.9,-.75],[1.5,2.65],[4.75,5.7]]]]},
  k:{...TRAM,name:'elektryczny zespół trakcyjny',w:2.85,rc:.95,bow:.9,rake:1.5,y:[.34,1.72,2.72,3.2,3.95,.8],panto:1,gap:.7,both:true,seat:1,s:[[19.5,[-5.4,7.6],[[-3.5,-2.0],[3.6,5.1]],{back:'join'}],[17.5,[-7,7],[[-5,-3.5],[3.5,5]],{front:'join',back:'join'}],[19.5,[-5.4,7.6],[[-3.5,-2.0],[3.6,5.1]],{back:'join',turn:true}]]}
};
export const lengthOf=code=>{const t=TYPES[code]||TYPES.b12;return t.s.reduce((a,s)=>a+s[0],0)+(t.gap||0)*(t.s.length-1)};
export const isRail=code=>!!(TYPES[code]||TYPES.b12).rail;

/* ---------- barwy ---------- */
// GZM: żółte autobusy, fuksja na liniach specjalnych, żółto-zielone trolejbusy, czerwone tramwaje (żółte dopiero wchodzą); Kraków: niebiesko-białe
const PAINT={
  gzm:{body:'#f5b800',low:'#f5b800',top:'#f5b800',roof:'#e2a900',seat:'#24559c',pole:'#f2c21a'},
  lotnisko:{body:'#c4187c',low:'#c4187c',top:'#c4187c',roof:'#a81269',seat:'#24559c',pole:'#f2c21a'},
  trolej:{body:'#f5b800',low:'#3f9b3a',top:'#f5b800',roof:'#3f9b3a',seat:'#24559c',pole:'#f2c21a'},
  tramwaj:{body:'#c2202b',low:'#c2202b',top:'#c2202b',roof:'#8f979e',seat:'#39424d',pole:'#f2c21a'},
  krakow:{body:'#1f5aa6',low:'#1f5aa6',top:'#eef1f3',roof:'#c9ced3',seat:'#1f4f95',pole:'#f2c21a'},
  kolej:{body:'#e9ebee',low:'#1b4e9b',top:'#f2b705',roof:'#a5abb1',seat:'#274b86',pole:'#f2c21a'},
  inne:{body:'#e6e8ea',low:'#8d959c',top:'#e6e8ea',roof:'#c3c8cc',seat:'#39424d',pole:'#f2c21a'}
};
/** Rodzaj i barwy pojazdu: z rozkładu, a gdy go nie podaje, typowy dla przewoźnika. */
export function vehicleOf(trip,line='',code){
  const p=String(trip).split('_')[0];
  if(p==='k')return {code:'k',paint:'kolej',known:false};
  if(p==='t')return {code:'t',paint:'krakow',known:false};
  if(p==='a'||p==='m')return {code:TYPES[code]?code:'b12',paint:'krakow',known:!!TYPES[code]};
  if(p==='g'){const known=!!TYPES[code],c=known?code:/^T-?\d/.test(line)?'t':/^[A-H]$/.test(line)?'r12':'b12';
    return {code:c,paint:c==='r12'?'trolej':isRail(c)?'tramwaj':/^(AP|A\d*N?)$/.test(line)?'lotnisko':'gzm',known}}
  return {code:TYPES[code]?code:'b12',paint:'inne',known:!!TYPES[code]};
}

/* ---------- geometria ---------- */
const rgb=c=>{const k=new THREE.Color(c);return [k.r,k.g,k.b]};
class Mesh3{ // trójkąty z kolorem i (opcjonalnie) współrzędnymi tekstury
  constructor(){this.p=[];this.n=[];this.c=[];this.u=[]}
  tri(a,b,c,na,nb,nc,col,ua,ub,uc){this.p.push(...a,...b,...c);this.n.push(...na,...nb,...nc);this.c.push(...col,...col,...col);if(ua)this.u.push(...ua,...ub,...uc)}
  quad(a,b,c,d,n,col,uv){const m=n[0].length?n:[n,n,n,n];this.tri(a,b,c,m[0],m[1],m[2],col,uv?.[0],uv?.[1],uv?.[2]);this.tri(a,c,d,m[0],m[2],m[3],col,uv?.[0],uv?.[2],uv?.[3])}
  box(w,h,l,x,y,z,col){const X=w/2,Y=h/2,Z=l/2,c=typeof col==='string'?rgb(col):col,v=(a,b,d)=>[x+a*X,y+b*Y,z+d*Z];
    this.quad(v(1,-1,1),v(1,-1,-1),v(1,1,-1),v(1,1,1),[1,0,0],c);this.quad(v(-1,-1,-1),v(-1,-1,1),v(-1,1,1),v(-1,1,-1),[-1,0,0],c);
    this.quad(v(-1,1,1),v(1,1,1),v(1,1,-1),v(-1,1,-1),[0,1,0],c);this.quad(v(-1,-1,-1),v(1,-1,-1),v(1,-1,1),v(-1,-1,1),[0,-1,0],c);
    this.quad(v(-1,-1,1),v(1,-1,1),v(1,1,1),v(-1,1,1),[0,0,1],c);this.quad(v(1,-1,-1),v(-1,-1,-1),v(-1,1,-1),v(1,1,-1),[0,0,-1],c)}
  add(g,col,m){if(m)g.applyMatrix4(m);const q=g.index?g.toNonIndexed():g,c=rgb(col),P=q.attributes.position.array,N=q.attributes.normal.array;for(let i=0;i<P.length;i++){this.p.push(P[i]);this.n.push(N[i])}for(let i=0;i<P.length;i+=3)this.c.push(...c);g.dispose()}
  turn(){for(const a of [this.p,this.n,this.o||[]])for(let i=0;i<a.length;i+=3){a[i]=-a[i];a[i+2]=-a[i+2]}}
  done(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));if(this.o){g.morphAttributes.position=[new THREE.Float32BufferAttribute(this.o,3)]}if(this.u.length)g.setAttribute('uv',new THREE.Float32BufferAttribute(this.u,2));return g}
}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};
const DARK='#0e1013',TRIM='#1b1e22';
/** Obrys z góry: lista punktów z normalną i podziałem na ściany. Zaczyna się w środku przodu i idzie w prawo. */
function outline(t,L,o,cutsR,cutsL){
  const W=t.w/2,join={front:o.front==='join',back:o.back==='join'},rf=join.front?.06:t.rc,rb=join.back?.06:t.rb,out=[];
  const put=(x,z,nx,nz,side,s,f=0)=>{const b=join.front?0:f*t.bow*(x/W)**2;out.push({x,z:z+b,nx,nz,side,s,f})};
  const arc=(cx,cz,r,a0,a1,side,f)=>{const n=join[side==='F'?'front':'back']?2:7;for(let i=1;i<n;i++){const a=a0+(a1-a0)*i/n;put(cx+Math.sin(a)*r,cz-Math.cos(a)*r,Math.sin(a),-Math.cos(a),side,cx+Math.sin(a)*r,f?Math.max(0,Math.cos(a)):0)}};
  const H=Math.PI/2,across=[0,.3,.6,.8,1].map(v=>v*(W-rf)),acrossB=[0,.4,.85,1].map(v=>v*(W-rb));
  for(const x of across)put(x,-L/2,0,-1,'F',x,1);
  arc(W-rf,-L/2+rf,rf,0,H,'F',true);
  for(const z of [...cutsR].sort((a,b)=>a-b))put(W,z,1,0,'R',z);
  arc(W-rb,L/2-rb,rb,H,2*H,'B');
  for(const x of [...acrossB].reverse())put(x,L/2,0,1,'B',x);for(const x of acrossB.slice(1))put(-x,L/2,0,1,'B',-x);
  arc(-W+rb,L/2-rb,rb,2*H,3*H,'B');
  for(const z of [...cutsL].sort((a,b)=>b-a))put(-W,z,-1,0,'L',z);
  arc(-W+rf,-L/2+rf,rf,3*H,4*H,'F',true);
  for(const x of [...across].reverse())put(-x||0,-L/2,0,-1,'F',-x,1);
  return out;
}
/** Jeden człon: karoseria, szyby, wnętrze, lampy, tablice, skrzydła drzwi. */
function section(t,[L,axles,doors,o={}],P,first,last){
  const W=t.w/2,[y0,y1,y2,y3,H,yf]=t.y,body=new Mesh3(),glass=new Mesh3(),inner=new Mesh3(),lamp=new Mesh3(),sign=new Mesh3(),leaf=new Mesh3(),pane=new Mesh3();
  const mirror=!!o.turn,nose=o.front!=='join',tail=o.back!=='join',doorsR=mirror&&!t.both?[]:doors,doorsL=mirror?doors:t.both?doors:[];
  const rf=nose?t.rc:.06,rb=tail?t.rb:.06,zA=-L/2+rf,zB=L/2-rb;
  // podział ściany na okna i słupki między drzwiami
  const split=list=>{const cuts=new Set([zA,zB]),win=[];let z=zA+(nose?.02:.12);
    for(const d of [...list,[zB-.06,zB-.06]]){const a=z,b=d[0]-.07;if(b-a>.35){const n=Math.max(1,Math.round((b-a)/1.45)),w=(b-a)/n;for(let i=0;i<n;i++)win.push([a+w*i+.03,a+w*(i+1)-.03])}z=d[1]+.07;if(d[1]>d[0]){cuts.add(d[0]);cuts.add(d[1])}}
    for(const [a,b] of win){cuts.add(a);cuts.add(b)}return {cuts:[...cuts],win}};
  const R=split(doorsR),Lf=split(doorsL),plan=outline(t,L,o,R.cuts,Lf.cuts),stripe=y0+(y1-y0)*.52;
  const rows=[[y0,.06],[y0+.07,0],[stripe,0],[y1,0],[y2,0],[y3,.03],[y3+(H-y3)*.5,.09],[y3+(H-y3)*.85,.24],[H,.5]];
  const inset=y=>{let i=1;while(i<rows.length-1&&rows[i][0]<y)i++;const [a,p]=rows[i-1],[b,q]=rows[i];return p+(q-p)*Math.max(0,Math.min(1,(y-a)/(b-a)))};
  const lean=y=>nose?t.rake*Math.max(0,(y-y1*.8)/(H-y1*.8))**1.25:0;
  const at=(q,y,out=0)=>{const i=inset(y)-out;return [q.x-q.nx*i,y,q.z-q.nz*i+q.f*lean(y)]};
  const grid=plan.map(q=>rows.map(([y])=>at(q,y))),N=plan.length,M=rows.length,nor=grid.map(r=>r.map(()=>[0,0,0]));
  for(let i=0;i<N-1;i++)for(let j=0;j<M-1;j++){const n=cross(sub(grid[i][j+1],grid[i][j]),sub(grid[i+1][j],grid[i][j]));const u=Math.hypot(...n)>1e-9?unit(n):[0,0,0],m=[plan[i].nx+plan[i+1].nx,.0,plan[i].nz+plan[i+1].nz],s=(u[0]*m[0]+u[2]*m[2]<0)?-1:1;for(const [a,b] of [[i,j],[i+1,j],[i,j+1],[i+1,j+1]])for(let k=0;k<3;k++)nor[a][b][k]+=u[k]*s}
  for(let j=0;j<M;j++){const s=nor[0][j].map((v,k)=>v+nor[N-1][j][k]);nor[0][j]=s;nor[N-1][j]=s}
  const C={body:rgb(P.body),low:rgb(P.low),top:rgb(P.top),roof:rgb(P.roof),dark:rgb(DARK),trim:rgb(TRIM),glass:rgb('#ffffff')};
  const into=(s,l)=>l.some(([a,b])=>s>a&&s<b);
  const kind=(side,s,j)=>{ // j: pas między wierszami
    if(j>=6)return ['body','roof'];if(j===5)return ['body',side==='F'||side==='B'?'top':'roof'];
    if(side==='F'&&!nose||side==='B'&&!tail)return ['body','trim'];
    if(side==='R'||side==='L'){const door=into(s,side==='R'?doorsR:doorsL);if(door&&j<4)return null;if(j===3)return into(s,side==='R'?R.win:Lf.win)?['glass']:['body','dark'];if(j===4)return ['body','top'];return ['body',j===0?'trim':j===1?'low':'body']}
    if(side==='F')return j===3?['glass']:j===4?['body','dark']:['body',j===0?'trim':j===1?'low':'body'];
    return j===3?(Math.abs(s)<W*.72?['glass']:['body','body']):j===4?['body','top']:['body',j===0?'trim':j===1?'low':'body'];
  };
  for(let i=0;i<N-1;i++)for(let j=0;j<M-1;j++){
    const a=plan[i],b=plan[i+1],side=a.side===b.side?a.side:(a.side==='R'||a.side==='L')?b.side:a.side,k=kind(side,(a.s+b.s)/2,j);if(!k)continue;
    (k[0]==='glass'?glass:body).quad(grid[i][j],grid[i][j+1],grid[i+1][j+1],grid[i+1][j],[unit(nor[i][j]),unit(nor[i][j+1]),unit(nor[i+1][j+1]),unit(nor[i+1][j])],C[k[1]||'glass']);
  }
  for(let i=0;i<N-1;i++)body.tri([0,H,0],grid[i+1][M-1],grid[i][M-1],[0,1,0],[0,1,0],[0,1,0],C.roof);
  for(let i=0;i<N-1;i++)body.tri([0,y0,0],grid[i][0],grid[i+1][0],[0,-1,0],[0,-1,0],[0,-1,0],C.dark);
  /* naklejka na ścianie wzdłuż obrysu: u = odległość od środka przodu w prawo */
  const cum=[0];for(let i=1;i<N;i++)cum.push(cum[i-1]+Math.hypot(plan[i].x-plan[i-1].x,plan[i].z-plan[i-1].z));const all=cum[N-1];
  const on=u=>{u=((u%all)+all)%all;let i=1;while(i<N-1&&cum[i]<u)i++;const a=plan[i-1],b=plan[i],f=(u-cum[i-1])/(cum[i]-cum[i-1]||1),m=k=>a[k]+(b[k]-a[k])*f;return {x:m('x'),z:m('z'),nx:m('nx'),nz:m('nz'),f:m('f')}};
  const uR=z=>{const i=plan.findIndex(q=>q.side==='R'),q=plan[i];return cum[i]+(z-q.z)},uB=x=>{const i=plan.findIndex(q=>q.side==='B'&&q.nz===1&&Math.abs(q.x)<.01);return cum[i]-x};
  const patch=(g,ua,ub,ya,yb,out,col,uv)=>{const n=Math.max(1,Math.round(Math.abs(ub-ua)/.1));for(let i=0;i<n;i++){const s=i/n,e=(i+1)/n,p=on(ua+(ub-ua)*s),q=on(ua+(ub-ua)*e),n1=[p.nx,0,p.nz],n2=[q.nx,0,q.nz];
    g.quad(at(p,ya,out),at(p,yb,out),at(q,yb,out),at(q,ya,out),[n1,n1,n2,n2],rgb(col),uv&&[[uv[2]+(uv[0]-uv[2])*s,uv[1]],[uv[2]+(uv[0]-uv[2])*s,uv[3]],[uv[2]+(uv[0]-uv[2])*e,uv[3]],[uv[2]+(uv[0]-uv[2])*e,uv[1]]])}};
  // tablice: pasy tekstury od góry: przód, bok, tył (patrz board)
  const A=[0,2/3,1,1],B=[0,1/3,1,2/3],E=[0,0,1/3,1/3],mid=(y2+y3)/2;
  if(nose){const w=Math.min(W*.8,W-rf*.55),h=w*2*72/528/2;patch(sign,-w,w,mid-h,mid+h,.012,'#fff',A);
    const hy=(y0+y1)/2+.02,x=W-rf*.75;for(const k of [-1,1]){if(first||mirror)patch(lamp,k*x-.19,k*x+.19,hy-.07,hy+.07,.026,mirror?'#ff2418':'#fff6e2');patch(body,k*x-.24,k*x+.24,hy-.12,hy+.12,.016,DARK)}
    patch(body,-W*.55,W*.55,y0+.1,y0+.24,.016,DARK);
    if(!t.rail||t.rc<.5)for(const k of [-1,1])for(const [dx,len] of [[.1,.95]]){const p=on(k*dx),a=at(p,y1+.05,.03);body.box(len,.02,.02,a[0]+k*.42,a[1]+.05,a[2]-.02,DARK)}
    if(!t.rail)for(const k of [-1,1]){const p=on(k*(W-.1)),a=at(p,y2-.05,.1);body.box(.2,.42,.12,k*(W+.17),y2-.25,-L/2+.28,DARK);body.box(.3,.05,.06,k*(W+.02),y2+.02,-L/2+.34,DARK)}}
  if(tail&&!mirror){const x=W-.3;for(const k of [-1,1]){patch(lamp,uB(k*x)-.08,uB(k*x)+.08,y1-.34,y1-.02,.026,'#d3160f');patch(body,uB(k*x)-.11,uB(k*x)+.11,y1-.38,y1+.02,.016,DARK)}
    patch(sign,uB(.35),uB(-.35),y2-.36,y2-.1,.014,'#fff',E);if(!t.rail)patch(body,uB(.75),uB(-.75),y0+.14,y1-.2,.016,TRIM)}
  // tablica boczna za szybą w pierwszym dłuższym oknie za przednimi drzwiami
  const sideWin=!mirror&&first&&R.win.find(([a,b])=>a>doors[0][1]-.1&&b-a>.9);
  if(sideWin){const w=Math.min(1.45,sideWin[1]-sideWin[0]-.06),z=(sideWin[0]+sideWin[1])/2,h=w*72/528;patch(sign,uR(z-w/2),uR(z+w/2),y2-.06-h,y2-.06,.012,'#fff',B)}
  /* koła albo wózki */
  for(const z of axles){
    if(t.rail){body.box(t.w-.5,.34,2.5,0,.3,z,'#15171a');for(const s of [-1,1])for(const dz of [-.9,.9])body.add(new THREE.CylinderGeometry(.33,.33,.1,18).rotateZ(Math.PI/2),'#4a4f55',new THREE.Matrix4().makeTranslation(s*.74,.33,z+dz));continue}
    const r=t.wheel;
    for(const s of [-1,1]){const pts=[];for(let i=0;i<=12;i++){const a=Math.PI*i/12;pts.push([Math.cos(a)*(r+.11),r+Math.sin(a)*(r+.11)])}
      for(let i=0;i<12;i++){const a=pts[i],b=pts[i+1],x=s*(W+.006),v=[[x,y0-.01,z+a[0]],[x,a[1],z+a[0]],[x,b[1],z+b[0]],[x,y0-.01,z+b[0]]];if(s<0)v.reverse();body.quad(v[3],v[2],v[1],v[0],[s,0,0],C.dark)}
      const wheel=(R0,w,x,c,seg=26)=>body.add(new THREE.CylinderGeometry(R0,R0,w,seg).rotateZ(Math.PI/2),c,new THREE.Matrix4().makeTranslation(s*x,r,z));
      wheel(r,.3,W-.13,'#17181a');wheel(r*.62,.02,W+.026,'#8b9197');wheel(r*.5,.02,W+.034,'#5d6369');wheel(r*.2,.06,W+.04,'#a7adb3',14);
      for(let i=0;i<10;i++){const a=i*Math.PI/5;body.box(.02,.035,.035,s*(W+.05),r+Math.sin(a)*r*.34,z+Math.cos(a)*r*.34,'#c6cbd0')}}
  }
  /* dach: klimatyzacja, baterie, pantograf, pałąki */
  const unitBox=(w,h,l,z,c=P.roof)=>{body.box(w,h,l,0,H+h/2-.03,z,c);body.box(w*.8,.02,l*.7,0,H+h-.02,z,TRIM)};
  unitBox(t.w*.62,.2,1.9,nose?-L*.16:0);if(!t.rail)body.box(.7,.05,.7,0,H+.01,L*.14,'#b9bec3');for(let i=0;i<(t.packs||0);i++)unitBox(t.w*.72,.27,1.7,L*.02+i*1.85);if(t.rail)unitBox(t.w*.7,.3,2.2,L*.24);
  if(t.poles)for(const s of [-1,1]){const a=new THREE.Vector3(s*.28,H+.3,-.6),b=new THREE.Vector3(s*.3,5.5,L/2-.3),d=b.clone().sub(a);body.add(new THREE.CylinderGeometry(.03,.045,d.length(),8),'#2b2e32',new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()),new THREE.Vector3(1,1,1)))}
  if(o.panto){const rod=(a,b,r=.025)=>{const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),d=q.clone().sub(p);body.add(new THREE.CylinderGeometry(r,r,d.length(),6),'#7c1f22',new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()),new THREE.Vector3(1,1,1)))},top=H+1.25,z=-L*.02;
    body.box(1.1,.08,1.1,0,H+.06,z,'#3a3f45');for(const s of [-1,1]){rod([s*.35,H+.1,z+.5],[s*.18,H+.65,z-.65]);rod([s*.18,H+.65,z-.65],[s*.3,top,z+.15],.018)}for(const dz of [0,.3])body.box(1.6,.035,.05,0,top,z+dz,'#4b5056')}
  /* wnętrze */
  const wall='#c9ced2',za=-L/2+(nose?rf+.1:.05),zb=L/2-.1,len=zb-za,cz=(za+zb)/2;
  inner.box(t.w-.14,.05,len,0,yf-.02,cz,'#5a6068');inner.box(t.w-.2,.03,len,0,y3-.02,cz,'#dfe3e6');
  for(const s of [-1,1]){inner.box(.16,.025,len*.96,s*.55,y3-.05,cz,[1.7,1.65,1.5]);const list=s>0?doorsR:doorsL;let z=za;for(const d of [...list,[zb,zb]]){const l=d[0]-z;if(l>.05)inner.box(.05,y1-yf,l,s*(W-.07),(y1+yf)/2,z+l/2,wall);z=d[1]}}
  if(tail)inner.box(t.w-.2,y1-yf+.1,.1,0,(y1+yf)/2,L/2-.16,wall);
  const near=(z,l,m)=>l.some(([a,b])=>z>a-m&&z<b+m),pole=(x,z)=>inner.box(.035,y3-yf-.05,.035,x,(y3+yf)/2,z,P.pole);
  const start=nose?za+(t.rail?1.5:1.75):za+.5;
  for(let z=start,i=0;z<zb-.45;z+=t.seat,i++){
    for(const s of [-1,1]){const list=s>0?doorsR:doorsL,other=s>0?doorsL:doorsR;if(near(z,list,.45)||s<0&&near(z,other,.1)&&!t.both)continue;
      const lift=!t.rail&&axles.some(a=>Math.abs(z-a)<.75)?.22:0,wide=t.w>2.5?2:s>0?1:2;
      for(let n=0;n<wide;n++){const x=s*(W-.36-n*.45);inner.box(.41,.07,.4,x,yf+.44+lift,z,P.seat);inner.box(.41,.62,.06,x,yf+.74+lift,z+.22,P.seat);inner.box(.06,.42+lift,.3,x,yf+.22+lift/2,z,'#3d434a')}
      if(i%2===0)pole(s*(W-.36-(wide-1)*.45-.24),z+.22)}
  }
  for(const [l,s] of [[doorsR,1],[doorsL,-1]])for(const [a,b] of l){pole(s*(W-.2),a-.06);pole(s*(W-.2),b+.06)}
  for(const s of [-1,1])inner.box(.03,.03,len*.8,s*.42,yf+1.85<y3-.2?yf+1.85:y3-.25,cz,P.pole);
  if(nose){ // kabina: pulpit, przegroda, kierowca tylko w czole jazdy
    const z=-L/2+rf*.35+t.rake*.35+.35,x=t.rail?0:-.55;inner.box(t.w*.78,.3,.4,0,y1-.12,z,'#23272b');inner.box(t.rail?t.w-.3:1.05,y2-yf-.3,.04,t.rail?0:-W+.62,(y2+yf-.3)/2,za+(t.rail?1.05:1.2),'#6a7178');
    if(!mirror&&first){const y=Math.max(yf+.5,y1-.35);inner.box(.44,.62,.1,x,y+.25,z+.78,'#1d2024');inner.box(.42,.5,.24,x,y+.27,z+.62,'#2b3a55');inner.add(new THREE.SphereGeometry(.12,12,10),'#d8a888',new THREE.Matrix4().makeTranslation(x,y+.66,z+.6));inner.add(new THREE.SphereGeometry(.125,12,8,0,Math.PI*2,0,1.5),'#2a211b',new THREE.Matrix4().makeTranslation(x,y+.68,z+.62));
      for(const s of [-1,1])inner.box(.09,.09,.42,x+s*.2,y+.26,z+.38,'#2b3a55');if(!t.rail)inner.add(new THREE.TorusGeometry(.22,.018,8,22).rotateX(-1.0),'#15171a',new THREE.Matrix4().makeTranslation(x,y+.28,z+.2))}}
  /* drzwi: dwa skrzydła składane do środka; położenie otwarte jest drugim zestawem punktów tej samej siatki */
  for(const [l,s] of [[doorsR,1],[doorsL,-1]])for(const [a,b] of l){const w=(b-a)/2;[0,1].forEach(i=>{const z=a+w*(i+.5),x=s*(W-.02),h=y2-y0-.06,y=(y2+y0)/2,from=[leaf.p.length,pane.p.length];
    for(const dz of [-1,1])leaf.box(.05,h,.06,x,y,z+dz*(w/2-.03),DARK);leaf.box(.05,.07,w,x,y2-.06,z,DARK);leaf.box(.05,.16,w,x,y0+.1,z,DARK);
    const X=x+s*.01,v=[[X,y0+.18,z+w/2],[X,y0+.18,z-w/2],[X,y2-.09,z-w/2],[X,y2-.09,z+w/2]];if(s<0)v.reverse();pane.quad(...v,[s,0,0],C.glass);
    const edge=i?b:a,k=i?-1:1;[leaf,pane].forEach((g,j)=>{g.o??=[];for(let q=from[j];q<g.p.length;q+=3)g.o.push(x-s*Math.abs(g.p[q+2]-edge),g.p[q+1],edge+k*(.05+s*(x-g.p[q])))})})}
  for(let i=0;i<inner.p.length;i+=3){const f=.66+.26*inner.n[i+1]+.1*Math.abs(inner.n[i+2]);for(let k=0;k<3;k++)inner.c[i+k]*=f}
  const parts={body,glass,inner,lamp,sign,leaf,pane};
  for(const k of Object.keys(parts)){const g=parts[k];if(mirror)g.turn();parts[k]=g.p.length?g.done():null}
  return parts;
}
/** Miech przegubu: harmonijka węższa od nadwozia. */
function bellows(t,gap){
  const g=new Mesh3(),W=t.w/2-.07,[y0,,,y3,H]=t.y,n=9,l=gap+.16;
  const ring=(i,k)=>{const z=-l/2+l*i/n,d=k?.07:0;return [[W-d,y0+.05,z],[W-d,y3-.05,z],[W-.3-d,H-.1-d*.5,z],[-W+.3+d,H-.1-d*.5,z],[-W+d,y3-.05,z],[-W+d,y0+.05,z]]};
  for(let i=0;i<n;i++){const a=ring(i,i%2),b=ring(i+1,(i+1)%2);for(let j=0;j<5;j++){const nn=unit(cross(sub(a[j+1],a[j]),sub(b[j],a[j])));g.quad(a[j],a[j+1],b[j+1],b[j],nn.map(v=>-v),rgb(i%2?'#2c3035':'#1d2024'))}}
  return g.done();
}

/* ---------- tablica elektroniczna ---------- */
const COLS=176,ROWS=24;
/** Rozmieszczenie napisu na tablicy: numer linii i kierunek w jednym albo dwóch wierszach. */
export function boardLayout(line,head,measure){
  const gap=6,lw=Math.min(measure(line,24),64),room=COLS-lw-gap-2;
  if(measure(head,19)<=room)return {lw,x:lw+gap,rows:[[head,19]]};
  const words=head.split(' ');let best=null;
  for(let i=1;i<words.length;i++){const a=words.slice(0,i).join(' '),b=words.slice(i).join(' '),w=Math.max(measure(a,12),measure(b,12));if(!best||w<best.w)best={w,rows:[[a,12],[b,12]]}}
  return {lw,x:lw+gap,rows:best&&best.w<=measure(head,19)?best.rows:[[head,19]]};
}
function board(line,head){
  const c=document.createElement('canvas'),S=3;c.width=COLS*S;c.height=ROWS*S*3;const x=c.getContext('2d');x.fillStyle='#050403';x.fillRect(0,0,c.width,c.height);
  const small=document.createElement('canvas');small.width=COLS;small.height=ROWS;const q=small.getContext('2d',{willReadFrequently:true}),font=h=>`${h>14?700:600} ${h}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`;
  const measure=(s,h)=>{q.font=font(h);return q.measureText(s).width};
  const write=(s,h,px,base,room)=>{q.font=font(h);const w=q.measureText(s).width,k=Math.min(1,room/w);q.save();q.translate(px,base);q.scale(k,1);q.fillText(s,0,0);q.restore()};
  const dots=(top,cols)=>{const d=q.getImageData(0,0,COLS,ROWS).data;for(let j=0;j<ROWS;j++)for(let i=0;i<cols;i++){const a=d[(j*COLS+i)*4+3];x.fillStyle=a>95?'#ffa51e':'#1b1206';x.beginPath();x.arc(i*S+S/2,top+j*S+S/2,a>95?1.45:.9,0,7);x.fill()}};
  q.fillStyle='#fff';q.textBaseline='alphabetic';const t=boardLayout(line,head,measure);
  write(line,24,1,ROWS-3.5,t.lw);if(t.rows.length===1)write(t.rows[0][0],19,t.x,ROWS-5,COLS-t.x-1);else t.rows.forEach(([s,h],i)=>write(s,h,t.x,i?ROWS-1.5:ROWS/2-2,COLS-t.x-1));
  dots(0,COLS);dots(ROWS*S,COLS);
  q.clearRect(0,0,COLS,ROWS);const w=measure(line,24),third=COLS/3;write(line,24,Math.max(1,(third-w)/2),ROWS-3.5,third-2);dots(ROWS*S*2,Math.ceil(third));
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;tex.generateMipmaps=true;return tex;
}

/* ---------- pojazd ---------- */
let M=null;const models=new Map();
function materials(){
  if(M)return M;const side=THREE.DoubleSide;
  M={body:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.05,envMapIntensity:.3}),
    glass:new THREE.MeshStandardMaterial({color:'#10161b',roughness:.06,metalness:.3,transparent:true,opacity:.5,depthWrite:false,envMapIntensity:.7}),
    inner:new THREE.MeshBasicMaterial({vertexColors:true}),lamp:new THREE.MeshBasicMaterial({vertexColors:true,side}),
    shade:new THREE.MeshBasicMaterial({map:shadowTexture(),color:0,transparent:true,opacity:.6,depthWrite:false})};
  return M;
}
function model(code,paint){
  const key=code+paint;if(!models.has(key)){const t=TYPES[code]||TYPES.b12,P=PAINT[paint]||PAINT.inne;models.set(key,{t,sections:t.s.map((s,i)=>section(t,t.panto===i?[s[0],s[1],s[2],{...s[3],panto:true}]:s,P,i===0,i===t.s.length-1)),bellows:t.gap&&!t.loose?bellows(t,t.gap):null})}
  return models.get(key);
}
/** Jasność wnętrza, szyb i lamp dla pory dnia; wspólna dla wszystkich pojazdów. */
export function lightVehicles(scene,l){
  const m=materials(),night=l.name==='night';if(m.now===l.name)return;m.now=l.name;
  m.inner.color.setScalar(night?.92:.42);m.glass.opacity=night?.2:.5;m.lamp.color.setScalar(night?1:.85);scene.environment=carEnv(l.name);m.body.envMapIntensity=night?.45:.3;
}
/** {group,pose,setNear,setOpen}: pose dostaje funkcję punktu na trasie (metry od środka pojazdu, + do przodu) → [x,z]. */
export function makeTransit({code,paint,line,head}){
  const m=materials(),{t,sections,bellows:fold}=model(code,paint),group=new THREE.Group(),parts=[],folds=[],total=lengthOf(code);let led=null,near=false,open=0,beam=null;
  const mk=(g,mat,parent)=>{if(!g)return null;const o=new THREE.Mesh(g,mat);o.frustumCulled=false;parent.add(o);return o};
  let edge=total/2;
  sections.forEach((s,i)=>{const L=t.s[i][0],g=new THREE.Group(),p={g,a:edge,b:edge-L,near:[]};group.add(g);
    const shade=mk(new THREE.PlaneGeometry(t.w*1.25,L*1.05).rotateX(-Math.PI/2).translate(0,.04,0),m.shade,g);shade.renderOrder=-1;
    mk(s.body,m.body,g);p.near.push(mk(s.inner,m.inner,g));const lamp=mk(s.lamp,m.lamp,g);if(lamp)lamp.renderOrder=3;
    p.leaf=[mk(s.leaf,m.body,g),mk(s.pane,m.glass,g)];
    const glass=mk(s.glass,m.glass,g);glass.renderOrder=2;if(p.leaf[1])p.leaf[1].renderOrder=2;
    p.sign=s.sign;parts.push(p);edge-=L+(t.gap||0)});
  if(fold)for(let i=1;i<sections.length;i++){const g=mk(fold,m.body,group);folds.push(g)}
  const api={group,total,code,
    /** k: powiększenie przy oddalonej mapie */
    pose(at,k=1){
      const P=o=>{const q=at(o*k);return [q[0]/k,q[1]/k]};let prev=null;
      parts.forEach((p,i)=>{const a=P(p.a),b=P(p.b),h=Math.atan2(-(a[0]-b[0]),-(a[1]-b[1]));p.g.position.set((a[0]+b[0])/2,0,(a[1]+b[1])/2);p.g.rotation.y=h;
        if(folds[i-1]){const f=folds[i-1];f.position.set((prev.x+a[0])/2,0,(prev.z+a[1])/2);f.rotation.y=prev.h+Math.atan2(Math.sin(h-prev.h),Math.cos(h-prev.h))/2}prev={x:b[0],z:b[1],h}});
      group.scale.setScalar(k);
    },
    /** z bliska: wnętrze i tablice; z daleka sama karoseria */
    setNear(v){
      if(v===near)return;near=v;
      if(v&&!led){led=new THREE.MeshBasicMaterial({map:board(line,head)});for(const p of parts)if(p.sign){const s=mk(p.sign,led,p.g);s.renderOrder=3;p.near.push(s)}}
      for(const p of parts)for(const n of p.near)if(n)n.visible=v;
    },
    setOpen(v){if(v===open)return;open=v;const e=v*v*(3-2*v);for(const p of parts)for(const q of p.leaf)if(q)q.morphTargetInfluences[0]=e},
    setBeam(v){if(v&&!beam){beam=makeBeam();beam.rotation.x=-Math.PI/2;beam.position.set(0,.07,-t.s[0][0]/2-14.5);beam.frustumCulled=false;parts[0].g.add(beam)}if(beam)beam.visible=v},
    get open(){return open},
    dispose(){if(led){led.map.dispose();led.dispose()}if(beam){beam.geometry.dispose();beam.material.dispose()}}
  };
  for(const p of parts)for(const n of p.near)if(n)n.visible=false;
  api.pose(o=>[0,-o]);return api;
}
