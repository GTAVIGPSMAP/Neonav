// Faktury ścian, dachów i asfaltu liczone poza głównym wątkiem: na starszym telefonie to ponad sekunda pracy.
import {COUNT,N,readLayer} from './matpack.js?v=151';
onmessage=async({data:{url}})=>{
  try{
    const r=await fetch(url);if(!r.ok)throw Error('HTTP '+r.status);const img=await createImageBitmap(await r.blob());
    const x=new OffscreenCanvas(N*2,N).getContext('2d',{willReadFrequently:true}),data=new Uint8Array(N*N*4*COUNT),lum=new Uint8Array(N*N),h=new Uint8Array(N*N);
    for(let k=0;k<COUNT;k++)readLayer(x,img,k,data,lum,h);
    postMessage({data},[data.buffer]);
  }catch(e){postMessage({error:e?.message||String(e)})}
};
