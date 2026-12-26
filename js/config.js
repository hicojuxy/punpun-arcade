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

// ====== 跨模式共享：海岛衣橱 9 款真猫可穿戴 3D 立体装扮 ======
export const COSMETICS = [
  {
    id: 'none',
    name: '原味本尊',
    icon: '🐱',
    cost: 0,
    desc: '不加修饰的奶油橘白真猫胖胖，蓬松白围脖与虎斑大尾巴一览无余。',
  },
  {
    id: 'straw_hat',
    name: '海风草帽',
    icon: '👒',
    cost: 25,
    desc: '金麦草编宽檐小礼帽系着海港红缎带，双耳灵动外探，夏日海岛绝配。',
  },
  {
    id: 'sailor',
    name: '水手领巾',
    icon: '⚓',
    cost: 55,
    desc: '深海蓝白条纹水手披肩领巾配黄铜小船锚徽章，精神抖擞巡航海岸线。',
  },
  {
    id: 'bell',
    name: '红绳铃铛',
    icon: '🔔',
    cost: 75,
    desc: '一圈红编绳挂着黄铜大铃铛，跑起来跟着脖子一晃一晃。',
  },
  {
    id: 'aviator',
    name: '王牌风镜',
    icon: '🥽',
    cost: 95,
    desc: '架在额头虎斑上的复古黄铜飞行护目镜，宝石蓝凸镜片折射海天云影。',
  },
  {
    id: 'santa',
    name: '圣诞帽',
    icon: '🎅',
    cost: 120,
    desc: '红绒尖帽翻着一圈白毛边，帽尖的绒球耷拉到一边。',
  },
  {
    id: 'sakura',
    name: '樱花花环',
    icon: '🌸',
    cost: 145,
    desc: '五朵粉白立体樱花与嫩绿新叶编成的春日花冠，奔跑飞跃自带治愈气息。',
  },
  {
    id: 'wizard',
    name: '星星巫师帽',
    icon: '🧙',
    cost: 180,
    desc: '深蓝宽檐高帽，钉着几颗黄星星。对着灯塔念咒，灯不会亮。',
  },
  {
    id: 'crown',
    name: '猫皇金冠',
    icon: '👑',
    cost: 210,
    desc: '镶嵌红蓝宝石与小金鱼徽记的纯金小皇冠，胖胖群岛至高荣誉象征！',
  },
];

// ====== 跨模式共享：海湾悬赏委托任务池（动态轮换 3 个活跃目标，赢取丰厚小鱼干赏金） ======
export const QUEST_POOL = [
  {
    id: 'run_bounce_2',
    mode: 'run',
    icon: '⛱️',
    title: '太阳伞跳跳猫',
    desc: '跑酷踩中海滩太阳伞飞上高空 2 次',
    event: 'run_bounce',
    target: 2,
    reward: 35,
  },
  {
    id: 'run_smash_3',
    mode: 'run',
    icon: '🌊',
    title: '破浪推土机',
    desc: '跑酷开启「破障巨冲」撞飞 3 个路障',
    event: 'run_smash',
    target: 3,
    reward: 45,
  },
  {
    id: 'flap_ring_3',
    mode: 'flap',
    icon: '💫',
    title: '追风钻圈王',
    desc: '飞天模式钻过 3 个金色海风加速环',
    event: 'flap_ring',
    target: 3,
    reward: 35,
  },
  {
    id: 'run_fish_20',
    mode: 'run',
    icon: '🐟',
    title: '海港贪吃猫',
    desc: '海滨跑酷累计收集 20 条小鱼干',
    event: 'run_fish',
    target: 20,
    reward: 30,
  },
  {
    id: 'flap_bubble_2',
    mode: 'flap',
    icon: '🫧',
    title: '泡泡乘风客',
    desc: '飞天模式乘七彩海泡泡洋流升空 2 次',
    event: 'flap_bubble',
    target: 2,
    reward: 30,
  },
  {
    id: 'run_tram_2',
    mode: 'run',
    icon: '🚋',
    title: '飞跃列车长',
    desc: '跑酷借斜坡或弹跳板登上列车顶 3 次',
    event: 'run_tram',
    target: 3,
    reward: 40,
  },
  {
    id: 'run_smash_8',
    mode: 'run',
    icon: '💥',
    title: '拆迁大队长',
    desc: '跑酷用破障巨冲撞飞 8 个路障',
    event: 'run_smash',
    target: 8,
    reward: 70,
  },
  {
    id: 'flap_ring_8',
    mode: 'flap',
    icon: '🌀',
    title: '风环收藏家',
    desc: '飞天模式钻过 8 个金色海风环',
    event: 'flap_ring',
    target: 8,
    reward: 70,
  },
  {
    id: 'run_tunnel_2',
    mode: 'run',
    icon: '⛰️',
    title: '海岬穿洞猫',
    desc: '跑酷穿越海岬礁石山洞隧道 2 座',
    event: 'run_tunnel',
    target: 2,
    reward: 40,
  },
  {
    id: 'run_koi_1',
    mode: 'run',
    icon: '🎏',
    title: '海鸥截胡手',
    desc: '跑酷起跳夺下或高空吃掉大锦鲤 1 条',
    event: 'any_koi',
    target: 1,
    reward: 45,
  },
  {
    id: 'flap_perfect_3',
    mode: 'flap',
    icon: '🎯',
    title: '航标神机长',
    desc: '飞天模式完美中心穿越航标柱 3 次',
    event: 'flap_perfect',
    target: 3,
    reward: 40,
  },
  {
    id: 'any_snacks_30',
    mode: 'any',
    icon: '🧺',
    title: '群岛储粮官',
    desc: '任意模式累计收集 30 条小鱼干',
    event: 'any_fish',
    target: 30,
    reward: 40,
  },
];
