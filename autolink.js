// Udostępnianie auta linkiem. W linku są tylko ustawienia wyglądu; tablica, zdjęcia, kształt ze zdjęć i wgrane pliki nigdy tam nie trafiają. Bez serwera.
import {cleanOwn} from './mojeauto.js?v=151';
const KEY='auto=',MAX=900;
const pack=s=>btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),open=s=>new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)));
/** Auto bez niczego prywatnego. Przy wgranym modelu zostaje nadwozie z kreatora w tych samych kolorach. */
export function publicOwn(v){
  const o=cleanOwn(v);if(!o)return null;
  return cleanOwn({name:o.name,body:o.body,len:o.len,width:o.width,height:o.height,base:o.base,paint:o.paint,wheel:o.glb&&o.glbWheel||o.wheel,rim:o.glb&&o.glbRim||o.rim,tint:o.tint,text:o.text,parts:o.parts,mold:false});
}
export function carLink(href,own){
  const o=publicOwn(own);if(!o)return null;const u=new URL(href);u.search='';u.hash=KEY+pack(JSON.stringify([1,o.name,o.body,o.len,o.width,o.height,o.base,o.paint,o.wheel,o.rim,o.tint?1:0,o.text,o.parts]));return u.href;
}
/** Auto z adresu albo null. Wszystko przechodzi przez to samo sprawdzenie co zapis z telefonu. */
export function carFromHash(hash){
  const h=String(hash||'').replace(/^#/,'');if(!h.startsWith(KEY)||h.length>MAX)return null;
  try{const a=JSON.parse(open(h.slice(KEY.length)));if(!Array.isArray(a)||a[0]!==1)return null;const [,name,body,len,width,height,base,paint,wheel,rim,tint,text,parts]=a;return publicOwn({name,body,len,width,height,base,paint,wheel,rim,tint:tint===1,text,parts})}catch(e){return null}
}
export const isCarHash=h=>/^#?auto=/.test(h||'');
