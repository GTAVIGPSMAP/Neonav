// Miejsca: marki wokół Ciebie i „Po trasie”. Na mapie najwyżej kilka pinów, reszta na radarze i w liście.
import {icon} from './icons.js?v=153';
import {matchBrand,BRANDS,CATEGORY_FALLBACK,initials} from './lib/brands/registry.js';
import {poisFromOsm,poiQuery,corridorQuery} from './lib/adapters/osm.js';
import {CONFIG} from './config.js?v=153';
import {isOpen} from './lib/poi/openingHours.js';
import {distance,project} from './lib/geo.js';
import {offRoadLngLat} from './roadside.js?v=153';
import {thin} from './drive-ui.js?v=153';
import {evOf,toCharger} from './ladowarki.js?v=153';
import {lockerOf,toPoi} from './paczkomaty.js?v=153';

/* ---------- czysta logika (testy: core/test/places.test.mjs) ---------- */
export const FILTERS=[['all','Wszystko'],['fuel','Paliwo',['fuel']],['parcel','Paczki',['parcel_locker']],['charge','Ładowarki',['ev_charger']],['fast','Szybkie ładowanie',['ev_charger']],['food','Jedzenie',['fast_food','restaurant']],['cafe','Kawa',['cafe']],['shop','Sklepy',['grocery']],['mall','Galerie',['mall']],['rest','MOP',['rest_area']]];
const TRUCK_FILTER=['truck','Parkingi TIR',['truck_parking','rest_area']];
const WEIGHT={mall:3,rest_area:3,fuel:2.5,fast_food:2,cafe:1.6,restaurant:1.4,grocery:1.2,ev_charger:1,toilet:.4,parcel_locker:.3,truck_parking:3.2};
const asBrand=s=>s&&{name:s.name,colors:{primary:s.bg,onPrimary:s.fg},logo:{monogram:s.short}};
export const brandOf=p=>p.brandId?BRANDS[p.brandId]||asBrand(lockerOf(p.brandId)||evOf(p.brandId)):null;
/** Szacunek nadkładu: zjazd i powrót plus manewry; dokładny czas dolicza Mapbox dopiero na liście. */
export const detourGuess=off=>off<60?60:Math.round(off*2.8/11+75);
/**
 * Postoje przed autem, posortowane: mały nadkład i marka wygrywają.
 * route: {coords,cum,total,duration}, along w metrach.
 */
export function stopsAhead(pois,route,along,{corridor=1500,reach=60000,now=new Date()}={}){
  const out=[];
  for(const poi of pois){
    if(!WEIGHT[poi.category]||poi.category==='toilet')continue;
    const at=project(route.coords,route.cum,poi.position,along);
    const ahead=at.along-along;if(at.off>corridor||ahead<150||ahead>reach)continue;
    const detour=detourGuess(at.off),open=isOpen(poi,now);if(open===false)continue;
    out.push({poi,ahead,off:at.off,detour,eta:ahead/route.total*route.duration,score:(WEIGHT[poi.category]+(poi.brandId?1.5:0))*600/(detour+120)-ahead/30000});
  }
  // ta sama sieć po obu stronach drogi albo kilka punktów w jednej galerii: zostaje najlepszy
  out.sort((a,b)=>b.score-a.score);const kept=[];
  for(const s of out)if(!kept.some(k=>k.poi.category===s.poi.category&&(k.poi.brandId?k.poi.brandId===s.poi.brandId:k.poi.name===s.poi.name)&&Math.abs(k.ahead-s.ahead)<700))kept.push(s);
  return kept;
}
/** Zostawia punkty odległe o min pikseli; pochłonięte liczy w count. items: [{x,y,...}] od najważniejszego. */
export function declutter(items,min,max=Infinity){
  const out=[];
  for(const it of items){
    const near=out.find(o=>Math.hypot(o.x-it.x,o.y-it.y)<min);
    if(near)near.count++;else if(out.length<max)out.push({...it,count:1});
  }
  return out;
}
/** Marki wewnątrz galerii: punkty w promieniu, najpierw znane sieci. */
export function insideMall(mall,pois,r=170){
  const seen=new Set();
  return pois.filter(p=>p!==mall&&p.category!=='mall'&&p.category!=='toilet'&&p.category!=='ev_charger'&&distance(p.position,mall.position)<r)
    .sort((a,b)=>!!b.brandId-!!a.brandId).filter(p=>{const k=p.brandId||p.name;return !seen.has(k)&&seen.add(k)});
}
/** Duże miejsce, do którego się zbliżamy: {poi,d} albo null. */
export function approaching(pois,here,heading,route,along,within=350){
  let best=null;
  for(const poi of pois){
    if(poi.category!=='mall'&&poi.category!=='rest_area')continue;
    const d=distance(here,poi.position);if(d>within+150)continue;
    if(route){const at=project(route.coords,route.cum,poi.position,along);if(at.off>220||at.along<along+15)continue}
    else{const b=Math.atan2((poi.position[0]-here[0])*Math.cos(here[1]*Math.PI/180),poi.position[1]-here[1])*180/Math.PI;if(Math.abs(((b-heading)%360+540)%360-180)>70)continue}
    if(d<=within&&(!best||d<best.d))best={poi,d};
  }
  return best;
}

/* ---------- wygląd ---------- */
const ICON={
  fuel:'M6 20V5h8v15M5 20h10M8 8h4M14 11h2v6a1.5 1.5 0 0 0 3 0V9l-3-3',mall:'M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1',restaurant:'M8 4v16M5 4v5a3 3 0 0 0 6 0V4M16 20V4c-2 1-3 4-3 8h3',
  fast_food:'M5 11a7 5 0 0 1 14 0zM5 14h14M6 17h12a1 1 0 0 1 0 2H6a1 1 0 0 1 0-2',cafe:'M5 9h11v5a5 5 0 0 1-11 0zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 5v2M12 5v2',grocery:'M4 5h2l2 10h9l2-7H7M9 19h.01M16 19h.01',
  ev_charger:'M13 4 7 13h5l-1 7 6-9h-5z',rest_area:'M6 20V4h7a4 4 0 0 1 0 8H6',truck_parking:'M6 20V4h7a4 4 0 0 1 0 8H6',toilet:'M8 5h.01M8 8v12M16 5h.01M16 8v12'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
/* Logotypy: pliki assets/brands/<id>.svg, na które masz prawo, wpisane w assets/brands/index.json.
   Marka bez pliku dostaje monogram, galeria inicjały z nazwy, reszta ikonę kategorii. Nic nie jest pobierane na próbę. */
const LOGOS=new Set();
export async function loadLogos(getJson,base='./assets/brands'){try{for(const id of (await getJson(base+'/index.json',{timeout:5000})).logos||[])if(BRANDS[id])LOGOS.add(id)}catch(e){}}
export function mark(poi){
  const b=brandOf(poi),f=CATEGORY_FALLBACK[poi.category],mall=poi.category==='mall',text=b?b.logo.monogram:mall?initials(poi.name):'';
  if(b&&LOGOS.has(b.id))return `<i class="mark logo"><img src="./${esc(b.logo.svgPath)}" alt="${esc(b.name)}" onerror="this.parentNode.textContent='${esc(text)}'"></i>`;
  if(text)return `<i class="mark${mall?' mall':''}" style="background:${b?b.colors.primary:f.color};color:${mall?'#e2c17c':b.colors.onPrimary}">${esc(text)}</i>`;
  return `<i class="mark" style="background:${f.color};color:#fff"><svg viewBox="0 0 24 24"><path d="${ICON[poi.category]}"/></svg></i>`;
}
const fmt=m=>m>=1000?(m/1000).toFixed(1).replace('.',',')+' km':Math.max(10,Math.round(m/10)*10)+' m';
const mins=s=>Math.max(1,Math.round(s/60))+' min';
const NAME={fuel:'Stacja paliw',mall:'Galeria handlowa',restaurant:'Restauracja',fast_food:'Fast food',cafe:'Kawiarnia',grocery:'Sklep',ev_charger:'Ładowarka',rest_area:'MOP',truck_parking:'Parking dla ciężarówek',toilet:'Toaleta',parcel_locker:'Automat paczkowy'};

/* ---------- warstwa na mapie i lista ---------- */
export function initPlaces({map,store,getJson,getPos,getHeading,getElements,getRoute,getAlong,routed=()=>!!getRoute(),brands=()=>true,ownPoints=async()=>null,addStop,exact,is3d,quiet,driving,isTruck=()=>false,extra=()=>'',lockers=null,chargers=null}){
  const $=id=>document.getElementById(id);
  loadLogos(getJson);
  let radarAt=0,radarNow=[];
  let near=[],along=[],boxes=[],boxesAlong=[],volts=null,voltsAlong=[],picked=null,nearKey='',corrKey='',busy=false,retry=0,filter='all',selected=null,markers=new Map(),on=true,exactCache=new Map();
  try{on=localStorage.getItem('navBrands')!=='0'}catch(e){}
  const label=()=>{$('brands').setAttribute('role','switch');$('brands').setAttribute('aria-checked',on)};label();
  $('brands').onclick=()=>{on=!on;try{localStorage.setItem('navBrands',on?'1':'0')}catch(e){}label();draw()};
  const all=()=>{const m=new Map();for(const p of [...(volts?[...near,...along].filter(p=>p.category!=='ev_charger'):[...near,...along]),...(volts||[]),...voltsAlong,...boxes,...boxesAlong,...(picked?[picked]:[])])if(p.category!=='truck_parking'||isTruck())m.set(p.id,p);return [...m.values()]};
  // własne kafle, a publiczny Overpass wyłącznie w wersji testowej
  const ask=async(key,q,line,radius)=>{const own=await ownPoints(line,radius);return own?poisFromOsm(own):CONFIG.release?[]:askPublic(key,q)};
  const askPublic=(key,q)=>store.get(key,()=>getJson(CONFIG.services.overpass[0],{method:'POST',timeout:28000,headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)}),7*864e5).then(r=>poisFromOsm(r.data.elements||[]));
  async function load(){
    const here=getPos();if(!on||busy||!here||Date.now()<retry||document.hidden)return;
    busy=true;
    try{
      const g=[Math.round(here[0]/.02)*.02,Math.round(here[1]/.013)*.013],k=g.map(v=>v.toFixed(3)).join('/');
      if(k!==nearKey){near=await ask('poi3/'+k,poiQuery(g),[g],2500);nearKey=k;chargers?.ready().then(async on=>{if(on){volts=(await chargers.near(g,6000)).map(toCharger);if(!$('sheet').hidden)list()}}).catch(()=>{});lockers?.near(g,2500).then(r=>{boxes=r.map(toPoi);if(!$('sheet').hidden)list()}).catch(()=>{})}
      const route=getRoute();
      if(route){ // korytarz w odcinkach po 20 km, następny pobieramy zawczasu
        const part=Math.floor((getAlong()+4000)/20000),id=route.coords.length+':'+Math.round(route.total)+':'+part;
        if(id!==corrKey){
          const a=route.cum.findIndex(c=>c>=part*20000),b=route.cum.findIndex(c=>c>=(part+1.3)*20000),line=route.coords.slice(Math.max(0,a-1),b<0?undefined:b+1);
          if(line.length>1){const slim=thin(line,90);let h=0;for(const ch of slim.map(p=>p[0].toFixed(3)+p[1].toFixed(3)).join())h=(h*31+ch.charCodeAt(0))>>>0;along=await ask('poi3/trasa/'+h,corridorQuery(slim),slim,1500);chargers?.along(slim,1500).then(r=>{voltsAlong=r.map(toCharger);if(!$('sheet').hidden)list()}).catch(()=>{});lockers?.along(slim).then(r=>{boxesAlong=r.map(toPoi);if(!$('sheet').hidden)list()}).catch(()=>{})}
          corrKey=id;
        }
      }else{along=boxesAlong=[];voltsAlong=[];corrKey=''}
      if(!$('sheet').hidden)list();
    }catch(e){console.warn('[miejsca]',e);retry=Date.now()+30000}
    busy=false;draw();
  }
  const stops=()=>{const r=getRoute();return r?stopsAhead(all(),r,getAlong()):[]};

  /* karta miejsca */
  function show(poi){
    selected=poi.id;picked=poi.category==='parcel_locker'||poi.charger?poi:null;$('sheet').hidden=true;
    const here=getPos(),r=getRoute(),at=r?project(r.coords,r.cum,poi.position,getAlong()):null,s=at&&at.along>getAlong()&&at.off<3000?{ahead:at.along-getAlong(),eta:(at.along-getAlong())/r.total*r.duration,detour:detourGuess(at.off)}:null;
    const open=isOpen(poi,new Date()),shops=poi.category==='mall'?insideMall(poi,all()):[];
    $('poiBody').innerHTML=`<div class="place">${mark(poi)}<div><b>${esc(poi.name)}</b><small>${[poi.charger?poi.kindName:'',poi.category==='parcel_locker'||poi.charger&&(poi.by||poi.where)?[poi.by&&'przy: '+poi.by,poi.where].filter(Boolean).join(', ')||NAME[poi.category]:NAME[poi.category],poi.indoor?'w budynku':'',open===true?'otwarte':open===false?'zamknięte':'',poi.openingHours&&poi.openingHours.length<34?poi.openingHours:''].filter(Boolean).map(esc).join(' · ')}</small></div></div>
      <div class="facts"><span><b>${fmt(s?s.ahead:distance(here,poi.position))}</b>${s?'po trasie':'w linii prostej'}</span>${s?`<span><b>${mins(s.eta)}</b>dojazd</span><span><b id="extraMin">ok. +${mins(s.detour)}</b>nadkład</span>`:''}${poi.fuels?`<span><b>${poi.fuels.join(' ')}</b>paliwa</span>`:''}</div>
      ${shops.length?`<div class="inside">${shops.slice(0,10).map(p=>`<span>${mark(p)}${esc(brandOf(p)?.name||p.name)}</span>`).join('')}${shops.length>10?`<span>+${shops.length-10}</span>`:''}</div>`:''}
      ${poi.more?`<p class="more">${esc(poi.more)}</p>`:''}${extra(poi)?`<p class="more">${esc(extra(poi))}</p>`:''}<button class="main" data-add-stop>${routed()?'Dodaj przystanek':'Prowadź'}</button>`;
    $('poi').hidden=false;$('poiBody').querySelector('[data-add-stop]').onclick=()=>{close();addStop(poi.position.slice(),poi.name);draw()};
    if(s)precise(poi).then(v=>{const el=$('extraMin');if(v!==null&&el&&selected===poi.id)el.textContent='+'+mins(v)});
    draw();
  }
  const close=()=>{selected=null;$('poi').hidden=true};
  $('poiClose').onclick=()=>{close();draw()};
  // dokładny nadkład z Mapboxa: tylko dla pokazanych pozycji, pamiętany 5 minut
  async function precise(poi){
    const c=exactCache.get(poi.id);if(c&&Date.now()-c.t<3e5)return c.v;
    try{const v=await exact(poi.position);exactCache.set(poi.id,{v,t:Date.now()});return v}catch(e){return null}
  }
  /* lista „Po trasie” */
  function list(){
    const tabs=isTruck()?[FILTERS[0],TRUCK_FILTER,...FILTERS.slice(1,-1)]:FILTERS;if(!tabs.some(f=>f[0]===filter))filter='all';const cats=tabs.find(f=>f[0]===filter)[2],r=getRoute(),here=getPos();
    const rows=(r?stops():all().filter(p=>(WEIGHT[p.category]>=1||cats)&&isOpen(p,new Date())!==false).map(poi=>({poi,ahead:distance(here,poi.position)})).filter(x=>x.ahead<(x.poi.charger?6500:3000)).sort((a,b)=>a.ahead-b.ahead)).filter(s=>cats?cats.includes(s.poi.category)&&(filter!=='fast'||s.poi.fast):s.poi.category!=='parcel_locker').slice(0,12);
    $('sheet').innerHTML=`<header><b>${r?'Po trasie':'W pobliżu'}</b><button data-x aria-label="Zamknij">${icon('close')}</button></header><nav>${tabs.map(([id,n])=>`<button data-f="${id}" class="${id===filter?'on':''}">${n}</button>`).join('')}</nav>
      <div class="rows">${rows.map((s,i)=>`<button data-i="${i}">${mark(s.poi)}<div><b>${esc(s.poi.name)}</b><small>${s.poi.by||s.poi.where?esc(s.poi.by?'przy: '+s.poi.by:s.poi.where)+' · ':''}${fmt(s.ahead)}${s.eta?' · za '+mins(s.eta):''}</small></div>${s.detour?`<em data-d="${i}">ok. +${mins(s.detour)}</em>`:''}</button>`).join('')||`<p>${busy?'Szukam…':'Nic tu nie znalazłem. Spróbuj innego filtra.'}</p>`}</div>`;
    $('sheet').querySelector('[data-x]').onclick=()=>$('sheet').hidden=true;
    for(const b of $('sheet').querySelectorAll('[data-f]'))b.onclick=()=>{filter=b.dataset.f;list()};
    for(const b of $('sheet').querySelectorAll('[data-i]'))b.onclick=()=>show(rows[b.dataset.i].poi);
    if(r)(async()=>{for(const [i,s] of rows.slice(0,3).entries()){const v=await precise(s.poi),el=$('sheet').querySelector(`[data-d="${i}"]`);if(el&&v!==null&&rows[i]===s)el.textContent='+'+mins(v)}})();
  }
  $('stops').onclick=()=>{const open=$('sheet').hidden;close();$('sheet').hidden=!open;if(open){load();list()}};

  /* piny: w 3D najwyżej 2 przed autem, w 2D do 12, bez nakładania */
  function draw(){
    radarAt=0;const here=getPos(),r=getRoute(),d3=is3d(),next=new Map();let items=[];
    if(on&&here&&!quiet()){
      if(d3){
        const base=r?stopsAhead(all(),r,getAlong(),{corridor:130,reach:450}).filter(s=>s.poi.category!=='parcel_locker'&&!s.poi.charger&&(s.poi.brandId||s.poi.category==='mall'||s.poi.category==='rest_area')).map(s=>({poi:s.poi,d:s.ahead,eta:s.eta}))
          :all().filter(p=>p.brandId).map(poi=>({poi,d:distance(here,poi.position),box:poi.category==='parcel_locker'||!!poi.charger})).filter(x=>x.d<(x.box?140:260)&&x.d>25).sort((a,b)=>a.box-b.box||a.d-b.d);
        items=base.slice(0,6);
      }else{
        const zoom=map.getZoom();if(zoom>=12)items=all().map(poi=>({poi,d:distance(here,poi.position)})).filter(x=>x.d<(zoom>=16.5?900:3000)&&x.poi.category!=='parcel_locker'&&!x.poi.charger&&(x.poi.brandId||zoom>=16.5)).sort((a,b)=>(WEIGHT[b.poi.category]||0)-(WEIGHT[a.poi.category]||0)||a.d-b.d);
      }
      const sel=selected&&all().find(p=>p.id===selected);if(sel)items=[{poi:sel,d:distance(here,sel.position)},...items.filter(x=>x.poi!==sel)];
    }
    const w=innerWidth,h=innerHeight;
    const placed=declutter(items.map(x=>{const at=CONFIG.strictRealData?x.poi.position:offRoadLngLat(x.poi.position,getElements()),p=map.project?.(at)||{x:0,y:0};return {...x,at,x:p.x,y:p.y}}).filter(p=>p.x>(d3?80:10)&&p.x<w-(d3?80:10)&&p.y>(d3?60:20)&&p.y<h-120),d3?130:54,d3?2:12);
    for(const p of placed){
      const id=p.poi.id;let m=markers.get(id);
      if(!m){
        const el=document.createElement('button');el.className='spot';el.setAttribute('aria-label',p.poi.name);el.onclick=e=>{e.stopPropagation();show(p.poi)};
        m=new mapboxgl.Marker({element:el,anchor:'bottom'}).setLngLat(p.at).addTo(map);m.el=el;
      }
      markers.delete(id);next.set(id,m);
      const html=mark(p.poi)+(d3||p.poi.id===selected?`<span><b>${esc((brandOf(p.poi)?.name||p.poi.name).slice(0,20))}</b>${fmt(p.d)}${p.eta?' · '+mins(p.eta):''}</span>`:'')+(p.count>1&&!d3?`<u>+${p.count-1}</u>`:'');
      if(m.el.dataset.h!==html){m.el.dataset.h=html;m.el.innerHTML=html}
    }
    for(const m of markers.values())m.remove();markers=next;
  }
  /* zbliżanie się do galerii albo MOP-u */
  function badge(){
    const here=getPos(),b=on&&here&&!quiet()&&is3d()?approaching(all(),here,getHeading(),getRoute(),getAlong()):null,el=$('near');
    if(!b){el.hidden=true;return}
    const html=`${mark(b.poi)}<span><b>${esc(b.poi.name)}</b>${fmt(b.d)}</span>`;if(el.dataset.h!==html){el.dataset.h=html;el.innerHTML=html;el.onclick=()=>show(b.poi)}el.hidden=false;
  }
  setInterval(()=>{load();if(!document.hidden)draw()},1500);setInterval(badge,700);
  const radarList=(n=7,r=900)=>{
    if(!on||quiet()||!brands())return [];const here=getPos();
    return all().filter(p=>p.category!=='parcel_locker'&&!p.charger&&p.brandId||p.category==='mall'||p.category==='rest_area').map(poi=>({poi,d:distance(here,poi.position)})).filter(x=>x.d<r).sort((a,b)=>(a.d-(WEIGHT[a.poi.category]||0)*90)-(b.d-(WEIGHT[b.poi.category]||0)*90)).slice(0,n*2)
      .map(({poi})=>{const b=brandOf(poi),f=CATEGORY_FALLBACK[poi.category];return {p:poi.position,bg:b?b.colors.primary:f.color,fg:b?b.colors.onPrimary:'#fff',text:b?b.logo.monogram:initials(poi.name)||'•'}});
  };
  // radar pyta kilka razy na sekundę, a lista zmienia się wolno
  const radar=(n,r)=>{if(Date.now()-radarAt>1000){radarAt=Date.now();radarNow=radarList(n,r)}return radarNow};
  const openList=f=>{filter=f||'all';close();$('sheet').hidden=false;load();list()};
  return {close,radar,openList,refresh:draw,show,all,search:text=>matchBrand(text)};
}
