/**
 * 战斗特效专项（真 Chrome + Playwright）。
 * 用法：node docs/verify-battle-fx.mjs [baseURL]
 * 依赖：先 npm run build 并起静态服务（python3 -m http.server -d dist 8941）。
 *
 * 验证：发箭等特效由真实攻击抽头触发、多兵种分流、飘字取自战报、
 * 不拦拖拽、数量封顶、开关/减少动效全关、明暗配色跟随、零 pageerror。
 */
import { chromium } from '/opt/yb/runtimes/node/24/lib/node_modules/playwright/index.mjs';
const URL = process.argv[2] || 'http://127.0.0.1:8941/';
const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
});
const checks = [];
const ck = (n, ok, d = '') => checks.push({ n, ok: !!ok, detail: String(d) });
const KEY = 'words-war-m3e-save-v1';
const FONT_HOST = /fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net/;

const save = (over = {}) => ({
  version: 3,
  resources: { gold: 99999, diamond: 9999, exp: 999 },
  maxUnlockedLevel: 1,
  headquarters: { camp: { level: 1, hp: 3600, maxHp: 3600, mana: 200, maxMana: 200, hpPerLevel: 40, manaPerLevel: 2 } },
  deployedIds: [14, 7, 9, 3, 5, 1], // 炮/营/司/弓/奴/兵：覆盖 shell/bolt/bullet/arrow/thrust/slash
  stats: { wins: 0, losses: 0, deployedUnits: 0, tacticsUsed: 0, eventsSeen: 0, totalDamage: 0 },
  achievements: [], trialBest: 0, arenaWins: 0, shopOffers: [], runeId: null,
  settings: { difficulty: 2, battleSpeed: 2, autoDeploy: false, sound: false, reduceMotion: false },
  scrollInventory: [], equips: {}, formationId: 'fengshi', formationsUsed: ['fengshi'],
  bounties: { date: '2026-01-01', ids: [], claimed: [], baseline: {} },
  bountiesClaimed: 0, recruits: 0, affixesSeen: [], lastMvpDamage: 0,
  soldiers: Array.from({ length: 16 }, (_, i) => ({ id: i + 1, owned: true, level: 20, ascension: 0, fragments: 99 })),
  ...over,
});

async function open(over = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const errs = [], http = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('response', r => { if (r.status() >= 400 && !FONT_HOST.test(r.url())) http.push(r.status() + ' ' + r.url()); });
  p.on('console', m => { if (m.type() === 'error' && !FONT_HOST.test(m.text()) && !/ORB|CORS|ERR_FAILED/.test(m.text())) errs.push('console:' + m.text()); });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(500);
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(save(over))]);
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(600);
  return { ctx, p, errs, http };
}

const collect = p => p.evaluate(() => {
  const es = [...document.querySelectorAll('[data-fx]')];
  const kinds = {};
  for (const e of es) { const k = e.getAttribute('data-fx'); kinds[k] = (kinds[k] || 0) + 1; }
  return { kinds, ids: new Set(es.map(e => e.getAttribute('data-fx-id'))).size,
    pe: es.length ? getComputedStyle(es[0]).pointerEvents : 'none',
    layerPE: getComputedStyle(document.querySelector('[data-fx]')?.parentElement || document.body).pointerEvents,
    lines: document.querySelectorAll('[data-fx-line]').length };
});

// ── A. 特效开启：两场战斗合并覆盖全部武器形态 ─────────
{
  // 第一场：远程/中远程六形态；第二场：近战/辅助，补 slash 与 aura
  const lv30 = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, owned: true, level: 30, ascension: 0, fragments: 99 }));
  // 第四场用「隐（影袭首次必暴击）」+ lv30 真实机制稳定暴击/技能短标签，不注入假状态
  const scenes = [
    { hand: [14, 7, 9, 3, 5, 11], over: {} },
    { hand: [1, 2, 4, 6, 8, 12], over: {} },
    { hand: [14, 7, 9, 3, 5, 11], over: {} },
    { hand: [15, 14, 11, 3, 5, 10], over: { soldiers: lv30,
        settings: { difficulty: 1, battleSpeed: 3, autoDeploy: true, sound: false, reduceMotion: false } } },
  ];
  const seen = {};
  let maxIds = 0, pe = 'none', layerPE = 'none', lineCount = 0, errsAll = [], httpAll = [];
  for (const { hand, over } of scenes) {
    const { ctx, p, errs, http } = await open({ deployedIds: hand, ...over });
    errsAll = errsAll.concat(errs); httpAll = httpAll.concat(http);
    await p.getByRole('button', { name: /出征 第/ }).click();
    await p.waitForTimeout(700);
    const cards = p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ });
    const labels = await cards.allInnerTexts();
    ck(`手牌 ${hand.join(',')} 覆盖 6 种武器形态`, labels.length >= 6, labels.map(t => t.split('\n')[0]).join('/'));
    for (let i = 0; i < 6; i++) {
      const bb = await cards.nth(i).boundingBox();
      if (!bb) continue;
      await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await p.mouse.down(); await p.mouse.up();
      await p.waitForTimeout(80);
    }
    const deploy = await collect(p);
    ck(`落字生成 deploy 光环（${hand.join(',')}）`, (deploy.kinds.deploy || 0) >= 1, JSON.stringify(deploy.kinds));
    for (let i = 0; i < 72; i++) {
      await p.waitForTimeout(180);
      // 中途补一次部署：避免早夭兵种（尤其慢速炮）整场没摸到射程
      if (i === 26) {
        for (let j = 0; j < 6; j++) {
          const bb2 = await cards.nth(j).boundingBox();
          if (bb2) { await p.mouse.move(bb2.x + bb2.width / 2, bb2.y + bb2.height / 2); await p.mouse.down(); await p.mouse.up(); }
        }
      }
      const d = await collect(p);
      for (const k in d.kinds) seen[k] = (seen[k] || 0) + d.kinds[k];
      maxIds = Math.max(maxIds, d.ids);
      lineCount = Math.max(lineCount, d.lines);
      if (d.kinds.arrow || d.kinds.slash) { pe = d.pe; layerPE = d.layerPE; }
    }
    // 截图证据只在显式要更新时落盘，避免每次复跑污染工作区
    if (process.env.FX_WRITE_SHOTS === '1') {
      await p.screenshot({ path: hand[0] === 14 ? 'docs/shot-fx-battle.png' : 'docs/shot-fx-melee.png' });
    }
    await ctx.close();
  }
  ck('出现发箭 arrow（弓）', (seen.arrow || 0) > 0, JSON.stringify(seen));
  ck('出现法术弹 bolt（营/咒）', (seen.bolt || 0) > 0);
  ck('出现炮弹 shell（炮）', (seen.shell || 0) > 0);
  ck('出现枪弹 bullet（司）', (seen.bullet || 0) > 0);
  ck('出现突刺 thrust（奴/旗）', (seen.thrust || 0) > 0);
  ck('出现斩击 slash（近战）', (seen.slash || 0) > 0, JSON.stringify(seen));
  ck('出现辅助柔光 aura（医）', (seen.aura || 0) > 0);
  ck('出现伤害飘字 dmg', (seen.dmg || 0) > 0);
  ck('出现暴击/技能短标签 label', (seen.label || 0) > 0);
  ck('特效种类 >= 9（多形态分流）', Object.keys(seen).length >= 9, Object.keys(seen).join(','));
  ck('特效数量封顶 <= 110', maxIds <= 110, maxIds);
  ck('特效元素 pointer-events:none（不拦拖拽）', pe === 'none', pe);
  ck('特效层 pointer-events:none', layerPE === 'none', layerPE);
  ck('出现 SVG 箭道轨迹线', lineCount > 0, lineCount);
  ck('特效全路：零 pageerror', errsAll.length === 0, errsAll.slice(0, 2).join(' | '));
  ck('特效全路：本地零 4xx', httpAll.length === 0, httpAll.slice(0, 2).join(' | '));
}

// ── B. 开关关闭 / 减少动效 → 全关 ──────────────────────
{
  const { ctx, p, errs } = await open();
  // 界面框架收敛轮：设置已收进「更多」抽屉，展开态 rail 需先收起
  await p.locator('button[aria-label="收起侧边导航栏"]').click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: '更多页面' }).first().click(); await p.waitForTimeout(350);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click(); await p.waitForTimeout(400);
  const sw = p.locator('[aria-label="战斗特效开关"]').first();
  ck('设置页有战斗特效开关', await sw.count() === 1);
  await sw.click(); await p.waitForTimeout(200);
  ck('开关写入 localStorage=off', await p.evaluate(() => localStorage.getItem('words-war-battle-fx-v1')) === 'off');
  await p.getByRole('button', { name: '出征' }).first().click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(600);
  const cards = p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ });
  for (let i = 0; i < 3; i++) {
    const bb = await cards.nth(i).boundingBox();
    if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.up(); }
  }
  await p.waitForTimeout(5500);
  let none = await collect(p);
  ck('关闭开关后无任何特效 DOM', none.ids === 0, JSON.stringify(none.kinds));
  ck('关闭开关后战斗照常推进（战报/场上字）', /场上|蓝/.test(await p.locator('main').innerText()));
  ck('关闭路：零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}
{
  const { ctx, p, errs } = await open({ settings: { difficulty: 2, battleSpeed: 2, autoDeploy: false, sound: false, reduceMotion: true } });
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(600);
  const bb = await p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ }).first().boundingBox();
  if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.up(); }
  await p.waitForTimeout(3500);
  const none = await collect(p);
  ck('减少动效开启时无特效 DOM', none.ids === 0, JSON.stringify(none.kinds));
  ck('减少动效路：零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── C. 明暗配色跟随 + 紧凑窗口 ─────────────────────────
{
  const { ctx, p, errs } = await open();
  await p.locator('header button[aria-label^="切换到"]').first().click(); await p.waitForTimeout(250);
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(700);
  const bb = await p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ }).first().boundingBox();
  if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.up(); }
  let color = null;
  for (let i = 0; i < 30; i++) {
    await p.waitForTimeout(250);
    color = await p.evaluate(() => {
      const e = document.querySelector('[data-fx="deploy"], [data-fx="arrow"]');
      if (!e) return null;
      const cs = getComputedStyle(e);
      return { border: cs.borderColor, bg: cs.backgroundColor,
        primary: getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim() };
    });
    if (color) break;
  }
  ck('暗色下特效元素存在', !!color, JSON.stringify(color));
  if (color) {
    const hex = color.primary.replace('#', '');
    const rgb = `rgb(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)})`;
    ck('特效颜色跟随暗色 primary 令牌', color.border === rgb || color.bg === rgb,
      `${color.border} / ${color.bg} vs ${rgb}`);
  }
  for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [1280, 800]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
    ck(`${w}px 无横向溢出`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
  }
  ck('明暗/紧凑窗口路：零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

await b.close();
const fail = checks.filter(c => !c.ok);
for (const c of checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.n}${c.detail ? '  ' + c.detail : ''}`);
console.log(`\n  === ${checks.length} 项 / 失败 ${fail.length} ===`);
process.exit(fail.length ? 1 : 0);
