// Ciężarówka gracza: autorska bryła bez wzorowania na marce. Ten sam interfejs co car.js: {group, update, setDetail, setPaint}.
// Przód to -z, metry. body 'set' = ciągnik z naczepą (przegub), 'box' = podwozie ze skrzynią; wymiary z ustawień kierowcy.
import * as THREE from 'three';
import {at,merge,sheet,curve,glowTexture,makeBeam} from './car.js?v=152';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),box=(w,h,d,x,y,z,rx=0,ry=0,rz=0)=>at(new THREE.BoxGeometry(w,h,d),x,y,z,rx,ry,rz);
/** Bryła o zadanym profilu bocznym [[z,y]...], szerokości w i sfazowanych krawędziach. */
function profile(points,w,bevel){
  const s=new THREE.Shape();points.forEach(([z,y],i)=>i?s.lineTo(z,y):s.moveTo(z,y));s.closePath();
  const g=new THREE.ExtrudeGeometry(s,{depth:w-2*bevel,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:4,curveSegments:1});
  g.translate(0,0,-(w-2*bevel)/2);g.rotateY(-Math.PI/2);return g; // (z,y,głębokość) → (x,y,z)
}
function shadowTexture(){
  const c=document.createElement('canvas');c.width=64;c.height=256;const x=c.getContext('2d'),d=x.createImageData(64,256);
  for(let j=0;j<256;j++)for(let i=0;i<64;i++){const u=Math.min(i,63-i)/14,v=Math.min(j,255-j)/18,k=Math.min(1,u)*Math.min(1,v);d.data[(j*64+i)*4+3]=205*k*k*(3-2*k)}
  x.putImageData(d,0,0);return new THREE.CanvasTexture(c);
}
const cyl=(a,b,h,n,x,y,z,rx=0,ry=0,rz=0)=>at(new THREE.CylinderGeometry(a,b,h,n),x,y,z,rx,ry,rz);
/** Napis na plandece, drzwiach i kabinie: jedna tekstura z przezroczystym tłem. */
function lettering(text,color,sub=''){
  const c=document.createElement('canvas');c.width=1024;c.height=192;const x=c.getContext('2d');x.fillStyle=color;x.textAlign='center';x.textBaseline='middle';x.font='800 128px "DIN Alternate","Arial Narrow",Arial,sans-serif';x.fillText(text.toUpperCase(),512,sub?70:96,1000);if(sub){x.font='600 44px "DIN Alternate","Arial Narrow",Arial,sans-serif';x.fillText(sub,512,160,900)}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return new THREE.MeshStandardMaterial({map:t,transparent:true,depthWrite:false,roughness:.6,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
}
/** cab: std | high (wysoka kabina z sypialnią) | nose (długi nos); trailer: box | curtain | reefer | tank | container | tipper. */
export function makeLorry({paint='#4d6076',truck,cab:cabKind='std',trailer='box',tarp='#24508c',name='',badge='',spec=null,model=null}={}){
  const W=clamp(truck.width,1.8,2.6),H=clamp(truck.height,2.3,4.2),L=clamp(truck.length,5.5,18.75),set=truck.body==='set'&&L>11,small=H<3;if(!model)spec=null;
  // kabina z pliku: skala do szerokości auta, a gdy trzeba, także do wysokości
  const kx=spec?Math.min(W,2.52)/2/spec.half:1,ky=spec?Math.min(kx,(H-.06)/(spec.peak||spec.top)):1,cabEnd=spec?spec.len*kx:0;
  const group=new THREE.Group(),cab=new THREE.Group(),rear=new THREE.Group();group.add(cab,rear);
  const front=-3.2,back=L+front,hitch=set?1.5:0,R=spec?clamp(spec.r*ky,.36,spec.r>.62?.6:.54):small?.36:.51,cabTop=spec?spec.top*ky:set?Math.min(H-.12,3.75):small?H*.82:Math.min(H-.5,3),floor=small?(spec?2*R+.04:.62):Math.max(1.12,2*R+.04),chest=set?.35:spec?front+cabEnd+.14:-.95; // chest: gdzie zaczyna się skrzynia
  if(small||spec)cabKind='std';if(cabKind==='nose'&&!set)cabKind='high'; // długi nos tylko przy ciągniku z naczepą
  const rich=cabKind!=='std',M={
    chrome:new THREE.MeshStandardMaterial({color:'#c6cacf',metalness:1,roughness:.15}),gloss:new THREE.MeshStandardMaterial({color:'#08090b',metalness:.35,roughness:.16}),
    tarp:new THREE.MeshStandardMaterial({color:tarp,roughness:.62,metalness:0}),load:new THREE.MeshStandardMaterial({color:'#a58a5e',roughness:1}),
    paint:new THREE.MeshPhysicalMaterial({color:paint,metalness:.25,roughness:.38,clearcoat:1,clearcoatRoughness:.12,envMapIntensity:.8}),
    glass:new THREE.MeshPhysicalMaterial({color:'#0a0e12',metalness:.1,roughness:.05,clearcoat:1,envMapIntensity:1.2}),
    side:new THREE.MeshStandardMaterial({color:'#c9ccce',metalness:.1,roughness:.55}),frame:new THREE.MeshStandardMaterial({color:'#8d9297',metalness:.75,roughness:.4}),
    black:new THREE.MeshStandardMaterial({color:'#141518',metalness:.1,roughness:.7}),rubber:new THREE.MeshStandardMaterial({color:'#121314',roughness:.93}),
    rim:new THREE.MeshStandardMaterial({color:'#a9aeb3',metalness:.9,roughness:.32}),
    tape:new THREE.MeshStandardMaterial({color:'#a3222b',emissive:'#a3222b',emissiveIntensity:.05,roughness:.5}),
    board:new THREE.MeshStandardMaterial({color:'#e8b81e',emissive:'#e8b81e',emissiveIntensity:.05,roughness:.5})
  };
  const lamp=c=>new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:0,roughness:.25});
  const Q={tail:lamp('#5a070e'),stop:lamp('#5a070c'),left:lamp('#6b3a08'),right:lamp('#6b3a08'),reverse:lamp('#9ea2a6'),head:lamp('#c9d3dc'),mark:lamp('#8a5208')};
  const parts=new Map(),put=(g,m,...list)=>{const k=parts.get(g)||new Map();parts.set(g,k);k.set(m,[...(k.get(m)||[]),...list])},two=f=>[f(1),f(-1)];
  const y0=small?.42:.62,yb=y0+(cabTop-y0)*.42,yw=y0+(cabTop-y0)*(set?.74:.86),zr=set?front+2.25:chest-.12,cw=Math.min(W,2.5)-.04;
  if(spec)fileCab();else if(rich)richCab();else{
  /* kabina nad silnikiem: płaski przód, pochylona szyba, spojler na dachu */
  put(cab,M.paint,profile([[front+.1,y0],[front,y0+.25],[front+.02,yb],[front+.3,yw],[front+.62,cabTop-.16],[front+1.05,cabTop],[zr,cabTop],[zr,y0]],cw,.09));
  const face=(ya,yb2,za,zb,w,m)=>put(cab,m,at(new THREE.BoxGeometry(w,Math.hypot(yb2-ya,zb-za),.03),0,(ya+yb2)/2,(za+zb)/2-.022,Math.atan2(zb-za,yb2-ya)));
  face(yb+.05,yw-.04,front+.03,front+.285,cw-.24,M.glass);                    // szyba
  face(y0+.5,yb-.12,front+.004,front+.014,cw-.5,M.black);                     // atrapa
  for(let i=0;i<4;i++)put(cab,M.frame,box(cw-.6,.022,.03,0,y0+.62+i*(yb-y0-.7)/4,front-.03));
  put(cab,M.black,box(cw-.04,.3,.2,0,y0+.1,front+.08),...two(k=>box(.03,.02,1,k*(cw/2+.004),yb-.05,front+1.05)));
  put(cab,M.glass,...two(k=>box(.02,(yw-yb)*.86,.95,k*(cw/2+.002),(yw+yb)/2+.03,front+1.02)));  // szyby drzwi
  put(cab,M.black,...two(k=>box(.012,cabTop*.55,.014,k*(cw/2+.004),y0+cabTop*.27,front+.46)),...two(k=>box(.012,cabTop*.55,.014,k*(cw/2+.004),y0+cabTop*.27,front+1.56)));
  put(cab,M.black,...two(k=>box(.24,.62*(small?.5:1),.12,k*(cw/2+.2),yw-.32,front+.2)),...two(k=>box(.26,.04,.05,k*(cw/2+.1),yw-.05,front+.24)));      // lusterka
  if(!small)put(cab,M.black,...two(k=>box(.1,.05,.42,k*(cw/2-.04),.5,front+.95)),...two(k=>box(.1,.05,.42,k*(cw/2-.04),.8,front+.95)));  // stopnie
  put(cab,Q.head,...two(k=>box(.42,.17,.05,k*(cw/2-.3),y0+.28,front-.022)));
  put(cab,Q.left,box(.1,.17,.06,-(cw/2-.05),y0+.28,front+.02));put(cab,Q.right,box(.1,.17,.06,cw/2-.05,y0+.28,front+.02));
  if(!small)put(cab,Q.mark,...[-.8,-.4,.4,.8].map(x=>box(.12,.04,.05,x*cw/2,cabTop-.05,front+.72)));
  }
  /* rama i osprzęt */
  const frameEnd=set?3.1:back-.15;put(cab,M.black,...two(k=>box(.12,.26,frameEnd-front-.6,k*.42,small?.52:.86,(frameEnd+front+.6)/2)));
  if(set){
    put(cab,M.frame,...two(k=>at(new THREE.CapsuleGeometry(.3,.75,6,16),k*(W/2-.36),.72,.15,Math.PI/2)));                                        // zbiorniki
    put(cab,M.black,box(1,.1,.9,0,1.05,hitch),...two(k=>box(.56,.05,1.3,k*(W/2-.32),1.08,1.9)));                                                // siodło, błotniki
    if(!spec||spec.fair){const z=spec?front+cabEnd:zr,y=spec?1.2*ky:1.2;put(cab,M.paint,...two(k=>box(.05,cabTop-y-.06,.5,k*(cw/2-.05),(cabTop+y)/2-.03,z+.22)))}                                                       // boczne owiewki
  }
  /* skrzynia albo naczepa; początek układu w sworzniu */
  const zf=chest-hitch,ze=back-hitch,len=ze-zf,mid=(zf+ze)/2;rear.position.z=hitch;
  if(trailer!=='box'&&(!small||['curtain','plank','reefer'].includes(trailer)))richBody();else{
  put(rear,M.side,box(W-.05,H-floor,len,0,(H+floor)/2,mid));
  put(rear,M.frame,...two(k=>box(.05,.09,len+.01,k*(W/2-.02),floor+.03,mid)),...two(k=>box(.06,.07,len+.01,k*(W/2-.025),H-.03,mid)),...two(k=>box(.09,H-floor,.09,k*(W/2-.035),(H+floor)/2,ze-.03)),box(W,.09,.09,0,H-.035,ze-.03),box(W,.12,.09,0,floor+.02,ze-.03));
  put(rear,M.side,...two(k=>box(W/2-.13,H-floor-.24,.03,k*(W/4-.03),(H+floor)/2,ze+.02)));                                                    // drzwi
  put(rear,M.black,box(.016,H-floor-.24,.034,0,(H+floor)/2,ze+.024));
  for(const x of [-.36,-.14,.14,.36]){put(rear,M.frame,at(new THREE.CylinderGeometry(.018,.018,H-floor-.2,8),x*W/1.25,(H+floor)/2,ze+.055));put(rear,M.frame,box(.03,.05,.05,x*W/1.25,floor+.75,ze+.06))}
  for(const x of [-.25,.25])put(rear,M.frame,box(.3,.03,.03,x*W/1.25,floor+.78,ze+.085));                                                      // klamki
  for(const y of [.2,.5,.8])put(rear,M.frame,...two(k=>box(.1,.05,.03,k*(W/2-.12),floor+(H-floor)*y,ze+.045)));                                 // zawiasy
  const T=.05;put(rear,M.tape,...two(k=>box(T,H-floor-.3,.012,k*(W/2-.2),(H+floor)/2,ze+.041)),box(W-.35,T,.012,0,H-.19,ze+.041),box(W-.35,T,.012,0,floor+.17,ze+.041)); // konturowa taśma odblaskowa
  for(let i=1;i<Math.round(len/1.35);i++)put(rear,M.frame,...two(k=>box(.012,H-floor-.2,.03,k*(W/2-.022),(H+floor)/2,zf+i*len/Math.round(len/1.35))));  // słupki burty
  }
  if(!small){
    put(rear,M.board,...two(k=>box(.56,.2,.02,k*(W/2-.62),floor-.2,ze-.02)));put(rear,M.tape,...two(k=>box(.5,.05,.024,k*(W/2-.62),floor-.2,ze-.02)));
    put(rear,M.frame,box(W-.3,.12,.1,0,.55,ze-.12));put(rear,M.black,...two(k=>box(.08,.5,.08,k*.6,.8,ze-.16)),...two(k=>box(.5,.42,.015,k*(W/2-.4),.42,ze-.5)));      // belka najazdowa, chlapacze
    const s0=set?hitch+1.6:1,s1=ze-(set?4.9:3);if(s1>s0)put(rear,M.frame,...[.62,.86].flatMap(y=>two(k=>box(.03,.1,s1-s0,k*(W/2-.05),y,(s0+s1)/2))));     // osłony boczne
  }
  // lampy tylne
  const ly=small?floor-.02:floor-.42,lx=W/2-.36,lz=ze-.02,cell=(m,k,i,w=.13)=>put(rear,m,box(w,.13,.03,k*(lx+.2-i*.145),ly,lz+.03));
  put(rear,M.black,...two(k=>box(.64,.2,.06,k*(lx-.02),ly,lz)));
  cell(Q.left,-1,0);cell(Q.right,1,0);for(const k of [1,-1]){cell(Q.stop,k,1);cell(Q.tail,k,2);cell(Q.reverse,k,3,.1)}
  put(rear,Q.tail,...two(k=>box(.09,.04,.03,k*(W/2-.08),trailer==='tipper'||trailer==='plank'?floor+.1:trailer==='tank'?floor+.02:H-.08,ze+.02)));
  if(len>5)for(let z=zf+1.5;z<ze-.5;z+=2.6)put(rear,Q.mark,...two(k=>box(.02,.05,.1,k*(W/2+.005),floor-.02,z)));
  // tablica
  const c=document.createElement('canvas');c.width=256;c.height=56;const x=c.getContext('2d');x.fillStyle='#eef0ee';x.fillRect(0,0,256,56);x.fillStyle='#1b3f91';x.fillRect(0,0,26,56);x.fillStyle='#15171a';x.font='700 42px "DIN Alternate","Arial Narrow",Arial,sans-serif';x.textAlign='center';x.fillText('PL 3D 40',142,44);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const plate=new THREE.Mesh(new THREE.PlaneGeometry(.52,.114),new THREE.MeshStandardMaterial({map:tex,roughness:.55}));plate.position.set(0,small?.5:.72,ze-.05);rear.add(plate);
  /* ---- bogate kabiny ---- */
  function richCab(){
    const w=cw,nose=cabKind==='nose',f=nose?front+1.45:front,zb=set?front+(nose?3.25:2.3):chest-.1,hy=y0+.34,T=cabTop,yw0=nose?1.95:y0+(T-y0)*.40,yw1=nose?2.72:y0+(T-y0)*.69;
    // bryła o przekroju zależnym od z: zaokrąglone narożniki w planie
    const wide=curve([[f,.86],[f+.12,.945],[f+.35,.99],[f+.8,1],[zb,1]]),lean=y=>y<yw0?(1-(y-y0)/(yw0-y0))*.02:.02+(y-yw0)*(nose?.34:.2)+Math.max(0,y-yw1)**1.5*.42;
    put(cab,M.paint,...two(k=>sheet(30,34,(u,v)=>{const y=y0+(T-y0)*v,z0=f+lean(y),z=z0+(zb-z0)*u;return [k*w/2*wide(f+(z-z0))*(1-.035*Math.max(0,(v-.55)/.45)**2),y,z]})));
    put(cab,M.paint,sheet(30,34,(u,v)=>{const y=y0+(T-y0)*v,x=(u-.5)*2;return [x*w/2*wide(f)*(1-.035*Math.max(0,(v-.55)/.45)**2),y,f+lean(y)-.075*(1-x*x)]}),sheet(16,16,(u,v)=>{const z=f+lean(T)+(zb-f-lean(T))*v,x=(u-.5)*2;return [x*w/2*.965*wide(z-lean(T)),T+.09*(1-x*x)*Math.min(1,v*4),z]}),box(w*.965,T-y0,.03,0,(T+y0)/2,zb));
    const F=(x0,x1,ya,yb2,out,m,n=14)=>put(cab,m,sheet(n,4,(u,v)=>{const x=x0+(x1-x0)*u,y=ya+(yb2-ya)*v,q=x/(w/2*.86);return [x,y,f+lean(y)-.075*(1-q*q)-out]})),side=(z0,z1,ya,yb2,out,m,sl=0)=>put(cab,m,...two(k=>sheet(6,4,(u,v)=>{const y=ya+(yb2-ya)*v,z=z0+(z1-z0)*u+sl*v,t=(y-y0)/(T-y0);return [k*(w/2*wide(z)*(1-.035*Math.max(0,(t-.55)/.45)**2)+out),y,z]})));
    F(-w*.405,w*.405,yw0,yw1,.012,M.gloss);                                                               // szyba z rantem
    F(-w*.385,w*.385,yw0+.05,yw1-.04,.02,M.glass);for(const x of [-.55,.05,.6])put(cab,M.black,box(.72,.016,.02,x,yw0+.045,f+lean(yw0)-.1,0,0,.04));
    put(cab,M.gloss,sheet(16,3,(u,v)=>{const x=(u-.5)*w*.86,q=x/(w/2*.86);return [x,yw1+.12-.17*v,f+lean(yw1)-.075*(1-q*q)-.02-.24*v]}));                        // daszek
    side(f+.42,f+1.28,yw0-.02,yw1-.05,.008,M.gloss,.1);side(f+.46,f+1.24,yw0+.02,yw1-.09,.014,M.glass,.1);if(zb-f>2.1)side(f+1.5,f+1.95,yw0+.2,yw1-.12,.012,M.glass);
    for(const z of [f+.33,f+1.36])side(z,z+.012,y0+.3,yw1,.006,M.black);side(f+1.08,f+1.27,yw0-.2,yw0-.165,.02,M.chrome);                                         // drzwi, klamki
    side(f+.05,zb-.02,y0+.02,y0+.1,.012,M.black);side(f+.3,zb-.02,yw0-.34,yw0-.325,.008,M.chrome);
    put(cab,M.black,...two(k=>[box(.09,.75,.2,k*(w/2+.2),yw1-.36,f+.2),box(.22,.03,.05,k*(w/2+.09),yw1+.02,f+.26),box(.22,.03,.05,k*(w/2+.09),yw1-.7,f+.26),box(.05,.05,.6,k*(w/2-.02),y0-.08,f+1),box(.12,.04,.5,k*(w/2-.03),y0+.02,f+.95)]).flat());put(cab,M.chrome,...two(k=>box(.012,.62,.16,k*(w/2+.2),yw1-.36,f+.31)));
    put(cab,M.black,...two(k=>sheet(20,2,(u,t)=>{const a=Math.PI*u,r=R+.07+t*.07;return [k*(w/2+.004),R+Math.sin(a)*r,front+(nose?.95:1.4)-Math.cos(a)*r]})));    // nadkole
    if(nose){ // długa maska, pionowy grill, dwa kominy
      const N=front+.12,hw=curve([[N,.52],[N+.25,.6],[f,.86],[f+.3,.9]]),ht=curve([[N,1.5],[N+.2,1.62],[f,1.84],[f+.3,1.9]]);
      put(cab,M.paint,...two(k=>sheet(22,14,(u,v)=>{const z=N+(f+.25-N)*u,a=Math.min(1,v/.55),b=Math.max(0,(v-.55)/.45);return [k*hw(z)*(b?Math.cos(b*Math.PI/2):1),y0+.05+(ht(z)-.16-y0-.05)*a+.16*Math.sin(b*Math.PI/2),z]})),box(1.04,.98,.04,0,1.06,N));
      put(cab,M.paint,...two(k=>sheet(26,4,(u,t)=>{const a=Math.PI*(.02+.96*u),r=R+.1;return [k*(.5+.72*t),R+Math.sin(a)*(r+.03),front+.95-Math.cos(a)*(r+.06)]})));                                                                                  // błotniki
      put(cab,M.chrome,box(.94,.98,.03,0,1.04,N-.03),box(2.3,.32,.1,0,.52,front+.03));for(let i=0;i<13;i++)put(cab,M.gloss,box(.035,.86,.02,-.42+i*.07,1.03,N-.052));
      put(cab,Q.head,...two(k=>[box(.2,.13,.05,k*.78,.98,front+.17),box(.17,.025,.05,k*.78,.88,front+.16)]).flat());put(cab,M.chrome,...two(k=>box(.32,.24,.08,k*.8,.96,front+.21)));put(cab,Q.left,box(.05,.13,.06,-.93,.98,front+.17));put(cab,Q.right,box(.05,.13,.06,.93,.98,front+.17));
      put(cab,M.chrome,...two(k=>[cyl(.075,.075,2.55,18,k*(w/2+.02),2.25,zb+.14),cyl(.1,.1,.9,18,k*(w/2+.02),1.6,zb+.14),at(new THREE.CapsuleGeometry(.17,.55,6,16),k*.98,1.5,f+.05)]).flat());put(cab,M.black,...two(k=>cyl(.06,.06,.02,14,k*(w/2+.02),3.53,zb+.14)));
    }else{
      const gy=yw0-.1;F(-w*.33,w*.33,y0+.5,gy,.01,M.gloss);for(let i=0;i<7;i++)F(-w*.31,w*.31,y0+.55+i*(gy-y0-.62)/6.5,y0+.565+i*(gy-y0-.62)/6.5,.024,M.frame,10);F(-w*.34,w*.34,gy,gy+.02,.02,M.chrome);
      F(-w*.42,w*.42,y0-.12,y0+.42,.03,M.black);F(-w*.24,w*.24,y0+.02,y0+.2,.045,M.gloss);
      put(cab,M.gloss,...two(k=>box(.5,.24,.08,k*(w/2-.33),hy-.02,f+.0,0,k*.1)));put(cab,M.chrome,...two(k=>[0,1,2].map(i=>at(new THREE.SphereGeometry(.05,14,10),k*(w/2-.47+i*.13),hy-.02,f-.045+i*.012,0,0,0,[1,1,.5]))).flat());
      put(cab,Q.head,...two(k=>[box(.5,.022,.03,k*(w/2-.33),hy+.09,f-.045,0,k*.1),box(.024,.2,.03,k*(w/2-.57),hy-.02,f-.055)]).flat());put(cab,Q.left,box(.03,.17,.05,-(w/2-.09),hy-.02,f+.0));put(cab,Q.right,box(.03,.17,.05,w/2-.09,hy-.02,f+.0));
      put(cab,M.paint,sheet(14,8,(u,v)=>{const x=(u-.5)*2,z=f+.95+(zb-f-.95)*v;return [x*w*.44,T+.05+(Math.min(H,T+.55)-T)*Math.sin(v*Math.PI/2)*(1-.25*x*x),z]}),...two(k=>sheet(8,3,(u,t)=>{const z=f+.95+(zb-f-.95)*u;return [k*w*.44,T-.05+t*(.1+(Math.min(H,T+.55)-T)*Math.sin(u*Math.PI/2)*.75),z]})));   // spojler dachowy
    }
    put(cab,Q.mark,...[-.42,-.24,0,.24,.42].map(x=>box(.11,.045,.07,x*w,T+(nose?.1:.02),f+lean(T)+.03)));put(cab,M.chrome,...two(k=>[cyl(.045,.075,.42,14,k*.38,T+.16,f+lean(T)+.5,Math.PI/2)]).flat());
    if(name){const m=lettering(name,'#d9dde1'),p=new THREE.Mesh(new THREE.PlaneGeometry(1.15,.215),m);p.rotation.y=Math.PI;p.position.set(0,nose?1.66:yw0-.04,(nose?front+.08:f+lean(yw0)-.075)-.045);if(!nose)p.position.y=yw0-.052;cab.add(p)}
  }
  /** Kabina z modelu: koło ma trafić w środek nadkola, dlatego bryła jest przesunięta w pionie o różnicę promieni. */
  function fileCab(){
    const n=model.node,dy=R-spec.r*ky,[my,mz,ms]=spec.lus||[0,0,0],x=spec.half*kx,ye=1.0*ky+dy;n.scale.set(kx,ky,kx);n.position.set(0,dy,front);cab.add(n);
    for(const k in model.lamps)for(const o of model.lamps[k])if(Q[k])o.material=Q[k];
    put(cab,M.black,box(x*1.72,(cabTop+dy)*.95-ye,.04,0,((cabTop+dy)*.95+ye)/2,front+cabEnd-.05));                                            // tylna ściana
    if(ms){const h=ms*ky,y=my*ky+dy,z=front+mz*kx;put(cab,M.black,...two(k=>[box(.2,h,.1,k*(x+.17),y,z),box(.24,.03,.04,k*(x+.02),y+h*.42,z+.05),box(.24,.03,.04,k*(x+.02),y-h*.42,z+.05)]).flat());put(cab,M.chrome,...two(k=>box(.17,h*.9,.012,k*(x+.17),y,z+.056)))}  // lusterka
    if(!small)put(cab,M.black,box(1.5,.3,1.2,0,.72,front+.95));                                                                                  // silnik i oś, żeby pod kabiną nie było pusto
  }
  /* ---- bogate naczepy ---- */
  function doors(m){ // tylna ściana z drzwiami, ryglami i zawiasami
    put(rear,m,...two(k=>box(W/2-.07,H-floor-.16,.03,k*(W/4-.02),(H+floor)/2,ze+.015)));put(rear,M.black,box(.018,H-floor-.16,.036,0,(H+floor)/2,ze+.018));
    for(const x of [-.38,-.13,.13,.38]){put(rear,M.chrome,cyl(.017,.017,H-floor-.12,10,x*W/1.2,(H+floor)/2,ze+.055));for(const y of [.06,.5,.94])put(rear,M.frame,box(.07,.05,.05,x*W/1.2,floor+(H-floor)*y,ze+.05));put(rear,M.frame,box(.03,.05,.07,x*W/1.2,floor+.85,ze+.08),box(.26,.035,.025,x*W/1.2+(x<0?.1:-.1)*(Math.abs(x)>.2?1:-1),floor+.85,ze+.1))}
    for(const y of [.1,.32,.54,.76,.92])put(rear,M.frame,...two(k=>box(.13,.05,.035,k*(W/2-.11),floor+(H-floor)*y,ze+.045)));
    const t=.05;put(rear,M.tape,...two(k=>box(t,H-floor-.3,.012,k*(W/2-.2),(H+floor)/2,ze+.036)),box(W-.35,t,.012,0,H-.19,ze+.036),box(W-.35,t,.012,0,floor+.17,ze+.036));
  }
  function print(text,sub,w,y,color,back=true,out=.012){if(!text)return;const m=lettering(text,color,sub),g=()=>new THREE.PlaneGeometry(w,w*.1875);for(const k of [1,-1]){const p=new THREE.Mesh(g(),m);p.rotation.y=k*Math.PI/2;p.position.set(k*(W/2+out),y,mid);rear.add(p)}if(back){const p=new THREE.Mesh(new THREE.PlaneGeometry(W*.66,W*.124),back===true?m:lettering(text,back,sub));p.position.set(0,H-.62,ze+.05);p.renderOrder=1;rear.add(p)}}
  function richBody(){
    const hh=H-floor,cy=(H+floor)/2,rails=()=>put(rear,M.frame,...two(k=>box(.06,.12,len,k*(W/2-.02),floor+.04,mid)),...two(k=>box(.07,.08,len,k*(W/2-.03),H-.04,mid)),...two(k=>box(.1,hh,.1,k*(W/2-.04),cy,ze-.04)),...two(k=>box(.1,hh,.1,k*(W/2-.04),cy,zf+.05)),box(W,.1,.1,0,H-.04,ze-.03),box(W,.14,.1,0,floor+.02,ze-.03));
    if(trailer==='curtain'){
      put(rear,M.side,box(W-.12,hh-.04,len-.06,0,cy,mid));rails();
      put(rear,M.tarp,...two(k=>sheet(Math.round(len*9),3,(u,v)=>[k*(W/2+.004+.012*Math.sin(u*len*5.2)*Math.sin(v*Math.PI)),floor+.02+(hh-.1)*v,zf+.1+(len-.2)*u])),box(W-.08,.02,len-.1,0,H+.005,mid));
      const n=Math.round(len/.62);for(let i=0;i<n;i++){const z=zf+.35+i*(len-.7)/(n-1);put(rear,M.black,...two(k=>box(.012,.62,.045,k*(W/2+.022),floor+.25,z)));put(rear,M.chrome,...two(k=>box(.022,.09,.055,k*(W/2+.03),floor+.16,z)))}
      doors(M.side);print(name||'TRANSPORT',badge||'',Math.min(7,len*.6),cy+hh*.12,'#f2f4f6',tarp,.024);
    }else if(trailer==='plank'){ // burty z desek i plandeka na pałąkach
      const hb=Math.min(.72,hh*.3),yb2=floor+hb,ys=H-Math.min(.42,hh*.16),wood=new THREE.MeshStandardMaterial({color:'#8a6238',roughness:.85});
      put(rear,M.black,box(W-.06,.12,len,0,floor+.02,mid));const nb=4,bh=(hb-.1)/nb;for(let i=0;i<nb;i++)put(rear,wood,...two(k=>box(.035,bh-.012,len-.04,k*(W/2-.03),floor+.1+bh*(i+.5),mid)),box(W-.1,bh-.012,.035,0,floor+.1+bh*(i+.5),ze-.02),box(W-.1,bh-.012,.035,0,floor+.1+bh*(i+.5),zf+.02));
      const n=Math.max(3,Math.round(len/1.1));for(let i=0;i<=n;i++)put(rear,M.frame,...two(k=>box(.03,hb,.06,k*(W/2-.004),floor+hb/2+.05,zf+.05+(len-.1)*i/n)));put(rear,M.frame,...[-.42,0,.42].map(x=>box(.06,hb,.03,x*W,floor+hb/2+.05,ze+.004)));
      const arc=t=>{const a=t*2-1,s=Math.sign(a),q=Math.abs(a);return q>.62?[s*(W/2-.015),yb2-.05+(ys-yb2+.05)*(1-q)/.38]:[(W/2-.015)*Math.sin(a/.62*Math.PI/2),ys+(H-ys)*Math.cos(a/.62*Math.PI/2)]};
      put(rear,M.tarp,sheet(Math.round(len*7),40,(u,v)=>{const [x,y]=arc(v),w=.028*Math.abs(Math.sin(u*n*Math.PI))**1.6;return [x*(1-w*.55),y-w*(y>ys?1.3:0),zf+.04+(len-.06)*u]}));
      for(const z of [zf+.05,ze-.02])put(rear,M.tarp,sheet(24,8,(u,v)=>{const [x,y]=arc(u);return [x*.995,yb2-.05+(y-yb2+.05)*v*.995,z+.012*Math.sin(x*9)]}));
      const nh=Math.round(len/.45);for(let i=0;i<nh;i++)put(rear,M.black,...two(k=>box(.012,.16,.014,k*(W/2+.004),yb2-.02,zf+.2+(len-.4)*i/(nh-1))));print(badge||'','',3,0,'#fff',false);
    }else if(trailer==='reefer'){
      M.side.color.set('#eef0f1');M.side.roughness=.32;put(rear,M.side,box(W-.03,hh,len,0,cy,mid));rails();
      put(rear,M.side,box(W*.78,hh*.52,.42,0,H-hh*.3,zf-.2));put(rear,M.black,box(W*.66,hh*.2,.02,0,H-hh*.24,zf-.42),...[0,1,2,3].map(i=>box(W*.62,.015,.03,0,H-hh*.32+i*.09,zf-.43)));
      for(let i=1;i<Math.round(len/3);i++)put(rear,M.frame,...two(k=>box(.006,hh-.24,.02,k*(W/2-.012),cy,zf+i*len/Math.round(len/3))));put(rear,M.tarp,...two(k=>box(.008,.16,len-.2,k*(W/2-.012),floor+.42,mid)));
      doors(M.side);print(name||'CHŁODNIA','transport chłodniczy',Math.min(6,len*.5),cy+hh*.14,tarp);put(rear,M.frame,...two(k=>box(.3,.16,.02,k*W*.25,floor+.32,ze+.035)));
    }else if(trailer==='tank'){
      const r1=W/2-.06,r2=Math.min(r1*.88,(H-.25-floor*.86)/2),ty=floor*.86+r2,ov=(z,q=1)=>{const g=new THREE.CylinderGeometry(1,1,z[1]-z[0],44,1,true);g.rotateX(Math.PI/2);g.scale(r1*q,r2*q,1);g.translate(0,ty,(z[0]+z[1])/2);return g},cap=(z,d)=>{const g=new THREE.SphereGeometry(1,40,14,0,Math.PI*2,0,Math.PI/2);g.rotateX(d*Math.PI/2);g.scale(r1,r2,.26);g.translate(0,ty,z);return g};
      put(rear,M.chrome,ov([zf+.3,ze-.42]),cap(zf+.3,-1),cap(ze-.42,1));const n=Math.max(3,Math.round(len/2));for(let i=0;i<=n;i++){const z=zf+.35+(len-.85)*i/n;put(rear,M.frame,ov([z-.03,z+.03],1.012))}
      put(rear,M.black,box(.5,.03,len-1,0,ty+r2+.03,mid),...two(k=>box(W*.36,.24,len-.4,k*W*.2,floor-.12,mid)));for(let i=0;i<4;i++)put(rear,M.frame,cyl(.24,.24,.09,20,0,ty+r2+.05,zf+1+(len-2.2)*i/3));put(rear,M.frame,...two(k=>at(new THREE.CapsuleGeometry(.02,len-1.2,4,8),k*.3,ty+r2+.22,mid,Math.PI/2)));
      put(rear,M.frame,...two(k=>box(.03,r2*2+.5,.03,.55+k*.18,ty,ze-.04)));for(let i=0;i<9;i++)put(rear,M.frame,box(.36,.025,.03,.55,floor*.8+i*.26,ze-.04));                      // drabinka
      put(rear,M.board,box(.4,.3,.02,-.62,floor+.35,ze-.03));put(rear,M.tape,box(.4,.012,.024,-.62,floor+.35,ze-.03));put(rear,M.black,box(W-.1,.5,.5,0,floor-.15,ze-.3));
      const m=lettering(name||'CYSTERNA','#1c2a3a');for(const k of [1,-1]){const p=new THREE.Mesh(sheet(1,8,(u,v)=>{const a=(v-.5)*.85+.18;return [k*r1*1.014*Math.cos(a),ty+r2*1.014*Math.sin(a),mid+k*(.5-u)*4.2]}),m),uv=[];for(let i=0;i<=1;i++)for(let j=0;j<=8;j++)uv.push(i,j/8);p.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));rear.add(p)}
    }else if(trailer==='container'){
      const y1=floor+.16,h2=H-y1,z1=zf+.05,l2=len-.1,rib=(k,z,a)=>[k*(W/2-.03-.036*a)];put(rear,M.tarp,...two(k=>{const n=Math.round(l2/.07);return sheet(n,1,(u,v)=>{const i=Math.round(u*n),a=[0,0,1,1][i%4];return [rib(k,0,a)[0],y1+.1+(h2-.2)*v,z1+u*l2]})}),box(W-.1,.03,l2,0,H-.03,mid));
      put(rear,M.tarp,...two(k=>box(.1,.12,l2,k*(W/2-.05),y1+.05,mid)),...two(k=>box(.08,.1,l2,k*(W/2-.05),H-.05,mid)),...two(k=>box(.14,h2,.14,k*(W/2-.07),y1+h2/2,ze-.07)),...two(k=>box(.14,h2,.14,k*(W/2-.07),y1+h2/2,zf+.12)),box(W-.2,h2-.1,.03,0,y1+h2/2,ze-.05),box(W-.2,h2-.1,.03,0,y1+h2/2,zf+.1));
      put(rear,M.frame,...[y1+.06,H-.06].flatMap(y=>[ze-.07,zf+.12].flatMap(z=>two(k=>box(.18,.12,.18,k*(W/2-.08),y,z)))));for(const y of [.2,.4,.6,.8])put(rear,M.tarp,box(W-.4,.07,.03,0,y1+h2*y,ze-.03));
      for(const x of [-.38,-.14,.14,.38]){put(rear,M.frame,cyl(.018,.018,h2-.16,10,x*W/1.2,y1+h2/2,ze+.01));put(rear,M.frame,box(.3,.035,.025,x*W/1.2,y1+.95,ze+.05))}put(rear,M.black,box(.018,h2-.1,.05,0,y1+h2/2,ze-.03),...two(k=>box(.14,.22,len,k*.42,floor-.02,mid)),...[.02,.35,.7,.98].map(t=>box(W-.1,.16,.16,0,floor+.04,zf+len*t)));
      print(name||'CARGO','',3.4,y1+h2*.68,'#f0f2f4',false);const m=lettering('CTNU 260317 4','#f0f2f4'),p=new THREE.Mesh(new THREE.PlaneGeometry(.95,.178),m);p.position.set(W*.24,H-.3,ze+.005);rear.add(p);
    }else if(trailer==='tipper'){
      const hT=Math.min(hh,1.75),yT=floor+hT;put(rear,M.tarp,...two(k=>sheet(2,3,(u,v)=>[k*(W/2-.02-.12*(1-v)),floor+hT*v,zf+.15+(len-.25)*u])),box(W-.25,.05,len-.2,0,floor+.02,mid),box(W-.12,hT,.05,0,floor+hT/2,zf+.16),box(W-.12,hT-.05,.06,0,floor+hT/2-.02,ze-.06));
      const n=Math.round(len/.75);for(let i=0;i<=n;i++)put(rear,M.tarp,...two(k=>box(.07,hT,.09,k*(W/2+.0),floor+hT/2,zf+.2+(len-.35)*i/n,0,0,-k*.065)));put(rear,M.frame,...two(k=>box(.1,.1,len-.1,k*(W/2),yT,mid)),box(W,.1,.1,0,yT,ze-.05),...two(k=>cyl(.05,.05,hT*.9,12,k*(W/2-.12),floor+hT/2,ze+.02)),...two(k=>box(.12,.14,.14,k*(W/2-.12),yT,ze+.02)));
      for(const x of [-.7,0,.7])put(rear,M.tarp,box(.08,hT-.12,.06,x,floor+hT/2,ze-.01));put(rear,M.load,sheet(24,12,(u,v)=>{const x=(v-.5)*2,z=zf+.25+(len-.4)*u;return [x*(W/2-.07),yT-.22+.42*(1-x*x)*(.55+.45*Math.sin(u*9.4)**2)*Math.min(1,u*8,(1-u)*8)+.03*Math.sin(x*23+u*61),z]}));
      print(name||'KRUSZYWA','',Math.min(3.6,len*.4),floor+hT*.6,'#f0f2f4',false,.045);
    }
  }
  for(const [g,k] of parts)for(const [m,list] of k){if(rich||trailer!=='box')m.side=THREE.DoubleSide;g.add(new THREE.Mesh(merge(list),m))}
  /* koła */
  const wheels=[],tyre=(g,z,steers,dual)=>{for(const k of [1,-1]){
    const s=new THREE.Group(),p=new THREE.Group(),w=dual?.58:.31;s.position.set(k*(W/2-w/2-.02),R,z);s.add(p);
    const rub=[at(new THREE.CylinderGeometry(R,R,dual?.27:w,28),dual?k*.155:0,0,0,0,0,Math.PI/2)];if(dual)rub.push(at(new THREE.CylinderGeometry(R,R,.27,28),-k*.155,0,0,0,0,Math.PI/2));
    p.add(new THREE.Mesh(merge(rub),M.rubber));
    const rim=[at(new THREE.CylinderGeometry(R*.56,R*.5,.02,24),k*(w/2+.004),0,0,0,0,k*-Math.PI/2),at(new THREE.CylinderGeometry(R*.2,R*.24,.09,16),k*(w/2+.03),0,0,0,0,k*-Math.PI/2)];
    for(let i=0;i<10;i++){const a=i*Math.PI/5;rim.push(at(new THREE.CylinderGeometry(.018,.018,.04,6),k*(w/2+.02),Math.sin(a)*R*.38,Math.cos(a)*R*.38,0,0,Math.PI/2))}
    p.add(new THREE.Mesh(merge(rim),M.rim));g.add(s);wheels.push({s,p,steers})}};
  tyre(cab,front+(spec?spec.os*kx:small?1:cabKind==='nose'?.95:1.4),true,false);
  if(set){tyre(cab,1.9,false,true);for(let i=0;i<3;i++)tyre(rear,ze-2-i*1.31,false,false)}
  else{tyre(rear,ze-(small?1.3:2.3),false,!small);if(truck.rating>18)tyre(rear,ze-3.65,false,true)}
  /* poświaty, cień, reflektory */
  const glow=glowTexture(),halo=(color,px,w,h)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:glow,color,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,toneMapped:false}));m.position.set(px,ly,ze+.08);rear.add(m);return m};
  const Hs={stop:two(k=>halo('#ff2418',k*lx,1.1,.6)),left:[halo('#ff9a20',-lx-.18,.8,.55)],right:[halo('#ff9a20',lx+.18,.8,.55)],tail:two(k=>halo('#c01020',k*lx,.8,.4))};
  const st=shadowTexture(),shade=(g,z0,z1)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(W+1.1,z1-z0+1.1),new THREE.MeshBasicMaterial({map:st,transparent:true,opacity:.85,depthWrite:false,fog:false,toneMapped:false}));m.rotation.x=-Math.PI/2;m.position.set(0,.075,(z0+z1)/2);m.renderOrder=-1;g.add(m);return m};
  const shades=set?[shade(cab,front,2.8),shade(rear,zf,ze)]:[shade(cab,front,back)];
  const beam=makeBeam();beam.rotation.x=-Math.PI/2;beam.position.set(0,.13,front-17);cab.add(beam);
  group.traverse(o=>{o.frustumCulled=false});
  const setDetail=on=>{M.paint.clearcoat=on?1:0;M.glass.clearcoat=on?1:0;for(const m of Object.values(M))m.needsUpdate=true};
  const now={stop:0,left:0,right:0,reverse:0,steer:0};let lag=null;const wheelbase=set?ze-3.3:1;
  /** Jak car.update, a dodatkowo heading (rad, w prawo +): naczepa nadąża za ciągnikiem zależnie od drogi, nie czasu. */
  function update(s){
    const k=1-Math.exp(-s.dt*14),dark=s.light.name==='night'||s.light.name==='tunnel',dusk=dark||s.light.name==='golden';
    now.stop+=(s.stop-now.stop)*k;now.reverse+=((s.reverse?1:0)-now.reverse)*k;for(const d of ['left','right'])now[d]+=((s.signal===d&&s.blink?1:0)-now[d])*(1-Math.exp(-s.dt*26));
    const on=(q,c,v)=>{q.emissive.set(c);q.emissiveIntensity=v};
    on(Q.tail,'#b80d1a',dusk?.6:.05);on(Q.stop,'#ff2014',(dusk?.05:0)+now.stop*2.4);on(Q.left,'#ff6a00',now.left*1.8);on(Q.right,'#ff6a00',now.right*1.8);on(Q.reverse,'#eaf2ff',now.reverse*1.6);on(Q.head,'#f4f8ff',dusk?1.5:.35);on(Q.mark,'#ff8a1a',dusk?.9:.05);
    if(spec)for(const m of model.coat)m.envMapIntensity=M.paint.envMapIntensity;M.tape.emissiveIntensity=dark?.3:.05;M.board.emissiveIntensity=dark?.28:.05;
    for(const h of Hs.stop)h.material.opacity=now.stop*(dark?.5:.28);for(const h of Hs.tail)h.material.opacity=dark?.12:0;for(const d of ['left','right'])Hs[d][0].material.opacity=now[d]*(dark?.55:.3);
    beam.visible=dusk||(s.light.weather?.fog||0)>.5;for(const m of shades)m.material.opacity=dark?.7:.85;
    now.steer+=(clamp(s.steer,-.5,.5)-now.steer)*(1-Math.exp(-s.dt*5));
    for(const w of wheels){w.p.rotation.x-=(s.reverse?-1:1)*s.speed*s.dt/R;if(w.steers)w.s.rotation.y=-now.steer}
    if(set&&s.heading!==undefined){
      const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));if(lag===null||Math.abs(wrap(s.heading-lag))>1.45)lag=s.heading;
      if(!s.reverse)lag+=Math.sin(wrap(s.heading-lag))*Math.min(1,s.speed*s.dt/wheelbase);rear.rotation.y=wrap(s.heading-lag);
    }
    cab.rotation.z=clamp(s.roll,-.03,.03)*.6;
  }
  return {group,update,setDetail,setPaint:v=>{M.paint.color.set(v);if(spec)model.setPaint(v)},length:L,height:H};
}
