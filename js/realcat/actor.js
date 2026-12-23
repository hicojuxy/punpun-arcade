// 真猫胖胖 (Real Pangpang 3D) 角色共享适配器（多档 LOD 分级加载 + 手机零崩溃防死锁兜底）
// 复用 handoff/pangpang-3d 分支的实拍深度雕塑头骨、markings 采样毛色、body.bin 连续蒙皮四肢与 fleece 绒毛着色器

import * as T from '../vendor/three.module.min.js';
import { createCat } from './model.js?v=6';
import { groomSurfaces } from './fleece.js?v=6';

export const CAT_SCALE = 0.56;

// 按设备能力分级真猫网格与针毛密度（全部 100% 保留实拍采样毛色、深度雕塑面庞、湿润眼睑与原声张嘴喵叫！）
export const CAT_LOD_PROFILES = {
  low: {
    skullCols: 224,
    skullRows: 138,
    headFur: 15000,
    bodyFur: 16500,
    tailFur: 2200,
    earDown: 1400,
    skullDown: 0,
  },
  mid: {
    skullCols: 296,
    skullRows: 182,
    headFur: 26000,
    bodyFur: 28000,
    tailFur: 3400,
    earDown: 2600,
    skullDown: 0,
  },
  high: {
    skullCols: 440,
    skullRows: 268,
    headFur: 54000,
    bodyFur: 54000,
    tailFur: 4900,
    earDown: 4800,
    skullDown: 0,
  },
  ultra: {
    skullCols: 480,
    skullRows: 292,
    headFur: 92000,
    bodyFur: 94000,
    tailFur: 4900,
    earDown: 8200,
    skullDown: 26000,
  },
};

export class RealPunpunActor {
  constructor() {
    this.pivot = new T.Group();       // 世界空间根节点（负责位置、朝向、侧倾）
    this.poseOffset = new T.Group();  // 局部姿态微调节点（负责跳跃俯仰等）
    this.pivot.add(this.poseOffset);

    this.cat = null;
    this.ready = false;
    this.isFallback = false;
    this.currentTier = null;
    this.furMeshes = [];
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

  async load(tier = 'mid', onProgress = null) {
    if (this.ready && !this.isFallback) return;
    const profile = CAT_LOD_PROFILES[tier] || CAT_LOD_PROFILES.mid;
    this.currentTier = tier;

    try {
      const built = await createCat(profile, './assets/', onProgress);
      if (onProgress) onProgress(0.94, '梳理丝绒底毛光泽…');
      groomSurfaces(built.root, tier === 'ultra', {
        earDown: profile.earDown,
        skullDown: profile.skullDown,
      });

      this._mountCatInstance(built, false);
      if (onProgress) onProgress(1.0, '准备就绪');
    } catch (err) {
      console.warn('真猫高精度网格加载受阻，已自动启用应急三维胖胖保证即刻畅玩：', err);
      const fallbackCat = this._buildEmergencyFallbackCat();
      this._mountCatInstance(fallbackCat, true);
      if (onProgress) onProgress(1.0, '准备就绪');
    }
  }

  _mountCatInstance(catObj, isFallback) {
    if (this.cat && this.cat.root) {
      if (this.copter.parent) this.copter.parent.remove(this.copter);
      this.poseOffset.remove(this.cat.root);
    }

    this.cat = catObj;
    this.isFallback = isFallback;
    this.cat.root.scale.setScalar(CAT_SCALE);
    this.poseOffset.add(this.cat.root);

    // 将轻巧竹蜻蜓挂在真猫头顶后上方，不遮挡额头虎斑与双耳
    this.copter.position.set(0, 0.62, -0.08);
    this.cat.head.add(this.copter);

    this.shades = [];
    this.furMeshes = [];
    this.cat.root.traverse((o) => {
      if (o.userData && o.userData.shade) {
        this.shades.push({ mesh: o, baseY: o.position.y, baseOp: o.material.opacity });
      }
      if (o.isMesh && (o.userData?.fur || o.userData?.down || o.name?.startsWith('Fur_'))) {
        this.furMeshes.push(o);
      }
    });

    this.ready = true;
    this.cat.update(0, { sit: 1, lounge: 1 });
  }

  // 画质实时切换时调整毛发可见层（流畅档可进一步减轻半透明针毛 Overdraw）
  applyQualityHint(tier) {
    for (const m of this.furMeshes) {
      if (m.userData?.down) {
        m.visible = tier === 'high' || tier === 'ultra';
      } else {
        m.visible = true;
      }
    }
  }

  // 极端断网/异常环境下的零失败三维奶油橘白胖胖应急模型，确保 100% 永不卡死开始按钮
  _buildEmergencyFallbackCat() {
    const root = new T.Group();
    const ginger = new T.MeshStandardMaterial({ color: 0xd99b52, roughness: 0.85 });
    const cream = new T.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.88 });
    const pink = new T.MeshStandardMaterial({ color: 0xe68b8b, roughness: 0.65 });
    const dark = new T.MeshStandardMaterial({ color: 0x261812, roughness: 0.25 });

    const body = new T.Mesh(new T.SphereGeometry(0.72, 24, 18), ginger);
    body.scale.set(0.95, 0.88, 1.45);
    body.position.set(0, 0.92, -0.15);
    root.add(body);

    const chest = new T.Mesh(new T.SphereGeometry(0.62, 20, 16), cream);
    chest.scale.set(0.88, 0.85, 1.1);
    chest.position.set(0, 0.82, 0.22);
    root.add(chest);

    const head = new T.Group();
    head.position.set(0, 1.75, 0.95);
    root.add(head);

    const skull = new T.Mesh(new T.SphereGeometry(0.62, 24, 20), ginger);
    skull.scale.set(1.12, 0.96, 0.98);
    head.add(skull);

    const muzzle = new T.Mesh(new T.SphereGeometry(0.46, 20, 16), cream);
    muzzle.scale.set(1.06, 0.76, 0.78);
    muzzle.position.set(0, -0.14, 0.25);
    head.add(muzzle);

    const nose = new T.Mesh(new T.SphereGeometry(0.065, 10, 10), pink);
    nose.position.set(0, -0.08, 0.61);
    head.add(nose);

    [-1, 1].forEach((s) => {
      const ear = new T.Mesh(new T.ConeGeometry(0.22, 0.42, 12), ginger);
      ear.position.set(s * 0.42, 0.52, 0.02);
      ear.rotation.z = -s * 0.35;
      head.add(ear);

      const eye = new T.Mesh(new T.SphereGeometry(0.095, 12, 12), dark);
      eye.position.set(s * 0.25, 0.05, 0.54);
      head.add(eye);
    });

    const legs = [
      [-0.32, 0.42, 0.55],
      [0.32, 0.42, 0.55],
      [-0.35, 0.42, -0.75],
      [0.35, 0.42, -0.75],
    ].map(([lx, ly, lz]) => {
      const leg = new T.Mesh(new T.CylinderGeometry(0.15, 0.13, 0.82, 10), cream);
      leg.position.set(lx, ly, lz);
      root.add(leg);
      return leg;
    });

    const tail = new T.Mesh(new T.CylinderGeometry(0.11, 0.14, 1.25, 10), ginger);
    tail.position.set(0, 1.25, -1.25);
    tail.rotation.x = -0.65;
    root.add(tail);

    const shadeMat = new T.MeshBasicMaterial({ color: 0x411e0d, transparent: true, opacity: 0.36, depthWrite: false });
    const shade = new T.Mesh(new T.CircleGeometry(1.15, 24), shadeMat);
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.01;
    shade.userData.shade = true;
    root.add(shade);

    return {
      root,
      head,
      update(t, { sit = 0, nap = 0, step = 0, pace = 0, look = 0, tilt = 0 } = {}) {
        const drop = sit * 0.25 + nap * 0.48;
        body.position.y = 0.92 - drop;
        chest.position.y = 0.82 - drop;
        head.position.y = 1.75 - drop * 1.1;
        head.rotation.set(tilt, look, 0);
        legs.forEach((l, idx) => {
          const ph = step + (idx % 2 ? Math.PI : 0) + (idx < 2 ? 0 : 2.5);
          l.rotation.x = Math.sin(ph) * 0.55 * pace;
          l.position.y = 0.42 - drop * 0.5;
        });
        tail.rotation.z = Math.sin(t * 2.4) * 0.25;
      },
    };
  }

  _buildSurfboard() {
    const g = new T.Group();
    const woodMat = new T.MeshStandardMaterial({ color: 0xf4a259, roughness: 0.55, flatShading: true });
    const stripeMat = new T.MeshStandardMaterial({ color: 0xfffdf6, roughness: 0.5, flatShading: true });
    const finMat = new T.MeshStandardMaterial({ color: 0x2468a0, roughness: 0.5, flatShading: true });

    const deck = new T.Mesh(new T.CylinderGeometry(0.64, 0.62, 0.085, 24), woodMat);
    deck.scale.set(0.78, 1, 2.38);
    deck.position.y = 0.05;
    deck.castShadow = true;
    g.add(deck);

    const centerStripe = new T.Mesh(new T.BoxGeometry(0.14, 0.094, 2.46), stripeMat);
    centerStripe.position.y = 0.053;
    g.add(centerStripe);

    [-0.32, 0.32].forEach((sx) => {
      const trim = new T.Mesh(new T.BoxGeometry(0.06, 0.089, 1.98), finMat);
      trim.position.set(sx, 0.052, 0);
      g.add(trim);
    });
    return g;
  }

  _buildTinyCopter() {
    const g = new T.Group();
    const brass = new T.MeshStandardMaterial({
      color: 0xffc642,
      emissive: 0x5c3a00,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.52,
    });
    const wood = new T.MeshStandardMaterial({ color: 0xdc3f22, roughness: 0.45 });

    const cap = new T.Mesh(new T.CylinderGeometry(0.05, 0.082, 0.052, 14), wood);
    const rod = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.18, 10), brass);
    rod.position.y = 0.1;
    g.add(cap, rod);

    this.rotor = new T.Group();
    this.rotor.position.y = 0.2;
    const blade = new T.Mesh(new T.BoxGeometry(0.98, 0.022, 0.11), brass);
    const hub = new T.Mesh(new T.SphereGeometry(0.046, 10, 10), wood);
    this.rotor.add(blade, hub);
    g.add(this.rotor);
    return g;
  }

  _buildMoonlightShield() {
    const g = new T.Group();
    const ringMat = new T.MeshBasicMaterial({
      color: 0xffea96,
      transparent: true,
      opacity: 0.65,
      side: T.DoubleSide,
    });
    const r1 = new T.Mesh(new T.TorusGeometry(0.94, 0.03, 10, 42), ringMat);
    r1.rotation.x = Math.PI / 2;
    r1.position.y = 0.55;
    const r2 = new T.Mesh(new T.TorusGeometry(0.8, 0.022, 10, 36), ringMat);
    r2.rotation.x = Math.PI / 2.35;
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
      this.shieldRing.rotation.y += dt * 1.9;
    }
  }
}
