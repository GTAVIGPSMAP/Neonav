// Dzielenie dużych siatek na kwadraty. Karta graficzna pomija te, których nie widać (za plecami i z boku); obraz się nie zmienia.
import * as THREE from 'three';
import {CELL,groupTriangles} from './grid.js?v=153';
/** Siatka bez indeksu zamienia się w kilka, które dzielą te same bufory. Zwraca liczbę kawałków. */
export function splitMesh(mesh,cell=CELL,least=2000){
  const g=mesh.geometry,p=g.attributes?.position;if(!p||g.index||p.count<least*3)return 1;
  const parts=groupTriangles(p.array,cell);if(parts.length<2)return 1;
  parts.forEach((c,i)=>{
    const s=new THREE.BufferGeometry();for(const [n,a] of Object.entries(g.attributes))s.setAttribute(n,a);s.setIndex(new THREE.BufferAttribute(c.index,1));
    s.boundingBox=new THREE.Box3(new THREE.Vector3(...c.min),new THREE.Vector3(...c.max));s.boundingSphere=s.boundingBox.getBoundingSphere(new THREE.Sphere());s.boundingSphere.radius+=2;
    if(!i){mesh.geometry=s;mesh.frustumCulled=true;return}
    const m=new THREE.Mesh(s,mesh.material);m.renderOrder=mesh.renderOrder;m.matrixAutoUpdate=false;mesh.add(m);
  });
  return parts.length;
}
