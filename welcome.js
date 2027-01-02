// Pierwsze uruchomienie: trzy krótkie kroki przed mapą. Zwraca {token, truck, home}. Nic nie wysyła i nic nie jest obowiązkowe poza kluczem mapy w wersji testowej.
import {icon} from './icons.js?v=152';
export const validToken=t=>/^pk\.[\w-]{20,}\.[\w-]{10,}$/.test(String(t||'').trim());
/** Które kroki pokazać. */
export const stepsFor=({seen,token})=>[...(seen?[]:['hello']),...(token?[]:['token']),...(seen?[]:['place','ready'])];
export function runWelcome({name,steps,geo=globalThis.navigator?.geolocation}){
  return new Promise(resolve=>{
    const el=document.createElement('div'),out={token:null,truck:false,home:false};el.id='welcome';el.setAttribute('role','dialog');el.setAttribute('aria-label',name);document.body.append(el);
    let at=0;
    const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
    const next=()=>{at++;if(at<steps.length)draw();else{el.remove();resolve(out)}};
    const VIEW={
      hello(b){
        b.append(make('h1','','Nawigacja, która pokazuje drogę tak, jak ją widzisz'));const ul=make('ul');
        for(const [i,t,s] of [['route','Trasa w 3D','Pasy, zjazdy i budynki wokół Ciebie'],['report','Ostrzeżenia','Fotoradary, odcinkowe pomiary, wypadki i roboty'],['truck','Także dla ciężarówek','Wysokość, masa, zakazy i przerwy']]){const li=make('li');li.innerHTML=icon(i);const d=make('div');d.append(make('b','',t),make('small','',s));li.append(d);ul.append(li)}
        b.append(ul);return ['Zaczynamy',next];
      },
      token(b){
        b.append(make('h1','','Klucz do mapy'),make('p','','To wersja testowa. Wklej publiczny klucz Mapbox (zaczyna się od pk.). Zostanie tylko w tym telefonie.'));
        if(globalThis.navigator?.standalone)b.append(make('p','tip','Ikona na ekranie głównym ma osobną pamięć, dlatego klucz trzeba wkleić jeszcze raz. W Safari otwórz Neonav, a w menu wybierz „Skopiuj klucz mapy”.'));
        const i=make('input'),err=make('p','err','');i.placeholder='pk.…';i.autocomplete='off';i.spellcheck=false;i.setAttribute('aria-label','Klucz Mapbox');err.setAttribute('role','alert');b.append(i,err);
        return ['Zapisz klucz',()=>{const t=i.value.trim();if(!t){err.textContent='Najpierw wklej klucz: przytrzymaj pole i wybierz Wklej.';i.focus();return}if(t.startsWith('sk.')){err.textContent='To klucz tajny. Nie używaj go tutaj, skopiuj ten, który zaczyna się od pk.';return}if(!validToken(t)){err.textContent='Ten klucz jest niepełny. Skopiuj go w całości ze strony Mapbox.';return}out.token=t;next()}];
      },
      place(b){
        b.append(make('h1','','Gdzie jesteś?'),make('p','','Lokalizacja jest potrzebna, żeby prowadzić i pokazywać prędkość. Pozycję wysyłamy tylko do usług, które dają mapę, trasę, miejsca i pogodę.'));
        const info=make('p','err','');b.append(info);
        return ['Zezwól na lokalizację',btn=>{
          if(!geo){next();return}btn.disabled=true;btn.textContent='Czekam na zgodę…';
          geo.getCurrentPosition(next,e=>{if(e.code===1){info.textContent='Brak zgody. Możesz ją włączyć później w ustawieniach przeglądarki.';btn.disabled=false;btn.textContent='Dalej';btn.onclick=next}else next()},{enableHighAccuracy:false,timeout:12000,maximumAge:6e5});
        },'Później'];
      },
      ready(b){
        b.append(make('h1','','Czym jeździsz?'));const g=make('div','pick');g.setAttribute('role','radiogroup');
        for(const [v,i,t] of [[false,'car','Samochód osobowy'],[true,'truck','Ciężarówka']]){const q=make('button');q.innerHTML=icon(i);q.append(make('span','',t));q.setAttribute('role','radio');q.onclick=()=>{out.truck=v;for(const x of g.children)x.setAttribute('aria-checked',x===q)};q.setAttribute('aria-checked',out.truck===v);g.append(q)}
        b.append(g);const h=make('button','line');h.innerHTML=icon('home');h.append(make('span','','Ustaw też adres domu'));h.setAttribute('role','checkbox');h.setAttribute('aria-checked','false');h.onclick=()=>{out.home=!out.home;h.setAttribute('aria-checked',out.home)};b.append(h);
        return ['Pokaż mapę',next];
      }
    };
    function draw(){
      el.textContent='';const body=make('div','body'),[text,act,skip]=VIEW[steps[at]](body);el.append(body);const foot=make('div','foot');
      if(steps.length>1){const d=make('div','dots');d.setAttribute('aria-label',`Krok ${at+1} z ${steps.length}`);for(let i=0;i<steps.length;i++)d.append(make('i',i===at?'on':''));foot.append(d)}
      const go=make('button','main',text);go.onclick=()=>act(go);foot.append(go);if(skip){const s=make('button','later',skip);s.onclick=next;foot.append(s)}el.append(foot);go.focus?.({preventScroll:true});
    }
    draw();
  });
}
