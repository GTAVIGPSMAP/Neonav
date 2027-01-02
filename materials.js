// Faktury materiałów ze zdjęć (ambientCG, CC0): tynk, cegła, beton, dachówka, asfalt, bruk, trawa.
// assets/materialy.jpg: na warstwę dwa kafle 512×512 obok siebie: jasność i wysokość. Z wysokości liczymy tu nachylenie powierzchni.
// Wynik: R jasność (128 = bez zmiany), G i B nachylenie, A wysokość. Kolor zawsze pochodzi z danych, nie ze zdjęcia materiału.
import * as THREE from 'three';
import {COUNT,N,readLayer} from './matpack.js?v=151';
export const MAT={tynk:0,tynk2:1,cegla:2,cegla2:3,beton:4,dach:5,asfalt:6,asfalt2:7,bruk:8,trawa:9};
const neutral=()=>{const t=new THREE.DataArrayTexture(new Uint8Array([128,128,128,128]),1,1,1);t.needsUpdate=true;return t};
/** Wspólne uniformy wszystkich miast; do czasu wczytania pliku faktura jest obojętna. */
export const materialUniforms={mats:{value:neutral()},matsOn:{value:0}};
const inWorker=url=>new Promise((ok,no)=>{
  if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined')return no(Error('brak wątku'));
  const w=new Worker(new URL('./materials-worker.js?v=151',import.meta.url),{type:'module'}),t=setTimeout(()=>end(no,Error('za długo')),20000),end=(f,v)=>{clearTimeout(t);w.terminate();f(v)};
  w.onmessage=({data})=>data.error?end(no,Error(data.error)):end(ok,data.data);w.onerror=e=>{e.preventDefault?.();end(no,Error('wątek'))};w.postMessage({url});
});
async function here(url){ // starsza przeglądarka: po jednej warstwie na klatkę
  const img=new Image();img.src=url;await img.decode();
  const c=document.createElement('canvas');c.width=N*2;c.height=N;const x=c.getContext('2d',{willReadFrequently:true}),data=new Uint8Array(N*N*4*COUNT),lum=new Uint8Array(N*N),h=new Uint8Array(N*N);
  for(let k=0;k<COUNT;k++){readLayer(x,img,k,data,lum,h);await new Promise(f=>setTimeout(f,0))}
  return data;
}
let job=null;
/** Wczytuje faktury raz, w tle; przy błędzie zostaje gładki wygląd i następne miasto próbuje ponownie. */
export function loadMaterials(url='./assets/materialy.jpg?v=m1'){
  return job||=(async()=>{
    const data=await inWorker(new URL(url,import.meta.url).href).catch(()=>here(url));
    const t=new THREE.DataArrayTexture(data,N,N,COUNT);t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
    materialUniforms.mats.value=t;materialUniforms.matsOn.value=1;return true;
  })().catch(()=>{job=null;return false});
}
/** GLSL: mat(warstwa, metry, rozmiar kafla w metrach). xy = nachylenie, z = mnożnik jasności, w = wysokość 0–1. */
export const MATS=`uniform highp sampler2DArray mats;uniform float matsOn;
  vec4 mat(float k,vec2 m,vec2 size){vec4 t=texture(mats,vec3(m/size,k));return vec4((t.gb-.502)*2.0,t.r*1.992,t.a);}
`;
