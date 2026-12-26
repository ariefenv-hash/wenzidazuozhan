# 文字大作战 · M3E 版

> 由 `words-war.zip`（原「文字大作战 · 多模块版」）解压后全面重构扩充而来。
> **交互组件、设计令牌、取色引擎 100% 来自实验田 `md3e-try` 的 `drop-in/` 权威版**，
> 不改写任何组件、不新增自定义 CSS、不自造样式。

## 一句话

原版是 39 条目、纯 ESM + 手写 CSS 的 10 兵种塔防小游戏；现在是
**Vite 8 + React 19 + TS + Tailwind v4 + 实验田 M3E 组件**的 16 兵种、6 章关卡、
阵法/符文/事件/战术/成就/商店/试炼/竞技场/飞升全实装的版本，
并接入 **10 套色彩方案 + 上传图片自动分析壁纸取色**。

## 运行

```bash
npm install --legacy-peer-deps   # 实验田 inspect 口径的 package.json；npm 严格 peer 需此参数
npm run dev                      # http://localhost:3000
npm run build                    # VITE_BASE_PATH 可切子路径分发
npm run lint
node src/drop-in/verify.mjs      # 随包零依赖自检
node docs/verify.mjs             # 真浏览器 80 项综合断言（需先 build + 起静态服务）
node scripts/logic-check.cjs     # 拓展逻辑层 31 项单测（需先 tsc 编译 src/game）
```

> `--legacy-peer-deps` 的原因：`@eslint/js ^10` 的 peerOptional 要 `eslint ^10`，
> 而 `eslint ^9` 是实验田锁定的版本（bun.lock 不严格校验，npm 会 ERESOLVE）。
> **不改实验田的版本口径**，只加安装参数。

## 版本核验（用户「一定不要接入有 bug 的版本」）

| 项 | 结论 |
|---|---|
| 来源 | `ariefenv-hash/md3e-try` **main `6fd488cb`**（2026-12-20 远端树全量） |
| 一致性 | `src/drop-in/` **44/44 文件 git blob sha1 与远端 main 逐字节一致** |
| 本地副本排查 | 另两处历史副本（color-notes / lab）同样 44/44 一致，但**未采用**，只取远端 main |
| 已知旧 bug 版排除 | `inspect/src/aosp/spring.ts` 仍是预提交弹簧阻尼 0.75 的旧值；`drop-in/aosp/spring.ts` 已由 `PREDICTIVE_BACK_AOSP17` 派生为 1.0（第 40 轮修复）✅ |
| 在位修复 | 宿主无关 `publicPath`（预设壁纸 404 已修）、r43 十变体、WavyCircular 原生 Cubic 裁切、QS bounce 消费、四象限色盘、`verify.mjs` 防回归断言 |
| 自检 | `43 文件 / 149 相对 import / 39 聚合导出 / 0 悬空 / 0 别名 / 0 孤岛 · 宿主无关` |

## 技术栈（与实验田 `inspect/` 逐字一致）

`react 19` / `react-dom 19`（运行时仅此两项）· `vite 8.4` · `@vitejs/plugin-react 6.3` ·
`tailwindcss 4` + `@tailwindcss/vite 4.3` · `typescript 5` · `eslint 9` + `typescript-eslint 8.74` +
`eslint-plugin-react-hooks 7.1`。`vite.config.ts` / `tsconfig.json` / `eslint.config.mjs` 直接复制自实验田
`inspect/`，`base = process.env.VITE_BASE_PATH || '/'`，`@` 别名对齐。

## 「不自造样式」怎么落地

- **删除原版 4 份手写 CSS**（`base/battle/screens/responsive.css`）；全仓唯一 CSS 是
  `src/index.css` 的 `@import "tailwindcss"` + `@custom-variant dark` + `@theme` 字体映射（构建必需）。
- 视觉只有两类来源：**Tailwind 原子类** 与 **`M3ThemeTokens` 内联 style**，
  与实验田 drop-in 组件内部的写法完全同款。
- 颜色**不写死**：一律 `theme.primary` / `theme.onSurface` / `theme.surfaceContainerLow` 等，
  由 `resolveTheme(config, isDark)` → `buildM3Theme(seed, variant, dark)` 现场派生，
  并注入 `--md-sys-color-*`（实验田 App.tsx 口径）。
- 交互控件一律来自 drop-in：滑块 `AospExpressiveSlider`、开关 `AospExpressiveSwitch`、
  涟漪 `AospRippleSurface`、复选 `MdcCheckboxAvd`、图标 `icons/`（官方 Material Symbols）。
- 遵守实验田禁令与落地纪律：**不加渐变**、**秒开场景不常驻加载指示器**
  （`M3LoadingIndicator` 只在组件图鉴演示区出现）、**不拿演示组件当真实控件**、
  形状库不作背景拼贴、组件说明不罗列 tokens。

## 组件覆盖：26 / 26

`src/app/ComponentAtlas.tsx` 按真实 props 依次挂载全部 26 个 `components/*.tsx`：

- 原子控件 4：`AospExpressiveSlider` / `AospExpressiveSwitch` / `AospRippleSurface` / `MdcCheckboxAvd`
- M3 画廊 2 + 共享壳：`M3CoreComponentsGallery` / `M3StructuralComponentsGallery` / `m3GalleryShared`
- 表达性与形状：`ExpressiveControlsGallery` / `MaterialShapesGallery` / `SplitButtonDemo` / `MaterialButtonGroupDemo`
- 进度与加载：`LoadingIndicatorDemo` / `M3LoadingIndicator` / `WavyCircularDemo` / `WavyProgressDemo`
- 弹簧拉伸挤压：`SpringLabDemo` / `StretchOverscrollDemo` / `RowSqueezeGallery`
- 实验台曲线：`InteractiveLab` / `ComponentGallery` / `CurveAndMathPanel`
- 系统级与源码：`RomAndAospPortSuite` / `SourceInspector`
- 字体：`VariableFontPlayground` / `OnlineFontLibrary`
- **`AmbientBackdrop`** 是全站级背景/取色层，由 `App` 顶层常驻渲染一次（不重复挂载），
  顶栏「取色」页展示其完整面板。

游戏内也直接消费：设置页滑块/开关、兵力库 MDC AVD 复选、主菜单与卡片涟漪、出征页波形进度演示、
战斗屏 HUD 按 tokens 着色。

## 色彩方案 + 上传图片自动分析壁纸

由实验田 `AmbientBackdrop` 原样承载（未改一行）：

- **10 套方案**：前 4 项 A13 ThemePicker 基线（tonal_spot / spritz / vibrant / expressive）
  + 后 6 项 MCU 全量（monochromatic / rainbow / fidelity / content / fruit_salad / cmf），
  由 `THEME_STYLE_SPECS` / `STYLE_ORDER` / `buildM3Theme` 现场派生。
- **上传图片取色**：本地 canvas 64px 级降采样 → `QuantizerWsmeans` + `Score.java` 精确实现 →
  候选种子卡 → 点选即整站重新取色（含明暗两套 tokens、色板、逐角色对比度审计）。
- **模糊 / 压暗背景**：`AospExpressiveSlider` 控制，背景 `createPortal` 到
  `#stretch-portal-host`（实验田注释：置于拉伸层之外，避免 transform 破坏 fixed）。
- 3 张内置壁纸取自实验田 `gh-pages` 真源（526,909 / 899,936 / 600,074 B）。

## 第三轮拓展（本轮新增）

在原 16 兵种 / 6 章 / 阵法符文事件战术成就商店试炼竞技场之上，再加 6 个系统，
**全部落在纯逻辑层 `src/game/`，UI 仍只用 Tailwind 原子类 + theme tokens，
实验田组件一字未改、样式一行未加**：

| 系统 | 内容 | 生效位置 |
|---|---|---|
| **关卡词缀** | 12 种（疾风/凝霜/墨涸/文思泉涌/铁壁/笔锋/薄纸/蚁篆/静墨/狂草/厚土/劲敌），第 3 关起 1 条、第 7 关起 2 条，按关卡号稳定伪随机 | `affixesForLevel` → 玩家/敌方双侧 `RuneModifiers` + 5 条战场规则（铁壁墙 2 血、快波次、无事件、双事件、玻璃炮） |
| **字帖装备** | 8 卷（八分/狂草/隶书/行书/篆书/楷书/飞白/兰亭），每兵 1 帖、最高 Lv.5，锻造 / 库存装备 / 强化 / 卸下 | 词条按 `growth` 线性叠加，经 `withScrollBonus` 并入 `createUnit` 的属性计算 |
| **阵型站位** | 4 种（锋矢/雁行/方圆/一字），上阵顺序决定 6 个阵位 | `slotBonus` + `withSlotBonus`，与阵法、符文、字帖、词缀叠乘 |
| **墨池招募** | 钻石消费出口：单抽 30 钻 / 十连 260 钻，碎片 62% · 字帖 16% · 金币 16% · 大吉 6% | `rollRecruit` + `progressionExtra.recruit` |
| **每日悬赏** | 按本地日期稳定生成 3 条，6 种指标，按当日基线算进度，领奖给金币/钻石 | `initBountyState` / `bountyProgress`，启动时自动跨日刷新 |
| **战斗统计 / MVP** | 总伤害、击杀、最高连斩、出兵、战术、按兵种伤害榜与 MVP | `BattleState.metrics`，结算层展示；`lastMvpDamage` 入档 |

配套：8 项拓展成就、词缀阅历、v2→v3 存档迁移（旧进度不丢、补齐字段后立即落盘）、
图鉴新增四张全表、出征页词缀与 4 个快捷入口、兵力库详情显示字帖/阵位、
战斗屏词缀条、结算层战报与 MVP、14 项顶栏导航。

> 词缀规则举例：`iron-wall` 下我方墙由 1 血变 2 血，攻击改为逐次击碎；
> `no-events` 关闭事件、`double-events` 事件频率翻倍、`fast-waves` 敌方出兵间隔 ×0.6。
> 敌方单位不吃玩家侧装备/阵型加成，双侧 `modifiers` / `enemyModifiers` 严格分离。

## 玩法扩充清单

| 维度 | 原版 | M3E 版 |
|---|---|---|
| 兵种 | 10 | **16**（咒/医/旗/炮/隐/相），各带真实技能 |
| 关卡 | 固定第 1 关 | **6 章 / 31+ 关 / 8 个首领关**，真·关卡推进 |
| 技能与暴击 | 只展示不生效 | **全部生效**，16 条技能表接进 `resolveDamage` |
| 阵法 | 无 | **9 种羁绊**（行伍/锋线/远袭/玄门/坚壁/统御/疾行/仁心/营造） |
| 战前符文 | 无 | **6 种三选一**，可换一批 |
| 战场事件 | 无 | **6 种**，每 18 秒随机触发（甘霖/流矢/士气/墨雾/辎重/笔走龙蛇） |
| 战术指令 | 无 | **5 种**（增援/疗阵/雷击/凝墨/疾书） |
| 飞升 | `alert` 直接判胜 | **真实 ascend 模式战斗**，胜利才飞升 |
| 试炼/商店/竞技场 | 占位 | 全部实装（无尽波次 / 碎片货架 / 镜像阵容对战） |
| 成就 / 统计 / 图鉴 | 无 | **10 项成就** + 6 项统计 + 全表图鉴 |
| 存档 | 默认关 | 开启，带 v1→v2→v3 迁移（旧进度不丢、补齐即落盘） |
| 设置 | 无 | 难度 / 战斗速度 / 自动部署 / 音效（WebAudio 合成）/ 减少动效，全部真实生效 |
| 提示 | `alert` / `confirm` | M3 风格轻量 toast（Tailwind + inverseSurface tokens） |

战斗逻辑保留原版机制（墙、大本营三字、索敌优先级、严格上下左右移动、拖放出兵），
扩充部分全部落在纯逻辑层 `src/game/`，与 UI 解耦。
`skillUnlockLevel` 已下沉到战场实体 `soldierLevel`：未达等级的兵种技能（含上场触发型、
首击暴击、蓝量回复加成）一律不生效；`resolveDamage` 仍是伤害唯一出口。

## 验证（真 Chrome 153 + Playwright，无头）

**综合验证 80/80 + 拓展逻辑单测 31/31 + 原纯逻辑 11/11 + 完整长局 3 条路径全部通过**：

- **80/80 综合验证**（`node docs/verify.mjs`）：涵盖原 38 项基础断言 + 7 项懒加载/设置断言，
  以及本轮拓展 35 项：14 项导航、出征词缀与快捷入口、字帖锻造/强化/卸下全链路存档核对、
  阵型切换与阅历、墨池单次/十连扣钻计数、悬赏进度与领取、图鉴四张拓展表、
  第 8 关词缀条、长局结算战报与 MVP、词缀阅历与 MVP 伤害入档、v2 迁移不丢进度。
- **31/31 拓展逻辑单测**（`node scripts/logic-check.cjs`）：词缀稳定与双侧分离、
  引擎规则接入、字帖线性强化、阵位映射、装备+阵位真实改变单位属性、敌方不吃玩家加成、
  招募四类产出 4000 次分布、悬赏基线与封顶、拓展成就阈值。
- 11/11（原逻辑层单测）：Lv.1 跳砍不触发 / Lv.10 按 5% 触发 298 次（6000 样本）、
  3 行伍激活阵法且加成生效、符文叠加、部署半区、战术扣蓝、结算与成就。
- 完整长局：**大捷**（奖励/碎片/成就/关卡推进 +1/存档写入）、**败北**（losses +1、关卡不变）、
  **下一关**（进入第 2 关、棋盘重置、结算层消失、5 条战术就位）三条路径均跑通，零 pageerror。

`tsc --noEmit` 0 错误 · `eslint --max-warnings=0` 0 · `vite build` 成功
（首屏 439.15 kB + 图鉴按需 306.25 kB JS，46.50 kB CSS；无 >500 kB 警告）· `drop-in/verify.mjs` 全绿。

## 如实留口

1. **外部字体 CDN**：`OnlineFontLibrary` / `VariableFontPlayground` 是实验田组件自带的
   ZeoSeven / jsDelivr 字体通道，受限网络下会被 ORB/CORS 拦（本环境实测若干条）。
   按「不改写实验田组件」的要求**原样保留**，字体回退栈已就位，不影响功能。
2. **`npm install` 需 `--legacy-peer-deps`**：见上文版本核验段（未改实验田版本号）。

> 上一版的另三条留口已收口：bundle 通过 `React.lazy` 按需加载图鉴降至首屏 408 kB；
> `skillUnlockLevel` 已下沉到战场实体；完整长局的胜/败/下一关三条路径均已实跑验证。

## 目录

```
src/
├── drop-in/        实验田权威 44 文件（未改一字）
├── game/           纯逻辑层：config / soldiers / content / state / stats / progression / storage / battle/*
├── app/            App.tsx（主题+路由+AmbientBackdrop）/ ComponentAtlas.tsx / screens/*
└── index.css       仅 @import "tailwindcss" + dark variant + @theme 字体映射
public/wallpapers/  实验田 gh-pages 真源 3 张
docs/               版本核验与全量核查报告 + 真浏览器截图证据 + verify.mjs
scripts/            拓展逻辑层单测 logic-check.cjs
```
