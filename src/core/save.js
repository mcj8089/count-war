/**
 * COUNT WAR · 存档
 * localStorage 持久化：解锁关卡 / 每关星级 / 每关峰值兵力 / 金币 / 设置 / 昵称。
 * 写入走 SDK.save（带校验和防篡改）；读不到或校验失败时回退默认值。
 */
import { SDK } from "./sdk.js";
import { LEVELS } from "../../config/levels.js";

const KEY = "count_war_save_v1";

const DEFAULTS = {
  unlocked: 1,
  stars: {},          // { levelId: 0..3 }
  bestArmy: {},       // { levelId: 通关时的峰值兵力 }
  coins: 0,
  settings: { sound: true, shake: true, quality: "high" },
  nickname: "",
  guideDone: false
};

class Save {
  constructor() { this.data = this._load(); }

  _load() {
    const raw = SDK.save.read(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    return {
      ...structuredClone(DEFAULTS), ...raw,
      stars: { ...(raw.stars || {}) },
      bestArmy: { ...(raw.bestArmy || {}) },
      coins: Math.max(0, raw.coins | 0),
      settings: { ...DEFAULTS.settings, ...(raw.settings || {}) }
    };
  }

  flush() { SDK.save.write(KEY, this.data); }

  get unlocked() { return Math.min(LEVELS.length, Math.max(1, this.data.unlocked | 0)); }
  isUnlocked(id) { return id <= this.unlocked; }
  starsFor(id) { return this.data.stars[id] | 0; }
  bestFor(id) { return this.data.bestArmy[id] | 0; }
  get totalStars() { return LEVELS.reduce((s, l) => s + this.starsFor(l.id), 0); }
  get maxStars() { return LEVELS.length * 3; }

  /**
   * 记录通关结果。
   * @returns {{newBest:boolean, stars:number, gained:number}}
   */
  clearLevel(id, stars, peakArmy, coins) {
    const prevStars = this.starsFor(id);
    const newBest = peakArmy > this.bestFor(id);
    if (stars > prevStars) this.data.stars[id] = stars;
    if (newBest) this.data.bestArmy[id] = peakArmy | 0;
    this.data.coins = Math.max(0, (this.data.coins | 0) + (coins | 0));
    if (id + 1 > this.data.unlocked && id + 1 <= LEVELS.length) this.data.unlocked = id + 1;
    this.flush();
    return { newBest, stars: Math.max(prevStars, stars), gained: coins | 0 };
  }

  addCoins(n) { this.data.coins = Math.max(0, (this.data.coins | 0) + (n | 0)); this.flush(); }

  setSetting(k, v) { this.data.settings[k] = v; this.flush(); }
  setNickname(v) { this.data.nickname = String(v || "").slice(0, 20); this.flush(); }
  markGuideDone() { this.data.guideDone = true; this.flush(); }

  reset() {
    this.data = structuredClone(DEFAULTS);
    this.flush();
  }
}

export const save = new Save();
export default save;
