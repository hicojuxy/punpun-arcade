// 飞天大胖胖 (Flappy Punpun) — 昼夜渐变视差天空、剑麻猫抓板立柱与竹蜻蜓胖胖猫渲染引擎

import { SKY_THEMES, WORLD } from './config.js';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

export class FlapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.stars = Array.from({ length: 34 }, (_, i) => ({
      x: (i * 97) % WORLD.WIDTH,
      y: 24 + ((i * 61) % 310),
      r: 1.1 + (i % 3) * 0.7,
      phase: i * 0.9,
    }));
    this.clouds = [
      { x: 55, y: 88, scale: 1.0, speed: 16 },
      { x: 220, y: 145, scale: 0.78, speed: 12 },
      { x: 365, y: 74, scale: 0.9, speed: 14 },
    ];
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(WORLD.WIDTH * this.dpr);
    this.canvas.height = Math.round(WORLD.HEIGHT * this.dpr);
  }

  getBlendedTheme(score) {
    let idx = 0;
    for (let i = SKY_THEMES.length - 1; i >= 0; i--) {
      if (score >= SKY_THEMES[i].minScore) {
        idx = i;
        break;
      }
    }
    const cur = SKY_THEMES[idx];
    const next = SKY_THEMES[idx + 1];
    if (!next) return { ...cur, blend: 0 };

    const span = Math.max(1, next.minScore - cur.minScore);
    // 在接近下一阶段前 4 分平滑色彩过渡
    const raw = (score - (next.minScore - 4)) / 4;
    const t = Math.max(0, Math.min(1, raw));
    if (t <= 0) return cur;

    return {
      name: t > 0.5 ? next.name : cur.name,
      top: lerpColor(cur.top, next.top, t),
      mid: lerpColor(cur.mid, next.mid, t),
      bot: lerpColor(cur.bot, next.bot, t),
      city: lerpColor(cur.city, next.city, t),
      cloud: t > 0.5 ? next.cloud : cur.cloud,
      stars: cur.stars + (next.stars - cur.stars) * t,
    };
  }

  render(game) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    if (game.shakeOffset.x !== 0 || game.shakeOffset.y !== 0) {
      ctx.translate(game.shakeOffset.x, game.shakeOffset.y);
    }

    const theme = this.getBlendedTheme(game.score);

    // 1. 昼夜天空、星月、云朵与工坊远景屋顶剪影
    this.drawSkyAndParallax(ctx, game, theme);

    // 2. 剑麻猫抓板立柱障碍物
    for (const pipe of game.pipes) {
      this.drawCatPipe(ctx, pipe, game);
    }

    // 3. 空中芝士冻干与皇家金罐头收集物
    for (const item of game.pickups) {
      this.drawPickup(ctx, item, game);
    }

    // 4. 彩虹冲刺光带尾迹
    if (game.rainbowTrail.length > 1) {
      this.drawRainbowTrail(ctx, game.rainbowTrail);
    }

    // 5. 粒子、扑腾气云与冲击光环
    this.drawParticles(ctx, game);

    // 6. 底部滚动阳台草坪与木栈道地面
    this.drawScrollingGround(ctx, game);

    // 7. 主角：竹蜻蜓红披风飞天胖胖猫
    this.drawFlyingPunpun(ctx, game);

    // 8. 浮动爽感大字 (PERFECT! / +2 / 纸箱护体!)
    this.drawFloatingTexts(ctx, game);

    // 9. 开局待机点击起飞引导 / 暂停遮罩
    if (game.state === 'ready') {
      this.drawReadyGuide(ctx, game);
    } else if (game.state === 'paused') {
      this.drawPausedOverlay(ctx);
    }

    // 撞击瞬间白闪反馈
    if (game.hitFlash > 0.01) {
      ctx.fillStyle = `rgba(255, 250, 240, ${game.hitFlash})`;
      ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    }

    ctx.restore();
  }

  drawSkyAndParallax(ctx, game, theme) {
    const horizonY = WORLD.HEIGHT - WORLD.GROUND_H;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, theme.top);
    skyGrad.addColorStop(0.58, theme.mid);
    skyGrad.addColorStop(1, theme.bot);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, WORLD.WIDTH, horizonY);

    // 星辰与弯月（黄昏渐现，星夜全亮）
    if (theme.stars > 0.02) {
      ctx.save();
      for (const st of this.stars) {
        const twinkle = 0.45 + 0.55 * Math.sin(game.elapsed * 3.2 + st.phase);
        ctx.globalAlpha = theme.stars * twinkle;
        ctx.fillStyle = '#FFF9DC';
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 奶黄弯月
      ctx.globalAlpha = Math.min(1, theme.stars * 1.15);
      ctx.fillStyle = '#FFE89E';
      ctx.beginPath();
      ctx.arc(348, 86, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.top;
      ctx.beginPath();
      ctx.arc(357, 80, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // 白天/午后暖阳柔光
      ctx.save();
      const sunGrad = ctx.createRadialGradient(345, 86, 8, 345, 86, 56);
      sunGrad.addColorStop(0, 'rgba(255, 246, 200, 0.95)');
      sunGrad.addColorStop(0.45, 'rgba(255, 232, 165, 0.42)');
      sunGrad.addColorStop(1, 'rgba(255, 232, 165, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(345, 86, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 软萌云朵层
    ctx.fillStyle = theme.cloud;
    for (const c of this.clouds) {
      const cx = ((c.x - game.bgScroll * 0.14) % (WORLD.WIDTH + 120) + (WORLD.WIDTH + 120)) % (WORLD.WIDTH + 120) - 60;
      ctx.save();
      ctx.translate(cx, c.y);
      ctx.scale(c.scale, c.scale);
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.arc(18, -6, 24, 0, Math.PI * 2);
      ctx.arc(38, 0, 18, 0, Math.PI * 2);
      ctx.arc(18, 6, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 远景工坊屋顶与猫咪烟囱剪影（视差速度 0.32x）
    const tileW = 210;
    const offset = -(game.bgScroll * 0.32) % tileW;
    ctx.fillStyle = theme.city;
    for (let base = offset - tileW; base < WORLD.WIDTH + tileW; base += tileW) {
      // 小屋 1（带尖顶）
      ctx.beginPath();
      ctx.moveTo(base + 12, horizonY);
      ctx.lineTo(base + 12, horizonY - 54);
      ctx.lineTo(base + 48, horizonY - 82);
      ctx.lineTo(base + 84, horizonY - 54);
      ctx.lineTo(base + 84, horizonY);
      ctx.closePath();
      ctx.fill();

      // 小屋 2（平顶工坊楼 + 猫耳装饰牌）
      ctx.fillRect(base + 96, horizonY - 68, 96, 68);
      ctx.beginPath();
      ctx.moveTo(base + 112, horizonY - 68);
      ctx.lineTo(base + 120, horizonY - 82);
      ctx.lineTo(base + 128, horizonY - 68);
      ctx.moveTo(base + 160, horizonY - 68);
      ctx.lineTo(base + 168, horizonY - 82);
      ctx.lineTo(base + 176, horizonY - 68);
      ctx.fill();

      // 夜晚亮起温暖小窗户灯火
      if (theme.stars > 0.35) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 214, 112, ${Math.min(0.88, theme.stars)})`;
        ctx.fillRect(base + 40, horizonY - 42, 14, 16);
        ctx.fillRect(base + 114, horizonY - 50, 13, 15);
        ctx.fillRect(base + 140, horizonY - 50, 13, 15);
        ctx.fillRect(base + 166, horizonY - 30, 13, 15);
        ctx.restore();
      }
    }
  }

  // 绘制剑麻绳猫抓板管道立柱 + 软垫猫爬架顶台
  drawCatPipe(ctx, pipe, game) {
    const w = WORLD.PIPE_WIDTH;
    const capH = WORLD.PIPE_CAP_H;
    const capOverhang = 6;
    const horizonY = WORLD.HEIGHT - WORLD.GROUND_H;

    const topBottomY = pipe.gapY - pipe.gapH / 2;
    const botTopY = pipe.gapY + pipe.gapH / 2;

    // 上方倒悬猫抓板柱
    if (topBottomY > 0) {
      this.drawSinglePost(ctx, pipe.x, -4, w, topBottomY + 4 - capH, pipe.isMoving);
      this.drawPostCap(ctx, pipe.x - capOverhang, topBottomY - capH, w + capOverhang * 2, capH, pipe.isMoving, pipe.golden);
    }

    // 下方直立猫抓板柱
    if (botTopY < horizonY) {
      this.drawSinglePost(ctx, pipe.x, botTopY + capH, w, horizonY - (botTopY + capH) + 4, pipe.isMoving);
      this.drawPostCap(ctx, pipe.x - capOverhang, botTopY, w + capOverhang * 2, capH, pipe.isMoving, pipe.golden);
    }

    // 金色双倍奖励门微光提示线
    if (pipe.golden && !pipe.passed) {
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.lineDashOffset = -game.elapsed * 24;
      ctx.strokeStyle = 'rgba(255, 205, 66, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(pipe.x + w / 2, topBottomY + 4);
      ctx.lineTo(pipe.x + w / 2, botTopY - 4);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawSinglePost(ctx, x, y, w, h, isMoving) {
    if (h <= 0) return;
    ctx.save();

    // 剑麻暖米黄立体圆柱渐变
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    if (isMoving) {
      // 动态升降机关柱采用森林薄荷绿配色以便玩家一眼区分预判！
      grad.addColorStop(0, '#68A387');
      grad.addColorStop(0.24, '#92C7AC');
      grad.addColorStop(0.75, '#5C967A');
      grad.addColorStop(1, '#3E6E57');
    } else {
      grad.addColorStop(0, '#C9A26B');
      grad.addColorStop(0.24, '#E8C794');
      grad.addColorStop(0.75, '#C49B62');
      grad.addColorStop(1, '#9A7442');
    }

    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // 剑麻绳横向缠绕纹理
    ctx.beginPath();
    const step = 11;
    const startY = Math.ceil(y / step) * step;
    for (let ry = startY; ry < y + h; ry += step) {
      ctx.moveTo(x + 2, ry);
      ctx.lineTo(x + w - 2, ry + 3);
    }
    ctx.strokeStyle = 'rgba(43, 27, 14, 0.17)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 左侧高光条
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x + 6, y, 6, h);

    // 左右硬边墨色轮廓线
    ctx.strokeStyle = '#1E2A24';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + h);
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.stroke();

    ctx.restore();
  }

  drawPostCap(ctx, x, y, w, h, isMoving, isGolden) {
    ctx.save();
    // 软垫木台盖帽
    const fill = isGolden ? '#FFD166' : isMoving ? '#2F5D48' : '#FFF8EB';
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#1E2A24';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.fill();
    ctx.stroke();

    // 顶部奶油高光边
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.fillRect(x + 5, y + 3, w - 10, 4);

    // 中央迷你猫爪或机关箭头徽章
    const cx = x + w / 2;
    const cy = y + h / 2 + 1;
    if (isMoving) {
      ctx.fillStyle = '#FFD670';
      ctx.font = '900 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⇅', cx, cy);
    } else {
      ctx.fillStyle = isGolden ? '#A34D36' : '#D98C7A';
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 3.2, 0, Math.PI * 2);
      ctx.arc(cx - 4.5, cy - 2.5, 1.7, 0, Math.PI * 2);
      ctx.arc(cx, cy - 4, 1.7, 0, Math.PI * 2);
      ctx.arc(cx + 4.5, cy - 2.5, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawPickup(ctx, item, game) {
    if (item.collected) return;
    const bobY = item.y + Math.sin(game.elapsed * 4.5 + item.phase) * 6;

    ctx.save();
    ctx.translate(item.x, bobY);

    if (item.type === 'boost') {
      // 🚀 皇家金罐头（彩虹冲刺道具）
      const pulse = 1 + Math.sin(game.elapsed * 8) * 0.08;
      ctx.scale(pulse, pulse);

      // 旋转星芒外圈
      ctx.save();
      ctx.rotate(game.elapsed * 2.2);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 金色猫罐头本体
      ctx.fillStyle = '#FFD166';
      ctx.strokeStyle = '#1E2A24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-14, -10, 28, 20, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#A34D36';
      ctx.fillRect(-12, -3, 24, 7);
      ctx.fillStyle = '#FFFDF7';
      ctx.font = '900 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 0.5);
    } else {
      // 🧀 悬浮芝士冻干小方块（集满 5 颗送纸箱护盾头盔）
      ctx.rotate(Math.sin(game.elapsed * 3 + item.phase) * 0.16);
      // 柔和外光晕
      ctx.fillStyle = 'rgba(255, 231, 154, 0.36)';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFE285';
      ctx.strokeStyle = '#5C3B11';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-10, -10, 20, 20, 5);
      ctx.fill();
      ctx.stroke();

      // 芝士气孔与高光
      ctx.fillStyle = '#EAA938';
      ctx.beginPath();
      ctx.arc(-3.5, -3, 2.2, 0, Math.PI * 2);
      ctx.arc(4, 3.5, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(-5, -5, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawRainbowTrail(ctx, pts) {
    const bands = ['#FF8FA3', '#FFB86B', '#FFE66D', '#8CE99A', '#74C0FC'];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    bands.forEach((color, bIdx) => {
      const yOff = (bIdx - 2) * 5.2;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (i === 0) ctx.moveTo(p.x, p.y + yOff);
        else ctx.lineTo(p.x, p.y + yOff);
      }
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.78;
      ctx.lineWidth = 5.5;
      ctx.stroke();
    });
    ctx.restore();
  }

  drawScrollingGround(ctx, game) {
    const y = WORLD.HEIGHT - WORLD.GROUND_H;
    const h = WORLD.GROUND_H;

    // 1. 顶部翠绿草坪带
    ctx.fillStyle = '#74B87E';
    ctx.fillRect(0, y, WORLD.WIDTH, 18);

    // 滚动斜纹草叶刻度（让水平速度感极度丝滑清晰）
    const stripeW = 28;
    const off = -(game.groundScroll % stripeW);
    ctx.fillStyle = '#5B9E66';
    for (let sx = off - stripeW; sx < WORLD.WIDTH + stripeW; sx += stripeW) {
      ctx.beginPath();
      ctx.moveTo(sx, y + 18);
      ctx.lineTo(sx + 12, y);
      ctx.lineTo(sx + 22, y);
      ctx.lineTo(sx + 10, y + 18);
      ctx.closePath();
      ctx.fill();
    }

    // 2. 温暖工坊阳台木墙面与格纹地板
    ctx.fillStyle = '#E8D7BC';
    ctx.fillRect(0, y + 18, WORLD.WIDTH, h - 18);

    ctx.strokeStyle = 'rgba(43, 27, 14, 0.14)';
    ctx.lineWidth = 1.5;
    const plankW = 56;
    const pOff = -(game.groundScroll % plankW);
    ctx.beginPath();
    for (let px = pOff - plankW; px < WORLD.WIDTH + plankW; px += plankW) {
      ctx.moveTo(px, y + 18);
      ctx.lineTo(px, WORLD.HEIGHT);
    }
    ctx.moveTo(0, y + 44);
    ctx.lineTo(WORLD.WIDTH, y + 44);
    ctx.stroke();

    // 地面顶边墨黑硬描边
    ctx.strokeStyle = '#1E2A24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD.WIDTH, y);
    ctx.moveTo(0, y + 18);
    ctx.lineTo(WORLD.WIDTH, y + 18);
    ctx.stroke();
  }

  // 主角：1:1 还原奶油橘白真猫「胖胖」+ 竹蜻蜓 + 飘动红披风 + 可选纸箱安全帽
  drawFlyingPunpun(ctx, game) {
    const cat = game.cat;
    const r = WORLD.CAT_VISUAL_R;

    // 挡伤后短暂无敌闪烁提示
    if (game.invincibleTimer > 0 && Math.floor(game.elapsed * 18) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.48;
      this._renderPunpunBody(ctx, game, cat, r);
      ctx.restore();
      return;
    }

    this._renderPunpunBody(ctx, game, cat, r);
  }

  _renderPunpunBody(ctx, game, cat, r) {
    ctx.save();
    ctx.translate(cat.x, cat.y);
    ctx.rotate(cat.angle);

    // 起跳瞬间 Q 弹缩放
    const sq = cat.flapSquash;
    if (Math.abs(sq) > 0.005) {
      ctx.scale(1 + sq * 0.45, 1 - sq * 0.45);
    }

    // 1. 冲刺模式金色光环 或 纸箱头盔薄荷防护气泡罩
    if (game.boostPipesLeft > 0) {
      ctx.save();
      const aura = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.75);
      aura.addColorStop(0, 'rgba(255, 215, 90, 0.45)');
      aura.addColorStop(1, 'rgba(255, 160, 60, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (game.hasShield) {
      ctx.save();
      ctx.strokeStyle = `rgba(82, 183, 136, ${0.55 + Math.sin(game.elapsed * 6) * 0.2})`;
      ctx.fillStyle = 'rgba(168, 240, 198, 0.14)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, -2, r * 1.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. 身后摇摆的奶油橘环纹小尾巴
    const tailWag = Math.sin(game.elapsed * (game.boostPipesLeft > 0 ? 22 : 11)) * 0.35;
    ctx.save();
    ctx.translate(-r * 0.85, r * 0.22);
    ctx.rotate(tailWag);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#2B1B0E';
    ctx.lineWidth = 9.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-11, -7, -17, -2);
    ctx.stroke();
    ctx.strokeStyle = '#E8A464';
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.restore();

    // 3. 随风飘舞的印泥红超人小披风
    const capeWave = Math.sin(game.elapsed * 15) * 4.5;
    ctx.fillStyle = '#C94A38';
    ctx.strokeStyle = '#2B1B0E';
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.35, -r * 0.18);
    ctx.quadraticCurveTo(-r * 1.15, -r * 0.36 + capeWave, -r * 1.48, r * 0.12 + capeWave);
    ctx.lineTo(-r * 1.22, r * 0.52 + capeWave * 0.7);
    ctx.quadraticCurveTo(-r * 0.75, r * 0.28, -r * 0.28, r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. 头顶金色竹蜻蜓（高速旋转残影桨叶）
    if (!game.hasShield) {
      ctx.save();
      ctx.translate(-1, -r * 0.98);
      // 竹蜻蜓小立杆
      ctx.strokeStyle = '#2B1B0E';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -8);
      ctx.stroke();
      // 动态伸缩旋转桨叶
      const bladeW = 15 * (0.35 + 0.65 * Math.abs(Math.cos(game.elapsed * (game.state === 'crashed' ? 2 : 28))));
      ctx.fillStyle = '#FFD166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -9, Math.max(4, bladeW), 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 5. 两只软萌橘色小猫耳（当未戴纸箱帽时完整露出）
    [
      [-0.58, -0.78, -0.22],
      [0.42, -0.82, 0.25],
    ].forEach(([ex, ey, rot]) => {
      ctx.save();
      ctx.translate(ex * r, ey * r);
      ctx.rotate(rot);
      ctx.fillStyle = '#CC8342';
      ctx.strokeStyle = '#2B1B0E';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-7, 5);
      ctx.quadraticCurveTo(0, -9, 7, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFAEC0';
      ctx.beginPath();
      ctx.moveTo(-3.6, 4);
      ctx.quadraticCurveTo(0, -4, 3.6, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // 6. 圆滚滚胖胖猫主体（奶油橘底 + 雪白倒 V 开脸包子腮与白肚皮）
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.06, r * 0.96, 0, 0, Math.PI * 2);
    const bodyGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.1, 0, 0, r * 1.05);
    bodyGrad.addColorStop(0, '#F3B474');
    bodyGrad.addColorStop(1, '#D58B47');
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.clip();

    // 胖胖标志性雪白倒 V 包子脸 + 圆白肚皮（面朝右前方飞行，脸中心偏右 +5px 更灵动！）
    const fx = r * 0.22;
    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.moveTo(fx, -r * 0.28);
    ctx.quadraticCurveTo(fx + r * 0.32, r * 0.04, fx + r * 0.88, r * 0.22);
    ctx.arc(0, r * 0.15, r * 1.15, 0.12, Math.PI - 0.25, false);
    ctx.quadraticCurveTo(fx - r * 0.34, r * 0.06, fx, -r * 0.28);
    ctx.closePath();
    ctx.fill();

    // 额头三条橘色 M 虎斑纹
    ctx.strokeStyle = '#B86E2E';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    [-4.5, 0, 4.5].forEach((tx, idx) => {
      ctx.beginPath();
      ctx.moveTo(fx + tx, -r * 0.86);
      ctx.lineTo(fx + tx * 0.75, idx === 1 ? -r * 0.48 : -r * 0.54);
      ctx.stroke();
    });

    // 背部两道可爱橘猫虎斑纹
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, -r * 0.85);
    ctx.lineTo(-r * 0.42, -r * 0.36);
    ctx.moveTo(-r * 0.72, -r * 0.72);
    ctx.lineTo(-r * 0.65, -r * 0.28);
    ctx.stroke();

    // 水润果冻高光
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.25, -r * 0.55, r * 0.28, r * 0.11, -0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // 身体外圈精致深色描边
    ctx.strokeStyle = '#2B1B0E';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.06, r * 0.96, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 7. 胖胖五官表情（面朝右前方 faceX）
    const faceX = r * 0.24;
    const eyeY = -r * 0.08;
    const leftEyeX = faceX - 6.2;
    const rightEyeX = faceX + 6.8;

    // 粉红腮红
    ctx.fillStyle = 'rgba(255, 124, 138, 0.5)';
    ctx.beginPath();
    ctx.ellipse(leftEyeX - 3.2, eyeY + 4.8, 3.2, 2, 0, 0, Math.PI * 2);
    ctx.ellipse(rightEyeX + 2.8, eyeY + 4.8, 3.2, 2, 0, 0, Math.PI * 2);
    ctx.fill();

    if (game.state === 'crashed') {
      // 撞晕 > < 表情
      ctx.strokeStyle = '#2B1B0E';
      ctx.lineWidth = 2.2;
      [
        [leftEyeX, -1],
        [rightEyeX, 1],
      ].forEach(([ex, dir]) => {
        ctx.beginPath();
        ctx.moveTo(ex - dir * 2.8, eyeY - 2.4);
        ctx.lineTo(ex + dir * 2, eyeY);
        ctx.lineTo(ex - dir * 2.8, eyeY + 2.4);
        ctx.stroke();
      });
    } else if (cat.happyTimer > 0 || game.boostPipesLeft > 0) {
      // 开心弯弯笑眼 ^ ^
      ctx.strokeStyle = '#2B1B0E';
      ctx.lineWidth = 2.2;
      [leftEyeX, rightEyeX].forEach((ex) => {
        ctx.beginPath();
        ctx.arc(ex, eyeY + 1.2, 3.2, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      });
    } else if (cat.blinkDur > 0) {
      ctx.strokeStyle = '#2B1B0E';
      ctx.lineWidth = 2;
      [leftEyeX, rightEyeX].forEach((ex) => {
        ctx.beginPath();
        ctx.moveTo(ex - 2.8, eyeY);
        ctx.lineTo(ex + 2.8, eyeY);
        ctx.stroke();
      });
    } else {
      // 胖胖本尊琥珀黄铜圆眼
      [leftEyeX, rightEyeX].forEach((ex) => {
        ctx.fillStyle = '#D8973C';
        ctx.strokeStyle = '#2B1B0E';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ex, eyeY, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#231812';
        ctx.beginPath();
        ctx.arc(ex + 0.4, eyeY, 2.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 0.7, eyeY - 0.9, 1.05, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 粉嫩小三角鼻头 + ω 猫嘴
    const mouthY = eyeY + 3.8;
    ctx.fillStyle = '#F78C9A';
    ctx.beginPath();
    ctx.moveTo(faceX - 2.2, mouthY - 1.2);
    ctx.lineTo(faceX + 2.2, mouthY - 1.2);
    ctx.lineTo(faceX, mouthY + 1.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#2B1B0E';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(faceX - 4.2, mouthY + 2.2);
    ctx.quadraticCurveTo(faceX - 2.1, mouthY + 4.5, faceX, mouthY + 1.6);
    ctx.quadraticCurveTo(faceX + 2.1, mouthY + 4.5, faceX + 4.2, mouthY + 2.2);
    ctx.stroke();

    // 8. 随按跳扑腾的雪白小肉爪翅膀！
    const pawFlapY = cat.wingPhase > 0 ? 5.5 : -1.5;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#2B1B0E';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.ellipse(-r * 0.14, r * 0.34 + pawFlapY, 6.8, 4.6, cat.wingPhase > 0 ? 0.45 : -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 9. 📦 快递纸箱防撞头盔（当激活 1 层护盾时戴在胖胖头顶！）
    if (game.hasShield) {
      ctx.save();
      ctx.translate(2, -r * 0.85);
      ctx.rotate(-0.08);
      ctx.fillStyle = '#D9A773';
      ctx.strokeStyle = '#2B1B0E';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.roundRect(-15, -8, 30, 15, 3);
      ctx.fill();
      ctx.stroke();
      // 纸箱侧折翼与胶带贴
      ctx.fillStyle = '#F5DEB3';
      ctx.fillRect(-5, -8, 10, 5);
      ctx.beginPath();
      ctx.moveTo(-15, -2);
      ctx.lineTo(-21, -7);
      ctx.moveTo(15, -2);
      ctx.lineTo(21, -7);
      ctx.stroke();
      ctx.restore();
    }

    // 10. 撞晕时头顶旋转小金星
    if (game.state === 'crashed') {
      for (let i = 0; i < 3; i++) {
        const a = game.elapsed * 5 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(a) * 16;
        const sy = -r - 8 + Math.sin(a) * 4.5;
        ctx.fillStyle = '#FFD166';
        ctx.font = '700 11px sans-serif';
        ctx.fillText('★', sx - 5, sy);
      }
    }

    ctx.restore();
  }

  drawParticles(ctx, game) {
    for (const p of game.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.kind === 'box') {
        // 纸箱头盔挡伤碎纸片
        ctx.strokeStyle = '#2B1B0E';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-p.size, -p.size * 0.65, p.size * 2, p.size * 1.3);
        ctx.strokeRect(-p.size, -p.size * 0.65, p.size * 2, p.size * 1.3);
      } else if (p.kind === 'puff') {
        // 起跳猫爪小气云
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 四角闪光星星
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.quadraticCurveTo(s * 0.25, -s * 0.25, s, 0);
        ctx.quadraticCurveTo(s * 0.25, s * 0.25, 0, s);
        ctx.quadraticCurveTo(-s * 0.25, s * 0.25, -s, 0);
        ctx.quadraticCurveTo(-s * 0.25, -s * 0.25, 0, -s);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawFloatingTexts(ctx, game) {
    for (const ft of game.floatingTexts) {
      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.scale(ft.scale, ft.scale);
      ctx.globalAlpha = Math.max(0, ft.alpha);
      ctx.font = `900 ${ft.fontSize}px "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#1E2A24';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
  }

  drawReadyGuide(ctx, game) {
    const bounce = Math.sin(game.elapsed * 5.2) * 5;
    ctx.save();
    ctx.translate(WORLD.WIDTH / 2, WORLD.HEIGHT * 0.65 + bounce);

    ctx.fillStyle = 'rgba(30, 42, 36, 0.86)';
    ctx.strokeStyle = '#FFFDF7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-124, -22, 248, 44, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFD670';
    ctx.font = '800 14.5px "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🐾 点击屏幕 / 按空格起飞！', 0, 1);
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
    ctx.fillText('⏸ 飞行暂停中', WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - 8);
    ctx.fillStyle = '#5F675B';
    ctx.font = '700 13px "Avenir Next", "PingFang SC", sans-serif';
    ctx.fillText('点击画面或按空格继续飞行', WORLD.WIDTH / 2, WORLD.HEIGHT / 2 + 22);
    ctx.restore();
  }

  // 生成用于明信片和勋章弹窗的高清飞天胖胖立绘
  drawStaticPunpunAvatar(g, size = 140) {
    const fakeGame = {
      state: 'playing',
      elapsed: 0.4,
      boostPipesLeft: 0,
      hasShield: false,
      invincibleTimer: 0,
      cat: {
        x: 0,
        y: 0,
        angle: -0.14,
        flapSquash: 0,
        happyTimer: 1,
        blinkDur: 0,
        wingPhase: 0.1,
      },
    };
    g.save();
    const scale = size / (WORLD.CAT_VISUAL_R * 2.5);
    g.scale(scale, scale);
    this._renderPunpunBody(g, fakeGame, fakeGame.cat, WORLD.CAT_VISUAL_R);
    g.restore();
  }
}
