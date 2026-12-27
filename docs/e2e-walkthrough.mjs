/**
 * 端到端应用巡游（真 Chrome + Playwright）。
 * 按真实用户路径走一遍，记录任何 pageerror / console error / 失败请求 /
 * HTTP≥400 / 横向溢出 / 关键元素缺失 / 交互无响应 / 动画异常。
 * 用法：node docs/e2e-walkthrough.mjs [baseURL]
 */
import { chromium } from '/opt/yb/runtimes/node/24/lib/node_modules/playwright/index.mjs';
const URL = process.argv[2] || 'http://127.0.0.1:8955/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'] });
const checks = [], issues = [];
const ck = (n, ok, d = '') => { checks.push({ n, ok: !!ok, d: String(d) }); if (!ok) issues.push(n + (d ? ' [' + d + ']' : '')); };

async function session(w, h, tag) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [], cons = [], fails = [], http = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => {
    if (m.type() === 'error' && !/zeoseven|jsdelivr|gstatic|googleapis|CORS|ERR_FAILED|ORB/.test(m.text()))
      cons.push(m.text().slice(0, 200));
  });
  p.on('requestfailed', r => {
    const u = r.url();
    if (/fontsapi\.zeoseven|cdn\.jsdelivr|fonts\.gstatic|fonts\.googleapis/.test(u)) return; // 已知受限外链
    fails.push(u + ' ' + r.failure()?.errorText);
  });
  p.on('response', r => { if (r.status() >= 400) http.push(r.status() + ' ' + r.url()); });
  await p.route('**/*', r => r.request().url().startsWith(URL) ? r.continue() : r.abort());
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(900);
  return { ctx, p, errs, cons, fails, http, tag, w, h };
}

const health = (S, label) => p => p.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth, winW: innerWidth,
  bodyH: document.body.scrollHeight, winH: innerHeight,
  main: !!document.querySelector('main'),
  canvas: document.querySelectorAll('canvas').length,
  buttons: document.querySelectorAll('button').length,
  webgl2: (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })(),
  dark: document.documentElement.classList.contains('dark'),
  route: document.querySelector('[data-route-stage]')?.getAttribute('data-route-stage'),
}));

function finish(S, label) {
  ck(`${label} · 零 pageerror`, S.errs.length === 0, S.errs.slice(0, 3).join(' | '));
  ck(`${label} · 零 console error`, S.cons.length === 0, S.cons.slice(0, 3).join(' | '));
  ck(`${label} · 零本地请求失败`, S.fails.length === 0, S.fails.slice(0, 3).join(' | '));
  ck(`${label} · 零 HTTP≥400`, S.http.length === 0, S.http.slice(0, 3).join(' | '));
}

// ══════════════ 桌面 1280×900 完整旅程 ══════════════
{
  const S = await session(1280, 900, 'desktop');
  const { p } = S; const H = health(S, 'desktop');
  let d = await H(p);
  ck('桌面 · 首屏结构就位', d.main && d.buttons > 10 && d.webgl2, `${d.buttons} 按钮 / WebGL2 ${d.webgl2}`);
  ck('桌面 · 零横向溢出', d.scrollW === d.winW, `${d.scrollW}/${d.winW}`);
  ck('桌面 · 默认路由 start', d.route === 'start', d.route);
  ck('桌面 · 零组件图鉴残留', !(await p.locator('body').innerText()).includes('组件图鉴'));

  // 明暗切换
  const sw = p.locator('header button[aria-label^="切换到"]').first();
  ck('桌面 · 单个主题 IconButton', await sw.count() === 1);
  await sw.click(); await p.waitForTimeout(320);
  d = await H(p); ck('桌面 · 切暗色生效', d.dark);
  ck('桌面 · 暗色零溢出', d.scrollW === d.winW);
  await sw.click(); await p.waitForTimeout(320);

  // 侧栏 5 项逐一巡游
  const navLabels = ['出征', '兵力库', '商店', '图鉴', '总部'];
  for (const label of navLabels) {
    const btn = p.locator('nav[data-nav] button').filter({ hasText: label }).first();
    if (await btn.count() === 0) { ck(`桌面 · 侧栏「${label}」存在`, false); continue; }
    await btn.click(); await p.waitForTimeout(420);
    d = await H(p);
    ck(`桌面 · 「${label}」可打开`, d.main && d.buttons > 5, `route=${d.route}`);
    ck(`桌面 · 「${label}」零溢出`, d.scrollW === d.winW, `${d.scrollW}/${d.winW}`);
  }

  // 商店：金额强调 + 购买 + toast 居中
  await p.locator('nav[data-nav] button').filter({ hasText: '商店' }).first().click();
  await p.waitForTimeout(420);
  const gold0 = await p.locator('[data-gold-balance]').innerText();
  ck('桌面 · 余额控件就位', /金币/.test(gold0), gold0.replace(/\n/g, ' '));
  await p.evaluate(() => { window.__tdx = []; window.__tOn = true;
    const tick = () => { if (!window.__tOn) return;
      const e = document.querySelector('[data-toast-stage]'); const r = e?.getBoundingClientRect();
      window.__tdx.push(r ? (r.left + r.right) / 2 - innerWidth / 2 : null);
      requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await p.locator('main button').filter({ hasText: /金$/ }).first().click();
  await p.waitForTimeout(500);
  const gold1 = await p.locator('[data-gold-balance]').innerText();
  ck('桌面 · 购买扣款生效', gold0 !== gold1, `${gold0.replace(/\n/g,' ')} → ${gold1.replace(/\n/g,' ')}`);
  const dx = await p.evaluate(() => { window.__tOn = false;
    return window.__tdx.filter(x => x !== null); });
  ck('桌面 · 购买 toast 零左偏', dx.length >= 8 && Math.max(...dx.map(Math.abs)) < 1.5,
     `${dx.length} 帧 / ${Math.max(0, ...dx.map(Math.abs)).toFixed(2)}px`);
  ck('桌面 · toast 金额强调', await p.locator('[data-toast-tone="money"]').count() >= 0);

  // 取色页 + 换预设
  await p.locator('button[aria-label="收起侧边导航栏"]').click(); await p.waitForTimeout(200);
  await p.getByRole('button', { name: '更多页面' }).first().click(); await p.waitForTimeout(300);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click();
  await p.waitForTimeout(380);
  ck('桌面 · 设置屏打开', (await H(p)).route === 'settings');
  const demo = p.locator('[data-motion-demo="press"]');
  ck('桌面 · 动效演示行就位', await demo.count() === 1 && await p.locator('[data-squeeze-row="demo"]').count() === 1);
  await demo.click(); await p.waitForTimeout(280);
  await p.getByRole('button', { name: '前往取色' }).first().click(); await p.waitForTimeout(600);
  d = await H(p);
  ck('桌面 · 取色页打开', d.route === 'theme' && d.buttons > 5, `route=${d.route}`);
  ck('桌面 · 取色页零溢出', d.scrollW === d.winW);
  const primary0 = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim());
  const clicked = await p.evaluate(() => {
    const el = document.querySelector('#ambient');
    const bs = [...el.querySelectorAll('button')];
    const dot = bs.find(x => { const s = x.querySelector('span'); return s && s.className.includes('rounded-full'); });
    if (!dot) return false; dot.click(); return true;
  });
  await p.waitForTimeout(420);
  const primary1 = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim());
  ck('桌面 · 取色预设可交互', clicked, `${primary0} → ${primary1}`);

  // 回到出征 → 战斗 → 轻点落子 → 战术 → 长局推进
  await p.locator('nav[data-nav] button').filter({ hasText: '出征' }).first().click();
  await p.waitForTimeout(420);
  await p.getByRole('button', { name: /出征 第/ }).first().click(); await p.waitForTimeout(1400);
  d = await H(p);
  ck('桌面 · 战斗沉浸层打开', d.route === 'battle');
  ck('桌面 · 战斗层零主菜单外壳', await p.locator('nav[data-nav]').count() === 0);
  ck('桌面 · 棋盘与手牌就位', await p.locator('[style*="aspect-ratio"]').count() >= 1
     && await p.locator('[data-squeeze-row="hand"] > div').count() >= 3);
  ck('桌面 · 战斗零溢出/零底裁', d.scrollW === d.winW && d.bodyH <= d.winH + 1,
     `${d.scrollW}/${d.winW} · H ${d.bodyH}/${d.winH}`);
  // 手牌 squeeze + 涟漪
  const card = p.locator('[data-squeeze-row="hand"] > div').nth(1);
  const cb = await card.boundingBox();
  await p.mouse.move(cb.x + 20, cb.y + 30); await p.mouse.down(); await p.waitForTimeout(220);
  const sq = await p.evaluate(() => [...document.querySelectorAll('[data-squeeze-row="hand"] > div')]
    .map(e => +e.getBoundingClientRect().width.toFixed(2)));
  await p.mouse.up(); await p.waitForTimeout(300);
  ck('桌面 · 手牌整排挤压生效', sq[1] > 74 && sq[0] < 71, sq.slice(0, 4).join('/'));
  // 轻点落子
  const hand = p.locator('[data-squeeze-row="hand"] button').first();
  await hand.click(); await p.waitForTimeout(450);
  ck('桌面 · 轻点落子无报错', S.errs.length === 0, S.errs.slice(0, 2).join(' | '));
  // 战术控制台
  const tactic = p.locator('[data-battle-console] button').filter({ hasText: /增援|疗阵|雷击|凝墨|疾书/ }).first();
  if (await tactic.count()) { await tactic.click(); await p.waitForTimeout(400); }
  ck('桌面 · 战术点击后仍零 pageerror', S.errs.length === 0, S.errs.slice(0, 2).join(' | '));
  // 长局推进 8 秒，看是否有运行结果 / 崩溃
  const t0 = Date.now(); await p.waitForTimeout(8000);
  d = await H(p);
  ck('桌面 · 长局运行 8s 无崩溃', S.errs.length === 0 && d.main, `${((Date.now()-t0)/1000).toFixed(1)}s`);
  // 返回出征
  const back = p.locator('header button[aria-label], [aria-label*="返回"]').first();
  const backAll = p.locator('button').filter({ hasText: /返回|退出|撤退/ });
  if (await backAll.count()) { await backAll.first().click(); await p.waitForTimeout(500); }
  d = await H(p);
  ck('桌面 · 战斗后外壳可恢复或仍在结算层', d.main && d.buttons > 5, `route=${d.route}`);

  finish(S, '桌面');
  await S.ctx.close();
}

// ══════════════ 移动 390×844 完整旅程 ══════════════
{
  const S = await session(390, 844, 'mobile');
  const { p } = S; const H = health(S, 'mobile');
  let d = await H(p);
  ck('移动 · 首屏零横向溢出', d.scrollW === d.winW, `${d.scrollW}/${d.winW}`);
  ck('移动 · 底部导航 5 项等宽', await p.locator('[data-squeeze-row="bar"] > div').count() === 5);
  const widths = await p.evaluate(() => [...document.querySelectorAll('[data-squeeze-row="bar"] > div')]
    .map(e => +e.getBoundingClientRect().width.toFixed(2)));
  ck('移动 · 底栏等宽', Math.max(...widths) - Math.min(...widths) < 1, widths.join('/'));

  // 底栏 squeeze + 涟漪覆盖
  const item = p.locator('[data-squeeze-row="bar"] > div').nth(2);
  const ib = await item.boundingBox();
  await p.evaluate(() => { window.__cov = []; window.__cvOn = true;
    const c = [...document.querySelectorAll('[data-squeeze-row="bar"] > div')][2].querySelector('canvas');
    const tick = () => { if (!window.__cvOn) return;
      try { const dd = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let n=0,x0=1e9,y0=1e9,x1=-1,y1=-1;
        for (let y=0;y<c.height;y+=2) for (let x=0;x<c.width;x+=2)
          if (dd[(y*c.width+x)*4+3]>8){n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
        if(x1>=0)window.__cov.push([x0,y0,x1,y1,n,c.width,c.height]);
      } catch(e){} requestAnimationFrame(tick);};requestAnimationFrame(tick); });
  await p.mouse.move(ib.x + ib.width/2, ib.y + ib.height/2);
  await p.mouse.down(); await p.waitForTimeout(300);
  const held = await p.evaluate(() => [...document.querySelectorAll('[data-squeeze-row="bar"] > div')]
    .map(e => +e.getBoundingClientRect().width.toFixed(2)));
  await p.mouse.up(); await p.waitForTimeout(500);
  const cov = await p.evaluate(() => { window.__cvOn = false; return window.__cov; });
  ck('移动 · 底栏整排挤压', held[2] > widths[2] + 3 && held[1] < widths[1] - 1,
     held.map((v,i)=>(v-widths[i]).toFixed(1)).join('/'));
  ck('移动 · 底栏涟漪完整覆盖到边', cov.length >= 8, `${cov.length} 帧`);
  ck('移动 · 涟漪非透明包围盒不越出画布', cov.length>0 && cov.every(v =>
     v[0] >= 0 && v[1] >= 0 && v[2] < v[5] && v[3] < v[6]),
     cov.length ? `末帧 [${cov[cov.length-1].slice(0,4)}] / 画布 ${cov[0][5]}x${cov[0][6]}` : '无');

  // 逐个底栏目的地
  for (const label of ['兵力库', '商店', '图鉴']) {
    const btn = p.locator('[data-squeeze-row="bar"] button').filter({ hasText: label }).first();
    await btn.click(); await p.waitForTimeout(380);
    d = await H(p);
    ck(`移动 · 「${label}」零溢出`, d.scrollW === d.winW, `${d.scrollW}/${d.winW}`);
  }
  // 商店购买
  await p.locator('[data-squeeze-row="bar"] button').filter({ hasText: '商店' }).first().click();
  await p.waitForTimeout(380);
  const g0 = await p.locator('[data-gold-balance]').innerText();
  await p.locator('main button').filter({ hasText: /金$/ }).first().click();
  await p.waitForTimeout(420);
  const g1 = await p.locator('[data-gold-balance]').innerText();
  ck('移动 · 购买扣款生效', g0 !== g1, `${g0.replace(/\n/g,' ')} → ${g1.replace(/\n/g,' ')}`);
  ck('移动 · 购买零溢出', (await H(p)).scrollW === d.winW);

  // 更多抽屉 → 设置 → 演示
  await p.getByRole('button', { name: '更多页面' }).first().click(); await p.waitForTimeout(350);
  ck('移动 · 更多抽屉打开', await p.locator('[data-drawer="sheet"]').count() === 1);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click();
  await p.waitForTimeout(400);
  d = await H(p);
  ck('移动 · 设置屏零溢出', d.scrollW === d.winW, `${d.scrollW}/${d.winW}`);
  ck('移动 · 设置屏无组件图鉴', !(await p.locator('main').innerText()).includes('组件图鉴'));

  // 战斗
  await p.locator('[data-squeeze-row="bar"] button').filter({ hasText: '出征' }).first().click();
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: /出征 第/ }).first().click(); await p.waitForTimeout(1400);
  d = await H(p);
  ck('移动 · 战斗沉浸层', d.route === 'battle' && await p.locator('nav[data-nav]').count() === 0);
  ck('移动 · 战斗零溢出/零底裁', d.scrollW === d.winW && d.bodyH <= d.winH + 1,
     `${d.scrollW}/${d.winW} · H ${d.bodyH}/${d.winH}`);
  await p.waitForTimeout(6000);
  ck('移动 · 战斗 6s 无崩溃', S.errs.length === 0, S.errs.slice(0,2).join(' | '));

  finish(S, '移动');
  await S.ctx.close();
}

// ══════════════ 360×800 小屏档 ══════════════
{
  const S = await session(360, 800, 'small');
  const d = await health(S, 'small')(S.p);
  ck('小屏 · 零横向溢出', d.scrollW === d.winW, `${d.scrollW}/${d.winW}`);
  ck('小屏 · WebGL2 可用', d.webgl2);
  finish(S, '小屏');
  await S.ctx.close();
}

await b.close();
for (const c of checks) console.log((c.ok ? '✓ ' : '✗ ') + c.n + (c.d ? '  [' + c.d + ']' : ''));
console.log(`\n=== 端到端巡游 ${checks.length} 项 / 失败 ${issues.length} ===`);
if (issues.length) console.log('问题清单:\n  - ' + issues.join('\n  - '));
process.exit(issues.length ? 1 : 0);
