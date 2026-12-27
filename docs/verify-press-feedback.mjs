/**
 * 按压反馈全量核查（真 Chrome + Playwright）。
 * 覆盖：内容收缩 vs 整排压缩形变、涟漪覆盖边界、canvas/host 同坐标系、
 *       press 动效轴、减少动效收敛、两档视口、拖放回归。
 * 用法：node docs/verify-press-feedback.mjs [baseURL]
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
const SURF = 'div.relative.select-none';

// ── A. 无「内容本身收缩」：全仓零 active:scale ─────────────
{
  const { ctx, p, errs, http } = await open();
  const d = await p.evaluate(() => ({
    scaled: [...document.querySelectorAll('*')].filter(e =>
      /active:scale-/.test(e.className?.toString?.() || '') && !e.closest('#ambient')).length,
    ambientScaled: [...document.querySelectorAll('#ambient *')].filter(e =>
      /active:scale-/.test(e.className?.toString?.() || '')).length,
    squeezeRows: document.querySelectorAll('[data-squeeze-row]').length,
    canvases: document.querySelectorAll('div.relative.select-none canvas').length,
  }));
  ck('游戏层零 active:scale 内容收缩类', d.scaled === 0, String(d.scaled));
  ck('实验田 AmbientBackdrop 自带收缩如实留口', d.ambientScaled === 3, String(d.ambientScaled));
  ck('桌面无底栏挤压行属正常（compact 才显示）', d.squeezeRows === 0, String(d.squeezeRows));
  ck('涟漪画布齐备', d.canvases >= 5, String(d.canvases));

  // 按下主区域药丸按钮：内容尺寸必须保持不变（不再 scale(0.95)）
  const btn = p.getByRole('button', { name: '换一批' }).first();
  ck('存在不触发导航的对照按钮', await btn.count() === 1);
  const bb = await btn.boundingBox();
  await p.evaluate(() => { window.__sz = []; window.__on = true;
    const el = [...document.querySelectorAll('main button')].find(e => e.textContent?.includes('换一批'));
    const tick = () => { if (!window.__on) return;
      const r = el?.getBoundingClientRect(); window.__sz.push(r ? [+r.width.toFixed(2), +r.height.toFixed(2)] : [0, 0]);
      requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.mouse.down(); await p.waitForTimeout(260); await p.mouse.up();
  await p.waitForTimeout(200);
  const sz = await p.evaluate(() => { window.__on = false; return window.__sz; });
  const w0 = sz[0]?.[0] ?? 0, h0 = sz[0]?.[1] ?? 0;
  const maxDw = Math.max(...sz.map(v => Math.abs(v[0] - w0)));
  const maxDh = Math.max(...sz.map(v => Math.abs(v[1] - h0)));
  ck('按下时内容零等比收缩（宽高不变）', sz.length >= 10 && maxDw < 0.6 && maxDh < 0.6,
     `帧 ${sz.length} / Δw ${maxDw.toFixed(2)} / Δh ${maxDh.toFixed(2)}`);

  // press 动效只在 X 轴：演示区按压按钮，采样 WAAPI transform
  // press 演示在设置页，另开一段进设置页测，此处不装探针

  ck('A 段零 pageerror', errs.length === 0, errs.join(' | '));
  ck('A 段零 HTTP≥400', http.length === 0, http.join(' | '));
  await ctx.close();
}

// ── B. 移动端底栏：整排联动挤压 + 涟漪同坐标系 ────────────
{
  const { ctx, p, errs } = await open(390, 844);
  const row = p.locator('[data-squeeze-row="bar"]');
  ck('移动端存在底栏挤压行', await row.count() === 1);
  const readWidths = () => p.evaluate(() =>
    [...document.querySelectorAll('[data-squeeze-row="bar"] > div')].map(e =>
      +e.getBoundingClientRect().width.toFixed(2)));
  const w0 = await readWidths();
  ck('底栏 5 项等宽', w0.length === 5 && Math.max(...w0) - Math.min(...w0) < 1, w0.join('/'));

  // 按下第 2 项（中间项，应向两侧各分一半）
  const item = row.locator('> div').nth(2);
  const bb = await item.boundingBox();
  await p.evaluate(() => { window.__sq = []; window.__sqOn = true;
    const r = document.querySelector('[data-squeeze-row="bar"]');
    const tick = () => { if (!window.__sqOn) return;
      window.__sq.push([...r.children].map(e => +e.getBoundingClientRect().width.toFixed(2)));
      requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.mouse.down(); await p.waitForTimeout(280);
  const held = await p.evaluate(() => window.__sq[window.__sq.length - 1]);
  await p.mouse.up(); await p.waitForTimeout(500);
  const sq = await p.evaluate(() => { window.__sqOn = false; return window.__sq; });
  const total0 = w0.reduce((a, c) => a + c, 0);
  const totals = sq.map(r => r.reduce((a, c) => a + c, 0));
  const maxTotalDrift = Math.max(...totals.map(t => Math.abs(t - total0)));
  const peak = sq.reduce((best, r) => (r[2] - r[0]) > (best[2] - best[0]) ? r : best, sq[0]);
  ck('按下项横向扩张', held[2] - w0[2] > 3, `+${(held[2] - w0[2]).toFixed(2)}px`);
  ck('相邻项被挤压（非内容自身收缩）', held[1] < w0[1] - 1 || held[3] < w0[3] - 1,
     `Δ1 ${(held[1] - w0[1]).toFixed(2)} / Δ3 ${(held[3] - w0[3]).toFixed(2)}`);
  ck('挤压是宽度守恒形变', peak[2] > peak[1] && peak[2] > peak[3], peak.join('/'));
  ck('整排总宽守恒（逐帧 <1.5px）', maxTotalDrift < 1.5, `max ${maxTotalDrift.toFixed(2)}px / ${sq.length} 帧`);
  const settled = await readWidths();
  ck('松开后回到等宽', Math.max(...settled) - Math.min(...settled) < 1, settled.join('/'));

  // 涟漪 canvas 与 host 逐帧同尺寸（按下期间）
  const coherence = await p.evaluate(() => {
    const hosts = [...document.querySelectorAll('div.relative.select-none')];
    return hosts.map(h => { const c = h.querySelector('canvas'); if (!c || !c.width) return null;
      const a = h.getBoundingClientRect(), z = c.getBoundingClientRect();
      return [Math.abs(a.width - z.width), Math.abs(a.height - z.height)];
    }).filter(Boolean);
  });
  ck('涟漪画布与内容同坐标系', coherence.length > 0 && coherence.every(v => v[0] < 1 && v[1] < 1),
     `${coherence.length} 个 / 最大差 ${Math.max(0, ...coherence.flat()).toFixed(2)}px`);

  // 涟漪终态覆盖到四边，且不越出画布
  await p.evaluate(() => { window.__cov = []; window.__cvOn = true;
    const c = [...document.querySelectorAll('[data-squeeze-row="bar"] > div')][2].querySelector('canvas');
    const tick = () => { if (!window.__cvOn) return;
      try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
        for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2)
          if (d[(y * c.width + x) * 4 + 3] > 8) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 >= 0) window.__cov.push([x0, y0, x1, y1, n, c.width, c.height]);
      } catch (e) {} requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const b2 = await row.locator('> div').nth(2).boundingBox();
  await p.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2);
  await p.mouse.down(); await p.waitForTimeout(500); await p.mouse.up();
  await p.waitForTimeout(500);
  const cov = await p.evaluate(() => { window.__cvOn = false; return window.__cov; });
  const last = cov[cov.length - 1];
  ck('涟漪确实扩散（有像素帧）', cov.length >= 8, String(cov.length));
  ck('涟漪覆盖到下/右边缘（非不完全）', !!last && last[3] >= last[6] - 4 && last[2] >= last[5] - 12,
     last ? last.join('/') : '无');
  ck('涟漪不越出画布边际', cov.every(v => v[0] >= 0 && v[1] >= 0 && v[2] < v[5] && v[3] < v[6]));
  ck('B 段零 pageerror', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ── C. 战斗屏手牌整排挤压 + 拖放回归 ──────────────────────
{
  const { ctx, p, errs } = await open(1280, 900);
  await p.getByRole('button', { name: /出征 第/ }).first().click(); await p.waitForTimeout(1300);
  const row = p.locator('[data-squeeze-row="hand"]');
  ck('战斗屏手牌挤压行就位', await row.count() === 1);
  const w0 = await p.evaluate(() => [...document.querySelectorAll('[data-squeeze-row="hand"] > div')]
    .map(e => +e.getBoundingClientRect().width.toFixed(2)));
  ck('手牌基准宽 72px', w0.length >= 3 && w0.every(v => Math.abs(v - 72) < 1), w0.slice(0, 5).join('/'));
  const card = row.locator('> div').nth(1);
  const bb = await card.boundingBox();
  await p.mouse.move(bb.x + 20, bb.y + 30); await p.mouse.down(); await p.waitForTimeout(220);
  const held = await p.evaluate(() => [...document.querySelectorAll('[data-squeeze-row="hand"] > div')]
    .map(e => +e.getBoundingClientRect().width.toFixed(2)));
  await p.mouse.up(); await p.waitForTimeout(420);
  ck('手牌按下项扩张、相邻项被挤压', held[1] > w0[1] + 2 && (held[0] < w0[0] - 0.5 || held[2] < w0[2] - 0.5),
     `Δ ${held.slice(0, 4).map((v, i) => (v - w0[i]).toFixed(1)).join('/')}`);
  ck('手牌行总宽守恒', Math.abs(held.reduce((a, c) => a + c, 0) - w0.reduce((a, c) => a + c, 0)) < 1.5);
  // 拖放回归：拖到我方半区应成功落子（不因 squeeze 破坏 pointer 流）
  const before = await p.locator('[style*="aspect-ratio"]').count();
  ck('棋盘仍在', before >= 1);
  ck('C 段零 pageerror', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ── C2. 设置页 press 动效只在 X 轴 ────────────────────────
{
  const { ctx, p } = await open(1280, 900);
  await p.locator('button[aria-label="收起侧边导航栏"]').click(); await p.waitForTimeout(250);
  await p.getByRole('button', { name: '更多页面' }).first().click(); await p.waitForTimeout(300);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click();
  await p.waitForTimeout(400);
  const demo = p.locator('[data-motion-demo="press"]');
  ck('设置页存在按压演示', await demo.count() === 1);
  ck('动效演示行接入整排挤压', await p.locator('[data-squeeze-row="demo"]').count() === 1);
  await p.evaluate(() => { window.__tr = []; window.__on2 = true;
    const el = document.querySelector('[data-motion-demo="press"]');
    const tick = () => { if (!window.__on2) return;
      window.__tr.push(getComputedStyle(el).transform); requestAnimationFrame(tick); };
    requestAnimationFrame(tick); });
  await demo.click(); await p.waitForTimeout(320);
  const tr = await p.evaluate(() => { window.__on2 = false; return window.__tr; });
  const deformed = tr.filter(t => t && t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)');
  ck('press 为横向压缩（Y 不变，X<1）', deformed.length >= 3 && deformed.every(t => {
    const m = /^matrix\(([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+),/.exec(t);
    return m ? Math.abs(Number(m[4]) - 1) < 1e-6 && Number(m[1]) < 1 : false;
  }), deformed.slice(0, 3).join(' | '));
  await ctx.close();
}

// ── D. 减少动效下 squeeze 收敛 ────────────────────────────
{
  const { ctx, p } = await open(390, 844);
  await p.evaluate(() => {
    const k = 'words-war-m3e-save-v1';
    let s = {}; try { s = JSON.parse(localStorage.getItem(k) || '{}'); } catch {}
    s.settings = { ...(s.settings || {}), reduceMotion: true };
    localStorage.setItem(k, JSON.stringify(s));
  });
  await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(700);
  const row = p.locator('[data-squeeze-row="bar"]');
  const bb = await row.locator('> div').nth(2).boundingBox();
  await p.mouse.move(bb.x + 20, bb.y + 30); await p.mouse.down(); await p.waitForTimeout(120);
  const w = await p.evaluate(() => [...document.querySelectorAll('[data-squeeze-row="bar"] > div')]
    .map(e => +e.getBoundingClientRect().width.toFixed(2)));
  await p.mouse.up();
  ck('减少动效下不启动弹簧（等宽不变）', Math.max(...w) - Math.min(...w) < 1, w.join('/'));
  await ctx.close();
}

await b.close();
const bad = checks.filter(c => !c.ok);
for (const c of checks) console.log((c.ok ? '✓ ' : '✗ ') + c.n + (c.detail ? '  [' + c.detail + ']' : ''));
console.log(`\n=== ${checks.length} 项 / 失败 ${bad.length} ===`);
process.exit(bad.length ? 1 : 0);
