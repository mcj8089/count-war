/**
 * 输入：键盘 A/D、←/→  +  鼠标/触摸拖动
 * 拖动采用「相对位移」而不是「跟随指针」，手感更接近同类跑酷游戏
 */
export class Input {
  constructor(target) {
    this.el = target || window;
    this.keyAxis = 0;
    this.pointerDelta = 0;
    this.dragging = false;
    this.lastX = 0;
    this.enabled = true;
    this._keys = { left: false, right: false };

    this._onKeyDown = (e) => {
      if (!this.enabled) return;
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        this._keys.left = true;
        this._sync();
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        this._keys.right = true;
        this._sync();
      }
    };
    this._onKeyUp = (e) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        this._keys.left = false;
        this._sync();
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        this._keys.right = false;
        this._sync();
      }
    };
    this._onDown = (e) => {
      if (!this.enabled) return;
      this.dragging = true;
      this.lastX = e.clientX;
      if (this.el.setPointerCapture && e.pointerId != null) {
        try {
          this.el.setPointerCapture(e.pointerId);
        } catch (err) {
          /* ignore */
        }
      }
    };
    this._onMove = (e) => {
      if (!this.enabled || !this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.pointerDelta += dx;
    };
    this._onUp = () => {
      this.dragging = false;
    };

    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    const dom = this.el.addEventListener ? this.el : window;
    dom.addEventListener("pointerdown", this._onDown);
    dom.addEventListener("pointermove", this._onMove);
    dom.addEventListener("pointerup", this._onUp);
    dom.addEventListener("pointercancel", this._onUp);
    dom.addEventListener("pointerleave", this._onUp);
    // 触摸拖动时禁止页面滚动
    if (dom !== window) {
      dom.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
      dom.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
    }
  }

  _sync() {
    this.keyAxis = (this._keys.right ? 1 : 0) - (this._keys.left ? 1 : 0);
  }

  /** 取走本帧累计的拖动像素 */
  consumeDrag() {
    const d = this.pointerDelta;
    this.pointerDelta = 0;
    return d;
  }

  reset() {
    this.pointerDelta = 0;
    this._keys.left = false;
    this._keys.right = false;
    this._sync();
  }
}
