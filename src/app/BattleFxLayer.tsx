/**
 * 战斗特效渲染层：把 battleFx.ts 抽出的真实攻击事件画成箭矢 / 弹丸 / 斩击 / 飘字。
 *
 * 全部是内联 style（transform / opacity / boxShadow），零 CSS 规则、零 keyframes、
 * 零 Canvas、零新增 rAF；特效层 pointer-events-none，不拦棋盘拖拽。
 * 颜色只取 M3ThemeTokens，明暗与配色方案自动跟随。
 */
import React from 'react';
import { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { Fx, fxProgress, isFlying } from './battleFx';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

interface Props {
  effects: Fx[];
  now: number;
  theme: M3ThemeTokens;
  numericFont?: string;
  sealFont?: string;
}

export const BattleFxLayer: React.FC<Props> = ({ effects, now, theme, numericFont, sealFont }) => {
  if (!effects.length) return null;
  const colorOf = (f: Fx) => f.crit ? theme.tertiary
    : f.team === 'player' ? theme.primary : theme.secondary;

  // 箭道轨迹：SVG 100×100 归一化坐标系 + non-scaling-stroke，
  // 一行 <line> 就是「箭划过」的可见轨迹，不需要额外 rAF 或 CSS 规则
  const lines = effects.filter(f => isFlying(f.kind)).map(f => {
    const p = fxProgress(f, now);
    if (p < 0) return null;
    const t = easeOut(p);
    const x = lerp(f.x0, f.x1, t), y = lerp(f.y0, f.y1, t);
    const c = colorOf(f);
    return <line key={f.id} data-fx-line={f.id}
      x1={f.x0 * 100} y1={f.y0 * 100} x2={x * 100} y2={y * 100}
      stroke={c} strokeWidth={f.kind === 'shell' ? 3 : 2} strokeLinecap="round"
      vectorEffect="non-scaling-stroke" opacity={(1 - p * 0.55) * 0.6} />;
  });

  return <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
    <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 100 100"
      preserveAspectRatio="none" style={{ pointerEvents: 'none', overflow: 'visible' }}>{lines}</svg>
    {effects.map(f => {
      const p = fxProgress(f, now);
      if (p < 0) return null;
      const c = colorOf(f);
      const base: React.CSSProperties = { position: 'absolute', pointerEvents: 'none' };

      // ── 飞行类：箭 / 法术弹 / 枪弹 / 炮弹 / 突刺 / 柔光 ──
      if (isFlying(f.kind)) {
        const t = easeOut(p);
        const x = lerp(f.x0, f.x1, t), y = lerp(f.y0, f.y1, t);
        // 棋盘 3:4，把归一化 dy 换算成实际像素比例再求角度
        const deg = Math.atan2((f.y1 - f.y0) * (4 / 3), f.x1 - f.x0) * 180 / Math.PI;
        // 出膛闪光：发箭/发弹的起点反馈，p 前 30% 内在发射点扩散一圈
        const muzzle = p < 0.3 ? <span key="muzzle" style={{ ...base,
          left: `${f.x0 * 100}%`, top: `${f.y0 * 100}%`,
          width: 18, height: 18, borderRadius: '50%', border: `2px solid ${c}`,
          opacity: (1 - p / 0.3) * 0.85,
          transform: `translate(-50%,-50%) scale(${0.4 + p / 0.3 * 1.1})` }} /> : null;
        const trail = (back: number, alpha: number, size: number) => {
          const tp = Math.max(0, t - back);
          return <span key={`t${back}`} data-fx={f.kind} data-fx-id={f.id} style={{ ...base,
            left: `${lerp(f.x0, f.x1, easeOut(tp)) * 100}%`, top: `${lerp(f.y0, f.y1, easeOut(tp)) * 100}%`,
            width: size, height: size, borderRadius: '50%', backgroundColor: c,
            opacity: alpha * (1 - p * 0.25), transform: 'translate(-50%,-50%)' }} />;
        };
        const impact = p > 0.78 ? <span data-fx={f.kind} data-fx-id={f.id} style={{ ...base,
          left: `${f.x1 * 100}%`, top: `${f.y1 * 100}%`,
          width: f.kind === 'shell' ? 52 : 28, height: f.kind === 'shell' ? 52 : 28,
          borderRadius: '50%', border: `3px solid ${c}`, boxShadow: `0 0 10px ${c}`,
          opacity: (1 - (p - 0.78) / 0.22) * 0.95,
          transform: `translate(-50%,-50%) scale(${0.4 + (p - 0.78) / 0.22 * 1.3})` }} /> : null;
        const rot = `translate(-50%,-50%) rotate(${deg}deg)`;

        if (f.kind === 'arrow') return <React.Fragment key={f.id}>
          {muzzle}{trail(0.09, 0.58, 5)}{trail(0.18, 0.3, 4)}
          <span data-fx={f.kind} data-fx-id={f.id} style={{ ...base, left: `${x * 100}%`, top: `${y * 100}%`,
            width: 32, height: 2.5, backgroundColor: c, boxShadow: `0 0 10px ${c}`,
            opacity: 1 - p * 0.1, transform: rot }}>
            <span style={{ position: 'absolute', right: -2, top: -4.5,
              borderLeft: `9px solid ${c}`, borderTop: '5.5px solid transparent',
              borderBottom: '5.5px solid transparent' }} />
          </span>{impact}
        </React.Fragment>;
        if (f.kind === 'thrust') return <React.Fragment key={f.id}>
          {muzzle}{trail(0.12, 0.4, 3)}
          <span data-fx={f.kind} data-fx-id={f.id} style={{ ...base, left: `${x * 100}%`, top: `${y * 100}%`,
            width: 16, height: 3, borderRadius: 2, backgroundColor: c,
            opacity: 1 - p * 0.3, transform: rot }} />{impact}
        </React.Fragment>;
        const size = f.kind === 'shell' ? 13 : f.kind === 'bullet' ? 6 : f.kind === 'aura' ? 12 : 10;
        const glow = f.kind === 'shell' ? 20 : f.kind === 'aura' ? 14 : 12;
        return <React.Fragment key={f.id}>
          {muzzle}{trail(0.08, 0.5, size * 0.7)}{trail(0.16, 0.18, size * 0.4)}
          <span data-fx={f.kind} data-fx-id={f.id} style={{ ...base, left: `${x * 100}%`, top: `${y * 100}%`,
            width: size, height: size, borderRadius: '50%',
            backgroundColor: f.kind === 'aura' ? 'transparent' : c,
            border: f.kind === 'aura' ? `2px solid ${c}` : undefined,
            boxShadow: `0 0 ${glow}px ${c}`, opacity: 1 - p * 0.12,
            transform: 'translate(-50%,-50%)' }} />{impact}
        </React.Fragment>;
      }

      // ── 近战斩击：目标点一道斜光 ──
      if (f.kind === 'slash') return <span key={f.id} data-fx={f.kind} data-fx-id={f.id} style={{ ...base,
        left: `${f.x1 * 100}%`, top: `${f.y1 * 100}%`,
        width: 30, height: 3, borderRadius: 2, backgroundColor: c,
        boxShadow: `0 0 8px ${c}`, opacity: 1 - p,
        transform: `translate(-50%,-50%) rotate(-45deg) scale(${0.7 + p * 0.9})` }} />;

      // ── 伤害飘字（数值来自同帧真实战报） ──
      if (f.kind === 'dmg') return <span key={f.id} data-fx={f.kind} data-fx-id={f.id} style={{ ...base,
        left: `${f.x1 * 100}%`, top: `${f.y1 * 100}%`,
        color: f.crit ? theme.tertiary : f.team === 'player' ? theme.primary : theme.secondary,
        fontSize: f.size ?? 14, fontWeight: 800, fontFamily: numericFont,
        textShadow: `0 0 5px ${theme.surfaceContainerLowest}, 0 1px 2px ${theme.surfaceContainerHighest}`,
        opacity: 1 - p * p, whiteSpace: 'nowrap',
        transform: `translate(-50%,-50%) translateY(${-p * 30}px) scale(${f.crit ? 1.15 - p * 0.15 : 1})` }}>
        {f.text}{f.crit ? '!' : ''}
      </span>;

      // ── 技能 / 暴击短标签（用装饰字体） ──
      if (f.kind === 'label') return <span key={f.id} data-fx={f.kind} data-fx-id={f.id} style={{ ...base,
        left: `${f.x1 * 100}%`, top: `${f.y1 * 100}%`,
        color: f.crit ? theme.tertiary : theme.onSurfaceVariant,
        fontSize: f.size ?? 11, fontWeight: 700, fontFamily: sealFont,
        opacity: (1 - p) * 0.9, whiteSpace: 'nowrap',
        transform: `translate(-50%,-50%) translateY(${-p * 18}px)` }}>{f.text}</span>;

      // ── 落字 / 战术光环 ──
      if (f.kind === 'deploy' || f.kind === 'tactic') {
        const big = f.kind === 'tactic' ? 90 : 46;
        return <span key={f.id} data-fx={f.kind} data-fx-id={f.id} style={{ ...base,
          left: `${f.x1 * 100}%`, top: `${f.y1 * 100}%`,
          width: big, height: big, borderRadius: '50%',
          border: `${f.kind === 'tactic' ? 3 : 2}px solid ${c}`,
          opacity: (1 - p) * 0.75,
          transform: `translate(-50%,-50%) scale(${0.25 + p * 1.1})` }} />;
      }
      return null;
    })}
  </div>;
};
