// Moje auto: czysta logika bez three.js i bez DOM. Tabela wymiarów, sprawdzanie zapisu, wymiary → opis nadwozia, prostowanie zdjęcia, szukanie kół w modelu.
// Tabela to same fakty: nazwa, lata, rodzaj nadwozia i wymiary w mm (szerokość bez lusterek). Wiersza bez źródła nie dodajemy.
// Oznaczenia źródeł (wymiary każdego wiersza sprawdzone w grudniu 2026): [P] dane producenta, [A] autotijd.be, [D] auto-data.net, [I] inne, opisane przy wierszu.
// Lata służą tylko podpowiedziom; rok końca produkcji bywa przybliżony i nie był sprawdzany osobno.
export const KINDS=[['liftback','Liftback'],['sedan','Sedan'],['kombi','Kombi'],['hatch','Hatchback'],['suv','SUV'],['volt','Elektryczne, opływowe'],['gt','Sportowe'],['pickup','Pickup'],['van','Dostawcze']];
/** Wymiary początkowe, gdy auta nie ma w tabeli: tyle mają nasze ogólne nadwozia, zaokrąglone. */
export const KIND_SIZE={liftback:[4700,1830,1470,2690],sedan:[4700,1830,1440,2750],kombi:[4860,1880,1500,2880],hatch:[4100,1780,1480,2540],suv:[4720,1920,1700,2780],volt:[4780,1880,1450,2940],gt:[4500,1930,1270,2640],pickup:[5360,1960,1860,3240],van:[5550,2010,2450,3300]};
export const MODELS=[
  // nazwa, od, do (0 = nadal), nadwozie, długość, szerokość, wysokość, rozstaw osi
  ['Skoda Octavia',2024,0,'liftback',4698,1829,1470,2686],        // [P] karta danych Skoda 06.2025 (2.0 TDI); wersja RS ma 4709 i 1455
  ['Skoda Octavia Combi',2024,0,'kombi',4698,1829,1468,2686],     // [P] karta danych Skoda 06.2025 (2.0 TDI)
  ['Skoda Octavia',2020,2024,'liftback',4689,1829,1470,2686],     // [P] komunikat Skoda, wysokość [A]
  ['Skoda Octavia Combi',2013,2017,'kombi',4659,1814,1465,2686],  // [D]
  ['Skoda Fabia',2021,0,'hatch',4108,1780,1459,2564],             // [A]
  ['Skoda Scala',2023,0,'hatch',4362,1793,1471,2649],             // [A]
  ['Skoda Superb',2024,0,'liftback',4912,1849,1481,2841],         // [A]
  ['Skoda Superb Combi',2024,0,'kombi',4902,1849,1482,2841],      // [A]
  ['Skoda Kamiq',2023,0,'suv',4241,1793,1531,2651],               // [A]
  ['Skoda Karoq',2022,0,'suv',4390,1841,1603,2638],               // [A]
  ['Skoda Kodiaq',2024,0,'suv',4758,1864,1679,2791],              // [A]
  ['Skoda Enyaq',2025,0,'suv',4658,1879,1622,2766],               // [A]
  ['Toyota Yaris',2024,0,'hatch',3940,1745,1500,2560],            // [A]
  ['Toyota Yaris Cross',2024,0,'suv',4172,1765,1595,2560],        // [A]
  ['Toyota Corolla hatchback',2023,0,'hatch',4370,1790,1460,2640],// [A]
  ['Toyota Corolla Sedan',2023,0,'sedan',4630,1780,1435,2700],    // [D]
  ['Toyota Corolla Kombi',2023,0,'kombi',4650,1790,1460,2700],    // [A]
  ['Toyota Corolla Cross',2025,0,'suv',4460,1825,1620,2640],      // [A]
  ['Toyota C-HR',2023,0,'suv',4362,1832,1558,2640],               // [A]
  ['Toyota RAV4',2022,2025,'suv',4600,1855,1685,2690],            // [A]
  ['Dacia Duster',2024,0,'suv',4343,1813,1656,2657],              // [A], szerokość bez lusterek [I] automobiledimension.com
  ['Dacia Sandero',2020,0,'hatch',4088,1753,1499,2604],           // [A]
  ['Dacia Jogger',2022,0,'kombi',4547,1784,1691,2897],            // [A]
  ['Volkswagen Golf VIII',2024,0,'hatch',4282,1789,1483,2620],    // [A]
  ['Volkswagen Golf VII',2017,2020,'hatch',4258,1799,1452,2637],  // [P] volkswagen-newsroom.com
  ['Volkswagen Golf Variant',2021,0,'kombi',4633,1789,1498,2669], // [A]
  ['Volkswagen Polo',2021,0,'hatch',4074,1751,1451,2552],         // [A]
  ['Volkswagen Passat',2019,2022,'sedan',4775,1832,1483,2786],    // [A]
  ['Volkswagen Passat Variant',2024,0,'kombi',4917,1849,1497,2841],// [A]
  ['Volkswagen T-Roc',2025,0,'suv',4373,1828,1562,2631],          // [A]
  ['Volkswagen Tiguan',2024,0,'suv',4539,1842,1660,2676],         // [A]
  ['Opel Corsa',2023,0,'hatch',4060,1765,1435,2538],              // [A]
  ['Opel Astra',2022,0,'hatch',4374,1860,1441,2675],              // [A]
  ['Opel Astra Sports Tourer',2022,0,'kombi',4639,1860,1470,2732],// [A]
  ['Opel Insignia Grand Sport',2019,2022,'liftback',4897,1863,1455,2829],// [A], szerokość bez lusterek [I] carsized.com
  ['Opel Mokka',2025,0,'suv',4150,1787,1535,2557],                // [A]
  ['Ford Fiesta',2022,2023,'hatch',4048,1735,1490,2493],          // [A]
  ['Ford Focus',2022,2025,'hatch',4382,1825,1471,2700],           // [A]
  ['Ford Focus Kombi',2022,2025,'kombi',4672,1825,1497,2700],     // [A]
  ['Ford Puma',2024,0,'suv',4186,1805,1550,2588],                 // [A]
  ['Ford Kuga',2024,0,'suv',4604,1882,1679,2711],                 // [A]
  ['Kia Ceed',2021,0,'hatch',4310,1780,1447,2650],                // [A]
  ['Kia Ceed Kombi',2024,0,'kombi',4600,1800,1465,2650],          // [A]
  ['Kia Sportage',2025,0,'suv',4540,1865,1645,2680],              // [A]
  ['Hyundai i30',2021,0,'hatch',4340,1795,1455,2650],             // [A]
  ['Hyundai Kona',2023,0,'suv',4355,1825,1585,2660],              // [A]
  ['Hyundai Tucson',2024,0,'suv',4510,1865,1650,2680],            // [A]
  ['Nissan Qashqai',2024,0,'suv',4425,1835,1625,2665],            // [I] vehiclesizes.com, rozstaw osi parkers.co.uk
  ['Audi A3 Sportback',2020,2024,'hatch',4343,1816,1449,2636],    // [A]
  ['Audi A4',2019,2024,'sedan',4762,1847,1428,2820],              // [D]
  ['Audi A6',2018,2025,'sedan',4939,1886,1457,2924],              // [I] carexpert.com.au
  ['Audi A6 Avant',2025,0,'kombi',4999,1875,1439,2927],           // [A]
  ['BMW serii 1',2024,0,'hatch',4361,1800,1459,2670],             // [A]
  ['BMW serii 3',2024,0,'sedan',4713,1827,1440,2851],             // [A]
  ['BMW serii 3 Touring',2024,0,'kombi',4713,1827,1440,2851],     // [A]
  ['BMW serii 5',2023,0,'sedan',5060,1900,1515,2995],             // [A]
  ['Mercedes Klasa C',2021,0,'sedan',4751,1820,1437,2865],        // [I] carsguide.com.au i autocentrum.pl (długość, szerokość); pakiety AMG bywają o 4 cm dłuższe
  ['Mercedes Klasa E Kombi',2023,0,'kombi',4949,1880,1469,2961],  // [A]
  ['Renault Clio',2026,0,'hatch',4116,1768,1451,2591],            // [A]
  ['Renault Captur',2024,0,'suv',4239,1797,1575,2639],            // [A]
  ['Renault Megane',2020,2024,'hatch',4359,1814,1447,2669],       // [A]
  ['Peugeot 208',2023,0,'hatch',4055,1765,1430,2540],             // [A]
  ['Peugeot 308',2025,0,'hatch',4360,1850,1460,2670],             // [A]
  ['Peugeot 308 SW',2025,0,'kombi',4640,1850,1480,2730],          // [A]
  ['Peugeot 508',2023,0,'liftback',4750,1847,1404,2793],          // [A]
  ['Citroen C3',2024,0,'hatch',4015,1755,1577,2540],              // [A]
  ['Fiat 500',2015,2024,'hatch',3571,1627,1488,2300],             // [D]
  ['Fiat Tipo',2021,0,'hatch',4368,1792,1495,2638],               // [A]
  ['Fiat Tipo Kombi',2021,0,'kombi',4571,1792,1514,2638],         // [A]
  ['Seat Ibiza',2021,0,'hatch',4059,1780,1444,2564],              // [A]
  ['Seat Leon',2020,0,'hatch',4368,1799,1456,2686],               // [A]
  ['Seat Ateca',2021,0,'suv',4381,1841,1601,2638],                // [A]
  ['Cupra Formentor',2024,0,'suv',4451,1839,1520,2679],           // [A]
  ['Suzuki Swift',2024,0,'hatch',3860,1735,1520,2450],            // [A]
  ['Mazda CX-5',2025,0,'suv',4690,1860,1695,2815],                // [A]
  ['Tesla Model 3',2023,0,'sedan',4720,1850,1440,2875],           // [A]
  ['Tesla Model Y',2025,0,'suv',4790,1920,1624,2890]              // [D]
].map(([name,from,to,body,len,width,height,base])=>({name,from,to,body,len,width,height,base}));

/* ---------- szukanie w tabeli ---------- */
const plain=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l').replace(/[^a-z0-9]+/g,' ').trim();
const ALIAS={vw:'volkswagen',merc:'mercedes',combi:'kombi',variant:'variant',estate:'kombi',octavi:'octavia'},BODY={sedan:'sedan',limuzyna:'sedan',liftback:'liftback',kombi:'kombi',avant:'kombi',touring:'kombi',hatchback:'hatch',hatch:'hatch',suv:'suv'};
/** Podpowiedzi: słowa marki i modelu muszą pasować, rok i nadwozie tylko poprawiają kolejność (Octavia „sedan” to liftback). */
export function findModels(query,limit=6){
  const words=plain(query).split(' ').filter(Boolean).map(w=>ALIAS[w]||w);if(!words.length)return [];
  const out=[];
  MODELS.forEach((m,i)=>{
    const name=plain(m.name).split(' ').map(w=>ALIAS[w]||w);let score=0,hits=0;
    for(const w of words){
      const at=name.findIndex(n=>n===w),pre=at<0?name.findIndex(n=>n.startsWith(w)):at;
      if(pre>=0){hits++;score+=at>=0?3:2;continue}
      if(/^(19|20)\d\d$/.test(w)){score+=+w>=m.from&&+w<=(m.to||9999)?2:-1;continue}
      if(BODY[w]){score+=BODY[w]===m.body?2:BODY[w]==='sedan'&&m.body==='liftback'?1:0;continue}
      return;
    }
    if(hits)out.push([score-name.length*.1-i*.001,m]);
  });
  return out.sort((a,b)=>b[0]-a[0]).slice(0,limit).map(x=>x[1]);
}
export const years=m=>m.to?`${m.from}–${m.to}`:`od ${m.from}`;

import {cleanShape} from './mojeauto-ksztalt.js?v=153';
/* ---------- zapis ---------- */
export const WHEELS=[['twin5','Podwójne ramiona'],['five','Pięć ramion'],['multi','Wieloramienne'],['y10','Ramiona Y'],['aero','Pełne, aero'],['steel','Stalowe']];
export const RIMS=[['Srebrne','#8b9197'],['Grafitowe','#4a4e53'],['Czarne','#17181a'],['Białe','#d9dbdc'],['Miedziane','#8a6242']];
/* części do wyboru; pusta wartość znaczy „jak w nadwoziu” */
export const PARTS={
  front:['Reflektory',[['slim','Wąskie'],['blade','Ostre'],['full','Listwa'],['block','Kanciaste'],['round','Okrągłe']]],
  grille:['Grill',[['mesh','Plaster miodu'],['bars','Listwy'],['wide','Szeroki'],['bold','Masywny'],['closed','Zamknięty']]],
  rear:['Tylne lampy',[['wedge','Klin'],['bar','Listwa'],['full','Cienki pas'],['line','Wąskie'],['hook','Haki'],['blocks','Okrągłe']]],
  spoiler:['Spoiler',[['none','Bez spoilera'],['roof','Dachowy'],['wing','Skrzydło']]],
  exhaust:['Wydech',[['hidden','Ukryty'],['single','Pojedynczy'],['dual','Podwójny'],['quad','Cztery końcówki']]],
  roof:['Dach',[['paint','W kolorze auta'],['black','Czarny'],['glass','Szklany']]],
  rails:['Relingi',[['no','Bez'],['yes','Z relingami']]],
  guard:['Osłony terenowe',[['no','Bez'],['yes','Czarne nakładki']]],
  caliper:['Zaciski hamulców',[['red','Czerwone'],['black','Czarne'],['yellow','Żółte'],['blue','Niebieskie'],['green','Zielone']]]
};
/** Gotowe projekty: punkt startu w kreatorze. Wszystko poza nazwą i tablicą. Obrazki: assets/garaz/projekt-*.webp. */
export const DESIGNS=[
  {id:'miejski',name:'Miejski retro',body:'hatch',paint:'#8fb7a8',wheel:'steel',rim:'#d9dbdc',parts:{front:'round',grille:'bars',rear:'blocks',spoiler:'none',exhaust:'single',roof:'black'}},
  {id:'hot',name:'Hot hatch',body:'hatch',paint:'#a8262b',wheel:'y10',rim:'#17181a',parts:{front:'blade',grille:'wide',rear:'line',spoiler:'roof',exhaust:'dual',roof:'black',caliper:'yellow'}},
  {id:'rodzinne',name:'Rodzinne kombi',body:'kombi',paint:'#24395c',wheel:'multi',rim:'#8b9197',parts:{front:'slim',grille:'bars',rear:'bar',rails:'yes',exhaust:'hidden',roof:'glass'}},
  {id:'teren',name:'Kombi w teren',body:'kombi',paint:'#5a6350',wheel:'twin5',rim:'#4a4e53',parts:{front:'block',grille:'bold',rear:'hook',rails:'yes',guard:'yes',roof:'black'}},
  {id:'limuzyna',name:'Czarna limuzyna',body:'sedan',paint:'#15171a',wheel:'multi',rim:'#8b9197',tint:true,parts:{front:'full',grille:'wide',rear:'full',exhaust:'dual',roof:'glass'}},
  {id:'tor',name:'Na tor',body:'gt',paint:'#cf6a14',wheel:'y10',rim:'#17181a',parts:{front:'blade',grille:'wide',rear:'full',spoiler:'wing',exhaust:'quad',roof:'black',caliper:'yellow'}},
  {id:'prad',name:'Na prąd',body:'volt',paint:'#e4e6e7',wheel:'aero',rim:'#4a4e53',parts:{front:'full',grille:'closed',rear:'full',spoiler:'none',exhaust:'hidden',roof:'glass',caliper:'black'}},
  {id:'wyprawa',name:'Wyprawa',body:'suv',paint:'#b5a58a',wheel:'five',rim:'#17181a',parts:{front:'block',grille:'bold',rear:'blocks',spoiler:'roof',rails:'yes',guard:'yes',roof:'black'}}
];
/** Których części nie da się wymienić w danym nadwoziu: dostawczy i pickup mają lampy w słupkach, a skrzynia i furgon nie mieszczą skrzydła. */
export const noPart=(body,k)=>body==='van'?['rear','spoiler','roof'].includes(k):body==='pickup'?['rear','spoiler','rails'].includes(k):body==='gt'?k==='rails':false;
export const cleanParts=(v,body)=>{const o={};if(v&&typeof v==='object')for(const k in PARTS)if(!noPart(body,k)&&Object.hasOwn(v,k)&&PARTS[k][1].some(x=>x[0]===v[k]))o[k]=v[k];return o};
/** Nadwozie z wymienionymi częściami. */
export function dress(B,v,body){
  const p=cleanParts(v,body),S={...B};for(const k of ['front','grille','rear','exhaust'])if(p[k])S[k]=p[k];
  if(p.spoiler){S.spoiler=p.spoiler==='roof'?B.spoiler||.13:0;S.wing=p.spoiler==='wing'?1:0}if(p.rails)S.rails=p.rails==='yes'?1:0;if(p.guard){S.cladding=p.guard==='yes'?B.cladding||1:0;S.skid=S.cladding?1:0}
  if(p.roof){S.panorama=p.roof==='glass'?1:0;S.darkRoof=p.roof==='black'}return S;
}
export const LIMITS={len:[2500,6500],width:[1300,2200],height:[1100,2900],base:[1600,4200]};
export const GLB_MAX=12*1024*1024,GLB_RAW=160*1024*1024,PHOTO_MAX=768;
const hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():null,num=(v,[a,b],d)=>typeof v==='number'&&Number.isFinite(v)?Math.round(Math.max(a,Math.min(b,v))):d;
const line=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e<>]/g,'').replace(/\s+/g,' ').trimStart().slice(0,n):'';
export const cleanPlate=v=>line(v,12).toUpperCase().replace(/[^A-Z0-9 ]/g,'').slice(0,9).trimEnd();
/** Lampa na zdjęciu: prostokąt w ułamkach tylnej ściany, liczony od środka auta (druga strona jest odbiciem). */
export function cleanLamp(v){
  if(!v||typeof v!=='object')return null;const [x0,x1,y0,y1]=['x0','x1','y0','y1'].map(k=>v[k]);if(![x0,x1,y0,y1].every(n=>typeof n==='number'&&Number.isFinite(n)))return null;
  const c=n=>Math.max(0,Math.min(1,n)),r={x0:c(Math.min(x0,x1)),x1:c(Math.max(x0,x1)),y0:c(Math.min(y0,y1)),y1:c(Math.max(y0,y1))};return r.x1-r.x0>=.04&&r.y1-r.y0>=.02?r:null;
}
/** Zapis po sprawdzeniu albo null, gdy to nie jest opis auta. Każde pole ma bezpieczną wartość. */
export function cleanOwn(v){
  if(!v||typeof v!=='object'||Array.isArray(v))return null;
  const body=KINDS.some(k=>k[0]===v.body)?v.body:null;if(!body)return null;const d=KIND_SIZE[body],o={name:line(v.name,40).trimEnd()||'Moje auto',body};
  ['len','width','height','base'].forEach((k,i)=>{o[k]=num(v[k],LIMITS[k],d[i])});o.base=Math.min(o.base,o.len-1000);
  o.paint=hex(v.paint)||'#8f979f';o.plate=cleanPlate(v.plate);o.text=line(v.text,14).trimEnd();
  o.wheel=WHEELS.some(w=>w[0]===v.wheel)?v.wheel:'multi';o.rim=hex(v.rim)||RIMS[0][1];o.tint=v.tint===true;
  o.parts=cleanParts(v.parts,body);
  // zmiany we wgranym modelu; puste znaczy „jak w pliku”
  o.glbWheel=WHEELS.some(w=>w[0]===v.glbWheel)?v.glbWheel:'';o.glbRim=hex(v.glbRim)||'';
  o.photo=v.photo===true;o.side=v.side===true;o.nose=v.nose===true;o.lamp=cleanLamp(v.lamp);o.glb=v.glb===true;o.repaint=v.repaint===true;o.mold=v.mold!==false;o.shape=o.mold?cleanShape(v.shape):null;o.turn=Number.isInteger(v.turn)?((v.turn%4)+4)%4:0;
  o.stamp=typeof v.stamp==='number'&&Number.isFinite(v.stamp)?v.stamp:0;return o;
}
/** Opis dla budowniczego: wymiary w metrach. Bez znaku marki; napis na klapie tylko własny. */
export const ownSpec=o=>({body:o.body,dims:{len:o.len/1000,width:o.width/1000,height:o.height/1000,base:o.base/1000},paint:o.paint,rimPaint:o.rim,wheel:o.wheel,plate:o.plate,text:o.text,tint:o.tint,emblem:false,shape:o.shape||null,parts:o.parts});

/* ---------- wymiary → opis nadwozia ---------- */
export const noseBulge=.075,tailBulge=S=>S.panel||S.bed?.022:.07;
/** Nowy opis z prawdziwych wymiarów: krzywe przeliczamy osobno wszerz i w górę, osie i koła osobno, więc koła zostają okrągłe. */
export function fitSpec(S,d){
  if(!d)return S;const top=a=>Math.max(...a.map(p=>p[1])),flare=.02+(S.cladding?.012:0),rails=S.rails?.05:.012;
  const len=Math.max(2.2,d.len-noseBulge-tailBulge(S)),kx=(d.width/2-flare)/top(S.half),ky=(d.height-rails)/top(S.top),kz=len/S.len,sc=(a,k)=>a.map(([t,y])=>[t,y*k]);
  const R=Math.max(.26,Math.min(.46,S.R*Math.cbrt(kx*ky*kz))),half=S.len/2,fo=S.axle[0]+half,ro=half-S.axle[1],room=R+.16,free=Math.max(2*room,len-d.base),f=Math.max(room,Math.min(free-room,free*fo/(fo+ro)));
  return {...S,len,R,axle:[-len/2+f,len/2-(free-f)],track:Math.min(S.track*kx,d.width/2-.14),half:sc(S.half,kx),roof:sc(S.roof,kx),deck:sc(S.deck,ky),belt:sc(S.belt,ky),top:sc(S.top,ky),sill:sc(S.sill,Math.sqrt(ky)),plate:S.plate*ky,kx,ky};
}

/* ---------- prostowanie zdjęcia ---------- */
/** Przekształcenie kwadratu [0,1]² na czworokąt: rogi po kolei lewy górny, prawy górny, prawy dolny, lewy dolny. Zwraca 9 liczb. */
export function homography([a,b,c,d]){
  const sx=a[0]-b[0]+c[0]-d[0],sy=a[1]-b[1]+c[1]-d[1],x1=b[0]-c[0],x2=d[0]-c[0],y1=b[1]-c[1],y2=d[1]-c[1],D=x1*y2-x2*y1;if(Math.abs(D)<1e-12)return null;
  const g=(sx*y2-x2*sy)/D,h=(x1*sy-sx*y1)/D;return [b[0]-a[0]+g*b[0],d[0]-a[0]+h*d[0],a[0],b[1]-a[1]+g*b[1],d[1]-a[1]+h*d[1],a[1],g,h,1];
}
export const project=(H,u,v)=>{const w=H[6]*u+H[7]*v+H[8];return [(H[0]*u+H[1]*v+H[2])/w,(H[3]*u+H[4]*v+H[5])/w]};
/** Czy rogi tworzą wypukły czworokąt w dobrej kolejności i nie za mały (współrzędne w ułamkach zdjęcia). */
export function goodQuad(q){
  if(!Array.isArray(q)||q.length!==4||!q.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n))))return false;let area=0;
  for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],c=q[(i+2)%4];if((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])<=1e-4)return false;area+=a[0]*b[1]-b[0]*a[1]}return area/2>.01;
}
/** Wyprostowany prostokąt w×h z danych RGBA (dwuliniowo); rogi w pikselach źródła. */
export function rectify(src,sw,sh,quad,w,h){
  const H=homography(quad),out=new Uint8ClampedArray(w*h*4);if(!H)return out;
  for(let y=0,o=0;y<h;y++)for(let x=0;x<w;x++,o+=4){
    const p=project(H,(x+.5)/w,(y+.5)/h),fx=Math.max(0,Math.min(sw-1.001,p[0]-.5)),fy=Math.max(0,Math.min(sh-1.001,p[1]-.5)),ix=fx|0,iy=fy|0,ax=fx-ix,ay=fy-iy,i=(iy*sw+ix)*4,r=sw>1?4:0,d=sh>1?sw*4:0;
    for(let k=0;k<3;k++)out[o+k]=(src[i+k]*(1-ax)+src[i+r+k]*ax)*(1-ay)+(src[i+d+k]*(1-ax)+src[i+d+r+k]*ax)*ay;out[o+3]=255;
  }
  return out;
}
/** Gładkie przekształcenie płaszczyzny (thin plate spline), które każdy punkt z `from` przenosi dokładnie na odpowiednik z `to`. Zwraca f(x,y) → [x,y] albo null. */
export function spline(from,to){
  const n=from.length,N=n+3,U=(a,b)=>{const d=(a[0]-b[0])**2+(a[1]-b[1])**2;return d>1e-12?d*Math.log(d):0},A=[];
  for(let i=0;i<n;i++)A.push([...from.map(p=>U(from[i],p)),1,from[i][0],from[i][1],to[i][0],to[i][1]]);for(let k=0;k<3;k++)A.push([...from.map(p=>k?p[k-1]:1),0,0,0,0,0]);
  for(let c=0;c<N;c++){let p=c;for(let r=c+1;r<N;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;if(Math.abs(A[p][c])<1e-10)return null;[A[c],A[p]]=[A[p],A[c]];for(let r=0;r<N;r++)if(r!==c){const m=A[r][c]/A[c][c];if(m)for(let k=c;k<N+2;k++)A[r][k]-=m*A[c][k]}}
  const w=A.map((r,i)=>[r[N]/r[i],r[N+1]/r[i]]);
  return (x,y)=>{const o=[0,1].map(j=>w[n][j]+w[n+1][j]*x+w[n+2][j]*y);for(let i=0;i<n;i++){const u=U([x,y],from[i]);o[0]+=w[i][0]*u;o[1]+=w[i][1]*u}return o};
}
export const MARKS=['Lewy róg dachu','Prawy róg dachu','Prawy dolny róg szyby','Prawy brzeg lampy','Prawy dół zderzaka','Lewy dół zderzaka','Lewy brzeg lampy','Lewy dolny róg szyby'];
export const NOSE_MARKS=['Lewy róg dachu','Prawy róg dachu','Prawy dół przedniej szyby','Prawy brzeg reflektora','Prawy dół zderzaka','Lewy dół zderzaka','Lewy brzeg reflektora','Lewy dół przedniej szyby'];
export const SIDE_MARKS=['Góra przedniej szyby','Koniec dachu nad tylną szybą','Tylny brzeg klapy','Tył zderzaka, dół','Środek tylnego koła','Środek przedniego koła','Przód zderzaka, dół','Dół przedniej szyby','Przedni brzeg maski','Połowa tylnej szyby, na obrysie'];
/** Punkty boku w ułamkach zdjęcia boku; przód auta po lewej. */
export const sideMarks=t=>t.side.marks.map(([z,y])=>[(z-t.side.z0)/(t.side.z1-t.side.z0),(t.y1-y)/(t.y1-t.y0)]);
/** Wszystkie punkty boku z dwóch środków kół [tył, przód] w pikselach zdjęcia: auto z boku to prawie płaski rysunek w znanej skali. */
export function sideFromWheels(t,back,front){
  const m=t.side.marks,[b,f]=[m[4],m[5]],L=b[0]-f[0],u=[(back[0]-front[0])/L,(back[1]-front[1])/L];return m.map(([z,y])=>[front[0]+(z-f[0])*u[0]+(y-f[1])*u[1],front[1]+(z-f[0])*u[1]-(y-f[1])*u[0]]);
}
/** Dwa koła na zdjęciu boku: ciemne opony o znanym stosunku rozstawu osi do promienia. ratio = rozstaw / promień koła. Zwraca {front,back,r} w pikselach (lewe i prawe koło) albo null. */
export function findTyres(data,w,h,ratio){
  const k=Math.max(1,Math.max(w,h)/360),W=Math.floor(w/k),H=Math.floor(h/k),lum=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=((y*k|0)*w+(x*k|0))*4;lum[y*W+x]=(data[i]*.3+data[i+1]*.59+data[i+2]*.11)/255}
  const N=20,cs=Array.from({length:N},(_,i)=>[Math.cos(i/N*2*Math.PI),Math.sin(i/N*2*Math.PI)]),at=(x,y)=>{const i=x|0,j=y|0;return i<0||j<0||i>=W||j>=H?null:lum[j*W+i]};
  // opona ciemna i równa dookoła, felga jaśniejsza, pod kołem ziemia
  const wheel=(x,y,r)=>{let s=0,q=0,rim=0,out=0,no=0;for(const [c,n] of cs){const a=at(x+c*r*.84,y+n*r*.84),b=at(x+c*r*.42,y+n*r*.42);if(a===null||b===null)return -9;s+=a;q+=a*a;rim+=b;if(n>.25){const o=at(x+c*r*1.22,y+n*r*1.22);if(o!==null){out+=o;no++}}}const m=s/N;return Math.min(.45,rim/N-m)+.7*Math.min(.4,no?out/no-m:0)-1.6*Math.sqrt(Math.max(0,q/N-m*m))-.5*Math.max(0,m-.12)};
  let best=null;const run=(xs,ys,rs,ts)=>{for(const r of rs)for(const y of ys)for(const x of xs)for(const t of ts){const L=r*ratio,x2=x+L,y2=y+t*L;if(x-r<0||x2+r>W||y+r>H*1.02)continue;const a=wheel(x,y,r);if(a<(best?best.s*.35:.05))continue;const s=Math.min(a,wheel(x2,y2,r))*2+a;if(!best||s>best.s)best={s,x,y,r,t}}},range=(a,b,d)=>{const o=[];for(let v=a;v<=b;v+=d)o.push(v);return o};
  const r0=W*.3/ratio,r1=W*.75/ratio;run(range(W*.05,W*.6,2),range(H*.35,H*.92,2),range(r0,r1,Math.max(.6,(r1-r0)/22)),[-.04,0,.04]);if(!best||best.s<.28)return null;
  for(const d of [1,.4]){const b=best;run(range(b.x-2*d,b.x+2*d,d),range(b.y-2*d,b.y+2*d,d),range(b.r-d,b.r+d,d*.4),range(b.t-.02*d,b.t+.02*d,.01*d))}
  const {x,y,r,t}=best;return {front:[x*k,y*k],back:[(x+r*ratio)*k,(y+t*r*ratio)*k],r:r*k};
}
/** Czy punkty boku mają sens: kolejność od przodu do tyłu i dach nad kołami. */
export function goodSide(m){return Array.isArray(m)&&m.length===10&&m.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n)))&&m[4][0]-m[5][0]>.1&&m[1][0]-m[0][0]>.02&&m[2][0]>m[1][0]&&m[7][0]<m[0][0]&&m[8][0]<m[7][0]&&m[3][1]>m[2][1]&&m[6][1]>m[8][1]&&Math.max(m[0][1],m[1][1])<Math.min(m[4][1],m[5][1])}
/** Punkty z prawej połowy modelu [dach, szyba, lampa, zderzak] na wszystkie osiem, w kolejności MARKS, w ułamkach tylnej ściany (y w dół). */
export function modelMarks(tail,marks=tail.marks){const at=([x,y],k)=>[.5+k*x/tail.w/2,(tail.y1-y)/(tail.y1-tail.y0)],[r,g,l,b]=marks;return [at(r,-1),at(r,1),at(g,1),at(l,1),at(b,1),at(b,-1),at(l,-1),at(g,-1)]}
/** Czy osiem punktów na zdjęciu układa się w tył auta (współrzędne w ułamkach zdjęcia). */
export function goodMarks(m){
  if(!Array.isArray(m)||m.length!==8||!m.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n))))return false;
  for(const [l,r] of [[0,1],[7,2],[6,3],[5,4]])if(m[r][0]-m[l][0]<.05)return false;for(const c of [[0,7,6,5],[1,2,3,4]])for(let i=1;i<4;i++)if(m[c[i]][1]-m[c[i-1]][1]<.01)return false;return true;
}
/** Para tylnych lamp na zdjęciu: dwie podobne, mocno czerwone plamy na tej samej wysokości. data RGBA; zwraca [lewa,prawa] jako {x0,x1,y0,y1} w ułamkach albo null. */
export function findLamps(data,w,h){
  const k=Math.max(1,Math.round(Math.max(w,h)/320)),W=Math.floor(w/k),H=Math.floor(h/k),on=new Uint8Array(W*H),blobs=[];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*k*w+x*k)*4,r=data[i],g=data[i+1],b=data[i+2];if(r>75&&r>b*2.1&&(r>g*2.3||r>225&&b<90&&r>g*1.15))on[y*W+x]=1}
  for(let s=0;s<on.length;s++){if(on[s]!==1)continue;const q=[s];on[s]=2;let x0=W,x1=0,y0=H,y1=0,n=0;while(q.length){const p=q.pop(),x=p%W,y=(p-x)/W;n++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const a=x+dx,c=y+dy;if(a>=0&&c>=0&&a<W&&c<H&&on[c*W+a]===1){on[c*W+a]=2;q.push(c*W+a)}}}
    if(n>W*H*.0004)blobs.push({x0:x0/W,x1:(x1+1)/W,y0:y0/H,y1:(y1+1)/H,n})}
  let best=null,score=0;for(const a of blobs)for(const b of blobs){const gap=b.x0-a.x1,span=b.x1-a.x0,ha=a.y1-a.y0,hb=b.y1-b.y0,wa=a.x1-a.x0,wb=b.x1-b.x0,tilt=Math.abs((a.y0+a.y1-b.y0-b.y1)/2)*h/(span*w);
    if(gap<.12||span<.25||tilt>.12||Math.max(wa,wb)>span*.42||Math.max(ha,hb)*h>span*w*.6)continue;const same=Math.min(a.n,b.n)/Math.max(a.n,b.n)*Math.min(ha,hb)/Math.max(ha,hb);if(same<.25)continue;
    const mid=1-Math.abs((a.x0+b.x1)/2-.5),q=(a.n+b.n)*same*mid*mid*(1-tilt*4);if(q>score){score=q;best=[a,b]}}
  return best&&best.map(({x0,x1,y0,y1})=>({x0,x1,y0,y1}));
}
/** Osiem punktów na start: od lamp, gdy się znalazły, inaczej auto pośrodku zdjęcia. tall: auta z pionową tylną szybą. */
export function guessMarks(lamps,w,h,tall=false){
  const L=lamps?[lamps[0].x0*w,(lamps[0].y0+lamps[0].y1)/2*h]:[w*.18,h*.52],R=lamps?[lamps[1].x1*w,(lamps[1].y0+lamps[1].y1)/2*h]:[w*.82,h*.52],c=[(L[0]+R[0])/2,(L[1]+R[1])/2],u=[(R[0]-L[0]),(R[1]-L[1])],n=[-u[1],u[0]];
  const at=(x,y)=>[(c[0]+u[0]*x+n[0]*y)/w,(c[1]+u[1]*x+n[1]*y)/h].map(v=>Math.max(0,Math.min(1,v))),T=tall?[[.37,-.5],[.41,-.1],[.5,0],[.48,.4]]:[[.27,-.4],[.373,-.17],[.5,0],[.482,.355]];
  return [at(-T[0][0],T[0][1]),...T.map(([x,y])=>at(x,y)),at(-T[3][0],T[3][1]),at(-T[2][0],T[2][1]),at(-T[1][0],T[1][1])];
}
/** Tył auta ze zdjęcia ułożony na prostokącie modelu: osiem punktów trafia dokładnie na swoje miejsca, a wszystko poza autem dostaje kolor lakieru. marks w pikselach źródła, model w ułamkach. */
export function unwrap(src,sw,sh,marks,model,w,h,fill,{ring:order=[0,1,3,4,5,6],gain=[1,1,1],poly=null}={}){
  const f=spline(model.map(p=>[p[0]*w/h,p[1]]),marks),out=new Uint8ClampedArray(w*h*4);if(!f)return out;
  // obrys bez rogów szyby, bo te leżą wewnątrz auta; dach jest lekko wypukły
  const [a,b]=marks,up=(b[0]-a[0])*.045,[,,...more]=order,ring=poly||[a,[(a[0]*3+b[0])/4,(a[1]*3+b[1])/4-up*.8],[(a[0]+b[0])/2,(a[1]+b[1])/2-up],[(a[0]+b[0]*3)/4,(a[1]+b[1]*3)/4-up*.8],b,...more.map(i=>marks[i])],xs=marks.map(p=>p[0]),soft=(Math.max(...xs)-Math.min(...xs))*.012;
  const inside=(x,y)=>{let s=1e9,q=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const p=ring[i],r=ring[j],dx=r[0]-p[0],dy=r[1]-p[1],t=Math.max(0,Math.min(1,((x-p[0])*dx+(y-p[1])*dy)/(dx*dx+dy*dy||1)));s=Math.min(s,Math.hypot(x-p[0]-dx*t,y-p[1]-dy*t));if((p[1]>y)!==(r[1]>y)&&x<dx*(y-p[1])/dy+p[0])q=!q}return q?s:-s};
  const step=8,gw=Math.ceil(w/step)+1,gh=Math.ceil(h/step)+1,grid=new Float32Array(gw*gh*2); // przekształcenie co 8 punktów, między nimi prosto
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const p=f(x*step/h,y*step/h);grid.set(p,(y*gw+x)*2)}
  for(let y=0,o=0;y<h;y++)for(let x=0;x<w;x++,o+=4){
    const gx=x/step|0,gy=y/step|0,u=x/step-gx,v=y/step-gy,i=(gy*gw+gx)*2,P=j=>(grid[i+j]*(1-u)+grid[i+2+j]*u)*(1-v)+(grid[i+gw*2+j]*(1-u)+grid[i+gw*2+2+j]*u)*v,px=P(0),py=P(1),k=Math.max(0,Math.min(1,inside(px,py)/soft));
    const fx=Math.max(0,Math.min(sw-1.001,px-.5)),fy=Math.max(0,Math.min(sh-1.001,py-.5)),ix=fx|0,iy=fy|0,ax=fx-ix,ay=fy-iy,q=(iy*sw+ix)*4,r=sw>1?4:0,n=sh>1?sw*4:0;
    for(let j=0;j<3;j++)out[o+j]=fill[j]*(1-k)+k*gain[j]*((src[q+j]*(1-ax)+src[q+r+j]*ax)*(1-ay)+(src[q+n+j]*(1-ax)+src[q+n+r+j]*ax)*ay);out[o+3]=255;
  }
  return out;
}
/** Kolor lakieru z tyłu auta: środkowa wartość z łatek między lampami a zderzakiem, gdzie nie ma tablicy. Zwraca '#rrggbb'. */
export function bodyColor(src,sw,sh,marks,model,at=null){
  const f=spline(model,marks);if(!f)return null;const l=model[3][1],b=model[4][1],s=[];
  for(const q of at||[.2,.26,.74,.8].flatMap(x=>[.3,.4,.5,.6].map(t=>[x,l+(b-l)*t]))){const p=f(...q),c=pickColor(src,sw,sh,p[0],p[1],Math.max(2,Math.round(sw/180)));if(c)s.push([1,3,5].map(i=>parseInt(c.slice(i,i+2),16)))}
  if(s.length<4)return null;s.sort((p,q)=>p[0]+p[1]+p[2]-q[0]-q[1]-q[2]);const c=s[Math.floor(s.length*.3)];return '#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');
}
/** Gdzie na boku szukać lakieru: drzwi między kołami, pod linią szyb. */
export function doorSpots(model){const [b,f]=[model[4],model[5]],top=(model[2][1]+model[8][1])/2,o=[];for(const x of [.3,.4,.5,.6,.7])for(const y of [.25,.4,.55])o.push([f[0]+(b[0]-f[0])*x,top+(b[1]-top)*y]);return o}
/** Mnożniki RGB, które wyrównują zdjęcie do koloru auta; ograniczone, żeby nie psuć lamp i szyb. */
export function matchGain(from,to){const p=c=>[1,3,5].map(i=>Math.max(6,parseInt(c.slice(i,i+2),16))),a=p(from),b=p(to);const g=a.map((v,i)=>b[i]/v);return Math.max(...g)>1.8||Math.min(...g)<.5?[1,1,1]:g.map(v=>Math.max(.7,Math.min(1.4,v)))
}
/** Rozmiar po zmniejszeniu: dłuższy bok najwyżej max. */
export const fitSize=(w,h,max)=>{const k=Math.min(1,max/Math.max(w,h));return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))]};
/** Kolor lakieru ze zdjęcia: średnia małej łatki, lekko poprawiona o jasność całego zdjęcia (najwyżej 25%). */
export function pickColor(data,w,h,x,y,r=6){
  let n=0;const s=[0,0,0],x0=Math.max(0,Math.round(x)-r),x1=Math.min(w-1,Math.round(x)+r),y0=Math.max(0,Math.round(y)-r),y1=Math.min(h-1,Math.round(y)+r);
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){const o=(j*w+i)*4;for(let k=0;k<3;k++)s[k]+=data[o+k];n++}if(!n)return null;
  const hist=new Uint32Array(256),step=Math.max(1,Math.floor(w*h/20000));let all=0;for(let i=0;i<w*h;i+=step){hist[(data[i*4]*.299+data[i*4+1]*.587+data[i*4+2]*.114)|0]++;all++}
  let left=all*.05,bright=255;while(bright>0&&(left-=hist[bright])>0)bright--;const gain=Math.max(.85,Math.min(1.25,Math.sqrt(230/Math.max(60,bright))));
  return '#'+s.map(v=>Math.max(0,Math.min(255,Math.round(v/n*gain))).toString(16).padStart(2,'0')).join('');
}

/* ---------- koła w modelu z pliku ---------- */
/** nodes: [{id,min:[x,y,z],max:[x,y,z]}] w układzie auta (przód -z, dół y=0). Zwraca 4 koła [{ids,c:[x,y,z],r,h: pół szerokości}] albo null. */
export function findWheels(nodes,car){
  const L=car.max[2]-car.min[2],cx=(car.max[0]+car.min[0])/2,cz=(car.max[2]+car.min[2])/2,round=[];
  for(const n of nodes){const s=[0,1,2].map(i=>n.max[i]-n.min[i]),c=[0,1,2].map(i=>(n.max[i]+n.min[i])/2);
    if(s[1]<L*.09||s[1]>L*.24||Math.abs(s[1]-s[2])>s[1]*.16||s[0]>s[1]*.85||s[0]<=0||n.min[1]-car.min[1]>s[1]*.25||Math.abs(c[2]-cz)<L*.18||Math.abs(c[0]-cx)<L*.08)continue;round.push({id:n.id,c,r:s[1]/2,h:s[0]/2})}
  const out=[];for(const sz of [-1,1])for(const sx of [-1,1]){const q=round.filter(w=>Math.sign(w.c[0]-cx)===sx&&Math.sign(w.c[2]-cz)===sz).sort((a,b)=>b.r-a.r);if(!q.length)return null;const m=q[0];out.push({ids:q.filter(w=>Math.hypot(w.c[1]-m.c[1],w.c[2]-m.c[2])<m.r*.2).map(w=>w.id),c:m.c,r:m.r,h:m.h})}
  const rs=out.map(w=>w.r);return Math.max(...rs)>Math.min(...rs)*1.2?null:out;
}
/** Spójne kawałki siatki. idx: trójkąty po sklejeniu wierzchołków o tym samym położeniu, n: liczba wierzchołków. Zwraca numer kawałka dla każdego wierzchołka. */
export function islands(idx,n){
  const p=new Uint32Array(n);for(let i=0;i<n;i++)p[i]=i;const top=i=>{while(p[i]!==i){p[i]=p[p[i]];i=p[i]}return i};
  for(let i=0;i<idx.length;i+=3){const a=top(idx[i]),b=top(idx[i+1]),c=top(idx[i+2]),m=Math.min(a,b,c);p[a]=p[b]=p[c]=m}
  for(let i=0;i<n;i++)p[i]=top(i);return p;
}
/** Do którego koła należy kawałek o podanym pudełku (-1 = do żadnego). Mieści się w walcu koła, więc felga, tarcza i śruby też tu trafią. */
export function wheelOf(b,wheels){
  return wheels.findIndex(w=>{const r=w.r*1.04,h=(w.h||w.r*.5)*1.2;return b.min[1]>=w.c[1]-r&&b.max[1]<=w.c[1]+r&&b.min[2]>=w.c[2]-r&&b.max[2]<=w.c[2]+r&&b.min[0]>=w.c[0]-h&&b.max[0]<=w.c[0]+h});
}
/** Które materiały to lakier: po nazwie, a gdy nazwy nic nie mówią, największy z tych, które mogą nim być. mats: [{name,area,glass,color:[r,g,b]}] → numery; części w wyraźnie innym kolorze (czarny dach, zderzak) zostają. */
export function paintOf(mats){
  const no=/inter|under|floor|seat|dash|tyre|tire|rubber|wheel|rim|glass|window|light|lamp|chrome|plastic|black|plate|leather|brake|mirror|logo|badge|shadow/i,named=/paint|lack|lakier|kar[ao]s|coat|exterior|body/i,ok=i=>!mats[i].glass&&!no.test(mats[i].name||''),all=mats.map((_,i)=>i).filter(ok);
  for(const re of [/paint|lakier|lack/i,named]){const hit=all.filter(i=>re.test(mats[i].name||''));if(hit.length){const big=Math.max(...hit.map(i=>mats[i].area));const lead=mats[hit.find(i=>mats[i].area===big)].color;return hit.filter(i=>mats[i].area>big*.08&&(!lead||!mats[i].color||Math.hypot(...lead.map((v,j)=>v-mats[i].color[j]))<.2))}}
  const total=mats.reduce((s,m)=>s+m.area,0),best=all.sort((a,b)=>mats[b].area-mats[a].area)[0];return best!==undefined&&mats[best].area>total*.15?[best]:[];
}
/** Czy to plik GLB: nagłówek „glTF”, wersja 2, zgodna długość. */
export function glbError(buf,max=GLB_MAX){
  if(!buf||buf.byteLength<20)return 'To nie jest plik GLB';if(buf.byteLength>max)return `Plik jest za duży, limit to ${Math.round(max/1048576)} MB`;
  const d=new DataView(buf);if(d.getUint32(0,true)!==0x46546c67)return 'To nie jest plik GLB';if(d.getUint32(4,true)!==2)return 'Potrzebny jest GLB w wersji 2';return d.getUint32(8,true)>buf.byteLength?'Plik jest niepełny':null;
}

/* ---------- pliki na telefonie ---------- */
/** Zdjęcie, model i miniatura w IndexedDB. Trzymamy surowe bajty z typem, bo Safari miewa kłopoty z obiektami Blob. */
export function ownStore(idb=globalThis.indexedDB){
  let db=null;const open=()=>db||=new Promise((ok,no)=>{const r=idb.open('mojeauto',1);r.onupgradeneeded=()=>r.result.createObjectStore('d');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}).catch(e=>{db=null;throw e});
  const run=async(mode,f)=>{const t=(await open()).transaction('d',mode),q=f(t.objectStore('d'));return new Promise((ok,no)=>{t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})};
  return {get:k=>run('readonly',s=>s.get(k)).then(v=>v&&v.buf instanceof ArrayBuffer&&typeof v.type==='string'?v:null).catch(()=>null),put:(k,v)=>run('readwrite',s=>s.put(v,k)),del:k=>run('readwrite',s=>s.delete(k)),clear:()=>run('readwrite',s=>s.clear())};
}
