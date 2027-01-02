// Powłoka aplikacji bez internetu. Strona zawsze najpierw z sieci (nigdy nie utknie na starej wersji), pliki z ?v= i vendor z pamięci.
// Map, tras i danych nie zapisujemy: Mapbox tego zabrania, a resztą zarządza IndexedDB z terminem ważności.
const NAME='powloka-153';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('powloka-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  // sama biblioteka mapy (kod, nie dane); bez niej aplikacja nie wstanie bez zasięgu
  if(e.request.method==='GET'&&u.host==='api.mapbox.com'&&/^\/mapbox-gl-js\/v[\d.]+\/[\w.-]+$/.test(u.pathname)){e.respondWith(caches.match(u.href,{ignoreVary:true}).then(r=>r||fetch(e.request).then(r=>{if(r.ok||r.type==='opaque'){const c=r.clone();e.waitUntil(caches.open('biblioteka').then(async x=>{for(const k of await x.keys())if(k.url.split('/').pop()===u.pathname.split('/').pop()&&k.url!==u.href)await x.delete(k);await x.put(u.href,c)}))}return r})));return}
  // ortofotomapa bywa pusta (przeciążony serwer, brak zdjęcia): biały kafel zasłaniałby zdjęcie satelitarne pod spodem
  if(e.request.method==='GET'&&u.host==='mapy.geoportal.gov.pl'&&/\/ORTO\//.test(u.pathname)&&/WIDTH=512/.test(u.search)){e.respondWith(photoTile(e.request));return}
  if(e.request.method!=='GET'||u.origin!==location.origin||/\/data\//.test(u.pathname))return;
  const save=r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(/\/vendor\/three/.test(u.pathname)?'biblioteka-three':NAME).then(x=>x.put(key,c)))}return r},page=e.request.mode==='navigate',key=page?u.origin+u.pathname:e.request;
  if(!page&&(u.searchParams.has('v')||/\/vendor\/|\/k-[\w]+\.js$/.test(u.pathname)))e.respondWith(caches.match(key).then(r=>r||again(e.request).then(save)));
  else e.respondWith(fetch(e.request,{cache:'no-cache'}).then(save).catch(()=>caches.match(key).then(r=>r||Response.error())));
});
// jednolity kafel 512 x 512 zajmuje najwyżej kilka kB, prawdziwe zdjęcie kilkadziesiąt; pusty pytamy jeszcze raz, potem oddajemy „brak”
async function photoTile(req){
  for(let i=0;i<2;i++){
    const r=await fetch(req,i?{cache:'reload'}:undefined);if(!r.ok)return r;const b=await r.blob();
    if(b.size>6000)return new Response(b,{headers:{'Content-Type':b.type||'image/jpeg','Cache-Control':r.headers.get('Cache-Control')||'max-age=86400'}});
    if(!i)await new Promise(f=>setTimeout(f,900));
  }
  return new Response(null,{status:404});
}

// plik kodu: jedno zerwane pobranie zatrzymałoby całą aplikację, więc próbujemy do czterech razy
async function again(req){
  for(let i=0;;i++){
    try{const r=await fetch(req,i?{cache:'reload'}:undefined);if(r.ok||i>2)return r}catch(e){if(i>2)throw e}
    await new Promise(f=>setTimeout(f,[250,800,2000][i]));
  }
}
