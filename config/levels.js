/**
 * COUNT WAR · 关卡配置（24 关，满足 ≥20 关红线）
 * ------------------------------------------------------------------
 * 每关 = 固定 seed 的布局 + 门组数 + 机关数 + 中途敌群 + 石魔精英数 + 星级门槛。
 * 难度曲线来源：原作「数字门滚兵力 → 兵力差对撞」的功能位，数值按
 *   敌方规模 = 基础成长 ×（0.86~1.16 抖动）+ 我方峰值战力 × 比例
 * 比例从 0.52 起步、每关 +0.042，保证「带 30 人和带 500 人都要打」，
 * 不会出现后期白给。
 * 关卡名文案在 config/locales.js（level_name_N），本文件只放 nameKey。
 */

import { GAME_CONFIG } from "./game.config.js";

const L = GAME_CONFIG.levels;

/** 4 个区段：每 6 关一段，视觉与编成节奏不同（门密 / 机关多 / 敌群多 / 精英多） */
const ZONES = [
  { id: 1, key: "causeway", gateGroups: 3, obstacles: 1, squads: 0, elites: 0 },
  { id: 2, key: "span",     gateGroups: 4, obstacles: 2, squads: 1, elites: 0 },
  { id: 3, key: "towers",   gateGroups: 4, obstacles: 3, squads: 1, elites: 1 },
  { id: 4, key: "farbank",  gateGroups: 5, obstacles: 3, squads: 2, elites: 2 }
];

function zoneFor(level) {
  return ZONES[Math.min(ZONES.length - 1, Math.floor((level - 1) / 6))];
}

function buildLevels() {
  const out = [];
  for (let id = 1; id <= L.count; id++) {
    const z = zoneFor(id);
    const t = (id - 1) / (L.count - 1);              // 0..1 全局难度进度
    const inZone = ((id - 1) % 6);                    // 区内序号 0..5
    const seed = 9176 + id * 7919;

    const length = Math.round(L.baseLength + (id - 1) * L.lengthPerLevel + inZone * 4);
    const gateGroups = z.gateGroups + (inZone >= 4 ? 1 : 0);
    const obstacles = z.obstacles + Math.floor((id - 1) / L.obstacleEveryLevels) - (z.obstacles >= 3 ? 1 : 0);
    const squads = z.squads + (inZone === 5 ? 1 : 0);
    const elites = z.elites + (id >= 20 && inZone >= 3 ? 1 : 0);

    // 敌方规模：基础成长 + 区内微调；关底那波再乘 finalSquadMultiplier
    const enemyBase = Math.round(L.enemyBase * (1 + L.enemyGrowth * (id - 1)) * (1 + inZone * 0.06));
    const enemySquad = Math.max(6, Math.round(enemyBase * 0.55));

    out.push({
      id,
      nameKey: "level_name_" + id,
      zoneKey: "zone_" + z.key,
      seed,
      length,
      gateGroups: Math.max(2, gateGroups),
      obstacles: Math.max(0, obstacles),
      squads,
      elites,
      enemyBase,
      enemySquad,
      // 星级门槛（占峰值兵力比例）：1 星=打赢，2/3 星要求真的带够人冲过去
      starRatios: [0.34, 0.62],
      // 通关金币 = 存活兵力 × rewardCoinsPerUnit + 星数 × 奖励
      coinBonus: 20 + id * 6,
      difficulty: 1 + Math.floor(t * 4)
    });
  }
  return out;
}

export const LEVELS = buildLevels();

/** 取关（1 基），越界自动夹住 */
export function getLevel(id) {
  return LEVELS[Math.min(LEVELS.length, Math.max(1, id | 0)) - 1];
}

export default LEVELS;
