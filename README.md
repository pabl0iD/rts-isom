# Izometryczny RTS: prototyp (krok 3 z 7)

Przeglądarkowa strategia czasu rzeczywistego w rzucie izometrycznym, w ciepłym średniowiecznym stylu klasycznych RTS-ów.
Gotowe są:

- **krok 1, silnik:** proceduralne mapy z seeda (od 128×128 do 2048×2048), renderer izometryczny, jednostki w 8 kierunkach;
- **krok 2, rdzeń symulacji:** cztery surowce, zbieranie i odnoszenie, budowa, produkcja jednostek z limitem ludności, walka wręcz i na dystans, rozpychanie jednostek oraz prosty przeciwnik wysyłający fale ataku;
- **krok 3, gra przez sieć:** serwer meczowy z pokojami na kod, do 4 graczy, tryby Podbój i Bitwa, powrót do gry po rozłączeniu.

## Gra przez sieć

```bash
npm start          # albo: node dist/server.cjs   (nie wymaga npm install)
```

Serwer startuje na http://localhost:8080 (inny port: `PORT=9000 npm start`). Otwórz ten adres w przeglądarce,
w panelu „Nowa gra” wybierz „Przez sieć”, załóż pokój i podaj znajomym czteroliterowy kod.

- **Ta sama sieć (LAN):** znajomi otwierają `http://<adres-IP-twojego-komputera>:8080`.
- **Przez internet:** najprościej postawić serwer na VPS (wystarczy Node 18+ i plik `dist/server.cjs` z `dist/index.html`)
  albo wystawić lokalny port tunelem, np. `cloudflared tunnel --url http://localhost:8080`.
- **Tryby:** Podbój (pełna ekonomia, wygrywa ostatni gracz z budynkami lub wojskiem) i Bitwa (każdy dostaje 10 mieczników
  i 6 łuczników, wygrywa ostatnia armia).
- **Rozłączenie:** wejdź do tego samego pokoju pod tym samym imieniem, a wrócisz na swoje miejsce.

Serwer jest autorytatywny: liczy grę tym samym kodem `src/sim/game.ts`, przyjmuje od graczy tylko komendy
i 15 razy na sekundę rozsyła każdemu migawkę stanu. Klient wygładza ruch jednostek między migawkami.
Wersja opublikowana na claude.ai działa tylko w trybie z komputerem, bo strona artefaktu nie może łączyć się z innymi serwerami.

## Zasady (zestaw startowy)

| Jednostka | Koszt | Zdrowie | Atak | Pancerz | Uwagi |
|---|---|---|---|---|---|
| Chłop | 50 żywności | 40 | 3 | 0 | zbiera, buduje |
| Miecznik | 60 żywności, 20 złota | 95 | 9 | 2 | walczy wręcz |
| Łucznik | 40 drewna, 30 złota | 50 | 6 | 0 | zasięg 5, słaby na budynki |

| Budynek | Koszt | Rozmiar | Działanie |
|---|---|---|---|
| Dom | 50 drewna | 2×2 | +5 ludności |
| Farma | 60 drewna | 3×3 | niewyczerpana żywność |
| Magazyn | 80 drewna | 2×2 | punkt oddawania surowców |
| Koszary | 150 drewna, 50 kamienia | 3×3 | szkoli mieczników i łuczników |
| Ratusz | 300 drewna, 200 kamienia | 3×3 | szkoli chłopów, przyjmuje surowce, +10 ludności |

Wszystkie liczby są w `src/sim/rules.ts`. Wróg wysyła pierwszą falę po 3,5 minuty, potem co 2 minuty coraz większą.
Zwycięstwo: zniszcz wszystkie budynki i jednostki wroga.

## Uruchomienie

```bash
npm install
npm run build      # tworzy dist/index.html: jeden samodzielny plik
npm run dev        # przebudowuje przy każdej zmianie
npm run typecheck
npm test           # symulacja bez przeglądarki: ekonomia, budowa i walka na kilku mapach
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

## Modele 3D z AI

`npm run sprites` renderuje modele `.glb` z `assets/models` do arkuszy sprite'ów (8 kierunków, klatki animacji,
maska koloru drużyny), a `npm run build` osadza je w grze. Brakujące modele zastępuje grafika rysowana kodem.
Jakimi narzędziami generować, z jakimi promptami i na jakiej licencji: `docs/modele-ai.md`.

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
- **Grafika zastępcza.** Wszystko jest malowane kodem. Docelowe, prerenderowane sprite'y można podmienić bez zmian w silniku, bo kotwice i podział na kierunki zostają te same.

## Następne kroki

4. Najazd Hord w kooperacji.
5. Ultra mapy w pełni: HPA*, flow fields, uproszczona symulacja odległych regionów.
6. Serwer świata i Wielka Wojna.
7. Korona.
