# Prerenderowane sprite'y (próbka)

Ta sama technika co w RTS-ach z około 2000 r., w tym w Tzarze: model 3D renderowany kamerą izometryczną
(2:1, kąt 30°) z jednym ciepłym słońcem z lewej góry, miękkim cieniem na przezroczystym gruncie
i zapisany jako zwykły sprite. Wynik ma ten sam format (`Sprite`: obraz + kotwica) i te same wymiary
co grafika malowana kodem w `src/client/sprites.ts`, więc można go podmienić bez zmian w silniku.

- `models.ts`: modele (drzewa, krzewy, złoża, 5 budynków, 3 jednostki w 8 kierunkach × 5 klatek) i renderowanie.
- `entry.ts`: udostępnia `window.prerender` na stronie.

```bash
npx esbuild tools/prerender/entry.ts --bundle --format=iife --outfile=tools/prerender/.bundle.js
```

Skrypt trzeba uruchomić w przeglądarce z WebGL (np. Playwright z Chrome). Docelowo narzędzie
zapisze arkusze sprite'ów (PNG + JSON) do `assets/`, a gra wczyta je zamiast grafiki malowanej kodem.
Modele z tej próbki to bryły złożone w kodzie; w docelowej wersji zastąpią je modele z Blendera
albo zamówione u grafika, renderowane tym samym ustawieniem kamery i światła.
