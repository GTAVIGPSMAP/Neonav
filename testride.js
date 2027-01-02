// Prędkość jazdy próbnej: jak rozsądny kierowca. Jedzie tyle, ile wolno, zwalnia przed łukiem, skrętem i niższym ograniczeniem. Czysta logika.
/** Limit w km/h w miejscu d albo null. */
const limitAt=(limits,d)=>limits?.find(s=>d>=s.fromAlong&&d<s.toAlong)?.kmh??null;
/** Ile wolno jechać przez sam manewr [m/s]. */
export function turnSpeed(step){
  const m=step?.maneuver?.modifier||'',t=step?.maneuver?.type||'';
  if(t==='arrive')return 5;if(/roundabout|rotary/.test(t))return 6.5;if(/^(depart|merge|new name|notification)$/.test(t))return 99;
  if(/uturn/.test(m))return 3.5;if(/ramp/.test(t))return 18;if(t==='fork')return 25;if(/sharp/.test(m))return 4.5;if(/slight/.test(m))return 13;
  return /^(left|right)$/.test(m)?6.5:99;
}
/**
 * Nowa prędkość po dt sekundach. at: miejsce na trasie, cap(d): ile pozwala łuk, fixed: stała prędkość (rower, pieszo), truck: limit dla ciężarówki.
 * fallback: ograniczenie, gdy trasa go nie zna.
 */
export function testStep(speed,dt,{at,limits=[],steps=[],total=1e9,cap=null,fixed=0,truck=null,fallback=50,bumps=[]}){
  const brake=1.9,allowed=d=>{if(fixed)return fixed;let v=limitAt(limits,d);if(!(v>0))v=fallback;if(truck)v=truck(v)||v;return Math.max(3,v/3.6-.6)};
  let goal=allowed(at);
  if(!fixed)for(let s=10;s<=320;s+=10)goal=Math.min(goal,Math.sqrt(allowed(at+s)**2+2*brake*s)); // niższe ograniczenie przed nami
  for(const q of steps){const s=q.at-at;if(s<-6)continue;if(s>320)break;if(s>=total-at-1)break;goal=Math.min(goal,Math.sqrt(Math.min(turnSpeed(q),fixed||99)**2+2*brake*Math.max(0,s-4)))}
  for(const q of bumps){const s=q-at;if(s<-5)continue;if(s>200)break;goal=Math.min(goal,Math.sqrt(6.4**2+2*brake*Math.max(0,s-4)))} // próg: ok. 23 km/h
  if(cap)goal=Math.min(goal,Math.max(3,cap(at+1)));
  const up=fixed?2.2:speed<14?2.6:speed<25?1.9:1.3;
  return Math.max(0,speed+Math.max(-3.4*dt,Math.min(up*dt,goal-speed)));
}

/** Ile milisekund klatki przeznaczyć na budowanie miasta. behind: odległość auta od środka gotowego miasta. */
export const buildShare=({frame,behind,turning,ms,turnMs,speed=0})=>Math.min(90,Math.max(turning&&behind<420?turnMs:speed>22?ms*1.7:ms,(frame||16)*(behind>420?.6:behind>330?.4:speed>22?.3:frame>60?.22:.12))); // na trasie szybkiego ruchu więcej, bo miasto kończy się po kilku sekundach
