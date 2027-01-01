/** 敌方出兵波次。关卡/波次/难度越高，出兵越多、越快、属性越强。 */
import { SOLDIER_DATA } from '../soldiers';
import { CONFIG } from '../config';
import { isBossLevel } from '../content';
import { createUnit } from './units';
import { BattleState } from './types';

export function spawnEnemyWave(state: BattleState) {
  const level = state.level;
  const wave = state.wave;
  const modeScale = state.mode === 'trial' ? wave / 3 : state.mode === 'arena' ? 2 : 0;
  const count = Math.min(
    CONFIG.AI_BASE_COUNT + Math.floor((level - 1 + modeScale) / 2),
    state.mode === 'trial' ? 6 : CONFIG.AI_MAX_COUNT + 1,
  );
  const pool = state.mode === 'arena'
    ? state.hand.map(id => SOLDIER_DATA.find(s => s.id === id)).filter((s): s is NonNullable<typeof s> => Boolean(s))
    : SOLDIER_DATA.filter(s => s.owned);
  const available = pool.length ? pool : SOLDIER_DATA.slice(0, 3);
  for (let i = 0; i < count; i++) {
    const template = available[Math.floor(Math.random() * available.length)];
    // 波次按路集中：让玩家能用编队序列的落位带去对应拦截，而非纯数量堆叠
    const lane = wave % CONFIG.DEPLOY_PLAN.laneX.length;
    const x = CONFIG.DEPLOY_PLAN.laneX[lane] + (Math.random() - 0.5) * 0.18;
    const y = CONFIG.ENEMY_SPAWN_MIN_Y + Math.random() * (CONFIG.ENEMY_SPAWN_MAX_Y - CONFIG.ENEMY_SPAWN_MIN_Y);
    const scale = 1 + (level - 1 + modeScale) * CONFIG.AI_STAT_SCALE_PER_LEVEL * (isBossLevel(level) ? 1.45 : 1);
    const unit = createUnit(template, x, y, 'enemy', state, scale);
    state.units.push(unit);
  }
  state.wave += 1;
  const base = Math.max(CONFIG.AI_MIN_COOLDOWN, CONFIG.AI_BASE_COOLDOWN - (level - 1 + modeScale) * CONFIG.AI_COOLDOWN_STEP);
  // 4 波一轮：前 3 波波内紧、第 4 波为间隙；(3*0.88+1.36)/4 = 1.0，平均产出不变
  const ph = CONFIG.WAVE_PHASE;
  const inBreather = state.wave % ph.groupSize === 0;
  state.aiCooldown = base * (inBreather ? ph.breatherScale : ph.innerScale);
  state.log.unshift(`敌军第 ${state.wave} 波抵达（${count} 字）${inBreather ? ' · 波间间隙' : ''}`);
}
