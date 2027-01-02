// Spina rdzeń (core/ → lib/) z mapą: licznik z limitem.
import {createCounter} from './hud.js?v=151';
import {createSpeedometer,limitAt} from './lib/drive/speed.js';
import {speedLimitsFromLegs} from './lib/adapters/mapbox.js';
import {limitFromOsm} from './lib/adapters/osm.js';

export {speedLimitsFromLegs};
const $=id=>document.getElementById(id);
const stored=(k,d)=>{try{return localStorage.getItem(k)??d}catch(e){return d}};
const store=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};

/** get() → {car, speed, pos, heading, along (m trasy lub null), limits, elements (OSM)} */
export function initLimit(get){
  const read=createSpeedometer();
  let sound=stored('navBeep','1')==='1',audio=null,held=null,heldAt=0;
  const label=()=>{$('beep').setAttribute('role','switch');$('beep').setAttribute('aria-checked',sound)};
  label();
  $('beep').onclick=()=>{sound=!sound;store('navBeep',sound?'1':'0');label()};
  // iOS pozwala grać dopiero po dotknięciu ekranu
  addEventListener('pointerdown',()=>{try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume()}catch(e){}},{capture:true});
  function beep(){
    if(!audio||audio.state!=='running')return;
    for(const t of [0,.18]){const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=880;g.gain.value=.15;o.connect(g).connect(audio.destination);o.start(audio.currentTime+t);o.stop(audio.currentTime+t+.11)}
  }
  const count=createCounter($('kmh'));
  setInterval(()=>{
    const s=get(),now=Date.now();
    let limit=null;
    if(s.car){
      limit=s.along!==null?limitAt(s.limits,s.along):null;
      if(limit===null){limit=limitFromOsm(s.elements,s.pos,s.heading);if(limit!==null&&s.adjust)limit=s.adjust(limit)} // na trasie limity są już przeliczone na ciężarówkę
      // na skrzyżowaniu limit nie znika od razu
      if(limit!==null){held=limit;heldAt=now}else if(held!==null&&now-heldAt<4000&&s.along===null)limit=held;
    }
    const r=read(s.speed,limit,now);
    count(r.kmh);
    $('limit').hidden=limit===null;$('limit').textContent=limit??'';
    document.body.classList.toggle('hasLimit',limit!==null);
    $('speed').dataset.level=r.level;$('limit').classList.toggle('over',r.level==='over');
    if(r.beep&&sound)beep();
  },500);
}
