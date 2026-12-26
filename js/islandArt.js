// 「胖胖群岛 & 胖胖点灯」同宇宙海滨灯塔小镇次世代 3D 艺术资产与大气/三维反射海浪/风场草海 Shader 库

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

// 从正午碧海晴空 -> 琥珀午后 -> 蜜桃落日橘海 -> 暮色紫霞 -> 繁星灯塔之夜 的 5 段电影级色温表
export const DAY_CYCLE = [
  { top: 0x2f95d8, low: 0xc8f2f0, sun: 0xfff6e0, sunInt: 1.58, ambInt: 2.05, sea: 0x16b3c0, deep: 0x0a629e, sunElev: 0.42, night: 0 },
  { top: 0x4799cf, low: 0xf7edd0, sun: 0xffecb8, sunInt: 1.54, ambInt: 1.96, sea: 0x21aab6, deep: 0x0d5f98, sunElev: 0.28, night: 0 },
  { top: 0x5672ab, low: 0xffb472, sun: 0xffb469, sunInt: 1.48, ambInt: 1.76, sea: 0x378aa3, deep: 0x174b7f, sunElev: 0.13, night: 0.16 },
  { top: 0x31417a, low: 0xdc797c, sun: 0xe89b94, sunInt: 1.24, ambInt: 1.56, sea: 0x335f8e, deep: 0x163162, sunElev: 0.05, night: 0.56 },
  { top: 0x0c1842, low: 0x2d4e88, sun: 0xb8d0ff, sunInt: 1.08, ambInt: 1.44, sea: 0x183f74, deep: 0x091b44, sunElev: 0.34, night: 1.0 },
];

const matCache = new Map();
const geoCache = new Map();

export function flatMat(hex) {
  if (hex && hex.isMaterial) return hex;
  if (!matCache.has(hex)) {
    matCache.set(hex, new T.MeshStandardMaterial({ color: hex, roughness: 0.88, flatShading: true }));
  }
  return matCache.get(hex);
}

export const sharedWindowGlass = new T.MeshStandardMaterial({
  color: 0x23485c,
  emissive: 0xffc45e,
  emissiveIntensity: 0.08,
  roughness: 0.28,
});

export const sharedLampGlow = new T.MeshStandardMaterial({
  color: 0xffe89e,
  emissive: 0xffad3b,
  emissiveIntensity: 0.65,
  roughness: 0.32,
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

// ============ 1. 大气散射渐变、太阳/明月圆盘日冕与防溢出繁星天空穹顶 Shader ============
export function createAtmosphericSky(scene, radius = 235) {
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new T.Color(DAY_CYCLE[0].top) },
      low: { value: new T.Color(DAY_CYCLE[0].low) },
      sunColor: { value: new T.Color(DAY_CYCLE[0].sun) },
      sunDir: { value: new T.Vector3(-0.38, 0.42, -0.82).normalize() },
      night: { value: 0 },
    },
    vertexShader: `
      precision highp float;
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vDir;
      uniform vec3 top;
      uniform vec3 low;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      uniform float night;

      // 移动端 GPU 100% 零溢出的安全星空哈希
      float safeHash(vec3 p) {
        vec3 q = fract(p * vec3(0.1031, 0.1030, 0.0973));
        q += dot(q, q.yxz + 33.33);
        return fract((q.x + q.y) * q.z);
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = smoothstep(-0.05, 0.58, d.y);
        vec3 c = mix(low, top, h);

        // 地平线海雾柔光带
        float horizonGlow = exp(-abs(d.y) * 9.5) * 0.18;
        c += mix(sunColor, low, 0.5) * horizonGlow * (1.0 - night * 0.55);

        // 太阳 / 皎洁明月天体圆盘与双层米氏散射日冕 (Mie Corona)
        vec3 sDir = normalize(sunDir);
        float mu = max(0.0, dot(d, sDir));
        float corona = pow(mu, 10.0) * 0.24 + pow(mu, 64.0) * 0.45;
        float disc = smoothstep(0.9982, 0.9993, mu);
        vec3 orbTint = mix(vec3(1.0, 0.95, 0.82), vec3(0.88, 0.94, 1.0), night);
        c += sunColor * corona * mix(1.0, 0.45, night);
        c = mix(c, orbTint * 1.45, disc * smoothstep(-0.04, 0.04, d.y));

        // 夜晚璀璨双层繁星
        if (night > 0.01) {
          vec3 cell = floor(d * 76.0);
          vec3 sub = fract(d * 76.0) - 0.5;
          float rnd = safeHash(cell);
          float star = step(0.985, rnd) * smoothstep(0.32, 0.0, length(sub));
          c += vec3(0.92, 0.96, 1.0) * star * night * smoothstep(0.04, 0.32, d.y) * 1.25;
        }

        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const dome = new T.Mesh(new T.SphereGeometry(radius, 28, 20), skyMat);
  scene.add(dome);
  return { dome, skyMat };
}

// ============ 2. 三维涌浪顶点起伏 + 菲涅尔晚霞反射 + 落日碎金光道 + 湿沙泡沫拍岸的大海 Shader ============
export function createCoastalSea(scene, { shoreX = -5.4, y = -0.35, width = 260, length = 310 } = {}) {
  const seaMat = new T.ShaderMaterial({
    transparent: true,
    uniforms: {
      time: { value: 0 },
      shoreX: { value: shoreX },
      sea: { value: new T.Color(DAY_CYCLE[0].sea) },
      deep: { value: new T.Color(DAY_CYCLE[0].deep) },
      skyTop: { value: new T.Color(DAY_CYCLE[0].top) },
      fogColor: { value: new T.Color(DAY_CYCLE[0].low) },
      sunColor: { value: new T.Color(DAY_CYCLE[0].sun) },
      sunDir: { value: new T.Vector3(-0.38, 0.42, -0.82).normalize() },
      fogNear: { value: 50 },
      fogFar: { value: 170 },
    },
    vertexShader: `
      precision highp float;
      uniform float time;
      uniform float shoreX;
      varying vec3 vWorld;
      varying float vSwell;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float dist = max(0.0, shoreX - wp.x);
        float amp = smoothstep(0.2, 7.5, dist) * 0.24;
        float swell = sin(wp.x * 0.34 + wp.z * 0.19 + time * 1.35) * 0.62
                    + cos(wp.z * 0.41 - wp.x * 0.23 - time * 1.1) * 0.38;
        wp.y += swell * amp;
        vWorld = wp.xyz;
        vSwell = swell;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vWorld;
      varying float vSwell;
      uniform float time;
      uniform float shoreX;
      uniform vec3 sea;
      uniform vec3 deep;
      uniform vec3 skyTop;
      uniform vec3 fogColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      uniform float fogNear;
      uniform float fogFar;

      void main() {
        float distFromShore = shoreX - vWorld.x + 0.46 * sin(vWorld.z * 0.14);
        float depth = clamp(distFromShore * 0.22, 0.0, 4.2);

        // 多频法线微涟漪扰动（用于计算真实菲涅尔天空反射与落日碎金镜面反射！）
        float nx = 0.075 * cos(vWorld.x * 1.15 + vWorld.z * 0.42 + time * 1.6)
                 + 0.045 * sin(vWorld.x * 2.3 - vWorld.z * 1.4 - time * 2.1);
        float nz = 0.075 * sin(vWorld.z * 1.25 - vWorld.x * 0.38 - time * 1.45)
                 + 0.045 * cos(vWorld.z * 2.6 + vWorld.x * 1.1 + time * 1.9);
        vec3 N = normalize(vec3(nx, 1.0, nz));
        vec3 V = normalize(cameraPosition - vWorld);

        vec3 col = mix(sea, deep, smoothstep(0.25, 3.3, depth - vSwell * 0.22));
        // 海岸翡翠玻璃浅滩色带
        col = mix(vec3(0.56, 0.96, 0.89), col, smoothstep(0.0, 1.45, depth));

        // 菲涅尔天空与晚霞环境镜面反射
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.6);
        vec3 reflSky = mix(fogColor, skyTop, 0.38);
        col = mix(col, reflSky, clamp(fresnel * 0.58, 0.0, 0.62));

        // 海面落日/月光碎金高光大道 (Sun Specular Glint Path，可触发 HDR Bloom 柔光)
        vec3 L = normalize(sunDir);
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), 96.0) * 1.45 + pow(max(0.0, dot(N, H)), 24.0) * 0.22;
        col += sunColor * spec * smoothstep(0.15, 1.4, distFromShore);

        // 双层向金色沙滩涌动拍打的洁白蕾丝海岸浪花泡沫
        float surge1 = distFromShore - 0.36 - 0.24 * sin(time * 1.95 + vWorld.z * 0.44);
        float surge2 = distFromShore - 1.38 - 0.28 * sin(time * 1.95 + vWorld.z * 0.44 - 1.25);
        float lace = 0.85 + 0.15 * sin(vWorld.z * 4.2 + time * 2.5);
        float foam = (1.0 - smoothstep(0.035, 0.19, abs(surge1))) * lace
                   + 0.65 * (1.0 - smoothstep(0.05, 0.24, abs(surge2)));

        // 近岸焦散水纹闪光
        float rip = abs(fract(vWorld.z * 0.36 + 0.14 * sin(vWorld.x * 0.7 + time * 1.2) + time * 0.08) - 0.5);
        float glint = (1.0 - smoothstep(0.011, 0.045, rip))
                    * smoothstep(0.88, 1.36, sin(vWorld.x * 1.1 + vWorld.z * 0.35 + time * 0.9) + 0.6 * sin(vWorld.z * 1.7 - time * 1.1));

        col = mix(col, vec3(1.02, 1.01, 0.99), clamp(foam * 0.9 + glint * 0.35, 0.0, 1.0));

        // 潮水漫上金色沙滩边缘的湿润反光过渡
        float camDist = length(vWorld - cameraPosition);
        col = mix(col, fogColor, smoothstep(fogNear, fogFar, camDist));
        float alpha = smoothstep(-0.28, 0.26, distFromShore) * 0.95;
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });

  // 72x96 细分网格支撑近岸柔顺三维涌浪起伏
  const mesh = new T.Mesh(new T.PlaneGeometry(width, length, 72, 96), seaMat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(shoreX - width * 0.46, y, -length * 0.35);
  scene.add(mesh);
  return { mesh, seaMat };
}

// 根据进度 (0 ~ 1) 平滑更新天空、太阳轨迹、大海反射、雾气、窗户灯火与三点真猫照明
export function applyDayCycle(progress, { skyMat, seaMat, fog, sunLight, hemiLight, outSunWorld }) {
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
  const elev = a.sunElev + (b.sunElev - a.sunElev) * u;

  // 太阳/明月在左前方海湾天际缓缓滑行
  const sunAzimuth = -0.46 - progress * 0.24;
  const sunDir = new T.Vector3(Math.sin(sunAzimuth), elev, -Math.cos(sunAzimuth)).normalize();
  if (outSunWorld) {
    outSunWorld.copy(sunDir).multiplyScalar(180);
  }

  if (skyMat) {
    skyMat.uniforms.top.value.copy(cTop);
    skyMat.uniforms.low.value.copy(cLow);
    skyMat.uniforms.sunColor.value.copy(cSun);
    skyMat.uniforms.sunDir.value.copy(sunDir);
    skyMat.uniforms.night.value = night;
  }
  if (seaMat) {
    seaMat.uniforms.sea.value.copy(cSea);
    seaMat.uniforms.deep.value.copy(cDeep);
    if (seaMat.uniforms.skyTop) seaMat.uniforms.skyTop.value.copy(cTop);
    if (seaMat.uniforms.sunColor) seaMat.uniforms.sunColor.value.copy(cSun);
    if (seaMat.uniforms.sunDir) seaMat.uniforms.sunDir.value.copy(sunDir);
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

  // 黄昏入夜自动点亮小镇全部玻璃木窗与海港串灯（亮度超过 Bloom 阈值自然泛出温暖灯火光晕！）
  sharedWindowGlass.emissiveIntensity = 0.08 + night * 1.45;
  sharedLampGlow.emissiveIntensity = 0.45 + night * 1.55;
  return night;
}

// ============ 3. 单 DrawCall 随海风起伏摇曳的 InstancedMesh 立体青草海 ============
export function createChunkGrassPatch(parent, maxPerChunk = 220) {
  const bladeGeo = cachedGeo('grass_blade', () => {
    const g = new T.ConeGeometry(0.055, 0.42, 4, 1);
    g.translate(0, 0.21, 0);
    return g;
  });

  if (!matCache.has('wind_grass_mat')) {
    const windTime = { value: 0 };
    const mat = new T.MeshStandardMaterial({
      color: 0x7ec845,
      roughness: 0.78,
      flatShading: true,
    });
    mat.userData.windTime = windTime;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTime;
      shader.vertexShader =
        'uniform float uWindTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 iPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            float bend = smoothstep(0.02, 0.42, position.y);
            float gust = sin(uWindTime * 2.4 + iPos.x * 0.7 + iPos.z * 0.55) * 0.11
                       + cos(uWindTime * 1.6 - iPos.z * 0.9) * 0.05;
            transformed.x += gust * bend;
            transformed.z += gust * 0.5 * bend;
          #endif
          `
        );
    };
    matCache.set('wind_grass_mat', mat);
  }

  const mat = matCache.get('wind_grass_mat');
  const inst = new T.InstancedMesh(bladeGeo, mat, maxPerChunk);
  inst.castShadow = false;
  inst.receiveShadow = true;

  const dummy = new T.Object3D();
  const cA = new T.Color(0x74c244);
  const cB = new T.Color(0xa6db58);
  const col = new T.Color();
  let seed = 7919;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

  for (let i = 0; i < maxPerChunk; i++) {
    const gx = 4.65 + rnd() * 13.5;
    const gz = -rnd() * 15.8;
    const hillStep = Math.min(3, Math.max(0, Math.floor((gx - 4.3) / 4.2)));
    const gy = 0.04 + hillStep * 0.22;
    dummy.position.set(gx, gy, gz);
    dummy.rotation.set((rnd() - 0.5) * 0.2, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.2);
    const s = 0.72 + rnd() * 0.78;
    dummy.scale.set(s, s * (0.85 + rnd() * 0.55), s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    col.copy(cA).lerp(cB, rnd());
    inst.setColorAt(i, col);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
  return inst;
}

export function updateWindGrassTime(time) {
  const mat = matCache.get('wind_grass_mat');
  if (mat && mat.userData.windTime) {
    mat.userData.windTime.value = time;
  }
}

// ============ 4. 海湾上空展翅盘旋的洁白海鸥群 ============
export function createSeagullFlock(parent, count = 6, center = { x: -15, y: 9.5, z: -42 }, radius = 14) {
  const flock = [];
  const whiteMat = flatMat(0xffffff);
  const tipMat = flatMat(PALETTE.ink);
  const beakMat = flatMat(PALETTE.honey);

  for (let i = 0; i < count; i++) {
    const bird = grp(parent);
    const torso = addBall(bird, whiteMat, 0, 0, 0, 0.12, 0.11, 0.34, 0, false);
    torso.castShadow = false;
    addCyl(bird, beakMat, 0, 0.02, 0.36, 0.01, 0.04, 0.14, 5, false).rotation.x = Math.PI / 2;

    const wings = [-1, 1].map((s) => {
      const pivot = grp(bird, s * 0.08, 0.03, 0.02);
      addBox(pivot, whiteMat, s * 0.28, 0, 0, 0.56, 0.035, 0.18, false);
      addBox(pivot, tipMat, s * 0.62, 0.01, -0.03, 0.18, 0.03, 0.13, false);
      return { pivot, side: s };
    });

    flock.push({
      bird,
      wings,
      angle: (i / count) * Math.PI * 2,
      speed: 0.26 + (i % 3) * 0.07,
      radius: radius * (0.68 + (i % 4) * 0.14),
      baseY: center.y + (i % 3) * 1.8,
      cx: center.x,
      cz: center.z - (i % 2) * 16,
      flapOffset: i * 1.35,
    });
  }

  return {
    flock,
    update(time, dt) {
      for (const g of flock) {
        g.angle += g.speed * dt;
        const x = g.cx + Math.cos(g.angle) * g.radius;
        const z = g.cz + Math.sin(g.angle) * g.radius * 0.72;
        const y = g.baseY + Math.sin(time * 1.4 + g.flapOffset) * 0.55;
        g.bird.position.set(x, y, z);
        g.bird.rotation.y = -g.angle + Math.PI;
        g.bird.rotation.z = 0.18;
        const flap = Math.sin(time * 7.2 + g.flapOffset) * 0.48;
        for (const w of g.wings) {
          w.pivot.rotation.z = w.side * flap;
        }
      }
    },
  };
}

// ============ 5. 海风阳光微尘 / 夜晚萤火流光粒子场 ============
export function createSunlitMotes(parent, count = 75, span = { x: 22, y: 8, z: 48 }) {
  const geo = new T.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * span.x;
    pos[i * 3 + 1] = 0.4 + Math.random() * span.y;
    pos[i * 3 + 2] = 4 - Math.random() * span.z;
    seeds[i] = Math.random() * Math.PI * 2;
  }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new T.BufferAttribute(seeds, 1));

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uScale: { value: 1 },
    },
    vertexShader: `
      precision highp float;
      attribute float aSeed;
      uniform float uTime;
      uniform float uScale;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.8 + aSeed) * 0.85;
        p.y += cos(uTime * 1.1 + aSeed * 1.7) * 0.45;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vAlpha = (0.35 + 0.45 * sin(uTime * 2.4 + aSeed * 3.1)) * smoothstep(-48.0, -6.0, mv.z);
        gl_PointSize = clamp((16.0 * uScale) / max(1.0, -mv.z), 2.0, 9.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uNight;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float soft = smoothstep(0.5, 0.08, d);
        vec3 col = mix(vec3(1.0, 0.92, 0.65), vec3(0.75, 1.0, 0.62), uNight);
        gl_FragColor = vec4(col, soft * vAlpha * mix(0.55, 0.95, uNight));
      }
    `,
  });

  const pts = new T.Points(geo, mat);
  pts.frustumCulled = false;
  parent.add(pts);
  return {
    points: pts,
    update(time, nightLevel = 0, dpr = 1) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uNight.value = nightLevel;
      mat.uniforms.uScale.value = dpr;
    },
  };
}

// ============ 6. 海岛精雕地标建筑与自然植被构建器 ============

export function buildIslandCottage(parent, { w = 4.6, h = 3.1, d = 4.2, roofColor = PALETTE.red, wallColor = PALETTE.wallWarm } = {}) {
  const g = grp(parent);
  addBox(g, wallColor, 0, h / 2, 0, w, h, d);

  for (let i = 0; i < 7; i++) {
    addBox(g, wallColor, 0, h + i * 0.18, 0, w * (1 - i / 7.2), 0.2, d - 0.06);
  }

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

  addBox(g, PALETTE.wood, w * 0.26, h + 1.15, -d * 0.22, 0.52, 1.05, 0.52);
  addBox(g, PALETTE.cream, w * 0.26, h + 1.7, -d * 0.22, 0.62, 0.12, 0.62);

  addBox(g, PALETTE.wood, -w / 2 - 0.03, 0.78, 0, 0.1, 1.56, 0.88);
  addBall(g, PALETTE.honey, -w / 2 - 0.1, 0.76, 0.26, 0.065, 0.065, 0.065, 0, false);

  [-1, 1].forEach((sz) => {
    const wz = sz * d * 0.3;
    addBox(g, PALETTE.blue, -w / 2 - 0.03, 1.72, wz, 0.08, 0.96, 0.84);
    addBox(g, sharedWindowGlass, -w / 2 - 0.06, 1.72, wz, 0.08, 0.76, 0.66, false);
    addBox(g, PALETTE.sky, -w / 2 - 0.1, 1.72, wz, 0.04, 0.78, 0.06, false);
    // 窗台暖红小花箱
    addBox(g, PALETTE.wood, -w / 2 - 0.12, 1.18, wz, 0.18, 0.14, 0.76, false);
    addBall(g, 0xff7b54, -w / 2 - 0.14, 1.3, wz - 0.16, 0.11, 0.09, 0.11, 0, false);
    addBall(g, PALETTE.honey, -w / 2 - 0.14, 1.3, wz + 0.16, 0.11, 0.09, 0.11, 0, false);
  });

  return g;
}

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
    color: 0xfff2ba,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    fog: false,
    side: T.DoubleSide,
  });
  [-1, 1].forEach((s) => {
    const cone = new T.Mesh(new T.CylinderGeometry(4.6, 0.72, 44, 14, 1, true), beamMat);
    cone.position.set(0, -1, s * 22);
    cone.rotation.x = (s * Math.PI) / 2 + s * 0.04;
    beamPivot.add(cone);
  });

  g.userData.beamPivot = beamPivot;
  g.userData.beamMat = beamMat;
  return g;
}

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

export function buildGoldenFish() {
  const g = new T.Group();
  const goldGlow = cachedGeo('gold_fish_mat_marker', () => null);
  void goldGlow;
  if (!matCache.has('fish_gold')) {
    matCache.set(
      'fish_gold',
      new T.MeshStandardMaterial({
        color: 0xffcf4d,
        emissive: 0xff9b1c,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        flatShading: true,
      })
    );
  }
  addBall(g, matCache.get('fish_gold'), 0, 0, 0, 0.15, 0.24, 0.38, 1, false);
  const tail = addCyl(g, 0xf08c2e, 0, 0, -0.44, 0.24, 0.03, 0.28, 4, false);
  tail.rotation.x = -Math.PI / 2;
  addBall(g, PALETTE.ink, 0.11, 0.06, 0.2, 0.04, 0.04, 0.04, 0, false);
  addBall(g, PALETTE.ink, -0.11, 0.06, 0.2, 0.04, 0.04, 0.04, 0, false);
  return g;
}

export function buildMoonlightCan(accentColor = PALETTE.blue) {
  const g = new T.Group();
  if (!matCache.has('moon_can_glow')) {
    matCache.set(
      'moon_can_glow',
      new T.MeshStandardMaterial({
        color: 0xfff5c4,
        emissive: 0xffd24c,
        emissiveIntensity: 0.95,
        roughness: 0.32,
      })
    );
  }
  const body = new T.Mesh(
    cachedGeo('can_body', () => new T.CylinderGeometry(0.42, 0.42, 0.36, 16)),
    matCache.get('moon_can_glow')
  );
  g.add(body);
  [-0.2, 0.2].forEach((ry) => {
    addCyl(g, 0xd8e0e5, 0, ry, 0, 0.45, 0.45, 0.06, 16, false);
  });
  addBall(g, accentColor, 0, 0, 0.39, 0.22, 0.11, 0.07, 1, false);
  return g;
}

// 双倍鱼干：两条小金鱼头尾相绕，外圈一道金环，远远就能和单条鱼干分开
export function buildDoubleFish() {
  const g = new T.Group();
  [-1, 1].forEach((s) => {
    const f = buildGoldenFish();
    f.position.set(0, s * 0.26, 0);
    f.rotation.y = s > 0 ? 0 : Math.PI;
    g.add(f);
  });
  if (!matCache.has('double_ring')) {
    matCache.set(
      'double_ring',
      new T.MeshStandardMaterial({ color: 0xffd35a, emissive: 0xffa81f, emissiveIntensity: 0.8, roughness: 0.3 })
    );
  }
  g.add(new T.Mesh(cachedGeo('double_ring', () => new T.TorusGeometry(0.66, 0.055, 10, 32)), matCache.get('double_ring')));
  return g;
}

// ============ 7. 新增丰富交互机关与高价值收集物 3D 资产 ============

// 紫金绯红大锦鲤（价值 +5 鱼干 & +25 分）
export function buildKoiFish() {
  const g = new T.Group();
  if (!matCache.has('koi_ruby')) {
    matCache.set(
      'koi_ruby',
      new T.MeshStandardMaterial({
        color: 0xff5e42,
        emissive: 0xd9381e,
        emissiveIntensity: 0.42,
        roughness: 0.3,
        flatShading: true,
      })
    );
  }
  addBall(g, matCache.get('koi_ruby'), 0, 0, 0, 0.24, 0.36, 0.58, 1, false);
  // 锦鲤背部白金花斑与皇冠金鳍
  addBall(g, PALETTE.sky, 0, 0.14, 0.06, 0.16, 0.18, 0.32, 1, false);
  addBall(g, PALETTE.honey, 0, 0.32, -0.04, 0.05, 0.14, 0.24, 0, false);
  // 飘逸分叉大尾鳍
  [-0.1, 0.1].forEach((tx) => {
    const tail = addCyl(g, PALETTE.honey, tx, 0.02, -0.66, 0.28, 0.03, 0.38, 4, false);
    tail.rotation.x = -Math.PI / 2;
    tail.rotation.z = tx * 1.8;
  });
  addBall(g, PALETTE.ink, 0.16, 0.08, 0.32, 0.055, 0.055, 0.055, 0, false);
  addBall(g, PALETTE.ink, -0.16, 0.08, 0.32, 0.055, 0.055, 0.055, 0, false);
  return g;
}

// 红白条纹海滩太阳伞超级弹跳床（跑酷踩中直冲 6.2m 云端吃彩虹鱼阵！）
export function buildBeachUmbrellaPad() {
  const g = new T.Group();
  addCyl(g, PALETTE.wood, 0, 0.42, 0, 0.09, 0.12, 0.84, 8, false);
  const canopy = grp(g, 0, 0.86, 0);
  // 八瓣红白交替海滩太阳伞面
  for (let i = 0; i < 8; i++) {
    const seg = new T.Mesh(
      cachedGeo(`umb_seg_${i % 2}`, () =>
        new T.ConeGeometry(1.08, 0.44, 3, 1, false, 0, (Math.PI * 2) / 8 + 0.04)
      ),
      flatMat(i % 2 === 0 ? PALETTE.red : PALETTE.sky)
    );
    seg.rotation.y = (i * Math.PI * 2) / 8;
    seg.castShadow = true;
    canopy.add(seg);
  }
  // 顶部黄色弹力球纽扣与外圈发光弹簧光环
  addBall(canopy, PALETTE.honey, 0, 0.24, 0, 0.14, 0.12, 0.14, 0, false);
  if (!matCache.has('bounce_ring_glow')) {
    matCache.set(
      'bounce_ring_glow',
      new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.75, side: T.DoubleSide })
    );
  }
  const ring = new T.Mesh(
    cachedGeo('bounce_torus', () => new T.TorusGeometry(1.12, 0.04, 8, 28)),
    matCache.get('bounce_ring_glow')
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.14;
  canopy.add(ring);
  g.userData.canopy = canopy;
  return g;
}

// 海港发光青蓝加速跳板（跑酷踩中顺风腾跃 +15 分）
export function buildSpeedBoostPad() {
  const g = new T.Group();
  if (!matCache.has('boost_pad_glow')) {
    matCache.set(
      'boost_pad_glow',
      new T.MeshStandardMaterial({
        color: 0x4ee2ff,
        emissive: 0x00a8e8,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      })
    );
  }
  const ramp = grp(g, 0, 0.14, 0);
  ramp.rotation.x = 0.18;
  addBox(ramp, PALETTE.ink, 0, 0, 0, 1.56, 0.1, 2.2, false);
  [-0.55, 0.15].forEach((cz) => {
    const chevL = new T.Mesh(cachedGeo('box', () => new T.BoxGeometry(1, 1, 1)), matCache.get('boost_pad_glow'));
    chevL.scale.set(0.55, 0.04, 0.16);
    chevL.position.set(-0.22, 0.06, cz);
    chevL.rotation.y = 0.55;
    const chevR = new T.Mesh(cachedGeo('box', () => new T.BoxGeometry(1, 1, 1)), matCache.get('boost_pad_glow'));
    chevR.scale.set(0.55, 0.04, 0.16);
    chevR.position.set(0.22, 0.06, cz);
    chevR.rotation.y = -0.55;
    ramp.add(chevL, chevR);
  });
  return g;
}

// 叼着紫金大锦鲤低空掠过跑道的调皮海鸥
export function buildKoiSeagull() {
  const bird = new T.Group();
  addBall(bird, 0xffffff, 0, 0, 0, 0.18, 0.16, 0.46, 0, false);
  addCyl(bird, PALETTE.honey, 0, 0.02, 0.5, 0.02, 0.06, 0.2, 5, false).rotation.x = Math.PI / 2;
  const wings = [-1, 1].map((s) => {
    const pivot = grp(bird, s * 0.12, 0.04, 0.02);
    addBox(pivot, 0xffffff, s * 0.38, 0, 0, 0.74, 0.045, 0.24, false);
    addBox(pivot, PALETTE.ink, s * 0.82, 0.01, -0.03, 0.22, 0.038, 0.16, false);
    return { pivot, side: s };
  });
  const koi = buildKoiFish();
  koi.scale.setScalar(0.75);
  koi.position.set(0, -0.26, 0.42);
  koi.rotation.y = Math.PI / 2;
  bird.add(koi);
  bird.userData.wings = wings;
  bird.userData.koi = koi;
  return bird;
}

// 晴空飞跃专属：金色旋转海风加速风环（钻圈叠升 x2 / x3 / x4 得分倍率！）
export function buildGoldenWindRing() {
  const g = new T.Group();
  if (!matCache.has('wind_ring_gold')) {
    matCache.set(
      'wind_ring_gold',
      new T.MeshStandardMaterial({
        color: 0xffd54f,
        emissive: 0xff9f1c,
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.45,
      })
    );
  }
  if (!matCache.has('wind_ring_inner')) {
    matCache.set(
      'wind_ring_inner',
      new T.MeshBasicMaterial({
        color: 0x9ef6ff,
        transparent: true,
        opacity: 0.35,
        side: T.DoubleSide,
      })
    );
  }
  const ring = new T.Mesh(
    cachedGeo('wind_torus', () => new T.TorusGeometry(1.18, 0.085, 12, 36)),
    matCache.get('wind_ring_gold')
  );
  ring.rotation.y = Math.PI / 2;
  g.add(ring);

  const inner = new T.Mesh(
    cachedGeo('wind_inner_torus', () => new T.TorusGeometry(1.04, 0.03, 8, 32)),
    matCache.get('wind_ring_inner')
  );
  inner.rotation.y = Math.PI / 2;
  g.add(inner);

  // 环周 4 枚旋转白色风帆小羽翼
  const spinner = grp(g);
  spinner.rotation.y = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const fin = addBox(spinner, PALETTE.sky, Math.cos(a) * 1.28, Math.sin(a) * 1.28, 0, 0.28, 0.12, 0.06, false);
    fin.rotation.z = a + 0.45;
  }
  g.userData.spinner = spinner;
  return g;
}

// 晴空飞跃专属：海面升腾的七彩半透明泡泡上升洋流柱
export function buildBubbleUpdraft() {
  const g = new T.Group();
  if (!matCache.has('sea_bubble_mat')) {
    matCache.set(
      'sea_bubble_mat',
      new T.MeshStandardMaterial({
        color: 0xbaf6ff,
        emissive: 0x4cc9f0,
        emissiveIntensity: 0.45,
        roughness: 0.08,
        transparent: true,
        opacity: 0.58,
      })
    );
  }
  const bubbles = [];
  for (let i = 0; i < 9; i++) {
    const r = 0.14 + (i % 3) * 0.07;
    const b = new T.Mesh(cachedGeo('ico_1', () => new T.IcosahedronGeometry(1, 1)), matCache.get('sea_bubble_mat'));
    const bx = Math.sin(i * 2.1) * 0.36;
    const by = (i / 9) * 5.2;
    const bz = Math.cos(i * 1.7) * 0.24;
    b.position.set(bx, by, bz);
    b.scale.setScalar(r);
    g.add(b);
    bubbles.push({ mesh: b, baseX: bx, yOffset: i / 9, speed: 0.42 + (i % 3) * 0.08, baseR: r });
  }
  g.userData.bubbles = bubbles;
  return g;
}

// 晴空飞跃专属：粉金海星磁力泡泡道具
export function buildStarfishMagnet() {
  const g = new T.Group();
  if (!matCache.has('starfish_coral')) {
    matCache.set(
      'starfish_coral',
      new T.MeshStandardMaterial({
        color: 0xff758f,
        emissive: 0xd9385a,
        emissiveIntensity: 0.45,
        roughness: 0.35,
      })
    );
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new T.Mesh(
      cachedGeo('star_arm', () => new T.ConeGeometry(0.14, 0.44, 6)),
      matCache.get('starfish_coral')
    );
    arm.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0);
    arm.rotation.z = a - Math.PI / 2;
    g.add(arm);
  }
  addBall(g, PALETTE.honey, 0, 0, 0.06, 0.12, 0.12, 0.08, 0, false);
  const bubble = new T.Mesh(
    cachedGeo('ico_1', () => new T.IcosahedronGeometry(1, 1)),
    matCache.get('sea_bubble_mat') || flatMat(0xbaf6ff)
  );
  bubble.scale.setScalar(0.52);
  g.add(bubble);
  return g;
}

// ============ 8. 海滨跑酷专属：宏伟立体「海岬礁石山洞隧道」与洞内石柱拱门 ============

export const sharedTunnelLampGlow = new T.MeshStandardMaterial({
  color: 0xffefc2,
  emissive: 0xffa62b,
  emissiveIntensity: 1.65,
  roughness: 0.25,
});

export const sharedCrystalGlow = new T.MeshStandardMaterial({
  color: 0x9ef6ff,
  emissive: 0x2ec4b6,
  emissiveIntensity: 1.15,
  roughness: 0.2,
});

export function buildCoastalTunnel(length = 44) {
  const g = new T.Group();
  const halfL = length / 2;
  const clearW = 4.48; // 隧道内侧左右净半宽（覆盖三条铁轨 ±4.2m）
  const ceilH = 5.95;  // 隧道内拱顶净高（足够在 2.22m 运动列车车顶上自由起跳不碰头！）

  // 1. 左右封闭式厚重礁石山壁 + 顶部山脊岩层与翠绿山顶草甸
  [-1, 1].forEach((s) => {
    addBox(g, 0x5c6f73, s * (clearW + 1.8), ceilH * 0.52, 0, 3.6, ceilH + 0.6, length, false);
    // 外侧自然隆起的多面体海岬礁石山坡
    for (let k = 0; k < 5; k++) {
      const rz = -halfL + (k + 0.5) * (length / 5);
      addBall(
        g,
        k % 2 ? PALETTE.rock : PALETTE.rockLight,
        s * (clearW + 3.6 + (k % 2) * 0.8),
        2.4 + (k % 3) * 0.7,
        rz,
        2.8,
        3.1 + (k % 2) * 0.8,
        4.8,
        0,
        false
      );
    }
  });

  // 幽深岩洞内侧天花板与上方翠绿草坡山脊顶盖
  addBox(g, 0x48585c, 0, ceilH + 0.75, 0, (clearW + 3.6) * 2, 1.5, length, false);
  addBox(g, PALETTE.grassA, 0, ceilH + 1.65, 0, (clearW + 3.1) * 2, 0.45, length - 1.2, false);
  addBox(g, PALETTE.grassB, 0, ceilH + 1.95, 0, (clearW + 1.6) * 2, 0.32, length - 3.6, false);

  // 山洞顶部点缀童话松树与暖秋圆树，远远望去是一座真实的绿林海岬山岭！
  [
    [-5.2, halfL - 5.5, 0, 1.15],
    [5.4, halfL - 7.5, 2, 1.2],
    [-4.8, -halfL + 6.5, 1, 1.1],
    [5.1, -halfL + 5.5, 0, 1.25],
  ].forEach(([tx, tz, tKind, tScale]) => {
    const tr = buildIslandTree(g, tKind, tScale);
    tr.position.set(tx, ceilH + 2.05, tz);
  });

  // 2. 进洞口 (+halfL) 与出洞口 (-halfL) 精致红砖暖石圆拱门楼
  [halfL, -halfL].forEach((pz, idx) => {
    const dir = idx === 0 ? 1 : -1;
    [-1, 1].forEach((s) => {
      // 洞口两侧红砖海港门柱垛
      addBox(g, PALETTE.tile, s * (clearW + 0.55), 3.25, pz, 1.35, 6.5, 1.5, true);
      addBox(g, PALETTE.cream, s * (clearW + 0.55), 6.55, pz, 1.52, 0.28, 1.66, false);
      // 洞口迎宾暖光壁灯
      addBox(g, PALETTE.ink, s * (clearW - 0.12), 4.15, pz + dir * 0.65, 0.22, 0.12, 0.45, false);
      addBall(g, sharedTunnelLampGlow, s * (clearW - 0.18), 3.92, pz + dir * 0.82, 0.24, 0.28, 0.24, 1, false);
    });
    // 门楼拱顶阶梯横楣与海港蓝底金边铭牌
    addBox(g, PALETTE.tile, 0, ceilH + 0.45, pz, (clearW + 1.2) * 2, 1.1, 1.56, true);
    addBox(g, PALETTE.cream, 0, ceilH - 0.12, pz, clearW * 2 + 0.4, 0.22, 1.62, false);
    // 两侧斜拱角托
    [-1, 1].forEach((s) => {
      const haunch = addBox(g, PALETTE.wood, s * (clearW - 0.45), ceilH - 0.55, pz, 1.15, 0.9, 1.42, false);
      haunch.rotation.z = s * 0.52;
    });
    addBox(g, PALETTE.blue, 0, ceilH + 0.52, pz + dir * 0.8, 3.6, 0.72, 0.12, false);
    addBox(g, PALETTE.honey, 0, ceilH + 0.52, pz + dir * 0.86, 3.2, 0.42, 0.06, false);
  });

  // 3. 山洞内部原木加固拱肋、发光航海矿道壁灯与海蓝萤石簇
  const ribStep = 7.2;
  for (let rz = -halfL + 5.5; rz <= halfL - 5.5; rz += ribStep) {
    [-1, 1].forEach((s) => {
      addBox(g, PALETTE.wood, s * (clearW - 0.14), ceilH * 0.5, rz, 0.32, ceilH, 0.42, false);
      const brace = addBox(g, PALETTE.wood, s * (clearW - 0.62), ceilH - 0.52, rz, 1.2, 0.28, 0.38, false);
      brace.rotation.z = s * 0.48;
      // 洞壁发光暖琥珀风灯
      addBall(g, sharedTunnelLampGlow, s * (clearW - 0.38), 3.45, rz, 0.22, 0.26, 0.22, 1, false);
    });
    addBox(g, PALETTE.wood, 0, ceilH - 0.12, rz, clearW * 2, 0.28, 0.42, false);
    // 洞顶微光海蓝萤石小钟乳石
    const cx = ((Math.round(rz * 10) % 3) - 1) * 1.8;
    addCyl(g, sharedCrystalGlow, cx, ceilH - 0.42, rz + 2.2, 0.18, 0.02, 0.65, 5, false);
  }

  return g;
}

// 山洞内部车道间复古石砌分道挡柱（引导玩家变道或跳上迎面驶出山洞的列车）
export function buildTunnelStonePillar() {
  const g = new T.Group();
  addBox(g, PALETTE.rockLight, 0, 0.25, 0, 1.68, 0.5, 1.25);
  addBox(g, 0x627579, 0, 2.2, 0, 1.44, 3.5, 1.05);
  addBox(g, PALETTE.tile, 0, 1.45, 0.54, 1.32, 0.36, 0.06, false);
  addBox(g, PALETTE.honey, 0, 1.45, 0.56, 0.96, 0.16, 0.06, false);
  addBall(g, sharedTunnelLampGlow, 0, 2.55, 0.56, 0.16, 0.18, 0.12, 0, false);
  return g;
}
