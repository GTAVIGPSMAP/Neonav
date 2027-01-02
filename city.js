// Szczegóły miasta w 3D: sklepy, kościoły, dachy, boiska, parkingi, latarnie, sygnalizacja, przystanki.
// Układ lokalny w metrach: x na wschód, z na południe, y w górę.
import {ribbon,slice,without,measure,junctions,corners,clean,curved,tapered,between} from './roadgeom.js?v=153';
import {offset as offsetOf} from './roadgeom.js?v=153';
import {laneInfo} from './lanes.js?v=153';
import {linePlan,arrowRoom,flip as flipSpec} from './pasy.js?v=153';
import {arrowShape,arrowSpots} from './arrows.js?v=153';
import {parseSign,mountSign} from './signs.js?v=153';
import {section,shifted,widths} from './highway.js?v=153';
import {fitsRoad,barrierHeight} from './widths.js?v=153';
import {forecourt,drawIsland} from './stacje.js?v=153';
import {bumpOf,bumpShape,calmNodes} from './progi.js?v=153';
import {drawDetails,kit} from './details.js?v=153';
import {drawTracks} from './tory.js?v=153';
import {BAY,bayShare} from './kursy.js?v=153';
import {cityOf,wallTone,fenceTone,screenTone,isConcrete} from './barwy.js?v=153';
import {asphaltMaterial,groundDetail,paintMaterial,signMaterial,reflectorMaterial,driveUniforms} from './surface.js?v=153';
import {elevateSteps,isBridge,isTunnel,layerOf as levelOf,heightAlong,nodeKey,LONG,RAMP} from './bridges.js?v=153';
import {CONFIG} from './config.js?v=153';
import {verifyBuilding} from './buildings/verify.js?v=153';
import {shapeRoof,eavesOf} from './rooftops.js?v=153';
import {gantryOf,exitBoard,paintBoard} from './gantry.js?v=153';
import {isTile,tileColour} from './roofcolor.js?v=153';
import {pitchedRoof,inset} from './roofs.js?v=153';
import {materialUniforms,loadMaterials,MAT} from './materials.js?v=153';
import {STYLES,SHOP_LAYER,TILE_LAYER,FELT_LAYER,CHURCH_LAYER,CHURCH_BRICK,LAMPS,layerOf,sections,facadeMesh,facadeMaterial,HAZE,GROW} from './facade.js?v=153';
import {osmBuildings} from './buildings/providers/osm.js?v=153';
import * as THREE from 'three';
import {placeSignals,roundaboutEntries,roundaboutSvg,stationSpot,pushOff} from './roadside.js?v=153';
import {splitMesh} from './sectors.js?v=153';
import {thin,guessShape} from './realtrees.js?v=153';
import {makeTrees,treeHint,leafAtlas} from './trees.js?v=153';
import {plant} from './woods.js?v=153';
import {makeSun,sunUniforms,groundShade,sunVector,sunPower} from './sun.js?v=153';
import {LIGHT} from './atmosphere.js?v=153';
import {createClock} from './clock.js?v=153';
import {districtSteps} from './districts.js?v=153';
import * as lm from './landmarks.js?v=153';
import {wallColourOf} from './wallcolors.js?v=153';
import {churchPlan,isChurch,inscribed} from './church.js?v=153';
import {brandOf,isShop} from './brands.js?v=153';
import {makeCars} from './traffic.js?v=153';
import {placeChargers,drawCharger} from './ladowarki.js?v=153';
import {SIECI,placeLocker,drawLocker} from './paczkomaty.js?v=153';
import {stalls,trapezoids,busyShare,corners as corners_} from './parkingi.js?v=153';

const D=Math.PI/180,R=6378137;
const hash=(x,y)=>{const v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v)};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/** Jeden nietypowy obiekt nie może zabrać całego miasta. */
const safe=(f,...a)=>{try{return f(...a)}catch(e){console.warn('[miasto] pominięty obiekt',f.name,e.message)}};
/** Prostokąt opisany na budynku, z osią u. */
const boxOf=o=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[o.c[0]+o.u[0]*a*o.len/2-o.u[1]*b*o.wid/2,o.c[1]+o.u[1]*a*o.len/2+o.u[0]*b*o.wid/2]);
export {brandOf};
export const overpassQuery=(lng,lat,r=700)=>{
  const a=`(around:${r},${lat},${lng})`;
  return `[out:json][timeout:25];(nwr${a}[amenity~"^(place_of_worship|parking|fuel|pharmacy|hospital|clinic)$"];nwr${a}[building~"^(church|chapel|hospital)$"];way${a}[leisure=pitch];node${a}[highway~"^(traffic_signals|bus_stop|street_lamp)$"];node${a}[natural=tree];node${a}[traffic_sign];node${a}[highway~"^(stop|give_way)$"];way${a}[natural=tree_row];node${a}[highway=crossing];node${a}[traffic_calming];way${a}[barrier~"^(guard_rail|fence|kerb|hedge|wall|retaining_wall|noise_barrier)$"];);out geom 1500;(nwr${a}[shop];nwr${a}[amenity~"^(restaurant|fast_food|cafe|bar|pub|bank|post_office|cinema|theatre|car_wash|ice_cream|car_rental)$"];nwr${a}[office][name];nwr${a}[craft][name];nwr${a}[tourism=hotel][name];nwr${a}[leisure=fitness_centre][name];);out geom 900;way(around:600,${lat},${lng})[highway~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|unclassified|residential|living_street|service|track|footway|pedestrian|cycleway|path)$"];out geom 5000;(way(around:600,${lat},${lng})[building];relation(around:600,${lat},${lng})[building];);out geom 5000;(way${a}[landuse~"^(retail|commercial|industrial)$"];);out geom 300;(way${a}[amenity=parking_space];way${a}["area:highway"];);out geom 700;way(around:600,${lat},${lng})[railway~"^(rail|light_rail|tram)$"][bridge];out geom 200;`;
};

/* ---------- zbieranie trójkątów z cieniowaniem w kolorach wierzchołków ---------- */
const SUN=new THREE.Vector3(-.45,.75,.48).normalize();
class Mesher{
  constructor(shade){this.dy=0;this.p=[];this.c=[];this.shade=shade;this.col=new THREE.Color()}
  tri(a,b,c,color){
    let k=1;
    if(this.shade){
      const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;
      k=.66+.4*Math.abs((n[0]*SUN.x+n[1]*SUN.y+n[2]*SUN.z)/l);
      if(Math.abs(n[1]/l)<.5)k=.62+.42*Math.max(0,(n[0]*SUN.x+n[2]*SUN.z)/l+.35);
    }
    this.col.set(color);
    for(const q of [a,b,c]){this.p.push(q[0],q[1]+this.dy,q[2]);this.c.push(this.col.r*k,this.col.g*k,this.col.b*k)}
  }
  quad(a,b,c,d,color){this.tri(a,b,c,color);this.tri(a,c,d,color)}
  // graniastosłup z podstawy [[x,z],...]
  prism(ring,y0,y1,color,top=color){
    const pts=orient(ring);
    for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];this.quad([a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]],color)}
    if(top===null)return;
    for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(pts.map(q=>new THREE.Vector2(q[0],q[1])),[]))
      this.tri([pts[i][0],y1,pts[i][1]],[pts[k][0],y1,pts[k][1]],[pts[j][0],y1,pts[j][1]],top);
  }
  // prostopadłościan obrócony: środek, osie jednostkowe u, długość wzdłuż u, szerokość w poprzek
  box(x,z,u,len,wid,y0,y1,color){
    const v=[-u[1],u[0]],h=len/2,w=wid/2;
    this.prism([[-h,-w],[h,-w],[h,w],[-h,w]].map(([s,t])=>[x+u[0]*s+v[0]*t,z+u[1]*s+v[1]*t]),y0,y1,color);
  }
  mesh(opts={}){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
    const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false,toneMapped:false,...opts}));
    m.frustumCulled=false;return m;
  }
}

// jezdnia: każdy wierzchołek zna metry od lewej krawędzi, szerokość pasa i metry wzdłuż drogi (koleiny, łączenia pasów, łaty)
class RoadMesher extends Mesher{
  constructor(){super(false);this.r=[]}
  tri(a,b,c,color){super.tri(a,b,c,color);this.r.push(0,0,0,0,0,0,0,0,0)}
  lanes(w0,w1,lane,s0,s1,a=0,b=0){const n=this.r.length;[a,s0,b,s1,b+w1,s1,a,s0,b+w1,s1,a+w0,s0].forEach((v,i)=>{this.r[n-18+(i>>1)*3+(i&1?2:0)]=v});for(let i=n-17;i<n;i+=3)this.r[i]=lane}
  mesh(o){const m=super.mesh(o);m.geometry.setAttribute('road',new THREE.Float32BufferAttribute(this.r,3));return m}
}
/** Kierunek układania kostki: drugi co do długości bok trójkąta (najdłuższy to przekątna pasa). */
function paved(mesh){
  const p=mesh.geometry.attributes.position.array,d=new Float32Array(p.length/3*2);
  for(let i=0,o=0;i<p.length;i+=9,o+=6){const e=[[3,0],[6,3],[0,6]].map(([a,b])=>{const x=p[i+a]-p[i+b],z=p[i+a+2]-p[i+b+2];return [x*x+z*z,x,z]}).sort((a,b)=>b[0]-a[0])[1],s=e[1]<0||e[1]===0&&e[2]<0?-1:1;for(let k=0;k<6;k+=2){d[o+k]=e[1]*s;d[o+k+1]=e[2]*s}}
  mesh.geometry.setAttribute('along',new THREE.BufferAttribute(d,2));mesh.material.userData.pave=true;return mesh;
}
/* ---------- geometria obrysów ---------- */
const area=p=>{let s=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];s+=a[0]*b[1]-b[0]*a[1]}return s/2};
const orient=p=>area(p)<0?p.slice().reverse():p;
const centroid=p=>[p.reduce((s,v)=>s+v[0],0)/p.length,p.reduce((s,v)=>s+v[1],0)/p.length];
export const inside=(x,y,r)=>{let n=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if((r[i][1]>y)!==(r[j][1]>y)&&x<(r[j][0]-r[i][0])*(y-r[i][1])/(r[j][1]-r[i][1])+r[i][0])n=!n;return n};
// najmniejszy prostokąt wokół obrysu, u = dłuższa oś
function obb(p){
  let best=null;
  for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.5)continue;
    let u=[(b[0]-a[0])/l,(b[1]-a[1])/l],s0=1e9,s1=-1e9,t0=1e9,t1=-1e9;
    for(const q of p){const s=q[0]*u[0]+q[1]*u[1],t=-q[0]*u[1]+q[1]*u[0];s0=Math.min(s0,s);s1=Math.max(s1,s);t0=Math.min(t0,t);t1=Math.max(t1,t)}
    let len=s1-s0,wid=t1-t0;const size=len*wid;
    if(best&&size>=best.size)continue;
    const sm=(s0+s1)/2,tm=(t0+t1)/2,c=[u[0]*sm-u[1]*tm,u[1]*sm+u[0]*tm];
    if(wid>len){u=[-u[1],u[0]];[len,wid]=[wid,len]}
    best={c,u,len,wid,size};
  }
  return best;
}
/** Część obrysu po stronie n od punktu m. */
const clipOut=(p,m,n)=>{const f=q=>(q[0]-m[0])*n[0]+(q[1]-m[1])*n[1],o=[];p.forEach((q,i)=>{const r=p[(i+1)%p.length],a=f(q),b=f(r);if(a>=0)o.push(q);if(a>=0!==b>=0){const t=a/(a-b);o.push([q[0]+(r[0]-q[0])*t,q[1]+(r[1]-q[1])*t])}});return o};
const grow=(p,d)=>{const c=centroid(p);return p.map(q=>{const dx=q[0]-c[0],dz=q[1]-c[1],l=Math.hypot(dx,dz)||1;return [q[0]+dx/l*d,q[1]+dz/l*d]})};
function edges(p){
  const q=orient(p),out=[];
  for(let i=0;i<q.length;i++){
    const a=q[i],b=q[(i+1)%q.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<1.5)continue;
    let n=[(b[1]-a[1])/l,-(b[0]-a[0])/l];
    if(inside((a[0]+b[0])/2+n[0]*.3,(a[1]+b[1])/2+n[1]*.3,q))n=[-n[0],-n[1]];
    out.push({a,b,l,n,m:[(a[0]+b[0])/2,(a[1]+b[1])/2]});
  }
  return out;
}
const segDist=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1),0,1),q=[a[0]+dx*t,a[1]+dz*t];return {d:Math.hypot(p[0]-q[0],p[1]-q[1]),q,u:[dx/(Math.hypot(dx,dz)||1),dz/(Math.hypot(dx,dz)||1)]}};

/* ---------- napisy ---------- */
const texCache=new Map();let texAge=0;
// napisy z okolic, które zostały za nami, nie mogą zapełniać pamięci telefonu
const touch=t=>{t.userData.age=texAge;return t};
function dropOldTextures(){for(const [k,t] of texCache)if((t.userData.age??texAge)<texAge-2){t.dispose();texCache.delete(k)}}
/** Tablica kierunkowa nad drogą; ten sam opis = ta sama tekstura. */
function boardTex(w,h,rows,o){
  const key='tablica'+JSON.stringify([w,h,rows,o]);if(texCache.has(key))return touch(texCache.get(key));
  const c=document.createElement('canvas'),k=Math.min(1,1024/(w*110));c.width=Math.round(w*110*k);c.height=Math.round(h*110*k);paintBoard(c.getContext('2d'),c.width,c.height,rows,o);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.userData.board=true;texCache.set(key,t);return touch(t);
}
const steelTex=c=>{const key='stal'+c;if(texCache.has(key))return touch(texCache.get(key));const e=document.createElement('canvas');e.width=e.height=4;const x=e.getContext('2d');x.fillStyle=c;x.fillRect(0,0,4,4);const t=new THREE.CanvasTexture(e);t.colorSpace=THREE.SRGBColorSpace;t.userData.board=true;texCache.set(key,t);return touch(t)};
function textTex(text,bg,fg,line=''){
  const key=text+bg+fg+line;if(texCache.has(key))return touch(texCache.get(key));
  const c=document.createElement('canvas');c.width=256;c.height=64;const x=c.getContext('2d');x.scale(.5,.5);
  x.fillStyle=bg;x.fillRect(0,0,512,128);if(line){x.fillStyle=line;x.fillRect(0,114,512,14)}x.fillStyle=fg;x.textAlign='center';x.textBaseline='middle';
  let size=92;do{x.font=`900 ${size}px -apple-system,Arial,sans-serif`;size-=4}while(x.measureText(text).width>470&&size>20);
  x.fillText(text,256,line?62:69);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;texCache.set(key,touch(t));return t;
}
function c12Tex(){
  if(texCache.has('c12'))return texCache.get('c12');
  const c=document.createElement('canvas');c.width=c.height=256;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;texCache.set('c12',t);
  const img=new Image();img.onload=()=>{c.getContext('2d').drawImage(img,0,0,256,256);t.needsUpdate=true};
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(roundaboutSvg());
  return t;
}
function canvasSign(key,draw){
  if(texCache.has(key))return touch(texCache.get(key));
  const c=document.createElement('canvas');c.width=c.height=128;draw(c.getContext('2d'));
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;texCache.set(key,t);return t;
}
const limitTex=v=>canvasSign('v'+v,x=>{x.fillStyle='#c8141e';x.beginPath();x.arc(64,64,62,0,7);x.fill();x.fillStyle='#fff';x.beginPath();x.arc(64,64,48,0,7);x.fill();x.fillStyle='#111';x.font='900 56px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(v,64,68)});
const crossingTex=()=>canvasSign('d6',x=>{x.fillStyle='#1553b7';x.fillRect(2,2,124,124);x.fillStyle='#fff';x.beginPath();x.moveTo(64,14);x.lineTo(116,108);x.lineTo(12,108);x.fill();
  x.strokeStyle='#111';x.lineWidth=8;x.lineCap='round';x.beginPath();x.moveTo(66,54);x.lineTo(60,78);x.lineTo(48,96);x.moveTo(60,78);x.lineTo(78,96);x.moveTo(50,70);x.lineTo(76,68);x.stroke();x.fillStyle='#111';x.beginPath();x.arc(68,44,8,0,7);x.fill()});
const onSign=(key,draw)=>()=>canvasSign(key,draw),poly=(x,p,c)=>{x.fillStyle=c;x.beginPath();p.forEach(q=>x.lineTo(...q));x.closePath();x.fill()};
const eight=r=>Array.from({length:8},(_,i)=>[64+Math.cos(Math.PI/8+i*Math.PI/4)*r,64+Math.sin(Math.PI/8+i*Math.PI/4)*r]);
const stopTex=onSign('b20',x=>{poly(x,eight(66),'#fff');poly(x,eight(61),'#c8141e');x.fillStyle='#fff';x.font='900 40px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText('STOP',64,67,104)});
const yieldTex=onSign('a7',x=>{poly(x,[[2,8],[126,8],[64,118]],'#c8141e');poly(x,[[26,22],[102,22],[64,90]],'#ffd42a')});
const priorityTex=onSign('d1',x=>{poly(x,[[64,0],[128,64],[64,128],[0,64]],'#fff');poly(x,[[64,24],[104,64],[64,104],[24,64]],'#ffc61a')});
const noentryTex=onSign('b2',x=>{x.fillStyle='#c8141e';x.beginPath();x.arc(64,64,62,0,7);x.fill();x.fillStyle='#fff';x.fillRect(22,52,84,24)});
const onewayTex=onSign('d3',x=>{x.fillStyle='#1553b7';x.fillRect(2,2,124,124);x.fillStyle='#fff';x.fillRect(56,46,16,66);poly(x,[[64,12],[96,54],[32,54]],'#fff')});
const backTex=()=>canvasSign('back',x=>{x.fillStyle='#7d828a';x.beginPath();x.arc(64,64,60,0,7);x.fill()});
// tablica na ścianie: n = kierunek na zewnątrz, napis czytelny od strony patrzącego
function sign(group,x,y,z,n,w,h,tex){
  const r=[n[1],-n[0]],hw=w/2,pts=[[x-r[0]*hw,y-h/2,z-r[1]*hw],[x+r[0]*hw,y-h/2,z+r[1]*hw],[x+r[0]*hw,y+h/2,z+r[1]*hw],[x-r[0]*hw,y+h/2,z-r[1]*hw]];
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pts.flat(),3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));g.setIndex([0,1,2,0,2,3]);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:tex,side:THREE.FrontSide,alphaTest:.5,fog:false,toneMapped:false}));
  m.frustumCulled=false;m.userData.sign=true;group.add(m);
}
/** Wszystkie szyldy w jednej teksturze i jednej siatce: jedno wywołanie rysowania zamiast stu. */
function packSigns(group){
  const list=group.children.filter(m=>m.userData.sign);if(list.length<2)return null;
  const uniq=[...new Set(list.map(m=>m.material.map))],COLS=4,CW=256,CH=64,rows=Math.ceil(uniq.length/COLS);let H=64;while(H<rows*CH)H*=2;
  const c=document.createElement('canvas');c.width=COLS*CW;c.height=H;const x=c.getContext('2d'),slot=new Map();
  uniq.forEach((t,i)=>{const col=i%COLS,row=i/COLS|0;x.drawImage(t.image,col*CW,row*CH,CW,CH);slot.set(t,[col*CW,row*CH])});
  const pos=[],uv=[];
  for(const m of list){const [sx,sy]=slot.get(m.material.map),p=m.geometry.attributes.position,q=m.geometry.attributes.uv;for(const i of [0,1,2,0,2,3]){pos.push(p.getX(i),p.getY(i),p.getZ(i));uv.push((sx+1+q.getX(i)*(CW-2))/c.width,1-(sy+1+(1-q.getY(i))*(CH-2))/H)}group.remove(m);m.geometry.dispose();m.material.dispose()}
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map,side:THREE.FrontSide,fog:false,toneMapped:false}));mesh.frustumCulled=false;group.add(mesh);return map;
}

/* ---------- rodzaj budynku (wygląd elewacji: facade.js) ---------- */
/** „red” w opisie budynku to czerwień cegły albo tynku, nie farba z palety. */
const calm=c=>{const q={},S=THREE.SRGBColorSpace;c.getHSL(q,S);const red=q.h<.06||q.h>.94;if(q.s>(red?.35:.6))c.setHSL(q.h,.45,Math.min(q.l,red?.42:.6),S);return c};
const FOODBIG=/^(supermarket|convenience|doityourself|furniture|electronics|department_store|sports|variety_store|chemist|wholesale|pet)$/;
export function styleOf(h){
  const t=h.type||'',o=h.o;
  if(h.look)return h.look.style;
  if(h.market)return 'market';
  const use=(h.tags?.leisure||'')+' '+(h.tags?.amenity||'');
  if(/^(sports_centre|sports_hall|stadium|swimming_pool|riding_hall|ice_rink)$/.test(t)||/sports_centre|swimming_pool|water_park|ice_rink|sports_hall/.test(use))return h.a<45?'garaz':'sport';
  if(h.hood!=='kamienica'&&!h.brick&&h.a>=120&&(/^(school|kindergarten|college|university|office|public|civic|government|fire_station|train_station)$/.test(t)||/school|kindergarten|college|university|townhall|library|police|fire_station|community_centre/.test(use)))return 'publiczny';
  if(/^(hospital|clinic)$/.test(t)&&h.a>=120)return 'szpital';
  if(/^(retail|kiosk|supermarket)$/.test(t)&&!h.livery&&h.a>=45&&h.a<1600&&h.h<=8)return 'pawilon';
  if(h.hood&&!h.livery&&(!h.trade||h.hood==='kamienica'))return h.hood;
  if(h.trade&&h.a>=45&&h.h<=11.5&&!/^(house|detached|semidetached_house|apartments|residential|terrace)$/.test(t))return 'hala'; // teren handlowy albo przemysłowy: płaskie pawilony, nie domki
  if(/industrial|warehouse|retail|commercial|supermarket|hangar|manufacture/.test(t))return 'hala';
  if(/garage|garages|shed|hut|roof|carport/.test(t)||h.a<45||h.h<3.2)return 'garaz';
  if(h.mode?h.mode==='verified_high':h.h>11.5)return 'blok'; // wzór bloku tylko dla potwierdzonych wysokich
  if(/^(house|detached|semidetached_house|bungalow|farm)$/.test(t))return h.brick?'cegla':'domek';
  if(/^(apartments|dormitory)$/.test(t)&&h.a>=250&&!h.brick)return h.mode==='verified_low'?'kamienica':'blok';
  if(h.a>1400)return 'hala';
  // familok: niski dom wielorodzinny, zwykle podłużny i ceglany
  if(h.brick)return 'cegla';
  if(t==='terrace')return 'familok';
  // bez opisu w danych: familok to długi, wąski dom wielorodzinny, reszta małych to domy jednorodzinne
  if(h.a>=200&&h.a<=900&&o&&o.len/o.wid>=1.8&&o.wid>=8&&o.wid<=15)return 'familok';
  if(h.a<300)return 'domek';
  return 'kamienica';
}

/* ---------- jezdnie i chodniki z danych o drogach ---------- */
// szerokość i pasy: z tagu lanes, a gdy go brak, z rodzaju drogi
export function roadSpec(t,strict=CONFIG.strictRealData){
  const hw=t.highway||'',base=hw.replace('_link',''),link=hw.endsWith('_link');
  const real=parseFloat(t.width);
  if(/^(footway|pedestrian|cycleway|path)$/.test(hw))return {walk:true,w:real>=1&&real<=12?real:hw==='pedestrian'?4:hw==='cycleway'?2.2:1.8};
  const oneway=/^(yes|1|-1|true)$/.test(t.oneway)||t.junction==='roundabout'||base==='motorway';
  const main=/^(motorway|trunk|primary|secondary|tertiary)$/.test(base);
  const tagged=parseInt(t.lanes,10);
  let lanes,w;
  if(main){lanes=clamp(tagged||(link?1:oneway&&/motorway|trunk/.test(base)?2:oneway?1:2),1,6);w=lanes===1?4.2:lanes*(/motorway|trunk/.test(base)?3.6:base==='tertiary'?3.05:3.3)}
  else if(hw==='service'){lanes=1;w=3.4}
  else if(hw==='track'){lanes=1;w=2.8}
  else{lanes=oneway?1:2;w=hw==='living_street'?4.6:oneway?3.8:5.4} // osiedlowe: wąskie, bez linii
  // zmierzona szerokość jezdni: na osiedlowej liczy się też wąska (dwa kierunki na 3 m), na głównej musi pasować do liczby pasów
  if(fitsRoad(real,{main,lanes,tagged}))w=real;
  const side=s=>{
    const v=t['sidewalk:'+s]||t['sidewalk:both'];
    if(v)return v!=='no'&&v!=='separate';
    if(t.sidewalk)return t.sidewalk==='both'||t.sidewalk===s||t.sidewalk==='yes';
    return !strict&&!link&&/^(primary|secondary|tertiary|residential|unclassified)$/.test(hw); // bez tagu nie wiemy, czy chodnik istnieje
  };
  return {w,lanes,oneway,main,left:side('left'),right:side('right'),service:/service|track/.test(hw)};
}
function strip(mesh,a,b,off,width,y,color,extend=0){
  const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);if(l<.05)return;
  const u=[dx/l,dz/l],r=[-u[1],u[0]],P=(s,t)=>[a[0]+u[0]*s+r[0]*t,y,a[1]+u[1]*s+r[1]*t];
  mesh.quad(P(-extend,off-width/2),P(l+extend,off-width/2),P(l+extend,off+width/2),P(-extend,off+width/2),color);
}
function disc(mesh,p,r,y,color){
  for(let i=0;i<20;i++){const a=i/20*Math.PI*2,b=(i+1)/20*Math.PI*2;mesh.tri([p[0],y,p[1]],[p[0]+Math.cos(a)*r,y,p[1]+Math.sin(a)*r],[p[0]+Math.cos(b)*r,y,p[1]+Math.sin(b)*r],color)}
}
// przerywana (dash>0) albo ciągła linia wzdłuż łamanej; spans = odcinki poza skrzyżowaniami
const PAINT='#d9d7cf',RAISE=.135; // RAISE: o ile metrów chodnik jest nad gruntem; krawężnik wystaje ok. 9 cm nad jezdnię
function band(mesh,pts,off,width,y,color){for(const [a,b,c,d] of ribbon(pts,off,width))mesh.quad([a[0],y,a[1]],[b[0],y,b[1]],[c[0],y,c[1]],[d[0],y,d[1]],color)}

/* ---------- budowanie sceny ---------- */
const run=g=>{let r;while(!(r=g.next()).done);return r.value};
export const buildCity=args=>run(citySteps(args));
/** Buduje po kawałku (kilka ms na klatkę), żeby jazda się nie zacinała. */
export async function buildCityAsync(args,pause,budget=6){
  const g=citySteps(args),limit=typeof budget==='function'?budget:()=>budget;let start=performance.now(),r,work=0;
  while(!(r=g.next()).done)if(performance.now()-start>limit()){work+=performance.now()-start;await pause();start=performance.now()}
  r.value.buildMs=Math.round(work+performance.now()-start);return r.value;
}
function* citySteps({origin,elements,buildings=[],roads,land=[],prepared=null,strict=CONFIG.strictRealData,look:wanted={}}){
  const look={roofs:true,chimneys:true,facades:true,ao:true,bridgeDetail:true,signs:true,asphalt:true,retro:true,noise:true,trees:true,...wanted}; // braki = pełny wygląd; zestawy FREE i PRO są w features.js
  let step=0;texAge++;
  const audit={colours:{photo:0,roofTag:0,wallTag:0,brand:0,signs:0},heights:{osm:0,overture:0,geoportal:0,lidar:0,mapbox:0},fallback:0,capped:0,modes:{verified_high:0,verified_low:0,unverified_flat:0},lamps:{data:0,guess:0},signs:{data:0,skipped:0},parkings:0,spaces:0,lanesTagged:0,lanesDefault:0,bridges:{found:0,drawn:0,rail:0},onRoad:{buildings:0,other:0},under:{buildings:0,lamps:0,trees:0}},things=[];
  const kx=Math.cos(origin[1]*D)*D*R,ky=D*R;
  const XZ=(lng,lat)=>[(lng-origin[0])*kx,-(lat-origin[1])*ky];
  const ringOf=r=>{const p=r.map(q=>XZ(q[0],q[1]));if(p.length>1&&Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<.1)p.pop();return p};
  const osmRing=e=>e.geometry&&e.geometry.length>3?ringOf(e.geometry.map(q=>[q.lon,q.lat])):null;
  const LOD=CONFIG.lod,cells=new Map();
  // detale trzymamy w kawałkach, żeby pokazywać tylko te w pobliżu auta
  const place=cityOf(origin),CONCRETE='#8b8b89';
  const detail=(x,z)=>{const k=Math.floor(x/LOD.cell)+':'+Math.floor(z/LOD.cell);if(!cells.has(k))cells.set(k,{m:new Mesher(true),c:[(Math.floor(x/LOD.cell)+.5)*LOD.cell,(Math.floor(z/LOD.cell)+.5)*LOD.cell]});return cells.get(k).m};
  // Stałe miejsce w świecie: przy każdej przebudowie ten sam dom i drzewo losuje te same cechy, więc nic nie zmienia koloru w czasie jazdy.
  const base=[Math.round(origin[0]/.05)*.05,Math.round(origin[1]/.05)*.05],anchor=XZ(...base),KA=Math.cos(base[1]*D)*D*R,W=(x,z)=>[(origin[0]+x/kx-base[0])*KA,-(origin[1]-z/ky-base[1])*ky], // stała skala: po podmianie okolicy te same okna świecą, a drzewa mają ten sam kolor
    spot=(x,z,g=1)=>{const w=W(x,z);return hash(Math.round(w[0]/g),Math.round(w[1]/g))};
  const group=new THREE.Group(),solid=new Mesher(true),glow=new Mesher(false),exclude=[],parked=[];

  // relacje (np. duży szpital lub kościół) zamieniamy na obrysy z części zewnętrznych
  const list=[];
  for(const e of elements){
    if(e.type!=='relation'){list.push(e);continue}
    const parts=(e.members||[]).filter(m=>m.role!=='inner'&&m.geometry?.length>1).map(m=>m.geometry.slice());
    const same=(a,b)=>Math.abs(a.lat-b.lat)<1e-7&&Math.abs(a.lon-b.lon)<1e-7;
    while(parts.length){
      const ring=parts.shift();
      for(let joined=true;joined&&!same(ring[0],ring.at(-1));){
        joined=false;
        for(let i=0;i<parts.length;i++){
          const p=parts[i];if(same(p.at(-1),ring.at(-1)))p.reverse();
          if(same(p[0],ring.at(-1))){ring.push(...p.slice(1));parts.splice(i,1);joined=true;break}
        }
      }
      list.push({type:'way',tags:e.tags,geometry:ring});
    }
  }
  // budynki z jednego źródła (OpenStreetMap), żeby nic się nie nakładało;
  // dane z mapy służą tylko wtedy, gdy OSM nie odpowiada
  const colour=v=>/^(#[0-9a-f]{6}|#[0-9a-f]{3}|white|grey|gray|beige|yellow|orange|red|brown|green|blue|black|pink)$/i.test(v||'')?v.toLowerCase():null;
  // prepared = gotowa lista z buildings/index.js; bez niej OSM, a potem kafle mapy
  const osmOnly=prepared?null:osmBuildings(elements),raw=[];
  for(const b of prepared?.buildings||osmOnly){if(++step%150===0)yield;const p=ringOf(b.ring);if(p.length>=3)raw.push({p,t:b.tags,h:b.h,type:b.kind,levels:b.levels,measured:b.measured,src:b.src,hsrc:b.hsrc,ref:b.ref||b.id,roof:b.roof,lod:b.lod})}
  const complete=prepared?prepared.complete:raw.length>0;
  if(!prepared&&!complete)for(const f of buildings){
    const g=f.geometry,rings=g.type==='Polygon'?[g.coordinates[0]]:g.type==='MultiPolygon'?g.coordinates.map(p=>p[0]):[];
    for(const r of rings){const p=ringOf(r);if(p.length>=3)raw.push({p,t:{},h:+f.properties.height||0,type:f.properties.type,src:'mapbox'})}
  }
  const houses=[];
  for(const x of raw.map(x=>({...x,c:centroid(x.p),a:Math.abs(area(x.p))})).sort((a,b)=>b.a-a.a)){
    if(++step%40===0)yield;
    // obrys leżący w większym budynku to duplikat
    if(Math.hypot(...x.c)>600||x.a<8||houses.some(h=>Math.abs(h.c[0]-x.c[0])<80&&Math.abs(h.c[1]-x.c[1])<80&&inside(x.c[0],x.c[1],h.p)))continue;
    const t=x.t,type=t.building&&t.building!=='yes'?t.building:x.type||'',q=verifyBuilding({tags:t,h:x.h,levels:x.levels,measured:x.measured,src:x.src||'osm',hsrc:x.hsrc,type,area:x.a});
    houses.push({mode:q.mode,known:!q.usedFallback,windows:q.windows,reason:q.reason,capped:q.usedFallback&&q.source!=='brak',src:x.src||'osm',hsrc:q.source==='brak'?'':q.source,ref:x.ref,p:x.p,c:x.c,a:x.a,h:q.h,lod:x.lod,levels:q.levels,measured:!!x.measured,type,o:obb(x.p),tags:t,brick:t['building:material']==='brick',colour:colour(t['building:colour']),roofColour:colour(t['roof:colour'])?'#'+calm(new THREE.Color(colour(t['roof:colour']))).getHexString():x.roof||null});
    if(colour(t['roof:colour']))audit.colours.roofTag++;else if(x.roof)audit.colours.photo++;if(colour(t['building:colour']))audit.colours.wallTag++;
  }
  const known=lm.near(origin),M=q=>lm.local([origin[0]+q[0]/kx,origin[1]-q[1]/ky]),at=q=>XZ(...lm.toLL(q)); // miejsca opisane przez kierowcę
  if(known)for(const h of houses){const w=lm.lookFor(M(h.c),h.p.map(M),h.h,h.a,h.ref);if(!w)continue;h.look=w;h.colour=w.wall;if(w.accent)h.accent=w.accent;if(w.roof)h.roofColour=w.roof;h.brick=false;if(w.levels)h.levels=w.levels;if(h.windows===false)h.windows=true}
  for(const h of houses)if(!h.colour&&!h.look){const c=wallColourOf(h.ref);if(c){h.colour=c;h.photoWall=true;audit.colours.street=(audit.colours.street||0)+1}} // kolor ze zdjęć ulicznych
  if(look.facades)for(const [h,d] of yield* districtSteps(houses.map(h=>Object.assign(h,{ok:h.mode!=='unverified_flat'&&!h.look})),q=>[origin[0]+q[0]/kx,origin[1]-q[1]/ky])){h.hood=d.style;if(d.wall&&!h.colour)h.colour=d.wall;if(d.accent)h.accent=d.accent;if(d.style==='cegla'&&!h.colour)h.brick=true;if(h.windows===false&&h.h<=30)h.windows=true}
  yield;
  const skyline=new Mesher(false);
  for(const b of prepared?.far||[]){if(++step%40===0)yield;const p=ringOf(b.ring),q=verifyBuilding({...b,type:b.kind,area:p.length>=3?Math.abs(area(p)):0});if(p.length>=3&&q.mode==='verified_high')skyline.prism(p,0,q.h,'#ffffff')}
  const segs=[];
  for(const f of roads){
    const g=f.geometry,cls=f.properties.class;
    if(f.properties.structure==='tunnel'||!/^(primary|secondary|tertiary|street|street_limited|service|track)$/.test(cls))continue;
    for(const l of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[])
      for(let i=1;i<l.length;i++){const a=XZ(...l[i-1]),b=XZ(...l[i]);if(Math.min(Math.hypot(...a),Math.hypot(...b))<420)segs.push({a,b,cls,bridge:f.properties.structure==='bridge',oneway:String(f.properties.oneway)==='true'})}
  }
  let segGrid=null; // kratki 60 m: najbliższa droga prawie zawsze leży w sąsiedniej
  const nearRoad=p=>{
    if(!segGrid||segGrid.n!==segs.length){segGrid={n:segs.length,m:new Map()};for(const s of segs){const x0=Math.floor(Math.min(s.a[0],s.b[0])/60),x1=Math.floor(Math.max(s.a[0],s.b[0])/60),z0=Math.floor(Math.min(s.a[1],s.b[1])/60),z1=Math.floor(Math.max(s.a[1],s.b[1])/60);for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){const k=x*4096+z,l=segGrid.m.get(k);l?l.push(s):segGrid.m.set(k,[s])}}}
    let best={d:1e9,q:p,u:[1,0]};const cx=Math.floor(p[0]/60),cz=Math.floor(p[1]/60);
    for(let x=cx-1;x<=cx+1;x++)for(let z=cz-1;z<=cz+1;z++)for(const s of segGrid.m.get(x*4096+z)||[]){const h=segDist(p,s.a,s.b);if(h.d<best.d)best=h}
    if(best.d<=60)return best;for(const s of segs){const h=segDist(p,s.a,s.b);if(h.d<best.d)best=h}return best};
  const houseAt=p=>houses.find(h=>inside(p[0],p[1],h.p));
  const used=new Set();
  // ulice (bez dróg serwisowych), żeby nic dużego nie stanęło na jezdni
  const streets=[];
  for(const e of elements){
    const t=e.tags||{};if(e.type!=='way'||!t.highway||!e.geometry||/^(service|track|footway|pedestrian|path|cycleway)$/.test(t.highway))continue;
    const pts=e.geometry.map(q=>XZ(q.lon,q.lat));
    if(pts.some(q=>Math.hypot(...q)<560))streets.push({pts,w:roadSpec(t).w});
  }
  // kafle mapy jeszcze się nie wczytały: ulice bierzemy z OSM, żeby szyldy trafiły od właściwej strony
  if(!segs.length)for(const w of streets)for(let i=1;i<w.pts.length;i++)segs.push({a:w.pts[i-1],b:w.pts[i],cls:'street',bridge:false,oneway:false});
  /* niweleta: mosty, wiadukty i najazdy z tagów bridge, layer i level */
  const net=[],lifted=new Map(),FOOTWAY=/^(footway|path|pedestrian|cycleway|steps|track|service)$/,tips=new Map(),tipKey=q=>q.lon.toFixed(6)+','+q.lat.toFixed(6);
  // droga w danych jest pocięta na odcinki: łuk ma przechodzić gładko także przez miejsce cięcia
  for(const e of elements)if(e.type==='way'&&e.tags?.highway&&e.geometry?.length>1&&!FOOTWAY.test(e.tags.highway))for(const [q,n] of [[e.geometry[0],e.geometry[1]],[e.geometry.at(-1),e.geometry.at(-2)]]){const k=tipKey(q);tips.has(k)?tips.get(k).push([e,n]):tips.set(k,[[e,n]])}
  const beyond=(e,end)=>{const l=tips.get(tipKey(end?e.geometry.at(-1):e.geometry[0]));if(l?.length!==2)return null;const o=l.find(x=>x[0]!==e);return o?XZ(o[1].lon,o[1].lat):null};
  for(const e of elements){
    const t=e.tags||{},rail=t.railway&&isBridge(t);if(e.type!=='way'||!e.geometry||!(t.highway||rail)||t.area==='yes'||isTunnel(t))continue;
    let pts=e.geometry.map(q=>XZ(q.lon,q.lat));if(pts.length<2||!pts.some(p=>Math.hypot(...p)<620))continue;
    if(t.highway&&!FOOTWAY.test(t.highway)&&t.junction!=='roundabout')pts=curved(pts,beyond(e,0),beyond(e,1));
    const c=rail?{walk:true,w:5}:roadSpec(t,strict);let sec=null;
    if(!rail&&!c.walk&&c.main&&(t.placement||t.highway==='motorway')&&t.oneway!=='-1'){
      const near=end=>{const l=(tips.get(tipKey(end?e.geometry.at(-1):e.geometry[0]))||[]).filter(x=>x[0]!==e&&x[0].tags.highway===t.highway&&x[0].tags.placement!=='transition');return l.length===1?section(l[0][0].tags,roadSpec(l[0][0].tags,strict)).mid0:null};
      const tr=t.placement==='transition';sec=section(t,c,tr?near(0):null,tr?near(1):null);const a=(sec.sr-sec.sl)/2;pts=shifted(pts,sec.mid0+a,sec.mid1+a,nodeKey);
    }
    const w={e,pts,sec,slow:/^motorway/.test(t.highway||'')?LONG/RAMP:0,fast:/^(motorway|trunk)/.test(t.highway||''),half:sec?.half??c.w/2,walk:!!c.walk,rail:!!rail,bridge:isBridge(t),layer:levelOf(t)};net.push(w);lifted.set(e,w);
  }
  yield;yield* elevateSteps(net);yield;
  const decks=net.filter(w=>w.bridge&&w.pts.length>1);
  for(const w of decks){w.cum=measure(w.pts);let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const [x,z] of w.pts){a=Math.min(a,x);b=Math.min(b,z);c=Math.max(c,x);d=Math.max(d,z)}w.box=[a,b,c,d];audit.bridges.found++;if(w.rail)audit.bridges.rail++}
  const underDeck=(p,m=0)=>decks.some(w=>{const k=w.half+m;return p[0]>w.box[0]-k&&p[0]<w.box[2]+k&&p[1]>w.box[1]-k&&p[1]<w.box[3]+k&&w.pts.some((b,i)=>i&&segDist(p,w.pts[i-1],b).d<k)});
  if(decks.length)for(let i=houses.length;i--;){const h=houses[i];if(underDeck(h.c,.5)||h.p.some(q=>underDeck(q,-.4))){houses.splice(i,1);audit.under.buildings++}}
  /* jezdnia ma być pusta: żaden budynek, mur, słup ani drzewo nie może na niej stać */
  const lanesOnly=net.filter(w=>!w.walk&&!w.rail&&!w.bridge&&w.pts.length>1);
  for(const w of lanesOnly){let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const [x,z] of w.pts){a=Math.min(a,x);b=Math.min(b,z);c=Math.max(c,x);d=Math.max(d,z)}w.box=[a-w.half,b-w.half,c+w.half,d+w.half]}
  // ile metrów w głąb jezdni leży punkt; ujemne = poza jezdnią
  const laneGrid=new Map();for(const w of lanesOnly)for(let x=Math.floor(w.box[0]/60);x<=Math.floor(w.box[2]/60);x++)for(let z=Math.floor(w.box[1]/60);z<=Math.floor(w.box[3]/60);z++){const k=x*4096+z,l=laneGrid.get(k);l?l.push(w):laneGrid.set(k,[w])}
  const depth=p=>{let m=-1e9;for(const w of laneGrid.get(Math.floor(p[0]/60)*4096+Math.floor(p[1]/60))||[]){if(p[0]<w.box[0]||p[0]>w.box[2]||p[1]<w.box[1]||p[1]>w.box[3])continue;for(let i=1;i<w.pts.length;i++){const v=w.half-segDist(p,w.pts[i-1],w.pts[i]).d;if(v>m)m=v}}return m};
  const blocks=(p,m=.15)=>{if(depth(p)<=m)return false;audit.onRoad.other++;return true};
  for(let i=houses.length;i--;){
    if(++step%20===0)yield;const h=houses[i];if(h.a>400)continue; // wielki budynek nad ulicą to przejazd bramny, a nie błąd
    const probe=h.p.concat(h.p.map((a,k)=>{const b=h.p[(k+1)%h.p.length];return [(a[0]+b[0])/2,(a[1]+b[1])/2]}));
    // małe obiekty (kioski, fałszywe obrysy aut) wystarczy, że zachodzą; dom przytnie tylko środek na jezdni
    if(depth(h.c)>0||(h.a<90?probe.some(q=>depth(q)>.5):probe.filter(q=>depth(q)>1.2).length>=probe.length*.3)){houses.splice(i,1);audit.onRoad.buildings++}
  }
  const low=h=>h.mode==='unverified_flat'; // bez potwierdzonej wysokości: niska, szara bryła bez okien
  for(const h of houses){
    audit.modes[h.mode]++;if(low(h)){audit.fallback++;if(h.capped)audit.capped++}else audit.heights[h.hsrc in audit.heights?h.hsrc:'osm']++;
    things.push({kind:'budynek',ring:h.p,y:h.h,ref:h.ref,src:h.src,tags:h.tags,info:{id:h.ref||'—',source:h.src,height:+h.h.toFixed(1),levels:h.levels||null,usedFallback:low(h),mode:h.mode,heightSource:h.hsrc||'brak',...(h.reason?{reason:h.reason}:{})}});
  }
  /* tryb ścisły: szyld z prawdziwą nazwą na prawdziwej ścianie, bez dobudowanych witryn, pylonów i logo na dachu */
  let signsLeft=110;
  function plaque(pt,house,b){
    if(house.look?.sign)return; // ma własny malowany napis
    if(!look.signs||signsLeft<=0||Math.hypot(...pt)>380)return;
    const list=edges(house.p).filter(e=>e.l>3),marks=house.marks||=[];if(!list.length||marks.length>=(house.a>2500?9:4))return;
    const big=(house.a>400||house.livery===b)&&!marks.length&&!b.generic,e=big?list.sort((x,y)=>nearRoad(x.m).d-x.l*.4-(nearRoad(y.m).d-y.l*.4))[0]:list.sort((x,y)=>segDist(pt,x.a,x.b).d-segDist(pt,y.a,y.b).d)[0];
    if(!big&&house.a>1500&&segDist(pt,e.a,e.b).d>14)return; // lokal w głębi galerii: z ulicy go nie widać
    const edge=house.lod?Math.min(...house.lod.flat().filter(q=>segDist(XZ(q[0],q[1]),e.a,e.b).d<1.5).map(q=>q[2]).filter(z=>z>2.2)):Infinity; // szyld wisi pod okapem tej ściany
    const H=Math.min(edge,low(house)&&!house.market?house.h:house.h+.7),wide=big&&house.market&&house.a>1500,u=[(e.b[0]-e.a[0])/e.l,(e.b[1]-e.a[1])/e.l],w=Math.min(e.l*.7,wide?14:big?10:4.6),h=Math.min(w/4.5,H*.4,wide?2.8:1.8),s=big?e.l/2:clamp((pt[0]-e.a[0])*u[0]+(pt[1]-e.a[1])*u[1],w/2,e.l-w/2);
    const x=e.a[0]+u[0]*s+e.n[0]*.3,z=e.a[1]+u[1]*s+e.n[1]*.3,y=Math.max(h/2+.3,Math.min(big?H-.35-h/2:3.1,H-.25-h/2));
    if(marks.some(m=>Math.hypot(m[0]-x,m[1]-z)<(m[2]+w)/2+.3&&Math.abs(m[3]-y)<1.6))return;
    marks.push([x,z,w,y]);signsLeft--;audit.colours.signs++;sign(group,x,y,z,e.n,w,h,textTex(b.name,b.bg,b.fg,b.line));
  }
  /* sklep wolnostojący: cały budynek w barwach sieci */
  function store(p,h,b){
    const small=Math.abs(area(p))<320,H=small?Math.max(3.3,h+.25):Math.max(4.4,h+.4),out=grow(p,.3),B=small?.8:1.2;
    solid.prism(out,0,H,b.wall,'#b9b4ae');
    solid.prism(grow(p,.45),H-B,H+.2,b.band,null);
    solid.prism(grow(p,.4),H-B-.15,H-B,b.accent,null);
    solid.prism(grow(p,.45),0,.5,'#6b6965',null);
    exclude.push(grow(p,3));
    const walls=edges(out).filter(e=>e.l>6).sort((x,y)=>nearRoad(x.m).d-x.l*.6-(nearRoad(y.m).d-y.l*.6));
    walls.slice(0,3).forEach((e,i)=>{
      const u=[(e.b[0]-e.a[0])/e.l,(e.b[1]-e.a[1])/e.l],at=(s,o)=>[e.a[0]+u[0]*s+e.n[0]*o,e.a[1]+u[1]*s+e.n[1]*o];
      if(i===0){ // witryna i wejście
        const w=Math.min(e.l*.7,22),s0=(e.l-w)/2,A=at(s0,.75),B=at(s0+w,.75);
        glow.quad([A[0],.3,A[1]],[B[0],.3,B[1]],[B[0],2.4,B[1]],[A[0],2.4,A[1]],'#9fdcef');
        for(let s=s0;s<=s0+w+.01;s+=w/7){const q=at(s,.8);solid.box(q[0],q[1],u,.12,.12,.3,2.4,'#33363a')}
        const c=at(e.l/2,1.2);solid.box(c[0],c[1],u,Math.min(w,6),1.4,2.5,2.68,b.band);
      }
      const q=at(e.l/2,.62),w=Math.min(e.l*.55,small?4:8);
      sign(group,q[0],H-B/2+.05,q[1],e.n,w,Math.min(w/4,small?.85:1.5),textTex(b.name,b.bg,b.fg,b.line));
    });
    const o=obb(p);
    for(let i=0;i<3;i++){const t=(i-1)*o.len*.22;solid.box(o.c[0]+o.u[0]*t,o.c[1]+o.u[1]*t,o.u,2.6,1.8,H,H+1,'#d9d5d0')}
    // pylon z nazwą przy ulicy
    const road=nearRoad(o.c);
    if(!small&&road.d<60&&road.d>10){
      const dir=[(o.c[0]-road.q[0])/road.d,(o.c[1]-road.q[1])/road.d],x=road.q[0]+dir[0]*6+road.u[0]*16,z=road.q[1]+dir[1]*6+road.u[1]*16;
      if(!houseAt([x,z])&&pushOff([x,z],streets,1.6)?.[0]===x){
        solid.box(x,z,road.u,.3,.3,0,4,'#8a8c8e');solid.box(x,z,road.u,.35,2.8,3.8,5,b.band);
        for(const s of [1,-1])sign(group,x+road.u[0]*.2*s,4.4,z+road.u[1]*.2*s,[road.u[0]*s,road.u[1]*s],2.6,.9,textTex(b.name,b.bg,b.fg,b.line));
      }
    }
  }
  /* galeria: duży szyld na elewacji od ulicy i totem przy wjeździe, zawsze poza jezdnią */
  function mall(ring,house,b){
    const list=edges(house?.p||ring).filter(e=>e.l>8).sort((x,y)=>nearRoad(x.m).d-x.l*.4-(nearRoad(y.m).d-y.l*.4)),H=house?Math.max(7,house.h):9;
    list.slice(0,2).forEach(e=>{
      const w=Math.min(e.l*.5,16),h=Math.min(2.2,w/5.5),y=Math.min(H-.4-h/2,H*.72);
      const u=[(e.b[0]-e.a[0])/e.l,(e.b[1]-e.a[1])/e.l],q=[e.m[0]+e.n[0]*.2,e.m[1]+e.n[1]*.2];
      solid.box(q[0],q[1],u,w+.5,.3,y-h/2-.2,y+h/2+.2,b.band);solid.box(q[0]+e.n[0]*.05,q[1]+e.n[1]*.05,u,w+.5,.32,y-h/2-.3,y-h/2-.2,b.accent);
      sign(group,q[0]+e.n[0]*.2,y,q[1]+e.n[1]*.2,e.n,w,h,textTex(b.name,b.bg,b.fg,b.line));
    });
    const e=list[0];if(!e)return;const road=nearRoad(e.m);if(road.d>160)return;
    const side=[(e.m[0]-road.q[0])/(road.d||1),(e.m[1]-road.q[1])/(road.d||1)],p=pushOff([road.q[0]+side[0]*8,road.q[1]+side[1]*8],streets,2.5);
    if(!p||houseAt(p))return;
    const u=road.u;solid.box(p[0],p[1],u,.5,2.3,0,8.6,'#2a2e34');solid.box(p[0],p[1],u,.56,2.4,8.6,8.75,b.accent);solid.box(p[0],p[1],u,.9,2.8,0,.25,'#8b8880');
    for(const s of [1,-1])sign(group,p[0]+u[0]*.29*s,7.4,p[1]+u[1]*.29*s,[u[0]*s,u[1]*s],2.1,.7,textTex(b.name,b.bg,b.fg,b.line));
    exclude.push([[p[0]-2,p[1]-2],[p[0]+2,p[1]-2],[p[0]+2,p[1]+2],[p[0]-2,p[1]+2]]);
  }
  /* stacja paliw: wiata na słupach, dystrybutory, pylon; pawilon zostaje osobnym budynkiem */
  function fuelStation(p,ring,b){
    const spot=stationSpot(p,streets,h=>houseAt(h));
    if(!spot)return; // brak miejsca obok drogi: lepiej bez wiaty niż wiata na jezdni
    const {c,u,n}=spot;
    const at=(s,t)=>[c[0]+u[0]*s+n[0]*t,c[1]+u[1]*s+n[1]*t],box=(s,t,len,wid,y0,y1,col)=>{const q=at(s,t);solid.box(q[0],q[1],u,len,wid,y0,y1,col)};
    exclude.push([at(-12,-8),at(12,-8),at(12,8),at(-12,8)]);
    box(0,0,22,13,.02,.09,'#8b8b8e'); // płyta postojowa
    for(const s of [-7,7])for(const t of [-3.2,3.2])box(s,t,.4,.4,0,4.7,'#d6d6d8');
    box(0,0,17,9.6,4.7,4.85,'#f1f1ee');box(0,0,17.3,9.9,4.85,5.6,b.band);box(0,0,17.4,10,4.95,5.1,b.accent);
    for(const s of [-4.5,0,4.5]){
      box(s,0,2.6,1.1,.09,.28,'#c9c7c2');
      box(s,0,.95,.55,.28,1.75,'#e9e9e6');box(s,0,1,.6,1.45,1.75,b.band);box(s,0,.6,.62,1.05,1.35,'#20242c');
      for(const e of [-1.35,1.35])box(s+e,0,.18,.18,.28,1,'#e0b400'); // słupki ochronne
    }
    for(const t of [-1,1]){const q=at(0,t*5.02);sign(group,q[0],5.22,q[1],[n[0]*t,n[1]*t],5,.72,textTex(b.name,b.bg,b.fg,b.line))}
    const q=at(12.5,-5);
    solid.box(q[0],q[1],u,.5,2.4,0,6,'#3a3a40');solid.box(q[0],q[1],u,.6,2.7,4.6,6.2,b.band);
    for(const s of [-1,1]){
      const dir=[u[0]*s,u[1]*s],x=q[0]+dir[0]*.33,z=q[1]+dir[1]*.33;
      sign(group,x,5.4,z,dir,2.5,.9,textTex(b.name,b.bg,b.fg,b.line));
      ['PB 95','ON','LPG'].forEach((f,i)=>sign(group,x,3.9-i*.8,z,dir,2,.62,textTex(f,'#17171c','#f4f4f0')));
    }
    if(ring&&!houses.some(h=>inside(h.c[0],h.c[1],ring))){ // brak pawilonu w danych
      const k=at(0,11),w=[[-6,-3],[6,-3],[6,3],[-6,3]].map(([s,t])=>[k[0]+u[0]*s+n[0]*t,k[1]+u[1]*s+n[1]*t]);
      store(w,3.4,b);
    }
  }
  /* lokal w bloku lub kamienicy: tylko witryna z szyldem na właściwej ścianie */
  function front(pt,house,b){
    const list=edges(house.p).filter(e=>e.l>3);if(!list.length)return;
    list.sort((x,y)=>segDist(pt,x.a,x.b).d-segDist(pt,y.a,y.b).d);
    house.shop=true; // parter z witryną
    const e=list[0],u=[(e.b[0]-e.a[0])/e.l,(e.b[1]-e.a[1])/e.l],w=Math.min(e.l-.4,6);
    const s=clamp((pt[0]-e.a[0])*u[0]+(pt[1]-e.a[1])*u[1],w/2,e.l-w/2);
    const x=e.a[0]+u[0]*s,z=e.a[1]+u[1]*s,at=(o,t=0)=>[x+e.n[0]*o+u[0]*t,z+e.n[1]*o+u[1]*t];
    let q=at(.22);solid.box(q[0],q[1],u,w,.4,0,3.4,b.wall);
    const A=at(.45,-w/2+.5),B=at(.45,w/2-.5);
    glow.quad([A[0],.3,A[1]],[B[0],.3,B[1]],[B[0],2.35,B[1]],[A[0],2.35,A[1]],'#bfeee0');
    for(let i=0;i<=4;i++){const m=at(.48,-w/2+.5+i*(w-1)/4);solid.box(m[0],m[1],u,.12,.1,.3,2.35,'#33363a')}
    q=at(.6);solid.box(q[0],q[1],u,w,.6,2.45,2.62,b.band);
    q=at(.5);sign(group,q[0],3,q[1],e.n,w*.85,.7,textTex(b.name,b.bg,b.fg,b.line));
  }

  /* kościół: ceglane mury, dach dwuspadowy, wieża z hełmem i krzyżem */
  function gable(o,y0,rise,over,color,wall){
    const u=o.u,v=[-u[1],u[0]],L=o.len/2+over,W=o.wid/2+over,P=(s,t,y)=>[o.c[0]+u[0]*s+v[0]*t,y,o.c[1]+u[1]*s+v[1]*t];
    for(const t of [-W,W])solid.quad(P(-L,t,y0),P(L,t,y0),P(L,0,y0+rise),P(-L,0,y0+rise),color);
    for(const s of [-o.len/2,o.len/2])solid.tri(P(s,-o.wid/2,y0),P(s,o.wid/2,y0),P(s,0,y0+rise*(o.wid/2)/W),wall);
  }
  let clock=null;const dials=[]; // zegar na wieży
  const temples=[]; // rysowane razem z elewacjami
  function church(p,h,house=null,tags={},ref=''){
    const o=obb(p);
    if(strict){temples.push({p,h:house&&!low(house)?house.h:null,house,tags,ref});exclude.push(grow(p,1));return}
    if(!o||o.size<60)return;
    const H=clamp(Math.max(h+.8,o.wid*.6),8,14),brick='#a9473a',roof='#7c3438',copper='#5fa290',stone='#e8cdb4';
    exclude.push(grow(p,3));
    solid.prism(grow(p,.3),0,H,brick,'#8f4a42');
    const rise=Math.min(10,o.wid*.6);
    gable(o,H,rise,.7,roof,brick);
    solid.prism(grow(p,.55),H-.45,H,stone,null);
    solid.prism(grow(p,.55),0,.9,'#8d7068',null);
    for(const s of [-1,1]){ // sterczyny na szczytach
      const x=o.c[0]+o.u[0]*s*o.len/2,z=o.c[1]+o.u[1]*s*o.len/2;
      solid.box(x,z,o.u,.5,.5,H+rise-.4,H+rise+1.6,stone);
    }
    for(const e of edges(grow(p,.36))){ // okna łukowe
      for(let s=1;s<e.l;s+=4.2){ // przypory
        const u=[(e.b[0]-e.a[0])/e.l,(e.b[1]-e.a[1])/e.l],x=e.a[0]+u[0]*s+e.n[0]*.45,z=e.a[1]+u[1]*s+e.n[1]*.45;
        solid.box(x,z,u,.75,.9,0,H*.72,'#96402f');solid.box(x-e.n[0]*.2,z-e.n[1]*.2,u,.6,.5,H*.72,H*.88,stone);
      }
      for(let s=2.5;s<e.l-2;s+=4.2){
        const u=[(e.b[0]-e.a[0])/e.l,(e.b[1]-e.a[1])/e.l],A=[e.a[0]+u[0]*s+e.n[0]*.05,e.a[1]+u[1]*s+e.n[1]*.05],B=[A[0]+u[0]*1.3,A[1]+u[1]*1.3],M=[(A[0]+B[0])/2,(A[1]+B[1])/2];
        const col=spot(A[0],A[1])<.5?'#ffcf7a':'#ffd9a0';
        glow.quad([A[0],2.2,A[1]],[B[0],2.2,B[1]],[B[0],H*.62,B[1]],[A[0],H*.62,A[1]],col);
        glow.tri([A[0],H*.62,A[1]],[B[0],H*.62,B[1]],[M[0],H*.62+1.1,M[1]],col);
      }
    }
    const side=Math.min(7,Math.max(4,o.wid*.42)),ends=[1,-1].map(s=>[o.c[0]+o.u[0]*s*(o.len/2-side/2+.6),o.c[1]+o.u[1]*s*(o.len/2-side/2+.6)]);
    const t=nearRoad(ends[0]).d<nearRoad(ends[1]).d?ends[0]:ends[1],TH=H+13;
    solid.box(t[0],t[1],o.u,side,side,0,TH,'#b25040');
    for(const y of [TH*.45,TH*.7,TH-.6])solid.box(t[0],t[1],o.u,side+.6,side+.6,y,y+.45,stone);
    const corner=(a,b,k)=>[t[0]+o.u[0]*a*k-o.u[1]*b*k,t[1]+o.u[1]*a*k+o.u[0]*b*k];
    const spire=(x,z,r,y0,len)=>{const q=[[-r,-r],[r,-r],[r,r],[-r,r]].map(([a,b])=>[x+o.u[0]*a-o.u[1]*b,z+o.u[1]*a+o.u[0]*b]);for(let i=0;i<4;i++){const A=q[i],B=q[(i+1)%4];solid.tri([A[0],y0,A[1]],[B[0],y0,B[1]],[x,y0+len,z],copper)}};
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const [x,z]=corner(a,b,side/2);solid.box(x,z,o.u,1,1,TH-1,TH+2,'#b25040');spire(x,z,.65,TH+2,3.2)}
    for(const [a,b,dx,dz] of [[1,0,.18,1.5],[-1,0,.18,1.5],[0,1,1.5,.18],[0,-1,1.5,.18]]){const [x,z]=corner(a,b,side/2+.06);glow.box(x,z,o.u,dx,dz,TH-4.2,TH-1.6,'#ffd9a0')}
    spire(t[0],t[1],side/2+.15,TH,4.5);
    solid.box(t[0],t[1],o.u,side*.36,side*.36,TH+2.5,TH+6,copper);
    spire(t[0],t[1],side*.28,TH+6,8);
    const top=TH+13.6;
    solid.box(t[0],t[1],o.u,.28,.28,top,top+3.2,'#ffd469');solid.box(t[0],t[1],o.u,.28,1.7,top+2,top+2.3,'#ffd469');
  }

  // dach czterospadowy
  function hip(o,y0,rise,over,color){
    const u=o.u,v=[-u[1],u[0]],L=o.len/2+over,W=o.wid/2+over,R=Math.max(0,o.len/2-o.wid/2),P=(s,t,y)=>[o.c[0]+u[0]*s+v[0]*t,y,o.c[1]+u[1]*s+v[1]*t];
    for(const t of [-W,W])solid.quad(P(-L,t,y0),P(L,t,y0),P(R,0,y0+rise),P(-R,0,y0+rise),color);
    const side=new THREE.Color(color).multiplyScalar(.85).getStyle();
    for(const k of [-1,1])solid.tri(P(k*L,-W,y0),P(k*L,W,y0),P(k*R,0,y0+rise),side);
  }
  /* szpital i przychodnia: białe mury, czerwony krzyż, szyld */
  const extra=[]; // ściany rysowane osobno (elewacje z teksturą)
  function cross(x,z,u,y,s){solid.box(x,z,u,s,s*.32,y,y+.35,'#e3202c');solid.box(x,z,u,s*.32,s,y,y+.36,'#e3202c')}
  function hospital(house,name){
    if(strict&&house.med)return;
    if(strict&&!low(house)&&Math.hypot(...house.c)<520){house.med=true;if(!/^(hospital|clinic)$/.test(house.type))house.type='hospital';plaque(house.c,house,{name,bg:'#d0121c',fg:'#ffffff'});return} // rysuje go zwykła droga budynków, z prawdziwym dachem
    if(strict){used.add(house);if(low(house))outline(house.p,house.h);else extra.push({h:house,style:'szpital',H:house.h+.7});plaque(house.c,house,{name,bg:'#d0121c',fg:'#ffffff'});return}
    used.add(house);exclude.push(grow(house.p,3));
    const H=Math.max(7,house.h+.7);extra.push({h:house,style:'szpital',H});
    solid.prism(grow(house.p,.35),H-.5,H+.25,'#d8303a',null);
    const o=house.o;if(!o)return;
    solid.box(o.c[0],o.c[1],o.u,6,6,H,H+.25,'#ffffff');cross(o.c[0],o.c[1],o.u,H+.25,4.6);
    const e=edges(grow(house.p,.4)).filter(q=>q.l>6).sort((a,b)=>nearRoad(a.m).d-a.l*.5-(nearRoad(b.m).d-b.l*.5))[0];
    if(e)sign(group,e.m[0]+e.n[0]*.25,H-1.4,e.m[1]+e.n[1]*.25,e.n,Math.min(9,e.l*.7),1.5,textTex('✚ '+name,'#ffffff','#d0121c'));
  }

  /* budynek bez danych o wysokości: niski, neutralny obrys */
  function outline(p,h=CONFIG.heights.flat){solid.prism(p,0,h,'#5b5f64','#686c71')}

  /* płaska nawierzchnia z obrysu; siatka lot znika, gdy pod spodem jest zdjęcie z prawdziwymi miejscami i liniami */
  const lot=new Mesher(false),lots=[];
  function fill(mesh,ring,y,color){const P=orient(ring);for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(P.map(v=>new THREE.Vector2(v[0],v[1])),[]))mesh.tri([P[i][0],y,P[i][1]],[P[k][0],y,P[k][1]],[P[j][0],y,P[j][1]],color)}

  /* boisko */
  function pitch(p,tags){
    const o=obb(p);if(!o||o.size<120)return;
    const sport=tags.sport||'',hard=/basket|tennis|volley|multi/.test(sport);
    const base=sport.includes('tennis')?'#4a7396':hard?'#9c5a44':'#5f8248';
    if(strict){fill(lot,p,.03,base);return}
    exclude.push(grow(p,1.5)); // sama nawierzchnia z obrysu; linii i bramek dane nie opisują
    solid.prism(p,0,.12,base,base);
    const u=o.u,v=[-u[1],u[0]],L=o.len*.92,W=o.wid*.9;
    const at=(s,t)=>[o.c[0]+u[0]*s+v[0]*t,o.c[1]+u[1]*s+v[1]*t];
    if(!hard)for(let i=0;i<8;i+=2){const q=at(-L/2+(i+.5)*L/8,0);solid.box(q[0],q[1],u,L/8,W,.1,.135,'#688c4f')}
    const line=(s,t,len,wid)=>{const q=at(s,t);solid.box(q[0],q[1],u,len,wid,.1,.17,'#fff6ee')};
    line(0,-W/2,L,.3);line(0,W/2,L,.3);line(-L/2,0,.3,W);line(L/2,0,.3,W);line(0,0,.3,W);
    const r=Math.min(W*.18,9);
    for(let i=0;i<20;i++){const a=i/20*Math.PI*2,q=at(Math.cos(a)*r,Math.sin(a)*r);solid.box(q[0],q[1],[-Math.sin(a)*u[0]+Math.cos(a)*v[0],-Math.sin(a)*u[1]+Math.cos(a)*v[1]],r*.33,.3,.1,.17,'#fff6ee')}
    for(const s of [-1,1]){
      const bw=Math.min(W*.55,20),bl=Math.min(L*.13,12);
      line(s*(L/2-bl),0,.3,bw);line(s*(L/2-bl/2),-bw/2,bl,.3);line(s*(L/2-bl/2),bw/2,bl,.3);
      if(hard){const q=at(s*(L/2),0);solid.box(q[0],q[1],u,.2,.2,0,3.2,'#c4c7ca');solid.box(q[0]-u[0]*s*.4,q[1]-u[1]*s*.4,u,.12,1.6,2.8,3.8,'#ffffff');continue}
      const gw=Math.min(7.3,W*.3),gh=Math.min(2.4,gw*.34);
      for(const t of [-gw/2,gw/2]){const q=at(s*L/2,t);solid.box(q[0],q[1],u,.18,.18,0,gh,'#ffffff')}
      const q=at(s*L/2,0);solid.box(q[0],q[1],u,.18,gw,gh-.18,gh,'#ffffff');
    }
  }

  /* parking: asfalt, miejsca, zaparkowane auta, znak P */
  function parking(p,tags,ref){
    if(/^(underground|multi-storey|rooftop)$/.test(tags.parking)||strict&&/^(street_side|lane|on_kerb|half_on_kerb)$/.test(tags.parking)&&!p.length)return;
    const o=obb(p);if(!o||o.size<(strict?12:60))return;
    if(!strict)exclude.push(grow(p,.5)); // drzewa na wysepkach są w danych, więc zostają
    const paved=/^(gravel|fine_gravel|compacted|unpaved|dirt|ground|pebblestone)$/.test(tags.surface)?'#8d8574':/^(grass|grass_paver)$/.test(tags.surface)?'#7c8560':/^(paving_stones|sett|concrete|concrete:plates|cobblestone)$/.test(tags.surface)?'#85837e':'#5d5f63';
    if(strict){p.tags=tags;p.box=o;lots.push(p)}else solid.prism(p,0,.045,paved,paved);
    audit.parkings++;things.push({kind:'parking',ring:p,y:.05,ref,src:'osm',tags});
    if(strict)return; // nawierzchnia, miejsca i auta: blok „parkingi” niżej, gdy znane są już alejki i drzewa
    const u=o.u,v=[-u[1],u[0]];
    let cars=0;
    for(let t=-o.wid/2+2.8,row=0;t<o.wid/2-2;t+=row++%2?11:5.6){
      for(let s=-o.len/2+1.6;s<o.len/2-1.4;s+=2.7){
        const x=o.c[0]+u[0]*s+v[0]*t,z=o.c[1]+u[1]*s+v[1]*t;if(!inside(x,z,p))continue;
        solid.box(x+u[0]*1.35,z+u[1]*1.35,v,4.8,.1,.03,.06,'#c9c8c2');
        const r=spot(x,z,.4);
        if(r<.42&&cars<70&&Math.hypot(x,z)<330&&pushOff([x,z],streets,1.6)?.every((v,i)=>v===[x,z][i])){
          cars++;const back=spot(z,x,.4)<.5?-1:1;parked.push({p:[x,z],u:[v[0]*back,v[1]*back],color:r*997|0});
        }
      }
    }
    const road=nearRoad(o.c);let best=p[0],bd=1e9;
    for(const q of p){const d=nearRoad(q).d;if(d<bd){bd=d;best=q}}
    solid.box(best[0],best[1],road.u,.12,.12,0,2.4,'#c4c7ca');
    for(const s of [1,-1])sign(group,best[0]+road.u[0]*.1*s,2.85,best[1]+road.u[1]*.1*s,[road.u[0]*s,road.u[1]*s],.95,.95,textTex('P','#1560d4','#ffffff'));
  }

  /* sygnalizator: ekran, daszki nad soczewkami, wszystkie trzy przygaszone, bo aplikacja nie zna prawdziwej fazy */
  const lenses={p:[],k:[],c:[]};
  function signalPole(p,u){
    const [x,z]=p,h=solid.dy;
    solid.box(x,z,u,.4,.4,0,.16,'#6f6d68');solid.box(x,z,u,.16,.16,.1,4.55,'#4a4e54');solid.box(x,z,u,.2,.2,1.1,1.5,'#2b2e33'); // stopa, maszt, przycisk
    solid.box(x-u[0]*.16,z-u[1]*.16,u,.05,.72,3.02,4.72,'#0e0f11');solid.box(x-u[0]*.24,z-u[1]*.24,u,.18,.42,3.16,4.58,'#17191c');
    ['#7d232c','#7a5c1e','#1b6a49'].forEach((c,i)=>{const y=4.12-i*.46;
      solid.box(x-u[0]*.345,z-u[1]*.345,u,.03,.27,y,y+.27,c);solid.box(x-u[0]*.42,z-u[1]*.42,u,.18,.33,y+.29,y+.315,'#0e0f11');
      if(Math.hypot(...p)<260)for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){lenses.p.push(x-u[0]*.4,y+.135+h,z-u[1]*.4);lenses.k.push(a,b);const q=new THREE.Color(c);lenses.c.push(q.r,q.g,q.b)}});
  }
  function busStop(p,shelter,bay=null){
    const road=nearRoad(p);let u=road.u,d=road.d||1,n=[(p[0]-road.q[0])/d,(p[1]-road.q[1])/d],q=road.q;
    if(bay){u=bay.u;n=bay.n;q=bay.at}else if(road.d<.5)n=[-u[1],u[0]];
    const edge=bay?bay.half+BAY.depth:0,off=bay?edge+.75:strict?(depth(p)>-.6?road.d+depth(p)+.8:road.d):Math.max(5.5,road.d);let x=q[0]+n[0]*off,z=q[1]+n[1]*off;
    // przystanek przy jezdni na nasypie stoi na jej wysokości, na płycie
    let hill=null;if(!bay)for(const r of roadList){if(Math.max(r.ha,r.hb)<.4||!by(r,p,r.w/2+14))continue;const g=segDist(p,r.a,r.b);if(!hill||g.d<hill.g.d)hill={r,g}}
    const H=hill?hill.r.ha+(hill.r.hb-hill.r.ha)*Math.hypot(hill.g.q[0]-hill.r.a[0],hill.g.q[1]-hill.r.a[1])/(Math.hypot(hill.r.b[0]-hill.r.a[0],hill.r.b[1]-hill.r.a[1])||1):0,up=H>.4&&hill.g.d>.5;
    if(up){const g=hill.g,w=hill.r.w/2+1.5;u=g.u;n=[(p[0]-g.q[0])/g.d,(p[1]-g.q[1])/g.d];x=g.q[0]+n[0]*w;z=g.q[1]+n[1]*w;solid.box(x+n[0]*.9,z+n[1]*.9,u,7,3.6,Math.max(0,H-1.6),H+.05,'#9d9a92')}
    const pole=(a,b)=>{solid.box(a,b,u,.09,.09,0,2.75,'#8d9298');for(const s of [1,-1])sign(group,a+u[0]*.07*s,2.75+H,b+u[1]*.07*s,[u[0]*s,u[1]*s],.6,.6,textTex('BUS','#1560d4','#ffffff'));solid.box(a,b,u,.06,.34,1.25,1.75,'#d8dadb')}; // tabliczka z rozkładem
    solid.dy=glow.dy=up?H:0;try{draw()}finally{solid.dy=glow.dy=0}
    function draw(){
    if(strict&&shelter!=='yes'){pole(x,z);return}
    // wiata: przeszklone ściany w ciemnych ramach, ławka, dach i gablota; otwarta od strony jezdni
    const S=(a,b)=>[x+u[0]*a+n[0]*b,z+u[1]*a+n[1]*b],put=(a,b,l,w,y0,y1,c)=>{const c0=S(a,b);solid.box(c0[0],c0[1],u,l,w,y0,y1,c)},F='#2c3035',G='#a9bcc2',L=4.2,B=1.9; // B: odległość tylnej ściany od słupka
    for(const a of [-L/2,0,L/2])put(a,B,.07,.07,0,2.45,F);for(const a of [-L/2,L/2])put(a,B-1.25,.07,.07,0,2.45,F);
    put(0,B,L,.03,.35,2.15,G);put(0,B,L,.05,.28,.35,F);put(0,B,L,.05,2.15,2.22,F);
    put(-L/2,B-.62,.03,1.2,.35,2.15,G);put(L/2,B-.62,.06,1.15,.4,2.1,'#e9ecec');put(L/2,B-.62,.09,1.22,.33,.4,F);put(L/2,B-.62,.09,1.22,2.1,2.17,F);
    put(0,B-.62,L+.5,1.75,2.45,2.55,F);put(0,B-.62,L+.3,1.55,2.55,2.6,'#8a9196');
    put(-.35,B-.35,2.2,.38,.44,.5,'#8a6b4b');for(const a of [-1.2,.5])put(a,B-.35,.06,.3,0,.44,F);
    glow.box(...S(0,B-.62),u,L-.4,.08,2.42,2.45,'#fff3d8');
    const e=S(-L/2-.9,0);pole(e[0],e[1]);
    }
  }

  /* dane z OpenStreetMap */
  const halts=[],marked=[],areas=[],canopies=[],shops=[],lamps=[],signalNodes=[],osmTrees=[];
  const insideRing=ring=>houses.filter(h=>!used.has(h)&&inside(h.c[0],h.c[1],ring)).sort((a,b)=>b.a-a.a);
  const medical=t=>/^(hospital|clinic)$/.test(t.amenity)||t.building==='hospital';
  const medName=t=>t.amenity==='clinic'?'PRZYCHODNIA':'SZPITAL';
  for(const e of list){
    const tags=e.tags||{};
    if(++step%15===0)yield;
    if(e.type==='node'){
      const p=XZ(e.lon,e.lat);if(Math.hypot(...p)>(medical(tags)||tags.amenity==='place_of_worship'?600:420))continue;
      if(medical(tags)){const h=houseAt(p);if(h&&!used.has(h))hospital(h,medName(tags));continue}
      if(tags.highway==='traffic_signals')signalNodes.push({p,direction:tags['traffic_signals:direction']||tags.direction});
      else if(tags.highway==='bus_stop')halts.push({p,shelter:tags.shelter,tags});
      else if(tags.highway==='street_lamp')lamps.push(Object.assign(p,{onDeck:levelOf(tags)>0||parseInt(tags.layer,10)>0}));
      else if(tags.natural==='tree')osmTrees.push({x:p[0],z:p[1],needle:tags.leaf_type==='needleleaved',...treeHint(tags)});
      else if(isShop(tags))shops.push({p,tags,ref:'node/'+e.id});
      else if(tags.amenity==='place_of_worship'){const h=houseAt(p);if(h&&!used.has(h)&&h.a<4000&&isChurch({...h.tags,...tags,building:h.type||'yes'},h.a)&&(h.a<400||!/kaplic/i.test(tags.name||''))){used.add(h);church(h.p,h.h,h,tags)}}
      continue;
    }
    if(tags.natural==='tree_row'){
      const row=(e.geometry||[]).map(q=>XZ(q.lon,q.lat));
      for(let i=1;i<row.length;i++){const a=row[i-1],b=row[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let d=0;d<l;d+=8)osmTrees.push({x:a[0]+(b[0]-a[0])*d/l,z:a[1]+(b[1]-a[1])*d/l})}
      continue;
    }
    const ring=osmRing(e);if(!ring)continue;
    if(tags.amenity==='parking_space'){const c=centroid(ring);if(Math.hypot(...c)>300)continue;audit.spaces++;const o=obb(ring);if(o)marked.push({c:o.c,u:o.u,l:o.len,w:o.wid,ring,disabled:tags.parking_space==='disabled'||tags.wheelchair==='designated'});continue}
    if(tags['area:highway']){if(!isBridge(tags)&&!levelOf(tags)&&!isTunnel(tags)&&Math.hypot(...centroid(ring))<560)areas.push({ring,kind:tags['area:highway'],surface:tags.surface});continue}
    if(tags.building==='roof'){canopies.push({ring,tags});if(!tags.shop&&tags.amenity!=='fuel')continue}
    const worship=isChurch(tags,Math.abs(area(ring)));
    if(Math.hypot(...centroid(ring))>(worship||medical(tags)?600:420))continue;
    if(medical(tags)){ // obrys budynku albo całego terenu szpitala
      const found=tags.building?[houseAt(centroid(ring))].filter(Boolean):insideRing(ring).filter(h=>h.a>120).slice(0,6);
      found.forEach((h,i)=>{if(!used.has(h)){safe(hospital,h,medName(tags));if(i&&!h.med)used.add(h)}});continue;
    }
    if(worship&&!tags.building){const h=insideRing(ring)[0];if(h&&h.a>150){used.add(h);safe(church,h.p,h.h,h,tags)}continue}
    if(tags.leisure==='pitch')safe(pitch,ring,tags);
    else if(tags.amenity==='parking')safe(parking,ring,tags,'way/'+e.id);
    else if(worship){
      const c=centroid(ring),h=houseAt(c);if(h&&used.has(h))continue;if(h)used.add(h);safe(church,ring,h?h.h:9,h,{...h?.tags,...tags},'way/'+e.id);
    }else if(isShop(tags))shops.push({p:centroid(ring),ring,tags,ref:'way/'+e.id});
  }
  // markety najpierw, żeby budynek przejęła duża sieć
  const first=t=>/^(mall|department_store)$/.test(t.shop)?3:/^(supermarket|doityourself|furniture)$/.test(t.shop)?2:brandOf(t)?.generic?0:1;
  if(strict)for(const s of shops)s.rank=first(s.tags)*1e4-Math.hypot(...s.p);
  shops.sort((a,b)=>strict?b.rank-a.rank:(b.tags.shop==='supermarket')-(a.tags.shop==='supermarket'));
  const tenants=new Map();if(strict)for(const s of shops){if(++step%30===0)yield;s.house=houseAt(s.p)||s.ring&&insideRing(s.ring)[0]||null;if(s.house)tenants.set(s.house,(tenants.get(s.house)||0)+1)}
  for(const s of shops){
    const b=brandOf(s.tags);if(!b)continue;
    if(strict){ // szyld na budynku, w którym sklep naprawdę jest; bez budynku w danych nic nie stawiamy
      if(s.tags.amenity==='fuel')continue; // stację pokazuje wiata z obrysu
      const h=s.house;if(!h||used.has(h)||b.generic&&!b.named)continue;
      // cały budynek należy do sieci: ściany i pas pod dachem w jej barwach
      const own=!b.generic&&!b.mall&&!h.livery&&(tenants.get(h)===1&&h.a<14000&&h.h<11||/^(supermarket|doityourself|furniture)$/.test(s.tags.shop)&&s.ring&&Math.abs(area(s.ring))>h.a*.55&&h.a<14000&&h.h<11);
      if(own&&look.signs){h.livery=b;if(!h.tags?.['building:colour'])h.colour=b.wall;h.brick=false;if(!h.tags?.['roof:shape'])h.trade=true;h.market=h.shop=FOODBIG.test(s.tags.shop||'');audit.colours.brand++}
      if(b.mall&&s.tags.shop==='mall'&&!h.livery&&!h.mall&&!h.brick&&!h.tags?.historic&&!h.tags?.heritage&&!h.tags?.['building:material']&&h.a>1500&&h.h<32){h.mall=h.market=h.shop=true;if(!h.tags?.['building:colour'])h.colour=b.wall}
      if(++step%6===0)yield;plaque(s.p,h,b);continue;
    }
    if(s.tags.amenity==='fuel'){fuelStation(s.p,s.ring,b);continue}
    const house=houseAt(s.p),ring=s.ring||house?.p;
    if(b.mall){if(ring)mall(ring,house,b);continue}
    if(b.generic){ // zwykły sklepik: budynek zostaje sobą, dochodzi witryna z szyldem
      if(house)front(s.p,house,b);
      else{
        const road=nearRoad(s.p),u=road.u,v=[-u[1],u[0]],spot=pushOff(s.p,streets,5);if(!spot)continue;const [x,z]=spot;
        const p=[[-4,-3],[4,-3],[4,3],[-4,3]].map(([a,c])=>[x+u[0]*a+v[0]*c,z+u[1]*a+v[1]*c]);
        const h={p,c:s.p,h:3.4,a:48,type:'house',o:obb(p)};houses.push(h);front(s.p,h,b);
      }
      continue;
    }
    if(!ring){ // brak budynku w danych: mały pawilon
      const road=nearRoad(s.p),u=road.u,v=[-u[1],u[0]],spot=pushOff(s.p,streets,5);if(!spot)continue;const [x,z]=spot;
      store([[-4,-3],[4,-3],[4,3],[-4,3]].map(([a,c])=>[x+u[0]*a+v[0]*c,z+u[1]*a+v[1]*c]),3,b);continue;
    }
    const size=Math.abs(area(ring)),big=size<700||(s.tags.shop==='supermarket'&&size<9000);
    if(big&&!used.has(house||ring)&&(!house||house.h<11)){used.add(house||ring);store(ring,house?house.h:4.5,b)}
    else if(house)front(s.p,house,b);
  }

  /* wiaty: dach z obrysu building=roof na słupach w narożach, w barwach stacji, jeśli do niej należy */
  for(const {ring,tags} of canopies){
    const c=centroid(ring);if(Math.hypot(...c)>420||ring.length>40||underDeck(c,1))continue;
    const station=shops.find(s=>s.tags.amenity==='fuel'&&(Math.hypot(s.p[0]-c[0],s.p[1]-c[1])<28||s.ring&&inside(c[0],c[1],s.ring))),b=station&&brandOf(station.tags);if(station){const o=obb(ring);if(o)(station.roofs||=[]).push({ring,o,a:Math.abs(area(ring)),wash:tags.amenity==='car_wash'||tags.shop})}const H=parseFloat(tags.height)||(parseFloat(tags['building:levels'])||0)*3||4.6;
    if(station)for(let i=houses.length-1;i>=0;i--){ // rejestr budynków liczy wiatę do budynku: odcinamy część pod dachem, a sklep obok zostaje
      const h=houses[i];if(h.h>9||used.has(h)||Math.hypot(h.c[0]-c[0],h.c[1]-c[1])>60)continue;const o=obb(ring);if(!o)break;let all=0,hit=0;
      for(let x=-.45;x<.5;x+=.1)for(let y=-.45;y<.5;y+=.1){const q=[o.c[0]+o.u[0]*x*o.len-o.u[1]*y*o.wid,o.c[1]+o.u[1]*x*o.len+o.u[0]*y*o.wid];if(inside(q[0],q[1],ring)){all++;if(inside(q[0],q[1],h.p))hit++}}
      if(hit<all*.55)continue;let rest=null;
      for(const e of edges(ring)){const out=clipOut(h.p,e.m,e.n),a=out.length>2?Math.abs(area(out)):0;if(a>28&&(!rest||a>rest.a))rest={p:out,a}}
      if(rest){Object.assign(h,{p:rest.p,a:rest.a,c:centroid(rest.p),o:obb(rest.p),lod:null})}else houses.splice(i,1);
    }
    solid.prism(ring,H-.7,H,b?b.band:'#74787c','#8a8c8c');solid.prism(ring,H-.72,H-.7,'#c9cacb','#c9cacb');
    const q=orient(ring);for(let i=0;i<q.length;i++){const p=q[i],a=q[(i+q.length-1)%q.length],n=q[(i+1)%q.length];if(Math.abs((p[0]-a[0])*(n[1]-p[1])-(p[1]-a[1])*(n[0]-p[0]))<4)continue;const d=Math.hypot(c[0]-p[0],c[1]-p[1])||1;if(blocks(p,.2))continue;solid.box(p[0]+(c[0]-p[0])/d*.8,p[1]+(c[1]-p[1])/d*.8,[1,0],.25,.25,0,H-.7,'#a9adb0')}
    if(b)for(const e of edges(ring).filter(e=>e.l>4).sort((x,y)=>nearRoad(x.m).d-nearRoad(y.m).d).slice(0,2))sign(group,e.m[0]+e.n[0]*.08,H-.35,e.m[1]+e.n[1]*.08,e.n,Math.min(e.l*.6,4.5),.6,textTex(b.name,b.bg,b.fg,b.line));
  }

  /* kościoły oznaczone tylko w danych mapy */
  for(const h of houses)if(!used.has(h)&&/^(church|chapel|cathedral)$/.test(h.type)){used.add(h);church(h.p,h.h,h,h.tags||{},h.ref||'')}

  /* budynki: elewacja i dach zależnie od rodzaju */
  const facades=facadeMesh(),wallColour=new THREE.Color(),trimColour=new THREE.Color(),shopTrim=new THREE.Color('#2f3338');
  // gdzie na rysunku piętra jest balustrada (piksele przęsła 128×128) i jak daleko wystaje w metrach
  const BALCONY={nowe:{odd:0,x:[10.5,117.5],y:[77,120.5],out:1.15},plyta:{odd:1,x:[5,123],y:[84.5,119.5],out:.55},blok:{odd:1,x:[7,121],y:[86.5,119.5],out:.55}},slab=new THREE.Color();let balconies=0;
  function addWalls(h,style,H,v,real=null){
    const near2=Math.hypot(...h.c)<LOD.balconies&&h.windows!==false;
    const S=STYLES[style],ring=orient(h.p),seed=Math.round(spot(...h.c)*997),tallest=H;let part=sections(H,style,style==='sport'?0:h.levels);
    wallColour.set(h.colour&&!h.brick?h.colour:S.walls[v%S.walls.length]);if(!h.livery&&!h.look?.vivid&&!h.photoWall)calm(wallColour);trimColour.set(h.accent&&(h.look||/plyta|nowe|sport|publiczny/.test(style))?h.accent:S.trims[(seed+v)%S.trims.length]);
    const blind=style==='plyta'&&h.o&&h.o.len/h.o.wid>1.6?h.o:null;
    let y1=part.ground,y2=H-part.top,run=seed%4;
    // witryna na ścianie od ulicy
    const street=h.shop?edges(h.p).filter(e=>e.l>3).sort((a,b)=>h.market?nearRoad(a.m).d-a.l*.4-nearRoad(b.m).d+b.l*.4:nearRoad(a.m).d-nearRoad(b.m).d)[0]:null;
    for(let i=0;i<(real||ring).length;i++){
      const a=real?real[i].a:ring[i],b=real?real[i].b:ring[(i+1)%ring.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.2)continue;
      if(real){ // ściana z modelu GUGiK ma własną wysokość
        H=real[i].eave;part=sections(H,style,style==='sport'||H<tallest*.8?0:h.levels);y1=part.ground;y2=H-part.top;
      }
      if(blind){ // szczyt bloku z płyty: bez okien, z pionowym pasem w barwie osiedla
        const along=Math.abs(((b[0]-a[0])*blind.u[0]+(b[1]-a[1])*blind.u[1])/l);
        if(along<.35&&l>blind.wid*.6){const m=(s,o=.06)=>{const n=[(b[1]-a[1])/l,-(b[0]-a[0])/l];return [a[0]+(b[0]-a[0])*s+n[0]*o,a[1]+(b[1]-a[1])*s+n[1]*o]};facades.quad(a,b,0,H,.0105,.0120,.332,layerOf(style,1),wallColour,trimColour,seed,0,1,.328);facades.quad(m(.32),m(.68),.9,H-.4,.0105,.0120,.332,layerOf(style,1),trimColour,trimColour,seed,0,1,.328);continue}
      }
      const k=1,u0=run/4,n=Math.round(l/S.bay),u1=u0+Math.max(1,n)/4;run=(run+Math.max(1,n))%4;
      // bardzo krótka ściana (załamanie obrysu) dostaje sam tynk, nie ściśnięte okno
      const shop=street&&Math.hypot((a[0]+b[0])/2-street.m[0],(a[1]+b[1])/2-street.m[1])<.2,plain=h.windows===false&&!shop||l<S.bay*.55,put=(y,yy,vv,layer,T=trimColour)=>plain?facades.quad(a,b,y,yy,.0105,.0120,.332,layerOf(style,1),wallColour,T,seed,0,k,.328):facades.quad(a,b,y,yy,u0,u1,vv,layer,wallColour,T,seed+i%3,S.lit,k);
      put(0,y1,1,shop?SHOP_LAYER:layerOf(style,0),shop?shopTrim:trimColour);
      if(part.floors)put(y1,y2,part.floors,layerOf(style,1));
      const B=BALCONY[style];
      if(B&&part.floors&&!plain&&near2){ // balkony z rysunku elewacji wychodzą przed ścianę
        const bays=Math.max(1,n),w=l/bays,fh=(y2-y1)/part.floors,ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l,nx=uz,nz=-ux,layer=layerOf(style,1);
        for(let j=0;j<bays;j++){const bay=(Math.round(u0*4)+j)%4;if(bay%2!==B.odd)continue;
          for(let f=0;f<part.floors&&balconies<1600;f++){balconies++;
            const s0=(j+B.x[0]/128)*w,s1=(j+B.x[1]/128)*w,yb=y1+(f+1-B.y[1]/128)*fh,yt=y1+(f+1-B.y[0]/128)*fh,P=(s,d)=>[a[0]+ux*s+nx*d,a[1]+uz*s+nz*d],U=x=>u0+(j+x/128)/4,V=y=>f+1-y/128,d=B.out;
            const [A0,A1,B0,B1]=[P(s0,.02),P(s0,d),P(s1,d),P(s1,.02)],q=(p,r,x0,x1)=>facades.panel(p,r,yb,yt,U(x0),U(x1),V(B.y[1]),V(B.y[0]),layer,wallColour,trimColour,seed+i%3,S.lit);
            q(A1,B0,...B.x);q(A0,A1,B.x[0],B.x[0]+14);q(B0,B1,B.x[1]-14,B.x[1]);
            slab.copy(wallColour).multiplyScalar(.80);const at=y=>[A0,A1,B0,B1].map(p=>[p[0],y,p[1]]);facades.face(at(yb),Array(4).fill([.011,.33]),layer,slab,seed);facades.face(at(yb+.14),Array(4).fill([.011,.33]),layer,slab,seed,.8);
          }}
      }
      put(y2,H,1,layerOf(style,2));
    }
  }
  const roofColour=new THREE.Color(),gableColour=new THREE.Color();
  function chimney(D,x,z,u,y0,y1){D.box(x,z,u,.95,.6,y0,y1,'#8a4a3a');D.box(x,z,u,1.1,.74,y1,y1+.12,'#6d6660');D.box(x,z,u,.5,.25,y1+.12,y1+.3,'#2a2725')}
  /* dach: spadzisty z generatora albo płaski z attyką; strop zawsze zamyka bryłę */
  function roofOver(h,style,H,g,colour,S,v,r){
    const ring=orient(h.p),D=detail(h.c[0],h.c[1]),up=p=>[p[0],p[1]+H,p[2]],seed=Math.round(r*997);
    const deck=(R,y,c)=>{roofColour.set(c);for(const t of THREE.ShapeUtils.triangulateShape(R.map(q=>new THREE.Vector2(q[0],q[1])),[])){const p=[t[0],t[2],t[1]].map(i=>[R[i][0],y,R[i][1]]);facades.face(p,p.map(q=>[q[0]/8,q[2]/4]),FELT_LAYER,roofColour,seed)}};
    if(!g){
      const felt=h.roofColour||S.roofs[seed%S.roofs.length],tall=style==='blok'||style==='plyta'||style==='nowe'||style==='hala'||style==='kamienica'||style==='szpital'?.6:.3;
      const inner=inset(ring,.38),ok=Math.abs(area(inner))>Math.abs(area(ring))*.35&&inner.every(p=>inside(p[0],p[1],ring));
      if(!ok){deck(ring,H,felt);return}
      deck(inner,H-tall,felt);
      for(let i=0;i<ring.length;i++){ // attyka z obróbką blacharską
        const j=(i+1)%ring.length,a=ring[i],b=ring[j],c=inner[j],d=inner[i];
        solid.quad([a[0],H,a[1]],[b[0],H,b[1]],[c[0],H,c[1]],[d[0],H,d[1]],'#8f8d89');solid.quad([d[0],H-tall,d[1]],[c[0],H-tall,c[1]],[c[0],H,c[1]],[d[0],H,d[1]],'#8a8378');
      }
      const o=h.o;if(!o||strict)return; // nadbudówek i kominów dane nie opisują
      if(style==='blok'){ // nadbudówki klatek, kominy wentylacyjne
        for(let s=-o.len/2+7;s<o.len/2-3;s+=16){
          const x=o.c[0]+o.u[0]*s,z=o.c[1]+o.u[1]*s;if(!inside(x,z,ring))continue;
          solid.box(x,z,o.u,3.4,2.6,H-tall,H+1.8,'#a39c90');solid.box(x,z,o.u,3.7,2.9,H+1.8,H+1.95,'#55524e');
          for(const k of [-1,1]){const p=[x+o.u[0]*4.6-o.u[1]*k*o.wid*.22,z+o.u[1]*4.6+o.u[0]*k*o.wid*.22];if(inside(p[0],p[1],ring))chimney(D,p[0],p[1],o.u,H-tall,H+.75)}
        }
      }else if(style==='domek')chimney(D,o.c[0]+o.u[0]*o.len*.2,o.c[1]+o.u[1]*o.len*.2,o.u,H-tall,H+1);
      else if(style==='hala')for(const s of [-.25,.2])D.box(o.c[0]+o.u[0]*o.len*s,o.c[1]+o.u[1]*o.len*s,o.u,2.4,1.6,H-tall,H+.5,'#9a9c9e');
      return;
    }
    deck(ring,H-.05,'#4a4641');
    roofColour.set(colour);
    for(const f of g.faces)facades.face(f.p.map(up),f.uv.map(q=>[q[0]/6,q[1]/3]),TILE_LAYER,roofColour,seed);
    const dark=style==='familok'&&r<.45; // część śląskich domów ma ciemne, drewniane szczyty
    gableColour.set(style==='kolonia'?'#3b2a24':dark?'#4a3230':h.colour&&!h.brick?h.colour:S.walls[v]);
    for(const t of g.gables)facades.face(t.map(up),[[.003,.03],[.02,.03],[.01,.05]],layerOf(style==='cegla'?'familok':style,1),gableColour,seed);
    for(const [a,b] of g.eaves){const A=up(a),B=up(b);D.quad([A[0],A[1]-.2,A[2]],[B[0],B[1]-.2,B[2]],[B[0],B[1]+.02,B[2]],[A[0],A[1]+.02,A[2]],'#3b3936')} // rynna
    if(strict&&!look.chimneys)return;
    for(const k of g.ridges){
      if(!k.main&&k.l<5)continue;
      const u=k.l>.5?[(k.b[0]-k.a[0])/k.l,(k.b[2]-k.a[2])/k.l]:h.o.u,n=k.main?Math.max(1,Math.round(k.l/11)):1;
      for(let i=0;i<n;i++){
        const s=k.l*(i+.5)/n+(n===1?k.l*.18:0),t=k.half*.16*(i%2?1:-1),p=k.q(s,t,0);
        chimney(D,p[0],p[2],u,H+k.y-Math.abs(t)*k.k-.5,H+k.y+.85);
      }
      // lukarny na dłuższych połaciach
      if(strict)continue; // lukarn dane nie opisują; komin ma prawie każdy dom ze spadzistym dachem
      if(!k.main||k.half<3.4||k.l<4||hash(seed,3)>(style==='kamienica'?.7:.45))continue;
      for(const side of [-1,1])for(let s=k.l/2-Math.floor((k.l-2.4)/14)*7;s<k.l-1;s+=7){
        const front=side*k.half*.72,back=side*k.half*.2,yb=H+k.y-k.half*.72*k.k,top=yb+1.25,w=.75,P=(a,b,y)=>{const q=k.q(a,b,0);return [q[0],y,q[2]]};
        if(top+.6>H+k.y-.1)continue;
        D.quad(P(s-w,front,yb-.1),P(s+w,front,yb-.1),P(s+w,front,top),P(s-w,front,top),S.walls[v]);D.tri(P(s-w,front,top),P(s+w,front,top),P(s,front,top+.55),S.walls[v]);
        D.quad(P(s-.48,front+side*.03,yb+.15),P(s+.48,front+side*.03,yb+.15),P(s+.48,front+side*.03,top-.12),P(s-.48,front+side*.03,top-.12),'#ece7dc');
        for(const m of [-.24,.24])D.quad(P(s+m-.18,front+side*.05,yb+.22),P(s+m+.18,front+side*.05,yb+.22),P(s+m+.18,front+side*.05,top-.19),P(s+m-.18,front+side*.05,top-.19),'#1b232c');
        for(const m of [-1,1]){D.quad(P(s+m*w,front,yb-.1),P(s+m*w,back,yb-.1),P(s+m*w,back,top),P(s+m*w,front,top),S.walls[v]);D.quad(P(s+m*(w+.15),front+side*.15,top-.08),P(s+m*(w+.15),back,top-.08),P(s,back,top+.58),P(s,front+side*.15,top+.58),colour)}
      }
    }
  }
  /* budynek z modelu 3D GUGiK: każda ściana i połać na swoim miejscu i wysokości */
  const TILT=.2; // od tego nachylenia dach kryje dachówka, niżej papa
  function realHouse(h,style,S,v,r,roof){
    const shape=shapeRoof(h.lod.map(p=>p.map(q=>{const [x,z]=XZ(q[0],q[1]);return [x,-z,q[2]]})));if(!shape.walls.some(w=>!w.inner))return 0;
    const seed=Math.round(r*997),D=detail(h.c[0],h.c[1]),W=q=>[q[0],q[2],-q[1]],plain=n=>Array(n).fill([.011,.33]),outer=shape.walls.filter(w=>!w.inner),H=Math.max(...outer.map(w=>w.eave));
    const wallsOf=w=>({...w,a:[w.b[0],-w.b[1]],b:[w.a[0],-w.a[1]],low:w.low&&[w.low[1],w.low[0]],line:w.line.map(([s,z])=>[w.l-s,z]).reverse()}),list=outer.map(wallsOf);
    addWalls(h,style,H,v,list.filter(w=>w.eave>1.2));
    const wood=style==='kolonia'?'#3b2a24':style==='familok'&&r<.45?'#4a3230':null,main=gableColour.set(h.colour&&!h.brick?h.colour:S.walls[v]);if(!h.photoWall)calm(main);const own=main.clone(),layer=layerOf(style==='cegla'?'familok':style,1);
    for(const w of [...list,...shape.walls.filter(w=>w.inner).map(wallsOf)]){
      const ux=(w.b[0]-w.a[0])/w.l,uz=(w.b[1]-w.a[1])/w.l,P=(s,y,o=0)=>[w.a[0]+ux*s+uz*o,y,w.a[1]+uz*s-ux*o],from=w.inner?w.base:w.eave>1.2?w.eave:0,gable=!w.inner&&Math.max(...w.line.map(q=>q[1]))-w.eave>1;
      for(let i=1;i<w.line.length;i++){const [s0,z0]=w.line[i-1],[s1,z1]=w.line[i];if(w.inner){const a=Math.min(z0,w.low[0]),b=Math.min(z1,w.low[1]);facades.face([P(s0,a-.04),P(s1,b-.04),P(s1,z1),P(s0,z0)],plain(4),layer,main.copy(own),seed);continue}if(z0<=from+.02&&z1<=from+.02)continue;facades.face([P(s0,from),P(s1,from),P(s1,Math.max(from,z1)),P(s0,Math.max(from,z0))],plain(4),layer,gable&&wood?main.set(wood):main.copy(own),seed)}
      // okno na poddaszu w wysokim szczycie
      if(gable&&!wood&&h.windows!==false&&/familok|cegla|domek|kamienica/.test(style)){
        const at=s=>{for(let i=1;i<w.line.length;i++){const [a,y]=w.line[i-1],[b,z]=w.line[i];if(s<=b)return y+(z-y)*(s-a)/(b-a||1)}return 0},m=w.line.reduce((a,q)=>q[1]>a[1]?q:a)[0],k=S.bay/2;
        if(m-k>.4&&m+k<w.l-.4&&Math.min(at(m-k*.7),at(m+k*.7))>w.eave+2.35){const a=P(m-k,0,.03),b=P(m+k,0,.03);wallColour.copy(own);trimColour.set(S.trims[(seed+v)%S.trims.length]);facades.quad([a[0],a[2]],[b[0],b[2]],w.eave+.1,w.eave+2.4,.25*(seed%4),.25*(seed%4)+.25,1,layer,wallColour,trimColour,seed,S.lit,1)}
      }
    }
    for(const f of shape.faces){
      if(!f.flat){roofColour.set(f.slope<TILT&&!h.roofColour?'#5b5753':roof);const p=f.p.map(W),t=f.slope<TILT?FELT_LAYER:TILE_LAYER;
        for(const t3 of THREE.ShapeUtils.triangulateShape(f.p.map(q=>new THREE.Vector2(q[0],q[1])),[])){const q=t3.map(i=>p[i]);facades.face(q,q.map(c=>[c[0]/6,c[2]/3]),t,roofColour,seed)}continue}
      const y=f.p[0][2],R=orient(f.p.map(q=>[q[0],-q[1]])),inner=inset(R,.34),ok=R.length>3&&Math.abs(area(inner))>Math.abs(area(R))*.5&&inner.every(q=>inside(q[0],q[1],R)),base=ok?inner:R,yy=ok?y-.35:y;
      roofColour.set(h.roofColour&&!isTile(h.roofColour)?h.roofColour:S.roofs[seed%S.roofs.length]);
      for(const t of THREE.ShapeUtils.triangulateShape(base.map(q=>new THREE.Vector2(q[0],q[1])),[])){const q=[t[0],t[2],t[1]].map(i=>[base[i][0],yy,base[i][1]]);facades.face(q,q.map(c=>[c[0]/8,c[2]/4]),FELT_LAYER,roofColour,seed)}
      if(ok)for(let i=0;i<R.length;i++){const j=(i+1)%R.length,a=R[i],b=R[j],c=inner[j],d=inner[i];solid.quad([a[0],y,a[1]],[b[0],y,b[1]],[c[0],y,c[1]],[d[0],y,d[1]],'#8f8d89');solid.quad([d[0],yy,d[1]],[c[0],yy,c[1]],[c[0],y,c[1]],[d[0],y,d[1]],'#8a8378')}
    }
    roofColour.set(roof);
    for(const e of eavesOf(shape)){const p=e.p.map(W);facades.face(p,p.map(c=>[c[0]/6,c[2]/3]),TILE_LAYER,roofColour,seed);
      const [a,b]=[p[1],p[2]];D.quad([a[0],a[1]-.16,a[2]],[b[0],b[1]-.16,b[2]],[b[0],b[1]+.01,b[2]],[a[0],a[1]+.01,a[2]],e.low?'#3b3936':'#57493f')} // rynna albo deska szczytowa
    if(look.chimneys){ // kominy przy kalenicy: w modelu ich nie ma, a stoją na prawie każdym takim domu
      const seen=[];for(const f of shape.faces)if(f.slope>.35)for(let i=0;i<f.p.length&&seen.length<5;i++){const a=f.p[i],b=f.p[(i+1)%f.p.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
        if(l<2.2||Math.abs(a[2]-b[2])>.3||a[2]<H+1.4||seen.some(q=>Math.hypot(q[0]-m[0],q[1]-m[1])<2))continue;seen.push(m);
        const n=Math.max(1,Math.round(l/12)),g=Math.hypot(f.f.gx,f.f.gy)||1;for(let k=0;k<n;k++){const s=(k+.5)/n+(n===1?.18:0),x=a[0]+(b[0]-a[0])*s-f.f.gx/g*.5,y=a[1]+(b[1]-a[1])*s-f.f.gy/g*.5,z=a[2];chimney(D,x,-y,[(b[0]-a[0])/l,-(b[1]-a[1])/l],z-1,z+.85)}}
    }
    return H;
  }
  const near=houses.filter(h=>Math.hypot(...h.c)<=520).sort((a,b)=>Math.hypot(...a.c)-Math.hypot(...b.c)).slice(0,900);
  const PLAIN_WALL={cegla:'#a8705e',familok:'#ad8f7d',blok:'#c9c4ba',hala:'#b9bcbd'};
  const shade=new Mesher(false);
  // cień kontaktowy: ciemny przy ścianie, gaśnie do zera na trawniku (mnoży kolor podłoża, więc działa na każdym)
  const fade=(a,b,c,d,k)=>{const put=(p,v)=>{shade.p.push(p[0],.045,p[1]);shade.c.push(v,v,v)};for(const [p,v] of [[a,k],[b,k],[c,1],[a,k],[c,1],[d,1]])put(p,v)};
  const kinds={},trade=[];
  for(const e of elements)if(/^(retail|commercial|industrial)$/.test(e.tags?.landuse)&&e.type==='way'){const r=osmRing(e);if(r)trade.push(r)}
  if(trade.length)for(const h of near)h.trade||=trade.some(r=>inside(h.c[0],h.c[1],r));
  for(const h of near){
    if(used.has(h))continue;
    if(++step%2===0)yield;
    if(low(h)&&!h.look&&!(h.livery&&h.market)){if(h.livery){const b=h.livery,t=Math.min(1,h.h*.26);solid.prism(h.p,0,h.h-t,b.wall,null);solid.prism(grow(h.p,.12),h.h-t,h.h,b.band,'#77797b')}else outline(h.p,h.h);kinds.obrys=(kinds.obrys||0)+1;continue}
    const r=spot(h.c[0],h.c[1],3),r2=spot(h.c[1],h.c[0],3);
    // strome połacie ma zabudowa sprzed ery bloków: dostaje układ okien kamienicy
    const real=look.roofs&&look.facades&&h.lod&&!h.livery&&!h.look?.crown&&!h.look?.badge?h.lod:null;
    if(real&&!h.look){let a=0,b=0;for(const p of real){const q=p.map(c=>XZ(c[0],c[1])),k=Math.abs(area(q)),z=p.map(c=>c[2]);a+=k;if(Math.max(...z)-Math.min(...z)>2)b+=k}h.steep=b>a*.6}
    let style=styleOf(h);if(h.steep&&(/^(szpital|blok|plyta|nowe)$/.test(style)||style==='hala'&&h.h>7&&h.a<1800)){if(style==='szpital')h.colour||='#e6dfd0';style='kamienica'}
    kinds[style]=(kinds[style]||0)+1;if(h.windows===false&&/^(sport|publiczny|pawilon|szpital|hala)$/.test(style))h.windows=true; // rodzaj budynku jest w danych, sam układ okien jest typowy dla rodzaju
    if(h.look?.sign){const T=h.h+.7;solid.prism(grow(h.p,.45),T-.55,T+.05,h.look.crown,'#4b4642');for(const e of edges(grow(h.p,.18)).filter(e=>e.l>3).sort((a,b)=>nearRoad(a.m).d-nearRoad(b.m).d).slice(0,2))sign(group,e.m[0]+e.n[0]*.04,T*.45,e.m[1]+e.n[1]*.04,e.n,Math.min(4.2,e.l*.75),1,textTex(h.look.sign.text,h.look.sign.bg,h.look.sign.fg))}
    if(style==='garaz'){solid.prism(grow(h.p,.15),0,h.h+.7,h.colour||['#b9a9a2','#a6a49e','#c2b49a'][r*3|0],h.roofColour||'#66645f');continue}
    if(look.ao)for(const e of edges(h.p)){const d=Math.min(3.4,1.2+h.h*.22),u=[(e.b[0]-e.a[0])/e.l*d*.5,(e.b[1]-e.a[1])/e.l*d*.5];fade(e.a,e.b,[e.b[0]+e.n[0]*d+u[0],e.b[1]+e.n[1]*d+u[1]],[e.a[0]+e.n[0]*d-u[0],e.a[1]+e.n[1]*d-u[1]],.5)}
    if(!look.facades){ // FREE: czysta bryła we właściwej wysokości i neutralnym kolorze, bez tekstur
      solid.prism(h.p,0,h.h+.5,h.colour||PLAIN_WALL[style]||'#cbc6bc',look.roofs?h.roofColour||'#77716b':'#8b867f');continue;
    }
    const S=STYLES[style],v=Math.floor(r*997)%S.walls.length,rough=h.h+.7,roof=h.roofColour?isTile(h.roofColour)&&!h.look?tileColour(h.roofColour):h.roofColour:S.roofs[Math.floor(r*613)%S.roofs.length];
    const o=h.o;
    // „kostka”: kwadratowy dom z płaskim dachem, częsty w polskich miastach
    const cube=h.look?.flat||!strict&&style==='domek'&&o&&o.len/o.wid<1.25&&h.a>=70&&!h.tags?.['roof:shape']&&r2<.2;
    const tiled=!h.look&&isTile(h.roofColour);
    const shape=h.tags?.['roof:shape']||'',flat=cube||shape==='flat'&&style!=='kolonia'||!o||!/familok|cegla|domek|kamienica|kolonia/.test(style)&&!/gabled|hipped|pyramidal|half-hipped|gambrel|mansard/.test(shape)&&!(tiled&&!shape&&!h.livery)||h.a>2600;
    const far=Math.hypot(...h.c)>LOD.roofs;
    // bryłę dachu liczymy od zera, potem podnosimy na wysokość okapu
    const slope={y:0,pitch:style==='kolonia'?.86:/familok|cegla/.test(style)?(rough<7.5?.92:.66):style==='kamienica'?.55:tiled&&style!=='domek'?.6:.74,hip:tiled&&!/familok|cegla|domek|kamienica|kolonia/.test(style)||/hipped|pyramidal|mansard/.test(shape)||!shape&&style==='domek'&&(o.len/o.wid<1.35||r<.3)||style==='kamienica'&&r<.4,over:style==='kamienica'?.3:.45,simple:far},long=flat?null:edges(h.p).sort((a,b)=>b.l-a.l)[0],along=long&&[(long.b[0]-long.a[0])/long.l,(long.b[1]-long.a[1])/long.l]; // przy długich domach oś z najdłuższej ściany jest dokładniejsza niż z obrysu
    const most=()=>{const R=along&&inscribed(h.p,along);return R&&R.a>h.a*.78&&R.wide>=5&&R.wide<=17?pitchedRoof(orient(R.ring),along,slope):null};
    const roofing=flat?null:pitchedRoof(h.p,o.u,slope)||pitchedRoof(h.p,along,slope)||most()
      ||(!flat&&h.a/o.size>=.68&&o.wid<=18?pitchedRoof(boxOf(o),o.u,{y:0,pitch:.6,over:.4}):null);
    // pomiar z lidaru to mediana całego dachu, więc przy dachu spadzistym okap leży niżej
    const H=h.measured?Math.max(2.6,h.h-(roofing?roofing.rise/2:0)):rough;
    if(real&&style!=='garaz'&&realHouse(h,style,S,v,r,roof))audit.lod=(audit.lod||0)+1;
    else{addWalls(h,style,H,v);roofOver(h,style,H,roofing,roof,S,v,r)}
    if(h.look?.badge&&h.h>11)for(const e of edges(h.p).filter(e=>e.l>12).sort((a,b)=>nearRoad(a.m).d-nearRoad(b.m).d).slice(0,2))for(const side of [0,1]){ // jasny znak na narożniku, w kształcie strzały w dół
      const W=5.2,at=(s,y)=>{const k=(side?1-s/e.l:s/e.l);return [e.a[0]+(e.b[0]-e.a[0])*k+e.n[0]*.05,y,e.a[1]+(e.b[1]-e.a[1])*k+e.n[1]*.05]},p=[at(.4,H-.9),at(W,H-.9),at(W,H-3.4),at(W/2,H-4.9),at(.4,H-3.4)];
      facades.face([at(0,H),at(W+.3,H),at(W+.3,4.2),at(0,4.2)],Array(4).fill([.004,.004]),layerOf('szpital',1),wallColour.set(h.look.wall),0);for(const q of p){q[0]+=e.n[0]*.03;q[2]+=e.n[1]*.03}facades.face(p,p.map(()=>[.004,.004]),layerOf('szpital',1),wallColour.set(h.look.badge),0)}
    if(h.look){const w=h.look;if(w.crown)solid.prism(grow(h.p,.1),H-Math.min(2.7,H*.2),H+.06,w.crown,null);if(w.base)solid.prism(grow(h.p,.06),0,1,w.base,null);if(w.belt)solid.prism(grow(h.p,.05),3.3,4.3,w.belt,null);if(style==='kolonia')solid.prism(grow(h.p,.05),0,.5,'#7f4437',null)}
    if(h.livery){const b=h.livery,t=Math.min(1.3,H*.24);solid.prism(grow(h.p,.12),H-t,H+.05,b.band,null);if(b.accent!==b.band)solid.prism(grow(h.p,.14),H-t-.16,H-t,b.accent,null)}
    if(!o||strict)continue;
    const D=detail(h.c[0],h.c[1]);
    if(style==='kamienica'){ // balkony; bloki mają loggie w teksturze
      const e=edges(h.p).filter(q=>q.l>9).sort((a,b)=>nearRoad(a.m).d-nearRoad(b.m).d)[0];
      if(e){
        const u=[(e.b[0]-e.a[0])/e.l,(e.b[1]-e.a[1])/e.l];
        for(let y=4.1;y<H-2.4;y+=3.4)for(let s=2.6;s<e.l-2;s+=8.4){
          const x=e.a[0]+u[0]*s+e.n[0]*.55,z=e.a[1]+u[1]*s+e.n[1]*.55;
          D.box(x,z,u,2.2,1.1,y-.14,y,'#a59f96');D.box(x+e.n[0]*.5,z+e.n[1]*.5,u,2.2,.07,y+.85,y+.95,'#33363b');
          for(const k of [-1.05,-.5,0,.5,1.05])D.box(x+e.n[0]*.5+u[0]*k,z+e.n[1]*.5+u[1]*k,u,.05,.05,y,y+.9,'#33363b');
        }
      }
    }
    if(/familok|cegla|domek/.test(style)){ // drzwi od strony ulicy
      const e=edges(grow(h.p,.25)).filter(q=>q.l>3).sort((a,b)=>nearRoad(a.m).d-nearRoad(b.m).d)[0];
      if(e){const u=[(e.b[0]-e.a[0])/e.l,(e.b[1]-e.a[1])/e.l];solid.box(e.m[0]+e.n[0]*.08,e.m[1]+e.n[1]*.08,u,1.5,.12,0,2.5,style==='cegla'?'#c8262c':'#e9d8c0');solid.box(e.m[0]+e.n[0]*.14,e.m[1]+e.n[1]*.14,u,1.05,.12,0,2.2,'#5a3a34');solid.box(e.m[0]+e.n[0]*.55,e.m[1]+e.n[1]*.55,u,1.9,1,2.6,2.75,'#8f4438')}
    }
  }
  for(const T of temples)safe(temple,T);
  /* kościół św. Cyryla i Metodego w Knurowie: według zdjęć od kierowcy; obrys i wysokość z danych */
  function church1(p){
    const C=lm.CHURCH,f=[C.front[0],-C.front[1]],e=[-f[1],f[0]],T=at(C.tower.at),ring=orient(p),dark='#22262a',depth=q=>(q[0]-T[0])*f[0]+(q[1]-T[1])*f[1];
    const cut=(R,keep)=>{const out=[],s=q=>(depth(q)-C.split)*keep;for(let i=0;i<R.length;i++){const a=R[i],b=R[(i+1)%R.length],x=s(a),y=s(b);if(x>=0)out.push(a);if((x>=0)!==(y>=0)){const t=x/(x-y);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}}return out};
    const body=cut(ring,1),front=cut(ring,-1),seed=7,plain=(R,y0,y1,c)=>{calm(wallColour.set(c));trimColour.set(C.light);const o=orient(R);for(let i=0;i<o.length;i++)facades.quad(o[i],o[(i+1)%o.length],y0,y1,.31,.312,1,CHURCH_LAYER,wallColour,trimColour,seed,0,1)};
    const cap=(R,y,c)=>{for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(R.map(q=>new THREE.Vector2(q[0],q[1])),[]))solid.tri([R[i][0],y,R[i][1]],[R[k][0],y,R[k][1]],[R[j][0],y,R[j][1]],c)};
    // okno: ciemna szczelina tuż przed ścianą, w nocy ledwo rozświetlona
    const slit=(q,u,n,w,y0,y1,c=dark,o=.05)=>{const a=[q[0]-u[0]*w/2+n[0]*o,q[1]-u[1]*w/2+n[1]*o],b=[q[0]+u[0]*w/2+n[0]*o,q[1]+u[1]*w/2+n[1]*o];solid.quad([a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]],c)};
    const walk=(R,step,go)=>{let left=step/2;for(const g of edges(R)){const u=[(g.b[0]-g.a[0])/g.l,(g.b[1]-g.a[1])/g.l];let s=left;for(;s<g.l;s+=step)go([g.a[0]+u[0]*s,g.a[1]+u[1]*s],u,g.n);left=s-g.l}};
    plain(body,0,C.body,C.wall);plain(front,0,C.annex,C.wall);cap(front,C.annex,'#6a6864');solid.prism(grow(front,.16),C.annex-.35,C.annex+.08,C.light,null);
    let n=0;walk(body,1.45,(q,u,m)=>{if(depth(q)<C.split+.4)return;if(n++%2)slit(q,u,m,.62,3.6,11.8);else solid.box(q[0]+m[0]*.12,q[1]+m[1]*.12,u,.42,.3,.8,C.body-.7,'#96938b')});
    walk(front,2.4,(q,u,m)=>{if(depth(q)<C.split-.4)slit(q,u,m,.5,3.6,6)});
    solid.prism(grow(body,.3),C.body-.55,C.body,C.light,null);
    // niski, promienisty dach i ośmioboczna latarnia z krzyżem
    const A=at(C.apex),R0=orient(grow(body,.4)),oct=(c,r,k=0)=>Array.from({length:8},(_,i)=>{const w=(i+.5+k)*Math.PI/4+Math.atan2(f[1],f[0]);return [c[0]+Math.cos(w)*r,c[1]+Math.sin(w)*r]});
    const L=2.1,rim=q=>{const d=Math.hypot(q[0]-A[0],q[1]-A[1])||1;return [A[0]+(q[0]-A[0])/d*L,A[1]+(q[1]-A[1])/d*L]};
    for(let i=0;i<R0.length;i++){const a=R0[i],b=R0[(i+1)%R0.length],c=rim(a),d=rim(b);solid.quad([a[0],C.body,a[1]],[b[0],C.body,b[1]],[d[0],C.roofTop,d[1]],[c[0],C.roofTop,c[1]],C.roof)}
    const ringUp=(c,r0,y0,r1,y1,col)=>{const a=oct(c,r0),b=oct(c,r1);for(let i=0;i<8;i++){const j=(i+1)%8;solid.quad([a[i][0],y0,a[i][1]],[a[j][0],y0,a[j][1]],[b[j][0],y1,b[j][1]],[b[i][0],y1,b[i][1]],col)}},cross=(c,y,s)=>{solid.box(c[0],c[1],e,.13,.13,y,y+2.4*s,'#3c4042');solid.box(c[0],c[1],e,1.25*s,.13,y+1.5*s,y+1.64*s,'#3c4042')};
    ringUp(A,2.3,C.roofTop-.3,2.3,C.roofTop+.5,C.metal);cap(oct(A,2.3),C.roofTop+.5,C.metal);for(const q of oct(A,1.75))solid.box(q[0],q[1],f,.22,.22,C.roofTop+.5,C.roofTop+2.5,'#4a4540');ringUp(A,2.4,C.roofTop+2.5,2.1,C.roofTop+3,C.metal);ringUp(A,2.1,C.roofTop+3,1,C.roofTop+3.7,C.metal);ringUp(A,1,C.roofTop+3.7,.05,C.roofTop+4.1,C.metal);cross(A,C.roofTop+4,.95);
    // blok między wieżą a nawą, opadający ku dachowi
    const S=C.tower.side/2,box=(s0,s1,w)=>[[s0,-w],[s1,-w],[s1,w],[s0,w]].map(([s,t])=>[T[0]+f[0]*s+e[0]*t,T[1]+f[1]*s+e[1]*t]),B=box(S-.1,C.split+3.2,4.3);plain(B,0,C.body+.6,C.wall);
    const [b0,b1,b2,b3]=B,top=C.shoulder,yy=C.body+.6;solid.quad([b0[0],top,b0[1]],[b3[0],top,b3[1]],[b2[0],yy,b2[1]],[b1[0],yy,b1[1]],C.roof);calm(wallColour.set(C.wall));for(const [m,k] of [[b0,b1],[b3,b2]])facades.face([[m[0],yy,m[1]],[k[0],yy,k[1]],[m[0],top,m[1]]],[[.31,.3],[.312,.3],[.311,.5]],CHURCH_LAYER,wallColour,seed);facades.quad(b0,b3,yy,top,.31,.312,1,CHURCH_LAYER,wallColour,trimColour,seed,0,1);
    // wieża
    const K=C.tower.top,sq=box(-S,S,S);plain(sq,0,K,C.wall);
    for(const [m,u] of [[[-f[0],-f[1]],e],[f,e],[e,f],[[-e[0],-e[1]],f]]){
      const q=[T[0]+m[0]*S,T[1]+m[1]*S],go=t=>[q[0]+u[0]*t,q[1]+u[1]*t];
      if(m!==f)for(const y of [5.8,10,14.6])slit(go(m===e?-.8:.8),u,m,.42,y,y+1.25);
      for(const t of [-1.25,0,1.25])slit(go(t),u,m,.82,17.8,23.2);for(const t of [-1.87,-.62,.62,1.87])solid.box(go(t)[0]+m[0]*.08,go(t)[1]+m[1]*.08,u,.24,.2,17.6,23.4,'#98958d');
      dials.push({p:[q[0],25.3,q[1]],n:m});
    }
    solid.prism(box(-S-.35,S+.35,S+.35),K-.6,K,C.light,null);solid.prism(box(-S-.75,S+.75,S+.75),K,K+.75,C.light,C.light);
    ringUp(T,2.75,K+.75,2.55,K+4.2,'#77766f');{const a=oct(T,2.68);for(let i=0;i<8;i++){const j=(i+1)%8,m=[(a[i][0]+a[j][0])/2,(a[i][1]+a[j][1])/2],d=Math.hypot(m[0]-T[0],m[1]-T[1]),k=[(m[0]-T[0])/d,(m[1]-T[1])/d];slit(m,[-k[1],k[0]],k,.85,K+1.3,K+3.7)}}
    ringUp(T,3.1,K+4.1,2.95,K+4.5,C.metal);ringUp(T,2.95,K+4.5,1.35,K+9.2,C.metal);ringUp(T,1.35,K+9.2,1.3,K+10.3,'#4c5251');ringUp(T,1.6,K+10.3,.05,K+11.4,C.metal);cross(T,K+11.2,1.15);
    // wejście z boku wieży
    clock=createClock(dials.splice(0),2.3);group.add(clock.group);
    const D=[T[0]+e[0]*(S+3)-f[0]*(S-.2),T[1]+e[1]*(S+3)-f[1]*(S-.2)],hit=edges(front).filter(g=>g.l>1.5).sort((x,y)=>segDist(D,x.a,x.b).d-segDist(D,y.a,y.b).d)[0];if(hit){const u=[(hit.b[0]-hit.a[0])/hit.l,(hit.b[1]-hit.a[1])/hit.l];solid.box(hit.m[0]+hit.n[0]*.08,hit.m[1]+hit.n[1]*.08,u,1.9,.2,0,2.9,'#5a2f28')}
  }
  if(known)safe(function island(){ // zieleń i maszt na Rondzie Jana Pawła II
    const I=lm.ISLAND,c=at(I.at);if(Math.hypot(...c)>420)return;
    for(let i=0;i<34;i++){const w=i*2.39996,r=I.r*Math.sqrt((i+.5)/34),s=spot(i*3.1,i*7.7);osmTrees.push({x:c[0]+Math.cos(w)*r,z:c[1]+Math.sin(w)*r,shape:'round',tall:2+s*1.6-r*.08,needle:false})}
    solid.box(c[0],c[1],[1,0],.24,.24,0,I.mast,'#7f868b');solid.box(c[0],c[1],[1,0],.9,.7,2.6,4.4,'#b9bcbd');
    for(let i=0;i<5;i++){const w=i*Math.PI*.4+.3,u=[Math.cos(w),Math.sin(w)],m=[c[0]+u[0]*1.3,c[1]+u[1]*1.3],q=[c[0]+u[0]*2.7,c[1]+u[1]*2.7];solid.box(m[0],m[1],u,2.6,.09,I.mast-.15,I.mast-.03,'#7f868b');solid.box(q[0],q[1],u,.8,.3,I.mast-.12,I.mast+.05,'#4d5357');glow.box(q[0],q[1],u,.7,.24,I.mast-.2,I.mast-.13,'#ffe2ae')}
  });
  /* kościół: obrys i wysokość z danych, reszta bryły szacowana (church.js) */
  function temple({p,h,house,tags,ref}){
    if(known&&(ref===lm.CHURCH.ref||inside(...at(lm.CHURCH.apex),p))){church1(p);audit.churches=(audit.churches||0)+1;return}
    const P=churchPlan(orient(p),obb(p)?.u||[1,0],{tags,h,ref,toRoad:q=>nearRoad(q).d});if(!P){outline(p,h||undefined);return}
    audit.churches=(audit.churches||0)+1;const seed=Math.round(spot(...centroid(p))*997),brick=P.brick||!!house?.brick;
    const wallC=colour(tags['building:colour'])||house?.colour||(P.wood?'#5d4330':brick?'#9a4636':['#e6dfcf','#ddd2ba','#e9e4da','#d8cfc2'][seed%4]),roofC=colour(tags['roof:colour'])||house?.roofColour||(P.wood?'#3e332b':P.modern?'#55595c':['#7a3f34','#5b4038','#54504d'][seed%3]),trim=brick?'#d9c4a6':P.wood?'#7a5b41':'#f4efe4';
    const layer=brick?CHURCH_BRICK:CHURCH_LAYER;calm(wallColour.set(wallC));trimColour.set(trim);
    // ściana dłuższa niż przęsło ma okna, krótsza zostaje pełna
    const wall=(a,b,y0,y1,bay=4.4)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.15||y1-y0<.1)return;const n=Math.round(l/bay),open=l>bay*.62&&y1-y0>2.4&&!P.wood;facades.quad(a,b,y0,y1,open?0:.31,open?Math.max(1,n)/4:.312,1,layer,wallColour,trimColour,seed,.55,1)},tall=(a,b,y0,y1,bay)=>{if(y1-y0>9.5){const m=y0+(y1-y0)*.34;facades.quad(a,b,y0,m,.31,.312,1,layer,wallColour,trimColour,seed,0,1);wall(a,b,m,y1,bay)}else wall(a,b,y0,y1,bay)};
    const around=(ring,y0,y1,bay)=>{const r=orient(ring);for(let i=0;i<r.length;i++)tall(r[i],r[(i+1)%r.length],y0,y1,bay)};
    const roofUp=(tri,k=1)=>{roofColour.set(roofC);if(k!==1)roofColour.multiplyScalar(k);facades.face(tri,tri.map(q=>[(q[0]*P.u[0]+q[2]*P.u[1])/6,(q[1]*1.3+(q[0]*P.v[0]+q[2]*P.v[1])*.6)/3]),TILE_LAYER,roofColour,seed)};
    const lid=(ring,y,c)=>{for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(ring.map(q=>new THREE.Vector2(q[0],q[1])),[]))solid.tri([ring[i][0],y,ring[i][1]],[ring[k][0],y,ring[k][1]],[ring[j][0],y,ring[j][1]],c)};
    const O=orient(p),copper=P.modern||brick?roofC:'#5d8f80',cross=(c,y,s)=>{solid.box(c[0],c[1],P.u,.16*s,.16*s,y,y+1.9*s,'#d8c07a');solid.box(c[0],c[1],P.u,.16*s,1.15*s,y+1.15*s,y+1.3*s,'#d8c07a')};
    if(look.ao)for(const e of edges(O)){const d=2.6;fade(e.a,e.b,[e.b[0]+e.n[0]*d,e.b[1]+e.n[1]*d],[e.a[0]+e.n[0]*d,e.a[1]+e.n[1]*d],.5)}
    if(P.modern){ // współczesny: cały obrys do pełnej wysokości, płaski dach z attyką
      around(O,0,P.H,3.4);lid(O,P.H-.05,roofC);solid.prism(grow(O,.12),P.H-.45,P.H+.12,'#8d8f90',null);
    }else{
      around(O,0,P.low);if(P.rest>=.07){lid(O,P.low,roofC);solid.prism(grow(O,.14),P.low-.25,P.low+.06,roofC,null)}
      const [a,b,c,d]=P.corners,ov=.35,y=P.eave,R1=P.ridge[0],R2=P.ridge[1],U=P.u,V=P.v,off=(q,s,t)=>[q[0]+U[0]*s+V[0]*t,q[1]+U[1]*s+V[1]*t],k=P.rise/(P.W/2);
      if(P.rest>=.07)around(P.corners,P.low,y);
      const E=[off(a,-ov,-ov),off(b,ov,-ov),off(c,ov,ov),off(d,-ov,ov)].map(q=>[q[0],y-ov*k,q[1]]),T1=off(R1,-ov,0),T2=off(R2,ov,0),A=[T1[0],y+P.rise,T1[1]],B=[T2[0],y+P.rise,T2[1]];
      roofUp([E[0],E[1],B]);roofUp([E[0],B,A]);roofUp([E[2],E[3],A],.82);roofUp([E[2],A,B],.82);
      for(const [m,n,r] of [[a,d,R1],[b,c,R2]]){facades.face([[m[0],y,m[1]],[n[0],y,n[1]],[r[0],y+P.rise,r[1]]],[[.31,.3],[.312,.3],[.311,.5]],layer,wallColour,seed)}
      if(P.apse){const q=[P.apse.base[0],...P.apse.points,P.apse.base[1]],top=[P.apse.top[0],Math.min(y+P.rise*.75,P.low+P.W*.36),P.apse.top[1]];for(let i=1;i<q.length;i++)roofUp([[q[i-1][0],P.low+.02,q[i-1][1]],[q[i][0],P.low+.02,q[i][1]],top],i%2?1:.9)}
    }
    const f=P.front;let door=f.door;
    const spire=(c,a,b,y,len,col)=>{const q=[[-a,-b],[a,-b],[a,b],[-a,b]].map(([s,t])=>[c[0]+P.u[0]*s+P.v[0]*t,c[1]+P.u[1]*s+P.v[1]*t]);for(let i=0;i<4;i++){const m=q[i],n=q[(i+1)%4];solid.tri([m[0],y,m[1]],[n[0],y,n[1]],[c[0],y+len,c[1]],col)}};
    if(P.tower){
      const t=P.tower,a=t.along/2,b=t.across/2,box=(k,s=0)=>[[-a-s,-b-s],[a+s,-b-s],[a+s,b+s],[-a-s,b+s]].map(([m,n])=>[t.c[0]+P.u[0]*m*k+P.v[0]*n*k,t.c[1]+P.u[1]*m*k+P.v[1]*n*k]),levels=Math.max(2,Math.round(t.h/7.5));
      for(let i=0;i<levels;i++){const y0=t.h*i/levels,y1=t.h*(i+1)/levels;around(box(1),y0,y1,Math.max(t.along,t.across)*1.1);solid.prism(box(1,.16),y1-.22,y1+.12,trim,null)}
      const L=Math.max(t.along,t.across);spire(t.c,a+.3,b+.3,t.h+.1,L*.62,copper);spire(t.c,a*.42,b*.42,t.h+L*.3,L*1.05,copper);cross(t.c,t.h+L*1.32,1);
    }else{ // bez wieży w danych: mała sygnaturka z krzyżem
      const c=[f.p[0]-f.out[0]*Math.min(3,P.W*.25),f.p[1]-f.out[1]*Math.min(3,P.W*.25)],y=P.modern?P.H:P.eave+P.rise,s=P.small?.32:P.modern?0:.7;
      if(s){solid.box(c[0],c[1],P.u,s*2,s*2,y-1,y+s*2.2,P.wood?wallC:trim);spire(c,s*1.25,s*1.25,y+s*2.2,s*4,copper);cross(c,y+s*6.1,P.small?.45:.75)}else cross(c,y,2.1);
    }
    const w=P.small?.6:1.15,ht=P.small?2.1:3.3,m=[door[0]+f.out[0]*.1,door[1]+f.out[1]*.1];solid.box(m[0],m[1],[-f.out[1],f.out[0]],w*2+.6,.24,0,ht+.35,trim);solid.box(m[0]+f.out[0]*.1,m[1]+f.out[1]*.1,[-f.out[1],f.out[0]],w*2,.24,0,ht,'#4a3021');
  }
  for(const x of extra)addWalls(x.h,x.style,x.H,0),solid.prism(x.h.p,x.H-.02,x.H,'#b7b4ae','#b7b4ae');

  /* jezdnie i chodniki */
  const walk=new Mesher(false),asphalt=new RoadMesher(),paint=new Mesher(false),roadList=[],driveWays=[];
  const drawn=[],foot=new Map(),cellOf=(x,z)=>Math.floor(x/12)+':'+Math.floor(z/12);
  for(const e of elements){
    const t=e.tags||{};if(e.type!=='way'||!/^(footway|path|pedestrian|cycleway)$/.test(t.highway)||t.footway==='crossing'||!e.geometry)continue;
    if(++step%60===0)yield;
    const pts=e.geometry.map(q=>XZ(q.lon,q.lat));
    for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/5));for(let k=0;k<=n;k++){const q=[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],c=cellOf(...q);foot.has(c)?foot.get(c).push(q):foot.set(c,[q])}}
  }
  // czy wzdłuż tej strony ulicy biegnie chodnik z danych
  const thick=(pts,step)=>{const c=measure(pts),n=Math.max(1,Math.ceil(c.at(-1)/step)),at=[...new Set([...c,...Array.from({length:n+1},(_,i)=>c.at(-1)*i/n)])].sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>.4);return at.map(v=>slice(pts,v,v,c)[0])};
  const mapped=(pts,half,dir)=>{
    let hit=0,all=0;
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/l*dir,(b[0]-a[0])/l*dir];
      for(let d=Math.min(6,l/2);d<l;d+=12){
        const x=a[0]+(b[0]-a[0])*d/l,z=a[1]+(b[1]-a[1])*d/l,m=[x+n[0]*(half+2.6),z+n[1]*(half+2.6)];all++;
        near:for(const dx of [-12,0,12])for(const dz of [-12,0,12])for(const q of foot.get(cellOf(m[0]+dx,m[1]+dz))||[])if(Math.hypot(q[0]-m[0],q[1]-m[1])<4.6){hit++;break near}
      }
    }
    return all>0&&hit/all>.55;
  };
  for(const e of elements){
    const t=e.tags||{};
    if(e.type!=='way'||!t.highway||!e.geometry||t.area==='yes'||isTunnel(t))continue;
    const lift=lifted.get(e),pts=lift?lift.pts:clean(e.geometry.map(q=>XZ(q.lon,q.lat))),bridge=!!lift?.bridge;
    if(pts.length<2||!pts.some(p=>Math.hypot(...p)<520))continue;
    if(++step%12===0)yield;
    const s=roadSpec(t,strict);
    if(!s.walk&&!s.service&&!bridge)driveWays.push({pts,w:s.w,oneway:s.oneway,reversed:t.oneway==='-1',roundabout:t.junction==='roundabout'});
    if(s.walk){if(bridge)continue;if(/^(cycleway|path)$/.test(t.highway)&&!t.surface)continue;band(walk,pts,0,s.w,.03,/^asphalt/.test(t.surface)?'#85878b':/gravel|compacted|ground|dirt|unpaved|earth|sand|wood/.test(t.surface)?'#a3906f':'#a5a29c');continue}
    if(s.right&&mapped(pts,s.w/2,1)){s.right=false;s.edgeR=true}if(s.left&&mapped(pts,s.w/2,-1)){s.left=false;s.edgeL=true}
    if(!s.service){if(parseInt(t.lanes,10)>0)audit.lanesTagged++;else audit.lanesDefault++}
    const h=lift?.h||pts.map(()=>0),aisle=strict&&s.service&&!h.some(v=>v>.02)&&(t.service==='parking_aisle'||pts.filter(p=>lots.some(q=>inside(p[0],p[1],q))).length>pts.length*.6);
    drawn.push({aisle,pts,t:aisle&&!t.surface?{...t,surface:lots.find(q=>pts.some(p=>inside(p[0],p[1],q)))?.tags.surface}:t,s,bridge,ref:'way/'+e.id,h,cum:measure(pts),high:h.some(v=>v>.02),half:lift?.sec?.half??s.w/2,sec:lift?.sec||null,main:s.main,walks:s.left&&s.right||!!(s.edgeL&&s.edgeR&&!s.service),color:t.highway==='track'?'#8a7760':/^(sett|cobblestone|unhewn_cobblestone)/.test(t.surface)?'#77736e':!s.main&&/^(paving_stones|concrete)/.test(t.surface)?'#7d7b78':!s.main&&/^(gravel|fine_gravel|compacted|unpaved|dirt|ground|pebblestone)$/.test(t.surface)?'#80776a':s.service?'#6b6b70':isConcrete(t)?CONCRETE:'#4e4f55'});
  }
  const nodes=junctions(drawn.filter(r=>r.t.highway!=='track'&&r.t.highway!=='motorway'),(r,i)=>nodeKey(r.pts[i]));
  // dwa odcinki stykające się końcami mają mieć tę samą szerokość na styku
  const ends=new Map();
  for(const r of drawn)if(!r.s.service)for(const i of [0,r.pts.length-1]){const k=nodeKey(r.pts[i]);ends.has(k)?ends.get(k).push(r):ends.set(k,[r])}
  // kierunek, w którym droga odchodzi od swojego końca
  const away=(r,p)=>{const P=r.pts,i=nodeKey(P[0])===nodeKey(p)?0:P.length-1,o=P[i?i-1:1],l=Math.hypot(o[0]-P[i][0],o[1]-P[i][1])||1;return [(o[0]-P[i][0])/l,(o[1]-P[i][1])/l]},facing=(a,b)=>a[0]*b[0]+a[1]*b[1];
  /** Ciąg dalszy drogi za jej końcem: {next: odcinek na wprost} albo {split:{whole, pair}}, gdy jezdnia rozdziela się na dwie jednokierunkowe (wyspa, rondo). */
  const ahead=(r,p)=>{
    const all=(ends.get(nodeKey(p))||[]).filter((q,i,a)=>a.indexOf(q)===i);if(all.length<2)return null;const d=away(r,p);
    for(const whole of all)if(!whole.s.oneway&&whole.main){const w=away(whole,p),pair=all.filter(q=>q!==whole&&q.main&&q.s.oneway&&facing(away(q,p),w)<-.7);if(pair.length===2&&(whole===r||pair.includes(r)))return {split:{whole,pair}}}
    let best=null;for(const q of all)if(q!==r&&q.s.oneway===r.s.oneway){const f=facing(d,away(q,p));if(f<-.85&&(!best||f<best.f))best={f,next:q}}
    return best;
  };
  const meet=(r,p)=>{const k=nodeKey(p),e=ends.get(k);if(!e||e.length!==2||nodes.has(k)&&nodes.get(k).arms.some(a=>!a.road.s.service&&!e.includes(a.road)))return r.half;const o=e[0]===r?e[1]:e[0];return o===r?r.half:Math.min(r.half,o.half)};
  // odległość krawędzi asfaltu od linii z mapy: na styku dwóch odcinków obie strony mają się zgadzać
  const reachOf=(r,end)=>{const c=r.sec,a=c?(c.sr-c.sl)/2+(end?c.mid1:c.mid0):0;return [r.half-a,r.half+a,a]};
  for(const r of drawn){
    if(!r.sec){r.t2=tapered(r.pts,r.half,meet(r,r.pts[0]),meet(r,r.pts.at(-1)));r.t2.l=r.t2.r=r.t2.half;
      if(r.main)for(const end of [0,1]){ // za skrzyżowaniem węższy odcinek zaczyna się z szerokością poprzedniego i dopiero potem się zwęża
        const p=end?r.pts.at(-1):r.pts[0],o=ahead(r,p)?.next;if(!o||o.sec||meet(o,p)<o.half||o.half<=r.half+.15||o.half>r.half*2.2)continue; // gdy szerszy odcinek sam się zwęża, tu nic nie robimy
        const T=r.t2,P=thick(T.pts,3),c=measure(P),c0=measure(T.pts),total=c.at(-1),L=Math.min(20,total*.45);let j=1;
        const H=c.map(v=>{while(j<c0.length-1&&c0[j]<v)j++;const own=T.half[j-1]+(T.half[j]-T.half[j-1])*Math.max(0,Math.min(1,(v-c0[j-1])/(c0[j]-c0[j-1]||1))),t=Math.min(1,(end?total-v:v)/L);return own+(o.half-own)*(1-t*t*(3-2*t))});r.t2={pts:P,half:H,l:H,r:H,cut:T.cut};
      }
      if(r.s.oneway&&r.main&&r.t.oneway!=='-1')for(const end of [0,1]){ // za rozdzieleniem zewnętrzna krawędź schodzi łagodnie z szerokości całej jezdni
        const cut=ahead(r,end?r.pts.at(-1):r.pts[0])?.split;if(!cut)continue;
        const T=r.t2,c0=measure(T.pts),P=thick(T.pts,3),c=measure(P),total=c.at(-1),L=Math.min(30,total*.7),at=(A,v)=>{let i=1;while(i<c0.length-1&&c0[i]<v)i++;const t=Math.max(0,Math.min(1,(v-c0[i-1])/(c0[i]-c0[i-1]||1)));return A[i-1]+(A[i]-A[i-1])*t};
        const l=c.map(v=>at(T.l,v)),
          // dev: o ile oś już odeszła w bok od osi wspólnej jezdni; zewnętrzna krawędź przechodzi prosto z jednej szerokości w drugą
          d0=away(cut.whole,end?r.pts.at(-1):r.pts[0]),n0=end?r.pts.at(-1):r.pts[0],dev=p=>Math.abs((p[0]-n0[0])*d0[1]-(p[1]-n0[1])*d0[0]),far=slice(P,end?total-L:L,end?total-L:L,c)[0],goal=dev(far)+at(T.r,end?total-L:L),
          q=c.map((v,i)=>{const own=at(T.r,v),t=(end?total-v:v)/L;if(t>=1)return own;const e=t*t*(3-2*t);return Math.max(own*.45,cut.whole.half+(goal-cut.whole.half)*e-dev(P[i]))});r.t2={pts:P,l,r:q,half:l.map((v,i)=>Math.max(v,q[i])),cut:T.cut};
      }
      continue}
    const side=end=>{const o=(ends.get(nodeKey(end?r.pts.at(-1):r.pts[0]))||[]).filter(q=>q!==r&&q.t.highway===r.t.highway&&nodeKey(end?q.pts[0]:q.pts.at(-1))===nodeKey(end?r.pts.at(-1):r.pts[0]));if(o.length!==1)return null;const a=reachOf(r,end)[2],[l,q]=reachOf(o[0],1-end);return [l+a,q-a]};
    // łącznica przechodzi prosto w pas zjazdowy albo włączania: szerszy odcinek nie zwęża się przy niej, a węższy poszerza się tam, gdzie obok jest jeszcze łącznica
    const E=[side(0),side(1)],P=thick(r.pts,r.sec.kit?3:8),pc=measure(P),grow=[];
    if(r.sec.kit)for(const end of [0,1]){const S=E[end];if(!S)continue;const node=end?r.pts.at(-1):r.pts[0],k=nodeKey(node),link=(ends.get(k)||[]).find(q=>/_link$/.test(q.t.highway)&&q.s.oneway);if(!link||Math.abs(S[1]-reachOf(r,end)[1])<1)continue;
      const own=reachOf(r,end)[1];if(S[1]<own){S[1]=own+1;continue} // tu jesteśmy szerszym odcinkiem
      const T=pc.at(-1),top=Math.min(160,T*.8);let last=0;
      for(let n=0;n<P.length;n++){const i=end?P.length-1-n:n,v=end?T-pc[i]:pc[i];if(v>top)break;let g=1e9;for(let m=1;m<link.pts.length;m++)g=Math.min(g,segDist(P[i],link.pts[m-1],link.pts[m]).d);if(g+link.half>S[1]+.2)break;last=v}
      if(last>5)grow.push({end,to:last,r:S[1],sr:(ends.get(k)||[]).find(q=>q!==r&&q.sec?.kit)?.sec.sr??r.sec.sr});
    }
    const W=widths(pc,r.half,r.half,E,r.sec.kit?80:24);for(const g of grow)pc.forEach((v,i)=>{if((g.end?pc.at(-1)-v:v)<=g.to)W.r[i]=Math.max(W.r[i],g.r)});r.grow=grow;r.t2={pts:P,l:W.l,r:W.r,half:W.l.map((v,i)=>Math.max(v,W.r[i])),cut:[0,0]};
  }
  // części podniesione mają własne siatki z zapisem głębi, więc droga pod mostem nie przebija przez płytę
  const asphaltUp=new RoadMesher(),paintUp=new Mesher(false),walkUp=new Mesher(false),UP=new Map([[asphalt,asphaltUp],[paint,paintUp],[walk,walkUp]]);
  const quads=(mesh,q,y,color,h)=>q.forEach(([a,b,c,d],i)=>{const p=h?h[i]:0,n=h?h[i+1]:0,m=p>.02||n>.02?UP.get(mesh):mesh;m.quad([a[0],y+p,a[1]],[b[0],y+n,b[1]],[c[0],y+n,c[1]],[d[0],y+p,d[1]],color)});
  const curb=(q,y0,y1,color,h)=>q.forEach(([a,b,c,d],i)=>{const p=h?h[i]:0,n=h?h[i+1]:0;(p>.02||n>.02?walkUp:walk).quad([a[0],y0+p,a[1]],[b[0],y0+n,b[1]],[c[0],y1+n,c[1]],[d[0],y1+p,d[1]],color)});
  // miękki cień styku: pas mnożący kolor podłoża, od v0 do v1
  const contact=(q,v0,v1)=>{for(const [a,b,c,d] of q)for(const [p,v] of [[a,v0],[b,v0],[c,v1],[a,v0],[c,v1],[d,v1]]){shade.p.push(p[0],.066,p[1]);shade.c.push(v,v,v)}};
  const liftOn=(r,s)=>r.high?heightAlong(r.cum,r.h,s):0;
  // pas wzdłuż drogi od metra a do b, na wysokości jezdni
  const lay=(r,mesh,a,b,off,width,y,color)=>{const P=clean(slice(r.pts,a,b,r.cum));if(P.length<2)return;if(!r.high){band(mesh,P,off,width,y,color);return}const c=measure(P),q=ribbon(P,off,width);quads(mesh,q,y,color,c.map(v=>liftOn(r,a+v)))};
  const mark=(r,spans,off,dash,gap,width=.13)=>{for(const [a,b] of spans)if(!dash)lay(r,paint,a,b,off,width,.09,PAINT);else for(let s=a;s<b-.8;s+=dash+gap)lay(r,paint,s,Math.min(b,s+dash),off,width,.09,PAINT)};
  const cobbled=r=>!r.high&&(r.main?/^sett/:/^(paving_stones|sett)/).test(r.t.surface||''); // uliczka z kostki: ta sama tekstura co chodnik, ciemniejsza
  // krążek w węźle łata tylko kliny między wstęgami, więc nie może wystawać za krawędź najwęższej z głównych dróg
  const knot=n=>{const M=n.arms.filter(a=>a.main&&!a.road.s.service),L=M.length?M:n.arms.filter(a=>!a.road.s.service);return Math.min(...(L.length?L:n.arms).map(a=>a.half))},cap=(p,v)=>{const n=nodes.get(nodeKey(p));return n?.arms.length>1?Math.min(v,knot(n)):v};
  // przejazd awaryjny i dojazd techniczny wchodzą na asfalt autostrady: bez jaśniejszej łaty
  {const big=drawn.filter(r=>r.sec?.kit);if(big.length)for(const r of drawn)if(r.s.service&&[r.pts[0],r.pts.at(-1)].some(p=>big.some(o=>o.pts.some((q,i)=>i&&segDist(p,o.pts[i-1],q).d<o.half))))r.color=big.some(o=>o.color===CONCRETE)?CONCRETE:'#4e4f55'}
  for(const r of drawn){
    if(++step%8===0)yield;
    const {pts,t,s,half,color}=r,T=r.t2,rise=r.high?measure(T.pts).map(v=>liftOn(r,v)):null,side=(mesh,dir,d0,d1,y,col)=>quads(mesh,between(T.pts,(dir>0?T.r:T.l).map(h=>dir*(h+d0)),(dir>0?T.r:T.l).map(h=>dir*(h+d1))),y,col,rise);
    const at=(dir,d)=>(dir>0?T.r:T.l).map(h=>dir*(h+d)),curbOn=dir=>{curb(between(T.pts,at(dir,0),at(dir,.03)),.05,RAISE+.01,'#77746d',rise);side(walk,dir,.03,.3,RAISE+.01,'#cbc8c1')}; // pionowa ścianka i wierzch krawężnika
    for(const [on,dir] of [[s.right,1],[s.left,-1]])if(on){
      side(walk,dir,.25,2.15,RAISE,'#a9a6a0');curbOn(dir);
    }
    for(const [on,dir] of [[s.edgeR,1],[s.edgeL,-1]])if(on)curbOn(dir); // chodnik jest w danych osobno: zostaje sam krawężnik
    if((s.right||s.left||s.edgeR||s.edgeL)&&!r.high){ // przyciemniony styk jezdni z krawężnikiem i chodnika z trawą
      const cum=r.cum,total=cum.at(-1),gaps=[[-1,3],[total-3,total+1]];
      pts.forEach((p,i)=>{const n=nodes.get(nodeKey(p)),o=n?.arms.filter(a=>a.road!==r);if(o?.length){const k=Math.max(...o.map(a=>a.half))+5;gaps.push([cum[i]-k,cum[i]+k])}});
      for(const [a,b] of without(total,gaps)){const P=clean(slice(pts,a,b,cum));if(P.length<2||Math.hypot(...P[0])>340&&Math.hypot(...P.at(-1))>340)continue;const flat=v=>P.map(()=>v);
        for(const [on,dir,full] of [[s.right||s.edgeR,1,s.right],[s.left||s.edgeL,-1,s.left]])if(on){contact(between(P,flat(dir*(half-.5)),flat(dir*(half+.01))),1,.6);if(full)contact(between(P,flat(dir*(half+2.14)),flat(dir*(half+2.6))),.66,1)}}
    }
    const floor=cobbled(r)?walk:asphalt,tone=cobbled(r)?r.aisle?'#85827c':'#8f8c86':r.aisle?'#55575b':color;
    const edgeAt=p=>{const n=nodes.get(nodeKey(p));if(!n||r.main||r.high)return 0;const d=away(r,p);let m=0;for(const a of n.arms)if(a.road!==r&&!a.road.s.service&&(s.service||cobbled(r)!==cobbled(a.road))&&Math.abs(facing(a.d,d))<.85){const q=a.road,T=q.t2,w=nodeKey(q.pts[0])===nodeKey(p)?T.half[0]:nodeKey(q.pts.at(-1))===nodeKey(p)?T.half.at(-1):a.half;m=m?Math.min(m,w-.25):w-.25}return m},total0=measure(T.pts).at(-1),trim=[edgeAt(pts[0]),edgeAt(pts.at(-1))].map(v=>v<total0*.45?v:0);
    { let TP=T.pts,TL=T.l,TR=T.r;if(trim[0]||trim[1]){const c0=measure(TP),x=[trim[0],...c0.filter(v=>v>trim[0]+.1&&v<total0-trim[1]-.1),total0-trim[1]],f=(A,v)=>{let i=1;while(i<c0.length-1&&c0[i]<v)i++;return A[i-1]+(A[i]-A[i-1])*(v-c0[i-1])/(c0[i]-c0[i-1]||1)};TP=x.map(v=>slice(T.pts,v,v,c0)[0]);TL=x.map(v=>f(T.l,v));TR=x.map(v=>f(T.r,v))}
      const q=between(TP,TL.map(h=>-h),TR),c=measure(TP),x0=i=>r.sec?half-TL[i]-r.sec.sl:0,lane=s.service||t.highway==='track'?0:s.w/s.lanes;
      q.forEach((k,i)=>{const p=rise?rise[i]:0,n=rise?rise[i+1]:0,m=p>.02||n>.02?UP.get(floor)||floor:floor;m.quad([k[0][0],.055+p,k[0][1]],[k[1][0],.055+n,k[1][1]],[k[2][0],.055+n,k[2][1]],[k[3][0],.055+p,k[3][1]],tone);if(lane&&m.lanes)m.lanes(TL[i]+TR[i],TL[i+1]+TR[i+1],lane+(tone===CONCRETE?100:0),c[i],c[i+1],x0(i),x0(i+1))}); }
    if(r.sec?.kit||r.high)for(const e of [0,1]){ // odcinki stykają się pod lekkim kątem: zakładka przykrywa klin trawy w poprzek jezdni
      const P=T.pts,i=e?P.length-1:0,o=P[e?i-1:1],l=Math.hypot(P[i][0]-o[0],P[i][1]-o[1]);if(!(l>.01))continue;
      const u=[(P[i][0]-o[0])/l,(P[i][1]-o[1])/l],v=e?[-u[1],u[0]]:[u[1],-u[0]],h=(rise?rise[i]:0)+.053,m=h>.08?UP.get(floor)||floor:floor,c=(k,d)=>[P[i][0]+v[0]*d+u[0]*k,h,P[i][1]+v[1]*d+u[1]*k];
      const q=[c(0,-T.l[i]),c(.9,-T.l[i]),c(.9,T.r[i]),c(0,T.r[i])];e?m.quad(q[0],q[1],q[2],q[3],tone):m.quad(q[1],q[0],q[3],q[2],tone);
    }
    if(!r.sec?.kit&&!trim[0]&&!(r.h[0]>.02))disc(floor,pts[0],cap(pts[0],T.half[0]),.055,tone);if(!r.sec?.kit&&!trim[1]&&!(r.h.at(-1)>.02))disc(floor,pts.at(-1),cap(pts.at(-1),T.half.at(-1)),.055,tone);
    things.push({kind:r.bridge?'most':'droga',road:r,ref:r.ref,src:'osm',tags:t});
    const info=laneInfo(t,s);
    for(let i=1;i<pts.length;i++)roadList.push({...info,a:pts[i-1],b:pts[i],ha:r.h[i-1],hb:r.h[i],bridge:r.bridge,w:r.half*2,laneW:s.w,mid:r.sec?.lane||0,kit:!!r.sec?.kit,road:r,lanes:s.lanes,oneway:s.oneway,service:s.service,dark:t.lit==='no'||/^(motorway|trunk|track)/.test(t.highway)});
  }
  for(const q of prepared?.halts||[]){ // rozkład GZM zna zadaszenie i przystanki, których nie ma na mapie
    const p=XZ(q[0],q[1]);let best=null,d=32;for(const h of halts){const l=Math.hypot(h.p[0]-p[0],h.p[1]-p[1]);if(l<d&&!h.gzm){d=l;best=h}}
    if(best){best.gzm=true;if(q[2])best.shelter='yes'}else if(Math.hypot(...p)<420&&!halts.some(h=>Math.hypot(h.p[0]-p[0],h.p[1]-p[1])<14))halts.push({p,shelter:q[2]?'yes':'no',tags:{},gzm:true});
  }
  /* zatoki autobusowe: z tagu bus_bay drogi i z listy przystanków z zatoką (dane/zatoczki.json) */
  const pulls=[],axisAt=(r,p)=>{let b=null;const c=r.cum;for(let i=1;i<r.pts.length;i++){const g=segDist(p,r.pts[i-1],r.pts[i]);if(!b||g.d<b.d)b={d:g.d,q:g.q,i,m:c[i-1]+Math.hypot(g.q[0]-r.pts[i-1][0],g.q[1]-r.pts[i-1][1])}}return b};
  {
    const marked=(prepared?.bays||[]).map(q=>XZ(q[0],q[1])),roads=drawn.filter(r=>!r.s.service&&!r.high&&!r.sec?.kit&&r.pts.length>1);
    for(const h of halts){
      if(Math.hypot(...h.p)>430)continue;let best=null;for(const r of drawn){if(r.s.service||r.pts.length<2)continue;const g=axisAt(r,h.p);if(g.d<r.half+12&&(!best||g.d<best.g.d))best={r,g}}if(!best||!roads.includes(best.r))continue; // na nasypie i autostradzie bez zatoki
      const {r,g}=best,a=r.pts[g.i-1],b=r.pts[g.i],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;let u=[(b[0]-a[0])/l,(b[1]-a[1])/l],dir=(h.p[0]-g.q[0])*-u[1]+(h.p[1]-g.q[1])*u[0]>=0?1:-1;
      if(r.s.oneway&&dir<0)continue; // zatoka po lewej stronie jednokierunkowej: autobus tam nie staje
      // odcinek z opisem zatoki bywa krótki i kończy się tuż przed słupkiem
      const tag=roads.some(o=>{const v=o.t.bus_bay||(o.t['bus_bay:both']&&'both')||(o.t['bus_bay:right']&&'right')||(o.t['bus_bay:left']&&'left');if(!v||v==='no')return false;const q=axisAt(o,h.p),A=o.pts[q.i-1],B=o.pts[q.i],s=(B[0]-A[0])*u[0]+(B[1]-A[1])*u[1]>0?1:-1;return q.d<o.half+16&&segDist(g.q,A,B).d<22&&(v==='both'||(v==='right')===(dir*s>0))});
      if(!tag&&!marked.some(q=>Math.hypot(q[0]-h.p[0],q[1]-h.p[1])<9))continue;
      if(dir<0)u=[-u[0],-u[1]];const n=[-u[1],u[0]];
      if(pulls.some(q=>Math.hypot(q.at[0]-g.q[0],q.at[1]-g.q[1])<30&&q.u[0]*u[0]+q.u[1]*u[1]>.5))continue;
      pulls.push({halt:h,at:g.q,u,n,half:r.half,r,ends:null});
    }
    // oś jezdni pod zatoką: idziemy wzdłuż połączonych odcinków tej samej ulicy
    const along=(b,x)=>{let r=b.r,g=axisAt(r,b.at),sg=(r.pts[g.i][0]-r.pts[g.i-1][0])*b.u[0]+(r.pts[g.i][1]-r.pts[g.i-1][1])*b.u[1]>0?1:-1,m=g.m+sg*x;
      for(let k=0;k<4;k++){const L=r.cum.at(-1);if(m>=0&&m<=L)break;const end=m<0?r.pts[0]:r.pts.at(-1),over=m<0?-m:m-L,key=nodeKey(end),next=roads.find(o=>o!==r&&o.main===r.main&&(nodeKey(o.pts[0])===key||nodeKey(o.pts.at(-1))===key)&&Math.abs(facing(away(o,end),away(r,end)))>.9);if(!next){m=Math.max(0,Math.min(L,m));break}const s0=nodeKey(next.pts[0])===key;r=next;m=s0?over:next.cum.at(-1)-over;sg=(x>0)===s0?1:-1}
      const [p]=slice(r.pts,m,m,r.cum),[q]=slice(r.pts,Math.min(m+.5,r.cum.at(-1)),Math.min(m+.5,r.cum.at(-1)),r.cum),[o]=slice(r.pts,Math.max(0,m-.5),Math.max(0,m-.5),r.cum),l=Math.hypot(q[0]-o[0],q[1]-o[1])||1;let v=[(q[0]-o[0])/l,(q[1]-o[1])/l];const back=v[0]*b.u[0]+v[1]*b.u[1]<0;if(back)v=[-v[0],-v[1]];
      // brzeg jezdni w tym miejscu: bywa węższa niż połowa szerokości (zwężenie, dodatkowy pas)
      const T=r.t2,tc=T.cum2||=measure(T.pts),A=back?T.l:T.r,w=m*tc.at(-1)/(r.cum.at(-1)||1);let i=1;while(i<tc.length-1&&tc[i]<w)i++;const t=clamp((w-tc[i-1])/(tc[i]-tc[i-1]||1),0,1);
      return {p,n:[-v[1],v[0]],half:A[i-1]+(A[i]-A[i-1])*t}};
    for(const b of pulls){
      b.line=[];for(let x=BAY.in0;x<=BAY.out1+.1;x+=2)b.line.push({x,f:bayShare(x),...along(b,x)});
      b.half=b.line.reduce((m,k)=>Math.abs(k.x)<Math.abs(m.x)?k:m).half;
      const P=(k,o,y)=>[k.p[0]+k.n[0]*(k.half+o),y,k.p[1]+k.n[1]*(k.half+o)],W=BAY.depth;
      for(let i=1;i<b.line.length;i++){const a=b.line[i-1],c=b.line[i],A=a.f*W,C=c.f*W;
        asphalt.quad(P(a,-.3,.0572),P(a,A,.0572),P(c,C,.0572),P(c,-.3,.0572),'#57585c');
        walk.quad(P(a,A,.15),P(a,A+.22,.15),P(c,C+.22,.15),P(c,C,.15),'#c9c6bf');walk.quad(P(a,A,.05),P(a,A,.15),P(c,C,.15),P(c,C,.05),'#8c8a84'); // krawężnik
        if(a.x>=-30&&c.x<=8)walk.quad(P(a,A+.22,.145),P(a,A+2.6,.145),P(c,C+2.6,.145),P(c,C+.22,.145),'#a5a29b'); // peron
      }
      audit.bays=(audit.bays||0)+1;
    }
  }
  const pulled=(r,d,cum)=>{const out=[];for(const b of pulls){let a=1e9,c=-1e9,k=0;for(const q of b.line){if(Math.hypot(q.p[0]-r.pts[0][0],q.p[1]-r.pts[0][1])>cum.at(-1)+60)continue;const g=axisAt(r,q.p);if(g.d>.6)continue;const A=r.pts[g.i-1],B=r.pts[g.i];if(((B[0]-A[0])*b.u[0]+(B[1]-A[1])*b.u[1]>0?1:-1)!==d)continue;k++;a=Math.min(a,g.m);c=Math.max(c,g.m)}if(k>1)out.push([a,c])}return out};
  /* skrzyżowania: wspólna tafla asfaltu, zaokrąglone naroża z krawężnikiem i chodnikiem */
  for(const n of nodes.values()){
    if(++step%10===0)yield;
    const tar=n.arms.filter(a=>!cobbled(a.road)),wide=tar.length&&tar.length<n.arms.length&&n.arms.length-tar.length<2?Math.min(knot(n),...tar.map(a=>a.half)):knot(n); // wylot uliczki z kostki na asfalt: asfalt kończy się na krawędzi drogi
    // na najeździe tafla skrzyżowania nachyla się razem z drogami
    const tilt=n.arms.map(a=>{const i=a.road.pts.findIndex(p=>Math.abs(p[0]-n.p[0])<.15&&Math.abs(p[1]-n.p[1])<.15);if(i<0||!a.road.high)return {d:a.d,h:0,k:0};let best=0;for(const j of [i-1,i+1]){const q=a.road.pts[j];if(!q)continue;const l=Math.hypot(q[0]-n.p[0],q[1]-n.p[1])||1;if(((q[0]-n.p[0])*a.d[0]+(q[1]-n.p[1])*a.d[1])/l>.99)best=(a.road.h[j]-a.road.h[i])/l}return {d:a.d,h:a.road.h[i],k:best}}),base=Math.max(...tilt.map(q=>q.h)),up=base>.02;
    const yAt=p=>{if(!up)return 0;const x=p[0]-n.p[0],z=p[1]-n.p[1];let m=-1e9,k=0;for(const q of tilt){const v=x*q.d[0]+z*q.d[1];if(v>m){m=v;k=q.k}}return base+k*Math.max(0,m)};
    const stone=!up&&n.arms.filter(a=>cobbled(a.road)).length>=Math.min(2,n.arms.length),base0=stone?'#8f8c86':'#4e4f55',floor=up?asphaltUp:stone?walk:asphalt,side=up?walkUp:walk;
    if(up)for(let i=0;i<16;i++){const c=v=>[n.p[0]+Math.cos(v/16*Math.PI*2)*wide*.98,n.p[1]+Math.sin(v/16*Math.PI*2)*wide*.98],A=c(i),B=c(i+1);floor.tri([n.p[0],.058+base,n.p[1]],[A[0],.058+yAt(A),A[1]],[B[0],.058+yAt(B),B[1]],'#4e4f55')}
    else if(n.arms.some(a=>!a.road.s.service))disc(stone?walk:asphalt,n.p,wide,.059,base0);
    if(n.arms.every(a=>a.road.s.service)&&lots.some(q=>inside(n.p[0],n.p[1],q)))continue; // alejki na parkingu nie mają zaokrąglonych naroży ulicy
    for(const c of corners(n,n.arms.some(a=>a.main)?6:4.5)){
      for(let i=1;i<c.arc.length;i++){
        const a=c.arc[i-1],b=c.arc[i];
        floor.tri([c.corner[0],.059+yAt(c.corner),c.corner[1]],[a[0],.059+yAt(a),a[1]],[b[0],.059+yAt(b),b[1]],base0);
        if(!c.walk)continue;
        const q=(p,d)=>{const k=Math.max(0,(c.r-d)/c.r);return [c.centre[0]+(p[0]-c.centre[0])*k,c.centre[1]+(p[1]-c.centre[1])*k]};
        if(!up)contact([[q(a,-.5),q(b,-.5),q(b,.01),q(a,.01)]],1,.6);
        { const A=q(a,0),B=q(b,0),C=q(b,.03),E=q(a,.03),k=RAISE+.011;side.quad([A[0],.06+yAt(A),A[1]],[B[0],.06+yAt(B),B[1]],[C[0],k+yAt(C),C[1]],[E[0],k+yAt(E),E[1]],'#77746d') }
        for(const [d0,d1,y,col] of [[.25,Math.min(c.r,2.15),RAISE+.001,'#a9a6a0'],[.03,.3,RAISE+.011,'#cbc8c1']]){const A=q(a,d0),B=q(b,d0),C=q(b,d1),E=q(a,d1);side.quad([A[0],y+yAt(A),A[1]],[B[0],y+yAt(B),B[1]],[C[0],y+yAt(C),C[1]],[E[0],y+yAt(E),E[1]],col)}
      }
    }
  }
  yield;
  const zebras=new Set(),zebraAt=[],humps=new Map();for(const e of [...elements,...prepared?.calm||[]])if(e.type==='node'&&/^(table|hump)$/.test(e.tags?.traffic_calming))humps.set(nodeKey(XZ(e.lon,e.lat)),e.tags.traffic_calming==='table'||e.tags.highway==='crossing'?3.1:2);for(const e of elements)if(e.type==='node'&&e.tags?.highway==='crossing'&&/marked|zebra|traffic_signals|uncontrolled/.test(e.tags.crossing||e.tags['crossing:markings']||'')){const p=XZ(e.lon,e.lat);zebras.add(nodeKey(p));if(Math.hypot(...p)<420)zebraAt.push(p)}
  /* oznakowanie poziome: urywa się przed skrzyżowaniem; na wlocie podporządkowanym linia warunkowego zatrzymania */
  // spis odcinków w kratkach 40 m: pytamy tylko o drogi w pobliżu, a nie o wszystkie (węzeł autostrady ma ich setki)
  const grid=(list,reach)=>{const G=new Map();for(const q of list){const m=q.w/2+reach,x0=Math.floor((Math.min(q.a[0],q.b[0])-m)/40),x1=Math.floor((Math.max(q.a[0],q.b[0])+m)/40),z0=Math.floor((Math.min(q.a[1],q.b[1])-m)/40),z1=Math.floor((Math.max(q.a[1],q.b[1])+m)/40);
    for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){const k=i*4096+j;G.has(k)?G.get(k).push(q):G.set(k,[q])}}const none=[];return p=>G.get(Math.floor(p[0]/40)*4096+Math.floor(p[1]/40))||none};
  const waysAt=grid(roadList,14);
  const by=(q,p,m)=>Math.min(q.a[0],q.b[0])-m<p[0]&&Math.max(q.a[0],q.b[0])+m>p[0]&&Math.min(q.a[1],q.b[1])-m<p[1]&&Math.max(q.a[1],q.b[1])+m>p[1]; // szybkie odsianie dalekich odcinków
  // farba nie wchodzi na sąsiednią jezdnię: przy zjeździe linia krawędziowa autostrady otwiera się, a linie łącznicy zaczynają się dopiero obok
  const rampEdge=(r,v)=>v-(/^(motorway|trunk)_link$/.test(r.t.highway)?Math.max(.3,Math.min(1.4,v-r.s.lanes*2.25)):.3); // gdzie na łącznicy leży linia krawędziowa
  const covered=(p,h,r,skip)=>waysAt(p).some(q=>{const o=q.road;if(o===r||skip?.has(o)||!(o.main||/_link$/.test(o.t.highway))||o.sec?.kit&&r.sec?.kit)return false;let m=o.half-(o.sec?.kit?-.1:/_link$/.test(o.t.highway)?.28:.45);if(o.grow?.length)for(const g of o.grow){const e=g.end?o.pts.at(-1):o.pts[0];if(Math.hypot(p[0]-e[0],p[1]-e[1])<g.to)m=Math.max(m,g.r)}if(!by(q,p,m))return false;const g=segDist(p,q.a,q.b);if(g.d>=m)return false;const l=Math.hypot(q.b[0]-q.a[0],q.b[1]-q.a[1])||1;return Math.abs(q.ha+(q.hb-q.ha)*Math.hypot(g.q[0]-q.a[0],g.q[1]-q.a[1])/l-h)<1.2});
  const line=(r,off,w,from=0,to=1e9)=>{ // linia o odsunięciu podanym w każdym punkcie, z przerwami na sąsiednich jezdniach
    const T=r.t2,c=measure(T.pts),A=offsetOf(T.pts,off.map(v=>v-w/2)),B=offsetOf(T.pts,off.map(v=>v+w/2));
    for(let i=1;i<T.pts.length;i++){if(c[i]<from||c[i-1]>to||Math.abs(off[i]-off[i-1])>.8)continue;const m=[(A[i-1][0]+B[i][0])/2,(A[i-1][1]+B[i][1])/2],h0=liftOn(r,c[i-1]),h1=liftOn(r,c[i]);if(Math.hypot(...m)>(r.sec?.kit?560:430)||covered(m,(h0+h1)/2,r))continue;(h0>.02||h1>.02?paintUp:paint).quad([A[i-1][0],.09+h0,A[i-1][1]],[A[i][0],.09+h1,A[i][1]],[B[i][0],.09+h1,B[i][1]],[B[i-1][0],.09+h0,B[i-1][1]],PAINT)}
  };
  for(const r of drawn){
    if(r.sec){ // autostrada i odcinki z opisanym położeniem pasów
      const c=r.sec,T=r.t2,n=r.s.lanes,ew=c.kit?.24:.14;if(++step%4===0)yield;
      line(r,T.l.map(v=>-(v-c.sl-(c.sl?0:.3))),ew);{const gc=measure(T.pts),sr=i=>{for(const g of r.grow||[])if((g.end?gc.at(-1)-gc[i]:gc[i])<=g.to)return g.sr;return c.sr};line(r,T.r.map((v,i)=>v-sr(i)-(sr(i)?0:.3)),ew)}
      const cum=r.cum,tc=measure(T.pts);for(let i=1;i<n;i++){const off=c.lane-c.hl+i*c.lw,exit=c.aux&&i===n-c.aux,[dash,gap,w]=exit?[4,4,.24]:c.kit?[4,12,.14]:[3,6,.13];
        for(let a=2;a<cum.at(-1)-1;a+=dash+gap){let k=1;while(k<tc.length-1&&tc[k]<a)k++;if(off>T.r[k]-c.sr-1.2||off<-(T.l[k]-c.sl-1.2))continue;const [p]=slice(r.pts,a+dash/2,a+dash/2,cum);if(!p||Math.hypot(...p)>(c.kit?540:380)||!c.kit&&covered([p[0]+(T.pts[k][1]-T.pts[k-1][1])/(tc[k]-tc[k-1]||1)*-off,p[1]+(T.pts[k][0]-T.pts[k-1][0])/(tc[k]-tc[k-1]||1)*off],liftOn(r,a),r))continue;lay(r,paint,a,Math.min(cum.at(-1),a+dash),off,w,.09,PAINT)}}
      for(const g of r.grow||[]){const L=cum.at(-1),a=g.end?L-g.to:0,b=g.end?L:g.to;for(let v=a;v<b-1;v+=8)lay(r,paint,v,Math.min(b,v+4),c.lane+c.hl,.24,.09,PAINT)} // gruba linia przerywana między pasem ruchu a łącznicą, która już jest pasem
      if(!r.info)r.info=laneInfo(r.t,r.s);
    }
    const {pts,t,s,half}=r,ramp=s.lanes===1&&s.main&&/_link$/.test(t.highway);if(s.service||r.sec||s.lanes<2&&!ramp)continue; // łącznica ma same linie krawędziowe
    if(/_link$/.test(t.highway)&&(s.oneway||/^(motorway|trunk)/.test(t.highway))){ // łącznice: linie krawędziowe giną tam, gdzie łącznica wchodzi na inną jezdnię
      const T=r.t2;for(const d of [-1,1])line(r,T.half.map(v=>d*rampEdge(r,v)),.14);const lw=s.w/s.lanes; // szeroka łącznica: pas 4,5 m, reszta to opaskifor(let i=1;i<s.lanes;i++)for(let a=2;a<r.cum.at(-1)-1;a+=9){const [p]=slice(pts,a+1.5,a+1.5,r.cum);if(!p||Math.hypot(...p)>380||covered([p[0],p[1]],liftOn(r,a),r))continue;lay(r,paint,a,Math.min(r.cum.at(-1),a+3),-half+i*lw,.13,.09,PAINT)}
      continue;
    }
    if(++step%8===0)yield;
    const cum=measure(pts),total=cum.at(-1),cut=r.t2.cut,on=[ahead(r,pts[0]),ahead(r,pts.at(-1))],gaps=[0,1].filter(e=>!on[e]).map(e=>e?[total-Math.max(1.5,cut[1]),total+1]:[-1,Math.max(1.5,cut[0])]),side={'-1':gaps.slice(),1:gaps.slice()},hard=gaps.slice(); // gaps: wszystkie linie, side: krawędzie, hard: linie ciągłe w osi
    // po wewnętrznej stronie załamania krawędzie dwóch odcinków by się przecięły: każda kończy się w miejscu spotkania
    on.forEach((q,e)=>{if(!q)return;const p=pts.at(-e),d=away(r,p),fwd=e?[-d[0],-d[1]]:d,R=[-fwd[1],fwd[0]],list=q.next?[q.next]:r===q.split.whole?q.split.pair:[q.split.whole];
      for(const o of list){const w=away(o,p),turn=Math.acos(clamp(-facing(d,w),-1,1)),lean=w[0]*R[0]+w[1]*R[1];if(turn<.05||turn>1.3)continue;const k=Math.max(half,o.half)*Math.tan(turn/2);side[lean>0?1:-1].push(e?[total-k,total+1]:[-1,k])}});
    pts.forEach((p,i)=>{
      const n=nodes.get(nodeKey(p));if(!n)return;
      const go=i===0?on[0]:i===pts.length-1?on[1]:null,kin=go?.split?[go.split.whole,...go.split.pair]:go?[go.next]:[],others=n.arms.filter(a=>a.road!==r&&!a.road.s.service&&!kin.includes(a.road));if(!others.length)return;
      if(r.main&&(go||i>0&&i<pts.length-1)&&!others.some(a=>a.main)){ // wlot bocznej ulicy: przerywa się tylko krawędź po jej stronie, oś biegnie dalej
        const q=pts[i+1]||p,o=pts[i-1]||p,l=Math.hypot(q[0]-o[0],q[1]-o[1])||1,u=[(q[0]-o[0])/l,(q[1]-o[1])/l];
        for(const a of others){const k=a.half+3.2,g=[cum[i]-k,cum[i]+k];side[a.d[0]*-u[1]+a.d[1]*u[0]>0?1:-1].push(g);hard.push(g)}return;
      }
      const reach=Math.max(...others.map(a=>a.half))+3.2;{const g=[cum[i]-reach,cum[i]+reach];gaps.push(g);side[1].push(g);side[-1].push(g);hard.push(g)}
      if(r.main||!others.some(a=>a.main)||t.junction==='roundabout')return;
      for(const dir of [1,-1]){ // dir: kierunek dojazdu do węzła wzdłuż łamanej
        const at=cum[i]-dir*reach;if(at<1||at>total-1||s.oneway&&dir!==(t.oneway==='-1'?-1:1))continue;
        const [a,b]=slice(pts,at-.18,at+.18,cum),l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,u=[(b[0]-a[0])/l,(b[1]-a[1])/l],q=[-u[1]*dir,u[0]*dir];
        for(let o=s.oneway?-half+.35:.35;o<half-.5;o+=.9)strip(r.high?paintUp:paint,[a[0]+q[0]*(o+.28),a[1]+q[1]*(o+.28)],[b[0]+q[0]*(o+.28),b[1]+q[1]*(o+.28)],0,.55,.09+liftOn(r,at),PAINT);
      }
    });
    const cross=[];pts.forEach((p,i)=>{if(zebras.has(nodeKey(p)))cross.push(cum[i])});const raisedAt=pts.flatMap((p,i)=>humps.has(nodeKey(p))?[[cum[i]-humps.get(nodeKey(p)),cum[i]+humps.get(nodeKey(p))]]:[]);
    const walkers=[...cross.map(c=>[c-2.4,c+2.4]),...raisedAt],open=without(total,hard),spans=without(total,[...gaps,...walkers]),solid=without(total,[...hard,...walkers]); // przez pasy dla pieszych linie nie idą
    // linia o zmiennym odsunięciu: off(metr) → odległość od osi; pomija miejsca leżące na innej jezdni
    const stroke=(a,b,off,w,mesh=paint,y=.09,color=PAINT,skip=null,bit=3)=>{const n=Math.max(1,Math.ceil((b-a)/bit)),c=Array.from({length:n+1},(_,i)=>a+(b-a)*i/n),P=c.map(v=>slice(pts,v,v,cum)[0]);if(P.some(p=>!p))return;
      const A=offsetOf(P,c.map(v=>off(v)-w/2)),B=offsetOf(P,c.map(v=>off(v)+w/2));for(let i=1;i<=n;i++){const h0=liftOn(r,c[i-1]),h1=liftOn(r,c[i]);if(skip&&covered([(A[i-1][0]+B[i][0])/2,(A[i-1][1]+B[i][1])/2],(h0+h1)/2,r,skip))continue;(h0>.02||h1>.02?UP.get(mesh)||mesh:mesh).quad([A[i-1][0],y+h0,A[i-1][1]],[A[i][0],y+h1,A[i][1]],[B[i][0],y+h1,B[i][1]],[B[i-1][0],y+h0,B[i-1][1]],color)}};
    const T2=r.t2,tc=measure(T2.pts),rim=(d,v)=>{const A=d>0?T2.r:T2.l;let i=1;while(i<tc.length-1&&tc[i]<v)i++;const t=Math.max(0,Math.min(1,(v-tc[i-1])/(tc[i]-tc[i-1]||1)));return d*(A[i-1]+(A[i]-A[i-1])*t)},kin=new Set(on.flatMap(q=>q?.next?[q.next]:[])); // przy rozdzieleniu linie jezdni znikają tam, gdzie leżą na drugiej jezdni
    if(s.main)for(const d of [1,-1])for(const [a,b] of without(total,side[d].map(g=>[g[0]-3,g[1]+3])))stroke(a,b,v=>rim(d,v)-d*.14,.28,asphalt,.058,'#3d3e43',kin); // rynsztok urywa się przed łukiem
    if(!s.main){if(!s.oneway&&s.w>=5.2)mark(r,spans.filter(([a,b])=>b-a>25),0,1.6,5.5,.09);continue} // osiedlowe: ledwo zaznaczona oś
    const lw=s.w/s.lanes,info=laneInfo(t,s);
    for(const d of [-1,1])for(const g of pulled(r,d,cum)){side[d].push(g);for(let v=g[0];v<g[1]-.6;v+=2)stroke(v,Math.min(g[1],v+1),v=>rim(d,v)-d*.12,.24)} // wjazd do zatoki: linia przerywana
    for(const d of [-1,1])for(const [a,b] of without(total,[...side[d],...walkers]))stroke(a,b,v=>rim(d,v)-d*.3,.12,paint,.09,PAINT,kin);
    // linie na styku odcinków (pasy.js): zmiana położenia jest krótka i prosta, tak jak maluje się ją na drodze
    const specOf=(q,f)=>({n:q.s.lanes,lw:q.s.w/q.s.lanes,half:q.half,back:f.fwd+f.back===q.s.lanes?f.back:0,oneway:q.s.oneway,turnF:f.turnF,turnB:f.turnB}),spec=specOf(r,info);
    const beside=on.map((q,e)=>{const o=q?.next;if(!o||o.sec||o.s.service||o.s.oneway!==s.oneway)return null;const same=nodeKey(e?o.pts[0]:o.pts.at(-1))===nodeKey(e?pts.at(-1):pts[0]);if(!same&&s.oneway)return null;const f=specOf(o,laneInfo(o.t,o.s));return same?f:flipSpec(f)});
    const plans=Array.from({length:s.lanes-1},(_,k)=>linePlan(spec,beside,total,k+1)),mid=!s.oneway&&info.fwd+info.back===s.lanes?info.back:0;
    for(let i=1;i<s.lanes;i++){
      const plan=plans[i-1],axis=plans[mid-1];
      if(mid&&i===mid&&s.lanes>=3||!s.oneway&&t.overtaking==='no'&&s.lanes===2){for(const [a,b] of solid)for(const k of [-.14,.14])stroke(a,b,v=>plan.at(v)+k,.13,paint,.09,PAINT,null,plan.moves?1.5:6);continue}
      const gap=s.oneway?6:4.5,fore=s.oneway||mid&&i>mid?1:mid&&i<mid?-1:0,turns=fore>0?info.turnF:fore<0?info.turnB:null,told=turns&&turns.length===(fore>0?info.fwd:info.back);
      const clear=v=>!(plan.ends[0]&&v<total/2||plan.ends[1]&&v>=total/2)||!axis||axis===plan||Math.abs(axis.at(v)-plan.at(v))>1.5&&Math.sign(axis.at(v)-plan.at(v))===Math.sign(axis.own-plan.own); // linia pasa ustępuje przesuwającej się osi
      for(const [a,b] of spans){
        // między pasami do różnych kierunków tuż przed skrzyżowaniem linia jest ciągła
        const stop=told&&b-a>12&&(fore>0?b<total-.5:a>.5)?Math.min(18,(b-a)*.6):0,lo=fore<0?a+stop:a,hi=fore>0?b-stop:b;
        if(stop){const [c,d]=fore>0?[hi,b]:[a,lo];if(clear((c+d)/2))stroke(c,d,plan.at,.13)}
        for(let v=lo;v<hi-.8;v+=3+gap)if(clear(v+1.5))stroke(v,Math.min(hi,v+3),plan.at,.13);
      }
    }
    if(open.length)for(const [turns,count,dir] of [[info.turnF,info.fwd,1],[info.turnB,info.back,-1]]){ // strzałki z turn:lanes, tylko gdy opis zgadza się z liczbą pasów
      if(!turns||turns.length!==count)continue;
      const [a,b]=arrowRoom(...(dir>0?open.at(-1):open[0]),total,plans);
      for(const d of arrowSpots(b-a)){
        let m=dir>0?a+d:b-d;const c=cross.find(c=>(c-m)*dir>-3&&(c-m)*dir<9);if(c!==undefined)m=c-9*dir;if(m<a+1||m>b-1)continue; // strzałka staje przed pasami
        const [p,q]=slice(pts,m-.5,m+.5,cum);if(!q||Math.hypot(...p)>330)continue;
        const l=Math.hypot(q[0]-p[0],q[1]-p[1])||1,u=[(q[0]-p[0])/l*dir,(q[1]-p[1])/l*dir],R=[-u[1],u[0]],h=liftOn(r,m),k=Math.min(1,lw/3);
        turns.forEach((dirs,i)=>{const off=half-lw*(count-i-.5);for(const poly of arrowShape(dirs)){const P=poly.map(([x,y])=>[p[0]+R[0]*(off+x*k)+u[0]*y,.091+h,p[1]+R[1]*(off+x*k)+u[1]*y]);for(let n=2;n<P.length;n++)(h>.02?paintUp:paint).tri(P[0],P[n-1],P[n],PAINT)}});
      }
    }
  }

  /* rozjazd: klin między jezdnią a łącznicą jest wyłączony z ruchu, więc dostaje asfalt i ukośne pasy */
  for(const r of drawn){
    if(!/_link$/.test(r.t.highway)||!r.s.oneway||r.bridge)continue;if(++step%4===0)yield;
    for(const end of [0,1]){
      const node=end?r.pts.at(-1):r.pts[0],key=node.key??nodeKey(node);if(Math.hypot(...node)>520)continue;
      for(const o of drawn){
        if(o===r||!o.s.oneway||o.s.service||!o.pts.some(p=>(p.key??nodeKey(p))===key)||/_link$/.test(o.t.highway)&&drawn.indexOf(o)<drawn.indexOf(r)&&(end?o.pts.at(-1):o.pts[0])===node)continue;
        if(/_link$/.test(o.t.highway)&&(o.pts.at(-1).key??nodeKey(o.pts.at(-1)))===(end?'':key))continue; // poprzedni odcinek tej samej łącznicy
        if(/_link$/.test(o.t.highway)&&end&&(o.pts[0].key??nodeKey(o.pts[0]))===key)continue;
        const T=r.t2,tc=measure(T.pts),L=tc.at(-1),S=[];let side=0;
        for(let d=2;d<Math.min(L,190);d+=2){
          const s=end?L-d:d;let k=1;while(k<tc.length-1&&tc[k]<s)k++;const a=T.pts[k-1],b=T.pts[k],l=tc[k]-tc[k-1]||1,t=(s-tc[k-1])/l,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],u=[(b[0]-a[0])/l,(b[1]-a[1])/l],half=T.half[k-1]+(T.half[k]-T.half[k-1])*t;
          let g=null,at=0,gi=1;for(let i=1;i<o.pts.length;i++){const q=segDist(p,o.pts[i-1],o.pts[i]);if(!g||q.d<g.d){g=q;gi=i}}
          if(u[0]*g.u[0]+u[1]*g.u[1]<.8)break;const R=[-g.u[1],g.u[0]],e=(p[0]-g.q[0])*R[0]+(p[1]-g.q[1])*R[1];if(Math.abs(g.d-Math.abs(e))>.6)break; // koniec tamtego odcinka
          if(Math.abs(e)>1)side=Math.sign(e);if(!side)continue;
          const off=o.sec?o.sec.lane+side*o.sec.hl:side*rampEdge(o,o.half),Q=[p[0]+u[1]*side*rampEdge(r,half),p[1]-u[0]*side*rampEdge(r,half)],gap=((Q[0]-g.q[0])*R[0]+(Q[1]-g.q[1])*R[1]-off)*side;
          if(gap>5.5)break;if(gap<.3)continue;
          at=o.cum[gi-1]+Math.hypot(g.q[0]-o.pts[gi-1][0],g.q[1]-o.pts[gi-1][1]);const h0=liftOn(o,at),h1=liftOn(r,s*(r.cum.at(-1)/L));if(Math.abs(h0-h1)>.8)break;
          S.push({M:[g.q[0]+R[0]*off,g.q[1]+R[1]*off],Q,h0,h1,gap});
        }
        if(S.length<3)continue;audit.gores=(audit.gores||0)+1;const hard=drawn.some(o=>o.sec?.kit&&o.color===CONCRETE);
        const put=(mesh,a,b,c,d,y,col)=>{const up=Math.max(a[2],b[2],c[2],d[2])>.02;(up?UP.get(mesh):mesh).quad([a[0],y+a[2],a[1]],[b[0],y+b[2],b[1]],[c[0],y+c[2],c[1]],[d[0],y+d[2],d[1]],col)},M=i=>[...S[i].M,S[i].h0],Q=i=>[...S[i].Q,S[i].h1],mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
        for(let i=1;i<S.length;i++){
          put(asphalt,M(i-1),M(i),Q(i),Q(i-1),.0585,hard?CONCRETE:'#4e4f55');
          const w=i=>mix(Q(i),M(i),Math.min(.9,.16/S[i].gap));put(paint,Q(i-1),Q(i),w(i),w(i-1),.091,PAINT); // krawędź łącznicy w klinie
          if(i%2===0&&i+1<S.length&&S[i].gap>.7)put(paint,mix(M(i-1),M(i),0),mix(M(i-1),M(i),.32),mix(Q(i),Q(i+1),.32),Q(i),.0905,PAINT);
        }
      }
    }
  }
  yield;
  /* konstrukcja: płyta, balustrady, podpory, przyczółki, skarpy najazdów */
  const lowAt=grid(roadList.filter(q=>!q.bridge||q.ha<9),14),deckSolid=new Mesher(true),banks=new Mesher(true),STONE='#6f7072',DARK='#4b4d50',GRASS='#626b50';
  const onLower=(p,m,top)=>lowAt(p).some(q=>Math.max(q.ha,q.hb)<top-2.5&&by(q,p,q.w/2+m)&&segDist(p,q.a,q.b).d<q.w/2+m);
  const refl=new Mesher(false),reflector=(p,y,c='#ffb52e')=>{for(const [dx,dz] of [[.09,0],[0,.09]])refl.quad([p[0]-dx,y,p[1]-dz],[p[0]+dx,y,p[1]+dz],[p[0]+dx,y+.13,p[1]+dz],[p[0]-dx,y+.13,p[1]-dz],c)};
  const flank=(P,o0,o1,y0,y1,color)=>{const A=offsetOf(P,o0),B=offsetOf(P,o1);for(let i=1;i<P.length;i++)deckSolid.quad([A[i-1][0],y0[i-1],A[i-1][1]],[A[i][0],y0[i],A[i][1]],[B[i][0],y1[i],B[i][1]],[B[i-1][0],y1[i-1],B[i-1][1]],color)};
  // bariera nie stoi na cudzej jezdni: przy zjeździe i wjeździe urywa się i zaczyna dopiero za nim
  const onWay=(p,y,me)=>waysAt(p).some(q=>{const m=q.w/2+(q.kit?1.3:.55);if(q.road===me||!by(q,p,m))return false;const g=segDist(p,q.a,q.b);if(g.d>m)return false;const l=Math.hypot(q.b[0]-q.a[0],q.b[1]-q.a[1])||1,t=Math.hypot(g.q[0]-q.a[0],g.q[1]-q.a[1])/l;return Math.abs(q.ha+(q.hb-q.ha)*t-y)<1.7});
  const guarded=(P,h,off,me)=>{
    if(P.length<2||measure(P).at(-1)<1)return;
    const c=measure(P),F=thick(P,3),fc=measure(F),H=fc.map(v=>heightAlong(c,h,v*c.at(-1)/(fc.at(-1)||1))),E=offsetOf(F,off);let run=[];const flush=()=>{if(run.length>2)rails(run.map(i=>F[i]),run.map(i=>H[i]),off);run=[]};
    E.forEach((p,i)=>onWay(p,H[i],me)?flush():run.push(i));flush();
  };
  const rails=(P,h,off,posts=true)=>{
    const c=measure(P),L=c.at(-1),E=offsetOf(P,off);
    flank(P,off,off,h.map(v=>v+.04),h.map(v=>v+.34),'#8b8d8e');
    for(const [a,b] of [[1.02,1.12],[.62,.68]])flank(P,off,off,h.map(v=>v+a),h.map(v=>v+b),'#9aa0a4');
    if(posts)for(let s=.4;s<L;s+=2.5){const p=slice(E,s*measure(E).at(-1)/L,s*measure(E).at(-1)/L)[0],y=heightAlong(c,h,s);deckSolid.quad([p[0]-.05,y+.3,p[1]-.05],[p[0]+.05,y+.3,p[1]+.05],[p[0]+.05,y+1.12,p[1]+.05],[p[0]-.05,y+1.12,p[1]-.05],'#8b9094');if(look.retro&&Math.round(s/2.5)%3===0)reflector(p,y+.78)}
  };
  for(const w of decks){
    yield;
    const near=w.pts.some(p=>Math.hypot(...p)<540);if(!near)continue;
    audit.bridges.drawn++;
    const r=drawn.find(q=>q.ref==='way/'+w.e.id),extra=r&&(r.s.left||r.s.right)?2.3:.45,half=w.half+extra,P=w.pts,h=w.h,L=w.cum.at(-1),thick=Math.min(.95,Math.max(.35,Math.min(...h)-.1)),low=h.map(v=>v-thick);
    const top=h.map(v=>v+.02);
    flank(P,-half,half,top,top,STONE);flank(P,-half,half,low,low,DARK);for(const d of [-half,half])flank(P,d,d,low,h.map(v=>v+.1),STONE);
    if(w.walk&&!w.rail)flank(P,-w.half,w.half,h.map(v=>v+.05),h.map(v=>v+.05),'#8f8c86');
    if(w.rail)for(const d of [-.72,.72])flank(P,d-.05,d+.05,h.map(v=>v+.16),h.map(v=>v+.16),'#a3a7aa');
    if(w.rail&&/contact_line|yes/.test(w.e.tags.electrified||(w.e.tags.railway==='tram'?'yes':''))){ // sieć trakcyjna ciągnie się przez wiadukt
      const y=w.e.tags.railway==='tram'?5.5:5.6;flank(P,-.011,.011,h.map(v=>v+y),h.map(v=>v+y),'#3b3f44');flank(P,0,0,h.map(v=>v+y-.011),h.map(v=>v+y+.011),'#3b3f44');
      for(let s=12;s<L-4;s+=34){const [c]=slice(P,s,s,w.cum),[q]=slice(P,s+.5,s+.5,w.cum),l=Math.hypot(q[0]-c[0],q[1]-c[1])||1,n=[-(q[1]-c[1])/l,(q[0]-c[0])/l],o=half-.25,Y=heightAlong(w.cum,h,s);deckSolid.box(c[0]+n[0]*o,c[1]+n[1]*o,n,.2,.2,Y,Y+y+1.5,'#5b6167');deckSolid.box(c[0]+n[0]*o/2,c[1]+n[1]*o/2,n,o+.3,.07,Y+y+.5,Y+y+.57,'#5b6167')}
    }
    if(look.bridgeDetail)for(const d of [-1,1])guarded(P,h,d*(half-.12),r);
    // podpory co ok. 22 m, nigdy na jezdni pod spodem
    if(look.bridgeDetail&&L>26)for(let n=Math.max(1,Math.round(L/22)-1),k=1;k<=n;k++)for(const shift of [0,3,-3,6,-6,9,-9]){
      const s=L*k/(n+1)+shift;if(s<4||s>L-4)continue;
      const [c]=slice(P,s,s,w.cum),[q]=slice(P,s+.5,s+.5,w.cum),l=Math.hypot(q[0]-c[0],q[1]-c[1])||1,u=[(q[0]-c[0])/l,(q[1]-c[1])/l],y=heightAlong(w.cum,h,s)-thick,feet=half>4.6?[-half*.55,half*.55]:[0],at=d=>[c[0]-u[1]*d,c[1]+u[0]*d];
      if(y<1.2||feet.some(d=>onLower(at(d),1.1,y)))continue;
      deckSolid.box(c[0],c[1],u,1.2,half*2-.8,y-.7,y,STONE);for(const d of feet){const f=at(d);deckSolid.box(f[0],f[1],u,.95,1.15,0,y-.6,'#7d7e7f')}
      break;
    }
    for(const [i,j] of [[0,1],[P.length-1,P.length-2]]){ // przyczółek tylko tam, gdzie most się kończy
      if(decks.some(o=>o!==w&&[o.pts[0],o.pts.at(-1)].some(q=>nodeKey(q)===nodeKey(P[i]))))continue;
      const l=Math.hypot(P[j][0]-P[i][0],P[j][1]-P[i][1])||1;
      if(!w.walk&&!w.rail){const n=[-(P[j][1]-P[i][1])/l*(w.half-.1),(P[j][0]-P[i][0])/l*(w.half-.1)];strip(paintUp,[P[i][0]-n[0],P[i][1]-n[1]],[P[i][0]+n[0],P[i][1]+n[1]],0,.18,.088+h[i],'#2c2d30')} // dylatacja
      deckSolid.box(P[i][0],P[i][1],[(P[j][0]-P[i][0])/l,(P[j][1]-P[i][1])/l],1,half*2,0,low[i],'#7d7e7f');
    }
  }
  // sąsiednia jezdnia na podobnej wysokości: teren między nimi jest wypełniony, zamiast dwóch krzyżujących się skarp
  const highRoads=roadList.filter(q=>q.ha>.02||q.hb>.02),highAt=grid(highRoads,40);
  const beside=(r,p,n,h)=>{let g=1e9;for(const q of highAt(p)){if(q.road===r||Math.max(q.ha,q.hb)<h*.45||!by(q,p,h*3.2+q.w/2+2))continue;const s=segDist(p,q.a,q.b);if((s.q[0]-p[0])*n[0]+(s.q[1]-p[1])*n[1]<s.d*.5)continue;g=Math.min(g,Math.max(0,s.d-q.w/2))}return g};
  for(const r of drawn){ // najazdy: skarpa, a obok innej drogi pionowa ściana oporowa
    if(!r.high||r.bridge)continue;
    for(const dir of [-1,1]){
      const m=r.half+(dir>0?r.s.right:r.s.left?1:0)*2.2+.35,rim=offsetOf(r.pts,dir*m),lip=offsetOf(r.pts,dir*(r.half-.3)),way=rim.map((q,i)=>{const x=q[0]-r.pts[i][0],z=q[1]-r.pts[i][1],l=Math.hypot(x,z)||1;return [x/l,z/l]}); // wspólny kierunek w punkcie: na łuku kawałki skarpy stykają się bez szpar
      for(let i=1;i<r.pts.length;i++){
        const a=r.h[i-1],b=r.h[i];if(a<.05&&b<.05)continue;
        if(++step%3===0)yield;
        const P=[r.pts[i-1],r.pts[i]],E=[rim[i-1],rim[i]],V=[way[i-1],way[i]],l=Math.hypot(P[1][0]-P[0][0],P[1][1]-P[0][1])||1,n=[-(P[1][1]-P[0][1])/l*dir,(P[1][0]-P[0][0])/l*dir],h=Math.max(a,b),mid=[(E[0][0]+E[1][0])/2+n[0]*h*.75,(E[0][1]+E[1][1])/2+n[1]*h*.75];
        const busy=waysAt(mid).some(q=>Math.max(q.ha,q.hb)<h-.3&&by(q,mid,q.w/2+h)&&segDist(mid,q.a,q.b).d<q.w/2+h*.75)||houseAt(mid),k=busy?.02:1.5,joint=highAt(E[0]).some(q=>q.a!==P[0]&&q.b!==P[1]&&q.ha>.02&&Math.abs(q.ha-h)<1&&by(q,E[0],q.w/2+12)&&segDist([(E[0][0]+E[1][0])/2+n[0]*.6,(E[0][1]+E[1][1])/2+n[1]*.6],q.a,q.b).d<q.w/2);
        const gap=beside(r,[(E[0][0]+E[1][0])/2,(E[0][1]+E[1][1])/2],n,h);
        if(!joint&&gap<h*3.2+1){const d=gap/2+.05,c=[lip[i-1],lip[i]],q=(v,y)=>[E[v][0]+V[v][0]*d,Math.max(-.05,y-Math.min(.5,gap*.12)),E[v][1]+V[v][1]*d];
          deckSolid.quad([c[0][0],a+.02,c[0][1]],[c[1][0],b+.02,c[1][1]],[E[1][0],b+.02,E[1][1]],[E[0][0],a+.02,E[0][1]],'#6b6b64');banks.quad([E[0][0],a+.02,E[0][1]],[E[1][0],b+.02,E[1][1]],q(1,b),q(0,a),GRASS);continue}
        if(joint)continue; // tu odchodzi inna droga na tej samej wysokości
        const F=[[E[0][0]+V[0][0]*a*k,E[0][1]+V[0][1]*a*k],[E[1][0]+V[1][0]*b*k,E[1][1]+V[1][1]*b*k]],c=[lip[i-1],lip[i]];
        deckSolid.quad([c[0][0],a+.02,c[0][1]],[c[1][0],b+.02,c[1][1]],[E[1][0],b+.02,E[1][1]],[E[0][0],a+.02,E[0][1]],'#77766f');
        (busy?deckSolid:banks).quad([E[0][0],a+.02,E[0][1]],[E[1][0],b+.02,E[1][1]],[F[1][0],-.05,F[1][1]],[F[0][0],-.05,F[0][1]],busy?'#7d7e7f':GRASS);
      }
      // bariera na wysokim nasypie
      if(!look.bridgeDetail)continue;let run=[];const flush=()=>{if(run.length>1)guarded(run.map(i=>r.pts[i]),run.map(i=>r.h[i]),dir*(m-.15),r);run=[]};
      r.pts.forEach((p,i)=>{r.h[i]>2.2&&!nodes.has(nodeKey(p))?run.push(i):flush()});flush();
    }
  }
  // wysokość jezdni przy punkcie: dla sygnalizatorów i przejść na najeździe
  const riseAt=p=>{let best=null;for(const q of highAt(p)){if(!by(q,p,q.w/2+4))continue;const g=segDist(p,q.a,q.b),d=g.d-q.w/2;if(d<3&&(!best||d<best.d)){const l=Math.hypot(q.b[0]-q.a[0],q.b[1]-q.a[1])||1,t=Math.hypot(g.q[0]-q.a[0],g.q[1]-q.a[1])/l;best={d,h:q.ha+(q.hb-q.ha)*t,bridge:q.bridge}}}return best&&!(best.bridge&&onLower(p,3,best.h))?best.h:0};
  const raised=(h,draw)=>{solid.dy=glow.dy=h;draw();solid.dy=glow.dy=0};
  for(const q of areas){ // prawdziwy obrys nawierzchni z area:highway
    const col=/^(footway|pedestrian|path|cycleway)$/.test(q.kind)?'#a5a29c':/^(traffic_island|emergency)$/.test(q.kind)?'#a9a6a0':'#4e4f55',m=/^(footway|pedestrian|path|cycleway|traffic_island|emergency)$/.test(q.kind)?walk:asphalt;
    if(++step%10===0)yield;const P=orient(q.ring);for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(P.map(v=>new THREE.Vector2(v[0],v[1])),[]))m.tri([P[i][0],.052,P[i][1]],[P[k][0],.052,P[k][1]],[P[j][0],.052,P[j][1]],col);
  }

  /* sygnalizatory: przy prawej krawędzi, jeden na wlot */
  const lightsAt=[];for(const s of placeSignals(signalNodes,driveWays)){raised(riseAt(s.p),()=>signalPole(s.p,s.u));lightsAt.push({p:s.p,kind:'światła'});
    // linia zatrzymania w poprzek pasów tego kierunku, przed pasami dla pieszych
    let road=null;for(const q of roadList){if(q.service)continue;const g=segDist(s.p,q.a,q.b);if(Math.abs(g.u[0]*s.u[0]+g.u[1]*s.u[1])>.9&&g.d<q.w/2+4&&(!road||g.d<road.g.d))road={q,g}}
    if(!road)continue;const {q,g}=road,u=s.u,R=[-u[1],u[0]];let c=g.q;
    for(const p of zebraAt){const d=(p[0]-c[0])*u[0]+(p[1]-c[1])*u[1];if(Math.abs((p[0]-c[0])*R[0]+(p[1]-c[1])*R[1])<q.w/2+1&&d>-3&&d<3.4){c=[c[0]+u[0]*(d-3.4),c[1]+u[1]*(d-3.4)]}}
    const left=q.oneway?-q.w/2+.3:.2,right=q.w/2-.35,h=riseAt(c);strip(h>.02?paintUp:paint,[c[0]+R[0]*left,c[1]+R[1]*left],[c[0]+R[0]*right,c[1]+R[1]*right],0,.45,.092+h,PAINT)}

  /* rynsztok, przejścia, znaki, bariery, auta w zatokach */
  const pole=(x,z,u,h)=>{solid.box(x,z,u,.07,.07,0,h,'#8d9298');solid.box(x,z,u,.2,.2,0,.09,'#77746e')}; // słupek w stopie betonowej
  // tarcza przykręcona do słupka: słupek sięga powyżej środka tarczy, z tyłu obejma
  const plates=new Map(),face=(x,y,z,n,w,tex)=>{ // wszystkie tarcze o tym samym wzorze to jedna siatka
    const o=plates.get(tex)||{p:[],t:[]};plates.set(tex,o);const r=[n[1]*w/2,-n[0]*w/2],h=w/2,P=[[x-r[0],y-h,z-r[1],0,0],[x+r[0],y-h,z+r[1],1,0],[x+r[0],y+h,z+r[1],1,1],[x-r[0],y+h,z-r[1],0,1]];
    for(const i of [0,1,2,0,2,3]){o.p.push(P[i][0],P[i][1],P[i][2]);o.t.push(P[i][3],P[i][4])}};
  const plate=(x,z,u,tex,y,size)=>{
    pole(x,z,u,y+size*.36);
    face(x-u[0]*.055,y+solid.dy,z-u[1]*.055,[-u[0],-u[1]],size,tex);
    face(x-u[0]*.045,y+solid.dy,z-u[1]*.045,[u[0],u[1]],size,backTex());
    for(const d of [-.2,.2])solid.box(x,z,u,.1,size*.34,y+d*size-.02,y+d*size+.02,'#777c82');
  };
  const signs=[...lightsAt],signAt=(p,u,half,tex,kind,gap,size)=>{
    if(strict)return; // położenia znaków dane nie podają
    const r=[-u[1],u[0]],q=[p[0]+r[0]*(half+1),p[1]+r[1]*(half+1)];
    if(Math.hypot(...q)>330||signs.some(o=>{const d=Math.hypot(o.p[0]-q[0],o.p[1]-q[1]);return d<(o.kind==='światła'?4:8)||o.kind===kind&&d<gap})||houseAt(q)||pushOff(q,streets,.5)?.[0]!==q[0])return;
    signs.push({p:q,kind});plate(q[0],q[1],u,tex,2.4,size);
  };
  /* znaki z danych: jeden słupek na miejsce, dwa znaki z jednego węzła wiszą pod sobą */
  const SIGN={limit:v=>limitTex(v),stop:stopTex,yield:yieldTex,priority:priorityTex,crossing:crossingTex,roundabout:c12Tex,noentry:noentryTex,oneway:onewayTex};
  for(const e of elements){
    const t=e.tags||{};if(e.type!=='node'||!t.traffic_sign&&!/^(stop|give_way)$/.test(t.highway||''))continue;
    if(++step%20===0)yield;
    const list=parseSign(t),at=XZ(e.lon,e.lat);if(!list.length||Math.hypot(...at)>360)continue;
    let road=null;for(const q of roadList){if(q.service)continue;const g=segDist(at,q.a,q.b);if(g.d<q.w/2+9&&(!road||g.d-q.w/2<road.g.d-road.half))road={g,half:q.w/2,oneway:q.oneway}}
    if(!road)continue;
    const {p,u}=mountSign(t,at,{...road.g,half:road.half,oneway:road.oneway}),h=riseAt(p);
    if(signs.some(o=>{const d=Math.hypot(o.p[0]-p[0],o.p[1]-p[1]);return d<1.2||o.kind===list[0].kind+(list[0].value||'')&&d<12&&o.u&&o.u[0]*u[0]+o.u[1]*u[1]>.7})||houseAt(p)||blocks(p)||h<.02&&underDeck(p,.4)){audit.signs.skipped++;continue}
    signs.push({p,u,kind:list[0].kind+(list[0].value||'')});audit.signs.data++;
    raised(h,()=>list.forEach((q,i)=>plate(p[0],p[1],u,SIGN[q.kind](q.value),2.5-(i?.82:0),q.kind==='stop'?.85:.78)));
  }
  // ograniczenie stawiamy tylko tam, gdzie się zmienia: ulica pocięta w danych na kawałki nie dostaje znaku na każdym
  const limits=new Map(),endKey=q=>q.lon.toFixed(6)+','+q.lat.toFixed(6);
  for(const e of elements)if(e.type==='way'&&e.tags?.highway&&e.tags.maxspeed&&e.geometry?.length>1)for(const q of [e.geometry[0],e.geometry.at(-1)]){const k=endKey(q);limits.has(k)?limits.get(k).push(e):limits.set(k,[e])}
  const repeated=e=>limits.get(endKey(e.geometry[0]))?.some(o=>o!==e&&o.tags.maxspeed===e.tags.maxspeed);
  const steel=(x,z,u,l)=>{for(const [y,k,w,c] of [[.46,.11,.1,'#a9afb5'],[.57,.09,.05,'#7f858b'],[.66,.11,.1,'#b4babf']])solid.box(x,z,u,l,w,y,y+k,c)}; // profil W: dwie fale i cień między nimi
  /* pas dzielący autostrady: bariera stoi tam z przepisów; gdy jest w danych, zostaje ta z danych */
  if(CONFIG.motorwayKit){
    const known=elements.filter(e=>e.type==='way'&&/guard_rail|jersey|concrete/.test(e.tags?.barrier||'')&&e.geometry).map(e=>e.geometry.map(q=>XZ(q.lon,q.lat)));
    const kitAt=grid(roadList.filter(q=>q.kit),30);
    for(const r of drawn)if(r.sec?.kit&&!r.bridge){
      const E=offsetOf(r.t2.pts,r.t2.l.map(v=>-(v+.55)));let odd=0;
      for(let i=1;i<E.length;i++){
        const a=E[i-1],b=E[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(l<.5||Math.hypot(...m)>380)continue;if(++step%30===0)yield;
        const u=[(b[0]-a[0])/l,(b[1]-a[1])/l],out=[u[1],-u[0]],h=riseAt(m);if(h>2.2)continue; // wyżej stoi już bariera nasypu
        if(!kitAt(m).some(q=>q.road!==r&&by(q,m,40)&&(()=>{const s=segDist(m,q.a,q.b),d=s.d-q.w/2;return d>-.2&&d<24&&(s.q[0]-m[0])*out[0]+(s.q[1]-m[1])*out[1]>0&&s.u[0]*u[0]+s.u[1]*u[1]<-.8})()))continue;
        if(known.some(w=>w.some((q,k)=>k&&Math.abs(q[0]-m[0])<200&&segDist(m,w[k-1],q).d<5))||waysAt(m).some(q=>q.road!==r&&by(q,m,q.w/2)&&segDist(m,q.a,q.b).d<q.w/2))continue;
        raised(h,()=>{steel(m[0],m[1],u,l);for(let d=0;d<l;d+=4)solid.box(a[0]+u[0]*d,a[1]+u[1]*d,u,.1,.1,0,.72,'#6e737a')});if(look.retro&&odd++%2===0)reflector(m,h+.79);
      }
    }
  }
  /* tablice nad autostradą: treść z mapy, miejsce na początku odcinka z tym opisem */
  if(look.signs){
    const put=(tex,P)=>{const o=plates.get(tex)||{p:[],t:[]};plates.set(tex,o);for(const i of [0,1,2,0,2,3]){o.p.push(...P[i]);o.t.push(...[[0,0],[1,0],[1,1],[0,1]][i])}};
    const beam=(a,b,y0,y1,d,u)=>{ // belka od a do b o grubości d wzdłuż jazdy
      const F=[a[0]-u[0]*d/2,a[1]-u[1]*d/2],G=[b[0]-u[0]*d/2,b[1]-u[1]*d/2],K=[a[0]+u[0]*d/2,a[1]+u[1]*d/2],M=[b[0]+u[0]*d/2,b[1]+u[1]*d/2],q=(p,r,c)=>put(steelTex(c),[[p[0],y0,p[1]],[r[0],y0,r[1]],[r[0],y1,r[1]],[p[0],y1,p[1]]]);
      q(F,G,'#8b9196');q(M,K,'#8b9196');q(K,F,'#6d7378');q(G,M,'#6d7378');put(steelTex('#5b6065'),[[K[0],y0,K[1]],[M[0],y0,M[1]],[G[0],y0,G[1]],[F[0],y0,F[1]]]);put(steelTex('#a3a8ac'),[[F[0],y1,F[1]],[G[0],y1,G[1]],[M[0],y1,M[1]],[K[0],y1,K[1]]])};
    const board=(c,R,u,w,h,y,tex)=>{const P=(s,v,o)=>[c[0]+R[0]*s-u[0]*o,v,c[1]+R[1]*s-u[1]*o];put(tex,[P(-w/2,y,.2),P(w/2,y,.2),P(w/2,y+h,.2),P(-w/2,y+h,.2)]);put(steelTex('#767c81'),[P(w/2,y,.14),P(-w/2,y,.14),P(-w/2,y+h,.14),P(w/2,y+h,.14)])};
    const onRoad=(q,me)=>waysAt(q).some(o=>o.road!==me&&by(o,q,o.w/2+.3)&&segDist(q,o.a,o.b).d<o.w/2+.3),done=[],starts=new Set();
    for(const r of drawn)if(/^(motorway|trunk)$/.test(r.t.highway))starts.add(nodeKey(r.pts[0])),r.pts.forEach(p=>starts.add(p.key??nodeKey(p)));
    for(const r of drawn){
      if(!/^(motorway|trunk)/.test(r.t.highway)||!r.s.oneway||r.bridge)continue;if(++step%6===0)yield;
      const total=r.cum.at(-1),G=gantryOf(r.t,r.s.lanes),B=!G&&/_link$/.test(r.t.highway)&&starts.has(r.pts[0].key??nodeKey(r.pts[0]))?exitBoard(r.t):null;if(!G&&!B||total<25)continue;
      const at=Math.min(total-6,G?28:20),[p,q]=slice(r.pts,at-.5,at+.5,r.cum);if(!q||Math.hypot(...p)>400)continue;
      const l=Math.hypot(q[0]-p[0],q[1]-p[1])||1,u=[(q[0]-p[0])/l,(q[1]-p[1])/l],R=[-u[1],u[0]],h=riseAt(p),lw=r.s.w/r.s.lanes,left=r.sec?r.sec.lane-r.sec.hl:-r.half,O=s=>[p[0]+R[0]*s,p[1]+R[1]*s],wide=r.half+(r.sec?Math.abs(r.sec.lane):0);
      const key=JSON.stringify(G||B);if(done.some(d=>d.key===key&&Math.hypot(d.p[0]-p[0],d.p[1]-p[1])<260||Math.hypot(d.p[0]-p[0],d.p[1]-p[1])<14))continue;done.push({key,p});audit.boards=(audit.boards||0)+1;
      if(B){const n=Math.min(4,B.length),w=4.4,hh=.95*n+.5,s=wide+.9+w/2;if(onRoad(O(s),r)||onRoad(O(s+w/2),r))continue;
        for(const k of [-.32,.32])beam(O(s+w*k-.07),O(s+w*k+.07),h,h+2+hh*.9,.14,u);board(O(s),R,u,w,hh,h+2,boardTex(w,hh,B,{arrow:null}));continue}
      const a=-wide-1.3,b=wide+1.5,legs=[a,b].filter(s=>!onRoad(O(s),r));if(!legs.length)continue;
      const tall=Math.min(5,Math.max(3,1.1*Math.max(...G.map(g=>g.rows.length))+1.4)),y=h+5.5;
      for(const s of legs)beam(O(s-.22),O(s+.22),h,y+tall*.62+.5,.42,u);
      for(const k of [.22,.62])beam(O(a),O(b),y+tall*k,y+tall*k+.34,.34,u);
      for(const g of G){const s0=left+g.from*lw,s1=left+(g.to+1)*lw,n=g.to-g.from+1,w=Math.min(11.5,Math.max(3.4,n*lw-.45));board(O((s0+s1)/2),R,u,w,tall,y,boardTex(+w.toFixed(1),+tall.toFixed(1),g.rows,{arrow:g.arrow,lanes:n}))}
    }
  }
  /* słupki prowadzące przy autostradzie, co 100 m: wynikają z przepisów, jak bariera w pasie dzielącym */
  if(CONFIG.motorwayKit)for(const r of drawn)if(r.sec?.kit&&!r.bridge)for(let s=50;s<r.cum.at(-1);s+=100){
    const [p,q]=slice(r.pts,s-.5,s+.5,r.cum);if(!q||Math.hypot(...p)>320)continue;const l=Math.hypot(q[0]-p[0],q[1]-p[1])||1,u=[(q[0]-p[0])/l,(q[1]-p[1])/l];let k=0;const tc=measure(r.t2.pts);while(k<tc.length-1&&tc[k]<s)k++;
    const o=r.t2.r[k]+.9,c=[p[0]-u[1]*o,p[1]+u[0]*o],h=riseAt(p);if(h>.3||waysAt(c).some(w=>w.road!==r&&by(w,c,w.w/2+.4)&&segDist(c,w.a,w.b).d<w.w/2+.4))continue;
    solid.box(c[0],c[1],u,.1,.13,0,.68,'#eceae4');solid.box(c[0],c[1],u,.105,.135,.68,.9,'#1c1e20');solid.box(c[0],c[1],u,.1,.13,.9,1.02,'#eceae4');if(look.retro)reflector(c,.74,'#e0301e');
  }
  /* tablice wskaźnikowe F-14: 300, 200 i 100 m przed początkiem pasa zjazdowego; odległości podają przepisy */
  if(CONFIG.motorwayKit){
    const prev=new Map();for(const r of drawn)if(r.sec?.kit)prev.set(nodeKey(r.pts.at(-1)),r);
    const bars=(n,bg)=>{const k=n+bg;return bars[k]||=(()=>{const c=document.createElement('canvas');c.width=64;c.height=192;const x=c.getContext('2d');x.fillStyle='#f4f4f1';x.fillRect(0,0,64,192);x.fillStyle=bg;x.fillRect(4,4,56,184);x.strokeStyle='#f4f4f1';x.lineWidth=17;for(let i=0;i<n;i++){const y=150-i*46-(3-n)*23;x.beginPath();x.moveTo(0,y+18);x.lineTo(64,y-18);x.stroke()}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.userData.board=true;return t})()};
    const put=(tex,P)=>{const o=plates.get(tex)||{p:[],t:[]};plates.set(tex,o);for(const i of [0,1,2,0,2,3]){o.p.push(...P[i]);o.t.push(...[[0,0],[1,0],[1,1],[0,1]][i])}},done=new Set();
    const leaving=r=>/(^|;)(slight_|sharp_)?right(;|$)/.test((r.t['turn:lanes']||'').split('|').at(-1));
    for(const first of drawn)if(first.sec?.kit&&leaving(first)){ // początek pasa zjazdowego: poprzedni odcinek jeszcze go nie ma
      let r=prev.get(nodeKey(first.pts[0]));if(!r||leaving(r)||done.has(first))continue;done.add(first);const ref=(first.t.ref||'').split(';')[0],bg=/^A/.test(ref)?'#0b4ea2':'#00713d';
      for(let n=1,back=0;n<=3&&r;){const L=r.cum.at(-1),v=L-(n*100-back);if(v<1){back+=L;r=prev.get(nodeKey(r.pts[0]));continue}
        const [p,q]=slice(r.pts,v-.5,v+.5,r.cum),l=Math.hypot(q[0]-p[0],q[1]-p[1])||1,u=[(q[0]-p[0])/l,(q[1]-p[1])/l],N=[-u[1],u[0]],tc=measure(r.t2.pts);let i=0;while(i<tc.length-1&&tc[i]<v)i++;
        const o=r.t2.r[i]+1.3,c=[p[0]+N[0]*o,p[1]+N[1]*o],h=liftOn(r,v);if(!r.bridge&&Math.hypot(...c)<380&&!waysAt(c).some(w=>w.road!==r&&by(w,c,w.w/2+.4)&&segDist(c,w.a,w.b).d<w.w/2+.4)){
          solid.box(c[0],c[1],u,.07,.07,h,h+2.7,'#8b9095');const A=[c[0]-u[0]*.06-N[0]*.35,c[1]-u[1]*.06-N[1]*.35],B=[A[0]+N[0]*.7,A[1]+N[1]*.7];put(bars(n,bg),[[A[0],h+.9,A[1]],[B[0],h+.9,B[1]],[B[0],h+3,B[1]],[A[0],h+3,A[1]]]);audit.markers=(audit.markers||0)+1}
        n++}
    }
  }
  /* progi zwalniające: węzeł leży na jezdni, a krótki odcinek drogi z takim opisem jest progiem na całej długości */
  const onTable=new Set(),calmed=[];{
    const list=calmNodes(elements,prepared?.calm).map(e=>({p:XZ(e.lon,e.lat),t:e.tags,len:0,id:e.id}));
    for(const r of drawn)if(r.t.traffic_calming&&r.cum.at(-1)<40&&!r.high){const L=r.cum.at(-1),[a]=slice(r.pts,L/2,L/2,r.cum);if(a)list.push({p:a,t:r.t,len:L,road:r})}
    const isCross=t=>t.highway==='crossing'&&t.crossing!=='unmarked'&&(!strict||/marked|zebra|traffic_signals|uncontrolled/.test(t.crossing||t['crossing:markings']||'')),crossAt=elements.filter(e=>e.type==='node'&&e.tags&&isCross(e.tags)).map(e=>({id:e.id,p:XZ(e.lon,e.lat)})),done=[];
    for(const q of list){
      const b=bumpOf(q.t,q.len),p=q.p;if(!b||Math.hypot(...p)>430||done.some(o=>Math.hypot(o[0]-p[0],o[1]-p[1])<(b.len+1)/2))continue;if(++step%6===0)yield;
      let w=null;for(const o of waysAt(p)){if(!by(o,p,2)||q.road&&o.road!==q.road)continue;const g=segDist(p,o.a,o.b),k=g.d+(o.service?.3:0);if(g.d<1.5&&(!w||k<w.k))w={k,o,u:g.u,c:g.q}}if(!w)continue;
      const arms=new Set(waysAt(p).filter(o=>!o.service&&by(o,p,.6)&&segDist(p,o.a,o.b).d<.5).map(o=>o.road));if(arms.size>2&&b.kind!=='cushion')continue; // całe skrzyżowanie wyniesione: tego kształtu mapa nie opisuje
      const cross=crossAt.filter(c=>Math.hypot(c.p[0]-w.c[0],c.p[1]-w.c[1])<b.len/2-.9).sort((a,c)=>Math.hypot(a.p[0]-w.c[0],a.p[1]-w.c[1])-Math.hypot(c.p[0]-w.c[0],c.p[1]-w.c[1]))[0],zebra=!!cross&&(b.kind==='table'||b.kind==='hump');
      if(zebra){onTable.add(cross.id);w.c=cross.p;if(b.kind==='hump'){b.kind='table';b.ramp=.8;b.len=Math.max(b.len,5.2)}}
      calmed.push({x:w.c[0],z:w.c[1],u:w.u,half:w.o.w/2,b});done.push(p);audit.bumps=(audit.bumps||0)+1;const u=w.u,v=[-u[1],u[0]],rise=riseAt(p),put={solid,block:walkUp,tar:asphaltUp,paint:paintUp};
      for(const {m,c,p:P} of bumpShape(b,{half:w.o.w/2,lanes:w.o.lanes>1?w.o.lanes:w.o.w>=4.6?2:1,zebra})){const Q=P.map(([s,x,y])=>[w.c[0]+u[0]*s+v[0]*x,.056+rise+y,w.c[1]+u[1]*s+v[1]*x]);Q.length>3?put[m].quad(...Q,c):put[m].tri(...Q,c)}
    }
  }
  for(const e of elements){
    const t=e.tags||{};
    if(e.type==='node'&&t.highway==='crossing'&&t.crossing!=='unmarked'){
      const p=XZ(e.lon,e.lat);if(Math.hypot(...p)>380)continue;
      const road=roadList.find(q=>!q.service&&segDist(p,q.a,q.b).d<1.5);if(!road||strict&&!/marked|zebra|traffic_signals|uncontrolled/.test(t.crossing||t['crossing:markings']||''))continue;
      const rise=riseAt(p);
      const u=segDist(p,road.a,road.b).u,r=[-u[1],u[0]];
      if(!onTable.has(e.id))for(let k=-road.w/2+.5;k<road.w/2-.3;k+=1){const c=[p[0]+r[0]*k,p[1]+r[1]*k];strip(rise>.02?paintUp:paint,[c[0]-u[0]*1.6,c[1]-u[1]*1.6],[c[0]+u[0]*1.6,c[1]+u[1]*1.6],0,.5,.1+rise,'#eceae4')}
      for(const d of [1,-1]){const du=[u[0]*d,u[1]*d];signAt([p[0]-du[0]*2,p[1]-du[1]*2],du,road.w/2,crossingTex(),'x'+d,25,.75)}
    }
    if(e.type==='way'&&(t.barrier==='noise_barrier'||t.wall==='noise_barrier')&&e.geometry){ // ekran akustyczny
      const pts=e.geometry.map(q=>XZ(q.lon,q.lat)),H=clamp(barrierHeight(t.height,12)||4,1.5,8),tone=screenTone(t,[e.geometry[0].lon,e.geometry[0].lat],drawn.find(o=>/^motorway/.test(o.t.highway)&&o.t.ref&&o.pts.some((q,i)=>i&&segDist(pts[pts.length>>1],o.pts[i-1],q).d<45))?.t.ref);
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1],b=pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.5||Math.min(Math.hypot(...a),Math.hypot(...b))>380)continue;
        const u=[(b[0]-a[0])/l,(b[1]-a[1])/l],n=look.noise?Math.max(1,Math.round(l/4)):Math.max(1,Math.round(l/24));
        for(let k=0;k<n;k++){
          const at=[a[0]+(b[0]-a[0])*(k+.5)/n,a[1]+(b[1]-a[1])*(k+.5)/n];if(Math.hypot(...at)>380||blocks(at))continue;if(++step%30===0)yield;
          raised(riseAt(at),()=>{const [x,z]=at,w=l/n;
            if(!look.noise){solid.box(x,z,u,w,.16,0,H,'#8d9489');return}
            solid.box(x,z,u,w,.2,0,.55,'#8f8d88');solid.box(x,z,u,w-.12,.13,.55,H*.72,tone.glass?'#9fb4ba':tone.panel[spot(x,z,7)>.5?0:1]);solid.box(x,z,u,w-.12,.05,H*.72,H,'#9fb4ba');
            if(tone.rib&&!tone.glass)for(let y=.95;y<H*.7;y+=.45)solid.box(x,z,u,w-.12,.16,y,y+.05,tone.rib); // poziome żebra paneli
            solid.box(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n,u,.16,.26,0,H+.06,tone.post)});
        }
      }
      continue;
    }
    if(e.type==='way'&&/^(kerb|hedge|wall|retaining_wall)$/.test(t.barrier)&&e.geometry){
      const pts=e.geometry.map(q=>XZ(q.lon,q.lat)),real=barrierHeight(t.height,t.barrier==='hedge'?6:12),[wide,high,col]=t.barrier==='kerb'?[.2,t.kerb==='flush'?.03:t.kerb==='lowered'?.05:.13,'#b9b6af']:t.barrier==='hedge'?[.8,real||1.2,'#4b5e38']:[.3,real||1.8,wallTone(t)];
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1],b=pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.15||Math.hypot(...a)>300||t.barrier!=='kerb'&&blocks([(a[0]+b[0])/2,(a[1]+b[1])/2])||t.barrier==='kerb'&&blocks([(a[0]+b[0])/2,(a[1]+b[1])/2],1))continue;if(++step%30===0)yield;
        solid.box((a[0]+b[0])/2,(a[1]+b[1])/2,[(b[0]-a[0])/l,(b[1]-a[1])/l],l+wide*.5,wide,0,high,col);
      }
      continue;
    }
    if(e.type==='way'&&/^(guard_rail|fence)$/.test(t.barrier)&&e.geometry){
      const pts=e.geometry.map(q=>XZ(q.lon,q.lat)),rail=t.barrier==='guard_rail',mid=pts[pts.length>>1],street=!rail&&t.fence_type==='railing'&&roadList.some(q=>!q.service&&by(q,mid,q.w/2+5)&&segDist(mid,q.a,q.b).d<q.w/2+5),[bar,pole]=rail?[]:fenceTone(t,place,street);
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1],b=pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.5||Math.hypot(...a)>300||blocks([(a[0]+b[0])/2,(a[1]+b[1])/2]))continue;
        if(++step%30===0)yield;
        const u=[(b[0]-a[0])/l,(b[1]-a[1])/l],x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
        const h=riseAt([x,z]);raised(h,()=>{
          if(rail)steel(x,z,u,l);
          else for(const y of [.5,1.05])solid.box(x,z,u,l,.08,y,y+.06,bar);
          for(let d=0;d<=l;d+=rail?4:2.5)solid.box(a[0]+u[0]*d,a[1]+u[1]*d,u,.1,.1,0,rail?.72:1.15,rail?'#6e737a':pole)});
        if(rail&&look.retro)for(let d=2;d<=l;d+=8)reflector([a[0]+u[0]*d,a[1]+u[1]*d],h+.79);
      }
    }
    if(e.type!=='way'||!t.highway||!e.geometry)continue;
    const spec=roadSpec(t);if(spec.walk||spec.service)continue;
    const pts=e.geometry.map(q=>XZ(q.lon,q.lat));
    if(!pts.some(p=>Math.hypot(...p)<330))continue;
    const limit=parseInt(t.maxspeed,10);
    if(limit&&spec.main&&pts.length>1&&!repeated(e)){const l=Math.hypot(pts[1][0]-pts[0][0],pts[1][1]-pts[0][1])||1;const own=lifted.get(e);signAt(own?.sec?own.pts[0]:pts[0],[(pts[1][0]-pts[0][0])/l,(pts[1][1]-pts[0][1])/l],own?.half??spec.w/2,limitTex(limit),'v'+limit,320,.75)}
    // auta tylko tam, gdzie mapa mówi, że się parkuje przy jezdni
    const bay=side=>/^(lane|street_side|on_kerb|half_on_kerb|parallel)$/.test(t['parking:'+side]||t['parking:both']||t['parking:lane:'+side]||t['parking:lane:both']||'');
    for(const [side,dir] of [['right',1],['left',-1]])if(!strict&&bay(side))for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,u=[(b[0]-a[0])/l,(b[1]-a[1])/l],r=[-u[1],u[0]];
      for(let d=6;d<l-6;d+=6.2){
        const x=a[0]+u[0]*d+r[0]*dir*(spec.w/2+1.1),z=a[1]+u[1]*d+r[1]*dir*(spec.w/2+1.1),h=spot(x,z);
        if(h<.5||Math.hypot(x,z)>260)continue;
        if(++step%10===0)yield;
        parked.push({p:[x,z],u:[u[0]*dir,u[1]*dir],color:h*97|0});
      }
    }
  }

  /* ronda: zielona wyspa, bruk i tablice ze strzałkami */
  for(const e of elements){
    const t=e.tags||{};if(e.type!=='way'||t.junction!=='roundabout'||!e.geometry||e.geometry.length<8)continue;
    const pts=e.geometry.map(q=>XZ(q.lon,q.lat));
    if(Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])>1)continue;
    pts.pop();const c=centroid(pts);if(Math.hypot(...c)>480)continue;
    const r=pts.reduce((s,p)=>s+Math.hypot(p[0]-c[0],p[1]-c[1]),0)/pts.length-roadSpec(t).w/2;
    if(r<2.5||r>60)continue;
    const circle=rad=>Array.from({length:28},(_,i)=>[c[0]+Math.cos(i/28*Math.PI*2)*rad,c[1]+Math.sin(i/28*Math.PI*2)*rad]);
    if(strict)continue; // co rośnie na wyspie, widać na zdjęciu terenu; dane tego nie opisują
    solid.prism(circle(r),0,.14,'#aeaaa4','#aeaaa4');
    solid.prism(circle(Math.max(1,r-1.6)),.14,.45,'#77726c','#3f5a38');
    for(let i=0;i<14;i++){const a=hash(i,Math.round(r*9))*Math.PI*2,d=hash(Math.round(r*7),i)*Math.max(0,r-3),s=.8+hash(i,i)*1.2;solid.box(c[0]+Math.cos(a)*d,c[1]+Math.sin(a)*d,[Math.cos(a),Math.sin(a)],s,s,.45,.45+s*.9,i%3?'#35502c':'#5c6b38')}
    for(const {p,u} of roundaboutEntries(e.geometry.map(q=>XZ(q.lon,q.lat)),driveWays.filter(w=>!w.roundabout),driveWays)){
      plate(p[0],p[1],u,c12Tex(),2.5,.95);
    }
  }

  /* latarnie: z OpenStreetMap, a gdy ich tam brak, po jednej stronie ulicy */
  const halo={k:[],g:[]},heads=[],spots=[];
  if(!strict||CONFIG.lampsFill)for(const q of roadList){
    if(q.service||q.dark||q.bridge)continue;if(++step%40===0)yield;
    const dx=q.b[0]-q.a[0],dz=q.b[1]-q.a[1],len=Math.hypot(dx,dz);if(len<1)continue;
    // rozrzut przyczepiony do miejsca: słupy nie stoją jak od linijki, a po przebudowie wracają w to samo miejsce
    for(let t=Math.min(12,len/2);t<len;t+=36+spot(q.a[0]+t,q.a[1],5)*9){
      const n=[-dz/len,dx/len],away=q.w/2+2.1+spot(q.a[1],q.a[0]+t,5)*.8,p=[q.a[0]+dx*t/len+n[0]*away,q.a[1]+dz*t/len+n[1]*away];
      if(Math.hypot(...p)>360||lamps.some(o=>Math.abs(o[0]-p[0])<45&&Math.abs(o[1]-p[1])<45))continue; // tu latarnie są w danych
      if(lamps.length>5&&!houses.some(h=>Math.abs(h.c[0]-p[0])<60&&Math.abs(h.c[1]-p[1])<60))continue; // pusta droga za miastem zostaje ciemna
      spots.push({p,to:[-n[0],-n[1]],guess:true,h:riseAt(p)});
    }
  }
  for(const p of lamps){
    const road=nearRoad(p),d=road.d||1;let h=0;
    const deck=decks.find(w=>w.pts.some((b,i)=>i&&segDist(p,w.pts[i-1],b).d<w.half+2.6));
    if(deck){ // przy krawędzi płyty stoi na moście, głębiej pod nim zostaje pominięta
      const g=Math.min(...deck.pts.slice(1).map((b,i)=>segDist(p,deck.pts[i],b).d));
      if(!p.onDeck&&g<deck.half-.6){audit.under.lamps++;continue}h=deck.H;
    }else h=riseAt(p);
    spots.push({p,h,to:[(road.q[0]-p[0])/d,(road.q[1]-p[1])/d]});
  }
  const onAsphalt=(p,m)=>roadList.length?waysAt(p).some(q=>segDist(p,q.a,q.b).d<q.w/2+m):segs.some(q=>segDist(p,q.a,q.b).d<3+m);
  const placed=[];
  // kolejność niezależna od pozycji auta, żeby latarnie nie zmieniały miejsc po przebudowie
  for(const q of spots)q.k=spot(q.p[0],q.p[1],2);spots.sort((a,b)=>a.k-b.k);
  for(const {p,to,h=0,guess=false} of spots){
    if(++step%20===0)yield;
    if(placed.length>=260)break;
    if(Math.hypot(...p)>360||placed.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<(strict&&!guess?4:24))||houseAt(p)||(strict?!h&&blocks(p):onAsphalt(p,.6)))continue;
    placed.push(p);audit.lamps[guess?'guess':'data']++;solid.dy=glow.dy=h;
    solid.box(p[0],p[1],to,.18,.18,0,3,'#6f7378');solid.box(p[0],p[1],to,.11,.11,3,7,'#7c8086');
    solid.box(p[0]+to[0]*.65,p[1]+to[1]*.65,to,1.3,.08,6.92,7,'#7c8086');
    const x=p[0]+to[0]*1.45,z=p[1]+to[1]*1.45;
    solid.box(x,z,to,.62,.3,6.9,7.06,'#565a60');glow.box(x,z,to,.45,.22,6.85,6.9,'#ffedc8');
    solid.dy=glow.dy=0;heads.push([x,z]);
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){halo.k.push(a,b);halo.g.push(x,6.85+h,z)}
  }

  /* pomniki, fontanny, place zabaw, ławki: miejsca z OpenStreetMap */
  const yard=new Mesher(false),wet=new Mesher(false),spray=new Mesher(false);
  if(look.details!==false&&prepared?.details?.length){
    const inRoad=p=>waysAt(p).some(q=>by(q,p,q.w/2)&&segDist(p,q.a,q.b).d<q.w/2-.1),near=p=>{let b=null;for(const q of roadList){if(q.service||!by(q,p,60))continue;const g=segDist(p,q.a,q.b);if(!b||g.d<b.d)b=g}if(!b||b.d<.5)return [0,1];const l=Math.hypot(b.q[0]-p[0],b.q[1]-p[1])||1;return [(b.q[0]-p[0])/l,(b.q[1]-p[1])/l]};
    try{audit.details=drawDetails(prepared.lockers?prepared.details.filter(o=>o[0]!=='paczkomat'):prepared.details,{XZ,big:()=>solid,small:detail,flat:yard,wet,spray,post:place?.post,face:near,blocked:p=>inRoad(p)||!!houseAt(p),
      plain:r=>{const q=orient(r);return THREE.ShapeUtils.triangulateShape(q.map(p=>new THREE.Vector2(p[0],p[1])),[]).map(t=>[q[t[0]],q[t[2]],q[t[1]]])}})}catch(e){console.warn('[detale]',e)}
    yield;
  }

  /* automaty paczkowe: miejsce i sieć z mapy, wygląd typowy dla sieci */
  if(look.details!==false)for(const r of prepared?.lockers||[]){
    const c=XZ(r[1],r[2]),far=Math.hypot(...c);if(far>400)continue;const s=SIECI[r[3].s]||SIECI.inna,walls=houses.filter(h=>Math.hypot(h.c[0]-c[0],h.c[1]-c[1])<Math.sqrt(h.a)*1.6+12).map(h=>h.p);
    let b=null;for(const q of roadList){if(!by(q,c,45))continue;const g=segDist(c,q.a,q.b);if(!b||g.d<b.d)b=g}const l=b?Math.hypot(b.q[0]-c[0],b.q[1]-c[1]):0,street=l>.5?[(b.q[0]-c[0])/l,(b.q[1]-c[1])/l]:[0,1];
    const at=placeLocker(c,r[3],{walls,street,len:s.len});if(!at||waysAt(at.c).some(q=>by(q,at.c,q.w/2)&&segDist(at.c,q.a,q.b).d<q.w/2-.1))continue;
    const m=far<LOD.detail?detail(...at.c):solid;drawLocker(at,s,(p,u,len,wid,y0,y1,col)=>(wid>.03&&y1-y0>.03?solid:m).box(p[0],p[1],u,len,wid,y0,y1,col),far<220?(p,y,n,w,h,k)=>sign(group,p[0],y,p[1],n,w,h,textTex(k===SIECI.inna?r[3].f||k.name:k.name,k.top,k.topFg)):null);
    exclude.push([[at.c[0]-2,at.c[1]-2],[at.c[0]+2,at.c[1]-2],[at.c[0]+2,at.c[1]+2],[at.c[0]-2,at.c[1]+2]]);audit.lockers=(audit.lockers||0)+1;if(++step%3===0)yield;
  }

  /* przystanki: słupek albo wiata, za zatoką, gdy jest */
  for(const h of halts){const b=pulls.find(q=>q.halt===h);const roofed=!b&&canopies.some(c=>inside(h.p[0],h.p[1],c.ring)||c.ring.some((q,i)=>segDist(h.p,q,c.ring[(i+1)%c.ring.length]).d<3.5));busStop(h.p,roofed?'no':h.shelter,b);if(++step%4===0)yield}

  /* tory, sieć trakcyjna i perony */
  const iron=new Mesher(false);let trackNear=null;
  if(look.details!==false&&prepared?.tracks?.length){
    const ends=decks.filter(w=>w.rail).flatMap(w=>[[w.pts[0],w.h[0]],[w.pts.at(-1),w.h.at(-1)]]);
    try{const s=drawTracks(prepared.tracks,{XZ,big:iron,small:detail,ends,house:houseAt,street:p=>waysAt(p).some(q=>q.ha<.4&&q.hb<.4&&by(q,p,q.w/2)&&segDist(p,q.a,q.b).d<q.w/2+.2)});trackNear=s.near;delete s.near;audit.tracks=s}catch(e){console.warn('[tory]',e)}
    yield;
  }
  // wysokość główki szyny w tym miejscu (wiadukt, nasyp, ziemia)
  const trackAt=p=>{for(const w of decks)if(w.rail&&p[0]>w.box[0]-2&&p[0]<w.box[2]+2&&p[1]>w.box[1]-2&&p[1]<w.box[3]+2)for(let i=1;i<w.pts.length;i++){const g=segDist(p,w.pts[i-1],w.pts[i]);if(g.d<2)return {lift:w.h[i]+.14}}const q=trackNear?.(p);return q&&q.d<3.2?{lift:q.h+.12}:null};

  /* drzewa: z OpenStreetMap oraz w parkach, lasach i na cmentarzach */
  // tam, gdzie GUGiK zmierzył drzewa, stoją prawdziwe; z OpenStreetMap zostaje gatunek
  const real=look.trees!==false&&prepared?.trees?thin(prepared.trees.map(t=>{const [x,z]=XZ(t.lon,t.lat),k=W(x,z).map(v=>Math.round(v*2));return {x,z,k,tall:t.h,wide:t.r,real:true,shape:guessShape(t.h,t.r,hash(k[0]+7,k[1]))}})):null;
  if(real){
    audit.realTrees=real.length;const G=new Map(),key=(x,z)=>Math.floor(x/4)+','+Math.floor(z/4);for(const t of real){const k=key(t.x,t.z);G.has(k)?G.get(k).push(t):G.set(k,[t])}
    for(let i=osmTrees.length-1;i>=0;i--){const o=osmTrees[i];let best=null,d=4;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const t of G.get(key(o.x+a*4,o.z+b*4))||[]){const q=Math.hypot(t.x-o.x,t.z-o.z);if(q<d&&!t.named){d=q;best=t}}if(best){best.named=true;if(o.shape||o.needle){best.shape=o.shape;best.needle=o.needle}osmTrees.splice(i,1)}}
  }
  const found=[...osmTrees,...real||[]];
  const GAP={park:14,cemetery:13};
  for(const f of strict?[]:land){
    const gap=GAP[f.properties.class],g=f.geometry;if(!gap)continue;
    for(const r of g.type==='Polygon'?[g.coordinates[0]]:g.type==='MultiPolygon'?g.coordinates.map(q=>q[0]):[]){
      const ring=r.map(q=>XZ(q[0],q[1])),X=ring.map(q=>q[0]),Z=ring.map(q=>q[1]);
      // siatka przyczepiona do świata, nie do auta
      const lo=k=>Math.ceil((Math.max(-300,Math.min(...(k?Z:X)))-anchor[k])/gap),hi=k=>Math.floor((Math.min(300,Math.max(...(k?Z:X)))-anchor[k])/gap);
      for(let i=lo(0);i<=hi(0);i++)for(let j=lo(1);j<=hi(1);j++){
        const q=[anchor[0]+(i+(hash(i,j)-.5)*.8)*gap,anchor[1]+(j+(hash(j,i)-.5)*.8)*gap];
        if(inside(q[0],q[1],ring))found.push({x:q[0],z:q[1],k:[i,j],needle:f.properties.class!=='park'&&hash(i+1,j)<.4});
      }
    }
  }
  {const woods=yield* plant(land,XZ,anchor);found.push(...real?woods.filter(t=>t.shape==='bush'):woods)} // zmierzone są drzewa od 4 m, krzewy zostają umowne
  // w lesie zostaje wolne miejsce na drogi, ścieżki, tory i skarpy nasypów
  const ways=[];if(land.length)for(const f of roads){
    const g=f.geometry,cls=f.properties.class;if(f.properties.structure==='tunnel'||/ferry|aerialway|golf/.test(cls))continue;
    const m=/^motorway|^trunk/.test(cls)?11:/rail/.test(cls)?6:/path|pedestrian/.test(cls)?1.8:/service|track/.test(cls)?3:/link|primary|secondary|tertiary/.test(cls)?7:5;
    for(const l of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[])for(let i=1;i<l.length;i++){const a=XZ(...l[i-1]),b=XZ(...l[i]);if(Math.min(a[0],b[0])<310&&Math.max(a[0],b[0])>-310&&Math.min(a[1],b[1])<310&&Math.max(a[1],b[1])>-310)ways.push({a,b,m})}
  }
  const cleared=(t)=>{const p=[t.x,t.z],low=t.shape==='bush',c=low?1.6:3.4;
    return ways.some(q=>by(q,p,q.m+c)&&segDist(p,q.a,q.b).d<q.m+c)||waysAt(p).some(q=>{const m=q.w/2+(q.kit?low?4.5:8:low?1.8:3.6);return by(q,p,m)&&segDist(p,q.a,q.b).d<m})||highAt(p).some(q=>{const h=Math.max(q.ha,q.hb),m=q.w/2+3+h*1.5;return by(q,p,m)&&segDist(p,q.a,q.b).d<m})};
  const taken=new Map(),plot=(x,z)=>Math.floor(x/3)+','+Math.floor(z/3),tight=t=>{for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)if(taken.get(plot(t.x+i*3,t.z+j*3))?.some(o=>Math.abs(o.x-t.x)<3&&Math.abs(o.z-t.z)<3))return true;return false};
  let bushes=0;
  const treeList=[];
  for(const t of found.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))){
    if(treeList.length-bushes>=1300)break;
    const q=[t.x,t.z],low=t.shape==='bush';if(low&&bushes>=700)continue;
    if(++step%25===0)yield;
    if(decks.length&&underDeck(q,3)){audit.under.trees++;continue}
    if(Math.hypot(...q)>420||(t.real?taken.get(plot(t.x,t.z))?.some(o=>Math.hypot(o.x-t.x,o.z-t.z)<1.6):tight(t))||(t.wood?cleared(t):onAsphalt(q,1.6)||riseAt(q)>.3)||houses.some(h=>Math.abs(h.c[0]-t.x)<40&&Math.abs(h.c[1]-t.z)<40&&inside(t.x,t.z,grow(h.p,t.wood&&!low?3.5:1.5)))||exclude.some(r=>inside(t.x,t.z,r)))continue;
    t.k||=W(t.x,t.z).map(v=>Math.round(v*2));treeList.push(t);{const c=plot(t.x,t.z);taken.has(c)?taken.get(c).push(t):taken.set(c,[t])}if(low)bushes++;
  }
  yield;
  const trees=makeTrees(treeList,look.trees);group.add(trees.group);
  function stallsOn(list,tags,rough){
    const share=busyShare(tags,hour),seen=new Set();audit.stalls=(audit.stalls||0)+list.length;
    for(const s of list){
      const [x,z]=s.c,far=Math.hypot(x,z);if(far>330)continue;const C=corners_(s);
      if(s.disabled&&!rough&&s.l*s.w<23)paint.quad(...C.map(q=>[q[0],.061,q[1]]),'#3f6ca8'); // koperta: niebieskie tło z przepisów
      if(!rough)for(const [a,b] of [[C[0],C[3]],[C[1],C[2]]]){const k=Math.round(a[0]+b[0])+':'+Math.round(a[1]+b[1]);if(seen.has(k))continue;seen.add(k);strip(paint,a,b,0,.1,.064,'#d6d5cf')}
      const r=spot(x,z,.4);if(!CONFIG.parkedCars||far>230||s.disabled&&r>.1||r>=share||s.w<1.9||s.l<4)continue;
      const back=spot(z,x,.4)<.3?-1:1;parked.push({p:[x+(r-share/2)*.5,z],u:[s.u[0]*back,s.u[1]*back],color:r*9973|0,kind:(r*7919|0)%4});
    }
  }
  /* parkingi: nawierzchnia z obrysu, miejsca wzdłuż alejek z mapy, część zajęta */
  const lotTar=new RoadMesher(),lotStone=new Mesher(false),hour=new Date().getHours();
  for(const p of lots){
    yield;if(Math.hypot(...p.box.c)>420+p.box.len/2)continue;
    const t=p.tags,rough=/^(gravel|fine_gravel|compacted|unpaved|dirt|ground|pebblestone|grass|grass_paver)$/.test(t.surface),stone=/^(paving_stones|sett|cobblestone|concrete:plates)/.test(t.surface||''),tone=rough?/grass/.test(t.surface)?'#7c8560':'#8d8574':stone?'#8b8882':'#55575b';
    for(const [a,b,c,d] of trapezoids(p,p.box.u))(stone?lotStone:lotTar).quad([a[0],.03,a[1]],[b[0],.03,b[1]],[c[0],.03,c[1]],[d[0],.03,d[1]],tone);
    if(!rough)for(let i=0;i<p.length;i++)strip(lotStone,p[i],p[(i+1)%p.length],0,.16,.034,'#b5b2ab'); // obrzeże
    const B=p.box,R=Math.hypot(B.len,B.wid)/2+4,close=q=>Math.hypot(q[0]-B.c[0],q[1]-B.c[1])<R;
    const aisles=drawn.filter(r=>r.pts.some(close)&&(r.s.service||r.pts.some(q=>inside(q[0],q[1],p)))).map(r=>({pts:r.pts,half:r.half,main:r.t.service==='parking_aisle'}));
    const near=houses.filter(h=>Math.hypot(h.c[0]-B.c[0],h.c[1]-B.c[1])<R+Math.sqrt(h.a)),green=treeList.filter(q=>close([q.x,q.z])),poles=lamps.filter(close);
    const list=stalls({ring:p,box:B,tags:t,aisles,spaces:marked.filter(s=>inside(s.c[0],s.c[1],p)),blocked:s=>near.some(h=>corners_(s).some(q=>inside(q[0],q[1],h.p)))||green.some(q=>Math.hypot(q.x-s.c[0],q.z-s.c[1])<1.9)||poles.some(q=>Math.hypot(q[0]-s.c[0],q[1]-s.c[1])<1.3)});
    for(const s of list)s.done=true;if(list.length)stallsOn(list,t,rough);
  }
  /* stacje paliw: nawierzchnia i dystrybutory pod wiatą z mapy; bez wiaty w danych typowa, jeśli jest na nią miejsce */
  for(const s of shops){
    if(s.tags.amenity!=='fuel'||Math.hypot(...s.p)>420)continue;yield;const b=brandOf(s.tags);if(!b)continue;
    const close=(c,R)=>r=>r.pts.some((q,i)=>i&&segDist(c,r.pts[i-1],q).d<R),near=houses.filter(h=>h.h>1&&Math.hypot(h.c[0]-s.p[0],h.c[1]-s.p[1])<70),solidAt=q=>near.some(h=>inside(q[0],q[1],grow(h.p,.6)));
    let roofs=(s.roofs||[]).filter(r=>!r.wash);const top=Math.max(0,...roofs.map(r=>r.a));roofs=roofs.filter(r=>r.a>=Math.max(34,top*.45));
    if(!roofs.length){ // wiaty nie ma w mapie: szukamy wolnego miejsca na terenie stacji albo przy jej punkcie
      const road=nearRoad(s.p),u=road.u,v=[-u[1],u[0]],C=(c,l,w)=>[[-l,-w],[l,-w],[l,w],[-l,w]].map(([x,y])=>[c[0]+u[0]*x+v[0]*y,c[1]+u[1]*x+v[1]*y]),spots=[];
      for(let x=-28;x<=28;x+=4)for(let y=-28;y<=28;y+=4)spots.push([s.p[0]+u[0]*x+v[0]*y,s.p[1]+u[1]*x+v[1]*y]);spots.sort((a,d)=>Math.hypot(a[0]-s.p[0],a[1]-s.p[1])-Math.hypot(d[0]-s.p[0],d[1]-s.p[1]));
      const lim=s.ring?40:14,hit=spots.find(c=>{if(Math.hypot(c[0]-s.p[0],c[1]-s.p[1])>lim)return false;const K=[c,...C(c,8,5.5),...C(c,8,0),...C(c,0,5.5)];return K.every(q=>!solidAt(q)&&(!s.ring||inside(q[0],q[1],s.ring)))&&!roadList.some(q=>!q.service&&by(q,c,q.w/2+9)&&segDist(c,q.a,q.b).d<q.w/2+7)&&!treeList.some(t=>Math.hypot(t.x-c[0],t.z-c[1])<6)});
      if(!hit)continue;const ring=C(hit,6.5,4.2),o=obb(ring);solid.prism(ring,4.1,4.8,b.band,'#8a8c8c');solid.prism(ring,4.08,4.1,'#c9cacb','#c9cacb');for(const q of C(hit,4.6,0))solid.box(q[0],q[1],[1,0],.28,.28,0,4.1,'#a9adb0');
      for(const e of edges(ring).sort((x,y)=>nearRoad(x.m).d-nearRoad(y.m).d).slice(0,2))sign(group,e.m[0]+e.n[0]*.08,4.45,e.m[1]+e.n[1]*.08,e.n,Math.min(e.l*.6,4.5),.6,textTex(b.name,b.bg,b.fg,b.line));
      roofs=[{ring,o}];audit.stationsGuess=(audit.stationsGuess||0)+1;
    }
    for(const r of roofs){
      const ways=drawn.filter(close(r.o.c,r.o.len/2+6)).filter(q=>!q.high).map(q=>({pts:q.pts,half:q.half,t:q.t})),F=forecourt({ring:r.ring,box:r.o,ways,blocked:solidAt});if(!F)continue;
      const stone=ways.some(w=>/^(paving_stones|sett)/.test(w.t.surface||''));
      (stone?lotStone:lotTar).quad(...F.slab.map(q=>[q[0],.028,q[1]]),stone?'#8b8882':'#55575b');
      for(const row of F.rows){const m=detail(...row.c),k=kit(m),far=Math.hypot(...row.c)>LOD.detail;drawIsland(row,F.u,b,(p,u,len,wid,y0,y1,col)=>(len>.45&&wid>.3?solid:m).box(p[0],p[1],u,len,wid,y0,y1,col),far?()=>{}:k.limb);audit.pumps=(audit.pumps||0)+row.pumps.length}
    }
  }
  /* ładowarki: miejsce, sieć i moc z danych; ustawienie i kształt typowe dla rodzaju */
  if(look.details!==false)for(const r of prepared?.chargers||[]){
    const c=XZ(r[1],r[2]),far=Math.hypot(...c);if(far>380||houseAt(c)&&!r[3].q)continue;
    let b=null;for(const q of roadList){if(!by(q,c,40))continue;const g=segDist(c,q.a,q.b);if(!b||g.d<b.d)b=g}const l=b?Math.hypot(b.q[0]-c[0],b.q[1]-c[1]):0,street=l>.4?[(b.q[0]-c[0])/l,(b.q[1]-c[1])/l]:[0,1];
    const ok=p=>!waysAt(p).some(q=>by(q,p,q.w/2+.3)&&segDist(p,q.a,q.b).d<q.w/2+.2)&&!houseAt(p)&&!treeList.some(t=>Math.hypot(t.x-p[0],t.z-p[1])<1)&&!parked.some(t=>{const x=p[0]-t.p[0],z=p[1]-t.p[1];return Math.abs(x*t.u[0]+z*t.u[1])<2.9&&Math.abs(-x*t.u[1]+z*t.u[0])<1.25});
    const shift=p=>{for(const d of [0,1.5,3,4.5,-1.5,-3])for(const e of [0,1.4,-1.4]){const q=[p[0]-street[0]*d-street[1]*e,p[1]-street[1]*d+street[0]*e];if(ok(q))return q}return null},at=shift(c);if(!at)continue;
    for(const x of placeChargers(at,r[3],{street,ok,spots:(r[3].q||[]).map(q=>XZ(...q))})){const m=detail(...x.c),k=kit(m);drawCharger(x,r[3],(p,u,len,wid,y0,y1,col)=>(y1-y0>.5&&wid>.2?solid:m).box(p[0],p[1],u,len,wid,y0,y1,col),k.limb,far<150?(p,y,n,w,h,t,bg,fg)=>sign(group,p[0],y,p[1],n,w,h,textTex(t,bg,fg)):null);audit.chargers=(audit.chargers||0)+1}
    if(++step%3===0)yield;
  }
  {const loose=marked.filter(s=>!lots.some(p=>inside(s.c[0],s.c[1],p)));if(loose.length)stallsOn(loose,{},false)}
  parked.sort((a,b)=>Math.hypot(...a.p)-Math.hypot(...b.p));if(parked.length>150)parked.length=150;
  const stands=makeCars(Math.max(1,parked.length),{lean:true});stands.set(parked);stands.setNight(false);group.add(stands.group);
  for(const t of treeList)if(t.shape!=='bush'&&Math.hypot(t.x,t.z)<(t.wood?90:260))for(let i=0;look.ao&&i<12;i++){const q=a=>[t.x+Math.cos(a/6*Math.PI)*2,t.z+Math.sin(a/6*Math.PI)*2],A=q(i),B=q(i+1);for(const [p,v] of [[[t.x,t.z],.55],[A,1],[B,1]]){shade.p.push(p[0],.066,p[1]);shade.c.push(v,v,v)}}
  yield;

  const haze={seenAt:{value:new THREE.Vector4(0,0,0,1)},hazeEye:{value:new THREE.Vector3(0,5,0)},hazeColor:{value:new THREE.Color('#cfdbe8')},hazeRange:{value:new THREE.Vector3(160,520,.8)},hazeMist:{value:0},snow:{value:0},snowTint:{value:new THREE.Color('#fff')},leafEye:{value:new THREE.Vector3(0,6,0)},...sunUniforms(),...materialUniforms};if(look.facades||look.asphalt)loadMaterials();
  const drive=driveUniforms(),sheen=asphaltMaterial(look.asphalt,drive);Object.assign(sheen.uniforms,haze);const signTint={value:new THREE.Color('#fff')};
  const solidMesh=solid.mesh();yield;
  const glowMesh=glow.mesh(),haloMesh=new THREE.Group(),glowEye={value:new THREE.Vector3()};
  {
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(halo.g,3));g.setAttribute('corner',new THREE.Float32BufferAttribute(halo.k,2));
    const lampMaterial=(vertex,fragment)=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{eye:glowEye},
      vertexShader:`attribute vec2 corner;uniform vec3 eye;varying vec2 vC;varying float vF;void main(){vC=corner;float d=distance(position,eye);${vertex}}`,
      fragmentShader:`varying vec2 vC;varying float vF;void main(){float r2=dot(vC,vC);if(r2>1.0||vF<.004)discard;float edge=(1.0-r2)*(1.0-r2);${fragment}\n#include <colorspace_fragment>\n}`});
    // plama na ziemi: dzwon bez widocznego brzegu, z daleka gaśnie
    haloMesh.add(new THREE.Mesh(g,lampMaterial('vF=1.0-smoothstep(70.0,170.0,d);gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x+corner.x*7.0,position.y-6.69,position.z+corner.y*7.0,1.0);','gl_FragColor=vec4(vec3(1.0,.76,.48)*edge*exp(-r2*2.2)*.14*vF,1.0);')));
    // poświata przy kloszu: mała, przodem do kamery, wysunięta przed słup, żeby nic jej nie przecinało
    haloMesh.add(new THREE.Mesh(g,lampMaterial('vF=1.0-smoothstep(60.0,190.0,d);mat4 m=projectionMatrix*modelViewMatrix;vec4 q=m*vec4(position+(eye-position)/d*min(.6,d*.2),1.0);vec2 k=vec2(length(vec3(m[0][0],m[1][0],m[2][0])),length(vec3(m[0][1],m[1][1],m[2][1])));q.xy+=corner*k*(.62+d*.0035);gl_Position=q;','gl_FragColor=vec4(vec3(1.0,.82,.56)*edge*(exp(-r2*7.0)*.34+exp(-r2*70.0)*.6)*vF,1.0);')));
  }
  if(lenses.p.length){ // przygaszona poświata soczewek
    const g=new THREE.BufferGeometry();for(const [k,v,n] of [['position',lenses.p,3],['corner',lenses.k,2],['color',lenses.c,3]])g.setAttribute(k,new THREE.Float32BufferAttribute(v,n));
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,vertexColors:true,blending:THREE.AdditiveBlending,uniforms:{eye:glowEye},
      vertexShader:'attribute vec2 corner;uniform vec3 eye;varying vec2 vC;varying float vF;varying vec3 vL;void main(){vC=corner;vL=color;float d=distance(position,eye);vF=1.0-smoothstep(45.0,130.0,d);mat4 m=projectionMatrix*modelViewMatrix;vec4 q=m*vec4(position,1.0);vec2 k=vec2(length(vec3(m[0][0],m[1][0],m[2][0])),length(vec3(m[0][1],m[1][1],m[2][1])));q.xy+=corner*k*.46;gl_Position=q;}',
      fragmentShader:'varying vec2 vC;varying float vF;varying vec3 vL;void main(){float r2=dot(vC,vC);if(r2>1.0||vF<.004)discard;gl_FragColor=vec4(vL*(1.0-r2)*(1.0-r2)*exp(-r2*2.4)*.3*vF,1.0);\n#include <colorspace_fragment>\n}'});
    haloMesh.add(new THREE.Mesh(g,m));
  }
  haloMesh.children.forEach(m=>m.frustumCulled=false);
  const skylineMesh=skyline.p.length?skyline.mesh():null;if(skylineMesh)group.add(skylineMesh);
  const chunks=[];
  for(const c of cells.values()){if(!c.m.p.length)continue;const mesh=c.m.mesh();mesh.visible=false;group.add(mesh);chunks.push({mesh,c:c.c,show:{value:0},on:false});if(++step%4===0)yield}
  yield;
  group.add(solidMesh,glowMesh,haloMesh);
  const shadeMesh=shade.mesh({transparent:true,depthWrite:false,blending:THREE.MultiplyBlending});group.add(shadeMesh);
  yield;
  const paintMat=paintMaterial(sheen);
  for(const [tex,o] of plates){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(o.p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(o.t,2));const m=new THREE.Mesh(g,signMaterial(tex,signTint,drive,haze,look.retro,!!tex.userData.board));m.frustumCulled=false;group.add(m)}
  if(refl.p.length){const m=refl.mesh();m.material.dispose();m.material=reflectorMaterial(signTint,drive,haze);group.add(m)}
  const own=new Set([sheen,paintMat]);
  const flat=[walk,asphalt,paint].map((m,i)=>{const mesh=m.mesh({depthWrite:false});if(m!==walk){mesh.material.dispose();mesh.material=m===asphalt?sheen:paintMat}else paved(mesh);mesh.renderOrder=i-3;group.add(mesh);return mesh});
  for(const [m,order] of [[lotTar,-5],[lotStone,-4.5]])if(m.p.length){const mesh=m.mesh({depthWrite:false});if(m===lotTar){mesh.material.dispose();mesh.material=sheen}else paved(mesh);mesh.renderOrder=order;group.add(mesh);flat.push(mesh)}
  const soil=look.asphalt?groundDetail(haze):null;if(soil){soil.renderOrder=-9;group.add(soil)}
  const lotMesh=lot.p.length?lot.mesh({depthWrite:false}):null;if(lotMesh){lotMesh.renderOrder=-4;group.add(lotMesh)}
  const yardMeshes=[[yard,{depthWrite:false},-4],[wet,{},0],[iron,{},0],[spray,{transparent:true,opacity:.34,depthWrite:false},3]].filter(([m])=>m.p.length).map(([m,o,k])=>{const q=m.mesh(o);q.renderOrder=k;q.userData.spray=m===spray;group.add(q);return q});
  const ground=look.shadows===false?null:groundShade(haze);if(ground){ground.renderOrder=-8;group.add(ground)}
  const setGround=photo=>{if(lotMesh)lotMesh.visible=!photo;if(soil)soil.visible=!!photo};
  const deckMesh=deckSolid.mesh(),upMeshes=[[walkUp,0,0],[asphaltUp,-1,-1],[paintUp,-2,-4]].filter(([m])=>m.p.length).map(([m,f,u])=>{
    const mesh=m.mesh({polygonOffset:true,polygonOffsetFactor:f,polygonOffsetUnits:u});
    if(m===walkUp)paved(mesh);if(m!==walkUp){mesh.material.dispose();const mat=m===asphaltUp?asphaltMaterial(look.asphalt):paintMaterial(sheen);mat.uniforms=sheen.uniforms;mat.depthWrite=m===asphaltUp;own.add(mat);mat.polygonOffset=true;mat.polygonOffsetFactor=f;mat.polygonOffsetUnits=u;mesh.material=mat}
    group.add(mesh);return mesh});
  if(deckSolid.p.length)group.add(deckMesh);
  const bankMesh=banks.p.length?banks.mesh():null;if(bankMesh){bankMesh.material.userData.grass=true;group.add(bankMesh)}
  yield;facadeMaterial(haze).dispose();yield; // za pierwszym razem rysuje teksturę elewacji
  const walls=yield* facades.meshSteps(haze);group.add(walls);yield;
  for(const c of chunks)hazed(c.mesh.material,haze,{show:c.show});
  for(const m of [solidMesh.material,deckMesh.material,bankMesh?.material,lotMesh?.material,...yardMeshes.map(m=>m.material),...upMeshes.map(m=>m.material),...flat.map(m=>m.material),...trees.crowns,trees.bark,...stands.paint].filter(m=>m&&!own.has(m)))hazed(m,haze);
  sheen.uniforms.lamps=walls.material.uniforms.lamps; // te same latarnie oświetlają ściany i odbijają się w jezdni
  let hazeMax=.8,mist=0;
  /** k: 0–1, przy widoku z góry mgła znika, bo liczy się od auta */
  // co rzuca cień: ściany, dachy z detalami, wiadukty, znaki i latarnie, drzewa, zaparkowane auta
  walls.material.userData.cast=solidMesh.material.userData.cast=deckMesh.material.userData.cast='solid';for(const c of chunks)c.mesh.material.userData.cast='solid';
  for(const m of trees.crowns)m.userData.cast='leaf';if(trees.bark)trees.bark.userData.cast='inst';for(const m of stands.paint)m.userData.cast='inst';
  const sun=look.shadows===false?null:makeSun(haze,leafAtlas);let sunAtXZ=[0,0],stamp=0,sunBase=0,shadeOn=true;
  /** Cienie włączone albo nie (słabszy telefon). */
  const setShadows=on=>{shadeOn=!!on;haze.sunK.value=shadeOn?sunBase:0};
  /** Mapa cieni; wołane przed rysowaniem klatki. Zwraca true, gdy powstała nowa. */
  const castShadows=(renderer,speed=0)=>!!sun&&(haze.seenAt.value.w>.35||haze.seenAt.value.z>1)&&sun.update(renderer,group,sunAtXZ,speed>22?34:speed>12?22:14,stamp+(haze.seenAt.value.w<1?'':'+'));
  /** Bryła auta kierowcy: pół długości, pół szerokości, wysokość i wysokość maski; 0 = bez cienia. */
  const setCarBox=(l,w,h,hood=h)=>haze.carBox.value.set(l,w,h,hood);
  const setHaze=k=>{haze.hazeRange.value.z=hazeMax*k;haze.hazeMist.value=mist*k};
  /** Zima włączana przez kierowcę: 0 albo 1. */
  const setWinter=on=>{haze.snow.value=on?1:0;trees.winter(!!on);for(const m of yardMeshes)if(m.userData.spray)m.visible=!on;stamp++}; // zimą fontanny nie działają
  const setLight=l=>{ // preset z atmosphere.js
    haze.snowTint.value.set(l.name==='night'?'#5d6577':l.name==='tunnel'?'#6b5a48':l.name==='golden'?'#e6d3cc':'#eef2f7');if(l.weather&&l.name!=='night')haze.snowTint.value.multiplyScalar(1-.12*l.weather.cloud);
    haze.hazeColor.value.set(l.fog.color);skylineMesh?.material.color.set(l.fog.color).lerp(new THREE.Color(l.crown),.16);haze.hazeRange.value.set(...l.haze);hazeMax=l.haze[2];
    solidMesh.material.color.set(l.tint);for(const m of yardMeshes)m.material.color.set(l.tint);for(const c of chunks)c.mesh.material.color.set(l.tint);
    for(const m of trees.crowns)m.color.set(l.crown);trees.bark?.color.set('#50483e').multiply(new THREE.Color(l.tint));
    for(const m of stands.paint)m.color.set(l.tint);
    for(const m of [...flat,...upMeshes,...(lotMesh?[lotMesh]:[])])if(m.material.color)m.material.color.set(l.tint);deckMesh.material.color.set(l.tint);bankMesh?.material.color.set(l.tint);
    sheen.uniforms.tint.value.set(l.tint);sheen.uniforms.sheen.value.fromArray(l.sheen);
    const dark=l.name==='night'||l.name==='tunnel',w0=l.weather;
    mist=l.name==='tunnel'?0:clamp((l.mist||0)+(w0?.fog||0)*.75+(w0?.wet||0)*.18,0,.9);
    sheen.uniforms.wet.value=look.asphalt?w0?.wet||0:0;sheen.uniforms.night.value=dark?1:0;signTint.value.set(l.tint);
    drive.power.value=look.retro?dark?1:l.name==='golden'||(w0?.fog||0)>.4?.35:0:0;
    haloMesh.visible=dark;clock?.setLight(dark||l.name==='golden',l.tint);
    const s0=l.sunPos||{el:42,az:225};sunBase=sun?sunPower(l,s0.el):0;haze.sunK.value=shadeOn?sunBase:0;haze.sunDirW.value.set(...sunVector(s0));haze.sunTone.value.set(l.name==='golden'?'#ffdcae':l.name==='morning'?'#fff0da':'#fffbf3').multiplyScalar(l.name==='golden'?1.12:1.09);
    const w=walls.material.uniforms,hour=new Date().getHours();
    w.ambient.value.set(l.wall);w.sunColor.value.set(l.wallSun);w.sky.value.set(l.sky);
    w.night.value=l.name==='night'?(hour>=23||hour<5?.7:1):l.name==='tunnel'?1:l.name==='golden'?.4:0; // późno w nocy część okien gaśnie
    glowMesh.material.color.set(dark||l.name==='golden'?'#ffffff':'#cfd8e0');
  };
  let radius=LOD.detail,lodAt=null;
  /** Wołane z pętli rysowania: tanie, a wybór kawałków i latarni dopiero po 4 m jazdy. */
  const setEye=(ex,ey,ez,x=ex,z=ez)=>{
    glowEye.value.set(ex,ey,ez);haze.leafEye.value.set(ex,ey,ez);haze.hazeEye.value.set(x,ey,z);if(ground)ground.position.set(x,.014,z);if(soil){soil.position.set(x,.012,z);soil.material.uniforms.eye.value.set(ex,ey,ez)}
    for(const e of [sheen.uniforms.eye.value,walls.material.uniforms.eye.value])e.set(ex,ey,ez);
    if(lodAt&&Math.hypot(x-lodAt[0],z-lodAt[1])<4&&lodAt[2]===radius)return;
    lodAt=[x,z,radius];sunAtXZ=[x+(x-ex)/(Math.hypot(x-ex,z-ez)||1)*30,z+(z-ez)/(Math.hypot(x-ex,z-ez)||1)*30];trees.lod(x,z,radius*.4);
    for(const c of chunks){const d=Math.hypot(c.c[0]-x,c.c[1]-z)-LOD.cell*.7;c.on=d<radius+(c.on?15:0)} // zapas, żeby nie migało na granicy
    const list=walls.material.uniforms.lamps.value,best=heads.map(p=>[Math.hypot(p[0]-x,p[1]-z),p]).sort((a,b)=>a[0]-b[0]);
    // ostatnia lampa ma już zerową siłę, więc zmiana składu nie powoduje skoku światła
    const reach=Math.min(LOD.lamps,best[LAMPS]?.[0]??LOD.lamps);
    list.forEach((v,i)=>{const b=best[i];b?v.set(b[1][0],6.8,b[1][1],2.6*clamp((reach-b[0])/14,0,1)):v.set(0,0,0,0)});
  };
  /** Auto w układzie miasta: snop reflektorów na jezdni, znakach i odblaskach. */
  const cutMaterial=facadeMaterial(haze,walls.material);cutMaterial.userData.cast='solid';let wallParts=null,cutting=false;
  { const g=new THREE.BufferGeometry();for(const [k,a] of Object.entries(walls.geometry.attributes))g.setAttribute(k,new THREE.BufferAttribute(new Float32Array(a.itemSize*3),a.itemSize));const m=new THREE.Mesh(g,cutMaterial);m.frustumCulled=false;m.userData.cut=true;group.add(m) } // pusty trójkąt: shader kompiluje się przy wgrywaniu miasta, a nie w zakręcie
  /** k: 0–1, jak mocno odsłaniać auto; lift: wysokość jezdni pod autem. */
  const setCut=(k,x,z,lift=0)=>{
    const e=haze.leafEye.value;haze.cutEye.value.set(e.x,e.y,e.z,k);haze.cutCar.value.set(x,lift,z);const on=k>.02;if(on===cutting)return;cutting=on;
    wallParts||=(()=>{const l=[];group.traverse(o=>{if(o.isMesh&&o.material===walls.material)l.push(o)});return l})();for(const o of wallParts)o.material=on?cutMaterial:walls.material;
  };
  const setCar=(x,z,dx,dz)=>{drive.car.value.set(x,z,dx,dz);haze.carAt.value.set(x,z,dx,dz)};
  /** Najbliższe latarnie [[x,z]...]: przesuwające się światło na lakierze auta. */
  const lampsNear=(x,z,n=2)=>heads.map(p=>[(p[0]-x)**2+(p[1]-z)**2,p]).sort((a,b)=>a[0]-b[0]).slice(0,n).map(q=>q[1]);
  /** Budynek najbliżej punktu, do panelu diagnostyki. */
  const nearestBuilding=(x,z)=>{let best=null,d=1e9;for(const o of things)if(o.kind==='budynek'){const c=centroid(o.ring),q=Math.hypot(c[0]-x,c[1]-z);if(q<d){d=q;best=o}}return best&&{...best.info,distance:Math.round(d)}};
  const setDetail=r=>{radius=r};
  /** Miasto, które właśnie zastępujemy: to, co już było widać, zostaje bez animacji. at: [x,z] w tym układzie, r: promień */
  const seen=(at,r)=>haze.seenAt.value.set(at[0],at[1],r,0);
  /** Animacje pojawiania; zwraca true, gdy coś się jeszcze rusza. */
  const tick=dt=>{
    clock?.tick();
    const v=haze.seenAt.value;let busy=v.w<1;v.w=Math.min(1,v.w+dt/(v.z>1?LOD.farMs:LOD.growMs)*1000);
    for(const c of chunks){const to=c.on?1:0;if(c.show.value!==to){busy=true;if(c.show.value===0||to===0)stamp++;c.show.value=clamp(c.show.value+(c.on?1:-1)*dt/LOD.fadeMs*1000,0,1)}c.mesh.visible=c.show.value>0}
    return busy;
  };
  const setPhase=phase=>setLight({name:{day:'midday',dusk:'golden',night:'night'}[phase],...LIGHT[{day:'midday',dusk:'golden',night:'night'}[phase]]});
  for(const q of shops)things.push({kind:'sklep',at:q.p,y:0,ref:q.ref,src:'osm',tags:q.tags});
  /** Obiekt wskazany promieniem z oka kamery: budynek, most, droga, parking. */
  const pick=(eye,dir)=>{
    const solids=things.filter(o=>o.ring&&o.kind==='budynek').map(o=>({...o,c:centroid(o.ring),r:Math.max(...o.ring.map(q=>Math.hypot(q[0]-centroid(o.ring)[0],q[1]-centroid(o.ring)[1])))})),roadsAll=things.filter(o=>o.road);
    for(let t=0;t<700;t+=.6){
      const x=eye[0]+dir[0]*t,y=eye[1]+dir[1]*t,z=eye[2]+dir[2]*t;if(y>60)continue;
      const b=solids.find(o=>y<=o.y&&Math.hypot(x-o.c[0],z-o.c[1])<=o.r&&inside(x,z,o.ring));if(b){const shop=things.find(o=>o.kind==='sklep'&&inside(o.at[0],o.at[1],b.ring));return shop?{...b,info:{...b.info,sklep:shop.tags.name||shop.tags.brand||shop.ref}}:b}
      const w=roadsAll.find(o=>{const r=o.road;if(!r.high&&y>.4)return false;for(let i=1;i<r.pts.length;i++){const h=Math.max(r.h[i-1],r.h[i]);if(y<=h+.3&&y>=h-1.6&&segDist([x,z],r.pts[i-1],r.pts[i]).d<=r.half)return true}return false});
      if(w)return {...w,info:{pasy:w.road.s.lanes,szerokosc:w.road.s.w.toFixed(1)+' m',wysokoscNadTerenem:Math.max(...w.road.h).toFixed(1)+' m'}};
      if(y<=0){const p=things.find(o=>o.kind==='parking'&&inside(x,z,o.ring));return p||null}
    }
    return null;
  };
  const lngLat=r=>r.map(([x,z])=>[origin[0]+x/kx,origin[1]-z/ky]);
  const ll=p=>[origin[0]+p[0]/kx,origin[1]-p[1]/ky];
  // duże siatki dzielimy na kwadraty, żeby karta graficzna nie liczyła miasta za plecami kierowcy
  const signMap=packSigns(group);yield;
  let pieces=0;for(const m of [...group.children])if(m.isMesh&&!m.isInstancedMesh&&!m.frustumCulled&&!chunks.some(c=>c.mesh===m)){pieces+=splitMesh(m);yield}
  const tall=houses.filter(h=>h.h>2.5).map(h=>({p:h.p,h:h.h,x:h.c?.[0]??centroid(h.p)[0],z:h.c?.[1]??centroid(h.p)[1],r:Math.max(...h.p.map(q=>Math.hypot(q[0]-(h.c?.[0]??0),q[1]-(h.c?.[1]??0))))}));
  /** Czy budynek zasłania b patrzącemu z punktu a ([x, wysokość, z]). */
  const hides=(a,b)=>{const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz),near=tall.filter(h=>{const t=Math.max(0,Math.min(1,((h.x-a[0])*dx+(h.z-a[2])*dz)/(l*l||1)));return Math.hypot(h.x-a[0]-dx*t,h.z-a[2]-dz*t)<h.r});if(!near.length)return false;
    for(let s=1;s<l;s+=1){const t=s/l,p=[a[0]+dx*t,a[2]+dz*t],y=a[1]+(b[1]-a[1])*t;if(near.some(h=>h.h>y&&inside(p[0],p[1],h.p)))return true}return near.some(h=>h.h>b[1]&&inside(b[0],b[2],h.p))};
  return {trackAt,hides,setCut,bumps:calmed,castShadows,setShadows,setCarBox,dropSun:()=>sun?.dispose(),clock,signMap,group,nearestBuilding,setCar,setGround,setWinter,setPhase,setLight,setEye,setDetail,setHaze,seen,tick,lampsNear,ways:driveWays,origin,complete,roads:roadList.map(s=>({a:ll(s.a),b:ll(s.b),w:s.w,laneW:s.laneW,mid:s.mid,lanes:s.lanes,oneway:s.oneway,service:s.service,ha:s.ha,hb:s.hb,bridge:s.bridge,fwd:s.fwd,back:s.back,turnF:s.turnF,turnB:s.turnB})),bays:pulls.map(b=>({ll:ll(b.at),heading:Math.atan2(b.u[0],-b.u[1])/D,depth:BAY.depth})),exclude:exclude.map(lngLat),audit,pick,stats:{kinds,shops:shops.length,lamps:placed.length,houses:houses.length,tris:(solid.p.length+glow.p.length)/9,walls:facades.count,chunks:chunks.length,details:[...cells.values()].reduce((s,c)=>s+c.m.p.length/9,0)}};
}

/** Miękkie wtopienie w horyzont i płynne wyrastanie nowych obiektów; wspólne uniformy, więc zmiana nie przebudowuje materiałów. */
function hazed(material,haze,{show=null}={}){
  const pave=!!material.userData.pave,leaves=!!material.userData.leaves,grass=!!material.userData.grass;
  material.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,haze);if(show)sh.uniforms.show=show;if(leaves)sh.uniforms.leafMap={value:leafAtlas()};
    sh.vertexShader='varying vec3 vHaze;varying float vGrow;'+(pave?'attribute vec2 along;varying vec2 vAlong;':'')+(leaves?'attribute vec2 corner;attribute vec2 leafUv;uniform vec3 leafEye;uniform vec4 carAt;varying vec3 vCard;':'')+GROW+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vHaze=position;
      #ifdef USE_INSTANCING
        vGrow=grown((instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xz,.78);float rise=risen(vGrow);transformed*=vec3(mix(.55,1.0,rise),rise,mix(.55,1.0,rise));vHaze=(instanceMatrix*vec4(position,1.0)).xyz;
      #else
        vGrow=grown(position.xz,1.0);transformed.y*=risen(vGrow);
      #endif${pave?'\nvAlong=along;':''}`);
    // kępa liści: karta stoi przodem do kamery w miejscu wyznaczonym przez drzewo
    if(leaves)sh.vertexShader=sh.vertexShader.replace('#include <project_vertex>',`vCard=vec3(leafUv,dot(corner,corner)>0.0?1.0:0.0);
      vec3 leafAt=(instanceMatrix*vec4(transformed,1.0)).xyz,toEye=normalize(leafEye-leafAt),side=normalize(vec3(toEye.z,0.0,-toEye.x)+vec3(1e-5,0.0,0.0)),over=cross(toEye,side);
      float big=.5*(length(instanceMatrix[0].xyz)+length(instanceMatrix[1].xyz))*risen(vGrow);
      // korona przy samej kamerze i między kamerą a autem znika, żeby nigdy nie zasłoniła drogi
      vec3 toCar=vec3(carAt.x,1.0,carAt.y)-leafEye,fromEye=leafAt-leafEye;float along=clamp(dot(fromEye,toCar)/max(dot(toCar,toCar),1.0),0.0,1.0);
      if(vCard.z>.5)big*=smoothstep(4.5,10.0,length(fromEye))*(length(toCar)<60.0?smoothstep(2.6,5.0,distance(leafAt,leafEye+toCar*along)):1.0);
      leafAt+=(side*corner.x+over*corner.y)*big;vHaze=leafAt;vec4 mvPosition=modelViewMatrix*vec4(leafAt,1.0);gl_Position=projectionMatrix*mvPosition;`);
    sh.fragmentShader='varying vec3 vHaze;varying float vGrow;'+HAZE+(show?'uniform float show;':'')+(leaves?LEAF:'')+(grass?GRASSY:'')+(pave?PAVED:'')+sh.fragmentShader
      .replace('#include <clipping_planes_fragment>',(show?'if(cutAway(vHaze,gl_FragCoord.xy))discard;if(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>show)discard;\n':'')+'#include <clipping_planes_fragment>')
      .replace('#include <colorspace_fragment>',(leaves?'float lum=leafy(vHaze);gl_FragColor.rgb*=lum;\n':'')+(grass?'gl_FragColor.rgb*=grassy(vHaze);\n':'')+(pave?'gl_FragColor.rgb=paved(gl_FragColor.rgb,vColor.rgb,vHaze);\n':'')+'gl_FragColor.rgb=mix(hazeColor,haze('+(leaves?'leafSun(':'sunned(')+'snow>.01?snowy(gl_FragColor.rgb,vHaze,'+(leaves?'vCard.z>.5?lum*.44:':'')+'abs(normalize(cross(dFdx(vHaze),dFdy(vHaze))).y)):gl_FragColor.rgb,vHaze'+(leaves?'':',.30,.12')+'),vHaze),vGrow);\n#include <colorspace_fragment>');
  };
  material.customProgramCacheKey=()=>'haze'+(show?'s':'')+(leaves?'l':'')+(grass?'g':'')+(pave?'p':'');return material;
}
// kępa liści: obrys i jasność z atlasu; gałęzie zimą (karta = 0) bez tekstury
const LEAF=`uniform sampler2D leafMap;varying vec3 vCard;uniform vec3 leafEye;
  #define leafEyeF leafEye
 
  float leafy(vec3 p){if(vCard.z<.5)return .34;vec4 t=texture2D(leafMap,vCard.xy);if(t.g<.42)discard;return .30+1.15*t.r;}
  // liście prześwitują, gdy patrzymy pod słońce; wnętrze korony zostaje w cieniu
  vec3 leafSun(vec3 c,vec3 p){if(sunK<.02)return c;float l=sunlit(p,1.1),back=pow(max(0.0,dot(normalize(p-leafEyeF),sunDirW)*.5+.5),3.0);c=c*mix(vec3(1.0),mix(vec3(.50,.58,.62),sunTone*1.22,l),sunK);return c+c*vec3(1.15,1.25,.15)*back*sunK*(.25+.75*l)*vCard.z;}
`;
// kostka brukowa: cegiełki 20 × 10 cm wzdłuż chodnika, z daleka znikają. Ciepły szary = kostka, zimny = asfalt, brązowy = ziemia
const PAVED=`varying vec2 vAlong;
  vec3 paved(vec3 c,vec3 v,vec3 p){float d=distance(p.xz,hazeEye.xz),n=1.0-smoothstep(16.0,46.0,d),big=snowN(p.xz*.7);c*=.94+.12*big;
    if(v.r>.5||v.r<=v.b||v.r-v.b>.09)return c*(1.0+(snowN(p.xz*23.0)-.5)*.12*n)*mix(1.0,mat(${MAT.asfalt}.0,p.xz,vec2(1.3)).z,.8*n);
    vec2 a=normalize(vAlong+1e-5),q=vec2(dot(p.xz,a),dot(p.xz,vec2(-a.y,a.x)))/vec2(.24,.12);float row=floor(q.y);q.x+=.5*mod(row,2.0);vec2 id=floor(q),f=fract(q),e=min(f,1.0-f)*vec2(.24,.12);
    float w=max(.006,d*.0011),j=smoothstep(.004,.004+w,min(e.x,e.y)),t=snowH(id*1.7+3.0);
    return c*mix(1.0,((.82+.30*t)*mix(.60,1.0,j)+.03)*mat(${MAT.beton}.0,p.xz,vec2(2.0,1.0)).z,n);}
`;
// skarpa: kępy trawy i ziarno, które znika z odległością, żeby nie migotało
const GRASSY=`vec3 grassy(vec3 p){vec2 q=p.xz+p.y*vec2(.7,.5);float d=distance(p.xz,hazeEye.xz),a=snowN(q*.21),b=snowN(q*1.1+7.0),c=snowN(q*vec2(6.1,5.3)),e=snowN(q*vec2(19.0,17.0));
    float v=.74+.26*a+.24*b*(1.0-smoothstep(60.0,160.0,d))+(c-.5)*.34*(1.0-smoothstep(18.0,60.0,d))+(e-.5)*.42*(1.0-smoothstep(6.0,24.0,d));return v*mix(vec3(1.12,1.0,.80),vec3(.92,1.02,.92),a*.6+b*.4);}
`;
export function disposeCity(city){
  city?.clock?.dispose();city?.dropSun?.();city?.signMap?.dispose();
  dropOldTextures();
  city?.group.traverse(o=>{if(o.isMesh){ // wspólna tekstura elewacji zostaje
    o.geometry.dispose();o.material.dispose()}});
}
