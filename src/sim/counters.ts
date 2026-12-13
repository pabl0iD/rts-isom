// Wygenerowane przez npm run balance (tools/balance.ts): z kim jednostka wygrywa i z kim przegrywa przy równym budżecie.
import type { UnitType } from './rules';
export const COUNTERS: Partial<Record<UnitType, { strong: UnitType[]; weak: UnitType[] }>> = {
  swordsman: { strong: ['horseman', 'treant'], weak: ['czarodziej', 'horsearcher', 'archer', 'crossbowman'] },
  spearman: { strong: ['horseman', 'knight', 'ninja', 'treant'], weak: ['katapulta', 'czarodziej', 'sorcerer', 'archer'] },
  archer: { strong: ['horsearcher', 'ninja', 'axeman', 'swordsman'], weak: ['katapulta', 'knight', 'horseman', 'czarodziej'] },
  crossbowman: { strong: ['horsearcher', 'axeman', 'treant', 'swordsman'], weak: ['czarodziej', 'sorcerer', 'archer'] },
  horseman: { strong: ['horsearcher', 'archer'], weak: ['spearman', 'berserker', 'axeman', 'swordsman'] },
  horsearcher: { strong: ['treant', 'axeman', 'berserker', 'swordsman'], weak: ['crossbowman', 'archer', 'horseman', 'sorcerer'] },
  knight: { strong: ['katapulta', 'archer', 'sorcerer', 'horseman'], weak: ['treant', 'spearman', 'berserker', 'axeman'] },
  ninja: { strong: ['knight', 'horseman'], weak: ['sorcerer', 'archer', 'crossbowman', 'horsearcher'] },
  sorcerer: { strong: ['ninja', 'czarodziej', 'spearman', 'horsearcher'], weak: ['katapulta', 'treant', 'knight'] },
  treant: { strong: ['katapulta', 'czarodziej', 'knight', 'sorcerer'], weak: ['horsearcher', 'crossbowman', 'archer', 'berserker'] },
  axeman: { strong: ['horseman', 'knight'], weak: ['horsearcher', 'archer', 'crossbowman', 'berserker'] },
  berserker: { strong: ['horseman', 'katapulta', 'knight', 'treant'], weak: ['horsearcher', 'czarodziej'] },
  czarodziej: { strong: ['spearman', 'swordsman', 'berserker', 'crossbowman'], weak: ['treant', 'katapulta', 'sorcerer', 'knight'] },
  katapulta: { strong: ['spearman', 'sorcerer', 'czarodziej', 'archer'], weak: ['treant', 'berserker', 'knight'] },
};
