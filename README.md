# Izometryczny RTS: prototyp (krok 2 z 7)

Przeglądarkowa strategia czasu rzeczywistego w rzucie izometrycznym, w ciepłym średniowiecznym stylu klasycznych RTS-ów.
Gotowe są:

- **krok 1, silnik:** proceduralne mapy z seeda (od 128×128 do 2048×2048), renderer izometryczny, jednostki w 8 kierunkach;
- **krok 2, rdzeń symulacji:** cztery surowce, zbieranie i odnoszenie, budowa, produkcja jednostek z limitem ludności, walka wręcz i na dystans, rozpychanie jednostek oraz prosty przeciwnik wysyłający fale ataku.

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
    game.ts            stan gry, komendy graczy, zbieranie, budowa, produkcja, walka, AI fal
  client/              tylko przeglądarka
    iso.ts             rzut izometryczny 2:1
    art.ts             proceduralne tekstury terenu i przejścia między nimi
    sprites.ts         drzewa, złoża, jednostki (8 kierunków × 5 klatek), budynki
    renderer.ts        rysowanie, sortowanie głębi, obrazy chunków dla dalekiego zoomu
    minimap.ts         minimapa w kształcie rombu
    main.ts            sterowanie i pętla gry
  index.html           szablon strony i interfejs
test/
  sim.test.ts          test symulacji uruchamiany w Node
```

## Najważniejsze decyzje

- **Komendy zamiast bezpośrednich zmian.** Interfejs wysyła do `Game` komendy (`move`, `gather`, `build`, `train`…). W kroku 3 te same komendy pójdą przez sieć do serwera, który uruchomi ten sam `game.ts`.
- **Stały krok czasu.** Symulacja liczy 30 kroków na sekundę niezależnie od liczby klatek.
- **Mapa z seeda.** Każdy kafelek liczony jest niezależnie z seeda, więc świat powstaje kawałkami, dopiero gdy ktoś na niego spojrzy. Serwer w multiplayerze wyśle tylko seed i zmiany.
- **Dwa tryby renderowania.** Przy zoomie od 75% kafelki są rysowane na bieżąco (animowana woda, pełne zasłanianie). Przy mniejszym zoomie silnik używa gotowych obrazów chunków w skalach ×0.5, ×0.25 i ×0.125, budowanych po kilka na klatkę i trzymanych w pamięci podręcznej (LRU).
- **Zasłanianie.** Teren rysowany jest od tyłu do przodu; wzniesienia, za którymi stoi jednostka albo drzewo, są dorysowywane ponownie w kolejności głębi.
- **Grafika zastępcza.** Wszystko jest malowane kodem. Docelowe, prerenderowane sprite'y można podmienić bez zmian w silniku, bo kotwice i podział na kierunki zostają te same.

## Następne kroki

3. Serwer meczowy (Colyseus) i tryby Bitwa oraz Podbój: pierwsza grywalna wersja.
4. Najazd Hord w kooperacji.
5. Ultra mapy w pełni: HPA*, flow fields, uproszczona symulacja odległych regionów.
6. Serwer świata i Wielka Wojna.
7. Korona.
