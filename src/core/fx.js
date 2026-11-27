/**
 * COUNT WAR · 特效层（Canvas 2D）
 * 全部按设计基准 1920×1080 坐标绘制，运行时由主画布统一缩放。
 * 粒子走对象池，避免战斗中每帧新建对象；数字门光爆 / 命中火花 / 消散烟团
 * 都是代码生成的径向渐变，不依赖序列帧素材（对齐文档「粒子独立图层」）。
 */

const MAX_PARTICLES = 420;

class Fx {
  constructor() {
    this.items = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.items.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, r: 255, g: 255, b: 255, kind: 0, text: "", scale: 1 });
    }
    this.texts = [];
    for (let i = 0; i < 24; i++) this.texts.push({ on: false, x: 0, y: 0, vy: 0, life: 0, max: 1, text: "", color: "#fff", size: 40 });
    this.vignette = 0;      // 0..1 红色受击暗角（由 game.js 整屏绘制）
  }

  _free() {
    for (let i = 0; i < this.items.length; i++) if (!this.items[i].on) return this.items[i];
    return null;
  }

  /** 门光爆：径向扩张环 + 上升光点 */
  gateBurst(x, y, good, scale = 1) {
    const col = good ? [120, 255, 170] : [255, 110, 90];
    for (let i = 0; i < 16; i++) {
      const p = this._free(); if (!p) break;
      const a = Math.random() * Math.PI * 2;
      const sp = (60 + Math.random() * 190) * scale;
      p.on = true; p.kind = 1;
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp * 0.55 - 90 * scale;
      p.max = p.life = 0.45 + Math.random() * 0.35;
      p.size = (7 + Math.random() * 12) * scale;
      p.r = col[0]; p.g = col[1]; p.b = col[2];
    }
    const ring = this._free();
    if (ring) {
      ring.on = true; ring.kind = 2;
      ring.x = x; ring.y = y; ring.vx = 0; ring.vy = 0;
      ring.max = ring.life = 0.42;
      ring.size = 210 * scale;
      ring.r = col[0]; ring.g = col[1]; ring.b = col[2];
    }
  }

  /** 命中火花（撞击机关 / 交战减员） */
  sparks(x, y, n = 6, scale = 1, col = [255, 220, 140]) {
    for (let i = 0; i < n; i++) {
      const p = this._free(); if (!p) break;
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const sp = (90 + Math.random() * 220) * scale;
      p.on = true; p.kind = 1;
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
      p.max = p.life = 0.25 + Math.random() * 0.3;
      p.size = (4 + Math.random() * 7) * scale;
      p.r = col[0]; p.g = col[1]; p.b = col[2];
    }
  }

  /** 消散烟团 */
  puff(x, y, scale = 1, col = [210, 225, 240]) {
    for (let i = 0; i < 4; i++) {
      const p = this._free(); if (!p) break;
      p.on = true; p.kind = 3;
      p.x = x + (Math.random() - 0.5) * 14 * scale;
      p.y = y - Math.random() * 10 * scale;
      p.vx = (Math.random() - 0.5) * 40 * scale;
      p.vy = -(28 + Math.random() * 40) * scale;
      p.max = p.life = 0.5 + Math.random() * 0.3;
      p.size = (16 + Math.random() * 18) * scale;
      p.r = col[0]; p.g = col[1]; p.b = col[2];
    }
  }

  /** 金币飞入 / 结算彩带 */
  confetti(x, y, n = 24) {
    for (let i = 0; i < n; i++) {
      const p = this._free(); if (!p) break;
      p.on = true; p.kind = 4;
      p.x = x + (Math.random() - 0.5) * 600;
      p.y = y - Math.random() * 120;
      p.vx = (Math.random() - 0.5) * 120;
      p.vy = 120 + Math.random() * 200;
      p.max = p.life = 1.2 + Math.random() * 0.8;
      p.size = 8 + Math.random() * 10;
      p.scale = Math.random() * 6.28;
      const pal = [[255, 197, 66], [80, 170, 255], [255, 110, 120], [120, 230, 160]];
      const c = pal[(Math.random() * pal.length) | 0];
      p.r = c[0]; p.g = c[1]; p.b = c[2];
    }
  }

  /** 数字弹出（+N / −N） */
  popText(x, y, text, color, size = 64) {
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (t.on) continue;
      t.on = true; t.x = x; t.y = y; t.vy = -110;
      t.max = t.life = 0.95; t.text = text; t.color = color; t.size = size;
      return;
    }
  }

  update(dt) {
    for (const p of this.items) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 1) p.vy += 520 * dt;          // 火花受重力
      if (p.kind === 3) { p.vy += 40 * dt; p.vx *= 0.98; }
      if (p.kind === 4) p.scale += dt * 9;
    }
    for (const t of this.texts) {
      if (!t.on) continue;
      t.life -= dt;
      if (t.life <= 0) { t.on = false; continue; }
      t.y += t.vy * dt;
      t.vy *= 0.94;
    }
    if (this.vignette > 0) this.vignette = Math.max(0, this.vignette - dt * 1.6);
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.items) {
      if (!p.on || p.kind === 3 || p.kind === 4) continue;
      const k = p.life / p.max;
      const col = `rgba(${p.r | 0},${p.g | 0},${p.b | 0},${(k * 0.9).toFixed(3)})`;
      if (p.kind === 2) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 10 * k + 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.25 - k), 0, 6.2832);
        ctx.stroke();
      } else {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * k, 0, 6.2832);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = "source-over";
    for (const p of this.items) {
      if (!p.on) continue;
      const k = p.life / p.max;
      if (p.kind === 3) {
        ctx.fillStyle = `rgba(${p.r | 0},${p.g | 0},${p.b | 0},${(k * 0.42).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - k), 0, 6.2832);
        ctx.fill();
      } else if (p.kind === 4) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.scale);
        ctx.fillStyle = `rgba(${p.r | 0},${p.g | 0},${p.b | 0},${Math.min(1, k * 1.6).toFixed(3)})`;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
    }
    for (const t of this.texts) {
      if (!t.on) continue;
      const k = t.life / t.max;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.7);
      ctx.font = `900 ${Math.round(t.size * (1.1 - k * 0.25))}px "Trebuchet MS", Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 8;
      ctx.strokeStyle = "rgba(12,26,48,.85)";
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
    ctx.restore();
  }

  clear() {
    for (const p of this.items) p.on = false;
    for (const t of this.texts) t.on = false;
    this.vignette = 0;
  }
}

export const fx = new Fx();
export default fx;
