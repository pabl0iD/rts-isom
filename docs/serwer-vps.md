# Serwer gry na VPS: krok po kroku

Ta instrukcja stawia serwer meczowy na wynajętym serwerze (VPS), tak żeby znajomi mogli grać z dowolnego miejsca pod adresem w rodzaju `https://korona.twojadomena.pl`. Zajmie to około 30–45 minut.

Serwer jest mały: jeden proces Node.js serwuje stronę gry i prowadzi mecze przez WebSocket. Mecz na mapie średniej z kilkoma setkami jednostek zajmuje kilka procent jednego rdzenia. Na start wystarczy najtańszy VPS.

## 1. Wybierz i kup VPS

Wystarczy 1 vCPU, 1–2 GB RAM, Ubuntu 24.04 LTS i lokalizacja w Europie (mniejsze opóźnienia). Przykładowi dostawcy:

| Dostawca | Najtańszy pasujący plan | Uwagi |
|---|---|---|
| Hetzner Cloud (Niemcy, Finlandia) | CX22, ok. 4–5 € / mies. | Dobry stosunek ceny do mocy, płatność kartą |
| OVHcloud (Polska, Francja) | VPS Starter / Value | Serwerownie w Warszawie, faktura po polsku |
| Mikr.us (Polska) | Mikrus 2.x / 3.x | Bardzo tani, ale część planów ma współdzielone IPv4 (porty przekierowane): wtedy łatwiej użyć wariantu z Caddy i domeny od Mikrusa |

Ceny sprawdź na stronach dostawców, bo się zmieniają. Przy zakładaniu serwera wybierz **Ubuntu 24.04** i dodaj swój **klucz SSH** (instrukcja u dostawcy: zwykle `ssh-keygen` na swoim komputerze i wklejenie zawartości `~/.ssh/id_ed25519.pub`).

Po utworzeniu dostaniesz adres IP serwera, np. `203.0.113.10`.

## 2. Domena (zalecana)

Przeglądarki wymagają HTTPS do części funkcji, a z domeną certyfikat zrobi się sam. Masz dwie drogi:

- **Własna domena** (np. z OVH, nazwa.pl, Cloudflare): w panelu DNS dodaj rekord `A` o nazwie `korona` wskazujący na IP serwera. Adres gry: `korona.twojadomena.pl`.
- **Bez kupowania domeny**: użyj darmowej nazwy z IP, np. `203-0-113-10.sslip.io` (sslip.io zamienia nazwę na adres IP). To działa od razu, bez konfiguracji.

## 3. Pierwsze logowanie i zabezpieczenie

Na swoim komputerze:

```bash
ssh root@203.0.113.10
```

Na serwerze:

```bash
# aktualizacje
apt update && apt upgrade -y
# osobny użytkownik dla gry (bez uprawnień administratora)
adduser --disabled-password --gecos "" korona
# zapora: tylko SSH i strona WWW
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw --force enable
```

## 4. Node.js i gra

```bash
# Node.js 22 LTS z oficjalnego repozytorium NodeSource
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs git

# kod gry
su - korona -c "git clone https://github.com/pabl0iD/rts-isom.git ~/rts-isom"
su - korona -c "cd ~/rts-isom && npm ci && npm run build"
```

Sprawdź ręcznie, czy rusza:

```bash
su - korona -c "cd ~/rts-isom && PORT=8080 node dist/server.cjs"
```

Powinieneś zobaczyć „Serwer gry działa: http://localhost:8080”. Zatrzymaj go klawiszami Ctrl+C.

## 5. Uruchamianie automatyczne (systemd)

Utwórz plik `/etc/systemd/system/korona.service`:

```ini
[Unit]
Description=Korona – serwer gry
After=network.target

[Service]
User=korona
WorkingDirectory=/home/korona/rts-isom
Environment=PORT=8080
ExecStart=/usr/bin/node dist/server.cjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

Włącz go:

```bash
systemctl daemon-reload
systemctl enable --now korona
systemctl status korona      # powinno być „active (running)”
journalctl -u korona -f      # dziennik serwera na żywo (wyjście: Ctrl+C)
```

Serwer startuje teraz sam po restarcie maszyny i podnosi się po awarii.

## 6. HTTPS przez Caddy

Caddy sam pobiera i odnawia certyfikat Let's Encrypt oraz przekazuje połączenia WebSocket do gry.

```bash
apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install -y caddy
```

Zawartość `/etc/caddy/Caddyfile` (podstaw swoją domenę albo nazwę sslip.io):

```
korona.twojadomena.pl {
    encode gzip
    reverse_proxy localhost:8080
}
```

```bash
systemctl reload caddy
```

Otwórz `https://korona.twojadomena.pl`. Gra sama ustawi adres serwera na `wss://korona.twojadomena.pl/ws`, więc znajomym wystarczy podać ten link i kod pokoju.

### Strona z GitHub Pages zamiast z serwera

Grę można też otwierać z GitHub Pages, a serwer zostawić tylko do meczów. Wtedy znajomym wysyłasz link
`https://pabl0id.github.io/rts-isom/?serwer=korona.twojadomena.pl`. Serwer musi mieć HTTPS (punkt 6), bo strona z Pages
łączy się tylko przez `wss://`.

## 7. Aktualizacja gry

Po nowych zmianach w repozytorium:

```bash
su - korona -c "cd ~/rts-isom && git pull && npm ci && npm run build"
systemctl restart korona
```

Restart przerywa trwające mecze, więc rób go, gdy nikt nie gra.

## 8. Gdy coś nie działa

| Objaw | Co sprawdzić |
|---|---|
| Strona się nie otwiera | `systemctl status caddy korona`; czy rekord DNS wskazuje na właściwe IP (`ping korona.twojadomena.pl`); czy zapora wpuszcza porty 80 i 443 (`ufw status`) |
| Strona działa, ale „Nie można połączyć z serwerem” | Adres serwera w oknie gry powinien zaczynać się od `wss://` i kończyć na `/ws`; `curl http://localhost:8080/health` na serwerze powinien zwrócić „ok” |
| Certyfikat się nie wydaje | Caddy potrzebuje otwartego portu 80 i poprawnego DNS; dziennik: `journalctl -u caddy -n 50` |
| Gra przycina przy wielu jednostkach | `htop` pokaże obciążenie; mecze na mapach ultra z tysiącami jednostek wymagają mocniejszego planu (2 vCPU) |

## Wariant bez VPS: tymczasowy tunel z własnego komputera

Do jednorazowej gry ze znajomymi możesz zamiast VPS uruchomić serwer u siebie (`npm start`) i wystawić go tunelem, np. `cloudflared tunnel --url http://localhost:8080` (darmowy Cloudflare Tunnel daje adres `https://…trycloudflare.com`). Działa, dopóki twój komputer jest włączony.
