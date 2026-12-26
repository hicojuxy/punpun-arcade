// 每日签到、接着跑、航海日志。只有规则，不碰画面，方便在 Node 里直接测试

// 连着来七天一轮，断了从第一天重新数
export const DAILY_GIFTS = [10, 15, 20, 25, 30, 40, 60];
export const REVIVE_COST = 60;

export function dayKey(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function dayBefore(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
}

export function cleanDaily(raw) {
  const ok = raw && typeof raw === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(raw.last);
  return ok ? { last: raw.last, streak: Math.max(1, Math.floor(Number(raw.streak) || 1)) } : { last: '', streak: 0 };
}

// 今天能领多少、是连着的第几天；领过了 fish 就是 0
export function dailyGift(state, today) {
  if (state.last === today) return { fish: 0, streak: state.streak };
  const streak = state.last && state.last === dayBefore(today) ? state.streak + 1 : 1;
  return { fish: DAILY_GIFTS[(streak - 1) % DAILY_GIFTS.length], streak };
}

const ZERO = { runs: 0, flights: 0, runScore: 0, flapScore: 0, fish: 0, trams: 0, tunnels: 0, smashes: 0, rings: 0, perfects: 0, revives: 0 };

export function cleanLog(raw) {
  const log = { ...ZERO };
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(ZERO)) log[k] = Math.max(0, Math.floor(Number(raw[k]) || 0));
  }
  return log;
}

// 玩法事件记到日志的哪一栏
export const LOG_EVENTS = {
  any_fish: 'fish',
  run_tram: 'trams',
  run_tunnel: 'tunnels',
  run_smash: 'smashes',
  flap_ring: 'rings',
  flap_perfect: 'perfects',
};

export const LOG_ROWS = [
  ['🏃', '出发跑酷', 'runs', '趟'],
  ['🚁', '起飞巡航', 'flights', '趟'],
  ['🐟', '吃到小鱼干', 'fish', '条'],
  ['🚋', '踏过车顶', 'trams', '节'],
  ['⛰️', '穿过山洞', 'tunnels', '座'],
  ['💥', '撞飞路障', 'smashes', '个'],
  ['💫', '钻过风环', 'rings', '个'],
  ['🎯', '正中穿越', 'perfects', '次'],
];
