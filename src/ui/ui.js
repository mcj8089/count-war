/**
 * COUNT WAR · 全部 DOM 界面
 * ------------------------------------------------------------------
 * 开屏 / 主菜单 / 关卡选择 / HUD / 开局提示 / 引导 / 暂停 / 结算 /
 * 设置 / 分享 / 域名锁 / 广告遮罩。
 * 文案一律来自 config/locales.js（单一语言，禁止中英混排）；
 * 素材里不含任何文字，所有数字与标签都是代码渲染。
 * 界面结构在 JS 里生成，index.html 只留 #ui 空容器。
 */

import { t, i18n } from "../core/i18n.js";
import { save } from "../core/save.js";
import { LEVELS } from "../../config/levels.js";
import { GAME_CONFIG as CFG } from "../../config/game.config.js";
import { SDK } from "../core/sdk.js";
import { audio } from "../core/audio.js";

const IMG = "assets/images/";
const TIPS = ["loading_tip_1", "loading_tip_2", "loading_tip_3", "loading_tip_4"];

class UI {
  constructor() {
    this.root = document.getElementById("ui");
    this.cbs = {};
    this.modalOpen = false;
    this.currentLevel = save.unlocked;
    this._build();
    this._bind();
  }

  on(map) { Object.assign(this.cbs, map); }
  cb(name, ...args) { return this.cbs[name] ? this.cbs[name](...args) : undefined; }
  $(s) { return this.root.querySelector(s); }

  /* ================================================================ 骨架 */
  _build() {
    this.root.innerHTML = `
      <div id="loading">
        <div class="ld-ring"></div>
        <div class="ld-brand">${CFG.meta.brand}</div>
        <div class="ld-title">${t("game_title")}</div>
        <div class="ld-bar"><i></i></div>
        <div class="ld-status">${t("loading_status")}</div>
        <div class="ld-tip" id="ld-tip"></div>
      </div>

      <div id="menu" class="hidden">
        <div class="mn-top">
          <div class="mn-stars" id="mn-stars"></div>
          <div class="mn-coins" id="mn-coins"></div>
          <div class="mn-btns">
            <button class="icon-btn" data-act="help" style="background-image:url(${IMG}icon_question.png)" aria-label="${t("help")}"></button>
            <button class="icon-btn" data-act="settings" aria-label="${t("settings")}">⚙</button>
            <button class="icon-btn" data-act="share" aria-label="${t("share")}">↗</button>
          </div>
        </div>
        <div class="mn-mid">
          <h1 class="mn-title">${t("game_title")}</h1>
          <p class="mn-sub">${t("game_sub")}</p>
          <button class="btn primary mn-play" data-act="play"><span id="mn-play-label">${t("play")}</span></button>
        </div>
        <div class="mn-zonebar" id="mn-zonebar"></div>
        <div class="mn-grid" id="mn-grid"></div>
        <div class="mn-foot">${CFG.meta.brand}</div>
      </div>

      <div id="ready" class="hidden">
        <div class="rd-inner">
          <div class="rd-level" id="rd-level"></div>
          <div class="rd-obj">${t("hud_objective")}</div>
          <div class="rd-key">${t("guide_start")}</div>
          <div class="rd-ctl">${t("guide_keys")} · ${t("guide_touch")}</div>
        </div>
      </div>

      <div id="hud" class="hidden">
        <div class="hd-top">
          <div class="hd-army">
            <img src="${IMG}icon_soldier.png" alt="" /><b id="hd-count">0</b>
            <span id="hd-peak"></span>
          </div>
          <div class="hd-mid">
            <div class="hd-level" id="hd-level"></div>
            <div class="hd-track"><i id="hd-fill"></i><em id="hd-dot"></em></div>
          </div>
          <div class="hd-right">
            <div class="hd-coins"><img src="${IMG}icon_coin.png" alt="" /><b id="hd-coins">0</b></div>
            <button class="icon-btn" data-act="pause" aria-label="${t("pause")}">❚❚</button>
          </div>
        </div>
        <div class="hd-toast-line hidden" id="hd-gate"></div>
        <button class="hd-rally hidden" data-act="rally" id="hd-rally">+ ${t("gate_add_label")}</button>
      </div>

      <div id="toasts"></div>
      <div class="overlay hidden" id="modal"></div>
      <div class="overlay hidden" id="guide"></div>
      <div class="overlay hidden" id="domain-lock"></div>
      <div class="overlay hidden" id="ad-overlay"></div>
    `;

    this.loadingEl = this.$("#loading");
    this.menuEl = this.$("#menu");
    this.hudEl = this.$("#hud");
    this.readyEl = this.$("#ready");
    this.modalEl = this.$("#modal");
    this.guideEl = this.$("#guide");
    const rt = document.getElementById("rotate-text");
    if (rt) rt.textContent = t("rotate_hint");
  }

  /* ================================================================ 委托 */
  _bind() {
    document.body.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const act = btn.dataset.act;
      audio.play("click", { bus: "ui" });
      switch (act) {
        case "play": this.cb("play"); break;
        case "selectLevel": {
          const id = +btn.dataset.id;
          if (!save.isUnlocked(id)) { this.toast(t("toast_locked"), "warn"); break; }
          this.currentLevel = id;
          this.cb("selectLevel", id);
          break;
        }
        case "pause": this.cb("pause"); break;
        case "resume": this.closePanel(); this.cb("resume"); break;
        case "restart": this.closePanel(); this.cb("restart"); break;
        case "next": this.closePanel(); this.cb("nextLevel"); break;
        case "retry": this.closePanel(); this.cb("restart"); break;
        case "menu": this.closePanel(); this.cb("toMenu"); break;
        case "revive": this.cb("revive"); break;
        case "rally": this.cb("rally"); break;
        case "double": this.cb("doubleCoins"); break;
        case "levels": this.showMenu(); break;
        case "help": this.showHelp(); break;
        case "settings": this.showSettings(); break;
        case "share": this.showShare(); break;
        case "close": this.closePanel(); break;
        case "sound": {
          const on = !save.data.settings.sound;
          save.setSetting("sound", on);
          audio.setEnabled(on);
          this.showSettings();
          break;
        }
        case "shake": {
          const on = !save.data.settings.shake;
          save.setSetting("shake", on);
          this.showSettings();
          break;
        }
        case "quality": {
          const q = save.data.settings.quality === "high" ? "low" : "high";
          save.setSetting("quality", q);
          this.cb("quality", q);
          this.showSettings();
          break;
        }
        case "reset": this.showReset(); break;
        case "resetYes":
          save.reset();
          this.closePanel();
          this.toast(t("setting_reset_done"), "warn");
          this.showMenu();
          break;
        case "guideSkip": case "guideDone": this.hideGuide(); break;
        case "shareCopy": this._copyLink(); break;
        case "shareCard": this._saveCard(); break;
        case "shareWeb": this._webShare(); break;
        case "sharePlatform": this._openPlatform(btn.dataset.platform); break;
        default: this.cb(act, btn);
      }
    });

    this.root.addEventListener("input", (e) => {
      if (e.target && e.target.id === "nick-input") save.setNickname(e.target.value);
    });
  }

  /* ================================================================ 开屏 */
  showLoading() {
    this.loadingEl.classList.remove("hidden", "done");
    let i = 0;
    const tip = this.$("#ld-tip");
    const swap = () => { tip.textContent = t(TIPS[i++ % TIPS.length]); };
    swap();
    this._tipTimer = setInterval(swap, 2400);
  }

  /** 素材加载进度 0..1 → 进度条 */
  setLoadingProgress(k) {
    const bar = this.$("#loading .ld-bar > i");
    if (bar) bar.style.width = Math.round(Math.max(0, Math.min(1, k)) * 100) + "%";
  }

  hideLoading() {
    clearInterval(this._tipTimer);
    this.loadingEl.classList.add("done");
    setTimeout(() => this.loadingEl.classList.add("hidden"), 560);
  }

  /* ================================================================ 域名锁 */
  showDomainLock(delayMs) {
    const el = this.$("#domain-lock");
    el.innerHTML = `<div class="panel"><h2>${t("domain_lock_title")}</h2>
      <p>${t("domain_lock_msg")}</p>
      <div class="lock-count" id="lock-count">${(delayMs / 1000).toFixed(1)}</div>
      <p class="dim">${CFG.meta.brand}</p></div>`;
    el.classList.remove("hidden");
  }
  updateDomainCountdown(ms) {
    const el = document.getElementById("lock-count");
    if (el) el.textContent = (ms / 1000).toFixed(1);
  }

  showAdOverlay() {
    const el = this.$("#ad-overlay");
    el.innerHTML = `<div class="panel"><h2>${t("loading_status")}</h2><p class="dim">${CFG.meta.brand}</p></div>`;
    el.classList.remove("hidden");
  }
  hideAdOverlay() { this.$("#ad-overlay").classList.add("hidden"); }

  /* ================================================================ 菜单 */
  showMenu() {
    this.closePanel(true);
    this.currentLevel = save.unlocked;
    this.menuEl.classList.remove("hidden");
    this.hudEl.classList.add("hidden");
    this.readyEl.classList.add("hidden");

    const total = save.totalStars;
    this.$("#mn-stars").innerHTML = `<img src="${IMG}icon_star.png" alt="" /><b>${total}</b><span>${t("stars")} · ${LEVELS.length}</span>`;
    this.$("#mn-coins").innerHTML = `<img src="${IMG}icon_coin.png" alt="" /><b>${save.data.coins | 0}</b>`;
    this.$("#mn-play-label").textContent = total > 0 ? t("continue") : t("play");

    // 区段标签：每 6 关一段，让玩家知道自己在哪一段（入口层平铺，不做二级弹窗）
    const zoneIds = {};
    for (const L of LEVELS) {
      const key = L.zoneKey;
      (zoneIds[key] = zoneIds[key] || { from: L.id, to: L.id }).to = L.id;
    }
    this.$("#mn-zonebar").innerHTML = Object.keys(zoneIds).map((k) => {
      const z = zoneIds[k];
      return `<span class="zn">${i18n.zoneName(k.replace("zone_", ""))} <b>${z.from}-${z.to}</b></span>`;
    }).join("");

    this.$("#mn-grid").innerHTML = LEVELS.map((L) => {
      const unlocked = save.isUnlocked(L.id);
      const stars = save.starsFor(L.id);
      const best = save.bestFor(L.id);
      return `<button class="lv-cell ${unlocked ? "" : "locked"}" data-act="selectLevel" data-id="${L.id}"
        ${unlocked ? "" : "disabled"}>
        <span class="lv-no">${L.id}</span>
        <span class="lv-name">${t(L.nameKey)}</span>
        <span class="lv-stars">${[1, 2, 3].map((s) => `<i class="${s <= stars ? "on" : ""}"></i>`).join("")}</span>
        <span class="lv-best">${unlocked ? (best ? t("best") + " " + best : t("level") + " " + L.id) : t("locked")}</span>
      </button>`;
    }).join("");
  }
  hideMenu() { this.menuEl.classList.add("hidden"); }

  /* ================================================================ 局内 */
  /** ready：显示 LVL + 目标 + CLICK TO START，HUD 同步出现 */
  onArm(game) {
    this.hideMenu();
    this.closePanel(true);
    this.readyEl.classList.remove("hidden");
    this.hudEl.classList.remove("hidden");
    this.$("#rd-level").textContent = `${t("level")} ${game.levelId} · ${t(game.level.nameKey)}`;
    this.updateHUD(game.hudData());
  }

  onGameStart() {
    this.readyEl.classList.add("hidden");
    this.hudEl.classList.remove("hidden");
  }

  updateHUD(d) {
    this.$("#hd-count").textContent = d.count;
    this.$("#hd-peak").textContent = d.peak > d.count ? "▲" + d.peak : "";
    this.$("#hd-level").textContent = `${t("hud_level")} ${d.level} ${t("of_levels")} ${LEVELS.length} · ${d.levelName}`;
    const pct = Math.round(d.progress * 100);
    this.$("#hd-fill").style.width = pct + "%";
    this.$("#hd-dot").style.left = pct + "%";
    this.$("#hd-coins").textContent = save.data.coins | 0;
    const hud = this.$(".hd-army");
    hud.classList.toggle("fight", !!d.battling);
    const gate = this.$("#hd-gate");
    if (d.battling) {
      gate.classList.remove("hidden");
      gate.textContent = `${t("hud_battle")} · ${t("hud_enemy")} ${d.enemy} · ${t("hud_count")} ${d.count}`;
    } else {
      gate.classList.add("hidden");
    }
    this.$("#hd-rally").classList.toggle("hidden", !d.canRally);
  }

  toast(text, kind) {
    const box = this.$("#toasts");
    const el = document.createElement("div");
    el.className = "toast " + (kind || "");
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => el.classList.add("out"), CFG.ui.toastMs - 320);
    setTimeout(() => el.remove(), CFG.ui.toastMs);
    while (box.children.length > 4) box.firstChild.remove();
  }

  /* ================================================================ 面板 */
  openPanel(html, opts = {}) {
    this.modalEl.innerHTML = `<div class="panel ${opts.wide ? "wide" : ""}">${html}</div>`;
    this.modalEl.classList.remove("hidden");
    this.modalOpen = true;
  }
  closePanel() {
    this.modalEl.classList.add("hidden");
    this.modalOpen = false;
  }

  showPause() {
    this.openPanel(`<h2>${t("pause_title")}</h2>
      <div class="btn-col">
        <button class="btn primary" data-act="resume">${t("pause_resume")}</button>
        <button class="btn" data-act="restart">${t("pause_restart")}</button>
        <button class="btn" data-act="help">${t("help")}</button>
        <button class="btn" data-act="menu">${t("pause_menu")}</button>
      </div>`);
  }

  /** 结算：星级 / 存活 / 峰值 / 金币，并说清「为什么赢/为什么输」 */
  showResult(r) {
    this.readyEl.classList.add("hidden");
    this.hudEl.classList.add("hidden");
    const stars = [1, 2, 3].map((s) =>
      `<i class="rs ${s <= r.stars ? "on" : ""}"></i>`).join("");
    const why = r.win
      ? t("result_why_win", { n: r.peak })
      : t("result_why_lose", { n: r.enemy || 0 });
    const next = r.win && r.hasNext
      ? `<button class="btn primary" data-act="next">${t("result_next")}</button>` : "";
    const revive = !r.win && r.canRevive
      ? `<button class="btn good" data-act="revive">${t("result_revive")}<small>${t("result_revive_hint")}</small></button>` : "";
    const dbl = r.win && r.coins > 0
      ? `<button class="btn" data-act="double">${t("result_double")} +${r.coins}</button>` : "";
    this.openPanel(`
      <h2>${r.win ? t("result_win_title") : t("result_lose_title")}</h2>
      <div class="rs-row">${stars}</div>
      <div class="stat-grid">
        <div><b>${r.survivors}</b><span>${t("result_survivors")}</span></div>
        <div><b>${r.peak}</b><span>${t("result_peak")}</span></div>
        <div><b>${r.win ? Math.round((r.ratio || 0) * 100) + "%" : Math.max(0, r.peak - r.survivors)}</b>
          <span>${r.win ? t("result_progress") : t("result_lost")}</span></div>
        <div><b>+${r.coins}</b><span>${t("result_coins")}</span></div>
      </div>
      <p class="why">${why}</p>
      ${r.newBest ? `<p class="newbest">${t("toast_newbest")} · ${t("best")} ${r.best}</p>` : ""}
      <div class="btn-col">
        ${next}${revive}${dbl}
        <div class="btn-row">
          ${r.win ? `<button class="btn" data-act="retry">${t("result_retry")}</button>` : ""}
          <button class="btn" data-act="share">${t("share")}</button>
          <button class="btn" data-act="menu">${t("result_menu")}</button>
        </div>
      </div>`);
  }

  showHelp() {
    const secs = ["move", "gate", "hit", "fight", "star"].map((k) =>
      `<div class="help-sec"><h3>${t("help_" + k + "_t")}</h3><p>${t("help_" + k + "_b")}</p></div>`).join("");
    this.openPanel(`<h2>${t("help_title")}</h2><div class="help-list">${secs}</div>
      <button class="btn primary" data-act="close">${t("help_close")}</button>`, { wide: true });
  }

  showSettings() {
    const s = save.data.settings;
    this.openPanel(`<h2>${t("settings_title")}</h2>
      <div class="set-row"><span>${t("setting_sound")}</span>
        <button class="btn small" data-act="sound">${s.sound ? t("sound_on") : t("sound_off")}</button></div>
      <div class="set-row"><span>${t("setting_shake")}</span>
        <button class="btn small" data-act="shake">${s.shake ? t("sound_on") : t("sound_off")}</button></div>
      <div class="set-row"><span>${t("setting_quality")}</span>
        <button class="btn small" data-act="quality">${s.quality === "high" ? t("setting_quality_high") : t("setting_quality_low")}</button></div>
      <div class="set-row"><span>${t("setting_reset")}</span>
        <button class="btn small danger" data-act="reset">${t("confirm")}</button></div>
      <button class="btn" data-act="close">${t("close")}</button>`);
  }

  showReset() {
    this.openPanel(`<h2>${t("setting_reset")}</h2><p>${t("setting_reset_q")}</p>
      <div class="btn-row">
        <button class="btn danger" data-act="resetYes">${t("confirm")}</button>
        <button class="btn" data-act="close">${t("cancel")}</button>
      </div>`);
  }

  showGuide() {
    const steps = ["guide_step_1", "guide_step_2", "guide_step_3"].map((k, i) =>
      `<div class="gd-step"><b>${i + 1}</b><p>${t(k)}</p></div>`).join("");
    this.guideEl.innerHTML = `<button class="gd-skip" data-act="guideSkip">${t("skip")}</button>
      <div class="panel"><h2>${t("guide_title")}</h2>${steps}
      <p class="dim">${t("guide_keys")} · ${t("guide_touch")}</p>
      <button class="btn primary" data-act="guideDone">${t("ok")}</button></div>`;
    this.guideEl.classList.remove("hidden");
  }
  hideGuide() {
    this.guideEl.classList.add("hidden");
    save.markGuideDone();
  }

  /* ================================================================ 分享 */
  _caption() {
    const nick = save.data.nickname || "Player";
    const lvl = this.currentLevel || save.unlocked;
    const line = t("share_score_line", { level: lvl, count: save.bestFor(lvl) || CFG.player.startCount });
    return `${t("share_preview", { nickname: nick })} — ${line} ${location.origin + location.pathname}`;
  }

  showShare() {
    const nick = (save.data.nickname || "").replace(/"/g, "&quot;");
    const plats = CFG.share.platforms.map((p) =>
      `<button class="pl" data-act="sharePlatform" data-platform="${p}">${p.toUpperCase()}</button>`).join("");
    this.openPanel(`<h2>${t("share_title")}</h2>
      <div class="nick-row"><span>${t("share_nickname")}</span>
        <input id="nick-input" maxlength="${CFG.share.nicknameMax}" placeholder="${t("share_nickname_ph")}" value="${nick}" /></div>
      <div class="cap">${this._caption()}</div>
      <div class="pl-grid">${plats}</div>
      <div class="btn-row">
        <button class="btn" data-act="shareCopy">${t("share_link")}</button>
        <button class="btn" data-act="shareCard">${t("share_card")}</button>
        <button class="btn" data-act="close">${t("close")}</button>
      </div>`, { wide: true });
  }

  _openPlatform(p) {
    const text = encodeURIComponent(this._caption());
    const url = encodeURIComponent(location.origin + location.pathname);
    const map = {
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}&quote=${text}`,
      x: `https://twitter.com/intent/tweet?text=${text}`,
      reddit: `https://www.reddit.com/submit?url=${url}&title=${text}`,
      whatsapp: `https://wa.me/?text=${text}`,
      telegram: `https://t.me/share/url?url=${url}&text=${text}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
      discord: "https://discord.com/channels/@me",
      youtube: "https://www.youtube.com/upload",
      tiktok: "https://www.tiktok.com/upload",
      instagram: "https://www.instagram.com/"
    };
    const href = map[p];
    if (!href) return;
    SDK.trackShare({ platform: p });
    window.open(href, "_blank", "noopener");
    if (["discord", "youtube", "tiktok", "instagram"].includes(p)) this.toast(t("share_link_done"), "good");
  }

  async _copyLink() {
    const text = this._caption();
    try {
      await navigator.clipboard.writeText(text);
      this.toast(t("share_link_done"), "good");
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); this.toast(t("share_link_done"), "good"); }
      catch (err) { this.toast(text, ""); }
      ta.remove();
    }
    SDK.trackShare({ platform: "copy" });
  }

  /** 1200×630 分享卡：游戏画面 + 数字，全部代码绘制（素材无字） */
  _saveCard() {
    const shot = this.cb("screenshot");
    const c = document.createElement("canvas");
    c.width = CFG.share.cardWidth;
    c.height = CFG.share.cardHeight;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, c.width, c.height);
    grad.addColorStop(0, "#0E2237");
    grad.addColorStop(1, "#16456B");
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    const draw = (img) => {
      if (img) {
        const s = Math.max(c.width / img.width, (c.height - 90) / img.height);
        const w = img.width * s, h = img.height * s;
        g.save();
        g.globalAlpha = 0.9;
        g.drawImage(img, (c.width - w) / 2, 10, w, h);
        g.restore();
      }
      g.fillStyle = "rgba(8,18,30,.82)";
      g.fillRect(0, c.height - 84, c.width, 84);
      g.textBaseline = "middle";
      g.font = '900 40px "Trebuchet MS", Arial, sans-serif';
      g.fillStyle = "#FFE7A6";
      g.fillText(t("game_title"), 28, c.height - 46);
      g.font = '600 26px "Trebuchet MS", Arial, sans-serif';
      g.fillStyle = "#CFE7FA";
      const lvl = this.currentLevel || save.unlocked;
      g.fillText(t("share_score_line", { level: lvl, count: save.bestFor(lvl) || CFG.player.startCount })
        + "  ·  " + CFG.meta.brand, 28, c.height - 24);
      const a = document.createElement("a");
      a.href = c.toDataURL("image/png");
      a.download = CFG.meta.id + "-card.png";
      a.click();
      this.toast(t("share_card"), "good");
    };
    if (!shot) { draw(null); return; }
    const im = new Image();
    im.onload = () => draw(im);
    im.onerror = () => draw(null);
    im.src = shot;
  }

  async _webShare() {
    if (!navigator.share) { this._copyLink(); return; }
    try { await navigator.share({ title: CFG.meta.title, text: this._caption(), url: location.href }); }
    catch (e) { /* 用户取消 */ }
  }
}

export const ui = new UI();
export default ui;
