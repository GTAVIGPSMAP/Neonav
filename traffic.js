// Rysowanie ruchu: instancje, więc kilkanaście aut kosztuje kilka wywołań rysowania.
import * as THREE from 'three';
import {createSim} from './trafficsim.js?v=152';
const PAINT=['#d9dbde','#1f2228','#8b9097','#7a1f24','#24456e','#e8e6e0','#3f4a3c','#55585e'].map(c=>new THREE.Color(c));
// sylwetka z profilu bocznego (x = długość, y = wysokość), wyciągnięta na szerokość z lekkim zaokrągleniem
function profile(points,width,bevel,fine=true){
  const shape=new THREE.Shape();shape.moveTo(...points[0]);
  for(const p of points.slice(1))p.length===4?shape.quadraticCurveTo(...p):shape.lineTo(...p);
  const g=new THREE.ExtrudeGeometry(shape,{depth:width-2*bevel,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:fine?2:1,curveSegments:fine?5:4});
  g.translate(0,0,-(width-2*bevel)/2);g.rotateY(-Math.PI/2);return g; // przód w stronę +z
}
// stałe cieniowanie zależne od nachylenia ścianki, żeby bryła nie była płaską plamą
function shaded(g){
  g.computeVertexNormals();const n=g.attributes.normal,col=[];
  for(let i=0;i<n.count;i++){const s=Math.min(1,.62+.38*Math.max(0,n.getY(i))+.12*Math.abs(n.getX(i)));col.push(s,s,s)}
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));return g;
}
function merge(list){
  const pos=[];for(const g of list){const p=(g.index?g.toNonIndexed():g).attributes.position;for(let i=0;i<p.count;i++)pos.push(p.getX(i),p.getY(i),p.getZ(i))}
  const out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));return out;
}
const KINDS=[[1,1,1],[.97,1.03,.88],[1.04,1.16,1.02],[1,1,1.07]].map(k=>new THREE.Vector3(...k)); // sedan, mały, SUV, kombi: te same bryły w innych proporcjach
/** Instancje samochodów; używane przez ruch i auta zaparkowane. */
/** lean: lżejsza siatka i różne nadwozia dla wielu aut stojących na parkingach. */
export function makeCars(max,{lean=false}={}){
  const fine=!lean;
  const group=new THREE.Group(),basic=o=>new THREE.MeshBasicMaterial({fog:false,toneMapped:false,...o});
  const part=(g,mat)=>{const m=new THREE.InstancedMesh(g,mat,max);m.frustumCulled=false;m.count=0;group.add(m);return m};
  const box=(w,h,l,x,y,z)=>{const g=new THREE.BoxGeometry(w,h,l);g.translate(x,y,z);return g};
  const wheels=(r,w)=>merge([-.86,.86].flatMap(x=>[1.38,-1.34].map(z=>{const g=new THREE.CylinderGeometry(r,r,w,fine?14:12);g.rotateZ(Math.PI/2);g.translate(x*(w<.2?1.125:1),.34,z);return g})));
  const shadow=part(box(2.25,.01,4.7,0,.07,0),basic({color:'#000',transparent:true,opacity:.35,depthWrite:false}));
  const body=part(shaded(profile([[-2.1,.34],[2.05,.34],[2.25,.48,2.17,.72],[1.9,.86,1.05,.95],[-1.55,1],[-2.18,.98,-2.18,.72],[-2.2,.4,-2.1,.34]],1.84,.09,fine)),basic({vertexColors:true}));
  const glass=part(shaded(profile([[-1.55,.98],[1.1,.93],[.35,1.4],[.05,1.5,-.35,1.49],[-.95,1.46,-1.55,.98]],1.64,.05,fine)),basic({color:'#26313d',vertexColors:true}));
  const roof=part(shaded(profile([[-.95,1.43],[.3,1.43],[0,1.53,-.35,1.52],[-.7,1.52,-.95,1.43]],1.5,.04,fine)),basic({vertexColors:true}));
  const tyres=part(wheels(.34,.24),basic({color:'#101114'})),rims=part(wheels(.2,.04),basic({color:'#9aa0a8'}));
  const head=part(merge([box(.42,.11,.06,-.55,.7,2.24),box(.42,.11,.06,.55,.7,2.24)]),basic({color:'#fff4d6'}));
  const tail=part(merge([box(.46,.11,.06,-.58,.82,-2.24),box(.46,.11,.06,.58,.82,-2.24)]),basic({color:'#c4202e'}));
  const all=[shadow,body,glass,roof,tyres,rims,head,tail],m=new THREE.Matrix4(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),one=new THREE.Vector3(1,1,1);
  /** list: [{p:[x,z], u:[x,z], color}] */
  function set(list){
    const cars=list.slice(0,max);
    for(const mesh of all)mesh.count=cars.length;
    cars.forEach((c,i)=>{
      m.compose(new THREE.Vector3(c.p[0],0,c.p[1]),q.setFromAxisAngle(up,Math.atan2(c.u[0],c.u[1])),lean?KINDS[(c.kind||0)%KINDS.length]:one);
      for(const mesh of all)mesh.setMatrixAt(i,m);
      body.setColorAt(i,PAINT[c.color%PAINT.length]);roof.setColorAt(i,PAINT[c.color%PAINT.length]);
    });
    for(const mesh of all)mesh.instanceMatrix.needsUpdate=true;
    if(body.instanceColor)body.instanceColor.needsUpdate=roof.instanceColor.needsUpdate=true;
  }
  return {group,set,setNight(dark){head.visible=dark},paint:[body.material,roof.material]};
}
export function makeTraffic(max=8,routeGap=10){
  const view=makeCars(max),group=view.group;
  let sim=null;
  return {
    group,
    setRoads(ways){sim=createSim(ways,Math.random,max,routeGap)},
    setNight:view.setNight,
    step(dt,me,path){if(sim)view.set(sim.step(dt,me,path))}
  };
}
