/**
 * 战斗屏：rAF 驱动纯逻辑 stepBattle，React 每帧读取 state 渲染。
 * 控件全部来自实验田 drop-in（AospRippleSurface / WavyProgressDemo / MdcCheckboxAvd），
 * 视觉只用 Tailwind 原子类 + M3ThemeTokens 内联样式，无自定义 CSS、无渐变、无常驻加载器。
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppCtx } from '../App';
import { AospRippleSurface } from '../../drop-in/components/AospRippleSurface';
import { MdcCheckboxAvd } from '../../drop-in/components/MdcCheckboxAvd';
import { SOLDIER_DATA } from '../../game/soldiers';
import { CONFIG } from '../../game/config';
import { TACTICS } from '../../game/content';
import { subscribe, getSnapshot, game } from '../../game/state';
import { initBattleState, stepBattle, deployById, useTactic as applyTactic, lastReward, BattleMode } from '../../game/battle/engine';
import { BattleState } from '../../game/battle/types';
import { saveGame } from '../../game/storage';
import { affixView } from '../../game/battle/engine';
import { Panel, RButton, Title } from './GameScreens';

export function BattleScreen({ ctx }: { ctx: AppCtx }) {
  const { theme } = ctx;
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  const ref = useRef<BattleState | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [, setFrame] = useState(0);
  const [dragId, setDragId] = useState<number | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const [resultShown, setResultShown] = useState(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const st = initBattleState(ctx.battleMode as BattleMode, ctx.battleLevel);
    ref.current = st;
    setResultShown(false);
    let last = performance.now();
    const loop = (now: number) => {
      const s = ref.current;
      if (!s) return;
      const dt = (now - last) / 1000;
      last = now;
      if (!s.gameOver) stepBattle(s, dt * game.settings.battleSpeed);
      setFrame(f => f + 1);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); ref.current = null; };
  }, [ctx.battleMode, ctx.battleLevel]);

  const st = ref.current;
  const reduceMotion = snap.settings.reduceMotion;
  useEffect(() => {
    if (st?.gameOver && !resultShown) { setResultShown(true); saveGame(); }
  });

  if (!st) return <div className="p-8 text-sm" style={{ color: theme.onSurfaceVariant }}>正在列阵…</div>;

  const onBoardPointer = (e: React.PointerEvent) => {
    if (dragId === null || !boardRef.current) return;
    const r = boardRef.current.getBoundingClientRect();
    setGhost({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
  };
  const onBoardUp = (e: React.PointerEvent) => {
    if (dragId === null || !boardRef.current) return;
    const r = boardRef.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    if (!deployById(st, dragId, x, y)) ctx.toast('蓝量不足，或只能在我方半区（下方）部署');
    setDragId(null); setGhost(null);
  };

  const baseHp = st.playerBase.chars.reduce((n, c) => n + Math.max(0, c.hp), 0);
  const baseMax = st.playerBase.chars.reduce((n, c) => n + c.maxHp, 0);
  const enemyHp = st.enemyBase.chars.reduce((n, c) => n + Math.max(0, c.hp), 0);
  const enemyMax = st.enemyBase.chars.reduce((n, c) => n + c.maxHp, 0);

  return <div className="space-y-5">
    <Title theme={theme} sub={{
      campaign: `第 ${st.level} 关 · ${isBoss(st.level) ? '首领战' : '常规战'}`,
      trial: `无尽试炼 · 第 ${st.wave} 波`, arena: '镜中对决', ascend: '飞升挑战',
    }[st.mode]}>战场</Title>

    <div className="grid gap-4 lg:grid-cols-12">
      {/* 战场 */}
      <div className="lg:col-span-8 space-y-3">
        <Panel theme={theme} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
            style={{ color: theme.onSurfaceVariant }}>
            <span>蓝 {Math.floor(st.mana)}/{st.maxMana}</span>
            <span>场上 {st.units.length} 字</span>
            <span>波次 {st.wave}</span>
            <span>用时 {Math.floor(st.elapsedMs / 1000)}s</span>
            <span style={{ color: theme.primary }}>{st.activeEvent ? `事件 · ${st.activeEvent.name}` : '风平浪静'}</span>
          </div>
          {st.affixes.length > 0 && <div className="flex flex-wrap gap-1.5">
            {st.affixes.map(id => <span key={id} className="rounded-full border px-2 py-0.5 text-[11px]"
              style={{ borderColor: theme.primary, backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer }}
              title={affixView(id)?.desc}>
              词缀 · {affixView(id)?.name ?? id}
            </span>)}
          </div>}
          <div className="h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: theme.surfaceContainerHighest }}>
            <div className="h-full rounded-full" style={{ width: `${(st.mana / st.maxMana) * 100}%`, backgroundColor: theme.primary }} />
          </div>
          <div
            ref={boardRef}
            className="relative w-full overflow-hidden rounded-2xl border"
            style={{ aspectRatio: '3 / 4', backgroundColor: theme.surfaceContainerHighest, borderColor: theme.outlineVariant, touchAction: 'none' }}
            onPointerMove={onBoardPointer} onPointerUp={onBoardUp} onPointerCancel={() => { setDragId(null); setGhost(null); }}>
            {/* 中线 / 半区提示：只用 Tailwind 边框类，不定义 CSS 规则 */}
            <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed" style={{ borderColor: theme.outlineVariant }} />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2" style={{ backgroundColor: theme.surfaceContainer + '55' }} />
            {/* 墙 */}
            {[...st.playerWalls, ...st.enemyWalls].filter(w => w.alive).map((w, i) => (
              <div key={'w' + i} className="pointer-events-none absolute h-2 w-2 rounded-sm"
                style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%`, transform: 'translate(-50%,-50%)',
                  backgroundColor: w.team === 'player' ? theme.tertiary : theme.outline }} />
            ))}
            {/* 大本营三字 */}
            {st.enemyBase.chars.map((c, i) => (
              <div key={'eb' + i} className="pointer-events-none absolute flex h-9 w-9 items-center justify-center rounded-full text-lg font-black"
                style={{ left: `${(0.3 + i * 0.2) * 100}%`, top: '5%', transform: 'translate(-50%,-50%)',
                  backgroundColor: c.alive ? theme.secondaryContainer : theme.surfaceContainer,
                  color: c.alive ? theme.onSecondaryContainer : theme.onSurfaceVariant,
                  border: `1px solid ${theme.outlineVariant}` }}>{c.char}</div>
            ))}
            {st.playerBase.chars.map((c, i) => (
              <div key={'pb' + i} className="pointer-events-none absolute flex h-9 w-9 items-center justify-center rounded-full text-lg font-black"
                style={{ left: `${(0.3 + i * 0.2) * 100}%`, top: '95%', transform: 'translate(-50%,-50%)',
                  backgroundColor: c.alive ? theme.primaryContainer : theme.surfaceContainer,
                  color: c.alive ? theme.onPrimaryContainer : theme.onSurfaceVariant,
                  border: `1px solid ${theme.outlineVariant}` }}>{c.char}</div>
            ))}
            {/* 单位 */}
            {st.units.filter(u => u.alive).map(u => (
              <div key={u.id} className="pointer-events-none absolute flex h-8 w-8 items-center justify-center rounded-full text-sm font-black"
                style={{ left: `${u.x * 100}%`, top: `${u.y * 100}%`, transform: 'translate(-50%,-50%)',
                  backgroundColor: !reduceMotion && u.flashMs > 0 ? theme.tertiaryContainer
                    : u.team === 'player' ? theme.primary : theme.secondary,
                  color: !reduceMotion && u.flashMs > 0 ? theme.onTertiaryContainer
                    : u.team === 'player' ? theme.onPrimary : theme.onSecondary,
                  boxShadow: u.frozenMs > 0 ? `0 0 0 2px ${theme.outline}` : undefined,
                  opacity: u.frozenMs > 0 ? 0.65 : 1 }}>
                {u.char}
                <span className="absolute -bottom-2 left-1/2 h-0.5 -translate-x-1/2"
                  style={{ width: `${Math.max(0, u.hp / u.maxHp) * 26}px`,
                    backgroundColor: u.team === 'player' ? theme.primary : theme.secondary }} />
              </div>
            ))}
            {ghost && dragId !== null && (
              <div className={`pointer-events-none absolute h-8 w-8 rounded-full border-2 ${reduceMotion ? '' : 'border-dashed'}`}
                style={{ left: `${ghost.x * 100}%`, top: `${ghost.y * 100}%`, transform: 'translate(-50%,-50%)',
                  borderColor: theme.primary }} />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>我方三字 {Math.round(baseHp)}/{baseMax}</div>
            <div className="h-2 w-28 overflow-hidden rounded-full" style={{ backgroundColor: theme.surfaceContainerHighest }}>
              <div className="h-full rounded-full" style={{ width: `${(baseHp / baseMax) * 100}%`, backgroundColor: theme.primary }} />
            </div>
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>敌方 {Math.round(enemyHp)}/{enemyMax}</div>
          </div>
        </Panel>

        {/* 手牌 */}
        <Panel theme={theme}>
          <div className="mb-2 text-sm font-bold">手牌 · 拖到我方半区落子</div>
          <div className="flex flex-wrap gap-2">
            {st.hand.map(id => {
              const s = SOLDIER_DATA.find(v => v.id === id);
              if (!s) return null;
              const affordable = st.mana >= s.manaCost;
              return <AospRippleSurface key={id} className="rounded-2xl">
                <button type="button" disabled={!affordable}
                  onPointerDown={e => { setDragId(id); setGhost(null); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
                  onPointerUp={() => { setDragId(null); setGhost(null); }}
                  className="flex h-16 w-16 flex-col items-center justify-center rounded-2xl border disabled:opacity-40"
                  style={{ backgroundColor: dragId === id ? theme.primaryContainer : theme.surfaceContainer,
                    borderColor: dragId === id ? theme.primary : theme.outlineVariant, color: theme.onSurface }}>
                  <span className="text-2xl font-black">{s.name}</span>
                  <span className="text-[10px] font-mono" style={{ color: theme.onSurfaceVariant }}>{s.manaCost} 蓝</span>
                </button>
              </AospRippleSurface>;
            })}
          </div>
        </Panel>
      </div>

      {/* 战术 / 日志 */}
      <div className="lg:col-span-4 space-y-4">
        <Panel theme={theme} className="space-y-2">
          <div className="text-sm font-bold">战术指令</div>
          <div className="grid grid-cols-2 gap-2">
            {TACTICS.map(t => <AospRippleSurface key={t.id} className="rounded-2xl">
              <button type="button" onClick={() => { if (!applyTactic(st, t.id)) ctx.toast('蓝量不足'); }}
                className="w-full rounded-2xl border p-2 text-left"
                style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainer, color: theme.onSurface }}>
                <div className="text-xs font-bold">{t.name} · {t.cost} 蓝</div>
                <div className="text-[10px]" style={{ color: theme.onSurfaceVariant }}>{t.desc}</div>
              </button>
            </AospRippleSurface>)}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <MdcCheckboxAvd state={snap.settings.autoDeploy ? 'checked' : 'unchecked'} size={18}
              boxColor={theme.primary} iconColor={theme.onPrimary} outlineColor={theme.onSurfaceVariant}
              ariaLabel="自动部署" />
            <span className="text-xs" style={{ color: theme.onSurfaceVariant }}>自动部署（可在设置页切换）</span>
          </div>
        </Panel>
        <Panel theme={theme}>
          <div className="mb-2 text-sm font-bold">战报</div>
          <div className="max-h-64 space-y-1 overflow-y-auto text-xs font-mono" style={{ color: theme.onSurfaceVariant }}>
            {st.log.map((l, i) => <div key={i}>· {l}</div>)}
          </div>
        </Panel>
        <RButton theme={theme} onClick={() => ctx.go('start')}>撤退回主菜单</RButton>
      </div>
    </div>

    {/* 结算 */}
    {st.gameOver && resultShown && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.32)' }}>
        <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6" style={{ backgroundColor: theme.surfaceContainerHigh, color: theme.onSurface }}>
          <div className="text-3xl font-black" style={{ color: theme.primary }}>{lastReward?.title ?? (st.winner === 'player' ? '大捷' : '败北')}</div>
          <div className="mt-1 text-sm" style={{ color: theme.onSurfaceVariant }}>{lastReward?.subtitle}</div>
          {!!lastReward?.affixes.length && <div className="mt-2 flex flex-wrap gap-1.5">
            {lastReward.affixes.map(id => <span key={id} className="rounded-full border px-2 py-0.5 text-[11px]"
              style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{affixView(id)?.name ?? id}</span>)}
          </div>}
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-2xl p-2 text-center" style={{ backgroundColor: theme.surfaceContainerLowest }}>
              <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>金币</div><div className="text-lg font-bold">+{lastReward?.gold ?? 0}</div></div>
            <div className="rounded-2xl p-2 text-center" style={{ backgroundColor: theme.surfaceContainerLowest }}>
              <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>钻石</div><div className="text-lg font-bold">+{lastReward?.diamond ?? 0}</div></div>
            <div className="rounded-2xl p-2 text-center" style={{ backgroundColor: theme.surfaceContainerLowest }}>
              <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>经验</div><div className="text-lg font-bold">+{lastReward?.exp ?? 0}</div></div>
          </div>
          <div className="mt-4">
            <div className="mb-2 text-sm font-bold">本场战报</div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {([
                ['总伤害', Math.round(lastReward?.metrics.damage ?? 0)],
                ['击杀', lastReward?.metrics.kills ?? 0],
                ['最高连斩', lastReward?.metrics.maxCombo ?? 0],
                ['出兵', lastReward?.metrics.deployed ?? 0],
                ['战术', lastReward?.metrics.tactics ?? 0],
              ] as const).map(([k, v]) => <div key={k} className="rounded-2xl p-2 text-center"
                style={{ backgroundColor: theme.surfaceContainerLowest }}>
                <div className="text-[11px]" style={{ color: theme.onSurfaceVariant }}>{k}</div>
                <div className="text-base font-bold">{v}</div>
              </div>)}
            </div>
            {lastReward?.mvpId != null && <div className="mt-2 rounded-2xl p-3"
              style={{ backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer }}>
              <span className="text-xs">本场 MVP</span> · <span className="text-lg font-black">
                {SOLDIER_DATA.find(v => v.id === lastReward?.mvpId)?.name}</span> 造成 {lastReward?.mvpDamage} 伤害
            </div>}
            {!!lastReward?.gained.length && <div className="mt-2 text-xs" style={{ color: theme.primary }}>
              成就解锁：{lastReward.gained.join('、')}</div>}
          </div>
          <div className="mt-3 max-h-28 overflow-y-auto text-xs" style={{ color: theme.onSurfaceVariant }}>
            {lastReward?.fragments.map((f, i) => <div key={i}>「{f.name}」碎片 +{f.amount}</div>)}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <RButton theme={theme} filled onClick={() => {
              if (st.mode === 'campaign' && st.winner === 'player') { ctx.setBattleLevel(st.level + 1); ctx.setBattleMode('campaign'); ctx.go('battle'); }
              else ctx.go('start');
            }}>{st.mode === 'campaign' && st.winner === 'player' ? '下一关' : '返回'}</RButton>
            <RButton theme={theme} onClick={() => ctx.go('start')}>回主菜单</RButton>
          </div>
        </div>
      </div>
    )}
  </div>;
}

function isBoss(level: number) {
  // 与 content.isBossLevel 同义，避免循环引用 UI → 内容层的额外 import
  return [5, 10, 13, 16, 20, 23, 27, 30].includes(level);
}
