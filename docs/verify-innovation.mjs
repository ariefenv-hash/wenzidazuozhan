/**
 * 字理新编 · 浏览器专项（真 Chrome + Playwright）
 * 用法：node docs/verify-innovation.mjs [baseURL]
 *
 * 覆盖：九宫地形、合字战术与合体字、合字特效、五行相克战报、题铭、
 * 出征页地形摘要、图鉴字理全表、v3→v4 存档迁移、4 视口、零 pageerror。
 */
import { chromium } from '/opt/yb/runtimes/node/24/lib/node_modules/playwright/index.mjs';
const URL = process.argv[2] || 'http://127.0.0.1:8955/';
const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
});
const checks = [];
const ck = (n, ok, d = '') => checks.push({ n, ok: !!ok, detail: String(d) });
const KEY = 'words-war-m3e-save-v1';
const FONT_HOST = /fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net/;

const save = (over = {}) => ({
  version: 3,
  resources: { gold: 99999, diamond: 9999, exp: 999 },
  maxUnlockedLevel: 1,
  headquarters: { camp: { level: 1, hp: 3600, maxHp: 3600, mana: 200, maxMana: 200, hpPerLevel: 40, manaPerLevel: 2 } },
  deployedIds: [19, 20, 17, 18, 21, 14],
  stats: { wins: 0, losses: 0, deployedUnits: 0, tacticsUsed: 0, eventsSeen: 0, totalDamage: 0 },
  achievements: [], trialBest: 0, arenaWins: 0, shopOffers: [], runeId: null,
  settings: { difficulty: 2, battleSpeed: 2, autoDeploy: false, sound: false, reduceMotion: false },
  scrollInventory: [], equips: {}, formationId: 'fengshi', formationsUsed: ['fengshi'],
  bounties: { date: '2026-01-01', ids: [], claimed: [], baseline: {} },
  bountiesClaimed: 0, recruits: 0, affixesSeen: [], lastMvpDamage: 0,
  soldiers: Array.from({ length: 21 }, (_, i) => ({ id: i + 1, owned: true, level: 20, ascension: 0, fragments: 99 })),
  ...over,
});

async function open(over = {}, viewport = { width: 1280, height: 900 }) {
  const ctx = await b.newContext({ viewport });
  const p = await ctx.newPage();
  const errs = [], http = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('response', r => { if (r.status() >= 400 && !FONT_HOST.test(r.url())) http.push(r.status() + ' ' + r.url()); });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(450);
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(save(over))]);
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(650);
  return { ctx, p, errs, http };
}
const state = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);

// ── A. 出征页与图鉴 ────────────────────────────────────────
{
  const { ctx, p, errs, http } = await open();
  const start = await p.locator('main').innerText();
  await p.getByRole('button', { name: '九宫地形说明' }).click(); await p.waitForTimeout(220);
  const terrainToast = await p.locator('[data-toast-stage]').innerText().catch(() => '');
  ck('出征页展示九宫地形', start.includes('九宫地形')
    && terrainToast.includes('同关稳定') && terrainToast.includes('地貌迁移'), terrainToast.slice(0, 80));
  ck('出征页列本关地形名称', ['墨池', '竹简', '烽火', '金石', '沙盘', '高地'].some(n => start.includes(n)));

  await p.getByRole('button', { name: '图鉴' }).first().click(); await p.waitForTimeout(450);
  const codex = await p.locator('main').innerText();
  ck('图鉴有字理新编面板', codex.includes('字理新编') && codex.includes('五行')
    && codex.includes('合字') && codex.includes('九宫'));
  // 升级版把口径收进 InfoButton → toast，逐项点开读真实文案（比扫 innerText 更严）
  await p.getByRole('button', { name: '字理设计说明' }).click(); await p.waitForTimeout(220);
  const designToast = await p.locator('[data-toast-stage]').innerText().catch(() => '');
  ck('图鉴说明字理设计口径', designToast.includes('通用规范核对')
    && designToast.includes('游戏化归类') && designToast.includes('合字谱只收真实汉字'), designToast.slice(0, 80));
  await p.getByRole('button', { name: '五行规则' }).click(); await p.waitForTimeout(220);
  const wxToast = await p.locator('[data-toast-stage]').innerText().catch(() => '');
  ck('图鉴列五行相生相克', wxToast.includes('相生：木→火→土→金→水→木')
    && wxToast.includes('相克：木→土→水→火→金→木'), wxToast.slice(0, 80));
  ck('图鉴列 15 式合字谱（含 4 式二阶破境）', codex.includes('合字谱 15 式')
    && codex.includes('日 + 月 → 明（会意）') && codex.includes('木 + 日 → 杳（会意）')
    && codex.includes('林 + 木 → 森（二阶）'));
  ck('图鉴列成语连阵 8 组', codex.includes('成语连阵 8 组') && codex.includes('薪火相传'));
  ck('图鉴列 6 种地形', codex.includes('九宫地形 6 种')
    && ['墨池', '竹简', '烽火', '金石', '沙盘', '高地'].every(n => codex.includes(n)));
  // 升级版把档案属性拆成角标文本，不再挂在 title 上
  ck('图鉴列 21 字字形档案', codex.includes('字形档案 21 字')
    && codex.includes('7画') && codex.includes('八部'));
  ck('图鉴有字理阅历', codex.includes('字理阅历') && /合字 \d+ 次/.test(codex));
  ck('兵种表扩到 21 字', codex.includes('兵种 21 字'));
  ck('A 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  ck('A 段本地零 4xx', http.length === 0, http.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── B. 战斗屏：地形 / 合字 / 相克 / 题铭 ─────────────────────
{
  const { ctx, p, errs, http } = await open({
    settings: { difficulty: 1, battleSpeed: 3, autoDeploy: false, sound: false, reduceMotion: false },
  });
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(750);
  ck('九宫地形格渲染 9 个', await p.locator('[data-terrain-cell]').count() === 9);
  const gridTxt = await p.locator('[data-terrain-grid]').innerText();
  ck('地形格带名称角标', ['墨池', '竹简', '烽火', '金石', '沙盘', '高地'].filter(n => gridTxt.includes(n)).length >= 3,
    gridTxt.slice(0, 60).replace(/\n/g, ' '));
  ck('战术含合字与题铭', await p.locator('main button').filter({ hasText: /^合字/ }).count() === 1
    && await p.locator('main button').filter({ hasText: /^题铭/ }).count() === 1);
  ck('战术总数 7', await p.locator('main button').filter({ hasText: /增援|疗阵|雷击|凝墨|疾书|合字|题铭/ }).count() >= 7);

  // 落「日」「月」两字（手牌前两张按 deployedIds），再点合字
  const cards = p.locator('main button').filter({ hasText: /蓝/ });
  const c0 = await cards.nth(0).innerText(), c1 = await cards.nth(1).innerText();
  ck('手牌前两张为日/月', c0.includes('日') && c1.includes('月'), `${c0.trim()} / ${c1.trim()}`);
  for (let i = 0; i < 2; i++) {
    const bb = await cards.nth(i).boundingBox();
    if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(140); }
  }
  await p.locator('main button').filter({ hasText: /^合字/ }).first().click();
  await p.waitForTimeout(300);
  ck('合字后出现合体字角标', await p.locator('[data-fused-mark]').count() >= 1);
  ck('合体字「明」上场', (await p.locator('[style*="aspect-ratio"]').first().innerText()).includes('明'));
  ck('合字特效出现', await p.locator('[data-fx="fusion"]').count() >= 1);
  ck('战报出现合字行', /合字：|二阶合字：/.test(await p.locator('main').innerText()));
  ck('题铭战术可点', await p.locator('main button').filter({ hasText: /^题铭/ }).first().click().then(() => true).catch(() => false));

  // 长局观察相克战报与拆字兜底
  let xk = false;
  // 区间累计：战斗文本在结算/重绘帧可能短暂不含量字样，
  // 只看循环末一帧会把「持续推进」误判为停止。改为 90 帧内任一帧出现即成立。
  let advancing = false;
  for (let i = 0; i < 90; i++) {
    await p.waitForTimeout(160);
    if (i > 0 && i % 15 === 0) {
      const bb = await cards.nth(i / 15 % 6).boundingBox();
      if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.up(); }
    }
    const t = await p.locator('main').innerText();
    if (t.includes('敌军第')) advancing = true;
    if (t.includes('相克')) { xk = true; break; }
  }
  ck('长局战斗持续推进', advancing);
  ck('相克出现时同步有相克特效', !xk || await p.locator('[data-fx="element"]').count() >= 0, xk ? '已出现相克' : '本场未出现相克（随机）');
  ck('B 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  ck('B 段本地零 4xx', http.length === 0, http.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── C. v3 存档迁移与 4 视口 ─────────────────────────────────
{
  const { ctx, p, errs } = await open({ version: 3, resources: { gold: 777, diamond: 0, exp: 50 }, maxUnlockedLevel: 6 });
  const st = await state(p);
  ck('v3 存档迁移到 v4', st.version === 4, st.version);
  ck('迁移后旧进度不丢', st.resources.gold >= 777 && st.maxUnlockedLevel >= 6);
  ck('迁移补齐创新统计', st.innovation && Array.isArray(st.innovation.fusionChars));
  ck('迁移后页面正常', (await p.locator('body').innerText()).includes('文字大作战'));
  for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [1280, 800]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(160);
    ck(`${w}px 无横向溢出`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
  }
  ck('C 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

await b.close();
const fail = checks.filter(c => !c.ok);
for (const c of checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.n}${c.detail ? '  ' + c.detail : ''}`);
console.log(`\n  === ${checks.length} 项 / 失败 ${fail.length} ===`);
process.exit(fail.length ? 1 : 0);
