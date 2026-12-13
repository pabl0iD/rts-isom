// Wygenerowane przez npm run balance (tools/balance.ts): z kim jednostka wygrywa i z kim przegrywa przy równym budżecie.
import type { UnitType } from './rules';
export const COUNTERS: Partial<Record<UnitType, { strong: UnitType[]; weak: UnitType[] }>> = {
  swordsman: { strong: ['treant', 'horseman'], weak: ['horsearcher', 'czarodziej', 'katapulta', 'sorcerer'] },
  spearman: { strong: ['horseman', 'treant', 'knight'], weak: ['katapulta', 'czarodziej', 'horsearcher', 'sorcerer'] },
  archer: { strong: ['treant', 'horsearcher', 'swordsman', 'axeman'], weak: ['katapulta', 'knight', 'czarodziej', 'horseman'] },
  crossbowman: { strong: ['treant', 'axeman', 'swordsman', 'horsearcher'], weak: ['czarodziej', 'archer', 'sorcerer'] },
  horseman: { strong: ['treant', 'archer', 'sorcerer'], weak: ['spearman', 'berserker', 'axeman', 'czarodziej'] },
  horsearcher: { strong: ['axeman', 'swordsman', 'berserker', 'treant'], weak: ['archer', 'crossbowman', 'czarodziej', 'knight'] },
  knight: { strong: ['archer', 'katapulta', 'sorcerer', 'horsearcher'], weak: ['berserker', 'spearman', 'ninja'] },
  ninja: { strong: ['treant', 'knight', 'horseman'], weak: ['sorcerer', 'archer', 'czarodziej', 'crossbowman'] },
  sorcerer: { strong: ['spearman', 'ninja', 'swordsman', 'horsearcher'], weak: ['katapulta', 'knight', 'treant', 'horseman'] },
  treant: { strong: ['katapulta', 'czarodziej', 'sorcerer'], weak: ['archer', 'crossbowman', 'berserker', 'horsearcher'] },
  axeman: { strong: ['treant', 'horseman'], weak: ['czarodziej', 'horsearcher', 'crossbowman', 'archer'] },
  berserker: { strong: ['treant', 'horseman', 'katapulta', 'knight'], weak: ['czarodziej', 'horsearcher', 'archer'] },
  czarodziej: { strong: ['axeman', 'spearman', 'berserker', 'swordsman'], weak: ['treant', 'katapulta'] },
  katapulta: { strong: ['spearman', 'sorcerer', 'swordsman', 'archer'], weak: ['treant', 'berserker', 'knight'] },
};
