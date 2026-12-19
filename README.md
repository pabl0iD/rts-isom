# Korona: izometryczny RTS (wersja 0.69.1)

Przeglądarkowa strategia czasu rzeczywistego w rzucie izometrycznym, w stylu Tzara: Ciężaru Korony.
Gotowe są:

- **krok 1, silnik:** proceduralne mapy z seeda (od 128×128 do 2048×2048), teren w WebGL2, jednostki w 8 kierunkach;
- **krok 2, rdzeń symulacji:** ekonomia, budowa, produkcja, walka wręcz i na dystans;
- **krok 3, gra przez sieć:** serwer meczowy z pokojami na kod, do 8 graczy, powrót po rozłączeniu;
- **krok 4, Najazd Hord:** do 4 graczy razem odpiera fale szkieletów nadciągające z krańców mapy.

W poprzedniej iteracji doszły: trzy frakcje, żelazo, jazda, mury i bramy, mgła wojny, królobójstwo, limit 1000 jednostek,
klasyczny dolny pasek, sterowanie dotykiem, czat, dźwięk i muzyka, grafika z modeli KayKit (CC0).

W wersji 0.69.1: **zagroda bez przenikania.** Obraz zagrody dzieli się w kliencie (`src/client/zagroda.ts`) na podłoże pod
jednostkami oraz przęsła płotu, słupki, stóg i rekwizyty sortowane osobno według swojego środka. Symulacja: zwierzęta zostają
w środku zagrody (pół kafelka od krawędzi), a droga ludzi i wojska omija kafelki zagród (bit `PENS`, koszt ×4), chyba że celem
jest kafelek zagrody (ubój, budowa); `REPLAY_VERSION` 6.

W wersji 0.69: **Czat w grze sieciowej** (tylko interfejs, symulacja i protokół bez zmian). Okno czatu ma historię
ostatnich 50 wiadomości partii (godzina gry, kolor gracza, `[sojusz]`, komunikaty „Gra:”), przewiniętą na dół; dymki nad mapą
znikają po 30 s. Licznik nowych wiadomości na przycisku „Czat” i na stałej ikonie 💬 (telefon, tylko gra sieciowa, nad dolnym
panelem przy prawej krawędzi). Gotowe zwroty (Alt+1…6 na komputerze). Pole ustawiane nad klawiaturą ekranową
(`visualViewport`). Bez połączenia (łącze zamknięte, ponowne łączenie, brak migawek > 6 s poza pauzą) wiadomość nie znika:
lokalny wpis „(nie wysłano — brak połączenia)”, tekst zostaje w polu. Z `?test` w adresie `rts.chatTest(…)` i `rts.netDrop()`
do zrzutów ekranu (działają tylko u siebie).

W wersji 0.68: **Balans w liczbach.** `REPLAY_VERSION` 5 (powtórki 0.64–0.67 dają jasny komunikat), format zapisu bez zmian.
- **Turniej frakcji** (`npm run turniej`, `tools/turniej.ts`): komputer trudny kontra komputer trudny, 1 na 1, każda para
  frakcji na kilku ziarnach i z zamianą stron (ta sama mapa, frakcje zamienione miejscami), Kontynent 256, limit 75 min
  (potem punkty: wojsko, gospodarka, budowle, badania). `graj <nazwa> [ziarna] [min] [mapa] [typ] [część i/n] [pary]`
  zapisuje każdą partię od razu do `/tmp/r68/turniej-<nazwa>.jsonl` (wznowienie pomija rozegrane, dwa procesy: części 0/2
  i 1/2), `raport <nazwa>[,…]` daje macierz % zwycięstw, ogólny % frakcji, czasy, macierz skorygowaną (przy 1:1 na ziarnie
  rozstrzyga tempo zwycięstw), punkty w 30. minucie, epoki, zabite/stracone i najczęściej szkolone jednostki.
- **Znalezisko: partie rozstrzygała strona mapy, nie frakcja** (strona 0 wygrywała 69%, na trzech z czterech ziaren 29–30
  z 30 partii). Przyczyny: (1) nierówne miejsca startu — osada na skrawku lądu bez lasu (Kontynent 256: 370 pól lądu i 0 drzew
  w promieniu 25 wobec 1089 i 347 u rywala); (2) komputer słał kolejnych chłopów do złoża przy bestiach albo Nawii (do 250
  zabitych w 25 minut); (3) pochody z Nawii zawsze na najbliższy gród.
- **Miejsca startu** (`ringSpawns`, mapy od 192): zasobność okolicy (ląd połączony z osadą, drewno, kamień, złoto, żelazo,
  żywność w promieniu 22, bez Nawii); przy ubogim miejscu na okręgu cztery zastępcze, a osada poniżej 5 z 7,5 punktu
  przenosi się w zasobniejsze miejsce (ten sam ląd, odstęp od innych ≥ 75% dotychczasowego, najpierw podobna odległość
  od Nawii). Mapy 128 bez zmian.
- **Komputer omija niebezpieczne miejsca** (`SkirmishAI.lost/unsafe`): gdzie neutralni zabili mu chłopa, przez 5 minut
  nie wysyła tam chłopów (promień 10, także droga do złoża i szukanie następnego złoża po wyczerpaniu).
- **Pochody z Nawii** na zmianę między rodami nie dalszymi niż 1,5 × najbliższy (najmniej dotąd nękany pierwszy).
- **Frakcje: liczby bez zmian.** Przed poprawkami wszystkie frakcje mieściły się w 45–55% (248 partii), ale tylko dlatego,
  że rozstrzygała strona mapy. Po wyrównaniu startów (120 partii, 4 ziarna) wyszły różnice: Azjaci 75%, Królestwo Natury 65%,
  Arabowie 48%, Krasnoludy 43%, Europejczycy i Wikingowie po 35%. Próby (Azjaci +15% zamiast +20%, Natura leczenie ×0,5,
  Wikingowie drewno +15%) zmieniały wyniki w granicach szumu (−3, 0, +5 punktów procentowych na 80 partii), więc je cofnięto;
  do zrobienia w 0.69 z większym turniejem (więcej ziaren, sprawiedliwsze starty na wszystkich mapach).
- **Latopis na telefonie**: stuknięcie stronicy otwiera ją na pełnym ekranie (`src/client/powieksz.ts`): szczypanie do 6×,
  przesuwanie, dwa stuknięcia przybliżają 2,5×, zamyka ✕, stuknięcie, Escape i „Wstecz”.
- Testy: prawdziwe zapisy i powtórki 0.67.0 w `test/stare`; testy szyku, łańcucha warowni, żup, Biblioteki komputera
  i rozejmów w sesjach nie zależą już od tego, gdzie wypadła osada.

W wersji 0.67: **Pamiątki po partii.** Bez zmian symulacji i balansu (`REPLAY_VERSION` i format zapisu bez zmian).
- **Latopis** (`src/sim/latopis.ts`, czysty tekst, test `npm run test:latopis`): z kroniki 6–9 najważniejszych zdarzeń
  (zwycięstwo, upadek grodu, śmierć króla, wielkie bitwy, polegli bohaterowie, epoki; limity na rodzaj, własne wyżej),
  zdania z rodzajem gramatycznym imion (imiona tylko w mianowniku), godni pamięci (bohaterowie i weterani, † poległych)
  i **pieśń gęślarza**: 4–8 wersów z dwuwierszy rymowanych na stałych słowach, wybór stały dla ziarna, liczby słowami.
- **Stronica** (`pamiatki.ts`): pion 1080×1350 i poziom 1200×630, ramka, rubryki dni, inicjał iluminowany, rycina
  z medalionami (kadry z miejscem zdarzenia przed kadrem zwycięstwa), pieśń, stopka. „Udostępnij”: Web Share z plikiem
  PNG, inaczej pobranie (zamknięcie arkusza nic nie pobiera).
- **Rycina** (`rycina.ts`): pergamin, kreskowane morze, brzeg, lasy i góry znakami, granice wpływów, grody, ruiny, bitwy,
  trasa wypraw, kurhany, nazwy krain (wielkie mapy). Latopis wieczoru: tylko poznane ziemie, w powiększonym wycinku.
- **Kadry wielkich chwil** (`chwile.ts`): po wpisie kroniki (upadek grodu, król, bitwa w kadrze, epoka, zwycięstwo,
  koniec wieczoru) zrzut środka widoku 400×300, ≤8 na partię, ≥45 s odstępu, wielka bitwa zastępuje zwykłą sprzed chwili.
  Teren (WebGL) idzie przez `TerrainGL.grab`: blit do małego bufora i odczyt do PBO z płotem, odbierany klatkę–dwie
  później, więc klatka nie czeka na kartę; warstwa 2D jednym `drawImage`. Pomiar (Chrome + SwiftShader, czyli bez GPU):
  dawny zrzut `drawImage` z płótna WebGL podwajał klatkę (880 ms zamiast 420), nowy kosztuje 8–15 ms w klatce,
  a klatka z kadrem jest jak inne (256: 440 → 530 ms med., 512: 497 → 491). Trasa wypraw: co 20 s środek własnego wojska
  daleko od grodu. Kadry i trasa trwającej gry w IndexedDB (magazyn `kadry`, ≤4 gry, ≤30 dni).
- **Album partii** (baza `korona-zapisy` v3, magazyn `album`): ≤24 partie i ≤8 MB obrazków (najstarsze wypadają);
  Menu → Album, Kronika → Album, okno końca gry. Latopis wieczoru: Korona w sesjach (przycisk w podsumowaniu wieczoru),
  Wielka Wojna lokalnie i przez sieć (koniec wieczoru z kroniki serwera). Powtórki i widz: bez albumu.

W wersji 0.66: **Powrót i zapisy.**
- **Migracje zapisów zamiast odrzucania** (`src/sim/migrate.ts`): zapis ma rewizję układu (`rev`, teraz 5) i wersję gry (`gv`);
  stary zapis przechodzi łańcuch kroków 1→2 (0.6: pola bohaterów) → 3 (0.62: księgi, Stal kuta) → 4 (0.63: sól, trofea) → 5 (0.66).
  Kroki są idempotentne, więc zapis bez `rev` (sprzed 0.66) bezpiecznie przechodzi wszystkie. Pole `v` bez zmian (1/2/3):
  gra 0.65 i starszy serwer meczowy dalej czytają zapisy z 0.66. Zapis z **nowszej** gry i powtórka z **inną symulacją**
  (inny `REPLAY_VERSION`) dają okno z jasnym komunikatem i wersją (powtórki od 0.66 pamiętają wersję gry, `ver`), zamiast
  cichego odrzucenia; poczekalnia gry sieciowej oddaje ten sam tekst. Symulacja i `REPLAY_VERSION` (4) bez zmian.
- **Prawdziwe stare zapisy w testach:** `test/stare` (zapisy z 0.5.0, 0.55, 0.60, 0.63.1, 0.64.0, 0.65.0: podbój z komputerem,
  najazd, obrona, Wielka Wojna 512, gra dwojga, Korona w sesjach v3; powtórki v1, v3, v4), zrobione z historycznych commitów
  narzędziem `tools/stare-zapisy` (`git worktree`). `npm run test:zapisy` (także w `npm test`): każdy zapis migruje się,
  wczytuje, gra liczy się dalej 2 minuty bez błędów; powtórki v4 z 0.64.0 i 0.65.0 odtwarzają się identycznie.
- **Zapisy w przeglądarce:** trzy **rotacyjne autozapisy** (nowe miejsce co ok. 10 minut gry albo dla innej gry, każdy z opisem:
  epoka, ludność, wojsko; dawny jedyny autozapis staje się pierwszym z trzech). **„Kontynuuj”** na górze menu wczytuje najnowszy
  zapis albo autozapis jednym kliknięciem (dwie linie jak „Kontynuuj grę sieciową”). Po pierwszym zapisie gra prosi o **trwałe
  miejsce** (`navigator.storage.persist()`), a w Zapisach widać zajęte miejsce i czy zapisy są bezpieczne. Baza IndexedDB v2:
  osobny magazyn opisów (lista bez czytania całych zapisów) i **Poczet bohaterów** przeniesiony z localStorage (ok. 5 MB na
  stronę, 40 kart z portretami potrafiło go zapełnić; portrety teraz w WebP).
- **„Wróciliśmy!” / „Co nowego”:** przy pierwszym uruchomieniu nowej wersji okno z najważniejszymi nowościami od ostatnio
  widzianej (najwyżej 6 punktów); nowy gracz go nie widzi. Treści w `src/client/nowosci.ts` (nowa wersja = wpis na górze listy).
- **Strona przerwy i aplikacja na telefonie:** service worker bierze stronę z sieci z pominięciem pamięci HTTP (`no-cache`;
  Pages trzyma HTML 10 minut) i nigdy nie zapisuje strony przerwy (znacznik `korona-przerwa`) jako kopii gry na czas bez sieci.
  Strona przerwy co 3 minuty i po powrocie do karty sprawdza (HEAD, potem pierwsze 8 KB), czy pod adresem jest już gra, i sama
  się przeładowuje. Test: `python3 tools/przerwa-pwa-test.py` (serwer jak Pages; SW 0.65 → przerwa → 0.66: 25 sprawdzeń).
  Najpewniej: wypchnąć 0.66 jeszcze przy `PRZERWA: '1'`, a w dniu powrotu tylko przełączyć na `'0'`.

W wersji 0.65: **Korona w sesjach, część 2.**
- **Zjednoczenie ludów w Koronie nie kończy sezonu** (serwer i sesje, wspólna zasada w `korona-rules.ts`): ród, który
  utrzyma poparcie większości ludów i przewagę ziem przez 4 minuty, dostaje wpis w kronice i **150 chwały** dla każdego
  członka, który w sezonie grał (choć jeden okres chwały). Każdy ród **raz w sezonie** (`unified` w zapisie), inne rody mogą
  zjednoczyć ludy po nim. Korona bez zmian (45% ziem przez 60 min w sesjach, zasady serwera jak dotąd). Zwykłe gry: zjednoczenie
  wygrywa jak dawniej.
- **Wspólne rządy rodu:** w poczekalni **Dołącz do rodu** obok **Obejmij** (nowy sezon: do rodu innego gracza; kolejne
  wieczory: do rodu, z którego ktoś jest w pokoju). Do 4 władców w rodzie: ta sama drużyna, wspólne wojsko, budowle i skarbiec.
  Skarbiec, dyplomację, wiarę i doktrynę prowadzi starszy rodu (najdawniejszy członek w grze); starszy, który nie jest
  założycielem, daje daninę i handluje z limitem na godzinę gry (jak na serwerze). Każdy wraca na swój ród po imieniu, namiestnik
  przejmuje ród dopiero, gdy nie ma w grze nikogo z jego ludzi. **Chwała** osobno: każdy władca za własne rozkazy (co 5 min:
  1 + ziemie rodu + bitwy); premie za miejsce i za zjednoczenie dostaje każdy grający członek; okno Korony i poczekalnia pokazują
  wszystkich władców i chwałę rodu (sumę).
- **Wejście w trakcie wieczoru:** kto dołączy kodem do trwającego wieczoru, najpierw ogląda grę, a okno Korony otwiera się samo
  z wyborem: **Obejmij** ród komputera (stan rodu bez zmian, 10 min rozejmu, zapas w ruinie) albo **Dołącz do rodu** kolegi,
  który jest w grze. Nowy władca dostaje list **„Witaj w rodzie”** (stan rodu, rozejm, kto rządzi, chwała, powrót po imieniu).
- Drobne: „ziarno” zamiast „seed” w menu i poczekalni. Format zapisu bez zmian (v3; stare zapisy mają jednego członka na ród).
- **Testy:** `test:sesje` 88 sprawdzeń (nowe 16–18: zjednoczenie daje chwałę i nie kończy sezonu, raz na ród; dwoje ludzi
  w jednym rodzie po zapisie i powrocie, starszy i limit daniny; wejście w trakcie wieczoru, objęcie rodu komputera bez utraty
  stanu, dołączenie do rodu; w świecie 512/6 zjednoczenie w 69. minucie nie kończy już gry); `test:korona` (pamięć i PostgreSQL)
  z chwałą zjednoczyciela na serwerze; zapis v3 z 0.64 wczytuje się z wspólnymi rządami. Ślad A serwera Korony
  (`9eaa2dbe84fa69ac` na symulacji 0.64) bez zmian: w tym przebiegu zjednoczenie nie zachodzi.

W wersji 0.64: **Korona w sesjach (bez serwera).**
- **Pełne zasady Korony w grze przez sieć**, liczone w przeglądarce gospodarza (połączenie bezpośrednie) albo na serwerze meczowym:
  w poczekalni trzecia karta trybu **Korona w sesjach** i wybór liczby rodów (4 / 6 / 8, mapa 512, kontynent).
  Ludzie dostają rody po kolei, resztę prowadzi komputer (pełny komputer z badaniami epok).
- **Korona** dla jednego rodu za 45% ziem trzymane łącznie przez **60 min gry** (ziemia zmienia pana po 5 min przewagi);
  **sezon 16 h gry** (6–7 wieczorów), potem wygrywa ród z największą liczbą ziem. Zjednoczenie ludów w sesjach nie kończy sezonu
  (w świecie samych rodów komputera kończyło go w ok. 70. minucie). Tempo rozwoju ×5 epoki, ×2 badania od Księstwa,
  księgi i sól ×0,09 (namiestnik w epoce Korona po ok. 9,6 h gry, aktywny gracz w 3.–4. wieczorze).
- **Wieczory:** „Zakończ wieczór” (tylko gospodarz, z potwierdzeniem) zapisuje grę u wszystkich (miejsca `kor-<ziarno>`
  i `kor-<ziarno>-auto`, zapis v3 z polem `korona`) i pokazuje podsumowanie wieczoru. Następnym razem **dowolny** gracz:
  Menu → Przez sieć → **Kontynuuj Koronę** (także z listy zapisów i z pliku `.korona`). Zapis z niedomkniętym wieczorem
  sprzed ponad 2 h domyka się sam. Gdy ktoś ma nowszy zapis tego sezonu albo inną wersję gry, poczekalnia ostrzega.
- **Rody:** członek wraca na swój ród po imieniu; nowy gracz w poczekalni klika **Obejmij** przy wolnym rodzie
  (10 min rozejmu, zapas w ruinie; oblegany ród tylko 3 min). Kto opuści 2 wieczory z rzędu i grał < 15 min, traci ród.
  Jedna osoba = jeden ród (wspólne rządy od 0.65).
- **Nieobecni:** namiestnik (z badaniami epok), tarcza po 10 min nieobecności i 15 min spokoju, odrodzenie pokonanego
  rodu po 10 min (ród komputera po 20), **list od namiestnika** z linią na każdy opuszczony wieczór.
- **Chwała** jak na serwerze (co 5 min z rozkazem: 1 + ziemie + bitwy), najwyżej 36 okresów **na wieczór**, premie za miejsce
  300/150/75; okno **Korona** w grze: wieczór i czas sezonu, rody, postęp korony, wieści wieczoru, chwała, **kronika wieczorów**.
- **Wspólne zasady** serwera i sesji w `src/sim/korona-rules.ts` (serwer Korony bez zmiany zachowania: ślad przed i po identyczny).
- **Poprawka wydajności (wszędzie):** chłopi szukali drogi do niedostępnego złota i żelaza co 0,3 s (62% czasu symulacji
  świata 512 od 15.–20. minuty). Teraz po dwóch próbach bez drogi pomijają złoże (pamięć drużyny 10 min, także dla komputera
  i namiestnika) i szukają innego; pojedyncze wyszukiwanie nie przekracza reszty budżetu kroku. `REPLAY_VERSION` 4.
- **Wydajność** (`npm run sesje:perf -- 512 <rody> <min>`, node 22, wszystkie rody pod komputerem z odrodzeniami, migawki 15 Hz;
  ms na krok symulacji, okno 10 min gry):

  | Świat | 20. min | 30. min | 40.–60. min | p99 (najgorsze okno) | zapis |
  |---|---|---|---|---|---|
  | 512 / 6, przed poprawką | 1,46 | 5,29 (A* 5,2 tys. węzłów/krok) | — | 18,5 | 0,53 MB |
  | **512 / 6, 0.64** | 1,34 | **2,25** | 2,7–3,0 | **19,7** | 0,58 MB |
  | 512 / 4, przed (pomiar projektanta) | 13,98 | — | — | 30 | — |
  | 512 / 4, 0.64 | 1,29 | 6,08 | — | 23,9 | 0,46 MB |
  | 512 / 8, przed (pomiar projektanta) | 12,2–15,1 | 22,95 | — | 39–65 (najdłuższy krok 300 ms) | 0,66 MB |
  | 512 / 8, 0.64 | 3,11 | 6,36 | — | 30,7 (najdłuższy krok 54 ms) | 0,71 MB |

  Migawki dla wszystkich rodów dokładają 0,5–1,9 ms na krok. Przy 4 i 8 rodach od 30. min zostaje koszt marszów wojska komputera
  (A* 6–7 tys. węzłów/krok) — 8 rodów nadal tylko z dopiskiem „gospodarz na komputerze”.
- Testy: `npm run test:sesje` (nowy sezon, powrót i list, chwała, wieczory, kontynuacja u innego gospodarza, odrodzenie,
  wygasanie, korona i koniec sezonu, determinizm, zgodność zapisów, świat żyje 2 h, wydajność).

W wersji 0.63: **przebudowa drzewa badań (część 2): sól i żupy, trofea, trebusz i reszta drzewa.**
- **Sól**, drugi rzadki surowiec (nie ma jej na targu):
  - **żupy solne**: każdy gracz ma bliską żupę między grodem a środkiem mapy (1 sól na minutę), dalej leżą bogate żupy (2 na minutę);
  - żupę zajmuje oddział (dwie jednostki o wadze 3, w tym wojownik): niczyją w 1,5 min, cudzą w 2,5 min;
  - inne źródła: kogi do faktorii kupców, sojusz z kupcami, jaskinie, wyprawy; Szlak solny (Targ) daje +25%.
- **Nowe koszty epok:** Królestwo 40 ksiąg i 5 soli; Korona 32 księgi, 55 soli i 2 z 5 kluczy Uniwersytetu
  (Metalurgia, Mechanika, Destylacja, Astronomia, Statut koronny).
- **Trofea** (Mapy stepowe, Kamień Olbrzymów, Smocza łuska, Kostur Welesa) odblokowują 4 badania zwieńczające Korony.
  Każde zdobędziesz na trzy sposoby: wyprawą bohatera (nowy cel: Wrota Nawii), na mapie (ruiny, jaskinia, krypta, ludy)
  albo **Wyprawą uczonych** z Uniwersytetu (500 złota, 8 ksiąg, 8 soli, 10 min).
- **52 nowe badania** (razem 157; gracz z jedną frakcją i wiarą widzi 129), m.in. Sejm walny, Insygnia, Młyn wodny,
  Mennica albo Kantor, Bastei albo Kasztelanie, Katedra, Grom, Ogień grecki, Kompas, Kartografia, Drukarnia.
- **Trebusz** (Warsztat, Królestwo, badanie Przeciwwaga): strzela z 13 kafelków, tylko w mury i budynki; własny model.
- **Modele:** Biblioteka, Uniwersytet (wieża z kopułą, 2× wytrzymałości), żupa i bogata żupa.
- **Tempo** (komputer kontra komputer, mapa 256):

  | Pomiar | Wynik |
  |---|---|
  | średni, pokój 50 min | Królestwo 29–35 min (mediana 33,4), własna żupa w 8.–9. min |
  | średni, Wyspy | Królestwo ok. 33–34 min |
  | trudny, pokój 90 min | Korona 61–74 min (średnio 65,4); czekanie na księgi przed Koroną średnio 5,7 min (0.62: 9) |
  | trudny, tempo mapy 1024 | Korona ok. 100–120 min |
  | namiestnik w trybie Korona | Korona po ok. 4 h czasu świata |
- **Komputer:** zajmuje i odbija żupy, sięga po bogate, bada najpierw listę Królestwa, zdobywa trofea, buduje trebusze.
- **Interfejs:**
  - żeton „księgi · sól” na pasku (bryła soli), okienko z żupami i przyciskiem „Pokaż”;
  - trzecia zakładka okna Rozwój, **„Wiedza”**: księgi, sól i żupy, trofea z drogami, Wyprawa uczonych, źródła z mapy;
  - filtry kategorii drzewa (Gospodarka, Wojsko, Umocnienia, Wiara i magia, Nauka, Zwieńczenia), pamiętane;
  - Targ „Badania ▸”, Wieża „Runy ▸” z kartą run, do trzech stron badań w budynku;
  - żupy na minimapie (białe romby), wiersze soli, kluczy i trofeów w wymaganiach (stuknięcie prowadzi do celu).

W wersji 0.62: **przebudowa drzewa badań (część 1): Biblioteka, Księgi i trudniejsze późne epoki.**
- **Biblioteka** (od Grodu, jedna na gracza; 1500 zdrowia, mało palna, odbudowa za pół ceny):
  - sama pisze księgę co 90 s;
  - skrybowie przyspieszają to pisanie. Skrybą może być chłop, kapłan albo mnich (kapłan i mnich liczą się za półtora). Są 2 miejsca, a Uniwersytet dodaje 2;
  - po ukończeniu wchodzi od razu dwóch skrybów;
  - w Bibliotece są przyciski „Skryba +” i „Wypuść” (po jednym).
- **Uniwersytet** (badanie w Bibliotece w Królestwie, 25 ksiąg) daje klucze do późnych badań: Metalurgię i Mechanikę.
- **Księgi**, nowy rzadki surowiec. Żeton jest na pasku obok ludności, a jego okienko pokazuje, skąd brać księgi. Poza Biblioteką dają je ruiny, wyprawy, krypty i nekropolia, klasztor, miejsca mocy i kursy kogi.
- **Nowe wymagania epok:**
  - Księstwo: Biblioteka, badania i 5 ksiąg;
  - Królestwo: 16 badań (w tym 5 z Księstwa) i 40 ksiąg;
  - Korona: Uniwersytet, ludność 80 i 85 ksiąg.

  Okno Rozwój ma licznik czasu do celu, np. „brakuje 36 ksiąg, ok. 19 min”.
- **35 nowych badań:**
  - stopnie kuźni do IV;
  - wymagania krzyżowe (badanie potrzebuje klucza z Biblioteki albo Uniwersytetu albo liczby budynków);
  - dwa wybory albo–albo: Zaciąg albo Pospolite ruszenie, Pawęże albo Długi łuk.
- **Tempo** (pomiar w grach komputer kontra komputer, mapa 256):
  - średni komputer: Księstwo ok. 12–15 min, Królestwo ok. 30–36 min;
  - trudny: Korona ok. 59–62 min;
  - na mapie 1024 rozwój jest wolniejszy (Korona ok. 85 min), a na 2048 jak w trybie Korona;
  - w trybie Korona ród wchodzi w ostatnią epokę po ok. 4,4 h czasu świata.
- **Komputer:**
  - dostał planistę epok: stawia Bibliotekę, obsadza skrybów i odkłada księgi;
  - namiestnik w Koronie już nie utyka w Królestwie;
  - wybory albo–albo dobiera do składu armii.
- **Interfejs:**
  - przyciski badań w budynkach mają stałą kolejność i strony („Dalej 1/2”);
  - podpowiedź pokazuje „Czego brakuje” i ma przycisk „Drzewo ↗”;
  - drzewo ma filtr „Dostępne teraz + następna epoka” i strzałki wymagań krzyżowych;
  - kolejne stopnie badań mają cyfry rzymskie;
  - na telefonie Rozwój jest zaraz po Menu.

W wersji 0.61: **drzewa, Poczet bohaterów i imienni weterani.**
- **Graficzne drzewo badań** w oknie Rozwój (H):
  - kolumny epok, wiersze budynków, strzałki łańcuchów;
  - stany: zbadane, dostępne, trwa (z paskiem), zablokowane, brak budynku;
  - filtr „tylko moje budynki”;
  - panel szczegółów z przyciskami „Badaj” i „Pokaż budynek”.

  Na telefonie przewija się w bok, a kolumna budynków zostaje na miejscu.
- **Drzewo rozwoju:** oś pięciu epok z wymaganiami, ścieżki jako paski poziomów, karty doktryn.
- **Poczet bohaterów:** karta jak do gry dla bohatera i weterana. Zawiera:
  - imię i przydomek z czynów;
  - portret w dużej rozdzielczości w barwie drużyny, na tle krainy i pory roku;
  - statystyki, czary (czwarty oznaczony gwiazdką), rynsztunek, czyny;
  - do trzech pieczęci osiągnięć.

  Ramka zależy od czynów: lniana, srebrna, złota albo legendarna (z połyskiem), a po śmierci żałobna z kirem. Kartę można udostępnić jako obrazek. Poległy bohater sam trafia do Pocztu (Kronika → Poczet).
- **Imienni weterani:** żołnierz z awansem na Elitę dostaje imię i przydomek, np. „Wit Siwobrody”. Imiona liczą się z ziarna mapy, więc w grze sieciowej każdy widzi te same.
- **Kurhany:** poległy weteran albo bohater dostaje kurhan na polu bitwy, a kronika to zapisuje. Nocą, a jesienią już o zmierzchu, nad kurhanem unosi się błędny ognik.

W wersji 0.60: **poprawki po jedenastej rundzie (balans badań i interfejs).**
- **Bitwa:** jednostki elitarne są odblokowane od razu, ale bez darmowych zbroi. Wcześniej +3 pancerza odwracało pojedynki, np. łucznik przegrywał z miecznikiem.
- **Rycerze po kolczugach:** Europejczycy znów szkolą rycerzy w Księstwie (w pomiarach 6 zamiast 31 na grę). Zbroje płytowe wracają do Królestwa.
- **Komputer oszczędza na epokę:** przed Księstwem bada tylko najtańsze ulepszenia i nie bada, gdy odkłada na epokę albo budynek. Desant bada tylko przy wyprawach morskich. Namiestnik bada wyłącznie tanią gospodarkę.
- **Progi epok:** Królestwo wymaga 8 badań, Korona 14 (pula urosła z 19 do 42). Piła tartaczna daje +10%, Nawadnianie +15%.
- **Akademia tańsza i skuteczniejsza:** Nauka o połowę skraca awanse (pierwszy po jednym zabitym), Hartowanie ciała daje +10% zdrowia na stopień, Bohaterstwo +1 ataku od pierwszego awansu. Feudalizm kosztuje 100 żywności i 50 złota.
- **Anulowanie** zwraca tyle, ile zapłacono. Statek w opisie pokazuje pojemność razem z desantem.
- **Interfejs:**
  - zablokowane przyciski mają kłódkę, a brakujący surowiec jest w podpowiedzi na czerwono;
  - podpowiedź pokazuje cały łańcuch badań;
  - w wieżach „Przerwij” nie zasłania już Załogi, a „Wycieczka” ma ikonę;
  - nowe ikony: piła, kilof, kłos, podkowa, kowadło, korona, cyrkiel, księga, koło, kolczuga, kopia, a drugi stopień łańcucha jest złoty;
  - krótsze etykiety (Siodło, Ogień, Akademia);
  - drzewo badań grupuje łańcuchy, wieże pokazuje raz i mówi, gdy brakuje budynku.
- **Akademia ma własny model:** jasny gmach z łupkowym dachem, wieżą zegarową i areną.

W wersji 0.59: **ulepszenia w budynkach, jak w Tzarze.** Według instrukcji Tzara prawie każdy budynek miał tam swoje tanie ulepszenia w krótkich łańcuchach, na przykład Piłę w tartaku, Płodozmian na farmie, Feudalizm w zamku albo zbroję łuskową, potem kolczugę i płyty w kuźni. Część z nich odblokowywała jednostki: płyty rycerzy, długi łuk łuczników. Korona idzie teraz tą drogą:
- **Magazyn:** Lepsze narzędzia, Taczki, Piła → Piła tartaczna, Kamieniarstwo, Płukanie złota, Dymarki → Kołowrót górniczy;
- **Farma:** Płodozmian → Nawadnianie;
- **Zamek:** Feudalizm (chłopi o 25% tańsi), Architektura (budowa o 20% szybsza) → Murarstwo;
- **Kuźnia:** Zbroja łuskowa → Kolczugi → Zbroje płytowe (razem +3 pancerza, jak dotąd; od 0.60 płyty od Królestwa, rycerze po kolczugach);
- **Koszary:** Musztra (szkolenie o 25% szybsze);
- **Stajnia:** Sztuka jazdy konnej → Hodowla koni (jazda o 20% tańsza);
- **Warsztat:** Inżynieria (machiny +25% obrażeń) → Okute tarany;
- **Przystań:** Sieci (więcej ryb), Taktyka desantu (+4 miejsca na statku);
- **Baszta, warownia i forteca:** Machikuły (+2 ataku) → Strzelnice (+1 strzała);
- **nowy budynek, Akademia wojenna** (od Księstwa, jak Gildia Wojowników w Tzarze): Nauka (awanse o 40% szybsze), Hartowanie ciała (zdrowie za stopnie), Bohaterstwo (elita i bohaterowie +2 ataku).

Jednostki elitarne wymagają badań: rycerz zbroi płytowej, konny łucznik sztuki jazdy konnej, a katapulta inżynierii. Przycisk podpowiada, czego brakuje i gdzie to zbadać. Komputer bada tanie ulepszenia gospodarcze wcześnie, potem odblokowania jednostek, a na trudnym stawia Akademię. Zasady Korony się nie zmieniają.

W wersji 0.58: **poprawki po dziesiątej rundzie testów (rozgrywka, grafika i dźwięk, interfejs) i nowy wygląd.**

**Interfejs:**
- okna mają podwójną mosiężną ramkę z ozdobnymi narożnikami i rozdzielnikiem pod tytułem;
- przyciski główne wyglądają jak tłoczony mosiądz, a pozostałe są fazowane;
- menu to ekran tytułowy z koroną (bez prześwitującego paska gry), a ekran ładowania ma koronę i pasek w mosiężnej oprawie;
- surowce mają własne ikony: kłos, kłoda, kamień, moneta, sztaba (wcześniej kolorowe kwadraciki, a żywność i złoto były prawie tego samego koloru);
- karty wyboru mają listwę i poświatę, listwy paska słoje drewna, a pasek zdrowia segmenty;
- na telefonie: komórki rozkazów 50×44 px, przyciski co najmniej 44 px, górny pasek w dwóch wierszach (wskaźniki świata przewijane w poziomie);
- czcionki (Cinzel, Alegreya Sans, licencja OFL) są wbudowane w grę: wygląda tak samo bez internetu.

**Surowce na mapie:**
- dęby i brzozy zamiast drugiej choinki, więc las jest mieszany;
- złoto ma błyszczące żyły i bryłki, żelazo rdzawe żyły, a kamień to jasnoszare głazy;
- złoża maleją przy wydobyciu (trzy stopnie).

**Rozgrywka:**
- przycisk „Salwa” był zasłaniany przez „Atak” i „Stój”; teraz trafia na pierwsze wolne pole, a komputer też go używa;
- salwa obejmuje tylko łuczników, kuszników i konnych łuczników;
- „Napraw” w zamku i w forcie trafia na pierwsze naprawdę wolne pole;
- doktryna piesza była oczywistym wyborem: +1 pancerza daje teraz tylko w szyku zwartym albo czworoboku (mur tarcz), a mur tarcz obejmuje tylko piechotę walczącą wręcz;
- targ: sprzedaż obniża cenę dokładnie odwrotnie niż kupno, więc żadna seria sprzedaży i odkupów nie daje zysku;
- w Koronie doktrynę rodu przerywa tylko starszy.

**Grafika i dźwięk:**
- maska domów obejmuje cały dach (wcześniej pasy zostawały niebieskie u każdej drużyny);
- chłopi od Księstwa w ochrowych strojach i słomkowych kapeluszach (wcześniej tunika w kolorze drużyny 0);
- pełna liberia tylko dla mieczników i jazdy; włócznicy i łucznicy w jasnej przeszywanicy z hełmem i płaszczem w barwach drużyny;
- gród jest mniejszy od zamku, a zamek od siedziby; odcień kamienia frakcji rozjaśnia zamiast brudzić;
- dodatki frakcji nie kolidują: minaret i drzewo zastępują wieżyczkę w swoim narożu, skała krasnoludów nie przebija muru, tarcze wikingów wiszą na częstokole, a turkus Arabii nie myli się z barwą drużyny;
- „Oblężenie” brzmi mocniej na telefonie: rogi oktawę wyżej i jaśniejsze, krótsze kotły z trzaskiem skóry. Włącza się tylko przy wrogim wojsku albo machinach pod budynkami (wilk czy pożar to jeszcze nie szturm) i gaśnie po około 20 s;
- przejście do „Grozy” idzie przez krótkie przyciszenie, bitwa kasuje zapowiedź zagrożenia, a „Osada” jest głośniejsza.

W wersji 0.57: **wojsko według epok.** Od Księstwa żołnierze noszą barwy drużyny (stała armia w liberii): tunika albo zbroja w kolorze gracza, a do tego mocniejsze hełmy z czubem drużyny (kasa → kabuto, liść → wilczy łeb) i duża tarcza zamiast okrągłej. Chłopi chodzą w farbowanych strojach. Dotyczy chłopów, mieczników, włóczników, łuczników, kuszników i jazdy we wszystkich sześciu frakcjach (36 wariantów). Warianty frakcji ładują się tylko wtedy, gdy frakcja jest w grze, a w grze sieciowej epokę każdej drużyny przysyła serwer. Arkusze barw sprite'ów zapisują się w WebP z jakością 85 zamiast 92 (różnicy w grze nie widać), więc gra po dodaniu wariantów urosła tylko o około 11%.

W wersji 0.56.1: **równy rytm „Oblężenia”.** Motyw gra stały marszowy wzór zamiast losowych ozdobników:
- kotły w dwutaktowej frazie (takt A: BUM . . BUM BUM . BUM ., takt B narasta), co cztery takty przejście na tomach;
- grzechotka równo na słabych częściach taktu, smyczki w stałym ostinato;
- rogi grają frazę z dźwięków akordu, bez przypadkowych przesunięć;
- warstwa wielkiej bitwy wzmacnia mocne części taktu, zamiast dokładać uderzenia między nimi;
- „Bitwa” ma mniej losowych ozdobników.

Muzykę można też wyrenderować bez gry (`audio.renderTheme`), czysto i równo w takcie: tak powstają próbki do odsłuchu.

W wersji 0.56: **doktryny z mechaniką, podgląd „przed i po” i budynki na modelach KayKit.**

**Doktryny z mechaniką** (oprócz premii z liczbami):
- rycerska: jazda w klinie uderza z +35% zamiast +20% i nie dostaje dodatkowych obrażeń;
- piesza: mur tarcz, czyli szyk zwarty bez spowolnienia, strzały od przodu słabsze o 3, a czworobok zwalnia marsz tylko o 20%;
- strzelecka: rozkaz „Salwa” w panelu oddziału. Zaznaczeni strzelcy strzelają od razu i przez 6 s mają +30% ataku; odnowienie 45 s.

**Podgląd „przed i po”.** Podpowiedź badania i karta doktryny pokazują, jak zmienią się twoje jednostki, np. „Miecznik: atak 9→10; Rycerz: zdrowie 220→242”. Najpierw te, które masz w wojsku, potem te, które możesz szkolić; działa też w grze sieciowej.

**Muzyka wydarzeń:**
- nowy motyw „Oblężenie”, najmocniejszy w grze: szybkie kotły co ósemkę, rogi wojenne (nowy instrument) i ostra skala harmoniczna. Włącza się, gdy wróg niszczy budynki twojej osady (szturm, machiny, pożar po ataku) i trzyma, póki szturm trwa;
- zapowiedzi zagrożenia („pochód umarłych”, „idzie na twoją osadę”, najazd ludów, bunt, smok leci na osadę) od razu włączają motyw „Groza”, zanim dojdzie do walki;
- przy wielkiej bitwie albo ciężkim szturmie do motywu dochodzą rogi na początku taktu i druga warstwa kotłów.

**Budynki na modelach KayKit.** Zamek i dom to oryginalne, szczegółowe modele KayKit we wszystkich epokach, upiększane w kolejnych fazach:
- zamek: w Osadzie i Grodzie sam zamek, od Księstwa mur z wieżyczkami i chorągwie, w Królestwie i Koronie złote zwieńczenia, wielkie chorągwie, korona nad bramą i pochodnie;
- frakcję widać po odcieniu kamienia i dodatkach: brama torii z latarniami, minaret z palmą, pradawne drzewo z żywopłotem, skała z wejściem do kopalni, częstokół ze smoczymi słupami, studnia u Europejczyków;
- dach ma barwę drużyny (z maski), więc każdy z 8 kolorów ma własny zamek i dom, a nie tylko 4 warianty;
- dom: od Grodu płotek i drewutnia, od Królestwa ogródek z kwiatami, latarnia, ławka i chorągiewka.

W wersji 0.55: **poprawki po dziewiątej rundzie testów (krytyk: balans, siatka rozkazów, grafika).**

**Błędy:**
- świątynia: czwarty patron (Swaróg, św. Kinga) był zasłonięty przez badanie wiary; badania wiary są teraz na wolnych polach;
- naprawa nie zasłania już pola „Doktryna” w zamku ani krucjaty w świątyni (idzie na wolne pole);
- targ: kupno i sprzedaż w kółko dawały zysk (na jarmarku nawet bez premii, a z Handlem i Karawanami do +300 złota na 10 cykli). Premia handlowa ma teraz limit 10%, a sprzedaż jest zawsze tańsza od odkupienia. Ceny pokazywane na targu uwzględniają wszystkie premie;
- gra sieciowa: drzewo badań pokazuje badania wiary, a panel jednostki pokazuje atak, pancerz i zasięg z badaniami i doktrynami (wcześniej gołe liczby z tabeli);
- Korona gospodarna od razu podnosi limit ludności; w Koronie doktrynę rodu wybiera tylko starszy;
- komputer wybiera doktrynę według swojej armii (jazda, strzelcy, piechota), w Królestwie wojenną przy dużej armii, a w Koronie obronną;
- Relikwie i doktryna piesza nie obejmują już bohaterów ani króla; Relikwie obejmują okręty wojenne.

**Balans:**
- Kącina Świętowita: woje leczą się także w walce (+1 zdrowia na sekundę), więc nie jest już gorszą kopią Skryptorium. Skryptorium to badania +20%;
- Dziesięcina: +6 złota na minutę, Relikwie droższe (300 złota, 150 kamienia), bo Chrzest wygrywał;
- Korona gospodarna: zbieranie +15% i +15 ludności; Korona obronna: forty strzelają mocniej (+3 ataku), więc przydaje się też poza Koroną;
- Cechy rzemieślnicze: budowa i naprawa +30%; Alchemia: czarownicy +3 ataku;
- Smołowane kadłuby bada się w zamku i dają też drewno +10%, więc na mapach bez wody nie są martwe.

**Grafika:**
- Europejczycy w Królestwie mają własną siedzibę zamiast starego malowanego zamku;
- dom od Grodu jest z bali z gontowym dachem w barwie drużyny, w tym samym stylu co pozostałe;
- siedziba Korony ma płachty w barwie drużyny na licach, więc epokę przeciwnika widać z daleka;
- krasnoludy są jaśniejsze (nie giną na ciemnym terenie);
- świątynia Natury to kamienny krąg z brzozami (wcześniej wyglądała jak mały zamek);
- kropierz rycerza: dwie boczne płachty w barwie drużyny ze złotym obszyciem zamiast białego walca; widać nogi konia;
- ikony badań w jednym budynku się nie powtarzają.

W wersji 0.54: **budynki rosną z epokami i mają styl frakcji.**
- **Zamek** w trzech stopniach. W Osadzie i Grodzie to gród za częstokołem, w Księstwie kamienny zamek, w Królestwie i Koronie okazała siedziba z czterema wieżami, koroną nad bramą i złotymi zwieńczeniami. Każda frakcja ma własną bryłę:
  - Europejczycy: wieże ze spiczastymi dachami w barwie drużyny;
  - Azjaci: piętrowa pagoda;
  - Arabowie: kopuła i minarety;
  - Królestwo Natury: dom w pradawnym drzewie;
  - Krasnoludy: kamienna brama w zboczu z ogniem;
  - Wikingowie: długi dom ze smoczymi łbami za częstokołem z tarczami.
- **Dom**: chałupa pod strzechą w Osadzie, dom z czerwonym dachem od Grodu, murowany dom z muru pruskiego od Królestwa.
- **Świątynia** według frakcji: gontyna (Europejczycy), pagoda z bramą torii, meczet z kopułą, święty gaj z kręgiem kamieni, kaplica przodków z runami i hof wikingów.
- **Koszary** to plac ćwiczeń z kukłami, stojakiem włóczni i tarczą strzelniczą, a **stajnia** ma boksy, siano i konia na wybiegu. Wcześniej koszary wyglądały jak zamek, a stajnia jak karczma.
- Barwa drużyny jest na każdym nowym budynku: chorągwie, tarcze, derki, a u Europejczyków dachy wież. W grze sieciowej serwer przesyła epoki drużyn, więc każdy widzi te same zamki.

W wersji 0.53: **badania frakcji.** Każda frakcja ma dwa własne badania: jedno gospodarcze (od Grodu) i jedno dla jednostki wyjątkowej (od Księstwa):
- Europejczycy: Cechy rzemieślnicze (zamek: budowa o 20% szybsza), Kopia kruszona (stajnia: rycerze +3 ataku i +1 pancerza);
- Azjaci: Tarasy ryżowe (zamek: żywność +15%), Szkoła cieni (koszary: ninja +2 ataku i o 15% szybsi);
- Arabowie: Szlaki karawan (zamek: +6 złota na minutę, targ z narzutem mniejszym o 5%), Alchemia (koszary: czarownicy +30% zdrowia i +2 ataku);
- Królestwo Natury: Żywica (zamek: leczenie przy drzewach dwa razy mocniejsze), Prastare korzenie (koszary: drzewce +25% zdrowia i +2 pancerza);
- Krasnoludy: Głębokie sztolnie (zamek: kamień, złoto i żelazo +15%), Runiczne kowadło (koszary: topornicy +2 ataku i +20% zdrowia);
- Wikingowie: Smołowane kadłuby (przystań: statki +25% zdrowia i o 10% szybsze), Krew Odyna (koszary: berserkerzy +30% zdrowia i +1 ataku).

Komputer bada swoje. W kodeksie jest nowe hasło „Badania frakcji”, a drzewo badań pokazuje tylko badania twojej frakcji.

W wersji 0.52: **badania wiary i doktryny.**

**Badania świątyni.** Po wyborze wiary świątynia bada trzy nauki tej wiary:
- Dawni bogowie: Kącina Świętowita (leczenie świątyń, kapłanów i mnichów +50%), Drużyna Peruna (woje +25% zdrowia i +2 ataku), Wróżba z białego konia (jazda +1 ataku i +1 pancerza);
- Chrzest: Dziesięcina (kolejne +9 złota na minutę), Relikwie (całe wojsko +10% zdrowia), Skryptorium (badania +15%, leczenie +50%).

**Doktryny.** W zamku jest pole „Doktryna”. Otwiera kartę z trzema drogami i kosztami; wybierasz jedną na całą grę, a pozostałe dwie przepadają:
- Księstwo: rycerska (jazda +1 ataku i +10% zdrowia), piesza (piechota wręcz +1 pancerza), strzelecka (strzelcy +1 ataku i +0,5 zasięgu);
- Królestwo: gospodarna (zbieranie +10%, +10 ludności), obronna (mury i forty +25%), wojenna (całe wojsko +1 ataku).

Zasady Korony się nie zmieniają: to zwykłe premie, jak w kuźni. Komputer też wybiera doktryny (różne drużyny różne) i bada nauki swojej wiary. Drzewo badań pokazuje doktryny z dopiskiem „jedna z trzech”, a te, które przepadły, oznacza ✗.

**Etykiety na telefonie.** Długie słowa na przyciskach nie łamią się już w środku („Wojowni-k”), tylko dostają mniejsze pismo.

W wersji 0.51: **drzewo badań i obłe konie (po ósmej rundzie: projektant technologii i grafik).**

**Drzewo badań.** W oknie Rozwój jest rozwijane „Drzewo badań” z każdym badaniem dostępnym dla twojej frakcji i wiary. Badania są pogrupowane według budowli, a przy każdym widać stan (✓ zbadane, ◷ trwa, ● dostępne, 🔒 zablokowane) i powód blokady: brakującą epokę albo poprzednie badanie. „Odblokuje” przy następnej epoce jest teraz liczone z danych gry (budowle, jednostki twojej frakcji, badania), a nie z ręcznego opisu, który pomijał połowę rzeczy.

**Przyciski badań.** Każde badanie ma ikonę swojego rodzaju (ostrza, tarcza, celownik, mur, leczenie, czary) zamiast jednej kolby dla wszystkich. Na telefonie etykiety łamią się na dwa wiersze, a długie nazwy mają krótkie wersje (np. „Ostrza I”), więc nie znikają za wielokropkiem. Punkty ścieżek do rozdania widać jako klikalną ★ w linii zasobów.

**Martwe liczby w symulacji:**
- premie „+5% ataku” (ścieżka Wojny, wiara dawnych, okrutny władca) ginęły przy zaokrąglaniu słabych jednostek, więc są teraz płaskie: „+1 ataku”;
- podkowy szkodziły, bo kosztowały dużo i dawały mało; teraz kosztują 60 żelaza i 40 złota, a jazda jest o 10% szybsza i nie zwalnia w śniegu ani w błocie;
- murarstwo wzmacnia też baszty, warownie i fortece (+25%), więc liczy się w Koronie;
- lepsze narzędzia +20%, taczki bez wymagań, ciężka jazda tańsza (150 żywności i 150 złota).

**Modele.** Konie zbudowane od nowa: zamiast pudełek mają obły tułów, wysoką szyję, łeb z pyskiem i uszami, grzywę i zwężające się nogi. Derka i kropierz układają się na grzbiecie i mają barwę drużyny. Ramka klatki jeźdźców jest szersza, bo wcześniej ucinała koniom łby. Barwa drużyny jest teraz widoczna z każdej strony: tarcze, chorągwie, opaski i czuby na hełmach. Kusznik wikingów trzyma kuszę, a nie łuk, jazda lekka nosi kopie, a chorąży ma większą chorągiew.

W wersji 0.50: **kodeks i lekcja Korony.**

**Kodeks w grze.** Pomoc to teraz kodeks, a teksty są w jednym miejscu (`src/client/codex.ts`):
- 7 kategorii: Pierwsze kroki, Sterowanie, Gospodarka i rozwój, Wojsko i walka, Wiara i mity, Świat, Korona i sieć;
- wyszukiwarka, która ignoruje polskie znaki;
- hasła rozwijane jedno pod drugim, czytelne na telefonie;
- długie hasło o Koronie podzielone na sześć: co to jest, pierwsze kroki, ziemie i łańcuch, rody, gdy cię nie ma, chwała;
- otwiera się klawiszem F1 albo „?”;
- karty wyboru wiary i patrona mają przycisk „Więcej w pomocy”.

**Pierwsze kroki w Koronie.** Na ekranie wejścia do Korony jest rozwijana ramka w pięciu krokach: ród, stolica i łańcuch, nowa ziemia, warunek korony, namiestnik. Nowi gracze widzą ją od razu rozwiniętą. Są w niej przyciski „Lekcja Korony (zalecana)” i „Więcej w pomocy”.

**Lekcja 5: Korona.** Mapa 512 z zasadami ziem jak w Koronie (przejmowanie ziemi po minucie), pełny skarbiec i epoka Grodu od razu. Cele:
- warownia w łańcuchu;
- druga warownia przedłużająca łańcuch;
- 3 ziemie.

W wersji 0.49: **nowi gracze (po siódmej rundzie testów).**

**Menu i pomoc:**
- przycisk „Samouczek i kampania” jest widoczny na każdej karcie menu, także gdy grę podaje serwer;
- ramka „Pierwszy raz?” prowadzi wprost do samouczka;
- pomoc nazywa się teraz „Pomoc”, nie „Sterowanie”, a jej przycisk jest na pasku także na laptopie 1366.

**Wiara:** wybór wiary pokazuje kartę z opisem i przyciskiem „Wybierz”, bo wybiera się ją raz na całą grę.

**Dotyk:** przytrzymanie palca na przycisku pokazuje jego opis bez wykonania.

**Drobne:**
- lekcja 3 podaje właściwy klawisz ataku (C);
- w Koronie dolny panel pisze „Korona”, nie „Podbój”;
- opis miejsca mocy w okienku odpowiada regułom.

**Poprawki 0.48:**
- miejsca mocy zajmuje się tylko z co najmniej jednym wojownikiem;
- alarm wraca przy każdym nowym podejściu wroga;
- ostrzeżenie o szlaku dotyczy tylko odkrytych osad;
- namiestnik odprawia pielgrzymów (nie przysięga za nieobecnego) i wybiera bezpieczne obrzędy;
- pielgrzymi ze zerwanego sojuszu odchodzą bez daru;
- zawrócony pochód Nawii i tak się liczy.

W wersji 0.48: **poprawki po szóstej rundzie testów i decyzjach z kwestionariusza.**

**Miejsca mocy:**
- do zajęcia potrzeba co najmniej dwóch jednostek o łącznej wadze 3 (duchowny i wój ważą 2), więc jeden wój już nie wystarczy;
- bestie wstrzymują zajmowanie, okręty się nie liczą;
- właściciel dostaje alarm od razu, gdy wróg zaczyna przejmować;
- przez mgłę nie widać, kto zajmuje;
- czyny Wiary z miejsc: co 2 minuty po jednym, najwyżej za trzy miejsca.

**Kwiat paproci:** artefakt najwyżej raz na grę (potem 300 złota), szanse podane w karcie.

**Pielgrzymki:**
- przy świątyni sojusznika gospodarz dostaje kartę: przyjąć pielgrzymów (dar i przysięga obu rodów) albo odprawić (bez zobowiązań);
- do celu, który już udzielił łaski, nie da się wysłać (bez straty surowców);
- okno wyboru pokazuje właściciela, wiarę miejsca i wrogie osady przy szlaku;
- przycisk „Pokaż na mapie”;
- szlak pielgrzymki widać na minimapie.

**Obrzędy:**
- karta jest ważna do końca pory roku i ma pierwszeństwo przed innymi, także przy zaznaczonej świątyni;
- za nieobecnego wybiera namiestnik (najtańszy obrzęd).

**Dziady:** pochód Nawii na oszczędzony ród zawraca na granicy, zamiast iść na sąsiada.

**Stolica:** zdobyty gród liczy się od chwili zdobycia, więc gród startowy rywala nie zostaje twoją stolicą.

**Marszałek komputera:** limit liczy tylko warownie w łańcuchu, więc po przerwaniu łańcucha komputer odbudowuje ogniwo.

**List od namiestnika:** napastnik, którego ród nie widział, to „nieznany wróg”.

**Telefon:** minimapa otwierana przyciskiem „Mapa” jest większa i chowa panel misji.

W wersji 0.47: **pielgrzymki i obrzędy kołowrotu roku.**

**Pielgrzymki graczy.** Ze świątyni wyrusza czterech pielgrzymów i mnich (150 złota, 150 żywności, raz na 30 minut), co najmniej 80 pól.
- Do miejsca mocy: moc patrona gotowa 4 minuty wcześniej i czyny Wiary.
- Do świątyni sojusznika: obu rodom +100 złota i moc 2 minuty wcześniej. W zamian przysięga: zerwanie sojuszu w ciągu 30 minut to krzywoprzysięstwo (−30 u wszystkich ludów i ogłoszenie dla całego świata).
- Dojść musi co najmniej trzech z pięciu, więc trzeba dać eskortę.
- Ten sam cel daje łaskę raz na 2 godziny.

**Obrzędy kołowrotu roku.** Na początku każdej pory roku ród ze świątynią dostaje kartę z wyborem jednego z dwóch obrzędów albo żadnego.
- **Jare Gody / Wielkanoc:**
  - topienie Marzanny: 150 drewna, +10% zbierania przez wiosnę;
  - albo gaik: czyny Wiary i przychylność ludów.
- **Kupała / Noc świętojańska:**
  - kwiat paproci: 30% artefakt, 30% wilki pod osadą, reszta nic;
  - albo wianki: 100 żywności, +6% ataku przez lato.
- **Dziady / Zaduszki:**
  - nakarmić przodków: 200 żywności, pochody Nawii omijają ród do końca roku;
  - albo wywołać duchy (tylko Dawni): połowa szans na szał bojowy, połowa na upiory pod osadą. Ochrzczeni zamiast tego mają mszę za poległych.
- **Szczodre Gody / Boże Narodzenie:**
  - kolędnicy: przychylność wszystkich ludów;
  - albo uczta: 300 żywności za punkt ścieżki.

Komputer wybiera pierwszy obrzęd, na który go stać.

W wersji 0.46: **miejsca mocy.**
- Na mapie są święte gaje (Dawnych) i nowe kapliczki z cudownym obrazem (Chrztu, od mapy 256), z dala od grodów i Nawii.
- **Zajmowanie:** co najmniej trzech wojowników przy miejscu przez 90 s, bez wroga w promieniu 6 pól. Kapłan, mnich i wój liczą się potrójnie. Przejęcie cudzego miejsca trwa 150 s.
- **Łaska:**
  - moc patrona odnawia się o 10% szybciej za każde miejsce swojej wiary (5% obcej), najwyżej za trzy;
  - wojsko właściciela leczy się przy miejscu;
  - co pół minuty czyn Wiary.
- **W Koronie** miejsce mocy waży przy ziemi 2 (jak baszta), ale tylko w zasięgu łańcucha.
- **Widać je:** chorągiewka właściciela i pierścień zajmowania na mapie, kółka w barwie właściciela na minimapie, opis w okienku miejsca.
- Komputer (średni i trudny) wysyła oddział z kapłanem albo wojem do najbliższego miejsca mocy, które nie jest jego.

W wersji 0.45: **komputer walczy o ziemie w Koronie.**
- **Marszałek ziem:** co mniej więcej minutę komputer szuka ziemi niczyjej albo słabo trzymanej w zasięgu łańcucha. Stawia tam warownię najwyżej 58 pól od swojej kotwicy, z trzema chłopami i eskortą.
  - Omija ziemie pod nosem cudzych kotwic i Nawię.
  - Liczba warowni rośnie z czasem: jedna na 20 minut, najwyżej 4 na poziomie średnim i 6 na trudnym.
  - Przestaje się rozbudowywać po zajęciu 15% ziem: koronę mają zdobywać ludzie.
- Namiestnik nieobecnego gracza łańcucha nie rozbudowuje.
- **Ataki:** fale komputera celują chętniej w warownie i fortece rywala, czyli ogniwa jego łańcucha. Ród, który ma 80% ziem potrzebnych do korony, staje się celem wszystkich komputerów.
- W próbnym świecie (mapa 512, 8 rodów komputera) po 30–60 minutach komputery miały po 1–4 warownie i 1–4 ziemie.

W wersji 0.44: **stolica, widoczny łańcuch ziem i list od namiestnika** (po piątej rundzie testów i wyborze kierunku).
- **Stolica:** korzeniem łańcucha ziem jest gród startowy. Gdy padnie, po 10 minutach stolicą zostaje najstarszy Zamek rodu. Wcześniej ziemie przepadały na zawsze.
- Komputer odbudowuje gród przy miejscu startu.
- **Łańcuch na minimapie:**
  - złote linie między połączonymi kotwicami;
  - korona nad stolicą;
  - szare krzyżyki na warowniach poza łańcuchem.
- Podgląd budowy ostrzega, gdy warownia albo dom nie będą się liczyć do ziem.
- **List od namiestnika:** po co najmniej 10 minutach nieobecności karta z bitwami, stratami, najazdami, ziemiami, skarbcem i najważniejszymi wieściami.
- **Łatki:**
  - adres gracza brany z nagłówków tylko za własnym pośrednikiem (Caddy, tunel); wcześniej dało się nim obejść limity;
  - pusty grom Peruna odnawia się po minucie (wcześniej był darmowym straszakiem);
  - miejsce w rodzie czeka 24 h, gdy masz mniej niż godzinę gry;
  - starszy bez założyciela ma limit na targu;
  - przedmioty bohatera wyrzuca tylko starszy.

W wersji 0.43.1:
- rozejm uczestników wyprawy na Nawię zaczyna się dopiero 45 s po jej ogłoszeniu, więc nie da się nim zatrzymać ciosu, który już nadchodzi;
- smok ma zaokrąglone cielsko, szerokie skrzydła (widać je także od tyłu) i dłuższy ogon;
- kapłan nosi wysoki krzyż widoczny z każdej strony.

W wersji 0.43: **poprawki po czwartej rundzie testów.**

**Zagrożenie liczone sprawiedliwie.** Ród uznaje się za atakowany dopiero przy ok. 150 obrażeniach od innych rodów w ostatnich minutach, zadanych przy siedzibie albo budowlach. Wcześniej wystarczała jedna rana chłopa w polu, przez co rody były „oblężone” 97% czasu.
- Ród objęty w trakcie prawdziwego oblężenia ma 3 minuty rozejmu.
- Tarcza nieobecnych znowu reaguje tylko na ataki na budowle.
- Wyprawę na Nawię blokuje tylko atak na tego, kto ją ogłasza.

**Łańcuch ziem:** korzeniem jest tylko gród startowy (albo odrodzony). Drugi Zamek w polu jest zwykłym ogniwem łańcucha.

**Starszy bez założyciela:**
- danina najwyżej 200 na godzinę;
- daniny i zmiany sojuszy widzą w czacie wszyscy członkowie rodu.

**Konta:**
- konto z mniej niż kwadransem gry wygasa 2 h od wstąpienia;
- odwrót rannych nie daje chwały;
- limit kont: 5 na godzinę z adresu IPv4, 6 z podsieci IPv6 /56;
- kody zaproszeń mają 10 znaków; poprawny kod przechodzi zawsze, a błędne blokują dopiero po 30 próbach.

**Patroni:**
- Perun: grom po 1,5 s, a pusty grom nie zużywa mocy;
- Swaróg: 45 s;
- Wojciech: krąg 9 pól, leczy też chłopów;
- Florian: naprawa 40%;
- pod nieobecność gracza (namiestnik) dary są o połowę mniejsze;
- komputer częściej używa mocy bitewnych.

**Telefon:**
- drugie stuknięcie działa w całym kręgu mocy;
- jedna podpowiedź celowania u góry ekranu;
- panel misji schowany na czas celowania;
- komunikaty zawijane do 2 linii i mniej ich naraz;
- większe przyciski oddziałów.

**Smok i wielkie potwory** są półprzezroczyste, gdy pod nimi toczy się walka.

W wersji 0.42: **poprawki po trzeciej rundzie testów z krytykiem.**
**Korona:**
- kod zaproszenia i wyrzucanie ma tylko założyciel rodu; wcześniej członek mógł wyrzucić nieobecnego założyciela;
- konto powstaje dopiero po udanym wyborze rodu, więc literówka w kodzie nie zajmuje imienia;
- 10 błędnych kodów z jednego adresu na godzinę;
- limity liczą adresy IPv6 po prefiksie /64;
- ród objęty w trakcie oblężenia nie dostaje rozejmu ani zapasu;
- miejsce konta, które nic nie zrobiło, wygasa po 2 godzinach, a wiernego gracza (ponad 3 godziny w sezonie) po czterech dobach;
- chwała tylko za rozkazy dotyczące własnych jednostek lub budynków;
- warownie i fortece liczą się do ziem tylko w łańcuchu od grodu (co najwyżej 72 pola między kotwicami).

**Wyprawa na Nawię:**
- nagrodę dostaje tylko ten, kto zburzył nekropolię albo rozbił co najmniej osiem upiorów;
- artefakt nie może już być legendarny;
- zapał wyprawy (+20%) działa tylko przeciw umarłym;
- wyprawy nie da się ogłosić w trakcie walki z innym rodem, więc rozejm nie służy już do ucieczki.

**Patroni, wyrównani do ok. 350–500 surowców na moc:**
- **Perun:** najpierw cień chmury, po sekundzie grom w 50 obrażeń dla najwyżej dziesięciu wrogów (wcześniej zabijał od razu dwie trzecie armii);
- **Weles:** duch spada do 20, a przy chorągwi o 45;
- **Mokosza:** 350 żywności od razu;
- **Kinga:** 120 złota, 120 kamienia i 80 żelaza od razu;
- **Jerzy:** 2 minuty +30% siły także przeciw ludziom;
- **Wojciech:** 70% zdrowia i pełnia ducha, także sojusznikom;
- **Florian:** naprawa 25%;
- moc bez celu nie przepada;
- komputer wybiera patronów z wagami i celuje gromem w najgęstsze miejsce.

**Interfejs:**
- przycisk mocy przy oddziałach (klawisz B), krąg zasięgu, a na dotyku uderzenie dopiero drugim stuknięciem;
- karta z opisem patrona przed wyborem;
- karty wydarzeń nie wyskakują w trakcie celowania;
- na laptopie 1280–1500 dźwięk, muzyka i sterowanie są w Menu, a stan świata pokazują same ikony;
- komunikaty na telefonie nad oddziałami, zawijany tekst w kartach i większe przyciski dotykowe;
- jaśniejsza noc na małych ekranach;
- teksty lekcji bez „PPM” na telefonie.

**Modele:** smok z rozpostartymi skrzydłami i łbem przy szyi, większy; berserker w wilczej skórze; mnich w habicie z kapturem; kapłan z pastorałem i krzyżem; drzewiec z jaśniejszą korą i jesienną koroną.

**Wdrożenie:** aktualizator sam uruchamia grę, gdy ta nie działa (np. po nieudanym pierwszym starcie). Skrypty są wołane wprost z repozytorium, a Caddy odświeża się po zmianie Caddyfile.

W wersji 0.41: **wiara i mity.** Po wyborze wiary świątynia pozwala raz na grę wybrać **patrona** z jedną mocą,
odnawianą co 12 minut (pierwszy raz minutę po wyborze). Dawni bogowie: **Perun** (grom we wskazane miejsce: 90 obrażeń
wrogom, ogłuszenie, budynkom 60 i ogień), **Weles** (strach: wrogowie w miejscu tracą 45 punktów ducha), **Mokosza**
(3 minuty żywności o 30% szybciej), **Swaróg** (minuta +2 pancerza całego wojska). Chrzest: **św. Wojciech** (wojsko we
wskazanym miejscu odzyskuje połowę zdrowia), **św. Florian** (gasi pożary, naprawia budynki o 20%, 3 minuty bez ognia),
**św. Jerzy** (3 minuty +40% obrażeń przeciw bestiom, potworom i nieumarłym), **św. Kinga** (3 minuty kamienia, złota
i żelaza o 30% szybciej). Moce wskazujące miejsce działają tylko tam, gdzie widzisz; w Koronie używa ich starszy rodu.
Komputer też wybiera patrona i używa mocy, gdy pasuje (grom w gęstwinę wroga, uzdrowienie przy wielu rannych).
Nowy cel krucjaty: **wyprawa na Nawię** (rozbij 15 upiorów albo zburz nekropolię; nagroda 500 złota i artefakt, którego
nie masz). Kto wyrusza na Nawię w tym samym czasie, ma rozejm z innymi uczestnikami. Relikwie z pomysłów testera
odłożone: pokrywałyby się z artefaktami.

W wersji 0.40: **Korona — zabezpieczenia** (po drugiej rundzie testów z krytykiem).
Do rodu, który ma już graczy, wchodzi się tylko z **kodem zaproszenia** od starszego rodu (okno „Korona” w grze:
kod, „Nowy kod”, lista członków i „Wyrzuć”); bez kodu obejmuje się wolny ród prowadzony przez komputer, najlepiej
nieoblegany. Starszym jest założyciel (albo najdłużej obecny członek w grze); prowadzi skarbiec, dyplomację,
decyzje, zarządcę i wiarę. Nowy władca rodu dostaje **10 minut rozejmu** ze wszystkimi (i zapas surowców, gdy ród
jest w ruinie); taki sam rozejm ma ród, który się odrodził. Limity: najwyżej 3 nowe konta z jednego adresu na
godzinę, a miejsce w rodzie wygasa po dwóch dobach nieobecności. Chwała tylko za rozkazy, które coś robią (własnym
wojskiem, chłopami, budynkami), najwyżej 3 godziny dziennie, a za bitwy tylko z innymi rodami. Ziemie: kotwicami
są gród, warownia i forteca (baszta waży 2 i nie jest kotwicą: dziewięć baszt nie zajmuje już korony), a ziemia
zmienia pana dopiero po 10 minutach przewagi. Gdy zapis świata nie wczyta się po aktualizacji, Korona się wstrzymuje
(dane zostają), a zwykłe mecze działają dalej. Serwer aktualizuje się tylko z gałęzi `release` i podmienia grę
dopiero po udanym budowaniu; HTTP przekierowuje na HTTPS, kontener działa bez roota, dzienniki mają limity.
Do tego: Trudny handluje nadwyżkami i bez żelaza szkoli łuczników i włóczników; osady w podobniejszej odległości
od Nawii także przy 4–8 stronach; Włócznik tańszy; pasek surowców na laptopie 1366 nie chowa się pod przyciskami;
karty zadań nie wyskakują zaraz po wejściu. **Modele:** łucznik bez kaptura (inny niż kusznik), włócznik
w żelaznym kapalinie z dłuższą włócznią, czarny ninja, Czarownik w turbanie i czerwieni (inny niż Czarodziej),
większy kapłan, masywniejszy berserker, większy Drzewiec i smok.

W wersji 0.39: **Korona, trwały świat na serwerze**, oraz poprawki po serii testów z krytykiem.
Korona to jeden wielki świat (mapa 1024, osiem rodów), który żyje na serwerze przez cały sezon (domyślnie dwa
tygodnie); gracze wchodzą i wychodzą, kiedy chcą (Menu → zakładka „Korona”, gdy grę serwuje serwer z Koroną).
Konto to imię i klucz zapisany w przeglądarce (klucz da się przenieść na inne urządzenie). Jednym rodem może
dowodzić kilku graczy naraz; skarbiec, dyplomację, wiarę i dynastię prowadzi starszy rodu (członek w grze z największą
chwałą). Pod nieobecność wszystkich członków rządzi namiestnik (zbiera, buduje, bada epoki, broni się), a gdy przez
kwadrans nikt nie atakuje, budowle chroni tarcza (25% obrażeń); wylogowanie się w trakcie ataku nic nie daje.
Rody bez graczy prowadzi komputer. Pokonany ród po 20 minutach odradza się w innym miejscu z technologiami.
Koronę zdobywa jeden ród (sojusznicy się nie liczą), który utrzyma 45% ziem łącznie przez 12 godzin: postęp
rośnie przy przewadze, a po jej utracie maleje powoli. Liczą się grody, warownie i budowle w ich pobliżu (rozsiane
domy nie zajmują ziem). Po czasie sezonu wygrywa ród z największą liczbą ziem. Chwała: co 5 minut gry z rozkazami
1 + liczba ziem rodu, do tego punkty za wygrane bitwy i premia za miejsce rodu na koniec sezonu; ranking sezonu
i wszech czasów jest w menu i w oknie „Korona” w grze. Świat zapisuje się w PostgreSQL co 2 minuty i przy każdym
zatrzymaniu serwera. W menu Korony są też wieści z ostatniej doby (wielkie bitwy, upadki grodów, odrodzenia,
korona) z kroniki świata. Instalacja na VPS (także z telefonu): `deploy/INSTRUKCJA.md`.

Poprawki z testów: czas pokoju na starcie jest teraz rozejmem (rywale nie mogą się ranić ani atakować na rozkaz;
wcześniej zaatakowany komputer stał bezczynnie), lekcja walki ma krótki rozejm; komputery w trybie każdy na każdego
nie idą już wszystkie na człowieka (mszczą się na napastniku i rozkładają cele); osady stoją w podobnej odległości
od Nawii, a komputer nie wysyła tam chłopów; Trudny ma więcej chłopów i szybciej decyduje, a pełny skarbiec
zamienia w wojsko i koszary. Balans: Czarodziej słabszy i droższy, Drzewiec i Topornik mocniejsze, Miecznik i Włócznik
odrobinę wytrzymalsze. Telefon w poziomie: surowce zawsze widoczne, przyciski paska przewijane obok, dźwięk i muzyka
w menu, niższy dolny pasek, zwinięty panel misji, straty z bitwy w jednym wierszu z boku zamiast stosu na środku,
podpowiedzi samouczka także dla dotyku. Pod jednostkami są krążki w barwie drużyny (bitwa czytelna mimo strojów
frakcji), a karty wydarzeń i decyzji nie wyskakują w środku bitwy (czekają w Kronice, najwyżej jedna na 45 s). Wydajność wielkich map: pytania „czy da się dojść” korzystają z gotowej mapy
spójności (najgorszy krok symulacji na mapie 1024 spadł z ~480 do ~100 ms).

W wersji 0.38: **porządki.** Wielka Wojna liczy teraz ziemie: każda kraina dzieli się na cztery (północ, wschód,
południe, zachód od jej środka), więc na mapie 512 jest ok. 36 ziem zamiast 9 krain i walka o koronę jest drobniejsza;
chorągiewki na minimapie stoją w środkach ziem. Zimą zamarzają też jeziora w całości (na mapach do 512×512; morze
zostaje otwarte), a lód na jeziorach widać na mapie. Kto przy odwilży stoi daleko na jeziorze, wychodzi na najbliższy brzeg.

W wersji 0.37: **samouczek.** W menu „Samouczek i kampania” są cztery krótkie lekcje: osada (dom, farma, drewno,
chłopi), wojsko (koszary, łucznicy, drużyna, baszta), walka (rozbójnik Wilczur: atak, marsz z walką, szyki, morale)
i flota (przystań, koga, załadunek i desant na wyspę jarla Halvarda). Każda zaczyna się kartą z instrukcją, cele
z podpowiedziami są w panelu misji, a lekcje nie mają bestii, ludów, wydarzeń ani złóż. Postęp samouczka jest osobny
od kampanii; przy pierwszym uruchomieniu menu podpowiada, by zacząć od niego.

W wersji 0.36: **Wikingowie.** Szósta frakcja ludzi z północy: rogate hełmy, okrągłe tarcze i topory w strojach
całego wojska. Jednostka wyjątkowa to **berserker** (koszary, od Księstwa): im bardziej ranny, tym mocniej bije
(do +50%) i nie zna strachu. W przystani budują **drakkary**: długie łodzie ze smoczą głową, szybsze od kog (wszystkie
statki wikingów pływają o 20% szybciej), zabierają 8 jednostek, a załoga miota toporki. Wojsko wysadzone z łodzi
wikingów wpada w szał: +30% ataku przez 12 sekund. Komputer grający wikingami buduje drakkary zamiast kog.
Przy okazji drzewiec dostał trochę zdrowia i siły (balans po dojściu berserkera). Poprawki komputera: desant
sprawdza drogę od żołnierza, a nie od środka rozproszonej grupy (ten bywał w jeziorze), przystań na desant stawia nad
wodą, która prowadzi do wroga, a rywala nieosiągalnego ani lądem, ani morzem odkłada na później zamiast stać z wojskiem.
Koga nie wysadza już wojska u siebie, gdy do wskazanego brzegu nie da się dopłynąć.

W wersji 0.35: **pory roku.** Wiosna, lato, jesień i zima, każda trwa dobę gry (rok to 32 minuty, pierwsza zima
po 24 minutach); pora roku i czas do następnej są na górnym pasku. Zimą ziemię pokrywa śnieg (marsz poza traktami
do 15% wolniejszy), częściej pada śnieg, a płycizny i brody zamarzają: piechota i jazda przechodzą po lodzie (także
wróg, więc rzeka przestaje być granicą), statki stoją do odwilży. Minutę przed zimą i pół minuty przed odwilżą gra
ostrzega; kto przy odwilży stoi na lodzie, wychodzi na najbliższy brzeg. Latem nie pada śnieg. Pory roku można
wyłączyć w ustawieniach (i w poczekalni gry sieciowej); w kampanii są wyłączone.

W wersji 0.34: **Wielka Wojna bez VPS.** Opcja Podboju na mapach od 512×512 (w menu i w poczekalni gry sieciowej):
jedna mapa na kilka wieczorów. Kraina należy do strony, która ma w niej najwięcej budowli (gród liczy się za 10,
umocnienie za 5, zwykły budynek za 1); na minimapie stoją chorągiewki właścicieli, a w panelu misji widać, ile krain
trzyma twój sojusz. Sojusz, który utrzyma 60% krain lądowych przez 5 minut, zdobywa koronę (podbój wszystkich
rywali też wygrywa). „Zakończ wieczór” (Menu → Zapisy) zapisuje raport w kronice (krainy, budowle, wojsko, złoto
każdej strony), w grze sieciowej rozsyła zapis do wszystkich i włącza pauzę; następnego wieczoru gospodarz wczytuje
zapis w poczekalni, gracze dołączają pod swoimi imionami, a za nieobecnych gra namiestnik. Zapis jest u graczy, więc
serwer w chmurze nie jest potrzebny.

W wersji 0.33: **widz i powtórki.** Gra zapisuje rozkazy graczy z numerem kroku symulacji, a symulacja jest
deterministyczna, więc cała partia mieści się w małym pliku (kilka kB). „Pobierz powtórkę” (Menu → Zapisy, także
na ekranie końca gry, również w grze sieciowej) daje plik .korona; „Wczytaj z pliku” go odtwarza: pauza, tempo 1–8×,
widok całej mapy albo mgła wybranej drużyny, kronika ze wszystkimi bitwami. Gra wczytana z zapisu nagrywa powtórkę
od tego zapisu. Widz na żywo: kto dołączy kodem pokoju do trwającej gry pod nowym imieniem, ogląda ją bez mgły
(najwyżej 8 widzów), przełącza widok między stronami, pisze na czacie z dopiskiem „(widz)”, a jego rozkazy nie
działają. Poprawka: wczytana gra nie zmienia już obiektu zapisu, z którego wystartowała.

W wersji 0.32: **oblężenia: ogień i wycieczki.** Budynki mogą płonąć: kula ognia i runa ognia podpalają często,
głazy z machin czasem, a po badaniu „Płonące strzały” (kuźnia, od Grodu) także strzelcy i galery. Drewno płonie
łatwo, kamień rzadko (forteca prawie wcale), mury i studnie nie płoną. Pożar rośnie, z każdą chwilą odbiera
wytrzymałość, a silny przerzuca się na sąsiednie budynki; deszcz go tłumi. Gaszą chłopi: PPM chłopami na płonący
budynek (wolni chłopi w pobliżu biegną sami), naprawa zaczyna się dopiero po ugaszeniu. Na budynku widać płomienie
i dym, a kronika odnotowuje grody i fortece strawione przez ogień. Umocnienia mają przycisk „Wycieczka”: załoga wychodzi,
bije wroga w promieniu 14 kafelków i sama wraca (po 40 s, gdy wróg zniknie albo gdy żołnierz jest ciężko ranny).
Poprawka: jednostki zabite w tej samej chwili co leczenie nie wracają już do życia.

W wersji 0.31: **handel morski i ceny z podaży.** Osady ludów niezależnych blisko wody mają własne porty, a Gildia
Szlaku Bursztynowego faktorię na wybrzeżu. Zaznacz pustą kogę i kliknij PPM na port ludu (albo przystań sojusznika):
koga sama kursuje między twoją przystanią a portem. Z każdego kursu przywozi złoto i towar ludu (Słowianie: futra, miód
i wosk; Arabowie: kadzidło i przyprawy; mnisi: wino, zioła i księgi; Gildia: bursztyn, sól i srebro), tym więcej, im
dalsza droga (ok. 60 surowców na minutę z jednej kogi); czasem trafia się rzadkość dla bohatera. Handel podnosi
reputację ludu (do przyjaźni), wrogi lud zrywa umowę, a piraci i blokady polują na kupców, więc warto mieć galery
w eskorcie. Ceny na targu zależą od podaży: czego wszystkie królestwa mają dużo, to tanieje (do −30%), czego brak,
to drożeje (do +50%). Komputer na średnim i trudnym poziomie też handluje. Kronika odnotowuje nowe szlaki kupieckie.

W wersji 0.30: **Kronika królestwa.** Gra prowadzi rzeczowy dziennik wojny: początek, nowe epoki, ważniejsze
budowle (przystań, baszta, warownia, forteca, świątynia…), bitwy (polegli blisko siebie i w krótkim odstępie to jedna
bitwa: miejsce, straty każdej strony, przewaga), śmierć bohaterów i króla, pokonane potwory, zburzone grody i fortece,
odpadnięcie stron i zwycięstwo, a także pogłoski, wydarzenia i historie ludów. Wielkie chwile wyskakują na bieżąco.
Panel „Kronika” (klawisz L) ma filtry (wszystko, wielkie chwile, bitwy), klik we wpis pokazuje miejsce na mapie,
a „Udostępnij” i „Pobierz” dają kronikę jako tekst. Kronika jest częścią zapisu gry (stare zapisy wczytują się bez niej);
w grze przez sieć każdy widzi swoje bitwy, a po końcu gry całą kronikę, także cudze starcia.

W wersji 0.29: **morale i chorągwie, szybsza flota.** Żołnierze mają ducha walki: traci się go od ran, śmierci
towarzyszy obok, ciosów w bok i tył oraz walki z przeważającym wrogiem. Zniechęceni (poniżej 50%) biją o 15% słabiej,
a poniżej 22% wojsko idzie w rozsypkę: biała flaga, kilka sekund ucieczki bez słuchania rozkazów, potem zbiera się
z 45%. Chorąży (koszary, od Grodu), król, bohaterowie, ratusz i umocnienia w pobliżu o połowę zmniejszają straty ducha
i szybciej go odbudowują; natchnieni bije o 5% mocniej. Nieumarli, hordy, bestie, machiny i statki morale nie mają.
Statki wyznaczają drogę po siatce morskiej (dalekie rejsy na mapach ultra), koga jest od pierwszej epoki, a komputer
odcięty morzem buduje przystań zaraz po koszarach i szybciej rusza z desantem. Poprawka sieci: stan szyku dochodzi do klientów.

W wersji 0.28: **umocnienia, piraci, blokady i desanty.** Baszta, warownia (od Grodu) i forteca (od Księstwa)
same ostrzeliwują wrogów (forteca co trzecią salwę rzuca też głaz); załoga (4/8/12 żołnierzy: PPM wojskiem na umocnienie)
dokłada strzały, leczy się w środku i wychodzi przyciskiem „Załoga”. Piraci: zamiast części najazdów na drużyny
z przystanią przypływają okręty pod czarną banderą, polują na łodzie i przystań; zatopione zostawiają złoto. Wrogi
okręt wojenny pod przystanią ją blokuje: nic nie zejdzie na wodę, łodzie nie oddadzą ryb. Komputer: gdy cel jest za
wodą, stawia przystań, buduje kogi i robi desant; stawia też baszty (średni i trudny) i warownię (trudny).

W wersji 0.27: **flota i turniej na mapie.** Przystań stawiana na brzegu buduje łodzie rybackie (łowią z ławic ryb
na głębszej wodzie i oddają je w przystani), kogi (transport 10 jednostek: oddział wsiada PPM na kogę, a koga z wojskiem
po PPM na ląd płynie do najbliższego brzegu i robi desant), galery z łucznikami i okręty z katapultą, które burzą
budowle na brzegu. Statki pływają po głębinach, płyciznach i brodach, wręcz ich nie dosięgnąć; zatopiona koga idzie na
dno z ładunkiem. Komputer stawia przystań nad wodą z rybami, łowi i trzyma galery przy przystani. Turniej rycerski
widać teraz na mapie: przy zamku wycina się plac, stają szranki w barwach dworu, pasiaste namioty i chorągwie, widzowie
wiwatują falami, a dwaj rycerze z kopiami co kilka sekund ruszają na siebie (trzask kopii na środku). Nowe modele
statków i ładniejsze, obłe zwierzęta hodowlane (krowa łaciata, różowa świnia z ogonkiem, kłębiasta owca).
Po wygranym Podboju przycisk „Graj dalej”: gra toczy się bez rywali (eksploracja krain, Nawia, bestie, smoki i inne
potwory), z zapisem jak zwykle. Komputer omija Nawię w drodze na wroga, a od mapy 256 długie marsze prowadzi zgrubna
siatka dróg.

W wersji 0.26: **taktyka i Nawia.** Liczy się, skąd pada cios: z boku +25%, od tyłu +50% (strzały połowę tego),
nad trafionym miga „z boku!” / „od tyłu!”. Pięć szyków z premiami, póki żołnierz ma w szyku dwóch sąsiadów: szyk zwarty
(mur tarcz od przodu), klin (uderzenie), kolumna (szybki marsz), rozproszenie (przeciw katapultom i czarom) i czworobok
(bez słabych boków, mocny przeciw jeździe). Przycisk szyku ustawia oddział od razu; komputer idzie piechotą w szyku
zwartym, a jazdą w klinie obchodzi wroga z boku. Nawia, kraina nieumarłych w środku mapy (Podbój, można wyłączyć):
martwa ziemia z martwymi drzewami i bogatszymi złożami, pola zgnilizny (trują i spowalniają żywych, leczą umarłych)
z wężami błotnymi, nekropolia z liczem i krypty pełne szkieletów. Klątwa wysysa życie z żywych (kapłan chroni),
polegli wstają jako szkielety, nocą umarli biją mocniej, a od kwadransa gry pochody umarłych ruszają na najbliższe
osady. Zburzona nekropolia oczyszcza krainę i daje skarbiec oraz artefakt.

W wersji 0.25: **mapy ultra.** Szybki start wielkich map: teren 1024 i 2048 liczony równolegle w wątkach przeglądarki
(pasek „Wznoszę świat…”), a rozstawienie osad sprawdza łączność lądu etykietami zamiast A* (mapa 1024 gotowa w ok. 2 s
zamiast 10 s). Dalekie marsze: zgrubna siatka płatów lądu 16×16 (uproszczone HPA*) prowadzi wojsko dookoła jezior i gór
przez całą mapę 2048, a pościgi i cele na innym lądzie nie przeszukują już pół mapy (8 stron na mapie 1024: ok. 1,5 ms na
krok symulacji). Do 8 stron w Podboju (gracze i komputer; mapa 128 mieści 4, 256 sześć), cztery nowe barwy drużyn.
Krainy i trakty: mapy od 512 dzielą się na nazwane krainy (Podole, Kujawy, Żuławy…) o charakterze puszczy, stepu,
wyżyny, pojezierza, wybrzeża albo mroźnej rubieży; nazwa krainy pod środkiem widoku jest nad minimapą, a wejście w nowe
ziemie ogłasza kronika. Krainy łączą ubite trakty (z brodami przez płycizny), po których marsz jest o ok. 40% szybszy;
widać je na minimapie. Krainy i trakty wynikają z ziarna mapy, więc nie trzeba ich przesyłać ani zapisywać.

W wersji 0.24: **balans, łącze i czytelność bitwy.** Narzędzie balansu (`npm run balance`): pojedynki grup o równym
budżecie każda jednostka z każdą, z obu stron pola; tabela w `docs/balans.html` i test pilnujący, żeby żadna jednostka
nie dominowała. Na tej podstawie: tańsi i mocniejsi strzelcy, wolniejszy miecznik, słabszy włócznik poza walką z jazdą,
katapulta z minimalnym zasięgiem (jazda ją rozbija), czarodzieje z wieży z czarami o połowę słabszymi niż bohater,
konny łucznik odskakujący od piechoty. Podpowiedzi „mocny przeciw / słaby przeciw”. Gra sieciowa: pomiar opóźnienia,
obecność kolegi na pasku, odcinanie milczących łączy po 20 s i samodzielny powrót do gry po zerwaniu. Bitwa: liczby
obrażeń, paski zdrowia w barwach relacji, linie do celów zaznaczonego wojska.

W wersji 0.23: **pogłoski, pielgrzymki i krucjaty.** Co kilka minut przychodzą pogłoski o rudzie, legowiskach,
ruinach, artefaktach, potworach i wojsku rywali; źródło (zwiadowcy, kupcy, karczma, pijany wędrowiec) mówi, ile im
wierzyć, a na targu można je kupić. Pielgrzymi wędrują do świątyń graczy: osłonięci przynoszą dary, napadnięci przez
zbójców albo gracza giną, a napastnik okrywa się hańbą. Krucjata ogłaszana w świątyni (przeciw rywalowi, potworom
albo Hordzie) daje ochotników, zapał wojska i nagrodę za zwycięstwo; komputer też je ogłasza.

W wersji 0.22: **nowe jednostki, stroje nacji, nowe menu.** Włócznik (mocny przeciw jeździe), łucznik, konny łucznik,
kapłan (leczy), taran i katapulta z nowego warsztatu oblężniczego; komputer też ich używa. Chłopi i wojsko mają stroje
swojej nacji (kapelusze kasa i kabuto, turbany i szyszaki, kaptury z liści, rogate hełmy krasnoludów; katany, szable,
młoty, włócznie, łuki). Stroje nacji są w osobnych arkuszach, wczytywanych tylko dla nacji obecnych w grze, a arkusze
barw są kompresowane stratnie, więc strona nie urosła. Menu główne bez przewijania: frakcja, tryb, „Graj” i podsumowanie
ustawień na wierzchu, a Ustawienia, Mapa, Kampania i Zapisy jako podstrony. Automatyczny zarządca gospodarki usunięty:
chłopów przesuwasz sam przyciskami +/−.

W wersji 0.21: **szybszy start i stabilność na telefonie.** Ekran wczytywania z paskiem postępu; arkusze grafiki
dekodowane w osobnym wątku (Web Worker) i krojone porcjami, więc strona nie zamiera; tło menu to mała mapa 128×128,
a przygotowanie gry korzysta z pamięci podręcznej kafelków (mapa 128 trzy razy szybciej). Na telefonie z emulacją
słabszego procesora gra jest gotowa po ok. 5 s zamiast ponad 20 s. Limit 60 klatek na sekundę (ekrany 90/120 Hz
rysowały dwa razy więcej, niż trzeba), za otwartym menu jedna klatka na sekundę, a gra z komputerem stoi, gdy menu
jest otwarte. Gdy telefon zamknie aplikację, przy następnym uruchomieniu gra wraca sama do przerwanej rozgrywki.
Poprawki: tło menu potrafiło nadpisać autozapis twojej gry; krótkie podpowiedzi (np. „Nie masz chłopów do naprawy”)
nie pojawiały się w grze z komputerem.

W wersji 0.20: **telefon, muzyka i porządki.** W menu zostały dwa tryby: Podbój i Najazd Hord. Naprawiony błąd z 0.18:
menu budowy chłopa miało 13 budynków na 12 polach i siatka rozkazów była pusta (teraz dwie strony: „Więcej” i „Wróć”).
Na telefonie przyciski paneli tworzą jeden przewijany rząd o wysokości 34 px, więc widać więcej mapy. Ustawienie „Grafika”
(auto, pełna, oszczędna): w trybie oszczędnym gra rysuje w 1× rozdzielczości i 30 klatkach, a auto przełącza się samo,
gdy urządzenie nie nadąża. Sześć motywów muzycznych zmienianych według sytuacji: osada, noc, bitwa, groza (potwór
w pobliżu), mroźna północ i święto (turniej, nowa epoka, zwycięstwo).

W wersji 0.19: **misje i kampania.** Złoża do zajęcia (złota żyła, bogata ruda, kamieniołom): żołnierze przy maszcie
zajmują je w 10–20 s, właściciel ma stały dochód, a wróg może je odbić. Łowy na artefakt: pogłoska, kamień wróżebny,
który zdradza kryjówkę pierwszemu, kto do niego dotrze (dwie minuty przewagi), i kryjówka strzeżona przez potwory.
Komputer też walczy o złoża i rusza na łowy. Ramka „Misje” w prawym górnym rogu i znaczniki na minimapie.
Kampania „Korona Północy” w trzech scenariuszach z opowieścią i celami: Gród nad Wartą, Bitwa o złoża,
Łowy na Eenhedvera. Kolejny scenariusz odblokowuje się po zwycięstwie, a postęp pamięta przeglądarka.

W wersji 0.18: **magia.** Wieża magów szkoli czarodziejów i bada ich czary (kula ognia, leczenie, burza lodowa,
petryfikacja); czarodzieje rzucają je sami, gdy jest okazja, albo na rozkaz. Runy ognia, lodu i krwi na broni żołnierzy.
Bohater na 5. poziomie wybiera czwarty czar (Tarcza Swaroga albo Grom Peruna, Petryfikacja albo Przyzwanie golema,
Sidła albo Deszcz strzał). Mikstury zdrowia, eliksiry many i zwoje gromu z wieży. Poprawki zarządcy po zgłoszeniu testera:
farma mieści dwóch chłopów, żywność także z zagrody, chłopi bez miejsca do pracy idą gdzie indziej, a panel mówi dlaczego;
panele Gospodarka i Dowództwo czytelne na telefonie.

W wersji 0.17: **dowództwo.** Panel „Dowództwo” (klawisz K): wojsko według rodzajów (ilu stoi bez zajęcia, ilu
rannych, średnie zdrowie), zaznaczanie jednym przyciskiem, zbiórka i odpoczynek pod zamkiem, postawa dla całego wojska,
oddziały 1–9 ze składem i zdrowiem. Posiłki: nowi żołnierze sami dołączają do wybranego oddziału i maszerują do niego.
Odwrót rannych: poniżej 30% zdrowia żołnierz wraca pod zamek, koszary albo świątynię; stojący tam powoli się leczą.
Przecinek zaznacza stojących bez zajęcia żołnierzy.

W wersji 0.16: **gospodarka i zarządca.** Panel „Gospodarka” (klawisz J) pokazuje, ilu chłopów pracuje przy każdym
surowcu i ile zbierają na minutę; +/− przesuwają ich od razu (najpierw bezczynnych, budowniczych nikt nie rusza).
Zarządca pilnuje ustawionych liczb: bezczynnych, nowych i nadwyżki kieruje tam, gdzie brakuje rąk, a chłopi ponad przydział
idą do wybranego surowca. Szybkie układy: Rozwój, Budowa, Wojna, Po równo.

W wersji 0.15: **dzicz, mroźna północ i legendarne potwory.**

- **Mroźna północ:** śnieżny róg mapy z ośnieżonymi świerkami, lodem na jeziorach (da się po nim przejść), stadami reniferów
  (chłopi na nie polują) i watahami wilków śnieżnych.
- **Dzicz żyje:** legowiska odradzają się po kilku minutach i rosną w siłę z epokami, chyba że obok stoi osada. Nocą wilki,
  niedźwiedzie i golemy błotne wychodzą na żer, o świcie wracają.
- **Nowe stwory:** Golem błotny (przy wodzie, spowalnia ciosem i się zrasta), Liściec (ogromny ent w sercu puszczy, mści się
  na drwalach), Grambuar (maruder od ok. 20. minuty: łupi spichlerze, łup oddaje pogromcy), Eenhedver, Czarny Smok (śpi w jamie
  na północy, co kilka minut leci palić osady; w locie sięgają go tylko strzelcy i czary; nagroda: 1500 złota i Serce Eenhedvera).
  Smok z wydarzenia też już lata.

W wersji 0.14: **gra sieciowa na kilka wieczorów, naprawa i przejmowanie budynków.**

- **Zapis gry sieciowej:** autozapis co 2 minuty i przy każdym rozłączeniu, zapis ręczny z Menu; zapis trafia do przeglądarki
  każdego gracza. **Kontynuuj grę sieciową** zakłada pokój z zapisem, gracze wracają na swoje miejsca po imieniu. Wspólna pauza.
- **Namiestnik:** osadą nieobecnego gracza zarządza komputer (zbiera, buduje, broni się, nie atakuje), aż właściciel wróci.
- **Naprawa:** chłopi naprawiają uszkodzone budynki (PPM albo „Napraw”); 10% życia kosztuje 4% ceny budowy.
- **Przejmowanie:** wojsko osłabia wrogi budynek do 1/3 życia i zajmuje go, gdy nie ma obrońców w pobliżu. Zdobyte koszary
  i stajnie szkolą też jednostki frakcji wroga. Komputer naprawia swoje budynki i sam przejmuje osłabione.

W wersji 0.8: **reżyser najazdów i wydarzenia, gra z kolegą bez VPS.**

- **Najazdy bez zegara:** Waregowie albo Pieczyngowie przychodzą, gdy osada kusi: bogactwo w skarbcu, rozbudowa, technologie
  i artefakty przyspieszają najazd, słabe wojsko też. Zrównoważony rytm: pierwszy najazd ok. 7. minuty, potem co ok. 3–5 minut,
  wielkość rośnie z rozwojem. Zwiadowcy podają kierunek; odparty najazd zostawia łupy. W Najeździe fale Hordy przychodzą
  szybciej lub wolniej według bogactwa, a zwiadowcy uprzedzają o nich pół minuty wcześniej.
- **Wydarzenia** co ok. 3–5 minut: kometa i zaćmienie (karty decyzji, skutki na kilka minut), jarmark (taniej na targu),
  wędrowny bohater do wynajęcia i legendarny smok, który leci na najbogatszą osadę (pogromca dostaje 500 złota, Pierścień Życia
  i wdzięczność ludów). Komputerowy rywal decyduje sam.
- **Gra z kolegą bez VPS:** `graj-z-kolega.bat` (Windows) albo `npm run online` uruchamia serwer na Twoim komputerze i darmowy
  tunel Cloudflare; kolega otwiera link w przeglądarce. Instrukcja: [docs/gra-z-kolega.md](docs/gra-z-kolega.md).

W wersji 0.7: **ludy niezależne.**

- **Cztery ludy na mapie**, które nie walczą o zwycięstwo, ale żyją własnym życiem i pamiętają, jak je traktujesz:
  - plemię słowiańskie (np. Wiślanie, Lędzianie) z grodem: dwór kniazia, gontyna z posągiem czterolicego boga, chaty z bali, wojowie;
  - plemię z pustyni (np. Banu Nadżm) z oazą: namioty, studnia, jeźdźcy pustyni i szejk;
  - klasztor z mnichami, którzy leczą rannych i spisują dzieje krainy;
  - kupcy (Ibrahim ibn Jakub i Gildia Szlaku Bursztynowego): karawany krążą między osadami, płacą cło i przywożą towary.
- **Reputacja z pamięcią:** od −100 do +100; wrogi lud wyprawia się na twoją osadę (zwiadowcy mówią skąd), sojusznik dzieli
  widok i przysyła dary. Dary, pomoc, ubite bestie i zadania zjednują; wojna, obrabowana karawana czy zabity mnich zostają
  w pamięci wszystkich ludów. Zburzenie siedziby wodza oznacza hołd i daninę co minutę.
- **Łańcuchy zadań z wyborami:** po trzy–cztery kroki na lud (wiec pod dębem Peruna, olbrzym z kurhanu, postrzyżyny; wyschnięta
  studnia, zaginiona karawana z kadzidłem, chleb i sól; skryptorium, pomór w dolinie, kronika krainy; cło, eskorta przez
  puszczę, faktoria). Cele: poseł, pokonanie potwora, eskorta, wyprawa po zioła; potem karta decyzji z 2–3 opcjami.
- **Kronika** (przycisk na górze): zadania w toku z przyciskiem do celu i wszystkie opowieści; cele zadań stoją na mapie jako proporce.
- Strona jest znów lekka (8,6 MB): arkusze grafiki w bezstratnym WebP (`npm run sprites:webp`).

W wersji 0.6: komputerowy przeciwnik w Podboju (Łatwy, Średni, Trudny), Krasnoludy, targ, pogoda, bohaterowie z czarami i przedmiotami.
W wersji 0.5: zapis gry, hodowla, 13 technologii, awanse, Królestwo Natury, bestie i artefakty, dyplomacja, cykl dobowy.

## Tryby gry

W menu są dwa tryby: Podbój i Najazd Hord (Obronę i Bitwę usunięto z menu w wersji 0.20; ich zapisy nadal się wczytują).

| Tryb | Gdzie | Gracze | Cel |
|---|---|---|---|
| Najazd Hord | z komputerem lub przez sieć | 1–4 razem | przetrwajcie wszystkie fale Hordy (3–30, domyślnie 12); co piąta fala ma olbrzyma |
| Podbój | z komputerem lub przez sieć | 1–4 ludzi + 0–3 komputerów | każdy na każdego, pełna ekonomia |

**Kampania „Korona Północy”** (z komputerem, menu pod przyciskiem Graj): trzy scenariusze z celami i opowieścią.
**Misje** (opcja): złoża do zajęcia i łowy na artefakt, także w grze przez sieć.

**Królobójstwo** (Podbój): każdy ma króla; jego śmierć to koniec gry dla właściciela.
**Mgła wojny:** nieodkryty teren jest czarny, odkryty przygaszony, a wrogów widać tylko w zasięgu wzroku twoich
jednostek i budynków. Sojusznicy w Najeździe dzielą widok. W grze sieciowej mgłę liczy serwer i nie wysyła
wrogów, których gracz nie widzi.

## Gra w przeglądarce: GitHub Pages

Każde wypchnięcie na `main` publikuje grę pod adresem **https://pabl0id.github.io/rts-isom/**
(workflow `.github/workflows/pages.yml`). Jednorazowo trzeba to włączyć: *Settings → Pages → Build and deployment →
Source: GitHub Actions*.

Z kolegą można grać prosto ze strony, bez żadnego serwera: **Przez sieć → Połączenie: Przez przeglądarkę →
Załóż pokój**, a potem przycisk **Zaproś kolegę** wysyła link (koniecznie przed startem) (`…/?dolacz=KOD`). Przeglądarka gospodarza liczy grę, a połączenie
idzie bezpośrednio między przeglądarkami (WebRTC; do zestawienia go służy darmowy pośrednik PeerJS). Karta gospodarza
musi zostać otwarta do końca meczu. Szczegóły i plan B: [docs/gra-z-kolega.md](docs/gra-z-kolega.md).

Długą grę sieciową można rozłożyć na kilka wieczorów: autozapis (co 2 min i przy rozłączeniu) i zapisy ręczne trafiają
do przeglądarek wszystkich graczy, **Kontynuuj grę sieciową** zakłada pokój z zapisem, gracze wracają na swoje miejsca po
imieniu, a nieobecnym zarządza namiestnik (komputer, który się broni, ale nie atakuje). Jest też wspólna pauza.

Do gry przez własny serwer potrzebny jest serwer meczowy z HTTPS (instrukcja: [docs/serwer-vps.md](docs/serwer-vps.md)). Stronę z Pages
można z nim połączyć linkiem z parametrem `serwer`, np.:

```
https://pabl0id.github.io/rts-isom/?serwer=korona.twojadomena.pl
```

Taki link od razu otwiera kartę „Przez sieć” z wpisanym adresem `wss://korona.twojadomena.pl/ws`. Bez parametru adres
wpisuje się ręcznie i przeglądarka go zapamiętuje. Strona https może łączyć się tylko z serwerem `wss://`.

## Gra przez sieć

```bash
npm start          # albo: node dist/server.cjs   (nie wymaga npm install)
```

Serwer startuje na http://localhost:8080 (inny port: `PORT=9000 npm start`). Otwórz ten adres, wybierz „Przez sieć”,
załóż pokój i podaj znajomym czteroliterowy kod. W pokoju każdy wybiera frakcję, gospodarz tryb i opcje, działa czat.

- **Ta sama sieć (LAN):** znajomi otwierają `http://<adres-IP-twojego-komputera>:8080`.
- **Przez internet:** instrukcja krok po kroku dla VPS (systemd, HTTPS przez Caddy): [docs/serwer-vps.md](docs/serwer-vps.md).
- **Rozłączenie:** wejdź do tego samego pokoju pod tym samym imieniem, a wrócisz na swoje miejsce.
- **Korona w sesjach (0.64):** karta trybu w poczekalni; świat Korony na wiele wieczorów, zapis u każdego, gospodarzem
  kolejnego wieczoru może być każdy (opis: [docs/gra-z-kolega.md](docs/gra-z-kolega.md)). Działa także bez serwera (przez przeglądarkę).

Serwer jest autorytatywny: liczy grę tym samym kodem `src/sim/game.ts`, przyjmuje tylko komendy i 15 razy na sekundę
wysyła każdemu binarną migawkę. Migawka jest różnicowa (jednostka trafia do niej tylko, gdy się zmieniła), więc
nawet przy tysiącach jednostek ruch sieciowy pozostaje mały. Wersja opublikowana na claude.ai działa tylko z komputerem.

## Zasady

| Frakcja | Jednostka unikalna | Bonus |
|---|---|---|
| Europejczycy | Rycerz (ciężka jazda) | budynki o 25% wytrzymalsze |
| Azjaci | Ninja (szybki zabójca) | chłopi zbierają o 20% szybciej |
| Arabowie | Czarownik (czar obszarowy) | szkolenie o 20% szybsze |
| Królestwo Natury | Drzewiec | leczenie przy drzewach, drewno o 25% szybciej |
| Krasnoludy | Topornik (rąbie budynki) | kamień, złoto i żelazo o 25% szybciej |

| Jednostka | Koszt | Zdrowie | Atak | Pancerz | Uwagi |
|---|---|---|---|---|---|
| Chłop | 50 żywności | 40 | 3 | 0 | Zbiera surowce i buduje |
| Miecznik | 60 żywności, 25 żelaza | 95 | 9 | 2 | Solidna piechota |
| Włócznik | 45 żywności, 25 drewna | 82 | 6 | 1 | Tani; długa włócznia: dwa i pół raza mocniej w jeźdźców |
| Łucznik | 30 żywności, 30 drewna | 45 | 7 | 0 | Strzela dalej i szybciej niż kusznik, ale słabiej; nie potrzebuje żelaza |
| Kusznik | 40 drewna, 20 żelaza | 55 | 9 | 0 | Strzela z daleka, słaby wręcz |
| Jeździec | 80 żywności, 30 złota, 20 żelaza | 125 | 8 | 1 | Szybki, groźny dla strzelców |
| Konny łucznik | 60 żywności, 35 drewna, 45 złota | 105 | 8 | 1 | Szybki strzelec w siodle: nęka i ucieka |
| Rycerz | 100 żywności, 75 złota, 50 żelaza | 210 | 14 | 4 | tylko Europejczycy; Ciężka jazda Europejczyków |
| Ninja | 70 żywności, 50 złota | 75 | 15 | 0 | tylko Azjaci; Szybki zabójca Azjatów |
| Czarownik | 50 żywności, 75 złota | 50 | 13 | 0 | tylko Arabowie; Czar rani wszystkich w pobliżu celu |
| Drzewiec | 110 żywności, 170 drewna, 70 złota | 600 | 22 | 3 | tylko Królestwo Natury; Żywe drzewo Królestwa Natury: wolny, potężny, kruszy budynki |
| Topornik | 70 żywności, 20 złota, 45 żelaza | 165 | 12 | 3 | tylko Krasnoludy; Krępy krasnolud z dwuręcznym toporem: twardy i rąbie budynki |
| Berserker | 70 żywności, 30 złota, 30 żelaza | 140 | 12 | 1 | tylko Wikingowie; Wojownik w niedźwiedziej skórze: im bardziej ranny, tym mocniej bije (do +50%), nie zna strachu |
| Czarodziej | 70 żywności, 155 złota | 65 | 7 | 0 | Uczeń wieży magów: słaby w walce, ale sam rzuca czary zbadane w wieży (kula ognia, burza lodowa, leczenie, petryfikacja), gdy tylko jest okazja |
| Kapłan | 40 żywności, 80 złota | 60 | 0 | 0 | Leczy rannych w pobliżu; nie walczy |
| Chorąży | 60 żywności, 50 złota | 95 | 0 | 2 | Niesie chorągiew: wojsko w promieniu 7 kafelków traci morale o połowę wolniej, szybciej się zbiera i bije o 5% mocniej; sam nie walczy |
| Taran | 220 drewna, 60 żelaza | 650 | 30 | 6 | Kruszy bramy, mury i budynki; nie atakuje ludzi, odporny na strzały |
| Katapulta | 300 drewna, 120 złota, 80 żelaza | 260 | 30 | 2 | Miota głazy z daleka: burzy budynki i rani skupiska wojska |
| Wojownik (bohater) | 200 żywności, 150 złota, 50 żelaza | 420 | 18 | 4 | Bohater walczący w pierwszym szeregu |
| Mag (bohater) | 200 żywności, 200 złota | 260 | 14 | 1 | Bohater władający ogniem, lodem i leczeniem |
| Łowca (bohater) | 200 żywności, 150 złota, 50 drewna | 300 | 15 | 2 | Bohater-łucznik, przywołuje wilki |

| Budynek | Koszt | Rozmiar | Działanie |
|---|---|---|---|
| Dom | 60 drewna | 2×2 | +10 ludności |
| Farma | 60 drewna | 3×3 | niewyczerpana żywność |
| Magazyn | 80 drewna | 2×2 | punkt oddawania surowców |
| Koszary | 150 drewna, 50 kamienia | 3×3 | piechota, kusznicy, ninja, czarownicy |
| Stajnia | 175 drewna, 60 kamienia | 3×3 | jeźdźcy, rycerze |
| Zamek | 300 drewna, 250 kamienia | 3×3 | chłopi, przyjmuje surowce, +20 ludności |
| Targ | 150 drewna, 50 złota | 3×3 | handel surowcami, przedmioty dla bohatera |
| Mur | 5 kamienia za odcinek | 1×1 | stawiany przeciąganiem linii |
| Brama | 25 kamienia, 15 drewna | 1×1 | przepuszcza swoich i sojuszników; można ją wstawić w mur |

Limit: 1000 jednostek na gracza. Wszystkie liczby są w `src/sim/rules.ts`.

## Uruchomienie

```bash
npm install
npm run build      # tworzy dist/index.html: jeden samodzielny plik
npm run dev        # przebudowuje przy każdej zmianie
npm run typecheck
npm test           # symulacja bez przeglądarki: ekonomia, walka, mury, królobójstwo, mgła, Najazd, wydajność
```

Gotowy `dist/index.html` można otworzyć bezpośrednio w przeglądarce.

## Struktura

```
src/
  sim/                 wspólny rdzeń symulacji: bez DOM, pobiegnie też na serwerze
    rng.ts             deterministyczne liczby losowe
    noise.ts           szum simplex z seedem
    terrain.ts         typy terenu i obiektów
    mapgen.ts          generator map (kontynent, wyspy, ląd z jeziorami)
    world.ts           świat w chunkach 32×32, generowanych leniwie
    pathfinding.ts     A* (8 kierunków, uskoki > 1 poziomu nieprzechodnie)
    rules.ts           zasady i balans: koszty, statystyki, budynki
    missions.ts        misje: złoża, łowy na artefakt, kampania z celami
    legends.ts         pogłoski, pielgrzymki i krucjaty
    counters.ts        kto kogo bije (generowane przez npm run balance)
    game.ts            stan gry, tryby, komendy graczy, zbieranie, budowa, produkcja, walka, AI fal
  net/
    protocol.ts        wiadomości klient ↔ serwer, kodowanie migawek
  client/              tylko przeglądarka
    iso.ts             rzut izometryczny 2:1
    art.ts             bezszwowe tekstury terenu (po jednej na typ terenu)
    terrain.ts         teren w WebGL2: łagodne wzgórza, światło, przejścia, woda, piana, chmury
    sprites.ts         drzewa, złoża, jednostki (8 kierunków × 5 klatek), budynki
    renderer.ts        warstwa 2D nad terenem: obiekty, ozdoby, budynki, jednostki, efekty
    minimap.ts         minimapa w kształcie rombu
    session.ts         sesja lokalna i sieciowa (wspólny interfejs dla renderera i paneli)
    net.ts             połączenie WebSocket
    main.ts            sterowanie, lobby i pętla gry
  index.html           szablon strony i interfejs
server/
  main.ts              serwer meczowy: HTTP + WebSocket, pokoje, pętla gry
test/
  sim.test.ts          test symulacji uruchamiany w Node
tools/
  sprites/             modele .glb → arkusze sprite'ów (Chrome przez playwright-core)
  prerender/           próbka modeli składanych w kodzie i wspólne ustawienie kamery i światła
assets/
  models/              pliki .glb i manifest.json
  sprites/             wygenerowane arkusze (osadzane przy buildzie)
docs/
  modele-ai.md         instrukcja: narzędzia, licencje, prompty
```

## Grafika: modele KayKit

Postacie, szkielety Hordy, budynki, drzewa i skały pochodzą z darmowych paczek KayKit (CC0, Kay Lousberg).
Konie, korona króla, mury z bramami i grudki kruszców są modelowane kodem w tym samym stylu.
Gotowe arkusze sprite'ów leżą w `assets/sprites` i trafiają do gry przy `npm run build`. Żeby wyrenderować je od nowa:

```bash
bash tools/sprites/kaykit.sh        # pobiera modele z GitHuba do assets/models/kaykit
npm run sprites:kaykit              # renderuje arkusze (manifest: assets/models/manifest.kaykit.json)
npm run build
```

Własne modele (np. wygenerowane przez AI) też da się podpiąć tym torem: `docs/modele-ai.md`.

## Najważniejsze decyzje

- **Komendy zamiast bezpośrednich zmian.** Interfejs wysyła do `Game` komendy (`move`, `gather`, `build`, `train`…). W kroku 3 te same komendy pójdą przez sieć do serwera, który uruchomi ten sam `game.ts`.
- **Stały krok czasu.** Symulacja liczy 30 kroków na sekundę niezależnie od liczby klatek.
- **Mapa z seeda.** Każdy kafelek liczony jest niezależnie z seeda, więc świat powstaje kawałkami, dopiero gdy ktoś na niego spojrzy. Serwer w multiplayerze wyśle tylko seed i zmiany.
- **Teren w WebGL2, reszta w 2D.** Wysokość jest zapisana w narożnikach kafelków, więc teren tworzy łagodne
  zbocza zamiast schodków (miękkie tarasy dają płaskie wierzchowiny pod budowę). Shader miesza sąsiednie tereny
  z nieregularną granicą, oświetla zbocza tym samym słońcem co sprite'y (z przesadzoną rzeźbą, jak na mapie
  plastycznej), odsłania skałę na stromiznach, kładzie śnieg na szczytach, animuje wodę z pianą przy brzegu
  i przesuwa cienie chmur. Siatka chunka ma 4 poziomy szczegółowości zależne od zoomu.
- **Warstwa 2D nad terenem:** drzewa, złoża i ozdoby (trawa, kwiaty, kamyki, paprocie, trzciny, lilie wodne)
  wynikają z seeda, więc każdy gracz widzi to samo. Drzewa kołyszą się na wietrze, z kominów leci dym,
  spod stóp kurz, przy trafieniu iskry. Jednostki mają klatki marszu, postoju i akcji (cios, napięcie łuku, rąbanie).
  Przy dużym oddaleniu drzewa trafiają do gotowych obrazów chunków (LRU). Klawisz E wyłącza efekty.
- **Grafika zastępcza.** Gdy brak arkuszy sprite'ów, wszystko jest malowane kodem; arkusze podmieniają ją bez zmian w silniku.
- **Wydajność przy tysiącach jednostek.** A* na tablicach typowanych z budżetem węzłów na krok, wspólne trasy dla
  grup (jeden przywódca liczy drogę, reszta do niej dochodzi), siatka przestrzenna do szukania wrogów i rozpychania.
  2000 jednostek w marszu to ok. 3 ms na krok symulacji.

## Następne kroki

5. Ultra mapy w pełni: HPA*, flow fields, uproszczona symulacja odległych regionów.
6. Serwer świata i Wielka Wojna.
7. Korona.
