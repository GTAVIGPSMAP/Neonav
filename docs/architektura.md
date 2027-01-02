# Architektura warstwy jazdy (v30)

| Moduł | Rola |
|---|---|
| `car.js` | bryła auta, lakier (clearcoat + odbicia pory dnia), światła, koła, cień: `makeCar()`, `update()` |
| `places.js` | miejsca i marki: „Po trasie”, piny, radar, karta, galerie |
| `core/src/brands/registry.ts` → `lib/` | BrandRegistry: marki, kolory, monogramy, ikony zastępcze |
| `prefetch.js` | punkt wyprzedzenia, kolejka okolic przed autem |
| `trail.js` | ślad przejazdu i wykrywanie parkowania |
| `drive-ui.js` | etapy HUD, pasy, korki, radar, kierunkowskaz, cofanie |
| `city.js`, `facade.js`, `trees.js` | budowa miasta w kawałkach, wyrastanie nowych obiektów, elewacje, drzewa |

## Synchronizacja świateł

`updateNav()` → `signalFor()` → `signalNow` → `car.update({signal, blink})` i `body[data-blink]` (strzałka w karcie).
STOP: spadek prędkości albo postój w czasie prowadzenia. Cofanie: `createReverse()` (nagłe odwrócenie kursu przy wolnej jeździe).

## Pojawianie się budynków

1. `leadPoint()` wysuwa środek miasta przed auto (do 250 m), `prefetcher` pobiera 2–4 następne okolice do IndexedDB.
2. Cechy domów i drzew losuje pozycja w świecie, więc przebudowa niczego nie zmienia.
3. `city.seen()` mówi, co było już widać; reszta wyrasta w 280 ms, detale przenikają w 220 ms.
4. Budowa: 6 ms na klatkę, w zakręcie 3 ms (`CONFIG.lod`).

## Cache

| Klucz | Treść | Ważność |
|---|---|---|
| `osm2/<lon>/<lat>` | okolica z Overpass | 14 dni |
| `poi/<lon>/<lat>` | miejsca w pobliżu | 7 dni |
| `poi/trasa/<skrót>` | korytarz trasy, 26 km | 7 dni |
| `al/<skrót>` | fotoradary i przejazdy | 7 dni |

Ślad (`navTrail`) i parking (`navPark`) są tylko w localStorage telefonu.

## Tokeny HUD (`ui.css`)

`--ui-bg`, `--ui-bg-2`, `--ui-line`, `--ui-text`, `--ui-muted`, `--ui-accent`, `--ui-cyan`, `--ui-warn`, `--ui-over`, `--radar-w`, `--radar-h`, `--radar-frame`, `--radar-glass`, `--radar-cone`; tryb cichy: `body.quiet`.

## Logotypy

`assets/brands/<id>.svg` + wpis w `assets/brands/index.json`. Bez pliku: monogram marki → inicjały galerii → ikona kategorii.

## Płynność (v30)

- `area.js` + `area-worker.js` + `area-client.js`: pobieranie, rozpakowanie i łączenie danych w osobnym wątku; wynik przycięty do 620 m (dalej tylko wysokie sylwetki do 1 km).
- `quality.js`: poziomy `CONFIG.lod.levels` (gęstość obrazu i zasięg detali) dobierane z czasu klatki i opóźnienia karty graficznej; ostatni poziom pamięta `navQuality`.
- `upload()` w `mapbox.html`: nowe miasto trafia do karty graficznej po ok. 0,6 MB, dopiero potem podmiana.
- Kamera auta ma prawdziwą pozycję (`eyeOf`), bo od niej zależą odbicia i światło na lakierze.

## Wyszukiwarka (v31)

`search.js`: Photon (dane OSM, nazwy sklepów i firm) + geokoder Mapboxa (adresy) + miejsca wczytane w okolicy. Wynik układa zgodność z wpisanym tekstem, potem odległość.
Gdy sklep nie ma ulicy w danych („auchan rybnicka”), najpierw szukana jest okolica, potem sklep w pobliżu. Mapbox Search Box (rozliczany za zapytanie) tylko po SZUKAJ i gdy reszta nic nie znalazła.

## Pasy i teren (v32)

- `lanes.js`: liczba pasów w kierunku jazdy z tagów OSM (`lanes`, `lanes:forward`, `turn:lanes`), przesunięcie auta i wstęgi na środek właściwego pasa; przed skrętem w lewo lewy pas.
- `roadgeom.tapered()`: łagodne zwężenie, gdy sąsiednie odcinki mają różną liczbę pasów.
- Podłoże 3D: zdjęcie satelitarne Mapboxa; ortofotomapa GUGiK, jeśli serwer pozwala przeglądarce ją pobrać (stan w `?debug`). Przycisk „Teren”.
- Budynki na terenach handlowych i przemysłowych (`landuse`) to pawilony, nie domki.

## Tylko prawdziwe dane (v33)

`CONFIG.strictRealData:true`:
- budynek VERIFIED = wysokość, liczba pięter albo kształt dachu w danych (OSM, Overture, Geoportal/BDOT, lidar); reszta to niski, ciemny obrys 2,4 m,
- bez losowych aut, kominów, lukarn, balkonów, znaków, latarni, krzewów na rondach, wież kościelnych, pylonów i dorysowanych pawilonów,
- chodnik, przejście, miejsce parkingowe, wiata tylko z tagów lub obrysu; szerokość jezdni z `width`, nawierzchnie z `area:highway`,
- drzewa: pojedyncze i szpalery z OSM oraz las; układ drzew wewnątrz lasu jest umowny.

`bridges.js`: niweleta z `bridge`, `layer`, `level`. Dane nie podają wysokości mostów, więc: 6,2 m na poziom nad drogą lub torem, 2,4 m, gdy dołem nic nie biegnie. Najazd = wysokość × 18, liczony po sieci dróg; droga pod mostem jest przypięta do ziemi. Auto, wstęga i kamera (`raiseCamera`) korzystają z tej samej wysokości.

`audit.js` + `?debug`: liczniki źródeł, a po dotknięciu obiektu lista brakujących tagów i JSON do skopiowania.

## Szacowane budynki, 2D z bliska, podgląd celu (v34)

- (usunięte w v42) szacowanie wysokości z sąsiadów i z rodzaju budynku, patrz niżej.
- 2D: powyżej zoomu 17,9 własne miasto i zdjęcie terenu, poniżej 17,6 ciemny plan. Przy oglądaniu mapy palcem miasto wczytuje się tam, gdzie patrzysz.
- Po wyborze celu kamera leci do pinezki (`previewDest`), pinezkę można przeciągnąć; JEDŹ wraca do auta.

## Parkingi (v35)

Dane mają zwykle tylko obrys całego placu. Gdy podłożem jest zdjęcie lotnicze, siatka `lot` (nawierzchnie parkingów i boisk, alejki, miejsca) jest ukryta (`city.setGround`) i widać prawdziwy układ; bez zdjęcia rysujemy obrys i alejki z danych. W 3D zostają krawężniki, żywopłoty, murki i drzewa z OSM.

## Kolory (v36)

- `roofcolor.js`: kolor dachu odczytany z ortofotomapy GUGiK (jedno zdjęcie okolicy, w wątku roboczym, wynik w cache 90 dni); tag `roof:colour` ma pierwszeństwo.
- `brands.js`: barwy ok. 170 sieci, każda tylko w swojej branży (przybliżone, bez logotypów). Budynek zajęty przez jedną sieć dostaje jej ściany i pas pod dachem, pozostałe lokale szyld na najbliższej ścianie.
- Ściany: `building:colour`, potem barwy sieci, potem odcień neutralny. Z góry ich nie widać, więc nie da się ich odczytać ze zdjęcia.

## Pusta jezdnia (v37)

`depth(p)` w `city.js` mówi, jak głęboko w jezdni leży punkt. Usuwane są: budynki do 400 m² ze środkiem na jezdni, małe (do 90 m²) zachodzące ponad 0,5 m, latarnie, murki, płoty, żywopłoty i słupy wiat. Większe budynki zostają, bo to zwykle przejazdy bramne. Obiekty do 45 m² bez wysokości mają ok. 2,5 m. Licznik „usunięte z jezdni” jest w `?debug`.

## Dwa miasta i zdjęcie terenu (v38)

- Podgląd celu wczytuje miasto przy pinezce, a miasto przy aucie czeka w `homeCity`; `restoreHome()` przywraca je od razu po JEDŹ. Pobieranie i budowa dla miejsca, którego już nie oglądamy, są porzucane (`fetchSeq`, `stale`).
- Teren: satelita Mapboxa ma `maxzoom` 16 (tyle jest wszędzie), ortofotomapa GUGiK 18. Nieudane sprawdzenie GUGiK ponawiane co 45 s. Parkingi i jezdnie z danych odsłaniamy dopiero, gdy zdjęcie się wczytało (`photoSeen`).
- Błąd kafla terenu nie kasuje już tokenu Mapboxa.

## Przygotowanie do wydania (v39)

- `sky.js`: niebo, chmury i trzy warstwy mgły na jednym czworokącie; `weather.js`: MET Norway → światło, mgła, mokry asfalt i lakier.
- `lifecycle.js`: przerwa w GPS (jazda szacowana po trasie do 60 s), wznowienie trasy do 2 h, powrót z tła, utrata karty graficznej. `guard.js`: przerwa po 429/402/503 dla każdej usługi osobno.
- `CONFIG.services`: adresy usług; `worker/api-proxy.js`: własny pośrednik (nieuruchomiony). `platform.js` + `android/`: szkielet aplikacji Android.
- `sw.js`: strona najpierw z sieci, pliki z `?v=` z pamięci. Przy wydaniu zmień numer w `NAME`.
- Diagnostyka: `?debug` albo 5 szybkich dotknięć prędkości.

## Wersja 41: nawierzchnia, znaki, światła, kamera

| Moduł | Za co odpowiada |
|---|---|
| `surface.js` | atlas asfaltu 256×256 (ziarno, spękania, plamy) i shadery: jezdnia, farba, znaki, odblaski |
| `arrows.js` | strzałki na pasach z `turn:lanes` |
| `signs.js` | znaki z danych: rozpoznanie kodu i ustawienie słupka |
| `camera.js` | kamera zależna od prędkości, sprężyna, powrót do auta |
| `hud.js` | płynna liczba prędkości, puls poniżej 100 m |
| `trees.js` | siedem koron; gatunek i wysokość z OSM, gdy są |

- Jezdnia ma atrybut `road` (metry od lewej krawędzi, szerokość pasa, metry wzdłuż). Z niego shader liczy koleiny, łączenia pasów i łaty.
- Chodnik i krawężnik są podniesione (`RAISE` w `city.js`, 13,5 cm nad gruntem, ok. 9 cm nad jezdnią). Płaska nawierzchnia dalej nie zapisuje głębi, tylko rysuje się warstwami, więc krawężnik nie zasłania wlotów bocznych ulic.
- Reflektory (`car`, `power`) i latarnie (`lamps`) to wspólne uniformy: zmiana nie przebudowuje geometrii.
- Znaki pionowe i ekrany akustyczne powstają tylko z danych (`traffic_sign`, `highway=stop|give_way`, `barrier|wall=noise_barrier`). Nieznany kod znaku jest pomijany. Duplikat do 12 m i znak wypadający na jezdni lub pod płytą mostu nie powstaje.
- Sygnalizatory mają wszystkie soczewki jednakowo przygaszone, bo aplikacja nie zna fazy świateł.
- Mgła przy gruncie: `hazeMist` w `facade.js`, siła `mist` w `atmosphere.js` plus pogoda.
- Kąt widzenia (FOV) się nie zmienia; wrażenie szerszego kadru daje odległość i pochylenie (`CONFIG.camera.drive`).

## Wysokości budynków bez zgadywania (v42)

Decyzja zapada tylko w `buildings/verify.js`, wartości są w `CONFIG.heights`.

| Tryb | Kiedy | Materiał |
|---|---|---|
| `verified_high` | wysokość z danych powyżej 11,5 m | elewacja bloku; okna tylko z liczbą pięter |
| `verified_low` | wysokość z danych do 11,5 m | elewacja domu, hali itd., bez wzoru bloku; obrys od 600 m² bez liczby pięter ma gładkie ściany |
| `unverified_flat` | brak `height` i `building:levels` albo wysokość tylko z kafla Mapboxa | szara, matowa bryła 4,5 m (2,4 m do 45 m²), bez okien |

- Limit 12 m: zabudowa mieszkaniowa bez `building=apartments` i `building:levels`. Wyjątki: pomiar z lidaru oraz budynek bez rodzaju, który ma podaną liczbę pięter.
- Warstwa zapasowa `nav-walls` (przed wczytaniem miasta) ma stałe 4,5 m i jeden kolor.
- Gdy Overpass nie odpowiada: drugi serwer, potem starsza kopia z pamięci, potem same budynki z Overture i ponawianie ulic co 15–120 s.
- `?debug`: najbliższy budynek (`id`, `source`, `height`, `levels`, `usedFallback`, `mode`), to samo po dotknięciu budynku.

## Zdarzenia na trasie, zgłoszenia, szybsza trasa (v43)

| Moduł | Rola |
|---|---|
| `events.js` | jedna lista zdarzeń, kolejność ważności, zapowiedzi, licznik odcinkowego pomiaru |
| `reports.js` | zgłoszenia kierowców (telefon, opcjonalnie serwer) |
| `saved.js` | Dom, Praca, ostatnie cele, podsumowanie jazdy |
| `worker/zgloszenia/` | serwer zgłoszeń z przyciskiem instalacji, uruchomiony 30.12.2026 (kopia w repo `zgloszenia`) |

- Źródła: OSM (fotoradary, `type=enforcement`, przejazdy, progi, bramki), Mapbox `legs[].incidents` (wypadki, roboty, zamknięcia), kształt trasy (ostre zakręty przy limicie od 70 km/h), zgłoszenia.
- Zapowiedź zależy od prędkości (`lead` w sekundach, granice `min`/`max` w `KINDS`).
- Szybsza trasa: sprawdzana co 3 minuty, proponowana przy zysku od 3 minut i 5%; odmowa wycisza na 15 minut.
- Własne kafle OSM nie zawierają jeszcze relacji `enforcement`, więc bez Overpassa odcinkowych pomiarów nie będzie.

### Uruchomienie serwera zgłoszeń
Przycisk „Deploy to Cloudflare” w `worker/zgloszenia/README.md` zakłada worker i bazę D1. Tabele i sól powstają przy pierwszym zapytaniu. Adres workera wpisać w `config.js` → `services.reports`.

Serwer trzyma przez godzinę skrót adresu IP (limit 12 zapisów na 10 minut), urządzenie widzi jako skrót z losową solą, nie dostaje tras. Przed publicznym startem potrzebna polityka prywatności i moderacja.

## Tryb ciężarówki (v44)

| Moduł | Rola |
|---|---|
| `truck.js` | wymiary, znaki z OSM, planowanie z omijaniem zakazów, limity i czas |
| `lorry.js` | model: podwozie ze skrzynią albo ciągnik z naczepą na przegubie |

1. Mapbox dostaje `max_height`, `max_width`, `max_weight` (profil samochodowy; osobnego profilu ciężarowego nie ma).
2. Trasę porównujemy z OSM: `maxheight`, `maxwidth`, `maxlength`, `maxweight`, `maxweightrating`, `maxaxleload` (także `:hgv`), `hgv=no|private|destination|delivery`, `hgv:conditional` (tylko ostrzeżenie).
3. Miejsca zakazów trafiają do `exclude=point(...)` i pytamy o trasę ponownie, najwyżej 4 razy i 45 punktów.
4. Zakaz nie do ominięcia zostaje na trasie jako zdarzenie `ban` i czerwony opis; brak danych z OSM jest pokazany wprost.

- Sprawdzamy do 250 km przed autem i najwyżej 6 zapytań na raz, dalszą część w czasie jazdy.
- Limity powyżej 3,5 t: droga z limitem od 100 km/h → 80, pozostałe → najwyżej 70. Dwujezdniowa z limitem do 90 dostaje 70, choć przepisy pozwalają na 80, bo z danych trasy nie widać liczby jezdni.
- Nieobsługiwane: ADR i tunele, czasowe zakazy ruchu, czas pracy kierowcy, promienie skrętu.
- Własne kafle OSM (`scripts/osm_kafle.py`) niosą te znaki w warstwie `punkty`.

## Interfejs (v45)

- `hub.css` (po `ui.css`) trzyma kolory, krój i układ; `icons.js` ikony i strzałki manewrów; `assets/fonts` krój Fira Sans (OFL, 3 × 22 kB, tylko potrzebne znaki).
- Kolory mają znaczenie: miętowy = strzałka manewru, zielony = „włączone”, żółty = ostrzeżenie, czerwony = zakaz, magenta = trasa i „Jedź”. Reszta neutralna, osobno dla dnia i nocy.
- Stany arkusza `#bottom`: start (bez klasy), `planned` (wybrany cel), `nav` (jazda), `open` (rozwinięty). `--bhr` to jego wysokość, od niej liczy się położenie radaru i przycisków.
- Przełączniki: `sw(id, stan)` ustawia `aria-checked` na wszystkich `[data-sw=id]`; `data-tap="id"` przekazuje dotknięcie do właściwego przycisku. Menu nie otwiera się w czasie jazdy.

## Przerwy, parking przy celu, pierwsze uruchomienie (v48)

| Moduł | Rola |
|---|---|
| `haulage.js` | ustawowe zakazy ruchu powyżej 12 t (święta, wigilie świąt, wakacje) i licznik przerw 4 h 30 min |
| `parking.js` | wybór parkingów przy celu z danych OSM |
| `welcome.js` | pierwsze uruchomienie; w wersji sklepowej bez kroku z kluczem, gdy build poda `CONFIG.mapboxToken` |

- Licznik jest orientacyjny: 45 min albo 15 + 30 min, 9 h na dobę. Stan w `navDuty`. Liczy, gdy działa aplikacja; przerwę po powrocie poznaje po tym samym miejscu.
- Kalendarz zakazów liczony jest z reguł, z Wielkanocą i wakacjami. Wyjątków (np. żywność) nie oceniamy. Zmiana rozporządzenia wymaga zmiany `banWindows`.
- Kategoria `truck_parking`: `amenity=parking` z `hgv=yes|designated`, widoczna tylko w trybie ciężarówki.
- Kafle OSM: warstwa `punkty` zawiera teraz parkingi i wjazdy. Starsze kafle trzeba zbudować ponownie.

## Lektor i zaufanie do zgłoszeń (v50)

- `voice.js`: treść komunikatów z pól trasy Mapboxa (`destinations`, `ref`, `name`, pasy). Najwyżej trzy zapowiedzi na manewr, bliskie manewry łączone. Nazw ulic nie odmieniamy.
- Zgłoszenie z jednym głosem jest podpisane i czytane jako niepotwierdzone. Autor może je wycofać zaraz po wysłaniu.
- `worker/zgloszenia/`: `authors` i `trust` do wstrzymywania urządzeń, panel `/admin` z sekretem `ADMIN_KEY`. Działający serwer buduje się z repo `GTAVIGPSMAP/zgloszenia`; zmiany w `index.js` trzeba skopiować do obu miejsc.

## Płynność, własne dane, brak zasięgu, przejazd na żywo (v52)

| Moduł | Rola |
|---|---|
| `grid.js`, `sectors.js` | duże siatki miasta dzielone na kwadraty 260 m, niewidoczne są pomijane |
| `offline.js` | zapis trasy w toku (sessionStorage), punkty wzdłuż trasy, opis powrotu na trasę |
| `live.js`, `jazda.js`, `jazda.html` | przejazd na żywo i strona dla osoby z linkiem |
| `depart.js` | godziny wyjazdu z prognozą ruchu (`depart_at`) |

- Dane: gałąź `polska-ulice` (30.12.2026, 16 województw, 143 680 plików, 7,1 GB przed kompresją). Odświeżanie: Actions → Cała Polska (co: ulice). Gałąź powstaje od nowa. Starsza `dane-osm` (3 województwa) służy już tylko zapamiętanym wersjom aplikacji.
- Region sprawdzamy po obecności kafli, nie po prostokącie. Przy granicy pytamy inne źródło, w wersji sklepowej bierzemy to, co mamy.
- `regions.crop` przycina kafle do promienia z zapytania Overpass; `safe()` w `city.js` pomija pojedynczy wadliwy obiekt zamiast porzucać miasto.
- Drzewa: pełna korona do 0,4 zasięgu detali, dalej bryła o czterokrotnie mniejszej liczbie trójkątów.
- Postój: kamera stoi, więc mapy nie przerysowujemy co klatkę. „Oszczędzanie baterii” ogranicza do 30 klatek i trzeci poziom jakości.
- Bez zasięgu: service worker trzyma bibliotekę Mapbox GL (kod, nie dane), a przy starcie bez sieci mapa dostaje puste tło, na którym rysujemy trasę i własne miasto.
- Przejazd na żywo: `POST /j` (start, pos, end), `GET /j/<id>`. W bazie jest skrót identyfikatora i klucza, tylko ostatnie położenie, najdłużej 12 h. Mapa na `jazda.html` to publiczne kafle OSM; przy większym ruchu potrzebne własne.

## Korki, przystanki, zapisane trasy, napęd (v53)

| Moduł | Rola |
|---|---|
| `jams.js`, `jamroad.js` | korki na mapie 2D, radarze i jezdni 3D (kafle `mapbox-traffic-v1`) |
| `stops.js` | do 10 przystanków, kolejność i układanie (Mapbox Optimization v1) |
| `commute.js` | zapisane miejsca, stałe trasy, podpowiedź na ekranie startowym |
| `energy.js` | paliwo i koszt albo bateria i plan ładowania |

- Dane o ruchu odświeżamy co 4 minuty, Mapbox zmienia je co ok. 8. Na własnej trasie pasów nie rysujemy, bo pokazuje je wstęga.
- `via` to teraz lista `[{ll,name,charge?}]`; stary zapis sesji z jednym punktem działa.
- Układanie przystanków nie zna wymiarów ciężarówki, dopiero trasa po nim jest sprawdzana pod kątem zakazów.
- Podpowiedź liczy się tylko przy otwartej aplikacji. Powiadomienia w tle wymagają wersji natywnej albo serwera push.
- Ładowarki: OSM, w Śląskiem moc ma ok. 12% wpisów. Lepsze źródło to EIPA (UDT): bezpłatne także komercyjnie, wymaga rejestracji i przetwarzania poza workerem.
- Ceny: `GET /paliwo` w workerze czyta komunikaty Ministerstwa Energii (CC BY-SA 4.0). To ustawowe maksimum, nie cena konkretnej stacji. Gdy układ strony się zmieni, ceny znikają z aplikacji.

## Wersja 63: płynny ruch

- `motion.js`: GPS podaje pozycję raz na sekundę, obraz powstaje do 60 razy. Punkt odniesienia jedzie cały czas z ostatnią prędkością (także hamowaniem i skrętem), a auto goni go z ograniczonym przyspieszeniem i nigdy się nie cofa. Po trasie liczymy odległość wzdłuż linii, bez trasy pozycję na płaszczyźnie. Różnica ponad 90 m to przeskok od razu.
- `sw.js`: jednolity (pusty) kafel ortofotomapy jest pytany drugi raz, a potem pomijany, żeby nie zasłaniał zdjęcia satelitarnego.

## Wersja 64: zjazd z trasy i kościoły

- `offroute.js`: zjazd wykrywany po odległości (16–34 m zależnie od dokładności) i kierunku jazdy, zwykle w 2 odczytach. Zapytanie o nową trasę niesie kierunek jazdy (`bearings`) i `avoid_maneuver_radius`, a powtórki są ograniczone. Dalszy odcinek starej trasy przyjmujemy dopiero po dwóch zgodnych odczytach.
- `church.js`: obrys i wysokość z danych; podział na nawę i prezbiterium, wysokość wieży, hełm i okna są szacowane. Wieża powstaje, gdy widać ją w obrysie albo potwierdza ją opis (`KNOWN`), w innych miejscach jest mała sygnaturka.


## Wersja 65: miejsca opisane przez kierowcę

- `landmarks.js`: wygląd, którego nie ma w danych (Knurów: kościół św. Cyryla i Metodego, osiedle robotnicze przy Mickiewicza, Przychodnia Bracka, Zieleniak, wyspa ronda). Obrysy i wysokości nadal z GUGiK i OSM. Kolory i detale dobrane na oko ze zdjęć; żadne zdjęcie nie trafia do repozytorium.
- Długie domy z krzywym końcem dostają dach na największym prostokącie wpisanym w obrys (`inscribed` w `church.js`).

## Wersja 66: zegar na wieży

- `clock.js`: tarcza z rzymskimi cyframi pokazuje czas w Polsce (Europe/Warsaw), rysowana od nowa raz na minutę. O zmierzchu i w nocy świeci na pomarańczowo.

## Wersja 68: style okolic

- `districts.js`: z kształtu, wysokości, sąsiedztwa i opisów w OSM wybieramy styl: wielka płyta, nowe osiedle, kamienice, cegła. Barwy osiedla zależą od stałej siatki ok. 260 m, więc nie zmieniają się przy przebudowie okolicy. Kolor i materiał z danych mają pierwszeństwo. To dopasowanie do okolicy, nie wygląd konkretnego domu.

## Wersja 69: skrzyżowania, zapis przejazdu, lżejsza grafika

- `junction.js`: pas z opisu skrzyżowania (Mapbox `lanes`), przy kilku dobrych ten pod następny manewr; zmiana pasa 120–400 m wcześniej zależnie od limitu; „potem” na karcie; kamera wyżej i szerzej przy rondach i trudnych skrzyżowaniach (`CONFIG.camera.drive.junction`).
- `blackbox.js`: ostatnie 3 przejazdy w IndexedDB `przejazdy`. Przy wysyłaniu wycinamy 300 m wokół startu, celu i końców trasy. Analiza: `node scripts/analiza_jazdy.mjs plik.txt`.
- Szyldy w jednej teksturze i siatce (`packSigns` w `city.js`): około połowy mniej wywołań rysowania. Dobór stylów okolic działa w kawałkach, żeby nie zatrzymywał obrazu.

## Wersja 70: płynne skręcanie

- `drivepath.js`: jeden gładki tor środkiem pasa (punkty co metr, załamania zamienione na łuki). Po nim jedzie auto i po nim rysowana jest wstęga trasy. Kierunek auta wynika z położenia przedniej i tylnej osi.
- Tor przeliczamy co 30 m na stałej siatce, więc auto nie zmienia miejsca. Po zmianie trasy albo zjechaniu z niej różnica (`carGap`) znika płynnie.
- Kamera ma własny kierunek (`camYaw`): patrzy kilka metrów przed auto i obraca się łagodniej, więc na łuku widać skręcające auto.

## Wersja 71: garaż, zima, jazda bez trasy, tunele

- `garage.js`: wybór auta, kabiny, naczepy i koloru (`navGaraz`), flaga PRO `garage`. Zmienia tylko wygląd. `rides3d.js`: jeden budowniczy nadwozi z opisów `BODIES`; `lorry.js`: kabiny `high`, `nose` i naczepy `curtain`, `reefer`, `container`, `tank`, `tipper`. Marki (Halnik, Orwid, Borun, Kolbar) są wymyślone; przed wydaniem sprawdzić je w bazie znaków towarowych. Miniatury w `assets/garaz`.
- Zima: przycisk „Zimowy wygląd” (`navZima`), domyślnie wyłączona. Śnieg liczą shadery (`snowy` w `facade.js`, koleiny w `surface.js`), drzewa liściaste tracą liście (`trees.js`), podłoże i zieleń z `CONFIG.winter`. `snow.js`: płatki tylko wtedy, gdy pogoda podaje śnieg.
- `pursuit.js`: bez trasy auto skręca w stronę punktu z GPS po łuku, nie jedzie bokiem. W `motion.js` tempo skrętu liczone jest z dwóch odczytów, bo wcześniej przewidywanie wahało się o ±20°.
- `speedCaps` w `drivepath.js`: przed ciasnym łukiem szacowana prędkość spada, zanim GPS pokaże hamowanie.
- Tunele: w tunelu z OSM jedziemy po trasie do 4 minut bez GPS, odczyty o słabej dokładności są pomijane (`vague`), po wyjeździe auto dogania właściwe miejsce.

## Wersja 72: ostrość obrazu i dokładniejszy test

- `quality.js`: obniżenie jakości jest próbą. Jeśli po 5 s klatki nie przyspieszyły o co najmniej 12%, wracamy do ostrego obrazu i nie próbujemy ponownie, dopóki nie zrobi się wyraźnie wolniej. Powód: iPhone z równymi 24 kl./s schodził do obrazu x1 bez żadnego zysku. Poziom zapisujemy pod nowym kluczem `navJakosc`.
- Test płynności: najpierw 2,5 s bez rysowania (ile klatek daje sam telefon), potem pomiar pracy głównego wątku na klatkę z podziałem na nasze warstwy i mapę.

## Wersja 73: AR dla pieszych

- `arpath.js` (czysta logika) i `ar.js` (kamera, three.js). Przycisk „AR” tylko w trybie pieszym, flaga `ar` (na razie FREE).
- Safari na iPhonie nie udostępnia stronom ARKit, więc: obraz z `getUserMedia`, kierunek z `deviceorientation` + `webkitCompassHeading` (poprawka na deklinację), położenie z GPS przyciągnięte do trasy, wysokość telefonu stała 1,45 m, kąt widzenia przyjęty 64°.
- Błąd kompasu poprawia kierunek marszu z GPS albo przesunięcie strzałek palcem. Droga kończy się tuż za skrętem, bo dalej przechodziłaby przez budynki.
- Kamera gaśnie po wyłączeniu AR, zakończeniu trasy i schowaniu aplikacji. Obraz nie jest zapisywany ani wysyłany. W czasie AR mapa główna nie jest rysowana.

## Wersja 74: szukanie firm

- `scripts/firmy.py` + zadanie „Spis firm”: 1,08 mln firm i miejsc w Polsce z Overture Maps (places), gałąź `polska-firmy`. Tylko nazwa, adres, położenie i rodzaj; bez telefonów i maili. Odświeżać raz na kwartał.
- Podział według początku słowa (do 1200 wpisów na plik), a bardzo częste słowa także na kwadraty 1° × 0,5°. `firms.js` wybiera najrzadsze słowo zapytania, zwykle 2–7 plików i do ok. 250 kB.
- Kolejność źródeł bez zmian: OSM (Photon), adresy (Mapbox), do tego spis firm; płatne wyszukiwanie Mapboxa dopiero, gdy nic nie pasuje.
- „Nie ma na liście?”: użytkownik dodaje firmę sam (adres albo „Jestem tu teraz”), klucz `navOwn`, tylko w telefonie.

## Wersja 75: AR po pierwszej próbie na iPhonie

- Karta, lektor i AR biorą manewr z jednego miejsca (`stepAhead`). Wcześniej karta przeskakiwała na następny 8 m przed skrętem, a AR 3 m.
- Stanie obok trasy ocenia surowy GPS i odległość w bok od linii (`slack` = 1,3 × dokładność, co najmniej 7 m), wtedy strzałki prowadzą od pieszego do trasy.
- Mniejsze strzałki, znak skrętu nie bliżej niż 7 m, przyciski AR i „Zakończ” widoczne także w „Czystej szybie”.

## Wersja 76: odjazdy w kamerze i rozkłady z całej Polski

- `scripts/rozklady.py` + zadanie „Rozkłady Polska” (codziennie): 23 źródła GTFS (miasta, PKS, kolej), ok. 38 tys. przystanków → gałąź `polska-rozklady`, kafle 0,02° × 0,01°, 10 dni naprzód. Tylko źródła urzędowe lub z podaną otwartą licencją; pominięte: Wieliczka (CC BY-NC), rozkłady robione przez hobbystów bez licencji.
- Bez danych: Olsztyn i Świnoujście (stare pliki). Miasta, które nie publikują GTFS, trzeba dopisać w `FEEDS`, gdy zaczną.
- `transit.js`: łączy spis krajowy z dokładnymi danymi Śląska i Krakowa (opóźnienia na żywo). `arstops.js`: wybór przystanku po kierunku kamery i tablica. Panel „Autobusy” działa poza Śląskiem i Krakowem jako region `pl` (bez pojazdów na mapie).
- AR działa też bez trasy: panel „Autobusy” → „Kamera”.

## Wersja 77: AR w dwóch wersjach

- Flagi: `ar` (FREE: płaskie strzałki, napis przy skręcie, ostrzeżenie przed jezdnią, „Ustaw”) i `arPlus` (PRO: znaki 3D, słup celu, odjazdy, podpisy miejsc, chodniki, zasłanianie, składanie do mapy, kotwica z obrazu, droga do auta). Ostrzeżenie przed jezdnią jest dla wszystkich, bo chodzi o bezpieczeństwo.
- `arworld.js`: jezdnie, chodniki, przejścia, ściany i miejsca z `cityData.elements`. `toSidewalk` przesuwa drogę na chodnik tylko tam, gdzie zna go mapa. `crossingAhead` wymaga przejścia na drugą stronę osi jezdni.
- „Ustaw”: kierunek kamery = najbliższa ulica lub trasa (do 60°), potem 5 minut bez kompasu. Kompas po rozruchu poprawia teraz wolniej (0,003 na próbkę), bo to on powodował pływanie.
- Kotwica z obrazu (`createAnchor`): na postoju porównuje jasność kolumn obrazu z tym, co było widać w tym kierunku. Próba; nie sprawdzona na telefonie.
- Opuszczony telefon (poniżej -54°) pokazuje mapę, podniesiony (powyżej -34°) kamerę; po 3 minutach kamera gaśnie.

## Wersja 78: „Moje auto” (PRO, flaga `garage`)

- `mojeauto.js` (czysta logika: tabela wymiarów ze źródłami, sprawdzanie zapisu, wymiary → nadwozie, prostowanie zdjęcia, szukanie kół), `mojeauto3d.js` (zdjęcie na karoserii, GLB, `makeOwn`), `mojeauto-ui.js` (kreator, dociągany dopiero po otwarciu). Nowe nadwozia `liftback` i `sedan` w `rides3d.js`.
- Ustawienia w `navGaraz` jako `{car:'own',own:{…}}`; zdjęcie, model i miniatura w IndexedDB `mojeauto`. Nic nie wychodzi z telefonu; model GLB nie może pobierać plików z sieci.
- Nadwozia są ogólne, przeskalowane do prawdziwych wymiarów. Nie odtwarzamy znaków ani charakterystycznych elementów marek; podobieństwo daje zdjęcie albo model użytkownika.
- `vendor/gltf-0.159.0` ładuje się tylko dla własnego modelu.

## Wersja 79: dokładny model auta z pliku

- `mojeauto-slim.js`: plik GLB do 160 MB i 6 mln trójkątów jest odchudzany na telefonie do ok. 150 tys. (meshoptimizer 1.3, MIT, `vendor/meshopt-1.3`). Części łączone po materiale, jeden wspólny błąd dla całego auta, koła wydzielane po kształcie (`islands`, `wheelOf`), obrazki do 1024 px, zapis przez GLTFExporter. W IndexedDB ląduje tylko wynik (do 12 MB).
- Autor i licencja z pliku (Sketchfab) zostają w modelu i są pokazane w kreatorze. Żadnego cudzego modelu nie ma w repozytorium.
- „Kolor z zakładki Wygląd” przemalowuje materiały rozpoznane jako lakier (`paintOf`).
- Nadwozia `liftback` i `sedan` mają rzeźbiony tył i przód (`relief`), większe lampy i dyfuzor; nocne odbicia są cieplejsze.

## Wersja 80: zdjęcie tyłu dopasowane w ośmiu punktach

- Zamiast czterech rogów: rogi dachu, dolne rogi tylnej szyby, brzegi lamp i dół zderzaka (`MARKS`). `makeRide` zwraca te same punkty na modelu (`tail.marks`), `spline` (thin plate spline) przenosi zdjęcie tak, że każdy trafia dokładnie na swoje miejsce. Tło poza obrysem dostaje kolor lakieru (`unwrap`).
- `findLamps` szuka pary czerwonych plam na jednej wysokości, `guessMarks` rozstawia od nich resztę punktów. Kolor auta bierze się ze zdjęcia (`bodyColor`).
- Ze zdjęciem tył jest gładki (bez `relief`), pod szybą jest nieprzezroczysty podkład, a światła świecą tylko tam, gdzie zdjęcie ma czerwony klosz.
- Cień pod autem jest liczony punkt po punkcie; `ctx.filter` nie działa w Safari i dawał twardy prostokąt.
- Zdjęć użytkowników nie wolno dodawać do repozytorium.

## Wersja 81: auto ze zdjęć dookoła

- Trzy zdjęcia: tył, bok (drugi bok to odbicie) i przód. `wearPhoto` składa je w jednym shaderze: najpierw ściany tylna i przednia, potem boki według kierunku powierzchni; czego nie ma na zdjęciach (dach, maska), ma kolor lakieru.
- Bok: `findTyres` szuka dwóch opon o znanym stosunku rozstawu osi do promienia, `sideFromWheels` rozstawia od nich resztę kropek. Bok i przód dostają odcień tyłu (`matchGain`).
- IndexedDB: `photo` (tył), `side`, `nose`. Flagi o tych samych nazwach w `own`.

## Wersja 82: bryła z obrysu (próba)

- `mojeauto-ksztalt.js`: `traceEdge` szuka krawędzi auta wzdłuż przybliżonego obrysu (kontrast + zgodność z lakierem, programowanie dynamiczne), `sideShape` zamienia obrys boku na linię maski, szyb, dachu i klapy, `faceShape` daje przekrój z tyłu i przodu, `reshape` podmienia krzywe w opisie nadwozia. Długość, wysokość i rozstaw osi zawsze z danych auta.
- Zapis: `own.mold` (przełącznik) i `own.shape`. Pickup i furgon zostają bez zmian. Gdy obrys nie pasuje do wymiarów, zostaje zwykłe nadwozie.
- Ograniczenia: obrys nie pokazuje wgłębień ani kształtu widzianego z góry (zaokrąglenie narożników jest z nadwozia bazowego).

## Wersja 83: auto ze zdjęcia bez ustawiania kropek

- `mojeauto-maska.js`: sieć U²-Net p (4,6 MB, Apache 2.0) w ONNX Runtime Web 1.31.1 (MIT, pobrane z npm workflowem `silnik.yml`) wycina auto z tła na telefonie. Ładuje się dopiero przy pierwszym zdjęciu.
- Z sylwetki (`carBlob`): kierunek auta (`frontLeft`, zdjęcie samo się odwraca), koła (`wheelsOf`), obrys (`sideLine`), punkty tyłu i przodu (`faceMarks`). `traceEdge` tylko dociąga linię do krawędzi.
- Kropki są ukryte; „Popraw ręcznie” je pokazuje. Gdy sieć się nie wczyta, zostaje sposób z wersji 81.

## Wersja 84: prawdziwy model 3D ze zdjęć

- `mojeauto-model3d.js`: 1–6 zdjęć → wycięcie tła na telefonie (`cutCar`) → TRELLIS (MIT) na publicznej przestrzeni `trellis-community/TRELLIS` (Hugging Face ZeroGPU) → GLB → `slim`. Klient Gradio 2.9.0 (Apache 2.0) w `vendor/gradio-2.9.0`, składany workflowem `gradio.yml`.
- Limit jest liczony na adres IP użytkownika, bez konta. Publiczna przestrzeń może zniknąć: przed wydaniem potrzebna własna (zmiana stałej `SPACE`).
- Próby: `proba3d.yml` (sam serwer) i `probaweb.yml` (przeglądarka na opublikowanej stronie, zdjęcia z Wikimedia Commons).

## Wersja 85: limit serwera modeli

- Przestrzeń TRELLIS rezerwuje 120 s GPU na model, a bez logowania limit to 2 minuty na dobę na adres IP, więc wychodzi jeden model na sieć. We własnej przestrzeni ustawić `@spaces.GPU(duration=60)`: model liczy się ok. 40 s.
- Token Hugging Face (`navHf` w localStorage, fine-grained bez uprawnień) przełącza na limit konta.

## v86: światła we wgranym modelu
Materiały GLB o nazwach `swiatlo_tyl`, `swiatlo_stop`, `swiatlo_lewe`, `swiatlo_prawe`, `swiatlo_cofania`, `swiatlo_przod` świecą same (pozycyjne, stop, kierunkowskazy), a poświata siada na lampach modelu. Bez tych nazw zostaje sama poświata w typowym miejscu. Lakier wgranego auta ma nocą tyle samo odbić co auta z garażu.

## v87: płynące kierunkowskazy we wgranym modelu
Materiały `swiatlo_lewe` i `swiatlo_prawe`: z tyłu pasek zapala się od środka na zewnątrz przez 0,2 s (`flowing` w `mojeauto3d.js`), potem świeci cały do końca mignięcia i gaśnie naraz. Części przed środkiem auta (lusterka) zapalają się od razu.

## v88: tylna lampa jak na nagraniu
- `poswiata_lewa` i `poswiata_prawa`: szeroka bursztynowa poświata kloszu, płynie razem z paskiem kierunkowskazu.
- `swiatlo_tyl`: pasek LED, jaśniejszy niż w autach z garażu.
- Powitanie (`HELLO` w `mojeauto3d.js`): raz na otwarcie strony, na postoju. Dwa przeloty kierunkowskazów, potem pasek pozycyjny od zewnątrz do środka. Ruszenie albo kierunkowskaz przerywa. `greeting()` prosi mapę o kolejne klatki tylko w tym czasie.

## v89: kolor, felgi i tablica we wgranym modelu
- Zakładka „Wygląd” zmienia wgrany GLB. Zapis: `repaint` + `paint`, `glbWheel` i `glbRim` (puste = jak w pliku), `plate`.
- Felgi: `makeWheel` z `rides3d.js` w miejscu koła z modelu, ten sam promień i szerokość. Sam kolor felgi zmienia materiały wybrane przez `isRim`.
- Tablica: napis pojawia się, gdy model ma materiał `tablica`.
- Modeli z plików użytkowników nie dodajemy do repozytorium bez sprawdzonego pochodzenia.

## v90: auto w linku i wspólne światła
- `autolink.js`: `mapbox.html#auto=…` niesie same ustawienia wyglądu (base64url, bez serwera). Tablica, zdjęcia, kształt ze zdjęć i pliki GLB nie trafiają do linku. Odczyt przechodzi przez `cleanOwn`.
- Auto z linku siedzi w `navGaraz.gift`, osobno od `own`, i działa bez PRO razem ze zmianą koloru.
- `swiatla.js`: płynący kierunkowskaz, pasek pozycyjny i powitanie dla `car.js`, `rides3d.js` i wgranych modeli. Pickup, van i auta ze zdjęciem tyłu migają zwykłą lampą.

## v91: części i gotowe projekty
- `PARTS`, `noPart`, `cleanParts`, `dress` w `mojeauto.js`: reflektory, grill, tylne lampy, spoiler, wydech, dach, relingi, osłony, zaciski. Zapis w `own.parts`, brak klucza znaczy „jak w nadwoziu”. `makeRide({parts})` składa z tego opis nadwozia przed przeliczeniem wymiarów.
- `DESIGNS`: gotowe projekty na początku kreatora, bez serwera. Obrazki `assets/garaz/projekt-*.webp`.

## v92: pierwsze dokładne auto w garażu
- `assets/auta/rejs.glb` (1,2 MB): bryła „Blue Sedan Car” z mint.gg na CC0 1.0. Tył wygładzony, lampy, tablica i światła dzienne własne. Budowanie: `scripts/auta/sklad.py`.
- Lakier z maską: przezroczystość obrazka mówi, gdzie jest lakier, a kolor podaje shader (`masked` w `mojeauto3d.js`). Materiał ma w `extras` `paint` i `mask`.
- `makeStock` pobiera plik dopiero po wyborze auta, a do tego czasu jedzie zwykły sedan.
- Mint daje jedno auto z osobnymi kołami dziennie na sieć albo cały zestaw płatnie. Limitu nie obchodzimy zmianą sieci.

## v93: siedem dokładnych aut
- `assets/auta/*.glb` (ok. 1 MB każde): bryły z mint.gg na CC0 1.0, darmowe wersje bez osobnych kół. Przetwarza je `scripts/auta/zrob.py`: koła wycięte równo na okręgu i zastąpione naszymi, blacha i normalne wygładzone (mocniej wzdłuż auta), lakier w masce, tylna szyba, lampy, klapa, linie drzwi, klamki i tablice własne. Każde auto ma inny wzór lamp w `CFG[...]['lamp']`.
- Zastępują dawne nadwozia rysowane kodem w garażu (`suv`, `kombi`, `hatch`, `volt`, `gt`). Dawne jadą do czasu pobrania pliku i zostają w kreatorze.
- Kształtów prawdziwych modeli nie odwzorowujemy, także bez znaczka: wygląd auta bywa zastrzeżonym wzorem.
- Garaż: `wheel` i `rim` w `navGaraz` zmieniają felgi dokładnych aut.

## v94: nowy sedan, pickup i dostawczak oraz kabiny ciężarówek z modeli

- `sedan` (darmowy), `pickup` i `van` mają teraz bryły `assets/auta/przelot|bukowiec|tobol.glb`. Do czasu pobrania sedan jedzie jako `makeCar`, reszta jako `makeRide`.
- Kabiny `kabina-lekka|nowa|stary|klasyk.glb`: sama kabina, przód w z=0, ziemia w y=0. Powstają w `scripts/auta/kabina.py` z modeli CC0 1.0 z mint.gg (refrigerated-truck, electric-semi-truck, cargo-lorry, red-cargo-truck). Auta: gold-sedan-car, electric-pickup-truck, electric-delivery-van.
- `cabModel` w `mojeauto3d.js` zwraca null do czasu pobrania i wtedy `makeLorry` rysuje starą kabinę. Podwozie, koła, zabudowy i wymiary zostają z `lorry.js`, więc każda kabina działa jako solówka i jako ciągnik z naczepą, a wymiary do trasy się nie zmieniają.
- Nowa zabudowa `plank` (burty z desek i plandeka). Firanka, chłodnia i plandeka działają też na najmniejszych ciężarówkach.
- Garaż pokazuje, czy jedzie solówka, czy zestaw, i jaką to jest kategorią prawa jazdy (`rigName`).

## v95: minivan i dwa auta z lat 80.

- `gromada` (blue-minivan), `junior` (1980s-hot-hatch), `weteran` (1980s-boxy-station-wagon), wszystkie CC0 1.0 z mint.gg. Bierzemy bryły w wyraźnym stylu, bez znaczków i nazw; wiernych kopii konkretnych modeli nie dodajemy.
- Poprawione linie drzwi i klamki w `przelot`, `bukowiec`, `tobol` (w v94 głębokość była czytana z przesuniętego miejsca).

## v96: cztery kolejne kabiny i podział FREE/PRO w garażu

- `kabina-nos` (day-cab-semi-truck, zastępuje dawną `nose`), `kabina-budowa` (dump-truck), `kabina-wyprawa` (overland-expedition-truck), `kabina-mala` (mini-cargo-truck), wszystkie CC0 1.0 z mint.gg.
- `peak` w `model`: najwyższy punkt razem z kominami, od niego liczy się skala do wysokości ciężarówki. `lus: null` oznacza kabinę bez doklejanych lusterek.
- Za darmo: `sedan`, `van`, kabina `std` z zabudową `box`. Pozostałe auta, kabiny, zabudowy, kolory, felgi i „Moje auto” są w PRO.

## v97 i v98: nazwa Neonav

- Aplikacja nazywa się Neonav (`CONFIG.app.name`, manifest, tytuły, Capacitor), w adresach `neonav`. W v97 przez chwilę miała nazwę roboczą Tędy.
- `dataBase` w `config.js` składa adres gałęzi z danymi z adresu strony (`konto.github.io/repozytorium`), więc zmiana nazwy konta albo repozytorium nie psuje danych.

## v101: jazda próbna z prawdziwymi prędkościami i ostrzejsza droga

- `testride.js`: prędkość jazdy próbnej z ograniczeń na trasie, z hamowaniem przed łukiem, skrętem i niższym limitem. Dawniej było najwyżej 47 km/h.
- `curved` w `roadgeom.js`: jezdnia przechodzi łukiem przez wszystkie punkty z OSM, także na styku dwóch odcinków. Łącznice jednopasowe mają linie krawędziowe.
- `groundDetail` w `surface.js`: drobna faktura na zdjęciu terenu do 90 m od auta, mnożona przez kolor zdjęcia (0,5 = bez zmian). Nie dodaje obiektów. Asfalt ma drugie ziarno i smugi wzdłuż jazdy zamiast plam.
- `ground-sat2`: zdjęcia satelitarne z zoomu 17–18 tam, gdzie są; pod spodem zostaje zoom 16.
- Ikona na ekranie głównym iPhone'a: klasa `gap` wydłuża stronę o brakujący pas na dole.

## v102: autostrady

- `highway.js`: przekrój drogi względem linii z OSM. `placement` i `turn:lanes` mówią, gdzie leżą pasy, więc pasy zjazdowe dochodzą z prawej. `section`, `shifted` (punkty pamiętają `key` węzła, `nodeKey` z niego korzysta), `widths` (zwężenia na styku odcinków).
- Autostrada: pas awaryjny 2,5 m i opaska 0,5 m (tag `shoulder` ma pierwszeństwo), grubsze linie krawędziowe, linia 4/12 między pasami i gruba 4/4 przy pasie zjazdowym. Farba nie wchodzi na sąsiednią jezdnię (`covered`).
- `CONFIG.motorwayKit`: bariera w pasie dzielącym, gdy nie ma jej w danych. To jedyny dodatek bez źródła w OSM; wynika z przepisów o autostradach.
- Najazdy: `LONG` = 50 dla autostrad i ich łącznic (nachylenie do 3%), 18 dla zwykłych dróg. Teren między jezdniami na podobnej wysokości jest wypełniony (`beside`), zamiast dwóch krzyżujących się skarp.
- Mokry asfalt nocą odbija niebo, a nie żółty kolor latarni; woda stoi w koleinach, nie w plamach.
- Lista dróg dla pasów: `w` = asfalt, `laneW` = same pasy, `mid` = środek pasów względem środka asfaltu.

## v103: lasy, zarośla i korony z liści

- `woods.js` (`plant`): las (`wood`) i zarośla (`scrub`) z warstwy landuse Mapboxa. Obrys i polany są z danych, miejsca, gatunki i wysokości pojedynczych drzew są umowne (zgoda właściciela, 31.12.2026). Układ zależy od położenia w świecie. Drzewa z OSM mają pierwszeństwo tylko przez odległość od auta; duplikaty bliżej niż 3 m odpadają.
- Las omija drogi, ścieżki, tory, budynki i skarpy nasypów (`cleared`). Limit: 1300 drzew i 700 krzewów.
- `trees.js`: korona = karty z atlasu liści/igieł (`leafAtlas`) zwrócone do kamery w shaderze (`hazed`, `corner`, `leafUv`, `leafEye`). Trzy poziomy: blisko, dalej, daleko. Zimą te same instancje dostają gałęzie bez atrybutu `corner`.
- Skarpy (`banks`) mają fakturę trawy liczoną w shaderze (`GRASSY`).
- Następny krok w stronę prawdy: pomierzone drzewa GUGiK (`narzedzia/drzewa.html`), jeszcze niepodłączone do miasta.

## v104: słońce, cienie, niebo, kostka

- `sun.js`: położenie słońca z zegara i współrzędnych (`sunAt`), jego kierunek (`sunVector`) i siła (`sunPower`: chmury, mgła, noc i tunel gaszą cienie). Kąt do cieni ma dolną granicę 11°.
- Mapa cieni 1536² obejmuje 190 m, rysowana w `prerender` warstwy `nav-city` tylko po 14 m jazdy, zmianie słońca albo obiektów. Cień rzucają siatki, których materiał ma `userData.cast` (`solid`, `inst`, `leaf`). Odczyt: `sunlit` i `sunned` w kodzie wspólnym `HAZE`, a na zdjęciu terenu `groundShade`.
- Cień auta kierowcy liczy shader z dwóch brył (`carBox`), więc nie wymaga nowej mapy.
- Cienie: PRO (`FLAGS.shadows`), widok 3D, dwa najwyższe poziomy jakości.
- Niebo: tarcza i poświata słońca, chmury oświetlone od strony słońca.
- Chodniki: kostka 24 × 12 cm. Mapa zwykle nie podaje nawierzchni chodnika, więc kostka jest domyślna; `surface=asphalt` i nawierzchnie ziemne jej nie mają.
- „Pora dnia” w ustawieniach: podgląd dnia, zachodu i nocy. Nie jest zapisywana.

## v105: rodzaje budynków, puste kafle terenu

- `ground.js`: warstwy `ground-sat2` i `ground-orto` idą przez własne źródło (`checkedSource`). Biały albo jednolity kafel jest pomijany, a białe części robią się przezroczyste, więc zostaje zdjęcie `ground-sat`. Gdy Mapbox nie przyjmie takiego źródła, wraca zwykłe.
- Nowe style elewacji: `sport` (baseny, hale sportowe), `publiczny` (szkoły, przedszkola, urzędy, biura) i `pawilon` (sklepy do 8 m wysokości). O rodzaju decydują `building`, `leisure` i `amenity`; układ okien jest typowy dla rodzaju, nie zmierzony.
- `landmarks.js`: miejsce można wskazać też przez `ref`, wtedy wygląd dostają wszystkie części budynku. Pływalnia aQuaRelax: kolory z nagrania od właściciela.

## v106: podwójne budynki i kolory ze zdjęć

- `buildings/merge.js`: dane GUGiK i OpenStreetMap łączy część wspólna obrysów (`overlap`, próg 0,35), a nie środek. Środek budynku w kształcie L lub U leży poza ścianami, więc wcześniej taki dom powstawał dwa razy (w centrum Gliwic ponad 60 par w jednej okolicy).
- `landmarks.js`: osiem budynków w Knurowie ma kolory odczytane ze zdjęć Mapillary (CC BY-SA, 2015–2017). Samych zdjęć nie ma w repozytorium. Kompas w zdjęciach bywa błędny o kilkadziesiąt stopni, więc budynek trzeba potwierdzić na co najmniej dwóch ujęciach albo po otoczeniu.

## v107: kolory elewacji ze zdjęć ulicznych

- `scripts/kolory`: `budynki.mjs` (obrysy) → `zbierz.py` (zdjęcia Mapillary przez własny serwer) → `kolor.py` (kolor) → `zloz.py` (składa `dane/kolory.json`: identyfikator budynku → kolor). Zdjęć nie trzymamy.
- Metoda: z położenia i kierunku aparatu wyznaczamy pas zdjęcia zajęty przez ścianę, pomijamy niebo, drzewa, szyby i brzegi budynku, wybieramy największą jasną plamę barwną. Kolor zapisujemy tylko wtedy, gdy zgadzają się co najmniej trzy zdjęcia z różnych miejsc. Zbyt szare wyniki odrzucamy.
- Sprawdzian: reguły dobrane na Katowicach, ocena na nieużywanym wcześniej Krakowie: ok. 50 z 58 trafnych (ocena wzrokowa).
- `wallcolors.js` ładuje plik w tle. Pierwszeństwo: `landmarks.js`, potem `building:colour` z mapy, potem zdjęcia, na końcu zgadywanie z okolicy.
- Liście bliżej niż 4,5–10 m od kamery i w korytarzu kamera–auto znikają (shader w `hazed`), więc korona drzewa nie zasłania drogi.

## v108: teren

- Podgląd na żywo pokazał, że Mapbox odrzuca wszystkie zdjęcia satelitarne (429), a GUGiK część, gdy prosimy o wiele naraz. Biały teren był mapą pod spodem, nie pustym kaflem, jak zakładała v105.
- Głównym zdjęciem jest ortofotomapa GUGiK od przybliżenia 12. Pobiera ją kolejka (`createQueue`: 6 naraz, do 4 prób). `ground-sat` z Mapboxa pojawia się tylko poza Polską albo gdy GUGiK nie działa, a po sześciu błędach znika.
- Ziemia pod zdjęciem ma kolor trawy (`CONFIG.ground.under`).

## v109: szybki podkład terenu

- `ground-fast`: gotowe kafle WMTS GUGiK (przybliżenie 12–16, ok. 50 ms), pod spodem `ground-orto` z WMS (17–18, nawet 20 s). Zdjęcie w dzień jest jaśniejsze i żywsze.

## v110: miasto nadąża za autem

- `buildShare` (`testride.js`): czas budowania w klatce zależy od jej długości i od tego, jak daleko auto jest od środka gotowego miasta. Stałe 6 ms przy wolnych klatkach zostawiało miasto 590 m z tyłu.

## v112: materiały ze zdjęć

- `materials.js` + `assets/materialy.jpg` (ok. 1 MB, ambientCG, CC0): dziesięć faktur 512×512, po dwa kafle (jasność, wysokość). Przy wczytaniu z wysokości powstaje nachylenie powierzchni. Kolor ścian, dachów i dróg nadal pochodzi z danych. Plik pobiera się tylko przy włączonych elewacjach albo asfalcie (PRO); bez niego wygląd jest gładki.
- `facade.js`: atrybut `met` (metry na ścianie i połaci), okno 18 cm za licem ściany (paralaksa do 80 m), szyby odbijają niebo i zarys zabudowy, firanki w dzień, zacieki.
- `city.js`: balkony narysowane na elewacji stoją teraz przed ścianą (`BALCONY`, do `lod.balconies` metrów, najwyżej 1600). Ich układ jest typowy dla rodzaju budynku, nie zmierzony.
- `surface.js`: kruszywo ze zdjęcia, zalane smołą pęknięcia; bruk tylko przy `surface=sett|cobblestone`. Studzienek nie dodajemy, bo nie ma ich w danych.
- v114: gładkie ściany biorą z atlasu czyste miejsce tynku (`v0`), a nie dolną krawędź z gzymsem, która dawała metaliczny połysk.

## v115: kamera na rondzie i dachy z dachówki

- `aheadLimit` (`camera.js`): kamera patrzy przed auto najdalej tyle, żeby auto zostało powyżej 82% wysokości ekranu. Wcześniej widok skrzyżowania (niższe pochylenie i +12 m wyprzedzenia) wyrzucał auto pod dolną krawędź.
- `isTile` (`roofcolor.js`): gdy ortofotomapa pokazuje czerwoną dachówkę, budynek w stylu z płaskim dachem dostaje dach spadzisty. `tileColour` przywraca dachówce głębszy kolor, bo zdjęcie jest prześwietlone.

## v116: prawdziwe bryły budynków

- Źródło: modele 3D budynków GUGiK LoD2 z 2017 r. (CC BY 4.0), nalot z ok. 2013 r. Dostępne dla 236 powiatów w 10 województwach. Serwer GUGiK nie wpuszcza chmury, więc paczkę powiatu pobiera właściciel, `narzedzia/dachy.html` wyjmuje z niej w przeglądarce same połacie (`dachy-KOD.bin`), a `scripts/dachy.py` robi kafle `dane/dachy/14/x/y.json` i `spis.json`. Przy dokładaniu powiatu trzeba podać skryptowi wszystkie pliki `.bin` i zmienić `CONFIG.buildings.roofsVersion`.
- `rooftops.js`: `pickRoof` przypisuje połacie do budynku, gdy pokrywają 74–130% obrysu, a wysokość zgadza się z nowszym pomiarem (inaczej budynek uznajemy za przebudowany). `shapeRoof` rozbija je na ściany zewnętrzne i wewnętrzne, `eavesOf` dodaje okap 35 cm.
- `city.js`, `realHouse`: każda ściana ma wysokość z modelu. Okna, kominy i balkony nadal są typowe dla rodzaju budynku. Budynki opisane w `landmarks.js` z koroną, barwami sieci albo znakiem zostają po staremu.
- Strome połacie przy stylu `szpital`, `blok`, `plyta`, `nowe` albo `hala` oznaczają starą zabudowę, więc układ okien bierze się z `kamienica`.

## v118: zmierzone drzewa

- Źródło: modele 3D drzew GUGiK (2023, drzewa od 4 m). Paczka powiatu gliwickiego ma 7 GB, więc arkusze wokół Knurowa czytamy zakresami HTTP w przeglądarce właściciela, na stronie opendata.geoportal.gov.pl (moduły z `narzedzia/`), i zapisujemy mały plik. `scripts/drzewa.py` robi z niego kafle `dane/drzewa/15`. `spis.json` podaje prostokąty (`pola`), w których dane są pełne.
- `realtrees.js`: wewnątrz prostokąta stoją tylko zmierzone drzewa (wysokość i korona z pomiaru), z OpenStreetMap zostaje gatunek, a umowne są jedynie krzewy. Poza nim działa `woods.js`. Kształt korony bez znanego gatunku zależy od proporcji. W gęstym lesie dalsze drzewa są przerzedzane (`thin`).
- `encodeTight` (`narzedzia/dachy.js`, „DAC2”): ciaśniejszy zapis dachów; `scripts/dachy.py` czyta oba, także kilka paczek sklejonych w jednym pliku.
- v119: drzewa Knurowa (`dane/drzewa`, 82 444 w prostokącie) i ciasne kafle dachów (`{b: base64}`, `unpackRoofs`, `roofsVersion` 2).
- v120: dachy całego województwa śląskiego (1 135 417 budynków, 4623 kafle, 95 MB) leżą na osobnej gałęzi `polska-dachy`, nie w `main`. Powiaty czyta przeglądarka właściciela, pliki `dachy-slask-1..3.bin` to sklejone paczki DAC2. Nowe województwo: dołożyć pliki `.bin` do wywołania `scripts/dachy.py`, zbudować gałąź od nowa i podnieść `roofsVersion`.

## v121: tablice nad autostradą

- `gantry.js`: treść, kolory i podział na pasy z `destination:lanes`, `destination:ref:lanes`, `destination:colour(:back):lanes`, `destination:symbol:lanes` i `turn:lanes`. Tablica powstaje tylko wtedy, gdy opis zgadza się z liczbą pasów i są co najmniej dwa kierunki. Przy początku łącznicy stoi tablica z `destination`.
- Miejsce bramownicy jest umowne: 28 m od początku odcinka z danym opisem (mapa nie zna położenia konstrukcji). Tablica znika bliżej niż 22–32 m od kamery, żeby nie zasłonić auta.
- Słupki prowadzące co 100 m po prawej stronie autostrady wynikają z przepisów, jak bariera w pasie dzielącym (`CONFIG.motorwayKit`).
- Skarpy najazdów mają wspólny kierunek w każdym punkcie osi, więc na łuku nie ma szpar. Smołowane pęknięcia tylko na pasach węższych niż 3,55 m, czyli nie na autostradach.

## v122: zjazdy i szybka jazda

- Rozjazd: między krawędzią jezdni a łącznicą powstaje klin asfaltu z ukośnymi pasami (powierzchnia wyłączona z ruchu). Liczymy go z prawdziwej przerwy między drogami (0,3–5,5 m). Linie łącznicy znikają tam, gdzie łącznica leży jeszcze na innej jezdni, a bariery (`guarded`) są ucinane tam, gdzie stanęłyby na drodze o podobnej wysokości.
- `grid`/`waysAt`: spis odcinków dróg w kratkach 40 m. Wszystkie pytania „co leży obok” idą przez niego, więc węzeł autostrad buduje się kilka razy szybciej.
- Próg przesunięcia miasta (190 m) musi być mniejszy od oczka siatki `areaOf` (ok. 220 m). Przy 330 m co drugie pole było pomijane i droga kończyła się przed autem. Test: `core/test/szybka-jazda.test.mjs`.
- Powyżej 80 km/h: wyprzedzenie do 340 m, pobieranie bez czekania na zdjęcie dachów (`quick`), większy udział klatki na budowanie, prefetch co 150 m trasy razem z dachami i drzewami. Budowa rusza zaraz po pobraniu.
- `ROADBED`: droga Mapboxa pod spodem ma w 3D kolor asfaltu zamiast brązu.

## v123: prawdziwe szerokości i nawierzchnie jezdni

- Źródło: BDOT10k (GUGiK), klasa `OT_SKJZ_L`: linie jezdni z szerokością i materiałem. Z paczek SHP 36 powiatów Śląska przeglądarka właściciela czyta zakresami HTTP tylko tę klasę (na karcie z domeny opendata.geoportal.gov.pl) i zapisuje jeden plik „SZE1” (8 MB).
- `scripts/szerokosci.py` dopasowuje 349 tys. odcinków do dróg OSM: kierunek, odległość do 5 m, pokrycie co najmniej 60% długości, środkowa szerokość. Wynik: `dane/szerokosci/12/x/y.json` (`{id: dm*10+nawierzchnia}`). Dopasowane: 88% ulic osiedlowych, 96–97% dróg głównych; wobec `width` z OSM środkowa różnica 0,6 m.
- `widths.js`: `applyWidths` dopisuje `width` i `surface` tylko tam, gdzie OSM ich nie ma. Łącznice autostrad zostają przy szerokości z przepisów. `fitsRoad` odrzuca wartość niezgodną z liczbą pasów.
- `city.js`: uliczki z `paving_stones`/`sett` mają teksturę kostki (`cobbled`), a krążek asfaltu w węźle (`knot`) nie wystaje za krawędź węższej drogi.

## v124: ciągłe linie, łączenia dróg, pomniki i place zabaw

- `ahead(r,p)` (`city.js`): ciąg dalszy drogi za jej końcem albo rozdzielenie na dwie jednokierunkowe. Dzięki temu linie nie robią przerwy na styku odcinków mapy, wylot bocznej ulicy przerywa tylko krawędź po swojej stronie (`side`), a oś przesuwa się łagodnie przed dodatkowym pasem (`axis`, `bend`). `stroke` rysuje linię o zmiennym odsunięciu.
- Szerokość: przy rozdzieleniu i za skrzyżowaniem jezdnia zwęża się płynnie. Jeden styk obsługuje albo `meet`, albo poszerzenie, nigdy oba naraz. Boczny wjazd o innej nawierzchni kończy się na krawędzi głównej jezdni (`edgeAt`, `trim`).
- Detale: `scripts/detale.py` + workflow „Detale miast” → gałąź `polska-detale` (z14, ok. 1,2 mln obiektów z OpenStreetMap). `details.js` rysuje kształt typowy dla rodzaju (`monumentShape`, `toyOf`), miejsce jest z mapy. Gdy mapa nie zna urządzeń placu zabaw, stoi zwykły zestaw. W widoku zimowym fontanny są bez strumieni.
- Kamera: `city.hides` sprawdza, czy budynek zasłania auto; kamera unosi się do 40° (`camClear`).
- `guarded` nie przyjmuje odcinków krótszych niż 1 m: na Starym Mieście w Warszawie przerywało to budowę okolicy. Przed wydaniem warto budować 40 miejsc w Polsce, nie tylko Śląsk.

## v125

- `barrierHeight` (`widths.js`): wysokość płotu, muru i żywopłotu bez jednostki powyżej granicy to centymetry. Żywopłot przy Szpitalnej w Knurowie miał w mapie „80” i stał na 80 m.
- Kamera unosi się także wtedy, gdy budynek zasłania miejsce 5 m obok auta.
- `scripts/szerokosci.py` czyta plik złożony z paczek powiatów (`unit` w nagłówku).

## v126: fotoradary z sygnałem i nagrane głosy

- `camSay` (`mapbox.html`): sygnał (`sound.chime`) i komunikat przed fotoradarem oraz na początku i końcu odcinkowego pomiaru. Dwa wyłączniki: `navCamVoice` (działa też przy wyłączonym lektorze) i `navCamBeep`. Dane: OpenStreetMap, 640 fotoradarów i 235 odcinków (osobno w każdą stronę), stan z kafli `polska-ulice`.
- `glos.js`: komunikat składa się z nagrań (`phrases`, 197 sztuk, ok. 3150 znaków na głos). Nazwy ulic nie mają nagrań, więc są pomijane, a komunikat bez nagrania czyta syntezator telefonu. `narzedzia/glos.html` nagrywa je w ElevenLabs na koncie właściciela; klucz API nie jest nigdzie zapisywany. Pliki `glos-meski.bin` i `glos-damski.bin` trzeba dodać do `assets/glos/` i do `CONFIG.voiceFiles`.
- Detale: rodzaj `fotoradar` (żółta skrzynka na słupie).

## v127: szerokości jezdni w całej Polsce

- Gałąź `polska-szerokosci` (8897 kafli z12, 26 MB): 3,4 mln odcinków BDOT10k z 380 powiatów dopasowane do 1,49 mln dróg OSM. Główne drogi 94–96%, osiedlowe 78%, środkowa różnica wobec `width` z OSM 0,5 m. `scripts/szerokosci.py` liczy Polskę pasami po 48 kolumn kafli (ok. 9 minut na 2 rdzeniach). `dane/szerokosci` usunięte z `main`.
- Rozdzielenie jezdni: zewnętrzna krawędź idzie prosto z szerokości wspólnej jezdni do szerokości jednokierunkowej, z poprawką na odchodzącą oś.

## v128: autostrady

- Pas zjazdowy i włączania: szerszy odcinek nie zwęża się przy łącznicy, a węższy poszerza się na długości, na której prawa krawędź łącznicy mieści się jeszcze w szerokości pasa (`r.grow`). Zamiast pasa awaryjnego jest tam opaska 1 m, chyba że mapa podaje `shoulder`.
- Tablice F-14 (300, 200, 100 m) stoją licząc od początku pasa zjazdowego (`turn:lanes` z `right` na skrajnym pasie); niebieskie na A, zielone na S.
- Łącznice autostrad i ekspresówek mają szerokość z BDOT10k; pas ruchu do 4,5 m, reszta to opaski (`rampEdge`).
- Test: 25 losowych węzłów i 40 miast buduje się bez błędu.

## v129: płynność i rejestr CANARD

- Pomiar: logika miasta kosztuje ok. 0,01 ms na klatkę, a dodatki z v124–v128 to ok. 9% trójkątów. Kosztują budowa okolicy (ok. 0,9 s na komputerze, rozłożona na klatki) i mapa cieni. Cienie odświeżają się co 14, 22 albo 34 m zależnie od prędkości.
- `nearRoad` i `depth` szukają dróg w kratkach 60 m.
- `dane/canard.json`: 32 fotoradary, 9 kamer na światłach i 4 odcinki, których nie ma w OpenStreetMap; z rejestru na nomando.pl (CC BY 4.0, trzeba podać źródło), tylko miejsca z naruszeniami w 2026 r. Odcinki znamy jako jeden punkt, więc jest samo ostrzeżenie, bez licznika średniej.

## v130: pojazdy komunikacji

- `transit3d.js`: bus 8 m, autobusy 11/12 m, przegubowiec 18 m, trolejbus, tramwaje (niskopodłogowy, wysokopodłogowy, dwa wagony) i pociąg. Własne bryły z tabeli wymiarów, bez znaków producentów. Karoseria, wnętrze, szyby, lampy i tablica to osobne siatki; geometria jest wspólna dla tego samego rodzaju i barw, osobna jest tylko tekstura tablicy.
- Rodzaj pojazdu GZM pochodzi z rozkładu (`vehicles_ext.txt`, `trips_ext.txt`): `scripts/ztm.py` dopisuje kod jako czwarty element kursu. Dla Krakowa i pociągów rozkład tego nie podaje, więc stoi tam pojazd typowy, a panel nie wypisuje rodzaju.
- Dane: pozycja, linia, kierunek, opóźnienie, rodzaj pojazdu GZM, numer pojazdu (gdy jest w GTFS-RT). Typowe: kształt, układ drzwi, siedzenia, kierowca. Pasażerów nie rysujemy, bo nie wiadomo, ilu ich jest.
- Człony układają się wzdłuż trasy (`pose` dostaje funkcję punktu na trasie), więc przegub i tramwaj skręcają. Tramwaje i pociągi nie są dociągane do jezdni.
- Drzwi otwierają się, gdy pojazd stoi do 28 m od przystanku swojego kursu. To wniosek z pozycji, nie sygnał z pojazdu.
- Z daleka (ponad 260 m od środka widoku albo zoom poniżej 15,5) znikają wnętrze i tablice.

## v131: śledzony pojazd w naszym mieście

- Przy śledzeniu kursu w 3D `rideView` wyłącza szary widok komunikacji i pokazuje nasze miasto wokół pojazdu (`wantCity` i tak budowało je w tym miejscu). Szara mapa zostaje, dopóki miasto się nie zbuduje, oraz w 2D i na liście odjazdów.
- `rideNow.ll` zastępuje położenie auta jako środek miasta, cieni i nieba; `rideLift` podnosi pojazd na wiaduktach.
- Przycisk kamery zmienia widok: z tyłu, z boku, z przodu. Z bliska znikają etykieta pojazdu i linia kursu.
- v132: budynek między kamerą a pojazdem unosi kamerę (to samo co przy aucie), a miasto buduje się 150 m przed pojazdem.
- v133: czas na budowę miasta liczy się od odległości do śledzonego pojazdu, nie do auta.

## v134: tory i prawdziwe trasy kursów

- `scripts/tory.py` (zadanie „Tory i sieć tras”, raz w miesiącu) → gałąź `polska-tory`: kafle torów, słupów trakcyjnych i peronów dla całej Polski oraz `siec/*.json.gz` (ulice i tory) dla regionów z pozycjami na żywo.
- `scripts/trasy.py` układa każdy przebieg z rozkładu na ulicach albo torach (Viterbi + najkrótsza droga, kierunki ulic, bez zawracania na rozjazdach). `scripts/ztm.py` wywołuje je przy budowie rozkładu; ułożone trasy są zapamiętane w `ztm-data/trasy.json.gz`, więc liczą się tylko nowe. Przebieg z luką powyżej 25% zostaje surowy. W kaflu rozkładu `ok[kształt]` mówi telefonowi, że nie musi dopasowywać trasy sam (mniej zapytań do Mapbox).
- Próba 2027-01-01: 3146/3146 tras autobusów i trolejbusów, 415/415 tramwajów, 153/155 pociągów. Przed zmianą pociągi miały proste odcinki do 19 km.
- `tory.js` rysuje szyny, podsypkę, podkłady, sieć i słupy. Przebieg, perony i zaznaczone słupy są z mapy; pozostałe słupy stoją w typowym odstępie (tramwaj 32 m, kolej 55 m). Tor w jezdni nie ma podsypki. Przy wiadukcie powstaje nasyp.
- `transitLane` w `mapbox.html`: pojazd jedzie prawym pasem naszej jezdni i na wysokości wiaduktu lub szyn. Poza znaną trasą pojazd pojawia się w miejscu odczytu GPS, zamiast jechać na wprost.

## v135: kolory według miejsca i przypomnienie o wysiadaniu

- `barwy.js`: kolejność źródeł to tag `colour` z OpenStreetMap, standard miasta lub zarządcy, materiał. Standardy tylko z dokumentów: Poznań (ZDM: barierki RAL 7042, słupki RAL 7043), Wrocław (słupek RAL 7016), Warszawa (słupek współczesny, czarny), A4 Katowice–Kraków (stal ekranów RAL 5022). Dla pozostałych miast nie ma potwierdzonego koloru, więc zostaje szary ocynk.
- Jezdnia betonowa (`surface=concrete`) na autostradach, ekspresówkach i głównych drogach: jasne płyty ze szczelinami co 5 m. Shader rozpoznaje ją po szerokości pasa powiększonej o 100.
- Sieć trakcyjna ciągnie się przez wiadukty kolejowe i tramwajowe.
- Śledzony kurs: lista przystanków z przypomnieniem (`alightAt` w `bus.js`). Działa z pozycji pojazdu, tylko przy otwartej aplikacji.

## v137: płynna jazda, zatoki i wiaty

- `kursy.js`: pozycja pojazdu na żywo jest odtwarzana ok. 24 s po odczycie (`DELAY`), więc zawsze leży między dwoma znanymi punktami. `plan` układa gładką krzywą i wstawia postój, gdy odcinek z przystankiem trwał dłużej, niż wynika z jazdy. Odczyty pobieramy co 8 s. Przypomnienie o wysiadaniu używa najnowszego odczytu, nie odtwarzanego.
- `GLOBE` w `mapbox.html` (i w `bus.js`): Mapbox liczy metry dla promienia 6371008,8 m, nasz kod dla 6378137 m. Bez poprawki obiekt 3 km od punktu zaczepienia był ponad 3 m obok. Pojazdy są teraz zaczepione w środku widoku.
- Zatoki: tag `bus_bay` drogi w OSM oraz `dane/zatoczki.json` (przystanki Knurowa i tras 47, 194, M105, 58, 610, 694 rozpoznane ręcznie na ortofotomapie GUGiK 2027-01-02; tylko wyraźne). Wymiary zatoki są typowe (`BAY`): głębokość 3 m, część prosta 30 m, wjazd 20 m, wyjazd 14 m.
- Wiaty: `shelter=yes` w OSM albo „Przystanek zadaszony” w rozkładzie GZM (`scripts/przystanki.py` → `dane/przystanki-gzm.json`). Kształt wiaty jest typowy.

## v138: poprawka ruchu na żywo

W v137 zmienna `plan` w `initBus` przesłaniała funkcję z `kursy.js`, więc śledzony pojazd na żywo się nie pokazywał; pilnuje tego test w `kursy.test.mjs`.
Zegar odtwarzania (`play`) dochodzi do nowej poprawki najwyżej 0,04 s na sekundę, żeby pojazd nie drgał przy każdym pobraniu. Pojazd świeżo wybrany rusza wolniej, aż zbierze zapas odczytów.
Przystanek pod istniejącym zadaszeniem dworca nie dostaje drugiej wiaty.

## v139: szybsze wczytywanie

- **Szkic.** Gdy w okolicy nic jeszcze nie stoi, `areas.load({draft:true})` oddaje ulice i domy do 270 m (`SKETCH`), z dachami tylko, gdy dojdą w 0,6 s, bez drzew i drobiazgów. Pełne miasto podmienia szkic, gdy jest gotowe; to, co było widać do 300 m, nie wyrasta ponownie.
- **Naraz, nie po kolei.** `area.js` pobiera szerokości, budynki, dachy, drzewa, detale i tory równolegle. Spisy kafli mają wspólną obietnicę (`asking`), więc nie pobierają się dwa razy.
- **Wątek w nagłówku.** `areaEarly` w `<head>` uruchamia `area-worker.js` i prosi o szkic ostatniej okolicy, zanim wczyta się kod strony; `area-client.js` przejmuje ten wątek.
- **Kod naraz.** `scripts/preload.py` wpisuje `modulepreload` dla wszystkich plików; test pilnuje, czy lista jest aktualna. Mapa importów musi stać przed nią.
- **Faktury.** `materials-worker.js` liczy je w osobnym wątku (`matpack.js`), a bez `OffscreenCanvas` zostaje stara droga.
- **Jakość obrazu** w menu: automat (jak dotąd) albo stały poziom (`quality.pin`).
- **Test wczytywania** w menu: odświeża stronę raz bez pobranych danych i raz z nimi, potem pokazuje czasy (`wczytywanie.js`).

Pomiar w symulacji (procesor 4 razy wolniejszy, 120 ms opóźnienia, Knurów, atrapa mapy Mapbox): pierwszy widok 16,9 → 7,9 s bez pamięci i 16,0 → 6,9 s z pamięcią; całe miasto 16,9 → 14,1 s i 16,0 → 12,8 s.

## v140: pasy na styku odcinków

- **`pasy.js`** łączy linie sąsiednich odcinków: oś z osią, linie pasów od osi na zewnątrz, na jednokierunkowej od strony, po której nie przybywa pasa. Przy równej liczbie pasów odcinki spotykają się w połowie (12 m prostego skosu z każdej strony), węższy dochodzi do szerszego na 22 m. Krótki węższy kawałek w środku skrzyżowania prowadzi linię prosto.
- Strzałki stoją na środku pasa i poza skosem. Przed skrzyżowaniem, gdy znane są kierunki pasów, linia między nimi jest ciągła (założenie z przepisów, nie z danych). Pasy rowerowe z `turn:lanes` są pomijane.
- Audyt próbki kraju (1080 kafli, 19 721 odcinków z liniami): pary linii oddalone na styku o ponad 0,5 m 13 731, po zmianie 8 styków z przeskokiem ponad 0,3 m; 108 opisów skrętów nie zgadza się z liczbą pasów i zostaje bez strzałek.
- **Światło:** złota godzina wchodzi stopniowo od 12° do 5° wysokości słońca, więc zimą o 14:00 jest dzień.
- **Jakość:** wolne klatki w trakcie wczytywania nie obniżają jakości (`hold`); pamięć poziomu pod nowym kluczem `navJakosc2`.
- **Wczytywanie:** na kolory dachów czekamy 1,2 s zamiast 5 s, spóźnione dochodzą później; wynik testu pokazuje czas każdego rodzaju danych.

## v141: krótsza droga od danych do gotowego miasta

- `uploadParts` liczy wspólne bufory raz. Kawałki z `splitMesh` dzielą te same dane, więc dawny licznik widział 252 MB i rozkładał wgrywanie na ok. 90 klatek.
- Pełna okolica rusza zaraz po szkicu (`cityData!==data`), a nie przy następnym obiegu zegara co 500 ms.
- Udział budowania w klatce rośnie, gdy na ekranie nie ma jeszcze miasta albo jest sam szkic i auto stoi.
- `hold` w `quality.js` nie zeruje licznika szybkich klatek, więc jakość może wzrosnąć także w czasie jazdy.
- iPhone 16 Pro Max, test użytkownika na v140: komplet danych 2,7 / 1,5 s, całe miasto 6,8 / 3,8 s, 58 klatek na sekundę.

## v142: parkingi

- **Z danych (OpenStreetMap):** obrys parkingu, nawierzchnia, alejki, kierunek parkowania, pojedyncze miejsca i miejsca dla niepełnosprawnych, jeśli ktoś je narysował.
- **Typowe (`parkingi.js`):** rozstaw 2,5 × 5 m (równolegle 6 × 2,3 m) wzdłuż alejek albo w rzędach; gdy mapa ma co najmniej trzy miejsca, liczą się tylko one. Miejsce znika pod drzewem, latarnią i budynkiem.
- **Umowne:** które miejsca są zajęte i jakim autem (`parkedCars` w config.js, uzgodniony wyjątek od `strictRealData`). Pod sklepami ok. 42% w dzień i 5% między 22 a 6, gdzie indziej ok. 38%. Losowanie jest przypięte do miejsca, więc auta nie zmieniają się przy przebudowie.
- Najwyżej 150 aut w promieniu 230 m, z lżejszą siatką (`makeCars(..., {lean:true})`). Parkingi podziemne, piętrowe i na dachu są pomijane.
- Nawierzchnia parkingu jest teraz rysowana także na zdjęciu terenu (wcześniej była ukryta). Boiska nadal widać na zdjęciu.

## v143: automaty paczkowe

- **Dane:** tylko OpenStreetMap (ODbL). `scripts/paczkomaty.py` + workflow `paczkomaty.yml` (co wtorek) → gałąź `polska-paczkomaty`: kafle `12/x/y.json`, spisy numerów `n/ABC.json`, `spis.json`. Stan 2.01.2027: 33 768 automatów (InPost 22 265, Allegro 2838, DPD 2700, Orlen 2434, DHL 2252, Pocztex 526, inne 753). Adres z tagów albo najbliższy numer domu do 90 m; „przy”: sklep z nazwą do 45 m.
- Oficjalne API InPostu nie jest kopiowane: dokumentacja każe wygenerować dostęp na koncie, a zgody na kopiowanie listy nie znaleziono.
- **`paczkomaty.js`:** `lockerQuery` rozpoznaje sieć, numer i miejsce; `find` szuka po numerze, po sklepie lub ulicy w okolicy albo wokół miejsca z geokodera. Sama nazwa „Orlen” albo „Poczta” nie przejmuje wyszukiwania.
- **Mapa:** punkty w barwach sieci w widoku 2D od przybliżenia 11,5, numer warstwy `nav-paczki`, włącznik w menu. Zakładka „Paczki” w „W pobliżu” i „Po trasie”.
- **3D:** `placeLocker` stawia automat tyłem do najbliższej ściany (do 2,6 m), a oznaczone jako wewnętrzne pomija. Kolory i rozmiar są typowe dla sieci, długość z mapy, gdy ktoś narysował bryłę. Bez znaków graficznych firm.
- „Paczkomat” to znak InPostu, więc w menu jest „Automaty paczkowe”.

## v144: stacje paliw

- OpenStreetMap nie zaznacza dystrybutorów, więc przy `strictRealData` nie miała ich żadna stacja. Uzgodniony wyjątek: `stacje.js` ustawia wysepki pod wiatą z mapy, wzdłuż dojazdu, który pod nią wchodzi. Liczba zależy od wielkości wiaty (1 dla ok. 8 × 8 m, 6 dla 24 × 16 m); jest typowa, nie zmierzona.
- Gdy mapa nie ma wiaty (ok. 30% stacji w próbce 803), stawiamy typową 13 × 8,4 m tylko tam, gdzie na terenie stacji jest wolne miejsce; inaczej nic.
- Nawierzchnia pod wiatą: asfalt albo kostka, zależnie od dojazdu.
- Rejestr budynków wlicza czasem wiatę do budynku: część pod dachem jest odcinana (`clipOut`), sklep obok zostaje.

## v145: ładowarki samochodów

- **Dane:** `scripts/ladowarki.py` + workflow `ladowarki.yml` (co środę) → gałąź `polska-ladowarki` (kafle `10/x/y.json`). Podstawa to OpenStreetMap (2.01.2027: 2647 stacji, moc znana dla 471).
- **Rejestr EIPA (UDT):** darmowy, wymaga konta czytelnika: eipa.udt.gov.pl/reader/register. Link do pobierania z wiadomości trafia wyłącznie do sekretu repozytorium `EIPA_LINK`; workflow sam dołącza wtedy wszystkie publiczne stacje z mocą, złączami i ceną. Rejestr ma pierwszeństwo przed mapą. Działa od 2.01.2027: 6110 miejsc z rejestru, razem z mapą ok. 7 tys., moc znana dla ponad 6 tys. Limit 10 pobrań plików statycznych na godzinę, jedno odświeżenie zużywa 5. Mapa czytana jest raz w tygodniu (`tryb=pelny`), a rejestr codziennie na `osm.json` z poprzedniego wydania (`tryb=szybki`). Konto bez pobrań ma wygasać po 30 dniach.
- **Rodzaje (`ladowarki.js`):** zwykła AC, szybka DC (od 44 kW albo ze złączem CCS/CHAdeMO), bardzo szybka od 150 kW, Tesla Supercharger, moc nieznana.
- Pobieranie i szukanie to ten sam kod co przy automatach paczkowych (`createLockers`, `key:'prad'`). Plan ładowania na trasie (`energy.js`) też bierze te dane.
- 3D: miejsce i liczba stanowisk z danych, ustawienie w rzędzie i kształt typowe. Barwy tylko sieci, których jestem pewien; reszta ma pas w kolorze rodzaju.

## Start mimo zerwanego pobrania (v148)
Kod to ponad 140 plików. Gdy jeden nie dojdzie, przeglądarka nie uruchamia żadnego. `navRescue` w `mapbox.html` dociąga wtedy brakujące pliki i wczytuje stronę ponownie (najwyżej dwa razy), potem pokazuje nazwę pliku i przycisk. `sw.js` ponawia pobranie pliku kodu do czterech razy. Workflow `strona.yml` po każdej publikacji porównuje pliki na serwerze z repozytorium (`scripts/strona.py`).

## Prowadzenie po pasach i zjazd z trasy (v149)
- `prowadzenie.js`: `passSpots` wybiera skrzyżowania, przez które jedziemy prosto, ale nie każdym pasem; karta pokazuje wtedy strzałki z dopiskiem „Prosto za …”, a auto 3D i wstęga jadą właściwym pasem. Lektor mówi o nich tylko, gdy prawy pas tu skręca. Przy zjazdach z szybkich dróg pasy widać od ok. 1 km.
- Gdy trasa nie opisuje pasów, `lanesFromMap` bierze strzałki `turn:lanes` z OpenStreetMap (tylko w okolicy już wczytanej do 3D i tylko, gdy opis zgadza się z liczbą pasów). Przed rondami nie zgadujemy.
- Zjazd: `onOther` przełącza na inną znaną trasę do tego samego celu bez pytania serwera; `prepareRoute` pyta o trasę już przy pierwszym podejrzanym odczycie (najwyżej raz na 20 s); `hedge` wysyła drugie zapytanie, gdy pierwsze milczy 3,5 s.

## Poprawki po nagraniu z jazdy (v150)
- Zapis przejazdu dopisuje co ok. 15 s tylko nowe odczyty (`slicePart`), zamiast przepisywać trzy całe przejazdy. Na nagraniu obraz stawał równo co 16 s na 0,3–0,8 s, czyli dokładnie w rytmie zapisu. Porządki i przeniesienie starej listy są po jeździe.
- Podmiana okolicy: cienie powstają od pierwszej klatki, a losowość okien i drzew liczy się w stałej skali (`KA`), więc nie zmienia się razem ze środkiem okolicy.
- „Czysta szyba” (pion): limit i prędkość po prawej, karta manewru w lewym dolnym rogu, pod autem.

## Progi zwalniające w 3D (v151)
`progi.js`. Miejsce i rodzaj z OpenStreetMap (`traffic_calming`: 56 009 węzłów w Polsce, te same kafle `punkty`, z których biorą się ostrzeżenia), wymiary typowe: bump 0,9 m, hump 3,7 m, table 6 m, cushion 2 m na pas. Materiał z `surface`; gdy go brak: krótki próg z gumy żółto-czarnej, długi i płytowy z kostki. Na płycie z przejściem pasy leżą na wierzchu. Pomijamy wyniesione całe skrzyżowania, bo mapa nie opisuje ich kształtu.

## Kamera przy domach i przejazd przez próg (v152)
- Kamera unosi się tylko, gdy dom naprawdę leży na linii wzroku do auta (±1,3 m), najwyżej o 16°, a z poprawką przed skrzyżowaniem razem o 21° (wcześniej do 40° + 13° i wystarczył dom 5 m obok). Ścianę po drodze odsłania `cutAway` (`sun.js`, `setCut` w `city.js`). Materiał z otworem jest osobny i włączany tylko na ten czas, bo `discard` spowalnia rysowanie na telefonie.
- `createBumpRide` (`progi.js`): koła idą po profilu progu, przód przed tyłem, nadwozie dobuja na sprężynie. Jazda próbna zwalnia przed progiem do ok. 23 km/h.
- Trasy alternatywne znikają z mapy po starcie (`drawRoute` w `start`).

## Ochrona kodu
- `LICENSE.md`: wszelkie prawa zastrzeżone. `build.mjs` robi z repozytorium katalog `dist/`: kod sklejony i skrócony (ok. 22 pliki zamiast 145), bez testów, skryptów i dokumentacji; pod obcym adresem aplikacja się nie uruchamia (`HOSTS`, własną domenę trzeba dopisać przed włączeniem).
- Kolejność przenosin: 1) publiczne repo `neonav-dane` z gałęziami danych i ich workflow, 2) adres danych w `config.js`, 3) Cloudflare Pages z `npm run build`, 4) nowy adres na listach `ORIGINS` serwerów i w ograniczeniach tokenu Mapbox, 5) test na telefonie, 6) dopiero wtedy repo Neonav prywatne (GitHub Pages na darmowym planie wtedy znika).
