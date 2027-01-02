// Nawierzchnia: atlas asfaltu i shadery jezdni, farby, znaków i odblasków. Bez świateł three.js i bez śledzenia promieni:
// jeden wspólny zestaw uniformów, w asfalcie dwa odczyty tekstury na piksel.
import * as THREE from 'three';
import {HAZE,LAMPS} from './facade.js?v=151';
import {MAT,MATS} from './materials.js?v=151';
let shared=null;
/** Kafel 256×256, bez widocznych krawędzi. R: ziarno kruszywa, G: spękania i łaty, B: plamy (zużycie, kałuże). */
export function asphaltAtlas(){
  if(shared)return shared;
  const n=256,c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d'),img=x.createImageData(n,n),d=img.data;
  let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647,grid=k=>{const g=new Float32Array(k*k);for(let i=0;i<g.length;i++)g[i]=rnd();return {k,g}};
  const at=({k,g},u,v)=>{const a=u*k,b=v*k,i=Math.floor(a),j=Math.floor(b),f=a-i,h=b-j,q=f*f*(3-2*f),r=h*h*(3-2*h),p=(m,l)=>g[(l%k)*k+m%k];return (p(i,j)*(1-q)+p(i+1,j)*q)*(1-r)+(p(i,j+1)*(1-q)+p(i+1,j+1)*q)*r};
  const A=grid(128),B=grid(40),C=grid(7),D=grid(17);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const u=i/n,v=j/n,o=(j*n+i)*4,stone=rnd();d[o]=255*Math.min(1,at(A,u,v)*.55+at(B,u,v)*.25+(stone>.93?.42:stone*.2));d[o+1]=0;d[o+2]=255*(at(C,u,v)*.62+at(D,u,v)*.38);d[o+3]=255}
  // spękania: błądzące linie, zawijane na krawędziach
  for(let k=0;k<5;k++){let a=rnd()*n,b=rnd()*n,w=rnd()*6.28;for(let q=0;q<190;q++){w+=(rnd()-.5)*.7;a+=Math.cos(w);b+=Math.sin(w);const i=((Math.round(a)%n)+n)%n,j=((Math.round(b)%n)+n)%n;d[(j*n+i)*4+1]=235;d[(j*n+(i+1)%n)*4+1]=120}}
  x.putImageData(img,0,0);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=8;return shared=t;
}
// snop reflektorów w płaszczyźnie ziemi: car = pozycja i kierunek auta, power = 0 w dzień
const BEAM=`uniform vec4 car;uniform float power;
  float beam(vec3 p,float far){vec2 q=p.xz-car.xy;float y=dot(q,car.zw),s=q.x*car.w-q.y*car.z;if(y<1.0)return 0.0;float w=1.3+y*.2;return exp(-s*s/(w*w))*smoothstep(1.0,7.0,y)*(1.0-smoothstep(far*.6,far,y))/(1.0+y*y*.0011);}`;
const VERTEX='varying vec3 vC;varying vec3 vP;';
export function driveUniforms(){return {car:{value:new THREE.Vector4(0,0,0,-1)},power:{value:0}}}
/** rich=false (FREE): ziarno i łaty. rich=true (PRO): koleiny, szorstkość, mokra nawierzchnia, odbicia latarni i reflektory. */
export function asphaltMaterial(rich,drive=driveUniforms()){
  const U={atlas:{value:asphaltAtlas()},tint:{value:new THREE.Color('#fff')},sheen:{value:new THREE.Vector4(.7,.76,.85,.12)},eye:{value:new THREE.Vector3(0,6,0)},wet:{value:0},night:{value:0},lamps:{value:Array.from({length:LAMPS},()=>new THREE.Vector4())},...drive};
  return new THREE.ShaderMaterial({side:THREE.DoubleSide,depthWrite:false,vertexColors:true,defines:rich?{RICH:1}:{},uniforms:U,
    vertexShader:VERTEX+'attribute vec3 road;varying vec3 vR;void main(){vC=color;vP=position;vR=road;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:HAZE+BEAM+VERTEX+`uniform sampler2D atlas;uniform vec3 tint;uniform vec4 sheen;uniform vec3 eye;uniform float wet;uniform float night;uniform vec4 lamps[${LAMPS}];varying vec3 vR;
      void main(){
        vec3 rr=vR;bool conc=rr.y>50.0;if(conc)rr.y-=100.0; // +100 przy szerokości pasa: płyty betonowe
        float d=distance(vP,eye);vec3 V=(eye-vP)/max(d,.001);
        vec3 fine=texture2D(atlas,vP.xz*.39).rgb,wide=texture2D(atlas,vP.zx*.043+.37).rgb;
        float near=1.0-smoothstep(18.0,75.0,d);
        // drugie, drobniejsze ziarno przy aucie i smugi wzdłuż jazdy zamiast plam w poprzek
        float grit=texture2D(atlas,vP.xz*1.63+.21).r,close=1.0-smoothstep(7.0,30.0,d),streak=rr.y>.1?texture2D(atlas,vec2(rr.x*.31,rr.z*.0065)).b-.5:0.0;
        // kruszywo ze zdjęcia, dwa obroty w różnej skali, żeby nie było widać powtórzeń; brukowane ulice mają ciepły odcień
        bool sett=vC.r>vC.b*1.08&&vC.r<vC.b*1.5;vec2 w2=vec2(vP.x*.819-vP.z*.574,vP.x*.574+vP.z*.819);
        vec4 m1=sett?mat(${MAT.bruk}.0,vP.xz,vec2(1.5)):mat(${MAT.asfalt}.0,vP.xz,vec2(1.35)),m2=mat(${MAT.asfalt2}.0,w2,vec2(7.3));
        vec3 c=vC*tint*(1.0+(m1.z-1.0)*(sett?1.5:1.15)*(sett?1.0-smoothstep(40.0,110.0,d):near)+(m2.z-1.0)*.8)*(sett?vec3(1.0):vec3(1.13,1.10,1.04))*(1.0+(fine.r-.45)*mix(.62,.22,matsOn)*near+(grit-.45)*mix(.42,.10,matsOn)*close+(wide.b-.5)*(rr.y>.1?.07:.16)+streak*.17);
        c*=1.0-.32*fine.g*near*smoothstep(.52,.75,wide.b);              // spękania tylko w starszych łatach
        float graze=pow(1.0-clamp(V.y,0.0,1.0),9.0);
        #ifdef RICH
          float rut=0.0,seam=0.0;
          if(rr.y>.1){                                                  // vR: metry od lewej krawędzi, szerokość pasa, metry wzdłuż drogi
            float q=rr.x/rr.y,f=fract(q),a=(f-.25)/.1,b=(f-.75)/.1;rut=exp(-a*a)+exp(-b*b);
            float e=min(f,1.0-f)*rr.y;seam=(1.0-smoothstep(.012,.05,e))*near;
            float k=floor(rr.z/43.0),h=fract(sin(k*91.7+floor(q)*37.3)*4375.5),edge=fract(rr.z/43.0)*43.0;
            if(h>.68&&!conc){float in1=smoothstep(4.0,4.03,edge)*(1.0-smoothstep(4.0+h*22.0,4.03+h*22.0,edge));c*=1.0-.13*in1;} // łata po remoncie
            // zalane smołą pęknięcia: wiją się wzdłuż pasa, tylko na części odcinków
            float g=fract(sin(k*41.3+floor(q)*19.1)*9631.7);if(g>.45&&!sett&&!conc&&rr.y<3.55){ // autostrady mają równą, jednolitą nawierzchnię
              float way=.5+.30*(snowN(vec2(rr.z*.16,k*3.1+g*40.0))-.5)*2.0+.05*(snowN(vec2(rr.z*1.3,g*90.0))-.5),cr=abs(f-way)*rr.y,span=smoothstep(3.0,5.0,edge)*(1.0-smoothstep(18.0+g*20.0,20.0+g*20.0,edge));
              c*=1.0-.40*span*(1.0-smoothstep(.018,.045+d*.0012,cr))*(1.0-smoothstep(35.0,80.0,d));}
          }
          if(conc){ // szczeliny co 5 m i płyty o minimalnie różnym odcieniu; drobne ryflowanie zamiast kolein
              float s=rr.z/5.0,cut=min(fract(s),1.0-fract(s))*5.0,slab=fract(sin(floor(s)*12.9+floor(rr.x/rr.y)*78.2)*437.5);
              c*=.97+.06*slab;c*=1.0-.42*(1.0-smoothstep(.012,.03+d*.0011,cut))*(1.0-smoothstep(45.0,110.0,d));rut*=.45;
            }
          c*=1.0+rut*(.055+.05*wide.b)-seam*.28;
          float pool=wet*(rr.y>.1?.42*smoothstep(.5,1.1,rut*.8+wide.b*.35):smoothstep(.40,.74,wide.b)),rough=clamp(mix(.88-.16*rut,.46,wet)-.2*pool+(fine.r-.5)*.12,.12,1.0);
          c*=1.0-.42*wet;
          vec3 N=normalize(vec3((fine.r-.5)*.22*rough+m1.x*.30*near*(1.0-pool),1.0,(fine.b-.5)*.22*rough+m1.y*.30*near*(1.0-pool)));
          float F=.028+.972*pow(1.0-clamp(dot(N,V),0.0,1.0),5.0),gloss=(1.0-rough);
          c+=mix(sheen.rgb,vec3(.16,.18,.23),night)*F*gloss*gloss*(.25+1.5*wet);
          float cone=beam(vP,62.0)*power;c+=c*vec3(1.0,.93,.8)*cone*2.6;
          if(night>.01)for(int i=0;i<${LAMPS};i++){                                    // rozciągnięte odbicia latarni
            vec3 L=lamps[i].xyz-vP;float far=length(L);vec3 H=normalize(V+L/far);float m=mix(.07,.30,rough),nh=clamp(dot(N,H),.02,1.0),t2=(1.0-nh*nh)/(nh*nh);
            c+=vec3(1.0,.74,.42)*exp(-t2/(m*m))*lamps[i].w*night*(.03+.13*wet)*gloss/(1.0+far*far*.006);
          }
        #endif
        if(sunK>.02){float lit=min(sunlit(vP,.05),carShade(vP));vec3 Hs=normalize(V+sunDirW);float nh=max(0.0,Hs.y+(fine.r-.5)*.012*near+dot(m1.xy,Hs.xz)*.10*close);if(!sett)c*=1.0+dot(m1.xy,sunDirW.xz)*.30*sunK*lit*close;else c*=1.0+dot(m1.xy,sunDirW.xz)*.55*sunK*lit*near;c+=sunTone*sunK*lit*(pow(nh,90.0)*(.07+.9*wet)+pow(nh,14.0)*.035)*(1.0+(fine.r-.45)*.7*near);} // słońce odbite w jezdni
        #ifdef RICH
        if(wet>.05&&night<.5&&rr.y>.1){vec3 Rv=reflect(-V,vec3(0.0,1.0,0.0));vec2 sk=Rv.xz/(abs(Rv.y)+.12);float cl=smoothstep(.45,.75,texture2D(atlas,sk*.021+.4).b),pd=wet*smoothstep(.50,.62,wide.b*.7+.3*(1.0-abs(fract(rr.x/rr.y)-.5)*2.0));c=mix(c,mix(sheen.rgb*.62,vec3(.92),cl*.55),pd*(.12+.88*pow(1.0-V.y,3.0)));} // kałuża odbija niebo
        #endif
        if(snow>.01){                                                     // zima: czarne koleiny, między nimi i przy krawężniku ubity śnieg
          float t=0.0,side=.75;if(rr.y>.1){float f=fract(rr.x/rr.y),a=(f-.25)/.13,b=(f-.75)/.13;t=clamp(exp(-a*a)+exp(-b*b),0.0,1.0);float e=min(f,1.0-f)*rr.y;side=1.0-smoothstep(.1,.75,e);}
          float n1=snowN(vP.xz*.8),n2=snowN(vP.xz*4.3+3.0),k=rr.y>.1?(.12+.50*side)*(1.0-t)*smoothstep(.25,.62,n1*.6+n2*.4+.18*side):.30*smoothstep(.15,.85,n1*.75+n2*.25);
          c*=1.0-.26*snow*(1.0-k);c=mix(c,snowTint*(.60+.22*n2),clamp(k*snow*1.15,0.0,.8));
        }
        c=sunned(c,vP,.05,0.0);
        c+=mix(sheen.rgb,vec3(.2,.22,.28),night)*sheen.a*graze*(.35+.65*wide.b)*(1.0-smoothstep(90.0,260.0,d));
        gl_FragColor=vec4(haze(c,vP),1.0);
        #include <colorspace_fragment>
      }`});
}
/** Kafel 256×256 trawy i ziemi: krótkie kreski źdźbeł na drobnych kępach. 128 = bez zmiany jasności. */
let turf=null;
function turfAtlas(){
  if(turf)return turf;const n=256,h=new Float32Array(n*n);let s=11;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  const clump=k=>{const g=Array.from({length:k*k},rnd),at=(i,j)=>g[(j%k)*k+i%k];return (u,v)=>{const a=u*k,b=v*k,i=Math.floor(a),j=Math.floor(b),f=a-i,q=b-j,x=f*f*(3-2*f),y=q*q*(3-2*q);return (at(i,j)*(1-x)+at(i+1,j)*x)*(1-y)+(at(i,j+1)*(1-x)+at(i+1,j+1)*x)*y}},A=clump(9),B=clump(31);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++)h[j*n+i]=(A(i/n,j/n)-.5)*.30+(B(i/n,j/n)-.5)*.34+(rnd()-.5)*.16;
  for(let k=0;k<5200;k++){const x=rnd()*n,y=rnd()*n,w=rnd()*6.283,l=3+rnd()*6,v=(rnd()-.47)*.42;for(let q=0;q<l;q++){const i=(Math.round(x+Math.cos(w)*q)+n)%n,j=(Math.round(y+Math.sin(w)*q)+n)%n;h[j*n+i]=h[j*n+i]*.55+v}}
  const c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d'),d=x.createImageData(n,n);for(let i=0;i<n*n;i++){const v=128+h[i]*255;d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=v;d.data[i*4+3]=255}
  x.putImageData(d,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=8;return turf=t;
}
/** Faktura na zdjęciu terenu. Rysowana przed jezdnią (bez transparent, bo wtedy trafiłaby na wierzch). Zdjęcie ma najwyżej kilkadziesiąt centymetrów na piksel, więc z bliska jest rozmazane; ta warstwa dodaje drobne ziarno, ale nie zmienia tego, co na nim widać. */
export function groundDetail(haze){
  const g=new THREE.CircleGeometry(95,40);g.rotateX(-Math.PI/2);
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({depthWrite:false,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.DstColorFactor,blendDst:THREE.SrcColorFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,uniforms:{atlas:{value:turfAtlas()},eye:{value:new THREE.Vector3(0,6,0)},snow:haze.snow,mats:haze.mats,matsOn:haze.matsOn},
    vertexShader:'varying vec3 vP;void main(){vec4 p=modelMatrix*vec4(position,1.0);vP=p.xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:MATS+`uniform sampler2D atlas;uniform vec3 eye;uniform float snow;varying vec3 vP;
      void main(){float d=distance(vP,eye),near=1.0-smoothstep(10.0,42.0,d),far=1.0-smoothstep(38.0,92.0,d);
        vec2 w=vec2(vP.x*.819-vP.z*.574,vP.x*.574+vP.z*.819);float a=(texture2D(atlas,vP.xz*.47).r+texture2D(atlas,w*.31+.13).r)*.62-.62,b=texture2D(atlas,w.yx*.097+.31).r-.5,c=texture2D(atlas,vP.xz*.029+.7).r-.5;
        float v=(a*.62*near+b*.40*far+c*.30*far)*(1.0-.55*snow);
        vec4 g1=mat(${MAT.trawa}.0,vP.xz,vec2(1.7)),g2=mat(${MAT.trawa}.0,w,vec2(4.9));v=mix(v,(g1.z-1.0)*.42*near+(g2.z-1.0)*.30*far+b*.26*far+c*.30*far,matsOn*(1.0-.55*snow));
        gl_FragColor=vec4(vec3(.5)+v*vec3(.98,1.04,.9),1.0);}`}));
  m.frustumCulled=false;m.visible=false;return m;
}
/** Farba drogowa: starta tam, gdzie jeżdżą koła, nocą odbija światło reflektorów jak prawdziwa farba z kulkami szklanymi. */
export function paintMaterial(from){
  return new THREE.ShaderMaterial({side:THREE.DoubleSide,depthWrite:false,transparent:true,vertexColors:true,uniforms:from.uniforms,
    vertexShader:VERTEX+'void main(){vC=color;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:HAZE+BEAM+VERTEX+`uniform sampler2D atlas;uniform vec3 tint;uniform float wet;
      void main(){vec3 fine=texture2D(atlas,vP.xz*.39).rgb,wide=texture2D(atlas,vP.zx*.043+.37).rgb;
        float a=smoothstep(.10,.44,fine.r*.62+fine.b*.3+(wide.b-.35)*.55);
        vec3 c=sunned(vC*tint*(.84+.22*fine.r)*(1.0-.18*wet),vP,.05,0.0);c+=vC*vec3(1.0,.95,.86)*beam(vP,75.0)*power*.9;
        gl_FragColor=vec4(haze(c,vP),mix(.42,.96,a)*(1.0-.30*snow*snowN(vP.xz*1.7)));
        #include <colorspace_fragment>
      }`});
}
/** Znak drogowy: nocą przygaszony, w snopie reflektorów świeci odblaskiem. retro=false: stała, czytelna jasność. */
export function signMaterial(map,tint,drive,haze,retro,board=false){
  return new THREE.ShaderMaterial({uniforms:{map:{value:map},tint,...drive,...haze},defines:{...retro?{RETRO:1}:{},...board?{BOARD:1}:{}},
    vertexShader:'varying vec2 vU;varying vec3 vP;void main(){vU=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:HAZE+BEAM+`uniform sampler2D map;uniform vec3 tint;uniform vec3 leafEye;varying vec2 vU;varying vec3 vP;
      void main(){vec4 t=texture2D(map,vU);if(t.a<.5)discard;
        #ifdef BOARD
          if(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>smoothstep(22.0,32.0,distance(vP,leafEye)))discard; // tablica nad drogą znika, zanim zasłoni auto
        #endif
        #ifdef RETRO
          vec3 c=t.rgb*tint*.92+t.rgb*beam(vP,150.0)*power*1.7;
        #else
          vec3 c=t.rgb*max(tint,vec3(.62));
        #endif
        gl_FragColor=vec4(haze(c,vP),1.0);
        #include <colorspace_fragment>
      }`});
}
/** Punkty odblaskowe na barierach: w dzień matowe, nocą zapalają się w światłach auta. */
export function reflectorMaterial(tint,drive,haze){
  return new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexColors:true,uniforms:{tint,...drive,...haze},
    vertexShader:VERTEX+'void main(){vC=color;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:HAZE+BEAM+VERTEX+`uniform vec3 tint;void main(){vec3 c=vC*tint*.6+vC*beam(vP,140.0)*power*3.2;gl_FragColor=vec4(haze(c,vP),1.0);
      #include <colorspace_fragment>
    }`});
}
