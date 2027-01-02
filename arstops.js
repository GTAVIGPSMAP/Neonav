// Tablica odjazdów w kamerze: celujesz w przystanek, widzisz najbliższe kursy.
import {aim} from './transit.js?v=153';
const SIGN={0:'TRAM',1:'METRO',2:'KOLEJ',3:'BUS'};
export const whenText=(at,now)=>{const m=Math.floor((at-now)/6e4);return m<1?'teraz':m<60?m+' min':new Date(at).toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'})};
export const lateText=d=>d.delay===null?'':Math.abs(d.delay)<60?'na czas':Math.round(Math.abs(d.delay)/60)+(d.delay>0?' min później':' min wcześniej');
export function initStops({host,transit,fmt}){
  const el=document.createElement('button');el.id='arStop';el.hidden=true;host.append(el);const n=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};
  let stops=[],asked=0,from=null,busy=false,cur=null,since=0,cand=null,data=null,dataAt=0,drawn='',skip=new Set(),list=[],error='';
  // kolejny przystanek z tych, które są w tym samym kierunku (np. po drugiej stronie ulicy)
  el.onclick=()=>{const i=list.findIndex(x=>x.stop.id===cur?.id),next=list[(i+1)%list.length];if(!next||next.stop.id===cur?.id)return;skip=new Set(list.filter(x=>x!==next).map(x=>x.stop.id));setCur(next.stop)};
  const setCur=s=>{cur=s;data=null;dataAt=0;drawn='';if(s)load(s);draw()};
  async function load(s){dataAt=Date.now();try{const r=await transit.departures(s);if(cur?.id===s.id){data=r;error='';draw()}}catch(e){if(cur?.id===s.id){error='Nie udało się pobrać rozkładu';draw()}}}
  function draw(){
    const now=Date.now(),hit=list.find(x=>x.stop.id===cur?.id),rows=(data?.list||[]).filter(d=>d.at>now-45e3).slice(0,4),key=cur?JSON.stringify([cur.id,hit&&Math.round(hit.d/5),rows.map(d=>[d.line,d.head,whenText(d.at,now),d.delay]),error,list.length,!!data]):'';
    if(key===drawn)return;drawn=key;el.hidden=!cur;el.textContent='';if(!cur)return;
    const h=n('header'),t=n('span');t.append(n('b','',cur.name),n('small','',hit?.here?'Jesteś przy przystanku':hit?'ok. '+fmt(hit.d):''));h.append(n('i','',cur.region&&data?.list.length&&data.list.every(d=>/^T\d/.test(d.line))?'TRAM':SIGN[cur.kind]||'BUS'),t);el.append(h);
    if(!data)el.append(n('p','',error||'Wczytuję odjazdy…'));else if(!rows.length)el.append(n('p','',data.stale?'Rozkład na dziś nie jest jeszcze pobrany':'Brak odjazdów w najbliższych godzinach'));
    for(const d of rows){const r=n('div','run'),m=n('span','');m.append(n('b','',d.head));const l=lateText(d);if(l)m.append(n('small',d.delay>=120?'late':'live',l));r.append(n('i','',d.line),m,n('strong','',whenText(d.at,now)));el.append(r)}
    if(data)el.append(n('footer','',(rows.some(d=>d.delay!==null)?'Opóźnienia na żywo':'Według rozkładu')+(list.length>1?' · dotknij, aby zmienić przystanek':'')));
  }
  /** Co klatkę. pos: wygładzony GPS, face: kierunek kamery. Zwraca przystanki w okolicy do narysowania. */
  function tick({pos,face,acc=10,dt,quiet=false}){
    const now=Date.now(),moved=from?Math.hypot((pos[0]-from[0])*70000,(pos[1]-from[1])*111000):1e9;
    if(!busy&&now-asked>4000&&(moved>40||!stops.length&&now-asked>20000)){busy=true;asked=now;transit.near(pos).then(s=>{stops=s;from=pos.slice()},()=>{}).finally(()=>{busy=false})}
    list=quiet?[]:aim(stops,pos,face,acc);if(!list.length)skip.clear();const free=list.filter(x=>!skip.has(x.stop.id)),best=free[0]||list[0],mine=list.find(x=>x.stop.id===cur?.id);
    const want=mine&&(!best||mine.score<best.score+.3)?mine.stop:best?.stop||null; // drżenie ręki nie przełącza tablicy
    if(want?.id!==cur?.id){if(cand!==(want?.id||'')){cand=want?.id||'';since=0}since+=dt;if(since>(want?.id?.length?.25:1.2))setCur(want)}else cand=null;
    if(cur&&now-dataAt>2e4)load(cur);draw();return stops;
  }
  return {tick,get current(){return cur},reset(){cur=null;drawn='';data=null;list=[];from=null;asked=0;el.hidden=true}};
}
