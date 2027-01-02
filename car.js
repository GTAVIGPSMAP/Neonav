// Auto gracza: autorska bryła sportowego sedana (bez wzorowania na konkretnej marce).
// Przód to -z, jednostki: metry. Geometria jest scalana według materiału, więc całe auto to ok. 20 rysowań.
import * as THREE from 'three';
import {lightShow,flowStrips} from './swiatla.js?v=153';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
/** Gładka krzywa przez punkty [[z,wartość]...] (monotoniczna, bez przestrzeleń). */
export function curve(points){
  return z=>{
    if(z<=points[0][0])return points[0][1];if(z>=points.at(-1)[0])return points.at(-1)[1];
    let i=1;while(points[i][0]<z)i++;
    const [a,x]=points[i-1],[b,y]=points[i],h=b-a,t=(z-a)/h,m=(j)=>{const p=points[j-1],q=points[j],r=points[j+1];if(!p||!r)return (points[Math.min(j+1,points.length-1)][1]-points[Math.max(j-1,0)][1])/(points[Math.min(j+1,points.length-1)][0]-points[Math.max(j-1,0)][0]);const s=(q[1]-p[1])/(q[0]-p[0]),u=(r[1]-q[1])/(r[0]-q[0]);return s*u<=0?0:2*s*u/(s+u)};
    const t2=t*t,t3=t2*t;return (2*t3-3*t2+1)*x+(t3-2*t2+t)*h*m(i-1)+(3*t2-2*t3)*y+(t3-t2)*h*m(i);
  };
}
/** Siatka z funkcji (u,v)→[x,y,z]; breaks: kolumny v, na których krawędź ma być ostra (przetłoczenie). */
export function sheet(nu,nv,f,breaks=[]){
  const cols=[];for(let j=0;j<=nv;j++){cols.push(j);if(breaks.includes(j))cols.push(j)}
  const pos=[],idx=[],w=cols.length;
  for(let i=0;i<=nu;i++)for(const j of cols)pos.push(...f(i/nu,j/nv,i,j));
  for(let i=0;i<nu;i++)for(let k=0;k<w-1;k++){if(cols[k]===cols[k+1])continue;const a=i*w+k,b=a+1,c=a+w,d=c+1;idx.push(a,c,b,b,c,d)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
export function merge(list){
  const pos=[],nor=[];
  for(const g0 of list){const g=g0.index?g0.toNonIndexed():g0,p=g.attributes.position.array,n=g.attributes.normal.array;for(let i=0;i<p.length;i++){pos.push(p[i]);nor.push(n[i])}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));return g;
}
const AX=[-1.42,1.4],AY=.335,AR=.335; // osie, środek i promień kół
/* przekroje nadwozia: z od przodu (-2.36) do tyłu (2.36) */
const half=curve([[-2.36,.62],[-2.28,.78],[-2.1,.87],[-1.7,.915],[-1.2,.92],[-.4,.9],[.5,.905],[1.2,.935],[1.7,.935],[2.1,.9],[2.28,.86],[2.36,.8]]);
const deck=curve([[-2.36,.6],[-2.28,.68],[-2.05,.76],[-1.5,.86],[-.95,.925],[-.4,.95],[.6,.965],[1.4,.99],[1.9,1.015],[2.2,1.03],[2.31,1.02],[2.36,.96]]);
const belt=curve([[-2.36,.55],[-2.25,.63],[-1.8,.735],[-1.2,.8],[-.4,.835],[.6,.86],[1.4,.89],[2,.915],[2.36,.9]]);
const sill=curve([[-2.36,.3],[-2.2,.2],[-1.9,.17],[1.9,.19],[2.2,.26],[2.36,.36]]);
const arch=z=>{let y=0;for(const a of AX){const d=Math.abs(z-a),r=.405;if(d<r)y=Math.max(y,AY+Math.sqrt(r*r-d*d))}return y};
const flare=z=>AX.reduce((s,a)=>s+.022*Math.exp(-(((z-a)/.42)**2)),0);
// punkt na boku: v 0 = próg, 1 = środek maski
const V=[0,.1,.3,.5,.62,.7,.8,1]; // próg, dolne przetłoczenie, drzwi, linia barkowa, załamanie, krawędź maski, garb, środek
function shell(z,v){
  const w=half(z)+flare(z),lo=Math.max(sill(z),arch(z)),b=Math.max(belt(z),lo+.03),d=deck(z);
  const crease=.52*(b-lo)+lo;
  const P=[[w-.035,lo],[w-.004,lo+(crease-lo)*.35],[w-.03,crease],[w,b-.05],[w-.018,b],[w*.9,b+(d-b)*.55],[w*.72,d-.012],[0,d+.022]];
  let i=1;while(i<7&&V[i]<v)i++;
  const t=clamp((v-V[i-1])/(V[i]-V[i-1]),0,1),a=P[i-1],c=P[i],bulge=i===7?Math.sin(t*Math.PI/2):t;
  return [a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*bulge];
}
/* kabina */
const top=curve([[-1.0,.93],[-.62,1.14],[-.2,1.335],[.15,1.405],[.6,1.415],[1.0,1.365],[1.4,1.235],[1.8,1.06],[1.95,1.0]]);
const roofHalf=curve([[-1,.7],[-.2,.6],[.5,.59],[1,.58],[1.5,.585],[1.95,.66]]);
function cabin(z,v){ // v 0 = dół szyby bocznej, .42 = krawędź dachu, 1 = środek dachu
  const back=clamp((z-1.1)/.8,0,1),base=[half(z)-.075-.17*back*back,belt(z)+.02],edge=[Math.min(roofHalf(z),base[0]-.02),Math.max(top(z)-.045,base[1]+.004)],mid=[0,Math.max(top(z),base[1]+.03)];
  if(v<.42){const t=v/.42;return [base[0]+(edge[0]-base[0])*t+Math.sin(t*Math.PI)*.018,base[1]+(edge[1]-base[1])*t]}
  const t=(v-.42)/.58;return [edge[0]*(1-t),edge[1]+(mid[1]-edge[1])*Math.sin(t*Math.PI/2)];
}
/** Pas na powierzchni kabiny, lekko odsunięty na zewnątrz: słupki, dach, uszczelki. */
const strip=(z0,z1,v0,v1,out,k,nu=10,nv=4)=>sheet(nu,nv,(u,t)=>{
  const v=v0(u)+(v1(u)-v0(u))*t,z=z0(t)+(z1(t)-z0(t))*u,p=cabin(z,v);return [k*(p[0]+out*(v<.6?1:.2)),p[1]+out*(v<.42?.4:1),z];
});
export const at=(g,x,y,z,rx=0,ry=0,rz=0,s)=>{if(s)g.scale(...s);g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);return g};
export function glowTexture(){
  const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(.2,'rgba(255,255,255,.34)');g.addColorStop(.55,'rgba(255,255,255,.07)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
export function shadowTexture(){ // kształt podwozia, najciemniej pod kołami
  // liczony punkt po punkcie: Safari nie zna rozmycia w canvasie i rysowało twardy prostokąt
  const c=document.createElement('canvas'),W=c.width=64,H=c.height=128,x=c.getContext('2d'),im=x.createImageData(W,H),box=(u,v,a,b,r)=>{const p=Math.max(0,Math.abs(u)-a),q=Math.max(0,Math.abs(v)-b),t=Math.max(0,1-Math.hypot(p,q)/r);return t*t*(3-2*t)};
  for(let j=0,o=3;j<H;j++)for(let i=0;i<W;i++,o+=4){const u=(i+.5)*2-64,v=(j+.5)*2-128;let k=.82*box(u,v,20,78,30);for(const a of [-29,29])for(const b of [-59,63])k=Math.max(k,.9*box(u-a,v-b,4,9,17));im.data[o]=k*255}
  x.putImageData(im,0,0);
  return new THREE.CanvasTexture(c);
}
/** Otoczenie do odbić w lakierze i szybach, osobne dla każdej pory dnia. */
const SKY={
  morning:['#8fb0d8','#dfe6ee','#ffe3c4','#6a6660','#34322f'],midday:['#4f86c6','#a9c9e6','#f2f5f7','#7a7770','#3a3835'],golden:['#5c6a9c','#d99a86','#ffc98a','#5d4c44','#2a2422'],
  night:['#0b0d12','#1c1d22','#5a4c3a','#2e2822','#12110f'],tunnel:['#17110a','#3a2a16','#6b4a22','#1a140d','#0a0806']};
const envs={};
export function carEnv(name){
  if(envs[name])return envs[name];
  const c=document.createElement('canvas');c.width=512;c.height=256;const x=c.getContext('2d'),[a,b,h,g1,g2]=SKY[name]||SKY.midday,g=x.createLinearGradient(0,0,0,256);
  g.addColorStop(0,a);g.addColorStop(.36,b);g.addColorStop(.495,h);g.addColorStop(.505,g1);g.addColorStop(1,g2);x.fillStyle=g;x.fillRect(0,0,512,256);
  if(name==='night'||name==='tunnel'){for(let i=0;i<9;i++){const u=28+i*57,v=name==='night'?92+(i%3)*9:52,r=x.createRadialGradient(u,v,0,u,v,20);r.addColorStop(0,'#ffe2ae');r.addColorStop(.25,'#b98a4c88');r.addColorStop(1,'#0000');x.fillStyle=r;x.fillRect(u-20,v-20,40,40)}}
  else{ // sylwetki budynków na horyzoncie: dają karoserii ciemniejszy pas zamiast pustego nieba
    x.fillStyle=g1;for(let i=0;i<26;i++){const u=i*20,k=8+((i*37)%19);x.globalAlpha=.55;x.fillRect(u,127-k,17,k+1)}x.globalAlpha=1;
    const r=x.createRadialGradient(150,name==='midday'?40:104,0,150,name==='midday'?40:104,46);r.addColorStop(0,'#ffffff');r.addColorStop(.2,'#fff8');r.addColorStop(1,'#fff0');x.fillStyle=r;x.fillRect(90,0,120,160);
  }
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.mapping=THREE.EquirectangularReflectionMapping;return envs[name]=t;
}
/** Snop świateł mijania na jezdni. */
export function makeBeam(){
  return new THREE.Mesh(new THREE.PlaneGeometry(22,34),new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
    vertexShader:'varying vec2 vB;void main(){vB=vec2(position.x,position.y+17.0);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec2 vB;
      float cone(float x,float y){float w=.55+y*.2;float k=x/w;return exp(-k*k*1.6)/(1.0+y*y*.012);}
      void main(){float y=vB.y;float i=(cone(vB.x+.62-y*.01,y)+cone(vB.x-.62-y*.035,y))*smoothstep(0.0,3.0,y)*(1.0-smoothstep(14.0,34.0,y))*(1.0-smoothstep(7.0,11.0,abs(vB.x)));gl_FragColor=vec4(vec3(1.0,.9,.72)*i*.2,1.0);}`}));
}
export function makeCar({paint='#8f979f'}={}){
  const car=new THREE.Group(),body=new THREE.Group();car.add(body);
  const M={
    paint:new THREE.MeshPhysicalMaterial({color:paint,metalness:.55,roughness:.34,clearcoat:1,clearcoatRoughness:.09,envMapIntensity:.85}),
    glass:new THREE.MeshPhysicalMaterial({color:'#0a0e12',metalness:.1,roughness:.04,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.25}),
    black:new THREE.MeshStandardMaterial({color:'#0f1012',metalness:.1,roughness:.62}),
    gloss:new THREE.MeshStandardMaterial({color:'#08090a',metalness:.3,roughness:.18}),
    chrome:new THREE.MeshStandardMaterial({color:'#b9bec4',metalness:1,roughness:.2}),
    rubber:new THREE.MeshStandardMaterial({color:'#121314',metalness:0,roughness:.92}),
    rim:new THREE.MeshStandardMaterial({color:'#7d838a',metalness:.95,roughness:.28}),
    caliper:new THREE.MeshStandardMaterial({color:'#8e1b1b',metalness:.2,roughness:.5}),
  };
  const parts={};const put=(m,...g)=>(parts[m]??=[]).push(...g);
  const both=f=>[f(1),f(-1)];
  const Z0=-2.36,Z1=2.36;
  // poszycie; lustrzane połówki, ostre krawędzie na przetłoczeniach
  // wiersze siatki trafiają dokładnie w krawędzie nadkoli, więc wycięcia są czyste
  const zs=[];for(let i=0;i<=96;i++)zs.push(Z0+(Z1-Z0)*i/96);
  for(const a of AX)for(const d of [-.4055,-.4045,-.403,-.398,.398,.403,.4045,.4055])zs.push(a+d);
  zs.sort((a,b)=>a-b);
  put('paint',...both(k=>sheet(zs.length-1,28,(u,v,i)=>{const z=zs[i],p=shell(z,v);return [k*p[0],p[1],z]},[3,8,14,18,20])));
  // zamknięcie przodu i tyłu
  for(const [z,dir] of [[Z0,-1],[Z1,1]])put('paint',...both(k=>sheet(6,18,(u,v)=>{const p=shell(z,v);return [k*p[0]*(1-u),p[1],z+dir*.032*(1-(1-u)**2)]})));
  // podwozie i wnętrza nadkoli
  put('black',at(new THREE.BoxGeometry(1.5,.3,4.2),0,.34,0));
  for(const a of AX)for(const k of [1,-1])put('black',sheet(20,1,(u,t)=>[k*(.56+.33*t),AY+Math.sin(u*Math.PI)*.4,a-Math.cos(u*Math.PI)*.4]),at(new THREE.CircleGeometry(.4,24,0,Math.PI),k*.56,AY,a,0,k*Math.PI/2));
  // nadkola: cienka czarna listwa
  for(const a of AX)put('gloss',...both(k=>sheet(30,1,(u,t)=>{const g=Math.PI*(.04+.92*u),rr=.402+t*.022,z=a-Math.cos(g)*rr,y=AY+Math.sin(g)*rr;return [k*(shell(a-Math.cos(g)*.402,0)[0]+.016-t*.004),y,z]})));
  // progi i linie drzwi
  for(const k of [1,-1]){
    put('black',at(new THREE.BoxGeometry(.06,.1,1.95),k*.885,.2,-.01));
    const seam=(z,v0,v1,lean=0)=>put('black',sheet(10,1,(u,t)=>{const v=v0+(v1-v0)*u,zz=z+lean*u+(t-.5)*.012,p=shell(zz,v);return [k*(p[0]+.0025),p[1]+.001,zz]}));
    seam(-.82,.06,.58,-.05);seam(.3,.03,.58);seam(1.04,.36,.58,.16);
    for(const z of [.08,1.02])put('chrome',at(new THREE.CapsuleGeometry(.012,.15,3,8),k*(half(z)+.006),belt(z)-.085,z,Math.PI/2));
    // lusterka
    put('paint',at(new THREE.SphereGeometry(.1,18,12),k*1.0,.985,-.63,0,0,0,[1.05,.62,.8]));put('gloss',at(new THREE.BoxGeometry(.14,.022,.05),k*.89,.945,-.62));
  }
  // kabina: całość szklana, na niej dach, słupki i uszczelki
  const cz0=-1,cz1=1.95;
  put('glass',...both(k=>sheet(46,16,(u,v)=>{const z=cz0+(cz1-cz0)*u,p=cabin(z,v);return [k*p[0],p[1],z]},[7])));
  const n=v=>()=>v;
  put('paint',...both(k=>strip(n(-.17),n(1.02),n(.44),n(1),.012,k,20,8)));                    // dach
  put('paint',...both(k=>strip(n(-1.0),n(-.15),n(.33),n(.49),.012,k,16,3)));                   // słupek A
  put('gloss',...both(k=>strip(n(.24),n(.35),n(0),n(.44),.008,k,2,8)));                        // słupek B
  put('paint',...both(k=>sheet(14,8,(u,t)=>{const v=t*.5,z=.98+.16*(1-t)+u*(.82-.42*t),p=cabin(Math.min(z,1.95),v);return [k*(p[0]+.013),p[1]+.006,z]}))); // słupek C
  put('paint',...both(k=>strip(n(-.17),n(1.05),n(.39),n(.46),.014,k,20,2)));                   // rynienka dachu
  put('chrome',...both(k=>strip(n(-.86),n(1.14),n(0),n(.035),.012,k,24,1)));                   // listwa pod szybami
  // maska: dwa przetłoczenia i krawędź
  put('paint',...both(k=>sheet(24,4,(u,t)=>{const z=-2.0+u*1.0,x=.34+.1*u+(t-.5)*.1;return [k*x,deck(z)+.012+.012*Math.sin(t*Math.PI)*Math.sin(u*Math.PI),z]})));
  put('black',...both(k=>sheet(20,1,(u,t)=>{const z=-2.18+u*1.2,p=shell(z,.69+t*.006);return [k*p[0],p[1]+.002,z]})));
  // przód: grill, wloty, listwa
  put('gloss',at(new THREE.BoxGeometry(.92,.2,.06),0,.5,-2.372),at(new THREE.BoxGeometry(1.3,.12,.05),0,.33,-2.33));
  for(let i=0;i<5;i++)put('chrome',at(new THREE.BoxGeometry(.86,.006,.02),0,.42+i*.038,-2.4));
  put('black',at(new THREE.BoxGeometry(1.5,.03,.3),0,.205,-2.24));
  // tył: klapa, spojler, zderzak, dyfuzor, wydechy
  put('paint',at(new THREE.CapsuleGeometry(.02,1.36,4,10),0,1.034,2.275,0,0,Math.PI/2,[1,1,3]));
  put('black',sheet(30,1,(u,t)=>{const x=-.68+u*1.36;return [x,.925+.004*t,2.366+.034*(1-(x/.8)**2)]}));
  for(const k of [1,-1])put('black',at(new THREE.BoxGeometry(.006,.27,.012),k*.68,.79,2.372,0,k*.1));
  put('black',at(new THREE.BoxGeometry(1.42,.22,.12),0,.34,2.33),at(new THREE.BoxGeometry(1.24,.05,.26),0,.215,2.24,.22));
  for(const x of [-.36,-.18,0,.18,.36])put('gloss',at(new THREE.BoxGeometry(.018,.13,.26),x,.265,2.3,.2));
  put('paint',at(new THREE.CapsuleGeometry(.03,1.5,4,10),0,.475,2.345,0,0,Math.PI/2,[1,1,.8]));
  for(const x of [-.56,.56]){put('chrome',at(new THREE.TorusGeometry(.058,.012,8,22),x,.3,2.405,0,0,0,[1.25,1,1]));put('black',at(new THREE.CylinderGeometry(.056,.056,.12,20),x,.3,2.35,Math.PI/2,0,0,[1.25,1,1]))}
  // wnęka i tablica
  put('gloss',at(new THREE.BoxGeometry(.62,.19,.03),0,.7,2.395));
  const pc=document.createElement('canvas');pc.width=256;pc.height=56;const px=pc.getContext('2d');px.fillStyle='#eef0ee';px.fillRect(0,0,256,56);px.fillStyle='#1b3f91';px.fillRect(0,0,26,56);px.fillStyle='#15171a';px.font='700 42px "DIN Alternate","Arial Narrow",Arial,sans-serif';px.textAlign='center';px.fillText('PL 3D 26',142,43);
  const pt=new THREE.CanvasTexture(pc);pt.colorSpace=THREE.SRGBColorSpace;
  const plate=new THREE.Mesh(new THREE.PlaneGeometry(.52,.114),new THREE.MeshStandardMaterial({map:pt,roughness:.55,metalness:0}));plate.position.set(0,.7,2.412);body.add(plate);
  // szyberdach i antena
  put('gloss',...both(k=>sheet(6,4,(u,t)=>{const z=-.02+u*.5,x=t*.4,p=cabin(z,.42+.58*(1-x/roofHalf(z)));return [k*x,p[1]+.016,z]})));
  put('gloss',at(new THREE.ConeGeometry(.045,.07,8),0,1.375,1.1,.5,0,0,[.5,1,1.6]));
  for(const [k,list] of Object.entries(parts)){const mesh=new THREE.Mesh(merge(list),M[k]);mesh.material.side=THREE.DoubleSide;body.add(mesh)}

  /* światła: każda funkcja ma własny materiał */
  const lamp=c=>new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:0,roughness:.22,metalness:0,side:THREE.DoubleSide});
  const L={tail:lamp('#4a060c'),stop:lamp('#5a070c'),left:lamp('#6b3a08'),right:lamp('#6b3a08'),reverse:lamp('#9ea2a6'),head:lamp('#c9d3dc')};
  // kształt klosza owija się wokół narożnika
  const rear=(k,x0,x1,y0,y1,out)=>sheet(14,2,(u,t)=>{const x=x0+(x1-x0)*u,wrap=Math.max(0,x-.74),z=2.374+out+.03*(1-(x/.82)**2)-wrap*1.15;return [k*Math.min(x,.74+wrap*.86),y0+(y1-y0)*t+.015*u,z]});
  const light=(m,...g)=>{const o=new THREE.Mesh(merge(g),L[m]);body.add(o);return o};
  put('gloss');
  body.add(new THREE.Mesh(merge(both(k=>rear(k,.3,.868,.785,.905,.004))),M.gloss)); // ciemny klosz
  body.add(new THREE.Mesh(merge(both(k=>rear(k,.625,.862,.803,.862,.012))),lamp('#6b3a08')));const flow=flowStrips(body,rear(-1,.42,.862,.803,.84,.014),rear(1,.42,.862,.803,.84,.014));
  const tails=[light('tail',...both(k=>rear(k,.32,.862,.876,.894,.012)),...both(k=>rear(k,.32,.4,.8,.876,.012)))];          // cienka linia pozycyjna
  light('stop',...both(k=>rear(k,.42,.6,.803,.862,.012)),at(new THREE.BoxGeometry(.34,.014,.02),0,1.235,1.47)); // stop + trzecie światło za szybą
  light('left',at(new THREE.BoxGeometry(.12,.03,.05),-.72,.55,-2.2));
  light('right',at(new THREE.BoxGeometry(.12,.03,.05),.72,.55,-2.2));
  light('reverse',...[1,-1].map(k=>at(new THREE.BoxGeometry(.13,.028,.02),k*.42,.525,2.385)));
  light('head',...both(k=>sheet(10,2,(u,t)=>{const x=.46+u*.36,z=-2.345+Math.max(0,x-.6)*.85;return [k*x,.605+t*.055+u*.03,z]})));
  const glowTex=glowTexture(),halo=(color,x,y,z,w,h)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:glowTex,color,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,toneMapped:false}));m.position.set(x,y,z);body.add(m);return m};
  const H={tail:[-.6,.6].map(x=>halo('#c01020',x,.85,2.44,.7,.3)),stop:[-.56,.56].map(x=>halo('#ff2418',x,.83,2.45,.95,.5)),left:[halo('#ff9a20',-.8,.83,2.42,.6,.42)],right:[halo('#ff9a20',.8,.83,2.42,.6,.42)],reverse:[-.42,.42].map(x=>halo('#e8f0ff',x,.525,2.43,.5,.3))};

  /* koła: opona, dwuramienna felga, tarcza, zacisk */
  const wheels=[];
  for(const z of AX)for(const k of [1,-1]){
    const steer=new THREE.Group(),spin=new THREE.Group();steer.position.set(k*.815,AY,z);steer.add(spin);
    const tyre=[at(new THREE.TorusGeometry(AR-.062,.062,14,40),k*.075,0,0,0,Math.PI/2),at(new THREE.TorusGeometry(AR-.062,.062,14,40),k*-.075,0,0,0,Math.PI/2),at(new THREE.CylinderGeometry(AR,AR,.17,40,1,true),0,0,0,0,0,Math.PI/2)];
    const rim=[at(new THREE.CylinderGeometry(.262,.262,.2,40,1,true),0,0,0,0,0,Math.PI/2),at(new THREE.TorusGeometry(.256,.012,8,40),k*.112,0,0,0,Math.PI/2),at(new THREE.CylinderGeometry(.05,.06,.05,16),k*.095,0,0,0,0,Math.PI/2)];
    for(let i=0;i<5;i++)for(const d of [-.13,.13]){const a=i*Math.PI*.4+d,b=new THREE.BoxGeometry(.03,.225,.03);b.translate(0,.145,0);b.rotateX(a);b.translate(k*.1,0,0);rim.push(b)}
    const disc=[at(new THREE.CylinderGeometry(.185,.185,.02,30),k*.03,0,0,0,0,Math.PI/2)],back=[at(new THREE.CircleGeometry(.258,30),k*-.02,0,0,0,k*Math.PI/2)];
    for(const [g,m] of [[tyre,M.rubber],[rim,M.rim],[disc,M.chrome],[back,M.black]]){m.side=THREE.DoubleSide;spin.add(new THREE.Mesh(merge(g),m))}
    const cal=new THREE.Mesh(at(new THREE.BoxGeometry(.05,.15,.08),k*.045,.02,.15),M.caliper);steer.add(cal);
    car.add(steer);wheels.push({steer,spin,front:z<0});
  }
  // cień: jedna miękka plama w kształcie podwozia
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(3.05,6.1),new THREE.MeshBasicMaterial({map:shadowTexture(),transparent:true,opacity:.85,depthWrite:false,fog:false,toneMapped:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.075;shadow.renderOrder=-1;car.add(shadow);
  // światła mijania na drodze
  const beam=makeBeam();
  beam.rotation.x=-Math.PI/2;beam.position.set(0,.13,-2.2-17);car.add(beam);
  car.traverse(o=>{o.frustumCulled=false});

  return lightShow(carRig({car,body,M,L,H,wheels,shadow,beam}),{tail:L.tail,tails,H,flow});
}
/** Wspólne zachowanie każdego auta: światła, koła, przechyły, lakier w deszczu. */
export function carRig({car,body,M,L,H,wheels,shadow,beam,radius=AR,rough=.34,metal=.55}){
  let rich=true;
  /** false = prosty lakier bez odbić i przechyłów; światła działają zawsze. */
  const setDetail=on=>{rich=on;M.paint.clearcoat=on?1:0;M.paint.metalness=on?metal:.15;M.paint.roughness=on?rough:.7;M.glass.clearcoat=on?1:0;for(const m of Object.values(M))m.needsUpdate=true};
  let env='';const now={stop:0,left:0,right:0,reverse:0,steer:0};
  /**
   * s: {dt, speed, steer (rad, + w prawo), roll, pitch, stop 0–1, signal 'left'|'right'|null, blink bool, reverse bool, light (preset)}
   */
  function update(s){
    const k=1-Math.exp(-s.dt*14),dark=s.light.name==='night'||s.light.name==='tunnel',dusk=dark||s.light.name==='golden';
    // żarówki zapalają się szybko, ale nie skokowo
    now.stop+=(s.stop-now.stop)*k;now.reverse+=((s.reverse?1:0)-now.reverse)*k;
    for(const d of ['left','right'])now[d]+=((s.signal===d&&s.blink?1:0)-now[d])*(1-Math.exp(-s.dt*26));
    L.tail.emissive.set('#b80d1a');L.tail.emissiveIntensity=(dusk?(dark?.5:.4):.04)*(1-.35*now.stop); // przy hamowaniu cienka linia ustępuje mocnemu STOP
    L.stop.emissive.set('#ff2014');L.stop.emissiveIntensity=(dusk?.03:0)+now.stop*2.4;
    for(const d of ['left','right']){L[d].emissive.set('#ff6a00');L[d].emissiveIntensity=now[d]*1.7;H[d][0].material.opacity=now[d]*(dark?.55:.3)}
    L.reverse.emissive.set('#eaf2ff');L.reverse.emissiveIntensity=now.reverse*1.6;
    L.head.emissive.set('#f4f8ff');L.head.emissiveIntensity=dusk?1.5:.35;
    for(const h of H.tail)h.material.opacity=dark?.1:dusk?.05:0;
    for(const h of H.stop)h.material.opacity=now.stop*(dark?.5:.28);
    for(const h of H.reverse)h.material.opacity=now.reverse*.35;
    beam.visible=dusk||(s.light.weather?.fog||0)>.5;shadow.material.opacity=(dark?.7:.88)*(1-.25*(s.light.weather?.wet||0));shadow.scale.set(1+Math.abs(s.roll)*1.2,1,1);shadow.position.x=s.roll*1.4;
    if(rich)body.rotation.set(s.pitch,0,s.roll);else body.rotation.set(0,0,0);
    now.steer+=(clamp(s.steer,-.5,.5)-now.steer)*(1-Math.exp(-s.dt*7));
    for(const w of wheels){w.spin.rotation.x-=(s.reverse?-1:1)*s.speed*s.dt/radius;if(w.front)w.steer.rotation.y=-now.steer}
    const w=rich?s.light.weather:null,wet=w?.wet||0,dull=w?Math.max(0,(w.cloud-.55)/.45):0; // mokry lakier jest gładszy, pod chmurami odbija mniej
    M.paint.clearcoatRoughness=.09-.05*wet;M.paint.roughness=(rich?rough:.7)-.06*wet;M.paint.envMapIntensity=(dark?1.7:.95)*(1-.28*dull);M.glass.envMapIntensity=(dark?1.2:1.05)*(1-.25*dull);
  }
  return {group:car,update,setDetail,setPaint:c=>M.paint.color.set(c)};
}
