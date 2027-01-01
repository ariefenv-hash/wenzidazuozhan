/**
 * 双盘常驻分屏专项（真 Chrome + Playwright）。
 * 用法：node docs/verify-immersive-battle.mjs [baseURL]
 * 依赖：先 npm run build 并起静态服务（python3 -m http.server -d dist 8955）。
 *
 * 旧「战斗全屏沉浸层」里可收起控制台来全屏演示的设计已删除：
 * 右理盘为不可取消的布局分屏，桌面贴右、紧凑屏占下方，均不浮层、不带遮罩。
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
  panels: document.querySelectorAll('main [data-battle-stage] > div > .rounded-3xl.p-5').length,
  tray: (() => { const e = document.querySelector('[data-hand-tray]'); const r = e?.getBoundingClientRect();
    return e ? { top: r.top, bottom: r.bottom, borderTop: getComputedStyle(e).borderTopWidth,
      panel: !!e.closest('.rounded-3xl'), isPanel: e.classList.contains('rounded-3xl') } : null; })(),
  board: (() => { const r = document.querySelector('[data-terrain-grid]')?.parentElement?.getBoundingClientRect();
    return r ? { top: r.top, bottom: r.bottom, w: r.width, h: r.height } : null; })(),
  liPan: (() => { const e = document.querySelector('[data-li-pan]'); const r = e?.getBoundingClientRect();
    return e ? { x: r.x, y: r.y, w: r.width, h: r.height, btns: e.querySelectorAll('button').length,
      scrollH: e.scrollHeight, clientH: e.clientHeight, text: e.innerText,
      elementSlots: e.querySelectorAll('[data-element-slot]').length,
      idiomSlots: e.querySelectorAll('[data-idiom-slot]').length,
      assignBtns: e.querySelectorAll('[data-assign]').length,
      tempoTrack: e.querySelectorAll('[data-tempo-track]').length,
      inkRing: e.querySelectorAll('[data-ink-ring]').length,
      anchors: e.querySelectorAll('[data-li-anchor]').length,
      planPanel: e.querySelectorAll('[data-deploy-plan]').length,
      addBtns: e.querySelectorAll('[data-plan-add]').length,
      flushBtn: e.querySelectorAll('[data-flush-plan]').length,
      wavePhase: e.querySelectorAll('[data-wave-phase]').length,
      hud: e.querySelectorAll('[data-mechanics-hud]').length } : null; })(),
  ziPan: (() => { const e = document.querySelector('[data-battle-stage] > div > .rounded-3xl.p-5');
    const r = e?.getBoundingClientRect(); return r ? { x: r.x, w: r.width, right: r.right } : null; })(),
  consoleToggle: document.querySelectorAll('[aria-label$="战术控制台"]').length,
  scrim: document.querySelectorAll('[data-console-scrim]').length,
  back: !!document.querySelector('header button[aria-label="返回出征"]'),
  theme: document.querySelector('header button[aria-label^="切换到"]')?.getAttribute('aria-label'),
  scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth,
  winW: innerWidth, winH: innerHeight,
});

// ── A. 1280×900 桌面双盘分屏 ───────────────────────────────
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
  ck('旧「收起/展开控制台」开合按钮已删除', s.consoleToggle === 0 && s.scrim === 0,
     `${s.consoleToggle}/${s.scrim}`);
  ck('main 铺满视口且零 padding', s.main.left === 0 && s.main.top === 0
     && Math.abs(s.main.w - 1280) < 2 && Math.abs(s.main.h - 900) < 2 && s.main.pad === '0px',
     JSON.stringify(s.main));
  ck('字盘为唯一主舞台面板', s.panels === 1, String(s.panels));
  ck('手牌是舞台底边托盘而非独立卡片', s.tray?.panel === true && s.tray?.isPanel === false
     && s.tray?.borderTop !== '0px', JSON.stringify(s.tray));
  ck('棋盘与托盘同面板且上下不重叠', !!s.board && !!s.tray && s.board.bottom <= s.tray.top + 2,
     `${s.board?.bottom} / ${s.tray?.top}`);
  ck('1280×900 托盘零底缘裁切', s.tray.bottom <= 900, String(s.tray?.bottom));
  ck('1280×900 零滚动', s.scrollH <= 902 && s.scrollW === s.winW, `${s.scrollH}/${s.scrollW}`);
  ck('理盘常驻（战术/战报/撤退 + 五行环/成语阵位/合字台）', !!s.liPan && s.liPan.btns >= 6
     && /战术指令/.test(s.liPan.text) && /战报/.test(s.liPan.text)
     && /撤退回主菜单/.test(s.liPan.text) && /五行环/.test(s.liPan.text)
     && /成语阵位/.test(s.liPan.text) && /合字台/.test(s.liPan.text), `${s.liPan?.btns}`);
  ck('理盘为布局分屏（340–460px，与字盘并排不重叠）', !!s.liPan && !!s.ziPan
     && s.liPan.w >= 340 && s.liPan.w <= 460 && s.liPan.x >= s.ziPan.right - 2,
     `${s.liPan?.w} / ${s.ziPan?.right}→${s.liPan?.x}`);
  ck('理盘分区锚点条 7 段常驻（含编队）', !!s.liPan && s.liPan.anchors === 7, String(s.liPan?.anchors));
  ck('理盘含编队序列面板与手牌加字入口', !!s.liPan && s.liPan.planPanel === 1
     && s.liPan.addBtns >= 3 && s.liPan.flushBtn === 1, `${s.liPan?.addBtns}/${s.liPan?.flushBtn}`);
  ck('理盘含波次相位预告', !!s.liPan && s.liPan.wavePhase === 1
     && /下一波/.test(s.liPan.text), String(s.liPan?.wavePhase));
  ck('理盘承载 5 行环 / 8 成语位 / 赋行控件 / 笔势轨道 / 墨韵环 / 机制 HUD',
     !!s.liPan && s.liPan.elementSlots === 5 && s.liPan.idiomSlots === 8
     && s.liPan.assignBtns > 0 && s.liPan.tempoTrack === 1 && s.liPan.inkRing === 1 && s.liPan.hud === 1,
     JSON.stringify(s.liPan && { e: s.liPan.elementSlots, i: s.liPan.idiomSlots, a: s.liPan.assignBtns }));

  // 不可收起：无任何开合入口，宽度稳定
  const wide = s.ziPan.w;
  ck('分屏不可取消（无全屏演示开关）', s.consoleToggle === 0 && s.scrim === 0);
  ck('字盘宽度不随交互变化', Math.abs((await p.evaluate(() =>
     document.querySelector('[data-battle-stage] > div > .rounded-3xl.p-5').getBoundingClientRect().width)) - wide) < 2);

  // 拖放仍可用
  const before = Number(((await p.locator('main').innerText()).match(/场上\s*(\d+)/) || [0, 0])[1]);
  const card = p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ }).first();
  const cb = await card.boundingBox(), bb = await p.locator('[data-terrain-grid]').boundingBox();
  if (cb && bb) {
    await p.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await p.mouse.down();
    await p.mouse.move(bb.x + bb.width * 0.4, bb.y + bb.height * 0.72, { steps: 6 });
    await p.mouse.up(); await p.waitForTimeout(500);
  }
  const after = Number(((await p.locator('main').innerText()).match(/场上\s*(\d+)/) || [0, 0])[1]);
  ck('分屏内拖放仍部署成功', after > before, `${before} -> ${after}`);

  // 跨断点：桌面 → 手机，理盘仍在（下方分屏），手牌可点
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(350);
  const m = await p.evaluate(shell);
  ck('跨断点后理盘仍在且无遮罩', !!m.liPan && m.scrim === 0, `${!!m.liPan}/${m.scrim}`);
  ck('跨断点后理盘位于字盘下方', !!m.liPan && !!m.board && m.liPan.y > m.board.bottom - 2,
     `${m.board?.bottom}/${m.liPan?.y}`);
  ck('跨断点后手牌无浮层遮挡', await p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ }).first().isVisible());
  ck('跨断点后零滚动与零溢出', m.scrollH <= 846 && m.scrollW === 390, `${m.scrollH}/${m.scrollW}`);
  const n0 = Number(((await p.locator('main').innerText()).match(/场上\s*(\d+)/) || [0, 0])[1]);
  await p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ }).first().click(); await p.waitForTimeout(450);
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
  ck('移动端仅 2 枚悬浮关键按钮且无开合钮', s.headerBtns === 2 && s.back
     && /切换到/.test(s.theme ?? '') && s.consoleToggle === 0, String(s.consoleToggle));
  ck('移动端理盘常驻下方分屏（非抽屉、无遮罩）', !!s.liPan && s.scrim === 0
     && s.liPan.y > s.board.bottom - 2, `${s.board?.bottom}/${s.liPan?.y}`);
  ck('移动端理盘自身可滚动', !!s.liPan && s.liPan.scrollH > s.liPan.clientH,
     `${s.liPan?.scrollH}/${s.liPan?.clientH}`);
  ck('移动端零横/纵溢出', s.scrollW === 390 && s.scrollH <= 846, `${s.scrollW}/${s.scrollH}`);
  ck('移动端托盘零底缘裁切', s.tray.bottom <= 844, String(s.tray.bottom));
  ck('移动端理盘含赋行 / 成语位 / 战术 / 战报', !!s.liPan && s.liPan.assignBtns > 0
     && s.liPan.idiomSlots === 8 && /战术指令/.test(s.liPan.text) && /战报/.test(s.liPan.text));
  // 撤退回主菜单 → 外壳恢复（无需先展开抽屉）
  await p.getByRole('button', { name: '撤退回主菜单' }).click(); await p.waitForTimeout(700);
  const back = await p.evaluate(shell);
  ck('撤退后回到主菜单且外壳恢复', back.immersive !== 'battle' && back.bar === 1,
     `${back.immersive}/${back.bar}`);
  ck('撤退后 header 恢复常规顶栏', back.headerPos === 'sticky' && back.headerBtns <= 4,
     `${back.headerPos}/${back.headerBtns}`);
  ck('B 段零 pageerror', errs.length === 0, errs.join(' | '));
  await ctx.close();
}


// ── C. 编队序列与波次预告（真交互）────────────────────────
{
  const { ctx, p, errs } = await open(1280, 900);
  await enterBattle(p);
  const adds = p.locator('[data-plan-add]');
  ck('手牌加字入口齐备', await adds.count() >= 3, String(await adds.count()));
  await adds.nth(0).click(); await p.waitForTimeout(200);
  await adds.nth(1).click(); await p.waitForTimeout(200);
  ck('点手牌可编入序列', await p.locator('[data-plan-slot]').count() === 2,
     String(await p.locator('[data-plan-slot]').count()));
  const slot0 = p.locator('[data-plan-slot="0"]');
  const beforeLane = await slot0.innerText();
  await slot0.click(); await p.waitForTimeout(200);
  ck('序列条目可切换落位带', (await slot0.innerText()) !== beforeLane,
     `${beforeLane} → ${await slot0.innerText()}`);
  ck('波次相位常驻预告', /下一波/.test(await p.locator('[data-wave-phase]').innerText()));
  const n0 = Number(((await p.locator('main').innerText()).match(/场上\s*(\d+)/) || [0, 0])[1]);
  await p.locator('[data-flush-plan]').click(); await p.waitForTimeout(500);
  const n1 = Number(((await p.locator('main').innerText()).match(/场上\s*(\d+)/) || [0, 0])[1]);
  ck('整队投放一次落多字', n1 > n0, `${n0} -> ${n1}`);
  await p.locator('[data-plan-remove="0"]').click(); await p.waitForTimeout(200);
  ck('序列条目可移除', await p.locator('[data-plan-slot]').count() === 1);
  ck('C 段零 pageerror', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
const bad = checks.filter(c => !c.ok);
for (const c of checks) console.log((c.ok ? '✓ ' : '✗ ') + c.n + (c.detail ? '  [' + c.detail + ']' : ''));
console.log(`\n=== ${checks.length} 项 / 失败 ${bad.length} ===`);
process.exit(bad.length ? 1 : 0);
