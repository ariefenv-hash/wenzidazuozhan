/**
 * 体验体检：机制可感知性 / 主动决策密度 / 乱点通关率
 *
 * 只读：不修改任何游戏数值、不注入假状态。直接调用编译后的游戏层
 * （initBattleState / deployById / useTactic / triggerInkBurst / tryFuse / stepBattle），
 * 与现有验证同口径；用真实战斗循环跑蒙特卡洛，从 state 逐帧观测机制是否出现。
 *
 * 用法：node scripts/experience-audit.cjs [logicDir]
 *   logicDir 默认 /data/workspace/r56-logic（tsc --module commonjs 产物）
 */
const path = require('path');
const R = process.argv[2] || '/data/workspace/r56-logic/';
const E = require(path.join(R, 'battle/engine.js'));
const S = require(path.join(R, 'state.js'));
const C = require(path.join(R, 'config.js'));
const I = require(path.join(R, 'innovation.js'));
const SOL = require(path.join(R, 'soldiers.js'));
const CT = require(path.join(R, 'content.js'));

const { CONFIG } = C;
const { SOLDIER_DATA } = SOL;
const DT = 0.05;
const MAX_STEPS = 8000;

// ── 机制观测器：逐帧从真实 state 判定「是否出现过」 ──────────────
const MECHANISMS = [
  // [键, 中文名, 是否需要玩家主动输入]
  ['deploy', '落字部署', 'active'],
  ['elemental', '五行相克', 'passive'],
  ['generate', '五行相生链', 'passive'],
  ['radical', '偏旁连横', 'passive'],
  ['idiom', '成语连阵', 'passive'],
  ['terrain', '九宫地形', 'passive'],
  ['tempo', '笔势成势', 'passive'],
  ['crit', '暴击', 'passive'],
  ['skill', '兵种技能', 'passive'],
  ['affix', '关卡词缀', 'auto'],
  ['event', '战场事件', 'auto'],
  ['autoDeploy', '自动部署', 'auto'],
  ['tactic', '战术指令', 'active'],
  ['inscribe', '题铭共鸣', 'active'],
  ['ink', '墨韵挥毫', 'active'],
  ['fusion', '合字/二阶破境', 'active'],
  ['resonanceBuff', '相生共鸣加成', 'active'],
];

function newObs() { const o = {}; for (const [k] of MECHANISMS) o[k] = 0; return o; }

function observe(st, obs, prev) {
  // 累计型：只看 state 自身的计数器/滚动日志增量
  if (st.metrics.elementalStrikes > (prev.elementalStrikes || 0)) obs.elemental++;
  if (st.metrics.generateBest > 1) obs.generate++;
  if (st.metrics.radicalBest > 1) obs.radical++;
  if (st.metrics.tempoChains > (prev.tempoChains || 0)) obs.tempo++;
  if (st.metrics.inkStrikes > (prev.inkStrikes || 0)) obs.ink++;
  if (st.metrics.tactics > (prev.tactics || 0)) obs.tactic++;
  if ((st.fusionCount || 0) > (prev.fusionCount || 0)) obs.fusion++;
  if (st.metrics.deployed > (prev.deployed || 0)) obs.deploy++;
  if (st.affixes.length) obs.affix++;
  if (st.activeEvent) obs.event++;
  if (S.game.settings.autoDeploy) obs.autoDeploy++;
  if (st.timedBuffs.some(b => b.kind === 'resonance' && b.team === 'player')) { obs.inscribe++; obs.resonanceBuff++; }
  const chars = st.units.filter(u => u.alive && u.team === 'player').map(u => u.char);
  if (I.activeIdiomsForChars(chars).length) obs.idiom++;
  // 地形：任一存活我方单位所处格产生实际加成
  for (const u of st.units) {
    if (!u.alive || u.team !== 'player') continue;
    const b = I.terrainBonusFor(st.terrain, u.x, u.y, u.char, u.type);
    if (Object.keys(b).length) { obs.terrain++; break; }
  }
  const recent = st.log.slice(0, 6).join('|');
  if (recent.includes('暴击')) obs.crit++;
  if (/\[[^\]]+\]/.test(recent)) obs.skill++;
  return { elementalStrikes: st.metrics.elementalStrikes, tempoChains: st.metrics.tempoChains,
    inkStrikes: st.metrics.inkStrikes, tactics: st.metrics.tactics,
    deployed: st.metrics.deployed, fusionCount: st.fusionCount || 0 };
}

// ── 策略：玩家输入强度 ────────────────────────────────────────
// intervalSec = 每隔多久尝试一次落字；0 = 完全不点
// 其余开关控制 3 个额外主动入口（战术 / 墨韵 / 合字）
const STRATEGIES = [
  { id: 'zero', name: '零输入', interval: 0, tactics: false, ink: false, fuse: false },
  { id: 'sparse', name: '乱点·极疏(8s)', interval: 8, tactics: false, ink: false, fuse: false },
  { id: 'casual', name: '乱点·稍到位(4s)', interval: 4, tactics: false, ink: false, fuse: false },
  { id: 'dense', name: '乱点·密(2s)', interval: 2, tactics: false, ink: false, fuse: false },
  { id: 'active', name: '密点+主动入口', interval: 2, tactics: true, ink: true, fuse: true },
];

const ALL_TACTICS = ['reinforce', 'heal', 'storm', 'freeze', 'haste', 'fuse', 'inscribe'];

function runOne(level, strategy) {
  // 每局从干净存档起步：已解锁全部兵种、满级、关闭自动部署
  S.applyState(S.createInitialState());
  S.game.settings.difficulty = 2;
  S.game.settings.autoDeploy = false;
  S.game.maxUnlockedLevel = Math.max(level, 1);
  SOLDIER_DATA.forEach(s => { s.owned = true; s.level = 30; s.ascension = 0; s.fragments = 99; });
  S.game.deployedIds = [14, 7, 9, 3, 5, 11]; // 六形态覆盖手牌

  const st = E.initBattleState('campaign', level);
  const obs = newObs();
  let prev = {}, steps = 0, acc = 0, inputs = 0;
  const seenLog = [];
  while (!st.gameOver && steps < MAX_STEPS) {
    if (strategy.interval > 0) {
      acc += DT;
      if (acc >= strategy.interval) {
        acc = 0;
        // 「乱点」：随机手牌 + 随机下半区落点，不做地形/五行判断
        const id = st.hand[Math.floor(Math.random() * st.hand.length)];
        const x = 0.05 + Math.random() * 0.9, y = 0.52 + Math.random() * 0.45;
        if (E.deployById(st, id, x, y)) inputs++;
      }
    }
    if (strategy.ink && (st.ink || 0) >= I.INK_BURST.max) { if (E.triggerInkBurst(st)) inputs++; }
    if (strategy.fuse && steps % 100 === 0) { const r = E.tryFuse(st); if (r.fused) inputs++; }
    if (strategy.tactics && steps % 80 === 0) {
      const t = ALL_TACTICS[Math.floor(Math.random() * ALL_TACTICS.length)];
      if (E.useTactic(st, t)) inputs++;
    }
    E.stepBattle(st, DT);
    prev = observe(st, obs, prev);
    steps++;
  }
  const won = st.winner === 'player';
  const sec = st.elapsedMs / 1000;
  const triggered = MECHANISMS.filter(([k]) => obs[k] > 0).map(([k]) => k);
  const activeTriggered = MECHANISMS.filter(([k, , kind]) => kind === 'active' && obs[k] > 0).map(([k]) => k);
  return {
    level, strategy: strategy.id, won, sec, steps, inputs,
    deploys: st.metrics.deployed, damage: Math.round(st.metrics.damage), kills: st.metrics.kills,
    tactics: st.metrics.tactics, inkStrikes: st.metrics.inkStrikes || 0,
    tempoChains: st.metrics.tempoChains, tier2Fusions: st.metrics.tier2Fusions,
    radicalBest: st.metrics.radicalBest, generateBest: st.metrics.generateBest,
    elementalStrikes: st.metrics.elementalStrikes, wave: st.wave,
    obs, triggered, activeTriggered, affixes: st.affixes.slice(),
    enemyHpLeft: st.enemyBase.chars.filter(c => c.alive).length,
  };
}

// ── 批次 ─────────────────────────────────────────────────────
const LEVELS = [1, 3, 6, 8, 11, 14, 16, 21, 25, 30];
const REPEATS = Number(process.env.AUDIT_REPEATS || 12);

const results = [];
for (const level of LEVELS) {
  for (const strategy of STRATEGIES) {
    for (let r = 0; r < REPEATS; r++) results.push(runOne(level, strategy));
  }
}

function agg(rs) {
  const n = rs.length;
  const wins = rs.filter(x => x.won).length;
  const avg = k => +(rs.reduce((a, x) => a + x[k], 0) / n).toFixed(2);
  const mech = {};
  for (const [k] of MECHANISMS) mech[k] = +(100 * rs.filter(x => x.obs[k] > 0).length / n).toFixed(1);
  return { n, winRate: +(100 * wins / n).toFixed(1), sec: avg('sec'), inputs: avg('inputs'),
    deploys: avg('deploys'), damage: avg('damage'), tactics: avg('tactics'),
    inkStrikes: avg('inkStrikes'), tempoChains: avg('tempoChains'),
    mechCoverage: +rs.reduce((a, x) => a + x.triggered.length, 0) / n,
    activeCoverage: +rs.reduce((a, x) => a + x.activeTriggered.length, 0) / n,
    mech };
}

const report = { generatedAt: new Date().toISOString(), levels: LEVELS, repeats: REPEATS,
  strategies: STRATEGIES.map(s => ({ id: s.id, name: s.name, interval: s.interval })),
  mechanisms: MECHANISMS.map(([k, name, kind]) => ({ key: k, name, kind })),
  byStrategy: {}, byLevel: {}, raw: results };

for (const st of STRATEGIES) report.byStrategy[st.id] = agg(results.filter(x => x.strategy === st.id));
for (const lv of LEVELS) {
  report.byLevel[lv] = {};
  for (const st of STRATEGIES) report.byLevel[lv][st.id] = agg(results.filter(x => x.level === lv && x.strategy === st.id));
}

const out = path.join(__dirname, '..', 'docs', 'experience-audit.json');
require('fs').writeFileSync(out, JSON.stringify(report, null, 1));

// ── 控制台摘要 ───────────────────────────────────────────────
console.log('=== 体验体检 · 机制可感知性 ===');
console.log(`样本 ${results.length} 局 | 关卡 ${LEVELS.join(',')} | 每格 ${REPEATS} 局\n`);
console.log('策略'.padEnd(20), '胜率'.padStart(6), '时长'.padStart(8), '输入'.padStart(7), '落字'.padStart(7), '机制种数'.padStart(9), '主动种数'.padStart(9));
for (const st of STRATEGIES) {
  const a = report.byStrategy[st.id];
  console.log(st.name.padEnd(18), String(a.winRate + '%').padStart(7), String(a.sec + 's').padStart(8),
    String(a.inputs).padStart(7), String(a.deploys).padStart(7), String(a.mechCoverage.toFixed(1)).padStart(9), String(a.activeCoverage.toFixed(1)).padStart(9));
}
console.log('\n=== 乱点·稍到位(4s) 关卡胜率 ===');
for (const lv of LEVELS) {
  const a = report.byLevel[lv].casual;
  const d = report.byLevel[lv].dense;
  const ac = report.byLevel[lv].active;
  console.log(`  关${String(lv).padStart(3)} 词缀[${results.find(x => x.level === lv).affixes.join('+') || '无'}] 乱点 ${String(a.winRate).padStart(5)}% | 密点 ${String(d.winRate).padStart(5)}% | 主动 ${String(ac.winRate).padStart(5)}% | 乱点触发机制 ${a.mechCoverage.toFixed(1)} 种`);
}
console.log('\n=== 乱点·稍到位 机制触发率(%) ===');
const cas = report.byStrategy.casual.mech;
for (const [k, name, kind] of MECHANISMS) console.log(`  ${name.padEnd(16)} ${String(cas[k]).padStart(6)}%  ${kind}`);
console.log('\n报告:', out);
