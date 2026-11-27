import * as THREE from "three";
import {
  buildBossGeometry,
  buildBossWeaponGeometry,
  createCrowdMaterial,
  createShadowMaterial
} from "../art/character.js";
import { createHealthBar } from "../art/world.js";

/**
 * 大型单位（BOSS / 大怪通用）
 * ------------------------------------------------------------------
 * 复用人群的角色着色器，但每个单位是独立的 InstancedMesh（count = 1），
 * 因此可以有独立血量、独立血条、独立砸地技能。
 *
 *   kind = 'boss'   关底首领：约 4.2 米高、血厚、砸地伤害高，屏幕顶部还有一条大血条
 *   kind = 'elite'  大怪：约 2.5 米高、血量中等、小范围砸地
 */
const PRESET = {
  boss: {
    scale: 1.55,
    hpBase: 90,
    hpPerLevel: 45,
    barWidth: 4.0,
    barY: 5.85,
    slamKills: 4,
    swing: 0.42,
    runSpeed: 5.0,
    rim: 2.0
  },
  elite: {
    scale: 0.92,
    hpBase: 26,
    hpPerLevel: 9,
    barWidth: 2.05,
    barY: 2.95,
    slamKills: 1,
    swing: 0.55,
    runSpeed: 7.0,
    rim: 1.7
  }
};

export class BigUnit {
  constructor(scene, env, kind) {
    this.kind = kind || "boss";
    const p = PRESET[this.kind] || PRESET.boss;
    this.preset = p;

    this.scene = scene;
    this.visible = false;
    this.dead = false;
    this.dying = false;
    this.hp = 1;
    this.maxHp = 1;
    this.slamReady = false;
    this.scale = p.scale;
    this.facing = Math.PI;
    this.pos = new THREE.Vector3();
    this.t = 0;
    this.phaseTimer = 0;
    this.phase = "walk";
    this.ringT = -1;
    this.slamKills = p.slamKills;

    // 和人群共用着色器，但摆动更慢更钝，显得笨重
    this.mat = createCrowdMaterial(env);
    this.mat.uniforms.uSwingAmp.value = p.swing;
    this.mat.uniforms.uRunSpeed.value = p.runSpeed;
    this.mat.uniforms.uRimColor.value = new THREE.Color(0x86ff9e);
    this.mat.uniforms.uRimStrength.value = p.rim;

    const geo = buildBossGeometry();
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(new Float32Array([0]), 1));
    geo.setAttribute("aTint", new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3));
    this.body = new THREE.InstancedMesh(geo, this.mat, 1);
    this.body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.body.frustumCulled = false;
    this.body.visible = false;
    scene.add(this.body);
    this.geo = geo;

    const wgeo = buildBossWeaponGeometry();
    wgeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(new Float32Array([0]), 1));
    wgeo.setAttribute("aTint", new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3));
    this.weapon = new THREE.InstancedMesh(wgeo, this.mat, 1);
    this.weapon.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.weapon.frustumCulled = false;
    this.weapon.visible = false;
    scene.add(this.weapon);
    this.wgeo = wgeo;

    // 贴地阴影
    const sh = createShadowMaterial();
    this.shadow = new THREE.Mesh(sh.geo, sh.mat.clone());
    this.shadow.material.opacity = 0.9;
    this.shadow.scale.setScalar(2.6 * (p.scale / 1.55));
    this.shadow.visible = false;
    scene.add(this.shadow);

    // 砸地冲击波
    const ringGeo = new THREE.RingGeometry(0.7, 1.0, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x9dff9a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    this.ring = new THREE.Mesh(ringGeo, this.ringMat);
    this.ring.visible = false;
    scene.add(this.ring);

    // 头顶血条
    this.bar = createHealthBar({
      worldWidth: p.barWidth,
      color: this.kind === "boss" ? [0xff6a4a, 0xff2e1e] : [0xffb04a, 0xf07a12]
    });
    scene.add(this.bar.sprite);

    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._s = new THREE.Vector3();
    this._p = new THREE.Vector3();
  }

  spawn(x, z, level, hpOverride) {
    const p = this.preset;
    this.maxHp = hpOverride || p.hpBase + level * p.hpPerLevel;
    this.hp = this.maxHp;
    this.pos.set(x, 0, z);
    this.dead = false;
    this.dying = false;
    this.visible = true;
    this.t = 0;
    this.phase = "walk";
    this.phaseTimer = -Math.random() * 1.2; // 多个大怪的蓄力节奏错开
    this.ring.visible = false;
    this.ringT = -1;
    this.body.visible = true;
    this.weapon.visible = true;
    this.shadow.visible = true;
    this.slamReady = false;
    this.bar.setVisible(true);
    this.bar.set(1, this.kind === "boss" ? "100%" : Math.ceil(this.maxHp) + "");
    this.bar.sprite.position.set(x, p.barY, z);
    this.level = level;
  }

  hide() {
    this.visible = false;
    this.body.visible = false;
    this.weapon.visible = false;
    this.shadow.visible = false;
    this.ring.visible = false;
    this.bar.setVisible(false);
  }

  get hpRatio() {
    return Math.max(0, this.hp / this.maxHp);
  }

  get alive() {
    return this.visible && !this.dead;
  }

  takeDamage(amount) {
    if (this.dead || this.dying) return;
    this.hp -= amount;
    const label =
      this.kind === "boss"
        ? Math.ceil(this.hpRatio * 100) + "%"
        : Math.max(0, Math.ceil(this.hp)) + "";
    this.bar.set(this.hpRatio, label);
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
  }

  die() {
    if (this.dying || this.dead) return;
    this.dying = true;
    this.dead = true;
    this.phase = "dying";
    this.phaseTimer = 0;
    this.bar.setVisible(false);
  }

  update(dt, time, x, z) {
    if (!this.visible) return;
    this.t += dt;
    this.phaseTimer += dt;

    // 死亡：沉入地面
    if (this.dying) {
      const k = Math.min(1, this.phaseTimer / 0.9);
      const sink = -1.9 * k * (this.scale / 1.55);
      this._writeMatrix(x, z, sink, this.scale * (1 - k * 0.35), time, 0);
      this.shadow.material.opacity = 0.9 * (1 - k);
      if (k >= 1) this.hide();
      return;
    }

    this.pos.x += (x - this.pos.x) * Math.min(1, dt * 8);
    this.pos.z += (z - this.pos.z) * Math.min(1, dt * 8);

    // 行为循环：走动 → 蓄力 → 砸地 → 硬直
    let lunge = 0;
    let raise = 0;
    const cycle = this.kind === "boss" ? 2.2 : 3.4;
    switch (this.phase) {
      case "walk":
        if (this.phaseTimer > cycle) {
          this.phase = "raise";
          this.phaseTimer = 0;
        }
        break;
      case "raise": {
        raise = Math.min(1, this.phaseTimer / 0.55);
        if (this.phaseTimer > 0.55) {
          this.phase = "slam";
          this.phaseTimer = 0;
          this.slamReady = true;
          this.ringT = 0;
          this.ring.visible = true;
          this.ring.position.set(this.pos.x, 0.06, this.pos.z + 1.1);
          this.ring.scale.setScalar(1);
        }
        break;
      }
      case "slam":
        lunge = 1 - Math.min(1, this.phaseTimer / 0.18);
        if (this.phaseTimer > 0.35) {
          this.phase = "recover";
          this.phaseTimer = 0;
        }
        break;
      case "recover":
        if (this.phaseTimer > 0.7) {
          this.phase = "walk";
          this.phaseTimer = 0;
        }
        break;
      default:
        break;
    }

    // 冲击波扩散（大怪范围小一点）
    if (this.ringT >= 0) {
      this.ringT += dt;
      const k = Math.min(1, this.ringT / 0.55);
      const maxR = this.kind === "boss" ? 8.5 : 3.4;
      this.ring.scale.setScalar(1 + k * maxR);
      this.ringMat.opacity = (1 - k) * 0.85;
      if (k >= 1) {
        this.ring.visible = false;
        this.ringT = -1;
      }
    }

    const bob = this.phase === "walk" ? Math.abs(Math.sin(this.t * 3.2)) * 0.06 : 0;
    const sag = raise * 0.18 - lunge * 0.24;
    this._writeMatrix(this.pos.x, this.pos.z + lunge * 0.5, sag + bob, this.scale, time, raise * 1.1);
    this.shadow.position.set(this.pos.x, 0.02, this.pos.z);

    // 血条跟随
    this.bar.sprite.position.set(this.pos.x, this.preset.barY, this.pos.z);
  }

  /** 写入实例矩阵（只有 1 个实例） */
  _writeMatrix(x, z, yOffset, s, time, tilt) {
    const sway = Math.sin(time * 1.6) * 0.05;
    this._e.set(tilt * 0.35, this.facing + sway, 0);
    this._q.setFromEuler(this._e);
    this._p.set(x, yOffset, z);
    this._s.set(s, s, s);
    this._m.compose(this._p, this._q, this._s);
    this.body.setMatrixAt(0, this._m);
    this.weapon.setMatrixAt(0, this._m);
    this.body.instanceMatrix.needsUpdate = true;
    this.weapon.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.body);
    this.scene.remove(this.weapon);
    this.scene.remove(this.shadow);
    this.scene.remove(this.ring);
    this.scene.remove(this.bar.sprite);
    this.geo.dispose();
    this.wgeo.dispose();
  }
}

