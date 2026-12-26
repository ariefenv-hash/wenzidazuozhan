/**
 * 轻量音效：WebAudio 实时合成，无外部资源、无 DOM、无样式。
 * 只由 game.settings.sound 控制；同一音色 90ms 内节流，避免群体攻击刷爆。
 */
import { game } from './state';

export type Cue = 'deploy' | 'crit' | 'tactic' | 'event' | 'win' | 'lose' | 'ui';

const RECIPES: Record<Cue, { freq: number; to: number; dur: number; gain: number; type: OscillatorType }> = {
  deploy: { freq: 420, to: 620, dur: 0.09, gain: 0.045, type: 'sine' },
  crit:   { freq: 880, to: 1320, dur: 0.07, gain: 0.035, type: 'triangle' },
  tactic: { freq: 320, to: 720, dur: 0.16, gain: 0.06, type: 'square' },
  event:  { freq: 540, to: 810, dur: 0.22, gain: 0.055, type: 'sine' },
  win:    { freq: 520, to: 1040, dur: 0.42, gain: 0.075, type: 'sine' },
  lose:   { freq: 300, to: 120, dur: 0.42, gain: 0.07, type: 'triangle' },
  ui:     { freq: 640, to: 760, dur: 0.05, gain: 0.025, type: 'sine' },
};

let ctx: AudioContext | null = null;
const last = new Map<Cue, number>();

export function playCue(cue: Cue) {
  if (!game.settings.sound) return;
  const now = performance.now();
  if (now - (last.get(cue) ?? -1e9) < 90) return;
  last.set(cue, now);
  try {
    const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    const r = RECIPES[cue];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = r.type;
    osc.frequency.setValueAtTime(r.freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, r.to), t + r.dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(r.gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + r.dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + r.dur + 0.02);
  } catch { /* 音频不可用时静默降级，不影响玩法 */ }
}
