/**
 * COUNT WAR · SDK 统一封装层
 * ------------------------------------------------------------------
 * 线上官方 SDK：https://pipygames.com/sdk/pipysdk.min.js（index.html 已引入）
 * 离线兜底：本地 src/sdk/gamesdk.js（window.GameSDK）
 * 两者都不可用时：内置 no-op 降级，保证游戏永远能跑。
 *
 * 统一对外提供：埋点 / 广告 / 域名校验 / 存档。
 * 域名白名单与广告位的权威配置在 config/domains.config.js 与 config/ads.config.js。
 */

import { DOMAIN_CONFIG } from "../../config/domains.config.js";
import { ADS_CONFIG } from "../../config/ads.config.js";

const BACKEND_GLOBALS = ["PipySDK", "PipyGameSDK", "GameSDK"];
const BUFFER_KEY = "count_war_events_v1";
const APP_ID = "count-war";
const MAX_BUFFER = 200;

function backend() {
  for (const name of BACKEND_GLOBALS) {
    const s = window[name];
    if (s && typeof s === "object" &&
        (typeof s.track === "function" || typeof s.trackCustom === "function" ||
         (s.ads && typeof s.ads.showRewarded === "function") || typeof s.init === "function")) {
      return s;
    }
  }
  return null;
}

function localBuffer(event) {
  try {
    const raw = localStorage.getItem(BUFFER_KEY);
    const list = raw ? JSON.parse(raw) : [];
    list.push({ ...event, ts: Date.now(), host: location.hostname });
    while (list.length > MAX_BUFFER) list.shift();
    localStorage.setItem(BUFFER_KEY, JSON.stringify(list));
  } catch (e) { /* 隐私模式：静默 */ }
}

function emit(name, payload) {
  const p = payload || {};
  const s = backend();
  try {
    if (s) {
      const cap = name.charAt(0).toUpperCase() + name.slice(1);
      const fn = s["track" + cap] || (typeof s.trackCustom === "function" ? s.trackCustom : s.track);
      if (typeof fn === "function") {
        if (fn === s.trackCustom) fn.call(s, name, p);
        else if (fn === s.track) fn.call(s, name, p);
        else fn.call(s, p);
      }
    }
  } catch (e) { /* 线上 SDK 接口差异不影响游玩 */ }
  localBuffer({ event: name, ...p });
}

/** 模块级广告判定，避免对象方法内 this 指向歧义 */
function adsEnabled() {
  const s = backend();
  if (s && s.ads && typeof s.ads.enabled !== "undefined") return !!s.ads.enabled && ADS_CONFIG.enabled;
  return ADS_CONFIG.enabled;
}
function canShowAd(placement) {
  const s = backend();
  if (s && s.ads && typeof s.ads.canShow === "function") {
    try { return !!s.ads.canShow(placement); } catch (e) { return true; }
  }
  return true;
}

function normalizeHost(h) { return String(h || "").toLowerCase().replace(/\.$/, ""); }
function matchHost(host, pattern) {
  const h = normalizeHost(host);
  let p = normalizeHost(pattern);
  if (!h || !p) return false;
  if (p.startsWith("*.")) p = p.slice(2);
  return h === p || h.endsWith("." + p);
}

class SDKFacade {
  constructor() {
    this.inited = false;
    this.backendName = "none";
    this.onPauseRequest = null;
  }

  /** 启动时调用一次，合并域名 / 广告配置并接管反调试回调 */
  init() {
    if (this.inited) return this;
    this.inited = true;
    const s = backend();
    this.backendName = window.PipySDK ? "pipysdk" : (window.GameSDK ? "local-gamesdk" : "builtin-fallback");
    try {
      if (s && typeof s.init === "function") {
        s.init({ domain: DOMAIN_CONFIG, ads: ADS_CONFIG, appId: APP_ID });
      }
      if (s && s.protect && typeof s.protect.onPauseRequest === "function") {
        s.protect.onPauseRequest(() => { this.onPauseRequest && this.onPauseRequest(); });
      }
    } catch (e) { /* 配置格式差异：忽略 */ }
    emit("load", { level: 0 });
    return this;
  }

  /* ---------------- 埋点 ---------------- */
  track(name, payload) { emit(name, payload); }
  trackLoad(p) { emit("load", p); }
  trackStart(p) { emit("start", p); }
  trackWin(p) { emit("win", p); }
  trackFail(p) { emit("fail", p); }
  trackRevive(p) { emit("revive", p); }
  trackAd(p) { emit("ad", p); }
  trackShare(p) { emit("share", p); }
  trackCustom(name, p) { emit(name, p); }

  /* ---------------- 广告 ---------------- */
  ads = {
    get enabled() {
      const s = backend();
      if (s && s.ads && typeof s.ads.enabled !== "undefined") {
        return !!s.ads.enabled && ADS_CONFIG.enabled;
      }
      return ADS_CONFIG.enabled;
    },
    canShow(placement) {
      const s = backend();
      if (s && s.ads && typeof s.ads.canShow === "function") {
        try { return !!s.ads.canShow(placement); } catch (e) { return true; }
      }
      return true;
    },
    /** 激励视频：未启用时自动降级为「直接成功」，不弹任何广告按钮、不阻塞发奖 */
    async showRewarded(placement, ui) {
      if (!adsEnabled()) return true;
      const s = backend();
      emit("ad", { placement, phase: "request" });
      if (ui && ui.showAdOverlay) ui.showAdOverlay(placement);
      let ok = true;
      try {
        if (s && s.ads && typeof s.ads.showRewarded === "function") {
          ok = await s.ads.showRewarded(placement);
        } else {
          await new Promise(r => setTimeout(r, ADS_CONFIG.global.simulateMs));
        }
      } catch (e) { ok = false; }
      if (ui && ui.hideAdOverlay) ui.hideAdOverlay();
      emit("ad", { placement, phase: "result", ok: !!ok });
      return !!ok;
    },
    showInterstitial(placement) {
      if (!adsEnabled() || !canShowAd(placement)) return;
      const s = backend();
      emit("ad", { placement, phase: "interstitial" });
      try {
        if (s && s.ads && typeof s.ads.showInterstitial === "function") {
          s.ads.showInterstitial(placement);
        }
      } catch (e) { /* 静默 */ }
    }
  };

  /* ---------------- 域名校验 ---------------- */
  protect = {
    get allowed() {
      if (!DOMAIN_CONFIG.enabled) return true;
      if (DOMAIN_CONFIG.allowFileProtocol && location.protocol === "file:") return true;
      if (DOMAIN_CONFIG.allowIframe) {
        try { if (window.self !== window.top) return true; } catch (e) { /* 跨域 iframe */ }
      }
      return DOMAIN_CONFIG.allowedHosts.some(p => matchHost(location.hostname, p));
    },
    /** 返回 true = 未授权（外层显示遮罩并倒计时跳转） */
    guardDomain({ onLock, onTick } = {}) {
      const s = backend();
      if (s && s.protect && typeof s.protect.guardDomain === "function") {
        try { s.protect.guardDomain({ onLock: () => {}, onTick: () => {} }); } catch (e) {}
      }
      if (this.allowed) return false;
      emit("domain_blocked", { host: location.hostname });
      const delay = DOMAIN_CONFIG.redirectDelayMs;
      onLock && onLock(delay);
      const t0 = performance.now();
      const tick = () => {
        const left = Math.max(0, delay - (performance.now() - t0));
        onTick && onTick(left);
        if (left <= 0) {
          try { location.href = DOMAIN_CONFIG.redirectUrl; } catch (e) {}
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      return true;
    }
  };

  /* ---------------- 存档（带校验和防篡改，结构始终为纯游戏数据） ---------------- */
  save = {
    write(key, obj) {
      try {
        const body = JSON.stringify(obj);
        let sum = 0;
        for (let i = 0; i < body.length; i++) sum = (sum * 31 + body.charCodeAt(i)) >>> 0;
        localStorage.setItem(key, JSON.stringify({ v: 1, sum, data: obj }));
      } catch (e) { /* 静默 */ }
    },
    read(key) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const wrap = JSON.parse(raw);
        if (!wrap || wrap.v !== 1 || !wrap.data) return wrap && wrap.unlocked ? wrap : null;
        const body = JSON.stringify(wrap.data);
        let sum = 0;
        for (let i = 0; i < body.length; i++) sum = (sum * 31 + body.charCodeAt(i)) >>> 0;
        if (sum !== wrap.sum) return null;   // 被改过 → 丢弃
        return wrap.data;
      } catch (e) { return null; }
    }
  };
}

export const SDK = new SDKFacade();
export default SDK;
