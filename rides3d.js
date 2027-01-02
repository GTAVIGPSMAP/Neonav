// Modele z garażu: jeden budowniczy, wiele nadwozi. Wszystkie bryły i marki są wymyślone na potrzeby tej aplikacji.
// Przód to -z, metry. Kształt opisują krzywe wzdłuż auta (szerokość, maska, linia okien, próg, dach), reszta to detale nakładane na te powierzchnie.
import * as THREE from 'three';
import {curve,sheet,merge,at,glowTexture,shadowTexture,makeBeam,carRig} from './car.js?v=153';
import {lightShow,flowStrips} from './swiatla.js?v=153';
import {fitSpec,dress} from './mojeauto.js?v=153';
import {reshape} from './mojeauto-ksztalt.js?v=153';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),box=(w,h,d,x,y,z,rx=0,ry=0,rz=0)=>at(new THREE.BoxGeometry(w,h,d),x,y,z,rx,ry,rz),pair=f=>[f(1),f(-1)];
const cyl=(r1,r2,h,n,x,y,z,rx=0,ry=0,rz=0)=>at(new THREE.CylinderGeometry(r1,r2,h,n),x,y,z,rx,ry,rz);
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')]};
const texture=c=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t};
/** Krzywa skrócona: kształt opisany w ułamku długości auta (0 = przód, 1 = tył). */
const along=(p,z0,z1)=>curve(p.map(([t,y])=>[z0+(z1-z0)*t,y]));

/* ---------- opisy nadwozi ---------- */
export const BODIES={
  suv:{len:4.72,R:.375,axle:[-1.4,1.38],track:.80,
    half:[[0,.7],[.025,.83],[.07,.9],[.15,.945],[.3,.945],[.6,.945],[.8,.955],[.93,.93],[.98,.89],[1,.82]],
    deck:[[0,.93],[.03,1.0],[.1,1.055],[.28,1.115],[.45,1.13],[.8,1.14],[1,1.12]],belt:[[0,.86],[.05,.93],[.2,1.0],[.45,1.02],[.8,1.05],[1,1.04]],
    sill:[[0,.42],[.05,.3],[.12,.26],[.88,.27],[.95,.33],[1,.44]],
    cab:[.265,.988],top:[[.265,1.12],[.33,1.36],[.4,1.58],[.46,1.665],[.6,1.7],[.8,1.685],[.9,1.655],[.94,1.56],[.97,1.33],[.988,1.13]],roof:[[.265,.8],[.4,.66],[.6,.655],[.85,.64],[.94,.65],[.988,.74]],
    roofA:.425,roofB:.925,pillars:[.545,.775],tail:.885,cladding:1,rails:1,spoiler:.16,rear:'bar',front:'slim',grille:'mesh',wheel:'twin5',plate:.62,exhaust:'hidden',skid:1},
  hatch:{len:4.08,R:.325,axle:[-1.24,1.28],track:.755,
    half:[[0,.64],[.03,.78],[.08,.85],[.18,.885],[.35,.88],[.6,.885],[.8,.905],[.94,.875],[1,.76]],
    deck:[[0,.68],[.04,.78],[.12,.87],[.25,.95],[.45,.985],[.8,1.01],[1,.98]],belt:[[0,.62],[.05,.72],[.2,.83],[.45,.87],[.8,.92],[1,.9]],
    sill:[[0,.3],[.05,.2],[.9,.2],[.96,.28],[1,.38]],
    cab:[.25,.985],top:[[.25,.94],[.34,1.2],[.42,1.385],[.5,1.455],[.62,1.475],[.8,1.44],[.885,1.38],[.93,1.24],[.965,1.05],[.985,.98]],roof:[[.25,.72],[.42,.59],[.6,.585],[.88,.56],[.985,.66]],
    roofA:.44,roofB:.875,pillars:[.565],tail:.8,spoiler:.13,rear:'blocks',front:'round',grille:'bars',wheel:'five',plate:.55,exhaust:'single'},
  kombi:{len:4.86,R:.345,axle:[-1.46,1.42],track:.80,
    half:[[0,.64],[.02,.79],[.06,.88],[.15,.92],[.3,.915],[.6,.91],[.8,.925],[.93,.89],[1,.78]],
    deck:[[0,.66],[.03,.75],[.1,.85],[.25,.95],[.45,.985],[.8,1.01],[1,.99]],belt:[[0,.6],[.05,.7],[.2,.82],[.45,.86],[.8,.9],[1,.9]],
    sill:[[0,.3],[.04,.2],[.92,.2],[.97,.28],[1,.38]],
    cab:[.275,.99],top:[[.275,.95],[.36,1.2],[.44,1.385],[.51,1.45],[.62,1.47],[.8,1.45],[.88,1.42],[.925,1.33],[.965,1.1],[.99,.99]],roof:[[.275,.72],[.44,.6],[.6,.595],[.88,.57],[.99,.68]],
    roofA:.46,roofB:.875,pillars:[.575,.745],tail:.885,rails:1,spoiler:.12,rear:'hook',front:'slim',grille:'bars',wheel:'multi',plate:.5,exhaust:'dual'},
  gt:{len:4.5,R:.352,axle:[-1.32,1.32],track:.835,hips:.05,
    half:[[0,.66],[.02,.81],[.07,.9],[.16,.945],[.32,.915],[.5,.9],[.68,.95],[.8,.965],[.92,.93],[1,.82]],
    deck:[[0,.52],[.03,.6],[.1,.71],[.2,.79],[.36,.83],[.55,.85],[.75,.91],[.9,.94],[.97,.945],[1,.9]],belt:[[0,.46],[.05,.57],[.15,.7],[.4,.74],[.65,.81],[.85,.85],[1,.83]],
    sill:[[0,.24],[.04,.15],[.92,.17],[.97,.25],[1,.36]],
    cab:[.31,.955],top:[[.31,.82],[.39,1.0],[.47,1.18],[.54,1.25],[.62,1.262],[.7,1.225],[.8,1.12],[.9,.99],[.955,.935]],roof:[[.31,.68],[.47,.55],[.6,.53],[.75,.52],[.955,.62]],
    roofA:.49,roofB:.69,pillars:[.61],tail:.69,fast:1,wing:1,rear:'line',front:'blade',grille:'wide',wheel:'y10',plate:.5,exhaust:'quad',vents:1},
  pickup:{len:5.36,R:.41,axle:[-1.72,1.52],track:.82,
    half:[[0,.74],[.02,.86],[.06,.93],[.14,.965],[.3,.955],[.6,.955],[.95,.95],[.985,.93],[1,.9]],
    deck:[[0,1.05],[.02,1.12],[.07,1.17],[.25,1.21],[.4,1.22],[.62,1.23],[.64,1.21],[1,1.2]],belt:[[0,.98],[.04,1.04],[.2,1.1],[.4,1.12],[.64,1.15],[1,1.15]],
    sill:[[0,.5],[.04,.38],[.9,.4],[.96,.45],[1,.55]],
    cab:[.265,.66],top:[[.265,1.2],[.33,1.47],[.385,1.72],[.43,1.82],[.52,1.85],[.6,1.835],[.632,1.77],[.65,1.45],[.66,1.22]],roof:[[.265,.8],[.385,.69],[.52,.68],[.62,.67],[.66,.7]],
    roofA:.405,roofB:.628,pillars:[.505],tail:.612,cladding:1.25,bed:[.672,.985],rear:'tall',front:'block',grille:'bold',wheel:'offroad',plate:.62,exhaust:'hidden',skid:1,lightbar:1},
  van:{len:5.55,R:.345,axle:[-1.85,1.45],track:.85,
    half:[[0,.72],[.02,.85],[.06,.93],[.13,.97],[.3,.985],[.9,.985],[.985,.975],[1,.96]],
    deck:[[0,.98],[.03,1.06],[.08,1.14],[.16,1.24],[.3,1.28],[1,1.28]],belt:[[0,.9],[.04,1.0],[.12,1.1],[.2,1.15],[1,1.18]],
    sill:[[0,.36],[.04,.26],[.95,.28],[1,.42]],
    cab:[.13,.998],top:[[.13,1.22],[.19,1.62],[.25,2.0],[.295,2.28],[.34,2.4],[.45,2.44],[.97,2.44],[.988,2.4],[.996,1.8],[.998,1.3]],roof:[[.13,.82],[.25,.8],[.34,.84],[.98,.85],[.998,.88]],
    roofA:.31,roofB:.99,pillars:[.4],tail:.42,panel:1,rear:'pillar',front:'block',grille:'bars',wheel:'steel',plate:.72,exhaust:'hidden',cladding:.7},
  volt:{len:4.78,R:.36,axle:[-1.48,1.46],track:.81,
    half:[[0,.68],[.02,.82],[.06,.89],[.15,.925],[.35,.905],[.6,.905],[.8,.93],[.93,.89],[1,.78]],
    deck:[[0,.62],[.03,.71],[.1,.82],[.22,.91],[.45,.95],[.75,.985],[.93,1.03],[.98,1.035],[1,.98]],belt:[[0,.56],[.05,.66],[.18,.79],[.45,.83],[.8,.89],[1,.9]],
    sill:[[0,.27],[.04,.18],[.92,.19],[.97,.27],[1,.38]],
    cab:[.23,.955],top:[[.23,.92],[.32,1.14],[.4,1.33],[.48,1.415],[.58,1.43],[.7,1.37],[.82,1.22],[.92,1.075],[.955,1.03]],roof:[[.23,.72],[.4,.6],[.58,.585],[.75,.56],[.955,.66]],
    roofA:.42,roofB:.7,pillars:[.56],tail:.79,fast:1,panorama:1,rear:'full',front:'full',grille:'closed',wheel:'aero',plate:.5,exhaust:'none'},
  liftback:{len:4.555,R:.332,axle:[-1.443,1.243],track:.772,
    half:[[0,.63],[.02,.77],[.06,.85],[.15,.888],[.3,.886],[.6,.888],[.8,.895],[.93,.862],[.98,.81],[1,.75]],
    deck:[[0,.755],[.025,.83],[.09,.895],[.2,.945],[.28,.968],[.45,.985],[.75,1.015],[.9,1.06],[.965,1.082],[1,1.04]],belt:[[0,.69],[.05,.775],[.18,.86],[.45,.892],[.8,.93],[1,.945]],
    sill:[[0,.25],[.04,.19],[.9,.2],[.96,.26],[1,.3]],
    cab:[.262,.957],top:[[.262,.94],[.34,1.175],[.41,1.355],[.47,1.432],[.56,1.458],[.66,1.446],[.74,1.4],[.82,1.305],[.9,1.175],[.957,1.082]],roof:[[.262,.71],[.42,.6],[.6,.592],[.8,.575],[.957,.68]],
    sculpt:1,roofA:.44,roofB:.755,pillars:[.545],tail:.79,fast:1,rear:'wedge',front:'slim',grille:'mesh',wheel:'multi',plate:.58,exhaust:'hidden'},
  sedan:{len:4.6,R:.335,axle:[-1.46,1.29],track:.78,
    half:[[0,.63],[.02,.77],[.06,.855],[.15,.895],[.3,.89],[.6,.892],[.8,.9],[.93,.87],[.98,.82],[1,.76]],
    deck:[[0,.745],[.025,.82],[.09,.885],[.2,.935],[.28,.96],[.45,.98],[.75,1.01],[.84,1.035],[.95,1.07],[.985,1.065],[1,1.02]],belt:[[0,.68],[.05,.765],[.18,.85],[.45,.885],[.8,.925],[1,.94]],
    sill:[[0,.25],[.04,.18],[.9,.19],[.96,.25],[1,.29]],
    cab:[.268,.872],top:[[.268,.935],[.345,1.17],[.415,1.345],[.475,1.412],[.55,1.428],[.63,1.415],[.69,1.365],[.76,1.245],[.83,1.11],[.872,1.05]],roof:[[.268,.71],[.42,.595],[.58,.585],[.72,.58],[.872,.67]],
    sculpt:1,roofA:.445,roofB:.695,pillars:[.54],tail:.735,fast:1,trunk:1,rear:'wedge',front:'slim',grille:'mesh',wheel:'twin5',plate:.62,exhaust:'hidden'}
};

/* ---------- koła ---------- */
function wheelParts(kind,R,w,k){
  const rr=R*(kind==='offroad'||kind==='steel'?.6:.755),o=k*w/2,tyre=[],rim=[],face=[],dark=[],bolts=[];
  // opona: zaokrąglony bok z rantem, bieżnik z rowkami
  const pts=[[rr,-w*.42],[rr+.012,-w*.5],[rr+(R-rr)*.55,-w*.53],[R-.018,-w*.47],[R,-w*.38],[R,-w*.17],[R-.009,-w*.165],[R-.009,-w*.13],[R,-w*.125],[R,w*.125],[R-.009,w*.13],[R-.009,w*.165],[R,w*.17],[R,w*.38],[R-.018,w*.47],[rr+(R-rr)*.55,w*.53],[rr+.012,w*.5],[rr,w*.42]].map(p=>new THREE.Vector2(...p));
  const tg=new THREE.LatheGeometry(pts,40);tg.rotateZ(Math.PI/2);tyre.push(tg);
  if(kind==='offroad')for(let i=0;i<22;i++)for(const s of [-1,1]){const a=i/22*6.283+(s>0?.14:0),b=new THREE.BoxGeometry(w*.3,.03,.062);b.rotateY(s*.35);b.translate(s*w*.3,R+.004,0);b.rotateX(a);tyre.push(b)}
  const barrel=new THREE.LatheGeometry([[rr*.93,-w*.44],[rr*.9,-w*.1],[rr*.9,w*.3],[rr*.99,w*.47],[rr*1.005,w*.5],[rr*.965,w*.5]].map(p=>new THREE.Vector2(p[0],p[1]*-k)),40);barrel.rotateZ(Math.PI/2);rim.push(barrel);
  dark.push(at(new THREE.CircleGeometry(rr*.92,30),-k*w*.12,0,0,0,k*Math.PI/2));
  const spoke=(a,len,r0,wide,narrow,list=rim,x=o*.86,depth=.035,tilt=0)=>{const g=new THREE.CylinderGeometry(narrow/2,wide/2,len,4,1);g.rotateY(Math.PI/4);g.scale(depth/narrow*1.0,1,1);g.translate(0,r0+len/2,0);g.rotateZ(-k*tilt);g.rotateX(a);g.translate(x,0,0);list.push(g)};
  const ring=(r,t,x,list=rim)=>list.push(at(new THREE.TorusGeometry(r,t,8,40),x,0,0,0,Math.PI/2));
  const L=rr*.92-.04;
  if(kind==='twin5')for(let i=0;i<5;i++)for(const d of [-.15,.15])spoke(i*1.2566+d,L,.035,.075,.045);
  if(kind==='five')for(let i=0;i<5;i++){spoke(i*1.2566,L,.035,.105,.07);spoke(i*1.2566,L*.9,.045,.03,.022,face,o*.99,.02)}
  if(kind==='multi')for(let i=0;i<15;i++)spoke(i*.4189,L,.035,.032,.026);
  if(kind==='y10')for(let i=0;i<5;i++){const a=i*1.2566;spoke(a,L*.45,.03,.075,.06);for(const d of [-.2,.2]){const g=new THREE.BoxGeometry(.034,rr*.56,.034);g.rotateX(d*1.05);g.translate(o*.88,rr*.66,Math.sin(d)*rr*.52);g.rotateX(a);rim.push(g)}}
  if(kind==='aero'){const disc=new THREE.CylinderGeometry(rr*.96,rr*.96,.02,40);disc.rotateZ(Math.PI/2);disc.translate(o*.86,0,0);dark.push(disc);for(let i=0;i<5;i++){const g=new THREE.RingGeometry(rr*.34,rr*.93,10,1,i*1.2566,.86);g.rotateY(k*Math.PI/2);g.translate(o*.86+k*.013,0,0);rim.push(g)}ring(rr*.94,.008,o*.93,face)}
  if(kind==='offroad'){for(let i=0;i<6;i++)spoke(i*1.0472,L,.04,.12,.085,rim,o*.72,.05);ring(rr*.93,.02,o*.92,dark);for(let i=0;i<18;i++){const a=i/18*6.283;bolts.push(at(new THREE.SphereGeometry(.009,6,5),o*.92+k*.018,Math.sin(a)*rr*.93,Math.cos(a)*rr*.93))}}
  if(kind==='steel'){const d=new THREE.CylinderGeometry(rr*.95,rr*.8,.05,30);d.rotateZ(-k*Math.PI/2);d.translate(o*.55,0,0);rim.push(d);for(let i=0;i<10;i++){const a=i*.6283;dark.push(at(new THREE.CircleGeometry(.021,10),o*.55+k*.027,Math.sin(a)*rr*.62,Math.cos(a)*rr*.62,0,k*Math.PI/2))}}
  // piasta, śruby, dekielek
  rim.push(cyl(rr*.2,rr*.26,.05,20,o*(kind==='steel'?.68:.84),0,0,0,0,-k*Math.PI/2));bolts.push(cyl(rr*.12,rr*.12,.02,18,o*(kind==='steel'?.86:1)-k*.004,0,0,0,0,Math.PI/2));
  for(let i=0;i<5;i++){const a=i*1.2566+.6;dark.push(cyl(.009,.009,.02,6,o*(kind==='steel'?.8:.94),Math.sin(a)*rr*.19,Math.cos(a)*rr*.19,0,0,Math.PI/2))}
  return {tyre,rim,face,dark,bolts,rr};
}

/** Tablica: niebieski pasek i napis. */
export function plateTexture(plate){
  const [c,x]=cv(256,56);x.fillStyle='#eef0ee';x.fillRect(0,0,256,56);x.fillStyle='#1b3f91';x.fillRect(0,0,26,56);x.fillStyle='#15171a';x.font='700 42px "DIN Alternate","Arial Narrow",Arial,sans-serif';x.textAlign='center';x.fillText(plate,142,43,218);return texture(c);
}
/** Same koło w naszym wzorze, do podmiany we wgranym modelu. Zwraca {spin, still}: część obrotową i nieruchomy zacisk (albo null). k: 1 prawa strona, -1 lewa. */
export function makeWheel(kind,R,w,k,color='#8b9197'){
  const q=wheelParts(kind,R,w,k),dr=q.rr*.74,S=(color,metalness,roughness)=>new THREE.MeshStandardMaterial({color,metalness,roughness,side:THREE.DoubleSide}),satin=S('#8b9096',.85,.42),spin=new THREE.Group();
  const disc=[cyl(dr,dr,.022,32,k*w*.1,0,0,0,0,Math.PI/2),cyl(dr*.45,dr*.45,.05,20,k*w*.13,0,0,0,0,Math.PI/2)];
  for(const [g,m] of [[q.tyre,S('#131415',0,.94)],[q.rim,S(color,.95,.24)],[q.face,S('#c3c8cd',1,.16)],[q.dark,S('#101113',.05,.72)],[[...q.bolts,...disc],satin]])if(g.length)spin.add(new THREE.Mesh(merge(g),m));
  return {spin,still:/steel|aero/.test(kind)?null:new THREE.Mesh(at(new THREE.BoxGeometry(.06,dr*.85,dr*.42),k*w*.13,dr*.1,dr*.72,-.1),S('#a01c1c',.2,.45))};
}
/** spec: {body: klucz BODIES, name, badge, paint}. Dla własnego auta także: dims {len,width,height,base} w metrach, wheel, text (napis na klapie), tint (ciemne szyby z tyłu),
    emblem false = bez znaku, photo true = tył przykryje zdjęcie (bez wycieraczki, napisu i tablicy), lamp = położenie świateł ze zdjęcia. */
export function makeRide({body='suv',name='',badge='',paint='#6d7780',rimPaint,plate='PL 3D 26',dims=null,wheel='',text='',tint=false,emblem:sign=true,photo=false,side:flank=false,nose=false,shape=null,lamp:spot=null,parts:wish=null}={}){
  const base=reshape(fitSpec(dress(BODIES[body]||BODIES.suv,wish,body),dims),shape),S=photo||nose?{...base,smoothRear:photo,smoothNose:nose}:base,KX=S.kx||1,KY=S.ky||1,Z0=-S.len/2,Z1=S.len/2,AY=S.R,ra=S.R+(S.cladding?.075:.06),AX=S.axle,Z=t=>Z0+(Z1-Z0)*t;
  const [half,deck,belt,sill,top,roofHalf]=['half','deck','belt','sill','top','roof'].map(k=>along(S[k],Z0,Z1)),cz0=Z(S.cab[0]),cz1=Z(S.cab[1]);
  const car=new THREE.Group(),shellG=new THREE.Group();car.add(shellG);
  const M={
    paint:new THREE.MeshPhysicalMaterial({color:paint,metalness:.5,roughness:.32,clearcoat:1,clearcoatRoughness:.07,envMapIntensity:.9}),
    glass:new THREE.MeshPhysicalMaterial({color:'#0b1013',metalness:.1,roughness:.03,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.25,transparent:true,opacity:.7,depthWrite:false}),
    black:new THREE.MeshStandardMaterial({color:'#101113',metalness:.05,roughness:.72}),gloss:new THREE.MeshStandardMaterial({color:'#07080a',metalness:.35,roughness:.14}),
    chrome:new THREE.MeshStandardMaterial({color:'#c3c8cd',metalness:1,roughness:.16}),satin:new THREE.MeshStandardMaterial({color:'#8b9096',metalness:.85,roughness:.42}),
    rubber:new THREE.MeshStandardMaterial({color:'#131415',roughness:.94}),rim:new THREE.MeshStandardMaterial({color:rimPaint||'#8b9197',metalness:.95,roughness:.24}),
    seat:new THREE.MeshStandardMaterial({color:'#25272b',roughness:.85}),caliper:new THREE.MeshStandardMaterial({color:{black:'#17181a',yellow:'#d8a516',blue:'#1f4fa0',green:'#2f8a4a'}[wish?.caliper]||'#a01c1c',metalness:.2,roughness:.45})
  };
  M.seat.userData.inside=true;
  const parts={},put=(m,...g)=>(parts[m]??=[]).push(...g.flat());
  const arch=z=>{let y=0;for(const a of AX){const d=Math.abs(z-a);if(d<ra)y=Math.max(y,AY+Math.sqrt(ra*ra-d*d))}return y},flare=z=>AX.reduce((s,a,i)=>s+(.02+(i?S.hips||0:0))*Math.exp(-(((z-a)/.44)**2)),0);
  // przekrój ze zdjęcia: węziej tam, gdzie zderzak albo błotnik się zwęża; ku środkowi auta zanika
  const cut=(z,y)=>{const c=z>0?S.rearCut:S.noseCut;if(!c)return 1;const e=z>0?AX[1]+ra:AX[0]-ra,k=clamp((z-e)/((z>0?Z1:Z0)-e),0,1),lo=sill(z>0?Z1:Z0),q=clamp((y-lo)/(belt(z)-lo),0,1)*7,i=Math.min(6,Math.floor(q));return 1+(c[i]+(c[i+1]-c[i])*(q-i)-1)*k*k*(3-2*k)};
  const V=[0,.1,.3,.5,.62,.7,.8,1];
  const shell=(z,v)=>{
    const w=half(z)+flare(z),lo=Math.max(sill(z),arch(z)),b=Math.max(belt(z),lo+.03),d=Math.max(deck(z),b+.004),cr=.5*(b-lo)+lo;
    const P=[[w-.045,lo],[w-.006,lo+(cr-lo)*.35],[w-.034,cr],[w,b-.055],[w-.016,b],[w*.905,b+(d-b)*.6],[w*.74,d-.008],[0,d+.02]];
    let i=1;while(i<7&&V[i]<v)i++;const t=clamp((v-V[i-1])/(V[i]-V[i-1]),0,1),a=P[i-1],c=P[i],q=i===7?Math.sin(t*Math.PI/2):t,y=a[1]+(c[1]-a[1])*q;return [(a[0]+(c[0]-a[0])*t)*cut(z,y),y];
  };
  const zs=[];for(let i=0;i<=110;i++)zs.push(Z0+(Z1-Z0)*i/110);for(let i=1;i<9;i++)zs.push(Z0+i*.008,Z1-i*.008);
  for(const a of AX)for(const d of [ra+.0005,ra-.0005,ra-.002,ra-.007,ra-.02])zs.push(a+d,a-d);zs.sort((a,b)=>a-b);
  put('paint',pair(k=>sheet(zs.length-1,28,(u,v,i)=>{const p=shell(zs[i],v);return [k*p[0],p[1],zs[i]]},[3,8,14,18,20])));
  /* rzeźba ścian czołowych: warga klapy, cofnięte pole tablicy, wystający zderzak podcięty od dołu */
  const eY=dir=>[Math.max(sill(dir<0?Z0:Z1),0),deck(dir<0?Z0:Z1)],soft=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
  const relief=(dir,x,y)=>{if(!S.sculpt||(dir>0?S.smoothRear:S.smoothNose))return 0; // zdjęcie ma własne przetłoczenia
    const [a,b]=eY(dir),t=(y-a)/(b-a),side=1-Math.min(1,x/half(dir<0?Z0:Z1))**6;
    return dir>0?side*(.05*(1-soft(.4,.47,t))+.022*soft(.72,.93,t)-.022*soft(.47,.53,t)*(1-soft(.68,.76,t))*(1-soft(.62,.8,x/half(Z1)))-.055*(1-soft(0,.16,t))-.03*soft(.95,1.02,t)):side*(.03*(1-soft(.3,.42,t))-.05*(1-soft(0,.14,t))-.05*soft(.72,1,t))};
  /* przód i tył: lekko wypukłe; face(dir,x) mówi, gdzie w głąb leży powierzchnia dla danego x */
  const bulge={[-1]:.075,1:body==='van'||body==='pickup'?.022:.07},end={[-1]:Z0,1:Z1};
  for(const dir of [-1,1])put('paint',pair(k=>sheet(S.sculpt?16:10,S.sculpt?56:20,(u,v)=>{const p=shell(end[dir],v);return [k*p[0]*(1-u),p[1],end[dir]+dir*(bulge[dir]*(1-(1-u)**2)+relief(dir,p[0]*(1-u),p[1]))]})));
  const face=(dir,x)=>{const wt=half(end[dir]);if(x<=wt)return end[dir]+dir*bulge[dir]*(1-(x/wt)**2);let a=0,b=.9;for(let i=0;i<22;i++){const m=(a+b)/2;half(end[dir]-dir*m)<x?a=m:b=m}return end[dir]-dir*a};
  /** Nakładka na przód (-1) albo tył (1): od x0 do x1, od y0 do y1; slant podnosi zewnętrzny koniec. */
  const patch=(dir,k,x0,x1,y0,y1,out=.006,slant=0,taper=1)=>sheet(Math.max(4,Math.ceil((x1-x0)*26)),S.sculpt?6:2,(u,t)=>{const x=x0+(x1-x0)*u,h=(y1-y0)*(1+(taper-1)*u),z=face(dir,x);const y=y0+(y1-y0-h)/2+h*t+slant*u;return [k*x,y,z+dir*(out+relief(dir,x,y))]});
  const wide=(m,dir,x1,y0,y1,out,slant=0,taper=1)=>put(m,pair(k=>patch(dir,k,0,x1,y0,y1,out,slant,taper)));
  /* podwozie, nadkola, progi */
  put('black',box(half(0)*1.62,.2,S.len-.5,0,sill(0)+.16,0),box(half(0)*1.2,.06,S.len-.9,0,sill(0)+.02,0));
  for(const a of AX){put('black',pair(k=>sheet(24,1,(u,t)=>[k*(S.track-.3+(half(a)-S.track+.28)*t),AY+Math.sin(u*Math.PI)*(ra-.004),a-Math.cos(u*Math.PI)*(ra-.004)])),pair(k=>at(new THREE.CircleGeometry(ra,28,0,Math.PI),k*(S.track-.3),AY,a,0,k*Math.PI/2)));
    const lip=S.cladding?.055*S.cladding:.02;put(S.cladding?'black':'gloss',pair(k=>sheet(34,2,(u,t)=>{const g=Math.PI*(.01+.98*u),r=ra-.004+t*lip,z=a-Math.cos(g)*r,y=AY+Math.sin(g)*r;return [k*(half(z)+flare(z)+.012*Math.sin(t*Math.PI)+(S.cladding?.012:.003)-(y<AY+.1?.03:0)),y,z]})))}
  if(S.cladding)put('black',pair(k=>sheet(30,2,(u,t)=>{const z=AX[0]+ra+(AX[1]-AX[0]-2*ra)*u,p=shell(z,.0+t*.2);return [k*(p[0]+.012),p[1]-(t?0:.03),z]})));
  else put('gloss',pair(k=>box(.05,.075,AX[1]-AX[0]-2*ra+.02,k*(half(0)-.035),sill(0)+.02,(AX[0]+AX[1])/2)));
  if(body==='suv'||body==='pickup')put('satin',pair(k=>at(new THREE.CapsuleGeometry(.035,AX[1]-AX[0]-2*ra-.2,4,10),k*(half(0)+.02),sill(0)+.02,(AX[0]+AX[1])/2,Math.PI/2)));
  /* linie drzwi, klamki, wlew, lusterka, znak boczny */
  const seam=(z,v0,v1,lean=0)=>flank||put('black',pair(k=>sheet(14,1,(u,t)=>{const v=v0+(v1-v0)*u,q=z+lean*u+(t-.5)*.011,p=shell(q,v);return [k*(p[0]+.003),p[1]+.001,q]})));
  const zA=Z(S.roofA),doors=[cz0+.42,...S.pillars.map(Z)].slice(0,body==='gt'?2:3);seam(doors[0]-.22,.05,.6,-.06);for(const d of doors.slice(1))seam(d+.02,.05,.6);
  if(!S.panel&&!S.bed){const l=doors.at(-1);if(doors.length<3&&body!=='gt')seam(l+.82,.3,.6,.12)}
  if(S.panel)for(const y of [.25]){seam(Z(.62),.05,.62);put('black',pair(k=>box(.02,.035,1.25,k*(half(1)+.004),belt(1)-.12,Z(.74))))}
  if(!flank)for(const d of [...doors.slice(1),...(body==='liftback'||S.trunk?[doors.at(-1)+.86]:[])]){put('chrome',pair(k=>at(new THREE.CapsuleGeometry(.012,.15,4,8),k*(half(d-.18)+flare(d-.18)+.012),belt(d-.18)-.09,d-.18,Math.PI/2)));put('gloss',pair(k=>at(new THREE.SphereGeometry(.05,12,8),k*(half(d-.18)+flare(d-.18)-.002),belt(d-.18)-.09,d-.18,0,0,0,[.12,.5,1.5])))}
  if(!flank)put('black',[at(new THREE.TorusGeometry(.075,.003,4,26),half(AX[1]-.1)+flare(AX[1]-.1)-.008,belt(AX[1])-.12,AX[1]+(body==='gt'?-.34:.12),0,Math.PI/2)]);
  const mz=cz0+.36,mx=half(mz)+.14,my=belt(mz)+.14;put(body==='van'?'black':'paint',pair(k=>body==='van'?at(new THREE.CapsuleGeometry(.09,.2,6,16),k*mx,my+.08,mz,0,0,0,[1.1,1,.7]):at(new THREE.SphereGeometry(.11,20,14),k*mx,my,mz,0,0,0,[1.1,.68,.75])));put('gloss',pair(k=>box(.17,.022,.05,k*(mx-.12),my-.055,mz+.005)));put('chrome',pair(k=>body==='van'?box(.15,.27,.01,k*mx,my+.08,mz+.062):at(new THREE.CircleGeometry(.082,20),k*mx,my,mz+.085,0,0,0,[1.15,.7,1])));
  /* kabina */
  const cabin=(z,v)=>{const back=S.panel||S.bed?0:clamp((z-Z(.72))/(Z1-Z(.72)),0,1),base=[half(z)-.07-.1*back*back,belt(z)+.018],e=[Math.min(roofHalf(z),base[0]-.02),Math.max(top(z)-(S.panel?.09:.05),base[1]+.004)],m=[0,Math.max(top(z),base[1]+.03)];
    if(v<.42){const t=v/.42;return [base[0]+(e[0]-base[0])*t+Math.sin(t*Math.PI)*.02,base[1]+(e[1]-base[1])*t]}const t=(v-.42)/.58;return [e[0]*(1-t),e[1]+(m[1]-e[1])*Math.sin(t*Math.PI/2)]};
  const cz=[];for(let i=0;i<=54;i++)cz.push(cz0+(cz1-cz0)*i/54);for(let i=1;i<22;i++)cz.push(cz1-i*.012);cz.sort((a,b)=>a-b);
  const pane=q=>pair(k=>sheet(q.length-1,16,(u,v,i)=>{const p=cabin(q[i],v);return [k*p[0],p[1],q[i]]},[7])),zp=Z(S.pillars[0]),glass=pane(tint?[...cz.filter(z=>z<zp),zp]:cz),dark=tint?pane([zp,...cz.filter(z=>z>zp)]):null;
  const strip=(z0,z1,v0,v1,out,k,nu=12,nv=4)=>sheet(nu,nv,(u,t)=>{const f=q=>typeof q==='function'?q:()=>q,a=f(v0)(u),v=a+(f(v1)(u)-a)*t,s=f(z0)(t),z=s+(f(z1)(t)-s)*u,p=cabin(z,v);return [k*(p[0]+out*(v<.6?1:.2)),p[1]+out*(v<.42?.4:1),z]});
  const zB=Z(S.roofB),zT=Z(S.tail);
  put(S.panorama||S.darkRoof?'gloss':'paint',pair(k=>strip(zA,zB,.45,1,.012,k,24,8)));                               // dach
  if(!S.panorama&&body!=='van'&&body!=='pickup')put('gloss',pair(k=>strip(zA+.16,zA+.62,.66,1,.017,k,8,4))); // szyberdach
  put('paint',pair(k=>strip(cz0,zA+.02,.33,.5,.013,k,18,3)),pair(k=>strip(zA,zB,.385,.47,.016,k,24,2)));      // słupek A, rynienka
  if(!flank)for(const q of S.pillars)put('gloss',pair(k=>strip(Z(q)-.05,Z(q)+.05,0,.44,.009,k,2,8)));                   // słupki B i C
  put('gloss',pair(k=>strip(cz0+.02,zA,.5,.53,.004,k,12,1)));                                                 // rant szyby
  if(S.panel){
    put('paint',pair(k=>strip(zT,cz1,0,.45,.012,k,40,8)),pair(k=>strip(zB-.02,cz1,.42,1,.012,k,20,8)));
    for(let i=0;i<3;i++)put('paint',pair(k=>strip(Z(.5+i*.16),Z(.61+i*.16),.1,.36,.02,k,4,4)));                // przetłoczenia ścian
    put('glass2',pair(k=>box(.44*KX,.42*KY,.012,k*.36*KX,1.72*KY,Z1+.012)));put('black',box(.014,1.86*KY,.012,0,1.42*KY,Z1+.028),pair(k=>box(.012,1.86*KY,.02,k*.86*KX,1.42*KY,Z1-.006)),pair(k=>[.6,1.4,2.15].map(y=>box(.05,.1,.05,k*.9*KX,y*KY,Z1+.005))).flat(),box(.06,.2,.03,.09,1.15*KY,Z1+.035));
  }else{
    // słupek przy tylnej szybie: pochylony, razem z ramą szyby
    const lean=S.trunk?.34:S.fast?.55:.16;put('paint',pair(k=>sheet(16,8,(u,t)=>{const v=t*.52,z=Math.min(cz1,zT+lean*(1-t)+(cz1-zT-lean*(1-t))*u*(S.fast?.96:1)),p=cabin(z,v);return [k*(p[0]+.013),p[1]+.006,z]})));
    put('gloss',pair(k=>strip(zB-.01,zB+.05,.42,1,.013,k,2,10)),pair(k=>strip(cz1-(S.fast?.05:.018),cz1,.42,1,.012,k,3,10)),pair(k=>strip(zB,cz1,.5,.53,.007,k,16,1)));
    if(photo&&!S.bed)put('black',pair(k=>strip(zB+.02,cz1-.09,.4,1,-.045,k,20,10))); // podkład pod szybą, żeby wnętrze nie mieszało się ze zdjęciem
    if(!S.bed&&!photo)for(let i=0;i<7;i++){const z=zB+.08+(cz1-zB-.16)*i/6;put('heat',pair(k=>strip(z,z+.004,.56,1,.002,k,1,8)))}                           // ogrzewanie szyby
  }
  if(!flank)put('chrome',pair(k=>strip(cz0+.14,S.panel?zT:zT+.02,0,.03,.013,k,24,1)));
  if(S.rails)put('satin',pair(k=>at(new THREE.CapsuleGeometry(.017,zB-zA-.35,4,10),k*(roofHalf(0)-.045),top(Z(.65))+.035,(zA+zB)/2,Math.PI/2)),pair(k=>[zA+.2,(zA+zB)/2,zB-.2].map(z=>box(.03,.05,.07,k*(roofHalf(z)-.045),top(z)+.012,z))).flat());
  if(S.spoiler){const y=top(zB),w=roofHalf(zB);put('paint',at(new THREE.CapsuleGeometry(.022,w*2-.1,4,12),0,y-.002,zB+S.spoiler*.55,0,0,Math.PI/2,[1,1,S.spoiler*24]));put('gloss',box(w*1.9,.012,S.spoiler*.7,0,y-.03,zB+S.spoiler*.5))}
  if(S.wing){const y=deck(Z1-.14)+.15,x=half(Z1-.2)-.12;put('gloss',box(x*2,.018,.25,0,y,Z1-.12,-.08),pair(k=>box(.016,.1,.29,k*x,y+.005,Z1-.12)),pair(k=>box(.022,.17,.09,k*x*.62,y-.08,Z1-.14,.25)))}
  put('gloss',at(new THREE.ConeGeometry(.04,.075,8),0,(S.panorama?top(zB):top(zB-.1))+.03,zB-.1,.55,0,0,[.5,1,1.8]));
  /* wnętrze: półka, deska, fotele, kierownica; widać je przez szyby */
  put('seat',pair(k=>sheet(20,6,(u,t)=>{const z=cz0+.06+(cz1-cz0-(shape?.3:.12))*u,p=shell(z,.66+.34*t);return [k*Math.min(p[0],half(z)-.12),p[1]+.009,z]})));
  if(nose)put('black',pair(k=>strip(cz0+.05,zA+.02,.36,1,-.03,k,20,10)));
  if(!S.panel){const h=top(zA+.5)-belt(0),y=belt(0),row=(z,n)=>{for(const x of n)put('seat',at(new THREE.CapsuleGeometry(.09,.3,5,12),x,y+h*.2,z,-.16,0,0,[2.3,h*1.05,1]),at(new THREE.SphereGeometry(.085,14,10),x,y+h*.67,z+.07,0,0,0,[1.45,1,.75]))};
    row(zA+.52,[-.36*KX,.36*KX]);if(body!=='gt'&&!photo&&!shape)row(Math.min(zA+1.4,zB-(S.trunk?.2:.12)),[-.38*KX,0,.38*KX]);
    put('seat',at(new THREE.TorusGeometry(.17,.016,8,24),-.36,y+.06,zA-.02,-.45),box(1.1,.07,.3,0,y+.02,zA-.25,-.1));put('gloss',box(.16,.06,.02,0,top(zA)-.13,zA+.03))}
  /* maska: przetłoczenia, szczelina, wycieraczki */
  const h1=cz0-.06,h0=Z0+.12;put('paint',pair(k=>sheet(26,4,(u,t)=>{const z=h0+(h1-h0)*u,x=(.3+.16*u)*half(z)+(t-.5)*.09,q=.8+.2*(1-x/(half(z)*.74)),p=shell(z,q);return [k*x,p[1]+.004+.012*Math.sin(t*Math.PI)*Math.sin(u*Math.PI),z]})));
  put('black',pair(k=>sheet(24,1,(u,t)=>{const z=Z0+.1+(cz0+.1-Z0-.1)*u,p=shell(z,.688+t*.008);return [k*p[0],p[1]+.003,z]})));
  put('black',box(half(cz0)*1.3,.02,.12,0,deck(cz0)+.03,cz0-.02),[[-.32,.06],[.28,.04]].map(([x,r])=>box(.62,.014,.016,x,deck(cz0)+.055,cz0+.03,0,r,.02)));
  if(S.vents)put('black',pair(k=>box(.2,.012,.34,k*.36,deck(Z(.24))+.014,Z(.24),-.08)),pair(k=>box(.012,.17,.36,k*(half(AX[0]+ra+.24)-.004),.5,AX[0]+ra+.24,0,0,k*.1)));
  if(S.bed){const a=Z(S.bed[0]),b=Z(S.bed[1]),y=deck(b)+.03;put('black',box(half(1)*1.72,.035,b-a,0,y,(a+b)/2));for(let i=0;i<14;i++)put('gloss',box(half(1)*1.66,.012,.05,0,y+.02,a+.08+i*(b-a-.14)/13));put('satin',pair(k=>at(new THREE.CapsuleGeometry(.022,b-a-.1,4,10),k*(half(1)-.1),y+.05,(a+b)/2,Math.PI/2)));
    put('gloss',pair(k=>at(new THREE.CapsuleGeometry(.03,.42,4,10),k*.7,y+.24,a+.06,-.5)),at(new THREE.CapsuleGeometry(.03,1.3,4,10),0,y+.46,a-.06,0,0,Math.PI/2))}
  if(S.lightbar)put('gloss',box(1.02,.05,.07,0,top(zA+.1)+.05,zA+.1));

  /* ---------- przód ---------- */
  const lamp=c=>new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:0,roughness:.2,metalness:0,side:THREE.DoubleSide}),L={tail:lamp('#5a070e'),stop:lamp('#61080d'),left:lamp('#7a430a'),right:lamp('#7a430a'),reverse:lamp('#a8adb2'),head:lamp('#d2dbe4'),klosz:lamp('#7a430a')},lit={},light=(m,...g)=>(lit[m]??=[]).push(...g.flat());
  const fy=sill(Z0)+.06,fh=deck(Z0)-fy,fx=half(Z0),hy=fy+fh*(S.front==='round'?.62:.74),lens=(x,y,r=.034)=>pair(k=>at(new THREE.SphereGeometry(r,14,10),k*x,y,face(-1,x)+.004-relief(-1,x,y),0,0,0,[1,1,.55]));
  if(nose);else if(S.grille==='closed'){wide('gloss',-1,fx*.8,fy,fy+fh*.2,.008)}
  else{const gx=fx*({mesh:.62,bars:.6,wide:.86,bold:.72}[S.grille]),gy0=fy+fh*(S.grille==='wide'?.05:.3),gy1=fy+fh*(S.grille==='wide'?.42:.8);wide('gloss',-1,gx,gy0,gy1,.006,0,.92);
    if(S.grille==='bars')for(let i=1;i<6;i++)wide('chrome',-1,gx*.95,gy0+(gy1-gy0)*i/6,gy0+(gy1-gy0)*i/6+.007,.016,0,1);
    if(S.grille==='mesh'||S.grille==='wide')for(let r=0;r<5;r++)for(let i=0;i<13;i++){const x=(i-6+(r%2)*.5)/7*gx*.95,y=gy0+(gy1-gy0)*(r+.75)/5.5;if(Math.abs(x)<gx*.93)put(S.sculpt?'black':'satin',box(S.sculpt?.05:.035,S.sculpt?.012:.007,.012,x,y,face(-1,Math.abs(x))-.016-relief(-1,Math.abs(x),y)))}
    if(S.grille==='bold'){for(const f of [.33,.66])wide('satin',-1,gx*.96,gy0+(gy1-gy0)*f-.025,gy0+(gy1-gy0)*f+.025,.03)}
    wide('chrome',-1,gx+.015,gy1,gy1+.014,.014);wide('black',-1,fx*.9,fy-.02,fy+fh*.2,.01);for(const y of [.06,.12])wide('gloss',-1,fx*.55,fy+fh*y,fy+fh*y+.012,.02)}
  const hx0=fx*(S.front==='full'?.5:.68),hx1=half(Z0+.2)-.015,hh=S.front==='slim'||S.front==='blade'?.075:S.front==='full'?.07:.15;
  put('gloss',pair(k=>patch(-1,k,hx0,hx1,hy-hh/2,hy+hh/2,.008,S.front==='blade'?.07:.03,1.15)));
  light('head',pair(k=>patch(-1,k,hx0+.01,hx1-.01,hy+hh/2-.02,hy+hh/2-.006,.013,S.front==='blade'?.075:.034)));if(S.front==='full')light('head',pair(k=>patch(-1,k,0,hx0,hy+.012,hy+.024,.012)));
  if(S.front==='block')light('head',pair(k=>patch(-1,k,hx0+.012,hx0+.028,hy-hh/2+.01,hy+hh/2,.013)));if(S.front==='round')light('head',pair(k=>at(new THREE.TorusGeometry(.062,.007,8,26),k*(hx0+.1),hy+.005,face(-1,hx0+.1)-.02)));
  if(!nose)put('chrome',lens(hx0+.06,hy-.008,Math.min(.05,hh*.42)),lens(hx0+.15,hy,Math.min(.042,hh*.38)));
  light('left',[patch(-1,-1,hx1-.12,hx1-.02,hy-hh/2+.004,hy-hh/2+.018,.014,.02)]);light('right',[patch(-1,1,hx1-.12,hx1-.02,hy-hh/2+.004,hy-hh/2+.018,.014,.02)]);
  if(!nose)put('gloss',pair(k=>patch(-1,k,fx*.72,fx*.98,fy+.02,fy+fh*.26,.01)));if(!nose)put('chrome',lens(fx*.84,fy+fh*.14,.028));
  if(S.skid&&!nose)wide('satin',-1,fx*.5,fy-.05,fy+.03,.03);
  const emblem=(dir,y,r)=>{if(!sign)return;const z=face(dir,0)+dir*.02,g=(q,d,m)=>put(m,cyl(q,q,.012,30,0,y,z+dir*d,Math.PI/2));g(r,0,'chrome');g(r*.86,.003,'gloss');put('chrome',[-1,0,1].map(s=>box(r*.24,r*(1-.32*s),.01,s*r*.42,y,z+dir*.011)))}; // własny znak: trzy słupki
  emblem(-1,S.grille==='closed'?hy+.05:Math.min(deck(Z0)-.03,fy+fh*.86),.05);

  /* ---------- tył ---------- */
  const ry0=sill(Z1)+.02,rtop=Math.min(belt(Z1),deck(Z1))-.01,rx=half(Z1),rw=half(Z1-.2)-.012,ly=rtop-(S.rear==='tall'||S.rear==='pillar'?.2:.075),P=(k,a,b,c,d,o,s=0,t=1)=>patch(1,k,a,b,c,d,o,s,t),RT=photo&&spot?'own':S.rear;
  // zdjęcie obejmuje prostokąt od dołu zderzaka do dachu i od boku do boku
  const wide1=Math.max(...S.half.map(p=>p[1]))+.02,tail={w:wide1,y0:ry0-.04,y1:Math.max(...S.top.map(p=>p[1]))+.012,deck:Math.max(deck(Z1),deck(Z1-.15)),z:Z(S.tail)-.1};
  /* te same punkty wskazuje się na zdjęciu: dach, dół tylnej szyby, zewnętrzne brzegi lamp, dół zderzaka (prawa strona, metry) */
  {const g=S.panel?[.72*KX,1.35*KY]:cabin(cz1-.04,.42);tail.marks=[[roofHalf(zB),top(zB)-.03],g,[half(Z1-.2),S.rear==='pillar'?1*KY:S.rear==='tall'?ly:ly-.03],[rx,ry0-.02]];
    /* bok w układzie (z, y), przód po lewej; przód auta jak tył, tylko od drugiej strony */
    tail.side={z0:Z0-.12,z1:Z1+.12,x:wide1+.012,marks:[[zA,top(zA)],[zB,top(zB)],[Z1,Math.max(deck(Z1),belt(Z1))],[Z1,ry0],[AX[1],AY],[AX[0],AY],[Z0,fy-.02],[cz0+.05,deck(cz0)+.02],[Z0,deck(Z0)],[(zB+cz1)/2,Math.max(top((zB+cz1)/2),deck((zB+cz1)/2))]]};
    {const line=[[Z0-.05,fy-.02],[Z0-.07,(fy+deck(Z0))/2],[Z0-.02,deck(Z0)]];for(let i=1;i<=12;i++){const z=Z0+(cz0-Z0)*i/12;line.push([z,deck(z)+.02])}for(let i=1;i<=22;i++){const z=cz0+(cz1-cz0)*i/22;line.push([z,Math.max(top(z),deck(z)+.02)])}for(let i=1;i<=4;i++){const z=cz1+(Z1-cz1)*i/4;line.push([z,deck(z)+.02])}line.push([Z1+.065,(ry0+deck(Z1))/2+.1],[Z1+.05,ry0]);tail.side.line=line;tail.S=S}
    tail.nose={z:zA+.12,deck:deck(cz0)-.02,marks:[[roofHalf(zA),top(zA)-.03],cabin(cz0+.1,.3),[half(Z0+.2),hy],[fx,fy-.02]]}}
  // tylny kierunkowskaz to pasek płynący od środka; dawna płytka zostaje jako nieświecący klosz. Na zdjęciu auta nic nie dokładamy
  const run={bar:[rx*.3,rw-.01,ly-.022,ly+.012],blocks:[rx*.65,rw-.012,ly-.104,ly-.08],hook:[rx*.48,rw-.07,ly-.014,ly+.012],line:[rx*.3,rw-.01,ly-.036,ly-.01],full:[rx*.3,rw-.01,ly-.03,ly-.008],wedge:[rx*.57,rw-.014,ly-.08,ly-.05]}[RT],flows=!photo&&run,dim=flows?(d,g)=>light('klosz',g):light;
  if(RT==='bar'){put('gloss',pair(k=>P(k,0,rw,ly-.055,ly+.05,.008)));light('tail',pair(k=>P(k,0,rw-.01,ly+.028,ly+.04,.014)),pair(k=>[0,1,2].map(i=>P(k,rx*.62+i*.075,rx*.62+i*.075+.012,ly-.04,ly+.03,.014))).flat());light('stop',pair(k=>P(k,rx*.64+.02,rx*.9,ly-.04,ly-.004,.013)));dim('left',[P(-1,rx*.93,rw-.01,ly-.04,ly+.012,.014)]);dim('right',[P(1,rx*.93,rw-.01,ly-.04,ly+.012,.014)])}
  if(RT==='blocks'){put('gloss',pair(k=>P(k,rx*.62,rw,ly-.11,ly+.05,.008,.01,1.1)));light('tail',pair(k=>at(new THREE.TorusGeometry(.052,.008,8,28),k*rx*.8,ly-.03,face(1,rx*.8)+.022)),pair(k=>P(k,rx*.66,rw-.01,ly+.034,ly+.044,.014,.012)));light('stop',pair(k=>at(new THREE.CircleGeometry(.036,24),k*rx*.8,ly-.03,face(1,rx*.8)+.024)));dim('left',[P(-1,rx*.98,rw-.012,ly-.08,ly+.02,.014)]);dim('right',[P(1,rx*.98,rw-.012,ly-.08,ly+.02,.014)])}
  if(RT==='hook'){put('gloss',pair(k=>P(k,rx*.42,rw,ly-.05,ly+.045,.008)));light('tail',pair(k=>P(k,rx*.44,rw-.01,ly-.04,ly-.028,.014)),pair(k=>P(k,rx*.44,rx*.46,ly-.04,ly+.035,.014)),pair(k=>P(k,rw-.06,rw-.01,ly-.04,ly+.035,.014)));light('stop',pair(k=>P(k,rx*.5,rx*.76,ly-.014,ly+.03,.013)));dim('left',[P(-1,rx*.79,rw-.075,ly-.014,ly+.03,.014)]);dim('right',[P(1,rx*.79,rw-.075,ly-.014,ly+.03,.014)])}
  if(RT==='line'){put('gloss',pair(k=>P(k,0,rw,ly-.05,ly+.035,.008)));light('tail',pair(k=>P(k,rx*.12,rw-.01,ly+.008,ly+.02,.014)));light('stop',pair(k=>[0,1,2,3].map(i=>P(k,rx*.46+i*.085,rx*.46+i*.085+.06,ly-.036,ly-.008,.014))).flat());dim('left',[P(-1,rx*.9,rw-.01,ly-.036,ly-.008,.014)]);dim('right',[P(1,rx*.9,rw-.01,ly-.036,ly-.008,.014)])}
  if(RT==='tall'){put('gloss',pair(k=>P(k,rx*.82,rw,ly-.2,ly+.17,.01)));light('tail',pair(k=>P(k,rx*.84,rx*.86,ly-.18,ly+.15,.016)),pair(k=>P(k,rx*.84,rw-.015,ly+.13,ly+.15,.016)));light('stop',pair(k=>P(k,rx*.89,rw-.015,ly+.02,ly+.11,.015)));dim('left',[P(-1,rx*.89,rw-.015,ly-.08,ly+0,.015)]);dim('right',[P(1,rx*.89,rw-.015,ly-.08,ly+0,.015)]);light('reverse',pair(k=>P(k,rx*.89,rw-.015,ly-.17,ly-.1,.015)))}
  if(RT==='pillar'){const y=1.0*KY;put('gloss',pair(k=>box(.11,.5,.03,k*.905*KX,y,Z1+.004)));light('tail',pair(k=>box(.085,.1,.02,k*.905*KX,y+.18,Z1+.016)));light('stop',pair(k=>box(.085,.11,.02,k*.905*KX,y+.06,Z1+.016)));dim('left',[box(.085,.11,.02,-.905*KX,y-.07,Z1+.016)]);dim('right',[box(.085,.11,.02,.905*KX,y-.07,Z1+.016)]);light('reverse',pair(k=>box(.085,.09,.02,k*.905*KX,y-.185,Z1+.016)))}
  if(RT==='full'){put('gloss',pair(k=>P(k,0,rw,ly-.035,ly+.03,.008)));light('tail',pair(k=>P(k,0,rw-.008,ly-.006,ly+.01,.015)));light('stop',pair(k=>P(k,rx*.5,rx*.86,ly-.028,ly-.01,.014)));dim('left',[P(-1,rx*.88,rw-.01,ly-.028,ly-.01,.014)]);dim('right',[P(1,rx*.88,rw-.01,ly-.028,ly-.01,.014)])}
  if(RT==='wedge'){L.stop.color.set('#7d0a10');L.tail.color.set('#8e0c13');for(const d of ['left','right']){L[d].color.set('#5e1a0c')}L.klosz.color.set('#5e1a0c');const f=(k,a,b,c,d,o)=>P(k,a,b,ly-.03+c,ly-.03+d,o,.012);put('gloss',pair(k=>f(k,rx*.5,rw,-.085,.062,.008)));light('tail',pair(k=>f(k,rx*.515,rw-.01,.034,.055,.014)),pair(k=>f(k,rx*.515,rx*.55,-.074,.034,.014)),pair(k=>f(k,rx*.55,rw-.01,-.078,-.062,.014)));light('stop',pair(k=>f(k,rx*.57,rx*.86,-.05,.024,.013)));dim('left',[f(-1,rx*.885,rw-.014,-.05,.024,.014)]);dim('right',[f(1,rx*.885,rw-.014,-.05,.024,.014)])}
  /* światła w miejscu wskazanym na zdjęciu: płytka na powierzchni auta, środek świeci przy hamowaniu, zewnętrzna część to kierunkowskaz */
  const lampAt=RT==='own'?{x0:spot.x0*wide1,x1:Math.min(spot.x1,.985)*wide1,y0:tail.y1-(tail.y1-tail.y0)*spot.y1,y1:tail.y1-(tail.y1-tail.y0)*spot.y0}:null;
  if(lampAt){
    const reach=(f,z,x,y)=>{for(let i=1;i<=24;i++){const p=f(z,i/24),q=f(z,(i-1)/24);if((q[1]-y)*(p[1]-y)<=0&&q[1]!==p[1]&&q[0]+(p[0]-q[0])*(y-q[1])/(p[1]-q[1])>=x)return true}return false};
    const back=(x,y)=>{if(y<=deck(Z1)&&x<half(Z1))return face(1,x);for(let z=Z1;z>Z1-1.6;z-=.012)if(reach(shell,z,x,y)||(z<cz1&&z>cz0&&reach(cabin,z,x,y)))return z;return Z1-.1};
    const Q=(k,a,b,c,d,o)=>sheet(8,5,(u,t)=>{const x=a+(b-a)*u,y=c+(d-c)*t;return [k*x,y,back(x,y)+o]}),{x0,x1,y0,y1}=lampAt,w=x1-x0,h=y1-y0,m=x0+w*.62;
    light('tail',pair(k=>Q(k,x0,x1,y1-h*.2,y1,.02)),pair(k=>Q(k,x0,x1,y0,y0+h*.2,.02)));light('stop',pair(k=>Q(k,x0,m,y0+h*.2,y1-h*.2,.021)));light('left',[Q(-1,m,x1,y0+h*.2,y1-h*.2,.021)]);light('right',[Q(1,m,x1,y0+h*.2,y1-h*.2,.021)]);
  }
  if(S.rear!=='tall'&&S.rear!=='pillar')light('reverse',pair(k=>P(k,rx*.52,rx*.68,ry0+.085,ry0+.105,.02)));
  light('stop',[box(S.panel?.3:.36,.014,.02,0,S.panel?2.36*KY:S.spoiler?top(zB)-.045:S.bed?top(zB)-.03:S.wing?deck(Z1-.14)+.142:body==='liftback'||S.trunk?top(zB+.07)+.012:top(cz1-.25)-.0,S.panel?Z1+.02:S.spoiler?zB+S.spoiler*.95:S.bed?zB+.07:S.wing?Z1+.008:body==='liftback'||S.trunk?zB+.07:cz1-.2)]);
  // klapa: szczelina, wnęka, tablica, napis, zderzak, dyfuzor, czujniki, wycieraczka
  const py=S.sculpt?ry0+(rtop-ry0)*.615:S.panel?.5:S.plate<ly-.1?S.plate:ly-.17,bump=ry0+(rtop-ry0)*.42;
  put('black',pair(k=>P(k,0,rx*.93,bump+.012,bump+.02,.004)),pair(k=>P(k,rx*.93,rx*.942,bump+.016,ly-.03,.004)));
  if(!S.panel)put('gloss',pair(k=>P(k,0,.33,py-.075,py+.085,.004)));put('chrome',pair(k=>P(k,0,.3,py+.085,py+.094,.02)));
  put(S.cladding?'black':'gloss',pair(k=>P(k,0,rx*.98,ry0-.03,ry0+(bump-ry0)*(S.cladding?.75:.42),.014)),photo?[]:pair(k=>P(k,rx*.97,half(Z1-.34),ry0-.05,ry0+(bump-ry0)*(S.cladding?.75:.42),.013,-.02)));if(S.skid)put('satin',pair(k=>P(k,0,rx*.45,ry0-.04,ry0+.05,.03)));
  for(const x of [.16,.5])put('gloss',pair(k=>at(new THREE.CircleGeometry(.014,12),k*x*rx*1.6,bump-.05,face(1,x*rx*1.6)+(S.sculpt?.006+relief(1,x*rx*1.6,bump-.05):.018))));
  put('reflect',pair(k=>P(k,rx*.72,rx*.93,ry0+.03,ry0+.05,.022)));
  if(!S.fast&&!S.bed&&!S.panel&&!photo)put('gloss',at(new THREE.CapsuleGeometry(.008,.36,3,8),-.12,belt(cz1)+.12,cz1+.015,-.35,0,Math.PI/2-.1),cyl(.022,.022,.03,12,.07,belt(cz1)+.1,cz1+.02,Math.PI/2));
  const pipe=(x,r=.05,sx=1.2)=>{const z=face(1,Math.abs(x));put('chrome',at(new THREE.TorusGeometry(r,.009,8,26),x,ry0+.03,z+.035,0,0,0,[sx,1,1]),at(new THREE.CylinderGeometry(r,r,.1,24,1,true),x,ry0+.03,z-.01,Math.PI/2,0,0,[sx,1,1]));put('black',at(new THREE.CircleGeometry(r*.95,22),x,ry0+.03,z-.02,0,0,0,[sx,1,1]))};
  if(!photo){if(S.exhaust==='single')pipe(-rx*.62,.036);if(S.exhaust==='dual'){pipe(-rx*.66,.042,1.7);pipe(rx*.66,.042,1.7)}if(S.exhaust==='quad')for(const x of [-.62,-.46,.46,.62])pipe(x*rx,.048,1)}
  if(S.exhaust==='quad'||S.rear==='full')for(const x of [-.3,-.15,0,.15,.3])put('gloss',box(.014,.12,.2,x,ry0+.0,Z1-.03,.2));
  if(!photo)emblem(1,S.rear==='bar'||S.rear==='line'||S.rear==='full'?ly-.0:Math.min(ly,rtop-.05),S.rear==='full'?.028:.042);
  if(S.sculpt){if(!photo)put('gloss',[-.42,-.21,0,.21,.42].map(x=>box(.02,.075,.16,x,ry0+.0,face(1,Math.abs(x))-.06,.25)));M.glass.opacity=.84}M.heat=new THREE.MeshBasicMaterial({color:'#3a2a20',transparent:true,opacity:.5});M.glass2=M.gloss;M.reflect=new THREE.MeshStandardMaterial({color:'#8e1118',roughness:.3,emissive:'#8e1118',emissiveIntensity:.08});
  for(const [k,list] of Object.entries(parts)){const m=M[k];m.side=THREE.DoubleSide;shellG.add(new THREE.Mesh(merge(list),m))}
  M.glass.side=THREE.DoubleSide;if(dark){M.glassDark=M.glass.clone();M.glassDark.opacity=.955;M.glassDark.color.set('#050607')}
  for(const [g,m] of [[glass,M.glass],[dark,M.glassDark]])if(g){const q=new THREE.Mesh(merge(g),m);q.renderOrder=2;shellG.add(q)}
  const tails=[];for(const [k,list] of Object.entries(lit)){const o=new THREE.Mesh(merge(list),L[k]);shellG.add(o);if(k==='tail'&&!photo)tails.push(o)}
  const flow=flows?flowStrips(shellG,P(-1,...flows,.018),P(1,...flows,.018)):{};
  /* napisy: marka i model na klapie, tablica */
  const own=!photo&&text;
  if(name||own){ const [c,x]=cv(512,64);x.fillStyle='#d5d9dd';x.font='700 44px "DIN Alternate","Arial Narrow",Arial,sans-serif';x.textAlign='left';x.textBaseline='middle';const spread=(t,px,s,al)=>{let w=0;const W=[...t].map(q=>x.measureText(q).width+s);w=W.reduce((a,b)=>a+b,0);let q=al?px-w:px;[...t].forEach((ch,i)=>{x.fillText(ch,q,34);q+=W[i]})};
    if(own){x.textAlign='center';x.fillText(text,256,34,500)}else spread(name.toUpperCase(),6,9);x.font='700 34px "DIN Alternate","Arial Narrow",Arial,sans-serif';if(!own)spread(badge,506,2,true);
    const y=S.panel?1.32*KY:S.rear==='bar'||S.rear==='line'||S.rear==='full'?ly-.085:S.rear==='hook'?ly-.092:S.bed?ly+.02:Math.min(ly,rtop-.05),wT=S.bed?1.25:S.rear==='blocks'?rx*1.12:S.rear==='hook'?rx*1.5:rx*1.28,g=sheet(24,1,(u,t)=>{const X=-wT/2+wT*u;return [X,y-.045*wT/1.1+.09*wT/1.1*t,face(1,Math.abs(X))+(S.panel?.024:.016)+relief(1,Math.abs(X),y)]}),uv=[];for(let i=0;i<=24;i++)uv.push(i/24,0,i/24,1);g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    {const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:texture(c),transparent:true,alphaTest:.25,metalness:.7,roughness:.3,side:THREE.DoubleSide}));shellG.add(m)} }
  { const m=new THREE.MeshStandardMaterial({map:plateTexture(plate),roughness:.55});
    for(const [dir,y] of [...(photo?[]:[[1,py]]),...(nose?[]:[[-1,fy+fh*.2]])]){const q=new THREE.Mesh(new THREE.PlaneGeometry(.52,.114),m);q.position.set(0,y,face(dir,0)+dir*(.03+Math.max(...[-.06,0,.06].map(d=>relief(dir,0,y+d)))));if(dir<0)q.rotation.y=Math.PI;shellG.add(q)} }
  const glowTex=glowTexture(),halo=(color,x,y,w,h)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:glowTex,color,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,toneMapped:false}));m.position.set(x,y,Z1+.08);shellG.add(m);return m},hy2=lampAt?(lampAt.y0+lampAt.y1)/2:S.rear==='pillar'?1.05*KY:ly,hx=lampAt?(lampAt.x0+lampAt.x1)/2:rx*.8;
  const H={tail:[-hx,hx].map(x=>halo('#c01020',x,hy2,.7,.3)),stop:[-hx,hx].map(x=>halo('#ff2418',x,hy2,.95,.5)),left:[halo('#ff9a20',-rx,hy2,.6,.42)],right:[halo('#ff9a20',rx,hy2,.6,.42)],reverse:[-.4,.4].map(x=>halo('#e8f0ff',x,ry0+.1,.5,.3))};
  /* koła */
  const wheels=[],w=body==='gt'?.27:body==='pickup'?.26:.225;
  for(const z of AX)for(const k of [1,-1]){
    const steer=new THREE.Group(),spin=new THREE.Group();steer.position.set(k*(S.track+(z>0&&S.hips?.03*KX:0)),AY,z);steer.add(spin);const q=wheelParts(wheel||S.wheel,S.R,w,k),dr=q.rr*.74;
    const disc=[cyl(dr,dr,.022,32,k*w*.1,0,0,0,0,Math.PI/2),cyl(dr*.45,dr*.45,.05,20,k*w*.13,0,0,0,0,Math.PI/2)];
    for(const [g,m] of [[q.tyre,M.rubber],[q.rim,M.rim],[q.face,M.chrome],[q.dark,M.black],[q.bolts,M.satin],[disc,M.satin]])if(g.length){m.side=THREE.DoubleSide;spin.add(new THREE.Mesh(merge(g),m))}
    if(!/steel|aero/.test(wheel||S.wheel))steer.add(new THREE.Mesh(at(new THREE.BoxGeometry(.06,dr*.85,dr*.42),k*w*.13,dr*.1,dr*.72,-.1),M.caliper));
    car.add(steer);wheels.push({steer,spin,front:z<0});
  }
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(half(0)*3.4,S.len*1.3),new THREE.MeshBasicMaterial({map:shadowTexture(),transparent:true,opacity:.85,depthWrite:false,fog:false,toneMapped:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.075;shadow.renderOrder=-1;car.add(shadow);
  const beam=makeBeam();beam.rotation.x=-Math.PI/2;beam.position.set(0,.13,Z0-17);car.add(beam);
  car.traverse(o=>{o.frustumCulled=false});
  return {...lightShow(carRig({car,body:shellG,M,L,H,wheels,shadow,beam,radius:S.R,rough:.32,metal:.5}),{tail:L.tail,tails,H,flow}),length:dims?dims.len:S.len,height:Math.max(...S.top.map(p=>p[1])),...((photo||flank||nose)&&{shell:shellG,tail})};
}
