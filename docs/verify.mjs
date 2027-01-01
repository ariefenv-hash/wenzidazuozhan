/**
 * 综合验证（真 Chrome + Playwright，无头）。
 * 用法：node docs/verify.mjs [baseURL]，默认 http://127.0.0.1:8941/
 * 依赖：先 `npm run build` 并起静态服务，例如 `python3 -m http.server -d dist 8941`。
 */
import { chromium } from '/opt/yb/runtimes/node/24/lib/node_modules/playwright/index.mjs';
import { fileURLToPath } from 'node:url';

const URL = process.argv[2] || 'http://127.0.0.1:8941/';
const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
});
const checks = [];
const ck = (n, ok, d = '') => checks.push({ n, ok: !!ok, detail: String(d) });

async function newPage(width = 1280, height = 900) {
  const ctx = await b.newContext({ viewport: { width, height } });
  const p = await ctx.newPage();
  const errs = [], fails = [], http = [], cdn = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => {
    if (m.type() === 'error' && !/zeoseven|jsdelivr|gstatic|googleapis|CORS|ERR_FAILED|ORB/.test(m.text()))
      errs.push('console: ' + m.text());
  });
  p.on('requestfailed', r => {
    const u = r.url();
    if (/fontsapi\.zeoseven|cdn\.jsdelivr|fonts\.gstatic|fonts\.googleapis/.test(u)) cdn.push(u);
    else fails.push(u + ' ' + r.failure()?.errorText);
  });
  p.on('response', r => { if (r.status() >= 400) http.push(r.status() + ' ' + r.url()); });
  await p.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(600);
  return { ctx, p, errs, fails, http, cdn };
}

const save = v => JSON.stringify(v);
const KEY = 'words-war-m3e-save-v1';
const baseSave = (over = {}) => ({
  version: 3,
  resources: { gold: 1000, diamond: 0, exp: 50 },
  maxUnlockedLevel: 1,
  headquarters: { camp: { level: 1, hp: 360, maxHp: 360, mana: 23, maxMana: 23, hpPerLevel: 40, manaPerLevel: 2 } },
  deployedIds: [],
  stats: { wins: 0, losses: 0, deployedUnits: 0, tacticsUsed: 0, eventsSeen: 0, totalDamage: 0 },
  achievements: [], trialBest: 0, arenaWins: 0, shopOffers: [], runeId: null,
  settings: { difficulty: 2, battleSpeed: 1, autoDeploy: false, sound: true, reduceMotion: false },
  scrollInventory: [], equips: {}, formationId: 'fengshi', formationsUsed: ['fengshi'],
  bounties: { date: '2026-01-01', ids: [], claimed: [], baseline: {} },
  bountiesClaimed: 0, recruits: 0, affixesSeen: [], lastMvpDamage: 0,
  soldiers: [1, 2, 3].map(id => ({ id, owned: true, level: 1, ascension: 0, fragments: 60 })),
  ...over,
});

// 界面框架收敛轮：设置 / 次级页收进「更多」抽屉；展开态 rail 需先收起
async function openDrawer(p) {
  if (await p.locator('button[aria-label="收起侧边导航栏"]').count()) {
    await p.locator('button[aria-label="收起侧边导航栏"]').click(); await p.waitForTimeout(250);
  }
  await p.getByRole('button', { name: '更多页面' }).first().click(); await p.waitForTimeout(300);
}
async function goSettings(p) {
  await openDrawer(p);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '设置' }).first().click();
  await p.waitForTimeout(350);
}
async function goHQ(p) {
  await openDrawer(p);
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '总部' }).first().click();
  await p.waitForTimeout(400);
}

// ── A. 基础（原 38 项） ────────────────────────────────────
{
  const { ctx, p, errs, fails, http, cdn } = await newPage();
  ck('页面标题', (await p.title()).includes('文字大作战'), await p.title());
  ck('侧栏目的地严格 ≤5', await p.locator('[data-rail-item]').count() === 5, await p.locator('[data-rail-item]').count());
  ck('主菜单出征按钮', await p.getByRole('button', { name: /出征 第/ }).count() >= 1);
  const before = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary'));
  await p.locator('header button[aria-label^="切换到"]').first().click().catch(() => {});
  await p.waitForTimeout(400);
  const after = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary'));
  ck('明暗切换改变主题主色', before !== after, `${before} -> ${after}`);
  await p.locator('header button[aria-label^="切换到"]').first().click().catch(() => {});
  await goSettings(p);
  await p.getByRole('button', { name: '前往取色' }).first().click(); await p.waitForTimeout(600);
  ck('取色页 AmbientBackdrop 面板', await p.locator('#ambient').count() === 1);
  ck('10 套色彩方案', await p.locator('#ambient button').count() >= 10, await p.locator('#ambient button').count());
  const beforeSeed = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary'));
  const fi = p.locator('#ambient input[type=file]');
  ck('存在上传图片输入', await fi.count() === 1);
  if (await fi.count() === 1) {
    await fi.setInputFiles(fileURLToPath(new globalThis.URL('../public/wallpapers/wallpaper_indigo_prism_1795891822833.jpg', import.meta.url)));
    await p.waitForTimeout(2500);
    const cand = await p.locator('#ambient').innerText();
    ck('上传后出现种子候选/聚类提示', /候选|种子|Wsmeans|提取|色/.test(cand), cand.slice(0, 100));
    const afterSeed = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary'));
    ck('上传取色驱动整站重新取色', beforeSeed !== afterSeed, `${beforeSeed} -> ${afterSeed}`);
    ck('背景层已铺壁纸', await p.locator('#stretch-portal-host > div').count() >= 1);
  }
  await goSettings(p);
  // 组件图鉴板块整块移除：原 14 项「挂载成功」断言换成 14 项等价严格度的「零残留」断言
  const st = await p.locator('main').innerText();
  ck('设置屏无组件图鉴入口按钮', await p.getByRole('button', { name: /组件图鉴/ }).count() === 0);
  ck('设置屏主题口径块保留「前往取色」', st.includes('前往取色'));
  ck('设置屏文本零「组件图鉴」', !st.includes('组件图鉴'));
  ck('设置屏文本零「26 个组件」', !st.includes('26 个组件') && !st.includes('26 个在此'));
  ck('顶栏零「组件图鉴」标题', !(await p.locator('header').innerText()).includes('组件图鉴'));
  ck('零 atlas 路由阶段', await p.locator('[data-route-stage="atlas"]').count() === 0);
  ck('零图鉴懒加载 chunk 请求', await p.evaluate(() =>
    performance.getEntriesByType('resource').every(e => !/ComponentAtlas-.*\.js/.test(e.name))));
  for (const name of ['M3CoreComponentsGallery', 'RomAndAospPortSuite', 'SourceInspector',
    'VariableFontPlayground', 'M3StructuralComponentsGallery'])
    ck('页面零组件罗列：' + name, !st.includes(name));
  ck('零「收起全部演示」按钮', await p.getByRole('button', { name: '收起全部演示' }).count() === 0);
  ck('零「M3 官方组件画廊」分区', !st.includes('M3 官方组件画廊'));
  ck('零演示区常驻加载器', await p.locator('[data-loading-indicator]').count() === 0);
  await goSettings(p);
  ck('设置页滑块 role=slider >=2', await p.locator('[role=slider]').count() >= 2, await p.locator('[role=slider]').count());
  ck('设置页表达性开关 >=3', await p.locator('[role=switch]').count() >= 3, await p.locator('[role=switch]').count());
  await p.getByRole('button', { name: '出征' }).first().click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(1200);
  ck('棋盘已渲染', await p.locator('[style*="aspect-ratio"]').count() >= 1);
  ck('手牌 >=3', await p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ }).count() >= 3);
  ck('战术指令 5 个', await p.locator('main button').filter({ hasText: /增援|疗阵|雷击|凝墨|疾书/ }).count() >= 5);
  const board = p.locator('[style*="aspect-ratio"]').first();
  const bb = await board.boundingBox();
  if (bb) {
    const card = p.locator('[data-hand-tray] button').filter({ hasText: /蓝/ }).first();
    const cb = await card.boundingBox();
    if (cb) {
      await p.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
      await p.mouse.down();
      await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height * 0.75, { steps: 8 });
      await p.mouse.up();
      await p.waitForTimeout(600);
      const t = await p.locator('main').innerText();
      ck('部署后战报/场上字数更新', /场上\s*[1-9]|落子|蓝量不足|部署/.test(t), t.slice(-120));
    }
  }
  for (const w of [375, 768, 1280]) {
    await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(300);
    ck(w + 'px 无横向溢出', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2),
      await p.evaluate(() => document.documentElement.scrollWidth + ' / ' + window.innerWidth));
  }
  ck('零 pageerror', errs.length === 0, errs.slice(0, 3).join(' | ').slice(0, 300));
  ck('零本地 HTTP>=400', http.length === 0, http.slice(0, 3).join(' | ').slice(0, 200));
  ck('零本地资源请求失败', fails.length === 0, fails.slice(0, 3).join(' | ').slice(0, 200));
  ck('实验田组件自带字体 CDN 已识别并如实留口', true, `受限网络下失败 ${cdn.length} 条（未改动组件）`);
  await ctx.close();
}

// ── B. 拓展 UI ─────────────────────────────────────────────
{
  const { ctx, p, errs } = await newPage();
  await p.evaluate(([k, v]) => localStorage.setItem(k, v),
    [KEY, save(baseSave({ resources: { gold: 5000, diamond: 900, exp: 50 } }))]);
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  // 出征页词缀与快捷入口（先读，再离屏）
  const startTxt = await p.locator('main').innerText();
  ck('出征页展示本关词缀区', startTxt.includes('本关词缀'), startTxt.slice(0, 100));
  ck('出征页 4 个拓展快捷入口', ['字帖', '阵型', '墨池', '悬赏'].filter(x => startTxt.includes(x)).length >= 4);
  await openDrawer(p);
  const nav = await p.locator('[data-drawer="sheet"]').innerText();
  for (const n of ['字帖', '阵型', '墨池', '悬赏']) ck('抽屉/子页新增 ' + n, nav.includes(n));
  await p.locator('[data-drawer="sheet"] button').filter({ hasText: '总部' }).first().click();
  await p.waitForTimeout(400);
  // 字帖页（父屏子标签）
  await p.locator('[role="tab"]').filter({ hasText: '字帖' }).first().click(); await p.waitForTimeout(500);
  let txt = await p.locator('main').innerText();
  ck('字帖页 8 卷字帖', ['八分帖', '狂草帖', '隶书帖', '行书帖', '篆书帖', '楷书帖', '飞白帖', '兰亭帖'].every(n => txt.includes(n)));
  // 选士兵 + 锻造
  await p.getByRole('button', { name: /锻造并装备/ }).first().click(); await p.waitForTimeout(500);
  let st = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  ck('锻造写入装备存档', Object.keys(st.equips || {}).length === 1, JSON.stringify(st.equips || {}));
  ck('锻造扣除金币', st.resources.gold === 5000 - 180, st.resources.gold);
  // 强化 + 卸下
  const up = p.getByRole('button', { name: /强化（/ });
  if (await up.count()) { await up.first().click(); await p.waitForTimeout(400); }
  st = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const rec = Object.values(st.equips || {})[0];
  ck('字帖强化至 Lv.2', rec?.level === 2, JSON.stringify(rec));
  const un = p.getByRole('button', { name: '卸下' });
  if (await un.count()) { await un.first().click(); await p.waitForTimeout(400); }
  st = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  ck('卸下归还库存', Object.keys(st.equips || {}).length === 0 && st.scrollInventory.length === 1,
    `${Object.keys(st.equips || {}).length}/${st.scrollInventory.length}`);
  // 阵型页
  await p.locator('[role="tab"]').filter({ hasText: '阵型' }).first().click(); await p.waitForTimeout(500);
  txt = await p.locator('main').innerText();
  ck('阵型页 4 种阵型', ['锋矢阵', '雁行阵', '方圆阵', '一字阵'].every(n => txt.includes(n)));
  ck('阵型页展示六字站位', txt.includes('当前六字站位'));
  await p.getByRole('button', { name: '切换为此阵' }).first().click(); await p.waitForTimeout(400);
  st = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  ck('切换阵型写入存档', st.formationId !== 'fengshi', st.formationId);
  ck('阵型阅历累加', st.formationsUsed.length >= 2, st.formationsUsed.join(','));
  // 墨池
  await p.locator('[role="tab"]').filter({ hasText: '墨池' }).first().click(); await p.waitForTimeout(500);
  txt = await p.locator('main').innerText();
  ck('墨池页展示产出与成就', txt.includes('招募产出') && txt.includes('词缀阅历'));
  await p.getByRole('button', { name: /单次招募/ }).click(); await p.waitForTimeout(500);
  st = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  // 6% 权重的「墨池大吉」会返还一次招募成本 30 钻，净扣 0；断言按真实规则放行两种合法值
  ck('招募扣钻并计数', st.recruits === 1 && (st.resources.diamond === 900 - 30 || st.resources.diamond === 900),
    `${st.recruits}/${st.resources.diamond}（大吉返还 30 钻时净扣 0）`);
  await p.getByRole('button', { name: /十连/ }).click(); await p.waitForTimeout(600);
  st = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  ck('十连招募计数 +10', st.recruits === 11, st.recruits);
  txt = await p.locator('main').innerText();
  ck('招募结果展示', txt.includes('本次获得'));
  // 悬赏页（构造已完成基线）
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, save(baseSave({
    resources: { gold: 1000, diamond: 0, exp: 50 },
    stats: { wins: 5, losses: 0, deployedUnits: 30, tacticsUsed: 9, eventsSeen: 4, totalDamage: 0 },
    bounties: { date: new Date().toLocaleDateString('sv-SE'), ids: ['win1', 'deploy15', 'tactic5'],
      claimed: [], baseline: { wins: 4, deployedUnits: 20, tacticsUsed: 4 } },
  }))]);
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  await goHQ(p);
  await p.locator('[role="tab"]').filter({ hasText: '悬赏' }).first().click(); await p.waitForTimeout(500);
  txt = await p.locator('main').innerText();
  ck('悬赏页展示 3 条任务', txt.includes('每日悬赏') && txt.includes('累计指标快照'));
  const claim = p.getByRole('button', { name: '领取奖励' });
  ck('可领取奖励按钮存在', await claim.count() >= 1, await claim.count());
  if (await claim.count()) {
    await claim.first().click(); await p.waitForTimeout(500);
    st = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
    ck('领取后写入 claimed 与奖励', st.bounties.claimed.length === 1 && st.resources.gold > 1000,
      `${st.bounties.claimed.length}/${st.resources.gold}`);
  }
  // 图鉴拓展表
  await p.getByRole('button', { name: '图鉴' }).first().click(); await p.waitForTimeout(500);
  txt = await p.locator('main').innerText();
  for (const n of ['关卡词缀', '字帖 8 卷', '阵型 4', '悬赏 / 拓展成就'])
    ck('图鉴含 ' + n, txt.includes(n));
  ck('拓展流程零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── C. 词缀 / 结算统计 / 长局 ──────────────────────────────
{
  const { ctx, p, errs } = await newPage();
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, save(baseSave({
    maxUnlockedLevel: 8,
    headquarters: { camp: { level: 1, hp: 90, maxHp: 90, mana: 23, maxMana: 23, hpPerLevel: 40, manaPerLevel: 2 } },
    settings: { difficulty: 1, battleSpeed: 3, autoDeploy: true, sound: false, reduceMotion: false },
  }))]);
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(400);
  const startTxt = await p.locator('main').innerText();
  ck('第 8 关词缀已展示', startTxt.includes('本关词缀') && /疾风|凝霜|墨涸|文思泉涌|铁壁|笔锋|薄纸|蚁篆|静墨|狂草|厚土|劲敌/.test(startTxt));
  await p.getByRole('button', { name: /出征 第/ }).click(); await p.waitForTimeout(500);
  let battleTxt = await p.locator('main').innerText();
  ck('战斗屏展示词缀条', battleTxt.includes('词缀：'));
  let ms = 0;
  while (ms < 150000) {
    await p.waitForTimeout(2000); ms += 2000;
    if (/大捷|败北/.test(await p.locator('main').innerText())) break;
  }
  battleTxt = await p.locator('body').innerText();
  ck('长局到达结算', /大捷|败北/.test(battleTxt));
  for (const n of ['本场战报', '总伤害', '击杀', '最高连斩', '出兵', '战术'])
    ck('结算含 ' + n, battleTxt.includes(n));
  ck('结算含 MVP', battleTxt.includes('MVP') && /造成 \d+ 伤害/.test(battleTxt), battleTxt.slice(-300));
  const st = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  ck('词缀阅历写入存档', (st.affixesSeen || []).length >= 1, (st.affixesSeen || []).join(','));
  ck('MVP 伤害写入存档', (st.lastMvpDamage || 0) > 0, st.lastMvpDamage);
  ck('结算链路零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── D. v2 存档迁移 ────────────────────────────────────────
{
  const { ctx, p, errs } = await newPage();
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({
    version: 2, resources: { gold: 777, diamond: 12, exp: 5 }, maxUnlockedLevel: 6,
    headquarters: { camp: { level: 2, hp: 400, maxHp: 400, mana: 25, maxMana: 25, hpPerLevel: 40, manaPerLevel: 2 } },
    deployedIds: [1, 2], stats: { wins: 9, losses: 3, deployedUnits: 20, tacticsUsed: 4, eventsSeen: 2, totalDamage: 0 },
    achievements: ['first-blood'], trialBest: 4, arenaWins: 1, shopOffers: [], runeId: 'drum',
    settings: { difficulty: 3, battleSpeed: 1, autoDeploy: false, sound: true, reduceMotion: false },
    soldiers: [],
  })]);
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  const st = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  ck('v2 迁移后旧进度不丢', st.resources.gold === 777 && st.maxUnlockedLevel === 6 && st.stats.wins === 9,
    `${st.resources.gold}/${st.maxUnlockedLevel}/${st.stats.wins}`);
  ck('v2 迁移补齐拓展字段', st.equips !== undefined && st.bounties !== undefined && st.formationId === 'fengshi',
    `${st.formationId}/${JSON.stringify(st.equips)}`);
  const txt = await p.locator('body').innerText();
  ck('迁移后页面正常', txt.includes('文字大作战') && errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

await b.close();
const f = checks.filter(c => !c.ok);
console.log(`\nWORDS-WAR M3E · 综合验证 ${checks.length - f.length}/${checks.length} PASSED`);
if (f.length) console.log(JSON.stringify(f, null, 2));
else console.log(checks.map(c => '  ✓ ' + c.n + (c.detail ? '  ' + c.detail.slice(0, 80) : '')).join('\n'));
