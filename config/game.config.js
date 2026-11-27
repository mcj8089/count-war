/**
 * COUNT WAR · 全局数值配置
 * ------------------------------------------------------------------
 * 只放「可调参数」，不放逻辑。透视投影、手感、队形、战斗损耗、经济全部集中在此。
 * 对齐原作功能位（见《Count_War美术资产分析文档》1.1）：
 *   透视跑道前进 / 左右转向 / 数字门增减兵力 / 机关减员 / 兵力差对撞 / 关卡进度。
 * 渲染方案 A：Canvas 2D + 预渲染 2.5D 精灵（不引入 three.module.js）。
 */

export const GAME_CONFIG = {
  /* ============ 游戏身份 ============ */
  meta: {
    id: "count-war",
    title: "Count War",
    titleZh: "数数军团",
    version: "1.0.0",
    brand: "PIPYGAMES.COM",
    brandUrl: "https://pipygames.com",
    tagline: "Outnumber them before they outnumber you.",
    taglineZh: "在被淹没之前，把数字做大。",
    shareGameName: "Count War",
    orientation: "landscape"          // 固定横屏，禁止 9:16
  },

  /* ============ 透视投影（设计基准 1920×1080） ============ */
  view: {
    designWidth: 1920,
    designHeight: 1080,
    horizonY: 0.415,                  // 地平线（实测 bg_bridge 桥面消失点 y≈0.42）
    baseY: 1.09,                      // 近平面（d=0）时的路面 y，略低于屏幕底
    nearK: 6.0,                       // scale = nearK / (d + nearK)，越大远景收缩越缓
    playerDepth: 6.5,                 // 玩家军团所在深度（相机前方多少世界单位）
    roadHalfPx: 820,                  // d=0 时路面半宽（设计像素）；屏幕底边约 ±700
    unitHeight: 128,                  // 单兵在 playerDepth 处的像素高
    cameraBack: 6.5,                  // 相机在军团后方
    maxPixelRatio: 2,
    minPixelRatio: 1,
    adaptiveFps: 46,                  // 低于该帧率自动降分辨率
    shakeDecay: 6.2,
    waterScroll: 0.055                // 水面缓慢平移速度（世界单位/秒）
  },

  /* ============ 跑道 ============ */
  track: {
    halfWidth: 3.6,                   // 可横向移动的世界半宽
    crowdHalfWidth: 3.35,             // 军团中心可达的极限（留出路肩）
    railSpacing: 5.2,                 // 护栏立柱间距（世界单位）
    seamSpacing: 4.0,                 // 桥面横向接缝间距
    dashSpacing: 6.0,                 // 中线虚线间距
    dashLen: 2.6,
    visibleDepth: 150                 // 超过该深度不再绘制
  },

  /* ============ 玩家 ============ */
  player: {
    startCount: 8,
    maxCount: 9999,
    speed: 17.0,                      // 世界单位/秒
    speedPerLevel: 0.22,
    speedMax: 22.0,
    steerSpeed: 9.5,                  // 键盘横移速度（世界单位/秒）
    steerFollow: 14.0,                // 指针目标跟随刚度
    pointerPxPerUnit: 150,            // 拖动 150 设计像素 = 1 世界单位（手机/桌面同手感）
    clampToRoad: true
  },

  /* ============ 兵群（黄金角螺旋队形） ============ */
  crowd: {
    maxRender: 170,                   // 同时绘制的精灵上限（逻辑兵力可以更多）
    formationRadius: 2.9,             // 队形最大半径（世界单位）
    radiusBase: 0.72,
    radiusPerSqrt: 0.185,             // 半径随兵力开方增长
    formationDepth: 1.35,             // 纵深系数（z 方向拉伸）
    followLerp: 9.0,                  // 单位归位速度
    bobSpeed: 10.5,                   // 跑动摆动频率
    bobAmp: 0.055,                    // 摆动幅度（比例）
    squashAmp: 0.045,                 // 压弹幅度
    spawnPop: 0.22,                   // 新单位出现动画（秒）
    deathPop: 0.3,                    // 单位消散动画（秒）
    shadowScale: 0.62                 // 地面软阴影相对精灵宽
  },

  /* ============ 数字门 ============ */
  gates: {
    firstGateZ: 34,                   // 起手门距离（教学）
    groupSpacing: 30,                 // 门组基准间距
    triggerPad: 0.6,                  // 越过门线的判定余量
    pairSplitX: 0,                    // 左右门分界（世界 x）
    addBase: 10, addPerLevel: 4,      // +N 档位
    subBase: 8,  subPerLevel: 3,      // −N 档位
    mulPool: [2, 3],                  // ×N 池（第 3 关起出现）
    divPool: [2],                     // ÷N 池
    friendlyGateLevels: 2,            // 前 N 关两侧都给增益
    mulFromLevel: 3,                  // 从第几关开始出现乘除
    glowMs: 420
  },

  /* ============ 机关 ============ */
  obstacles: {
    damageBase: 4,
    damagePerLevel: 1.2,
    damageRatio: 0.07,                // 另按当前兵力比例扣减
    hitRadiusX: 1.5,                  // 横向判定（世界单位）
    hitRadiusZ: 1.6,
    slamPeriod: 2.15,                 // 落锤类机关的循环周期（秒）
    slamWindow: 0.34,
    knockback: 0.9
  },

  /* ============ 对撞战斗 ============ */
  battle: {
    clashGap: 0.55,                   // 两队形边缘之间的额外间隙
    approachTrigger: 26,              // 敌群进入该距离即开始列阵
    attritionRate: 0.26,              // 每秒按对方战力换算的损耗系数
    minDuration: 0.45,
    eliteCombat: 6,                   // 每只石魔提供的等效兵力
    eliteCombatPerLevel: 2,
    eliteHpBase: 20,
    eliteHpPerLevel: 4,
    eliteHpPowerFactor: 0.1,
    eliteDamageRate: 0.18,            // 我方对石魔的每秒伤害系数（× 战力）
    eliteSlamKills: 2,                // 石魔砸地基础伤害人数
    hitSoundPerSecond: 9,
    enemyApproachSpeed: 7.6
  },

  /* ============ 关卡与经济 ============ */
  levels: {
    count: 24,
    baseLength: 230,
    lengthPerLevel: 15,
    gateGroupsBase: 3,
    obstacleBase: 1,
    obstacleEveryLevels: 2,
    squadBaseLevels: 4,               // 每 N 关多一支中途敌群
    minCarryOver: 6,                  // 进关保底兵力
    enemyBase: 14,
    enemyGrowth: 0.34,                // 每关敌方基础规模成长
    enemyRatioBase: 0.52,             // 敌方规模 / 我方战力
    enemyRatioPerLevel: 0.042,
    finalSquadMultiplier: 1.12,
    rewardCoinsPerUnit: 0.35,
    rewardCoinStarBonus: 40,          // 每星额外金币
    perfectBonusMultiplier: 1.5
  },

  /* ============ 分享 ============ */
  share: {
    template: "@{nickname} invites you to play {game}",
    templateZh: "@{昵称} 邀请你来玩 {游戏}",
    nicknameMax: 20,
    platforms: ["facebook", "x", "reddit", "discord", "whatsapp", "telegram", "linkedin", "youtube", "tiktok", "instagram"],
    cardPlatforms: ["tiktok", "instagram", "youtube"],
    cardWidth: 1200,
    cardHeight: 630
  },

  /* ============ 音频 ============ */
  audio: {
    master: 0.75,
    music: 0.34,
    sfx: 0.7,
    ui: 0.45,
    // victory.wav 峰值 0.88、时长 2s，是全套音效里最冲的一只，单独压一档
    victoryVol: 0.45
  },

  /* ============ 界面动效 ============ */
  ui: {
    panelInMs: 320,
    panelOutMs: 200,
    toastMs: 2200,
    skipPosition: "top-right",
    loadingMinMs: 1600,
    hudFlashMs: 260
  }
};

export default GAME_CONFIG;
