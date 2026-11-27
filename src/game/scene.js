/**
 * COUNT WAR · 透视投影与场景绘制（Canvas 2D，方案 A：预渲染 2.5D）
 * ------------------------------------------------------------------
 * 设计基准 1920×1080，横屏。所有绘制都在「设计坐标」下进行：
 *   x = 0 是屏幕水平中心，y 从 0（顶）到 1080（底）。
 * 投影是一点透视：
 *   scale(d) = nearK / (d + nearK)          d = 相机前方世界距离
 *   y(d)     = horizonY + (baseY-horizonY)*scale(d)
 *   x(d)     = worldX * pxPerWorldUnit(d)
 * 背景用 bg_bridge（含天空/岛屿/水面的整幅烘焙场景），桥面、接缝、中线、
 * 护栏由代码按同一投影实时绘制并随前进滚动 —— 这样远景与近景透视永远一致，
 * 同时保住「路面在动」的速度感。水面单独叠一层缓慢滚动的波纹。
 */

import { GAME_CONFIG as CFG } from "../../config/game.config.js";
import { get } from "../art/assets.js";

const V = CFG.view;
const T = CFG.track;

export const DESIGN_H = V.designHeight;
export const DESIGN_W = V.designWidth;

const HORIZON_Y = V.horizonY * DESIGN_H;
const BASE_Y = V.baseY * DESIGN_H;
const S_PLAYER = V.nearK / (V.playerDepth + V.nearK);

/** 屏幕底边对应的深度（比它更近的东西已经出画） */
const SCALE_BOTTOM = (DESIGN_H - HORIZON_Y) / (BASE_Y - HORIZON_Y);
export const D_NEAR = V.nearK / SCALE_BOTTOM - V.nearK;
export const D_FAR = T.visibleDepth;
/** 画桥面/路肩时用的「无穷远」深度，让梯形尖端正落在地平线上 */
const D_APEX = 1e5;

export function scaleAt(d) { return V.nearK / (Math.max(0.05, d) + V.nearK); }
export function syAt(d) { return HORIZON_Y + (BASE_Y - HORIZON_Y) * scaleAt(d); }
/** 世界横向 1 单位在该深度等于多少设计像素 */
export function pxPerWorld(d) { return (V.roadHalfPx * scaleAt(d)) / T.halfWidth; }
/** 精灵尺寸系数：玩家所在深度为 1 */
export function sizeAt(d) { return scaleAt(d) / S_PLAYER; }
/** 该深度处桥面半宽（设计像素） */
export function roadHalf(d) { return V.roadHalfPx * scaleAt(d); }

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.k = 1;          // 设备像素 / 设计像素
    this.cssW = 0;
    this.cssH = 0;
    this.dpr = 1;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeAmp = 0;
    this.quality = 1;
    this.left = -DESIGN_W / 2;
    this.right = DESIGN_W / 2;
  }

  resize(quality) {
    const dpr = Math.min(window.devicePixelRatio || 1, V.maxPixelRatio) * (quality === "low" ? 0.7 : 1);
    this.dpr = dpr;
    const w = Math.max(1, Math.round(innerWidth * dpr));
    const h = Math.max(1, Math.round(innerHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.cssW = w;
    this.cssH = h;
    this.k = h / DESIGN_H;                       // 竖直方向铺满，横向按屏幕宽度扩展
    this.left = -w / 2 / this.k;
    this.right = w / 2 / this.k;
    return this;
  }

  shake(amount) { this.shakeAmp = Math.min(26, this.shakeAmp + amount); }

  update(dt) {
    if (this.shakeAmp > 0.01) {
      this.shakeAmp *= Math.exp(-CFG.view.shakeDecay * dt);
      this.shakeX = (Math.random() - 0.5) * this.shakeAmp * 2;
      this.shakeY = (Math.random() - 0.5) * this.shakeAmp * 2;
    } else {
      this.shakeAmp = 0; this.shakeX = 0; this.shakeY = 0;
    }
  }

  beginFrame() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.setTransform(this.k, 0, 0, this.k, this.cssW / 2 + this.shakeX * this.k, this.shakeY * this.k);
    return ctx;
  }

  /** 世界坐标 → 设计坐标（z 为实体世界位置，camZ 为相机位置） */
  project(x, z, camZ) {
    const d = z - camZ;
    if (d < D_NEAR || d > D_FAR) return null;
    const p = pxPerWorld(d);
    return { d, sx: x * p, sy: syAt(d), s: sizeAt(d) };
  }
}

/* ================================================================ 背景 */

/**
 * 整幅烘焙背景按 cover 铺满（不同屏幕比例都不留黑边），
 * 再叠一层缓慢滚动的波纹到水面区域（地平线以下、桥面梯形以外）。
 */
export function drawBackdrop(view, camZ) {
  const ctx = view.ctx;
  const vw = view.right - view.left;

  // 先铺一层天空底色，保证任何屏幕比例下都不会露出画布透明区
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
  sky.addColorStop(0, "#5FA8E0");
  sky.addColorStop(1, "#CFEAF6");
  ctx.fillStyle = sky;
  ctx.fillRect(view.left, 0, vw, HORIZON_Y + 2);

  const bg = get("bg_bridge");
  if (bg) {
    const s = Math.max(vw / bg.width, DESIGN_H / bg.height);   // cover
    const dw = bg.width * s, dh = bg.height * s;
    // 烘焙图的地平线在图高 0.42 处，按它对齐，保证和代码投影的消失点重合
    const y0 = HORIZON_Y - 0.42 * dh;
    const drift = Math.sin(camZ * 0.004) * 14;
    ctx.drawImage(bg, view.left + (vw - dw) / 2 + drift, y0, dw, dh);
  }

  const water = get("bg_water");
  if (water) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.left, HORIZON_Y, view.right - view.left, DESIGN_H - HORIZON_Y);
    deckPath(view, D_APEX, D_NEAR);
    ctx.clip("evenodd");
    ctx.globalAlpha = 0.34;
    ctx.globalCompositeOperation = "overlay";
    const scroll = (camZ * V.waterScroll) % 200;
    const iw = water.width, ih = water.height;
    const s = Math.max((view.right - view.left) / iw, (DESIGN_H - HORIZON_Y) / ih);
    const dw = iw * s, dh = ih * s;
    ctx.drawImage(water, view.left + (view.right - view.left - dw) / 2, HORIZON_Y + Math.sin(scroll * 0.05) * 6, dw, dh);
    ctx.restore();
  }
}

/* ================================================================ 桥面 */

/** 桥面梯形路径（从 depth a 到 depth b），用于填充与裁剪 */
function deckPath(view, a, b) {
  const ctx = view.ctx;
  const yA = syAt(a), yB = syAt(b);
  const hA = roadHalf(a), hB = roadHalf(b);
  ctx.moveTo(-hB, yB);
  ctx.lineTo(-hA, yA);
  ctx.lineTo(hA, yA);
  ctx.lineTo(hB, yB);
  ctx.closePath();
}

export function drawRoad(view, camZ) {
  const ctx = view.ctx;

  // 1) 桥面主体：从地平线到屏幕底，纵向渐变（远处偏冷偏亮，近处偏深）
  ctx.save();
  ctx.beginPath();
  deckPath(view, D_APEX, D_NEAR);
  const g = ctx.createLinearGradient(0, HORIZON_Y, 0, DESIGN_H);
  g.addColorStop(0, "rgba(196,206,214,0.96)");
  g.addColorStop(0.35, "rgba(168,172,174,0.98)");
  g.addColorStop(1, "rgba(126,122,124,1)");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  // 2) 路肩石条（两侧）：给桥面一个厚度边
  ctx.save();
  ctx.fillStyle = "rgba(226,216,196,0.92)";
  ctx.beginPath();
  curbPath(view, -1);
  ctx.fill();
  ctx.beginPath();
  curbPath(view, 1);
  ctx.fill();
  ctx.restore();

  // 3) 桥面横向接缝：按世界间距滚动，是速度感的主要来源
  ctx.save();
  ctx.strokeStyle = "rgba(92,90,96,0.30)";
  const first = Math.ceil((camZ + D_NEAR) / T.seamSpacing) * T.seamSpacing;
  for (let z = first; z < camZ + D_FAR; z += T.seamSpacing) {
    const d = z - camZ;
    const h = roadHalf(d);
    ctx.lineWidth = Math.max(1, 7 * sizeAt(d));
    ctx.beginPath();
    ctx.moveTo(-h * 0.985, syAt(d));
    ctx.lineTo(h * 0.985, syAt(d));
    ctx.stroke();
  }
  ctx.restore();

  // 4) 中线虚线：世界长度 dashLen，随前进滚动
  ctx.save();
  ctx.fillStyle = "rgba(246,246,242,0.90)";
  const dashW = 0.16;                       // 世界单位半宽
  const firstD = Math.ceil((camZ + D_NEAR) / T.dashSpacing) * T.dashSpacing;
  for (let z = firstD; z < camZ + D_FAR; z += T.dashSpacing) {
    const d0 = z - camZ, d1 = z + T.dashLen - camZ;
    if (d1 < D_NEAR) continue;
    const a = Math.max(D_NEAR, d0), b = d1;
    const wa = pxPerWorld(a) * dashW, wb = pxPerWorld(b) * dashW;
    ctx.beginPath();
    ctx.moveTo(-wb, syAt(b)); ctx.lineTo(-wa, syAt(a));
    ctx.lineTo(wa, syAt(a)); ctx.lineTo(wb, syAt(b));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function curbPath(view, side) {
  const ctx = view.ctx;
  const inner = 0.93, outer = 1.0;
  ctx.moveTo(side * roadHalf(D_APEX) * inner, syAt(D_APEX));
  ctx.lineTo(side * roadHalf(D_NEAR) * inner, syAt(D_NEAR));
  ctx.lineTo(side * roadHalf(D_NEAR) * outer, syAt(D_NEAR));
  ctx.lineTo(side * roadHalf(D_APEX) * outer, syAt(D_APEX));
  ctx.closePath();
}

/* ================================================================ 护栏 */

/**
 * 护栏立柱按世界间距排在桥两侧，远→近排序绘制。
 * 素材 rail_post 是「立柱 + 左右两段横木」的整段，宽度=间距，天然可平铺。
 */
export function drawRails(view, camZ) {
  const img = get("rail_post");
  if (!img) return;
  const ctx = view.ctx;
  const refH = 150;                       // 立柱在设计基准（玩家深度）处的高度
  const first = Math.ceil((camZ + D_NEAR) / T.railSpacing) * T.railSpacing;
  const list = [];
  for (let z = first; z < camZ + D_FAR; z += T.railSpacing) {
    const d = z - camZ;
    list.push(d);
  }
  list.sort((a, b) => b - a);             // 远的先画
  for (const d of list) {
    const s = sizeAt(d);
    const h = refH * s;
    if (h < 3) continue;
    const w = h * (img.width / img.height);
    const y = syAt(d);
    const edge = T.halfWidth * pxPerWorld(d);
    ctx.save();
    ctx.globalAlpha = Math.min(1, 0.35 + s * 1.2);
    for (const side of [-1, 1]) {
      ctx.drawImage(img, side * edge - w / 2, y - h * 0.82, w, h);
    }
    ctx.restore();
  }
}

export { HORIZON_Y, BASE_Y, DESIGN_H as DESIGN_HEIGHT };
