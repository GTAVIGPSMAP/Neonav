// Lektor: treść i moment komunikatów. Bez DOM i mapy; wszystko pochodzi z danych trasy, niczego nie dopowiadamy.
import {lanesOf} from './drive-ui.js?v=153';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ORD=['','pierwszym','drugim','trzecim','czwartym','piątym','szóstym','siódmym','ósmym'];
/** „300 metrów”, „półtora kilometra”, „5 kilometrów” */
export function farText(m){
  if(m<950){const r=m<100?Math.max(10,Math.round(m/10)*10):m<300?Math.round(m/50)*50:Math.round(m/100)*100;if(r<950)return r+' metrów'}
  if(m<1250)return 'kilometr';if(m<1750)return 'półtora kilometra';
  const k=Math.round(m/1000),t=k%10,h=k%100;return `${k} ${t>1&&t<5&&!(h>11&&h<15)?'kilometry':'kilometrów'}`;
}
const refs=t=>String(t||'').split(/[;,/]/).map(s=>s.trim().replace(/^([ASE])\s+(?=\d)/,'$1')).filter(Boolean);
/** „na A4”, „na drogę 78”; drogi europejskie tylko, gdy nie ma krajowego numeru */
function refText(list){
  const own=list.find(r=>/^[AS]\d/.test(r))||list.find(r=>/^(DK|DW)?\s?\d{1,3}$/.test(r));if(own)return /^[AS]\d/.test(own)?own.replace(/\s/g,''):'drogę '+own.replace(/\D/g,'');
  return list.find(r=>/^E\s?\d+$/.test(r))?.replace(/\s/g,'')||'';
}
/** Tablica kierunkowa z danych: {road, towns}. */
export function signOf(step){
  const d=String(step.destinations||''),cut=d.indexOf(':'),isRef=s=>/^([A-Z]{1,2}\s?)?\d+[a-z]?$/.test(s);
  const head=cut>=0?refs(d.slice(0,cut)):[],tail=refs(cut>=0?d.slice(cut+1):d);
  return {road:refText([...head,...tail.filter(isRef)]),towns:tail.filter(t=>!isRef(t)).slice(0,2)};
}
/** Dokąd prowadzi skręt: numer drogi albo nazwa ulicy, bez odmiany nazw własnych. */
export function targetText(step,long=true){
  const s=signOf(step),own=refText(refs(step.ref)),major=/^[AS]\d/.test(own),road=s.road&&(!own||/^[AS]\d/.test(s.road))?s.road:major||!step.name?own:'';
  const name=!road&&step.name&&!/^\d/.test(step.name)?step.name:'';
  return (road?' na '+road:name?', '+name:'')+(long&&s.towns.length?', kierunek '+s.towns.join(', '):'');
}
/** Co zrobić, bez odległości; '' gdy nie ma czego mówić. */
export function doText(step,last=true){
  const {type='',modifier='',exit=0}=step.maneuver||{},side=/left/.test(modifier)?'lewo':/right/.test(modifier)?'prawo':'';
  if(type==='arrive')return (last?'cel podróży':'przystanek')+(side?side==='lewo'?' będzie po lewej stronie':' będzie po prawej stronie':'');
  if(/^(new name|notification|depart)$/.test(type))return '';
  if(/^(roundabout|rotary)$/.test(type))return ORD[exit]?`na rondzie zjedź ${ORD[exit]} zjazdem`:'wjedź na rondo';
  if(modifier==='uturn')return 'zawróć';
  if(/^exit /.test(type))return 'zjedź z ronda';
  const on=type==='roundabout turn'?'na rondzie ':'';
  if(!side)return type==='continue'?'':on+'jedź prosto';
  if(type==='on ramp')return 'wjedź w '+side;if(type==='off ramp')return 'zjedź w '+side;if(type==='merge')return 'włącz się do ruchu w '+side;
  if(type==='fork'||type==='continue'&&/slight/.test(modifier))return 'trzymaj się '+(side==='lewo'?'lewej':'prawej')+' strony';
  return on+(/sharp/.test(modifier)?'skręć ostro w ':/slight/.test(modifier)?'skręć lekko w ':type==='end of road'?'na końcu drogi skręć w ':'skręć w ')+side;
}
/** „zajmij prawy pas”, gdy dane pokazują, że część pasów nie prowadzi do skrętu. */
export function laneText(step){
  const l=lanesOf(step),use=l.map((x,i)=>x.use?i:-1).filter(i=>i>=0),n=use.length;
  if(!n||n===l.length||use[n-1]-use[0]!==n-1)return '';
  const left=use[0]===0,right=use[n-1]===l.length-1;
  if(n===1)return left?'zajmij lewy pas':right?'zajmij prawy pas':l.length===3?'zajmij środkowy pas':use[0]===1?'zajmij drugi pas od lewej':use[0]===l.length-2?'zajmij drugi pas od prawej':'';
  return n<=3&&(left||right)?`jedź jednym z ${n===2?'dwóch':'trzech'} ${left?'lewych':'prawych'} pasów`:!left&&!right?'zajmij jeden ze środkowych pasów':'';
}
const cap=s=>s.replace(/^./,c=>c.toUpperCase());
const keyOf=s=>(s.maneuver.location?.map(v=>v.toFixed(4)).join('/')||Math.round(s.at))+s.maneuver.type;
/** Zwraca {text, queue} albo null. Każdy manewr ma najwyżej: zapowiedź z trasy szybkiego ruchu, przygotowanie, komunikat w miejscu skrętu. */
export function createGuide(){
  let said=new Map();
  return {
    reset(){said=new Map()},
    next({steps,step,toTurn,speed,car,warn,now}){
      const i=steps.indexOf(step),last=i===steps.length-1,act=doText(step,last),key=keyOf(step),was=said.get(key)??-1;
      const near=car?clamp(speed*5,40,150):now,prep=car?clamp(speed*20,200,800):warn,early=car&&speed>22&&/ramp|fork/.test(step.maneuver.type)?2200:0;
      const stage=toTurn<near?3:toTurn<prep?2:toTurn<early&&toTurn>1300?1:0;
      if(stage<=was)return null;said.set(key,stage);
      if(!stage)return car&&toTurn>2000?{text:`Jedź prosto przez ${farText(toTurn)}`,queue:true}:null;
      if(!act)return null;
      const arrive=step.maneuver.type==='arrive';if(stage===3&&(arrive&&last||was===2&&toTurn<15))return null;
      const full=act+(arrive?'':targetText(step,stage<3||was<2));
      if(stage===3&&was>=2)return {text:cap(act+targetText(step,false)),queue:false};
      // dwa manewry blisko siebie zapowiadamy razem, bo na drugi osobny komunikat może nie być czasu
      let j=i+1;while(j<steps.length&&!doText(steps[j],j===steps.length-1)&&j<steps.length-1)j++;
      const after=stage>1&&!arrive?steps[j]:null,gap=after?after.at-step.at:Infinity,then=after&&after.maneuver.type!=='arrive'&&gap<clamp(speed*8,60,200)?doText(after,false):'';if(then)said.set(keyOf(after),2); // drugi raz powiemy dopiero na miejscu
      const lane=stage===2&&car?laneText(step):'',start=stage===3?'':`Za ${farText(toTurn)} `;
      return {text:cap(start+full)+(then?`, potem od razu ${then}`:'')+(lane?`. ${cap(lane)}`:''),queue:false};
    }
  };
}
/** Najlepszy polski głos w urządzeniu; ulepszone wersje mają w nazwie dopisek. */
export function polishVoices(list){
  const rate=v=>(/premium/i.test(v.name+v.voiceURI)?4:/enhanced|ulepszon|natural/i.test(v.name+v.voiceURI)?3:0)+(v.localService?1:0)-(/compact|espeak/i.test(v.name+v.voiceURI)?1:0);
  return (list||[]).filter(v=>/^pl([-_]|$)/i.test(v.lang)).sort((a,b)=>rate(b)-rate(a));
}
