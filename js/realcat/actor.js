// 真猫胖胖 (Real Pangpang 3D) 角色共享适配器
// 直接复用 handoff/pangpang-3d 分支的实拍深度雕塑头骨、markings 采样毛色、body.bin 连续蒙皮四肢与 fleece 绒毛着色器

import * as T from '../vendor/three.module.min.js';
import { createCat } from './model.js?v=5';
import { groomSurfaces } from './fleece.js?v=5';

export const CAT_SCALE = 0.56;

export class RealPunpunActor {
  constructor() {
    this.pivot = new T.Group();       // 世界空间根节点（负责位置、朝向、侧倾）
    this.poseOffset = new T.Group();  // 局部姿态微调节点（负责跳跃俯仰等）
    this.pivot.add(this.poseOffset);

    this.cat = null;
    this.ready = false;
    this.shades = [];
    this.time = 0;
    this.meowTimer = 0;

    // 轻巧精致的装备挂件（绝不遮挡真猫胖胖的脸部、耳朵与毛发细节）
    this.surfboard = this._buildSurfboard();
    this.surfboard.visible = false;
    this.pivot.add(this.surfboard);

    this.copter = this._buildTinyCopter();
    this.copter.visible = false;

    this.shieldRing = this._buildMoonlightShield();
    this.shieldRing.visible = false;
    this.pivot.add(this.shieldRing);
  }

  async load() {
    if (this.ready) return;
    const isMobile = window.matchMedia('(max-width: 760px)').matches;
    // 桌面端与移动端均启用完整实拍头部网格 + 针毛层 + fleece GPU 毛流底绒；
    // 使用 dense=false (约 10 万根针毛 + GPU 底绒) 兼顾照片级毛发质感与 60fps 满帧跑酷蒙皮！
    this.cat = await createCat(false, './assets/');
    groomSurfaces(this.cat.root, false);

    this.cat.root.scale.setScalar(CAT_SCALE);
    this.poseOffset.add(this.cat.root);

    // 将轻巧竹蜻蜓挂在真猫头顶后上方，不遮挡额头虎斑与双耳
    this.copter.position.set(0, 0.62, -0.08);
    this.cat.head.add(this.copter);

    // 收集自带柔和地面接触阴影，便于跳跃/飞行时精确投影到地面而不悬空
    this.cat.root.traverse((o) => {
      if (o.userData && o.userData.shade) {
        this.shades.push({ mesh: o, baseY: o.position.y, baseOp: o.material.opacity });
      }
    });

    this.ready = true;
    this.cat.update(0, { sit: 1, lounge: 1 });
  }

  _buildSurfboard() {
    const g = new T.Group();
    const woodMat = new T.MeshStandardMaterial({ color: 0xf4a259, roughness: 0.65, flatShading: true });
    const stripeMat = new T.MeshStandardMaterial({ color: 0xfffdf6, roughness: 0.6, flatShading: true });
    const finMat = new T.MeshStandardMaterial({ color: 0x2468a0, roughness: 0.6, flatShading: true });

    const deck = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, 0.08, 20), woodMat);
    deck.scale.set(0.78, 1, 2.35);
    deck.position.y = 0.05;
    deck.castShadow = true;
    g.add(deck);

    const centerStripe = new T.Mesh(new T.BoxGeometry(0.14, 0.09, 2.45), stripeMat);
    centerStripe.position.y = 0.052;
    g.add(centerStripe);

    [-0.32, 0.32].forEach((sx) => {
      const trim = new T.Mesh(new T.BoxGeometry(0.06, 0.086, 1.95), finMat);
      trim.position.set(sx, 0.051, 0);
      g.add(trim);
    });
    return g;
  }

  _buildTinyCopter() {
    const g = new T.Group();
    const brass = new T.MeshStandardMaterial({ color: 0xffb635, roughness: 0.32, metalness: 0.45 });
    const wood = new T.MeshStandardMaterial({ color: 0xdc3f22, roughness: 0.5 });

    const cap = new T.Mesh(new T.CylinderGeometry(0.05, 0.08, 0.05, 12), wood);
    const rod = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.18, 10), brass);
    rod.position.y = 0.1;
    g.add(cap, rod);

    this.rotor = new T.Group();
    this.rotor.position.y = 0.2;
    const blade = new T.Mesh(new T.BoxGeometry(0.95, 0.022, 0.1), brass);
    const hub = new T.Mesh(new T.SphereGeometry(0.045, 10, 10), wood);
    this.rotor.add(blade, hub);
    g.add(this.rotor);
    return g;
  }

  _buildMoonlightShield() {
    const g = new T.Group();
    const ringMat = new T.MeshBasicMaterial({
      color: 0xffe484,
      transparent: true,
      opacity: 0.55,
      side: T.DoubleSide,
    });
    const r1 = new T.Mesh(new T.TorusGeometry(0.92, 0.028, 8, 36), ringMat);
    r1.rotation.x = Math.PI / 2;
    r1.position.y = 0.55;
    const r2 = new T.Mesh(new T.TorusGeometry(0.78, 0.02, 8, 32), ringMat);
    r2.rotation.x = Math.PI / 2.4;
    r2.position.y = 0.62;
    g.add(r1, r2);
    return g;
  }

  triggerMeow(duration = 0.85) {
    this.meowTimer = duration;
  }

  attachTo(scene) {
    if (this.pivot.parent !== scene) {
      scene.add(this.pivot);
    }
  }

  // 更新地面阴影投影：跳跃离地 airHeight > 0 时将阴影压回脚下支撑平面，飞天模式隐藏贴地阴影
  syncGroundShadow(visible, airHeight = 0) {
    if (!this.ready) return;
    for (const s of this.shades) {
      s.mesh.visible = visible;
      if (visible) {
        s.mesh.position.y = s.baseY - airHeight / CAT_SCALE;
        const fade = Math.max(0.14, 1 - airHeight * 0.24);
        s.mesh.material.opacity = s.baseOp * fade;
      }
    }
  }

  // 驱动真猫蒙皮、眼睑、耳朵、胡须、嘴巴与尾巴
  updatePose(dt, pose, equipments = {}) {
    this.time += dt;
    if (this.meowTimer > 0) {
      this.meowTimer = Math.max(0, this.meowTimer - dt);
    }
    const meowOpen =
      pose.meow !== undefined
        ? pose.meow
        : this.meowTimer > 0
          ? Math.max(0, Math.sin(this.meowTimer * Math.PI * 1.4)) * 0.85
          : 0;

    if (this.ready && this.cat) {
      this.cat.update(this.time, {
        sit: pose.sit ?? 0,
        nap: pose.nap ?? 0,
        lounge: pose.lounge ?? 0,
        step: pose.step ?? 0,
        pace: pose.pace ?? 0,
        look: pose.look ?? 0,
        tilt: pose.tilt ?? 0,
        pet: pose.pet ?? 0,
        bow: pose.bow ?? 0,
        reach: pose.reach ?? 0,
        meow: meowOpen,
      });
    }

    const { surfboard = false, copter = false, copterSpeed = 28, shield = false } = equipments;
    this.surfboard.visible = surfboard;
    this.copter.visible = copter;
    if (copter && this.rotor) {
      this.rotor.rotation.y += copterSpeed * dt;
    }
    this.shieldRing.visible = shield;
    if (shield) {
      this.shieldRing.rotation.y += dt * 1.8;
    }
  }
}
