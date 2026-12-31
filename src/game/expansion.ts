/**
 * 第三轮拓展内容层（纯数据 + 纯函数）：
 *  关卡词缀 / 字帖装备 / 阵型站位 / 墨池招募 / 每日悬赏 / 拓展成就。
 * 不 import React / DOM / state，保持逻辑层可单测。
 */
import { RuneModifiers } from './content';

// ── 1. 关卡词缀 ─────────────────────────────────────────────
export type AffixTarget = 'player' | 'enemy' | 'both';

export interface Affix {
  id: string;
  name: string;
  desc: string;
  target: AffixTarget;
  apply: (m: RuneModifiers, enemy: RuneModifiers) => void;
  /** 对战场规则的额外开关 */
  rule?: 'iron-wall' | 'fast-waves' | 'no-events' | 'double-events' | 'glass-cannon';
}

export const AFFIXES: Affix[] = [
  { id: 'gale', name: '疾风', desc: '双方移速 +25%', target: 'both',
    apply: (m, e) => { m.ms *= 1.25; e.ms *= 1.25; } },
  { id: 'frost', name: '凝霜', desc: '双方攻速 -20%', target: 'both',
    apply: (m, e) => { m.aspd *= 0.8; e.aspd *= 0.8; } },
  { id: 'inkdry', name: '墨涸', desc: '我方蓝量回复 -35%', target: 'player',
    apply: m => { m.manaRegen *= 0.65; } },
  { id: 'surge', name: '文思泉涌', desc: '我方蓝量回复 +60%', target: 'player',
    apply: m => { m.manaRegen *= 1.6; } },
  { id: 'iron', name: '铁壁', desc: '我方减伤 +15%，敌方攻击 -10%', target: 'player',
    apply: (m, e) => { m.damageReduce += 0.15; e.atk *= 0.9; }, rule: 'iron-wall' },
  { id: 'sharp', name: '笔锋', desc: '双方暴击率 +15、暴击伤害 +30', target: 'both',
    apply: (m, e) => { m.critRate += 15; m.critDmg += 30; e.critRate += 15; e.critDmg += 30; } },
  { id: 'glass', name: '薄纸', desc: '双方生命 -25%、攻击 +30%', target: 'both',
    apply: (m, e) => { m.hp *= 0.75; m.atk *= 1.3; e.hp *= 0.75; e.atk *= 1.3; }, rule: 'glass-cannon' },
  { id: 'swarm', name: '蚁篆', desc: '敌方出兵更频繁，但属性 -12%', target: 'enemy',
    apply: (_m, e) => { e.atk *= 0.88; e.hp *= 0.88; }, rule: 'fast-waves' },
  { id: 'silence', name: '静墨', desc: '本关不触发战场事件', target: 'both',
    apply: () => {}, rule: 'no-events' },
  { id: 'chaos', name: '狂草', desc: '战场事件触发频率翻倍', target: 'both',
    apply: () => {}, rule: 'double-events' },
  { id: 'bulwark', name: '厚土', desc: '我方生命 +30%、移速 -10%', target: 'player',
    apply: m => { m.hp *= 1.3; m.ms *= 0.9; } },
  { id: 'elite', name: '劲敌', desc: '敌方攻击 +22%、生命 +15%', target: 'enemy',
    apply: (_m, e) => { e.atk *= 1.22; e.hp *= 1.15; } },
];

/** 按关卡号做稳定伪随机：同一关刷新前后词缀一致。 */
export function affixesForLevel(level: number, mode: string): Affix[] {
  if (mode !== 'campaign') return [];
  let seed = level * 2654435761 >>> 0;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  const pool = [...AFFIXES];
  const count = level <= 2 ? 0 : level <= 6 ? 1 : 2;
  const picked: Affix[] = [];
  for (let i = 0; i < count; i++) picked.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return picked;
}

export function applyAffixes(affixes: Affix[], player: RuneModifiers, enemy: RuneModifiers) {
  for (const a of affixes) a.apply(player, enemy);
  return affixes.flatMap(a => a.rule ? [a.rule] : []);
}

// ── 2. 字帖装备 ─────────────────────────────────────────────
export interface Scroll {
  id: string;
  name: string;
  desc: string;
  /** 基础词条，强化每级按 growth 叠加 */
  bonus: { atk?: number; hp?: number; aspd?: number; ms?: number; critRate?: number; critDmg?: number; damageReduce?: number };
  growth: { atk?: number; hp?: number; aspd?: number; ms?: number; critRate?: number; critDmg?: number };
  rarity: 'rare' | 'epic' | 'legendary';
  forgeGold: number;
  forgeFragments: number;
}

export const SCROLLS: Scroll[] = [
  { id: 'bafang', name: '八分帖', desc: '笔画方正，攻守兼备', rarity: 'rare', forgeGold: 180, forgeFragments: 12,
    bonus: { atk: 0.08, hp: 0.08 }, growth: { atk: 0.03, hp: 0.03 } },
  { id: 'kuangcao', name: '狂草帖', desc: '纵笔如风，暴烈难收', rarity: 'rare', forgeGold: 200, forgeFragments: 12,
    bonus: { atk: 0.16, critRate: 4 }, growth: { atk: 0.05, critRate: 1.5 } },
  { id: 'lishu', name: '隶书帖', desc: '蚕头燕尾，厚重不移', rarity: 'rare', forgeGold: 190, forgeFragments: 12,
    bonus: { hp: 0.2, damageReduce: 0.04 }, growth: { hp: 0.07 } },
  { id: 'xingshu', name: '行书帖', desc: '行云流水，疾而不乱', rarity: 'epic', forgeGold: 320, forgeFragments: 20,
    bonus: { aspd: 0.14, ms: 0.12 }, growth: { aspd: 0.04, ms: 0.03 } },
  { id: 'zhuanshu', name: '篆书帖', desc: '圆劲古拙，一击千钧', rarity: 'epic', forgeGold: 340, forgeFragments: 20,
    bonus: { critDmg: 30, atk: 0.08 }, growth: { critDmg: 9, atk: 0.03 } },
  { id: 'kaishu', name: '楷书帖', desc: '法度森严，字字千钧', rarity: 'epic', forgeGold: 330, forgeFragments: 20,
    bonus: { atk: 0.12, aspd: 0.08 }, growth: { atk: 0.04, aspd: 0.025 } },
  { id: 'feibai', name: '飞白帖', desc: '枯笔留白，虚实相生', rarity: 'legendary', forgeGold: 520, forgeFragments: 32,
    bonus: { critRate: 10, critDmg: 25, ms: 0.1 }, growth: { critRate: 2, critDmg: 7 } },
  { id: 'lanting', name: '兰亭帖', desc: '天下第一行书，全军气韵', rarity: 'legendary', forgeGold: 600, forgeFragments: 40,
    bonus: { atk: 0.15, hp: 0.15, aspd: 0.1 }, growth: { atk: 0.045, hp: 0.045, aspd: 0.03 } },
];

export const SCROLL_MAX_LEVEL = 5;

/** 一位士兵的装备记录；level 从 1 起（0 表示未装备）。 */
export interface EquipRecord { scrollId: string; level: number }

export function scrollBonus(rec: EquipRecord | undefined): Scroll['bonus'] {
  if (!rec) return {};
  const s = SCROLLS.find(v => v.id === rec.scrollId);
  if (!s) return {};
  const out: Scroll['bonus'] = {};
  const n = rec.level - 1;
  (Object.keys(s.bonus) as (keyof Scroll['bonus'])[]).forEach(k => {
    const base = s.bonus[k] ?? 0;
    const growth = (s.growth as Record<string, number | undefined>)[k] ?? 0;
    (out as Record<string, number>)[k] = base + growth * n;
  });
  return out;
}

/** 把字帖词条叠加到某个士兵的战斗加成（返回新的 RuneModifiers）。 */
export function withScrollBonus(m: RuneModifiers, rec: EquipRecord | undefined): RuneModifiers {
  const b = scrollBonus(rec);
  const q = { ...m };
  if (b.atk) q.atk *= 1 + b.atk;
  if (b.hp) q.hp *= 1 + b.hp;
  if (b.aspd) q.aspd *= 1 + b.aspd;
  if (b.ms) q.ms *= 1 + b.ms;
  if (b.critRate) q.critRate += b.critRate;
  if (b.critDmg) q.critDmg += b.critDmg;
  if (b.damageReduce) q.damageReduce += b.damageReduce;
  return q;
}

export function scrollUpgradeCost(rec: EquipRecord) {
  return { gold: 80 + rec.level * 70, fragments: 6 + rec.level * 4 };
}

// ── 3. 阵型站位 ─────────────────────────────────────────────
export interface BattleFormation {
  id: string;
  name: string;
  desc: string;
  /** 六个阵位由前到后；每个阵位给该位士兵的加成 */
  slots: { label: string; atk?: number; hp?: number; aspd?: number; ms?: number; critRate?: number; damageReduce?: number }[];
}

export const BATTLE_FORMATIONS: BattleFormation[] = [
  { id: 'fengshi', name: '锋矢阵', desc: '前三锋锐、后三稳固：前排攻击 +20%，后排减伤 +12%',
    slots: [
      { label: '前锋', atk: 0.2 }, { label: '左锋', atk: 0.2 }, { label: '右锋', atk: 0.2 },
      { label: '中军', damageReduce: 0.12 }, { label: '殿后', damageReduce: 0.12 }, { label: '压阵', damageReduce: 0.12 },
    ] },
  { id: 'yanxing', name: '雁行阵', desc: '两翼轻捷、中路厚重：偶数位攻速 +18%，奇数位生命 +18%',
    slots: [
      { label: '左翼', hp: 0.18 }, { label: '左二', aspd: 0.18 }, { label: '左三', hp: 0.18 },
      { label: '右三', aspd: 0.18 }, { label: '右二', hp: 0.18 }, { label: '右翼', aspd: 0.18 },
    ] },
  { id: 'fangyuan', name: '方圆阵', desc: '圆阵自守：全员生命 +12%、减伤 6%，移动 -6%',
    slots: Array.from({ length: 6 }, (_, i) => ({ label: `圆阵 ${i + 1}`, hp: 0.12, damageReduce: 0.06, ms: -0.06 })) },
  { id: 'yizib', name: '一字阵', desc: '平铺直叙：全员暴击率 +6、移速 +10%',
    slots: Array.from({ length: 6 }, (_, i) => ({ label: `横列 ${i + 1}`, critRate: 6, ms: 0.1 })) },
];

export function slotBonus(formationId: string, deployedIds: number[], soldierId: number): BattleFormation['slots'][number] | undefined {
  const f = BATTLE_FORMATIONS.find(v => v.id === formationId);
  if (!f) return undefined;
  const idx = deployedIds.indexOf(soldierId);
  return idx === -1 ? undefined : f.slots[Math.min(idx, f.slots.length - 1)];
}

export function withSlotBonus(m: RuneModifiers, slot: BattleFormation['slots'][number] | undefined): RuneModifiers {
  if (!slot) return m;
  const q = { ...m };
  if (slot.atk) q.atk *= 1 + slot.atk;
  if (slot.hp) q.hp *= 1 + slot.hp;
  if (slot.aspd) q.aspd *= 1 + slot.aspd;
  if (slot.ms) q.ms *= 1 + slot.ms;
  if (slot.critRate) q.critRate += slot.critRate;
  if (slot.damageReduce) q.damageReduce += slot.damageReduce;
  return q;
}

// ── 4. 墨池招募 ─────────────────────────────────────────────
export const RECRUIT_COST = 30;
export const RECRUIT_TEN_COST = 260;

export type RecruitKind = 'fragments' | 'scroll' | 'gold' | 'jackpot';

export interface RecruitResult { kind: RecruitKind; label: string; amount: number; scrollId?: string; soldierId?: number }

const RECRUIT_TABLE: { kind: RecruitKind; weight: number }[] = [
  { kind: 'fragments', weight: 62 }, { kind: 'scroll', weight: 16 },
  { kind: 'gold', weight: 16 }, { kind: 'jackpot', weight: 6 },
];

export function rollRecruit(soldierIds: number[], rng: () => number = Math.random): RecruitResult {
  const total = RECRUIT_TABLE.reduce((n, x) => n + x.weight, 0);
  let r = rng() * total, kind: RecruitKind = 'fragments';
  for (const x of RECRUIT_TABLE) { r -= x.weight; if (r <= 0) { kind = x.kind; break; } }
  if (kind === 'fragments') {
    const soldierId = soldierIds[Math.floor(rng() * soldierIds.length)];
    const amount = 8 + Math.floor(rng() * 15);
    return { kind, label: `兵种碎片 ×${amount}`, amount, soldierId };
  }
  if (kind === 'scroll') {
    const s = SCROLLS[Math.floor(rng() * SCROLLS.length)];
    return { kind, label: `字帖“${s.name}”`, amount: 1, scrollId: s.id };
  }
  if (kind === 'gold') return { kind, label: '金币 ×180', amount: 180 };
  return { kind, label: '墨池大吉：钻石返还 + 碎片 ×20', amount: 20 };
}

// ── 5. 每日悬赏 ─────────────────────────────────────────────
export type BountyMetric = 'wins' | 'deployedUnits' | 'tacticsUsed' | 'eventsSeen' | 'trialBest' | 'recruits';

export interface BountyDef {
  id: string;
  metric: BountyMetric;
  goal: number;
  label: string;
  reward: { gold: number; diamond: number };
}

export const BOUNTY_POOL: BountyDef[] = [
  { id: 'win1', metric: 'wins', goal: 1, label: '赢得 1 场战斗', reward: { gold: 80, diamond: 10 } },
  { id: 'win3', metric: 'wins', goal: 3, label: '赢得 3 场战斗', reward: { gold: 180, diamond: 20 } },
  { id: 'deploy15', metric: 'deployedUnits', goal: 15, label: '累计部署 15 名士兵', reward: { gold: 100, diamond: 12 } },
  { id: 'tactic5', metric: 'tacticsUsed', goal: 5, label: '使用 5 次战术指令', reward: { gold: 120, diamond: 15 } },
  { id: 'event2', metric: 'eventsSeen', goal: 2, label: '经历 2 次战场事件', reward: { gold: 90, diamond: 10 } },
  { id: 'recruit2', metric: 'recruits', goal: 2, label: '在墨池招募 2 次', reward: { gold: 60, diamond: 25 } },
];

export interface BountyState { date: string; ids: string[]; claimed: string[]; baseline: Record<string, number> }

export function todayKey(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function rollBounties(seedStr: string, count = 3): string[] {
  let seed = [...seedStr].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  return [...BOUNTY_POOL].sort(() => rnd() - 0.5).slice(0, count).map(b => b.id);
}

/** 悬赏进度：当前累计值 - 当日基线（基线在当日首次进入时记下）。 */
export function bountyProgress(b: BountyDef, state: BountyState, stats: Record<string, number>): number {
  const cur = (stats[b.metric] ?? 0) - (state.baseline[b.metric] ?? 0);
  return Math.max(0, Math.min(b.goal, cur));
}

export function initBountyState(date: string, stats: Record<string, number>): BountyState {
  const ids = rollBounties(date);
  const baseline: Record<string, number> = {};
  ids.forEach(id => {
    const b = BOUNTY_POOL.find(v => v.id === id);
    if (b && baseline[b.metric] === undefined) baseline[b.metric] = stats[b.metric] ?? 0;
  });
  return { date, ids, claimed: [], baseline };
}

// ── 6. 拓展成就 ─────────────────────────────────────────────
export interface ExpansionAchievement {
  id: string; name: string; desc: string;
  check: (c: {
    equips: number; scrollMaxLevel: number; recruits: number; bountiesClaimed: number;
    formationId: string; formationsUsedCount?: number; affixesSeen: number; mvpDamage: number;
  }) => boolean;
}

export const EXPANSION_ACHIEVEMENTS: ExpansionAchievement[] = [
  { id: 'first-scroll', name: '初得字帖', desc: '锻造或招募获得第一卷字帖', check: c => c.equips >= 1 || c.scrollMaxLevel >= 1 },
  { id: 'scroll-smith', name: '帖学大家', desc: '将一卷字帖强化到 5 级', check: c => c.scrollMaxLevel >= 5 },
  { id: 'full-equip', name: '六字皆帖', desc: '给 6 名士兵装备字帖', check: c => c.equips >= 6 },
  { id: 'recruiter', name: '墨池常客', desc: '招募 10 次', check: c => c.recruits >= 10 },
  { id: 'bounty-hunter', name: '悬赏猎手', desc: '领取 5 次每日悬赏', check: c => c.bountiesClaimed >= 5 },
  { id: 'tactician-formation', name: '阵法宗师', desc: '切换过 3 种以上阵型', check: c => (c.formationsUsedCount ?? 1) >= 3 },
  { id: 'affix-walker', name: '词缀行者', desc: '经历 8 种关卡词缀', check: c => c.affixesSeen >= 8 },
  { id: 'mvp', name: '一字破军', desc: '单场 MVP 伤害突破 500', check: c => c.mvpDamage >= 500 },
];
