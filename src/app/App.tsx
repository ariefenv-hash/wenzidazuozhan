/**
 * 应用壳：主题（实验田 resolveTheme → M3ThemeTokens）、路由、顶栏、toast、
 * AmbientBackdrop（10 色彩方案 + 上传图片自动取色）、组件图鉴。
 *
 * 样式口径：不自造任何 CSS。整站只用 Tailwind 原子类 + theme tokens 内联 style，
 * 与实验田 drop-in 组件内部完全同款；交互组件一律来自 src/drop-in。
 */
import { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import type { Dispatch, SetStateAction, ReactNode } from 'react';
import { AmbientBackdrop } from '../drop-in/components/AmbientBackdrop';
import { DEFAULT_LAB_CONFIG, LabConfigState, resolveTheme } from '../drop-in/components/InteractiveLab';
import { FrameworkUniformSnapshot } from '../drop-in/aosp/RippleEngine';
import { AospExpressiveSwitch } from '../drop-in/components/AospExpressiveSwitch';
import { AospRippleSurface } from '../drop-in/components/AospRippleSurface';
import { Palette, FileText, Sliders, Home, Star, Inbox, Shield, MoreHorizontal, Shuffle } from '../drop-in/icons';
import { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { useSyncExternalStore } from 'react';
import { subscribe, getSnapshot, notify, refreshBountiesIfNeeded } from '../game/state';
import { loadGame } from '../game/storage';
import { checkAchievements } from '../game/battle/engine';
import { BattleMode } from '../game/battle/engine';
import { GameScreens } from './screens/GameScreens';
import { ExpansionScreen } from './screens/ExpansionScreens';
import { BattleScreen } from './screens/BattleScreen';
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
}

const NAV: { id: Route; label: string; icon: ReactNode }[] = [
  { id: 'start', label: '出征', icon: <Home className="h-4 w-4" /> },
  { id: 'troops', label: '兵力库', icon: <Star className="h-4 w-4" /> },
  { id: 'hq', label: '总部', icon: <Shield className="h-4 w-4" /> },
  { id: 'shop', label: '商店', icon: <Inbox className="h-4 w-4" /> },
  { id: 'trial', label: '试炼', icon: <Shuffle className="h-4 w-4" /> },
  { id: 'arena', label: '竞技场', icon: <MoreHorizontal className="h-4 w-4" /> },
  { id: 'scrolls', label: '字帖', icon: <FileText className="h-4 w-4" /> },
  { id: 'formation', label: '阵型', icon: <Shield className="h-4 w-4" /> },
  { id: 'recruit', label: '墨池', icon: <Star className="h-4 w-4" /> },
  { id: 'bounties', label: '悬赏', icon: <Shuffle className="h-4 w-4" /> },
  { id: 'codex', label: '图鉴', icon: <FileText className="h-4 w-4" /> },
  { id: 'theme', label: '取色', icon: <Palette className="h-4 w-4" /> },
  { id: 'atlas', label: '组件图鉴', icon: <MoreHorizontal className="h-4 w-4" /> },
  { id: 'settings', label: '设置', icon: <Sliders className="h-4 w-4" /> },
];

export default function App() {
  const [isDark, setIsDark] = useState(false);
  const [config, setConfig] = useState<LabConfigState>(DEFAULT_LAB_CONFIG);
  const [telemetry, setTelemetry] = useState<FrameworkUniformSnapshot | null>(null);
  const [route, setRoute] = useState<Route>('start');
  const [routeArg, setRouteArg] = useState<unknown>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [battleMode, setBattleMode] = useState<BattleMode>('campaign');
  const [battleLevel, setBattleLevel] = useState(1);
  const snap = useSyncExternalStore(subscribe, getSnapshot);

  useEffect(() => { loadGame(); refreshBountiesIfNeeded(); notify(); checkAchievements(); }, []);

  const theme = useMemo(() => resolveTheme(config, isDark), [config, isDark]);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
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
  }, [isDark, theme]);

  const toast = (msg: string) => {
    setToastText(msg);
    window.setTimeout(() => setToastText(v => (v === msg ? null : v)), 2600);
  };
  const go = (r: Route, arg?: unknown) => { setRoute(r); setRouteArg(arg ?? null); window.scrollTo({ top: 0 }); };

  const ctx: AppCtx = {
    theme, isDark, config, setConfig, go, toast, battleMode, setBattleMode,
    battleLevel, setBattleLevel, telemetry, setTelemetry,
  };

  const switchProps = {
    mode: config.mode,
    waveColor: { r: 0.26, g: 0.45, b: 0.9, a: config.waveAlpha } as never,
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
    <div className="relative z-10 min-h-screen font-sans" style={{ color: theme.onSurface }}>
      <header className="sticky top-0 z-40 border-b backdrop-blur-md"
        style={{ backgroundColor: theme.surfaceContainer + 'ee', borderColor: theme.outlineVariant }}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <button type="button" onClick={() => go('start')} className="flex shrink-0 items-center gap-2 text-left">
            <span className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold"
              style={{ backgroundColor: theme.primary, color: theme.onPrimary }}>字</span>
            <span className="text-base font-bold tracking-tight">文字大作战</span>
          </button>
          <nav aria-label="主导航" className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto lg:flex [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {NAV.map(n => (
              <AospRippleSurface key={n.id} className="rounded-full">
                <button type="button" onClick={() => go(n.id)}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium"
                  style={{
                    backgroundColor: route === n.id ? theme.secondaryContainer : 'transparent',
                    color: route === n.id ? theme.onSecondaryContainer : theme.onSurfaceVariant,
                  }}>
                  {n.icon}{n.label}
                </button>
              </AospRippleSurface>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-xs font-mono sm:inline" style={{ color: theme.onSurfaceVariant }}>
              {`第 ${snap.maxUnlockedLevel} 关`}
            </span>
            <AospExpressiveSwitch checked={isDark} onChange={setIsDark} ariaLabel="切换明暗主题"
              showIcons {...switchProps} />
          </div>
        </div>
        <div className="flex gap-1 overflow-x-auto border-t px-3 py-2 lg:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ borderColor: theme.outlineVariant }}>
          {NAV.map(n => (
            <button key={n.id} type="button" onClick={() => go(n.id)}
              className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium"
              style={{ backgroundColor: route === n.id ? theme.secondaryContainer : theme.surfaceContainerLow,
                color: route === n.id ? theme.onSecondaryContainer : theme.onSurfaceVariant }}>
              {n.icon}{n.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-24 pt-6">
        {route === 'battle'
          ? <BattleScreen ctx={ctx} />
          : ['scrolls', 'formation', 'recruit', 'bounties'].includes(route)
            ? <ExpansionScreen ctx={ctx} route={route} />
          : route === 'atlas'
            ? <ComponentAtlas ctx={ctx} />
            : <GameScreens ctx={ctx} route={route} arg={routeArg} />}
      </main>

      {/* 实验田 AmbientBackdrop 常驻：背景 portal 全站有效，section 仅在「取色」页可见 */}
      <div className={route === 'theme' ? '' : 'hidden'}>
        <AmbientBackdrop config={config} onConfigChange={setConfig} theme={theme} />
      </div>

      {/* 仅用 Tailwind + theme tokens 的轻量提示（与实验田组件内部写法一致，无自造 CSS） */}
      {toastText && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full px-5 py-2.5 text-sm font-medium shadow-lg"
          style={{ backgroundColor: theme.inverseSurface, color: theme.inverseOnSurface }}>
          {toastText}
        </div>
      )}
      <footer className="border-t py-6 text-center text-xs" style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>
        <div className="mx-auto max-w-7xl px-4">
          文字大作战 · M3E 版 — 交互组件与取色引擎全部来自实验田 drop-in（AOSP 17 唯一真源口径）
          <span className="mx-2" aria-hidden="true">·</span>
          金币 {snap.resources.gold} / 钻石 {snap.resources.diamond} / 胜场 {snap.stats.wins}
        </div>
      </footer>
    </div>
  );
}
