// 胖胖街机厅 (Punpun Arcade) — 双模式总控调度、双端触屏手势 & 键鼠监听、勋章馆与明信片生成

import { MEDALS, RUN_CFG, WORLD } from './config.js?v=1';
import { sound } from './audio.js?v=1';
import { FlapRenderer } from './renderer.js?v=1';
import { PunpunFlappyMode } from './flappy.js?v=1';
import { PunpunRunnerMode } from './runner.js?v=1';

const STORAGE = {
  BEST_FLAP: 'punpun_arcade_best_flap_v1',
  BEST_RUN: 'punpun_arcade_best_run_v1',
};

class PunpunDualArcade {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.flapRenderer = new FlapRenderer(this.canvas);
    this.flapGame = new PunpunFlappyMode();
    this.runGame = new PunpunRunnerMode();

    this.bestScores = {
      flap: parseInt(localStorage.getItem(STORAGE.BEST_FLAP) || '0', 10) || 0,
      run: parseInt(localStorage.getItem(STORAGE.BEST_RUN) || '0', 10) || 0,
    };

    const params = new URLSearchParams(window.location.search);
    const initialMode = params.get('mode') === 'run' ? 'run' : 'flap';
    this.mode = initialMode; // 'flap' | 'run'
    this.crashTimestamp = 0;

    // 跑酷模式手指/鼠标连续四向滑动锚点
    this.swipeActive = false;
    this.swipeStart = { x: 0, y: 0 };
    this.swipedInCurrentDrag = false;

    this.bindUI();
    this.bindInputs();
    this.setMode(this.mode, false);

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  get activeEngine() {
    return this.mode === 'flap' ? this.flapGame : this.runGame;
  }

  setMode(newMode, playSfx = true) {
    if (playSfx) sound.playClick();
    this.mode = newMode === 'run' ? 'run' : 'flap';

    // 同步地址栏参数方便分享直达对应模式
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', this.mode);
      window.history.replaceState({}, '', url);
    } catch (_) {}

    this.hideAllModals();
    this.activeEngine.reset();
    this.syncModeStaticCopy();
    this.syncDynamicHUD();
  }

  restartCurrent(playSfx = true) {
    if (playSfx) sound.playClick();
    this.hideAllModals();
    this.activeEngine.reset();
    this.syncDynamicHUD();
  }

  togglePause() {
    const eng = this.activeEngine;
    if (eng.state === 'playing') {
      eng.state = 'paused';
      sound.playClick();
    } else if (eng.state === 'paused') {
      eng.state = 'playing';
      sound.playClick();
    }
    this.syncPauseBtns();
  }

  // ============ UI 事件与双模式静态文案切换 ============
  bindUI() {
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const targetMode = tab.getAttribute('data-mode');
        if (targetMode && targetMode !== this.mode) {
          this.setMode(targetMode, true);
        }
      });
    });

    document.querySelectorAll('.js-btn-sound').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.toggleMute();
        this.syncSoundBtns();
      });
    });

    document.querySelectorAll('.js-btn-pause').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.togglePause();
      });
    });

    document.querySelectorAll('.js-btn-restart').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.restartCurrent(true);
      });
    });

    document.querySelectorAll('.js-btn-medals').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        if (this.activeEngine.state === 'playing') {
          this.activeEngine.state = 'paused';
          this.syncPauseBtns();
        }
        this.openMedalsModal();
      });
    });

    document.getElementById('closeMedalsBtn').addEventListener('click', () => {
      sound.playClick();
      document.getElementById('medalsModal').hidden = true;
    });

    document.getElementById('medalsModal').addEventListener('click', (e) => {
      if (e.target.id === 'medalsModal') {
        document.getElementById('medalsModal').hidden = true;
      }
    });

    // 快捷按钮坞（飞天起跳 & 跑酷四向街机键）
    document.querySelectorAll('.js-action-flap').forEach((btn) => {
      btn.addEventListener('pointerdown', () => {
        if (this.mode === 'flap') this.flapGame.flap();
      });
    });

    document.querySelectorAll('.js-run-left').forEach((btn) => {
      btn.addEventListener('pointerdown', () => {
        if (this.mode === 'run') this.runGame.moveLane(-1);
      });
    });
    document.querySelectorAll('.js-run-right').forEach((btn) => {
      btn.addEventListener('pointerdown', () => {
        if (this.mode === 'run') this.runGame.moveLane(1);
      });
    });
    document.querySelectorAll('.js-run-up').forEach((btn) => {
      btn.addEventListener('pointerdown', () => {
        if (this.mode === 'run') this.runGame.jump();
      });
    });
    document.querySelectorAll('.js-run-down').forEach((btn) => {
      btn.addEventListener('pointerdown', () => {
        if (this.mode === 'run') this.runGame.slide();
      });
    });

    // 结算弹窗按钮
    document.getElementById('playAgainBtn').addEventListener('click', () => {
      this.restartCurrent(true);
    });

    document.getElementById('switchOtherModeBtn').addEventListener('click', () => {
      this.setMode(this.mode === 'flap' ? 'run' : 'flap', true);
    });

    document.getElementById('saveCardBtn').addEventListener('click', () => {
      sound.playClick();
      this.downloadPostcard();
    });

    window.addEventListener('resize', () => {
      this.flapRenderer.resize();
    });
  }

  // ============ 画布触屏四向滑动 + 点击 + 电脑键盘零延迟监听 ============
  bindInputs() {
    // 注意：不调用 e.preventDefault()，依靠 CSS touch-action: none 防滚动，确保全平台 Web Audio 100% 顺畅解锁！
    this.canvas.addEventListener('pointerdown', (e) => {
      sound.init();

      if (this.mode === 'flap') {
        this.flapGame.flap();
        return;
      }

      // 跑酷模式：记录手势起点
      this.swipeActive = true;
      this.swipedInCurrentDrag = false;
      this.swipeStart = { x: e.clientX, y: e.clientY };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode !== 'run' || !this.swipeActive) return;

      const dx = e.clientX - this.swipeStart.x;
      const dy = e.clientY - this.swipeStart.y;
      const threshold = 22; // 22px 超灵敏瞬时手势响应，无需等待抬手！

      if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        this.runGame.moveLane(dx > 0 ? 1 : -1);
      } else if (dy < 0) {
        this.runGame.jump();
      } else {
        this.runGame.slide();
      }

      this.swipedInCurrentDrag = true;
      // 重置锚点以支持手指不离开屏幕连续组合滑动（例如上滑跳起紧接右滑变道！）
      this.swipeStart = { x: e.clientX, y: e.clientY };
    });

    const endSwipe = (e) => {
      if (this.mode === 'run' && this.swipeActive) {
        // 如果玩家只是轻点了一下画布（未滑动）：待机/暂停时直接开跑，奔跑中点左/右三分之一处智能变道，点中间起跳！
        if (!this.swipedInCurrentDrag) {
          if (this.runGame.state === 'ready' || this.runGame.state === 'paused') {
            this.runGame.startIfReady();
          } else if (this.runGame.state === 'playing') {
            const rect = this.canvas.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / rect.width;
            if (relX < 0.32) this.runGame.moveLane(-1);
            else if (relX > 0.68) this.runGame.moveLane(1);
            else this.runGame.jump();
          }
        }
      }
      this.swipeActive = false;
    };

    this.canvas.addEventListener('pointerup', endSwipe);
    this.canvas.addEventListener('pointercancel', () => {
      this.swipeActive = false;
    });

    // 电脑键盘全支持
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;

      // 结算界面按空格/回车（带 0.45 秒冷却防撞死瞬间误触）一键再来一把
      if (!document.getElementById('resultModal').hidden) {
        if (['Space', 'Enter'].includes(e.code) && performance.now() - this.crashTimestamp > 450) {
          e.preventDefault();
          this.restartCurrent(true);
        }
        return;
      }

      if (!document.getElementById('medalsModal').hidden) {
        if (e.code === 'Escape') document.getElementById('medalsModal').hidden = true;
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        this.togglePause();
        return;
      }

      if (this.mode === 'flap') {
        if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
          e.preventDefault();
          this.flapGame.flap();
        }
      } else {
        if (['ArrowLeft', 'KeyA'].includes(e.code)) {
          e.preventDefault();
          this.runGame.moveLane(-1);
        } else if (['ArrowRight', 'KeyD'].includes(e.code)) {
          e.preventDefault();
          this.runGame.moveLane(1);
        } else if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) {
          e.preventDefault();
          this.runGame.jump();
        } else if (['ArrowDown', 'KeyS'].includes(e.code)) {
          e.preventDefault();
          this.runGame.slide();
        }
      }
    });
  }

  hideAllModals() {
    document.getElementById('medalsModal').hidden = true;
    document.getElementById('resultModal').hidden = true;
  }

  syncSoundBtns() {
    const icon = sound.muted ? '🔇' : '🔊';
    document.querySelectorAll('.js-btn-sound').forEach((el) => {
      el.textContent = icon;
    });
  }

  syncPauseBtns() {
    const icon = this.activeEngine.state === 'paused' ? '▶' : '⏸';
    document.querySelectorAll('.js-btn-pause').forEach((el) => {
      el.textContent = icon;
    });
  }

  syncModeStaticCopy() {
    const isFlap = this.mode === 'flap';
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.classList.toggle('is-active', tab.getAttribute('data-mode') === this.mode);
    });

    document.querySelector('.js-game-title').textContent = isFlap ? '飞天大胖胖' : '胖胖大跑酷';
    document.querySelector('.js-game-subtitle').innerHTML = isFlap
      ? '操控头顶竹蜻蜓的奶油橘白<strong>「胖胖猫」</strong>穿梭剑麻猫抓板管道，收集冻干戴上纸箱防撞帽！'
      : '3D 透视三跑道追尾视角！左右压弯躲避<strong>双层猫巴</strong>，跃过矮快递箱，液化猫饼滑铲钻过栏杆！';

    document.querySelector('.js-mode-tag').textContent = isFlap ? 'FLAPPY' : '3D RUNNER';
    document.querySelector('.js-medal-heading').textContent = isFlap ? '🏅 飞天段位勋章' : '🏅 跑酷段位勋章';
    document.querySelector('.js-controls-title').textContent = isFlap ? '⌨️ 飞天操控指南' : '⌨️ 跑酷操控指南';

    const listEl = document.getElementById('controlsList');
    if (isFlap) {
      listEl.innerHTML = `
        <li><strong>鼠标 / 触屏</strong>：点击画面任意位置立即扑腾起飞</li>
        <li><strong>键盘操作</strong>：<kbd>空格</kbd> / <kbd>↑</kbd> / <kbd>W</kbd> 起跳，<kbd>P</kbd> 暂停</li>
        <li><strong>高分秘籍</strong>：对准上下管道正中央穿过触发 <strong>PERFECT +2</strong>！</li>
      `;
    } else {
      listEl.innerHTML = `
        <li><strong>触屏 / 鼠标</strong>：全屏四向滑动（左/右变道、上跳、下滑钻底）</li>
        <li><strong>键盘操作</strong>：<kbd>A</kbd><kbd>D</kbd> 或 <kbd>←</kbd><kbd>→</kbd> 变道，<kbd>W/↑/空格</kbd> 跳，<kbd>S/↓</kbd> 滑铲</li>
        <li><strong>高玩技巧</strong>：半空按 <kbd>↓</kbd> 或下滑可触发<strong>急速下砸落地</strong>！</li>
      `;
    }

    document.querySelector('.js-shield-title').innerHTML = isFlap
      ? '📦 纸箱防撞头盔 <small>(上限 1 顶)</small>'
      : '🛹 鱼骨悬浮滑板 <small>(上限 1 块)</small>';

    document.querySelector('.js-shield-desc').textContent = isFlap
      ? '吃满 5 颗空中芝士冻干自动戴上纸箱安全帽，可替胖胖抵挡 1 次致命撞柱！'
      : '集满 10 颗跑道冻干自动踩上鱼骨悬浮滑板，撞上路障或巴士时自动挡伤救驾 1 次！';

    document.getElementById('desktopFlapPad').hidden = !isFlap;
    document.getElementById('desktopRunPad').hidden = isFlap;
    document.getElementById('mobileFlapDock').hidden = !isFlap;
    document.getElementById('mobileRunDock').hidden = isFlap;

    this.syncSoundBtns();
    this.renderSidebarMedals();
  }

  renderSidebarMedals() {
    const container = document.getElementById('medalList');
    if (!container) return;
    const list = MEDALS[this.mode];
    const best = this.bestScores[this.mode];

    container.innerHTML = list
      .map((m) => {
        const unlocked = best >= m.minScore;
        return `
          <div class="medal-row${unlocked ? ' is-unlocked' : ''}">
            <span class="m-ico">${m.icon}</span>
            <div class="m-meta">
              <strong>${m.title}</strong>
              <small>目标 ${m.minScore} 分 ${unlocked ? '· 已达成 ✓' : ''}</small>
            </div>
          </div>
        `;
      })
      .join('');
  }

  syncDynamicHUD() {
    const eng = this.activeEngine;
    const isFlap = this.mode === 'flap';
    const score = eng.score;

    if (score > this.bestScores[this.mode]) {
      this.bestScores[this.mode] = score;
      localStorage.setItem(
        isFlap ? STORAGE.BEST_FLAP : STORAGE.BEST_RUN,
        String(score)
      );
      this.renderSidebarMedals();
    }

    const best = this.bestScores[this.mode];
    document.querySelectorAll('.js-score').forEach((el) => {
      el.textContent = score.toLocaleString();
    });
    document.querySelectorAll('.js-best').forEach((el) => {
      el.textContent = best.toLocaleString();
    });
    document.querySelectorAll('.js-snacks').forEach((el) => {
      el.textContent = String(eng.snacksTotal || 0);
    });

    // 护盾充能进度（飞天纸箱帽 5 颗 / 跑酷悬浮滑板 10 颗，上限均为 1）
    const hasShield = isFlap ? eng.hasShield : eng.hasHoverboard;
    const curCharge = isFlap ? eng.shieldCharge : eng.boardCharge;
    const maxCharge = isFlap ? WORLD.SHIELD_SNACKS_NEEDED : RUN_CFG.BOARD_SNACKS_NEEDED;
    const pct = hasShield ? 100 : Math.min(100, Math.round((curCharge / maxCharge) * 100));

    document.querySelectorAll('.js-shield-fill').forEach((el) => {
      el.style.width = `${pct}%`;
    });
    const deskStatus = document.querySelector('.js-shield-status');
    if (deskStatus) {
      deskStatus.textContent = hasShield ? '已就绪 ✓' : `${curCharge}/${maxCharge}`;
    }
    const mobLabel = document.querySelector('.js-shield-label');
    if (mobLabel) {
      const icon = isFlap ? '📦' : '🛹';
      mobLabel.textContent = hasShield ? `${icon} 护盾就绪!` : `${icon} ${curCharge}/${maxCharge}`;
    }

    this.syncPauseBtns();
  }

  onRunCrashed() {
    this.crashTimestamp = performance.now();
    const eng = this.activeEngine;
    const score = eng.score;
    const prevBest = this.bestScores[this.mode];
    const isNewRecord = score > 0 && score >= prevBest;
    this.syncDynamicHUD();

    const earned = [...MEDALS[this.mode]].reverse().find((m) => score >= m.minScore);
    const isFlap = this.mode === 'flap';

    setTimeout(() => {
      if (eng.state !== 'crashed') return;
      document.getElementById('newRecordBadge').hidden = !isNewRecord;
      document.getElementById('resultHeading').textContent = isFlap ? '竹蜻蜓迫降啦！' : '撞到障碍停下啦！';
      document.getElementById('resultSub').textContent = isFlap
        ? '飞天大胖胖 · 巡航飞行结算单'
        : '胖胖大跑酷 · 街头冲刺结算单';

      document.getElementById('resultMedalIcon').textContent = earned ? earned.icon : '🐾';
      document.getElementById('resultMedalTitle').textContent = earned ? earned.title : '热身起步小橘猫';
      document.getElementById('finalScore').textContent = score.toLocaleString();
      document.getElementById('finalBest').textContent = this.bestScores[this.mode].toLocaleString();

      document.getElementById('switchOtherModeBtn').textContent = isFlap
        ? '🏃 切换到「胖胖大跑酷」玩玩'
        : '🚁 切换到「飞天大胖胖」玩玩';

      document.getElementById('resultModal').hidden = false;
    }, 520);
  }

  openMedalsModal() {
    document.querySelector('.js-best-flap').textContent = this.bestScores.flap.toLocaleString();
    document.querySelector('.js-best-run').textContent = this.bestScores.run.toLocaleString();

    const aceUnlocked = this.bestScores.flap >= 60 || this.bestScores.run >= 1500;
    const stamp = document.getElementById('aceCatStamp');
    if (aceUnlocked) {
      stamp.textContent = '👑 已认证 · 双栖王牌真猫金印';
      stamp.classList.remove('locked');
    } else {
      stamp.textContent = '🔒 达成任一模式👑王牌点亮金印';
      stamp.classList.add('locked');
    }

    const fillGrid = (elId, modeKey) => {
      const best = this.bestScores[modeKey];
      document.getElementById(elId).innerHTML = MEDALS[modeKey]
        .map((m) => {
          const unlocked = best >= m.minScore;
          return `
            <div class="dex-item${unlocked ? ' unlocked' : ''}">
              <div class="dex-item-top">
                <span class="dex-emoji">${m.icon}</span>
                <div>
                  <strong style="font-size:13px">${m.title}</strong>
                  <div style="font-size:10.5px;color:#a34d36;font-weight:700">目标 ${m.minScore} 分 ${unlocked ? '✓' : ''}</div>
                </div>
              </div>
              <p class="dex-desc">${m.desc}</p>
            </div>
          `;
        })
        .join('');
    };

    fillGrid('modalFlapMedals', 'flap');
    fillGrid('modalRunMedals', 'run');
    document.getElementById('medalsModal').hidden = false;
  }

  // ============ 主渲染帧循环 ============
  loop(now) {
    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(0.033, Math.max(0.001, rawDt));

    if (this.mode === 'flap') {
      const prevScore = this.flapGame.score;
      const prevSnacks = this.flapGame.snacksTotal;
      const prevShield = this.flapGame.hasShield;
      this.flapGame.update(dt, () => this.onRunCrashed());
      if (
        this.flapGame.score !== prevScore ||
        this.flapGame.snacksTotal !== prevSnacks ||
        this.flapGame.hasShield !== prevShield
      ) {
        this.syncDynamicHUD();
      }
      this.flapRenderer.render(this.flapGame);
    } else {
      const prevScore = this.runGame.score;
      const prevSnacks = this.runGame.snacksTotal;
      const prevBoard = this.runGame.hasHoverboard;
      this.runGame.update(dt, () => this.onRunCrashed());
      if (
        this.runGame.score !== prevScore ||
        this.runGame.snacksTotal !== prevSnacks ||
        this.runGame.hasHoverboard !== prevBoard
      ) {
        this.syncDynamicHUD();
      }
      this.runGame.render(this.flapRenderer.ctx, this.flapRenderer.dpr);
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  // ============ 一键导出双模式专属邮戳风「战绩明信片」 ============
  downloadPostcard() {
    const card = document.createElement('canvas');
    card.width = 720;
    card.height = 460;
    const g = card.getContext('2d');
    const isFlap = this.mode === 'flap';
    const score = this.activeEngine.score;
    const best = this.bestScores[this.mode];
    const earned = [...MEDALS[this.mode]].reverse().find((m) => score >= m.minScore);

    g.fillStyle = '#F4F1E8';
    g.fillRect(0, 0, 720, 460);
    g.strokeStyle = 'rgba(30, 42, 36, 0.06)';
    for (let x = 24; x < 720; x += 28) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 460); g.stroke();
    }
    for (let y = 24; y < 460; y += 28) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(720, y); g.stroke();
    }

    g.fillStyle = '#1E2A24';
    g.beginPath(); g.roundRect(30, 30, 666, 406, 16); g.fill();
    g.fillStyle = '#FFFDF7';
    g.strokeStyle = '#1E2A24';
    g.lineWidth = 3;
    g.beginPath(); g.roundRect(22, 22, 666, 406, 16); g.fill(); g.stroke();

    g.fillStyle = '#244536';
    g.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.fillText(
      isFlap
        ? '🚁 PUNPUN ARCADE // 飞天大胖胖 飞行日志'
        : '🏃 PUNPUN ARCADE // 胖胖大跑酷 冲刺战报',
      52,
      64
    );

    const today = new Date().toISOString().slice(0, 10);
    g.fillStyle = '#5F675B';
    g.textAlign = 'right';
    g.fillText(`DATE: ${today}`, 658, 64);
    g.textAlign = 'left';

    g.strokeStyle = 'rgba(30, 42, 36, 0.16)';
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(52, 82); g.lineTo(658, 82); g.stroke();

    // 左侧飞天胖胖高清立绘头像
    g.save();
    g.translate(165, 228);
    this.flapRenderer.drawStaticPunpunAvatar(g, 150);
    g.restore();

    g.fillStyle = '#A34D36';
    g.font = '700 15px "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif';
    g.fillText(
      `评定称号：${earned ? `${earned.icon} ${earned.title}` : '🐾 热身起步小橘猫'}`,
      306,
      136
    );

    g.fillStyle = '#1E2A24';
    g.font = '900 64px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.fillText(score.toLocaleString(), 304, 210);

    g.fillStyle = '#5F675B';
    g.font = '700 15px "Avenir Next", "PingFang SC", sans-serif';
    g.fillText(`该模式最高纪录：${best.toLocaleString()} 分`, 306, 250);
    g.fillText(`本局收集芝士冻干：${this.activeEngine.snacksTotal} 颗`, 306, 280);

    g.save();
    g.translate(588, 154);
    g.rotate(-0.11);
    g.strokeStyle = '#A34D36';
    g.lineWidth = 2.6;
    g.strokeRect(-46, -20, 92, 40);
    g.fillStyle = '#A34D36';
    g.font = '800 15px Georgia, "Songti SC", serif';
    g.textAlign = 'center';
    g.fillText(isFlap ? '王牌飞猫' : '街头猫皇', 0, 6);
    g.restore();

    g.fillStyle = '#1E2A24';
    g.beginPath(); g.roundRect(52, 344, 606, 54, 10); g.fill();
    g.fillStyle = '#FFD670';
    g.font = '700 14.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.fillText(`▶ 在线挑战：https://hicojuxy.github.io/punpun-arcade/?mode=${this.mode}`, 68, 377);

    const link = document.createElement('a');
    link.download = `punpun-${this.mode}-${score}.png`;
    link.href = card.toDataURL('image/png');
    link.click();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.punpunArcadeSound = sound;
  window.punpunArcade = new PunpunDualArcade();
});
