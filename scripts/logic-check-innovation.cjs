/**
 * 字理新编 · 逻辑层单测（纯 Node，无浏览器）
 * 用法：先编译 src/game 到 /tmp/wwtest，再 node scripts/logic-check-innovation.cjs /tmp/wwtest
 */
const ROOT = process.argv[2] || '/tmp/wwtest';
const I = require(ROOT + '/innovation.js');
const D = require(ROOT + '/soldiers.js');
const C = require(ROOT + '/content.js');
const G = require(ROOT + '/state.js');
const EN = require(ROOT + '/battle/engine.js');
const U = require(ROOT + '/battle/units.js');

const out = [];
const ck = (n, ok, d = '') => out.push({ n, ok: !!ok, detail: String(d) });

// 1. 字形档案
ck('21 字字形档案', I.GLYPH_PROFILES.length === 21, I.GLYPH_PROFILES.length);
ck('档案与兵种表一一对应', I.GLYPH_PROFILES.every(g => D.SOLDIER_DATA.some(s => s.name === g.char))
  && D.SOLDIER_DATA.every(s => I.glyphOf(s.name)), '');
ck('笔画与结构合法', I.GLYPH_PROFILES.every(g => g.strokes > 0 && g.strokes <= 20
  && ['独体', '左右', '上下', '半包围', '全包围', '品字'].includes(g.structure)));
ck('五行取值在集合内', I.GLYPH_PROFILES.every(g => I.WU_XING.includes(g.element)));
ck('字根兵五行归类', I.elementOf('木') === '木' && I.elementOf('火') === '火'
  && I.elementOf('水') === '水' && I.elementOf('月') === '水', '');
ck('未知字回退土', I.elementOf('❓') === '土');

// 2. 五行相生相克
const gen = I.WU_XING.map(a => I.wuXingRelation(a, ({ 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' })[a]));
const ovr = I.WU_XING.map(a => I.wuXingRelation(a, ({ 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' })[a]));
ck('相生链闭合', gen.every(r => r === 'generate'), gen.join(','));
ck('相克链闭合', ovr.every(r => r === 'overcome'), ovr.join(','));
ck('同气与无涉', I.wuXingRelation('木', '木') === 'same' && I.wuXingRelation('木', '金') === 'neutral');
ck('相克倍率 > 相生倍率 > 1', I.WU_XING_BONUS.overcome > I.WU_XING_BONUS.adjacentGenerate
  && I.WU_XING_BONUS.adjacentGenerate > 1, JSON.stringify(I.WU_XING_BONUS));
ck('相克伤害系数按字计算', I.elementDamageFactor('炮', '兵') === I.WU_XING_BONUS.overcome
  && I.elementDamageFactor('炮', '木') === 1);

// 3. 合字谱
ck('15 式合字谱（11 一阶 + 4 二阶）', I.FUSION_RECIPES.length === 15
  && I.FUSION_RECIPES.filter(r => r.tier === 2).length === 4, I.FUSION_RECIPES.length);
ck('合字谱只收真实构字法', I.FUSION_RECIPES.every(r => ['会意', '形声', '同文', '指事'].includes(r.method)));
ck('结果字不重复', new Set(I.FUSION_RECIPES.map(r => r.result)).size === I.FUSION_RECIPES.length);
ck('无序配方左右可换', I.findFusion('月', '日')?.result === '明');
ck('有序配方不可换', I.findFusion('日', '木')?.result === '杲'
  && I.findFusion('木', '日')?.result === '杳');
ck('无配方返回 undefined', I.findFusion('兵', '仙') === undefined);
ck('合字倍率收敛', I.FUSION_SCALE.atk < 1 && I.FUSION_SCALE.hp < 1 && I.FUSION_SCALE.aspd > 1);

// 4. 九宫地形
const l1 = I.rollTerrainLayout(8, 'campaign'), l1b = I.rollTerrainLayout(8, 'campaign');
const l2 = I.rollTerrainLayout(9, 'campaign');
ck('九宫恰好 9 格', l1.length === 9 && I.TERRAIN_GRID === 3);
ck('同关地形稳定', JSON.stringify(l1) === JSON.stringify(l1b));
ck('不同关地形不同', JSON.stringify(l1) !== JSON.stringify(l2));
ck('地貌迁移 shift 改变地形', JSON.stringify(l1) !== JSON.stringify(I.rollTerrainLayout(8, 'campaign', 1)));
ck('首行三格不同地形', new Set(l1.filter(c => c.row === 0).map(c => c.id)).size === 3);
ck('6 种地形定义', I.TERRAINS.length === 6);
ck('地形 bonus 均为瞬时量', I.TERRAINS.every(t =>
  Object.keys(t.bonus).every(k => ['atk', 'aspd', 'range', 'ms', 'critRate', 'damageReduce'].includes(k))));
ck('terrainAt 边界钳制', I.terrainAt(l1, 2, 2) !== null && I.terrainAt(l1, -1, -1) !== null);
const waterCell = l1.find(c => c.id === 'mochi');
if (waterCell) {
  const x = (waterCell.col + 0.5) / 3, y = (waterCell.row + 0.5) / 3;
  ck('墨池只给水属字攻速', I.terrainBonusFor(l1, x, y, '水', '远程').aspd === 1.25
    && Object.keys(I.terrainBonusFor(l1, x, y, '火', '远程')).length === 0);
}
ck('地形摘要可读', I.terrainSummary(l1).includes(' / '));

// 5. 数据表接入
ck('战术含合字与题铭', ['fuse', 'inscribe'].every(id => C.TACTICS.some(t => t.id === id)));
ck('事件含共鸣与地貌迁移', ['resonance', 'terrainShift'].every(k => C.BATTLE_EVENTS.some(e => e.kind === k)));
ck('阵法含字根同源', C.FORMATIONS.some(f => f.id === 'zigen'));
ck('成就含合字与九宫', C.ACHIEVEMENTS.some(a => a.id === 'first-fusion')
  && C.ACHIEVEMENTS.some(a => a.id === 'terrain-walker'));
ck('字根兵 5 名且带字根标签', D.SOLDIER_DATA.filter(s => s.tags.includes('字根')).length === 5);
ck('新兵种技能均有定义', D.SOLDIER_DATA.slice(16).every(s => s.skill && s.skillDesc));

// 6. 引擎接入与合字实战
G.game.settings.difficulty = 2;
G.game.deployedIds = [17, 18, 19, 20, 21];
const st = EN.initBattleState('campaign', 1);
ck('战斗态携带九宫地形', st.terrain.length === 9 && st.terrainShift === 0 && st.fusionCount === 0);
ck('地形写入战报首屏', st.log.some(l => l.includes('九宫地形')));
ck('进入战场记地形阅历', G.game.innovation.terrainsSeen.length >= 3);
ck('metrics 含相克计数', st.metrics.elementalStrikes === 0);

const mk = (soldierId, x, y) => U.createUnit(D.SOLDIER_DATA.find(s => s.id === soldierId), x, y, 'player', st);
const a = mk(19, 0.3, 0.7), b = mk(20, 0.6, 0.7); // 日 + 月 → 明
st.units.push(a, b);
const before = st.units.length;
const r1 = EN.tryFuse(st);
ck('合字生成合体字', r1.fused && r1.recipe.result === '明' && st.fusionCount === 1);
const fused = st.units.find(u => u.fused);
ck('合体字带合文技能与来源', !!fused && fused.char === '明' && fused.skill === '合文'
  && JSON.stringify(fused.fusionFrom) === '["日","月"]');
ck('合体字属性按两字收敛', !!fused && fused.atk < a.atk + b.atk && fused.maxHp < a.maxHp + b.maxHp,
  fused ? `${fused.atk}/${a.atk + b.atk}` : '');
ck('合字后场上单位数 -1', st.units.length === before - 1);
ck('合字写入战报与档案', st.log.some(l => l.startsWith('合字：') || l.startsWith('二阶合字：')) && G.game.innovation.fusions >= 1
  && G.game.innovation.fusionChars.includes('明'));

// 无配方 → 拆字为锋
st.units = [mk(1, 0.3, 0.7), mk(3, 0.6, 0.7)];
const r2 = EN.tryFuse(st);
ck('无配方走拆字兜底', !r2.fused && st.timedBuffs.some(b => b.kind === 'split'));
ck('拆字写入战报', st.log.some(l => l.startsWith('拆字为锋')));

// 题铭战术
const manaBefore = st.mana;
ck('题铭战术消耗蓝量并挂共鸣', EN.useTactic(st, 'inscribe') && st.mana < manaBefore
  && st.timedBuffs.some(b => b.kind === 'resonance'));
// 合字战术走 useTactic 全链路
st.units = [mk(19, 0.3, 0.7), mk(20, 0.6, 0.7)];
st.mana = 200;
ck('合字战术可经 useTactic 调用', EN.useTactic(st, 'fuse') && st.units.some(u => u.fused));

// 7. 成就上下文
const ac = EN.achievementContext();
ck('成就上下文含字理统计', ac.fusions >= 1 && ac.terrainsSeen >= 3 && ac.elementalStrikes >= 0);

const fail = out.filter(x => !x.ok);
console.log(`\n字理新编 · 逻辑单测 ${out.length - fail.length}/${out.length} PASSED`);
if (fail.length) console.log(JSON.stringify(fail, null, 2));
else console.log(out.map(x => '  ✓ ' + x.n + (x.detail ? '  ' + x.detail.slice(0, 70) : '')).join('\n'));
process.exit(fail.length ? 1 : 0);
