// Drzewa: liściaste i iglaste o nieregularnych koronach, tam gdzie są w OpenStreetMap, w parkach i lasach.
import * as THREE from 'three';
import {groupItems} from './grid.js?v=153';
const hash=(x,y)=>{const v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v)};
// Korona z kęp liści: małe karty zwrócone do kamery, rozłożone na powłokach brył. Brzeg jest postrzępiony, są prześwity,
// a trójkątów jest kilka razy mniej niż w pełnej bryle. position = środek kępy, corner = przesunięcie rogu w metrach.
const LIGHT=[-.45,.75,.48],LL=Math.hypot(...LIGHT);
function cards(list,cell){
  const pos=[],col=[],cor=[],uv=[],ys=list.map(c=>c[1]),lo=Math.min(...ys),hi=Math.max(...ys);
  list.forEach(([x,y,z,r,nx,ny,nz],i)=>{
    const a=(hash(i,3)-.5)*(cell?.5:6.28),flip=hash(i,8)<.5?-1:1,c=Math.cos(a)*r,s=Math.sin(a)*r,sun=(nx*LIGHT[0]+ny*LIGHT[1]+nz*LIGHT[2])/LL,k=.50+.20*(y-lo)/(hi-lo||1)+.24*sun+(hash(i,5)-.5)*.12;
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){pos.push(x,y,z);const q=k*(1+.12*v);col.push(q,q,q);cor.push(u*c-v*s,u*s+v*c);uv.push((cell+.5+u*flip*.485)/2,.5+v*.485)}
  });
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('corner',new THREE.Float32BufferAttribute(cor,2));g.setAttribute('leafUv',new THREE.Float32BufferAttribute(uv,2));return g;
}
/** fine: 1 = blisko, 0 = dalej, -1 = bardzo daleko (mniej, za to większych kęp). */
function crown(blobs,fine=1,cell=0){
  const n=fine>0?11:fine===0?5:2,size=fine>0?.62:fine===0?.80:1.05,shell=fine<0?.35:.68,out=[];
  blobs.forEach(([x,y,z,r,sy],b)=>{for(let i=0;i<n;i++){const v=1-2*(i+.5)/n,h=Math.sqrt(1-v*v),w=i*2.39996+b*1.7,k=shell*(.85+.3*hash(i+b*13,2)),nx=Math.cos(w)*h,nz=Math.sin(w)*h;out.push([x+nx*r*k,y+v*r*sy*k,z+nz*r*k,r*size*(.85+.3*hash(b,i+4)),nx*.7+x*.2,v*.8+.1,nz*.7+z*.2])}});
  return cards(out,cell);
}
// świerk: piętra gałęzi, każde z kęp igieł na obwodzie
function spruce(fine=1){
  const out=[],N=fine>0?10:fine===0?8:6;
  for(let t=0;t<N;t++){const f=t/(N-1),y=1.25+f*5.0,r=1.55*(1-f)+.05,n=f>.96?1:Math.max(2,Math.round((fine>0?8:fine===0?5:3)*(1-f*.7)));
    for(let i=0;i<n;i++){const w=i/n*6.283+t*1.3;out.push([Math.cos(w)*r*.72,y-r*.12,Math.sin(w)*r*.72,(fine>0?.66:fine===0?.88:1.12)*(1-f*.55),Math.cos(w)*.8,.25,Math.sin(w)*.8])}}
  return cards(out,1);
}
/** Atlas kęp: lewa połowa liście, prawa igły. R = jasność, G = obrys, więc zmniejszone kopie nie ciemnieją na brzegach. */
let atlas=null;
export function leafAtlas(){
  if(atlas)return atlas;const n=256,c=document.createElement('canvas');c.width=n*2;c.height=n;const x=c.getContext('2d');x.fillStyle='rgb(120,0,0)';x.fillRect(0,0,n*2,n);
  let s=17;const rnd=()=>(s=(s*16807)%2147483647)/2147483647,h=n/2;
  for(let i=0;i<620;i++){ // liście od spodu do wierzchu: dolne ciemne, górne jasne
    const f=i/620,w=rnd()*6.283,r=Math.sqrt(rnd())*(h-20)*(.80+.20*Math.sin(w*5+1)*Math.sin(w*3)),X=h+Math.cos(w)*r,Y=h+Math.sin(w)*r,l=Math.round(255*Math.min(1,.34+.42*f+.14*(1-Y/n)+(rnd()-.5)*.26));
    x.fillStyle=`rgb(${l},255,0)`;x.beginPath();x.ellipse(X,Y,5.5+rnd()*5.5,3+rnd()*3,rnd()*6.283,0,6.283);x.fill();
  }
  x.lineCap='round';
  for(let i=0;i<46;i++){const f=i/46,w=rnd()*6.283,r=Math.sqrt(rnd())*(h-58),X=n+h+Math.cos(w)*r,Y=h+Math.sin(w)*r*.9,d=Math.atan2(Y-h+18,X-n-h)+(rnd()-.5)*.7,len=34+rnd()*18;
    for(let q=0;q<len;q+=1.7)for(const e of [-1,1]){const a=d+e*(.75+rnd()*.35),px=X+Math.cos(d)*(q-len/2),py=Y+Math.sin(d)*(q-len/2)+q*q*.004,m=(7+rnd()*6)*(1-q/len*.5),l=Math.round(255*Math.min(1,.32+.42*f+(rnd()-.5)*.28));x.strokeStyle=`rgb(${l},255,0)`;x.lineWidth=2.1;x.beginPath();x.moveTo(px,py);x.lineTo(px+Math.cos(a)*m,py+Math.sin(a)*m);x.stroke()}}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.NoColorSpace;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=4;return atlas=t;
}
/** Drzewo liściaste zimą: gałęzie rozchodzące się z pnia. Wysokość i rozpiętość jak u korony, którą zastępuje. */
function bare(name,fine=1){
  const [H,W,up]={round:[6.4,2.1,.75],tall:[7,1.5,1.1],broad:[6.6,2.9,.55],airy:[7.4,1.4,1],column:[8.4,.85,2.2],bush:[1.8,1.2,1]}[name],pos=[],col=[];let s=11;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  const limb=(a,b,r0,r1,shade)=>{const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...d)||1,x=Math.abs(d[1]/l)>.9?[1,0,0]:[0,1,0],u=[d[1]*x[2]-d[2]*x[1],d[2]*x[0]-d[0]*x[2],d[0]*x[1]-d[1]*x[0]],q=Math.hypot(...u)||1,U=u.map(v=>v/q),V=[(d[1]*U[2]-d[2]*U[1])/l,(d[2]*U[0]-d[0]*U[2])/l,(d[0]*U[1]-d[1]*U[0])/l],P=(c,r,i)=>{const g=i*2.0944;return [0,1,2].map(k=>c[k]+(U[k]*Math.cos(g)+V[k]*Math.sin(g))*r)};
    for(let i=0;i<3;i++)for(const v of [P(a,r0,i),P(b,r1,i),P(a,r0,i+1),P(a,r0,i+1),P(b,r1,i),P(b,r1,i+1)]){pos.push(...v);col.push(.42*shade,.34*shade,.28*shade)}};
  const grow=(a,dir,len,r,lvl)=>{const b=[a[0]+dir[0]*len,a[1]+dir[1]*len,a[2]+dir[2]*len];limb(a,b,r,r*.62,.8+rnd()*.35);if(lvl<=0)return;const n=lvl>1?3:fine>0?4:2;
    for(let i=0;i<n;i++){const t=.45+.55*(i+1)/n,g=rnd()*6.28,k=.75,D=[dir[0]+Math.cos(g)*k,dir[1]+.28*up,dir[2]+Math.sin(g)*k],q=Math.hypot(...D);grow([a[0]+dir[0]*len*t,a[1]+dir[1]*len*t,a[2]+dir[2]*len*t],D.map(v=>v/q),len*(.52+rnd()*.2),r*.48,lvl-1)}};
  if(name==='bush'){for(let i=0;i<(fine>0?9:6);i++){const g=i*2.4,D=[Math.cos(g)*.7,1,Math.sin(g)*.7],q=Math.hypot(...D);grow([Math.cos(g)*.15,0,Math.sin(g)*.15],D.map(v=>v/q),.8,.03,fine>0?2:fine===0?1:0)}}
  else{const top=H*.62;limb([0,3.2,0],[.08,top,.05],.1,.05,.9);const N=fine>0?9:fine===0?7:6;
  for(let i=0;i<N;i++){const y=2.3+(top-2.3)*(i+.5)/N,g=i*2.4+rnd()*.5,e=W*(1-.35*i/N),D=[Math.cos(g)*e,up*e*(.7+.5*i/N),Math.sin(g)*e],q=Math.hypot(...D);grow([0,y,0],D.map(v=>v/q),Math.min(q*.62,(H-y)*.62),.055,fine>0?2:fine===0?1:0)}
  grow([.08,top,.05],[0,1,0],(H-top)*.55,.05,fine>0?2:fine===0?1:0)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));return g;
}
const LEAVES=['#3c5c2e','#4a6b33','#35502c','#566f3a','#41603a','#5c6b38'],NEEDLES=['#223d2b','#2c4a32'],BIRCH=['#61793d','#6b8245','#587038'];
// kształty koron: [nazwa, geometria, wysokość wzorca]
const geos=new Map(),shapeGeo=(n,d=1)=>{const k=n+d;if(!geos.has(k))geos.set(k,SHAPES[n](d));return geos.get(k).clone()}; // kształt liczony raz, miasto dostaje kopię, którą może zwolnić
const SHAPES={
  round:d=>crown([[0,4.2,0,1.7,.95],[1.15,3.8,.35,1.15,.9],[-1.05,3.9,-.45,1.2,.9],[.15,5.35,-.15,1.2,.9],[.25,3.7,-1.15,1.05,.85],[-.35,3.75,1.1,1.1,.85]],d),
  tall:d=>crown([[0,3.6,0,1.25,1.05],[.55,4.7,.2,1.1,1],[-.5,4.9,-.25,1.05,1],[0,6.1,.05,.95,1.1],[.35,3.1,-.6,.85,.8]],d),
  broad:d=>crown([[0,4.5,0,1.9,1],[1.5,4.0,.3,1.45,1],[-1.45,4.1,.35,1.5,1],[.2,3.9,1.5,1.4,1],[-.1,4.0,-1.5,1.45,1],[.75,5.6,.45,1.35,.95],[-.7,5.7,-.5,1.3,.95]],d),
  airy:d=>crown([[0,3.9,0,.95,1.2],[.5,4.9,.2,.8,1.15],[-.45,4.6,-.3,.8,1.15],[.1,5.9,-.1,.75,1.25],[0,6.9,0,.5,1.3],[-.3,3.2,.5,.6,1]],d),
  column:d=>crown([[0,2.6,0,.85,1.5],[.1,4.2,.1,.95,1.5],[-.1,5.9,0,.85,1.5],[0,7.5,0,.6,1.6]],d),
  pine:d=>crown([[0,5.6,0,1.35,.6],[.95,5.1,.3,.95,.55],[-.9,5.2,-.35,.95,.55],[.1,6.4,0,.95,.6],[-.3,4.6,.8,.6,.5]],d,1),
  // krzew: kopuły liści od samej ziemi
  bush:d=>crown([[0,.75,0,1.05,.95],[.95,.6,.3,.8,.9],[-.8,.55,.5,.85,.85],[.1,.6,-.9,.8,.9]],d),
  cone:spruce
};
const RADIUS={round:2.5,tall:1.9,broad:3.1,airy:1.6,column:1.1,pine:2,cone:1.9,bush:1.7}; // promień korony kształtu w skali 1
const HIGH={round:6.4,tall:7,broad:6.6,airy:7.5,column:8.4,pine:7,cone:7,bush:1.8};
const GENUS={Betula:'airy',Populus:'column',Quercus:'broad',Tilia:'broad',Acer:'round',Aesculus:'broad',Fagus:'broad',Fraxinus:'tall',Pinus:'pine',Larix:'cone',Picea:'cone',Abies:'cone'};
/** Co dane mówią o drzewie: gatunek i wysokość. */
export function treeHint(t){const g=(t.genus||t.species||t.taxon||'').split(' ')[0],h=parseFloat(t.height);return {shape:GENUS[g],tall:h>1.5&&h<45?h:0}}
/** Odmiana korony dla drzewa bez opisu; zależy tylko od miejsca. variety=false: trzy kształty zamiast siedmiu. */
export function shapeOf(t,variety){
  if(t.shape==='bush')return 'bush';const k=t.k||[t.x,t.z],a=hash(k[0]+7,k[1]);
  if(!variety)return t.needle||/cone|pine/.test(t.shape)?'cone':a<.35?'tall':'round';
  if(t.shape)return t.shape;if(t.needle)return a<.3?'pine':'cone';
  return a<.27?'tall':a<.55?'round':a<.78?'broad':a<.95?'airy':'column';
}
/** list: [{x,z,needle,shape,tall}] → grupa instancji */
export function makeTrees(list,variety=true){
  const group=new THREE.Group(),crowns=[],cells=[],leafy=[],white=new THREE.Color('#fff');let cold=false;
  /** Zima: drzewa liściaste tracą liście, iglaste zostają. */
  const winter=on=>{if(on===cold)return;cold=on;const G=new Map(),geo=(n,d)=>{const k=n+d;if(!G.has(k))G.set(k,bare(n,d));return G.get(k)};
    for(const {name,c} of leafy)for(const [mesh,d] of [[c.hi,1],[c.lo,0],[c.far,-1]]){mesh.userData.full??=[mesh.geometry,mesh.instanceColor];mesh.geometry=on?geo(name,d):mesh.userData.full[0];mesh.instanceColor=on?null:mesh.userData.full[1]}
    for(const m of crowns)m.needsUpdate=true};
  // blisko pełna korona, dalej prostsza bryła: z daleka nie widać różnicy, a karta liczy cztery razy mniej
  const dense=list.length>450; // w lesie drzewa zasłaniają się nawzajem, więc pełne korony wystarczą bliżej
  const lod=(x,z,near)=>{if(dense)near*=cold?.2:.8;const edge=cold&&dense?35:95;for(const c of cells){const d=Math.hypot(c.x-x,c.z-z)-c.r,hi=d<near+(c.hi.visible?12:0),far=!hi&&d>edge-(c.far.visible?10:0);c.hi.visible=hi;c.lo.visible=!hi&&!far;c.far.visible=far}};
  if(!list.length)return {group,crowns,lod,winter};
  const m=new THREE.Matrix4(),q=new THREE.Quaternion(),lean=new THREE.Euler();for(const t of list)t.look=shapeOf(t,variety);
  const place=(geo,mat,all,palette,low=geo,far=low)=>{let first=null;for(const items of groupItems(all,dense?70:130)){
    const hi=put(geo,mat,items,palette),b=hi.boundingSphere,[lo,dal]=[low,far].map(g=>{const o=new THREE.InstancedMesh(g,mat,items.length);o.instanceMatrix=hi.instanceMatrix;o.instanceColor=hi.instanceColor;o.boundingSphere=b;o.visible=false;group.add(o);return o});
    cells.push({hi,lo,far:dal,x:b.center.x,z:b.center.z,r:b.radius});first||=hi}return first};
  const put=(geo,mat,items,palette)=>{
    const mesh=new THREE.InstancedMesh(geo,mat,items.length);
    items.forEach((t,i)=>{
      const k=t.k||[t.x,t.z],a=hash(k[0],k[1]),b=hash(k[1],k[0]),s=t.tall?Math.min(2.6,Math.max(.35,t.tall/HIGH[t.look])):.72+b*.55,w=t.wide?Math.min(2.9,Math.max(.45,t.wide/RADIUS[t.look])):Math.min(s,1.9)*(.88+hash(k[0]+3,k[1]+5)*.26); // zmierzona szerokość korony
      lean.set((b-.5)*.09,a*6.28,(a-.5)*.09);
      mesh.setMatrixAt(i,m.compose(new THREE.Vector3(t.x,0,t.z),q.setFromEuler(lean),new THREE.Vector3(w,s*(t.tall?1:.9+a*.25),w)));
      if(palette)mesh.setColorAt(i,new THREE.Color(palette[a*palette.length|0]));
    });
    mesh.computeBoundingSphere();mesh.boundingSphere.radius+=3;group.add(mesh);return mesh;
  };
  const basic=o=>new THREE.MeshBasicMaterial({fog:false,toneMapped:false,...o});
  const bark=basic({color:'#50483e'}),stem=(h,items)=>items.length&&place(new THREE.CylinderGeometry(.08,.16,h,7).translate(0,h/2,0),bark,items,null,new THREE.CylinderGeometry(.08,.16,h,3,1,true).translate(0,h/2,0));
  stem(3.4,list.filter(t=>t.look!=='pine'&&t.look!=='bush'));stem(5.4,list.filter(t=>t.look==='pine')); // sosna ma koronę wysoko, więc pień musi do niej sięgać
  for(const name of Object.keys(SHAPES)){
    const items=list.filter(t=>t.look===name);if(!items.length)continue;
    const palette=/cone|pine/.test(name)?NEEDLES:name==='airy'?BIRCH:LEAVES,from=cells.length,mesh=place(shapeGeo(name),basic({vertexColors:true}),items,palette,shapeGeo(name,0),shapeGeo(name,-1));
    mesh.material.userData.leaves=true;crowns.push(mesh.material);if(palette!==NEEDLES)for(const c of cells.slice(from))leafy.push({name,c});
  }
  return {group,crowns,bark,lod,winter};
}
