/**
 * 按钮涟漪边界 + 具体关卡选择专项（真 Chrome + Playwright）。
 * 用法：node docs/verify-level-picker-buttons.mjs [baseURL]
 */
import { chromium } from '/opt/yb/runtimes/node/24/lib/node_modules/playwright/index.mjs';
const URL = process.argv[2] || 'http://127.0.0.1:8955/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'] });
const checks = [];
const ck = (n, ok, d = '') => checks.push({ n, ok: !!ok, detail: String(d) });

async function open(w = 1280, h = 900) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  const errs = [], http = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('response', r => { if (r.status() >= 400) http.push(r.status() + ' ' + r.url()); });
  await p.route('**/*', r => r.request().url().startsWith(URL) ? r.continue() : r.abort());
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(800);
  return { ctx, p, errs, http };
}
const SURFACE_AUDIT = () => [...document.querySelectorAll('div.relative.select-none')].map((h, i) => {
  const child = h.firstElementChild?.firstElementChild;
  const a = h.getBoundingClientRect(), c = child?.getBoundingClientRect();
  return { i, cls: (h.className.match(/rounded[^\s]*|w-fit|flex-1|shrink-0/) || [''])[0],
    host: [+a.width.toFixed(1), +a.height.toFixed(1)],
    child: c ? [+c.width.toFixed(1), +c.height.toFixed(1)] : null,
    dw: c ? +(a.width - c.width).toFixed(1) : null,
    dh: c ? +(a.height - c.height).toFixed(1) : null,
    txt: (child?.textContent || '').trim().slice(0, 20) };
});

// ── A. 桌面：RButton 涟漪边界全量核查 ─────────────────────
{
  const { ctx, p, errs, http } = await open();
  let a = await p.evaluate(SURFACE_AUDIT);
  let bad = a.filter(x => x.child && (Math.abs(x.dw) > 1.5 || Math.abs(x.dh) > 1.5));
  ck('桌面出征 · 全部涟漪 host == 可见控件尺寸', bad.length === 0,
     bad.length ? bad.map(x => `#${x.i} Δ${x.dw}/${x.dh}`).join(' ') : `${a.length} 个 surface`);

  await p.locator('nav[data-nav] button').filter({ hasText: '商店' }).first().click();
  await p.waitForTimeout(420);
  a = await p.evaluate(SURFACE_AUDIT);
  bad = a.filter(x => x.child && (Math.abs(x.dw) > 1.5 || Math.abs(x.dh) > 1.5));
  ck('商店 · 全部涟漪 host == 可见控件尺寸', bad.length === 0,
     bad.length ? bad.map(x => `#${x.i} ${x.txt} Δ${x.dw}`).join(' ') : `${a.length} 个 surface`);
  const prices = a.filter(x => /金$/.test(x.txt.replace(/\s/g, '')));
  ck('商店 · 4 个价格按钮齐备', prices.length === 4, prices.map(x => x.txt).join(' / '));
  ck('商店 · 价格按钮均为 w-fit（不再撑满整行）',
     (await p.evaluate(() => [...document.querySelectorAll('main button')].filter(e => /金$/.test(e.innerText.trim()))
       .map(e => e.closest('div.relative.select-none')?.className.includes('w-fit')))).every(Boolean));

  // 按钮在卡片内置中
  const centering = await p.evaluate(() => [...document.querySelectorAll('main button')]
    .filter(e => /金$/.test(e.innerText.trim()))
    .map(e => {
      const host = e.closest('div.relative.select-none');
      const card = host?.parentElement?.parentElement;
      const h = host.getBoundingClientRect(), c = card.getBoundingClientRect();
      return { hostCenter: (h.left + h.right) / 2, cardCenter: (c.left + c.right) / 2,
        d: Math.abs((h.left + h.right) / 2 - (c.left + c.right) / 2) };
    }));
  ck('商店 · 价格按钮在卡片内水平置中', centering.length === 4 && centering.every(v => v.d < 2),
     centering.map(v => v.d.toFixed(2)).join('/'));

  // 逐帧涟漪包围盒不越出按钮 host
  await p.evaluate(() => { window.__box = []; window.__on = true;
    const host = [...document.querySelectorAll('main button')].find(e => /金$/.test(e.innerText.trim()))
      ?.closest('div.relative.select-none');
    const c = host?.querySelector('canvas');
    const tick = () => { if (!window.__on) return;
      try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
        for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2)
          if (d[(y * c.width + x) * 4 + 3] > 8) { n++; if (x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
        if (x1 >= 0) window.__box.push([x0, y0, x1, y1, c.width, c.height, n]);
      } catch (e) {} requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const priceBtn = p.locator('main button').filter({ hasText: /金$/ }).first();
  const bb = await priceBtn.boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.mouse.down(); await p.waitForTimeout(420); await p.mouse.up();
  await p.waitForTimeout(450);
  const box = await p.evaluate(() => { window.__on = false; return window.__box; });
  ck('商店 · 价格按钮涟漪确有扩散', box.length >= 8, `${box.length} 帧`);
  ck('商店 · 涟漪逐帧不越出按钮画布', box.length > 0 && box.every(v =>
     v[0] >= 0 && v[1] >= 0 && v[2] < v[4] && v[3] < v[5]),
     box.length ? `末帧 [${box[box.length-1].slice(0,4)}] / ${box[0][4]}x${box[0][5]}` : '无');
  ck('商店 · 涟漪终态覆盖到按钮边缘', box.length > 0 &&
     box[box.length - 1][3] >= box[0][5] - 4 && box[box.length - 1][2] >= box[0][4] - 12);
  ck('A 段零 pageerror', errs.length === 0, errs.join(' | '));
  ck('A 段零 HTTP≥400', http.length === 0, http.join(' | '));
  await ctx.close();
}

// ── B. 桌面：具体关卡选择 ─────────────────────────────────
{
  const { ctx, p, errs } = await open();
  const trigger = p.locator('[data-level-picker-trigger]');
  ck('顶栏存在选关入口（不再是纯文字）', await trigger.count() === 1);
  ck('顶栏入口标注当前关', /第 \d+ 关/.test(await trigger.innerText()), await trigger.innerText());
  await trigger.click(); await p.waitForTimeout(400);
  const dlg = p.locator('[data-level-dialog]');
  ck('选关对话框打开', await dlg.count() === 1);
  ck('对话框 aria-modal', await dlg.getAttribute('aria-modal') === 'true');
  const detail = await p.evaluate(() => ({
    options: document.querySelectorAll('[data-level-option]').length,
    labels: [...document.querySelectorAll('[data-level-option]')].slice(0, 3).map(e => e.getAttribute('aria-label')),
    chapters: [...document.querySelectorAll('[data-level-dialog] .text-sm.font-bold')].map(e => e.textContent),
    sub: document.querySelector('[data-level-dialog] .text-xs')?.textContent,
  }));
  ck('列出具体关卡（≥1 关）', detail.options >= 1, String(detail.options));
  ck('每关有完整关卡标题 aria-label', detail.labels.every(x => /第 \d+ 关 \S+ \S+/.test(x || '')),
     detail.labels.join(' | '));
  ck('按章节分组展示', detail.chapters.length >= 1, detail.chapters.slice(0, 3).join(' / '));
  ck('对话框零横向溢出', await p.evaluate(() => document.documentElement.scrollWidth === innerWidth));

  // 点选第 1 关之外的具体关：若只解锁 1 关则验证点选后进入战斗
  const opts = p.locator('[data-level-option]');
  const target = Number(await opts.nth(Math.min(1, await opts.count() - 1)).getAttribute('data-level-option'));
  await opts.nth(Math.min(1, await opts.count() - 1)).click();
  await p.waitForTimeout(1400);
  const after = await p.evaluate(() => ({
    route: document.querySelector('[data-route-stage]')?.getAttribute('data-route-stage'),
    dlg: document.querySelectorAll('[data-level-dialog]').length,
    battle: !!document.querySelector('[data-squeeze-row="hand"]'),
  }));
  ck('选关后对话框关闭', after.dlg === 0);
  ck('选关后进入对应关战斗', after.route === 'battle' && after.battle, `第 ${target} 关 / route=${after.route}`);
  ck('B 段零 pageerror', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ── B2. 多关卡解锁态：章节分组与指定关出征 ────────────────
{
  const { ctx, p, errs } = await open();
  await p.evaluate(() => {
    const k = 'words-war-m3e-save-v1';
    let s = {}; try { s = JSON.parse(localStorage.getItem(k) || '{}'); } catch {}
    s.version = 4; s.maxUnlockedLevel = 13;
    localStorage.setItem(k, JSON.stringify(s));
  });
  await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(800);
  await p.locator('[data-level-picker-trigger]').click(); await p.waitForTimeout(380);
  const d = await p.evaluate(() => ({
    opts: document.querySelectorAll('[data-level-option]').length,
    nums: [...document.querySelectorAll('[data-level-option]')].map(e => Number(e.getAttribute('data-level-option'))),
    chapters: [...document.querySelectorAll('[data-level-dialog] .text-sm.font-bold')].map(e => e.textContent),
    boss: [...document.querySelectorAll('[data-level-option]')].filter(e => e.textContent.includes('◆')).length,
    label7: document.querySelector('[data-level-option="7"]')?.getAttribute('aria-label'),
    label13: document.querySelector('[data-level-option="13"]')?.getAttribute('aria-label'),
    sw: document.documentElement.scrollWidth, w: innerWidth,
  }));
  ck('解锁 13 关时列出 13 个可选关', d.opts === 13, String(d.opts));
  ck('关卡号连续 1..13', d.nums.join(',') === Array.from({length:13},(_,i)=>i+1).join(','));
  ck('跨章节分组（起笔/转锋/布势）', d.chapters.length >= 3, d.chapters.join(' / '));
  ck('首领关有独立标记', d.boss >= 3, `${d.boss} 个`);
  ck('每关 aria-label 含章节与首领信息', /转锋 远袭/.test(d.label7 || '') && /（首领）/.test(d.label13 || ''),
     `${d.label7} | ${d.label13}`);
  ck('多关卡对话框零溢出', d.sw === d.w, `${d.sw}/${d.w}`);
  // 指定第 7 关出征，确认不是默认第 1 关
  await p.locator('[data-level-option="7"]').click(); await p.waitForTimeout(1400);
  const after = await p.evaluate(() => ({
    route: document.querySelector('[data-route-stage]')?.getAttribute('data-route-stage'),
    text: document.body.innerText.slice(0, 1200),
  }));
  ck('选第 7 关进入战斗', after.route === 'battle', `route=${after.route}`);
  ck('战斗层不显示错误关卡', !/第 1 关 · 常规战/.test(after.text));
  ck('B2 段零 pageerror', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ── C. Escape / 取消 / 出征屏入口 ─────────────────────────
{
  const { ctx, p } = await open();
  await p.locator('[data-level-picker-trigger]').click(); await p.waitForTimeout(300);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ck('Escape 可关闭选关', await p.locator('[data-level-dialog]').count() === 0);
  await p.getByRole('button', { name: '选择关卡' }).first().click(); await p.waitForTimeout(300);
  ck('出征屏「选择关卡」入口可打开', await p.locator('[data-level-dialog]').count() === 1);
  await p.locator('[data-level-dialog]').getByRole('button', { name: '取消' }).click();
  await p.waitForTimeout(200);
  ck('取消按钮可关闭', await p.locator('[data-level-dialog]').count() === 0);
  await ctx.close();
}

// ── D. 移动端：入口可达 + 零溢出 ──────────────────────────
{
  const { ctx, p, errs } = await open(390, 844);
  ck('移动端顶栏不占第 3 个操作位', await p.locator('[data-level-picker-trigger]').isVisible() === false);
  await p.getByRole('button', { name: '选择关卡' }).first().click(); await p.waitForTimeout(350);
  ck('移动端从出征屏可达选关', await p.locator('[data-level-dialog]').count() === 1);
  const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth,
    opts: document.querySelectorAll('[data-level-option]').length,
    dlgW: document.querySelector('[data-level-dialog] > div')?.getBoundingClientRect().width }));
  ck('移动端选关零横向溢出', m.sw === m.w, `${m.sw}/${m.w}`);
  ck('移动端选关面板适配窄屏', m.dlgW <= m.w - 16, `${m.dlgW?.toFixed(0)} / ${m.w}`);
  ck('移动端列出关卡', m.opts >= 1, String(m.opts));
  await p.locator('[data-level-option]').first().click(); await p.waitForTimeout(1300);
  ck('移动端选关进入战斗', await p.evaluate(() =>
     document.querySelector('[data-route-stage]')?.getAttribute('data-route-stage') === 'battle'));
  ck('D 段零 pageerror', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
const bad = checks.filter(c => !c.ok);
for (const c of checks) console.log((c.ok ? '✓ ' : '✗ ') + c.n + (c.detail ? '  [' + c.detail + ']' : ''));
console.log(`\n=== ${checks.length} 项 / 失败 ${bad.length} ===`);
process.exit(bad.length ? 1 : 0);
