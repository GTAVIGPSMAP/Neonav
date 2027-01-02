// komunikacja miejska i pociągi: przystanki, odjazdy, pojazdy na żywo (dane: ZTM GZM CC BY 4.0, Koleje Śląskie, ZTP Kraków)
import {icon} from './icons.js?v=153';
const pinIcon=()=>{const e=document.createElement('span');e.className='pin';e.innerHTML=icon('locate');return e};
import * as THREE from 'three';

import {CONFIG} from './config.js?v=153';
import {makeTransit,vehicleOf,lightVehicles,isRail,TYPES} from './transit3d.js?v=153';
import {DELAY,addSample,plan as planRun,posAt,legShare,bayShare} from './kursy.js?v=153';
import {sunVector} from './sun.js?v=153';
const DATA=CONFIG.services.buses;
export const LIVE='https://ztm.pwiciel98.workers.dev';
const D=Math.PI/180,R=6378137;
// telefon trzyma w pamięci tylko region, w którym jesteś; live: [przedrostek, pojazdy, opóźnienia]
export const REGIONS={
  slask:{name:'Śląskie',box:[18.0,49.35,19.5,51.1],live:[['g','/pojazdy','/kursy']]},
  malopolska:{name:'Małopolska',box:[19.5,49.15,21.45,50.55],live:['a','t','m'].map(p=>[p,'/krk/pojazdy-'+p,'/krk/kursy-'+p])}
};
REGIONS.pl={name:'Polska',box:[14,48.9,24.3,55],live:[]}; // reszta kraju: sam rozkład, bez pozycji na żywo (transit.js)
export const regionAt=([x,y])=>Object.keys(REGIONS).find(k=>{const [w,s,e,n]=REGIONS[k].box;return x>=w&&x<e&&y>=s&&y<n})||null;
// gdzie na linii trasy leży kolejny przystanek (szukamy tylko do przodu)
export function makeRide(path,stops,mins){
  const cum=[0];for(let i=1;i<path.length;i++)cum.push(cum[i-1]+dist(path[i-1],path[i]));
  let from=1,low=0;
  const at=stops.map(s=>{
    let best=null;const k=Math.cos(s[1]*D);
    for(let i=from;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=(b[0]-a[0])*k,dy=b[1]-a[1],t=Math.max(0,Math.min(1,((s[0]-a[0])*k*dx+(s[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
      const off=dist(s,[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]),d=cum[i-1]+t*(cum[i]-cum[i-1]);
      if(d>=low&&(!best||off<best.off))best={off,d,i};
      // pętle wracają w to samo miejsce, więc bierzemy pierwsze dobre dopasowanie
      if(best&&best.off<40&&off>best.off+60)break;
    }
    if(best){from=best.i;low=best.d}
    return low;
  });
  const miss=Math.max(...stops.map((s,i)=>{
    let j=1;while(j<cum.length-1&&cum[j]<at[i])j++;
    const a=path[j-1],b=path[j],f=Math.max(0,Math.min(1,(at[i]-cum[j-1])/(cum[j]-cum[j-1]||1)));
    return dist(s,[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]);
  }));
  return {path,cum,at,mins,miss};
}
export function pointAt(r,d){
  let i=1;while(i<r.cum.length-1&&r.cum[i]<d)i++;
  const a=r.path[i-1],b=r.path[i],f=Math.max(0,Math.min(1,(d-r.cum[i-1])/(r.cum[i]-r.cum[i-1]||1)));
  return {ll:[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f],heading:Math.atan2((b[0]-a[0])*Math.cos(a[1]*D),b[1]-a[1])/D};
}
// rzut pozycji GPS na linię trasy; najpierw szukamy w okolicy poprzedniego miejsca
export function project(r,p,near){
  const k=Math.cos(p[1]*D);
  const search=(lo,hi)=>{
    let best={off:Infinity,d:0};
    for(let i=1;i<r.path.length;i++){
      if(r.cum[i]<lo||r.cum[i-1]>hi)continue;
      const a=r.path[i-1],b=r.path[i],dx=(b[0]-a[0])*k,dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*k*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
      const off=dist(p,[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
      if(off<best.off)best={off,d:r.cum[i-1]+t*(r.cum[i]-r.cum[i-1])};
    }
    return best;
  };
  if(near!=null){const local=search(near-150,near+900);if(local.off<40)return local}
  return search(-Infinity,Infinity);
}
// pozycja według rozkładu; t = minuty od północy dnia kursu
export function ridePosition(r,t){
  const n=r.mins.length;let next=r.mins.findIndex(m=>m>t);
  let d;
  if(next===0)d=r.at[0];else if(next<0){next=n-1;d=r.at[n-1]}
  else{const a=next-1,T=(r.mins[next]-r.mins[a])*60||60,f=(t-r.mins[a])*60/T;d=r.at[a]+(r.at[next]-r.at[a])*legShare(f,T)}
  return {...pointAt(r,d),d,next,waiting:t<r.mins[0],done:t>=r.mins[n-1]};
}
export function catchIt(msLeft,walkSeconds){
  const spare=msLeft/1000-walkSeconds;
  if(spare>=120)return ['zdążysz','ok'];
  if(spare>=0)return ['na styk, wyjdź teraz','warn'];
  return msLeft/1000>=walkSeconds*.55?['zdążysz tylko biegiem','warn']:['nie zdążysz','late'];
}
const dist=(a,b)=>Math.hypot((b[0]-a[0])*D*Math.cos(a[1]*D),(b[1]-a[1])*D)*R;
const fold=s=>s.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'');

/* ---------- GTFS-RT (protobuf) bez bibliotek ---------- */
function fields(buf){
  const out={},view=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);let i=0;
  const varint=()=>{let v=0n,shift=0n,b;do{b=buf[i++];v|=BigInt(b&127)<<shift;shift+=7n}while(b&128);return v};
  while(i<buf.length){
    const key=Number(varint()),no=key>>3,type=key&7;let v;
    if(type===0)v=Number(BigInt.asIntN(64,varint()));
    else if(type===2){const n=Number(varint());v=buf.subarray(i,i+n);i+=n}
    else if(type===5){v=view.getFloat32(i,true);i+=4}
    else if(type===1){v=view.getFloat64(i,true);i+=8}
    else break;
    (out[no]??=[]).push(v);
  }
  return out;
}
const text=b=>b?new TextDecoder().decode(b):'';
const sub=(f,n)=>f[n]?fields(f[n][0]):{};
const entities=buf=>(fields(new Uint8Array(buf))[2]||[]).map(fields);
export function parseVehicles(buf,p=''){
  const out=[];
  for(const e of entities(buf)){
    if(!e[4])continue;
    const v=fields(e[4][0]),at=sub(v,2),veh=sub(v,8);
    if(!at[1]||!at[2])continue;
    out.push({id:p+'_'+(text(veh[1]?.[0])||text(e[1]?.[0])),trip:p+'_'+text(sub(v,1)[1]?.[0]),ll:[at[2][0],at[1][0]],bearing:at[3]?.[0],time:v[5]?.[0],number:text(veh[2]?.[0])});
  }
  return out;
}
export function parseUpdates(buf,p='',out=new Map()){
  for(const e of entities(buf)){
    if(!e[3])continue;
    const u=fields(e[3][0]);
    out.set(p+'_'+text(sub(u,1)[1]?.[0]),(u[2]||[]).map(raw=>{
      const s=fields(raw),arr=sub(s,2),dep=sub(s,3);
      return {seq:s[1]?.[0],stop:text(s[4]?.[0]),delay:dep[1]?.[0]??arr[1]?.[0],time:dep[2]?.[0]??arr[2]?.[0]};
    }));
  }
  return out;
}

/** Kiedy przypomnieć o wysiadaniu: 'ready' po minięciu poprzedniego przystanku (albo 350 m przed celem), 'now' tuż przed nim. */
export function alightAt(at,i,d){
  const left=at[i]-d;if(left<-60)return 'past';if(left<70)return 'now';
  return left<350||i>0&&d>at[i-1]+25?'ready':null;
}
/* ---------- rozkład ---------- */
const ymd=d=>d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0');
// plan: [minuta, service_id, trip_id, numer przystanku w kursie]; także nocne kursy z wczoraj (po 24:00)
export function departures(plan,days,updates,stop,now){
  const out=[],raw=stop.slice(2);
  for(const back of [1,0]){
    const base=new Date(now.getFullYear(),now.getMonth(),now.getDate()-back),on=new Set((days[ymd(base)]||[]).map(String));
    for(const [min,service,trip,seq] of plan){
      if(!on.has(String(service)))continue;
      const planned=new Date(base.getFullYear(),base.getMonth(),base.getDate(),0,min).getTime();
      if(planned<now-3600e3||planned>+now+6*3600e3)continue;
      const list=updates.get(trip);let delay=null;
      if(list){
        const u=list.find(s=>s.stop===raw||s.seq===seq)||list.filter(s=>s.seq<seq).at(-1)||list[0];
        if(u)delay=u.delay??(u.time&&(u.stop===raw||u.seq===seq)?u.time-planned/1000:null);
      }
      const at=planned+(delay||0)*1000;
      if(at>=now-45e3)out.push({trip,planned,at,delay,min,seq});
    }
  }
  return out.sort((a,b)=>a.at-b.at);
}

export function initBus({transit,map,say,getPos,getRenderer,follow,release,walkTime,walkTo,snap,view,match,light,alarm=()=>{},lane=(p,h)=>({side:0,lift:0}),bayAt=()=>0}){
  const $=id=>document.getElementById(id);
  let on=false,stops=null,meta=null,trips=null,stop=null,plan=[],updates=new Map(),ride=null,following=false,lastAll=[],timer=null,loading=null,liveOk=true,region=null,walk=null,stopsAt=null;
  const buses=new Map();
  let nation=null,nationAt=null,forced=null; // rozkład z okolicy, gdy jesteśmy poza Śląskiem i Krakowem
  const json=async p=>{if(region==='pl'){if(!nation){nationAt=getPos().slice();nation=transit.panel(nationAt)}return (await nation)(p)}const r=await fetch(DATA+region+'/'+p,{cache:'no-cache'});if(!r.ok)throw Error('rozkład '+r.status);return r.json()};
  const load=()=>{
    if(loading)return loading;
    const mine=region;
    return loading=Promise.all([json('stops.json'),json('meta.json'),json('trips.json')])
      .then(([s,m,t])=>{if(region===mine){stops=s;meta=m;trips=t}}).catch(e=>{if(region===mine)loading=null;throw e});
  };
  // zmiana regionu: wyrzucamy z pamięci poprzedni i wczytujemy nowy
  // w dużym prostokącie Śląska i Małopolski są miasta spoza tamtych rozkładów: tam bierzemy spis krajowy
  const where=()=>{const p=getPos();if(forced&&dist(p,forced)<2500)return 'pl';forced=null;return regionAt(p)};
  function setRegion(next){
    if(next===region)return false;
    region=next;nation=null;stops=meta=trips=loading=stop=walk=stopsAt=null;plan=[];updates=new Map();endRide();
    for(const id of [...buses.keys()])drop(id);shards.clear();paths.clear();matched.clear();lastAll=[];
    removeStops();$('busStops').textContent='';$('busGo').hidden=true;
    $('busTitle').textContent=region?'Odjazdy · '+REGIONS[region].name:'Odjazdy';
    return true;
  }
  const removeStops=()=>{if(map.getLayer('nav-stops'))map.removeLayer('nav-stops');if(map.getSource('nav-stops'))map.removeSource('nav-stops')};
  const info=trip=>{const t=trips?.trips[trip];return t?{line:t[0],head:trips.heads[t[1]],code:t[3]}:{line:'?',head:''}};

  /* ---------- pojazdy 3D ---------- */
  const scene=new THREE.Scene(),camera=new THREE.Camera();
  let origin=null,renderer=null;
  const hemi=new THREE.HemisphereLight('#ffffff','#6a6258',1.6),sun=new THREE.DirectionalLight('#fff0d8',2.2);scene.add(hemi,sun);
  const shards=new Map(),paths=new Map();
  function loadPath(trip){
    if(!paths.has(trip)){
      const shard=trips?.trips[trip]?.[2],key=region+'/'+shard;
      if(shard===undefined)return Promise.reject(Error('nieznany kurs'));
      if(!shards.has(key))shards.set(key,json(`x/${shard}.json`).catch(e=>{shards.delete(key);throw e}));
      paths.set(trip,shards.get(key).then(data=>{
        const t=data.trips[trip];if(!t)throw Error('brak kursu');
        const [shape,ids,mins]=t,points=ids.map(id=>data.stops[id]),stopsOnly=points.map(p=>[p[0],p[1]]);
        // gdy linia trasy nie zgadza się z przystankami, łączymy same przystanki
        let r=makeRide(data.shapes[shape]||stopsOnly,points,mins);
        if(r.miss>150)r=makeRide(stopsOnly,points,mins);
        const full={...r,ids,points,names:points.map(p=>p[2])};
        // trasy oznaczone „ok” ułożył już serwer na ulicach i torach (scripts/trasy.py); resztę dopasowuje telefon
        return data.ok?.[shape]||rail(trip)?full:onRoad(shape||ids.join(),r.path).then(path=>{
          const road=makeRide(path,points,mins);return road.miss>150?full:{...full,...road};
        });
      }).catch(e=>{paths.delete(trip);throw e}));
    }
    return paths.get(trip);
  }
  // linia z rozkładu bywa kilka metrów obok jezdni i ścina zakręty, więc kładziemy ją na drogi
  const matched=new Map();
  function onRoad(key,path){
    if(!matched.has(key))matched.set(key,(async()=>{
      const pts=[path[0]];
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],n=Math.ceil(dist(a,b)/90)||1;
        for(let j=1;j<=n;j++)pts.push([+(a[0]+(b[0]-a[0])*j/n).toFixed(5),+(a[1]+(b[1]-a[1])*j/n).toFixed(5)]);
      }
      const length=p=>p.reduce((s,c,i)=>i?s+dist(p[i-1],c):0,0),out=[];
      for(let i=0;i<pts.length-1;i+=99){
        const part=pts.slice(i,i+100);let got=[];
        try{got=await match(part)}catch(e){console.warn('[dopasowanie]',e)}
        // gdy dopasowanie się nie uda albo robi objazd, zostaje oryginalny fragment
        const ok=got.length>1&&Math.abs(length(got)/length(part)-1)<.2&&dist(got[0],part[0])<60&&dist(got.at(-1),part.at(-1))<60;
        out.push(...(ok?got:part));
      }
      return out;
    })());
    return matched.get(key);
  }
  function tag(line,train,onClick){
    const b=document.createElement('button');b.className='busTag'+(train?' train':'');b.textContent=line;
    b.setAttribute('aria-label','Pokaż linię '+line);b.onclick=e=>{e.stopPropagation();onClick()};
    return new mapboxgl.Marker({element:b,anchor:'bottom',offset:[0,-22]});
  }
  const kindOf=trip=>{const i=info(trip);return vehicleOf(trip,i.line,i.code)};
  const rail=trip=>isRail(kindOf(trip).code);
  function model(trip){const i=info(trip),v=kindOf(trip),m=makeTransit({...v,line:i.line,head:i.head});m.group.visible=false;scene.add(m.group);return m}
  const forget=m=>{scene.remove(m.group);m.dispose()};
  const ahead=(ll,heading,f,r)=>{const h=heading*D;return [ll[0]+(Math.sin(h)*f+Math.cos(h)*r)/(D*R*Math.cos(ll[1]*D)),ll[1]+(Math.cos(h)*f-Math.sin(h)*r)/(D*R)]};
  const right=(ll,heading,r)=>r?ahead(ll,heading,0,r):ll;
  // miejsce na jezdni (pas, wiadukt) liczymy 4 razy na sekundę, a pojazd przesuwa się do niego płynnie
  function keepLane(v,p){
    const now=performance.now();if(!(now-v.laneAt<250)){const q=lane(p.ll,p.heading,v.rail);v.goal={side:Math.max(-9,Math.min(9,q.side)),lift:q.lift};v.laneAt=now}
    if(v.side===undefined){v.side=v.goal.side;v.lift=v.goal.lift}else{const k=1-Math.exp(-Math.min(.2,(now-v.stepAt)/1000)*1.5);v.side+=(v.goal.side-v.side)*k;v.lift+=(v.goal.lift-v.lift)*k}
    v.stepAt=now;const pull=p.path&&!v.rail?o=>v.side+bayPull(v,p,p.d+o):()=>v.side,side=pull(0);
    return {...p,ll:right(p.ll,p.heading,side),side:pull,lift:v.lift};
  }
  // wjazd do zatoki: tylko przy przystanku, na którym pojazd staje
  function bayPull(v,p,d){
    const path=p.path,i=path.at.findIndex(a=>d>a-46&&d<a+18);if(i<0||!willStop(v,path,i))return 0;
    const now=performance.now(),c=(v.bays??=new Map()).get(i);let depth=c?.depth;
    if(!c||c.depth===null&&now-c.at>1000){depth=bayAt(path.points?.[i]||pointAt(path,path.at[i]).ll,pointAt(path,path.at[i]).heading);v.bays.set(i,{depth,at:now})}
    return (depth||0)*bayShare(d-path.at[i]);
  }
  // pojazd z rozkładu staje wszędzie; z GPS tylko tam, gdzie z odczytów wychodzi postój
  // przód pojazdu staje przy słupku; pociąg środkiem peronu
  const noseOf=len=>len>40?0:Math.max(0,len/2-1.5),haltOf=(path,i,len)=>path.at[i]-noseOf(len),haltsOf=(path,len)=>path.at.map((a,i)=>haltOf(path,i,len)).filter((h,i)=>!/^granica /i.test(path.names?.[i]||''));
  const willStop=(v,path,i)=>{if(!v.knots)return v===ride;const h=haltOf(path,i,v.mesh.total);return v.knots.some(k=>k.halt&&Math.abs(k.d-h)<3)};
  // punkt na trasie w odległości off metrów od d; za końcem trasy jedziemy prosto
  function along(path,d,off,side=0){
    const to=d+off,end=path.cum.at(-1),q=Math.max(0,Math.min(end,to)),p=pointAt(path,q),rest=to-q;if(!rest)return right(p.ll,p.heading,side);
    return ahead(p.ll,p.heading,rest,side);
  }
  const atStop=(path,d)=>path.at.some(a=>Math.abs(a-d)<28);
  /* czas odtwarzania: zegar danych (nie telefonu) minus opóźnienie */
  let skew=null,even=null,evenAt=0;
  // poprawka zegara dochodzi najwyżej 0,04 s na sekundę, żeby pojazdy nie drgały przy każdym pobraniu
  const play=()=>{const now=Date.now()/1000,dt=Math.min(1,now-evenAt);evenAt=now;if(even===null||Math.abs((skew||0)-even)>20)even=skew;else even+=Math.max(-.04*dt,Math.min(.04*dt,skew-even));return now+(even||0)-DELAY};
  const lastD=b=>b.samples?.length?b.samples.at(-1).d:null;
  // pozycja pojazdu: wzdłuż trasy kursu, na pasie ulicy
  function pose(b){
    if(b.knots?.length){// zanim uzbiera się historia, pojazd rusza wcześniej i w zwolnionym tempie dochodzi do zwykłego opóźnienia
      const now=Date.now()/1000;if(b.samples.length>1)b.begin??={t:b.samples[0].t,at:now};const q=posAt(b.knots,Math.max(play(),b.begin?Math.min(b.samples.at(-1).t,b.begin.t+.6*(now-b.begin.at)):-1e9)),p=pointAt(b.path,q.d);b.halt=q.halt;b.rest=!!q.end||q.halt;return keepLane(b,{ll:p.ll,heading:p.heading,path:b.path,d:q.d})}
    return keepLane(b,{ll:b.to,heading:b.heading,path:null,d:0});
  }
  // nowy odczyt GPS
  function move(b,ll,bearing,t){
    if(b.path){
      const hit=project(b.path,ll,lastD(b));
      if(hit.off<60){b.samples=addSample(b.samples||[],t,hit.d);b.halts??=haltsOf(b.path,b.mesh.total);b.knots=planRun(b.samples,b.halts);b.to=ll;return}
    }
    // poza znaną trasą pojazd pojawia się w miejscu odczytu: prosta między odczytami szłaby przez budynki
    b.samples=b.knots=null;const from=b.to||ll;
    if(dist(from,ll)>4)b.heading=Math.atan2((ll[0]-from[0])*Math.cos(from[1]*D),ll[1]-from[1])/D;else b.heading??=bearing||0;
    b.to=ll;b.rest=true;
  }
  // ostatnie odczyty wszystkich pojazdów: po wybraniu kursu ruch zaczyna się od razu
  const past=new Map();
  function remember(list){
    let lead=-1e9;for(const x of list)if(x.time)lead=Math.max(lead,x.time-Date.now()/1000);if(lead>-1e9)skew=skew===null||lead>skew||skew-lead>60?lead:skew-(skew-lead)*.02;
    const ids=new Set();for(const x of list){x.time||=Date.now()/1000;ids.add(x.id);const h=past.get(x.id);if(!h||h.trip!==x.trip)past.set(x.id,{trip:x.trip,list:[x]});else if(h.list.at(-1).time<x.time){h.list.push(x);if(h.list.length>5)h.list.shift()}}
    for(const id of past.keys())if(!ids.has(id))past.delete(id);
  }
  function drop(id){const b=buses.get(id);if(b){forget(b.mesh);b.tag.remove();buses.delete(id)}}
  const xz=(p,o)=>[(p[0]-o[0])*D*R*Math.cos(o[1]*D),-(p[1]-o[1])*D*R];
  // p: {ll po dociągnięciu do pasa, path, d, side: metry w prawo od trasy, lift}; człony układają się wzdłuż trasy
  function place(mesh,marker,p,k,open,dt){
    const g=mesh.group,[x,z]=xz(p.ll,origin),h=p.heading*D,zoom=map.getZoom(),near=zoom>15.5&&Math.hypot(x-focus[0],z-focus[1])<260;
    const mine=following&&(ride?.mesh===mesh||marker===liveBus()?.tag);g.position.set(x,p.lift||0,z);g.visible=true;mesh.setNear(near);
    mesh.pose(p.path&&k<3?o=>xz(along(p.path,p.d,o,p.side(o)),p.ll):o=>[Math.sin(h)*o,-Math.cos(h)*o],k);
    const to=open?1:0,was=mesh.open,now=was+Math.max(-dt*.7,Math.min(dt*.7,to-was));mesh.setOpen(near?now:to);mesh.setBeam(near&&night&&zoom>17);
    marker.getElement().classList.toggle('close',mine&&near&&zoom>17.5);marker.setLngLat(p.ll);if(!marker.getElement().isConnected)marker.addTo(map);
    return mesh.open!==to;
  }
  let focus=[0,0],night=false,drawn=0;
  function daylight(){
    const l=light?.();if(!l)return;night=l.name==='night';lightVehicles(scene,l);
    hemi.intensity=night?1.5:l.hemiI;hemi.color.set(night?'#9a8f86':l.sky);hemi.groundColor.set(l.ground);sun.intensity=l.sunI;sun.color.set(l.sun);
    if(l.sunPos&&!night){const a=l.sunPos,v=sunVector(a);sun.position.set(v[0]*12,v[1]*12,v[2]*12)}else sun.position.set(-30,60,40);
  }
  const layer={id:'nav-bus',type:'custom',renderingMode:'3d',slot:'top',
    onAdd(m,gl){renderer=getRenderer(m,gl)},
    render(gl,matrix){
      const virtual=on&&ride&&!liveBus();
      if(ride&&!virtual){ride.mesh.group.visible=false;ride.tag.remove()}
      if(!on||(!buses.size&&!virtual))return;
      const spot=virtual?schedulePosition():null;
      {const q=map.getCenter();origin=[q.lng,q.lat]} // zaczepienie przy środku widoku: pojazdy na ekranie są dokładnie na miejscu
      daylight();
      const c=mapboxgl.MercatorCoordinate.fromLngLat(origin,0),s=c.meterInMercatorCoordinateUnits()*6371008.8/6378137,now=performance.now();
      const k=map.getZoom()<18.5?Math.min(12,2**(18.5-map.getZoom())):1;
      let moving=false;const dt=Math.min(.1,(now-drawn)/1000);drawn=now;{const q=map.getCenter();focus=xz([q.lng,q.lat],origin)}
      for(const b of buses.values()){
        if(!b.ready)continue;
        const p=pose(b);
        if(place(b.mesh,b.tag,p,k,b.halt&&p.path&&atStop(p.path,p.d),dt))moving=true;
        b.tag.getElement().classList.toggle('mine',b.trip===ride?.trip);
        if(!b.rest||b.knots)moving=true;
      }
      if(spot){
        if(place(ride.mesh,ride.tag,keepLane(ride,{ll:spot.ll,heading:spot.heading,path:ride,d:spot.d}),k,spot.waiting||spot.done||spot.rest,dt))moving=true;
        if(!spot.waiting&&!spot.done)moving=true;
      }
      camera.projectionMatrix=new THREE.Matrix4().fromArray(matrix).multiply(new THREE.Matrix4().makeTranslation(c.x,c.y,c.z).scale(new THREE.Vector3(s,-s,s)).multiply(new THREE.Matrix4().makeRotationX(Math.PI/2)));
      renderer.resetState();renderer.render(scene,camera);renderer.resetState();
      if(moving)map.triggerRepaint();
    }
  };

  /* ---------- przystanki na mapie ---------- */
  function addLayers(){
    if(!on||!stops)return;
    const c=getPos();
    const data=()=>({type:'FeatureCollection',features:stops.filter(s=>dist(c,[s[3],s[2]])<20000).map(s=>({type:'Feature',properties:{id:s[0],name:s[1]},geometry:{type:'Point',coordinates:[s[3],s[2]]}}))});
    if(!map.getSource('nav-stops')){
      map.addSource('nav-stops',{type:'geojson',data:data()});stopsAt=c;
      map.addLayer({id:'nav-stops',type:'circle',source:'nav-stops',slot:'top',minzoom:13,paint:{'circle-radius':['interpolate',['linear'],['zoom'],13,4,18,11],'circle-color':'#5ff0e6','circle-stroke-color':'#140c24','circle-stroke-width':3,'circle-emissive-strength':1}});
    }else if(dist(c,stopsAt)>5000){map.getSource('nav-stops').setData(data());stopsAt=c}
    if(!map.getLayer('nav-bus'))map.addLayer(layer);
  }
  map.on('click','nav-stops',e=>choose(e.features[0].properties.id));

  /* ---------- dane na żywo ---------- */
  async function refresh(){
    if(!on)return;
    if(region==='pl'&&nationAt&&dist(getPos(),nationAt)>1800&&!stop)setRegion(null);
    if(setRegion(where())){start();return}
    if(!region||!stops)return;
    addLayers();
    const mine=region,feeds=REGIONS[region].live;
    try{
      const get=async p=>{const r=await fetch(LIVE+p,{cache:'no-store'});if(!r.ok)throw Error(r.status);return r.arrayBuffer()};
      const answers=await Promise.allSettled(feeds.map(async([p,v,u])=>[p,...await Promise.all([get(v),get(u)])]));
      if(!on||region!==mine)return;
      const got=answers.filter(a=>a.status==='fulfilled').map(a=>a.value);
      if(!got.length&&feeds.length)throw Error('brak danych na żywo');
      const fresh=new Map(),vehicles=[];
      for(const [p,v,u] of got){parseUpdates(u,p,fresh);vehicles.push(...parseVehicles(v,p))}
      updates=fresh;remember(vehicles);
      lastAll=vehicles;
      const all=vehicles,mineTrip=ride?.trip,center=(following&&all.find(x=>x.trip===mineTrip)?.ll)||getPos(),now=performance.now(),seen=new Set();
      for(const x of all){
        if(dist(center,x.ll)>2500&&x.trip!==mineTrip)continue;
        seen.add(x.id);
        let b=buses.get(x.id);
        if(b&&b.trip!==x.trip){drop(x.id);b=null}
        if(!b){
          const line=info(x.trip).line,train=x.trip.startsWith('k_');
          b={trip:x.trip,line,mesh:model(x.trip),rail:rail(x.trip),number:x.number,tag:tag(line,train,()=>showVehicle(x.trip)),heading:x.bearing||0,ready:false};
          buses.set(x.id,b);
          const mine=b,replay=()=>{for(const h of past.get(x.id)?.list||[x])move(mine,h.ll,h.bearing,h.time)};
          loadPath(x.trip).then(r=>{mine.path=r;mine.to=null}).catch(()=>{}).finally(()=>{try{replay()}catch(e){console.warn('[pojazd]',e);mine.samples=mine.knots=null;mine.to=x.ll}mine.ready=true;map.triggerRepaint()});
        }
        if(b.ready&&b.at!==x.time){b.at=x.time;move(b,x.ll,x.bearing,x.time)}
      }
      for(const id of [...buses.keys()])if(!seen.has(id))drop(id);
      liveOk=true;
    }catch(e){liveOk=false;console.warn('[autobusy]',e)}
    render();banner();map.triggerRepaint();
  }

  /* ---------- panel ---------- */
  const el=(tag,textContent,click,cls)=>{const n=document.createElement(tag);n.textContent=textContent;if(click)n.onclick=click;if(cls)n.className=cls;return n};
  function listStops(){
    const q=fold($('busQ').value.trim()),here=getPos(),box=$('busStops');box.textContent='';
    if(!stops||lineQuery())return;
    stops.filter(s=>!q||fold(s[1]).includes(q)).map(s=>[s,dist(here,[s[3],s[2]])]).sort((a,b)=>a[1]-b[1]).slice(0,4)
      .forEach(([s,d])=>box.append(el('button',`${s[1]} · ${d<1000?Math.round(d/10)*10+' m':(d/1000).toFixed(1)+' km'}`,()=>choose(s[0]),stop?.[0]===s[0]?'on':'')));
  }
  async function choose(id){
    stop=stops.find(s=>s[0]===id);if(!stop)return;
    $('busL').value='';
    document.body.classList.add('busing');$('busQ').blur();plan=[];walk=null;listStops();$('busTitle').textContent=stop[1];$('busDeps').textContent='Wczytuję odjazdy…';
    $('busGo').hidden=false;const here=getPos(),to=[stop[3],stop[2]];
    walkTime(here,to).then(s=>{if(stop?.[0]===id){walk=s;render()}}).catch(()=>{if(stop?.[0]===id){walk=dist(here,to)*1.35/1.3;render()}});
    try{const p=await json(`d/${encodeURIComponent(id.replaceAll('/','-'))}.json`);if(stop[0]!==id)return;plan=p;render()}catch(e){$('busDeps').textContent='Nie udało się pobrać rozkładu'}
  }
  const lineQuery=()=>$('busL').value.trim().toUpperCase();
  const km=d=>d<1000?Math.round(d/10)*10+' m':(d/1000).toFixed(1)+' km';
  // wszystkie pojazdy wybranej linii, które teraz nadają GPS (w całym regionie)
  function renderLine(q){
    const box=$('busDeps'),here=getPos();box.textContent='';
    if(!trips){box.append(el('p','Wczytuję rozkład…'));return}
    const known=new Set(Object.values(trips.trips).map(t=>t[0].toUpperCase()));
    if(!known.has(q)){const near=[...known].filter(l=>l.startsWith(q)).sort((a,b)=>a.localeCompare(b,'pl',{numeric:true})).slice(0,12);
      box.append(el('p',near.length?'Wybierz linię:':'Nie ma takiej linii w tym regionie.'));
      for(const l of near)box.append(el('button',l,()=>{$('busL').value=l;search()}));return}
    const list=lastAll.filter(v=>info(v.trip).line.toUpperCase()===q).map(v=>[v,dist(here,v.ll)]).sort((a,b)=>a[1]-b[1]);
    box.append(el('p',list.length?`Linia ${q} teraz na trasie:`:`Żaden pojazd linii ${q} nie nadaje teraz GPS. Wybierz przystanek, aby zobaczyć rozkład.`));
    for(const [v,d] of list){
      const {line,head}=info(v.trip),row=el('div','',null,'dep'),mid=el('div','');
      mid.append(el('b','→ '+head),el('span',km(d)+' od Ciebie',null,'live'));
      row.onclick=()=>showVehicle(v.trip);row.setAttribute('role','button');row.append(el('i',line),mid,pinIcon());box.append(row);
    }
    if(stop&&plan.length&&meta){
      const mine=departures(plan,meta.days,updates,stop[0],new Date()).filter(d=>info(d.trip).line.toUpperCase()===q).slice(0,6);
      if(mine.length){box.append(el('p',`Odjazdy z: ${stop[1]}`));departureRows(box,mine)}
    }
  }
  function search(){
    if(lineQuery()){$('busStops').textContent='';render()}
    else{listStops();if(stop&&plan.length)render();else $('busDeps').textContent='Wybierz przystanek z listy albo dotknij kółka na mapie.'}
  }
  function render(){
    const q=lineQuery();if(q){renderLine(q);return}
    if(!stop||!plan.length||!meta)return;
    const box=$('busDeps'),now=new Date(),list=departures(plan,meta.days,updates,stop[0],now).slice(0,8);box.textContent='';
    if(!meta.days[ymd(now)])box.append(el('p','Rozkład na dziś nie jest jeszcze pobrany.'));
    if(!list.length)box.append(el('p','Brak odjazdów w najbliższych godzinach.'));
    if(walk!==null)box.append(el('p',`Pieszo na przystanek: ${Math.max(1,Math.ceil(walk/60))} min`));
    departureRows(box,list);
    if(!liveOk)box.append(el('p','Brak danych na żywo — pokazuję rozkład.'));
  }
  function departureRows(box,list){
    const now=new Date();
    for(const d of list){
      const {line,head}=info(d.trip),row=el('div','',null,'dep'),mins=Math.round((d.at-now)/60000);
      const clock=new Date(d.at).toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'});
      const late=d.delay===null?'wg rozkładu':Math.abs(d.delay)<60?'na czas':Math.round(Math.abs(d.delay)/60)+(d.delay>0?' min spóźnienia':' min przed czasem');
      const mid=el('div','');mid.append(el('b',head),el('span',late,null,d.delay===null?'':Math.abs(d.delay)>=120?'late':'live'));
      if(walk!==null){const [word,cls]=catchIt(d.at-now,walk);mid.append(el('span',' · '+word,null,cls))}
      const when=el('div','',null,'when');when.append(el('b',clock),el('span',mins<1?'teraz':'za '+mins+' min'));
      row.append(el('i',line),mid,when);
      // dotknięcie kursu pokazuje, gdzie teraz jest
      if(trips?.trips[d.trip]?.[2]!==undefined){row.onclick=()=>showRide(d);row.setAttribute('role','button');row.append(pinIcon())}
      box.append(row);
    }
  }
  /* ---------- śledzenie jednego kursu ---------- */
  const liveBus=()=>ride&&[...buses.values()].find(b=>b.trip===ride.trip);
  const delayNow=()=>{
    if(!ride)return null;
    const list=updates.get(ride.trip);if(!list)return ride.delay;
    const t=(Date.now()-ride.base)/60000,i=Math.max(0,ride.mins.findIndex(m=>m>=t)),seq=ride.seq0+i;
    const u=list.find(s=>s.stop===ride.ids[i].slice(2))||list.filter(s=>s.seq<=seq).at(-1)||list[0];
    return u?.delay??ride.delay;
  };
  const schedulePosition=()=>{const s=ridePosition(ride,(Date.now()-ride.base)/60000-(delayNow()||0)/60),d=Math.max(0,s.d-noseOf(ride.mesh?.total||0));return {...s,...pointAt(ride,d),d,rest:ride.at.some(a=>Math.abs(a-s.d)<2)}};
  async function showRide(d){
    const mine=region;say('Szukam pojazdu…',true);
    try{
      const r=await loadPath(d.trip);
      if(region!==mine)return;
      endRide();
      const {line,head}=info(d.trip),train=d.trip.startsWith('k_');
      // "tu" to wybrany przystanek, jeśli ten kurs przez niego jedzie
      let here=stop?r.ids.findIndex((id,i)=>id===stop[0]&&(d.min===undefined||r.mins[i]===d.min)):-1;
      let base=d.min===undefined?null:d.planned-d.min*60000;
      if(base===null){
        // kliknięto pojazd na mapie: kurs z dzisiaj albo nocny z wczoraj
        const now=new Date();
        for(const back of [0,1]){
          const day=new Date(now.getFullYear(),now.getMonth(),now.getDate()-back),t=(now-day)/60000;
          if(base===null||(t>=r.mins[0]-90&&t<=r.mins.at(-1)+120))base=day.getTime();
        }
      }
      ride={...r,trip:d.trip,line,head,base,delay:d.delay??null,seq0:d.seq===undefined||here<0?0:d.seq-here,here,mesh:model(d.trip),rail:rail(d.trip),tag:tag(line,train,()=>{following=true;follow();banner()})};
      ride.tag.getElement().classList.add('mine');
      drawRide(r.points);leave=null;pickStops();following=true;follow();close();timers();banner();say('Trasa kursu '+line);
      if(!liveBus())refresh();
    }catch(e){console.warn('[kurs]',e);say('Nie udało się pokazać tego kursu')}
  }
  const showVehicle=trip=>showRide({trip,delay:null});
  function drawRide(points){
    map.addSource('nav-ride',{type:'geojson',data:{type:'FeatureCollection',features:[
      {type:'Feature',properties:{},geometry:{type:'LineString',coordinates:ride.path}},
      ...points.map(p=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates:[p[0],p[1]]}}))]}});
    map.addLayer({id:'nav-ride',type:'line',source:'nav-ride',slot:'middle',filter:['==',['geometry-type'],'LineString'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ffc93c','line-width':5,'line-opacity':['interpolate',['linear'],['zoom'],17,.8,18.3,0],'line-emissive-strength':1}});
    map.addLayer({id:'nav-ride-stops',type:'circle',source:'nav-ride',slot:'top',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':6,'circle-opacity':['interpolate',['linear'],['zoom'],17,1,18.3,0],'circle-stroke-opacity':['interpolate',['linear'],['zoom'],17,1,18.3,0],'circle-color':'#fff','circle-stroke-color':'#ffc93c','circle-stroke-width':3,'circle-emissive-strength':1}});
    if(!map.getLayer('nav-bus'))map.addLayer(layer);
  }
  let ticker=null;
  const timers=()=>{clearInterval(ticker);ticker=setInterval(banner,1000)};
  function banner(){
    const box=$('ride');box.hidden=!ride;document.body.classList.toggle('riding',following&&!!ride);if(!ride)return;
    remind();pickStops();const spot=schedulePosition(),delay=delayNow(),live=liveBus();
    const hhmm=m=>new Date(ride.base+m*60000+(delay||0)*1000).toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'});
    const late=delay===null?'wg rozkładu':Math.abs(delay)<60?'na czas':Math.round(Math.abs(delay)/60)+(delay>0?' min spóźnienia':' min przed czasem');
    const toMe=ride.here<0?-1:Math.round((ride.base+ride.mins[ride.here]*60000+(delay||0)*1000-Date.now())/60000);
    $('rideTitle').textContent=`${ride.line} → ${ride.head}`;
    const v=kindOf(ride.trip);
    $('rideInfo').textContent=(live?'GPS pojazdu':'pozycja z rozkładu')+' · '+late+(v.known?' · '+TYPES[v.code].name:'')+(live?.number?' · nr '+live.number:'');
    $('rideNext').textContent=(spot.waiting&&!live?`Jeszcze nie wyjechał, rusza o ${hhmm(ride.mins[0])}`:spot.done&&!live?'Kurs zakończony':`Następny: ${ride.names[spot.next]} ${hhmm(ride.mins[spot.next])}`)
      +(toMe>=0?` · na Twoim przystanku za ${toMe} min`:'');
  }
  /* przypomnienie o wysiadaniu: wybierasz przystanek z listy */
  let leave=null;
  const where2=()=>{const b=liveBus();return lastD(b||{})??schedulePosition().d};
  function pickStops(){
    // lista na bieżąco gubi przystanki, które pojazd już minął (także gdy jedzie przed czasem)
    const s=$('rideStop'),d=where2(),first=ride.at.findIndex((a,i)=>i&&a>d+70);if(leave||document.activeElement===s||s.dataset.at===ride.trip+first)return;
    s.dataset.at=ride.trip+first;s.textContent='';$('rideGet').classList.remove('on');
    s.append(new Option('Bez przypomnienia',''));ride.names.forEach((n,i)=>{if(i&&ride.at[i]>d+70&&!/^granica /i.test(n))s.append(new Option('Wysiadam: '+n,i))});s.value='';
  }
  $('rideStop').onchange=e=>{
    const i=e.target.value===''?-1:+e.target.value;leave=i<0||!ride?null:{i,said:''};$('rideGet').classList.toggle('on',!!leave);
    if(leave)alarm(`Przypomnę przed przystankiem ${ride.names[i]}`);e.target.blur();say(leave?'Nie wyłączaj ekranu, bo przypomnienie działa tylko w otwartej aplikacji':'Przypomnienie wyłączone');
  };
  function remind(){
    if(!leave||!ride)return;const w=alightAt(ride.at,leave.i,where2());if(!w||w===leave.said)return;const was=leave.said;leave.said=w;const n=ride.names[leave.i];
    if(w==='ready'){alarm(`Następny przystanek: ${n}. Przygotuj się do wyjścia.`);say('Zaraz wysiadasz: '+n,true)}
    else{if(w==='now'){alarm(`${n}. Wysiadasz tutaj.`);say('Wysiadasz tutaj: '+n)}else if(was!=='now'){alarm(`Minęliśmy przystanek ${n}.`);say('Minęliśmy przystanek: '+n)}leave=null;$('rideStop').value='';$('rideGet').classList.remove('on')}
  }
  function endRide(){
    leave=null;
    clearInterval(ticker);unfollow();
    if(ride){forget(ride.mesh);ride.tag.remove();ride=null}
    document.body.classList.remove('riding');
    for(const id of ['nav-ride','nav-ride-stops'])if(map.getLayer(id))map.removeLayer(id);
    if(map.getSource('nav-ride'))map.removeSource('nav-ride');
    $('ride').hidden=true;
  }
  const unfollow=()=>{if(following){following=false;document.body.classList.remove('riding');release()}};
  // widok na pojazd: z tyłu, z boku (drzwi i tablica), z przodu
  const VIEWS=[{turn:0,name:'z tyłu'},{turn:-62,name:'z boku'},{turn:-152,name:'z przodu'}];let side=0;
  $('rideCam').onclick=()=>{side=(side+1)%VIEWS.length;if(ride){following=true;follow()}say('Widok '+VIEWS[side].name)};
  $('rideEnd').onclick=endRide;
  $('rideText').onclick=()=>{if(ride){following=true;follow();banner()}};
  const close=()=>{document.body.classList.remove('busing','typing');$('busQ').blur();$('busL').blur()};
  // przy pisaniu panel idzie na górę, żeby klawiatura go nie zasłoniła (i zostaje tam do zamknięcia)
  for(const id of ['busQ','busL'])$(id).onfocus=()=>document.body.classList.add('typing');
  async function start(){
    if(!region){$('busDeps').textContent='Rozkłady mam tylko dla Polski.';return}
    const mine=region;
    if(!stops)$('busDeps').textContent='Pobieram przystanki i rozkład…';
    try{await load()}catch(e){if(region===mine)$('busDeps').textContent='Nie udało się pobrać rozkładu. Spróbuj za chwilę.';return}
    if(!on||region!==mine)return;
    if(region!=='pl'&&stops&&!stops.some(s=>dist(getPos(),[s[3],s[2]])<2000)){forced=getPos().slice();setRegion('pl');return start()}
    if(region==='pl'&&!stops.length){$('busDeps').textContent='W tej okolicy nie mam jeszcze rozkładu. Przewoźnik nie udostępnia go w otwartych danych albo przystanek jest dalej niż 3 km.';addLayers();return}
    if(!stop)$('busDeps').textContent='Wybierz przystanek z listy albo dotknij kółka na mapie.';
    listStops();addLayers();refresh();
  }
  function open(){
    on=true;document.body.classList.add('busing');document.body.classList.remove('searching','open');$('busCam').classList.add('on');
    view(true);setRegion(where());clearInterval(timer);timer=setInterval(refresh,8000);start();
  }
  function off(){
    on=false;clearInterval(timer);close();$('busCam').classList.remove('on');
    view(false);setRegion(null);if(map.getLayer('nav-bus'))map.removeLayer('nav-bus');
  }
  $('busGo').onclick=()=>{if(!stop)return;const s=stop;close();walkTo([s[3],s[2]],s[1])};
  $('busCam').onclick=open;$('busClose').onclick=close;$('busOff').onclick=off;$('busQ').oninput=()=>{$('busL').value='';search()};$('busL').oninput=()=>{$('busQ').value='';search()};
  return {
    unfollow,close,get open(){return document.body.classList.contains('busing')},
    // pozycja i kierunek śledzonego pojazdu dla kamery
    followed:()=>{
      if(!following||!ride)return null;
      const b=liveBus(),len=ride.mesh.total,cam={...VIEWS[side],zoom:len<9?20.7:len<13?20.4:len<20?20:len<35?19.4:18.6};if(b?.ready)return {...pose(b),...cam};
      const s=schedulePosition();return {...keepLane(ride,{ll:s.ll,heading:s.heading,path:ride,d:s.d}),...cam};
    }
  };
}
