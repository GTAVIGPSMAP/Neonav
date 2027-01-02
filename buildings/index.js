// Wybór źródła budynków. Wołane raz na nową okolicę, nigdy z pętli rysowania ani z odczytu GPS.
import {geoportalProvider} from './providers/geoportal.js?v=152';
import {overtureProvider} from './providers/overture.js?v=152';
import {osmProvider} from './providers/osm.js?v=152';
import {mapboxProvider} from './providers/mapbox.js?v=152';
import {mergeBuildings} from './merge.js?v=152';
export const SOURCES=['geoportal','overture','osm','mapbox'];
export const sourceFromUrl=search=>{const v=new URLSearchParams(search).get('bsrc');return SOURCES.includes(v)?v:'auto'};
const late=(p,ms)=>{let t;return Promise.race([p,new Promise((_,no)=>{t=setTimeout(()=>no(Error('za długo')),ms)})]).finally(()=>clearTimeout(t))};
/** mode: auto = Geoportal + OSM → OSM + Overture → Overture → Mapbox; nazwa źródła = tylko ono, do porównań. */
export function createBuildings({mode='auto',base,overture,cache,budget=9000,providers}){
  const P=providers||{geoportal:geoportalProvider({base,cache}),overture:overtureProvider({cache,config:overture}),osm:osmProvider(),mapbox:mapboxProvider()};
  const state={mode,used:'—',count:0,measured:0,tall:0,ms:0,note:''};
  async function load(origin,ctx){
    const start=Date.now(),errors=[],none={buildings:[],covered:false,partial:false,note:''};
    const ask=async(id,ms=budget)=>{try{return P[id]?await late(P[id].load(origin,ctx),ms):none}catch(e){errors.push(id+': '+e.message);return none}};
    let used=mode,r;
    if(mode!=='auto')r=await ask(mode);
    else{
      const [gp,osm]=await Promise.all([ask('geoportal'),ask('osm')]);
      if(gp.partial&&(gp.covered||osm.partial)){r={...gp,buildings:mergeBuildings(gp.buildings,osm.buildings),covered:true};used=osm.partial?'geoportal+osm':'geoportal'}
      else{
        const ov=await ask('overture',osm.partial?Math.min(budget,6000):budget); // OSM już jest, więc nie czekamy długo
        if(osm.partial&&ov.partial){r={...osm,buildings:mergeBuildings(osm.buildings,ov.buildings),note:ov.note};used='osm+overture'}
        else if(osm.partial){r=osm;used='osm'}
        else if(ov.partial){r=ov;used='overture'}
        else{r=await ask('mapbox');used='mapbox'}
      }
    }
    Object.assign(state,{used,count:r.buildings.length,measured:r.buildings.filter(b=>b.measured).length,tall:r.buildings.filter(b=>b.h>0||b.levels>0).length,ms:Date.now()-start,note:[r.note,...errors].filter(Boolean).join('; ')});
    return {buildings:r.buildings,complete:used!=='mapbox'&&(r.covered||r.partial),used};
  }
  /** Kafle budynków do pamięci, zanim będą znane ulice. */
  const warm=origin=>{if(mode==='auto'||mode==='geoportal')P.geoportal?.warm?.(origin).catch(()=>{})};
  return {load,warm,state,describe:()=>`budynki ${state.mode}→${state.used}: ${state.count}, ze znaną wysokością ${state.tall} (lidar ${state.measured}), ${state.ms} ms ${state.note}`};
}
