// Prawdziwy model 3D z kilku zdjęć: otwarta sieć TRELLIS (MIT) na karcie graficznej Hugging Face ZeroGPU. Z telefonu wychodzi tylko auto wycięte z tła.
// SPACE można podmienić na własną przestrzeń z tym samym programem; wtedy nic poza tą linią się nie zmienia.
export const SPACE='trellis-community/TRELLIS',MOST=6;
const SIDE=1024;
/** Zdjęcie bez tła jako PNG. Sylwetka z sieci jest mała, więc skalujemy ją gładko i zaostrzamy brzeg. */
async function cutout(source,mask){
  const k=Math.min(1,SIDE/Math.max(source.width,source.height)),w=Math.round(source.width*k),h=Math.round(source.height*k),c=document.createElement('canvas'),a=document.createElement('canvas');c.width=w;c.height=h;a.width=a.height=mask.n;
  const m=a.getContext('2d'),im=m.createImageData(mask.n,mask.n);for(let i=0;i<mask.m.length;i++)im.data[i*4+3]=Math.round(255*Math.max(0,Math.min(1,(mask.m[i]-.35)/.3)));m.putImageData(im,0,0);
  const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(source,0,0,w,h);x.globalCompositeOperation='destination-in';x.drawImage(a,0,0,w,h);return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('obraz')),'image/png'));
}
const fail=t=>Object.assign(Error(t),{plain:t});
/** Zamienia komunikat serwera na zrozumiały powód. */
export function reason(e){
  const t=String(e?.message||e?.title||e||'');
  if(/quota|exceeded|larger than the maximum/i.test(t)){ // serwer podaje, za ile limit wróci: „Try again in 23:59:22”
    const m=t.match(/in (\d+):(\d+):(\d+)/),when=m?` Wróci o ${new Date(Date.now()+((+m[1]*60+ +m[2])*60+ +m[3])*1000).toLocaleString('pl',{weekday:'long',hour:'2-digit',minute:'2-digit'})}.`:'';return 'Darmowy limit serwera w tej sieci jest już wykorzystany.'+when+' Większy limit dostaniesz z darmowym kontem, opis jest pod przyciskiem.';}
  if(/fetch|network|connect|load failed|timeout/i.test(t))return 'Nie ma połączenia z serwerem modeli. Spróbuj za chwilę.';if(/not found|sleep|paused|building|runtime error/i.test(t))return 'Serwer modeli teraz nie działa. Spróbuj później.';return 'Serwer nie zrobił modelu z tych zdjęć. Spróbuj z innymi.';
}
/** photos: canvasy z różnych stron (1 do 6). Zwraca ArrayBuffer z plikiem GLB. say(tekst) mówi, co się dzieje. */
export async function photosToGlb(photos,{say=()=>{},alive=()=>true,token=''}={}){
  const {cutCar}=await import('./mojeauto-maska.js?v=152'),blobs=[];
  for(const [i,p] of photos.slice(0,MOST).entries()){say(`Wycinam auto z tła, zdjęcie ${i+1} z ${Math.min(MOST,photos.length)}…`);blobs.push(await cutout(p,await cutCar(p)));if(!alive())return null}
  let app;try{
    say('Łączę się z serwerem…');const {Client,handle_file}=await import('./vendor/gradio-2.9.0/client.js');app=await Client.connect(SPACE,{events:['data','status'],...(token&&{token})});
    const run=async(name,data={})=>{ // submit zamiast predict, żeby pokazać kolejkę
      const job=app.submit(name,data);let out=null;for await(const e of job){if(!alive()){job.cancel?.();return null}if(e.type==='data')out=e.data;if(e.type==='status'){if(e.stage==='error')throw Error(e.message||'error');if(e.stage==='pending'&&e.position>0)say(`Czekam w kolejce, miejsce ${e.position+1}…`);if(e.stage==='complete')break}}return out};
    await run('/start_session');await run('/lambda_1');say('Wysyłam wycięte zdjęcia…');
    const ready=(await run('/preprocess_images',{images:blobs.map(b=>({image:handle_file(b),caption:null}))}))?.[0];if(!alive())return null;if(!ready?.length)throw Error('puste zdjęcia');
    say('Buduję model 3D. To trwa około minuty, nie zamykaj strony…');
    const r=await run('/generate_and_extract_glb',{image:null,multiimages:ready.map(q=>({image:q.image,caption:null})),seed:0,ss_guidance_strength:7.5,ss_sampling_steps:12,slat_guidance_strength:3,slat_sampling_steps:12,multiimage_algo:'stochastic',mesh_simplify:.9,texture_size:2048});if(!alive())return null;
    const f=r?.find(x=>/\.glb/i.test(x?.url||x?.path||''));if(!f?.url)throw Error('brak pliku');say('Pobieram model…');const q=await fetch(f.url);if(!q.ok)throw Error('network '+q.status);return await q.arrayBuffer();
  }catch(e){console.warn('[moje auto] model 3D',e);throw fail(reason(e))}finally{try{app?.close?.()}catch(e){}}
}
