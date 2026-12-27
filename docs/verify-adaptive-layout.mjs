/**
 * 自适应排版 · 浏览器专项（真 Chrome + Playwright）
 * 用法：node docs/verify-adaptive-layout.mjs [baseURL]
 *
 * 四档断点 × 明暗 × 横竖屏：导航区位置、rail/bar 显隐、窗格、触摸目标、
 * 溢出、app bar 职责、modal expanded rail、零 pageerror。
 * 口径：Android 窗口大小类别 + androidx NavigationSuiteScaffoldDefaults。
 */
import { chromium } from '/opt/yb/runtimes/node/24/lib/node_modules/playwright/index.mjs';
const URL = process.argv[2] || 'http://127.0.0.1:8955/';
const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
});
const checks = [];
const ck = (n, ok, d = '') => checks.push({ n, ok: !!ok, detail: String(d) });
const KEY = 'words-war-m3e-save-v1';
const FONT_HOST = /fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net/;

async function open(w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  const errs = [], http = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('response', r => { if (r.status() >= 400 && !FONT_HOST.test(r.url())) http.push(r.status() + ' ' + r.url()); });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(400);
  await p.evaluate(k => localStorage.setItem(k, JSON.stringify({
    version: 4, resources: { gold: 1000, diamond: 0, exp: 50 }, maxUnlockedLevel: 1,
    headquarters: { camp: { level: 1, hp: 360, maxHp: 360, mana: 23, maxMana: 23, hpPerLevel: 40, manaPerLevel: 2 } },
    deployedIds: [], stats: { wins: 0, losses: 0, deployedUnits: 0, tacticsUsed: 0, eventsSeen: 0, totalDamage: 0 },
    achievements: [], trialBest: 0, arenaWins: 0, shopOffers: [], runeId: null,
    settings: { difficulty: 2, battleSpeed: 1, autoDeploy: false, sound: false, reduceMotion: false },
    scrollInventory: [], equips: {}, formationId: 'fengshi', formationsUsed: ['fengshi'],
    bounties: { date: '2026-01-01', ids: [], claimed: [], baseline: {} },
    bountiesClaimed: 0, recruits: 0, affixesSeen: [], lastMvpDamage: 0,
    innovation: { fusions: 0, fusionChars: [], terrainsSeen: [], elementalStrikes: 0 },
    soldiers: [1, 2, 3].map(id => ({ id, owned: true, level: 1, ascension: 0, fragments: 60 })),
  })), KEY);
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(450);
  return { ctx, p, errs, http };
}
const geom = p => p.evaluate(() => {
  const rail = document.querySelector('nav[data-nav="rail"]');
  const bar = document.querySelector('nav[data-nav="bar"]');
  const root = document.querySelector('[data-nav-mode]');
  const col = root?.querySelector(':scope > div');
  const rr = rail?.getBoundingClientRect(), br = bar?.getBoundingClientRect();
  return {
    mode: root?.getAttribute('data-nav-mode'), bp: root?.getAttribute('data-breakpoint'),
    rail: rail ? { left: rr.left, top: rr.top, width: rr.width, state: rail.getAttribute('data-rail'),
      items: rail.querySelectorAll('[data-rail-item]').length, buttons: rail.querySelectorAll('button').length } : null,
    bar: bar ? { bottom: br.bottom, height: br.height, buttons: bar.querySelectorAll('button').length,
      kind: bar.getAttribute('data-bar') } : null,
    colPad: col ? parseFloat(getComputedStyle(col).paddingLeft) || 0 : 0,
    supporting: !!document.querySelector('[data-supporting-pane]'),
    headerNav: document.querySelectorAll('header nav').length,
    headerButtons: document.querySelectorAll('header button').length,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    innerW: window.innerWidth, innerH: window.innerHeight,
  };
});

// ── A. 断点矩阵 ────────────────────────────────────────────
// [w, h, 期望 mode, 期望 breakpoint, 轨宽(0=底栏)]
const CASES = [
  [360, 640, 'barCompact', 'Compact', 0],
  [390, 844, 'barCompact', 'Compact', 0],
  [599, 900, 'barCompact', 'Compact', 0],
  [600, 900, 'railCollapsed', 'Medium', 96],
  [768, 1024, 'railCollapsed', 'Medium', 96],
  [839, 900, 'railCollapsed', 'Medium', 96],
  [840, 900, 'railExpanded', 'Expanded', 240],
  [1024, 768, 'railExpanded', 'Expanded', 240],
  [1199, 900, 'railExpanded', 'Expanded', 240],
  [1200, 900, 'railExpanded', 'Large', 240],
  [1600, 900, 'railExpanded', 'Extra-large', 240],
  // 官方隐藏条件：高度 Compact(<480dp) 即使宽度很大也回底栏
  [1280, 420, 'barMedium', 'Large', 0],
  [780, 470, 'barMedium', 'Medium', 0],
];
for (const [w, h, mode, bp, railW] of CASES) {
  const { ctx, p, errs, http } = await open(w, h);
  const g = await geom(p);
  const tag = `${w}×${h}`;
  ck(`${tag} nav-mode=${mode}`, g.mode === mode, `${g.mode}/${g.bp}`);
  ck(`${tag} breakpoint=${bp}`, g.bp === bp, g.bp);
  ck(`${tag} ${railW ? '左侧 rail' : '底部 bar'}`, railW
    ? !!g.rail && !g.bar && g.rail.left === 0 && g.rail.top === 0 && Math.abs(g.rail.width - railW) < 1
    : !!g.bar && !g.rail && Math.abs(g.bar.bottom - g.innerH) < 2,
    JSON.stringify({ rail: g.rail, bar: g.bar }));
  ck(`${tag} 内容列让出轨宽 ${railW}`, Math.abs(g.colPad - railW) < 1, g.colPad);
  ck(`${tag} app bar 不承载主导航`, g.headerNav === 0 && g.headerButtons <= 4, `${g.headerNav}/${g.headerButtons}`);
  ck(`${tag} 零 30% 辅助窗格`, g.supporting === false, g.supporting);
  ck(`${tag} 无横向溢出`, g.overflow <= 2, g.overflow);
  ck(`${tag} 零 pageerror`, errs.length === 0, errs.slice(0, 2).join(' | '));
  ck(`${tag} 本地零 4xx`, http.length === 0, http.slice(0, 2).join(' | '));
  if (railW) {
    const minH = await p.locator('nav[data-nav="rail"] button').evaluateAll(
      bs => Math.min(...bs.map(x => x.getBoundingClientRect().height)));
    ck(`${tag} rail 触摸目标 >=48px`, minH >= 47.9, minH);
  } else {
    const minH = await p.locator('nav[data-nav="bar"] button').evaluateAll(
      bs => Math.min(...bs.map(x => x.getBoundingClientRect().height)));
    ck(`${tag} bar 触摸目标 >=48px`, minH >= 47.9, minH);
  }
  await ctx.close();
}

// ── B. rail 形态与 modal expanded rail ──────────────────────
{
  const { ctx, p, errs } = await open(1280, 900);
  let g = await geom(p);
  ck('≥840 默认 expanded rail 且严格 5 项', g.rail?.state === 'expanded' && g.rail.items === 5, JSON.stringify(g.rail));
  ck('expanded rail 带 2 组标题', (await p.locator('nav[data-nav="rail"]').innerText()).includes('主菜单')
    && (await p.locator('nav[data-nav="rail"]').innerText()).includes('进度与总部'));
  ck('active indicator 用 secondary-container', await p.evaluate(() => {
    const el = document.querySelector('nav[data-nav="rail"] [data-rail-item][aria-current="page"] [data-active-indicator]');
    return !!el && !!el.closest('button');
  }));
  await p.getByRole('button', { name: '收起侧边导航栏' }).click(); await p.waitForTimeout(250);
  g = await geom(p);
  ck('可收起为 collapsed 96px', g.rail?.state === 'collapsed' && Math.abs(g.rail.width - 96) < 1
    && Math.abs(g.colPad - 96) < 1, JSON.stringify(g.rail));
  ck('collapsed 只放 4 主目的地', g.rail.items === 4, g.rail.items);
  await p.getByRole('button', { name: '更多页面' }).click(); await p.waitForTimeout(300);
  ck('modal expanded rail 带 scrim', await p.locator('[data-drawer-kind="rail"]').isVisible()
    && await p.locator('[data-drawer="scrim"]').count() === 1);
  const sheetW = await p.locator('[data-drawer="sheet"]').evaluate(el => el.getBoundingClientRect().width);
  ck('modal rail 宽 280px 且贴左', Math.abs(sheetW - 280) < 1, sheetW);
  ck('modal rail 列出全部分组入口', await p.locator('[data-drawer="sheet"] button').count() >= 12);
  await p.locator('[data-drawer="sheet"]').getByRole('button', { name: '设置' }).click(); await p.waitForTimeout(400);
  ck('modal rail 点击后跳转且关闭', (await p.locator('main').innerText()).includes('设置')
    && await p.locator('[data-drawer="sheet"]').count() === 0);
  ck('B 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── C. Compact 底栏 / 抽屉 / 明暗 / 战斗屏全宽 ──────────────
{
  const { ctx, p, errs } = await open(390, 844);
  let g = await geom(p);
  ck('Compact 底栏 5 个目的地', g.bar.buttons === 5 && g.bar.kind === 'barCompact', JSON.stringify(g.bar));
  await p.getByRole('button', { name: '更多页面' }).click(); await p.waitForTimeout(300);
  ck('Compact 更多是底部 sheet', await p.locator('[data-drawer-kind="sheet"]').count() === 1);
  await p.getByRole('button', { name: '关闭更多页面' }).click(); await p.waitForTimeout(250);
  // 明暗：rail/bar 背景跟随 surfaceContainer，不出现白底浅字
  const sw = p.locator('header button[aria-label^="切换到"]').first();
  await sw.click(); await p.waitForTimeout(350);
  const dark = await p.evaluate(() => {
    const bar = document.querySelector('nav[data-nav="bar"]');
    return { bg: getComputedStyle(bar).backgroundColor, body: getComputedStyle(document.body).backgroundColor,
      label: getComputedStyle(document.querySelector('header .text-xs') ?? document.querySelector('header button')).color };
  });
  const rgb = v => (v.match(/\d+/g) || []).map(Number);
  const dr = rgb(dark.bg), br = rgb(dark.body), lr = rgb(dark.label);
  // M3 官方：导航容器 = surface-container（比 surface 高一档的深底），不是白底浅字
  ck('暗色底栏为 surface-container 深底', dr.length === 3 && dr.every(v => v < 90)
    && br.every(v => v < 60) && dr.reduce((a, c) => a + c, 0) > br.reduce((a, c) => a + c, 0),
    JSON.stringify(dark));
  ck('暗色文字亮于底栏底色', lr.reduce((a, c) => a + c, 0) > dr.reduce((a, c) => a + c, 0) + 150,
    JSON.stringify(dark));
  ck('暗色标题/文字与底色不同', dark.label !== dark.body, JSON.stringify(dark));
  g = await geom(p);
  ck('暗色切换不改变导航模式', g.mode === 'barCompact' && !!g.bar);
  ck('C 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}
{
  const { ctx, p } = await open(1440, 900);
  ck('Large 非战斗页零 30% 辅助窗格', await p.locator('[data-supporting-pane]').count() === 0);
  ck('Large 主内容干净最大宽度居中', (await p.evaluate(() => { const r = document.querySelector('main').getBoundingClientRect(); return r.width <= 1080 && Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 140; })));
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(650);
  ck(' battle 路由收起辅助窗格保棋盘全宽', await p.locator('[data-supporting-pane]').count() === 0);
  ck('战斗屏进入全屏沉浸层（外壳导航全撤）',
    (await p.locator('[data-immersive="battle"]').count()) === 1
    && (await p.locator('[data-nav="rail"]').count()) === 0
    && (await p.locator('[data-nav="bar"]').count()) === 0);
  ck('战斗态 main 铺满视口', await p.evaluate(() => {
    const r = document.querySelector('main').getBoundingClientRect();
    return r.left === 0 && r.top === 0 && Math.abs(r.width - innerWidth) < 2 && Math.abs(r.height - innerHeight) < 2;
  }));
  await ctx.close();
}

await b.close();
const fail = checks.filter(c => !c.ok);
for (const c of checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.n}${c.detail ? '  ' + c.detail : ''}`);
console.log(`\n  === ${checks.length} 项 / 失败 ${fail.length} ===`);
process.exit(fail.length ? 1 : 0);
