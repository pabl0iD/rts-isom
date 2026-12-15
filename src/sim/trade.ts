// Handel morski: kogi kursują między własną przystanią a portem ludu niezależnego (albo sojusznika).
// Za kurs płacą złotem zależnym od odległości, a każdy lud dokłada swój towar; czasem trafi się rzadkość dla bohatera.
// Ceny na targu zależą od podaży: czego wszystkie królestwa mają dużo, to tanieje, czego brak, to drożeje.
import type { Building, Game } from './game';
import { BASE_PRICE, ItemId, Rare, Res, TradeRes } from './rules';
import { REP_FRIEND, type NationKind } from './nations';

export interface TradeGoods { name: string; res: Partial<Record<Res, number>>; item: ItemId; /** 0.62: rzadkie surowce z każdego kursu (klasztor: księga; 0.63: kupcy: sól). */ rare?: Partial<Record<Rare, number>>; }

/** Towary ludów: co przywozi koga z ich portu. */
export const TRADE_GOODS: Record<NationKind | 'gracz', TradeGoods> = {
  slowianie: { name: 'futra, miód i wosk', res: { food: 35, wood: 20 }, item: 'mikstura' },
  arabowie: { name: 'kadzidło i przyprawy', res: { gold: 25 }, item: 'amulet' },
  klasztor: { name: 'wino, zioła i księgi', res: { food: 20, gold: 10 }, item: 'zwoj', rare: { ksiegi: 1 } },
  kupcy: { name: 'bursztyn, sól i srebro', res: { iron: 20, stone: 20 }, item: 'pierscien', rare: { sol: 1 } },
  gracz: { name: 'towary sojusznika', res: {}, item: 'eliksir' },
};

/**
 * Ładunek z jednego kursu: złoto i towar ludu rosną z odległością między portami (ok. 1 surowiec na kafelek drogi),
 * więc koga zarabia ok. 60 na minutę niezależnie od trasy; dalekie kursy są nieco wydajniejsze (krótszy postój w portach).
 */
export function tradeLoad(kind: NationKind | 'gracz', dist: number): Partial<Record<Res, number>> {
  const pay: Partial<Record<Res, number>> = { gold: Math.round(4 + dist * 0.4) };
  const k = Math.max(0.25, Math.min(2, dist / 100));
  for (const [r, v] of Object.entries(TRADE_GOODS[kind].res) as [Res, number][]) pay[r] = (pay[r] ?? 0) + Math.round(v * k);
  return pay;
}
/** Szansa na rzadkość dla bohatera z jednego kursu. */
export const RARE_CHANCE = 0.08;
/** Handel podnosi reputację ludu najwyżej do tego progu (dalej tylko dary i zadania). */
export const TRADE_REP_CAP = REP_FRIEND + 10;

/** Czyj to port i czy drużyna może w nim handlować: lud nie może być wrogi, gracz musi być sojusznikiem. */
export function tradePartner(g: Game, team: number, b: Building): { kind: NationKind | 'gracz'; name: string } | null {
  if (b.kind !== 'przystan' || !b.done || b.team === team || b.hp <= 0) return null;
  const N = g.nations?.of(b.team);
  if (N) return N.gone || g.nations!.hostile(N, team) ? null : { kind: N.kind, name: N.name };
  if (g.contender(b.team) && g.friends(team, b.team)) return { kind: 'gracz', name: g.names[b.team] };
  return null;
}

/** Porty, w których drużyna może handlować. */
export function tradePorts(g: Game, team: number): Building[] {
  return g.buildings.filter(b => tradePartner(g, team, b));
}

// ---------- ceny z podaży ----------

/** Zapas „normalny” na królestwo: przy nim cena wraca do bazowej. */
const SUPPLY_REF: Record<TradeRes, number> = { food: 900, wood: 900, stone: 500, iron: 400 };

/** Cena, do której dąży targ: dużo towaru w królestwach to niższa cena (do −30%), brak to wyższa (do +50%). */
export function marketTarget(g: Game, r: TradeRes): number {
  const teams = g.players.map((_, t) => t).filter(t => g.contender(t) && !g.defeated[t]);
  if (!teams.length) return BASE_PRICE[r];
  const avg = teams.reduce((s, t) => s + g.players[t].res[r], 0) / teams.length;
  const ref = SUPPLY_REF[r];
  const k = Math.pow(ref / Math.max(50, avg), 0.35);
  return BASE_PRICE[r] * Math.max(0.7, Math.min(1.5, k));
}

