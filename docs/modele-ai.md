# Modele 3D z AI → sprite'y w grze

Gra renderuje modele 3D do sprite'ów tym samym ustawieniem kamery i światła co resztę grafiki
(rzut 2:1, słońce z lewej góry, miękki cień). Wystarczą pliki `.glb`: skrypt sam dopasuje skalę,
wyrenderuje 8 kierunków, klatki animacji i maskę koloru drużyny, a build osadzi arkusze w grze.
Czego nie podmienisz modelem, to zostaje narysowane kodem, więc modele można dodawać po jednym.

## Czym generować (stan na grudzień 2026)

| Narzędzie | Koszt | Licencja wyniku | Do czego |
|---|---|---|---|
| **TRELLIS** (Microsoft, Hugging Face Spaces) | darmowe, kolejka do GPU | model na licencji MIT | budynki, drzewa, skały: obraz → 3D |
| **Meshy**, plan darmowy | 100 kredytów/mies., 10 pobrań/mies. (Meshy 6 Lite) | CC BY 4.0: wolno komercyjnie, trzeba podać źródło | postacie: generowanie + automatyczny szkielet i animacje |

Nie używamy:
- **Tripo, plan darmowy:** wyniki tylko do użytku niekomercyjnego, prawa należą do Tripo.
- **Hunyuan3D (Tencent):** licencja wprost nie obejmuje Unii Europejskiej, Wielkiej Brytanii ani Korei Południowej.

TRELLIS działa najlepiej z obrazu (autorzy też to zalecają). Obraz wejściowy możesz narysować, złożyć
z własnych zdjęć albo wygenerować, ale sprawdź licencję generatora obrazów. Wynik musi być Twój lub wolny do użycia.

## Zasady, żeby modele pasowały do siebie i do gry

1. **Jeden styl dla wszystkich.** Do każdego promptu dopisz tę samą końcówkę stylu (niżej).
2. **Kolor drużyny = jaskrawa czerwień.** Skrypt zamienia nasycone czerwone piksele na barwy gracza
   (niebieski, czerwony, zielony, żółty). Czerwone mają być tylko chorągwie, tuniki i tarcze;
   **dachy i drewno w brązach lub szarościach**, inaczej też zmienią kolor.
   Ratusz i koszary dostają chorągiew automatycznie (`"flag": true`).
3. **Postacie w pozie T albo A, cała sylwetka.** Wtedy Meshy doda szkielet. W Meshy wygeneruj animacje:
   marsz (walk), postój (idle) i atak (attack); wyeksportuj jeden plik `.glb` z animacjami.
4. **Budynki na kwadratowej podstawie**, bez dużego terenu wokół; drzewa i skały pojedynczo, bez podłoża.

Końcówka stylu (po angielsku, generatory rozumieją ją lepiej):

> stylized medieval European game asset, hand-painted textures, warm natural colors, clean readable silhouette, single object centered, plain white background, no ground plane

## Lista modeli i prompty

| Plik | Narzędzie | Prompt (+ końcówka stylu) |
|---|---|---|
| `peasant.glb` | Meshy | medieval peasant man, straw hat, brown tunic with bright red sash, wood axe in right hand, full body, T-pose |
| `swordsman.glb` | Meshy | medieval swordsman, chainmail, steel nasal helmet, bright red tabard, round wooden shield, short sword, full body, T-pose |
| `archer.glb` | Meshy | medieval archer, bright red hood, green tunic, longbow, quiver on back, full body, T-pose |
| `townhall.glb` | TRELLIS | medieval stone town hall, square two-storey keep, dark brown wooden shingle roof, arched wooden door, small windows, compact square footprint |
| `barracks.glb` | TRELLIS | medieval barracks, stone base and timber upper floor, dark brown roof, weapon rack with spears by the wall, square footprint |
| `house.glb` | TRELLIS | small medieval half-timbered cottage, white plaster and dark timber beams, thatched straw roof, square footprint |
| `storehouse.glb` | TRELLIS | medieval wooden storehouse, vertical plank walls, dark grey roof, barrels and crates by the door, square footprint |
| `farm.glb` | TRELLIS | small square wheat field with straight furrows, golden ripe wheat, low wooden fence around, flat |
| `oak1.glb` … `oak3.glb` | TRELLIS | lush oak tree, dense round canopy, short thick trunk (każdy trochę inny) |
| `pine1.glb` … `pine3.glb` | TRELLIS | tall pine tree, layered dark green branches, straight trunk |
| `bush.glb` | TRELLIS | round green berry bush with red berries |
| `stone1.glb`, `stone2.glb` | TRELLIS | cluster of grey granite boulders |
| `gold1.glb`, `gold2.glb` | TRELLIS | cluster of grey rocks with shiny gold ore veins and nuggets |

To 19 modeli: 3 postacie z Meshy mieszczą się w darmowym limicie pobrań, reszta z TRELLIS.

## Jak dodać modele do gry

**Najprościej:** wrzuć pliki `.glb` do rozmowy z Claude, a on ułoży je, wyrenderuje i wyśle commit.

**Samodzielnie:**

```bash
# 1. pliki .glb do assets/models (nazwy jak w tabeli; inne nazwy wpisz w assets/models/manifest.json)
npm run sprites    # renderuje arkusze do assets/sprites (potrzebny zainstalowany Chrome)
npm run build      # osadza arkusze w dist/index.html
```

W `assets/models/manifest.json` można poprawić dla każdego modelu:
- `yaw`: obrót w stopniach, gdy model stoi bokiem albo tyłem (postacie mają patrzeć „do kamery” przy kierunku w dół);
- `height` (postacie, obiekty) i `fit` (budynki: jaka część podstawy ma być zajęta);
- `clips`: nazwy animacji w pliku (skrypt wypisuje, jakie znalazł);
- `team`: zakres barwy maski (`{"hue": [345, 15], "sat": 0.45}`) albo `null`, gdy model nie ma koloru drużyny;
- `flag`: automatyczna chorągiew drużyny na dachu;
- `hide` (postacie): siatki do ukrycia, np. zapasowa broń;
- `teamMeshes` (postacie): siatki w kolorze drużyny, np. peleryna (dokładniejsze niż zakres barwy);
- `teamFiles` (budynki): gotowe warianty w kolorach drużyn, w kolejności: niebieski, czerwony, zielony, żółty.

Przykład dla darmowych modeli KayKit (CC0) jest w `assets/models/manifest.kaykit.json`.

## Podawanie źródła

Modele z planu darmowego Meshy wymagają wzmianki. Dopisz je do `CREDITS.md`,
np. „Model created with Meshy – CC BY 4.0 License”. Przy TRELLIS (MIT) wzmianka nie jest wymagana, ale warto ją dodać.
