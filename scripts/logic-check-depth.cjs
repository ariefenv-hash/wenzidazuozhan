/**
 * 机制深耕 · 逻辑层单测（纯 Node，无浏览器）
 * 覆盖偏旁连横 / 笔势 / 合体字档案 / 结构亲和 / 相生链长 / 合字最优对 / 落档闭环。
 * 用法：先编译 src/game 到 /tmp/wwtest2，再 node scripts/logic-check-depth.cjs /tmp/wwtest2
 */
const ROOT = process.argv[2] || '/tmp/wwtest2';
const I = require(ROOT + '/innovation.js');
const D = require(ROOT + '/soldiers.js');
const C = require(ROOT + '/content.js');
const G = require(ROOT + '/state.js');
const EN = require(ROOT + '/battle/engine.js');
const CB = require(ROOT + '/battle/combat.js');
const U = require(ROOT + '/battle/units.js');

const out = [];
const ck = (n, ok, d = '') => out.push({ n, ok: !!ok, detail: String(d) });

// 1. 合体字档案：修掉「合字后五行回退土」
ck('15 个合体字档案（含 4 个二阶破境）', I.FUSION_GLYPHS.length === 15
  && I.FUSION_GLYPHS.filter(g => g.structure === '品字').length >= 3, I.FUSION_GLYPHS.length);
ck('档案与合字谱结果一一对应', I.FUSION_RECIPES.every(r => I.FUSION_GLYPHS.some(g => g.char === r.result))
  && I.FUSION_GLYPHS.every(g => I.FUSION_RECIPES.some(r => r.result === g.char)));
ck('21 字兵种档案未并入合体字', I.GLYPH_PROFILES.length === 21
  && I.GLYPH_PROFILES.every(g => !I.FUSION_GLYPHS.some(f => f.char === g.char)));
ck('合体字五行不再回退土', I.elementOf('明') === '火' && I.elementOf('江') === '水'
  && I.elementOf('炎') === '火' && I.elementOf('❓') === '土');
ck('合体字笔画/部首可读', I.strokesOf('明') === 8 && I.radicalOf('沐') === '氵');
ck('合体字档案结构合法', I.FUSION_GLYPHS.every(g => g.strokes > 0
  && ['独体', '左右', '上下', '半包围', '全包围', '品字'].includes(g.structure)
  && I.WU_XING.includes(g.element)));

// 2. 链函数口径
ck('链长倍率逐段叠加且封顶', I.chainFactor(1, 0.08, 3) === 1
  && Math.abs(I.chainFactor(3, 0.08, 3) - 1.16) < 1e-9
  && I.chainFactor(9, 0.08, 3) === I.chainFactor(4, 0.08, 3));
const baseNode = { char: '木', x: 0.5, y: 0.7 };
const wood = [
  { char: '杠', x: 0.53, y: 0.7 }, // 部首 木
  { char: '杲', x: 0.56, y: 0.7 }, // 部首 木
  { char: '杳', x: 0.59, y: 0.7 }, // 部首 木
  { char: '火', x: 0.62, y: 0.7 }, // 部首 火，断链
];
ck('同旁链按部首连通', I.radicalChain(baseNode, wood).length === 4,
  JSON.stringify(I.radicalChain(baseNode, [...wood, { char: '林', x: 0.65, y: 0.7 }])));
ck('同旁链不跨半径', I.radicalChain(baseNode, [{ char: '杠', x: 0.9, y: 0.7 }]).length === 1);
const genNodes = [
  { char: '火', x: 0.52, y: 0.7 },   // 木生火
  { char: '营', x: 0.54, y: 0.7 },   // 土：火生土
  { char: '师', x: 0.56, y: 0.7 },   // 金：土生金
];
ck('相生链按五行连通', I.generateChain(baseNode, genNodes).length === 4,
  I.generateChain(baseNode, genNodes).chars.join(','));
ck('相生链排除无涉字', I.generateChain(baseNode, [{ char: '日', x: 0.52, y: 0.7 }]).length === 2);

// 3. 笔势节奏
let t = I.emptyTempo();
const seq = [I.advanceTempo(t, 3), I.advanceTempo(t, 4), I.advanceTempo(t, 5)];
ck('笔画递增三连成势', !seq[0].formed && !seq[1].formed && seq[2].formed
  && seq[2].dir === 'up' && t.chains === 1, JSON.stringify(seq));
let t2 = I.emptyTempo();
I.advanceTempo(t2, 11); I.advanceTempo(t2, 9);
ck('笔画递减也成势且方向为收锋', I.advanceTempo(t2, 7).dir === 'down'
  && t2.chains === 1);
let t3 = I.emptyTempo();
I.advanceTempo(t3, 4); I.advanceTempo(t3, 7);
ck('同画为叠笔打断节奏', I.advanceTempo(t3, 7).count === 1 && t3.chains === 0);
let t4 = I.emptyTempo();
I.advanceTempo(t4, 3); I.advanceTempo(t4, 5);
const turn = I.advanceTempo(t4, 4);
ck('方向反转新链从两字起算', turn.count === 2 && turn.dir === 'down' && !turn.formed);
ck('笔势常量可读', I.TEMPO_BONUS.threshold === 3 && I.TEMPO_BONUS.upAspd > 1
  && I.TEMPO_BONUS.downAtk > 1 && I.TEMPO_BONUS.durationMs === 10000);

// 4. 结构亲和（唤醒 structure 字段，不改变地形主条件）
const cells = [{ col: 0, row: 0, id: 'mochi' }];
ck('6 地形各带亲和结构', I.TERRAINS.length === 6
  && I.TERRAINS.every(x => !!x.structure));
ck('墨池对水属左右结构叠加攻击', Math.abs((I.terrainBonusFor(cells, 0.1, 0.1, '沐', '辅助').atk ?? 0)
  - I.STRUCTURE_BONUS.atk) < 1e-9);
ck('结构不对齐时维持原加成', I.terrainBonusFor(cells, 0.1, 0.1, '水', '辅助').aspd === 1.25
  && I.terrainBonusFor(cells, 0.1, 0.1, '水', '辅助').atk === undefined);
ck('主条件不满足仍返回空', Object.keys(I.terrainBonusFor(cells, 0.1, 0.1, '火', '远程')).length === 0);

// 5. 战斗态接入
G.game.settings.difficulty = 2;
G.game.deployedIds = [17, 18, 19, 20, 21];
const st = EN.initBattleState('campaign', 1);
ck('战斗态带笔势初值', st.tempo && st.tempo.last === null && st.tempo.chains === 0);
ck('metrics 带三项新统计', st.metrics.radicalBest === 0 && st.metrics.generateBest === 0
  && st.metrics.tempoChains === 0);
st.mana = 999;
const ok1 = EN.deployById(st, 3, 0.3, 0.7);   // 弓 3 画
const ok2 = EN.deployById(st, 17, 0.4, 0.7);  // 木 4 画
const ok3 = EN.deployById(st, 5, 0.5, 0.7);   // 奴 5 画
ck('三次落子笔画递增成势', ok1 && ok2 && ok3 && st.tempo.chains === 1
  && st.metrics.tempoChains === 1 && st.timedBuffs.some(b => b.kind === 'tempo-up'));
ck('成势写入战报', st.log.some(l => l.startsWith('笔势（') && l.includes('成势')));
ck('成势后保留末字作下一链起点', st.tempo.count === 1 && st.tempo.last === 5);

// 6. 伤害链真实生效（关掉暴击与技能干扰）
const mkUnit = (char, x, y) => ({
  id: Math.random(), soldierId: 1, name: char, team: 'player', x, y,
  hp: 100, maxHp: 100, atk: 10, aspd: 1, moveSpeed: 1, detectRange: 0.25, attackRange: 0.1,
  attackCooldown: 0, attackInterval: 1, alive: true, weapon: 'w-gong', char, type: '近战',
  critRate: 0, critDmg: 0, skill: '无', skillUnlockLevel: 999, soldierLevel: 1,
  damageReduce: 0, buffMs: 0, frozenMs: 0, firstStrike: false,
  targetUnit: null, targetWall: null, targetBaseIndex: null, targetType: null,
  lockedTarget: false, moveDir: 1, state: 'idle', flashMs: 0, fused: false,
});
const atk = mkUnit('木', 0.5, 0.7);
const target = { hp: 100, maxHp: 100 };
const probe = (ally) => {
  const s = { units: [atk, ...(ally ? [ally] : [])], terrain: [], timedBuffs: [],
    metrics: { elementalStrikes: 0, radicalBest: 0, generateBest: 0 } };
  return CB.resolveDamage(atk, target, s);
};
const alone = probe(null);
const withRadical = probe(mkUnit('杠', 0.53, 0.7)); // 同部首 木
const withGenerate = probe(mkUnit('火', 0.53, 0.7)); // 木生火
ck('同旁链真实抬伤', Math.abs(withRadical.dmg / alone.dmg - (1 + I.RADICAL_BONUS.perLink)) < 1e-9,
  `${alone.dmg} → ${withRadical.dmg}`);
// 字理新编升级：成语算子在战斗中实时生效，「木+火」触发「薪火相传」字理增伤 +12%，
// 相生链期望倍率须显式乘上该成语系数，而非把它当噪声放宽容差。
const genIdiomAmp = 1 + I.activeIdiomsForChars(['木', '火'])
  .reduce((a, id) => a + (id.bonus.elementalAmp ?? 0), 0);
ck('薪火相传实时生效', genIdiomAmp === 1.12
  && I.activeIdiomsForChars(['木', '火']).some(id => id.id === 'xinhuo'));
ck('相生链真实抬伤（含成语字理增伤）',
  Math.abs(withGenerate.dmg / alone.dmg - (1 + I.GENERATE_BONUS.perLink) * genIdiomAmp) < 1e-9);
ck('伤害结果携带链长', withRadical.radical === 2 && withGenerate.generate === 2);
ck('题铭只放大相生链', (() => {
  const s = { units: [atk, mkUnit('火', 0.53, 0.7)], terrain: [],
    timedBuffs: [{ kind: 'resonance', remainingMs: 10000, team: 'player' }],
    metrics: { elementalStrikes: 0, radicalBest: 0, generateBest: 0 } };
  return Math.abs(CB.resolveDamage(atk, target, s).dmg / withGenerate.dmg - I.WU_XING_BONUS.resonance) < 1e-9;
})());
ck('收锋笔势抬伤且加暴击率', (() => {
  const s = { units: [atk], terrain: [],
    timedBuffs: [{ kind: 'tempo-down', remainingMs: 10000, team: 'player' }],
    metrics: { elementalStrikes: 0, radicalBest: 0, generateBest: 0 } };
  return Math.abs(CB.resolveDamage(atk, target, s).dmg / alone.dmg - I.TEMPO_BONUS.downAtk) < 1e-9;
})());

// 7. 合字最优对：11 式不再被「第一对」埋没
const mk = (id, x) => U.createUnit(D.SOLDIER_DATA.find(s => s.id === id), x, 0.7, 'player', st);
st.units = [mk(17, 0.2), mk(19, 0.3), mk(20, 0.35), mk(18, 0.8), mk(18, 0.85)];
const r = EN.tryFuse(st);
ck('多对可合时取评分最高的有序配方', r.fused && r.recipe.result === '杳', r.recipe && r.recipe.result);
ck('最优合字写入战报与档案', st.log.some(l => l.includes('→ 杳'))
  && G.game.innovation.fusionChars.includes('杳'));
ck('合体字带正确五行档案', I.elementOf(st.units.find(u => u.fused).char) === '木');

// 8. 落档闭链与成就上下文
st.metrics.radicalBest = 4; st.metrics.generateBest = 3; st.metrics.tempoChains = 2;
st.winner = 'player'; st.gameOver = true;
EN.finishBattle(st);
ck('结算落档三项统计', G.game.innovation.radicalBest === 4
  && G.game.innovation.generateBest === 3 && G.game.innovation.tempoChains >= 2,
  JSON.stringify(G.game.innovation));
const ac = EN.achievementContext();
ck('成就上下文带三项', ac.radicalBest === 4 && ac.generateBest === 3 && ac.tempoChains >= 2);
ck('新增 5 项配套成就', ['first-radical', 'radical-four', 'generate-three', 'first-tempo', 'tempo-master']
  .every(id => C.ACHIEVEMENTS.some(a => a.id === id)));
ck('同旁四连成就可触发', C.ACHIEVEMENTS.find(a => a.id === 'radical-four').check(ac)
  && C.ACHIEVEMENTS.find(a => a.id === 'generate-three').check(ac)
  && C.ACHIEVEMENTS.find(a => a.id === 'first-tempo').check(ac));

const fail = out.filter(x => !x.ok);
console.log(`\n机制深耕 · 逻辑单测 ${out.length - fail.length}/${out.length} PASSED`);
if (fail.length) console.log(JSON.stringify(fail, null, 2));
else console.log(out.map(x => '  ✓ ' + x.n + (x.detail ? '  ' + x.detail.slice(0, 70) : '')).join('\n'));
process.exit(fail.length ? 1 : 0);
