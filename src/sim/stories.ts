// Historie ludów niezależnych: łańcuchy zadań z wyborami. Każdy krok to opowieść w kronice,
// czasem cel do wykonania (poseł, potwór, eskorta, wyprawa po zioła), a potem karta decyzji.
// Tekst ma wstawki {lud}, {wodz} i {gracz}; klient wypełnia je tak samo jak serwer.
import type { Game } from './game';
import type { Nation, Nations, QuestState } from './nations';
import { REP_ALLY, REP_HOSTILE } from './nations';
import { Cost, UNITS, UnitType } from './rules';

export interface StoryCtx { g: Game; N: Nation; team: number; q: QuestState; nations: Nations; }
export interface OptionDef {
  label: string;
  /** Krótki opis skutku na karcie. */
  info: string;
  cost?: Cost;
  when?: (c: StoryCtx) => boolean;
  /** Skutek wyboru; zwraca następny krok albo null (koniec historii). */
  go: (c: StoryCtx) => string | null;
}
export interface StepDef {
  title: string;
  text: string;
  /** Cel przed kartą decyzji: poseł (visit), pokonanie (kill), eskorta (escort). */
  goal?: 'visit' | 'kill' | 'escort';
  goalText?: string;
  doneText?: string;
  limit?: number;
  setup?: (c: StoryCtx) => void;
  done?: (c: StoryCtx) => void;
  fail?: (c: StoryCtx) => string | null;
  options: OptionDef[];
}
export interface Story { start: string; steps: Record<string, StepDef>; }

export function fillText(s: string, N: { name: string; leader: string }, player: string): string {
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  return s.replace(/\{Wodz\}/g, cap(N.leader)).replace(/\{wodz\}/g, N.leader).replace(/\{lud\}/g, N.name).replace(/\{gracz\}/g, player);
}

// ---------- pomocnicy ----------

const rep = (c: StoryCtx, d: number, why: string) => c.nations.change(c.g, c.N, c.team, d, why);
const repAtLeast = (c: StoryCtx, v: number, why: string) => rep(c, Math.max(0, v - c.N.rep[c.team]), why);
const res = (c: StoryCtx, r: Cost) => { const P = c.g.players[c.team]; for (const [k, v] of Object.entries(r)) P.res[k as keyof Cost] += v!; };
/** Jednostki ludu przechodzą na służbę gracza (albo nowe, gdy ludowi zabrakło). */
function join(c: StoryCtx, type: UnitType, n: number) {
  const free = c.g.units.filter(u => u.team === c.N.team && u.type === type && u.hp > 0 && !c.q.units.includes(u.id)).slice(0, n);
  for (const u of free) c.g.transfer(u, c.team);
  const home = c.g.homeOf(c.team);
  if (free.length < n && home) c.g.spawnUnits(c.team, home[0], home[1], [[type, n - free.length]]);
  c.g.story(c.team, `${n} × ${UNITS[type].name} ${n > 1 ? 'dołączają' : 'dołącza'} do twoich wojsk`, c.N.team);
}
const army = (g: Game, team: number) => g.units.filter(u => u.team === team && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil).length;

// ---------- Słowianie ----------

const slowianie: Story = {
  start: 'wiec',
  steps: {
    wiec: {
      title: 'Wiec pod świętym dębem',
      text: 'Gońcy przynoszą wieść: {wodz} zwołał wiec pod dębem Peruna. Starszyzna ({lud}) radzi, czy przybysze są druhami, czy wrogami. Kniaź prosi, by twój poseł stanął przed wiecem w jego grodzie.',
      goal: 'visit', goalText: 'Wyślij dowolną jednostkę do grodu ({lud})', limit: 600,
      doneText: 'Twój poseł staje przed wiecem. Starcy milkną, a {wodz} czeka na twoje słowo.',
      setup: c => { c.q.spot = [c.N.x, c.N.y + 3]; },
      fail: c => { rep(c, -10, 'nie przysłałeś posła na wiec'); return null; },
      options: [
        { label: 'Złóż dary na ołtarzu Peruna', info: 'reputacja +20', cost: { food: 150, gold: 50 }, go: c => { rep(c, 20, 'złożyłeś dary Perunowi'); return 'olbrzym'; } },
        {
          label: 'Zażądaj daniny w zamian za pokój', info: 'tylko z silnym wojskiem: +250 żywności, reputacja −30, gniew kniazia',
          when: c => army(c.g, c.team) >= Math.max(6, army(c.g, c.N.team) * 1.5),
          go: c => { res(c, { food: 250 }); rep(c, -30, 'zażądałeś od nas daniny'); return 'zemsta'; },
        },
        { label: 'Zapewnij o pokoju, bez darów', info: 'reputacja +5', go: c => { rep(c, 5, 'twój poseł mówił o pokoju'); return 'olbrzym'; } },
      ],
    },
    olbrzym: {
      title: 'Olbrzym z kurhanu',
      text: 'W starym kurhanie zbudził się kamienny olbrzym. Tratuje pola i porywa owce, a wojowie kniazia nie dają mu rady. Kto go powali, temu {wodz} odda, czego zażąda.',
      goal: 'kill', goalText: 'Pokonaj olbrzyma z kurhanu i jego wilki', limit: 900,
      doneText: 'Olbrzym rozsypał się w gruz. W grodzie płoną ogniska na twoją cześć.',
      setup: c => {
        const p = c.g.spotNear(c.N.x, c.N.y, 12, 20) ?? [c.N.x + 12, c.N.y];
        c.q.spot = p;
        const g = c.g.spawnUnits(c.g.beastTeam >= 0 ? c.g.beastTeam : c.N.team, p[0], p[1], [['golem', 1], ['wolf', 2]]);
        for (const u of g) { u.hx = p[0]; u.hy = p[1]; if (u.type === 'golem') { u.maxHp = Math.round(u.maxHp * 1.3); u.hp = u.maxHp; } }
        c.q.units = g.map(u => u.id);
      },
      fail: c => { rep(c, -5, 'olbrzym wciąż pustoszy nasze pola'); return null; },
      options: [
        { label: 'Niech trzech wojów pójdzie ze mną', info: '3 × Wój na twojej służbie, reputacja +15', go: c => { join(c, 'woj', 3); rep(c, 15, 'pokonałeś olbrzyma z kurhanu'); return 'postrzyzyny'; } },
        { label: 'Wolę miód, zboże i futra', info: '+200 żywności, +150 drewna, reputacja +15', go: c => { res(c, { food: 200, wood: 150 }); rep(c, 15, 'pokonałeś olbrzyma z kurhanu'); return 'postrzyzyny'; } },
      ],
    },
    postrzyzyny: {
      title: 'Postrzyżyny',
      text: 'Syn kniazia kończy siedem wiosen. Na postrzyżynach gość ucina chłopcu pierwszy kosmyk włosów i zostaje jego opiekunem na całe życie. {Wodz} wybrał ciebie.',
      options: [
        { label: 'Zostań opiekunem chłopca: przymierze krwi', info: 'sojusz (wspólny widok, dary co minutę)', cost: { gold: 100 }, go: c => { repAtLeast(c, REP_ALLY + 20, 'zostałeś opiekunem syna kniazia'); return null; } },
        { label: 'Przymierze handlowe: zboże za żelazo', info: 'stała dostawa 40 żywności na minutę, reputacja +20', cost: { iron: 100 }, go: c => { c.N.trade[c.team] = 40; rep(c, 20, 'zawarłeś z nami przymierze handlowe'); return null; } },
      ],
    },
    zemsta: {
      title: 'Zemsta kniazia',
      text: '{Wodz} nie zapomni upokorzenia. Na wiecu postanowiono: wojowie {lud} ruszą na twoją osadę. Możesz jeszcze zapłacić główszczyznę albo zdać się na miecz.',
      setup: c => { if (c.N.rep[c.team] > REP_HOSTILE - 10) c.N.rep[c.team] = REP_HOSTILE - 10; c.g.relationsChanged(); },
      options: [
        { label: 'Zapłać główszczyznę', info: 'pokój: reputacja wraca do zera', cost: { gold: 300 }, go: c => { rep(c, -c.N.rep[c.team], 'zapłaciłeś główszczyznę'); return null; } },
        { label: 'Niech rozstrzygnie miecz', info: 'zburz dwór kniazia, a plemię złoży ci hołd', go: () => 'hold' },
      ],
    },
    hold: {
      title: 'Miecz rozstrzyga',
      text: 'Wojna z {lud} trwa. Gdy runie dwór kniazia, plemię będzie musiało złożyć ci hołd.',
      goal: 'kill', goalText: 'Zburz dwór kniazia ({lud})', limit: 1500,
      setup: c => { c.q.blds = [c.N.chief]; c.q.spot = [c.N.x, c.N.y]; },
      fail: () => null,
      doneText: 'Dwór kniazia płonie. Starszyzna {lud} wychodzi z chlebem i solą.',
      options: [
        { label: 'Przyjmij hołd', info: 'plemię płaci daninę co minutę', go: () => null },
        { label: 'Każ odbudować dwór i zostaw ich w spokoju', info: 'reputacja +20 u wszystkich ludów', go: c => { for (const o of c.nations.list) if (!o.gone) c.nations.change(c.g, o, c.team, o === c.N ? 30 : 10, 'okazałeś łaskę pokonanym'); return null; } },
      ],
    },
  },
};

// ---------- Plemię z pustyni ----------

const arabowie: Story = {
  start: 'studnia',
  steps: {
    studnia: {
      title: 'Wyschnięta studnia',
      text: 'Do twojej osady przybywa jeździec na zdrożonym koniu: «Pokój z tobą. Studnia w oazie {lud} wysycha, a wielbłądy padają z pragnienia. {Wodz} prosi o pomoc. Hojność nigdy nie zostaje zapomniana.»',
      options: [
        { label: 'Poślij cieśli i drewno na nową cembrowinę', info: 'reputacja +15', cost: { wood: 200 }, go: c => { rep(c, 15, 'pomogłeś pogłębić studnię'); return 'kadzidlo'; } },
        { label: 'Poślij zboże dla ludzi i zwierząt', info: 'reputacja +15', cost: { food: 150 }, go: c => { rep(c, 15, 'nakarmiłeś nasze stada'); return 'kadzidlo'; } },
        { label: 'Odmów', info: 'reputacja −10', go: c => { rep(c, -10, 'odmówiłeś wody spragnionym'); return null; } },
      ],
    },
    kadzidlo: {
      title: 'Zaginiona karawana z kadzidłem',
      text: 'Karawana {lud} z kadzidłem i jedwabiem utknęła w dzikich ostępach, osaczona przez wilki. {Wodz} prosi: oczyść drogę i odprowadź wozy do oazy.',
      goal: 'escort', goalText: 'Przegoń wilki i odprowadź karawanę do oazy ({lud})', limit: 1000,
      doneText: 'Wozy wtaczają się do oazy. Kobiety wznoszą okrzyki radości.',
      setup: c => {
        const p = c.g.spotNear(c.N.x, c.N.y, 22, 34) ?? [c.N.x + 20, c.N.y + 10];
        const [w] = c.g.spawnUnits(c.N.team, p[0], p[1], [['karawana', 1]]);
        const wolves = c.g.spawnUnits(c.g.beastTeam >= 0 ? c.g.beastTeam : c.N.team, p[0] + 2, p[1] + 2, [['wolf', 3]]);
        for (const u of wolves) { u.hx = p[0]; u.hy = p[1]; }
        c.q.units = w ? [w.id] : [];
        c.q.spot = [c.N.x, c.N.y + 3];
        c.g.story(c.team, 'Karawana czeka, aż wilki zostaną przegonione; potem sama ruszy do oazy.', c.N.team, 'info', p);
        c.q.guards = wolves.map(u => u.id);
      },
      fail: c => { rep(c, -10, 'karawana z kadzidłem przepadła'); return null; },
      options: [
        { label: 'Dwóch jeźdźców pustyni pojedzie ze mną', info: '2 × Jeździec pustyni, reputacja +15', go: c => { join(c, 'beduin', 2); rep(c, 15, 'ocaliłeś naszą karawanę'); return 'przysiega'; } },
        { label: 'Kadzidło i złoto', info: '+250 złota, reputacja +10', go: c => { res(c, { gold: 250 }); rep(c, 10, 'ocaliłeś naszą karawanę'); return 'przysiega'; } },
        { label: 'Mapa pustyni: gdzie śpią strażnicy skarbów', info: 'odsłania legowiska artefaktów, reputacja +10', go: c => { c.g.revealRelics(c.team); rep(c, 10, 'ocaliłeś naszą karawanę'); return 'przysiega'; } },
      ],
    },
    przysiega: {
      title: 'Chleb i sól',
      text: '{Wodz} zaprasza cię do swojego namiotu. Kto zje z nim chleb i sól, ten jest jego gościem i bratem, a gość jest święty.',
      options: [
        { label: 'Przysięgnij braterstwo', info: 'sojusz (wspólny widok, złoto co minutę)', go: c => { repAtLeast(c, REP_ALLY + 20, 'zjadłeś z nami chleb i sól'); return null; } },
        { label: 'Otwórz szlak handlowy przez oazę', info: '40 złota na minutę, kupcy +20', go: c => { c.N.trade[c.team] = 40; rep(c, 15, 'otworzyłeś z nami szlak handlowy'); const k = c.nations.list.find(n => n.kind === 'kupcy'); if (k) c.nations.change(c.g, k, c.team, 20, 'otworzyłeś szlak przez oazę'); return null; } },
      ],
    },
  },
};

// ---------- Klasztor ----------

const klasztor: Story = {
  start: 'skryptorium',
  steps: {
    skryptorium: {
      title: 'Skryptorium w ruinie',
      text: '{Wodz} pisze: «Burza zerwała dach naszego skryptorium. Księgi, w których spisujemy dzieje tej krainy, mokną. Wesprzyj nas, a twoje imię trafi do kroniki.»',
      options: [
        { label: 'Poślij drewno i kamień', info: 'reputacja +15', cost: { wood: 150, stone: 60 }, go: c => { rep(c, 15, 'odbudowałeś dach skryptorium'); return 'pomor'; } },
        { label: 'Poślij złoto', info: 'reputacja +15', cost: { gold: 100 }, go: c => { rep(c, 15, 'ufundowałeś nowy dach skryptorium'); return 'pomor'; } },
        { label: 'Odmów', info: 'reputacja −5', go: c => { rep(c, -5, 'odmówiłeś pomocy mnichom'); return null; } },
      ],
    },
    pomor: {
      title: 'Pomór w dolinie',
      text: 'Mnisi znają lek na gorączkę, ale ziele rośnie tylko na dalekiej polanie, którą zaznaczyli na mapie. Wyślij kogoś po ziele, zanim pomór dotrze do twoich chłopów.',
      goal: 'visit', goalText: 'Wyślij jednostkę po ziele na oznaczoną polanę', limit: 900,
      doneText: 'Twój wysłannik wraca z naręczem ziela.',
      setup: c => { c.q.spot = c.g.spotNear(c.N.x, c.N.y, 26, 44) ?? [c.N.x + 26, c.N.y]; },
      fail: c => { rep(c, -5, 'ziele nie dotarło na czas'); return null; },
      options: [
        { label: 'Zatrzymaj zioła: twoi medycy się ich nauczą', info: 'darmowa Medycyna, reputacja +5', go: c => { c.g.grantTech(c.team, 'medycyna'); rep(c, 5, 'przyniosłeś ziele z polany'); return 'kronika'; } },
        { label: 'Oddaj zioła klasztorowi', info: 'mnich zamieszka w twojej osadzie i będzie leczył, reputacja +20', go: c => { join(c, 'mnich', 1); rep(c, 20, 'oddałeś nam ziele na lek'); return 'kronika'; } },
      ],
    },
    kronika: {
      title: 'Kronika krainy',
      text: '{Wodz} otwiera przed tobą starą kronikę. Zapisano w niej, gdzie przed wiekami ukryto relikwie i skarby tej ziemi, i co spotkało tych, którzy je zabrali.',
      options: [
        { label: 'Ufunduj nowy relikwiarz', info: 'błogosławieństwo: rany twoich wojsk goją się same; reputacja +20', cost: { gold: 300 }, go: c => { if (!c.N.blessed.includes(c.team)) c.N.blessed.push(c.team); rep(c, 20, 'ufundowałeś relikwiarz'); return null; } },
        { label: 'Przepisz kronikę: poznaj kryjówki artefaktów', info: 'odsłania legowiska artefaktów, reputacja +5', go: c => { c.g.revealRelics(c.team); rep(c, 5, 'kronikarze pracowali dla ciebie'); return null; } },
      ],
    },
  },
};

// ---------- Kupcy ----------

const kupcy: Story = {
  start: 'clo',
  steps: {
    clo: {
      title: 'Cło od kupców',
      text: '{Wodz} kłania się nisko: «Wieziemy bursztyn znad morza, futra, sól i srebro z dalekiego Południa. Ile zażądasz za przejazd przez twoje ziemie?»',
      options: [
        { label: 'Niskie cło: niech przyjeżdżają często', info: '20 złota i towary z każdej wizyty, reputacja +10', go: c => { c.N.tariff[c.team] = 0; rep(c, 10, 'ustaliłeś niskie cło'); return 'eskorta'; } },
        { label: 'Wysokie cło', info: '70 złota z każdej wizyty, reputacja −10 i spada z każdą wizytą', go: c => { c.N.tariff[c.team] = 1; rep(c, -10, 'ustaliłeś wysokie cło'); return 'eskorta'; } },
        { label: 'Zakaz wjazdu', info: 'karawany ominą twoją osadę, reputacja −20', go: c => { c.N.tariff[c.team] = 2; rep(c, -20, 'zamknąłeś przed nami drogi'); return null; } },
      ],
    },
    eskorta: {
      title: 'Eskorta przez puszczę',
      text: 'Następna karawana {wodz} ma przejechać przez puszczę, w której grasują wilki. Kupiec prosi o eskortę aż do celu i płaci srebrem.',
      goal: 'escort', goalText: 'Dopilnuj, by karawana dotarła do celu', limit: 900,
      doneText: 'Karawana dociera cała. Kupcy dzielą się srebrem.',
      setup: c => {
        const home = c.g.homeOf(c.team);
        const car = c.nations.sendCaravan(c.g, c.N, c.team, true, home ? [home[0] + 3, home[1] + 5] : undefined);
        if (!car) return;
        car.quest = true;
        c.q.units = [car.unit];
        const dest = car.route[0];
        c.q.spot = dest;
        const u = c.g.unit(car.unit);
        if (u) {
          const mx = Math.round((u.x + dest[0]) / 2), my = Math.round((u.y + dest[1]) / 2);
          const wolves = c.g.spawnUnits(c.g.beastTeam >= 0 ? c.g.beastTeam : c.N.team, mx, my, [['wolf', 3]]);
          for (const w of wolves) { w.hx = mx; w.hy = my; }
        }
      },
      fail: c => { rep(c, -10, 'karawana przepadła w puszczy'); return null; },
      options: [
        { label: 'Srebro', info: '+250 złota, reputacja +10', go: c => { res(c, { gold: 250 }); rep(c, 10, 'eskortowałeś naszą karawanę'); return 'faktoria'; } },
        { label: 'Miecz z dalekiego Południa dla bohatera', info: 'Miecz runiczny, reputacja +10', go: c => { c.g.giveItemTo(c.team, 'miecz'); rep(c, 10, 'eskortowałeś naszą karawanę'); return 'faktoria'; } },
      ],
    },
    faktoria: {
      title: 'Faktoria',
      text: 'Gildia chce założyć w twojej osadzie faktorię: kantor, skład i stajnię dla koni. Zyskiem podzielimy się uczciwie.',
      options: [
        { label: 'Zgoda', info: '40 złota na minutę, reputacja +15', go: c => { c.N.trade[c.team] = 40; rep(c, 15, 'pozwoliłeś założyć faktorię'); return null; } },
        { label: 'Nie potrzebuję obcych kupców w grodzie', info: 'reputacja −5', go: c => { rep(c, -5, 'odmówiłeś nam faktorii'); return null; } },
      ],
    },
  },
};

export const STORIES = { slowianie, arabowie, klasztor, kupcy };
