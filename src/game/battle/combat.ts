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
import {
  elementOf, WuXing, wuXingRelation, WU_XING_BONUS, terrainBonusFor, FUSION_SCALE,
  radicalChain, generateChain, chainFactor, RADICAL_BONUS, GENERATE_BONUS, TEMPO_BONUS,
  activeIdiomsForChars, INK_BURST,
} from '../innovation';

/** 理盘赋行优先，否则回落到 GLYPH_PROFILES 静态表（战中可改，不写存档） */
export function stateElement(state: BattleState, char: string): WuXing {
  return state.glyphElements?.[char] ?? elementOf(char);
}

export interface DamageResult { dmg: number; crit: boolean; skill?: string; radical?: number; generate?: number }

function idiomAmpOf(state: BattleState, team: 'player' | 'enemy') {
  if (team !== 'player') return { atk: 1, aspd: 1, critRate: 0, critDmg: 0, damageReduce: 0, elementalAmp: 1, healAmp: 1 };
  const chars = state.units.filter(u => u.alive && u.team === 'player').map(u => u.char);
  const idioms = activeIdiomsForChars(chars);
  let atk = 1, aspd = 1, critRate = 0, critDmg = 0, damageReduce = 0, elementalAmp = 1, healAmp = 1;
  for (const id of idioms) {
    if (id.bonus.atk) atk *= 1 + id.bonus.atk;
    if (id.bonus.aspd) aspd *= 1 + id.bonus.aspd;
    if (id.bonus.critRate) critRate += id.bonus.critRate;
    if (id.bonus.critDmg) critDmg += id.bonus.critDmg;
    if (id.bonus.damageReduce) damageReduce += id.bonus.damageReduce;
    if (id.bonus.elementalAmp) elementalAmp *= 1 + id.bonus.elementalAmp;
    if (id.bonus.healAmp) healAmp *= 1 + id.bonus.healAmp;
  }
  return { atk, aspd, critRate, critDmg, damageReduce, elementalAmp, healAmp };
}

function recordDamageAndKill(attacker: Unit, target: Unit, dmg: number, state: BattleState) {
  const m = state.metrics;
  if (attacker.team === 'player') {
    m.damage += dmg;
    const key = String(attacker.soldierId);
    m.byUnit[key] = (m.byUnit[key] ?? 0) + dmg;
    state.ink = Math.min(INK_BURST.max, (state.ink ?? 0) + INK_BURST.onHit);
  }
  if (target.hp <= 0 && target.alive) {
    target.alive = false; target.hp = 0;
    if (attacker.team === 'player') {
      m.kills += 1; m.combo += 1; m.maxCombo = Math.max(m.maxCombo, m.combo);
      if (m.combo >= 3) state.log.unshift(`连斩 ×${m.combo}！`);
    } else if (target.team === 'player') m.combo = 0;
  }
}

function healLowestAlly(state: BattleState, team: 'player' | 'enemy', amount: number) {
  const allies = state.units.filter(u => u.alive && u.team === team && u.hp < u.maxHp);
  if (!allies.length) return;
  const amp = idiomAmpOf(state, team).healAmp;
  const target = allies.reduce((a, b) => (a.hp / a.maxHp <= b.hp / b.maxHp ? a : b));
  target.hp = Math.min(target.maxHp, target.hp + amount * amp);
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
            recordDamageAndKill(attacker, e, 8, state);
          }
        }
        return { ...base, skill: '砸地' };
      }
      break;
    case '悬壶': healLowestAlly(state, attacker.team, 12); break;
    case '轰天':
      for (const e of state.units) {
        if (e.team !== attacker.team && e.alive && e !== target && dist(e, target as Unit) < 0.12) {
          const splash = base.dmg * 0.5;
          e.hp -= splash; e.flashMs = 220;
          recordDamageAndKill(attacker, e, splash, state);
        }
      }
      return { ...base, skill: '轰天' };
    case '影袭':
      if (attacker.firstStrike) { attacker.firstStrike = false; return { dmg: base.dmg * (1 + (attacker.critDmg + 35) / 100), crit: true, skill: '影袭' }; }
      break;
    // ── 字理新编 · 字根兵与合体字 ──
    case '生根':
      if (roll < 0.1) { attacker.hp = Math.min(attacker.maxHp, attacker.hp + 10); attacker.flashMs = 220; }
      break;
    case '燎原':
      if (roll < 0.12 && 'team' in target) {
        for (const e of state.units) {
          if (e.team !== attacker.team && e.alive && e !== target && dist(e, target as Unit) < 0.1) {
            const splash = base.dmg * 0.4;
            e.hp -= splash; e.flashMs = 220;
            recordDamageAndKill(attacker, e, splash, state);
          }
        }
        return { ...base, skill: '燎原' };
      }
      break;
    case '润物': healLowestAlly(state, attacker.team, 8); break;
    case '合文': {
      const tier2 = attacker.fusionTier === 2;
      const chance = tier2 ? FUSION_SCALE.tier2SkillChance : FUSION_SCALE.skillChance;
      const mult = tier2 ? FUSION_SCALE.tier2SkillMultiplier : FUSION_SCALE.skillMultiplier;
      if (tier2 && attacker.char === '森' && roll < 0.28) {
        healLowestAlly(state, attacker.team, 14);
      }
      if (tier2 && (attacker.char === '焱' || attacker.char === '焚') && roll < 0.22 && 'team' in target) {
        for (const e of state.units) {
          if (e.team !== attacker.team && e.alive && e !== target && dist(e, target as Unit) < 0.12) {
            const splash = base.dmg * 0.45;
            e.hp -= splash; e.flashMs = 220;
            recordDamageAndKill(attacker, e, splash, state);
          }
        }
      }
      if (roll < chance) {
        return { dmg: base.dmg * mult, crit: base.crit || (tier2 && attacker.char === '晶'), skill: tier2 ? '二阶合文' : '合文' };
      }
      break;
    }
    default: break;
  }
  return extra ? { dmg: base.dmg + extra, crit: base.crit, skill: attacker.skill } : base;
}

export function resolveDamage(attacker: Unit, target: Unit | { hp: number; maxHp: number }, state: BattleState): DamageResult {
  const idiom = idiomAmpOf(state, attacker.team);
  let dmg = attacker.atk * idiom.atk;
  let crit = false;
  const skillReady = attacker.skillUnlockLevel === null || attacker.soldierLevel >= attacker.skillUnlockLevel;
  // 攻击者所在地形：金石 +暴击率、烽火 +攻击
  const atkBonus = terrainBonusFor(state.terrain, attacker.x, attacker.y, attacker.char, attacker.type);
  const tempoDown = state.timedBuffs.some(b => b.kind === 'tempo-down' && b.team === attacker.team);
  const critRate = attacker.critRate + (atkBonus.critRate ?? 0)
    + idiom.critRate
    + (skillReady && attacker.skill === '影袭' ? 18 : 0)
    + (tempoDown ? TEMPO_BONUS.downCrit : 0);
  if (CONFIG.FEATURES.ENABLE_CRIT && Math.random() * 100 < critRate) {
    dmg *= 1 + (attacker.critDmg + idiom.critDmg) / 100;
    crit = true;
  }
  if (atkBonus.atk) dmg *= atkBonus.atk;

  // 字理相克：仅对「有字的敌方单位」生效，打墙 / 大本营不套五行
  const targetChar = 'team' in target ? (target as Unit).char : '';
  const overcome = targetChar && wuXingRelation(stateElement(state, attacker.char), stateElement(state, targetChar)) === 'overcome';
  if (overcome) {
    dmg *= WU_XING_BONUS.overcome * idiom.elementalAmp;
    if (attacker.team === 'player') {
      state.metrics.elementalStrikes += 1;
      state.ink = Math.min(INK_BURST.max, (state.ink ?? 0) + INK_BURST.onElemental);
    }
  }

  // 偏旁连横 / 相生链：同口径连通搜索，链长决定倍率
  const node = { char: attacker.char, x: attacker.x, y: attacker.y };
  const allies = state.units.filter(u => u.alive && u.team === attacker.team && u !== attacker)
    .map(u => ({ char: u.char, x: u.x, y: u.y }));
  const rc = radicalChain(node, allies);
  const gc = generateChain(node, allies, c => stateElement(state, c));
  state.metrics.radicalBest = Math.max(state.metrics.radicalBest, rc.length);
  state.metrics.generateBest = Math.max(state.metrics.generateBest, gc.length);
  if (rc.length >= 2) dmg *= chainFactor(rc.length, RADICAL_BONUS.perLink, RADICAL_BONUS.maxLinks);
  const resonance = state.timedBuffs.some(b => b.kind === 'resonance' && b.team === attacker.team);
  if (gc.length >= 2) {
    dmg *= chainFactor(gc.length, GENERATE_BONUS.perLink, GENERATE_BONUS.maxLinks)
      * (resonance ? WU_XING_BONUS.resonance : 1)
      * idiom.elementalAmp;
  }

  const haste = state.timedBuffs.some(b => b.kind === 'haste' && b.team === attacker.team);
  const morale = state.timedBuffs.some(b => b.kind === 'morale' && b.team === attacker.team);
  const split = state.timedBuffs.some(b => b.kind === 'split' && b.team === attacker.team);
  if (haste) dmg *= 1.1;
  if (morale) dmg *= 1.25;
  if (split) dmg *= 1.05;
  if (tempoDown) dmg *= TEMPO_BONUS.downAtk;
  void overcome;
  return { ...applySkillOnHit(attacker, target, state, { dmg, crit }),
    radical: rc.length, generate: gc.length };
}

function dealToUnit(attacker: Unit, target: Unit, state: BattleState) {
  const r = resolveDamage(attacker, target, state);
  const defBonus = terrainBonusFor(state.terrain, target.x, target.y, target.char, target.type);
  const defIdiom = idiomAmpOf(state, target.team);
  const reduced = r.dmg * (1 - Math.min(0.85, target.damageReduce + (defBonus.damageReduce ?? 0) + defIdiom.damageReduce));
  target.hp -= reduced;
  target.flashMs = 200;
  if (r.crit) playCue('crit');
  const xk = wuXingRelation(stateElement(state, attacker.char), stateElement(state, target.char)) === 'overcome' ? ' 相克' : '';
  const rc = r.radical && r.radical >= 2 ? ` 同旁×${r.radical}` : '';
  const gc = r.generate && r.generate >= 2 ? ` 相生×${r.generate}` : '';
  state.log.unshift(`${attacker.team === 'player' ? '我方' : '敌方'}${attacker.char}${xk}${rc}${gc}${r.crit ? ' 暴击' : ''}${r.skill ? ` [${r.skill}]` : ''} → ${target.char} -${Math.round(reduced)}`);
  if (state.log.length > 24) state.log.length = 24;
  const wasAlive = target.alive;
  recordDamageAndKill(attacker, target, reduced, state);
  if (wasAlive && !target.alive) {
    attacker.lockedTarget = false; attacker.targetUnit = null; attacker.targetType = null;
  }
}

export function moveUnit(u: Unit, state: BattleState, dt: number) {
  if (!u.alive) return;
  if (u.flashMs > 0) u.flashMs -= dt * 1000;
  if (u.frozenMs > 0) { u.frozenMs -= dt * 1000; u.state = 'idle'; return; }
  if (u.attackCooldown > 0) { u.attackCooldown -= dt; u.state = 'attacking'; return; }

  const hasTarget = findTargetForUnit(u, state);
  const buffSpeed = state.timedBuffs.some(b => (b.kind === 'ink' || b.kind === 'haste') && b.team === u.team) ? 1.4 : 1;
  const splitBuff = state.timedBuffs.some(b => b.kind === 'split' && b.team === u.team);
  const tempoUp = state.timedBuffs.some(b => b.kind === 'tempo-up' && b.team === u.team);
  const idiom = idiomAmpOf(state, u.team);
  const aspdSpeed = buffSpeed * (tempoUp ? TEMPO_BONUS.upAspd : 1) * (splitBuff ? 1.25 : 1) * idiom.aspd;
  const tb = terrainBonusFor(state.terrain, u.x, u.y, u.char, u.type);
  const terrainAspd = tb.aspd ?? 1;
  const terrainMs = tb.ms ?? 1;
  const effRange = u.attackRange * (tb.range ?? 1);
  const speed = buffSpeed * terrainMs * (tempoUp ? TEMPO_BONUS.upMs : 1);

  if (!hasTarget) {
    u.y += u.moveDir * u.moveSpeed * CONFIG.MOVE_SPEED_SCALE * speed * dt;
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
    u.y += u.moveDir * u.moveSpeed * CONFIG.MOVE_SPEED_SCALE * speed * dt;
    return;
  }

  const dx = targetX - u.x, dy = targetY - u.y;
  const distVal = Math.sqrt(dx * dx + dy * dy);
  if (distVal <= effRange) {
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
        state.log.unshift(`${u.team === 'player' ? '我方' : '敌方'}${u.char} 攻破“${(attackTarget as { char?: string }).char ?? '大本营'}” -${Math.round(r.dmg)}`);
        if (attackTarget.hp <= 0) {
          attackTarget.alive = false; attackTarget.hp = 0;
          u.lockedTarget = false; u.targetBaseIndex = null; u.targetType = null;
        }
      } else {
        dealToUnit(u, attackTarget as Unit, state);
      }
      u.attackCooldown = u.attackInterval / aspdSpeed / terrainAspd;
    }
    u.state = 'attacking';
    return;
  }

  const step = u.moveSpeed * CONFIG.MOVE_SPEED_SCALE * speed * dt;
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
