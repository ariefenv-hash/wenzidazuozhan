/**
 * 战斗特效渲染层：把 battleFx.ts 抽出的真实攻击与状态跃迁画成
 * 箭矢 / 弹丸 / 斩击 / 飘字 / 爆散 / 冲击波 / 连斩横幅 / 事件波。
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
  displayFont?: string;
}

export const BattleFxLayer: React.FC<Props> = ({ effects, now, theme, numericFont, sealFont, displayFont }) => {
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
      const at = (x: number, y: number): React.CSSProperties => ({ ...base, left: `${x * 100}%`, top: `${y * 100}%`,
        transform: 'translate(-50%,-50%)' });
      const ring = (diam: number, alpha: number, width = 2, color = c): React.CSSProperties => ({ ...base,
        left: `${f.x1 * 100}%`, top: `${f.y1 * 100}%`,
        width: diam, height: diam, borderRadius: '50%',
        border: `${width}px solid ${color}`, boxShadow: `0 0 10px ${color}`,
        opacity: alpha, transform: 'translate(-50%,-50%) scale(1)' });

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

      // ── 击杀爆散：n 枚粒子沿圆周放射 + 中心扩散环 ──
      if (f.kind === 'burst') {
        const n = f.size ?? 7;
        const dist = easeOut(p) * 36;
        const off = (f.id % 7) * 0.22;
        return <React.Fragment key={f.id}>
          {Array.from({ length: n }, (_, i) => {
            const a = (i / n) * Math.PI * 2 + off;
            return <span key={i} data-fx={f.kind} data-fx-id={f.id} style={{ ...at(f.x1, f.y1),
              width: 5, height: 5, borderRadius: '50%', backgroundColor: c,
              boxShadow: `0 0 7px ${c}`, opacity: 1 - p,
              transform: `translate(-50%,-50%) translate(${Math.cos(a) * dist}px, ${Math.sin(a) * dist * 0.78}px) scale(${1 - p * 0.6})` }} />;
          })}
          <span style={{ ...ring(30, (1 - p) * 0.8, 2),
            transform: `translate(-50%,-50%) scale(${0.4 + p * 1.5})` }} />
        </React.Fragment>;
      }

      // ── 暴击冲击波：双层环 + 十字放射线 ──
      if (f.kind === 'shock') return <React.Fragment key={f.id}>
        <span data-fx={f.kind} data-fx-id={f.id} style={{ ...ring(40, (1 - p) * 0.95, 3),
          transform: `translate(-50%,-50%) scale(${0.3 + easeOut(p) * 2.2})` }} />
        <span style={{ ...ring(24, (1 - p) * 0.65, 2, theme.onTertiaryContainer),
          transform: `translate(-50%,-50%) scale(${0.3 + easeOut(p) * 1.5})` }} />
        {Array.from({ length: 4 }, (_, i) => <span key={i} style={{ ...at(f.x1, f.y1),
          width: 14, height: 2, borderRadius: 2, backgroundColor: c,
          opacity: (1 - p) * 0.8,
          transform: `translate(-50%,-50%) rotate(${i * 45}deg) translateX(${14 + easeOut(p) * 22}px)` }} />)}
      </React.Fragment>;

      // ── 治疗 / 增益柔光：上浮环 + 加血数字 ──
      if (f.kind === 'heal') return <React.Fragment key={f.id}>
        <span data-fx={f.kind} data-fx-id={f.id} style={{ ...ring(30, (1 - p) * 0.8, 2, theme.tertiary),
          transform: `translate(-50%,-50%) translateY(${-p * 22}px) scale(${0.6 + p * 1.2})` }} />
        <span style={{ ...at(f.x1, f.y1), color: theme.tertiary, fontSize: 12, fontWeight: 800,
          fontFamily: numericFont, opacity: 1 - p * p,
          transform: `translate(-50%,-50%) translateY(${-p * 28}px)` }}>{f.text}</span>
      </React.Fragment>;

      // ── 大本营三字受击：攻城冲击 + 掉血数字 ──
      if (f.kind === 'siege') return <React.Fragment key={f.id}>
        <span data-fx={f.kind} data-fx-id={f.id} style={{ ...ring(48, (1 - p) * 0.9, 3),
          transform: `translate(-50%,-50%) scale(${0.35 + easeOut(p) * 1.8})` }} />
        <span style={{ ...at(f.x1, f.y1), color: c, fontSize: f.size ?? 14, fontWeight: 800,
          fontFamily: numericFont, textShadow: `0 0 5px ${theme.surfaceContainerLowest}`,
          opacity: 1 - p * p, transform: `translate(-50%,-50%) translateY(${-p * 26}px)` }}>{f.text}</span>
      </React.Fragment>;

      // ── 全场扩散波（事件 / 战术）：多环依次扩散 ──
      if (f.kind === 'wave') {
        const rings = f.size ?? 3;
        return <React.Fragment key={f.id}>
          {Array.from({ length: rings }, (_, i) => {
            const q = Math.max(0, Math.min(1, (p - i * 0.14) / (1 - i * 0.14)));
            if (q <= 0) return null;
            return <span key={i} data-fx={f.kind} data-fx-id={f.id} style={{ ...at(f.x1, f.y1),
              width: 40, height: 40, borderRadius: '50%', border: `2px solid ${c}`,
              boxShadow: `0 0 12px ${c}`, opacity: (1 - q) * 0.65,
              transform: `translate(-50%,-50%) scale(${0.4 + easeOut(q) * 4.2})` }} />;
          })}
        </React.Fragment>;
      }

      // ── 连斩横幅：棋盘上部 pill，用装饰字体 ──
      if (f.kind === 'combo') return <span key={f.id} data-fx={f.kind} data-fx-id={f.id} style={{ ...at(f.x1, f.y1),
        padding: '5px 14px', borderRadius: 999, whiteSpace: 'nowrap',
        backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer,
        border: `1px solid ${theme.primary}`, boxShadow: `0 4px 18px ${theme.primaryContainer}`,
        fontFamily: displayFont ?? sealFont, fontSize: f.size ?? 16, fontWeight: 800,
        opacity: p < 0.15 ? p / 0.15 : 1 - Math.max(0, (p - 0.7) / 0.3),
        transform: `translate(-50%,-50%) translateY(${-easeOut(p) * 16}px) scale(${0.86 + easeOut(Math.min(p * 3, 1)) * 0.14})` }}>
        {f.text}
      </span>;

      // ── 合字：双环从两侧汇聚到中央 + 结果字浮现 ──
      if (f.kind === 'fusion') {
        const q = easeOut(p);
        return <React.Fragment key={f.id}>
          {[-1, 1].map(side => <span key={side} data-fx={f.kind} data-fx-id={f.id}
            style={{ ...at(f.x1 + side * (1 - q) * 0.22, f.y1),
              width: 34, height: 34, borderRadius: '50%',
              border: `2px solid ${c}`, opacity: (1 - p * 0.5) * 0.85,
              transform: `translate(-50%,-50%) scale(${0.6 + q * 0.7})` }} />)}
          <span data-fx={f.kind} data-fx-id={f.id} style={{ ...at(f.x1, f.y1),
            padding: '4px 16px', borderRadius: 16, whiteSpace: 'nowrap',
            backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer,
            border: `1px solid ${theme.primary}`,
            fontFamily: displayFont ?? sealFont, fontSize: 22, fontWeight: 800,
            opacity: p < 0.28 ? p / 0.28 : 1 - Math.max(0, (p - 0.72) / 0.28),
            transform: `translate(-50%,-50%) scale(${0.7 + easeOut(Math.min(p * 2.5, 1)) * 0.3})` }}>
            {f.text}
          </span>
        </React.Fragment>;
      }

      // ── 字理相克：轻量短标签（真实战报驱动，不刷屏） ──
      if (f.kind === 'element') return <span key={f.id} data-fx={f.kind} data-fx-id={f.id} style={{ ...at(f.x1, f.y1),
        padding: '3px 10px', borderRadius: 999, whiteSpace: 'nowrap',
        backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer,
        border: `1px solid ${theme.tertiary}`,
        fontFamily: sealFont, fontSize: 11, fontWeight: 700,
        opacity: p < 0.15 ? p / 0.15 : 1 - Math.max(0, (p - 0.65) / 0.35),
        transform: `translate(-50%,-50%) translateY(${-p * 12}px)` }}>
        {f.text} ×1.18
      </span>;

      // ── 偏旁连横：同旁链短标签（真实战报驱动） ──
      if (f.kind === 'radical') return <span key={f.id} data-fx={f.kind} data-fx-id={f.id} style={{ ...at(f.x1, f.y1),
        padding: '3px 10px', borderRadius: 999, whiteSpace: 'nowrap',
        backgroundColor: theme.secondaryContainer, color: theme.onSecondaryContainer,
        border: `1px solid ${theme.secondary}`,
        fontFamily: sealFont, fontSize: 11, fontWeight: 700,
        opacity: p < 0.15 ? p / 0.15 : 1 - Math.max(0, (p - 0.65) / 0.35),
        transform: `translate(-50%,-50%) translateY(${-p * 12}px)` }}>
        {f.text}
      </span>;

      // ── 笔势成势：棋盘上部横幅，与连斩横幅同族但用三级容器区分 ──
      if (f.kind === 'tempo') return <span key={f.id} data-fx={f.kind} data-fx-id={f.id} style={{ ...at(f.x1, f.y1),
        padding: '5px 14px', borderRadius: 999, whiteSpace: 'nowrap',
        backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer,
        border: `1px solid ${theme.tertiary}`, boxShadow: `0 4px 18px ${theme.tertiaryContainer}`,
        fontFamily: displayFont ?? sealFont, fontSize: 15, fontWeight: 800,
        opacity: p < 0.15 ? p / 0.15 : 1 - Math.max(0, (p - 0.7) / 0.3),
        transform: `translate(-50%,-50%) translateY(${-easeOut(p) * 16}px) scale(${0.86 + easeOut(Math.min(p * 3, 1)) * 0.14})` }}>
        {f.text}
      </span>;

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

      // ── 落字 / 战术光环 / 出场环 ──
      if (f.kind === 'deploy' || f.kind === 'tactic' || f.kind === 'spawn') {
        const big = f.kind === 'tactic' ? 90 : f.kind === 'spawn' ? 32 : 46;
        const rings = f.kind === 'tactic' ? 2 : 1;
        return <React.Fragment key={f.id}>
          {Array.from({ length: rings }, (_, i) => <span key={i} data-fx={f.kind} data-fx-id={f.id}
            style={{ ...base, left: `${f.x1 * 100}%`, top: `${f.y1 * 100}%`,
              width: big, height: big, borderRadius: '50%',
              border: `${f.kind === 'tactic' ? 3 : 2}px solid ${c}`,
              opacity: (1 - Math.max(0, p - i * 0.16)) * 0.75,
              transform: `translate(-50%,-50%) scale(${0.25 + Math.max(0, p - i * 0.16) * 1.1})` }} />)}
        </React.Fragment>;
      }
      return null;
    })}
  </div>;
};
