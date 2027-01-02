// Jedno miejsce, w którym zapada decyzja o wysokości i materiale budynku. Zero losowości: te same dane = ten sam wynik.
//   verified_high   wysokość z danych, powyżej highFrom
//   verified_low    wysokość z danych, niski
//   unverified_flat brak potwierdzenia: niska, matowa, szara bryła bez okien
import {CONFIG} from '../config.js?v=153';
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return n>0&&n<400?n:0};
const HOME=/^(house|detached|semidetached_house|bungalow|farm|cabin|terrace|residential|dormitory|yes|)$/; // mieszkalne albo bez rodzaju
/** b: {tags, h, levels, measured, src, hsrc, type, area} → {mode, h, levels, windows, usedFallback, source, reason} */
export function verifyBuilding({tags={},h=0,levels=0,measured=false,src='osm',hsrc='',type='',area=0},R=CONFIG.heights){
  const low=(reason,v)=>({mode:'unverified_flat',h:v??(area<R.smallArea?R.small:R.flat),levels:0,windows:false,usedFallback:true,source:'brak',reason});
  if(src==='mapbox')return low('kafel Mapbox nie mówi, skąd ma wysokość');
  const floors=num(tags['building:levels'])||num(levels),tagged=num(tags.height),given=num(h),source=measured?'lidar':hsrc||src;
  const v=measured?given:tagged||(floors?floors*R.floor:given);
  if(!v)return low('brak height i building:levels');
  // zabudowa mieszkaniowa: wysoko tylko z rodzajem i liczbą pięter. Bez rodzaju w danych wystarczą piętra; pomiar z lidaru zawsze
  const kind=tags.building&&tags.building!=='yes'?tags.building:type==='yes'?'':type;
  if(v>R.capHome&&!measured&&HOME.test(kind)&&!(kind===''&&floors))return {...low('wysokość '+v.toFixed(1)+' m bez building=apartments i building:levels',R.capHome),source};
  if(v>R.capHome&&!measured&&kind==='apartments'&&!floors)return {...low('apartments bez building:levels',R.capHome),source};
  // na życzenie kierowcy: piętra wyliczone ze zmierzonej wysokości; to wygląd, w diagnostyce levels zostaje puste
  const drawn=R.windowsFromHeight&&measured&&!floors&&v>R.highFrom&&area<R.bigArea*4&&!/church|chapel|cathedral|industrial|warehouse|silo|tower|chimney|storage|greenhouse/.test(kind+type)?Math.max(2,Math.round((v-.6)/3.1)):0;
  if(drawn)return {mode:'verified_high',h:v,levels:drawn,windows:true,usedFallback:false,guessedLevels:true,source,reason:'piętra wyliczone z wysokości'};
  const mode=v>R.highFrom?'verified_high':'verified_low';
  return {mode,h:v,levels:floors,windows:!!floors||mode==='verified_low'&&area<R.bigArea,usedFallback:false,source,reason:''};
}
