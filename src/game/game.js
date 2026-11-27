/**
 * COUNT WAR · 主玩法
 * ------------------------------------------------------------------
 * 状态机：menu → ready →(点击) playing ↔ battle → levelclear / gameover
 *   ready     开局提示（CLICK TO START），世界冻结，等一次用户手势
 *   playing   前进 + 选门 + 躲机关
 *   battle    与一支敌群对撞，双方按对方规模每秒掉人
 *   levelclear 结算面板（星级 / 金币 / 下一关）
 *   gameover  失败面板（复活 / 重开）
 *
 * 设计红线（对齐项目约定「分数必须处于风险中」）：
 *   · 每一关都有硬性操作上限：门只能走一边，另一边真的减人；
 *   · 失误真的扣分：撞机关当场减员并震屏，可以躲但没有护身；
 *   · 兵力归零就是全军覆没，不会自动回血。
 */

import { GAME_CONFIG as CFG } from "../../config/game.config.js";
import { LEVELS, getLevel } from "../../config/levels.js";
import { View, drawBackdrop, drawRoad, drawRails } from "./scene.js";
import { Crowd } from "./crowd.js";
import { Track } from "./track.js";
import { Input } from "./input.js";
import { fx } from "../core/fx.js";
import { audio } from "../core/audio.js";
import { save } from "../core/save.js";
import { i18n } from "../core/i18n.js";
import { SDK } from "../core/sdk.js";

const P = CFG.player;
const B = CFG.battle;
const L = CFG.levels;

export class Game {
  constructor(canvas, ui) {
    this.ui = ui;
    this.view = new View(canvas);
    this.canvas = canvas;
    this.state = "menu";
    this.time = 0;
    this.levelId = 1;
    this.level = getLevel(1);
    this.track = new Track(this.level, i18n);

    // 军团背对相机向桥的尽头推进，所以用背面精灵；僵尸群迎面冲锋，仍用正面精灵
    this.ally = new Crowd({ sprite: "soldier_back", height: CFG.view.unitHeight });
    this.enemy = new Crowd({ sprite: "zombie", height: 132 });

    this.playerX = 0;
    this.playerZ = 0;
    this.camZ = -CFG.view.playerDepth;
    this.speed = P.speed;
    this.peak = 0;
    this.battle = null;
    this.squad = null;
    this.hits = 0;
    this.gatesTaken = 0;
    this.freeze = false;
    this.autopilot = null;      // 自动化测试用：外部注入决策函数
    this._accEnemy = 0;
    this._accAlly = 0;
    this._lastSquadHint = 0;

    this.input = new Input(canvas, this);
    this._raf = 0;
    this._last = 0;
    this._fpsAvg = 60;
    this._lowQuality = false;
  }

  /* ================================================================ 生命周期 */

  loadLevel(id) {
    this.levelId = Math.min(LEVELS.length, Math.max(1, id | 0));
    this.level = getLevel(this.levelId);
    this.track = new Track(this.level, i18n);
    this.ally.clear();
    this.enemy.clear();
    fx.clear();
    this.playerX = 0;
    this.playerZ = 0;
    this.camZ = -CFG.view.playerDepth;
    this.peak = P.startCount;
    this.speed = Math.min(P.speedMax, P.speed + (this.levelId - 1) * P.speedPerLevel);
    this.battle = null;
    this.squad = null;
    this.hits = 0;
    this.gatesTaken = 0;
    this._accAlly = this._accEnemy = 0;
    this.ally.setCount(P.startCount);
    this.state = "menu";
    return this;
  }

  /** ready：世界冻结并等待一次点击（原作开局提示的功能位） */
  arm() {
    this.loadLevel(this.levelId);
    this.state = "ready";
    this.ui.onArm(this);
    // 引导必须在开局前关掉：它是一层全屏遮罩，边打边弹会吃掉拖动
    if (!save.data.guideDone && this.levelId === 1) this.ui.showGuide();
  }

  start() {
    if (this.state === "ready" || this.state === "menu") {
      this.state = "playing";
      this.input.reset();
      audio.resume();
      audio.startMusic();
      audio.play("levelup");
      SDK.trackStart({ level: this.levelId });
      this.ui.onGameStart(this);
    }
  }

  pause() {
    if (this.state === "playing" || this.state === "battle") {
      this.prevState = this.state;
      this.state = "paused";
      this.ui.showPause();
    }
  }

  resume() {
    if (this.state === "paused") {
      this.state = this.prevState || "playing";
      this.ui.hidePanels();
    }
  }

  restart() {
    this.arm();
    this.start();
  }

  toMenu() {
    this.state = "menu";
    this.loadLevel(this.levelId);
    this.ui.showMenu();
  }

  nextLevel() {
    const id = Math.min(LEVELS.length, this.levelId + 1);
    this.loadLevel(id);
    this.arm();
    this.start();
  }

  /** 复活：激励广告未启用时直接成功（不弹按钮、不阻塞） */
  async revive() {
    const ok = await SDK.ads.showRewarded("revive", this.ui);
    if (!ok) return false;
    this.ally.setCount(Math.max(P.startCount, Math.round(this.peak * 0.35)));
    this.peak = Math.max(this.peak, this.ally.count);
    this.state = "playing";
    this.battle = null;
    this.playerZ = this.squad ? Math.max(0, this.squad.z - 30) : this.playerZ;
    this.ui.hidePanels();
    audio.play("levelup");
    SDK.trackRevive({ level: this.levelId });
    this.ui.toast(i18n.t("toast_revive"), "good");
    return true;
  }

  /** 关内重整：看激励广告补一波兵（playing 态可用） */
  async rally() {
    if (this.state !== "playing") return false;
    const ok = await SDK.ads.showRewarded("rally", this.ui);
    if (!ok) return false;
    const add = Math.max(8, Math.round(this.ally.count * 0.5));
    this.ally.setCount(this.ally.count + add);
    this.peak = Math.max(this.peak, this.ally.count);
    this.ui.toast(i18n.t("gate_plus", { n: add }) + " · " + i18n.t("toast_revive"), "good");
    return true;
  }

  /* ================================================================ 主循环 */

  tick() {
    if (!this._raf) {
      this._last = performance.now();
      const loop = (now) => {
        this._raf = requestAnimationFrame(loop);
        let dt = (now - this._last) / 1000;
        this._last = now;
        if (dt > 0.05) dt = 0.05;          // 切后台回来不要一次跳半关
        this.step(dt);
      };
      this._raf = requestAnimationFrame(loop);
    }
  }

  step(dt) {
    this.time += dt;
    const live = this.state === "playing" || this.state === "battle";
    if (live && !this.freeze) this._simulate(dt);
    if (live || this.state === "ready" || this.state === "menu") {
      this.ally.update(dt, this.time, this.playerX, this.playerZ);
      if (this.battle) this.enemy.update(dt, this.time, this.battle.enemyX, this.battle.enemyZ);
      this.track.update(dt);
    }
    fx.update(dt);
    this.view.update(dt);
    this.render();
    if (live) this.ui.updateHUD(this.hudData());
  }

  _simulate(dt) {
    // ---- 前进（交战中停下对撞）
    if (this.state === "playing") {
      this.playerZ += this.speed * dt;
    }

    // ---- 自动测试的自动驾驶钩子（只在被注入时生效，本帧就参与转向）
    if (this.autopilot && (this.state === "playing" || this.state === "battle")) {
      const want = this.autopilot(this);
      if (typeof want === "number") {
        this.input.pointerX = want;
        this.input.hasPointer = true;
      }
    }

    // ---- 横向控制
    const steer = this.input.steerAxis();
    if (steer !== 0) {
      this.playerX += steer * P.steerSpeed * dt;
    } else if (this.input.hasPointer) {
      const k = 1 - Math.exp(-P.steerFollow * dt);
      this.playerX += (this.input.pointerX - this.playerX) * k;
    }
    const limit = CFG.track.crowdHalfWidth - this.ally.formationRadius() * 0.55;
    this.playerX = Math.max(-limit, Math.min(limit, this.playerX));

    this.camZ = this.playerZ - CFG.view.playerDepth;

    // ---- 门
    const passed = this.track.passGate(this.playerZ, this.playerX);
    if (passed) this._applyGate(passed);

    // ---- 机关
    for (const o of this.track.hitObstacle(this.playerZ, this.ally.centerX, this.ally.formationRadius())) {
      this._hitObstacle(o);
    }

    // ---- 敌群
    if (this.state === "playing") {
      const s = this.track.nextSquad(this.playerZ);
      if (s) this._engage(s);
    }
    if (this.battle) this._stepBattle(dt);

    if (this.ally.count <= 0 && this.state !== "gameover") this._lose();
  }

  _applyGate({ gate, op, side }) {
    this.gatesTaken++;
    const before = this.ally.count;
    let n = before;
    if (op.type === "add") n = before + op.v;
    else if (op.type === "sub") n = before - op.v;
    else if (op.type === "mul") n = before * op.v;
    else if (op.type === "div") n = Math.floor(before / op.v);
    n = Math.max(0, Math.min(CFG.player.maxCount, n));
    // 减门 / 除门不该单独判死：留 1 人，输赢交给对撞与机关去判
    if (before > 0 && n === 0 && (op.type === "sub" || op.type === "div")) n = 1;
    this.ally.setCount(n);
    if (n > before) audio.play("gate_good");
    else audio.play("gate_bad");

    const label = i18n.gateLabel(op);
    const p = this.view.project(side === "left" ? -CFG.track.halfWidth * 0.25 : CFG.track.halfWidth * 0.25, gate.z, this.camZ);
    if (p) fx.gateBurst(p.sx, p.sy - 120 * p.s, op.good, p.s);
    // 增减数字挂在军团头顶，不挂在门上：门上已有自己的数值，再叠一层会读不出哪个是哪个
    const ap = this.view.project(this.playerX, this.playerZ, this.camZ);
    if (ap) {
      fx.popText(ap.sx, ap.sy - 150 * ap.s, (n >= before ? "+" : "−") + Math.abs(n - before),
        op.good ? "#B6FFD2" : "#FFC3B8", 72);
    }
    this.view.shake(op.good ? 1 : 4);
    if (!op.good) fx.vignette = Math.min(1, fx.vignette + 0.5);
    this.ui.toast(i18n.t(op.good ? "toast_gate_good" : "toast_gate_bad", { label }), op.good ? "good" : "bad");
    SDK.trackCustom("gate", { level: this.levelId, type: op.type, v: op.v, from: before, to: n });
    this.peak = Math.max(this.peak, this.ally.count);
  }

  _hitObstacle(o) {
    const dmg = Math.round(CFG.obstacles.damageBase + this.levelId * CFG.obstacles.damagePerLevel +
      this.ally.count * CFG.obstacles.damageRatio);
    const lost = Math.min(this.ally.count, dmg);
    this.hits++;
    this.ally.lose(lost, o.x, o.z);
    const p = this.view.project(o.x, o.z, this.camZ);
    if (p) {
      fx.sparks(p.sx, p.sy - 40 * p.s, 14, p.s, [255, 190, 120]);
      fx.puff(p.sx, p.sy - 30 * p.s, p.s);
      fx.popText(p.sx, p.sy - 150 * p.s, "−" + lost, "#FFB3A6", 60);
    }
    fx.vignette = Math.min(1, fx.vignette + 0.7);
    this.view.shake(14);
    audio.play("hit");
    this.ui.toast(i18n.t("toast_obstacle", { n: lost }), "bad");
    SDK.trackCustom("obstacle_hit", { level: this.levelId, lost });
  }

  /* ------------------------------------------------------------ 交战 */

  _engage(squad) {
    squad.triggered = true;
    this.squad = squad;
    // 敌方规模跟着我方战力走：你带 30 人还是 300 人，仗都大概是你人数的 50%~90%
    const ratio = L.enemyRatioBase + (this.levelId - 1) * L.enemyRatioPerLevel;
    const scaled = Math.round(this.ally.count * ratio * (squad.final ? L.finalSquadMultiplier : 0.8));
    const count = Math.max(squad.count, squad.final ? scaled : Math.round(scaled * 0.6));
    this.enemy.clear();
    this.enemy.setCount(count);
    const enemyZ = squad.z;
    this.battle = {
      squad,
      enemyCount0: count,
      enemyX: (Math.random() - 0.5) * 1.4,
      enemyZ,
      phase: "approach",
      t: 0,
      accEnemy: 0,
      accAlly: 0
    };
    for (let i = 0; i < squad.elites; i++) {
      this.enemy.addElite((i - (squad.elites - 1) / 2) * 1.1, enemyZ + 1.2,
        B.eliteHpBase + this.levelId * B.eliteHpPerLevel + this.ally.count * B.eliteHpPowerFactor);
    }
    this.state = "battle";
    audio.play(squad.final ? "clash" : "whoosh");
    this.ui.toast(i18n.t(squad.final ? "toast_final" : "toast_squad"), "warn");
    if (squad.elites) this.ui.toast(i18n.t("toast_elite"), "warn");
    SDK.trackCustom("engage", { level: this.levelId, allies: this.ally.count, enemies: count, elites: squad.elites, final: !!squad.final });
  }

  _stepBattle(dt) {
    const b = this.battle;
    const C = CFG.battle;
    b.t += dt;

    const allyR = this.ally.formationRadius();
    const enemyR = this.enemy.formationRadius();
    const gap = (this.squad.z - this.playerZ);
    const contact = C.clashGap + allyR * CFG.crowd.formationDepth + enemyR * CFG.crowd.formationDepth;

    if (b.phase === "approach") {
      // 敌群冲向我方
      this.squad.z -= C.enemyApproachSpeed * dt;
      if (this.squad.z - this.playerZ <= contact) {
        b.phase = "clash";
        b.clashZ = this.squad.z;
        this.ally.squash = 1;
        this.enemy.squash = 1;
        this.view.shake(10);
        audio.play("clash");
        const p = this.view.project(0, this.playerZ + contact * 0.5, this.camZ);
        if (p) fx.sparks(p.sx, p.sy - 60 * p.s, 26, p.s, [255, 230, 180]);
        SDK.trackCustom("clash", { level: this.levelId, allies: this.ally.count });
      }
      b.enemyZ = this.squad.z;
    } else {
      // 锁死在接触线上，双方按对方规模掉人
      this.squad.z = b.clashZ;
      b.enemyZ = b.clashZ;
      const enemyPower = Math.max(1, this.enemy.count + this.enemy.elites.filter(e => e.alive).length * (C.eliteCombat + this.levelId * C.eliteCombatPerLevel));
      const allyPower = Math.max(1, this.ally.count);

      b.accEnemy += allyPower * C.attritionRate * dt;
      b.accAlly += enemyPower * C.attritionRate * dt;

      const killE = Math.floor(b.accEnemy);
      if (killE > 0) {
        b.accEnemy -= killE;
        this._damageEnemy(killE);
      }
      const killA = Math.floor(b.accAlly);
      if (killA > 0) {
        b.accAlly -= killA;
        this.ally.lose(killA, this.playerX, this.playerZ + 2);
        audio.clashTick();
        if (Math.random() < 0.5) {
          const p = this.view.project(this.playerX, this.playerZ + 2, this.camZ);
          if (p) fx.puff(p.sx, p.sy - 40 * p.s, p.s, [220, 230, 245]);
        }
      }

      // 精英砸地：周期性震死我方士兵
      for (const e of this.enemy.elites) {
        if (!e.alive) continue;
        if (e.slamT <= 0 && Math.random() < dt * 0.55) {
          e.slamT = 0.28;
          const k = C.eliteSlamKills + Math.floor(this.levelId / 4);
          this.ally.lose(k, e.x, e.z);
          const p = this.view.project(e.x, e.z, this.camZ);
          if (p) { fx.sparks(p.sx, p.sy, 18, p.s, [255, 150, 90]); fx.gateBurst(p.sx, p.sy - 40 * p.s, false, p.s * 0.7); }
          this.view.shake(9);
          audio.play("elite");
        }
      }

      const elitesAlive = this.enemy.elites.some(e => e.alive);
      if (this.enemy.count <= 0 && !elitesAlive) {
        this._battleWon();
        return;
      }
      if (this.ally.count <= 0) { this._lose(); return; }
    }
    this.peak = Math.max(this.peak, this.ally.count);
  }

  /** 我方火力：优先打精英，精英掉完再消耗杂兵数量 */
  _damageEnemy(kill) {
    const C = CFG.battle;
    let rest = kill;
    for (const e of this.enemy.elites) {
      if (!e.alive || rest <= 0) continue;
      const dmg = this.ally.count * C.eliteDamageRate * (rest / Math.max(1, kill));
      e.hp -= dmg * 12;
      if (e.hp <= 0) {
        e.alive = false;
        const p = this.view.project(e.x, e.z, this.camZ);
        if (p) { fx.sparks(p.sx, p.sy - 60 * p.s, 24, p.s, [255, 170, 90]); fx.puff(p.sx, p.sy - 40 * p.s, p.s * 1.6, [190, 180, 170]); }
        audio.play("die", { rate: 0.6 });
        this.view.shake(8);
      }
    }
    const aliveElites = this.enemy.elites.filter(e => e.alive).length;
    if (aliveElites === 0) {
      this.enemy.lose(rest, this.battle.enemyX, this.battle.enemyZ);
    } else {
      // 精英还在时杂兵也要掉，否则「打不动」的体感太强
      this.enemy.lose(Math.max(1, Math.round(rest * 0.5)), this.battle.enemyX, this.battle.enemyZ);
    }
  }

  _battleWon() {
    const s = this.squad;
    s.cleared = true;
    this.battle = null;
    this.ally.squash = 0;
    this.enemy.squash = 0;
    this.enemy.clear();
    const p = this.view.project(0, this.playerZ + 6, this.camZ);
    if (p) fx.confetti(p.sx, 200, 26);
    SDK.trackCustom("squad_cleared", { level: this.levelId, survivors: this.ally.count, final: !!s.final });
    if (s.final) { this._win(); return; }   // 终局的胜利音由 _win 负责，两遍叠放会明显过响
    audio.play("victory", { vol: CFG.audio.victoryVol });
    this.state = "playing";
    this.squad = null;
    // 清完一波把战线推到敌群之后，避免立刻触发下一支
    this.playerZ = Math.max(this.playerZ, s.z + 2);
  }

  /* ------------------------------------------------------------ 结算 */

  _win() {
    const survivors = this.ally.count;
    const ratio = this.peak > 0 ? survivors / this.peak : 0;
    const [r2, r3] = this.level.starRatios;
    let stars = 1;
    if (ratio >= r2) stars = 2;
    if (ratio >= r3) stars = 3;
    const coins = Math.round(survivors * L.rewardCoinsPerUnit) + this.level.coinBonus * stars;
    const res = save.clearLevel(this.levelId, stars, this.peak, coins);
    this.state = "levelclear";
    audio.play("victory", { vol: CFG.audio.victoryVol });
    SDK.ads.showInterstitial("stageClear");
    SDK.trackWin({ level: this.levelId, stars, survivors, peak: this.peak, coins });
    this.ui.showResult({
      win: true, level: this.levelId, stars, survivors, peak: this.peak, coins,
      newBest: res.newBest, best: save.bestFor(this.levelId),
      hasNext: this.levelId < LEVELS.length, ratio
    });
  }

  _lose() {
    this.state = "gameover";
    this.battle = null;
    this.ally.squash = 0;
    audio.play("defeat");
    fx.vignette = 1;
    SDK.ads.showInterstitial("gameOver");
    SDK.trackFail({ level: this.levelId, peak: this.peak, survivors: this.ally.count });
    this.ui.showResult({
      win: false, level: this.levelId, stars: 0,
      survivors: Math.max(0, this.ally.count), peak: this.peak, coins: 0,
      enemy: this.squad ? this.enemy.count : 0, canRevive: true
    });
  }

  /* ================================================================ 渲染 */

  render() {
    const ctx = this.view.beginFrame();
    const camZ = this.camZ;
    drawBackdrop(this.view, camZ);
    drawRoad(this.view, camZ);
    drawRails(this.view, camZ);

    // 世界物体统一按深度排序：门 > 机关 > 兵群，遮挡关系才对
    const items = [];
    for (const it of this.track.collect(camZ)) items.push(it);
    for (const it of this.ally.collect(camZ, this.time)) items.push(it);
    if (this.battle) for (const it of this.enemy.collect(camZ, this.time)) items.push(it);
    items.sort((a, b) => b.d - a.d);

    for (const it of items) {
      if (it.kind === "gate") this.track.drawGate(ctx, this.view, camZ, it.ref);
      else if (it.kind === "obstacle") this.track.drawObstacle(ctx, this.view, camZ, it.ref);
      else if (it.kind === "unit" || it.kind === "elite" || it.kind === "dying") {
        it.crowd.drawItem(ctx, this.view, camZ, it, this.time);
      }
    }

    fx.draw(ctx);
    this._drawEnemyCountPlate(ctx, camZ);
    if (fx.vignette > 0.01) this._drawVignette(ctx);
  }

  /** 敌群头顶的兵力牌：对撞前必须知道对面多少人，才有「算账」的决策 */
  _drawEnemyCountPlate(ctx, camZ) {
    if (!this.battle) return;
    const p = this.view.project(this.battle.enemyX, this.battle.enemyZ, camZ);
    if (!p) return;
    const n = this.enemy.count + this.enemy.elites.filter(e => e.alive).length * 10;
    const fs = Math.max(14, Math.round(84 * p.s));
    ctx.save();
    ctx.font = `900 ${fs}px "Trebuchet MS", Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = fs * 0.18;
    ctx.strokeStyle = "rgba(20,10,14,.85)";
    ctx.strokeText(String(n), p.sx, p.sy - 210 * p.s);
    ctx.fillStyle = "#FF9A8C";
    ctx.fillText(String(n), p.sx, p.sy - 210 * p.s);
    ctx.restore();
  }

  _drawVignette(ctx) {
    const w = this.view.right - this.view.left;
    const g = ctx.createRadialGradient(0, CFG.view.designHeight * 0.55, CFG.view.designHeight * 0.25,
      0, CFG.view.designHeight * 0.55, CFG.view.designHeight * 0.95);
    g.addColorStop(0, "rgba(120,10,10,0)");
    g.addColorStop(1, `rgba(120,10,10,${(0.55 * fx.vignette).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(this.view.left, 0, w, CFG.view.designHeight);
  }

  /* ================================================================ 辅助 */

  hudData() {
    return {
      level: this.levelId,
      levelName: i18n.levelName(this.levelId),
      zoneName: i18n.zoneName(this.level.zoneKey.replace("zone_", "")),
      count: this.ally.count,
      peak: this.peak,
      enemy: this.battle ? this.enemy.count + this.enemy.elites.filter(e => e.alive).length * 10 : 0,
      progress: this.track.progress(this.playerZ),
      coins: save.data.coins,
      stars: save.starsFor(this.levelId),
      battling: !!this.battle,
      canRally: this.state === "playing" && !this.battle
    };
  }

  /** 分享卡片用的当前画面 */
  capture() {
    try { return this.canvas.toDataURL("image/jpeg", 0.82); } catch (e) { return null; }
  }

  setQuality(q) {
    this._lowQuality = q === "low";
    this.view.resize(q);
  }

  destroy() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }
}

export default Game;
