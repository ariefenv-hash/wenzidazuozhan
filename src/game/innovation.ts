/**
 * 字理新编 · 创意玩法内容层（纯数据 + 纯函数）
 *
 * 本层是 **D 层二创 / 游戏化设定**，不属于 AOSP 真源，也不冒充文字学考据：
 *  · 笔画数、汉字结构、构字法（会意 / 形声 / 同文）可逐字核对通用规范；
 *  · 五行归类是按字义做的**游戏化映射**（如 日→火、月→水），不是姓名学或《说文》结论；
 *  · 五行相生相克用公开的五行常识表；合字谱只收真实汉字，不造字。
 *
 * 灵感参考（只取机制思路，未复制任何代码 / 数据表）：
 *  · 仓颉 · Cangjie（偏旁合字、双阶组词）https://yangsong0626.github.io/cangjie/
 *  · 汉字工艺 Chinese Character Craft（物品 ⇄ 汉字 ⇄ 部首 双向拆解）
 *  · 字灵战记（捡部件拼字得技能）、漢字戰爭（部首→武器→元素）
 *  · 名字决斗（笔画五行、相邻两字相生则强）
 *  · MarmoTD / Arcane Keep / Mindustry（地形给属性增益、高地扩射程）
 *  · 自走棋羁绊与三合一升星（Synera / dsh-auto-chess）
 *
 * 不 import React / DOM / state，保持逻辑层可单测。
 */

// ── 1. 字形档案（笔画 / 结构 / 五行 / 部首 / 字源短句）──────────
export type WuXing = '金' | '木' | '水' | '火' | '土';
export type GlyphStructure = '独体' | '左右' | '上下' | '半包围' | '全包围' | '品字';

export interface GlyphProfile {
  char: string;
  strokes: number;
  structure: GlyphStructure;
  element: WuXing;
  radical: string;
  origin: string;
}

/** 21 字，笔画与结构按通用规范手写核对；五行为游戏化归类。 */
export const GLYPH_PROFILES: GlyphProfile[] = [
  { char: '兵', strokes: 7, structure: '上下', element: '金', radical: '八', origin: '双手持斤，兵之本义为兵器' },
  { char: '卒', strokes: 8, structure: '上下', element: '金', radical: '十', origin: '衣上有识，隶役之服' },
  { char: '弓', strokes: 3, structure: '独体', element: '木', radical: '弓', origin: '以近穷远，象弦弧之形' },
  { char: '工', strokes: 3, structure: '独体', element: '土', radical: '工', origin: '巧饰也，象人有规矩' },
  { char: '奴', strokes: 5, structure: '左右', element: '土', radical: '女', origin: '从女从又，手持役使之义' },
  { char: '盾', strokes: 9, structure: '半包围', element: '金', radical: '目', origin: '瞂也，所以扞身蔽目' },
  { char: '营', strokes: 11, structure: '上下', element: '土', radical: '艹', origin: '币居也，四周垒土而居' },
  { char: '师', strokes: 6, structure: '左右', element: '金', radical: '巾', origin: '二千五百人为师，从帀从𠂤' },
  { char: '司', strokes: 5, structure: '半包围', element: '金', radical: '口', origin: '臣司事于外者，从反后' },
  { char: '仙', strokes: 5, structure: '左右', element: '木', radical: '亻', origin: '人在山上，长生迁去' },
  { char: '咒', strokes: 8, structure: '上下', element: '水', radical: '口', origin: '从口从兄，祝告之辞' },
  { char: '医', strokes: 7, structure: '半包围', element: '木', radical: '匚', origin: '盛弓弩矢器，后借为治病之工' },
  { char: '旗', strokes: 14, structure: '左右', element: '木', radical: '方', origin: '熊旗五游，以象罚星' },
  { char: '炮', strokes: 9, structure: '左右', element: '火', radical: '火', origin: '从火包声，裹物而烧' },
  { char: '隐', strokes: 11, structure: '左右', element: '土', radical: '阝', origin: '蔽也，从𨸏㥯声' },
  { char: '相', strokes: 9, structure: '左右', element: '木', radical: '目', origin: '省视也，从目从木' },
  { char: '木', strokes: 4, structure: '独体', element: '木', radical: '木', origin: '冒也，冒地而生，东方之行' },
  { char: '火', strokes: 4, structure: '独体', element: '火', radical: '火', origin: '燬也，南方之行，炎而上' },
  { char: '日', strokes: 4, structure: '独体', element: '火', radical: '日', origin: '实也，太阳之精不亏' },
  { char: '月', strokes: 4, structure: '独体', element: '水', radical: '月', origin: '阙也，太阴之精' },
  { char: '水', strokes: 4, structure: '独体', element: '水', radical: '水', origin: '准也，北方之行，象众水并流' },
];

/**
 * 合体字档案：合字谱的 11 个结果字。
 * 之前合体字没有字形档案，elementOf 会静默回退「土」，导致合字后
 * 相克 / 相生 / 地形 / 同旁链全部按错五行结算——这是字理新编的真实缺口。
 * 单独成表，不并入 GLYPH_PROFILES（后者严格对应 21 个可招募兵种字）。
 */
export const FUSION_GLYPHS: GlyphProfile[] = [
  { char: '明', strokes: 8, structure: '左右', element: '火', radical: '日', origin: '从囧从月，日月相照而明' },
  { char: '林', strokes: 8, structure: '左右', element: '木', radical: '木', origin: '平土有丛木曰林，二木相并' },
  { char: '炎', strokes: 8, structure: '上下', element: '火', radical: '火', origin: '火光上也，两火相叠' },
  { char: '昌', strokes: 8, structure: '上下', element: '火', radical: '日', origin: '美言也，从日从曰' },
  { char: '沐', strokes: 7, structure: '左右', element: '水', radical: '氵', origin: '濯发也，从水木声' },
  { char: '江', strokes: 6, structure: '左右', element: '水', radical: '氵', origin: '从水工声，本专指长江' },
  { char: '杠', strokes: 7, structure: '左右', element: '木', radical: '木', origin: '床前横木也，从木工声' },
  { char: '杲', strokes: 8, structure: '上下', element: '火', radical: '木', origin: '明也，日在木上' },
  { char: '杳', strokes: 8, structure: '上下', element: '木', radical: '木', origin: '冥也，日在木下' },
  { char: '炅', strokes: 8, structure: '上下', element: '火', radical: '火', origin: '见也，从火日，光明之貌' },
  { char: '朋', strokes: 8, structure: '左右', element: '水', radical: '月', origin: '两月相并，朋本为凤之古文' },
  // —— 二阶合字（品字 / 叠字破境）——
  { char: '森', strokes: 12, structure: '品字', element: '木', radical: '木', origin: '木多貌，三木相叠为森' },
  { char: '焱', strokes: 12, structure: '品字', element: '火', radical: '火', origin: '火华也，三火并燃为焱' },
  { char: '晶', strokes: 12, structure: '品字', element: '火', radical: '日', origin: '精光也，三日并照为晶' },
  { char: '焚', strokes: 12, structure: '上下', element: '火', radical: '火', origin: '烧田也，林木遇火而焚' },
];

export function glyphOf(char: string): GlyphProfile | undefined {
  return GLYPH_PROFILES.find(g => g.char === char) ?? FUSION_GLYPHS.find(g => g.char === char);
}
export function radicalOf(char: string): string {
  return glyphOf(char)?.radical ?? '';
}
export function strokesOf(char: string): number {
  return glyphOf(char)?.strokes ?? 0;
}
export function elementOf(char: string): WuXing {
  return glyphOf(char)?.element ?? '土';
}

// ── 2. 五行相生相克 ─────────────────────────────────────────
export const WU_XING: WuXing[] = ['木', '火', '土', '金', '水'];
/** 相生：木生火、火生土、土生金、金生水、水生木 */
const GENERATES: Record<WuXing, WuXing> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
/** 相克：木克土、土克水、水克火、火克金、金克木 */
const OVERCOMES: Record<WuXing, WuXing> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

export type WuXingRelation = 'generate' | 'overcome' | 'same' | 'neutral';
/** a 相对 b 的关系：a 生 b / a 克 b / 同气 / 无涉 */
export function wuXingRelation(a: WuXing, b: WuXing): WuXingRelation {
  if (a === b) return 'same';
  if (GENERATES[a] === b) return 'generate';
  if (OVERCOMES[a] === b) return 'overcome';
  return 'neutral';
}

/** 数值口径集中于此，便于调平与单测 */
/** 理盘赋行：每行最多可覆盖的字数、单次墨韵代价与冷却（取舍，不可一键最优） */
/** 赋行不占任何资源条（蓝量已是稀缺带宽，墨韵专属挥毫），靠三重决策稀缺性约束 */
export const GLYPH_ASSIGN = {
  quotaPerElement: 2,
  maxPerBattle: 6,
  cooldownMs: 3000,
};

export const WU_XING_BONUS = {
  /** 攻击者五行克目标：伤害倍率 */
  overcome: 1.18,
  /** 己方相邻且相生：伤害倍率（参考「相邻两字相生就猛」） */
  adjacentGenerate: 1.08,
  /** 相邻判定半径（归一化坐标） */
  adjacentRadius: 0.12,
  /** 「题铭 / 五行共鸣」期间相生链额外倍率 */
  resonance: 1.2,
};

export function elementDamageFactor(attackerChar: string, targetChar: string): number {
  return wuXingRelation(elementOf(attackerChar), elementOf(targetChar)) === 'overcome'
    ? WU_XING_BONUS.overcome : 1;
}

// ── 2b. 偏旁连横 / 相生链长（纯函数，供 combat 与 UI 共读同一口径）───
/** 同部首相邻链的口径与倍率；链长从 2 起算，逐段递减，封顶避免滚雪球 */
export const RADICAL_BONUS = {
  radius: 0.18,
  perLink: 0.08,
  maxLinks: 3,
};

/** 相生链：相邻且五行相生的己方单位连通分量大小（含攻击者自身） */
export const GENERATE_BONUS = {
  perLink: 0.08,
  maxLinks: 3,
};

export interface ChainNode { char: string; x: number; y: number }

/** 以 attacker 为起点，在 nodes 中做「相邻 + 判定函数」的连通搜索，返回链长与成员字 */
export function chainFrom(attacker: ChainNode, nodes: ChainNode[],
  accept: (a: ChainNode, b: ChainNode) => boolean, radius: number): { length: number; chars: string[] } {
  const seen = new Set<ChainNode>([attacker]);
  const queue: ChainNode[] = [attacker];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of nodes) {
      if (seen.has(n) || Math.hypot(n.x - cur.x, n.y - cur.y) >= radius) continue;
      if (!accept(cur, n)) continue;
      seen.add(n); queue.push(n);
    }
  }
  return { length: seen.size, chars: [...seen].map(n => n.char) };
}

/** 同部首链：同 radical 才连，链长 ≥2 才有加成 */
export function radicalChain(attacker: ChainNode, allies: ChainNode[]) {
  return chainFrom(attacker, allies.filter(n => n !== attacker),
    (a, b) => radicalOf(a.char) !== '' && radicalOf(a.char) === radicalOf(b.char), RADICAL_BONUS.radius);
}

/** 相生链：任一方向相生才连（沿用原 adjacentGenerate 语义） */
export function generateChain(attacker: ChainNode, allies: ChainNode[],
  element: (char: string) => WuXing = elementOf) {
  return chainFrom(attacker, allies.filter(n => n !== attacker),
    (a, b) => {
      const ea = element(a.char), eb = element(b.char);
      return wuXingRelation(ea, eb) === 'generate' || wuXingRelation(eb, ea) === 'generate';
    }, WU_XING_BONUS.adjacentRadius);
}

export function chainFactor(length: number, perLink: number, maxLinks: number): number {
  return 1 + Math.min(Math.max(length - 1, 0), maxLinks) * perLink;
}

// ── 2c. 笔势（笔画节奏）────────────────────────────────────
export type TempoDir = 'up' | 'down' | 'flat';
export interface TempoState {
  last: number | null;
  dir: TempoDir;
  count: number;
  chains: number;
}

export const TEMPO_BONUS = {
  /** 连续同向落子达到此数即成势 */
  threshold: 3,
  durationMs: 10000,
  /** 行笔（笔画递增）：攻速 / 移速；收锋（递减）：攻击 / 暴击 */
  upAspd: 1.2, upMs: 1.15, downAtk: 1.18, downCrit: 6,
};

export function emptyTempo(): TempoState {
  return { last: null, dir: 'flat', count: 0, chains: 0 };
}

/** 记录一次落子，返回本次是否成势与方向；纯函数，不写状态、不碰 DOM */
export function advanceTempo(t: TempoState, strokes: number): { formed: boolean; dir: TempoDir; count: number } {
  if (strokes <= 0) return { formed: false, dir: t.dir, count: t.count };
  if (t.last === null) {
    t.last = strokes; t.dir = 'flat'; t.count = 1;
    return { formed: false, dir: 'flat', count: 1 };
  }
  // 同画为「叠笔」，打断节奏但不倒扣
  const dir: TempoDir = strokes > t.last ? 'up' : strokes < t.last ? 'down' : 'flat';
  t.last = strokes;
  if (dir === 'flat') { t.dir = 'flat'; t.count = 1; return { formed: false, dir, count: 1 }; }
  // count 表示当前同向链上的字数：方向改变时，新链已含「上一字 + 这一字」两字
  t.count = t.dir === dir ? t.count + 1 : 2;
  t.dir = dir;
  if (t.count >= TEMPO_BONUS.threshold) {
    t.chains += 1;
    t.count = 1;
    return { formed: true, dir, count: TEMPO_BONUS.threshold };
  }
  return { formed: false, dir, count: t.count };
}

// ── 3. 合字谱（真实构字：会意 / 形声 / 同文 / 有序）──────────
export interface FusionRecipe {
  left: string;
  right: string;
  result: string;
  method: '会意' | '形声' | '同文' | '指事';
  note: string;
  /** 有序配方：左右字不可互换（如 杲 / 杳） */
  ordered?: boolean;
  /** 合字阶数：1 = 基础合字，2 = 二阶破境（需一个一阶合体字） */
  tier?: 1 | 2;
}

export const FUSION_RECIPES: FusionRecipe[] = [
  { left: '日', right: '月', result: '明', method: '会意', note: '日月相照，光亮之意' },
  { left: '木', right: '木', result: '林', method: '同文', note: '平土有丛木曰林' },
  { left: '火', right: '火', result: '炎', method: '同文', note: '火光上也，两火相叠' },
  { left: '日', right: '日', result: '昌', method: '同文', note: '美言也，从日从曰，俗作两日并明' },
  { left: '木', right: '水', result: '沐', method: '形声', note: '濯发也，从水木声' },
  { left: '水', right: '工', result: '江', method: '形声', note: '从水工声，本专指长江' },
  { left: '木', right: '工', result: '杠', method: '形声', note: '床前横木也，从木工声' },
  { left: '日', right: '木', result: '杲', method: '会意', note: '明也，日在木上', ordered: true },
  { left: '木', right: '日', result: '杳', method: '会意', note: '冥也，日在木下', ordered: true },
  { left: '火', right: '日', result: '炅', method: '会意', note: '见也，从火日，光明之貌', ordered: true },
  { left: '月', right: '月', result: '朋', method: '同文', note: '两月相并；俗说同源，朋本为凤之古文' },
  // —— 二阶合字（品字 / 叠字破境）——
  { left: '林', right: '木', result: '森', method: '同文', note: '三木为森，品字成林海，生命回复大幅提升', tier: 2 },
  { left: '炎', right: '火', result: '焱', method: '同文', note: '三火为焱，光华烈焰，暴击与溅射更盛', tier: 2 },
  { left: '昌', right: '日', result: '晶', method: '同文', note: '三日为晶，精光彻照，全军共鸣强化', tier: 2 },
  { left: '林', right: '火', result: '焚', method: '会意', note: '林木遇火而焚，势不可挡', tier: 2 },
];

/** 查配方；ordered=false 的配方左右可互换 */
export function findFusion(a: string, b: string): FusionRecipe | undefined {
  const exact = FUSION_RECIPES.find(r => r.left === a && r.right === b);
  if (exact) return exact;
  return FUSION_RECIPES.find(r => !r.ordered && r.left === b && r.right === a);
}

/** 合体字属性倍率：两字之和按比例收敛，避免合字即无敌；二阶更厚重 */
export const FUSION_SCALE = {
  hp: 0.8, atk: 0.72, aspd: 1.05, range: 1.0,
  tier2Boost: 1.18,
  /** 合体字「合文」技能触发率与倍率 */
  skillChance: 0.12, skillMultiplier: 2,
  tier2SkillChance: 0.18, tier2SkillMultiplier: 2.35,
};

/** 实时连线：找出场上同旁 / 相生 / 可合字的己方配对，供战场 SVG 视觉提示 */
export interface SynergyNode { id: number; char: string; x: number; y: number; fused?: boolean }
export interface SynergyLink {
  a: SynergyNode;
  b: SynergyNode;
  kind: 'radical' | 'generate' | 'fusion';
  result?: string;
}

export function collectSynergyLinks(allies: SynergyNode[], maxLinks = 14): SynergyLink[] {
  const links: SynergyLink[] = [];
  for (let i = 0; i < allies.length && links.length < maxLinks; i++) {
    for (let j = i + 1; j < allies.length && links.length < maxLinks; j++) {
      const a = allies[i], b = allies[j];
      const left = a.x <= b.x ? a : b, right = a.x <= b.x ? b : a;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const recipe = (!(a.fused && b.fused)) ? findFusion(left.char, right.char) : undefined;
      if (recipe) {
        links.push({ a: left, b: right, kind: 'fusion', result: recipe.result });
        continue;
      }
      if (d < RADICAL_BONUS.radius && radicalOf(a.char) !== '' && radicalOf(a.char) === radicalOf(b.char)) {
        links.push({ a, b, kind: 'radical' });
        continue;
      }
      const ea = elementOf(a.char), eb = elementOf(b.char);
      if (d < WU_XING_BONUS.adjacentRadius && (wuXingRelation(ea, eb) === 'generate' || wuXingRelation(eb, ea) === 'generate')) {
        links.push({ a, b, kind: 'generate' });
      }
    }
  }
  return links;
}

/** 从场上单位中选出最优可合字配对（与 tryFuse 共用单一真源） */
export function selectBestFusionPair<T extends { char: string; x: number; y: number; fused?: boolean }>(
  mine: T[],
): { pair: [T, T]; recipe: FusionRecipe } | null {
  let found: { pair: [T, T]; recipe: FusionRecipe } | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < mine.length; i++) {
    for (let j = i + 1; j < mine.length; j++) {
      const a = mine[i], b = mine[j];
      if (a.fused && b.fused) continue;
      const left = a.x <= b.x ? a : b, right = a.x <= b.x ? b : a;
      const r = findFusion(left.char, right.char);
      if (!r) continue;
      const score = (r.tier === 2 ? 5 : 0) + (r.ordered ? 2 : 0) + (glyphOf(r.result)?.strokes ?? 0) / 10
        + (1 - Math.hypot(a.x - b.x, a.y - b.y));
      if (score > bestScore) { bestScore = score; found = { pair: [left, right], recipe: r }; }
    }
  }
  return found;
}

// ── 3b. 成语连阵（多字兵法共鸣）──────────────────────────────
export interface IdiomSynergy {
  id: string;
  name: string;
  chars: string[];
  desc: string;
  bonus: { atk?: number; hp?: number; aspd?: number; critRate?: number; critDmg?: number; manaRegen?: number; damageReduce?: number; elementalAmp?: number; healAmp?: number };
}

export const IDIOM_SYNERGIES: IdiomSynergy[] = [
  { id: 'bingqiang', name: '兵强马壮', chars: ['兵', '卒', '弓', '盾'],
    desc: '同时包含 兵/卒/弓/盾：全军生命 +10%、攻击 +10%',
    bonus: { hp: 0.1, atk: 0.1 } },
  { id: 'riyue', name: '日月同辉', chars: ['日', '月'],
    desc: '同时包含 日/月：全军暴击率 +8%、蓝量回复 +20%',
    bonus: { critRate: 8, manaRegen: 0.2 } },
  { id: 'shuihuo', name: '水火既济', chars: ['水', '火'],
    desc: '同时包含 水/火：全军减伤 +8%、攻击 +8%',
    bonus: { damageReduce: 0.08, atk: 0.08 } },
  { id: 'xinhuo', name: '薪火相传', chars: ['木', '火'],
    desc: '同时包含 木/火：五行相克与相生链伤害额外 +12%',
    bonus: { elementalAmp: 0.12 } },
  { id: 'yunchou', name: '运筹帷幄', chars: ['司', '旗'],
    desc: '同时包含 司/旗：我方蓝量回复 +30%',
    bonus: { manaRegen: 0.3 } },
  { id: 'shenchu', name: '神出鬼没', chars: ['隐', '咒'],
    desc: '同时包含 隐/咒：全军暴击伤害 +25%',
    bonus: { critDmg: 25 } },
  { id: 'renzhe', name: '仁者无敌', chars: ['医', '盾'],
    desc: '同时包含 医/盾：友军治疗效果 +25%',
    bonus: { healAmp: 0.25 } },
  { id: 'gongyu', name: '工欲善其事', chars: ['炮', '工'],
    desc: '同时包含 炮/工：全军攻速 +12%、暴击率 +6%',
    bonus: { aspd: 0.12, critRate: 6 } },
];

export function activeIdiomsForChars(chars: Iterable<string>): IdiomSynergy[] {
  const set = new Set(chars);
  return IDIOM_SYNERGIES.filter(id => id.chars.every(c => set.has(c)));
}

// ── 3c. 墨韵 · 挥毫绝技参数 ──────────────────────────────────
export const INK_BURST = {
  max: 100,
  onDeploy: 7,
  onHit: 2.2,
  onElemental: 5,
  onFusion: 22,
  onTempo: 16,
  damagePctOfMaxHp: 0.24,
  baseDamage: 24,
  freezeMs: 1800,
  healPct: 0.15,
};

// ── 3d. 属性中文化格式化（消除 UI 中的裸字段名）────────────────
const STAT_LABEL: Record<string, { label: string; isPct?: boolean }> = {
  atk: { label: '攻击', isPct: true },
  hp: { label: '生命', isPct: true },
  aspd: { label: '攻速', isPct: true },
  ms: { label: '移速', isPct: true },
  critRate: { label: '暴击率', isPct: false },
  critDmg: { label: '暴击伤害', isPct: false },
  damageReduce: { label: '减伤', isPct: true },
  manaRegen: { label: '回蓝', isPct: true },
  elementalAmp: { label: '字理增伤', isPct: true },
  healAmp: { label: '治疗', isPct: true },
};

export function formatStatBonusList(bonus: Record<string, number | undefined>): string[] {
  return Object.entries(bonus)
    .filter(([, v]) => typeof v === 'number' && v !== 0)
    .map(([k, v]) => {
      const meta = STAT_LABEL[k] ?? { label: k, isPct: false };
      const val = v as number;
      const sign = val > 0 ? '+' : '';
      if (meta.isPct) return `${meta.label} ${sign}${Math.round(val * 100)}%`;
      return `${meta.label} ${sign}${Math.round(val * 10) / 10}%`;
    });
}

export function formatStatBonus(bonus: Record<string, number | undefined>): string {
  return formatStatBonusList(bonus).join('，');
}

// ── 4. 九宫地形 ─────────────────────────────────────────────
export type TerrainId = 'mochi' | 'zhujian' | 'fenghuo' | 'jinshi' | 'shapan' | 'gaodi';

export interface TerrainDef {
  id: TerrainId;
  name: string;
  desc: string;
  /** 五行限定：仅该五行字受益 */
  element?: WuXing;
  /** 兵种类型限定：仅该类字受益（高地：远程） */
  unitType?: '近战' | '远程' | '中远程' | '辅助';
  /** 字形结构亲和：主条件已满足时，结构对上再给一小档加成（不替代主条件） */
  structure?: GlyphStructure;
  bonus: { atk?: number; aspd?: number; range?: number; ms?: number; critRate?: number; damageReduce?: number };
}

/** 结构亲和只在主条件已生效后叠加，且幅度刻意小于主加成 */
export const STRUCTURE_BONUS = { atk: 1.06 };

/** 全部是瞬时量（不写 maxHp / 不写状态），零副作用，可纯函数复核 */
export const TERRAINS: TerrainDef[] = [
  { id: 'mochi', name: '墨池', desc: '水属字在此攻速 +25%', element: '水', structure: '左右', bonus: { aspd: 1.25 } },
  { id: 'zhujian', name: '竹简', desc: '木属字在此减伤 +12%', element: '木', structure: '上下', bonus: { damageReduce: 0.12 } },
  { id: 'fenghuo', name: '烽火', desc: '火属字在此攻击 +22%', element: '火', structure: '半包围', bonus: { atk: 1.22 } },
  { id: 'jinshi', name: '金石', desc: '金属字在此暴击率 +10', element: '金', structure: '全包围', bonus: { critRate: 10 } },
  { id: 'shapan', name: '沙盘', desc: '土属字在此移速 +30%', element: '土', structure: '独体', bonus: { ms: 1.3 } },
  { id: 'gaodi', name: '高地', desc: '远程字在此射程 +30%', unitType: '远程', structure: '品字', bonus: { range: 1.3 } },
];

export interface TerrainCell { col: number; row: number; id: TerrainId }
export const TERRAIN_GRID = 3;

/** 稳定伪随机：同关同地形；seed 混入 level / mode / shift（地貌迁移事件用） */
export function rollTerrainLayout(level: number, mode: string, shift = 0): TerrainCell[] {
  let seed = ([...`${level}|${mode}|${shift}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)) >>> 0;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  const pool = [...TERRAINS].sort(() => rnd() - 0.5);
  const cells: TerrainCell[] = [];
  for (let row = 0; row < TERRAIN_GRID; row++) {
    for (let col = 0; col < TERRAIN_GRID; col++) {
      // 首行 3 格强制三种不同地形（避免开局一面倒），其余从轮转池取
      const def = row === 0 ? pool[col % pool.length] : pool[Math.floor(rnd() * pool.length)];
      cells.push({ col, row, id: def.id });
    }
  }
  return cells;
}

export function terrainAt(cells: TerrainCell[], x: number, y: number): TerrainDef | null {
  const col = Math.max(0, Math.min(TERRAIN_GRID - 1, Math.floor(x * TERRAIN_GRID)));
  const row = Math.max(0, Math.min(TERRAIN_GRID - 1, Math.floor(y * TERRAIN_GRID)));
  const cell = cells.find(c => c.col === col && c.row === row);
  return cell ? TERRAINS.find(t => t.id === cell.id) ?? null : null;
}

/** 地形是否对该字生效；返回生效后的加成（未生效返回空对象） */
export function terrainBonusFor(cells: TerrainCell[], x: number, y: number,
  char: string, unitType: string): TerrainDef['bonus'] {
  const t = terrainAt(cells, x, y);
  if (!t) return {};
  if (t.element && elementOf(char) !== t.element) return {};
  if (t.unitType && unitType !== t.unitType) return {};
  const g = glyphOf(char);
  if (t.structure && g?.structure === t.structure) {
    return { ...t.bonus, atk: (t.bonus.atk ?? 1) * STRUCTURE_BONUS.atk };
  }
  return t.bonus;
}

export function terrainSummary(cells: TerrainCell[]): string {
  const ids = new Set(cells.map(c => c.id));
  return [...ids].map(id => TERRAINS.find(t => t.id === id)!.name).join(' / ');
}

// ── 5. 趣味统计键（存档字段，供成就 / 图鉴）────────────────────
export interface InnovationStats {
  /** 累计合字次数 */
  fusions: number;
  /** 见过的合体字 */
  fusionChars: string[];
  /** 见过的地形 */
  terrainsSeen: TerrainId[];
  /** 触发过五行相克 */
  elementalStrikes: number;
  /** 最长同旁链（偏旁连横） */
  radicalBest: number;
  /** 最长相生链 */
  generateBest: number;
  /** 累计成势次数（笔势） */
  tempoChains: number;
  /** 二阶合字次数 */
  tier2Fusions?: number;
  /** 释放「挥毫」满韵大招次数 */
  inkStrikes?: number;
}
