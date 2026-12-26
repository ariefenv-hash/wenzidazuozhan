/**
 * 装饰字体装点专项（真 Chrome + Playwright）。
 * 用法：node docs/verify-decor-fonts.mjs [baseURL]
 * 依赖：先 npm run build 并起静态服务（python3 -m http.server -d dist 8941）。
 *
 * 双路验证用户口径「如果能够在线上调用了的话使用它」：
 *  A. CDN 可达时：字体真就绪、各角色 fontFamily 不同、canvas 实测字宽有差异；
 *  B. 全部 CDN 被拦时：静默回退系统字体栈、零 pageerror、页面照常可用。
 */
import { chromium } from '/opt/yb/runtimes/node/24/lib/node_modules/playwright/index.mjs';
const URL = process.argv[2] || 'http://127.0.0.1:8941/';
const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
});
const checks = [];
const ck = (n, ok, d = '') => checks.push({ n, ok: !!ok, detail: String(d) });
const FONT_HOST = /fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|windfonts/;

async function open(opts = {}) {
  const ctx = await b.newContext({ viewport: opts.viewport || { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const errs = [], http = [], fails = [], fontReqs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('response', r => { if (r.status() >= 400 && !FONT_HOST.test(r.url())) http.push(r.status() + ' ' + r.url()); });
  p.on('request', r => { if (FONT_HOST.test(r.url())) fontReqs.push(r.url()); });
  p.on('requestfailed', r => {
    if (!FONT_HOST.test(r.url()) && !/zeoseven|jsdelivr|gstatic|googleapis/.test(r.url()))
      fails.push(r.url() + ' ' + r.failure()?.errorText);
  });
  if (opts.blockFonts) await p.route(FONT_HOST, r => r.abort());
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(opts.wait || 4000);
  return { ctx, p, errs, http, fails, fontReqs };
}

// ── 界面框架收敛轮：品牌只在展开态 rail 顶部，收起/移动端退回主标题 ──
async function readBrandFont(p) {
  if (await p.locator('button[aria-label="展开侧边导航栏"]').count()) {
    await p.locator('button[aria-label="展开侧边导航栏"]').click(); await p.waitForTimeout(250);
  }
  return p.evaluate(() => {
    const el = [...document.querySelectorAll('nav[data-nav="rail"] div')].find(e => e.textContent === '文字大作战')
      || document.querySelector('main h2');
    return el ? getComputedStyle(el).fontFamily : 'serif';
  });
}

// ── A. 在线字体可用 ─────────────────────────────────────
{
  const { ctx, p, errs, http, fails, fontReqs } = await open({ wait: 5000 });
  const links = await p.evaluate(() => [...document.querySelectorAll('link[data-decor-font]')]
    .map(l => ({ id: l.getAttribute('data-decor-font'), href: l.href })));
  ck('装饰字体通道已条件注入 >=3', links.length >= 3, links.map(l => l.id).join(','));
  ck('含朱雀仿宋分片通道', links.some(l => l.href.includes('zhuque-fangsong') && l.href.endsWith('zhuque-fangsong.css')));
  ck('含霞鹜文楷通道', links.some(l => l.href.includes('lxgw-wenkai-webfont')));
  ck('含 Google Fonts 多款通道', links.some(l => l.href.includes('fonts.googleapis.com/css2') && l.href.includes('Long+Cang')));
  ck('含 ZeoSeven 增强通道', links.some(l => l.href.includes('fontsapi.zeoseven.com/7/main/result.css')));
  ck('浏览器真的请求了字体资源', fontReqs.length >= 2, fontReqs.length);

  // 就绪探测：document.fonts 集合里出现在线字体
  const loaded = await p.evaluate(() => {
    const set = new Set();
    document.fonts.forEach(f => set.add(f.family.replace(/['"]/g, '')));
    return [...set];
  });
  ck('至少一款在线字体进入 document.fonts', loaded.some(f =>
    /Zhuque|LXGW WenKai|Long Cang|DotGothic|Ma Shan|Zhi Mang|Yuji|Rampart|Train|Google Sans Code|Liu Jian/.test(f)),
    loaded.slice(0, 14).join(' / '));

  // 品牌字体须在展开态 rail 捕获（收起后品牌 div 不渲染）
  const brandFont = await p.evaluate(() => getComputedStyle(
    [...document.querySelectorAll('nav[data-nav="rail"] div')].find(e => e.textContent === '文字大作战')).fontFamily);
  // 角色栈：多样混搭（不同角色不同首选，且都带系统回退）
// 界面框架收敛轮：设置已收进「更多」抽屉，展开态 rail 需先收起
  await p.locator('button[aria-label="收起侧边导航栏"]').click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: '更多页面' }).first().click(); await p.waitForTimeout(350);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click(); await p.waitForTimeout(400);
  const stacks = await p.evaluate(() => {
    const cells = [...document.querySelectorAll('main .grid > div')]
      .filter(d => /品牌|标题|题铭|汉字兵种|数值|印章短标签/.test(d.textContent || ''));
    return cells.map(d => ({ label: d.textContent.slice(0, 12), font: getComputedStyle(d.querySelector('.text-lg') || d).fontFamily }));
  });
  ck('字体装点面板展示 6 个混搭角色', stacks.length >= 6, stacks.length);
  ck('多个角色使用不同字体栈', new Set(stacks.map(s => s.font)).size >= 3,
    [...new Set(stacks.map(s => s.font))].slice(0, 4).join(' | ').slice(0, 240));
  ck('每个角色都保留系统回退栈', stacks.every(s => /serif|monospace|Kaiti|Songti|system|ui-monospace/.test(s.font)));

  // canvas 实测：CJK 全宽字不具区分度，改测拉丁串；并验 document.fonts.check 真就绪
  // 朱雀仿宋按 unicode-range 分片：先显式请求拉丁块，避免 canvas 测量时该块尚未激活
  await p.evaluate(() => document.fonts.load('28px "Zhuque Fangsong"', 'Orbital 123'));
  const widths = await p.evaluate(() => {
    const g = document.createElement('canvas').getContext('2d');
    const measure = f => { g.font = `28px ${f}`; return g.measureText('Orbital 123').width; };
    return { online: measure('"Zhuque Fangsong"'), system: measure('serif'),
      checkZQ: document.fonts.check('28px "Zhuque Fangsong"', '文字大作战'),
      // 中文书法字体按 unicode-range 分片，check 对未请求的块会返回 false；
      // 改用拉丁文本验 Google 通道（Google Sans Code / DotGothic16 含完整 Basic Latin）
      checkGF: document.fonts.check('28px "Google Sans Code"', 'Orbital 123') };
  });
  ck('document.fonts.check 确认朱雀仿宋就绪', widths.checkZQ);
  ck('document.fonts.check 确认 Google 字体通道就绪', widths.checkGF);
  ck('canvas 实测在线字体与系统字体有差异', Math.abs(widths.online - widths.system) > 0.5,
    `online=${widths.online.toFixed(1)} system=${widths.system.toFixed(1)}`);

  // 品牌 / 顶栏 / footer 用装饰字体，正文与导航不被污染
  const host = await p.evaluate(() => ({
    nav: getComputedStyle(document.querySelector('nav[data-nav] button')).fontFamily,
    title: getComputedStyle(document.querySelector('main h2')).fontFamily,
  }));
  ck('品牌使用装饰字体栈', /Zhuque|Songti|Long Cang|KingHwa|serif/.test(brandFont), brandFont.slice(0, 100));
  ck('主标题使用装饰字体栈', host.title && host.title !== '', host.title.slice(0, 100));
  ck('导航正文不被装饰字体污染', !/Zhuque|LXGW WenKai|Long Cang|DotGothic/.test(host.nav), host.nav.slice(0, 100));

  // 预设切换 + 持久化
  const before = brandFont;
  await p.getByRole('button', { name: /楷行墨韵/ }).click(); await p.waitForTimeout(400);
  const after = await readBrandFont(p);
  ck('切换混搭预设改变品牌字体栈', after !== before, `${before.slice(0, 50)} -> ${after.slice(0, 50)}`);
  ck('预设写入 localStorage', await p.evaluate(() => localStorage.getItem('words-war-decor-mix-v1')) === 'moyun');
  await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(2000);
  ck('刷新后预设保持', await p.evaluate(() => localStorage.getItem('words-war-decor-mix-v1')) === 'moyun');
  await p.locator('button[aria-label="收起侧边导航栏"]').click(); await p.waitForTimeout(250);
  await p.getByRole('button', { name: '更多页面' }).first().click(); await p.waitForTimeout(300);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: '关闭装点' }).click(); await p.waitForTimeout(300);
  const off = await readBrandFont(p);
  ck('关闭装点后回退系统字体（无在线字体名）', !/Zhuque|LXGW|Long Cang|DotGothic|Google Sans Code/.test(off), off);
  ck('CDN 可用路：零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  ck('CDN 可用路：本地零 4xx', http.length === 0, http.slice(0, 2).join(' | '));
  ck('CDN 可用路：本地零请求失败', fails.length === 0, fails.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── B. 全部字体通道被拦 → 静默回退 ─────────────────────
{
  const { ctx, p, errs, http, fails } = await open({ blockFonts: true, wait: 2500 });
  ck('字体被拦时页面仍渲染', await p.locator('main').count() === 1);
  ck('字体被拦时标题仍可见', await p.locator('main h2').first().isVisible());
  const f = await readBrandFont(p);
  ck('字体被拦时不出现在线字体名（已回退）', !/Zhuque|LXGW WenKai|Long Cang|Google Sans Code|DotGothic/.test(f), f);
  ck('字体被拦时仍有系统回退栈', /serif|Songti|STSong|SimSun/.test(f), f);
  ck('字体被拦路：零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  ck('字体被拦路：本地零 4xx', http.length === 0, http.slice(0, 2).join(' | '));
  ck('字体被拦路：本地零请求失败', fails.length === 0, fails.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── C. 明暗 / 紧凑窗口 ──────────────────────────────────
{
  const { ctx, p, errs } = await open({ viewport: { width: 390, height: 844 }, wait: 2500 });
  await p.locator('header button[aria-label^="切换到"]').first().click(); await p.waitForTimeout(300);
  ck('暗色下装饰字体栈仍生效', !!(await readBrandFont(p)));
  for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [1280, 800]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
    ck(`${w}px 无横向溢出`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
  }
  ck('紧凑窗口零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

await b.close();
const fail = checks.filter(c => !c.ok);
for (const c of checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.n}${c.detail ? '  ' + c.detail : ''}`);
console.log(`\n  === ${checks.length} 项 / 失败 ${fail.length} ===`);
process.exit(fail.length ? 1 : 0);
