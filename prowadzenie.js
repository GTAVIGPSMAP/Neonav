// Prowadzenie po pasach: które pasy pokazać, skąd je wziąć i kiedy o nich powiedzieć. Czysta logika, bez DOM i mapy.
import {project} from './lib/geo.js';
import {laneText} from './voice.js?v=153';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),good=l=>l.some(x=>x.active)?l.map(x=>!!x.active):l.map(x=>!!x.valid);
/** Skrzyżowania, przez które tylko przejeżdżamy, ale nie każdym pasem: [{at, lanes}] w metrach trasy. */
export function passSpots(steps,coords,cum){
  const out=[];
  steps.forEach((s,i)=>{
    const end=steps[i+1]?.at??cum.at(-1);
    for(const x of (s.intersections||[]).slice(1)){
      const l=x.lanes;if(!Array.isArray(l)||l.length<2||!x.location)continue;const ok=good(l);if(!ok.includes(true)||!ok.includes(false))continue;
      const p=project(coords,cum,x.location,s.at-30,end+30);if(p.off>25||p.along>end-25||p.along<s.at+5)continue;
      const last=out.at(-1);if(last&&p.along-last.at<45&&last.lanes.length===l.length&&good(last.lanes).join()===ok.join()){last.at=p.along;continue} // dwie jezdnie jednej krzyżówki
      out.push({at:p.along,lanes:l});
    }
  });
  return out.sort((a,b)=>a.at-b.at);
}
/** Przejazd prosto w tej samej postaci co manewr, żeby czytały go ikony, lektor i auto 3D. */
export const asStep=s=>({at:s.at,pass:true,maneuver:{type:'continue',modifier:'straight'},intersections:[{lanes:s.lanes}]});
/** Od ilu metrów pokazywać pasy: przy zjazdach z szybkiej drogi dużo wcześniej, bo na zmianę pasa potrzeba czasu. */
export const showFrom=(step,speed)=>speed>19&&/ramp|fork|merge/.test(step?.maneuver.type||'')?clamp(speed*30,500,1200):clamp(speed*18,300,500);
/** Co teraz pokazać: krok z pasami albo null. Bliższe skrzyżowanie wygrywa z dalszym manewrem. */
export function lanesNow({spots,next,at,speed}){
  const s=spots.find(q=>q.at>at+3),main=next&&next.at-at<=showFrom(next,speed)?next:null;
  if(s&&s.at-at<=clamp(speed*13,110,400)&&!(next&&next.at<=s.at))return asStep(s);
  return main;
}
/* ---------- pasy z OpenStreetMap, gdy trasa ich nie opisuje ---------- */
const NAME={left:'left',sharp_left:'sharp left',slight_left:'slight left',right:'right',sharp_right:'sharp right',slight_right:'slight right',through:'straight',none:'straight','':'straight',reverse:'uturn',merge_to_left:'straight',merge_to_right:'straight'};
const WANT={left:[['left'],['sharp left','slight left']],'sharp left':[['sharp left'],['left']],'slight left':[['slight left'],['left'],['straight']],right:[['right'],['sharp right','slight right']],'sharp right':[['sharp right'],['right']],'slight right':[['slight right'],['right'],['straight']],uturn:[['uturn'],['left']],straight:[['straight']]};
/** turns: strzałki od lewej do prawej; → lanes jak w trasie albo null, gdy opis nie rozstrzyga. */
export function lanesFromMap(turns,step){
  const m=step?.maneuver||{};if(!Array.isArray(turns)||turns.length<2||!/^(turn|end of road|fork|on ramp|off ramp|continue)$/.test(m.type||''))return null;
  const rows=turns.map(t=>t.map(x=>NAME[x]).filter(Boolean));if(!rows.some((r,i)=>r.length&&turns[i].some(x=>x&&x!=='none')))return null;
  for(const set of WANT[m.modifier||'straight']||[]){
    // „prosto” zamiast lekkiego skrętu ma sens tylko na rozwidleniu
    if(set[0]==='straight'&&m.modifier&&m.modifier!=='straight'&&m.type!=='fork')continue;
    const hit=rows.map(r=>r.find(x=>set.includes(x))||null);if(!hit.some(Boolean))continue;if(hit.every(Boolean))return null;
    return rows.map((r,i)=>({indications:r.length?r:['straight'],valid:!!hit[i],active:!!hit[i],valid_indication:hit[i]||undefined,source:'osm'}));
  }
  return null;
}
/* ---------- lektor: prosto, ale nie każdym pasem ---------- */
/** Mówimy tylko wtedy, gdy prawy pas, którym zwykle się jedzie, tu skręca. Kieszeń do skrętu w lewo widać na ekranie. */
export function passText(s){const ok=good(s.lanes);if(ok.at(-1))return '';const t=laneText(asStep(s));return t?'Jedź prosto, '+t:''}
export function createPassVoice(){
  let said=new Set();
  return {reset(){said=new Set()},next({spots,at,speed,toTurn}){
    const s=spots.find(q=>q.at>at+3);if(!s||toTurn<clamp(speed*20,200,800))return ''; // zapowiedź manewru jest ważniejsza
    const d=s.at-at,key=Math.round(s.at);if(d>clamp(speed*13,110,400)||d<clamp(speed*3,25,80)||said.has(key))return '';said.add(key);return passText(s);
  }};
}
