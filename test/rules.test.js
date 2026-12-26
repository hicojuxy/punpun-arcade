import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { COSMETICS, QUEST_POOL } from '../js/config.js?v=13';
import { DAILY_GIFTS, LOG_EVENTS, LOG_ROWS, cleanDaily, cleanLog, dailyGift, dayBefore, dayKey } from '../js/rewards.js?v=14';

test('签到：同一天只领一次，连着来递增，断了重来，跨月跨年也算连着', () => {
  let s = cleanDaily(null);
  assert.deepEqual(dailyGift(s, '2026-12-30'), { fish: DAILY_GIFTS[0], streak: 1 });
  let got = 0;
  for (const day of ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06']) {
    const g = dailyGift(s, day);
    got += g.fish;
    s = { last: day, streak: g.streak };
    assert.equal(dailyGift(s, day).fish, 0);
  }
  assert.equal(s.streak, 8);
  assert.equal(got, DAILY_GIFTS.reduce((a, b) => a + b, 0) + DAILY_GIFTS[0]);
  assert.deepEqual(dailyGift(s, '2027-01-09'), { fish: DAILY_GIFTS[0], streak: 1 });
  assert.equal(dayBefore('2028-03-01'), '2028-02-29');
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('坏存档不会让签到和日志出错', () => {
  assert.deepEqual(cleanDaily({ last: 'x', streak: 9 }), { last: '', streak: 0 });
  assert.equal(cleanDaily({ last: '2026-01-01', streak: 'no' }).streak, 1);
  const log = cleanLog({ runs: -4, fish: '12', extra: 1 });
  assert.equal(log.runs, 0);
  assert.equal(log.fish, 12);
  assert.equal('extra' in log, false);
  for (const [, , key] of LOG_ROWS) assert.equal(typeof log[key], 'number', key);
  for (const key of Object.values(LOG_EVENTS)) assert.ok(key in log, key);
});

test('委托和装扮的编号不重复，玩法里真的会发出委托要的事件', () => {
  for (const list of [COSMETICS, QUEST_POOL]) assert.equal(new Set(list.map((x) => x.id)).size, list.length);
  const src = ['runner3d', 'flappy3d'].map((f) => fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8')).join('');
  for (const q of QUEST_POOL) assert.ok(src.includes(`'${q.event}'`), q.event);
});

test('同一个脚本在各处引用的版本号一致，页面上的按钮代码里都找得到', () => {
  const files = ['index.html', ...fs.readdirSync(new URL('../js', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js') && !f.includes('vendor')).map((f) => `js/${f}`)];
  const seen = new Map();
  for (const f of files) {
    for (const [, name, v] of fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').matchAll(/(\w+\.(?:js|css))\?v=(\d+)/g)) {
      assert.equal(seen.get(name) ?? v, v, `${name} 在 ${f}`);
      seen.set(name, v);
    }
  }
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const main = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  for (const [, id] of main.matchAll(/getElementById\('([\w-]+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
});
