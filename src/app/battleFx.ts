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
 */
import { BattleState, Unit } from '../game/battle/types';
import { SOLDIER_DATA } from '../game/soldiers';

export type FxKind =
  | 'arrow' | 'bolt' | 'bullet' | 'shell' | 'thrust' | 'aura'
  | 'slash' | 'dmg' | 'label' | 'deploy' | 'tactic';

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
  size?: number;
}

export interface FxTracker {
  fx: Fx[];
  /** 上一帧每个单位的攻击冷却与目标快照 */
  cooldown: Map<number, number>;
  target: Map<number, { x: number; y: number } | null>;
  /** 上一帧战报快照，用于把真实伤害数字挂到飘字上 */
  log: string[];
  nextId: number;
}

export const FX_LS_KEY = 'words-war-battle-fx-v1';
export const MAX_FX = 110;

export function createFxTracker(): FxTracker {
  return { fx: [], cooldown: new Map(), target: new Map(), log: [], nextId: 1 };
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
  const tag = `${u.team === 'player' ? '我' : '敌'}·${u.char}`;
  const line = newLines.find(l => l.startsWith(tag));
  if (!line) return null;
  const dmg = Number((line.match(/-(\d+)/) || [0, 0])[1]) || 0;
  const crit = line.includes('暴击');
  const skill = (line.match(/\[([^\]]+)\]/) || [])[1] ?? null;
  return { dmg, crit, skill };
}

/**
 * 每帧调用一次（在 stepBattle 之后）：抽头攻击事件、推进并清理特效。
 * enabled=false 时只清空追踪器，不产生任何特效。
 */
export function sampleBattleFx(t: FxTracker, s: BattleState, now: number, enabled: boolean) {
  if (!enabled) {
    t.fx.length = 0;
    t.cooldown.clear(); t.target.clear(); t.log = [...s.log];
    return;
  }
  const newLines = s.log.filter(l => !t.log.includes(l));

  for (const u of s.units) {
    if (!u.alive) continue;
    const prevCd = t.cooldown.get(u.id) ?? 0;
    const tgt = targetSnapshot(u, s);
    if (prevCd <= 0 && u.attackCooldown > 0 && tgt) {
      const kind = fxKindFor(u);
      const d = Math.hypot(tgt.x - u.x, tgt.y - u.y);
      const log = matchLog(newLines, u);
      const born = now;
      pushFx(t, {
        kind, x0: u.x, y0: u.y, x1: tgt.x, y1: tgt.y,
        born, life: lifeFor(kind, d), team: u.team, crit: !!log?.crit,
      });
      // 命中环由飞行特效自己在尾段绘制；斩击类直接画在目标点
      if (log?.dmg) {
        pushFx(t, {
          kind: 'dmg', x0: tgt.x, y0: tgt.y, x1: tgt.x, y1: tgt.y,
          born: born + Math.min(lifeFor(kind, d) * 0.8, 260),
          life: lifeFor('dmg', d), team: u.team, crit: log.crit,
          text: `-${log.dmg}`, size: log.crit ? 18 : 14,
        });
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
  }
  // 清理已死单位的快照，避免 Map 无限增长
  if (t.cooldown.size > s.units.length * 2 + 16) {
    const alive = new Set(s.units.map(u => u.id));
    for (const id of [...t.cooldown.keys()]) if (!alive.has(id)) { t.cooldown.delete(id); t.target.delete(id); }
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

/** 0..1 进度；未出生返回 -1 */
export function fxProgress(f: Fx, now: number): number {
  if (now < f.born) return -1;
  return Math.min(1, (now - f.born) / f.life);
}
