/**
 * COUNT WAR · 兵群（Crowd）
 * ------------------------------------------------------------------
 * 逻辑兵力可以远大于绘制上限：队形用黄金角螺旋铺在椭圆内（不是简单排格子），
 * 兵力越多半径越大（开方增长），视觉上「人多」是真的看得出来。
 *
 * 动画走「单图 + 程序化压弹摆动」：每个单位有自己的相位，纵向 squash、
 * 横向 stretch、上下 bob、轻微侧倾全部由代码算，不切第二张图。
 * 原因：两张 AI 立绘硬切会让跑动一闪一闪，且帧间锚点很难对齐。
 *
 * 减员是真的有动画：单位进入 dying 列表，边淡出边下沉，同时喷烟团。
 */

import { GAME_CONFIG as CFG } from "../../config/game.config.js";
import { get } from "../art/assets.js";

const GOLDEN_ANGLE = 2.399963229728653;
const C = CFG.crowd;

export class Crowd {
  /**
   * @param {object} o
   *   sprite: 主精灵名（soldier_back / zombie）
   *   eliteSprite: 精英精灵名（golem），可为空
   *   height: 单位在玩家深度处的像素高
   */
  constructor(o) {
    this.spriteName = o.sprite;
    this.height = o.height || CFG.view.unitHeight;
    this.max = C.maxRender;
    this.count = 0;
    this.visible = 0;
    this.squash = 0;              // 交战挤压 0..1
    this.tint = o.tint || null;   // 可选：'rgba(...)' 叠色（敌方受击闪白等）

    this.px = new Float32Array(this.max);
    this.pz = new Float32Array(this.max);
    this.phase = new Float32Array(this.max);
    this.scaleVar = new Float32Array(this.max);
    this.spawnT = new Float32Array(this.max);
    for (let i = 0; i < this.max; i++) {
      this.phase[i] = Math.random() * Math.PI * 2;
      this.scaleVar[i] = 0.9 + Math.random() * 0.2;
      this.spawnT[i] = 0;
    }
    this.dying = [];              // {x, z, t, dur, h, sprite}
    this.elites = [];             // {x, z, hp, maxHp, t, slamT}
    this._order = [];
    this._img = null;
    this._eliteImg = null;
    this._lastVisible = 0;
  }

  /** 设置逻辑兵力；绘制上限内的部分才进入队形 */
  setCount(n) {
    const next = Math.max(0, Math.min(CFG.player.maxCount, Math.round(n)));
    this.count = next;
    const vis = Math.min(next, this.max);
    if (vis > this.visible) {
      for (let i = this.visible; i < vis; i++) this.spawnT[i] = C.spawnPop;
    }
    this.visible = vis;
  }

  /** 死亡 count 个单位：立刻进入 dying 动画列表 */
  lose(count, atX, atZ) {
    const n = Math.min(this.visible, Math.max(0, Math.round(count)));
    for (let i = 0; i < n; i++) {
      const idx = this.visible - 1 - i;
      if (idx < 0) break;
      this.dying.push({
        x: this.px[idx] || atX || 0,
        z: this.pz[idx] || atZ || 0,
        t: C.deathPop, dur: C.deathPop,
        sprite: this.spriteName,
        h: this.height,
        seed: this.phase[idx]
      });
    }
    if (this.dying.length > 90) this.dying.splice(0, this.dying.length - 90);
    this.setCount(this.count - n);
  }

  /** 群体中心（HUD 数字牌、相机参考） */
  get centerX() { return this.visible ? this.px[0] : 0; }
  get centerZ() { return this.visible ? this.pz[0] : 0; }

  /** 队形半径（世界单位），交战时被挤压 */
  formationRadius() {
    const n = Math.max(1, this.visible);
    const raw = C.radiusBase + C.radiusPerSqrt * Math.sqrt(n);
    return Math.min(C.formationRadius, raw) * (1 - this.squash * 0.12);
  }

  /**
   * 推进队形：目标位置 = 领队 + 螺旋偏移；横向平滑、纵向刚性跟随。
   * @param leaderX 领队世界 x
   * @param leaderZ 领队世界 z
   */
  update(dt, time, leaderX, leaderZ) {
    const N = Math.max(1, this.visible);
    const radius = this.formationRadius();
    const depth = C.formationDepth * (1 - this.squash * 0.28);
    const follow = 1 - Math.exp(-C.followLerp * dt);

    for (let i = 0; i < this.visible; i++) {
      const a = i * GOLDEN_ANGLE;
      const rNorm = Math.sqrt((i + 0.5) / N);
      const tx = leaderX + Math.cos(a) * radius * rNorm;
      const tz = leaderZ + Math.sin(a) * radius * rNorm * depth;
      if (this.px[i] === 0 && this.pz[i] === 0) {
        this.px[i] = tx; this.pz[i] = tz;
      } else {
        this.px[i] += (tx - this.px[i]) * follow;
        this.pz[i] = tz;
      }
      if (this.spawnT[i] > 0) this.spawnT[i] = Math.max(0, this.spawnT[i] - dt);
    }

    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      d.t -= dt;
      if (d.t <= 0) this.dying.splice(i, 1);
    }

    for (const e of this.elites) {
      e.t += dt;
      e.slamT = Math.max(0, e.slamT - dt);
    }
  }

  /** 在军团最前排插入精英（石魔） */
  addElite(x, z, hp) {
    this.elites.push({ x, z, hp, maxHp: hp, t: Math.random() * 3, slamT: 0, alive: true });
  }

  /**
   * 绘制（远 → 近）。由 game.js 在世界排序里调用，保证门/障碍/兵群互相遮挡正确。
   * @returns {Array} 该军团内按深度排序的绘制项
   */
  collect(camZ, time) {
    const img = get(this.spriteName);
    const out = [];
    if (!img) return out;
    const aspect = img.height / img.width;

    for (let i = 0; i < this.visible; i++) {
      const d = this.pz[i] - camZ;
      if (d < 0.4 || d > CFG.track.visibleDepth) continue;
      out.push({ kind: "unit", crowd: this, x: this.px[i], z: this.pz[i], d, i, aspect });
    }
    for (const e of this.elites) {
      if (!e.alive) continue;
      const d = e.z - camZ;
      if (d < 0.4 || d > CFG.track.visibleDepth) continue;
      out.push({ kind: "elite", crowd: this, x: e.x, z: e.z, d, ref: e, aspect: 1 });
    }
    for (const dy of this.dying) {
      const d = dy.z - camZ;
      if (d < 0.4 || d > CFG.track.visibleDepth) continue;
      out.push({ kind: "dying", crowd: this, x: dy.x, z: dy.z, d, ref: dy });
    }
    out.sort((a, b) => b.d - a.d);
    return out;
  }

  /** 由 game.js 拿到 project() 结果后调用绘制 */
  drawItem(ctx, view, camZ, item, time) {
    const p = view.project(item.x, item.z, camZ);
    if (!p) return;
    if (item.kind === "unit") return this._drawUnit(ctx, p, item, time);
    if (item.kind === "elite") return this._drawElite(ctx, p, item, time);
    return this._drawDying(ctx, p, item, time);
  }

  _shadow(ctx, p, w) {
    ctx.save();
    ctx.globalAlpha = 0.26 * Math.min(1, p.s * 1.6);
    ctx.fillStyle = "#1b2b3a";
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy, w * 0.42, w * 0.15, 0, 0, 6.2832);
    ctx.fill();
    ctx.restore();
  }

  _drawUnit(ctx, p, item, time) {
    const img = this._img || (this._img = get(this.spriteName));
    if (!img) return;
    const i = item.i;
    const spawnK = this.spawnT[i] > 0 ? 1 - this.spawnT[i] / C.spawnPop : 1;
    const bob = Math.sin(time * C.bobSpeed + this.phase[i]);
    const squash = 1 + Math.sin(time * C.bobSpeed * 2 + this.phase[i]) * C.squashAmp;
    const lean = Math.sin(time * 3.1 + this.phase[i]) * C.bobAmp;

    const h = this.height * p.s * this.scaleVar[i] * (0.35 + 0.65 * spawnK) * squash;
    const w = h * (img.width / img.height) * (2 - squash) * 0.86;
    const y = p.sy - h + bob * 3.2 * p.s;

    this._shadow(ctx, p, w);
    ctx.save();
    ctx.translate(p.sx, y + h / 2);
    ctx.rotate(lean * 0.16);
    ctx.globalAlpha = Math.min(1, 0.25 + spawnK);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  _drawElite(ctx, p, item, time) {
    const img = this._eliteImg || (this._eliteImg = get("golem"));
    const e = item.ref;
    if (!img) return;
    const h = 168 * p.s * 1.35;
    const w = h * (img.width / img.height);
    const breathe = 1 + Math.sin(time * 2.2 + e.t) * 0.035;
    const slamK = e.slamT > 0 ? Math.min(1, e.slamT / 0.28) : 0;
    const y = p.sy - h * breathe - slamK * 26 * p.s;

    this._shadow(ctx, p, w);
    ctx.save();
    ctx.translate(p.sx, y + h / 2);
    ctx.drawImage(img, -w / 2, -h / 2, w, h * breathe);
    ctx.restore();

    // 血条：精英必须看得见还剩多少，否则玩家不知道为什么要绕它
    const k = Math.max(0, e.hp / e.maxHp);
    const bw = w * 0.8, bh = Math.max(3, 9 * p.s);
    ctx.save();
    ctx.fillStyle = "rgba(12,20,32,.72)";
    ctx.fillRect(p.sx - bw / 2, y - bh * 1.8, bw, bh);
    ctx.fillStyle = k > 0.5 ? "#FFC107" : k > 0.25 ? "#FF8A3D" : "#E5453B";
    ctx.fillRect(p.sx - bw / 2, y - bh * 1.8, bw * k, bh);
    ctx.restore();
  }

  _drawDying(ctx, p, item, time) {
    const dy = item.ref;
    const img = get(dy.sprite);
    if (!img) return;
    const k = Math.max(0, dy.t / dy.dur);
    const h = dy.h * p.s * (0.6 + 0.4 * k);
    const w = h * (img.width / img.height);
    ctx.save();
    ctx.globalAlpha = k * 0.85;
    ctx.translate(p.sx, p.sy - h / 2 + (1 - k) * 14 * p.s);
    ctx.rotate((1 - k) * 1.1);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
    this._shadow(ctx, p, w * k);
  }

  clear() {
    this.count = 0;
    this.visible = 0;
    this.dying.length = 0;
    this.elites.length = 0;
    this.px.fill(0);
    this.pz.fill(0);
    this.spawnT.fill(0);
  }
}

export default Crowd;
