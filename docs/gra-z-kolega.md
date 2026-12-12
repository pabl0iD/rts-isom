# Gra z kolegą przez internet (bez VPS)

## Najprościej: przez przeglądarkę

Nic nie trzeba instalować. Obaj otwieracie https://pabl0id.github.io/rts-isom/.

1. Ty: **Przez sieć**, w polu **Połączenie** wybierz **Przez przeglądarkę**, kliknij **Załóż pokój**.
2. W poczekalni kliknij **Zaproś kolegę**: telefon otworzy menu udostępniania, komputer skopiuje link (`…?dolacz=KOD`). Link widać też w polu pod przyciskiem. Wyślij go koledze **przed startem**: do trwającej gry nikt już nie dołączy.
3. Kolega otwiera link i od razu trafia do pokoju (albo wpisuje 4-literowy kod ręcznie). Poczekaj, aż jego imię pojawi się na liście graczy.
4. Ustawiasz tryb, mapę i tempo najazdów, potem **Rozpocznij grę**.

Twoja przeglądarka liczy grę, więc nie zamykaj tej karty i nie usypiaj komputera do końca meczu. Połączenie idzie wprost między wami (WebRTC). Darmowy pośrednik PeerJS tylko was ze sobą zapoznaje. W rzadkich sieciach (np. niektóre sieci komórkowe albo firmowe) bezpośrednie połączenie się nie uda. Wtedy użyj sposobu poniżej.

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
