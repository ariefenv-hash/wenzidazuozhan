/**
 * 全局可调参数。玩法数值 / 功能开关集中于此。
 * 原版 FEATURES 全部默认关闭；M3E 版按「极大扩充可玩性」指令打开并补齐实现。
 */
export const CONFIG = {
  INITIAL_RESOURCES: { gold: 1000, diamond: 0, exp: 50 },
  CAMP_UPGRADE_GOLD: 100,
  CAMP_UPGRADE_EXP_PER_LEVEL: 10,
  CAMP_HP_PER_LEVEL: 40,
  CAMP_MANA_PER_LEVEL: 2,

  MAX_DEPLOYED: 6,
  HAND_SIZE: 6,
  ASCEND_REQUIRED_LEVEL: 10,
  MAX_ASCENSION: 5,
  ASCEND_STAT_MULTIPLIER: 0.3,

  PLAYER_SPAWN_MIN_Y: 0.5,
  PLAYER_SPAWN_MAX_Y: 0.98,
  ENEMY_SPAWN_MIN_Y: 0.02,
  ENEMY_SPAWN_MAX_Y: 0.42,
  UNIT_DETECT_RANGE: 0.25,
  MOVE_SPEED_SCALE: 0.03,
  MANA_REGEN_PER_SEC: 1.6,
  MAX_DELTA: 0.05,
  WALL_FRONT_COLUMN_TOLERANCE: 0.08,
  WALL_COLLISION_RADIUS: 0.04,

  AI_BASE_COOLDOWN: 8,
  AI_MIN_COOLDOWN: 3,
  AI_COOLDOWN_STEP: 0.5,
  AI_BASE_COUNT: 1,
  AI_MAX_COUNT: 3,
  AI_STAT_SCALE_PER_LEVEL: 0.05,
  /** 波群节奏：每 4 波一轮，前 3 波波内较密、第 4 波为可预告的间隙；平均产出不变 */
  WAVE_PHASE: { groupSize: 4, innerScale: 0.88, breatherScale: 1.36 },
  /** 编队序列：最多 6 条、一次「整队投放」最多 3 字、落位带中心 x */
  DEPLOY_PLAN: { maxSlots: 6, flushLimit: 3, laneX: [0.22, 0.5, 0.78], autoReserve: 4 },

  REWARD: { gold: 50, diamond: 25, exp: 5, kinds: 8, fragMin: 3, fragMax: 8 },

  /** 战斗事件间隔（秒），每关随机抽取一条战场事件 */
  EVENT_INTERVAL_SEC: 18,
  /** 战术指令消耗（从当前蓝量扣） */
  TACTIC_COST: { reinforce: 8, heal: 10, storm: 12, freeze: 9, haste: 7, fuse: 10, inscribe: 9 },

  FEATURES: {
    SAVE_TO_LOCALSTORAGE: true,
    USE_UNLOCKED_LEVEL: true,
    ENABLE_CRIT: true,
    ENABLE_SKILLS: true,
  },
};

export const STORAGE_KEY = 'words-war-m3e-save-v1';
