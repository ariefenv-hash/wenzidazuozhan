/**
 * 拓展逻辑层单测（纯 Node，无浏览器）。
 * 用法：先编译 `node node_modules/typescript/bin/tsc --outDir /tmp/wwtest --module commonjs
 *       --target es2020 --moduleResolution node --esModuleInterop --skipLibCheck
 *       $(find src/game -name '*.ts')`，再 `node docs/logic-check.cjs [/tmp/wwtest]`。
 */
const ROOT = process.argv[2] || '/tmp/wwtest';
const E = require(ROOT + '/expansion.js');
const G = require(ROOT + '/state.js');
const EN = require(ROOT + '/battle/engine.js');
const U = require(ROOT + '/battle/units.js');
const D = require(ROOT + '/soldiers.js');
const C = require(ROOT + '/content.js');

const out = [];
const ck = (n, ok, d = '') => out.push({ n, ok: !!ok, detail: String(d) });

// 1. 词缀稳定与档位
const l1 = E.affixesForLevel(1, 'campaign').map(a => a.id);
const l8a = E.affixesForLevel(8, 'campaign').map(a => a.id);
const l8b = E.affixesForLevel(8, 'campaign').map(a => a.id);
ck('1 关无词缀', l1.length === 0, l1.join(','));
ck('8 关两条词缀', l8a.length === 2, l8a.join(','));
ck('同关词缀稳定', JSON.stringify(l8a) === JSON.stringify(l8b), `${l8a} / ${l8b}`);
ck('非战役模式无词缀', E.affixesForLevel(20, 'trial').length === 0);

// 2. 词缀双侧分离
const p = C.emptyRuneModifiers(), e = C.emptyRuneModifiers();
const rules = E.applyAffixes([E.AFFIXES.find(a => a.id === 'inkdry')], p, e);
ck('墨涸只改玩家蓝量回复', p.manaRegen < 1 && e.manaRegen === 1 && rules.length === 0,
  `${p.manaRegen}/${e.manaRegen}`);
const p2 = C.emptyRuneModifiers(), e2 = C.emptyRuneModifiers();
const r2 = E.applyAffixes([E.AFFIXES.find(a => a.id === 'iron')], p2, e2);
ck('铁壁给出 iron-wall 规则并削弱敌方', r2.includes('iron-wall') && e2.atk < 1 && p2.damageReduce > 0,
  `${r2}/${e2.atk}/${p2.damageReduce}`);

// 3. 引擎接入词缀
G.game.settings.difficulty = 2;
const st8 = EN.initBattleState('campaign', 8);
ck('引擎携带词缀 id 与规则', st8.affixes.length === 2 && Array.isArray(st8.rules), st8.affixes.join(','));
ck('词缀写入战报首屏', st8.log.some(l => l.includes('本关词缀')), st8.log.slice(0, 3).join(' | '));
ck('引擎初始化战斗统计', st8.metrics.damage === 0 && st8.metrics.byUnit !== undefined);

// 4. 字帖词条与强化线性
const lv1 = E.scrollBonus({ scrollId: 'bafang', level: 1 });
const lv5 = E.scrollBonus({ scrollId: 'bafang', level: 5 });
ck('字帖 Lv.1 词条', lv1.atk === 0.08 && lv1.hp === 0.08, JSON.stringify(lv1));
ck('字帖 Lv.5 按 growth 线性叠加', Math.abs(lv5.atk - 0.20) < 1e-9 && Math.abs(lv5.hp - 0.20) < 1e-9, JSON.stringify(lv5));
const mod = E.withScrollBonus(C.emptyRuneModifiers(), { scrollId: 'kuangcao', level: 1 });
ck('字帖并入战斗加成', mod.atk > 1.15 && mod.critRate === 4, `${mod.atk}/${mod.critRate}`);
ck('强化消耗随等级递增', E.scrollUpgradeCost({ scrollId: 'bafang', level: 1 }).gold <
  E.scrollUpgradeCost({ scrollId: 'bafang', level: 4 }).gold);

// 5. 阵型站位
const ids = [1, 2, 3, 4, 5, 6];
G.game.deployedIds = ids;
G.game.formationId = 'fengshi';
const s1 = E.slotBonus('fengshi', ids, 1), s6 = E.slotBonus('fengshi', ids, 6);
ck('锋矢阵前排加攻', s1.atk === 0.2, JSON.stringify(s1));
ck('锋矢阵后排加减伤', s6.damageReduce === 0.12, JSON.stringify(s6));
ck('未上阵无阵位', E.slotBonus('fengshi', ids, 11) === undefined);
const sm = E.withSlotBonus(C.emptyRuneModifiers(), s1);
ck('阵位并入战斗加成', sm.atk === 1.2, sm.atk);
ck('4 种阵型各有 6 阵位', E.BATTLE_FORMATIONS.length === 4 &&
  E.BATTLE_FORMATIONS.every(f => f.slots.length === 6));

// 6. 装备 + 阵位 + 词缀同时作用于单位属性
G.game.equips[1] = { scrollId: 'kuangcao', level: 3 };
const st1 = EN.initBattleState('campaign', 1);
const baseUnit = U.createUnit(D.SOLDIER_DATA.find(s => s.id === 1), 0.5, 0.8, 'player', st1);
G.game.equips = {};
G.game.formationId = 'yizib';
const plainUnit = U.createUnit(D.SOLDIER_DATA.find(s => s.id === 1), 0.5, 0.8, 'player', st1);
ck('装备+阵位真实改变单位属性', baseUnit.atk > plainUnit.atk || baseUnit.hp > plainUnit.hp,
  `${baseUnit.atk}/${plainUnit.atk} · ${baseUnit.hp}/${plainUnit.hp}`);
const enemyUnit = U.createUnit(D.SOLDIER_DATA.find(s => s.id === 1), 0.5, 0.2, 'enemy', st1);
ck('敌方不吃玩家装备/阵型', enemyUnit.atk > 0 && enemyUnit.skill !== undefined);

// 7. 招募分布
let seed = 42;
const rng = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
const kinds = {};
for (let i = 0; i < 4000; i++) {
  const r = E.rollRecruit(D.SOLDIER_DATA.map(s => s.id), rng);
  kinds[r.kind] = (kinds[r.kind] || 0) + 1;
}
ck('招募四类产出全覆盖', Object.keys(kinds).length === 4, JSON.stringify(kinds));
ck('碎片为最主要产出', kinds.fragments > kinds.scroll && kinds.fragments > kinds.jackpot, JSON.stringify(kinds));

// 8. 悬赏基线与进度
const stats = { wins: 7, deployedUnits: 40, tacticsUsed: 8, eventsSeen: 3, trialBest: 2, recruits: 4 };
const bs = E.initBountyState('2026-12-20', stats);
const def = E.BOUNTY_POOL.find(b => b.id === 'win3');
ck('悬赏当日 3 条', bs.ids.length === 3, bs.ids.join(','));
ck('基线取当日起始值', bs.baseline.wins === 7, bs.baseline.wins);
ck('基线前进度为 0', E.bountyProgress(def, bs, stats) === 0);
ck('新增胜场计入进度', E.bountyProgress(def, bs, { ...stats, wins: 9 }) === 2);
ck('进度封顶不超目标', E.bountyProgress(def, bs, { ...stats, wins: 99 }) === 3);
ck('同日期悬赏稳定', JSON.stringify(E.rollBounties('2026-12-20')) === JSON.stringify(E.rollBounties('2026-12-20')));

// 9. 拓展成就判定
ck('8 项拓展成就定义完整', E.EXPANSION_ACHIEVEMENTS.length === 8);
ck('满级字帖成就可触发', E.EXPANSION_ACHIEVEMENTS.find(a => a.id === 'scroll-smith').check({
  equips: 1, scrollMaxLevel: 5, recruits: 0, bountiesClaimed: 0, formationId: 'fengshi', affixesSeen: 0, mvpDamage: 0 }));
ck('词缀行者需 8 种', !E.EXPANSION_ACHIEVEMENTS.find(a => a.id === 'affix-walker').check({
  equips: 0, scrollMaxLevel: 0, recruits: 0, bountiesClaimed: 0, formationId: '', affixesSeen: 7, mvpDamage: 0 }));

const fail = out.filter(x => !x.ok);
console.log(`\nWORDS-WAR M3E · 拓展逻辑单测 ${out.length - fail.length}/${out.length} PASSED`);
if (fail.length) console.log(JSON.stringify(fail, null, 2));
else console.log(out.map(x => '  ✓ ' + x.n + (x.detail ? '  ' + x.detail.slice(0, 70) : '')).join('\n'));
