/**
 * 战斗全屏沉浸层专项（真 Chrome + Playwright）。
 * 用法：node docs/verify-immersive-battle.mjs [baseURL]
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
const FONT_HOST = /fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net/;

async function open(w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  const errs = [], http = [], fails = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('response', r => { if (r.status() >= 400) http.push(r.status() + ' ' + r.url()); });
  p.on('requestfailed', r => {
    if (!FONT_HOST.test(r.url())) fails.push(r.url() + ' ' + r.failure()?.errorText);
  });
  await p.route('**/*', r => r.request().url().startsWith(URL) ? r.continue() : r.abort());
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(900);
  return { ctx, p, errs, http, fails };
}
async function enterBattle(p) {
  await p.getByRole('button', { name: /出征 第/ }).first().click();
  await p.waitForTimeout(1000);
}
const shell = () => ({
  immersive: document.querySelector('[data-immersive]')?.getAttribute('data-immersive'),
  rail: document.querySelectorAll('[data-nav="rail"]').length,
  bar: document.querySelectorAll('[data-nav="bar"]').length,
  more: document.querySelectorAll('[aria-label="更多页面"]').length,
  headerBtns: document.querySelectorAll('header button').length,
  headerText: document.querySelector('header')?.innerText ?? '',
  headerBg: getComputedStyle(document.querySelector('header')).backgroundColor,
  headerBorder: getComputedStyle(document.querySelector('header')).borderBottomWidth,
  headerPos: getComputedStyle(document.querySelector('header')).position,
  main: (() => { const r = document.querySelector('main').getBoundingClientRect();
    return { left: r.left, top: r.top, w: r.width, h: r.height, pad: getComputedStyle(document.querySelector('main')).padding }; })(),
  stage: document.querySelectorAll('[data-battle-stage]').length,
  panels: document.querySelectorAll('main [data-battle-stage] > .rounded-3xl.p-5').length,
  tray: (() => { const e = document.querySelector('[data-hand-tray]'); const r = e?.getBoundingClientRect();
    return e ? { top: r.top, bottom: r.bottom, borderTop: getComputedStyle(e).borderTopWidth,
      panel: !!e.closest('.rounded-3xl'), isPanel: e.classList.contains('rounded-3xl') } : null; })(),
  board: (() => { const r = document.querySelector('[data-terrain-grid]')?.parentElement?.getBoundingClientRect();
    return r ? { top: r.top, bottom: r.bottom, w: r.width, h: r.height } : null; })(),
  console: (() => { const e = document.querySelector('[data-battle-console]');
    return e ? { w: e.getBoundingClientRect().width, btns: e.querySelectorAll('button').length,
      text: e.innerText } : null; })(),
  switchLabel: document.querySelector('[aria-label$="战术控制台"]')?.getAttribute('aria-label'),
  back: !!document.querySelector('header button[aria-label="返回出征"]'),
  theme: document.querySelector('header button[aria-label^="切换到"]')?.getAttribute('aria-label'),
  scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth,
  winW: innerWidth, winH: innerHeight,
});

// ── A. 1280×900 桌面沉浸层 ───────────────────────────────
{
  const { ctx, p, errs, http, fails } = await open(1280, 900);
  await enterBattle(p);
  const s = await p.evaluate(shell);
  ck('根标记 data-immersive=battle', s.immersive === 'battle', s.immersive);
  ck('主菜单外壳全撤（rail / bar / 更多）', s.rail === 0 && s.bar === 0 && s.more === 0,
     `${s.rail}/${s.bar}/${s.more}`);
  ck('header 为 transparent fixed 浮层', s.headerPos === 'fixed'
     && /rgba\(0, 0, 0, 0\)|transparent/.test(s.headerBg) && s.headerBorder === '0px',
     `${s.headerPos} / ${s.headerBg} / ${s.headerBorder}`);
  ck('浮层无标题文字', s.headerText.trim() === '', JSON.stringify(s.headerText));
  ck('浮层仅 2 枚关键按钮（返回 + 主题）', s.headerBtns === 2 && s.back && /切换到/.test(s.theme ?? ''),
     `${s.headerBtns} / ${s.back} / ${s.theme}`);
  ck('第 3 枚关键按钮 = 控制台开合', s.switchLabel === '收起战术控制台', s.switchLabel);
  ck('main 铺满视口且零 padding', s.main.left === 0 && s.main.top === 0
     && Math.abs(s.main.w - 1280) < 2 && Math.abs(s.main.h - 900) < 2 && s.main.pad === '0px',
     JSON.stringify(s.main));
  ck('舞台连续：仅一块主面板', s.panels === 1, String(s.panels));
  ck('手牌是舞台底边托盘而非独立卡片', s.tray?.panel === true && s.tray?.isPanel === false
     && s.tray?.borderTop !== '0px', JSON.stringify(s.tray));
  ck('棋盘与托盘同面板且上下不重叠', !!s.board && !!s.tray && s.board.bottom <= s.tray.top + 2,
     `${s.board?.bottom} / ${s.tray?.top}`);
  ck('1280×900 托盘零底缘裁切', s.tray.bottom <= 900, String(s.tray?.bottom));
  ck('1280×900 零滚动', s.scrollH <= 902 && s.scrollW === s.winW, `${s.scrollH}/${s.scrollW}`);
  ck('桌面控制台默认展开（战术/战报/撤退）', !!s.console && s.console.btns >= 6
     && /战术指令/.test(s.console.text) && /战报/.test(s.console.text)
     && /撤退回主菜单/.test(s.console.text), `${s.console?.btns}`);
  ck('控制台浮层不占舞台布局（贴右 340）', Math.abs(s.console.w - 340) < 2, String(s.console?.w));

  // 收起 / 展开
  const wide = await p.evaluate(() => document.querySelector('main [data-battle-stage] > .rounded-3xl.p-5').getBoundingClientRect().width);
  await p.locator('[aria-label="收起战术控制台"]').click(); await p.waitForTimeout(300);
  const c1 = await p.evaluate(shell);
  ck('收起后控制台卸载', c1.console === null);
  ck('收起后舞台扩宽', await p.evaluate(() =>
     document.querySelector('main [data-battle-stage] > .rounded-3xl.p-5').getBoundingClientRect().width > 1000));
  ck('收起后棋盘与托盘仍完整', await p.evaluate(() => {
     const t = document.querySelector('[data-hand-tray]').getBoundingClientRect();
     const bb = document.querySelector('[data-terrain-grid]').parentElement.getBoundingClientRect();
     return t.bottom <= innerHeight && bb.bottom <= t.top + 2 && document.documentElement.scrollHeight <= innerHeight + 2;
  }));
  await p.locator('[aria-label="展开战术控制台"]').click(); await p.waitForTimeout(300);
  ck('展开后恢复原宽度', Math.abs((await p.evaluate(() =>
     document.querySelector('main [data-battle-stage] > .rounded-3xl.p-5').getBoundingClientRect().width)) - wide) < 2);

  // 拖放仍可用
  const before = Number(((await p.locator('main').innerText()).match(/场上\s*(\d+)/) || [0, 0])[1]);
  const card = p.locator('main button').filter({ hasText: /蓝/ }).first();
  const cb = await card.boundingBox(), bb = await p.locator('[data-terrain-grid]').boundingBox();
  if (cb && bb) {
    await p.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await p.mouse.down();
    await p.mouse.move(bb.x + bb.width * 0.4, bb.y + bb.height * 0.72, { steps: 6 });
    await p.mouse.up(); await p.waitForTimeout(500);
  }
  const after = Number(((await p.locator('main').innerText()).match(/场上\s*(\d+)/) || [0, 0])[1]);
  ck('沉浸层内拖放仍部署成功', after > before, `${before} -> ${after}`);

  // 跨断点：桌面 → 手机，控制台自动收起、手牌可点
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(350);
  const m = await p.evaluate(shell);
  ck('跨断点后控制台自动收起', m.console === null, m.switchLabel);
  ck('跨断点后手牌无浮层遮挡', await p.locator('main button').filter({ hasText: /蓝/ }).first()
     .isVisible());
  ck('跨断点后零滚动与零溢出', m.scrollH <= 846 && m.scrollW === 390, `${m.scrollH}/${m.scrollW}`);
  const n0 = Number(((await p.locator('main').innerText()).match(/场上\s*(\d+)/) || [0, 0])[1]);
  await p.locator('main button').filter({ hasText: /蓝/ }).first().click(); await p.waitForTimeout(450);
  const n1 = Number(((await p.locator('main').innerText()).match(/场上\s*(\d+)/) || [0, 0])[1]);
  ck('跨断点后轻点落子仍生效', n1 > n0, `${n0} -> ${n1}`);

  ck('A 段零 pageerror', errs.length === 0, errs.join(' | '));
  ck('A 段零 HTTP≥400', http.length === 0, http.join(' | '));
  ck('A 段零非字体请求失败', fails.length === 0, fails.join(' | '));
  await ctx.close();
}

// ── B. 390×844 原生移动端 ────────────────────────────────
{
  const { ctx, p, errs } = await open(390, 844);
  const before = await p.evaluate(() => ({
    bar: document.querySelectorAll('[data-nav="bar"]').length,
    rail: document.querySelectorAll('[data-nav="rail"]').length,
  }));
  ck('主菜单态有且仅有底部导航', before.bar === 1 && before.rail === 0, JSON.stringify(before));
  await enterBattle(p);
  const s = await p.evaluate(shell);
  ck('移动端战斗态底栏撤掉', s.bar === 0 && s.rail === 0 && s.more === 0);
  ck('移动端棋盘 + 手牌托盘均在', !!s.board && !!s.tray);
  ck('移动端 3 枚悬浮关键按钮齐备', s.headerBtns === 2 && s.back
     && /切换到/.test(s.theme ?? '') && s.switchLabel === '展开战术控制台', s.switchLabel);
  ck('移动端控制台默认收起（棋盘全屏）', s.console === null);
  ck('移动端零横/纵溢出', s.scrollW === 390 && s.scrollH <= 846, `${s.scrollW}/${s.scrollH}`);
  ck('移动端托盘零底缘裁切', s.tray.bottom <= 844, String(s.tray.bottom));
  // 呼出抽屉再收起
  await p.locator('[aria-label="展开战术控制台"]').click(); await p.waitForTimeout(300);
  ck('移动端抽屉式控制台可呼出', await p.locator('[data-battle-console]').count() === 1);
  ck('呼出时带遮罩', await p.locator('[data-console-scrim]').count() === 1);
  await p.locator('[data-console-scrim]').click({ position: { x: 10, y: 10 } }); await p.waitForTimeout(300);
  ck('点遮罩可收起抽屉', await p.locator('[data-battle-console]').count() === 0);
  // 撤退回主菜单 → 外壳恢复
  await p.locator('[aria-label="展开战术控制台"]').click(); await p.waitForTimeout(250);
  await p.getByRole('button', { name: '撤退回主菜单' }).click(); await p.waitForTimeout(700);
  const back = await p.evaluate(shell);
  ck('撤退后回到主菜单且外壳恢复', back.immersive !== 'battle' && back.bar === 1,
     `${back.immersive}/${back.bar}`);
  ck('撤退后 header 恢复常规顶栏', back.headerPos === 'sticky' && back.headerBtns <= 4,
     `${back.headerPos}/${back.headerBtns}`);
  ck('B 段零 pageerror', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
const bad = checks.filter(c => !c.ok);
for (const c of checks) console.log((c.ok ? '✓ ' : '✗ ') + c.n + (c.detail ? '  [' + c.detail + ']' : ''));
console.log(`\n=== ${checks.length} 项 / 失败 ${bad.length} ===`);
process.exit(bad.length ? 1 : 0);
