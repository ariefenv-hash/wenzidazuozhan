/**
 * 双盘·理盘逻辑层单测（纯 Node，无浏览器）
 * 用法：先编译 src/game 到目录，再 node scripts/logic-check-lipan.cjs <目录>
 * 覆盖：战中赋行（配额 / 墨韵代价 / 冷却 / 回落）、合字台全部可合对与点选合成、
 *       赋行后相克与相生链改判、不写存档。
 */
const ROOT = process.argv[2] || '/tmp/wwtest';
const I = require(ROOT + '/innovation.js');
const D = require(ROOT + '/soldiers.js');
const G = require(ROOT + '/state.js');
const EN = require(ROOT + '/battle/engine.js');
const CB = require(ROOT + '/battle/combat.js');

const out = [];
const ck = (n, ok, d = '') => out.push({ n, ok: !!ok, detail: String(d) });

G.applyState(G.createInitialState());
const st = EN.initBattleState('campaign', 1);

// 1. 理盘态初始化
ck('理盘态三字段齐备', !!st.glyphElements && st.glyphAssignCooldownMs === 0
  && st.glyphAssignCount === 0, JSON.stringify({ e: st.glyphElements, c: st.glyphAssignCooldownMs }));
ck('初始无赋行覆盖', Object.keys(st.glyphElements).length === 0);
ck('初始回落静态表', CB.stateElement(st, '兵') === '金' && CB.stateElement(st, '弓') === '木');

// 2. 赋行前置条件
ck('墨韵不足不可赋行', EN.assignGlyphElement(st, '兵', '水').ok === false);
st.ink = 100;
ck('战斗中可改赋行', EN.assignGlyphElement(st, '兵', '水').ok === true);
ck('赋行落到理盘态', st.glyphElements['兵'] === '水' && CB.stateElement(st, '兵') === '水');
ck('墨韵按代价扣除', st.ink === 100 - I.GLYPH_ASSIGN.inkCost, st.ink);
ck('冷却已置位', st.glyphAssignCooldownMs === I.GLYPH_ASSIGN.cooldownMs);
ck('赋行次数记账', st.glyphAssignCount === 1);
ck('冷却内不可再赋行', EN.assignGlyphElement(st, '弓', '火').reason.includes('冷却'));
for (let i = 0; i < 80; i++) EN.stepBattle(st, 0.05);
ck('冷却随战斗推进衰减到 0', st.glyphAssignCooldownMs === 0, st.glyphAssignCooldownMs);
st.glyphAssignCooldownMs = 0;
ck('非本局字不可赋行', EN.assignGlyphElement(st, '龙', '火').reason.includes('不在本局'));
ck('未知五行不可赋行', EN.assignGlyphElement(st, '兵', '风').ok === false);

// 3. 每行配额（取舍，不可一键把所有字改成克制属性）
st.ink = 100; st.glyphAssignCooldownMs = 0;
ck('第二字赋水成功', EN.assignGlyphElement(st, '卒', '水').ok === true);
st.ink = 100; st.glyphAssignCooldownMs = 0;
ck('第三字超出水行配额被拒', EN.assignGlyphElement(st, '弓', '水').reason.includes('配额'));
st.ink = 100; st.glyphAssignCooldownMs = 0;
ck('同一字改行不受自身配额影响', EN.assignGlyphElement(st, '兵', '火').ok === true);
ck('改行后旧行配额释放', Object.values(st.glyphElements).filter(v => v === '水').length === 1,
  JSON.stringify(st.glyphElements));
st.ink = 100; st.glyphAssignCooldownMs = 0;
ck('赋回本行则删除覆盖', EN.assignGlyphElement(st, '兵', '金').ok === true
  && st.glyphElements['兵'] === undefined && CB.stateElement(st, '兵') === '金');

// 4. 赋行改变实战判定（相克 / 相生链）
st.ink = 100; st.glyphAssignCooldownMs = 0;
EN.assignGlyphElement(st, '弓', '水'); // 弓 木→水：水生木，与「兵=金」金生水相生链闭合
ck('相生链按赋行后五行重算', CB.stateElement(st, '弓') === '水'
  && I.wuXingRelation(CB.stateElement(st, '兵'), CB.stateElement(st, '弓')) === 'generate');
ck('相克表按赋行后五行重算', I.wuXingRelation(CB.stateElement(st, '弓'), '火') === 'overcome');

// 5. 合字台：全部可合对 + 点选合成（不是引擎自动择优）
const bs = EN.initBattleState('campaign', 1);
bs.mana = 999;
const ids = ['木', '木', '日', '月', '火', '水'].map(c => D.SOLDIER_DATA.find(s => s.name === c)?.id).filter(Boolean);
for (const [i, id] of ids.entries()) EN.deployById(bs, id, 0.2 + i * 0.1, 0.7);
const pairs = EN.listFusionPairs(bs);
ck('合字台列出多组可合对', pairs.length >= 4, pairs.length);
ck('可合对含二阶与有序配方', pairs.every(p => typeof p.result === 'string' && [1, 2].includes(p.tier)));
ck('可合对互不重复', new Set(pairs.map(p => `${p.a.id}-${p.b.id}`)).size === pairs.length);
const pick = pairs.find(p => p.a.char === '日' && p.b.char === '月') ?? pairs[0];
const before = bs.units.length;
ck('点选指定对合成成功', EN.fusePair(bs, pick.a, pick.b) === true);
ck('合成结果字正确', bs.units.some(u => u.alive && u.char === pick.result), pick.result);
ck('合字消耗两字产一字', bs.units.length === before - 1, `${before}->${bs.units.length}`);
ck('合字台复用战术扣蓝口径', bs.mana < 999);
ck('无效对不合成', EN.fusePair(bs, bs.units[0], bs.units[0]) === false);

// 6. 不写存档
ck('赋行态不入 GameState 存档', !('glyphElements' in G.game)
  && !('glyphAssignCount' in G.game), Object.keys(G.game).filter(k => k.startsWith('glyph')).join(','));

const bad = out.filter(x => !x.ok);
for (const x of out) console.log((x.ok ? '✓ ' : '✗ ') + x.n + (x.detail ? '  [' + x.detail + ']' : ''));
console.log(`\n=== ${out.length} 项 / 失败 ${bad.length} ===`);
process.exit(bad.length ? 1 : 0);
