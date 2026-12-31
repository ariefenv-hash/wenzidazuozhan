/**
 * 内容层：章节、阵法（羁绊）、战前符文、战场事件、战术指令、成就、商店。
 * 全部是纯数据 + 纯函数，供状态层与战斗引擎消费，不含任何视觉或样式代码。
 */

// ── 章节 / 关卡 ──────────────────────────────────────────────
export interface Chapter {
  id: number;
  title: string;
  subtitle: string;
  from: number;
  to: number;
  bossLevels: number[];
  flavor: string;
}

export const CHAPTERS: Chapter[] = [
  { id: 1, title: '起笔 行伍', subtitle: '一字一兵，初成阵列', from: 1, to: 5, bossLevels: [5],
    flavor: '仓颉造字，天雨粟，鬼夜哭。第一笔落下，行伍自成。' },
  { id: 2, title: '转锋 远袭', subtitle: '弓弩相望，隔阵交锋', from: 6, to: 10, bossLevels: [10],
    flavor: '笔画渐长，锋芒不再只在一寸之间。' },
  { id: 3, title: '布势 玄门', subtitle: '咒旗并起，法度森然', from: 11, to: 16, bossLevels: [13, 16],
    flavor: '字能载道，亦能载兵。玄门一开，阵中另有天地。' },
  { id: 4, title: '合围 营造', subtitle: '炮垒森森，寸土必争', from: 17, to: 23, bossLevels: [20, 23],
    flavor: '城墙由字砌成，每一块都写着守与攻。' },
  { id: 5, title: '决胜 统御', subtitle: '将帅同心，一令如山', from: 24, to: 30, bossLevels: [27, 30],
    flavor: '千军万马，不过一纸之间。' },
  { id: 6, title: '无尽 纸上山河', subtitle: '墨未干，战未止', from: 31, to: 9999, bossLevels: [],
    flavor: '纸有尽，意无穷。' },
];

export function chapterOf(level: number): Chapter {
  return CHAPTERS.find(c => level >= c.from && level <= c.to) ?? CHAPTERS[CHAPTERS.length - 1];
}

export function isBossLevel(level: number): boolean {
  return CHAPTERS.some(c => c.bossLevels.includes(level));
}

export function levelTitle(level: number): string {
  const c = chapterOf(level);
  return `第 ${level} 关 ${c.title}${isBossLevel(level) ? '（首领）' : ''}`;
}

// ── 阵法（羁绊）──────────────────────────────────────────────
export interface Formation {
  id: string;
  name: string;
  tag: string;
  required: number;
  desc: string;
  bonus: { atk?: number; hp?: number; aspd?: number; ms?: number; critRate?: number; critDmg?: number; manaRegen?: number; damageReduce?: number };
}

export const FORMATIONS: Formation[] = [
  { id: 'xingwu', name: '同袍行伍', tag: '行伍', required: 3,
    desc: '上阵 3 名“行伍”：全军生命 +12%、攻击 +6%', bonus: { hp: 0.12, atk: 0.06 } },
  { id: 'fengxian', name: '锋线突击', tag: '锋线', required: 3,
    desc: '上阵 3 名“锋线”：全军攻速 +12%、移速 +8%', bonus: { aspd: 0.12, ms: 0.08 } },
  { id: 'yuanxi', name: '远袭交错', tag: '远袭', required: 2,
    desc: '上阵 2 名“远袭”：全军暴击率 +8%', bonus: { critRate: 8 } },
  { id: 'xuanmen', name: '玄门法度', tag: '玄门', required: 3,
    desc: '上阵 3 名“玄门”：蓝量回复 +40%', bonus: { manaRegen: 0.4 } },
  { id: 'jianbi', name: '坚壁不移', tag: '坚壁', required: 1,
    desc: '上阵 1 名“坚壁”：全军减伤 8%', bonus: { damageReduce: 0.08 } },
  { id: 'tongyu', name: '统御三军', tag: '统御', required: 3,
    desc: '上阵 3 名“统御”：全军攻击 +15%、减伤 10%', bonus: { atk: 0.15, damageReduce: 0.1 } },
  { id: 'jixing', name: '疾行如风', tag: '疾行', required: 2,
    desc: '上阵 2 名“疾行”：全军移速 +18%', bonus: { ms: 0.18 } },
  { id: 'renxin', name: '仁心济世', tag: '仁心', required: 2,
    desc: '上阵 2 名“仁心”：全军生命 +18%', bonus: { hp: 0.18 } },
  { id: 'yingzao', name: '营造有方', tag: '营造', required: 2,
    desc: '上阵 2 名“营造”：全军暴击伤害 +25', bonus: { critDmg: 25 } },
  { id: 'zigen', name: '字根同源', tag: '字根', required: 2,
    desc: '上阵 2 名“字根”：蓝量回复 +25%、全军暴击率 +4', bonus: { manaRegen: 0.25, critRate: 4 } },
];

// ── 战前符文（三选一）────────────────────────────────────────
export interface Rune {
  id: string;
  name: string;
  desc: string;
  apply: (m: RuneModifiers) => void;
}

export interface RuneModifiers {
  atk: number; hp: number; aspd: number; ms: number; critRate: number;
  critDmg: number; manaRegen: number; damageReduce: number; startMana: number;
}

export function emptyRuneModifiers(): RuneModifiers {
  return { atk: 1, hp: 1, aspd: 1, ms: 1, critRate: 0, critDmg: 0, manaRegen: 1, damageReduce: 0, startMana: 0 };
}

export const RUNES: Rune[] = [
  { id: 'drum', name: '战鼓', desc: '全军攻击 +18%', apply: m => { m.atk *= 1.18; } },
  { id: 'gale', name: '疾风', desc: '全军移速 +20%、攻速 +10%', apply: m => { m.ms *= 1.2; m.aspd *= 1.1; } },
  { id: 'rampart', name: '坚壁', desc: '全军生命 +25%、减伤 10%', apply: m => { m.hp *= 1.25; m.damageReduce += 0.1; } },
  { id: 'fury', name: '暴烈', desc: '暴击率 +18%、暴击伤害 +40', apply: m => { m.critRate += 18; m.critDmg += 40; } },
  { id: 'spring', name: '回春', desc: '初始蓝量 +8，蓝量回复 +35%', apply: m => { m.startMana += 8; m.manaRegen *= 1.35; } },
  { id: 'scheme', name: '奇谋', desc: '全军攻击 +8%、生命 +8%、攻速 +8%', apply: m => { m.atk *= 1.08; m.hp *= 1.08; m.aspd *= 1.08; } },
];

export function rollRunes(count = 3): Rune[] {
  return [...RUNES].sort(() => Math.random() - 0.5).slice(0, count);
}

// ── 战场事件 ────────────────────────────────────────────────
export type BattleEventKind = 'rain' | 'arrows' | 'morale' | 'fog' | 'supply' | 'ink' | 'resonance' | 'terrainShift';

export interface BattleEvent {
  kind: BattleEventKind;
  name: string;
  desc: string;
}

export const BATTLE_EVENTS: BattleEvent[] = [
  { kind: 'rain', name: '天降甘霖', desc: '双方场上单位回复 20% 生命' },
  { kind: 'arrows', name: '流矢如雨', desc: '双方场上单位各损失 12% 生命' },
  { kind: 'morale', name: '士气高涨', desc: '我方 20 秒内攻击 +25%' },
  { kind: 'fog', name: '墨雾弥漫', desc: '双方索敌范围缩小，20 秒后恢复' },
  { kind: 'supply', name: '辎重抵达', desc: '立即获得 10 点蓝量' },
  { kind: 'ink', name: '笔走龙蛇', desc: '我方全军攻速 +30%，持续 20 秒' },
  { kind: 'resonance', name: '五行共鸣', desc: '我方 20 秒内相生链伤害 +20%' },
  { kind: 'terrainShift', name: '地貌迁移', desc: '九宫地形重新排布，落点吉凶另算' },
];

export function rollBattleEvent(): BattleEvent {
  return BATTLE_EVENTS[Math.floor(Math.random() * BATTLE_EVENTS.length)];
}

// ── 战术指令 ────────────────────────────────────────────────
export type TacticId = 'reinforce' | 'heal' | 'storm' | 'freeze' | 'haste' | 'fuse' | 'inscribe';

export interface Tactic {
  id: TacticId;
  name: string;
  desc: string;
  cost: number;
}

export const TACTICS: Tactic[] = [
  { id: 'reinforce', name: '增援', desc: '从手牌随机派 2 名士兵登场', cost: 8 },
  { id: 'heal', name: '疗阵', desc: '我方全体回复 30% 生命', cost: 10 },
  { id: 'storm', name: '雷击', desc: '敌方全体损失 18% 当前生命', cost: 12 },
  { id: 'freeze', name: '凝墨', desc: '敌方 4 秒内停止移动与攻击', cost: 9 },
  { id: 'haste', name: '疾书', desc: '我方全军 8 秒内攻速与移速 +40%', cost: 7 },
  { id: 'fuse', name: '合字', desc: '场上两字按合字谱合成合体字；无配方时拆字为锋（全军攻速 +25%）', cost: 10 },
  { id: 'inscribe', name: '题铭', desc: '引动五行相生链，我方 10 秒内相生伤害 +20%', cost: 9 },
];

// ── 成就 ────────────────────────────────────────────────────
export interface Achievement {
  id: string;
  name: string;
  desc: string;
  check: (s: AchievementContext) => boolean;
}

export interface AchievementContext {
  wins: number;
  deployedUnits: number;
  maxLevel: number;
  ownedCount: number;
  trialBest: number;
  ascensions: number;
  tacticsUsed: number;
  formationsActive: number;
  fusions: number;
  terrainsSeen: number;
  elementalStrikes: number;
  radicalBest: number;
  generateBest: number;
  tempoChains: number;
  tier2Fusions?: number;
  inkStrikes?: number;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-blood', name: '初战告捷', desc: '赢得第一场战斗', check: s => s.wins >= 1 },
  { id: 'ten-wins', name: '百战之师', desc: '累计获胜 10 场', check: s => s.wins >= 10 },
  { id: 'full-deploy', name: '六字成阵', desc: '上阵满 6 名士兵', check: s => s.deployedUnits >= 6 },
  { id: 'collector', name: '字库渐丰', desc: '解锁 10 个兵种', check: s => s.ownedCount >= 10 },
  { id: 'all-words', name: '字库大成', desc: '解锁 16 个兵种', check: s => s.ownedCount >= 16 },
  { id: 'all-words-21', name: '仓颉再世', desc: '解锁全部 21 个兵种', check: s => s.ownedCount >= 21 },
  { id: 'chapter3', name: '玄门初启', desc: '通关第 16 关', check: s => s.maxLevel > 16 },
  { id: 'ascend', name: '破格飞升', desc: '完成一次飞升', check: s => s.ascensions >= 1 },
  { id: 'trial10', name: '无尽笔墨', desc: '试炼达到 10 波', check: s => s.trialBest >= 10 },
  { id: 'tactician', name: '运筹帷幄', desc: '累计使用 20 次战术指令', check: s => s.tacticsUsed >= 20 },
  { id: 'formation3', name: '阵法大家', desc: '同时激活 3 个阵法', check: s => s.formationsActive >= 3 },
  { id: 'first-fusion', name: '初合字灵', desc: '完成第一次合字', check: s => s.fusions >= 1 },
  { id: 'fusion-master', name: '仓颉遗法', desc: '累计合字 8 次', check: s => s.fusions >= 8 },
  { id: 'tier2-fusion', name: '三叠成灵', desc: '完成一次二阶合字（森/焱/晶/焚）', check: s => (s.tier2Fusions ?? 0) >= 1 },
  { id: 'terrain-walker', name: '九宫行者', desc: '见过全部 6 种九宫地形', check: s => s.terrainsSeen >= 6 },
  { id: 'elemental', name: '五行相克', desc: '触发 50 次字理相克', check: s => s.elementalStrikes >= 50 },
  { id: 'first-radical', name: '同旁三连', desc: '凑出 3 字同部首相邻链', check: s => s.radicalBest >= 3 },
  { id: 'radical-four', name: '偏旁连横', desc: '凑出 4 字同部首相邻链', check: s => s.radicalBest >= 4 },
  { id: 'generate-three', name: '相生不绝', desc: '凑出 3 字五行相生链', check: s => s.generateBest >= 3 },
  { id: 'first-tempo', name: '落笔成势', desc: '第一次按笔画节奏成势', check: s => s.tempoChains >= 1 },
  { id: 'tempo-master', name: '笔走龙蛇', desc: '累计成势 8 次', check: s => s.tempoChains >= 8 },
  { id: 'ink-strike', name: '落纸惊雷', desc: '释放一次“挥毫”满韵大招', check: s => (s.inkStrikes ?? 0) >= 1 },
];

// ── 商店 ────────────────────────────────────────────────────
export interface ShopOffer {
  soldierId: number;
  amount: number;
  goldCost: number;
  diamondCost: number;
}

export function rollShopOffers(soldierIds: number[], count = 4): ShopOffer[] {
  const shuffled = [...soldierIds].sort(() => Math.random() - 0.5).slice(0, count);
  return shuffled.map(id => ({
    soldierId: id,
    amount: 6 + Math.floor(Math.random() * 10),
    goldCost: 120 + Math.floor(Math.random() * 180),
    diamondCost: 0,
  }));
}
