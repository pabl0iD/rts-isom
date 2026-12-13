// Wygenerowane przez npm run balance (tools/balance.ts): z kim jednostka wygrywa i z kim przegrywa przy równym budżecie.
import type { UnitType } from './rules';
export const COUNTERS: Partial<Record<UnitType, { strong: UnitType[]; weak: UnitType[] }>> = {
  swordsman: { strong: ['horseman'], weak: ['czarodziej', 'horsearcher'] },
  spearman: { strong: ['horseman', 'knight'], weak: ['czarodziej', 'horsearcher', 'sorcerer', 'axeman'] },
  archer: { strong: ['horsearcher', 'ninja'], weak: ['knight', 'katapulta', 'czarodziej', 'horseman'] },
  crossbowman: { strong: ['horsearcher', 'treant'], weak: ['czarodziej', 'sorcerer', 'knight'] },
  horseman: { strong: ['horsearcher', 'archer'], weak: ['spearman', 'czarodziej', 'axeman', 'swordsman'] },
  horsearcher: { strong: ['treant', 'axeman', 'spearman', 'swordsman'], weak: ['crossbowman', 'czarodziej', 'archer', 'horseman'] },
  knight: { strong: ['archer', 'katapulta', 'sorcerer', 'horseman'], weak: ['spearman', 'ninja', 'horsearcher'] },
  ninja: { strong: ['treant', 'horseman', 'knight'], weak: ['czarodziej', 'sorcerer', 'horsearcher', 'archer'] },
  sorcerer: { strong: ['spearman', 'ninja', 'crossbowman', 'horsearcher'], weak: ['katapulta', 'knight', 'treant'] },
  treant: { strong: ['katapulta', 'czarodziej', 'sorcerer'], weak: ['horsearcher', 'ninja', 'crossbowman', 'axeman'] },
  axeman: { strong: ['horseman', 'spearman', 'treant'], weak: ['czarodziej', 'horsearcher'] },
  czarodziej: { strong: ['axeman', 'spearman', 'swordsman', 'horsearcher'], weak: ['treant', 'katapulta'] },
  katapulta: { strong: ['sorcerer', 'archer', 'czarodziej'], weak: ['treant', 'knight'] },
};
