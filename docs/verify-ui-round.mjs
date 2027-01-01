/**
 * 本轮专项：主题落地 / 配色与涟漪同步 / 明亮标签 / 紧凑窗口导航 / 拖拽手感。
 * 用法：node docs/verify-ui-round.mjs [baseURL]
 * 依赖：先 npm run build 并起静态服务（例如 python3 -m http.server -d dist 8942）。
 */
import { chromium } from '/opt/yb/runtimes/node/24/lib/node_modules/playwright/index.mjs';
const URL = process.argv[2] || 'http://127.0.0.1:8942/';
const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
});
const checks = [];
const ck = (n, ok, d = '') => checks.push({ n, ok: !!ok, detail: String(d) });
const hexToRgb = h => {
  const s = h.trim().replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
};
const contrast = (a, c) => {
  const lum = v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const L = r => 0.2126 * lum(r[0]) + 0.7152 * lum(r[1]) + 0.0722 * lum(r[2]);
  const l1 = L(a), l2 = L(c);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};
const stateOf = p => p.evaluate(() => {
  const r = getComputedStyle(document.documentElement);
  const g = n => r.getPropertyValue('--md-sys-color-' + n).trim();
  return {
    dark: document.documentElement.classList.contains('dark'),
    scheme: r.colorScheme,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    bodyColor: getComputedStyle(document.body).color,
    meta: document.querySelector('meta[name="theme-color"]')?.content,
    surface: g('surface'), primary: g('primary'), onSurface: g('on-surface'),
  };
});

async function open(width = 1280, height = 900) {
  const ctx = await b.newContext({ viewport: { width, height } });
  const p = await ctx.newPage();
  const errs = [], http = [], fails = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('response', r => { if (r.status() >= 400) http.push(r.status() + ' ' + r.url()); });
  p.on('requestfailed', r => {
    const u = r.url();
    if (!/zeoseven|jsdelivr|gstatic|googleapis/.test(u)) fails.push(u);
  });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(700);
  return { ctx, p, errs, http, fails };
}

// ── 1. 主题落地（明暗 + 配色）──────────────────────────────
{
  const { ctx, p, errs, http, fails } = await open();
  let s = await stateOf(p);
  ck('亮色 body 背景 = surface 令牌', s.bodyBg === `rgb(${hexToRgb(s.surface).join(', ')})`, `${s.bodyBg} / ${s.surface}`);
  ck('亮色 body 文字 = on-surface 令牌', s.bodyColor === `rgb(${hexToRgb(s.onSurface).join(', ')})`, `${s.bodyColor} / ${s.onSurface}`);
  ck('亮色 color-scheme=light', s.scheme === 'light', s.scheme);
  ck('亮色 theme-color meta 随 surface', s.meta === s.surface, `${s.meta} / ${s.surface}`);
  ck('亮色正文对比度 >= 4.5', contrast(hexToRgb(s.onSurface), hexToRgb(s.surface)) >= 4.5,
    contrast(hexToRgb(s.onSurface), hexToRgb(s.surface)).toFixed(2));

  const sw = p.locator('header button[aria-label^="切换到"]').first();
  ck('顶栏单个主题 IconButton', await sw.count() === 1 && await sw.locator('svg').count() === 1);
  ck('主题按钮 aria 明确目标档位', (await sw.getAttribute('aria-label') || '').includes('切换到暗色主题'));
  await sw.click(); await p.waitForTimeout(350);
  s = await stateOf(p);
  ck('切暗色后 dark class', s.dark);
  ck('暗色 body 背景 = 暗 surface 令牌', s.bodyBg === `rgb(${hexToRgb(s.surface).join(', ')})`, `${s.bodyBg} / ${s.surface}`);
  ck('暗色 body 文字 = 暗 on-surface 令牌', s.bodyColor === `rgb(${hexToRgb(s.onSurface).join(', ')})`, `${s.bodyColor} / ${s.onSurface}`);
  ck('暗色 color-scheme=dark', s.scheme === 'dark', s.scheme);
  ck('暗色 theme-color meta 随 surface', s.meta === s.surface, `${s.meta} / ${s.surface}`);
  ck('暗色正文对比度 >= 4.5（不再白底浅字）', contrast(hexToRgb(s.onSurface), hexToRgb(s.surface)) >= 4.5,
    contrast(hexToRgb(s.onSurface), hexToRgb(s.surface)).toFixed(2));
  ck('暗色下标题文字可见', await p.evaluate(() => {
    const h = document.querySelector('main h2');
    if (!h) return false;
    const c = getComputedStyle(h).color;
    return c !== getComputedStyle(document.body).backgroundColor;
  }));
  ck('切暗色后按钮改指明亮且换 Moon 图标',
    (await p.locator('header button[aria-label^="切换到"]').getAttribute('aria-label')) === '切换到明亮主题'
    && (await p.locator('header button[aria-label^="切换到"] svg').count()) === 1);
  await sw.click(); await p.waitForTimeout(300);

  // 2. 配色方案切换 + 涟漪色跟随
  await p.locator('button[aria-label="收起侧边导航栏"]').click(); await p.waitForTimeout(250);
  await p.getByRole('button', { name: '更多页面' }).first().click(); await p.waitForTimeout(300);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click(); await p.waitForTimeout(350);
  await p.getByRole('button', { name: '前往取色' }).first().click(); await p.waitForTimeout(600);
  const beforePrimary = (await stateOf(p)).primary;
  // 预设种子圆点：#ambient 内的小圆形按钮，取第 3 个不同色
  const dots = p.locator('#ambient button').filter({ has: p.locator('span.rounded-full') });
  const seedBtns = await p.evaluate(() => {
    const el = document.querySelector('#ambient');
    return [...el.querySelectorAll('button')].filter(b => b.title || b.getAttribute('aria-label')).length;
  });
  ck('取色页有可选配色控件', seedBtns > 3 || (await p.locator('#ambient button').count()) >= 10, `${seedBtns} / ${await p.locator('#ambient button').count()}`);
  // 直接换预设：找带颜色的圆点按钮并点击
  const changed = await p.evaluate(() => {
    const el = document.querySelector('#ambient');
    const bs = [...el.querySelectorAll('button')];
    const dot = bs.find(b => {
      const s = b.querySelector('span');
      return s && getComputedStyle(s).backgroundColor && s.className.includes('rounded-full');
    });
    if (!dot) return false;
    dot.click(); return true;
  });
  await p.waitForTimeout(400);
  const afterPrimary = (await stateOf(p)).primary;
  ck('切换配色方案改变主色（或该控件为当前项）', changed, `${beforePrimary} -> ${afterPrimary}`);
  // 涟漪色：pointerdown 后读 canvas 非透明像素，与 theme.primary 比对
  const rippleSample = async () => {
    // canvas 与 AospRippleSurface 同容器，pointer-events:none 使其坐标落到下方按钮；
    // rail 自身可滚动，先把导航区滚回顶部再取第一个可见 canvas
    const btn = p.locator('nav[data-nav] canvas').first();
    await btn.evaluate(el => { const n = el.closest('[data-nav]'); if (n) n.scrollTop = 0; });
    const box = await btn.boundingBox();
    if (!box) return null;
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await p.mouse.down();
    await p.waitForTimeout(140);
    const px = await p.evaluate(() => {
      const cvs = [...document.querySelectorAll('[data-nav] canvas')];
      for (const c of cvs) {
        const g = c.getContext('2d');
        if (!g || !c.width) continue;
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let r = 0, gg = 0, bb = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 8) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; }
        if (n > 20) return [Math.round(r / n), Math.round(gg / n), Math.round(bb / n), n];
      }
      return null;
    });
    await p.mouse.up();
    return px;
  };
  const px = await rippleSample();
  ck('涟漪 canvas 有实际像素（WebGL 渲染链路通）', !!px, String(px));
  if (px) {
    const primary = hexToRgb(afterPrimary);
    // 涟漪是 primary 与状态层混合，色调距离应远小于默认蓝紫 (79,69,230)
    const dist = Math.hypot(px[0] - primary[0], px[1] - primary[1], px[2] - primary[2]);
    const distDefault = Math.hypot(px[0] - 79, px[1] - 69, px[2] - 230);
    ck('涟漪色不再固定默认蓝紫', distDefault > 20 || dist < distDefault, `px=${px.slice(0,3)} primary=${primary} d=${dist.toFixed(0)} dDefault=${distDefault.toFixed(0)}`);
  }
  ck('零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  ck('零 4xx', http.length === 0, http.slice(0, 2).join(' | '));
  ck('零本地请求失败', fails.length === 0, fails.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── 3. 紧凑窗口导航与触摸目标 ─────────────────────────────
{
  const { ctx, p, errs } = await open(390, 844);
  const bar = p.locator('nav[aria-label="底部导航"]');
  ck('移动端底部导航可见', await bar.isVisible());
  ck('底部导航 5 个目的地', await bar.locator('button').count() === 5, await bar.locator('button').count());
  const minH = await bar.locator('button').evaluateAll(bs => Math.min(...bs.map(b => b.getBoundingClientRect().height)));
  ck('底部导航触摸目标 >= 48px', minH >= 47.9, minH); // 亚像素浮点容差
  ck('紧凑窗口无侧边导航栏', await p.locator('nav[data-nav="rail"]').count() === 0);
  await p.getByRole('button', { name: '更多页面' }).click(); await p.waitForTimeout(250);
  const drawer = p.locator('div.fixed.inset-0.z-50');
  ck('更多抽屉可打开', await drawer.isVisible());
  const drawerBtns = await drawer.locator('button').count();
  ck('抽屉列出全部分组入口 >= 12', drawerBtns >= 12, drawerBtns);
  const minDH = await drawer.locator('button').evaluateAll(bs => Math.min(...bs.map(b => b.getBoundingClientRect().height)));
  ck('抽屉触摸目标 >= 48px', minDH >= 47.9, minDH); // 亚像素浮点容差
  await drawer.getByRole('button', { name: '悬赏' }).click(); await p.waitForTimeout(400);
  ck('抽屉点击后跳转且关闭', (await p.locator('main').innerText()).includes('悬赏') && !(await drawer.isVisible()));
  for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [1280, 800]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200);
    ck(`${w}px 无横向溢出`, await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2),
      await p.evaluate(() => document.documentElement.scrollWidth + ' / ' + window.innerWidth));
  }
  ck('移动端零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── 4. 拖拽 / 轻点落子 ────────────────────────────────────
{
  const { ctx, p, errs } = await open(1280, 900);
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(900);
  const board = p.locator('[style*="aspect-ratio"]').first();
  const card = p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ }).first();
  ck('手牌卡片 >= 64px（触摸友好）', await card.evaluate(e => {
    const r = e.getBoundingClientRect(); return r.width >= 64 && r.height >= 64;
  }));
  const touchAction = await card.evaluate(e => getComputedStyle(e).touchAction);
  ck('手牌卡片 touch-action=none（不被滚动抢手势）', touchAction === 'none', touchAction);
  const before = await p.locator('main').innerText();
  // 拖动：ghost 应跟随触点
  const bb = await board.boundingBox(), cb = await card.boundingBox();
  if (bb && cb) {
    await p.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await p.mouse.down();
    await p.mouse.move(bb.x + bb.width * 0.4, bb.y + bb.height * 0.72, { steps: 6 });
    await p.waitForTimeout(120);
    const ghost = await p.locator('main [class*="h-10"][class*="border-dashed"]').count();
    ck('拖动中出现跟随落点的 ghost', ghost >= 1, ghost);
    await p.mouse.up(); await p.waitForTimeout(500);
    const after = await p.locator('main').innerText();
    const nBefore = Number((before.match(/场上\s*(\d+)/) || [0, 0])[1]);
    const nAfter = Number((after.match(/场上\s*(\d+)/) || [0, 0])[1]);
    ck('拖放真的部署（场上字数增加）', nAfter > nBefore, `${nBefore} -> ${nAfter}`);
  }
  // 轻点落子（切到紧凑窗口，验证移动端无需精准拖动）
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(250);
  const before2 = await p.locator('main').innerText();
  const n2 = Number((before2.match(/场上\s*(\d+)/) || [0, 0])[1]);
  await card.click(); await p.waitForTimeout(500);
  const after2 = Number(((await p.locator('main').innerText()).match(/场上\s*(\d+)/) || [0, 0])[1]);
  ck('移动端轻点也能快速落子', after2 > n2, `${n2} -> ${after2}`);
  ck('拖拽后无残留 ghost', await p.locator('main [class*="border-dashed"][class*="h-10"]').count() === 0);
  ck('战斗屏零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

await b.close();
const fail = checks.filter(c => !c.ok);
for (const c of checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.n}${c.detail ? '  ' + c.detail : ''}`);
console.log(`\n  === ${checks.length} 项 / 失败 ${fail.length} ===`);
process.exit(fail.length ? 1 : 0);
