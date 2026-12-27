// 胖胖大跑酷 · 精品海滨灯塔小镇版
// 真猫胖胖四足步态蒙皮 + 慢速起步随分数平滑渐进提速 + 波浪泡沫大海与灯塔风车绘本海岸

import * as T from './vendor/three.module.min.js';
import { sound } from './audio.js?v=11';
import {
  PALETTE,
  addBall,
  addBox,
  addCyl,
  applyDayCycle,
  buildBeachUmbrellaPad,
  buildCoastalTunnel,
  buildDoubleFish,
  buildGoldenFish,
  buildGrandLighthouse,
  buildIslandCottage,
  buildIslandTree,
  buildIslandWindmill,
  buildKoiFish,
  buildKoiSeagull,
  buildMailBoat,
  buildMoonlightCan,
  buildPalmTree,
  buildSpeedBoostPad,
  buildTunnelStonePillar,
  createAtmosphericSky,
  createChunkGrassPatch,
  createCoastalSea,
  createSeagullFlock,
  createSunlitMotes,
  grp,
  sharedLampGlow,
  sharedTunnelLampGlow,
  sharedWindowGlass,
  updateWindGrassTime,
} from './islandArt.js?v=12';

const LANES = [-2.35, 0, 2.35];
// 经典《地铁跑酷》高挑列车高度 (2.86m)：平地普通一跳（最高 1.91m）绝对蹦不上列车车顶！
// 顺着头车木栈斜坡或顺风高跳板/太阳伞冲上车顶后，即可在连续 3~4 辆迎面飞驰的运动列车车顶上奔跑、横跨与连跳！
const TRAM_H = 2.86;
const TRAM_ROOF_SNAP_Y = 2.36; // 2.36m：平地跳最高 1.91m 绝不可上；但从 2.86m 车顶横滑跨轨到旁道迎面车顶时丝滑接住！
const TRAM_LEN = 11.4;
const RAMP_LEN = 5.2;
const TUNNEL_LEN = 44;
const CHUNK_COUNT = 15;
const CHUNK_LEN = 16;

// 对标《地铁跑酷》原版的细腻缓升无上限速度曲线：
// 起步 11.2 m/s，1分钟约 17 m/s，3分钟约 24 m/s，6分钟约 27.5 m/s，随后对数级持续平缓微升（无上限但绝不鬼畜十倍速！）
const START_SPEED = 11.2;
const CORE_ACCEL_GAIN = 11.5;
const CORE_SCORE_SCALE = 2600;
const LOG_ENDLESS_GAIN = 3.2;
const LOG_SCORE_SCALE = 3500;

const TUNNEL_FOG = new T.Color(0x2a2420);
const DOUBLE_FISH_SECONDS = 10;

const FLAT_JUMP_VY = 11.4;      // 平地跳跃初速 -> 峰值 1.911m（轻松跨过 1.04m 矮箱，但平地绝对跳不上 2.86m 列车）
const FLAT_GRAVITY = 34.0;

// 全局共享列车轮轴与探照光锥几何体/材质（彻底消除重复 new Geometry/Material 导致的后期卡顿与显存泄漏！）
const SHARED_WHEEL_GEO = new T.CylinderGeometry(0.19, 0.19, 1.94, 10);
const SHARED_WHEEL_MAT = new T.MeshStandardMaterial({ color: 0x566672, roughness: 0.35, metalness: 0.65 });
const SHARED_BEAM_GEO = new T.CylinderGeometry(0.16, 0.98, 5.4, 12, 1, true);
const SHARED_BEAM_MAT = new T.MeshBasicMaterial({
  color: 0xfff0a6,
  transparent: true,
  opacity: 0.26,
  depthWrite: false,
  side: T.DoubleSide,
});

export class Runner3DWorld {
  constructor(actor) {
    this.actor = actor;
    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(0xcbf1ef, 52, 185);

    this.camera = new T.PerspectiveCamera(52, 1, 0.15, 340);
    this.sunWorldPos = new T.Vector3(-68, 76, -148);
    this.nightLevel = 0;
    this.forceNight = false;
    this.grassPatches = [];

    this._setupLights();
    this.sky = createAtmosphericSky(this.scene, 260);
    this.sea = createCoastalSea(this.scene, { shoreX: -5.6, y: -0.42, width: 250, length: 340 });
    this._buildCoastalWorld();
    this.seagulls = createSeagullFlock(this.scene, 7, { x: -16, y: 10.5, z: -46 }, 16);
    this.motes = createSunlitMotes(this.scene, 80, { x: 20, y: 7.5, z: 46 });

    this.tunnelGroup = new T.Group();
    this.obstacleGroup = new T.Group();
    this.itemGroup = new T.Group();
    this.fxGroup = new T.Group();
    this.scene.add(this.tunnelGroup, this.obstacleGroup, this.itemGroup, this.fxGroup);

    // 高开销山洞与烟尘粒子对象池（零运行时重复建模，彻底根除久玩掉帧卡顿）
    this._tunnelPool = [];
    this._puffPool = [];

    this.gaze = { x: 0, y: 0 };
    this.reset();
  }

  // 采用与 handoff/pangpang-3d 完全一致的三点温暖柔光配方，真实还原胖胖奶白与暖橘毛发色泽
  _setupLights() {
    this.hemiLight = new T.HemisphereLight(0xfffbf6, 0xdbcabd, 2.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new T.DirectionalLight(0xfff5dc, 1.55);
    this.sunLight.position.set(16, 26, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sunLight.shadow.camera, {
      left: -20,
      right: 20,
      top: 24,
      bottom: -24,
      near: 1,
      far: 95,
    });
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    this.rimLight = new T.DirectionalLight(0xfff3da, 1.45);
    this.rimLight.position.set(-6, 9, -14);
    this.scene.add(this.rimLight);
  }

  // 构建海滨木栈大道：左侧金色沙滩椰林、蔚蓝泡沫大海、摇晃邮船与远方海岬大灯塔；右侧微色差棋盘草坡、红瓦小屋与风帆大风车
  _buildCoastalWorld() {
    this.worldGroup = grp(this.scene);

    // 1. 跑道主基底：暖海港砂岩路基 + 左右双排原木护岸梁（加长至 270m 适配无上限高速视野）
    addBox(this.worldGroup, 0xefe3ca, 0, -0.14, -105, 8.2, 0.28, 270, false);
    addBox(this.worldGroup, PALETTE.wood, -4.22, 0.08, -105, 0.28, 0.22, 270, false);
    addBox(this.worldGroup, PALETTE.wood, 4.22, 0.08, -105, 0.28, 0.22, 270, false);

    // 三条叮叮车轨道钢轨
    const railMat = new T.MeshStandardMaterial({ color: 0x8e9da8, roughness: 0.42, metalness: 0.5 });
    LANES.forEach((lx) => {
      [-0.52, 0.52].forEach((rx) => {
        const rail = new T.Mesh(new T.BoxGeometry(0.08, 0.05, 270), railMat);
        rail.position.set(lx + rx, 0.025, -105);
        this.worldGroup.add(rail);
      });
    });

    // 左侧金色倾斜海岸沙滩带 (衔接栈道 x=-4.3 到海浪岸线 x=-6.8)
    const beach = addBox(this.worldGroup, PALETTE.sand, -5.8, -0.26, -105, 4.4, 0.36, 270, false);
    beach.rotation.z = 0.08;

    // 远方海岬红白大灯塔与礁石岛 (常驻远景视觉焦点，不随跑道闪断，仪式感极强！)
    const cape = grp(this.worldGroup, -24, -0.4, -118);
    addBall(cape, PALETTE.sand, 0, 0.4, 0, 11, 2.2, 10, 1, false);
    addBall(cape, PALETTE.grassA, 1, 1.4, -1, 7.5, 1.8, 7, 1, false);
    this.lighthouse = buildGrandLighthouse(cape);
    this.lighthouse.position.set(0, 1.8, 0);

    // 海湾里随波浪悠闲摇晃的 2 艘胖胖号红蓝小邮船
    this.boats = [
      { mesh: buildMailBoat(this.worldGroup), baseZ: -26, x: -13.5, phase: 0 },
      { mesh: buildMailBoat(this.worldGroup), baseZ: -78, x: -18.5, phase: 2.1 },
    ];
    this.boats.forEach((b) => {
      b.mesh.position.set(b.x, -0.36, b.baseZ);
      b.mesh.rotation.y = 0.42;
    });

    // 天空环绕立体蓬松云团
    this.clouds = [];
    for (let i = 0; i < 10; i++) {
      const cg = grp(this.worldGroup, -36 + (i % 5) * 19, 19 + (i % 3) * 4, -15 - i * 16);
      for (let j = 0; j < 4; j++) {
        const puff = addBall(
          cg,
          0xffffff,
          (j - 1.5) * 2.4,
          Math.sin(j * 2 + i) * 0.6,
          Math.cos(j + i) * 0.8,
          2.6 - Math.abs(j - 1.5) * 0.5,
          1.6 - Math.abs(j - 1.5) * 0.25,
          2.0,
          1,
          false
        );
        puff.castShadow = false;
      }
      this.clouds.push(cg);
    }

    // 2. 15 段无缝循环的海滨栈道枕木 + 左侧沙滩椰林护栏 + 右侧棋盘格花草山坡、红瓦木屋与风帆大风车！
    this.chunks = [];
    this.windmills = [];
    const chunkLen = CHUNK_LEN;

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunk = grp(this.worldGroup, 0, 0, 16 - i * chunkLen);

      // 栈道双色交替横木条与两侧海港原木系缆桩、海港小暖灯
      for (let sz = 0; sz < chunkLen; sz += 1.6) {
        const plankCol = (Math.round(sz * 10) + i) % 2 === 0 ? PALETTE.plankA : PALETTE.plankB;
        LANES.forEach((lx) => {
          addBox(chunk, plankCol, lx, 0.01, -sz, 1.52, 0.03, 0.34, false);
        });
      }

      // 两侧海港木护桩与暖光灯笼柱
      [-4.22, 4.22].forEach((px, sIdx) => {
        addCyl(chunk, PALETTE.wood, px, 0.45, -2, 0.14, 0.16, 0.9, 8);
        addCyl(chunk, PALETTE.cream, px, 0.92, -2, 0.15, 0.15, 0.08, 8, false);

        if (i % 2 === sIdx) {
          addCyl(chunk, PALETTE.ink, px, 1.45, -10, 0.06, 0.08, 2.9, 7);
          addBox(chunk, PALETTE.ink, px + (sIdx === 0 ? 0.25 : -0.25), 2.86, -10, 0.6, 0.08, 0.08, false);
          addBall(chunk, sharedLampGlow, px + (sIdx === 0 ? 0.48 : -0.48), 2.68, -10, 0.2, 0.24, 0.2, 1, false);
        }
      });

      // 左侧沙滩：摇曳的 7 叶椰子树与海岸鹅卵礁石
      if (i % 2 === 0) {
        const palm = buildPalmTree(chunk, 1.18 + (i % 3) * 0.12);
        palm.position.set(-5.8 - (i % 2) * 0.7, -0.18, -5.5);
        palm.rotation.y = i * 1.1;
      } else {
        addBall(chunk, PALETTE.rock, -5.7, -0.05, -7, 0.65, 0.45, 0.55, 0, false);
        addBall(chunk, PALETTE.rockLight, -6.3, -0.12, -7.6, 0.42, 0.32, 0.4, 0, false);
      }

      // 右侧小镇：微色差棋盘格草坡地形 (传承《胖胖点灯》核心草坪质感！)
      for (let gx = 0; gx < 4; gx++) {
        for (let gz = 0; gz < 4; gz++) {
          const tileCol = (gx + gz + i) % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
          const elev = gx * 0.22;
          addBox(chunk, tileCol, 6.4 + gx * 4.2, -0.1 + elev * 0.5, -2 - gz * 4, 4.22, 0.28 + elev, 4.02, false);
        }
      }

      // 草坡上点缀立体三叶小草簇与四色小野花
      for (let f = 0; f < 5; f++) {
        const fx = 5.1 + ((i * 7 + f * 3) % 5) * 0.85;
        const fz = -1.5 - f * 3.1;
        addCyl(chunk, PALETTE.leaf, fx, 0.16, fz, 0.02, 0.03, 0.28, 4, false);
        addBall(
          chunk,
          [0xff8738, PALETTE.sky, 0xf7a6c0, PALETTE.honey][(i + f) % 4],
          fx,
          0.32,
          fz,
          0.11,
          0.08,
          0.11,
          0,
          false
        );
      }

      // 右侧小镇精雕建筑：每隔一段错落布置红瓦/蓝瓦木屋、风帆大风车与松林枫树！
      if (i % 4 === 2) {
        const mill = buildIslandWindmill(chunk);
        mill.position.set(11.8, 0.25, -8);
        mill.rotation.y = -Math.PI / 2 - 0.25;
        this.windmills.push(mill);
      } else if (i % 2 === 0) {
        const roofPalette = [PALETTE.red, PALETTE.blue, 0xd87a36];
        const wallPalette = [PALETTE.wallWarm, PALETTE.wallSand, 0xfffdf6];
        const cottage = buildIslandCottage(chunk, {
          w: 4.8,
          h: 3.2 + (i % 3) * 0.35,
          d: 5.2,
          roofColor: roofPalette[(i / 2) % 3],
          wallColor: wallPalette[(i / 2) % 3],
        });
        cottage.position.set(10.6 + (i % 3) * 0.8, 0.18, -8);
      }

      // 房屋旁错落的童话松树与暖秋圆树 + 单 DrawCall 随海风起伏的立体青草海
      const treeA = buildIslandTree(chunk, i % 3, 1.15);
      treeA.position.set(6.8 + (i % 2) * 1.4, 0.1, -2.5);
      const treeB = buildIslandTree(chunk, (i + 1) % 3, 1.3);
      treeB.position.set(14.5, 0.5, -13.2);

      const grassInst = createChunkGrassPatch(chunk, 340);
      this.grassPatches.push(grassInst);

      this.chunks.push(chunk);
    }
  }

  applyQuality(tierCfg) {
    const wantShadow = Boolean(tierCfg.shadows);
    this.sunLight.castShadow = wantShadow;
    if (wantShadow && this.sunLight.shadow.mapSize.x !== tierCfg.shadowSize) {
      this.sunLight.shadow.mapSize.set(tierCfg.shadowSize, tierCfg.shadowSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    const perChunk = Math.max(0, Math.min(340, Math.round((tierCfg.grassCount || 1200) / CHUNK_COUNT)));
    for (const patch of this.grassPatches) {
      patch.count = perChunk;
      patch.visible = perChunk > 0;
    }
  }

  setGaze(nx, ny) {
    this.gaze.x = Math.max(-1, Math.min(1, nx));
    this.gaze.y = Math.max(-1, Math.min(1, ny));
  }

  _applySkyLighting() {
    const dayProg = this.forceNight ? 1 : Math.min(1, this.score / 1200);
    const nightLevel = applyDayCycle(dayProg, {
      skyMat: this.sky.skyMat,
      seaMat: this.sea.seaMat,
      fog: this.scene.fog,
      sunLight: this.sunLight,
      hemiLight: this.hemiLight,
      outSunWorld: this.sunWorldPos,
    });
    this.nightLevel = nightLevel;
    if (this.lighthouse?.userData.beamMat) {
      this.lighthouse.userData.beamMat.opacity = 0.04 + nightLevel * 0.32;
    }
    return nightLevel;
  }

  setNightMode(on) {
    this.forceNight = Boolean(on);
    this._applySkyLighting();
  }

  attachActor() {
    this.actor.attachTo(this.scene);
  }

  // 对标《地铁跑酷》的缓慢无上限速度曲线：缓慢细腻爬升，越跑越带感但绝不暴涨成十倍鬼畜速度
  getCurrentSpeed() {
    return (
      START_SPEED +
      CORE_ACCEL_GAIN * (1 - Math.exp(-this.score / CORE_SCORE_SCALE)) +
      LOG_ENDLESS_GAIN * Math.log1p(this.score / LOG_SCORE_SCALE)
    );
  }

  reset() {
    this.state = 'ready'; // 'ready' | 'playing' | 'paused' | 'crashed'
    this.score = 0;
    this.distAcc = 0;
    this.snacksTotal = 0;
    this.snackCombo = 0;
    this.snackComboTimer = 0;

    this.speed = START_SPEED;
    this.elapsed = 0;
    this.runStep = 0;
    this.waveDist = 0;
    this.waveIndex = 0;
    this.lastSafeLane = 1;
    this.nextTunnelWave = 5; // 第 5 波进入首座海岬山洞，前几波尽情体验迎面多车车顶连跑！
    this.tunnelBlend = 0;
    this.roofChainCount = 0;
    this.roofCoyoteTimer = 0;

    this.laneIdx = 1;
    this.posX = 0;
    this.posY = 0;
    this.groundY = 0;
    this.vy = 0;
    this.isJumping = false;
    this.slideTimer = 0;
    this.crouchBlend = 0;
    this.leanRoll = 0;

    this.boardCharge = 0;
    this.boardChargeTarget = 10;
    this.hasHoverboard = false;
    this.feverTimer = 0;
    this.feverDuration = 5.0;
    this.highBounceAir = false;
    this.speedPadTimer = 0;
    this.magnetTimer = 0;
    this.doubleTimer = 0;
    this.revived = false;
    this.boostTimer = 0;
    this.invincibleTimer = 0;
    this.camShake = 0;

    if (this.tunnels) {
      for (const t of this.tunnels) {
        this.tunnelGroup.remove(t.mesh);
        this._tunnelPool.push(t.mesh);
      }
    }
    if (this.puffs) {
      for (const p of this.puffs) {
        p.mesh.visible = false;
        this._puffPool.push(p.mesh);
      }
    }
    while (this.tunnelGroup.children.length) this.tunnelGroup.remove(this.tunnelGroup.children[0]);
    while (this.obstacleGroup.children.length) this.obstacleGroup.remove(this.obstacleGroup.children[0]);
    while (this.itemGroup.children.length) this.itemGroup.remove(this.itemGroup.children[0]);

    this.tunnels = [];
    this.convoys = [];
    this.obstacles = [];
    this.smashedObstacles = [];
    this.pads = [];
    this.koiGulls = [];
    this.items = [];
    this.puffs = [];

    this._applySkyLighting();

    // 主菜单近景肖像机位：真猫胖胖在海岸木栈道上趴坐面向镜头，大海灯塔与木屋环绕身后！
    this.attachActor();
    this.actor.pivot.position.set(0.35, 0, 0);
    this.actor.pivot.rotation.set(0, -0.28, 0);
    this.actor.poseOffset.rotation.set(0, 0, 0);
    this.actor.syncGroundShadow(true, 0);

    this._positionTitleCamera();
  }

  _positionTitleCamera() {
    const isNarrow = this.camera.aspect < 0.8;
    if (isNarrow) {
      this.camera.position.set(0.1, 1.35, 3.65);
      this.camera.lookAt(0.18, 0.72, 0);
    } else {
      // 桌面端胖胖位于画面中偏右侧黄金分割点，左侧留给清爽的海报大标题！
      this.camera.position.set(-0.55, 1.32, 3.15);
      this.camera.lookAt(-0.15, 0.82, 0);
    }
  }

  startRun() {
    if (this.state === 'ready') {
      this.state = 'playing';
      this.actor.triggerMeow(0.75);
      sound.playRealMeow(0.65, 1.04);

      // 起跑段节奏对标《地铁跑酷》：第 1 波轻巧矮栏热身 -> 第 2 波直接迎来 3~4 辆迎面运动列车车顶连跑大编组！
      this.lastSafeLane = 1;
      this._spawnFishLine(1, -12, 5, 0.55);
      this._spawnWave(-36);
      const nextZ = -36 - this.waveDist;
      this._spawnWave(nextZ);
      return true;
    }
    if (this.state === 'paused') {
      this.state = 'playing';
      return true;
    }
    return false;
  }

  moveLane(delta) {
    if (this.state === 'crashed' || this.state === 'paused') return;
    this.startRun();
    if (this.state !== 'playing') return;

    const next = Math.max(0, Math.min(2, this.laneIdx + delta));
    if (next !== this.laneIdx) {
      this.laneIdx = next;
      this.leanRoll = -delta * 0.24;
      sound.playLaneSwitch();
    }
  }

  // 轻柔的跳跃时间比例（速度缓升区间内保持自然轻盈滞空，峰值高度恒为 1.911m，平地绝不可跳上 2.86m 列车顶）
  _getJumpKinematicsScale() {
    return Math.max(1, 0.62 + 0.38 * (this.speed / 18));
  }

  jump() {
    if (this.state === 'crashed' || this.state === 'paused') return;
    const justStarted = this.startRun();
    if (this.state !== 'playing') return;
    if (justStarted) return;

    const onGroundNow = this.posY <= this.groundY + 0.22;
    const canRoofCoyote = !onGroundNow && this.roofCoyoteTimer > 0;
    if (onGroundNow || canRoofCoyote) {
      const k = this._getJumpKinematicsScale();
      if (canRoofCoyote) {
        // 车顶边缘土狼时间起跳：刚迈出前一辆列车尾 0.22s 内按跳，顺滑跃向下一辆迎面飞驰的运动列车车顶！
        this.posY = Math.max(this.posY, TRAM_H - 0.12);
        this.vy = FLAT_JUMP_VY * k * 1.05;
        this.roofCoyoteTimer = 0;
      } else {
        // 平地起跳峰值恒为 1.911m < 2.36m，绝对蹦不上列车顶；若已在车顶起跳则峰值 2.86+1.91=4.77m 轻松跨车连跳！
        this.vy = FLAT_JUMP_VY * k;
      }
      this.isJumping = true;
      this.slideTimer = 0;
      sound.playJump();
      this._spawnPuffs(this.posX, this.posY + 0.1, 0, 5, 0xfff5dc);
    }
  }

  slide() {
    if (this.state === 'crashed' || this.state === 'paused') return;
    const justStarted = this.startRun();
    if (this.state !== 'playing' || justStarted) return;

    if (this.posY > this.groundY + 0.22) {
      this.vy = -Math.max(25, this.speed * 0.92); // 空中急速落地随高移速自适应加快
      this.highBounceAir = false;
    }
    this.slideTimer = 0.68;
    sound.playSlide();
  }

  // 主动大招：消耗已就绪的冲浪板，开启 5 秒无敌「海浪破障巨冲」，撞飞一切路障爆分爆鱼干！
  activateFeverDash(callbacks = {}) {
    if (this.state !== 'playing') return false;
    if (!this.hasHoverboard || this.feverTimer > 0) return false;

    this.hasHoverboard = false;
    this.boardCharge = 0;
    this.feverTimer = this.feverDuration;
    this.camShake = 0.85;
    this.actor.triggerMeow(0.8);
    sound.playPowerUp(true);
    this._spawnPuffs(this.posX, this.posY + 0.6, 0, 14, 0x6be8ff);
    if (callbacks.onBanner) {
      callbacks.onBanner('🌊 海浪破障巨冲开启 · 5 秒无敌撞飞一切路障！');
    }
    return true;
  }

  // 选取与上一波主活路相邻或同道的地面安全走廊（配合单次滑动 1 格，保证永远最多只需移动 1 格即可走通）
  _pickConnectedSafeLane() {
    const candidates = [0, 1, 2].filter((l) => Math.abs(l - this.lastSafeLane) <= 1);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    this.lastSafeLane = chosen;
    return chosen;
  }

  // 《地铁跑酷》同款迎面列车自身行驶速度（随玩家速度柔和匹配 5.6 ~ 9.8 m/s，压迫感与可控性兼备）
  _calcTramMoveSpeed(isMoving) {
    if (!isMoving) return 0;
    return Math.min(9.8, 5.6 + Math.max(0, this.speed - START_SPEED) * 0.22);
  }

  // 创建同步迎面车队控制器：当编组领航头车进入前方 78m 视野时，整队 3~4 辆迎面列车同步亮轮轰鸣驶来，车距恒定不变形！
  _createConvoy(isMoving = true) {
    const speed = this._calcTramMoveSpeed(isMoving);
    const convoy = {
      isMoving,
      speed,
      active: !isMoving,
      leadTram: null,
      triggerZ: -78,
    };
    if (isMoving) this.convoys.push(convoy);
    return convoy;
  }

  // 根据本波编组最远端 minZ 设定到下一波的推进距离，预留迎面冲刺位移 + 充裕三道全空换道走廊，永不重叠也永不断刷！
  _setWaveAdvance(zStart, minZ, extraPad = 0) {
    const patternSpan = Math.max(0, zStart - minZ);
    const clearGap = 35 + Math.max(0, this.speed - START_SPEED) * 0.55 + extraPad;
    this.waveDist = patternSpan + clearGap;
  }

  // ============ 对标《地铁跑酷》原版：多辆迎面列车车顶连续奔跑大编组 + 海岬山洞 + 100% 地面连通防死路 ============
  _spawnWave(zCenter) {
    this.waveIndex++;

    // 第 1 波：轻巧开局热身波（矮木箱跨栏 + 金鱼弧线）
    if (this.waveIndex === 1) {
      this._buildCargoCrateHurdle(1, zCenter);
      this._spawnFishArc(1, zCenter, 0.55);
      if (Math.random() < 0.6) this._buildCargoCrateHurdle(0, zCenter - 1.5);
      this.lastSafeLane = 1;
      this._setWaveAdvance(zCenter, zCenter - 4, -10);
      return;
    }

    // 专属大场景波次：44m 宏伟海岬礁石山洞隧道 + 洞内双迎面列车接力穿洞！（对象池零卡顿复用）
    if (this.waveIndex >= this.nextTunnelWave) {
      this.nextTunnelWave = this.waveIndex + 6;
      const minZ = this._spawnTunnelSection(zCenter - 16);
      this._setWaveAdvance(zCenter, minZ, 6);
      return;
    }

    // 四大《地铁跑酷》经典编组高频轮换（从第 2 波起直到百万分全程持续刷出迎面运动列车车队！）
    const mod = this.waveIndex % 5;
    let minZ = zCenter - 8;

    if (mod === 2 || mod === 4) {
      // 【核心招牌 40% 占比】：3~4 辆迎面运动列车车顶连续奔跑大编组（双轨交替长龙 / 三轨阶梯巡游）！
      if (Math.random() < 0.62) {
        minZ = this._spawnAlternatingRoofConvoy(zCenter);
      } else {
        minZ = this._spawnZigZagRoofConvoy(zCenter);
      }
    } else if (mod === 0 || mod === 3) {
      // 【经典压迫 40% 占比】：错峰双迎面快车 + 顺风跳板飞跃上车顶 + 纯净地面阳光活路！
      minZ = this._spawnStaggeredOncomingExpress(zCenter);
    } else {
      // 【灵巧调剂 20% 占比】：海港站台跨栏、信号旗滑铲门、太阳伞云端弹跳与单迎面车组合
      minZ = this._spawnHarborAgileWave(zCenter);
    }

    // 月光罐头道具（吸金磁铁 / 海浪冲浪板）放在当前地面安全走廊，平地或车顶落点皆可顺手拾取
    if (this.waveIndex % 4 === 3) {
      const roll = Math.random();
      const kind = !this.hasHoverboard && this.feverTimer <= 0 && roll < 0.42 ? 'board' : roll < 0.72 ? 'magnet' : 'double';
      const can = kind === 'double' ? buildDoubleFish() : buildMoonlightCan(kind === 'board' ? PALETTE.blue : PALETTE.red);
      can.position.set(LANES[this.lastSafeLane], 0.82, minZ - 5.5);
      this.itemGroup.add(can);
      this.items.push({ mesh: can, kind, collected: false });
    }

    // 低空叼着紫金大锦鲤横穿跑道的调皮海鸥（平地跳或车顶跑均可截胡！）
    if (this.waveIndex >= 3 && this.waveIndex % 5 === 1) {
      const gull = buildKoiSeagull();
      const fromLeft = Math.random() < 0.7;
      const gy = 1.96;
      gull.position.set(fromLeft ? -6.2 : 6.2, gy, minZ - 4.0);
      gull.rotation.y = fromLeft ? Math.PI / 2 : -Math.PI / 2;
      this.itemGroup.add(gull);
      this.koiGulls.push({
        mesh: gull,
        dir: fromLeft ? 1 : -1,
        baseY: gy,
        stolen: false,
        phase: Math.random() * 6.28,
      });
    }

    this._setWaveAdvance(zCenter, minZ);
  }

  // 编组 1A：《地铁跑酷》灵魂玩法 — 双轨 3~4 辆迎面运动列车交替车顶狂奔长龙 + 单侧 100% 畅通地面走廊
  _spawnAlternatingRoofConvoy(zCenter) {
    // 选一条外侧跑道 (0 或 2) 作为全程无列车的地面安全走廊（且与 lastSafeLane 最多相差 1 格）
    let groundLane = this.lastSafeLane === 0 ? 0 : this.lastSafeLane === 2 ? 2 : Math.random() < 0.5 ? 0 : 2;
    this.lastSafeLane = groundLane;

    // 紧邻地面走廊的中间道为 trackA，另一外侧道为 trackB，两轨并排组成 3~4 辆迎面列车车顶跑道！
    const trackA = 1;
    const trackB = groundLane === 0 ? 2 : 0;
    const convoy = this._createConvoy(true);

    // 第 1 辆（领航斜坡迎面运动列车）：直接从斜坡跑上迎面飞驰的第 1 辆火车顶！
    const z1 = zCenter;
    this._buildCoastalTram(trackA, z1, true, true, convoy);
    this._spawnRampFishGuide(trackA, z1, convoy);

    // 第 2 辆（旁道并排接力迎面运动列车）：首尾微重叠 0.2m，在车顶左右一滑或斜跳即可踏上第 2 辆迎面列车顶！
    const z2 = zCenter - 11.2;
    this._buildCoastalTram(trackB, z2, false, true, convoy);
    this._spawnFishLine(trackB, z2 + 3.6, 4, TRAM_H + 0.55, convoy);

    // 第 3 辆（回切接力迎面运动列车）：连续在多辆迎面列车顶上穿梭飞奔！
    const z3 = zCenter - 22.4;
    this._buildCoastalTram(trackA, z3, false, true, convoy);
    this._spawnFishLine(trackA, z3 + 3.6, 4, TRAM_H + 0.55, convoy);

    let minZ = z3 - TRAM_LEN / 2;
    // 第 4 辆（第 3 波起即常态刷出 4 车大长龙！50% 同轨纵向飞跃两车缝隙，50% 横跨第 4 辆，车尾奖励紫金大锦鲤！）
    if (this.waveIndex >= 3) {
      const sameTrackJump = Math.random() < 0.52;
      const lane4 = sameTrackJump ? trackA : trackB;
      const z4 = sameTrackJump ? z3 - 15.6 : z3 - 11.4;
      this._buildCoastalTram(lane4, z4, false, true, convoy);
      this._spawnFishLine(lane4, z4 + 3.6, 3, TRAM_H + 0.55, convoy);
      this._addKoiItem(lane4, TRAM_H + 0.65, z4 - 3.6, true, convoy);
      minZ = z4 - TRAM_LEN / 2;
    } else {
      this._addKoiItem(trackA, TRAM_H + 0.65, z3 - 3.6, true, convoy);
    }

    // 地面安全走廊 groundLane：全程绝不放任何列车！铺设金鱼线，并 65% 概率提供顺风高跳板（地面玩家也可半途跳上旁道迎面列车顶！）
    this._spawnFishLine(groundLane, zCenter + 3.0, 5, 0.55);
    if (Math.random() < 0.65) {
      const padZ = zCenter - 10.5;
      const bMesh = buildSpeedBoostPad();
      bMesh.position.set(LANES[groundLane], 0, padZ);
      this.itemGroup.add(bMesh);
      this.pads.push({ mesh: bMesh, laneIdx: groundLane, kind: 'boostpad', triggered: false, bounceAnim: 0 });
      this._addFishItem(LANES[groundLane], 2.25, padZ - 4.0);
    } else if (Math.random() < 0.5) {
      this._buildCargoCrateHurdle(groundLane, zCenter - 18.0);
      this._spawnFishArc(groundLane, zCenter - 18.0, 0.55);
    }

    return minZ;
  }

  // 编组 1B：《地铁跑酷》三轨阶梯迎面四车巡游（车顶从左->中->右横贯三轨连跑，地面始终留有宽阔双道/单道错峰活路）
  _spawnZigZagRoofConvoy(zCenter) {
    const startLane = this.lastSafeLane === 2 ? 2 : 0;
    const endLane = startLane === 0 ? 2 : 0;
    const convoy = this._createConvoy(true);

    // 车 1：startLane 斜坡迎面运动车（此时中道 1 与对侧 endLane 地面全空）
    const z1 = zCenter;
    this._buildCoastalTram(startLane, z1, true, true, convoy);
    this._spawnRampFishGuide(startLane, z1, convoy);

    // 车 2：中道 1 迎面运动车（此时 endLane 地面全程畅通）
    const z2 = zCenter - 12.0;
    this._buildCoastalTram(1, z2, false, true, convoy);
    this._spawnFishLine(1, z2 + 3.6, 4, TRAM_H + 0.55, convoy);

    // 车 3：对侧 endLane 带登车斜坡的迎面运动车（车顶玩家从车 2 轻跳飞跃即达，地面 endLane 玩家亦可直接冲斜坡登顶或宽裕切入中道！）
    const z3 = zCenter - 28.2;
    this._buildCoastalTram(endLane, z3, true, true, convoy);
    this._spawnRampFishGuide(endLane, z3, convoy);

    // 车 4：同轨 endLane 第 2 节迎面运动车（车顶纵向连跳飞越两车间隙吃紫金大锦鲤！地面 startLane 与中道 1 全空！）
    const z4 = z3 - 15.6;
    this._buildCoastalTram(endLane, z4, false, true, convoy);
    this._spawnFishLine(endLane, z4 + 3.4, 3, TRAM_H + 0.55, convoy);
    this._addKoiItem(endLane, TRAM_H + 0.65, z4 - 3.6, true, convoy);

    // 地面阳光引导鱼线：前半段铺在 endLane，经过宽敞换道口后铺在中道 1
    this._spawnFishLine(endLane, zCenter + 2.0, 5, 0.55);
    this._spawnFishLine(1, zCenter - 23.0, 6, 0.55);
    this.lastSafeLane = 1;

    return z4 - TRAM_LEN / 2;
  }

  // 编组 2：错峰双迎面快车波（正面感受迎面飞驰列车呼啸擦肩，同时配顺风高跳板可跃上车顶，第 3 条道 100% 纯净无死路！）
  _spawnStaggeredOncomingExpress(zCenter) {
    const safeLane = this._pickConnectedSafeLane();
    const others = [0, 1, 2].filter((l) => l !== safeLane);
    if (Math.random() < 0.5) others.reverse();
    const [laneA, laneB] = others;

    const convoy = this._createConvoy(true);

    // 侧道 A：无斜坡迎面探照灯特快列车
    const zA = zCenter;
    this._buildCoastalTram(laneA, zA, false, true, convoy);
    this._spawnFishLine(laneA, zA + 3.6, 4, TRAM_H + 0.55, convoy);

    let minZ = zA - TRAM_LEN / 2;
    // 侧道 B：纵向错开 13.5m 的第 2 辆迎面列车（55% 带登车斜坡，玩家可先躲过车 A 再冲上车 B 车顶！）
    const bHasRamp = Math.random() < 0.55;
    const zB = zCenter - 13.5;
    this._buildCoastalTram(laneB, zB, bHasRamp, true, convoy);
    if (bHasRamp) this._spawnRampFishGuide(laneB, zB, convoy);
    else {
      this._spawnFishLine(laneB, zB + 3.6, 4, TRAM_H + 0.55, convoy);
      this._addKoiItem(laneB, TRAM_H + 0.65, zB - 3.5, true, convoy);
    }
    minZ = zB - TRAM_LEN / 2;

    // 侧道 A 后方再接第 3 辆迎面列车（形成三车交错迎面矩阵，车 B 顶上的玩家还能继续跨到第 3 辆迎面车顶！）
    if (Math.random() < 0.65) {
      const zC = zB - 12.2;
      this._buildCoastalTram(laneA, zC, false, true, convoy);
      this._spawnFishLine(laneA, zC + 3.5, 3, TRAM_H + 0.55, convoy);
      this._addKoiItem(laneA, TRAM_H + 0.65, zC - 3.6, true, convoy);
      minZ = zC - TRAM_LEN / 2;
    }

    // 铁律：当旁道有迎面双车时，最后一条路 safeLane 100% 强制无任何跨栏/龙门架阻挡！
    // 在 safeLane 前段放置顺风高跳板（想秀操作的玩家踩跳板可直接跳上旁边迎面飞驰的 laneA 列车顶，不踩走旁边或直走也绝对安全！）
    if (Math.random() < 0.58) {
      const bMesh = buildSpeedBoostPad();
      bMesh.position.set(LANES[safeLane], 0, zCenter + 6.5);
      this.itemGroup.add(bMesh);
      this.pads.push({ mesh: bMesh, laneIdx: safeLane, kind: 'boostpad', triggered: false, bounceAnim: 0 });
      this._spawnFishLine(safeLane, zCenter - 2.0, 5, 0.55);
    } else {
      this._spawnFishLine(safeLane, zCenter + 4.0, 7, 0.55);
    }

    return minZ;
  }

  // 编组 3：海港灵巧跨栏、彩旗滑铲门、海滩太阳伞云端弹跳与单迎面车组合
  _spawnHarborAgileWave(zCenter) {
    const safeLane = this._pickConnectedSafeLane();
    const others = [0, 1, 2].filter((l) => l !== safeLane);
    if (Math.random() < 0.5) others.reverse();
    const [sideA, sideB] = others;

    // 侧道 A 放 1 辆迎面运动列车，保持处处有迎面车穿梭的地铁氛围
    const convoy = this._createConvoy(true);
    this._buildCoastalTram(sideA, zCenter - 2.0, Math.random() < 0.35, true, convoy);
    this._spawnFishLine(sideA, zCenter + 1.5, 4, TRAM_H + 0.55, convoy);

    // 侧道 B 放矮木箱或彩旗龙门架
    if (Math.random() < 0.55) this._buildCargoCrateHurdle(sideB, zCenter);
    else this._buildSignalFlagGate(sideB, zCenter);

    let minZ = zCenter - 2.0 - TRAM_LEN / 2;

    // 主通道 safeLane：50% 放置海滩太阳伞超级弹跳床飞上云端吃彩虹鱼阵，50% 放置矮木箱或龙门架练习跳跃滑铲
    if (Math.random() < 0.52) {
      const uz = zCenter - 4.0;
      const padMesh = buildBeachUmbrellaPad();
      padMesh.position.set(LANES[safeLane], 0, uz);
      this.itemGroup.add(padMesh);
      this.pads.push({ mesh: padMesh, laneIdx: safeLane, kind: 'umbrella', triggered: false, bounceAnim: 0 });
      const arcPts = [
        [-4.5, 2.9, 'fish'],
        [-8.5, 4.6, 'fish'],
        [-12.5, 5.75, 'fish'],
        [-16.5, 6.25, 'koi'],
        [-20.5, 5.6, 'fish'],
        [-24.5, 4.2, 'fish'],
      ];
      for (const [dz, hy, fKind] of arcPts) {
        if (fKind === 'koi') this._addKoiItem(LANES[safeLane], hy, uz + dz);
        else this._addFishItem(LANES[safeLane], hy, uz + dz);
      }
      minZ = Math.min(minZ, uz - 28.0);
    } else if (Math.random() < 0.5) {
      this._buildCargoCrateHurdle(safeLane, zCenter + 1.5);
      this._spawnFishArc(safeLane, zCenter + 1.5, 0.55);
    } else {
      this._buildSignalFlagGate(safeLane, zCenter + 1.5);
      this._spawnFishLine(safeLane, zCenter + 4.5, 4, 0.42);
    }

    return minZ;
  }

  // 生成整段海岬礁石山洞隧道（对象池零开销复用！）+ 洞内双迎面运动列车车顶接力穿洞 + 100% 畅通侧拱道
  _spawnTunnelSection(zCenter) {
    const tunMesh = this._tunnelPool.length > 0 ? this._tunnelPool.pop() : buildCoastalTunnel(TUNNEL_LEN);
    tunMesh.position.set(0, 0, zCenter);
    this.tunnelGroup.add(tunMesh);
    this.tunnels.push({ mesh: tunMesh, length: TUNNEL_LEN, cleared: false });

    const openLane = this._pickConnectedSafeLane();
    const otherLanes = [0, 1, 2].filter((l) => l !== openLane);
    if (Math.random() < 0.5) otherLanes.reverse();
    const [trainLaneA, trainLaneB] = otherLanes;

    const convoy = this._createConvoy(true);

    // 洞口至洞中段：第 1 辆带木栈登车斜坡的迎面列车，引导玩家冲上车顶在岩洞矿灯下飞驰！
    const z1 = zCenter + 6.0;
    this._buildCoastalTram(trainLaneA, z1, true, true, convoy);
    this._spawnRampFishGuide(trainLaneA, z1, convoy);

    // 洞深处迎面呼啸驶出的第 2 辆探照灯运动列车：可在洞内直接跨轨到第 2 辆迎面列车顶穿出山洞！
    const z2 = zCenter - 11.5;
    this._buildCoastalTram(trainLaneB, z2, false, true, convoy);
    this._spawnFishLine(trainLaneB, z2 + 3.6, 4, TRAM_H + 0.55, convoy);
    this._addKoiItem(trainLaneB, TRAM_H + 0.65, z2 - 3.6, true, convoy);

    // 另一道洞尾点缀复古石柱（此时 trainLaneB 已过或 openLane 全程畅通）
    this._buildTunnelPillarObstacle(trainLaneA, zCenter - 16.0);

    // 畅通拱道 openLane 全程 44m 无任何高阻挡，铺设金鱼长龙与顺风高跳板
    this._spawnFishLine(openLane, zCenter + 16.0, 8, 0.58);
    const bMesh = buildSpeedBoostPad();
    bMesh.position.set(LANES[openLane], 0, zCenter + 5.0);
    this.itemGroup.add(bMesh);
    this.pads.push({ mesh: bMesh, laneIdx: openLane, kind: 'boostpad', triggered: false, bounceAnim: 0 });

    return zCenter - TUNNEL_LEN / 2 - 4;
  }

  _buildTunnelPillarObstacle(laneIdx, zCenter) {
    const g = buildTunnelStonePillar();
    g.position.set(LANES[laneIdx], 0, zCenter);
    this.obstacleGroup.add(g);
    this.obstacles.push({ mesh: g, laneIdx, kind: 'pillar', extraSpeed: 0, convoy: null });
  }

  // 「胖胖号」复古海滨观光有轨叮叮车（100% 共享轮轴与光锥几何材质，零内存泄漏、久玩满帧不卡！）
  _buildCoastalTram(laneIdx, zCenter, hasRamp, isMoving, convoy = null) {
    const g = grp(this.obstacleGroup, LANES[laneIdx], 0, zCenter);
    const coatColor = isMoving ? 0x1d78b8 : (this.waveIndex + laneIdx) % 2 === 0 ? PALETTE.red : PALETTE.blue;

    // 底部深色转向架与 4 对共享几何体可旋转铁轮
    addBox(g, PALETTE.ink, 0, 0.2, 0, 1.84, 0.28, TRAM_LEN - 0.3);
    const wheels = [];
    [-3.9, -1.3, 1.3, 3.9].forEach((wz) => {
      const axle = new T.Mesh(SHARED_WHEEL_GEO, SHARED_WHEEL_MAT);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(0, 0.19, wz);
      g.add(axle);
      wheels.push(axle);
    });

    // 高挑挺拔的 2.86m 复古电车双层车体
    addBox(g, coatColor, 0, 0.94, 0, 1.98, 1.24, TRAM_LEN);
    addBox(g, PALETTE.wallWarm, 0, 2.11, 0, 1.94, 1.1, TRAM_LEN - 0.16);
    addBox(g, PALETTE.plankA, 0, TRAM_H - 0.1, 0, 2.06, 0.2, TRAM_LEN + 0.12);
    addBox(g, isMoving ? PALETTE.honey : PALETTE.cream, 0, TRAM_H + 0.01, 0, 1.24, 0.06, TRAM_LEN - 1.2);

    // 车头 (+Z) 复古三格高窗、腰线金边与探照圆灯
    const fz = TRAM_LEN / 2 + 0.02;
    [-0.54, 0, 0.54].forEach((wx) => {
      addBox(g, sharedWindowGlass, wx, 2.1, fz, 0.42, 0.72, 0.06, false);
    });
    addBox(g, PALETTE.honey, 0, 1.54, fz + 0.01, 1.86, 0.11, 0.04, false);

    let beacon = null;
    if (isMoving) {
      [-0.56, 0.56].forEach((lx) => {
        addCyl(g, sharedTunnelLampGlow, lx, 0.92, fz + 0.04, 0.19, 0.19, 0.1, 12, false).rotation.x = Math.PI / 2;
        if (!hasRamp) {
          const cone = new T.Mesh(SHARED_BEAM_GEO, SHARED_BEAM_MAT);
          cone.rotation.x = -Math.PI / 2;
          cone.position.set(lx, 0.76, fz + 2.75);
          g.add(cone);
        }
      });
      beacon = addBall(g, sharedTunnelLampGlow, 0, TRAM_H + 0.16, fz - 0.45, 0.16, 0.18, 0.16, 1, false);
    } else {
      addCyl(g, sharedLampGlow, 0, 0.92, fz + 0.04, 0.19, 0.19, 0.1, 12, false).rotation.x = Math.PI / 2;
    }

    // 两侧观景车窗列
    for (let wz = -3.8; wz <= 3.8; wz += 1.9) {
      addBox(g, sharedWindowGlass, 0, 2.1, wz, 1.98, 0.7, 1.28, false);
    }

    if (hasRamp) {
      const rampHyp = Math.hypot(RAMP_LEN, TRAM_H);
      const angle = Math.atan2(TRAM_H, RAMP_LEN);
      const ramp = grp(g, 0, TRAM_H / 2 - 0.04, TRAM_LEN / 2 + RAMP_LEN / 2);
      ramp.rotation.x = angle;
      addBox(ramp, PALETTE.plankB, 0, 0, 0, 1.92, 0.16, rampHyp);
      for (let step = -rampHyp * 0.42; step <= rampHyp * 0.42; step += 0.74) {
        addBox(ramp, PALETTE.cream, 0, 0.1, step, 1.76, 0.05, 0.14, false);
      }
    }

    const activeConvoy = convoy || (isMoving ? this._createConvoy(true) : null);
    const extraSpeed = activeConvoy ? activeConvoy.speed : 0;
    const tramObj = {
      mesh: g,
      laneIdx,
      kind: 'tram',
      hasRamp,
      isMoving,
      extraSpeed,
      convoy: activeConvoy,
      wheels,
      beacon,
    };
    if (activeConvoy && !activeConvoy.leadTram) {
      activeConvoy.leadTram = tramObj;
    }
    this.obstacles.push(tramObj);
    return extraSpeed;
  }

  // 海港绑带木货箱矮跨栏 (参考《胖胖点灯》经典带奶油绑带的木箱！)
  _buildCargoCrateHurdle(laneIdx, zCenter) {
    const g = grp(this.obstacleGroup, LANES[laneIdx], 0, zCenter);
    const h = 1.04;
    addBox(g, 0xd58b43, 0, h / 2, 0, 1.78, h, 0.86);
    addBox(g, PALETTE.cream, -0.45, h / 2 + 0.01, 0, 0.22, h + 0.02, 0.88, false);
    addBox(g, PALETTE.cream, 0.45, h / 2 + 0.01, 0, 0.22, h + 0.02, 0.88, false);
    addBox(g, PALETTE.wood, 0, h - 0.08, 0, 1.84, 0.14, 0.92);
    addBox(g, PALETTE.wood, 0, 0.08, 0, 1.84, 0.14, 0.92);

    this.obstacles.push({ mesh: g, laneIdx, kind: 'low', extraSpeed: 0, convoy: null });
  }

  // 海滨航海信号彩旗木龙门架 (底部净高 1.25 米供真猫伏低身子钻过！)
  _buildSignalFlagGate(laneIdx, zCenter) {
    const g = grp(this.obstacleGroup, LANES[laneIdx], 0, zCenter);
    [-0.94, 0.94].forEach((px) => {
      addCyl(g, PALETTE.wood, px, 1.4, 0, 0.1, 0.12, 2.8, 8);
      addCyl(g, PALETTE.cream, px, 2.82, 0, 0.14, 0.14, 0.12, 8, false);
    });
    addBox(g, PALETTE.blue, 0, 2.15, 0, 2.02, 0.92, 0.2);
    addBox(g, PALETTE.cream, 0, 2.15, 0.11, 1.76, 0.66, 0.04, false);
    [-0.6, -0.2, 0.2, 0.6].forEach((fx, idx) => {
      const flag = addCyl(g, idx % 2 ? PALETTE.red : PALETTE.honey, fx, 1.52, 0.06, 0.16, 0.01, 0.34, 4, false);
      flag.scale.z = 0.25;
    });

    this.obstacles.push({ mesh: g, laneIdx, kind: 'high', extraSpeed: 0, convoy: null });
  }

  _spawnFishLine(laneIdx, zStart, count, y, convoyOrSpeed = null) {
    const convoy = convoyOrSpeed && typeof convoyOrSpeed === 'object' ? convoyOrSpeed : null;
    const extraSpeed = convoy ? convoy.speed : Number(convoyOrSpeed) || 0;
    for (let i = 0; i < count; i++) {
      this._addFishItem(LANES[laneIdx], y, zStart - i * 2.15, extraSpeed, convoy);
    }
  }

  // 仅在带木栈斜坡 (hasRamp) 的列车斜坡至车顶铺设登顶引导鱼线
  _spawnRampFishGuide(laneIdx, zCenter, convoyOrSpeed = null) {
    const convoy = convoyOrSpeed && typeof convoyOrSpeed === 'object' ? convoyOrSpeed : null;
    const extraSpeed = convoy ? convoy.speed : Number(convoyOrSpeed) || 0;
    const halfL = TRAM_LEN / 2;
    [
      [halfL + RAMP_LEN * 0.82, TRAM_H * 0.24 + 0.5],
      [halfL + RAMP_LEN * 0.36, TRAM_H * 0.68 + 0.5],
      [halfL - 0.6, TRAM_H + 0.55],
      [1.8, TRAM_H + 0.55],
      [-1.0, TRAM_H + 0.55],
      [-3.8, TRAM_H + 0.55],
    ].forEach(([dz, fy]) => {
      this._addFishItem(LANES[laneIdx], fy, zCenter + dz, extraSpeed, convoy);
    });
  }

  _spawnFishArc(laneIdx, zCenter, baseY) {
    [
      [3.4, 0.75],
      [1.7, 1.85],
      [0, 2.3],
      [-1.7, 1.85],
      [-3.4, 0.75],
    ].forEach(([dz, dy]) => {
      this._addFishItem(LANES[laneIdx], baseY + dy, zCenter + dz);
    });
  }

  _addFishItem(x, y, z, extraSpeed = 0, convoy = null) {
    const f = buildGoldenFish();
    f.position.set(x, y, z);
    this.itemGroup.add(f);
    this.items.push({ mesh: f, kind: 'fish', collected: false, extraSpeed, convoy });
  }

  _addKoiItem(xOrLane, y, z, isLaneIdx = false, convoyOrSpeed = null) {
    const x = isLaneIdx ? LANES[xOrLane] : xOrLane;
    const convoy = convoyOrSpeed && typeof convoyOrSpeed === 'object' ? convoyOrSpeed : null;
    const extraSpeed = convoy ? convoy.speed : Number(convoyOrSpeed) || 0;
    const k = buildKoiFish();
    k.position.set(x, y, z);
    this.itemGroup.add(k);
    this.items.push({ mesh: k, kind: 'koi', collected: false, extraSpeed, convoy });
  }

  // 对象池复用烟尘小球，彻底避免频繁创建销毁 Mesh 触发 GC 掉帧
  _spawnPuffs(x, y, z, count = 6, color = 0xfff4dc) {
    if (this.puffs.length > 42) return;
    for (let i = 0; i < count; i++) {
      let m = this._puffPool.pop();
      if (m) {
        m.position.set(x, y, z);
        m.scale.set(0.18, 0.18, 0.18);
        m.visible = true;
      } else {
        m = addBall(this.fxGroup, color, x, y, z, 0.18, 0.18, 0.18, 0, false);
      }
      const a = (i / count) * Math.PI * 2 + Math.random();
      this.puffs.push({
        mesh: m,
        vx: Math.cos(a) * (1.4 + Math.random() * 1.4),
        vy: 1.0 + Math.random() * 1.8,
        vz: Math.sin(a) * (1.4 + Math.random() * 1.4),
        life: 0.48,
      });
    }
  }

  // ============ 每帧更新 ============
  update(dt, callbacks = {}) {
    this.elapsed += dt;
    this.sea.seaMat.uniforms.time.value = this.elapsed;
    updateWindGrassTime(this.elapsed);
    if (this.seagulls) this.seagulls.update(this.elapsed, dt);
    if (this.motes) this.motes.update(this.elapsed, this.nightLevel);

    // 远景灯塔光束旋转、大风车风帆转动与小邮船随波轻摇
    if (this.lighthouse?.userData.beamPivot) {
      this.lighthouse.userData.beamPivot.rotation.y = this.elapsed * 0.55;
    }
    for (const mill of this.windmills) {
      if (mill.userData.rotor) mill.userData.rotor.rotation.z -= dt * 1.5;
    }
    for (const b of this.boats) {
      b.mesh.position.y = -0.36 + Math.sin(this.elapsed * 1.7 + b.phase) * 0.08;
      b.mesh.rotation.z = Math.sin(this.elapsed * 1.3 + b.phase) * 0.05;
    }

    this._updatePuffs(dt);
    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 2.5);

    // 1. 主菜单待机：真猫胖胖在海岸栈道上慵懒趴坐，脖子与湿润双眼实时跟随玩家视线！
    if (this.state === 'ready') {
      this.actor.updatePose(
        dt,
        {
          sit: 1,
          lounge: 0.85,
          nap: 0,
          step: 0,
          pace: 0,
          look: this.gaze.x * 0.55 + Math.sin(this.elapsed * 0.9) * 0.08,
          tilt: this.gaze.y * 0.18 + 0.04,
        },
        { surfboard: false, copter: false, shield: false, nightLevel: this.nightLevel }
      );
      return;
    }

    // 2. 撞晕结算后：真猫委屈坐下揣手喵叫
    if (this.state === 'crashed') {
      this.actor.updatePose(
        dt,
        { sit: 1, lounge: 0.3, pace: 0, look: -0.25, tilt: 0.15 },
        { surfboard: false, copter: false, shield: false, nightLevel: this.nightLevel }
      );
      return;
    }

    if (this.state !== 'playing') return;

    // 3. 慢速起步 + 严格随分数增加平滑渐进提速（120fps 帧率无关指数插值）
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);
    if (this.speedPadTimer > 0) this.speedPadTimer = Math.max(0, this.speedPadTimer - dt);
    const speedMult = this.feverTimer > 0 ? 1.3 : this.speedPadTimer > 0 ? 1.18 : 1.0;
    const targetSpd = this.getCurrentSpeed() * speedMult;
    this.speed += (targetSpd - this.speed) * (1 - Math.exp(-4 * dt));
    const dz = this.speed * dt;

    this.distAcc += dz * 1.05;
    if (this.distAcc >= 1) {
      const pts = Math.floor(this.distAcc);
      this.score += pts;
      this.distAcc -= pts;
    }

    // 随分数从正午碧海 (0分) 渐入落日橘海 (500分) 与繁星灯塔之夜 (1100分)；开启黑夜模式时全程锁定护眼星夜
    this._applySkyLighting();

    // 3.5 海岬山洞隧道推进与进出洞沉浸式岩洞光影切换！
    let insideAnyTunnel = false;
    for (let i = this.tunnels.length - 1; i >= 0; i--) {
      const tun = this.tunnels[i];
      tun.mesh.position.z += dz;
      const halfT = tun.length / 2;
      if (tun.mesh.position.z > -halfT + 1.5 && tun.mesh.position.z < halfT + 2.5) {
        insideAnyTunnel = true;
      }
      if (!tun.cleared && tun.mesh.position.z >= halfT + 1.0) {
        tun.cleared = true;
        this.score += 25;
        sound.playScore(true, 2);
        if (callbacks.onEvent) callbacks.onEvent('run_tunnel', 1);
        if (callbacks.onScorePop) callbacks.onScorePop();
        if (callbacks.onBanner) callbacks.onBanner('⛰️ 穿出灯塔海岬山洞 · +25分！');
      }
      if (tun.mesh.position.z > halfT + 24) {
        this.tunnelGroup.remove(tun.mesh);
        this._tunnelPool.push(tun.mesh);
        this.tunnels.splice(i, 1);
      }
    }
    const targetTunnelBlend = insideAnyTunnel ? 1 : 0;
    this.tunnelBlend += (targetTunnelBlend - this.tunnelBlend) * (1 - Math.exp(-6.5 * dt));
    if (this.tunnelBlend > 0.01) {
      this.scene.fog.color.lerp(TUNNEL_FOG, this.tunnelBlend * 0.68);
      this.hemiLight.intensity *= 1 - this.tunnelBlend * 0.42;
      this.sunLight.intensity *= 1 - this.tunnelBlend * 0.52;
    }

    // 4. 海滨栈道与右侧小镇 15 段分块无缝循环流转
    const totalLen = CHUNK_COUNT * CHUNK_LEN;
    for (const chunk of this.chunks) {
      chunk.position.z += dz;
      while (chunk.position.z > 28) {
        chunk.position.z -= totalLen;
      }
    }
    for (const c of this.clouds) {
      c.position.z += dz * 0.18;
      while (c.position.z > 20) c.position.z -= 165;
    }

    // 5. 生成前方海港迎面车队与山洞波次（由每个编组自身的 _setWaveAdvance 设定精确推进距离，永不重叠断刷！）
    const spawnZ = -118;
    this.scene.fog.far = 188;
    this.waveDist -= dz;
    if (this.waveDist <= 0) {
      this._spawnWave(spawnZ);
    }

    // 更新迎面列车编组同步触发状态（头车进入前方 78m 视野时整列 3~4 辆迎面车队同步鸣笛启动）
    for (let i = this.convoys.length - 1; i >= 0; i--) {
      const cv = this.convoys[i];
      if (!cv.active && cv.leadTram && cv.leadTram.mesh.position.z >= cv.triggerZ) {
        cv.active = true;
      }
      // 名单只管发车，发过车就划掉，不然跑得越久攒得越多
      if (cv.active) {
        this.convoys.splice(i, 1);
      }
    }

    // 6. 横向变道、斜坡/跳板登车顶与伏地滑铲（变道与伏低速率随无上限高移速动态加快，极速依然指哪打哪！）
    const speedAgility = Math.max(1, this.speed / 20);
    const targetX = LANES[this.laneIdx];
    this.posX += (targetX - this.posX) * (1 - Math.exp(-15 * speedAgility * dt));
    this.leanRoll += ((targetX - this.posX) * -0.14 - this.leanRoll) * (1 - Math.exp(-14 * speedAgility * dt));

    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.doubleTimer > 0) this.doubleTimer = Math.max(0, this.doubleTimer - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.snackComboTimer > 0) {
      this.snackComboTimer -= dt;
      if (this.snackComboTimer <= 0) this.snackCombo = 0;
    }

    // 检测当前脚下是否有木栈登车斜坡、高处列车车顶或矮货箱顶面支撑（平地普通跳跃峰值 1.91m < 2.52m，绝不会直接吸上车顶）
    let supportY = 0;
    for (const ob of this.obstacles) {
      if (Math.abs(LANES[ob.laneIdx] - this.posX) > 0.94) continue;
      if (ob.kind === 'low') {
        if (Math.abs(ob.mesh.position.z) <= 0.68 && this.posY >= 0.88 && this.vy <= 1.5) {
          supportY = Math.max(supportY, 1.04);
        }
        continue;
      }
      if (ob.kind !== 'tram') continue;
      const halfL = TRAM_LEN / 2;

      // 车顶吸附：无斜坡车要求 posY >= 2.36m（平地跳最高 1.91m 绝不可上，但从 2.86m 车顶横滑跨向相邻迎面列车时丝滑衔接！）
      const roofSnapY = ob.hasRamp ? 1.25 : TRAM_ROOF_SNAP_Y;
      if (Math.abs(ob.mesh.position.z) <= halfL + 0.45 && this.posY >= roofSnapY) {
        supportY = Math.max(supportY, TRAM_H);
        if (!ob.roofVisited) {
          ob.roofVisited = true;
          this.roofChainCount = (this.roofChainCount || 0) + 1;
          const pts = (ob.isMoving ? 18 : 12) + Math.min(18, (this.roofChainCount - 1) * 6);
          this.score += pts;
          if (callbacks.onEvent) callbacks.onEvent('run_tram', 1);
          if (callbacks.onScorePop) callbacks.onScorePop();
          if (callbacks.onBanner) {
            if (this.roofChainCount >= 2) {
              callbacks.onBanner(`🚋 迎面列车车顶连踏 x${this.roofChainCount} · +${pts}分！`);
            } else if (ob.isMoving) {
              callbacks.onBanner('🚋 踏上迎面运动列车顶 · +18分！');
            }
          }
        }
      }
      if (ob.hasRamp) {
        const rampFrontZ = ob.mesh.position.z + halfL + RAMP_LEN;
        const rampTopZ = ob.mesh.position.z + halfL;
        // 斜坡托举无缝延伸至车顶前段 (rampTopZ <= 2.6)，彻底杜绝超高速帧步长跨过斜坡顶接缝掉进车厢
        if (rampFrontZ >= -0.55 && (rampTopZ <= 0.55 || (rampTopZ <= 2.6 && this.posY >= 1.15))) {
          const t = Math.max(0, Math.min(1, rampFrontZ / RAMP_LEN));
          supportY = Math.max(supportY, t * TRAM_H);
        }
      }
    }
    this.groundY = supportY;
    if (this.groundY >= TRAM_H - 0.05) {
      this.roofCoyoteTimer = 0.22; // 车顶边缘土狼起跳缓冲，跨车顶连跳极其跟手！
    } else if (this.roofCoyoteTimer > 0) {
      this.roofCoyoteTimer = Math.max(0, this.roofCoyoteTimer - dt);
    }
    if (this.posY <= 0.08 && this.groundY === 0) {
      this.roofChainCount = 0;
    }

    if (this.posY > this.groundY || this.vy > 0) {
      this.posY += this.vy * dt;
      // 山洞内拱顶限高保护 (5.4m)，杜绝穿出山洞顶盖
      if (this.tunnelBlend > 0.35 && this.posY > 5.25) {
        this.posY = 5.25;
        if (this.vy > 0) this.vy = 0;
      }
      const k = this._getJumpKinematicsScale();
      const umbK = Math.max(1, 0.65 + 0.35 * (this.speed / 22));
      const grav = this.highBounceAir && this.vy < 4 * umbK ? 19.5 * umbK * umbK : FLAT_GRAVITY * k * k;
      this.vy -= grav * dt;
      if (this.posY <= this.groundY) {
        const wasHighBounce = this.highBounceAir;
        this.posY = this.groundY;
        this.vy = 0;
        this.isJumping = false;
        this.highBounceAir = false;
        if (wasHighBounce) {
          this.invincibleTimer = Math.max(this.invincibleTimer, 0.38);
          this._spawnPuffs(this.posX, this.posY + 0.12, 0, 7, 0xffe89e);
        }
      }
    } else {
      this.posY = this.groundY;
      this.highBounceAir = false;
    }

    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    // 空中按下滑铲急速下砸时即提前蜷身进入猫饼伏低姿态，落地零延迟丝滑钻过龙门架！
    const wantCrouch = this.slideTimer > 0 && this.posY <= this.groundY + 1.15 ? 1 : 0;
    this.crouchBlend += (wantCrouch - this.crouchBlend) * (1 - Math.exp(-19 * speedAgility * dt));

    // 7. 驱动真猫胖胖连续蒙皮骨骼！（步频与真实移动距离 dz 物理绑定）
    this.runStep += dz * 2.1;
    const airH = Math.max(0, this.posY - this.groundY);
    const boardOffset = this.hasHoverboard ? 0.09 : 0;

    this.actor.pivot.position.set(this.posX, this.posY + boardOffset, 0);
    // 背对镜头向 -Z 海岸远方奔跑 (真猫模型 +Z 是鼻尖，因此转 Math.PI 朝向 -Z)
    const targetYaw = Math.PI + (targetX - this.posX) * -0.18;
    this.actor.pivot.rotation.y += (targetYaw - this.actor.pivot.rotation.y) * (1 - Math.exp(-11 * dt));
    this.actor.pivot.rotation.z = this.leanRoll;

    // 跳跃时自然昂首扑跃俯仰角
    const jumpPitch = airH > 0.08 ? Math.max(-0.28, Math.min(0.32, this.vy * 0.022)) : 0;
    this.actor.poseOffset.rotation.x = -jumpPitch;

    this.actor.pivot.visible =
      this.invincibleTimer <= 0 || Math.floor(this.elapsed * 18) % 2 === 0;

    this.actor.syncGroundShadow(true, airH + boardOffset);

    const runPace = airH > 0.15 ? 0.35 : Math.min(1.18, 0.72 + (this.speed - START_SPEED) * 0.022);
    this.actor.updatePose(
      dt,
      {
        sit: 0,
        lounge: 0,
        nap: this.crouchBlend * 0.94, // 滑铲时真猫自然收腿贴地伏低！
        bow: this.crouchBlend * 0.22,
        step: this.runStep,
        pace: runPace * (1 - this.crouchBlend * 0.85),
        reach: airH > 0.2 ? 0.55 : 0,
        look: (targetX - this.posX) * 0.25,
        tilt: airH > 0.2 ? -0.18 : 0.12,
      },
      {
        surfboard: this.hasHoverboard || this.feverTimer > 0,
        copter: this.highBounceAir,
        copterSpeed: 34,
        shield: false,
        fever: this.feverTimer > 0,
        nightLevel: this.nightLevel,
        tunnelBlend: this.tunnelBlend,
      }
    );

    // 8. 电影感追尾相机平滑跟随（高空滑翔时柔和拉远俯瞰灯塔海湾全景，撞飞路障带微震屏爽感！）
    const shakeX = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.22 : 0;
    const shakeY = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.18 : 0;
    const camX = this.posX * 0.52 - 0.18;
    // 在山洞内微压相机仰角，确保相机始终位于 5.95m 岩洞穹顶内部绝不穿出山顶！
    const rawCamY = 3.45 + this.posY * 0.68;
    const camY = this.tunnelBlend > 0.1 ? Math.min(5.35, rawCamY) : rawCamY;
    // 对数柔和拉远相机纵深，无上限极速下既有强烈破风感又不会让胖胖缩得太远
    const speedPull = Math.min(2.6, Math.log1p(Math.max(0, this.speed - START_SPEED) * 0.12) * 1.45);
    const camZ = 5.9 + speedPull + (this.highBounceAir ? 1.1 : 0);
    this.camera.position.x += (camX - this.camera.position.x) * (1 - Math.exp(-8 * dt)) + shakeX;
    this.camera.position.y += (camY - this.camera.position.y) * (1 - Math.exp(-7 * dt)) + shakeY;
    this.camera.position.z += (camZ - this.camera.position.z) * (1 - Math.exp(-7 * dt));
    this.camera.lookAt(this.posX * 0.35, 1.15 + this.posY * 0.58, -7.5);

    // 8.5 海滩太阳伞超级弹跳床、海港加速高跳板与叼锦鲤海鸥交互（扫掠连续防隧穿检测）
    for (let i = this.pads.length - 1; i >= 0; i--) {
      const pd = this.pads[i];
      const prevPadZ = pd.mesh.position.z;
      pd.mesh.position.z += dz;
      const currPadZ = pd.mesh.position.z;
      if (pd.bounceAnim > 0) {
        pd.bounceAnim = Math.max(0, pd.bounceAnim - dt * 4);
        if (pd.mesh.userData.canopy) {
          const s = 1 + Math.sin(pd.bounceAnim * Math.PI * 2) * 0.28;
          pd.mesh.userData.canopy.scale.set(s, 2 - s, s);
        }
      }
      if (
        !pd.triggered &&
        prevPadZ <= 1.25 &&
        currPadZ >= -1.25 &&
        Math.abs(LANES[pd.laneIdx] - this.posX) < 0.92 &&
        this.posY < 1.35
      ) {
        pd.triggered = true;
        pd.bounceAnim = 1;
        this.slideTimer = 0;
        if (pd.kind === 'umbrella') {
          const umbK = Math.max(1, 0.65 + 0.35 * (this.speed / 22));
          this.vy = 19.8 * umbK;
          this.isJumping = true;
          this.highBounceAir = true;
          this.score += 15;
          sound.playBounce();
          this._spawnPuffs(this.posX, 0.9, 0, 12, 0xffe066);
          if (callbacks.onEvent) callbacks.onEvent('run_bounce', 1);
          if (callbacks.onScorePop) callbacks.onScorePop();
          if (callbacks.onBanner) callbacks.onBanner('⛱️ 太阳伞超级弹射 · 飞上云端吃彩虹鱼阵！');
        } else {
          // 顺风高跳板峰值恒为 14.6^2 / (2*34) = 3.135m > 2.86m，任何速度下均可借跳板帅气跃上相邻列车顶！
          const k = this._getJumpKinematicsScale();
          this.vy = 14.6 * k;
          this.isJumping = true;
          this.speedPadTimer = 2.4;
          this.score += 15;
          sound.playJump();
          this._spawnPuffs(this.posX, 0.3, 0, 10, 0x4ee2ff);
          if (callbacks.onScorePop) callbacks.onScorePop();
          if (callbacks.onBanner) callbacks.onBanner('⚡ 海港顺风高跳板 · 腾跃可上列车顶 +15！');
        }
      }
      if (currPadZ > 12) {
        this.itemGroup.remove(pd.mesh);
        this.pads.splice(i, 1);
      }
    }

    for (let i = this.koiGulls.length - 1; i >= 0; i--) {
      const kg = this.koiGulls[i];
      const prevGullZ = kg.mesh.position.z;
      kg.mesh.position.z += dz * 0.88;
      const currGullZ = kg.mesh.position.z;
      if (currGullZ > -38) {
        const crossSpd = kg.stolen ? 7.5 : 2.35;
        kg.mesh.position.x += kg.dir * crossSpd * dt;
        if (kg.mesh.position.x > 4.2 && !kg.stolen) kg.dir = -1;
        if (kg.mesh.position.x < -4.2 && !kg.stolen) kg.dir = 1;
        kg.mesh.rotation.y = kg.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      kg.mesh.position.y = kg.baseY + Math.sin(this.elapsed * 4.2 + kg.phase) * 0.22 + (kg.stolen ? (this.elapsed % 1) * 0.8 : 0);
      const flap = Math.sin(this.elapsed * (kg.stolen ? 16 : 9) + kg.phase) * 0.52;
      for (const w of kg.mesh.userData.wings || []) {
        w.pivot.rotation.z = w.side * flap;
      }

      if (
        !kg.stolen &&
        prevGullZ <= 1.35 &&
        currGullZ >= -1.35 &&
        Math.abs(kg.mesh.position.x - this.posX) < 1.25 &&
        Math.abs(kg.mesh.position.y - (this.posY + 0.85)) < 1.35
      ) {
        kg.stolen = true;
        if (kg.mesh.userData.koi) kg.mesh.userData.koi.visible = false;
        this.score += 30;
        sound.playPowerUp(false);
        this._spawnPuffs(kg.mesh.position.x, kg.mesh.position.y, 0, 12, 0xff875c);
        this._chargeBoardFromFish(5, callbacks);
        this._gainFish(5, callbacks);
        if (callbacks.onEvent) {
          callbacks.onEvent('run_fish', 5);
          callbacks.onEvent('any_fish', 5);
          callbacks.onEvent('any_koi', 1);
        }
        if (callbacks.onScorePop) callbacks.onScorePop();
        if (callbacks.onBanner) callbacks.onBanner('🎏 空中截胡调皮海鸥 · 夺得大锦鲤 +30分 +5鱼干！');
      }

      if (kg.mesh.position.z > 12 || Math.abs(kg.mesh.position.x) > 18) {
        this.itemGroup.remove(kg.mesh);
        this.koiGulls.splice(i, 1);
      }
    }

    // 更新被「破障巨冲」撞飞上天旋转翻滚的路障碎片
    for (let i = this.smashedObstacles.length - 1; i >= 0; i--) {
      const sm = this.smashedObstacles[i];
      sm.life -= dt;
      sm.mesh.position.x += sm.vx * dt;
      sm.mesh.position.y += sm.vy * dt;
      sm.mesh.position.z += sm.vz * dt;
      sm.vy -= 26 * dt;
      sm.mesh.rotation.x += sm.rx * dt;
      sm.mesh.rotation.y += sm.ry * dt;
      sm.mesh.rotation.z += sm.rz * dt;
      if (sm.life <= 0) {
        this.obstacleGroup.remove(sm.mesh);
        this.smashedObstacles.splice(i, 1);
      }
    }

    // 9. 小金鱼（车顶鱼群严格跟随迎面车队同步推进）与月光罐头收集（扫掠连续防隧穿）
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const prevItemZ = it.mesh.position.z;
      const itemExtra = it.convoy ? (it.convoy.active ? it.convoy.speed : 0) : it.extraSpeed || 0;
      it.mesh.position.z += (this.speed + itemExtra) * dt;
      const currItemZ = it.mesh.position.z;
      it.mesh.rotation.y += dt * 2.8;

      const magActive = this.magnetTimer > 0 || this.feverTimer > 0;
      if (!it.collected && (it.kind === 'fish' || it.kind === 'koi') && magActive && currItemZ > -22 && currItemZ < 2.8) {
        const pull = 1 - Math.exp(-15 * speedAgility * dt);
        it.mesh.position.x += (this.posX - it.mesh.position.x) * pull;
        it.mesh.position.y += (this.posY + 0.7 - it.mesh.position.y) * pull;
      }

      if (
        !it.collected &&
        prevItemZ <= 1.15 &&
        currItemZ >= -1.15 &&
        Math.abs(it.mesh.position.x - this.posX) < 1.0 &&
        Math.abs(it.mesh.position.y - (this.posY + 0.75)) < 1.35
      ) {
        it.collected = true;
        this._collectItem(it, callbacks);
      }

      if (it.collected || currItemZ > 9) {
        this.itemGroup.remove(it.mesh);
        this.items.splice(i, 1);
      }
    }

    // 10. 精确三维连续扫掠碰撞检测（迎面列车编组同步轰鸣驶来，平地不可跳上车顶，车顶连跑顺畅无阻）
    const isCrouching = (this.crouchBlend > 0.38 || this.slideTimer > 0.15) && airH < 0.72;
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const ob = this.obstacles[i];
      const prevZ = ob.mesh.position.z;
      const activeExtra = ob.convoy ? (ob.convoy.active ? ob.convoy.speed : 0) : 0;
      const relSpd = this.speed + activeExtra;
      ob.mesh.position.z += relSpd * dt;
      const z = ob.mesh.position.z;

      if (ob.isMoving) {
        if (ob.wheels && activeExtra > 0) {
          for (const w of ob.wheels) w.rotation.x += activeExtra * dt * 3.8;
        }
        if (ob.beacon) {
          const pulse = 0.85 + Math.sin(this.elapsed * 16) * 0.35;
          ob.beacon.scale.set(0.16 * pulse, 0.18 * pulse, 0.16 * pulse);
        }
      }

      // 「破障巨冲」激活期间：同车道迎面一切木箱、龙门架、叮叮车直接霸气撞飞上天爆分！
      if (this.feverTimer > 0 && Math.abs(LANES[ob.laneIdx] - this.posX) < 1.02) {
        const hitRange = ob.kind === 'tram' ? TRAM_LEN / 2 + 1.1 : 1.45;
        if (prevZ <= hitRange * 0.7 && z >= -hitRange && this.posY < 3.4) {
          this.obstacles.splice(i, 1);
          this.smashedObstacles.push({
            mesh: ob.mesh,
            vx: (ob.laneIdx === 1 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(LANES[ob.laneIdx])) * (7 + Math.random() * 5),
            vy: 13 + Math.random() * 5,
            vz: -18 - Math.random() * 8,
            rx: (Math.random() - 0.5) * 9,
            ry: (Math.random() - 0.5) * 9,
            rz: (Math.random() - 0.5) * 9,
            life: 1.1,
          });
          this.score += 20;
          this.camShake = 0.75;
          sound.playSmash();
          this._spawnPuffs(this.posX, this.posY + 0.9, -1.0, 12, 0xffe066);
          this._gainFish(1, callbacks);
          if (callbacks.onEvent) {
            callbacks.onEvent('run_smash', 1);
            callbacks.onEvent('run_fish', 1);
            callbacks.onEvent('any_fish', 1);
          }
          if (callbacks.onScorePop) callbacks.onScorePop();
          if (callbacks.onBanner) callbacks.onBanner('💥 破浪击飞路障 · +20分 +1鱼干！');
          continue;
        }
      }

      if (this.invincibleTimer <= 0 && this.feverTimer <= 0 && Math.abs(LANES[ob.laneIdx] - this.posX) < 0.82) {
        let hit = false;

        if (ob.kind === 'low') {
          if (prevZ <= 0.62 && z >= -0.62 && this.posY < 0.88) hit = true;
        } else if (ob.kind === 'high') {
          if (prevZ <= 0.65 && z >= -0.65 && !(isCrouching || this.posY > 2.85)) hit = true;
        } else if (ob.kind === 'pillar') {
          if (prevZ <= 0.72 && z >= -0.72 && this.posY < 3.6) hit = true;
        } else if (ob.kind === 'tram') {
          const halfL = TRAM_LEN / 2;
          if (!ob.hasRamp) {
            // 无斜坡列车：低于车顶线 2.52m（含平地普通跳跃峰值 1.91m）撞上列车必定触发撞击！
            if (prevZ <= halfL + 0.28 && z >= -(halfL + 0.28) && this.posY < TRAM_ROOF_SNAP_Y) {
              hit = true;
            }
          } else if (prevZ <= halfL - 1.2 && z >= -halfL && this.posY < 0.85) {
            // 带斜坡列车：正面与半坡顺滑登顶，仅当错过整个斜坡从平地硬撞车厢中后段底盘侧面时阻挡
            hit = true;
          }
        }

        if (hit) {
          if (this.hasHoverboard) {
            this.hasHoverboard = false;
            this.boardCharge = 0;
            this.invincibleTimer = 1.45;
            this.camShake = 1.1;
            sound.playShieldSave();
            this._spawnPuffs(this.posX, this.posY + 0.8, -0.5, 14, 0xffefb4);
            if (callbacks.onBanner) callbacks.onBanner('海浪冲浪板替胖胖挡下撞击！');
            this.obstacleGroup.remove(ob.mesh);
            this.obstacles.splice(i, 1);
            continue;
          } else {
            this.state = 'crashed';
            this.actor.pivot.visible = true;
            this.actor.triggerMeow(0.9);
            sound.playCrash();
            this._spawnPuffs(this.posX, this.posY + 0.8, 0, 12, 0xfff5dc);
            if (callbacks.onCrash) callbacks.onCrash();
            return;
          }
        }
      }

      if (ob.mesh.position.z > 16) {
        this.obstacleGroup.remove(ob.mesh);
        this.obstacles.splice(i, 1);
      }
    }
  }

  _chargeBoardFromFish(amount, callbacks) {
    if (this.hasHoverboard || this.feverTimer > 0) return;
    this.boardCharge = Math.min(this.boardChargeTarget, this.boardCharge + amount);
    if (this.boardCharge >= this.boardChargeTarget) {
      this.hasHoverboard = true;
      this.boardCharge = this.boardChargeTarget;
      sound.playPowerUp(false);
      if (callbacks.onBanner) callbacks.onBanner('🏄 冲浪板已就绪 · 可挡撞击或按 E 开启破障巨冲！');
    }
  }

  // 双倍鱼干生效时，进金库和本局计数都翻倍；委托和冲浪板充能仍按实际条数算
  _gainFish(amount, callbacks) {
    const n = this.doubleTimer > 0 ? amount * 2 : amount;
    this.snacksTotal += n;
    if (callbacks.onFishGain) callbacks.onFishGain(n);
  }

  // 花鱼干接着跑：每趟一次。清掉眼前的路障，闪烁无敌两秒多
  revive() {
    if (this.state !== 'crashed' || this.revived) return false;
    this.revived = true;
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const ob = this.obstacles[i];
      if (ob.mesh.position.z < -30) continue;
      // 头车被清掉的话，后面的车队不会再收到发车信号，这里直接替它发车
      if (ob.convoy && ob.convoy.leadTram === ob) ob.convoy.active = true;
      this.obstacleGroup.remove(ob.mesh);
      this.obstacles.splice(i, 1);
    }
    // 车没了，原本铺在车顶的鱼干也收走，不然会悬在半空
    this.items = this.items.filter((it) => {
      const keep = !it.convoy || it.mesh.position.z < -30;
      if (!keep) this.itemGroup.remove(it.mesh);
      return keep;
    });
    this.convoys = this.convoys.filter((cv) => !cv.leadTram || this.obstacles.includes(cv.leadTram));
    this.state = 'playing';
    this.posY = 0;
    this.groundY = 0;
    this.vy = 0;
    this.isJumping = false;
    this.highBounceAir = false;
    this.slideTimer = 0;
    this.speed = START_SPEED;
    this.invincibleTimer = 2.4;
    this.actor.triggerMeow(0.8);
    sound.playPowerUp(true);
    this._spawnPuffs(this.posX, 0.7, 0, 14, 0xffefb4);
    return true;
  }

  _collectItem(it, callbacks) {
    if (it.kind === 'magnet') {
      this.magnetTimer = 8.0;
      sound.playPowerUp(true);
      this._spawnPuffs(this.posX, this.posY + 0.8, 0, 10, 0xffb635);
      if (callbacks.onBanner) callbacks.onBanner('🧲 月光磁力罐头 · 三道鱼干自动飞来！');
    } else if (it.kind === 'double') {
      this.doubleTimer = DOUBLE_FISH_SECONDS;
      sound.playPowerUp(true);
      this._spawnPuffs(this.posX, this.posY + 0.8, 0, 10, 0xffd35a);
      if (callbacks.onBanner) callbacks.onBanner(`🐟🐟 双倍鱼干 · ${DOUBLE_FISH_SECONDS} 秒内每条算两条！`);
    } else if (it.kind === 'board') {
      this.hasHoverboard = true;
      this.boardCharge = this.boardChargeTarget;
      sound.playPowerUp(false);
      this._spawnPuffs(this.posX, this.posY + 0.7, 0, 10, 0x8ce99a);
      if (callbacks.onBanner) callbacks.onBanner('🏄 踩上海浪冲浪板 · 按 E 可主动开启破障巨冲！');
    } else if (it.kind === 'koi') {
      this.score += 25;
      this.snackCombo += 2;
      this.snackComboTimer = 1.3;
      sound.playPowerUp(false);
      this._spawnPuffs(it.mesh.position.x, it.mesh.position.y, 0, 10, 0xff7b54);
      this._chargeBoardFromFish(5, callbacks);
      this._gainFish(5, callbacks);
      if (callbacks.onEvent) {
        callbacks.onEvent('run_fish', 5);
        callbacks.onEvent('any_fish', 5);
        callbacks.onEvent('any_koi', 1);
      }
      if (callbacks.onScorePop) callbacks.onScorePop();
      if (callbacks.onBanner) callbacks.onBanner('🎏 捕获云端紫金大锦鲤 · +25分 +5鱼干！');
    } else {
      this.score += 5;
      this.snackCombo++;
      this.snackComboTimer = 1.1;
      sound.playSnack(this.snackCombo);
      this._spawnPuffs(it.mesh.position.x, it.mesh.position.y, 0, 4, 0xffe484);

      this._chargeBoardFromFish(1, callbacks);
      this._gainFish(1, callbacks);
      if (callbacks.onEvent) {
        callbacks.onEvent('run_fish', 1);
        callbacks.onEvent('any_fish', 1);
      }
      if (callbacks.onScorePop) callbacks.onScorePop();
    }
  }

  _updatePuffs(dt) {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        this._puffPool.push(p.mesh);
        this.puffs.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.05, p.life * 0.42));
    }
  }

  onResize(aspect) {
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.75 ? 62 : 50;
    this.camera.updateProjectionMatrix();
    if (this.state === 'ready') {
      this._positionTitleCamera();
    }
  }
}
