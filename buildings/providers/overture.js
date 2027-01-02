// Overture Maps: jeden publiczny plik na cały świat, czytany fragmentami. Bez klucza i bez własnego serwera.
import {tilesAround,cornerOf} from '../tiles.js?v=151';
import {getJson} from '../net.js?v=151';
import {tileId,parseHeader,parseDirectory,findEntry,unpack,fetchRange} from '../pmtiles.js?v=151';
import {decodePolygons} from '../mvt.js?v=151';
const DAY=864e5,num=v=>{const n=parseFloat(v);return n>0?n:0};
const SUBTYPE={commercial:'retail',industrial:'industrial',education:'school',medical:'hospital',outbuilding:'shed'};
export function toBuilding(f,ring,i){
  const p=f.props,tags={};
  if(p.facade_color)tags['building:colour']=p.facade_color;
  if(p.facade_material)tags['building:material']=p.facade_material;
  if(p.roof_color)tags['roof:colour']=p.roof_color;
  if(p.roof_shape)tags['roof:shape']=p.roof_shape;
  return {id:(p.id||p['@id']||'')+(i?'/'+i:''),ring,h:num(p.height),levels:num(p.num_floors),kind:p.class||SUBTYPE[p.subtype]||'',measured:false,tags,src:'overture'};
}
const span=r=>{const x=r.map(p=>p[0]),y=r.map(p=>p[1]);return (Math.max(...x)-Math.min(...x))*(Math.max(...y)-Math.min(...y))};
export function overtureProvider({cache,config,range=fetchRange,json=getJson}){
  const url=v=>config.url.replace('{wersja}',v);
  // nagłówek i spis główny mieszczą się w pierwszych 16 kB; wersję trzymamy 14 dni
  const open=()=>cache.get('ov/plik',async()=>{
    const latest=await json(config.catalog,{timeout:4000}).then(j=>j.latest,()=>null);
    let last;
    for(const v of new Set([latest,config.version])){
      if(!v)continue;
      try{
        const buf=await range(url(v),0,16384),h=parseHeader(buf);
        if(h.type!==1)throw Error('to nie są kafle wektorowe');
        return {v,h,root:parseDirectory(await unpack(buf.slice(h.rootAt,h.rootAt+h.rootLen),h.pack))};
      }catch(e){last=e}
    }
    throw last;
  },14*DAY).then(r=>r.data);
  async function tile(file,z,x,y){
    const {v,h}=file,id=tileId(z,x,y);let dir=file.root,e;
    for(let depth=0;depth<4;depth++){
      e=findEntry(dir,id);
      if(!e)return []; // pusty kafel, np. las albo woda
      if(!e.leaf)break;
      const {at,len}=e;
      dir=(await cache.get(`ov/${v}/spis/${at}`,async()=>parseDirectory(await unpack(await range(url(v),h.leafAt+at,len),h.pack)),14*DAY)).data;
    }
    const buf=await unpack(await range(url(v),h.dataAt+e.at,e.len),h.tilePack);
    const [w,n]=cornerOf(x,y,z),[ea]=cornerOf(x+1,y,z),south=Y=>cornerOf(x,y+Y,z)[1],out=[];
    for(const f of decodePolygons(buf,name=>/^buildings?$/.test(name))){
      if(f.props.is_underground===true||f.props.is_underground==='true')continue;
      f.rings.forEach((r,i)=>{const ring=r.map(([X,Y])=>[+(w+(ea-w)*X).toFixed(6),+(Y?south(Y):n).toFixed(6)]);ring.push(ring[0]);out.push(toBuilding(f,ring,i))});
    }
    return out;
  }
  return {id:'overture',async load(origin,{radius=600}={}){
    const file=await open(),z=Math.min(14,file.h.maxZoom),want=tilesAround(origin,radius,z);
    const got=await Promise.allSettled(want.map(([x,y])=>cache.get(`ov/${z}/${x}/${y}`,()=>tile(file,z,x,y),30*DAY)));
    const ok=got.filter(r=>r.status==='fulfilled').map(r=>r.value),by=new Map();
    // budynek na granicy kafli przychodzi dwa razy, czasem przycięty: zostaje pełniejszy obrys
    for(const r of ok)r.data.forEach((b,i)=>{const k=b.id||b.ring[0].join()+i,old=by.get(k);if(!old||span(b.ring)>span(old.ring))by.set(k,b)});
    if(!ok.length&&got.length)throw got[0].reason;
    const buildings=[...by.values()];
    return {buildings,covered:ok.length===want.length,partial:buildings.length>0,note:`Overture ${file.v}, kafle ${ok.length}/${want.length}, z cache ${ok.filter(r=>r.from!=='sieć').length}`};
  }};
}
