# Korona na własnym serwerze (VPS) — krok po kroku, także z telefonu

Wszystko robisz w przeglądarce telefonu; terminal nie jest potrzebny. Serwer sam pobierze grę z GitHuba,
założy bazę danych, włączy HTTPS i będzie się sam aktualizował po każdej nowej wersji.

## Co będzie potrzebne

- konto u dostawcy serwerów; poniżej Hetzner Cloud (Niemcy/Finlandia, rozliczenie godzinowe z limitem miesięcznym),
- karta płatnicza albo PayPal do konta u dostawcy,
- opcjonalnie własna domena (bez niej gra dostanie darmowy adres `<numer-IP>.sslip.io`).

Wystarczy najmniejszy serwer z 2 rdzeniami i 4 GB pamięci (u Hetznera typ „CX22” albo jego obecny odpowiednik
z rodziny „Cost-Optimized”/„Shared vCPU”). Świat 1024×1024 z ośmioma rodami zajmuje na początku kilka procent
jednego rdzenia, a po rozwinięciu się rodów i wojen 35–60% rdzenia; drugi rdzeń zostaje na zwykłe mecze i bazę.

## Krok 1: konto

1. Otwórz w telefonie **console.hetzner.cloud** i załóż konto (e-mail, weryfikacja, dane do płatności).
2. Utwórz projekt, np. „Korona”.

## Krok 2: serwer, który sam się zainstaluje

1. W projekcie: **Servers → Add Server**.
2. **Location:** dowolna w Europie (np. Falkenstein albo Nuremberg).
3. **Image:** Ubuntu 24.04.
4. **Type:** najmniejszy z 2 vCPU i 4 GB RAM.
5. **SSH key:** najlepiej dodać (bezpieczniej niż hasło). Na telefonie można pominąć: Hetzner wyśle hasło roota
   e-mailem, a zapora ogranicza liczbę prób logowania. Do gry SSH nie jest potrzebne (awaryjnie jest **>_ Console** w panelu).
6. Rozwiń **Cloud config** i wklej dokładnie (trzy linijki):

   ```
   #cloud-config
   runcmd:
     - curl -fsSL https://raw.githubusercontent.com/pabl0iD/rts-isom/release/deploy/install.sh | bash
   ```

   Z własną domeną (musi już wskazywać rekordem A na adres serwera) ostatnia linijka wygląda tak:

   ```
     - curl -fsSL https://raw.githubusercontent.com/pabl0iD/rts-isom/release/deploy/install.sh | DOMAIN=gra.twojadomena.pl bash
   ```

7. **Create & Buy now.**

Instalacja trwa ok. 5–10 minut (system, Docker, zbudowanie gry, baza, certyfikat).

## Krok 3: wejście do gry

1. Skopiuj z panelu Hetznera adres IPv4 serwera, np. `91.98.12.34`.
2. Otwórz w telefonie **https://91-98-12-34.sslip.io** (kropki zamieniasz na myślniki).
   Jeśli strona jeszcze nie działa, odczekaj parę minut (pierwszy certyfikat HTTPS bywa opóźniony).
   Adres http://91.98.12.34 przekierowuje na ten właściwy.
3. W menu gry pojawi się zakładka **Korona**: wpisz imię i „Wejdź do świata”. Gotowe.
4. Na telefonie: menu przeglądarki → „Dodaj do ekranu głównego”, a gra działa jak aplikacja.

Gra pod GitHub Pages może też łączyć się z tym serwerem: link `https://pabl0id.github.io/rts-isom/?serwer=91-98-12-34.sslip.io`.

## Co serwer robi sam

- **Aktualizacje:** co 5 minut sprawdza gałąź `release` na GitHubie (zwykłe zmiany na `main` nie ruszają serwera).
  Nowa wersja najpierw się buduje; dopiero gdy budowanie się uda, gra jest podmieniana. Świat zapisuje się przed
  restartem, gracze tracą najwyżej kilkanaście sekund połączenia (gra sama łączy się ponownie). Gdyby nowa wersja
  nie wczytała zapisu świata, Korona się wstrzymuje (dane zostają), a zwykłe mecze działają dalej.
- **Zapis świata:** co 2 minuty do bazy PostgreSQL i przy każdym zatrzymaniu.
- **Kopie zapasowe:** codziennie o 4:17 cała baza do `/opt/korona-kopie` (14 ostatnich dni). To ten sam dysk:
  raz na jakiś czas warto pobrać plik kopii na własne urządzenie albo włączyć w panelu Hetznera „Backups”.
- **Zapora:** otwarte tylko porty 22 (SSH, z limitem prób), 80 (przekierowanie) i 443.
- **Dzienniki:** z limitem rozmiaru (kontenery) i rotacją (skrypty), żeby nie zapełniły dysku.

## Ustawienia (opcjonalnie)

Plik `/opt/korona/deploy/.env` na serwerze (zmiana wymaga konsoli: w panelu Hetznera przycisk **>_ Console** działa
w przeglądarce telefonu):

| Zmienna | Domyślnie | Znaczenie |
|---|---|---|
| `DOMAIN` | `<ip>.sslip.io` | adres gry z HTTPS |
| `KORONA_SIZE` | 1024 | rozmiar mapy świata (512, 1024, 2048) |
| `KORONA_DAYS` | 14 | długość sezonu w dniach |
| `KORONA_HOLD_H` | 12 | ile godzin ród musi utrzymać 45% ziem dla korony |
| `KORONA_BREAK_MIN` | 30 | przerwa między sezonami (minuty) |

Po zmianie: `cd /opt/korona/deploy && docker compose up -d`.

## Gdy coś nie działa

W konsoli serwera (panel Hetznera → **>_ Console**, logowanie jako root hasłem z e-maila):

- `cat /var/log/cloud-init-output.log | tail -40` — przebieg instalacji,
- `cd /opt/korona/deploy && docker compose ps` — czy działają `app`, `db`, `caddy`,
- `docker compose logs --tail 50 app` — dziennik gry,
- `docker compose logs --tail 50 caddy` — certyfikat HTTPS (przy adresie sslip.io pierwszy certyfikat
  bywa opóźniony; wtedy chwilowo działa adres http://IP).

Wklej mi to, co pokażą te polecenia, a naprawię.

## Odtworzenie z kopii

```
cd /opt/korona/deploy
docker compose stop app
docker compose exec -T db psql -U korona -d korona -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
gunzip -c /opt/korona-kopie/korona-RRRR-MM-DD.sql.gz | docker compose exec -T db psql -q -U korona -d korona
docker compose start app
```
