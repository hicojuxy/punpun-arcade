// 胖胖大跑酷 (Punpun 3D Lane Runner) — 类似《地铁跑酷 / 神庙逃亡》的 3D 透视三跑道物理与渲染引擎

import { RUN_CFG, SKY_THEMES, WORLD } from './config.js';
import { sound } from './audio.js';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)}, ${Math.round(a[1] + (b[1] - a[1]) * t)}, ${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}

export class PunpunRunnerMode {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = 'ready'; // 'ready' | 'playing' | 'paused' | 'crashed'
    this.score = 0;
    this.distanceAcc = 0;
    this.snacksTotal = 0;
    this.snackStreak = 0;
    this.snackStreakTimer = 0;

    this.speed = RUN_CFG.BASE_SPEED;
    this.roadPhase = 0;
    this.spawnTimer = 0;
    this.patternCount = 0;

    // 胖胖三跑道状态：lane 取 -1 (左)、0 (中)、1 (右)
    this.player = {
      targetLane: 0,
      lanePos: 0,       // 平滑插值横坐标 (-1 ~ +1)
      leanAngle: 0,     // 变道压弯倾角
      jumpY: 0,         // 离地高度 (>= 0)
      vy: 0,
      slideTimer: 0,    // > 0 表示正处于液化猫饼滑铲状态（身体高度减半可钻高架横梁）
      runCycle: 0,      // 后脚丫交替蹬地相位
    };

    // 护盾与磁铁状态（克制平衡：滑板护盾最多同时持有 1 块！）
    this.boardCharge = 0;     // 0 ~ RUN_CFG.BOARD_SNACKS_NEEDED (10)
    this.hasHoverboard = false;
    this.magnetTimer = 0;
    this.invincibleTimer = 0;

    this.obstacles = [];      // { z, lane, kind: 'low' | 'high' | 'bus' }
    this.coins = [];          // { z, lane, height, kind: 'snack' | 'magnet' | 'board', collected }
    this.scenery = [];        // 道路两侧路灯/猫树景观柱
    this.particles = [];
    this.floatingTexts = [];

    this.hitFlash = 0;
    this.shakeTimer = 0;
    this.shakeOffset = { x: 0, y: 0 };
    this.elapsed = 0;

    // 初始化两侧远近景观树/猫路灯
    for (let z = 120; z <= RUN_CFG.Z_SPAWN; z += 190) {
      this.scenery.push({ z, side: -1, variant: (z / 190) % 2 });
      this.scenery.push({ z, side: 1, variant: (z / 190 + 1) % 2 });
    }
  }

  // ============ 3D 透视相机投影核心公式 ============
  // 将世界空间 (laneOffset: -1.5~+1.5, altitudeY: >=0, depthZ: -60~1250) 投影至 420x640 屏幕像素
  project(laneOffset, altitudeY, z) {
    // 非线性透视因子：近大远小，赋予强烈的《地铁跑酷》纵深冲刺感
    const camDist = 260;
    const clampedZ = Math.max(-45, z);
    const scale = camDist / (camDist + Math.max(0, clampedZ));
    // 归一化路面插值 (z = Z_PLAYER 时约在近景基准线，z = Z_SPAWN 时趋近地平线)
    const refScale = camDist / (camDist + RUN_CFG.Z_PLAYER);
    const farScale = camDist / (camDist + RUN_CFG.Z_SPAWN);
    const t = Math.max(-0.18, Math.min(1, (refScale - scale) / (refScale - farScale)));

    const roadHalfW = RUN_CFG.ROAD_NEAR_HALF_W + (RUN_CFG.ROAD_FAR_HALF_W - RUN_CFG.ROAD_NEAR_HALF_W) * t;
    const groundY = RUN_CFG.GROUND_NEAR_Y + (RUN_CFG.HORIZON_Y - RUN_CFG.GROUND_NEAR_Y) * t;

    // 三条跑道中心分别位于 -2/3, 0, +2/3 的路面半宽处
    const screenX = WORLD.WIDTH / 2 + laneOffset * (roadHalfW * 0.66);
    const visualScale = scale / refScale;
    const screenY = groundY - altitudeY * visualScale;

    return { x: screenX, y: screenY, groundY, scale: visualScale, roadHalfW };
  }

  // ============ 玩家四大动作指令（左移、右移、跳跃、液化滑铲/空中速降） ============
  startIfReady() {
    if (this.state === 'ready') {
      this.state = 'playing';
      // 刷出前方第一波友好引导冻干串
      this.spawnCoinLine(0, 420, 5, 0);
      this.spawnWave(760);
      this.spawnWave(1120);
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
    this.startIfReady();
    if (this.state !== 'playing') return;

    const next = Math.max(-1, Math.min(1, this.player.targetLane + delta));
    if (next !== this.player.targetLane) {
      this.player.targetLane = next;
      this.player.leanAngle = delta * 0.34;
      sound.playLaneSwitch();
    }
  }

  jump() {
    if (this.state === 'crashed') return;
    const justStarted = this.startIfReady();
    if (this.state !== 'playing') return;
    if (justStarted) {
      sound.playJump();
      this.player.vy = RUN_CFG.JUMP_VY * 0.85;
      return;
    }

    // 地面或刚离地极短缓冲内允许起跳，且起跳立即取消滑铲态
    if (this.player.jumpY <= 6) {
      this.player.jumpY = 1;
      this.player.vy = RUN_CFG.JUMP_VY;
      this.player.slideTimer = 0;
      sound.playJump();
      this.spawnDust(this.player.lanePos, 8);
    }
  }

  slide() {
    if (this.state === 'crashed') return;
    this.startIfReady();
    if (this.state !== 'playing') return;

    // 若在半空中按下滑：触发《地铁跑酷》标志性「急速下砸落地 + 顺接滑铲」！
    if (this.player.jumpY > 8) {
      this.player.vy = RUN_CFG.FAST_DROP_VY;
    }
    this.player.slideTimer = RUN_CFG.SLIDE_DURATION;
    sound.playSlide();
  }

  // ============ 关卡波次生成器（严格保证每次至少有 1 条 100% 可通行安全路线，绝不生成死局！） ============
  spawnWave(zBase) {
    this.patternCount++;
    const lanes = [-1, 0, 1];
    // 随机挑一条确保不会全是巨型不可越过巴士墙的生路
    const safeLane = lanes[Math.floor(Math.random() * 3)];
    // 随着波次推进，安全通道上也可以放能跳过的矮纸箱或能滑铲钻过的高架门，锻炼全套身法！
    const safeAction = this.patternCount <= 2 ? 'open' : ['open', 'low', 'high'][Math.floor(Math.random() * 3)];

    for (const lane of lanes) {
      if (lane === safeLane) {
        if (safeAction === 'low') {
          this.obstacles.push({ z: zBase, lane, kind: 'low' });
          // 矮箱上方架一串抛物线引导冻干，提示玩家跳起来吃！
          this.spawnJumpArcCoins(lane, zBase);
        } else if (safeAction === 'high') {
          this.obstacles.push({ z: zBase, lane, kind: 'high' });
          // 高架门下方贴地放一串冻干，提示玩家滑铲钻过去吃！
          this.spawnCoinLine(lane, zBase - 75, 3, 0);
        } else {
          // 畅通跑道放一串冻干或稀有道具
          this.spawnCoinLine(lane, zBase - 90, 4, 0);
        }
      } else {
        // 其余两条跑道按概率刷出巨型猫罐头巴士、矮纸箱、高架门或留空
        const roll = Math.random();
        if (roll < 0.44) {
          this.obstacles.push({ z: zBase, lane, kind: 'bus' });
        } else if (roll < 0.68) {
          this.obstacles.push({ z: zBase, lane, kind: 'low' });
        } else if (roll < 0.86) {
          this.obstacles.push({ z: zBase, lane, kind: 'high' });
        }
      }
    }

    // 每隔约 7 波在随机跑道刷出一颗 🧲 猫薄荷吸铁石（或未拥有滑板时极小概率刷 🛹 悬浮滑板）
    if (this.patternCount % 7 === 4) {
      const bonusLane = lanes[Math.floor(Math.random() * 3)];
      const bonusKind = !this.hasHoverboard && Math.random() < 0.35 ? 'board' : 'magnet';
      this.coins.push({
        z: zBase + 155,
        lane: bonusLane,
        height: 22,
        kind: bonusKind,
        collected: false,
      });
    }
  }

  spawnCoinLine(lane, zStart, count, height = 14) {
    for (let i = 0; i < count; i++) {
      this.coins.push({
        z: zStart + i * 58,
        lane,
        height,
        kind: 'snack',
        collected: false,
      });
    }
  }

  spawnJumpArcCoins(lane, zCenter) {
    const offsets = [
      [-110, 26],
      [-55, 68],
      [0, 88],
      [55, 68],
      [110, 26],
    ];
    for (const [dz, h] of offsets) {
      this.coins.push({
        z: zCenter + dz,
        lane,
        height: h,
        kind: 'snack',
        collected: false,
      });
    }
  }

  // ============ 帧物理更新 ============
  update(dt, onCrashCallback) {
    this.elapsed += dt;

    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.8);
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.shakeOffset.x = (Math.random() - 0.5) * 9;
      this.shakeOffset.y = (Math.random() - 0.5) * 9;
    } else {
      this.shakeOffset.x = 0;
      this.shakeOffset.y = 0;
    }

    this.updateParticles(dt);

    if (this.state === 'ready') {
      this.player.runCycle += dt * 7;
      return;
    }

    if (this.state !== 'playing') return;

    // 1. 速度递增与里程计分
    this.speed = Math.min(RUN_CFG.MAX_SPEED, this.speed + RUN_CFG.SPEED_ACCEL * dt);
    const dz = this.speed * dt;
    this.roadPhase = (this.roadPhase + dz) % 160;
    this.distanceAcc += dz * 0.032;
    if (this.distanceAcc >= 1) {
      const pts = Math.floor(this.distanceAcc);
      this.score += pts;
      this.distanceAcc -= pts;
    }

    // 2. 胖胖横向变道弹簧、跳跃抛物线与液化滑铲计时
    const p = this.player;
    const laneDiff = p.targetLane - p.lanePos;
    p.lanePos += laneDiff * Math.min(1, dt * 16);
    p.leanAngle += (laneDiff * 0.35 - p.leanAngle) * Math.min(1, dt * 14);
    p.runCycle += dt * (this.speed * 0.032);

    if (p.jumpY > 0 || p.vy !== 0) {
      p.jumpY += p.vy * dt;
      p.vy -= RUN_CFG.JUMP_GRAVITY * dt;
      if (p.jumpY <= 0) {
        p.jumpY = 0;
        p.vy = 0;
      }
    }

    if (p.slideTimer > 0) {
      p.slideTimer = Math.max(0, p.slideTimer - dt);
    }

    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.snackStreakTimer > 0) {
      this.snackStreakTimer -= dt;
      if (this.snackStreakTimer <= 0) this.snackStreak = 0;
    }

    // 3. 两侧景观循环滚动
    for (const sc of this.scenery) {
      sc.z -= dz;
      if (sc.z < RUN_CFG.Z_DESPAWN) {
        sc.z += 190 * 7;
      }
    }

    // 4. 定期在远端地平线生成新障碍波次
    this.spawnTimer -= dz;
    if (this.spawnTimer <= 0) {
      this.spawnWave(RUN_CFG.Z_SPAWN);
      // 随速度略微拉开间距，保证高速下依然有充裕反应窗口
      this.spawnTimer = 330 + (this.speed - RUN_CFG.BASE_SPEED) * 0.28;
    }

    // 5. 冻干与道具磁吸及拾取判定
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z -= dz;

      // 🧲 猫薄荷磁铁激活时：前方近距离所有跑道的冻干自动飞向胖胖！
      if (!c.collected && c.kind === 'snack' && this.magnetTimer > 0 && c.z < 460 && c.z > 20) {
        c.lane += (p.lanePos - c.lane) * Math.min(1, dt * 11);
        c.height += (p.jumpY + 24 - c.height) * Math.min(1, dt * 11);
      }

      if (!c.collected && Math.abs(c.z - RUN_CFG.Z_PLAYER) < 42) {
        const laneClose = Math.abs(c.lane - p.lanePos) < 0.48;
        const heightClose = Math.abs((c.height || 14) - (p.jumpY + 24)) < 54;
        if (laneClose && heightClose) {
          c.collected = true;
          this.onCollectItem(c);
        }
      }

      if (c.z < RUN_CFG.Z_DESPAWN || c.collected) {
        this.coins.splice(i, 1);
      }
    }

    // 6. 3D 障碍物精确三维碰撞判定
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const ob = this.obstacles[i];
      ob.z -= dz;

      // 障碍物厚度区间
      const halfDepth = ob.kind === 'bus' ? 52 : 24;
      if (
        this.invincibleTimer <= 0 &&
        Math.abs(ob.z - RUN_CFG.Z_PLAYER) < halfDepth &&
        Math.abs(ob.lane - p.lanePos) < 0.41
      ) {
        let collided = false;
        if (ob.kind === 'low') {
          // 矮纸箱：离地跳跃高度 < 44 则撞上
          if (p.jumpY < 44) collided = true;
        } else if (ob.kind === 'high') {
          // 高架门：必须处于滑铲态 (slideTimer > 0 且未高跳) 才能钻过！
          if (!(p.slideTimer > 0 && p.jumpY < 22)) collided = true;
        } else if (ob.kind === 'bus') {
          // 巨型猫罐头巴士：全高度阻挡（除非脚踩高跳极高？不可越过，必须变道）
          if (p.jumpY < 115) collided = true;
        }

        if (collided) {
          if (this.hasHoverboard) {
            // 🛹 小鱼干悬浮滑板替胖胖挡下致命一击并炸碎眼前障碍！
            this.hasHoverboard = false;
            this.boardCharge = 0;
            this.invincibleTimer = 1.3;
            this.shakeTimer = 0.28;
            this.hitFlash = 0.35;
            sound.playShieldSave();
            const pt = this.project(p.lanePos, p.jumpY + 30, RUN_CFG.Z_PLAYER);
            this.spawnFloatingText(pt.x, pt.y - 36, '🛹 滑板挡伤救驾！', '#A8F0C6', 20);
            this.spawnBurst(pt.x, pt.y, '#74C0FC', 20);
            this.obstacles.splice(i, 1);
            continue;
          } else {
            // 正式撞晕结束本局
            this.state = 'crashed';
            this.shakeTimer = 0.38;
            this.hitFlash = 0.55;
            sound.playCrash();
            if (onCrashCallback) onCrashCallback();
            return;
          }
        }
      }

      if (ob.z < RUN_CFG.Z_DESPAWN) {
        this.obstacles.splice(i, 1);
      }
    }
  }

  onCollectItem(c) {
    const pt = this.project(this.player.lanePos, this.player.jumpY + 34, RUN_CFG.Z_PLAYER);
    if (c.kind === 'magnet') {
      this.magnetTimer = RUN_CFG.MAGNET_DURATION;
      sound.playPowerUp(true);
      this.spawnFloatingText(pt.x, pt.y - 30, '🧲 猫薄荷吸铁石！', '#FFD166', 20);
      this.spawnBurst(pt.x, pt.y, '#FFD166', 16);
    } else if (c.kind === 'board') {
      this.hasHoverboard = true;
      this.boardCharge = RUN_CFG.BOARD_SNACKS_NEEDED;
      sound.playPowerUp(false);
      this.spawnFloatingText(pt.x, pt.y - 30, '🛹 鱼骨滑板护体！', '#A8F0C6', 20);
      this.spawnBurst(pt.x, pt.y, '#74C0FC', 16);
    } else {
      this.snacksTotal++;
      this.score += 5;
      this.snackStreak++;
      this.snackStreakTimer = 1.1;
      sound.playSnack(this.snackStreak);
      this.spawnBurst(pt.x, pt.y, '#FFE285', 6);

      if (!this.hasHoverboard) {
        this.boardCharge++;
        if (this.boardCharge >= RUN_CFG.BOARD_SNACKS_NEEDED) {
          this.hasHoverboard = true;
          this.boardCharge = RUN_CFG.BOARD_SNACKS_NEEDED;
          sound.playPowerUp(false);
          this.spawnFloatingText(pt.x, pt.y - 34, '🛹 集满冻干 · 滑板护盾激活！', '#A8F0C6', 18);
        }
      }
    }
  }

  spawnDust(lanePos, count = 6) {
    const pt = this.project(lanePos, 0, RUN_CFG.Z_PLAYER);
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: pt.x + (Math.random() - 0.5) * 24,
        y: pt.y,
        vx: (Math.random() - 0.5) * 110,
        vy: -30 - Math.random() * 65,
        size: 4 + Math.random() * 4,
        color: '#FFFDF7',
        alpha: 0.85,
        life: 0.35 + Math.random() * 0.2,
      });
    }
  }

  spawnBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      const sp = 60 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        size: 3 + Math.random() * 4,
        color,
        alpha: 1,
        life: 0.42 + Math.random() * 0.2,
      });
    }
  }

  spawnFloatingText(x, y, text, color = '#FFD166', fontSize = 18) {
    this.floatingTexts.push({
      x: Math.max(95, Math.min(WORLD.WIDTH - 95, x)),
      y,
      vy: -50,
      text,
      color,
      fontSize,
      scale: 0.6,
      alpha: 1,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.alpha = Math.min(1, p.life * 2.5);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.scale += (1 - ft.scale) * Math.min(1, dt * 15);
      ft.alpha = Math.min(1, ft.life / (ft.maxLife * 0.4));
    }
  }

  // ============ 3D 透视跑酷全场景渲染 ============
  render(ctx, dpr) {
    ctx.save();
    ctx.scale(dpr, dpr);

    if (this.shakeOffset.x !== 0 || this.shakeOffset.y !== 0) {
      ctx.translate(this.shakeOffset.x, this.shakeOffset.y);
    }

    const equivStageScore = Math.floor(this.score / 22);
    const theme = this.getTheme(equivStageScore);

    // 1. 远方天际线与草地平原
    this.drawBackdropAndRoad(ctx, theme);

    // 2. 按 Z 从远到近（画家算法 Painter's Algorithm）排序绘制所有 3D 实体（路灯树、障碍物、冻干、玩家胖胖）
    const drawList = [];

    for (const sc of this.scenery) {
      if (sc.z > -30) drawList.push({ z: sc.z, type: 'scenery', obj: sc });
    }
    for (const ob of this.obstacles) {
      drawList.push({ z: ob.z, type: 'obstacle', obj: ob });
    }
    for (const c of this.coins) {
      if (!c.collected) drawList.push({ z: c.z, type: 'coin', obj: c });
    }
    drawList.push({ z: RUN_CFG.Z_PLAYER, type: 'player', obj: this.player });

    drawList.sort((a, b) => b.z - a.z);

    for (const item of drawList) {
      if (item.type === 'scenery') this.drawSceneryItem(ctx, item.obj);
      else if (item.type === 'obstacle') this.drawObstacle3D(ctx, item.obj);
      else if (item.type === 'coin') this.drawCoin3D(ctx, item.obj);
      else if (item.type === 'player') this.drawRunnerPunpun3D(ctx);
    }

    // 3. 粒子与浮动字
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.scale(ft.scale, ft.scale);
      ctx.globalAlpha = Math.max(0, ft.alpha);
      ctx.font = `900 ${ft.fontSize}px "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4.8;
      ctx.strokeStyle = '#1E2A24';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }

    // 4. 磁铁激活倒计时胶囊（画布左上内嵌提示）
    if (this.magnetTimer > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(30, 42, 36, 0.85)';
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(12, 12, 126, 28, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFD166';
      ctx.font = '800 12px "Avenir Next", "PingFang SC", sans-serif';
      ctx.fillText(`🧲 吸金磁铁 ${this.magnetTimer.toFixed(1)}s`, 22, 30);
      ctx.restore();
    }

    // 5. 待机滑动/按键起跑引导 或 暂停遮罩
    if (this.state === 'ready') {
      this.drawReadyOverlay(ctx);
    } else if (this.state === 'paused') {
      this.drawPausedOverlay(ctx);
    }

    if (this.hitFlash > 0.01) {
      ctx.fillStyle = `rgba(255, 250, 240, ${this.hitFlash})`;
      ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    }

    ctx.restore();
  }

  getTheme(equivScore) {
    let idx = 0;
    for (let i = SKY_THEMES.length - 1; i >= 0; i--) {
      if (equivScore >= SKY_THEMES[i].minScore) {
        idx = i;
        break;
      }
    }
    const cur = SKY_THEMES[idx];
    const next = SKY_THEMES[idx + 1];
    if (!next) return cur;
    const t = Math.max(0, Math.min(1, (equivScore - (next.minScore - 5)) / 5));
    if (t <= 0) return cur;
    return {
      top: lerpColor(cur.top, next.top, t),
      mid: lerpColor(cur.mid, next.mid, t),
      bot: lerpColor(cur.bot, next.bot, t),
      city: lerpColor(cur.city, next.city, t),
      stars: cur.stars + (next.stars - cur.stars) * t,
    };
  }

  drawBackdropAndRoad(ctx, theme) {
    const hy = RUN_CFG.HORIZON_Y;

    // 天空渐变
    const sky = ctx.createLinearGradient(0, 0, 0, hy);
    sky.addColorStop(0, theme.top);
    sky.addColorStop(0.65, theme.mid);
    sky.addColorStop(1, theme.bot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD.WIDTH, hy);

    // 远方工坊城市剪影
    ctx.fillStyle = theme.city;
    const buildings = [
      [10, 44, 48],
      [62, 62, 38],
      [106, 36, 52],
      [165, 58, 32],
      [226, 48, 44],
      [276, 68, 42],
      [324, 40, 48],
      [376, 55, 36],
    ];
    for (const [bx, bh, bw] of buildings) {
      ctx.fillRect(bx, hy - bh, bw, bh);
    }
    // 胖胖钟楼猫耳地标
    ctx.beginPath();
    ctx.moveTo(196, hy - 74);
    ctx.lineTo(203, hy - 88);
    ctx.lineTo(210, hy - 74);
    ctx.moveTo(210, hy - 74);
    ctx.lineTo(217, hy - 88);
    ctx.lineTo(224, hy - 74);
    ctx.rect(196, hy - 74, 28, 74);
    ctx.fill();

    // 地平线以下两侧草坪底色
    const grass = ctx.createLinearGradient(0, hy, 0, WORLD.HEIGHT);
    grass.addColorStop(0, theme.stars > 0.5 ? '#264438' : '#96CD92');
    grass.addColorStop(1, theme.stars > 0.5 ? '#1B3128' : '#6BAF6B');
    ctx.fillStyle = grass;
    ctx.fillRect(0, hy, WORLD.WIDTH, WORLD.HEIGHT - hy);

    // 3D 梯形主跑道与两侧奶油路肩
    const farL = this.project(-1.5, 0, RUN_CFG.Z_SPAWN);
    const farR = this.project(1.5, 0, RUN_CFG.Z_SPAWN);
    const nearL = this.project(-1.5, 0, -45);
    const nearR = this.project(1.5, 0, -45);

    // 外层木栈道护边路肩
    ctx.fillStyle = '#A34D36';
    ctx.beginPath();
    ctx.moveTo(farL.x - 4, hy);
    ctx.lineTo(farR.x + 4, hy);
    ctx.lineTo(nearR.x + 22, nearR.groundY);
    ctx.lineTo(nearL.x - 22, nearL.groundY);
    ctx.closePath();
    ctx.fill();

    // 暖砂岩奶油三跑道路面
    const roadGrad = ctx.createLinearGradient(0, hy, 0, WORLD.HEIGHT);
    roadGrad.addColorStop(0, '#E3D7C1');
    roadGrad.addColorStop(1, '#F3ECE0');
    ctx.fillStyle = roadGrad;
    ctx.beginPath();
    ctx.moveTo(farL.x, hy);
    ctx.lineTo(farR.x, hy);
    ctx.lineTo(nearR.x, nearR.groundY);
    ctx.lineTo(nearL.x, nearL.groundY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#1E2A24';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 横向枕木透视移动横条（强化高速前进参照感！）
    ctx.strokeStyle = 'rgba(30, 42, 36, 0.12)';
    for (let z = (160 - this.roadPhase); z < RUN_CFG.Z_SPAWN; z += 160) {
      const pL = this.project(-1.5, 0, z);
      const pR = this.project(1.5, 0, z);
      ctx.lineWidth = Math.max(1, 2.5 * pL.scale);
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.groundY);
      ctx.lineTo(pR.x, pR.groundY);
      ctx.stroke();
    }

    // 左中右三条跑道之间的两条白色透视虚线分隔带
    [-0.5, 0.5].forEach((divLane) => {
      for (let z = (80 - (this.roadPhase % 80)); z < RUN_CFG.Z_SPAWN; z += 80) {
        const p1 = this.project(divLane, 0, z);
        const p2 = this.project(divLane, 0, Math.min(RUN_CFG.Z_SPAWN, z + 42));
        ctx.strokeStyle = 'rgba(36, 69, 54, 0.34)';
        ctx.lineWidth = Math.max(1, 3.2 * p1.scale);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.groundY);
        ctx.lineTo(p2.x, p2.groundY);
        ctx.stroke();
      }
    });
  }

  drawSceneryItem(ctx, sc) {
    const pt = this.project(sc.side * 1.88, 0, sc.z);
    const s = pt.scale;
    if (s < 0.08) return;

    ctx.save();
    ctx.translate(pt.x, pt.groundY);
    ctx.scale(s, s);

    if (sc.variant === 0) {
      // 圆球灌木猫爬树
      ctx.fillStyle = '#7A5438';
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 2.2;
      ctx.fillRect(-5, -42, 10, 42);
      ctx.strokeRect(-5, -42, 10, 42);

      ctx.fillStyle = '#4E9A67';
      ctx.beginPath();
      ctx.arc(0, -54, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // 暖光工坊小路灯
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -68);
      ctx.lineTo(-sc.side * 14, -68);
      ctx.stroke();

      ctx.fillStyle = '#FFD670';
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-sc.side * 14, -62, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  // 绘制三大类立体 3D 障碍物
  drawObstacle3D(ctx, ob) {
    const pt = this.project(ob.lane, 0, ob.z);
    const s = pt.scale;
    if (s < 0.06) return;

    ctx.save();
    ctx.translate(pt.x, pt.groundY);
    ctx.scale(s, s);

    // 地面投影阴影
    ctx.fillStyle = 'rgba(30, 42, 36, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 42, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    if (ob.kind === 'low') {
      // 🚧 矮瓦楞快递箱路障（提示：⬆️ 上跳越过！）
      const w = 78;
      const h = 44;
      // 顶面透视立体层
      ctx.fillStyle = '#E8BE8B';
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h);
      ctx.lineTo(-w * 0.43, -h - 12);
      ctx.lineTo(w * 0.43, -h - 12);
      ctx.lineTo(w / 2, -h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 正面箱体
      ctx.fillStyle = '#D49E66';
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h, w, h, 4);
      ctx.fill();
      ctx.stroke();

      // 红白警示斜纹条 + 向上跳小箭头
      ctx.fillStyle = '#FFFDF7';
      ctx.fillRect(-w / 2 + 6, -h + 8, w - 12, 12);
      ctx.fillStyle = '#C94A38';
      for (let sx = -w / 2 + 8; sx < w / 2 - 12; sx += 16) {
        ctx.fillRect(sx, -h + 8, 8, 12);
      }
      ctx.fillStyle = '#1E2A24';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▲ 跳', 0, -9);
    } else if (ob.kind === 'high') {
      // ⛩️ 高架门横梁（底部悬空 48px，提示：⬇️ 液化滑铲钻过！）
      const w = 84;
      const legW = 10;
      const totalH = 104;
      const clearH = 50;

      // 左右立柱支架
      ctx.fillStyle = '#4A5D52';
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 2.4;
      ctx.fillRect(-w / 2, -totalH, legW, totalH);
      ctx.strokeRect(-w / 2, -totalH, legW, totalH);
      ctx.fillRect(w / 2 - legW, -totalH, legW, totalH);
      ctx.strokeRect(w / 2 - legW, -totalH, legW, totalH);

      // 上方横挡招牌板
      const boardH = totalH - clearH;
      ctx.fillStyle = '#244536';
      ctx.beginPath();
      ctx.roundRect(-w / 2 - 3, -totalH, w + 6, boardH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFD670';
      ctx.font = '900 14px "Avenir Next", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▼ 滑铲钻过', 0, -totalH + boardH / 2 + 5);
    } else if (ob.kind === 'bus') {
      // 🚃 巨型猫罐头双层巴士车厢（不可跳跃/不可钻过，必须 ⬅️/➡️ 左右变道！）
      const w = 86;
      const h = 114;

      // 车顶透视盖
      ctx.fillStyle = '#E07A5F';
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4, -h);
      ctx.lineTo(-w * 0.41, -h - 18);
      ctx.lineTo(w * 0.41, -h - 18);
      ctx.lineTo(w / 2 - 4, -h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 车头主厢体（《地铁跑酷》经典迎面列车质感！）
      ctx.fillStyle = '#C94A38';
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h, w, h - 6, 10);
      ctx.fill();
      ctx.stroke();

      // 奶油白腰线与风挡玻璃窗
      ctx.fillStyle = '#FFF8EB';
      ctx.fillRect(-w / 2 + 3, -52, w - 6, 22);

      ctx.fillStyle = '#263C42';
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 10, -h + 14, w - 20, 38, 6);
      ctx.fill();
      ctx.stroke();

      // 玻璃斜高光
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-18, -h + 44);
      ctx.lineTo(-4, -h + 20);
      ctx.stroke();

      // 两侧圆大灯 & 猫咪车标
      ctx.fillStyle = '#FFD166';
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 2;
      [-24, 24].forEach((lx) => {
        ctx.beginPath();
        ctx.arc(lx, -22, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      ctx.fillStyle = '#A34D36';
      ctx.font = '900 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PUNPUN BUS', 0, -37);
    }

    ctx.restore();
  }

  drawCoin3D(ctx, c) {
    const pt = this.project(c.lane, c.height || 14, c.z);
    const s = pt.scale;
    if (s < 0.06) return;

    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.scale(s, s);

    if (c.kind === 'magnet') {
      // 🧲 红蓝U型猫薄荷吸铁石
      const bob = Math.sin(this.elapsed * 6 + c.z * 0.02) * 4;
      ctx.translate(0, bob);
      ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = 7;
      ctx.strokeStyle = '#E05A47';
      ctx.beginPath();
      ctx.arc(0, 2, 11, Math.PI, 0, false);
      ctx.lineTo(11, 11);
      ctx.moveTo(-11, 2);
      ctx.lineTo(-11, 11);
      ctx.stroke();

      ctx.fillStyle = '#E9ECEF';
      ctx.fillRect(-14.5, 8, 7, 6);
      ctx.fillRect(7.5, 8, 7, 6);
    } else if (c.kind === 'board') {
      // 🛹 小鱼干悬浮滑板道具
      const bob = Math.sin(this.elapsed * 6) * 4;
      ctx.translate(0, bob);
      ctx.fillStyle = '#4DABF7';
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 8, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // 🧀 旋转金黄芝士冻干金币
      const spinW = Math.max(0.32, Math.abs(Math.cos(this.elapsed * 5 + c.z * 0.015)));
      ctx.scale(spinW, 1);
      ctx.fillStyle = '#FFD166';
      ctx.strokeStyle = '#5C3B11';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFF6D6';
      ctx.beginPath();
      ctx.arc(-3, -3, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ============ 背后 3D 追尾视角：粉肉垫蹬地狂奔 / 凌空跃起 / 液化猫饼滑铲的胖胖猫！ ============
  drawRunnerPunpun3D(ctx) {
    if (this.invincibleTimer > 0 && Math.floor(this.elapsed * 18) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.48;
      this._drawPlayerInternal(ctx);
      ctx.restore();
      return;
    }
    this._drawPlayerInternal(ctx);
  }

  _drawPlayerInternal(ctx) {
    const p = this.player;
    const groundPt = this.project(p.lanePos, 0, RUN_CFG.Z_PLAYER);
    const bodyPt = this.project(p.lanePos, p.jumpY, RUN_CFG.Z_PLAYER);
    const isSliding = p.slideTimer > 0 && p.jumpY < 18;

    // 1. 始终贴在跑道地面的柔和动态椭圆影子（跳得越高影子越小越淡，立体高度感瞬间清晰！）
    const shadowScale = Math.max(0.42, 1 - p.jumpY / 190);
    ctx.save();
    ctx.translate(groundPt.x, groundPt.groundY + 4);
    ctx.scale(shadowScale * (isSliding ? 1.32 : 1), shadowScale);
    ctx.fillStyle = 'rgba(30, 42, 36, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    const bobY = p.jumpY > 2 || isSliding ? 0 : Math.abs(Math.sin(p.runCycle)) * -6;
    ctx.translate(bodyPt.x, bodyPt.y + bobY);
    ctx.rotate(p.leanAngle);

    // 2. 🛹 脚下发光鱼骨悬浮滑板（当拥有 1 块滑板护盾时）
    if (this.hasHoverboard) {
      ctx.save();
      ctx.translate(0, 2);
      ctx.fillStyle = '#4DABF7';
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 36, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#FFFDF7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();
      ctx.restore();
    }

    // 液化猫饼滑铲形变：瞬间压成超宽超扁的流线型橘白猫饼！
    if (isSliding) {
      ctx.translate(0, 2);
      ctx.scale(1.38, 0.52);
    }

    // 3. 交替向后蹬起的雪白小后脚丫（露出粉红小肉垫🐾！）
    const leftStride = Math.sin(p.runCycle);
    const rightStride = Math.sin(p.runCycle + Math.PI);
    [
      [-13, leftStride],
      [13, rightStride],
    ].forEach(([fx, phase]) => {
      const lift = p.jumpY > 5 ? 0.6 : Math.max(0, phase);
      ctx.save();
      ctx.translate(fx, -6 - lift * 10);
      ctx.fillStyle = '#FFFDF9';
      ctx.strokeStyle = '#2B1B0E';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 7.5, 5.5 + lift * 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 迈步抬脚瞬间露出粉嫩脚底肉垫！
      if (lift > 0.25) {
        ctx.fillStyle = '#FF8FA3';
        ctx.beginPath();
        ctx.arc(0, 0.8, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    );

    // 4. 圆滚滚奶油橘白背影猫身与圆脑袋
    ctx.fillStyle = '#E8A464';
    ctx.strokeStyle = '#2B1B0E';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -25, 25, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 背部白色毛领围脖与橘猫虎斑纹
    ctx.strokeStyle = '#C47938';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    [-7, 0, 7].forEach((sx) => {
      ctx.beginPath();
      ctx.moveTo(sx * 1.4, -34);
      ctx.lineTo(sx * 1.6, -22);
      ctx.stroke();
    });

    // 圆脑袋 + 两只抖动的橘色猫耳朵
    [
      [-15, -56, -0.25],
      [15, -56, 0.25],
    ].forEach(([ex, ey, rot]) => {
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(rot);
      ctx.fillStyle = '#CC8342';
      ctx.strokeStyle = '#2B1B0E';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-8, 7);
      ctx.quadraticCurveTo(0, -10, 8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    ctx.fillStyle = '#EFA962';
    ctx.strokeStyle = '#2B1B0E';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -48, 21, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 后脑勺 M 虎斑纹
    ctx.strokeStyle = '#B86E2E';
    ctx.lineWidth = 2.5;
    [-5, 0, 5].forEach((hx) => {
      ctx.beginPath();
      ctx.moveTo(hx, -61);
      ctx.lineTo(hx * 0.8, -51);
      ctx.stroke();
    });

    // 5. 迎风飘扬的印泥红小披风（盖在背上随奔跑上下翻飞）
    const capeLift = Math.sin(p.runCycle * 2) * 3.5 + (p.jumpY > 5 ? 6 : 0);
    ctx.fillStyle = '#C94A38';
    ctx.strokeStyle = '#2B1B0E';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(-12, -37);
    ctx.lineTo(12, -37);
    ctx.quadraticCurveTo(20, -18 + capeLift, 15, -12 + capeLift);
    ctx.quadraticCurveTo(0, -16 + capeLift, -15, -12 + capeLift);
    ctx.quadraticCurveTo(-20, -18 + capeLift, -12, -37);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 6. 高高翘起左右欢快摇摆的奶油橘环纹尾巴！
    const tailSwing = Math.sin(p.runCycle * 0.9) * 12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#2B1B0E';
    ctx.lineWidth = 10.5;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(tailSwing * 0.7, -24, tailSwing, -34);
    ctx.stroke();

    ctx.strokeStyle = '#F2B572';
    ctx.lineWidth = 6.2;
    ctx.stroke();

    // 7. 撞晕旋转小金星
    if (this.state === 'crashed') {
      for (let i = 0; i < 3; i++) {
        const a = this.elapsed * 5 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = '#FFD166';
        ctx.font = '700 12px sans-serif';
        ctx.fillText('★', Math.cos(a) * 18 - 5, -68 + Math.sin(a) * 5);
      }
    }

    ctx.restore();
  }

  drawReadyOverlay(ctx) {
    const bounce = Math.sin(this.elapsed * 5.2) * 5;
    ctx.save();
    ctx.translate(WORLD.WIDTH / 2, WORLD.HEIGHT * 0.42 + bounce);

    ctx.fillStyle = 'rgba(30, 42, 36, 0.88)';
    ctx.strokeStyle = '#FFFDF7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-146, -28, 292, 56, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFD670';
    ctx.font = '800 14px "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🏃 滑动屏幕 / 按方向键即刻开跑！', 0, -5);
    ctx.fillStyle = '#EDE6D8';
    ctx.font = '700 11.5px "Avenir Next", "PingFang SC", sans-serif';
    ctx.fillText('⬅️➡️ 变道  ·  ⬆️ 跳跃  ·  ⬇️ 液化猫饼滑铲', 0, 14);
    ctx.restore();
  }

  drawPausedOverlay(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(30, 42, 36, 0.45)';
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    ctx.fillStyle = '#FFFDF7';
    ctx.strokeStyle = '#1E2A24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(WORLD.WIDTH / 2 - 110, WORLD.HEIGHT / 2 - 48, 220, 96, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E2A24';
    ctx.font = '900 20px "Avenir Next", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⏸ 跑酷暂停中', WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - 8);
    ctx.fillStyle = '#5F675B';
    ctx.font = '700 13px "Avenir Next", "PingFang SC", sans-serif';
    ctx.fillText('滑动或按任意方向键继续冲刺', WORLD.WIDTH / 2, WORLD.HEIGHT / 2 + 22);
    ctx.restore();
  }
}
