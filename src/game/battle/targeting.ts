/** 索敌优先级：敌方单位 > 正前方同列墙 > 大本营字。 */
import { CONFIG } from '../config';
import { BattleState, Unit } from './types';
import { dist, distToPoint } from './geometry';

export function findTargetForUnit(u: Unit, state: BattleState): boolean {
  if (u.lockedTarget) {
    if (u.targetType === 'unit' && u.targetUnit?.alive) return true;
    if (u.targetType === 'wall' && u.targetWall?.alive) return true;
    if (u.targetType === 'base' && u.targetBaseIndex !== null) {
      const chars = u.team === 'player' ? state.enemyBase.chars : state.playerBase.chars;
      if (chars[u.targetBaseIndex]?.alive) return true;
    }
    u.lockedTarget = false;
    u.targetUnit = null; u.targetWall = null; u.targetBaseIndex = null; u.targetType = null;
  }
  const detectRange = u.detectRange * (state.activeEvent?.kind === 'fog' ? 0.55 : 1);

  let nearestUnit: Unit | null = null, minDist = Infinity;
  for (const e of state.units) {
    if (e.team === u.team || !e.alive) continue;
    const d = dist(u, e);
    if (d < minDist) { minDist = d; nearestUnit = e; }
  }
  if (nearestUnit && minDist <= detectRange) {
    u.targetUnit = nearestUnit; u.targetType = 'unit'; u.lockedTarget = true; return true;
  }

  const walls = u.team === 'player' ? state.enemyWalls : state.playerWalls;
  let nearestWall = null as Unit['targetWall'], minWallDist = Infinity;
  for (const w of walls) {
    if (!w.alive) continue;
    const dx = Math.abs(u.x - w.x);
    const isInFront = u.team === 'player' ? (w.y < u.y) : (w.y > u.y);
    if (dx < CONFIG.WALL_FRONT_COLUMN_TOLERANCE && isInFront) {
      const d = distToPoint(u, w.x, w.y);
      if (d < minWallDist) { minWallDist = d; nearestWall = w; }
    }
  }
  if (nearestWall && minWallDist <= detectRange) {
    u.targetWall = nearestWall; u.targetType = 'wall'; u.lockedTarget = true; return true;
  }

  const chars = u.team === 'player' ? state.enemyBase.chars : state.playerBase.chars;
  const baseY = u.team === 'player' ? 0.05 : 0.95;
  if (Math.abs(u.y - baseY) < 0.05) {
    for (let i = 0; i < chars.length; i++) {
      if (!chars[i].alive) continue;
      const baseX = 0.3 + i * 0.2;
      if (distToPoint(u, baseX, baseY) <= detectRange * 1.5) {
        u.targetBaseIndex = i; u.targetType = 'base'; u.lockedTarget = true; return true;
      }
    }
  }
  u.targetUnit = null; u.targetWall = null; u.targetBaseIndex = null; u.targetType = null; u.lockedTarget = false;
  return false;
}
