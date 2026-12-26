# 文字大作战 · M3E 版

> 由 `words-war.zip`（原「文字大作战 · 多模块版」）解压后全面重构扩充而来。
> **交互组件、设计令牌、取色引擎 100% 来自实验田 `md3e-try` 的 `drop-in/` 权威版**，
> 不改写任何组件、不新增自定义 CSS、不自造样式。
>
> **默认配色**：宿主层把初始种子设为 `#00687A`（应用图标底层色板的 Primary 40），
> 整套 M3 roles 仍由 `buildM3Theme` 的 HCT 现场派生，`drop-in/` 一字未改。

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

## 本轮重做：主题落地 / 配色涟漪同步 / 紧凑窗口导航 / 拖拽手感

回源口径（网络）：M3 明暗使用**同一套 color roles**（primary / on-primary / surface…），
由 HCT tone 派生，暗色不是给亮色叠一层黑；`states($color)` 的涟漪/状态层颜色按传入色
与明暗取 opacity；紧凑窗口（<600dp）官方用 **Navigation Bar**（3–5 个目的地），
触摸目标建议 ≥48dp。仓库内可参考资源：实验田 drop-in 的 `hexToRgbaWave` /
`resolveAccent`（lightWave 0.24 / darkWave 0.28）、`docs/` 12 张真浏览器截图、
`docs/verify.mjs` 80 项综合断言。本轮只改宿主页，不改 drop-in 44 文件。

修掉的问题：

1. **暗色白底浅字**：主题原先只写 `--md-sys-color-*` 与根 div 的 `color`，body 背景
   仍是浏览器白；暗色下标题用 `onSurface`（浅色）落在白底上几乎不可见。现在把
   `theme.surface` 落到 body 背景、`color-scheme` 落到 documentElement、
   `theme-color` meta 随 surface 更新（原生滚动条/表单/移动端状态栏同步）。
2. **切换配色后涟漪仍是默认蓝紫**：所有游戏层 `AospRippleSurface` 都没传 `color`，
   吃的是组件内 `DEFAULT_WAVE_COLOR = {0.31,0.27,0.9,0.22}`。现在由
   `hexToRgbaWave(theme.primary, isDark ? 0.28 : 0.24)` 派生（实验田
   `resolveAccent` 的 darkWave/lightWave 口径），经 `AppCtx.rippleColor` 统一注入，
   `RButton` 与开关自身 `waveColor` 同口径；配色/明暗切换即时生效。
3. **右上角开关迷惑**：加可见「明亮 / 暗色」文字标签 + `Sun` / `Moon`，
   aria-label 改为「明亮暗色开关，当前…」。
4. **紧凑窗口排版**：桌面顶栏按「主菜单 / 进度 / 系统」分组；<1024px 隐藏顶栏导航，
   改底部 Navigation Bar（出征 / 兵力库 / 商店 / 图鉴 / 更多），「更多」抽屉按分组列出
   全部 14 个页面。导航项 ≥48px、安全区 `env(safe-area-inset-bottom)`、
   `WebkitTapHighlightColor: transparent`、`touchAction: manipulation`。
5. **拖放实际不生效 + 移动端手感**：旧实现在卡片上 `setPointerCapture`，后续
   `pointermove/up` 全被卡片吞掉，board 处理器永远收不到（ghost 不跟随、落子不触发）。
   改为卡片 `touch-action:none` + window 级 pointer 流：ghost 跟随触点、我方半区高亮、
   落点合法性即时反馈、越界/取消手势清理；新增**轻点快速落子**（不必精准拖动），
   手牌横向滚动、卡片 72×72、按下缩放反馈。

新增 `docs/verify-ui-round.mjs` 专项（主题令牌/对比度/涟漪 canvas 像素/明亮标签/
底部导航与抽屉/48dp/拖拽与轻点落子/4 视口溢出/零 pageerror）；`docs/verify.mjs`
的明暗选择器同步为新的 aria-label。

## 字体装点：在线字体 · 多样混搭（文字游戏专属）

> 用户口径「如果朱雀仿宋之类的字体能够在线上调用了的话使用它来作为装饰，选择要多样混搭」。

### 能不能在线调用：能，已实测

| 通道 | 地址 | 沙盒实测 |
|---|---|---|
| 朱雀仿宋（主） | `cdn.jsdelivr.net/npm/@free-fonts/zhuque-fangsong@1.0.0/zhuque-fangsong.css` | **200** |
| 霞鹜文楷 | `cdn.jsdelivr.net/npm/lxgw-wenkai-webfont@1.7.0/style.css` | **200** |
| Google Fonts 9 款 | `fonts.googleapis.com/css2?…`（龙藏、刘建毛草、志莽行书、马善政、DotGothic16、Rampart One、Train One、Yuji Syuku、Google Sans Code） | **200** |
| ZeoSeven 增强 6 款 | `fontsapi.zeoseven.com/{7,309,440,175,122,253}/main/result.css`（朱雀仿宋 technical preview / 京华老宋 / 汇文仿宋 / 猫啃网风雅宋 / 沐瑶软笔 / Jason 手写） | 沙盒出口策略 403，线上可用时自动加入 |

- **授权**：朱雀仿宋 v0.212 与霞鹜文楷、Google Fonts 各款均 **SIL OFL 1.1**，明确允许
  网页 WebFont 嵌入与免费商用；ZeoSeven FontsAPI 是公开免费商用字体 CDN。
- **分片按需**：朱雀仿宋 CSS 含 **187 个 256 码位 `unicode-range` 分片**，
  浏览器只下载页面实际用到的块，不拖慢秒开。
- 仓内参考：`src/drop-in/components/OnlineFontLibrary.tsx` 的 `ONLINE_FONTS` 清单
  （朱雀仿宋 = ZeoSeven id 7，家族名带 `(technical preview)`），与
  ZeoSeven Fonts API 官方文档 `zsft.zeoseven.com/docs/fontsapi/use`。

### 条件式使用（正是「如果……的话」）

`src/app/decorFonts.ts` 的 `useDecorFonts()`：按需注入 `<link data-decor-font>` →
`document.fonts.load()` 真探测就绪 → **只有已就绪字体才进入 font-family 栈**，
未就绪自动回退系统字体（宋 / 楷 / 等宽按角色分配）。CDN 全被拦时页面照常可用、零 pageerror。
设置页可一键「关闭装点」，预设写 `localStorage`，刷新保持。

### 3 套混搭 × 7 个装饰角色

只装点「字即画面」的位置，**正文、导航、按钮仍走系统字体**（可读、不闪）：

| 角色 | 落点 | 仿宋书卷 | 楷行墨韵 | 金石篆意 |
|---|---|---|---|---|
| 品牌 | 顶栏「文字大作战」/ 圆字 | 朱雀仿宋 | 龙藏 | 京华老宋 |
| 标题 | 各页 `Title` | 朱雀仿宋 / 京华老宋 | 志莽行书 | 猫啃网风雅宋 |
| 题铭 | 副标题 / 章节题记 / footer | 霞鹜文楷 | 马善政 | Yuji Syuku |
| 汉字兵种 | 手牌大字 / 棋盘单字 / 兵力库大字 | 霞鹜文楷 | 沐瑶软笔 | Train One |
| 数值 | 蓝量 / 关卡 / 统计 | Google Sans Code | DotGothic16 | DotGothic16 |
| 印章短标签 | 徽章极短文本 | Yuji Syuku | Rampart One | Train One |
| 等宽 | 战报 / 日志 | Google Sans Code | 霞鹜文楷 Mono | Google Sans Code |

设置页「字体装点」面板可直接切换 3 套 + 关闭，并用同一句话按 6 个角色实时预览混搭效果。
**零自造 CSS 规则**：`@font-face` 全由官方样式表提供，宿主页只用内联 `fontFamily` 消费；
`src/drop-in/` 44 文件逐位未改。

## 战斗特效：发箭等（观察式，不改逻辑层）

> 用户口径「加特效，比如发箭等」。文字游戏的战场本来只有圆点汉字在瞬移，
> 攻击是 `stepBattle` 里**瞬时结算**的，引擎没有投射物实体。本轮加的是
> **真实攻击的可视化**，不是另造一套会改伤害/时序的模拟。

### 怎么知道「这一帧真的有人发箭了」

`src/app/battleFx.ts` 在渲染层挂在**战斗引擎既有那一条 rAF** 上，纯观察：

- `attackCooldown` 由 ≤0 跃迁到 >0 == 本帧发生一次真实攻击（`moveUnit` 的结算特征）；
- 目标坐标取**上一帧缓存**的 `targetUnit / targetWall / targetBaseIndex` 快照
  （攻击结算可能当场清空目标字段，故必须用快照）；
- 伤害数字 / 暴击 / 技能名从**同帧新增的战报行**里按 `我·兵` / `敌·兵` 前缀匹配，
  不编数值；暴击与技能另有短标签（用装饰字体的「印章」角色）。

**不改 `src/game/` 任何一行，不改 `src/drop-in/` 44 文件；不新增 rAF、不定义 CSS
规则 / keyframes / Canvas**——推进用 `performance.now()`，渲染全是内联 style 的
`transform / opacity / boxShadow`，外加一层 `viewBox="0 0 100 100"` 的 SVG 箭道线
（`non-scaling-stroke`）。

### 10 种形态，按兵种武器分流

| 形态 | 兵种（武器） | 表现 |
|---|---|---|
| 发箭 `arrow` | 弓（w-gong） | 32px 箭杆 + 三角箭头 + 两点拖尾 + 出膛闪光 + 命中环 |
| 法术弹 `bolt` | 营 / 咒 / 相（w-fazhang） | 光晕圆点 + 拖尾 + 命中环 |
| 枪弹 `bullet` | 司（w-qiang） | 小弹丸 + 短拖尾 |
| 炮弹 `shell` | 炮（w-chui，远程） | 大光晕 + 52px 冲击环 |
| 突刺 `thrust` | 奴 / 旗（w-mao） | 短矛光条 |
| 柔光 `aura` | 医 等辅助 | 空心光环 |
| 斩击 `slash` | 近战（刀/剑/斧/盾/锤） | 目标点 45° 斜光 |
| 伤害飘字 `dmg` | 全部 | `-N` 上飘淡出，暴击放大加 `!`，数值来自战报 |
| 短标签 `label` | 暴击 / 技能 | `〔技能名〕` 或「暴击」，用装饰字体 |
| 落字 / 战术环 `deploy` `tactic` | 部署 / 战术 | 扩散光环 |

所有飞行形态共用 **SVG 箭道轨迹线**，从发射点拉到当前弹头，一眼看得出"谁在射谁"。

### 手感与克制

- 特效层 `pointer-events:none`，**不拦拖放 / 轻点落子**；数量封顶 110，避免群体战堆积。
- 颜色只取 `M3ThemeTokens`（我方 primary / 敌方 secondary / 暴击 tertiary），
  **明暗与配色方案切换自动跟随**；飘字用装饰字体的「数值」角色。
- 设置页「战斗特效」开关（`localStorage` 持久化）；**「减少动效」开启时自动全关**。
- 遵守实验田禁令：无形状库背景拼贴、无常驻加载指示器、无 rAF 形变循环。

**如实留口**：引擎伤害是瞬时结算，箭矢飞行是视觉延时，**弹头抵达画面与战报扣血
不严格同帧**，这是"观察式特效"的固有取舍；战报文本去重匹配时，同帧完全重复的
攻击行可能漏掉飘字，但特效本身不受影响。

## 自适应排版 · 安卓应用布局口径

> 用户口径「重新找一下安卓应用排版相关内容，找得深一些；底栏平板是在左侧，手机集成在下方」。
> 先做深度考证（`docs/安卓应用排版与自适应导航考证.md`），再按官方断点落地。

### 依据（实拉源码）

`androidx-main` 的 `NavigationSuiteScaffoldDefaults`：

```kotlin
// calculateFromAdaptiveInfo
if (isTabletop || minHeight == Compact || minWidth == Compact) NavigationBar
else NavigationRail
// navigationSuiteType（M3E 推荐）
if (minWidth == Compact) ShortNavigationBarCompact
else if (isTabletop || minHeight == Compact) ShortNavigationBarMedium
else WideNavigationRailCollapsed
```

即：**宽度 Compact(<600dp) 或高度 Compact(<480dp) → 底部 Navigation Bar；其余 → 左侧 Navigation Rail**。
窗口大小类别由**应用可用窗口**决定，官方明确不适用于 `isTablet` 逻辑。
Views 侧官方示例同口径：`layout/` 底栏 → `layout-w600dp/` `NavigationRailView` 贴 start → `layout-w1240dp/` 抽屉。
M3E 2025-05 后 navigation drawer 不再推荐，改用 expanded rail；Web 官方无 nav bar / rail 实现，本仓为移植近似。

### 落地

| 视口 | 导航区 | 内容区 |
|---|---|---|
| <600dp 宽 | 底部 Navigation Bar（4 主 + 更多），垂直项 | 单窗格 |
| 高度 <480dp（横屏手机等） | 底部短栏**水平项** | 单窗格 |
| 600–839dp | 左侧 **collapsed rail 96px**（4 主 + 更多） | 单窗格 |
| ≥840dp | 左侧 **expanded rail 240px**，14 目的地分 3 组，可收起 | 弹性窗格 |
| ≥1200dp | 同上 | **supporting pane** 辅助窗格（主≈70% / 辅 300px） |
| ≥1600dp | 同上 | 内容最大宽收束 1440px，避免过长文本行 |

- 断点常量 `BREAKPOINTS = { compact:600, medium:840, large:1200, extraLarge:1600, heightCompact:480 }`；
  `computeNavMode(w,h)` / `breakpointOf(w)` 由 `useAdaptiveNav()` 按 `resize`/`orientationchange` 判定，
  **不引入 isTablet**，不写 CSS 媒体查询、不写 CSS 规则 / keyframes / 不新增 rAF。
- rail 用 `fixed left-0 top-0` 常驻导航区，内容列以**内联 `paddingLeft`** 让出 96/240px，
  与 rail 状态同源；`z-30` 保证不被 AmbientBackdrop 背景层覆盖。
- app bar 只留品牌、当前目的地标题、断点副标题与明亮/暗色开关，**不再横向承载 14 个目的地**。
- M3E 组件真值：collapsed 96dp（item 最小高 64dp、间距 4dp、顶部留白 44dp）、
  expanded 220–360dp、active indicator `secondary-container`、active label `secondary`、选中标签不加粗；
  底栏 64dp flexible（compact 垂直 / medium 水平）。本仓 px 为 dp 近似。
- **modal expanded rail（280px，带 scrim）取代原底部抽屉**用于 rail 模式；
  bar 模式仍是底部 sheet。`motion.ts` 加 `rail-in`/`rail-out` 两个 WAAPI 场景。
- 战斗屏在 ≥1200dp 收起辅助窗格，保证棋盘全宽（每个目的地独立处理大小调整事件）。

### 如实留口

1. Web 无 `WindowSizeClass` / `isTabletop` 等价 API，**未猜测折叠姿态**，只实现官方两条硬条件
   （宽度 Compact、高度 Compact）；`isTabletop` 属范围裁剪。
2. MDC 1.4.0 真源副本的 rail 是 72/56dp、8dp elevation（MD2 代），与 M3E 96dp/64dp/3dp 不同代，不混用。
3. 14 个顶层目的地超出官方 rail 3–7 项建议；collapsed 收敛为 4 主 + 更多，
   expanded 用 3 组 sections 承载，属既有信息架构保留，不是官方推荐值。
4. supporting pane 是**壳层辅助窗格**，页面级 list-detail / feed 规范布局未改造；
   辅助内容取自现有存档字段，不编造数值。
5. 既有验证脚本的导航锚点由 `header nav` 改为 `nav[data-nav]`（旧顶栏导航已移除），
   涟漪采样改为导航区可见 canvas，触摸目标断言加 0.1px 亚像素容差。

### 验证

`docs/verify-adaptive-layout.mjs` **150 项**：13 组视口（含 599/600/839/840/1199/1200/1600 边界与
1280×420 高度 Compact）× nav-mode / 断点 / rail 位置与轨宽 / 底栏贴底 / 内容列 padding /
app bar 职责 / supporting pane / 触摸目标 ≥48px / 无横向溢出 / 零 pageerror；
另测 expanded↔collapsed 切换、modal expanded rail、Compact 底部 sheet、暗色 M3 色阶、战斗屏全宽。

## 字理新编 · 玩法扩充（五行 / 合字 / 九宫地形）

> 用户口径「进一步丰富趣味程度与创意程度，包括且不限于机制上、兵种上、地形上，
> 可以上网查资料，也可以去 GitHub 上翻开源仓库」。本轮落在 `src/game/innovation.ts`
> 纯数据 + 纯函数内容层，**不改 `src/drop-in/**` 任何一行**，不写 CSS 规则。

### 先查了什么

| 参考 | 借的思路 |
|---|---|
| 仓颉 · Cangjie（活字消消乐） | 偏旁合字、双阶组词 |
| 汉字工艺 Chinese Character Craft | 物品 ⇄ 汉字 ⇄ 部首双向拆解 |
| 字灵战记 / 漢字戰爭 | 集部件得技能、部首→武器→元素 |
| 名字决斗 | 笔画五行、相邻两字相生则强 |
| 文字战斗陀螺 | 字形决定性能 |
| MarmoTD / Arcane Keep / Mindustry | 地形给属性增益、高地扩射程 |
| Synera / dsh-auto-chess | 羁绊标签、三合一升星 |

**只取机制思路，未复制任何代码或数据表**；字表、笔画、构字法说明均为本仓手写，
五行归类是游戏化映射，不冒充文字学考据或 AOSP 真源（D 层二创）。

### 三大新机制

1. **字理五行**：21 字各有笔画数 / 结构 / 五行 / 部首 / 字源短句。相生相克用公开五行常识表：
   克对方字伤害 ×1.18、相邻友军成相生链 ×1.08，题铭 / 五行共鸣期间 ×1.2。
   战报带「相克」标记，特效层给轻量短标签。
2. **合字谱 11 式**：全部真实构字（会意 / 形声 / 同文 / 有序）。
   「合字」战术把场上两字合成带「合文」技能的合体字（属性按两字之和收敛，
   不是叠加无敌）；无可合配方时自动「拆字为锋」全军攻速 +25%，按钮永远有反馈。
3. **九宫地形 6 种**：墨池（水·攻速）/ 竹简（木·减伤）/ 烽火（火·攻击）/
   金石（金·暴击）/ 沙盘（土·移速）/ 高地（远程·射程）。
   同关稳定伪随机 3×3 排布，落点吉凶即时生效；「地貌迁移」事件会重排。
   **全部是瞬时量**（不写 maxHp / 不写状态），零副作用，可纯函数复核。

配套：**5 个字根兵**（木/火/日/月/水，既是独立兵种也是合字原料，共 21 字）、
**2 条战术**（合字 / 题铭）、**2 个战场事件**（五行共鸣 / 地貌迁移）、
**1 个阵法**（字根同源）、**4 个成就**、**2 种特效形态**（合字双环汇聚、相克短标签）、
图鉴「字理新编」全表面板与出征页本关地形摘要。

### 如实留口

1. 五行归类按字义游戏化映射（如 日→火、月→水），不是姓名学笔画五行或《说文》结论；
2. 「朋」的构字法按俗说「两月相并」收录，`note` 里已注明「朋本为凤之古文」；
3. 地形只给瞬时属性倍率，不做血量上限变更，避免移动中反复改 maxHp 抖动；
4. 合体字是战场临时实体，不进兵种表 / 不占手牌 / 不留存档字段；
5. 存档 `VERSION 3 → 4`，新增 `innovation` 统计字段，旧档经 `fresh` 兜底迁移并立即回写，
   原进度不丢；
6. 九宫格是**玩法信息层**（纯矩形格 + 名称角标），不是形状库背景装饰，
   不触碰实验田「形状库与加载器滥用禁令」。

### 验证

`scripts/logic-check-innovation.cjs` **48 项**（字形档案、五行链、11 式合字谱、
九宫稳定性与匹配、合体字属性、拆字兜底、题铭、成就上下文）·
`docs/verify-innovation.mjs` **35 项**（真 Chrome：地形格 / 合字战术 / 合体字「明」/
合字特效 / 题铭 / 图鉴全表 / v3→v4 迁移 / 4 视口 / 零 pageerror）。
相克在浏览器侧是**随机战斗软观察**，硬口径由 48 项逻辑单测保证，专项只要求
「长局持续推进」，不把随机相克当必现断言。

## 动效与交互全面提升（WAAPI 一次性动画 + 18 形态特效）

> 用户口径「全面进一步提升动效交互与特效」。在字体装点轮与发箭特效轮之上，
> 把**动效、交互、特效**三条线一起补齐，仍不改 `src/game/**` 与 `src/drop-in/**` 任何一行。

### 动效：原生一次性动画，不写 CSS 规则

`src/app/motion.ts` 用 **Web Animations API**（`Element.animate`）封装 14 个场景，
动画由浏览器自行推进，`finished` 后回收 —— 不写 `<style>` / keyframes、不新增 rAF 循环：

| 场景 | 落点 |
|---|---|
| `route` | 路由切换：内容区淡入 + 12px 上移 + 0.994 微缩，280ms |
| `sheet-in/out` + `scrim-in/out` | 更多抽屉上滑进出、遮罩淡入淡出 |
| `toast-in/out` | 提示上浮淡入 / 下沉淡出（两阶段，2600ms 生命周期） |
| `dialog-in` | 结算弹窗弹入 |
| `press` / `success` / `error` / `shake` | 按压、成功回弹、无效抖动 |
| `board-kick` | 重击时棋盘 160ms 微震（节流 ≥420ms） |

明暗切换的 body 背景/文字色用**内联 transition**，且只在真正切换明暗时启用，
首屏直接落最终色，不出现半透明色块。顶栏、底部栏、按钮、面板、Chip 统一补
Tailwind `transition-*` 原子类，选中态与按压态有了连续感。

### 交互：拖放更跟手、键盘也能玩

- **跟手拖影**：拖动时 fixed 层显示兵种字卡，跟随 client 坐标；`pointer-events:none` 不拦指针流。
- **落点十字准星**：棋盘内水平/垂直虚线随 ghost 移动，合法/非法用 primary / outline 区分；
  我方半区高亮边界与原有落点 ghost 保留。
- **键盘可达**：手牌按钮带 `aria-label`，**Enter / Space 快速落子**（原来只有 pointerdown），
  与拖放、轻点共用同一个 `deployAt` 出口，反馈与触感一致。
- **无效落点**：toast + 棋盘抖动 + 短环 + 三段触感；成功落字有回弹 + 触感。
- **战术 / 导航 / 开关**：按压、成功回弹、轻微触感；触感反馈单独开关
  （`navigator.vibrate`，不支持时静默降级）。
- **设置页「动效与反馈」面板**：界面动效开关、触感开关、三个「试一下」即时演示按钮，
  减少动效开启时明确提示「已接管，全部自动全关」。

### 特效：从 11 形态扩到 18 形态

仍坚持**观察式只读抽头**，这轮新增对四类「状态跃迁」的观察，全部用同帧真实数据：

| 新形态 | 触发依据（只读） |
|---|---|
| `burst` 击杀爆散 | `state.units` 已过滤 alive，上一帧单位快照消失 → 7 枚粒子放射 + 扩散环 |
| `combo` 连斩横幅 | `metrics.combo` 跃升且 ≥3 → `连斩 ×N` pill（装饰字体「标题」角色） |
| `shock` 暴击冲击波 | 同帧战报匹配「暴击」→ 双层环 + 十字放射线 |
| `heal` 治疗柔光 | 单位 hp 回升（悬壶 / 疗阵 / 事件甘霖）→ 上浮环 + `+N` |
| `siege` 攻城冲击 | 大本营 6 字 hp 下降 → 冲击环 + 真实掉血 `-N` |
| `wave` 全场事件波 | `activeEvent` 出现 / 战报含「战术」→ 多环依次扩散 |
| `spawn` 出场环 | 新单位上场（部署 / 增援 / 敌方波次）→ 小扩散环 |

配合原有的发箭、法术弹、枪弹、炮弹、突刺、柔光、斩击、伤害飘字、技能短标签、
落字/战术环，共 **18 种形态**；SVG 箭道轨迹线、数量封顶 110、`pointer-events:none`、
颜色跟随 M3 令牌、暴击用 tertiary 等口径全部保留。

**如实留口**：
1. 引擎伤害瞬时结算、箭矢视觉延时，弹头抵达与扣血不严格同帧（观察式特效固有取舍）；
2. 触感反馈依赖 `navigator.vibrate`，桌面 Chrome 与部分浏览器不支持，静默降级；
3. 首屏挂载的路由动画发生在存档载入前，若存档开着「减少动效」，动画计数可能残留 1，
   但载入后所有界面动效与战斗特效确实全关；
4. 同帧完全重复的战报文本可能漏掉飘字；暴击冲击波、连斩横幅、治疗柔光因此另有
   **真实战报兜底**（同帧确有「暴击」/「连斩 ×N！」/「战术「疗阵」发动」才生成，
   兜底形态不带编造数值），特效本身不受影响。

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

`node docs/verify-motion-fx.mjs`（动效 / 交互 / 特效专项 67 项，18 形态全实测）·
`node docs/verify-innovation.mjs`（字理新编浏览器专项 34 项）·
`node scripts/logic-check-innovation.cjs`（字理新编逻辑单测 48 项）·
`node docs/verify-battle-fx.mjs`（战斗特效专项 36 项，10 种形态全实测）·
`node docs/verify-decor-fonts.mjs`（字体装点专项 36 项，含 CDN 可用/全拦双路）·
`node docs/verify-ui-round.mjs`（UI/主题/拖拽专项）·
`node docs/verify-mechanics-depth.mjs`（机制深耕浏览器专项 32 项）·
`node scripts/logic-check-depth.cjs`（机制深耕逻辑单测 37 项）·
`node docs/verify-adaptive-layout.mjs`（自适应排版专项 150 项）·
`tsc --noEmit` 0 错误 · `eslint --max-warnings=0` 0 · `vite build` 成功
（首屏 439.15 kB + 图鉴按需 306.25 kB JS，46.50 kB CSS；无 >500 kB 警告）· `drop-in/verify.mjs` 全绿。

## 如实留口

1. **外部字体 CDN**：`OnlineFontLibrary` / `VariableFontPlayground` 是实验田组件自带的
   ZeoSeven / jsDelivr 字体通道，受限网络下会被 ORB/CORS 拦（本环境实测若干条）。
   按「不改写实验田组件」的要求**原样保留**，字体回退栈已就位，不影响功能。
   本轮装饰字体的三条主通道（jsDelivr 朱雀仿宋 / jsDelivr 霞鹜文楷 / Google Fonts）
   沙盒实测均 200；ZeoSeven 的 6 条**增强通道**被出口策略 403 拦下时静默回退，
   线上可用则自动加入混搭——这正是条件式加载的设计目的。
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
docs/               核查报告 + 截图证据 + 8 份 verify-*.mjs 专项脚本
scripts/            logic-check.cjs / logic-check-innovation.cjs / logic-check-depth.cjs
```
