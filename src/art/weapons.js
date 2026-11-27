import * as THREE from "three";
import { partGeo, mergeParts } from "./character.js";

/**
 * 武器系统
 * ------------------------------------------------------------------
 * 一把武器 = 一个几何体（挂右臂局部坐标，aPart=2 所以会跟着手臂摆）+ 一份数值。
 * 全部程序化搭建，零外部模型。
 *
 * 数值 power 直接参与战斗：
 *   我方战力 = 兵力 × power
 * 所以换武器 = 整支军团变强，比"升一级 +55%" 更有存在感。
 */
const C = {
  steel: 0xd7e2e8,
  steelDark: 0x8d9aa3,
  gold: 0xe0a55f,
  wood: 0x7a5230,
  woodDark: 0x53341d,
  iron: 0x9aa5ac,
  flame: 0xff5a12,
  flameHot: 0xffb43c
};

/**
 * 所有武器都"举在手上"（沿 +y 生长），这样：
 *  1) 不会插进地面
 *  2) 远看是整个军团的剪影（一片枪林），一眼能看出换了武器
 * 坐标原点 = 肩关节，HAND_Y = 手掌位置
 */
const HAND_Y = -0.26;

/** 以"手"为中心放大（只会往上长，不会插进地面） */
function scaleAboutHand(geo, s) {
  geo.translate(0, HAND_Y, 0);
  geo.scale(s, s, s);
  geo.translate(0, -HAND_Y, 0);
  geo.computeBoundingSphere();
  return geo;
}

/** 铁剑 */
function buildSword() {
  const parts = [];
  const grip = new THREE.BoxGeometry(0.032, 0.09, 0.032);
  grip.translate(0.17, HAND_Y + 0.02, -0.05);
  parts.push(partGeo(grip, 2, C.woodDark, null));
  const guard = new THREE.BoxGeometry(0.115, 0.03, 0.055);
  guard.translate(0.17, HAND_Y + 0.075, -0.05);
  parts.push(partGeo(guard, 2, C.gold, null));
  const blade = new THREE.BoxGeometry(0.032, 0.30, 0.075);
  blade.translate(0.17, HAND_Y + 0.245, -0.05);
  parts.push(partGeo(blade, 2, C.steel, null));
  const tip = new THREE.ConeGeometry(0.045, 0.10, 4);
  tip.translate(0.17, HAND_Y + 0.445, -0.05);
  parts.push(partGeo(tip, 2, C.steel, null));
  return scaleAboutHand(mergeParts(parts), 1.35);
}

/** 双刃战斧 */
function buildAxe() {
  const parts = [];
  const shaft = new THREE.BoxGeometry(0.04, 0.46, 0.04);
  shaft.translate(0.17, HAND_Y + 0.21, -0.05);
  parts.push(partGeo(shaft, 2, C.wood, null));
  const head = new THREE.BoxGeometry(0.30, 0.20, 0.05);
  head.translate(0.17, HAND_Y + 0.40, -0.05);
  parts.push(partGeo(head, 2, C.steel, null));
  const collar = new THREE.BoxGeometry(0.07, 0.08, 0.07);
  collar.translate(0.17, HAND_Y + 0.30, -0.05);
  parts.push(partGeo(collar, 2, C.gold, null));
  return scaleAboutHand(mergeParts(parts), 1.4);
}

/** 长枪 */
function buildSpear() {
  const parts = [];
  const shaft = new THREE.BoxGeometry(0.034, 0.92, 0.034);
  shaft.translate(0.17, HAND_Y + 0.42, -0.055);
  parts.push(partGeo(shaft, 2, C.wood, null));
  const tip = new THREE.ConeGeometry(0.055, 0.22, 4);
  tip.translate(0.17, HAND_Y + 0.99, -0.055);
  parts.push(partGeo(tip, 2, C.steel, null));
  const wrap = new THREE.BoxGeometry(0.055, 0.07, 0.055);
  wrap.translate(0.17, HAND_Y + 0.84, -0.055);
  parts.push(partGeo(wrap, 2, C.gold, null));
  return scaleAboutHand(mergeParts(parts), 1.1);
}

/** 战锤 */
function buildHammer() {
  const parts = [];
  const shaft = new THREE.BoxGeometry(0.05, 0.40, 0.05);
  shaft.translate(0.17, HAND_Y + 0.18, -0.05);
  parts.push(partGeo(shaft, 2, C.woodDark, null));
  const head = new THREE.BoxGeometry(0.24, 0.19, 0.19);
  head.translate(0.17, HAND_Y + 0.44, -0.05);
  parts.push(partGeo(head, 2, C.iron, null));
  const band = new THREE.BoxGeometry(0.26, 0.04, 0.21);
  band.translate(0.17, HAND_Y + 0.44, -0.05);
  parts.push(partGeo(band, 2, C.gold, null));
  [-0.09, 0.09].forEach((dz) => {
    const stud = new THREE.BoxGeometry(0.26, 0.06, 0.03);
    stud.translate(0.17, HAND_Y + 0.44, -0.05 + dz);
    parts.push(partGeo(stud, 2, C.steelDark, null));
  });
  return scaleAboutHand(mergeParts(parts), 1.35);
}

/** 烈焰大剑 */
function buildFlame() {
  const parts = [];
  const grip = new THREE.BoxGeometry(0.036, 0.10, 0.036);
  grip.translate(0.17, HAND_Y + 0.02, -0.05);
  parts.push(partGeo(grip, 2, C.woodDark, null));
  const guard = new THREE.BoxGeometry(0.16, 0.04, 0.06);
  guard.translate(0.17, HAND_Y + 0.085, -0.05);
  parts.push(partGeo(guard, 2, C.gold, null));
  const blade = new THREE.BoxGeometry(0.055, 0.40, 0.115);
  blade.translate(0.17, HAND_Y + 0.30, -0.05);
  parts.push(partGeo(blade, 2, C.flame, null));
  const core = new THREE.BoxGeometry(0.022, 0.36, 0.05);
  core.translate(0.17, HAND_Y + 0.30, -0.05);
  parts.push(partGeo(core, 2, C.flameHot, null));
  const tip = new THREE.ConeGeometry(0.08, 0.18, 4);
  tip.translate(0.17, HAND_Y + 0.58, -0.05);
  parts.push(partGeo(tip, 2, C.flameHot, null));
  return scaleAboutHand(mergeParts(parts), 1.25);
}

/**
 * 武器表（按 tier 递增）
 * power 是整支军团的战力倍率，heavy = 对 BOSS/大怪额外伤害
 */
export const WEAPON_LIST = [
  { id: "fists", tier: 0, power: 1.0, heavy: 0, nameKey: "weapon.fists", build: null, color: 0xd8b48a },
  { id: "sword", tier: 1, power: 1.38, heavy: 0, nameKey: "weapon.sword", build: buildSword, color: 0xdfe9f0 },
  { id: "axe", tier: 2, power: 1.8, heavy: 0.05, nameKey: "weapon.axe", build: buildAxe, color: 0xc9d4da },
  { id: "spear", tier: 3, power: 2.2, heavy: 0.1, nameKey: "weapon.spear", build: buildSpear, color: 0xe8d3a8 },
  { id: "hammer", tier: 4, power: 2.65, heavy: 0.35, nameKey: "weapon.hammer", build: buildHammer, color: 0xb8c4cc },
  { id: "flame", tier: 5, power: 3.2, heavy: 0.5, nameKey: "weapon.flame", build: buildFlame, color: 0xff9a3c }
];

export const WEAPONS = {};
WEAPON_LIST.forEach((w) => {
  WEAPONS[w.id] = w;
});

export function getWeapon(id) {
  return WEAPONS[id] || WEAPONS.fists;
}

/** 新手起步武器之后可以捡到的池子（按关卡限制解锁） */
export function pickableWeapons(maxTier) {
  return WEAPON_LIST.filter((w) => w.tier > 0 && w.tier <= maxTier);
}
