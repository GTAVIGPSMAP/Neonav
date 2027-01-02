// Elewacje: jedna tablica tekstur (atlas w warstwach) i jeden materiał dla wszystkich budynków.
// Każda ściana ma trzy sekcje: parter, piętra, zwieńczenie; do tego warstwy dachów i witryna.
// Kanały: R jasność (albedo i zapieczone cienie), G maska ściany, B maska szyby, reszta = stolarka i detale,
// A = emisja okna (firanki i światło w środku). Z masek shader bierze szorstkość: szyba gładka, tynk matowy.
import {SUN} from './sun.js?v=152';
import {MATS,MAT} from './materials.js?v=152';
import * as THREE from 'three';
const W=512,H=128,BAYS=4,PX=W/BAYS;      // układ rysowania
const TW=768,TH=256;                     // rozmiar warstwy w pikselach
export const STYLES={
  cegla:{walls:['#9c4434','#8c3b30','#a85240','#7f3a30'],trims:['#b5392f','#e6d6bf'],bay:2.7,floor:3,ground:3.1,top:.45,lit:.3,roofs:['#a84635','#5a3836','#8f3f38']},
  familok:{walls:['#a5604a','#9a8f86','#c4ab8a','#b39178','#cfc8bd'],trims:['#efe8da','#5a3a30'],bay:2.9,floor:3,ground:3.1,top:.45,lit:.3,roofs:['#8e4a3c','#7d4238','#5f4a46']},
  domek:{walls:['#e8e1d3','#f0ede7','#d9c7a3','#c9c4bc','#dccbb5','#bfc4c2','#e3d6bd','#a9a29a'],trims:['#f7f5f0','#6b4a35','#3f4348'],bay:3.4,floor:2.8,ground:2.8,top:.3,lit:.34,roofs:['#8c4535','#6e3b30','#4a4744','#5a3f36','#97503c','#3d3c40']},
  blok:{walls:['#d8b991','#b7bec6','#d9d2c3','#cfae9e','#c3c9b8','#e0d6c4'],trims:['#f3f0ea','#9c5d48','#5f7486','#7f8f6e'],bay:3.2,floor:2.8,ground:2.9,top:.9,lit:.36,roofs:['#4d4a48','#5b5753']},
  kamienica:{walls:['#c4a07a','#b08780','#a89a88','#9ca3a6','#cbb89a','#b7a27f'],trims:['#eadfca','#d8cdbb'],bay:2.8,floor:3.4,ground:3.9,top:1,lit:.32,roofs:['#74433a','#4f4a4a']},
  hala:{walls:['#cfc8c4','#b9bfc9','#d6c2ae','#aeb6b9'],trims:['#7d8790','#4f6d8a'],bay:5,floor:4,ground:4.2,top:.8,lit:.12,roofs:['#66686a']},
  szpital:{walls:['#f1efeb'],trims:['#9fb8c9'],bay:3,floor:3.2,ground:3.4,top:.9,lit:.6,roofs:['#a4a5a6']},
  plyta:{walls:['#e2dccb','#d9d8d4'],trims:['#c98d4e'],bay:3,floor:2.8,ground:2.8,top:.7,lit:.36,roofs:['#4d4a48','#565350']}, // wielka płyta: złącza płyt, loggie w barwie osiedla
  nowe:{walls:['#e9e7e2','#dedbd4'],trims:['#4a4d50'],bay:3.6,floor:3,ground:3.3,top:.6,lit:.4,roofs:['#5a5c5e']}, // nowe osiedle: duże okna, szklane balkony, ciemny parter
  kolonia:{walls:['#cfc7b6','#b9b4ae'],trims:['#f4f2ec'],bay:3,floor:2.9,ground:3.1,top:.3,lit:.32,roofs:['#a4523c','#8c4738','#b25c40','#7d4538']}, // osiedle robotnicze: okna ze szprosami, na parterze okiennice
  market:{walls:['#d9d8d4'],trims:['#6f767d'],bay:5,floor:4.2,ground:3.7,top:.6,lit:.25,roofs:['#77797b']}, // market albo galeria: gładkie płyty, bez bram magazynowych
  sport:{walls:['#c9ced2','#d8d5cd','#b9c2c9'],trims:['#2b3138','#3a4046'],bay:6,floor:6,ground:4.2,top:.9,lit:.45,roofs:['#7b7e80']}, // basen, hala sportowa: ciemny parter, wyżej wielkie przeszklenia między słupami
  publiczny:{walls:['#e6dfcd','#dfe0da','#e8d9c0','#d5dbdc'],trims:['#b9774a','#6f8f9f','#8a9a6a','#a65f4c'],bay:3.4,floor:3.3,ground:3.4,top:.7,lit:.12,roofs:['#5b5a58']}, // szkoła, urząd: równe rzędy szerokich okien, kolorowe pasy pod nimi
  pawilon:{walls:['#e4e0d6','#dad8d2','#e2d6c2'],trims:['#4c5258','#6b5647'],bay:3.6,floor:3.2,ground:3.6,top:.7,lit:.35,roofs:['#66686a']}, // sklepy i usługi: witryny między słupami
};
const NAMES=Object.keys(STYLES),SHOP=NAMES.length*3;
export const layerOf=(style,part)=>NAMES.indexOf(style)*3+part; // 0 parter, 1 piętro, 2 zwieńczenie
export const SHOP_LAYER=SHOP,TILE_LAYER=SHOP+1,FELT_LAYER=SHOP+2,CHURCH_LAYER=SHOP+3,CHURCH_BRICK=SHOP+4; // witryna, dachówka, papa, mur kościoła (tynk, cegła)
/** Podział wysokości na parter, całe piętra i zwieńczenie. */
export function sections(height,style,levels=0){
  const S=STYLES[style],top=Math.min(S.top,height*.12),body=height-top;
  if(body<S.ground*1.45)return {ground:body,floors:0,top};
  let floors=levels>1?Math.round(levels)-1:Math.max(1,Math.round((body-S.ground)/S.floor));
  const f=(body-S.ground)/floors;
  if(f<2.2||f>(style==='publiczny'?6.6:5.2))floors=Math.max(1,Math.round((body-S.ground)/S.floor)); // liczba pięter nie pasuje do wysokości
  return {ground:S.ground,floors,top};
}
function draw(){
  const layers=SHOP+5,data=new Uint8Array(TW*TH*4*layers);
  const cv=document.createElement('canvas');cv.width=TW;cv.height=TH;const x=cv.getContext('2d',{willReadFrequently:true});x.scale(TW/W,TH/H);
  // osobny obraz emisji: ciepły środek pokoju, jaśniejsze firanki po bokach
  const ecv=document.createElement('canvas');ecv.width=TW;ecv.height=TH;const em=ecv.getContext('2d',{willReadFrequently:true});em.scale(TW/W,TH/H);
  const room=(l,t,w,h)=>{
    const g=em.createLinearGradient(0,t,0,t+h);g.addColorStop(0,'#fff');g.addColorStop(.35,'#d8d8d8');g.addColorStop(1,'#7a7a7a');em.fillStyle=g;em.fillRect(l,t,w,h);
    for(let i=0;i<w*.3;i+=3){em.fillStyle=i%2?'rgba(255,255,255,.5)':'rgba(40,40,40,.28)';em.fillRect(l+i,t,1.6,h);em.fillRect(l+w-i-1.6,t,1.6,h)}
    em.fillStyle='rgba(0,0,0,.35)';em.fillRect(l+w*.36,t+h*.72,w*.3,h*.28); // sprzęty przy oknie
  };
  const WALL=(l=1)=>`rgb(${l*200|0},255,0)`,TRIM=(l=1)=>`rgb(${l*200|0},0,0)`,GLASS=(l=1)=>`rgb(${l*200|0},0,255)`;
  const R=(c,a,b,w,h)=>{x.fillStyle=c;x.fillRect(a,b,w,h)};
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  function skin(name,part){
    em.fillStyle='#000';em.fillRect(0,0,W,H);
    R(WALL(),0,0,W,H);
    for(let i=0;i<120;i++)R(WALL(.97+rnd()*.06),rnd()*W|0,rnd()*H|0,2+rnd()*10|0,1+rnd()*3|0); // nierówny tynk
    if(name==='hala')for(let i=0;i<W;i+=8)R(WALL(.88),i,0,2,H);
    if(name==='market'){for(let i=0;i<W;i+=PX/2)R(WALL(.8),i,0,2,H);R(WALL(.84),0,H/2,W,2)}
    if(name==='kamienica'&&part===0)for(let r=0;r<H;r+=21){R(WALL(.78),0,r,W,2);R(WALL(1.1),0,r+2,W,1)} // boniowanie
  }
  // okno we wnęce: opaska, cień nadproża, skrzydła, parapet
  function window_(l,t,w,h,o={}){
    if(o.band)R(TRIM(1.05),l-7,t-7,w+14,h+12);
    // głęboka wnęka: ciemne nadproże i bok od strony cienia, jaśniejszy glif z drugiej
    R(WALL(.34),l-5,t-6,w+10,h+7);R(WALL(.62),l+w,t-1,5,h+2);
    R(TRIM(.92),l,t,w,h);
    const n=o.panes||2,g=3.4,pw=(w-g*(n+1))/n;
    for(let i=0;i<n;i++){
      const a=l+g+i*(pw+g),ph=h-2*g;
      R(GLASS(.5),a,t+g,pw,ph);
      const d=x.createLinearGradient(0,t+g,0,t+g+ph);d.addColorStop(0,'rgb(60,0,255)');d.addColorStop(.3,'rgb(190,0,255)');d.addColorStop(1,'rgb(90,0,255)');x.fillStyle=d;x.fillRect(a,t+g,pw,ph);
      R(TRIM(.55),a,t+g,pw,1);room(a,t+g,pw,ph);
    }
    if(o.cross){R(TRIM(.95),l,t+h*.32,w,3.4);em.fillStyle='#000';em.fillRect(l,t+h*.32,w,3.4)}
    R(TRIM(1.15),l-6,t+h,w+12,3.5);R(WALL(.5),l-5,t+h+3.5,w+10,3);
    for(let i=0;i<3;i++)R(WALL(.86),l-4+rnd()*(w+6),t+h+6,1.5,5+rnd()*12); // zacieki pod parapetem
  }
  function door(l,t,w){R(TRIM(1.05),l-5,t-5,w+10,H-t+5);R(TRIM(.5),l,t,w,H-t);R(GLASS(.8),l+6,t+5,w-12,18);R(TRIM(.36),l+w/2-1,t+26,2,H-t)}
  const put=(name,part,layer)=>{
    skin(name,part);
    if(part===2){ // gzyms albo attyka
      R(TRIM(name==='blok'||name==='hala'||name==='market'?.8:1.1),0,0,W,name==='domek'||name==='kolonia'?18:30);R(WALL(.55),0,name==='domek'||name==='kolonia'?18:30,W,10);
      if(name==='kamienica')for(let i=0;i<W;i+=16)R(TRIM(.86),i,40,9,16);
      if(name==='cegla')for(let i=0;i<W;i+=16)R(WALL(.72),i,42,8,22);
    }else for(let i=0;i<BAYS;i++){
      const l=i*PX;
      if(name==='sport'){
        if(!part){R(TRIM(1),l,0,PX,H);for(const q of [0,64])R(TRIM(.7),l+q,0,1.5,H);R(TRIM(.75),l,56,PX,1.5);
          if(i===1){R(TRIM(1.7),l+8,22,112,92);for(const q of [12,48,84]){R(GLASS(.62),l+q,26,32,84);room(l+q,26,32,84)}R(GLASS(.95),l+12,26,104,14)}continue}
        R(TRIM(.95),l,8,14,H-8);R(TRIM(.95),l+PX-6,8,6,H-8);R(WALL(.4),l+14,10,PX-20,H-16);
        for(let a=0;a<4;a++)for(let b=0;b<3;b++){const X=l+17+a*26,Y=13+b*36;R(GLASS(.42+.10*b+rnd()*.12),X,Y,24.5,34);room(X,Y,24.5,34)}
        R(WALL(1.12),l+14,H-8,PX-20,4);continue}
      if(name==='publiczny'){if(!part&&i===2){door(l+34,20,60);R(TRIM(.8),l+22,8,84,9);continue}window_(l+12,24,104,56,{panes:4});if(part){R(TRIM(1.05),l+8,92,112,26);R(WALL(.8),l+8,118,112,1.5)}continue}
      if(name==='pawilon'){if(part){window_(l+18,34,92,48,{panes:3});continue}
        R(WALL(1.06),l,0,12,H);R(WALL(.7),l+12,14,3,H);R(TRIM(1),l+15,14,PX-15,H-22);const d=i===2;for(let a=0;a<(d?2:3);a++){const w=(PX-23)/(d?2:3),X=l+18+a*w;R(GLASS(.6),X,18,w-3,d?92:78);room(X,18,w-3,d?92:78);R(GLASS(1.0),X,18,w-3,12)}continue}
      if(name==='market'){if(part&&i%2)window_(l+12,36,104,44,{panes:4});continue}
      if(name==='plyta'){
        R(WALL(.7),l,0,2,H);R(WALL(1.08),l+2,0,1,H);if(part)R(WALL(.72),l,H-2,PX,2);
        if(!part&&i===2){door(l+38,30,52);R(TRIM(.8),l+26,20,76,7);continue}
        if(part&&i%2===1){R(WALL(.42),l+6,8,116,H-10);window_(l+12,24,52,60);R(TRIM(.3),l+78,22,34,H-24);R(GLASS(.6),l+82,27,26,70);R(TRIM(1.08),l+4,84,120,36);R(TRIM(.72),l+4,84,120,4);R(TRIM(.85),l+4,117,120,3)}
        else window_(l+30,30,70,56,{panes:3});
        continue;
      }
      if(name==='nowe'){
        if(!part){R(TRIM(1),l,0,PX,H);if(i===1){R(GLASS(.7),l+30,18,68,H-34);R(TRIM(.5),l+63,18,3,H-34)}else{R(GLASS(.55),l+18,34,92,58);R(TRIM(.5),l+63,34,3,58)}continue}
        if(i%2===0){window_(l+24,18,80,92,{panes:2});R(GLASS(.95),l+10,78,108,36);R(TRIM(.7),l+8,76,112,3);R(TRIM(.8),l+8,114,112,7)}
        else{window_(l+44,24,40,72,{panes:1});if(i===3)R(TRIM(1.1),l+92,24,28,72)}
        continue;
      }
      if(name==='hala'){part?window_(l+18,26,92,30,{panes:4}):i===1?(R(TRIM(.7),l+14,24,100,104),[...Array(9)].forEach((_,k)=>R(TRIM(.55),l+14,24+k*12,100,2))):window_(l+18,30,92,34,{panes:4});continue}
      if(part===0&&i===2&&/kamienica|blok|szpital/.test(name)){door(l+36,22,56);if(name==='blok')R(TRIM(.7),l+20,10,88,9);continue}
      if(name==='blok'){
        if(part===1&&i%2===1){ // loggia
          R(WALL(.45),l+8,14,112,114);window_(l+14,24,54,58);R(TRIM(.6),l+76,24,34,104);R(GLASS(.6),l+81,30,24,60);R(TRIM(1.02),l+6,86,116,34);R(TRIM(.75),l+6,86,116,4);
        }else window_(l+28,28,72,60,{panes:2});
      }
      else if(name==='kamienica')window_(l+38,part?22:26,52,part?80:70,{band:part===1,cross:true});
      else if(name==='szpital')window_(l+16,30,96,56,{panes:3});
      else if(name==='kolonia'){if(!part&&i===1){door(l+44,36,42);continue}if(!part&&i!==3){R(TRIM(.2),l+22,34,19,58);R(TRIM(.2),l+87,34,19,58);for(let r=40;r<90;r+=6){R(TRIM(.3),l+24,r,15,1.5);R(TRIM(.3),l+89,r,15,1.5)}}window_(l+43,34,42,56,{cross:true})}
      else if(name==='domek')window_(l+34,34,i%2?60:44,54,{panes:i%2?2:1});
      else window_(l+38,28,50,68,{band:name==='cegla'||name==='familok',cross:true});
    }
    if(part===0&&name!=='sport'&&name!=='pawilon'){R(WALL(.5),0,H-16,W,16);R(WALL(.72),0,H-18,W,2)} // cokół
    if(part===1&&name==='kamienica'){R(TRIM(1.05),0,H-7,W,5);R(WALL(.6),0,H-2,W,2)}
    if(part===1&&name==='blok')R(WALL(.84),0,H-2,W,2);
    copy(layer);
  };
  function copy(layer){ // dół obrazka na początek warstwy (v rośnie do góry)
    const src=x.getImageData(0,0,TW,TH).data,e=em.getImageData(0,0,TW,TH).data;
    for(let i=0;i<src.length;i+=4)src[i+3]=e[i];
    for(let r=0;r<TH;r++)data.set(src.subarray((TH-1-r)*TW*4,(TH-r)*TW*4),(layer*TH+r)*TW*4);
  }
  NAMES.forEach((n,i)=>{for(let p=0;p<3;p++)put(n,p,i*3+p)});
  // witryna sklepowa: duże szyby, pas nad witryną, drzwi co drugie przęsło
  skin('kamienica',1);R(TRIM(.8),0,0,W,26);em.fillStyle='#fff';em.fillRect(0,37,W,72);R(TRIM(.5),0,26,W,4);
  for(let i=0;i<BAYS;i++){const l=i*PX;R(TRIM(.45),l+4,32,120,86);R(GLASS(.75),l+9,37,110,76);R(GLASS(1.1),l+9,37,110,18);if(i%2)R(TRIM(.45),l+62,37,4,81);else R(GLASS(.5),l+16,84,96,29)}
  R(WALL(.5),0,H-10,W,10);copy(SHOP);
  // dachówka: rzędy z cieniem pod każdym i różnym odcieniem sztuk
  em.fillStyle='#000';em.fillRect(0,0,W,H);R(WALL(.9),0,0,W,H);
  for(let r=0;r<8;r++)for(let i=-1;i<32;i++){const a=i*16+(r%2)*8;R(WALL(.78+rnd()*.34),a,r*16,15,14);R(WALL(1.18),a+2,r*16+10,10,2);R(WALL(.42),a,r*16+14,16,2);R(WALL(.55),a+15,r*16,1,14)}
  copy(TILE_LAYER);
  // papa: pasy ze spoinami i łatami
  R(WALL(.8),0,0,W,H);for(let i=0;i<420;i++)R(WALL(.68+rnd()*.26),rnd()*W,rnd()*H,3+rnd()*16,1+rnd()*4);
  for(let i=0;i<W;i+=64)R(WALL(.5),i,0,2,H);for(let i=0;i<6;i++)R(WALL(.6),rnd()*W,rnd()*H,20+rnd()*30,8+rnd()*14);
  copy(FELT_LAYER);
  // kościół: wysokie okna zamknięte łukiem, między nimi przypory; witraż świeci słabo i ciepło
  for(const [name,layer] of [['kosciol',CHURCH_LAYER],['cegla',CHURCH_BRICK]]){
    skin(name,1);
    const arch=(l,t,w,b,c)=>{x.fillStyle=c;x.beginPath();x.moveTo(l,b);x.lineTo(l,t+w/2*1.25);x.quadraticCurveTo(l+w*.06,t+w*.2,l+w/2,t);x.quadraticCurveTo(l+w*.94,t+w*.2,l+w,t+w/2*1.25);x.lineTo(l+w,b);x.closePath();x.fill()};
    for(let i=0;i<BAYS;i++){
      const l=i*PX;R(WALL(.62),l-2,14,3,H);R(WALL(1.12),l,14,13,H);R(WALL(.7),l+13,14,4,H);R(TRIM(1),l-1,12,15,5); // przypora
      arch(l+46,20,44,99,TRIM(1.02));arch(l+50,25,36,95,WALL(.34));arch(l+53,28,30,93,GLASS(.55));
      em.save();em.fillStyle='#8a8a8a';em.beginPath();em.moveTo(l+53,93);em.lineTo(l+53,47);em.quadraticCurveTo(l+55,34,l+68,28);em.quadraticCurveTo(l+81,34,l+83,47);em.lineTo(l+83,93);em.closePath();em.fill();em.restore();
      for(const q of [62,73]){R(TRIM(.6),l+q,34,1.6,60);em.fillStyle='#000';em.fillRect(l+q,34,1.6,60)}
      for(let r=44;r<92;r+=11){R(TRIM(.6),l+53,r,30,1.2);em.fillStyle='#000';em.fillRect(l+53,r,30,1.2)}
      R(TRIM(1.1),l+44,97,48,4);R(WALL(.55),l+46,101,44,2);
    }
    R(TRIM(1.05),0,0,W,8);R(WALL(.6),0,8,W,4);R(WALL(.6),0,H-10,W,10);R(WALL(.8),0,H-12,W,2);copy(layer);
  }
  const t=new THREE.DataArrayTexture(data,TW,TH,layers);
  t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
  return t;
}
// płynne wtopienie w kolor mgły: od hazeRange.x do .y metrów, najwyżej .z; dół znika szybciej niż dachy
export const HAZE=SUN+MATS+`uniform vec3 hazeEye;uniform vec3 hazeColor;uniform vec3 hazeRange;uniform float hazeMist;uniform float snow;uniform vec3 snowTint;
  float snowH(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float snowN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(snowH(i),snowH(i+vec2(1,0)),f.x),mix(snowH(i+vec2(0,1)),snowH(i+vec2(1,1)),f.x),f.y);}
  // zima: śnieg leży na tym, co skierowane w górę; nisko przy ziemi (chodniki) jest wydeptany i odgarnięty płatami
  vec3 snowy(vec3 c,vec3 p,float up){
    if(snow<.01)return c;float a=snowN(p.xz*.55),b=snowN(p.xz*3.7+9.0),low=1.0-smoothstep(.3,.7,p.y);
    float k=smoothstep(.34,.62,up+.16*(b-.5))*mix(1.0,.30+.62*smoothstep(.38,.62,a*.7+b*.3),low);
    k=max(k,(1.0-smoothstep(.05,.30,p.y+.16*b))*(1.0-low*.0)*step(up,.34)*.85); // zaspa przy ścianie
    return mix(c,snowTint*(.88+.10*a+.05*b),clamp(k*snow,0.0,.97));
  }
  vec3 haze(vec3 c,vec3 p){float d=distance(p.xz,hazeEye.xz),t=clamp((d-hazeRange.x)/(hazeRange.y-hazeRange.x),0.0,1.0);t=t*t*(3.0-2.0*t);float a=t*hazeRange.z*(1.0-.25*smoothstep(6.0,30.0,p.y));float m=hazeMist*(1.0-exp(-max(d-35.0,0.0)*.0075))*exp(-max(p.y,0.0)*.10);a=1.0-(1.0-a)*(1.0-m);float w=pow(max(0.0,dot(normalize(p.xz-hazeEye.xz+1e-4),normalize(sunDirW.xz))),6.0)*sunK;return mix(c,hazeColor*mix(vec3(1.0),sunTone*1.10,w*.7),mix(a,1.0,smoothstep(.86,1.0,t)*min(1.0,hazeRange.z*1.3)));}
`;
// seenAt: xy = środek poprzedniego miasta, z = jego promień, w = postęp animacji 0–1
export const GROW=`uniform vec4 seenAt;
  // pierwsze miasto: bliższe obiekty pierwsze; kolejne: tylko pas, którego wcześniej nie było, z miękkim brzegiem
  float grown(vec2 p,float part){float d=distance(p,seenAt.xy),r=seenAt.z*part;
    float k=smoothstep(0.0,1.0,clamp(seenAt.w*1.6-min(d/520.0,1.0)*.6,0.0,1.0));
    return seenAt.z>1.0?max(smoothstep(0.0,1.0,seenAt.w),1.0-smoothstep(r-45.0,r,d)):k;}
  float risen(float g){return seenAt.z>1.0?1.0:g;}
`;
export const LAMPS=6; // ile latarni naraz oświetla ściany
let shared=null;
/** cut: odmiana z otworem na auto. Osobna, bo samo „discard” w shaderze wyłącza na telefonie odrzucanie zasłoniętych ścian. */
export function facadeMaterial(haze,cut=null){
  shared||=draw(); // jedna tekstura na całe działanie aplikacji
  return new THREE.ShaderMaterial({side:THREE.DoubleSide,
    uniforms:cut?cut.uniforms:{...haze,atlas:{value:shared},ambient:{value:new THREE.Color('#ffffff')},sunColor:{value:new THREE.Color('#ffffff')},sunDir:{value:new THREE.Vector3(-.45,.75,.48).normalize()},
      sky:{value:new THREE.Color('#a9c4dd')},night:{value:0},eye:{value:new THREE.Vector3(0,6,0)},
      lamps:{value:Array.from({length:LAMPS},()=>new THREE.Vector4(0,6.8,0,0))}},
    vertexShader:GROW+`varying float vGrow;attribute vec3 wall;attribute vec3 trim;attribute vec2 met;varying vec2 vMet;attribute vec4 info; // met: metry wzdłuż ściany i w górę; info: warstwa, ziarno, udział świateł, mnożnik
      varying vec2 vUv;varying vec3 vWall;varying vec3 vTrim;varying vec4 vInfo;varying vec3 vP;
      void main(){vUv=uv;vWall=wall;vTrim=trim;vInfo=info;vMet=met;vP=position;vGrow=grown(position.xz,1.0);gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,position.y*risen(vGrow),position.z,1.0);}`,
    fragmentShader:'precision highp float;varying float vGrow;'+HAZE+`
      uniform sampler2DArray atlas;uniform vec3 ambient;uniform vec3 sunColor;uniform vec3 sunDir;uniform vec3 sky;uniform float night;uniform vec3 eye;uniform vec4 lamps[${LAMPS}];
      varying vec2 vUv;varying vec2 vMet;varying vec3 vWall;varying vec3 vTrim;varying vec4 vInfo;varying vec3 vP;
      float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
      float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      void main(){${cut?'\n        if(cutAway(vP,gl_FragCoord.xy))discard;':''}
        float layer=floor(vInfo.x+.5);
        vec3 view=normalize(eye-vP),n=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(n,view)<0.0)n=-n;
        float dist=distance(eye,vP),near=1.0-smoothstep(45.0,80.0,dist);
        // kierunki „w prawo” i „w górę” na powierzchni, z pochodnych metrów
        vec3 px=dFdx(vP),py=dFdy(vP);vec2 mx=dFdx(vMet),my=dFdy(vMet);float det=mx.x*my.y-my.x*mx.y,sg=det<0.0?-1.0:1.0;
        vec3 T=(px*my.y-py*mx.y)*sg,B=(py*mx.x-px*my.x)*sg;T/=max(length(T),1e-6);B/=max(length(B),1e-6);
        vec4 t=texture(atlas,vec3(vUv,layer));
        float reveal=0.0;
        if(near>.01&&layer<${SHOP}.5&&t.g<.5&&vInfo.w<1.0005){ // (balustrada balkonu, mnożnik 1,001, zostaje płaska) okno leży 18 cm za licem ściany: z boku widać glif
          vec2 perM=vec2(length(vec2(dFdx(vUv.x),dFdy(vUv.x)))/max(length(vec2(mx.x,my.x)),1e-5),length(vec2(dFdx(vUv.y),dFdy(vUv.y)))/max(length(vec2(mx.y,my.y)),1e-5));
          vec2 deep=vec2(dot(view,T),dot(view,B))/max(.28,dot(view,n))*.18*near*perM;
          vec4 t2=textureGrad(atlas,vec3(vUv-deep,layer),dFdx(vUv),dFdy(vUv));reveal=smoothstep(.45,.75,t2.g);t=mix(t2,vec4(.60,1.0,0.0,0.0),reveal);
        }
        float light=t.r*1.275;light*=light;
        float wall=t.g,glass=t.b,trim=clamp(1.0-wall-glass,0.0,1.0);
        // brud i przebarwienia tynku w skali świata
        vec2 q=vec2(vP.x+vP.z,vP.y);
        float dirt=mix(1.0,.88+.17*noise(q*vec2(.55,.35))+.07*noise(q*vec2(2.6,.28))-.10*smoothstep(.45,.85,noise(vec2(q.x*1.9,q.y*.10)))-.12*(1.0-smoothstep(.2,1.6,vP.y+.7*noise(q*1.3))),wall);
        // faktura materiału ze zdjęcia; kolor ściany zostaje z danych
        float kind=floor(layer/3.0),sd=floor(vInfo.y+.5);bool roof=layer>${SHOP}.5&&layer<${SHOP+2}.5,tile=layer>${SHOP}.5&&layer<${SHOP+1}.5;
        bool brick=kind<.5||layer>${SHOP+3}.5||(kind<1.5&&vWall.r>3.0*vWall.b&&vWall.r>1.9*vWall.g);
        vec4 m;vec3 mortar=vec3(0.0);
        if(tile){m=mat(${MAT.dach}.0,vMet,vec2(3.3,3.9));light=mix(light,.80*(.70+.36*m.w),matsOn);}
        else if(roof)m=mat(${MAT.beton}.0,vMet,vec2(4.0,2.0));
        else if(brick){m=mat(sd<500.0?${MAT.cegla}.0:${MAT.cegla2}.0,vMet,sd<500.0?vec2(1.25):vec2(1.85));mortar=vec3(1.0-smoothstep(.18,.42,m.w))*matsOn*wall;}
        else if(kind==${NAMES.indexOf('plyta')}.0||kind==${NAMES.indexOf('hala')}.0||kind==${NAMES.indexOf('market')}.0)m=mat(${MAT.beton}.0,vMet,vec2(3.2,1.6));
        else m=mat(mod(sd,3.0)<.5?${MAT.tynk2}.0:${MAT.tynk}.0,vMet,mod(sd,3.0)<.5?vec2(2.2):vec2(3.0,1.5));
        float body=wall+trim*.45;vec2 tilt=m.xy*body*(1.0-smoothstep(25.0,90.0,dist)*.7)*(brick||tile?.9:.55);
        vec3 N=normalize(n+T*tilt.x+B*tilt.y);light*=mix(1.0,m.z,body*(brick||tile?1.0:.62));
        // AO: styk z chodnikiem (ciasne i szerokie)
        float ao=(.5+.5*smoothstep(0.0,.9,vP.y))*(.8+.2*smoothstep(0.0,4.0,vP.y));
        vec3 base=brick?mix(vWall,vec3(dot(vWall,vec3(.3,.5,.2)))*vec3(1.12,1.0,.92),.20*matsOn):vWall;
        vec3 albedo=(mix(base,vec3(dot(vWall,vec3(.4,.4,.2))*1.5+.06),mortar*.75)*wall+vTrim*trim)*light*dirt*vInfo.w;
        vec3 lit=ambient*(.72+.28*n.y+.30*dot(N-n,vec3(.25,.9,.2)))*ao+sunColor*max(0.0,dot(N,sunDirW))*smoothstep(-.02,.06,dot(n,sunDirW))*mix(1.0,min(sunlit(vP+n*.25,.35),1.0),sunK)*(1.0+.55*sunK)-ambient*.16*sunK;
        // najbliższe latarnie: tylko nocą
        vec3 lampLight=vec3(0.0);
        if(night>.05)for(int i=0;i<${LAMPS};i++){vec3 d=lamps[i].xyz-vP;float r2=dot(d,d);lampLight+=lamps[i].w*(.25+.75*max(0.0,dot(n,d*inversesqrt(r2))))/(1.0+r2*.035);}
        lit+=lampLight*vec3(1.0,.7,.38)*.95*ao;
        vec3 c=albedo*lit*(layer>${SHOP}.5?1.0-.5*night:1.0); // dachy nocą prawie czarne
        // szyba: gładka, odbija niebo tym mocniej, im bardziej z boku patrzymy
        float fres=.06+.6*pow(1.0-max(0.0,dot(n,view)),4.0);
        vec2 pane=floor(vec2(vUv.x*8.0,vUv.y));vec3 gn=normalize(n+T*(h2(pane+sd)-.5)*.05+B*(h2(pane.yx+sd*1.7)-.5)*.035); // każda szyba wisi odrobinę inaczej
        vec3 rv=reflect(-view,gn);float az=atan(rv.z,rv.x),hill=.07+.16*noise(vec2(az*9.0,3.0))+.07*noise(vec2(az*31.0,8.0)),up=smoothstep(hill-.05,hill+.06,rv.y);
        vec3 over=mix(hazeColor,sky*.95,smoothstep(.05,.6,rv.y)),mirror=mix(over*.30,over,up);mirror=mix(mirror,vec3(dot(mirror,vec3(.33))),night*.7); // niebo, a niżej ciemny zarys zabudowy po drugiej stronie
        vec3 inside=vec3(.014,.018,.022)+vec3(.30,.29,.27)*t.a*t.a*step(.35,h2(floor(vec2(vUv.x*4.0,vUv.y))+sd*.37))*.55; // firanki widoczne za dnia
        c+=glass*(inside*lit*(1.0-fres)+mirror*(fres*1.3+.36*light)*(1.0-.86*night));
        if(sunK>.02&&glass>.3)c+=glass*sunTone*pow(max(0.0,dot(rv,sunDirW)),420.0)*6.0*sunK*sunlit(vP+n*.25,.35);
        // każde okno każdego budynku losuje osobno, czy się świeci i jaką ma barwę
        vec2 cell=floor(vec2(vUv.x*4.0,vUv.y));
        float r=hash(vec3(cell,floor(vInfo.y+.5))),on=step(r,vInfo.z*night),hue=fract(r*57.0);
        if(on*glass>.02){
          // wnętrze leży głębiej niż szyba: przesuwa się, gdy przejeżdżamy obok
          vec3 side=normalize(vec3(n.z,0.0,-n.x)+vec3(1e-4,0.0,0.0));vec2 par=vec2(dot(view,side),view.y)/max(.35,dot(view,n))*vec2(.012,.03);
          float inner=mix(t.a,texture(atlas,vec3(vUv-par,layer)).a,.6);
          vec3 lamp=hue>.9?vec3(.75,.86,1.0):mix(vec3(1.0,.4,.1),vec3(1.0,.6,.24),hue);
          c+=lamp*glass*(.1+.95*inner*inner)*(.7+.45*hue);
        }
        c=snowy(c,vP,layer>${SHOP}.5?max(abs(n.y),.0):n.y*.9);
        gl_FragColor=vec4(mix(hazeColor,haze(c,vP),vGrow),1.0);
        #include <colorspace_fragment>
      }`});
}
/** Zbiera ściany w jedną siatkę. */
export function facadeMesh(){
  const pos=[],uv=[],wall=[],trim=[],info=[],met=[];
  return {
    quad(a,b,y0,y1,u0,u1,v1,layer,W_,T,seed,lit,shade,v0=0){
      const m0=(seed*7.3+Math.abs(a[0]*3.1+a[1]*1.7))%40,m1=m0+Math.hypot(b[0]-a[0],b[1]-a[1]);
      for(const [p,y,s,t] of [[a,y0,u0,v0],[b,y0,u1,v0],[b,y1,u1,v1],[a,y0,u0,v0],[b,y1,u1,v1],[a,y1,u0,v1]]){pos.push(p[0],y,p[1]);met.push(p===a?m0:m1,y);uv.push(s,t);wall.push(W_.r,W_.g,W_.b);trim.push(T.r,T.g,T.b);info.push(layer,seed,lit,shade)}
    },
    // wycinek rysunku elewacji wysunięty przed ścianę (balustrada balkonu)
    panel(a,b,y0,y1,u0,u1,v0,v1,layer,W_,T,seed,lit){
      const m=Math.hypot(b[0]-a[0],b[1]-a[1]);
      for(const [p,y,s,t,k] of [[a,y0,u0,v0,0],[b,y0,u1,v0,m],[b,y1,u1,v1,m],[a,y0,u0,v0,0],[b,y1,u1,v1,m],[a,y1,u0,v1,0]]){pos.push(p[0],y,p[1]);met.push(k,y);uv.push(s,t);wall.push(W_.r,W_.g,W_.b);trim.push(T.r,T.g,T.b);info.push(layer,seed,lit,1.001)}
    },
    // połać albo dowolny wielokąt wypukły: p [[x,y,z]...], uv w jednostkach tekstury
    face(p,st,layer,W_,seed=0,shade=1){
      // metry na powierzchni: w prawo poziomo (wzdłuż okapu), w górę po spadku
      let nx=0,ny=0,nz=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];nx+=(a[1]-b[1])*(a[2]+b[2]);ny+=(a[2]-b[2])*(a[0]+b[0]);nz+=(a[0]-b[0])*(a[1]+b[1])}
      const nl=Math.hypot(nx,ny,nz)||1;nx/=nl;ny/=nl;nz/=nl;if(ny<0){nx=-nx;ny=-ny;nz=-nz}const hl=Math.hypot(nx,nz),tx=hl>.02?nz/hl:1,tz=hl>.02?-nx/hl:0,bx=ny*tz,by=nz*tx-nx*tz,bz=-ny*tx,k=by<0?-1:1;
      for(let i=1;i<p.length-1;i++)for(const j of [0,i,i+1]){met.push(p[j][0]*tx+p[j][2]*tz,(p[j][0]*bx+p[j][1]*by+p[j][2]*bz)*k);pos.push(...p[j]);uv.push(...st[j]);wall.push(W_.r,W_.g,W_.b);trim.push(W_.r,W_.g,W_.b);info.push(layer,seed,0,shade)}
    },
    get count(){return pos.length/9},
    *meshSteps(haze){
      const g=new THREE.BufferGeometry();
      for(const [n,d,s] of [['position',pos,3],['uv',uv,2],['wall',wall,3],['trim',trim,3],['info',info,4],['met',met,2]]){g.setAttribute(n,new THREE.Float32BufferAttribute(d,s));yield}
      const m=new THREE.Mesh(g,facadeMaterial(haze));m.frustumCulled=false;return m;
    }
  };
}
