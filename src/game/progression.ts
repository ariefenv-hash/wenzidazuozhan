/** 养成 / 经济动作。返回 {ok, message}，界面层负责 toast（不在此写 UI）。 */
import { CONFIG } from './config';
import { SOLDIER_DATA } from './soldiers';
import { getUpgradeCost, isDeployed } from './stats';
import { game, notify } from './state';
import { rollShopOffers, RUNES } from './content';
import { checkAchievements } from './battle/engine';
import { saveGame } from './storage';
import { playCue } from './audio';

export interface ActionResult { ok: boolean; message: string; gained?: string[] }

const done = (message: string): ActionResult => { playCue('ui'); notify(); saveGame(); return { ok: true, message, gained: checkAchievements() }; };
const fail = (message: string): ActionResult => ({ ok: false, message });

export function deploySoldier(id: number): ActionResult {
  if (game.deployedIds.length >= CONFIG.MAX_DEPLOYED) return fail('上阵兵力已达上限（6 人）');
  if (isDeployed(id)) return fail('该士兵已上阵');
  const s = SOLDIER_DATA.find(x => x.id === id);
  if (!s?.owned) return fail('该士兵尚未解锁');
  game.deployedIds.push(id);
  return done(`“${s.name}”上阵`);
}
export function undeploySoldier(id: number): ActionResult {
  const idx = game.deployedIds.indexOf(id);
  if (idx === -1) return fail('该士兵未上阵');
  game.deployedIds.splice(idx, 1);
  return done('已撤下');
}
export function toggleDeploy(id: number): ActionResult {
  return isDeployed(id) ? undeploySoldier(id) : deploySoldier(id);
}

export function unlockSoldier(id: number): ActionResult {
  const s = SOLDIER_DATA.find(x => x.id === id);
  if (!s || s.owned) return fail('该士兵已解锁');
  if (s.fragments < s.maxFragments) return fail(`碎片不足（需 ${s.maxFragments}，现有 ${s.fragments}）`);
  s.owned = true; s.fragments -= s.maxFragments;
  return done(`解锁成功：“${s.name}”加入军队`);
}
export function upgradeSoldier(id: number): ActionResult {
  const s = SOLDIER_DATA.find(x => x.id === id);
  if (!s?.owned) return fail('该士兵尚未解锁');
  const cost = getUpgradeCost(s);
  if (s.fragments < cost) return fail(`碎片不足（需 ${cost}，现有 ${s.fragments}）`);
  s.fragments -= cost; s.level += 1;
  return done(`“${s.name}”升级至 Lv.${s.level}`);
}
/** 飞升不再用 alert 直接判胜：界面层收到 needAscendBattle 后进入 ascend 模式真实战斗。 */
export function canAscend(id: number): ActionResult {
  const s = SOLDIER_DATA.find(x => x.id === id);
  if (!s?.owned) return fail('该士兵尚未解锁');
  if (s.level < CONFIG.ASCEND_REQUIRED_LEVEL) return fail(`需要 Lv.${CONFIG.ASCEND_REQUIRED_LEVEL} 才能飞升`);
  if (s.ascension >= CONFIG.MAX_ASCENSION) return fail('已达最高飞升次数');
  return { ok: true, message: '可发起飞升挑战' };
}

export function upgradeCamp(): ActionResult {
  const c = game.headquarters.camp;
  const goldCost = CONFIG.CAMP_UPGRADE_GOLD + (c.level - 1) * 40;
  const expCost = c.level * CONFIG.CAMP_UPGRADE_EXP_PER_LEVEL;
  if (game.resources.gold < goldCost) return fail(`金币不足（需 ${goldCost}）`);
  if (game.resources.exp < expCost) return fail(`经验不足（需 ${expCost}）`);
  game.resources.gold -= goldCost; game.resources.exp -= expCost;
  c.level += 1; c.hp += c.hpPerLevel; c.maxHp += c.hpPerLevel;
  c.mana += c.manaPerLevel; c.maxMana += c.manaPerLevel;
  return done(`大本营升至 Lv.${c.level}`);
}

export function refreshShop(free = false): ActionResult {
  if (!free) {
    if (game.resources.gold < 60) return fail('刷新需要 60 金币');
    game.resources.gold -= 60;
  }
  game.shopOffers = rollShopOffers(SOLDIER_DATA.map(s => s.id));
  return done('货架已刷新');
}
export function buyOffer(index: number): ActionResult {
  const offer = game.shopOffers[index];
  if (!offer) return fail('商品不存在');
  if (game.resources.gold < offer.goldCost) return fail('金币不足');
  const s = SOLDIER_DATA.find(v => v.id === offer.soldierId);
  if (!s) return fail('兵种不存在');
  game.resources.gold -= offer.goldCost;
  s.fragments += offer.amount;
  game.shopOffers.splice(index, 1);
  return done(`购得“${s.name}”碎片 ×${offer.amount}`);
}

export function chooseRune(id: string): ActionResult {
  if (!RUNES.some(r => r.id === id)) return fail('符文不存在');
  game.runeId = id;
  return done(`战前符文已选：${RUNES.find(r => r.id === id)?.name}`);
}

export function updateSettings(patch: Partial<typeof game.settings>): ActionResult {
  Object.assign(game.settings, patch);
  return done('设置已保存');
}
