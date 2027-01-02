// Korki na jezdni w widoku 3D: kolorowe pasy na właściwym pasie ruchu, także na wiaduktach.
import * as THREE from 'three';
import {LEVEL,sample} from './jams.js?v=152';
const D=Math.PI/180;
export function makeJamRoad(){
  const mat=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide,fog:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6}),mesh=new THREE.Mesh(new THREE.BufferGeometry(),mat);
  mesh.frustumCulled=false;mesh.renderOrder=-1;mesh.visible=false;
  return {mesh,
    /** place(p,bearing) → {side,lift,road} albo null; toXZ: [lon,lat] → [x,z] metrów; skip(p,b): true, gdy tędy biegnie wstęga trasy */
    set(list,{place,toXZ,skip=()=>false,wide=1.25}){
      const pos=[],col=[],c=new THREE.Color();
      for(const j of list){
        c.set(LEVEL[j.level].color);let prev=null;
        for(const s of sample(j.line)){
          if(skip(s.p,s.b)){prev=null;continue}
          // cała jezdnia w tę stronę: połowa drogi dwukierunkowej albo pełna szerokość jednokierunkowej
          const f=place(s.p,s.b),r=f?.road,w=r?.w||0,part=r&&!r.oneway&&r.fwd>0&&r.back>0?(f.reversed?r.back:r.fwd)/(r.fwd+r.back):.5,
            half=w?Math.max(1,(r.oneway?w/2:w*part/2)-.35):wide,k=w?f.side+(r.oneway?0:w*(1-part)/2):1.7,y=(f?.lift||0)+.07,[x,z]=toXZ(s.p),n=[Math.cos(s.b*D),Math.sin(s.b*D)],q=o=>[x+n[0]*(k+o),y,z+n[1]*(k+o)],now=[q(-half),q(half)];
          if(prev){for(const v of [prev[0],prev[1],now[1],prev[0],now[1],now[0]]){pos.push(...v);col.push(c.r,c.g,c.b)}}prev=now;
        }
      }
      mesh.geometry.dispose();const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));mesh.geometry=g;mesh.visible=pos.length>0;return pos.length/18;
    }};
}
