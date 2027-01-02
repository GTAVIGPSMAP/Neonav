import {createGuard} from '../guard.js?v=153';
export const guard=createGuard();
/** fetch z twardym limitem czasu, także na pobranie treści. */
export async function getJson(url,{timeout=8000,text=false,...init}={}){
  guard.before(url);
  const c=new AbortController(),t=setTimeout(()=>c.abort(),timeout);
  try{
    const r=await fetch(url,{...init,signal:c.signal});
    guard.after(url,r.status,r.headers.get?.('retry-after'));
    if(!r.ok){const e=Error('HTTP '+r.status);e.status=r.status;throw e}
    return await (text?r.text():r.json());
  }catch(e){throw e.name==='AbortError'?Error('przekroczony czas '+timeout/1000+' s'):e}
  finally{clearTimeout(t)}
}
