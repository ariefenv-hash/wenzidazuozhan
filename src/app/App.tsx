/**
 * 应用壳：主题（实验田 resolveTheme → M3ThemeTokens）、路由、顶栏、toast、
 * AmbientBackdrop（10 色彩方案 + 上传图片自动取色）。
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
 *  · 右上角改为单个 Sun / Moon IconButton（aria-label 明说目标档位）；
 *  · 紧凑窗口改底部 Navigation Bar（4 主目的地 + 更多抽屉），桌面分组顶栏；
 *    触摸目标 ≥48dp、安全区、tab highlight 收敛。
 *
 * 战斗屏双盘常驻分屏轮：
 *  · route=battle 时撤掉主菜单外壳（rail / bar / 常规顶栏 / 更多抽屉），
 *    main 铺满 100dvh，只留悬浮关键按钮（返回 / 暂停 / 速度 / 主题）；
 *  · 左字盘：棋盘与手牌托盘同块连续舞台面板；右理盘：字理机制常驻分屏，
 *    桌面 ≥1024 贴右 clamp(340px,32vw,460px)、紧凑屏占下方 34dvh 可滚动；
 *  · 「收起控制台来全屏演示」的旧设计已删除，分屏不可取消；右栏承载五行环 /
 *    成语阵位 / 合字台 / 行笔与相位 / 墨韵 / 战术 / 战报 / 撤退；
 *  · 非战斗屏一切照旧，主题派生与游戏逻辑零改动。
 *
 * 自适应排版轮（按 Android 窗口大小类别 / androidx NavigationSuiteScaffoldDefaults）：
 *  · 断点 600 / 840 / 1200 / 1600，按视口宽度与高度判定，不做 isTablet 逻辑；
 *  · 宽度 Compact(<600dp) 或高度 Compact(<480dp) → 底部 Navigation Bar，
 *    其余 → 左侧 Navigation Rail（600–839 collapsed，≥840 expanded）；
 *  · 平板/展开宽度在左、手机集成在下方；app bar 只留品牌、当前目的地与动作，
 *    不再横向承载 14 个目的地；≥1200 给内容区补 supporting pane 辅助窗格；
 *  · modal expanded rail 带 scrim 取代原底部抽屉（M3E 中 drawer 已不再推荐）。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, SetStateAction, ReactNode } from 'react';
import { AmbientBackdrop } from '../drop-in/components/AmbientBackdrop';
import { DEFAULT_LAB_CONFIG, LabConfigState, resolveTheme } from '../drop-in/components/InteractiveLab';
import { FrameworkUniformSnapshot, RippleColorRGBA } from '../drop-in/aosp/RippleEngine';
import { hexToRgbaWave } from '../drop-in/aosp/dynamicColor';
import { AospRippleSurface } from '../drop-in/components/AospRippleSurface';
import { FileText, Sliders, Home, Inbox, Shield, MoreHorizontal, Shuffle, Sun, Moon, CloseSmall, Menu,
  User, Bolt, Play, Bookmark, Plus, Bell, ArrowLeft } from '../drop-in/icons';
import { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { useSyncExternalStore } from 'react';
import { subscribe, getSnapshot, notify, refreshBountiesIfNeeded } from '../game/state';
import { CHAPTERS, chapterOf, isBossLevel, levelTitle } from '../game/content';
import { loadGame } from '../game/storage';
import { checkAchievements } from '../game/battle/engine';
import { BattleMode } from '../game/battle/engine';
import { GameScreens } from './screens/GameScreens';
import { ExpansionScreen } from './screens/ExpansionScreens';
import { BattleScreen } from './screens/BattleScreen';
import { useDecorFonts, DecorApi, DECOR_MIXES } from './decorFonts';
import { readFxEnabled, FX_LS_KEY } from './battleFx';
import { MotionApi, useMotion, useRouteEnter, playScene, haptic } from './motion';
import { useRowSqueeze } from './rowSqueeze';

export type Route = 'start' | 'troops' | 'battle' | 'hq' | 'shop' | 'trial' | 'arena'
  | 'codex' | 'settings' | 'theme' | 'scrolls' | 'formation' | 'recruit' | 'bounties';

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
  /** 打开具体关卡选择器（顶栏 / 出征屏共用同一入口） */
  openLevelPicker: () => void;
}

/**
 * 导航口径（界面框架收敛轮）：
 *  · 侧栏 / 底栏严格 ≤5 项，PRIMARY_NAV 五项各用不同语义图标，不重复盾牌或星形；
 *  · 「取色」不再是导航目的地，收进设置屏；组件图鉴板块整块移除；
 *  · 进度 / 次级页面合并为父屏（总部）内的子标签页，同时保留在「更多」抽屉。
 */
const NAV: { id: Route; label: string; icon: ReactNode; group: 'main' | 'progress' | 'system' }[] = [
  { id: 'start', label: '出征', icon: <Home className="h-5 w-5" />, group: 'main' },
  { id: 'troops', label: '兵力库', icon: <User className="h-5 w-5" />, group: 'main' },
  { id: 'shop', label: '商店', icon: <Inbox className="h-5 w-5" />, group: 'main' },
  { id: 'codex', label: '图鉴', icon: <FileText className="h-5 w-5" />, group: 'main' },
  { id: 'hq', label: '总部', icon: <Shield className="h-5 w-5" />, group: 'progress' },
  { id: 'trial', label: '试炼', icon: <Bolt className="h-5 w-5" />, group: 'progress' },
  { id: 'arena', label: '竞技场', icon: <Play className="h-5 w-5" />, group: 'progress' },
  { id: 'scrolls', label: '字帖', icon: <Bookmark className="h-5 w-5" />, group: 'progress' },
  { id: 'formation', label: '阵型', icon: <Shuffle className="h-5 w-5" />, group: 'progress' },
  { id: 'recruit', label: '墨池', icon: <Plus className="h-5 w-5" />, group: 'progress' },
  { id: 'bounties', label: '悬赏', icon: <Bell className="h-5 w-5" />, group: 'progress' },
  { id: 'settings', label: '设置', icon: <Sliders className="h-5 w-5" />, group: 'system' },
];
/** 侧栏 / 底栏的唯一 5 项来源 */
const PRIMARY_NAV = NAV.filter(n => n.group === 'main' || n.id === 'hq');
/** 父屏（总部）内子标签页：进度 / 次级页面不再各占一个侧栏项 */
const PROGRESS_ROUTES: Route[] = ['hq', 'trial', 'arena', 'scrolls', 'formation', 'recruit', 'bounties'];
/** 顶栏标题查表：战斗 / 取色不是导航项 */
const ROUTE_LABEL: Partial<Record<Route, string>> = {
  battle: '战斗', theme: '取色',
};

/** 紧凑窗口底部导航：M3 Navigation Bar 3–5 个目的地，第 5 个为「更多」 */
const BAR_IDS: Route[] = ['start', 'troops', 'shop', 'codex'];
const GROUP_LABEL: Record<'main' | 'progress' | 'system', string> = {
  main: '主菜单', progress: '进度与总部', system: '系统',
};

/** 窗口大小类别断点（dp↔CSS px 近似，按视口判定，不按设备类型） */
export const BREAKPOINTS = { compact: 600, medium: 840, large: 1200, extraLarge: 1600, heightCompact: 480 } as const;
export type Breakpoint = 'Compact' | 'Medium' | 'Expanded' | 'Large' | 'Extra-large';
export type NavMode = 'barCompact' | 'barMedium' | 'railCollapsed' | 'railExpanded';

export function breakpointOf(w: number): Breakpoint {
  if (w < BREAKPOINTS.compact) return 'Compact';
  if (w < BREAKPOINTS.medium) return 'Medium';
  if (w < BREAKPOINTS.large) return 'Expanded';
  if (w < BREAKPOINTS.extraLarge) return 'Large';
  return 'Extra-large';
}

/**
 * 口径来自 androidx-main `NavigationSuiteScaffoldDefaults`：
 *   calculateFromAdaptiveInfo: width Compact || height Compact || isTabletop → NavigationBar；否则 NavigationRail
 *   navigationSuiteType:       width Compact → ShortNavigationBarCompact；height Compact/tabletop → ShortNavigationBarMedium；
 *                             否则 WideNavigationRailCollapsed（可展开为 expanded）
 * Web 无 isTabletop / 折叠姿态 API，故不猜测姿态，只实现两条官方硬条件（见留口）。
 */
export function computeNavMode(w: number, h: number): NavMode {
  if (w < BREAKPOINTS.compact) return 'barCompact';
  if (h < BREAKPOINTS.heightCompact) return 'barMedium';
  if (w < BREAKPOINTS.medium) return 'railCollapsed';
  return 'railExpanded';
}

export function useAdaptiveNav() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [size, setSize] = useState(read);
  useEffect(() => {
    const on = () => setSize(read());
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => { window.removeEventListener('resize', on); window.removeEventListener('orientationchange', on); };
  }, []);
  return { ...size, mode: computeNavMode(size.w, size.h), bp: breakpointOf(size.w) };
}

/** collapsed rail 只放 3–7 目的地：4 个主目的地 + 「更多」展开为 modal expanded rail */
const RAIL_IDS: Route[] = ['start', 'troops', 'shop', 'codex'];

interface RailProps {
  ctx: AppCtx;
  route: Route;
  mode: NavMode;
  expanded: boolean;
  onToggle: () => void;
  onMore: () => void;
}

/** 左侧 Navigation Rail：600–839 collapsed 96px，≥840 可 expanded 240px（官方 220–360）。 */
function AdaptiveRail({ ctx, route, mode, expanded, onToggle, onMore }: RailProps) {
  const { theme, rippleColor, go, decor } = ctx;
  // 官方：collapsed 与 expanded 可在任意设备互相过渡；用户手动覆盖断点默认值
  const isExpanded = mode === 'railExpanded' && expanded;
  const items = isExpanded ? PRIMARY_NAV : PRIMARY_NAV.filter(n => RAIL_IDS.includes(n.id));
  const groups = (['main', 'progress', 'system'] as const).filter(g => items.some(n => n.group === g));
  return <nav aria-label="侧边导航栏" data-nav="rail" data-rail={isExpanded ? 'expanded' : 'collapsed'}
    className={isExpanded
      ? 'fixed left-0 top-0 z-30 flex h-screen w-[240px] shrink-0 flex-col gap-1 overflow-y-auto border-r px-2 pb-4 pt-11'
      : 'fixed left-0 top-0 z-30 flex h-screen w-24 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r px-1.5 pb-4 pt-11'}
    style={{ backgroundColor: theme.surfaceContainer, borderColor: theme.outlineVariant }}>
    {/* rail 顶部：菜单/收起（官方 optional menu + 44dp 顶部空间） */}
    <button type="button" onClick={isExpanded ? onToggle : onMore} aria-label={isExpanded ? '收起侧边导航栏' : '展开侧边导航栏'}
      className="mb-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
      style={{ color: theme.onSurfaceVariant }}>
      <Menu className="h-5 w-5" />
    </button>
    {isExpanded && <div className="mb-2 px-3 text-lg font-bold"
      style={{ color: theme.primary, fontFamily: decor.font('brand') }}>文字大作战</div>}
    {groups.map((g, gi) => <div key={g} className={isExpanded ? 'flex w-full flex-col gap-1' : 'flex flex-col items-center gap-1'}>
      {isExpanded && gi > 0 && <span className="mx-3 my-2 h-px" style={{ backgroundColor: theme.outlineVariant }} />}
      {isExpanded && <div className="px-3 pb-1 text-xs font-semibold" style={{ color: theme.primary }}>{GROUP_LABEL[g]}</div>}
      {items.filter(n => n.group === g).map(n => {
        const active = route === n.id;
        return <AospRippleSurface key={n.id} className="rounded-full" color={rippleColor}>
          <button type="button" onClick={() => go(n.id)} data-rail-item={n.id}
            aria-current={active ? 'page' : undefined}
            className={isExpanded
              ? 'flex min-h-16 w-full items-center gap-3 rounded-full px-3 py-2.5 text-left'
              : 'flex min-h-16 w-20 flex-col items-center justify-center gap-1 rounded-full'}
            style={{ color: active ? theme.onSecondaryContainer : theme.onSurfaceVariant,
              backgroundColor: isExpanded && active ? theme.secondaryContainer : 'transparent' }}>
            <span data-active-indicator className={isExpanded
              ? 'flex h-8 min-w-8 items-center justify-center rounded-full px-2'
              : 'flex h-8 w-14 items-center justify-center rounded-full'}
              style={{ backgroundColor: !isExpanded && active ? theme.secondaryContainer : 'transparent',
                color: active ? theme.onSecondaryContainer : theme.onSurfaceVariant }}>
              {n.icon}
            </span>
            <span className={isExpanded ? 'text-sm font-medium' : 'text-xs font-medium'}
              style={{ color: isExpanded && active ? theme.onSecondaryContainer : active ? theme.secondary : theme.onSurfaceVariant }}>{n.label}</span>
          </button>
        </AospRippleSurface>;
      })}
    </div>)}
    {!isExpanded && <AospRippleSurface className="rounded-full" color={rippleColor}>
      <button type="button" onClick={onMore} aria-label="更多页面" aria-expanded={false}
        className="flex min-h-16 w-20 flex-col items-center justify-center gap-1 rounded-full"
        style={{ color: theme.onSurfaceVariant }}>
        <MoreHorizontal className="h-5 w-5" /><span className="text-xs font-medium">更多</span>
      </button>
    </AospRippleSurface>}
  </nav>;
}

const THEME_PREF_KEY = 'words-war-m3e-theme-v1';

function readThemePref(): { isDark: boolean; config: LabConfigState } {
  const baseConfig: LabConfigState = {
    ...DEFAULT_LAB_CONFIG,
    presetId: '__ambient',
    customAccentHex: '#00687A',
    customAccentLabel: '冰青（双色分区）',
  };
  try {
    const raw = localStorage.getItem(THEME_PREF_KEY);
    if (!raw) return { isDark: false, config: baseConfig };
    const parsed = JSON.parse(raw) as { isDark?: boolean; config?: Partial<LabConfigState> };
    return {
      isDark: Boolean(parsed.isDark),
      config: parsed.config ? { ...baseConfig, ...parsed.config } : baseConfig,
    };
  } catch {
    return { isDark: false, config: baseConfig };
  }
}

export default function App() {
  const [initialPref] = useState(readThemePref);
  const [isDark, setIsDark] = useState(initialPref.isDark);
  // 默认种子取应用图标底层「⑤ 左右双色分区」色板的 Primary 40（#00687A）：
  // 由它经 buildM3Theme(HCT, tonal_spot) 现场派生整套 M3 roles，与图标同源。
  const [config, setConfig] = useState<LabConfigState>(initialPref.config);
  const [telemetry, setTelemetry] = useState<FrameworkUniformSnapshot | null>(null);
  const [route, setRoute] = useState<Route>('start');
  const [routeArg, setRouteArg] = useState<unknown>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [levelPickerOpen, setLevelPickerOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [battleMode, setBattleMode] = useState<BattleMode>('campaign');
  const [battleLevel, setBattleLevel] = useState(1);
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  const decor = useDecorFonts();
  const motion = useMotion(snap.settings.reduceMotion);
  const stageRef = useRouteEnter(route, motion.active);
  const toastRef = useRef<HTMLButtonElement | null>(null);
  const toastTimersRef = useRef<{ out?: number; clear?: number }>({});
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const levelDialogRef = useRef<HTMLDivElement | null>(null);
  const prevDarkRef = useRef<boolean | null>(null);
  const nav = useAdaptiveNav();
  /** 成行等宽控件：按压走 MDC 整排联动挤压，不再让内容自己等比缩小 */
  const barSq = useRowSqueeze(5, { enabled: motion.active });
  /** expanded rail 用户手动收起/展开（官方：collapsed 与 expanded 可在任意设备过渡） */
  const [railWide, setRailWide] = useState(true);
  const [fxEnabled, setFxEnabledState] = useState<boolean>(readFxEnabled);
  const setFxEnabled = (v: boolean) => {
    setFxEnabledState(v);
    try { localStorage.setItem(FX_LS_KEY, v ? 'on' : 'off'); } catch { /* 忽略 */ }
  };

  useEffect(() => { loadGame(); refreshBountiesIfNeeded(); notify(); checkAchievements(); }, []);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_PREF_KEY, JSON.stringify({ isDark, config }));
    } catch { /* 忽略 */ }
  }, [isDark, config]);

  // 选关对话框：一次性入场动效 + Esc 关闭（与 drawer / dialog 同一套 WAAPI 口径）
  useEffect(() => {
    if (!levelPickerOpen) return;
    playScene(levelDialogRef.current, 'dialog-in', motion.active);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setLevelPickerOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [levelPickerOpen, motion.active]);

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

  const dismissToast = () => {
    if (toastTimersRef.current.out) window.clearTimeout(toastTimersRef.current.out);
    if (toastTimersRef.current.clear) window.clearTimeout(toastTimersRef.current.clear);
    setToastText(null);
  };
  const toast = (msg: string) => {
    if (toastTimersRef.current.out) window.clearTimeout(toastTimersRef.current.out);
    if (toastTimersRef.current.clear) window.clearTimeout(toastTimersRef.current.clear);
    setToastText(msg);
    haptic(motion);
    const dur = Math.min(5400, Math.max(2600, msg.length * 95));
    toastTimersRef.current.out = window.setTimeout(
      () => playScene(toastRef.current, 'toast-out', motion.active),
      dur - 180,
    );
    toastTimersRef.current.clear = window.setTimeout(
      () => setToastText(v => (v === msg ? null : v)),
      dur,
    );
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
    const railSheet = nav.mode === 'railCollapsed' || nav.mode === 'railExpanded';
    playScene(sheetRef.current, railSheet ? 'rail-out' : 'sheet-out', motion.active);
    playScene(scrimRef.current, 'scrim-out', motion.active);
    window.setTimeout(() => setMoreOpen(false), motion.active ? 200 : 0);
  };
  const openMore = () => {
    setMoreOpen(true);
    haptic(motion, 8);
    window.setTimeout(() => {
      const railSheet = nav.mode === 'railCollapsed' || nav.mode === 'railExpanded';
      playScene(sheetRef.current, railSheet ? 'rail-in' : 'sheet-in', motion.active);
      playScene(scrimRef.current, 'scrim-in', motion.active);
    }, 0);
  };

  const ctx: AppCtx = {
    theme, isDark, config, setConfig, go, toast, battleMode, setBattleMode,
    battleLevel, setBattleLevel, telemetry, setTelemetry, rippleColor, decor, fxEnabled, setFxEnabled, motion,
    openLevelPicker: () => setLevelPickerOpen(true),
  };

  const isRail = nav.mode === 'railCollapsed' || nav.mode === 'railExpanded';
  const isBar = !isRail;
  /** 战斗是一层独立体验：撤掉主菜单外壳，只留悬浮的关键按钮，内容铺满视口 */
  const isBattle = route === 'battle';
  /** 当前实际轨宽状态：≥840 默认 expanded，用户可收起为 collapsed */
  const railExpanded = nav.mode === 'railExpanded' && railWide;
  const horizontalBar = nav.mode === 'barMedium';
  const currentLabel = ROUTE_LABEL[route] ?? NAV.find(n => n.id === route)?.label ?? '出征';

  return (
    <div className={isBattle
      ? 'relative z-10 h-[100dvh] overflow-hidden font-sans transition-colors duration-300'
      : isRail
        ? 'relative z-10 flex min-h-screen font-sans transition-colors duration-300'
        : 'relative z-10 min-h-screen font-sans transition-colors duration-300'}
      style={{ color: theme.onSurface, WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation' }}
      data-nav-mode={nav.mode} data-breakpoint={nav.bp}
      data-immersive={isBattle ? 'battle' : undefined}>

      {isRail && !isBattle && <AdaptiveRail ctx={ctx} route={route} mode={nav.mode} expanded={railWide}
        onToggle={() => setRailWide(v => !v)} onMore={openMore} />}

      <div className={isRail && !isBattle ? 'flex min-w-0 flex-1 flex-col' : 'contents'}
        style={isRail && !isBattle ? { paddingLeft: railExpanded ? 240 : 96 } : undefined}>
        {/* 战斗态：沉浸式浮层。没有顶栏条、没有标题、没有导航，只留两枚关键按钮 */}
        {isBattle ? <header aria-label="战斗浮层控制"
          className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-start justify-between gap-2 p-3">
          <AospRippleSurface className="pointer-events-auto rounded-full" color={rippleColor}>
            <button type="button" onClick={() => go('start')} aria-label="返回出征" title="返回主菜单"
              className="flex h-12 w-12 items-center justify-center rounded-full border backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ backgroundColor: theme.surfaceContainer + 'e6', borderColor: theme.outlineVariant,
                color: theme.onSurfaceVariant, outlineColor: theme.primary }}>
              <ArrowLeft className="h-5 w-5" />
            </button>
          </AospRippleSurface>
          <AospRippleSurface className="pointer-events-auto rounded-full" color={rippleColor}>
            <button type="button" onClick={() => setIsDark(v => !v)}
              aria-label={isDark ? '切换到明亮主题' : '切换到暗色主题'}
              title={isDark ? '切换到明亮主题' : '切换到暗色主题'}
              className="flex h-12 w-12 items-center justify-center rounded-full border backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ backgroundColor: theme.surfaceContainer + 'e6', borderColor: theme.outlineVariant,
                color: theme.onSurfaceVariant, outlineColor: theme.primary }}>
              {isDark ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            </button>
          </AospRippleSurface>
        </header> : <header className="sticky top-0 z-40 border-b backdrop-blur-md"
          style={{ backgroundColor: theme.surfaceContainer + 'ee', borderColor: theme.outlineVariant }}>
          <div className="mx-auto flex w-full max-w-[1080px] items-center justify-between gap-3 px-4 py-2.5">
            {/* 移动端(<600px) 左侧只显示当前页面名或返回按钮；品牌只在侧栏顶部 / 首页出现一次 */}
            <div className="flex min-w-0 flex-1 items-center gap-1">
              {route !== 'start' && <AospRippleSurface className="shrink-0 rounded-full min-[600px]:hidden" color={rippleColor}>
                <button type="button" onClick={() => go('start')}
                  aria-label="返回出征"
                  className="flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-2"
                  style={{ color: theme.onSurfaceVariant, outlineColor: theme.primary }}>
                  <ArrowLeft className="h-5 w-5" />
                </button>
              </AospRippleSurface>}
              <span className="truncate text-base font-semibold" style={{ color: theme.onSurface,
                fontFamily: decor.font('display') }}>{currentLabel}</span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <AospRippleSurface className="hidden rounded-full min-[840px]:inline-flex" color={rippleColor}>
                <button type="button" onClick={() => setLevelPickerOpen(true)}
                  data-level-picker-trigger aria-label="选择关卡" aria-haspopup="dialog"
                  title="选择具体关卡"
                  className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-mono tabular-nums focus-visible:outline-2"
                  style={{ color: theme.onSurfaceVariant, fontFamily: decor.font('numeric'),
                    borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainerLow, outlineColor: theme.primary }}>
                  {`第 ${battleLevel} 关`}
                  <span aria-hidden="true" style={{ color: theme.primary }}>▾</span>
                </button>
              </AospRippleSurface>
              {/* 单个 IconButton：图标随当前主题切换，aria-label 明说即将切到哪一档 */}
              <AospRippleSurface className="rounded-full" color={rippleColor}>
                <button type="button" onClick={() => setIsDark(v => !v)}
                  aria-label={isDark ? '切换到明亮主题' : '切换到暗色主题'}
                  title={isDark ? '切换到明亮主题' : '切换到暗色主题'}
                  className="flex h-12 w-12 items-center justify-center rounded-full focus-visible:outline-2"
                  style={{ color: theme.onSurfaceVariant, outlineColor: theme.primary }}>
                  {isDark ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                </button>
              </AospRippleSurface>
            </div>
          </div>
        </header>}

        <main className={isBattle
          ? 'fixed inset-0 z-10 h-[100dvh] w-screen max-w-none overflow-hidden p-0'
          : [
            'mx-auto w-full px-4 pt-5 sm:px-5 min-[840px]:px-6 min-[840px]:pt-6',
            'max-w-[1080px]',
            isBar ? 'pb-28' : 'pb-10',
          ].join(' ')}>
          {/* 进度 / 次级页面合并为父屏内的子标签页，不再各占侧栏一项 */}
          {PROGRESS_ROUTES.includes(route) && <div role="tablist" aria-label="进度与总部子页面"
            className="mb-5 flex flex-wrap gap-2">
            {PROGRESS_ROUTES.map(id => {
              const n = NAV.find(v => v.id === id)!;
              const active = route === id;
              return <AospRippleSurface key={id} className="rounded-full" color={rippleColor}>
                <button type="button" role="tab" aria-selected={active} onClick={() => go(id)}
                  className="flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-medium"
                  style={{ backgroundColor: active ? theme.secondaryContainer : theme.surfaceContainer,
                    color: active ? theme.onSecondaryContainer : theme.onSurfaceVariant }}>
                  {n.icon}{n.label}
                </button>
              </AospRippleSurface>;
            })}
          </div>}
          <div className="min-w-0">
            <div ref={stageRef} data-route-stage={route}>
              {route === 'battle'
                ? <BattleScreen ctx={ctx} />
                : ['scrolls', 'formation', 'recruit', 'bounties'].includes(route)
                  ? <ExpansionScreen ctx={ctx} route={route} />
                  : <GameScreens ctx={ctx} route={route} arg={routeArg} />}
            </div>
          </div>
        </main>

        {/* 实验田 AmbientBackdrop 常驻：背景 portal 全站有效，section 仅在「取色」页可见 */}
        <div className={route === 'theme' ? '' : 'hidden'}>
          <AmbientBackdrop config={config} onConfigChange={setConfig} theme={theme} />
        </div>

      </div>

      {/* Compact 宽度 / Compact 高度 → 底部 Navigation Bar：4 主目的地 + 更多 */}
      {isBar && !isBattle && <nav aria-label="底部导航" data-nav="bar" data-bar={nav.mode}
        className="fixed inset-x-0 bottom-0 z-40 border-t"
        style={{ backgroundColor: theme.surfaceContainer, borderColor: theme.outlineVariant,
          paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div ref={barSq.rowRef} data-squeeze-row="bar" className="mx-auto flex max-w-7xl items-stretch">
          {BAR_IDS.map((id, i) => {
            const n = NAV.find(v => v.id === id)!;
            const active = route === id;
            return <AospRippleSurface key={id} className="min-w-0" color={rippleColor}
              style={{ width: `calc(20% + ${barSq.deltas[i].toFixed(2)}px)` }}>
              <button type="button" onClick={() => go(id)} aria-current={active ? 'page' : undefined}
                onPointerDown={() => barSq.down(i)} onPointerUp={() => barSq.up(i)}
                onPointerCancel={() => barSq.up(i)} onPointerLeave={() => barSq.up(i)}
                className={horizontalBar
                  ? 'flex min-h-16 w-full flex-row items-center justify-center gap-2 px-1'
                  : 'flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1'}>
                <span data-active-indicator className={horizontalBar
                  ? 'flex h-8 min-w-14 items-center justify-center rounded-full px-2'
                  : 'flex h-8 w-16 items-center justify-center rounded-full'}
                  style={{ backgroundColor: active ? theme.secondaryContainer : 'transparent',
                    color: active ? theme.onSecondaryContainer : theme.onSurfaceVariant }}>
                  {n.icon}
                </span>
                <span className="text-xs font-medium"
                  style={{ color: active ? theme.secondary : theme.onSurfaceVariant }}>{n.label}</span>
              </button>
            </AospRippleSurface>;
          })}
          <AospRippleSurface className="min-w-0" color={rippleColor}
            style={{ width: `calc(20% + ${barSq.deltas[4].toFixed(2)}px)` }}>
            <button type="button" onClick={openMore}
              aria-label="更多页面" aria-expanded={moreOpen}
              onPointerDown={() => barSq.down(4)} onPointerUp={() => barSq.up(4)}
              onPointerCancel={() => barSq.up(4)} onPointerLeave={() => barSq.up(4)}
              className={horizontalBar
                ? 'flex min-h-16 w-full flex-row items-center justify-center gap-2 px-1'
                : 'flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1'}>
              <span className="flex h-8 min-w-14 items-center justify-center rounded-full px-2"
                style={{ color: theme.onSurfaceVariant }}><Menu className="h-4 w-4" /></span>
              <span className="text-xs font-medium" style={{ color: theme.onSurfaceVariant }}>更多</span>
            </button>
          </AospRippleSurface>
        </div>
      </nav>}

      {/* 更多：bar 模式底部 sheet；rail 模式 modal expanded rail（M3E 取代 navigation drawer） */}
      {moreOpen && !isBattle && <div ref={scrimRef} data-drawer="scrim"
        className={`fixed inset-0 z-50 flex ${isRail ? 'items-stretch justify-start' : 'items-end'}`}
        style={{ backgroundColor: 'rgba(0,0,0,0.32)' }} onClick={closeMore}>
        <div ref={sheetRef} data-drawer="sheet" data-drawer-kind={isRail ? 'rail' : 'sheet'}
          className={isRail
            ? 'h-full w-[280px] overflow-y-auto rounded-r-3xl p-5'
            : 'max-h-[80vh] w-full overflow-y-auto rounded-t-3xl p-5'}
          style={{ backgroundColor: theme.surfaceContainerLow,
            paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}
          onClick={e => e.stopPropagation()}>
          <div className="mb-4 flex items-center justify-between">
            <span className="text-lg font-bold"
              style={{ color: theme.onSurface, fontFamily: decor.font('display') }}>全部页面</span>
            <button type="button" onClick={closeMore}
              aria-label="关闭更多页面" className="flex h-12 w-12 items-center justify-center rounded-full"
              style={{ color: theme.onSurfaceVariant }}><CloseSmall /></button>
          </div>
          {(['main', 'progress', 'system'] as const).map(g => <div key={g} className="mb-4">
            <div className="mb-2 px-1 text-sm font-semibold" style={{ color: theme.primary }}>{GROUP_LABEL[g]}</div>
            <div className={isRail ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2 sm:grid-cols-3'}>
              {NAV.filter(n => n.group === g).map(n => {
                const active = route === n.id;
                return <AospRippleSurface key={n.id} className="rounded-2xl" color={rippleColor}>
                  <button type="button" onClick={() => go(n.id)}
                    aria-current={active ? 'page' : undefined}
                    className="flex min-h-14 w-full items-center gap-2 rounded-2xl px-3 text-sm font-medium"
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

      {/* 具体关卡选择器：顶栏入口（≥840）与出征屏入口共用，按章节列出已解锁关卡 */}
      {levelPickerOpen && !isBattle && (() => {
        const maxLv = Math.max(1, snap.maxUnlockedLevel);
        const levels = Array.from({ length: Math.min(maxLv, 60) }, (_, i) => i + 1);
        const grouped = CHAPTERS.map(c => ({ chapter: c, items: levels.filter(n => n >= c.from && n <= c.to) }))
          .filter(g => g.items.length > 0);
        return <div data-level-dialog role="dialog" aria-modal="true" aria-label="选择关卡"
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0,0,0,0.32)' }}
          onClick={() => setLevelPickerOpen(false)}>
          <div ref={levelDialogRef}
            className="max-h-[82dvh] w-full max-w-[540px] overflow-y-auto rounded-3xl border p-5"
            style={{ backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant }}
            onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-lg font-bold" style={{ fontFamily: decor.font('display') }}>选择关卡</div>
                <div className="mt-0.5 text-xs" style={{ color: theme.onSurfaceVariant }}>
                  已解锁至第 {maxLv} 关
                </div>
              </div>
              <button type="button" onClick={() => setLevelPickerOpen(false)}
                aria-label="关闭选关" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
                style={{ color: theme.onSurfaceVariant }}><CloseSmall /></button>
            </div>
            {grouped.map(({ chapter, items }) => <div key={chapter.id} className="mb-4">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold" style={{ color: theme.primary }}>{chapter.title}</span>
                <span className="rounded-full border px-2 py-0.5 text-[10px] font-mono tabular-nums"
                  style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>
                  {chapter.from}–{chapter.to === 9999 ? '∞' : chapter.to} 关
                </span>
                <span className="text-[11px]" style={{ color: theme.onSurfaceVariant }}>{chapter.subtitle}</span>
              </div>
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
                {items.map(n => {
                  const current = n === battleLevel;
                  const boss = isBossLevel(n);
                  return <AospRippleSurface key={n} className="rounded-2xl" color={rippleColor}>
                    <button type="button" data-level-option={n}
                      aria-label={levelTitle(n)} aria-current={current ? 'true' : undefined}
                      onClick={() => {
                        setBattleMode('campaign'); setBattleLevel(n);
                        setLevelPickerOpen(false); go('battle');
                      }}
                      className="flex h-11 w-full items-center justify-center rounded-2xl border text-sm font-bold"
                      style={{ fontFamily: decor.font('numeric'),
                        backgroundColor: current ? theme.primaryContainer
                          : boss ? theme.tertiaryContainer : theme.surfaceContainer,
                        color: current ? theme.onPrimaryContainer
                          : boss ? theme.onTertiaryContainer : theme.onSurface,
                        borderColor: current ? theme.primary : theme.outlineVariant }}>
                      {n}{boss && <span className="ml-0.5 text-[9px]" aria-hidden="true">◆</span>}
                    </button>
                  </AospRippleSurface>;
                })}
              </div>
            </div>)}
            {maxLv > 60 && <div className="mb-2 text-xs" style={{ color: theme.onSurfaceVariant }}>
              仅列出前 60 关，更高关卡请从出征页逐关推进。
            </div>}
            <div className="flex justify-end">
              <button type="button" onClick={() => setLevelPickerOpen(false)}
                className="rounded-full px-4 py-2 text-sm font-semibold"
                style={{ backgroundColor: theme.secondaryContainer, color: theme.onSecondaryContainer }}>取消</button>
            </div>
          </div>
        </div>;
      })()}

      {/* 仅用 Tailwind + theme tokens 的轻量提示 */}
      {toastText && (() => {
        // 涉及花钱 / 补货的反馈更显眼：字号、字重、内边距加一档，数字等宽对齐
        const moneyTone = /购得|金币|金不足|刷新|货架|钻石|碎片/.test(toastText);
        const longToast = toastText.length > 26;
        return <button ref={toastRef} type="button" role="status" aria-live="polite"
          onClick={dismissToast} title="点击收起"
          data-toast-stage={toastText} data-toast-tone={moneyTone ? 'money' : undefined}
          className={`fixed left-1/2 z-50 max-w-[min(92vw,520px)] -translate-x-1/2 cursor-pointer text-center text-sm font-medium leading-snug shadow-lg focus-visible:outline-2 ${longToast ? 'rounded-2xl px-4 py-3' : 'rounded-full px-5 py-2.5'} ${isBar && !isBattle ? 'bottom-24' : 'bottom-6'}`}
          style={{ backgroundColor: theme.inverseSurface, color: theme.inverseOnSurface,
            fontSize: moneyTone ? 15 : undefined, fontWeight: moneyTone ? 700 : undefined,
            fontVariantNumeric: 'tabular-nums', outlineColor: theme.primary,
            padding: moneyTone ? '12px 24px' : undefined }}>
          {toastText}
        </button>;
      })()}
    </div>
  );
}
