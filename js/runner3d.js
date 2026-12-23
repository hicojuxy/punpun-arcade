// 胖胖大跑酷 3D 重置版 — 真 Three.js WebGL 立体阳光猫街、有轨电车斜坡登顶、喷气背包与鱼骨滑板引擎

import * as THREE from './vendor/three.module.min.js';
import { PunpunCat3D } from './cat3d.js?v=4';
import { sound } from './audio.js?v=4';

const LANES = [-2.5, 0, 2.5];
const TRAIN_H = 2.75;
const TRAIN_LEN = 11.5;
const RAMP_LEN = 4.6;
const JETPACK_ALT = 7.2;

export class Runner3DWorld {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8fd8f8);
    this.scene.fog = new THREE.FogExp2(0xb8e6fa, 0.0125);

    this.camera = new THREE.PerspectiveCamera(56, 1, 0.2, 160);
    this.camera.position.set(0, 4.3, 7.6);
    this.camera.lookAt(0, 1.5, -6);

    this._setupLights();
    this._setupMaterialsAndGeos();
    this._buildEnvironment();

    // 3D 主角胖胖猫
    this.cat = new PunpunCat3D();
    this.scene.add(this.cat.root);

    // 脚下柔和接地圆形阴影贴片（辅助腾空高度精准预判）
    this.blobShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 24),
      new THREE.MeshBasicMaterial({ color: 0x1a2420, transparent: true, opacity: 0.28 })
    );
    this.blobShadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.blobShadow);

    this.obstacleGroup = new THREE.Group();
    this.coinGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.obstacleGroup, this.coinGroup, this.fxGroup);

    this.reset();
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xfff9eb, 0x7ab893, 1.25);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    const dir = new THREE.DirectionalLight(0xfff1d6, 1.65);
    dir.position.set(12, 24, 14);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.near = 1;
    dir.shadow.camera.far = 75;
    dir.shadow.camera.left = -16;
    dir.shadow.camera.right = 16;
    dir.shadow.camera.top = 22;
    dir.shadow.camera.bottom = -22;
    dir.shadow.bias = -0.0008;
    this.scene.add(dir);
    this.sunLight = dir;

    // 背部暖色边缘轮廓补光 (Rim Light)，让盲盒胖胖立体晶莹
    const rim = new THREE.DirectionalLight(0xffb86c, 0.72);
    rim.position.set(-8, 6, -12);
    this.scene.add(rim);
  }

  _setupMaterialsAndGeos() {
    this.mats = {
      railWood: new THREE.MeshStandardMaterial({ color: 0x9c7248, roughness: 0.8 }),
      railSteel: new THREE.MeshStandardMaterial({ color: 0xc9d4dc, roughness: 0.3, metalness: 0.65 }),
      trainColors: [
        new THREE.MeshStandardMaterial({ color: 0xef6452, roughness: 0.35, metalness: 0.08 }),
        new THREE.MeshStandardMaterial({ color: 0x3b9ae1, roughness: 0.35, metalness: 0.08 }),
        new THREE.MeshStandardMaterial({ color: 0xf4a940, roughness: 0.35, metalness: 0.08 }),
      ],
      trainRoof: new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.45 }),
      trainGlass: new THREE.MeshStandardMaterial({ color: 0x22384a, roughness: 0.15, metalness: 0.35 }),
      headlight: new THREE.MeshBasicMaterial({ color: 0xfff099 }),
      rampYellow: new THREE.MeshStandardMaterial({ color: 0xffca3a, roughness: 0.42 }),
      barrierRed: new THREE.MeshStandardMaterial({ color: 0xe6493a, roughness: 0.4 }),
      barrierWhite: new THREE.MeshStandardMaterial({ color: 0xfffdf7, roughness: 0.4 }),
      poleMetal: new THREE.MeshStandardMaterial({ color: 0x49585f, roughness: 0.45, metalness: 0.4 }),
      highBoard: new THREE.MeshStandardMaterial({ color: 0x28664b, roughness: 0.42 }),
      coinGold: new THREE.MeshStandardMaterial({
        color: 0xffcf40,
        emissive: 0x664400,
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.62,
      }),
      magnetRed: new THREE.MeshStandardMaterial({ color: 0xff4d4f, roughness: 0.3, metalness: 0.25 }),
      jetCyan: new THREE.MeshStandardMaterial({
        color: 0x38d9a9,
        emissive: 0x115544,
        roughness: 0.25,
        metalness: 0.3,
      }),
    };

    this.geos = {
      coin: new THREE.CylinderGeometry(0.42, 0.42, 0.14, 20),
      particle: new THREE.SphereGeometry(0.14, 8, 8),
    };
  }

  _buildEnvironment() {
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);

    // 1. 铁道路基砂石路面
    const roadBed = new THREE.Mesh(
      new THREE.PlaneGeometry(9.2, 190),
      new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.88 })
    );
    roadBed.rotation.x = -Math.PI / 2;
    roadBed.position.set(0, 0, -78);
    roadBed.receiveShadow = true;
    this.envGroup.add(roadBed);

    // 两侧奶油人行石砖高台与翠绿草坪带
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xf6efe0, roughness: 0.75 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x7bc985, roughness: 0.85 });
    [-1, 1].forEach((side) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.36, 190), sidewalkMat);
      curb.position.set(side * 6.2, 0.18, -78);
      curb.receiveShadow = true;
      this.envGroup.add(curb);

      const grass = new THREE.Mesh(new THREE.PlaneGeometry(45, 190), grassMat);
      grass.rotation.x = -Math.PI / 2;
      grass.position.set(side * 28, 0.35, -78);
      this.envGroup.add(grass);
    });

    // 三条跑道上的 6 根连续银亮金属钢轨
    LANES.forEach((lx) => {
      [-0.58, 0.58].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 190), this.mats.railSteel);
        rail.position.set(lx + rx, 0.05, -78);
        this.envGroup.add(rail);
      });
    });

    // 循环滚动的立体木枕木群 + 两侧彩色欧式童话街区洋楼、遮阳棚、路灯与球形树！
    this.scrollingSegments = [];
    const segLen = 14;
    const buildingPalette = [0xffadad, 0xffd6a5, 0xfdffb6, 0xcaffbf, 0x9bf6ff, 0xbdb2ff, 0xffc6ff];
    const roofPalette = [0xd9534f, 0x3b7a57, 0x457b9d, 0xc97b3b];

    for (let i = 0; i < 13; i++) {
      const seg = new THREE.Group();
      seg.position.z = 12 - i * segLen;

      // 每段内铺设枕木
      for (let sz = 0; sz < segLen; sz += 1.75) {
        LANES.forEach((lx) => {
          const tie = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.05, 0.32), this.mats.railWood);
          tie.position.set(lx, 0.025, -sz);
          tie.receiveShadow = true;
          seg.add(tie);
        });
      }

      // 道路左右两侧精致彩色街景洋楼与行道树、暖光路灯
      [-1, 1].forEach((side, sIdx) => {
        const bColor = buildingPalette[(i * 2 + sIdx) % buildingPalette.length];
        const rColor = roofPalette[(i + sIdx) % roofPalette.length];
        const bH = 5.5 + ((i * 3 + sIdx) % 4) * 1.6;
        const bW = 5.6;
        const bD = 9.5;

        const house = new THREE.Group();
        house.position.set(side * 10.6, 0.35, -segLen * 0.5);

        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(bW, bH, bD),
          new THREE.MeshStandardMaterial({ color: bColor, roughness: 0.65 })
        );
        wall.position.y = bH / 2;
        wall.castShadow = true;
        wall.receiveShadow = true;
        house.add(wall);

        // 坡屋顶帽檐
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(bW * 0.78, 1.8, 4),
          new THREE.MeshStandardMaterial({ color: rColor, roughness: 0.55 })
        );
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(1, 1, bD / bW);
        roof.position.y = bH + 0.9;
        house.add(roof);

        // 朝向街道一侧的温馨发光玻璃窗与咖啡馆条纹雨棚
        const faceX = -side * (bW / 2 + 0.03);
        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.25, bD * 0.72),
          new THREE.MeshStandardMaterial({ color: rColor, roughness: 0.45 })
        );
        awning.position.set(faceX - side * 0.4, 2.3, 0);
        awning.rotation.z = side * 0.25;
        house.add(awning);

        const winMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
        [-2.2, 0, 2.2].forEach((wz) => {
          for (let wy = 3.6; wy < bH - 0.8; wy += 1.8) {
            const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.15), winMat);
            win.position.set(faceX, wy, wz);
            win.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
            house.add(win);
          }
        });

        seg.add(house);

        // 人行道圆球景观树 & 复古暖光街灯交替排列
        if (i % 2 === 0) {
          const tree = new THREE.Group();
          tree.position.set(side * 5.7, 0.36, -3.5);
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.15, 0.22, 1.4, 10),
            this.mats.railWood
          );
          trunk.position.y = 0.7;
          tree.add(trunk);

          const crown = new THREE.Mesh(
            new THREE.SphereGeometry(0.95, 16, 14),
            new THREE.MeshStandardMaterial({ color: 0x4db86a, roughness: 0.6 })
          );
          crown.position.y = 1.95;
          crown.castShadow = true;
          tree.add(crown);
          seg.add(tree);
        } else {
          const lamp = new THREE.Group();
          lamp.position.set(side * 5.3, 0.36, -9.5);
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.11, 3.4, 10),
            this.mats.poleMetal
          );
          post.position.y = 1.7;
          lamp.add(post);

          const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.26, 12, 12),
            this.mats.headlight
          );
          bulb.position.set(-side * 0.35, 3.35, 0);
          lamp.add(bulb);
          seg.add(lamp);
        }
      });

      this.envGroup.add(seg);
      this.scrollingSegments.push(seg);
    }

    // 天空蓬松 3D 云朵群
    this.skyClouds = [];
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    for (let i = 0; i < 8; i++) {
      const cg = new THREE.Group();
      [
        [0, 0, 0, 1.9],
        [-1.5, -0.3, 0.2, 1.35],
        [1.55, -0.25, -0.1, 1.45],
      ].forEach(([cx, cy, cz, cr]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(cr, 14, 12), cloudMat);
        puff.position.set(cx, cy, cz);
        cg.add(puff);
      });
      cg.position.set((i % 2 === 0 ? -1 : 1) * (10 + (i % 3) * 7), 14 + (i % 3) * 3.5, -18 - i * 18);
      this.envGroup.add(cg);
      this.skyClouds.push(cg);
    }
  }

  reset() {
    this.state = 'ready'; // 'ready' | 'playing' | 'paused' | 'crashed'
    this.score = 0;
    this.distAcc = 0;
    this.snacksTotal = 0;
    this.snackCombo = 0;
    this.snackComboTimer = 0;

    this.speed = 21.5;    // 米/秒
    this.maxSpeed = 38.0;
    this.elapsed = 0;
    this.waveDist = 0;
    this.waveIndex = 0;

    this.laneIdx = 1;     // 0=左, 1=中, 2=右
    this.posX = 0;
    this.posY = 0;
    this.groundY = 0;     // 支持站上 2.75 米高的电车车顶！
    this.vy = 0;
    this.isJumping = false;
    this.flipProgress = 0;
    this.slideTimer = 0;
    this.leanRoll = 0;

    // 道具状态（滑板护盾最多持有 1 块）
    this.boardCharge = 0;
    this.boardChargeTarget = 10;
    this.hasHoverboard = false;
    this.magnetTimer = 0;
    this.jetpackTimer = 0;
    this.invincibleTimer = 0;
    this.camShake = 0;

    // 清空上一局的 3D 障碍物、金币与粒子
    while (this.obstacleGroup.children.length) {
      this.obstacleGroup.remove(this.obstacleGroup.children[0]);
    }
    while (this.coinGroup.children.length) {
      this.coinGroup.remove(this.coinGroup.children[0]);
    }
    while (this.fxGroup.children.length) {
      this.fxGroup.remove(this.fxGroup.children[0]);
    }

    this.obstacles = [];
    this.coins = [];
    this.particles = [];

    // 待机镜头与胖胖面向镜头挥手姿态
    this.cat.root.position.set(0, 0, 0);
    this.cat.root.rotation.set(0, 0.25, 0);
    this.cat.poseGroup.rotation.set(0, 0, 0);
    this.cat.poseGroup.scale.set(1, 1, 1);
    this.cat.helmetGroup.visible = false;
    this.cat.boardGroup.visible = false;
    this.cat.jetpackGroup.visible = false;
    this.cat.copterGroup.visible = false;

    this.camera.position.set(0.4, 2.35, 4.4);
    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(0, 1.35, 0);
  }

  startRun() {
    if (this.state === 'ready') {
      this.state = 'playing';
      // 铺设开局前方欢迎金币带与前两波立体街区障碍
      this._spawnCoinStrip(1, -14, 6, 0.65);
      this._spawnWave(-38);
      this._spawnWave(-68);
      this._spawnWave(-98);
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
      this.leanRoll = -delta * 0.36;
      sound.playLaneSwitch();
    }
  }

  jump() {
    if (this.state === 'crashed') return;
    const started = this.startRun();
    if (this.state !== 'playing' || this.jetpackTimer > 0) return;

    if (started || this.posY <= this.groundY + 0.22) {
      this.vy = 13.8;
      this.isJumping = true;
      this.flipProgress = 0.001; // 触发 360° 帅气前空翻！
      this.slideTimer = 0;
      sound.playJump();
      this._spawnBurst(this.posX, this.posY + 0.2, 0, 0xffffff, 8);
    }
  }

  slide() {
    if (this.state === 'crashed') return;
    this.startRun();
    if (this.state !== 'playing' || this.jetpackTimer > 0) return;

    // 空中下滑：急速下砸落地！
    if (this.posY > this.groundY + 0.25) {
      this.vy = -26;
      this.flipProgress = 0;
    }
    this.slideTimer = 0.62;
    sound.playSlide();
  }

  // ============ 构建 3D 立体列车（含斜坡跳板）、跨栏、高架门与 3D 道具 ============
  _spawnWave(zCenter) {
    this.waveIndex++;
    const allLanes = [0, 1, 2];
    const safeLane = allLanes[Math.floor(Math.random() * 3)];

    // 定期生成极具爽感的「带斜坡可冲上车顶的复古有轨电车组」！
    const makeRoofRun = this.waveIndex >= 2 && this.waveIndex % 3 === 0;

    if (makeRoofRun) {
      const rampLane = safeLane;
      this._createTrain3D(rampLane, zCenter, true, false);
      // 车顶铺满一整排诱人金币！
      this._spawnCoinStrip(rampLane, zCenter + 4, 6, TRAIN_H + 0.68);

      for (const l of allLanes) {
        if (l === rampLane) continue;
        if (Math.random() < 0.65) {
          this._createTrain3D(l, zCenter - 2, false, this.waveIndex >= 6 && Math.random() < 0.35);
          this._spawnCoinStrip(l, zCenter + 2, 4, TRAIN_H + 0.68);
        } else {
          this._createLowBarrier3D(l, zCenter);
        }
      }
    } else {
      const safeType = this.waveIndex === 1 ? 'open' : ['open', 'low', 'high'][Math.floor(Math.random() * 3)];

      for (const l of allLanes) {
        if (l === safeLane) {
          if (safeType === 'low') {
            this._createLowBarrier3D(l, zCenter);
            this._spawnJumpArcCoins(l, zCenter, 0.65);
          } else if (safeType === 'high') {
            this._createHighGate3D(l, zCenter);
            this._spawnCoinStrip(l, zCenter + 3, 4, 0.55);
          } else {
            this._spawnCoinStrip(l, zCenter + 4, 5, 0.65);
          }
        } else {
          const r = Math.random();
          if (r < 0.46) {
            const moving = this.waveIndex >= 5 && Math.random() < 0.32;
            this._createTrain3D(l, zCenter, false, moving);
          } else if (r < 0.72) {
            this._createLowBarrier3D(l, zCenter);
          } else if (r < 0.9) {
            this._createHighGate3D(l, zCenter);
          }
        }
      }
    }

    // 每隔数波投放 3D 特殊道具（🚀 喷气背包 / 🧲 吸铁石 / 🛹 悬浮滑板）
    if (this.waveIndex % 5 === 3) {
      const pLane = allLanes[Math.floor(Math.random() * 3)];
      const roll = Math.random();
      const pKind = roll < 0.38 ? 'jetpack' : roll < 0.76 || this.hasHoverboard ? 'magnet' : 'board';
      this._createPowerup3D(pLane, zCenter - 11, 0.95, pKind);
    }
  }

  _createTrain3D(laneIdx, zCenter, hasRamp, isMoving) {
    const group = new THREE.Group();
    const x = LANES[laneIdx];
    group.position.set(x, 0, zCenter);

    const bodyMat = this.mats.trainColors[(this.waveIndex + laneIdx) % this.mats.trainColors.length];

    // 主车厢
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.04, TRAIN_H - 0.25, TRAIN_LEN), bodyMat);
    body.position.y = (TRAIN_H - 0.25) / 2 + 0.15;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 奶油白圆润车顶
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, TRAIN_LEN - 0.2), this.mats.trainRoof);
    roof.position.y = TRAIN_H - 0.05;
    roof.receiveShadow = true;
    group.add(roof);

    // 车头风挡玻璃（朝向 +Z 迎面方向）
    const frontZ = TRAIN_LEN / 2 + 0.02;
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.95), this.mats.trainGlass);
    windshield.position.set(0, 1.85, frontZ);
    group.add(windshield);

    // 奶油腰线装饰带
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.32, TRAIN_LEN + 0.03), this.mats.trainRoof);
    stripe.position.y = 1.05;
    group.add(stripe);

    // 两侧亮黄发光车大灯
    [-0.62, 0.62].forEach((hx) => {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 14), this.mats.headlight);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(hx, 0.68, frontZ);
      group.add(lamp);
    });

    // 车顶可爱双猫耳铭牌
    [-0.52, 0.52].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 4), bodyMat);
      ear.position.set(ex, TRAIN_H + 0.2, frontZ - 0.4);
      ear.rotation.y = Math.PI / 4;
      group.add(ear);
    });

    // 若带登顶斜坡跳板：在车头前方 (+Z) 衔接一块斜率顺滑的黄色登顶踏板！
    if (hasRamp) {
      const rampLen = Math.hypot(RAMP_LEN, TRAIN_H);
      const angle = Math.atan2(TRAIN_H, RAMP_LEN);
      const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.18, rampLen), this.mats.rampYellow);
      rampMesh.position.set(0, TRAIN_H / 2 - 0.05, TRAIN_LEN / 2 + RAMP_LEN / 2);
      rampMesh.rotation.x = angle;
      rampMesh.castShadow = true;
      rampMesh.receiveShadow = true;
      group.add(rampMesh);
    }

    this.obstacleGroup.add(group);
    this.obstacles.push({
      mesh: group,
      laneIdx,
      kind: 'train',
      hasRamp,
      extraSpeed: isMoving && !hasRamp ? 9.5 : 0, // 迎面缓缓驶来的动态列车！
    });
  }

  _createLowBarrier3D(laneIdx, zCenter) {
    const g = new THREE.Group();
    g.position.set(LANES[laneIdx], 0, zCenter);

    [-0.85, 0.85].forEach((px) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.15, 10), this.mats.poleMetal);
      leg.position.set(px, 0.57, 0);
      leg.castShadow = true;
      g.add(leg);
    });

    // 红白相间立体警示横挡板
    for (let i = -2; i <= 2; i++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.46, 0.22),
        i % 2 === 0 ? this.mats.barrierRed : this.mats.barrierWhite
      );
      seg.position.set(i * 0.38, 0.84, 0);
      seg.castShadow = true;
      g.add(seg);
    }

    this.obstacleGroup.add(g);
    this.obstacles.push({ mesh: g, laneIdx, kind: 'low', extraSpeed: 0 });
  }

  _createHighGate3D(laneIdx, zCenter) {
    const g = new THREE.Group();
    g.position.set(LANES[laneIdx], 0, zCenter);

    [-0.95, 0.95].forEach((px) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.95, 10), this.mats.poleMetal);
      leg.position.set(px, 1.47, 0);
      leg.castShadow = true;
      g.add(leg);
    });

    // 上半截横梁挡板（底部悬空 1.32 米供液化猫饼滑铲钻过！）
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.38, 0.26), this.mats.highBoard);
    board.position.set(0, 2.15, 0);
    board.castShadow = true;
    g.add(board);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.29), this.mats.rampYellow);
    stripe.position.set(0, 1.66, 0);
    g.add(stripe);

    this.obstacleGroup.add(g);
    this.obstacles.push({ mesh: g, laneIdx, kind: 'high', extraSpeed: 0 });
  }

  _spawnCoinStrip(laneIdx, zStart, count, yHeight) {
    for (let i = 0; i < count; i++) {
      this._addSingleCoin(LANES[laneIdx], yHeight, zStart - i * 2.1);
    }
  }

  _spawnJumpArcCoins(laneIdx, zCenter, baseY) {
    const arc = [
      [3.6, 0.9],
      [1.8, 2.15],
      [0, 2.68],
      [-1.8, 2.15],
      [-3.6, 0.9],
    ];
    for (const [dz, dy] of arc) {
      this._addSingleCoin(LANES[laneIdx], baseY + dy, zCenter + dz);
    }
  }

  _addSingleCoin(x, y, z) {
    const m = new THREE.Mesh(this.geos.coin, this.mats.coinGold);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    m.castShadow = true;
    this.coinGroup.add(m);
    this.coins.push({ mesh: m, kind: 'snack', collected: false });
  }

  _createPowerup3D(laneIdx, z, y, kind) {
    const g = new THREE.Group();
    g.position.set(LANES[laneIdx], y, z);

    if (kind === 'jetpack') {
      [-0.2, 0.2].forEach((tx) => {
        const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.45, 8, 12), this.mats.jetCyan);
        tank.position.x = tx;
        g.add(tank);
      });
    } else if (kind === 'magnet') {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.12, 12, 20, Math.PI), this.mats.magnetRed);
      g.add(arch);
    } else {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 1.1), this.mats.jetCyan);
      deck.rotation.x = 0.35;
      g.add(deck);
    }

    // 外围发光金环，一眼识别高级道具
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.04, 10, 24),
      this.mats.headlight
    );
    g.add(halo);

    this.coinGroup.add(g);
    this.coins.push({ mesh: g, kind, collected: false });
  }

  _spawnBurst(x, y, z, hexColor, count = 12) {
    const mat = new THREE.MeshBasicMaterial({ color: hexColor });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.geos.particle, mat);
      m.position.set(x, y, z);
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const sp = 2.5 + Math.random() * 4.5;
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * sp,
        vy: 1.5 + Math.random() * 4.5,
        vz: Math.sin(a) * sp,
        life: 0.45 + Math.random() * 0.2,
      });
    }
  }

  // ============ 每帧 3D 物理步进与骨骼相机同步 ============
  update(dt, callbacks = {}) {
    this.elapsed += dt;
    this._updateParticles(dt);

    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 2.5);

    // 主菜单待机：3D 胖胖面向镜头开心呼吸晃脑袋摇尾巴！
    if (this.state === 'ready') {
      this.cat.updateCommon(dt, this.elapsed, { copterActive: false, tailSpeed: 5 });
      this.cat.root.position.set(0, Math.abs(Math.sin(this.elapsed * 2.6)) * 0.06, 0);
      this.cat.root.rotation.y = Math.sin(this.elapsed * 1.4) * 0.22;
      this.cat.headGroup.rotation.z = Math.sin(this.elapsed * 2.1) * 0.09;
      this.cat.armL.rotation.x = -0.35 + Math.sin(this.elapsed * 5) * 0.25;
      this.cat.armR.rotation.x = 0.2;
      this.cat.legL.rotation.x = 0;
      this.cat.legR.rotation.x = 0;
      this.blobShadow.position.set(0, 0.02, 0);
      this.blobShadow.scale.setScalar(1);
      return;
    }

    if (this.state === 'crashed') {
      this.cat.updateCommon(dt, this.elapsed, { copterActive: false, tailSpeed: 2 });
      // 撞晕后仰坐在地
      this.cat.poseGroup.rotation.x += (0.55 - this.cat.poseGroup.rotation.x) * Math.min(1, dt * 8);
      if (this.camShake > 0) {
        this.camera.position.x += (Math.random() - 0.5) * this.camShake * 0.4;
      }
      return;
    }

    if (this.state !== 'playing') return;

    // 1. 推进速度与里程得分
    this.speed = Math.min(this.maxSpeed, this.speed + 0.34 * dt);
    const effectiveSpeed = this.jetpackTimer > 0 ? this.speed * 1.45 : this.speed;
    const dz = effectiveSpeed * dt;

    this.distAcc += dz * 0.85;
    if (this.distAcc >= 1) {
      const add = Math.floor(this.distAcc);
      this.score += add;
      this.distAcc -= add;
    }

    // 随分数平滑变换天空昼夜光照氛围
    this._updateAtmosphere();

    // 2. 地面街区无限循环流转
    const totalSpan = 13 * 14;
    for (const seg of this.scrollingSegments) {
      seg.position.z += dz;
      if (seg.position.z > 24) {
        seg.position.z -= totalSpan;
      }
    }
    for (const cg of this.skyClouds) {
      cg.position.z += dz * 0.22;
      if (cg.position.z > 18) cg.position.z -= 150;
    }

    // 3. 定时在远方生成新障碍波次（喷气背包飞行期间在云端铺满三排彩虹金币！）
    this.waveDist -= dz;
    if (this.waveDist <= 0) {
      if (this.jetpackTimer > 1.2) {
        [0, 1, 2].forEach((l) => this._spawnCoinStrip(l, -95, 6, JETPACK_ALT + 0.6));
        this.waveDist = 16;
      } else {
        this._spawnWave(-105);
        this.waveDist = 27 + (this.speed - 21.5) * 0.45;
      }
    }

    // 4. 玩家横向变道与车顶/喷气高空垂直动力学
    const targetX = LANES[this.laneIdx];
    this.posX += (targetX - this.posX) * Math.min(1, dt * 15);
    this.leanRoll += ((targetX - this.posX) * -0.18 - this.leanRoll) * Math.min(1, dt * 14);

    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.snackComboTimer > 0) {
      this.snackComboTimer -= dt;
      if (this.snackComboTimer <= 0) this.snackCombo = 0;
    }

    // 计算当前脚下是否有电车斜坡或车顶支撑！
    let supportY = 0;
    for (const ob of this.obstacles) {
      if (ob.kind !== 'train') continue;
      if (Math.abs(LANES[ob.laneIdx] - this.posX) > 0.92) continue;
      const relZ = -ob.mesh.position.z; // ob.z 越接近 0 表示车中心就在玩家脚下
      const halfL = TRAIN_LEN / 2;

      // 在车厢正上方
      if (Math.abs(ob.mesh.position.z) <= halfL + 0.3 && this.posY >= TRAIN_H - 0.55) {
        supportY = Math.max(supportY, TRAIN_H);
      }
      // 在车头登顶斜坡上 (+Z 端：ob.z 从 -(halfL + RAMP_LEN) 到 -halfL)
      if (ob.hasRamp) {
        const rampFrontZ = ob.mesh.position.z + halfL + RAMP_LEN;
        const rampTopZ = ob.mesh.position.z + halfL;
        if (rampFrontZ >= -0.3 && rampTopZ <= 0.3) {
          const t = Math.max(0, Math.min(1, rampFrontZ / RAMP_LEN));
          supportY = Math.max(supportY, t * TRAIN_H);
        }
      }
    }
    this.groundY = supportY;

    if (this.jetpackTimer > 0) {
      this.jetpackTimer = Math.max(0, this.jetpackTimer - dt);
      this.posY += (JETPACK_ALT - this.posY) * Math.min(1, dt * 7);
      this.vy = 0;
      this.slideTimer = 0;
      // 喷气背包尾焰粒子
      if (Math.random() < 0.75) {
        this._spawnBurst(this.posX, this.posY + 0.5, 0.7, 0xff922b, 2);
      }
      if (this.jetpackTimer === 0) {
        this.invincibleTimer = 1.3; // 降落保护无敌缓冲
      }
    } else {
      if (this.posY > this.groundY || this.vy > 0) {
        this.posY += this.vy * dt;
        this.vy -= 36.5 * dt;
        if (this.posY <= this.groundY) {
          this.posY = this.groundY;
          this.vy = 0;
          this.isJumping = false;
          this.flipProgress = 0;
        }
      } else {
        this.posY = this.groundY;
      }
    }

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }

    // 5. 更新 3D 胖胖骨骼奔跑/空翻/滑铲/冲浪姿态！
    this.cat.root.position.set(this.posX, this.posY + (this.hasHoverboard ? 0.14 : 0), 0);
    // 背对镜头向 -Z 狂奔 (rotation.y = Math.PI)
    const targetYaw = Math.PI + (this.hasHoverboard ? 0.32 : 0);
    this.cat.root.rotation.y += (targetYaw - this.cat.root.rotation.y) * Math.min(1, dt * 12);
    this.cat.root.rotation.z = this.leanRoll;

    this.cat.boardGroup.visible = this.hasHoverboard && this.jetpackTimer <= 0;
    this.cat.jetpackGroup.visible = this.jetpackTimer > 0;

    // 挡伤后无敌闪烁提示
    this.cat.poseGroup.visible =
      this.invincibleTimer <= 0 || Math.floor(this.elapsed * 20) % 2 === 0;

    const isSliding = this.slideTimer > 0 && this.posY <= this.groundY + 0.2;
    if (isSliding) {
      // 液化扁平猫饼滑铲姿态
      this.cat.poseGroup.scale.set(1.34, 0.48, 1.25);
      this.cat.poseGroup.rotation.x = -0.35;
    } else {
      this.cat.poseGroup.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 16));
      if (this.flipProgress > 0) {
        this.flipProgress += dt * 2.4;
        if (this.flipProgress >= 1) {
          this.flipProgress = 0;
          this.cat.poseGroup.rotation.x = 0;
        } else {
          // 360° 空中前空翻！
          this.cat.poseGroup.rotation.x = -this.flipProgress * Math.PI * 2;
        }
      } else if (this.jetpackTimer > 0) {
        this.cat.poseGroup.rotation.x = 0.85; // 像超人一样前倾平飞！
      } else {
        this.cat.poseGroup.rotation.x = 0.1;
      }
    }

    // 四肢狂奔摆臂蹬腿动画（脚底粉红肉垫交替扬起！）
    const stride = this.elapsed * (effectiveSpeed * 0.82);
    if (this.jetpackTimer > 0) {
      this.cat.armL.rotation.x = -2.5;
      this.cat.armR.rotation.x = -2.5;
      this.cat.legL.rotation.x = 0.35;
      this.cat.legR.rotation.x = 0.35;
    } else if (this.hasHoverboard) {
      this.cat.armL.rotation.x = -0.4;
      this.cat.armR.rotation.x = 0.4;
      this.cat.legL.rotation.x = -0.15;
      this.cat.legR.rotation.x = 0.15;
    } else if (!this.isJumping && !isSliding) {
      this.cat.legL.rotation.x = Math.sin(stride) * 0.95;
      this.cat.legR.rotation.x = Math.sin(stride + Math.PI) * 0.95;
      this.cat.armL.rotation.x = Math.sin(stride + Math.PI) * 0.75;
      this.cat.armR.rotation.x = Math.sin(stride) * 0.75;
      this.cat.poseGroup.position.y = Math.abs(Math.sin(stride)) * 0.14;
    } else {
      this.cat.poseGroup.position.y = 0;
    }

    this.cat.headGroup.rotation.set(0, 0, 0);
    this.cat.updateCommon(dt, this.elapsed, {
      copterActive: false,
      capeFlutter: 1.4,
      tailSpeed: 10,
    });

    // 脚下接地投影跟随
    this.blobShadow.position.set(this.posX, this.groundY + 0.03, 0);
    const hDiff = Math.max(0, this.posY - this.groundY);
    this.blobShadow.scale.setScalar(Math.max(0.28, 1 - hDiff * 0.11));

    // 6. 动态 3D 追尾摄像机平滑跟随 + 冲刺广角 FOV！
    const targetCamX = this.posX * 0.56;
    const targetCamY = 4.15 + this.posY * 0.65;
    const targetCamZ = this.jetpackTimer > 0 ? 8.4 : 7.2;
    this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, dt * 8);
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, dt * 7);
    this.camera.position.z += (targetCamZ - this.camera.position.z) * Math.min(1, dt * 6);

    const targetFov = this.jetpackTimer > 0 ? 66 : 56 + (this.speed - 21.5) * 0.35;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5);
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.posX * 0.35, 1.4 + this.posY * 0.55, -7.5);

    // 7. 金币与 3D 道具旋转、磁铁吸引及拾取
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.mesh.position.z += dz;
      c.mesh.rotation.z += dt * 3.5;
      c.mesh.rotation.y += dt * 2.5;

      // 🧲 磁铁自动吸拢三条轨道上的金币
      if (!c.collected && c.kind === 'snack' && this.magnetTimer > 0 && c.mesh.position.z > -20 && c.mesh.position.z < 2) {
        c.mesh.position.x += (this.posX - c.mesh.position.x) * Math.min(1, dt * 13);
        c.mesh.position.y += (this.posY + 1.0 - c.mesh.position.y) * Math.min(1, dt * 13);
      }

      if (
        !c.collected &&
        Math.abs(c.mesh.position.z) < 1.15 &&
        Math.abs(c.mesh.position.x - this.posX) < 1.05 &&
        Math.abs(c.mesh.position.y - (this.posY + 1.0)) < 1.45
      ) {
        c.collected = true;
        this._handlePickup(c, callbacks);
      }

      if (c.collected || c.mesh.position.z > 9) {
        this.coinGroup.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }

    // 8. 3D 障碍物移动与精确三维碰撞检测
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const ob = this.obstacles[i];
      ob.mesh.position.z += (effectiveSpeed + ob.extraSpeed) * dt;

      if (
        this.jetpackTimer <= 0 &&
        this.invincibleTimer <= 0 &&
        Math.abs(LANES[ob.laneIdx] - this.posX) < 0.85
      ) {
        let hit = false;
        const z = ob.mesh.position.z;

        if (ob.kind === 'low') {
          if (Math.abs(z) < 0.65 && this.posY < 1.05) hit = true;
        } else if (ob.kind === 'high') {
          if (Math.abs(z) < 0.65 && !(isSliding || this.posY > 2.95)) hit = true;
        } else if (ob.kind === 'train') {
          const halfL = TRAIN_LEN / 2;
          // 若带登顶斜坡或者玩家已在车顶高度 (>= TRAIN_H - 0.5)，安全通行！否则正面或侧面撞上车厢！
          if (!ob.hasRamp && Math.abs(z) < halfL + 0.35 && this.posY < TRAIN_H - 0.5) {
            hit = true;
          }
        }

        if (hit) {
          if (this.hasHoverboard) {
            // 🛹 3D 悬浮滑板炸碎障碍物免死救驾！
            this.hasHoverboard = false;
            this.boardCharge = 0;
            this.invincibleTimer = 1.4;
            this.camShake = 1.2;
            sound.playShieldSave();
            this._spawnBurst(this.posX, this.posY + 1.1, -0.5, 0x38b6ff, 22);
            if (callbacks.onBanner) callbacks.onBanner('🛹 鱼骨滑板震碎路障救驾！', 'mint');
            this.obstacleGroup.remove(ob.mesh);
            this.obstacles.splice(i, 1);
            continue;
          } else {
            this.state = 'crashed';
            this.cat.poseGroup.visible = true;
            this.camShake = 1.6;
            sound.playCrash();
            this._spawnBurst(this.posX, this.posY + 1.2, 0, 0xffd166, 18);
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

  _handlePickup(c, callbacks) {
    if (c.kind === 'jetpack') {
      this.jetpackTimer = 6.5;
      sound.playPowerUp(true);
      this._spawnBurst(this.posX, this.posY + 1.1, 0, 0x38d9a9, 18);
      if (callbacks.onBanner) callbacks.onBanner('🚀 猫薄荷喷气背包 · 飞跃云端！', 'gold');
    } else if (c.kind === 'magnet') {
      this.magnetTimer = 8.0;
      sound.playPowerUp(false);
      this._spawnBurst(this.posX, this.posY + 1.1, 0, 0xff6b6b, 16);
      if (callbacks.onBanner) callbacks.onBanner('🧲 吸铁石开启 · 三道金币全吸！', 'gold');
    } else if (c.kind === 'board') {
      this.hasHoverboard = true;
      this.boardCharge = this.boardChargeTarget;
      sound.playPowerUp(false);
      this._spawnBurst(this.posX, this.posY + 1.0, 0, 0x38b6ff, 16);
      if (callbacks.onBanner) callbacks.onBanner('🛹 鱼骨悬浮滑板护体！', 'mint');
    } else {
      this.snacksTotal++;
      this.score += 5;
      this.snackCombo++;
      this.snackComboTimer = 1.1;
      sound.playSnack(this.snackCombo);
      this._spawnBurst(c.mesh.position.x, c.mesh.position.y, 0, 0xffdf5d, 5);

      if (!this.hasHoverboard) {
        this.boardCharge++;
        if (this.boardCharge >= this.boardChargeTarget) {
          this.hasHoverboard = true;
          this.boardCharge = this.boardChargeTarget;
          sound.playPowerUp(false);
          if (callbacks.onBanner) callbacks.onBanner('🛹 集满 10 冻干 · 滑板护盾激活！', 'mint');
        }
      }
      if (callbacks.onCoinPop) callbacks.onCoinPop();
    }
  }

  _updateAtmosphere() {
    // 0 ~ 500 晴朗暖阳蓝天；500 ~ 1100 浪漫橘粉晚霞；1100+ 梦幻深蓝星夜
    let skyHex = 0x8fd8f8;
    let fogHex = 0xb8e6fa;
    if (this.score >= 1100) {
      skyHex = 0x1b2b44;
      fogHex = 0x283e5e;
    } else if (this.score >= 500) {
      skyHex = 0xf4976c;
      fogHex = 0xfbe0b8;
    }
    this.scene.background.lerp(new THREE.Color(skyHex), 0.02);
    this.scene.fog.color.lerp(new THREE.Color(fogHex), 0.02);
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fxGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 12 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.1, p.life * 2));
    }
  }

  onResize(aspect) {
    // 窄竖屏手机自动适当增大垂直视野或拉远一点相机，确保左中右三条跑道在手机全屏下全部清晰宽敞！
    this.camera.aspect = aspect;
    if (aspect < 0.72) {
      this.baseFov = 66;
    } else {
      this.baseFov = 55;
    }
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }
}
