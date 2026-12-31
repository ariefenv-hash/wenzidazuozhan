/**
 * 机制深耕 · 浏览器专项（真 Chrome + Playwright）
 * 用法：node docs/verify-mechanics-depth.mjs [baseURL]
 * 覆盖：偏旁连横 / 笔势 / 合体字档案 / 结构亲和 / 相生链长的 UI 与实战消费，
 *       HUD 四项、手牌笔画角标、成势战报与特效、图鉴全表、出征页提示、存档迁移、
 *       4 视口零溢出零 pageerror。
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

// 手牌按笔画 3/4/5/6/7/8 递增，可连续成势
const STROKE_HAND = [3, 17, 5, 8, 12, 2]; // 弓3 / 木4 / 奴5 / 师6 / 医7 / 卒8
const save = (over = {}) => ({
  version: 4,
  resources: { gold: 99999, diamond: 9999, exp: 999 },
  maxUnlockedLevel: 1,
  headquarters: { camp: { level: 1, hp: 3600, maxHp: 3600, mana: 200, maxMana: 200, hpPerLevel: 40, manaPerLevel: 2 } },
  deployedIds: STROKE_HAND,
  stats: { wins: 0, losses: 0, deployedUnits: 0, tacticsUsed: 0, eventsSeen: 0, totalDamage: 0 },
  achievements: [], trialBest: 0, arenaWins: 0, shopOffers: [], runeId: null,
  settings: { difficulty: 2, battleSpeed: 2, autoDeploy: false, sound: false, reduceMotion: false },
  scrollInventory: [], equips: {}, formationId: 'fengshi', formationsUsed: ['fengshi'],
  bounties: { date: '2026-01-01', ids: [], claimed: [], baseline: {} },
  bountiesClaimed: 0, recruits: 0, affixesSeen: [], lastMvpDamage: 0,
  innovation: { fusions: 0, fusionChars: [], terrainsSeen: [], elementalStrikes: 0,
    radicalBest: 0, generateBest: 0, tempoChains: 0 },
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

// ── A. 出征页 / 图鉴 / 辅助窗格 ────────────────────────────
{
  const { ctx, p, errs, http } = await open();
  const start = await p.locator('main').innerText();
  ck('出征页含九宫地形与本关词缀', start.includes('九宫地形') && start.includes('本关词缀'));
  // 升级版把口径收进 InfoButton → toast，逐项点开读真实文案
  await p.getByRole('button', { name: '九宫地形说明' }).click(); await p.waitForTimeout(220);
  const terrainToast = await p.locator('[data-toast-stage]').innerText().catch(() => '');
  ck('出征页有笔势/连横提示', terrainToast.includes('落子按笔画连续递增或递减 3 次成笔势')
    && terrainToast.includes('同部首相邻连横可叠伤害'), terrainToast.slice(0, 90));

  await p.getByRole('button', { name: '图鉴' }).first().click(); await p.waitForTimeout(450);
  const codex = await p.locator('main').innerText();
  ck('图鉴有偏旁连横面板', codex.includes('偏旁连横') && codex.includes('每字 +8%')
    && codex.includes('上限 3 段'));
  ck('图鉴有笔势面板', codex.includes('笔画笔势') && codex.includes('连落 3 次')
    && codex.includes('行笔加速') && codex.includes('收锋增伤'));
  ck('图鉴有合体字档案 15 字（含二阶破境 4 字）', codex.includes('合体字档案 15 字')
    && ['明', '林', '炎', '昌', '沐', '江', '杠', '杲', '杳', '炅', '朋',
      '森', '焱', '晶', '焚'].every(c => codex.includes(c)));
  await p.getByRole('button', { name: '合体字说明' }).click(); await p.waitForTimeout(220);
  const glyphToast = await p.locator('[data-toast-stage]').innerText().catch(() => '');
  ck('图鉴说明合体字档案用途', glyphToast.includes('合体字自带五行、结构与部首')
    && glyphToast.includes('同旁链'), glyphToast.slice(0, 90));
  await p.getByRole('button', { name: '地形规则' }).click(); await p.waitForTimeout(220);
  const fitToast = await p.locator('[data-toast-stage]').innerText().catch(() => '');
  ck('图鉴结构亲和口径', fitToast.includes('字形结构对上地形亲和时攻击再 ×1.06'), fitToast.slice(0, 90));
  await p.getByRole('button', { name: '五行规则' }).click(); await p.waitForTimeout(220);
  const wxToast = await p.locator('[data-toast-stage]').innerText().catch(() => '');
  ck('图鉴相生链长按链长', wxToast.includes('相生链每多一字 +8%') && wxToast.includes('最多 3 段'),
    wxToast.slice(0, 90));
  ck('字理阅历含三项新统计', codex.includes('最长同旁') && codex.includes('成势'));
  ck('A 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  ck('A 段本地零 4xx', http.length === 0, http.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── B. 战斗屏：HUD / 笔画角标 / 成势实战 ────────────────────
{
  const { ctx, p, errs, http } = await open();
  await p.getByRole('button', { name: /出征 第/ }).first().click();
  await p.waitForTimeout(700);
  const battle = await p.locator('main').innerText();
  ck('战斗屏机制 HUD 四项', await p.locator('[data-mechanics-hud]').count() === 1
    && await p.locator('[data-tempo-hud]').count() === 1
    && await p.locator('[data-radical-hud]').count() === 1
    && await p.locator('[data-generate-hud]').count() === 1, battle.slice(0, 100));
  ck('HUD 初始读数为 0/3', (await p.locator('[data-tempo-hud]').innerText()).includes('0/3')
    && (await p.locator('[data-radical-hud]').innerText()).includes('同旁 0 字'));
  const badges = await p.locator('[data-stroke-badge]').allInnerTexts();
  ck('手牌 6 张均有笔画角标', badges.length === 6, badges.join(' '));
  ck('角标按 3/4/5/6/7/8 画递增', badges.map(t => parseInt(t, 10)).join(',') === '3,4,5,6,7,8', badges.join(' '));

  // 键盘 Enter 快速落子：统一出口，按手牌顺序递增笔画
  const cards = p.locator('button[aria-label*="轻点或回车快速落子"]');
  for (let i = 0; i < 3; i++) {
    await cards.nth(i).focus();
    await cards.nth(i).press('Enter');
    await p.waitForTimeout(160);
  }
  const after = await p.locator('main').innerText();
  ck('三连落子成势写入战报', after.includes('笔势（行笔 ×3）成势'), after.slice(0, 160));
  ck('HUD 显示已成势 1', (await p.locator('[data-tempo-hud]').innerText()).includes('（成势 1）'));
  ck('成势特效真实出现', await p.locator('[data-fx="tempo"]').count() >= 1,
    'tempo fx=' + await p.locator('[data-fx="tempo"]').count());
  // 拖拽时 HUD 应显示落点地形与结构亲和（真实读 terrainAt / glyphOf）
  const dragCard = p.locator('button[aria-label*="轻点或回车快速落子"]').first();
  const cbox = await dragCard.boundingBox();
  const board = await p.locator('[style*="aspect-ratio"]').first().boundingBox();
  if (cbox && board) {
    await p.mouse.move(cbox.x + cbox.width / 2, cbox.y + cbox.height / 2);
    await p.mouse.down();
    await p.mouse.move(board.x + board.width * 0.4, board.y + board.height * 0.72, { steps: 5 });
    await p.waitForTimeout(120);
    const label = await p.locator('[data-drop-terrain]').innerText().catch(() => '');
    ck('拖拽中 HUD 显示落点地形', /落点：(墨池|竹简|烽火|金石|沙盘|高地)/.test(label), label);
    await p.mouse.up(); await p.waitForTimeout(140);
    ck('松手后落点地形角标清除', await p.locator('[data-drop-terrain]').count() === 0);
  }
  ck('B 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  ck('B 段本地零 4xx', http.length === 0, http.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── C. 存档迁移：v3 老档补齐三项统计 ────────────────────────
{
  const { ctx, p, errs } = await open({ version: 3, innovation: undefined });
  const st = await state(p);
  ck('v3 迁移到 v4 且补齐三项', st.version === 4 && st.innovation.radicalBest === 0
    && st.innovation.generateBest === 0 && st.innovation.tempoChains === 0, JSON.stringify(st.innovation));
  ck('迁移后页面正常', (await p.locator('body').innerText()).includes('文字大作战'));
  ck('C 段零 pageerror', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── D. 4 视口：无横向溢出、HUD 可达 ────────────────────────
for (const v of [{ width: 390, height: 844 }, { width: 768, height: 1024 },
  { width: 1280, height: 900 }, { width: 1600, height: 900 }]) {
  const { ctx, p, errs } = await open({}, v);
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ck(`视口 ${v.width} 零横向溢出`, overflow <= 1, String(overflow));
  ck(`视口 ${v.width} 零 pageerror`, errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

await b.close();
const fail = checks.filter(x => !x.ok);
console.log(`\n机制深耕 · 浏览器专项 ${checks.length - fail.length}/${checks.length} PASSED`);
if (fail.length) console.log(JSON.stringify(fail, null, 2));
process.exit(fail.length ? 1 : 0);
