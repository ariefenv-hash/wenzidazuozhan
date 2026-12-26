/** 属性计算：等级成长 + 飞升倍率 + 阵法/符文加成，纯函数。 */
import { CONFIG } from './config';
import { RuneModifiers } from './content';
import { game } from './state';

export interface CalcStats {
  hp: number; atk: number; aspd: number; ms: number; critRate: number; critDmg: number;
}

export function calcStats(s: {
  baseHp: number; baseAtk: number; baseAspd: number; baseMoveSpeed: number;
  baseCritRate: number; baseCritDmg: number; level: number; ascension: number;
}, mods?: RuneModifiers): CalcStats {
  let hp = s.baseHp, atk = s.baseAtk, aspd = s.baseAspd, ms = s.baseMoveSpeed;
  let critRate = s.baseCritRate || 0, critDmg = s.baseCritDmg || 0;
  for (let i = 1; i < s.level; i++) {
    hp *= 1.05; atk *= 1.06; aspd *= 1.02; ms *= 1.01;
    if (critRate > 0) critRate = Math.min(50, critRate + 0.3);
    if (critDmg > 0) critDmg = Math.min(300, critDmg + 2);
  }
  const ascendMultiplier = 1 + (s.ascension * CONFIG.ASCEND_STAT_MULTIPLIER);
  hp *= ascendMultiplier; atk *= ascendMultiplier; aspd *= ascendMultiplier; ms *= ascendMultiplier;
  if (critRate > 0) critRate *= ascendMultiplier;
  if (critDmg > 0) critDmg *= ascendMultiplier;
  const m = mods ?? { atk: 1, hp: 1, aspd: 1, ms: 1, critRate: 0, critDmg: 0, manaRegen: 1, damageReduce: 0, startMana: 0 };
  return {
    hp: Math.round(hp * m.hp),
    atk: Math.round(atk * m.atk * 10) / 10,
    aspd: Math.round(aspd * m.aspd * 100) / 100,
    ms: Math.round(ms * m.ms * 100) / 100,
    critRate: Math.round((critRate + m.critRate) * 10) / 10,
    critDmg: Math.round((critDmg + m.critDmg) * 10) / 10,
  };
}

export function getUpgradeCost(s: { maxFragments: number; level: number }) {
  return Math.round(s.maxFragments * (1 + (s.level - 1) * 0.06));
}
export function isDeployed(id: number) { return game.deployedIds.includes(id); }
