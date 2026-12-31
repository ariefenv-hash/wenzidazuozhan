/**
 * 游戏各屏。全部视觉只使用 Tailwind 原子类 + M3ThemeTokens 内联样式（实验田口径），
 * 交互控件一律来自 src/drop-in：AospRippleSurface / AospExpressiveSlider /
 * AospExpressiveSwitch / MdcCheckboxAvd / WavyCircularDemo / WavyProgressDemo。
 */
import { useEffect, useState } from 'react';
import { AppCtx, Route } from '../App';
import { AospRippleSurface } from '../../drop-in/components/AospRippleSurface';
import { AospExpressiveSlider } from '../../drop-in/components/AospExpressiveSlider';
import { AospExpressiveSwitch } from '../../drop-in/components/AospExpressiveSwitch';
import { MdcCheckboxAvd } from '../../drop-in/components/MdcCheckboxAvd';
import { M3ThemeTokens, hexToRgbaWave } from '../../drop-in/aosp/dynamicColor';
import { useSyncExternalStore } from 'react';
import { subscribe, getSnapshot, game, activeFormations, notify } from '../../game/state';
import { SOLDIER_DATA } from '../../game/soldiers';
import { calcStats, getUpgradeCost, isDeployed } from '../../game/stats';
import { CONFIG } from '../../game/config';
import { CHAPTERS, FORMATIONS, RUNES, TACTICS, BATTLE_EVENTS, ACHIEVEMENTS, chapterOf, isBossLevel, levelTitle, rollRunes } from '../../game/content';
import * as prog from '../../game/progression';
import { achievementContext } from '../../game/battle/engine';
import { BATTLE_FORMATIONS, SCROLLS, AFFIXES, BOUNTY_POOL, bountyProgress, EXPANSION_ACHIEVEMENTS, affixesForLevel, slotBonus } from '../../game/expansion';
import { bountyStats } from '../../game/state';
import { AffixChips } from './ExpansionScreens';
import { DECOR_MIXES } from '../decorFonts';
import { playScene } from '../motion';
import { useRowSqueeze } from '../rowSqueeze';
import {
  GLYPH_PROFILES, WU_XING, FUSION_RECIPES, TERRAINS, TERRAIN_GRID,
  rollTerrainLayout, terrainSummary, wuXingRelation,
  FUSION_GLYPHS, RADICAL_BONUS, GENERATE_BONUS, TEMPO_BONUS, STRUCTURE_BONUS,
  IDIOM_SYNERGIES, activeIdiomsForChars,
} from '../../game/innovation';

// ── 共享壳（仅组合 Tailwind 原子类 + theme tokens，不定义任何 CSS 规则）──
export function Panel({ theme, children, className = '' }: { theme: M3ThemeTokens; children: React.ReactNode; className?: string }) {
  return <div className={`rounded-3xl border p-5 transition-colors duration-300 ${className}`}
    style={{ backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant }}>{children}</div>;
}
export function Title({ theme, children, sub, fontFamily, subFontFamily }:
  { theme: M3ThemeTokens; children: React.ReactNode; sub?: string;
    fontFamily?: string; subFontFamily?: string }) {
  return <div className="mb-5">
    <h2 className="text-2xl font-bold tracking-tight"
      style={{ color: theme.onSurface, fontFamily }}>{children}</h2>
    {sub && <p className="mt-1 text-sm" style={{ color: theme.onSurfaceVariant, fontFamily: subFontFamily }}>{sub}</p>}
  </div>;
}
export function RButton({ theme, children, onClick, filled = false, disabled = false, className = '' }:
  { theme: M3ThemeTokens; children: React.ReactNode; onClick: () => void; filled?: boolean; disabled?: boolean; className?: string }) {
  // host 默认 block 会撑满父行，涟漪画布却按 host 全宽铺开；
  // w-fit 让 host == 可见按钮尺寸，涟漪扩散严格落在按钮之内。
  return <AospRippleSurface className="w-fit rounded-full" color={hexToRgbaWave(theme.primary, theme.isDark ? 0.28 : 0.24)}>
    <button type="button" onClick={onClick} disabled={disabled}
      className={`rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-40 ${className}`}
      style={{ backgroundColor: filled ? theme.primary : theme.secondaryContainer,
        color: filled ? theme.onPrimary : theme.onSecondaryContainer }}>
      {children}
    </button>
  </AospRippleSurface>;
}
export function Chip({ theme, children, active = false, title }: { theme: M3ThemeTokens; children: React.ReactNode; active?: boolean; title?: string }) {
  return <span title={title} className="rounded-full border px-2.5 py-1 text-xs font-medium"
    style={{ backgroundColor: active ? theme.primaryContainer : theme.surfaceContainer,
      color: active ? theme.onPrimaryContainer : theme.onSurfaceVariant,
      borderColor: theme.outlineVariant }}>{children}</span>;
}
export function Stat({ theme, label, value }: { theme: M3ThemeTokens; label: string; value: React.ReactNode }) {
  return <div className="rounded-2xl px-3 py-2" style={{ backgroundColor: theme.surfaceContainerLowest }}>
    <div className="text-[11px]" style={{ color: theme.onSurfaceVariant }}>{label}</div>
    <div className="text-lg font-bold" style={{ color: theme.onSurface }}>{value}</div>
  </div>;
}
/** 折叠补充说明的轻量 i 图标按钮：点击后以 toast 展示，避免页面堆叠解释文字 */
export function InfoButton({ ctx, text, label = '查看说明', className = '' }:
  { ctx: AppCtx; text: string; label?: string; className?: string }) {
  return <AospRippleSurface className={`inline-flex shrink-0 rounded-full ${className}`} color={ctx.rippleColor}>
    <button type="button" aria-label={label} title={label}
      onClick={e => { e.stopPropagation(); ctx.toast(text); }}
      className="flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold leading-none focus-visible:outline-2"
      style={{ borderColor: ctx.theme.outlineVariant, backgroundColor: ctx.theme.surfaceContainer,
        color: ctx.theme.onSurfaceVariant, outlineColor: ctx.theme.primary }}>
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5" />
        <circle cx="12" cy="7.5" r="0.6" fill="currentColor" stroke="none" />
      </svg>
    </button>
  </AospRippleSurface>;
}

const SOLDIER_STAT_LABEL: Record<string, string> = {
  hp: '生命',
  atk: '攻击',
  aspd: '攻速',
  ms: '移速',
  critRate: '暴击率',
  critDmg: '暴击伤害',
};
const AFFIX_TARGET_LABEL: Record<string, string> = {
  both: '双方',
  player: '我方',
  enemy: '敌方',
};

export function GameScreens({ ctx, route, arg }: { ctx: AppCtx; route: Route; arg: unknown }) {
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  const { theme } = ctx;
  const [selected, setSelected] = useState<number | null>(null);
  const [runs, setRuns] = useState(() => rollRunes());
  const [detailOpen, setDetailOpen] = useState(false);

  useEffect(() => {
    if (!detailOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDetailOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailOpen]);

  /** 动效演示行：3 项整排联动挤压，演示的正是“压缩形变”而非内容缩小 */
  const demoSq = useRowSqueeze(3, { baseWidth: 108, enabled: ctx.motion.active });

  const act = (r: prog.ActionResult) => {
    ctx.toast(r.message);
    if (r.gained?.length) ctx.toast(`成就解锁：${r.gained.join('、')}`);
  };

  // ── 出征 ──────────────────────────────────────────────
  if (route === 'start') {
    const lvl = snap.maxUnlockedLevel;
    const ch = chapterOf(lvl);
    const progress = Math.min(1, ((lvl - ch.from) / (ch.to - ch.from + 1)));
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub={ch.subtitle}>出征 {levelTitle(lvl)}</Title>
      <p className="text-sm italic" style={{ color: theme.onSurfaceVariant }}>{ch.flavor}</p>
      <div className="grid gap-5 lg:grid-cols-12">
        <Panel theme={theme} className="min-w-0 lg:col-span-7 space-y-5">
          <div className="rounded-2xl p-5" style={{ backgroundColor: theme.surfaceContainerLowest }}>
            <div className="flex items-center gap-2 text-xs font-mono"
              style={{ color: theme.onSurfaceVariant, fontFamily: ctx.decor.font('numeric') }}>
              <Chip theme={theme}>CH.{ch.id}</Chip>
              <span>{ch.subtitle}</span>
            </div>
            <div className="mt-1 text-3xl font-black tracking-tight" style={{ color: theme.primary }}>{ch.title}</div>
            <p className="mt-2 text-sm italic" style={{ color: theme.onSurfaceVariant }}>{ch.flavor}</p>
            <div className="mt-4 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: theme.surfaceContainerHighest }}>
                <div className={`h-full rounded-full ${snap.settings.reduceMotion ? '' : 'transition-all'}`} style={{ width: `${progress * 100}%`, backgroundColor: theme.primary }} />
              </div>
              <span className="text-xs font-mono" style={{ color: theme.onSurfaceVariant }}>{Math.round(progress * 100)}%</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Chip theme={theme} active>第 {lvl} 关</Chip>
              <Chip theme={theme}>已通关 {lvl - 1} 关</Chip>
              {isBossLevel(lvl) && <Chip theme={theme} active>首领关</Chip>}
              <Chip theme={theme}>难度 {snap.settings.difficulty} 级</Chip>
            </div>
          </div>
          <div>
            <div className="mb-2 text-sm font-bold">当前上阵 {snap.deployedIds.length}/{CONFIG.MAX_DEPLOYED}</div>
            <div className="flex flex-wrap gap-2">
              {SOLDIER_DATA.filter(d => snap.deployedIds.includes(d.id)).map(d => <span key={d.id}
                className="flex h-11 w-11 items-center justify-center rounded-2xl text-xl font-black"
                style={{ backgroundColor: theme.primaryContainer, color: theme.onPrimaryContainer }}>{d.name}</span>)}
              {snap.deployedIds.length === 0 && <span className="text-xs" style={{ color: theme.onSurfaceVariant }}>
                尚未上阵士兵，去“兵力库”组建六字阵容</span>}
              {activeFormations().map(f => <Chip key={f.id} theme={theme} active>{f.name}</Chip>)}
              {activeIdiomsForChars(SOLDIER_DATA.filter(d => snap.deployedIds.includes(d.id)).map(d => d.name)).map(id => (
                <Chip key={id.id} theme={theme} active title={id.desc}>成语 {id.name}</Chip>
              ))}
            </div>
          </div>
          <div className="rounded-2xl p-4" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-bold">本关词缀</span>
              <InfoButton ctx={ctx} label="本关词缀说明" text="每关词缀固定稳定，随关卡进度变化。" />
            </div>
            <AffixChips ctx={ctx} ids={affixesForLevel(lvl, 'campaign').map(a => a.id)} />
          </div>
          <div className="rounded-2xl p-4" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-bold">九宫地形</span>
              <InfoButton ctx={ctx} label="九宫地形说明"
                text={`棋盘为 ${TERRAIN_GRID}×${TERRAIN_GRID} 格，字落入对应格才生效；本关含 ${terrainSummary(rollTerrainLayout(lvl, 'campaign'))}。同关稳定，“地貌迁移”事件会重排。落子按笔画连续递增或递减 ${TEMPO_BONUS.threshold} 次成笔势，同部首相邻连横可叠伤害。`} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[...new Set(rollTerrainLayout(lvl, 'campaign').map(c => c.id))].map(id => {
                const t = TERRAINS.find(v => v.id === id)!;
                return <Chip key={id} theme={theme} title={t.desc}>{t.name}：{t.desc}</Chip>;
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <RButton theme={theme} filled onClick={() => { ctx.setBattleMode('campaign'); ctx.setBattleLevel(lvl); ctx.go('battle'); }}>
              ▶ 出征 {levelTitle(lvl)}
            </RButton>
            <RButton theme={theme} onClick={() => { ctx.setBattleMode('campaign'); ctx.setBattleLevel(Math.max(1, lvl - 1)); ctx.go('battle'); }}>
              重打上一关
            </RButton>
            <RButton theme={theme} onClick={ctx.openLevelPicker}>选择关卡</RButton>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat theme={theme} label="金币" value={snap.resources.gold} />
            <Stat theme={theme} label="钻石" value={snap.resources.diamond} />
            <Stat theme={theme} label="胜场" value={snap.stats.wins} />
            <Stat theme={theme} label="阵法" value={activeFormations().length} />
          </div>
        </Panel>
        <Panel theme={theme} className="min-w-0 lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-lg font-bold">战前符文</div>
            <div className="flex items-center gap-1.5">
              <Chip theme={theme}>三选一</Chip>
              <InfoButton ctx={ctx} label="符文说明" text="选定后本场战斗生效，可随时更换。" />
            </div>
          </div>
          {runs.map(r => <button key={r.id} type="button" onClick={() => act(prog.chooseRune(r.id))}
            className="w-full rounded-2xl border p-3 text-left"
            style={{ backgroundColor: snap.runeId === r.id ? theme.primaryContainer : theme.surfaceContainer,
              color: snap.runeId === r.id ? theme.onPrimaryContainer : theme.onSurface,
              borderColor: snap.runeId === r.id ? theme.primary : theme.outlineVariant }}>
            <MdcCheckboxAvd state={snap.runeId === r.id ? 'checked' : 'unchecked'} size={18}
              boxColor={theme.primary} iconColor={theme.onPrimary} outlineColor={theme.onSurfaceVariant}
              ariaLabel={r.name} />
            <div className="mt-1 text-sm font-semibold">{r.name}</div>
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>{r.desc}</div>
          </button>)}
          <RButton theme={theme} onClick={() => setRuns(rollRunes())}>换一批</RButton>
        </Panel>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([
          ['scrolls', '字帖', [`已装备 ${Object.keys(snap.equips).length}`, `库存 ${snap.scrollInventory.length}`]],
          ['formation', '阵型', [BATTLE_FORMATIONS.find(f => f.id === snap.formationId)?.name ?? '锋矢阵']],
          ['recruit', '墨池', [`钻石 ${snap.resources.diamond}`, `招募 ${snap.recruits}`]],
          ['bounties', '悬赏', [`今日 ${snap.bounties.ids.length}`, `已领 ${snap.bounties.claimed.length}`]],
        ] as const).map(([id, label, tags]) => <AospRippleSurface color={ctx.rippleColor} key={id} className="rounded-3xl">
          <button type="button" onClick={() => ctx.go(id)} className="w-full rounded-3xl border p-4 text-left"
            style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainerLow, color: theme.onSurface }}>
            <div className="text-base font-bold" style={{ color: theme.primary }}>{label}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map(tg => <span key={tg} className="rounded-full border px-2 py-0.5 text-[11px] font-medium"
                style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{tg}</span>)}
            </div>
          </button>
        </AospRippleSurface>)}
      </div>
      <Panel theme={theme}>
        <div className="mb-3 text-lg font-bold">章节一览</div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {CHAPTERS.map(c => <div key={c.id} className="rounded-2xl border p-3"
            style={{ borderColor: theme.outlineVariant, backgroundColor: c.id === ch.id ? theme.secondaryContainer : theme.surfaceContainer,
              color: c.id === ch.id ? theme.onSecondaryContainer : theme.onSurface }}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold">{c.title}</div>
              <span className="rounded-full border px-2 py-0.5 text-[10px] font-mono tabular-nums"
                style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>
                {c.from}–{c.to === 9999 ? '∞' : c.to} 关
              </span>
            </div>
            <div className="mt-1 text-xs" style={{ color: theme.onSurfaceVariant }}>{c.subtitle}</div>
          </div>)}
        </div>
      </Panel>
    </div>;
  }

  // ── 兵力库 ────────────────────────────────────────────
  if (route === 'troops') {
    const s = selected !== null ? SOLDIER_DATA.find(v => v.id === selected) : null;
    return <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')}>兵力库</Title>
        <div className="flex flex-wrap gap-2">
          <Chip theme={theme} active>已解锁 {SOLDIER_DATA.filter(v => v.owned).length}/{SOLDIER_DATA.length}</Chip>
          <Chip theme={theme}>上阵 {snap.deployedIds.length}/{CONFIG.MAX_DEPLOYED}</Chip>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {activeFormations().map(f => <Chip key={f.id} theme={theme} active>{f.name}</Chip>)}
        {activeFormations().length === 0 && <Chip theme={theme}>尚未激活阵法</Chip>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SOLDIER_DATA.map(d => {
          const st = calcStats(d);
          return <AospRippleSurface color={ctx.rippleColor} key={d.id} className="rounded-3xl">
            <button type="button" onClick={() => { setSelected(d.id); setDetailOpen(true); }}
              className="w-full rounded-3xl border p-4 text-left"
              style={{ backgroundColor: d.owned ? theme.surfaceContainerLow : theme.surfaceContainer,
                borderColor: isDeployed(d.id) ? theme.primary : theme.outlineVariant,
                color: theme.onSurface, opacity: d.owned ? 1 : 0.72 }}>
              <div className="flex items-start justify-between">
                <span className="text-4xl font-black" style={{ color: isDeployed(d.id) ? theme.primary : theme.onSurface }}>{d.name}</span>
                <span className="rounded-full px-2 py-0.5 text-[11px]"
                  style={{ backgroundColor: theme.secondaryContainer, color: theme.onSecondaryContainer }}>{d.rarityLabel}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <span className="rounded-full border px-2 py-0.5 text-[10px]"
                  style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{d.type}</span>
                <span className="rounded-full border px-2 py-0.5 text-[10px]"
                  style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{d.skill}</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1 text-xs font-mono tabular-nums" style={{ color: theme.onSurfaceVariant }}>
                <span>血 {st.hp}</span><span>攻 {st.atk}</span><span>速 {st.aspd}</span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs" style={{ color: theme.onSurfaceVariant }}>
                <div className="flex items-center gap-1">
                  <span>Lv.{d.level}</span>
                  <span className="rounded-full border px-1.5 py-0 text-[10px]"
                    style={{ borderColor: theme.outlineVariant }}>升 {d.ascension}</span>
                </div>
                <span>碎片 {d.fragments}/{d.maxFragments}</span>
              </div>
              {!d.owned && <div className="mt-2 text-xs font-semibold" style={{ color: theme.primary }}>碎片集满可解锁</div>}
            </button>
          </AospRippleSurface>;
        })}
      </div>
      {detailOpen && s && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.32)' }}
          onClick={() => setDetailOpen(false)}>
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6"
            style={{ backgroundColor: theme.surfaceContainerHigh, color: theme.onSurface }}
            onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                <span className="text-6xl font-black" style={{ color: theme.primary }}>{s.name}</span>
                <div>
                  <div className="text-lg font-bold">{s.skill}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Chip theme={theme}>{s.rarityLabel}</Chip>
                    <Chip theme={theme}>{s.type}</Chip>
                  </div>
                </div>
              </div>
              <RButton theme={theme} onClick={() => setDetailOpen(false)}>关闭</RButton>
            </div>
            <p className="mt-4 text-sm" style={{ color: theme.onSurfaceVariant }}>{s.desc}</p>
            <p className="mt-1 text-sm">技能：{s.skillDesc}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {s.tags.map(t => <Chip key={t} theme={theme}>{t}</Chip>)}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Object.entries(calcStats(s)).map(([k, v]) => <Stat key={k} theme={theme} label={SOLDIER_STAT_LABEL[k] ?? k} value={v} />)}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {(() => {
                const rec = snap.equips[s.id];
                const sc = rec ? SCROLLS.find(v => v.id === rec.scrollId) : null;
                const slot = slotBonus(snap.formationId, snap.deployedIds, s.id);
                return <>
                  <Chip theme={theme} active={!!sc}>{sc ? `${sc.name} Lv.${rec?.level}` : '未装备字帖'}</Chip>
                  <Chip theme={theme}>{slot ? `阵位 ${slot.label}` : '未在阵中'}</Chip>
                  <Chip theme={theme}>{BATTLE_FORMATIONS.find(f => f.id === snap.formationId)?.name}</Chip>
                </>;
              })()}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {!s.owned && <RButton theme={theme} filled onClick={() => act(prog.unlockSoldier(s.id))}>解锁（{s.maxFragments} 碎片）</RButton>}
              {s.owned && <RButton theme={theme} filled onClick={() => act(prog.upgradeSoldier(s.id))}>升级（{getUpgradeCost(s)} 碎片）</RButton>}
              {s.owned && <RButton theme={theme} onClick={() => act(prog.toggleDeploy(s.id))}>{isDeployed(s.id) ? '撤下' : '上阵'}</RButton>}
              {s.owned && <RButton theme={theme} onClick={() => { setDetailOpen(false); ctx.go('scrolls'); }}>去字帖页</RButton>}
              {s.owned && <RButton theme={theme} onClick={() => {
                const c = prog.canAscend(s.id);
                if (!c.ok) { ctx.toast(c.message); return; }
                game.currentSoldierId = s.id; notify();
                ctx.setBattleMode('ascend'); ctx.setBattleLevel(s.ascension + 2); ctx.go('battle');
                setDetailOpen(false);
              }}>飞升挑战</RButton>}
            </div>
          </div>
        </div>
      )}
    </div>;
  }

  // ── 总部 ──────────────────────────────────────────────
  if (route === 'hq') {
    const c = snap.headquarters.camp;
    const ctxA = achievementContext();
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub="大本营、阵法与战绩">总部</Title>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel theme={theme} className="space-y-3">
          <div className="text-lg font-bold">大本营 Lv.{c.level}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat theme={theme} label="三字总血" value={c.maxHp} />
            <Stat theme={theme} label="蓝量上限" value={c.maxMana} />
            <Stat theme={theme} label="每级 +HP" value={c.hpPerLevel} />
            <Stat theme={theme} label="每级 +蓝" value={c.manaPerLevel} />
          </div>
          <RButton theme={theme} filled onClick={() => act(prog.upgradeCamp())}>
            升级大本营（{CONFIG.CAMP_UPGRADE_GOLD + (c.level - 1) * 40} 金 + {c.level * CONFIG.CAMP_UPGRADE_EXP_PER_LEVEL} 经验）
          </RButton>
        </Panel>
        <Panel theme={theme} className="space-y-2">
          <div className="text-lg font-bold">战绩</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat theme={theme} label="胜 / 负" value={`${snap.stats.wins}/${snap.stats.losses}`} />
            <Stat theme={theme} label="累计出兵" value={snap.stats.deployedUnits} />
            <Stat theme={theme} label="战术使用" value={snap.stats.tacticsUsed} />
            <Stat theme={theme} label="战场事件" value={snap.stats.eventsSeen} />
            <Stat theme={theme} label="试炼最佳" value={snap.trialBest} />
            <Stat theme={theme} label="竞技胜场" value={snap.arenaWins} />
          </div>
        </Panel>
      </div>
      <Panel theme={theme}>
        <div className="mb-3 text-lg font-bold">阵法（羁绊）</div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {FORMATIONS.map(f => {
            const on = activeFormations().some(a => a.id === f.id);
            return <div key={f.id} className="rounded-2xl border p-3"
              style={{ borderColor: on ? theme.primary : theme.outlineVariant,
                backgroundColor: on ? theme.primaryContainer : theme.surfaceContainer,
                color: on ? theme.onPrimaryContainer : theme.onSurface }}>
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold">{f.name}</div>
                {on && <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: theme.primary, color: theme.onPrimary }}>已激活</span>}
              </div>
              <div className="mt-1 text-xs" style={{ color: theme.onSurfaceVariant }}>{f.desc}</div>
            </div>;
          })}
        </div>
      </Panel>
      <Panel theme={theme}>
        <div className="mb-3 text-lg font-bold">成就 {snap.achievements.length}/{ACHIEVEMENTS.length}</div>
        <div className="flex flex-wrap gap-2">
          {ACHIEVEMENTS.map(a => <Chip key={a.id} theme={theme} active={snap.achievements.includes(a.id)} title={a.desc}>
            {a.name} — {a.desc}
          </Chip>)}
        </div>
        <div className="mt-3 text-xs" style={{ color: theme.onSurfaceVariant }}>当前阵法激活数 {ctxA.formationsActive}</div>
      </Panel>
    </div>;
  }

  // ── 商店 ──────────────────────────────────────────────
  if (route === 'shop') {
    if (!snap.shopOffers.length) { prog.refreshShop(true); }
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub="金币购买兵种碎片，刷新货架 60 金">商店</Title>
      {/* 花钱的地方把数字做主：中文标签小、数额用 numeric 字体 + tabular-nums 放大，
          解决汉字与拉丁数字混排视觉不等高，也让「还剩多少 / 花多少」一眼可见 */}
      <div className="flex flex-wrap items-center gap-3">
        <RButton theme={theme} onClick={() => act(prog.refreshShop())}>刷新货架（
          <span style={{ fontFamily: ctx.decor.font('numeric'), fontVariantNumeric: 'tabular-nums',
            fontWeight: 800, fontSize: 16 }}>60</span> 金）</RButton>
        <div data-gold-balance className="flex items-center gap-2 rounded-full border px-4 py-1.5"
          style={{ backgroundColor: theme.primaryContainer, borderColor: theme.outlineVariant }}>
          <span className="text-xs font-medium" style={{ color: theme.onPrimaryContainer }}>金币</span>
          <span style={{ color: theme.onPrimaryContainer, fontFamily: ctx.decor.font('numeric'),
            fontVariantNumeric: 'tabular-nums', fontSize: 20, fontWeight: 800, lineHeight: 1 }}>{snap.resources.gold}</span>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {snap.shopOffers.map((o, i) => {
          const s = SOLDIER_DATA.find(v => v.id === o.soldierId);
          return <Panel key={i} theme={theme} className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="text-4xl font-black" style={{ color: theme.primary }}>{s?.name}</span>
              <span className="text-sm" style={{ color: theme.onSurfaceVariant }}>碎片
                <span style={{ fontFamily: ctx.decor.font('numeric'), fontVariantNumeric: 'tabular-nums',
                  fontWeight: 700 }}> ×{o.amount}</span></span>
            </div>
            <div className="flex flex-wrap gap-1">
              {s?.rarityLabel && <Chip theme={theme}>{s.rarityLabel}</Chip>}
              {s?.type && <Chip theme={theme}>{s.type}</Chip>}
            </div>
            <div className="flex justify-center">
              <RButton theme={theme} filled onClick={() => act(prog.buyOffer(i))}>
                <span style={{ fontFamily: ctx.decor.font('numeric'), fontVariantNumeric: 'tabular-nums',
                  fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em' }}>{o.goldCost}</span>
                <span className="text-xs font-semibold" style={{ marginLeft: 4 }}>金</span>
              </RButton>
            </div>
          </Panel>;
        })}
        {!snap.shopOffers.length && <div className="text-sm" style={{ color: theme.onSurfaceVariant }}>货架已空，点击“刷新货架”补货</div>}
      </div>
    </div>;
  }

  // ── 试炼 / 竞技场 ─────────────────────────────────────
  if (route === 'trial' || route === 'arena') {
    const trial = route === 'trial';
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub={trial ? '无尽波次，越往后敌军越密' : '与自己的上阵阵容镜像对战'}>
        {trial ? '无尽试炼' : '镜中竞技'}
      </Title>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel theme={theme} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-lg font-bold">{trial ? '最佳波次' : '竞技胜场'}</div>
            <InfoButton ctx={ctx} label="模式说明"
              text={trial ? '每波敌军数量与属性随波次递增，大本营三字尽失即结算。' : '敌方使用你当前上阵的 6 字阵容，属性按难度缩放。'} />
          </div>
          <div className="text-5xl font-black" style={{ color: theme.primary }}>{trial ? snap.trialBest : snap.arenaWins}</div>
          <RButton theme={theme} filled onClick={() => {
            ctx.setBattleMode(trial ? 'trial' : 'arena');
            ctx.setBattleLevel(trial ? 1 : snap.maxUnlockedLevel);
            ctx.go('battle');
          }}>{trial ? '开始试炼' : '进入竞技场'}</RButton>
        </Panel>
        <Panel theme={theme} className="space-y-2">
          <div className="text-lg font-bold">战术指令一览</div>
          {TACTICS.map(t => <div key={t.id} className="flex items-center justify-between gap-2 rounded-2xl px-3 py-2"
            style={{ backgroundColor: theme.surfaceContainer }}>
            <div>
              <span className="text-sm font-semibold">{t.name}</span>
              <span className="ml-2 text-xs" style={{ color: theme.onSurfaceVariant }}>{t.desc}</span>
            </div>
            <Chip theme={theme}>{t.cost} 蓝</Chip>
          </div>)}
        </Panel>
      </div>
      <Panel theme={theme}>
        <div className="mb-3 text-lg font-bold">战场事件</div>
        <div className="flex flex-wrap gap-2">
          {BATTLE_EVENTS.map(e => <Chip key={e.kind} theme={theme}>{e.name}：{e.desc}</Chip>)}
        </div>
      </Panel>
    </div>;
  }

  // ── 图鉴 ──────────────────────────────────────────────
  if (route === 'codex') {
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')}>图鉴</Title>
      <Panel theme={theme}>
        <div className="mb-3 text-lg font-bold">兵种 {SOLDIER_DATA.length} 字</div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {SOLDIER_DATA.map(s => <div key={s.id} className="rounded-2xl border p-3"
            style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainer }}>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-black"
                style={{ color: s.owned ? theme.primary : theme.onSurfaceVariant,
                  fontFamily: ctx.decor.font('glyph') }}>{s.name}</span>
              <Chip theme={theme}>{s.rarityLabel}</Chip>
              <Chip theme={theme}>{s.skill}</Chip>
            </div>
            <div className="mt-1.5 text-xs" style={{ color: theme.onSurfaceVariant }}>{s.skillDesc}</div>
          </div>)}
        </div>
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel theme={theme}><div className="mb-2 text-lg font-bold">符文</div>
          <div className="space-y-1">{RUNES.map(r => <div key={r.id} className="text-sm" style={{ color: theme.onSurfaceVariant }}>{r.name}：{r.desc}</div>)}</div>
        </Panel>
        <Panel theme={theme}><div className="mb-2 text-lg font-bold">阵法</div>
          <div className="space-y-1">{FORMATIONS.map(f => <div key={f.id} className="text-sm" style={{ color: theme.onSurfaceVariant }}>{f.name}：{f.desc}</div>)}</div>
        </Panel>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel theme={theme}><div className="mb-2 text-lg font-bold">关卡词缀 {AFFIXES.length}</div>
          <div className="space-y-1.5">{AFFIXES.map(a => <div key={a.id} className="flex flex-wrap items-center gap-1.5 text-sm" style={{ color: theme.onSurfaceVariant }}>
            <span className="font-medium" style={{ color: theme.onSurface }}>{a.name}</span>
            <span className="rounded-full border px-2 py-0 text-[10px]" style={{ borderColor: theme.outlineVariant }}>{AFFIX_TARGET_LABEL[a.target] ?? a.target}</span>
            <span className="text-xs">{a.desc}</span></div>)}</div>
        </Panel>
        <Panel theme={theme}><div className="mb-2 text-lg font-bold">字帖 {SCROLLS.length} 卷</div>
          <div className="space-y-1">{SCROLLS.map(sc => <div key={sc.id} className="text-sm" style={{ color: theme.onSurfaceVariant }}>
            {sc.name}：{sc.desc}（锻造 {sc.forgeGold} 金 + {sc.forgeFragments} 碎片）</div>)}</div>
        </Panel>
        <Panel theme={theme}><div className="mb-2 text-lg font-bold">阵型 {BATTLE_FORMATIONS.length}</div>
          <div className="space-y-1">{BATTLE_FORMATIONS.map(f => <div key={f.id} className="text-sm" style={{ color: theme.onSurfaceVariant }}>{f.name}：{f.desc}</div>)}</div>
        </Panel>
        <Panel theme={theme}><div className="mb-2 text-lg font-bold">悬赏 / 拓展成就</div>
          <div className="space-y-1">{BOUNTY_POOL.map(b => <div key={b.id} className="text-sm" style={{ color: theme.onSurfaceVariant }}>
            {b.label} → {b.reward.gold} 金 + {b.reward.diamond} 钻</div>)}</div>
          <div className="mt-3 flex flex-wrap gap-2">{EXPANSION_ACHIEVEMENTS.map(a =>
            <Chip key={a.id} theme={theme} active={snap.achievements.includes(a.id)} title={a.desc}>{a.name}</Chip>)}</div>
        </Panel>
      </div>

      {/* 字理新编：五行 / 合字 / 九宫地形 的玩法口径与全部表 */}
      <Panel theme={theme} className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="text-lg font-bold" style={{ fontFamily: ctx.decor.font('display') }}>字理新编</div>
            <Chip theme={theme}>五行</Chip>
            <Chip theme={theme}>合字</Chip>
            <Chip theme={theme}>九宫</Chip>
          </div>
          <InfoButton ctx={ctx} label="字理设计说明"
            text="笔画与结构按通用规范核对，五行按字义做游戏化归类；合字谱只收真实汉字。" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-sm font-bold">五行相生相克</div>
              <InfoButton ctx={ctx} label="五行规则"
                text={`相生：木→火→土→金→水→木；相克：木→土→水→火→金→木。克制伤害 ×1.18；相生链每多一字 +${Math.round(GENERATE_BONUS.perLink * 100)}%（最多 ${GENERATE_BONUS.maxLinks} 段），题铭期间再 ×1.2。`} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WU_XING.map(a => <Chip key={a} theme={theme} title={WU_XING.map(b => `${a}${wuXingRelation(a, b) === 'overcome' ? '克' : wuXingRelation(a, b) === 'generate' ? '生' : '平'}${b}`).join('  ')}>{a}</Chip>)}
            </div>
          </div>
          <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-sm font-bold">九宫地形 {TERRAINS.length} 种</div>
              <InfoButton ctx={ctx} label="地形规则"
                text={`同关稳定，“地貌迁移”事件重排；字形结构对上地形亲和时攻击再 ×${STRUCTURE_BONUS.atk}。`} />
            </div>
            <div className="space-y-1">{TERRAINS.map(t => <div key={t.id} className="text-xs"
              style={{ color: theme.onSurfaceVariant }}>{t.name}：{t.desc}</div>)}</div>
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="text-sm font-bold">合字谱 {FUSION_RECIPES.length} 式</div>
            <InfoButton ctx={ctx} label="合字规则"
              text="使用“合字”战术合成带“合文”技能的合体字；一阶字可与字根破境合成二阶“森/焱/晶/焚”；无配方时改为“拆字为锋”，全军攻速 +25%。" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FUSION_RECIPES.map(r => <Chip key={`${r.left}${r.right}${r.result}`} theme={theme} active={r.tier === 2}
              title={`${r.method}，${r.note}${r.ordered ? '（有序，按左右落点）' : ''}${r.tier === 2 ? '（二阶破境）' : ''}`}>
              {r.left} + {r.right} → {r.result}（{r.tier === 2 ? '二阶' : r.method}）</Chip>)}
          </div>
        </div>
        <div>
          <div className="mb-2 text-sm font-bold">成语连阵 {IDIOM_SYNERGIES.length} 组</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {IDIOM_SYNERGIES.map(id => <div key={id.id} className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
              <div className="text-sm font-bold" style={{ color: theme.primary }}>{id.name}</div>
              <div className="mt-0.5 text-[11px] font-mono" style={{ color: theme.onSurface }}>
                {id.chars.join(' + ')}
              </div>
              <div className="mt-1 text-[11px]" style={{ color: theme.onSurfaceVariant }}>{id.desc}</div>
            </div>)}
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold">偏旁连横</div>
              <InfoButton ctx={ctx} label="偏旁连横规则"
                text={`同部首己方字在 ${RADICAL_BONUS.radius} 半径内连成链，每多一字伤害 +${Math.round(RADICAL_BONUS.perLink * 100)}%（最多 ${RADICAL_BONUS.maxLinks} 段）。`} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <Chip theme={theme}>半径 {RADICAL_BONUS.radius}</Chip>
              <Chip theme={theme}>每字 +{Math.round(RADICAL_BONUS.perLink * 100)}%</Chip>
              <Chip theme={theme}>上限 {RADICAL_BONUS.maxLinks} 段</Chip>
            </div>
          </div>
          <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold">笔画笔势</div>
              <InfoButton ctx={ctx} label="笔势规则"
                text={`按笔画连续递增（行笔）或递减（收锋）落子 ${TEMPO_BONUS.threshold} 次成势，同画打断。行笔攻速 ×${TEMPO_BONUS.upAspd}、移速 ×${TEMPO_BONUS.upMs}；收锋攻击 ×${TEMPO_BONUS.downAtk}、暴击率 +${TEMPO_BONUS.downCrit}，持续 10 秒。`} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <Chip theme={theme}>连落 {TEMPO_BONUS.threshold} 次</Chip>
              <Chip theme={theme}>行笔加速</Chip>
              <Chip theme={theme}>收锋增伤</Chip>
            </div>
          </div>
          <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-sm font-bold">合体字档案 {FUSION_GLYPHS.length} 字</div>
              <InfoButton ctx={ctx} label="合体字说明" text="合体字自带五行、结构与部首，同样参与相克、相生链、地形与同旁链。" />
            </div>
            <div className="flex flex-wrap gap-1">
              {FUSION_GLYPHS.map(g => <Chip key={g.char} theme={theme}
                title={`${g.strokes} 画，${g.structure}，${g.element}，部首 ${g.radical}；${g.origin}`}>
                {g.char}</Chip>)}
            </div>
          </div>
        </div>
        <div>
          <div className="mb-2 text-sm font-bold">字形档案 {GLYPH_PROFILES.length} 字</div>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {GLYPH_PROFILES.map(g => <div key={g.char} className="flex items-start gap-2.5 rounded-xl px-2.5 py-2"
              style={{ backgroundColor: theme.surfaceContainer }}>
              <span className="text-lg font-black" style={{ color: theme.primary,
                fontFamily: ctx.decor.font('glyph') }}>{g.char}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap gap-1">
                  <span className="rounded-full border px-1.5 py-0 text-[10px]" style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{g.strokes}画</span>
                  <span className="rounded-full border px-1.5 py-0 text-[10px]" style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{g.structure}</span>
                  <span className="rounded-full border px-1.5 py-0 text-[10px]" style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{g.element}</span>
                  <span className="rounded-full border px-1.5 py-0 text-[10px]" style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{g.radical}部</span>
                </div>
                <div className="mt-1 text-[11px]" style={{ color: theme.onSurfaceVariant }}>{g.origin}</div>
              </div>
            </div>)}
          </div>
        </div>
        <div className="rounded-2xl p-3" style={{ backgroundColor: theme.tertiaryContainer }}>
          <div className="mb-2 text-sm font-bold" style={{ color: theme.onTertiaryContainer }}>字理阅历</div>
          <div className="flex flex-wrap gap-1.5">
            {[
              `合字 ${snap.innovation?.fusions ?? 0} 次`,
              `合体字 ${snap.innovation?.fusionChars?.join('、') || '暂无'}`,
              `地形 ${(snap.innovation?.terrainsSeen ?? []).length}/${TERRAINS.length}`,
              `相克 ${snap.innovation?.elementalStrikes ?? 0} 次`,
              `最长同旁 ${snap.innovation?.radicalBest ?? 0} 字`,
              `最长相生 ${snap.innovation?.generateBest ?? 0} 字`,
              `成势 ${snap.innovation?.tempoChains ?? 0} 次`,
            ].map(item => <span key={item} className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              style={{ borderColor: theme.onTertiaryContainer + '44', color: theme.onTertiaryContainer }}>{item}</span>)}
          </div>
        </div>
      </Panel>
    </div>;
  }

  // ── 设置 ──────────────────────────────────────────────
  if (route === 'settings') {
    const sp = {
      mode: ctx.config.mode,
      waveColor: ctx.rippleColor,
      sparkleColor: { r: 1, g: 1, b: 1, a: ctx.config.sparkleAlpha },
      sparkleStrength: ctx.config.sparkleStrength,
      distortionStrength: ctx.config.distortionStrength,
      systemUiShape: ctx.config.systemUiShape,
      speedMultiplier: ctx.config.speedMultiplier,
      densityScale: ctx.config.densityScale,
      accentHex: theme.primary, onPrimaryHex: theme.onPrimary,
    };
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')}>设置</Title>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel theme={theme} className="space-y-5">
          <div className="text-lg font-bold">战斗偏好</div>
          <AospExpressiveSlider label="难度" value={snap.settings.difficulty} min={1} max={5} step={1}
            unit="级" compact accentHex={theme.primary} theme={theme}
            onChange={v => act(prog.updateSettings({ difficulty: v }))} />
          <AospExpressiveSlider label="战斗速度" value={snap.settings.battleSpeed} min={0.5} max={3} step={0.5}
            unit="×" compact accentHex={theme.primary} theme={theme}
            onChange={v => act(prog.updateSettings({ battleSpeed: v }))} />
          <div className="space-y-3">
            {([
              ['autoDeploy', '自动部署', '蓝量充足时自动按手牌顺序落子'],
              ['sound', '音效', '战斗节奏提示音'],
              ['reduceMotion', '减少动效', '关闭战场闪烁、落子虚线与特效动效'],
            ] as const).map(([k, label, hint]) => <div key={k} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <div className="text-sm font-semibold">{label}</div>
                <InfoButton ctx={ctx} label={`${label}说明`} text={hint} />
              </div>
              <AospExpressiveSwitch checked={snap.settings[k]} onChange={v => act(prog.updateSettings({ [k]: v }))}
                ariaLabel={label} showIcons {...sp} />
            </div>)}
          </div>
        </Panel>
        <Panel theme={theme} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-lg font-bold">主题色彩</div>
            <InfoButton ctx={ctx} label="主题说明" text="在“动态取色”页可切换 10 套色彩方案或上传图片自动取色。" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip theme={theme}>种子 {theme.seedHex}</Chip>
            <Chip theme={theme}>方案 {theme.variant}</Chip>
            <Chip theme={theme}>H {Math.round(theme.hct.hue)}°</Chip>
            <Chip theme={theme}>C {Math.round(theme.hct.chroma)}</Chip>
            <Chip theme={theme}>T {Math.round(theme.hct.tone)}</Chip>
          </div>
          <RButton theme={theme} onClick={() => ctx.go('theme')}>前往取色</RButton>
        </Panel>
      </div>

      {/* 战斗特效：发箭等真实攻击的可视化；与“减少动效”联动 */}
      <Panel theme={theme} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <div className="text-lg font-bold" style={{ fontFamily: ctx.decor.font('display') }}>战斗特效</div>
            <InfoButton ctx={ctx} label="战斗特效说明"
              text="包含箭矢、法术弹、炮弹、斩击、击杀爆散、连斩横幅与冲击波；跟随当前配色，开启“减少动效”时自动关闭。" />
          </div>
          <AospExpressiveSwitch checked={ctx.fxEnabled && !snap.settings.reduceMotion}
            onChange={v => ctx.setFxEnabled(v)} ariaLabel="战斗特效开关" showIcons {...sp} />
        </div>
        <RButton theme={theme} onClick={() => ctx.go('battle')}>进入战场看效果</RButton>
      </Panel>

      {/* 动效与反馈：界面动效 / 触感 / 即时演示，统一受“减少动效”接管 */}
      <Panel theme={theme} className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-lg font-bold" style={{ fontFamily: ctx.decor.font('display') }}>动效与反馈</div>
          <InfoButton ctx={ctx} label="动效与反馈说明"
            text="覆盖路由入场、抽屉进出、按压回弹与暴击微震；触感反馈仅在设备支持且开启时触发。" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            ['界面动效开关', '界面动效', '路由、抽屉、提示与按压反馈', ctx.motion.enabled, ctx.motion.setEnabled],
            ['触感反馈开关', '触感反馈', '落子、战术与导航时的轻微震动', ctx.motion.hapticOn, ctx.motion.setHapticOn],
          ] as const).map(([aria, label, hint, checked, set]) => <div key={aria}
            className="flex items-center justify-between gap-3 rounded-2xl p-3"
            style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="flex items-center gap-1.5">
              <div className="text-sm font-semibold">{label}</div>
              <InfoButton ctx={ctx} label={`${label}说明`} text={hint} />
            </div>
            <AospExpressiveSwitch checked={checked} onChange={set}
              ariaLabel={aria} showIcons {...sp} />
          </div>)}
        </div>
        <div ref={demoSq.rowRef} data-squeeze-row="demo" className="flex flex-wrap gap-2">
          {([['press', '按压'], ['success', '成功回弹'], ['shake', '无效抖动']] as const)
            .map(([scene, label], i) => <AospRippleSurface key={scene} className="rounded-full" color={ctx.rippleColor}
              style={{ width: `calc(108px + ${demoSq.deltas[i]?.toFixed(2) ?? '0'}px)` }}>
              <button type="button" data-motion-demo={scene}
                onClick={e => playScene(e.currentTarget, scene, ctx.motion.active)}
                onPointerDown={() => demoSq.down(i)} onPointerUp={() => demoSq.up(i)}
                onPointerCancel={() => demoSq.up(i)} onPointerLeave={() => demoSq.up(i)}
                className="min-h-10 w-full rounded-full border px-3 text-xs font-semibold"
                style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainer,
                  color: theme.onSurface }}>
                {label}
              </button>
            </AospRippleSurface>)}
        </div>
        {snap.settings.reduceMotion && <div className="rounded-2xl p-3 text-xs"
          style={{ backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer }}>
          已开启“减少动效”，界面动效、战斗特效与触感均已暂停。
        </div>}
      </Panel>

      {/* 字体装点：文字游戏专属，3 套混搭 + 关闭；未就绪字体自动回退系统栈 */}
      <Panel theme={theme} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <div className="text-lg font-bold" style={{ fontFamily: ctx.decor.font('display') }}>字体装点</div>
            <InfoButton ctx={ctx} label="字体装点说明"
              text="仅用于品牌、标题、题铭、汉字兵种与数值；正文与按钮保留系统字体。未就绪的在线字体会自动回退。" />
          </div>
          <Chip theme={theme}>已就绪 {ctx.decor.ready.length} 款</Chip>
        </div>
        <div className="flex flex-wrap gap-2">
          {([{ id: 'off', label: '关闭装点', desc: '系统字体' } as const, ...DECOR_MIXES]
            .map(m => <AospRippleSurface key={m.id} className="rounded-2xl" color={ctx.rippleColor}>
              <button type="button" onClick={() => ctx.decor.setPreset(m.id)}
                aria-pressed={ctx.decor.preset === m.id}
                className="flex min-h-12 flex-col items-start gap-0.5 rounded-2xl border px-3 py-2 text-left"
                style={{ backgroundColor: ctx.decor.preset === m.id ? theme.secondaryContainer : theme.surfaceContainer,
                  borderColor: ctx.decor.preset === m.id ? theme.primary : theme.outlineVariant,
                  color: ctx.decor.preset === m.id ? theme.onSecondaryContainer : theme.onSurface }}>
                <span className="text-sm font-semibold">{m.label}</span>
                <span className="text-[11px]" style={{ color: theme.onSurfaceVariant }}>{m.desc}</span>
              </button>
            </AospRippleSurface>))}
        </div>
        {/* 同一句话用不同角色渲染，直观看到混搭（不是一款刷满全屏） */}
        {ctx.decor.mix && <div className="grid gap-2 sm:grid-cols-3">
          {([['brand', '品牌'], ['display', '标题'], ['verse', '题铭'],
             ['glyph', '汉字兵种'], ['numeric', '数值'], ['seal', '印章短标签']] as const)
            .map(([role, label]) => <div key={role} className="rounded-2xl p-3"
              style={{ backgroundColor: theme.surfaceContainerLow }}>
              <div className="text-[10px]" style={{ color: theme.onSurfaceVariant }}>{label}</div>
              <div className="mt-1 truncate text-lg"
                style={{ color: theme.onSurface, fontFamily: ctx.decor.stack(role) }}>
                {role === 'numeric' ? '5 → 40 步' : role === 'seal' ? '大吉' : '一字一兵'}
              </div>
            </div>)}
        </div>}
      </Panel>
    </div>;
  }

  // ── 取色（AmbientBackdrop 由 App 常驻渲染，这里只做引导与状态）──
  if (route === 'theme') {
    return <div className="space-y-6">
      <div className="flex items-start justify-between gap-2">
        <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')}>动态取色</Title>
        <InfoButton ctx={ctx} label="动态取色说明"
          text="可选内置壁纸或上传图片自动提取主题色，支持 10 套色彩方案、模糊与压暗调节及对比度预览。" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Chip theme={theme} active>当前 {theme.variant}</Chip>
        <Chip theme={theme}>种子 {theme.seedHex}</Chip>
        <Chip theme={theme}>{theme.isDark ? '暗色' : '明色'}</Chip>
      </div>
    </div>;
  }

  return <div className="text-sm" style={{ color: theme.onSurfaceVariant }}>参数 {String(arg)}</div>;
}
