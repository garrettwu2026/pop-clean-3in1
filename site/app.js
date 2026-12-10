/* ==========================================================================
   毛孔清潔所 / Pore Clean 3-in-1
   Zero-dependency vanilla JS + Canvas 2D + CSS 3D 2.5D mobile game
   ========================================================================== */

(() => {
  'use strict';

  /* ==================== Constants & Storage ==================== */

  const STORAGE_PREFIX = 'popClean3in1_';
  const LANG_KEY = STORAGE_PREFIX + 'lang';
  const LB_KEY_PREFIX = STORAGE_PREFIX + 'lb_';

  const WORLD_W = 400;
  const WORLD_H = 440;
  const PERSPECTIVE_D = 900;
  const MAX_TILT = 18;
  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 2.0;
  const MAX_PARTICLES = 180;
  const DRAG_THRESHOLD = 12;
  const HOLD_DELAY_MS = 230;
  const BOSS_STAGE_CHANCE = 0.18;

  function storageGet(key, fallback = null) {
    try {
      const val = window.localStorage.getItem(key);
      return val === null ? fallback : val;
    } catch (_) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (_) {
      // Ignore storage quota or private mode failures
    }
  }

  function safeVibrate(pattern) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {
      // Ignore vibration errors
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function randInt(min, max) {
    return Math.floor(rand(min, max + 1));
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function formatTime(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function formatDate(ts) {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatNumber(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  /* ==================== I18N Dictionary ==================== */

  const I18N = {
    zh: {
      appTitle: '毛孔清潔所',
      brandSmall: '毛孔清潔所',
      back: '返回',
      langToggle: '中 / EN',
      heroKicker: 'DERM CLEANING STUDIO • 3-IN-1',
      heroTitle: '毛孔清潔所',
      heroSubtitle: '插畫風三合一解壓清潔體驗：鼻頭粉刺、深層耳垢、紅腫膿包，單指傾斜 2.5D 視角、雙指縮放、挑對工具精準清出。',
      guideTitle: '玩法說明',
      guideTag: '3 分鐘上手',
      guide1Title: '點按擠壓・按住連擠',
      guide1Desc: '短點目標中心拿「完美」連擊，或按住目標持續擠壓；依深淺需按壓 1–5 次。',
      guide2Title: '2.5D 視角與縮放',
      guide2Desc: '單指拖曳可傾斜立體皮膚（±18° 帶回彈），雙指捏合縮放（1×–2×）與平移，檢查角落深處。',
      guide3Title: '隨機工具切換',
      guide3Desc: '每關隨機提供最多 3 種專屬工具，各有速度、精準與傷害數值，隨時切換應對不同目標。',
      guide4Title: '扣分與隱藏驚喜',
      guide4Desc: '誤點好皮膚會紅腫扣分並歸零連擊；每關藏 1 隻隱藏小頭目，18% 機率出現 BOSS 關（工具 +30%）。',
      bestScoreLabel: '最佳成績',
      champLabel: '排行榜 #1',
      noRecord: '尚未挑戰',
      startStage: '開始清潔',
      hudCleared: '已清',
      hudScore: '分數',
      finishBtn: '完成',
      comboLabel: (n) => `連擊 x${n}`,
      hiddenNotFound: '🔍 隱藏小頭目：未發現',
      hiddenFoundHud: '👑 隱藏小頭目：已清出！',
      resetView: '重置視角',
      bossBadge: '👑 BOSS 關',
      bossBanner: 'BOSS 關啟動！所有工具速度與精準 +30%',
      bossBoostTag: 'BOSS 強化 +30%',
      warnSkin: '小心！傷到皮膚了',
      clearHint: '一般目標全清！可繼續尋找隱藏小頭目，或按「完成」結算。',
      gestureHint: '單指拖曳傾斜 2.5D · 雙指縮放平移 · 點按/按住擠壓',
      toolDockTitle: '清潔工具',
      statSpd: '速度',
      statPrc: '精準',
      statDmg: '傷害',
      diff: {
        easy: '簡單',
        normal: '普通',
        hard: '困難'
      },
      stages: {
        pore: {
          kicker: 'STAGE A • NOSE',
          name: '擠粉刺 Pore Pop',
          shortName: '擠粉刺',
          desc: '鼻頭與鼻翼暗藏深淺不一的黑頭與黃色粉刺條，精準對準連根拔出。',
          unit: '根',
          hiddenName: '超大黑頭'
        },
        ear: {
          kicker: 'STAGE B • EAR',
          name: '挖耳屎 Ear Clean',
          shortName: '挖耳屎',
          desc: '深入耳廓與耳道折線，小心夾出深褐色耳垢塊，切勿刮傷耳道皮膚。',
          unit: '塊',
          hiddenName: '超深耳屎'
        },
        zit: {
          kicker: 'STAGE C • CHEEK & CHIN',
          name: '擠大膿包 Zit Pop',
          shortName: '擠大膿包',
          desc: '臉頰與下巴的紅腫凸起正蓄勢待發，挑對工具一口氣爽快爆開！',
          unit: '顆',
          hiddenName: '巨型膿包'
        }
      },
      spots: {
        pore_left_ala: '左鼻翼深處',
        pore_right_ala: '右鼻翼深處',
        pore_under_tip: '鼻頭下緣暗折',
        ear_deep_canal: '耳道深處',
        ear_helix_fold: '耳輪內折深處',
        ear_tragus_corner: '耳屏暗角',
        zit_chin_edge: '下巴邊緣',
        zit_jaw_crease: '下顎折線處',
        zit_cheek_corner: '臉頰外側邊緣'
      },
      tools: {
        tweezers: { name: '精密鑷子' },
        comedone: { name: '粉刺棒' },
        pore_suction: { name: '吸出器' },
        ear_pick: { name: '耳扒' },
        ear_tweezers: { name: '耳科鑷子' },
        ear_suction: { name: '吸耳器' },
        needle: { name: '清痘針' },
        finger_press: { name: '指壓' },
        zit_suction: { name: '吸出器' }
      },
      floating: {
        perfect: '完美！',
        good: '不錯',
        miss: '誤傷皮膚!',
        pop: '爽快清出！',
        hiddenPop: '👑 隱藏頭目清出！',
        slip: '手滑傷皮膚'
      },
      result: {
        gradeLabel: '綜合評級',
        totalLabel: '最終總分',
        gradeRule: 'S ≥ 9000 · A ≥ 7000 · B ≥ 4500 · C < 4500',
        kpiCount: '擠出總數',
        kpiLongest: '最長的一根',
        kpiTime: '花費時間',
        breakdownTitle: '清潔戰報細項',
        breakdownSub: (n) => `共 ${n} 項真實數據核算`,
        lbTitle: '本關排行榜 Top 5',
        lbSub: '本機儲存紀錄',
        lbEmpty: '尚無紀錄',
        playAgain: '再玩一次（新關卡）',
        toMenu: '回主選單',
        hiddenTitle: (name) => `隱藏小頭目：${name}`,
        hiddenFoundDesc: (spot) => `藏在「${spot}」——你找到了！獲得 +500 獎勵。`,
        hiddenMissedDesc: (spot) => `藏在「${spot}」——你錯過了它，下次試著縮放與旋轉視角找找看！`,
        items: {
          longest: {
            title: '最長的一根',
            note: (mm) => mm > 0 ? `本場最長清出物達 ${mm.toFixed(1)} mm` : '尚未成功清出目標'
          },
          intact: {
            title: '最完整的一顆',
            note: (n, total) => total > 0 ? `共 ${n} 顆完美完整清出、毫無斷裂` : '尚無完整清出紀錄'
          },
          bestPop: {
            title: '最爽的一爆',
            note: (p) => p > 0 ? `單次最高噴濺 ${p} 顆解壓粒子` : '尚未觸發爆開噴濺'
          },
          maxCombo: {
            title: '最高連擊',
            note: (c) => `最長連續精準命中達 ${c} 連擊`
          },
          zeroMiss: {
            title: '零失誤加分',
            note: (misses, cleared) => misses === 0 && cleared > 0 ? '全程零誤傷健康皮膚，完美收官！' : (cleared === 0 ? '未清出任何目標' : `本場誤傷皮膚 ${misses} 次，無緣零失誤獎勵`)
          },
          skinDamage: {
            title: '皮膚傷害扣分',
            note: (misses) => misses === 0 ? '皮膚保持光滑無紅腫' : `造成 ${misses} 處皮膚紅腫警告，請更溫柔操作`
          },
          handSpeed: {
            title: '手速',
            note: (cpm) => `平均每分鐘清除 ${cpm.toFixed(1)} 個目標`
          },
          precision: {
            title: '精準度',
            note: (pct, hits, taps) => `命中率 ${pct}%（${hits} 命中 / ${taps} 次操作）`
          },
          missedTargets: {
            title: '漏網之魚扣分',
            note: (left) => left === 0 ? '所有一般目標全數清空，一顆不留！' : `尚有 ${left} 個一般目標未清理`
          },
          hiddenBoss: {
            title: '隱藏小頭目',
            note: (found, spot) => found ? `成功在「${spot}」揪出隱藏小頭目！` : `藏在「${spot}」——你錯過了它`
          },
          toolMastery: {
            title: '工具熟練度',
            note: (used, perf) => `靈活運用 ${used} 種工具，打出 ${perf} 次完美判定`
          },
          cleanliness: {
            title: '清潔度',
            note: (pct, c, t) => `皮膚清潔完成度 ${pct}%（${c} / ${t}）`
          },
          healing: {
            title: '療癒指數',
            note: (idx) => `綜合清除節奏與連擊爽感：${idx} / 100`
          },
          ocd: {
            title: '強迫症滿意度',
            note: (idx) => `綜合全清、零失誤與完整度：${idx}%`
          },
          bossBonus: {
            title: '👑 BOSS 關加成',
            note: () => '挑戰罕見 BOSS 關並運用 +30% 強化工具完成清潔'
          }
        }
      }
    },
    en: {
      appTitle: 'Pore Clean 3-in-1',
      brandSmall: 'Pore Clean 3-in-1',
      back: 'Back',
      langToggle: '中 / EN',
      heroKicker: 'DERM CLEANING STUDIO • 3-IN-1',
      heroTitle: 'Pore Clean 3-in-1',
      heroSubtitle: 'Illustrated 3-in-1 satisfying skin cleaner: Nose Pores, Ear Wax & Zits. Tilt in 2.5D, pinch to zoom, and pick the right tool.',
      guideTitle: 'How to Play',
      guideTag: 'Quick Guide',
      guide1Title: 'Tap or Hold to Squeeze',
      guide1Desc: 'Tap center for Perfect combos, or press & hold to keep squeezing. Deeper targets take 1–5 presses.',
      guide2Title: '2.5D Tilt & Pinch Zoom',
      guide2Desc: 'Drag with 1 finger to tilt the skin (±18° spring-back). Pinch with 2 fingers to zoom (1×–2×) and pan into corners.',
      guide3Title: 'Random Tool Loadout',
      guide3Desc: 'Up to 3 random stage tools each run with distinct Speed, Precision & Harm stats. Switch anytime.',
      guide4Title: 'Penalties & Secrets',
      guide4Desc: 'Hitting healthy skin causes redness, deducts points & resets combo. 1 Hidden Mini-Boss per stage + 18% Boss Stage (+30% tools).',
      bestScoreLabel: 'Best Score',
      champLabel: 'Top #1',
      noRecord: 'No record yet',
      startStage: 'Start Cleaning',
      hudCleared: 'Cleared',
      hudScore: 'Score',
      finishBtn: 'Finish',
      comboLabel: (n) => `Combo x${n}`,
      hiddenNotFound: '🔍 Hidden Boss: Undiscovered',
      hiddenFoundHud: '👑 Hidden Boss: Found!',
      resetView: 'Reset View',
      bossBadge: '👑 BOSS STAGE',
      bossBanner: 'BOSS STAGE! All tools +30% Speed & Precision',
      bossBoostTag: 'BOSS BOOST +30%',
      warnSkin: 'Careful! You hurt healthy skin!',
      clearHint: 'All regular targets cleared! Keep hunting the Hidden Mini-Boss or tap Finish.',
      gestureHint: 'Drag: 2.5D Tilt · Pinch: Zoom/Pan · Tap/Hold: Squeeze',
      toolDockTitle: 'Tools',
      statSpd: 'SPD',
      statPrc: 'PRC',
      statDmg: 'DMG',
      diff: {
        easy: 'Easy',
        normal: 'Normal',
        hard: 'Hard'
      },
      stages: {
        pore: {
          kicker: 'STAGE A • NOSE',
          name: 'Pore Pop',
          shortName: 'Pore Pop',
          desc: 'Extract deep blackheads and coiled golden sebum filaments across the nose bridge and wings.',
          unit: 'pcs',
          hiddenName: 'Mega Blackhead'
        },
        ear: {
          kicker: 'STAGE B • EAR',
          name: 'Ear Clean',
          shortName: 'Ear Clean',
          desc: 'Carefully scoop dark earwax chunks out of outer ear ridges and canal folds without scratching.',
          unit: 'chunks',
          hiddenName: 'Abyssal Earwax'
        },
        zit: {
          kicker: 'STAGE C • CHEEK & CHIN',
          name: 'Zit Pop',
          shortName: 'Zit Pop',
          desc: 'Relieve swollen cheek and chin pustules with satisfying illustrated pops and minimal redness.',
          unit: 'zits',
          hiddenName: 'Colossal Zit'
        }
      },
      spots: {
        pore_left_ala: 'deep inside the left nostril wing',
        pore_right_ala: 'deep inside the right nostril wing',
        pore_under_tip: 'the lower nose-tip crease',
        ear_deep_canal: 'deep inside the ear canal',
        ear_helix_fold: 'the upper inner ear fold',
        ear_tragus_corner: 'the tragus shadow corner',
        zit_chin_edge: 'the lower chin edge',
        zit_jaw_crease: 'the jawline crease',
        zit_cheek_corner: 'the outer cheek edge'
      },
      tools: {
        tweezers: { name: 'Tweezers' },
        comedone: { name: 'Extractor' },
        pore_suction: { name: 'Suction' },
        ear_pick: { name: 'Ear Pick' },
        ear_tweezers: { name: 'Forceps' },
        ear_suction: { name: 'Ear Vacuum' },
        needle: { name: 'Lancet' },
        finger_press: { name: 'Finger Press' },
        zit_suction: { name: 'Suction' }
      },
      floating: {
        perfect: 'PERFECT!',
        good: 'GOOD',
        miss: 'SKIN HURT!',
        pop: 'CLEAN POP!',
        hiddenPop: '👑 HIDDEN BOSS!',
        slip: 'SLIPPED!'
      },
      result: {
        gradeLabel: 'FINAL GRADE',
        totalLabel: 'TOTAL SCORE',
        gradeRule: 'S ≥ 9000 · A ≥ 7000 · B ≥ 4500 · C < 4500',
        kpiCount: 'Extracted',
        kpiLongest: 'Longest One',
        kpiTime: 'Time Spent',
        breakdownTitle: 'Detailed Report',
        breakdownSub: (n) => `${n} live telemetry metrics`,
        lbTitle: 'Stage Top 5',
        lbSub: 'Local Records',
        lbEmpty: 'No records yet',
        playAgain: 'Play Again (New Stage)',
        toMenu: 'Main Menu',
        hiddenTitle: (name) => `Hidden Mini-Boss: ${name}`,
        hiddenFoundDesc: (spot) => `Hidden ${spot} — You found it! (+500 bonus)`,
        hiddenMissedDesc: (spot) => `Hidden ${spot} — You missed it. Try zooming & tilting next time!`,
        items: {
          longest: {
            title: 'Longest Extraction',
            note: (mm) => mm > 0 ? `Your longest extraction measured ${mm.toFixed(1)} mm` : 'No targets extracted yet'
          },
          intact: {
            title: 'Cleanest Extraction',
            note: (n, total) => total > 0 ? `${n} targets extracted cleanly without breakage` : 'No clean extractions recorded'
          },
          bestPop: {
            title: 'Most Satisfying Pop',
            note: (p) => p > 0 ? `Biggest single burst launched ${p} particles` : 'No burst triggered yet'
          },
          maxCombo: {
            title: 'Max Combo',
            note: (c) => `Longest accurate hit streak reached x${c}`
          },
          zeroMiss: {
            title: 'Zero-Mistake Bonus',
            note: (misses, cleared) => misses === 0 && cleared > 0 ? 'Flawless run with zero healthy-skin hits!' : (cleared === 0 ? 'No targets cleared' : `${misses} skin mishaps forfeited the flawless bonus`)
          },
          skinDamage: {
            title: 'Skin Damage Penalty',
            note: (misses) => misses === 0 ? 'Skin stayed calm with zero red marks' : `Left ${misses} red irritation spot(s) on healthy skin`
          },
          handSpeed: {
            title: 'Hand Speed',
            note: (cpm) => `Cleared an average of ${cpm.toFixed(1)} targets/min`
          },
          precision: {
            title: 'Precision',
            note: (pct, hits, taps) => `${pct}% accuracy (${hits} hits / ${taps} taps)`
          },
          missedTargets: {
            title: 'Missed Targets Penalty',
            note: (left) => left === 0 ? 'Every single regular target cleared!' : `${left} regular target(s) left behind`
          },
          hiddenBoss: {
            title: 'Hidden Mini-Boss',
            note: (found, spot) => found ? `Tracked down ${spot}!` : `Hidden ${spot} — missed!`
          },
          toolMastery: {
            title: 'Tool Mastery',
            note: (used, perf) => `Used ${used} tool(s) effectively with ${perf} Perfect hits`
          },
          cleanliness: {
            title: 'Cleanliness',
            note: (pct, c, t) => `${pct}% area cleanliness (${c} / ${t})`
          },
          healing: {
            title: 'Healing Index',
            note: (idx) => `Rhythm, pops & satisfaction score: ${idx} / 100`
          },
          ocd: {
            title: 'OCD Satisfaction',
            note: (idx) => `Completion, precision & neatness: ${idx}%`
          },
          bossBonus: {
            title: '👑 BOSS Stage Bonus',
            note: () => 'Cleared a rare BOSS stage with +30% boosted tools'
          }
        }
      }
    }
  };

  /* ==================== Stage & Tool Catalog ==================== */

  const STAGE_IDS = ['pore', 'ear', 'zit'];

  const TOOL_CATALOG = {
    pore: [
      { id: 'tweezers', emoji: '🥢', speed: 48, precision: 94, harm: 22, range: 1.0 },
      { id: 'comedone', emoji: '🪡', speed: 70, precision: 64, harm: 48, range: 1.32 },
      { id: 'pore_suction', emoji: '🫧', speed: 92, precision: 72, harm: 78, range: 1.16 }
    ],
    ear: [
      { id: 'ear_pick', emoji: '🥄', speed: 68, precision: 68, harm: 46, range: 1.28 },
      { id: 'ear_tweezers', emoji: '🥢', speed: 50, precision: 92, harm: 26, range: 1.0 },
      { id: 'ear_suction', emoji: '🫧', speed: 90, precision: 74, harm: 74, range: 1.18 }
    ],
    zit: [
      { id: 'needle', emoji: '📌', speed: 56, precision: 93, harm: 34, range: 0.98 },
      { id: 'finger_press', emoji: '🤌', speed: 74, precision: 62, harm: 55, range: 1.34 },
      { id: 'zit_suction', emoji: '🫧', speed: 91, precision: 71, harm: 82, range: 1.16 }
    ]
  };

  const HIDDEN_SPOTS = {
    pore: [
      { key: 'pore_left_ala', x: 112, y: 294 },
      { key: 'pore_right_ala', x: 288, y: 294 },
      { key: 'pore_under_tip', x: 200, y: 346 }
    ],
    ear: [
      { key: 'ear_deep_canal', x: 184, y: 262 },
      { key: 'ear_helix_fold', x: 158, y: 112 },
      { key: 'ear_tragus_corner', x: 132, y: 244 }
    ],
    zit: [
      { key: 'zit_chin_edge', x: 214, y: 374 },
      { key: 'zit_jaw_crease', x: 114, y: 334 },
      { key: 'zit_cheek_corner', x: 312, y: 174 }
    ]
  };

  /* ==================== Leaderboard Helpers ==================== */

  function loadLeaderboard(stageId) {
    const raw = storageGet(LB_KEY_PREFIX + stageId, '[]');
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveScoreToLeaderboard(stageId, entry) {
    const list = loadLeaderboard(stageId);
    list.push(entry);
    list.sort((a, b) => b.score - a.score || a.timeSec - b.timeSec);
    const trimmed = list.slice(0, 5);
    storageSet(LB_KEY_PREFIX + stageId, JSON.stringify(trimmed));
    return trimmed;
  }

  function getGrade(score) {
    if (score >= 9000) return 'S';
    if (score >= 7000) return 'A';
    if (score >= 4500) return 'B';
    return 'C';
  }

  /* ==================== App State ==================== */

  let currentLang = storageGet(LANG_KEY, 'zh') === 'en' ? 'en' : 'zh';
  let currentScreen = 'menu'; // 'menu' | 'game' | 'result'
  let lastResultData = null;

  const game = {
    active: false,
    stageId: 'pore',
    difficulty: 'normal',
    isBossStage: false,
    startTime: 0,
    elapsedSec: 0,
    targets: [],
    regularTotal: 0,
    regularCleared: 0,
    hiddenTarget: null,
    hiddenFound: false,
    hiddenSpotKey: '',
    tools: [],
    activeToolIndex: 0,
    toolsUsedSet: new Set(),

    // Gameplay telemetry
    liveScore: 0,
    combo: 0,
    maxCombo: 0,
    comboExpiresAt: 0,
    totalTaps: 0,
    hitTaps: 0,
    perfectHits: 0,
    goodHits: 0,
    missHits: 0,
    skinDamagePenalty: 0,
    intactCount: 0,
    maxExtractedMm: 0,
    maxBurstParticles: 0,
    totalExtractedCount: 0,

    // Visual effects
    particles: [],
    extrusions: [],
    floatingTexts: [],
    redMarks: [],
    skinNoise: [],
    shakeTime: 0,
    shakeMag: 0,
    autoFinishTimeout: null,
    warnTimeout: null,
    bossBannerTimeout: null,

    // 2.5D camera / gesture state
    rotX: 0,
    rotY: 0,
    velRotX: 0,
    velRotY: 0,
    zoom: 1,
    panX: 0,
    panY: 0,
    pointers: new Map(),
    gestureMode: 'idle', // 'idle' | 'pending' | 'drag' | 'hold' | 'pinch'
    downInfo: null,
    pinchStartDist: 0,
    pinchStartZoom: 1,
    pinchLastMid: null,
    holdTimer: null,
    holdRepeatTimer: null,

    // Canvas layout mapping
    canvasW: 360,
    canvasH: 390,
    worldScale: 1,
    worldOffX: 0,
    worldOffY: 0,
    rafId: null,
    lastFrameTs: 0
  };

  /* ==================== DOM References ==================== */

  const dom = {
    btnBack: document.getElementById('btn-back'),
    txtBack: document.getElementById('txt-back'),
    brandChip: document.getElementById('brand-chip'),
    txtBrandSmall: document.getElementById('txt-brand-small'),
    btnLang: document.getElementById('btn-lang'),

    screenMenu: document.getElementById('screen-menu'),
    screenGame: document.getElementById('screen-game'),
    screenResult: document.getElementById('screen-result'),

    txtHeroKicker: document.getElementById('txt-hero-kicker'),
    txtHeroTitle: document.getElementById('txt-hero-title'),
    txtHeroSubtitle: document.getElementById('txt-hero-subtitle'),
    stageCards: document.getElementById('stage-cards'),
    txtGuideTitle: document.getElementById('txt-guide-title'),
    txtGuideTag: document.getElementById('txt-guide-tag'),
    txtGuide1Title: document.getElementById('txt-guide-1-title'),
    txtGuide1Desc: document.getElementById('txt-guide-1-desc'),
    txtGuide2Title: document.getElementById('txt-guide-2-title'),
    txtGuide2Desc: document.getElementById('txt-guide-2-desc'),
    txtGuide3Title: document.getElementById('txt-guide-3-title'),
    txtGuide3Desc: document.getElementById('txt-guide-3-desc'),
    txtGuide4Title: document.getElementById('txt-guide-4-title'),
    txtGuide4Desc: document.getElementById('txt-guide-4-desc'),

    hudStageName: document.getElementById('hud-stage-name'),
    hudDiffBadge: document.getElementById('hud-diff-badge'),
    hudBossBadge: document.getElementById('hud-boss-badge'),
    hudTimer: document.getElementById('hud-timer'),
    btnFinish: document.getElementById('btn-finish'),
    txtHudClearedLabel: document.getElementById('txt-hud-cleared-label'),
    hudProgressText: document.getElementById('hud-progress-text'),
    hudProgressFill: document.getElementById('hud-progress-fill'),
    txtHudScoreLabel: document.getElementById('txt-hud-score-label'),
    hudScore: document.getElementById('hud-score'),
    hudComboPill: document.getElementById('hud-combo-pill'),
    hudHiddenPill: document.getElementById('hud-hidden-pill'),
    btnResetView: document.getElementById('btn-reset-view'),

    bossBanner: document.getElementById('boss-banner'),
    txtBossBanner: document.getElementById('txt-boss-banner'),
    warnBanner: document.getElementById('warn-banner'),
    txtWarnBanner: document.getElementById('txt-warn-banner'),
    clearHintBanner: document.getElementById('clear-hint-banner'),
    txtClearHint: document.getElementById('txt-clear-hint'),

    stageViewport: document.getElementById('stage-viewport'),
    stage3d: document.getElementById('stage-3d'),
    canvas: document.getElementById('game-canvas'),
    stageGestureHint: document.getElementById('stage-gesture-hint'),

    txtToolDockTitle: document.getElementById('txt-tool-dock-title'),
    toolBossBoost: document.getElementById('tool-boss-boost'),
    toolList: document.getElementById('tool-list'),

    resStageBadge: document.getElementById('res-stage-badge'),
    resBossBadge: document.getElementById('res-boss-badge'),
    resDate: document.getElementById('res-date'),
    txtResGradeLabel: document.getElementById('txt-res-grade-label'),
    resGrade: document.getElementById('res-grade'),
    txtResTotalLabel: document.getElementById('txt-res-total-label'),
    resTotalScore: document.getElementById('res-total-score'),
    txtResGradeRule: document.getElementById('txt-res-grade-rule'),
    txtKpiCount: document.getElementById('txt-kpi-count'),
    resKpiCount: document.getElementById('res-kpi-count'),
    txtKpiLongest: document.getElementById('txt-kpi-longest'),
    resKpiLongest: document.getElementById('res-kpi-longest'),
    txtKpiTime: document.getElementById('txt-kpi-time'),
    resKpiTime: document.getElementById('res-kpi-time'),
    resHiddenCard: document.getElementById('res-hidden-card'),
    resHiddenIcon: document.getElementById('res-hidden-icon'),
    resHiddenTitle: document.getElementById('res-hidden-title'),
    resHiddenDesc: document.getElementById('res-hidden-desc'),
    txtResBreakdownTitle: document.getElementById('txt-res-breakdown-title'),
    txtResBreakdownSub: document.getElementById('txt-res-breakdown-sub'),
    resBreakdownList: document.getElementById('res-breakdown-list'),
    txtResLbTitle: document.getElementById('txt-res-lb-title'),
    txtResLbSub: document.getElementById('txt-res-lb-sub'),
    resLbList: document.getElementById('res-lb-list'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnToMenu: document.getElementById('btn-to-menu')
  };

  const ctx = dom.canvas.getContext('2d');

  function t() {
    return I18N[currentLang];
  }

  /* ==================== Tool Effective Stats ==================== */

  function getEffectiveTool(tool) {
    if (!tool) return { id: 'default', speed: 60, precision: 70, harm: 40, range: 1.0, boosted: false };
    const mul = game.isBossStage ? 1.3 : 1.0;
    return {
      ...tool,
      effSpeed: Math.min(100, Math.round(tool.speed * mul)),
      effPrecision: Math.min(100, Math.round(tool.precision * mul)),
      effHarm: tool.harm,
      effRange: tool.range * (game.isBossStage ? 1.08 : 1.0),
      boosted: game.isBossStage
    };
  }

  function getActiveTool() {
    return getEffectiveTool(game.tools[game.activeToolIndex]);
  }

  /* ==================== Anatomy Regions & Target Placement ==================== */

  function isInsideAnatomy(stageId, x, y) {
    if (stageId === 'pore') {
      // Nose bridge + tip + nostril wings
      const inBridge = Math.abs(x - 200) < 50 + (y - 60) * 0.16 && y >= 72 && y <= 270;
      const dxTip = (x - 200) / 76;
      const dyTip = (y - 266) / 68;
      const inTip = dxTip * dxTip + dyTip * dyTip <= 1;
      const dxL = (x - 132) / 46;
      const dyL = (y - 284) / 42;
      const dxR = (x - 268) / 46;
      const dyR = (y - 284) / 42;
      return inBridge || inTip || (dxL * dxL + dyL * dyL <= 1) || (dxR * dxR + dyR * dyR <= 1);
    }
    if (stageId === 'ear') {
      // Stylized outer ear silhouette
      const dx = (x - 206) / 118;
      const dy = (y - 220) / 160;
      return dx * dx + dy * dy <= 0.92 && x >= 112 && x <= 316 && y >= 76 && y <= 362;
    }
    // zit: cheek & chin sweep
    const dx = (x - 200) / 150;
    const dy = (y - 224) / 162;
    return dx * dx + dy * dy <= 0.96 && y >= 72 && y <= 378;
  }

  function generateSkinNoise(stageId) {
    const dots = [];
    for (let i = 0; i < 160; i++) {
      const x = rand(40, WORLD_W - 40);
      const y = rand(40, WORLD_H - 40);
      if (isInsideAnatomy(stageId, x, y)) {
        dots.push({
          x,
          y,
          r: rand(0.7, 1.8),
          alpha: rand(0.05, 0.14)
        });
      }
    }
    return dots;
  }

  function generateStageTargets(stageId, difficulty, isBossStage) {
    const diffSpec = {
      easy: { minN: 8, maxN: 12, minDepth: 1, maxDepth: 2 },
      normal: { minN: 12, maxN: 18, minDepth: 2, maxDepth: 4 },
      hard: { minN: 18, maxN: 26, minDepth: 3, maxDepth: 5 }
    }[difficulty];

    const count = randInt(diffSpec.minN, diffSpec.maxN);
    const targets = [];

    // 1. Place Hidden Mini-Boss in a stage hiding spot first
    const spot = pick(HIDDEN_SPOTS[stageId]);
    const hiddenPresses = randInt(6, 8);
    const hiddenRadius = stageId === 'zit' ? rand(21, 25) : rand(17, 21);
    const hiddenTarget = {
      id: 'hidden_boss',
      isHiddenBoss: true,
      spotKey: spot.key,
      x: spot.x + rand(-5, 5),
      y: spot.y + rand(-5, 5),
      radius: hiddenRadius,
      depth: 5,
      pressesNeeded: hiddenPresses,
      pressesDone: 0,
      cleared: false,
      revealed: false,
      broken: false,
      squeezeAnim: 0,
      indentAnim: 0,
      seed: rand(0, 100),
      angle: rand(-0.6, 0.6),
      mmLength: Number((hiddenRadius * 0.64 + hiddenPresses * 0.85 + rand(1.2, 3.2)).toFixed(1))
    };
    targets.push(hiddenTarget);

    // 2. Place regular targets with collision spacing
    let attempts = 0;
    while (targets.length - 1 < count && attempts < 900) {
      attempts++;
      const x = rand(76, WORLD_W - 76);
      const y = rand(76, WORLD_H - 68);
      if (!isInsideAnatomy(stageId, x, y)) continue;

      const depth = randInt(diffSpec.minDepth, diffSpec.maxDepth);
      const baseR = stageId === 'pore'
        ? rand(8.5, 14.5)
        : stageId === 'ear'
          ? rand(10.5, 16.5)
          : rand(12.5, 19.5);
      const radius = baseR + depth * 0.7;

      // Avoid overlap with existing targets
      let overlaps = false;
      for (let i = 0; i < targets.length; i++) {
        const o = targets[i];
        const minDist = radius + o.radius + (o.isHiddenBoss ? 14 : 7);
        if (Math.hypot(x - o.x, y - o.y) < minDist) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const pressesNeeded = clamp(
        depth + (Math.random() < 0.25 ? 1 : 0) + (isBossStage && Math.random() < 0.35 ? 1 : 0),
        1,
        5
      );

      targets.push({
        id: 't_' + targets.length,
        isHiddenBoss: false,
        x,
        y,
        radius,
        depth,
        pressesNeeded,
        pressesDone: 0,
        cleared: false,
        revealed: true,
        broken: false,
        squeezeAnim: 0,
        indentAnim: 0,
        seed: rand(0, 100),
        angle: rand(-1.0, 1.0),
        mmLength: Number((radius * 0.45 + depth * 1.35 + rand(0.3, 1.8)).toFixed(1))
      });
    }

    return { targets, hiddenTarget, regularCount: targets.length - 1 };
  }

  /* ==================== Screen Management ==================== */

  function showScreen(screenName) {
    currentScreen = screenName;
    dom.screenMenu.classList.toggle('hidden', screenName !== 'menu');
    dom.screenGame.classList.toggle('hidden', screenName !== 'game');
    dom.screenResult.classList.toggle('hidden', screenName !== 'result');

    const showBack = screenName !== 'menu';
    dom.btnBack.classList.toggle('hidden', !showBack);
    dom.brandChip.classList.toggle('hidden', showBack);

    if (screenName !== 'game') {
      stopGameLoop();
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* ==================== Menu Rendering & Mini Canvas Thumbs ==================== */

  function drawStageThumb(canvas, stageId) {
    const c = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    c.clearRect(0, 0, w, h);

    // Warm poster card background
    const bg = c.createRadialGradient(w * 0.5, h * 0.4, 8, w * 0.5, h * 0.5, w * 0.72);
    bg.addColorStop(0, '#F8F0E3');
    bg.addColorStop(1, '#E6D8C3');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    c.save();
    const scale = w / WORLD_W;
    c.scale(scale, scale * (h / (WORLD_H * scale)));
    // Center crop slightly
    c.restore();

    c.save();
    const s = w / 280;
    c.translate(w / 2, h / 2);
    c.scale(s, s);
    c.translate(-WORLD_W / 2, -WORLD_H / 2 - 12);

    drawAnatomyBase(c, stageId, true);

    // Draw 3 illustrative sample targets
    if (stageId === 'pore') {
      drawPoreMarker(c, 185, 250, 15, 0.45, false);
      drawPoreMarker(c, 224, 272, 13, 0.2, false);
      drawPoreMarker(c, 166, 286, 11, 0.1, false);
    } else if (stageId === 'ear') {
      drawEarWaxMarker(c, 204, 240, 20, 0.35, 1.2, false);
      drawEarWaxMarker(c, 238, 194, 14, 0.1, 2.5, false);
    } else {
      drawZitMarker(c, 200, 232, 24, 0.45, false);
      drawZitMarker(c, 152, 278, 16, 0.15, false);
    }
    c.restore();
  }

  function renderMenu() {
    const tr = t();
    document.title = `${tr.appTitle} | Pore Clean 3-in-1`;
    dom.txtBrandSmall.textContent = tr.brandSmall;
    dom.txtBack.textContent = tr.back;
    dom.btnLang.textContent = tr.langToggle;

    dom.txtHeroKicker.textContent = tr.heroKicker;
    dom.txtHeroTitle.textContent = tr.heroTitle;
    dom.txtHeroSubtitle.textContent = tr.heroSubtitle;

    dom.txtGuideTitle.textContent = tr.guideTitle;
    dom.txtGuideTag.textContent = tr.guideTag;
    dom.txtGuide1Title.textContent = tr.guide1Title;
    dom.txtGuide1Desc.textContent = tr.guide1Desc;
    dom.txtGuide2Title.textContent = tr.guide2Title;
    dom.txtGuide2Desc.textContent = tr.guide2Desc;
    dom.txtGuide3Title.textContent = tr.guide3Title;
    dom.txtGuide3Desc.textContent = tr.guide3Desc;
    dom.txtGuide4Title.textContent = tr.guide4Title;
    dom.txtGuide4Desc.textContent = tr.guide4Desc;

    dom.stageCards.innerHTML = '';

    STAGE_IDS.forEach((stageId) => {
      const info = tr.stages[stageId];
      const lb = loadLeaderboard(stageId);
      const top1 = lb.length > 0 ? lb[0] : null;
      const bestText = top1 ? `${formatNumber(top1.score)} (${top1.grade})` : tr.noRecord;
      const champText = top1 ? `#1 · ${formatNumber(top1.score)} · ${top1.date}` : tr.noRecord;

      const card = document.createElement('article');
      card.className = 'stage-card';

      card.innerHTML = `
        <div class="stage-card-top">
          <canvas class="stage-thumb" width="152" height="152" aria-hidden="true"></canvas>
          <div class="stage-meta">
            <div class="stage-kicker">${info.kicker}</div>
            <h2 class="stage-name">${info.name}</h2>
            <p class="stage-desc">${info.desc}</p>
          </div>
        </div>
        <div class="stage-records">
          <div class="record-cell">
            <span class="record-label">${tr.bestScoreLabel}</span>
            <span class="record-val">${bestText}</span>
          </div>
          <div class="record-cell">
            <span class="record-label">${tr.champLabel}</span>
            <span class="record-val">${champText}</span>
          </div>
        </div>
        <button class="stage-play-btn" type="button" data-stage="${stageId}">
          <span>${tr.startStage}</span>
          <span aria-hidden="true">→</span>
        </button>
      `;

      const thumbCanvas = card.querySelector('.stage-thumb');
      drawStageThumb(thumbCanvas, stageId);

      card.querySelector('.stage-play-btn').addEventListener('click', () => {
        startStage(stageId);
      });

      dom.stageCards.appendChild(card);
    });
  }

  /* ==================== Start Stage & Game HUD ==================== */

  function startStage(stageId) {
    clearTimers();

    const difficulties = ['easy', 'normal', 'hard'];
    const difficulty = pick(difficulties);
    const isBossStage = Math.random() < BOSS_STAGE_CHANCE;

    // Pick up to 3 tools randomly (75% all 3, 25% 2 tools) in randomized order
    const pool = shuffle(TOOL_CATALOG[stageId]);
    const toolCount = Math.random() < 0.25 ? 2 : 3;
    const chosenTools = pool.slice(0, Math.min(toolCount, pool.length));

    const generated = generateStageTargets(stageId, difficulty, isBossStage);

    game.active = true;
    game.stageId = stageId;
    game.difficulty = difficulty;
    game.isBossStage = isBossStage;
    game.startTime = performance.now();
    game.elapsedSec = 0;

    game.targets = generated.targets;
    game.hiddenTarget = generated.hiddenTarget;
    game.hiddenSpotKey = generated.hiddenTarget.spotKey;
    game.regularTotal = generated.regularCount;
    game.regularCleared = 0;
    game.hiddenFound = false;

    game.tools = chosenTools;
    game.activeToolIndex = 0;
    game.toolsUsedSet = new Set([chosenTools[0].id]);

    game.liveScore = 0;
    game.combo = 0;
    game.maxCombo = 0;
    game.comboExpiresAt = 0;
    game.totalTaps = 0;
    game.hitTaps = 0;
    game.perfectHits = 0;
    game.goodHits = 0;
    game.missHits = 0;
    game.skinDamagePenalty = 0;
    game.intactCount = 0;
    game.maxExtractedMm = 0;
    game.maxBurstParticles = 0;
    game.totalExtractedCount = 0;

    game.particles = [];
    game.extrusions = [];
    game.floatingTexts = [];
    game.redMarks = [];
    game.skinNoise = generateSkinNoise(stageId);
    game.shakeTime = 0;
    game.shakeMag = 0;

    // Reset 2.5D view
    resetView(true);
    game.pointers.clear();
    game.gestureMode = 'idle';
    game.downInfo = null;

    // Hide transient banners
    dom.warnBanner.classList.add('hidden');
    dom.clearHintBanner.classList.add('hidden');
    dom.btnFinish.classList.remove('pulse-highlight');

    showScreen('game');
    resizeCanvas();
    renderGameUI();
    renderToolbar();

    if (isBossStage) {
      dom.bossBanner.classList.remove('hidden');
      game.bossBannerTimeout = setTimeout(() => {
        dom.bossBanner.classList.add('hidden');
      }, 4200);
    } else {
      dom.bossBanner.classList.add('hidden');
    }

    startGameLoop();
  }

  function clearTimers() {
    if (game.autoFinishTimeout) {
      clearTimeout(game.autoFinishTimeout);
      game.autoFinishTimeout = null;
    }
    if (game.warnTimeout) {
      clearTimeout(game.warnTimeout);
      game.warnTimeout = null;
    }
    if (game.bossBannerTimeout) {
      clearTimeout(game.bossBannerTimeout);
      game.bossBannerTimeout = null;
    }
    cancelHoldSqueeze();
  }

  function resetView(instant = false) {
    game.zoom = 1;
    game.panX = 0;
    game.panY = 0;
    game.velRotX = 0;
    game.velRotY = 0;
    if (instant) {
      game.rotX = 0;
      game.rotY = 0;
      apply3DTransform();
    }
    updateResetViewBtn();
  }

  function updateResetViewBtn() {
    const moved = game.zoom > 1.04 || Math.abs(game.panX) > 6 || Math.abs(game.panY) > 6;
    dom.btnResetView.classList.toggle('hidden', !moved);
  }

  function renderGameUI() {
    const tr = t();
    const st = tr.stages[game.stageId];

    dom.txtBack.textContent = tr.back;
    dom.btnLang.textContent = tr.langToggle;
    dom.hudStageName.textContent = st.shortName;
    dom.hudDiffBadge.textContent = tr.diff[game.difficulty];
    dom.hudBossBadge.textContent = tr.bossBadge;
    dom.hudBossBadge.classList.toggle('hidden', !game.isBossStage);

    dom.btnFinish.textContent = tr.finishBtn;
    dom.txtHudClearedLabel.textContent = tr.hudCleared;
    dom.txtHudScoreLabel.textContent = tr.hudScore;
    dom.hudProgressText.textContent = `${game.regularCleared} / ${game.regularTotal}`;
    const pct = game.regularTotal > 0 ? Math.round((game.regularCleared / game.regularTotal) * 100) : 0;
    dom.hudProgressFill.style.width = `${pct}%`;
    dom.hudScore.textContent = formatNumber(Math.max(0, game.liveScore));

    dom.hudComboPill.textContent = tr.comboLabel(game.combo);
    dom.hudHiddenPill.textContent = game.hiddenFound ? tr.hiddenFoundHud : tr.hiddenNotFound;
    dom.hudHiddenPill.classList.toggle('found', game.hiddenFound);

    dom.btnResetView.textContent = tr.resetView;
    dom.txtBossBanner.textContent = tr.bossBanner;
    dom.txtWarnBanner.textContent = tr.warnSkin;
    dom.txtClearHint.textContent = tr.clearHint;
    dom.stageGestureHint.textContent = tr.gestureHint;
    dom.txtToolDockTitle.textContent = tr.toolDockTitle;
    dom.toolBossBoost.textContent = tr.bossBoostTag;
    dom.toolBossBoost.classList.toggle('hidden', !game.isBossStage);
    dom.hudTimer.textContent = formatTime(game.elapsedSec);
  }

  function renderToolbar() {
    const tr = t();
    dom.toolList.innerHTML = '';
    dom.toolList.classList.toggle('two-cols', game.tools.length === 2);

    game.tools.forEach((rawTool, idx) => {
      const tool = getEffectiveTool(rawTool);
      const isActive = idx === game.activeToolIndex;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-card' + (isActive ? ' active' : '');
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');

      const toolLabel = tr.tools[tool.id] ? tr.tools[tool.id].name : tool.id;
      const boostCls = tool.boosted ? ' boosted' : '';

      btn.innerHTML = `
        <div class="tool-card-head">
          <span class="tool-emoji" aria-hidden="true">${tool.emoji}</span>
          <span class="tool-name">${toolLabel}</span>
        </div>
        <div class="tool-bars">
          <div class="stat-row">
            <span>${tr.statSpd}</span>
            <div class="stat-track"><div class="stat-fill spd" style="width:${tool.effSpeed}%"></div></div>
            <span class="stat-num${boostCls}">${tool.effSpeed}</span>
          </div>
          <div class="stat-row">
            <span>${tr.statPrc}</span>
            <div class="stat-track"><div class="stat-fill prc" style="width:${tool.effPrecision}%"></div></div>
            <span class="stat-num${boostCls}">${tool.effPrecision}</span>
          </div>
          <div class="stat-row">
            <span>${tr.statDmg}</span>
            <div class="stat-track"><div class="stat-fill dmg" style="width:${tool.effHarm}%"></div></div>
            <span class="stat-num">${tool.effHarm}</span>
          </div>
        </div>
      `;

      btn.addEventListener('click', () => {
        if (game.activeToolIndex !== idx) {
          game.activeToolIndex = idx;
          game.toolsUsedSet.add(rawTool.id);
          safeVibrate(10);
          renderToolbar();
        }
      });

      dom.toolList.appendChild(btn);
    });
  }

  /* ==================== Canvas Sizing & 3D Inverse Ray Mapping ==================== */

  function resizeCanvas() {
    const rect = dom.stageViewport.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(260, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    game.canvasW = w;
    game.canvasH = h;
    dom.canvas.width = Math.round(w * dpr);
    dom.canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const scale = Math.min(w / WORLD_W, h / WORLD_H);
    game.worldScale = scale;
    game.worldOffX = (w - WORLD_W * scale) / 2;
    game.worldOffY = (h - WORLD_H * scale) / 2;
  }

  function apply3DTransform() {
    let sx = 0;
    let sy = 0;
    if (game.shakeTime > 0) {
      sx = (Math.random() - 0.5) * 2 * game.shakeMag;
      sy = (Math.random() - 0.5) * 2 * game.shakeMag;
    }
    dom.stage3d.style.transform =
      `translate3d(${(game.panX + sx).toFixed(2)}px, ${(game.panY + sy).toFixed(2)}px, 0) ` +
      `scale(${game.zoom.toFixed(4)}) ` +
      `rotateX(${game.rotX.toFixed(2)}deg) ` +
      `rotateY(${game.rotY.toFixed(2)}deg)`;
  }

  function screenToWorld(clientX, clientY) {
    const rect = dom.stageViewport.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const sx = clientX - rect.left - cx;
    const sy = clientY - rect.top - cy;

    const rx = (game.rotX * Math.PI) / 180;
    const ry = (game.rotY * Math.PI) / 180;
    const cosRx = Math.cos(rx);
    const sinRx = Math.sin(rx);
    const cosRy = Math.cos(ry);
    const sinRy = Math.sin(ry);
    const s = game.zoom;
    const d = PERSPECTIVE_D;
    const tx = game.panX;
    const ty = game.panY;

    const a11 = d * s * cosRy - sx * sinRy * cosRx;
    const a12 = sx * sinRx;
    const b1 = d * (sx - tx);

    const a21 = d * s * sinRy * sinRx - sy * sinRy * cosRx;
    const a22 = d * s * cosRx + sy * sinRx;
    const b2 = d * (sy - ty);

    const det = a11 * a22 - a12 * a21;
    let u;
    let v;
    if (Math.abs(det) < 1e-6) {
      u = (sx - tx) / s;
      v = (sy - ty) / s;
    } else {
      u = (b1 * a22 - a12 * b2) / det;
      v = (a11 * b2 - b1 * a21) / det;
    }

    const canvasX = u + cx;
    const canvasY = v + cy;
    return {
      x: (canvasX - game.worldOffX) / game.worldScale,
      y: (canvasY - game.worldOffY) / game.worldScale
    };
  }

  function clampPan() {
    const maxPanX = Math.max(24, (game.zoom - 1) * game.canvasW * 0.48 + 18);
    const maxPanY = Math.max(24, (game.zoom - 1) * game.canvasH * 0.48 + 18);
    game.panX = clamp(game.panX, -maxPanX, maxPanX);
    game.panY = clamp(game.panY, -maxPanY, maxPanY);
  }

  /* ==================== Gameplay Interaction & Squeeze Logic ==================== */

  function findBestTargetAt(wx, wy, tool) {
    let best = null;
    let bestDist = Infinity;
    const precisionFactor = 0.88 + (tool.effPrecision / 100) * 0.42; // 0.88 .. 1.30
    const reachMul = tool.effRange * precisionFactor;

    for (let i = 0; i < game.targets.length; i++) {
      const target = game.targets[i];
      if (target.cleared) continue;
      const dist = Math.hypot(wx - target.x, wy - target.y);
      const hitRadius = target.radius * 1.35 * reachMul + 7;
      if (dist <= hitRadius && dist < bestDist) {
        best = target;
        bestDist = dist;
      }
    }
    return { target: best, dist: bestDist };
  }

  function triggerSqueezeAt(wx, wy, forcedTarget = null) {
    if (!game.active) return;

    const now = performance.now();
    const tr = t();
    const tool = getActiveTool();
    game.totalTaps++;

    let target = forcedTarget && !forcedTarget.cleared ? forcedTarget : null;
    let dist = 0;
    if (!target) {
      const found = findBestTargetAt(wx, wy, tool);
      target = found.target;
      dist = found.dist;
    } else {
      dist = Math.hypot(wx - target.x, wy - target.y);
    }

    // Check if missed (hit healthy skin)
    if (!target) {
      handleSkinMiss(wx, wy, tool);
      return;
    }

    // Precision check: low-precision tools on far outer edge have a tiny slip chance
    const perfectRadius = target.radius * (0.58 + (tool.effPrecision / 100) * 0.42);
    const isPerfect = dist <= perfectRadius;

    if (!isPerfect && tool.effPrecision < 70 && Math.random() < (70 - tool.effPrecision) * 0.004) {
      // Tool slipped onto edge skin
      target.broken = true;
      handleSkinMiss(wx, wy, tool, true);
      return;
    }

    // Valid Hit!
    game.hitTaps++;
    if (target.isHiddenBoss) {
      target.revealed = true;
    }

    // Combo window scales with tool speed (2.4s .. 4.4s)
    const comboWindow = 2400 + tool.effSpeed * 20;
    if (now > game.comboExpiresAt && game.combo > 0) {
      game.combo = 0;
    }
    game.combo++;
    if (game.combo > game.maxCombo) game.maxCombo = game.combo;
    game.comboExpiresAt = now + comboWindow;

    if (isPerfect) {
      game.perfectHits++;
    } else {
      game.goodHits++;
      // High harm + edge press can slightly nick delicate extractions
      if (tool.effHarm >= 72 && Math.random() < 0.28) {
        target.broken = true;
      }
    }

    // Apply squeeze progress (high speed + perfect can deal slightly faster progress on deeper targets)
    const bonusPress = isPerfect && tool.effSpeed >= 88 && target.pressesNeeded >= 3 && Math.random() < 0.35 ? 2 : 1;
    target.pressesDone = Math.min(target.pressesNeeded, target.pressesDone + bonusPress);
    target.squeezeAnim = 1.0;
    target.indentAnim = 1.0;

    // Area tools (high range) gently soften nearby targets
    if (tool.effRange >= 1.25) {
      for (let i = 0; i < game.targets.length; i++) {
        const other = game.targets[i];
        if (other !== target && !other.cleared && Math.hypot(other.x - target.x, other.y - target.y) < target.radius + other.radius + 26) {
          other.indentAnim = Math.max(other.indentAnim, 0.5);
        }
      }
    }

    // Spawn small squeeze particles
    spawnParticles(target.x, target.y, game.stageId, isPerfect ? 6 : 4, false);

    // Live points
    const hitPts = (isPerfect ? 95 : 55) + Math.min(game.combo, 20) * 10;
    game.liveScore += hitPts;

    if (target.pressesDone >= target.pressesNeeded) {
      popTarget(target, isPerfect, tool);
    } else {
      safeVibrate(isPerfect ? 12 : 8);
      addFloatingText(
        target.x,
        target.y - target.radius - 6,
        isPerfect ? `${tr.floating.perfect} +${hitPts}` : `${tr.floating.good} +${hitPts}`,
        isPerfect ? '#3F6D4A' : '#8C6226'
      );
    }

    renderGameUI();
  }

  function popTarget(target, isPerfect, tool) {
    const tr = t();
    target.cleared = true;
    game.totalExtractedCount++;

    if (target.mmLength > game.maxExtractedMm) {
      game.maxExtractedMm = target.mmLength;
    }

    // Intact extraction check: not broken & cleanly popped
    const isIntact = !target.broken && (isPerfect || tool.effPrecision >= 75);
    if (isIntact) {
      game.intactCount++;
    }

    // Burst particles count
    const baseBurst = target.isHiddenBoss
      ? randInt(38, 52)
      : game.stageId === 'zit'
        ? randInt(22, 36)
        : randInt(16, 28);
    const burstCount = baseBurst + target.depth * 3 + (isPerfect ? 6 : 0);
    if (burstCount > game.maxBurstParticles) {
      game.maxBurstParticles = burstCount;
    }

    spawnParticles(target.x, target.y, game.stageId, burstCount, true, target.isHiddenBoss);
    spawnExtrusion(target);

    if (target.isHiddenBoss) {
      game.hiddenFound = true;
      game.liveScore += 500;
      triggerShake(0.28, 6);
      safeVibrate([20, 30, 30]);
      addFloatingText(target.x, target.y - 24, tr.floating.hiddenPop, '#9B5B08', true);
    } else {
      game.regularCleared++;
      game.liveScore += 140 + target.depth * 30;
      triggerShake(0.14, game.stageId === 'zit' ? 4.5 : 2.6);
      safeVibrate(game.stageId === 'zit' ? 26 : 18);
      addFloatingText(target.x, target.y - 18, `${tr.floating.pop} ${target.mmLength}mm`, '#3A2E26', true);
    }

    checkCompletionState();
  }

  function handleSkinMiss(wx, wy, tool, isSlip = false) {
    const tr = t();
    game.missHits++;
    game.combo = 0;

    // Harm stat directly governs penalty & redness severity
    const penalty = Math.round(70 + tool.effHarm * 1.45);
    game.skinDamagePenalty += penalty;
    game.liveScore = Math.max(0, game.liveScore - penalty);

    // Leave inflamed red mark on skin for 6-11 seconds
    const duration = 6.0 + (tool.effHarm / 100) * 5.0;
    game.redMarks.push({
      x: wx,
      y: wy,
      radius: 16 + (tool.effHarm / 100) * 14,
      age: 0,
      duration,
      ringAge: 0
    });

    triggerShake(0.24, 5.5);
    safeVibrate([24, 28, 24]);

    addFloatingText(
      wx,
      wy - 14,
      `${isSlip ? tr.floating.slip : tr.floating.miss} -${penalty}`,
      '#B93129',
      true
    );

    // Show top warning banner
    dom.warnBanner.classList.remove('hidden');
    if (game.warnTimeout) clearTimeout(game.warnTimeout);
    game.warnTimeout = setTimeout(() => {
      dom.warnBanner.classList.add('hidden');
    }, 2000);

    renderGameUI();
  }

  function checkCompletionState() {
    if (game.regularCleared >= game.regularTotal) {
      if (game.hiddenFound) {
        // Everything including Hidden Mini-Boss is cleared -> auto finish!
        dom.clearHintBanner.classList.add('hidden');
        if (!game.autoFinishTimeout) {
          game.autoFinishTimeout = setTimeout(() => {
            finishStage();
          }, 950);
        }
      } else {
        // Regular targets all cleared; prompt user they can hunt hidden boss or finish now
        dom.clearHintBanner.classList.remove('hidden');
        dom.btnFinish.classList.add('pulse-highlight');
      }
    }
  }

  /* ==================== Particle, Extrusion & Floating FX ==================== */

  function spawnParticles(x, y, stageId, count, isPop, isBoss = false) {
    const palettes = {
      pore: ['#F2D675', '#E8BF52', '#FBF1C6', '#C99B3B'],
      ear: ['#7C4E2B', '#9D673A', '#5E391D', '#B67F48'],
      zit: ['#FFF9DF', '#F6E299', '#FFE8B6', '#E58E7B']
    };
    const colors = palettes[stageId] || palettes.pore;

    const toAdd = Math.min(count, 45);
    for (let i = 0; i < toAdd; i++) {
      if (game.particles.length >= MAX_PARTICLES) {
        game.particles.shift();
      }
      const angle = rand(0, Math.PI * 2);
      const speed = isPop ? rand(45, isBoss ? 220 : 165) : rand(25, 75);
      game.particles.push({
        x: x + rand(-4, 4),
        y: y + rand(-4, 4),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isPop ? rand(20, 70) : 15),
        r: isPop ? rand(2.2, isBoss ? 6.2 : 4.8) : rand(1.5, 3.1),
        color: pick(colors),
        life: 0,
        maxLife: isPop ? rand(0.45, 0.9) : rand(0.28, 0.5)
      });
    }
  }

  function spawnExtrusion(target) {
    game.extrusions.push({
      stageId: game.stageId,
      x: target.x,
      y: target.y,
      vx: rand(-42, 42),
      vy: rand(-145, -95),
      rot: target.angle,
      vRot: rand(-4.5, 4.5),
      size: target.radius,
      isBoss: target.isHiddenBoss,
      life: 0,
      maxLife: 0.95
    });
  }

  function addFloatingText(x, y, text, color, big = false) {
    game.floatingTexts.push({
      x: clamp(x, 58, WORLD_W - 58),
      y: clamp(y, 38, WORLD_H - 30),
      text,
      color,
      big,
      life: 0,
      maxLife: big ? 1.15 : 0.85
    });
  }

  function triggerShake(duration, mag) {
    game.shakeTime = Math.max(game.shakeTime, duration);
    game.shakeMag = Math.max(game.shakeMag, mag);
  }

  /* ==================== Pointer / Touch Gesture System ==================== */

  function cancelHoldSqueeze() {
    if (game.holdTimer) {
      clearTimeout(game.holdTimer);
      game.holdTimer = null;
    }
    if (game.holdRepeatTimer) {
      clearInterval(game.holdRepeatTimer);
      game.holdRepeatTimer = null;
    }
  }

  function getPinchMetrics() {
    const pts = Array.from(game.pointers.values());
    if (pts.length < 2) return null;
    const p1 = pts[0];
    const p2 = pts[1];
    return {
      dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
      midX: (p1.x + p2.x) / 2,
      midY: (p1.y + p2.y) / 2
    };
  }

  function onPointerDown(e) {
    if (!game.active) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

    e.preventDefault();
    try {
      dom.stageViewport.setPointerCapture(e.pointerId);
    } catch (_) {
      // Ignore pointer capture errors
    }

    game.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (game.pointers.size === 2) {
      cancelHoldSqueeze();
      game.gestureMode = 'pinch';
      const m = getPinchMetrics();
      game.pinchStartDist = Math.max(10, m.dist);
      game.pinchStartZoom = game.zoom;
      game.pinchLastMid = { x: m.midX, y: m.midY };
      return;
    }

    if (game.pointers.size === 1) {
      game.gestureMode = 'pending';
      const worldPt = screenToWorld(e.clientX, e.clientY);
      const tool = getActiveTool();
      const hit = findBestTargetAt(worldPt.x, worldPt.y, tool);

      game.downInfo = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        startTime: performance.now(),
        target: hit.target,
        worldX: worldPt.x,
        worldY: worldPt.y
      };

      // If pressing on a target, allow hold-to-squeeze after HOLD_DELAY_MS without moving
      if (hit.target) {
        cancelHoldSqueeze();
        game.holdTimer = setTimeout(() => {
          if (game.gestureMode === 'pending' && game.downInfo && game.downInfo.target && !game.downInfo.target.cleared) {
            game.gestureMode = 'hold';
            const activeT = getActiveTool();
            triggerSqueezeAt(game.downInfo.worldX, game.downInfo.worldY, game.downInfo.target);
            const intervalMs = Math.max(165, Math.round(410 - activeT.effSpeed * 2.1));
            game.holdRepeatTimer = setInterval(() => {
              if (!game.active || game.gestureMode !== 'hold' || !game.downInfo || !game.downInfo.target || game.downInfo.target.cleared) {
                cancelHoldSqueeze();
                return;
              }
              triggerSqueezeAt(game.downInfo.worldX, game.downInfo.worldY, game.downInfo.target);
            }, intervalMs);
          }
        }, HOLD_DELAY_MS);
      }
    }
  }

  function onPointerMove(e) {
    if (!game.active || !game.pointers.has(e.pointerId)) return;
    e.preventDefault();
    game.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (game.pointers.size >= 2 && game.gestureMode === 'pinch') {
      const m = getPinchMetrics();
      if (!m) return;
      const ratio = m.dist / game.pinchStartDist;
      game.zoom = clamp(game.pinchStartZoom * ratio, MIN_ZOOM, MAX_ZOOM);

      if (game.pinchLastMid) {
        game.panX += m.midX - game.pinchLastMid.x;
        game.panY += m.midY - game.pinchLastMid.y;
        clampPan();
      }
      game.pinchLastMid = { x: m.midX, y: m.midY };
      updateResetViewBtn();
      return;
    }

    if (game.pointers.size === 1 && game.downInfo && game.downInfo.pointerId === e.pointerId) {
      const dxTotal = e.clientX - game.downInfo.startX;
      const dyTotal = e.clientY - game.downInfo.startY;
      const moved = Math.hypot(dxTotal, dyTotal);

      if (game.gestureMode === 'pending' && moved > DRAG_THRESHOLD) {
        cancelHoldSqueeze();
        game.gestureMode = 'drag';
      }

      if (game.gestureMode === 'drag') {
        const dx = e.clientX - game.downInfo.lastX;
        const dy = e.clientY - game.downInfo.lastY;

        // 2.5D tilt rotation (±18deg) with velocity for inertia
        const rotStepY = dx * 0.16;
        const rotStepX = -dy * 0.16;
        game.rotY = clamp(game.rotY + rotStepY, -MAX_TILT, MAX_TILT);
        game.rotX = clamp(game.rotX + rotStepX, -MAX_TILT, MAX_TILT);
        game.velRotY = rotStepY * 14;
        game.velRotX = rotStepX * 14;

        // When zoomed in, also pan smoothly so corners & hidden mini-boss are easy to reach
        if (game.zoom > 1.04) {
          game.panX += dx * 0.85;
          game.panY += dy * 0.85;
          clampPan();
          updateResetViewBtn();
        }
      }

      game.downInfo.lastX = e.clientX;
      game.downInfo.lastY = e.clientY;
    }
  }

  function onPointerUp(e) {
    if (!game.pointers.has(e.pointerId)) return;
    game.pointers.delete(e.pointerId);

    if (game.gestureMode === 'pinch') {
      if (game.pointers.size < 2) {
        game.gestureMode = 'idle';
        game.pinchLastMid = null;
      }
      return;
    }

    cancelHoldSqueeze();

    if (game.gestureMode === 'pending' && game.downInfo && game.downInfo.pointerId === e.pointerId) {
      const elapsed = performance.now() - game.downInfo.startTime;
      const moved = Math.hypot(e.clientX - game.downInfo.startX, e.clientY - game.downInfo.startY);
      if (moved <= DRAG_THRESHOLD && elapsed < 500) {
        const worldPt = screenToWorld(e.clientX, e.clientY);
        triggerSqueezeAt(worldPt.x, worldPt.y);
      }
    }

    if (game.pointers.size === 0) {
      game.gestureMode = 'idle';
      game.downInfo = null;
    }
  }

  function onWheelZoom(e) {
    if (!game.active) return;
    e.preventDefault();
    const delta = -e.deltaY * 0.0014;
    game.zoom = clamp(game.zoom + delta, MIN_ZOOM, MAX_ZOOM);
    clampPan();
    updateResetViewBtn();
  }

  /* ==================== Canvas 2D Illustrated Skin & Targets ==================== */

  function drawAnatomyBase(c, stageId, isThumb = false) {
    if (stageId === 'pore') {
      // Illustrated Nose (Warm peach-beige studio lighting)
      c.save();
      // Subtle warm face backdrop
      const faceBg = c.createRadialGradient(200, 210, 20, 200, 220, 235);
      faceBg.addColorStop(0, '#F5DFC9');
      faceBg.addColorStop(0.65, '#E9C8AC');
      faceBg.addColorStop(1, '#DDB695');
      c.fillStyle = faceBg;
      c.fillRect(0, 0, WORLD_W, WORLD_H);

      // Soft cheek shadow under wings
      c.fillStyle = 'rgba(138, 86, 58, 0.14)';
      c.beginPath();
      c.ellipse(200, 326, 128, 52, 0, 0, Math.PI * 2);
      c.fill();

      // Left & Right nostril wings (alae)
      const wingGradL = c.createRadialGradient(126, 272, 10, 134, 286, 56);
      wingGradL.addColorStop(0, '#F7DEC8');
      wingGradL.addColorStop(0.75, '#E3B898');
      wingGradL.addColorStop(1, '#CE9B7A');
      c.fillStyle = wingGradL;
      c.beginPath();
      c.ellipse(130, 288, 52, 46, -0.22, 0, Math.PI * 2);
      c.fill();

      const wingGradR = c.createRadialGradient(274, 272, 10, 266, 286, 56);
      wingGradR.addColorStop(0, '#F7DEC8');
      wingGradR.addColorStop(0.75, '#E3B898');
      wingGradR.addColorStop(1, '#CE9B7A');
      c.fillStyle = wingGradR;
      c.beginPath();
      c.ellipse(270, 288, 52, 46, 0.22, 0, Math.PI * 2);
      c.fill();

      // Main nose bridge + rounded tip
      const bridgeGrad = c.createLinearGradient(118, 120, 282, 260);
      bridgeGrad.addColorStop(0, '#D7A484');
      bridgeGrad.addColorStop(0.32, '#F3D3B8');
      bridgeGrad.addColorStop(0.5, '#FBE6D3');
      bridgeGrad.addColorStop(0.68, '#F2D0B4');
      bridgeGrad.addColorStop(1, '#D39F7E');
      c.fillStyle = bridgeGrad;
      c.beginPath();
      c.moveTo(150, 56);
      c.quadraticCurveTo(142, 178, 122, 264);
      c.quadraticCurveTo(124, 344, 200, 352);
      c.quadraticCurveTo(276, 344, 278, 264);
      c.quadraticCurveTo(258, 178, 250, 56);
      c.closePath();
      c.fill();

      // Nose tip bulbous highlight
      const tipHi = c.createRadialGradient(196, 246, 8, 200, 262, 68);
      tipHi.addColorStop(0, 'rgba(255, 248, 240, 0.62)');
      tipHi.addColorStop(0.5, 'rgba(255, 236, 220, 0.22)');
      tipHi.addColorStop(1, 'rgba(255, 236, 220, 0)');
      c.fillStyle = tipHi;
      c.beginPath();
      c.ellipse(200, 258, 66, 62, 0, 0, Math.PI * 2);
      c.fill();

      // Nasal bridge glossy highlight
      c.fillStyle = 'rgba(255, 250, 244, 0.36)';
      c.beginPath();
      c.ellipse(198, 154, 15, 72, 0, 0, Math.PI * 2);
      c.fill();

      // Subtle illustrative contour strokes (creases & nostrils)
      c.strokeStyle = 'rgba(126, 77, 52, 0.36)';
      c.lineWidth = 3;
      c.lineCap = 'round';
      // Left wing crease
      c.beginPath();
      c.arc(132, 286, 48, Math.PI * 0.72, Math.PI * 1.42);
      c.stroke();
      // Right wing crease
      c.beginPath();
      c.arc(268, 286, 48, -Math.PI * 0.42, Math.PI * 0.28);
      c.stroke();

      // Nostril openings (soft dark brown ovals)
      c.fillStyle = 'rgba(92, 54, 38, 0.56)';
      c.beginPath();
      c.ellipse(152, 326, 24, 10, 0.25, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(248, 326, 24, 10, -0.25, 0, Math.PI * 2);
      c.fill();

      // Columella underside line
      c.strokeStyle = 'rgba(130, 80, 54, 0.35)';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(176, 344);
      c.quadraticCurveTo(200, 358, 224, 344);
      c.stroke();
      c.restore();
      return;
    }

    if (stageId === 'ear') {
      // Illustrated Outer Ear & Canal
      c.save();
      const bg = c.createRadialGradient(210, 215, 30, 200, 220, 250);
      bg.addColorStop(0, '#F1D5BC');
      bg.addColorStop(1, '#D8B394');
      c.fillStyle = bg;
      c.fillRect(0, 0, WORLD_W, WORLD_H);

      // Soft hair/shadow framing behind ear
      c.fillStyle = 'rgba(96, 68, 52, 0.16)';
      c.beginPath();
      c.ellipse(222, 226, 134, 174, -0.06, 0, Math.PI * 2);
      c.fill();

      // Outer ear silhouette (helix)
      const earGrad = c.createRadialGradient(195, 195, 25, 212, 220, 170);
      earGrad.addColorStop(0, '#F8DFC9');
      earGrad.addColorStop(0.65, '#E7BEA0');
      earGrad.addColorStop(1, '#CE9B7A');
      c.fillStyle = earGrad;
      c.beginPath();
      c.moveTo(132, 136);
      c.bezierCurveTo(148, 48, 294, 42, 322, 144);
      c.bezierCurveTo(342, 218, 294, 316, 252, 362);
      c.bezierCurveTo(212, 404, 136, 384, 134, 316);
      c.bezierCurveTo(134, 290, 122, 258, 114, 226);
      c.bezierCurveTo(106, 190, 120, 166, 132, 136);
      c.closePath();
      c.fill();

      c.strokeStyle = 'rgba(130, 82, 56, 0.42)';
      c.lineWidth = 3.5;
      c.stroke();

      // Inner helix recessed shadow
      c.fillStyle = 'rgba(165, 108, 76, 0.25)';
      c.beginPath();
      c.moveTo(152, 142);
      c.bezierCurveTo(166, 80, 274, 82, 292, 154);
      c.bezierCurveTo(306, 208, 272, 286, 234, 326);
      c.bezierCurveTo(202, 358, 152, 332, 150, 274);
      c.closePath();
      c.fill();

      // Antihelix cartilage ridge (bright warm highlight)
      c.strokeStyle = 'rgba(255, 241, 228, 0.65)';
      c.lineWidth = 18;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(186, 124);
      c.bezierCurveTo(256, 118, 274, 214, 228, 292);
      c.stroke();

      // Concha bowl (deep warm shadow leading to ear canal)
      const conchaGrad = c.createRadialGradient(184, 254, 10, 198, 244, 78);
      conchaGrad.addColorStop(0, '#6B422D');
      conchaGrad.addColorStop(0.42, '#A76E4E');
      conchaGrad.addColorStop(0.82, '#D39F7E');
      conchaGrad.addColorStop(1, 'rgba(211, 159, 126, 0)');
      c.fillStyle = conchaGrad;
      c.beginPath();
      c.ellipse(196, 246, 62, 74, -0.18, 0, Math.PI * 2);
      c.fill();

      // Ear canal dark tunnel opening
      c.fillStyle = 'rgba(68, 40, 27, 0.72)';
      c.beginPath();
      c.ellipse(178, 258, 24, 30, -0.25, 0, Math.PI * 2);
      c.fill();

      // Tragus flap on left side of canal
      c.fillStyle = '#F2D2B6';
      c.beginPath();
      c.ellipse(132, 246, 22, 30, 0.15, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(130, 82, 56, 0.36)';
      c.lineWidth = 2.5;
      c.stroke();

      // Rim specular highlight
      c.strokeStyle = 'rgba(255, 249, 242, 0.5)';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(228, 146, 76, -Math.PI * 0.72, -Math.PI * 0.12);
      c.stroke();

      c.restore();
      return;
    }

    // Stage C: Cheek & Chin
    c.save();
    const bg = c.createRadialGradient(195, 195, 30, 200, 230, 260);
    bg.addColorStop(0, '#FAE5D2');
    bg.addColorStop(0.62, '#ECC9AD');
    bg.addColorStop(1, '#D5AA8A');
    c.fillStyle = bg;
    c.fillRect(0, 0, WORLD_W, WORLD_H);

    // Subtle rosy cheek blush
    const blush = c.createRadialGradient(152, 168, 12, 152, 168, 118);
    blush.addColorStop(0, 'rgba(222, 128, 112, 0.24)');
    blush.addColorStop(1, 'rgba(222, 128, 112, 0)');
    c.fillStyle = blush;
    c.beginPath();
    c.arc(152, 168, 118, 0, Math.PI * 2);
    c.fill();

    // Chin rounded volume highlight
    const chinHi = c.createRadialGradient(204, 314, 12, 204, 322, 92);
    chinHi.addColorStop(0, 'rgba(255, 248, 240, 0.45)');
    chinHi.addColorStop(1, 'rgba(255, 248, 240, 0)');
    c.fillStyle = chinHi;
    c.beginPath();
    c.ellipse(204, 322, 90, 62, 0, 0, Math.PI * 2);
    c.fill();

    // Subtle illustrated mouth corner & jawline contour
    c.strokeStyle = 'rgba(138, 86, 62, 0.32)';
    c.lineWidth = 3;
    c.lineCap = 'round';
    // Jawline sweep
    c.beginPath();
    c.moveTo(54, 248);
    c.quadraticCurveTo(96, 384, 206, 398);
    c.quadraticCurveTo(314, 386, 352, 250);
    c.stroke();

    if (!isThumb) {
      // Gentle lower-lip hint at top-center
      c.strokeStyle = 'rgba(176, 102, 86, 0.38)';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(156, 70);
      c.quadraticCurveTo(200, 84, 244, 70);
      c.stroke();

      // Chin dimple shadow
      c.strokeStyle = 'rgba(138, 86, 62, 0.18)';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(174, 278);
      c.quadraticCurveTo(200, 286, 226, 278);
      c.stroke();
    }

    c.restore();
  }

  function drawPoreMarker(c, x, y, radius, emerge, isHidden, isRevealed = true) {
    c.save();
    c.translate(x, y);

    const alpha = isHidden && !isRevealed ? 0.56 : 1.0;
    c.globalAlpha = alpha;

    // Slight skin rim / pore opening
    const rim = c.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius * 1.25);
    rim.addColorStop(0, 'rgba(110, 66, 44, 0.45)');
    rim.addColorStop(0.65, 'rgba(180, 122, 92, 0.25)');
    rim.addColorStop(1, 'rgba(180, 122, 92, 0)');
    c.fillStyle = rim;
    c.beginPath();
    c.arc(0, 0, radius * 1.25, 0, Math.PI * 2);
    c.fill();

    // Emerging yellow sebum filament as player squeezes
    if (emerge > 0.05) {
      const len = radius * (0.9 + emerge * 2.1);
      c.save();
      c.strokeStyle = '#E8C55A';
      c.lineWidth = Math.max(3.5, radius * 0.55);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(radius * 0.55 * emerge, -len * 0.5, -radius * 0.25 * emerge, -len);
      c.stroke();

      // Highlight stripe on filament
      c.strokeStyle = '#FDF2BF';
      c.lineWidth = Math.max(1.5, radius * 0.2);
      c.beginPath();
      c.moveTo(-1, -2);
      c.quadraticCurveTo(radius * 0.42 * emerge, -len * 0.5, -radius * 0.22 * emerge, -len * 0.92);
      c.stroke();
      c.restore();
    }

    // Blackhead / oxidized tip plug
    const tipY = -radius * emerge * 1.65;
    const plugGrad = c.createRadialGradient(-radius * 0.15, tipY - radius * 0.15, 1, 0, tipY, radius * 0.72);
    plugGrad.addColorStop(0, isHidden ? '#4B3624' : '#6A5338');
    plugGrad.addColorStop(0.55, isHidden ? '#271A11' : '#3C2D20');
    plugGrad.addColorStop(1, '#221811');
    c.fillStyle = plugGrad;
    c.beginPath();
    c.ellipse(0, tipY, radius * 0.58, radius * 0.52, 0, 0, Math.PI * 2);
    c.fill();

    // Tiny glossy oil dot
    c.fillStyle = 'rgba(255, 245, 222, 0.55)';
    c.beginPath();
    c.arc(-radius * 0.18, tipY - radius * 0.16, Math.max(1.2, radius * 0.14), 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  function drawEarWaxMarker(c, x, y, radius, emerge, seed, isHidden, isRevealed = true) {
    c.save();
    c.translate(x, y);
    c.globalAlpha = isHidden && !isRevealed ? 0.58 : 1.0;

    // Lift chunk upward as user scoops/squeezes
    const liftY = -emerge * radius * 0.9;
    const scale = 1 + emerge * 0.18;
    c.translate(0, liftY);
    c.scale(scale, scale);

    // Shadow underneath chunk
    c.fillStyle = 'rgba(64, 38, 22, 0.34)';
    c.beginPath();
    c.ellipse(2, 4 + emerge * 5, radius * 0.85, radius * 0.62, 0.2, 0, Math.PI * 2);
    c.fill();

    // Irregular faceted dark-amber earwax chunk
    const waxGrad = c.createRadialGradient(-radius * 0.25, -radius * 0.25, 2, 0, 0, radius);
    waxGrad.addColorStop(0, isHidden ? '#A8672B' : '#B97837');
    waxGrad.addColorStop(0.55, isHidden ? '#6F3C18' : '#834B20');
    waxGrad.addColorStop(1, '#4C2810');
    c.fillStyle = waxGrad;

    c.beginPath();
    const lobes = 7;
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const wobble = 0.72 + Math.sin(a * 3 + seed) * 0.18 + Math.cos(a * 2 - seed) * 0.1;
      const px = Math.cos(a) * radius * wobble;
      const py = Math.sin(a) * radius * wobble * 0.85;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();

    // Waxy sheen highlight
    c.fillStyle = 'rgba(252, 220, 168, 0.36)';
    c.beginPath();
    c.ellipse(-radius * 0.22, -radius * 0.2, radius * 0.28, radius * 0.16, -0.4, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  function drawZitMarker(c, x, y, radius, emerge, isHidden, isRevealed = true) {
    c.save();
    c.translate(x, y);
    c.globalAlpha = isHidden && !isRevealed ? 0.62 : 1.0;

    // Swells slightly as pressure builds!
    const swell = 1 + emerge * 0.22;
    c.scale(swell, swell);

    // Outer inflamed reddish halo (illustrated, not gory)
    const halo = c.createRadialGradient(0, 0, radius * 0.25, 0, 0, radius * 1.45);
    halo.addColorStop(0, isHidden ? 'rgba(196, 66, 56, 0.85)' : 'rgba(208, 86, 72, 0.82)');
    halo.addColorStop(0.55, 'rgba(218, 116, 98, 0.45)');
    halo.addColorStop(1, 'rgba(218, 116, 98, 0)');
    c.fillStyle = halo;
    c.beginPath();
    c.arc(0, 0, radius * 1.45, 0, Math.PI * 2);
    c.fill();

    // Raised pustule dome
    const domeGrad = c.createRadialGradient(-radius * 0.25, -radius * 0.25, 2, 0, 0, radius * 0.9);
    domeGrad.addColorStop(0, '#E98D7B');
    domeGrad.addColorStop(0.6, '#C95A4B');
    domeGrad.addColorStop(1, '#9E4036');
    c.fillStyle = domeGrad;
    c.beginPath();
    c.arc(0, 0, radius * 0.86, 0, Math.PI * 2);
    c.fill();

    // Creamy yellow-white head in center (grows brighter as it nears pop)
    const headR = radius * (0.34 + emerge * 0.22);
    const headGrad = c.createRadialGradient(-headR * 0.2, -headR * 0.2, 1, 0, 0, headR);
    headGrad.addColorStop(0, '#FFFDF2');
    headGrad.addColorStop(0.65, '#F6E29C');
    headGrad.addColorStop(1, '#E2BE68');
    c.fillStyle = headGrad;
    c.beginPath();
    c.arc(0, 0, headR, 0, Math.PI * 2);
    c.fill();

    // Glossy cartoon highlight
    c.fillStyle = 'rgba(255, 255, 255, 0.65)';
    c.beginPath();
    c.ellipse(-radius * 0.28, -radius * 0.3, radius * 0.22, radius * 0.12, -0.5, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  function drawTarget(c, target, timeSec) {
    if (target.cleared) {
      // Clean empty pore / calmed skin dimple
      c.save();
      c.fillStyle = game.stageId === 'zit' ? 'rgba(212, 134, 118, 0.22)' : 'rgba(130, 88, 62, 0.18)';
      c.beginPath();
      c.arc(target.x, target.y, target.radius * 0.42, 0, Math.PI * 2);
      c.fill();
      c.restore();
      return;
    }

    const emerge = target.pressesDone / target.pressesNeeded;
    const sq = target.squeezeAnim;

    // Skin indentation ring during squeeze
    if (target.indentAnim > 0.01) {
      c.save();
      c.strokeStyle = `rgba(128, 76, 52, ${(target.indentAnim * 0.42).toFixed(3)})`;
      c.lineWidth = 3 + target.indentAnim * 3;
      c.beginPath();
      c.arc(target.x, target.y, target.radius * (1.28 - target.indentAnim * 0.24), 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    c.save();
    // Squash-and-stretch deformation on press
    const sx = 1 + Math.sin(sq * Math.PI) * 0.22;
    const sy = 1 - Math.sin(sq * Math.PI) * 0.18;
    c.translate(target.x, target.y);
    c.scale(sx, sy);
    c.translate(-target.x, -target.y);

    if (game.stageId === 'pore') {
      drawPoreMarker(c, target.x, target.y, target.radius, emerge, target.isHiddenBoss, target.revealed);
    } else if (game.stageId === 'ear') {
      drawEarWaxMarker(c, target.x, target.y, target.radius, emerge, target.seed, target.isHiddenBoss, target.revealed);
    } else {
      drawZitMarker(c, target.x, target.y, target.radius, emerge, target.isHiddenBoss, target.revealed);
    }
    c.restore();

    // Subtle shimmer hint on hidden boss when zoomed in or tilted so observant players can spot it
    if (target.isHiddenBoss && !target.revealed) {
      const inspectBoost = (game.zoom - 1) * 0.65 + (Math.abs(game.rotX) + Math.abs(game.rotY)) / 42;
      if (inspectBoost > 0.14) {
        const pulse = 0.22 + 0.18 * Math.sin(timeSec * 4.5);
        c.save();
        c.strokeStyle = `rgba(218, 158, 52, ${(pulse * clamp(inspectBoost, 0, 1)).toFixed(3)})`;
        c.lineWidth = 2;
        c.setLineDash([4, 4]);
        c.beginPath();
        c.arc(target.x, target.y, target.radius + 5, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
    }

    // Progress ring for partially pressed targets or revealed hidden boss
    if (target.pressesDone > 0 || (target.isHiddenBoss && target.revealed)) {
      const ringR = target.radius + 6;
      c.save();
      c.strokeStyle = 'rgba(58, 46, 38, 0.22)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(target.x, target.y, ringR, 0, Math.PI * 2);
      c.stroke();

      c.strokeStyle = target.isHiddenBoss ? '#C28329' : '#4E7858';
      c.lineWidth = 3.2;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(target.x, target.y, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * emerge);
      c.stroke();
      c.restore();
    }
  }

  function renderFrame(dt, now) {
    // 1. Update elapsed time & combo timeout
    game.elapsedSec = (now - game.startTime) / 1000;
    dom.hudTimer.textContent = formatTime(game.elapsedSec);

    if (game.combo > 0 && now > game.comboExpiresAt) {
      game.combo = 0;
      dom.hudComboPill.textContent = t().comboLabel(0);
    }

    // 2. Update 2.5D tilt physics (inertia + spring back to 0 when not dragging)
    if (game.gestureMode !== 'drag') {
      const springK = 16;
      const damp = Math.exp(-7.5 * dt);
      game.velRotX += -game.rotX * springK * dt;
      game.velRotY += -game.rotY * springK * dt;
      game.velRotX *= damp;
      game.velRotY *= damp;
      game.rotX = clamp(game.rotX + game.velRotX * dt, -MAX_TILT, MAX_TILT);
      game.rotY = clamp(game.rotY + game.velRotY * dt, -MAX_TILT, MAX_TILT);
      if (Math.abs(game.rotX) < 0.04 && Math.abs(game.velRotX) < 0.04) {
        game.rotX = 0;
        game.velRotX = 0;
      }
      if (Math.abs(game.rotY) < 0.04 && Math.abs(game.velRotY) < 0.04) {
        game.rotY = 0;
        game.velRotY = 0;
      }
    }

    if (game.shakeTime > 0) {
      game.shakeTime = Math.max(0, game.shakeTime - dt);
    }

    apply3DTransform();

    // 3. Update target squeeze animations
    const animSpeed = 3.2 + (getActiveTool().effSpeed / 100) * 3.0;
    for (let i = 0; i < game.targets.length; i++) {
      const tg = game.targets[i];
      if (tg.squeezeAnim > 0) tg.squeezeAnim = Math.max(0, tg.squeezeAnim - dt * animSpeed);
      if (tg.indentAnim > 0) tg.indentAnim = Math.max(0, tg.indentAnim - dt * 2.6);
    }

    // 4. Update red marks
    for (let i = game.redMarks.length - 1; i >= 0; i--) {
      const rm = game.redMarks[i];
      rm.age += dt;
      rm.ringAge += dt;
      if (rm.age >= rm.duration) {
        game.redMarks.splice(i, 1);
      }
    }

    // 5. Update particles
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const p = game.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        game.particles.splice(i, 1);
        continue;
      }
      p.vy += 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // 6. Update extrusions
    for (let i = game.extrusions.length - 1; i >= 0; i--) {
      const ex = game.extrusions[i];
      ex.life += dt;
      if (ex.life >= ex.maxLife) {
        game.extrusions.splice(i, 1);
        continue;
      }
      ex.vy += 340 * dt;
      ex.x += ex.vx * dt;
      ex.y += ex.vy * dt;
      ex.rot += ex.vRot * dt;
    }

    // 7. Update floating texts
    for (let i = game.floatingTexts.length - 1; i >= 0; i--) {
      const ft = game.floatingTexts[i];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        game.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 32 * dt;
    }

    // ==================== Render Canvas ====================
    ctx.clearRect(0, 0, game.canvasW, game.canvasH);
    ctx.save();
    ctx.translate(game.worldOffX, game.worldOffY);
    ctx.scale(game.worldScale, game.worldScale);

    // Skin illustration base
    drawAnatomyBase(ctx, game.stageId, false);

    // Subtle natural skin pore stippling
    ctx.fillStyle = 'rgba(130, 82, 54, 0.12)';
    for (let i = 0; i < game.skinNoise.length; i++) {
      const d = game.skinNoise[i];
      ctx.globalAlpha = d.alpha;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Redness marks from skin misses
    for (let i = 0; i < game.redMarks.length; i++) {
      const rm = game.redMarks[i];
      const fade = 1 - rm.age / rm.duration;
      const grad = ctx.createRadialGradient(rm.x, rm.y, 2, rm.x, rm.y, rm.radius);
      grad.addColorStop(0, `rgba(205, 58, 48, ${(0.48 * fade).toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(218, 86, 72, ${(0.24 * fade).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(218, 86, 72, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(rm.x, rm.y, rm.radius, 0, Math.PI * 2);
      ctx.fill();

      // Expanding red alert ring right after miss
      if (rm.ringAge < 0.65) {
        const p = rm.ringAge / 0.65;
        ctx.strokeStyle = `rgba(197, 61, 52, ${(1 - p).toFixed(3)})`;
        ctx.lineWidth = 3 * (1 - p) + 1;
        ctx.beginPath();
        ctx.arc(rm.x, rm.y, rm.radius * (0.5 + p * 1.15), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Draw all targets
    const timeSec = now / 1000;
    for (let i = 0; i < game.targets.length; i++) {
      drawTarget(ctx, game.targets[i], timeSec);
    }

    // Draw flying extracted hero objects (curled sebum worm / wax chunk / zit burst blob)
    for (let i = 0; i < game.extrusions.length; i++) {
      const ex = game.extrusions[i];
      const alpha = clamp(1 - ex.life / ex.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ex.x, ex.y);
      ctx.rotate(ex.rot);

      if (ex.stageId === 'pore') {
        const len = ex.size * (ex.isBoss ? 2.4 : 1.75);
        ctx.strokeStyle = '#E8C24E';
        ctx.lineWidth = Math.max(4, ex.size * 0.42);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.45, 0);
        ctx.bezierCurveTo(-len * 0.1, -ex.size * 0.7, len * 0.15, ex.size * 0.6, len * 0.5, -ex.size * 0.2);
        ctx.stroke();

        // Dark tip
        ctx.fillStyle = '#3B2C1F';
        ctx.beginPath();
        ctx.arc(-len * 0.45, 0, ex.size * 0.26, 0, Math.PI * 2);
        ctx.fill();
      } else if (ex.stageId === 'ear') {
        ctx.fillStyle = '#7A451E';
        ctx.beginPath();
        ctx.ellipse(0, 0, ex.size * 0.78, ex.size * 0.55, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#B87738';
        ctx.beginPath();
        ctx.ellipse(-ex.size * 0.16, -ex.size * 0.1, ex.size * 0.34, ex.size * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#FFF7D6';
        ctx.beginPath();
        ctx.arc(0, 0, ex.size * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#E8C872';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw particles
    for (let i = 0; i < game.particles.length; i++) {
      const p = game.particles[i];
      const alpha = clamp(1 - p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.55 + 0.45 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Subtle 2.5D specular light sweep responding to tilt angle
    const lightX = WORLD_W * 0.5 + game.rotY * 7;
    const lightY = WORLD_H * 0.42 - game.rotX * 7;
    const sheen = ctx.createRadialGradient(lightX, lightY, 10, lightX, lightY, 210);
    sheen.addColorStop(0, 'rgba(255, 250, 240, 0.14)');
    sheen.addColorStop(1, 'rgba(255, 250, 240, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Draw floating feedback text
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < game.floatingTexts.length; i++) {
      const ft = game.floatingTexts[i];
      const alpha = clamp(1 - ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = ft.big ? '800 17px "Noto Sans TC", sans-serif' : '700 14px "Noto Sans TC", sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(250, 246, 238, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  function startGameLoop() {
    stopGameLoop();
    game.lastFrameTs = performance.now();
    const tick = (now) => {
      if (!game.active) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - game.lastFrameTs) / 1000));
      game.lastFrameTs = now;
      renderFrame(dt, now);
      game.rafId = requestAnimationFrame(tick);
    };
    game.rafId = requestAnimationFrame(tick);
  }

  function stopGameLoop() {
    if (game.rafId) {
      cancelAnimationFrame(game.rafId);
      game.rafId = null;
    }
  }

  /* ==================== Finish Stage & 14-Item Telemetry Calculation ==================== */

  function computeResultReport() {
    const elapsedSec = Math.max(1, game.elapsedSec);
    const totalCleared = game.totalExtractedCount;
    const regularCleared = game.regularCleared;
    const regularTotal = Math.max(1, game.regularTotal);
    const missedRegular = Math.max(0, regularTotal - regularCleared);
    const cleanRate = regularCleared / regularTotal;
    const cleanPct = Math.round(cleanRate * 100);

    const accuracy = game.totalTaps > 0 ? game.hitTaps / game.totalTaps : 0;
    const accuracyPct = Math.round(accuracy * 100);
    const cpm = totalCleared / Math.max(elapsedSec / 60, 0.12);

    // 14 genuinely calculated metrics
    const scoreLongest = Math.round(game.maxExtractedMm * 45);
    const scoreIntact = game.intactCount * 110;
    const scoreBestPop = game.maxBurstParticles * 15;
    const scoreMaxCombo = game.maxCombo * 55;
    const scoreZeroMiss = game.missHits === 0 && totalCleared > 0 ? Math.round(400 + 600 * cleanRate) : 0;
    const scoreSkinDamage = -game.skinDamagePenalty;
    const scoreHandSpeed = totalCleared > 0 ? Math.min(1000, Math.round(cpm * 24)) : 0;
    const scorePrecision = Math.round(accuracy * 900);
    const scoreMissedTargets = missedRegular * -180;
    const scoreHiddenBoss = game.hiddenFound ? 500 : 0;
    const scoreToolMastery = totalCleared > 0
      ? Math.min(850, game.perfectHits * 36 + game.toolsUsedSet.size * 110)
      : 0;
    const scoreCleanliness = Math.round(cleanRate * 1400);

    const zeroMissFactor = game.missHits === 0 && totalCleared > 0 ? 1 : Math.max(0, 1 - game.missHits * 0.18);
    const comboFactor = Math.min(1, game.maxCombo / Math.max(8, regularTotal));
    const healingIndex = totalCleared > 0
      ? clamp(Math.round(cleanRate * 55 + zeroMissFactor * 25 + comboFactor * 20), 0, 100)
      : 0;
    const scoreHealing = Math.round(healingIndex * 9);

    const intactRate = totalCleared > 0 ? game.intactCount / totalCleared : 0;
    const ocdIndex = totalCleared > 0
      ? clamp(
        Math.round(cleanRate * 56 + zeroMissFactor * 22 + intactRate * 14 + (game.hiddenFound ? 8 : 0)),
        0,
        100
      )
      : 0;
    const scoreOcd = Math.round(ocdIndex * 9);

    const items = [
      { key: 'longest', score: scoreLongest, args: [game.maxExtractedMm] },
      { key: 'intact', score: scoreIntact, args: [game.intactCount, totalCleared] },
      { key: 'bestPop', score: scoreBestPop, args: [game.maxBurstParticles] },
      { key: 'maxCombo', score: scoreMaxCombo, args: [game.maxCombo] },
      { key: 'zeroMiss', score: scoreZeroMiss, args: [game.missHits, totalCleared] },
      { key: 'skinDamage', score: scoreSkinDamage, args: [game.missHits] },
      { key: 'handSpeed', score: scoreHandSpeed, args: [cpm] },
      { key: 'precision', score: scorePrecision, args: [accuracyPct, game.hitTaps, game.totalTaps] },
      { key: 'missedTargets', score: scoreMissedTargets, args: [missedRegular] },
      { key: 'hiddenBoss', score: scoreHiddenBoss, args: [game.hiddenFound, game.hiddenSpotKey] },
      { key: 'toolMastery', score: scoreToolMastery, args: [game.toolsUsedSet.size, game.perfectHits] },
      { key: 'cleanliness', score: scoreCleanliness, args: [cleanPct, regularCleared, regularTotal] },
      { key: 'healing', score: scoreHealing, args: [healingIndex] },
      { key: 'ocd', score: scoreOcd, args: [ocdIndex] }
    ];

    if (game.isBossStage) {
      const bossBonus = totalCleared > 0 ? Math.round(350 + cleanRate * 450) : 0;
      items.push({ key: 'bossBonus', score: bossBonus, args: [] });
    }

    const rawSum = items.reduce((acc, it) => acc + it.score, 0);
    const totalScore = Math.max(0, rawSum);
    const grade = getGrade(totalScore);
    const timestamp = Date.now();
    const recordId = `${timestamp}_${Math.floor(Math.random() * 10000)}`;

    const entry = {
      id: recordId,
      score: totalScore,
      grade,
      cleared: totalCleared,
      total: regularTotal,
      timeSec: Math.round(elapsedSec),
      date: formatDate(timestamp),
      isBoss: game.isBossStage
    };

    const leaderboard = saveScoreToLeaderboard(game.stageId, entry);

    return {
      recordId,
      stageId: game.stageId,
      difficulty: game.difficulty,
      isBossStage: game.isBossStage,
      date: entry.date,
      totalScore,
      grade,
      totalCleared,
      maxExtractedMm: game.maxExtractedMm,
      elapsedSec,
      hiddenFound: game.hiddenFound,
      hiddenSpotKey: game.hiddenSpotKey,
      items,
      leaderboard
    };
  }

  function finishStage() {
    if (!game.active) return;
    game.active = false;
    clearTimers();
    stopGameLoop();

    lastResultData = computeResultReport();
    showScreen('result');
    renderResultScreen();
  }

  function renderResultScreen() {
    if (!lastResultData) return;
    const r = lastResultData;
    const tr = t();
    const st = tr.stages[r.stageId];
    const spotLabel = tr.spots[r.hiddenSpotKey] || r.hiddenSpotKey;

    dom.txtBack.textContent = tr.back;
    dom.btnLang.textContent = tr.langToggle;

    dom.resStageBadge.textContent = `${st.shortName} • ${tr.diff[r.difficulty]}`;
    dom.resBossBadge.textContent = tr.bossBadge;
    dom.resBossBadge.classList.toggle('hidden', !r.isBossStage);
    dom.resDate.textContent = r.date;

    dom.txtResGradeLabel.textContent = tr.result.gradeLabel;
    dom.resGrade.textContent = r.grade;
    dom.resGrade.className = `poster-grade grade-${r.grade}`;
    dom.txtResTotalLabel.textContent = tr.result.totalLabel;
    dom.resTotalScore.textContent = formatNumber(r.totalScore);
    dom.txtResGradeRule.textContent = tr.result.gradeRule;

    dom.txtKpiCount.textContent = tr.result.kpiCount;
    dom.resKpiCount.textContent = `${r.totalCleared} ${st.unit}`;
    dom.txtKpiLongest.textContent = tr.result.kpiLongest;
    dom.resKpiLongest.textContent = `${r.maxExtractedMm.toFixed(1)} mm`;
    dom.txtKpiTime.textContent = tr.result.kpiTime;
    dom.resKpiTime.textContent = formatTime(r.elapsedSec);

    // Hidden Mini-Boss callout
    dom.resHiddenCard.classList.toggle('found', r.hiddenFound);
    dom.resHiddenIcon.textContent = r.hiddenFound ? '👑' : '🔍';
    dom.resHiddenTitle.textContent = tr.result.hiddenTitle(st.hiddenName);
    dom.resHiddenDesc.textContent = r.hiddenFound
      ? tr.result.hiddenFoundDesc(spotLabel)
      : tr.result.hiddenMissedDesc(spotLabel);

    // 14+ Breakdown List
    dom.txtResBreakdownTitle.textContent = tr.result.breakdownTitle;
    dom.txtResBreakdownSub.textContent = tr.result.breakdownSub(r.items.length);
    dom.resBreakdownList.innerHTML = '';

    r.items.forEach((item) => {
      const def = tr.result.items[item.key];
      const args = item.key === 'hiddenBoss'
        ? [item.args[0], spotLabel]
        : item.args;

      const li = document.createElement('li');
      li.className = 'breakdown-item';
      const cls = item.score > 0 ? 'pos' : item.score < 0 ? 'neg' : 'zero';
      const sign = item.score > 0 ? '+' : '';

      li.innerHTML = `
        <div class="breakdown-left">
          <div class="breakdown-name">${def.title}</div>
          <div class="breakdown-note">${def.note(...args)}</div>
        </div>
        <div class="breakdown-score ${cls}">${sign}${formatNumber(item.score)}</div>
      `;
      dom.resBreakdownList.appendChild(li);
    });

    // Leaderboard Top 5
    dom.txtResLbTitle.textContent = tr.result.lbTitle;
    dom.txtResLbSub.textContent = tr.result.lbSub;
    dom.resLbList.innerHTML = '';

    if (!r.leaderboard || r.leaderboard.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'lb-row';
      empty.textContent = tr.result.lbEmpty;
      dom.resLbList.appendChild(empty);
    } else {
      r.leaderboard.forEach((row, idx) => {
        const li = document.createElement('li');
        li.className = 'lb-row' + (row.id === r.recordId ? ' is-current' : '');
        li.innerHTML = `
          <span class="lb-rank">${idx + 1}</span>
          <div class="lb-main">
            <span class="lb-score">${formatNumber(row.score)}</span>
            <span class="lb-grade-chip">${row.grade}</span>
            ${row.isBoss ? '<span aria-label="Boss">👑</span>' : ''}
          </div>
          <span class="lb-date">${row.date}</span>
        `;
        dom.resLbList.appendChild(li);
      });
    }

    dom.btnPlayAgain.textContent = tr.result.playAgain;
    dom.btnToMenu.textContent = tr.result.toMenu;
  }

  /* ==================== Language Switch & Event Wiring ==================== */

  function toggleLanguage() {
    currentLang = currentLang === 'zh' ? 'en' : 'zh';
    storageSet(LANG_KEY, currentLang);
    document.documentElement.lang = currentLang === 'zh' ? 'zh-Hant' : 'en';

    if (currentScreen === 'menu') {
      renderMenu();
    } else if (currentScreen === 'game') {
      renderGameUI();
      renderToolbar();
    } else if (currentScreen === 'result') {
      renderResultScreen();
    }
  }

  function goToMenu() {
    game.active = false;
    clearTimers();
    stopGameLoop();
    showScreen('menu');
    renderMenu();
  }

  function initEvents() {
    dom.btnLang.addEventListener('click', toggleLanguage);
    dom.btnBack.addEventListener('click', goToMenu);
    dom.btnFinish.addEventListener('click', finishStage);
    dom.btnResetView.addEventListener('click', () => resetView(false));
    dom.btnPlayAgain.addEventListener('click', () => {
      if (lastResultData) {
        startStage(lastResultData.stageId);
      } else {
        goToMenu();
      }
    });
    dom.btnToMenu.addEventListener('click', goToMenu);

    // 2.5D Viewport Pointer & Zoom Events
    dom.stageViewport.addEventListener('pointerdown', onPointerDown, { passive: false });
    dom.stageViewport.addEventListener('pointermove', onPointerMove, { passive: false });
    dom.stageViewport.addEventListener('pointerup', onPointerUp);
    dom.stageViewport.addEventListener('pointercancel', onPointerUp);
    dom.stageViewport.addEventListener('wheel', onWheelZoom, { passive: false });

    // Prevent accidental double-tap zoom on iOS Safari
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 280) {
        if (e.target.closest && e.target.closest('.stage-viewport')) {
          e.preventDefault();
        }
      }
      lastTouchEnd = now;
    }, { passive: false });

    window.addEventListener('resize', () => {
      if (currentScreen === 'game') {
        resizeCanvas();
        clampPan();
      }
    });
  }

  /* ==================== Bootstrap ==================== */

  document.documentElement.lang = currentLang === 'zh' ? 'zh-Hant' : 'en';
  initEvents();
  showScreen('menu');
  renderMenu();
})();
