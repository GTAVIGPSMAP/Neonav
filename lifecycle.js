// Cykl życia nawigacji: utrata GPS, jazda na wyczucie w tunelu, wznowienie po zamknięciu aplikacji. Czysta logika.
/** Stan sygnału: none (nie było), ok, weak (chwila przerwy), lost. */
export function createSignal({weakMs=3500,lostMs=25000}={}){
  let at=null;
  return {fix(t){at=t},get last(){return at},state(now){return at===null?'none':now-at<weakMs?'ok':now-at<lostMs?'weak':'lost'}};
}
/**
 * Szacowana pozycja wzdłuż trasy, gdy GPS milczy. Po 20 s zwalniamy szacunek, po 60 s stajemy: dłuższe zgadywanie wprowadzałoby w błąd.
 * Postój to nie utrata sygnału: telefony często nie wysyłają pozycji, gdy auto stoi.
 */
export function deadReckon({along,total,speed,since,dt}){
  if(!(speed>2)||since>60000)return along;
  const k=since<20000?1:Math.max(0,1-(since-20000)/40000);
  return Math.min(total,along+speed*k*dt);
}
import {cleanStops} from './stops.js?v=153';
export const SESSION_TTL=2*36e5;
export const makeSession=({dest,name,via=[],mode},now)=>({v:1,dest,name,via,mode,t:now});
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;
export function readSession(s,now){
  if(!s||s.v!==1||!point(s.dest)||!(now-s.t<SESSION_TTL)||now<s.t-6e4)return null;
  return {dest:s.dest,name:String(s.name||'Cel').slice(0,60),via:cleanStops(s.via),mode:/^(car|bike|walk)$/.test(s.mode)?s.mode:'car'};
}
/** Ile gestów w oknie czasu: ukryte wejście do diagnostyki. */
export function createTaps(need=5,ms=3000){let list=[];return t=>{list=list.filter(x=>t-x<ms);list.push(t);if(list.length<need)return false;list=[];return true}}
