/** 第三轮拓展的养成/经济动作。返回 {ok, message}，不触碰 UI。 */
import { SOLDIER_DATA } from './soldiers';
import { game, notify, bountyStats } from './state';
import { checkExpansionAchievements } from './battle/engine';
import { saveGame } from './storage';
import {
  SCROLLS, SCROLL_MAX_LEVEL, scrollUpgradeCost, BATTLE_FORMATIONS,
  BOUNTY_POOL, bountyProgress, RECRUIT_COST, RECRUIT_TEN_COST, rollRecruit,
  RecruitResult,
} from './expansion';

export interface ActionResult { ok: boolean; message: string; gained?: string[]; extra?: unknown }

const done = (message: string, extra?: unknown): ActionResult => {
  const gained = checkExpansionAchievements();
  notify(); saveGame();
  return { ok: true, message, gained, extra };
};
const fail = (message: string): ActionResult => ({ ok: false, message });

// ── 字帖 ───────────────────────────────────────────────────
export function forgeScroll(soldierId: number, scrollId: string): ActionResult {
  const s = SOLDIER_DATA.find(v => v.id === soldierId);
  const scroll = SCROLLS.find(v => v.id === scrollId);
  if (!s || !scroll) return fail('兵种或字帖不存在');
  if (!s.owned) return fail('该士兵尚未解锁');
  if (game.resources.gold < scroll.forgeGold) return fail(`金币不足（需 ${scroll.forgeGold}）`);
  if (s.fragments < scroll.forgeFragments) return fail(`该兵种碎片不足（需 ${scroll.forgeFragments}）`);
  game.resources.gold -= scroll.forgeGold;
  s.fragments -= scroll.forgeFragments;
  const old = game.equips[soldierId];
  if (old) game.scrollInventory.push(old.scrollId);
  game.equips[soldierId] = { scrollId, level: 1 };
  return done(`“${s.name}”装备 ${scroll.name}（Lv.1）`);
}

export function equipFromInventory(soldierId: number, scrollId: string): ActionResult {
  const s = SOLDIER_DATA.find(v => v.id === soldierId);
  if (!s?.owned) return fail('该士兵尚未解锁');
  const idx = game.scrollInventory.indexOf(scrollId);
  if (idx === -1) return fail('库存中没有这卷字帖');
  game.scrollInventory.splice(idx, 1);
  const old = game.equips[soldierId];
  if (old) game.scrollInventory.push(old.scrollId);
  game.equips[soldierId] = { scrollId, level: 1 };
  return done(`“${s.name}”装备 ${SCROLLS.find(v => v.id === scrollId)?.name}`);
}

export function unequipScroll(soldierId: number): ActionResult {
  const rec = game.equips[soldierId];
  if (!rec) return fail('该士兵未装备字帖');
  game.scrollInventory.push(rec.scrollId);
  delete game.equips[soldierId];
  return done('字帖已卸下，归还库存');
}

export function upgradeEquip(soldierId: number): ActionResult {
  const rec = game.equips[soldierId];
  if (!rec) return fail('该士兵未装备字帖');
  if (rec.level >= SCROLL_MAX_LEVEL) return fail('字帖已强化至满级');
  const cost = scrollUpgradeCost(rec);
  if (game.resources.gold < cost.gold) return fail(`金币不足（需 ${cost.gold}）`);
  const s = SOLDIER_DATA.find(v => v.id === soldierId);
  if (!s || s.fragments < cost.fragments) return fail(`碎片不足（需 ${cost.fragments}）`);
  game.resources.gold -= cost.gold; s.fragments -= cost.fragments;
  rec.level += 1;
  return done(`字帖强化至 Lv.${rec.level}`);
}

// ── 阵型 ───────────────────────────────────────────────────
export function setFormation(id: string): ActionResult {
  const f = BATTLE_FORMATIONS.find(v => v.id === id);
  if (!f) return fail('阵型不存在');
  game.formationId = id;
  if (!game.formationsUsed.includes(id)) game.formationsUsed.push(id);
  return done(`已切换为“${f.name}”`);
}

// ── 墨池招募 ───────────────────────────────────────────────
export function recruit(ten = false): ActionResult {
  const cost = ten ? RECRUIT_TEN_COST : RECRUIT_COST;
  if (game.resources.diamond < cost) return fail(`钻石不足（需 ${cost}）`);
  game.resources.diamond -= cost;
  const times = ten ? 10 : 1;
  const results: RecruitResult[] = [];
  const ids = SOLDIER_DATA.map(s => s.id);
  for (let i = 0; i < times; i++) {
    const r = rollRecruit(ids);
    results.push(r);
    if (r.kind === 'fragments' && r.soldierId) {
      const s = SOLDIER_DATA.find(v => v.id === r.soldierId);
      if (s) s.fragments += r.amount;
    } else if (r.kind === 'scroll' && r.scrollId) {
      game.scrollInventory.push(r.scrollId);
    } else if (r.kind === 'gold') {
      game.resources.gold += r.amount;
    } else if (r.kind === 'jackpot') {
      game.resources.diamond += RECRUIT_COST;
      const s = SOLDIER_DATA[Math.floor(Math.random() * SOLDIER_DATA.length)];
      s.fragments += r.amount;
    }
    game.recruits += 1;
  }
  return done(`招募 ${times} 次：${results.map(r => r.label).join('、')}`, results);
}

// ── 每日悬赏 ───────────────────────────────────────────────
export function claimBounty(id: string): ActionResult {
  const def = BOUNTY_POOL.find(v => v.id === id);
  if (!def) return fail('悬赏不存在');
  if (!game.bounties.ids.includes(id)) return fail('今日悬赏中没有这一条');
  if (game.bounties.claimed.includes(id)) return fail('该悬赏已领取');
  const p = bountyProgress(def, game.bounties, bountyStats());
  if (p < def.goal) return fail(`进度 ${p}/${def.goal}，尚未完成`);
  game.bounties.claimed.push(id);
  game.resources.gold += def.reward.gold;
  game.resources.diamond += def.reward.diamond;
  game.bountiesClaimed += 1;
  return done(`悬赏“${def.label}”领取：+${def.reward.gold} 金 / +${def.reward.diamond} 钻`);
}
