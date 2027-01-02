// Kreator „Moje auto” w panelu garażu: model, wygląd, zdjęcie tyłu i własny plik 3D, z podglądem na żywo. Nic stąd nie wychodzi z telefonu.
import * as THREE from 'three';
import {carEnv} from './car.js?v=151';
import {lighting} from './atmosphere.js?v=151';
import {PARTS,noPart,DESIGNS,KINDS,KIND_SIZE,LIMITS,WHEELS,RIMS,PHOTO_MAX,GLB_MAX,GLB_RAW,findModels,years,cleanOwn,cleanPlate,MARKS,NOSE_MARKS,SIDE_MARKS,sideMarks,sideFromWheels,findTyres,goodSide,doorSpots,matchGain,goodMarks,modelMarks,findLamps,guessMarks,unwrap,bodyColor,spline,fitSize,pickColor} from './mojeauto.js?v=151';
import {sideShape,faceShape,carBlob,frontLeft,wheelsOf,sideLine,faceMarks} from './mojeauto-ksztalt.js?v=151';
import {buildOwn,store,prime,toCanvas,readGlb,rearOf,SHOTS} from './mojeauto3d.js?v=151';
const make=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e},clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),free=o=>o.traverse(m=>{m.geometry?.dispose();for(const q of [m.material].flat())if(q){q.map?.dispose();q.dispose()}});
const bytes=(c,type='image/jpeg',q=.86)=>new Promise((ok,no)=>c.toBlob(b=>b?b.arrayBuffer().then(buf=>ok({buf,type:b.type})):no(Error('obraz')),type,q));

/* ---------- podgląd ---------- */
/** Mały podgląd 3D: rysuje tylko po zmianie albo w czasie obracania palcem. */
function preview(canvas){
  const R=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});R.setPixelRatio(Math.min(2,devicePixelRatio||1));
  const S=new THREE.Scene(),C=new THREE.PerspectiveCamera(28,1.8,.1,60),l={...lighting(30,12),weather:null};S.environment=carEnv(l.name);const sun=new THREE.DirectionalLight(l.sun,l.sunI);sun.position.set(-8,14,10);S.add(new THREE.HemisphereLight(0xffffff,0x6a6258,l.hemiI),sun);
  let auto=null,yaw=.5,ask=0,from=null,gone=false;
  const view=()=>{const d=Math.max(4,auto?.length||4.7)*1.5;C.position.set(Math.sin(yaw)*d,d*.3,Math.cos(yaw)*d);C.lookAt(0,.62,0)};
  const paint=()=>{ask=0;if(gone||!auto)return;const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;const s=R.getSize(new THREE.Vector2());if(s.x!==w||s.y!==h){R.setSize(w,h,false);C.aspect=w/h;C.updateProjectionMatrix()}view();R.render(S,C)},draw=()=>{if(!gone)ask||=requestAnimationFrame(paint)};
  const still=()=>auto.update({dt:.2,speed:0,steer:0,roll:0,pitch:0,stop:0,signal:null,blink:false,reverse:false,light:l,heading:0});
  canvas.onpointerdown=e=>{from=[e.clientX,yaw];try{canvas.setPointerCapture(e.pointerId)}catch(x){}};canvas.onpointermove=e=>{if(from){yaw=from[1]-(e.clientX-from[0])*.011;draw()}};canvas.onpointerup=canvas.onpointercancel=()=>{from=null};
  canvas.onkeydown=e=>{const k={ArrowLeft:1,ArrowRight:-1}[e.key];if(k){yaw+=k*.2;e.preventDefault();draw()}};
  const seen=new ResizeObserver(draw);seen.observe(canvas);
  return {draw,turn(v){yaw=v;draw()},get auto(){return auto},
    set(a){if(gone)return free(a.group);if(auto){S.remove(auto.group);free(auto.group)}auto=a;S.add(a.group);still();draw()},
    /** Miniatura na kartę w garażu. */
    async shot(){const old=yaw,ratio=R.getPixelRatio();yaw=3.82;R.setPixelRatio(1);R.setSize(360,210,false);C.aspect=360/210;C.updateProjectionMatrix();view();S.background=new THREE.Color('#b3bac2');R.render(S,C);const c=document.createElement('canvas');c.width=360;c.height=210;c.getContext('2d').drawImage(canvas,0,0,360,210);S.background=null;yaw=old;R.setPixelRatio(ratio);R.setSize(1,1,false);draw();return bytes(c)},
    dispose(){gone=true;cancelAnimationFrame(ask);seen.disconnect();if(auto){S.remove(auto.group);free(auto.group);auto=null}R.dispose();R.forceContextLoss()}};
}

/** Sam podgląd auta, bez kreatora: dla auta z linku. */
export function showCar(canvas,own){const v=preview(canvas);v.set(buildOwn(own,{}));v.turn(.5);return v}

/* ---------- kreator ---------- */
/** root: panel garażu, own: zapisane auto albo null, paints: paleta, save(own), back(), close(), remove(). Zwraca {dispose}. */
export function openOwn({root,own:was,paints,icon,save,back,close,remove}){
  let own=cleanOwn(was)||cleanOwn({body:'liftback',paint:'#8f979f',mold:true}),step=0,gone=false,timer=0,view=null;const fresh=!cleanOwn(was);if(fresh)own.name='';
  const files={photo:null,side:null,nose:null,glb:null,glbRaw:null},dirty=new Set(),shots={photo:{},side:{},nose:{}};let shot='photo',loaded=null,known=fresh?null:own.name;
  root.textContent='';root.scrollTop=0;const box=make('div','own');root.append(box);
  const iconBtn=(n,label,f)=>{const b=make('button');b.type='button';b.innerHTML=icon(n);b.setAttribute('aria-label',label);b.onclick=f;return b},btn=(text,f,cls='wide')=>{const b=make('button',cls,text);b.type='button';b.onclick=f;return b};
  const head=make('header'),leave=iconBtn('next','Wróć do garażu',()=>back());leave.classList.add('back');head.append(leave,make('b','','Moje auto'),iconBtn('close','Zamknij',()=>close()));
  const stage=make('div','stage'),canvas=make('canvas');canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Podgląd auta. Przesuń w bok, żeby obrócić');stage.append(canvas);
  const tabs=make('div','presets steps'),body=make('div'),note=make('p','info'),foot=make('footer');note.setAttribute('role','status');note.hidden=true;box.append(head,stage,tabs,body,note,foot);
  const tell=t=>{note.textContent=t||'';note.hidden=!t};
  const rebuild=()=>{clearTimeout(timer);timer=0;if(gone||!view)return;try{view.set(buildOwn(clean(),files))}catch(e){console.error('[moje auto]',e);tell('Nie udało się pokazać podglądu')}},later=()=>{clearTimeout(timer);timer=setTimeout(rebuild,160)};
  const clean=()=>cleanOwn({...own,photo:!!files.photo,side:!!files.side,nose:!!files.nose,glb:!!files.glb});
  /** Wybór pliku: przycisk z ukrytym polem; na telefonie system sam proponuje aparat albo galerię. */
  const file=(text,accept,got)=>{const l=make('label','wide pick',text),i=make('input');i.type='file';if(accept)i.accept=accept;i.onchange=async()=>{const f=i.files[0];i.value='';if(!f)return;tell('Wczytuję…');try{await got(f);if(note.textContent==='Wczytuję…')tell('')}catch(e){console.warn('[moje auto]',e);tell(e.plain||'Nie udało się wczytać tego pliku')}};l.append(i);return l};
  const chips=(list,cur,f,label)=>{const g=make('div','chips');g.setAttribute('role','group');g.setAttribute('aria-label',label);for(const [id,n] of list){const b=btn(n,()=>{for(const q of g.children)q.setAttribute('aria-pressed',q===b);f(id)},'');b.setAttribute('aria-pressed',id===cur);g.append(b)}return g};
  const swatches=(list,cur,f)=>{const g=make('div','paints');const mark=c=>{for(const b of g.children){const on=b.dataset.c===c;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}};for(const [n,c] of list){const b=btn('',()=>{mark(c);f(c)},'');b.dataset.c=c;b.style.background=c;b.setAttribute('aria-label',n);g.append(b)}mark(cur);g.mark=mark;return g};
  const field=(label,input,hint)=>{const l=make('label','field');l.append(make('span','',label),input);if(hint)l.append(make('small','',hint));return l};
  const text=(value,max,f,attrs={})=>{const i=make('input');i.type='text';i.value=value;i.maxLength=max;i.autocomplete='off';i.spellcheck=false;Object.assign(i,attrs);i.oninput=()=>f(i.value,i);return i};

  /* 1. model, nadwozie, wymiary */
  function stepCar(){
    const list=make('div','found'),info=make('p'),dims=make('details'),nums={},kinds=make('div');
    const about=()=>{info.textContent=`${(own.len/1000).toFixed(2).replace('.',',')} m długości, ${(own.width/1000).toFixed(2).replace('.',',')} m szerokości, ${(own.height/1000).toFixed(2).replace('.',',')} m wysokości.`};
    const fill=()=>{for(const k in nums)nums[k].value=own[k];about()},showKinds=()=>kinds.replaceChildren(chips(KINDS,own.body,id=>{own.body=id;if(!known)[own.len,own.width,own.height,own.base]=KIND_SIZE[id];fill();rebuild()},'Nadwozie'));
    const look=q=>{const hits=known===q?[]:findModels(q);list.replaceChildren(...hits.map(m=>{const b=btn('',()=>{Object.assign(own,{name:m.name,body:m.body,len:m.len,width:m.width,height:m.height,base:m.base});known=m.name;input.value=m.name;input.blur();list.replaceChildren();showKinds();fill();tell(m.body==='liftback'?'Liftback wygląda jak sedan, ale klapa otwiera się razem z szybą. Jeśli wolisz sedana, wybierz go niżej.':'');rebuild()},'');b.append(make('b','',m.name),make('small','',`${years(m)}, ${KINDS.find(k=>k[0]===m.body)[1].toLowerCase()}`));return b}));if(q.trim().length>2&&!hits.length&&known!==q)list.append(make('p','','Nie ma go na liście. Wybierz nadwozie i wpisz wymiary z instrukcji auta.'))};
    const input=text(own.name,40,v=>{known=null;own.name=v;look(v)},{placeholder:'np. Skoda Octavia 2025',enterKeyHint:'done'});
    dims.append(make('summary','','Wymiary w milimetrach'));const grid=make('div','dims');for(const [k,n] of [['len','Długość'],['width','Szerokość bez lusterek'],['height','Wysokość'],['base','Rozstaw osi']]){const i=nums[k]=text(own[k],4,v=>{const q=+v.replace(/\D/g,'');if(q>=LIMITS[k][0]&&q<=LIMITS[k][1]){own[k]=q;known||='własne';about();later()}},{inputMode:'numeric'});i.onblur=()=>{i.value=own[k]};grid.append(field(n,i))}dims.append(grid);
    // gotowe projekty: punkt startu, który można dowolnie zmieniać; tablica i nazwa zostają
    const row=make('div','designs');for(const d of DESIGNS){const b=btn('',()=>{const [len,width,height,base]=KIND_SIZE[d.body];Object.assign(own,{body:d.body,len,width,height,base,paint:d.paint,wheel:d.wheel,rim:d.rim,tint:!!d.tint,parts:{...d.parts},shape:null});if(!own.name){own.name=d.name;input.value=d.name}known=own.name;showKinds();fill();for(const q of row.children)q.setAttribute('aria-pressed',q===b);tell('');rebuild()},''),i=make('img');i.src=`./assets/garaz/projekt-${d.id}.webp`;i.alt='';i.loading='lazy';i.width=240;i.height=140;b.append(i,make('span','',d.name));b.setAttribute('aria-pressed',false);row.append(b)}
    showKinds();about();if(!files.glb)body.append(make('h3','first','Gotowe projekty'),row);body.append(field('Jakie masz auto?',input),list,make('h3','','Nadwozie'),kinds,info,dims);
    if(!fresh){let sure=false;const b=btn('Usuń moje auto',async()=>{if(!sure){sure=true;b.textContent='Na pewno usunąć? Dotknij jeszcze raz';return}await store.clear().catch(()=>{});prime(null);remove()},'wide bad');body.append(b)}
  }

  /* 2. kolor, felgi, szyby, napisy */
  function stepLook(){
    let ofFile=null;
    const pal=swatches(paints,files.glb&&!own.repaint?'':own.paint,c=>setPaint(c)),spot=make('div','tap'),custom=make('input');custom.type='color';custom.value=own.paint;custom.oninput=()=>{pal.mark(custom.value);setPaint(custom.value)};const setPaint=c=>{own.paint=c;custom.value=c;if(files.glb&&!own.repaint){own.repaint=true;ofFile?.setAttribute('aria-checked',false);rebuild()}view?.auto?.setPaint(c);view?.draw()};
    const pick=file('Weź kolor ze zdjęcia','image/*',async f=>{const c=await toCanvas(await f.arrayBuffer(),f.type,1000),x=c.getContext('2d',{willReadFrequently:true}),d=x.getImageData(0,0,c.width,c.height),dot=make('i');spot.replaceChildren(make('p','','Dotknij lakieru w równym świetle, z dala od odbić.'),c,dot);dot.hidden=true;
      c.onclick=e=>{const r=c.getBoundingClientRect(),u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height,col=pickColor(d.data,c.width,c.height,u*c.width,v*c.height,Math.round(c.width/110));if(!col)return;dot.hidden=false;dot.style.left=c.offsetLeft+u*r.width+'px';dot.style.top=c.offsetTop+v*r.height+'px';dot.style.background=col;pal.mark(col);setPaint(col)}});
    const tint=btn('Ciemne szyby z tyłu',()=>{own.tint=!own.tint;tint.setAttribute('aria-checked',own.tint);rebuild()},'wide switch');tint.setAttribute('role','switch');tint.setAttribute('aria-checked',own.tint);
    if(files.glb){
      // wgrany model: lakier, felgi i tablica zmieniają się w nim samym
      const A=view?.auto,can=!!A?.paintable;ofFile=btn('Lakier z modelu',()=>{own.repaint=!own.repaint;ofFile.setAttribute('aria-checked',!own.repaint);pal.mark(own.repaint?own.paint:'');rebuild()},'wide switch');ofFile.setAttribute('role','switch');ofFile.setAttribute('aria-checked',!own.repaint);
      if(can)body.append(make('h3','','Kolor'),pal,field('Inny kolor',custom),pick,spot,ofFile);else body.append(make('h3','','Kolor'),make('p','','W tym modelu nie da się odróżnić lakieru od reszty, więc zostaje jego kolor.'));
      body.append(make('h3','','Felgi'));if(A?.wheels){body.append(chips([['','Z modelu'],...WHEELS],own.glbWheel||'',id=>{own.glbWheel=id;rebuild()},'Felgi'));const col=swatches(RIMS,own.glbRim,c=>{own.glbRim=c;own.rim=c;rebuild()});body.append(col,btn('Kolor felg z modelu',()=>{own.glbRim='';col.mark('');rebuild()}))}else body.append(make('p','','W tym modelu koła są zlane z nadwoziem, więc felg nie da się zmienić.'));
      if(A?.plated)body.append(field('Tablica rejestracyjna',text(own.plate,9,v=>{own.plate=cleanPlate(v);later()},{placeholder:'nie trzeba wpisywać',autocapitalize:'characters'})),make('p','','Tablica zostaje na tym telefonie. Nigdzie jej nie wysyłamy.'));
      return;
    }
    body.append(make('h3','','Kolor'),pal,field('Inny kolor',custom),pick,spot,make('h3','','Felgi'),chips(WHEELS,own.wheel,id=>{own.wheel=id;rebuild()},'Felgi'),swatches(RIMS,own.rim,c=>{own.rim=c;rebuild()}),tint,
      field('Tablica rejestracyjna',text(own.plate,9,(v,i)=>{own.plate=cleanPlate(v);later()},{placeholder:'nie trzeba wpisywać',autocapitalize:'characters'})),field('Napis na klapie',text(own.text,14,v=>{own.text=v;later()},{placeholder:'nie trzeba wpisywać'}),files.photo?'Na klapie jest zdjęcie, więc napis z niego widać zamiast tego.':''),make('p','','Tablica, napis i zdjęcia zostają na tym telefonie. Nigdzie ich nie wysyłamy.'));
  }

  /* 3. części */
  function stepParts(){
    if(files.glb)return body.append(make('p','','Części wymieniasz w nadwoziach z aplikacji. Wgrany model ma własne, a jego kolor i felgi zmienisz w zakładce Wygląd.'));
    const face={front:Math.PI-.5,grille:Math.PI-.25,rear:.35,spoiler:.6,exhaust:.3,roof:.8,rails:.9,guard:1.1,caliper:1.35};
    for(const k in PARTS){if(noPart(own.body,k)||k==='caliper'&&['steel','aero'].includes(own.wheel))continue;const [label,list]=PARTS[k];body.append(make('h3','',label),chips([['','Fabryczne'],...list],own.parts?.[k]||'',id=>{const p={...own.parts};if(id)p[k]=id;else delete p[k];own.parts=p;rebuild();view?.turn(face[k])},label))}
    if(files.photo||files.nose)body.append(make('p','','Na tej stronie auta, którą zakrywa zdjęcie, zmiany nie będą widoczne.'));
    body.append(btn('Przywróć fabryczne części',()=>{own.parts={};rebuild();draw()}));
  }

  /* 4. zdjęcie tyłu i plik 3D */
  const pixels=c=>c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height).data;
  /** Układa zdjęcie jednej strony auta na modelu. Kolor auta bierze się z tyłu, a gdy go nie ma, z boku; pozostałe zdjęcia dostają ten sam odcień. */
  const plain=()=>rearOf({...clean(),shape:null}),rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
  /** Kształt nadwozia z obrysu na jednym zdjęciu; wynik trafia do own.shape, a linia i pary punktów do shots. */
  const mold=(kind,d,px)=>{
    const q=shots[kind],c=q.source,paint=rgb(own.paint);q.fit=null;if(!own.mold)return;
    try{q.fit=kind==='side'?sideShape(q.base.S,q.base,d,c.width,c.height,px,{own:q.own,r:q.wheels?.r||0,paint,line:q.line||null}):faceShape(px,d,c.width,c.height,{own:q.own,paint,floor:kind==='nose'&&!q.auto,sure:!!q.auto});if(q.fit?.marks)q.marks=q.fit.marks.map(p=>[p[0]/c.width,p[1]/c.height])}catch(e){console.warn('[moje auto] obrys',e)}
    const S={...own.shape};if(kind==='side')for(const k of ['y','c0','a','b','c1','ax','R'])delete S[k];else delete S[kind==='photo'?'rear':'nose'];
    if(q.fit)Object.assign(S,kind==='side'?q.fit.shape:{[kind==='photo'?'rear':'nose']:q.fit.shape});own.shape=S;
  };
  const straighten=(kind,again=true)=>{
    const q=shots[kind],c=q.source,side=kind==='side',d=pixels(c),px=q.marks.map(p=>[p[0]*c.width,p[1]*c.height]),was=own.paint,first=side?sideMarks(q.base):modelMarks(q.base,kind==='nose'?q.base.nose.marks:q.base.marks);
    const col=bodyColor(d,c.width,c.height,px,first,side?doorSpots(first):null),lead=kind==='photo'||side&&!files.photo;if(col&&lead)own.paint=col;
    if(again||!q.fit)mold(kind,d,px);const t=rearOf(clean());let model=side?sideMarks(t):modelMarks(t,kind==='nose'?t.nose.marks:t.marks),from=px;
    // z obrysem punktów jest dużo i leżą dokładnie na nowej bryle
    if(side&&q.fit){model=q.fit.pairs.map(([[z,y]])=>[(z-t.side.z0)/(t.side.z1-t.side.z0),(t.y1-y)/(t.y1-t.y0)]);from=q.fit.pairs.map(p=>p[1]);const g=spline(model,from);if(g&&q.auto)q.marks=sideMarks(t).map((p,i)=>q.own.has(i)?q.marks[i]:g(...p)).map((p,i)=>q.own.has(i)?p:[clamp(p[0]/c.width,0,1),clamp(p[1]/c.height,0,1)])}
    if(q.fit?.marks)from=q.fit.marks;
    const [w,h]=fitSize(1000*(side?t.side.z1-t.side.z0:2*t.w)/(t.y1-t.y0),1000,side?1024:PHOTO_MAX),fill=rgb(own.paint),o=make('canvas');o.width=w;o.height=h;
    o.getContext('2d').putImageData(new ImageData(unwrap(d,c.width,c.height,from,model,w,h,fill,{...(side&&!q.fit&&{ring:[0,1,9,2,3,6,8,7]}),poly:q.fit?.line||null,gain:col&&!lead?matchGain(col,own.paint):undefined}),w,h),0,0);files[kind]=o;dirty.add(kind);
    // lampy ze zdjęcia: prostokąt z obu stron, przeniesiony na model
    if(q.lamps&&kind==='photo'){const f=spline(from,model),b=q.lamps.map((l,k)=>[[l.x0,l.y0],[l.x1,l.y0],[l.x0,l.y1],[l.x1,l.y1]].map(p=>f(p[0]*c.width,p[1]*c.height)).map(p=>[(p[0]*2-1)*(k?1:-1),p[1]])).flat();if(b.every(p=>p.every(Number.isFinite)))own.lamp={x0:clamp(Math.min(...b.map(p=>p[0])),0,.9),x1:clamp(Math.max(...b.map(p=>p[0])),.1,1),y0:clamp(Math.min(...b.map(p=>p[1])),0,.95),y1:clamp(Math.max(...b.map(p=>p[1])),.05,1)}}
    if(again&&(own.mold||lead&&was!==own.paint))for(const k of SHOTS)if(k!==kind&&shots[k].source)straighten(k,false);
    if(again)rebuild()};
  /** Przeciąganie w obrębie obrazka: f dostaje położenie w ułamkach. */
  const drag=(el,area,f,end)=>{let off=null;el.style.touchAction='none';el.onpointerdown=e=>{e.preventDefault();e.stopPropagation();const r=area.getBoundingClientRect();off=f(null,[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]);try{el.setPointerCapture(e.pointerId)}catch(x){}};el.onpointermove=e=>{if(!off)return;const r=area.getBoundingClientRect();f(off,[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height])};el.onpointerup=el.onpointercancel=()=>{if(off){off=null;end?.()}}};
  const FACE={photo:.12,side:-1.45,nose:Math.PI-.12},LINES={photo:[[0,1,3,4,5,6],[0,1,2,7]],nose:[[0,1,3,4,5,6],[0,1,2,7]],side:[[0,1,9,2,3,6,8,7],[5,4]]};
  function corners(place){
    const kind=shot,S=shots[kind],source=S.source,names={photo:MARKS,side:SIDE_MARKS,nose:NOSE_MARKS}[kind],good=()=>(kind==='side'?goodSide:goodMarks)(S.marks);
    const ns='http://www.w3.org/2000/svg',wrap=make('div','quad'),svg=document.createElementNS(ns,'svg'),lens=make('canvas','lens');svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');const polys=LINES[kind].map((l,i)=>{const p=document.createElementNS(ns,'polygon');if(i)p.classList.add('pane');svg.append(p);return p});lens.width=lens.height=192;lens.hidden=true;wrap.append(source,svg);
    const hs=names.map((n,i)=>{const b=make('button','grip'+(kind==='side'&&(i===4||i===5)?' hub':''));b.type='button';b.setAttribute('aria-label',n);b.hidden=!S.hand;return b});
    const path=document.createElementNS(ns,'polyline');svg.append(path);const trace=()=>{const l=S.fit?.line;path.setAttribute('points',l?l.map(p=>p[0]/source.width*100+','+p[1]/source.height*100).join(' '):'')};
    const show=()=>{polys.forEach((p,i)=>p.setAttribute('points',LINES[kind][i].map(j=>S.marks[j][0]*100+','+S.marks[j][1]*100).join(' ')));polys[0].classList.toggle('bad',!good());trace();hs.forEach((b,i)=>{b.style.left=S.marks[i][0]*100+'%';b.style.top=S.marks[i][1]*100+'%'})};
    // koła ustawiają resztę boku, dopóki ktoś nie przesunie danej kropki sam
    const follow=i=>{if(kind!=='side'||i!==4&&i!==5)return;const [w,h]=[source.width,source.height],px=S.marks.map(p=>[p[0]*w,p[1]*h]);sideFromWheels(S.base,px[4],px[5]).forEach((p,j)=>{if(j!==4&&j!==5&&!S.own.has(j))S.marks[j]=[clamp(p[0]/w,0,1),clamp(p[1]/h,0,1)]})};
    // lupa po drugiej stronie zdjęcia, bo palec zasłania kropkę
    const zoom=i=>{const [u,v]=S.marks[i],x=lens.getContext('2d'),s=source.width*.14;lens.hidden=false;lens.style.left=u<.5?'auto':'6px';lens.style.right=u<.5?'6px':'auto';x.fillStyle='#111';x.fillRect(0,0,192,192);x.drawImage(source,u*source.width-s/2,v*source.height-s/2,s,s,0,0,192,192);x.strokeStyle='#fff';x.lineWidth=2;x.beginPath();x.moveTo(96,76);x.lineTo(96,116);x.moveTo(76,96);x.lineTo(116,96);x.stroke()};
    const done=()=>{lens.hidden=true;if(good()){tell('');straighten(kind);show();view?.turn(FACE[kind])}else tell('Kropki się krzyżują albo są za blisko siebie')};
    hs.forEach((b,i)=>{const go=p=>{S.marks[i]=p.map(n=>clamp(n,0,1));S.own.add(i);S.line=null;follow(i);show()};drag(b,source,(off,p)=>{if(!off)return zoom(i),tell(names[i]),[S.marks[i][0]-p[0],S.marks[i][1]-p[1]];go([p[0]+off[0],p[1]+off[1]]);zoom(i)},done);
      b.onkeydown=e=>{const k={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!k)return;e.preventDefault();go(S.marks[i].map((n,j)=>n+k[j]*.005));clearTimeout(b.t);b.t=setTimeout(done,300)};wrap.append(b)});
    wrap.append(lens);show();for(const p of polys)p.toggleAttribute('hidden',!S.hand);place.append(make('p','',!S.hand?'Auto znalezione. Zielona linia to jego obrys. Jeśli podgląd wygląda dobrze, nic nie musisz robić.':kind==='side'?'Dwie zielone kropki mają być na środkach kół, a reszta przesuwa się z nimi. Potem popraw te, które nie trafiły.':'Kropki mają być na rogach dachu, dolnych rogach szyby, zewnętrznych brzegach lamp i na dole zderzaka.'),wrap);
    if(!S.hand)place.append(btn('Popraw ręcznie',()=>{S.hand=true;redrawPhoto()}));
    if(kind==='side')place.append(btn('Odwróć auto na zdjęciu',async()=>{await take(kind,flip(source),true);if(!gone)redrawPhoto()}));
  }
  const flip=c=>{const o=make('canvas');o.width=c.width;o.height=c.height;const x=o.getContext('2d',{willReadFrequently:true});x.translate(o.width,0);x.scale(-1,1);x.drawImage(c,0,0);return o};
  /** Nowe zdjęcie. Najpierw sieć wycina auto z tła i z sylwetki wychodzą koła, obrys i kropki; gdy się nie uda, zostaje dawny sposób z ręcznym ustawianiem. */
  async function take(kind,c,keep=false){
    const base=plain(),tall=!['liftback','sedan','gt','volt','pickup'].includes(own.body),side=kind==='side';let blob=null;
    tell('Szukam auta na zdjęciu… Za pierwszym razem pobieram do tego ok. 9 MB.');
    try{const {cutCar}=await import('./mojeauto-maska.js?v=151');blob=carBlob(await cutCar(c));if(blob&&side&&!keep&&!frontLeft(blob,pixels(c),c.width,c.height)){c=flip(c);blob=carBlob(await cutCar(c))}}catch(e){console.warn('[moje auto] wycinanie',e)}
    if(gone)return;const S={source:c,own:new Set(),base,lamps:null,auto:false,hand:false},w=c.width,h=c.height,d=pixels(c),px=p=>[clamp(p[0]/w,0,1),clamp(p[1]/h,0,1)];
    if(kind==='photo'){S.lamps=findLamps(d,w,h);own.lamp=null}
    if(side){
      const m=base.side.marks,B=m[4][0]-m[5][0],ratio=B/m[4][1];if(blob){S.wheels=wheelsOf(blob,d,w,h,{base:B,len:own.len/1000,ratio});S.line=sideLine(blob,w,h);S.auto=true}else S.wheels=findTyres(d,w,h,ratio);
      S.marks=sideFromWheels(base,S.wheels?.back||[w*.77,h*.62],S.wheels?.front||[w*.23,h*.62]).map(px);
    }else{
      const f=blob&&faceMarks(blob,d,w,h,{lamps:S.lamps,paint:files.photo||files.side?rgb(own.paint):null});if(f&&goodMarks(f)){S.marks=f;S.auto=true}else S.marks=guessMarks(S.lamps,w,h,kind==='photo'&&tall);
      // kolor lakieru znamy dopiero teraz, a pomaga znaleźć dół szyby
      if(S.auto&&kind==='photo'){const col=bodyColor(d,w,h,S.marks.map(p=>[p[0]*w,p[1]*h]),modelMarks(base)),g=col&&faceMarks(blob,d,w,h,{lamps:S.lamps,paint:rgb(col)});if(g&&goodMarks(g))S.marks=g}
    }
    S.hand=!S.auto;shots[kind]=S;straighten(kind);view?.turn(FACE[kind]);tell('');
  }
  let redrawPhoto=()=>{};
  /** Przełącznik do porównania: bryła z obrysu albo ogólne nadwozie. */
  function moldSwitch(){
    const g=make('div'),b=btn('Kształt z obrysu (próba)',()=>{own.mold=!own.mold;own.shape=null;for(const k of SHOTS)if(shots[k].source){shots[k].fit=null;straighten(k,false)}for(const k of SHOTS)if(shots[k].source)straighten(k,false);rebuild();redrawPhoto()},'wide switch');
    b.setAttribute('role','switch');b.setAttribute('aria-checked',!!own.mold);const lost=SHOTS.some(k=>files[k]&&!shots[k].source);b.disabled=lost;
    g.append(b,make('p','',lost?'Żeby zmienić kształt, wybierz zdjęcia jeszcze raz.':['pickup','van'].includes(own.body)?'Działa dla aut osobowych.':shots.side.source&&own.mold&&!shots.side.fit?'Nie udało się odczytać obrysu z boku. Popraw kropki albo zrób zdjęcie na spokojniejszym tle.':'Bryła auta powstaje z linii, którą aplikacja widzi na zdjęciach. Najwięcej daje zdjęcie z boku. Zielona linia to odczytany obrys.'));return g;
  }
  function lamps(place){
    const wrap=make('div','quad'),img=make('canvas'),a=make('div','lamp'),b=make('div','lamp'),grip=make('button','grip');img.width=files.photo.width;img.height=files.photo.height;img.getContext('2d').drawImage(files.photo,0,0);grip.type='button';grip.setAttribute('aria-label','Rozmiar światła');wrap.append(img,b,a,grip);
    // lampa opisana od środka auta; prawa jest wzorem, lewa odbiciem
    const show=()=>{const q=own.lamp,w=(q.x1-q.x0)*50+'%',h=(q.y1-q.y0)*100+'%';for(const e of [a,b]){e.style.width=w;e.style.height=h;e.style.top=q.y0*100+'%'}a.style.left=50+q.x0*50+'%';b.style.left=50-q.x1*50+'%';grip.style.left=50+q.x0*50+'%';grip.style.top=q.y1*100+'%'};
    const move=(sx,inv)=>(off,p)=>{const x=inv?1-p[0]:p[0],u=x*2-1,v=p[1],q=own.lamp;if(!off)return [q.x0-u,q.y0-v];const w=q.x1-q.x0,h=q.y1-q.y0,x0=clamp(u+off[0],0,1-w),y0=clamp(v+off[1],0,1-h);own.lamp={x0,x1:x0+w,y0,y1:y0+h};show()};
    drag(a,img,move(1,false),rebuild);drag(b,img,move(-1,true),rebuild);drag(grip,img,(off,p)=>{const u=p[0]*2-1,q=own.lamp;if(!off)return [q.x0-u,q.y1-p[1]];own.lamp={...q,x0:clamp(u+off[0],0,q.x1-.06),y1:clamp(p[1]+off[1],q.y0+.03,1)};show()},rebuild);show();
    place.append(make('p','','Przesuń ramkę na światła. Druga strona ustawia się sama, okrągły uchwyt zmienia rozmiar.'),wrap);
  }
  function recolor(){
    const by=files.glb.userData.credit,out=[];
    out.push(make('p','','Kolor i felgi zmienisz w zakładce Wygląd.'));
    if(by)out.push(make('p','',`Model: ${[by.title,by.author].filter(Boolean).join(', ')}. ${by.license?'Licencja: '+by.license:''}`));return out;
  }
  function stepPhoto(){
    const place=make('div'),state=make('div');const redraw=()=>{body.textContent='';stepPhoto()};
    const bad=t=>Object.assign(Error(t),{plain:t});
    /** Model z pliku albo z serwera: odchudzenie, sprawdzenie, podgląd. */
    const bring=async(buf,turn=0)=>{let scene,slimmed=null;try{scene=await readGlb(buf,true)}catch(e){throw bad(/draco|meshopt|ktx2/i.test(e.message)?'Ten model jest skompresowany. Zapisz go bez kompresji i spróbuj jeszcze raz.':/^(To nie|Potrzebny|Plik|W pliku|Model ma)/.test(e.message)?e.message:'Nie udało się odczytać modelu')}let ready=buf;try{const {slim}=await import('./mojeauto-slim.js?v=151');slimmed=await slim(scene,{len:own.len/1000,credit:scene.userData.credit||null,say:tell});if(slimmed.buf.byteLength>GLB_MAX)throw Error('po odchudzeniu nadal za duży');free(scene);ready=slimmed.buf;scene=await readGlb(ready)}
        catch(e){console.warn('[moje auto] odchudzanie',e);if(gone)return;if(buf.byteLength>GLB_MAX)throw bad('Nie udało się odchudzić tego modelu. Spróbuj z innym.');scene=await readGlb(buf);slimmed=null}
        if(gone)return;tell(slimmed&&slimmed.from>slimmed.tris*1.1?`Gotowe. Model ma teraz ${Math.round(slimmed.tris/1000)} zamiast ${Math.round(slimmed.from/1000)} tys. trójkątów.`:'');
        files.glb=scene;files.glbRaw={buf:ready,type:'model/gltf-binary'};dirty.add('glb');const z=new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3());own.turn=(z.x>z.z?1:0)+turn;own.repaint=false;own.glbWheel=own.glbRim='';rebuild();};
    // token zostaje w telefonie i idzie tylko do serwera Hugging Face
    const hf=()=>{try{return localStorage.getItem('navHf')||''}catch(e){return ''}},limit=make('details'),key=text(hf(),80,v=>{v=v.trim();try{if(/^hf_\w{10,}$/.test(v))localStorage.setItem('navHf',v);else if(!v)localStorage.removeItem('navHf')}catch(e){}},{type:'password',placeholder:'hf_…',autocapitalize:'off'}),site=make('a','wide pick','Otwórz stronę z tokenami');site.href='https://huggingface.co/settings/tokens';site.target='_blank';site.rel='noopener noreferrer';
    limit.append(make('summary','','Skończył się limit? Użyj darmowego konta'),make('p','','Załóż darmowe konto na huggingface.co i utwórz token typu Fine-grained, bez zaznaczania żadnych uprawnień. Wklej go tutaj. Zostaje w tym telefonie. Nie wklejaj tokenu z uprawnieniami i nikomu go nie wysyłaj.'),site,field('Token',key));
    const magic=make('label','wide pick main','Zrób model 3D ze zdjęć'),many=make('input');many.type='file';many.accept='image/*';many.multiple=true;magic.append(many);
    many.onchange=async()=>{const list=[...many.files];many.value='';if(!list.length)return;many.disabled=true;magic.classList.add('busy');try{tell('Wczytuję zdjęcia…');const pics=[];for(const f of list.slice(0,6))pics.push(await toCanvas(await f.arrayBuffer(),f.type,1280));const {photosToGlb}=await import('./mojeauto-model3d.js?v=151'),buf=await photosToGlb(pics,{say:tell,alive:()=>!gone,token:hf()});if(!buf||gone)return;await bring(buf,2);tell('Gotowe. Jeśli auto stoi tyłem do przodu, obróć je niżej.');view?.turn(.5);redraw()}
      catch(e){console.warn('[moje auto] model 3D',e);tell(e.plain||'Nie udało się zrobić modelu. Spróbuj jeszcze raz.')}finally{many.disabled=false;magic.classList.remove('busy')}};
    body.append(make('h3','','Model 3D ze zdjęć'),make('p','','Wybierz naraz 3 do 6 zdjęć: przód ukosem, tył ukosem, bok, przód i tył. Całe auto w kadrze, telefon prosto. Z telefonu wychodzi tylko auto wycięte z tła, razem z tablicą. Model liczy darmowy serwer Hugging Face, zwykle jeden model dziennie na sieć.'),magic,limit);
    const more=make('div'),find=make('a','wide pick','Znajdź model mojego auta');find.href='https://sketchfab.com/search?features=downloadable&type=models&q='+encodeURIComponent(own.name||'samochód');find.target='_blank';find.rel='noopener noreferrer';more.append(make('h3','','Gotowy model z pliku (GLB)'),make('p','','Model zastąpi całe auto, a zbyt dokładny sam się odchudzi. Limit to 160 MB. Używaj tylko takiego, do którego masz prawo.'),...(files.glb?[]:[find]),
      file(files.glb?'Wybierz inny plik':'Wybierz plik','',async f=>{if(f.size>GLB_RAW)throw bad('Plik jest za duży, limit to 160 MB');await bring(await f.arrayBuffer());redraw()}));
    if(files.glb){state.append(make('p','',view?.auto?.wheels?'Koła znalezione, będą się kręcić.':'Nie udało się znaleźć kół, więc nie będą się kręcić.'),btn('Obróć o 90 stopni',()=>{own.turn=(own.turn+1)%4;rebuild()}),...recolor(),btn('Usuń model',()=>{files.glb=files.glbRaw=null;dirty.add('glb');rebuild();redraw()},'wide bad'));more.append(state)}
    body.append(more);
    redrawPhoto=redraw;const NAMES=[['photo','Tył'],['side','Bok'],['nose','Przód']],HOW={photo:'Stań prosto za autem, 4 do 5 metrów dalej, z telefonem na wysokości klapy.',side:'Stań na wprost środka auta, jak najdalej się da, z telefonem na wysokości klamek. Całe auto ma być w kadrze. Drugi bok powstanie jako odbicie.',nose:'Stań prosto przed autem, 4 do 5 metrów dalej, z telefonem na wysokości maski.'};
    body.append(make('h3','','Zdjęcia na ogólnej bryle'),make('p','','Prostszy sposób, bez wysyłania czegokolwiek. Zdjęcia rób prosto, w pochmurny dzień.'),chips(NAMES.map(([k,n])=>[k,files[k]?n+' ✓':n]),shot,k=>{shot=k;view?.turn(FACE[k]);redraw()},'Strona auta'),make('p','',HOW[shot]),
      moldSwitch(),file(files[shot]?'Wybierz inne zdjęcie':'Zrób albo wybierz zdjęcie','image/*',async f=>{const kind=shot,c=await toCanvas(await f.arrayBuffer(),f.type,1600);if(gone)return;await take(kind,c);if(!gone)redraw()}),place);
    if(shots[shot].source)corners(place);
    if(files[shot]){if(shot==='photo'&&(!shots.photo.source||shots.photo.hand)){const on=!!own.lamp,sw=btn('Pokażę światła na zdjęciu',()=>{own.lamp=own.lamp?null:{x0:.62,x1:.97,y0:.42,y1:.54};rebuild();redraw()},'wide switch');sw.setAttribute('role','switch');sw.setAttribute('aria-checked',on);body.append(sw);if(on)lamps(body);else body.append(make('p','','Teraz światła są tam, gdzie w modelu nadwozia. Włącz, jeśli na Twoim aucie są w innym miejscu.'))}
      body.append(btn('Usuń to zdjęcie',()=>{files[shot]=null;dirty.add(shot);shots[shot]={};if(shot==='photo')own.lamp=null;rebuild();redraw()},'wide bad'))}
    body.append(make('p','','Gotowe auto i zdjęcia na ogólnej bryle zostają na tym telefonie.'));
  }

  async function finish(b){
    b.disabled=true;await loaded;if(gone)return;clearTimeout(timer);let o=clean(),lost='';
    const keep=async(key,has,raw)=>{if(!dirty.has(key))return;try{if(has)await store.put(key,await raw());else await store.del(key)}catch(e){console.warn('[moje auto] zapis',e);if(has)lost=key}};
    for(const k of SHOTS)await keep(k,o[k],()=>bytes(files[k]));await keep('glb',o.glb,()=>files.glbRaw);
    // brak miejsca: auto działa do zamknięcia strony, potem wróci bez pliku
    if(view){rebuild();try{await store.put('mini',await view.shot())}catch(e){console.warn('[moje auto] miniatura',e)}}
    o.stamp=Date.now();prime(o.stamp,files);if(gone)return;save(o,lost?(lost!=='glb'?'Zdjęcie nie zmieściło się w pamięci. Zniknie po zamknięciu strony.':'Model nie zmieścił się w pamięci. Zniknie po zamknięciu strony.'):'');
  }
  function draw(){
    body.textContent='';tell('');tabs.replaceChildren(...['Auto','Wygląd','Części','3D'].map((n,i)=>{const b=btn(n,()=>{step=i;draw()},step===i?'on':'');b.setAttribute('aria-pressed',step===i);return b}));
    [stepCar,stepLook,stepParts,stepPhoto][step]();const ok=btn('Zapisz',()=>finish(ok),step<3&&fresh?'':'main');foot.replaceChildren(ok);if(step<3){const n=btn('Dalej',()=>{step++;draw()},fresh?'main':'');foot.append(n)}root.scrollTop=0;
  }
  draw();
  try{view=preview(canvas)}catch(e){console.warn('[moje auto] podgląd',e);stage.hidden=true;tell('Podgląd 3D nie działa na tym urządzeniu')}
  rebuild();
  // pliki zapisane wcześniej dochodzą po chwili
  if(own.glb||SHOTS.some(k=>own[k]))loaded=(async()=>{const [g,...p]=await Promise.all(['glb',...SHOTS].map(k=>own[k]?store.get(k).catch(()=>null):null));for(const [i,k] of SHOTS.entries())try{if(p[i]&&!files[k])files[k]=await toCanvas(p[i].buf,p[i].type)}catch(e){}try{if(g&&!files.glb){files.glb=await readGlb(g.buf);files.glbRaw=g}}catch(e){}if(gone)return;rebuild();if(step)draw()})();
  return {dispose(){gone=true;import('./mojeauto-maska.js?v=151').then(m=>m.dropCutter()).catch(()=>{});clearTimeout(timer);view?.dispose();view=null}};
}
