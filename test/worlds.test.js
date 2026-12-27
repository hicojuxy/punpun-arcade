// 不开画面，直接把两个玩法的世界跑起来
import test from 'node:test';
import assert from 'node:assert/strict';

const ctx = new Proxy({}, { get: (_, k) => (/Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }), addEventListener() {} };

const { RealPunpunActor } = await import('../js/realcat/actor.js?v=12');
const { Runner3DWorld } = await import('../js/runner3d.js?v=14');
const { Flappy3DWorld } = await import('../js/flappy3d.js?v=12');

function make(World) {
  const actor = new RealPunpunActor();
  actor._mountCatInstance(actor._buildEmergencyFallbackCat(), true);
  const w = new World(actor);
  w.reset();
  return w;
}
const runUntilCrash = (w, cb = {}) => {
  for (let i = 0; i < 20000 && w.state === 'playing'; i++) w.update(1 / 60, cb);
};

test('跑酷：撞倒后只能接着跑一次，接着跑的头两秒撞不倒', () => {
  const w = make(Runner3DWorld);
  assert.equal(w.revive(), false);
  w.startRun();
  runUntilCrash(w);
  assert.equal(w.state, 'crashed');
  const score = w.score;
  assert.equal(w.revive(), true);
  assert.equal(w.score, score);
  for (let i = 0; i < 120; i++) w.update(1 / 60);
  assert.equal(w.state, 'playing');
  runUntilCrash(w);
  assert.equal(w.revive(), false);
  w.reset();
  assert.equal(w.revived, false);
});

test('跑酷：暂停时按键不会自己接着跑', () => {
  const w = make(Runner3DWorld);
  w.startRun();
  w.state = 'paused';
  w.moveLane(1);
  w.jump();
  w.slide();
  assert.equal(w.state, 'paused');
});

test('跑酷：双倍鱼干十秒内翻倍，过后恢复；委托仍按实际条数算', () => {
  const w = make(Runner3DWorld);
  const mesh = { position: { x: 0, y: 0, z: 0 } };
  let bank = 0;
  let quest = 0;
  const cb = { onFishGain: (n) => (bank += n), onEvent: (ev, n) => ev === 'any_fish' && (quest += n) };
  w._collectItem({ kind: 'double', mesh }, cb);
  w._collectItem({ kind: 'fish', mesh }, cb);
  w._collectItem({ kind: 'koi', mesh }, cb);
  assert.deepEqual([bank, w.snacksTotal, quest], [12, 12, 6]);
  w.doubleTimer = 0;
  w._collectItem({ kind: 'fish', mesh }, cb);
  assert.equal(bank, 13);
});

test('飞天：接着飞从开口高度出发，暂停时拍翅膀无效', () => {
  const w = make(Flappy3DWorld);
  w.flap();
  runUntilCrash(w);
  assert.equal(w.state, 'crashed');
  assert.equal(w.revive(), true);
  w.state = 'paused';
  w.flap();
  assert.equal(w.state, 'paused');
  w.state = 'playing';
  runUntilCrash(w);
  assert.equal(w.revive(), false);
});

test('黑夜护眼模式：跑酷与飞天开启后全程及重开均锁定繁星月夜，关闭后恢复晴空起点', () => {
  for (const World of [Runner3DWorld, Flappy3DWorld]) {
    const w = make(World);
    assert.equal(w.nightLevel, 0);
    w.setNightMode(true);
    assert.ok(w.nightLevel > 0.99);
    w.reset();
    assert.ok(w.nightLevel > 0.99, '黑夜模式下重开仍保持柔和月夜不闪白光');
    w.setNightMode(false);
    assert.equal(w.nightLevel, 0);
  }
});
