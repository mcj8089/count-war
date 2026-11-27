/**
 * COUNT WAR · 广告位配置
 * ------------------------------------------------------------------
 * 当前无广告账号 → enabled:false。此时不出现任何广告按钮，流程自动降级
 * （复活直接成功、翻倍金币直接翻倍、插屏直接跳过），不影响游玩。
 * 拿到账号后：改 enabled:true、provider 填 y8bridge / custom 并填广告位 id。
 * 严禁接入 Poki / CrazyGames 等竞品广告 SDK。
 */

export const ADS_CONFIG = {
  enabled: false,
  provider: "y8bridge",

  placements: {
    revive:       { id: "", type: "rewarded",     desc: "战败复活（保留当前兵力）" },
    rally:        { id: "", type: "rewarded",     desc: "关内重整：补一波兵" },
    doubleCoins:  { id: "", type: "rewarded",     desc: "结算金币翻倍" },
    stageClear:   { id: "", type: "interstitial", desc: "通关插屏" },
    gameOver:     { id: "", type: "interstitial", desc: "失败插屏" }
  },

  global: {
    simulateMs: 2200,        // mock 模式下的模拟时长
    cooldownMs: 45000        // 插屏最小间隔
  }
};

export default ADS_CONFIG;
