import * as THREE from "three";

/**
 * 场景构建：天空 / 沙地 / 岩石 / 能量门 / 机关 / 拾取物 / 粒子特效
 * 所有贴图都是 canvas 程序化生成，不依赖外部素材。
 */

// ---------------------------------------------------------------- 工具
export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    }
  });
}

export function makeSandTexture() {
  const s = 512;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#bd8750";
  ctx.fillRect(0, 0, s, s);

  // 大块沙丘明暗
  for (let i = 0; i < 34; i++) {
    ctx.beginPath();
    const y = Math.random() * s;
    ctx.strokeStyle = Math.random() > 0.5 ? "rgba(150,100,58,0.26)" : "rgba(244,206,156,0.22)";
    ctx.lineWidth = 2 + Math.random() * 12;
    ctx.moveTo(0, y);
    for (let x = 0; x <= s; x += 24) {
      ctx.lineTo(x, y + Math.sin((x / s) * Math.PI * 2 + i) * 9);
    }
    ctx.stroke();
  }

  // 碎石与龟裂纹
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * s;
    const y = Math.random() * s;
    const r = 1 + Math.random() * 3.5;
    ctx.fillStyle = Math.random() > 0.45 ? "rgba(96,62,36,0.35)" : "rgba(255,232,192,0.35)";
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.75, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(110,72,42,0.16)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    let x = Math.random() * s;
    let y = Math.random() * s;
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (Math.random() - 0.5) * 90;
      y += (Math.random() - 0.5) * 90;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 颗粒
  const img = ctx.getImageData(0, 0, s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 22;
    img.data[i] = Math.min(255, Math.max(0, img.data[i] + n));
    img.data[i + 1] = Math.min(255, Math.max(0, img.data[i + 1] + n));
    img.data[i + 2] = Math.min(255, Math.max(0, img.data[i + 2] + n * 0.7));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function makeRoadTexture() {
  const w = 128;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#95683e";
  ctx.fillRect(0, 0, w, h);

  // 车辙 / 中央虚线
  ctx.strokeStyle = "rgba(90,58,34,0.35)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(18, h);
  ctx.moveTo(w - 18, 0);
  ctx.lineTo(w - 18, h);
  ctx.stroke();

  ctx.fillStyle = "rgba(255,236,196,0.72)";
  ctx.fillRect(w / 2 - 5, h * 0.12, 10, h * 0.34);

  // 边缘
  ctx.fillStyle = "rgba(120,80,46,0.5)";
  ctx.fillRect(0, 0, 3, h);
  ctx.fillRect(w - 3, 0, 3, h);

  // 噪点
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,230,190,0.10)" : "rgba(80,50,30,0.10)";
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeGlowTexture() {
  const s = 128;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,220,150,0.55)");
  g.addColorStop(1, "rgba(255,180,90,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// ---------------------------------------------------------------- 天空
export function createSky(env) {
  const geo = new THREE.SphereGeometry(520, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(env.skyTop) },
      uMid: { value: new THREE.Color(env.skyMid) },
      uBottom: { value: new THREE.Color(env.skyBottom) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBottom;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uBottom, uMid, smoothstep(0.42, 0.56, h));
        col = mix(col, uTop, smoothstep(0.56, 0.92, h));
        // 地平线附近的暖雾
        col = mix(col, uBottom, smoothstep(0.12, 0.0, abs(vDir.y)) * 0.55);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  return sky;
}

export function createSun(env) {
  const tex = makeGlowTexture();
  const mat = new THREE.SpriteMaterial({
    map: tex,
    color: 0xffd08a,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const sp = new THREE.Sprite(mat);
  const d = new THREE.Vector3(env.sunDir[0], env.sunDir[1], env.sunDir[2]).normalize().multiplyScalar(340);
  sp.position.copy(d);
  sp.scale.setScalar(150);
  return sp;
}

// ---------------------------------------------------------------- 地面
export function createGround(env, length) {
  const group = new THREE.Group();
  const totalLen = length + 120;

  const sandTex = makeSandTexture();
  sandTex.repeat.set(26, totalLen / 3.4);
  const groundGeo = new THREE.PlaneGeometry(env.groundWidth * 2, totalLen);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshLambertMaterial({ map: sandTex, color: 0xffffff });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(0, 0, 30 - totalLen / 2);
  group.add(ground);

  const roadTex = makeRoadTexture();
  roadTex.repeat.set(1, totalLen / 5.5);
  const roadGeo = new THREE.PlaneGeometry(8.4, totalLen);
  roadGeo.rotateX(-Math.PI / 2);
  const roadMat = new THREE.MeshLambertMaterial({ map: roadTex, color: 0xffffff });
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.position.set(0, 0.012, 30 - totalLen / 2);
  group.add(road);

  return {
    group,
    roadTex,
    update(z) {
      // 让路面虚线随前进滚动
      roadTex.offset.y = z / 5.5;
    }
  };
}

// ---------------------------------------------------------------- 岩石 / 峡谷
export function createRockField(rng, length) {
  const group = new THREE.Group();
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0x8a5136, flatShading: true });
  const count = Math.floor(length / 1.7);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const dist = 5.6 + rng() * 9;
    pos.set(side * dist, -0.6 + rng() * 0.8, 20 - (i / count) * (length + 60) - rng() * 8);
    const s = 0.6 + rng() * 2.4;
    scl.set(s * (0.8 + rng() * 0.6), s * (0.7 + rng() * 1.0), s * (0.8 + rng() * 0.6));
    q.setFromEuler(new THREE.Euler(rng() * 0.6, rng() * Math.PI, rng() * 0.4));
    m.compose(pos, q, scl);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  group.add(mesh);

  // 近处碎石（填满跑道两侧的空地，增强速度感）
  const pebbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const pebbleMat = new THREE.MeshLambertMaterial({ color: 0xa9714c, flatShading: true });
  const pebbleCount = Math.floor(length / 0.9);
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  for (let i = 0; i < pebbleCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const dist = 4.3 + rng() * 6.5;
    pos.set(side * dist, -0.18 + rng() * 0.14, 20 - (i / pebbleCount) * (length + 60) - rng() * 3);
    const sc = 0.12 + rng() * 0.32;
    scl.set(sc * (1 + rng() * 0.5), sc * (0.6 + rng() * 0.6), sc * (1 + rng() * 0.5));
    q.setFromEuler(new THREE.Euler(rng() * 0.8, rng() * Math.PI, rng() * 0.6));
    m.compose(pos, q, scl);
    pebbles.setMatrixAt(i, m);
  }
  pebbles.instanceMatrix.needsUpdate = true;
  pebbles.frustumCulled = false;
  group.add(pebbles);

  // 远处峡谷剪影
  const farGeo = new THREE.DodecahedronGeometry(1, 0);
  const farMat = new THREE.MeshLambertMaterial({ color: 0x7d4a3c, flatShading: true });
  const farCount = Math.floor(length / 9);
  const far = new THREE.InstancedMesh(farGeo, farMat, farCount);
  for (let i = 0; i < farCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const h = 22 + rng() * 42;
    pos.set(side * (26 + rng() * 20), h * 0.18, 10 - (i / farCount) * (length + 80));
    scl.set(10 + rng() * 10, h, 10 + rng() * 10);
    q.setFromEuler(new THREE.Euler(0, rng() * Math.PI, 0));
    m.compose(pos, q, scl);
    far.setMatrixAt(i, m);
  }
  far.instanceMatrix.needsUpdate = true;
  far.frustumCulled = false;
  group.add(far);

  return group;
}

// ---------------------------------------------------------------- 能量门
function makeGateTexture(label, good) {
  const w = 256;
  const h = 176;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  const accent = good ? "#8ef0a8" : "#ff7a6a";

  // 面板
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, good ? "rgba(38,74,52,0.92)" : "rgba(84,30,28,0.92)");
  grad.addColorStop(1, good ? "rgba(16,40,28,0.92)" : "rgba(44,14,14,0.92)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  const r = 18;
  ctx.moveTo(r, 0);
  ctx.lineTo(w - r, 0);
  ctx.quadraticCurveTo(w, 0, w, r);
  ctx.lineTo(w, h - r);
  ctx.quadraticCurveTo(w, h, w - r, h);
  ctx.lineTo(r, h);
  ctx.quadraticCurveTo(0, h, 0, h - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fill();

  // 内发光边框
  ctx.strokeStyle = accent;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 16;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 文字
  ctx.font = "bold 92px 'Segoe UI', 'Microsoft YaHei', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 10;
  ctx.strokeStyle = "rgba(0,0,0,0.55)";
  ctx.strokeText(label, w / 2, h / 2 + 4);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, w / 2, h / 2 + 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 生成一扇门（左右各一扇）
 * @param {object} leftOp  { label, good }
 * @param {object} rightOp
 */
export function createGatePair(leftOp, rightOp) {
  const group = new THREE.Group();
  const panels = [];

  const makePanel = (op, x) => {
    const tex = makeGateTexture(op.label, op.good);
    const geo = new THREE.PlaneGeometry(3.05, 2.1);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 1.42, 0);
    group.add(mesh);

    // 立柱
    const pillarGeo = new THREE.BoxGeometry(0.2, 2.55, 0.2);
    const pillarMat = new THREE.MeshLambertMaterial({
      color: op.good ? 0x4f8f66 : 0x9a4a3e,
      emissive: op.good ? 0x14351f : 0x3a120c,
      flatShading: true
    });
    [-1.5, 1.5].forEach((dx) => {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(x + dx, 1.27, 0.02);
      group.add(p);
    });

    // 地面光带
    const stripGeo = new THREE.PlaneGeometry(3.0, 0.5);
    stripGeo.rotateX(-Math.PI / 2);
    const stripMat = new THREE.MeshBasicMaterial({
      color: op.good ? 0x7cf0a0 : 0xff7a6a,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(x, 0.02, 0);
    group.add(strip);

    panels.push({ mesh, strip });
    return { op, mesh };
  };

  makePanel(leftOp, -1.78);
  makePanel(rightOp, 1.78);

  // 横梁（把左右两扇门框成一个关隘）
  const beamGeo = new THREE.BoxGeometry(6.98, 0.26, 0.3);
  const beamMat = new THREE.MeshLambertMaterial({ color: 0x6d4a33, flatShading: true });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(0, 2.66, 0.02);
  group.add(beam);

  const beamGlowGeo = new THREE.BoxGeometry(6.9, 0.06, 0.1);
  const beamGlowMat = new THREE.MeshBasicMaterial({ color: 0xffce8a, transparent: true, opacity: 0.85 });
  const beamGlow = new THREE.Mesh(beamGlowGeo, beamGlowMat);
  beamGlow.position.set(0, 2.51, 0.06);
  group.add(beamGlow);

  let fadeT = -1;

  return {
    group,
    panels,
    /** 穿过后快速收起，避免相机从门板中间穿过去 */
    markPassed() {
      fadeT = 0;
    },
    update(t, dt) {
      if (fadeT >= 0) {
        fadeT += dt || 0.016;
        const k = Math.min(1, fadeT / 0.32);
        const s = 1 - k * 0.75;
        group.scale.set(1, s, 1);
        for (const p of panels) {
          p.mesh.material.opacity = (1 - k) * 0.9;
          p.strip.material.opacity = (1 - k) * 0.4;
        }
        if (k >= 1) group.visible = false;
        return;
      }
      for (let i = 0; i < panels.length; i++) {
        const p = panels[i];
        p.mesh.material.opacity = 0.88 + Math.sin(t * 3 + i) * 0.1;
        p.strip.material.opacity = 0.26 + Math.sin(t * 4 + i * 1.7) * 0.1;
      }
    }
  };
}

// ---------------------------------------------------------------- 机关（落锤）
export function createSlammer(x) {
  const group = new THREE.Group();
  group.position.set(x, 0, 0);

  // 会上下砸落的整体（压路石板 + 尖刺），原点在地面
  const rig = new THREE.Group();
  group.add(rig);

  const blockGeo = new THREE.BoxGeometry(2.0, 0.85, 1.9);
  const blockMat = new THREE.MeshLambertMaterial({ color: 0x8f6b4d, flatShading: true });
  const block = new THREE.Mesh(blockGeo, blockMat);
  block.position.y = 0.45;
  rig.add(block);

  // 石板上的加固横梁
  const bandGeo = new THREE.BoxGeometry(2.12, 0.16, 2.0);
  const bandMat = new THREE.MeshLambertMaterial({ color: 0x6d4c34, flatShading: true });
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.position.y = 0.72;
  rig.add(band);

  const spikeGeo = new THREE.ConeGeometry(0.26, 0.42, 4);
  const spikeMat = new THREE.MeshLambertMaterial({ color: 0xa8937a, flatShading: true });
  [-0.55, 0, 0.55].forEach((dx) => {
    [-0.45, 0.45].forEach((dz) => {
      const sp = new THREE.Mesh(spikeGeo, spikeMat);
      sp.position.set(dx, -0.2, dz);
      sp.rotation.x = Math.PI;
      rig.add(sp);
    });
  });

  // 两侧立柱 + 顶部横梁：做成"压路机关"的框架（相机从中穿过不会撞到东西）
  const postGeo = new THREE.BoxGeometry(0.34, 4.6, 0.34);
  const postMat = new THREE.MeshLambertMaterial({ color: 0x6b4a33, flatShading: true });
  [-2.15, 2.15].forEach((dx) => {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(dx, 2.3, 0);
    group.add(post);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.5), postMat);
    cap.position.set(dx, 4.66, 0);
    group.add(cap);
  });
  const beamGeo = new THREE.BoxGeometry(4.7, 0.32, 0.4);
  const beam = new THREE.Mesh(beamGeo, postMat);
  beam.position.y = 4.78;
  group.add(beam);
  // 横梁上的警示色条
  const warnGeo = new THREE.BoxGeometry(4.5, 0.08, 0.44);
  const warnMat = new THREE.MeshBasicMaterial({ color: 0xffb04a });
  const warn = new THREE.Mesh(warnGeo, warnMat);
  warn.position.y = 4.6;
  group.add(warn);

  // 地面危险圈
  const ringGeo = new THREE.RingGeometry(0.55, 1.15, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff5a44,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.03;
  group.add(ring);

  const LIFT = 1.95; // 抬起高度

  return {
    group,
    setDrop(k) {
      // k: 0 = 悬在半空，1 = 砸到地面
      rig.position.y = LIFT * (1 - k);
      ringMat.opacity = 0.22 + (1 - k) * 0.45;
    },
    setDanger(on) {
      ringMat.color.setHex(on ? 0xff3b22 : 0xff8a44);
      ringMat.opacity = on ? 0.85 : 0.4;
    }
  };
}


// ---------------------------------------------------------------- 世界内血条
/**
 * 悬浮在怪物头顶的血条（Sprite，始终朝向相机且不被遮挡）
 * @param {object} opts { worldWidth, heightRatio, color, showText }
 */
export function createHealthBar(opts) {
  const o = opts || {};
  const W = 320;
  const H = 72;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: false
  });
  const sprite = new THREE.Sprite(mat);
  const worldWidth = o.worldWidth || 2.0;
  sprite.scale.set(worldWidth, (worldWidth * H) / W, 1);
  sprite.renderOrder = 30;
  sprite.visible = false;

  const baseColor = o.color || [0xff6a4a, 0xff3d2e];
  let last = -1;
  let label = o.label || "";

  function draw(ratio, text) {
    ctx.clearRect(0, 0, W, H);
    const padX = 6;
    const barY = H * 0.38;
    const barH = H * 0.4;

    // 底槽
    ctx.fillStyle = "rgba(12, 6, 4, 0.82)";
    roundRect(ctx, padX, barY, W - padX * 2, barH, barH / 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 210, 170, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 血量
    const r = Math.max(0, Math.min(1, ratio));
    if (r > 0) {
      const grad = ctx.createLinearGradient(0, barY, 0, barY + barH);
      const c0 = r > 0.35 ? baseColor[0] : 0xffc24a;
      const c1 = r > 0.35 ? baseColor[1] : 0xff8a1f;
      grad.addColorStop(0, hex(c0));
      grad.addColorStop(1, hex(c1));
      ctx.fillStyle = grad;
      roundRect(ctx, padX + 2, barY + 2, (W - padX * 2 - 4) * r, barH - 4, (barH - 4) / 2);
      ctx.fill();
    }

    // 名字
    if (label) {
      ctx.font = "bold 24px 'Segoe UI', 'Microsoft YaHei', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(0,0,0,0.7)";
      ctx.strokeText(label, W / 2, H * 0.2);
      ctx.fillStyle = "rgba(255, 226, 186, 0.95)";
      ctx.fillText(label, W / 2, H * 0.2);
    }

    // 文字
    if (o.showText !== false) {
      ctx.font = "bold 30px 'Segoe UI', 'Microsoft YaHei', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(0,0,0,0.65)";
      const label = text || Math.ceil(r * 100) + "%";
      ctx.strokeText(label, W / 2, barY + barH / 2 + 1);
      ctx.fillStyle = "#fff4e2";
      ctx.fillText(label, W / 2, barY + barH / 2 + 1);
    }
    tex.needsUpdate = true;
  }

  function hex(c) {
    return "#" + c.toString(16).padStart(6, "0");
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  draw(1, null);
  return {
    sprite,
    setLabel(text) {
      label = text || "";
      last = -2;
      draw(1, null);
    },
    set(ratio, text) {
      const key = Math.round(ratio * 200);
      if (key === last && !text) return;
      last = key;
      draw(ratio, text);
    },
    setVisible(v) {
      sprite.visible = !!v;
    }
  };
}

// ---------------------------------------------------------------- 兵刃拾取
export function createPickup(iconGeo, colorHex) {
  const group = new THREE.Group();

  // 悬浮的武器本体：几何体自带 aColor 顶点色，转成标准 color 属性后用 Lambert 渲染
  let core;
  if (iconGeo) {
    const g = iconGeo.clone();
    const aColor = g.attributes.aColor;
    if (aColor) {
      g.setAttribute("color", new THREE.BufferAttribute(aColor.array.slice(), 3));
    }
    g.computeBoundingBox();
    const center = new THREE.Vector3();
    g.boundingBox.getCenter(center);
    g.translate(-center.x, -center.y, -center.z);
    g.deleteAttribute("aPart");
    g.deleteAttribute("aColor");
    const mat = new THREE.MeshLambertMaterial({
      vertexColors: !!aColor,
      emissive: 0x2a1c0c,
      flatShading: true
    });
    core = new THREE.Mesh(g, mat);
    core.scale.setScalar(1.5);
  } else {
    core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshLambertMaterial({ color: 0xf0c88a, emissive: 0x6a4a1a, flatShading: true })
    );
  }
  core.position.y = 1.15;
  group.add(core);

  const ringGeo = new THREE.TorusGeometry(0.62, 0.045, 8, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: colorHex || 0xffd66a,
    transparent: true,
    opacity: 0.85
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 1.15;
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeGlowTexture(),
      color: colorHex || 0xffcf7a,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  glow.position.y = 1.15;
  glow.scale.setScalar(1.7);
  group.add(glow);

  return {
    group,
    update(t) {
      core.rotation.y = t * 1.6;
      core.rotation.z = Math.sin(t * 1.3) * 0.25;
      core.position.y = 1.15 + Math.sin(t * 2.2) * 0.12;
      ring.rotation.z = t * 1.2;
      ring.position.y = core.position.y;
      glow.position.y = core.position.y;
      glow.material.opacity = 0.5 + Math.sin(t * 3.4) * 0.14;
    }
  };
}

// ---------------------------------------------------------------- 粒子系统
export class Effects {
  constructor(env, max) {
    this.max = max || 260;
    this.count = 0;
    this.positions = new Float32Array(this.max * 3);
    this.colors = new Float32Array(this.max * 3);
    this.vel = new Float32Array(this.max * 3);
    this.life = new Float32Array(this.max);
    this.maxLife = new Float32Array(this.max);
    this.size = new Float32Array(this.max);
    this.size0 = new Float32Array(this.max);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.colors, 3));
    geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTex: { value: makeGlowTexture() } },
      vertexShader: /* glsl */ `
        attribute float size;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (62.0 / max(-mv.z, 1.0));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying vec3 vColor;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          if (t.a < 0.02) discard;
          gl_FragColor = vec4(vColor, t.a);
        }
      `,
      vertexColors: true
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.geo = geo;
    this.env = env;
    this._tmpColor = new THREE.Color();
    // 初始全部丢到视野外
    for (let i = 0; i < this.max; i++) this.positions[i * 3 + 1] = -100;
  }

  /** 在某个位置炸开一簇粒子（sizeScale 用来区分尘土/火花的大小） */
  burst(x, y, z, colorHex, amount, power, sizeScale) {
    const n = amount || 10;
    const p = power || 3.2;
    const ss = sizeScale || 1;
    for (let k = 0; k < n; k++) {
      const i = this.count % this.max;
      this.count++;
      this.positions[i * 3] = x + (Math.random() - 0.5) * 0.3;
      this.positions[i * 3 + 1] = y + Math.random() * 0.5;
      this.positions[i * 3 + 2] = z + (Math.random() - 0.5) * 0.3;
      const a = Math.random() * Math.PI * 2;
      const sp = p * (0.4 + Math.random());
      this.vel[i * 3] = Math.cos(a) * sp * 0.7;
      this.vel[i * 3 + 1] = 1.5 + Math.random() * p;
      this.vel[i * 3 + 2] = Math.sin(a) * sp * 0.7 + 1.0;
      this.life[i] = this.maxLife[i] = 0.45 + Math.random() * 0.45;
      this.size[i] = (3.2 + Math.random() * 4.2) * ss;
      this.size0[i] = ss;
      this._tmpColor.setHex(colorHex);
      this.colors[i * 3] = this._tmpColor.r;
      this.colors[i * 3 + 1] = this._tmpColor.g;
      this.colors[i * 3 + 2] = this._tmpColor.b;
    }
  }

  update(dt) {
    let live = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      live++;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -100;
        continue;
      }
      this.vel[i * 3 + 1] -= 9.5 * dt;
      this.positions[i * 3] += this.vel[i * 3] * dt;
      this.positions[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.positions[i * 3 + 1] < 0.05) {
        this.positions[i * 3 + 1] = 0.05;
        this.vel[i * 3 + 1] *= -0.35;
        this.vel[i * 3] *= 0.6;
        this.vel[i * 3 + 2] *= 0.6;
      }
      const k = this.life[i] / this.maxLife[i];
      this.size[i] = (3.2 + 4.2 * k) * k * this.size0[i];
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    return live;
  }
}

// ---------------------------------------------------------------- 数字牌（人群上方的兵力数）
export function createNumberBoard() {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.9, 0.95, 1);
  sprite.renderOrder = 20;

  let current = null;

  function draw(text, color) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = "bold 104px 'Segoe UI', 'Microsoft YaHei', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 20;
    ctx.strokeStyle = "rgba(28,14,8,0.85)";
    ctx.strokeText(text, canvas.width / 2, canvas.height / 2 + 4);
    const g = ctx.createLinearGradient(0, 34, 0, 130);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, color || "#ffd88a");
    ctx.fillStyle = g;
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
    tex.needsUpdate = true;
  }

  return {
    sprite,
    set(value, color) {
      const text = String(Math.max(0, Math.round(value)));
      if (text === current) return;
      current = text;
      // 位数越多字号越小
      const len = text.length;
      if (len > 3) sprite.scale.set(2.3, 1.15, 1);
      if (len > 4) sprite.scale.set(2.7, 1.35, 1);
      draw(text, color);
    },
    setVisible(v) {
      sprite.visible = v;
    }
  };
}
