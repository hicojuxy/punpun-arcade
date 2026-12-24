// 飞天大胖胖 — Web Audio API 全平台高响度街机治愈音效与触感引擎

class FlapSoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.realVoiceBuf = null;
    this.loadingVoice = false;
    this.unlocked = false;
    this.muted = this._readMuted();
    this.bindGlobalUnlock();
  }

  _readMuted() {
    try {
      return localStorage.getItem('punpun_flap_muted') === '1';
    } catch (_) {
      return false;
    }
  }

  bindGlobalUnlock() {
    if (typeof window === 'undefined') return;
    const events = ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'click', 'keydown'];
    const tryUnlock = () => {
      this.init();
      if (this.ctx && this.ctx.state === 'running' && this.unlocked) {
        events.forEach((ev) => window.removeEventListener(ev, tryUnlock, true));
      }
    };
    events.forEach((ev) => {
      window.addEventListener(ev, tryUnlock, { capture: true, passive: true });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.ctx && !this.muted) {
        if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
          this.ctx.resume().catch(() => {});
        }
      }
    });
  }

  init() {
    try {
      if (typeof navigator !== 'undefined' && navigator.audioSession) {
        try {
          navigator.audioSession.type = 'playback';
        } catch (_) {}
      }

      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
        compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
        compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

        this.master = this.ctx.createGain();
        this.master.gain.setValueAtTime(0.9, this.ctx.currentTime);

        this.master.connect(compressor);
        compressor.connect(this.ctx.destination);
      }

      if (!this.realVoiceBuf && !this.loadingVoice && this.ctx) {
        this.loadingVoice = true;
        fetch('./assets/call.wav')
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((ab) => (ab && this.ctx ? this.ctx.decodeAudioData(ab) : null))
          .then((buf) => {
            if (buf) this.realVoiceBuf = buf;
          })
          .catch(() => {});
      }

      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }

      if (!this.unlocked && this.ctx) {
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
        if (this.ctx.state === 'running') {
          this.unlocked = true;
        }
      }
    } catch (_) {}
  }

  withRunningCtx(fn) {
    if (this.muted) return;
    this.init();
    if (!this.ctx || !this.master) return;
    if (this.ctx.state === 'running') {
      this.unlocked = true;
      fn(this.ctx, this.master, this.ctx.currentTime);
    } else {
      this.ctx
        .resume()
        .then(() => {
          this.unlocked = true;
          if (!this.muted && this.ctx && this.master) {
            fn(this.ctx, this.master, this.ctx.currentTime);
          }
        })
        .catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem('punpun_flap_muted', this.muted ? '1' : '0');
    } catch (_) {}
    if (!this.muted) {
      this.playToggleOn();
    }
    return this.muted;
  }

  haptic(pattern = 10) {
    if (this.muted) return;
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    }
  }

  playToggleOn() {
    this.withRunningCtx((ctx, out, t) => {
      [587.33, 880].forEach((freq, i) => {
        const s = t + i * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, s);
        gain.gain.setValueAtTime(0.001, s);
        gain.gain.linearRampToValueAtTime(0.38, s + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.002, s + 0.2);
        osc.connect(gain).connect(out);
        osc.start(s);
        osc.stop(s + 0.21);
      });
    });
  }

  playClick() {
    this.withRunningCtx((ctx, out, t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(600, t);
      osc.frequency.exponentialRampToValueAtTime(920, t + 0.06);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.32, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.002, t + 0.08);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.085);
    });
  }

  // 扑腾起跳声 "噗呼~"（轻快有弹性，高频连按舒适不刺耳）
  playFlap() {
    this.withRunningCtx((ctx, out, t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(270, t);
      osc.frequency.exponentialRampToValueAtTime(540, t + 0.095);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.36, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.002, t + 0.115);

      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.12);
    });
    this.haptic(7);
  }

  // 过管得分声（普通穿过清脆双音铃铛；Perfect 正中心穿过升级为升调璀璨三音和弦！）
  playScore(isPerfect = false, streak = 1) {
    this.withRunningCtx((ctx, out, t) => {
      if (!isPerfect) {
        const notes = [987.77, 1318.51]; // B5 -> E6 经典街机清脆得分音
        notes.forEach((freq, i) => {
          const s = t + i * 0.065;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, s);
          gain.gain.setValueAtTime(0.001, s);
          gain.gain.linearRampToValueAtTime(0.42, s + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.002, s + 0.24);
          osc.connect(gain).connect(out);
          osc.start(s);
          osc.stop(s + 0.25);
        });
      } else {
        const shift = Math.min(4, streak - 1) * 45;
        const notes = [783.99 + shift, 987.77 + shift, 1318.51 + shift, 1567.98 + shift];
        notes.forEach((freq, i) => {
          const s = t + i * 0.048;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, s);
          gain.gain.setValueAtTime(0.001, s);
          gain.gain.linearRampToValueAtTime(0.44, s + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.002, s + 0.28);
          osc.connect(gain).connect(out);
          osc.start(s);
          osc.stop(s + 0.29);
        });
      }
    });
    if (isPerfect) this.haptic([10, 20, 14]);
  }

  // 吃到空中芝士冻干 / 小鱼干
  playSnack(comboPitch = 0) {
    this.withRunningCtx((ctx, out, t) => {
      const mul = 1 + Math.min(0.45, comboPitch * 0.035);
      [740 * mul, 1108.73 * mul].forEach((freq, i) => {
        const s = t + i * 0.04;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, s);
        gain.gain.setValueAtTime(0.001, s);
        gain.gain.linearRampToValueAtTime(0.36, s + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.002, s + 0.14);
        osc.connect(gain).connect(out);
        osc.start(s);
        osc.stop(s + 0.15);
      });
    });
    this.haptic(8);
  }

  // 跑酷模式：左右丝滑变道轻快风声 "嗖~"
  playLaneSwitch() {
    this.withRunningCtx((ctx, out, t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.075);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.002, t + 0.085);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.09);
    });
    this.haptic(6);
  }

  // 跑酷模式：弹簧跳跃音效 "嘭噌！"
  playJump() {
    this.withRunningCtx((ctx, out, t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(250, t);
      osc.frequency.exponentialRampToValueAtTime(660, t + 0.13);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.4, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.002, t + 0.15);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.155);
    });
    this.haptic(10);
  }

  // 跑酷模式：液化猫饼滑铲 / 空中速降音效 "咻噜~"
  playSlide() {
    this.withRunningCtx((ctx, out, t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(210, t + 0.12);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.36, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.002, t + 0.13);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.14);
    });
    this.haptic(9);
  }

  // 纸箱头盔护盾激活 / 皇家金罐头彩虹冲刺
  playPowerUp(isBoost = false) {
    this.withRunningCtx((ctx, out, t) => {
      const notes = isBoost
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const s = t + i * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, s);
        gain.gain.setValueAtTime(0.001, s);
        gain.gain.linearRampToValueAtTime(0.45, s + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.002, s + 0.3);
        osc.connect(gain).connect(out);
        osc.start(s);
        osc.stop(s + 0.31);
      });
    });
    this.haptic([15, 25, 25]);
  }

  // 纸箱头盔替胖胖挡下撞击破裂声
  playShieldSave() {
    this.withRunningCtx((ctx, out, t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(160, t + 0.16);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.44, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.002, t + 0.18);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.19);

      // 紧跟一声庆幸小喵叫
      this._scheduleMeow(ctx, out, 1.15, t + 0.08);
    });
    this.haptic([25, 30, 20]);
  }

  // 撞柱晕倒声 "咚~ 喵呜..."
  playCrash() {
    this.withRunningCtx((ctx, out, t) => {
      const hit = ctx.createOscillator();
      const hitGain = ctx.createGain();
      hit.type = 'triangle';
      hit.frequency.setValueAtTime(310, t);
      hit.frequency.exponentialRampToValueAtTime(95, t + 0.18);
      hitGain.gain.setValueAtTime(0.001, t);
      hitGain.gain.linearRampToValueAtTime(0.52, t + 0.008);
      hitGain.gain.exponentialRampToValueAtTime(0.002, t + 0.2);
      hit.connect(hitGain).connect(out);
      hit.start(t);
      hit.stop(t + 0.21);

      // 委屈下滑喵叫
      this._scheduleMeow(ctx, out, 0.85, t + 0.09);
    });
    this.haptic([45, 50, 70]);
  }

  // 播放真猫胖胖实录原声喵叫 (call.wav)，若尚未解码完成则平滑回退至合成音
  playRealMeow(volume = 0.72, playbackRate = 1.0) {
    this.withRunningCtx((ctx, out, t) => {
      if (this.realVoiceBuf) {
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        src.buffer = this.realVoiceBuf;
        src.playbackRate.setValueAtTime(playbackRate, t);
        gain.gain.setValueAtTime(volume, t);
        src.connect(gain).connect(out);
        src.start(t);
      } else {
        this._scheduleMeow(ctx, out, playbackRate, t);
      }
    });
  }

  _scheduleMeow(ctx, out, pitchScale, t) {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const f0 = 540 * pitchScale;
    osc.frequency.setValueAtTime(f0 * 1.1, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.72, t + 0.28);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1180 * pitchScale, t);
    filter.frequency.exponentialRampToValueAtTime(720 * pitchScale, t + 0.28);
    filter.Q.value = 2.6;

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.32, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.002, t + 0.29);

    osc.connect(filter).connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  // 海滩太阳伞弹跳床超级弹射音效 "啵嘤——咻！"
  playBounce() {
    this.withRunningCtx((ctx, out, t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(195, t);
      osc.frequency.exponentialRampToValueAtTime(880, t + 0.24);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.45, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.002, t + 0.28);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.29);
    });
    this.haptic([14, 18, 12]);
  }

  // 跑酷「破障巨冲」撞飞路障爽快击飞和弦音
  playSmash() {
    this.withRunningCtx((ctx, out, t) => {
      [220, 440, 659.25].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * (i === 0 ? 0.55 : 1.45), t + 0.16);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(i === 0 ? 0.34 : 0.28, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.002, t + 0.18);
        osc.connect(gain).connect(out);
        osc.start(t);
        osc.stop(t + 0.19);
      });
    });
    this.haptic([18, 16]);
  }

  // 飞天模式钻过金色海风加速风环升调竖琴音
  playWindRing(mult = 2) {
    this.withRunningCtx((ctx, out, t) => {
      const shift = Math.min(4, Math.max(1, mult - 1)) * 55;
      [659.25 + shift, 880 + shift, 1174.66 + shift, 1567.98 + shift].forEach((freq, i) => {
        const s = t + i * 0.042;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, s);
        gain.gain.setValueAtTime(0.001, s);
        gain.gain.linearRampToValueAtTime(0.38, s + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.002, s + 0.26);
        osc.connect(gain).connect(out);
        osc.start(s);
        osc.stop(s + 0.27);
      });
    });
    this.haptic([10, 18, 12]);
  }

  // 海湾悬赏委托达成 / 解锁新衣橱装扮欢快盖章音
  playQuestDone() {
    this.withRunningCtx((ctx, out, t) => {
      [587.33, 739.99, 880, 1174.66].forEach((freq, i) => {
        const s = t + i * 0.062;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, s);
        gain.gain.setValueAtTime(0.001, s);
        gain.gain.linearRampToValueAtTime(0.42, s + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.002, s + 0.32);
        osc.connect(gain).connect(out);
        osc.start(s);
        osc.stop(s + 0.33);
      });
    });
    this.haptic([16, 22, 26]);
  }
}

export const sound = new FlapSoundEngine();
