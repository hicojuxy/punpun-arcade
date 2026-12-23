// 飞天大胖胖 3D 重置版 — 真 Three.js 3D 微缩风车热气球小镇 (Diorama) 与立体麻绳猫抓柱引擎

import * as THREE from './vendor/three.module.min.js';
import { PunpunCat3D } from './cat3d.js?v=4';
import { sound } from './audio.js?v=4';

const FLOOR_Y = -4.8;
const CEIL_Y = 5.4;
const CAT_X = -2.2;
const PIPE_R = 0.92;
const CAT_HIT_R = 0.68;

export class Flappy3DWorld {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x97dff8);
    this.scene.fog = new THREE.FogExp2(0xc7eefc, 0.016);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.2, 120);
    this.camera.position.set(0, 0.4, 15.2);
    this.camera.lookAt(0, 0.2, 0);

    this._setupLights();
    this._setupMaterials();
    this._buildDioramaBackdrop();

    this.cat = new PunpunCat3D();
    this.cat.root.scale.setScalar(0.76);
    this.scene.add(this.cat.root);

    // 纸箱护盾激活时的立体半透明能量泡泡球
    this.shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.48, 24, 20),
      new THREE.MeshStandardMaterial({
        color: 0x63e6be,
        emissive: 0x20c997,
        emissiveIntensity: 0.3,
        transparent: true,
        opacity: 0.26,
        roughness: 0.15,
      })
    );
    this.shieldBubble.position.y = 1.1;
    this.shieldBubble.visible = false;
    this.cat.root.add(this.shieldBubble);

    this.pipeGroup = new THREE.Group();
    this.itemGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.pipeGroup, this.itemGroup, this.fxGroup);

    this.reset();
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xfffcf2, 0x74c686, 1.3);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d0, 1.7);
    sun.position.set(9, 18, 13);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xffb86c, 0.75);
    rim.position.set(-10, 4, -8);
    this.scene.add(rim);
  }

  _setupMaterials() {
    this.mats = {
      sisal: new THREE.MeshStandardMaterial({ color: 0xd9b37c, roughness: 0.78 }),
      sisalRope: new THREE.MeshStandardMaterial({ color: 0xc2985e, roughness: 0.82 }),
      sisalMoving: new THREE.MeshStandardMaterial({ color: 0x69b894, roughness: 0.62 }),
      capCream: new THREE.MeshStandardMaterial({ color: 0xfff7e6, roughness: 0.42 }),
      capGold: new THREE.MeshStandardMaterial({
        color: 0xffcf40,
        emissive: 0x553300,
        emissiveIntensity: 0.25,
        roughness: 0.25,
        metalness: 0.48,
      }),
      capPaw: new THREE.MeshStandardMaterial({ color: 0xff8fa3, roughness: 0.45 }),
      cheese: new THREE.MeshStandardMaterial({
        color: 0xffd447,
        emissive: 0x553800,
        emissiveIntensity: 0.25,
        roughness: 0.3,
      }),
      royalCan: new THREE.MeshStandardMaterial({
        color: 0xff595e,
        emissive: 0x441111,
        roughness: 0.25,
        metalness: 0.35,
      }),
      puffWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }),
    };
  }

  // 构建治愈系 3D 微缩玩具小镇背景（草坡、木栅栏、旋转荷兰风车、彩色热气球、棉花糖 3D 云团）
  _buildDioramaBackdrop() {
    this.bgGroup = new THREE.Group();
    this.scene.add(this.bgGroup);

    // 1. 近景立体草地走廊与白色小木栅栏
    const meadow = new THREE.Mesh(
      new THREE.BoxGeometry(64, 3.2, 7.5),
      new THREE.MeshStandardMaterial({ color: 0x69c478, roughness: 0.78 })
    );
    meadow.position.set(0, FLOOR_Y - 1.6, -0.5);
    meadow.receiveShadow = true;
    this.bgGroup.add(meadow);

    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(64, 4, 7.3),
      new THREE.MeshStandardMaterial({ color: 0xc89d6c, roughness: 0.85 })
    );
    soil.position.set(0, FLOOR_Y - 4.2, -0.5);
    this.bgGroup.add(soil);

    // 循环滚动的近景小木栅栏柱
    this.fencePosts = [];
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.5 });
    const railBar = new THREE.Mesh(new THREE.BoxGeometry(56, 0.14, 0.1), fenceMat);
    railBar.position.set(0, FLOOR_Y + 0.45, -2.4);
    this.bgGroup.add(railBar);

    for (let i = 0; i < 24; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.82, 0.14), fenceMat);
      post.position.set(-24 + i * 2.1, FLOOR_Y + 0.4, -2.4);
      this.bgGroup.add(post);
      this.fencePosts.push(post);
    }

    // 2. 远景连绵柔和青翠圆山丘、童话小木屋与旋转风车 (Z = -8 ~ -15)
    this.farProps = [];
    const hillColors = [0x8ce09a, 0x74d188, 0x9be7a8];
    const houseColors = [0xffb5a7, 0xffd166, 0xa8dadc, 0xffcad4];

    for (let i = 0; i < 7; i++) {
      const unit = new THREE.Group();
      unit.position.set(-24 + i * 8.5, FLOOR_Y - 0.6, -9.5 - (i % 2) * 2.5);

      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(4.6, 22, 16),
        new THREE.MeshStandardMaterial({ color: hillColors[i % 3], roughness: 0.85 })
      );
      hill.scale.set(1.35, 0.72, 0.8);
      hill.position.y = -0.8;
      unit.add(hill);

      if (i % 2 === 0) {
        // 3D 旋转四叶小风车塔
        const tower = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.85, 2.8, 12),
          new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.6 })
        );
        tower.position.y = 2.6;
        unit.add(tower);

        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(0.7, 0.9, 12),
          new THREE.MeshStandardMaterial({ color: 0xe05a47, roughness: 0.5 })
        );
        cap.position.y = 4.4;
        unit.add(cap);

        const blades = new THREE.Group();
        blades.position.set(0, 3.6, 0.65);
        for (let b = 0; b < 4; b++) {
          const arm = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 2.5, 0.06),
            new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.4 })
          );
          arm.rotation.z = (b * Math.PI) / 2;
          blades.add(arm);
        }
        unit.add(blades);
        unit.userData.windmill = blades;
      } else {
        // 3D 童话尖顶小屋 + 球形小树
        const cottage = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 1.4, 1.4),
          new THREE.MeshStandardMaterial({ color: houseColors[i % 4], roughness: 0.6 })
        );
        cottage.position.y = 1.9;
        unit.add(cottage);

        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(1.35, 1.1, 4),
          new THREE.MeshStandardMaterial({ color: 0xd9534f, roughness: 0.55 })
        );
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 3.15;
        unit.add(roof);
      }

      this.bgGroup.add(unit);
      this.farProps.push(unit);
    }

    // 3. 远空飘浮的 3D 彩色热气球与蓬松棉花糖立体云团
    this.clouds = [];
    for (let i = 0; i < 7; i++) {
      const cg = new THREE.Group();
      [
        [0, 0, 0, 1.05],
        [-0.85, -0.18, 0.15, 0.75],
        [0.88, -0.15, -0.1, 0.8],
      ].forEach(([x, y, z, r]) => {
        const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 14), this.mats.puffWhite);
        s.position.set(x, y, z);
        cg.add(s);
      });
      cg.position.set(-18 + i * 6.5, 2.2 + (i % 3) * 1.45, -6.5 - (i % 2) * 3);
      this.bgGroup.add(cg);
      this.clouds.push(cg);
    }

    this.balloons = [];
    const balloonColors = [0xff6b6b, 0xffd166, 0x4dabf7];
    for (let i = 0; i < 3; i++) {
      const bg = new THREE.Group();
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 18, 16),
        new THREE.MeshStandardMaterial({ color: balloonColors[i], roughness: 0.42 })
      );
      dome.scale.set(1, 1.18, 1);
      bg.add(dome);

      const basket = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.36, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x9c6b43, roughness: 0.7 })
      );
      basket.position.y = -1.45;
      bg.add(basket);

      bg.position.set(-10 + i * 11, 2.5 + i * 0.9, -11 - i * 1.5);
      this.bgGroup.add(bg);
      this.balloons.push(bg);
    }
  }

  reset() {
    this.state = 'ready'; // 'ready' | 'playing' | 'paused' | 'crashed'
    this.score = 0;
    this.snacksTotal = 0;
    this.perfectStreak = 0;
    this.elapsed = 0;

    this.catY = 0.5;
    this.catVy = 0;
    this.pitchAngle = 0;
    this.flapBounce = 0;

    this.shieldCharge = 0;
    this.shieldChargeTarget = 5;
    this.hasShield = false;
    this.invincibleTimer = 0;
    this.boostPipesLeft = 0;
    this.camShake = 0;

    this.pipeIndex = 0;
    this.spawnTimer = 0;

    while (this.pipeGroup.children.length) this.pipeGroup.remove(this.pipeGroup.children[0]);
    while (this.itemGroup.children.length) this.itemGroup.remove(this.itemGroup.children[0]);
    while (this.fxGroup.children.length) this.fxGroup.remove(this.fxGroup.children[0]);

    this.pipes = [];
    this.items = [];
    this.particles = [];

    this.cat.poseGroup.visible = true;
    this.cat.poseGroup.scale.set(1, 1, 1);
    this.cat.poseGroup.rotation.set(0, 0, 0);
    this.cat.boardGroup.visible = false;
    this.cat.jetpackGroup.visible = false;
    this.cat.helmetGroup.visible = false;
    this.cat.copterGroup.visible = true;
    this.shieldBubble.visible = false;

    this.cat.root.position.set(CAT_X * 0.4, 0.2, 0);
    this.cat.root.rotation.set(0, 0.65, 0); // 待机微侧脸面向玩家展示琥珀大眼
  }

  flap() {
    if (this.state === 'crashed') return;
    if (this.state === 'paused') {
      this.state = 'playing';
      sound.playFlap();
      return;
    }
    if (this.state === 'ready') {
      this.state = 'playing';
      this.catY = 0.5;
      this._spawnPipePair(10.5);
      this._spawnPipePair(16.7);
    }

    if (this.boostPipesLeft > 0) return;

    this.catVy = 8.4;
    this.flapBounce = 0.26;
    sound.playFlap();

    // 喷出 3 颗蓬松的 3D 棉花糖小气云球！
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.18 + Math.random() * 0.1, 10, 10), this.mats.puffWhite);
      m.position.set(CAT_X - 0.55, this.catY + 0.5 + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3);
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: -2.2 - Math.random() * 1.5,
        vy: -0.8 - Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 1.2,
        gravity: 0,
        life: 0.42,
      });
    }
  }

  _spawnPipePair(xPos) {
    this.pipeIndex++;
    const gapH = Math.max(3.25, 4.15 - this.score * 0.015);
    const minY = FLOOR_Y + 1.5 + gapH / 2;
    const maxY = CEIL_Y - 1.5 - gapH / 2;

    let gapY = minY + Math.random() * (maxY - minY);
    if (this.pipes.length > 0) {
      const prev = this.pipes[this.pipes.length - 1].baseGapY;
      gapY = Math.max(minY, Math.min(maxY, Math.max(prev - 3.1, Math.min(prev + 3.1, gapY))));
    }

    const isMoving = this.score >= 12 && this.pipeIndex % 3 === 0;
    const isGolden = this.pipeIndex > 4 && this.pipeIndex % 9 === 0;

    const pairGroup = new THREE.Group();
    pairGroup.position.set(xPos, gapY, 0);

    const cylMat = isMoving ? this.mats.sisalMoving : this.mats.sisal;
    const capMat = isGolden ? this.mats.capGold : this.mats.capCream;

    // 上下两根 3D 立体剑麻猫抓板巨柱 + 麻绳纹理圆环 + 厚圆木软垫平台盖帽
    const postLen = 12;
    [-1, 1].forEach((dir) => {
      // dir = 1 为上方倒悬柱，dir = -1 为下方直立柱
      const post = new THREE.Group();
      const edgeY = dir * (gapH / 2);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(PIPE_R, PIPE_R, postLen, 24), cylMat);
      trunk.position.y = edgeY + dir * (postLen / 2 + 0.24);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      post.add(trunk);

      // 立体凸起麻绳纹理环
      for (let rIdx = 1; rIdx <= 6; rIdx++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(PIPE_R + 0.025, 0.055, 8, 22),
          this.mats.sisalRope
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = edgeY + dir * (0.4 + rIdx * 0.72);
        post.add(ring);
      }

      // 柱口原木软垫圆台盖帽
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(PIPE_R + 0.22, PIPE_R + 0.22, 0.48, 26), capMat);
      cap.position.y = edgeY + dir * 0.24;
      cap.castShadow = true;
      post.add(cap);

      // 盖帽正面立体粉红猫爪徽章
      const pawBadge = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), this.mats.capPaw);
      pawBadge.scale.set(1.1, 0.85, 0.45);
      pawBadge.position.set(0, edgeY + dir * 0.24, PIPE_R + 0.21);
      post.add(pawBadge);

      pairGroup.add(post);
    });

    this.pipeGroup.add(pairGroup);
    this.pipes.push({
      mesh: pairGroup,
      baseGapY: gapY,
      gapY,
      gapH,
      isMoving,
      moveAmp: isMoving ? 0.88 : 0,
      movePhase: Math.random() * Math.PI * 2,
      isGolden,
      passed: false,
    });

    // 在管道之间投放 3D 旋转芝士冻干或罕见 🚀 皇家金罐头
    if (this.pipeIndex % 14 === 7 && this.boostPipesLeft <= 0) {
      const can = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.46, 18), this.mats.royalCan);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 18), this.mats.capGold);
      lid.position.y = 0.24;
      can.add(body, lid);
      can.position.set(xPos + 3.1, gapY, 0);
      this.itemGroup.add(can);
      this.items.push({ mesh: can, baseY: gapY, kind: 'boost', collected: false });
    } else if (this.pipeIndex % 2 === 1) {
      const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), this.mats.cheese);
      const cy = Math.max(minY - 0.3, Math.min(maxY + 0.3, gapY + (Math.random() - 0.5) * 1.6));
      cheese.position.set(xPos + 3.1, cy, 0);
      cheese.castShadow = true;
      this.itemGroup.add(cheese);
      this.items.push({ mesh: cheese, baseY: cy, kind: 'snack', collected: false });
    }
  }

  _spawnStarExplosion(x, y, hexColor, count = 14) {
    const mat = new THREE.MeshBasicMaterial({ color: hexColor });
    const geo = new THREE.OctahedronGeometry(0.18, 0);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, 0.3);
      const a = (Math.PI * 2 * i) / count;
      const sp = 2.6 + Math.random() * 3.6;
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: (Math.random() - 0.5) * 2.5,
        gravity: 7,
        life: 0.52,
      });
    }
  }

  update(dt, callbacks = {}) {
    this.elapsed += dt;
    this._updateParticles(dt);

    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 3);

    // 远景小风车叶片始终悠闲旋转、热气球轻柔上下飘浮
    for (const unit of this.farProps) {
      if (unit.userData.windmill) {
        unit.userData.windmill.rotation.z -= dt * 1.1;
      }
    }
    this.balloons.forEach((b, idx) => {
      b.position.y = 2.5 + idx * 0.9 + Math.sin(this.elapsed * 1.5 + idx) * 0.32;
    });

    if (this.state === 'ready') {
      this.cat.updateCommon(dt, this.elapsed, { copterActive: true, copterSpeed: 24, tailSpeed: 5 });
      const hoverY = 0.2 + Math.sin(this.elapsed * 3.4) * 0.32;
      this.cat.root.position.set(CAT_X * 0.35, hoverY, 0);
      this.cat.root.rotation.y = 0.62 + Math.sin(this.elapsed * 1.6) * 0.14;
      this.cat.armL.rotation.x = Math.sin(this.elapsed * 5) * 0.35;
      this.cat.armR.rotation.x = -Math.sin(this.elapsed * 5) * 0.35;
      this._scrollBackdrop(2.2 * dt);
      return;
    }

    if (this.state === 'crashed') {
      this.cat.updateCommon(dt, this.elapsed, { copterActive: true, copterSpeed: 3, tailSpeed: 2 });
      if (this.catY > FLOOR_Y + 0.1) {
        this.catVy -= 28 * dt;
        this.catY = Math.max(FLOOR_Y + 0.05, this.catY + this.catVy * dt);
        this.cat.root.position.y = this.catY - 0.55;
        this.cat.poseGroup.rotation.z -= dt * 5;
      }
      return;
    }

    if (this.state !== 'playing') return;

    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);

    const baseSpd = Math.min(6.4, 4.45 + this.score * 0.032);
    const speed = this.boostPipesLeft > 0 ? baseSpd * 2.3 : baseSpd;
    const dx = speed * dt;

    this._scrollBackdrop(dx);
    this._updateAtmosphere();

    // 1. 3D 胖胖飞行物理与竹蜻蜓姿态
    this.cat.root.position.x += (CAT_X - this.cat.root.position.x) * Math.min(1, dt * 8);
    // 侧身向右飞并微微偏向镜头 22°，立体展现胖胖的包子脸与双琥珀大眼！
    this.cat.root.rotation.y += (Math.PI * 0.38 - this.cat.root.rotation.y) * Math.min(1, dt * 10);

    if (this.boostPipesLeft > 0) {
      const nextP = this.pipes.find((p) => !p.passed && p.mesh.position.x > CAT_X - 0.8);
      const aimY = nextP ? nextP.gapY : 0.4;
      this.catY += (aimY - this.catY) * Math.min(1, dt * 11);
      this.catVy = 0;
      this.pitchAngle = 0;
      if (Math.random() < 0.8) {
        this._spawnStarExplosion(CAT_X - 0.6, this.catY, 0xffd166, 2);
      }
    } else {
      this.catVy = Math.max(-11.5, this.catVy - 21.5 * dt);
      this.catY += this.catVy * dt;
      if (this.catY > CEIL_Y - 0.6) {
        this.catY = CEIL_Y - 0.6;
        if (this.catVy > 0) this.catVy = 0;
      }

      const targetPitch = this.catVy > -1.5 ? 0.28 : Math.max(-0.78, (this.catVy / 13) * 0.78);
      this.pitchAngle += (targetPitch - this.pitchAngle) * Math.min(1, dt * 11);
    }

    if (this.flapBounce > 0) {
      this.flapBounce = Math.max(0, this.flapBounce - dt * 2.2);
      this.cat.poseGroup.scale.set(1 + this.flapBounce * 0.38, 1 - this.flapBounce * 0.28, 1 + this.flapBounce * 0.38);
      this.cat.armL.rotation.z = -0.8;
      this.cat.armR.rotation.z = 0.8;
    } else {
      this.cat.poseGroup.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 14));
      this.cat.armL.rotation.z = -0.25;
      this.cat.armR.rotation.z = 0.25;
    }

    // 胖胖中心点对齐 catY (模型脚底到肚心约 0.85 * 0.76 ≈ 0.65)
    this.cat.root.position.y = this.catY - 0.65;
    this.cat.poseGroup.rotation.x = -this.pitchAngle;
    this.cat.helmetGroup.visible = this.hasShield;
    this.shieldBubble.visible = this.hasShield;
    this.cat.poseGroup.visible =
      this.invincibleTimer <= 0 || Math.floor(this.elapsed * 20) % 2 === 0;

    this.cat.updateCommon(dt, this.elapsed, {
      copterActive: !this.hasShield,
      copterSpeed: 36,
      capeFlutter: 1.5,
      tailSpeed: 9,
    });

    // 2. 管道移动、生成与穿越计分
    const spacing = 6.2;
    const lastPipe = this.pipes[this.pipes.length - 1];
    if (!lastPipe || lastPipe.mesh.position.x < 13.5 - spacing) {
      this._spawnPipePair(lastPipe ? lastPipe.mesh.position.x + spacing : 12);
    }

    for (let i = this.pipes.length - 1; i >= 0; i--) {
      const p = this.pipes[i];
      p.mesh.position.x -= dx;

      if (p.isMoving) {
        p.gapY = p.baseGapY + Math.sin(this.elapsed * 2.1 + p.movePhase) * p.moveAmp;
        p.mesh.position.y = p.gapY;
      }

      if (!p.passed && p.mesh.position.x < CAT_X) {
        p.passed = true;
        const centerDiff = Math.abs(this.catY - p.gapY);
        const isPerfect = this.boostPipesLeft <= 0 && centerDiff < 0.52;
        let pts = p.isGolden ? 2 : 1;

        if (isPerfect) {
          this.perfectStreak++;
          pts += 1;
          sound.playScore(true, this.perfectStreak);
          this._spawnStarExplosion(CAT_X, this.catY, 0xffd166, 14);
          if (callbacks.onBanner) {
            callbacks.onBanner(
              this.perfectStreak >= 2 ? `✨ PERFECT x${this.perfectStreak}! +${pts}` : `✨ 正中心穿越 PERFECT! +${pts}`,
              'gold'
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
            this.invincibleTimer = 1.2;
            this.catVy = 3.5;
          }
        }
      }

      if (p.mesh.position.x < -14) {
        this.pipeGroup.remove(p.mesh);
        this.pipes.splice(i, 1);
      }
    }

    // 3. 芝士冻干与金罐头拾取
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.mesh.position.x -= dx;
      it.mesh.position.y = it.baseY + Math.sin(this.elapsed * 4 + i) * 0.22;
      it.mesh.rotation.y += dt * 2.8;
      it.mesh.rotation.x += dt * 1.4;

      if (!it.collected && Math.hypot(it.mesh.position.x - CAT_X, it.mesh.position.y - this.catY) < 1.18) {
        it.collected = true;
        if (it.kind === 'boost') {
          this.boostPipesLeft = 3;
          sound.playPowerUp(true);
          this._spawnStarExplosion(it.mesh.position.x, it.mesh.position.y, 0xff6b6b, 16);
          if (callbacks.onBanner) callbacks.onBanner('🚀 皇家金罐头 · 彩虹连冲 3 柱！', 'gold');
        } else {
          this.snacksTotal++;
          this.score += 2;
          sound.playSnack(1);
          this._spawnStarExplosion(it.mesh.position.x, it.mesh.position.y, 0xffdf5d, 8);
          if (!this.hasShield) {
            this.shieldCharge++;
            if (this.shieldCharge >= this.shieldChargeTarget) {
              this.hasShield = true;
              this.shieldCharge = this.shieldChargeTarget;
              sound.playPowerUp(false);
              if (callbacks.onBanner) callbacks.onBanner('📦 纸箱防撞帽已装备！可挡 1 次撞击', 'mint');
            }
          }
          if (callbacks.onScorePop) callbacks.onScorePop();
        }
      }

      if (it.collected || it.mesh.position.x < -14) {
        this.itemGroup.remove(it.mesh);
        this.items.splice(i, 1);
      }
    }

    // 4. 宽容 3D 碰撞判定
    if (this.boostPipesLeft <= 0) {
      if (this.catY - CAT_HIT_R <= FLOOR_Y) {
        if (this.hasShield) {
          this._triggerShieldRescue(0, callbacks);
          return;
        }
        this._crash(callbacks);
        return;
      }

      if (this.invincibleTimer <= 0) {
        for (const p of this.pipes) {
          if (Math.abs(p.mesh.position.x - CAT_X) < PIPE_R + CAT_HIT_R * 0.86) {
            const topEdge = p.gapY + p.gapH / 2;
            const botEdge = p.gapY - p.gapH / 2;
            if (this.catY + CAT_HIT_R * 0.84 > topEdge || this.catY - CAT_HIT_R * 0.84 < botEdge) {
              if (this.hasShield) {
                this._triggerShieldRescue(p.gapY, callbacks);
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

  _triggerShieldRescue(safeY, callbacks) {
    this.hasShield = false;
    this.shieldCharge = 0;
    this.invincibleTimer = 1.45;
    this.catVy = 6.8;
    this.catY += (safeY - this.catY) * 0.45;
    this.camShake = 1.1;
    sound.playShieldSave();
    this._spawnStarExplosion(CAT_X, this.catY, 0x63e6be, 18);
    if (callbacks.onBanner) callbacks.onBanner('📦 纸箱头盔替胖胖挡下致命一击！', 'mint');
  }

  _crash(callbacks) {
    this.state = 'crashed';
    this.cat.poseGroup.visible = true;
    this.catVy = 4.5;
    this.camShake = 1.5;
    sound.playCrash();
    this._spawnStarExplosion(CAT_X, this.catY, 0xffd166, 16);
    if (callbacks.onCrash) callbacks.onCrash();
  }

  _scrollBackdrop(dx) {
    for (const post of this.fencePosts) {
      post.position.x -= dx;
      if (post.position.x < -25.2) post.position.x += 24 * 2.1;
    }
    for (const unit of this.farProps) {
      unit.position.x -= dx * 0.28;
      if (unit.position.x < -28) unit.position.x += 7 * 8.5;
    }
    for (const c of this.clouds) {
      c.position.x -= dx * 0.16;
      if (c.position.x < -22) c.position.x += 7 * 6.5;
    }
  }

  _updateAtmosphere() {
    let sky = 0x97dff8;
    let fog = 0xc7eefc;
    if (this.score >= 36) {
      sky = 0x1b2b44;
      fog = 0x283e5e;
    } else if (this.score >= 16) {
      sky = 0xf4976c;
      fog = 0xfbe0b8;
    }
    this.scene.background.lerp(new THREE.Color(sky), 0.02);
    this.scene.fog.color.lerp(new THREE.Color(fog), 0.02);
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
      p.vy -= (p.gravity || 0) * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.z += dt * 4;
      p.mesh.scale.setScalar(Math.max(0.1, p.life * 2.1));
    }
  }

  onResize(aspect) {
    this.camera.aspect = aspect;
    // 在竖屏手机上自动拉远相机距离，确保 CAT_X = -2.2 及前方视野与电脑宽屏一样从容宽敞！
    if (aspect < 0.75) {
      this.camera.position.z = 19.6;
      this.camera.position.x = 0.6;
    } else if (aspect < 1.1) {
      this.camera.position.z = 17.0;
      this.camera.position.x = 0.3;
    } else {
      this.camera.position.z = 14.8;
      this.camera.position.x = 0;
    }
    this.camera.updateProjectionMatrix();
  }
}
