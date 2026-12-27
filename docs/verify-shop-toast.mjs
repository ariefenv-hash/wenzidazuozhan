/**
 * 商店金额显眼度 + toast 水平定位专项（真 Chrome + Playwright）。
 * 用法：node docs/verify-shop-toast.mjs [baseURL]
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
async function goShop(p) {
  await p.getByRole('button', { name: '商店' }).first().click();
  await p.waitForTimeout(500);
}

// ── A. 商店金额数字 ─────────────────────────────────────
{
  const { ctx, p, errs, http } = await open();
  await goShop(p);
  const m = await p.evaluate(() => {
    const bal = document.querySelector('[data-gold-balance]');
    const num = bal?.lastElementChild;
    const labels = bal?.firstElementChild;
    const priceBtns = [...document.querySelectorAll('main button')].filter(e => /金$/.test(e.innerText.trim()));
    const p0 = priceBtns[0]?.firstElementChild;
    const refresh = [...document.querySelectorAll('main button')].find(e => e.innerText.includes('刷新货架'));
    const rnum = refresh?.querySelector('span');
    const cs = e => e ? getComputedStyle(e) : null;
    return {
      bal: !!bal, balText: bal?.innerText, labelSize: cs(labels)?.fontSize, numSize: cs(num)?.fontSize,
      numFamily: cs(num)?.fontFamily, numVariant: cs(num)?.fontVariantNumeric, numWeight: cs(num)?.fontWeight,
      balBg: cs(bal)?.backgroundColor,
      prices: priceBtns.length, priceText: priceBtns[0]?.innerText.trim(),
      priceNumSize: cs(p0)?.fontSize, priceNumVariant: cs(p0)?.fontVariantNumeric,
      priceNumWeight: cs(p0)?.fontWeight, priceNumFamily: cs(p0)?.fontFamily,
      refreshNumSize: cs(rnum)?.fontSize, refreshNumWeight: cs(rnum)?.fontWeight,
      refreshNumVariant: cs(rnum)?.fontVariantNumeric,
      zeroOverflow: document.documentElement.scrollWidth === innerWidth,
      atlasEntry: document.body.innerText.includes('组件图鉴'),
    };
  });
  ck('金币余额专用控件就位', m.bal && /金币/.test(m.balText ?? ''), m.balText);
  ck('余额中文标签小、数额大（20px）', m.labelSize === '12px' && m.numSize === '20px',
     `${m.labelSize} / ${m.numSize}`);
  ck('余额数字 numeric 字体 + tabular-nums', m.numVariant === 'tabular-nums'
     && /mono|Code|DotGothic|Sans/i.test(m.numFamily ?? ''), `${m.numVariant} / ${m.numFamily}`);
  ck('余额数字加粗 800', m.numWeight === '800', m.numWeight);
  ck('余额用 primaryContainer 底突出', !!m.balBg && m.balBg !== 'rgba(0, 0, 0, 0)', m.balBg);
  ck('四张价格按钮齐备', m.prices === 4, `${m.prices} / ${m.priceText}`);
  ck('价格数字放大到 18px 且加粗', m.priceNumSize === '18px' && m.priceNumWeight === '800',
     `${m.priceNumSize} / ${m.priceNumWeight}`);
  ck('价格数字 tabular-nums + numeric 字体', m.priceNumVariant === 'tabular-nums'
     && /mono|Code|DotGothic|Sans/i.test(m.priceNumFamily ?? ''), m.priceNumVariant);
  ck('刷新成本 60 同样强调', m.refreshNumSize === '16px' && m.refreshNumWeight === '800'
     && m.refreshNumVariant === 'tabular-nums', `${m.refreshNumSize}/${m.refreshNumWeight}/${m.refreshNumVariant}`);
  ck('商店零横向溢出', m.zeroOverflow);
  ck('组件图鉴板块零残留', !m.atlasEntry);

  // ── B. toast 水平定位：逐帧采样，动画全程中心不得左偏 ──
  await p.evaluate(() => {
    window.__toastSamples = [];
    const tick = () => {
      const e = document.querySelector('[data-toast-stage]');
      if (e) {
        const r = e.getBoundingClientRect();
        window.__toastSamples.push({
          dx: (r.left + r.right) / 2 - innerWidth / 2,
          translate: getComputedStyle(e).translate,
          transform: getComputedStyle(e).transform,
          tone: e.getAttribute('data-toast-tone'),
          text: e.textContent,
          size: getComputedStyle(e).fontSize,
          weight: getComputedStyle(e).fontWeight,
          pad: getComputedStyle(e).padding,
        });
      } else window.__toastSamples.push(null);
      if (window.__toastSamples.length < 40) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await p.locator('main button').filter({ hasText: /金$/ }).first().click();
  await p.waitForTimeout(900);
  const sm = await p.evaluate(() => {
    const a = window.__toastSamples.filter(Boolean);
    return { n: a.length, maxDx: Math.max(...a.map(x => Math.abs(x.dx))),
      first: a[0]?.dx, last: a[a.length - 1]?.dx, tone: a[0]?.tone, text: a[0]?.text,
      size: a[0]?.size, weight: a[0]?.weight, pad: a[0]?.pad,
      translate: a[0]?.translate, transforms: [...new Set(a.map(x => x.transform))] };
  });
  ck('购买触发了含金额的 toast', /购得|金币|金不足/.test(sm.text ?? ''), sm.text);
  ck('toast 水平中心动画全程不偏移（零「先向左再回来」）', sm.n >= 10 && sm.maxDx < 1.5,
     `帧 ${sm.n} / max|dx| ${sm.maxDx?.toFixed(2)}px / 首 ${sm.first?.toFixed(2)} / 末 ${sm.last?.toFixed(2)}`);
  ck('居中由 Tailwind v4 独立 translate 属性承担', /-50%|-\d+px/.test(sm.translate ?? ''), sm.translate);
  ck('WAAPI transform 不含 X 位移（仅 Y + 等比 scale）', sm.transforms.every(t => {
    if (t === 'none') return true;
    const m = /^matrix\(([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+)\)$/.exec(t);
    if (!m) return false;
    const [a, b, c, d, e] = m.slice(1, 6).map(Number);
    return b === 0 && c === 0 && e === 0 && Math.abs(a - d) < 1e-6;
  }), sm.transforms.slice(0, 3).join(' | '));
  ck('购买反馈 tone=money 且加大字号字重内边距', sm.tone === 'money'
     && sm.size === '15px' && sm.weight === '700' && sm.pad === '12px 24px',
     `${sm.tone}/${sm.size}/${sm.weight}/${sm.pad}`);
  ck('A 段零 pageerror', errs.length === 0, errs.join(' | '));
  ck('A 段零 HTTP≥400', http.length === 0, http.join(' | '));
  await ctx.close();
}

// ── C. 移动端同口径 ────────────────────────────────────
{
  const { ctx, p, errs } = await open(390, 844);
  await p.getByRole('button', { name: '商店' }).first().click(); await p.waitForTimeout(500);
  const d = await p.evaluate(() => {
    const bal = document.querySelector('[data-gold-balance]');
    return { bal: !!bal, size: getComputedStyle(bal?.lastElementChild).fontSize,
      scrollW: document.documentElement.scrollWidth, winW: innerWidth,
      headerBtn: document.querySelectorAll('header button').length };
  });
  ck('移动端余额同样 20px', d.bal && d.size === '20px', d.size);
  ck('移动端零横向溢出', d.scrollW === d.winW, `${d.scrollW}/${d.winW}`);
  // 移动端触发 toast 再采样
  await p.evaluate(() => {
    window.__s = [];
    const tick = () => {
      const e = document.querySelector('[data-toast-stage]');
      const r = e?.getBoundingClientRect();
      window.__s.push(r ? (r.left + r.right) / 2 - innerWidth / 2 : null);
      if (window.__s.length < 35) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await p.locator('main button').filter({ hasText: /金$/ }).first().click();
  await p.waitForTimeout(800);
  const s = await p.evaluate(() => { const a = window.__s.filter(x => x !== null);
    return { n: a.length, max: a.length ? Math.max(...a.map(Math.abs)) : -1 }; });
  ck('移动端 toast 同样零左偏', s.n >= 8 && s.max < 1.5, `帧 ${s.n} / ${s.max?.toFixed(2)}px`);
  ck('C 段零 pageerror', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
const bad = checks.filter(c => !c.ok);
for (const c of checks) console.log((c.ok ? '✓ ' : '✗ ') + c.n + (c.detail ? '  [' + c.detail + ']' : ''));
console.log(`\n=== ${checks.length} 项 / 失败 ${bad.length} ===`);
process.exit(bad.length ? 1 : 0);
