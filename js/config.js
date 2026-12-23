// 胖胖街机厅 (Punpun Arcade) — 「飞天大胖胖」与「胖胖大跑酷 (3D 三跑道)」双模式核心配置

export const WORLD = {
  WIDTH: 420,
  HEIGHT: 640,
  // ====== 模式一：飞天大胖胖 (Flappy Mode) ======
  GROUND_H: 76,
  CEILING_PAD: 18,
  CAT_X: 118,
  CAT_VISUAL_R: 23,
  CAT_HIT_R: 17.5,

  GRAVITY: 1460,
  FLAP_VY: -455,
  MAX_FALL_VY: 580,

  PIPE_WIDTH: 68,
  PIPE_CAP_H: 24,
  BASE_SPEED: 168,
  MAX_SPEED: 232,
  PIPE_SPAWN_DIST: 236,
  GAP_START: 166,
  GAP_MIN: 128,
  PERFECT_TOLERANCE: 24,

  SHIELD_SNACKS_NEEDED: 5,
  INVINCIBLE_DUR: 1.35,
  BOOST_PIPES: 3,
};

// ====== 模式二：胖胖大跑酷 (3D 透视三跑道 Subway/Temple Runner Mode) ======
export const RUN_CFG = {
  HORIZON_Y: 196,            // 远方地平线消失点 Y
  GROUND_NEAR_Y: 562,        // 玩家脚下近景基准 Y
  ROAD_NEAR_HALF_W: 194,     // 近处三跑道总半宽
  ROAD_FAR_HALF_W: 26,       // 远处地平线三跑道总半宽
  Z_SPAWN: 1250,             // 障碍物与冻干远端生成深度 Z
  Z_PLAYER: 85,              // 胖胖所在的近景深度 Z
  Z_DESPAWN: -60,

  BASE_SPEED: 460,           // 初始奔跑前进速度 (Z units/s)
  MAX_SPEED: 860,            // 后期狂飙最高速度
  SPEED_ACCEL: 8.5,          // 每秒自然提速

  JUMP_VY: 640,              // 跳跃垂直初速度
  JUMP_GRAVITY: 1850,        // 跳跃重力
  FAST_DROP_VY: -1150,       // 空中下滑急速落地速度（《地铁跑酷》高玩核心手感！）
  SLIDE_DURATION: 0.62,      // 液化猫饼滑铲持续时间 (秒)

  MAGNET_DURATION: 7.5,      // 猫薄荷吸铁石持续时间 (秒)
  BOARD_SNACKS_NEEDED: 10,   // 集满 10 颗冻干自动激活小鱼干悬浮滑板护盾（上限 1 块）
};

export const SKY_THEMES = [
  {
    minScore: 0,
    name: '☀️ 午后晴空',
    top: '#BEE9F7',
    mid: '#E4F6F8',
    bot: '#FFF8E8',
    cloud: 'rgba(255, 253, 248, 0.92)',
    city: '#C9DFD4',
    stars: 0,
  },
  {
    minScore: 15,
    name: '🌇 橘子海黄昏',
    top: '#F09B6C',
    mid: '#FAD09C',
    bot: '#FFF2D6',
    cloud: 'rgba(255, 238, 214, 0.86)',
    city: '#C99B84',
    stars: 0.25,
  },
  {
    minScore: 35,
    name: '🌙 星夜街区',
    top: '#1C2D3D',
    mid: '#2E475C',
    bot: '#4B6978',
    cloud: 'rgba(210, 228, 242, 0.25)',
    city: '#172531',
    stars: 1,
  },
];

export const MEDALS = {
  flap: [
    { id: 'f_bronze', minScore: 8, icon: '🥉', title: '纸箱见习机长', desc: '飞天模式达 8 分：操控竹蜻蜓越过猫抓板！' },
    { id: 'f_silver', minScore: 20, icon: '🥈', title: '黄昏冻干猎手', desc: '飞天模式达 20 分：飞入橘子海黄昏捕捉空中冻干！' },
    { id: 'f_gold', minScore: 38, icon: '🥇', title: '星夜王牌飞猫', desc: '飞天模式达 38 分：征服星夜动态升降猫爬架！' },
    { id: 'f_ace', minScore: 60, icon: '👑', title: '传奇飞天胖胖', desc: '飞天模式达 60 分：解锁飞天胖胖真猫王牌金印！' },
  ],
  run: [
    { id: 'r_bronze', minScore: 150, icon: '🥉', title: '阳台追风少年', desc: '跑酷模式达 150 分：熟练掌握三跑道变道与跨栏！' },
    { id: 'r_silver', minScore: 450, icon: '🥈', title: '液化滑铲大师', desc: '跑酷模式达 450 分：猫饼滑铲丝滑钻过全部高架门！' },
    { id: 'r_gold', minScore: 900, icon: '🥇', title: '滑板闪电侠猫', desc: '跑酷模式达 900 分：脚踏鱼骨滑板高速穿梭巴士阵！' },
    { id: 'r_ace', minScore: 1500, icon: '👑', title: '街头跑酷猫皇', desc: '跑酷模式达 1500 分：解锁跑酷胖胖真猫冠军金印！' },
  ],
};
