// 飞天大胖胖 · 海岛晴空滑翔篇
// 真猫胖胖佩戴轻巧黄铜竹蜻蜓飞跃波浪大海、灯塔群岛与海港航标柱

import * as T from './vendor/three.module.min.js';
import { sound } from './audio.js?v=11';
import {
  PALETTE,
  addBall,
  addBox,
  addCyl,
  applyDayCycle,
  buildBubbleUpdraft,
  buildGoldenFish,
  buildGoldenWindRing,
  buildGrandLighthouse,
  buildIslandCottage,
  buildIslandTree,
  buildIslandWindmill,
  buildKoiFish,
  buildMailBoat,
  buildMoonlightCan,
  buildPalmTree,
  buildStarfishMagnet,
  createAtmosphericSky,
  createSeagullFlock,
  createSunlitMotes,
  grp,
} from './islandArt.js?v=12';

const FLOOR_Y = -4.2;
const CEIL_Y = 5.2;
const CAT_X = -2.1;
const PIPE_R = 0.88;
const CAT_HIT_R = 0.64;

export class Flappy3DWorld {
  constructor(actor) {
    this.actor = actor;
    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(0xcbf1ef, 36, 135);

    this.camera = new T.PerspectiveCamera(44, 1, 0.15, 250);
    this.sunWorldPos = new T.Vector3(-55, 72, -135);
    this.nightLevel = 0;
    this.forceNight = false;

    this._setupLights();
    this.sky = createAtmosphericSky(this.scene, 210);
    this._buildBayPanorama();
    this.seagulls = createSeagullFlock(this.scene, 5, { x: 2, y: 3.6, z: -16 }, 9.5);
    this.motes = createSunlitMotes(this.scene, 55, { x: 22, y: 8.5, z: 18 });

    this.pipeGroup = new T.Group();
    this.itemGroup = new T.Group();
    this.fxGroup = new T.Group();
    this.scene.add(this.pipeGroup, this.itemGroup, this.fxGroup);

    this.gaze = { x: 0, y: 0 };
    this.reset();
  }

  _setupLights() {
    this.hemiLight = new T.HemisphereLight(0xfffbf6, 0xdbcabd, 2.06);
    this.scene.add(this.hemiLight);

    this.sunLight = new T.DirectionalLight(0xfff5dc, 1.52);
    this.sunLight.position.set(10, 20, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sunLight.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12 });
    this.scene.add(this.sunLight);

    this.rimLight = new T.DirectionalLight(0xfff3da, 1.5);
    this.rimLight.position.set(-8, 5, -10);
    this.scene.add(this.rimLight);
  }

  // 构建横版海岛群岛海湾全景：波光粼粼水纹大海 Shader + 木栈长桥 + 远方群岛（灯塔岛、风车岛、木屋椰林岛）
  _buildBayPanorama() {
    this.bgGroup = grp(this.scene);

    // 1. 底部横贯的三维涌浪 + 菲涅尔晚霞反射 + 落日碎金光道大海 Shader
    this.baySeaMat = new T.ShaderMaterial({
      transparent: true,
      uniforms: {
        time: { value: 0 },
        sea: { value: new T.Color(0x16b3c0) },
        deep: { value: new T.Color(0x0a629e) },
        skyTop: { value: new T.Color(0x2f95d8) },
        fogColor: { value: new T.Color(0xc8f2f0) },
        sunColor: { value: new T.Color(0xfff6e0) },
        sunDir: { value: new T.Vector3(-0.38, 0.42, -0.82).normalize() },
      },
      vertexShader: `
        precision highp float;
        uniform float time;
        varying vec3 vW;
        varying float vSwell;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float amp = smoothstep(-0.5, -9.0, wp.z) * 0.22;
          float sw = sin(wp.x * 0.36 + wp.z * 0.25 + time * 1.35) * 0.6
                   + cos(wp.z * 0.44 - wp.x * 0.22 - time * 1.15) * 0.4;
          wp.y += sw * amp;
          vW = wp.xyz;
          vSwell = sw;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vW;
        varying float vSwell;
        uniform float time;
        uniform vec3 sea, deep, skyTop, fogColor, sunColor, sunDir;
        void main() {
          float nx = 0.07 * cos(vW.x * 1.15 + vW.z * 0.45 + time * 1.55)
                   + 0.04 * sin(vW.x * 2.2 - vW.z * 1.3 - time * 2.0);
          float nz = 0.07 * sin(vW.z * 1.2 - vW.x * 0.4 - time * 1.4)
                   + 0.04 * cos(vW.z * 2.5 + vW.x * 1.1 + time * 1.85);
          vec3 N = normalize(vec3(nx, 1.0, nz));
          vec3 V = normalize(cameraPosition - vW);

          vec3 col = mix(sea, deep, smoothstep(-2.0, -26.0, vW.z + vSwell));
          col = mix(vec3(0.56, 0.96, 0.89), col, smoothstep(-1.2, -7.5, vW.z));

          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.5);
          col = mix(col, mix(fogColor, skyTop, 0.36), clamp(fresnel * 0.56, 0.0, 0.6));

          vec3 H = normalize(normalize(sunDir) + V);
          float spec = pow(max(0.0, dot(N, H)), 88.0) * 1.38 + pow(max(0.0, dot(N, H)), 22.0) * 0.2;
          col += sunColor * spec * smoothstep(-1.5, -6.5, vW.z);

          float rip = abs(fract(vW.x * 0.32 + 0.12 * sin(vW.z * 0.7 + time) + time * 0.06) - 0.5);
          float glint = (1.0 - smoothstep(0.011, 0.046, rip)) * smoothstep(0.86, 1.35, sin(vW.x * 1.2 + time) + 0.6 * cos(vW.z * 1.5 - time));
          float nearFoam = 1.0 - smoothstep(0.06, 0.3, abs(vW.z + 1.65 + 0.24 * sin(vW.x * 0.58 + time * 1.85)));
          col = mix(col, vec3(1.02, 1.01, 0.99), clamp(glint * 0.38 + nearFoam * 0.68, 0.0, 1.0));

          float d = length(vW - cameraPosition);
          col = mix(col, fogColor, smoothstep(38.0, 130.0, d));
          gl_FragColor = vec4(col, 0.95);
          #include <colorspace_fragment>
        }
      `,
    });
    const seaPlane = new T.Mesh(new T.PlaneGeometry(165, 115, 72, 56), this.baySeaMat);
    seaPlane.rotation.x = -Math.PI / 2;
    seaPlane.position.set(0, FLOOR_Y - 0.18, -32);
    this.bgGroup.add(seaPlane);

    // 2. 近景连续滚动的海港木栈长桥 (胖胖主菜单待机时趴坐在这座阳光木栈桥上！)
    this.boardwalkPlanks = [];
    for (let i = 0; i < 32; i++) {
      const p = grp(this.bgGroup, -24 + i * 1.6, FLOOR_Y, 0);
      addBox(p, i % 2 ? PALETTE.plankA : PALETTE.plankB, 0, -0.08, 0, 1.48, 0.16, 2.2);
      if (i % 3 === 0) {
        addCyl(p, PALETTE.wood, 0, -0.75, 0.95, 0.11, 0.13, 1.5, 7, false);
        addCyl(p, PALETTE.wood, 0, -0.75, -0.95, 0.11, 0.13, 1.5, 7, false);
      }
      this.boardwalkPlanks.push(p);
    }

    // 3. 远景循环漂移的三座《胖胖群岛》微缩岛屿（灯塔岛、风车岛、木屋椰林岛）与小邮船！
    this.islands = [];
    const configs = ['lighthouse', 'windmill', 'cottage', 'palm'];
    for (let i = 0; i < 4; i++) {
      const isl = grp(this.bgGroup, -22 + i * 15.5, FLOOR_Y - 0.25, -13 - (i % 2) * 4);
      addBall(isl, PALETTE.sand, 0, 0.15, 0, 5.4, 0.95, 4.2, 1, false);
      addBall(isl, PALETTE.grassA, 0, 0.65, 0, 4.1, 0.9, 3.2, 1, false);

      const kind = configs[i];
      if (kind === 'lighthouse') {
        const lh = buildGrandLighthouse(isl);
        lh.scale.setScalar(0.55);
        lh.position.set(0.5, 1.1, 0);
        isl.userData.lighthouse = lh;
      } else if (kind === 'windmill') {
        const wm = buildIslandWindmill(isl);
        wm.scale.setScalar(0.68);
        wm.position.set(0, 1.1, 0);
        isl.userData.windmill = wm;
      } else if (kind === 'cottage') {
        const house = buildIslandCottage(isl, { w: 2.8, h: 2.0, d: 2.5 });
        house.rotation.y = Math.PI / 2 + 0.3;
        house.position.set(-0.4, 1.1, 0);
        const palm = buildPalmTree(isl, 0.95);
        palm.position.set(2.1, 0.9, 0.6);
      } else {
        buildPalmTree(isl, 1.1).position.set(-1.3, 1.0, 0.3);
        buildIslandTree(isl, 2, 1.05).position.set(1.2, 1.05, -0.2);
      }

      this.islands.push(isl);
    }

    this.boat = buildMailBoat(this.bgGroup);
    this.boat.position.set(5.5, FLOOR_Y - 0.2, -7.5);
    this.boat.rotation.y = -0.35;

    this.clouds = [];
    for (let i = 0; i < 7; i++) {
      const cg = grp(this.bgGroup, -20 + i * 7.5, 3.2 + (i % 3) * 1.4, -9 - (i % 2) * 4);
      for (let j = 0; j < 4; j++) {
        addBall(cg, 0xffffff, (j - 1.5) * 0.95, (j % 2) * 0.22, 0, 1.05 - Math.abs(j - 1.5) * 0.2, 0.68, 0.8, 1, false);
      }
      this.clouds.push(cg);
    }
  }

  setGaze(nx, ny) {
    this.gaze.x = Math.max(-1, Math.min(1, nx));
    this.gaze.y = Math.max(-1, Math.min(1, ny));
  }

  _applySkyLighting() {
    this.nightLevel = applyDayCycle(this.forceNight ? 1 : Math.min(1, this.score / 56), {
      skyMat: this.sky.skyMat,
      seaMat: this.baySeaMat,
      fog: this.scene.fog,
      sunLight: this.sunLight,
      hemiLight: this.hemiLight,
      outSunWorld: this.sunWorldPos,
    });
    return this.nightLevel;
  }

  setNightMode(on) {
    this.forceNight = Boolean(on);
    this._applySkyLighting();
  }

  attachActor() {
    this.actor.attachTo(this.scene);
  }

  applyQuality(tierCfg) {
    const wantShadow = Boolean(tierCfg.shadows);
    this.sunLight.castShadow = wantShadow;
    const sz = Math.min(2048, tierCfg.shadowSize || 1024);
    if (wantShadow && this.sunLight.shadow.mapSize.x !== sz) {
      this.sunLight.shadow.mapSize.set(sz, sz);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  reset() {
    this.state = 'ready';
    this.score = 0;
    this.snacksTotal = 0;
    this.perfectStreak = 0;
    this.elapsed = 0;

    this.catY = FLOOR_Y + 0.02;
    this.catVy = 0;
    this.pitchAngle = 0;
    this.flapPulse = 0;

    this.shieldCharge = 0;
    this.shieldChargeTarget = 5;
    this.hasShield = false;
    this.invincibleTimer = 0;
    this.boostPipesLeft = 0;
    this.ringMultiplier = 1;
    this.ringStreak = 0;
    this.ringBoostTimer = 0;
    this.magnetTimer = 0;
    this.inUpdraft = false;
    this.revived = false;

    this.pipeIndex = 0;
    while (this.pipeGroup.children.length) this.pipeGroup.remove(this.pipeGroup.children[0]);
    while (this.itemGroup.children.length) this.itemGroup.remove(this.itemGroup.children[0]);
    while (this.fxGroup.children.length) this.fxGroup.remove(this.fxGroup.children[0]);

    this.pipes = [];
    this.windRings = [];
    this.updrafts = [];
    this.items = [];
    this.puffs = [];

    this._applySkyLighting();

    // 主菜单近景肖像机位：真猫胖胖趴坐在阳光海湾木栈桥上，身后是碧海邮船与灯塔岛！
    this.attachActor();
    this.actor.pivot.visible = true;
    this.actor.pivot.position.set(0.35, FLOOR_Y, 0);
    this.actor.pivot.rotation.set(0, -0.25, 0);
    this.actor.poseOffset.rotation.set(0, 0, 0);
    this.actor.syncGroundShadow(true, 0);

    this._positionTitleCamera();
  }

  _positionTitleCamera() {
    const isNarrow = this.camera.aspect < 0.8;
    if (isNarrow) {
      this.camera.position.set(0.1, FLOOR_Y + 1.38, 3.85);
      this.camera.lookAt(0.18, FLOOR_Y + 0.72, 0);
    } else {
      this.camera.position.set(-0.52, FLOOR_Y + 1.35, 3.3);
      this.camera.lookAt(-0.12, FLOOR_Y + 0.82, 0);
    }
  }

  _positionPlayCamera() {
    const aspect = this.camera.aspect;
    const zDist = aspect < 0.75 ? 20.4 : aspect < 1.1 ? 16.8 : 14.2;
    const xAim = aspect < 0.75 ? -0.35 : 0;
    return { x: xAim, y: 0.45, z: zDist };
  }

  flap() {
    if (this.state === 'crashed' || this.state === 'paused') return;
    if (this.state === 'ready') {
      this.state = 'playing';
      this.catY = 0.2;
      this.actor.triggerMeow(0.7);
      sound.playRealMeow(0.62, 1.06);
      this._spawnPipePair(9.8);
      this._spawnPipePair(16.2);
    }

    if (this.boostPipesLeft > 0) return;

    this.catVy = 8.2;
    this.flapPulse = 1.0;
    sound.playFlap();
    this._spawnPuffs(CAT_X - 0.5, this.catY + 0.2, 0, 4, 0xffffff);
  }

  // 新增微操：收腹速降俯冲（S / ↓ / 触屏下滑），精准切入低位金色风环或低处航标口！
  dive() {
    if (this.state !== 'playing' || this.boostPipesLeft > 0) return;
    this.catVy = Math.min(this.catVy, -7.4);
    sound.playSlide();
    this._spawnPuffs(CAT_X, this.catY + 0.35, 0, 4, 0xbaf6ff);
  }

  // 红白灯塔航标立柱管道 + 原木栈台圆盖帽
  _spawnPipePair(xPos) {
    this.pipeIndex++;
    const gapH = Math.max(3.3, 4.25 - this.score * 0.015);
    const minY = FLOOR_Y + 1.55 + gapH / 2;
    const maxY = CEIL_Y - 1.55 - gapH / 2;

    let gapY = minY + Math.random() * (maxY - minY);
    if (this.pipes.length > 0) {
      const prev = this.pipes[this.pipes.length - 1].baseGapY;
      gapY = Math.max(minY, Math.min(maxY, Math.max(prev - 3.0, Math.min(prev + 3.0, gapY))));
    }

    const isMoving = this.score >= 12 && this.pipeIndex % 3 === 0;
    const isGolden = this.pipeIndex > 4 && this.pipeIndex % 9 === 0;

    const pair = grp(this.pipeGroup, xPos, gapY, 0);
    const stripeColor = isMoving ? PALETTE.blue : PALETTE.tile;
    const capColor = isGolden ? PALETTE.honey : PALETTE.plankA;

    [-1, 1].forEach((dir) => {
      const edgeY = dir * (gapH / 2);
      // 6 节红白/蓝白灯塔条纹航标柱
      for (let s = 0; s < 6; s++) {
        const segCol = s % 2 === 0 ? PALETTE.sky : stripeColor;
        addCyl(pair, segCol, 0, edgeY + dir * (0.42 + (s + 0.5) * 1.8), 0, PIPE_R, PIPE_R, 1.82, 16);
      }
      // 柱口木栈道圆台盖帽与深海蓝铁箍边
      addCyl(pair, capColor, 0, edgeY + dir * 0.22, 0, PIPE_R + 0.22, PIPE_R + 0.22, 0.42, 18);
      addCyl(pair, PALETTE.ink, 0, edgeY + dir * 0.44, 0, PIPE_R + 0.16, PIPE_R + 0.16, 0.08, 18, false);
    });

    this.pipes.push({
      mesh: pair,
      baseGapY: gapY,
      gapY,
      gapH,
      isMoving,
      moveAmp: isMoving ? 0.85 : 0,
      movePhase: Math.random() * Math.PI * 2,
      isGolden,
      passed: false,
    });

    // 管道之间投放：月光冲刺罐头 / 海星磁力泡泡 / 金色海风加速环（钻圈叠 x2~x4 倍率！）/ 海面七彩泡泡上升洋流 / 紫金大锦鲤
    const midX = xPos + 3.2;
    const clampY = (y) => Math.max(minY - 0.35, Math.min(maxY + 0.35, y));

    if (this.pipeIndex % 14 === 7 && this.boostPipesLeft <= 0) {
      const can = buildMoonlightCan(PALETTE.red);
      can.position.set(midX, gapY, 0);
      this.itemGroup.add(can);
      this.items.push({ mesh: can, baseY: gapY, kind: 'boost', collected: false });
    } else if (this.pipeIndex % 11 === 5) {
      const star = buildStarfishMagnet();
      const sy = clampY(gapY + (Math.random() - 0.5) * 1.4);
      star.position.set(midX, sy, 0);
      this.itemGroup.add(star);
      this.items.push({ mesh: star, baseY: sy, kind: 'magnet', collected: false });
    } else if (this.pipeIndex % 2 === 1) {
      // 金色旋转海风加速环：第 1 对航标柱后即刻亮相，钻过升倍率 + 送鱼干！
      const ry = clampY(gapY + (Math.random() - 0.5) * 1.5);
      const ring = buildGoldenWindRing();
      ring.position.set(midX, ry, 0);
      this.itemGroup.add(ring);
      this.windRings.push({ mesh: ring, baseY: ry, passed: false, missed: false });

      if (this.pipeIndex % 4 === 3) {
        const koi = buildKoiFish();
        koi.rotation.y = Math.PI / 2;
        koi.position.set(midX, ry, 0);
        this.itemGroup.add(koi);
        this.items.push({ mesh: koi, baseY: ry, kind: 'koi', collected: false });
      } else {
        const fish = buildGoldenFish();
        fish.scale.setScalar(1.25);
        fish.position.set(midX, ry, 0);
        this.itemGroup.add(fish);
        this.items.push({ mesh: fish, baseY: ry, kind: 'fish', collected: false });
      }
    } else {
      const fish = buildGoldenFish();
      fish.scale.setScalar(1.25);
      const fy = clampY(gapY + (Math.random() - 0.5) * 1.5);
      fish.position.set(midX, fy, 0);
      this.itemGroup.add(fish);
      this.items.push({ mesh: fish, baseY: fy, kind: 'fish', collected: false });
    }

    // 第 2 对航标柱起每隔 3 柱从碧海表面升起一束七彩海泡泡上升洋流柱！
    if (this.pipeIndex >= 2 && this.pipeIndex % 3 === 2) {
      const col = buildBubbleUpdraft();
      col.position.set(midX, FLOOR_Y + 0.1, 0);
      this.itemGroup.add(col);
      this.updrafts.push({ mesh: col, rewarded: false });
    }
  }

  _spawnPuffs(x, y, z, count = 6, color = 0xfff4dc) {
    for (let i = 0; i < count; i++) {
      const m = addBall(this.fxGroup, color, x, y, z, 0.18, 0.18, 0.18, 0, false);
      const a = (i / count) * Math.PI * 2 + Math.random();
      this.puffs.push({
        mesh: m,
        vx: Math.cos(a) * 2.2,
        vy: Math.sin(a) * 2.2,
        vz: (Math.random() - 0.5) * 1.5,
        life: 0.45,
      });
    }
  }

  update(dt, callbacks = {}) {
    this.elapsed += dt;
    this.baySeaMat.uniforms.time.value = this.elapsed;
    if (this.seagulls) this.seagulls.update(this.elapsed, dt);
    if (this.motes) this.motes.update(this.elapsed, this.nightLevel);
    this._updatePuffs(dt);

    // 远景群岛风车与灯塔光束转动、邮船轻摇
    for (const isl of this.islands) {
      if (isl.userData.windmill?.userData.rotor) {
        isl.userData.windmill.userData.rotor.rotation.z -= dt * 1.4;
      }
      if (isl.userData.lighthouse?.userData.beamPivot) {
        isl.userData.lighthouse.userData.beamPivot.rotation.y = this.elapsed * 0.5;
      }
    }
    this.boat.position.y = FLOOR_Y - 0.2 + Math.sin(this.elapsed * 1.6) * 0.06;
    this.boat.rotation.z = Math.sin(this.elapsed * 1.2) * 0.04;

    if (this.state === 'ready') {
      this.actor.updatePose(
        dt,
        {
          sit: 1,
          lounge: 0.85,
          nap: 0,
          look: this.gaze.x * 0.55 + Math.sin(this.elapsed * 0.9) * 0.08,
          tilt: this.gaze.y * 0.18 + 0.04,
        },
        { surfboard: false, copter: true, copterSpeed: 18, shield: false, nightLevel: this.nightLevel }
      );
      return;
    }

    if (this.state === 'crashed') {
      if (this.catY > FLOOR_Y + 0.04) {
        this.catVy -= 24 * dt;
        this.catY = Math.max(FLOOR_Y, this.catY + this.catVy * dt);
        this.actor.pivot.position.y = this.catY;
      }
      this.actor.syncGroundShadow(this.catY <= FLOOR_Y + 0.15, 0);
      this.actor.updatePose(
        dt,
        { sit: 1, lounge: 0.3, look: -0.3, tilt: 0.16 },
        { surfboard: false, copter: true, copterSpeed: 3, shield: false, nightLevel: this.nightLevel }
      );
      return;
    }

    if (this.state !== 'playing') return;

    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.ringBoostTimer > 0) this.ringBoostTimer = Math.max(0, this.ringBoostTimer - dt);
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);

    // 相机从开屏肖像机位丝滑拉远到横版海湾飞行全景机位（120fps 帧率无关指数插值）！
    const playCam = this._positionPlayCamera();
    const camEase = 1 - Math.exp(-5.8 * dt);
    this.camera.position.x += (playCam.x - this.camera.position.x) * camEase;
    this.camera.position.y += (playCam.y - this.camera.position.y) * camEase;
    this.camera.position.z += (playCam.z - this.camera.position.z) * camEase;
    this.camera.lookAt(playCam.x, 0.25, 0);

    // 飞行速度同样从容起步、随分数温和递进（钻过金色风环获得轻快顺风滑翔提速）
    const baseSpd = Math.min(6.3, 3.9 + this.score * 0.03);
    const speed = this.boostPipesLeft > 0 ? baseSpd * 2.25 : this.ringBoostTimer > 0 ? baseSpd * 1.24 : baseSpd;
    const dx = speed * dt;

    this._scrollPanorama(dx);
    this._applySkyLighting();

    // 更新海面七彩泡泡上升洋流柱与柔和浮力托举
    this.inUpdraft = false;
    for (let i = this.updrafts.length - 1; i >= 0; i--) {
      const ud = this.updrafts[i];
      ud.mesh.position.x -= dx;
      for (const b of ud.mesh.userData.bubbles || []) {
        const cycle = (b.yOffset + this.elapsed * b.speed) % 1;
        b.mesh.position.y = cycle * 5.6;
        b.mesh.position.x = b.baseX + Math.sin(this.elapsed * 3 + cycle * 6) * 0.16;
        b.mesh.scale.setScalar(b.baseR * (0.7 + Math.sin(cycle * Math.PI) * 0.55));
      }
      if (Math.abs(ud.mesh.position.x - CAT_X) < 1.05 && this.catY < FLOOR_Y + 6.0) {
        this.inUpdraft = true;
        if (!ud.rewarded) {
          ud.rewarded = true;
          this.score += 3;
          sound.playSnack(2);
          if (callbacks.onEvent) callbacks.onEvent('flap_bubble', 1);
          if (callbacks.onScorePop) callbacks.onScorePop();
          if (callbacks.onBanner) callbacks.onBanner('🫧 海泡泡上升暖洋流托举 · +3分！');
        }
      }
      if (ud.mesh.position.x < -14) {
        this.itemGroup.remove(ud.mesh);
        this.updrafts.splice(i, 1);
      }
    }

    // 1. 真猫胖胖空中竹蜻蜓滑翔姿态
    if (this.boostPipesLeft > 0) {
      const nextP = this.pipes.find((p) => !p.passed && p.mesh.position.x > CAT_X - 0.8);
      const aimY = nextP ? nextP.gapY : 0.4;
      this.catY += (aimY - this.catY) * (1 - Math.exp(-12 * dt));
      this.catVy = 0;
      this.pitchAngle = 0;
    } else {
      if (this.inUpdraft) {
        // 洋流浮力柔和托举防下坠
        this.catVy = Math.min(5.4, this.catVy + 32.0 * dt);
      } else {
        this.catVy = Math.max(-11.2, this.catVy - 21.0 * dt);
      }
      this.catY += this.catVy * dt;
      if (this.catY > CEIL_Y - 0.6) {
        this.catY = CEIL_Y - 0.6;
        if (this.catVy > 0) this.catVy = 0;
      }
      const targetPitch = this.catVy > -1.2 ? 0.22 : Math.max(-0.55, (this.catVy / 12) * 0.55);
      this.pitchAngle += (targetPitch - this.pitchAngle) * (1 - Math.exp(-11 * dt));
    }

    this.flapPulse = Math.max(0, this.flapPulse - dt * 3.2);

    this.actor.pivot.position.x += (CAT_X - this.actor.pivot.position.x) * (1 - Math.exp(-7.5 * dt));
    this.actor.pivot.position.y = this.catY - 0.52;
    // 朝右飞行 (+X -> rotation.y = Math.PI / 2)，并微偏镜头 16° 让真猫精致侧脸与眼神清晰可见！
    this.actor.pivot.rotation.y += (Math.PI * 0.41 - this.actor.pivot.rotation.y) * (1 - Math.exp(-8.5 * dt));
    this.actor.poseOffset.rotation.x = -this.pitchAngle;
    this.actor.pivot.visible =
      this.invincibleTimer <= 0 || Math.floor(this.elapsed * 18) % 2 === 0;
    this.actor.syncGroundShadow(false, 0);

    // nap 降至 0.05 舒展滑翔，彻底消除真猫侧面胸腹网格折叠折痕！
    this.actor.updatePose(
      dt,
      {
        sit: 0,
        lounge: 0,
        nap: 0.05,
        step: this.elapsed * 8,
        pace: 0.36 + this.flapPulse * 0.45,
        reach: this.flapPulse * 0.45,
        look: -0.18,
        tilt: -0.1,
      },
      {
        surfboard: false,
        copter: true,
        copterSpeed: this.ringBoostTimer > 0 ? 52 : 36,
        shield: this.hasShield,
        fever: this.ringBoostTimer > 0,
        nightLevel: this.nightLevel,
      }
    );

    // 1.5 金色海风加速风环钻圈判定与连穿倍率叠升 (x1 -> x2 -> x3 -> x4)
    for (let i = this.windRings.length - 1; i >= 0; i--) {
      const wr = this.windRings[i];
      wr.mesh.position.x -= dx;
      if (wr.mesh.userData.spinner) {
        wr.mesh.userData.spinner.rotation.z += dt * 2.6;
      }

      if (!wr.passed && !wr.missed && Math.abs(wr.mesh.position.x - CAT_X) < 0.88) {
        if (Math.abs(this.catY - wr.mesh.position.y) < 1.28) {
          wr.passed = true;
          this.ringStreak++;
          this.ringMultiplier = Math.min(4, 1 + this.ringStreak);
          this.ringBoostTimer = 0.85;
          this.snacksTotal += 2;
          this.score += 2 * this.ringMultiplier;
          sound.playWindRing(this.ringMultiplier);
          this._spawnPuffs(wr.mesh.position.x, wr.mesh.position.y, 0, 12, 0xffe066);
          wr.mesh.scale.setScalar(1.35);
          if (callbacks.onFishGain) callbacks.onFishGain(2);
          if (callbacks.onEvent) {
            callbacks.onEvent('flap_ring', 1);
            callbacks.onEvent('any_fish', 2);
          }
          if (callbacks.onScorePop) callbacks.onScorePop();
          if (callbacks.onBanner) {
            callbacks.onBanner(`💫 钻过金色海风环 · 得分倍率升至 x${this.ringMultiplier} (+2鱼干)！`);
          }
        }
      }

      if (wr.passed) {
        wr.mesh.scale.multiplyScalar(Math.pow(0.05, dt * 1.8));
      } else if (!wr.missed && wr.mesh.position.x < CAT_X - 1.2) {
        wr.missed = true;
        if (this.ringMultiplier > 1) {
          this.ringStreak = 0;
          this.ringMultiplier = 1;
        }
      }

      if (wr.mesh.position.x < -14 || wr.mesh.scale.x < 0.12) {
        this.itemGroup.remove(wr.mesh);
        this.windRings.splice(i, 1);
      }
    }

    // 2. 航标柱推进与穿越计分
    const spacing = 6.4;
    const lastPipe = this.pipes[this.pipes.length - 1];
    if (!lastPipe || lastPipe.mesh.position.x < 14 - spacing) {
      this._spawnPipePair(lastPipe ? lastPipe.mesh.position.x + spacing : 12);
    }

    for (let i = this.pipes.length - 1; i >= 0; i--) {
      const p = this.pipes[i];
      p.mesh.position.x -= dx;
      if (p.isMoving) {
        p.gapY = p.baseGapY + Math.sin(this.elapsed * 2.0 + p.movePhase) * p.moveAmp;
        p.mesh.position.y = p.gapY;
      }

      if (!p.passed && p.mesh.position.x < CAT_X) {
        p.passed = true;
        const isPerfect = this.boostPipesLeft <= 0 && Math.abs(this.catY - p.gapY) < 0.58;
        let pts = (p.isGolden ? 2 : 1) * this.ringMultiplier;
        if (isPerfect) {
          this.perfectStreak++;
          pts += this.ringMultiplier;
          sound.playScore(true, this.perfectStreak);
          this._spawnPuffs(CAT_X, this.catY, 0, 10, 0xffe484);
          if (callbacks.onEvent) callbacks.onEvent('flap_perfect', 1);
          if (callbacks.onBanner) {
            const mTag = this.ringMultiplier > 1 ? ` (${this.ringMultiplier}x风环加成)` : '';
            callbacks.onBanner(
              this.perfectStreak >= 2
                ? `🎯 完美中心穿越 x${this.perfectStreak} · +${pts}${mTag}`
                : `🎯 完美中心穿越 · +${pts}${mTag}`
            );
          }
        } else {
          this.perfectStreak = 0;
          sound.playScore(false, 1);
        }
        this.score += pts;
        if (callbacks.onScorePop) callbacks.onScorePop();

        if (this.boostPipesLeft > 0) {
          this.boostPipesLeft--;
          if (this.boostPipesLeft === 0) {
            this.invincibleTimer = 1.3;
            this.catVy = 3.2;
          }
        }
      }

      if (p.mesh.position.x < -14) {
        this.pipeGroup.remove(p.mesh);
        this.pipes.splice(i, 1);
      }
    }

    // 3. 小鱼干、紫金大锦鲤、海星磁铁与月光罐头收集
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.mesh.position.x -= dx;
      if (this.magnetTimer > 0 && (it.kind === 'fish' || it.kind === 'koi') && Math.abs(it.mesh.position.x - CAT_X) < 6.8) {
        const pull = 1 - Math.exp(-12 * dt);
        it.mesh.position.x += (CAT_X - it.mesh.position.x) * pull;
        it.baseY += (this.catY - it.baseY) * pull;
      }
      it.mesh.position.y = it.baseY + Math.sin(this.elapsed * 4 + i) * 0.2;
      it.mesh.rotation.y += dt * 2.8;

      if (!it.collected && Math.hypot(it.mesh.position.x - CAT_X, it.mesh.position.y - this.catY) < 1.22) {
        it.collected = true;
        if (it.kind === 'boost') {
          this.boostPipesLeft = 3;
          sound.playPowerUp(true);
          this._spawnPuffs(it.mesh.position.x, it.mesh.position.y, 0, 12, 0xffb635);
          if (callbacks.onBanner) callbacks.onBanner('🚀 月光冲刺罐头 · 自动飞跃 3 座航标！');
        } else if (it.kind === 'magnet') {
          this.magnetTimer = 8.5;
          sound.playPowerUp(true);
          this._spawnPuffs(it.mesh.position.x, it.mesh.position.y, 0, 12, 0xff758f);
          if (callbacks.onBanner) callbacks.onBanner('⭐ 海星磁力泡泡 · 8 秒大范围自动吸鱼！');
        } else if (it.kind === 'koi') {
          this.snacksTotal += 5;
          this.score += 12 * this.ringMultiplier;
          sound.playPowerUp(false);
          this._spawnPuffs(it.mesh.position.x, it.mesh.position.y, 0, 10, 0xff7b54);
          this._chargeShieldFromFish(3, callbacks);
          if (callbacks.onFishGain) callbacks.onFishGain(5);
          if (callbacks.onEvent) {
            callbacks.onEvent('any_fish', 5);
            callbacks.onEvent('any_koi', 1);
          }
          if (callbacks.onScorePop) callbacks.onScorePop();
          if (callbacks.onBanner) callbacks.onBanner('🎏 捕获晴空紫金大锦鲤 · +5鱼干！');
        } else {
          this.snacksTotal++;
          this.score += 2 * this.ringMultiplier;
          sound.playSnack(1);
          this._spawnPuffs(it.mesh.position.x, it.mesh.position.y, 0, 6, 0xffe484);
          this._chargeShieldFromFish(1, callbacks);
          if (callbacks.onFishGain) callbacks.onFishGain(1);
          if (callbacks.onEvent) callbacks.onEvent('any_fish', 1);
          if (callbacks.onScorePop) callbacks.onScorePop();
        }
      }

      if (it.collected || it.mesh.position.x < -14) {
        this.itemGroup.remove(it.mesh);
        this.items.splice(i, 1);
      }
    }

    // 4. 宽容碰撞判定
    if (this.boostPipesLeft <= 0) {
      if (this.catY - CAT_HIT_R <= FLOOR_Y) {
        if (this.hasShield) {
          this._rescue(0.2, callbacks);
          return;
        }
        this._crash(callbacks);
        return;
      }

      if (this.invincibleTimer <= 0) {
        for (const p of this.pipes) {
          if (Math.abs(p.mesh.position.x - CAT_X) < PIPE_R + CAT_HIT_R * 0.85) {
            const topE = p.gapY + p.gapH / 2;
            const botE = p.gapY - p.gapH / 2;
            if (this.catY + CAT_HIT_R * 0.82 > topE || this.catY - CAT_HIT_R * 0.82 < botE) {
              if (this.hasShield) {
                this._rescue(p.gapY, callbacks);
                return;
              }
              this._crash(callbacks);
              return;
            }
          }
        }
      }
    }
  }

  _chargeShieldFromFish(amount, callbacks) {
    if (this.hasShield) return;
    this.shieldCharge = Math.min(this.shieldChargeTarget, this.shieldCharge + amount);
    if (this.shieldCharge >= this.shieldChargeTarget) {
      this.hasShield = true;
      this.shieldCharge = this.shieldChargeTarget;
      sound.playPowerUp(false);
      if (callbacks.onBanner) callbacks.onBanner('🌙 月光金环护盾已开启 · 可抵挡 1 次擦撞！');
    }
  }

  _rescue(safeY, callbacks) {
    this.hasShield = false;
    this.shieldCharge = 0;
    this.invincibleTimer = 1.45;
    this.catVy = 6.5;
    this.catY += (safeY - this.catY) * 0.45;
    sound.playShieldSave();
    this._spawnPuffs(CAT_X, this.catY, 0, 14, 0xffe484);
    if (callbacks.onBanner) callbacks.onBanner('月光护盾替胖胖挡下擦撞！');
  }

  // 花鱼干接着飞：每趟一次。回到最近那座航标的开口高度，闪烁无敌
  revive() {
    if (this.state !== 'crashed' || this.revived) return false;
    this.revived = true;
    const next = this.pipes.find((p) => p.mesh.position.x > CAT_X - PIPE_R - 1);
    this.state = 'playing';
    this.catY = next ? next.gapY : 0.4;
    this.catVy = 8.2;
    this.pitchAngle = 0;
    this.invincibleTimer = 2.4;
    this.actor.triggerMeow(0.8);
    sound.playPowerUp(true);
    this._spawnPuffs(CAT_X, this.catY, 0, 14, 0xffe484);
    return true;
  }

  _crash(callbacks) {
    this.state = 'crashed';
    this.actor.pivot.visible = true;
    this.actor.triggerMeow(0.9);
    this.catVy = 3.5;
    sound.playCrash();
    this._spawnPuffs(CAT_X, this.catY, 0, 12, 0xfff5dc);
    if (callbacks.onCrash) callbacks.onCrash();
  }

  _scrollPanorama(dx) {
    for (const p of this.boardwalkPlanks) {
      p.position.x -= dx;
      if (p.position.x < -25.6) p.position.x += 32 * 1.6;
    }
    for (const isl of this.islands) {
      isl.position.x -= dx * 0.24;
      if (isl.position.x < -31) isl.position.x += 4 * 15.5;
    }
    for (const c of this.clouds) {
      c.position.x -= dx * 0.14;
      if (c.position.x < -24) c.position.x += 7 * 7.5;
    }
  }

  _updatePuffs(dt) {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fxGroup.remove(p.mesh);
        this.puffs.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.05, p.life * 0.45));
    }
  }

  onResize(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    if (this.state === 'ready') {
      this._positionTitleCamera();
    }
  }
}
