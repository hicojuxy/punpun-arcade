// 胖胖街机厅 3D 重置版 — WebGLRenderer 主管线、双 3D 世界调度、全屏手势/键鼠控制与高清战绩截图合成

import * as THREE from './vendor/three.module.min.js';
import { MEDALS } from './config.js?v=4';
import { sound } from './audio.js?v=4';
import { Flappy3DWorld } from './flappy3d.js?v=4';
import { Runner3DWorld } from './runner3d.js?v=4';

const STORAGE = {
  BEST_FLAP: 'punpun_arcade_best_flap_v1',
  BEST_RUN: 'punpun_arcade_best_run_v1',
};

class Punpun3DArcadeApp {
  constructor() {
    this.canvas = document.getElementById('webglCanvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // 支持将实时 3D 画面直接合入战绩纪念明信片！
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.flapWorld = new Flappy3DWorld();
    this.runWorld = new Runner3DWorld();

    this.bestScores = {
      flap: parseInt(localStorage.getItem(STORAGE.BEST_FLAP) || '0', 10) || 0,
      run: parseInt(localStorage.getItem(STORAGE.BEST_RUN) || '0', 10) || 0,
    };

    const params = new URLSearchParams(window.location.search);
    this.mode = params.get('mode') === 'run' ? 'run' : 'flap';
    this.crashTimestamp = 0;
    this.bannerTimer = null;

    this.swipeActive = false;
    this.swipeStart = { x: 0, y: 0 };
    this.swipedInDrag = false;

    this.handleResize();
    this.bindUI();
    this.bindInputs();
    this.switchMode(this.mode, false);

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  get activeWorld() {
    return this.mode === 'flap' ? this.flapWorld : this.runWorld;
  }

  handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    this.flapWorld.onResize(aspect);
    this.runWorld.onResize(aspect);
  }

  switchMode(newMode, playSfx = true) {
    if (playSfx) sound.playClick();
    this.mode = newMode === 'run' ? 'run' : 'flap';

    try {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', this.mode);
      window.history.replaceState({}, '', url);
    } catch (_) {}

    this.closeAllModals();
    this.activeWorld.reset();
    this.syncStaticModeUI();
    this.syncHUD();
  }

  startGameFromMenu() {
    if (this.mode === 'flap') {
      this.flapWorld.flap();
    } else {
      this.runWorld.startRun();
      sound.playJump();
    }
    this.syncHUD();
  }

  restartCurrent(playSfx = true) {
    if (playSfx) sound.playClick();
    this.closeAllModals();
    this.activeWorld.reset();
    this.syncHUD();
  }

  togglePause() {
    const w = this.activeWorld;
    if (w.state === 'playing') {
      w.state = 'paused';
      sound.playClick();
      document.getElementById('pauseOverlay').hidden = false;
    } else if (w.state === 'paused') {
      w.state = 'playing';
      sound.playClick();
      document.getElementById('pauseOverlay').hidden = true;
    }
    this.syncHUD();
  }

  closeAllModals() {
    ['pauseOverlay', 'medalsModal', 'resultModal'].forEach((id) => {
      document.getElementById(id).hidden = true;
    });
  }

  // ============ UI 事件绑定 ============
  bindUI() {
    window.addEventListener('resize', () => this.handleResize());

    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-mode');
        if (target && target !== this.mode) {
          this.switchMode(target, true);
        }
      });
    });

    document.getElementById('startPlayBtn').addEventListener('click', () => {
      sound.init();
      this.startGameFromMenu();
    });

    document.querySelectorAll('.js-btn-sound').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.toggleMute();
        this.syncSoundIcon();
      });
    });

    document.querySelectorAll('.js-btn-pause').forEach((btn) => {
      btn.addEventListener('click', () => this.togglePause());
    });

    document.getElementById('resumeBtn').addEventListener('click', () => this.togglePause());
    document.getElementById('pauseRestartBtn').addEventListener('click', () => this.restartCurrent(true));

    document.querySelectorAll('.js-btn-medals').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        if (this.activeWorld.state === 'playing') {
          this.activeWorld.state = 'paused';
        }
        this.openMedalsModal();
        this.syncHUD();
      });
    });

    document.getElementById('closeMedalsBtn').addEventListener('click', () => {
      sound.playClick();
      document.getElementById('medalsModal').hidden = true;
      if (this.activeWorld.state === 'paused') {
        document.getElementById('pauseOverlay').hidden = false;
      }
    });

    // 跑酷模式底部四向触控键
    document.querySelectorAll('.js-run-left').forEach((b) =>
      b.addEventListener('pointerdown', () => this.mode === 'run' && this.runWorld.moveLane(-1))
    );
    document.querySelectorAll('.js-run-right').forEach((b) =>
      b.addEventListener('pointerdown', () => this.mode === 'run' && this.runWorld.moveLane(1))
    );
    document.querySelectorAll('.js-run-up').forEach((b) =>
      b.addEventListener('pointerdown', () => this.mode === 'run' && this.runWorld.jump())
    );
    document.querySelectorAll('.js-run-down').forEach((b) =>
      b.addEventListener('pointerdown', () => this.mode === 'run' && this.runWorld.slide())
    );

    // 结算弹窗按钮
    document.getElementById('playAgainBtn').addEventListener('click', () => this.restartCurrent(true));
    document.getElementById('switchOtherModeBtn').addEventListener('click', () =>
      this.switchMode(this.mode === 'flap' ? 'run' : 'flap', true)
    );
    document.getElementById('saveCardBtn').addEventListener('click', () => {
      sound.playClick();
      this.export3DPostcard();
    });
  }

  // ============ 全屏 3D 舞台手势与键盘零延迟操控 ============
  bindInputs() {
    this.canvas.addEventListener('pointerdown', (e) => {
      sound.init();
      const w = this.activeWorld;
      if (w.state === 'paused' || w.state === 'crashed') return;

      if (this.mode === 'flap') {
        this.flapWorld.flap();
        this.syncHUD();
        return;
      }

      // 跑酷 3D 模式：全屏四向超灵敏滑动
      this.swipeActive = true;
      this.swipedInDrag = false;
      this.swipeStart = { x: e.clientX, y: e.clientY };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode !== 'run' || !this.swipeActive) return;

      const dx = e.clientX - this.swipeStart.x;
      const dy = e.clientY - this.swipeStart.y;
      const threshold = 20;
      if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        this.runWorld.moveLane(dx > 0 ? 1 : -1);
      } else if (dy < 0) {
        this.runWorld.jump();
      } else {
        this.runWorld.slide();
      }

      this.swipedInDrag = true;
      this.swipeStart = { x: e.clientX, y: e.clientY };
      this.syncHUD();
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (this.mode === 'run' && this.swipeActive) {
        if (!this.swipedInDrag) {
          if (this.runWorld.state === 'ready') {
            this.startGameFromMenu();
          } else if (this.runWorld.state === 'playing') {
            const relX = e.clientX / Math.max(1, window.innerWidth);
            if (relX < 0.32) this.runWorld.moveLane(-1);
            else if (relX > 0.68) this.runWorld.moveLane(1);
            else this.runWorld.jump();
          }
        }
      }
      this.swipeActive = false;
    });

    this.canvas.addEventListener('pointercancel', () => {
      this.swipeActive = false;
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;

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
        if (this.activeWorld.state === 'playing' || this.activeWorld.state === 'paused') {
          this.togglePause();
        }
        return;
      }

      if (this.mode === 'flap') {
        if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
          e.preventDefault();
          this.flapWorld.flap();
          this.syncHUD();
        }
      } else {
        if (['ArrowLeft', 'KeyA'].includes(e.code)) {
          e.preventDefault();
          this.runWorld.moveLane(-1);
          this.syncHUD();
        } else if (['ArrowRight', 'KeyD'].includes(e.code)) {
          e.preventDefault();
          this.runWorld.moveLane(1);
          this.syncHUD();
        } else if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) {
          e.preventDefault();
          this.runWorld.jump();
          this.syncHUD();
        } else if (['ArrowDown', 'KeyS'].includes(e.code)) {
          e.preventDefault();
          this.runWorld.slide();
          this.syncHUD();
        }
      }
    });
  }

  // ============ 界面状态与动态特效同步 ============
  syncSoundIcon() {
    const ico = sound.muted ? '🔇' : '🔊';
    document.querySelectorAll('.js-btn-sound').forEach((b) => (b.textContent = ico));
  }

  syncStaticModeUI() {
    const isFlap = this.mode === 'flap';
    document.querySelectorAll('.mode-switch-btn').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-mode') === this.mode);
    });
    document.querySelectorAll('.hero-mode-card').forEach((b) => {
      b.classList.toggle('is-selected', b.getAttribute('data-mode') === this.mode);
    });

    document.querySelector('.js-hero-title').textContent = isFlap ? '飞天大胖胖 3D' : '胖胖大跑酷 3D';
    document.querySelector('.js-hero-tagline').textContent = isFlap
      ? '微缩风车热气球世界 · 立体麻绳猫抓柱 · 纸箱防撞帽'
      : '3D 阳光猫街有轨电车 · 斜坡冲上车顶 · 喷气背包飞上云端';
    document.querySelector('.js-start-btn-text').textContent = isFlap ? '立即起飞！' : '立即开跑！';
    document.querySelector('.js-shield-icon').textContent = isFlap ? '📦' : '🛹';

    document.getElementById('flapHintChip').hidden = !isFlap;
    document.getElementById('runTouchPad').hidden = isFlap;

    this.syncSoundIcon();
  }

  syncHUD() {
    const w = this.activeWorld;
    const isFlap = this.mode === 'flap';
    const isReady = w.state === 'ready';
    const isPlayingOrPaused = w.state === 'playing' || w.state === 'paused';

    document.getElementById('startOverlay').hidden = !isReady;
    document.getElementById('liveScoreHud').hidden = isReady;
    document.getElementById('powerHud').hidden = isReady;
    document.getElementById('playingControlsHud').hidden = !isPlayingOrPaused;
    document.querySelector('.js-btn-pause').hidden = !isPlayingOrPaused;

    const score = w.score;
    if (score > this.bestScores[this.mode]) {
      this.bestScores[this.mode] = score;
      localStorage.setItem(isFlap ? STORAGE.BEST_FLAP : STORAGE.BEST_RUN, String(score));
    }

    document.querySelectorAll('.js-score').forEach((el) => (el.textContent = score.toLocaleString()));
    document.querySelectorAll('.js-best').forEach((el) =>
      (el.textContent = this.bestScores[this.mode].toLocaleString())
    );
    document.querySelectorAll('.js-snacks').forEach((el) => (el.textContent = String(w.snacksTotal || 0)));

    // 护盾胶囊进度
    const hasShield = isFlap ? w.hasShield : w.hasHoverboard;
    const cur = isFlap ? w.shieldCharge : w.boardCharge;
    const target = isFlap ? w.shieldChargeTarget : w.boardChargeTarget;
    const pct = hasShield ? 100 : Math.min(100, Math.round((cur / target) * 100));

    document.querySelector('.js-shield-fill').style.width = `${pct}%`;
    document.querySelector('.js-shield-text').textContent = hasShield
      ? isFlap
        ? '纸箱护盾已激活 ✓'
        : '悬浮滑板护体中 ✓'
      : isFlap
        ? `纸箱护盾 ${cur}/${target}`
        : `鱼骨滑板 ${cur}/${target}`;
    document.getElementById('shieldPill').classList.toggle('is-ready', hasShield);

    // 跑酷专属喷气背包与磁铁倒计时
    const jetPill = document.getElementById('jetpackPill');
    const magPill = document.getElementById('magnetPill');
    if (!isFlap && this.runWorld.jetpackTimer > 0) {
      jetPill.hidden = false;
      document.getElementById('jetpackSec').textContent = `${this.runWorld.jetpackTimer.toFixed(1)}s`;
    } else {
      jetPill.hidden = true;
    }

    if (!isFlap && this.runWorld.magnetTimer > 0) {
      magPill.hidden = false;
      document.getElementById('magnetSec').textContent = `${this.runWorld.magnetTimer.toFixed(1)}s`;
    } else {
      magPill.hidden = true;
    }
  }

  popScoreNumber() {
    const numEl = document.getElementById('bigLiveScore');
    numEl.classList.add('is-popping');
    clearTimeout(this.popTimer);
    this.popTimer = setTimeout(() => numEl.classList.remove('is-popping'), 130);
  }

  showBanner(text, variant = 'gold') {
    const el = document.getElementById('eventBanner');
    el.textContent = text;
    el.className = `event-banner ${variant}`;
    el.hidden = false;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => {
      el.hidden = true;
    }, 1850);
  }

  onCrashed() {
    this.crashTimestamp = performance.now();
    const w = this.activeWorld;
    const score = w.score;
    const isNewRecord = score > 0 && score >= this.bestScores[this.mode];
    this.syncHUD();

    const earned = [...MEDALS[this.mode]].reverse().find((m) => score >= m.minScore);
    const isFlap = this.mode === 'flap';

    setTimeout(() => {
      if (w.state !== 'crashed') return;
      document.getElementById('newRecordBadge').hidden = !isNewRecord;
      document.getElementById('resultHeading').textContent = isFlap ? '竹蜻蜓迫降草坪啦！' : '撞上街区路障啦！';
      document.getElementById('resultSub').textContent = isFlap
        ? '飞天大胖胖 3D · 巡航战报'
        : '胖胖大跑酷 3D · 冲刺战报';
      document.getElementById('resultMedalIcon').textContent = earned ? earned.icon : '🐾';
      document.getElementById('resultMedalTitle').textContent = earned ? earned.title : '元气热身小胖猫';
      document.getElementById('finalScore').textContent = score.toLocaleString();
      document.getElementById('finalBest').textContent = this.bestScores[this.mode].toLocaleString();
      document.getElementById('switchOtherModeBtn').textContent = isFlap
        ? '🏃 切换到「胖胖大跑酷 3D」'
        : '🚁 切换到「飞天大胖胖 3D」';

      document.getElementById('resultModal').hidden = false;
    }, 550);
  }

  openMedalsModal() {
    document.querySelector('.js-best-flap').textContent = this.bestScores.flap.toLocaleString();
    document.querySelector('.js-best-run').textContent = this.bestScores.run.toLocaleString();

    const ace = this.bestScores.flap >= 60 || this.bestScores.run >= 1500;
    const stamp = document.getElementById('aceCatStamp');
    stamp.textContent = ace ? '👑 已认证 · 3D 王牌真猫金印' : '🔒 达成任一👑王牌点亮真猫金印';
    stamp.classList.toggle('locked', !ace);

    const renderList = (elId, key) => {
      const best = this.bestScores[key];
      document.getElementById(elId).innerHTML = MEDALS[key]
        .map((m) => {
          const ok = best >= m.minScore;
          return `
            <div class="medal-card${ok ? ' unlocked' : ''}">
              <div class="mc-top">
                <span class="mc-ico">${m.icon}</span>
                <div>
                  <strong style="font-size:13px">${m.title}</strong>
                  <div style="font-size:11px;color:#d95d16;font-weight:800">目标 ${m.minScore} 分 ${ok ? '✓' : ''}</div>
                </div>
              </div>
              <p class="mc-desc">${m.desc}</p>
            </div>
          `;
        })
        .join('');
    };

    renderList('modalFlapMedals', 'flap');
    renderList('modalRunMedals', 'run');
    document.getElementById('medalsModal').hidden = false;
  }

  // ============ 主 WebGL 3D 渲染帧循环 ============
  loop(now) {
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.035, Math.max(0.001, rawDt));

    const w = this.activeWorld;
    const prevScore = w.score;

    w.update(dt, {
      onCrash: () => this.onCrashed(),
      onScorePop: () => this.popScoreNumber(),
      onCoinPop: () => this.popScoreNumber(),
      onBanner: (txt, variant) => this.showBanner(txt, variant),
    });

    if (w.score !== prevScore || this.mode === 'run') {
      this.syncHUD();
    }

    this.renderer.render(w.scene, w.camera);
    requestAnimationFrame((t) => this.loop(t));
  }

  // ============ 合成含真实 3D 游戏快照的精美战绩纪念卡 PNG ============
  export3DPostcard() {
    const card = document.createElement('canvas');
    card.width = 760;
    card.height = 460;
    const g = card.getContext('2d');
    const isFlap = this.mode === 'flap';
    const score = this.activeWorld.score;
    const best = this.bestScores[this.mode];
    const earned = [...MEDALS[this.mode]].reverse().find((m) => score >= m.minScore);

    g.fillStyle = '#FFF8EB';
    g.fillRect(0, 0, 760, 460);

    g.fillStyle = '#221C18';
    g.beginPath(); g.roundRect(26, 26, 712, 412, 22); g.fill();
    g.fillStyle = '#FFFDF9';
    g.strokeStyle = '#221C18';
    g.lineWidth = 4;
    g.beginPath(); g.roundRect(18, 18, 712, 412, 22); g.fill(); g.stroke();

    // 左侧嵌入当前实时 WebGL 3D 游戏场景实拍图！
    g.save();
    g.beginPath();
    g.roundRect(42, 44, 286, 360, 16);
    g.clip();
    const sw = this.canvas.width;
    const sh = this.canvas.height;
    const targetRatio = 286 / 360;
    let cropW = sw;
    let cropH = sh;
    if (sw / sh > targetRatio) cropW = sh * targetRatio;
    else cropH = sw / targetRatio;
    g.drawImage(
      this.canvas,
      (sw - cropW) / 2,
      (sh - cropH) / 2,
      cropW,
      cropH,
      42,
      44,
      286,
      360
    );
    g.restore();
    g.strokeStyle = '#221C18';
    g.lineWidth = 3;
    g.beginPath(); g.roundRect(42, 44, 286, 360, 16); g.stroke();

    // 右侧战报信息
    g.fillStyle = '#FF731D';
    g.font = '900 15px "Avenir Next", "PingFang SC", sans-serif';
    g.fillText(isFlap ? '🚁 飞天大胖胖 3D · 战绩卡' : '🏃 胖胖大跑酷 3D · 战绩卡', 356, 76);

    g.fillStyle = '#221C18';
    g.font = '900 68px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.fillText(score.toLocaleString(), 354, 164);

    g.fillStyle = '#63584F';
    g.font = '800 16px "Avenir Next", "PingFang SC", sans-serif';
    g.fillText(`获得称号：${earned ? `${earned.icon} ${earned.title}` : '🐾 元气热身小胖猫'}`, 356, 214);
    g.fillText(`历史最高：${best.toLocaleString()} 分`, 356, 248);
    g.fillText(`收集冻干：${this.activeWorld.snacksTotal} 颗`, 356, 282);

    g.fillStyle = '#221C18';
    g.beginPath(); g.roundRect(356, 336, 344, 58, 14); g.fill();
    g.fillStyle = '#FFD43B';
    g.font = '800 13.5px ui-monospace, monospace';
    g.fillText(`hicojuxy.github.io/punpun-arcade/?mode=${this.mode}`, 374, 370);

    const a = document.createElement('a');
    a.download = `punpun-3d-${this.mode}-${score}.png`;
    a.href = card.toDataURL('image/png');
    a.click();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.punpun3D = new Punpun3DArcadeApp();
});
