// Wyszukiwarka: nazwy sklepów, galerii i firm (Photon na danych OSM), adresy (Mapbox) i miejsca już wczytane w okolicy.
// Czysta logika; sieć jest wstrzykiwana, więc całość da się przetestować.
import {normalize,matchBrand} from './lib/brands/registry.js';
import {distance} from './lib/geo.js';
import {CONFIG} from './config.js?v=153';
import {chargerQuery,chargerResult} from './ladowarki.js?v=153';
import {lockerQuery,resultOf} from './paczkomaty.js?v=153';
const PHOTON=CONFIG.services.photon,PL=[14.07,49,24.2,54.9];
const SKIP=/^(w|we|na|przy|ul|ulica|ulicy|al|aleja|do|sklep|galeria|centrum|handlowe|ch|pl|polska|sp|z|o|oo|zoo|sa|spolka|ograniczona|odpowiedzialnoscia|firma)$/;
const KIND={mall:'Galeria handlowa',supermarket:'Supermarket',convenience:'Sklep',department_store:'Dom handlowy',retail:'Handel',fuel:'Stacja paliw',cafe:'Kawiarnia',restaurant:'Restauracja',fast_food:'Fast food',pharmacy:'Apteka',chemist:'Drogeria',
  doityourself:'Market budowlany',hardware:'Market budowlany',furniture:'Meble',electronics:'Elektronika',clothes:'Odzież',shoes:'Obuwie',sports:'Sklep sportowy',bakery:'Piekarnia',butcher:'Sklep mięsny',car_repair:'Warsztat',car:'Salon samochodowy',car_wash:'Myjnia',
  hospital:'Szpital',clinic:'Przychodnia',doctors:'Lekarz',dentist:'Dentysta',school:'Szkoła',university:'Uczelnia',bank:'Bank',cinema:'Kino',theatre:'Teatr',hotel:'Hotel',parking:'Parking',place_of_worship:'Kościół',stadium:'Stadion',sports_centre:'Obiekt sportowy',
  fitness_centre:'Siłownia',park:'Park',museum:'Muzeum',attraction:'Atrakcja',post_office:'Poczta',police:'Policja',townhall:'Urząd',bus_stop:'Przystanek',station:'Stacja kolejowa',city:'Miasto',town:'Miasto',village:'Wieś'};
const CATEGORY={mall:'mall',department_store:'mall',supermarket:'grocery',convenience:'grocery',fuel:'fuel',cafe:'cafe',restaurant:'restaurant',fast_food:'fast_food'};
const MINOR=/^(bus_stop|platform|stop_position|parking|parking_entrance|atm|bicycle_parking|vending_machine|charging_station|post_box|parcel_locker|bus_station)$/;

export const words=q=>{const all=normalize(q).split(' ').filter(Boolean),kept=all.filter(w=>!SKIP.test(w));return kept.length?kept:all};
/** Początek słowa wystarcza, a dłuższe słowa mogą być odmienione: „Gliwicach” pasuje do „Gliwice”. */
const hits=(word,text)=>text.split(' ').some(t=>t.startsWith(word)||(/^[a-z]{3,}(ach|iu|cu|zu|wie|cie|nie|im|ym|ej)$/.test(word)&&t.length>4&&t.startsWith(word.slice(0,Math.max(5,word.length-4)))));
/** Zgodność z tym, co wpisano, waży najwięcej; odległość rozstrzyga między sklepami tej samej sieci. */
export function score(item,q,pos){
  const w=words(q),name=normalize(item.name),text=name+' '+normalize(item.where||''),share=w.filter(x=>hits(x,text)).length/(w.length||1);
  const km=distance(pos,item.ll)/1000;
  return {share,named:w.some(x=>hits(x,name)),value:share*100+(hits(w[0]||'',name)?30:0)+(name===normalize(q)?15:0)+(item.poi?12:0)+(item.own?25:0)-(item.firm?3:0)-(item.minor?35:0)-Math.min(55,9*Math.log2(1+km))};
}
export function rank(items,q,pos,limit=10){
  const list=items.map(item=>({item,...score(item,q,pos)})).sort((a,b)=>b.value-a.value),best=Math.max(0,...list.map(x=>x.share)),out=[];
  for(const x of list){
    if(best>=1&&x.share<=.5||best>0&&!x.share)continue; // przypadkowe trafienia chowamy, gdy są prawdziwe
    const n=normalize(x.item.name),near=x.item.poi?200:60;
    if(out.some(o=>normalize(o.name)===n&&(o.kind===x.item.kind||o.firm||x.item.firm)&&distance(o.ll,x.item.ll)<near)||out.some(o=>o.ll+''===x.item.ll+''&&normalize(o.name)===n))continue;
    out.push({...x.item,full:x.share===1&&x.named});if(out.length>=limit)break;
  }
  return out;
}
export function fromPhoton(j){
  const out=[];
  for(const f of j?.features||[]){
    const p=f.properties||{},v=p.osm_value;if(p.countrycode&&p.countrycode!=='PL'||!f.geometry?.coordinates)continue;
    const street=[p.street,p.housenumber].filter(Boolean).join(' '),name=p.name||street;if(!name)continue;
    const poi=!!p.name&&!/^(highway|place|boundary|waterway|natural)$/.test(p.osm_key||''),town=p.city||p.town||p.village||(p.type==='city'?'':p.county)||'';
    out.push({name,ll:f.geometry.coordinates.slice(0,2),where:[...new Set([p.name?street:'',p.district&&p.district!==town?p.district:'',town])].filter(Boolean).join(', '),kind:KIND[v]||(p.osm_key==='shop'?'Sklep':''),category:p.osm_key==='highway'?null:CATEGORY[v]||null,poi,minor:MINOR.test(v)});
  }
  return out;
}
export const fromGeocode=j=>(j?.features||[]).map(f=>({name:f.properties.name||f.properties.full_address,ll:f.geometry.coordinates,where:(f.properties.place_formatted||'').replace(/, Polska$/,''),kind:'',category:null,poi:false,type:f.properties.feature_type}));
export const fromSearchBox=j=>(j?.features||[]).map(f=>({name:f.properties.name,ll:f.geometry.coordinates,where:(f.properties.full_address||f.properties.place_formatted||'').replace(/, Polska$/,''),kind:'',category:null,poi:f.properties.feature_type==='poi'}));
/** „auchan rybnicka” → sklep „auchan”, okolica „rybnicka”. Znane marki z kilku słów zostają w całości. */
export function split(q){
  const w=words(q);if(w.length<2)return null;
  let n=1;for(let i=w.length-1;i>1;i--)if(matchBrand(w.slice(0,i).join(' '))&&!matchBrand(w.slice(0,i-1).join(' '))){n=i;break}
  return {what:w.slice(0,n).join(' '),near:w.slice(n).join(' ')};
}
export function createSearch({getJson,mapbox,local=()=>[],firms=async()=>[],own=()=>[],lockers=null,chargers=null}){
  const memory=new Map();
  async function photon(q,at){
    const url=`${PHOTON}?q=${encodeURIComponent(q)}&lat=${at[1].toFixed(3)}&lon=${at[0].toFixed(3)}&limit=20&bbox=${PL}`;
    if(!memory.has(url)){if(memory.size>60)memory.clear();memory.set(url,fromPhoton(await getJson(url,{timeout:4000})))}
    return memory.get(url);
  }
  const geocode=async(q,at)=>fromGeocode(await mapbox(`https://api.mapbox.com/search/geocode/v6/forward?q=${encodeURIComponent(q)}&language=pl&country=pl&autocomplete=true&limit=8&proximity=${at.join(',')}`));
  /** final: użytkownik nacisnął SZUKAJ, wtedy wolno sięgnąć po płatne za zapytanie wyszukiwanie firm z Mapboxa. */
  return async(q,pos,{final=false,wanted=()=>true}={})=>{
    const volt=chargers&&chargerQuery(q),ask=volt||lockers&&lockerQuery(q);let boxes=[];
    if(ask){try{boxes=(await (volt?chargers:lockers).find(ask,pos,geocode)).map(volt?chargerResult:resultOf)}catch(e){}if(ask.sure&&boxes.length||!wanted())return boxes}
    const other=await places(q,pos,{final,wanted}).catch(e=>{if(boxes.length)return [];throw e});return boxes.length?[...boxes.slice(0,6),...other.filter(x=>!x.minor)].slice(0,12):other;
  };
  async function places(q,pos,{final,wanted}){
    const r=await Promise.allSettled([photon(q,pos),geocode(q,pos),firms(q,pos,{fuzzy:final})]);
    let items=[...own().map(p=>({name:p.name,ll:p.ll,where:'',kind:'Dodane przez Ciebie',category:null,poi:true,own:true})),...local().map(p=>({name:p.name,ll:p.position,where:'',kind:p.category==='mall'?'Galeria handlowa':'',category:p.category,brandId:p.brandId,poi:true,near:true})).filter(p=>score(p,q,pos).share===1),...r.flatMap(x=>x.status==='fulfilled'?x.value:[])];
    let list=rank(items,q,pos);const guess=items.filter(x=>x.guess);if(guess.length&&!list.some(x=>x.full))list=[...list.filter(x=>!x.guess),...guess].slice(0,10);const found=()=>list.some(x=>x.full&&!x.minor&&(x.poi||/\d/.test(q)));
    const part=split(q);
    if(!found()&&part&&wanted()){ // sklep bez ulicy w danych: najpierw znajdź okolicę, potem sklep w pobliżu
      try{
        const spot=(await geocode(part.near,pos)).find(s=>score(s,part.near,pos).share===1);
        if(spot){
          const reach=/^(street|address|secondary_address|block)$/.test(spot.type)?5000:15000;
          const got=(await photon(part.what,spot.ll)).filter(x=>x.poi&&!x.minor&&score(x,part.what,pos).share===1&&distance(x.ll,spot.ll)<reach).sort((a,b)=>distance(a.ll,spot.ll)-distance(b.ll,spot.ll)).slice(0,4);
          if(got.length){const same=x=>got.some(g=>g.ll+''===x.ll+'');list=[...got.map(x=>({...x,full:true})),...list.filter(x=>!same(x))].slice(0,10)}
        }
      }catch(e){}
    }
    if(!found()&&final&&wanted())try{items=[...items,...fromSearchBox(await mapbox(`https://api.mapbox.com/search/searchbox/v1/forward?q=${encodeURIComponent(q)}&language=pl&country=pl&limit=8&types=poi&proximity=${pos.join(',')}`))];const kept=list.filter(x=>x.full);list=[...kept,...rank(items,q,pos).filter(x=>!kept.some(k=>k.ll+''===x.ll+''))].slice(0,10)}catch(e){}
    if(!list.length&&r.every(x=>x.status==='rejected'))throw r[1].reason;
    return list;
  }
}
