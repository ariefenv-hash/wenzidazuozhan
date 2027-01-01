/**
 * 战斗引擎：初始化、逐帧推进、战场事件、战术指令、胜负与奖励。
 * 纯逻辑层，不 import React / DOM；每帧由 React 侧 rAF 调用 stepBattle。
 */
import { CONFIG } from '../config';
import { SOLDIER_DATA } from '../soldiers';
import { emptyRuneModifiers, rollBattleEvent, TACTICS, TacticId, isBossLevel, ACHIEVEMENTS, AchievementContext } from '../content';
import {
  game, currentModifiers, activeFormations, notify,
  expansionAchievementContext,
} from '../state';
import { generateWallUnits } from './geometry';
import { moveUnit } from './combat';
import { spawnEnemyWave } from './ai';
import { createUnit } from './units';
import { playCue } from '../audio';
import {
  Affix, affixesForLevel, applyAffixes, EXPANSION_ACHIEVEMENTS, AFFIXES,
} from '../expansion';
import { BattleState, Unit } from './types';
import {
  FUSION_SCALE, findFusion, rollTerrainLayout, terrainSummary, TerrainId,
  emptyTempo, advanceTempo, TEMPO_BONUS, strokesOf,
  selectBestFusionPair, activeIdiomsForChars, INK_BURST, GLYPH_ASSIGN, WU_XING, WuXing,
  glyphOf,
} from '../innovation';

function elementOfBase(char: string): WuXing { return glyphOf(char)?.element ?? '土'; }

export type BattleMode = 'campaign' | 'trial' | 'arena' | 'ascend';

export function initBattleState(mode: BattleMode, level: number): BattleState {
  const camp = game.headquarters.camp;
  const baseHpPerChar = Math.floor(camp.maxHp / 3);
  const makeBase = () => ([
    { char: '大', hp: baseHpPerChar, maxHp: baseHpPerChar, alive: true },
    { char: '本', hp: baseHpPerChar, maxHp: baseHpPerChar, alive: true },
    { char: '营', hp: baseHpPerChar, maxHp: baseHpPerChar, alive: true },
  ]);
  const owned = SOLDIER_DATA.filter(s => s.owned);
  let hand: number[];
  if (owned.length <= CONFIG.HAND_SIZE) hand = owned.map(s => s.id);
  else {
    const deployed = game.deployedIds.filter(id => owned.some(s => s.id === id));
    const others = owned.filter(s => !game.deployedIds.includes(s.id)).map(s => s.id);
    hand = [...deployed, ...others].slice(0, CONFIG.HAND_SIZE);
  }
  // 关卡词缀：稳定伪随机（同关同词缀），同时作用于玩家与敌方两侧加成
  const affixList: Affix[] = affixesForLevel(level, mode);
  const mods = currentModifiers();
  const enemyMods = emptyRuneModifiers();
  const rules = applyAffixes(affixList, mods, enemyMods);
  const playerWalls = generateWallUnits('player', 0.78);
  if (rules.includes('iron-wall')) playerWalls.forEach(w => { w.hp = 2; w.maxHp = 2; });
  const aiCooldown = (mode === 'trial' ? 4 : CONFIG.AI_BASE_COOLDOWN) * (rules.includes('fast-waves') ? 0.6 : 1);
  const terrain = rollTerrainLayout(level, mode);
  // 地形阅历：进入战场即记入档案（供成就 / 图鉴）
  const seen = new Set(terrain.map(c => c.id));
  for (const id of seen) {
    if (!game.innovation.terrainsSeen.includes(id as TerrainId)) game.innovation.terrainsSeen.push(id as TerrainId);
  }
  return {
    units: [],
    playerWalls,
    enemyWalls: generateWallUnits('enemy', 0.22),
    playerBase: { chars: makeBase() }, enemyBase: { chars: makeBase() },
    hand,
    mana: camp.mana + mods.startMana,
    maxMana: camp.maxMana + mods.startMana,
    level, mode,
    gameOver: false, winner: null,
    aiTimer: 0, aiCooldown,
    eventTimer: 0,
    unitIdCounter: 0,
    modifiers: mods,
    enemyModifiers: enemyMods,
    affixes: affixList.map(a => a.id),
    rules,
    metrics: { damage: 0, kills: 0, deployed: 0, tactics: 0, byUnit: {}, elementalStrikes: 0,
      combo: 0, maxCombo: 0, radicalBest: 0, generateBest: 0, tempoChains: 0,
      tier2Fusions: 0, inkStrikes: 0 },
    difficulty: game.settings.difficulty,
    activeEvent: null,
    timedBuffs: [],
    wave: 0,
    elapsedMs: 0,
    log: ['战鼓已响，落字成兵',
      `九宫地形：${terrainSummary(terrain)}`,
      ...affixList.map(a => `本关词缀【${a.name}】：${a.desc}`)],
    terrain,
    terrainShift: 0,
    fusionCount: 0,
    tempo: emptyTempo(),
    ink: 0,
    glyphElements: {},
    deployPlan: [],
    planCursor: 0,
    glyphAssignCooldownMs: 0,
    glyphAssignCount: 0,
    paused: false,
  };
}

export function deployById(state: BattleState, id: number, x: number, y: number): boolean {
  const s = SOLDIER_DATA.find(v => v.id === id);
  if (!s || state.gameOver || state.mana < s.manaCost) return false;
  if (x < 0 || x > 1 || y <= CONFIG.PLAYER_SPAWN_MIN_Y || y > CONFIG.PLAYER_SPAWN_MAX_Y) return false;
  state.mana -= s.manaCost;
  const unit = createUnit(s, x, y, 'player', state);
  state.units.push(unit);
  // 笔势：只按「落子笔画数」推进节奏，上场触发技 / 增援战术不计入
  state.ink = Math.min(INK_BURST.max, (state.ink ?? 0) + INK_BURST.onDeploy);
  const tempo = advanceTempo(state.tempo, strokesOf(unit.char));
  if (tempo.formed) {
    const kind = tempo.dir === 'up' ? 'tempo-up' : 'tempo-down';
    state.timedBuffs.push({ kind, remainingMs: TEMPO_BONUS.durationMs, team: 'player' });
    state.metrics.tempoChains += 1;
    state.ink = Math.min(INK_BURST.max, (state.ink ?? 0) + INK_BURST.onTempo);
    const eff = tempo.dir === 'up' ? '全军攻速 +20%、移速 +15%' : '全军攻击 +18%、暴击率 +6';
    state.log.unshift(`笔势（${tempo.dir === 'up' ? '行笔' : '收锋'} ×${TEMPO_BONUS.threshold}）成势：${eff}（10 秒）`);
  } else if (tempo.count >= 2) {
    state.log.unshift(`笔势（${tempo.dir === 'up' ? '行笔' : '收锋'}）${tempo.count}/${TEMPO_BONUS.threshold}（${unit.char} ${strokesOf(unit.char)} 画）`);
  }
  // 上场触发型技能：同样遵守 skillUnlockLevel 门槛
  const skillReady = s.skillUnlockLevel === null || s.level >= s.skillUnlockLevel;
  if (skillReady && s.skill === '指挥') {
    state.units.filter(u => u.team === 'player').forEach(u => { u.damageReduce = Math.min(0.6, u.damageReduce + 0.15); });
    state.units.filter(u => u.team === 'enemy').forEach(u => { u.hp = Math.min(u.hp, u.maxHp * 0.9); });
    state.log.unshift('“司”指挥：全军减伤，敌军气血折损');
  }
  if (skillReady && (s.skill === '仙力加持' || s.skill === '扛旗')) {
    const bonus = s.skill === '仙力加持' ? 1.1 : 1.12;
    state.units.filter(u => u.team === 'player').forEach(u => { u.atk *= bonus; });
    state.log.unshift(`“${s.name}”${s.skill}：全军攻击提升`);
  }
  if (skillReady && s.skill === '运筹') {
    state.units.filter(u => u.team === 'player').forEach(u => { u.damageReduce = Math.min(0.6, u.damageReduce + 0.12); });
  }
  // 字根兵上场触发技：曜（暴击）/ 望舒（移速）
  if (skillReady && s.skill === '曜') {
    state.units.filter(u => u.team === 'player').forEach(u => { u.critRate += 6; });
    state.log.unshift('“日”曜：全军暴击率 +6');
  }
  if (skillReady && s.skill === '望舒') {
    state.units.filter(u => u.team === 'player').forEach(u => { u.moveSpeed *= 1.12; });
    state.log.unshift('“月”望舒：全军移速 +12%');
  }
  game.stats.deployedUnits += 1;
  state.metrics.deployed += 1;
  playCue('deploy');
  return true;
}

export function useTactic(state: BattleState, id: TacticId): boolean {
  const t = TACTICS.find(v => v.id === id);
  if (!t || state.gameOver || state.mana < t.cost) return false;
  state.mana -= t.cost;
  game.stats.tacticsUsed += 1;
  state.metrics.tactics += 1;
  const allies = state.units.filter(u => u.alive && u.team === 'player');
  const enemies = state.units.filter(u => u.alive && u.team === 'enemy');
  switch (id) {
    case 'reinforce': {
      const picks = [...state.hand].sort(() => Math.random() - 0.5).slice(0, 2);
      for (const sid of picks) {
        const s = SOLDIER_DATA.find(v => v.id === sid);
        if (s) state.units.push(createUnit(s, 0.2 + Math.random() * 0.6, 0.6 + Math.random() * 0.3, 'player', state));
      }
      break;
    }
    case 'heal': allies.forEach(u => { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.3); u.flashMs = 300; }); break;
    case 'storm': enemies.forEach(u => {
      const dmg = u.hp * 0.18;
      u.hp -= dmg; u.flashMs = 300;
      state.metrics.damage += dmg;
      if (u.hp <= 0) {
        u.alive = false; u.hp = 0;
        state.metrics.kills += 1; state.metrics.combo += 1;
        state.metrics.maxCombo = Math.max(state.metrics.maxCombo, state.metrics.combo);
      }
    }); break;
    case 'freeze': enemies.forEach(u => { u.frozenMs = 4000; }); break;
    case 'haste': state.timedBuffs.push({ kind: 'haste', remainingMs: 8000, team: 'player' }); break;
    case 'fuse': tryFuse(state); break;
    case 'inscribe':
      state.timedBuffs.push({ kind: 'resonance', remainingMs: 10000, team: 'player' });
      state.log.unshift('题铭：五行相生链引动，相生伤害 +20%');
      break;
  }
  state.log.unshift(`战术“${t.name}”发动`);
  playCue('tactic');
  notify();
  return true;
}

/** 释放「挥毫 · 落纸惊雷」满韵大招：全场重击 + 凝墨 + 轻微回春 */
export function triggerInkBurst(state: BattleState): boolean {
  if (state.gameOver || (state.ink ?? 0) < INK_BURST.max) return false;
  state.ink = 0;
  state.metrics.inkStrikes = (state.metrics.inkStrikes ?? 0) + 1;
  game.innovation.inkStrikes = (game.innovation.inkStrikes ?? 0) + 1;
  const chainBoost = 1 + Math.max(0, state.metrics.radicalBest - 1) * 0.08
    + Math.max(0, state.metrics.generateBest - 1) * 0.08;
  const enemies = state.units.filter(u => u.alive && u.team === 'enemy');
  const allies = state.units.filter(u => u.alive && u.team === 'player');
  let totalDmg = 0;
  for (const e of enemies) {
    const dmg = (INK_BURST.baseDamage + e.maxHp * INK_BURST.damagePctOfMaxHp) * chainBoost;
    e.hp -= dmg; e.flashMs = 360; e.frozenMs = Math.max(e.frozenMs, INK_BURST.freezeMs);
    totalDmg += dmg; state.metrics.damage += dmg;
    if (e.hp <= 0) {
      e.alive = false; e.hp = 0;
      state.metrics.kills += 1; state.metrics.combo += 1;
      state.metrics.maxCombo = Math.max(state.metrics.maxCombo, state.metrics.combo);
    }
  }
  for (const a of allies) {
    a.hp = Math.min(a.maxHp, a.hp + a.maxHp * INK_BURST.healPct);
    a.flashMs = 260;
  }
  state.timedBuffs.push({ kind: 'morale', remainingMs: 5000, team: 'player' });
  state.log.unshift(`挥毫“落纸惊雷”！震伤敌军 ${enemies.length} 字（总伤 ${Math.round(totalDmg)}），凝墨 1.8s，全军回春`);
  playCue('win');
  notify();
  return true;
}

/**
 * 合字战术：在场上己方单位里按 selectBestFusionPair 选最优配方（支持一阶与二阶破境），
 * 合成为带「合文」技能的合体字；无配方时退化为「拆字为锋」全军攻速 +25%。
 */
export function tryFuse(state: BattleState, pair?: [Unit, Unit]): { fused: boolean; recipe?: ReturnType<typeof findFusion> } {
  const mine = state.units.filter(u => u.alive && u.team === 'player');
  const chosen = pair && pair[0] !== pair[1] && pair.every(u => mine.includes(u))
    ? { pair, recipe: findFusion(pair[0].char, pair[1].char) }
    : null;
  const found = chosen?.recipe ? { pair: chosen.pair, recipe: chosen.recipe } : selectBestFusionPair(mine);
  const picked = found?.pair ?? null;
  if (!picked || !found) {
    state.timedBuffs.push({ kind: 'split', remainingMs: 8000, team: 'player' });
    state.log.unshift('拆字为锋：无字可合，拆笔画为锋，全军攻速 +25%（8 秒）');
    return { fused: false };
  }
  const [a, b] = picked;
  const r = found.recipe;
  const isTier2 = r.tier === 2;
  const boost = isTier2 ? FUSION_SCALE.tier2Boost : 1;
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  const fused: Unit = {
    ...a,
    id: state.unitIdCounter++,
    char: r.result, name: r.result,
    x, y,
    hp: Math.round((a.hp + b.hp) * FUSION_SCALE.hp * boost * 0.5),
    maxHp: Math.round((a.maxHp + b.maxHp) * FUSION_SCALE.hp * boost * 0.5),
    atk: (a.atk + b.atk) * FUSION_SCALE.atk * boost * 0.5,
    aspd: Math.max(a.aspd, b.aspd) * FUSION_SCALE.aspd * (isTier2 ? 1.08 : 1),
    moveSpeed: Math.max(a.moveSpeed, b.moveSpeed),
    attackRange: Math.max(a.attackRange, b.attackRange) * FUSION_SCALE.range,
    attackCooldown: 0, attackInterval: 1 / Math.max(0.1, Math.max(a.aspd, b.aspd) * FUSION_SCALE.aspd * (isTier2 ? 1.08 : 1)),
    critRate: Math.max(a.critRate, b.critRate) + (isTier2 ? 6 : 0),
    critDmg: Math.max(a.critDmg, b.critDmg) + (isTier2 ? 20 : 0),
    skill: '合文', skillUnlockLevel: null, soldierLevel: Math.max(a.soldierLevel, b.soldierLevel),
    damageReduce: Math.min(0.65, Math.max(a.damageReduce, b.damageReduce) + (isTier2 ? 0.08 : 0)),
    alive: true, frozenMs: 0, flashMs: 360, firstStrike: true,
    targetUnit: null, targetWall: null, targetBaseIndex: null, targetType: null, lockedTarget: false,
    state: 'idle', fused: true, fusionFrom: [a.char, b.char], fusionTier: isTier2 ? 2 : 1,
  };
  a.alive = false; b.alive = false;
  state.units = state.units.filter(u => u.alive);
  state.units.push(fused);
  state.fusionCount += 1;
  state.ink = Math.min(INK_BURST.max, (state.ink ?? 0) + (isTier2 ? INK_BURST.onFusion + 12 : INK_BURST.onFusion));
  const iv = game.innovation;
  iv.fusions += 1;
  if (isTier2) {
    state.metrics.tier2Fusions = (state.metrics.tier2Fusions ?? 0) + 1;
    iv.tier2Fusions = (iv.tier2Fusions ?? 0) + 1;
  }
  if (!iv.fusionChars.includes(r.result)) iv.fusionChars.push(r.result);
  state.log.unshift(`${isTier2 ? '二阶合字' : '合字'}：${a.char} + ${b.char} → ${r.result}（${r.method}），${r.note}`);
  playCue('tactic');
  return { fused: true, recipe: r };
}

/** 理盘·合字台：当前场上全部可合对（含二阶），供玩家点选而非自动挑最优 */
export function listFusionPairs(state: BattleState): { a: Unit; b: Unit; result: string; tier: number }[] {
  const mine = state.units.filter(u => u.alive && u.team === 'player');
  const out: { a: Unit; b: Unit; result: string; tier: number }[] = [];
  for (let i = 0; i < mine.length; i++) {
    for (let j = i + 1; j < mine.length; j++) {
      const r = findFusion(mine[i].char, mine[j].char);
      if (r) out.push({ a: mine[i], b: mine[j], result: r.result, tier: r.tier ?? 1 });
    }
  }
  return out;
}

/** 理盘·合字台：玩家点选一对再合，扣蓝与自动挑最优同口径 */
export function fusePair(state: BattleState, a: Unit, b: Unit): boolean {
  const t = TACTICS.find(v => v.id === 'fuse');
  if (!t || state.gameOver || state.mana < t.cost) return false;
  const mine = state.units.filter(u => u.alive && u.team === 'player');
  if (a === b || !mine.includes(a) || !mine.includes(b)) return false;
  const r = findFusion(a.char, b.char);
  if (!r) return false;
  state.mana -= t.cost;
  game.stats.tacticsUsed += 1;
  state.metrics.tactics += 1;
  const res = tryFuse(state, [a, b]);
  state.log.unshift(`战术“${t.name}”发动`);
  notify();
  return res.fused;
}

/** 字盘·编队序列：玩家配置「哪几个字、按什么顺序、落在哪一路」，系统只负责按蓝量执行 */
export function setDeployPlan(state: BattleState, slots: { id: number; lane: 0 | 1 | 2 }[]): { ok: boolean; reason?: string } {
  const clean = slots.slice(0, CONFIG.DEPLOY_PLAN.maxSlots)
    .filter(v => state.hand.includes(v.id) && [0, 1, 2].includes(v.lane));
  if (clean.length !== slots.slice(0, CONFIG.DEPLOY_PLAN.maxSlots).length)
    return { ok: false, reason: '序列含不可用字或落位带' };
  state.deployPlan = clean.map(v => ({ id: v.id, lane: v.lane }));
  state.planCursor = 0;
  state.log.unshift(clean.length
    ? `编队序列已设定：${clean.map(v => `${SOLDIER_DATA.find(s => s.id === v.id)?.name ?? '?'}→${['左', '中', '右'][v.lane]}路`).join(' / ')}`
    : '编队序列已清空，自动部署回落为手牌轮转');
  notify();
  return { ok: true };
}

/** 按序列投放 n 个字；返回实际成功投放数。手动「整队投放」与自动部署共用同一条执行路径 */
export function runDeployPlan(state: BattleState, limit: number): number {
  const plan = state.deployPlan ?? [];
  if (!plan.length || state.gameOver) return 0;
  let done = 0;
  for (let k = 0; k < limit; k++) {
    const slot = plan[(state.planCursor ?? 0) % plan.length];
    const s = SOLDIER_DATA.find(v => v.id === slot.id);
    if (!s || state.mana < s.manaCost + CONFIG.DEPLOY_PLAN.autoReserve) break;
    const x = CONFIG.DEPLOY_PLAN.laneX[slot.lane] + (Math.random() - 0.5) * 0.1;
    const y = 0.62 + Math.random() * 0.28;
    if (!deployById(state, slot.id, x, y)) break;
    state.planCursor = (state.planCursor ?? 0) + 1;
    done++;
  }
  if (done) notify();
  return done;
}

/** 理盘·赋行：战中可改字的五行；每行配额 + 每局次数 + 冷却，不占蓝量也不占墨韵 */
export function assignGlyphElement(state: BattleState, char: string, el: WuXing): { ok: boolean; reason?: string } {
  if (state.gameOver) return { ok: false, reason: '战斗已结束' };
  if (!WU_XING.includes(el)) return { ok: false, reason: '未知五行' };
  if (state.glyphAssignCooldownMs > 0) return { ok: false, reason: `赋行冷却 ${Math.ceil(state.glyphAssignCooldownMs / 1000)}s` };
  const owned = state.hand.some(id => SOLDIER_DATA.find(s => s.id === id)?.name === char)
    || state.units.some(u => u.alive && u.team === 'player' && u.char === char);
  if (!owned) return { ok: false, reason: '该字不在本局可用字中' };
  if (state.glyphAssignCount >= GLYPH_ASSIGN.maxPerBattle)
    return { ok: false, reason: `本局赋行次数已用尽（${GLYPH_ASSIGN.maxPerBattle}）` };
  const others = Object.entries(state.glyphElements).filter(([c, v]) => c !== char && v === el).length;
  if (state.glyphElements[char] !== el && others >= GLYPH_ASSIGN.quotaPerElement)
    return { ok: false, reason: `「${el}」行配额已满（${GLYPH_ASSIGN.quotaPerElement} 字）` };
  if (el === elementOfBase(char)) delete state.glyphElements[char];
  else state.glyphElements[char] = el;
  state.glyphAssignCooldownMs = GLYPH_ASSIGN.cooldownMs;
  state.glyphAssignCount += 1;
  state.log.unshift(`赋行：「${char}」改隶 ${el}（第 ${state.glyphAssignCount}/${GLYPH_ASSIGN.maxPerBattle} 次，冷却 ${GLYPH_ASSIGN.cooldownMs / 1000}s）`);
  notify();
  return { ok: true };
}

function triggerEvent(state: BattleState) {
  const ev = rollBattleEvent();
  state.activeEvent = { name: ev.name, desc: ev.desc, remainingMs: 20000, kind: ev.kind };
  game.stats.eventsSeen += 1;
  const allies = state.units.filter(u => u.alive && u.team === 'player');
  const enemies = state.units.filter(u => u.alive && u.team === 'enemy');
  switch (ev.kind) {
    case 'rain': [...allies, ...enemies].forEach(u => { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.2); }); break;
    case 'arrows': [...allies, ...enemies].forEach(u => { u.hp -= u.maxHp * 0.12; if (u.hp <= 0) u.alive = false; }); break;
    case 'morale': state.timedBuffs.push({ kind: 'morale', remainingMs: 20000, team: 'player' }); break;
    case 'fog': break; // 索敌范围由 targeting.ts 读 activeEvent.kind
    case 'supply': state.mana = Math.min(state.maxMana, state.mana + 10); break;
    case 'ink': state.timedBuffs.push({ kind: 'ink', remainingMs: 20000, team: 'player' }); break;
    case 'resonance':
      state.timedBuffs.push({ kind: 'resonance', remainingMs: 20000, team: 'player' });
      break;
    case 'terrainShift':
      state.terrainShift += 1;
      state.terrain = rollTerrainLayout(state.level, state.mode, state.terrainShift);
      for (const c of state.terrain) {
        if (!game.innovation.terrainsSeen.includes(c.id)) game.innovation.terrainsSeen.push(c.id);
      }
      state.log.unshift(`地貌迁移：九宫重排为 ${terrainSummary(state.terrain)}`);
      break;
  }
  state.log.unshift(`战场事件【${ev.name}】：${ev.desc}`);
  playCue('event');
}

export function stepBattle(state: BattleState, dtSec: number) {
  if (state.gameOver || state.paused) return;
  const dt = Math.min(dtSec, CONFIG.MAX_DELTA);
  state.elapsedMs += dt * 1000;
  const playerChars = state.units.filter(u => u.alive && u.team === 'player').map(u => u.char);
  const idiomManaBonus = activeIdiomsForChars(playerChars).reduce((n, id) => n + (id.bonus.manaRegen ?? 0), 0);
  const regen = CONFIG.MANA_REGEN_PER_SEC * (state.modifiers.manaRegen + idiomManaBonus)
    * (state.units.some(u => u.alive && u.team === 'player' && u.skill === '运筹'
      && (u.skillUnlockLevel === null || u.soldierLevel >= u.skillUnlockLevel)) ? 1.5 : 1);
  state.mana = Math.min(state.maxMana, state.mana + dt * regen);

  state.glyphAssignCooldownMs = Math.max(0, state.glyphAssignCooldownMs - dt * 1000);
  state.timedBuffs = state.timedBuffs.filter(b => (b.remainingMs -= dt * 1000) > 0);
  if (state.activeEvent) {
    state.activeEvent.remainingMs -= dt * 1000;
    if (state.activeEvent.remainingMs <= 0) state.activeEvent = null;
  }

  for (const u of state.units) if (u.alive) moveUnit(u, state, dt);
  state.units = state.units.filter(u => u.alive);

  state.aiTimer += dt;
  if (state.aiTimer >= state.aiCooldown) { state.aiTimer = 0; spawnEnemyWave(state); }
  state.eventTimer += dt;
  const eventInterval = CONFIG.EVENT_INTERVAL_SEC * (state.rules.includes('double-events') ? 0.5 : 1);
  if (!state.rules.includes('no-events') && state.eventTimer >= eventInterval) {
    state.eventTimer = 0; triggerEvent(state);
  }

  // 自动部署 = 执行玩家配置的编队序列（配置权归玩家，执行权归系统）；
  // 未配置序列时回落到旧的手牌轮转，保证既有局不受影响。
  if (game.settings.autoDeploy && state.mode !== 'arena' && state.units.filter(u => u.team === 'player').length < 10) {
    if (state.deployPlan?.length) runDeployPlan(state, 1);
    else {
      const s = SOLDIER_DATA.find(v => v.id === state.hand[Math.floor(state.elapsedMs / 900) % state.hand.length]);
      if (s && state.mana >= s.manaCost + 4) {
        deployById(state, s.id, 0.18 + Math.random() * 0.64, 0.62 + Math.random() * 0.28);
      }
    }
  }

  const playerAlive = state.playerBase.chars.some(c => c.alive);
  const enemyAlive = state.enemyBase.chars.some(c => c.alive);
  if (!playerAlive || !enemyAlive) {
    state.gameOver = true;
    state.winner = playerAlive ? 'player' : 'enemy';
    finishBattle(state);
    return;
  }
  if (state.log.length > 24) state.log.length = 24;
}

export interface BattleReward {
  gold: number; diamond: number; exp: number;
  fragments: { name: string; amount: number }[];
  title: string; subtitle: string;
  gained: string[];
  metrics: BattleState['metrics'];
  mvpId: number | null;
  mvpDamage: number;
  affixes: string[];
}

export let lastReward: BattleReward | null = null;

export function finishBattle(state: BattleState) {
  const won = state.winner === 'player';
  playCue(won ? 'win' : 'lose');
  if (won) game.stats.wins += 1; else game.stats.losses += 1;
  const base = CONFIG.REWARD;
  const levelBonus = Math.floor(state.level / 4);
  const gold = base.gold + levelBonus * 12 + (isBossLevel(state.level) ? 80 : 0);
  const diamond = base.diamond + (isBossLevel(state.level) ? 30 : 0);
  const exp = base.exp + levelBonus;
  game.resources.gold += gold; game.resources.diamond += diamond; game.resources.exp += exp;

  const shuffled = [...SOLDIER_DATA].sort(() => Math.random() - 0.5);
  const fragments = shuffled.slice(0, Math.min(base.kinds, shuffled.length)).map(s => {
    const amount = base.fragMin + Math.floor(Math.random() * (base.fragMax - base.fragMin + 1));
    s.fragments += amount;
    return { name: s.name, amount };
  });

  if (won && state.mode === 'campaign' && state.level >= game.maxUnlockedLevel) game.maxUnlockedLevel = state.level + 1;
  if (state.mode === 'trial') game.trialBest = Math.max(game.trialBest, state.wave);
  if (won && state.mode === 'arena') game.arenaWins += 1;
  if (won && state.mode === 'ascend' && game.currentSoldierId !== null) {
    const s = SOLDIER_DATA.find(v => v.id === game.currentSoldierId);
    if (s && s.ascension < CONFIG.MAX_ASCENSION) { s.ascension += 1; s.level = 1; }
  }

  game.innovation.elementalStrikes += state.metrics.elementalStrikes;
  const iv = game.innovation;
  iv.radicalBest = Math.max(iv.radicalBest ?? 0, state.metrics.radicalBest);
  iv.generateBest = Math.max(iv.generateBest ?? 0, state.metrics.generateBest);
  iv.tempoChains = (iv.tempoChains ?? 0) + state.metrics.tempoChains;
  // 词缀阅历 / MVP 伤害写入档案（供拓展成就与图鉴展示）
  for (const id of state.affixes) if (!game.affixesSeen.includes(id)) game.affixesSeen.push(id);
  const byUnit = state.metrics.byUnit;
  const mvpId = Object.keys(byUnit).sort((a, b) => byUnit[b] - byUnit[a])[0];
  const mvpDamage = mvpId ? Math.round(byUnit[mvpId]) : 0;
  game.lastMvpDamage = Math.max(game.lastMvpDamage, mvpDamage);
  const gained = [...checkAchievements(), ...checkExpansionAchievements()];
  lastReward = {
    gold, diamond, exp, fragments,
    title: won ? '大捷' : '败北',
    subtitle: won ? `${state.mode === 'trial' ? `撑过 ${state.wave} 波` : `攻破第 ${state.level} 关`}` : '大本营三字尽失',
    gained,
    metrics: state.metrics,
    mvpId: mvpId ? Number(mvpId) : null,
    mvpDamage,
    affixes: state.affixes.slice(),
  };
  notify();
}

export function achievementContext(): AchievementContext {
  return {
    wins: game.stats.wins,
    deployedUnits: game.stats.deployedUnits,
    maxLevel: game.maxUnlockedLevel,
    ownedCount: SOLDIER_DATA.filter(s => s.owned).length,
    trialBest: game.trialBest,
    ascensions: SOLDIER_DATA.reduce((n, s) => n + s.ascension, 0),
    tacticsUsed: game.stats.tacticsUsed,
    formationsActive: activeFormations().length,
    fusions: game.innovation.fusions,
    terrainsSeen: game.innovation.terrainsSeen.length,
    elementalStrikes: game.innovation.elementalStrikes,
    radicalBest: game.innovation.radicalBest ?? 0,
    generateBest: game.innovation.generateBest ?? 0,
    tempoChains: game.innovation.tempoChains ?? 0,
    tier2Fusions: game.innovation.tier2Fusions ?? 0,
    inkStrikes: game.innovation.inkStrikes ?? 0,
  };
}

export function checkAchievements(): string[] {
  const ctx = achievementContext();
  const gained: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!game.achievements.includes(a.id) && a.check(ctx)) { game.achievements.push(a.id); gained.push(a.name); }
  }
  return gained;
}

export function defaultModifiers() { return emptyRuneModifiers(); }


export function checkExpansionAchievements(): string[] {
  const ctx = expansionAchievementContext();
  const gained: string[] = [];
  for (const a of EXPANSION_ACHIEVEMENTS) {
    if (!game.achievements.includes(a.id) && a.check(ctx)) { game.achievements.push(a.id); gained.push(a.name); }
  }
  return gained;
}

/** 词缀 id → 展示数据（供 UI，不带样式） */
export function affixView(id: string) { return AFFIXES.find(a => a.id === id); }
