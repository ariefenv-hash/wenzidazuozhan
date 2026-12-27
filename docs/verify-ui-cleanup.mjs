import { chromium } from '/opt/yb/runtimes/node/24/lib/node_modules/playwright/index.mjs';

const BASE = process.argv[2] || 'http://127.0.0.1:8955/';
const results = [];
const ok = (name, cond, extra = '') => results.push({ name, pass: !!cond, extra });

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

async function page(w, h) {
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  await p.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await p.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await p.waitForTimeout(1300);
  return { p, errs };
}

// ───────── 1280×900 桌面 ─────────
{
  const { p, errs } = await page(1280, 900);
  const d = await p.evaluate(() => {
    const rail = [...document.querySelectorAll('[data-rail-item]')];
    const svgs = rail.map(n => n.querySelector('svg')?.innerHTML ?? '');
    const hdr = document.querySelector('header');
    return {
      railItems: rail.length,
      railLabels: rail.map(n => n.textContent.trim()),
      uniqueIcons: new Set(svgs).size,
      headerText: hdr?.innerText ?? '',
      headerHasBrand: (hdr?.innerText ?? '').includes('文字大作战'),
      headerBadge: [...(hdr?.querySelectorAll('span') ?? [])].some(s => s.textContent.trim() === '字'),
      themeBtn: document.querySelector('button[aria-label="切换到暗色主题"],button[aria-label="切换到明亮主题"]')?.getAttribute('aria-label'),
      nativeRanges: document.querySelectorAll('input[type="range"]').length,
      supporting: document.querySelectorAll('[data-supporting-pane]').length,
      pageText: document.body.innerText,
      mainRect: (() => { const r = document.querySelector('main').getBoundingClientRect(); return { left: r.left, right: r.right, w: r.width }; })(),
      winW: innerWidth,
    };
  });
  ok('桌面侧栏严格 ≤5 项', d.railItems <= 5, `实际 ${d.railItems} · ${d.railLabels.join('/')}`);
  ok('侧栏每项语义图标唯一', d.uniqueIcons === d.railItems && d.railItems > 0, `唯一 ${d.uniqueIcons} / ${d.railItems}`);
  ok('顶栏无单字符「字」徽章', !d.headerBadge);
  ok('顶栏无重复品牌名', !d.headerHasBrand, d.headerText.replace(/\n/g, ' | '));
  ok('单个 Sun/Moon IconButton + 明确 aria-label', /切换到(暗色|明亮)主题/.test(d.themeBtn ?? ''), d.themeBtn);
  ok('零原生 range 输入', d.nativeRanges === 0, `实际 ${d.nativeRanges}`);
  ok('非战斗屏零 30% 辅助窗格', d.supporting === 0);
  ok('主内容干净最大宽度居中', Math.abs((d.mainRect.left + d.mainRect.right) / 2 - d.winW / 2) < 130 && d.mainRect.w <= 1080,
     JSON.stringify(d.mainRect) + ` win=${d.winW}`);
  for (const s of ['Compact ·', 'Large ·', '主 70%', '当前目的地', '此前会静默回退']) {
    ok(`调试文案已清除：${s}`, !d.pageText.includes(s));
  }
  ok('桌面零 pageerror', errs.length === 0, errs.join(';'));

  // 主题 IconButton 实测
  const before = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await p.locator('button[aria-label="切换到暗色主题"]').click();
  await p.waitForTimeout(600);
  const after = await p.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    label: document.querySelector('button[aria-label^="切换到"]')?.getAttribute('aria-label'),
    icon: document.querySelector('button[aria-label^="切换到"] svg')?.innerHTML.slice(0, 40),
  }));
  ok('主题按钮可切换且图标/label 同步', before !== after.bg && after.label === '切换到明亮主题', `${before} → ${after.bg} · ${after.label}`);
  await p.locator('button[aria-label="切换到明亮主题"]').click();
  await p.waitForTimeout(400);

  // 抽屉：展开态 rail 需先收起，才出现「更多页面」入口
  await p.locator('button[aria-label="收起侧边导航栏"]').click();
  await p.waitForTimeout(450);
  await p.locator('button[aria-label="更多页面"]').first().click();
  await p.waitForTimeout(500);
  const drawer = await p.evaluate(() => document.querySelector('[data-drawer="sheet"]')?.innerText ?? '');
  ok('抽屉内无「取色」「组件图鉴」', !drawer.includes('取色') && !drawer.includes('组件图鉴'),
     drawer.replace(/\n+/g, ' | ').slice(0, 180));
  ok('抽屉含设置入口', drawer.includes('设置'));
  await p.locator('button[aria-label="关闭更多页面"]').click();
  await p.waitForTimeout(350);

  // 设置屏内两入口
  await p.locator('button[aria-label="更多页面"]').first().click();
  await p.waitForTimeout(400);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click();
  await p.waitForTimeout(700);
  const st = await p.evaluate(() => document.querySelector('main')?.innerText ?? '');
  ok('取色入口移入设置屏', st.includes('前往取色'));
  ok('设置屏无组件图鉴入口（板块已移除）', !st.includes('组件图鉴') && !st.includes('26 个组件'));

  // 父屏子标签页：从抽屉进入「总部」
  await p.locator('button[aria-label="更多页面"]').first().click();
  await p.waitForTimeout(400);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '总部' }).first().click();
  await p.waitForTimeout(650);
  const tabs = await p.evaluate(() => ({
    n: document.querySelectorAll('[role="tab"]').length,
    labels: [...document.querySelectorAll('[role="tab"]')].map(x => x.textContent.trim()),
    route: document.querySelector('[data-route-stage]')?.getAttribute('data-route-stage'),
  }));
  ok('进度/次级页面合并为父屏子标签页', tabs.n >= 6, JSON.stringify(tabs));

  // ── 战斗屏：1280×900 手牌托盘 100% 可见 ──
  await p.locator('[data-rail-item="start"]').click();
  await p.waitForTimeout(600);
  await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('▶ 出征'));
    b?.click();
  });
  await p.waitForTimeout(1500);
  const battle = await p.evaluate(() => {
    const all = [...document.querySelectorAll('main *')];
    const hand = all.find(n => n.textContent.trim().startsWith('手牌 · 拖到我方半区落子') && n.children.length <= 3);
    const panel = hand?.closest('div.rounded-3xl');
    const board = document.querySelector('[data-terrain-grid]')?.parentElement;
    const r = panel?.getBoundingClientRect();
    const br = board?.getBoundingClientRect();
    return {
      titleRow: (document.querySelector('main')?.innerText ?? '').includes('战场\n'),
      handTop: r?.top, handBottom: r?.bottom, handH: r?.height,
      boardTop: br?.top, boardBottom: br?.bottom,
      scrollH: document.documentElement.scrollHeight, winH: innerHeight,
      scrollW: document.documentElement.scrollWidth, winW: innerWidth,
      route: document.querySelector('[data-route-stage]')?.getAttribute('data-route-stage'),
      headerText: document.querySelector('header')?.innerText.replace(/\n/g, ' | '),
    };
  });
  ok('战斗屏无重复「战场」标题行', !battle.titleRow, battle.headerText);
  ok('1280×900 手牌托盘完整可见（无底部裁切）', battle.handBottom !== undefined && battle.handBottom <= 900,
     `top=${battle.handTop?.toFixed(1)} bottom=${battle.handBottom?.toFixed(1)} h=${battle.handH?.toFixed(1)} win=900`);
  ok('1280×900 无需垂直滚动', battle.scrollH <= 900 + 2, `scrollH=${battle.scrollH}`);
  ok('1280×900 零横向溢出', battle.scrollW === battle.winW, `${battle.scrollW}/${battle.winW}`);
  ok('战斗屏进入正确', battle.route === 'battle');
  await p.close();
}

// ───────── 390×844 移动端 ─────────
{
  const { p, errs } = await page(390, 844);
  const d = await p.evaluate(() => {
    const hdr = document.querySelector('header');
    const bar = document.querySelector('[data-nav="bar"]');
    return {
      headerText: hdr?.innerText.replace(/\n/g, ' | ') ?? '',
      // 只数「可见」控件：≥840 专属的选关入口在移动端 display:none，
      // 不应计入移动端顶栏的可见控件预算。
      headerLeft: [...(hdr?.querySelectorAll('button, span') ?? [])]
        .filter(n => n.getClientRects().length > 0)
        .map(n => (n.getAttribute('aria-label') || n.textContent.trim())).filter(Boolean).slice(0, 6),
      barBtns: bar?.querySelectorAll('button').length ?? 0,
      themeLabel: document.querySelector('button[aria-label^="切换到"]')?.getAttribute('aria-label'),
      nativeRanges: document.querySelectorAll('input[type="range"]').length,
      scrollW: document.documentElement.scrollWidth, winW: innerWidth,
      pageText: document.body.innerText,
      supporting: document.querySelectorAll('[data-supporting-pane]').length,
    };
  });
  ok('移动端顶栏无品牌名 / 字徽章', !d.headerText.includes('文字大作战') && !d.headerText.includes('字'), d.headerText);
  ok('移动端顶栏左侧仅页面名或返回按钮', d.headerLeft.length <= 3, JSON.stringify(d.headerLeft));
  ok('移动端底栏 ≤5 项', d.barBtns > 0 && d.barBtns <= 5, `实际 ${d.barBtns}`);
  ok('移动端主题 IconButton 就位', /切换到(暗色|明亮)主题/.test(d.themeLabel ?? ''), d.themeLabel);
  ok('移动端零原生 range', d.nativeRanges === 0);
  ok('移动端零辅助窗格', d.supporting === 0);
  ok('390×844 零横向溢出', d.scrollW === d.winW, `${d.scrollW}/${d.winW}`);
  for (const s of ['Compact ·', 'Large ·', '主 70%', '当前目的地', '此前会静默回退']) {
    ok(`移动端调试文案已清除：${s}`, !d.pageText.includes(s));
  }
  ok('移动端零 pageerror', errs.length === 0, errs.join(';'));

  // 战斗屏核心交互
  await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('▶ 出征'));
    b?.click();
  });
  await p.waitForTimeout(1400);
  const b = await p.evaluate(() => ({
    board: !!document.querySelector('[data-terrain-grid]'),
    hand: (document.querySelector('main')?.innerText ?? '').includes('手牌 · 拖到我方半区落子'),
    scrollW: document.documentElement.scrollWidth, winW: innerWidth,
    scrollH: document.documentElement.scrollHeight, winH: innerHeight,
    headerText: document.querySelector('header')?.innerText.replace(/\n/g, ' | '),
    backBtn: !!document.querySelector('button[aria-label="返回出征"]'),
  }));
  ok('移动端棋盘与手牌托盘均在', b.board && b.hand);
  ok('移动端顶栏显示返回按钮', b.backBtn, b.headerText);
  ok('战斗态 390×844 零横向溢出', b.scrollW === b.winW, `${b.scrollW}/${b.winW}`);
  ok('战斗态无非必要横向裁切', b.scrollW <= b.winW + 1);
  await p.close();
}

await browser.close();
const fail = results.filter(r => !r.pass);
results.forEach(r => console.log(`${r.pass ? '✓' : '✗'} ${r.name}${r.extra ? '  · ' + r.extra : ''}`));
console.log(`\n=== ${results.length} 项 / 失败 ${fail.length} ===`);
if (fail.length) process.exit(1);
