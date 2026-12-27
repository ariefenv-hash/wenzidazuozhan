/**
 * 游戏各屏。全部视觉只使用 Tailwind 原子类 + M3ThemeTokens 内联样式（实验田口径），
 * 交互控件一律来自 src/drop-in：AospRippleSurface / AospExpressiveSlider /
 * AospExpressiveSwitch / MdcCheckboxAvd / WavyCircularDemo / WavyProgressDemo。
 */
import { useState } from 'react';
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

export function GameScreens({ ctx, route, arg }: { ctx: AppCtx; route: Route; arg: unknown }) {
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  const { theme } = ctx;
  const [selected, setSelected] = useState<number | null>(null);
  const [runs, setRuns] = useState(() => rollRunes());
  const [detailOpen, setDetailOpen] = useState(false);

  /** 动效演示行：3 项整排联动挤压，演示的正是「压缩形变」而非内容缩小 */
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
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub={`${ch.title} · ${ch.subtitle}`}>出征 · {levelTitle(lvl)}</Title>
      <p className="text-sm italic" style={{ color: theme.onSurfaceVariant }}>{ch.flavor}</p>
      <div className="grid gap-5 lg:grid-cols-12">
        <Panel theme={theme} className="min-w-0 lg:col-span-7 space-y-5">
          <div className="rounded-2xl p-5" style={{ backgroundColor: theme.surfaceContainerLowest }}>
            <div className="text-xs font-mono"
              style={{ color: theme.onSurfaceVariant, fontFamily: ctx.decor.font('numeric') }}>CH.{ch.id} · {ch.subtitle}</div>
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
                尚未上阵士兵，去「兵力库」组建你的六字阵容</span>}
              {activeFormations().map(f => <Chip key={f.id} theme={theme} active>{f.name}</Chip>)}
            </div>
          </div>
          <div className="rounded-2xl p-4" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-bold">本关词缀</span>
              <span className="text-xs font-mono" style={{ color: theme.onSurfaceVariant }}>稳定 · 随关卡变化</span>
            </div>
            <AffixChips ctx={ctx} ids={affixesForLevel(lvl, 'campaign').map(a => a.id)} />
          </div>
          <div className="rounded-2xl p-4" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-bold">九宫地形</span>
              <span className="text-xs font-mono" style={{ color: theme.onSurfaceVariant }}>同关稳定 · 地貌迁移事件会重排</span>
            </div>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {[...new Set(rollTerrainLayout(lvl, 'campaign').map(c => c.id))].map(id => {
                const t = TERRAINS.find(v => v.id === id)!;
                return <Chip key={id} theme={theme} title={t.desc}>{t.name}：{t.desc}</Chip>;
              })}
            </div>
            <p className="text-xs" style={{ color: theme.onSurfaceVariant }}>
              {TERRAIN_GRID}×{TERRAIN_GRID} 格，字落入对应地形才生效；本关含 {terrainSummary(rollTerrainLayout(lvl, 'campaign'))}。
            </p>
            <p className="mt-1.5 text-[11px]" style={{ color: theme.onSurfaceVariant }}>
              落子按笔画连续递增 / 递减 {TEMPO_BONUS.threshold} 次成笔势；同部首的字相邻连横可叠伤害。手牌角标即笔画数。
            </p>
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
          <div className="text-lg font-bold">战前符文 · 三选一</div>
          <p className="text-xs" style={{ color: theme.onSurfaceVariant }}>选定后本场战斗生效，可随时更换</p>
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
          ['scrolls', '字帖', `已装备 ${Object.keys(snap.equips).length} · 库存 ${snap.scrollInventory.length}`],
          ['formation', '阵型', BATTLE_FORMATIONS.find(f => f.id === snap.formationId)?.name ?? '锋矢阵'],
          ['recruit', '墨池', `钻石 ${snap.resources.diamond} · 招募 ${snap.recruits} 次`],
          ['bounties', '悬赏', `今日 ${snap.bounties.ids.length} 条 · 已领 ${snap.bounties.claimed.length}`],
        ] as const).map(([id, label, sub]) => <AospRippleSurface color={ctx.rippleColor} key={id} className="rounded-3xl">
          <button type="button" onClick={() => ctx.go(id)} className="w-full rounded-3xl border p-4 text-left"
            style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainerLow, color: theme.onSurface }}>
            <div className="text-base font-bold" style={{ color: theme.primary }}>{label}</div>
            <div className="mt-1 text-xs" style={{ color: theme.onSurfaceVariant }}>{sub}</div>
          </button>
        </AospRippleSurface>)}
      </div>
      <Panel theme={theme}>
        <div className="mb-3 text-lg font-bold">章节一览</div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {CHAPTERS.map(c => <div key={c.id} className="rounded-2xl border p-3"
            style={{ borderColor: theme.outlineVariant, backgroundColor: c.id === ch.id ? theme.secondaryContainer : theme.surfaceContainer,
              color: c.id === ch.id ? theme.onSecondaryContainer : theme.onSurface }}>
            <div className="text-sm font-bold">{c.title}</div>
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>{c.from}–{c.to === 9999 ? '∞' : c.to} 关 · {c.subtitle}</div>
          </div>)}
        </div>
      </Panel>
    </div>;
  }

  // ── 兵力库 ────────────────────────────────────────────
  if (route === 'troops') {
    const s = selected !== null ? SOLDIER_DATA.find(v => v.id === selected) : null;
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub={`已解锁 ${SOLDIER_DATA.filter(v => v.owned).length}/${SOLDIER_DATA.length} · 上阵 ${snap.deployedIds.length}/${CONFIG.MAX_DEPLOYED}`}>兵力库</Title>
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
              <div className="mt-1 text-xs" style={{ color: theme.onSurfaceVariant }}>{d.type} · {d.skill}</div>
              <div className="mt-3 grid grid-cols-3 gap-1 text-xs font-mono" style={{ color: theme.onSurfaceVariant }}>
                <span>HP {st.hp}</span><span>ATK {st.atk}</span><span>SPD {st.aspd}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs" style={{ color: theme.onSurfaceVariant }}>
                <span>Lv.{d.level} · 飞升 {d.ascension}</span>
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
                  <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>{s.rarityLabel} · {s.type}</div>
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
              {Object.entries(calcStats(s)).map(([k, v]) => <Stat key={k} theme={theme} label={k} value={v} />)}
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
              <div className="text-sm font-bold">{f.name} {on ? '· 已激活' : ''}</div>
              <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>{f.desc}</div>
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
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>{s?.rarityLabel} · {s?.type}</div>
            <div className="flex justify-center">
              <RButton theme={theme} filled onClick={() => act(prog.buyOffer(i))}>
                <span style={{ fontFamily: ctx.decor.font('numeric'), fontVariantNumeric: 'tabular-nums',
                  fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em' }}>{o.goldCost}</span>
                <span className="text-xs font-semibold" style={{ marginLeft: 4 }}>金</span>
              </RButton>
            </div>
          </Panel>;
        })}
        {!snap.shopOffers.length && <div className="text-sm" style={{ color: theme.onSurfaceVariant }}>货架已空，点「刷新货架」补货</div>}
      </div>
    </div>;
  }

  // ── 试炼 / 竞技场 ─────────────────────────────────────
  if (route === 'trial' || route === 'arena') {
    const trial = route === 'trial';
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub={trial ? '无尽波次，越往后敌军越密' : '与自己的上阵阵容镜像对战'}>
        {trial ? '试炼 · 无尽笔墨' : '竞技场 · 镜中对决'}
      </Title>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel theme={theme} className="space-y-3">
          <div className="text-lg font-bold">{trial ? '最佳波次' : '竞技胜场'}</div>
          <div className="text-5xl font-black" style={{ color: theme.primary }}>{trial ? snap.trialBest : snap.arenaWins}</div>
          <p className="text-sm" style={{ color: theme.onSurfaceVariant }}>
            {trial ? '每波敌军数量与属性随波次递增，撑不住时大本营三字尽失即结算。' : '敌方使用你当前上阵的 6 字阵容，属性按难度缩放。'}
          </p>
          <RButton theme={theme} filled onClick={() => {
            ctx.setBattleMode(trial ? 'trial' : 'arena');
            ctx.setBattleLevel(trial ? 1 : snap.maxUnlockedLevel);
            ctx.go('battle');
          }}>{trial ? '开始试炼' : '进入竞技场'}</RButton>
        </Panel>
        <Panel theme={theme} className="space-y-2">
          <div className="text-lg font-bold">战术指令一览</div>
          {TACTICS.map(t => <div key={t.id} className="flex items-center justify-between rounded-2xl px-3 py-2"
            style={{ backgroundColor: theme.surfaceContainer }}>
            <span className="text-sm font-semibold">{t.name}</span>
            <span className="text-xs" style={{ color: theme.onSurfaceVariant }}>{t.desc} · {t.cost} 蓝</span>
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
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub="兵种、阵法、符文、战术、事件、词缀、字帖、阵型、悬赏全表">图鉴</Title>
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
            </div>
            <div className="mt-1 text-xs" style={{ color: theme.onSurfaceVariant }}>{s.skill} · {s.skillDesc}</div>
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
          <div className="space-y-1">{AFFIXES.map(a => <div key={a.id} className="text-sm" style={{ color: theme.onSurfaceVariant }}>
            {a.name}：{a.desc} <span className="font-mono text-xs">[{a.target}]</span></div>)}</div>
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
        <div>
          <div className="text-lg font-bold" style={{ fontFamily: ctx.decor.font('display') }}>字理新编 · 五行 / 合字 / 九宫</div>
          <p className="mt-1 text-xs" style={{ color: theme.onSurfaceVariant }}>
            D 层二创：笔画与结构按通用规范手写核对，五行是按字义做的游戏化归类（不冒充文字学考据）；
            合字谱只收真实汉字。灵感来自仓颉活字消消乐、汉字工艺、名字决斗、MarmoTD 与自走棋羁绊，
            未复制任何代码或数据表。
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 text-sm font-bold">五行相生相克</div>
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>
              相生：木→火→土→金→水→木；相克：木→土→水→火→金→木。
              克对方字时伤害 ×1.18；相生链按链长逐段叠加（每多一字
              +{Math.round(GENERATE_BONUS.perLink * 100)}%，最多 {GENERATE_BONUS.maxLinks} 段），题铭期间相生链再 ×1.2。
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {WU_XING.map(a => <Chip key={a} theme={theme} title={WU_XING.map(b => `${a}${wuXingRelation(a, b) === 'overcome' ? '克' : wuXingRelation(a, b) === 'generate' ? '生' : '·'}${b}`).join('  ')}>{a}</Chip>)}
            </div>
          </div>
          <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 text-sm font-bold">九宫地形 {TERRAINS.length} 种</div>
            <div className="space-y-1">{TERRAINS.map(t => <div key={t.id} className="text-xs"
              style={{ color: theme.onSurfaceVariant }}>{t.name}：{t.desc}</div>)}</div>
            <div className="mt-2 text-[11px]" style={{ color: theme.onSurfaceVariant }}>
              同关稳定伪随机；「地貌迁移」事件重排；落入对应格的字才吃到瞬时加成（不改血量上限）。
              主条件满足且字形结构对上该地形的亲和结构时，攻击再 ×{STRUCTURE_BONUS.atk}。
            </div>
          </div>
        </div>
        <div>
          <div className="mb-2 text-sm font-bold">合字谱 {FUSION_RECIPES.length} 式</div>
          <div className="flex flex-wrap gap-1.5">
            {FUSION_RECIPES.map(r => <Chip key={`${r.left}${r.right}${r.result}`} theme={theme}
              title={`${r.method} · ${r.note}${r.ordered ? ' · 有序，按左右落点' : ''}`}>
              {r.left} + {r.right} → {r.result}（{r.method}）</Chip>)}
          </div>
          <p className="mt-2 text-xs" style={{ color: theme.onSurfaceVariant }}>
            用「合字」战术把场上两字合成合体字（带「合文」技能）；无可合配方时改为「拆字为锋」全军攻速 +25%。
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 text-sm font-bold">偏旁连横</div>
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>
              同部首的己方字在 {RADICAL_BONUS.radius} 半径内连成链，每多一字伤害
              +{Math.round(RADICAL_BONUS.perLink * 100)}%（最多 {RADICAL_BONUS.maxLinks} 段）。
              战报标「同旁×N」，战斗屏 HUD 实时显示最长链。
            </div>
          </div>
          <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 text-sm font-bold">笔势 · 笔画节奏</div>
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>
              按笔画数连续递增（行笔）或递减（收锋）落子 {TEMPO_BONUS.threshold} 次即成势，同画为叠笔打断。
              行笔给全军攻速 ×{TEMPO_BONUS.upAspd}、移速 ×{TEMPO_BONUS.upMs}；
              收锋给攻击 ×{TEMPO_BONUS.downAtk}、暴击率 +{TEMPO_BONUS.downCrit}，持续 10 秒。
              手牌角标显示笔画数。
            </div>
          </div>
          <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainer }}>
            <div className="mb-2 text-sm font-bold">合体字档案 {FUSION_GLYPHS.length} 字</div>
            <div className="flex flex-wrap gap-1">
              {FUSION_GLYPHS.map(g => <Chip key={g.char} theme={theme}
                title={`${g.strokes} 画 · ${g.structure} · ${g.element} · 部首 ${g.radical}；${g.origin}`}>
                {g.char}</Chip>)}
            </div>
            <div className="mt-2 text-xs" style={{ color: theme.onSurfaceVariant }}>
              合体字有自己的五行 / 结构 / 部首，同样参与相克、相生链、地形与同旁链。
            </div>
          </div>
        </div>
        <div>
          <div className="mb-2 text-sm font-bold">字形档案 {GLYPH_PROFILES.length} 字</div>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {GLYPH_PROFILES.map(g => <div key={g.char} className="flex items-center gap-2 rounded-xl px-2 py-1.5"
              style={{ backgroundColor: theme.surfaceContainer }}>
              <span className="text-lg font-black" style={{ color: theme.primary,
                fontFamily: ctx.decor.font('glyph') }}>{g.char}</span>
              <span className="text-[11px]" style={{ color: theme.onSurfaceVariant }}>
                {g.strokes} 画 · {g.structure} · {g.element} · 部首 {g.radical}<br />{g.origin}
              </span>
            </div>)}
          </div>
        </div>
        <div className="rounded-2xl p-3" style={{ backgroundColor: theme.tertiaryContainer }}>
          <div className="text-sm font-bold" style={{ color: theme.onTertiaryContainer }}>字理阅历</div>
          <div className="mt-1 text-xs" style={{ color: theme.onTertiaryContainer }}>
            累计合字 {snap.innovation?.fusions ?? 0} 次 · 合体字 {snap.innovation?.fusionChars?.join('、') || '尚未合字'} ·
            地形阅历 {(snap.innovation?.terrainsSeen ?? []).length}/{TERRAINS.length} ·
            相克触发 {snap.innovation?.elementalStrikes ?? 0} 次 ·
            最长同旁 {snap.innovation?.radicalBest ?? 0} 字 / 相生 {snap.innovation?.generateBest ?? 0} 字 ·
            成势 {snap.innovation?.tempoChains ?? 0} 次
          </div>
        </div>
      </Panel>
    </div>;
  }

  // ── 设置 ──────────────────────────────────────────────
  if (route === 'settings') {
    const sp = {
      mode: ctx.config.mode,
      waveColor: { r: 0.26, g: 0.45, b: 0.9, a: ctx.config.waveAlpha } as never,
      sparkleColor: { r: 1, g: 1, b: 1, a: ctx.config.sparkleAlpha } as never,
      sparkleStrength: ctx.config.sparkleStrength,
      distortionStrength: ctx.config.distortionStrength,
      systemUiShape: ctx.config.systemUiShape,
      speedMultiplier: ctx.config.speedMultiplier,
      densityScale: ctx.config.densityScale,
      accentHex: theme.primary, onPrimaryHex: theme.onPrimary,
    };
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub="设置项全部使用实验田表达性控件">设置</Title>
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
              ['reduceMotion', '减少动效', '关闭战场闪烁与落子虚线动画（实验田组件内部动画按要求不改写）'],
            ] as const).map(([k, label, desc]) => <div key={k} className="flex items-center justify-between gap-3">
              <div><div className="text-sm font-semibold">{label}</div>
                <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>{desc}</div></div>
              <AospExpressiveSwitch checked={snap.settings[k]} onChange={v => act(prog.updateSettings({ [k]: v }))}
                ariaLabel={label} showIcons {...sp} />
            </div>)}
          </div>
        </Panel>
        <Panel theme={theme} className="space-y-3">
          <div className="text-lg font-bold">主题口径</div>
          <p className="text-sm" style={{ color: theme.onSurfaceVariant }}>
            当前种子 <span className="font-mono">{theme.seedHex}</span> · 方案 <span className="font-mono">{theme.variant}</span> ·
            H {Math.round(theme.hct.hue)}° / C {Math.round(theme.hct.chroma)} / T {Math.round(theme.hct.tone)}
          </p>
          <p className="text-sm" style={{ color: theme.onSurfaceVariant }}>
            10 套色彩方案、上传图片自动分析壁纸，都在「取色」页，由实验田 AmbientBackdrop 组件承载。
          </p>
          <RButton theme={theme} onClick={() => ctx.go('theme')}>前往取色</RButton>
        </Panel>
      </div>

      {/* 战斗特效：发箭等真实攻击的可视化；与「减少动效」联动 */}
      <Panel theme={theme} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-lg font-bold" style={{ fontFamily: ctx.decor.font('display') }}>战斗特效</div>
            <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>
              发箭 / 法术弹 / 炮弹 / 斩击 / 击杀爆散 / 连斩横幅 / 冲击波 / 攻城与事件波
            </div>
          </div>
          <AospExpressiveSwitch checked={ctx.fxEnabled && !snap.settings.reduceMotion}
            onChange={v => ctx.setFxEnabled(v)} ariaLabel="战斗特效开关" showIcons {...sp} />
        </div>
        <p className="text-sm" style={{ color: theme.onSurfaceVariant }}>
          特效只把引擎里已经结算的攻击与状态跃迁画出来，不改伤害与时序；箭矢按弓、法杖、枪、重炮等兵种分流，
          命中环与飘字取自同帧真实战报，击杀、连斩、回血、大本营受击与战场事件各有专属形态。
          颜色跟随当前明暗与配色方案，特效层不拦拖拽。开启「减少动效」时自动全关。
        </p>
        <RButton theme={theme} onClick={() => ctx.go('battle')}>进入战场看效果</RButton>
      </Panel>

      {/* 动效与反馈：界面动效 / 触感 / 即时演示，统一受「减少动效」接管 */}
      <Panel theme={theme} className="space-y-3">
        <div className="text-lg font-bold" style={{ fontFamily: ctx.decor.font('display') }}>动效与反馈</div>
        <p className="text-sm" style={{ color: theme.onSurfaceVariant }}>
          路由入场、抽屉与提示进出、按压与落字回弹、暴击微震都由一次性动画承载；
          不写 CSS 规则、不新增循环。触感反馈仅在浏览器支持且你打开时生效。
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            ['界面动效开关', '界面动效', '路由 / 抽屉 / 提示 / 按压反馈', ctx.motion.enabled, ctx.motion.setEnabled],
            ['触感反馈开关', '触感反馈', '落子 / 战术 / 导航时轻微震动', ctx.motion.hapticOn, ctx.motion.setHapticOn],
          ] as const).map(([aria, label, desc, checked, set]) => <div key={aria}
            className="flex items-center justify-between gap-3 rounded-2xl p-3"
            style={{ backgroundColor: theme.surfaceContainer }}>
            <div><div className="text-sm font-semibold">{label}</div>
              <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>{desc}</div></div>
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
                试一下 · {label}
              </button>
            </AospRippleSurface>)}
          <span className="self-center text-[11px]" style={{ color: theme.onSurfaceVariant }}>
            点按后按钮自身播放对应动效
          </span>
        </div>
        {snap.settings.reduceMotion && <div className="rounded-2xl p-3 text-xs"
          style={{ backgroundColor: theme.tertiaryContainer, color: theme.onTertiaryContainer }}>
          「减少动效」已开启：界面动效、战斗特效与微震自动全关，触感亦不触发。
        </div>}
      </Panel>

      {/* 字体装点：文字游戏专属，3 套混搭 + 关闭；未就绪字体自动回退系统栈 */}
      <Panel theme={theme} className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-lg font-bold" style={{ fontFamily: ctx.decor.font('display') }}>字体装点</div>
          <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>
            已就绪 {ctx.decor.ready.length} 款在线字体 · 未就绪自动回退
          </div>
        </div>
        <p className="text-sm" style={{ color: theme.onSurfaceVariant }}>
          只装点品牌、标题、题铭、汉字兵种与数值，正文与按钮仍走系统字体；
          字体均为 SIL OFL 1.1 免费商用，由官方 CDN 分片按需加载。
        </p>
        <div className="flex flex-wrap gap-2">
          {([{ id: 'off', label: '关闭装点', desc: '全部回退系统字体' } as const, ...DECOR_MIXES]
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
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub="10 套色彩方案 · 上传图片自动取色（QuantizerWsmeans + Score）">动态取色</Title>
      <Panel theme={theme} className="space-y-2">
        <p className="text-sm" style={{ color: theme.onSurfaceVariant }}>
          下方是实验田 <span className="font-mono">AmbientBackdrop</span> 组件本体：3 张内置壁纸、上传图片后本地
          canvas 降采样 → CIELAB Wsmeans 聚类 → Score 打分给出候选种子，选中即整站重新取色；
          另有 10 套 ThemePicker / MCU 方案卡、模糊与压暗滑条、四色预览与逐角色对比度审计。
        </p>
        <div className="flex flex-wrap gap-2">
          <Chip theme={theme} active>当前 {theme.variant}</Chip>
          <Chip theme={theme}>种子 {theme.seedHex}</Chip>
          <Chip theme={theme}>{theme.isDark ? '暗色' : '明色'}</Chip>
        </div>
      </Panel>
    </div>;
  }

  return <div className="text-sm" style={{ color: theme.onSurfaceVariant }}>参数 {String(arg)}</div>;
}
