# Korona na własnym serwerze (VPS) — krok po kroku, także z telefonu

Wszystko robisz w przeglądarce telefonu; terminal nie jest potrzebny. Serwer sam pobierze grę z GitHuba,
założy bazę danych, włączy HTTPS i będzie się sam aktualizował po każdej nowej wersji.

## Co będzie potrzebne

- konto u dostawcy serwerów; poniżej Hetzner Cloud (Niemcy/Finlandia, rozliczenie godzinowe z limitem miesięcznym),
- karta płatnicza albo PayPal do konta u dostawcy,
- opcjonalnie własna domena (bez niej gra dostanie darmowy adres `<numer-IP>.sslip.io`).

Wystarczy najmniejszy serwer z 2 rdzeniami i 4 GB pamięci (u Hetznera typ „CX22” albo jego obecny odpowiednik
z rodziny „Cost-Optimized”/„Shared vCPU”). Świat 1024×1024 z ośmioma rodami zajmuje jeden rdzeń w kilkunastu procentach.

## Krok 1: konto

1. Otwórz w telefonie **console.hetzner.cloud** i załóż konto (e-mail, weryfikacja, dane do płatności).
2. Utwórz projekt, np. „Korona”.

## Krok 2: serwer, który sam się zainstaluje

1. W projekcie: **Servers → Add Server**.
2. **Location:** dowolna w Europie (np. Falkenstein albo Nuremberg).
3. **Image:** Ubuntu 24.04.
4. **Type:** najmniejszy z 2 vCPU i 4 GB RAM.
5. **SSH key:** można pominąć (Hetzner wyśle hasło roota e-mailem; do gry nie będzie potrzebne).
6. Rozwiń **Cloud config** i wklej dokładnie (trzy linijki):

   ```
   #cloud-config
   runcmd:
     - curl -fsSL https://raw.githubusercontent.com/pabl0iD/rts-isom/main/deploy/install.sh | bash
   ```

   Z własną domeną (musi już wskazywać rekordem A na adres serwera) ostatnia linijka wygląda tak:

   ```
     - curl -fsSL https://raw.githubusercontent.com/pabl0iD/rts-isom/main/deploy/install.sh | DOMAIN=gra.twojadomena.pl bash
   ```

7. **Create & Buy now.**

Instalacja trwa ok. 5–10 minut (system, Docker, zbudowanie gry, baza, certyfikat).

## Krok 3: wejście do gry

1. Skopiuj z panelu Hetznera adres IPv4 serwera, np. `91.98.12.34`.
2. Otwórz w telefonie **https://91-98-12-34.sslip.io** (kropki zamieniasz na myślniki).
   Jeśli strona jeszcze nie działa, odczekaj parę minut; awaryjnie gra jest też pod **http://91.98.12.34**.
3. W menu gry pojawi się zakładka **Korona**: wpisz imię i „Wejdź do świata”. Gotowe.
4. Na telefonie: menu przeglądarki → „Dodaj do ekranu głównego”, a gra działa jak aplikacja.

Gra pod GitHub Pages może też łączyć się z tym serwerem: link `https://pabl0id.github.io/rts-isom/?serwer=91-98-12-34.sslip.io`.

## Co serwer robi sam

- **Aktualizacje:** co 5 minut sprawdza GitHuba; nowa wersja = przebudowa gry. Świat zapisuje się przed restartem,
  gracze tracą najwyżej kilkanaście sekund połączenia (gra sama się łączy ponownie).
- **Zapis świata:** co 2 minuty do bazy PostgreSQL i przy każdym zatrzymaniu.
- **Kopie zapasowe:** codziennie o 4:17 cała baza do `/opt/korona-kopie` (14 ostatnich dni).
- **Zapora:** otwarte tylko porty 22 (SSH), 80 i 443.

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
