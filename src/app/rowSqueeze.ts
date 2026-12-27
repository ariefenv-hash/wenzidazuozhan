/**
 * 整排联动压缩形变（MDC MaterialButtonGroup / AOSP Bounceable 语义）。
 *
 * 口径与实验田 `drop-in/components/RowSqueezeGallery.tsx` 完全一致：
 *  · 按下项横向扩张，扩张量实时从左右相邻项扣除，**整排总宽守恒**；
 *  · 首尾项只向内侧半幅扩张（避免边缘被过度挤压）；
 *  · 幅度取自 `m3_button_group_child_size_change.xml` 的 widthChange="15%"；
 *  · 弹簧为 `M3_SPRING_EXPRESSIVE_FAST`（k=800, ζ=0.6），由 stepSpring 逐步推进。
 *
 * 这是「整排压缩形变」，与「内容本身等比缩小」（active:scale-*）是两回事：
 * 后者改变的是单个元素的坐标系，涟漪画布仍按原尺寸铺，于是出现
 * 「涟漪扩散不完全 / 超出的边际」。本 hook 只改行的宽度分配，元素自身
 * 不做 transform，涟漪与内容始终同坐标系。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { M3_SPRING_EXPRESSIVE_FAST, SpringState, stepSpring } from '../drop-in/aosp/spring';

const WIDTH_CHANGE = 0.15; // MDC m3_button_group_child_size_change.xml
const EDGE_LIMIT = 0.25;   // 首尾项单侧扩张不超过基准宽的 1/4

export interface RowSqueezeOptions {
  /** 单项基准宽度（CSS px）。不传则由 resize 观测的行宽与项数推算 */
  baseWidth?: number;
  /** 动效总开关（对应「减少动效」/ 界面动效开关） */
  enabled?: boolean;
}

export interface RowSqueezeApi {
  /** 每项相对基准宽的净增量（px），正值扩张、负值被挤压；总和恒为 0 */
  deltas: number[];
  down: (index: number) => void;
  up: (index: number) => void;
  /** 绑定到行容器，用于自动推算基准宽 */
  rowRef: React.RefObject<HTMLDivElement | null>;
}

/** 与 RowSqueezeGallery.computeGroupDeltas 同式：扩张量按邻居分担，总和守恒 */
function distribute(increases: number[]): number[] {
  const decreases = increases.map(() => 0);
  for (let i = 0; i < increases.length; i++) {
    const inc = increases[i];
    if (Math.abs(inc) < 0.01) continue;
    const hasPrev = i > 0, hasNext = i < increases.length - 1;
    if (!hasPrev && hasNext) decreases[i + 1] += inc;
    else if (hasPrev && !hasNext) decreases[i - 1] += inc;
    else if (hasPrev && hasNext) {
      decreases[i - 1] += inc * 0.5;
      decreases[i + 1] += inc * 0.5;
    }
  }
  return increases.map((inc, i) => inc - decreases[i]);
}

export function useRowSqueeze(count: number, opts: RowSqueezeOptions = {}): RowSqueezeApi {
  const { baseWidth, enabled = true } = opts;
  const rowRef = useRef<HTMLDivElement | null>(null);
  const springsRef = useRef<SpringState[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef(0);
  const enabledRef = useRef(enabled);
  const measuredRef = useRef(0);
  const [deltas, setDeltas] = useState<number[]>(() => new Array(count).fill(0));

  // count 变化时重建弹簧，保留仍可按下的旧值
  if (springsRef.current.length !== count) {
    springsRef.current = Array.from({ length: count }, (_, i) =>
      springsRef.current[i] ?? { value: 0, velocity: 0, target: 0 });
  }
  enabledRef.current = enabled;
  useEffect(() => {
    if (deltas.length !== count) setDeltas(new Array(count).fill(0));
  }, [count, deltas.length]);

  const amplitude = useCallback((i: number) => {
    const rowW = rowRef.current?.getBoundingClientRect().width ?? 0;
    const measured = baseWidth ?? (rowW ? rowW / Math.max(1, count) : measuredRef.current);
    if (rowW) measuredRef.current = rowW / Math.max(1, count);
    const bw = measured || 64;
    const raw = bw * WIDTH_CHANGE;
    const edge = Math.min(raw * 0.5, bw * EDGE_LIMIT);
    const isEdge = i === 0 || i === count - 1;
    return isEdge ? edge : edge * 2;
  }, [baseWidth, count]);

  const loop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - lastRef.current) / 1000, 0.032);
      lastRef.current = now;
      let active = false;
      for (const s of springsRef.current) if (stepSpring(s, dt, M3_SPRING_EXPRESSIVE_FAST)) active = true;
      setDeltas(distribute(springsRef.current.map(s => s.value)));
      rafRef.current = active ? requestAnimationFrame(tick) : null;
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const settle = useCallback((fn: () => void) => {
    if (!enabledRef.current) {
      // 减少动效 / 界面动效关闭：反馈收敛为无形变，也不启动 rAF。
      // 注意不能「瞬时跳到形变终态」——那仍是一次内容尺寸突变。
      for (const s of springsRef.current) { s.target = 0; s.value = 0; s.velocity = 0; }
      if (rafRef.current !== null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
      setDeltas(new Array(springsRef.current.length).fill(0));
      return;
    }
    fn(); loop();
  }, [loop]);

  const down = useCallback((i: number) => settle(() => {
    const amp = amplitude(i);
    springsRef.current.forEach((s, k) => { s.target = k === i ? amp : 0; });
  }), [amplitude, settle]);

  const up = useCallback((i: number) => settle(() => {
    const s = springsRef.current[i];
    if (s) s.target = 0;
  }), [settle]);

  useEffect(() => () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); }, []);

  return { deltas, down, up, rowRef };
}
