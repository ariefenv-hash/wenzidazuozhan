/** 存档层：localStorage + 版本迁移。写入后同步 notify，保证 UI 即时刷新。 */
import { CONFIG, STORAGE_KEY } from './config';
import { SOLDIER_DATA } from './soldiers';
import { game, applyState, createInitialState } from './state';

const VERSION = 4;
const FIELDS = [
  'resources', 'maxUnlockedLevel', 'headquarters', 'deployedIds', 'stats',
  'achievements', 'trialBest', 'arenaWins', 'shopOffers', 'runeId', 'settings',
  // v3 新增
  'scrollInventory', 'equips', 'formationId', 'formationsUsed', 'bounties',
  'bountiesClaimed', 'recruits', 'affixesSeen', 'lastMvpDamage',
  // v4 新增
  'innovation',
] as const;

export function saveGame() {
  if (!CONFIG.FEATURES.SAVE_TO_LOCALSTORAGE) return;
  const data: Record<string, unknown> = { version: VERSION };
  FIELDS.forEach(k => { data[k] = game[k]; });
  data.soldiers = SOLDIER_DATA.map(s => ({
    id: s.id, owned: s.owned, level: s.level, ascension: s.ascension, fragments: s.fragments,
  }));
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
  catch (e) { console.warn('[storage] 写入失败', e); }
}

export function loadGame(): boolean {
  if (!CONFIG.FEATURES.SAVE_TO_LOCALSTORAGE) return false;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return false;
    const fresh = createInitialState();
    const saved: Record<string, unknown> = {};
    FIELDS.forEach(k => {
      const v = data[k];
      saved[k] = v === undefined || v === null ? fresh[k] : v;
    });
    // v1 → v2：补齐新增字段（stats / achievements / settings 等），不丢旧进度
    if (data.version === 1) {
      saved.stats = { ...fresh.stats, ...(data.stats || {}) };
      saved.settings = { ...fresh.settings, ...(data.settings || {}) };
      saved.achievements = Array.isArray(data.achievements) ? data.achievements : [];
    }
    // v2 → v3：新增字段已由上方 fresh[k] 兜底；此处只做结构加固与日期校正
    if (data.version < 3) {
      if (!saved.equips || typeof saved.equips !== 'object') saved.equips = {};
      if (!Array.isArray(saved.scrollInventory)) saved.scrollInventory = [];
      if (!Array.isArray(saved.affixesSeen)) saved.affixesSeen = [];
      if (!saved.bounties || typeof saved.bounties !== 'object') saved.bounties = fresh.bounties;
      if (!Array.isArray(saved.formationsUsed) || !saved.formationsUsed.length) saved.formationsUsed = ['fengshi'];
    }
    if (!saved.innovation || typeof saved.innovation !== 'object') {
      saved.innovation = fresh.innovation;
    } else {
      const iv = saved.innovation as Record<string, unknown>;
      const f = fresh.innovation as unknown as Record<string, unknown>;
      Object.keys(f).forEach(k => { if (iv[k] === undefined || iv[k] === null) iv[k] = f[k]; });
      if (!Array.isArray(iv.fusionChars)) iv.fusionChars = [];
      if (!Array.isArray(iv.terrainsSeen)) iv.terrainsSeen = [];
    }
    applyState(saved);
    if (Array.isArray(data.soldiers)) {
      data.soldiers.forEach((rec: { id: number; owned: boolean; level: number; ascension: number; fragments: number }) => {
        const s = SOLDIER_DATA.find(x => x.id === rec.id);
        if (s) Object.assign(s, {
          owned: rec.owned, level: rec.level, ascension: rec.ascension, fragments: rec.fragments,
        });
      });
    }
    // 旧版本存档：补齐字段后立即以当前版本写回，保证迁移结果落盘可复核
    if (data.version !== VERSION) saveGame();
    return true;
  } catch (e) { console.warn('[storage] 读取失败', e); return false; }
}

export function clearSave() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* 忽略 */ }
}
