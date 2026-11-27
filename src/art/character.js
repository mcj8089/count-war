import * as THREE from "three";

/**
 * 程序化低多边形角色 + 人群实例化材质
 * ------------------------------------------------------------------
 * 角色按"部位"切分并用一个 float 属性 aPart 标记：
 *   0 躯干/头/甲   1 左臂   2 右臂   3 左腿   4 右腿
 * 顶点着色器里按部位绕枢轴做正弦摆动 → 一个 InstancedMesh 里几百个士兵都能跑起来，
 * 不需要骨骼动画，Draw Call 只有 1。
 */

const ALLY_PALETTE = {
  armor: 0xc07a28,
  armorLight: 0xdcae6e,
  cloth: 0x932d18,
  metal: 0xa9b7bd,
  skin: 0xd2a179,
  dark: 0x42271a,
  eye: 0x2a1a12
};

// 敌方"腐生军团"：脏棕褐 + 病态绿边光，刻意避开任何蓝色调
const ENEMY_PALETTE = {
  armor: 0x5f4a4c,
  armorLight: 0x7a6a5e,
  cloth: 0x6b5a42,
  metal: 0xa89a76,
  skin: 0x74604f,
  dark: 0x2e2228,
  eye: 0x8dff9d
};

export function partGeo(geo, part, color, matrix) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (matrix) g.applyMatrix4(matrix);
  return { geo: g, part, color };
}

/** 把多个小几何体合成一个带 aPart / aColor 属性的几何体 */
export function mergeParts(parts) {
  let total = 0;
  for (const p of parts) total += p.geo.attributes.position.count;

  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const aColor = new Float32Array(total * 3);
  const aPart = new Float32Array(total);

  let off = 0;
  const c = new THREE.Color();
  for (const p of parts) {
    const pos = p.geo.attributes.position.array;
    const nrm = p.geo.attributes.normal.array;
    const n = p.geo.attributes.position.count;
    position.set(pos, off * 3);
    normal.set(nrm, off * 3);
    c.setHex(p.color);
    for (let i = 0; i < n; i++) {
      aColor[(off + i) * 3] = c.r;
      aColor[(off + i) * 3 + 1] = c.g;
      aColor[(off + i) * 3 + 2] = c.b;
      aPart[off + i] = p.part;
    }
    off += n;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(aColor, 3));
  geo.setAttribute("aPart", new THREE.BufferAttribute(aPart, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** 把两个带 aColor/aPart 的几何体拼成一个（用于"角色 + 武器"合并） */
export function concatGeometries(list) {
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const aColor = new Float32Array(total * 3);
  const aPart = new Float32Array(total);
  let off = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    position.set(g.attributes.position.array, off * 3);
    normal.set(g.attributes.normal.array, off * 3);
    aColor.set(g.attributes.aColor.array, off * 3);
    aPart.set(g.attributes.aPart.array, off);
    off += n;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(aColor, 3));
  geo.setAttribute("aPart", new THREE.BufferAttribute(aPart, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 生成角色几何体
 * @param {'ally'|'enemy'} kind
 */
export function buildCharacterGeometry(kind) {
  const P = kind === "enemy" ? ENEMY_PALETTE : ALLY_PALETTE;
  const isEnemy = kind === "enemy";
  const parts = [];
  const m = new THREE.Matrix4();

  const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

  // ---------------- 躯干（六棱柱，低多边形盔甲感）
  const torsoR = isEnemy ? 0.165 : 0.145;
  parts.push(
    partGeo(
      new THREE.CylinderGeometry(torsoR * 0.92, torsoR * 1.1, 0.30, 6),
      0,
      P.cloth,
      at(0, 0.49, 0)
    )
  );
  // 胸甲
  parts.push(
    partGeo(
      new THREE.CylinderGeometry(torsoR * 1.02, torsoR * 0.98, 0.17, 6),
      0,
      P.armor,
      at(0, 0.55, 0)
    )
  );
  // 腰带 / 战裙
  parts.push(
    partGeo(
      new THREE.CylinderGeometry(torsoR * 1.12, torsoR * 1.34, 0.11, 6),
      0,
      P.dark,
      at(0, 0.335, 0)
    )
  );
  // 肩甲
  [-1, 1].forEach((s) => {
    parts.push(
      partGeo(new THREE.BoxGeometry(0.10, 0.065, 0.115), 0, P.armorLight, at(s * 0.145, 0.625, 0))
    );
  });

  // ---------------- 头 + 头盔
  const headG = new THREE.IcosahedronGeometry(isEnemy ? 0.155 : 0.152, 0);
  headG.scale(1, isEnemy ? 0.94 : 1.02, isEnemy ? 1.02 : 0.96);
  parts.push(partGeo(headG, 0, P.skin, at(0, isEnemy ? 0.775 : 0.79, isEnemy ? -0.012 : 0)));

  // 头盔（半盔）
  parts.push(
    partGeo(
      new THREE.CylinderGeometry(0.168, 0.172, 0.10, 6),
      0,
      P.armor,
      at(0, isEnemy ? 0.845 : 0.862, 0)
    )
  );
  // 盔顶
  parts.push(
    partGeo(new THREE.ConeGeometry(0.13, 0.09, 6), 0, P.armorLight, at(0, isEnemy ? 0.925 : 0.945, 0))
  );

  if (isEnemy) {
    // 骨质尖刺（背部 + 头顶）
    parts.push(partGeo(new THREE.ConeGeometry(0.035, 0.16, 4), 0, P.metal, at(-0.05, 1.0, 0.04)));
    parts.push(partGeo(new THREE.ConeGeometry(0.03, 0.12, 4), 0, P.metal, at(0.06, 0.99, 0.05)));
    parts.push(partGeo(new THREE.ConeGeometry(0.045, 0.20, 4), 0, P.metal, at(0.02, 0.60, 0.13)));
    parts.push(partGeo(new THREE.ConeGeometry(0.04, 0.17, 4), 0, P.metal, at(-0.08, 0.55, 0.12)));
  } else {
    // 盔缨（红色鳍片）—— 与蓝衣士兵彻底区分
    const crest = new THREE.BoxGeometry(0.032, 0.155, 0.19);
    parts.push(partGeo(crest, 0, P.cloth, at(0, 1.02, 0.005)));
    parts.push(partGeo(new THREE.BoxGeometry(0.05, 0.05, 0.06), 0, P.armorLight, at(0, 0.965, 0.075)));
  }

  // ---------------- 手臂（枢轴在肩点，几何体向下延伸）
  const armLen = isEnemy ? 0.25 : 0.235;
  [-1, 1].forEach((s) => {
    const part = s < 0 ? 1 : 2;
    const armG = new THREE.BoxGeometry(0.072, armLen, 0.072);
    armG.translate(0, -armLen / 2, 0);
    const shoulder = new THREE.Matrix4().makeTranslation(s * 0.155, 0.615, 0);
    parts.push(partGeo(armG, part, P.armorLight, shoulder));

    // 手
    const hand = new THREE.BoxGeometry(0.075, 0.07, 0.075);
    hand.translate(0, -armLen - 0.03, 0);
    parts.push(partGeo(hand, part, P.skin, shoulder));

    // 左臂圆盾（曜日军团标志）
    if (!isEnemy && s > 0) {
      const shield = new THREE.CylinderGeometry(0.115, 0.115, 0.028, 6);
      shield.rotateZ(Math.PI / 2);
      shield.translate(0.062, -armLen * 0.55, 0);
      parts.push(partGeo(shield, part, P.armor, shoulder));
      const boss = new THREE.CylinderGeometry(0.042, 0.042, 0.035, 6);
      boss.rotateZ(Math.PI / 2);
      boss.translate(0.078, -armLen * 0.55, 0);
      parts.push(partGeo(boss, part, P.metal, shoulder));
    }
  });

  // ---------------- 腿（枢轴在髋点）
  const legLen = isEnemy ? 0.26 : 0.27;
  [-1, 1].forEach((s) => {
    const part = s < 0 ? 3 : 4;
    const hip = new THREE.Matrix4().makeTranslation(s * 0.072, 0.33, 0);
    const legG = new THREE.BoxGeometry(0.085, legLen, 0.085);
    legG.translate(0, -legLen / 2, 0);
    parts.push(partGeo(legG, part, P.dark, hip));

    const foot = new THREE.BoxGeometry(0.095, 0.06, 0.145);
    foot.translate(0, -legLen - 0.028, -0.028);
    parts.push(partGeo(foot, part, P.armor, hip));
  });

  const geo = mergeParts(parts);
  geo.name = "crowd-" + kind;
  return geo;
}

/** 武器几何体：放在右臂局部坐标里，随手臂摆动 */
export function buildWeaponGeometry(kind) {
  const parts = [];
  if (kind === "enemy") {
    const shaft = new THREE.BoxGeometry(0.055, 0.26, 0.055);
    shaft.translate(0.015, -0.34, -0.05);
    parts.push(partGeo(shaft, 2, 0x6a5a48, null));
    const headG = new THREE.BoxGeometry(0.13, 0.13, 0.13);
    headG.translate(0.015, -0.48, -0.05);
    parts.push(partGeo(headG, 2, 0x8d8471, null));
    return mergeParts(parts);
  }
  const blade = new THREE.BoxGeometry(0.028, 0.30, 0.075);
  blade.translate(0.02, -0.36, -0.055);
  parts.push(partGeo(blade, 2, 0xdfe9f0, null));
  const tip = new THREE.ConeGeometry(0.042, 0.09, 4);
  tip.rotateX(Math.PI);
  tip.translate(0.02, -0.50, -0.055);
  parts.push(partGeo(tip, 2, 0xe8f2f8, null));
  const guard = new THREE.BoxGeometry(0.10, 0.028, 0.05);
  guard.translate(0.02, -0.30, -0.055);
  parts.push(partGeo(guard, 2, 0xe0a55f, null));
  return mergeParts(parts);
}

/** 人群材质（风格化两段光照 + 边缘光 + 手写雾） */
export function createCrowdMaterial(env) {
  const uniforms = {
    uTime: { value: 0 },
    uRunSpeed: { value: 11.0 },
    uSwingAmp: { value: 0.82 },
    uBobAmp: { value: 0.035 },
    uLightDir: { value: new THREE.Vector3(0.35, 0.62, -0.72).normalize() },
    uRimColor: { value: new THREE.Color(0xffd9a0) },
    uRimStrength: { value: 0.9 },
    uFogColor: { value: new THREE.Color(env.fogColor) },
    uFogNear: { value: env.fogNear },
    uFogFar: { value: env.fogFar }
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aPart;
      attribute float aPhase;
      attribute vec3 aTint;

      uniform float uTime;
      uniform float uRunSpeed;
      uniform float uSwingAmp;
      uniform float uBobAmp;

      varying vec3 vColor;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vDepth;

      void main() {
        float phase = uTime * uRunSpeed + aPhase;
        float s = sin(phase);
        float ang = 0.0;

        // 四肢按部位绕枢轴摆动
        if (aPart > 0.5 && aPart < 1.5)      ang = s * uSwingAmp;
        else if (aPart > 1.5 && aPart < 2.5) ang = -s * uSwingAmp;
        else if (aPart > 2.5 && aPart < 3.5) ang = -s * uSwingAmp * 0.95;
        else if (aPart > 3.5)                ang = s * uSwingAmp * 0.95;

        vec3 pos = position;
        vec3 nrm = normal;
        if (abs(ang) > 0.0001) {
          float c = cos(ang);
          float sn = sin(ang);
          pos.yz = vec2(pos.y * c - pos.z * sn, pos.y * sn + pos.z * c);
          nrm.yz = vec2(nrm.y * c - nrm.z * sn, nrm.y * sn + nrm.z * c);
        }

        // 跑动上下起伏 + 轻微左右晃
        float bob = abs(s) * uBobAmp;
        pos.y += bob;
        pos.x += sin(phase * 0.5) * 0.012;

        vec4 instPos = instanceMatrix * vec4(pos, 1.0);
        vec4 worldPos = modelMatrix * instPos;
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * nrm);
        vColor = aColor * aTint;

        vec4 mv = viewMatrix * worldPos;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLightDir;
      uniform vec3 uRimColor;
      uniform float uRimStrength;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;

      varying vec3 vColor;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vDepth;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);

        float ndl = dot(N, L) * 0.5 + 0.5;
        // 两阶卡通光照
        float band = smoothstep(0.40, 0.56, ndl) * 0.55 + smoothstep(0.68, 0.84, ndl) * 0.45;

        vec3 col = vColor * (0.46 + 0.62 * band);
        col += vColor * 0.10 * max(N.y, 0.0);          // 天光
        col *= 1.0 - 0.26 * max(-N.y, 0.0);            // 底部压暗

        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col += uRimColor * fres * uRimStrength * 0.55;

        float fog = smoothstep(uFogNear, uFogFar, vDepth);
        col = mix(col, uFogColor, fog);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  mat.name = "crowd-material";
  return mat;
}

// ====================================================================
// BOSS：腐生军阀（高约 2.7，是普通士兵的 2.5 倍）
// 体型、配色、轮廓都和普通兵完全不同：驼背重甲、三根骨角、胸口绿色腐核、巨型骨锤
// ====================================================================
const BOSS_PALETTE = {
  armor: 0x9b4a42,
  armorLight: 0xc9805c,
  cloth: 0x6b4534,
  bone: 0xf2e8ce,
  skin: 0xb08069,
  dark: 0x422c24,
  glow: 0xd4ffdc
};

export function buildBossGeometry() {
  const P = BOSS_PALETTE;
  const parts = [];
  const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

  // 腿（枢轴在髋部）
  [-1, 1].forEach((s) => {
    const part = s < 0 ? 3 : 4;
    const hip = new THREE.Matrix4().makeTranslation(s * 0.26, 0.95, 0);
    const leg = new THREE.BoxGeometry(0.3, 0.82, 0.32);
    leg.translate(0, -0.41, 0);
    parts.push(partGeo(leg, part, P.cloth, hip));
    const knee = new THREE.BoxGeometry(0.36, 0.2, 0.38);
    knee.translate(0, -0.58, -0.02);
    parts.push(partGeo(knee, part, P.armor, hip));
    const foot = new THREE.BoxGeometry(0.36, 0.16, 0.5);
    foot.translate(0, -0.86, -0.08);
    parts.push(partGeo(foot, part, P.bone, hip));
  });

  // 肚子 / 躯干（八棱柱，很粗）
  parts.push(
    partGeo(new THREE.CylinderGeometry(0.56, 0.66, 0.95, 8), 0, P.cloth, at(0, 1.42, 0))
  );
  // 胸甲
  parts.push(
    partGeo(new THREE.CylinderGeometry(0.6, 0.55, 0.45, 8), 0, P.armor, at(0, 1.66, 0))
  );
  // 腰带
  parts.push(
    partGeo(new THREE.CylinderGeometry(0.64, 0.7, 0.18, 8), 0, P.dark, at(0, 1.02, 0))
  );
  // 胸口腐核（发光绿）
  const core = new THREE.OctahedronGeometry(0.15, 0);
  parts.push(partGeo(core, 0, P.glow, at(0, 1.68, -0.52)));

  // 肩甲 + 骨刺
  [-1, 1].forEach((s) => {
    const pad = new THREE.BoxGeometry(0.36, 0.26, 0.5);
    pad.rotateZ(s * 0.28);
    parts.push(partGeo(pad, 0, P.armorLight, at(s * 0.62, 1.86, 0)));
    const spike = new THREE.ConeGeometry(0.1, 0.34, 4);
    spike.rotateZ(-s * 0.5);
    parts.push(partGeo(spike, 0, P.bone, at(s * 0.78, 2.02, 0)));
  });

  // 头（驼背前倾）
  const head = new THREE.IcosahedronGeometry(0.32, 0);
  head.scale(1, 0.92, 1.02);
  parts.push(partGeo(head, 0, P.skin, at(0, 2.18, -0.12)));
  // 下颚
  const jaw = new THREE.BoxGeometry(0.42, 0.16, 0.32);
  parts.push(partGeo(jaw, 0, P.dark, at(0, 2.0, -0.2)));
  // 骨白面甲（让正面有一块亮色，远看也能认出脸）
  const mask = new THREE.BoxGeometry(0.4, 0.28, 0.12);
  parts.push(partGeo(mask, 0, P.bone, at(0, 2.16, -0.38)));
  // 双眼（发光）
  [-1, 1].forEach((s) => {
    const eye = new THREE.BoxGeometry(0.13, 0.09, 0.1);
    parts.push(partGeo(eye, 0, P.glow, at(s * 0.11, 2.21, -0.44)));
  });
  // 三根骨角
  const hornBig = new THREE.ConeGeometry(0.1, 0.52, 5);
  hornBig.rotateX(-0.3);
  parts.push(partGeo(hornBig, 0, P.bone, at(-0.24, 2.48, -0.02)));
  const hornBig2 = new THREE.ConeGeometry(0.1, 0.52, 5);
  hornBig2.rotateX(-0.3);
  parts.push(partGeo(hornBig2, 0, P.bone, at(0.24, 2.48, -0.02)));
  parts.push(partGeo(new THREE.ConeGeometry(0.07, 0.3, 4), 0, P.bone, at(0, 2.5, 0.16)));

  // 背部骨刺
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.ConeGeometry(0.09, 0.3 + i * 0.06, 4);
    sp.rotateX(0.5);
    parts.push(partGeo(sp, 0, P.bone, at(0, 1.9 - i * 0.28, 0.55)));
  }

  // 手臂（枢轴在肩）
  const armLen = 0.78;
  [-1, 1].forEach((s) => {
    const part = s < 0 ? 1 : 2;
    const shoulder = new THREE.Matrix4().makeTranslation(s * 0.68, 1.78, 0);
    const arm = new THREE.BoxGeometry(0.22, armLen, 0.22);
    arm.translate(0, -armLen / 2, 0);
    parts.push(partGeo(arm, part, P.armorLight, shoulder));
    const fist = new THREE.BoxGeometry(0.26, 0.24, 0.26);
    fist.translate(0, -armLen - 0.1, 0);
    parts.push(partGeo(fist, part, P.skin, shoulder));
    // 手腕骨刺
    const wrist = new THREE.ConeGeometry(0.07, 0.22, 4);
    wrist.translate(0, -armLen + 0.06, 0.1);
    parts.push(partGeo(wrist, part, P.bone, shoulder));
  });

  const geo = mergeParts(parts);
  geo.name = "boss";
  return geo;
}

/** BOSS 的巨型骨锤（挂在右臂局部坐标里） */
export function buildBossWeaponGeometry() {
  const parts = [];
  const shaft = new THREE.BoxGeometry(0.1, 0.85, 0.1);
  shaft.translate(0, -0.62, -0.1);
  parts.push(partGeo(shaft, 2, 0x4a3a2c, null));
  const head = new THREE.BoxGeometry(0.44, 0.34, 0.34);
  head.translate(0, -1.06, -0.1);
  parts.push(partGeo(head, 2, BOSS_PALETTE.bone, null));
  [-0.16, 0, 0.16].forEach((dx) => {
    const s = new THREE.ConeGeometry(0.07, 0.18, 4);
    s.rotateZ(Math.PI / 2);
    s.translate(dx + 0.24, -1.06, -0.1);
    parts.push(partGeo(s, 2, BOSS_PALETTE.bone, null));
  });
  return mergeParts(parts);
}

/** 圆形软阴影贴图（代替开销大的实时阴影） */
export function makeRadialTexture(size) {
  const s = size || 64;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(0.55, "rgba(0,0,0,0.28)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** 影子材质 + 几何体（贴地圆片） */
export function createShadowMaterial() {
  const geo = new THREE.PlaneGeometry(0.95, 0.95);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: makeRadialTexture(64),
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
    color: 0x2a1a10
  });
  return { geo, mat };
}
