// Garaż: jakim autem jedziemy na ekranie. Zmienia tylko wygląd; trasa i zakazy zależą od rodzaju pojazdu i wymiarów z ustawień.
// Marki i modele są wymyślone na potrzeby aplikacji. Czysta logika wyboru jest na górze, panel niżej.
import {cleanOwn,ownSpec,ownStore,KINDS,WHEELS,RIMS} from './mojeauto.js?v=153';
import {carLink,publicOwn} from './autolink.js?v=153';
export const CARS=[
  {id:'sedan',name:'Sedan',kind:'Limuzyna',paint:'#8f979f',free:true,glb:'przelot',body:'sedan',len:4.72,wheel:'multi',rim:'#8b9197'},
  {id:'van',brand:'Orwid',name:'Tobół',badge:'L2',kind:'Dostawczy',paint:'#e4e6e7',free:true,glb:'tobol',body:'van',len:5.6,wheel:'twin5',rim:'#8b9197'},
  // glb: dokładna bryła z assets/auta, body: zwykłe nadwozie do czasu pobrania
  {id:'rejs',brand:'Orwid',name:'Rejs',badge:'',kind:'Limuzyna',paint:'#24395c',glb:'rejs',body:'sedan',len:4.82,wheel:'multi',rim:'#8b9197'},
  {id:'suv',brand:'Halnik',name:'Turnia',badge:'X4',kind:'SUV',paint:'#5a6350',glb:'turnia',body:'suv',len:4.85,wheel:'five',rim:'#8b9197'},
  {id:'trop',brand:'Halnik',name:'Trop',badge:'',kind:'Crossover',paint:'#3c7fb5',glb:'trop',body:'suv',len:4.42,wheel:'twin5',rim:'#8b9197'},
  {id:'kombi',brand:'Halnik',name:'Dukt',badge:'2.0',kind:'Kombi',paint:'#8f979f',glb:'dukt',body:'kombi',len:4.92,wheel:'multi',rim:'#4a4e53'},
  {id:'hatch',brand:'Orwid',name:'Skwer',badge:'1.2',kind:'Kompakt',paint:'#a8262b',glb:'skwer',body:'hatch',len:4.3,wheel:'y10',rim:'#8b9197'},
  {id:'volt',brand:'Orwid',name:'Iskra',badge:'E',kind:'Elektryczny',paint:'#e4e6e7',glb:'iskra',body:'volt',len:4.85,wheel:'aero',rim:'#4a4e53'},
  {id:'gt',brand:'Orwid',name:'Szpon',badge:'V8',kind:'Sportowy',paint:'#d8a516',glb:'szpon',body:'gt',len:4.6,wheel:'y10',rim:'#17181a'},
  {id:'gromada',brand:'Halnik',name:'Gromada',badge:'',kind:'Minivan',paint:'#4b5a66',glb:'gromada',body:'van',len:4.85,wheel:'five',rim:'#8b9197'},
  {id:'junior',brand:'Orwid',name:'Junior',badge:'',kind:'Kompakt, lata 80.',paint:'#e4e6e7',glb:'junior',body:'hatch',len:3.98,wheel:'steel',rim:'#4a4e53'},
  {id:'weteran',brand:'Halnik',name:'Weteran',badge:'',kind:'Kombi, lata 80.',paint:'#b5a58a',glb:'weteran',body:'kombi',len:4.75,wheel:'steel',rim:'#8b9197'},
  {id:'pickup',brand:'Halnik',name:'Bukowiec',badge:'4x4',kind:'Pickup',paint:'#5a6350',glb:'bukowiec',body:'pickup',len:5.45,wheel:'five',rim:'#4a4e53'}
];
// model: kabina z assets/auta (os i len w metrach od przedniego zderzaka, r: promień koła w nadkolu, lus: lusterka [wysokość, z, wielkość])
export const CABS=[
  {id:'std',name:'Standard',kind:'Współczesna, dystrybucyjna',paint:'#4d6076',free:true,model:{glb:'kabina-lekka',len:1.92,os:1.29,r:.515,top:3,half:1.28,lus:[2.45,.36,.55]}},
  {id:'nowa',brand:'Borun',name:'Prąd',kind:'Nowoczesna, elektryczna',paint:'#2f5a44',model:{glb:'kabina-nowa',len:2.62,os:1.11,r:.486,top:3.47,half:1.26,lus:[2.3,.42,.62],fair:true}},
  {id:'high',brand:'Borun',name:'Szlak',kind:'Wysoka z sypialnią',paint:'#a11f28'},
  {id:'stary',brand:'Kolbar',name:'Tur',kind:'Lata 80.',paint:'#3c7fb5',model:{glb:'kabina-stary',len:2.04,os:1.41,r:.572,top:3.07,half:1.33,lus:[2.45,.42,.42]}},
  {id:'klasyk',brand:'Kolbar',name:'Senior',kind:'Lata 60. i 70.',paint:'#a8262b',model:{glb:'kabina-klasyk',len:1.98,os:1.42,r:.603,top:2.87,half:1.25,lus:[2.3,.4,.3]}},
  {id:'nose',brand:'Kolbar',name:'Długi',kind:'Amerykański, z nosem',paint:'#1f3a5c',model:{glb:'kabina-nos',len:2.88,os:.91,r:.537,top:2.95,peak:3.61,half:1.25,lus:null}},
  {id:'budowa',brand:'Kolbar',name:'Łom',kind:'Budowlana',paint:'#d8a516',model:{glb:'kabina-budowa',len:2.02,os:1.4,r:.652,top:2.94,half:1.28,lus:null}},
  {id:'wyprawa',brand:'Halnik',name:'Azymut',kind:'Terenowa, wyprawowa',paint:'#b5a58a',model:{glb:'kabina-wyprawa',len:1.92,os:1.42,r:.664,top:3.3,half:1.29,lus:[2.45,.62,.5]}},
  {id:'mala',brand:'Orwid',name:'Bąk',kind:'Mała skrzyniowa, retro',paint:'#3c7fb5',model:{glb:'kabina-mala',len:2.45,os:1.45,r:.508,top:3.15,half:1.27,lus:[2.35,.55,.4]}}
];
export const TRAILERS=[{id:'box',name:'Furgon',free:true},{id:'curtain',name:'Firanka',tarp:'#24508c'},{id:'plank',name:'Plandeka na deskach',tarp:'#6d7350'},{id:'reefer',name:'Chłodnia',tarp:'#1c7a4a'},{id:'container',name:'Kontener',tarp:'#8a3a22'},{id:'tank',name:'Cysterna',tarp:'#24508c'},{id:'tipper',name:'Wywrotka',tarp:'#6a6f74'}];
export const PAINTS=[['Srebrny','#8f979f'],['Biały','#e4e6e7'],['Czarny','#15171a'],['Grafit','#4b5a66'],['Granat','#24395c'],['Błękit','#3c7fb5'],['Zieleń','#2f5a44'],['Oliwka','#5a6350'],['Czerwień','#a8262b'],['Pomarańcz','#cf6a14'],['Żółty','#d8a516'],['Piasek','#b5a58a']];
const one=(list,id)=>list.find(x=>x.id===id)||list[0],hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:null;
/** Zapisany wybór po sprawdzeniu; bez PRO wracają modele podstawowe, ale wybór zostaje zapamiętany. */
export function pickRide(saved,pro){
  const s=saved&&typeof saved==='object'?saved:{},ok=(list,id)=>{const x=one(list,id);return pro||x.free?x:list[0]};
  // auto z linku działa też bez PRO; budowanie i zmienianie własnego jest w PRO
  const gift=s.car==='gift'?publicOwn(s.gift):null,own=gift||(pro&&s.car==='own'?cleanOwn(s.own):null);
  return {own,car:own?{id:gift?'gift':'own',name:own.name,kind:gift?'Auto z linku':'Moje auto',paint:own.paint}:ok(CARS,s.car),cab:ok(CABS,s.cab),trailer:ok(TRAILERS,s.trailer),paint:pro&&!own?hex(s.paint):null,wheel:pro&&!own&&WHEELS.some(w=>w[0]===s.wheel)?s.wheel:null,rim:pro&&!own?hex(s.rim):null,cabPaint:pro?hex(s.cabPaint):null};
}
export const carSpec=r=>r.own?ownSpec(r.own):({body:r.car.id,name:r.car.brand||'',badge:r.car.badge||'',paint:r.paint||r.car.paint});
export const lorrySpec=(r,truck)=>({truck,cab:r.cab.id,trailer:r.trailer.id,paint:r.cabPaint||r.cab.paint,tarp:r.trailer.tarp,name:r.cab.brand||'',spec:r.cab.model||null});
/** „Solówka 12 t, kategoria C”. Zestaw to C+E; dalej decyduje dopuszczalna masa całkowita. */
export const rigName=t=>`${t.body==='set'?'ciągnik z naczepą':t.rating<=3.5?'dostawcza':'solówka'} ${String(t.rating).replace('.',',')} t, prawo jazdy ${t.body==='set'?'C+E':t.rating<=3.5?'B':t.rating<=7.5?'C1':'C'}`;
export const rideName=r=>[r.car.brand,r.car.name].filter(Boolean).join(' ');

/** Panel wyboru. get/set: zapisany wybór, pro(): czy jest PRO, lorry(): czy jedziemy ciężarówką, icon(nazwa) → svg. */
export function initGarage({get,set,pro,lorry,rig,resize,offer,icon}){
  const el=document.createElement('div');el.id='garage';el.className='box';el.hidden=true;el.setAttribute('role','dialog');el.setAttribute('aria-label','Garaż');document.body.append(el);
  const make=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};let tab='car',wizard=null,mini=null,word='';
  const cards=(list,key,cur,prefix)=>{const g=make('div','rides');for(const x of list){const locked=!pro()&&!x.free,b=make('button',x.id===cur?'on':''),i=make('img');i.src=`./assets/garaz/${prefix}${x.id}.webp`;i.alt='';i.loading='lazy';i.width=240;i.height=140;
    const t=make('span');t.append(make('b','',[x.brand,x.name].filter(Boolean).join(' ')));if(x.kind)t.append(make('small','',x.kind));b.append(i,t);if(locked){const p=make('em','','PRO');b.append(p)}b.setAttribute('aria-pressed',x.id===cur);
    b.onclick=()=>{if(locked){close();offer();return}set({...get(),[key]:x.id,...(key==='car'?{paint:null,wheel:null,rim:null}:key==='cab'?{cabPaint:null}:{})});draw()};g.append(b)}return g};
  const paints=(key,cur)=>{const g=make('div','paints');for(const [name,c] of PAINTS){const b=make('button',c===cur?'on':'');b.style.background=c;b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',c===cur);b.onclick=()=>{const s=get(),mine=key==='paint'&&(s.car==='own'||s.car==='gift')?s.car:'';if(!pro()&&mine!=='gift'){close();offer();return}set(mine&&s[mine]?{...s,[mine]:{...s[mine],paint:c,...(mine==='own'&&s.own.glb&&{repaint:true})}}:{...s,[key]:c});draw()};g.append(b)}return g};
  /* własne auto: pierwsza karta na liście i kreator wczytywany dopiero na żądanie */
  const stop=()=>{wizard?.dispose?.();wizard=null};
  async function create(){
    if(!pro()){close();offer();return}const mine=wizard={};
    try{const m=await import('./mojeauto-ui.js?v=153');if(wizard!==mine)return;
      wizard=m.openOwn({root:el,own:get().own,paints:PAINTS,icon,back(){stop();el.scrollTop=0;draw()},close,save(own,note){stop();mini=null;word=note;el.scrollTop=0;set({...get(),car:'own',own,paint:null});draw()},remove(){stop();mini=null;el.scrollTop=0;const {own,...rest}=get();set({...rest,car:rest.car==='own'?'sedan':rest.car});draw()}});
    }catch(e){console.error('[moje auto]',e);if(wizard===mine){wizard=null;word='Nie udało się otworzyć. Sprawdź internet i spróbuj jeszcze raz.';draw()}}
  }
  function ownCard(cur){
    const own=cleanOwn(get().own),b=make('button',cur==='own'?'on own':'own'),pic=make('span','pic'),t=make('span');pic.innerHTML=icon('car');t.append(make('b','',own?own.name:'Dodaj swoje auto'),make('small','',own?'Moje auto, '+kindOf(own):'Prawdziwe wymiary, kolor i zdjęcie'));b.append(pic,t);if(!pro())b.append(make('em','','PRO'));b.setAttribute('aria-pressed',cur==='own');
    if(own){const show=u=>{const i=make('img');i.src=u;i.alt='';pic.replaceChildren(i)};if(mini)show(mini);else ownStore().get('mini').then(f=>{if(f){mini=URL.createObjectURL(new Blob([f.buf],{type:f.type}));show(mini)}})}
    b.onclick=()=>{if(!pro()){close();offer();return}if(!own)return create();set({...get(),car:'own',paint:null});draw()};return b;
  }
  const kindOf=o=>{const n=KINDS.find(k=>k[0]===o.body)[1];return n==='SUV'?n:n.toLowerCase()};
  function giftCard(cur){
    const o=publicOwn(get().gift);if(!o)return null;const b=make('button',cur==='gift'?'on own':'own'),pic=make('span','pic'),t=make('span');pic.innerHTML=icon('car');pic.style.color=o.paint;t.append(make('b','',o.name),make('small','','Auto z linku, '+kindOf(o)));b.append(pic,t);b.setAttribute('aria-pressed',cur==='gift');b.onclick=()=>{set({...get(),car:'gift',paint:null});draw()};return b;
  }
  /** Link z ustawieniami auta. Bez tablicy, zdjęć i wgranych plików. */
  async function share(own){
    const url=carLink(location.href,own);if(!url)return;try{if(navigator.share)await navigator.share({title:own.name,text:'Moje auto w nawigacji: '+own.name,url});else{await navigator.clipboard.writeText(url);word='Link skopiowany, wklej go w wiadomości.';draw()}}catch(e){if(e.name!=='AbortError'){word='Nie udało się udostępnić. Skopiuj link: '+url;draw()}}
  }
  /** Ktoś otworzył link: podgląd i pytanie. Nic się nie zmienia, dopóki nie wybierze. */
  async function gift(o){
    stop();el.hidden=false;el.scrollTop=0;el.textContent='';const mine=wizard={gift:true},box=make('div','own'),h=make('header'),x=make('button'),stage=make('div','stage'),canvas=make('canvas');x.type='button';x.innerHTML=icon('close');x.setAttribute('aria-label','Zamknij');x.onclick=close;h.append(make('b','','Auto dla Ciebie'),x);
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Podgląd auta. Przesuń w bok, żeby obrócić');stage.append(canvas);const yes=make('button','main','Jedź tym autem'),no=make('button','','Nie, dziękuję'),foot=make('footer');yes.type=no.type='button';foot.append(yes,no);
    yes.onclick=()=>{const {gift:old,...rest}=get();set({...rest,car:'gift',gift:o,paint:null});stop();tab='car';word='Gotowe, jedziesz tym autem.';draw()};no.onclick=close;
    box.append(h,stage,make('h3','',o.name),make('p','',`${KINDS.find(k=>k[0]===o.body)[1]}, ${(o.len/1000).toFixed(2).replace('.',',')} m długości. Ktoś przysłał Ci wygląd swojego auta. Swoje auto z garażu zachowasz${publicOwn(get().gift)?', a poprzednie auto z linku zostanie zastąpione':''}.`),foot);el.append(box);
    try{const m=await import('./mojeauto-ui.js?v=153');if(wizard!==mine)return;const v=m.showCar(canvas,o);if(wizard!==mine)return v.dispose();wizard={gift:true,dispose:()=>v.dispose()}}catch(e){console.warn('[auto z linku]',e);stage.hidden=true}
  }
  function draw(){
    stop();
    const r=pickRide(get(),pro()),y=el.scrollTop;el.textContent='';const h=make('header'),x=make('button');x.innerHTML=icon('close');x.setAttribute('aria-label','Zamknij');x.onclick=close;h.append(make('b','','Garaż'),x);
    const tabs=make('div','presets');for(const [id,n] of [['car','Auta'],['truck','Ciężarówki']]){const b=make('button',tab===id?'on':'',n);b.onclick=()=>{tab=id;el.scrollTop=0;draw()};tabs.append(b)}el.append(h,tabs);
    if(tab==='car'){const g=cards(CARS,'car',r.car.id,'');const got=giftCard(r.car.id);if(got)g.prepend(got);g.prepend(ownCard(r.car.id));el.append(g);if(r.car.id==='own'){const b=make('button','mine','Zmień moje auto');b.onclick=create;el.append(b)}
      if(r.own){const b=make('button','mine','Udostępnij auto');b.onclick=()=>share(r.own);el.append(b,make('p','',r.own.glb?'Wgranego modelu nie wysyłamy. Druga osoba dostanie podobne nadwozie z aplikacji w Twoich kolorach.':'W linku jest tylko wygląd auta. Tablica i zdjęcia zostają u Ciebie.'))}
      if(r.car.id==='gift'){const b=make('button','mine','Usuń auto z linku');b.onclick=()=>{const {gift:old,...rest}=get();set({...rest,car:'sedan'});draw()};el.append(b)}if(word){el.append(make('p','',word));word=''}el.append(make('h3','','Kolor'),paints('paint',r.paint||r.car.paint));
      if(r.car.glb){const pick=(list,cur,f,cls)=>{const g=make('div',cls);for(const [v,n] of list){const b=make('button',v===cur?'on':'',cls==='paints'?undefined:n);if(cls==='paints'){b.style.background=v;b.setAttribute('aria-label',n)}b.setAttribute('aria-pressed',v===cur);b.onclick=()=>{if(!pro()){close();offer();return}set({...get(),[f]:v});draw()};g.append(b)}return g};
        el.append(make('h3','','Felgi'),pick(WHEELS,r.wheel||r.car.wheel,'wheel','chips'),pick(RIMS.map(([n,c])=>[c,n]),r.rim||r.car.rim,'rim','paints'))}}
    else{
      // co jedzie: solówka czy zestaw, wynika z wymiarów, bo od nich zależy trasa; tu tylko mówimy, co jest ustawione
      const t=rig?.();if(t){const b=make('button','mine','Zmień: solówka albo zestaw');b.onclick=()=>{close();resize()};el.append(make('p','','Teraz: '+rigName(t)+'.'),b)}
      el.append(cards(CABS,'cab',r.cab.id,'kabina-'),make('h3','','Kolor kabiny'),paints('cabPaint',r.cabPaint||r.cab.paint),make('h3','','Zabudowa albo naczepa'),cards(TRAILERS,'trailer',r.trailer.id,'naczepa-'))}
    el.append(make('p','',tab==='car'?'Zmienia tylko wygląd auta na ekranie.'+(r.own?'':' Marki są wymyślone.'):'Zmienia tylko wygląd. Wymiary i zakazy ustawiasz w „Wymiary ciężarówki”. Kabina Szlak oraz kontener, cysterna i wywrotka nie pasują do najmniejszych ciężarówek.'));el.scrollTop=y;
  }
  const close=()=>{stop();el.hidden=true};
  return {gift,open(){tab=lorry()?'truck':'car';draw();el.hidden=false;el.scrollTop=0},close,redraw(){if(!el.hidden&&!(wizard&&(pro()||wizard.gift)))draw()}};
}
