// Tabela jednostek do README prosto z rules.ts (żeby opis nie rozjeżdżał się z grą). Uruchom: npm run units
import { UNITS, FACTIONS, UnitType } from '../src/sim/rules';
const RES: Record<string, string> = { food: 'żywności', wood: 'drewna', stone: 'kamienia', gold: 'złota', iron: 'żelaza' };
const LIST: UnitType[] = ['peasant', 'swordsman', 'spearman', 'archer', 'crossbowman', 'horseman', 'horsearcher', 'knight', 'ninja', 'sorcerer', 'treant', 'axeman', 'berserker', 'czarodziej', 'kaplan', 'chorazy', 'taran', 'katapulta', 'hwarrior', 'hmage', 'hhunter'];
const rows = ['| Jednostka | Koszt | Zdrowie | Atak | Pancerz | Uwagi |', '|---|---|---|---|---|---|'];
for (const t of LIST) {
  const d = UNITS[t];
  if (!d) continue;
  const cost = Object.entries(d.cost).filter(([, v]) => v).map(([r, v]) => `${v} ${RES[r]}`).join(', ');
  const who = d.faction ? `tylko ${FACTIONS[d.faction].name}; ` : '';
  const name = d.hero ? `${d.name} (bohater)` : d.name;
  rows.push(`| ${name} | ${cost} | ${d.hp} | ${d.atk} | ${d.armor} | ${who}${(d.info ?? '').replace(/\|/g, '/')} |`);
}
console.log(rows.join('\n'));
