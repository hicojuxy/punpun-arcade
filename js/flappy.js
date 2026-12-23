// 飞天大胖胖 (Flappy Punpun Mode) — 竹蜻蜓扑腾钻管物理、剑麻立柱生成与纸箱头盔护盾状态机

import { WORLD } from './config.js';
import { sound } from './audio.js';

export class PunpunFlappyMode {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = 'ready'; // 'ready' | 'playing' | 'paused' | 'crashed'
    this.score = 0;
    this.snacksTotal = 0;
    this.perfectStreak = 0;

    this.cat = {
      x: WORLD.CAT_X,
      y: (WORLD.HEIGHT - WORLD.GROUND_H) * 0.46,
      vy: 0,
      angle: 0,
      flapSquash: 0,
      flapSquashVel: 0,
      wingPhase: 0,
      happyTimer: 0,
      blinkCooldown: 2.2,
      blinkDur: 0,
    };

    // 纸箱防撞头盔（集满 5 颗冻干激活，上限最多持有 1 顶）
    this.shieldCharge = 0;
    this.hasShield = false;
    this.invincibleTimer = 0;
    this.boostPipesLeft = 0;

    this.pipes = [];
    this.pickups = [];
    this.particles = [];
    this.floatingTexts = [];
    this.rainbowTrail = [];

    this.pipeCount = 0;
    this.distSinceLastPipe = 0;
    this.bgScroll = 0;
    this.groundScroll = 0;
    this.elapsed = 0;

    this.hitFlash = 0;
    this.shakeTimer = 0;
    this.shakeOffset = { x: 0, y: 0 };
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
      this.spawnNextPipe(WORLD.WIDTH + 90);
    }

    if (this.boostPipesLeft > 0) return;

    this.cat.vy = WORLD.FLAP_VY;
    this.cat.flapSquash = 0.28;
    this.cat.flapSquashVel = 0;
    this.cat.wingPhase = 0.16;
    sound.playFlap();

    // 扇出两朵软萌小气云
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: this.cat.x - 14 + (Math.random() - 0.5) * 8,
        y: this.cat.y + 10 + (Math.random() - 0.5) * 6,
        vx: -55 - Math.random() * 45,
        vy: 35 + Math.random() * 45,
        size: 3.5 + Math.random() * 3,
        color: 'rgba(255, 253, 247, 0.88)',
        kind: 'puff',
        rot: 0,
        rotVel: 0,
        alpha: 0.9,
        life: 0.32,
      });
    }
  }

  getCurrentSpeed() {
    const base = Math.min(WORLD.MAX_SPEED, WORLD.BASE_SPEED + this.score * 1.35);
    return this.boostPipesLeft > 0 ? base * 2.35 : base;
  }

  spawnNextPipe(xPos) {
    this.pipeCount++;
    const horizonY = WORLD.HEIGHT - WORLD.GROUND_H;

    // 随分数温和收紧通道间距，但始终保持公平可过
    const gapH = Math.max(WORLD.GAP_MIN, WORLD.GAP_START - this.score * 0.72);
    const minCenter = WORLD.CEILING_PAD + 44 + gapH / 2;
    const maxCenter = horizonY - 46 - gapH / 2;

    // 限制与上一根管子的最大垂直落差，防止不可能跨越的极端死角
    let gapY = minCenter + Math.random() * (maxCenter - minCenter);
    if (this.pipes.length > 0) {
      const prevY = this.pipes[this.pipes.length - 1].baseGapY;
      const maxJumpDelta = 155;
      gapY = Math.max(minCenter, Math.min(maxCenter, Math.max(prevY - maxJumpDelta, Math.min(prevY + maxJumpDelta, gapY))));
    }

    // 14 分以后部分猫抓板柱出现轻柔上下浮动机关
    const isMoving = this.score >= 14 && this.pipeCount % 3 === 0;
    const golden = this.pipeCount > 4 && this.pipeCount % 10 === 0;

    const pipe = {
      x: xPos,
      gapY,
      baseGapY: gapY,
      gapH,
      isMoving,
      moveAmp: isMoving ? Math.min(34, 18 + this.score * 0.3) : 0,
      moveSpeed: 1.9 + (this.pipeCount % 3) * 0.35,
      movePhase: Math.random() * Math.PI * 2,
      golden,
      passed: false,
    };
    this.pipes.push(pipe);

    // 在两根柱子之间的安全航线或微偏处投放芝士冻干 / 罕见皇家金罐头
    if (this.pipeCount % 16 === 8 && this.boostPipesLeft <= 0) {
      this.pickups.push({
        x: xPos + WORLD.PIPE_WIDTH / 2 + WORLD.PIPE_SPAWN_DIST * 0.5,
        y: Math.max(minCenter, Math.min(maxCenter, gapY + (Math.random() - 0.5) * 50)),
        type: 'boost',
        phase: Math.random() * Math.PI * 2,
        collected: false,
      });
    } else if (this.pipeCount % 2 === 1) {
      const inGap = Math.random() < 0.45;
      const sx = inGap ? xPos + WORLD.PIPE_WIDTH / 2 : xPos + WORLD.PIPE_WIDTH / 2 + WORLD.PIPE_SPAWN_DIST * 0.5;
      const sy = inGap
        ? gapY + (Math.random() - 0.5) * (gapH * 0.38)
        : Math.max(minCenter - 15, Math.min(maxCenter + 15, gapY + (Math.random() - 0.5) * 85));
      this.pickups.push({
        x: sx,
        y: sy,
        type: 'snack',
        phase: Math.random() * Math.PI * 2,
        collected: false,
      });
    }
  }

  update(dt, onCrashCallback) {
    this.elapsed += dt;
    const horizonY = WORLD.HEIGHT - WORLD.GROUND_H;

    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.8);
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.shakeOffset.x = (Math.random() - 0.5) * 8;
      this.shakeOffset.y = (Math.random() - 0.5) * 8;
    } else {
      this.shakeOffset.x = 0;
      this.shakeOffset.y = 0;
    }

    this.updateParticles(dt);

    // 自然眨眼与 Q 弹弹簧复位
    const cat = this.cat;
    if (cat.blinkDur > 0) cat.blinkDur -= dt;
    else {
      cat.blinkCooldown -= dt;
      if (cat.blinkCooldown <= 0) {
        cat.blinkDur = 0.12;
        cat.blinkCooldown = 2.4 + Math.random() * 4;
      }
    }
    if (cat.happyTimer > 0) cat.happyTimer = Math.max(0, cat.happyTimer - dt);
    if (cat.wingPhase > 0) cat.wingPhase = Math.max(0, cat.wingPhase - dt);
    if (Math.abs(cat.flapSquash) > 0.002 || Math.abs(cat.flapSquashVel) > 0.002) {
      cat.flapSquashVel += (-280 * cat.flapSquash - 16 * cat.flapSquashVel) * dt;
      cat.flapSquash += cat.flapSquashVel * dt;
    } else {
      cat.flapSquash = 0;
    }

    if (this.state === 'ready') {
      const speed = WORLD.BASE_SPEED * 0.65;
      this.bgScroll += speed * dt;
      this.groundScroll += speed * dt;
      cat.y = horizonY * 0.45 + Math.sin(this.elapsed * 4.2) * 10;
      cat.angle = Math.sin(this.elapsed * 4.2) * 0.06;
      return;
    }

    if (this.state === 'crashed') {
      // 撞晕后自然掉落到草坪上停稳
      if (cat.y + WORLD.CAT_VISUAL_R < horizonY) {
        cat.vy = Math.min(WORLD.MAX_FALL_VY, cat.vy + WORLD.GRAVITY * dt);
        cat.y = Math.min(horizonY - WORLD.CAT_VISUAL_R, cat.y + cat.vy * dt);
        cat.angle = Math.min(1.1, cat.angle + 4.5 * dt);
      }
      return;
    }

    if (this.state !== 'playing') return;

    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);

    const speed = this.getCurrentSpeed();
    const dx = speed * dt;
    this.bgScroll += dx;
    this.groundScroll += dx;

    // 1. 胖胖飞行动力学（若处于皇家金罐头彩虹冲刺中，自动智能导航对准前方管口中心！）
    if (this.boostPipesLeft > 0) {
      const nextPipe = this.pipes.find((p) => !p.passed && p.x + WORLD.PIPE_WIDTH > cat.x - 10);
      const targetY = nextPipe ? nextPipe.gapY : horizonY * 0.45;
      cat.y += (targetY - cat.y) * Math.min(1, dt * 11);
      cat.vy = 0;
      cat.angle = 0;

      // 记录彩虹猫光带尾迹
      this.rainbowTrail.unshift({ x: cat.x - 16, y: cat.y });
      if (this.rainbowTrail.length > 22) this.rainbowTrail.pop();
      for (let i = 1; i < this.rainbowTrail.length; i++) {
        this.rainbowTrail[i].x -= dx;
      }
    } else {
      if (this.rainbowTrail.length > 0) {
        for (const pt of this.rainbowTrail) pt.x -= dx;
        this.rainbowTrail.pop();
      }

      cat.vy = Math.min(WORLD.MAX_FALL_VY, cat.vy + WORLD.GRAVITY * dt);
      cat.y += cat.vy * dt;

      // 顶部软天花板限位
      if (cat.y < WORLD.CEILING_PAD + WORLD.CAT_HIT_R) {
        cat.y = WORLD.CEILING_PAD + WORLD.CAT_HIT_R;
        if (cat.vy < 0) cat.vy = 0;
      }

      // 丝滑俯仰角插值：上升时轻昂头 (-25°)，快速下坠时才柔和俯冲 (+54°)
      const targetAngle = cat.vy < 60 ? -0.42 : Math.min(0.95, ((cat.vy - 60) / 480) * 0.95);
      cat.angle += (targetAngle - cat.angle) * Math.min(1, dt * 12);
    }

    // 2. 生成并移动猫抓板立柱
    this.distSinceLastPipe += dx;
    if (this.distSinceLastPipe >= WORLD.PIPE_SPAWN_DIST) {
      this.distSinceLastPipe -= WORLD.PIPE_SPAWN_DIST;
      const lastX = this.pipes.length > 0 ? this.pipes[this.pipes.length - 1].x : WORLD.WIDTH;
      this.spawnNextPipe(Math.max(WORLD.WIDTH + 30, lastX + WORLD.PIPE_SPAWN_DIST));
    }

    for (let i = this.pipes.length - 1; i >= 0; i--) {
      const pipe = this.pipes[i];
      pipe.x -= dx;

      if (pipe.isMoving) {
        pipe.gapY = pipe.baseGapY + Math.sin(this.elapsed * pipe.moveSpeed + pipe.movePhase) * pipe.moveAmp;
      }

      // 穿过中心线计分！
      const pipeCenterX = pipe.x + WORLD.PIPE_WIDTH / 2;
      if (!pipe.passed && pipeCenterX < cat.x) {
        pipe.passed = true;
        const centerDiff = Math.abs(cat.y - pipe.gapY);
        const isPerfect = this.boostPipesLeft <= 0 && centerDiff <= WORLD.PERFECT_TOLERANCE;
        let pts = pipe.golden ? 2 : 1;

        if (isPerfect) {
          this.perfectStreak++;
          pts += 1;
          cat.happyTimer = 0.75;
          sound.playScore(true, this.perfectStreak);
          const label = this.perfectStreak >= 2 ? `✨ PERFECT x${this.perfectStreak}! +${pts}` : `✨ PERFECT! +${pts}`;
          this.spawnFloatingText(cat.x + 28, cat.y - 30, label, '#FFD166', 19);
          this.spawnStarBurst(cat.x, cat.y, '#FFD166', 14);
        } else {
          this.perfectStreak = 0;
          sound.playScore(false, 1);
          this.spawnFloatingText(cat.x + 20, cat.y - 26, `+${pts}`, '#FFFDF7', 18);
        }

        this.score += pts;

        if (this.boostPipesLeft > 0) {
          this.boostPipesLeft--;
          if (this.boostPipesLeft === 0) {
            this.invincibleTimer = 1.1; // 冲刺结束赠送 1.1s 安全恢复缓冲！
            cat.vy = -180;
          }
        }
      }

      if (pipe.x + WORLD.PIPE_WIDTH < -30) {
        this.pipes.splice(i, 1);
      }
    }

    // 3. 收集物拾取检测
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      item.x -= dx;
      const bobY = item.y + Math.sin(this.elapsed * 4.5 + item.phase) * 6;
      if (!item.collected && Math.hypot(item.x - cat.x, bobY - cat.y) < WORLD.CAT_VISUAL_R + 17) {
        item.collected = true;
        cat.happyTimer = 0.85;
        if (item.type === 'boost') {
          this.boostPipesLeft = WORLD.BOOST_PIPES;
          sound.playPowerUp(true);
          this.spawnFloatingText(cat.x + 20, cat.y - 34, '🚀 皇家罐头·彩虹冲刺！', '#FFD166', 20);
          this.spawnStarBurst(item.x, bobY, '#FFD166', 18);
        } else {
          this.snacksTotal++;
          this.score += 2;
          sound.playSnack();
          this.spawnStarBurst(item.x, bobY, '#FFE285', 10);
          this.spawnFloatingText(item.x, bobY - 16, '🧀 +2', '#FFE285', 16);

          if (!this.hasShield) {
            this.shieldCharge++;
            if (this.shieldCharge >= WORLD.SHIELD_SNACKS_NEEDED) {
              this.hasShield = true;
              this.shieldCharge = WORLD.SHIELD_SNACKS_NEEDED;
              sound.playPowerUp(false);
              this.spawnFloatingText(cat.x + 24, cat.y - 36, '📦 纸箱防撞帽就绪！', '#A8F0C6', 19);
            }
          }
        }
      }
      if (item.x < -40 || item.collected) {
        this.pickups.splice(i, 1);
      }
    }

    // 4. 宽容碰撞检测（地面 & 上下猫抓板柱）
    if (this.boostPipesLeft <= 0) {
      // 触碰阳台草地地面
      if (cat.y + WORLD.CAT_HIT_R >= horizonY) {
        if (this.hasShield) {
          this.triggerShieldRescue(horizonY - 38);
          return;
        }
        cat.y = horizonY - WORLD.CAT_VISUAL_R;
        this.triggerCrash(onCrashCallback);
        return;
      }

      // 猫抓板立柱圆-矩形精确碰撞检测
      if (this.invincibleTimer <= 0) {
        for (const pipe of this.pipes) {
          const topRectH = pipe.gapY - pipe.gapH / 2;
          const botRectY = pipe.gapY + pipe.gapH / 2;
          const hitTop = this.circleIntersectsRect(cat.x, cat.y, WORLD.CAT_HIT_R, pipe.x, -40, WORLD.PIPE_WIDTH, topRectH + 40);
          const hitBot = this.circleIntersectsRect(cat.x, cat.y, WORLD.CAT_HIT_R, pipe.x, botRectY, WORLD.PIPE_WIDTH, horizonY - botRectY);

          if (hitTop || hitBot) {
            if (this.hasShield) {
              this.triggerShieldRescue(pipe.gapY);
              return;
            }
            this.triggerCrash(onCrashCallback);
            return;
          }
        }
      }
    }
  }

  circleIntersectsRect(cx, cy, cr, rx, ry, rw, rh) {
    if (rh <= 0 || rw <= 0) return false;
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < cr * cr;
  }

  triggerShieldRescue(safeTargetY) {
    this.hasShield = false;
    this.shieldCharge = 0;
    this.invincibleTimer = WORLD.INVINCIBLE_DUR;
    this.cat.vy = WORLD.FLAP_VY * 0.78;
    this.cat.y += (safeTargetY - this.cat.y) * 0.35;
    this.shakeTimer = 0.25;
    this.hitFlash = 0.35;
    sound.playShieldSave();

    this.spawnFloatingText(this.cat.x + 28, this.cat.y - 34, '📦 纸箱头盔挡下致命一击！', '#A8F0C6', 18);
    // 炸出瓦楞纸箱碎纸片特效
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14;
      const sp = 80 + Math.random() * 140;
      this.particles.push({
        x: this.cat.x,
        y: this.cat.y - 16,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        size: 5 + Math.random() * 3,
        color: i % 2 === 0 ? '#D9A773' : '#F5DEB3',
        kind: 'box',
        rot: Math.random() * Math.PI,
        rotVel: (Math.random() - 0.5) * 10,
        alpha: 1,
        life: 0.55 + Math.random() * 0.2,
      });
    }
  }

  triggerCrash(onCrashCallback) {
    this.state = 'crashed';
    this.shakeTimer = 0.36;
    this.hitFlash = 0.55;
    this.cat.vy = -140;
    sound.playCrash();
    if (onCrashCallback) onCrashCallback();
  }

  spawnStarBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      const sp = 60 + Math.random() * 130;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        size: 4 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#FFFDF7' : color,
        kind: 'star',
        rot: Math.random() * Math.PI,
        rotVel: (Math.random() - 0.5) * 8,
        alpha: 1,
        life: 0.44 + Math.random() * 0.2,
      });
    }
  }

  spawnFloatingText(x, y, text, color = '#FFD166', fontSize = 18) {
    this.floatingTexts.push({
      x: Math.max(95, Math.min(WORLD.WIDTH - 95, x)),
      y,
      vy: -48,
      text,
      color,
      fontSize,
      scale: 0.55,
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
      if (p.kind !== 'puff') p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.rotVel * dt;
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
}
