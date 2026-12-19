// 0.66: okno „Co nowego” / „Wróciliśmy”. Treści w jednym miejscu: nową wersję dopisuje się na górze listy NOWOSCI
// (wersja, nazwa, punkty ludzkim językiem). Okno pokazuje się raz, przy pierwszym uruchomieniu nowej wersji, z punktami
// ze wszystkich wersji od ostatnio widzianej (najwyżej MAX_PUNKTOW, najważniejsze wg `waga`). Nowy gracz okna nie widzi.

export interface Punkt {
  /** Znak przed tytułem (jeden znak, bez obrazków: działa bez sieci i na każdym telefonie). */
  ikona: string;
  tytul: string;
  opis: string;
  /** Gdy punktów jest więcej niż MAX_PUNKTOW, zostają te o większej wadze (domyślnie 1). */
  waga?: number;
}
export interface Wersja { v: string; nazwa: string; punkty: Punkt[]; }

/** Najnowsza wersja na górze. */
export const NOWOSCI: Wersja[] = [
  {
    v: '0.69.1', nazwa: 'Poprawiona zagroda',
    punkty: [
      { ikona: '⌂', tytul: 'Zagroda bez przenikania', opis: 'Zwierzęta i ludzie przy płocie nie znikają już pod ziemią zagrody ani nie przechodzą „przez” sztachety: każde przęsło płotu, stóg i beczka zasłaniają tylko to, co stoi za nimi. Zwierzęta trzymają się środka zagrody, a chłopi i wojsko obchodzą ją dookoła, chyba że idą do środka (na ubój albo do budowy).', waga: 2 },
    ],
  },
  {
    v: '0.69', nazwa: 'Czat, wydarzenia na mapie i alarmy',
    punkty: [
      { ikona: '★', tytul: 'Wydarzenia na minimapie', opis: 'Kupiec, skarb, bestia, pochód umarłych, ludy, pielgrzymi: każde wydarzenie zostawia znacznik na minimapie i chorągiewkę na mapie, dopóki trwa. Przycisk ★ przy minimapie otwiera listę z kierunkiem od stolicy; stuknięcie przenosi tam widok (na komputerze także klawisz Home). Nad stolicami widać imiona graczy.', waga: 3 },
      { ikona: '⚠', tytul: 'Alarmy, które widać', opis: 'Gdy cię atakują, krawędź ekranu mignie na czerwono, strzałka wskaże miejsce poza kadrem (stuknij, by tam przejść), a na minimapie rozejdą się czerwone kręgi. Brak surowców i zablokowany przycisk mają teraz różne dźwięki.', waga: 2 },
      { ikona: '✉', tytul: 'Historia czatu', opis: 'Przycisk „Czat” otwiera pole do pisania razem z wiadomościami z całej partii (ostatnie 50, z godziną gry). Dymki nad mapą wiszą teraz 30 sekund. Na przycisku widać, ile nowych wiadomości czeka, a na telefonie przy prawej krawędzi jest stała ikona czatu z licznikiem.', waga: 3 },
      { ikona: '!', tytul: 'Gotowe zwroty', opis: '„Atakuję!”, „Pomocy!”, „Wycofaj się”, „Uwaga, wróg!”, „Gotowe”, „Dzięki” jednym stuknięciem, do wszystkich albo tylko do sojuszników. Na komputerze także Alt+1…6, gdy czat jest otwarty.', waga: 2 },
      { ikona: '⌨', tytul: 'Pole nad klawiaturą, nic nie ginie', opis: 'Na telefonie pole wpisywania trzyma się nad klawiaturą ekranową. Gdy połączenie właśnie się odnawia, wiadomość nie przepada: w historii pojawia się „nie wysłano — brak połączenia”, a tekst zostaje w polu do ponownego wysłania.' },
    ],
  },
  {
    v: '0.68', nazwa: 'Balans w liczbach',
    punkty: [
      { ikona: '⌂', tytul: 'Sprawiedliwsze miejsca na start', opis: 'Na mapach od 192 pól gra sprawdza, czy każdy gród ma wokół podobnie dużo lądu, drewna i kruszców. Koniec ze startem na skrawku ziemi bez lasu, z którego nie dało się wygrać.', waga: 3 },
      { ikona: '⚖', tytul: 'Komputer nie posyła chłopów na rzeź', opis: 'Gdy bestie, umarli z Nawii albo najeźdźcy zabiją mu chłopa, komputer przez kilka minut omija to miejsce i drogę do niego. Wcześniej potrafił wysłać tam kilkudziesięciu chłopów jednego po drugim, więc grał słabiej, niż powinien.', waga: 2 },
      { ikona: '☠', tytul: 'Pochody z Nawii na zmianę', opis: 'Umarli z Nawii nie chodzą już zawsze na ten sam, najbliższy gród: gdy kilka rodów mieszka podobnie daleko, pochody idą na nie po kolei.' },
      { ikona: '⌕', tytul: 'Latopis w powiększeniu', opis: 'Stuknij stronicę latopisu, a otworzy się na cały ekran: rozsuń palce, żeby przybliżyć, przesuwaj palcem, stuknij, żeby zamknąć.' },
    ],
  },
  {
    v: '0.67', nazwa: 'Pamiątki po partii',
    punkty: [
      { ikona: '✎', tytul: 'Latopis po każdej wojnie', opis: 'Po skończonej grze (i po każdym wieczorze Korony w sesjach albo Wielkiej Wojny) dostajesz iluminowaną stronicę: najważniejsze zdarzenia z kroniki, rycinę świata z bitwami i wyprawami, pieśń gęślarza i imiona godnych pamięci.', waga: 3 },
      { ikona: '▣', tytul: 'Kadry wielkich chwil i Album', opis: 'Gra sama zapamiętuje kadry z upadku grodów, wielkich bitew i zwycięstwa. Latopisy i kadry trafiają do Albumu (Menu albo Kronika → Album), a „Udostępnij” wysyła stronicę jako obrazek.', waga: 2 },
    ],
  },
  {
    v: '0.66', nazwa: 'Powrót i zapisy',
    punkty: [
      { ikona: '▶', tytul: 'Kontynuuj jednym stuknięciem', opis: 'Menu od razu proponuje ostatnią grę. Autozapisy są trzy, co ok. 10 minut gry, z opisem, więc łatwo cofnąć się o kawałek.', waga: 2 },
      { ikona: '✓', tytul: 'Zapisy bezpieczniejsze', opis: 'Zapisy z dawnych wersji gry dalej się wczytują, a przeglądarka trzyma je w trwałym miejscu. W Zapisach widać, ile zajmują.' },
    ],
  },
  {
    v: '0.65', nazwa: 'Korona w sesjach, część 2',
    punkty: [
      { ikona: '⚑', tytul: 'Wspólne rody i dołączanie w trakcie', opis: 'Kilku znajomych może rządzić jednym rodem: wspólne wojsko, budowle i skarbiec. Kto się spóźni, dołącza w trakcie wieczoru i obejmuje wolny ród albo wchodzi do rodu kolegi.', waga: 2 },
    ],
  },
  {
    v: '0.64', nazwa: 'Korona w sesjach',
    punkty: [
      { ikona: '♛', tytul: 'Korona w sesjach', opis: 'Pełna Korona z kolegami bez serwera: jeden świat na kilka wieczorów. Każdy ma zapis, a następny wieczór może zacząć dowolny z was („Kontynuuj Koronę”).', waga: 3 },
    ],
  },
  {
    v: '0.63', nazwa: 'Sól i trofea',
    punkty: [
      { ikona: '◆', tytul: 'Sól i trofea', opis: 'Żupy solne do zajęcia, sól potrzebna do późnych epok. Trofea zdobyte wyprawą, na mapie albo przez uczonych otwierają cztery badania zwieńczające. Doszedł też trebusz.', waga: 2 },
    ],
  },
  {
    v: '0.62', nazwa: 'Drzewo badań i Biblioteka',
    punkty: [
      { ikona: '✎', tytul: 'Nowe drzewo badań i Biblioteka', opis: 'Biblioteka i skrybowie piszą księgi, a bez ksiąg nie wejdziesz w późne epoki. Badań jest dużo więcej, niektóre to wybór „albo–albo”.', waga: 3 },
    ],
  },
  {
    v: '0.61', nazwa: 'Drzewa i Poczet bohaterów',
    punkty: [
      { ikona: '❖', tytul: 'Poczet bohaterów', opis: 'Bohaterowie i weterani mają karty z portretem i czynami. Polegli trafiają do Pocztu (Kronika → Poczet), a kartę możesz udostępnić jako obrazek.', waga: 2 },
    ],
  },
];

export const MAX_PUNKTOW = 6;
/** Klucz w localStorage: ostatnia wersja, której nowości gracz widział. */
export const KLUCZ = 'korona.widziana';
/** Gracz sprzed 0.66 (nie ma jeszcze klucza): nowości od tej wersji, czyli to, co przyszło w czasie przerwy. */
export const PRZED_PRZERWA = '0.60';

/** Porównanie wersji „0.63.1” i „0.64” po liczbach (bez trzeciej liczby = 0). */
export function cmpVer(a: string, b: string): number {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}

export interface Okno { tytul: string; pod: string; punkty: Punkt[]; }

/**
 * Co pokazać: `seen` to ostatnio widziana wersja (null: brak klucza), `returning` — czy to ktoś, kto już grał
 * (ustawienia, zapisy, imię w sieci). Nowy gracz i ta sama wersja: nic.
 */
export function coNowego(current: string, seen: string | null, returning: boolean): Okno | null {
  if (seen === null && !returning) return null;
  const from = seen ?? PRZED_PRZERWA;
  if (cmpVer(current, from) <= 0) return null;
  // wersja „0.66.0” widzi wpis „0.66”; wpisy nowsze od bieżącej wersji (dopisane z wyprzedzeniem) czekają
  const wersje = NOWOSCI.filter(w => cmpVer(w.v, from) > 0 && cmpVer(w.v, current) <= 0);
  if (!wersje.length) return null;
  const all = wersje.flatMap((w, wi) => w.punkty.map((p, pi) => ({ p, k: wi * 100 + pi })));
  const pick = all.length <= MAX_PUNKTOW ? all : [...all].sort((a, b) => (b.p.waga ?? 1) - (a.p.waga ?? 1) || a.k - b.k).slice(0, MAX_PUNKTOW).sort((a, b) => a.k - b.k);
  const przerwa = !seen || wersje.length > 2;
  return {
    tytul: przerwa ? 'Wróciliśmy!' : `Co nowego w ${wersje[0].v}`,
    pod: przerwa
      ? `Korona ${current}${cmpVer(current, '0.67') < 0 ? ' po zimowej przerwie' : ''}. ${seen ? `Od twojej ostatniej wizyty (wersja ${seen})` : 'Od twojej ostatniej wizyty'} doszło sporo, oto najważniejsze:`
      : `Wersja ${current}: ${wersje.map(w => w.nazwa).join(', ')}.`,
    punkty: pick.map(x => x.p),
  };
}
