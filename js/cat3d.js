// 胖胖街机厅 3D 重置版 — 泡泡玛特/动森级 3D 盲盒潮玩「胖胖猫」骨骼角色模型

import * as THREE from './vendor/three.module.min.js';

// 生成高清头部奶油橘虎斑 + 倒 V 雪白开脸 UV 贴图
function createHeadTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');

  // 温暖奶茶奶油橘底色
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#E3964E');
  grad.addColorStop(0.55, '#F2B272');
  grad.addColorStop(1, '#F7C68E');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // 头部与后脑勺柔和橘猫虎斑条纹
  g.fillStyle = 'rgba(184, 102, 35, 0.36)';
  for (let y = 70; y <= 230; y += 44) {
    g.beginPath();
    g.ellipse(256, y, 220, 11, 0, 0, Math.PI * 2);
    g.fill();
  }

  // 正脸位于 UV 中心 (u = 0.5 -> x = 256, v = 0.5 -> y = 256, Three.js SphereGeometry +Z 对应 u=0.75 或旋转对齐)
  // 我们统一将 SphereGeometry 绕 Y 轴旋转 -Math.PI/2，使 +Z 正前方对应 UV 中心 x=256, y=256！
  // 绘制胖胖标志性倒 V 雪白开脸罩与雪白下巴
  g.fillStyle = '#FFFDF9';
  g.beginPath();
  g.moveTo(256, 205);
  g.quadraticCurveTo(298, 260, 376, 305);
  g.lineTo(395, 512);
  g.lineTo(117, 512);
  g.lineTo(136, 305);
  g.quadraticCurveTo(214, 260, 256, 205);
  g.closePath();
  g.fill();

  // 额头经典橘猫三条 M 型虎斑纹
  g.strokeStyle = '#B56321';
  g.lineCap = 'round';
  g.lineWidth = 13;
  [
    [226, 132, 234, 194],
    [256, 124, 256, 198],
    [286, 132, 278, 194],
  ].forEach(([x1, y1, x2, y2]) => {
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 生成身体奶茶橘背毛 + 雪白圆肚皮 UV 贴图
function createBodyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');

  g.fillStyle = '#EEA966';
  g.fillRect(0, 0, 512, 512);

  // 背部温暖虎斑横纹
  g.fillStyle = 'rgba(182, 98, 32, 0.34)';
  [130, 195, 260, 325].forEach((y) => {
    g.beginPath();
    g.ellipse(256, y, 240, 14, 0, 0, Math.PI * 2);
    g.fill();
  });

  // 正前方 (+Z -> x=256) 大片雪白蓬松圆肚皮与白胸毛
  g.fillStyle = '#FFFDF9';
  g.beginPath();
  g.ellipse(256, 285, 96, 195, 0, 0, Math.PI * 2);
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PunpunCat3D {
  constructor() {
    this.root = new THREE.Group();
    // 动画内部主体组（用于翻滚、压扁拉伸、倾斜）
    this.poseGroup = new THREE.Group();
    this.root.add(this.poseGroup);

    // 共享潮玩哑光柔润材质
    const headMat = new THREE.MeshStandardMaterial({
      map: createHeadTexture(),
      roughness: 0.52,
      metalness: 0.03,
    });
    const bodyMat = new THREE.MeshStandardMaterial({
      map: createBodyTexture(),
      roughness: 0.54,
      metalness: 0.03,
    });
    const orangeMat = new THREE.MeshStandardMaterial({
      color: 0xe89e58,
      roughness: 0.52,
      metalness: 0.03,
    });
    const darkOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xc5742f,
      roughness: 0.55,
      metalness: 0.03,
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xfffdf8,
      roughness: 0.48,
      metalness: 0.02,
    });
    const pinkMat = new THREE.MeshStandardMaterial({
      color: 0xff94a8,
      roughness: 0.42,
      metalness: 0.02,
    });
    const blushMat = new THREE.MeshBasicMaterial({
      color: 0xff7b8e,
      transparent: true,
      opacity: 0.48,
    });
    const redCapeMat = new THREE.MeshStandardMaterial({
      color: 0xd84a38,
      roughness: 0.45,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffcf4d,
      roughness: 0.25,
      metalness: 0.55,
    });

    // ============ 1. 圆滚滚英短胖身体 ============
    this.torso = new THREE.Mesh(new THREE.SphereGeometry(0.68, 32, 26), bodyMat);
    this.torso.rotation.y = -Math.PI / 2; // 让 UV 中心对准 +Z 正前方
    this.torso.scale.set(1.04, 1.08, 0.98);
    this.torso.position.set(0, 0.78, 0);
    this.torso.castShadow = true;
    this.torso.receiveShadow = true;
    this.poseGroup.add(this.torso);

    // 红色项圈 + 胸前立体金铃铛
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.055, 12, 28), redCapeMat);
    collar.rotation.x = Math.PI / 2 + 0.1;
    collar.position.set(0, 1.26, 0.03);
    this.poseGroup.add(collar);

    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 16), goldMat);
    bell.position.set(0, 1.2, 0.52);
    bell.castShadow = true;
    this.poseGroup.add(bell);

    // ============ 2. 婴儿肥圆包子猫头与立体五官 ============
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.72, 0.06);
    this.poseGroup.add(this.headGroup);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.66, 36, 28), headMat);
    headMesh.rotation.y = -Math.PI / 2;
    headMesh.scale.set(1.15, 0.96, 1.04); // 英短标志性宽腮圆脑袋
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.headGroup.add(headMesh);

    // 左右两团肉嘟嘟立体白包子嘴套 (Muzzle Puffs)
    [-0.13, 0.13].forEach((mx) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.165, 18, 16), whiteMat);
      puff.scale.set(1.12, 0.85, 0.82);
      puff.position.set(mx, -0.14, 0.61);
      this.headGroup.add(puff);
    });

    // 粉嫩立体桃心小鼻头
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 14), pinkMat);
    nose.scale.set(1.25, 0.88, 0.78);
    nose.position.set(0, -0.055, 0.72);
    this.headGroup.add(nose);

    // 晶莹宝石感 3D 琥珀大圆眼 + 立体双高光点
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xd98f2b,
      roughness: 0.12,
      metalness: 0.1,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x1d130e });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    this.eyes = [];
    [-0.27, 0.27].forEach((ex, idx) => {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(ex, 0.05, 0.6);
      eyeSocket.rotation.y = idx === 0 ? -0.22 : 0.22;

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 18), amberMat);
      iris.scale.set(1, 1.05, 0.58);
      eyeSocket.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.092, 16, 16), pupilMat);
      pupil.scale.set(0.92, 1.05, 0.45);
      pupil.position.set(0, 0, 0.048);
      eyeSocket.add(pupil);

      const glintBig = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 10), glintMat);
      glintBig.position.set(-0.038, 0.042, 0.082);
      eyeSocket.add(glintBig);

      const glintSmall = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), glintMat);
      glintSmall.position.set(0.035, -0.032, 0.08);
      eyeSocket.add(glintSmall);

      this.headGroup.add(eyeSocket);
      this.eyes.push(eyeSocket);

      // 粉嫩腮红贴片
      const blush = new THREE.Mesh(new THREE.CircleGeometry(0.095, 16), blushMat);
      blush.position.set(ex * 1.48, -0.1, 0.59);
      blush.rotation.y = idx === 0 ? -0.36 : 0.36;
      this.headGroup.add(blush);
    });

    // 两只圆润饱满的 3D 橘色猫耳朵 + 粉红内耳蜗
    this.ears = [];
    [-1, 1].forEach((side) => {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.46, 0.46, -0.02);
      earPivot.rotation.z = -side * 0.36;
      earPivot.rotation.x = 0.12;

      const outerEar = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 20), darkOrangeMat);
      outerEar.scale.set(1, 1, 0.62);
      outerEar.position.y = 0.14;
      outerEar.castShadow = true;
      earPivot.add(outerEar);

      const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 16), pinkMat);
      innerEar.scale.set(1, 1, 0.35);
      innerEar.position.set(0, 0.12, 0.075);
      earPivot.add(innerEar);

      this.headGroup.add(earPivot);
      this.ears.push(earPivot);
    });

    // ============ 3. 四肢骨骼与粉红立体小肉垫 ============
    this.armL = this._createLimb(orangeMat, whiteMat, pinkMat, false);
    this.armL.position.set(-0.56, 1.05, 0.12);
    this.poseGroup.add(this.armL);

    this.armR = this._createLimb(orangeMat, whiteMat, pinkMat, false);
    this.armR.position.set(0.56, 1.05, 0.12);
    this.poseGroup.add(this.armR);

    this.legL = this._createLimb(orangeMat, whiteMat, pinkMat, true);
    this.legL.position.set(-0.34, 0.38, -0.04);
    this.poseGroup.add(this.legL);

    this.legR = this._createLimb(orangeMat, whiteMat, pinkMat, true);
    this.legR.position.set(0.34, 0.38, -0.04);
    this.poseGroup.add(this.legR);

    // ============ 4. 五节环纹摇摆立体猫尾巴 ============
    this.tailSegments = [];
    let parentNode = this.poseGroup;
    for (let i = 0; i < 5; i++) {
      const segGroup = new THREE.Group();
      if (i === 0) {
        segGroup.position.set(0, 0.56, -0.58);
      } else {
        segGroup.position.set(0, 0.11, -0.17);
      }
      const r = 0.135 - i * 0.011;
      const mat = i === 4 ? whiteMat : i % 2 === 0 ? orangeMat : darkOrangeMat;
      const segMesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat);
      segMesh.scale.set(1, 1, 1.35);
      segMesh.castShadow = true;
      segGroup.add(segMesh);

      parentNode.add(segGroup);
      this.tailSegments.push(segGroup);
      parentNode = segGroup;
    }

    // ============ 5. 丝滑顶点波浪布料 3D 超人小红披风 ============
    this.capeGeo = new THREE.PlaneGeometry(0.74, 0.68, 8, 8);
    // 上窄下宽的斗篷梯形裁剪变形
    const posAttr = this.capeGeo.attributes.position;
    this.capeBasePos = new Float32Array(posAttr.array.length);
    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i); // +0.34 (领口) -> -0.34 (下摆)
      const t = (0.34 - y) / 0.68; // 0 (领口) -> 1 (下摆)
      const x = posAttr.getX(i) * (0.58 + t * 0.62);
      posAttr.setX(i, x);
      posAttr.setY(i, y - 0.34); // 让旋转轴位于顶部领口 y=0！
      this.capeBasePos[i * 3] = x;
      this.capeBasePos[i * 3 + 1] = y - 0.34;
      this.capeBasePos[i * 3 + 2] = 0;
    }
    this.capeGeo.computeVertexNormals();

    this.capeMesh = new THREE.Mesh(this.capeGeo, redCapeMat);
    this.capeMesh.position.set(0, 1.24, -0.44);
    this.capeMesh.rotation.x = 0.48;
    this.capeMesh.castShadow = true;
    this.poseGroup.add(this.capeMesh);

    // ============ 6. 四大可切换 3D 潮玩装备组件 ============
    this.copterGroup = this._buildBambooCopter(goldMat);
    this.copterGroup.position.set(0, 0.64, 0);
    this.headGroup.add(this.copterGroup);

    this.helmetGroup = this._buildCardboardHelmet();
    this.helmetGroup.position.set(0, 0.44, 0.02);
    this.helmetGroup.visible = false;
    this.headGroup.add(this.helmetGroup);

    this.boardGroup = this._buildFishHoverboard();
    this.boardGroup.position.set(0, 0.04, 0.05);
    this.boardGroup.visible = false;
    this.root.add(this.boardGroup);

    this.jetpackGroup = this._buildJetpack(goldMat);
    this.jetpackGroup.position.set(0, 0.96, -0.58);
    this.jetpackGroup.visible = false;
    this.poseGroup.add(this.jetpackGroup);

    this.blinkTimer = 2.4;
    this.blinkDur = 0;
  }

  _createLimb(orangeMat, whiteMat, pinkMat, isLeg) {
    const pivot = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.2, 10, 14), orangeMat);
    upper.position.y = -0.12;
    upper.castShadow = true;
    pivot.add(upper);

    // 雪白圆手套爪爪
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), whiteMat);
    paw.scale.set(1.05, 0.82, isLeg ? 1.28 : 1.05);
    paw.position.set(0, -0.28, isLeg ? 0.05 : 0.03);
    paw.castShadow = true;
    pivot.add(paw);

    // 脚底/掌底立体粉红肉垫（跑酷模式迈腿时从镜头后方清晰可见！）
    const mainPad = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), pinkMat);
    mainPad.scale.set(1.1, 0.4, 1);
    mainPad.position.set(0, -0.39, isLeg ? 0.02 : 0.03);
    pivot.add(mainPad);

    [-0.055, 0, 0.055].forEach((tx, idx) => {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), pinkMat);
      toe.position.set(tx, -0.38, (isLeg ? -0.06 : 0.1) + (idx === 1 ? -0.02 : 0));
      pivot.add(toe);
    });

    return pivot;
  }

  _buildBambooCopter(goldMat) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.08, 16), goldMat);
    g.add(base);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.28, 12), goldMat);
    stem.position.y = 0.16;
    g.add(stem);

    this.copterRotor = new THREE.Group();
    this.copterRotor.position.y = 0.3;

    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.03, 0.13), goldMat);
    blade.castShadow = true;
    this.copterRotor.add(blade);

    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), goldMat);
    this.copterRotor.add(hub);

    // 高速旋转半透明金色风圈光盘
    const blurMat = new THREE.MeshBasicMaterial({
      color: 0xffe484,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    const blurDisc = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.56, 28), blurMat);
    blurDisc.rotation.x = Math.PI / 2;
    this.copterRotor.add(blurDisc);

    g.add(this.copterRotor);
    return g;
  }

  _buildCardboardHelmet() {
    const g = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xd9a268, roughness: 0.72 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xf6e3ba, roughness: 0.5 });

    const mainBox = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 0.92), boxMat);
    mainBox.castShadow = true;
    g.add(mainBox);

    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.94), tapeMat);
    g.add(tape);

    // 两侧微翘的纸箱耳朵折翼
    [-1, 1].forEach((s) => {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.88), boxMat);
      flap.position.set(s * 0.58, 0.1, 0);
      flap.rotation.z = -s * 0.45;
      g.add(flap);
    });
    return g;
  }

  _buildFishHoverboard() {
    const g = new THREE.Group();
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x38b6ff,
      roughness: 0.28,
      metalness: 0.15,
    });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0xff7a45, roughness: 0.4 });

    // 流线型冲浪滑板主体
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.09, 28), deckMat);
    deck.scale.set(0.82, 1, 1.85);
    deck.castShadow = true;
    g.add(deck);

    // 鱼骨白中脊与鱼刺装饰纹
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 1.35), stripeMat);
    g.add(spine);
    [-0.35, 0, 0.35].forEach((fz) => {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 0.055), stripeMat);
      rib.position.z = fz;
      g.add(rib);
    });

    // 四颗亮橙潮玩滑板轮
    [
      [-0.42, -0.52],
      [0.42, -0.52],
      [-0.42, 0.52],
      [0.42, 0.52],
    ].forEach(([wx, wz]) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 16), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, -0.08, wz);
      g.add(wheel);
    });

    // 底部霓虹悬浮光环
    const glow = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.72, 24),
      new THREE.MeshBasicMaterial({ color: 0x72efdd, transparent: true, opacity: 0.52, side: THREE.DoubleSide })
    );
    glow.rotation.x = Math.PI / 2;
    glow.position.y = -0.14;
    g.add(glow);

    return g;
  }

  _buildJetpack(goldMat) {
    const g = new THREE.Group();
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.3, metalness: 0.35 });
    [-0.22, 0.22].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.42, 10, 16), tankMat);
      tank.position.x = tx;
      tank.castShadow = true;
      g.add(tank);

      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 14), goldMat);
      nozzle.position.set(tx, -0.34, 0);
      g.add(nozzle);
    });
    return g;
  }

  // 每帧通用生命力细节更新（自然眨眼、尾巴正弦波传导、披风飘扬、竹蜻蜓飞转）
  updateCommon(dt, elapsed, opts = {}) {
    const { copterActive = false, copterSpeed = 28, capeFlutter = 1, tailSpeed = 6 } = opts;

    // 眨眼
    if (this.blinkDur > 0) {
      this.blinkDur -= dt;
      this.eyes.forEach((e) => (e.scale.y = 0.12));
    } else {
      this.eyes.forEach((e) => (e.scale.y = 1));
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blinkDur = 0.12;
        this.blinkTimer = 2.2 + Math.random() * 3.8;
      }
    }

    // 尾巴五节柔性波浪摇摆
    this.tailSegments.forEach((seg, idx) => {
      seg.rotation.y = Math.sin(elapsed * tailSpeed - idx * 0.55) * (0.24 + idx * 0.05);
      seg.rotation.x = 0.28 + idx * 0.12 + Math.cos(elapsed * tailSpeed * 0.7) * 0.05;
    });

    // 披风丝绸波浪实时顶点风动
    if (this.capeGeo && this.capeBasePos) {
      const pos = this.capeGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const bx = this.capeBasePos[i * 3];
        const by = this.capeBasePos[i * 3 + 1]; // 0 -> -0.68
        const dist = -by / 0.68;
        const wave =
          Math.sin(elapsed * 15 - dist * 4.2 + bx * 2.5) * 0.085 * dist * capeFlutter +
          dist * dist * 0.12 * capeFlutter;
        pos.setZ(i, -wave);
      }
      pos.needsUpdate = true;
      this.capeGeo.computeVertexNormals();
      this.capeMesh.rotation.x = 0.44 + 0.12 * capeFlutter;
    }

    // 竹蜻蜓旋转
    this.copterGroup.visible = copterActive;
    if (copterActive && this.copterRotor) {
      this.copterRotor.rotation.y += copterSpeed * dt;
    }
  }
}
