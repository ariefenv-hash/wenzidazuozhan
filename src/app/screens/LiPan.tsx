/**
 * 理盘（右侧常驻分屏）：字理机制的可管理盘面。
 *
 * 与字盘（棋盘 + 手牌）物理分开：字盘只决定「哪个字、放在哪」，
 * 理盘决定「这些字按什么规则互相作用」。全部机制在此有位置、有动作、有常驻可见态，
 * 不再是伤害结算帧里顺带查一次表的被动增强。
 *
 * 本轮：战中赋行（配额 / 墨韵代价 / 冷却）、五行环、成语阵位、合字台点选、
 * 笔势与链摘要、事件与相位、墨韵挥毫、战术、战报、撤退一并归位。
 * 样式口径与实验田一致：Tailwind 原子类 + M3ThemeTokens 内联 style，不自造 CSS。
 */
import { AppCtx } from '../App';
import { AospRippleSurface } from '../../drop-in/components/AospRippleSurface';
import { MdcCheckboxAvd } from '../../drop-in/components/MdcCheckboxAvd';
import { SOLDIER_DATA } from '../../game/soldiers';
import { TACTICS, TacticId } from '../../game/content';
import { subscribe, getSnapshot, game } from '../../game/state';
import { useSyncExternalStore } from 'react';
import { affixView } from '../../game/battle/engine';
import { BattleState, Unit } from '../../game/battle/types';
import * as prog from '../../game/progression';
import { InfoButton, Panel, RButton } from './GameScreens';
import { stateElement } from '../../game/battle/combat';
import { CONFIG } from '../../game/config';
import {
  WU_XING, WuXing, GLYPH_ASSIGN, glyphOf, TERRAINS, terrainAt, strokesOf, TEMPO_BONUS,
  RADICAL_BONUS, GENERATE_BONUS, activeIdiomsForChars, IDIOM_SYNERGIES,
  INK_BURST, FUSION_RECIPES, wuXingRelation,
} from '../../game/innovation';

export interface LiPanProps {
  ctx: AppCtx;
  st: BattleState;
  ghost: { x: number; y: number } | null;
  dragId: number | null;
  fusionPairs: { a: Unit; b: Unit; result: string; tier: number }[];
  fusionPreview: ReturnType<typeof import('../../game/innovation').selectBestFusionPair>;
  onTactic: (id: TacticId, el: Element | null) => void;
  onInkBurst: (el: Element | null) => void;
  onFusePair: (a: Unit, b: Unit) => void;
  onAssign: (char: string, el: WuXing) => void;
  onSetPlan: (slots: { id: number; lane: 0 | 1 | 2 }[]) => void;
  onFlushPlan: (el: Element | null) => void;
}

const SECTIONS: { id: string; label: string }[] = [
  { id: 'li-plan', label: '编队' }, { id: 'li-elements', label: '五行' }, { id: 'li-idioms', label: '成语' },
  { id: 'li-fusion', label: '合字' }, { id: 'li-phase', label: '行笔' },
  { id: 'li-tactics', label: '战术' }, { id: 'li-log', label: '战报' },
];

const ELEMENT_DESC: Record<WuXing, string> = {
  木: '生火 · 克土', 火: '生土 · 克金', 土: '生金 · 克水', 金: '生水 · 克木', 水: '生木 · 克火',
};

export function LiPan({ ctx, st, ghost, dragId, fusionPairs, fusionPreview,
  onTactic, onInkBurst, onFusePair, onAssign, onSetPlan, onFlushPlan }: LiPanProps) {
  const { theme } = ctx;
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  const allies = st.units.filter(u => u.alive && u.team === 'player');
  const enemyChars = st.units.filter(u => u.alive && u.team === 'enemy').map(u => u.char);
  const handChars = st.hand.map(id => SOLDIER_DATA.find(s => s.id === id)?.name).filter((c): c is string => !!c);
  const chars = [...new Set([...handChars, ...allies.map(u => u.char)])];
  const liveIdioms = activeIdiomsForChars(allies.map(u => u.char));
  const inkVal = Math.min(INK_BURST.max, Math.round(st.ink ?? 0));
  const inkReady = inkVal >= INK_BURST.max;
  const cd = Math.ceil(st.glyphAssignCooldownMs / 1000);
  const assignLeft = GLYPH_ASSIGN.maxPerBattle - st.glyphAssignCount;
  const assignOk = cd === 0 && assignLeft > 0;
  const overrides = st.glyphElements ?? {};
  const phaseBuffs = st.timedBuffs.filter(b => b.team === 'player');

  const dropTerrain = ghost ? terrainAt(st.terrain, ghost.x, ghost.y) : null;
  const dropGlyph = glyphOf(SOLDIER_DATA.find(v => v.id === dragId)?.name ?? '');

  return <aside data-li-pan data-battle-console aria-label="理盘 · 字理配置分屏"
    className="flex max-h-[34dvh] min-h-0 shrink-0 flex-col gap-3 overflow-y-auto rounded-3xl border p-4 pb-8 [scrollbar-width:thin] lg:h-full lg:max-h-none lg:w-[clamp(340px,32vw,460px)]"
    style={{ backgroundColor: theme.surfaceContainer, borderColor: theme.outlineVariant }}>

    {/* 分区锚点：右栏内容较长，常驻导航让每块机制都能一步到位 */}
    <div data-li-nav className="sticky top-0 z-10 -mt-1 flex flex-wrap gap-1.5 rounded-2xl pb-1 pt-1"
      style={{ backgroundColor: theme.surfaceContainer }}>
      {SECTIONS.map(sec => <button key={sec.id} type="button" data-li-anchor={sec.id}
        onClick={() => document.getElementById(sec.id)?.scrollIntoView({ block: 'start', behavior: 'smooth' })}
        className="rounded-full border px-2.5 py-1 text-[11px] font-bold"
        style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainerHigh, color: theme.onSurfaceVariant }}>
        {sec.label}</button>)}
    </div>

    <div id="li-plan" className="flex flex-col gap-3">
    <Panel theme={theme} className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-bold">编队序列 · 主动配置</div>
        <InfoButton ctx={ctx} label="编队规则"
          text="配置「哪几个字、按什么顺序、落在哪一路」；开启自动部署后系统只按此序列执行，配置权始终在你手上，随时可改。未配置时回落为手牌轮转。点序列条目切换左/中/右路，点「整队投放」一次最多投 3 字。" />
      </div>
      <div data-deploy-plan className="flex flex-wrap gap-1.5">
        {(st.deployPlan ?? []).length === 0
          ? <span className="text-[11px]" style={{ color: theme.onSurfaceVariant }}>未设序列 · 从下方手牌点选加入</span>
          : st.deployPlan.map((slot, i) => {
              const sd = SOLDIER_DATA.find(v => v.id === slot.id);
              return <span key={`${slot.id}-${i}`} className="inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-bold"
                style={{ borderColor: theme.primary, backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer }}>
                <button type="button" data-plan-slot={i}
                  onClick={() => onSetPlan(st.deployPlan.map((v, j) => j === i ? { ...v, lane: ((v.lane + 1) % 3) as 0 | 1 | 2 } : v))}
                  className="font-bold" title="点切换落位带">{sd?.name ?? '?'}→{['左', '中', '右'][slot.lane]}</button>
                <button type="button" data-plan-remove={i} aria-label={`移除 ${sd?.name ?? ''}`}
                  onClick={() => onSetPlan(st.deployPlan.filter((_, j) => j !== i))}
                  className="text-[13px] leading-none">×</button>
              </span>;
            })}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {st.hand.map((id, i) => {
          const sd = SOLDIER_DATA.find(v => v.id === id);
          if (!sd) return null;
          return <button key={`${id}-${i}`} type="button" data-plan-add={sd.name}
            onClick={() => onSetPlan([...(st.deployPlan ?? []), { id, lane: 1 }])}
            className="rounded-full border px-2 py-1 text-[11px] font-bold"
            style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainerHigh, color: theme.onSurfaceVariant }}>
            + {sd.name}
          </button>;
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <AospRippleSurface className="shrink-0 rounded-full" color={ctx.rippleColor}>
          <button type="button" data-flush-plan onClick={e => onFlushPlan(e.currentTarget)}
            className="rounded-full border px-3 py-1.5 text-[11px] font-bold"
            style={{ borderColor: theme.tertiary, backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer }}>
            整队投放（一次最多 {CONFIG.DEPLOY_PLAN.flushLimit} 字）
          </button>
        </AospRippleSurface>
        <span className="text-[10px]" style={{ color: theme.onSurfaceVariant }}>
          游标 {st.planCursor} · 自动部署{/* 配置权提示 */}{' '}
          {snap.settings.autoDeploy ? '正在执行你的序列' : '未开启'}
        </span>
      </div>
    </Panel>
    </div>

    <div id="li-elements" className="flex flex-col gap-3">
    {/* ① 五行环：全程常驻的元素态势，不是伤害帧顺带查的表 */}
    <Panel theme={theme} className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-bold">五行环 · 理盘</div>
        <InfoButton ctx={ctx} label="赋行规则"
          text={`战中可改字的五行：每行最多 ${GLYPH_ASSIGN.quotaPerElement} 字，本局共 ${GLYPH_ASSIGN.maxPerBattle} 次、冷却 ${GLYPH_ASSIGN.cooldownMs / 1000}s。不耗蓝量也不耗墨韵；墨韵专属挥毫，二者不互抢。相生：木→火→土→金→水→木；相克：木→土→水→火→金→木。`} />
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {WU_XING.map(el => {
          const owned = chars.filter(c => stateElement(st, c) === el);
          const overridden = owned.filter(c => overrides[c] !== undefined);
          return <div key={el} data-element-slot={el} title={ELEMENT_DESC[el]}
            className="rounded-2xl border px-1 py-2 text-center"
            style={{ borderColor: overridden.length ? theme.primary : theme.outlineVariant,
              backgroundColor: overridden.length ? theme.primaryContainer : theme.surfaceContainerHigh }}>
            <div className="text-base font-black" style={{ color: overridden.length ? theme.onPrimaryContainer : theme.onSurface }}>{el}</div>
            <div className="text-[10px] font-mono" style={{ color: theme.onSurfaceVariant }}>{owned.length} 字</div>
            {overridden.length > 0 && <div className="mt-0.5 text-[9px]" style={{ color: theme.onPrimaryContainer }}>赋 {overridden.join('')}</div>}
          </div>;
        })}
      </div>
      <div className="text-[11px]" style={{ color: assignOk ? theme.primary : theme.onSurfaceVariant }}>
        {cd > 0 ? `赋行冷却 ${cd}s` : assignLeft > 0 ? `可赋行 · 剩余 ${assignLeft} 次` : '本局赋行次数已用尽'}
        {'　'}已赋行 {st.glyphAssignCount}/{GLYPH_ASSIGN.maxPerBattle} 次
      </div>
      <div className="space-y-1.5">
        {chars.map(c => {
          const cur = stateElement(st, c);
          const base = glyphOf(c)?.element ?? '土';
          const counters = enemyChars.filter(e => wuXingRelation(cur, stateElement(st, e)) === 'overcome').length;
          return <div key={c} className="flex flex-wrap items-center gap-1 rounded-xl px-1.5 py-1"
            style={{ backgroundColor: theme.surfaceContainerHigh }}>
            <span className="w-6 text-center text-sm font-black" style={{ fontFamily: ctx.decor.font('glyph') }}>{c}</span>
            <span className="text-[10px]" style={{ color: theme.onSurfaceVariant }}>
              {cur}{cur !== base ? `（本 ${base}）` : ''} · {counters ? `克 ${counters} 敌` : '无克制'}
            </span>
            <span className="ml-auto flex gap-1">
              {WU_XING.map(el => <button key={el} type="button" data-assign={`${c}${el}`}
                disabled={!assignOk} aria-label={`把「${c}」赋行为 ${el}`}
                onClick={() => onAssign(c, el)}
                className="h-6 w-6 rounded-full border text-[10px] font-bold disabled:opacity-35"
                style={{ borderColor: cur === el ? theme.primary : theme.outlineVariant,
                  backgroundColor: cur === el ? theme.primary : theme.surfaceContainer,
                  color: cur === el ? theme.onPrimary : theme.onSurfaceVariant }}>{el}</button>)}
            </span>
          </div>;
        })}
      </div>
    </Panel>

    </div>

    <div id="li-idioms" className="flex flex-col gap-3">
    {/* ② 成语阵位：缺字显式提示，从「凑齐自动亮」变成「有意识补缺字」 */}
    <Panel theme={theme} className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-bold">成语阵位 · {IDIOM_SYNERGIES.length} 组</div>
        <InfoButton ctx={ctx} label="成语规则" text="场上同时包含组内全部字即点亮相应该阵位；缺字会直接写出差谁，便于有意识补字。" />
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {IDIOM_SYNERGIES.map(id => {
          const on = liveIdioms.some(v => v.id === id.id);
          const missing = id.chars.filter(c => !allies.some(u => u.char === c));
          return <div key={id.id} data-idiom-slot={id.id} title={id.desc}
            className="rounded-2xl border px-2 py-1.5"
            style={{ borderColor: on ? theme.tertiary : theme.outlineVariant,
              backgroundColor: on ? theme.tertiaryContainer : theme.surfaceContainerHigh }}>
            <div className="text-xs font-bold" style={{ color: on ? theme.onTertiaryContainer : theme.onSurfaceVariant }}>{id.name}</div>
            <div className="text-[10px]" style={{ color: on ? theme.onTertiaryContainer : theme.onSurfaceVariant }}>
              {on ? '已亮阵' : `缺 ${missing.join('、') || '—'}`}
            </div>
          </div>;
        })}
      </div>
    </Panel>

    </div>

    <div id="li-fusion" className="flex flex-col gap-3">
    {/* ③ 合字台：列出全部可合对，玩家点选而不是引擎自动挑最优 */}
    <Panel theme={theme} className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-bold">合字台 · {FUSION_RECIPES.length} 式</div>
        <InfoButton ctx={ctx} label="合字规则" text={`场上两字命中合字谱即可在台中点选合成；消耗与「合字」战术同口径。无配方时战术走拆字为锋。已合 ${st.fusionCount} 次。`} />
      </div>
      {fusionPairs.length === 0
        ? <div className="text-[11px]" style={{ color: theme.onSurfaceVariant }}>
            当前无可合对{fusionPreview ? '（预览来自战术自动择优）' : ''} · 落字凑配方后此处可选
          </div>
        : <div className="flex flex-wrap gap-1.5">
            {fusionPairs.slice(0, 12).map((p, i) => <button key={`${p.a.id}-${p.b.id}-${i}`} type="button"
              data-fuse-pair={`${p.a.char}+${p.b.char}`}
              onClick={() => onFusePair(p.a, p.b)}
              className="rounded-full border px-2.5 py-1 text-[11px] font-bold"
              style={{ borderColor: theme.tertiary, backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer }}>
              {p.a.char}+{p.b.char}→{p.result}{p.tier === 2 ? '（二阶）' : ''}
            </button>)}
          </div>}
    </Panel>

    </div>

    <div id="li-phase" className="flex flex-col gap-3">
    {/* ④ 笔势 / 链 / 相位：原来的瞬时战报文本升格为盘上常驻态 */}
    <Panel theme={theme} className="space-y-2">
      <div className="text-sm font-bold">行笔 · 连横 · 相位</div>
      <div data-tempo-track className="rounded-xl px-2 py-1.5 text-[11px]"
        style={{ backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer }}>
        笔势：{st.tempo.dir === 'flat' ? '起笔' : st.tempo.dir === 'up' ? '行笔' : '收锋'}
        {' '}{st.tempo.count}/{TEMPO_BONUS.threshold}（成势 {st.metrics.tempoChains}）
      </div>
      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
        <div data-chain-radical className="rounded-xl px-2 py-1.5" style={{ backgroundColor: theme.secondaryContainer, color: theme.onSecondaryContainer }}>
          同旁链 {st.metrics.radicalBest} 字 · 每多一字 +{Math.round(RADICAL_BONUS.perLink * 100)}%
        </div>
        <div data-chain-generate className="rounded-xl px-2 py-1.5" style={{ backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer }}>
          相生链 {st.metrics.generateBest} 字 · 每多一字 +{Math.round(GENERATE_BONUS.perLink * 100)}%
        </div>
      </div>
      <div data-wave-phase className="rounded-xl px-2 py-1.5 text-[11px] font-mono tabular-nums"
        style={{ backgroundColor: theme.surfaceContainerHighest, color: theme.onSurfaceVariant }}>
        下一波 {Math.max(0, st.aiCooldown - st.aiTimer).toFixed(1)}s · 第 {st.wave + 1} 波
        {st.wave % CONFIG.WAVE_PHASE.groupSize === 0 ? '（波间间隙 · 可调编队）' : `（来袭 ${['左', '中', '右'][st.wave % 3]}路）`}
      </div>
      <div className="flex flex-wrap gap-1.5 text-[10px]" style={{ color: theme.onSurfaceVariant }}>
        {st.activeEvent && <span data-event-phase className="rounded-full border px-2 py-0.5"
          style={{ borderColor: theme.primary, color: theme.primary }}>
          事件 {st.activeEvent.name} · 剩 {Math.ceil(st.activeEvent.remainingMs / 1000)}s</span>}
        {phaseBuffs.map((b, i) => <span key={i} data-phase-buff={b.kind} className="rounded-full border px-2 py-0.5"
          style={{ borderColor: theme.outlineVariant }}>{b.kind} · {Math.ceil(b.remainingMs / 1000)}s</span>)}
        {!st.activeEvent && phaseBuffs.length === 0 && <span>风平浪静 · 无引动相位</span>}
      </div>
    </Panel>

    {/* ⑤ 机制 HUD（含落点地形、词缀）与墨韵挥毫 */}
    <Panel theme={theme} className="space-y-2">
      <div className="text-sm font-bold">态势 · 墨韵</div>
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
          title={id.desc}>{id.name}</span>)}
        {ghost && <span data-drop-terrain className="rounded-full px-2 py-0.5"
          style={{ backgroundColor: theme.surfaceContainerHighest, color: theme.onSurfaceVariant }}
          title="九宫地形主条件 + 字形结构亲和">
          落点：{dropTerrain?.name ?? '—'}
          {dropTerrain && dropGlyph && dropTerrain.structure === dropGlyph.structure ? `（${dropGlyph.structure}亲和）` : ''}
        </span>}
      </div>
      {st.affixes.length > 0 && <div className="flex flex-wrap gap-1.5">
        {st.affixes.map(id => <span key={id} className="rounded-full border px-2 py-0.5 text-[11px]"
          style={{ borderColor: theme.primary, backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer }}
          title={affixView(id)?.desc}>词缀：{affixView(id)?.name ?? id}</span>)}
      </div>}
      <div className="flex items-center gap-2">
        <div data-ink-ring className="h-2 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: theme.surfaceContainerHighest }}>
          <div className="h-full rounded-full" style={{ width: `${inkVal}%`, backgroundColor: theme.tertiary }} />
        </div>
        <AospRippleSurface className="shrink-0 rounded-full" color={ctx.rippleColor}>
          <button type="button" data-ink-burst onClick={e => onInkBurst(e.currentTarget)}
            aria-label={`挥毫大招，当前墨韵 ${inkVal}%`}
            title="满韵按 Q 或点击释放：全场重击 + 凝墨 + 回春"
            className="flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold font-mono tabular-nums focus-visible:outline-2"
            style={{ borderColor: inkReady ? theme.tertiary : theme.outlineVariant,
              backgroundColor: inkReady ? theme.tertiary : theme.surfaceContainer,
              color: inkReady ? theme.onTertiary : theme.onSurfaceVariant, outlineColor: theme.tertiary }}>
            <span>{inkReady ? '挥毫就绪' : '墨韵'}</span><span>{inkVal}%</span>
          </button>
        </AospRippleSurface>
      </div>
      <div className="text-[10px]" style={{ color: theme.onSurfaceVariant }}>
        九宫：{[...new Set(st.terrain.map(c => TERRAINS.find(t => t.id === c.id)?.name ?? c.id))].join(' / ')}
        {' · '}笔画可成势：{chars.slice(0, 6).map(c => `${c}${strokesOf(c)}`).join(' ')}
      </div>
    </Panel>

    </div>

    <div id="li-tactics" className="flex flex-col gap-3">
    {/* ⑥ 战术指令（字盘动作保留在此分屏的统一入口） */}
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
            <button type="button" data-tactic={t.id} onClick={e => onTactic(t.id, e.currentTarget)}
              className="w-full rounded-2xl border p-2 text-left"
              style={{ borderColor: t.id === 'fuse' && fusionPreview ? theme.tertiary : theme.outlineVariant,
                backgroundColor: t.id === 'fuse' && fusionPreview ? theme.tertiaryContainer : theme.surfaceContainer,
                color: t.id === 'fuse' && fusionPreview ? theme.onTertiaryContainer : theme.onSurface }}>
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold">{t.name}</span>
                <span className="rounded-full border px-1.5 py-0 text-[10px] font-mono tabular-nums"
                  style={{ borderColor: theme.outlineVariant }}>{t.cost} 蓝</span>
              </div>
              <div className="mt-0.5 text-[10px]"
                style={{ color: t.id === 'fuse' && fusionPreview ? theme.onTertiaryContainer : theme.onSurfaceVariant }}>{fuseHint}</div>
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

    </div>

    <div id="li-log" className="flex flex-col gap-3">
    <Panel theme={theme}>
      <div className="mb-2 text-sm font-bold">战报</div>
      <div className="max-h-56 space-y-1 overflow-y-auto text-xs font-mono"
        style={{ color: theme.onSurfaceVariant, fontFamily: ctx.decor.font('mono') }}>
        {st.log.map((l, i) => <div key={i} className="rounded-lg px-2 py-0.5"
          style={{ backgroundColor: i === 0 ? theme.surfaceContainer : 'transparent' }}>{l}</div>)}
      </div>
    </Panel>
    </div>

    <div className="sticky bottom-0 -mb-2 flex justify-start rounded-2xl pt-2"
      style={{ backgroundColor: theme.surfaceContainer }}>
      <RButton theme={theme} onClick={() => ctx.go('start')}>撤退回主菜单</RButton>
    </div>
  </aside>;
}
