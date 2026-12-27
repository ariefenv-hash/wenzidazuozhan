/**
 * 界面动效层 —— 宿主层 Web Animations API 封装
 *
 * 口径（延续全站纪律）：
 *  · **不写 CSS 规则 / 不写 keyframes / 不新增 rAF 循环**：用浏览器原生
 *    `Element.animate()`（WAAPI）跑一次性入场 / 反馈动画，`finished` 后自动回收，
 *    等效「内联动画」而非自定义样式表；颜色仍全部来自 M3ThemeTokens。
 *  · **减少动效即全关**：`enabled` 由 `reduceMotion` 与用户偏好共同决定，
 *    false 时所有 helper 直接返回，不做任何形变。
 *  · **可达性**：动画只改 opacity / transform，不改布局、不拦指针、不抢焦点；
 *    触感反馈（navigator.vibrate）单独开关、失败静默。
 *  · 动画计数写 `data-motion-count` 属性，便于真浏览器验证，不影响视觉。
 */
import { useEffect, useRef, useState } from 'react';

export const MOTION_LS_KEY = 'words-war-ui-motion-v1';
export const HAPTIC_LS_KEY = 'words-war-haptic-v1';

export interface MotionApi {
  /** 界面动效总开关（与减少动效联动） */
  enabled: boolean;
  setEnabled: (v: boolean) => void;
  /** 触感反馈（仅在浏览器支持且用户开启时生效） */
  hapticOn: boolean;
  setHapticOn: (v: boolean) => void;
  /** 实际是否播放：用户开关 && !reduceMotion */
  active: boolean;
  tick: number;
}

export function readMotionEnabled(): boolean {
  try { return localStorage.getItem(MOTION_LS_KEY) !== 'off'; } catch { return true; }
}
export function readHapticOn(): boolean {
  try { return localStorage.getItem(HAPTIC_LS_KEY) === 'on'; } catch { return false; }
}

export function useMotion(reduceMotion: boolean): MotionApi {
  const [enabled, setEnabledState] = useState<boolean>(readMotionEnabled);
  const [hapticOn, setHapticState] = useState<boolean>(readHapticOn);
  const [tick, setTick] = useState(0);
  const setEnabled = (v: boolean) => {
    setEnabledState(v);
    try { localStorage.setItem(MOTION_LS_KEY, v ? 'on' : 'off'); } catch { /* 忽略 */ }
  };
  const setHapticOn = (v: boolean) => {
    setHapticState(v);
    try { localStorage.setItem(HAPTIC_LS_KEY, v ? 'on' : 'off'); } catch { /* 忽略 */ }
  };
  return { enabled, setEnabled, hapticOn, setHapticOn, active: enabled && !reduceMotion, tick };
}

/** 给元素累计一次动画计数（真浏览器验证锚点） */
function mark(el: Element | null) {
  if (!el) return;
  const n = Number(el.getAttribute('data-motion-count') ?? 0) + 1;
  el.setAttribute('data-motion-count', String(n));
}

export type MotionScene =
  | 'route' | 'sheet-in' | 'sheet-out' | 'rail-in' | 'rail-out' | 'scrim-in' | 'scrim-out'
  | 'toast-in' | 'toast-out' | 'dialog-in'
  | 'press' | 'success' | 'error' | 'shake' | 'board-kick';

const EASE = 'cubic-bezier(0.2, 0, 0, 1)';

/** 一次性 WAAPI 动画；enabled=false 立即返回 null */
export function playScene(el: Element | null, scene: MotionScene, enabled: boolean): Animation | null {
  if (!el || !enabled || typeof el.animate !== 'function') return null;
  mark(el);
  const frames: Keyframe[] = (() => {
    switch (scene) {
      case 'route': return [
        { opacity: 0, transform: 'translateY(12px) scale(0.994)' },
        { opacity: 1, transform: 'none' },
      ];
      case 'sheet-in': return [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }];
      case 'sheet-out': return [{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }];
      case 'rail-in': return [{ transform: 'translateX(-100%)' }, { transform: 'translateX(0)' }];
      case 'rail-out': return [{ transform: 'translateX(0)' }, { transform: 'translateX(-100%)' }];
      case 'scrim-in': return [{ opacity: 0 }, { opacity: 1 }];
      case 'scrim-out': return [{ opacity: 1 }, { opacity: 0 }];
      // 水平居中由 Tailwind v4 的独立 `translate` 属性（-translate-x-1/2）承担。
      // 旧版在 WAAPI transform 里又写了一次 translate(-50%, …)，动画期间与独立属性
      // 叠加成 -100%，fill:none 结束瞬间弹回 -50% —— 即「先向左看一下再回来」。
      // 这里只动 Y 与 scale，X 分量全程不进入 transform。
      case 'toast-in': return [
        { opacity: 0, transform: 'translateY(14px) scale(0.94)' },
        { opacity: 1, transform: 'none' },
      ];
      case 'toast-out': return [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: 'translateY(8px) scale(0.96)' },
      ];
      case 'dialog-in': return [
        { opacity: 0, transform: 'translateY(18px) scale(0.96)' },
        { opacity: 1, transform: 'none' },
      ];
      // 按压反馈是横向压缩形变，不是内容整体等比缩小。
      // 旧版 scale(0.93) 同时收缩 X/Y，与按原尺寸铺开的涟漪画布不同坐标系，
      // 会表现为「涟漪超出按钮边际」或「扩散不完全」。
      case 'press': return [
        { transform: 'none' }, { transform: 'scaleX(0.94)' }, { transform: 'none' },
      ];
      case 'success': return [
        { transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' },
      ];
      case 'error': case 'shake': return [
        { transform: 'translateX(0)' }, { transform: 'translateX(-5px)' },
        { transform: 'translateX(4px)' }, { transform: 'translateX(-3px)' },
        { transform: 'translateX(0)' },
      ];
      case 'board-kick': return [
        { transform: 'translate(0,0)' }, { transform: 'translate(1.5px,-1.5px)' },
        { transform: 'translate(-1px,1px)' }, { transform: 'translate(0,0)' },
      ];
      default: return [];
    }
  })();
  if (!frames.length) return null;
  const dur: Record<MotionScene, number> = {
    route: 280, 'sheet-in': 320, 'sheet-out': 220, 'rail-in': 320, 'rail-out': 220,
    'scrim-in': 220, 'scrim-out': 180,
    'toast-in': 240, 'toast-out': 180, 'dialog-in': 320, press: 140,
    success: 260, error: 220, shake: 240, 'board-kick': 160,
  };
  try {
    return el.animate(frames, { duration: dur[scene], easing: EASE, fill: 'none' });
  } catch { return null; }
}

/** 触感反馈：不支持 / 未开启 / 减少动效时静默 */
export function haptic(api: MotionApi, pattern: number | number[] = 12) {
  if (!api.hapticOn || !api.active) return;
  try {
    const nav = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
    nav.vibrate?.(pattern);
  } catch { /* 忽略 */ }
}

/**
 * 路由切换入场：route 变化时对容器跑一次 'route' 场景。
 * 不新增 rAF，动画由 WAAPI 自行推进。
 */
export function useRouteEnter(route: string, active: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    playScene(ref.current, 'route', active);
  }, [route, active]);
  return ref;
}
