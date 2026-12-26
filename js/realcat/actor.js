// 真猫胖胖 (Real Pangpang 3D · e295c36 一体化头颈闭合皮肤与动态短毛版) 角色共享适配器
// 同步自 codex/pangpang-neck-hd (e295c36)：单张闭合头颈躯干皮肤 coat.bin + live 姿态下颌松弛 + down 动态绑定短毛 + cornea 物理角膜反射 + whiskers 屏幕空间胡须带

import * as T from '../vendor/three.module.min.js';
import { createCat } from './model.js?v=11';
import { seed, fleece } from './fleece.js?v=11';
import { cornea } from './cornea.js?v=11';
import { layCoat } from './down.js?v=11';
import { whiskerRibbon } from './whiskers.js?v=11';

export const CAT_SCALE = 0.56;

// 四档画质对应的 GPU 动态绑定短毛密度倍率
const COAT_DENSITY_SCALE = {
  low: 0.36,
  mid: 0.65,
  high: 1.0,
  ultra: 1.0,
};

export class RealPunpunActor {
  constructor() {
    this.pivot = new T.Group();       // 世界空间根节点（负责位置、朝向、侧倾）
    this.poseOffset = new T.Group();  // 局部姿态微调节点（负责跳跃俯仰等）
    this.pivot.add(this.poseOffset);

    this.cat = null;
    this.strands = [];
    this.ready = false;
    this.isFallback = false;
    this.currentTier = null;
    this.shades = [];
    this.time = 0;
    this.meowTimer = 0;
    this._shadowVisible = true;
    this._shadowAirHeight = 0;

    // 轻巧精致的装备挂件（绝不遮挡真猫胖胖的脸部、耳朵与毛发细节）
    this.surfboard = this._buildSurfboard();
    this.surfboard.visible = false;
    this.pivot.add(this.surfboard);

    this.copter = this._buildTinyCopter();
    this.copter.visible = false;

    this.shieldRing = this._buildMoonlightShield();
    this.shieldRing.visible = false;
    this.pivot.add(this.shieldRing);

    // 破障巨冲浪花护体光环
    this.feverAura = this._buildFeverWaveAura();
    this.feverAura.visible = false;
    this.pivot.add(this.feverAura);

    // 海岛衣橱 3D 装扮挂点（头部装扮挂 cat.head，水手领巾挂 cat.root 颈部）
    this.cosmeticId = 'none';
    this.headCosmetics = this._buildHeadCosmetics();
    this.neckSailor = this._buildSailorScarf();
    this.neckBell = this._buildBellCollar();
    this.neckBell.visible = false;
  }

  async load(tier = 'mid', onProgress = null) {
    if (this.ready && !this.isFallback) return;
    this.currentTier = tier;
    const coatLevel =
      tier === 'low' ? 'phone' : tier === 'mid' ? 'phone' : tier === 'ultra' ? 'ultra' : 'room';

    try {
      const built = await createCat(tier === 'high' || tier === 'ultra', './assets/', true, onProgress);
      if (onProgress) onProgress(0.91, '植入物理角膜与屏幕空间胡须…');
      whiskerRibbon(built.head);
      built.root.traverse((o) => {
        if (o.userData.fur || o.name.startsWith('EarFluff') || o.name.startsWith('Catchlight')) {
          o.visible = false;
        }
        if (o.isMesh && /^(Iris|Pupil)/.test(o.name)) {
          cornea(o);
        }
        if (o.name.startsWith('Eyelids_')) {
          fleece(o, true);
        }
      });

      if (onProgress) onProgress(0.96, '铺设一体化动态丝绒短毛…');
      this.strands = layCoat(built.root, seed(), coatLevel);

      this._mountCatInstance(built, false);
      this.applyQualityHint(tier);
      if (onProgress) onProgress(1.0, '准备就绪');
    } catch (err) {
      console.warn('新版真猫一体化网格加载受阻，已自动启用应急三维胖胖保证即刻畅玩：', err);
      this.strands = [];
      const fallbackCat = this._buildEmergencyFallbackCat();
      this._mountCatInstance(fallbackCat, true);
      if (onProgress) onProgress(1.0, '准备就绪');
    }
  }

  _mountCatInstance(catObj, isFallback) {
    if (this.cat && this.cat.root) {
      if (this.copter.parent) this.copter.parent.remove(this.copter);
      if (this.headCosmetics.parent) this.headCosmetics.parent.remove(this.headCosmetics);
      if (this.neckSailor.parent) this.neckSailor.parent.remove(this.neckSailor);
      if (this.neckBell.parent) this.neckBell.parent.remove(this.neckBell);
      this.poseOffset.remove(this.cat.root);
    }

    this.cat = catObj;
    this.isFallback = isFallback;
    this.cat.root.scale.setScalar(CAT_SCALE);
    this.poseOffset.add(this.cat.root);

    // 将轻巧竹蜻蜓挂在真猫头顶后上方，贴合新版饱满颅顶且不遮挡额头虎斑与双耳
    this.copter.position.set(0, 0.59, -0.08);
    this.cat.head.add(this.copter);

    // 挂载海岛衣橱头部与颈部 3D 装扮
    this.cat.head.add(this.headCosmetics);
    this.cat.root.add(this.neckSailor);
    this.cat.root.add(this.neckBell);
    this.setCosmetic(this.cosmeticId);

    this.ready = true;
    this.cat.update(0, { sit: 1, lounge: 1 });

    this.shades = [];
    this.cat.root.traverse((o) => {
      if (o.userData && o.userData.shade) {
        this.shades.push({ mesh: o, baseY: o.position.y || 0.005, baseOp: o.material.opacity });
      }
    });
    this._applyGroundShadowNow();
  }

  // 画质实时切换时零卡顿调节 GPU 实例化动态短毛数量
  applyQualityHint(tier) {
    const scale = COAT_DENSITY_SCALE[tier] ?? 1.0;
    for (const fur of this.strands) {
      const maxCount = fur.geometry?.userData?.maxEmitted;
      if (maxCount) {
        fur.geometry.instanceCount = Math.max(1000, Math.round(maxCount * scale));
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

  _buildFeverWaveAura() {
    const g = new T.Group();
    const foamMat = new T.MeshBasicMaterial({
      color: 0x6be8ff,
      transparent: true,
      opacity: 0.72,
      side: T.DoubleSide,
    });
    const goldMat = new T.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.75,
      side: T.DoubleSide,
    });
    const wave1 = new T.Mesh(new T.TorusGeometry(1.05, 0.045, 10, 40), foamMat);
    wave1.rotation.x = Math.PI / 2;
    wave1.position.y = 0.22;
    const wave2 = new T.Mesh(new T.TorusGeometry(0.86, 0.032, 10, 36), goldMat);
    wave2.rotation.x = Math.PI / 2.2;
    wave2.position.y = 0.48;
    g.add(wave1, wave2);
    return g;
  }

  _buildHeadCosmetics() {
    const wrap = new T.Group();

    // 1. 海风宽檐草帽 (straw_hat) — 巧置新版颅顶双耳之间微后倾，绝不挡脸或盖住耳朵
    const hat = new T.Group();
    hat.name = 'straw_hat';
    hat.position.set(0, 0.57, -0.05);
    hat.rotation.x = -0.16;
    const strawMat = new T.MeshStandardMaterial({ color: 0xf0c975, roughness: 0.72, flatShading: true });
    const ribbonMat = new T.MeshStandardMaterial({ color: 0xdc3f22, roughness: 0.5 });
    const brim = new T.Mesh(new T.CylinderGeometry(0.46, 0.48, 0.035, 24), strawMat);
    const dome = new T.Mesh(new T.CylinderGeometry(0.25, 0.29, 0.17, 20), strawMat);
    dome.position.y = 0.09;
    const band = new T.Mesh(new T.CylinderGeometry(0.295, 0.298, 0.045, 20), ribbonMat);
    band.position.y = 0.035;
    const bowL = new T.Mesh(new T.BoxGeometry(0.11, 0.055, 0.04), ribbonMat);
    bowL.position.set(0.06, 0.04, -0.29);
    bowL.rotation.z = 0.25;
    const bowR = new T.Mesh(new T.BoxGeometry(0.11, 0.055, 0.04), ribbonMat);
    bowR.position.set(-0.06, 0.04, -0.29);
    bowR.rotation.z = -0.25;
    hat.add(brim, dome, band, bowL, bowR);
    wrap.add(hat);

    // 2. 王牌飞行员护目镜 (aviator) — 贴合新版饱满圆润额头表面，完整露出琥珀大眼
    const goggles = new T.Group();
    goggles.name = 'aviator';
    goggles.position.set(0, 0.3, 0.55);
    goggles.rotation.x = -0.22;
    const strapMat = new T.MeshStandardMaterial({ color: 0x5c3822, roughness: 0.7 });
    const brassMat = new T.MeshStandardMaterial({ color: 0xf4be44, roughness: 0.28, metalness: 0.65 });
    const lensMat = new T.MeshStandardMaterial({
      color: 0x35a7ff,
      emissive: 0x124e88,
      emissiveIntensity: 0.35,
      roughness: 0.1,
      metalness: 0.35,
    });
    const strap = new T.Mesh(new T.TorusGeometry(0.64, 0.032, 8, 28), strapMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(0, -0.02, -0.68);
    strap.scale.set(1.03, 1.12, 1);
    const bridge = new T.Mesh(new T.BoxGeometry(0.14, 0.035, 0.04), brassMat);
    bridge.position.set(0, 0.02, 0.06);
    goggles.add(strap, bridge);
    [-1, 1].forEach((s) => {
      const rim = new T.Mesh(new T.TorusGeometry(0.135, 0.026, 10, 22), brassMat);
      rim.position.set(s * 0.2, 0.01, 0.04);
      rim.rotation.y = s * 0.22;
      const lens = new T.Mesh(new T.SphereGeometry(0.128, 16, 12), lensMat);
      lens.scale.set(1, 1, 0.36);
      lens.position.set(s * 0.2, 0.01, 0.045);
      lens.rotation.y = s * 0.22;
      goggles.add(rim, lens);
    });
    wrap.add(goggles);

    // 3. 蜜桃樱花祈福花环 (sakura) — 适配新版饱满头围，6 朵樱花 360° 绽放在毛发外层
    const sakura = new T.Group();
    sakura.name = 'sakura';
    sakura.position.set(0, 0.52, -0.08);
    sakura.rotation.x = 0.12;
    const vineMat = new T.MeshStandardMaterial({ color: 0x58a846, roughness: 0.75 });
    const petalMat = new T.MeshStandardMaterial({ color: 0xffadc6, roughness: 0.55 });
    const stamenMat = new T.MeshStandardMaterial({ color: 0xffd15c, roughness: 0.45 });
    const vine = new T.Mesh(new T.TorusGeometry(0.43, 0.022, 8, 28), vineMat);
    vine.rotation.x = Math.PI / 2;
    sakura.add(vine);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.25;
      const fl = new T.Group();
      fl.position.set(Math.cos(ang) * 0.44, 0.02, Math.sin(ang) * 0.44);
      fl.lookAt(Math.cos(ang) * 1.2, 0.35, Math.sin(ang) * 1.2);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const pet = new T.Mesh(new T.SphereGeometry(0.048, 8, 8), petalMat);
        pet.scale.set(0.85, 1.2, 0.38);
        pet.position.set(Math.cos(pa) * 0.048, Math.sin(pa) * 0.048, 0);
        pet.rotation.z = pa - Math.PI / 2;
        fl.add(pet);
      }
      const core = new T.Mesh(new T.SphereGeometry(0.028, 8, 8), stamenMat);
      core.position.z = 0.015;
      fl.add(core);
      sakura.add(fl);
    }
    wrap.add(sakura);

    // 4. 黄金小鱼猫皇冠 (crown)
    const crown = new T.Group();
    crown.name = 'crown';
    crown.position.set(0, 0.58, -0.02);
    crown.rotation.x = -0.08;
    const goldMat = new T.MeshStandardMaterial({
      color: 0xffcf40,
      emissive: 0x6e4700,
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.72,
    });
    const rubyMat = new T.MeshStandardMaterial({
      color: 0xff3b4e,
      emissive: 0x7a0c18,
      emissiveIntensity: 0.35,
      roughness: 0.15,
    });
    const baseRing = new T.Mesh(new T.CylinderGeometry(0.24, 0.22, 0.1, 20), goldMat);
    crown.add(baseRing);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      const spike = new T.Mesh(new T.ConeGeometry(0.068, 0.16, 8), goldMat);
      spike.position.set(Math.cos(a) * 0.21, 0.12, Math.sin(a) * 0.21);
      const pearl = new T.Mesh(new T.SphereGeometry(0.026, 8, 8), i === 0 ? rubyMat : goldMat);
      pearl.position.set(Math.cos(a) * 0.21, 0.2, Math.sin(a) * 0.21);
      crown.add(spike, pearl);
    }
    const frontGem = new T.Mesh(new T.OctahedronGeometry(0.048, 0), rubyMat);
    frontGem.position.set(0, 0.01, 0.23);
    crown.add(frontGem);
    wrap.add(crown);

    // 5. 圣诞帽 (santa)：帽身分三截往一边歪，帽尖坠着绒球
    const santa = new T.Group();
    santa.name = 'santa';
    santa.position.set(0, 0.55, -0.04);
    santa.rotation.x = -0.14;
    const feltMat = new T.MeshStandardMaterial({ color: 0xd42f2f, roughness: 0.85 });
    const fluffMat = new T.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.95 });
    const cuff = new T.Mesh(new T.TorusGeometry(0.285, 0.068, 12, 28), fluffMat);
    cuff.rotation.x = Math.PI / 2;
    santa.add(cuff);
    [
      [0.2, 0.28, 0.2, 0, 0.1, 0],
      [0.12, 0.2, 0.18, 0.045, 0.27, -0.3],
      [0.05, 0.12, 0.17, 0.14, 0.39, -0.85],
    ].forEach(([top, bottom, h, x, y, tilt]) => {
      const part = new T.Mesh(new T.CylinderGeometry(top, bottom, h, 20), feltMat);
      part.position.set(x, y, 0);
      part.rotation.z = tilt;
      santa.add(part);
    });
    const pom = new T.Mesh(new T.SphereGeometry(0.085, 14, 12), fluffMat);
    pom.position.set(0.25, 0.42, 0);
    santa.add(pom);
    wrap.add(santa);

    // 6. 星星巫师帽 (wizard)
    const wizard = new T.Group();
    wizard.name = 'wizard';
    wizard.position.set(0, 0.56, -0.05);
    wizard.rotation.x = -0.16;
    const nightMat = new T.MeshStandardMaterial({ color: 0x2b3a78, roughness: 0.7 });
    const starMat = new T.MeshStandardMaterial({ color: 0xffd35a, emissive: 0x7a5200, emissiveIntensity: 0.4, roughness: 0.4 });
    const wBrim = new T.Mesh(new T.CylinderGeometry(0.45, 0.48, 0.035, 26), nightMat);
    const wBody = new T.Mesh(new T.ConeGeometry(0.28, 0.62, 24), nightMat);
    wBody.position.y = 0.32;
    const wBand = new T.Mesh(new T.CylinderGeometry(0.272, 0.285, 0.06, 24), starMat);
    wBand.position.y = 0.05;
    wizard.add(wBrim, wBody, wBand);
    [[0.35, 0.2, 0.05], [-0.5, 0.31, 0.042], [0.1, 0.42, 0.034], [2.4, 0.24, 0.05], [3.6, 0.36, 0.04]].forEach(([a, y, r]) => {
      const star = new T.Mesh(new T.OctahedronGeometry(r, 0), starMat);
      const d = 0.28 * (1 - y / 0.64) + 0.015;
      star.position.set(Math.sin(a) * d, y, Math.cos(a) * d);
      star.scale.z = 0.5;
      star.rotation.y = a;
      wizard.add(star);
    });
    wrap.add(wizard);

    return wrap;
  }

  // 红编绳铃铛项圈，和水手领巾一样挂在颈部
  _buildBellCollar() {
    const g = new T.Group();
    g.name = 'bell';
    const cordMat = new T.MeshStandardMaterial({ color: 0xc92f2a, roughness: 0.7 });
    const brassMat = new T.MeshStandardMaterial({ color: 0xffc940, roughness: 0.25, metalness: 0.6 });
    const darkMat = new T.MeshStandardMaterial({ color: 0x4a3010, roughness: 0.6 });
    const cord = new T.Mesh(new T.TorusGeometry(0.67, 0.05, 10, 36), cordMat);
    cord.rotation.x = Math.PI / 2 + 0.5;
    cord.position.z = -0.12;
    cord.scale.set(1.0, 0.95, 1);
    const bell = new T.Mesh(new T.SphereGeometry(0.13, 18, 14), brassMat);
    bell.position.set(0, -0.42, 0.45);
    const lip = new T.Mesh(new T.TorusGeometry(0.128, 0.02, 8, 24), brassMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.copy(bell.position);
    const slot = new T.Mesh(new T.BoxGeometry(0.15, 0.022, 0.05), darkMat);
    slot.position.set(0, -0.48, 0.55);
    g.add(cord, bell, lip, slot);
    return g;
  }

  _buildSailorScarf() {
    const scarf = new T.Group();
    scarf.name = 'sailor';
    const navyMat = new T.MeshStandardMaterial({ color: 0x1e578f, roughness: 0.65 });
    const whiteMat = new T.MeshStandardMaterial({ color: 0xfffdf6, roughness: 0.6 });
    const redMat = new T.MeshStandardMaterial({ color: 0xdc3f22, roughness: 0.55 });
    const goldMat = new T.MeshStandardMaterial({ color: 0xffc940, roughness: 0.28, metalness: 0.6 });

    const collar = new T.Mesh(new T.TorusGeometry(0.66, 0.078, 12, 32), navyMat);
    collar.rotation.x = Math.PI / 2 + 0.32;
    collar.scale.set(1.04, 1.16, 1);

    const trim = new T.Mesh(new T.TorusGeometry(0.688, 0.024, 8, 32), whiteMat);
    trim.rotation.x = Math.PI / 2 + 0.32;
    trim.scale.set(1.04, 1.16, 1);
    trim.position.y = 0.032;

    // 胸前红领结与黄金小船锚徽章（贴合新版 e295c36 饱满圆润咽喉与前胸白毛外侧）
    const knot = new T.Mesh(new T.SphereGeometry(0.088, 12, 10), redMat);
    knot.position.set(0, -0.16, 0.78);
    [-1, 1].forEach((s) => {
      const tail = new T.Mesh(new T.ConeGeometry(0.07, 0.27, 8), redMat);
      tail.position.set(s * 0.085, -0.29, 0.79);
      tail.rotation.z = s * 0.28;
      tail.rotation.x = Math.PI + 0.16;
      scarf.add(tail);
    });
    const medal = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.024, 14), goldMat);
    medal.rotation.x = Math.PI / 2;
    medal.position.set(0, -0.16, 0.855);

    scarf.add(collar, trim, knot, medal);
    return scarf;
  }

  setCosmetic(id = 'none') {
    this.cosmeticId = id || 'none';
    for (const child of this.headCosmetics.children) {
      child.visible = child.name === this.cosmeticId;
    }
    this.neckSailor.visible = this.cosmeticId === 'sailor';
    this.neckBell.visible = this.cosmeticId === 'bell';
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
    this._shadowVisible = visible;
    this._shadowAirHeight = airHeight;
    this._applyGroundShadowNow();
  }

  _applyGroundShadowNow() {
    if (!this.ready) return;
    const visible = this._shadowVisible;
    const airHeight = this._shadowAirHeight;
    const fade = Math.max(0.12, 1 - airHeight * 0.24);
    for (const s of this.shades) {
      s.mesh.visible = visible;
      if (visible) {
        s.mesh.position.y = 0.006 - airHeight / CAT_SCALE;
        s.mesh.material.opacity = Math.min(s.mesh.material.opacity || s.baseOp, s.baseOp) * fade;
      }
    }
  }

  // 同步海湾白昼/落日/星夜与山洞暖光至新版动态丝绒毛发着色器
  syncEnvironmentLight(nightLevel = 0, tunnelBlend = 0) {
    if (!this.strands || this.strands.length === 0) return;
    let r = 1.0 - nightLevel * 0.52;
    let g = 0.993 - nightLevel * 0.41;
    let b = 0.979 - nightLevel * 0.13;
    if (tunnelBlend > 0.01) {
      r = r * (1 - tunnelBlend * 0.18) + 0.95 * (tunnelBlend * 0.18);
      g = g * (1 - tunnelBlend * 0.28) + 0.76 * (tunnelBlend * 0.28);
      b = b * (1 - tunnelBlend * 0.42) + 0.54 * (tunnelBlend * 0.42);
    }
    for (const layer of this.strands) {
      if (layer.material?.uniforms?.environment) {
        layer.material.uniforms.environment.value.setRGB(r, g, b);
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

    const {
      surfboard = false,
      copter = false,
      copterSpeed = 28,
      shield = false,
      fever = false,
      nightLevel = 0,
      tunnelBlend = 0,
    } = equipments;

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
        alert: pose.alert ?? (fever ? 0.55 : 0),
        meow: meowOpen,
      });
      // 在 cat.update (含 place() 动态猫爪与尾巴投影更新) 之后修正空中阴影贴地偏移
      this._applyGroundShadowNow();
      this.syncEnvironmentLight(nightLevel, tunnelBlend);
    }
    this.surfboard.visible = surfboard;
    this.copter.visible = copter;
    if (copter) {
      // 戴草帽或皇冠时自动微抬竹蜻蜓高度，确保两者叠戴精致不穿模
      const tallHat = this.cosmeticId === 'straw_hat' || this.cosmeticId === 'crown';
      // 尖帽子更高，竹蜻蜓要架到帽尖上面
      this.copter.position.y = this.cosmeticId === 'wizard' ? 1.17 : this.cosmeticId === 'santa' ? 1.02 : tallHat ? 0.79 : 0.59;
      if (this.rotor) this.rotor.rotation.y += copterSpeed * dt;
    }
    this.shieldRing.visible = shield;
    if (shield) {
      this.shieldRing.rotation.y += dt * 1.9;
    }
    this.feverAura.visible = fever;
    if (fever) {
      this.feverAura.rotation.y -= dt * 4.5;
      const pulse = 1 + Math.sin(this.time * 14) * 0.08;
      this.feverAura.scale.set(pulse, 1, pulse);
    }

    // 领巾和铃铛动态跟随新版真猫饱满颈胸高度与俯伏姿态
    const neck = this.neckBell.visible ? this.neckBell : this.neckSailor;
    if (neck.visible && this.cat && this.cat.head) {
      neck.position.set(
        this.cat.head.position.x * 0.55,
        this.cat.head.position.y - 0.34,
        this.cat.head.position.z - 0.16
      );
      neck.rotation.y = this.cat.head.rotation.y * 0.45;
    }
  }
}
