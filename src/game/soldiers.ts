/**
 * 兵种静态数据表。
 * 原版 10 个汉字兵种原样保留，M3E 版追加 6 个（咒/医/旗/炮/隐/相），字理新编再追加 5 个字根兵（木/火/日/月/水），
 * 每个新兵种带真实生效的技能（见 battle/combat.ts 的 SKILL_TABLE）。
 */
export interface SoldierData {
  id: number;
  name: string;
  type: '近战' | '远程' | '中远程' | '辅助';
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'god';
  rarityLabel: string;
  owned: boolean;
  level: number;
  ascension: number;
  fragments: number;
  baseHp: number;
  baseAtk: number;
  baseAspd: number;
  baseMoveSpeed: number;
  baseCritDmg: number;
  baseCritRate: number;
  skill: string;
  skillDesc: string;
  skillUnlockLevel: number | null;
  maxFragments: number;
  manaCost: number;
  range: number;
  weapon: string;
  desc: string;
  /** 阵营标签，供羁绊（阵法）判定 */
  tags: string[];
}

export const SOLDIER_DATA: SoldierData[] = [
  { id: 1, name: '兵', type: '近战', rarity: 'common', rarityLabel: '普通', owned: true, level: 1, ascension: 0, fragments: 0,
    baseHp: 50, baseAtk: 9, baseAspd: 1, baseMoveSpeed: 1, baseCritDmg: 10, baseCritRate: 5,
    skill: '无', skillDesc: '无特殊技能', skillUnlockLevel: null, maxFragments: 25, manaCost: 7, range: 0.053,
    weapon: 'w-dao', desc: '基础士兵，持刀作战，是军队中最常见的作战单位。', tags: ['行伍', '锋线'] },
  { id: 2, name: '卒', type: '近战', rarity: 'common', rarityLabel: '普通', owned: true, level: 1, ascension: 0, fragments: 0,
    baseHp: 60, baseAtk: 10.5, baseAspd: 1, baseMoveSpeed: 1, baseCritDmg: 11, baseCritRate: 3,
    skill: '跳砍', skillDesc: '造成15点伤害，触发概率5%', skillUnlockLevel: 10, maxFragments: 27, manaCost: 9,
    range: 0.053, weapon: 'w-jian', desc: '基础士兵，持剑作战，有一定概率使出跳砍绝技。', tags: ['行伍', '锋线'] },
  { id: 3, name: '弓', type: '远程', rarity: 'common', rarityLabel: '普通', owned: true, level: 1, ascension: 0, fragments: 0,
    baseHp: 40, baseAtk: 8.5, baseAspd: 0.8, baseMoveSpeed: 0.9, baseCritDmg: 9, baseCritRate: 4,
    skill: '大力出奇迹', skillDesc: '造成10点伤害，触发概率4%', skillUnlockLevel: 5, maxFragments: 26, manaCost: 8,
    range: 0.133, weapon: 'w-gong', desc: '基础远程士兵，持弓作战，能在远处消灭敌人。', tags: ['行伍', '远袭'] },
  { id: 4, name: '工', type: '近战', rarity: 'common', rarityLabel: '普通', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 75, baseAtk: 15, baseAspd: 0.75, baseMoveSpeed: 1, baseCritDmg: 13, baseCritRate: 6,
    skill: '无', skillDesc: '无特殊技能', skillUnlockLevel: null, maxFragments: 28, manaCost: 10, range: 0.053,
    weapon: 'w-fu', desc: '基础士兵，持斧作战，攻击力较高但攻速较慢。', tags: ['行伍', '营造'] },
  { id: 5, name: '奴', type: '中远程', rarity: 'common', rarityLabel: '普通', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 55, baseAtk: 9.5, baseAspd: 1.5, baseMoveSpeed: 1.15, baseCritDmg: 9.5, baseCritRate: 5,
    skill: '冲刺', skillDesc: '造成12点伤害，触发概率9%', skillUnlockLevel: 10, maxFragments: 29, manaCost: 9,
    range: 0.1, weapon: 'w-mao', desc: '基础士兵，持长矛作战，攻速快且移速高。', tags: ['行伍', '疾行'] },
  { id: 6, name: '盾', type: '近战', rarity: 'common', rarityLabel: '普通', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 120, baseAtk: 6, baseAspd: 0.45, baseMoveSpeed: 0.95, baseCritDmg: 0, baseCritRate: 0,
    skill: '举盾', skillDesc: '造成8点伤害并抵挡当前对方伤害，触发概率12%', skillUnlockLevel: 5, maxFragments: 28,
    manaCost: 8, range: 0.053, weapon: 'w-dun', desc: '基础士兵，持盾作战，拥有极高的防御能力。', tags: ['行伍', '坚壁'] },
  { id: 7, name: '营', type: '远程', rarity: 'rare', rarityLabel: '稀有', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 80, baseAtk: 13, baseAspd: 0.9, baseMoveSpeed: 0.95, baseCritDmg: 0, baseCritRate: 0,
    skill: '无', skillDesc: '无特殊技能', skillUnlockLevel: null, maxFragments: 30, manaCost: 11, range: 0.167,
    weapon: 'w-fazhang', desc: '稀有远程士兵，持法杖作战，能射出隐形子弹。', tags: ['远袭', '玄门'] },
  { id: 8, name: '师', type: '近战', rarity: 'epic', rarityLabel: '史诗', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 100, baseAtk: 20, baseAspd: 1, baseMoveSpeed: 1, baseCritDmg: 25, baseCritRate: 7,
    skill: '砸地', skillDesc: '对身边敌人造成8点范围伤害，触发概率10%', skillUnlockLevel: 5, maxFragments: 35,
    manaCost: 15, range: 0.053, weapon: 'w-liuxing', desc: '史诗士兵，持流星锤作战，拥有范围攻击能力。', tags: ['锋线', '玄门'] },
  { id: 9, name: '司', type: '远程', rarity: 'legendary', rarityLabel: '传说', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 85, baseAtk: 5, baseAspd: 6, baseMoveSpeed: 0.85, baseCritDmg: 0, baseCritRate: 0,
    skill: '指挥', skillDesc: '上场为所有友军获得减伤15%，并使场上敌人血量减少至90%', skillUnlockLevel: 15,
    maxFragments: 40, manaCost: 17, range: 0.167, weapon: 'w-qiang', desc: '传说远程士兵，持枪作战，拥有极强的辅助能力。', tags: ['玄门', '统御'] },
  { id: 10, name: '仙', type: '近战', rarity: 'god', rarityLabel: '神级', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 150, baseAtk: 25, baseAspd: 1, baseMoveSpeed: 1, baseCritDmg: 0, baseCritRate: 0,
    skill: '仙力加持', skillDesc: '为所有场上友军增加10%伤害', skillUnlockLevel: 10, maxFragments: 50, manaCost: 19,
    range: 0.053, weapon: 'w-chui', desc: '神级神仙，持大锤作战，能为友军提供强大增益。', tags: ['玄门', '统御'] },
  // —— M3E 版新增 6 兵种 ——
  { id: 11, name: '咒', type: '远程', rarity: 'rare', rarityLabel: '稀有', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 62, baseAtk: 14, baseAspd: 0.7, baseMoveSpeed: 0.85, baseCritDmg: 18, baseCritRate: 8,
    skill: '蚀骨咒', skillDesc: '附加目标最大生命 6% 的真实伤害，触发概率 18%', skillUnlockLevel: 5,
    maxFragments: 32, manaCost: 12, range: 0.167, weapon: 'w-fazhang', desc: '以字符为咒，远程削弱敌军气血。', tags: ['玄门', '远袭'] },
  { id: 12, name: '医', type: '辅助', rarity: 'rare', rarityLabel: '稀有', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 78, baseAtk: 4, baseAspd: 1.1, baseMoveSpeed: 0.95, baseCritDmg: 0, baseCritRate: 0,
    skill: '悬壶', skillDesc: '每次攻击治疗血量最低的友军 12 点', skillUnlockLevel: 3,
    maxFragments: 30, manaCost: 11, range: 0.133, weapon: 'w-dao', desc: '随军医官，以笔画为针，持续救护友军。', tags: ['仁心', '统御'] },
  { id: 13, name: '旗', type: '辅助', rarity: 'epic', rarityLabel: '史诗', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 105, baseAtk: 7, baseAspd: 0.8, baseMoveSpeed: 0.9, baseCritDmg: 0, baseCritRate: 0,
    skill: '扛旗', skillDesc: '上场时全体友军攻击 +12%，持续整场', skillUnlockLevel: 5,
    maxFragments: 36, manaCost: 14, range: 0.1, weapon: 'w-mao', desc: '掌旗者，一字既定全军士气。', tags: ['统御', '锋线'] },
  { id: 14, name: '炮', type: '远程', rarity: 'epic', rarityLabel: '史诗', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 70, baseAtk: 28, baseAspd: 0.35, baseMoveSpeed: 0.7, baseCritDmg: 40, baseCritRate: 10,
    skill: '轰天', skillDesc: '攻击溅射目标周围 0.12 范围内敌人 50% 伤害', skillUnlockLevel: 8,
    maxFragments: 38, manaCost: 18, range: 0.2, weapon: 'w-chui', desc: '重炮手，落字如雷，一寸之内皆成齑粉。', tags: ['营造', '远袭'] },
  { id: 15, name: '隐', type: '中远程', rarity: 'legendary', rarityLabel: '传说', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 58, baseAtk: 19, baseAspd: 2.2, baseMoveSpeed: 1.35, baseCritDmg: 35, baseCritRate: 22,
    skill: '影袭', skillDesc: '暴击率额外 +18%，首次攻击必定暴击', skillUnlockLevel: 10,
    maxFragments: 42, manaCost: 16, range: 0.1, weapon: 'w-jian', desc: '藏形于字缝之间，出手即见血。', tags: ['疾行', '锋线'] },
  { id: 16, name: '相', type: '辅助', rarity: 'god', rarityLabel: '神级', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 130, baseAtk: 11, baseAspd: 1.2, baseMoveSpeed: 0.8, baseCritDmg: 0, baseCritRate: 0,
    skill: '运筹', skillDesc: '在场时全军减伤 12%，且我方蓝量回复 +50%', skillUnlockLevel: 12,
    maxFragments: 52, manaCost: 21, range: 0.167, weapon: 'w-fazhang', desc: '执笔定策，一字之间胜负已分。', tags: ['统御', '玄门', '仁心'] },
  // —— 字理新编 · 字根兵（既是独立兵种，也是合字谱的原料）——
  { id: 17, name: '木', type: '近战', rarity: 'common', rarityLabel: '普通', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 88, baseAtk: 10, baseAspd: 0.9, baseMoveSpeed: 0.95, baseCritDmg: 8, baseCritRate: 4,
    skill: '生根', skillDesc: '每次攻击有 10% 概率为自身回复 10 点生命', skillUnlockLevel: 3,
    maxFragments: 30, manaCost: 8, range: 0.053, weapon: 'w-dun',
    desc: '独体字根，木冒地而生；与「木」合为林，与「日」合为杳。', tags: ['字根', '坚壁'] },
  { id: 18, name: '火', type: '远程', rarity: 'rare', rarityLabel: '稀有', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 58, baseAtk: 16, baseAspd: 0.85, baseMoveSpeed: 0.9, baseCritDmg: 22, baseCritRate: 8,
    skill: '燎原', skillDesc: '12% 概率对目标周围 0.1 内敌人溅射 40% 伤害', skillUnlockLevel: 5,
    maxFragments: 32, manaCost: 12, range: 0.167, weapon: 'w-fazhang',
    desc: '独体字根，火炎而上；两火相叠为炎，加日为炅。', tags: ['字根', '远袭'] },
  { id: 19, name: '日', type: '辅助', rarity: 'epic', rarityLabel: '史诗', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 96, baseAtk: 6, baseAspd: 0.8, baseMoveSpeed: 0.9, baseCritDmg: 0, baseCritRate: 0,
    skill: '曜', skillDesc: '上场时全军暴击率 +6，持续整场', skillUnlockLevel: 5,
    maxFragments: 36, manaCost: 13, range: 0.1, weapon: 'w-mao',
    desc: '独体字根，太阳之精不亏；与「月」合为明，两日并明为昌。', tags: ['字根', '统御'] },
  { id: 20, name: '月', type: '辅助', rarity: 'rare', rarityLabel: '稀有', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 92, baseAtk: 7, baseAspd: 0.9, baseMoveSpeed: 1.05, baseCritDmg: 0, baseCritRate: 0,
    skill: '望舒', skillDesc: '上场时全军移速 +12%，持续整场', skillUnlockLevel: 5,
    maxFragments: 32, manaCost: 12, range: 0.1, weapon: 'w-jian',
    desc: '独体字根，太阴之精；与「日」合为明。', tags: ['字根', '疾行'] },
  { id: 21, name: '水', type: '远程', rarity: 'rare', rarityLabel: '稀有', owned: false, level: 1, ascension: 0, fragments: 0,
    baseHp: 70, baseAtk: 11, baseAspd: 1.05, baseMoveSpeed: 0.95, baseCritDmg: 12, baseCritRate: 5,
    skill: '润物', skillDesc: '每次攻击治疗血量最低友军 8 点', skillUnlockLevel: 3,
    maxFragments: 32, manaCost: 11, range: 0.133, weapon: 'w-gong',
    desc: '独体字根，众水并流；与「木」合为沐，与「工」合为江。', tags: ['字根', '仁心'] },
];

export const RARITY_COLOR_KEY: Record<string, string> = {
  common: 'onSurfaceVariant', rare: 'tertiary', epic: 'primary', legendary: 'secondary', god: 'error',
};
