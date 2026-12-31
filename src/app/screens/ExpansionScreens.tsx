/**
 * 第三轮拓展的四个屏：字帖 / 阵型 / 墨池招募 / 每日悬赏。
 * 视觉只用 Tailwind 原子类 + M3ThemeTokens 内联样式（实验田口径），
 * 交互按钮一律包 AospRippleSurface，勾选态用 MdcCheckboxAvd。
 */
import { useState, useSyncExternalStore } from 'react';
import { AppCtx, Route } from '../App';
import { AospRippleSurface } from '../../drop-in/components/AospRippleSurface';
import { MdcCheckboxAvd } from '../../drop-in/components/MdcCheckboxAvd';
import { subscribe, getSnapshot, game, bountyStats, activeFormations } from '../../game/state';
import { SOLDIER_DATA } from '../../game/soldiers';
import {
  SCROLLS, SCROLL_MAX_LEVEL, scrollUpgradeCost, scrollBonus,
  BATTLE_FORMATIONS, slotBonus, BOUNTY_POOL, bountyProgress,
  RECRUIT_COST, RECRUIT_TEN_COST, AFFIXES, EXPANSION_ACHIEVEMENTS,
} from '../../game/expansion';
import * as ex from '../../game/progressionExtra';
import { affixView } from '../../game/battle/engine';
import { formatStatBonusList } from '../../game/innovation';
import { Chip, InfoButton, Panel, RButton, Stat, Title } from './GameScreens';

const BOUNTY_STAT_LABEL: Record<string, string> = {
  wins: '胜场',
  deployedUnits: '部署兵力',
  tacticsUsed: '战术使用',
  eventsSeen: '战场事件',
  trialBest: '试炼最佳',
  recruits: '墨池招募',
};

type ExtraRoute = Extract<Route, 'scrolls' | 'formation' | 'recruit' | 'bounties'>;

export function ExpansionScreen({ ctx, route }: { ctx: AppCtx; route: Route }) {
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  const { theme } = ctx;
  const [target, setTarget] = useState<number | null>(null);
  const [lastRecruit, setLastRecruit] = useState<string[]>([]);
  const act = (r: ex.ActionResult, extra?: (results: unknown) => void) => {
    ctx.toast(r.message);
    if (r.gained?.length) ctx.toast(`成就解锁：${r.gained.join('、')}`);
    if (extra) extra(r.extra);
  };

  if (!(['scrolls', 'formation', 'recruit', 'bounties'] as string[]).includes(route)) return null;
  const r = route as ExtraRoute;

  // ── 字帖 ────────────────────────────────────────────────
  if (r === 'scrolls') {
    const equippedIds = Object.keys(game.equips).map(Number);
    const inv = game.scrollInventory;
    return <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')}>字帖</Title>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip theme={theme}>八卷字帖</Chip>
          <Chip theme={theme}>每兵一帖</Chip>
          <Chip theme={theme}>上限 Lv.{SCROLL_MAX_LEVEL}</Chip>
          <Chip theme={theme} active>库存 {inv.length} 卷</Chip>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <Panel theme={theme} className="min-w-0 lg:col-span-7 space-y-3">
          <div className="text-lg font-bold">字帖谱</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {SCROLLS.map(sc => <div key={sc.id} className="rounded-2xl border p-3"
              style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainer }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold" style={{ color: theme.primary }}>{sc.name}</span>
                <Chip theme={theme}>{sc.rarity === 'legendary' ? '传说' : sc.rarity === 'epic' ? '史诗' : '稀有'}</Chip>
              </div>
              <div className="mt-1 text-xs" style={{ color: theme.onSurfaceVariant }}>{sc.desc}</div>
              <div className="mt-2 flex flex-wrap gap-1">
                {formatStatBonusList(scrollBonus({ scrollId: sc.id, level: 1 })).map(tag => (
                  <span key={tag} className="rounded-full border px-2 py-0.5 text-[10px] font-mono tabular-nums"
                    style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{tag}</span>
                ))}
              </div>
              <div className="mt-2 text-xs" style={{ color: theme.onSurfaceVariant }}>锻造 {sc.forgeGold} 金 + {sc.forgeFragments} 碎片</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <RButton theme={theme} filled onClick={() => {
                  const id = target ?? SOLDIER_DATA.find(s => s.owned)?.id;
                  if (!id) return ctx.toast('尚无已解锁士兵');
                  act(ex.forgeScroll(id, sc.id));
                }}>锻造并装备</RButton>
              </div>
            </div>)}
          </div>
        </Panel>
        <Panel theme={theme} className="min-w-0 lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-lg font-bold">装备对象</div>
            <InfoButton ctx={ctx} label="装备说明" text="先选定士兵，再点击左侧“锻造并装备”或下方库存字帖。" />
          </div>
          <div className="flex flex-wrap gap-2">
            {SOLDIER_DATA.filter(s => s.owned).map(s => <AospRippleSurface color={ctx.rippleColor} key={s.id} className="rounded-full">
              <button type="button" onClick={() => setTarget(s.id)}
                className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm"
                style={{ borderColor: target === s.id ? theme.primary : theme.outlineVariant,
                  backgroundColor: target === s.id ? theme.primaryContainer : theme.surfaceContainer,
                  color: target === s.id ? theme.onPrimaryContainer : theme.onSurface }}>
                <MdcCheckboxAvd state={target === s.id ? 'checked' : 'unchecked'} size={16}
                  boxColor={theme.primary} iconColor={theme.onPrimary} outlineColor={theme.onSurfaceVariant} ariaLabel={s.name} />
                {s.name}
              </button>
            </AospRippleSurface>)}
          </div>
          <div className="text-lg font-bold pt-2">已装备 {equippedIds.length}</div>
          <div className="space-y-2">
            {equippedIds.map(id => {
              const s = SOLDIER_DATA.find(v => v.id === id);
              const rec = game.equips[id];
              const sc = SCROLLS.find(v => v.id === rec.scrollId);
              const cost = scrollUpgradeCost(rec);
              return <div key={id} className="rounded-2xl border p-3"
                style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainerLowest }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold">{s?.name}</span>
                    <Chip theme={theme}>{sc?.name} Lv.{rec.level}</Chip>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {formatStatBonusList(scrollBonus(rec)).map(tag => (
                      <span key={tag} className="rounded-full border px-2 py-0.5 text-[10px] font-mono tabular-nums"
                        style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{tag}</span>
                    ))}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <RButton theme={theme} onClick={() => act(ex.upgradeEquip(id))}>
                    强化（{cost.gold} 金 + {cost.fragments} 碎片）
                  </RButton>
                  <RButton theme={theme} onClick={() => act(ex.unequipScroll(id))}>卸下</RButton>
                </div>
              </div>;
            })}
            {!equippedIds.length && <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>尚无装备</div>}
          </div>
          {inv.length > 0 && <>
            <div className="text-sm font-bold pt-2">库存字帖</div>
            <div className="flex flex-wrap gap-2">
              {inv.map((scId, i) => {
                const sc = SCROLLS.find(v => v.id === scId);
                return <AospRippleSurface color={ctx.rippleColor} key={i} className="rounded-full">
                  <button type="button" onClick={() => {
                    const id = target ?? SOLDIER_DATA.find(s => s.owned)?.id;
                    if (id) act(ex.equipFromInventory(id, scId));
                  }} className="rounded-full border px-3 py-1.5 text-xs"
                    style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainer, color: theme.onSurface }}>
                    装备 {sc?.name}
                  </button>
                </AospRippleSurface>;
              })}
            </div>
          </>}
        </Panel>
      </div>
    </div>;
  }

  // ── 阵型 ────────────────────────────────────────────────
  if (r === 'formation') {
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub="上阵顺序决定阵位；阵位加成与阵法羁绊、符文、字帖叠加">阵型</Title>
      <div className="grid gap-3 sm:grid-cols-2">
        {BATTLE_FORMATIONS.map(f => <Panel key={f.id} theme={theme} className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-lg font-bold" style={{ color: game.formationId === f.id ? theme.primary : theme.onSurface }}>{f.name}</span>
            <MdcCheckboxAvd state={game.formationId === f.id ? 'checked' : 'unchecked'} size={20}
              boxColor={theme.primary} iconColor={theme.onPrimary} outlineColor={theme.onSurfaceVariant} ariaLabel={f.name} />
          </div>
          <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>{f.desc}</div>
          <div className="flex flex-wrap gap-1.5">
            {f.slots.map((sl, i) => {
              const { label, ...rest } = sl;
              const bonusTags = formatStatBonusList(rest);
              return <div key={i} className="flex flex-wrap items-center gap-1 rounded-2xl border px-2.5 py-1 text-[11px] font-mono tabular-nums"
                style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainer, color: theme.onSurfaceVariant }}>
                <span className="font-sans font-semibold" style={{ color: theme.onSurface }}>{label}</span>
                {bonusTags.map(t => <span key={t} className="rounded-full px-1.5 py-0 text-[10px]"
                  style={{ backgroundColor: theme.surfaceContainerHigh }}>{t}</span>)}
              </div>;
            })}
          </div>
          <RButton theme={theme} filled={game.formationId !== f.id} onClick={() => act(ex.setFormation(f.id))}>
            {game.formationId === f.id ? '当前阵型' : '切换为此阵'}
          </RButton>
        </Panel>)}
      </div>
      <Panel theme={theme}>
        <div className="mb-3 text-lg font-bold">当前六字站位</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {game.deployedIds.map((id, i) => {
            const s = SOLDIER_DATA.find(v => v.id === id);
            const sl = slotBonus(game.formationId, game.deployedIds, id);
            return <div key={id} className="rounded-2xl border p-3 text-center"
              style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainerLowest }}>
              <div className="text-3xl font-black" style={{ color: theme.primary }}>{s?.name}</div>
              <div className="mt-1.5 flex flex-wrap justify-center gap-1">
                {sl?.label && <span className="rounded-full border px-1.5 py-0 text-[10px]" style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{sl.label}</span>}
                <span className="rounded-full border px-1.5 py-0 text-[10px] font-mono" style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>位 {i + 1}</span>
              </div>
              {game.equips[id] && <div className="mt-1 text-[11px]" style={{ color: theme.tertiary }}>
                {SCROLLS.find(v => v.id === game.equips[id].scrollId)?.name} Lv.{game.equips[id].level}</div>}
            </div>;
          })}
          {!game.deployedIds.length && <div className="text-xs" style={{ color: theme.onSurfaceVariant }}>尚未上阵</div>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Chip theme={theme} active>已激活阵法 {activeFormations().length}</Chip>
          <Chip theme={theme}>用过阵型 {snap.formationsUsed.length}/{BATTLE_FORMATIONS.length}</Chip>
          <RButton theme={theme} onClick={() => ctx.go('troops')}>去兵力库调整上阵</RButton>
        </div>
      </Panel>
    </div>;
  }

  // ── 墨池招募 ────────────────────────────────────────────
  if (r === 'recruit') {
    return <div className="space-y-6">
      <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub="钻石消费出口：碎片 / 字帖 / 金币 / 大吉返还">墨池招募</Title>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel theme={theme} className="space-y-4">
          <div className="text-5xl font-black" style={{ color: theme.primary }}>{snap.resources.diamond} <span className="text-lg">钻</span></div>
          <div className="flex flex-wrap gap-3">
            <RButton theme={theme} filled onClick={() => act(ex.recruit(false), v => {
              if (Array.isArray(v)) setLastRecruit((v as { label: string }[]).map(x => x.label));
            })}>单次招募（{RECRUIT_COST} 钻）</RButton>
            <RButton theme={theme} onClick={() => act(ex.recruit(true), v => {
              if (Array.isArray(v)) setLastRecruit((v as { label: string }[]).map(x => x.label));
            })}>十连（{RECRUIT_TEN_COST} 钻）</RButton>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Stat theme={theme} label="累计招募" value={snap.recruits} />
            <Stat theme={theme} label="库存字帖" value={snap.scrollInventory.length} />
            <Stat theme={theme} label="已装备" value={Object.keys(snap.equips).length} />
          </div>
          {lastRecruit.length > 0 && <div className="rounded-2xl p-3" style={{ backgroundColor: theme.surfaceContainerLowest }}>
            <div className="mb-1.5 text-xs font-bold" style={{ color: theme.primary }}>本次获得</div>
            <div className="flex flex-wrap gap-1.5">
              {lastRecruit.map((l, i) => <span key={i} className="rounded-full border px-2.5 py-0.5 text-xs"
                style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{l}</span>)}
            </div>
          </div>}
        </Panel>
        <Panel theme={theme} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-lg font-bold">招募产出</div>
            <InfoButton ctx={ctx} label="招募概率说明"
              text={`兵种碎片 8–22 枚（62%），随机字帖一卷（16%），金币 180（16%），墨池大吉返还 ${RECRUIT_COST} 钻与碎片 20（6%）。`} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip theme={theme}>碎片 62%</Chip>
            <Chip theme={theme}>字帖 16%</Chip>
            <Chip theme={theme}>金币 16%</Chip>
            <Chip theme={theme} active>大吉 6%</Chip>
          </div>
          <div className="pt-2 text-sm font-bold">拓展成就</div>
          <div className="flex flex-wrap gap-2">
            {EXPANSION_ACHIEVEMENTS.map(a => <Chip key={a.id} theme={theme} active={snap.achievements.includes(a.id)}>{a.name}</Chip>)}
          </div>
          <div className="pt-2 text-sm font-bold">词缀阅历 {snap.affixesSeen.length}/{AFFIXES.length}</div>
          <div className="flex flex-wrap gap-1.5">
            {AFFIXES.map(a => <span key={a.id} className="rounded-full border px-2 py-0.5 text-[11px] font-mono"
              style={{ borderColor: snap.affixesSeen.includes(a.id) ? theme.primary : theme.outlineVariant,
                color: snap.affixesSeen.includes(a.id) ? theme.primary : theme.onSurfaceVariant }}>
              {a.name}
            </span>)}
          </div>
        </Panel>
      </div>
    </div>;
  }

  // ── 每日悬赏 ────────────────────────────────────────────
  if (r === 'bounties') {
    const stats = bountyStats();
    return <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')}>每日悬赏</Title>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip theme={theme}>{snap.bounties.date}</Chip>
          <Chip theme={theme}>每日 3 条</Chip>
          <Chip theme={theme} active>累计领取 {snap.bountiesClaimed} 次</Chip>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {snap.bounties.ids.map(id => {
          const b = BOUNTY_POOL.find(v => v.id === id);
          if (!b) return null;
          const p = bountyProgress(b, snap.bounties, stats);
          const claimed = snap.bounties.claimed.includes(id);
          return <Panel key={id} theme={theme} className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">{b.label}</span>
              <MdcCheckboxAvd state={claimed ? 'checked' : 'unchecked'} size={20}
                boxColor={theme.primary} iconColor={theme.onPrimary} outlineColor={theme.onSurfaceVariant} ariaLabel={b.label} />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: theme.surfaceContainerHighest }}>
                <div className="h-full rounded-full" style={{ width: `${(p / b.goal) * 100}%`, backgroundColor: theme.primary }} />
              </div>
              <span className="text-xs font-mono" style={{ color: theme.onSurfaceVariant }}>{p}/{b.goal}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full border px-2 py-0.5 text-[11px]" style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{b.reward.gold} 金</span>
              <span className="rounded-full border px-2 py-0.5 text-[11px]" style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{b.reward.diamond} 钻</span>
            </div>
            <RButton theme={theme} filled={p >= b.goal && !claimed} disabled={claimed}
              onClick={() => act(ex.claimBounty(id))}>{claimed ? '已领取' : '领取奖励'}</RButton>
          </Panel>;
        })}
      </div>
      <Panel theme={theme} className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-lg font-bold">累计指标快照</div>
          <InfoButton ctx={ctx} label="悬赏计数说明" text="进度按当日基线计算，刷新后新产生的指标才计入，基线随日期自动重置。" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {Object.entries(stats).map(([k, v]) => <Stat key={k} theme={theme} label={BOUNTY_STAT_LABEL[k] ?? k} value={v} />)}
        </div>
      </Panel>
    </div>;
  }
  return null;
}

/** 词缀展示小组件（供出征页 / 战斗屏复用，无自定义 CSS）。 */
export function AffixChips({ ctx, ids }: { ctx: AppCtx; ids: string[] }) {
  const { theme } = ctx;
  if (!ids.length) return <span className="text-xs" style={{ color: theme.onSurfaceVariant }}>本关无词缀</span>;
  return <div className="flex flex-wrap gap-2">
    {ids.map(id => {
      const a = affixView(id);
      return <Chip key={id} theme={theme} active title={a?.desc}>{a?.name ?? id}{a ? `：${a.desc}` : ''}</Chip>;
    })}
  </div>;
}
