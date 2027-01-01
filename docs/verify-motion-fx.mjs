/**
 * 动效 / 交互 / 特效全面提升专项（真 Chrome + Playwright）。
 * 用法：node docs/verify-motion-fx.mjs [baseURL]
 *
 * 覆盖：路由入场、明暗过渡、抽屉/toast 进出、动效开关与即时演示、
 * 跟手拖影 / 落点准星 / 键盘落子 / 无效抖动 / 棋盘微震 / 触感开关、
 * 18 种战斗特效全形态（含击杀爆散、连斩横幅、暴击冲击波、治疗柔光、
 * 攻城冲击、事件波、出场环）、减少动效全关、明暗配色、4 视口、零 pageerror。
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
  deployedIds: [14, 7, 9, 3, 5, 11],
  stats: { wins: 0, losses: 0, deployedUnits: 0, tacticsUsed: 0, eventsSeen: 0, totalDamage: 0 },
  achievements: [], trialBest: 0, arenaWins: 0, shopOffers: [], runeId: null,
  settings: { difficulty: 2, battleSpeed: 2, autoDeploy: false, sound: false, reduceMotion: false },
  scrollInventory: [], equips: {}, formationId: 'fengshi', formationsUsed: ['fengshi'],
  bounties: { date: '2026-01-01', ids: [], claimed: [], baseline: {} },
  bountiesClaimed: 0, recruits: 0, affixesSeen: [], lastMvpDamage: 0,
  soldiers: Array.from({ length: 16 }, (_, i) => ({ id: i + 1, owned: true, level: 20, ascension: 0, fragments: 99 })),
  ...over,
});

async function open(over = {}, viewport = { width: 1280, height: 900 }) {
  const ctx = await b.newContext({ viewport });
  const p = await ctx.newPage();
  const errs = [], http = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('response', r => { if (r.status() >= 400 && !FONT_HOST.test(r.url())) http.push(r.status() + ' ' + r.url()); });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(450);
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(save(over))]);
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(600);
  return { ctx, p, errs, http };
}

const cnt = (p, sel) => p.evaluate(s => Number(document.querySelector(s)?.getAttribute('data-motion-count') ?? 0), sel);
const fxCollect = p => p.evaluate(() => {
  const es = [...document.querySelectorAll('[data-fx]')];
  const kinds = {};
  for (const e of es) { const k = e.getAttribute('data-fx'); kinds[k] = (kinds[k] || 0) + 1; }
  return { kinds, ids: new Set(es.map(e => e.getAttribute('data-fx-id'))).size,
    lines: document.querySelectorAll('[data-fx-line]').length,
    pe: es.length ? getComputedStyle(es[0]).pointerEvents : 'none' };
});

// ── A. 界面动效 / 交互增强 ────────────────────────────────
{
  const { ctx, p, errs, http } = await open();
  ck('路由舞台存在（data-route-stage）', await p.locator('[data-route-stage]').count() === 1);
  const c0 = await cnt(p, '[data-route-stage]');
  ck('首屏路由入场动画已播放', c0 >= 1, c0);
  // 界面框架收敛轮：设置已收进「更多」抽屉，展开态 rail 需先收起
  await p.locator('button[aria-label="收起侧边导航栏"]').click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: '更多页面' }).first().click(); await p.waitForTimeout(350);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click(); await p.waitForTimeout(80);
  const c1 = await cnt(p, '[data-route-stage]');
  ck('路由切换重放入场动画', c1 > c0, `${c0} -> ${c1}`);
  ck('舞台跟随新路由', await p.locator('[data-route-stage]').getAttribute('data-route-stage') === 'settings');

  // 即时演示 + 界面动效开关
  const demo = p.locator('[data-motion-demo="press"]');
  ck('设置页有动效演示按钮', await demo.count() === 1);
  await demo.click(); await p.waitForTimeout(60);
  ck('演示按钮播放 WAAPI 动画', (await cnt(p, '[data-motion-demo="press"]')) >= 1);
  await p.locator('[aria-label="界面动效开关"]').first().click(); await p.waitForTimeout(120);
  ck('界面动效开关写入 localStorage=off',
    await p.evaluate(() => localStorage.getItem('words-war-ui-motion-v1')) === 'off');
  const cOff = await cnt(p, '[data-motion-demo="press"]');
  await demo.click(); await p.waitForTimeout(60);
  ck('关闭后不再播放界面动画', (await cnt(p, '[data-motion-demo="press"]')) === cOff, cOff);
  await p.locator('[aria-label="界面动效开关"]').first().click(); await p.waitForTimeout(120);
  await demo.click(); await p.waitForTimeout(60);
  ck('重新开启后动画恢复', (await cnt(p, '[data-motion-demo="press"]')) === cOff + 1);
  await p.locator('[aria-label="触感反馈开关"]').first().click(); await p.waitForTimeout(120);
  ck('触感开关写入 localStorage=on',
    await p.evaluate(() => localStorage.getItem('words-war-haptic-v1')) === 'on');
  // 升级版把口径收进 InfoButton → toast，点开读真实文案（比扫 innerText 更严）
  await p.getByRole('button', { name: '动效与反馈说明' }).click(); await p.waitForTimeout(220);
  const motionToast = await p.locator('[data-toast-stage]').innerText().catch(() => '');
  ck('设置页写明减少动效接管口径',
    motionToast.includes('路由入场、抽屉进出、按压回弹与暴击微震'), motionToast.slice(0, 90));

  // 明暗过渡
  const sw = p.locator('header button[aria-label^="切换到"]').first();
  await sw.click(); await p.waitForTimeout(60);
  ck('明暗切换启用 body 内联过渡',
    (await p.evaluate(() => document.body.style.transition)).includes('background-color'));
  await p.waitForTimeout(360);
  ck('暗色 primary 令牌生效', (await p.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim())) === '#84D2E6');

  // 抽屉进出（紧凑窗口）
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(150);
  await p.getByRole('button', { name: '更多页面' }).click(); await p.waitForTimeout(140);
  ck('抽屉 sheet 挂载', await p.locator('[data-drawer="sheet"]').count() === 1);
  ck('抽屉播放入场动画', (await cnt(p, '[data-drawer="sheet"]')) >= 1);
  ck('遮罩播放入场动画', (await cnt(p, '[data-drawer="scrim"]')) >= 1);
  await p.locator('[aria-label="关闭更多页面"]').click(); await p.waitForTimeout(300);
  ck('退场动画后抽屉卸载', await p.locator('[data-drawer="sheet"]').count() === 0);
  await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(150);

  // 战斗屏交互
  await p.getByRole('button', { name: '出征' }).first().click(); await p.waitForTimeout(200);
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(700);
  const cards = p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ });
  const fieldOf = () => p.evaluate(() => Number((document.querySelector('main')?.innerText || '').match(/场上\s*(\d+)\s*字/)?.[1] ?? -1));
  ck('手牌按钮带可达性标签', (await cards.first().getAttribute('aria-label') || '').includes('轻点或回车'));
  const before = await fieldOf();
  await cards.first().focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(180);
  const afterKey = await fieldOf();
  ck('键盘 Enter 快速落子', afterKey > before, `${before} -> ${afterKey}`);
  ck('键盘落子带成功回弹动画', (await cnt(p, '[aria-label*="轻点或回车"]')) >= 1);

  // 拖拽回显 + 准星
  const bb = await cards.nth(1).boundingBox();
  const board = await p.locator('[style*="aspect-ratio"]').first().boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.mouse.down(); await p.waitForTimeout(80);
  ck('跟手拖影出现', await p.locator('[data-drag-echo]').count() === 1);
  ck('落点十字准星出现', await p.locator('[data-drop-guide]').count() === 2);
  const echo0 = await p.locator('[data-drag-echo]').boundingBox();
  await p.mouse.move(board.x + board.width * 0.4, board.y + board.height * 0.72); await p.waitForTimeout(80);
  const echo1 = await p.locator('[data-drag-echo]').boundingBox();
  ck('拖影跟随指针移动', Math.hypot(echo1.x - echo0.x, echo1.y - echo0.y) > 20);
  await p.mouse.up(); await p.waitForTimeout(140);
  ck('落子后拖影与准星清除', await p.locator('[data-drag-echo]').count() === 0
    && await p.locator('[data-drop-guide]').count() === 0);

  // 无效落点：上半区松手 → toast + 抖动
  const bb2 = await cards.nth(2).boundingBox();
  await p.mouse.move(bb2.x + bb2.width / 2, bb2.y + bb2.height / 2); await p.mouse.down();
  await p.mouse.move(board.x + board.width * 0.5, board.y + board.height * 0.2, { steps: 5 });
  await p.mouse.up(); await p.waitForTimeout(180);
  ck('无效落点弹出提示', await p.locator('[role="status"]').count() === 1);
  ck('提示带入场动画', (await cnt(p, '[role="status"]')) >= 1);
  ck('棋盘播放无效抖动', (await cnt(p, '[style*="aspect-ratio"]')) >= 1);
  await p.waitForTimeout(2600);
  ck('提示到时退场', await p.locator('[role="status"]').count() === 0);

  // 棋盘微震（战斗中重击）
  let kick = 0;
  for (let i = 0; i < 40; i++) {
    await p.waitForTimeout(180);
    kick = Math.max(kick, await cnt(p, '[style*="aspect-ratio"]'));
  }
  ck('战斗中棋盘有重击微震', kick >= 1, kick);
  ck('A 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  ck('A 段本地零 4xx', http.length === 0, http.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── B. 18 种战斗特效全形态 ────────────────────────────────
{
  // 四场分工：远程形态+高暴击 / 近战辅助 / 连斩与暴击主攻 / 低血大本营攻城
  // 用「影袭首次必暴击」「低难度高等级我方」等真实机制提高稀有形态的稳定性，
  // 不注入任何假状态，断言仍基于多场累计真实出现。
  const lv30 = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, owned: true, level: 30, ascension: 0, fragments: 99 }));
  const scenes = [
    { over: { deployedIds: [14, 7, 9, 3, 5, 11] }, ticks: 70 },
    { over: { deployedIds: [1, 2, 4, 6, 8, 12], soldiers: lv30 }, ticks: 70 },
    { over: { deployedIds: [15, 14, 11, 3, 5, 10], soldiers: lv30,
        settings: { difficulty: 1, battleSpeed: 3, autoDeploy: true, sound: false, reduceMotion: false } }, ticks: 120 },
    { over: { deployedIds: [9, 15, 14, 3, 5, 10], soldiers: lv30,
        settings: { difficulty: 1, battleSpeed: 3, autoDeploy: true, sound: false, reduceMotion: false } }, ticks: 120 },
    { over: { deployedIds: [14, 7, 9, 3, 15, 10],
        headquarters: { camp: { level: 1, hp: 90, maxHp: 90, mana: 200, maxMana: 200, hpPerLevel: 40, manaPerLevel: 2 } },
        settings: { difficulty: 1, battleSpeed: 3, autoDeploy: true, sound: false, reduceMotion: false } }, ticks: 90 },
    { over: { deployedIds: [11, 7, 16, 12, 3, 15], soldiers: lv30 }, ticks: 70 },
    // thrust 来自 w-mao（奴/旗/日）；三者同场 + lv30 保证长枪突刺形态稳定出现
    { over: { deployedIds: [5, 13, 19, 3, 15, 10], soldiers: lv30,
        settings: { difficulty: 1, battleSpeed: 3, autoDeploy: true, sound: false, reduceMotion: false } }, ticks: 120 },
  ];
  const seen = {};
  let maxIds = 0, lines = 0, pe = 'none', errsAll = [], httpAll = [];
  for (const sc of scenes) {
    const { ctx, p, errs, http } = await open(sc.over);
    errsAll = errsAll.concat(errs); httpAll = httpAll.concat(http);
    await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(650);
    const cards = p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ });
    for (let i = 0; i < 6; i++) {
      const bbi = await cards.nth(i).boundingBox();
      if (bbi) { await p.mouse.move(bbi.x + bbi.width / 2, bbi.y + bbi.height / 2); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(60); }
    }
    for (let i = 0; i < sc.ticks; i++) {
      await p.waitForTimeout(150);
      // combo 依赖引擎真实连斩；多补一轮部署提高击杀密度，不改游戏逻辑、不放宽断言
      if (i === 28 || i === 54 || i === 80) {
        // 补部署 + 点一次战术，摊平随机性并触发事件波
        for (let j = 0; j < 6; j++) {
          const bj = await cards.nth(j).boundingBox();
          if (bj) { await p.mouse.move(bj.x + bj.width / 2, bj.y + bj.height / 2); await p.mouse.down(); await p.mouse.up(); }
        }
        // 明确点「疗阵」：真实触发回血战术，让 heal 柔光有稳定事实基础
        const tac = p.locator('main button').filter({ hasText: /^疗阵/ }).first();
        if (await tac.count()) await tac.click().catch(() => {});
      }
      const d = await fxCollect(p);
      for (const k in d.kinds) seen[k] = (seen[k] || 0) + d.kinds[k];
      maxIds = Math.max(maxIds, d.ids); lines = Math.max(lines, d.lines);
      if (d.kinds.arrow || d.kinds.slash || d.kinds.burst) pe = d.pe;
    }
    await ctx.close();
  }
  const ALL = ['arrow', 'bolt', 'bullet', 'shell', 'thrust', 'aura', 'slash', 'dmg', 'label',
    'deploy', 'tactic', 'burst', 'combo', 'shock', 'heal', 'siege', 'wave', 'spawn'];
  for (const k of ALL) ck(`出现特效形态 ${k}`, (seen[k] || 0) > 0, JSON.stringify(seen));
  ck('18 种形态全部真实出现', Object.keys(seen).length >= 18, Object.keys(seen).join(','));
  ck('SVG 箭道线存在', lines > 0, lines);
  ck('特效数量封顶 <= 110', maxIds <= 110, maxIds);
  ck('特效元素 pointer-events:none', pe === 'none', pe);
  ck('B 段零 pageerror', errsAll.length === 0, errsAll.slice(0, 2).join(' | '));
  ck('B 段本地零 4xx', httpAll.length === 0, httpAll.slice(0, 2).join(' | '));
}

// ── C. 减少动效全关 ──────────────────────────────────────
{
  const { ctx, p, errs } = await open({ settings: { difficulty: 2, battleSpeed: 2, autoDeploy: false, sound: false, reduceMotion: true } });
  const c0 = await cnt(p, '[data-route-stage]');
  // 界面框架收敛轮：设置收进「更多」抽屉，展开态 rail 需先收起
  await p.locator('button[aria-label="收起侧边导航栏"]').click(); await p.waitForTimeout(250);
  await p.getByRole('button', { name: '更多页面' }).first().click(); await p.waitForTimeout(300);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click(); await p.waitForTimeout(80);
  ck('减少动效下路由不播放入场动画', (await cnt(p, '[data-route-stage]')) === c0, c0);
  ck('设置页提示减少动效已接管',
    (await p.locator('main').innerText()).includes('界面动效、战斗特效与触感均已暂停'));
  await p.getByRole('button', { name: '出征' }).first().click(); await p.waitForTimeout(150);
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(600);
  const bbi = await p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ }).first().boundingBox();
  if (bbi) { await p.mouse.move(bbi.x + bbi.width / 2, bbi.y + bbi.height / 2); await p.mouse.down(); await p.mouse.up(); }
  await p.waitForTimeout(2200);
  ck('减少动效下零战斗特效 DOM', (await fxCollect(p)).ids === 0);
  ck('减少动效下 body 无过渡', (await p.evaluate(() => document.body.style.transition)) === 'none');
  ck('C 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── D. 明暗配色跟随 + 4 视口 ─────────────────────────────
{
  const { ctx, p, errs } = await open();
  await p.locator('header button[aria-label^="切换到"]').first().click(); await p.waitForTimeout(380);
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(650);
  const bb = await p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ }).first().boundingBox();
  if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.up(); }
  let color = null;
  for (let i = 0; i < 24; i++) {
    await p.waitForTimeout(160);
    color = await p.evaluate(() => {
      const e = document.querySelector('[data-fx="deploy"], [data-fx="spawn"], [data-fx="arrow"]');
      if (!e) return null;
      return { border: getComputedStyle(e).borderColor,
        primary: getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim() };
    });
    if (color) break;
  }
  ck('暗色下特效元素存在', !!color);
  if (color) {
    const h = color.primary.replace('#', '');
    const rgb = `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`;
    ck('特效颜色跟随暗色 primary', color.border === rgb, `${color.border} vs ${rgb}`);
  }
  for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [1280, 800]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(140);
    ck(`${w}px 无横向溢出`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
  }
  ck('D 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

await b.close();
const fail = checks.filter(c => !c.ok);
for (const c of checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.n}${c.detail ? '  ' + c.detail : ''}`);
console.log(`\n  === ${checks.length} 项 / 失败 ${fail.length} ===`);
process.exit(fail.length ? 1 : 0);
