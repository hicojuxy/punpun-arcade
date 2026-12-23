// 胖胖海滨跑酷 & 晴空飞跃 — 真猫胖胖多档加载调度、电影级后处理画质系统、移动端零崩溃守护与明信片导出总控

import * as T from './vendor/three.module.min.js';
import { MEDALS } from './config.js?v=6';
import { sound } from './audio.js?v=6';
import {
  IslandPostPipeline,
  QUALITY_ORDER,
  QUALITY_TIERS,
  detectOptimalQuality,
  isMobileDevice,
} from './postfx.js?v=6';
import { RealPunpunActor } from './realcat/actor.js?v=6';
import { Runner3DWorld } from './runner3d.js?v=6';
import { Flappy3DWorld } from './flappy3d.js?v=6';

const STORAGE = {
  BEST_FLAP: 'punpun_arcade_best_flap_v1',
  BEST_RUN: 'punpun_arcade_best_run_v1',
  QUALITY: 'punpun_arcade_quality_v1',
};

function safeGet(key, fallback = '') {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch (_) {
    return fallback;
  }
}

function safeSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch (_) {}
}

function roundRectPath(g, x, y, w, h, rad = 10) {
  const r = Math.max(0, Math.min(rad, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

class PunpunIslandArcade {
  constructor() {
    this.canvas = document.getElementById('view');
    this.isMobile = isMobileDevice();

    // 移除 preserveDrawingBuffer: true，彻底根治 iOS Safari / 移动端 WebKit 双缓冲显存溢出闪退！
    // 明信片截图改为同步调用单帧 render 后立即读取画布，零日常显存开销。
    this.renderer = new T.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: this.isMobile ? 'default' : 'high-performance',
    });
    this.renderer.outputColorSpace = T.SRGBColorSpace;

    this.canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
      },
      false
    );
    this.canvas.addEventListener(
      'webglcontextrestored',
      () => {
        this.applyQuality(this.qualityId, false);
      },
      false
    );

    this.postfx = new IslandPostPipeline(this.renderer);

    // 单例共享真猫胖胖 3D 雕塑毛发角色
    this.actor = new RealPunpunActor();
    this.runWorld = new Runner3DWorld(this.actor);
    this.flapWorld = new Flappy3DWorld(this.actor);

    this.bestScores = {
      flap: parseInt(safeGet(STORAGE.BEST_FLAP, '0'), 10) || 0,
      run: parseInt(safeGet(STORAGE.BEST_RUN, '0'), 10) || 0,
    };

    const savedQ = safeGet(STORAGE.QUALITY, '');
    this.userPinnedQuality = Boolean(savedQ && QUALITY_TIERS[savedQ]);
    this.qualityId = this.userPinnedQuality ? savedQ : detectOptimalQuality(this.renderer);
    this.dynamicDprScale = 1.0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;

    // 默认优先展示「海滨跑酷」模式，同时兼容 ?mode=flap / ?mode=run 参数直达
    const params = new URLSearchParams(window.location.search);
    this.mode = params.get('mode') === 'flap' ? 'flap' : 'run';
    this.crashAt = 0;
    this.toastTimer = null;

    this.swipeActive = false;
    this.swipeOrigin = { x: 0, y: 0 };
    this.swipedOnce = false;

    this.applyQuality(this.qualityId, false);
    this.bindUI();
    this.bindInputs();
    this.switchMode(this.mode, false);

    // 异步分级加载真猫模型 + 实时进度条 + 6.5 秒极端弱网防死锁守护
    this._bootCharacter();

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  _bootCharacter() {
    const startBtn = document.getElementById('startBtn');
    const loadWrap = document.getElementById('loadWrap');
    const loadFill = document.getElementById('loadFill');
    const loadText = document.getElementById('loadText');

    const updateProgress = (pct, msg) => {
      const p = Math.round(Math.max(5, Math.min(100, pct * 100)));
      if (loadFill) loadFill.style.width = `${p}%`;
      if (loadText) loadText.textContent = `${msg} ${p}%`;
    };

    // 极端弱网超时防死锁保护：若 6.5 秒内二进制网格仍未下完，先挂载轻量应急胖胖解锁开始按钮，后台继续热替换真猫！
    const safetyTimer = setTimeout(() => {
      if (!this.actor.ready) {
        const emergency = this.actor._buildEmergencyFallbackCat();
        this.actor._mountCatInstance(emergency, true);
        startBtn.disabled = false;
        this.syncModeStaticText();
        this.activeWorld.attachActor();
        if (loadText) loadText.textContent = '已启用极速模式，后台继续加载高精度毛发…';
      }
    }, 6500);

    this.actor
      .load(this.qualityId, updateProgress)
      .then(() => {
        clearTimeout(safetyTimer);
        startBtn.disabled = false;
        if (loadWrap) loadWrap.hidden = true;
        this.actor.applyQualityHint(this.qualityId);
        this.syncModeStaticText();
        this.activeWorld.attachActor();
      })
      .catch((err) => {
        clearTimeout(safetyTimer);
        console.warn(err);
        if (!this.actor.ready) {
          const emergency = this.actor._buildEmergencyFallbackCat();
          this.actor._mountCatInstance(emergency, true);
        }
        startBtn.disabled = false;
        if (loadWrap) loadWrap.hidden = true;
        this.syncModeStaticText();
        this.activeWorld.attachActor();
      });
  }

  get activeWorld() {
    return this.mode === 'flap' ? this.flapWorld : this.runWorld;
  }

  applyQuality(tierId, notify = true) {
    const cfg = QUALITY_TIERS[tierId] || QUALITY_TIERS.mid;
    this.qualityId = cfg.id;
    this.dynamicDprScale = 1.0;

    this.renderer.shadowMap.enabled = Boolean(cfg.shadows);
    this.renderer.shadowMap.type = cfg.softShadow ? T.PCFSoftShadowMap : T.PCFShadowMap;

    this.postfx.configure(cfg);
    this.runWorld.applyQuality(cfg);
    this.flapWorld.applyQuality(cfg);
    this.actor.applyQualityHint(cfg.id);

    this.handleResize();
    this.syncQualityUI();

    if (notify) {
      safeSet(STORAGE.QUALITY, cfg.id);
      this.userPinnedQuality = true;
      this.showToast(`画质已切换为「${cfg.name}」· ${cfg.note}`);
    }
  }

  cycleQuality() {
    sound.playClick();
    const idx = QUALITY_ORDER.indexOf(this.qualityId);
    const next = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
    this.applyQuality(next, true);
  }

  syncQualityUI() {
    const cfg = QUALITY_TIERS[this.qualityId] || QUALITY_TIERS.mid;
    document.querySelectorAll('.js-btn-quality').forEach((btn) => {
      btn.textContent = `画质：${cfg.name}`;
    });
    document.querySelectorAll('.q-pill[data-q]').forEach((pill) => {
      pill.classList.toggle('is-active', pill.getAttribute('data-q') === this.qualityId);
    });
  }

  handleResize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const cfg = QUALITY_TIERS[this.qualityId] || QUALITY_TIERS.mid;

    // 限制总像素上限（移动端不超过 ~220 万像素，桌面不超过 ~520 万像素），彻底杜绝 3x/4x 超高分屏爆显存
    const maxPixels = this.isMobile ? 2250000 : 5200000;
    const areaCap = Math.sqrt(maxPixels / (w * h));
    const dpr = Math.max(
      0.85,
      Math.min(window.devicePixelRatio || 1, cfg.dprCap * this.dynamicDprScale, areaCap)
    );

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.postfx.setSize(Math.round(w * dpr), Math.round(h * dpr));

    const aspect = w / h;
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
    ['pauseModal', 'medalsModal', 'resultModal', 'postcardModal'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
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

    document.querySelectorAll('.js-btn-quality').forEach((btn) => {
      btn.addEventListener('click', () => this.cycleQuality());
    });

    document.querySelectorAll('.q-pill[data-q]').forEach((pill) => {
      pill.addEventListener('click', () => {
        sound.playClick();
        const q = pill.getAttribute('data-q');
        if (q) this.applyQuality(q, true);
      });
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

    const closePostcardBtn = document.getElementById('closePostcardBtn');
    if (closePostcardBtn) {
      closePostcardBtn.addEventListener('click', () => {
        sound.playClick();
        document.getElementById('postcardModal').hidden = true;
      });
    }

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
    window.addEventListener('pointermove', (e) => {
      if (this.activeWorld.state === 'ready' && e.pointerType !== 'touch') {
        const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.55) * 2;
        const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        this.activeWorld.setGaze(-nx, ny);
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      sound.init();
      if (!this.actor.ready) return;
      const w = this.activeWorld;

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
      const threshold = 18;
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

      if (!document.getElementById('postcardModal').hidden) {
        if (e.code === 'Escape') document.getElementById('postcardModal').hidden = true;
        return;
      }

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
    this.syncQualityUI();
  }

  syncHUD() {
    const w = this.activeWorld;
    const isRun = this.mode === 'run';
    const isReady = w.state === 'ready';
    const active = w.state === 'playing' || w.state === 'paused';

    document.getElementById('titleScreen').hidden = !isReady;
    const playHud = document.getElementById('playHud');
    playHud.hidden = isReady;
    playHud.classList.toggle('is-flap', !isRun);
    document.querySelector('.js-btn-pause').hidden = !active;
    document.getElementById('touchPad').hidden = !(isRun && active);

    const score = w.score;
    if (score > this.bestScores[this.mode]) {
      this.bestScores[this.mode] = score;
      safeSet(isRun ? STORAGE.BEST_RUN : STORAGE.BEST_FLAP, String(score));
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
    }, 2200);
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
    if (document.hidden) {
      this.lastTime = now;
      requestAnimationFrame((t) => this.loop(t));
      return;
    }

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.035, Math.max(0.001, rawDt));

    const w = this.activeWorld;
    const prevScore = w.score;

    // 自动帧率守护：游玩期间若移动设备帧率持续偏低，自动微调内部像素倍率保障 60fps 流畅手感
    if (w.state === 'playing' && !this.userPinnedQuality && rawDt < 0.25) {
      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 2.4) {
        const avgFps = this.fpsFrames / this.fpsAccum;
        this.fpsAccum = 0;
        this.fpsFrames = 0;
        if (avgFps < 35 && this.dynamicDprScale > 0.72) {
          this.dynamicDprScale = Math.max(0.7, this.dynamicDprScale - 0.14);
          this.handleResize();
        }
      }
    }

    w.update(dt, {
      onCrash: () => this.onCrash(),
      onScorePop: () => this.popScore(),
      onBanner: (txt) => this.showToast(txt),
    });

    if (w.score !== prevScore || w.state === 'playing') {
      this.syncHUD();
    }

    this.postfx.updateAtmosphere(w.camera, w.sunWorldPos, w.nightLevel || 0);
    this.postfx.render(w.scene, w.camera);

    requestAnimationFrame((t) => this.loop(t));
  }

  exportPostcard() {
    const w = this.activeWorld;
    // 在同一个同步调用帧内立即渲染当前画面并截取，无需开启高显存风险的 preserveDrawingBuffer！
    this.postfx.updateAtmosphere(w.camera, w.sunWorldPos, w.nightLevel || 0);
    this.postfx.render(w.scene, w.camera);

    const card = document.createElement('canvas');
    card.width = 760;
    card.height = 460;
    const g = card.getContext('2d');
    const isRun = this.mode === 'run';
    const score = w.score;
    const best = this.bestScores[this.mode];
    const earned = [...MEDALS[this.mode]].reverse().find((m) => score >= m.minScore);

    // 航空信封底框
    g.fillStyle = '#FFFDF6';
    g.fillRect(0, 0, 760, 460);
    g.strokeStyle = '#1F3346';
    g.lineWidth = 6;
    g.strokeRect(16, 16, 728, 428);

    // 左侧嵌入当前真猫 3D 场景快照（使用兼容所有新旧手机 WebView 的 roundRectPath）
    g.save();
    g.beginPath();
    roundRectPath(g, 38, 38, 294, 384, 14);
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
    g.font = '700 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    g.fillText(isRun ? '胖胖群岛明信片 · 海滨灯塔跑酷' : '胖胖群岛明信片 · 晴空海湾飞跃', 362, 74);

    g.fillStyle = '#1F3346';
    g.font = '900 72px ui-monospace, monospace';
    g.fillText(score.toLocaleString(), 360, 168);

    g.font = '700 17px "PingFang SC", "Microsoft YaHei", sans-serif';
    g.fillText(`评定邮戳：${earned ? `${earned.icon} ${earned.title}` : '🐾 海风热身小橘猫'}`, 362, 220);
    g.fillText(`历史最高：${best.toLocaleString()} 分`, 362, 256);
    g.fillText(`收集小鱼干：${w.snacksTotal} 条`, 362, 292);

    g.fillStyle = '#1F3346';
    g.beginPath();
    roundRectPath(g, 362, 348, 348, 56, 12);
    g.fill();
    g.fillStyle = '#FFB635';
    g.font = '700 14px ui-monospace, monospace';
    g.fillText(`hicojuxy.github.io/punpun-arcade/?mode=${this.mode}`, 380, 381);

    const dataUrl = card.toDataURL('image/png');
    const previewImg = document.getElementById('postcardPreviewImg');
    const modal = document.getElementById('postcardModal');
    if (previewImg && modal) {
      previewImg.src = dataUrl;
      modal.hidden = false;
    }

    try {
      const a = document.createElement('a');
      a.download = `punpun-island-${this.mode}-${score}.png`;
      a.href = dataUrl;
      a.click();
    } catch (_) {}
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.punpunIsland = new PunpunIslandArcade();
});
