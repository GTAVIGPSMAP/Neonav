// Słońce: prawdziwe położenie na niebie, mapa cieni i światło wspólne dla całego miasta.
// Cienie liczą się raz na kilkanaście metrów jazdy, a nie w każdej klatce, więc telefon ich prawie nie odczuwa.
import * as THREE from 'three';
const D=Math.PI/180;
/** Wysokość i azymut słońca w stopniach (azymut od północy, zgodnie z zegarem). */
export function sunAt(now,[lng,lat]){
  const day=(now-new Date(now.getFullYear(),0,0))/864e5,dec=-23.44*Math.cos(2*Math.PI*(day+10)/365)*D,ha=(now.getUTCHours()+now.getUTCMinutes()/60+lng/15-12)*15*D,p=lat*D;
  const el=Math.asin(Math.sin(p)*Math.sin(dec)+Math.cos(p)*Math.cos(dec)*Math.cos(ha));
  return {el:el/D,az:(Math.atan2(Math.sin(ha),Math.cos(ha)*Math.sin(p)-Math.tan(dec)*Math.cos(p))/D+540)%360};
}
/** Kierunek do słońca w układzie miasta (x wschód, y góra, z południe). Nisko nad horyzontem cienie byłyby nieskończone, więc kąt ma dolną granicę. */
export function sunVector({el,az},low=11){const e=Math.max(low,el)*D,a=az*D;return [Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e)]}
/** Siła słońca 0–1: chmury, mgła i zmierzch gaszą cienie. */
export function sunPower(l,el){
  if(l.name==='night'||l.name==='tunnel'||el<1)return 0;const w=l.weather,dull=w?Math.min(1,Math.max(0,(w.cloud-.45)/.5)*.92+w.wet*.25+w.fog*.8):0;
  return Math.max(0,1-dull)*Math.min(1,(el-1)/6);
}
export const SIZE=190,MAP=1536; // bok kwadratu z cieniami w metrach i w pikselach
/** Uniformy dokładane do wspólnego zestawu mgły, więc zna je każdy materiał miasta. */
export const sunUniforms=()=>({sunMap:{value:null},sunM:{value:new THREE.Matrix4()},sunDirW:{value:new THREE.Vector3(-.45,.75,.48).normalize()},sunK:{value:0},sunTone:{value:new THREE.Color('#fff')},carBox:{value:new THREE.Vector4(0,0,0,0)},carAt:{value:new THREE.Vector4(0,0,0,-1)},cutEye:{value:new THREE.Vector4(0,0,0,0)},cutCar:{value:new THREE.Vector3()}});
export const SUN=`uniform highp sampler2D sunMap;uniform mat4 sunM;uniform vec3 sunDirW;uniform float sunK;uniform vec3 sunTone;uniform vec4 carBox;uniform vec4 carAt;uniform vec4 cutEye;uniform vec3 cutCar;
  // ściana między kamerą a autem: miękki otwór wokół linii wzroku, nigdy nisko przy ziemi. cutEye.w: siła 0–1
  bool cutAway(vec3 p,vec2 px){
    if(cutEye.w<.02||p.y<cutCar.y+1.1)return false;vec3 a=cutCar+vec3(0.0,.9,0.0)-cutEye.xyz,b=p-cutEye.xyz;float l=length(a),t=dot(a,b)/(l*l);if(t>1.0-3.0/l)return false;t=max(t,0.0);
    float r=2.2+18.0*t*(1.0-t),k=(1.0-smoothstep(r*.72,r,length(b-a*t)))*cutEye.w;return fract(52.9829189*fract(dot(floor(px),vec2(.06711056,.00583715))))<k;}
  // cień auta kierowcy liczony wprost z dwóch brył: nadwozia i kabiny, więc jedzie płynnie z autem
  float carShade(vec3 p){
    if(carBox.x<.1)return 1.0;vec2 r=p.xz-carAt.xy;if(dot(r,r)>900.0)return 1.0;
    vec3 o=vec3(dot(r,carAt.zw),p.y,dot(r,vec2(-carAt.w,carAt.z))),d=vec3(dot(sunDirW.xz,carAt.zw),sunDirW.y,dot(sunDirW.xz,vec2(-carAt.w,carAt.z)));d+=vec3(1e-4);float dark=0.0;
    for(int i=0;i<2;i++){float low=i==0?.18:.5,top=i==0?carBox.w:carBox.z,k=i==0?1.0:.52;vec3 c=vec3(i==0?0.0:-carBox.x*.08,(low+top)*.5,0.0),h=vec3(carBox.x*k,(top-low)*.5,carBox.y*(i==0?1.0:.86));
      vec3 a=(c-h-o)/d,b=(c+h-o)/d,mn=min(a,b),mx=max(a,b);float t=min(mx.x,min(mx.y,mx.z))-max(max(mn.x,max(mn.y,mn.z)),0.0);dark=max(dark,smoothstep(0.0,.42,t));}
    return 1.0-dark;
  }
  float sunTap(vec2 u,float z){return step(z,texture2D(sunMap,u).r);}
  /** 1 = słońce, 0 = cień. bias w metrach. */
  float sunlit(vec3 p,float bias){
    if(sunK<.02)return 1.0;vec4 q=sunM*vec4(p+sunDirW*bias,1.0);vec3 s=q.xyz*.5+.5;float edge=max(abs(q.x),abs(q.y));if(edge>.995||s.z>1.0)return 1.0;
    vec2 g=s.xy*${MAP}.0-.5,f=fract(g),b=(floor(g)+.5)/${MAP}.0;const float e=1.0/${MAP}.0;
    float l=mix(mix(sunTap(b,s.z),sunTap(b+vec2(e,0.0),s.z),f.x),mix(sunTap(b+vec2(0.0,e),s.z),sunTap(b+vec2(e,e),s.z),f.x),f.y);
    return mix(l,1.0,smoothstep(.86,.99,edge));
  }
  vec3 sunned(vec3 c,vec3 p,float bias,float deep){if(sunK<.02)return c;float l=min(sunlit(p,bias),carShade(p));return c*mix(vec3(1.0),mix(vec3(.49,.54,.615)*(1.0-deep)+deep,sunTone,l),sunK);}
`;
const DEPTH={
  solid:'attribute vec3 leafDummy;void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0);}'.replace('attribute vec3 leafDummy;',''),
  inst:'void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0);}',
  // kępy liści stoją przodem do słońca, tak jak przy rysowaniu stoją przodem do kamery
  leaf:`attribute vec2 corner;attribute vec2 leafUv;uniform vec3 sunDirW;varying vec3 vCard;void main(){vCard=vec3(leafUv,dot(corner,corner)>0.0?1.0:0.0);vec3 a=(instanceMatrix*vec4(position,1.0)).xyz,s=normalize(vec3(sunDirW.z,0.0,-sunDirW.x)),o=cross(sunDirW,s);
    a+=(s*corner.x+o*corner.y)*.5*(length(instanceMatrix[0].xyz)+length(instanceMatrix[1].xyz));gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(a,1.0);}`
};
/** Mapa cieni jednego miasta. casters(): lista siatek z userData.cast na materiale. */
export function makeSun(U,leafMap){
  const cam=new THREE.OrthographicCamera(-SIZE/2,SIZE/2,SIZE/2,-SIZE/2,1,700),mats=new Map();let target=null,last=null;
  const mat=k=>{if(!mats.has(k))mats.set(k,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{sunDirW:U.sunDirW,leafMap:{value:k==='leaf'?leafMap():null}},vertexShader:DEPTH[k],
    fragmentShader:k==='leaf'?'uniform sampler2D leafMap;varying vec3 vCard;void main(){if(vCard.z>.5&&texture2D(leafMap,vCard.xy).g<.42)discard;gl_FragColor=vec4(1.0);}':'void main(){gl_FragColor=vec4(1.0);}'}));return mats.get(k)};
  /** Rysuje mapę tylko po zmianie: auto odjechało, słońce się przesunęło albo zmieniły się obiekty (stamp). */
  const update=(renderer,group,[x,z],step,stamp)=>{ // step: co ile metrów jazdy; szybko rzadziej, bo cały przebieg kosztuje tyle, co druga klatka
    if(U.sunK.value<.02)return false;
    const d=U.sunDirW.value,key=stamp+'|'+d.x.toFixed(3)+d.y.toFixed(3);if(last&&last.key===key&&Math.hypot(last.x-x,last.z-z)<step)return false;
    if(!target){target=new THREE.WebGLRenderTarget(MAP,MAP,{depthTexture:new THREE.DepthTexture(MAP,MAP,THREE.UnsignedIntType)});target.texture.generateMipmaps=false;U.sunMap.value=target.depthTexture}
    last={x,z,key};
    // środek przyczepiony do siatki pikseli: krawędzie cieni nie drżą podczas jazdy
    cam.position.set(x+d.x*350,d.y*350,z+d.z*350);cam.up.set(0,1,0);cam.lookAt(x,0,z);cam.updateMatrixWorld();
    const px=SIZE/MAP,o=new THREE.Vector3(0,0,0).applyMatrix4(cam.matrixWorldInverse),sx=o.x-Math.round(o.x/px)*px,sy=o.y-Math.round(o.y/px)*px;cam.left=-SIZE/2+sx;cam.right=SIZE/2+sx;cam.bottom=-SIZE/2+sy;cam.top=SIZE/2+sy;cam.updateProjectionMatrix();
    const hidden=[],swap=[];group.traverse(m=>{if(!m.isMesh||!m.visible)return;const k=m.material.userData.cast;if(!k){hidden.push(m);return}swap.push([m,m.material]);m.material=mat(k)});for(const m of hidden)m.visible=false;
    const was=U.sunMap.value,color=renderer.getClearColor(new THREE.Color()),alpha=renderer.getClearAlpha(),auto=renderer.autoClear,parent=group.parent;U.sunMap.value=null;
    try{renderer.setRenderTarget(target);renderer.setClearColor(0xffffff,1);renderer.autoClear=true;renderer.render(group,cam)}
    finally{renderer.setRenderTarget(null);renderer.setClearColor(color,alpha);renderer.autoClear=auto;for(const [m,o] of swap)m.material=o;for(const m of hidden)m.visible=true;U.sunMap.value=was;if(parent&&group.parent!==parent)parent.add(group)}
    U.sunM.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);return true;
  };
  return {update,dispose(){target?.depthTexture?.dispose();target?.dispose();for(const m of mats.values())m.dispose()}};
}
/** Cień na zdjęciu terenu: przyciemnia to, co mapa narysowała pod miastem. */
export function groundShade(haze){
  const g=new THREE.PlaneGeometry(SIZE*2.4,SIZE*2.4);g.rotateX(-Math.PI/2);
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({depthWrite:false,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.DstColorFactor,blendDst:THREE.SrcColorFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,uniforms:{...haze},
    vertexShader:'varying vec3 vP;void main(){vec4 p=modelMatrix*vec4(position,1.0);vP=p.xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:SUN+'varying vec3 vP;void main(){gl_FragColor=vec4(sunned(vec3(.5),vP,.05,0.0),1.0);}'}));
  m.frustumCulled=false;return m;
}
