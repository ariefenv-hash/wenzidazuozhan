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
import { BattleState } from './types';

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
    metrics: { damage: 0, kills: 0, deployed: 0, tactics: 0, byUnit: {}, combo: 0, maxCombo: 0 },
    difficulty: game.settings.difficulty,
    activeEvent: null,
    timedBuffs: [],
    wave: 0,
    elapsedMs: 0,
    log: ['战鼓已响，落字成兵', ...affixList.map(a => `本关词缀 · ${a.name}：${a.desc}`)],
  };
}

export function deployById(state: BattleState, id: number, x: number, y: number): boolean {
  const s = SOLDIER_DATA.find(v => v.id === id);
  if (!s || state.gameOver || state.mana < s.manaCost) return false;
  if (x < 0 || x > 1 || y <= CONFIG.PLAYER_SPAWN_MIN_Y || y > CONFIG.PLAYER_SPAWN_MAX_Y) return false;
  state.mana -= s.manaCost;
  const unit = createUnit(s, x, y, 'player', state);
  state.units.push(unit);
  // 上场触发型技能：同样遵守 skillUnlockLevel 门槛
  const skillReady = s.skillUnlockLevel === null || s.level >= s.skillUnlockLevel;
  if (skillReady && s.skill === '指挥') {
    state.units.filter(u => u.team === 'player').forEach(u => { u.damageReduce = Math.min(0.6, u.damageReduce + 0.15); });
    state.units.filter(u => u.team === 'enemy').forEach(u => { u.hp = Math.min(u.hp, u.maxHp * 0.9); });
    state.log.unshift('「司」指挥：全军减伤，敌军气血折损');
  }
  if (skillReady && (s.skill === '仙力加持' || s.skill === '扛旗')) {
    const bonus = s.skill === '仙力加持' ? 1.1 : 1.12;
    state.units.filter(u => u.team === 'player').forEach(u => { u.atk *= bonus; });
    state.log.unshift(`「${s.name}」${s.skill}：全军攻击提升`);
  }
  if (skillReady && s.skill === '运筹') {
    state.units.filter(u => u.team === 'player').forEach(u => { u.damageReduce = Math.min(0.6, u.damageReduce + 0.12); });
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
    case 'storm': enemies.forEach(u => { u.hp -= u.hp * 0.18; u.flashMs = 300; if (u.hp <= 0) u.alive = false; }); break;
    case 'freeze': enemies.forEach(u => { u.frozenMs = 4000; }); break;
    case 'haste': state.timedBuffs.push({ kind: 'haste', remainingMs: 8000, team: 'player' }); break;
  }
  state.log.unshift(`战术「${t.name}」发动`);
  playCue('tactic');
  notify();
  return true;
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
  }
  state.log.unshift(`战场事件 · ${ev.name}：${ev.desc}`);
  playCue('event');
}

export function stepBattle(state: BattleState, dtSec: number) {
  if (state.gameOver) return;
  const dt = Math.min(dtSec, CONFIG.MAX_DELTA);
  state.elapsedMs += dt * 1000;
  const regen = CONFIG.MANA_REGEN_PER_SEC * state.modifiers.manaRegen
    * (state.units.some(u => u.alive && u.team === 'player' && u.skill === '运筹'
      && (u.skillUnlockLevel === null || u.soldierLevel >= u.skillUnlockLevel)) ? 1.5 : 1);
  state.mana = Math.min(state.maxMana, state.mana + dt * regen);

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

  // 自动部署（设置项开启时，蓝量够就按手牌顺序在下半区落子）
  if (game.settings.autoDeploy && state.mode !== 'arena' && state.units.filter(u => u.team === 'player').length < 10) {
    const s = SOLDIER_DATA.find(v => v.id === state.hand[Math.floor(state.elapsedMs / 900) % state.hand.length]);
    if (s && state.mana >= s.manaCost + 4) {
      deployById(state, s.id, 0.18 + Math.random() * 0.64, 0.62 + Math.random() * 0.28);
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
