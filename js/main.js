// 胖胖海滨跑酷 & 晴空飞跃 — 真猫胖胖加载调度、双海岛世界切换、触屏手势与明信片导出总控

import * as T from './vendor/three.module.min.js';
import { MEDALS } from './config.js?v=5';
import { sound } from './audio.js?v=5';
import { RealPunpunActor } from './realcat/actor.js?v=5';
import { Runner3DWorld } from './runner3d.js?v=5';
import { Flappy3DWorld } from './flappy3d.js?v=5';

const STORAGE = {
  BEST_FLAP: 'punpun_arcade_best_flap_v1',
  BEST_RUN: 'punpun_arcade_best_run_v1',
};

class PunpunIslandArcade {
  constructor() {
    this.canvas = document.getElementById('view');
    this.renderer = new T.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.outputColorSpace = T.SRGBColorSpace;

    // 单例共享真猫胖胖 3D 雕塑毛发角色
    this.actor = new RealPunpunActor();
    this.runWorld = new Runner3DWorld(this.actor);
    this.flapWorld = new Flappy3DWorld(this.actor);

    this.bestScores = {
      flap: parseInt(localStorage.getItem(STORAGE.BEST_FLAP) || '0', 10) || 0,
      run: parseInt(localStorage.getItem(STORAGE.BEST_RUN) || '0', 10) || 0,
    };

    // 默认优先展示「海滨跑酷」模式，同时兼容 ?mode=flap / ?mode=run 参数直达
    const params = new URLSearchParams(window.location.search);
    this.mode = params.get('mode') === 'flap' ? 'flap' : 'run';
    this.crashAt = 0;
    this.toastTimer = null;

    this.swipeActive = false;
    this.swipeOrigin = { x: 0, y: 0 };
    this.swipedOnce = false;

    this.handleResize();
    this.bindUI();
    this.bindInputs();
    this.switchMode(this.mode, false);

    // 异步加载真猫 body.bin 躯干与十万根锥度毛发
    this.actor
      .load()
      .then(() => {
        const startBtn = document.getElementById('startBtn');
        startBtn.disabled = false;
        this.syncModeStaticText();
        this.activeWorld.attachActor();
      })
      .catch((err) => {
        console.error(err);
        const startBtn = document.getElementById('startBtn');
        startBtn.disabled = false;
        startBtn.textContent = '出发';
      });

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
    this.runWorld.onResize(aspect);
    this.flapWorld.onResize(aspect);
  }

  switchMode(newMode, playSfx = true) {
    if (playSfx) sound.playClick();
    this.mode = newMode === 'flap' ? 'flap' : 'run';

    try {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', this.mode);
      window.history.replaceState({}, '', url);
    } catch (_) {}

    this.closeModals();
    this.activeWorld.reset();
    this.syncModeStaticText();
    this.syncHUD();
  }

  startPlay() {
    if (!this.actor.ready) return;
    sound.init();
    if (this.mode === 'flap') {
      this.flapWorld.flap();
    } else {
      this.runWorld.startRun();
    }
    this.syncHUD();
  }

  restartCurrent(playSfx = true) {
    if (playSfx) sound.playClick();
    this.closeModals();
    this.activeWorld.reset();
    this.syncHUD();
  }

  togglePause() {
    const w = this.activeWorld;
    if (w.state === 'playing') {
      w.state = 'paused';
      sound.playClick();
      document.getElementById('pauseModal').hidden = false;
    } else if (w.state === 'paused') {
      w.state = 'playing';
      sound.playClick();
      document.getElementById('pauseModal').hidden = true;
    }
    this.syncHUD();
  }

  closeModals() {
    ['pauseModal', 'medalsModal', 'resultModal'].forEach((id) => {
      document.getElementById(id).hidden = true;
    });
  }

  bindUI() {
    window.addEventListener('resize', () => this.handleResize());

    document.querySelectorAll('.chip[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-mode');
        if (target && target !== this.mode) {
          this.switchMode(target, true);
        }
      });
    });

    document.getElementById('startBtn').addEventListener('click', () => {
      this.startPlay();
    });

    document.getElementById('petCatBtn').addEventListener('click', () => {
      sound.init();
      sound.playRealMeow(0.78, 1.0);
      this.actor.triggerMeow(0.95);
    });

    document.querySelectorAll('.js-btn-sound').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.toggleMute();
        this.syncSoundLabel();
      });
    });

    document.querySelectorAll('.js-btn-pause').forEach((btn) => {
      btn.addEventListener('click', () => this.togglePause());
    });

    document.getElementById('resumeBtn').addEventListener('click', () => this.togglePause());
    document.getElementById('restartFromPauseBtn').addEventListener('click', () => this.restartCurrent(true));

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
        document.getElementById('pauseModal').hidden = false;
      }
    });

    // 跑酷四向辅助软键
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

    // 结算明信片按钮
    document.getElementById('playAgainBtn').addEventListener('click', () => this.restartCurrent(true));
    document.getElementById('switchModeResultBtn').addEventListener('click', () =>
      this.switchMode(this.mode === 'run' ? 'flap' : 'run', true)
    );
    document.getElementById('savePostcardBtn').addEventListener('click', () => {
      sound.playClick();
      this.exportPostcard();
    });
  }

  bindInputs() {
    // 鼠标移动时让主菜单待机的真猫胖胖转头看向鼠标！
    window.addEventListener('pointermove', (e) => {
      if (this.activeWorld.state === 'ready') {
        const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.55) * 2;
        const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        this.activeWorld.setGaze(-nx, ny);
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      sound.init();
      if (!this.actor.ready) return;
      const w = this.activeWorld;

      // 主菜单待机时点击真猫胖胖：摸头并播放真猫原声喵叫！
      if (w.state === 'ready') {
        if (this.mode === 'flap') {
          this.startPlay();
        } else {
          sound.playRealMeow(0.75, 1.02);
          this.actor.triggerMeow(0.9);
        }
        return;
      }

      if (w.state !== 'playing') return;

      if (this.mode === 'flap') {
        this.flapWorld.flap();
        this.syncHUD();
        return;
      }

      this.swipeActive = true;
      this.swipedOnce = false;
      this.swipeOrigin = { x: e.clientX, y: e.clientY };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode !== 'run' || !this.swipeActive) return;
      const dx = e.clientX - this.swipeOrigin.x;
      const dy = e.clientY - this.swipeOrigin.y;
      const threshold = 20;
      if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        this.runWorld.moveLane(dx > 0 ? 1 : -1);
      } else if (dy < 0) {
        this.runWorld.jump();
      } else {
        this.runWorld.slide();
      }

      this.swipedOnce = true;
      this.swipeOrigin = { x: e.clientX, y: e.clientY };
      this.syncHUD();
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (this.mode === 'run' && this.swipeActive && !this.swipedOnce && this.runWorld.state === 'playing') {
        const relX = e.clientX / Math.max(1, window.innerWidth);
        if (relX < 0.32) this.runWorld.moveLane(-1);
        else if (relX > 0.68) this.runWorld.moveLane(1);
        else this.runWorld.jump();
      }
      this.swipeActive = false;
    });

    this.canvas.addEventListener('pointercancel', () => {
      this.swipeActive = false;
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat || !this.actor.ready) return;

      if (!document.getElementById('resultModal').hidden) {
        if (['Space', 'Enter'].includes(e.code) && performance.now() - this.crashAt > 450) {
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
        if (this.runWorld.state === 'ready' && ['Space', 'Enter', 'ArrowUp', 'KeyW'].includes(e.code)) {
          e.preventDefault();
          this.startPlay();
          return;
        }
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

  syncSoundLabel() {
    const label = sound.muted ? '静音' : '声音';
    document.querySelectorAll('.js-btn-sound').forEach((b) => (b.textContent = label));
  }

  syncModeStaticText() {
    const isRun = this.mode === 'run';
    document.querySelectorAll('.chip[data-mode]').forEach((b) => {
      b.setAttribute('aria-selected', String(b.getAttribute('data-mode') === this.mode));
    });

    document.querySelector('.js-poster-title').textContent = isRun ? '胖胖跑酷' : '飞天大胖胖';
    document.querySelector('.js-poster-desc').textContent = isRun
      ? '沿着灯塔海湾的木栈铁道慢跑出发，随着分数越来越快；跳过港口货箱、伏地钻过彩旗木门，顺着斜坡跑上叮叮车顶吃小鱼干。'
      : '戴上小巧黄铜竹蜻蜓飞越灯塔群岛海湾，穿过红白海港航标柱，吃满小鱼干点亮月光护盾。';

    const startBtn = document.getElementById('startBtn');
    if (this.actor.ready) {
      startBtn.textContent = isRun ? '出发跑酷' : '起飞巡航';
    }

    document.querySelector('.js-keys-tip').innerHTML = isRun
      ? '电脑：<kbd>A</kbd><kbd>D</kbd> 或 <kbd>←</kbd><kbd>→</kbd> 变道，<kbd>空格</kbd>/<kbd>W</kbd> 跳，<kbd>S</kbd>/<kbd>↓</kbd> 伏地钻过 · 手机：全屏上下左右滑动'
      : '电脑：点击画面或按 <kbd>空格</kbd> / <kbd>W</kbd> / <kbd>↑</kbd> 扑腾升空 · 手机：轻点屏幕任意位置起飞';

    document.getElementById('shieldTitle').textContent = isRun ? '冲浪板护盾' : '月光环护盾';
    this.syncSoundLabel();
  }

  syncHUD() {
    const w = this.activeWorld;
    const isRun = this.mode === 'run';
    const isReady = w.state === 'ready';
    const active = w.state === 'playing' || w.state === 'paused';

    document.getElementById('titleScreen').hidden = !isReady;
    document.getElementById('playHud').hidden = isReady;
    document.querySelector('.js-btn-pause').hidden = !active;
    document.getElementById('touchPad').hidden = !(isRun && active);

    const score = w.score;
    if (score > this.bestScores[this.mode]) {
      this.bestScores[this.mode] = score;
      localStorage.setItem(isRun ? STORAGE.BEST_RUN : STORAGE.BEST_FLAP, String(score));
    }

    document.querySelectorAll('.js-score').forEach((el) => (el.textContent = score.toLocaleString()));
    document.querySelectorAll('.js-best').forEach((el) =>
      (el.textContent = this.bestScores[this.mode].toLocaleString())
    );
    document.querySelectorAll('.js-snacks').forEach((el) => (el.textContent = String(w.snacksTotal || 0)));

    const hasShield = isRun ? w.hasHoverboard : w.hasShield;
    const cur = isRun ? w.boardCharge : w.shieldCharge;
    const max = isRun ? w.boardChargeTarget : w.shieldChargeTarget;
    const pct = hasShield ? 100 : Math.min(100, Math.round((cur / max) * 100));

    const fill = document.getElementById('shieldFill');
    fill.style.width = `${pct}%`;
    fill.classList.toggle('ready', hasShield);
    document.getElementById('shieldCount').textContent = hasShield ? '已就绪' : `${cur} / ${max}`;

    const speedNote = document.getElementById('speedReadout');
    if (isRun) {
      const mult = (this.runWorld.speed / 10.5).toFixed(2);
      const magTxt = this.runWorld.magnetTimer > 0 ? ` · 磁力 ${this.runWorld.magnetTimer.toFixed(1)}s` : '';
      speedNote.textContent = `当前配速 ${mult}x${magTxt}`;
    } else {
      const mult = ((3.9 + w.score * 0.035) / 3.9).toFixed(2);
      speedNote.textContent = `巡航风速 ${Math.min(1.62, Number(mult)).toFixed(2)}x`;
    }
  }

  popScore() {
    const el = document.getElementById('liveScore');
    el.classList.add('is-pop');
    clearTimeout(this.popTimer);
    this.popTimer = setTimeout(() => el.classList.remove('is-pop'), 130);
  }

  showToast(msg) {
    const el = document.getElementById('toastBanner');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2100);
  }

  onCrash() {
    this.crashAt = performance.now();
    const w = this.activeWorld;
    const score = w.score;
    const isNew = score > 0 && score >= this.bestScores[this.mode];
    this.syncHUD();

    const earned = [...MEDALS[this.mode]].reverse().find((m) => score >= m.minScore);
    const isRun = this.mode === 'run';

    setTimeout(() => {
      if (w.state !== 'crashed') return;
      document.getElementById('newBestTag').hidden = !isNew;
      document.getElementById('resultHeading').textContent = isRun
        ? '撞上路障，坐下喘口气'
        : '落回木栈桥休息啦';
      document.getElementById('resultSub').textContent = isRun
        ? '胖胖海滨跑酷 · 航海记录单'
        : '飞天大胖胖 · 海湾飞行日志';
      document.getElementById('resIcon').textContent = earned ? earned.icon : '🐾';
      document.getElementById('resTitle').textContent = earned ? earned.title : '海风热身小橘猫';
      document.getElementById('finalScore').textContent = score.toLocaleString();
      document.getElementById('finalBest').textContent = this.bestScores[this.mode].toLocaleString();
      document.getElementById('switchModeResultBtn').textContent = isRun
        ? '切换到「晴空飞跃」玩玩'
        : '切换到「海滨跑酷」玩玩';

      document.getElementById('resultModal').hidden = false;
    }, 550);
  }

  openMedalsModal() {
    document.querySelector('.js-best-run').textContent = this.bestScores.run.toLocaleString();
    document.querySelector('.js-best-flap').textContent = this.bestScores.flap.toLocaleString();

    const ace = this.bestScores.flap >= 60 || this.bestScores.run >= 1500;
    const stamp = document.getElementById('aceStamp');
    stamp.textContent = ace ? '已盖章 · 双栖王牌真猫邮戳' : '达成任一王牌勋章点亮邮戳';
    stamp.classList.toggle('unlocked', ace);

    const fill = (id, key) => {
      const best = this.bestScores[key];
      document.getElementById(id).innerHTML = MEDALS[key]
        .map((m) => {
          const got = best >= m.minScore;
          return `
            <div class="medal-tile${got ? ' got' : ''}">
              <div class="mt-head">
                <span class="mt-ico">${m.icon}</span>
                <div>
                  <strong>${m.title}</strong>
                  <div style="font-size:11.5px;color:#dc3f22">目标 ${m.minScore} 分 ${got ? '· 已达成' : ''}</div>
                </div>
              </div>
              <p>${m.desc}</p>
            </div>
          `;
        })
        .join('');
    };

    fill('runMedalGrid', 'run');
    fill('flapMedalGrid', 'flap');
    document.getElementById('medalsModal').hidden = false;
  }

  loop(now) {
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.035, Math.max(0.001, rawDt));

    const w = this.activeWorld;
    const prevScore = w.score;

    w.update(dt, {
      onCrash: () => this.onCrash(),
      onScorePop: () => this.popScore(),
      onBanner: (txt) => this.showToast(txt),
    });

    if (w.score !== prevScore || w.state === 'playing') {
      this.syncHUD();
    }

    this.renderer.render(w.scene, w.camera);
    requestAnimationFrame((t) => this.loop(t));
  }

  exportPostcard() {
    const card = document.createElement('canvas');
    card.width = 760;
    card.height = 460;
    const g = card.getContext('2d');
    const isRun = this.mode === 'run';
    const score = this.activeWorld.score;
    const best = this.bestScores[this.mode];
    const earned = [...MEDALS[this.mode]].reverse().find((m) => score >= m.minScore);

    // 航空信封底框
    g.fillStyle = '#FFFDF6';
    g.fillRect(0, 0, 760, 460);
    g.strokeStyle = '#1F3346';
    g.lineWidth = 6;
    g.strokeRect(16, 16, 728, 428);

    // 左侧嵌入当前真猫 3D 场景快照
    g.save();
    g.beginPath();
    g.roundRect(38, 38, 294, 384, 14);
    g.clip();
    const sw = this.canvas.width;
    const sh = this.canvas.height;
    const ratio = 294 / 384;
    let cw = sw;
    let ch = sh;
    if (sw / sh > ratio) cw = sh * ratio;
    else ch = sw / ratio;
    g.drawImage(this.canvas, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 38, 38, 294, 384);
    g.restore();

    g.fillStyle = '#DC3F22';
    g.font = '700 15px "Microsoft YaHei", sans-serif';
    g.fillText(isRun ? '胖胖群岛明信片 · 海滨灯塔跑酷' : '胖胖群岛明信片 · 晴空海湾飞跃', 362, 74);

    g.fillStyle = '#1F3346';
    g.font = '900 72px ui-monospace, monospace';
    g.fillText(score.toLocaleString(), 360, 168);

    g.font = '700 17px "Microsoft YaHei", sans-serif';
    g.fillText(`评定邮戳：${earned ? `${earned.icon} ${earned.title}` : '🐾 海风热身小橘猫'}`, 362, 220);
    g.fillText(`历史最高：${best.toLocaleString()} 分`, 362, 256);
    g.fillText(`收集小鱼干：${this.activeWorld.snacksTotal} 条`, 362, 292);

    g.fillStyle = '#1F3346';
    g.beginPath();
    g.roundRect(362, 348, 348, 56, 12);
    g.fill();
    g.fillStyle = '#FFB635';
    g.font = '700 14px ui-monospace, monospace';
    g.fillText(`hicojuxy.github.io/punpun-arcade/?mode=${this.mode}`, 380, 381);

    const a = document.createElement('a');
    a.download = `punpun-island-${this.mode}-${score}.png`;
    a.href = card.toDataURL('image/png');
    a.click();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.punpunIsland = new PunpunIslandArcade();
});
