// Karta PRO: pokazuje różnicę i nic nie blokuje. Nie otwiera się sama ani w czasie jazdy.
import {icon} from './icons.js?v=152';
import {compare} from './features.js?v=152';
export function initPro({ent,release,billing,products=[],driving,say,packs}){
  const el=document.createElement('div');el.id='pro';el.hidden=true;document.body.append(el);
  const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
  const why={podgląd:'Wersja testowa: oba warianty są dostępne za darmo.',wygasło:'PRO wygasło. Nawigacja działa dalej w wersji FREE.','bez połączenia ze sklepem':'PRO działa. Zakup potwierdzimy po powrocie internetu.','brak połączenia ze sklepem':'Nie udało się połączyć ze sklepem. Nawigacja działa normalnie.','nie udało się potwierdzić zakupu':'Nie udało się teraz potwierdzić zakupu. Spróbujemy ponownie.'};
  let offers=null;
  async function draw(){
    const pro=ent.state.tier==='pro';el.textContent='';
    const head=make('header');head.append(make('b','',pro?'Masz wersję PRO':'Wersja PRO'));const x=make('button','shut');x.innerHTML=icon('close');x.setAttribute('aria-label','Zamknij');x.onclick=close;head.append(x);el.append(head);
    // porównanie: ten sam kadr, przesuwany podział
    const box=make('div','ba');box.innerHTML='<img src="./assets/pro/pro.jpg" alt="Ten sam widok w wersji PRO"><div><img src="./assets/pro/free.jpg" alt="Widok w wersji FREE"></div><span>FREE</span><span>PRO</span><input type="range" min="0" max="100" value="50" aria-label="Porównaj FREE i PRO">';
    const range=box.querySelector('input');range.oninput=()=>box.style.setProperty('--cut',range.value+'%');el.append(box,make('small','note','Scena przykładowa. Wygląd okolicy zależy od danych mapy.'));
    const t=make('table');t.innerHTML='<thead><tr><th>Funkcja</th><th>FREE</th><th>PRO</th></tr></thead>';const body=make('tbody');
    for(const [text,f,p] of compare()){const tr=make('tr');tr.append(make('td','',text));for(const v of [f,p]){const c=make('td',v?'yes':'no',v?'✓':'–');c.setAttribute('aria-label',v?'jest':'brak');tr.append(c)}body.append(tr)}
    t.append(body);el.append(t);
    if(why[ent.state.reason])el.append(make('p','',why[ent.state.reason]));
    const row=make('div','row');
    if(!release){for(const [tier,name] of [['free','Pokaż FREE'],['pro','Pokaż PRO']]){const b=make('button',ent.state.tier===tier?'main':'',name);b.onclick=()=>{ent.preview(tier);draw();say(tier==='pro'?'Widok PRO':'Widok FREE')};row.append(b)}}
    else if(billing){
      if(!pro)for(const o of offers||[]){const b=make('button','main',`${o.name} · ${o.price}`);b.onclick=async()=>{b.disabled=true;try{await billing.buy(o.id);await ent.refresh();say(ent.state.tier==='pro'?'PRO włączone. Dziękuję!':'Zakup czeka na potwierdzenie')}catch(e){if(!e?.cancelled)say('Zakup się nie udał. Nic nie zostało zmienione')}draw()};row.append(b)}
      if(!pro&&offers&&!offers.length)el.append(make('p','','Zakup jest chwilowo niedostępny.'));
      const b=make('button','','Przywróć zakup');b.onclick=async()=>{b.disabled=true;await ent.refresh();say(ent.state.tier==='pro'?'PRO przywrócone':'Nie znaleziono aktywnego zakupu');draw()};row.append(b);
    }else el.append(make('p','','PRO kupisz w aplikacji na Androida.'));
    el.append(row);if(pro)await regions();
    if(release&&billing&&!pro&&!offers){offers=await billing.offers(products).catch(()=>[]);if(!el.hidden)draw()}
  }
  /* paczki regionów */
  async function regions(){
    const m=await packs?.source.manifest().catch(()=>null),have=await packs?.store.list().catch(()=>({}))||{},box=make('div','packs');box.append(make('b','','Paczki na brak zasięgu'));
    box.append(make('p','','Nową trasę i mapę bazową nadal pobieramy z internetu.'));if(!m?.regiony?.length)box.append(make('p','','Nie ma jeszcze żadnych paczek do pobrania.'));
    for(const r of m?.regiony||[]){
      const line=make('div','row'),b=make('button');line.append(make('span','',`${r.nazwa} · ${(r.bajty/1e6).toFixed(0)} MB`),b);box.append(line);
      if(have[r.id]?.wersja===m.wersja){b.textContent='Usuń';b.onclick=async()=>{b.disabled=true;await packs.store.remove(m,r,m.regiony.filter(q=>q!==r&&have[q.id]));draw()};continue}
      b.textContent=have[r.id]?'Aktualizuj':'Pobierz';let stop=null;
      b.onclick=async()=>{if(stop){stop.abort();return}stop=new AbortController();
        try{const q=await packs.store.download(m,r,{signal:stop.signal,onProgress:(a,n)=>{b.textContent=`Przerwij · ${Math.floor(a/n*100)}%`}});say(q.ready?`${r.nazwa}: pobrane. Budynki, drogi i miejsca zadziałają bez zasięgu`:'Przerwano. Następnym razem dokończymy');}catch(e){say(e.message)}stop=null;draw()};
    }
    if(!el.querySelector('.packs'))el.append(box);
  }
  function close(){el.hidden=true;document.body.classList.remove('proOpen')}
  async function open(){if(driving())return say('Kartę PRO otworzysz po zakończeniu jazdy');el.hidden=false;document.body.classList.add('proOpen');await draw();el.scrollTop=0}
  return {open,close};
}
