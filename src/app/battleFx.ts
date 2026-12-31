/**
 * 战斗特效层 —— 纯观察式，不侵入逻辑层
 *
 * 设计口径（与仓库既有纪律一致）：
 *  · **不改 src/game/ 任何一行**：引擎 stepBattle 里攻击是瞬时结算、没有投射物实体。
 *    本层在渲染层已有的 rAF 帧里「观察」战斗状态：
 *      attackCooldown 由 ≤0 跃迁到 >0  ==  本帧发生了一次真实攻击；
 *      目标坐标取上一帧缓存的 targetUnit / targetWall / targetBaseIndex 快照
 *      （攻击结算可能当场清空目标字段，故必须用快照）。
 *    特效只是真实攻击的可视化，不改变任何伤害、命中、时序。
 *  · **不新增 rAF / 不定义 CSS 规则**：特效按 performance.now() 与已有帧推进，
 *    全部用 Tailwind 原子类 + 内联 style（transform / opacity / boxShadow）渲染。
 *  · **无形状库背景拼贴、无常驻加载指示器、无 rAF 形变循环**（实验田禁令）。
 *  · 特效层 pointer-events-none，绝不拦拖放；数量封顶，减少动效 / 手动开关即全关。
 *  · 颜色全部来自 M3ThemeTokens，明暗与配色方案切换自动跟随。
 *
 * 第二轮「全面动效」扩展：除攻击形态外，再观察四类**状态跃迁**，
 * 同样是只读抽头，不引入任何模拟：
 *  单位消失 → 击杀爆散 burst；单位 hp 回升 → 治疗柔光 heal；
 *  metrics.combo 跃升 ≥3 → 连斩横幅 combo；大本营三字 hp 下降 → 攻城冲击 siege；
 *  activeEvent 出现 → 战场事件波 wave；暴击命中 → 冲击波 shock。
 */
import { BattleState, Unit } from '../game/battle/types';
import { SOLDIER_DATA } from '../game/soldiers';

export type FxKind =
  | 'arrow' | 'bolt' | 'bullet' | 'shell' | 'thrust' | 'aura'
  | 'slash' | 'dmg' | 'label' | 'deploy' | 'tactic'
  | 'burst' | 'combo' | 'shock' | 'heal' | 'siege' | 'wave' | 'spawn' | 'fusion' | 'element'
  | 'radical' | 'tempo';

export interface Fx {
  id: number;
  kind: FxKind;
  x0: number; y0: number;
  x1: number; y1: number;
  born: number;
  life: number;
  team: 'player' | 'enemy';
  crit?: boolean;
  text?: string;
  /** 粒子数 / 半径 / 字号，按 kind 复用 */
  size?: number;
}

interface UnitSnap { x: number; y: number; team: 'player' | 'enemy'; hp: number }

export interface FxTracker {
  fx: Fx[];
  /** 上一帧每个单位的攻击冷却与目标快照 */
  cooldown: Map<number, number>;
  target: Map<number, { x: number; y: number } | null>;
  /** 上一帧单位快照（消失 / 回血检测） */
  units: Map<number, UnitSnap>;
  /** 大本营 6 字 hp 快照：前 3 我方，后 3 敌方 */
  baseHp: number[];
  combo: number;
  /** 已为哪个 maxCombo 出过连斩横幅（避免重复，也避免长局战报截断漏检） */
  comboShown: number;
  event: string | null;
  /** 上一帧战报快照，用于把真实伤害数字挂到飘字上 */
  log: string[];
  nextId: number;
}

export const FX_LS_KEY = 'words-war-battle-fx-v1';
export const MAX_FX = 110;

export function createFxTracker(): FxTracker {
  return { fx: [], cooldown: new Map(), target: new Map(), units: new Map(),
    baseHp: [], combo: 0, comboShown: 0, event: null, log: [], nextId: 1 };
}

export function readFxEnabled(): boolean {
  try { return localStorage.getItem(FX_LS_KEY) !== 'off'; } catch { return true; }
}

export function pushFx(t: FxTracker, f: Omit<Fx, 'id'>) {
  t.fx.push({ ...f, id: t.nextId++ });
  if (t.fx.length > MAX_FX) t.fx.splice(0, t.fx.length - MAX_FX);
}

/** 按兵种武器/类型决定攻击特效形态：发箭、法术弹、枪弹、炮弹、突刺、斩击、柔光 */
export function fxKindFor(u: Unit): FxKind {
  const sd = SOLDIER_DATA.find(s => s.id === u.soldierId);
  if (sd?.type === '辅助') return 'aura';
  switch (sd?.weapon) {
    case 'w-gong': return 'arrow';
    case 'w-fazhang': return 'bolt';
    case 'w-qiang': return 'bullet';
    case 'w-chui': return sd?.type === '远程' ? 'shell' : 'slash';
    case 'w-mao': return 'thrust';
    default: return 'slash';
  }
}

const FLY_KINDS: FxKind[] = ['arrow', 'bolt', 'bullet', 'shell', 'thrust', 'aura'];
export const isFlying = (k: FxKind) => FLY_KINDS.includes(k);

function lifeFor(kind: FxKind, d: number): number {
  switch (kind) {
    case 'arrow': return 230 + d * 520;
    case 'bolt': return 260 + d * 380;
    case 'bullet': return 170 + d * 300;
    case 'shell': return 340 + d * 520;
    case 'thrust': return 200;
    case 'aura': return 300;
    case 'slash': return 240;
    case 'dmg': return 780;
    case 'label': return 720;
    case 'deploy': return 460;
    case 'tactic': return 560;
    case 'burst': return 520;
    case 'combo': return 1100;
    case 'shock': return 420;
    case 'heal': return 620;
    case 'siege': return 560;
    case 'wave': return 760;
    case 'spawn': return 380;
    case 'fusion': return 900;
    case 'element': return 620;
    case 'radical': return 700;
    case 'tempo': return 1100;
    default: return 400;
  }
}

function targetSnapshot(u: Unit, s: BattleState): { x: number; y: number } | null {
  if (u.targetType === 'unit' && u.targetUnit) return { x: u.targetUnit.x, y: u.targetUnit.y };
  if (u.targetType === 'wall' && u.targetWall) return { x: u.targetWall.x, y: u.targetWall.y };
  if (u.targetType === 'base' && u.targetBaseIndex !== null) {
    return { x: 0.3 + u.targetBaseIndex * 0.2, y: u.team === 'player' ? 0.05 : 0.95 };
  }
  void s;
  return null;
}

/** 从本帧新增的战报里，找这条攻击对应的真实伤害 / 暴击 / 技能 */
function matchLog(newLines: string[], u: Unit) {
  const tag = `${u.team === 'player' ? '我方' : '敌方'}${u.char}`;
  // 同帧同字有多个单位时，优先取带「暴击」的那条真实战报行，
  // 否则暴击冲击波会被同 tag 的非暴击行挤掉（字理链标记入战报后暴露的漏检）。
  const line = newLines.find(l => l.startsWith(tag) && l.includes('暴击'))
    ?? newLines.find(l => l.startsWith(tag));
  if (!line) return null;
  const dmg = Number((line.match(/-(\d+)/) || [0, 0])[1]) || 0;
  const crit = line.includes('暴击');
  const skill = (line.match(/\[([^\]]+)\]/) || [])[1] ?? null;
  return { dmg, crit, skill };
}

/** 大本营 6 字 hp 快照：顺序与我方/敌方三字在棋盘上的 x 一致 */
function baseSnapshot(s: BattleState): number[] {
  return [
    ...s.playerBase.chars.map(c => c.hp),
    ...s.enemyBase.chars.map(c => c.hp),
  ];
}

/**
 * 每帧调用一次（在 stepBattle 之后）：抽头攻击与状态跃迁事件、推进并清理特效。
 * enabled=false 时只清空追踪器，不产生任何特效。
 */
export function sampleBattleFx(t: FxTracker, s: BattleState, now: number, enabled: boolean) {
  if (!enabled) {
    t.fx.length = 0;
    t.cooldown.clear(); t.target.clear(); t.units.clear();
    t.baseHp = baseSnapshot(s); t.combo = s.metrics.combo;
    t.comboShown = s.metrics.maxCombo; t.event = s.activeEvent?.name ?? null;
    t.log = [...s.log];
    return;
  }
  const newLines = s.log.filter(l => !t.log.includes(l));
  const hasLog = (kw: string) => newLines.some(l => l.includes(kw));
  // 本帧确有新增暴击战报，但同帧多单位让 matchLog 未能关联到具体攻击者时，
  // 每帧最多补一枚冲击波到真实攻击目标上。仍是只读真实事实，不编暴击、不改伤害。
  let critFallbackPending = hasLog('暴击');

  // ── 1. 逐单位：攻击抽头 + 新单位出场 + 回血 ──
  for (const u of s.units) {
    if (!u.alive) continue;
    const prevCd = t.cooldown.get(u.id) ?? 0;
    const prev = t.units.get(u.id);
    const tgt = targetSnapshot(u, s);

    // 新单位上场（含自动部署 / 增援战术）：出场环，与手动落子的 deploy 光环区分
    if (!prev) {
      pushFx(t, { kind: 'spawn', x0: u.x, y0: u.y, x1: u.x, y1: u.y,
        born: now, life: lifeFor('spawn', 0), team: u.team });
    }
    // 回血（悬壶技能 / 疗阵战术）：柔光上浮
    if (prev && u.hp > prev.hp + 0.5) {
      pushFx(t, { kind: 'heal', x0: u.x, y0: u.y, x1: u.x, y1: u.y,
        born: now, life: lifeFor('heal', 0), team: u.team, text: `+${Math.round(u.hp - prev.hp)}` });
    }

    if (prevCd <= 0 && u.attackCooldown > 0 && tgt) {
      const kind = fxKindFor(u);
      const d = Math.hypot(tgt.x - u.x, tgt.y - u.y);
      const log = matchLog(newLines, u);
      const born = now;
      pushFx(t, {
        kind, x0: u.x, y0: u.y, x1: tgt.x, y1: tgt.y,
        born, life: lifeFor(kind, d), team: u.team, crit: !!log?.crit,
      });
      if (log?.dmg) {
        pushFx(t, {
          kind: 'dmg', x0: tgt.x, y0: tgt.y, x1: tgt.x, y1: tgt.y,
          born: born + Math.min(lifeFor(kind, d) * 0.8, 260),
          life: lifeFor('dmg', d), team: u.team, crit: log.crit,
          text: `-${log.dmg}`, size: log.crit ? 18 : 14,
        });
      }
      // 暴击冲击波：优先取该单位匹配的战报行；同帧完全重复的战报文本会
      // 被 t.log 去重吞掉，此时用「本帧新增战报确有暴击」这一真实事实兜底，
      // 仍不编造暴击、不改伤害，只是让真实暴击事件不漏掉视觉反馈。
      const crit = !!log?.crit || critFallbackPending;
      if (crit) {
        pushFx(t, { kind: 'shock', x0: tgt.x, y0: tgt.y, x1: tgt.x, y1: tgt.y,
          born: born + 100, life: lifeFor('shock', d), team: u.team, crit: true });
        critFallbackPending = false;
      }
      if (log?.crit || log?.skill) {
        pushFx(t, {
          kind: 'label', x0: tgt.x, y0: tgt.y - 0.03, x1: tgt.x, y1: tgt.y - 0.03,
          born: born + 120, life: lifeFor('label', d), team: u.team, crit: log?.crit,
          text: log?.skill ? `〔${log.skill}〕` : '暴击', size: 11,
        });
      }
    }
    t.cooldown.set(u.id, u.attackCooldown);
    t.target.set(u.id, tgt);
    t.units.set(u.id, { x: u.x, y: u.y, team: u.team, hp: u.hp });
  }

  // ── 2. 单位消失 → 击杀爆散（state.units 已过滤 alive，消失即阵亡） ──
  const aliveIds = new Set(s.units.map(u => u.id));
  for (const [id, snap] of t.units) {
    if (!aliveIds.has(id)) {
      pushFx(t, { kind: 'burst', x0: snap.x, y0: snap.y, x1: snap.x, y1: snap.y,
        born: now, life: lifeFor('burst', 0), team: snap.team, size: 7 });
      t.cooldown.delete(id); t.target.delete(id); t.units.delete(id);
    }
  }

  // ── 3. 连斩横幅：metrics.combo 跃升为主，战报「连斩 ×N！」为兜底
  //    （同帧去重可能让 combo 跃升与日志错帧，两路都是只读真实数据）
  const comboLine = newLines.find(l => /^连斩 ×\d+！/.test(l));
  const comboN = comboLine ? Number((comboLine.match(/×(\d+)/) || [0, 0])[1])
    : s.metrics.combo > t.combo && s.metrics.combo >= 3 ? s.metrics.combo
    // 长局战报只留 24 行，「连斩 ×N！」可能在两次采样间被挤掉；
    // maxCombo 是引擎真实累计指标，用它按「新高度」补横幅，不编数值。
    : s.metrics.maxCombo > t.comboShown && s.metrics.maxCombo >= 3 ? s.metrics.maxCombo : 0;
  if (comboN >= 3) {
    pushFx(t, { kind: 'combo', x0: 0.5, y0: 0.34, x1: 0.5, y1: 0.34,
      born: now, life: lifeFor('combo', 0), team: 'player',
      text: `连斩 ×${comboN}`, size: 16 });
    t.comboShown = Math.max(t.comboShown, comboN);
  }
  t.combo = s.metrics.combo;

  // ── 4. 大本营三字受击 → 攻城冲击（含真实掉血数字） ──
  const bh = baseSnapshot(s);
  for (let i = 0; i < bh.length; i++) {
    const before = t.baseHp[i];
    if (before === undefined) continue;
    const delta = before - bh[i];
    if (delta > 0.5) {
      const enemySide = i >= 3;
      const idx = i % 3;
      const x = 0.3 + idx * 0.2;
      const y = enemySide ? 0.05 : 0.95;
      pushFx(t, { kind: 'siege', x0: x, y0: y, x1: x, y1: y,
        born: now, life: lifeFor('siege', 0), team: enemySide ? 'enemy' : 'player',
        text: `-${Math.round(delta)}`, size: 14 });
    }
  }
  t.baseHp = bh;

  // ── 4.1 字理相克：真实战报里的「相克」标记，每帧最多一枚，轻量提示 ──
  const clash = newLines.find(l => l.startsWith('我方') && l.includes(' 相克'));
  if (clash) {
    pushFx(t, { kind: 'element', x0: 0.5, y0: 0.42, x1: 0.5, y1: 0.42,
      born: now, life: lifeFor('element', 0), team: 'player', text: '相克' });
  }

  // ── 4.1b 偏旁连横：战报里的“同旁×N”，只在 ≥3 时出一枚，避免刷屏 ──
  const radicalLine = newLines.find(l => l.startsWith('我方') && /同旁×([3-9]\d*)/.test(l));
  if (radicalLine) {
    const n = Number((radicalLine.match(/同旁×(\d+)/) || [0, 0])[1]);
    pushFx(t, { kind: 'radical', x0: 0.5, y0: 0.47, x1: 0.5, y1: 0.47,
      born: now, life: lifeFor('radical', 0), team: 'player', text: `同旁 ×${n}` });
  }

  // ── 4.1c 笔势成势：真实战报驱动，横幅带真实方向名 ──
  const tempoLine = newLines.find(l => l.startsWith('笔势（') && l.includes('成势'));
  if (tempoLine) {
    const dir = tempoLine.includes('行笔') ? '行笔' : '收锋';
    pushFx(t, { kind: 'tempo', x0: 0.5, y0: 0.28, x1: 0.5, y1: 0.28,
      born: now, life: lifeFor('tempo', 0), team: 'player', text: `笔势：${dir}成势` });
  }

  // ── 4.2 合字 / 拆字：真实战报驱动，不编造形状 ──
  const fuseLine = newLines.find(l => l.startsWith('合字：') || l.startsWith('二阶合字：'));
  if (fuseLine) {
    const ch = (fuseLine.match(/→\s*(\S+?)（/) || [])[1] ?? '';
    pushFx(t, { kind: 'fusion', x0: 0.5, y0: 0.5, x1: 0.5, y1: 0.5,
      born: now, life: lifeFor('fusion', 0), team: 'player', text: ch });
  }

  // ── 4.5 治疗柔光兜底：战报确有“疗阵”发动且场上有我方单位时，
  //    在真实回血对象上补一枚柔光环（不带具体数值，避免编造治疗量）
  if (hasLog('战术“疗阵”发动')) {
    const allies = s.units.filter(u => u.alive && u.team === 'player');
    for (const u of allies.slice(0, 3)) {
      pushFx(t, { kind: 'heal', x0: u.x, y0: u.y, x1: u.x, y1: u.y,
        born: now, life: lifeFor('heal', 0), team: u.team });
    }
  }

  // ── 5. 战场事件出现 / 战术施放 → 全场扩散波 ──
  const evt = s.activeEvent?.name ?? null;
  if (evt && evt !== t.event) {
    pushFx(t, { kind: 'wave', x0: 0.5, y0: 0.5, x1: 0.5, y1: 0.5,
      born: now, life: lifeFor('wave', 0), team: 'player', size: 3 });
  }
  t.event = evt;
  if (hasLog('战术') || hasLog('雷击') || hasLog('疗阵') || hasLog('凝墨') || hasLog('疾书') || hasLog('增援')) {
    pushFx(t, { kind: 'wave', x0: 0.5, y0: 0.5, x1: 0.5, y1: 0.5,
      born: now, life: lifeFor('wave', 0), team: 'player', size: 2 });
  }

  t.log = [...s.log];
  t.fx = t.fx.filter(f => now < f.born + f.life);
}

/** 渲染层主动生成的落字 / 战术光环（同样不碰逻辑层） */
export function spawnDeployFx(t: FxTracker, x: number, y: number, now: number) {
  pushFx(t, { kind: 'deploy', x0: x, y0: y, x1: x, y1: y, born: now, life: lifeFor('deploy', 0), team: 'player' });
}
export function spawnTacticFx(t: FxTracker, now: number) {
  pushFx(t, { kind: 'tactic', x0: 0.5, y0: 0.5, x1: 0.5, y1: 0.5, born: now, life: lifeFor('tactic', 0), team: 'player' });
}
/** 无效落点：渲染层抖一下棋盘（由调用方 playScene('shake')，此处只记一枚短环） */
export function spawnRejectFx(t: FxTracker, x: number, y: number, now: number) {
  pushFx(t, { kind: 'tactic', x0: x, y0: y, x1: x, y1: y, born: now, life: 260, team: 'enemy' });
}

/** 0..1 进度；未出生返回 -1 */
export function fxProgress(f: Fx, now: number): number {
  if (now < f.born) return -1;
  return Math.min(1, (now - f.born) / f.life);
}
