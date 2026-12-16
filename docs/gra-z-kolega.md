# Gra z kolegą przez internet (bez VPS)

## Najprościej: przez przeglądarkę

Nic nie trzeba instalować. Obaj otwieracie https://pabl0id.github.io/rts-isom/.

1. Ty: **Przez sieć**, w polu **Połączenie** wybierz **Przez przeglądarkę**, kliknij **Załóż pokój**.
2. W poczekalni kliknij **Zaproś kolegę**: telefon otworzy menu udostępniania, komputer skopiuje link (`…?dolacz=KOD`). Link widać też w polu pod przyciskiem. Wyślij go koledze **przed startem**: do trwającej gry nikt nowy już nie dołączy (wrócić może tylko gracz, który się rozłączył, pod tym samym imieniem).
3. Kolega otwiera link i od razu trafia do pokoju (albo wpisuje 4-literowy kod ręcznie). Poczekaj, aż jego imię pojawi się na liście graczy.
4. Ustawiasz tryb, mapę i tempo najazdów, potem **Rozpocznij grę**.

Twoja przeglądarka liczy grę, więc nie zamykaj tej karty i nie usypiaj komputera do końca meczu. Połączenie idzie wprost między wami (WebRTC). Darmowy pośrednik PeerJS tylko was ze sobą zapoznaje. W rzadkich sieciach (np. niektóre sieci komórkowe albo firmowe) bezpośrednie połączenie się nie uda. Wtedy użyj sposobu poniżej.

## Długa gra na kilka wieczorów

Grę sieciową można przerwać i dokończyć kiedy indziej, bez serwera i bez VPS. Zapis trzyma **każdy z graczy** w swojej przeglądarce, więc grę może wznowić którykolwiek z was.

- **Autozapis** co 2 minuty i zawsze, gdy ktoś się rozłączy. **Menu → Zapisz bieżącą grę** robi zapis ręczny (trzy miejsca, najstarszy jest nadpisywany). **Pobierz plik zapisu** zapisuje plik `.korona`, który można przenieść na inny komputer albo wysłać koledze.
- **Pauza** na górnym pasku wstrzymuje grę obu graczom (np. na obiad). Wznawia ten, kto kliknie **Wznów**.
- **Kolejna sesja:** Menu → Przez sieć → **Kontynuuj grę sieciową**. Gra zakłada pokój z ostatnim zapisem. Zaproś kolegę jak zwykle (link albo kod), a on wchodzi **pod tym samym imieniem co poprzednio** i wraca do swojej osady. Poczekalnia pokazuje miejsca z zapisu; ✓ oznacza, że gracz już jest. Potem **Wznów grę**. Inny zapis wybierzesz w poczekalni (**Kontynuuj z zapisu**) albo z listy zapisów w menu; plik `.korona` z grą sieciową wczytany przez **Wczytaj z pliku** też zakłada pokój.
- **Namiestnik:** jeśli kolegi nie ma (rozłączył się albo jeszcze nie doszedł), jego osadą zarządza komputer: zbiera, buduje, broni się, ale nie atakuje i nie wydaje punktów rozwoju. Gdy kolega dołączy tym samym kodem pokoju i tym samym imieniem, od razu przejmuje osadę z powrotem.

Nie ma w tym nic do konfigurowania. Ważne jest tylko to samo imię w obu sesjach.

## Korona w sesjach (od 0.64): świat na wiele wieczorów

Pełne zasady Korony (rody, ziemie z łańcuchem od stolicy, korona, sezon, chwała, tarcza, namiestnik z listem) bez serwera:
świat liczy się w przeglądarce gospodarza i stoi, gdy on wyjdzie.

1. Gospodarz zakłada pokój jak wyżej i w poczekalni wybiera kartę **Korona w sesjach** oraz liczbę rodów (4, 6 albo 8; mapa 512).
   Ludzie dostają rody po kolei, resztę prowadzi komputer. Przy 8 rodach gospodarz powinien grać z komputera.
2. **Rozpocznij grę.** Korona: 45% ziem trzymane łącznie przez godzinę gry; sezon trwa 16 h gry (6–7 wieczorów).
3. Na koniec wieczoru gospodarz klika **Menu → Zapisy → Zakończ wieczór**: raport w kronice, zapis u wszystkich, pauza.
4. Następnym razem **dowolny** z was: Menu → Przez sieć → **Kontynuuj Koronę** (albo plik `.korona` przez **Wczytaj z pliku**).
   Reszta dołącza kodem pod tym samym imieniem i wraca na swój ród; kto był nieobecny, dostaje list od namiestnika.
   Nowy gracz w poczekalni klika **Obejmij** przy wolnym rodzie (10 minut rozejmu ze wszystkimi).
5. Gdy ktoś ma nowszy zapis tego samego sezonu, poczekalnia to pokaże: wtedy niech on założy pokój.

Od 0.65:
- **Wspólne rządy:** w poczekalni **Dołącz do rodu** przy rodzie kolegi (w nowym sezonie przy dowolnym graczu, w kolejnych
  wieczorach, gdy ktoś z tego rodu jest w pokoju). Do 4 władców w rodzie: wspólne wojsko, budowle i skarbiec; skarbiec,
  dyplomację, wiarę i doktrynę prowadzi starszy rodu (najdawniejszy członek w grze). Każdy wraca na swój ród po imieniu;
  namiestnik przejmuje ród dopiero, gdy nie ma w grze nikogo z jego władców.
- **Spóźnieni:** kto dołączy kodem do trwającego wieczoru, najpierw ogląda grę, a w oknie Korony wybiera **Obejmij**
  (ród komputera: wojsko, budowle i skarbiec zostają, 10 minut rozejmu) albo **Dołącz do rodu** kolegi, który jest w grze.
  Nowy władca dostaje list „Witaj w rodzie”.
- **Zjednoczenie ludów** nie kończy sezonu: ród dostaje wpis w kronice i 150 chwały dla każdego grającego członka (raz w sezonie).

Test na jednym komputerze z lokalnym pośrednikiem: `npx peerjs --port 9000` i dwie karty z `?peer=localhost:9000`.

## Plan B: serwer na twoim komputerze i tunel Cloudflare

Serwer gry uruchamiasz na swoim komputerze, a darmowy tunel Cloudflare daje mu publiczny adres `https://…trycloudflare.com`. Nie trzeba konta, domeny ani przekierowania portów w routerze. Kolega niczego nie instaluje: otwiera link w przeglądarce, na komputerze albo na telefonie.

## Co jest potrzebne

- Komputer z Windows, macOS albo Linuksem, który zostanie włączony, dopóki gracie.
- [Node.js](https://nodejs.org) w wersji LTS (instalator „Next, Next, Finish”).
- To repozytorium: na GitHubie **Code → Download ZIP** i rozpakuj, albo `git clone https://github.com/pabl0iD/rts-isom.git`.

`npm install` nie jest potrzebne, bo serwer (`dist/server.cjs`) jest już zbudowany.

## Uruchomienie

**Windows:** kliknij dwa razy `graj-z-kolega.bat` w folderze gry.

**macOS i Linux:** w terminalu, w folderze gry:

```
npm run online
```

Po kilkunastu sekundach pojawi się ramka z linkiem, np. `https://lucky-river-1234.trycloudflare.com`. Za pierwszym razem pobiera się program `cloudflared` (ok. 30 MB), więc trwa to dłużej.

1. Wyślij link koledze; sam też go otwórz (albo `http://localhost:8080`).
2. Ty: **Przez sieć → Załóż grę**, wybierz tryb, mapę i opcje (możesz dodać komputerowego rywala).
3. Kolega: **Przez sieć**, wpisuje kod pokoju i klika **Dołącz**.
4. Klikasz **Start**.

Zamknięcie: `Ctrl+C` w oknie terminala. Przy każdym uruchomieniu link jest inny.

## Ta sama sieć Wi‑Fi

Jeśli siedzicie w jednym domu, tunel nie jest potrzebny: `npm start` (albo `node dist/server.cjs`) i kolega otwiera `http://<adres-IP-twojego-komputera>:8080`. Adres IP sprawdzisz poleceniem `ipconfig` (Windows) albo `ip addr` (Linux), zwykle wygląda jak `192.168.1.23`.

## Gdy coś nie działa

- **„Port jest zajęty”:** uruchom na innym porcie, np. `PORT=8090 npm run online` (w Windows: `set PORT=8090` i potem `npm run online`).
- **Tunel się nie uruchamia:** sprawdź internet albo zainstaluj `cloudflared` ręcznie ze strony Cloudflare i uruchom `cloudflared tunnel --url http://localhost:8080`.
- **Zacina się:** tunel dodaje kilkadziesiąt milisekund opóźnienia. Gospodarz powinien mieć przewodowy internet albo dobre Wi‑Fi, a mapy średnie działają płynniej niż ogromne.
- **Antywirus pyta o dostęp do sieci dla Node.js:** zezwól.

Na stałe, z własnym adresem, przyda się serwer VPS: zobacz [serwer-vps.md](serwer-vps.md).
