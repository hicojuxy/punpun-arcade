// 胖胖海滨跑酷 & 晴空飞跃 — 真猫胖胖多档加载调度、电影级后处理画质系统、移动端零崩溃守护与明信片导出总控

import * as T from './vendor/three.module.min.js';
import { COSMETICS, MEDALS, QUEST_POOL } from './config.js?v=13';
import {
  DAILY_GIFTS,
  LOG_EVENTS,
  LOG_ROWS,
  REVIVE_COST,
  cleanDaily,
  cleanLog,
  dailyGift,
  dayKey,
} from './rewards.js?v=14';
import { sound } from './audio.js?v=11';
import {
  IslandPostPipeline,
  QUALITY_ORDER,
  QUALITY_TIERS,
  detectOptimalQuality,
  isMobileDevice,
} from './postfx.js?v=11';
import { RealPunpunActor } from './realcat/actor.js?v=12';
import { Runner3DWorld } from './runner3d.js?v=15';
import { Flappy3DWorld } from './flappy3d.js?v=13';

const STORAGE = {
  BEST_FLAP: 'punpun_arcade_best_flap_v1',
  BEST_RUN: 'punpun_arcade_best_run_v1',
  QUALITY: 'punpun_arcade_quality_v1',
  FPS_TARGET: 'punpun_arcade_fps_target_v1',
  NIGHT_MODE: 'punpun_arcade_night_mode_v1',
  FISH_BANK: 'punpun_arcade_fish_bank_v1',
  COSMETICS_UNLOCKED: 'punpun_arcade_cosmetics_v1',
  COSMETIC_EQUIPPED: 'punpun_arcade_equipped_v1',
  QUESTS_STATE: 'punpun_arcade_quests_v1',
  DAILY: 'punpun_arcade_daily_v1',
  LOG: 'punpun_arcade_log_v1',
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

function loadJson(key) {
  try {
    return JSON.parse(safeGet(key, 'null'));
  } catch (_) {
    return null;
  }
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

    // 海岛小鱼干金库（每位登岛玩家自动获赠一次 30 条欢迎小鱼干礼盒，开局即可在衣橱解锁 3D 海风草帽！）
    this.fishBank = Math.max(0, parseInt(safeGet(STORAGE.FISH_BANK, '0'), 10) || 0);
    if (!safeGet('punpun_arcade_welcome_gift_v1', '')) {
      this.fishBank += 30;
      safeSet(STORAGE.FISH_BANK, String(this.fishBank));
      safeSet('punpun_arcade_welcome_gift_v1', '1');
    }
    this.unlockedCosmetics = this._loadUnlockedCosmetics();
    this.equippedCosmetic = safeGet(STORAGE.COSMETIC_EQUIPPED, 'none') || 'none';
    if (!this.unlockedCosmetics.has(this.equippedCosmetic)) {
      this.equippedCosmetic = 'none';
    }
    this.actor.setCosmetic(this.equippedCosmetic);
    this.activeQuests = this._loadActiveQuests();
    this.daily = cleanDaily(loadJson(STORAGE.DAILY));
    this.log = cleanLog(loadJson(STORAGE.LOG));
    this.lastTapAt = 0;

    const savedQ = safeGet(STORAGE.QUALITY, '');
    this.userPinnedQuality = Boolean(savedQ && QUALITY_TIERS[savedQ]);
    this.qualityId = this.userPinnedQuality ? savedQ : detectOptimalQuality(this.renderer);
    // 默认开启 120 帧极速高刷模式（支持切换 120 / 60）
    this.targetFps = parseInt(safeGet(STORAGE.FPS_TARGET, '120'), 10) === 60 ? 60 : 120;
    const savedNight = safeGet(STORAGE.NIGHT_MODE, '');
    this.nightMode =
      savedNight === '1'
        ? true
        : savedNight === '0'
          ? false
          : Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    this.liveFps = this.targetFps;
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
    this.setNightMode(this.nightMode, false);
    this.bindUI();
    this.bindInputs();
    this.switchMode(this.mode, false);

    // 异步分级加载真猫模型 + 实时进度条 + 6.5 秒极端弱网防死锁守护
    this._bootCharacter();

    this.lastTime = performance.now();
    this.lastPacedTime = this.lastTime;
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

    // 极端弱网超时防死锁保护：放宽至 15 秒给流式下载一体化 coat.bin 充足时间，超时后先解锁按钮且后台继续热替换真猫！
    const safetyTimer = setTimeout(() => {
      if (!this.actor.ready) {
        const emergency = this.actor._buildEmergencyFallbackCat();
        this.actor._mountCatInstance(emergency, true);
        startBtn.disabled = false;
        this.syncModeStaticText();
        this.activeWorld.attachActor();
        if (loadText) loadText.textContent = '已启用极速模式，后台继续加载一体化高清毛发…';
      }
    }, 15000);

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
    document.querySelectorAll('.js-btn-fps').forEach((btn) => {
      btn.textContent = `${this.targetFps === 120 ? '⚡' : '🔋'} ${this.targetFps}帧`;
      btn.classList.toggle('is-high-fps', this.targetFps === 120);
    });
    document.querySelectorAll('.fps-pill[data-fps]').forEach((pill) => {
      pill.classList.toggle('is-active', Number(pill.getAttribute('data-fps')) === this.targetFps);
    });
    this.syncThemeUI();
  }

  setNightMode(on, notify = true) {
    this.nightMode = Boolean(on);
    document.documentElement.dataset.theme = this.nightMode ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', this.nightMode ? '#0c1842' : '#2f95d8');
    this.runWorld.setNightMode(this.nightMode);
    this.flapWorld.setNightMode(this.nightMode);
    this.syncThemeUI();
    if (notify) {
      safeSet(STORAGE.NIGHT_MODE, this.nightMode ? '1' : '0');
      this.showToast(
        this.nightMode
          ? '🌙 已开启护眼黑夜模式 · 星夜灯塔常亮不伤眼'
          : '☀️ 已恢复晴空昼夜自然轮转'
      );
    }
  }

  syncThemeUI() {
    document.querySelectorAll('.js-btn-theme').forEach((btn) => {
      btn.textContent = this.nightMode ? '☀️ 日间' : '🌙 夜间';
      btn.classList.toggle('is-night-on', this.nightMode);
      btn.setAttribute('aria-pressed', String(this.nightMode));
    });
    document.querySelectorAll('.theme-pill[data-theme-mode]').forEach((pill) => {
      const wantNight = pill.getAttribute('data-theme-mode') === 'night';
      pill.classList.toggle('is-active', wantNight === this.nightMode);
    });
  }

  setTargetFps(fps, notify = true) {
    this.targetFps = fps === 60 ? 60 : 120;
    safeSet(STORAGE.FPS_TARGET, String(this.targetFps));
    this.dynamicDprScale = 1.0;
    this.handleResize();
    this.syncQualityUI();
    if (notify) {
      this.showToast(
        this.targetFps === 120
          ? '⚡ 已开启 120帧 极速高刷模式（高刷屏满血丝滑）'
          : '🔋 已切换为 60帧 均衡省电模式'
      );
    }
  }

  handleResize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const cfg = QUALITY_TIERS[this.qualityId] || QUALITY_TIERS.mid;

    // 120帧 高刷模式下适度收紧超高分屏冗余过采样像素预算，确保 GPU 填充率充裕跑满 120fps！
    const baseMaxPx = this.isMobile ? 2250000 : 5200000;
    const maxPixels = this.targetFps === 120 ? Math.round(baseMaxPx * 0.82) : baseMaxPx;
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
    this.log[this.mode === 'flap' ? 'flights' : 'runs']++;
    this._saveLog();
    if (this.mode === 'flap') {
      this.flapWorld.flap();
    } else {
      this.runWorld.startRun();
    }
    this.syncHUD();
  }

  _saveLog() {
    safeSet(STORAGE.LOG, JSON.stringify(this.log));
  }

  // 签到：按本地日期算，每天一次，连着来越领越多
  claimDaily() {
    const today = dayKey();
    const gift = dailyGift(this.daily, today);
    if (!gift.fish) {
      this.showToast('今天领过啦，明天再来');
      return;
    }
    this.daily = { last: today, streak: gift.streak };
    safeSet(STORAGE.DAILY, JSON.stringify(this.daily));
    this.addFishToBank(gift.fish);
    sound.playQuestDone();
    this.actor.triggerMeow(0.8);
    this.showToast(`🎁 连续第 ${gift.streak} 天 · 小鱼干 +${gift.fish}`);
    this.syncDailyBtn();
    this.syncHUD();
  }

  syncDailyBtn() {
    const btn = document.getElementById('dailyBtn');
    const gift = dailyGift(this.daily, dayKey());
    btn.classList.toggle('is-ready', gift.fish > 0);
    btn.textContent = gift.fish > 0 ? `🎁 签到 +${gift.fish} 鱼干` : `已连续签到 ${gift.streak} 天`;
    btn.title = `连着来 7 天依次领 ${DAILY_GIFTS.join('、')} 条`;
  }

  // 撞倒以后花鱼干接着来，每趟只有一次
  revive() {
    const w = this.activeWorld;
    if (w.state !== 'crashed' || w.revived || this.fishBank < REVIVE_COST) return;
    if (!w.revive()) return;
    this.fishBank -= REVIVE_COST;
    safeSet(STORAGE.FISH_BANK, String(this.fishBank));
    this.log.revives++;
    this._saveLog();
    this.closeModals();
    this.showToast('爬起来了！两秒内撞不倒');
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
      this.lastTime = performance.now();
      document.getElementById('pauseModal').hidden = true;
    }
    this.syncHUD();
  }

  closeModals() {
    ['pauseModal', 'medalsModal', 'resultModal', 'postcardModal', 'wardrobeModal'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    });
  }

  _loadUnlockedCosmetics() {
    try {
      const arr = JSON.parse(safeGet(STORAGE.COSMETICS_UNLOCKED, '["none"]'));
      if (Array.isArray(arr)) return new Set(['none', ...arr]);
    } catch (_) {}
    return new Set(['none']);
  }

  _saveCosmetics() {
    safeSet(STORAGE.COSMETICS_UNLOCKED, JSON.stringify([...this.unlockedCosmetics]));
    safeSet(STORAGE.COSMETIC_EQUIPPED, this.equippedCosmetic);
  }

  addFishToBank(amount) {
    if (!amount || amount <= 0) return;
    this.fishBank += amount;
    safeSet(STORAGE.FISH_BANK, String(this.fishBank));
  }

  _loadActiveQuests() {
    try {
      const saved = JSON.parse(safeGet(STORAGE.QUESTS_STATE, 'null'));
      if (Array.isArray(saved) && saved.length === 3 && saved.every((q) => QUEST_POOL.some((p) => p.id === q.id))) {
        return saved;
      }
    } catch (_) {}
    // 默认初始化 3 项兼顾跑酷与飞天的核心新玩法委托
    const initial = ['run_bounce_2', 'run_smash_3', 'flap_ring_3'].map((id) => ({ id, progress: 0 }));
    safeSet(STORAGE.QUESTS_STATE, JSON.stringify(initial));
    return initial;
  }

  _saveQuests() {
    safeSet(STORAGE.QUESTS_STATE, JSON.stringify(this.activeQuests));
  }

  recordQuestEvent(eventName, amount = 1) {
    const row = LOG_EVENTS[eventName];
    if (row) this.log[row] += amount;
    let changed = false;
    for (let i = 0; i < this.activeQuests.length; i++) {
      const slot = this.activeQuests[i];
      const def = QUEST_POOL.find((q) => q.id === slot.id);
      if (!def || def.event !== eventName) continue;
      slot.progress = Math.min(def.target, (slot.progress || 0) + amount);
      changed = true;

      if (slot.progress >= def.target) {
        this.addFishToBank(def.reward);
        sound.playQuestDone();
        this.showToast(`🎉 委托达成「${def.title}」· 赏金 +${def.reward} 鱼干！`);
        // 自动轮换下一个未激活的悬赏委托
        const activeIds = new Set(this.activeQuests.map((q) => q.id));
        const candidates = QUEST_POOL.filter((q) => !activeIds.has(q.id));
        const nextDef =
          candidates.find((q) => q.mode === this.mode) ||
          candidates[Math.floor(Math.random() * Math.max(1, candidates.length))] ||
          def;
        this.activeQuests[i] = { id: nextDef.id, progress: 0 };
      }
    }
    if (changed) {
      this._saveQuests();
      this.renderPosterQuests();
    }
  }

  renderPosterQuests() {
    const box = document.getElementById('posterQuestBar');
    if (!box) return;
    // 优先展示与当前模式相关的 2 条委托，保持开屏海报清爽不拥挤
    const sorted = [...this.activeQuests]
      .map((s) => ({ slot: s, def: QUEST_POOL.find((q) => q.id === s.id) }))
      .filter((x) => x.def)
      .sort((a, b) => (a.def.mode === this.mode ? -1 : 1) - (b.def.mode === this.mode ? -1 : 1))
      .slice(0, 2);

    box.innerHTML = `
      <div class="pq-head">
        <span>📜 海湾悬赏委托（赢鱼干兑 3D 装扮）</span>
        <span>查看全部 →</span>
      </div>
      ${sorted
        .map(
          ({ slot, def }) => `
        <div class="pq-row">
          <span>${def.icon} ${def.desc}</span>
          <span class="pq-prog">${slot.progress}/${def.target} (+${def.reward}🐟)</span>
        </div>
      `
        )
        .join('')}
    `;
  }

  openWardrobeModal() {
    this.renderWardrobeModal();
    document.getElementById('wardrobeModal').hidden = false;
  }

  renderWardrobeModal() {
    document.querySelectorAll('.js-fish-bank').forEach((el) => (el.textContent = this.fishBank.toLocaleString()));

    const grid = document.getElementById('cosmeticGrid');
    if (grid) {
      grid.innerHTML = COSMETICS.map((c) => {
        const unlocked = this.unlockedCosmetics.has(c.id);
        const equipped = this.equippedCosmetic === c.id;
        const canAfford = this.fishBank >= c.cost;
        let btnText = equipped ? '✓ 穿戴中' : '换上装扮';
        let btnCls = equipped ? 'cos-act-btn active' : 'cos-act-btn';
        if (!unlocked) {
          btnText = canAfford ? `🐟 ${c.cost} 解锁穿戴` : `🔒 需 ${c.cost} 鱼干`;
          btnCls = canAfford ? 'cos-act-btn buy' : 'cos-act-btn';
        }
        return `
          <div class="cos-card${equipped ? ' is-equipped' : ''}${unlocked ? ' is-unlocked' : ''}">
            <div>
              <div class="cos-top">
                <span class="cos-ico">${c.icon}</span>
                <span class="cos-name">${c.name}</span>
              </div>
              <p class="cos-desc" style="margin-top:4px">${c.desc}</p>
            </div>
            <button type="button" class="${btnCls}" data-cos-id="${c.id}" ${!unlocked && !canAfford ? 'disabled' : ''}>
              ${btnText}
            </button>
          </div>
        `;
      }).join('');

      grid.querySelectorAll('[data-cos-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.getAttribute('data-cos-id');
          const item = COSMETICS.find((x) => x.id === cid);
          if (!item) return;
          if (!this.unlockedCosmetics.has(cid)) {
            if (this.fishBank < item.cost) return;
            this.fishBank -= item.cost;
            safeSet(STORAGE.FISH_BANK, String(this.fishBank));
            this.unlockedCosmetics.add(cid);
            sound.playQuestDone();
            this.showToast(`✨ 已解锁新装扮「${item.icon} ${item.name}」！`);
          } else {
            sound.playClick();
          }
          this.equippedCosmetic = cid;
          this._saveCosmetics();
          this.actor.setCosmetic(cid);
          this.actor.triggerMeow(0.85);
          sound.playRealMeow(0.7, 1.05);
          this.renderWardrobeModal();
          this.syncHUD();
        });
      });
    }

    const qList = document.getElementById('questModalList');
    if (qList) {
      qList.innerHTML = this.activeQuests
        .map((slot) => {
          const def = QUEST_POOL.find((q) => q.id === slot.id);
          if (!def) return '';
          const pct = Math.min(100, Math.round((slot.progress / def.target) * 100));
          return `
            <div class="qm-item">
              <div class="qm-left">
                <div class="qm-title">
                  <span>${def.icon}</span>
                  <strong>${def.title}</strong>
                  <span style="font-size:12px;opacity:.75">· ${def.desc} (${slot.progress}/${def.target})</span>
                </div>
                <div class="qm-bar"><i style="width:${pct}%"></i></div>
              </div>
              <span class="qm-reward">+${def.reward} 🐟</span>
            </div>
          `;
        })
        .join('');
    }
  }

  bindUI() {
    window.addEventListener('resize', () => this.handleResize());

    // 接电话、切应用回来时先停在暂停页，不会一回来就撞上
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return this.syncDailyBtn();
      this._saveLog();
      if (this.activeWorld.state === 'playing') this.togglePause();
    });

    document.getElementById('dailyBtn').addEventListener('click', () => {
      sound.init();
      this.claimDaily();
    });
    document.getElementById('reviveBtn').addEventListener('click', () => this.revive());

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

    document.querySelectorAll('.js-btn-fps').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        this.setTargetFps(this.targetFps === 120 ? 60 : 120, true);
      });
    });

    document.querySelectorAll('.js-btn-theme').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        this.setNightMode(!this.nightMode, true);
      });
    });

    document.querySelectorAll('.theme-pill[data-theme-mode]').forEach((pill) => {
      pill.addEventListener('click', () => {
        sound.playClick();
        this.setNightMode(pill.getAttribute('data-theme-mode') === 'night', true);
      });
    });

    document.querySelectorAll('.fps-pill[data-fps]').forEach((pill) => {
      pill.addEventListener('click', () => {
        sound.playClick();
        this.setTargetFps(Number(pill.getAttribute('data-fps')) || 120, true);
      });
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

    document.querySelectorAll('.js-btn-wardrobe').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        if (this.activeWorld.state === 'playing') {
          this.activeWorld.state = 'paused';
        }
        this.openWardrobeModal();
        this.syncHUD();
      });
    });

    document.getElementById('closeWardrobeBtn').addEventListener('click', () => {
      sound.playClick();
      document.getElementById('wardrobeModal').hidden = true;
      if (this.activeWorld.state === 'paused') {
        document.getElementById('pauseModal').hidden = false;
      }
    });

    const feverDashBtn = document.getElementById('feverDashBtn');
    if (feverDashBtn) {
      feverDashBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (this.mode === 'run') {
          this.runWorld.activateFeverDash({ onBanner: (txt) => this.showToast(txt) });
          this.syncHUD();
        }
      });
    }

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

      this.swipePointerId = e.pointerId;
      this.swipeActive = true;
      this.swipedOnce = false;
      this.swipeOrigin = { x: e.clientX, y: e.clientY };

      if (this.mode === 'flap') {
        this.flapWorld.flap();
        this.syncHUD();
        return;
      }

      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.canvas.addEventListener('pointermove', (e) => {
      // 单次按下到抬起（一次滑动手势）严格锁死最多只触发 1 次动作，左右滑动永远只移动 1 格！
      if (!this.swipeActive || this.swipedOnce) return;
      if (this.swipePointerId !== undefined && e.pointerId !== this.swipePointerId) return;

      const dx = e.clientX - this.swipeOrigin.x;
      const dy = e.clientY - this.swipeOrigin.y;
      if (this.mode === 'flap') {
        if (dy > 28 && Math.abs(dy) > Math.abs(dx)) {
          this.flapWorld.dive();
          this.swipedOnce = true;
          this.syncHUD();
        }
        return;
      }

      const threshold = 24;
      if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        this.runWorld.moveLane(dx > 0 ? 1 : -1);
      } else if (dy < 0) {
        this.runWorld.jump();
      } else {
        this.runWorld.slide();
      }

      this.swipedOnce = true;
      this.lastTapAt = 0;
      this.syncHUD();
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (this.swipePointerId !== undefined && e.pointerId !== this.swipePointerId) return;
      const moveDist = Math.hypot(e.clientX - this.swipeOrigin.x, e.clientY - this.swipeOrigin.y);

      if (this.mode === 'run' && this.swipeActive && !this.swipedOnce && moveDist < 14 && this.runWorld.state === 'playing') {
        const nowMs = performance.now();
        if (nowMs - this.lastTapAt < 260 && this.runWorld.hasHoverboard) {
          this.runWorld.activateFeverDash({ onBanner: (txt) => this.showToast(txt) });
          this.lastTapAt = 0;
        } else {
          this.lastTapAt = nowMs;
          const relX = e.clientX / Math.max(1, window.innerWidth);
          if (relX < 0.32) this.runWorld.moveLane(-1);
          else if (relX > 0.68) this.runWorld.moveLane(1);
          else this.runWorld.jump();
        }
        this.syncHUD();
      }
      this.swipeActive = false;
      this.swipePointerId = undefined;
    });

    this.canvas.addEventListener('pointercancel', () => {
      this.swipeActive = false;
      this.swipePointerId = undefined;
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat || !this.actor.ready) return;
      // 焦点在“返回主页”上时，回车归链接
      if (e.code === 'Enter' && e.target.closest?.('a')) return;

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
        if (e.code === 'Escape') document.getElementById('closeMedalsBtn').click();
        return;
      }

      if (!document.getElementById('wardrobeModal').hidden) {
        if (e.code === 'Escape') document.getElementById('closeWardrobeBtn').click();
        return;
      }

      if (e.code === 'KeyN' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        sound.playClick();
        this.setNightMode(!this.nightMode, true);
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.activeWorld.state === 'playing' || this.activeWorld.state === 'paused') {
          this.togglePause();
        }
        return;
      }

      // 暂停时方向键不能让胖胖偷跑，得先按“继续出发”
      if (this.activeWorld.state === 'paused') return;

      if (this.mode === 'flap') {
        if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
          e.preventDefault();
          if (this.flapWorld.state === 'ready') this.startPlay();
          else this.flapWorld.flap();
          this.syncHUD();
        } else if (['ArrowDown', 'KeyS'].includes(e.code)) {
          e.preventDefault();
          this.flapWorld.dive();
          this.syncHUD();
        }
      } else {
        if (this.runWorld.state === 'ready' && ['Space', 'Enter', 'ArrowUp', 'KeyW'].includes(e.code)) {
          e.preventDefault();
          this.startPlay();
          return;
        }
        if (this.runWorld.state !== 'playing') return;
        if (['KeyE', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
          e.preventDefault();
          this.runWorld.activateFeverDash({ onBanner: (txt) => this.showToast(txt) });
          this.syncHUD();
        } else if (['ArrowLeft', 'KeyA'].includes(e.code)) {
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
      ? '正统地铁跑酷体验！柔和起步缓慢提速，顺斜坡冲上迎面列车长龙在多辆飞驰车顶连续奔跑连跳，穿越海岬山洞，按 E 破障巨冲！'
      : '120帧晴空滑翔飞越灯塔群岛！钻过金色海风环叠升 x4 暴击倍率，乘七彩海泡泡暖洋流升空，解锁 9 款真猫 3D 装扮。';

    const startBtn = document.getElementById('startBtn');
    if (this.actor.ready) {
      startBtn.textContent = isRun ? '出发跑酷' : '起飞巡航';
    }

    document.querySelector('.js-keys-tip').innerHTML = isRun
      ? '电脑：<kbd>A</kbd><kbd>D</kbd> 变道，<kbd>空格</kbd>/<kbd>W</kbd> 跳，<kbd>S</kbd>/<kbd>↓</kbd> 伏地，<kbd>E</kbd> 巨冲，<kbd>N</kbd> 黑夜模式 · 手机：滑动操控'
      : '电脑：<kbd>空格</kbd>/<kbd>W</kbd>/<kbd>↑</kbd> 升空，<kbd>S</kbd>/<kbd>↓</kbd> 速降钻风环，<kbd>N</kbd> 黑夜模式 · 手机：点击升空、下滑速降';

    document.getElementById('shieldTitle').textContent = isRun ? '冲浪板 / 巨冲' : '月光环护盾';
    this.syncSoundLabel();
    this.syncQualityUI();
    this.renderPosterQuests();
    this.syncDailyBtn();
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
    document.querySelectorAll('.js-fish-bank').forEach((el) => (el.textContent = this.fishBank.toLocaleString()));

    const fill = document.getElementById('shieldFill');
    const feverBtn = document.getElementById('feverDashBtn');
    const multBadge = document.getElementById('multBadge');

    if (isRun && this.runWorld.feverTimer > 0) {
      const fpct = Math.round((this.runWorld.feverTimer / this.runWorld.feverDuration) * 100);
      fill.style.width = `${fpct}%`;
      fill.classList.remove('ready');
      fill.classList.add('fever');
      document.getElementById('shieldCount').textContent = `巨冲 ${this.runWorld.feverTimer.toFixed(1)}s`;
      if (feverBtn) feverBtn.hidden = true;
    } else {
      fill.classList.remove('fever');
      const hasShield = isRun ? w.hasHoverboard : w.hasShield;
      const cur = isRun ? w.boardCharge : w.shieldCharge;
      const max = isRun ? w.boardChargeTarget : w.shieldChargeTarget;
      const pct = hasShield ? 100 : Math.min(100, Math.round((cur / max) * 100));

      fill.style.width = `${pct}%`;
      fill.classList.toggle('ready', hasShield);
      document.getElementById('shieldCount').textContent = hasShield ? '已就绪' : `${cur} / ${max}`;
      if (feverBtn) feverBtn.hidden = !(isRun && active && hasShield);
    }

    if (multBadge) {
      const showMult = !isRun && active && this.flapWorld.ringMultiplier > 1;
      multBadge.hidden = !showMult;
      if (showMult) {
        multBadge.textContent = `💫 海风风环倍率 x${this.flapWorld.ringMultiplier}`;
      }
    }

    const speedNote = document.getElementById('speedReadout');
    if (isRun) {
      const mult = (this.runWorld.speed / 10.5).toFixed(2);
      const magTxt = this.runWorld.magnetTimer > 0 ? ` · 磁力${this.runWorld.magnetTimer.toFixed(0)}s` : '';
      const dblTxt = this.runWorld.doubleTimer > 0 ? ` · 双倍${this.runWorld.doubleTimer.toFixed(0)}s` : '';
      speedNote.textContent = `配速 ${mult}x${magTxt}${dblTxt} · 本局 ${w.snacksTotal || 0}🐟`;
    } else {
      const mult = Math.min(1.62, (3.9 + w.score * 0.03) / 3.9).toFixed(2);
      const magTxt = this.flapWorld.magnetTimer > 0 ? ` · 海星磁力${this.flapWorld.magnetTimer.toFixed(0)}s` : '';
      speedNote.textContent = `风速 ${mult}x${magTxt} · 本局 ${w.snacksTotal || 0}🐟`;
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
    const top = this.mode === 'run' ? 'runScore' : 'flapScore';
    this.log[top] = Math.max(this.log[top], score);
    this._saveLog();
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

      const reviveBtn = document.getElementById('reviveBtn');
      reviveBtn.hidden = w.revived;
      reviveBtn.disabled = this.fishBank < REVIVE_COST;
      reviveBtn.textContent = reviveBtn.disabled
        ? `接着${isRun ? '跑' : '飞'}要 ${REVIVE_COST} 鱼干（现有 ${this.fishBank}）`
        : `花 ${REVIVE_COST} 鱼干接着${isRun ? '跑' : '飞'}（现有 ${this.fishBank}）`;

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

    document.getElementById('logGrid').innerHTML = LOG_ROWS.map(
      ([icon, name, key, unit]) => `<div class="log-cell"><span>${icon} ${name}</span><b>${this.log[key].toLocaleString()} <small>${unit}</small></b></div>`
    ).join('');

    fill('runMedalGrid', 'run');
    fill('flapMedalGrid', 'flap');
    document.getElementById('medalsModal').hidden = false;
  }

  loop(now) {
    requestAnimationFrame((t) => this.loop(t));

    if (document.hidden) {
      this.lastTime = now;
      this.lastPacedTime = now;
      return;
    }

    // 120帧 极速高刷直通 (兼容 120Hz ProMotion / 高刷显示器) & 60帧 精确相位节流
    const minInterval = this.targetFps === 60 ? 1000 / 61.5 : 1000 / 124;
    const sincePaced = now - this.lastPacedTime;
    if (sincePaced < minInterval) return;
    this.lastPacedTime = now - (sincePaced % minInterval);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.035, Math.max(0.001, rawDt));

    const w = this.activeWorld;
    const prevScore = w.score;

    // 实时帧率监测与 120fps / 60fps 自适应分辨率守护
    if (rawDt > 0 && rawDt < 0.25) {
      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 1.2) {
        this.liveFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
        const lowThreshold = this.targetFps === 120 ? 82 : 42;
        if (w.state === 'playing' && !this.userPinnedQuality && this.liveFps < lowThreshold && this.dynamicDprScale > 0.72) {
          this.dynamicDprScale = Math.max(0.7, this.dynamicDprScale - 0.12);
          this.handleResize();
        }
      }
    }

    w.update(dt, {
      onCrash: () => this.onCrash(),
      onScorePop: () => this.popScore(),
      onBanner: (txt) => this.showToast(txt),
      onFishGain: (n) => this.addFishToBank(n),
      onEvent: (ev, n) => this.recordQuestEvent(ev, n),
    });

    if (w.score !== prevScore || w.state === 'playing') {
      this.syncHUD();
    }

    this.postfx.updateAtmosphere(w.camera, w.sunWorldPos, w.nightLevel || 0);
    this.postfx.render(w.scene, w.camera);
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

    const cosItem = COSMETICS.find((c) => c.id === this.equippedCosmetic) || COSMETICS[0];
    g.font = '700 17px "PingFang SC", "Microsoft YaHei", sans-serif';
    g.fillText(`评定邮戳：${earned ? `${earned.icon} ${earned.title}` : '🐾 海风热身小橘猫'}`, 362, 214);
    g.fillText(`历史最高：${best.toLocaleString()} 分`, 362, 248);
    g.fillText(`本局鱼干：${w.snacksTotal} 条（金库 ${this.fishBank} 条）`, 362, 282);
    g.fillText(`出战穿搭：${cosItem.icon} ${cosItem.name}`, 362, 316);

    g.fillStyle = '#1F3346';
    g.beginPath();
    roundRectPath(g, 362, 348, 348, 56, 12);
    g.fill();
    g.fillStyle = '#FFB635';
    g.font = '700 15px ui-monospace, monospace';
    g.fillText(`arcade.punpunmaau.com/?mode=${this.mode}`, 388, 381);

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
