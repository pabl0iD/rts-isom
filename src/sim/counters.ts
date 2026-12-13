// Wygenerowane przez npm run balance (tools/balance.ts): z kim jednostka wygrywa i z kim przegrywa przy równym budżecie.
import type { UnitType } from './rules';
export const COUNTERS: Partial<Record<UnitType, { strong: UnitType[]; weak: UnitType[] }>> = {
  swordsman: { strong: ['horseman', 'spearman', 'treant'], weak: ['czarodziej', 'horsearcher', 'archer', 'crossbowman'] },
  spearman: { strong: ['horseman', 'knight'], weak: ['katapulta', 'czarodziej', 'sorcerer', 'archer'] },
  archer: { strong: ['horsearcher', 'ninja', 'spearman', 'swordsman'], weak: ['katapulta', 'knight', 'horseman'] },
  crossbowman: { strong: ['horsearcher', 'treant', 'axeman', 'ninja'], weak: ['archer', 'czarodziej', 'sorcerer'] },
  horseman: { strong: ['archer', 'sorcerer'], weak: ['spearman', 'berserker', 'axeman', 'swordsman'] },
  horsearcher: { strong: ['axeman', 'berserker', 'swordsman', 'treant'], weak: ['archer', 'crossbowman', 'czarodziej', 'knight'] },
  knight: { strong: ['archer', 'katapulta', 'sorcerer', 'horsearcher'], weak: ['treant', 'berserker', 'spearman', 'axeman'] },
  ninja: { strong: ['knight', 'horseman'], weak: ['sorcerer', 'archer', 'crossbowman', 'czarodziej'] },
  sorcerer: { strong: ['ninja', 'spearman', 'horsearcher', 'swordsman'], weak: ['katapulta', 'treant', 'knight', 'horseman'] },
  treant: { strong: ['katapulta', 'czarodziej', 'knight', 'sorcerer'], weak: ['horsearcher', 'crossbowman', 'archer', 'swordsman'] },
  axeman: { strong: ['horseman', 'knight', 'spearman'], weak: ['horsearcher', 'crossbowman', 'archer', 'berserker'] },
  berserker: { strong: ['horseman', 'katapulta', 'knight', 'spearman'], weak: ['czarodziej', 'horsearcher', 'archer'] },
  czarodziej: { strong: ['swordsman', 'spearman', 'berserker', 'horsearcher'], weak: ['treant', 'katapulta'] },
  katapulta: { strong: ['spearman', 'sorcerer', 'czarodziej', 'archer'], weak: ['treant', 'berserker', 'knight'] },
};
