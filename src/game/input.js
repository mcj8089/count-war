/**
 * COUNT WAR · 输入
 * ------------------------------------------------------------------
 * 三种操作方式同时可用，谁最后动就听谁的：
 *   · 键盘 A / D、← / →：steerAxis() 返回 -1 / 0 / +1
 *   · 指针（鼠标 / 触摸）拖动：pointerX 给出期望的世界横坐标，军团平滑跟过去
 *   · 点击：ready 态开始，战斗中不消费
 * 拖动走「相对位移」而不是「绝对落点」，因为桥面在透视里上窄下宽，
 * 按落点瞄准会让手指离军团很远；位移量统一换算到 1080 设计基准，
 * 于是手机和桌面的手感一致。
 */

import { GAME_CONFIG as CFG } from "../../config/game.config.js";
import { DESIGN_H } from "./scene.js";

const P = CFG.player;

const KEY_LEFT = new Set(["a", "A", "ArrowLeft"]);
const KEY_RIGHT = new Set(["d", "D", "ArrowRight"]);

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.left = false;
    this.right = false;
    this.pointerX = 0;
    this.hasPointer = false;

    this._drag = null;          // {id, startClientX, startWorldX}
    this._bound = [];

    this._on = (el, ev, fn, opt) => {
      el.addEventListener(ev, fn, opt || false);
      this._bound.push([el, ev, fn, opt]);
    };

    this._on(window, "keydown", (e) => this._key(e, true));
    this._on(window, "keyup", (e) => this._key(e, false));
    this._on(canvas, "pointerdown", (e) => this._down(e));
    this._on(window, "pointermove", (e) => this._move(e));
    this._on(window, "pointerup", (e) => this._up(e));
    this._on(window, "pointercancel", (e) => this._up(e));
    this._on(canvas, "contextmenu", (e) => e.preventDefault());
    this._on(document, "visibilitychange", () => {
      if (document.hidden) {
        this.left = this.right = false;
        game.pause();
      }
    });
    this._on(window, "blur", () => { this.left = this.right = false; });
  }

  destroy() {
    for (const [el, ev, fn, opt] of this._bound) el.removeEventListener(ev, fn, opt);
    this._bound.length = 0;
  }

  reset() {
    this.left = this.right = false;
    this.hasPointer = false;
    this.pointerX = 0;
    this._drag = null;
  }

  /** -1 / 0 / +1；键盘优先（一按键盘就交还控制权） */
  steerAxis() {
    if (this.left && !this.right) return -1;
    if (this.right && !this.left) return 1;
    return 0;
  }

  _key(e, down) {
    if (down && (e.key === "Escape" || e.key === "p" || e.key === "P")) {
      const g = this.game;
      if (g.state === "playing" || g.state === "battle") g.pause();
      else if (g.state === "paused") g.resume();
      e.preventDefault();
      return;
    }
    if (down && (e.key === " " || e.key === "Enter")) {
      const g = this.game;
      if (g.state === "ready") { g.start(); e.preventDefault(); }
      return;
    }
    if (KEY_LEFT.has(e.key)) { this.left = down; this.hasPointer = false; }
    else if (KEY_RIGHT.has(e.key)) { this.right = down; this.hasPointer = false; }
  }

  /** css 横向位移 → 1080 设计基准像素 */
  _toDesignPx(dx) {
    const h = this.canvas.getBoundingClientRect().height || innerHeight;
    return dx * (DESIGN_H / h);
  }

  _down(e) {
    const g = this.game;
    if (g.state === "ready") { g.start(); return; }
    if (g.state !== "playing" && g.state !== "battle") return;
    if (this._drag) return;
    try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 非指针设备 */ }
    this._drag = { id: e.pointerId, clientX: e.clientX, world: g.playerX };
    this.hasPointer = true;
    this.pointerX = g.playerX;
  }

  _move(e) {
    if (!this._drag || e.pointerId !== this._drag.id) return;
    const d = this._toDesignPx(e.clientX - this._drag.clientX);
    // P.pointerPxPerUnit：每 P 设计像素 = 1 世界单位
    const next = this._drag.world + d / P.pointerPxPerUnit;
    const lim = CFG.track.crowdHalfWidth;
    this.pointerX = Math.max(-lim, Math.min(lim, next));
    this.hasPointer = true;
  }

  _up(e) {
    if (!this._drag || (e.pointerId != null && e.pointerId !== this._drag.id)) return;
    this._drag = null;
    // 松手后保持最后的目标位（军团停在那里），符合原作手感
  }
}

export default Input;
