# Izometryczny RTS: prototyp silnika (krok 1 z 7)

Przeglądarkowa strategia czasu rzeczywistego w rzucie izometrycznym, w ciepłym średniowiecznym stylu klasycznych RTS-ów.
Ten etap to silnik: proceduralne mapy z seeda (od 128×128 do 2048×2048), renderer izometryczny, jednostki w 8 kierunkach i ruch po mapie.

## Uruchomienie

```bash
npm install
npm run build      # tworzy dist/index.html: jeden samodzielny plik
npm run dev        # przebudowuje przy każdej zmianie
npm run typecheck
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
    units.ts           jednostki, rozkazy marszu
  client/              tylko przeglądarka
    iso.ts             rzut izometryczny 2:1
    art.ts             proceduralne tekstury terenu i przejścia między nimi
    sprites.ts         drzewa, złoża, jednostki (8 kierunków × 5 klatek), ratusz
    renderer.ts        rysowanie, sortowanie głębi, obrazy chunków dla dalekiego zoomu
    minimap.ts         minimapa w kształcie rombu
    main.ts            sterowanie i pętla gry
  index.html           szablon strony i interfejs
```

## Najważniejsze decyzje

- **Mapa z seeda.** Każdy kafelek liczony jest niezależnie z seeda, więc świat powstaje kawałkami, dopiero gdy ktoś na niego spojrzy. Serwer w multiplayerze wyśle tylko seed i zmiany.
- **Dwa tryby renderowania.** Przy zoomie od 75% kafelki są rysowane na bieżąco (animowana woda, pełne zasłanianie). Przy mniejszym zoomie silnik używa gotowych obrazów chunków w skalach ×0.5, ×0.25 i ×0.125, budowanych po kilka na klatkę i trzymanych w pamięci podręcznej (LRU).
- **Zasłanianie.** Teren rysowany jest od tyłu do przodu; wzniesienia, za którymi stoi jednostka albo drzewo, są dorysowywane ponownie w kolejności głębi.
- **Grafika zastępcza.** Wszystko jest malowane kodem. Docelowe, prerenderowane sprite'y można podmienić bez zmian w silniku, bo kotwice i podział na kierunki zostają te same.

## Następne kroki

2. Rdzeń symulacji: ekonomia, budowa, walka.
3. Serwer meczowy (Colyseus) i tryby Bitwa oraz Podbój: pierwsza grywalna wersja.
4. Najazd Hord w kooperacji.
5. Ultra mapy w pełni: HPA*, flow fields, uproszczona symulacja odległych regionów.
6. Serwer świata i Wielka Wojna.
7. Korona.
