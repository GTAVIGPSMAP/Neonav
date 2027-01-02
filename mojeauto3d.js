// Moje auto w three.js: zdjęcie tyłu rzucone na karoserię, własny model GLB i pliki z pamięci telefonu. Dane liczy mojeauto.js.
import * as THREE from 'three';
import {makeCar,carRig,shadowTexture,glowTexture,makeBeam} from './car.js?v=152';
import {flowing,lightShow} from './swiatla.js?v=152';
import {makeRide,makeWheel,plateTexture} from './rides3d.js?v=152';
import {ownSpec,ownStore,findWheels,glbError,GLB_RAW} from './mojeauto.js?v=152';

/* ---------- zdjęcie na tylnych ścianach ---------- */
/** Dokleja do materiałów karoserii próbkowanie zdjęć: tył, bok (drugi jest odbiciem) i przód, każde tylko na powierzchniach zwróconych w jego stronę, miękko na brzegach.
    Kolor idzie przez zwykłe oświetlenie, więc nocą ciemnieje razem z autem. shots: {photo, side, nose}, każde jako canvas albo brak. */
export function wearPhoto(ride,shots){
  const t=ride.tail,tex=c=>{const x=new THREE.CanvasTexture(c);x.colorSpace=THREE.SRGBColorSpace;x.anisotropy=8;return x},all=[],use=c=>{const x=tex(c);all.push(x);return {value:x}},v4=(...a)=>({value:new THREE.Vector4(...a)}),h=t.y1-t.y0;
  const R=shots.photo&&{uTyl:use(shots.photo),uTylR:v4(-t.w,t.y0,t.w*2,h),uTylZ:v4(t.z,t.deck,0,0)},S=shots.side&&{uBok:use(shots.side),uBokR:v4(t.side.z0,t.y0,t.side.z1-t.side.z0,h),uBokX:{value:t.side.x}},N=shots.nose&&{uNos:use(shots.nose),uNosR:v4(t.w,t.y0,-t.w*2,h),uNosZ:v4(t.nose.z,t.nose.deck,0,0)};
  const U={...R,...S,...N},key=(R?'t':'')+(S?'b':'')+(N?'p':''),mats=new Set();
  // szyba ze zdjęciem jest nieprzezroczysta, więc musi zasłaniać to, co za nią
  ride.shell.traverse(o=>{if(!o.isMesh||!o.material.isMeshStandardMaterial||o.material.userData.inside)return;mats.add(o.material);if(o.material.transparent&&!o.material.map)o.material.depthWrite=true});let first=true;
  // przód i tył: ta sama zasada, dir mówi, w którą stronę patrzy ściana
  const wall=(n,dir)=>`{ vec2 q=(vFotoP.xy-${n}R.xy)/${n}R.zw;float up=smoothstep(${n}Z.y-.06,${n}Z.y+.05,vFotoP.y),b=fn.z*${dir};vec2 e=smoothstep(vec2(0.0),vec2(.02,.03),q)*smoothstep(vec2(0.0),vec2(.02,.02),1.0-q);
    float k=e.x*e.y*smoothstep(mix(.2,.06,up),mix(.42,.2,up),b)*(1.0-up*smoothstep(.3,.55,abs(fn.x)))*smoothstep(-.05,.05,(vFotoP.z-${n}Z.x)*${dir})*(1.0-fotoK);
    fotoC+=k*texture2D(${n},clamp(q,0.0,1.0)).rgb;fotoK+=k; }`;
  for(const m of mats){
    // klosz lampy kończy się tam, gdzie zdjęcie, dlatego reszta płytki jest odrzucana
    const lamp=m.emissive&&m.emissive.getHex()!==0&&!m.map;
    m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vFotoP;varying vec3 vFotoN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvFotoP=position;vFotoN=normal;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 vFotoP;varying vec3 vFotoN;float fotoK=0.0;float fotoE=0.0;vec3 fotoC=vec3(0.0);
        ${R?'uniform sampler2D uTyl;uniform vec4 uTylR;uniform vec4 uTylZ;':''}${S?'uniform sampler2D uBok;uniform vec4 uBokR;uniform float uBokX;':''}${N?'uniform sampler2D uNos;uniform vec4 uNosR;uniform vec4 uNosZ;':''}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        { vec3 fn=normalize(vFotoN)*(gl_FrontFacing?1.0:-1.0);
          #ifdef FLIP_SIDED
          fn=-fn; // szyby rysują się w dwóch przebiegach, w pierwszym strony są zamienione
          #endif
          ${R?wall('uTyl','1.0'):''}${N?wall('uNos','-1.0'):''}fotoE=fotoK;
          ${S?`{ vec2 q=(vFotoP.zy-uBokR.xy)/uBokR.zw;float k=smoothstep(.3,.6,fn.x*sign(vFotoP.x))*step(abs(vFotoP.x),uBokX)*step(0.0,q.y)*(1.0-fotoK);fotoC+=k*texture2D(uBok,clamp(q,0.0,1.0)).rgb;fotoK+=k; }`:''}
          if(fotoK>.001)fotoC/=fotoK;diffuseColor.rgb=mix(diffuseColor.rgb,fotoC,fotoK);diffuseColor.a=mix(diffuseColor.a,1.0,fotoK);${lamp&&R?'if(vFotoP.z>uTylZ.x&&vFotoP.y<uTylZ.y&&fotoE<.5)discard;':''}${lamp&&N?'if(vFotoP.z<0.0&&fotoE<.5)discard;':''} }`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.55,fotoK);')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=1.0-fotoK;')
      .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.0-.75*fotoK;\n#endif')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\n${lamp?`{ float red=smoothstep(.06,.25,fotoC.r-max(fotoC.g*.8,fotoC.b)),lum=max(fotoC.r,max(fotoC.g,fotoC.b));
          totalEmissiveRadiance*=mix(1.0,vFotoP.z>0.0?red*(.5+1.6*fotoC.r):smoothstep(.3,.6,lum)*1.2,fotoK); } // z tyłu świeci tylko czerwony klosz, nie lakier obok`:''}`)};
    m.customProgramCacheKey=()=>'foto'+key+(lamp?1:0);m.needsUpdate=true;
    if(first){first=false;m.addEventListener('dispose',()=>{for(const x of all)x.dispose()})} // tekstury zwalnia ten, kto zwalnia auto
  }
  return ride;
}

/* ---------- model z pliku ---------- */
/** Wczytuje GLB. Biblioteka jest dociągana dopiero wtedy, gdy ktoś jej potrzebuje. */
export async function readGlb(buf,raw=false){
  const bad=raw?glbError(buf,GLB_RAW):glbError(buf);if(bad)throw Error(bad);
  const {GLTFLoader}=await import('./vendor/gltf-0.159.0/loaders/GLTFLoader.js'),manager=new THREE.LoadingManager();
  // plik ma być kompletny: żadnych adresów z zewnątrz, więc model nic nie pobiera z sieci
  manager.setURLModifier(u=>/^(blob|data):/.test(u)?u:'data:,');
  const g=await new GLTFLoader(manager).parseAsync(buf,'');let tris=0;const box=new THREE.Box3().setFromObject(g.scene),size=box.getSize(new THREE.Vector3());
  g.scene.traverse(o=>{if(o.isMesh)tris+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position?.count||0)/3});
  if(!tris||!Number.isFinite(size.x+size.y+size.z)||Math.max(size.x,size.z)<=0)throw Error('W pliku nie ma bryły auta');if(tris>(raw?6e6:400000))throw Error('Model ma za dużo szczegółów dla telefonu, limit to '+(raw?'6 milionów':'400 tysięcy')+' trójkątów');
  // podpis autora: Sketchfab wpisuje go do pliku, a licencje CC wymagają, żeby go pokazać
  const x=g.asset?.extras;if(x?.author)g.scene.userData.credit={author:String(x.author).slice(0,80),title:String(x.title||'').slice(0,80),license:String(x.license||'').slice(0,80)};
  const kept=g.scene.userData.credit||g.scene.children[0]?.userData.credit;if(kept)g.scene.userData.credit=kept;
  return g.scene;
}
/** Nazwy materiałów, które w modelu są światłami. */
const LAMPS={swiatlo_tyl:'tail',swiatlo_stop:'stop',swiatlo_lewe:'left',swiatlo_prawe:'right',swiatlo_cofania:'reverse',swiatlo_przod:'head'},GLOWS={poswiata_lewa:'left',poswiata_prawa:'right'};
/** Czy ten materiał koła to felga: po nazwie, a bez niej metal, który nie jest tarczą ani oponą. */
export const isRim=m=>!/tyre|tire|guma|opon|rubber|tarcz|disc|disk|brake|calip|zacisk|bolt|nut/i.test(m.name||'')&&(/felg|rim|wheel|alu|alloy|spoke/i.test(m.name||'')||m.metalness>=.5);
/** Napis na tablicy modelu (materiał „tablica”): płytka tuż przed blachą, z tyłu i z przodu, w jej pochyleniu. */
function platesOn(body,meshes,text){
  const v=new THREE.Vector3(),pts={1:[],[-1]:[]};for(const o of meshes){const P=o.geometry.attributes.position;for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld);pts[v.z>0?1:-1].push(v.clone())}}
  const map=plateTexture(text);for(const d of [1,-1]){const q=pts[d];if(!q.length)continue;const b=new THREE.Box3().setFromPoints(q),s=b.getSize(new THREE.Vector3()),c=b.getCenter(new THREE.Vector3());
    // pochylenie z nachylenia punktów: jak bardzo z zmienia się z wysokością
    let a=0,e=0;for(const p of q){a+=(p.y-c.y)*(p.z-c.z);e+=(p.y-c.y)**2}const lean=e?Math.max(-.6,Math.min(.6,a/e)):0;
    const m=new THREE.Mesh(new THREE.PlaneGeometry(s.x*.97,s.y*Math.hypot(1,lean)*.95),new THREE.MeshStandardMaterial({map,roughness:.5,metalness:0}));m.position.set(c.x,c.y,c.z+d*(.012+s.z*.12));m.rotation.order='YXZ';m.rotation.set(d*Math.atan(lean),d>0?0:Math.PI,0);body.add(m)}
}
/** Jeden obrazek na całe auto: przezroczystość mówi, gdzie jest lakier, a jego jasność to linie drzwi i cienie. Kolor podajemy osobno, więc zmienia się bez malowania obrazka. */
function masked(m,paint){
  const tint={value:new THREE.Color(paint)};m.userData.tint=tint;m.side=THREE.FrontSide;m.transparent=false;
  m.onBeforeCompile=s=>{s.uniforms.uLakier=tint;s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 uLakier;').replace('#include <map_fragment>','vec4 lak=texture2D(map,vMapUv);diffuseColor.rgb=mix(lak.rgb,uLakier*min(lak.g*4.63,1.5),lak.a);')};
  m.customProgramCacheKey=()=>'lakier';
}
/** Auto z modelu: środek w osi, dół na ziemi, długość jak w ustawieniach. Światła to same poświaty, bo nie wiemy, gdzie model ma lampy. */
export function makeGlb(scene,{len=4.7,turn=0,paint='#8f979f',repaint=false,wheel='',rim='',plate=''}={}){
  const car=new THREE.Group(),body=new THREE.Group(),fit=new THREE.Group(),inner=scene.clone(true);car.add(body);body.add(fit);fit.add(inner);
  const coat=new Set(),drop=[];inner.traverse(o=>{if(o.isLight||o.isCamera)drop.push(o);if(o.isMesh){o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();for(const m of [o.material].flat())if(m.userData.paint){coat.add(m);if(m.userData.mask)masked(m,paint);else if(repaint){m.color.set(paint);m.map=null}}}});for(const o of drop)o.removeFromParent();
  fit.rotation.y=turn*Math.PI/2;car.updateMatrixWorld(true);let b=new THREE.Box3().setFromObject(fit),s=b.getSize(new THREE.Vector3());fit.scale.setScalar(len/Math.max(.001,s.x,s.z)); // dłuższy bok to długość, także zanim ktoś obróci model
 car.updateMatrixWorld(true);
  b=new THREE.Box3().setFromObject(fit);const c=b.getCenter(new THREE.Vector3());fit.position.set(-c.x,-b.min.y,-c.z);car.updateMatrixWorld(true);b=new THREE.Box3().setFromObject(fit);s=b.getSize(new THREE.Vector3());
  /* koła: węzły o kształcie walca przy czterech rogach; dziecko koła jedzie razem z rodzicem */
  const nodes=[],byId=new Map(),q=new THREE.Box3();inner.traverse(o=>{if(o===inner)return;q.setFromObject(o);if(q.isEmpty())return;byId.set(o.id,o);nodes.push({id:o.id,min:q.min.toArray(),max:q.max.toArray()})});
  const hubs=nodes.filter(n=>/^kolo\d/.test(byId.get(n.id).name)).map(n=>({ids:[n.id],c:byId.get(n.id).getWorldPosition(new THREE.Vector3()).toArray(),r:(n.max[1]-n.min[1])/2}));
  const found=hubs.length===4?hubs:findWheels(nodes,{min:b.min.toArray(),max:b.max.toArray()}),wheels=[];let radius=.33;
  if(found){radius=found.reduce((a,w)=>a+w.r,0)/4;for(const w of found){const steer=new THREE.Group(),spin=new THREE.Group();steer.position.set(...w.c);steer.add(spin);car.add(steer);steer.updateMatrixWorld(true);
    const own=w.ids.map(i=>byId.get(i)),tops=own.filter(o=>{for(let p=o.parent;p;p=p.parent)if(own.includes(p))return false;return true});for(const o of tops)spin.attach(o);
    if(wheel){ // nasza felga i opona w miejscu tych z modelu, ten sam promień i szerokość
      const wide=new THREE.Box3().setFromObject(spin).getSize(new THREE.Vector3()).x,k=w.c[0]>0?1:-1,n=makeWheel(wheel,w.r,Math.max(.16,Math.min(.32,wide*.92)),k,rim||undefined);spin.clear();spin.add(n.spin);if(n.still)steer.add(n.still);
    }else if(rim)spin.traverse(o=>{if(o.isMesh)for(const m of [o.material].flat())if(isRim(m)){m.color.set(rim);m.map=null}});
    wheels.push({steer,spin,front:w.c[2]<0})}}
  let named=false;inner.traverse(o=>{if(o.isMesh&&o.material.name==='tablica')named=true});
  const lamp=()=>new THREE.MeshStandardMaterial(),L={tail:lamp(),stop:lamp(),left:lamp(),right:lamp(),reverse:lamp(),head:lamp()};
  // model z nazwanymi światłami (materiał „swiatlo_stop” itd.) świeci własnymi lampami, nie tylko poświatą
  const own={};inner.traverse(o=>{if(!o.isMesh||Array.isArray(o.material))return;const k=LAMPS[o.material.name];if(k)o.material=L[k]=own[k]??=o.material});
  const glow=glowTexture(),at=new THREE.Box3();if(own.tail)inner.traverse(o=>{if(o.material===own.tail)at.expandByObject(o)});
  const flow={};for(const d of ['left','right'])if(own[d]){const q=[];inner.traverse(o=>{if(o.material===own[d])q.push(o)});flow[d]=[flowing(own[d],q)]}
  for(const n in GLOWS){const q=[];inner.traverse(o=>{if(o.isMesh&&o.material.name===n)q.push(o)});if(q.length){const m=q[0].material;for(const o of q)o.material=m;(flow[GLOWS[n]]??=[]).push(flowing(m,q,.8))}}
  const tails=[];if(own.tail)inner.traverse(o=>{if(o.material===own.tail)tails.push(o)});
  // poświata siedzi na lampach modelu, a gdy ich nie znamy, w typowym miejscu
  const known=!at.isEmpty(),x=known?at.max.x*.74:s.x*.36,y=known?(at.min.y+at.max.y)/2:Math.min(s.y*.56,1.1),z=known?at.max.z+.06:s.z/2+.05;
  const halo=(color,px,py,w,h)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:glow,color,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,toneMapped:false}));m.position.set(px,py,z);body.add(m);return m};
  const H={tail:[-x,x].map(v=>halo('#c01020',v,y,.7,.3)),stop:[-x,x].map(v=>halo('#ff2418',v,y,.95,.5)),left:[known?halo('#ff8a18',-x*.96,y-.03,1.05,.55):halo('#ff9a20',-x*1.15,y,.6,.42)],right:[known?halo('#ff8a18',x*.96,y-.03,1.05,.55):halo('#ff9a20',x*1.15,y,.6,.42)],reverse:[-.4,.4].map(v=>halo('#e8f0ff',v,y*.5,.5,.3))};
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(s.x*1.65,len*1.3),new THREE.MeshBasicMaterial({map:shadowTexture(),transparent:true,opacity:.85,depthWrite:false,fog:false,toneMapped:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.075;shadow.renderOrder=-1;car.add(shadow);
  if(plate){const q=[];inner.traverse(o=>{if(o.isMesh&&o.material.name==='tablica')q.push(o)});if(q.length)platesOn(body,q,plate)}
  const beam=makeBeam();beam.rotation.x=-Math.PI/2;beam.position.set(0,.13,-len/2-17);car.add(beam);car.traverse(o=>{o.frustumCulled=false});
  const M={paint:new THREE.MeshPhysicalMaterial({color:paint}),glass:new THREE.MeshPhysicalMaterial()},rig=carRig({car,body,M,L,H,wheels,shadow,beam,radius});
  // lakier z modelu ma nocą tyle samo odbić co nasze auta, inaczej byłby czarną plamą
  const show=lightShow(rig,{tail:own.tail,tails,H,flow,gain:2.6,strip:true}),update=s=>{show.update(s);for(const m of coat)m.envMapIntensity=M.paint.envMapIntensity};
  return {...show,update,setPaint(c){for(const m of coat)if(m.userData.mask)m.userData.tint.value.set(c);else if(repaint)m.color.set(c)},paintable:coat.size>0,length:len,height:s.y,wheels:wheels.length,plated:named};
}

/** Tylna ściana nadwozia dla zdjęcia: wymiary i punkty dopasowania. */
export function rearOf(own){const r=makeRide({...ownSpec(own),photo:true,side:true,nose:true});r.group.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat())if(m){m.map?.dispose();m.dispose()}});return r.tail}

/* ---------- pliki i budowanie ---------- */
export const store=ownStore();
export const SHOTS=['photo','side','nose'];
let cache={stamp:null,glb:null},busy=null;
export async function toCanvas(buf,type,max=0){
  const url=URL.createObjectURL(new Blob([buf],{type}));try{const i=new Image();i.src=url;await i.decode();const k=max?Math.min(1,max/Math.max(i.naturalWidth,i.naturalHeight)):1,c=document.createElement('canvas');c.width=Math.max(1,Math.round(i.naturalWidth*k));c.height=Math.max(1,Math.round(i.naturalHeight*k));c.getContext('2d',{willReadFrequently:true}).drawImage(i,0,0,c.width,c.height);return c}finally{URL.revokeObjectURL(url)}
}
/** Podmienia pliki w pamięci bez czytania z dysku (po zapisie w kreatorze). */
export const prime=(stamp,files={})=>{cache={...files,stamp}};
async function load(own){
  const next={stamp:own.stamp,glb:null};
  for(const k of SHOTS)if(own[k])try{const f=await store.get(k);if(f)next[k]=await toCanvas(f.buf,f.type)}catch(e){console.warn('[moje auto] zdjęcie',e)}
  if(own.glb)try{const f=await store.get('glb');if(f)next.glb=await readGlb(f.buf)}catch(e){console.warn('[moje auto] model',e)}
  return next;
}
/** Auto z podanych części; zepsuty model albo zdjęcie nie zatrzymują budowania. */
export function buildOwn(own,files={}){
  const {glb}=files;
  if(own.glb&&glb)try{return makeGlb(glb,{len:own.len/1000,turn:own.turn,paint:own.paint,repaint:own.repaint,wheel:own.glbWheel,rim:own.glbRim,plate:own.plate})}catch(e){console.warn('[moje auto] model',e)}
  const shots={};for(const k of SHOTS)if(own[k]&&files[k])shots[k]=files[k];
  const ride=makeRide({...ownSpec(own),photo:!!shots.photo,side:!!shots.side,nose:!!shots.nose,lamp:shots.photo?own.lamp:null});return Object.keys(shots).length?wearPhoto(ride,shots):ride;
}
/** Od razu daje auto z wymiarów; gdy zdjęcie albo model dojdą z pamięci telefonu, woła again() raz. */
export function makeOwn(own,again){
  const ready=cache.stamp===own.stamp;
  if(!ready&&(own.glb||SHOTS.some(k=>own[k]))&&busy!==own.stamp){busy=own.stamp;load(own).then(n=>{if(busy!==own.stamp)return;busy=null;cache=n;if(n.glb||SHOTS.some(k=>n[k]))again?.()})}
  return buildOwn(own,ready?cache:{});
}

/* ---------- dokładne auta z garażu ---------- */
const stock=new Map();
function fetchStock(id,again){
  const have=stock.get(id);if(have&&!(have.failed&&Date.now()-have.failed>30000))return;const q={};stock.set(id,q);
  fetch(`./assets/auta/${id}.glb?v=152`).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.arrayBuffer()}).then(b=>readGlb(b)).then(g=>{q.scene=g;again?.()}).catch(e=>{q.failed=Date.now();console.warn('[garaż] model',e)});
}
/** Kabina ciężarówki z assets/auta: przód w z=0, ziemia w y=0. Zwraca null, dopóki pliku nie ma; wtedy jedzie kabina rysowana w kodzie. */
export function cabModel(id,paint,again){
  const have=stock.get(id);if(!have?.scene){fetchStock(id,again);return null}
  const node=new THREE.Group(),inner=have.scene.clone(true),coat=[],plates=[],lamps={};node.add(inner);
  inner.traverse(o=>{if(!o.isMesh)return;const m=o.material=o.material.clone();if(m.userData.mask){masked(m,paint);coat.push(m)}if(m.name==='tablica')plates.push(o);if(LAMPS[m.name])(lamps[LAMPS[m.name]]??=[]).push(o)});
  inner.position.z=-5;node.updateMatrixWorld(true);const n=node.children.length;platesOn(node,plates,'PL 3D 40');for(const o of node.children.slice(n))o.position.z+=5;inner.position.z=0;
  return {node,lamps,coat,setPaint(c){for(const m of coat)m.userData.tint.value.set(c)}};
}
/** Auto z pliku w assets/auta. Do czasu pobrania jedzie zwykłe nadwozie, potem again() podmienia je raz. Bez sieci zostaje zwykłe. */
export function makeStock(car,{paint,wheel,rim}={},again){
  const have=stock.get(car.glb),color=paint||car.paint,W=wheel||car.wheel,C=rim||car.rim;
  if(have?.scene)try{return makeGlb(have.scene,{len:car.len,paint:color,wheel:W,rim:C,plate:'PL 3D 26'})}catch(e){console.warn('[garaż] model',e)}
  fetchStock(car.glb,again);
  return car.id==='sedan'?makeCar({paint:color}):makeRide({body:car.body||'sedan',paint:color,wheel:W,rimPaint:C});
}
