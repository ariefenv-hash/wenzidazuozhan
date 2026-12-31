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
import { initBattleState, stepBattle, deployById, useTactic as applyTactic, triggerInkBurst, lastReward, BattleMode, affixView } from '../../game/battle/engine';
import { BattleState } from '../../game/battle/types';
import { saveGame } from '../../game/storage';
import * as prog from '../../game/progression';
import { InfoButton, Panel, RButton } from './GameScreens';
import { BattleFxLayer } from '../BattleFxLayer';
import { Sliders, Play, Pause } from '../../drop-in/icons';
import { createFxTracker, sampleBattleFx, spawnDeployFx, spawnTacticFx, spawnRejectFx } from '../battleFx';
import { playScene, haptic } from '../motion';
import { useRowSqueeze } from '../rowSqueeze';
import { TERRAINS, TERRAIN_GRID, terrainAt, terrainBonusFor, glyphOf, strokesOf, TEMPO_BONUS,
  RADICAL_BONUS, GENERATE_BONUS, collectSynergyLinks, selectBestFusionPair,
  activeIdiomsForChars, INK_BURST, formatStatBonusList } from '../../game/innovation';

export function BattleScreen({ ctx }: { ctx: AppCtx }) {
  const { theme } = ctx;
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  const ref = useRef<BattleState | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [, setFrame] = useState(0);
  const [dragId, setDragId] = useState<number | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  // 拖拽期间的最新状态放 ref：window 级监听只装一次，不吃 React 闭包陈旧值
  const dragRef = useRef<{ id: number; startX: number; startY: number; moved: boolean } | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [dropValid, setDropValid] = useState(false);
  // 跟手拖影：记录原始 client 坐标，与棋盘归一化 ghost 并行，不互相干扰
  const [dragClient, setDragClient] = useState<{ x: number; y: number } | null>(null);
  const [resultShown, setResultShown] = useState(false);
  const [inspectId, setInspectId] = useState<number | null>(null);
  /** 战术控制台是浮层，不参与舞台布局；桌面默认展开、紧凑屏默认收起 */
  const [consoleOpen, setConsoleOpen] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024);
  // 窗口跨过 1024 断点时回到该档默认值：桌面缩到手机不会让抽屉压住手牌托盘
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setConsoleOpen(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const rafRef = useRef<number | null>(null);
  // 特效追踪器：纯观察式抽头，挂在战斗引擎既有的那一条 rAF 上，不新增循环
  const fxRef = useRef(createFxTracker());
  const fxEnabledRef = useRef(ctx.fxEnabled && !snap.settings.reduceMotion);
  fxEnabledRef.current = ctx.fxEnabled && !snap.settings.reduceMotion;
  const motionActiveRef = useRef(ctx.motion.active);
  motionActiveRef.current = ctx.motion.active;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const lastKick = useRef(0);

  useEffect(() => {
    const st = initBattleState(ctx.battleMode as BattleMode, ctx.battleLevel);
    ref.current = st;
    fxRef.current = createFxTracker(); // 换关卡 / 换模式时清掉上一场残留特效
    setResultShown(false);
    let last = performance.now();
    const loop = (now: number) => {
      const s = ref.current;
      if (!s) return;
      const dt = (now - last) / 1000;
      last = now;
      if (!s.gameOver) stepBattle(s, dt * game.settings.battleSpeed);
      sampleBattleFx(fxRef.current, s, now, fxEnabledRef.current);
      // 重击微震：只读观察新生成的冲击波/攻城波，节流 ≥420ms，WAAPI 一次性动画
      if (fxEnabledRef.current && now - lastKick.current > 420) {
        const big = fxRef.current.fx.some(f =>
          (f.kind === 'shock' || f.kind === 'siege' || f.kind === 'wave')
          && now >= f.born && now < f.born + 90);
        if (big) { lastKick.current = now; playScene(boardRef.current, 'board-kick', motionActiveRef.current); }
      }
      setFrame(f => f + 1);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); ref.current = null; };
  }, [ctx.battleMode, ctx.battleLevel]);

  const st = ref.current;
  /** 手牌整排联动挤压：按下项变宽、相邻项变窄，行总宽守恒 */
  const handSq = useRowSqueeze(st?.hand.length ?? 0, { baseWidth: 72, enabled: ctx.motion.active });
  const reduceMotion = snap.settings.reduceMotion;
  useEffect(() => {
    if (st?.gameOver && !resultShown) { setResultShown(true); saveGame(); }
  });
  useEffect(() => {
    if (resultShown) playScene(dialogRef.current, 'dialog-in', ctx.motion.active);
  }, [resultShown, ctx.motion.active]);

  /** 触点 → 棋盘归一化坐标；越界仍返回值，由调用方决定是取消还是落子 */
  const normFromClient = (clientX: number, clientY: number) => {
    const r = boardRef.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return null;
    return { x: (clientX - r.left) / r.width, y: (clientY - r.top) / r.height };
  };

  const beginDrag = (id: number, e: React.PointerEvent<HTMLButtonElement>) => {
    // 移动端：卡片自身 touchAction=none，避免纵向滚动把指针流抢走；
    // 不再 setPointerCapture 到卡片（旧实现把后续 move/up 全吞在卡片上，
    // board 的处理器永远收不到，拖放实际不生效）。
    dragRef.current = { id, startX: e.clientX, startY: e.clientY, moved: false };
    setDragId(id);
    setDragClient({ x: e.clientX, y: e.clientY });
    haptic(ctx.motion, 8);
    playScene(e.currentTarget, 'press', ctx.motion.active);
    setDragPos({ x: 0.5, y: 0.78 });
    setGhost({ x: 0.5, y: 0.78 });
    setDropValid(true);
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragId(null);
    setGhost(null);
    setDragPos(null);
    setDragClient(null);
    setDropValid(false);
  };

  /** 统一落子出口：拖放 / 轻点 / 键盘三条路共用，反馈与触感一致 */
  const deployAt = (id: number, target: { x: number; y: number }, el?: Element | null) => {
    const state = ref.current;
    if (!state || !target) return false;
    if (deployById(state, id, target.x, target.y)) {
      spawnDeployFx(fxRef.current, target.x, target.y, performance.now());
      playScene(el ?? boardRef.current, 'success', ctx.motion.active);
      haptic(ctx.motion, 14);
      return true;
    }
    ctx.toast('蓝量不足，或只能在我方半区（下方）部署');
    spawnRejectFx(fxRef.current, target.x, target.y, performance.now());
    playScene(boardRef.current, 'shake', ctx.motion.active);
    haptic(ctx.motion, [10, 40, 10]);
    return false;
  };

  useEffect(() => {
    if (dragId === null) return;
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 8) d.moved = true;
      const n = normFromClient(e.clientX, e.clientY);
      if (!n) return;
      const inside = n.x >= 0 && n.x <= 1 && n.y >= 0 && n.y <= 1;
      setDragClient({ x: e.clientX, y: e.clientY });
      setDragPos(n);
      setGhost(inside ? n : null);
      const s = SOLDIER_DATA.find(v => v.id === d.id);
      setDropValid(inside && n.y >= 0.5 && !!s && (ref.current?.mana ?? 0) >= s.manaCost);
    };
    const onUp = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const n = normFromClient(e.clientX, e.clientY);
      const state = ref.current;
      // 轻点也落子：移动端不必精准拖到半区，落在默认我方半区中心即可
      const target = !d.moved ? { x: 0.5, y: 0.78 }
        : n && n.x >= 0 && n.x <= 1 && n.y >= 0 && n.y <= 1 ? n : null;
      if (state && target) deployAt(d.id, target);
      endDrag();
    };
    const onCancel = () => endDrag();
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [dragId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = ref.current;
      if (!s || s.gameOver) return;
      if (e.key === 'p' || e.key === 'P') {
        s.paused = !s.paused;
        setFrame(f => f + 1);
      } else if (e.key === 'q' || e.key === 'Q') {
        if (triggerInkBurst(s)) {
          spawnTacticFx(fxRef.current, performance.now());
          playScene(boardRef.current, 'board-kick', motionActiveRef.current);
          haptic(ctxRef.current.motion, [16, 30, 20]);
          ctxRef.current.toast('挥毫“落纸惊雷”！');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);


  if (!st) return <div className="p-8 text-sm" style={{ color: theme.onSurfaceVariant }}>正在列阵…</div>;

  const baseHp = st.playerBase.chars.reduce((n, c) => n + Math.max(0, c.hp), 0);
  const baseMax = st.playerBase.chars.reduce((n, c) => n + c.maxHp, 0);
  const enemyHp = st.enemyBase.chars.reduce((n, c) => n + Math.max(0, c.hp), 0);
  const enemyMax = st.enemyBase.chars.reduce((n, c) => n + c.maxHp, 0);
  const playerAllies = st.units.filter(u => u.alive && u.team === 'player');
  const synergyLinks = collectSynergyLinks(playerAllies);
  const fusionPreview = selectBestFusionPair(playerAllies);
  const liveIdioms = activeIdiomsForChars(playerAllies.map(u => u.char));
  const inkVal = Math.min(INK_BURST.max, Math.round(st.ink ?? 0));
  const inkReady = inkVal >= INK_BURST.max;
  const inspected = inspectId !== null ? st.units.find(u => u.id === inspectId && u.alive) ?? null : null;

  const fireInkBurst = (el?: Element | null) => {
    if (!triggerInkBurst(st)) {
      ctx.toast(`墨韵不足（${inkVal}/${INK_BURST.max}）`);
      playScene(el ?? boardRef.current, 'shake', ctx.motion.active);
      return;
    }
    spawnTacticFx(fxRef.current, performance.now());
    playScene(boardRef.current, 'board-kick', ctx.motion.active);
    haptic(ctx.motion, [16, 30, 20]);
    ctx.toast('挥毫“落纸惊雷”！');
  };

  return <div data-battle-stage
    className="relative h-[100dvh] min-h-0 px-3 pb-3 pt-[84px] [--board-h:min(46dvh,420px)] lg:[--board-h:min(56dvh,560px)]">
    {/* 战斗即独立一层：主菜单外壳已撤，只留悬浮关键按钮（返回 / 暂停 / 速度 / 控制台 / 主题） */}
    <div className="fixed right-[72px] top-3 z-40 flex items-center gap-2">
      <AospRippleSurface className="rounded-full" color={ctx.rippleColor}>
        <button type="button" onClick={() => { st.paused = !st.paused; setFrame(f => f + 1); }}
          aria-label={st.paused ? '继续战斗' : '暂停战斗'} title={st.paused ? '继续 (P)' : '暂停 (P)'}
          className="flex h-12 items-center gap-1 rounded-full border px-3 text-xs font-bold backdrop-blur-md focus-visible:outline-2"
          style={{ backgroundColor: st.paused ? theme.primaryContainer : theme.surfaceContainer + 'e6',
            borderColor: st.paused ? theme.primary : theme.outlineVariant,
            color: st.paused ? theme.onPrimaryContainer : theme.onSurfaceVariant, outlineColor: theme.primary }}>
          {st.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{st.paused ? '继续' : '暂停'}</span>
        </button>
      </AospRippleSurface>
      <AospRippleSurface className="rounded-full" color={ctx.rippleColor}>
        <button type="button" onClick={() => {
          const next = snap.settings.battleSpeed >= 3 ? 1 : snap.settings.battleSpeed + 1;
          prog.updateSettings({ battleSpeed: next });
        }} aria-label="切换战斗倍速" title="点击切换 1×/2×/3×"
          className="flex h-12 items-center justify-center rounded-full border px-3 text-xs font-bold font-mono tabular-nums backdrop-blur-md focus-visible:outline-2"
          style={{ backgroundColor: theme.surfaceContainer + 'e6', borderColor: theme.outlineVariant,
            color: theme.onSurfaceVariant, outlineColor: theme.primary }}>
          {snap.settings.battleSpeed}×
        </button>
      </AospRippleSurface>
      <AospRippleSurface className="rounded-full" color={ctx.rippleColor}>
        <button type="button" onClick={() => setConsoleOpen(v => !v)}
          aria-label={consoleOpen ? '收起战术控制台' : '展开战术控制台'}
          title={consoleOpen ? '收起战术控制台' : '展开战术控制台'}
          className="flex h-12 w-12 items-center justify-center rounded-full border backdrop-blur-md focus-visible:outline-2"
          style={{ backgroundColor: theme.surfaceContainer + 'e6', borderColor: theme.outlineVariant,
            color: consoleOpen ? theme.primary : theme.onSurfaceVariant, outlineColor: theme.primary }}>
          <Sliders className="h-5 w-5" />
        </button>
      </AospRippleSurface>
    </div>

    {/* 连续舞台：战场信息与手牌托盘收在同一块面板里，不再上下两栏割裂 */}
    <Panel theme={theme}
      className={consoleOpen
        ? 'flex h-full min-h-0 flex-col gap-2.5 lg:mr-[364px]'
        : 'flex h-full min-h-0 flex-col gap-2.5'}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums"
            style={{ color: theme.onSurfaceVariant, fontFamily: ctx.decor.font('numeric') }}>
            <span>蓝 {Math.floor(st.mana)}/{st.maxMana}</span>
            <span>场上 {st.units.length} 字</span>
            <span>波次 {st.wave}</span>
            <span>用时 {Math.floor(st.elapsedMs / 1000)}s</span>
            <span style={{ color: theme.primary }}>{st.paused ? '已暂停' : st.activeEvent ? `事件：${st.activeEvent.name}` : '风平浪静'}</span>
          </div>
          {/* 机制 HUD：笔势 / 同旁链 / 相生链 / 成语连阵 / 落点地形 */}
          <div data-mechanics-hud className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums">
            <span data-tempo-hud className="rounded-full px-2 py-0.5"
              style={{ backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer }}
              title={`连续同向落子 ${TEMPO_BONUS.threshold} 次成势；同画为叠笔打断`}>
              笔势：{st.tempo.dir === 'flat' ? '起笔' : st.tempo.dir === 'up' ? '行笔' : '收锋'}
              {' '}{st.tempo.count}/{TEMPO_BONUS.threshold}
              {st.metrics.tempoChains > 0 ? `（成势 ${st.metrics.tempoChains}）` : ''}
            </span>
            <span data-radical-hud className="rounded-full px-2 py-0.5"
              style={{ backgroundColor: theme.secondaryContainer, color: theme.onSecondaryContainer }}
              title={`同部首相邻链，每多一字 +${Math.round(RADICAL_BONUS.perLink * 100)}% 伤害`}>
              同旁 {st.metrics.radicalBest} 字
            </span>
            <span data-generate-hud className="rounded-full px-2 py-0.5"
              style={{ backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer }}
              title={`五行相生链，每多一字 +${Math.round(GENERATE_BONUS.perLink * 100)}% 伤害；题铭期间再放大`}>
              相生 {st.metrics.generateBest} 字
            </span>
            {liveIdioms.map(id => <span key={id.id} data-idiom-hud={id.id} className="rounded-full border px-2 py-0.5 font-sans font-semibold"
              style={{ borderColor: theme.tertiary, backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer }}
              title={id.desc}>
              {id.name}
            </span>)}
            {ghost && (() => {
              const t = terrainAt(st.terrain, ghost.x, ghost.y);
              const g = glyphOf(SOLDIER_DATA.find(v => v.id === dragId)?.name ?? '');
              const fit = t && g && t.structure === g.structure;
              return <span data-drop-terrain className="rounded-full px-2 py-0.5"
                style={{ backgroundColor: theme.surfaceContainerHighest, color: theme.onSurfaceVariant }}
                title="九宫地形主条件 + 字形结构亲和">
                落点：{t?.name ?? '—'}{fit ? `（${g?.structure}亲和）` : ''}
              </span>;
            })()}
          </div>
          {st.affixes.length > 0 && <div className="flex flex-wrap gap-1.5">
            {st.affixes.map(id => <span key={id} className="rounded-full border px-2 py-0.5 text-[11px]"
              style={{ borderColor: theme.primary, backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer }}
              title={affixView(id)?.desc}>
              词缀：{affixView(id)?.name ?? id}
            </span>)}
          </div>}
          {/* 蓝量条 + 墨韵绝技条（满值按 Q 或点击释放） */}
          <div className="flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: theme.surfaceContainerHighest }} title="蓝量">
              <div className="h-full rounded-full" style={{ width: `${(st.mana / st.maxMana) * 100}%`, backgroundColor: theme.primary }} />
            </div>
            <AospRippleSurface className="shrink-0 rounded-full" color={ctx.rippleColor}>
              <button type="button" data-ink-burst onClick={e => fireInkBurst(e.currentTarget)}
                aria-label={`挥毫大招，当前墨韵 ${inkVal}%`}
                title="满韵按 Q 或点击释放：全场重击 + 凝墨 + 回春"
                className="flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold font-mono tabular-nums focus-visible:outline-2"
                style={{ borderColor: inkReady ? theme.tertiary : theme.outlineVariant,
                  backgroundColor: inkReady ? theme.tertiary : theme.surfaceContainer,
                  color: inkReady ? theme.onTertiary : theme.onSurfaceVariant,
                  outlineColor: theme.tertiary }}>
                <span>{inkReady ? '挥毫就绪' : '墨韵'}</span>
                <span>{inkVal}%</span>
              </button>
            </AospRippleSurface>
          </div>
          {/* 棋盘按视口高度封顶：旧版 3:4 + 满宽在窄屏可高达 1000px+，
              手牌被推到屏外，拖放根本无法一屏完成。固定高度 + aspect-ratio
              反推宽度，归一化坐标口径不变，桌面/紧凑窗口都同屏可拖。 */}
          <div className="flex justify-center">
          <div
            ref={boardRef}
            className="relative overflow-hidden rounded-2xl border"
            style={{ height: 'var(--board-h)', aspectRatio: '3 / 4', maxWidth: '100%',
              backgroundColor: theme.surfaceContainerHighest, borderColor: theme.outlineVariant, touchAction: 'none' }}
            >
            {/* 九宫地形：玩法信息层（纯矩形格 + 名称角标），不是形状库背景装饰 */}
            <div data-terrain-grid className="pointer-events-none absolute inset-0" aria-hidden="true">
              {st.terrain.map(cell => {
                const t = TERRAINS.find(v => v.id === cell.id)!;
                return <div key={`${cell.col}-${cell.row}`} data-terrain-cell={cell.id}
                  className="pointer-events-none absolute border border-dashed"
                  style={{ left: `${cell.col / TERRAIN_GRID * 100}%`, top: `${cell.row / TERRAIN_GRID * 100}%`,
                    width: `${100 / TERRAIN_GRID}%`, height: `${100 / TERRAIN_GRID}%`,
                    borderColor: theme.outlineVariant,
                    backgroundColor: t.id === 'gaodi' ? theme.tertiaryContainer + '22' : theme.surfaceContainer + '33' }}>
                  <span className="absolute left-1 top-1 text-[10px] font-semibold"
                    style={{ color: theme.onSurfaceVariant, opacity: 0.72 }}>{t.name}</span>
                </div>;
              })}
            </div>
            {/* 中线 / 半区提示：只用 Tailwind 边框类，不定义 CSS 规则 */}
            <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed" style={{ borderColor: theme.outlineVariant }} />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2" style={{ backgroundColor: theme.surfaceContainer + '55' }} />
            {/* 拖拽中：我方半区高亮 + 落点十字准星，合法性即时反馈 */}
            {dragId !== null && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 border-t-2 border-dashed"
              style={{ borderColor: dropValid ? theme.primary : theme.outlineVariant,
                backgroundColor: dropValid ? theme.primaryContainer + '55' : 'transparent' }} />}
            {dragId !== null && ghost && <>
              <div data-drop-guide="h" className="pointer-events-none absolute inset-x-0 border-t border-dashed"
                style={{ top: `${ghost.y * 100}%`, borderColor: dropValid ? theme.primary : theme.outline }} />
              <div data-drop-guide="v" className="pointer-events-none absolute inset-y-0 border-l border-dashed"
                style={{ left: `${ghost.x * 100}%`, borderColor: dropValid ? theme.primary : theme.outline }} />
            </>}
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
                  fontFamily: ctx.decor.font('glyph'),
                  backgroundColor: c.alive ? theme.secondaryContainer : theme.surfaceContainer,
                  color: c.alive ? theme.onSecondaryContainer : theme.onSurfaceVariant,
                  border: `1px solid ${theme.outlineVariant}` }}>{c.char}</div>
            ))}
            {st.playerBase.chars.map((c, i) => (
              <div key={'pb' + i} className="pointer-events-none absolute flex h-9 w-9 items-center justify-center rounded-full text-lg font-black"
                style={{ left: `${(0.3 + i * 0.2) * 100}%`, top: '95%', transform: 'translate(-50%,-50%)',
                  fontFamily: ctx.decor.font('glyph'),
                  backgroundColor: c.alive ? theme.primaryContainer : theme.surfaceContainer,
                  color: c.alive ? theme.onPrimaryContainer : theme.onSurfaceVariant,
                  border: `1px solid ${theme.outlineVariant}` }}>{c.char}</div>
            ))}
            {/* 实时字理连线：同旁(次色) / 相生(主色虚线) / 可合字(强调色实线) */}
            {synergyLinks.length > 0 && <svg data-synergy-links aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
              {synergyLinks.map((lnk, i) => <line key={`${lnk.a.id}-${lnk.b.id}-${i}`}
                x1={lnk.a.x * 100} y1={lnk.a.y * 100} x2={lnk.b.x * 100} y2={lnk.b.y * 100}
                stroke={lnk.kind === 'fusion' ? theme.tertiary : lnk.kind === 'generate' ? theme.primary : theme.secondary}
                strokeWidth={lnk.kind === 'fusion' ? 2.4 : 1.5}
                strokeDasharray={lnk.kind === 'generate' ? '4 3' : undefined}
                opacity={lnk.kind === 'fusion' ? 0.85 : 0.48}
                vectorEffect="non-scaling-stroke" />)}
            </svg>}
            {/* 单位（可点选查看字理档案） */}
            {st.units.filter(u => u.alive).map(u => (
              <button type="button" key={u.id} onClick={() => setInspectId(v => v === u.id ? null : u.id)}
                aria-label={`${u.team === 'player' ? '我方' : '敌方'}${u.char}，血量 ${Math.round(u.hp)}/${u.maxHp}`}
                className="absolute flex h-8 w-8 items-center justify-center rounded-full text-sm font-black focus-visible:outline-2"
                style={{ left: `${u.x * 100}%`, top: `${u.y * 100}%`, transform: 'translate(-50%,-50%)',
                  fontFamily: ctx.decor.font('glyph'),
                  backgroundColor: !reduceMotion && u.flashMs > 0 ? theme.tertiaryContainer
                    : u.team === 'player' ? theme.primary : theme.secondary,
                  color: !reduceMotion && u.flashMs > 0 ? theme.onTertiaryContainer
                    : u.team === 'player' ? theme.onPrimary : theme.onSecondary,
                  boxShadow: inspectId === u.id ? `0 0 0 3px ${theme.tertiary}`
                    : u.frozenMs > 0 ? `0 0 0 2px ${theme.outline}` : undefined,
                  border: u.fused ? `2px solid ${theme.tertiary}` : undefined,
                  opacity: u.frozenMs > 0 ? 0.65 : 1,
                  outlineColor: theme.tertiary }}>
                {u.char}
                {u.fused && <span data-fused-mark className="absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold"
                  style={{ backgroundColor: theme.tertiary, color: theme.onTertiary }}>{u.fusionTier === 2 ? '极' : '合'}</span>}
                <span className="absolute -bottom-2 left-1/2 h-0.5 -translate-x-1/2"
                  style={{ width: `${Math.max(0, u.hp / u.maxHp) * 26}px`,
                    backgroundColor: u.team === 'player' ? theme.primary : theme.secondary }} />
              </button>
            ))}
            {/* 单位点选浮卡 */}
            {inspected && (() => {
              const g = glyphOf(inspected.char);
              const tb = terrainBonusFor(st.terrain, inspected.x, inspected.y, inspected.char, inspected.type);
              const tbTags = formatStatBonusList(tb as Record<string, number | undefined>);
              return <div data-unit-inspector className="absolute bottom-2 left-2 right-2 z-40 rounded-2xl border p-2.5 text-[11px] backdrop-blur-md"
                style={{ backgroundColor: theme.surfaceContainer + 'f0', borderColor: theme.outlineVariant, color: theme.onSurface }}
                onClick={() => setInspectId(null)}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-black">{inspected.char}</span>
                    <span className="rounded-full border px-1.5 py-0 text-[10px]" style={{ borderColor: theme.outlineVariant }}>
                      {inspected.team === 'player' ? '我方' : '敌方'}
                    </span>
                    {inspected.fused && <span className="rounded-full px-1.5 py-0 text-[10px] font-semibold"
                      style={{ backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer }}>
                      {inspected.fusionTier === 2 ? '二阶合体' : '一阶合体'}
                    </span>}
                  </div>
                  <div className="flex items-center gap-1.5 font-mono tabular-nums" style={{ color: theme.onSurfaceVariant }}>
                    <span>血 {Math.round(inspected.hp)}/{inspected.maxHp}</span>
                    <span>攻 {Math.round(inspected.atk)}</span>
                  </div>
                </div>
                {g && <div className="mt-1.5 flex flex-wrap gap-1" style={{ color: theme.onSurfaceVariant }}>
                  {[g.element, `${g.strokes}画`, g.structure, `${g.radical}部`, ...tbTags.map(t => `地形 ${t}`)].map(tag => (
                    <span key={tag} className="rounded-full border px-1.5 py-0 text-[10px]"
                      style={{ borderColor: theme.outlineVariant }}>{tag}</span>
                  ))}
                </div>}
              </div>;
            })()}
            {ghost && dragPos && dragId !== null && (
              <div className={`pointer-events-none absolute flex h-10 w-10 items-center justify-center rounded-full border-2 text-lg font-black ${reduceMotion ? '' : 'border-dashed'}`}
                style={{ left: `${ghost.x * 100}%`, top: `${ghost.y * 100}%`, transform: 'translate(-50%,-50%)',
                  fontFamily: ctx.decor.font('glyph'), borderColor: dropValid ? theme.primary : theme.outline,
                  backgroundColor: dropValid ? theme.primaryContainer : theme.surfaceContainerHigh,
                  color: dropValid ? theme.onPrimaryContainer : theme.onSurfaceVariant }}>
                {SOLDIER_DATA.find(v => v.id === dragId)?.name}
              </div>
            )}
          {/* 战斗特效层：真实攻击的可视化，pointer-events-none 不拦拖拽 */}
          <BattleFxLayer effects={fxRef.current.fx} now={performance.now()} theme={theme}
            numericFont={ctx.decor.font('numeric')} sealFont={ctx.decor.font('seal')}
            displayFont={ctx.decor.font('display')} />
          </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>我方三字 {Math.round(baseHp)}/{baseMax}</div>
            <div className="h-2 w-28 overflow-hidden rounded-full" style={{ backgroundColor: theme.surfaceContainerHighest }}>
              <div className="h-full rounded-full" style={{ width: `${(baseHp / baseMax) * 100}%`, backgroundColor: theme.primary }} />
            </div>
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>敌方 {Math.round(enemyHp)}/{enemyMax}</div>
          </div>
        {/* 手牌是舞台底边的连续托盘，不再单独一栏卡片 */}
        <div data-hand-tray className="mt-auto border-t pt-2"
          style={{ borderColor: theme.outlineVariant }}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-bold">手牌</span>
            <InfoButton ctx={ctx} label="操作说明"
              text="拖动卡牌到我方半区落子，或轻点快速落子；墨韵满时点击按钮或按 Q 释放“挥毫”，按 P 暂停。" />
          </div>
          <div ref={handSq.rowRef} data-squeeze-row="hand" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {st.hand.map((id, hi) => {
              const s = SOLDIER_DATA.find(v => v.id === id);
              if (!s) return null;
              const affordable = st.mana >= s.manaCost;
              return <AospRippleSurface color={ctx.rippleColor} key={id} className="shrink-0 rounded-2xl"
                style={{ width: `calc(72px + ${(handSq.deltas[hi] ?? 0).toFixed(2)}px)` }}>
                <button type="button" disabled={!affordable}
                  aria-label={`${s.name}，${s.manaCost} 蓝，轻点或回车快速落子`}
                  onPointerDown={e => { handSq.down(hi); beginDrag(id, e); }}
                  onPointerUp={() => handSq.up(hi)} onPointerCancel={() => handSq.up(hi)}
                  onPointerLeave={() => handSq.up(hi)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); deployAt(id, { x: 0.5, y: 0.78 }, e.currentTarget); }
                  }}
                  onContextMenu={e => e.preventDefault()}
                  className="relative flex h-[72px] w-full flex-col items-center justify-center rounded-2xl border disabled:opacity-40"
                  style={{ backgroundColor: dragId === id ? theme.primaryContainer : theme.surfaceContainer,
                    borderColor: dragId === id ? theme.primary : theme.outlineVariant, color: theme.onSurface,
                    boxShadow: dragId === id ? `0 4px 18px ${theme.primaryContainer}` : undefined,
                    touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' }}>
                  <span data-stroke-badge className="absolute right-1 top-1 rounded-full px-1 text-[9px] font-bold"
                    style={{ backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer }}
                    title={`${strokesOf(s.name)} 画，连续按笔画递增或递减落子可成笔势`}>{strokesOf(s.name)} 画</span>
                  <span className="text-2xl font-black" style={{ fontFamily: ctx.decor.font('glyph') }}>{s.name}</span>
                  <span className="text-[10px] font-mono" style={{ color: theme.onSurfaceVariant }}>{s.manaCost} 蓝</span>
                </button>
              </AospRippleSurface>;
            })}
          </div>
        </div>
    </Panel>

      {/* 控制台浮层：桌面贴右侧、紧凑屏为底部抽屉，均不占舞台布局 */}
      {consoleOpen && <>
        <div data-console-scrim className="fixed inset-0 z-20 lg:hidden"
          style={{ backgroundColor: 'rgba(0,0,0,0.32)' }} onClick={() => setConsoleOpen(false)} />
        <div data-battle-console aria-label="战术控制台"
          className="fixed inset-x-3 bottom-3 z-30 max-h-[70dvh] space-y-3 overflow-y-auto rounded-3xl border p-4 backdrop-blur-md lg:inset-x-auto lg:bottom-3 lg:right-3 lg:top-[84px] lg:max-h-none lg:w-[340px]"
          style={{ backgroundColor: theme.surfaceContainer + 'f2', borderColor: theme.outlineVariant }}>
        <Panel theme={theme} className="space-y-2">
          <div className="text-sm font-bold">战术指令</div>
          <div className="grid grid-cols-2 gap-2">
            {TACTICS.map(t => {
              const fuseHint = t.id === 'fuse'
                ? fusionPreview
                  ? `${fusionPreview.recipe.tier === 2 ? '二阶' : '可合'}：${fusionPreview.pair[0].char}+${fusionPreview.pair[1].char}→${fusionPreview.recipe.result}`
                  : '无配方（拆字为锋）'
                : t.desc;
              return <AospRippleSurface color={ctx.rippleColor} key={t.id} className="rounded-2xl">
                <button type="button" onClick={e => {
                  if (!applyTactic(st, t.id)) { ctx.toast('蓝量不足'); playScene(e.currentTarget, 'shake', ctx.motion.active); }
                  else {
                    spawnTacticFx(fxRef.current, performance.now());
                    playScene(e.currentTarget, 'success', ctx.motion.active);
                    haptic(ctx.motion, 14);
                  }
                }}
                  className="w-full rounded-2xl border p-2 text-left"
                  style={{ borderColor: t.id === 'fuse' && fusionPreview ? theme.tertiary : theme.outlineVariant,
                    backgroundColor: t.id === 'fuse' && fusionPreview ? theme.tertiaryContainer : theme.surfaceContainer,
                    color: t.id === 'fuse' && fusionPreview ? theme.onTertiaryContainer : theme.onSurface }}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold">{t.name}</span>
                    <span className="rounded-full border px-1.5 py-0 text-[10px] font-mono tabular-nums"
                      style={{ borderColor: theme.outlineVariant }}>{t.cost} 蓝</span>
                  </div>
                  <div className="mt-0.5 text-[10px]" style={{ color: t.id === 'fuse' && fusionPreview ? theme.onTertiaryContainer : theme.onSurfaceVariant }}>{fuseHint}</div>
                </button>
              </AospRippleSurface>;
            })}
          </div>
          <button type="button" onClick={() => prog.updateSettings({ autoDeploy: !snap.settings.autoDeploy })}
            className="flex w-full items-center gap-2 rounded-xl px-1 py-1 text-left">
            <MdcCheckboxAvd state={snap.settings.autoDeploy ? 'checked' : 'unchecked'} size={18}
              boxColor={theme.primary} iconColor={theme.onPrimary} outlineColor={theme.onSurfaceVariant}
              ariaLabel="自动部署" />
            <span className="text-xs" style={{ color: theme.onSurfaceVariant }}>
              自动部署（{snap.settings.autoDeploy ? '已开启' : '点击开启'}）
            </span>
          </button>
        </Panel>
        <Panel theme={theme}>
          <div className="mb-2 text-sm font-bold">战报</div>
          <div className="max-h-64 space-y-1 overflow-y-auto text-xs font-mono"
            style={{ color: theme.onSurfaceVariant, fontFamily: ctx.decor.font('mono') }}>
            {st.log.map((l, i) => <div key={i} className="rounded-lg px-2 py-0.5"
              style={{ backgroundColor: i === 0 ? theme.surfaceContainer : 'transparent' }}>{l}</div>)}
          </div>
        </Panel>
        <RButton theme={theme} onClick={() => ctx.go('start')}>撤退回主菜单</RButton>
        </div>
      </>}

    {/* 跟手拖影：fixed 层，pointer-events-none，不拦指针流 */}
    {dragId !== null && dragClient && <div data-drag-echo
      className="pointer-events-none fixed z-50 flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-black"
      style={{ left: dragClient.x, top: dragClient.y,
        fontFamily: ctx.decor.font('glyph'),
        backgroundColor: dropValid ? theme.primaryContainer : theme.surfaceContainerHigh,
        color: dropValid ? theme.onPrimaryContainer : theme.onSurfaceVariant,
        border: `2px solid ${dropValid ? theme.primary : theme.outline}`,
        boxShadow: `0 6px 22px ${theme.surfaceContainerHighest}`,
        opacity: 0.92, transform: 'translate(-50%, -135%) scale(1.04)' }}>
      {SOLDIER_DATA.find(v => v.id === dragId)?.name}
    </div>}

    {/* 结算 */}
    {st.gameOver && resultShown && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.32)' }}>
        <div ref={dialogRef} data-dialog className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6"
          style={{ backgroundColor: theme.surfaceContainerHigh, color: theme.onSurface }}>
          <div className="text-3xl font-black" style={{ color: theme.primary, fontFamily: ctx.decor.font('display') }}>{lastReward?.title ?? (st.winner === 'player' ? '大捷' : '败北')}</div>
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
            {lastReward?.mvpId != null && <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl p-3"
              style={{ backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer }}>
              <span className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: theme.primary, color: theme.onPrimary }}>MVP</span>
              <span className="text-lg font-black">
                {SOLDIER_DATA.find(v => v.id === lastReward?.mvpId)?.name}</span>
              <span className="text-xs">造成 {lastReward?.mvpDamage} 伤害</span>
            </div>}
            {!!lastReward?.gained.length && <div className="mt-2 text-xs" style={{ color: theme.primary }}>
              成就解锁：{lastReward.gained.join('、')}</div>}
          </div>
          <div className="mt-3 max-h-28 overflow-y-auto text-xs" style={{ color: theme.onSurfaceVariant }}>
            {lastReward?.fragments.map((f, i) => <div key={i}>“{f.name}”碎片 +{f.amount}</div>)}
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
