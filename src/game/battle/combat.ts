/**
 * 移动与攻击结算。
 * 原版 resolveDamage 是唯一伤害出口 + FEATURES.ENABLE_CRIT / ENABLE_SKILLS 预留；
 * M3E 版把预留落实为 16 个兵种的真实技能表，全部从这里接线。
 */
import { CONFIG } from '../config';
import { findTargetForUnit } from './targeting';
import { dist, distToPoint } from './geometry';
import { BattleState, Unit } from './types';
import { playCue } from '../audio';

export interface DamageResult { dmg: number; crit: boolean; skill?: string }

function healLowestAlly(state: BattleState, team: 'player' | 'enemy', amount: number) {
  const allies = state.units.filter(u => u.alive && u.team === team && u.hp < u.maxHp);
  if (!allies.length) return;
  const target = allies.reduce((a, b) => (a.hp / a.maxHp <= b.hp / b.maxHp ? a : b));
  target.hp = Math.min(target.maxHp, target.hp + amount);
  target.flashMs = 260;
}

function applySkillOnHit(attacker: Unit, target: { hp: number; maxHp: number } | Unit, state: BattleState, base: DamageResult): DamageResult {
  if (!CONFIG.FEATURES.ENABLE_SKILLS) return base;
  // 技能解锁等级下沉到战场实体：未达 skillUnlockLevel 时技能不生效
  if (attacker.skillUnlockLevel !== null && attacker.soldierLevel < attacker.skillUnlockLevel) return base;
  const roll = Math.random();
  let extra = 0;
  switch (attacker.skill) {
    case '跳砍': if (roll < 0.05) extra = 15; break;
    case '大力出奇迹': if (roll < 0.04) extra = 10; break;
    case '冲刺': if (roll < 0.09) extra = 12; break;
    case '举盾':
      if (roll < 0.12) { extra = 8; attacker.damageReduce = Math.min(0.6, attacker.damageReduce + 0.15); }
      break;
    case '蚀骨咒':
      if (roll < 0.18 && 'maxHp' in target) extra = (target as Unit).maxHp * 0.06;
      break;
    case '砸地':
      if (roll < 0.10) {
        for (const e of state.units) {
          if (e.team !== attacker.team && e.alive && dist(attacker, e) < 0.12) {
            e.hp -= 8; e.flashMs = 220;
            if (e.hp <= 0) { e.alive = false; e.hp = 0; }
          }
        }
        return { ...base, skill: '砸地' };
      }
      break;
    case '悬壶': healLowestAlly(state, attacker.team, 12); break;
    case '轰天':
      for (const e of state.units) {
        if (e.team !== attacker.team && e.alive && e !== target && dist(e, target as Unit) < 0.12) {
          e.hp -= base.dmg * 0.5; e.flashMs = 220;
          if (e.hp <= 0) { e.alive = false; e.hp = 0; }
        }
      }
      return { ...base, skill: '轰天' };
    case '影袭':
      if (attacker.firstStrike) { attacker.firstStrike = false; return { dmg: base.dmg * (1 + (attacker.critDmg + 35) / 100), crit: true, skill: '影袭' }; }
      break;
    default: break;
  }
  return extra ? { dmg: base.dmg + extra, crit: base.crit, skill: attacker.skill } : base;
}

export function resolveDamage(attacker: Unit, target: Unit | { hp: number; maxHp: number }, state: BattleState): DamageResult {
  let dmg = attacker.atk;
  let crit = false;
  const skillReady = attacker.skillUnlockLevel === null || attacker.soldierLevel >= attacker.skillUnlockLevel;
  const critRate = attacker.critRate + (skillReady && attacker.skill === '影袭' ? 18 : 0);
  if (CONFIG.FEATURES.ENABLE_CRIT && Math.random() * 100 < critRate) {
    dmg *= 1 + attacker.critDmg / 100;
    crit = true;
  }
  const haste = state.timedBuffs.some(b => b.kind === 'haste' && b.team === attacker.team);
  const morale = state.timedBuffs.some(b => b.kind === 'morale' && b.team === attacker.team);
  if (haste) dmg *= 1.1;
  if (morale) dmg *= 1.25;
  return applySkillOnHit(attacker, target, state, { dmg, crit });
}

function dealToUnit(attacker: Unit, target: Unit, state: BattleState) {
  const r = resolveDamage(attacker, target, state);
  const reduced = r.dmg * (1 - Math.min(0.85, target.damageReduce));
  target.hp -= reduced;
  target.flashMs = 200;
  if (r.crit) playCue('crit');
  const m = state.metrics;
  if (attacker.team === 'player') {
    m.damage += reduced;
    const key = String(attacker.soldierId);
    m.byUnit[key] = (m.byUnit[key] ?? 0) + reduced;
  }
  state.log.unshift(`${attacker.team === 'player' ? '我' : '敌'}·${attacker.char}${r.crit ? ' 暴击' : ''}${r.skill ? ` [${r.skill}]` : ''} → ${target.char} -${Math.round(reduced)}`);
  if (state.log.length > 24) state.log.length = 24;
  if (target.hp <= 0) {
    target.alive = false; target.hp = 0;
    attacker.lockedTarget = false; attacker.targetUnit = null; attacker.targetType = null;
    if (attacker.team === 'player') {
      m.kills += 1; m.combo += 1; m.maxCombo = Math.max(m.maxCombo, m.combo);
      if (m.combo >= 3) state.log.unshift(`连斩 ×${m.combo}！`);
    } else if (target.team === 'player') m.combo = 0;
  }
}

export function moveUnit(u: Unit, state: BattleState, dt: number) {
  if (!u.alive) return;
  if (u.flashMs > 0) u.flashMs -= dt * 1000;
  if (u.frozenMs > 0) { u.frozenMs -= dt * 1000; u.state = 'idle'; return; }
  if (u.attackCooldown > 0) { u.attackCooldown -= dt; u.state = 'attacking'; return; }

  const hasTarget = findTargetForUnit(u, state);
  const buffSpeed = state.timedBuffs.some(b => (b.kind === 'ink' || b.kind === 'haste') && b.team === u.team) ? 1.4 : 1;

  if (!hasTarget) {
    u.y += u.moveDir * u.moveSpeed * CONFIG.MOVE_SPEED_SCALE * buffSpeed * dt;
    u.y = Math.max(0.02, Math.min(0.98, u.y));
    u.state = 'moving';
    return;
  }

  let targetX = u.x, targetY = u.y;
  let attackTarget: Unit | { hp: number; maxHp: number; alive?: boolean } | null = null;
  let isWall = false;

  if (u.targetType === 'unit' && u.targetUnit) {
    targetX = u.targetUnit.x; targetY = u.targetUnit.y; attackTarget = u.targetUnit;
  } else if (u.targetType === 'wall' && u.targetWall) {
    targetX = u.targetWall.x; targetY = u.targetWall.y; attackTarget = u.targetWall; isWall = true;
  } else if (u.targetType === 'base' && u.targetBaseIndex !== null) {
    const chars = u.team === 'player' ? state.enemyBase.chars : state.playerBase.chars;
    if (!chars[u.targetBaseIndex]?.alive) {
      u.lockedTarget = false; u.targetType = null; u.targetBaseIndex = null; return;
    }
    targetX = 0.3 + u.targetBaseIndex * 0.2;
    targetY = u.team === 'player' ? 0.05 : 0.95;
    attackTarget = chars[u.targetBaseIndex];
  } else {
    u.y += u.moveDir * u.moveSpeed * CONFIG.MOVE_SPEED_SCALE * buffSpeed * dt;
    return;
  }

  const dx = targetX - u.x, dy = targetY - u.y;
  const distVal = Math.sqrt(dx * dx + dy * dy);
  if (distVal <= u.attackRange) {
    if (attackTarget) {
      if (isWall) {
        // iron-wall 词缀下我方墙为 2 血，需逐次击碎；其余情况保持原版「一击碎」
        const w = attackTarget as { alive: boolean; hp: number };
        w.hp -= 1;
        if (w.hp <= 0) {
          w.alive = false; w.hp = 0;
          u.lockedTarget = false; u.targetWall = null; u.targetType = null;
        }
      } else if (u.targetType === 'base') {
        const r = resolveDamage(u, attackTarget, state);
        attackTarget.hp -= r.dmg;
        state.log.unshift(`${u.team === 'player' ? '我' : '敌'}·${u.char} 攻破「${(attackTarget as { char?: string }).char ?? '大本营'}」 -${Math.round(r.dmg)}`);
        if (attackTarget.hp <= 0) {
          attackTarget.alive = false; attackTarget.hp = 0;
          u.lockedTarget = false; u.targetBaseIndex = null; u.targetType = null;
        }
      } else {
        dealToUnit(u, attackTarget as Unit, state);
      }
      u.attackCooldown = u.attackInterval / buffSpeed;
    }
    u.state = 'attacking';
    return;
  }

  const step = u.moveSpeed * CONFIG.MOVE_SPEED_SCALE * buffSpeed * dt;
  const rowMatch = Math.abs(u.y - targetY) < 0.005;
  if (rowMatch) { if (Math.abs(dx) > 0.001) u.x += (dx > 0 ? 1 : -1) * step; }
  else { if (Math.abs(dy) > 0.001) u.y += (dy > 0 ? 1 : -1) * step; }
  u.x = Math.max(0.02, Math.min(0.98, u.x));
  u.y = Math.max(0.02, Math.min(0.98, u.y));

  const walls = u.team === 'player' ? state.enemyWalls : state.playerWalls;
  for (const w of walls) {
    if (!w.alive) continue;
    if (distToPoint(u, w.x, w.y) < CONFIG.WALL_COLLISION_RADIUS) {
      const angle = Math.atan2(u.y - w.y, u.x - w.x);
      u.x += Math.cos(angle) * 0.004; u.y += Math.sin(angle) * 0.004;
      if (distToPoint(u, w.x, w.y) < 0.035) { u.x -= Math.cos(angle) * 0.003; u.y -= Math.sin(angle) * 0.003; }
    }
  }
  u.state = 'moving';
}
