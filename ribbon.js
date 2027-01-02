// Wstęga trasy: półprzezroczysta, z obrysem, poświatą i strzałkami płynącymi w kierunku jazdy.
import * as THREE from 'three';
import {RAMP} from './drive-ui.js?v=153';
export function makeRibbon(){
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    uniforms:{phase:{value:0},start:{value:0},color:{value:new THREE.Color('#ff3d9e')},edge:{value:new THREE.Color('#ffd1ea')},ramp:{value:RAMP.slice(1).map(r=>new THREE.Color(r[1]))},at:{value:RAMP.slice(1).map(r=>r[0])}},
    vertexShader:`attribute float across;attribute float along;attribute float flow;varying float vA;varying float vS;varying float vF;
      void main(){vF=flow;vA=across;vS=along;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform float phase;uniform float start;uniform vec3 edge;uniform vec3 ramp[4];uniform float at[4];varying float vA;varying float vS;varying float vF;
      void main(){
        // kolor korka: ta sama skala co na mapie 2D i radarze
        vec3 color=ramp[0];for(int i=1;i<4;i++)color=mix(color,ramp[i],clamp((vF-at[i-1])/(at[i]-at[i-1]),0.0,1.0));
        float a=abs(vA);
        float core=1.0-smoothstep(.52,.56,a);
        float line=smoothstep(.50,.54,a)*(1.0-smoothstep(.60,.64,a));
        float glow=(1.0-smoothstep(.62,1.0,a))*(1.0-core)*.15;
        // środek przygasa w dal, więc długa prosta nie świeci jedną plamą; obrys i strzałki zostają
        float far=smoothstep(12.0,90.0,vS-start),fill=mix(.44,.20,far);
        float s=fract((vS+a*1.6-phase)/8.0);
        float chevron=core*smoothstep(.0,.04,s)*(1.0-smoothstep(.13,.17,s))*(1.0-smoothstep(.34,.46,a));
        vec3 c=mix(mix(color*mix(.86,.7,far),mix(edge,color*1.35+.12,smoothstep(.4,.55,vF)),line),vec3(1.0),chevron*.85);
        float rim=smoothstep(.60,.64,a)*(1.0-smoothstep(.70,.74,a));
        c=mix(c,vec3(.12,.02,.08),rim);
        float alpha=max(core*fill+line*.95+glow+chevron*(.96-fill),rim*.7);
        alpha*=smoothstep(start+2.4,start+10.0,vS)*(1.0-smoothstep(380.0,500.0,vS));
        gl_FragColor=vec4(c,alpha);
      }`});
  const mesh=new THREE.Mesh(new THREE.BufferGeometry(),material);mesh.frustumCulled=false;
  /** pts: [[x,z]] w metrach od kotwicy; lane: odsunięcie na prawo; flow: natężenie 0–1 w każdym punkcie */
  function set(pts,lane=0,width=3,flow=[],lift=[]){
    for(let k=0;k<3;k++)pts=pts.map((p,i)=>i&&i<pts.length-1?[(pts[i-1][0]+2*p[0]+pts[i+1][0])/4,(pts[i-1][1]+2*p[1]+pts[i+1][1])/4]:p); // łagodne łuki zamiast kantów
    const pos=[],across=[],along=[],jam=[],idx=[];let run=0;
    for(let i=0;i<pts.length;i++){
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,r=[-(b[1]-a[1])/l,(b[0]-a[0])/l];
      if(i)run+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
      for(const k of [-1,1]){pos.push(pts[i][0]+r[0]*(lane+k*width/2),.22+(lift[i]||0),pts[i][1]+r[1]*(lane+k*width/2));across.push(k);along.push(run);jam.push(flow[i]||0)}
      if(i){const n=i*2;idx.push(n-2,n-1,n,n-1,n+1,n)}
    }
    mesh.geometry.dispose();
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('across',new THREE.Float32BufferAttribute(across,1));g.setAttribute('along',new THREE.Float32BufferAttribute(along,1));
    g.setAttribute('flow',new THREE.Float32BufferAttribute(jam,1));g.setIndex(idx);mesh.geometry=g;
  }
  return {mesh,set,/** car: ile metrów od początku wstęgi jest auto; wstęga zaczyna się dopiero przed maską */
    tick:(dt,speed,car=0)=>{material.uniforms.phase.value=(material.uniforms.phase.value+dt*speed)%8;material.uniforms.start.value=car}};
}
