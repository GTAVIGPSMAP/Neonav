// Budynki przygotowane wcześniej z danych GUGiK (scripts/budynki.py). Przeglądarka nigdy nie pyta Geoportalu.
import {decodeTile,tilesAround} from '../tiles.js?v=151';
import {getJson} from '../net.js?v=151';
const DAY=864e5;
export function geoportalProvider({base,cache,fetchJson=getJson}){
  // spis kafli: {v:1, wersja:'2026-12', kafle:{'17950':[10980,10981]}}; brak kafla = brak danych, bez zapytania
  // nowe:{wersja,kafle}: nowsze dane dla części kafli (scripts/nakladka.py)
  const manifest=()=>cache.get('gp/spis58/'+base.split('/').pop(),async()=>{
    try{return await fetchJson(base+'/manifest.json',{timeout:6000})}
    catch(e){if(e.status===404)return {v:1,wersja:'brak',kafle:{}};throw e}
  },DAY/8).then(r=>r.data);
  const collect=async(origin,radius)=>{const m=await manifest(),want=tilesAround(origin,radius),have=want.filter(([x,y])=>m.kafle[x]?.includes(y));
    return {want,got:await Promise.allSettled(have.map(([x,y])=>{const v=m.nowe?.kafle[x]?.includes(y)?m.nowe.wersja:m.wersja;return cache.get(`gp/${v}/${x}/${y}`,()=>fetchJson(`${base}/${v}/${x}/${y}.json`,{timeout:8000}),90*DAY)}))}};
  return {id:'geoportal',warm:(origin,radius=600)=>collect(origin,radius),async load(origin,{radius=600}={}){
    const {want,got}=await collect(origin,radius);
    const ok=got.filter(r=>r.status==='fulfilled').map(r=>r.value),seen=new Set(),buildings=[];
    for(const r of ok)for(const b of decodeTile(r.data))if(!seen.has(b.id)){seen.add(b.id);buildings.push(b)}
    // dziura w danych byłaby widoczna jako puste pole, więc pokrycie liczymy tylko z pobranych kafli
    return {buildings,covered:want.length>0&&ok.length===want.length,partial:ok.length>0,note:`kafle ${ok.length}/${want.length}, z cache ${ok.filter(r=>r.from!=='sieć').length}`};
  }};
}
