/**
 * 默认青蓝主题 + Split 应用图标专项（真 Chrome + Playwright）。
 * 用法：node docs/verify-cyan-theme.mjs [baseURL]
 * 依赖：先 npm run build 并起静态服务（python3 -m http.server -d dist 8955）。
 */
import { chromium } from '/opt/yb/runtimes/node/24/lib/node_modules/playwright/index.mjs';
const URL = process.argv[2] || 'http://127.0.0.1:8955/';
const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
});
const checks = [];
const ck = (n, ok, d = '') => checks.push({ n, ok: !!ok, detail: String(d) });

const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
const errs = [], http = [], fails = [];
p.on('pageerror', e => errs.push(String(e)));
p.on('response', r => { if (r.status() >= 400) http.push(r.status() + ' ' + r.url()); });
const FONT_HOST = /fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net/;
p.on('requestfailed', r => {
  if (!FONT_HOST.test(r.url())) fails.push(r.url() + ' ' + r.failure()?.errorText);
});
await p.route('**/*', r => r.request().url().startsWith(URL) ? r.continue() : r.abort());
await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(1200);

const read = () => p.evaluate(() => {
  const cs = getComputedStyle(document.documentElement);
  const v = k => cs.getPropertyValue('--md-sys-color-' + k).trim();
  return {
    primary: v('primary'), onPrimary: v('on-primary'),
    primaryContainer: v('primary-container'), onPrimaryContainer: v('on-primary-container'),
    secondary: v('secondary'), tertiary: v('tertiary'), tertiaryContainer: v('tertiary-container'),
    surface: v('surface'), onSurface: v('on-surface'),
    meta: document.querySelector('meta[name="theme-color"]')?.content,
    iconHref: document.querySelector('link[rel="icon"]')?.getAttribute('href'),
    iconType: document.querySelector('link[rel="icon"]')?.getAttribute('type'),
    bodyBg: getComputedStyle(document.body).backgroundColor,
    colorScheme: getComputedStyle(document.documentElement).colorScheme,
  };
});

// ── 1. 默认种子派生（HCT tonal_spot, seed #00687A）──
const L = await read();
ck('亮色 primary 派生为 #00687A', L.primary === '#00687A', L.primary);
ck('亮色 primaryContainer 派生为 #ABEDFF', L.primaryContainer === '#ABEDFF', L.primaryContainer);
ck('亮色 onPrimaryContainer 派生为 #004E5C', L.onPrimaryContainer === '#004E5C', L.onPrimaryContainer);
ck('亮色 secondary 派生为 #4B6269', L.secondary === '#4B6269', L.secondary);
ck('亮色 tertiary 派生为 #565D7E', L.tertiary === '#565D7E', L.tertiary);
ck('亮色 tertiaryContainer 派生为 #DDE1FF', L.tertiaryContainer === '#DDE1FF', L.tertiaryContainer);
ck('亮色 surface 派生为 #F5FAFC', L.surface === '#F5FAFC', L.surface);
ck('默认已非靛紫 #5A5892', L.primary !== '#5A5892' && L.primaryContainer !== '#E2DFFF',
   L.primary + ' / ' + L.primaryContainer);
ck('theme-color meta 随 surface', L.meta === L.surface, L.meta + ' / ' + L.surface);
ck('亮色 color-scheme = light', L.colorScheme === 'light', L.colorScheme);
ck('body 背景跟随 surface', L.bodyBg === 'rgb(245, 250, 252)', L.bodyBg);

// ── 2. 应用图标（Split 底层）──
ck('图标指向 ./icon.svg', L.iconHref === './icon.svg', L.iconHref);
ck('图标 MIME 为 image/svg+xml', L.iconType === 'image/svg+xml', L.iconType);
const iconRes = await p.request.get(new globalThis.URL('icon.svg', URL).href);
ck('图标资源 200 且非空', iconRes.status() === 200 && (await iconRes.body()).length > 1000,
   String(iconRes.status()));
const iconTxt = await (await p.request.get(new globalThis.URL('icon.svg', URL).href)).text();
ck('图标含左右双色分区', /clip-path="url\(#iconClip\)"/.test(iconTxt) &&
   /#00333E/.test(iconTxt) && /#114552/.test(iconTxt));
ck('图标含分区线', /M 256 16 L 256 496/.test(iconTxt));
ck('图标保留双色调竹简', /#4FD8EB/.test(iconTxt) && /#A6EEFF/.test(iconTxt));
ck('图标保留书签束带', /#BAC6EA/.test(iconTxt) && /L 402 255/.test(iconTxt));
ck('图标保留四块叠色交叉块', /#00687A/.test(iconTxt) && /#525E7D/.test(iconTxt));
ck('图标色板与原方案一致（8 色）',
   ['#001F26','#00333E','#114552','#4FD8EB','#A6EEFF','#BAC6EA','#00687A','#525E7D']
     .every(c => iconTxt.includes(c)));

// ── 3. 暗色派生 ──
await p.locator('header button[aria-label^="切换到"]').first().click();
await p.waitForTimeout(450);
const D = await read();
ck('暗色 primary 派生为 #84D2E6', D.primary === '#84D2E6', D.primary);
ck('暗色 primaryContainer 派生为 #004E5C', D.primaryContainer === '#004E5C', D.primaryContainer);
ck('暗色 surface 派生为 #0F1416', D.surface === '#0F1416', D.surface);
ck('暗色 theme-color meta 随 surface', D.meta === D.surface, D.meta + ' / ' + D.surface);
ck('暗色 color-scheme = dark', D.colorScheme === 'dark', D.colorScheme);
ck('暗色 body 背景跟随 surface', D.bodyBg === 'rgb(15, 20, 22)', D.bodyBg);

// ── 4. 取色屏显示当前种子，且可换 ──
await p.locator('header button[aria-label^="切换到"]').first().click();
await p.waitForTimeout(450);
await p.locator('button[aria-label="收起侧边导航栏"]').click();
await p.waitForTimeout(400);
await p.locator('button[aria-label="更多页面"]').first().click();
await p.waitForTimeout(400);
await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click();
await p.waitForTimeout(600);
await p.locator('main button').filter({ hasText: '前往取色' }).first().click();
await p.waitForTimeout(700);
const seedChip = await p.locator('[aria-label="冰青 · Split"]').count();
ck('取色屏显示默认种子「冰青 · Split」', seedChip === 1, String(seedChip));
const seedTitle = await p.locator('[title*="冰青 · Split"]').first().getAttribute('title').catch(() => '');
ck('种子标题带 #00687A', (seedTitle || '').includes('#00687A'), seedTitle || '');

// ── 5. 视口与错误 ──
ck('1280×900 零横向溢出', await p.evaluate(() =>
   document.documentElement.scrollWidth === innerWidth));
await p.setViewportSize({ width: 390, height: 844 });
await p.waitForTimeout(300);
ck('390×844 零横向溢出', await p.evaluate(() =>
   document.documentElement.scrollWidth === innerWidth));
ck('零 pageerror', errs.length === 0, errs.join(' | '));
ck('零 HTTP≥400', http.length === 0, http.join(' | '));
ck('零非字体请求失败', fails.length === 0, fails.join(' | '));

await b.close();
const bad = checks.filter(c => !c.ok);
for (const c of checks) console.log((c.ok ? '✓ ' : '✗ ') + c.n + (c.detail ? '  [' + c.detail + ']' : ''));
console.log(`\n=== ${checks.length} 项 / 失败 ${bad.length} ===`);
process.exit(bad.length ? 1 : 0);
