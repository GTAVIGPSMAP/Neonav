// Radar: strzałka auta ze stożkiem widzenia i kolory małej mapy dla dnia i nocy.
import {CONFIG} from './config.js?v=151';
export function radarMarker(){
  const el=document.createElement('div');el.className='me';
  el.innerHTML='<svg viewBox="-40 -40 80 80" width="80" height="80" aria-hidden="true">'
    +'<defs><radialGradient id="cone" cx="0" cy="0" r="38" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="var(--radar-cone)" stop-opacity=".5"/><stop offset="1" stop-color="var(--radar-cone)" stop-opacity="0"/></radialGradient></defs>'
    +'<path d="M0 0 L-21 -32 A38 38 0 0 1 21 -32 Z" fill="url(#cone)"/>'
    +'<path d="M0 -10 L7.5 8 L0 4 L-7.5 8 Z" fill="var(--ui-accent)" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';
  return el;
}
export function paintRadar(map,theme){
  const c=CONFIG.radarTheme[theme];
  let layers;
  try{layers=map.getStyle()?.layers}catch(e){return false} // styl jeszcze się ładuje: pomalujemy po style.load
  const main=['motorway','motorway_link','trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary'];
  for(const l of layers||[]){
    const id=l.id,put=(k,v)=>{try{map.setPaintProperty(id,k,v)}catch(e){}};
    if(id==='trail'||/^jam-/.test(id))continue;
    if(id==='route'){put('line-color',c.route);continue}
    if(id==='route-casing'){put('line-color',c.routeCasing);continue}
    if(l.type==='background'){put('background-color',c.land);put('background-opacity',c.landOpacity)}
    else if(l.type==='line'&&/road|bridge|tunnel/.test(id))put('line-color',/case|casing/.test(id)?c.casing:['match',['get','class'],main,c.mainRoad,c.road]);
    else if(l.type==='line')put('line-color',/water/.test(id)?c.water:c.casing); // cieki i granice bez własnych barw
    else if(l.type==='fill'){
      if(/water/.test(id))put('fill-color',c.water);
      else if(/building/.test(id)){put('fill-color',c.building);put('fill-outline-color',c.building)}
      else if(/park|green|landuse|landcover/.test(id))put('fill-color',c.park);
      else put('fill-opacity',0);
    }else if(l.type==='symbol')try{map.setLayoutProperty(id,'visibility','none')}catch(e){}
  }
  return true;
}
