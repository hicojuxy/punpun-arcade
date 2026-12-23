// 「胖胖群岛 & 胖胖点灯」同宇宙海滨灯塔小镇精品 3D 艺术资产与大气/海浪 Shader 库

import * as T from './vendor/three.module.min.js';

export const PALETTE = {
  sky: 0xfff9ed,
  red: 0xe64e31,
  tile: 0xd9462b,
  blue: 0x2b6ea3,
  leaf: 0x42a95f,
  leafLight: 0x76c451,
  leafAutumn: 0xeb8434,
  wood: 0xb86835,
  plankA: 0xe4a763,
  plankB: 0xd68f4e,
  honey: 0xffb635,
  cream: 0xfff2cf,
  wallWarm: 0xfff7e4,
  wallSand: 0xfbe3b5,
  ink: 0x1f3346,
  rock: 0x7e9394,
  rockLight: 0xaab6a6,
  sand: 0xf7d894,
  grassA: 0x8cc751,
  grassB: 0x9bd25a,
};

// 从正午碧海晴空 -> 琥珀午后 -> 落日橘海 -> 繁星灯塔之夜 的 5 段电影级色温表
export const DAY_CYCLE = [
  { top: 0x399fdc, low: 0xcbf1ef, sun: 0xfff5dc, sunInt: 1.55, ambInt: 2.05, sea: 0x19b0bd, deep: 0x0b6aa4, night: 0 },
  { top: 0x4b9cd0, low: 0xf5ecd0, sun: 0xffebb8, sunInt: 1.52, ambInt: 1.95, sea: 0x23a9b5, deep: 0x0e639b, night: 0 },
  { top: 0x5c78ad, low: 0xffba7a, sun: 0xffb972, sunInt: 1.45, ambInt: 1.75, sea: 0x3a8ca3, deep: 0x184f82, night: 0.15 },
  { top: 0x35457d, low: 0xd97d7e, sun: 0xe89c94, sunInt: 1.22, ambInt: 1.55, sea: 0x366290, deep: 0x183464, night: 0.55 },
  { top: 0x0f1b46, low: 0x32528c, sun: 0xb6ceff, sunInt: 1.05, ambInt: 1.42, sea: 0x1b4378, deep: 0x0b1e48, night: 1.0 },
];

const matCache = new Map();
const geoCache = new Map();

export function flatMat(hex) {
  if (hex && hex.isMaterial) return hex;
  if (!matCache.has(hex)) {
    matCache.set(hex, new T.MeshStandardMaterial({ color: hex, roughness: 0.92, flatShading: true }));
  }
  return matCache.get(hex);
}

export const sharedWindowGlass = new T.MeshStandardMaterial({
  color: 0x23485c,
  emissive: 0xffbe55,
  emissiveIntensity: 0.05,
  roughness: 0.35,
});

export const sharedLampGlow = new T.MeshStandardMaterial({
  color: 0xffe494,
  emissive: 0xffa738,
  emissiveIntensity: 0.45,
  roughness: 0.4,
});

function cachedGeo(key, factory) {
  if (!geoCache.has(key)) geoCache.set(key, factory());
  return geoCache.get(key);
}

export function grp(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}

export function addBox(parent, color, x, y, z, w, h, d, cast = true) {
  const m = new T.Mesh(cachedGeo('box', () => new T.BoxGeometry(1, 1, 1)), flatMat(color));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function addBall(parent, color, x, y, z, rx, ry = rx, rz = rx, detail = 1, cast = true) {
  const m = new T.Mesh(
    cachedGeo(`ico_${detail}`, () => new T.IcosahedronGeometry(1, detail)),
    flatMat(color)
  );
  m.position.set(x, y, z);
  m.scale.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function addCyl(parent, color, x, y, z, rTop, rBot, h, segs = 12, cast = true) {
  const key = `cyl_${rTop.toFixed(2)}_${rBot.toFixed(2)}_${segs}`;
  const m = new T.Mesh(
    cachedGeo(key, () => new T.CylinderGeometry(rTop, rBot, 1, segs)),
    flatMat(color)
  );
  m.position.set(x, y, z);
  m.scale.set(1, h, 1);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ============ 1. 大气散射渐变与繁星天空穹顶 Shader ============
export function createAtmosphericSky(scene, radius = 230) {
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new T.Color(DAY_CYCLE[0].top) },
      low: { value: new T.Color(DAY_CYCLE[0].low) },
      night: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 top;
      uniform vec3 low;
      uniform float night;
      float hash(vec3 p) {
        return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = mix(low, top, smoothstep(-0.04, 0.56, d.y));
        vec3 cell = floor(d * 72.0);
        vec3 sub = fract(d * 72.0) - 0.5;
        float star = step(0.986, hash(cell)) * smoothstep(0.32, 0.0, length(sub));
        c += star * night * smoothstep(0.06, 0.34, d.y);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const dome = new T.Mesh(new T.SphereGeometry(radius, 24, 16), skyMat);
  scene.add(dome);
  return { dome, skyMat };
}

// ============ 2. 沿海岸线拍打双层白沫浪花与波光焦散纹的大海 Shader ============
// shoreX: 海岸线基准 X 坐标（例如左侧大海 x < shoreX，靠近 shoreX 处自动涌起两道随波浪呼吸的洁白泡沫浪花！）
export function createCoastalSea(scene, { shoreX = -5.4, y = -0.35, width = 280, length = 320 } = {}) {
  const seaMat = new T.ShaderMaterial({
    transparent: true,
    uniforms: {
      time: { value: 0 },
      shoreX: { value: shoreX },
      sea: { value: new T.Color(DAY_CYCLE[0].sea) },
      deep: { value: new T.Color(DAY_CYCLE[0].deep) },
      fogColor: { value: new T.Color(DAY_CYCLE[0].low) },
      fogNear: { value: 48 },
      fogFar: { value: 165 },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      uniform float time;
      uniform float shoreX;
      uniform vec3 sea;
      uniform vec3 deep;
      uniform vec3 fogColor;
      uniform float fogNear;
      uniform float fogFar;
      void main() {
        // 距离海岸线的深度 (越往左越深)
        float distFromShore = shoreX - vWorld.x + 0.45 * sin(vWorld.z * 0.14);
        float depth = clamp(distFromShore * 0.22, 0.0, 4.0);
        float wave = 0.5 * sin(0.38 * vWorld.x + 0.24 * vWorld.z + time * 1.1)
                   + 0.32 * cos(0.52 * vWorld.z - 0.28 * vWorld.x - time * 1.4);

        vec3 col = mix(sea, deep, smoothstep(0.3, 3.2, depth - wave * 0.25));
        // 浅滩翡翠透亮色带
        col = mix(vec3(0.58, 0.96, 0.88), col, smoothstep(0.0, 1.35, depth));

        // 两道随时间向沙滩涌动拍打的洁白海岸浪花泡沫 (Shoreline Foam)
        float surge1 = distFromShore - 0.38 - 0.22 * sin(time * 1.9 + vWorld.z * 0.45);
        float surge2 = distFromShore - 1.35 - 0.26 * sin(time * 1.9 + vWorld.z * 0.45 - 1.2);
        float foam = (1.0 - smoothstep(0.04, 0.18, abs(surge1)))
                   + 0.62 * (1.0 - smoothstep(0.05, 0.22, abs(surge2)));

        // 海面阳光细碎水纹反光 (Caustic Sparkles)
        float rip = abs(fract(vWorld.z * 0.36 + 0.14 * sin(vWorld.x * 0.7 + time * 1.2) + time * 0.08) - 0.5);
        float glint = (1.0 - smoothstep(0.012, 0.048, rip))
                    * smoothstep(0.88, 1.36, sin(vWorld.x * 1.1 + vWorld.z * 0.35 + time * 0.9) + 0.6 * sin(vWorld.z * 1.7 - time * 1.1));

        col = mix(col, vec3(1.0), clamp(foam * 0.88 + glint * 0.38, 0.0, 1.0));

        float camDist = length(vWorld - cameraPosition);
        col = mix(col, fogColor, smoothstep(fogNear, fogFar, camDist));
        float alpha = smoothstep(-0.15, 0.25, distFromShore) * 0.94;
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new T.Mesh(new T.PlaneGeometry(width, length), seaMat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(shoreX - width * 0.46, y, -length * 0.35);
  scene.add(mesh);
  return { mesh, seaMat };
}

// 根据进度 (0 ~ 1) 平滑更新天空、大海、雾气、窗户灯火与三点真猫照明
export function applyDayCycle(progress, { skyMat, seaMat, fog, sunLight, hemiLight }) {
  const scaled = Math.max(0, Math.min(DAY_CYCLE.length - 1.001, progress * (DAY_CYCLE.length - 1)));
  const idx = Math.floor(scaled);
  const u = scaled - idx;
  const a = DAY_CYCLE[idx];
  const b = DAY_CYCLE[Math.min(DAY_CYCLE.length - 1, idx + 1)];

  const cTop = new T.Color(a.top).lerp(new T.Color(b.top), u);
  const cLow = new T.Color(a.low).lerp(new T.Color(b.low), u);
  const cSun = new T.Color(a.sun).lerp(new T.Color(b.sun), u);
  const cSea = new T.Color(a.sea).lerp(new T.Color(b.sea), u);
  const cDeep = new T.Color(a.deep).lerp(new T.Color(b.deep), u);
  const night = a.night + (b.night - a.night) * u;

  if (skyMat) {
    skyMat.uniforms.top.value.copy(cTop);
    skyMat.uniforms.low.value.copy(cLow);
    skyMat.uniforms.night.value = night;
  }
  if (seaMat) {
    seaMat.uniforms.sea.value.copy(cSea);
    seaMat.uniforms.deep.value.copy(cDeep);
    seaMat.uniforms.fogColor.value.copy(cLow);
  }
  if (fog) {
    fog.color.copy(cLow);
  }
  if (sunLight) {
    sunLight.color.copy(cSun);
    sunLight.intensity = a.sunInt + (b.sunInt - a.sunInt) * u;
  }
  if (hemiLight) {
    hemiLight.color.copy(cTop).lerp(new T.Color(0xfffbf6), 0.72);
    hemiLight.groundColor.copy(cLow).lerp(new T.Color(0xdbcabd), 0.55);
    hemiLight.intensity = a.ambInt + (b.ambInt - a.ambInt) * u;
  }

  // 黄昏入夜自动点亮小镇全部玻璃木窗与海港串灯！
  sharedWindowGlass.emissiveIntensity = 0.05 + night * 0.95;
  sharedLampGlow.emissiveIntensity = 0.35 + night * 1.15;
  return night;
}

// ============ 3. 海岛精雕地标建筑与自然植被构建器 ============

// 带立体阶梯山墙、瓦楞条斜坡屋顶、蓝色百叶窗框、暖光玻璃窗与球形门把手的精雕海岛木屋
export function buildIslandCottage(parent, { w = 4.6, h = 3.1, d = 4.2, roofColor = PALETTE.red, wallColor = PALETTE.wallWarm } = {}) {
  const g = grp(parent);
  addBox(g, wallColor, 0, h / 2, 0, w, h, d);

  // 逐层收窄的阶梯山墙三角面
  for (let i = 0; i < 7; i++) {
    addBox(g, wallColor, 0, h + i * 0.18, 0, w * (1 - i / 7.2), 0.2, d - 0.06);
  }

  // 双侧斜坡屋檐 + 7 道立体瓦楞脊条
  const roofRise = 1.42;
  const angle = Math.atan2(roofRise, w / 2);
  const slopeLen = Math.hypot(roofRise, w / 2) + 0.38;
  [-1, 1].forEach((s) => {
    const wing = grp(g, s * (w / 4 + 0.05), h + roofRise * 0.52, 0);
    wing.rotation.z = -s * angle;
    addBox(wing, roofColor, 0, 0, 0, slopeLen, 0.18, d + 0.48);
    for (let j = 0; j < 7; j++) {
      addBox(wing, PALETTE.tile, 0, 0.11, (j / 6 - 0.5) * (d + 0.1), slopeLen, 0.06, 0.08, false);
    }
  });

  // 精致红砖小烟囱
  addBox(g, PALETTE.wood, w * 0.26, h + 1.15, -d * 0.22, 0.52, 1.05, 0.52);
  addBox(g, PALETTE.cream, w * 0.26, h + 1.7, -d * 0.22, 0.62, 0.12, 0.62);

  // 朝向街道 (-X 侧与 +Z 侧) 的木门、蜂蜜金门球与双格发光蓝框木窗
  addBox(g, PALETTE.wood, -w / 2 - 0.03, 0.78, 0, 0.1, 1.56, 0.88);
  addBall(g, PALETTE.honey, -w / 2 - 0.1, 0.76, 0.26, 0.065, 0.065, 0.065, 0, false);

  [-1, 1].forEach((sz) => {
    const wz = sz * d * 0.3;
    addBox(g, PALETTE.blue, -w / 2 - 0.03, 1.72, wz, 0.08, 0.96, 0.84);
    addBox(g, sharedWindowGlass, -w / 2 - 0.06, 1.72, wz, 0.08, 0.76, 0.66, false);
    addBox(g, PALETTE.sky, -w / 2 - 0.1, 1.72, wz, 0.04, 0.78, 0.06, false);
  });

  return g;
}

// 7 叶弧形热带海滩椰子树 + 椰果
export function buildPalmTree(parent, scale = 1) {
  const g = grp(parent);
  g.scale.setScalar(scale);
  for (let i = 0; i < 4; i++) {
    const seg = addCyl(g, PALETTE.wood, 0.06 * i * i * 0.5, 0.32 + i * 0.52, 0, 0.11, 0.15 - i * 0.01, 0.58, 7);
    seg.rotation.z = -i * 0.05;
  }
  for (let i = 0; i < 7; i++) {
    const arm = grp(g, 0.26, 2.28, 0);
    arm.rotation.y = (i * Math.PI * 2) / 7;
    const leaf = addBall(arm, i % 2 ? 0x4ea644 : 0x82c73a, 0.64, 0, 0, 0.82, 0.1, 0.24, 1);
    leaf.rotation.z = -0.32;
  }
  addBall(g, PALETTE.wood, 0.34, 2.08, 0.15, 0.13, 0.13, 0.13, 0, false);
  addBall(g, PALETTE.wood, 0.14, 2.08, -0.12, 0.12, 0.12, 0.12, 0, false);
  return g;
}

// 三层童话松树 / 双球阔叶树
export function buildIslandTree(parent, kind = 0, scale = 1) {
  const g = grp(parent);
  g.scale.setScalar(scale);
  if (kind === 0) {
    addCyl(g, PALETTE.wood, 0, 0.55, 0, 0.11, 0.17, 1.1, 7);
    [0x2a7d57, PALETTE.leaf, PALETTE.leafLight].forEach((col, idx) => {
      addCyl(g, col, 0, 1.25 + idx * 0.52, 0, 0.03, 0.78 - idx * 0.13, 1.2, 8);
    });
  } else {
    const c1 = kind === 2 ? 0xdf6f2d : 0x3a8f50;
    const c2 = kind === 2 ? 0xff9b38 : 0x7ec238;
    addCyl(g, PALETTE.wood, 0, 0.62, 0, 0.12, 0.18, 1.25, 7);
    addBall(g, c1, 0.08, 1.52, 0, 0.76, 0.68, 0.74, 1);
    addBall(g, c2, -0.14, 2.04, 0.06, 0.64, 0.58, 0.62, 1);
  }
  return g;
}

// 红白 6 层条纹高耸海岬大灯塔 + 旋转金色光束
export function buildGrandLighthouse(parent) {
  const g = grp(parent);
  for (let j = 0; j < 6; j++) {
    addCyl(g, j % 2 ? PALETTE.sky : PALETTE.tile, 0, 1 + j * 2, 0, 2.1 - j * 0.15, 2.25 - j * 0.15, 2.02, 16);
  }
  addCyl(g, PALETTE.ink, 0, 12.1, 0, 1.95, 1.85, 0.3, 16);
  addCyl(g, sharedLampGlow, 0, 13.2, 0, 0.92, 0.92, 1.85, 12, false);
  addCyl(g, PALETTE.red, 0, 14.8, 0, 0.08, 1.65, 1.45, 16);
  addBall(g, PALETTE.honey, 0, 15.65, 0, 0.22, 0.22, 0.22, 0, false);

  const beamPivot = grp(g, 0, 13.2, 0);
  const beamMat = new T.MeshBasicMaterial({
    color: 0xffefb4,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    fog: false,
    side: T.DoubleSide,
  });
  [-1, 1].forEach((s) => {
    const cone = new T.Mesh(new T.CylinderGeometry(4.5, 0.7, 42, 14, 1, true), beamMat);
    cone.position.set(0, -1, s * 21);
    cone.rotation.x = (s * Math.PI) / 2 + s * 0.04;
    beamPivot.add(cone);
  });

  g.userData.beamPivot = beamPivot;
  g.userData.beamMat = beamMat;
  return g;
}

// 四帆旋转海岛大风车
export function buildIslandWindmill(parent) {
  const g = grp(parent);
  addCyl(g, 0xffefd1, 0, 3.4, 0, 1.25, 2.05, 6.8, 12);
  addCyl(g, PALETTE.red, 0, 7.6, 0, 0.05, 1.8, 1.8, 12);

  const rotor = grp(g, 0, 6.0, 1.45);
  for (let a = 0; a < 4; a++) {
    const arm = grp(rotor);
    arm.rotation.z = (a * Math.PI) / 2;
    addBox(arm, PALETTE.wood, 0, 2.1, 0, 0.16, 4.2, 0.16, false);
    addBox(arm, PALETTE.sky, 0.38, 2.7, 0.04, 0.76, 2.6, 0.08, false);
    addBox(arm, PALETTE.red, 0.38, 3.85, 0.04, 0.76, 0.36, 0.09, false);
  }
  addBall(rotor, PALETTE.honey, 0, 0, 0.12, 0.36, 0.36, 0.36, 0, false);
  g.userData.rotor = rotor;
  return g;
}

// 海面摇晃的「胖胖号」红蓝邮船
export function buildMailBoat(parent) {
  const boat = grp(parent);
  [
    [PALETTE.red, 0.3, 1.05, 1.9],
    [PALETTE.sky, 0.58, 1.1, 1.96],
    [0xe8af6b, 0.76, 1.02, 1.82],
  ].forEach(([col, y, sx, sz]) => {
    const hull = addCyl(boat, col, 0, y, 0, 1, 0.92, 0.38, 12, false);
    hull.scale.set(sx, 0.38, sz);
  });
  addBox(boat, PALETTE.sky, 0, 1.35, -0.45, 1.26, 0.9, 1.16, false);
  addBox(boat, PALETTE.blue, 0, 1.4, -0.45, 1.32, 0.36, 1.22, false);
  addBox(boat, PALETTE.red, 0, 1.88, -0.45, 1.5, 0.16, 1.45, false);
  addCyl(boat, PALETTE.ink, -0.28, 2.22, -0.65, 0.15, 0.19, 0.65, 10, false);
  return boat;
}

// 立体金色小鱼干收集物（带尾鳍与黑眼睛）
export function buildGoldenFish() {
  const g = new T.Group();
  addBall(g, 0xffc642, 0, 0, 0, 0.15, 0.24, 0.38, 1, false);
  const tail = addCyl(g, 0xf08c2e, 0, 0, -0.44, 0.24, 0.03, 0.28, 4, false);
  tail.rotation.x = -Math.PI / 2;
  addBall(g, PALETTE.ink, 0.11, 0.06, 0.2, 0.04, 0.04, 0.04, 0, false);
  addBall(g, PALETTE.ink, -0.11, 0.06, 0.2, 0.04, 0.04, 0.04, 0, false);
  return g;
}

// 发光月光罐头特殊道具（参考《胖胖点灯》月光罐头）
export function buildMoonlightCan(accentColor = PALETTE.blue) {
  const g = new T.Group();
  const glowMat = new T.MeshStandardMaterial({
    color: 0xfff3b8,
    emissive: 0xffcf48,
    emissiveIntensity: 0.75,
    roughness: 0.4,
  });
  const body = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.36, 16), glowMat);
  g.add(body);
  [-0.2, 0.2].forEach((ry) => {
    addCyl(g, 0xd8e0e5, 0, ry, 0, 0.45, 0.45, 0.06, 16, false);
  });
  addBall(g, accentColor, 0, 0, 0.39, 0.22, 0.11, 0.07, 1, false);
  return g;
}
