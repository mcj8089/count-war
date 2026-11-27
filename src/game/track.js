/**
 * COUNT WAR · 关卡轨道
 * ------------------------------------------------------------------
 * 同一关每次布局一致（seed 可复现，方便调数值和自动化测试）。
 * 布局节奏对齐原作功能位：起手增益门（教学）→ 门组 + 机关交替 →
 * 中途敌群 → 桥尾决战。
 *
 * 数字门成对出现，左右各占半个桥面，玩家只能进一边 —— 这是全部策略的来源。
 * 门上的数值由代码实时绘制（素材里不含任何文字）。
 */

import { GAME_CONFIG as CFG } from "../../config/game.config.js";
import { get } from "../art/assets.js";
import { roadHalf as roadHalfAt } from "./scene.js";

const G = CFG.gates;
const O = CFG.obstacles;

/** 可复现随机数（mulberry32） */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Track {
  /**
   * @param {object} level config/levels.js 里的一条
   * @param {object} i18n
   */
  constructor(level, i18n) {
    this.level = level;
    this.i18n = i18n;
    this.rng = mulberry32(level.seed);
    this.length = level.length;
    this.gates = [];
    this.obstacles = [];
    this.squads = [];
    this.build();
  }

  /* ------------------------------------------------------------ 生成 */

  _op(good) {
    const lv = this.level.id;
    const r = this.rng;
    const addV = Math.round(G.addBase + lv * G.addPerLevel) * (r() < 0.45 ? 1 : 2);
    const subV = Math.round(G.subBase + lv * G.subPerLevel);
    const canMul = lv >= G.mulFromLevel;
    if (good) {
      if (canMul && r() < 0.34) {
        const v = G.mulPool[(r() * G.mulPool.length) | 0];
        return { type: "mul", v, good: true };
      }
      return { type: "add", v: addV, good: true };
    }
    if (canMul && r() < 0.26) return { type: "div", v: G.divPool[0], good: false };
    return { type: "sub", v: Math.min(subV, addV), good: false };
  }

  /** 起手门（每一关第一组）与前 N 关两侧都给增益，避免开局被一道 −N 直接清空 */
  _pair() {
    const friendly = this.level.id <= G.friendlyGateLevels || this.gates.length === 0;
    const good = this._op(true);
    const bad = friendly ? this._op(true) : this._op(false);
    // 随机左右，避免「永远靠右走就是好门」
    return this.rng() < 0.5 ? { left: good, right: bad } : { left: bad, right: good };
  }

  build() {
    const lv = this.level;
    const limit = this.length * 0.80;      // 决战前不再摆东西
    let z = G.firstGateZ;

    // 1) 起手门（教学：两侧都是增益）
    this._addGate(z);
    z += 26;

    // 2) 门组 + 机关交替
    const obstacleEvery = Math.max(1, Math.floor(lv.gateGroups / Math.max(1, lv.obstacles)));
    let sinceObstacle = 0;
    for (let i = 1; i < lv.gateGroups && z < limit; i++) {
      this._addGate(z);
      z += G.groupSpacing;
      sinceObstacle++;
      if (z < limit && (sinceObstacle >= obstacleEvery || i === lv.gateGroups - 1) && this.obstacles.length < lv.obstacles) {
        this._addObstacle(z);
        z += 22;
        sinceObstacle = 0;
      }
    }

    // 3) 中途敌群（每支后面紧跟一组门，让你有得补）
    for (let i = 0; i < lv.squads && z < limit; i++) {
      z += 18;
      this._addSquad(z, lv.enemySquad, false);
      z += 26;
      if (z < limit) { this._addGate(z); z += G.groupSpacing; }
    }

    // 4) 桥尾决战
    this._addSquad(this.length - 6, lv.enemyBase, true);
  }

  _addGate(z) {
    const { left, right } = this._pair();
    this.gates.push({ z, left, right, passed: false, flashT: 0 });
  }

  _addObstacle(z) {
    const r = this.rng;
    const kind = r() < 0.5 ? "barricade" : "rock";
    const side = r() < 0.5 ? -1 : 1;
    const x = side * (0.35 + r() * 0.5) * CFG.track.halfWidth;
    this.obstacles.push({
      z, x, kind,
      hit: false,
      t: r() * O.slamPeriod,
      drop: 0
    });
  }

  _addSquad(z, count, final) {
    this.squads.push({
      z, count, final,
      triggered: false, cleared: false,
      elites: final ? this.level.elites : Math.floor(this.level.elites / 2)
    });
  }

  /* ------------------------------------------------------------ 逻辑 */

  update(dt) {
    for (const g of this.gates) if (g.flashT > 0) g.flashT = Math.max(0, g.flashT - dt);
    for (const o of this.obstacles) {
      o.t += dt;
      const phase = o.t % O.slamPeriod;
      // 落锤窗口：只在周期末端砸下，给玩家可预判的节拍
      const k = phase > O.slamPeriod - O.slamWindow
        ? (phase - (O.slamPeriod - O.slamWindow)) / O.slamWindow : 0;
      o.drop = k;
      o.slammed = k > 0.86;
    }
  }

  /** 军团越过门线时调用：返回被穿过的门（含所选边） */
  passGate(z, x) {
    for (const g of this.gates) {
      if (!g.passed && z >= g.z) {
        g.passed = true;
        g.flashT = G.glowMs / 1000;
        const side = x >= 0 ? "right" : "left";
        return { gate: g, op: g[side], side };
      }
    }
    return null;
  }

  /** 与机关的碰撞判定（中心 + 队形半径） */
  hitObstacle(z, x, crowdRadius) {
    const out = [];
    for (const o of this.obstacles) {
      if (o.hit) continue;
      if (Math.abs(z - o.z) > O.hitRadiusZ) continue;
      if (Math.abs(x - o.x) > O.hitRadiusX + crowdRadius * 0.6) continue;
      o.hit = true;
      out.push(o);
    }
    return out;
  }

  /** 进入触发范围的敌群 */
  nextSquad(z) {
    for (const s of this.squads) {
      if (!s.triggered && !s.cleared && z >= s.z - CFG.battle.approachTrigger) return s;
    }
    return null;
  }

  progress(z) {
    return Math.min(1, Math.max(0, z / (this.length - 6)));
  }

  /* ------------------------------------------------------------ 绘制 */

  /** 收集本帧要画的门与机关（draw 里已带深度） */
  collect(camZ) {
    const items = [];
    const far = CFG.track.visibleDepth;
    for (const g of this.gates) {
      const d = g.z - camZ;
      if (d < 0.4 || d > far) continue;
      items.push({ d, kind: "gate", ref: g });
    }
    for (const o of this.obstacles) {
      const d = o.z - camZ;
      if (d < 0.4 || d > far) continue;
      items.push({ d, kind: "obstacle", ref: o });
    }
    return items;
  }

  drawGate(ctx, view, camZ, gate) {
    const d = gate.z - camZ;
    const p = view.project(0, gate.z, camZ);
    if (!p) return;
    // 一对门各占半个桥面，中心在 ±roadHalf/2
    const roadHalf = roadHalfAt(d);
    const gw = roadHalf * 0.94;
    const flash = gate.flashT > 0 ? gate.flashT / (CFG.gates.glowMs / 1000) : 0;
    // 穿过后随深度逼近相机淡出：否则门会一直放大到贴脸，数字糊满整屏
    const gone = gate.passed ? Math.max(0, Math.min(1, (d - 1.5) / 5)) : 1;
    if (gone <= 0) return;

    for (const side of ["left", "right"]) {
      const op = gate[side];
      const img = get(op.good ? "gate_plus" : "gate_minus");
      if (!img) continue;
      const cx = (side === "left" ? -1 : 1) * roadHalf * 0.5;
      const gh = gw * (img.height / img.width);
      const bottom = p.sy;
      ctx.save();
      ctx.globalAlpha = gone;
      if (flash > 0 && gate.passed) {
        ctx.shadowColor = op.good ? "rgba(120,255,170,.9)" : "rgba(255,110,90,.9)";
        ctx.shadowBlur = 40 * flash;
      }
      ctx.drawImage(img, cx - gw / 2, bottom - gh, gw, gh);
      ctx.restore();

      // 门框内的数值：素材无字，全部代码绘制
      const label = this.i18n.gateLabel(op);
      const fs = Math.max(8, Math.round(gw * 0.34));
      ctx.save();
      ctx.globalAlpha = gone;
      ctx.font = `900 ${fs}px "Trebuchet MS", Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = Math.max(2, fs * 0.16);
      ctx.strokeStyle = "rgba(10,22,40,.85)";
      ctx.strokeText(label, cx, bottom - gh * 0.56);
      ctx.fillStyle = op.good ? "#B6FFD2" : "#FFC3B8";
      ctx.fillText(label, cx, bottom - gh * 0.56);
      ctx.restore();
    }
  }

  drawObstacle(ctx, view, camZ, ob) {
    const p = view.project(ob.x, ob.z, camZ);
    if (!p) return;
    const name = ob.kind === "barricade" ? "obstacle_barricade" : "obstacle_rock";
    const img = get(name);
    if (!img) return;
    const refW = ob.kind === "barricade" ? 300 : 250;
    const w = refW * p.s;
    const h = w * (img.height / img.width);
    const drop = ob.kind === "barricade" ? 0 : ob.drop * h * 0.55;
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = "#16283c";
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy, w * 0.46, h * 0.12, 0, 0, 6.2832);
    ctx.fill();
    ctx.restore();
    ctx.drawImage(img, p.sx - w / 2, p.sy - h - drop, w, h);

    // 落锤机关砸下前的预警条，保证「失误是真的可以躲的」
    if (ob.kind === "rock" && !ob.hit && ob.drop > 0.05) {
      ctx.save();
      ctx.globalAlpha = 0.55 * ob.drop;
      ctx.strokeStyle = "#FF5A46";
      ctx.lineWidth = Math.max(2, 6 * p.s);
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, w * 0.55, h * 0.16, 0, 0, 6.2832);
      ctx.stroke();
      ctx.restore();
    }
  }
}

export default Track;
