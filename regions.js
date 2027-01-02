// Własne kafle OpenStreetMap (scripts/osm_kafle.py) zamiast publicznego Overpassa, oraz paczki regionów do jazdy bez internetu.
//   manifest.json: {v:1, wersja, bbox:[...], z:{okolica:14,punkty:11}, okolica:{x:[y...]}, punkty:{x:[y...]}, regiony:[{id,nazwa,bbox,bajty}]}
//   okolica/<z>/<x>/<y>.json i punkty/...: {e:[[typ,id,tagi,[lon,lat]|[[lon,lat]...]]]}
import {tilesAround,tileOf} from './buildings/tiles.js?v=151';
const DAY=864e5;
export const unpackTile=j=>(j?.e||[]).map(([t,id,tags,g])=>{
  if(t==='e')return {type:'relation',id,tags,members:g.map(([role,lon,lat])=>({type:'node',role,lon,lat}))};
  if(t==='n')return {type:'node',id,tags,lon:g[0],lat:g[1]};
  const geometry=g.map(p=>({lon:p[0],lat:p[1]}));return t==='r'?{type:'relation',id,tags,geometry,members:[{role:'outer',geometry}]}:{type:'way',id,tags,geometry};
});
/** Kafle są kwadratowe i większe niż okolica, którą rysujemy: ulice i budynki do 600 m, reszta do `radius`. */
export function crop(els,[lon,lat],radius=700){
  const kx=Math.cos(lat*Math.PI/180)*111320,ky=110574,q=p=>[(p.lon-lon)*kx,(p.lat-lat)*ky];
  const near=(g,r)=>{let a=q(g[0]);if(Math.hypot(...a)<r)return true;for(let i=1;i<g.length;i++){const b=q(g[i]),dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/(dx*dx+dy*dy||1)));if(Math.hypot(a[0]+dx*t,a[1]+dy*t)<r)return true;a=b}return false};
  return els.filter(e=>{const t=e.tags||{},r=t.highway&&e.type!=='node'||t.building||t.railway?Math.min(600,radius):radius;return near(e.geometry||[e],r)});
}
export function createRegions({base,cache,packs=null,fetchJson,edge=true}){
  let failed=0;const zone=String(base||'').split('/').pop(); // inny zestaw danych = osobna pamięć
  const manifest=async()=>{
    if(!base)return null;const offline=()=>packs?.manifest?.().then(m=>m||null,()=>null)??null; // bez sieci zostaje spis z pobranej paczki
    if(Date.now()<failed)return offline();
    try{return (await cache.get('reg/spis/'+zone,()=>fetchJson(base+'/manifest.json',{timeout:12000}),DAY/8)).data}
    catch(e){failed=Date.now()+(e.status===404?30*6e4:6e4);return offline()}
  };
  const has=(m,layer,[x,y])=>!!m?.[layer]?.[x]?.includes(y);
  async function tile(m,layer,[x,y]){
    const path=`${layer}/${m.z[layer]}/${x}/${y}`,own=await packs?.read?.(m.wersja,path).catch(()=>null);if(own)return own;
    return (await cache.get(`reg/${zone}/${m.wersja}/${path}`,()=>fetchJson(`${base}/${path}.json`,{timeout:12000}),60*DAY)).data;
  }
  async function collect(m,layer,want){
    const got=await Promise.allSettled(want.filter(t=>has(m,layer,t)).map(t=>tile(m,layer,t))),ok=got.filter(r=>r.status==='fulfilled'),seen=new Set(),out=[];
    if(got.length&&!ok.length)throw got[0].reason;
    for(const r of ok)for(const e of unpackTile(r.value)){const k=e.type+e.id+(e.geometry&&e.type==='relation'?e.geometry[0].lon+','+e.geometry[0].lat:'');if(!seen.has(k)){seen.add(k);out.push(e)}} // obiekt na granicy jest w kilku kaflach
    return out;
  }
  // prostokąt województwa obejmuje też kawałki sąsiadów, dla których nie mamy danych, więc liczy się obecność kafli wokół punktu
  const covers=(m,[lon,lat])=>{
    if(!m?.bbox||lon<m.bbox[0]||lat<m.bbox[1]||lon>m.bbox[2]||lat>m.bbox[3])return false;
    const [x,y]=tileOf(lon,lat,m.z.okolica);let n=0;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)if(has(m,'okolica',[x+i,y+j]))n++;
    return has(m,'okolica',[x,y])&&n>=(edge?6:1);
  };
  return {
    manifest,
    /** null = okolica poza naszymi danymi. */
    async area(origin,radius=700){const m=await manifest();return covers(m,origin)?crop(await collect(m,'okolica',tilesAround(origin,radius,m.z.okolica)),origin,radius):null},
    /** Pobranie na zapas: okolice wzdłuż trasy lądują w pamięci telefonu. Po kolei, żeby nie zabierać łącza mapie. */
    async stock(line,{radius=700,max=90,go=()=>true}={}){
      const m=await manifest();if(!m)return 0;const want=new Map();
      for(const p of line)for(const t of tilesAround(p,radius,m.z.okolica))if(has(m,'okolica',t))want.set(t.join(),t);
      let n=0;for(const t of [...want.values()].slice(0,max)){if(!go())break;try{await tile(m,'okolica',t);n++}catch(e){break}}return n;
    },
    /** Miejsca i ostrzeżenia wzdłuż linii (albo wokół jednego punktu). */
    async points(line,radius=1500){
      const m=await manifest();if(!(edge?line.filter(p=>!covers(m,p)).length<=line.length*.1&&covers(m,line[0]):line.some(p=>covers(m,p))))return null; // edge: jest inne źródło na resztę trasy
      const want=new Map();for(const p of line)for(const t of tilesAround(p,radius,m.z.punkty))want.set(t.join(),t);
      return collect(m,'punkty',[...want.values()].slice(0,60));
    }
  };
}
export {tileOf};
/* ---------- paczki ---------- */
/** Kafle, które wchodzą w skład regionu. */
export function packTiles(m,region){
  const [w,s,e,n]=region.bbox,out=[];
  for(const layer of ['okolica','punkty']){
    const z=m.z[layer],[x0,y0]=tileOf(w,n,z),[x1,y1]=tileOf(e,s,z);
    for(let x=x0;x<=x1;x++)for(const y of m[layer]?.[x]||[])if(y>=y0&&y<=y1)out.push(`${layer}/${z}/${x}/${y}`);
  }
  return out;
}
/** db: {get(k),put(k,v),keys(prefiks),del(klucze)}. Pobieranie można przerwać i wznowić; gotowa jest dopiero kompletna paczka. */
export function createPacks({base,db,fetchJson,lanes=6}){
  const meta=async()=>await db.get('paczki')||{};
  return {
    list:meta,
    manifest:()=>db.get('manifest'),
    read:(version,path)=>db.get(`${version}/${path}`),
    async download(m,region,{onProgress=()=>{},signal}={}){
      const all=packTiles(m,region),have=new Set(await db.keys(m.wersja+'/')),todo=all.filter(p=>!have.has(`${m.wersja}/${p}`));let done=all.length-todo.length,bad=0;
      onProgress(done,all.length);await db.put('manifest',m);
      await Promise.all(Array.from({length:lanes},async()=>{
        for(let p;(p=todo.shift());){
          if(signal?.aborted)return;
          try{await db.put(`${m.wersja}/${p}`,await fetchJson(`${base}/${p}.json`,{timeout:20000}));done++;onProgress(done,all.length)}
          catch(e){if(e?.name==='QuotaExceededError')throw Error('Brak miejsca w telefonie');if(++bad>20)throw Error('Zbyt wiele błędów pobierania. Spróbuj ponownie, zaczniemy od miejsca przerwania')}
        }
      }));
      if(signal?.aborted||done<all.length)return {ready:false,done,total:all.length};
      await db.put('paczki',{...await meta(),[region.id]:{nazwa:region.nazwa,wersja:m.wersja,kafle:all.length,t:Date.now()}});return {ready:true,done,total:all.length};
    },
    async remove(m,region,others=[]){
      const keep=new Set(others.flatMap(r=>packTiles(m,r)));await db.del(packTiles(m,region).filter(p=>!keep.has(p)).map(p=>`${m.wersja}/${p}`));
      const l=await meta();delete l[region.id];await db.put('paczki',l);
    }
  };
}
/** Osobna baza: paczek nie usuwa sprzątanie zwykłej pamięci podręcznej. */
export function packDb(idb=globalThis.indexedDB){
  let open=null;const wrap=q=>new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
  const db=()=>open||=new Promise((ok,no)=>{if(!idb)return no(Error('brak IndexedDB'));const q=idb.open('navPacks',1);q.onupgradeneeded=()=>q.result.createObjectStore('p');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}).catch(e=>{open=null;throw e});
  const st=async mode=>(await db()).transaction('p',mode).objectStore('p');
  return {get:async k=>wrap((await st('readonly')).get(k)),put:async(k,v)=>wrap((await st('readwrite')).put(v,k)),keys:async p=>wrap((await st('readonly')).getAllKeys(IDBKeyRange.bound(p,p+'\uffff'))),del:async l=>{const s=await st('readwrite');await Promise.all(l.map(k=>wrap(s.delete(k))))}};
}
