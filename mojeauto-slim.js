// Odchudzanie dokładnego modelu auta (do kilku milionów trójkątów) do wersji na telefon. Wszystko dzieje się na urządzeniu, plik nigdzie nie idzie.
// Kolejność: wspólny układ → podział na koła i resztę → łączenie po materiale → upraszczanie z jednym wspólnym błędem → mniejsze obrazki → nowy plik GLB.
import * as THREE from 'three';
import {islands,wheelOf,findWheels,paintOf} from './mojeauto.js?v=152';
export const SLIM_TRIS=150000;
const rest=()=>new Promise(r=>setTimeout(r)); // oddech dla ekranu między krokami

/** Siatki w układzie auta, w metrach: [{mat,pos,nor,uv,idx}]. Długość wzdłuż z. */
function bake(scene,len){
  scene.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(scene),s=box.getSize(new THREE.Vector3()),c=box.getCenter(new THREE.Vector3()),k=len/Math.max(s.x,s.z),fit=new THREE.Matrix4();
  fit.makeRotationY(s.x>s.z?Math.PI/2:0).multiply(new THREE.Matrix4().makeScale(k,k,k)).multiply(new THREE.Matrix4().makeTranslation(-c.x,-box.min.y,-c.z));
  const out=[],v=new THREE.Vector3(),m4=new THREE.Matrix4(),n3=new THREE.Matrix3();
  scene.traverseVisible(o=>{
    if(!o.isMesh||!o.geometry.attributes.position)return;const g=o.geometry,P=g.attributes.position,n=P.count;if(!g.attributes.normal)g.computeVertexNormals();
    const N=g.attributes.normal,U=g.attributes.uv;
    for(let q=0;q<(o.isInstancedMesh?o.count:1);q++){
      m4.copy(o.matrixWorld);if(o.isInstancedMesh){const im=new THREE.Matrix4();o.getMatrixAt(q,im);m4.multiply(im)}m4.premultiply(fit);n3.getNormalMatrix(m4);const flip=m4.determinant()<0;
      const pos=new Float32Array(n*3),nor=new Float32Array(n*3),uv=U?new Float32Array(n*2):null;
      for(let i=0;i<n;i++){if(o.isSkinnedMesh)o.getVertexPosition(i,v);else v.fromBufferAttribute(P,i);v.applyMatrix4(m4).toArray(pos,i*3);v.fromBufferAttribute(N,i).applyMatrix3(n3).normalize().toArray(nor,i*3);if(uv){uv[i*2]=U.getX(i);uv[i*2+1]=U.getY(i)}}
      const all=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:n},(_,i)=>i),mats=[o.material].flat(),groups=mats.length>1&&g.groups.length?g.groups:[{start:0,count:all.length,materialIndex:0}];
      for(const r of groups){const idx=all.slice(r.start,Math.min(all.length,r.start+r.count));if(flip)for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t}if(idx.length>2&&mats[r.materialIndex||0])out.push({mat:mats[r.materialIndex||0],pos,nor,uv,idx})}
    }
  });
  return out;
}
const areaOf=m=>{let s=0;const {pos:p,idx:i}=m;for(let q=0;q<i.length;q+=3){const a=i[q]*3,b=i[q+1]*3,c=i[q+2]*3,x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];s+=Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)/2}return s};
/** Zostawia tylko używane wierzchołki. */
function compact(m){
  const n=m.pos.length/3,to=new Int32Array(n).fill(-1);let k=0;const idx=new Uint32Array(m.idx.length);for(let i=0;i<idx.length;i++){const v=m.idx[i];if(to[v]<0)to[v]=k++;idx[i]=to[v]}
  const take=(a,s)=>{if(!a)return null;const b=new Float32Array(k*s);for(let i=0;i<n;i++)if(to[i]>=0)for(let j=0;j<s;j++)b[to[i]*s+j]=a[i*s+j];return b};return {...m,pos:take(m.pos,3),nor:take(m.nor,3),uv:take(m.uv,2),idx};
}
/** Skleja identyczne wierzchołki; bez tego plik bez indeksów nie da się uprościć. */
function weld(m){
  const n=m.pos.length/3;let size=1;while(size<n*2)size*=2;const table=new Int32Array(size).fill(-1),to=new Uint32Array(n),q=(a,i,s)=>Math.round(a[i]*s);
  for(let i=0;i<n;i++){
    const key=[q(m.pos,i*3,2e4),q(m.pos,i*3+1,2e4),q(m.pos,i*3+2,2e4),q(m.nor,i*3,40),q(m.nor,i*3+1,40),q(m.nor,i*3+2,40),m.uv?q(m.uv,i*2,4096):0,m.uv?q(m.uv,i*2+1,4096):0];let h=2166136261;for(const x of key)h=Math.imul(h^x,16777619);h^=h>>>13;
    for(let s=h&(size-1);;s=(s+1)&(size-1)){const j=table[s];if(j<0){table[s]=i;to[i]=i;break}
      if(q(m.pos,j*3,2e4)===key[0]&&q(m.pos,j*3+1,2e4)===key[1]&&q(m.pos,j*3+2,2e4)===key[2]&&q(m.nor,j*3,40)===key[3]&&q(m.nor,j*3+1,40)===key[4]&&q(m.nor,j*3+2,40)===key[5]&&(!m.uv||q(m.uv,j*2,4096)===key[6]&&q(m.uv,j*2+1,4096)===key[7])){to[i]=j;break}}
  }
  return compact({...m,idx:m.idx.map(v=>to[v])});
}
function join(list){
  const n=list.reduce((s,m)=>s+m.pos.length/3,0),t=list.reduce((s,m)=>s+m.idx.length,0),uv=list.some(m=>m.uv)?new Float32Array(n*2):null,pos=new Float32Array(n*3),nor=new Float32Array(n*3),idx=new Uint32Array(t);let a=0,b=0;
  for(const m of list){pos.set(m.pos,a*3);nor.set(m.nor,a*3);if(m.uv)uv.set(m.uv,a*2);for(let i=0;i<m.idx.length;i++)idx[b+i]=m.idx[i]+a;a+=m.pos.length/3;b+=m.idx.length}return {mat:list[0].mat,pos,nor,uv,idx};
}
/** Każdy spójny kawałek osobno: pudełko w układzie auta i trójkąty. Potrzebne tylko do znalezienia kół. */
function pieces(m,S){
  const n=m.pos.length/3,same=S.generatePositionRemap(m.pos,3),id=islands(m.idx.map(v=>same[v]),n),boxes=new Map();
  for(let i=0;i<m.idx.length;i++){const v=m.idx[i],k=id[same[v]];let b=boxes.get(k);if(!b)boxes.set(k,b={id:k,min:[1e9,1e9,1e9],max:[-1e9,-1e9,-1e9]});for(let j=0;j<3;j++){const x=m.pos[v*3+j];if(x<b.min[j])b.min[j]=x;if(x>b.max[j])b.max[j]=x}}
  return {of:v=>id[same[v]],boxes};
}

/* ---------- materiały ---------- */
function smaller(t,max,keepAlpha){
  if(!t?.image)return null;const i=t.image,w=i.width||i.naturalWidth,h=i.height||i.naturalHeight;if(!w||!h)return null;const k=Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));
  try{c.getContext('2d').drawImage(i,0,0,c.width,c.height)}catch(e){return null}const o=t.clone();o.source=new THREE.Source(c);o.userData={mimeType:keepAlpha?'image/png':'image/jpeg'};o.needsUpdate=true;return o;
}
/** Zwykły materiał, który mapa narysuje szybko: przepuszczanie światła zamienione na przezroczystość, zbędne obrazki usunięte. */
function plainMaterial(m){
  const see=(m.transmission||0)>.05,glass=see||m.transparent&&m.opacity<.95,alpha=m.alphaTest>0||m.transparent,o=new THREE.MeshPhysicalMaterial({name:m.name||'',color:m.color||'#888',metalness:m.metalness??0,roughness:m.roughness??.6,side:THREE.DoubleSide,transparent:!!m.transparent||see,opacity:see?.72:m.opacity,alphaTest:m.alphaTest||0});
  if(see)o.color.multiplyScalar(.06);if(glass){o.roughness=Math.min(o.roughness,.06);o.depthWrite=false}
  if(m.emissive){o.emissive.copy(m.emissive);o.emissiveIntensity=Math.min(1,m.emissiveIntensity??1)}if(m.clearcoat>0){o.clearcoat=m.clearcoat;o.clearcoatRoughness=m.clearcoatRoughness||0}
  o.map=smaller(m.map,1024,alpha);o.normalMap=glass?null:smaller(m.normalMap,512,false);if(o.normalMap&&m.normalScale)o.normalScale.copy(m.normalScale);o.emissiveMap=smaller(m.emissiveMap,512,false);if(m.emissiveMap&&!o.emissiveMap)o.emissive.set(0);
  // bez obrazka szorstkości współczynniki 1/1 dałyby surowy metal
  if(m.metalnessMap||m.roughnessMap){const a=mean(m.roughnessMap||m.metalnessMap);if(a){o.roughness=clamp01(o.roughness*a[1]);o.metalness=clamp01(o.metalness*a[2])}}
  return {o,glass};
}
const clamp01=v=>Math.max(.03,Math.min(1,v)),mean=t=>{try{const c=document.createElement('canvas');c.width=c.height=16;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(t.image,0,0,16,16);const d=x.getImageData(0,0,16,16).data,s=[0,0,0];for(let i=0;i<d.length;i+=4)for(let j=0;j<3;j++)s[j]+=d[i+j]/65280;return s}catch(e){return null}};

/** scene: wczytany model, len: długość auta w metrach. Zwraca {buf, tris, from, wheels}. say(tekst) informuje o postępie. */
export async function slim(scene,{len=4.7,target=SLIM_TRIS,credit=null,say=()=>{}}={}){
  const {MeshoptSimplifier:S}=await import('./vendor/meshopt-1.3/meshopt_simplifier.js');await S.ready;S.useExperimentalFeatures=true;
  say('Układam części…');await rest();let list=bake(scene,len);const from=list.reduce((s,m)=>s+m.idx.length/3,0);if(!from)throw Error('W pliku nie ma bryły auta');
  // części tego samego materiału razem; materiały różniące się tylko obiektem, a nie wyglądem, też
  const key=m=>m.uuid,by=new Map();for(const m of list){const k=key(m.mat)+(m.uv&&(m.mat.map||m.mat.normalMap||m.mat.emissiveMap)?'u':'');if(!k.endsWith('u'))m.uv=null;by.get(k)?.push(m)||by.set(k,[m])}
  list=[];for(const g of by.values()){list.push(weld(join(g)));await rest()}by.clear();
  say('Szukam kół…');await rest();
  const cut=list.map(m=>pieces(m,S)),nodes=[];cut.forEach((c,i)=>{for(const b of c.boxes.values())nodes.push({id:i+':'+b.id,min:b.min,max:b.max})});
  const car={min:[1e9,1e9,1e9],max:[-1e9,-1e9,-1e9]};for(const b of nodes)for(let j=0;j<3;j++){car.min[j]=Math.min(car.min[j],b.min[j]);car.max[j]=Math.max(car.max[j],b.max[j])}
  const wheels=findWheels(nodes,car)||[],parts=[];
  list.forEach((m,i)=>{
    if(!wheels.length)return parts.push({...m,w:-1});const home=new Map();for(const b of cut[i].boxes.values())home.set(b.id,wheelOf(b,wheels));
    const lists=[[],[],[],[],[]];for(let q=0;q<m.idx.length;q+=3)lists[home.get(cut[i].of(m.idx[q]))+1].push(m.idx[q],m.idx[q+1],m.idx[q+2]);lists.forEach((l,w)=>{if(l.length)parts.push(compact({...m,idx:Uint32Array.from(l),w:w-1}))});
  });
  /* jeden wspólny błąd w metrach dla całego auta: płaskie blachy tracą dużo, małe detale mało */
  let total=parts.reduce((s,m)=>s+m.idx.length/3,0),err=.00015;const count=()=>parts.reduce((s,m)=>s+m.idx.length/3,0);
  for(let pass=0;pass<18&&total>target;pass++,err*=1.45){
    say(`Odchudzam… ${Math.round(total/1000)} tys. trójkątów`);await rest();
    for(const m of parts){if(m.idx.length<300)continue;const flags=['ErrorAbsolute','Prune'];if(pass>9)flags.push('Permissive');
      const [idx]=S.simplifyWithAttributes(m.idx,m.pos,3,m.nor,3,[.012,.012,.012],null,0,err,flags);if(idx.length<m.idx.length)Object.assign(m,compact({...m,idx}))}
    total=count();
  }
  say('Zapisuję…');await rest();
  const mats=new Map(),used=[...new Set(parts.map(m=>m.mat))];for(const m of used)mats.set(m,{...plainMaterial(m),area:0});for(const p of parts)if(p.w<0)mats.get(p.mat).area+=areaOf(p);
  const info=used.map(m=>({name:m.name,color:m.color?.toArray(),area:mats.get(m).area,glass:mats.get(m).glass}));for(const i of paintOf(info)){const o=mats.get(used[i]).o;o.userData.paint=true;if(!o.clearcoat){o.clearcoat=1;o.clearcoatRoughness=.05}}
  const root=new THREE.Group(),hubs=wheels.map((w,i)=>{const g=new THREE.Group();g.name='kolo'+i;g.position.set(...w.c);root.add(g);return g});if(credit)root.userData.credit=credit;
  for(const p of parts){if(!p.idx.length)continue;const g=new THREE.BufferGeometry(),n=p.pos.length/3;if(p.w>=0){const c=wheels[p.w].c;for(let i=0;i<n;i++)for(let j=0;j<3;j++)p.pos[i*3+j]-=c[j]}
    g.setAttribute('position',new THREE.BufferAttribute(p.pos,3));g.setAttribute('normal',new THREE.BufferAttribute(p.nor,3));if(p.uv)g.setAttribute('uv',new THREE.BufferAttribute(p.uv,2));g.setIndex(new THREE.BufferAttribute(n<65536?Uint16Array.from(p.idx):p.idx,1));(p.w<0?root:hubs[p.w]).add(new THREE.Mesh(g,mats.get(p.mat).o))}
  const {GLTFExporter}=await import('./vendor/gltf-0.159.0/exporters/GLTFExporter.js'),buf=await new GLTFExporter().parseAsync(root,{binary:true,onlyVisible:false});
  return {buf,tris:Math.round(total),from:Math.round(from),wheels:wheels.length};
}
