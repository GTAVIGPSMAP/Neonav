// Widok przez kamerę dla pieszych: obraz z tylnego aparatu, a na nim świetliste strzałki ułożone na chodniku.
// Safari na iPhonie nie udostępnia stronom ARKit, więc wysokość telefonu przyjmujemy na sztywno (1,45 m), a kierunek bierzemy z czujników.
// Obraz z kamery nie jest zapisywany ani wysyłany: trafia tylko do elementu <video>.
import * as THREE from 'three';
import {aheadPath,lookOf,createNorth,declination,fovOf,hintOf,wrap,kindOf,local} from './arpath.js?v=153';
import {buildWorld,toSidewalk,crossingAhead,hidden,streetAlong,pickPlaces,createFold,createAnchor} from './arworld.js?v=153';
import {initStops} from './arstops.js?v=153';
const D=Math.PI/180,EYE=1.45,GAP=1.9,SIZE=.66,COUNT=20;
/** Płaska strzałka „w górę karty”: linia środkowa o stałej szerokości i grot na końcu. */
function arrowShape(kind){
  const P={straight:[[0,-1],[0,.35]],right:[[-.45,-1],[-.45,.05],[-.33,.33],[-.05,.45],[.25,.45]],'slight-right':[[-.25,-1],[-.25,-.25],[.25,.4]],uturn:[[.5,-1],[.5,.2],[.35,.55],[0,.7],[-.35,.55],[-.5,.2],[-.5,-.25]]}[kind.replace('left','right')]||[[0,-1],[0,.35]],w=.19,L=[],R=[];
  P.forEach((p,i)=>{const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=[-(b[1]-a[1])/l*w,(b[0]-a[0])/l*w];L.push([p[0]+n[0],p[1]+n[1]]);R.push([p[0]-n[0],p[1]-n[1]])});
  const e=P.at(-1),f=P.at(-2),l=Math.hypot(e[0]-f[0],e[1]-f[1]),u=[(e[0]-f[0])/l,(e[1]-f[1])/l],n=[-u[1],u[0]],head=[[e[0]+n[0]*.48,e[1]+n[1]*.48],[e[0]+u[0]*.62,e[1]+u[1]*.62],[e[0]-n[0]*.48,e[1]-n[1]*.48]],m=/left/.test(kind)?-1:1,all=[...L,...head,...R.reverse()].map(p=>new THREE.Vector2(p[0]*m,p[1]));
  return new THREE.Shape(m<0?all.reverse():all);
}
const GLOW=`varying vec3 vP;varying float vD;uniform float time;uniform vec3 tint;uniform float power;`;
const holo=(tint,extra='')=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{time:{value:0},tint:{value:new THREE.Color(tint)},power:{value:1}},
  vertexShader:`varying vec3 vP;varying float vD;void main(){vP=position;vec4 m=modelViewMatrix*vec4(position,1.0);vD=-m.z;gl_Position=projectionMatrix*m;}`,
  fragmentShader:GLOW+`void main(){float scan=.86+.14*sin(vP.y*46.0-time*5.0);vec3 c=mix(tint,vec3(1.0),.02+.16*smoothstep(-.9,1.0,vP.y))*scan;float a=power*.94;${extra}gl_FragColor=vec4(c,a);
  #include <colorspace_fragment>
  }`});
const label=()=>{const c=document.createElement('canvas');c.width=512;c.height=192;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false,depthWrite:false}));s.scale.set(2,.75,1);let was='';
  return {s,set(big,small=''){const k=big+'|'+small;if(k===was)return;was=k;const x=c.getContext('2d');x.clearRect(0,0,512,192);x.textAlign='center';x.lineJoin='round';x.strokeStyle='rgba(6,16,28,.85)';x.fillStyle='#fff';for(const [txt,size,y] of [[big,96,small?84:120],[small,48,158]])if(txt){x.font=`800 ${size}px -apple-system,"SF Pro Display",Roboto,sans-serif`;x.lineWidth=size/6;x.strokeText(txt,256,y,500);x.fillText(txt,256,y,500)}t.needsUpdate=true}}};

/** state(): {route,at,pos,step,turnAt,left,name,heading} albo null; fmt: metry → napis; onChange(on). */
/** Tabliczka nad przystankiem: rodzaj, nazwa i odległość. */
const plate=()=>{const c=document.createElement('canvas');c.width=512;c.height=208;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false,depthWrite:false}));s.center.set(.5,0);s.renderOrder=7;s.visible=false;let was='';
  return {s,set(kind,name,dist,on){const k=[kind,name,dist,on].join('|');if(k===was)return;was=k;const x=c.getContext('2d');x.clearRect(0,0,512,208);x.fillStyle=on?'#0a86ff':'rgba(9,24,40,.86)';x.strokeStyle='#fff';x.lineWidth=on?8:5;x.beginPath();x.roundRect(8,8,496,150,26);x.fill();x.stroke();x.beginPath();x.moveTo(232,158);x.lineTo(256,198);x.lineTo(280,158);x.closePath();x.fill();
    x.fillStyle='#fff';x.textBaseline='middle';x.textAlign='left';x.font='800 40px -apple-system,Roboto,sans-serif';x.fillText(kind,30,50);x.textAlign='right';x.fillText(dist,482,50);x.textAlign='center';x.font='700 50px -apple-system,Roboto,sans-serif';x.fillText(name,256,112,460);t.needsUpdate=true}}};

/**
 * plus(): pełna wersja (PRO). Prosta wersja: płaskie strzałki, napis przy skręcie, ostrzeżenie przed jezdnią i „Ustaw”.
 * Pełna: znaki 3D, słup celu, odjazdy, podpisy miejsc, chodniki, zasłanianie, składanie do mapy, kotwica z obrazu, droga do auta.
 * elements(): surowe OSM wokół; park(): {ll} auta albo null; speak(tekst).
 */
export function initAR({state,say,fmt,onChange,icon,transit,plus=()=>true,elements=()=>[],park=()=>null,speak=()=>{}}){
  const el=document.createElement('div');el.id='ar';el.hidden=true;
  el.innerHTML=`<video playsinline muted autoplay></video><canvas></canvas><div id="arTop"><div id="arHint" role="status" hidden><i></i><span></span></div><div id="arTip"></div></div>`;
  document.getElementById('map').after(el);
  const video=el.querySelector('video'),canvas=el.querySelector('canvas'),hint=el.querySelector('#arHint'),tip=el.querySelector('#arTip');
  const stops=initStops({host:el.querySelector('#arTop'),transit,fmt});
  let on=false,busy=false,stream=null,G=null,ori=null,north=createNorth(),time=0,drag=null,wanted=0,hintKind='',folded=0,world=null,worldOf=null,side=0,lastYaw=0,spin=0,anchorAt=0,face0=0,pathNow=null,eye=[0,0];const fold=createFold(),anchor=createAnchor(),warned=new Map();
  const eyeCanvas=document.createElement('canvas');eyeCanvas.width=96;eyeCanvas.height=54;const look2=eyeCanvas.getContext('2d',{willReadFrequently:true});
  function build(){
    const r=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'}),scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(60,1,.1,120);r.setClearColor(0,0);
    // strzałki na ziemi: jedna siatka, wiele kopii
    const s=new THREE.Shape();for(const [i,p] of [[0,.62],[.62,0],[.62,-.42],[0,.2],[-.62,-.42],[-.62,0]].entries())s[i?'lineTo':'moveTo'](...p);s.closePath();
    const flat=g=>{g.rotateX(-Math.PI/2);return g},body=flat(new THREE.ShapeGeometry(s)),grow=body.clone();{const a=grow.attributes.position;for(let i=0;i<a.count;i++){a.setX(i,a.getX(i)*1.19);a.setZ(i,(a.getZ(i)+.1)*1.24-.1)}}
    const mat=(col,lift)=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide,uniforms:{tint:{value:new THREE.Color(col)},time:{value:0},op:{value:lift?1:.9}},
      vertexShader:`attribute vec2 aS;varying vec2 vS;varying float vD,vI;void main(){vS=aS;vI=float(gl_InstanceID);vec4 m=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0);vD=length(m.xyz);gl_Position=projectionMatrix*m;}`,
      fragmentShader:`varying vec2 vS;varying float vD,vI;uniform vec3 tint;uniform float time,op;void main(){float wave=${lift?'.80+.20*sin(time*4.2-vI*.75)':'1.0'};float a=op*wave*vS.x*smoothstep(1.9,3.2,vD)*(1.0-smoothstep(24.0,40.0,vD));vec3 c=${lift?'mix(tint,vec3(1.0,.36,.02),vS.y)*(.8+.35*wave)':'tint'};gl_FragColor=vec4(c,a);
      #include <colorspace_fragment>
      }`});
    const floor=[[grow,mat('#ffffff',0)],[body,mat('#0a86ff',1)]].map(([g,m],i)=>{const q=new THREE.InstancedMesh(g,m,COUNT);g.setAttribute('aS',new THREE.InstancedBufferAttribute(new Float32Array(COUNT*2).fill(1),2));q.frustumCulled=false;q.renderOrder=i;scene.add(q);return q});
    // znak skrętu: strzałka stojąca nad ziemią, zawsze przodem do pieszego
    const sign=new THREE.Group(),blue=holo('#0a86ff'),edge=new THREE.LineBasicMaterial({color:'#ffffff',transparent:true,depthTest:false}),back=new THREE.MeshBasicMaterial({color:'#04263f',transparent:true,opacity:.55,depthTest:false,depthWrite:false}),shapes={};blue.depthTest=false;
    for(const k of ['straight','right','left','slight-right','slight-left','uturn']){const q=new THREE.Group(),sh=arrowShape(k),b=new THREE.ShapeGeometry(sh),m1=new THREE.Mesh(b,back),m2=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.16,bevelEnabled:false}),blue),e=new THREE.LineSegments(new THREE.EdgesGeometry(b),edge);m1.position.set(.05,-.05,-.05);m1.scale.setScalar(1.06);e.position.z=.17;m1.renderOrder=3;m2.renderOrder=4;e.renderOrder=5;q.add(m1,m2,e);q.visible=false;sign.add(q);shapes[k]=q}
    const text=label();text.s.position.set(0,1.62,.2);text.s.renderOrder=6;sign.add(text.s);scene.add(sign);
    // cel: słup światła, pierścienie na ziemi i nazwa
    const goal=new THREE.Group(),green=holo('#35e08a','a*=.55*(1.0-smoothstep(-2.0,6.5,vP.y));');green.depthTest=false;const beam=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,9,28,1,true),green);beam.position.y=4.5;beam.renderOrder=2;const rings=[0,1,2].map(()=>{const m=new THREE.Mesh(new THREE.RingGeometry(.86,1,48),new THREE.MeshBasicMaterial({color:'#35e08a',transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide}));m.rotation.x=-Math.PI/2;m.renderOrder=2;goal.add(m);return m}),name=label();name.s.position.y=2.6;name.s.renderOrder=6;goal.add(beam,name.s);scene.add(goal);
    const plates=[0,1,2,3,4].map(plate),spots=[0,1,2,3].map(plate);for(const p of [...plates,...spots])scene.add(p.s);
    // auto na parkingu: fioletowy słup widoczny z daleka
    const car=new THREE.Group(),violet=holo('#b06bff','a*=.6*(1.0-smoothstep(-2.0,6.5,vP.y));');violet.depthTest=false;const pole=new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,9,24,1,true),violet);pole.position.y=4.5;pole.renderOrder=2;const carName=label();carName.s.renderOrder=6;car.add(pole,carName.s);car.visible=false;scene.add(car);
    G={r,scene,cam,plates,spots,car,carName,beam,back,edge,blue,floor,sign,shapes,text,goal,rings,name,mats:[floor[0].material,floor[1].material,blue,green,violet]};
  }
  const size=()=>{if(!G)return;const w=innerWidth,h=innerHeight;G.r.setPixelRatio(Math.min(2,devicePixelRatio||1));G.r.setSize(w,h,false);G.cam.aspect=w/h;G.cam.fov=fovOf({vw:video.videoWidth||720,vh:video.videoHeight||1280,w,h});G.cam.updateProjectionMatrix()};
  addEventListener('resize',()=>{if(on)setTimeout(size,250)});video.addEventListener('loadedmetadata',size);
  /* czujniki */
  const onOri=e=>{if(e.alpha===null||e.beta===null)return;ori={a:e.alpha,b:e.beta,g:e.gamma||0};const s=state(),dec=declination(s?.pos?.[0]??19);
    if(e.webkitCompassHeading>=0)north.compass({heading:e.webkitCompassHeading+dec,alpha:e.alpha,beta:e.beta,gamma:e.gamma,accuracy:e.webkitCompassAccuracy,t:Date.now()});
    else if(e.absolute)north.compass({heading:((360-e.alpha)%360+360+dec)%360,alpha:e.alpha,beta:e.beta,gamma:e.gamma,t:Date.now()})};
  const listen=add=>{for(const t of ['deviceorientation','deviceorientationabsolute'])(add?addEventListener:removeEventListener)(t,onOri)};
  /* przesunięcie palcem poprawia kierunek, gdy kompas kłamie */
  canvas.addEventListener('pointerdown',e=>{drag=e.clientX;canvas.setPointerCapture?.(e.pointerId)});canvas.addEventListener('pointermove',e=>{if(drag===null||!G)return;const f=2*Math.atan(Math.tan(G.cam.fov*D/2)*G.cam.aspect)/D;north.nudge(-(e.clientX-drag)/innerWidth*f,Date.now());anchor.reset();drag=e.clientX;tip.hidden=true});for(const t of ['pointerup','pointercancel'])canvas.addEventListener(t,()=>{drag=null});

  async function open(){
    if(on||busy)return;busy=true;const ask=++wanted;
    try{
      if(!navigator.mediaDevices?.getUserMedia){say('Ta przeglądarka nie udostępnia kamery',true);return}
      // iPhone pyta o czujniki tylko bezpośrednio po dotknięciu, dlatego to musi być pierwsze
      const D0=window.DeviceOrientationEvent;if(D0?.requestPermission){let ok='denied';try{ok=await D0.requestPermission()}catch(e){}if(ok!=='granted'){say('Bez zgody na ruch i orientację nie wiem, gdzie patrzysz. Zamknij kartę i otwórz ją ponownie, aby zapytać jeszcze raz',true);return}}
      say('Włączam kamerę…');let got;
      try{got=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}})}
      catch(e){say(e.name==='NotAllowedError'?'Brak zgody na kamerę. Włącz ją w ustawieniach tej witryny w przeglądarce':'Nie mogę uruchomić kamery: '+(e.message||e.name),true);return}
      if(ask!==wanted){got.getTracks().forEach(t=>t.stop());return}
      stream=got;stream.getVideoTracks()[0]?.addEventListener?.('ended',()=>close());video.srcObject=stream;video.play?.().catch(()=>{});
      if(!G)build();north=createNorth();ori=null;raw=null;was=false;hintKind='';hint.hidden=true;stops.reset();fold.reset();anchor.reset();folded=0;world=null;side=0;warned.clear();listen(true);on=true;el.hidden=false;document.body.classList.add('ar');size();
      tip.hidden=false;tip.textContent=state()?.route?'Strzałki skręcone? Skieruj telefon wzdłuż ulicy i dotknij „Ustaw”.':'Skieruj telefon na przystanek, a zobaczysz odjazdy.';setTimeout(()=>{tip.hidden=true},9000);
      say('Patrz na drogę, nie tylko w ekran. Przed jezdnią opuść telefon.',true);setTimeout(()=>{if(on)say('')},6000);onChange?.(true);
    }finally{busy=false}
  }
  function close(){wanted++;if(!on)return;on=false;folded=0;listen(false);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;el.hidden=true;document.body.classList.remove('ar');onChange?.(false)}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)close()});

  const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),E=new THREE.Euler(),q1=new THREE.Quaternion(-Math.SQRT1_2,0,0,Math.SQRT1_2),q0=new THREE.Quaternion(),Z=new THREE.Vector3(0,0,1),Y=new THREE.Vector3(0,1,0),one=new THREE.Vector3(SIZE,1,SIZE),V=new THREE.Vector3();
  // surowy odczyt GPS, wygładzony: tylko do oceny, czy pieszy stoi obok trasy
  let raw=null,was=false;const spot=(s,dt)=>{const p=s.raw||s.pos,k=1-Math.exp(-dt*1.2);if(!raw||Math.hypot(raw[0]-p[0],raw[1]-p[1])>4e-4)raw=p.slice();raw=[raw[0]+(p[0]-raw[0])*k,raw[1]+(p[1]-raw[1])*k];return raw};
  const aimNow=s=>{const look=ori?lookOf(ori.a,ori.b,ori.g):{yaw:s.heading,pitch:0},off=ori?north.ready?north.offset:wrap(s.heading-look.yaw):0;return {look,off,face:(look.yaw+off+360)%360}};
  function setFold(v){
    folded=v?Date.now():0;el.hidden=!!v;document.body.classList.toggle('ar',!v);hintKind='?';setHint(null);if(!v)video.play?.().catch(()=>{});
    say(v?'Podnieś telefon, a wróci kamera':'');onChange?.(true,!!v);
  }
  /** Mapa na ekranie, bo telefon jest opuszczony: pilnujemy tylko, kiedy wróci do góry. */
  function rest(dt){
    if(!on||!folded)return;const s=state();if(!s||Date.now()-folded>180000){close();return}
    if(ori&&fold.step(lookOf(ori.a,ori.b,ori.g).pitch,dt))setFold(false);
  }
  /** „Ustaw”: telefon patrzy wzdłuż ulicy, więc wiemy, gdzie jest północ, lepiej niż kompas. */
  function set(){
    const s=on&&!folded&&state();if(!s)return;const {face}=aimNow(s),h=streetAlong(face,pathNow,world,eye);tip.hidden=false;setTimeout(()=>{tip.hidden=true},4000);
    if(h===null){tip.textContent='Nie widzę w tym kierunku ulicy. Skieruj telefon wzdłuż drogi i spróbuj jeszcze raz.';return}
    north.nudge(wrap(h-face),Date.now(),300000);anchor.reset();tip.textContent='Ustawione.';navigator.vibrate?.(30);
  }
  /** Obraz jako kotwica: tylko gdy stoimy, telefon jest prosto i prawie się nie obraca. */
  function steady(s,look,face,dt){
    const d=wrap(face-lastYaw);lastYaw=face;spin+=(Math.abs(d)/Math.max(dt,.001)-spin)*Math.min(1,dt*6);if((s.speed||0)>.6){anchor.reset();return}
    if(time-anchorAt<.16||spin>9||Math.abs(look.pitch)>28||Math.abs(ori?.g||0)>9||video.readyState<2||!video.videoWidth)return;anchorAt=time;
    const vw=video.videoWidth,vh=video.videoHeight;look2.drawImage(video,0,vh*.3,vw,vh*.4,0,0,96,54);const px=look2.getImageData(0,0,96,54).data,col=new Float32Array(96);for(let y=0;y<54;y+=2)for(let x=0;x<96;x++){const i=(y*96+x)*4;col[x]+=(px[i]*.3+px[i+1]*.59+px[i+2]*.11)/27}
    const fov=2*Math.atan(Math.tan(32*D)*Math.min(1,vw/vh))/D,e=anchor.feed(col,face,fov);if(e)north.trim(e*.25);
  }
  function tick(dt){
    if(!on||!G)return;time+=dt;const s=state();if(!s){close();return}
    const {cam,floor,sign,goal}=G,pro=plus(),{look,off,face}=aimNow(s);face0=face;
    if(pro&&ori&&fold.step(look.pitch,dt)){setFold(true);return}
    if(ori){E.set(ori.b*D,ori.a*D,-ori.g*D,'YXZ');Q.setFromEuler(E).multiply(q1).multiply(q0.setFromAxisAngle(Z,-(screen.orientation?.angle??window.orientation??0)*D));cam.quaternion.copy(q0.setFromAxisAngle(Y,-off*D)).multiply(Q)}else cam.quaternion.setFromAxisAngle(Y,-s.heading*D);
    const me=spot(s,dt),el0=elements();if(!world||worldOf!==el0||Math.hypot(...local(world.o,me))>35){world=buildWorld(el0,me.slice());worldOf=el0}
    cam.position.set(0,EYE,0); // pieszy stoi w początku układu, to droga przesuwa się pod nim
    if(pro&&ori)steady(s,look,face,dt);
    const half=Math.atan(Math.tan(cam.fov*D/2)*cam.aspect)/D;eye=local(world.o,me);
    if(pro)platesAt(stops.tick({pos:me,face,acc:s.accuracy||10,dt,quiet:look.pitch<-50}),me);else{for(const p of G.plates)p.s.visible=false}
    if(s.route)drawRoute(s,me,look,face,dt,pro,half);else{for(const f of floor)f.count=0;sign.visible=goal.visible=false;pathNow=null;setHint(null)}
    spotsAt(pro,s,me,face,half);carAt(pro,me,s);
    for(const m of G.mats)m.uniforms.time.value=time;
    G.r.render(G.scene,cam);
  }
  /** Nazwy sklepów i firm tam, gdzie patrzy telefon. Przy nawigacji mniej, żeby nie zasłaniały strzałek. */
  function spotsAt(pro,s,me,face,half){
    const list=pro&&!stops.current?pickPlaces(world,face,{half:half+4,limit:s.route?2:4,reach:s.route?60:110,me:eye}):[];
    G.spots.forEach((p,i)=>{const q=list[i];p.s.visible=!!q;if(!q)return;const r=Math.max(9,q.d),k=r/q.d,z=r/9*.82;p.set((q.kind||'Miejsce').toUpperCase().slice(0,16),q.name.slice(0,26),fmt(q.d),false);p.s.position.set(q.p[0]*k,2.1+r*.05,q.p[1]*k);p.s.scale.set(1.7*z,.69*z,1)});
  }
  function carAt(pro,me,s){
    const c=pro&&park(),g=G.car;g.visible=false;if(!c)return;const v=local(me,c.ll),d=Math.hypot(...v);if(d<6||d>1500||s.route&&s.left<42)return;const r=Math.min(55,Math.max(8,d)),k=r/d,z=Math.max(1,r/9);
    g.visible=true;g.position.set(v[0]*k,0,v[1]*k);G.carName.set('Twoje auto',fmt(d));G.carName.s.position.y=2.4+z*.4;G.carName.s.scale.set(2*z,.75*z,1);
  }
  function platesAt(list,me){
    const cur=stops.current?.id,show=[...list].sort((a,b)=>(b.id===cur)-(a.id===cur)||a.d-b.d).slice(0,5);
    G.plates.forEach((p,i)=>{const q=show[i];p.s.visible=!!q;if(!q)return;const v=local(me,q.ll),d=Math.hypot(...v),r=Math.max(6,d),k=d<1?1:r/d,z=Math.max(1,r/9)*(q.id===cur?1.25:.95);p.set({0:'TRAM',1:'METRO',2:'KOLEJ'}[q.kind]||'BUS',q.name.slice(0,26),fmt(d),q.id===cur);p.s.position.set(v[0]*k,1.15,v[1]*k-(d<1?6:0));p.s.scale.set(1.7*z,.69*z,1)});
  }
  const setHint=h=>{const key=h?h.kind+h.text:'';if(key===hintKind)return;hintKind=key;hint.hidden=!h;if(h){hint.dataset.kind=h.kind;hint.querySelector('i').innerHTML=icon('up');hint.querySelector('span').textContent=h.text}};
  function drawRoute(s,me,look,face,dt,pro,half){
    const {cam,floor,sign,shapes,text,goal,rings,name}=G,slack=Math.max(7,(s.accuracy||15)*(was?.9:1.3)),P=aheadPath({route:s.route,at:s.at,pos:me,turnAt:s.turnAt,slack}),n=P.xy.length;was=P.away;
    // droga w układzie mapy: na chodnik (PRO), wejścia na jezdnię, potem z powrotem względem pieszego
    const o=local(world.o,P.origin);let W=P.xy.map(p=>[p[0]+o[0],p[1]+o[1]]);const road=crossingAhead(W,world);if(pro&&!P.away){const t=toSidewalk(W,world,side);W=t.xy;side=t.side}
    eye=P.away?o:W[0].slice();P.xy=W.map(p=>[p[0]-eye[0],p[1]-eye[1]]);pathNow=W;
    const at=d=>{const f=Math.max(0,Math.min(n-1.001,d)),i=Math.floor(f),t=f-i,a=P.xy[i],b=P.xy[Math.min(n-1,i+1)];return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]};
    const roll=(time*1.1)%GAP,phase=GAP-(P.away?0:s.at%GAP);let k=0; // strzałki stoją w świecie, a dodatkowo powoli płyną w stronę celu
    for(let d=(phase+roll)%GAP+1.2;d<n-1&&k<COUNT;d+=GAP){const p=at(d),a=at(d-.5),b=at(d+.7);Q.setFromAxisAngle(Y,Math.atan2(-(b[0]-a[0]),-(b[1]-a[1])));V.set(p[0],0,p[1]);M.compose(V,Q,one);const veil=pro&&(s.accuracy||15)<14&&hidden(p,world,3,eye)?.2:1,hot=road&&d>road.from-.8&&d<road.to+.5?1:0;for(const f of floor){f.setMatrixAt(k,M);f.geometry.attributes.aS.setXY(k,veil,hot)}k++}
    for(const f of floor){f.count=k;f.instanceMatrix.needsUpdate=true;f.geometry.attributes.aS.needsUpdate=true}floor[0].visible=pro;
    // prosta wersja: płaska strzałka bez poświaty
    G.back.color.set(pro?'#04263f':'#0a86ff');G.back.opacity=pro?.55:.95;G.blue.visible=G.edge.visible=pro;G.beam.visible=pro;for(const g of rings)g.visible=pro;
    const togo=s.turnAt-s.at,kind=kindOf(s.step?.maneuver?.type,s.step?.maneuver?.modifier),show=kind!=='arrive'&&togo<60&&!P.away;sign.visible=show;
    if(show){let p=at(Math.max(2,togo)),r=Math.hypot(...p)||1;if(r<7){p=[p[0]*7/r,p[1]*7/r];r=7} // z bliska znak nie może wyjść poza ekran
      const z=Math.max(.8,Math.min(3.2,r/9));sign.position.set(p[0],.55+z*.95+Math.sin(time*2)*.05,p[1]);sign.rotation.y=Math.atan2(-p[0],-p[1]);sign.scale.setScalar(z);for(const q in shapes)shapes[q].visible=q===kind;text.set(togo<8?'Teraz':fmt(togo),(s.step?.name||'').slice(0,24))}
    const near=s.left<42&&!P.away;goal.visible=near;if(near){const p=at(Math.max(2,s.left));goal.position.set(p[0],0,p[1]);rings.forEach((g,i)=>{const t=(time*.45+i/3)%1;g.scale.setScalar(.5+t*1.6);g.material.opacity=.95*(1-t)});name.set(s.name.split(',')[0].slice(0,20)||'Cel',fmt(s.left));const z=Math.max(1,Math.hypot(...p)/9);name.s.scale.set(2*z,.75*z,1)}
    const to=at(Math.min(n-1,8)),turn=n>2?wrap(Math.atan2(to[0],-to[1])/D-face):0,h=hintOf({turn,pitch:look.pitch,half})||(P.away?{kind:'join',text:'Dojdź do trasy: '+fmt(P.off)}:null);
    // jezdnia przed nami: ostrzeżenie ma pierwszeństwo przed wszystkim, także w wersji darmowej
    if(road&&road.from<11){
      const key=[world.o[0]*7e4+road.at[0],world.o[1]*111000-road.at[1]].map(v=>Math.round(v/12)).join(),now=Date.now();
      if(!(now-(warned.get(key)||0)<60000)){speak(road.lights?'Uwaga, przejście ze światłami':road.marked?'Uwaga, przejście dla pieszych':'Uwaga, ulica');navigator.vibrate?.([60,60,60])}warned.set(key,now);
      setHint({kind:'road',text:(road.marked?'Przejście':'Jezdnia')+(road.from<2?': rozejrzyj się':' za '+Math.max(2,Math.round(road.from))+' m')});return;
    }
    setHint(pro&&stops.current&&h?.kind!=='up'&&!(h&&P.away)&&h?.kind!=='back'?null:h); // patrzysz na przystanek, więc nie poganiamy do trasy
  }
  return {get on(){return on&&!folded},get active(){return on},rest,set,open,close,toggle:()=>on?close():open(),tick,walk(f){if(on&&!folded&&ori)north.walk({...f,yaw:lookOf(ori.a,ori.b,ori.g).yaw,t:Date.now()})}};
}
