/**
 * COUNT WAR · 启动入口
 * ------------------------------------------------------------------
 * 顺序：SDK 初始化 → 域名校验 → 素材预载（进度给开屏条）→ 构建 UI/Game
 * → 绑定回调 → 主循环。任何一步失败都不能卡住画面：素材失败照样开局
 * （精灵缺失时由 scene 的底色 + 代码图形撑住），域名未授权则走遮罩倒计时。
 */

import { GAME_CONFIG as CFG } from "../config/game.config.js";
import { LEVELS } from "../config/levels.js";
import { preload } from "./art/assets.js";
import { i18n } from "./core/i18n.js";
import { SDK } from "./core/sdk.js";
import { save } from "./core/save.js";
import { audio } from "./core/audio.js";
import { fx } from "./core/fx.js";
import { ui } from "./ui/ui.js";
import { Game } from "./game/game.js";

const qs = new URLSearchParams(location.search);
const MIN_LOAD_MS = CFG.ui.loadingMinMs;
/** ?level=N：直接预览某一关（启动器会打印这个地址），超出范围自动夹住 */
const startLevel = Math.min(LEVELS.length, Math.max(1, (+qs.get("level") | 0) || save.unlocked));

function setMeta() {
  document.title = i18n.isZh
    ? `${CFG.meta.titleZh} — 免费网页塔防数字门游戏`
    : `${CFG.meta.title} — Free Number-Gate Army Runner`;
  const desc = document.querySelector('meta[name="description"]');
  if (desc && i18n.isZh) desc.content = "《数数军团》：在数字门之间做算术，把小兵滚成军团，再在桥头撞碎对岸的僵尸。免费网页游戏，无需下载。";
}

async function boot() {
  setMeta();
  ui.showLoading();
  SDK.init();
  audio.init();
  audio.setEnabled(save.data.settings.sound !== false);

  const locked = SDK.protect.guardDomain({
    onLock: (ms) => ui.showDomainLock(ms),
    onTick: (ms) => ui.updateDomainCountdown(ms)
  });
  if (locked) return;

  const t0 = performance.now();
  try {
    await preload((k) => ui.setLoadingProgress(k));
  } catch (e) {
    console.warn("[count-war] 素材预载异常，仍以缺图模式继续", e);
  }
  const left = MIN_LOAD_MS - (performance.now() - t0);
  if (left > 0) await new Promise((r) => setTimeout(r, left));

  const canvas = document.getElementById("game-canvas");
  const game = new Game(canvas, ui);
  window.__COUNT_WAR__ = game;                 // 自动化测试入口

  ui.on({
    play: () => { game.loadLevel(startLevel); game.arm(); },
    selectLevel: (id) => { game.loadLevel(id); game.arm(); },
    pause: () => game.pause(),
    resume: () => game.resume(),
    restart: () => { game.arm(); game.start(); },
    nextLevel: () => game.nextLevel(),
    toMenu: () => game.toMenu(),
    screenshot: () => game.capture(),
    quality: (q) => game.setQuality(q),
    revive: async () => {
      game.freeze = true;
      const ok = await game.revive();
      game.freeze = false;
      if (!ok) ui.showResult({ win: false, level: game.levelId, stars: 0, survivors: 0, peak: game.peak, coins: 0, canRevive: false });
    },
    rally: async () => {
      game.freeze = true;
      await game.rally();
      game.freeze = false;
    },
    /** 看广告把金币翻倍：未启用广告时直接翻倍（不阻塞） */
    doubleCoins: async () => {
      const ok = await SDK.ads.showRewarded("doubleCoins", ui);
      if (!ok) return;
      const gain = save.data.coins | 0;
      save.addCoins(Math.max(0, gain));
      ui.showResult({ win: true, level: game.levelId, stars: save.starsFor(game.levelId),
        survivors: game.ally.count, peak: game.peak, coins: gain, hasNext: game.levelId < LEVELS.length });
    }
  });

  // 开局先展示主菜单；关卡内容在点击 MARCH 之后才构建
  game.loadLevel(startLevel);
  ui.showMenu();
  ui.hideLoading();

  const onResize = () => {
    game.setQuality(save.data.settings.quality || "high");
    fx.clear();
  };
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
  game.setQuality(save.data.settings.quality || "high");

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) game.pause();
  });

  // 首次用户手势才允许出声（浏览器自动播放策略）
  const unlock = () => {
    audio.init();
    audio.resume();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);

  game.tick();
  SDK.trackLoad({ level: startLevel, lang: i18n.lang });
}

boot().catch((e) => {
  console.error("[count-war] 启动失败", e);
  const el = document.getElementById("loading");
  if (el) el.classList.add("hidden");
  document.getElementById("ui").innerHTML =
    `<div class="panel fatal"><h2>Failed to start</h2><p>${String(e && e.message || e)}</p></div>`;
});
