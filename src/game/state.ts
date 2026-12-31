/**
 * 全局唯一状态容器 + 极简外部 store（React 用 useSyncExternalStore 订阅）。
 * 逻辑层不 import 任何 React / UI 模块。
 */
import { CONFIG } from './config';
import { SOLDIER_DATA } from './soldiers';
import { FORMATIONS, Formation, RUNES, emptyRuneModifiers, RuneModifiers } from './content';
import { EquipRecord, BountyState, initBountyState } from './expansion';
import { InnovationStats, TerrainId } from './innovation';

export interface GameStats {
  wins: number;
  losses: number;
  deployedUnits: number;
  tacticsUsed: number;
  eventsSeen: number;
  totalDamage: number;
}

export interface GameSettings {
  difficulty: number;      // 1..5，影响敌方属性缩放
  battleSpeed: number;     // 0.5..3
  autoDeploy: boolean;
  sound: boolean;
  reduceMotion: boolean;
}

export interface GameState {
  resources: { gold: number; diamond: number; exp: number };
  maxUnlockedLevel: number;
  headquarters: {
    camp: { level: number; hp: number; maxHp: number; mana: number; maxMana: number; hpPerLevel: number; manaPerLevel: number };
  };
  deployedIds: number[];
  currentSoldierId: number | null;
  battleState: unknown | null;
  stats: GameStats;
  achievements: string[];
  trialBest: number;
  arenaWins: number;
  shopOffers: { soldierId: number; amount: number; goldCost: number; diamondCost: number }[];
  /** 当前战前符文 id（进入战斗时结算为 RuneModifiers） */
  runeId: string | null;
  settings: GameSettings;
  // ── 第三轮拓展 ──
  /** 字帖库存（字帖 id 可重复） */
  scrollInventory: string[];
  /** soldierId → 已装备字帖及强化等级 */
  equips: Record<number, EquipRecord>;
  /** 当前阵型 id */
  formationId: string;
  /** 用过的阵型，供成就判定 */
  formationsUsed: string[];
  /** 每日悬赏状态 */
  bounties: BountyState;
  /** 累计领取悬赏次数 / 招募次数 */
  bountiesClaimed: number;
  recruits: number;
  /** 见过的关卡词缀 */
  affixesSeen: string[];
  /** 最近一场 MVP 伤害 */
  lastMvpDamage: number;
  /** 字理新编累计统计（合字 / 地形阅历 / 相克次数） */
  innovation: InnovationStats;
}

export function createInitialState(): GameState {
  return {
    resources: { ...CONFIG.INITIAL_RESOURCES },
    maxUnlockedLevel: 1,
    headquarters: {
      camp: {
        level: 1, hp: 360, maxHp: 360, mana: 23, maxMana: 23,
        hpPerLevel: CONFIG.CAMP_HP_PER_LEVEL,
        manaPerLevel: CONFIG.CAMP_MANA_PER_LEVEL,
      },
    },
    deployedIds: [],
    currentSoldierId: null,
    battleState: null,
    stats: { wins: 0, losses: 0, deployedUnits: 0, tacticsUsed: 0, eventsSeen: 0, totalDamage: 0 },
    achievements: [],
    trialBest: 0,
    arenaWins: 0,
    shopOffers: [],
    runeId: null,
    settings: { difficulty: 2, battleSpeed: 1, autoDeploy: false, sound: true, reduceMotion: false },
    scrollInventory: [],
    equips: {},
    formationId: 'fengshi',
    formationsUsed: ['fengshi'],
    bounties: initBountyState(todayKeyLocal(new Date()), {
      wins: 0, deployedUnits: 0, tacticsUsed: 0, eventsSeen: 0, trialBest: 0, recruits: 0,
    }),
    bountiesClaimed: 0,
    recruits: 0,
    affixesSeen: [],
    lastMvpDamage: 0,
    innovation: { fusions: 0, fusionChars: [], terrainsSeen: [] as TerrainId[],
      elementalStrikes: 0, radicalBest: 0, generateBest: 0, tempoChains: 0,
      tier2Fusions: 0, inkStrikes: 0 },
  };
}

export const game: GameState = createInitialState();

const listeners = new Set<() => void>();
let snapshotVersion = 0;
let snapshot: GameState = { ...game };

/** 通知订阅者；逻辑层任何写入 game 之后调用。 */
export function notify() {
  snapshotVersion += 1;
  snapshot = { ...game };
  listeners.forEach(fn => fn());
}
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function getSnapshot() { return snapshot; }
export function getVersion() { return snapshotVersion; }

/** 把存档字段覆盖进单例（保持 game 引用不变）。 */
export function applyState(saved: Partial<GameState>) {
  Object.keys(saved).forEach(k => { (game as unknown as Record<string, unknown>)[k] = (saved as Record<string, unknown>)[k]; });
  notify();
}

// ── 派生：阵法与符文 ────────────────────────────────────────
export function activeFormations(): Formation[] {
  const deployed = game.deployedIds
    .map(id => SOLDIER_DATA.find(s => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
  return FORMATIONS.filter(f => deployed.filter(s => s.tags.includes(f.tag)).length >= f.required);
}

export function formationModifiers(): RuneModifiers {
  const m = emptyRuneModifiers();
  for (const f of activeFormations()) {
    const b = f.bonus;
    if (b.atk) m.atk *= 1 + b.atk;
    if (b.hp) m.hp *= 1 + b.hp;
    if (b.aspd) m.aspd *= 1 + b.aspd;
    if (b.ms) m.ms *= 1 + b.ms;
    if (b.critRate) m.critRate += b.critRate;
    if (b.critDmg) m.critDmg += b.critDmg;
    if (b.manaRegen) m.manaRegen += b.manaRegen;
    if (b.damageReduce) m.damageReduce += b.damageReduce;
  }
  return m;
}

export function currentModifiers(): RuneModifiers {
  const m = formationModifiers();
  const runeId = game.runeId;
  if (runeId) RUNES.find(r => r.id === runeId)?.apply(m);
  return m;
}


/** 悬赏系统读取的累计指标快照（与 game.stats 同源 + recruits）。 */
export function bountyStats(): Record<string, number> {
  return {
    wins: game.stats.wins,
    deployedUnits: game.stats.deployedUnits,
    tacticsUsed: game.stats.tacticsUsed,
    eventsSeen: game.stats.eventsSeen,
    trialBest: game.trialBest,
    recruits: game.recruits,
  };
}

/** 拓展成就上下文。 */
export function expansionAchievementContext() {
  const levels = Object.values(game.equips).map(e => e.level);
  return {
    equips: Object.keys(game.equips).length,
    scrollMaxLevel: levels.length ? Math.max(...levels) : 0,
    recruits: game.recruits,
    bountiesClaimed: game.bountiesClaimed,
    formationId: game.formationId,
    formationsUsedCount: Array.isArray(game.formationsUsed) ? game.formationsUsed.length : 1,
    affixesSeen: game.affixesSeen.length,
    mvpDamage: game.lastMvpDamage,
  };
}

/** 每日首次进入时刷新悬赏（按本地日期），返回是否刷新。 */
export function refreshBountiesIfNeeded(now = new Date()): boolean {
  const key = todayKeyLocal(now);
  if (game.bounties?.date === key) return false;
  game.bounties = initBountyState(key, bountyStats());
  notify();
  return true;
}
function todayKeyLocal(now: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
