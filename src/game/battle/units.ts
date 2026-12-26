/** 单位实例化：静态兵种 + 属性成长 + 阵法/符文/难度加成 → 战场实体。 */
import { SoldierData } from '../soldiers';
import { calcStats } from '../stats';
import { BattleState, Unit } from './types';
import { game } from '../state';
import { slotBonus, withScrollBonus, withSlotBonus } from '../expansion';

export function createUnit(s: SoldierData, x: number, y: number, team: 'player' | 'enemy', state: BattleState, extraScale = 1): Unit {
  const m = state.modifiers;
  // 玩家侧：全局符文/阵法/玩家词缀 + 该士兵的阵型阵位 + 字帖词条
  const playerMods = team === 'player'
    ? withScrollBonus(withSlotBonus(m, slotBonus(game.formationId, game.deployedIds, s.id)), game.equips[s.id])
    : state.enemyModifiers;
  const stats = calcStats(s, playerMods);
  const id = state.unitIdCounter++;
  let attackRange = s.range || 0.053;
  if (s.type === '远程') attackRange *= 1.75;
  else if (s.type === '中远程') attackRange *= 1.5;

  const scale = extraScale * (team === 'enemy' ? 1 + (state.difficulty - 2) * 0.08 : 1);
  return {
    id, soldierId: s.id, name: s.name, team, x, y,
    hp: Math.round(stats.hp * scale), maxHp: Math.round(stats.hp * scale),
    atk: stats.atk * scale, aspd: stats.aspd, moveSpeed: stats.ms,
    detectRange: 0.25, attackRange,
    attackCooldown: 0, attackInterval: 1 / Math.max(0.1, stats.aspd),
    alive: true, weapon: s.weapon, char: s.name, type: s.type,
    critRate: stats.critRate, critDmg: stats.critDmg,
    skill: s.skill, skillUnlockLevel: s.skillUnlockLevel, soldierLevel: s.level,
    damageReduce: team === 'player' ? m.damageReduce : 0,
    buffMs: 0, frozenMs: 0, firstStrike: true,
    targetUnit: null, targetWall: null, targetBaseIndex: null, targetType: null,
    lockedTarget: false, moveDir: team === 'player' ? -1 : 1, state: 'idle', flashMs: 0,
    fused: false,
  };
}
