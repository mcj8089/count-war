/**
 * 广告管理器（预留能力，当前默认关闭）
 * ------------------------------------------------------------------
 * 对外统一接口（游戏逻辑只认这三个）：
 *   ads.canShow('revive')            -> 是否可以展示（决定按钮显不显示）
 *   await ads.showRewarded('revive') -> true=看完发奖，false=未完成
 *   await ads.showInterstitial('stageClear', {level}) -> 插屏
 *
 * 想换广告平台：只改 config/ads.config.js，不用动游戏代码。
 */
export class Ads {
  constructor(config, i18n) {
    this.cfg = config;
    this.i18n = i18n;
    this.provider = null;
    this.ready = false;
    this.overlay = null; // 由 UI 注入：{ show(text), hide() }
    this.onAdStart = null;
    this.onAdEnd = null;
    this.usage = {}; // placement -> 次数
    this.lastShown = {}; // placement -> 时间戳
    this.playCount = 0;
    this.levelCount = 0;
  }

  bindOverlay(overlay) {
    this.overlay = overlay;
  }

  get enabled() {
    return !!this.cfg.enabled && this.cfg.provider !== "none";
  }

  async init() {
    if (!this.enabled) {
      this.ready = false;
      console.log("[Ads] 未启用（config/ads.config.js → enabled=false）");
      return;
    }
    try {
      this.provider = await this._createProvider(this.cfg.provider);
      this.ready = !!this.provider;
      console.log("[Ads] provider =", this.cfg.provider, "ready =", this.ready);
    } catch (e) {
      console.warn("[Ads] 初始化失败，降级为无广告:", e);
      this.ready = false;
    }
  }

  /** 每次开新局重置计数 */
  resetRun() {
    this.usage = {};
    this.playCount += 1;
    this.levelCount = 0;
  }

  onLevelCleared() {
    this.levelCount += 1;
  }

  canShow(name) {
    if (!this.enabled || !this.ready) return false;
    const p = this.cfg.placements[name];
    if (!p || p.enabled === false) return false;
    const used = this.usage[name] || 0;
    if (p.maxPerRun != null && used >= p.maxPerRun) return false;
    const last = this.lastShown[name] || 0;
    if (p.cooldownMs && Date.now() - last < p.cooldownMs) return false;
    if (p.format === "interstitial" && p.everyNLevels) {
      if (this.levelCount === 0 || this.levelCount % p.everyNLevels !== 0) return false;
    }
    return true;
  }

  async showRewarded(name) {
    if (!this.canShow(name)) return false;
    this.usage[name] = (this.usage[name] || 0) + 1;
    this.lastShown[name] = Date.now();
    this._fireStart();
    let granted = false;
    try {
      const res = await this._withTimeout(this.provider.rewarded(name), this.cfg.global.fillTimeoutMs);
      granted = res === true || res === "granted";
    } catch (e) {
      console.warn("[Ads] 激励广告失败:", e);
      granted = false;
    }
    this._fireEnd();
    return granted;
  }

  async showInterstitial(name, ctx) {
    if (!this.canShow(name)) return false;
    this.usage[name] = (this.usage[name] || 0) + 1;
    this.lastShown[name] = Date.now();
    this._fireStart();
    try {
      await this._withTimeout(this.provider.interstitial(name, ctx || {}), this.cfg.global.fillTimeoutMs);
    } catch (e) {
      console.warn("[Ads] 插屏失败:", e);
    }
    this._fireEnd();
    return true;
  }

  _fireStart() {
    if (this.cfg.global.muteAudioDuringAd && this.onAdStart) this.onAdStart();
  }

  _fireEnd() {
    if (this.cfg.global.muteAudioDuringAd && this.onAdEnd) this.onAdEnd();
  }

  _withTimeout(promise, ms) {
    return new Promise((resolve, reject) => {
      let done = false;
      const t = setTimeout(() => {
        if (!done) {
          done = true;
          reject(new Error("ad-timeout"));
        }
      }, ms);
      Promise.resolve(promise).then(
        (v) => {
          if (!done) {
            done = true;
            clearTimeout(t);
            resolve(v);
          }
        },
        (e) => {
          if (!done) {
            done = true;
            clearTimeout(t);
            reject(e);
          }
        }
      );
    });
  }

  // ------------------------------------------------------------ 平台适配
  async _createProvider(kind) {
    if (kind === "mock") return this._mockProvider();
    if (kind === "poki") {
      await this._loadScript(this.cfg.providerConfig.poki.sdkUrl);
      if (!window.PokiSDK) throw new Error("PokiSDK 未加载");
      if (window.PokiSDK.init) await window.PokiSDK.init();
      return {
        rewarded: async () => (await window.PokiSDK.rewardedBreak()) !== false,
        interstitial: async () => {
          if (window.PokiSDK.commercialBreak) await window.PokiSDK.commercialBreak();
        }
      };
    }
    if (kind === "crazygames") {
      await this._loadScript(this.cfg.providerConfig.crazygames.sdkUrl);
      const sdk = window.CrazyGames && window.CrazyGames.SDK;
      if (!sdk) throw new Error("CrazyGames SDK 未加载");
      if (sdk.game && sdk.game.loadingStart) sdk.game.loadingStart();
      return {
        rewarded: async () => {
          await sdk.ad.requestAd("rewarded");
          return true;
        },
        interstitial: async () => {
          await sdk.ad.requestAd("midgame");
        }
      };
    }
    if (kind === "custom") {
      const c = this.cfg.providerConfig.custom;
      if (c.scriptUrl) await this._loadScript(c.scriptUrl);
      const adapter = window[c.adapterGlobal];
      if (!adapter) throw new Error("自定义广告适配器不存在: " + c.adapterGlobal);
      return {
        rewarded: async (name) => adapter.showRewarded(this.cfg.placements[name] && this.cfg.placements[name].id),
        interstitial: async (name) =>
          adapter.showInterstitial(this.cfg.placements[name] && this.cfg.placements[name].id)
      };
    }
    throw new Error("未知广告平台: " + kind);
  }

  /** 本地假广告：显示占位遮罩，便于验证"看广告→发奖"链路 */
  _mockProvider() {
    const self = this;
    const run = (text) =>
      new Promise((resolve) => {
        if (self.overlay) self.overlay.show(text || self.i18n.t("ads.playing"));
        setTimeout(() => {
          if (self.overlay) self.overlay.hide();
          resolve(true);
        }, self.cfg.global.simulateMs);
      });
    return {
      rewarded: () => run(self.i18n.t("ads.playing")),
      interstitial: () => run(self.i18n.t("ads.playing")).then(() => true)
    };
  }

  _loadScript(url) {
    return new Promise((resolve, reject) => {
      if (!url) return resolve();
      const s = document.createElement("script");
      s.src = url;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("脚本加载失败: " + url));
      document.head.appendChild(s);
    });
  }
}
