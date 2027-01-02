// Zdarzenia na trasie w jednej liście: fotoradary, odcinkowe pomiary, wypadki, roboty, zamknięcia, przejazdy, progi, ostre zakręty, zgłoszenia.
// Czysta logika: bez mapy i DOM. Każde zdarzenie: {id, kind, at, end, position, limit?, text?, source}
import {project,distance} from './lib/geo.js';
import {thin} from './drive-ui.js?v=152';
/** name: napis, say: lektor (null = bez głosu), lead: ile sekund wcześniej, min/max w metrach, bg/fg: kolory znacznika (ikona o tej samej nazwie jest w icons.js). */
export const KINDS={
  ban:      {name:'Zakaz dla Twojego pojazdu',fg:'#fff',say:'Uwaga, zakaz dla Twojego pojazdu',lead:70,min:900,max:3000,bg:'#bb1e10',rank:10},
  tight:    {name:'Ograniczenie',say:'Uwaga, ograniczenie dla ciężarówek',lead:35,min:500,max:1500,bg:'#f6c500',rank:5},
  closure:  {name:'Droga zamknięta',fg:'#fff',say:'Droga zamknięta',lead:60,min:800,max:3000,bg:'#bb1e10',rank:9},
  accident: {name:'Wypadek',fg:'#fff',say:'Uwaga, wypadek',lead:45,min:600,max:2500,bg:'#bb1e10',rank:8},
  hazard:   {name:'Zagrożenie',say:'Uwaga, zagrożenie na drodze',lead:35,min:400,max:1800,bg:'#ff8a1f',rank:7},
  section:  {name:'Odcinkowy pomiar',say:'Odcinkowy pomiar prędkości',lead:35,min:500,max:1800,bg:'#f6c500',rank:6},
  camera:   {name:'Fotoradar',say:'Fotoradar',lead:28,min:400,max:1400,bg:'#f6c500',rank:6},
  redlight: {name:'Kamera na światłach',say:'Kamera na światłach',lead:20,min:300,max:700,bg:'#f6c500',rank:5},
  police:   {name:'Kontrola drogowa',fg:'#fff',say:'Zgłoszona kontrola drogowa',lead:35,min:500,max:1800,bg:'#1257a5',rank:5},
  works:    {name:'Roboty drogowe',say:'Roboty drogowe',lead:35,min:400,max:1800,bg:'#ff8a1f',rank:4},
  lane:     {name:'Zwężenie',say:'Zwężenie jezdni',lead:35,min:400,max:1500,bg:'#ff8a1f',rank:4},
  shoulder: {name:'Auto na poboczu',say:'Auto na poboczu',lead:30,min:400,max:1200,bg:'#ff8a1f',rank:4},
  jam:      {name:'Korek',say:'Zgłoszony korek',lead:35,min:500,max:2000,bg:'#ff8a1f',rank:3},
  curve:    {name:'Ostry zakręt',say:'Ostry zakręt',lead:9,min:120,max:320,bg:'#f6c500',rank:3},
  rail:     {name:'Przejazd kolejowy',say:'Przejazd kolejowy',lead:18,min:250,max:600,bg:'#f6c500',rank:3},
  pothole:  {name:'Dziura w drodze',say:'Dziura w drodze',lead:12,min:150,max:400,bg:'#ff8a1f',rank:2},
  toll:     {name:'Punkt poboru opłat',say:null,lead:30,min:500,max:1500,bg:'#9fb2c8',rank:1},
  bump:     {name:'Próg zwalniający',say:null,lead:7,min:60,max:130,bg:'#9fb2c8',rank:0}
};
export const eventQuery=line=>{const a=`(around:45,${thin(line).map(p=>p[1].toFixed(5)+','+p[0].toFixed(5)).join(',')})`;
  return `[out:json][timeout:20];(node${a}[highway=speed_camera];node${a}[railway=level_crossing];node${a}[barrier=toll_booth];node${a}[traffic_calming~"^(bump|hump|table|cushion|yes)$"];);out 500;relation${a}[type=enforcement];out geom 80;`};
const node=(m,role)=>(m||[]).filter(x=>x.type==='node'&&x.role===role&&x.lon!==undefined).map(x=>[x.lon,x.lat]);
/** Miejsca z rejestru CANARD, których nie ma w OpenStreetMap (dane/canard.json), w tej samej postaci co obiekty z mapy. */
export function canardElements(j,coords){
  if(!j||!coords?.length)return [];let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const p of coords){a=Math.min(a,p[0]);b=Math.min(b,p[1]);c=Math.max(c,p[0]);d=Math.max(d,p[1])}
  return ['camera','redlight','section'].flatMap(k=>(j[k]||[]).filter(p=>p[0]>a-.01&&p[0]<c+.01&&p[1]>b-.01&&p[1]<d+.01).map(p=>({type:'node',id:'k'+p.join('/'),lon:p[0],lat:p[1],tags:{canard:k}})));
}
/** Obiekty stałe z OpenStreetMap, rzucone na trasę. */
export function osmEvents(elements,coords,cum){
  const out=[],put=(e,gap)=>{if(!out.some(o=>o.kind===e.kind&&Math.abs(o.at-e.at)<gap))out.push({end:e.at,source:'osm',...e})},against=[];
  for(const e of elements||[]){ // relacje najpierw: wiedzą, którego kierunku dotyczy pomiar
    const t=e.tags||{};if(e.type!=='relation'||t.type!=='enforcement')continue;
    const from=node(e.members,'from')[0],to=node(e.members,'to').at(-1),dev=node(e.members,'device'),limit=parseInt(t.maxspeed,10)||null;
    const a=from&&project(coords,cum,from),b=(to||dev.at(-1))&&project(coords,cum,to||dev.at(-1));
    if(a&&b&&a.off<28&&b.off<28&&b.along<a.along-15){against.push(...dev);continue} // przeciwny kierunek
    if(t.enforcement==='average_speed'){
      if(a&&b&&a.off<28&&b.off<28&&b.along-a.along>200)put({id:'r'+e.id,kind:'section',at:a.along,end:b.along,position:from,limit},300);
    }else if(t.enforcement==='traffic_signals'&&dev[0]){const d=project(coords,cum,dev[0]);if(d.off<30)put({id:'r'+e.id,kind:'redlight',at:d.along,position:dev[0],limit},60)}
  }
  for(const e of elements||[]){
    const t=e.tags||{};if(e.lon===undefined)continue;
    const kind=t.canard||(t.highway==='speed_camera'?'camera':t.railway==='level_crossing'?'rail':t.barrier==='toll_booth'?'toll':t.traffic_calming?'bump':null);if(!kind)continue;
    const p=[e.lon,e.lat],at=project(coords,cum,p);
    if(at.off>(kind==='camera'||t.canard?28:kind==='toll'?22:9))continue; // przejazd i próg leżą na naszej drodze, radar stoi obok niej
    if(kind==='camera'&&against.some(q=>distance(q,p)<30))continue;
    put({id:e.id,kind,at:at.along,position:p,limit:kind==='camera'?parseInt(t.maxspeed,10)||null:null},kind==='bump'?25:kind==='toll'?200:kind==='section'?1500:120);
  }
  return out.sort((a,b)=>a.at-b.at);
}
const INCIDENT={accident:'accident',disabled_vehicle:'hazard',road_hazard:'hazard',construction:'works',lane_restriction:'lane',road_closure:'closure',weather:'hazard'}; // korki pokazuje już natężenie ruchu
/** Wypadki, roboty i zamknięcia z odpowiedzi trasy Mapboxa (legs[].incidents, profil driving-traffic). */
export function incidentEvents(legs,coords,cum,now=Date.now()){
  const out=[];let base=0,start=0;
  for(const leg of legs||[]){
    for(const i of leg.incidents||[]){
      const kind=i.closed?'closure':INCIDENT[i.type];if(!kind||i.end_time&&Date.parse(i.end_time)<now||i.start_time&&Date.parse(i.start_time)>now+36e5)continue;
      const a=Math.min(cum.length-1,base+(i.geometry_index_start||0)),b=Math.max(a,Math.min(cum.length-1,base+(i.geometry_index_end??i.geometry_index_start??0)));
      if(out.some(o=>o.kind===kind&&Math.abs(o.at-cum[a])<150))continue;
      out.push({id:'m'+(i.id||kind+a),kind,at:cum[a],end:cum[b],position:coords[a],source:'mapbox',text:String(i.description||'').slice(0,90),until:i.end_time?Date.parse(i.end_time):null});
    }
    const n=leg.annotation?.distance?.length;
    if(n)base+=n;else{start+=leg.distance||0;const k=cum.findIndex(c=>c>=start-2);base=k<0?cum.length-1:k}
  }
  return out.sort((a,b)=>a.at-b.at);
}
/** Ostre zakręty poza miastem, wyliczone z kształtu trasy: promień, dla którego przyspieszenie boczne przy limicie przekracza 3,5 m/s². */
export function curveEvents(coords,cum,limitAt,skip=[],from=0,to=Infinity,side=3.5){ // side: dopuszczalne przyspieszenie boczne; ciężarówka 2 m/s²
  const out=[],total=Math.min(cum.at(-1),to),pt=d=>{let lo=1,hi=cum.length-1;while(lo<hi){const m=lo+hi>>1;cum[m]<d?lo=m+1:hi=m}const i=lo,t=(d-cum[i-1])/(cum[i]-cum[i-1]||1);return [coords[i-1][0]+(coords[i][0]-coords[i-1][0])*t,coords[i-1][1]+(coords[i][1]-coords[i-1][1])*t]};
  const L=25;let run=null;
  for(let d=Math.max(L,from);d<total-L;d+=10){
    const lim=limitAt(d);let r=Infinity;
    if(lim>=70&&!skip.some(s=>Math.abs(s-d)<90)){ // skręty na skrzyżowaniach mają własne komunikaty
      const [A,B,C]=[pt(d-L),pt(d),pt(d+L)],k=Math.cos(B[1]*Math.PI/180)*111320,x=(A[0]-B[0])*k,y=(A[1]-B[1])*110574,u=(C[0]-B[0])*k,v=(C[1]-B[1])*110574,cross=Math.abs(x*v-y*u),a=Math.hypot(x,y),b=Math.hypot(u,v),c=Math.hypot(x-u,y-v);
      r=cross>1e-6?a*b*c/(2*cross):Infinity;
    }
    const safe=Math.sqrt(side*r)*3.6;
    if(safe<lim-12){if(!run)run={at:d,end:d,v:safe,p:pt(d)};run.end=d;if(safe<run.v)run.v=safe}
    else if(run&&d-run.end>40){out.push(run);run=null}
  }
  if(run)out.push(run);
  return out.map(c=>({id:'c'+Math.round(c.at),kind:'curve',at:c.at,end:c.end,position:c.p,source:'trasa',advise:Math.max(30,Math.floor(c.v/10)*10)}));
}
/** Od ilu metrów zapowiadamy: im szybciej, tym wcześniej. */
export const leadOf=(kind,speed)=>{const k=KINDS[kind];return Math.max(k.min,Math.min(k.max,speed*k.lead))};
/** Najważniejsze zdarzenie do pokazania teraz: {event, in, inside} albo null. */
export function currentEvent(events,at,speed){
  let best=null;
  for(const e of events){
    const d=e.at-at,inside=d<=0&&at<e.end;if(!inside&&(d<-12||d>leadOf(e.kind,speed)))continue;
    if(e.kind==='section'&&inside)continue; // w środku odcinka pokazuje go osobny licznik średniej
    if(e.kind==='curve'&&!inside&&speed*3.6<e.advise+5)continue; // jedziesz już wystarczająco wolno
    if(e.kind==='bump'&&speed*3.6<28)continue;
    // najpierw to, co bliżej w czasie, ale groźne zdarzenie wygrywa z drobnym
    const score=Math.max(0,d)/Math.max(speed,5)-KINDS[e.kind].rank*3+(inside?6:0);
    if(!best||score<best.score)best={event:e,in:Math.max(0,d),inside,score};
  }
  return best;
}
const km=m=>m>=1000?(m/1000).toFixed(1).replace('.',',')+' km':Math.max(10,Math.round(m/10)*10)+' m';
export function noteOf(c){
  if(!c)return '';const e=c.event,k=KINDS[e.kind];
  return [e.short?e.kind==='ban'?'Zakaz: '+e.short:e.short:k.name,c.inside?e.end-e.at>150?'trwa':'':c.in>30?km(c.in):'',e.limit?e.limit+' km/h':e.advise?'zalecane '+e.advise:'',e.unsure?'niepotwierdzone':e.votes>1?e.votes+' zgłoszenia':''].filter(Boolean).join(' · ').replace(/^./,x=>x.toUpperCase());
}
const FAR={1:'kilometr',1.5:'półtora kilometra',2:'dwa kilometry',2.5:'dwa i pół kilometra',3:'trzy kilometry'};
export function speechOf(c){
  const e=c.event,k=KINDS[e.kind];if(!k.say)return null;
  const far=c.in>=875?FAR[Math.min(3,Math.max(1,Math.round(c.in/500)/2))]:Math.max(50,Math.round(c.in/50)*50)+' metrów';
  return `${e.unsure?'Niepotwierdzone zgłoszenie: '+k.say.replace(/^Uwaga, /,'').replace(/^./,x=>x.toLowerCase()):k.say} za ${far}${e.short?`, ${e.short}`:e.limit?`, ograniczenie ${e.limit}`:e.advise?`, zalecane ${e.advise}`:''}`;
}
/* ---------- odcinkowy pomiar ---------- */
/** Średnia od wjazdu i prędkość, z jaką można dojechać do końca, żeby zmieścić się w limicie. */
export function createSection(){
  let s=null;
  return ({events,at,now,limitAt})=>{
    const e=events.find(x=>x.kind==='section'&&at>=x.at&&at<x.end);
    if(!e){s=null;return null}
    if(!s||s.id!==e.id){s={id:e.id,at,now,partial:at-e.at>120}} // wjazd w środku (przeliczona trasa): średnia tylko od teraz
    const limit=e.limit||limitAt(at)||null,sec=(now-s.now)/1000,done=at-s.at,left=e.end-at,avg=sec>3?done/sec*3.6:null;
    let keep=null;
    if(limit&&avg!==null&&avg>limit){const t=(done+left)/(limit/3.6)-sec;keep=t>1?Math.min(limit,Math.floor(left/t*3.6)):0}
    return {id:e.id,limit,avg:avg===null?null:Math.round(avg),left,keep,partial:s.partial,over:!!limit&&avg!==null&&avg>limit+.5};
  };
}
