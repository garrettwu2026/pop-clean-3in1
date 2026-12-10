/* ==========================================================================
   毛孔清潔所 v2 / Pore Clean 3-in-1 (v2)
   Zero-dependency vanilla JS + Canvas 2D + CSS 3D 2.5D + WebAudio Synth
   ========================================================================== */

(() => {
  'use strict';

  /* ==================== Constants & Storage ==================== */

  const STORAGE_PREFIX = 'popClean3in1_';
  const LANG_KEY = STORAGE_PREFIX + 'lang';
  const LB_KEY_PREFIX = STORAGE_PREFIX + 'lb_';
  const ALBUM_KEY = STORAGE_PREFIX + 'album';
  const SETTINGS_KEY = STORAGE_PREFIX + 'settings';

  const WORLD_W = 400;
  const WORLD_H = 440;
  const PERSPECTIVE_D = 900;
  const MAX_TILT = 24;
  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 2.0;
  const MAX_PARTICLES = 220;
  const MAX_ALBUM = 12;
  const BOSS_STAGE_CHANCE = 0.18;

  // Core Hold-and-Pull State Machine Constants
  const HOLD_MIN_MS = 400;           // 0.4s minimum hold to emerge
  const HOLD_MAX_MS = 1200;          // 1.2s maximum hold for deep/hard targets
  const TAP_MOVE_LIMIT_PX = 12;      // movement threshold to classify simple tap
  const PULL_START_DIST = 7;         // world px movement after emerge to enter 'pulling'
  const PULL_EXTRACT_DIST = 44;      // world px outward pull to extract completely
  const PULL_MAX_SPEED = 420;        // base max pull speed (world px/sec) before snapping
  const PULL_MAX_ANGLE_RAD = 0.78;   // base max deviation from target exit angle (~45 deg)

  // Specialized Tool Constants
  const SUCTION_BASE_MS = 1150;      // suction full-extract base duration (never snaps)
  const SCRAPER_MIN_SPEED = 14;      // world px/sec minimum slow glide
  const SCRAPER_MAX_SPEED = 175;     // world px/sec max slow glide (faster = ineffective)
  const STRIP_WAIT_MS = 2600;        // seconds to wait for strip adhesion
  const STRIP_MIN_PEEL_SPEED = 240;  // world px/sec required fast rip speed

  const STAGE_IDS = ['pore', 'ear', 'pimple'];

  const DENSITY_SPEC = {
    light:  { pore: [40, 60],   ear: [20, 30],  pimple: [10, 15] },
    normal: { pore: [80, 120],  ear: [40, 60],  pimple: [20, 30] },
    heavy:  { pore: [115, 160], ear: [58, 84],  pimple: [30, 42] },
    dense:  { pore: [160, 240], ear: [80, 120], pimple: [40, 60] }
  };

  const DEFAULT_SETTINGS = {
    realism: 3,         // 1..5
    color: 'natural',   // 'pale' | 'natural' | 'dark'
    sizePct: 100,       // 70..140
    depth: 3,           // 1..5
    hardness: 3,        // 1..5
    roughness: 3,       // 1..5
    toolDiff: 'normal', // 'easy' | 'normal' | 'hard'
    sound: true,
    density: 'normal'
  };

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
      return true;
    } catch (_) {
      return false;
    }
  }

  function storageRemove(key) {
    try {
      window.localStorage.removeItem(key);
      return true;
    } catch (_) {
      return false;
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

  function normalizeAngle(rad) {
    let a = rad;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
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

  /* ==================== Settings & Persistence ==================== */

  function loadSettings() {
    const raw = storageGet(SETTINGS_KEY, null);
    if (!raw) return { ...DEFAULT_SETTINGS };
    try {
      const parsed = JSON.parse(raw);
      return {
        realism: clamp(Number(parsed.realism) || DEFAULT_SETTINGS.realism, 1, 5),
        color: ['pale', 'natural', 'dark'].includes(parsed.color) ? parsed.color : DEFAULT_SETTINGS.color,
        sizePct: clamp(Number(parsed.sizePct) || DEFAULT_SETTINGS.sizePct, 70, 140),
        depth: clamp(Number(parsed.depth) || DEFAULT_SETTINGS.depth, 1, 5),
        hardness: clamp(Number(parsed.hardness) || DEFAULT_SETTINGS.hardness, 1, 5),
        roughness: clamp(Number(parsed.roughness) || DEFAULT_SETTINGS.roughness, 1, 5),
        toolDiff: ['easy', 'normal', 'hard'].includes(parsed.toolDiff) ? parsed.toolDiff : DEFAULT_SETTINGS.toolDiff,
        sound: typeof parsed.sound === 'boolean' ? parsed.sound : DEFAULT_SETTINGS.sound,
        density: DENSITY_SPEC[parsed.density] ? parsed.density : DEFAULT_SETTINGS.density
      };
    } catch (_) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  let settings = loadSettings();

  function saveSettings() {
    storageSet(SETTINGS_KEY, JSON.stringify(settings));
  }

  function migrateLegacyZitLeaderboard() {
    const legacyKey = LB_KEY_PREFIX + 'zit';
    const targetKey = LB_KEY_PREFIX + 'pimple';

    const zitRaw = storageGet(legacyKey, null);
    if (!zitRaw) return false;

    let zitList;
    try {
      zitList = JSON.parse(zitRaw);
    } catch (_) {
      return false;
    }
    if (!Array.isArray(zitList) || zitList.length === 0) return false;

    const pimpleRaw = storageGet(targetKey, null);
    if (pimpleRaw !== null) {
      try {
        const pimpleList = JSON.parse(pimpleRaw);
        if (!Array.isArray(pimpleList) || pimpleList.length > 0) {
          return false;
        }
      } catch (_) {
        return false;
      }
    }

    const migrated = zitList.slice(0, 5);
    let serialized;
    try {
      serialized = JSON.stringify(migrated);
    } catch (_) {
      return false;
    }

    if (!storageSet(targetKey, serialized)) {
      return false;
    }
    storageRemove(legacyKey);
    return true;
  }

  function loadLeaderboard(stageId) {
    if (stageId === 'pimple') {
      migrateLegacyZitLeaderboard();
    }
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

  function loadAlbum() {
    const raw = storageGet(ALBUM_KEY, '[]');
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.slice(0, MAX_ALBUM).map((item, idx) => {
        if (typeof item === 'string') {
          return {
            id: 'legacy_' + idx,
            dataUrl: item,
            stageId: 'pore',
            toolType: 'strip',
            count: 0,
            date: formatDate(Date.now()),
            ts: Date.now() - idx * 1000
          };
        }
        return item;
      });
    } catch (_) {
      return [];
    }
  }

  function saveAlbumList(list) {
    const trimmed = list.slice(0, MAX_ALBUM);
    let working = trimmed.slice();
    while (working.length > 0) {
      if (storageSet(ALBUM_KEY, JSON.stringify(working))) return working;
      working.pop();
    }
    storageSet(ALBUM_KEY, '[]');
    return [];
  }

  function addAlbumPhoto(photoObj) {
    const list = loadAlbum();
    list.unshift(photoObj);
    const saved = saveAlbumList(list);
    updateAlbumBadges();
    return saved;
  }

  function deleteAlbumPhoto(photoId) {
    const list = loadAlbum().filter((p) => p.id !== photoId);
    saveAlbumList(list);
    updateAlbumBadges();
    return list;
  }

  function clearAlbumAll() {
    storageSet(ALBUM_KEY, '[]');
    updateAlbumBadges();
  }

  function getGrade(score) {
    if (score >= 9000) return 'S';
    if (score >= 7000) return 'A';
    if (score >= 4500) return 'B';
    return 'C';
  }

  /* ==================== WebAudio Synthesized Sound Engine ==================== */

  const sound = (() => {
    let audioCtx = null;

    function getCtx() {
      if (!settings.sound) return null;
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        try {
          audioCtx = new Ctx();
        } catch (_) {
          return null;
        }
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }

    function playClick() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    }

    function playEmergeReady() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.09);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    }

    function playPop(isBoss = false) {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      const startF = isBoss ? 190 : 280;
      const endF = isBoss ? 880 : 720;
      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.exponentialRampToValueAtTime(endF, now + 0.075);
      osc.frequency.exponentialRampToValueAtTime(startF * 0.8, now + 0.14);
      g.gain.setValueAtTime(isBoss ? 0.18 : 0.13, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (isBoss ? 0.22 : 0.14));
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + (isBoss ? 0.23 : 0.15));
    }

    function playSnap() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    function playSkinHurt() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.linearRampToValueAtTime(88, now + 0.14);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    }

    function playNoiseBurst(dur, freq, gainVal) {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const bufSize = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, bufSize, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.65));
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, now);
      filter.Q.setValueAtTime(1.2, now);
      const g = c.createGain();
      g.gain.setValueAtTime(gainVal, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(c.destination);
      src.start(now);
    }

    function playSteam() {
      playNoiseBurst(0.18, 1200, 0.045);
    }

    function playWipe() {
      playNoiseBurst(0.12, 1800, 0.04);
    }

    function playStripPeel() {
      playNoiseBurst(0.32, 2400, 0.11);
      setTimeout(() => playPop(true), 90);
    }

    function playStepDone() {
      const c = getCtx();
      if (!c) return;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((f, idx) => {
        const now = c.currentTime + idx * 0.07;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.075, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(g);
        g.connect(c.destination);
        osc.start(now);
        osc.stop(now + 0.3);
      });
    }

    return {
      playClick,
      playEmergeReady,
      playPop,
      playSnap,
      playSkinHurt,
      playSteam,
      playWipe,
      playStripPeel,
      playStepDone
    };
  })();

  /* ==================== I18N Dictionary (Full ZH / EN) ==================== */

  const I18N = {
    zh: {
      appTitle: '毛孔清潔所 v2',
      brandSmall: '毛孔清潔所',
      back: '返回',
      langToggle: '中 / EN',
      heroKicker: 'DERM CLEANING STUDIO • V2',
      heroTitle: '毛孔清潔所',
      heroSubtitle: '日系療癒三合一毛孔護理：熱敷軟化、按住拉拔、六大工具、收斂保養與成果相簿。',
      densityLabel: '目標數量密度',
      densityNames: {
        light: '偏少',
        normal: '一般',
        heavy: '多',
        dense: '密集'
      },
      densityDescs: {
        light: '偏少（鼻 40–60 / 耳 20–30 / 膿 10–15）',
        normal: '一般（鼻 80–120 / 耳 40–60 / 膿 20–30）',
        heavy: '多（鼻 115–160 / 耳 58–84 / 膿 30–42）',
        dense: '密集（鼻 160–240 / 耳 80–120 / 膿 40–60）'
      },
      menuAlbum: '成果相簿',
      menuAlbumCount: (n) => `${n} / ${MAX_ALBUM} 張`,
      menuSettings: '詳細設定',
      menuSettingsSub: '擬真度・硬度・音效',
      guideTitle: '玩法說明',
      guideTag: '按住拉拔手感',
      guide1Title: '按住冒出・順向拉拔',
      guide1Desc: '按住目標 0.4–1.2 秒讓皮脂絲冒出，再順著箭頭方向穩定拉出；單點無效，拉太快或角度偏移會斷掉。',
      guide2Title: '完整七步驟護理',
      guide2Desc: '熱敷軟化 → 擠／刮 → 吸引 → 鑷子夾拔 → 粉刺貼一口氣撕 → 濕紙巾擦拭 → 冰棉收斂保養，循序完成。',
      guide3Title: '六大工具各有手感',
      guide3Desc: '粉刺棒按住拉、鑷子高精準加分、吸引器慢吸不斷、刮板慢滑有效、粉刺貼快撕群拔、濕紙巾擦拭收集入相簿。',
      guide4Title: '2.5D 轉動與隱藏頭目',
      guide4Desc: '切換「轉動視角」拖曳轉視角，雙指捏合縮放 1×–2×；每關藏 1 個隱藏小頭目，18% 觸發 BOSS 關（工具 +30%）。',
      bestScoreLabel: '最佳成績',
      champLabel: '排行榜 #1',
      noRecord: '尚未挑戰',
      startStage: '開始護理',

      hudCleared: '已拔',
      hudScore: '分數',
      finishEarly: '提前結算',
      finishComplete: '完成結算',
      nextStepBtn: '下一步 →',
      nextStepFinal: '保養完成 ✓',
      modeClean: '清除模式',
      modeRotate: '轉動視角',
      comboLabel: (n) => `連擊 x${n}`,
      brokenLabel: (n) => `斷裂 ${n}`,
      hiddenNotFound: '🔍 未發現',
      hiddenFoundHud: '👑 已揪出！',
      resetView: '重置',
      bossBadge: '👑 BOSS',
      bossStageBadge: '👑 BOSS 關',
      bossBanner: 'BOSS 關啟動！所有工具速度與精準 +30%',
      bossBoostTag: 'BOSS +30%',
      warnSkin: '小心！力道過重或傷到皮膚',
      toolDockTitle: '清潔工具',
      statSpd: '速',
      statPrc: '準',
      statDmg: '傷',
      carePrompt: '選擇收斂保養方式：',
      careToner: '💧 冰鎮化妝水',
      careMask: '🧖‍♀️ 收斂面膜',
      careNames: {
        toner: '冰鎮化妝水',
        mask: '收斂面膜',
        none: '未完成'
      },

      phaseLabels: {
        steam: '蒸敷程度',
        suction: '吸引進度',
        stripWait: '粉刺貼密合等待',
        stripReady: '快速一口氣撕開！',
        wipe: '濕紙巾擦拭清潔',
        skincare: '收斂保養覆蓋率'
      },

      gestureHints: {
        rotate: '單指拖曳轉動 2.5D 視角 · 雙指捏合縮放 1×–2×',
        steam: '按住皮膚加熱熱毛巾（達 50% 可下一步，100% 最軟化）',
        stick: '按住目標 0.4–1.2 秒冒出，再順箭頭穩定拉拔',
        tweezers: '按住夾穩後沿箭頭慢拉（高精準 +40% 分，勿拉偏）',
        suction: '按住目標持續吸出（慢吸不斷裂，吸滿即拔出）',
        scraper: '壓住皮膚慢速滑過刮除（滑太快會無效）',
        stripPlace: '點擊皮膚貼上粉刺貼，等待密合後快速撕開',
        stripWait: '等待密合中… 請稍候再快速撕開',
        stripPeel: '密合完成！沿著貼布「快速一滑」一口氣撕下！',
        wipe: '在皮膚上來回拖曳擦拭，收集殘留並保存相簿',
        skincare: '先選化妝水或面膜，再拖曳擦滿 100% 即可完成結算'
      },

      toasts: {
        tapNoEffect: '單純點擊無法拔出！請按住 0.4–1.2 秒等冒出再向外拉。',
        holdLonger: '還沒完全冒出！再多按住一下再拉拔。',
        tooFastSnap: '拉太快斷掉了！斷裂目標變短可重拔，分數打折。',
        badAngleSnap: '拉拔角度偏離箭頭方向斷掉了！請順著箭頭穩穩拉。',
        scraperTooFast: '滑太快刮不出來！請放慢速度穩定滑動。',
        stripTooSlow: '撕太慢了！要一口氣快速滑過撕下！',
        stripSaved: '📸 粉刺貼成果已自動收藏至相簿！',
        wipeSaved: '📸 濕紙巾擦拭成果已自動收藏至相簿！',
        stepReady: '本步驟達標！可繼續清理或點「下一步」前進。',
        needCare100: '請將收斂保養擦拭至 100% 再完成結算！',
        rotateTip: '目前為轉動模式，切回「清除模式」即可操作工具。'
      },

      floating: {
        emerge: '冒出了！往外拉',
        intact: '完整拔出！',
        reExtract: '補拔出',
        snapped: '斷掉了！',
        sucked: '吸出！',
        scraped: '刮出！',
        stripPop: (n) => `一口氣撕出 ${n} 根！`,
        hiddenPop: '👑 隱藏小頭目拔出！',
        miss: '誤傷皮膚!',
        tooFast: '太快！慢滑'
      },

      stages: {
        pore: {
          kicker: 'STAGE A • NOSE',
          name: '擠粉刺 Pore Pop',
          shortName: '擠粉刺',
          desc: '鼻頭與鼻翼暗藏大量黑頭與皮脂絲，先熱敷軟化再依步驟精準拉拔與撕貼。',
          unit: '根',
          hiddenName: '超大黑頭王'
        },
        ear: {
          kicker: 'STAGE B • EAR',
          name: '挖耳屎 Ear Clean',
          shortName: '挖耳屎',
          desc: '深入耳廓折線與耳道入口，暖敷後以耳勺慢刮、吸引、夾拔與耳貼徹底淨化。',
          unit: '塊',
          hiddenName: '深層陳年耳垢'
        },
        pimple: {
          kicker: 'STAGE C • CHEEK & CHIN',
          name: '擠大膿包 Pimple Pop',
          shortName: '擠大膿包',
          desc: '臉頰與下巴的飽滿紅腫膿包蓄勢待發，溫和熱敷、拉拔排膿並冰敷收斂！',
          unit: '顆',
          hiddenName: '巨型深層囊腫'
        }
      },

      steps: {
        pore: [
          { title: '熱毛巾熱敷', goal: '按住皮膚加熱至 50% 以上（越高越不易斷）' },
          { title: '粉刺棒擠拔', goal: '按住目標冒出後順向拉拔（拔出 3 根以上）' },
          { title: '吸引器吸出', goal: '按住目標慢吸至滿格（吸出 3 根以上）' },
          { title: '鑷子夾拔', goal: '按住夾緊順箭頭慢拉（夾出 3 根以上）' },
          { title: '粉刺貼撕除', goal: '貼上等待密合後快速一口氣撕開（存相簿）' },
          { title: '濕紙巾擦拭', goal: '拖曳擦拭收集殘留達 75%（存相簿）' },
          { title: '冰化妝棉收斂', goal: '選擇化妝水或面膜，擦拭覆蓋達 100% 結算' }
        ],
        ear: [
          { title: '暖敷軟化', goal: '按住耳廓暖敷至 50% 以上軟化耳垢' },
          { title: '耳勺慢刮', goal: '壓住慢速滑動刮除耳垢（刮出 3 塊以上）' },
          { title: '吸引吸垢', goal: '按住耳垢穩定吸出（吸出 3 塊以上）' },
          { title: '鑷子夾取', goal: '按住夾穩後順向拉出（夾出 3 塊以上）' },
          { title: '耳貼撕除', goal: '貼上耳貼密合後快速撕開（存相簿）' },
          { title: '濕紙巾擦拭', goal: '拖曳擦拭收集耳垢殘留達 75%（存相簿）' },
          { title: '冰棉收斂', goal: '選擇化妝水或面膜，擦拭覆蓋達 100% 結算' }
        ],
        pimple: [
          { title: '溫熱敷毛巾', goal: '按住熱敷至 50% 以上促使毛孔張開' },
          { title: '粉刺棒擠拔', goal: '按住膿頭冒出後順向拉拔（清除 3 顆以上）' },
          { title: '吸引排膿', goal: '按住膿包溫和吸出不斷裂（吸出 3 顆以上）' },
          { title: '鑷子夾取', goal: '按住夾出膿栓根部（夾出 3 顆以上）' },
          { title: '痘痘貼撕除', goal: '貼上痘痘貼等待吸附後快速撕下（存相簿）' },
          { title: '濕紙巾擦拭', goal: '拖曳擦拭收集膿液殘留達 75%（存相簿）' },
          { title: '冰棉收斂', goal: '選擇化妝水或面膜，擦拭覆蓋達 100% 結算' }
        ]
      },

      spots: {
        pore_left_ala: '左鼻翼深處折角',
        pore_right_ala: '右鼻翼深處折角',
        pore_under_tip: '鼻頭下緣暗折',
        ear_deep_canal: '耳道深處暗角',
        ear_helix_fold: '耳輪上緣內折',
        ear_tragus_corner: '耳屏內側縫隙',
        pimple_chin_edge: '下巴下緣邊角',
        pimple_jaw_crease: '左側下顎折線',
        pimple_cheek_corner: '右臉頰外側邊緣'
      },

      tools: {
        stick:    { name: '粉刺棒', tip: '按住冒出再順向拉拔' },
        tweezers: { name: '精密鑷子', tip: '高精準慢拉・完整 +40% 分' },
        suction:  { name: '吸引器', tip: '按住慢吸滿格・絕不斷裂' },
        scraper:  { name: '刮板／耳勺', tip: '慢速滑動刮出・太快無效' },
        strip:    { name: '撕除貼布', tip: '貼上等密合・快速一口氣撕' },
        wipe:     { name: '濕紙巾', tip: '拖曳擦拭收集殘留入相簿' }
      },

      result: {
        gradeLabel: '綜合評級',
        totalLabel: '最終總分',
        gradeRule: 'S ≥ 9000 · A ≥ 7000 · B ≥ 4500 · C < 4500',
        baTitle: '護理前後特寫對照',
        baBefore: 'BEFORE 清潔前',
        baAfter: 'AFTER 清潔後',
        kpiCount: '擠出數',
        kpiLongest: '最長一根',
        kpiBroken: '斷掉數',
        kpiRemaining: '剩下數',
        kpiTime: '耗時',
        kpiSteam: '蒸敷程度',
        kpiCare: '保養方式',
        kpiIntact: '完整拔出',
        shareCard: '📤 下載可分享成績卡 (PNG)',
        viewAlbum: '📸 查看成果相簿',
        breakdownTitle: '清潔戰報細項',
        breakdownSub: (n) => `共 ${n} 項真實數據核算`,
        lbTitle: '本關排行榜 Top 5',
        lbSub: '本機紀錄',
        lbEmpty: '尚無紀錄',
        playAgain: '再玩一次（新關卡）',
        toMenu: '回主選單',
        hiddenTitle: (name) => `隱藏小頭目：${name}`,
        hiddenFoundDesc: (spot) => `藏在「${spot}」——你找到了！獲得 +500 獎勵。`,
        hiddenMissedDesc: (spot) => `藏在「${spot}」——你錯過了它，下次試著轉動視角並雙指縮放找找看！`,
        items: {
          longest: {
            title: '最長一根',
            note: (mm) => mm > 0 ? `本場最長完整拔出達 ${mm.toFixed(1)} mm` : '尚未成功拔出目標'
          },
          intact: {
            title: '最完整',
            note: (n, total, broken) => total > 0 ? `完整無斷拔出 ${n} / ${total} 個（斷裂 ${broken} 次）` : '尚無完整拔出紀錄'
          },
          bestPop: {
            title: '最爽一彈',
            note: (p) => p > 0 ? `單次最高噴濺 ${p} 顆解壓粒子` : '尚未觸發彈出噴濺'
          },
          maxCombo: {
            title: '最高連擊',
            note: (c) => `最長連續無斷拔出達 ${c} 連擊`
          },
          zeroMiss: {
            title: '零失誤',
            note: (misses, cleared) => misses === 0 && cleared > 0 ? '全程零誤傷健康皮膚，手感極佳！' : (cleared === 0 ? '未清除任何目標' : `本場誤傷皮膚 ${misses} 次，無緣零失誤獎勵`)
          },
          skinDamage: {
            title: '皮膚損傷扣分',
            note: (misses) => misses === 0 ? '皮膚保持溫和無紅腫' : `造成 ${misses} 處皮膚泛紅刺激`
          },
          handSpeed: {
            title: '手速',
            note: (cpm) => `平均每分鐘拔出 ${cpm.toFixed(1)} 個目標`
          },
          precision: {
            title: '精準度',
            note: (pct, hits, taps) => `有效命中率 ${pct}%（${hits} 成功 / ${taps} 次操作）`
          },
          missedTargets: {
            title: '漏掉目標',
            note: (left) => left === 0 ? '所有一般目標全數清空！' : `尚有 ${left} 個目標未拔除`
          },
          hiddenBoss: {
            title: '隱藏小頭目',
            note: (found, spot) => found ? `成功在「${spot}」揪出隱藏小頭目！` : `藏在「${spot}」——本次錯過`
          },
          toolMastery: {
            title: '工具熟練度',
            note: (used, perf) => `運用 ${used} 種工具，達成 ${perf} 次完美拔出`
          },
          cleanliness: {
            title: '清潔度',
            note: (pct, wipePct) => `綜合清潔度 ${pct}%（濕紙巾擦拭 ${wipePct}%）`
          },
          healing: {
            title: '癒合指數',
            note: (idx, steamPct, careLabel) => `癒合指數 ${idx}/100（蒸敷 ${steamPct}%・${careLabel}）`
          },
          ocd: {
            title: '強迫症滿足度',
            note: (idx) => `綜合全清、零斷裂與收斂完整度：${idx}%`
          },
          bossBonus: {
            title: '👑 BOSS 關加成',
            note: () => '在 BOSS 關善用 +30% 強化工具完成護理'
          }
        }
      },

      album: {
        title: '成果相簿',
        sub: '自動保存粉刺貼撕下與濕紙巾擦拭成果（本機最新 12 張）',
        clear: '清空',
        empty: '目前還沒有成果照片。在遊戲中使用「粉刺貼」或「濕紙巾」即可自動收藏！',
        download: '下載圖片',
        del: '刪除',
        close: '關閉',
        stripTitle: (stageShort, count) => `${stageShort}・貼布 (${count})`,
        wipeTitle: (stageShort, count) => `${stageShort}・濕紙巾 (${count})`
      },

      settings: {
        title: '詳細設定',
        sub: '調整皮膚質感、粉刺特徵、工具手感與合成音效',
        realism: '擬真度',
        color: '粉刺／分泌物顏色',
        colors: { pale: '淺米白', natural: '自然黃', dark: '深氧化' },
        size: '目標大小',
        depth: '埋藏深度',
        hardness: '目標硬度',
        roughness: '皮膚粗糙度',
        toolDiff: '工具判定難易度',
        diffs: { easy: '寬鬆', normal: '標準', hard: '擬真嚴格' },
        sound: '合成音效（WebAudio）',
        soundOn: '開啟',
        soundOff: '關閉',
        done: '套用並返回',
        reset: '恢復預設值'
      }
    },

    en: {
      appTitle: 'Pore Clean 3-in-1 v2',
      brandSmall: 'Pore Clean Studio',
      back: 'Back',
      langToggle: '中 / EN',
      heroKicker: 'DERM CLEANING STUDIO • V2',
      heroTitle: 'Pore Clean 3-in-1',
      heroSubtitle: 'Japanese healing 3-in-1 skin care: warm steam, hold-and-pull physics, 6 tools, soothing care & snapshot album.',
      densityLabel: 'Target Density',
      densityNames: {
        light: 'Light',
        normal: 'Normal',
        heavy: 'Heavy',
        dense: 'Dense'
      },
      densityDescs: {
        light: 'Light (Nose 40–60 / Ear 20–30 / Pimple 10–15)',
        normal: 'Normal (Nose 80–120 / Ear 40–60 / Pimple 20–30)',
        heavy: 'Heavy (Nose 115–160 / Ear 58–84 / Pimple 30–42)',
        dense: 'Dense (Nose 160–240 / Ear 80–120 / Pimple 40–60)'
      },
      menuAlbum: 'Result Album',
      menuAlbumCount: (n) => `${n} / ${MAX_ALBUM} photos`,
      menuSettings: 'Settings',
      menuSettingsSub: 'Realism · Hardness · Audio',
      guideTitle: 'How to Play',
      guideTag: 'Hold & Pull',
      guide1Title: 'Hold to Emerge · Pull Smoothly',
      guide1Desc: 'Hold 0.4–1.2s for the filament to emerge, then pull steadily along the arrow. Quick taps do nothing; pulling too fast or off-angle snaps it.',
      guide2Title: 'Complete 7-Step Ritual',
      guide2Desc: 'Steam → Stick/Scoop → Suction → Tweezers → Peel Strip → Wet Wipe → Ice Cotton Care in order.',
      guide3Title: '6 Distinct Tools',
      guide3Desc: 'Stick holds & pulls, Tweezers give +40% precision bonus, Suction never snaps, Scraper needs slow glides, Strip needs fast rips, Wipe collects residue.',
      guide4Title: '2.5D Rotate & Hidden Boss',
      guide4Desc: 'Switch to Rotate mode to turn the face, pinch to zoom 1×–2×. 1 Hidden Mini-Boss per stage; 18% BOSS Stage (+30% tool boost).',
      bestScoreLabel: 'Best Score',
      champLabel: 'Top #1',
      noRecord: 'No record yet',
      startStage: 'Start Ritual',

      hudCleared: 'Pulled',
      hudScore: 'Score',
      finishEarly: 'Finish Early',
      finishComplete: 'Complete',
      nextStepBtn: 'Next →',
      nextStepFinal: 'Care Done ✓',
      modeClean: 'Clean Mode',
      modeRotate: 'Rotate View',
      comboLabel: (n) => `Combo x${n}`,
      brokenLabel: (n) => `Snapped ${n}`,
      hiddenNotFound: '🔍 Undiscovered',
      hiddenFoundHud: '👑 Found!',
      resetView: 'Reset',
      bossBadge: '👑 BOSS',
      bossStageBadge: '👑 BOSS STAGE',
      bossBanner: 'BOSS STAGE! All tools +30% Speed & Precision',
      bossBoostTag: 'BOSS +30%',
      warnSkin: 'Careful! Skin irritation detected',
      toolDockTitle: 'Tools',
      statSpd: 'SPD',
      statPrc: 'PRC',
      statDmg: 'DMG',
      carePrompt: 'Choose soothing care:',
      careToner: '💧 Iced Toner',
      careMask: '🧖‍♀️ Soothing Mask',
      careNames: {
        toner: 'Iced Toner',
        mask: 'Soothing Mask',
        none: 'Skipped'
      },

      phaseLabels: {
        steam: 'Steam Level',
        suction: 'Suction Gauge',
        stripWait: 'Strip Bonding...',
        stripReady: 'Rip Off Fast!',
        wipe: 'Wet Wipe Coverage',
        skincare: 'Soothing Coverage'
      },

      gestureHints: {
        rotate: 'Drag to rotate 2.5D view · Pinch to zoom 1×–2×',
        steam: 'Hold on skin to steam towel (50%+ unlocks next, 100% softens best)',
        stick: 'Hold target 0.4–1.2s until emerged, then pull along arrow',
        tweezers: 'Clamp & pull slowly along arrow (+40% intact bonus)',
        suction: 'Hold target to vacuum slowly until full (never snaps)',
        scraper: 'Press & glide slowly across targets (too fast is ineffective)',
        stripPlace: 'Tap skin to apply strip, wait to bond, then rip fast',
        stripWait: 'Bonding to pores... wait before ripping',
        stripPeel: 'Ready! Swipe FAST across the strip to peel in one rip!',
        wipe: 'Drag across skin to wipe residues & save album snapshot',
        skincare: 'Pick Toner or Mask, then wipe to 100% coverage to finish'
      },

      toasts: {
        tapNoEffect: 'Quick tap does nothing! Hold 0.4–1.2s until emerged, then pull outward.',
        holdLonger: 'Not fully emerged yet! Hold slightly longer before pulling.',
        tooFastSnap: 'Pulled too fast — it snapped! Remains shorter for reduced points.',
        badAngleSnap: 'Pulled off-angle — it snapped! Follow the exit arrow steadily.',
        scraperTooFast: 'Too fast! Glide slowly so the scoop catches targets.',
        stripTooSlow: 'Too slow! Rip across quickly in one crisp swipe!',
        stripSaved: '📸 Peel strip snapshot saved to Album!',
        wipeSaved: '📸 Wet wipe collection saved to Album!',
        stepReady: 'Step goal met! Keep cleaning or tap Next to proceed.',
        needCare100: 'Cover 100% of skin with soothing care before finishing!',
        rotateTip: 'Rotate mode active — switch back to Clean Mode to use tools.'
      },

      floating: {
        emerge: 'Emerged! Pull!',
        intact: 'INTACT PULL!',
        reExtract: 'Extracted',
        snapped: 'SNAPPED!',
        sucked: 'VACUUMED!',
        scraped: 'SCOOPED!',
        stripPop: (n) => `RIPPED ${n} AT ONCE!`,
        hiddenPop: '👑 HIDDEN BOSS PULLED!',
        miss: 'SKIN HURT!',
        tooFast: 'Too fast!'
      },

      stages: {
        pore: {
          kicker: 'STAGE A • NOSE',
          name: 'Pore Pop',
          shortName: 'Pore Pop',
          desc: 'Dense nose bridge & wing blackheads. Steam to soften, hold-and-pull filaments, peel strip & soothe.',
          unit: 'pcs',
          hiddenName: 'King Blackhead'
        },
        ear: {
          kicker: 'STAGE B • EAR',
          name: 'Ear Clean',
          shortName: 'Ear Clean',
          desc: 'Warm compress ear folds & canal entrance, scoop slowly, vacuum, tweeze & finish with soothing care.',
          unit: 'chunks',
          hiddenName: 'Deep Impacted Wax'
        },
        pimple: {
          kicker: 'STAGE C • CHEEK & CHIN',
          name: 'Pimple Pop',
          shortName: 'Pimple Pop',
          desc: 'Ripe cheek & chin pustules ready for gentle steaming, steady extraction, hydrocolloid patch & cooling care.',
          unit: 'zits',
          hiddenName: 'Colossal Cyst'
        }
      },

      steps: {
        pore: [
          { title: 'Warm Towel Steam', goal: 'Hold on skin to reach 50%+ steam (softens pores)' },
          { title: 'Comedone Stick', goal: 'Hold to emerge & pull along arrow (3+ pcs)' },
          { title: 'Vacuum Suction', goal: 'Hold steadily until vacuum extracts (3+ pcs)' },
          { title: 'Precision Tweezers', goal: 'Clamp & pull carefully along arrow (3+ pcs)' },
          { title: 'Pore Strip Peel', goal: 'Apply strip, wait to bond & rip fast (Album)' },
          { title: 'Wet Wipe Clean', goal: 'Wipe away residues to 75%+ coverage (Album)' },
          { title: 'Ice Cotton Care', goal: 'Pick Toner or Mask & wipe to 100% to finish' }
        ],
        ear: [
          { title: 'Warm Compress', goal: 'Hold to warm ear to 50%+ to soften wax' },
          { title: 'Ear Scoop Glide', goal: 'Glide slowly across earwax chunks (3+ chunks)' },
          { title: 'Ear Vacuum', goal: 'Hold steadily to suction out wax (3+ chunks)' },
          { title: 'Ear Tweezers', goal: 'Clamp & pull out wax smoothly (3+ chunks)' },
          { title: 'Ear Peel Strip', goal: 'Apply ear strip, wait & rip fast (Album)' },
          { title: 'Wet Wipe Clean', goal: 'Wipe away wax residues to 75%+ (Album)' },
          { title: 'Ice Cotton Care', goal: 'Pick Toner or Mask & wipe to 100% to finish' }
        ],
        pimple: [
          { title: 'Warm Steam Towel', goal: 'Hold to steam skin to 50%+ to open pores' },
          { title: 'Comedone Stick', goal: 'Hold to emerge & pull gently (3+ zits)' },
          { title: 'Gentle Suction', goal: 'Hold to vacuum pus cleanly (3+ zits)' },
          { title: 'Precision Tweezers', goal: 'Clamp & extract deep cores (3+ zits)' },
          { title: 'Pimple Patch Peel', goal: 'Apply patch, wait to bond & rip fast (Album)' },
          { title: 'Wet Wipe Clean', goal: 'Wipe away secretion to 75%+ (Album)' },
          { title: 'Ice Cotton Care', goal: 'Pick Toner or Mask & wipe to 100% to finish' }
        ]
      },

      spots: {
        pore_left_ala: 'deep inside the left nostril crease',
        pore_right_ala: 'deep inside the right nostril crease',
        pore_under_tip: 'the lower nose-tip fold',
        ear_deep_canal: 'deep inside the ear canal shadow',
        ear_helix_fold: 'the upper inner helix fold',
        ear_tragus_corner: 'behind the tragus notch',
        pimple_chin_edge: 'the lower chin contour',
        pimple_jaw_crease: 'the left jawline fold',
        pimple_cheek_corner: 'the outer right cheek edge'
      },

      tools: {
        stick:    { name: 'Extractor Stick', tip: 'Hold to emerge, then pull' },
        tweezers: { name: 'Tweezers', tip: 'High precision · +40% intact' },
        suction:  { name: 'Suction', tip: 'Hold to vacuum · never snaps' },
        scraper:  { name: 'Scoop / Scraper', tip: 'Glide slowly · too fast fails' },
        strip:    { name: 'Peel Strip', tip: 'Apply, wait, then rip fast' },
        wipe:     { name: 'Wet Wipe', tip: 'Wipe residues into Album' }
      },

      result: {
        gradeLabel: 'FINAL GRADE',
        totalLabel: 'TOTAL SCORE',
        gradeRule: 'S ≥ 9000 · A ≥ 7000 · B ≥ 4500 · C < 4500',
        baTitle: 'Before / After Close-Up',
        baBefore: 'BEFORE',
        baAfter: 'AFTER',
        kpiCount: 'Extracted',
        kpiLongest: 'Longest',
        kpiBroken: 'Snapped',
        kpiRemaining: 'Remaining',
        kpiTime: 'Time',
        kpiSteam: 'Steam',
        kpiCare: 'Soothing Care',
        kpiIntact: 'Intact Rate',
        shareCard: '📤 Download Share Card (PNG)',
        viewAlbum: '📸 View Result Album',
        breakdownTitle: 'Detailed Report',
        breakdownSub: (n) => `${n} live telemetry metrics`,
        lbTitle: 'Stage Top 5',
        lbSub: 'Local Records',
        lbEmpty: 'No records yet',
        playAgain: 'Play Again (New Stage)',
        toMenu: 'Main Menu',
        hiddenTitle: (name) => `Hidden Mini-Boss: ${name}`,
        hiddenFoundDesc: (spot) => `Hidden ${spot} — You found it! (+500 bonus)`,
        hiddenMissedDesc: (spot) => `Hidden ${spot} — You missed it. Try rotating & zooming next time!`,
        items: {
          longest: {
            title: 'Longest Extraction',
            note: (mm) => mm > 0 ? `Longest intact extraction reached ${mm.toFixed(1)} mm` : 'No targets extracted yet'
          },
          intact: {
            title: 'Intact Extractions',
            note: (n, total, broken) => total > 0 ? `${n} / ${total} extracted intact (${broken} snapped)` : 'No intact extractions yet'
          },
          bestPop: {
            title: 'Most Satisfying Pop',
            note: (p) => p > 0 ? `Biggest burst launched ${p} particles` : 'No burst triggered yet'
          },
          maxCombo: {
            title: 'Max Combo',
            note: (c) => `Longest clean extraction streak reached x${c}`
          },
          zeroMiss: {
            title: 'Zero-Mistake Bonus',
            note: (misses, cleared) => misses === 0 && cleared > 0 ? 'Zero healthy-skin irritation all run!' : (cleared === 0 ? 'No targets cleared' : `${misses} skin mishaps forfeited flawless bonus`)
          },
          skinDamage: {
            title: 'Skin Damage Penalty',
            note: (misses) => misses === 0 ? 'Skin stayed calm with zero redness' : `Caused ${misses} irritated red spot(s)`
          },
          handSpeed: {
            title: 'Hand Speed',
            note: (cpm) => `Averaged ${cpm.toFixed(1)} extractions/min`
          },
          precision: {
            title: 'Precision',
            note: (pct, hits, taps) => `${pct}% accuracy (${hits} hits / ${taps} actions)`
          },
          missedTargets: {
            title: 'Missed Targets',
            note: (left) => left === 0 ? 'All regular targets completely cleared!' : `${left} target(s) left unextracted`
          },
          hiddenBoss: {
            title: 'Hidden Mini-Boss',
            note: (found, spot) => found ? `Discovered ${spot}!` : `Hidden ${spot} — missed`
          },
          toolMastery: {
            title: 'Tool Mastery',
            note: (used, perf) => `Used ${used} tool(s) with ${perf} clean pulls`
          },
          cleanliness: {
            title: 'Cleanliness',
            note: (pct, wipePct) => `Overall cleanliness ${pct}% (Wet wipe ${wipePct}%)`
          },
          healing: {
            title: 'Healing Index',
            note: (idx, steamPct, careLabel) => `Healing ${idx}/100 (Steam ${steamPct}% · ${careLabel})`
          },
          ocd: {
            title: 'OCD Satisfaction',
            note: (idx) => `Completion, intactness & care finish: ${idx}%`
          },
          bossBonus: {
            title: '👑 BOSS Stage Bonus',
            note: () => 'Completed a rare BOSS stage with +30% boosted tools'
          }
        }
      },

      album: {
        title: 'Result Album',
        sub: 'Auto-saves peel strip & wet wipe snapshots (latest 12 local)',
        clear: 'Clear',
        empty: 'No snapshots yet. Use the Peel Strip or Wet Wipe in-game to capture automatically!',
        download: 'Download Image',
        del: 'Delete',
        close: 'Close',
        stripTitle: (stageShort, count) => `${stageShort} · Strip (${count})`,
        wipeTitle: (stageShort, count) => `${stageShort} · Wipe (${count})`
      },

      settings: {
        title: 'Settings',
        sub: 'Tune skin texture, target traits, tool strictness & synth audio',
        realism: 'Realism Level',
        color: 'Sebum / Secretion Color',
        colors: { pale: 'Pale Ivory', natural: 'Natural Gold', dark: 'Dark Oxidized' },
        size: 'Target Size',
        depth: 'Embed Depth',
        hardness: 'Hardness',
        roughness: 'Skin Roughness',
        toolDiff: 'Tool Judgment',
        diffs: { easy: 'Relaxed', normal: 'Standard', hard: 'Strict Sim' },
        sound: 'Synth Audio (WebAudio)',
        soundOn: 'ON',
        soundOff: 'OFF',
        done: 'Apply & Back',
        reset: 'Reset Defaults'
      }
    }
  };

  /* ==================== Tool Definitions & 7-Step Rituals ==================== */

  const ALL_TOOLS = {
    stick:    { id: 'stick',    emoji: '🪡', speed: 74, precision: 72, harm: 42, range: 1.12, speedTol: 1.0,  angleTol: 1.0,  intactBonus: 1.0 },
    tweezers: { id: 'tweezers', emoji: '🥢', speed: 60, precision: 95, harm: 26, range: 1.0,  speedTol: 0.78, angleTol: 0.74, intactBonus: 1.4 },
    suction:  { id: 'suction',  emoji: '🫧', speed: 52, precision: 82, harm: 30, range: 1.25, speedTol: 9.0,  angleTol: 9.0,  intactBonus: 1.1 },
    scraper:  { id: 'scraper',  emoji: '🥄', speed: 68, precision: 70, harm: 46, range: 1.32, speedTol: 1.0,  angleTol: 1.0,  intactBonus: 1.05 },
    strip:    { id: 'strip',    emoji: '🩹', speed: 84, precision: 66, harm: 52, range: 1.5,  speedTol: 1.0,  angleTol: 1.0,  intactBonus: 1.0 },
    wipe:     { id: 'wipe',     emoji: '🧻', speed: 88, precision: 90, harm: 10, range: 1.6,  speedTol: 1.0,  angleTol: 1.0,  intactBonus: 1.0 }
  };

  // 7 steps per stage: step type & recommended tool
  const STAGE_STEPS = {
    pore: [
      { kind: 'steam',    toolId: null },
      { kind: 'clean',    toolId: 'stick',    goalCount: 3 },
      { kind: 'clean',    toolId: 'suction',  goalCount: 3 },
      { kind: 'clean',    toolId: 'tweezers', goalCount: 3 },
      { kind: 'strip',    toolId: 'strip',    goalCount: 1 },
      { kind: 'wipe',     toolId: 'wipe',     goalPct: 75 },
      { kind: 'skincare', toolId: null,       goalPct: 100 }
    ],
    ear: [
      { kind: 'steam',    toolId: null },
      { kind: 'clean',    toolId: 'scraper',  goalCount: 3 },
      { kind: 'clean',    toolId: 'suction',  goalCount: 3 },
      { kind: 'clean',    toolId: 'tweezers', goalCount: 3 },
      { kind: 'strip',    toolId: 'strip',    goalCount: 1 },
      { kind: 'wipe',     toolId: 'wipe',     goalPct: 75 },
      { kind: 'skincare', toolId: null,       goalPct: 100 }
    ],
    pimple: [
      { kind: 'steam',    toolId: null },
      { kind: 'clean',    toolId: 'stick',    goalCount: 3 },
      { kind: 'clean',    toolId: 'suction',  goalCount: 3 },
      { kind: 'clean',    toolId: 'tweezers', goalCount: 3 },
      { kind: 'strip',    toolId: 'strip',    goalCount: 1 },
      { kind: 'wipe',     toolId: 'wipe',     goalPct: 75 },
      { kind: 'skincare', toolId: null,       goalPct: 100 }
    ]
  };

  const HIDDEN_SPOTS = {
    pore: [
      { key: 'pore_left_ala',  x: 108, y: 292 },
      { key: 'pore_right_ala', x: 292, y: 292 },
      { key: 'pore_under_tip', x: 200, y: 344 }
    ],
    ear: [
      { key: 'ear_deep_canal',   x: 182, y: 260 },
      { key: 'ear_helix_fold',   x: 158, y: 112 },
      { key: 'ear_tragus_corner', x: 132, y: 244 }
    ],
    pimple: [
      { key: 'pimple_chin_edge',    x: 214, y: 372 },
      { key: 'pimple_jaw_crease',   x: 110, y: 334 },
      { key: 'pimple_cheek_corner', x: 314, y: 172 }
    ]
  };

  /* ==================== Color Palettes (driven by settings.color) ==================== */

  function getSecretionPalette(stageId) {
    const mode = settings.color;
    if (stageId === 'pore') {
      if (mode === 'pale') {
        return { filament: '#F7EBD0', highlight: '#FFFDF5', tip: '#7E6B58', tipDark: '#514132', particles: ['#F7EBD0', '#EDE0BF', '#FFF9EB', '#C4B193'] };
      }
      if (mode === 'dark') {
        return { filament: '#D8A646', highlight: '#F3D687', tip: '#2C1D13', tipDark: '#160E09', particles: ['#D8A646', '#B38028', '#523A27', '#E8C56C'] };
      }
      return { filament: '#E8C55A', highlight: '#FDF2BF', tip: '#5A4330', tipDark: '#2D2016', particles: ['#F2D675', '#E8BF52', '#FBF1C6', '#B58932'] };
    }
    if (stageId === 'ear') {
      if (mode === 'pale') {
        return { main: '#D4A566', mid: '#AE7A3E', dark: '#7D5122', particles: ['#D4A566', '#E4BF84', '#AE7A3E', '#F0D5A3'] };
      }
      if (mode === 'dark') {
        return { main: '#7B461B', mid: '#50290D', dark: '#2E1505', particles: ['#7B461B', '#50290D', '#995A27', '#3D1E08'] };
      }
      return { main: '#B97837', mid: '#834B20', dark: '#4C2810', particles: ['#7C4E2B', '#9D673A', '#5E391D', '#C58A4A'] };
    }
    // pimple
    if (mode === 'pale') {
      return { head: '#FFFDF7', headMid: '#F5EED6', headEdge: '#DFCFA3', dome: '#E59586', domeDark: '#B95E50', particles: ['#FFFDF7', '#F6EED6', '#F4C6BA', '#E8D8AD'] };
    }
    if (mode === 'dark') {
      return { head: '#F3DC86', headMid: '#D8B14E', headEdge: '#AC832E', dome: '#CA5749', domeDark: '#8A2F26', particles: ['#F3DC86', '#D8B14E', '#C95A4B', '#FFE8B0'] };
    }
    return { head: '#FFFDF2', headMid: '#F6E29C', headEdge: '#E2BE68', dome: '#DF7565', domeDark: '#9E4036', particles: ['#FFF9DF', '#F6E299', '#FFE8B6', '#E58E7B'] };
  }

  /* ==================== App & Game State ==================== */

  let currentLang = storageGet(LANG_KEY, 'zh') === 'en' ? 'en' : 'zh';
  let currentScreen = 'menu'; // 'menu' | 'game' | 'result' | 'album' | 'settings'
  let prevScreen = 'menu';
  let lastResultData = null;
  let activeModalPhotoId = null;

  const game = {
    active: false,
    paused: false,
    pauseStartTs: 0,
    pausedAccumMs: 0,
    stageId: 'pore',
    density: 'normal',
    isBossStage: false,
    startTime: 0,
    elapsedSec: 0,

    // 7-step progression (0..6)
    stepIndex: 0,
    stepProgressCount: 0,
    stepReady: false,
    steamPct: 0,           // 0..100
    isSteaming: false,
    steamSoundCooldown: 0,
    wipeCoveragePct: 0,    // 0..100
    wipeCells: new Set(),
    wipeSnapshotSaved: false,
    careChoice: 'toner',   // 'toner' | 'mask'
    careChosen: false,
    careCoveragePct: 0,    // 0..100
    careCells: new Set(),
    careTrails: [],        // visual trails for wipe & skincare

    // Strip tool state
    strip: null,           // { x, y, w, h, placedAt, bondPct, ready, coveredIds, peeled }
    stripsUsed: 0,

    // Targets
    targets: [],
    regularTotal: 0,
    regularCleared: 0,
    hiddenTarget: null,
    hiddenFound: false,
    hiddenSpotKey: '',

    // Tools (2-3 per step/stage with slight randomized stats, +30% in Boss)
    runToolStats: {},
    stepTools: [],
    activeToolIndex: 0,
    toolsUsedSet: new Set(),

    // Interaction mode: 'clean' | 'rotate'
    interactMode: 'clean',

    // Hold-and-Pull active target state machine
    pullMachine: {
      state: 'idle',        // 'idle' | 'holding' | 'pulling' | 'suction'
      target: null,
      holdElapsedMs: 0,
      holdRequiredMs: 700,
      emergeNotified: false,
      lastWorldX: 0,
      lastWorldY: 0,
      lastMoveTs: 0,
      smoothedSpeed: 0,
      startWorldX: 0,
      startWorldY: 0
    },

    // Telemetry
    liveScore: 0,
    combo: 0,
    maxCombo: 0,
    comboExpiresAt: 0,
    totalActions: 0,
    hitActions: 0,
    perfectPulls: 0,
    missHits: 0,
    brokenCount: 0,
    skinDamagePenalty: 0,
    intactCount: 0,
    maxExtractedMm: 0,
    maxBurstParticles: 0,
    totalExtractedCount: 0,
    residuesCollected: 0,

    // Snapshots
    beforeDataUrl: '',
    afterDataUrl: '',

    // Visual effects
    particles: [],
    extrusions: [],
    floatingTexts: [],
    redMarks: [],
    skinNoise: [],
    steamWisps: [],
    pointerVisual: null, // { x, y, active }
    shakeTime: 0,
    shakeMag: 0,
    warnTimeout: null,
    bossBannerTimeout: null,
    toastTimeout: null,

    // 2.5D camera / gesture state
    rotX: 0,
    rotY: 0,
    velRotX: 0,
    velRotY: 0,
    zoom: 1,
    panX: 0,
    panY: 0,
    pointers: new Map(),
    gestureMode: 'idle', // 'idle' | 'rotate' | 'clean' | 'pinch'
    downInfo: null,
    pinchStartDist: 0,
    pinchStartZoom: 1,
    pinchLastMid: null,

    // Canvas layout
    canvasW: 360,
    canvasH: 390,
    worldScale: 1,
    worldOffX: 0,
    worldOffY: 0,
    rafId: null,
    lastFrameTs: 0
  };

  /* ==================== DOM References (100% mapped to v2 index.html) ==================== */

  const dom = {
    // Top bar
    btnBack: document.getElementById('btn-back'),
    txtBack: document.getElementById('txt-back'),
    brandChip: document.getElementById('brand-chip'),
    txtBrandSmall: document.getElementById('txt-brand-small'),
    btnAlbumTop: document.getElementById('btn-album-top'),
    albumCountBadge: document.getElementById('album-count-badge'),
    btnSettingsTop: document.getElementById('btn-settings-top'),
    btnLang: document.getElementById('btn-lang'),

    // Screens
    screenMenu: document.getElementById('screen-menu'),
    screenGame: document.getElementById('screen-game'),
    screenResult: document.getElementById('screen-result'),
    screenAlbum: document.getElementById('screen-album'),
    screenSettings: document.getElementById('screen-settings'),

    // Menu
    txtHeroKicker: document.getElementById('txt-hero-kicker'),
    txtHeroTitle: document.getElementById('txt-hero-title'),
    txtHeroSubtitle: document.getElementById('txt-hero-subtitle'),
    txtDensityLabel: document.getElementById('txt-density-label'),
    txtDensityDesc: document.getElementById('txt-density-desc'),
    densityPicker: document.getElementById('density-picker'),
    stageCards: document.getElementById('stage-cards'),
    btnOpenAlbum: document.getElementById('btn-open-album'),
    txtMenuAlbum: document.getElementById('txt-menu-album'),
    menuAlbumBadge: document.getElementById('menu-album-badge'),
    btnOpenSettings: document.getElementById('btn-open-settings'),
    txtMenuSettings: document.getElementById('txt-menu-settings'),
    txtMenuSettingsSub: document.getElementById('txt-menu-settings-sub'),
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

    // Gameplay HUD
    hudStageName: document.getElementById('hud-stage-name'),
    hudDensityBadge: document.getElementById('hud-density-badge'),
    hudBossBadge: document.getElementById('hud-boss-badge'),
    hudTimer: document.getElementById('hud-timer'),
    btnFinish: document.getElementById('btn-finish'),
    stepIndicatorText: document.getElementById('step-indicator-text'),
    stepGoalText: document.getElementById('step-goal-text'),
    btnNextStep: document.getElementById('btn-next-step'),
    stepDots: document.getElementById('step-dots'),
    txtHudClearedLabel: document.getElementById('txt-hud-cleared-label'),
    hudProgressText: document.getElementById('hud-progress-text'),
    hudProgressFill: document.getElementById('hud-progress-fill'),
    txtHudScoreLabel: document.getElementById('txt-hud-score-label'),
    hudScore: document.getElementById('hud-score'),
    btnModeToggle: document.getElementById('btn-mode-toggle'),
    modeToggleIcon: document.getElementById('mode-toggle-icon'),
    txtModeToggle: document.getElementById('txt-mode-toggle'),
    hudComboPill: document.getElementById('hud-combo-pill'),
    hudBrokenPill: document.getElementById('hud-broken-pill'),
    hudHiddenPill: document.getElementById('hud-hidden-pill'),
    btnResetView: document.getElementById('btn-reset-view'),

    // Banners
    bossBanner: document.getElementById('boss-banner'),
    txtBossBanner: document.getElementById('txt-boss-banner'),
    warnBanner: document.getElementById('warn-banner'),
    txtWarnBanner: document.getElementById('txt-warn-banner'),
    stepToast: document.getElementById('step-toast'),
    txtStepToast: document.getElementById('txt-step-toast'),

    // Viewport & Overlays
    stageViewport: document.getElementById('stage-viewport'),
    stage3d: document.getElementById('stage-3d'),
    canvas: document.getElementById('game-canvas'),
    phaseOverlay: document.getElementById('phase-overlay'),
    phaseBarLabel: document.getElementById('phase-bar-label'),
    phaseBarVal: document.getElementById('phase-bar-val'),
    phaseBarFill: document.getElementById('phase-bar-fill'),
    skincarePicker: document.getElementById('skincare-picker'),
    txtCarePrompt: document.getElementById('txt-care-prompt'),
    btnCareToner: document.getElementById('btn-care-toner'),
    btnCareMask: document.getElementById('btn-care-mask'),
    stageGestureHint: document.getElementById('stage-gesture-hint'),

    // Tool dock
    txtToolDockTitle: document.getElementById('txt-tool-dock-title'),
    toolBossBoost: document.getElementById('tool-boss-boost'),
    txtToolActiveTip: document.getElementById('txt-tool-active-tip'),
    toolList: document.getElementById('tool-list'),

    // Results
    resStageBadge: document.getElementById('res-stage-badge'),
    resBossBadge: document.getElementById('res-boss-badge'),
    resDate: document.getElementById('res-date'),
    txtResGradeLabel: document.getElementById('txt-res-grade-label'),
    resGrade: document.getElementById('res-grade'),
    txtResTotalLabel: document.getElementById('txt-res-total-label'),
    resTotalScore: document.getElementById('res-total-score'),
    txtResGradeRule: document.getElementById('txt-res-grade-rule'),
    txtBaTitle: document.getElementById('txt-ba-title'),
    resBeforeImg: document.getElementById('res-before-img'),
    txtBaBefore: document.getElementById('txt-ba-before'),
    resAfterImg: document.getElementById('res-after-img'),
    txtBaAfter: document.getElementById('txt-ba-after'),
    txtKpiCount: document.getElementById('txt-kpi-count'),
    resKpiCount: document.getElementById('res-kpi-count'),
    txtKpiLongest: document.getElementById('txt-kpi-longest'),
    resKpiLongest: document.getElementById('res-kpi-longest'),
    txtKpiBroken: document.getElementById('txt-kpi-broken'),
    resKpiBroken: document.getElementById('res-kpi-broken'),
    txtKpiRemaining: document.getElementById('txt-kpi-remaining'),
    resKpiRemaining: document.getElementById('res-kpi-remaining'),
    txtKpiTime: document.getElementById('txt-kpi-time'),
    resKpiTime: document.getElementById('res-kpi-time'),
    txtKpiSteam: document.getElementById('txt-kpi-steam'),
    resKpiSteam: document.getElementById('res-kpi-steam'),
    txtKpiCare: document.getElementById('txt-kpi-care'),
    resKpiCare: document.getElementById('res-kpi-care'),
    txtKpiIntact: document.getElementById('txt-kpi-intact'),
    resKpiIntact: document.getElementById('res-kpi-intact'),
    resHiddenCard: document.getElementById('res-hidden-card'),
    resHiddenIcon: document.getElementById('res-hidden-icon'),
    resHiddenTitle: document.getElementById('res-hidden-title'),
    resHiddenDesc: document.getElementById('res-hidden-desc'),
    btnShareCard: document.getElementById('btn-share-card'),
    btnResAlbum: document.getElementById('btn-res-album'),
    txtResBreakdownTitle: document.getElementById('txt-res-breakdown-title'),
    txtResBreakdownSub: document.getElementById('txt-res-breakdown-sub'),
    resBreakdownList: document.getElementById('res-breakdown-list'),
    txtResLbTitle: document.getElementById('txt-res-lb-title'),
    txtResLbSub: document.getElementById('txt-res-lb-sub'),
    resLbList: document.getElementById('res-lb-list'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnToMenu: document.getElementById('btn-to-menu'),

    // Album
    txtAlbumTitle: document.getElementById('txt-album-title'),
    txtAlbumSub: document.getElementById('txt-album-sub'),
    btnAlbumClear: document.getElementById('btn-album-clear'),
    albumGrid: document.getElementById('album-grid'),
    albumEmpty: document.getElementById('album-empty'),
    txtAlbumEmpty: document.getElementById('txt-album-empty'),

    // Settings
    txtSettingsTitle: document.getElementById('txt-settings-title'),
    txtSettingsSub: document.getElementById('txt-settings-sub'),
    txtSetRealism: document.getElementById('txt-set-realism'),
    valRealism: document.getElementById('val-realism'),
    setRealism: document.getElementById('set-realism'),
    txtSetColor: document.getElementById('txt-set-color'),
    setColorGroup: document.getElementById('set-color-group'),
    txtSetSize: document.getElementById('txt-set-size'),
    valSize: document.getElementById('val-size'),
    setSize: document.getElementById('set-size'),
    txtSetDepth: document.getElementById('txt-set-depth'),
    valDepth: document.getElementById('val-depth'),
    setDepth: document.getElementById('set-depth'),
    txtSetHardness: document.getElementById('txt-set-hardness'),
    valHardness: document.getElementById('val-hardness'),
    setHardness: document.getElementById('set-hardness'),
    txtSetRoughness: document.getElementById('txt-set-roughness'),
    valRoughness: document.getElementById('val-roughness'),
    setRoughness: document.getElementById('set-roughness'),
    txtSetToolDiff: document.getElementById('txt-set-tool-diff'),
    setDiffGroup: document.getElementById('set-diff-group'),
    txtSetSound: document.getElementById('txt-set-sound'),
    btnSoundToggle: document.getElementById('btn-sound-toggle'),
    btnSettingsDone: document.getElementById('btn-settings-done'),
    btnSettingsReset: document.getElementById('btn-settings-reset'),

    // Album Lightbox Modal
    albumModal: document.getElementById('album-modal'),
    albumModalImg: document.getElementById('album-modal-img'),
    albumModalCaption: document.getElementById('album-modal-caption'),
    btnModalDownload: document.getElementById('btn-modal-download'),
    btnModalDelete: document.getElementById('btn-modal-delete'),
    btnModalClose: document.getElementById('btn-modal-close')
  };

  const ctx = dom.canvas.getContext('2d');

  function t() {
    return I18N[currentLang];
  }

  /* ==================== Tool Stats & Step Loadout ==================== */

  function rollRunToolStats() {
    const out = {};
    Object.keys(ALL_TOOLS).forEach((id) => {
      const base = ALL_TOOLS[id];
      out[id] = {
        ...base,
        speed: clamp(base.speed + randInt(-6, 6), 25, 96),
        precision: clamp(base.precision + randInt(-5, 5), 35, 98),
        harm: clamp(base.harm + randInt(-4, 4), 8, 85),
        range: Number((base.range * rand(0.95, 1.06)).toFixed(2))
      };
    });
    return out;
  }

  function getEffectiveTool(rawTool) {
    if (!rawTool) {
      return {
        id: 'stick', emoji: '🪡',
        speed: 70, precision: 72, harm: 40, range: 1.1,
        effSpeed: 70, effPrecision: 72, effHarm: 40, effRange: 1.1,
        speedTol: 1.0, angleTol: 1.0, intactBonus: 1.0, boosted: false
      };
    }
    const mul = game.isBossStage ? 1.3 : 1.0;
    return {
      ...rawTool,
      effSpeed: Math.min(100, Math.round(rawTool.speed * mul)),
      effPrecision: Math.min(100, Math.round(rawTool.precision * mul)),
      effHarm: rawTool.harm,
      effRange: rawTool.range * (game.isBossStage ? 1.12 : 1.0),
      speedTol: rawTool.speedTol * (game.isBossStage ? 1.3 : 1.0),
      angleTol: rawTool.angleTol * (game.isBossStage ? 1.2 : 1.0),
      boosted: game.isBossStage
    };
  }

  function getActiveTool() {
    if (!game.stepTools || game.stepTools.length === 0) return null;
    return getEffectiveTool(game.stepTools[game.activeToolIndex] || game.stepTools[0]);
  }

  function getCurrentStepDef() {
    return STAGE_STEPS[game.stageId][game.stepIndex];
  }

  function buildToolsForCurrentStep() {
    const step = getCurrentStepDef();
    if (!step.toolId) {
      game.stepTools = [];
      game.activeToolIndex = 0;
      return;
    }

    const recId = step.toolId;
    const recTool = game.runToolStats[recId] || ALL_TOOLS[recId];

    // Pick 1–2 random companion tools from the remaining 5 tools (total 2–3 tools)
    const companionPool = shuffle(
      Object.keys(ALL_TOOLS).filter((id) => id !== recId && id !== 'strip')
    );
    const companionCount = Math.random() < 0.3 ? 1 : 2;
    const chosenIds = [recId, ...companionPool.slice(0, companionCount)];
    game.stepTools = chosenIds.map((id) => game.runToolStats[id] || ALL_TOOLS[id]);
    game.activeToolIndex = 0;
    game.toolsUsedSet.add(recTool.id);
  }

  /* ==================== Hold-and-Pull State Machine Core ==================== */

  function getToolDiffMultipliers() {
    if (settings.toolDiff === 'easy') {
      return { speedTol: 1.35, angleTol: 1.32, hitRange: 1.18, scraperMax: 1.3 };
    }
    if (settings.toolDiff === 'hard') {
      return { speedTol: 0.72, angleTol: 0.76, hitRange: 0.88, scraperMax: 0.78 };
    }
    return { speedTol: 1.0, angleTol: 1.0, hitRange: 1.0, scraperMax: 1.0 };
  }

  function computeHoldDurationMs(target, tool, steamPct) {
    const depthNorm = clamp(((target.depth + settings.depth) * 0.5 - 1) / 4, 0, 1);
    const hardNorm = clamp(((target.hardness + settings.hardness) * 0.5 - 1) / 4, 0, 1);
    const combined = depthNorm * 0.55 + hardNorm * 0.45;
    let ms = HOLD_MIN_MS + combined * (HOLD_MAX_MS - HOLD_MIN_MS);

    // Steam softens target up to -35% hold time
    const steamFactor = 1 - clamp(steamPct, 0, 100) / 100 * 0.35;
    // Tool speed scales hold time slightly
    const speedFactor = 1.12 - (tool.effSpeed / 100) * 0.28;
    ms = ms * steamFactor * speedFactor;

    return Math.round(clamp(ms, HOLD_MIN_MS, HOLD_MAX_MS));
  }

  function computePullLimits(target, tool, steamPct) {
    const diff = getToolDiffMultipliers();
    const steamSpeedBonus = 1 + (clamp(steamPct, 0, 100) / 100) * 0.35;
    const steamAngleBonus = 1 + (clamp(steamPct, 0, 100) / 100) * 0.22;
    const hardnessPenalty = 1 - clamp((target.hardness + settings.hardness) * 0.5 - 1, 0, 4) * 0.085;
    const roughPenalty = 1 - (settings.roughness - 3) * 0.04;
    const precisionFactor = 0.82 + (tool.effPrecision / 100) * 0.36;

    const maxSpeed = PULL_MAX_SPEED * tool.speedTol * diff.speedTol * steamSpeedBonus * hardnessPenalty * roughPenalty * precisionFactor;
    const maxAngle = clamp(PULL_MAX_ANGLE_RAD * tool.angleTol * diff.angleTol * steamAngleBonus, 0.38, 1.35);
    return { maxSpeed, maxAngle };
  }

  function resetPullMachine() {
    const pm = game.pullMachine;
    if (pm.target && !pm.target.cleared) {
      pm.target.state = 'idle';
      pm.target.holdProgress = 0;
      pm.target.pullProgress = 0;
      pm.target.pullVecX = 0;
      pm.target.pullVecY = 0;
    }
    pm.state = 'idle';
    pm.target = null;
    pm.holdElapsedMs = 0;
    pm.holdRequiredMs = 700;
    pm.emergeNotified = false;
    pm.smoothedSpeed = 0;
  }

  function beginHoldOnTarget(target, worldX, worldY, tool, nowTs) {
    resetPullMachine();
    const pm = game.pullMachine;
    pm.target = target;
    pm.startWorldX = worldX;
    pm.startWorldY = worldY;
    pm.lastWorldX = worldX;
    pm.lastWorldY = worldY;
    pm.lastMoveTs = nowTs;
    pm.smoothedSpeed = 0;
    pm.holdElapsedMs = 0;
    pm.emergeNotified = false;

    if (target.isHiddenBoss) {
      target.revealed = true;
    }

    if (tool.id === 'suction') {
      pm.state = 'suction';
      target.state = 'holding';
      const steamFactor = 1 - (clamp(game.steamPct, 0, 100) / 100) * 0.25;
      const speedFactor = 1.25 - (tool.effSpeed / 100) * 0.4;
      pm.holdRequiredMs = Math.round(
        clamp(SUCTION_BASE_MS * (0.75 + target.depth * 0.14) * steamFactor * speedFactor, 650, 1900)
      );
      return;
    }

    pm.state = 'holding';
    target.state = 'holding';
    pm.holdRequiredMs = computeHoldDurationMs(target, tool, game.steamPct);
  }

  function stepHoldMachine(dtMs, tool) {
    const pm = game.pullMachine;
    if (!pm.target || pm.target.cleared) {
      resetPullMachine();
      return;
    }
    const target = pm.target;

    if (pm.state === 'suction') {
      pm.holdElapsedMs += dtMs;
      const p = clamp(pm.holdElapsedMs / pm.holdRequiredMs, 0, 1);
      target.suctionProgress = p;
      target.holdProgress = p;
      target.indentAnim = 0.85;
      if (p >= 1) {
        completeTargetExtraction(target, tool, 'suction');
        resetPullMachine();
      }
      return;
    }

    if (pm.state === 'holding') {
      pm.holdElapsedMs += dtMs;
      const p = clamp(pm.holdElapsedMs / pm.holdRequiredMs, 0, 1);
      target.holdProgress = p;
      target.indentAnim = 0.75;
      if (p >= 1 && !pm.emergeNotified) {
        pm.emergeNotified = true;
        target.state = 'emerged';
        safeVibrate(14);
        sound.playEmergeReady();
        addFloatingText(target.x, target.y - target.radius - 12, t().floating.emerge, '#4B7756', false);
      }
    }
  }

  function updatePullMove(worldX, worldY, nowTs, tool) {
    const pm = game.pullMachine;
    if (!pm.target || pm.target.cleared) return;
    const target = pm.target;

    const dtSec = Math.max(0.008, (nowTs - pm.lastMoveTs) / 1000);
    const stepDist = Math.hypot(worldX - pm.lastWorldX, worldY - pm.lastWorldY);
    const instSpeed = stepDist / dtSec;
    pm.smoothedSpeed = pm.smoothedSpeed * 0.55 + instSpeed * 0.45;
    pm.lastWorldX = worldX;
    pm.lastWorldY = worldY;
    pm.lastMoveTs = nowTs;

    if (pm.state === 'suction') {
      // If finger drifts too far off target during suction, cancel suction gently
      if (Math.hypot(worldX - target.x, worldY - target.y) > Math.max(26, target.radius * 2.8)) {
        target.suctionProgress = 0;
        resetPullMachine();
      }
      return;
    }

    const dx = worldX - target.x;
    const dy = worldY - target.y;
    const distFromTarget = Math.hypot(dx, dy);

    if (pm.state === 'holding') {
      // If fully emerged and user pulls outward -> enter 'pulling'
      if (target.holdProgress >= 1.0 && distFromTarget >= PULL_START_DIST) {
        pm.state = 'pulling';
        target.state = 'pulling';
      } else if (target.holdProgress < 1.0 && distFromTarget > Math.max(28, target.radius * 3.0)) {
        // Dragged away before emerging
        if (pm.holdElapsedMs < HOLD_MIN_MS) {
          showStepToast(t().toasts.tapNoEffect);
        } else {
          showStepToast(t().toasts.holdLonger);
        }
        resetPullMachine();
        return;
      }
    }

    if (pm.state === 'pulling') {
      const limits = computePullLimits(target, tool, game.steamPct);
      const moveAngle = Math.atan2(dy, dx);
      const angleDiff = Math.abs(normalizeAngle(moveAngle - target.pullAngle));

      // Project pull vector along exit direction
      const exitX = Math.cos(target.pullAngle);
      const exitY = Math.sin(target.pullAngle);
      const projected = dx * exitX + dy * exitY;

      target.pullVecX = dx;
      target.pullVecY = dy;
      target.pullProgress = clamp(projected / PULL_EXTRACT_DIST, 0, 1);

      // Snap check 1: Pulling too fast
      if (distFromTarget > 10 && pm.smoothedSpeed > limits.maxSpeed) {
        snapTarget(target, 'speed');
        resetPullMachine();
        return;
      }

      // Snap check 2: Pulling off exit angle
      if (distFromTarget > 15 && angleDiff > limits.maxAngle) {
        snapTarget(target, 'angle');
        resetPullMachine();
        return;
      }

      // Complete extraction!
      if (target.pullProgress >= 1.0) {
        completeTargetExtraction(target, tool, 'pull');
        resetPullMachine();
      }
    }
  }

  function releaseHoldPull(worldX, worldY) {
    const pm = game.pullMachine;
    if (!pm.target) return;
    const target = pm.target;
    const movedTotal = Math.hypot(worldX - pm.startWorldX, worldY - pm.startWorldY);

    if (pm.state === 'holding') {
      // Simple tap (< 0.4s and minimal drag): NO score, NO extraction, target stays as-is
      if (pm.holdElapsedMs < HOLD_MIN_MS && movedTotal <= TAP_MOVE_LIMIT_PX) {
        showStepToast(t().toasts.tapNoEffect);
      } else if (target.holdProgress < 1.0) {
        showStepToast(t().toasts.holdLonger);
      }
    } else if (pm.state === 'pulling' && target.pullProgress < 1.0) {
      // Released mid-pull without finishing: retracts softly
      showStepToast(t().toasts.holdLonger);
    }

    target.suctionProgress = 0;
    resetPullMachine();
  }

  function snapTarget(target, reason) {
    const tr = t();
    game.totalActions++;
    game.brokenCount++;
    game.combo = 0;

    target.brokenTimes++;
    target.state = 'idle';
    target.holdProgress = 0;
    target.pullProgress = 0;
    target.pullVecX = 0;
    target.pullVecY = 0;
    // Target stays in place but becomes shorter & smaller, re-extractable at discounted score
    target.radius = Math.max(2.6, Number((target.radius * 0.8).toFixed(2)));
    target.mmLength = Number(Math.max(0.8, target.mmLength * 0.65).toFixed(1));

    spawnParticles(target.x, target.y, game.stageId, 6, false);
    triggerShake(0.16, 3.8);
    safeVibrate([15, 20, 15]);
    sound.playSnap();

    addFloatingText(target.x, target.y - 14, tr.floating.snapped, '#C53D34', true);
    showStepToast(reason === 'speed' ? tr.toasts.tooFastSnap : tr.toasts.badAngleSnap);
    renderGameUI();
  }

  function completeTargetExtraction(target, tool, method) {
    if (target.cleared) return;
    const tr = t();
    const now = performance.now();

    target.cleared = true;
    target.state = 'extracted';
    target.holdProgress = 1;
    target.pullProgress = 1;
    target.residue = true;
    target.residueX = clamp(target.x + rand(-9, 9), 30, WORLD_W - 30);
    target.residueY = clamp(target.y + rand(-9, 9), 30, WORLD_H - 30);

    game.totalActions++;
    game.hitActions++;
    game.totalExtractedCount++;

    const isIntact = target.brokenTimes === 0;
    if (isIntact) {
      game.intactCount++;
      game.perfectPulls++;
    }

    if (target.mmLength > game.maxExtractedMm) {
      game.maxExtractedMm = target.mmLength;
    }

    // Combo update
    const comboWindow = 4200 + tool.effSpeed * 22;
    if (now > game.comboExpiresAt && game.combo > 0) {
      game.combo = 0;
    }
    game.combo++;
    if (game.combo > game.maxCombo) game.maxCombo = game.combo;
    game.comboExpiresAt = now + comboWindow;

    // Score calculation (discounted 55% if previously broken; tweezers +40% when intact)
    const basePts = 90 + target.depth * 24 + Math.min(game.combo, 25) * 8;
    const intactMul = isIntact ? (tool.intactBonus || 1.0) : 0.55;
    const earned = Math.round(basePts * intactMul);
    game.liveScore += earned;

    // Burst particles
    const baseBurst = target.isHiddenBoss
      ? randInt(40, 54)
      : game.stageId === 'pimple'
        ? randInt(20, 34)
        : randInt(12, 24);
    const burstCount = baseBurst + target.depth * 2 + (isIntact ? 5 : 0);
    if (burstCount > game.maxBurstParticles) {
      game.maxBurstParticles = burstCount;
    }

    spawnParticles(target.x, target.y, game.stageId, burstCount, true, target.isHiddenBoss);
    spawnExtrusion(target);

    if (target.isHiddenBoss) {
      game.hiddenFound = true;
      game.liveScore += 500;
      triggerShake(0.26, 6);
      safeVibrate([20, 28, 34]);
      sound.playPop(true);
      addFloatingText(target.x, target.y - 22, tr.floating.hiddenPop, '#9B5B08', true);
    } else {
      game.regularCleared++;
      triggerShake(0.11, game.stageId === 'pimple' ? 3.8 : 2.2);
      safeVibrate(game.stageId === 'pimple' ? 22 : 14);
      sound.playPop(false);

      let label = tr.floating.intact;
      if (method === 'suction') label = tr.floating.sucked;
      else if (method === 'scraper') label = tr.floating.scraped;
      else if (!isIntact) label = tr.floating.reExtract;

      if (method !== 'strip') {
        addFloatingText(target.x, target.y - 16, `${label} ${target.mmLength}mm`, isIntact ? '#3E6D49' : '#8C6226', isIntact);
      }
    }

    // Advance current step progress if in a cleaning step
    const step = getCurrentStepDef();
    if (step.kind === 'clean') {
      game.stepProgressCount++;
      evaluateStepReady();
    }

    renderGameUI();
  }

  /* ==================== Anatomy Regions & Target Generation ==================== */

  function isInsideAnatomy(stageId, x, y) {
    if (stageId === 'pore') {
      const inBridge = Math.abs(x - 200) < 48 + (y - 60) * 0.17 && y >= 72 && y <= 272;
      const dxTip = (x - 200) / 76;
      const dyTip = (y - 266) / 68;
      const inTip = dxTip * dxTip + dyTip * dyTip <= 1;
      const dxL = (x - 132) / 48;
      const dyL = (y - 284) / 44;
      const dxR = (x - 268) / 48;
      const dyR = (y - 284) / 44;
      return inBridge || inTip || (dxL * dxL + dyL * dyL <= 1) || (dxR * dxR + dyR * dyR <= 1);
    }
    if (stageId === 'ear') {
      const dx = (x - 206) / 118;
      const dy = (y - 220) / 158;
      return dx * dx + dy * dy <= 0.92 && x >= 112 && x <= 316 && y >= 78 && y <= 360;
    }
    // pimple: cheek & chin
    const dx = (x - 200) / 150;
    const dy = (y - 224) / 160;
    return dx * dx + dy * dy <= 0.96 && y >= 76 && y <= 376;
  }

  function computeNaturalExitAngle(stageId, x, y) {
    if (stageId === 'pore') {
      // Radiate gently outward/upward from nose centerline
      const dx = (x - 200) * 0.65;
      const dy = (y - 265) * 0.35 - 68;
      return Math.atan2(dy, dx) + rand(-0.22, 0.22);
    }
    if (stageId === 'ear') {
      // Point outward away from canal center
      const dx = x - 180;
      const dy = y - 255;
      if (Math.hypot(dx, dy) < 20) return -Math.PI * 0.35 + rand(-0.3, 0.3);
      return Math.atan2(dy, dx) + rand(-0.24, 0.24);
    }
    // pimple: upward-outward from chin/cheek contour
    const dx = (x - 200) * 0.45;
    const dy = -70 + (y - 240) * 0.25;
    return Math.atan2(dy, dx) + rand(-0.35, 0.35);
  }

  function generateSkinNoise(stageId) {
    const count = Math.round(90 + settings.roughness * 55 + settings.realism * 25);
    const dots = [];
    for (let i = 0; i < count; i++) {
      const x = rand(36, WORLD_W - 36);
      const y = rand(36, WORLD_H - 36);
      if (isInsideAnatomy(stageId, x, y)) {
        dots.push({
          x,
          y,
          r: rand(0.6, 1.1 + settings.roughness * 0.26),
          alpha: rand(0.04, 0.06 + settings.roughness * 0.025)
        });
      }
    }
    return dots;
  }

  function generateStageTargets(stageId, density, isBossStage) {
    const range = (DENSITY_SPEC[density] || DENSITY_SPEC.normal)[stageId];
    const desiredCount = randInt(range[0], range[1]);
    const sizeScale = clamp(settings.sizePct / 100, 0.7, 1.4);
    const targets = [];

    // 1. Place 1 Hidden Mini-Boss in a corner hiding spot
    const spot = pick(HIDDEN_SPOTS[stageId]);
    const hiddenBaseR = stageId === 'pimple' ? rand(15, 18) : stageId === 'ear' ? rand(12, 15) : rand(9.5, 12.5);
    const hiddenRadius = Number((hiddenBaseR * sizeScale).toFixed(2));
    const hiddenTarget = {
      id: 'hidden_boss',
      isHiddenBoss: true,
      spotKey: spot.key,
      x: spot.x + rand(-4, 4),
      y: spot.y + rand(-4, 4),
      radius: hiddenRadius,
      baseRadius: hiddenRadius,
      depth: 5,
      hardness: clamp(settings.hardness + 1, 3, 5),
      pullAngle: computeNaturalExitAngle(stageId, spot.x, spot.y),
      state: 'idle',
      holdProgress: 0,
      pullProgress: 0,
      suctionProgress: 0,
      scrapeProgress: 0,
      pullVecX: 0,
      pullVecY: 0,
      brokenTimes: 0,
      cleared: false,
      revealed: false,
      residue: false,
      residueX: spot.x,
      residueY: spot.y,
      indentAnim: 0,
      seed: rand(0, 100),
      angle: rand(-0.6, 0.6),
      mmLength: Number(((hiddenRadius * 0.9 + 7.5 + rand(1.0, 3.2)) * sizeScale).toFixed(1))
    };
    targets.push(hiddenTarget);

    // 2. Pack regular targets naturally inside anatomy
    const denseFactor = density === 'dense' ? 0.76 : density === 'heavy' ? 0.86 : 1.0;
    let attempts = 0;
    const maxAttempts = desiredCount * 38;

    while (targets.length - 1 < desiredCount && attempts < maxAttempts) {
      attempts++;
      const x = rand(66, WORLD_W - 66);
      const y = rand(68, WORLD_H - 64);
      if (!isInsideAnatomy(stageId, x, y)) continue;

      const depth = clamp(
        randInt(Math.max(1, settings.depth - 1), Math.min(5, settings.depth + 1)) + (isBossStage && Math.random() < 0.3 ? 1 : 0),
        1,
        5
      );
      const hardness = clamp(
        randInt(Math.max(1, settings.hardness - 1), Math.min(5, settings.hardness + 1)),
        1,
        5
      );

      let rawR;
      if (stageId === 'pore') {
        rawR = rand(3.5, 6.2) * denseFactor;
      } else if (stageId === 'ear') {
        rawR = rand(5.2, 8.8) * denseFactor;
      } else {
        rawR = rand(7.4, 12.6) * denseFactor;
      }
      const radius = Number(clamp((rawR + depth * 0.25) * sizeScale, 2.8, 17.5).toFixed(2));

      // Spacing relaxes gracefully after many attempts so dense counts always succeed
      const relax = attempts > maxAttempts * 0.55 ? 0.62 : 0.92;
      let overlaps = false;
      for (let i = 0; i < targets.length; i++) {
        const o = targets[i];
        const pad = o.isHiddenBoss ? 8 : (stageId === 'pore' ? 1.4 : 2.8);
        const minDist = (radius + o.radius) * relax + pad;
        if (Math.hypot(x - o.x, y - o.y) < minDist) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const mmBase = stageId === 'pore'
        ? radius * 0.65 + depth * 1.15
        : stageId === 'ear'
          ? radius * 0.62 + depth * 1.05
          : radius * 0.55 + depth * 1.1;

      targets.push({
        id: 't_' + targets.length,
        isHiddenBoss: false,
        x,
        y,
        radius,
        baseRadius: radius,
        depth,
        hardness,
        pullAngle: computeNaturalExitAngle(stageId, x, y),
        state: 'idle',
        holdProgress: 0,
        pullProgress: 0,
        suctionProgress: 0,
        scrapeProgress: 0,
        pullVecX: 0,
        pullVecY: 0,
        brokenTimes: 0,
        cleared: false,
        revealed: true,
        residue: false,
        residueX: x,
        residueY: y,
        indentAnim: 0,
        seed: rand(0, 100),
        angle: rand(-1.0, 1.0),
        mmLength: Number((mmBase * sizeScale + rand(0.2, 1.6)).toFixed(1))
      });
    }

    return { targets, hiddenTarget, regularCount: targets.length - 1 };
  }

  /* ==================== 7-Step Progression Logic ==================== */

  function evaluateStepReady() {
    const step = getCurrentStepDef();
    const remainingRegular = Math.max(0, game.regularTotal - game.regularCleared);
    let ready = false;

    if (step.kind === 'steam') {
      ready = game.steamPct >= 50;
    } else if (step.kind === 'clean') {
      ready = game.stepProgressCount >= step.goalCount || remainingRegular === 0;
    } else if (step.kind === 'strip') {
      ready = game.stripsUsed >= step.goalCount || remainingRegular === 0;
    } else if (step.kind === 'wipe') {
      ready = game.wipeCoveragePct >= step.goalPct;
    } else if (step.kind === 'skincare') {
      ready = game.careCoveragePct >= step.goalPct;
    }

    const wasReady = game.stepReady;
    game.stepReady = ready;

    if (ready && !wasReady) {
      sound.playStepDone();
      safeVibrate([15, 25, 18]);
      if (step.kind !== 'skincare') {
        showStepToast(t().toasts.stepReady);
      }
    }

    updateStepControlsUI();
  }

  function advanceToNextStep() {
    if (!game.active || !game.stepReady) return;
    if (game.stepIndex >= 6) return;

    resetPullMachine();
    game.strip = null;
    game.isSteaming = false;
    game.stepIndex++;
    game.stepProgressCount = 0;
    game.stepReady = false;

    buildToolsForCurrentStep();
    evaluateStepReady();
    sound.playClick();
    safeVibrate(12);
    renderGameUI();
    renderToolbar();
  }

  function showStepToast(msg) {
    dom.txtStepToast.textContent = msg;
    dom.stepToast.classList.remove('hidden');
    if (game.toastTimeout) clearTimeout(game.toastTimeout);
    game.toastTimeout = setTimeout(() => {
      dom.stepToast.classList.add('hidden');
    }, 3200);
  }

  function updateStepControlsUI() {
    const tr = t();
    const step = getCurrentStepDef();
    const stepMeta = tr.steps[game.stageId][game.stepIndex];

    dom.stepIndicatorText.textContent = `${game.stepIndex + 1}/7 ${stepMeta.title}`;
    dom.stepGoalText.textContent = stepMeta.goal;

    // Step dots 1..7
    dom.stepDots.innerHTML = '';
    for (let i = 0; i < 7; i++) {
      const dot = document.createElement('div');
      dot.className = 'step-dot' + (i < game.stepIndex ? ' done' : (i === game.stepIndex ? ' active' : ''));
      dot.textContent = i < game.stepIndex ? '✓' : String(i + 1);
      dom.stepDots.appendChild(dot);
    }

    // Next step button
    if (game.stepIndex < 6) {
      dom.btnNextStep.textContent = tr.nextStepBtn;
      dom.btnNextStep.disabled = !game.stepReady;
      dom.btnNextStep.classList.toggle('ready', game.stepReady);
    } else {
      dom.btnNextStep.textContent = tr.nextStepFinal;
      dom.btnNextStep.disabled = true;
      dom.btnNextStep.classList.remove('ready');
    }

    // Finish button behavior:
    // - Step 1 (steam): disabled (must at least enter cleaning)
    // - Steps 2-6 (cleaning/strip/wipe): enabled for early finish
    // - Step 7 (skincare): disabled until skincare reaches 100%, then pulses!
    if (step.kind === 'steam') {
      dom.btnFinish.textContent = tr.finishEarly;
      dom.btnFinish.disabled = true;
      dom.btnFinish.classList.remove('pulse-highlight');
    } else if (step.kind === 'skincare') {
      dom.btnFinish.textContent = tr.finishComplete;
      dom.btnFinish.disabled = game.careCoveragePct < 100;
      dom.btnFinish.classList.toggle('pulse-highlight', game.careCoveragePct >= 100);
    } else {
      dom.btnFinish.textContent = tr.finishEarly;
      dom.btnFinish.disabled = false;
      const allCleared = game.regularCleared >= game.regularTotal;
      dom.btnFinish.classList.toggle('pulse-highlight', allCleared);
    }

    // Skincare picker overlay visibility (Step 7 only)
    dom.skincarePicker.classList.toggle('hidden', step.kind !== 'skincare');
    dom.txtCarePrompt.textContent = tr.carePrompt;
    dom.btnCareToner.textContent = tr.careToner;
    dom.btnCareMask.textContent = tr.careMask;
    dom.btnCareToner.classList.toggle('active', game.careChoice === 'toner');
    dom.btnCareMask.classList.toggle('active', game.careChoice === 'mask');

    updatePhaseOverlayUI();
    updateGestureHint();
  }

  function updatePhaseOverlayUI() {
    const tr = t();
    const step = getCurrentStepDef();
    const activeTool = getActiveTool();

    let show = false;
    let label = '';
    let pct = 0;

    if (step.kind === 'steam') {
      show = true;
      label = tr.phaseLabels.steam;
      pct = Math.round(game.steamPct);
    } else if (step.kind === 'skincare') {
      show = true;
      label = tr.phaseLabels.skincare;
      pct = Math.round(game.careCoveragePct);
    } else if (activeTool && activeTool.id === 'wipe') {
      show = true;
      label = tr.phaseLabels.wipe;
      pct = Math.round(game.wipeCoveragePct);
    } else if (activeTool && activeTool.id === 'strip' && game.strip) {
      show = true;
      label = game.strip.ready ? tr.phaseLabels.stripReady : tr.phaseLabels.stripWait;
      pct = Math.round(game.strip.bondPct);
    } else if (game.pullMachine.state === 'suction' && game.pullMachine.target) {
      show = true;
      label = tr.phaseLabels.suction;
      pct = Math.round(game.pullMachine.target.suctionProgress * 100);
    }

    dom.phaseOverlay.classList.toggle('hidden', !show);
    if (show) {
      dom.phaseBarLabel.textContent = label;
      dom.phaseBarVal.textContent = `${pct}%`;
      dom.phaseBarFill.style.width = `${clamp(pct, 0, 100)}%`;
    }
  }

  function updateGestureHint() {
    const tr = t();
    if (game.interactMode === 'rotate') {
      dom.stageGestureHint.textContent = tr.gestureHints.rotate;
      return;
    }
    const step = getCurrentStepDef();
    if (step.kind === 'steam') {
      dom.stageGestureHint.textContent = tr.gestureHints.steam;
      return;
    }
    if (step.kind === 'skincare') {
      dom.stageGestureHint.textContent = tr.gestureHints.skincare;
      return;
    }
    const tool = getActiveTool();
    if (!tool) return;
    if (tool.id === 'strip') {
      if (!game.strip) dom.stageGestureHint.textContent = tr.gestureHints.stripPlace;
      else if (!game.strip.ready) dom.stageGestureHint.textContent = tr.gestureHints.stripWait;
      else dom.stageGestureHint.textContent = tr.gestureHints.stripPeel;
    } else if (tr.gestureHints[tool.id]) {
      dom.stageGestureHint.textContent = tr.gestureHints[tool.id];
    }
  }

  /* ==================== Screen Management & Badges ==================== */

  function updateAlbumBadges() {
    const count = loadAlbum().length;
    dom.albumCountBadge.textContent = String(count);
    dom.menuAlbumBadge.textContent = t().menuAlbumCount(count);
  }

  function showScreen(screenName) {
    if (currentScreen === 'game' && screenName !== 'game') {
      // Pause gameplay timer if going to album/settings; stop if going to menu/result
      if (screenName === 'album' || screenName === 'settings') {
        game.paused = true;
        game.pauseStartTs = performance.now();
        stopGameLoop();
      } else {
        stopGameLoop();
      }
    }

    currentScreen = screenName;
    dom.screenMenu.classList.toggle('hidden', screenName !== 'menu');
    dom.screenGame.classList.toggle('hidden', screenName !== 'game');
    dom.screenResult.classList.toggle('hidden', screenName !== 'result');
    dom.screenAlbum.classList.toggle('hidden', screenName !== 'album');
    dom.screenSettings.classList.toggle('hidden', screenName !== 'settings');

    const showBack = screenName !== 'menu';
    dom.btnBack.classList.toggle('hidden', !showBack);
    dom.brandChip.classList.toggle('hidden', showBack);

    if (screenName === 'game' && game.active && game.paused) {
      game.pausedAccumMs += performance.now() - game.pauseStartTs;
      game.paused = false;
      resizeCanvas();
      startGameLoop();
    }

    if (typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function openAlbum() {
    if (currentScreen !== 'album') prevScreen = currentScreen;
    showScreen('album');
    renderAlbumScreen();
  }

  function openSettings() {
    if (currentScreen !== 'settings') prevScreen = currentScreen;
    showScreen('settings');
    renderSettingsScreen();
  }

  function handleBackButton() {
    sound.playClick();
    if (currentScreen === 'album' || currentScreen === 'settings') {
      const targetScreen = prevScreen === 'game' && !game.active ? 'menu' : prevScreen;
      showScreen(targetScreen);
      if (targetScreen === 'menu') renderMenu();
      else if (targetScreen === 'result') renderResultScreen();
      else if (targetScreen === 'game') {
        renderGameUI();
        renderToolbar();
      }
      return;
    }
    goToMenu();
  }

  /* ==================== Menu Rendering & Thumbs ==================== */

  function drawStageThumb(canvas, stageId) {
    const c = canvas.getContext('2d');
    if (!c) return;
    const w = canvas.width;
    const h = canvas.height;
    c.clearRect(0, 0, w, h);

    const bg = c.createRadialGradient(w * 0.5, h * 0.4, 8, w * 0.5, h * 0.5, w * 0.72);
    bg.addColorStop(0, '#F8F0E3');
    bg.addColorStop(1, '#E6D8C3');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    c.save();
    const s = w / 280;
    c.translate(w / 2, h / 2);
    c.scale(s, s);
    c.translate(-WORLD_W / 2, -WORLD_H / 2 - 10);

    drawAnatomyBase(c, stageId, true);

    if (stageId === 'pore') {
      drawPoreMarker(c, 185, 250, 12, 0.5, -Math.PI / 2, false, true);
      drawPoreMarker(c, 224, 272, 10, 0.25, -Math.PI / 2, false, true);
      drawPoreMarker(c, 166, 286, 9, 0.1, -Math.PI / 2, false, true);
      drawPoreMarker(c, 206, 226, 8, 0.15, -Math.PI / 2, false, true);
    } else if (stageId === 'ear') {
      drawEarWaxMarker(c, 204, 240, 18, 0.35, 1.2, false, true);
      drawEarWaxMarker(c, 238, 194, 13, 0.15, 2.5, false, true);
    } else {
      drawPimpleMarker(c, 200, 232, 22, 0.45, false, true);
      drawPimpleMarker(c, 152, 278, 15, 0.2, false, true);
    }
    c.restore();
  }

  function renderDensityPicker() {
    const tr = t();
    dom.txtDensityLabel.textContent = tr.densityLabel;
    dom.txtDensityDesc.textContent = tr.densityDescs[settings.density] || tr.densityDescs.normal;
    const btns = dom.densityPicker.querySelectorAll('.seg-btn');
    btns.forEach((btn) => {
      const d = btn.getAttribute('data-density');
      btn.textContent = tr.densityNames[d] || d;
      btn.classList.toggle('active', d === settings.density);
    });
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

    renderDensityPicker();

    dom.txtMenuAlbum.textContent = tr.menuAlbum;
    dom.txtMenuSettings.textContent = tr.menuSettings;
    dom.txtMenuSettingsSub.textContent = tr.menuSettingsSub;
    updateAlbumBadges();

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
          <canvas class="stage-thumb" width="148" height="148" aria-hidden="true"></canvas>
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
        sound.playClick();
        startStage(stageId);
      });

      dom.stageCards.appendChild(card);
    });
  }

  /* ==================== Start Stage & Game HUD ==================== */

  function clearTimers() {
    if (game.warnTimeout) {
      clearTimeout(game.warnTimeout);
      game.warnTimeout = null;
    }
    if (game.bossBannerTimeout) {
      clearTimeout(game.bossBannerTimeout);
      game.bossBannerTimeout = null;
    }
    if (game.toastTimeout) {
      clearTimeout(game.toastTimeout);
      game.toastTimeout = null;
    }
  }

  function captureCloseUpSnapshot(includeCareGlow = false) {
    try {
      const off = document.createElement('canvas');
      off.width = 300;
      off.height = 300;
      const oc = off.getContext('2d');
      if (!oc) return '';

      oc.fillStyle = '#EFE7DB';
      oc.fillRect(0, 0, 300, 300);

      oc.save();
      const s = 300 / WORLD_W;
      oc.scale(s, s);
      oc.translate(0, -18);

      drawAnatomyBase(oc, game.stageId, false);
      drawSkinNoiseLayer(oc);

      const nowSec = performance.now() / 1000;
      for (let i = 0; i < game.targets.length; i++) {
        drawTarget(oc, game.targets[i], nowSec, true);
      }

      if (includeCareGlow && game.careCoveragePct >= 50) {
        const glow = oc.createRadialGradient(200, 220, 20, 200, 220, 195);
        glow.addColorStop(0, game.careChoice === 'toner' ? 'rgba(130, 205, 232, 0.22)' : 'rgba(170, 225, 190, 0.24)');
        glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
        oc.fillStyle = glow;
        oc.fillRect(0, 0, WORLD_W, WORLD_H);
      }

      oc.restore();
      return off.toDataURL('image/jpeg', 0.82);
    } catch (_) {
      return '';
    }
  }

  function startStage(stageId) {
    clearTimers();
    resetPullMachine();

    const isBossStage = Math.random() < BOSS_STAGE_CHANCE;
    const density = settings.density || 'normal';
    const generated = generateStageTargets(stageId, density, isBossStage);

    game.active = true;
    game.paused = false;
    game.pausedAccumMs = 0;
    game.stageId = stageId;
    game.density = density;
    game.isBossStage = isBossStage;
    game.startTime = performance.now();
    game.elapsedSec = 0;

    // 7-step reset
    game.stepIndex = 0;
    game.stepProgressCount = 0;
    game.stepReady = false;
    game.steamPct = 0;
    game.isSteaming = false;
    game.steamSoundCooldown = 0;
    game.wipeCoveragePct = 0;
    game.wipeCells = new Set();
    game.wipeSnapshotSaved = false;
    game.careChoice = 'toner';
    game.careChosen = false;
    game.careCoveragePct = 0;
    game.careCells = new Set();
    game.careTrails = [];
    game.strip = null;
    game.stripsUsed = 0;

    // Targets
    game.targets = generated.targets;
    game.hiddenTarget = generated.hiddenTarget;
    game.hiddenSpotKey = generated.hiddenTarget.spotKey;
    game.regularTotal = generated.regularCount;
    game.regularCleared = 0;
    game.hiddenFound = false;

    // Tools
    game.runToolStats = rollRunToolStats();
    game.toolsUsedSet = new Set();
    buildToolsForCurrentStep();
    game.interactMode = 'clean';

    // Telemetry
    game.liveScore = 0;
    game.combo = 0;
    game.maxCombo = 0;
    game.comboExpiresAt = 0;
    game.totalActions = 0;
    game.hitActions = 0;
    game.perfectPulls = 0;
    game.missHits = 0;
    game.brokenCount = 0;
    game.skinDamagePenalty = 0;
    game.intactCount = 0;
    game.maxExtractedMm = 0;
    game.maxBurstParticles = 0;
    game.totalExtractedCount = 0;
    game.residuesCollected = 0;

    // Visual FX
    game.particles = [];
    game.extrusions = [];
    game.floatingTexts = [];
    game.redMarks = [];
    game.steamWisps = [];
    game.skinNoise = generateSkinNoise(stageId);
    game.pointerVisual = null;
    game.shakeTime = 0;
    game.shakeMag = 0;

    // Capture BEFORE close-up snapshot before any cleaning!
    game.beforeDataUrl = captureCloseUpSnapshot(false);
    game.afterDataUrl = '';

    // Reset 2.5D view
    resetView(true);
    game.pointers.clear();
    game.gestureMode = 'idle';
    game.downInfo = null;

    dom.warnBanner.classList.add('hidden');
    dom.stepToast.classList.add('hidden');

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
    } else {
      game.rotX = 0;
      game.rotY = 0;
      apply3DTransform();
    }
    updateResetViewBtn();
  }

  function updateResetViewBtn() {
    const moved =
      game.zoom > 1.04 ||
      Math.abs(game.panX) > 6 ||
      Math.abs(game.panY) > 6 ||
      Math.abs(game.rotX) > 3 ||
      Math.abs(game.rotY) > 3;
    dom.btnResetView.classList.toggle('hidden', !moved);
  }

  function toggleInteractMode() {
    game.interactMode = game.interactMode === 'clean' ? 'rotate' : 'clean';
    resetPullMachine();
    game.isSteaming = false;
    sound.playClick();
    safeVibrate(10);
    renderGameUI();
  }

  function renderGameUI() {
    const tr = t();
    const st = tr.stages[game.stageId];

    dom.txtBack.textContent = tr.back;
    dom.btnLang.textContent = tr.langToggle;
    dom.hudStageName.textContent = st.shortName;
    dom.hudDensityBadge.textContent = tr.densityNames[game.density] || game.density;
    dom.hudBossBadge.textContent = tr.bossBadge;
    dom.hudBossBadge.classList.toggle('hidden', !game.isBossStage);

    dom.txtHudClearedLabel.textContent = tr.hudCleared;
    dom.txtHudScoreLabel.textContent = tr.hudScore;
    dom.hudProgressText.textContent = `${game.regularCleared} / ${game.regularTotal}`;
    const pct = game.regularTotal > 0 ? Math.round((game.regularCleared / game.regularTotal) * 100) : 0;
    dom.hudProgressFill.style.width = `${pct}%`;
    dom.hudScore.textContent = formatNumber(Math.max(0, game.liveScore));

    // Mode toggle button
    const isRotate = game.interactMode === 'rotate';
    dom.btnModeToggle.classList.toggle('clean-mode', !isRotate);
    dom.btnModeToggle.classList.toggle('rotate-mode', isRotate);
    dom.modeToggleIcon.textContent = isRotate ? '🔄' : '🎯';
    dom.txtModeToggle.textContent = isRotate ? tr.modeRotate : tr.modeClean;

    dom.hudComboPill.textContent = tr.comboLabel(game.combo);
    dom.hudBrokenPill.textContent = tr.brokenLabel(game.brokenCount);
    dom.hudHiddenPill.textContent = game.hiddenFound ? tr.hiddenFoundHud : tr.hiddenNotFound;
    dom.hudHiddenPill.classList.toggle('found', game.hiddenFound);

    dom.btnResetView.textContent = tr.resetView;
    dom.txtBossBanner.textContent = tr.bossBanner;
    dom.txtWarnBanner.textContent = tr.warnSkin;
    dom.txtToolDockTitle.textContent = tr.toolDockTitle;
    dom.toolBossBoost.textContent = tr.bossBoostTag;
    dom.toolBossBoost.classList.toggle('hidden', !game.isBossStage);
    dom.hudTimer.textContent = formatTime(game.elapsedSec);

    updateStepControlsUI();
  }

  function renderToolbar() {
    const tr = t();
    const step = getCurrentStepDef();
    dom.toolList.innerHTML = '';
    dom.toolList.classList.toggle('two-cols', game.stepTools.length === 2);
    dom.toolList.classList.toggle('four-cols', game.stepTools.length >= 4);

    if (game.stepTools.length === 0) {
      const msg = step.kind === 'steam' ? tr.gestureHints.steam : tr.gestureHints.skincare;
      dom.txtToolActiveTip.textContent = tr.steps[game.stageId][game.stepIndex].title;
      const info = document.createElement('div');
      info.className = 'tool-card active';
      info.style.gridColumn = '1 / -1';
      info.style.minHeight = '54px';
      info.innerHTML = `
        <div class="tool-card-head">
          <span class="tool-emoji" aria-hidden="true">${step.kind === 'steam' ? '♨️' : '🧊'}</span>
          <span class="tool-name">${tr.steps[game.stageId][game.stepIndex].title}</span>
        </div>
        <div style="font-size:12px;color:var(--ink-muted);font-weight:600;">${msg}</div>
      `;
      dom.toolList.appendChild(info);
      return;
    }

    const active = getActiveTool();
    dom.txtToolActiveTip.textContent = active && tr.tools[active.id] ? tr.tools[active.id].tip : '';

    game.stepTools.forEach((rawTool, idx) => {
      const tool = getEffectiveTool(rawTool);
      const isActive = idx === game.activeToolIndex;
      const isRec = step.toolId === rawTool.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-card' + (isActive ? ' active' : '') + (isRec ? ' step-recommended' : '');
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
          resetPullMachine();
          game.activeToolIndex = idx;
          game.toolsUsedSet.add(rawTool.id);
          sound.playClick();
          safeVibrate(10);
          renderToolbar();
          updatePhaseOverlayUI();
          updateGestureHint();
        }
      });

      dom.toolList.appendChild(btn);
    });
  }

  /* ==================== Canvas Sizing & 3D Inverse Raycast ==================== */

  function resizeCanvas() {
    const rect = dom.stageViewport.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 360));
    const h = Math.max(260, Math.round(rect.height || 380));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    game.canvasW = w;
    game.canvasH = h;
    dom.canvas.width = Math.round(w * dpr);
    dom.canvas.height = Math.round(h * dpr);
    if (ctx && typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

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
    const rw = rect.width || game.canvasW;
    const rh = rect.height || game.canvasH;
    const cx = rw / 2;
    const cy = rh / 2;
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

  /* ==================== Target Lookup & Specialized Tool Actions ==================== */

  function findBestTargetAt(wx, wy, tool) {
    let best = null;
    let bestDist = Infinity;
    const diff = getToolDiffMultipliers();
    const reach = (tool ? tool.effRange : 1.0) * diff.hitRange;

    for (let i = 0; i < game.targets.length; i++) {
      const target = game.targets[i];
      if (target.cleared) continue;
      const dist = Math.hypot(wx - target.x, wy - target.y);
      const hitRadius = Math.max(target.radius * 2.1, 15) * reach;
      if (dist <= hitRadius && dist < bestDist) {
        best = target;
        bestDist = dist;
      }
    }
    return { target: best, dist: bestDist };
  }

  function handleSkinMiss(wx, wy, tool) {
    const tr = t();
    game.totalActions++;
    game.missHits++;
    game.combo = 0;

    const harm = tool ? tool.effHarm : 35;
    const penalty = Math.round(55 + harm * 1.35);
    game.skinDamagePenalty += penalty;
    game.liveScore = Math.max(0, game.liveScore - penalty);

    game.redMarks.push({
      x: wx,
      y: wy,
      radius: 14 + (harm / 100) * 14,
      age: 0,
      duration: 6 + (harm / 100) * 5,
      ringAge: 0
    });

    triggerShake(0.2, 4.5);
    safeVibrate([20, 26, 20]);
    sound.playSkinHurt();

    addFloatingText(wx, wy - 14, `${tr.floating.miss} -${penalty}`, '#B93129', true);

    dom.warnBanner.classList.remove('hidden');
    if (game.warnTimeout) clearTimeout(game.warnTimeout);
    game.warnTimeout = setTimeout(() => {
      dom.warnBanner.classList.add('hidden');
    }, 2000);

    renderGameUI();
  }

  // Scraper tool: slow-glide detection
  function handleScraperMove(wx, wy, speed, tool) {
    const diff = getToolDiffMultipliers();
    const maxAllowed = SCRAPER_MAX_SPEED * diff.scraperMax * (game.isBossStage ? 1.25 : 1.0);

    if (speed > maxAllowed) {
      if (!game._scraperWarnCooldown || performance.now() > game._scraperWarnCooldown) {
        game._scraperWarnCooldown = performance.now() + 900;
        addFloatingText(wx, wy - 16, t().floating.tooFast, '#B85D43', false);
        showStepToast(t().toasts.scraperTooFast);
      }
      return;
    }

    if (speed < SCRAPER_MIN_SPEED) return;

    const hitR = 22 * tool.effRange;
    const gain = (0.34 + (tool.effSpeed / 100) * 0.28) * (1 + (game.steamPct / 100) * 0.3);
    for (let i = 0; i < game.targets.length; i++) {
      const tg = game.targets[i];
      if (tg.cleared) continue;
      if (Math.hypot(wx - tg.x, wy - tg.y) <= hitR + tg.radius) {
        if (tg.isHiddenBoss) tg.revealed = true;
        tg.scrapeProgress = clamp(tg.scrapeProgress + gain, 0, 1);
        tg.holdProgress = Math.max(tg.holdProgress, tg.scrapeProgress * 0.85);
        tg.indentAnim = 0.7;
        if (tg.scrapeProgress >= 1) {
          completeTargetExtraction(tg, tool, 'scraper');
        }
      }
    }
  }

  // Peel Strip tool: place -> wait -> fast rip -> multi-extract & Album snapshot!
  function placeStripAt(wx, wy) {
    const w = 128;
    const h = 66;
    const cx = clamp(wx, 75, WORLD_W - 75);
    const cy = clamp(wy, 95, WORLD_H - 95);
    const covered = [];
    for (let i = 0; i < game.targets.length; i++) {
      const tg = game.targets[i];
      if (tg.cleared) continue;
      if (Math.abs(tg.x - cx) <= w * 0.5 && Math.abs(tg.y - cy) <= h * 0.5) {
        covered.push(tg.id);
      }
    }
    game.strip = {
      x: cx,
      y: cy,
      w,
      h,
      placedAt: performance.now(),
      bondPct: 0,
      ready: false,
      coveredIds: covered
    };
    sound.playClick();
    safeVibrate(14);
    updatePhaseOverlayUI();
    updateGestureHint();
  }

  function tryRipStrip(speed, tool) {
    if (!game.strip) return;
    const tr = t();
    if (!game.strip.ready) {
      showStepToast(tr.gestureHints.stripWait);
      return;
    }
    const minSpeed = STRIP_MIN_PEEL_SPEED * (settings.toolDiff === 'easy' ? 0.75 : settings.toolDiff === 'hard' ? 1.2 : 1.0);
    if (speed < minSpeed) {
      showStepToast(tr.toasts.stripTooSlow);
      return;
    }

    // Fast rip succeeded! Extract multiple covered targets
    const strip = game.strip;
    const captureChance = clamp(0.62 + (game.steamPct / 100) * 0.3 + (game.isBossStage ? 0.12 : 0), 0.55, 0.98);
    const pulledTargets = [];

    for (let i = 0; i < game.targets.length; i++) {
      const tg = game.targets[i];
      if (tg.cleared) continue;
      if (Math.abs(tg.x - strip.x) <= strip.w * 0.5 && Math.abs(tg.y - strip.y) <= strip.h * 0.5) {
        if (Math.random() <= captureChance || pulledTargets.length < 2) {
          pulledTargets.push(tg);
        }
      }
    }

    pulledTargets.forEach((tg) => {
      completeTargetExtraction(tg, tool, 'strip');
    });

    sound.playStripPeel();
    triggerShake(0.24, 5.2);
    safeVibrate([22, 24, 32]);

    addFloatingText(strip.x, strip.y - 18, tr.floating.stripPop(pulledTargets.length), '#3E6D49', true);

    // Generate & save macro Strip Snapshot to Album!
    const dataUrl = renderStripAlbumSnapshot(pulledTargets, game.stageId);
    if (dataUrl) {
      const st = tr.stages[game.stageId];
      addAlbumPhoto({
        id: 'strip_' + Date.now() + '_' + randInt(100, 999),
        dataUrl,
        stageId: game.stageId,
        toolType: 'strip',
        count: pulledTargets.length,
        titleZh: I18N.zh.album.stripTitle(I18N.zh.stages[game.stageId].shortName, pulledTargets.length),
        titleEn: I18N.en.album.stripTitle(I18N.en.stages[game.stageId].shortName, pulledTargets.length),
        date: formatDate(Date.now()),
        ts: Date.now()
      });
      showStepToast(tr.toasts.stripSaved);
    }

    game.strip = null;
    game.stripsUsed++;
    evaluateStepReady();
    renderGameUI();
  }

  // Wet Wipe tool: collect residues + coverage -> Album snapshot
  function handleWipeMove(wx, wy) {
    if (!isInsideAnatomy(game.stageId, wx, wy)) return;
    const gx = Math.floor(wx / 26);
    const gy = Math.floor(wy / 26);
    game.wipeCells.add(`${gx}_${gy}`);

    // Collect nearby extracted residues
    for (let i = 0; i < game.targets.length; i++) {
      const tg = game.targets[i];
      if (tg.cleared && tg.residue && Math.hypot(wx - tg.residueX, wy - tg.residueY) < 34) {
        tg.residue = false;
        game.residuesCollected++;
        game.liveScore += 18;
      }
    }

    // Visual moist trail
    game.careTrails.push({ x: wx, y: wy, r: 22, kind: 'wipe', life: 0, maxLife: 1.4 });
    if (game.careTrails.length > 60) game.careTrails.shift();

    // Target ~28 cells across anatomy for 100%
    const targetCells = game.stageId === 'pore' ? 24 : 30;
    game.wipeCoveragePct = clamp((game.wipeCells.size / targetCells) * 100, 0, 100);

    if (!game._wipeSoundTs || performance.now() > game._wipeSoundTs) {
      game._wipeSoundTs = performance.now() + 180;
      sound.playWipe();
    }

    // Auto-save Wet Wipe snapshot to Album once threshold hit
    if (!game.wipeSnapshotSaved && game.wipeCoveragePct >= 75) {
      game.wipeSnapshotSaved = true;
      const collected = Math.max(game.residuesCollected, game.totalExtractedCount);
      const dataUrl = renderWipeAlbumSnapshot(collected, game.stageId);
      if (dataUrl) {
        addAlbumPhoto({
          id: 'wipe_' + Date.now() + '_' + randInt(100, 999),
          dataUrl,
          stageId: game.stageId,
          toolType: 'wipe',
          count: collected,
          titleZh: I18N.zh.album.wipeTitle(I18N.zh.stages[game.stageId].shortName, collected),
          titleEn: I18N.en.album.wipeTitle(I18N.en.stages[game.stageId].shortName, collected),
          date: formatDate(Date.now()),
          ts: Date.now()
        });
        showStepToast(t().toasts.wipeSaved);
      }
    }

    evaluateStepReady();
    updatePhaseOverlayUI();
    dom.hudScore.textContent = formatNumber(Math.max(0, game.liveScore));
  }

  // Step 7 Skincare wipe (Toner or Mask) -> must reach 100% to finish
  function handleSkincareMove(wx, wy) {
    if (!isInsideAnatomy(game.stageId, wx, wy)) return;
    game.careChosen = true;
    const gx = Math.floor(wx / 26);
    const gy = Math.floor(wy / 26);
    game.careCells.add(`${gx}_${gy}`);

    // Soothe red marks rapidly
    for (let i = game.redMarks.length - 1; i >= 0; i--) {
      if (Math.hypot(wx - game.redMarks[i].x, wy - game.redMarks[i].y) < 42) {
        game.redMarks[i].age += 1.6;
      }
    }

    game.careTrails.push({
      x: wx,
      y: wy,
      r: game.careChoice === 'mask' ? 30 : 24,
      kind: game.careChoice,
      life: 0,
      maxLife: 2.2
    });
    if (game.careTrails.length > 75) game.careTrails.shift();

    const targetCells = game.stageId === 'pore' ? 22 : 28;
    game.careCoveragePct = clamp((game.careCells.size / targetCells) * 100, 0, 100);

    if (!game._wipeSoundTs || performance.now() > game._wipeSoundTs) {
      game._wipeSoundTs = performance.now() + 200;
      sound.playWipe();
    }

    evaluateStepReady();
    updatePhaseOverlayUI();
  }

  /* ==================== Macro Album Snapshot Generators ==================== */

  function renderStripAlbumSnapshot(pulledTargets, stageId) {
    try {
      const cnv = document.createElement('canvas');
      cnv.width = 360;
      cnv.height = 270;
      const c = cnv.getContext('2d');
      if (!c) return '';

      const pal = getSecretionPalette(stageId);

      // Warm studio tabletop background
      const bg = c.createLinearGradient(0, 0, 360, 270);
      bg.addColorStop(0, '#F5EFE4');
      bg.addColorStop(1, '#E3D5C0');
      c.fillStyle = bg;
      c.fillRect(0, 0, 360, 270);

      // Peel strip adhesive ribbon (curved charcoal/cream macro strip)
      c.save();
      c.translate(180, 160);
      c.fillStyle = 'rgba(58, 46, 38, 0.14)';
      c.beginPath();
      c.ellipse(0, 28, 146, 48, -0.04, 0, Math.PI * 2);
      c.fill();

      const stripGrad = c.createLinearGradient(-140, -35, 140, 45);
      stripGrad.addColorStop(0, '#3C3632');
      stripGrad.addColorStop(0.5, '#524943');
      stripGrad.addColorStop(1, '#312B27');
      c.fillStyle = stripGrad;
      c.beginPath();
      c.moveTo(-144, -18);
      c.quadraticCurveTo(0, -48, 144, -14);
      c.quadraticCurveTo(132, 34, 0, 48);
      c.quadraticCurveTo(-132, 34, -144, -18);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.16)';
      c.lineWidth = 2;
      c.stroke();

      // Draw actual pulled filaments/chunks standing up like a tiny forest!
      const displayCount = Math.max(pulledTargets.length, 4);
      for (let i = 0; i < displayCount; i++) {
        const tg = pulledTargets[i];
        const px = rand(-112, 112);
        const py = rand(-12, 24);
        const h = tg ? clamp(tg.mmLength * 4.2, 14, 58) : rand(14, 34);
        const thick = tg ? clamp(tg.baseRadius * 0.55, 2.6, 7.5) : rand(2.5, 5);

        if (stageId === 'ear') {
          c.fillStyle = pal.main;
          c.beginPath();
          c.ellipse(px, py - h * 0.25, thick * 1.4, thick * 1.1, rand(-0.6, 0.6), 0, Math.PI * 2);
          c.fill();
          c.fillStyle = pal.dark;
          c.beginPath();
          c.arc(px + 1, py - h * 0.2, thick * 0.55, 0, Math.PI * 2);
          c.fill();
        } else {
          // Sebum/pus pillar rising off black strip
          c.strokeStyle = stageId === 'pore' ? pal.filament : pal.headMid;
          c.lineWidth = thick;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(px, py);
          c.quadraticCurveTo(px + rand(-7, 7), py - h * 0.55, px + rand(-9, 9), py - h);
          c.stroke();

          c.fillStyle = stageId === 'pore' ? pal.highlight : pal.head;
          c.beginPath();
          c.arc(px, py - h * 0.92, thick * 0.45, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.restore();

      // Editorial stamp footer
      c.fillStyle = '#3A2E26';
      c.font = '800 13px "Noto Sans TC", sans-serif';
      c.fillText(`PEEL STRIP MACRO • ${pulledTargets.length} EXTRACTED`, 16, 28);
      c.fillStyle = '#857060';
      c.font = '700 11px "Noto Sans TC", sans-serif';
      c.fillText(formatDate(Date.now()), 16, 254);

      return cnv.toDataURL('image/jpeg', 0.8);
    } catch (_) {
      return '';
    }
  }

  function renderWipeAlbumSnapshot(collectedCount, stageId) {
    try {
      const cnv = document.createElement('canvas');
      cnv.width = 360;
      cnv.height = 270;
      const c = cnv.getContext('2d');
      if (!c) return '';

      const pal = getSecretionPalette(stageId);

      // Soft spa linen surface
      const bg = c.createLinearGradient(0, 0, 360, 270);
      bg.addColorStop(0, '#ECE4D6');
      bg.addColorStop(1, '#DCCEB8');
      c.fillStyle = bg;
      c.fillRect(0, 0, 360, 270);

      // Folded damp white cotton wipe tissue
      c.save();
      c.translate(180, 142);
      c.rotate(-0.04);
      c.fillStyle = 'rgba(58, 46, 38, 0.12)';
      c.fillRect(-124, -76, 254, 162);

      c.fillStyle = '#FCF9F2';
      c.strokeStyle = '#D9CEBC';
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect ? c.roundRect(-126, -82, 252, 164, 16) : c.rect(-126, -82, 252, 164);
      c.fill();
      c.stroke();

      // Embossed waffle texture dots on cotton tissue
      c.fillStyle = 'rgba(180, 166, 146, 0.2)';
      for (let gx = -108; gx <= 108; gx += 18) {
        for (let gy = -64; gy <= 64; gy += 18) {
          c.beginPath();
          c.arc(gx, gy, 1.5, 0, Math.PI * 2);
          c.fill();
        }
      }

      // Collected oil smudges & extracted plugs
      const items = clamp(collectedCount, 6, 48);
      for (let i = 0; i < items; i++) {
        const px = rand(-92, 92);
        const py = rand(-52, 52);
        // Oil halo
        c.fillStyle = stageId === 'ear' ? 'rgba(155, 98, 46, 0.18)' : 'rgba(222, 192, 102, 0.22)';
        c.beginPath();
        c.ellipse(px, py, rand(8, 22), rand(6, 15), rand(0, Math.PI), 0, Math.PI * 2);
        c.fill();

        // Extracted filament / clump resting on tissue
        c.fillStyle = stageId === 'ear' ? pal.main : (stageId === 'pore' ? pal.filament : pal.headMid);
        c.beginPath();
        c.ellipse(px + rand(-4, 4), py + rand(-4, 4), rand(2.5, 6), rand(1.6, 3.5), rand(0, Math.PI), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      c.fillStyle = '#3A2E26';
      c.font = '800 13px "Noto Sans TC", sans-serif';
      c.fillText(`WET WIPE COLLECTION • ${collectedCount} COLLECTED`, 16, 28);
      c.fillStyle = '#857060';
      c.font = '700 11px "Noto Sans TC", sans-serif';
      c.fillText(formatDate(Date.now()), 16, 254);

      return cnv.toDataURL('image/jpeg', 0.8);
    } catch (_) {
      return '';
    }
  }

  /* ==================== Particle, Extrusion & Floating FX ==================== */

  function spawnParticles(x, y, stageId, count, isPop, isBoss = false) {
    const pal = getSecretionPalette(stageId);
    const colors = pal.particles || ['#F2D675', '#E8BF52'];
    const toAdd = Math.min(count, 42);
    for (let i = 0; i < toAdd; i++) {
      if (game.particles.length >= MAX_PARTICLES) {
        game.particles.shift();
      }
      const angle = rand(0, Math.PI * 2);
      const speed = isPop ? rand(45, isBoss ? 210 : 155) : rand(22, 70);
      game.particles.push({
        x: x + rand(-3, 3),
        y: y + rand(-3, 3),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isPop ? rand(18, 65) : 14),
        r: isPop ? rand(1.8, isBoss ? 5.6 : 4.2) : rand(1.3, 2.8),
        color: pick(colors),
        life: 0,
        maxLife: isPop ? rand(0.4, 0.85) : rand(0.25, 0.45)
      });
    }
  }

  function spawnExtrusion(target) {
    game.extrusions.push({
      stageId: game.stageId,
      x: target.x,
      y: target.y,
      vx: Math.cos(target.pullAngle) * rand(55, 110) + rand(-24, 24),
      vy: Math.sin(target.pullAngle) * rand(55, 110) - rand(45, 95),
      rot: target.pullAngle,
      vRot: rand(-4.5, 4.5),
      size: Math.max(5.5, target.baseRadius),
      isBoss: target.isHiddenBoss,
      life: 0,
      maxLife: 0.9
    });
  }

  function addFloatingText(x, y, text, color, big = false) {
    game.floatingTexts.push({
      x: clamp(x, 66, WORLD_W - 66),
      y: clamp(y, 38, WORLD_H - 32),
      text,
      color,
      big,
      life: 0,
      maxLife: big ? 1.1 : 0.85
    });
  }

  function triggerShake(duration, mag) {
    game.shakeTime = Math.max(game.shakeTime, duration);
    game.shakeMag = Math.max(game.shakeMag, mag);
  }

  /* ==================== Pointer / Touch Gesture System ==================== */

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
    if (!game.active || game.paused) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

    // Don't hijack clicks on skincare picker buttons inside viewport
    if (e.target && e.target.closest && e.target.closest('.skincare-picker')) return;

    e.preventDefault();
    try {
      dom.stageViewport.setPointerCapture(e.pointerId);
    } catch (_) {
      // Ignore pointer capture errors
    }

    game.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch zoom & pan works in BOTH clean & rotate modes
    if (game.pointers.size === 2) {
      resetPullMachine();
      game.isSteaming = false;
      game.gestureMode = 'pinch';
      const m = getPinchMetrics();
      game.pinchStartDist = Math.max(10, m.dist);
      game.pinchStartZoom = game.zoom;
      game.pinchLastMid = { x: m.midX, y: m.midY };
      return;
    }

    if (game.pointers.size === 1) {
      const now = performance.now();
      const worldPt = screenToWorld(e.clientX, e.clientY);

      game.downInfo = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastWorldX: worldPt.x,
        lastWorldY: worldPt.y,
        lastTs: now,
        startTime: now
      };
      game.pointerVisual = { x: worldPt.x, y: worldPt.y, active: true };

      // Rotate mode: drag turns 2.5D perspective
      if (game.interactMode === 'rotate') {
        game.gestureMode = 'rotate';
        return;
      }

      // Clean mode: behavior depends on current 7-step kind & active tool
      game.gestureMode = 'clean';
      const step = getCurrentStepDef();

      if (step.kind === 'steam') {
        game.isSteaming = true;
        return;
      }

      if (step.kind === 'skincare') {
        handleSkincareMove(worldPt.x, worldPt.y);
        return;
      }

      const tool = getActiveTool();
      if (!tool) return;

      if (tool.id === 'wipe') {
        handleWipeMove(worldPt.x, worldPt.y);
        return;
      }

      if (tool.id === 'strip') {
        if (!game.strip) {
          placeStripAt(worldPt.x, worldPt.y);
        }
        return;
      }

      if (tool.id === 'scraper') {
        // Scraper activates on slow drag
        return;
      }

      // Hold-and-Pull tools (stick / tweezers) or Vacuum Suction (suction)
      const hit = findBestTargetAt(worldPt.x, worldPt.y, tool);
      if (hit.target) {
        beginHoldOnTarget(hit.target, worldPt.x, worldPt.y, tool, now);
      } else if (isInsideAnatomy(game.stageId, worldPt.x, worldPt.y)) {
        // Pressing empty healthy skin with sharp extraction tools hurts skin
        if (tool.id === 'stick' || tool.id === 'tweezers') {
          handleSkinMiss(worldPt.x, worldPt.y, tool);
        }
      }
    }
  }

  function onPointerMove(e) {
    if (!game.active || game.paused || !game.pointers.has(e.pointerId)) return;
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
      const now = performance.now();
      const dx = e.clientX - game.downInfo.lastX;
      const dy = e.clientY - game.downInfo.lastY;
      game.downInfo.lastX = e.clientX;
      game.downInfo.lastY = e.clientY;

      if (game.gestureMode === 'rotate') {
        const rotStepY = dx * 0.22;
        const rotStepX = -dy * 0.22;
        game.rotY = clamp(game.rotY + rotStepY, -MAX_TILT, MAX_TILT);
        game.rotX = clamp(game.rotX + rotStepX, -MAX_TILT, MAX_TILT);
        game.velRotY = rotStepY * 6;
        game.velRotX = rotStepX * 6;

        if (game.zoom > 1.04) {
          game.panX += dx * 0.85;
          game.panY += dy * 0.85;
          clampPan();
        }
        updateResetViewBtn();
        return;
      }

      const worldPt = screenToWorld(e.clientX, e.clientY);
      const dtSec = Math.max(0.008, (now - game.downInfo.lastTs) / 1000);
      const worldStepDist = Math.hypot(worldPt.x - game.downInfo.lastWorldX, worldPt.y - game.downInfo.lastWorldY);
      const worldSpeed = worldStepDist / dtSec;
      game.downInfo.lastWorldX = worldPt.x;
      game.downInfo.lastWorldY = worldPt.y;
      game.downInfo.lastTs = now;
      game.pointerVisual = { x: worldPt.x, y: worldPt.y, active: true };

      const step = getCurrentStepDef();
      if (step.kind === 'steam') {
        return;
      }
      if (step.kind === 'skincare') {
        handleSkincareMove(worldPt.x, worldPt.y);
        return;
      }

      const tool = getActiveTool();
      if (!tool) return;

      if (tool.id === 'wipe') {
        handleWipeMove(worldPt.x, worldPt.y);
      } else if (tool.id === 'scraper') {
        handleScraperMove(worldPt.x, worldPt.y, worldSpeed, tool);
      } else if (tool.id === 'strip') {
        if (game.strip && worldStepDist > 4) {
          // Check swipe across strip
          const inStrip =
            Math.abs(worldPt.x - game.strip.x) <= game.strip.w * 0.65 &&
            Math.abs(worldPt.y - game.strip.y) <= game.strip.h * 0.75;
          if (inStrip) {
            tryRipStrip(worldSpeed, tool);
          }
        }
      } else if (game.pullMachine.target) {
        updatePullMove(worldPt.x, worldPt.y, now, tool);
      }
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

    if (game.downInfo && game.downInfo.pointerId === e.pointerId) {
      const worldPt = screenToWorld(e.clientX, e.clientY);
      if (game.pullMachine.target) {
        releaseHoldPull(worldPt.x, worldPt.y);
      }
      game.isSteaming = false;
      game.pointerVisual = null;
    }

    if (game.pointers.size === 0) {
      game.gestureMode = 'idle';
      game.downInfo = null;
    }
  }

  function onWheelZoom(e) {
    if (!game.active || game.paused) return;
    e.preventDefault();
    const delta = -e.deltaY * 0.0014;
    game.zoom = clamp(game.zoom + delta, MIN_ZOOM, MAX_ZOOM);
    clampPan();
    updateResetViewBtn();
  }

  /* ==================== Canvas 2D Illustrated Skin & Targets ==================== */

  function drawAnatomyBase(c, stageId, isThumb = false) {
    const realism = settings.realism;

    if (stageId === 'pore') {
      c.save();
      const faceBg = c.createRadialGradient(200, 210, 20, 200, 220, 235);
      faceBg.addColorStop(0, '#F5DFC9');
      faceBg.addColorStop(0.65, '#E9C8AC');
      faceBg.addColorStop(1, '#DDB695');
      c.fillStyle = faceBg;
      c.fillRect(0, 0, WORLD_W, WORLD_H);

      c.fillStyle = `rgba(138, 86, 58, ${(0.1 + realism * 0.02).toFixed(3)})`;
      c.beginPath();
      c.ellipse(200, 326, 128, 52, 0, 0, Math.PI * 2);
      c.fill();

      // Left & Right nostril wings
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

      // Main nose bridge + bulbous tip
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

      // Realistic oily sebum sheen on nose tip (scales with realism)
      const tipHi = c.createRadialGradient(196, 246, 8, 200, 262, 68);
      tipHi.addColorStop(0, `rgba(255, 248, 240, ${(0.38 + realism * 0.07).toFixed(2)})`);
      tipHi.addColorStop(0.5, 'rgba(255, 236, 220, 0.2)');
      tipHi.addColorStop(1, 'rgba(255, 236, 220, 0)');
      c.fillStyle = tipHi;
      c.beginPath();
      c.ellipse(200, 258, 66, 62, 0, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = 'rgba(255, 250, 244, 0.34)';
      c.beginPath();
      c.ellipse(198, 154, 15, 72, 0, 0, Math.PI * 2);
      c.fill();

      // Subtle wing creases & nostrils
      c.strokeStyle = 'rgba(126, 77, 52, 0.36)';
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(132, 286, 48, Math.PI * 0.72, Math.PI * 1.42);
      c.stroke();
      c.beginPath();
      c.arc(268, 286, 48, -Math.PI * 0.42, Math.PI * 0.28);
      c.stroke();

      c.fillStyle = 'rgba(92, 54, 38, 0.56)';
      c.beginPath();
      c.ellipse(152, 326, 24, 10, 0.25, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(248, 326, 24, 10, -0.25, 0, Math.PI * 2);
      c.fill();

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
      c.save();
      const bg = c.createRadialGradient(210, 215, 30, 200, 220, 250);
      bg.addColorStop(0, '#F1D5BC');
      bg.addColorStop(1, '#D8B394');
      c.fillStyle = bg;
      c.fillRect(0, 0, WORLD_W, WORLD_H);

      c.fillStyle = 'rgba(96, 68, 52, 0.16)';
      c.beginPath();
      c.ellipse(222, 226, 134, 174, -0.06, 0, Math.PI * 2);
      c.fill();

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

      c.fillStyle = 'rgba(165, 108, 76, 0.25)';
      c.beginPath();
      c.moveTo(152, 142);
      c.bezierCurveTo(166, 80, 274, 82, 292, 154);
      c.bezierCurveTo(306, 208, 272, 286, 234, 326);
      c.bezierCurveTo(202, 358, 152, 332, 150, 274);
      c.closePath();
      c.fill();

      c.strokeStyle = 'rgba(255, 241, 228, 0.65)';
      c.lineWidth = 18;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(186, 124);
      c.bezierCurveTo(256, 118, 274, 214, 228, 292);
      c.stroke();

      const conchaGrad = c.createRadialGradient(184, 254, 10, 198, 244, 78);
      conchaGrad.addColorStop(0, '#6B422D');
      conchaGrad.addColorStop(0.42, '#A76E4E');
      conchaGrad.addColorStop(0.82, '#D39F7E');
      conchaGrad.addColorStop(1, 'rgba(211, 159, 126, 0)');
      c.fillStyle = conchaGrad;
      c.beginPath();
      c.ellipse(196, 246, 62, 74, -0.18, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = 'rgba(68, 40, 27, 0.72)';
      c.beginPath();
      c.ellipse(178, 258, 24, 30, -0.25, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#F2D2B6';
      c.beginPath();
      c.ellipse(132, 246, 22, 30, 0.15, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(130, 82, 56, 0.36)';
      c.lineWidth = 2.5;
      c.stroke();

      c.strokeStyle = 'rgba(255, 249, 242, 0.5)';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(228, 146, 76, -Math.PI * 0.72, -Math.PI * 0.12);
      c.stroke();
      c.restore();
      return;
    }

    // Pimple stage: Cheek & Chin
    c.save();
    const bg = c.createRadialGradient(195, 195, 30, 200, 230, 260);
    bg.addColorStop(0, '#FAE5D2');
    bg.addColorStop(0.62, '#ECC9AD');
    bg.addColorStop(1, '#D5AA8A');
    c.fillStyle = bg;
    c.fillRect(0, 0, WORLD_W, WORLD_H);

    const blush = c.createRadialGradient(152, 168, 12, 152, 168, 118);
    blush.addColorStop(0, `rgba(222, 128, 112, ${(0.16 + realism * 0.03).toFixed(2)})`);
    blush.addColorStop(1, 'rgba(222, 128, 112, 0)');
    c.fillStyle = blush;
    c.beginPath();
    c.arc(152, 168, 118, 0, Math.PI * 2);
    c.fill();

    const chinHi = c.createRadialGradient(204, 314, 12, 204, 322, 92);
    chinHi.addColorStop(0, 'rgba(255, 248, 240, 0.45)');
    chinHi.addColorStop(1, 'rgba(255, 248, 240, 0)');
    c.fillStyle = chinHi;
    c.beginPath();
    c.ellipse(204, 322, 90, 62, 0, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = 'rgba(138, 86, 62, 0.32)';
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(54, 248);
    c.quadraticCurveTo(96, 384, 206, 398);
    c.quadraticCurveTo(314, 386, 352, 250);
    c.stroke();

    if (!isThumb) {
      c.strokeStyle = 'rgba(176, 102, 86, 0.38)';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(156, 70);
      c.quadraticCurveTo(200, 84, 244, 70);
      c.stroke();

      c.strokeStyle = 'rgba(138, 86, 62, 0.18)';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(174, 278);
      c.quadraticCurveTo(200, 286, 226, 278);
      c.stroke();
    }
    c.restore();
  }

  function drawSkinNoiseLayer(c) {
    c.fillStyle = 'rgba(130, 82, 54, 0.16)';
    for (let i = 0; i < game.skinNoise.length; i++) {
      const d = game.skinNoise[i];
      c.globalAlpha = d.alpha;
      c.beginPath();
      c.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  function drawPoreMarker(c, x, y, radius, emerge, pullAngle, isHidden, isRevealed = true, pullVecX = 0, pullVecY = 0) {
    const pal = getSecretionPalette('pore');
    const realism = settings.realism;
    c.save();
    c.translate(x, y);
    c.globalAlpha = isHidden && !isRevealed ? 0.56 : 1.0;

    // Pore rim shading
    const rim = c.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius * 1.35);
    rim.addColorStop(0, `rgba(102, 60, 38, ${(0.35 + realism * 0.06).toFixed(2)})`);
    rim.addColorStop(0.65, 'rgba(180, 122, 92, 0.22)');
    rim.addColorStop(1, 'rgba(180, 122, 92, 0)');
    c.fillStyle = rim;
    c.beginPath();
    c.arc(0, 0, radius * 1.35, 0, Math.PI * 2);
    c.fill();

    // Emerging / pulled sebum filament!
    const hasPull = Math.hypot(pullVecX, pullVecY) > 3;
    if (emerge > 0.04 || hasPull) {
      const len = radius * (1.2 + emerge * 2.8);
      const tipX = hasPull ? pullVecX : Math.cos(pullAngle) * len;
      const tipY = hasPull ? pullVecY : Math.sin(pullAngle) * len;

      c.save();
      c.strokeStyle = pal.filament;
      c.lineWidth = Math.max(2.6, radius * 0.62);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(tipX * 0.45 + radius * 0.25, tipY * 0.45, tipX, tipY);
      c.stroke();

      c.strokeStyle = pal.highlight;
      c.lineWidth = Math.max(1.1, radius * 0.22);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(tipX * 0.42 + radius * 0.18, tipY * 0.42, tipX * 0.92, tipY * 0.92);
      c.stroke();

      // Oxidized dark plug at the tip of the emerging filament
      c.fillStyle = isHidden ? pal.tipDark : pal.tip;
      c.beginPath();
      c.arc(tipX, tipY, Math.max(1.8, radius * 0.46), 0, Math.PI * 2);
      c.fill();
      c.restore();
    } else {
      // Resting blackhead plug in pore
      const plugGrad = c.createRadialGradient(-radius * 0.15, -radius * 0.15, 0.8, 0, 0, radius * 0.78);
      plugGrad.addColorStop(0, isHidden ? pal.tip : pal.filament);
      plugGrad.addColorStop(0.55, pal.tip);
      plugGrad.addColorStop(1, pal.tipDark);
      c.fillStyle = plugGrad;
      c.beginPath();
      c.ellipse(0, 0, radius * 0.64, radius * 0.56, 0, 0, Math.PI * 2);
      c.fill();

      if (realism >= 3) {
        c.fillStyle = 'rgba(255, 245, 222, 0.52)';
        c.beginPath();
        c.arc(-radius * 0.18, -radius * 0.16, Math.max(0.9, radius * 0.15), 0, Math.PI * 2);
        c.fill();
      }
    }

    c.restore();
  }

  function drawEarWaxMarker(c, x, y, radius, emerge, seed, isHidden, isRevealed = true, pullVecX = 0, pullVecY = 0) {
    const pal = getSecretionPalette('ear');
    c.save();
    c.translate(x, y);
    c.globalAlpha = isHidden && !isRevealed ? 0.58 : 1.0;

    const hasPull = Math.hypot(pullVecX, pullVecY) > 3;
    const offX = hasPull ? pullVecX * 0.65 : 0;
    const offY = hasPull ? pullVecY * 0.65 : -emerge * radius * 0.95;

    // Stretched waxy bridge when pulling
    if (hasPull) {
      c.strokeStyle = pal.mid;
      c.lineWidth = Math.max(2.5, radius * 0.45);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(offX, offY);
      c.stroke();
    }

    c.translate(offX, offY);
    const sc = 1 + emerge * 0.18;
    c.scale(sc, sc);

    c.fillStyle = 'rgba(64, 38, 22, 0.32)';
    c.beginPath();
    c.ellipse(1.5, 3 + emerge * 4, radius * 0.85, radius * 0.62, 0.2, 0, Math.PI * 2);
    c.fill();

    const waxGrad = c.createRadialGradient(-radius * 0.25, -radius * 0.25, 1.5, 0, 0, radius);
    waxGrad.addColorStop(0, pal.main);
    waxGrad.addColorStop(0.55, pal.mid);
    waxGrad.addColorStop(1, pal.dark);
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

    c.fillStyle = 'rgba(252, 220, 168, 0.36)';
    c.beginPath();
    c.ellipse(-radius * 0.22, -radius * 0.2, radius * 0.28, radius * 0.16, -0.4, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  function drawPimpleMarker(c, x, y, radius, emerge, isHidden, isRevealed = true, pullVecX = 0, pullVecY = 0) {
    const pal = getSecretionPalette('pimple');
    const realism = settings.realism;
    c.save();
    c.translate(x, y);
    c.globalAlpha = isHidden && !isRevealed ? 0.62 : 1.0;

    const swell = 1 + emerge * 0.22;
    c.scale(swell, swell);

    // Inflamed halo (scales gently with realism)
    const halo = c.createRadialGradient(0, 0, radius * 0.25, 0, 0, radius * 1.5);
    halo.addColorStop(0, `rgba(205, 76, 64, ${(0.56 + realism * 0.08).toFixed(2)})`);
    halo.addColorStop(0.55, 'rgba(218, 116, 98, 0.42)');
    halo.addColorStop(1, 'rgba(218, 116, 98, 0)');
    c.fillStyle = halo;
    c.beginPath();
    c.arc(0, 0, radius * 1.5, 0, Math.PI * 2);
    c.fill();

    // Raised dome
    const domeGrad = c.createRadialGradient(-radius * 0.25, -radius * 0.25, 1.5, 0, 0, radius * 0.9);
    domeGrad.addColorStop(0, pal.dome);
    domeGrad.addColorStop(0.65, '#C45345');
    domeGrad.addColorStop(1, pal.domeDark);
    c.fillStyle = domeGrad;
    c.beginPath();
    c.arc(0, 0, radius * 0.86, 0, Math.PI * 2);
    c.fill();

    // Emerging pus stream when holding/pulling
    const hasPull = Math.hypot(pullVecX, pullVecY) > 3;
    if (emerge > 0.1 || hasPull) {
      const tipX = hasPull ? pullVecX * 0.8 : 0;
      const tipY = hasPull ? pullVecY * 0.8 : -emerge * radius * 1.5;
      c.strokeStyle = pal.headMid;
      c.lineWidth = Math.max(3, radius * 0.42);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(tipX, tipY);
      c.stroke();

      c.fillStyle = pal.head;
      c.beginPath();
      c.arc(tipX, tipY, radius * 0.28, 0, Math.PI * 2);
      c.fill();
    }

    // Creamy pustule head
    const headR = radius * (0.34 + emerge * 0.2);
    const headGrad = c.createRadialGradient(-headR * 0.2, -headR * 0.2, 1, 0, 0, headR);
    headGrad.addColorStop(0, pal.head);
    headGrad.addColorStop(0.65, pal.headMid);
    headGrad.addColorStop(1, pal.headEdge);
    c.fillStyle = headGrad;
    c.beginPath();
    c.arc(0, 0, headR, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = 'rgba(255, 255, 255, 0.62)';
    c.beginPath();
    c.ellipse(-radius * 0.28, -radius * 0.3, radius * 0.22, radius * 0.12, -0.5, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  function drawTarget(c, target, timeSec, isSnapshot = false) {
    if (target.cleared) {
      // Calmed empty pore dimple
      c.save();
      c.fillStyle = game.stageId === 'pimple' ? 'rgba(205, 134, 118, 0.2)' : 'rgba(130, 88, 62, 0.16)';
      c.beginPath();
      c.arc(target.x, target.y, target.baseRadius * 0.36, 0, Math.PI * 2);
      c.fill();

      // Unwiped extracted residue resting nearby until Wet Wipe clears it
      if (target.residue && !isSnapshot) {
        const pal = getSecretionPalette(game.stageId);
        c.fillStyle = game.stageId === 'ear' ? pal.main : (game.stageId === 'pore' ? pal.filament : pal.headMid);
        c.globalAlpha = 0.85;
        c.beginPath();
        c.ellipse(target.residueX, target.residueY, Math.max(2.2, target.baseRadius * 0.45), Math.max(1.4, target.baseRadius * 0.25), target.seed, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      return;
    }

    const emerge = target.holdProgress;

    // Skin indentation ring during active hold
    if (target.indentAnim > 0.01 && !isSnapshot) {
      c.save();
      c.strokeStyle = `rgba(128, 76, 52, ${(target.indentAnim * 0.42).toFixed(3)})`;
      c.lineWidth = 2.5 + target.indentAnim * 2.5;
      c.beginPath();
      c.arc(target.x, target.y, target.radius * (1.4 - target.indentAnim * 0.2), 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    if (game.stageId === 'pore') {
      drawPoreMarker(c, target.x, target.y, target.radius, emerge, target.pullAngle, target.isHiddenBoss, target.revealed, target.pullVecX, target.pullVecY);
    } else if (game.stageId === 'ear') {
      drawEarWaxMarker(c, target.x, target.y, target.radius, emerge, target.seed, target.isHiddenBoss, target.revealed, target.pullVecX, target.pullVecY);
    } else {
      drawPimpleMarker(c, target.x, target.y, target.radius, emerge, target.isHiddenBoss, target.revealed, target.pullVecX, target.pullVecY);
    }

    if (isSnapshot) return;

    // Shimmer hint on hidden mini-boss when rotated or zoomed
    if (target.isHiddenBoss && !target.revealed) {
      const inspectBoost = (game.zoom - 1) * 0.7 + (Math.abs(game.rotX) + Math.abs(game.rotY)) / 36;
      if (inspectBoost > 0.14) {
        const pulse = 0.26 + 0.2 * Math.sin(timeSec * 4.5);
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

    // Active hold/suction progress ring + exit direction arrow!
    const isActiveTarget = game.pullMachine.target === target;
    if (isActiveTarget || target.scrapeProgress > 0.05) {
      const ringR = Math.max(target.radius + 7, 15);
      const prog = game.pullMachine.state === 'suction'
        ? target.suctionProgress
        : (target.scrapeProgress > 0 && !isActiveTarget ? target.scrapeProgress : target.holdProgress);

      c.save();
      c.strokeStyle = 'rgba(58, 46, 38, 0.24)';
      c.lineWidth = 3.2;
      c.beginPath();
      c.arc(target.x, target.y, ringR, 0, Math.PI * 2);
      c.stroke();

      c.strokeStyle = prog >= 1 ? '#4B7756' : '#C28329';
      c.lineWidth = 3.6;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(target.x, target.y, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
      c.stroke();

      // Once emerged (>= 100% hold), draw exit-direction guide arrow!
      if (isActiveTarget && game.pullMachine.state !== 'suction' && target.holdProgress >= 1.0) {
        const ax = Math.cos(target.pullAngle);
        const ay = Math.sin(target.pullAngle);
        const arrowLen = 36;
        const x1 = target.x + ax * (ringR + 3);
        const y1 = target.y + ay * (ringR + 3);
        const x2 = target.x + ax * (ringR + arrowLen);
        const y2 = target.y + ay * (ringR + arrowLen);

        c.strokeStyle = '#3E6D49';
        c.lineWidth = 3;
        c.setLineDash([5, 4]);
        c.beginPath();
        c.moveTo(x1, y1);
        c.lineTo(x2, y2);
        c.stroke();
        c.setLineDash([]);

        // Arrowhead
        const headLen = 9;
        c.fillStyle = '#3E6D49';
        c.beginPath();
        c.moveTo(x2, y2);
        c.lineTo(x2 - headLen * Math.cos(target.pullAngle - 0.5), y2 - headLen * Math.sin(target.pullAngle - 0.5));
        c.lineTo(x2 - headLen * Math.cos(target.pullAngle + 0.5), y2 - headLen * Math.sin(target.pullAngle + 0.5));
        c.closePath();
        c.fill();
      }
      c.restore();
    }
  }

  function drawSpecialOverlays(c, timeSec) {
    const step = getCurrentStepDef();

    // 1. Warm flush & towel during Steam step
    if (game.steamPct > 0) {
      const warmAlpha = (game.steamPct / 100) * 0.14;
      c.fillStyle = `rgba(232, 146, 118, ${warmAlpha.toFixed(3)})`;
      c.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    if (step.kind === 'steam' && game.isSteaming) {
      // Translucent warm Japanese cotton towel over skin
      c.save();
      c.fillStyle = 'rgba(252, 248, 240, 0.72)';
      c.strokeStyle = 'rgba(194, 175, 149, 0.8)';
      c.lineWidth = 2.5;
      c.beginPath();
      c.roundRect ? c.roundRect(62, 92, 276, 252, 24) : c.rect(62, 92, 276, 252);
      c.fill();
      c.stroke();

      // Subtle towel stripe weave
      c.strokeStyle = 'rgba(184, 93, 67, 0.22)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(76, 314);
      c.lineTo(324, 314);
      c.moveTo(76, 324);
      c.lineTo(324, 324);
      c.stroke();
      c.restore();
    }

    // Steam wisps
    for (let i = 0; i < game.steamWisps.length; i++) {
      const w = game.steamWisps[i];
      const alpha = clamp(1 - w.life / w.maxLife, 0, 1) * 0.42;
      c.fillStyle = `rgba(255, 252, 246, ${alpha.toFixed(3)})`;
      c.beginPath();
      c.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      c.fill();
    }

    // 2. Placed Peel Strip overlay
    if (game.strip) {
      const st = game.strip;
      c.save();
      c.translate(st.x, st.y);
      c.fillStyle = st.ready ? 'rgba(66, 58, 52, 0.86)' : 'rgba(92, 82, 74, 0.7)';
      c.strokeStyle = st.ready ? '#E8C55A' : 'rgba(255, 250, 242, 0.7)';
      c.lineWidth = st.ready ? 3 : 2;
      c.beginPath();
      c.roundRect ? c.roundRect(-st.w / 2, -st.h / 2, st.w, st.h, 14) : c.rect(-st.w / 2, -st.h / 2, st.w, st.h);
      c.fill();
      c.stroke();

      // Bonding progress bar or fast-rip arrows
      c.fillStyle = '#FAF6EE';
      c.font = '800 12px "Noto Sans TC", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      if (!st.ready) {
        c.fillText(`${Math.round(st.bondPct)}%`, 0, 0);
      } else {
        const shift = Math.sin(timeSec * 10) * 6;
        c.fillText('⚡ >>> RIP FAST >>> ⚡', shift, 0);
      }
      c.restore();
    }

    // 3. Wipe & Skincare moisturizing trails
    for (let i = 0; i < game.careTrails.length; i++) {
      const trl = game.careTrails[i];
      const alpha = clamp(1 - trl.life / trl.maxLife, 0, 1);
      const col = trl.kind === 'toner'
        ? `rgba(128, 204, 232, ${(0.34 * alpha).toFixed(3)})`
        : trl.kind === 'mask'
          ? `rgba(162, 224, 186, ${(0.36 * alpha).toFixed(3)})`
          : `rgba(255, 252, 244, ${(0.35 * alpha).toFixed(3)})`;
      c.fillStyle = col;
      c.beginPath();
      c.arc(trl.x, trl.y, trl.r, 0, Math.PI * 2);
      c.fill();
    }

    // Persistent skincare glow in step 7
    if (step.kind === 'skincare' && game.careCoveragePct > 0) {
      const a = (game.careCoveragePct / 100) * 0.2;
      c.fillStyle = game.careChoice === 'toner'
        ? `rgba(125, 200, 230, ${a.toFixed(3)})`
        : `rgba(155, 220, 180, ${a.toFixed(3)})`;
      c.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    // 4. Suction cup visual ring when active
    if (game.pullMachine.state === 'suction' && game.pullMachine.target) {
      const tg = game.pullMachine.target;
      const pulse = 1 + Math.sin(timeSec * 16) * 0.08;
      c.save();
      c.strokeStyle = 'rgba(75, 121, 142, 0.78)';
      c.fillStyle = 'rgba(226, 239, 244, 0.28)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(tg.x, tg.y, 18 * pulse, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    }

    // 5. Active wipe/skincare pad cursor
    if (game.pointerVisual && game.pointerVisual.active) {
      const tool = getActiveTool();
      if (step.kind === 'skincare' || (tool && tool.id === 'wipe')) {
        c.save();
        c.fillStyle = step.kind === 'skincare'
          ? (game.careChoice === 'toner' ? 'rgba(218, 243, 252, 0.85)' : 'rgba(225, 246, 232, 0.85)')
          : 'rgba(252, 249, 242, 0.88)';
        c.strokeStyle = 'rgba(130, 110, 92, 0.45)';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(game.pointerVisual.x, game.pointerVisual.y, 24, 18, -0.25, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.restore();
      }
    }
  }

  /* ==================== Main Render Loop ==================== */

  function renderFrame(dt, now) {
    // 1. Elapsed time & combo timeout
    game.elapsedSec = (now - game.startTime - game.pausedAccumMs) / 1000;
    dom.hudTimer.textContent = formatTime(game.elapsedSec);

    if (game.combo > 0 && now > game.comboExpiresAt) {
      game.combo = 0;
      dom.hudComboPill.textContent = t().comboLabel(0);
    }

    // 2. Steam progression
    const step = getCurrentStepDef();
    if (step.kind === 'steam' && game.isSteaming) {
      game.steamPct = clamp(game.steamPct + dt * 36, 0, 100);
      game.steamSoundCooldown -= dt;
      if (game.steamSoundCooldown <= 0) {
        game.steamSoundCooldown = 0.24;
        sound.playSteam();
      }
      if (Math.random() < 0.55) {
        game.steamWisps.push({
          x: rand(90, 310),
          y: rand(120, 310),
          vy: -rand(24, 52),
          r: rand(10, 26),
          life: 0,
          maxLife: rand(0.7, 1.3)
        });
      }
      evaluateStepReady();
      updatePhaseOverlayUI();
    }

    // 3. Strip adhesion countdown
    if (game.strip && !game.strip.ready) {
      const elapsed = now - game.strip.placedAt;
      game.strip.bondPct = clamp((elapsed / STRIP_WAIT_MS) * 100, 0, 100);
      if (game.strip.bondPct >= 100) {
        game.strip.ready = true;
        sound.playEmergeReady();
        safeVibrate(16);
        updateGestureHint();
      }
      updatePhaseOverlayUI();
    }

    // 4. Hold-and-Pull & Suction time progression
    const activeTool = getActiveTool();
    if (activeTool && (game.pullMachine.state === 'holding' || game.pullMachine.state === 'suction')) {
      stepHoldMachine(dt * 1000, activeTool);
      if (game.pullMachine.state === 'suction') {
        updatePhaseOverlayUI();
      }
    }

    // 5. 2.5D tilt inertia (keeps angle in rotate/clean mode with smooth velocity damping)
    if (game.gestureMode !== 'rotate') {
      const damp = Math.exp(-8 * dt);
      game.velRotX *= damp;
      game.velRotY *= damp;
      game.rotX = clamp(game.rotX + game.velRotX * dt, -MAX_TILT, MAX_TILT);
      game.rotY = clamp(game.rotY + game.velRotY * dt, -MAX_TILT, MAX_TILT);
      if (Math.abs(game.velRotX) < 0.05) game.velRotX = 0;
      if (Math.abs(game.velRotY) < 0.05) game.velRotY = 0;
    }

    if (game.shakeTime > 0) {
      game.shakeTime = Math.max(0, game.shakeTime - dt);
    }

    apply3DTransform();

    // 6. Update animations & transient pools
    for (let i = 0; i < game.targets.length; i++) {
      const tg = game.targets[i];
      if (tg.indentAnim > 0) tg.indentAnim = Math.max(0, tg.indentAnim - dt * 2.8);
    }
    for (let i = game.steamWisps.length - 1; i >= 0; i--) {
      const w = game.steamWisps[i];
      w.life += dt;
      w.y += w.vy * dt;
      w.r += dt * 10;
      if (w.life >= w.maxLife) game.steamWisps.splice(i, 1);
    }
    for (let i = game.careTrails.length - 1; i >= 0; i--) {
      game.careTrails[i].life += dt;
      if (game.careTrails[i].life >= game.careTrails[i].maxLife) game.careTrails.splice(i, 1);
    }
    for (let i = game.redMarks.length - 1; i >= 0; i--) {
      const rm = game.redMarks[i];
      rm.age += dt;
      rm.ringAge += dt;
      if (rm.age >= rm.duration) game.redMarks.splice(i, 1);
    }
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const p = game.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        game.particles.splice(i, 1);
        continue;
      }
      p.vy += 310 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = game.extrusions.length - 1; i >= 0; i--) {
      const ex = game.extrusions[i];
      ex.life += dt;
      if (ex.life >= ex.maxLife) {
        game.extrusions.splice(i, 1);
        continue;
      }
      ex.vy += 330 * dt;
      ex.x += ex.vx * dt;
      ex.y += ex.vy * dt;
      ex.rot += ex.vRot * dt;
    }
    for (let i = game.floatingTexts.length - 1; i >= 0; i--) {
      const ft = game.floatingTexts[i];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        game.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 30 * dt;
    }

    // ==================== Render Canvas ====================
    if (!ctx) return;
    ctx.clearRect(0, 0, game.canvasW, game.canvasH);
    ctx.save();
    ctx.translate(game.worldOffX, game.worldOffY);
    ctx.scale(game.worldScale, game.worldScale);

    drawAnatomyBase(ctx, game.stageId, false);
    drawSkinNoiseLayer(ctx);

    // Redness marks
    for (let i = 0; i < game.redMarks.length; i++) {
      const rm = game.redMarks[i];
      const fade = clamp(1 - rm.age / rm.duration, 0, 1);
      const grad = ctx.createRadialGradient(rm.x, rm.y, 2, rm.x, rm.y, rm.radius);
      grad.addColorStop(0, `rgba(205, 58, 48, ${(0.45 * fade).toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(218, 86, 72, ${(0.22 * fade).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(218, 86, 72, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(rm.x, rm.y, rm.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    const timeSec = now / 1000;
    for (let i = 0; i < game.targets.length; i++) {
      drawTarget(ctx, game.targets[i], timeSec, false);
    }

    // Flying extracted objects
    const pal = getSecretionPalette(game.stageId);
    for (let i = 0; i < game.extrusions.length; i++) {
      const ex = game.extrusions[i];
      const alpha = clamp(1 - ex.life / ex.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ex.x, ex.y);
      ctx.rotate(ex.rot);

      if (ex.stageId === 'pore') {
        const len = ex.size * (ex.isBoss ? 2.4 : 1.85);
        ctx.strokeStyle = pal.filament;
        ctx.lineWidth = Math.max(3.2, ex.size * 0.45);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.45, 0);
        ctx.bezierCurveTo(-len * 0.1, -ex.size * 0.65, len * 0.15, ex.size * 0.55, len * 0.5, -ex.size * 0.15);
        ctx.stroke();

        ctx.fillStyle = pal.tip;
        ctx.beginPath();
        ctx.arc(-len * 0.45, 0, ex.size * 0.25, 0, Math.PI * 2);
        ctx.fill();
      } else if (ex.stageId === 'ear') {
        ctx.fillStyle = pal.mid;
        ctx.beginPath();
        ctx.ellipse(0, 0, ex.size * 0.78, ex.size * 0.55, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.main;
        ctx.beginPath();
        ctx.ellipse(-ex.size * 0.16, -ex.size * 0.1, ex.size * 0.34, ex.size * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pal.head;
        ctx.beginPath();
        ctx.arc(0, 0, ex.size * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = pal.headEdge;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Particles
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

    drawSpecialOverlays(ctx, timeSec);

    // 2.5D specular light sweep
    const lightX = WORLD_W * 0.5 + game.rotY * 7;
    const lightY = WORLD_H * 0.42 - game.rotX * 7;
    const sheen = ctx.createRadialGradient(lightX, lightY, 10, lightX, lightY, 210);
    sheen.addColorStop(0, 'rgba(255, 250, 240, 0.14)');
    sheen.addColorStop(1, 'rgba(255, 250, 240, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Floating feedback text
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < game.floatingTexts.length; i++) {
      const ft = game.floatingTexts[i];
      const alpha = clamp(1 - ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = ft.big ? '800 16px "Noto Sans TC", sans-serif' : '700 13px "Noto Sans TC", sans-serif';
      ctx.lineWidth = 3.5;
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
      if (!game.active || game.paused) return;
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

  /* ==================== Finish Stage & 14-Item Telemetry Report ==================== */

  function computeResultReport() {
    const elapsedSec = Math.max(1, game.elapsedSec);
    const totalCleared = game.totalExtractedCount;
    const regularCleared = game.regularCleared;
    const regularTotal = Math.max(1, game.regularTotal);
    const missedRegular = Math.max(0, regularTotal - regularCleared);
    const cleanRate = regularCleared / regularTotal;
    const intactRate = totalCleared > 0 ? game.intactCount / totalCleared : 0;
    const intactPct = Math.round(intactRate * 100);
    const steamPct = Math.round(game.steamPct);
    const wipePct = Math.round(game.wipeCoveragePct);
    const careDone = game.careCoveragePct >= 100;
    const careKey = careDone ? game.careChoice : 'none';

    const accuracy = game.totalActions > 0 ? game.hitActions / game.totalActions : 0;
    const accuracyPct = Math.round(accuracy * 100);
    const cpm = totalCleared / Math.max(elapsedSec / 60, 0.15);

    // 14 genuine telemetry metrics (matching v1 breakdown keys + v2 depth)
    const scoreLongest = Math.round(game.maxExtractedMm * 48);
    const scoreIntact = Math.round(game.intactCount * (65 + intactRate * 35));
    const scoreBestPop = game.maxBurstParticles * 16;
    const scoreMaxCombo = game.maxCombo * 48;
    const scoreZeroMiss = game.missHits === 0 && totalCleared > 0 ? Math.round(450 + 550 * cleanRate) : 0;
    const scoreSkinDamage = -game.skinDamagePenalty;
    const scoreHandSpeed = totalCleared > 0 ? Math.min(1000, Math.round(cpm * 16)) : 0;
    const scorePrecision = Math.round(accuracy * 900);
    const scoreMissedTargets = Math.max(-1600, Math.round(-missedRegular * (180 / Math.max(1, regularTotal / 18))));
    const scoreHiddenBoss = game.hiddenFound ? 500 : 0;
    const scoreToolMastery = totalCleared > 0
      ? Math.min(900, game.perfectPulls * 18 + game.toolsUsedSet.size * 120)
      : 0;

    const overallCleanPct = clamp(Math.round(cleanRate * 75 + (wipePct / 100) * 25), 0, 100);
    const scoreCleanliness = Math.round((overallCleanPct / 100) * 1450);

    const zeroMissFactor = game.missHits === 0 && totalCleared > 0 ? 1 : Math.max(0, 1 - game.missHits * 0.16);
    const healingIndex = totalCleared > 0
      ? clamp(Math.round(cleanRate * 34 + zeroMissFactor * 20 + (steamPct / 100) * 20 + (careDone ? 26 : (game.careCoveragePct / 100) * 18)), 0, 100)
      : 0;
    const scoreHealing = Math.round(healingIndex * 10);

    const ocdIndex = totalCleared > 0
      ? clamp(Math.round(cleanRate * 48 + intactRate * 22 + (wipePct / 100) * 12 + (careDone ? 10 : 0) + (game.hiddenFound ? 8 : 0)), 0, 100)
      : 0;
    const scoreOcd = Math.round(ocdIndex * 10);

    const items = [
      { key: 'longest',       score: scoreLongest,       args: [game.maxExtractedMm] },
      { key: 'intact',        score: scoreIntact,        args: [game.intactCount, totalCleared, game.brokenCount] },
      { key: 'bestPop',       score: scoreBestPop,       args: [game.maxBurstParticles] },
      { key: 'maxCombo',      score: scoreMaxCombo,      args: [game.maxCombo] },
      { key: 'zeroMiss',      score: scoreZeroMiss,      args: [game.missHits, totalCleared] },
      { key: 'skinDamage',    score: scoreSkinDamage,    args: [game.missHits] },
      { key: 'handSpeed',     score: scoreHandSpeed,     args: [cpm] },
      { key: 'precision',     score: scorePrecision,     args: [accuracyPct, game.hitActions, game.totalActions] },
      { key: 'missedTargets', score: scoreMissedTargets, args: [missedRegular] },
      { key: 'hiddenBoss',    score: scoreHiddenBoss,    args: [game.hiddenFound, game.hiddenSpotKey] },
      { key: 'toolMastery',   score: scoreToolMastery,   args: [game.toolsUsedSet.size, game.perfectPulls] },
      { key: 'cleanliness',   score: scoreCleanliness,   args: [overallCleanPct, wipePct] },
      { key: 'healing',       score: scoreHealing,       args: [healingIndex, steamPct, careKey] },
      { key: 'ocd',           score: scoreOcd,           args: [ocdIndex] }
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

    // v1-compatible leaderboard entry format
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
      density: game.density,
      isBossStage: game.isBossStage,
      date: entry.date,
      totalScore,
      grade,
      totalCleared,
      brokenCount: game.brokenCount,
      missedRegular,
      intactPct,
      steamPct,
      careKey,
      maxExtractedMm: game.maxExtractedMm,
      elapsedSec,
      beforeDataUrl: game.beforeDataUrl,
      afterDataUrl: game.afterDataUrl,
      hiddenFound: game.hiddenFound,
      hiddenSpotKey: game.hiddenSpotKey,
      items,
      leaderboard
    };
  }

  function finishStage() {
    if (!game.active) return;
    const step = getCurrentStepDef();
    if (step.kind === 'skincare' && game.careCoveragePct < 100) {
      showStepToast(t().toasts.needCare100);
      return;
    }

    game.afterDataUrl = captureCloseUpSnapshot(true);
    game.active = false;
    game.paused = false;
    clearTimers();
    resetPullMachine();
    stopGameLoop();

    lastResultData = computeResultReport();
    sound.playStepDone();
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

    dom.resStageBadge.textContent = `${st.shortName} • ${tr.densityNames[r.density] || r.density}`;
    dom.resBossBadge.textContent = tr.bossStageBadge;
    dom.resBossBadge.classList.toggle('hidden', !r.isBossStage);
    dom.resDate.textContent = r.date;

    dom.txtResGradeLabel.textContent = tr.result.gradeLabel;
    dom.resGrade.textContent = r.grade;
    dom.resGrade.className = `poster-grade grade-${r.grade}`;
    dom.txtResTotalLabel.textContent = tr.result.totalLabel;
    dom.resTotalScore.textContent = formatNumber(r.totalScore);
    dom.txtResGradeRule.textContent = tr.result.gradeRule;

    // Before / After close-up comparison
    dom.txtBaTitle.textContent = tr.result.baTitle;
    dom.txtBaBefore.textContent = tr.result.baBefore;
    dom.txtBaAfter.textContent = tr.result.baAfter;
    if (r.beforeDataUrl) dom.resBeforeImg.src = r.beforeDataUrl;
    if (r.afterDataUrl) dom.resAfterImg.src = r.afterDataUrl;

    // 8 KPI cells
    dom.txtKpiCount.textContent = tr.result.kpiCount;
    dom.resKpiCount.textContent = `${r.totalCleared} ${st.unit}`;
    dom.txtKpiLongest.textContent = tr.result.kpiLongest;
    dom.resKpiLongest.textContent = `${r.maxExtractedMm.toFixed(1)} mm`;
    dom.txtKpiBroken.textContent = tr.result.kpiBroken;
    dom.resKpiBroken.textContent = String(r.brokenCount);
    dom.txtKpiRemaining.textContent = tr.result.kpiRemaining;
    dom.resKpiRemaining.textContent = String(r.missedRegular);
    dom.txtKpiTime.textContent = tr.result.kpiTime;
    dom.resKpiTime.textContent = formatTime(r.elapsedSec);
    dom.txtKpiSteam.textContent = tr.result.kpiSteam;
    dom.resKpiSteam.textContent = `${r.steamPct}%`;
    dom.txtKpiCare.textContent = tr.result.kpiCare;
    dom.resKpiCare.textContent = tr.careNames[r.careKey] || tr.careNames.none;
    dom.txtKpiIntact.textContent = tr.result.kpiIntact;
    dom.resKpiIntact.textContent = `${r.intactPct}%`;

    // Hidden Mini-Boss report
    dom.resHiddenCard.classList.toggle('found', r.hiddenFound);
    dom.resHiddenIcon.textContent = r.hiddenFound ? '👑' : '🔍';
    dom.resHiddenTitle.textContent = tr.result.hiddenTitle(st.hiddenName);
    dom.resHiddenDesc.textContent = r.hiddenFound
      ? tr.result.hiddenFoundDesc(spotLabel)
      : tr.result.hiddenMissedDesc(spotLabel);

    dom.btnShareCard.textContent = tr.result.shareCard;
    dom.btnResAlbum.textContent = tr.result.viewAlbum;

    // 14+ Breakdown List
    dom.txtResBreakdownTitle.textContent = tr.result.breakdownTitle;
    dom.txtResBreakdownSub.textContent = tr.result.breakdownSub(r.items.length);
    dom.resBreakdownList.innerHTML = '';

    r.items.forEach((item) => {
      const def = tr.result.items[item.key];
      if (!def) return;
      let args = item.args;
      if (item.key === 'hiddenBoss') {
        args = [item.args[0], spotLabel];
      } else if (item.key === 'healing') {
        args = [item.args[0], item.args[1], tr.careNames[item.args[2]] || tr.careNames.none];
      }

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

  /* ==================== Shareable Result Card Export (Canvas PNG) ==================== */

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function exportShareCard() {
    if (!lastResultData) return;
    const r = lastResultData;
    const tr = t();
    const st = tr.stages[r.stageId];

    const cnv = document.createElement('canvas');
    cnv.width = 720;
    cnv.height = 1020;
    const c = cnv.getContext('2d');
    if (!c) return;

    const renderPoster = (imgBefore, imgAfter) => {
      // Background
      c.fillStyle = '#EFE7DB';
      c.fillRect(0, 0, 720, 1020);

      // Card surface
      c.fillStyle = '#FCF8F1';
      c.strokeStyle = '#DDD0BC';
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect ? c.roundRect(28, 28, 664, 964, 28) : c.rect(28, 28, 664, 964);
      c.fill();
      c.stroke();

      // Header
      c.fillStyle = '#B85D43';
      c.font = '800 16px "Noto Sans TC", sans-serif';
      c.fillText('DERM CLEANING STUDIO • V2', 58, 76);
      c.fillStyle = '#3A2E26';
      c.font = '800 34px "Noto Serif TC", Georgia, serif';
      c.fillText(`${tr.appTitle} — ${st.shortName}`, 58, 120);

      c.fillStyle = '#6C594B';
      c.font = '700 17px "Noto Sans TC", sans-serif';
      c.fillText(`${tr.densityNames[r.density] || r.density}  ·  ${r.date}${r.isBossStage ? '  ·  👑 BOSS' : ''}`, 58, 152);

      // Grade & Score Box
      c.fillStyle = '#F5EFE4';
      c.strokeStyle = '#DDD0BC';
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect ? c.roundRect(56, 174, 608, 122, 18) : c.rect(56, 174, 608, 122);
      c.fill();
      c.stroke();

      const gradeColors = { S: '#F6DFAA', A: '#D9EBDD', B: '#EFE3D2', C: '#F5DDD9' };
      const gradeInk = { S: '#7C4904', A: '#2D5C38', B: '#5C4636', C: '#8B342B' };
      c.fillStyle = gradeColors[r.grade] || '#EFE3D2';
      c.beginPath();
      c.roundRect ? c.roundRect(78, 194, 84, 84, 16) : c.rect(78, 194, 84, 84);
      c.fill();

      c.fillStyle = gradeInk[r.grade] || '#3A2E26';
      c.font = '900 54px "Noto Serif TC", Georgia, serif';
      c.textAlign = 'center';
      c.fillText(r.grade, 120, 254);

      c.textAlign = 'left';
      c.fillStyle = '#937E6D';
      c.font = '700 16px "Noto Sans TC", sans-serif';
      c.fillText(tr.result.totalLabel, 186, 214);
      c.fillStyle = '#3A2E26';
      c.font = '900 52px "Noto Serif TC", Georgia, serif';
      c.fillText(formatNumber(r.totalScore), 186, 268);

      // Before / After images
      const boxY = 320;
      const boxSize = 290;
      c.fillStyle = '#EADCC8';
      c.fillRect(56, boxY, boxSize, boxSize);
      c.fillRect(374, boxY, boxSize, boxSize);
      if (imgBefore) c.drawImage(imgBefore, 56, boxY, boxSize, boxSize);
      if (imgAfter) c.drawImage(imgAfter, 374, boxY, boxSize, boxSize);

      c.strokeStyle = '#DDD0BC';
      c.lineWidth = 2;
      c.strokeRect(56, boxY, boxSize, boxSize);
      c.strokeRect(374, boxY, boxSize, boxSize);

      c.fillStyle = '#6C594B';
      c.font = '800 15px "Noto Sans TC", sans-serif';
      c.textAlign = 'center';
      c.fillText(tr.result.baBefore, 56 + boxSize / 2, boxY + boxSize + 24);
      c.fillText(tr.result.baAfter, 374 + boxSize / 2, boxY + boxSize + 24);

      // 8 KPI Grid (4 cols x 2 rows)
      const kpis = [
        [tr.result.kpiCount, `${r.totalCleared} ${st.unit}`],
        [tr.result.kpiLongest, `${r.maxExtractedMm.toFixed(1)} mm`],
        [tr.result.kpiBroken, String(r.brokenCount)],
        [tr.result.kpiRemaining, String(r.missedRegular)],
        [tr.result.kpiTime, formatTime(r.elapsedSec)],
        [tr.result.kpiSteam, `${r.steamPct}%`],
        [tr.result.kpiCare, tr.careNames[r.careKey] || tr.careNames.none],
        [tr.result.kpiIntact, `${r.intactPct}%`]
      ];
      kpis.forEach((pair, idx) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        const kx = 56 + col * 155;
        const ky = 660 + row * 94;
        c.fillStyle = '#F3ECE0';
        c.strokeStyle = '#DDD0BC';
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect ? c.roundRect(kx, ky, 143, 82, 12) : c.rect(kx, ky, 143, 82);
        c.fill();
        c.stroke();

        c.fillStyle = '#937E6D';
        c.font = '700 14px "Noto Sans TC", sans-serif';
        c.textAlign = 'center';
        c.fillText(pair[0], kx + 71, ky + 28);
        c.fillStyle = '#3A2E26';
        c.font = '900 20px "Noto Serif TC", Georgia, serif';
        c.fillText(pair[1], kx + 71, ky + 60);
      });

      // Hidden Mini-Boss footer callout
      c.fillStyle = r.hiddenFound ? '#F9EED7' : '#F3ECE0';
      c.strokeStyle = r.hiddenFound ? '#DDA94B' : '#C2AF95';
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect ? c.roundRect(56, 862, 608, 86, 16) : c.rect(56, 862, 608, 86);
      c.fill();
      c.stroke();

      c.textAlign = 'left';
      c.fillStyle = '#3A2E26';
      c.font = '800 18px "Noto Sans TC", sans-serif';
      c.fillText(`${r.hiddenFound ? '👑' : '🔍'} ${tr.result.hiddenTitle(st.hiddenName)}`, 76, 896);
      c.fillStyle = '#6C594B';
      c.font = '600 15px "Noto Sans TC", sans-serif';
      const spotLabel = tr.spots[r.hiddenSpotKey] || r.hiddenSpotKey;
      const desc = r.hiddenFound ? tr.result.hiddenFoundDesc(spotLabel) : tr.result.hiddenMissedDesc(spotLabel);
      c.fillText(desc.slice(0, 44), 76, 926);

      const pngUrl = cnv.toDataURL('image/png');
      downloadDataUrl(pngUrl, `pore-clean-${r.stageId}-${r.date}.png`);
    };

    const loadImg = (src) => new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

    Promise.all([loadImg(r.beforeDataUrl), loadImg(r.afterDataUrl)]).then(([b, a]) => {
      renderPoster(b, a);
    });
  }

  /* ==================== Album Screen & Lightbox Modal ==================== */

  function renderAlbumScreen() {
    const tr = t();
    dom.txtBack.textContent = tr.back;
    dom.btnLang.textContent = tr.langToggle;
    dom.txtAlbumTitle.textContent = tr.album.title;
    dom.txtAlbumSub.textContent = tr.album.sub;
    dom.btnAlbumClear.textContent = tr.album.clear;
    dom.txtAlbumEmpty.textContent = tr.album.empty;
    dom.btnModalDownload.textContent = tr.album.download;
    dom.btnModalDelete.textContent = tr.album.del;
    dom.btnModalClose.textContent = tr.album.close;

    const photos = loadAlbum();
    updateAlbumBadges();
    dom.albumGrid.innerHTML = '';
    dom.albumEmpty.classList.toggle('hidden', photos.length > 0);
    dom.btnAlbumClear.disabled = photos.length === 0;

    photos.forEach((photo) => {
      const card = document.createElement('div');
      card.className = 'album-card';
      const title = currentLang === 'zh'
        ? (photo.titleZh || `${tr.stages[photo.stageId]?.shortName || '護理'}`)
        : (photo.titleEn || `${tr.stages[photo.stageId]?.shortName || 'Care'}`);

      card.innerHTML = `
        <button class="album-thumb-btn" type="button">
          <img class="album-thumb-img" src="${photo.dataUrl}" alt="${title}" />
        </button>
        <div class="album-meta">
          <div class="album-meta-text">
            <span class="album-meta-title">${title}</span>
            <span class="album-meta-date">${photo.date || ''}</span>
          </div>
          <button class="album-del-btn" type="button" aria-label="${tr.album.del}">🗑️</button>
        </div>
      `;

      card.querySelector('.album-thumb-btn').addEventListener('click', () => {
        openAlbumModal(photo, title);
      });

      card.querySelector('.album-del-btn').addEventListener('click', () => {
        sound.playClick();
        deleteAlbumPhoto(photo.id);
        renderAlbumScreen();
      });

      dom.albumGrid.appendChild(card);
    });
  }

  function openAlbumModal(photo, caption) {
    activeModalPhotoId = photo.id;
    dom.albumModalImg.src = photo.dataUrl;
    dom.albumModalCaption.textContent = `${caption} · ${photo.date || ''}`;
    dom.albumModal.classList.remove('hidden');
  }

  function closeAlbumModal() {
    activeModalPhotoId = null;
    dom.albumModal.classList.add('hidden');
  }

  /* ==================== Settings Screen ==================== */

  function renderSettingsScreen() {
    const tr = t();
    dom.txtBack.textContent = tr.back;
    dom.btnLang.textContent = tr.langToggle;
    dom.txtSettingsTitle.textContent = tr.settings.title;
    dom.txtSettingsSub.textContent = tr.settings.sub;

    dom.txtSetRealism.textContent = tr.settings.realism;
    dom.setRealism.value = String(settings.realism);
    dom.valRealism.textContent = `${settings.realism} / 5`;

    dom.txtSetColor.textContent = tr.settings.color;
    dom.setColorGroup.querySelectorAll('.seg-btn').forEach((btn) => {
      const c = btn.getAttribute('data-color');
      btn.textContent = tr.settings.colors[c] || c;
      btn.classList.toggle('active', c === settings.color);
    });

    dom.txtSetSize.textContent = tr.settings.size;
    dom.setSize.value = String(settings.sizePct);
    dom.valSize.textContent = `${(settings.sizePct / 100).toFixed(2).replace(/0$/, '')}×`;

    dom.txtSetDepth.textContent = tr.settings.depth;
    dom.setDepth.value = String(settings.depth);
    dom.valDepth.textContent = `${settings.depth} / 5`;

    dom.txtSetHardness.textContent = tr.settings.hardness;
    dom.setHardness.value = String(settings.hardness);
    dom.valHardness.textContent = `${settings.hardness} / 5`;

    dom.txtSetRoughness.textContent = tr.settings.roughness;
    dom.setRoughness.value = String(settings.roughness);
    dom.valRoughness.textContent = `${settings.roughness} / 5`;

    dom.txtSetToolDiff.textContent = tr.settings.toolDiff;
    dom.setDiffGroup.querySelectorAll('.seg-btn').forEach((btn) => {
      const d = btn.getAttribute('data-tooldiff');
      btn.textContent = tr.settings.diffs[d] || d;
      btn.classList.toggle('active', d === settings.toolDiff);
    });

    dom.txtSetSound.textContent = tr.settings.sound;
    dom.btnSoundToggle.classList.toggle('on', settings.sound);
    dom.btnSoundToggle.setAttribute('aria-pressed', settings.sound ? 'true' : 'false');
    dom.btnSoundToggle.textContent = settings.sound ? tr.settings.soundOn : tr.settings.soundOff;

    dom.btnSettingsDone.textContent = tr.settings.done;
    dom.btnSettingsReset.textContent = tr.settings.reset;
  }

  /* ==================== Language Switch & Navigation ==================== */

  function toggleLanguage() {
    currentLang = currentLang === 'zh' ? 'en' : 'zh';
    storageSet(LANG_KEY, currentLang);
    document.documentElement.lang = currentLang === 'zh' ? 'zh-Hant' : 'en';
    sound.playClick();

    updateAlbumBadges();
    if (currentScreen === 'menu') {
      renderMenu();
    } else if (currentScreen === 'game') {
      renderGameUI();
      renderToolbar();
    } else if (currentScreen === 'result') {
      renderResultScreen();
    } else if (currentScreen === 'album') {
      renderAlbumScreen();
    } else if (currentScreen === 'settings') {
      renderSettingsScreen();
    }
  }

  function goToMenu() {
    game.active = false;
    game.paused = false;
    clearTimers();
    resetPullMachine();
    stopGameLoop();
    showScreen('menu');
    renderMenu();
  }

  /* ==================== Event Wiring ==================== */

  function initEvents() {
    // Top bar
    dom.btnLang.addEventListener('click', toggleLanguage);
    dom.btnBack.addEventListener('click', handleBackButton);
    dom.btnAlbumTop.addEventListener('click', () => {
      sound.playClick();
      openAlbum();
    });
    dom.btnSettingsTop.addEventListener('click', () => {
      sound.playClick();
      openSettings();
    });

    // Menu actions
    dom.btnOpenAlbum.addEventListener('click', () => {
      sound.playClick();
      openAlbum();
    });
    dom.btnOpenSettings.addEventListener('click', () => {
      sound.playClick();
      openSettings();
    });

    dom.densityPicker.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.seg-btn') : null;
      if (!btn) return;
      const d = btn.getAttribute('data-density');
      if (d && DENSITY_SPEC[d]) {
        settings.density = d;
        saveSettings();
        sound.playClick();
        renderDensityPicker();
      }
    });

    // Gameplay HUD actions
    dom.btnFinish.addEventListener('click', finishStage);
    dom.btnNextStep.addEventListener('click', advanceToNextStep);
    dom.btnModeToggle.addEventListener('click', toggleInteractMode);
    dom.btnResetView.addEventListener('click', () => {
      sound.playClick();
      resetView(false);
    });

    dom.btnCareToner.addEventListener('click', () => {
      game.careChoice = 'toner';
      game.careChosen = true;
      sound.playClick();
      updateStepControlsUI();
    });
    dom.btnCareMask.addEventListener('click', () => {
      game.careChoice = 'mask';
      game.careChosen = true;
      sound.playClick();
      updateStepControlsUI();
    });

    // Result actions
    dom.btnShareCard.addEventListener('click', () => {
      sound.playClick();
      exportShareCard();
    });
    dom.btnResAlbum.addEventListener('click', () => {
      sound.playClick();
      openAlbum();
    });
    dom.btnPlayAgain.addEventListener('click', () => {
      sound.playClick();
      if (lastResultData) startStage(lastResultData.stageId);
      else goToMenu();
    });
    dom.btnToMenu.addEventListener('click', () => {
      sound.playClick();
      goToMenu();
    });

    // Album actions
    dom.btnAlbumClear.addEventListener('click', () => {
      sound.playClick();
      clearAlbumAll();
      renderAlbumScreen();
    });
    dom.btnModalClose.addEventListener('click', () => {
      sound.playClick();
      closeAlbumModal();
    });
    dom.btnModalDownload.addEventListener('click', () => {
      sound.playClick();
      const photo = loadAlbum().find((p) => p.id === activeModalPhotoId);
      if (photo && photo.dataUrl) {
        downloadDataUrl(photo.dataUrl, `pore-clean-${photo.toolType || 'snap'}-${photo.date || 'photo'}.jpg`);
      }
    });
    dom.btnModalDelete.addEventListener('click', () => {
      sound.playClick();
      if (activeModalPhotoId) {
        deleteAlbumPhoto(activeModalPhotoId);
        closeAlbumModal();
        renderAlbumScreen();
      }
    });
    dom.albumModal.addEventListener('click', (e) => {
      if (e.target === dom.albumModal) closeAlbumModal();
    });

    // Settings sliders & segmented buttons
    dom.setRealism.addEventListener('input', () => {
      settings.realism = clamp(Number(dom.setRealism.value), 1, 5);
      dom.valRealism.textContent = `${settings.realism} / 5`;
      saveSettings();
    });
    dom.setSize.addEventListener('input', () => {
      settings.sizePct = clamp(Number(dom.setSize.value), 70, 140);
      dom.valSize.textContent = `${(settings.sizePct / 100).toFixed(2).replace(/0$/, '')}×`;
      saveSettings();
    });
    dom.setDepth.addEventListener('input', () => {
      settings.depth = clamp(Number(dom.setDepth.value), 1, 5);
      dom.valDepth.textContent = `${settings.depth} / 5`;
      saveSettings();
    });
    dom.setHardness.addEventListener('input', () => {
      settings.hardness = clamp(Number(dom.setHardness.value), 1, 5);
      dom.valHardness.textContent = `${settings.hardness} / 5`;
      saveSettings();
    });
    dom.setRoughness.addEventListener('input', () => {
      settings.roughness = clamp(Number(dom.setRoughness.value), 1, 5);
      dom.valRoughness.textContent = `${settings.roughness} / 5`;
      saveSettings();
    });

    dom.setColorGroup.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.seg-btn') : null;
      if (!btn) return;
      const c = btn.getAttribute('data-color');
      if (['pale', 'natural', 'dark'].includes(c)) {
        settings.color = c;
        saveSettings();
        sound.playClick();
        renderSettingsScreen();
      }
    });

    dom.setDiffGroup.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.seg-btn') : null;
      if (!btn) return;
      const d = btn.getAttribute('data-tooldiff');
      if (['easy', 'normal', 'hard'].includes(d)) {
        settings.toolDiff = d;
        saveSettings();
        sound.playClick();
        renderSettingsScreen();
      }
    });

    dom.btnSoundToggle.addEventListener('click', () => {
      settings.sound = !settings.sound;
      saveSettings();
      if (settings.sound) sound.playStepDone();
      renderSettingsScreen();
    });

    dom.btnSettingsDone.addEventListener('click', () => {
      saveSettings();
      if (game.active) {
        game.skinNoise = generateSkinNoise(game.stageId);
      }
      handleBackButton();
    });

    dom.btnSettingsReset.addEventListener('click', () => {
      settings = { ...DEFAULT_SETTINGS };
      saveSettings();
      sound.playClick();
      renderSettingsScreen();
    });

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
        if (e.target && e.target.closest && e.target.closest('.stage-viewport')) {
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

  /* ==================== Optional Test Hook (Node Self-Test Only) ==================== */

  if (typeof window !== 'undefined' && window.__POP_CLEAN_ENABLE_TEST_HOOK__) {
    window.__POP_CLEAN_TEST__ = {
      STORAGE_PREFIX,
      HOLD_MIN_MS,
      HOLD_MAX_MS,
      PULL_EXTRACT_DIST,
      PULL_MAX_SPEED,
      PULL_MAX_ANGLE_RAD,
      BOSS_STAGE_CHANCE,
      STAGE_IDS,
      dom,
      game,
      getSettings: () => settings,
      startStage,
      finishStage,
      advanceToNextStep,
      toggleInteractMode,
      toggleLanguage,
      beginHoldOnTarget,
      stepHoldMachine,
      updatePullMove,
      releaseHoldPull,
      computeHoldDurationMs,
      computePullLimits,
      handleScraperMove,
      placeStripAt,
      tryRipStrip,
      handleWipeMove,
      handleSkincareMove,
      loadLeaderboard,
      saveScoreToLeaderboard,
      loadAlbum,
      addAlbumPhoto,
      getActiveTool,
      getCurrentStepDef,
      renderFrame
    };
  }

  /* ==================== Bootstrap ==================== */

  document.documentElement.lang = currentLang === 'zh' ? 'zh-Hant' : 'en';
  initEvents();
  showScreen('menu');
  renderMenu();
})();
