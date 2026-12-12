# Korona: izometryczny RTS (krok 4 z 7, wersja 0.6)

Przeglądarkowa strategia czasu rzeczywistego w rzucie izometrycznym, w stylu Tzara: Ciężaru Korony.
Gotowe są:

- **krok 1, silnik:** proceduralne mapy z seeda (od 128×128 do 2048×2048), teren w WebGL2, jednostki w 8 kierunkach;
- **krok 2, rdzeń symulacji:** ekonomia, budowa, produkcja, walka wręcz i na dystans;
- **krok 3, gra przez sieć:** serwer meczowy z pokojami na kod, do 4 graczy, powrót po rozłączeniu;
- **krok 4, Najazd Hord:** do 4 graczy razem odpiera fale szkieletów nadciągające z krańców mapy.

W poprzedniej iteracji doszły: trzy frakcje, żelazo, jazda, mury i bramy, mgła wojny, królobójstwo, limit 1000 jednostek,
klasyczny dolny pasek, sterowanie dotykiem, czat, dźwięk i muzyka, grafika z modeli KayKit (CC0).

W tej iteracji (0.6):

- **Komputerowy przeciwnik w Podboju i Bitwie:** 1–3 rywali na poziomie Łatwym, Średnim albo Trudnym. Komputer gra
  uczciwie, tymi samymi rozkazami co człowiek: zbiera, buduje, szkoli, bada, handluje, rzuca czary bohaterem
  i atakuje falami; po kilkunastu minutach rusza wszystkim, co ma, więc mecz trwa ok. 15–20 minut.
- **Krasnoludy:** piąta frakcja z Topornikiem (krępy krasnolud z dwuręcznym toporem, rąbie budynki) i szybszym o 25% wydobyciem.
- **Targ:** kupno i sprzedaż surowców za złoto; ceny rosną z popytem, spadają z podażą i wracają powoli do normy.
- **Bohaterowie:** Wojownik, Mag i Łowca, jeden naraz na gracza (z Zamku). Mają 10 poziomów, manę i po trzy czary
  (okrzyk bojowy, wir ostrzy, szarża; kula ognia, leczenie, burza lodowa; salwa, celny strzał, zew watahy).
  Noszą do 4 przedmiotów: z Targu albo z pokonanych bestii; po śmierci bohatera przedmioty zostają na ziemi.
- **Pogoda:** deszcz, śnieg i mgła co dwie i pół minuty: krótszy wzrok i zasięg strzelców, wolniejszy marsz,
  inne plony. Widać ją na ekranie, słychać deszcz i wiatr.
- **Telefon:** przycisk „Wstecz” otwiera menu zamiast wychodzić z gry; grę można zainstalować jak aplikację
  (pełny ekran, działa bez internetu).

W wersji 0.5: zapis gry, hodowla, 13 technologii, awanse, Królestwo Natury, bestie i artefakty, dyplomacja, cykl dobowy.

## Tryby gry

| Tryb | Gdzie | Gracze | Cel |
|---|---|---|---|
| Obrona przed falami | z komputerem | 1 | przetrwaj fale z obozu wroga i zniszcz go |
| Najazd Hord | z komputerem lub przez sieć | 1–4 razem | przetrwajcie wszystkie fale Hordy (3–30, domyślnie 12); co piąta fala ma olbrzyma |
| Podbój | z komputerem lub przez sieć | 1–4 ludzi + 0–3 komputerów | każdy na każdego, pełna ekonomia |
| Bitwa | z komputerem lub przez sieć | 1–4 ludzi + 0–3 komputerów | same armie, szybki mecz |

**Królobójstwo** (Podbój, Bitwa): każdy ma króla; jego śmierć to koniec gry dla właściciela.
**Mgła wojny:** nieodkryty teren jest czarny, odkryty przygaszony, a wrogów widać tylko w zasięgu wzroku twoich
jednostek i budynków. Sojusznicy w Najeździe dzielą widok. W grze sieciowej mgłę liczy serwer i nie wysyła
wrogów, których gracz nie widzi.

## Gra w przeglądarce: GitHub Pages

Każde wypchnięcie na `main` publikuje grę pod adresem **https://pabl0id.github.io/rts-isom/**
(workflow `.github/workflows/pages.yml`). Jednorazowo trzeba to włączyć: *Settings → Pages → Build and deployment →
Source: GitHub Actions*.

GitHub Pages serwuje tylko pliki, więc sama strona daje grę z komputerem (Obrona, Najazd w pojedynkę). Do gry
przez sieć potrzebny jest serwer meczowy z HTTPS (instrukcja: [docs/serwer-vps.md](docs/serwer-vps.md)). Stronę z Pages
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
| Chłop | 50 żywności | 40 | 3 | 0 | zbiera, buduje |
| Miecznik | 60 żywności, 25 żelaza | 95 | 9 | 2 | piechota |
| Kusznik | 45 drewna, 20 żelaza | 55 | 8 | 0 | zasięg 5,5, słaby na budynki |
| Jeździec | 80 żywności, 40 złota, 20 żelaza | 125 | 8 | 1 | szybki, ×1,5 obrażeń strzelcom |
| Rycerz | 100 żywności, 60 złota, 50 żelaza | 210 | 14 | 4 | tylko Europejczycy |
| Ninja | 70 żywności, 50 złota | 75 | 15 | 0 | tylko Azjaci |
| Czarownik | 50 żywności, 90 złota | 50 | 11 | 0 | tylko Arabowie, czar rani wszystkich przy celu |
| Topornik | 70 żywności, 20 złota, 45 żelaza | 150 | 13 | 3 | tylko Krasnoludy, ×1,5 obrażeń budynkom |
| Wojownik (bohater) | 200 żywności, 150 złota, 50 żelaza | 420 | 18 | 4 | okrzyk bojowy, wir ostrzy, szarża |
| Mag (bohater) | 200 żywności, 200 złota | 260 | 14 | 1 | kula ognia, leczenie, burza lodowa |
| Łowca (bohater) | 200 żywności, 150 złota, 50 drewna | 300 | 15 | 2 | salwa, celny strzał, zew watahy |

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
