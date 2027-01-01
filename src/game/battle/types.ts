import { TerrainCell, TempoState, WuXing } from '../innovation';

export interface Unit {
  id: number;
  soldierId: number;
  name: string;
  team: 'player' | 'enemy';
  x: number; y: number;
  hp: number; maxHp: number;
  atk: number; aspd: number; moveSpeed: number;
  detectRange: number; attackRange: number;
  attackCooldown: number; attackInterval: number;
  alive: boolean;
  weapon: string; char: string; type: string;
  critRate: number; critDmg: number;
  skill: string; skillUnlockLevel: number | null; soldierLevel: number;
  damageReduce: number;
  buffMs: number;
  frozenMs: number;
  firstStrike: boolean;
  targetUnit: Unit | null;
  targetWall: Wall | null;
  targetBaseIndex: number | null;
  targetType: 'unit' | 'wall' | 'base' | null;
  lockedTarget: boolean;
  moveDir: number;
  state: 'idle' | 'moving' | 'attacking';
  flashMs: number;
  /** 合体字标记（合字战术产物），带「合文」技能 */
  fused: boolean;
  /** 合字的来源两字，用于战报与图鉴 */
  fusionFrom?: [string, string];
  /** 合字阶数（1 = 一阶，2 = 二阶破境） */
  fusionTier?: 1 | 2;
}

export interface Wall { x: number; y: number; hp: number; maxHp: number; alive: boolean; team: 'player' | 'enemy'; type: 'wall'; }
export interface BaseChar { char: string; hp: number; maxHp: number; alive: boolean; }

export interface BattleModifiers {
  atk: number; hp: number; aspd: number; ms: number; critRate: number; critDmg: number;
  manaRegen: number; damageReduce: number; startMana: number;
}

export interface BattleMetrics {
  /** 我方造成的总伤害 */
  damage: number;
  /** 我方击杀数 */
  kills: number;
  /** 本场出兵数 / 战术数 */
  deployed: number;
  tactics: number;
  /** soldierId → 累计伤害 */
  byUnit: Record<string, number>;
  /** 字理相克触发次数 */
  elementalStrikes: number;
  /** 当前连续击杀 / 最高连续击杀 */
  combo: number;
  maxCombo: number;
  /** 本场最长同旁链 / 最长相生链 / 成势次数 */
  radicalBest: number;
  generateBest: number;
  tempoChains: number;
  /** 二阶合字次数 / 挥毫释放次数 */
  tier2Fusions?: number;
  inkStrikes?: number;
}

export interface BattleEventState { name: string; desc: string; remainingMs: number; kind: string; }

export interface BattleState {
  units: Unit[];
  playerWalls: Wall[]; enemyWalls: Wall[];
  playerBase: { chars: BaseChar[] }; enemyBase: { chars: BaseChar[] };
  hand: number[];
  mana: number; maxMana: number;
  level: number;
  mode: 'campaign' | 'trial' | 'arena' | 'ascend';
  gameOver: boolean; winner: 'player' | 'enemy' | null;
  aiTimer: number; aiCooldown: number;
  eventTimer: number;
  unitIdCounter: number;
  modifiers: BattleModifiers;
  /** 词缀作用于敌方的一侧（与 modifiers 对偶） */
  enemyModifiers: BattleModifiers;
  /** 本关词缀 id 列表与规则开关 */
  affixes: string[];
  rules: string[];
  metrics: BattleMetrics;
  difficulty: number;
  activeEvent: BattleEventState | null;
  timedBuffs: { kind: string; remainingMs: number; team: 'player' | 'enemy' }[];
  wave: number;
  elapsedMs: number;
  log: string[];
  /** 九宫地形（同关稳定伪随机），地貌迁移事件会重排 */
  terrain: TerrainCell[];
  terrainShift: number;
  /** 本场合字次数 */
  fusionCount: number;
  /** 笔势：按手动落子笔画数累积的节奏状态 */
  tempo: TempoState;
  /** 墨韵值（0..100），满值可主动释放「挥毫」大招 */
  ink?: number;
  /** 理盘：战中赋行覆盖（字 → 五行），只在 BattleState 内，不入存档 */
  glyphElements: Record<string, WuXing>;
  /** 字盘·编队序列：玩家配置的出兵序列（字 + 落位带），自动部署只执行此序列 */
  deployPlan: { id: number; lane: 0 | 1 | 2 }[];
  /** 编队序列执行游标 */
  planCursor: number;
  /** 理盘：赋行冷却剩余（ms）与本场赋行次数，防止每帧挑克制属性 */
  glyphAssignCooldownMs: number;
  glyphAssignCount: number;
  /** 战斗暂停开关 */
  paused?: boolean;
  /** 每次状态变化的回调，由 React 订阅 */
  onFrame?: (s: BattleState) => void;
  onLog?: (msg: string) => void;
}
