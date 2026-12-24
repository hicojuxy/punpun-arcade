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
} from './islandArt.js?v=11';

const LANES = [-2.35, 0, 2.35];
// 黄金跑酷列车高度 (2.22m)：配合 14.4 起跳初速（最高跳 3.14m），支持像《地铁跑酷》一样直接平地跳上迎面飞驰的运动列车车顶！
const TRAM_H = 2.22;
const TRAM_LEN = 11.2;
const RAMP_LEN = 4.6;
const TUNNEL_LEN = 44;

// 速度曲线：慢速从容起步 (10.5 m/s)，严格随着分数增加越来越快，渐近至 31.5 m/s
const START_SPEED = 10.5;
const MAX_EXTRA_SPEED = 21.0;
const SPEED_SCORE_SCALE = 720;

export class Runner3DWorld {
  constructor(actor) {
    this.actor = actor;
    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(0xcbf1ef, 52, 168);

    this.camera = new T.PerspectiveCamera(52, 1, 0.15, 290);
    this.sunWorldPos = new T.Vector3(-68, 76, -148);
    this.nightLevel = 0;
    this.grassPatches = [];

    this._setupLights();
    this.sky = createAtmosphericSky(this.scene, 240);
    this.sea = createCoastalSea(this.scene, { shoreX: -5.6, y: -0.42, width: 240, length: 300 });
    this._buildCoastalWorld();
    this.seagulls = createSeagullFlock(this.scene, 7, { x: -16, y: 10.5, z: -46 }, 16);
    this.motes = createSunlitMotes(this.scene, 80, { x: 20, y: 7.5, z: 46 });

    this.tunnelGroup = new T.Group();
    this.obstacleGroup = new T.Group();
    this.itemGroup = new T.Group();
    this.fxGroup = new T.Group();
    this.scene.add(this.tunnelGroup, this.obstacleGroup, this.itemGroup, this.fxGroup);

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

    // 1. 跑道主基底：暖海港砂岩路基 + 左右双排原木护岸梁
    addBox(this.worldGroup, 0xefe3ca, 0, -0.14, -75, 8.2, 0.28, 210, false);
    addBox(this.worldGroup, PALETTE.wood, -4.22, 0.08, -75, 0.28, 0.22, 210, false);
    addBox(this.worldGroup, PALETTE.wood, 4.22, 0.08, -75, 0.28, 0.22, 210, false);

    // 三条叮叮车轨道钢轨
    const railMat = new T.MeshStandardMaterial({ color: 0x8e9da8, roughness: 0.42, metalness: 0.5 });
    LANES.forEach((lx) => {
      [-0.52, 0.52].forEach((rx) => {
        const rail = new T.Mesh(new T.BoxGeometry(0.08, 0.05, 210), railMat);
        rail.position.set(lx + rx, 0.025, -75);
        this.worldGroup.add(rail);
      });
    });

    // 左侧金色倾斜海岸沙滩带 (衔接栈道 x=-4.3 到海浪岸线 x=-6.8)
    const beach = addBox(this.worldGroup, PALETTE.sand, -5.8, -0.26, -75, 4.4, 0.36, 210, false);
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

    // 2. 12 段无缝循环的海滨栈道枕木 + 左侧沙滩椰林护栏 + 右侧棋盘格花草山坡、红瓦木屋与风帆大风车！
    this.chunks = [];
    this.windmills = [];
    const chunkLen = 16;

    for (let i = 0; i < 12; i++) {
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
    const perChunk = Math.max(0, Math.min(340, Math.round((tierCfg.grassCount || 1200) / 12)));
    for (const patch of this.grassPatches) {
      patch.count = perChunk;
      patch.visible = perChunk > 0;
    }
  }

  setGaze(nx, ny) {
    this.gaze.x = Math.max(-1, Math.min(1, nx));
    this.gaze.y = Math.max(-1, Math.min(1, ny));
  }

  attachActor() {
    this.actor.attachTo(this.scene);
  }

  // 计算当前得分对应的目标速度：起步仅 10.5 m/s，随分数增加平滑提速
  getCurrentSpeed() {
    return START_SPEED + MAX_EXTRA_SPEED * (1 - Math.exp(-this.score / SPEED_SCORE_SCALE));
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
    this.nextTunnelWave = 3; // 首座海岬山洞隧道在第 3 波即震撼登场！
    this.tunnelBlend = 0;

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
    this.boostTimer = 0;
    this.invincibleTimer = 0;
    this.camShake = 0;

    while (this.tunnelGroup.children.length) this.tunnelGroup.remove(this.tunnelGroup.children[0]);
    while (this.obstacleGroup.children.length) this.obstacleGroup.remove(this.obstacleGroup.children[0]);
    while (this.itemGroup.children.length) this.itemGroup.remove(this.itemGroup.children[0]);
    while (this.fxGroup.children.length) this.fxGroup.remove(this.fxGroup.children[0]);

    this.tunnels = [];
    this.obstacles = [];
    this.smashedObstacles = [];
    this.pads = [];
    this.koiGulls = [];
    this.items = [];
    this.puffs = [];

    this.nightLevel = applyDayCycle(0, {
      skyMat: this.sky.skyMat,
      seaMat: this.sea.seaMat,
      fog: this.scene.fog,
      sunLight: this.sunLight,
      hemiLight: this.hemiLight,
      outSunWorld: this.sunWorldPos,
    });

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

      // 起跑段留出宽敞舒适的适应区：第 1 波矮箱热身 -> 第 2 波迎面运动列车（可平地直接跳上车顶！）-> 第 3 波海岬大山洞隧道！
      this._spawnFishLine(1, -12, 5, 0.55);
      this._spawnWave(-32);
      this._spawnWave(-60);
      this._spawnWave(-92);
      this.waveDist = 52;
      return true;
    }
    if (this.state === 'paused') {
      this.state = 'playing';
      return true;
    }
    return false;
  }

  moveLane(delta) {
    if (this.state === 'crashed') return;
    this.startRun();
    if (this.state !== 'playing') return;

    const next = Math.max(0, Math.min(2, this.laneIdx + delta));
    if (next !== this.laneIdx) {
      this.laneIdx = next;
      this.leanRoll = -delta * 0.24;
      sound.playLaneSwitch();
    }
  }

  jump() {
    if (this.state === 'crashed') return;
    const justStarted = this.startRun();
    if (this.state !== 'playing') return;
    if (justStarted) return;

    if (this.posY <= this.groundY + 0.24) {
      // 充沛高挑的起跳初速 (14.4 m/s -> 峰值 3.14m)，可直接平地跃上迎面飞驰的运动列车车顶或在列车顶之间连跳！
      this.vy = 14.4;
      this.isJumping = true;
      this.slideTimer = 0;
      sound.playJump();
      this._spawnPuffs(this.posX, this.posY + 0.1, 0, 5, 0xfff5dc);
    }
  }

  slide() {
    if (this.state === 'crashed') return;
    const justStarted = this.startRun();
    if (this.state !== 'playing' || justStarted) return;

    if (this.posY > this.groundY + 0.22) {
      this.vy = -24; // 空中急速落地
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

  // ============ 海滨特色障碍、迎面可跳顶运动列车与海岬山洞隧道生成 ============
  _spawnWave(zCenter) {
    this.waveIndex++;
    const lanes = [0, 1, 2];
    const safeLane = lanes[Math.floor(Math.random() * 3)];

    // 专属大场景波次：宏伟立体「海岬礁石山洞隧道」+ 从山洞深处迎面开出的探照灯运动列车！
    if (this.waveIndex === this.nextTunnelWave) {
      this.nextTunnelWave += 5;
      this._spawnTunnelSection(zCenter - 12);
      this.waveDist += 26; // 为 44 米长山洞留出前后舒展衔接空间
      return;
    }

    // 运动列车编组：从第 2 波起即可遇到带斜坡或无斜坡（可直接平地起跳登顶！）的迎面运动列车
    const roofTramWave = this.waveIndex >= 2 && this.waveIndex % 3 === 1;
    const movingConvoyWave = this.waveIndex >= 2 && this.waveIndex % 3 === 2;

    if (roofTramWave) {
      const rampMoving = this.waveIndex >= 4 && Math.random() < 0.48;
      const tramSpd = this._buildCoastalTram(safeLane, zCenter, true, rampMoving);
      this._spawnFishLine(safeLane, zCenter + 4.2, 5, TRAM_H + 0.55, tramSpd);

      for (const l of lanes) {
        if (l === safeLane) continue;
        if (Math.random() < 0.65) {
          const moving = Math.random() < 0.68;
          const s2 = this._buildCoastalTram(l, zCenter - 3.5, false, moving);
          if (moving) {
            this._spawnFishLine(l, zCenter + 0.5, 4, TRAM_H + 0.55, s2);
            this._addKoiItem(l, TRAM_H + 0.65, zCenter - 7.5, true, s2);
          }
        } else if (Math.random() < 0.7) {
          this._buildCargoCrateHurdle(l, zCenter);
        }
      }
    } else if (movingConvoyWave) {
      // 经典《地铁跑酷》迎面飞驰运动列车接力阵：可直接平地起跳跳上飞驰的运动列车车顶吃鱼干与大锦鲤！
      const trainLaneA = (safeLane + 1) % 3;
      const trainLaneB = (safeLane + 2) % 3;
      const spdA = this._buildCoastalTram(trainLaneA, zCenter + 2.0, false, true);
      this._spawnFishArcOnTrain(trainLaneA, zCenter + 2.0, spdA);

      if (Math.random() < 0.72) {
        const spdB = this._buildCoastalTram(trainLaneB, zCenter - 11.5, Math.random() < 0.35, true);
        this._spawnFishLine(trainLaneB, zCenter - 7.5, 4, TRAM_H + 0.55, spdB);
        this._addKoiItem(LANES[trainLaneB], TRAM_H + 0.65, zCenter - 15.5, false, spdB);
      } else {
        this._buildCargoCrateHurdle(trainLaneB, zCenter);
      }
      // 安全车道同时提供平地鱼线或矮栏辅助跳台
      if (Math.random() < 0.45) {
        this._buildCargoCrateHurdle(safeLane, zCenter + 4.5);
        this._spawnFishArc(safeLane, zCenter + 4.5, 0.55);
      } else {
        this._spawnFishLine(safeLane, zCenter + 3.5, 4, 0.55);
      }
    } else {
      const safeKind =
        this.waveIndex <= 1 ? 'open' : ['open', 'low', 'high'][Math.floor(Math.random() * 3)];

      for (const l of lanes) {
        if (l === safeLane) {
          if (safeKind === 'low') {
            this._buildCargoCrateHurdle(l, zCenter);
            this._spawnFishArc(l, zCenter, 0.55);
          } else if (safeKind === 'high') {
            this._buildSignalFlagGate(l, zCenter);
            this._spawnFishLine(l, zCenter + 3, 4, 0.42);
          } else {
            this._spawnFishLine(l, zCenter + 3.5, 4, 0.55);
          }
        } else {
          const density = this.score < 100 ? 0.62 : 0.84;
          if (Math.random() > density) continue;

          const r = Math.random();
          if (r < 0.48) {
            const moving = this.waveIndex >= 2 && Math.random() < 0.62;
            const tSpd = this._buildCoastalTram(l, zCenter, false, moving);
            if (moving) this._spawnFishLine(l, zCenter + 3.5, 4, TRAM_H + 0.55, tSpd);
          } else if (r < 0.76) {
            this._buildCargoCrateHurdle(l, zCenter);
          } else {
            this._buildSignalFlagGate(l, zCenter);
          }
        }
      }
    }

    // 月光罐头道具（吸金磁铁 / 海浪冲浪板）
    if (this.waveIndex % 5 === 3) {
      const pLane = lanes[Math.floor(Math.random() * 3)];
      const kind = !this.hasHoverboard && this.feverTimer <= 0 && Math.random() < 0.45 ? 'board' : 'magnet';
      const can = buildMoonlightCan(kind === 'board' ? PALETTE.blue : PALETTE.red);
      can.position.set(LANES[pLane], 0.82, zCenter - 10);
      this.itemGroup.add(can);
      this.items.push({ mesh: can, kind, collected: false });
    }

    // 新增机关 1：海滩条纹太阳伞超级弹跳床 + 高空云端彩虹鱼阵与紫金大锦鲤！
    if (this.waveIndex >= 2 && this.waveIndex % 4 === 2) {
      const uLane = safeLane;
      const uz = zCenter - 11.5;
      const padMesh = buildBeachUmbrellaPad();
      padMesh.position.set(LANES[uLane], 0, uz);
      this.itemGroup.add(padMesh);
      this.pads.push({ mesh: padMesh, laneIdx: uLane, kind: 'umbrella', triggered: false, bounceAnim: 0 });

      // 在前方高空铺设云端彩虹拱门鱼阵，最高点放置紫金大锦鲤
      const arcPts = [
        [-4.5, 2.8, 'fish'],
        [-8.5, 4.5, 'fish'],
        [-12.5, 5.65, 'fish'],
        [-16.5, 6.15, 'koi'],
        [-20.5, 5.5, 'fish'],
        [-24.5, 4.1, 'fish'],
      ];
      for (const [dz, hy, fKind] of arcPts) {
        if (fKind === 'koi') this._addKoiItem(LANES[uLane], hy, uz + dz);
        else this._addFishItem(LANES[uLane], hy, uz + dz);
      }
    } else if (this.waveIndex >= 3 && this.waveIndex % 4 === 0) {
      // 新增机关 2：海港发光青蓝加速跳板
      const bMesh = buildSpeedBoostPad();
      bMesh.position.set(LANES[safeLane], 0, zCenter - 9.5);
      this.itemGroup.add(bMesh);
      this.pads.push({ mesh: bMesh, laneIdx: safeLane, kind: 'boostpad', triggered: false, bounceAnim: 0 });
      this._addKoiItem(LANES[safeLane], 2.55, zCenter - 14.5);
    }

    // 新增机关 3：低空叼着紫金大锦鲤横穿跑道的调皮海鸥（起跳即可空中截胡！）
    if (this.waveIndex >= 3 && this.waveIndex % 5 === 1) {
      const gull = buildKoiSeagull();
      const fromLeft = Math.random() < 0.7;
      gull.position.set(fromLeft ? -6.2 : 6.2, 2.28, zCenter - 7);
      gull.rotation.y = fromLeft ? Math.PI / 2 : -Math.PI / 2;
      this.itemGroup.add(gull);
      this.koiGulls.push({
        mesh: gull,
        dir: fromLeft ? 1 : -1,
        baseY: 2.28,
        stolen: false,
        phase: Math.random() * 6.28,
      });
    }
  }

  // 生成整段海岬礁石山洞隧道 + 洞内石柱分道门 + 从山洞深处亮灯呼啸驶出的可跳顶运动列车！
  _spawnTunnelSection(zCenter) {
    const tunMesh = buildCoastalTunnel(TUNNEL_LEN);
    tunMesh.position.set(0, 0, zCenter);
    this.tunnelGroup.add(tunMesh);
    this.tunnels.push({ mesh: tunMesh, length: TUNNEL_LEN, cleared: false });

    const lanes = [0, 1, 2];
    const trainLane = lanes[Math.floor(Math.random() * 3)];
    const pillarLane = (trainLane + 1 + Math.floor(Math.random() * 2)) % 3;
    const openLane = lanes.find((l) => l !== trainLane && l !== pillarLane) ?? 0;

    // 1. 一列亮着探照光锥的运动列车从山洞深处迎面呼啸驶出（玩家进洞时刚好迎面相遇，可直接跳上车顶在山洞穹顶下飞驰！）
    const tSpd = this._buildCoastalTram(trainLane, zCenter - 20, false, true);
    this._spawnFishArcOnTrain(trainLane, zCenter - 20, tSpd);

    // 2. 另一侧洞内立着复古石砌分道柱与矮货箱
    this._buildTunnelPillarObstacle(pillarLane, zCenter + 8);
    this._buildCargoCrateHurdle(pillarLane, zCenter - 10);

    // 3. 畅通拱道铺设发光金鱼长龙与加速跳板
    this._spawnFishLine(openLane, zCenter + 14, 7, 0.58);
    const bMesh = buildSpeedBoostPad();
    bMesh.position.set(LANES[openLane], 0, zCenter - 4);
    this.itemGroup.add(bMesh);
    this.pads.push({ mesh: bMesh, laneIdx: openLane, kind: 'boostpad', triggered: false, bounceAnim: 0 });
    this._addKoiItem(LANES[openLane], 2.45, zCenter - 9.5);
  }

  _buildTunnelPillarObstacle(laneIdx, zCenter) {
    const g = buildTunnelStonePillar();
    g.position.set(LANES[laneIdx], 0, zCenter);
    this.obstacleGroup.add(g);
    this.obstacles.push({ mesh: g, laneIdx, kind: 'pillar', extraSpeed: 0 });
  }

  // 「胖胖号」复古海滨观光有轨叮叮车（支持迎面疾驰运动列车：旋转钢轮、双探照光锥、闪烁警示顶灯，且可直接跳上车顶！）
  _buildCoastalTram(laneIdx, zCenter, hasRamp, isMoving) {
    const g = grp(this.obstacleGroup, LANES[laneIdx], 0, zCenter);
    const coatColor = isMoving ? 0x1d78b8 : (this.waveIndex + laneIdx) % 2 === 0 ? PALETTE.red : PALETTE.blue;
    const bodyH = TRAM_H - 0.14;

    // 底部深色转向架与 4 对可旋转铁轮
    addBox(g, PALETTE.ink, 0, 0.2, 0, 1.84, 0.28, TRAM_LEN - 0.3);
    const wheels = [];
    const wheelMat = new T.MeshStandardMaterial({ color: 0x566672, roughness: 0.35, metalness: 0.65 });
    [-3.8, -1.3, 1.3, 3.8].forEach((wz) => {
      const axle = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 1.94, 10), wheelMat);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(0, 0.18, wz);
      g.add(axle);
      wheels.push(axle);
    });

    // 下半截海港主色车厢与奶油木窗带（贴合 2.22m 黄金可跳顶高度）
    addBox(g, coatColor, 0, 0.76, 0, 1.98, 0.88, TRAM_LEN);
    addBox(g, PALETTE.wallWarm, 0, 1.56, 0, 1.94, 0.76, TRAM_LEN - 0.16);
    // 圆润平整的木栈跑道车顶（方便胖胖稳稳跳上车顶奔跑！）
    addBox(g, PALETTE.plankA, 0, TRAM_H - 0.1, 0, 2.06, 0.2, TRAM_LEN + 0.12);
    addBox(g, isMoving ? PALETTE.honey : PALETTE.cream, 0, TRAM_H + 0.01, 0, 1.24, 0.06, TRAM_LEN - 1.2);

    // 车头 (+Z) 复古三格车窗、黄铜大圆灯
    const fz = TRAM_LEN / 2 + 0.02;
    [-0.54, 0, 0.54].forEach((wx) => {
      addBox(g, sharedWindowGlass, wx, 1.56, fz, 0.42, 0.52, 0.06, false);
    });
    addBox(g, PALETTE.honey, 0, 1.16, fz + 0.01, 1.84, 0.1, 0.04, false);

    let beacon = null;
    if (isMoving) {
      // 运动列车专属高辨识度特征：双探照大灯 + 迎面金色体积光锥 + 车顶闪烁警示灯！
      const beamMat = new T.MeshBasicMaterial({
        color: 0xfff0a6,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        side: T.DoubleSide,
      });
      [-0.56, 0.56].forEach((lx) => {
        addCyl(g, sharedTunnelLampGlow, lx, 0.74, fz + 0.04, 0.18, 0.18, 0.1, 12, false).rotation.x = Math.PI / 2;
        if (!hasRamp) {
          const cone = new T.Mesh(new T.CylinderGeometry(0.16, 0.95, 5.2, 12, 1, true), beamMat);
          cone.rotation.x = -Math.PI / 2;
          cone.position.set(lx, 0.62, fz + 2.65);
          g.add(cone);
        }
      });
      beacon = addBall(g, sharedTunnelLampGlow, 0, TRAM_H + 0.16, fz - 0.45, 0.16, 0.18, 0.16, 1, false);
    } else {
      addCyl(g, sharedLampGlow, 0, 0.74, fz + 0.04, 0.18, 0.18, 0.1, 12, false).rotation.x = Math.PI / 2;
    }

    // 两侧车窗列
    for (let wz = -3.8; wz <= 3.8; wz += 1.9) {
      addBox(g, sharedWindowGlass, 0, 1.56, wz, 1.98, 0.5, 1.25, false);
    }
    void bodyH;

    if (hasRamp) {
      const rampHyp = Math.hypot(RAMP_LEN, TRAM_H);
      const angle = Math.atan2(TRAM_H, RAMP_LEN);
      const ramp = grp(g, 0, TRAM_H / 2 - 0.04, TRAM_LEN / 2 + RAMP_LEN / 2);
      ramp.rotation.x = angle;
      addBox(ramp, PALETTE.plankB, 0, 0, 0, 1.92, 0.16, rampHyp);
      for (let step = -rampHyp * 0.42; step <= rampHyp * 0.42; step += 0.72) {
        addBox(ramp, PALETTE.cream, 0, 0.1, step, 1.76, 0.05, 0.14, false);
      }
    }

    const extraSpeed = isMoving ? 6.8 + Math.min(4.2, this.score * 0.006) : 0;
    this.obstacles.push({
      mesh: g,
      laneIdx,
      kind: 'tram',
      hasRamp,
      isMoving,
      extraSpeed,
      wheels,
      beacon,
    });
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

    this.obstacles.push({ mesh: g, laneIdx, kind: 'low', extraSpeed: 0 });
  }

  // 海滨航海信号彩旗木龙门架 (底部净高 1.25 米供真猫伏低身子钻过！)
  _buildSignalFlagGate(laneIdx, zCenter) {
    const g = grp(this.obstacleGroup, LANES[laneIdx], 0, zCenter);
    [-0.94, 0.94].forEach((px) => {
      addCyl(g, PALETTE.wood, px, 1.4, 0, 0.1, 0.12, 2.8, 8);
      addCyl(g, PALETTE.cream, px, 2.82, 0, 0.14, 0.14, 0.12, 8, false);
    });
    // 上方木横梁与蓝白航标牌 + 4 面红黄海港三角旗
    addBox(g, PALETTE.blue, 0, 2.15, 0, 2.02, 0.92, 0.2);
    addBox(g, PALETTE.cream, 0, 2.15, 0.11, 1.76, 0.66, 0.04, false);
    [-0.6, -0.2, 0.2, 0.6].forEach((fx, idx) => {
      const flag = addCyl(g, idx % 2 ? PALETTE.red : PALETTE.honey, fx, 1.52, 0.06, 0.16, 0.01, 0.34, 4, false);
      flag.scale.z = 0.25;
    });

    this.obstacles.push({ mesh: g, laneIdx, kind: 'high', extraSpeed: 0 });
  }

  _spawnFishLine(laneIdx, zStart, count, y, extraSpeed = 0) {
    for (let i = 0; i < count; i++) {
      this._addFishItem(LANES[laneIdx], y, zStart - i * 2.15, extraSpeed);
    }
  }

  // 在迎面运动列车车头前上方生成一道黄金起跳引导鱼弧，顺着鱼弧起跳刚好稳稳落上运动列车车顶！
  _spawnFishArcOnTrain(laneIdx, zCenter, extraSpeed = 0) {
    [
      [7.6, 1.15],
      [5.8, 2.25],
      [3.8, TRAM_H + 0.65],
      [1.4, TRAM_H + 0.55],
      [-1.2, TRAM_H + 0.55],
      [-3.8, TRAM_H + 0.55],
    ].forEach(([dz, fy], idx) => {
      if (idx === 5) this._addKoiItem(LANES[laneIdx], fy + 0.1, zCenter + dz, false, extraSpeed);
      else this._addFishItem(LANES[laneIdx], fy, zCenter + dz, extraSpeed);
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

  _addFishItem(x, y, z, extraSpeed = 0) {
    const f = buildGoldenFish();
    f.position.set(x, y, z);
    this.itemGroup.add(f);
    this.items.push({ mesh: f, kind: 'fish', collected: false, extraSpeed });
  }

  _addKoiItem(xOrLane, y, z, isLaneIdx = false, extraSpeed = 0) {
    const x = isLaneIdx ? LANES[xOrLane] : xOrLane;
    const k = buildKoiFish();
    k.position.set(x, y, z);
    this.itemGroup.add(k);
    this.items.push({ mesh: k, kind: 'koi', collected: false, extraSpeed });
  }

  _spawnPuffs(x, y, z, count = 6, color = 0xfff4dc) {
    for (let i = 0; i < count; i++) {
      const m = addBall(this.fxGroup, color, x, y, z, 0.18, 0.18, 0.18, 0, false);
      const a = (i / count) * Math.PI * 2 + Math.random();
      this.puffs.push({
        mesh: m,
        vx: Math.cos(a) * (1.4 + Math.random() * 1.4),
        vy: 1.0 + Math.random() * 1.8,
        vz: Math.sin(a) * (1.4 + Math.random() * 1.4),
        life: 0.5,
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
        { surfboard: false, copter: false, shield: false }
      );
      return;
    }

    // 2. 撞晕结算后：真猫委屈坐下揣手喵叫
    if (this.state === 'crashed') {
      this.actor.updatePose(
        dt,
        { sit: 1, lounge: 0.3, pace: 0, look: -0.25, tilt: 0.15 },
        { surfboard: false, copter: false, shield: false }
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

    // 随分数从正午碧海 (0分) 渐入落日橘海 (500分) 与繁星灯塔之夜 (1100分)
    const dayProg = Math.min(1, this.score / 1200);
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
        this.tunnels.splice(i, 1);
      }
    }
    const targetTunnelBlend = insideAnyTunnel ? 1 : 0;
    this.tunnelBlend += (targetTunnelBlend - this.tunnelBlend) * (1 - Math.exp(-6.5 * dt));
    if (this.tunnelBlend > 0.01) {
      this.scene.fog.color.lerp(new T.Color(0x2a2420), this.tunnelBlend * 0.68);
      this.hemiLight.intensity *= 1 - this.tunnelBlend * 0.42;
      this.sunLight.intensity *= 1 - this.tunnelBlend * 0.52;
    }

    // 4. 海滨栈道与右侧小镇分块循环流转
    const totalLen = 12 * 16;
    for (const chunk of this.chunks) {
      chunk.position.z += dz;
      if (chunk.position.z > 28) {
        chunk.position.z -= totalLen;
      }
    }
    for (const c of this.clouds) {
      c.position.z += dz * 0.18;
      if (c.position.z > 20) c.position.z -= 165;
    }

    // 5. 生成前方海港障碍与山洞波次（先设基础间距再调 _spawnWave，确保山洞波次的额外间距叠加生效！）
    this.waveDist -= dz;
    if (this.waveDist <= 0) {
      this.waveDist = 26 + (this.speed - START_SPEED) * 0.55;
      this._spawnWave(-108);
    }

    // 6. 横向变道、运动列车车顶跳跃登顶与伏地滑铲（120fps 帧率无关丝滑阻尼）
    const targetX = LANES[this.laneIdx];
    this.posX += (targetX - this.posX) * (1 - Math.exp(-15 * dt));
    this.leanRoll += ((targetX - this.posX) * -0.14 - this.leanRoll) * (1 - Math.exp(-14 * dt));

    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.snackComboTimer > 0) {
      this.snackComboTimer -= dt;
      if (this.snackComboTimer <= 0) this.snackCombo = 0;
    }

    // 检测当前脚下是否有停靠/迎面运动列车车顶、木栈斜坡或矮货箱顶面支撑！
    let supportY = 0;
    for (const ob of this.obstacles) {
      if (Math.abs(LANES[ob.laneIdx] - this.posX) > 0.94) continue;
      if (ob.kind === 'low') {
        // 允许像《地铁跑酷》一样踩上矮货箱顶面再二段跳上高处运动列车！
        if (Math.abs(ob.mesh.position.z) <= 0.62 && this.posY >= 0.88 && this.vy <= 1.5) {
          supportY = Math.max(supportY, 1.04);
        }
        continue;
      }
      if (ob.kind !== 'tram') continue;
      const halfL = TRAM_LEN / 2;

      // 宽容车顶上吸附 (posY >= TRAM_H - 0.62，即跳起越过 1.6m 胸线接触列车即可顺滑落上运动列车顶！)
      if (Math.abs(ob.mesh.position.z) <= halfL + 0.42 && this.posY >= TRAM_H - 0.62) {
        supportY = Math.max(supportY, TRAM_H);
        if (!ob.roofVisited) {
          ob.roofVisited = true;
          const pts = ob.isMoving ? 18 : 12;
          this.score += pts;
          if (callbacks.onEvent) callbacks.onEvent('run_tram', 1);
          if (callbacks.onScorePop) callbacks.onScorePop();
          if (ob.isMoving && callbacks.onBanner) {
            callbacks.onBanner('🚋 飞跃迎面运动列车顶 · +18分！');
          }
        }
      }
      if (ob.hasRamp) {
        const rampFrontZ = ob.mesh.position.z + halfL + RAMP_LEN;
        const rampTopZ = ob.mesh.position.z + halfL;
        if (rampFrontZ >= -0.45 && rampTopZ <= 0.45) {
          const t = Math.max(0, Math.min(1, rampFrontZ / RAMP_LEN));
          supportY = Math.max(supportY, t * TRAM_H);
        }
      }
    }
    this.groundY = supportY;

    if (this.posY > this.groundY || this.vy > 0) {
      this.posY += this.vy * dt;
      // 山洞内拱顶限高保护 (5.4m)，杜绝穿出山洞顶盖
      if (this.tunnelBlend > 0.35 && this.posY > 5.25) {
        this.posY = 5.25;
        if (this.vy > 0) this.vy = 0;
      }
      const grav = this.highBounceAir && this.vy < 4 ? 19.5 : 33.0;
      this.vy -= grav * dt;
      if (this.posY <= this.groundY) {
        this.posY = this.groundY;
        this.vy = 0;
        this.isJumping = false;
        this.highBounceAir = false;
      }
    } else {
      this.posY = this.groundY;
      this.highBounceAir = false;
    }

    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    const wantCrouch = this.slideTimer > 0 && this.posY <= this.groundY + 0.2 ? 1 : 0;
    this.crouchBlend += (wantCrouch - this.crouchBlend) * (1 - Math.exp(-17 * dt));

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
    const camZ = 5.9 + (this.speed - START_SPEED) * 0.04 + (this.highBounceAir ? 1.1 : 0);
    this.camera.position.x += (camX - this.camera.position.x) * (1 - Math.exp(-8 * dt)) + shakeX;
    this.camera.position.y += (camY - this.camera.position.y) * (1 - Math.exp(-7 * dt)) + shakeY;
    this.camera.position.z += (camZ - this.camera.position.z) * (1 - Math.exp(-7 * dt));
    this.camera.lookAt(this.posX * 0.35, 1.15 + this.posY * 0.58, -7.5);

    // 8.5 海滩太阳伞超级弹跳床、海港加速跳板与叼锦鲤海鸥交互
    for (let i = this.pads.length - 1; i >= 0; i--) {
      const pd = this.pads[i];
      pd.mesh.position.z += dz;
      if (pd.bounceAnim > 0) {
        pd.bounceAnim = Math.max(0, pd.bounceAnim - dt * 4);
        if (pd.mesh.userData.canopy) {
          const s = 1 + Math.sin(pd.bounceAnim * Math.PI * 2) * 0.28;
          pd.mesh.userData.canopy.scale.set(s, 2 - s, s);
        }
      }
      if (
        !pd.triggered &&
        Math.abs(pd.mesh.position.z) < 1.25 &&
        Math.abs(LANES[pd.laneIdx] - this.posX) < 0.92 &&
        this.posY < 1.35
      ) {
        pd.triggered = true;
        pd.bounceAnim = 1;
        this.slideTimer = 0;
        if (pd.kind === 'umbrella') {
          this.vy = 19.6;
          this.isJumping = true;
          this.highBounceAir = true;
          this.score += 15;
          sound.playBounce();
          this._spawnPuffs(this.posX, 0.9, 0, 12, 0xffe066);
          if (callbacks.onEvent) callbacks.onEvent('run_bounce', 1);
          if (callbacks.onScorePop) callbacks.onScorePop();
          if (callbacks.onBanner) callbacks.onBanner('⛱️ 太阳伞超级弹射 · 飞上云端吃彩虹鱼阵！');
        } else {
          this.vy = 11.2;
          this.isJumping = true;
          this.speedPadTimer = 2.4;
          this.score += 15;
          sound.playJump();
          this._spawnPuffs(this.posX, 0.3, 0, 10, 0x4ee2ff);
          if (callbacks.onScorePop) callbacks.onScorePop();
          if (callbacks.onBanner) callbacks.onBanner('⚡ 海港顺风跳板 · 腾跃加速 +15！');
        }
      }
      if (pd.mesh.position.z > 12) {
        this.itemGroup.remove(pd.mesh);
        this.pads.splice(i, 1);
      }
    }

    for (let i = this.koiGulls.length - 1; i >= 0; i--) {
      const kg = this.koiGulls[i];
      kg.mesh.position.z += dz * 0.88;
      if (kg.mesh.position.z > -38) {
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
        Math.abs(kg.mesh.position.z) < 1.35 &&
        Math.abs(kg.mesh.position.x - this.posX) < 1.25 &&
        Math.abs(kg.mesh.position.y - (this.posY + 0.85)) < 1.35
      ) {
        kg.stolen = true;
        if (kg.mesh.userData.koi) kg.mesh.userData.koi.visible = false;
        this.snacksTotal += 5;
        this.score += 30;
        sound.playPowerUp(false);
        this._spawnPuffs(kg.mesh.position.x, kg.mesh.position.y, 0, 12, 0xff875c);
        this._chargeBoardFromFish(5, callbacks);
        if (callbacks.onFishGain) callbacks.onFishGain(5);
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

    // 9. 小金鱼（含随迎面运动列车车顶同步疾驰的车顶鱼群）与月光罐头收集
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.mesh.position.z += (this.speed + (it.extraSpeed || 0)) * dt;
      it.mesh.rotation.y += dt * 2.8;

      const magActive = this.magnetTimer > 0 || this.feverTimer > 0;
      if (!it.collected && (it.kind === 'fish' || it.kind === 'koi') && magActive && it.mesh.position.z > -20 && it.mesh.position.z < 2.5) {
        const pull = 1 - Math.exp(-14 * dt);
        it.mesh.position.x += (this.posX - it.mesh.position.x) * pull;
        it.mesh.position.y += (this.posY + 0.7 - it.mesh.position.y) * pull;
      }

      if (
        !it.collected &&
        Math.abs(it.mesh.position.z) < 1.15 &&
        Math.abs(it.mesh.position.x - this.posX) < 1.0 &&
        Math.abs(it.mesh.position.y - (this.posY + 0.75)) < 1.35
      ) {
        it.collected = true;
        this._collectItem(it, callbacks);
      }

      if (it.collected || it.mesh.position.z > 9) {
        this.itemGroup.remove(it.mesh);
        this.items.splice(i, 1);
      }
    }

    // 10. 精确三维碰撞检测（支持运动列车轮轴旋转动画、警示灯闪烁与车顶起跳登顶）
    const isCrouching = this.crouchBlend > 0.48 && airH < 0.25;
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const ob = this.obstacles[i];
      const relSpd = this.speed + ob.extraSpeed;
      ob.mesh.position.z += relSpd * dt;

      if (ob.isMoving) {
        if (ob.wheels) {
          for (const w of ob.wheels) w.rotation.x += ob.extraSpeed * dt * 3.8;
        }
        if (ob.beacon) {
          const pulse = 0.85 + Math.sin(this.elapsed * 16) * 0.35;
          ob.beacon.scale.set(0.16 * pulse, 0.18 * pulse, 0.16 * pulse);
        }
      }

      // 「破障巨冲」激活期间：同车道迎面一切木箱、龙门架、叮叮车直接霸气撞飞上天爆分！
      if (this.feverTimer > 0 && Math.abs(LANES[ob.laneIdx] - this.posX) < 1.02) {
        const hitRange = ob.kind === 'tram' ? TRAM_LEN / 2 + 1.1 : 1.45;
        if (ob.mesh.position.z > -hitRange && ob.mesh.position.z < hitRange * 0.7 && this.posY < 3.1) {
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
          this.snacksTotal += 1;
          this.camShake = 0.75;
          sound.playSmash();
          this._spawnPuffs(this.posX, this.posY + 0.9, -1.0, 12, 0xffe066);
          if (callbacks.onFishGain) callbacks.onFishGain(1);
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
        const z = ob.mesh.position.z;

        if (ob.kind === 'low') {
          if (Math.abs(z) < 0.62 && this.posY < 0.88) hit = true;
        } else if (ob.kind === 'high') {
          if (Math.abs(z) < 0.65 && !(isCrouching || this.posY > 2.85)) hit = true;
        } else if (ob.kind === 'pillar') {
          if (Math.abs(z) < 0.72 && this.posY < 3.6) hit = true;
        } else if (ob.kind === 'tram') {
          const halfL = TRAM_LEN / 2;
          if (!ob.hasRamp && Math.abs(z) < halfL + 0.28 && this.posY < TRAM_H - 0.62) {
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

  _collectItem(it, callbacks) {
    if (it.kind === 'magnet') {
      this.magnetTimer = 8.0;
      sound.playPowerUp(true);
      this._spawnPuffs(this.posX, this.posY + 0.8, 0, 10, 0xffb635);
      if (callbacks.onBanner) callbacks.onBanner('🧲 月光磁力罐头 · 三道鱼干自动飞来！');
    } else if (it.kind === 'board') {
      this.hasHoverboard = true;
      this.boardCharge = this.boardChargeTarget;
      sound.playPowerUp(false);
      this._spawnPuffs(this.posX, this.posY + 0.7, 0, 10, 0x8ce99a);
      if (callbacks.onBanner) callbacks.onBanner('🏄 踩上海浪冲浪板 · 按 E 可主动开启破障巨冲！');
    } else if (it.kind === 'koi') {
      this.snacksTotal += 5;
      this.score += 25;
      this.snackCombo += 2;
      this.snackComboTimer = 1.3;
      sound.playPowerUp(false);
      this._spawnPuffs(it.mesh.position.x, it.mesh.position.y, 0, 10, 0xff7b54);
      this._chargeBoardFromFish(5, callbacks);
      if (callbacks.onFishGain) callbacks.onFishGain(5);
      if (callbacks.onEvent) {
        callbacks.onEvent('run_fish', 5);
        callbacks.onEvent('any_fish', 5);
        callbacks.onEvent('any_koi', 1);
      }
      if (callbacks.onScorePop) callbacks.onScorePop();
      if (callbacks.onBanner) callbacks.onBanner('🎏 捕获云端紫金大锦鲤 · +25分 +5鱼干！');
    } else {
      this.snacksTotal++;
      this.score += 5;
      this.snackCombo++;
      this.snackComboTimer = 1.1;
      sound.playSnack(this.snackCombo);
      this._spawnPuffs(it.mesh.position.x, it.mesh.position.y, 0, 4, 0xffe484);

      this._chargeBoardFromFish(1, callbacks);
      if (callbacks.onFishGain) callbacks.onFishGain(1);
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
        this.fxGroup.remove(p.mesh);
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
