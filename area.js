// Dane jednej okolicy: ulice i miejsca z OSM + gotowa lista budynków, przycięte do tego, co miasto naprawdę rysuje.
// Czyste funkcje: działają w wątku roboczym (area-worker.js), a gdy go nie ma, na głównym wątku.
import {createCache} from './buildings/cache.js?v=152';
import {createBuildings,sourceFromUrl} from './buildings/index.js?v=152';
import {getJson} from './buildings/net.js?v=152';
import {roofColours,roofKey} from './roofcolor.js?v=152';
import {createRealTrees} from './realtrees.js?v=152';
import {createRooftops} from './rooftops.js?v=152';
import {createWidths} from './widths.js?v=152';
import {createDetails} from './details.js?v=152';
import {trackPoints} from './tory.js?v=152';
import {createLockers} from './paczkomaty.js?v=152';
import {createRegions,createPacks,packDb,crop as cropMap} from './regions.js?v=152';
import {CONFIG} from './config.js?v=152';
export const NEAR=620,FAR=1000,TALL=14,SKETCH=270;
/** Blisko wszystko, dalej tylko wysokie sylwetki. Jeden kafel Overture ma kilka tysięcy budynków, a rysujemy kilkaset. */
export function crop(buildings,[lon,lat]){
  const kx=Math.cos(lat*Math.PI/180)*111320,near=[],far=[];
  for(const b of buildings){
    let x=0,y=0;const n=b.ring.length;for(const p of b.ring){x+=p[0];y+=p[1]}
    const d=Math.hypot((x/n-lon)*kx,(y/n-lat)*110574);
    if(d<NEAR)near.push(b);else if(d<FAR&&(b.h||b.levels*3)>=TALL)far.push(b);
  }
  return {near,far};
}
/** Zwykłe budynki są już na liście; z OSM zostaje to, co ma własną rolę (sklep, kościół, szkoła...). */
const PLAIN=/^(building|addr|roof|source|height|ref|name|note|start_date|wall)(:|_|$)/;
export const slimElements=els=>els.filter(e=>!e.tags?.building||/^(church|chapel|hospital|roof)$/.test(e.tags.building)||Object.keys(e.tags).some(k=>!PLAIN.test(k)));
export function createAreaLoader({search='',cache=createCache({maxBytes:CONFIG.buildings.cacheMB*1e6}),fetchText=getJson,providers,overpass=!CONFIG.release,regions=createRegions({edge:overpass,base:CONFIG.services.regions,cache,packs:globalThis.indexedDB?createPacks({base:CONFIG.services.regions,db:packDb(),fetchJson:getJson}):null,fetchJson:getJson}),rooftops,trees,widths,details,tracks,lockers,chargers,stops=!!globalThis.location,fetchJson1=getJson,photo=CONFIG.ground.orto&&typeof createImageBitmap==='function'?(o,list)=>roofColours(o,list,{url:CONFIG.ground.orto}):null}={}){
  const buildings=createBuildings({mode:sourceFromUrl(search),base:CONFIG.buildings.base,overture:CONFIG.buildings.overture,cache,providers});
  const tops=rooftops===undefined?createRooftops({base:CONFIG.buildings.roofs&&new URL(CONFIG.buildings.roofs,import.meta.url).href,version:CONFIG.buildings.roofsVersion,cache,fetchJson:getJson}):rooftops;
  const wood=trees===undefined?createRealTrees({base:CONFIG.buildings.trees&&new URL(CONFIG.buildings.trees,import.meta.url).href,version:CONFIG.buildings.treesVersion,cache,fetchJson:getJson}):trees;
  const wide=widths===undefined?createWidths({base:CONFIG.services.widths&&new URL(CONFIG.services.widths,import.meta.url).href,version:CONFIG.services.widthsVersion,cache,fetchJson:getJson}):widths;
  const small=details===undefined?createDetails({base:CONFIG.services.details&&new URL(CONFIG.services.details,import.meta.url).href,version:CONFIG.services.detailsVersion,cache,fetchJson:getJson}):details;
  const iron=tracks===undefined?createDetails({base:CONFIG.services.tracks&&new URL(CONFIG.services.tracks,import.meta.url).href,version:CONFIG.services.tracksVersion,cache,fetchJson:getJson,name:'tory',at:trackPoints}):tracks; // tory i słupy trakcyjne
  const boxes=lockers===undefined?createLockers({base:CONFIG.services.lockers&&new URL(CONFIG.services.lockers,import.meta.url).href,getJson,cache}):lockers; // automaty paczkowe
  const volts=chargers===undefined?createLockers({base:CONFIG.services.chargers&&new URL(CONFIG.services.chargers,import.meta.url).href,getJson,cache,key:'prad2'}):chargers; // ładowarki
  // przystanki GZM (zadaszenie z rozkładu) i przystanki z zatoką rozpoznane na ortofotomapie
  const lists=new Map(),near2=async(file,o,r=620)=>{if(!lists.has(file))lists.set(file,fetchJson1(new URL('./dane/'+file+'?v=152',import.meta.url).href).catch(()=>{setTimeout(()=>lists.delete(file),6e4);return []}));const k=Math.cos(o[1]*Math.PI/180)*111320;return (await lists.get(file)).filter(q=>Math.hypot((q[0]-o[0])*k,(q[1]-o[1])*110574)<r)};
  const within=(p,ms,v)=>Promise.race([p.catch(()=>v),new Promise(f=>setTimeout(()=>f(v),ms))]);
  /** Szkic: ulice i domy tuż przy aucie, bez czekania na dachy, drzewa i drobiazgi. null, gdy nie mamy tu własnych danych. */
  async function sketch(origin){
    buildings.warm(origin);if(tops)tops(origin,[]).catch(()=>{});
    const own=await regions?.area(origin).catch(()=>null);if(!own?.length)return null;
    const wideN=wide?await within(wide(origin,own),700,0):0,r=await buildings.load(origin,{elements:own,radius:600}),kx=Math.cos(origin[1]*Math.PI/180)*111320;
    const near=r.buildings.filter(b=>{let x=0,y=0;for(const p of b.ring){x+=p[0];y+=p[1]}const n=b.ring.length;return Math.hypot((x/n-origin[0])*kx,(y/n-origin[1])*110574)<SKETCH});
    if(tops)await within(tops(origin,near),600,0); // prawdziwy dach, jeśli już jest: inaczej zmieniłby kształt przy podmianie
    return {elements:near.length?slimElements(cropMap(own,origin,SKETCH+60)):cropMap(own,origin,SKETCH+60),prepared:{halts:[],bays:[],details:[],tracks:[],trees:[],buildings:near,far:[],complete:r.complete,used:r.used},state:{widths:wideN}};
  }
  return async({origin,query,server=0,only=false,roofs=true,quick=false,draft=false})=>{
    if(draft)return sketch(origin); // quick: szybka jazda, droga musi być na czas, a dodatki tylko z pamięci
    const t0=Date.now(),times={},clock=(k,p)=>{Promise.resolve(p).then(()=>{times[k]=Date.now()-t0},()=>{times[k]=-1});return p};
    // dodatki nie zależą od ulic, więc pobierają się od razu, równolegle z nimi
    const extra=(job,ms,v)=>job?within(job(),ms,v):v;
    const woodJob=clock('drzewa',extra(wood&&(()=>wood(origin)),quick?900:4000,null)),smallJob=clock('detale',extra(small&&(()=>small(origin)),quick?700:3000,[])),boxJob=extra(boxes&&(()=>boxes.near(origin,420)),quick?700:3000,null),voltJob=extra(volts&&(()=>volts.near(origin,400)),quick?700:3000,null),calmJob=regions?.points?extra(()=>regions.points([origin],NEAR).then(l=>(l||[]).filter(e=>e.type==='node'&&e.tags?.traffic_calming&&Math.hypot((e.lon-origin[0])*Math.cos(origin[1]*Math.PI/180)*111320,(e.lat-origin[1])*110574)<NEAR)),quick?700:3000,[]):[],ironJob=clock('tory',extra(iron&&(()=>iron(origin,600)),quick?700:3000,[]));
    buildings.warm(origin);if(tops&&roofs)tops(origin,[]).catch(()=>{});
    // kolejność: własne kafle (także z paczki bez internetu), a publiczny Overpass wyłącznie w wersji testowej
    let own=null;try{own=await clock('ulice',regions?.area(origin))}catch(e){if(!overpass)throw e}
    let missing='';const old=k=>cache.get(`${k}/${origin[0].toFixed(3)}/${origin[1].toFixed(3)}`,async()=>{throw Error('brak')},1);
    const {data,from}=own?{data:null,from:'własne kafle'}:!overpass?{data:'{"elements":[]}',from:'poza obszarem'}:await cache.get(`osm7/${origin[0].toFixed(3)}/${origin[1].toFixed(3)}`,async()=>{
      const list=CONFIG.services.overpass;let last;
      for(let i=0;i<list.length;i++)try{ // gdy pierwszy serwer nie odpowiada, od razu pytamy drugi
        const text=await fetchText(list[(server+i)%list.length],{method:'POST',timeout:i?25000:18000,text:true,headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(query)});
        const j=JSON.parse(text);
        if(j.remark&&!j.elements?.length)throw Error(j.remark); // Overpass zgłasza przeciążenie z kodem 200
        return text;
      }catch(e){last=e}
      throw last;
    },CONFIG.buildings.osmDays*864e5).catch(async e=>{ // awaria nie zabiera całego miasta: starsza kopia, a bez niej same budynki
      if(only)throw e;missing='Overpass: '+e.message;
      try{return {data:(await old('osm6')).data,from:'cache (starsza wersja)'}}catch(x){return {data:'{"elements":[]}',from:'niedostępny'}}
    });
    const elements=own||JSON.parse(data).elements||[];
    // szerokość jezdni musi być przed rysowaniem; gdy kafel się spóźnia, zostaje szerokość typowa dla rodzaju drogi
    const [wideN,r]=await Promise.all([wide?clock('szerokości',within(wide(origin,elements),quick?900:2500,0)):0,clock('budynki',buildings.load(origin,{elements,radius:600}))]),{near,far}=crop(r.buildings,origin);
    if(missing&&!elements.length&&!near.length)throw Error(missing);
    // kolory dachów z ortofotomapy; zdjęcie nie może opóźnić miasta, więc najwyżej chwilę czekamy, a wynik i tak trafia do cache
    let note='brak',late=false,real=0;
    const shapes=tops&&roofs?clock('dachy',within(tops(origin,near),quick?900:4000,0)):0; // kształty dachów z modeli GUGiK
    if(photo&&roofs&&near.length){
      const job=cache.get(`dach1/${origin[0].toFixed(3)}/${origin[1].toFixed(3)}`,()=>photo(origin,near),90*864e5).then(x=>{for(const b of near)b.roof=x.data[roofKey(b)]||null;note=near.filter(b=>b.roof).length+''},e=>{note=e.message});
      clock('kolory dachów',job);late=await Promise.race([job.then(()=>false),new Promise(f=>setTimeout(()=>f(true),quick?250:only?2500:1200))]);if(late)note='doczytuję';
    }
    real=await shapes;
    if(only)return {fresh:from==='sieć'}; // samo zapełnienie cache
    return {elements:near.length?slimElements(elements):elements,prepared:{halts:stops?await near2('przystanki-gzm.json',origin):[],bays:stops?await near2('zatoczki.json',origin):[],details:await smallJob,tracks:await ironJob,lockers:await boxJob,chargers:await voltJob,calm:await calmJob,trees:await woodJob,buildings:near,far,complete:r.complete,used:r.used},state:{...buildings.state,times,roadsMissing:missing,count:near.length,osmFrom:from,roofs:note,late,real,widths:wideN,tall:near.filter(b=>b.h>0||b.levels>0).length,measured:near.filter(b=>b.measured).length}};
  };
}
