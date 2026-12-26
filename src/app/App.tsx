/**
 * 应用壳：主题（实验田 resolveTheme → M3ThemeTokens）、路由、顶栏、toast、
 * AmbientBackdrop（10 色彩方案 + 上传图片自动取色）、组件图鉴。
 *
 * 样式口径：不自造任何 CSS。整站只用 Tailwind 原子类 + theme tokens 内联 style，
 * 与实验田 drop-in 组件内部完全同款；交互组件一律来自 src/drop-in。
 *
 * 本轮重做：
 *  · 主题落到 body 背景 + color-scheme + theme-color，暗色不再白底浅字（官方 M3
 *    明暗同一套 color roles，surface 由 HCT tone 派生）；
 *  · 涟漪色由 theme.primary 经 hexToRgbaWave 派生（实验田 resolveAccent 的
 *    lightWave 0.24 / darkWave 0.28 口径），随配色方案与明暗同步，不再用
 *    AospRippleSurface 的 DEFAULT_WAVE_COLOR 固定蓝紫；
 *  · 右上角开关加可见「明亮 / 暗色」标签与 Sun / Moon；
 *  · 紧凑窗口改底部 Navigation Bar（4 主目的地 + 更多抽屉），桌面分组顶栏；
 *    触摸目标 ≥48dp、安全区、tab highlight 收敛。
 */
import { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import type { Dispatch, SetStateAction, ReactNode } from 'react';
import { AmbientBackdrop } from '../drop-in/components/AmbientBackdrop';
import { DEFAULT_LAB_CONFIG, LabConfigState, resolveTheme } from '../drop-in/components/InteractiveLab';
import { FrameworkUniformSnapshot, RippleColorRGBA } from '../drop-in/aosp/RippleEngine';
import { hexToRgbaWave } from '../drop-in/aosp/dynamicColor';
import { AospExpressiveSwitch } from '../drop-in/components/AospExpressiveSwitch';
import { AospRippleSurface } from '../drop-in/components/AospRippleSurface';
import { Palette, FileText, Sliders, Home, Star, Inbox, Shield, MoreHorizontal, Shuffle, Sun, Moon, CloseSmall, Menu } from '../drop-in/icons';
import { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { useSyncExternalStore } from 'react';
import { subscribe, getSnapshot, notify, refreshBountiesIfNeeded } from '../game/state';
import { loadGame } from '../game/storage';
import { checkAchievements } from '../game/battle/engine';
import { BattleMode } from '../game/battle/engine';
import { GameScreens } from './screens/GameScreens';
import { ExpansionScreen } from './screens/ExpansionScreens';
import { BattleScreen } from './screens/BattleScreen';
import { useDecorFonts, DecorApi, DECOR_MIXES } from './decorFonts';
import { readFxEnabled, FX_LS_KEY } from './battleFx';
import { MotionApi, useMotion, useRouteEnter, playScene, haptic } from './motion';
const ComponentAtlas = lazy(() => import('./ComponentAtlas').then(m => ({ default: m.ComponentAtlas })));

export type Route = 'start' | 'troops' | 'battle' | 'hq' | 'shop' | 'trial' | 'arena'
  | 'codex' | 'settings' | 'theme' | 'atlas' | 'scrolls' | 'formation' | 'recruit' | 'bounties';

export interface AppCtx {
  theme: M3ThemeTokens;
  isDark: boolean;
  config: LabConfigState;
  setConfig: Dispatch<SetStateAction<LabConfigState>>;
  go: (r: Route, arg?: unknown) => void;
  toast: (msg: string) => void;
  battleMode: BattleMode;
  setBattleMode: (m: BattleMode) => void;
  battleLevel: number;
  setBattleLevel: (n: number) => void;
  telemetry: FrameworkUniformSnapshot | null;
  setTelemetry: (v: FrameworkUniformSnapshot | null) => void;
  /** 随配色方案/明暗派生的涟漪色，所有游戏层 AospRippleSurface 统一消费 */
  rippleColor: RippleColorRGBA;
  /** 装饰字体装点（条件式在线字体，未就绪自动回退） */
  decor: DecorApi;
  /** 战斗特效开关（与「减少动效」联动） */
  fxEnabled: boolean;
  setFxEnabled: (v: boolean) => void;
  /** 界面动效 / 触感反馈（WAAPI 一次性动画，与「减少动效」联动） */
  motion: MotionApi;
}

const NAV: { id: Route; label: string; icon: ReactNode; group: 'main' | 'progress' | 'system' }[] = [
  { id: 'start', label: '出征', icon: <Home className="h-4 w-4" />, group: 'main' },
  { id: 'troops', label: '兵力库', icon: <Star className="h-4 w-4" />, group: 'main' },
  { id: 'shop', label: '商店', icon: <Inbox className="h-4 w-4" />, group: 'main' },
  { id: 'codex', label: '图鉴', icon: <FileText className="h-4 w-4" />, group: 'main' },
  { id: 'hq', label: '总部', icon: <Shield className="h-4 w-4" />, group: 'progress' },
  { id: 'trial', label: '试炼', icon: <Shuffle className="h-4 w-4" />, group: 'progress' },
  { id: 'arena', label: '竞技场', icon: <MoreHorizontal className="h-4 w-4" />, group: 'progress' },
  { id: 'scrolls', label: '字帖', icon: <FileText className="h-4 w-4" />, group: 'progress' },
  { id: 'formation', label: '阵型', icon: <Shield className="h-4 w-4" />, group: 'progress' },
  { id: 'recruit', label: '墨池', icon: <Star className="h-4 w-4" />, group: 'progress' },
  { id: 'bounties', label: '悬赏', icon: <Shuffle className="h-4 w-4" />, group: 'progress' },
  { id: 'theme', label: '取色', icon: <Palette className="h-4 w-4" />, group: 'system' },
  { id: 'atlas', label: '组件图鉴', icon: <MoreHorizontal className="h-4 w-4" />, group: 'system' },
  { id: 'settings', label: '设置', icon: <Sliders className="h-4 w-4" />, group: 'system' },
];

/** 紧凑窗口底部导航：M3 Navigation Bar 3–5 个目的地，第 5 个为「更多」 */
const BAR_IDS: Route[] = ['start', 'troops', 'shop', 'codex'];
const GROUP_LABEL: Record<'main' | 'progress' | 'system', string> = {
  main: '主菜单', progress: '进度', system: '系统',
};

export default function App() {
  const [isDark, setIsDark] = useState(false);
  const [config, setConfig] = useState<LabConfigState>(DEFAULT_LAB_CONFIG);
  const [telemetry, setTelemetry] = useState<FrameworkUniformSnapshot | null>(null);
  const [route, setRoute] = useState<Route>('start');
  const [routeArg, setRouteArg] = useState<unknown>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [battleMode, setBattleMode] = useState<BattleMode>('campaign');
  const [battleLevel, setBattleLevel] = useState(1);
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  const decor = useDecorFonts();
  const motion = useMotion(snap.settings.reduceMotion);
  const stageRef = useRouteEnter(route, motion.active);
  const toastRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const prevDarkRef = useRef<boolean | null>(null);
  const [fxEnabled, setFxEnabledState] = useState<boolean>(readFxEnabled);
  const setFxEnabled = (v: boolean) => {
    setFxEnabledState(v);
    try { localStorage.setItem(FX_LS_KEY, v ? 'on' : 'off'); } catch { /* 忽略 */ }
  };

  useEffect(() => { loadGame(); refreshBountiesIfNeeded(); notify(); checkAchievements(); }, []);

  const theme = useMemo(() => resolveTheme(config, isDark), [config, isDark]);
  // 实验田 resolveAccent 口径：lightWave 0.24 / darkWave 0.28，由 primary 现场派生
  const rippleColor = useMemo<RippleColorRGBA>(
    () => hexToRgbaWave(theme.primary, isDark ? 0.28 : 0.24),
    [theme.primary, isDark]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    // 明暗要落到 body 背景与原生 color-scheme：仅给组件上色会让暗色出现白底浅字，
    // 也会让滚动条 / 表单控件 / 系统点击高亮停在亮色口径。
    root.style.colorScheme = isDark ? 'dark' : 'light';
    document.body.style.backgroundColor = theme.surface;
    document.body.style.color = theme.onSurface;
    // 明暗过渡用内联 transition：只在真正切换明暗时跑，首屏直接落最终色，
    // 避免加载期出现半透明色块；减少动效时立刻切换。
    const darkChanged = prevDarkRef.current !== null && prevDarkRef.current !== isDark;
    prevDarkRef.current = isDark;
    document.body.style.transition = darkChanged && motion.active
      ? 'background-color 300ms cubic-bezier(0.2,0,0,1), color 300ms cubic-bezier(0.2,0,0,1)' : 'none';
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = theme.surface;
    const pairs: [string, string][] = [
      ['primary', theme.primary], ['on-primary', theme.onPrimary],
      ['primary-container', theme.primaryContainer], ['on-primary-container', theme.onPrimaryContainer],
      ['secondary', theme.secondary], ['on-secondary', theme.onSecondary],
      ['secondary-container', theme.secondaryContainer], ['on-secondary-container', theme.onSecondaryContainer],
      ['tertiary', theme.tertiary], ['on-tertiary', theme.onTertiary],
      ['tertiary-container', theme.tertiaryContainer], ['on-tertiary-container', theme.onTertiaryContainer],
      ['surface', theme.surface], ['surface-container-lowest', theme.surfaceContainerLowest],
      ['surface-container-low', theme.surfaceContainerLow], ['surface-container', theme.surfaceContainer],
      ['surface-container-high', theme.surfaceContainerHigh], ['surface-container-highest', theme.surfaceContainerHighest],
      ['on-surface', theme.onSurface], ['on-surface-variant', theme.onSurfaceVariant],
      ['outline', theme.outline], ['outline-variant', theme.outlineVariant],
      ['inverse-surface', theme.inverseSurface], ['inverse-on-surface', theme.inverseOnSurface],
    ];
    pairs.forEach(([k, v]) => root.style.setProperty('--md-sys-color-' + k, v));
  }, [isDark, theme, motion.active]);

  const toast = (msg: string) => {
    setToastText(msg);
    haptic(motion);
    window.setTimeout(() => playScene(toastRef.current, 'toast-out', motion.active), 2420);
    window.setTimeout(() => setToastText(v => (v === msg ? null : v)), 2600);
  };
  useEffect(() => {
    if (toastText) playScene(toastRef.current, 'toast-in', motion.active);
  }, [toastText, motion.active]);
  const go = (r: Route, arg?: unknown) => {
    setRoute(r); setRouteArg(arg ?? null); closeMore();
    haptic(motion, 8);
    window.scrollTo({ top: 0 });
  };
  /** 抽屉：WAAPI 进出后再卸载，减少动效时瞬时 */
  const closeMore = () => {
    if (!moreOpen) return;
    playScene(sheetRef.current, 'sheet-out', motion.active);
    playScene(scrimRef.current, 'scrim-out', motion.active);
    window.setTimeout(() => setMoreOpen(false), motion.active ? 200 : 0);
  };
  const openMore = () => {
    setMoreOpen(true);
    haptic(motion, 8);
    window.setTimeout(() => {
      playScene(sheetRef.current, 'sheet-in', motion.active);
      playScene(scrimRef.current, 'scrim-in', motion.active);
    }, 0);
  };

  const ctx: AppCtx = {
    theme, isDark, config, setConfig, go, toast, battleMode, setBattleMode,
    battleLevel, setBattleLevel, telemetry, setTelemetry, rippleColor, decor, fxEnabled, setFxEnabled, motion,
  };

  const switchProps = {
    mode: config.mode,
    waveColor: hexToRgbaWave(theme.primary, isDark ? 0.28 : 0.24),
    sparkleColor: { r: 1, g: 1, b: 1, a: config.sparkleAlpha } as never,
    sparkleStrength: config.sparkleStrength,
    distortionStrength: config.distortionStrength,
    systemUiShape: config.systemUiShape,
    speedMultiplier: config.speedMultiplier,
    densityScale: config.densityScale,
    accentHex: theme.primary,
    onPrimaryHex: theme.onPrimary,
  };

  return (
    <div className="relative z-10 min-h-screen font-sans transition-colors duration-300"
      style={{ color: theme.onSurface, WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation' }}>
      <header className="sticky top-0 z-40 border-b backdrop-blur-md"
        style={{ backgroundColor: theme.surfaceContainer + 'ee', borderColor: theme.outlineVariant }}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
          <button type="button" onClick={() => go('start')}
            className="flex min-h-12 shrink-0 items-center gap-2 rounded-full px-1 text-left transition-transform duration-150 active:scale-95"
            aria-label="回到出征首页">
            <span className="flex h-9 w-9 items-center justify-center rounded-full text-base font-bold"
              style={{ backgroundColor: theme.primary, color: theme.onPrimary,
                fontFamily: decor.font('brand') }}>字</span>
            <span className="text-base font-bold tracking-tight"
              style={{ fontFamily: decor.font('brand') }}>文字大作战</span>
          </button>

          {/* 桌面：分组顶栏导航（紧凑窗口让位给底部 Navigation Bar） */}
          <nav aria-label="主导航" className="hidden min-w-0 flex-1 items-center gap-0.5 overflow-x-auto lg:flex [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(['main', 'progress', 'system'] as const).map((g, gi) => (
              <div key={g} className="flex shrink-0 items-center gap-0.5">
                {gi > 0 && <span className="mx-1 h-4 w-px shrink-0" style={{ backgroundColor: theme.outlineVariant }} />}
                {NAV.filter(n => n.group === g).map(n => (
                  <AospRippleSurface key={n.id} className="rounded-full" color={rippleColor}>
                    <button type="button" onClick={() => go(n.id)}
                      aria-current={route === n.id ? 'page' : undefined}
                      className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-95"
                      style={{
                        backgroundColor: route === n.id ? theme.secondaryContainer : 'transparent',
                        color: route === n.id ? theme.onSecondaryContainer : theme.onSurfaceVariant,
                      }}>
                      {n.icon}{n.label}
                    </button>
                  </AospRippleSurface>
                ))}
              </div>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-xs font-mono xl:inline"
              style={{ color: theme.onSurfaceVariant, fontFamily: decor.font('numeric') }}>
              {`第 ${snap.maxUnlockedLevel} 关`}
            </span>
            {/* 右上角：可见文字标签，第一眼就知道这是「明亮 / 暗色」开关 */}
            <div className="flex items-center gap-1.5 rounded-full px-2 py-1"
              style={{ backgroundColor: theme.surfaceContainerHigh }}>
              {isDark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              <span className="text-xs font-semibold" style={{ color: theme.onSurface }}>
                {isDark ? '暗色' : '明亮'}
              </span>
              <AospExpressiveSwitch checked={isDark} onChange={setIsDark}
                ariaLabel={`明亮暗色开关，当前${isDark ? '暗色' : '明亮'}`}
                showIcons {...switchProps} />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-28 pt-5 sm:px-5 lg:pb-24 lg:pt-6">
        <Suspense fallback={<div className="p-8 text-sm" style={{ color: theme.onSurfaceVariant }}>正在载入…</div>}>
          <div ref={stageRef} data-route-stage={route}>
          {route === 'battle'
            ? <BattleScreen ctx={ctx} />
            : ['scrolls', 'formation', 'recruit', 'bounties'].includes(route)
              ? <ExpansionScreen ctx={ctx} route={route} />
              : route === 'atlas'
                ? <ComponentAtlas ctx={ctx} />
                : <GameScreens ctx={ctx} route={route} arg={routeArg} />}
          </div>
        </Suspense>
      </main>

      {/* 实验田 AmbientBackdrop 常驻：背景 portal 全站有效，section 仅在「取色」页可见 */}
      <div className={route === 'theme' ? '' : 'hidden'}>
        <AmbientBackdrop config={config} onConfigChange={setConfig} theme={theme} />
      </div>

      {/* 紧凑窗口底部 Navigation Bar：4 主目的地 + 更多 */}
      <nav aria-label="底部导航" className="fixed inset-x-0 bottom-0 z-40 border-t lg:hidden"
        style={{ backgroundColor: theme.surfaceContainer, borderColor: theme.outlineVariant,
          paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto flex max-w-7xl items-stretch justify-around">
          {BAR_IDS.map(id => {
            const n = NAV.find(v => v.id === id)!;
            const active = route === id;
            return <AospRippleSurface key={id} className="flex-1" color={rippleColor}>
              <button type="button" onClick={() => go(id)} aria-current={active ? 'page' : undefined}
                className="flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1 transition-transform duration-150 active:scale-95">
                <span className={`flex h-8 w-16 items-center justify-center rounded-full ${active ? 'font-semibold' : ''}`}
                  style={{ backgroundColor: active ? theme.secondaryContainer : 'transparent',
                    color: active ? theme.onSecondaryContainer : theme.onSurfaceVariant }}>
                  {n.icon}
                </span>
                <span className="text-[11px] font-medium"
                  style={{ color: active ? theme.onSurface : theme.onSurfaceVariant }}>{n.label}</span>
              </button>
            </AospRippleSurface>;
          })}
          <AospRippleSurface className="flex-1" color={rippleColor}>
            <button type="button" onClick={openMore}
              aria-label="更多页面" aria-expanded={moreOpen}
              className="flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1 transition-transform duration-150 active:scale-95">
              <span className="flex h-8 w-16 items-center justify-center rounded-full"
                style={{ color: theme.onSurfaceVariant }}><Menu className="h-4 w-4" /></span>
              <span className="text-[11px] font-medium" style={{ color: theme.onSurfaceVariant }}>更多</span>
            </button>
          </AospRippleSurface>
        </div>
      </nav>

      {/* 更多抽屉：全 14 个目的地，≥48dp 触摸目标 */}
      {moreOpen && <div ref={scrimRef} data-drawer="scrim" className="fixed inset-0 z-50 flex items-end lg:hidden"
        style={{ backgroundColor: 'rgba(0,0,0,0.32)' }} onClick={closeMore}>
        <div ref={sheetRef} data-drawer="sheet" className="max-h-[80vh] w-full overflow-y-auto rounded-t-3xl p-5"
          style={{ backgroundColor: theme.surfaceContainerLow, paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}
          onClick={e => e.stopPropagation()}>
          <div className="mb-4 flex items-center justify-between">
            <span className="text-base font-bold"
              style={{ color: theme.onSurface, fontFamily: decor.font('display') }}>全部页面</span>
            <button type="button" onClick={closeMore}
              aria-label="关闭更多页面" className="flex h-12 w-12 items-center justify-center rounded-full transition-transform duration-150 active:scale-90"
              style={{ color: theme.onSurfaceVariant }}><CloseSmall /></button>
          </div>
          {(['main', 'progress', 'system'] as const).map(g => <div key={g} className="mb-4">
            <div className="mb-2 px-1 text-xs font-semibold" style={{ color: theme.primary }}>{GROUP_LABEL[g]}</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {NAV.filter(n => n.group === g).map(n => {
                const active = route === n.id;
                return <AospRippleSurface key={n.id} className="rounded-2xl" color={rippleColor}>
                  <button type="button" onClick={() => go(n.id)}
                    aria-current={active ? 'page' : undefined}
                    className="flex min-h-14 w-full items-center gap-2 rounded-2xl px-3 text-sm font-medium transition-transform duration-150 active:scale-95"
                    style={{ backgroundColor: active ? theme.secondaryContainer : theme.surfaceContainer,
                      color: active ? theme.onSecondaryContainer : theme.onSurface }}>
                    {n.icon}{n.label}
                  </button>
                </AospRippleSurface>;
              })}
            </div>
          </div>)}
        </div>
      </div>}

      {/* 仅用 Tailwind + theme tokens 的轻量提示 */}
      {toastText && (
        <div ref={toastRef} role="status" data-toast-stage={toastText}
          className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full px-5 py-2.5 text-sm font-medium shadow-lg lg:bottom-6"
          style={{ backgroundColor: theme.inverseSurface, color: theme.inverseOnSurface }}>
          {toastText}
        </div>
      )}
      <footer className="border-t pt-6 text-center text-xs pb-[calc(env(safe-area-inset-bottom)+88px)] lg:pb-6"
        style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>
        <div className="mx-auto max-w-7xl px-4">
          <span style={{ fontFamily: decor.font('verse') }}>
            文字大作战 · M3E 版 — 交互组件与取色引擎全部来自实验田 drop-in（AOSP 17 唯一真源口径）
          </span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span style={{ fontFamily: decor.font('numeric') }}>
            金币 {snap.resources.gold} / 钻石 {snap.resources.diamond} / 胜场 {snap.stats.wins}
          </span>
        </div>
      </footer>
    </div>
  );
}
