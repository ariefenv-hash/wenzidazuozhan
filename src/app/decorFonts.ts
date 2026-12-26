/**
 * 装饰字体层（文字游戏专属装点）
 *
 * 口径：
 *  · 只做「装饰」——正文 / 导航 / 按钮仍走系统字体，保证可读、不闪、不拖慢秒开；
 *    装饰字体只落在品牌、标题、题铭、汉字兵种、数值、印章感短标签这些「字即画面」的位置。
 *  · 零自造 CSS 规则：@font-face 全由官方 CDN 的样式表提供，宿主页只用内联 fontFamily 消费，
 *    与「不自造样式」纪律一致；不改 src/drop-in 44 文件。
 *  · 条件式启用：「如果能够在线上调用了的话使用它」——每条通道按需注入 <link>，
 *    用 document.fonts.load() 真探测就绪；未就绪的角色自动退回系统字体栈，页面不受影响。
 *  · 授权：朱雀仿宋 / 霞鹜文楷 / Google Fonts 各款均 SIL OFL 1.1（免费商用、允许 WebFont 嵌入），
 *    见各通道 note；ZeoSeven FontsAPI 是公开免费商用字体 CDN，分片按 unicode-range 按需下载。
 *
 * 参考：仓内 src/drop-in/components/OnlineFontLibrary.tsx 的 ONLINE_FONTS 清单
 * （朱雀仿宋 = ZeoSeven id 7，家族名带 "(technical preview)"），以及
 * ZeoSeven Fonts API 官方文档 https://zsft.zeoseven.com/docs/fontsapi/use 。
 */
import { useEffect, useState } from 'react';

export type DecorRole = 'brand' | 'display' | 'verse' | 'glyph' | 'numeric' | 'seal' | 'mono';
export type DecorPreset = 'off' | 'shujuan' | 'moyun' | 'jinshi';

export interface DecorChannel {
  id: string;
  href: string;
  /** 该样式表声明的 font-family（可多个，如霞鹜文楷的常规/等宽/粗细档） */
  families: string[];
  /** 探测用汉字串：触发分片字体按 unicode-range 取回实际需要的块 */
  probe: string;
  note: string;
  /** 沙盒出口策略会拦、但线上可正常调用的增强通道 */
  optional?: boolean;
}

const GF = 'https://fonts.googleapis.com/css2?family='
  + 'Long+Cang&family=Liu+Jian+Mao+Cao&family=Zhi+Mang+Xing&family=Ma+Shan+Zheng'
  + '&family=DotGothic16&family=Rampart+One&family=Train+One&family=Yuji+Syuku'
  + '&family=Google+Sans+Code:wght@400..700&display=swap';

export const DECOR_CHANNELS: DecorChannel[] = [
  {
    id: 'zhuque',
    href: 'https://cdn.jsdelivr.net/npm/@free-fonts/zhuque-fangsong@1.0.0/zhuque-fangsong.css',
    families: ['Zhuque Fangsong'],
    probe: '文字大作战天地玄黄',
    note: '朱雀仿宋 v0.212 · OFL-1.1 · 187 个 256 码位 woff2 分片，按 unicode-range 按需加载',
  },
  {
    id: 'wenkai',
    href: 'https://cdn.jsdelivr.net/npm/lxgw-wenkai-webfont@1.7.0/style.css',
    families: ['LXGW WenKai', 'LXGW WenKai Mono', 'LXGW WenKai Light', 'LXGW WenKai Bold'],
    probe: '一字一兵初成阵列',
    note: '霞鹜文楷 Webfont · OFL-1.1 · 常规/等宽/粗细多档，分片按需加载',
  },
  {
    id: 'google',
    href: GF,
    families: ['Long Cang', 'Liu Jian Mao Cao', 'Zhi Mang Xing', 'Ma Shan Zheng',
      'DotGothic16', 'Rampart One', 'Train One', 'Yuji Syuku', 'Google Sans Code'],
    probe: '墨池悬赏朱雀',
    note: 'Google Fonts 9 款 · OFL-1.1 · 中文草/楷/行书 + 点阵/等宽/装饰短标签',
  },
  // ZeoSeven 增强通道：线上可用时自动加入混搭，被出口策略拦下时静默回退
  ...([
    ['zq7', '7', ['Zhuque Fangsong (technical preview)'], '朱雀仿宋（ZeoSeven 命名）'],
    ['jhs', '309', ['KingHwaOldSong'], '京华老宋'],
    ['hwfs', '440', ['Huiwen-Fangsong'], '汇文仿宋'],
    ['mkfs', '175', ['MaoKenWangFengYaSong'], '猫啃网风雅宋'],
    ['myrb', '122', ['Muyao-Softbrush'], '沐瑶软笔'],
    ['jshw', '253', ['JasonHandwriting1'], 'Jason 手写'],
  ] as const).map(([id, fontId, families, label]) => ({
    id,
    href: `https://fontsapi.zeoseven.com/${fontId}/main/result.css`,
    families: [...families],
    probe: '文字大作战',
    note: `${label} · ZeoSeven FontsAPI 中文分片 CDN（OFL / 免费商用）`,
    optional: true,
  })),
];

/** 系统回退栈：按角色给不同气质，字体没就绪也不会「变丑」 */
const FALLBACK: Record<DecorRole, string> = {
  brand: '"Songti SC", "STSong", "SimSun", serif',
  display: '"Songti SC", "STSong", "SimSun", serif',
  verse: '"Kaiti SC", "STKaiti", "KaiTi", "FangSong", serif',
  glyph: '"Kaiti SC", "STKaiti", "KaiTi", serif',
  numeric: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
  seal: '"Kaiti SC", "STKaiti", "KaiTi", serif',
  mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
};

export interface DecorMix {
  id: DecorPreset;
  label: string;
  desc: string;
  /** 每个角色的首选顺序（已就绪的才进栈） */
  roles: Record<DecorRole, string[]>;
}

/** 3 套混搭 + 关闭：每套跨多款字体、按语义分工，避免一款刷满全屏 */
export const DECOR_MIXES: DecorMix[] = [
  {
    id: 'shujuan', label: '仿宋书卷', desc: '朱雀仿宋领衔 · 霞鹜文楷题铭 · 等宽数值',
    roles: {
      brand: ['Zhuque Fangsong', 'Zhuque Fangsong (technical preview)', 'Huiwen-Fangsong'],
      display: ['Zhuque Fangsong', 'KingHwaOldSong', 'MaoKenWangFengYaSong'],
      verse: ['LXGW WenKai', 'Huiwen-Fangsong', 'Ma Shan Zheng'],
      glyph: ['LXGW WenKai', 'Zhuque Fangsong'],
      numeric: ['Google Sans Code', 'LXGW WenKai Mono'],
      seal: ['Yuji Syuku', 'Zhuque Fangsong'],
      mono: ['Google Sans Code', 'LXGW WenKai Mono'],
    },
  },
  {
    id: 'moyun', label: '楷行墨韵', desc: '龙藏 / 志莽行书 · 沐瑶软笔 · 点阵数值',
    roles: {
      brand: ['Long Cang', 'Liu Jian Mao Cao', 'Zhuque Fangsong'],
      display: ['Zhi Mang Xing', 'Long Cang', 'Muyao-Softbrush'],
      verse: ['Ma Shan Zheng', 'LXGW WenKai', 'JasonHandwriting1'],
      glyph: ['Muyao-Softbrush', 'LXGW WenKai Bold', 'Ma Shan Zheng'],
      numeric: ['DotGothic16', 'Google Sans Code'],
      seal: ['Rampart One', 'Yuji Syuku'],
      mono: ['LXGW WenKai Mono', 'Google Sans Code'],
    },
  },
  {
    id: 'jinshi', label: '金石篆意', desc: '京华老宋 / 风雅宋 · 优志宿久 · 训练壹',
    roles: {
      brand: ['KingHwaOldSong', 'Zhuque Fangsong (technical preview)', 'MaoKenWangFengYaSong'],
      display: ['MaoKenWangFengYaSong', 'KingHwaOldSong', 'Zhuque Fangsong'],
      verse: ['Yuji Syuku', 'Huiwen-Fangsong', 'LXGW WenKai'],
      glyph: ['Train One', 'LXGW WenKai Bold', 'Zhuque Fangsong'],
      numeric: ['DotGothic16', 'Google Sans Code'],
      seal: ['Train One', 'Rampart One'],
      mono: ['Google Sans Code', 'LXGW WenKai Mono'],
    },
  },
];

export const DECOR_LS_KEY = 'words-war-decor-mix-v1';

export function readDecorPreset(): DecorPreset {
  try {
    const v = localStorage.getItem(DECOR_LS_KEY);
    if (v === 'off' || v === 'shujuan' || v === 'moyun' || v === 'jinshi') return v;
  } catch { /* localStorage 不可用时按默认 */ }
  return 'shujuan';
}

export interface DecorApi {
  preset: DecorPreset;
  setPreset: (p: DecorPreset) => void;
  ready: string[];
  /** 生成该角色的完整 font-family 栈（只含已就绪字体 + 系统回退） */
  stack: (role: DecorRole) => string;
  /** 供内联 style 直接消费；off 时返回 undefined，等于「不装点」 */
  font: (role: DecorRole) => string | undefined;
  mix: DecorMix | null;
}

/**
 * 条件式字体装点：注入官方样式表 → 真探测就绪 → 未就绪自动回退。
 * 探测用 document.fonts.load('16px "<family>"', probe)，对分片字体只会拉回实际需要的块。
 */
export function useDecorFonts(): DecorApi {
  const [preset, setPresetState] = useState<DecorPreset>(readDecorPreset);
  const [ready, setReady] = useState<string[]>([]);

  const setPreset = (p: DecorPreset) => {
    setPresetState(p);
    try { localStorage.setItem(DECOR_LS_KEY, p); } catch { /* 忽略 */ }
  };

  useEffect(() => {
    const found = new Set<string>();
    let alive = true;
    const links: HTMLLinkElement[] = [];
    const check = (ch: DecorChannel) => {
      if (!alive) return;
      Promise.all(ch.families.map(f =>
        document.fonts.load(`16px "${f}"`, ch.probe).then(() => f).catch(() => null)
      )).then(names => {
        if (!alive) return;
        let changed = false;
        for (const n of names) if (n && !found.has(n)) { found.add(n); changed = true; }
        if (changed) setReady([...found]);
      });
    };
    for (const ch of DECOR_CHANNELS) {
      if (document.querySelector(`link[data-decor-font="${ch.id}"]`)) { check(ch); continue; }
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = ch.href;
      link.setAttribute('data-decor-font', ch.id);
      link.crossOrigin = 'anonymous';
      link.onload = () => check(ch);
      link.onerror = () => { /* 出口策略 / 离线：该通道静默回退 */ };
      document.head.appendChild(link);
      links.push(link);
    }
    return () => { alive = false; };
  }, []);

  const mix = DECOR_MIXES.find(m => m.id === preset) ?? null;
  const stack = (role: DecorRole): string => {
    if (!mix) return '';
    const avail = mix.roles[role].filter(f => ready.includes(f)).map(f => `"${f}"`);
    return [...avail, FALLBACK[role]].join(', ');
  };
  const font = (role: DecorRole): string | undefined => mix ? stack(role) : undefined;
  return { preset, setPreset, ready, stack, font, mix };
}
