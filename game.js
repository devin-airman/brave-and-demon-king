/* =========================================================
   遊戲核心狀態與邏輯 (game.js - 第十二版 v12)
   包含：方案 B 標準平衡數值、左上角「測試者」按鈕（999 無敵套裝＋自由選層）、
   頂部面板「物攻｜物防｜魔攻｜魔防」位置對調、雙模式穿盾與花色加成、
   一階段魔王掙扎／暴走（擊敗前保密前勇者身分）、勇者之劍殘魂燃燒、
   二階段心魔戰（半血前保密真名只顯示 @$+%^&¥，半血後顯露真名文字.沙坦）
   ========================================================= */
let hero, floor, round, turn, floorDeck, enemy, gameOver;
let lastHeroHp = HERO_BASE.hp;
let lastEnemyHp = null;
let lastHeroShield = 0;
let lastEnemyShield = null;
let lastRenderedEnemyRef = null;
let lastRenderedBuffKeys = new Set();
let gameMode = "dice"; // "dice" (0–20 骰子模式) 或 "poker" (1–13 撲克模式)
let lastDrawnCard = null; // 紀錄最近一次抽出的撲克牌資訊
let equipExpanded = false; // 頂部裝備浮動版面展開狀態
let skillExpanded = false; // 頂部技能浮動版面展開狀態
let isBattleDrawerActive = false; // 是否正在拉下的戰鬥對話框中輸出
let historyLogs = []; // 歷史對話紀錄（包含一般對話、戰鬥標題、戰鬥對話與雙行戰報）
let latestSafeSnapshot = null; // 待辦 #22：最近一次安全回合節點快照（方案 1A）
let isAtSafeCheckpoint = false; // 待辦 #22：目前是否位於安全回合節點（非戰鬥／非事件進行中）
let runSessionId = 0; // 待辦 #22：開新局／讀檔／返回標題遞增，用於安全中止進行中的舊非同步戰鬥演出

const $status = document.getElementById("status");
const $enemyPanel = document.getElementById("enemy-panel");
const $dialogueStage = document.getElementById("dialogue-stage");
const $log = document.getElementById("log");
const $battleIntroOverlay = document.getElementById("battle-intro-overlay");
const $battleDrawer = document.getElementById("battle-drawer");
const $battleDrawerTitle = document.getElementById("battle-drawer-title");
const $battleLog = document.getElementById("battle-log");
const $choices = document.getElementById("choices");
const $historyModal = document.getElementById("history-modal");
const $historyContent = document.getElementById("history-content");
const $testerModal = document.getElementById("tester-modal");
const $testerFloorList = document.getElementById("tester-floor-list");

/* ===== 小工具 ===== */
function escapeHtml(t) {
  return String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildNameRegex() {
  const escapedKeys = Object.keys(ENEMY_COLORS)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);
  const htmlEscapedHidden = escapeRegExp(escapeHtml(PHASE2_BOSS_HIDDEN_NAME));
  if (!escapedKeys.includes(htmlEscapedHidden)) {
    escapedKeys.push(htmlEscapedHidden);
  }
  return new RegExp("(勇者)|(" + escapedKeys.join("|") + ")", "g");
}

const NAME_REGEX = buildNameRegex();

function colorize(html) {
  return html.replace(NAME_REGEX, (m, isHero) => {
    if (isHero) return `<span class="name" style="color:${HERO_COLOR}">${m}</span>`;
    const rawKey = m.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
    const isBoss = (rawKey === "文字魔王" || rawKey === PHASE2_BOSS_HIDDEN_NAME || rawKey === PHASE2_BOSS_TRUE_NAME || rawKey === "真魔王")
      ? " name-boss"
      : "";
    return `<span class="name${isBoss}" style="color:${ENEMY_COLORS[rawKey] || "#ff5c5c"}">${m}</span>`;
  });
}

// 將 #rrggbb 色碼轉為 rgba 字串，供敵人對戰卡外框微光使用
// 第十版（v10）新增：生成護盾特效內部圖層（敵人面板與勇者中間對話框共用，無文字提示）
function buildShieldFxLayerHtml(isDialogue) {
  const shardConfigs = isDialogue
    ? [
        { sx: "24%", sy: "28%", sw: "16px", sh: "18px", tx: "-110px", ty: "-65px", rot: "-145deg" },
        { sx: "38%", sy: "24%", sw: "14px", sh: "16px", tx: "-45px",  ty: "-80px", rot: "120deg" },
        { sx: "52%", sy: "30%", sw: "18px", sh: "20px", tx: "20px",   ty: "-85px", rot: "165deg" },
        { sx: "68%", sy: "26%", sw: "15px", sh: "17px", tx: "95px",   ty: "-70px", rot: "-130deg" },
        { sx: "80%", sy: "34%", sw: "13px", sh: "15px", tx: "125px",  ty: "-35px", rot: "140deg" },
        { sx: "22%", sy: "52%", sw: "15px", sh: "17px", tx: "-120px", ty: "10px",  rot: "-160deg" },
        { sx: "42%", sy: "48%", sw: "19px", sh: "22px", tx: "-65px",  ty: "-25px", rot: "135deg" },
        { sx: "58%", sy: "50%", sw: "18px", sh: "21px", tx: "70px",   ty: "-20px", rot: "-115deg" },
        { sx: "76%", sy: "54%", sw: "15px", sh: "17px", tx: "130px",  ty: "20px",  rot: "175deg" },
        { sx: "28%", sy: "74%", sw: "14px", sh: "16px", tx: "-95px",  ty: "75px",  rot: "-110deg" },
        { sx: "45%", sy: "70%", sw: "17px", sh: "19px", tx: "-30px",  ty: "88px",  rot: "150deg" },
        { sx: "56%", sy: "72%", sw: "16px", sh: "18px", tx: "45px",   ty: "85px",  rot: "-140deg" },
        { sx: "72%", sy: "74%", sw: "14px", sh: "16px", tx: "105px",  ty: "72px",  rot: "125deg" },
        { sx: "62%", sy: "40%", sw: "13px", sh: "15px", tx: "85px",   ty: "-50px", rot: "-95deg" },
      ]
    : [
        { sx: "32%", sy: "45%", sw: "13px", sh: "15px", tx: "-68px", ty: "-42px", rot: "-140deg" },
        { sx: "42%", sy: "38%", sw: "10px", sh: "12px", tx: "-35px", ty: "-55px", rot: "110deg" },
        { sx: "50%", sy: "50%", sw: "15px", sh: "16px", tx: "12px",  ty: "-60px", rot: "165deg" },
        { sx: "62%", sy: "42%", sw: "12px", sh: "14px", tx: "58px",  ty: "-46px", rot: "-125deg" },
        { sx: "74%", sy: "48%", sw: "11px", sh: "13px", tx: "82px",  ty: "-22px", rot: "145deg" },
        { sx: "36%", sy: "62%", sw: "12px", sh: "11px", tx: "-62px", ty: "38px",  rot: "-160deg" },
        { sx: "48%", sy: "65%", sw: "14px", sh: "14px", tx: "-18px", ty: "54px",  rot: "130deg" },
        { sx: "58%", sy: "60%", sw: "11px", sh: "15px", tx: "36px",  ty: "52px",  rot: "-115deg" },
        { sx: "70%", sy: "62%", sw: "13px", sh: "12px", tx: "76px",  ty: "36px",  rot: "175deg" },
        { sx: "82%", sy: "52%", sw: "10px", sh: "12px", tx: "92px",  ty: "12px",  rot: "-95deg" },
      ];
  const shardsHtml = shardConfigs.map(c =>
    `<div class="ice-shard" style="--sx:${c.sx};--sy:${c.sy};--sw:${c.sw};--sh:${c.sh};--tx:${c.tx};--ty:${c.ty};--rot:${c.rot};"></div>`
  ).join("");
  const svgHtml = isDialogue
    ? `<svg class="shield-crack-svg" viewBox="0 0 600 220" preserveAspectRatio="none">
         <path d="M300,0 L275,58 L185,95 L268,140 L235,220 M275,58 L385,42 L465,105 M268,140 L375,165 L435,220 M185,95 L85,52 M185,95 L115,175 M385,42 L515,18" fill="none" stroke="#aef6ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
         <path d="M300,0 L328,72 L415,112 L318,168 L345,220 M415,112 L530,145" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="6 3"/>
       </svg>`
    : `<svg class="shield-crack-svg" viewBox="0 0 400 100" preserveAspectRatio="none">
         <path d="M195,0 L210,30 L265,42 L205,62 L225,100 M210,30 L155,20 L115,48 M205,62 L150,74 L120,98 M265,42 L310,22 M265,42 L298,82" fill="none" stroke="#aef6ff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
         <path d="M195,0 L180,36 L142,52 L188,75 L175,100" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-dasharray="4 2"/>
       </svg>`;
  const layerId = isDialogue ? ' id="dialogue-fx-layer"' : "";
  return `<div class="shield-fx-layer"${layerId} aria-hidden="true"><div class="shield-wave-sweep"></div><div class="shield-hex-barrier"></div>${svgHtml}<div class="ice-shards-container">${shardsHtml}</div></div>`;
}

function ensureDialogueShieldFxLayer() {
  if (!$dialogueStage) return;
  if (!document.getElementById("dialogue-fx-layer")) {
    $dialogueStage.insertAdjacentHTML("afterbegin", buildShieldFxLayerHtml(true));
  }
}

/* ===== 第十二版（v12）新增：技能美術特效、雙色分段護盾、全域 +X 跳字與跨面板光點動畫系統 ===== */
const $fxFlightLayer = document.getElementById("fx-flight-layer");

function getSkillColorByCategory(cat) {
  if (typeof SKILL_CATEGORY_INFO !== "undefined" && SKILL_CATEGORY_INFO[cat]) {
    return SKILL_CATEGORY_INFO[cat].color;
  }
  if (cat === "attack") return "#ff4d4d";
  if (cat === "defense") return "#ffd23f";
  return "#38d399";
}

// 技能按鈕按下時向外擴散一圈能量光圈（僅限技能按鈕）
function playSkillButtonEnergyRipple(btnEl, colorHex) {
  if (!btnEl || !$fxFlightLayer) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rect = btnEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const ring = document.createElement("div");
  ring.className = "skill-energy-ripple";
  ring.style.left = rect.left + "px";
  ring.style.top = rect.top + "px";
  ring.style.width = rect.width + "px";
  ring.style.height = rect.height + "px";
  ring.style.setProperty("--ripple-color", colorHex || "#38d399");
  $fxFlightLayer.appendChild(ring);
  setTimeout(() => { ring.remove(); }, 960);
}

// 在指定元素旁浮現「+X」往上輕飄淡出（綠字加血／綠字屬性 或 黃字加護盾）
function spawnFloatingPlus($anchorEl, text, isYellow = false) {
  if (!$anchorEl || !$fxFlightLayer) return;
  const rect = $anchorEl.getBoundingClientRect();
  if (rect.width <= 0 && rect.height <= 0) return;
  const badge = document.createElement("div");
  badge.className = "float-plus-badge " + (isYellow ? "plus-yellow" : "plus-green");
  badge.textContent = text;
  badge.style.left = (rect.left + rect.width * 0.5) + "px";
  badge.style.top = Math.max(8, rect.top - 4) + "px";
  $fxFlightLayer.appendChild(badge);
  setTimeout(() => { badge.remove(); }, 1960);
}

// 全域勇者加血視覺回饋：頂部生命條閃綠光並於旁邊浮現綠色「+X」往上輕飄淡出
function triggerHeroHealVisual(amount) {
  if (!amount || amount <= 0) return;
  renderStatus();
  const $hpTrack = document.getElementById("hero-hp-track");
  const $hpNum = document.getElementById("hero-hp-num");
  if ($hpTrack) replayClass($hpTrack, "bar-flash-green");
  spawnFloatingPlus($hpNum || $hpTrack || $status, `+${amount}`, false);
}

// 全域技能加黃色護盾視覺回饋：增加黃色技能護盾、頂部護盾條閃黃光並浮現黃色「+X」往上輕飄淡出
function addHeroSkillShield(amount, triggerVisual = true) {
  if (!hero || !amount || amount <= 0) return;
  hero.shield += amount;
  hero.skillShield = (hero.skillShield || 0) + amount;
  renderStatus();
  if (triggerVisual) {
    const $shTrack = document.getElementById("hero-sh-track");
    const $shNum = document.getElementById("hero-sh-num");
    if ($shTrack) replayClass($shTrack, "bar-flash-yellow");
    spawnFloatingPlus($shNum || $shTrack || $status, `+${amount}`, true);
  }
}

// 跨面板飛行光點動畫（從 $fromEl 飛向 $toEl）
async function playParticlesBetween($fromEl, $toEl, colorHex, count = 6, durationMs = 880) {
  if (!$fromEl || !$toEl || !$fxFlightLayer) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    await sleep(120);
    return;
  }
  const r1 = $fromEl.getBoundingClientRect();
  const r2 = $toEl.getBoundingClientRect();
  if (r1.width <= 0 || r2.width <= 0) return;
  const sx = r1.left + r1.width * 0.5;
  const sy = r1.top + r1.height * 0.5;
  const ex = r2.left + r2.width * 0.5;
  const ey = r2.top + r2.height * 0.5;

  const promises = [];
  for (let i = 0; i < count; i++) {
    const dot = document.createElement("div");
    dot.className = "fx-flying-dot";
    dot.style.setProperty("--dot-color", colorHex || "#38d399");
    dot.style.setProperty("--dot-size", count === 1 ? "11px" : "8px");
    const ox = (count === 1) ? 0 : (Math.random() - 0.5) * Math.min(80, r1.width * 0.5);
    const oy = (count === 1) ? 0 : (Math.random() - 0.5) * Math.min(36, r1.height * 0.5);
    const mx = (sx + ex) * 0.5 + (Math.random() - 0.5) * 40;
    const my = (sy + ey) * 0.5 - 18;
    $fxFlightLayer.appendChild(dot);

    const delay = i * 70;
    const anim = dot.animate([
      { left: (sx + ox) + "px", top: (sy + oy) + "px", opacity: 0.95, transform: "translate(-50%, -50%) scale(0.9)" },
      { left: mx + "px", top: my + "px", opacity: 1, transform: "translate(-50%, -50%) scale(1.15)", offset: 0.5 },
      { left: ex + "px", top: ey + "px", opacity: 0.2, transform: "translate(-50%, -50%) scale(0.5)" },
    ], { duration: durationMs, delay, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" });

    promises.push(anim.finished.catch(() => {}).then(() => { dot.remove(); }));
  }
  await Promise.all(promises);
}

// 獲得技能時的動畫：中央殘頁卡片浮現消散 ➔ 化為光點飛入頂部勇者面板的「技能」按鈕
async function playSkillAcquireAnim(sk) {
  const $ov = document.getElementById("skill-acquire-overlay");
  const $card = document.getElementById("skill-acquire-card");
  const $name = document.getElementById("skill-acquire-name");
  const $cat = document.getElementById("skill-acquire-cat");
  const $btnSkill = document.getElementById("btn-toggle-skill");
  const cHex = getSkillColorByCategory(sk.category);

  if (!$ov || !$card || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  $card.style.setProperty("--acq-color", cHex);
  if ($name) $name.textContent = `【${sk.name}】`;
  if ($cat) $cat.textContent = `${sk.categoryLabel}｜冷卻 ${sk.cd} 回合`;

  $ov.classList.remove("hidden", "card-in");
  void $ov.offsetWidth;
  $ov.classList.add("show", "card-in");
  await sleep(1040);

  if ($btnSkill) {
    await playParticlesBetween($card, $btnSkill, cHex, 9, 880);
    $btnSkill.style.borderColor = cHex;
    $btnSkill.style.boxShadow = `0 0 14px ${cHex}`;
    setTimeout(() => {
      $btnSkill.style.borderColor = "";
      $btnSkill.style.boxShadow = "";
    }, 1300);
  } else {
    await sleep(480);
  }

  $ov.classList.remove("show");
  await sleep(440);
  $ov.classList.remove("card-in");
  $ov.classList.add("hidden");
}

// 勇者對話框由下往上掃過綠色波紋或黃色六角網格
async function playDialogueSweep(sweepClass, durationMs = 920) {
  if (!$dialogueStage) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    await sleep(100);
    return;
  }
  const el = document.createElement("div");
  el.className = `dialogue-sweep-fx ${sweepClass}`;
  $dialogueStage.appendChild(el);
  await sleep(durationMs);
  el.remove();
}

// 勇者對話框邊框短暫微光閃爍
async function playDialogueMicroGlow(glowClass, durationMs = 680) {
  if (!$dialogueStage) return;
  replayClass($dialogueStage, glowClass);
  await sleep(durationMs);
  $dialogueStage.classList.remove(glowClass);
}

// 敵人面板中央閃一下紅／綠色十字準星鎖定框
async function playEnemyCrosshairFx(colorHex = "#ff4d4d", durationMs = 1040) {
  if (!$enemyPanel) return;
  const el = document.createElement("div");
  el.className = "enemy-crosshair-fx";
  el.style.setProperty("--ch-color", colorHex);
  $enemyPanel.appendChild(el);
  await sleep(durationMs);
  el.remove();
}

// 【墨焰燃蝕】命中與每回合燃燒時：敵人面板中央浮現「🔥」放大淡出並由下往上飄橘紅小光點
async function playEnemyFlameHitFx(durationMs = 1360) {
  if (!$enemyPanel) return;
  const wrap = document.createElement("div");
  wrap.className = "enemy-flame-burst";
  const emberCoords = [
    { ex: "22%", ey: "-52px", edx: "-6px" },
    { ex: "34%", ey: "-64px", edx: "8px" },
    { ex: "46%", ey: "-58px", edx: "-10px" },
    { ex: "54%", ey: "-68px", edx: "6px" },
    { ex: "66%", ey: "-54px", edx: "10px" },
    { ex: "78%", ey: "-60px", edx: "-8px" },
  ];
  const embersHtml = emberCoords.map(c =>
    `<div class="flame-ember" style="--ex:${c.ex};--ey:${c.ey};--edx:${c.edx};"></div>`
  ).join("");
  wrap.innerHTML = `<div class="flame-icon">🔥</div>${embersHtml}`;
  $enemyPanel.appendChild(wrap);
  await sleep(durationMs);
  wrap.remove();
}

// 【蓄力類】當回合：一圈綠光從對話框周圍向中心聚攏成一顆綠點 ➔ 飛到頂部 Buff 顯示位置變為 Buff 標籤
async function playChargeCondenseToBuffAnim(onBuffAppearCallback) {
  if (!$dialogueStage) {
    if (onBuffAppearCallback) onBuffAppearCallback();
    return;
  }
  const ring = document.createElement("div");
  ring.className = "charge-condense-ring";
  $dialogueStage.appendChild(ring);
  await sleep(780);
  ring.remove();

  const $targetTag = document.getElementById("hero-panel-tag") || document.getElementById("hero-panel-title") || $status;
  await playParticlesBetween($dialogueStage, $targetTag, "#38d399", 1, 700);

  if (onBuffAppearCallback) onBuffAppearCallback();
}

// 【非蓄力類待發技能】：施放時光點飛向頂部 Buff 顯示區並生成對應顏色 Buff 標籤
async function playSkillActivateToBuffAnim($fromEl, colorHex, onBuffAppearCallback) {
  const $source = $fromEl || $dialogueStage;
  const $targetTag = document.getElementById("hero-panel-tag") || document.getElementById("hero-panel-title") || $status;
  if ($source && $targetTag) {
    await playParticlesBetween($source, $targetTag, colorHex || "#38d399", 1, 560);
  }
  if (onBuffAppearCallback) onBuffAppearCallback();
}

// 當指定 Buff 效果消耗完畢時：對應的 Buff 標籤化為對應顏色（紅／黃／綠）光點向上向外飛走消失
async function playSpecificBuffsFlyAwayAnim(buffSpecs) {
  const $tagContainer = document.getElementById("hero-panel-tag");
  if (!$tagContainer || !$fxFlightLayer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!Array.isArray(buffSpecs) || buffSpecs.length === 0) return;

  const animations = [];
  buffSpecs.forEach(({ keyPrefix, color }) => {
    const pills = Array.from($tagContainer.querySelectorAll(".hero-buff-pill")).filter(el => {
      const k = el.dataset.buffKey || "";
      return k === keyPrefix || k.startsWith(keyPrefix);
    });
    const targets = pills.length > 0 ? pills : [$tagContainer];
    targets.forEach((el, idx) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 && r.height <= 0) return;
      const sx = r.left + r.width * 0.5;
      const sy = r.top + r.height * 0.5;

      const dot = document.createElement("div");
      dot.className = "fx-flying-dot";
      dot.style.setProperty("--dot-color", color || "#38d399");
      dot.style.setProperty("--dot-size", "10px");
      $fxFlightLayer.appendChild(dot);

      const offsetX = 48 + idx * 18;
      const anim = dot.animate([
        { left: sx + "px", top: sy + "px", opacity: 1, transform: "translate(-50%, -50%) scale(1.1)" },
        { left: (sx + offsetX) + "px", top: Math.max(4, sy - 42) + "px", opacity: 0, transform: "translate(-50%, -50%) scale(0.2)" },
      ], { duration: 840, easing: "ease-out", fill: "forwards" });
      animations.push(anim.finished.catch(() => {}).then(() => { dot.remove(); }));
    });
  });

  if (animations.length > 0) {
    await Promise.all(animations);
  }
}

// 向下相容舊呼叫：預設飛走所有蓄力類 Buff 綠光點
async function playBuffFlyAwayAnim() {
  await playSpecificBuffsFlyAwayAnim([{ keyPrefix: "charge_", color: "#38d399" }]);
}

// 【護盾反震】：受擊同時從勇者對話框向外擴散一圈黃色圓形波紋，碰到敵人面板時造成傷害，並持續擴散至螢幕邊界
async function playReflectWaveAnim(onTouchEnemyCallback) {
  if (!$dialogueStage || !$fxFlightLayer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    if (onTouchEnemyCallback) await onTouchEnemyCallback();
    return;
  }
  const dRect = $dialogueStage.getBoundingClientRect();
  const cx = dRect.left + dRect.width * 0.5;
  const cy = dRect.top + dRect.height * 0.5;
  const maxRadius = Math.hypot(window.innerWidth, window.innerHeight) * 1.15;
  const maxDiam = maxRadius * 2;

  const ring = document.createElement("div");
  ring.className = "reflect-expand-ring";
  ring.style.left = cx + "px";
  ring.style.top = cy + "px";
  $fxFlightLayer.appendChild(ring);

  const totalMs = 1480;
  const touchMs = 460;
  const anim = ring.animate([
    { width: "24px", height: "24px", opacity: 0.98 },
    { width: (maxDiam * 0.42) + "px", height: (maxDiam * 0.42) + "px", opacity: 0.92, offset: 0.35 },
    { width: maxDiam + "px", height: maxDiam + "px", opacity: 0 },
  ], { duration: totalMs, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" });

  await sleep(touchMs);
  let hitPromise = Promise.resolve();
  if (onTouchEnemyCallback) {
    hitPromise = onTouchEnemyCallback();
  }
  await Promise.all([anim.finished.catch(() => {}), hitPromise]);
  ring.remove();
}

// 取得頂部勇者面板所有非立即生效／常駐 Buff 標籤陣列（支援多個蓄力疊加與非蓄力技能 Buff 並列顯示）
function getHeroActiveBuffItems() {
  if (!enemy || !hero) return [];
  const items = [];
  if (hero.trueNameStunActive && enemy && enemy.isPhase2Boss) {
    items.push({
      key: "true_name_stun_debuff",
      label: "［🌀精神污染：30%眩暈］",
      category: "curse",
      color: "#e040fb",
    });
  }
  if (hero.battleStatBonus && hero.battleStatBonus > 0) {
    items.push({
      key: "perm_break",
      label: `［✨突破：全屬性+${hero.battleStatBonus}］`,
      category: "charge",
      color: "#38d399",
    });
  }
  if (hero.pendingDesperateBreak) {
    items.push({
      key: "pending_break",
      label: "［✨突破待發：下回全屬性+5＋重置CD］",
      category: "charge",
      color: "#38d399",
    });
  }
  const chargeList = Array.isArray(hero.chargeBuffs) ? hero.chargeBuffs : [];
  chargeList.forEach((chargeId, idx) => {
    if (chargeId === "limit_overload") {
      items.push({
        key: `charge_limit_overload_${idx}`,
        label: "［⚡過載：攻擊×2.0＋穿盾50%］",
        category: "charge",
        color: "#38d399",
      });
    } else if (chargeId === "condense_qi") {
      items.push({
        key: `charge_condense_qi_${idx}`,
        label: "［🎯凝神：攻擊+25%＋極限穿甲］",
        category: "charge",
        color: "#38d399",
      });
    } else if (chargeId === "bulwark_convert") {
      items.push({
        key: `charge_bulwark_convert_${idx}`,
        label: `［🛡️壁壘：攻擊+${Math.max(0, hero.shield)}（護盾附加）］`,
        category: "charge",
        color: "#38d399",
      });
    } else if (chargeId === "full_focus") {
      items.push({
        key: `charge_full_focus_${idx}`,
        label: "［💥聚氣：總傷害×2.25］",
        category: "charge",
        color: "#38d399",
      });
    }
  });

  if (hero.turnBuff) {
    if (hero.turnBuff.dmgReduceRatio && hero.turnBuff.dmgReduceRatio > 0) {
      items.push({
        key: "turn_dmg_reduce",
        label: `［🛡️全神：本回減傷${Math.round(hero.turnBuff.dmgReduceRatio * 100)}%］`,
        category: "charge",
        color: "#38d399",
      });
    }
    if (hero.turnBuff.reflectActive) {
      items.push({
        key: "turn_reflect",
        label: "［⚡反震：本回受擊反彈］",
        category: "defense",
        color: "#ffd23f",
      });
    }
    if (hero.turnBuff.crystalWall) {
      items.push({
        key: "turn_crystal_wall",
        label: "［💎晶化：護盾減傷50%＋破盾／穿盾免傷］",
        category: "defense",
        color: "#ffd23f",
      });
    }
    if (hero.turnBuff.applyBurn) {
      items.push({
        key: "turn_ink_flame",
        label: "［🔥墨焰：普攻附加燃燒］",
        category: "attack",
        color: "#ff4d4d",
      });
    }
    if (hero.turnBuff.defIgnoreRatio && hero.turnBuff.defIgnoreRatio > 0) {
      items.push({
        key: "turn_flaw_insight",
        label: "［🎯洞悉：無視40%防禦］",
        category: "attack",
        color: "#ff4d4d",
      });
    }
    if (hero.turnBuff.leechHpRatio && hero.turnBuff.leechHpRatio > 0) {
      items.push({
        key: "turn_word_leech",
        label: "［🩸汲取：普攻吸血50%］",
        category: "attack",
        color: "#ff4d4d",
      });
    }
    if (hero.turnBuff.leechShieldRatio && hero.turnBuff.leechShieldRatio > 0) {
      items.push({
        key: "turn_word_shield_leech",
        label: "［🛡️汲盾：普攻轉盾40%］",
        category: "defense",
        color: "#ffd23f",
      });
    }
  }
  return items;
}

function getHeroBuffTagText() {
  return getHeroActiveBuffItems().map(i => i.label).join(" ");
}

// 第十版（v10）新增：統一產生勇者與敵人的撲克牌面下方特殊效果提示（選項 A：花色加攻 ＋ K/A 穿盾雙行提示）
function buildPokerSpecialPrompt(atkType, drawnCard) {
  if (!drawnCard) return "";
  const isBlackSuit = (drawnCard.suit.key === "S" || drawnCard.suit.key === "C");
  const suitMatched = (atkType === "phys" && isBlackSuit) || (atkType === "mag" && !isBlackSuit);
  const suitText = suitMatched ? (atkType === "phys" ? "物攻暫時增加！" : "魔攻暫時增加！") : "";

  let rankText = "";
  if (drawnCard.rank === "K") {
    rankText = "【K】無視護盾！";
  } else if (drawnCard.rank === "A") {
    rankText = "【A】無視護盾與部分防禦！";
  }

  const promptLines = [suitText, rankText].filter(Boolean);
  return promptLines.join("<br>");
}

function hexToRgba(hex, alpha) {
  const clean = String(hex || "#ff5c5c").replace("#", "");
  if (clean.length !== 6) return `rgba(255, 92, 92, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function rollD20() { return Math.floor(Math.random() * 21); } // 0–20

// 從 52 張標準撲克牌（4 花色 × 13 點數，不含鬼牌）隨機洗抽 1 張
function drawPokerCard() {
  const suit = POKER_SUITS[Math.floor(Math.random() * POKER_SUITS.length)];
  const rankObj = POKER_RANKS[Math.floor(Math.random() * POKER_RANKS.length)];
  return {
    suit,
    rank: rankObj.rank,
    value: rankObj.value,
    label: `${suit.symbol}${rankObj.rank}`,
    fullLabel: `${suit.name}${suit.symbol}${rankObj.rank}`,
  };
}

// 宮廷人頭牌 (J=騎士、Q=皇后、K=國王) 向量圖騰
function getCourtSvg(rank) {
  if (rank === "J") {
    return `<svg viewBox="0 0 60 90" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 22 L30 10 L42 22 L38 40 L22 40 Z" fill="currentColor" fill-opacity="0.12"/><path d="M22 28 H38 M30 10 V40"/><path d="M14 58 C14 46, 46 46, 46 58 L50 74 H10 Z" fill="currentColor" fill-opacity="0.18"/><path d="M46 14 L46 76 M46 18 L54 24 L46 30"/><circle cx="30" cy="56" r="3" fill="currentColor"/></svg>`;
  }
  if (rank === "Q") {
    return `<svg viewBox="0 0 60 90" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 28 L20 14 L30 24 L40 14 L46 28 Z" fill="currentColor" fill-opacity="0.22"/><circle cx="20" cy="11" r="2" fill="currentColor"/><circle cx="30" cy="10" r="2.5" fill="currentColor"/><circle cx="40" cy="11" r="2" fill="currentColor"/><circle cx="30" cy="39" r="9" fill="currentColor" fill-opacity="0.1"/><path d="M13 74 C15 54, 45 54, 47 74 Z" fill="currentColor" fill-opacity="0.18"/><path d="M22 54 L30 64 L38 54"/><circle cx="47" cy="44" r="4.5" fill="currentColor" fill-opacity="0.25"/><path d="M47 49 V72"/></svg>`;
  }
  return `<svg viewBox="0 0 60 90" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 28 L16 12 L25 22 L30 10 L35 22 L44 12 L48 28 Z" fill="currentColor" fill-opacity="0.25"/><path d="M30 5 V10 M27 7 H33"/><rect x="19" y="30" width="22" height="16" rx="4" fill="currentColor" fill-opacity="0.1"/><path d="M23 42 L30 48 L37 42"/><path d="M11 75 C13 52, 47 52, 49 75 Z" fill="currentColor" fill-opacity="0.2"/><path d="M16 18 L44 72 M12 24 L22 16"/><circle cx="30" cy="60" r="3" fill="currentColor"/></svg>`;
}

function renderCardBackHtml() {
  return `<div class="poker-card-back"><div class="card-back-inner"><div class="card-back-emblem"><span>勇✦魔</span></div></div></div>`;
}

function renderPokerCardHtml(card) {
  const val = card.value;
  const r = card.rank;
  const s = card.suit.symbol;
  let centerContent = "";
  if (val === 1) {
    centerContent = `<div class="pip-ace">${s}</div>`;
  } else if (val >= 2 && val <= 10) {
    const coords = POKER_PIP_LAYOUTS[val] || [];
    const denseClass = val >= 9 ? "dense" : "";
    const pipsHtml = coords.map(([x, y, inv]) =>
      `<span class="pip${inv ? " inv" : ""}" style="left:${x}%; top:${y}%;">${s}</span>`
    ).join("");
    centerContent = `<div class="pip-grid ${denseClass}">${pipsHtml}</div>`;
  } else {
    centerContent = `<div class="court-box"><span class="court-suit-tl">${s}</span>${getCourtSvg(r)}<span class="court-watermark">${r}=${val}</span><span class="court-suit-br">${s}</span></div>`;
  }
  return `<div class="poker-card ${card.suit.colorClass}"><div class="card-corner top-left"><span class="corner-rank">${r}</span><span class="corner-suit">${s}</span></div><div class="card-center">${centerContent}</div><div class="card-corner bottom-right"><span class="corner-rank">${r}</span><span class="corner-suit">${s}</span></div></div>`;
}

function randomPick(list) { return list[Math.floor(Math.random() * list.length)]; }
function weightedPick(list) {
  const total = list.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * total;
  for (const x of list) { if ((r -= x.weight) < 0) return x; }
  return list[list.length - 1];
}

// gemini_v1 新增：飾品輔助查詢與最大生命重算（殘破懷錶 -10% Max HP）
function getHeroAccessory() {
  return (hero && hero.equip && hero.equip.accessory) ? hero.equip.accessory : null;
}

function hasAccessory(accId) {
  const acc = getHeroAccessory();
  return !!(acc && acc.id === accId);
}

function getHeroSword() {
  if (!hero || !hero.equip) return null;
  if (hero.equip.heroSword && hero.equip.heroSword.isHeroSword) return hero.equip.heroSword;
  if (hero.equip.accessory && hero.equip.accessory.isHeroSword) return hero.equip.accessory;
  return null;
}

function recalcHeroMaxHp() {
  if (!hero) return;
  const baseMax = typeof hero.baseMaxHp === "number" ? hero.baseMaxHp : HERO_BASE.hp;
  const nextMax = hasAccessory("broken_pocket_watch")
    ? Math.max(10, Math.floor(baseMax * 0.90))
    : baseMax;
  hero.maxHp = nextMax;
  if (hero.hp > hero.maxHp) hero.hp = hero.maxHp;
}

function equipHeroAccessory(relic) {
  if (!hero || !hero.equip) return;
  hero.equip.accessory = relic ? { ...relic } : null;
  recalcHeroMaxHp();
}

function getAvailableAccessoryPool() {
  if (typeof ACCESSORIES === "undefined" || !Array.isArray(ACCESSORIES)) return [];
  const curId = getHeroAccessory() ? getHeroAccessory().id : null;
  return ACCESSORIES.filter(a => {
    if (a.id === curId) return false;
    if (a.mode === "poker" && gameMode !== "poker") return false;
    return true;
  });
}

// 格式化單件裝備顯示文字
function itemText(item) {
  if (!item) return "無";
  if (item.slot === "physWeapon") return `${item.name}（物攻+${item.physAtk}）`;
  if (item.slot === "magWeapon") return `${item.name}（魔攻+${item.magAtk}）`;
  if (item.slot === "armor") return `${item.name}（物防+${item.physDef}／魔防+${item.magDef}）`;
  if (item.slot === "shield") return `${item.name}（護盾+${item.shield}）`;
  if (item.slot === "accessory") {
    if (item.isHeroSword) {
      const blocks = item.blocksLeft > 0 ? `殘魂擋死剩餘 ${item.blocksLeft} 次` : "殘魂已消逝";
      const multStr = item.atkMult > 1 ? `攻擊×${item.atkMult}／` : "攻擊加成已消逝／";
      return `${item.name}（${multStr}${blocks}）`;
    }
    return item.desc ? `${item.name}（${item.desc}）` : item.name;
  }
  return item.name;
}

// 從基礎數值與裝備計算實際雙攻、雙防與護盾
// 註：若穿戴測試者無敵套裝 (isTesterItem)，該項數值固定顯示為 999；allowAccessory = true 時計算飾品【勇者之劍】倍率
function calcStats(base, equip, allowAccessory = true) {
  const bBonus = (allowAccessory && hero && enemy && hero.battleStatBonus) ? hero.battleStatBonus : 0;
  let physAtk = (equip.physWeapon && equip.physWeapon.isTesterItem)
    ? TESTER_STAT_VAL
    : (base.physAtk || 0) + (equip.physWeapon ? equip.physWeapon.physAtk : 0) + bBonus;
  let magAtk = (equip.magWeapon && equip.magWeapon.isTesterItem)
    ? TESTER_STAT_VAL
    : (base.magAtk || 0) + (equip.magWeapon ? equip.magWeapon.magAtk : 0) + bBonus;
  let physDef = (equip.armor && equip.armor.isTesterItem)
    ? TESTER_STAT_VAL
    : (base.physDef || 0) + (equip.armor ? equip.armor.physDef : 0) + bBonus;
  let magDef = (equip.armor && equip.armor.isTesterItem)
    ? TESTER_STAT_VAL
    : (base.magDef || 0) + (equip.armor ? equip.armor.magDef : 0) + bBonus;
  const shield = (base.shield || 0) + (equip.shield ? equip.shield.shield : 0);

  // gemini_v1：計算前勇者遺物飾品之常駐攻防修飾（測試者 999 無敵套裝維持 999 不被扣減）
  if (allowAccessory && equip.accessory && !equip.accessory.isHeroSword) {
    const accId = equip.accessory.id;
    const isTesterPhysAtk = !!(equip.physWeapon && equip.physWeapon.isTesterItem);
    const isTesterMagAtk = !!(equip.magWeapon && equip.magWeapon.isTesterItem);
    const isTesterArmor = !!(equip.armor && equip.armor.isTesterItem);
    if (accId === "worn_whetstone") {
      if (!isTesterPhysAtk) physAtk += 6;
      if (!isTesterMagAtk) magAtk += 6;
      if (!isTesterArmor) {
        physDef = Math.max(0, physDef - 4);
        magDef = Math.max(0, magDef - 4);
      }
    } else if (accId === "heavy_iron_cross") {
      if (!isTesterArmor) {
        physDef += 2;
        magDef += 2;
      }
    } else if (accId === "diamond_arcane_prism") {
      if (!isTesterArmor) physDef = Math.max(0, physDef - 2);
    } else if (accId === "club_ward_amulet") {
      if (!isTesterArmor) magDef = Math.max(0, magDef - 2);
    }
  }

  // 【勇者之劍】與一般飾品獨立共存，套用獨立攻擊倍率
  const swordObj = (allowAccessory && equip.heroSword && equip.heroSword.isHeroSword)
    ? equip.heroSword
    : (allowAccessory && equip.accessory && equip.accessory.isHeroSword ? equip.accessory : null);
  if (swordObj && swordObj.atkMult && swordObj.atkMult > 1) {
    physAtk = Math.floor(physAtk * swordObj.atkMult);
    magAtk = Math.floor(magAtk * swordObj.atkMult);
  }
  return { physAtk, magAtk, physDef, magDef, shield };
}

function getSkillCategoryBtnClass(cat) {
  if (typeof SKILL_CATEGORY_INFO !== "undefined" && SKILL_CATEGORY_INFO[cat]) {
    return SKILL_CATEGORY_INFO[cat].btnClass;
  }
  if (cat === "attack") return "skill-btn-attack";
  if (cat === "defense") return "skill-btn-defense";
  return "skill-btn-charge";
}

// 二階段心魔複製勇者屬性時，若勇者穿戴的是「測試者 999 無敵套裝」，心魔只複製第 5 層標準數值，避免測試時卡死
function calcMirrorStatsForPhase2(base, equip) {
  const safeEquip = {
    physWeapon: (equip.physWeapon && equip.physWeapon.isTesterItem) ? { physAtk: 21 } : equip.physWeapon,
    magWeapon: (equip.magWeapon && equip.magWeapon.isTesterItem) ? { magAtk: 21 } : equip.magWeapon,
    armor: (equip.armor && equip.armor.isTesterItem) ? { physDef: 20, magDef: 20 } : equip.armor,
    shield: equip.shield,
  };
  return calcStats(base, safeEquip, false);
}

// 檢查勇者是否全程未穿戴任何文字裝備（完全徒手／初始狀態）
function isCompletelyUnarmed() {
  if (!hero || !hero.equip) return false;
  return !hero.equip.physWeapon && !hero.equip.magWeapon && !hero.equip.armor && !hero.equip.shield;
}

// 第 16.1 版新增：統計勇者當前穿戴之文字裝備件數（0～4 件，排除測試者無敵套裝與非文字飾品）
function countTextEquipPieces(equipObj) {
  if (!equipObj) return 0;
  const slots = ["physWeapon", "magWeapon", "armor", "shield"];
  let cnt = 0;
  slots.forEach(sl => {
    const it = equipObj[sl];
    if (it && !it.isTesterItem && !it.isHeroSword) cnt++;
  });
  return cnt;
}

// 第十七版（v17）更新：依創作者指示刪除設定 B（頂部與二階段面板字印徽章），此函式固定回傳空字串
function getWordSealBadgeText() {
  return "";
}

// 第十七版（v17）升級：《一般劇情》第一節 — 1～5 層營地與跨層傳送門依裝備件數分 3 階段，每階段 4 句隨機抽取（附防連抽重複保護）
let lastCampErosionLine = "";
let lastPortalErosionLine = "";
let floorSkillPageCount = 0;

function getErosionStoryLine(kind) {
  const cnt = countTextEquipPieces(hero ? hero.equip : null);
  const dict = kind === "portal"
    ? (typeof PORTAL_EROSION_TEXTS !== "undefined" ? PORTAL_EROSION_TEXTS : null)
    : (typeof CAMP_EROSION_TEXTS !== "undefined" ? CAMP_EROSION_TEXTS : null);
  if (!dict) return "";
  const raw = (cnt === 0) ? dict.zero : (cnt <= 2 ? dict.light : dict.heavy);
  if (!raw) return "";
  if (Array.isArray(raw)) {
    if (raw.length === 0) return "";
    const lastLine = (kind === "portal") ? lastPortalErosionLine : lastCampErosionLine;
    const pool = (raw.length > 1 && lastLine) ? raw.filter(s => s !== lastLine) : raw;
    const picked = randomPick(pool.length > 0 ? pool : raw);
    if (kind === "portal") lastPortalErosionLine = picked;
    else lastCampErosionLine = picked;
    return picked;
  }
  return String(raw);
}

// 第十七版（v17）新增：《boss劇情》第九節 — 終局 4 階段專屬畫面背景與底層低透明度動態暗紋（選項 2A 微調版：第 4 階段無真名水印）
let currentEndgameBgStage = "";

function ensureEndgameBgFxLayer() {
  let $layer = document.getElementById("endgame-bg-fx");
  if (!$layer) {
    $layer = document.createElement("div");
    $layer.id = "endgame-bg-fx";
    $layer.setAttribute("aria-hidden", "true");
    document.body.insertBefore($layer, document.body.firstChild);
  }
  return $layer;
}

function updateEndgameStageBackground(forceClear = false) {
  const allStageClasses = [
    "endgame-stage-sanctuary",
    "endgame-stage-boss1",
    "endgame-stage-boss2-garbled",
    "endgame-stage-boss2-rage",
  ];
  let targetStage = "";
  if (!forceClear && !gameOver) {
    if (enemy && enemy.isPhase2Boss) {
      targetStage = (enemy.inRage || enemy.halfHpTriggered)
        ? "endgame-stage-boss2-rage"
        : "endgame-stage-boss2-garbled";
    } else if (enemy && enemy.isBoss) {
      targetStage = "endgame-stage-boss1";
    } else if (floor === 6) {
      targetStage = "endgame-stage-sanctuary";
    }
  }

  if (currentEndgameBgStage === targetStage) return;
  currentEndgameBgStage = targetStage;

  allStageClasses.forEach(cls => document.body.classList.remove(cls));
  const $layer = ensureEndgameBgFxLayer();
  if (!targetStage) {
    $layer.classList.remove("active");
    $layer.innerHTML = "";
    return;
  }

  document.body.classList.add(targetStage);
  $layer.classList.add("active");

  if (targetStage === "endgame-stage-sanctuary") {
    const glyphs = ["原", "典", "聖", "殿", "王", "座", "律", "令", "文", "字"];
    $layer.innerHTML = glyphs.map((ch, idx) => {
      const left = 8 + (idx * 9) % 84;
      const top = 12 + (idx * 17) % 72;
      const size = 22 + (idx % 3) * 8;
      const dur = 9 + (idx % 4) * 2;
      const delay = -(idx * 1.3);
      return `<span class="bg-fx-sanctuary-glyph" style="left:${left}%;top:${top}%;font-size:${size}px;animation-duration:${dur}s;animation-delay:${delay}s;">${ch}</span>`;
    }).join("");
  } else if (targetStage === "endgame-stage-boss1") {
    const chains = [
      { top: 16, rot: -8, text: "鎖 ═══ 鏈 ═══ 縛 ═══ 誓 ═══ 約 ═══ 枷 ═══ 錮 ═══ 鎖 ═══ 鏈" },
      { top: 48, rot: 6,  text: "枷 ═══ 錮 ═══ 鎖 ═══ 鏈 ═══ 縛 ═══ 誓 ═══ 約 ═══ 枷 ═══ 錮" },
      { top: 78, rot: -5, text: "誓 ═══ 約 ═══ 鎖 ═══ 鏈 ═══ 枷 ═══ 錮 ═══ 縛 ═══ 誓 ═══ 約" },
    ];
    $layer.innerHTML = chains.map((c, idx) =>
      `<div class="bg-fx-boss1-chain" style="top:${c.top}%;transform:rotate(${c.rot}deg);animation-delay:${idx * 1.2}s;">${c.text}</div>`
    ).join("");
  } else if (targetStage === "endgame-stage-boss2-garbled") {
    const snippets = ["@$+%^&¥", "#?!@$%", "&*¥@#$", "%^&¥?!", "@#$%*!", "¥&^%$@"];
    $layer.innerHTML = snippets.map((str, idx) => {
      const left = 10 + (idx * 15) % 78;
      const top = 14 + (idx * 16) % 72;
      const size = 18 + (idx % 3) * 5;
      return `<span class="bg-fx-garbled-glitch" style="left:${left}%;top:${top}%;font-size:${size}px;animation-delay:${idx * 0.35}s;">${str}</span>`;
    }).join("");
  } else if (targetStage === "endgame-stage-boss2-rage") {
    // 第 4 階段：暗紅血色深淵 ＋ 上升紅燼微粒（依創作者指示：底層不浮現「文字.沙坦」真名水印）
    const embers = Array.from({ length: 14 }, (_, idx) => {
      const left = 6 + (idx * 7) % 88;
      const dur = 5.5 + (idx % 4) * 1.4;
      const delay = -(idx * 0.6);
      return `<span class="bg-fx-rage-ember" style="left:${left}%;animation-duration:${dur}s;animation-delay:${delay}s;"></span>`;
    });
    $layer.innerHTML = embers.join("");
  }
}

function triggerRageCrimsonFlash() {
  const $flash = document.createElement("div");
  $flash.className = "rage-crimson-flash-overlay";
  document.body.appendChild($flash);
  setTimeout(() => {
    if ($flash.parentNode) $flash.parentNode.removeChild($flash);
  }, 720);
}

function getFloorInfo(fl) {
  if (typeof BOSS_SANCTUARY_FLOOR !== "undefined" && fl === BOSS_SANCTUARY_FLOOR.floor) {
    return BOSS_SANCTUARY_FLOOR;
  }
  return FLOORS.find(f => f.floor === fl) || { floor: fl, name: `第 ${fl} 層`, desc: "" };
}

/* ===== 畫面輸出（一般對話框 + 戰鬥拉簾對話框 + 歷史對話紀錄） ===== */
function log(text, cls) {
  const html = colorize(escapeHtml(text));
  const p = document.createElement("p");
  p.innerHTML = html;
  if (cls) p.className = cls;

  const targetBox = (isBattleDrawerActive && $battleLog) ? $battleLog : $log;
  targetBox.appendChild(p);
  targetBox.scrollTop = targetBox.scrollHeight;

  historyLogs.push({
    kind: isBattleDrawerActive ? "battle" : "general",
    html,
    cls: cls || "",
  });
}

function sep() { log("────────────────────────", "sep"); }

// 雙行戰報輸出（第 1 行：招式與總傷害結果；第 2 行：無「└ 算式：」前綴之純算式）
function logCombatReport(isHero, mainText, formulaText) {
  const mainHtml = colorize(escapeHtml(mainText));
  const formulaHtml = colorize(escapeHtml(formulaText));
  const div = document.createElement("div");
  div.className = "combat-report" + (isHero ? "" : " enemy-atk");
  div.innerHTML = `<div class="line-main">${mainHtml}</div><div class="line-formula">${formulaHtml}</div>`;

  const targetBox = (isBattleDrawerActive && $battleLog) ? $battleLog : $log;
  targetBox.appendChild(div);
  targetBox.scrollTop = targetBox.scrollHeight;

  historyLogs.push({
    kind: "combat_report",
    isHero,
    mainHtml,
    formulaHtml,
  });
}

function openHistoryModal() {
  if (!$historyModal || !$historyContent) return;
  $historyContent.innerHTML = "";
  if (historyLogs.length === 0) {
    const emptyP = document.createElement("p");
    emptyP.className = "dim";
    emptyP.textContent = "目前尚無歷史對話紀錄。";
    $historyContent.appendChild(emptyP);
  } else {
    historyLogs.forEach(entry => {
      if (entry.kind === "battle_header") {
        const h = document.createElement("div");
        h.className = "history-battle-header";
        h.innerHTML = colorize(escapeHtml(entry.title));
        $historyContent.appendChild(h);
      } else if (entry.kind === "combat_report") {
        const div = document.createElement("div");
        div.className = "combat-report" + (entry.isHero ? "" : " enemy-atk");
        div.innerHTML = `<div class="line-main">${entry.mainHtml}</div><div class="line-formula">${entry.formulaHtml}</div>`;
        $historyContent.appendChild(div);
      } else {
        const p = document.createElement("p");
        if (entry.cls) p.className = entry.cls;
        p.innerHTML = entry.html;
        $historyContent.appendChild(p);
      }
    });
  }
  $historyModal.classList.remove("hidden");
  $historyContent.scrollTop = $historyContent.scrollHeight;
}

function closeHistoryModal() {
  if ($historyModal) $historyModal.classList.add("hidden");
}

const $btnCloseHistory = document.getElementById("btn-close-history");
if ($btnCloseHistory) {
  $btnCloseHistory.onclick = closeHistoryModal;
}
if ($historyModal) {
  $historyModal.addEventListener("click", e => {
    if (e.target === $historyModal) closeHistoryModal();
  });
}

/* ===== 第七版新增：左上角「測試者」按鈕（一鍵獲得 999 無敵套裝 ＋ 自由選擇前往樓層） ===== */
function equipTesterSuit() {
  if (!hero) return;
  hero.equip.physWeapon = { ...TESTER_EQUIP_SET.physWeapon };
  hero.equip.magWeapon = { ...TESTER_EQUIP_SET.magWeapon };
  hero.equip.armor = { ...TESTER_EQUIP_SET.armor };
  hero.hp = hero.maxHp;
}

function jumpToTesterFloor(targetFloor, targetRound = 1) {
  runSessionId++;
  closeTesterModal();
  if (typeof closeSaveModal === "function") closeSaveModal();
  if (typeof closeExitModal === "function") closeExitModal();
  isAtSafeCheckpoint = false;
  latestSafeSnapshot = null;
  isBattleDrawerActive = false;
  if ($battleDrawer) $battleDrawer.classList.remove("open");
  if ($battleLog) $battleLog.innerHTML = "";
  enemy = null;
  gameOver = false;

  floor = targetFloor;
  round = targetRound;
  floorSkillPageCount = 0;
  floorDeck = buildFloorDeck(floor);
  hero.battleStatBonus = 0;
  hero.chargeBuffs = [];
  hero.pendingDesperateBreak = false;
  hero.turnBuff = {};
  hero.usedSkillThisTurn = null;
  hero.justReadySkills = {};
  hero.trueNameStunActive = false;
  lastRenderedBuffKeys = new Set();
  if ($dialogueStage) {
    $dialogueStage.classList.remove("crystal-wall-active", "charge-dmg-reduce-active");
  }
  if ($status) {
    $status.classList.remove("status-dmg-reduce-active", "status-dmg-reduce-hit");
  }
  hero.baseMaxHp = HERO_BASE.hp + (floor - 1) * FLOOR_HP_BONUS;
  recalcHeroMaxHp();
  hero.hp = hero.maxHp;
  equipTesterSuit();

  const fInfo = getFloorInfo(floor);
  if (window.AnimStage && typeof window.AnimStage.resetStage === "function") {
    window.AnimStage.resetStage(floor, fInfo.name, countTextEquipPieces(hero.equip));
  }
  $log.innerHTML = "";
  log(`【測試者模式】已裝備無敵套裝（物理武器 999、魔法武器 999、物理防禦 999、魔法防禦 999），並傳送至第 ${floor} 層【${fInfo.name}】（第 ${round} 回合）！`, "big");
  presentRound();
}

function openTesterModal() {
  if (!hero) return;
  equipTesterSuit();
  renderStatus();

  if (!$testerModal || !$testerFloorList) return;
  $testerFloorList.innerHTML = "";

  FLOORS.forEach(f => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = `前往第 ${f.floor} 層【${f.name}】（第 1 回合）`;
    btn.onclick = () => jumpToTesterFloor(f.floor, 1);
    $testerFloorList.appendChild(btn);
  });

  const btnBoss = document.createElement("button");
  btnBoss.type = "button";
  btnBoss.textContent = "直達第 5 層第 6 回合【踏入第 6 層文字聖殿／魔王戰】";
  btnBoss.onclick = () => jumpToTesterFloor(5, ROUNDS_PER_FLOOR);
  $testerFloorList.appendChild(btnBoss);

  const btnStay = document.createElement("button");
  btnStay.type = "button";
  btnStay.textContent = "留在當前位置繼續（僅穿戴 999 無敵套裝）";
  btnStay.onclick = () => {
    closeTesterModal();
    log("【測試者模式】已穿戴 999 無敵套裝（物理武器 999、魔法武器 999、物理防禦 999、魔法防禦 999）！", "hit");
    renderStatus();
    if (enemy) showCombatButtons();
  };
  $testerFloorList.appendChild(btnStay);

  $testerModal.classList.remove("hidden");
}

function closeTesterModal() {
  if ($testerModal) $testerModal.classList.add("hidden");
}

const $btnCloseTester = document.getElementById("btn-close-tester");
if ($btnCloseTester) {
  $btnCloseTester.onclick = closeTesterModal;
}
if ($testerModal) {
  $testerModal.addEventListener("click", e => {
    if (e.target === $testerModal) closeTesterModal();
  });
}

function setChoices(list) {
  if (document.activeElement && typeof document.activeElement.blur === "function") {
    document.activeElement.blur();
  }
  $choices.innerHTML = "";
  list.forEach(({ label, action, btnClass, disabled, cdReadyGlow, rippleColor, skillId }) => {
    const b = document.createElement("button");
    if (btnClass) b.className = btnClass;
    if (cdReadyGlow && !disabled) {
      b.classList.add("skill-cd-ready");
    }
    if (skillId) {
      b.dataset.skillId = skillId;
    }
    if (disabled) {
      b.disabled = true;
      b.classList.add("skill-btn-disabled");
    }
    b.innerHTML = colorize(escapeHtml(label));
    b.onclick = () => {
      if (disabled) return;
      if (rippleColor) {
        playSkillButtonEnergyRipple(b, rippleColor);
      }
      b.blur();
      if (action) action();
    };
    $choices.appendChild(b);
  });
}

// 渲染第 1 部分（頂部勇者資訊欄：左上角附「測試者」按鈕；第 3 行順序改為「物攻｜物防｜魔攻｜魔防」）與第 2 部分（敵人對戰卡）
function renderStatus() {
  if (window.AnimStage && typeof hero !== 'undefined' && hero) {
    const _fi = (typeof getFloorInfo === 'function') ? getFloorInfo(floor) : { name: '' };
    const _ec = (typeof countTextEquipPieces === 'function') ? countTextEquipPieces(hero.equip) : 0;
    window.AnimStage.syncState(floor, _fi ? _fi.name : '', _ec, (typeof enemy !== 'undefined') ? enemy : null);
  }
  updateEndgameStageBackground();
  const s = calcStats(HERO_BASE, hero.equip, true);
  const curShield = enemy ? hero.shield : s.shield;
  if (enemy && curShield > (hero.maxBattleShield || 0)) {
    hero.maxBattleShield = curShield;
  }
  const maxShield = enemy ? Math.max(s.shield, hero.maxBattleShield || 0, curShield) : s.shield;
  const hpCur = Math.max(0, hero.hp);
  const hpPct = hero.maxHp > 0 ? Math.max(0, Math.min(100, (hpCur / hero.maxHp) * 100)) : 0;
  const isHeroHealing = (lastHeroHp !== null && hero.hp >= lastHeroHp);
  lastHeroHp = hero.hp;
  const shCur = Math.max(0, curShield);
  const skillShCur = enemy ? Math.max(0, Math.min(shCur, hero.skillShield || 0)) : 0;
  const baseShCur = Math.max(0, shCur - skillShCur);
  const isHeroShieldGain = (lastHeroShield !== null && shCur >= lastHeroShield);
  lastHeroShield = shCur;
  const shPct = maxShield > 0 ? Math.max(0, Math.min(100, (shCur / maxShield) * 100)) : 0;
  const baseShPct = maxShield > 0 ? Math.max(0, Math.min(100, (baseShCur / maxShield) * 100)) : 0;
  const skillShPct = maxShield > 0 ? Math.max(0, Math.min(100 - baseShPct, (skillShCur / maxShield) * 100)) : 0;

  const fInfo = getFloorInfo(floor);
  const modeTag = gameMode === "poker" ? "［撲克模式］" : "［骰子模式］";
  const stageTitle = (enemy && enemy.isPhase2Boss)
    ? `勇者${modeTag}　精神世界【心魔決戰】`
    : (floor === 6)
      ? `勇者${modeTag}　第 6 層【${fInfo.name}】`
      : `勇者${modeTag}　第 ${floor} 層【${fInfo.name}】　第 ${round} / ${ROUNDS_PER_FLOOR} 回合`;

  const skillCount = (hero && hero.skills) ? hero.skills.length : 0;
  const skillBtnLabel = skillExpanded ? `技能(${skillCount}/2) ▲` : `技能(${skillCount}/2) ▼`;
  const equipBtnLabel = equipExpanded ? "裝備 ▲" : "裝備 ▼";

  // 第 1 部分：頂部勇者面板（單次建立骨架＋原地更新 DOM 以確保 CSS transition 與白色受傷殘影流暢運作）
  let $heroHpFill = $status.querySelector(".bar-fill.hp-hero");
  if (!$heroHpFill) {
    $status.innerHTML = `
      <div class="hero-status-hex-overlay" id="hero-status-hex-overlay" aria-hidden="true"></div>
      <div class="panel-row-top">
        <div class="panel-title-group">
          <button type="button" class="tester-btn" id="btn-tester">測試者</button>
          <div class="panel-title" id="hero-panel-title"></div>
          <div class="hero-buff-tag" id="hero-panel-tag"></div>
        </div>
        <div class="header-actions">
          <span class="word-seal-badge hidden" id="hero-word-seal"></span>
          <button type="button" class="mini-btn" id="btn-toggle-skill"></button>
          <button type="button" class="mini-btn" id="btn-toggle-equip"></button>
          <button type="button" class="mini-btn" id="btn-open-history">歷史對話</button>
          <button type="button" class="mini-btn" id="btn-open-exit">退出</button>
        </div>
      </div>
      <div class="bars-row">
        <div class="stat-bar-group">
          <span class="stat-label">生命</span>
          <div class="bar-track" id="hero-hp-track">
            <div class="bar-ghost hp-hero-ghost" style="width:${hpPct}%"></div>
            <div class="bar-fill hp-hero" style="width:${hpPct}%"></div>
          </div>
          <span class="stat-num" id="hero-hp-num"></span>
        </div>
        <div class="stat-bar-group">
          <span class="stat-label">護盾</span>
          <div class="bar-track" id="hero-sh-track">
            <div class="bar-ghost shield-ghost hp-hero-sh-ghost" style="width:${shPct}%"></div>
            <div class="bar-fill shield-fill" id="hero-sh-fill" style="width:${baseShPct}%"></div>
            <div class="bar-fill shield-fill-yellow" id="hero-sh-fill-yellow" style="left:${baseShPct}%; width:${skillShPct}%"></div>
          </div>
          <span class="stat-num" id="hero-sh-num"></span>
        </div>
      </div>
      <div class="stats-quad-row" id="hero-stats-quad"></div>
      <div id="skill-drawer" class="hidden"></div>
      <div id="equip-drawer" class="hidden"></div>`;

    const $btnTester = document.getElementById("btn-tester");
    if ($btnTester) $btnTester.onclick = openTesterModal;
    const $btnSkill = document.getElementById("btn-toggle-skill");
    if ($btnSkill) {
      $btnSkill.onclick = () => {
        skillExpanded = !skillExpanded;
        if (skillExpanded) equipExpanded = false;
        renderStatus();
      };
    }
    const $btnEquip = document.getElementById("btn-toggle-equip");
    if ($btnEquip) {
      $btnEquip.onclick = () => {
        equipExpanded = !equipExpanded;
        if (equipExpanded) skillExpanded = false;
        renderStatus();
      };
    }
    const $btnHist = document.getElementById("btn-open-history");
    if ($btnHist) $btnHist.onclick = openHistoryModal;
    const $btnExit = document.getElementById("btn-open-exit");
    if ($btnExit) $btnExit.onclick = () => {
      if (typeof openExitModal === "function") openExitModal();
    };
  }

  const $title = document.getElementById("hero-panel-title");
  if ($title) $title.innerHTML = colorize(escapeHtml(stageTitle));

  const $heroSeal = document.getElementById("hero-word-seal");
  if ($heroSeal) {
    const sealText = getWordSealBadgeText(hero ? hero.equip : null);
    if (sealText) {
      $heroSeal.textContent = sealText;
      $heroSeal.classList.remove("hidden");
    } else {
      $heroSeal.textContent = "";
      $heroSeal.classList.add("hidden");
    }
  }

  const $btnSkill = document.getElementById("btn-toggle-skill");
  if ($btnSkill) {
    $btnSkill.textContent = skillBtnLabel;
    $btnSkill.classList.toggle("active", !!skillExpanded);
  }

  const $btnEquip = document.getElementById("btn-toggle-equip");
  if ($btnEquip) {
    $btnEquip.textContent = equipBtnLabel;
    $btnEquip.classList.toggle("active", !!equipExpanded);
  }

  $heroHpFill = $status.querySelector(".bar-fill.hp-hero");
  const $heroHpGhost = $status.querySelector(".bar-ghost.hp-hero-ghost");
  const $heroShFill = document.getElementById("hero-sh-fill");

  if ($heroHpGhost && $heroHpFill) {
    if (isHeroHealing) {
      $heroHpGhost.classList.add("instant");
      $heroHpGhost.style.width = hpPct + "%";
      $heroHpFill.style.width = hpPct + "%";
    } else {
      $heroHpGhost.classList.remove("instant");
      $heroHpFill.style.width = hpPct + "%";
      $heroHpGhost.style.width = hpPct + "%";
    }
  }
  const isDmgReduceProtected = !!(enemy && hero && hero.turnBuff && hero.turnBuff.dmgReduceRatio > 0);
  $status.classList.toggle("status-dmg-reduce-active", isDmgReduceProtected);

  const $heroTag = document.getElementById("hero-panel-tag");
  if ($heroTag) {
    const buffItems = getHeroActiveBuffItems();
    const nextKeys = new Set(buffItems.map(b => b.key));
    $heroTag.innerHTML = buffItems.map(item => {
      const isNew = !lastRenderedBuffKeys.has(item.key);
      return `<span class="hero-buff-pill buff-cat-${item.category}${isNew ? " pop-in" : ""}" data-buff-key="${escapeHtml(item.key)}">${escapeHtml(item.label)}</span>`;
    }).join("");
    lastRenderedBuffKeys = nextKeys;
  }

  const $heroShYellow = document.getElementById("hero-sh-fill-yellow");
  const $heroShGhost = $status.querySelector(".bar-ghost.hp-hero-sh-ghost");
  if ($heroShGhost && $heroShFill) {
    if (isHeroShieldGain) {
      $heroShGhost.classList.add("instant");
      $heroShGhost.style.width = shPct + "%";
      $heroShFill.style.width = baseShPct + "%";
    } else {
      $heroShGhost.classList.remove("instant");
      $heroShFill.style.width = baseShPct + "%";
      $heroShGhost.style.width = shPct + "%";
    }
  } else if ($heroShFill) {
    $heroShFill.style.width = baseShPct + "%";
  }
  if ($heroShYellow) {
    $heroShYellow.style.left = baseShPct + "%";
    $heroShYellow.style.width = skillShPct + "%";
  }

  const $hpNum = document.getElementById("hero-hp-num");
  if ($hpNum) $hpNum.textContent = `${hpCur} / ${hero.maxHp}`;
  const $shNum = document.getElementById("hero-sh-num");
  if ($shNum) $shNum.textContent = `${Math.max(0, curShield)} / ${maxShield}`;

  const $quad = document.getElementById("hero-stats-quad");
  if ($quad) {
    $quad.innerHTML = `
      <div class="stat-cell" id="hero-stat-physAtk">物攻 <span class="val">${s.physAtk}</span></div>
      <div class="stat-cell" id="hero-stat-physDef">物防 <span class="val">${s.physDef}</span></div>
      <div class="stat-cell" id="hero-stat-magAtk">魔攻 <span class="val">${s.magAtk}</span></div>
      <div class="stat-cell" id="hero-stat-magDef">魔防 <span class="val">${s.magDef}</span></div>`;
  }

  const $skillDrawer = document.getElementById("skill-drawer");
  if ($skillDrawer) {
    $skillDrawer.classList.toggle("hidden", !skillExpanded);
    const heroSkills = (hero && hero.skills) ? hero.skills : [];
    let skillsHtml = `<div class="floating-drawer-header"><span>已裝備局內技能（${heroSkills.length} / ${MAX_EQUIPPED_SKILLS}）</span><button type="button" class="mini-btn" id="btn-close-skill-drawer">✕ 關閉</button></div>`;
    if (heroSkills.length === 0) {
      skillsHtml += `<div class="dim">尚未領悟任何技能（可於探索途中選擇「戰技殘頁」事件抽取領悟）。</div>`;
    } else {
      heroSkills.forEach((sk, idx) => {
        const cdLeft = (hero.skillCooldowns && hero.skillCooldowns[sk.id]) ? hero.skillCooldowns[sk.id] : 0;
        const cdTag = enemy
          ? (cdLeft > 0 ? `冷卻中（剩餘 ${cdLeft} 回合）` : "立即可用")
          : `冷卻 ${sk.cd} 回合（每戰重置）`;
        skillsHtml += `
          <div class="skill-detail-card cat-${sk.category}">
            <div class="skill-detail-title">
              <span>槽位 ${idx + 1}：【${escapeHtml(sk.name)}】</span>
              <span class="skill-cat-badge cat-${sk.category}">${escapeHtml(sk.categoryLabel)}｜${escapeHtml(cdTag)}</span>
            </div>
            <div class="skill-detail-desc">${escapeHtml(sk.desc)}</div>
          </div>`;
      });
    }
    $skillDrawer.innerHTML = skillsHtml;
    const $btnCloseSk = document.getElementById("btn-close-skill-drawer");
    if ($btnCloseSk) {
      $btnCloseSk.onclick = () => {
        skillExpanded = false;
        renderStatus();
      };
    }
  }

  const $drawer = document.getElementById("equip-drawer");
  if ($drawer) {
    $drawer.classList.toggle("hidden", !equipExpanded);
    const swordItem = getHeroSword();
    const swordRowHtml = swordItem
      ? `<div class="equip-drawer-sword-line">神聖誓約：${escapeHtml(itemText(swordItem))}</div>`
      : "";
    $drawer.innerHTML = `
      <div class="floating-drawer-header"><span>當前穿戴裝備（5 格常駐）</span><button type="button" class="mini-btn" id="btn-close-equip-drawer">✕ 關閉</button></div>
      <div>物理武器：${escapeHtml(itemText(hero.equip.physWeapon))}</div>
      <div>魔法武器：${escapeHtml(itemText(hero.equip.magWeapon))}</div>
      <div>裝甲：${escapeHtml(itemText(hero.equip.armor))}</div>
      <div>盾牌：${escapeHtml(itemText(hero.equip.shield))}</div>
      <div class="equip-drawer-relic-line">飾品：${escapeHtml(itemText(hero.equip.accessory))}</div>
      ${swordRowHtml}`;
    const $btnCloseEq = document.getElementById("btn-close-equip-drawer");
    if ($btnCloseEq) {
      $btnCloseEq.onclick = () => {
        equipExpanded = false;
        renderStatus();
      };
    }
  }

  // 第 2 部分：獨立 3 行「敵人對戰卡」（原地更新 DOM 保留生命殘影與護盾平滑過渡）
  if (enemy && $enemyPanel) {
    const eColor = ENEMY_COLORS[enemy.name] || "#ff5c5c";
    $enemyPanel.style.setProperty("--enemy-glow", eColor);
    $enemyPanel.style.setProperty("--enemy-glow-soft", hexToRgba(eColor, 0.42));
    $enemyPanel.style.setProperty("--enemy-glow-inset", hexToRgba(eColor, 0.14));

    let weakNote = "";
    if (enemy.weakness === "phys") {
      weakNote = enemy.isBoss ? "［破綻：物防−30%］" : "［破綻：物防減半］";
    } else if (enemy.weakness === "mag") {
      weakNote = enemy.isBoss ? "［破綻：魔防−30%］" : "［破綻：魔防減半］";
    } else if (enemy.isPhase2Boss) {
      weakNote = enemy.inRage
        ? `［真名狂暴：攻擊×${PHASE2_BOSS_RAGE_MULT}］`
        : `［亂碼侵蝕：攻擊×${PHASE2_BOSS_INIT_MULT}｜亂碼障壁］`;
    }
    if (enemy.burnTurns && enemy.burnTurns > 0) {
      weakNote += (weakNote ? " " : "") + `［🔥燃燒：剩 ${enemy.burnTurns} 回合］`;
    }

    const eHpCur = Math.max(0, enemy.hp);
    const eHpPct = enemy.maxHp > 0 ? Math.max(0, Math.min(100, (eHpCur / enemy.maxHp) * 100)) : 0;
    const isEnemyHealing = (lastEnemyHp !== null && enemy.hp >= lastEnemyHp);
    lastEnemyHp = enemy.hp;
    const eShMax = enemy.maxShield || 0;
    const eShCur = Math.max(0, enemy.shield);
    const isEnemyShieldGain = (lastEnemyShield !== null && eShCur >= lastEnemyShield);
    lastEnemyShield = eShCur;
    const eShPct = eShMax > 0 ? Math.max(0, Math.min(100, (eShCur / eShMax) * 100)) : 0;

    const pDefHtml = enemy.weakness === "phys"
      ? `<span class="debuff">${enemy.curPhysDef}↓</span>`
      : `<span class="val">${enemy.curPhysDef}</span>`;
    const mDefHtml = enemy.weakness === "mag"
      ? `<span class="debuff">${enemy.curMagDef}↓</span>`
      : `<span class="val">${enemy.curMagDef}</span>`;

    let $eHpFill = $enemyPanel.querySelector(".bar-fill.hp-enemy");
    if (!$eHpFill || lastRenderedEnemyRef !== enemy) {
      lastRenderedEnemyRef = enemy;
      $enemyPanel.innerHTML = `
        <div class="enemy-panel-slash" aria-hidden="true"></div>
        <div class="enemy-panel-slash-2" aria-hidden="true"></div>
        ${buildShieldFxLayerHtml(false)}
        <div class="panel-row-top">
          <div class="panel-title" id="enemy-panel-title"></div>
          <div class="header-actions">
            <span class="word-seal-badge hidden" id="enemy-word-seal"></span>
            <div class="enemy-tag" id="enemy-panel-tag"></div>
          </div>
        </div>
        <div class="bars-row">
          <div class="stat-bar-group">
            <span class="stat-label">生命</span>
            <div class="bar-track" id="enemy-hp-track">
              <div class="bar-ghost hp-enemy-ghost" style="width:${eHpPct}%"></div>
              <div class="bar-fill hp-enemy" style="width:${eHpPct}%"></div>
              <div class="garbled-hp-cover hidden" id="enemy-garbled-cover" aria-hidden="true">@$+%^&amp;¥#?!@$+%^&amp;¥</div>
            </div>
            <span class="stat-num" id="enemy-hp-num"></span>
          </div>
          <div class="stat-bar-group">
            <span class="stat-label">護盾</span>
            <div class="bar-track" id="enemy-sh-track">
              <div class="bar-ghost shield-ghost hp-enemy-sh-ghost" style="width:${eShPct}%"></div>
              <div class="bar-fill shield-fill" id="enemy-sh-fill" style="width:${eShPct}%"></div>
            </div>
            <span class="stat-num" id="enemy-sh-num"></span>
          </div>
        </div>
        <div class="stats-quad-row" id="enemy-stats-quad"></div>`;
    }

    const $eTitle = document.getElementById("enemy-panel-title");
    if ($eTitle) $eTitle.innerHTML = `敵人：${colorize(escapeHtml(enemy.name))}`;
    const $eTag = document.getElementById("enemy-panel-tag");
    if ($eTag) $eTag.textContent = weakNote;
    const $eSeal = document.getElementById("enemy-word-seal");
    if ($eSeal) {
      const eSealText = enemy.isPhase2Boss ? getWordSealBadgeText(hero ? hero.equip : null) : "";
      if (eSealText) {
        $eSeal.textContent = eSealText;
        $eSeal.classList.remove("hidden");
      } else {
        $eSeal.textContent = "";
        $eSeal.classList.add("hidden");
      }
    }
    const $garbledCover = document.getElementById("enemy-garbled-cover");
    if ($garbledCover) {
      const showGarbled = !!(enemy.isPhase2Boss && !enemy.halfHpTriggered);
      $garbledCover.classList.toggle("hidden", !showGarbled);
    }

    $eHpFill = $enemyPanel.querySelector(".bar-fill.hp-enemy");
    const $eHpGhost = $enemyPanel.querySelector(".bar-ghost.hp-enemy-ghost");
    const $eShFill = document.getElementById("enemy-sh-fill");

    if ($eHpGhost && $eHpFill) {
      if (isEnemyHealing) {
        $eHpGhost.classList.add("instant");
        $eHpGhost.style.width = eHpPct + "%";
        $eHpFill.style.width = eHpPct + "%";
      } else {
        $eHpGhost.classList.remove("instant");
        $eHpFill.style.width = eHpPct + "%";
        $eHpGhost.style.width = eHpPct + "%";
      }
    }
    const $eShGhost = $enemyPanel.querySelector(".bar-ghost.hp-enemy-sh-ghost");
    if ($eShGhost && $eShFill) {
      if (isEnemyShieldGain) {
        $eShGhost.classList.add("instant");
        $eShGhost.style.width = eShPct + "%";
        $eShFill.style.width = eShPct + "%";
      } else {
        $eShGhost.classList.remove("instant");
        $eShFill.style.width = eShPct + "%";
        $eShGhost.style.width = eShPct + "%";
      }
    } else if ($eShFill) {
      $eShFill.style.width = eShPct + "%";
    }
    if ($eShFill) {
      $eShFill.classList.toggle("dark-origin-shield", !!(enemy.isPhase2Boss && enemy.inRage));
    }

    const $eHpNum = document.getElementById("enemy-hp-num");
    if ($eHpNum) $eHpNum.textContent = `${eHpCur} / ${enemy.maxHp}`;
    const $eShNum = document.getElementById("enemy-sh-num");
    if ($eShNum) $eShNum.textContent = `${eShCur} / ${eShMax}`;

    const $eQuad = document.getElementById("enemy-stats-quad");
    if ($eQuad) {
      $eQuad.innerHTML = `
        <div class="stat-cell" id="enemy-stat-physAtk">物攻 <span class="val">${enemy.physAtk}</span></div>
        <div class="stat-cell" id="enemy-stat-physDef">物防 ${pDefHtml}</div>
        <div class="stat-cell" id="enemy-stat-magAtk">魔攻 <span class="val">${enemy.magAtk}</span></div>
        <div class="stat-cell" id="enemy-stat-magDef">魔防 ${mDefHtml}</div>`;
    }

    $enemyPanel.classList.remove("hidden");
  } else if ($enemyPanel) {
    lastRenderedEnemyRef = null;
    $enemyPanel.classList.add("hidden");
  }
}

/* ===== 第 16.1 版升級：通用「可點擊／按鍵跳過」等待工具（讓全遊戲所有文字動畫皆支援點擊跳過） ===== */
function isSkipKeyEvent(e) {
  if (!e) return false;
  const k = e.key;
  return k === "Enter" || k === " " || k === "Spacebar" || k === "Escape";
}

function waitSkippableMs(durationMs) {
  return new Promise(resolve => {
    let done = false;
    let timer = null;
    const finish = () => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("pointerdown", onPointerSkip, true);
      window.removeEventListener("keydown", onKeySkip, true);
      resolve(true);
    };
    const onPointerSkip = (e) => {
      e.preventDefault();
      e.stopPropagation();
      finish();
    };
    const onKeySkip = (e) => {
      if (!isSkipKeyEvent(e)) return;
      e.preventDefault();
      e.stopPropagation();
      finish();
    };
    window.addEventListener("pointerdown", onPointerSkip, { capture: true });
    window.addEventListener("keydown", onKeySkip, { capture: true });
    timer = setTimeout(() => {
      if (done) return;
      done = true;
      window.removeEventListener("pointerdown", onPointerSkip, true);
      window.removeEventListener("keydown", onKeySkip, true);
      resolve(false);
    }, durationMs);
  });
}

/* ===== 第九版／第 16.1 版更新：裝備紫色文字縮小消失動畫（支援點擊任意處跳過）與全螢幕文字轉場（支援點擊任意處跳過） ===== */
async function playEquipTextAnim(char) {
  const $ov = document.getElementById("equip-anim-overlay");
  if (!$ov) return;
  const $char = $ov.querySelector(".equip-anim-char");
  if ($char) $char.textContent = char;
  $ov.classList.remove("hidden", "animating");
  void $ov.offsetWidth;
  $ov.classList.add("show", "animating");
  const skipped = await waitSkippableMs(2500);
  $ov.classList.remove("show");
  if (!skipped) {
    await sleep(300);
  }
  $ov.classList.remove("animating");
  $ov.classList.add("hidden");
}

async function playFadeOutTextScreen(text, color = "#ffd23f", withScanline = false, durationMs = 2800) {
  const $ov = document.getElementById("text-fade-overlay");
  if (!$ov) return;
  const $cnt = $ov.querySelector(".fade-content");
  if ($cnt) {
    $cnt.textContent = text;
    $cnt.style.color = color;
  }
  $ov.style.setProperty("--fade-text-ms", durationMs + "ms");
  $ov.classList.remove("hidden", "animating", "with-scanline");
  if (withScanline) $ov.classList.add("with-scanline");
  void $ov.offsetWidth;
  $ov.classList.add("show", "animating");
  const skipped = await waitSkippableMs(durationMs);
  $ov.classList.remove("show");
  if (!skipped) {
    await sleep(300);
  }
  $ov.classList.remove("animating", "with-scanline");
  $ov.classList.add("hidden");
}

/* ===== 擲骰、抽撲克牌、戰鬥拉簾對話框與戰鬥效果動畫 ===== */
const $dice = document.getElementById("dice");
const $pokerDraw = document.getElementById("poker-draw");
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 初始化撲克牌背 DOM
if ($pokerDraw) {
  $pokerDraw.querySelectorAll(".deck-card, .drawn-face.back").forEach(el => {
    el.innerHTML = renderCardBackHtml();
  });
}

// 進入戰鬥動畫：先顯示「戰鬥開始了！！！」並漸漸消失，隨後從頂部拉下戰鬥對話框
async function openBattleDrawerAnim(enemyName) {
  const mySession = runSessionId;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if ($battleLog) $battleLog.innerHTML = "";
  if ($battleDrawerTitle) {
    $battleDrawerTitle.innerHTML = colorize(`與 ${escapeHtml(enemyName)} 的戰鬥`);
  }

  if ($battleIntroOverlay && !reduce) {
    const $txt = document.getElementById("battle-intro-text");
    if ($txt) $txt.textContent = BATTLE_INTRO_TEXT;
    $battleIntroOverlay.classList.remove("active");
    void $battleIntroOverlay.offsetWidth;
    $battleIntroOverlay.classList.add("active");
    await waitSkippableMs(BATTLE_INTRO_MS);
    $battleIntroOverlay.classList.remove("active");
    if (mySession !== runSessionId) return;
  }

  if ($battleDrawer) {
    $battleDrawer.classList.add("open");
    if (!reduce) {
      await sleep(BATTLE_DRAWER_MS);
      if (mySession !== runSessionId) {
        $battleDrawer.classList.remove("open");
        return;
      }
    }
  }
  isBattleDrawerActive = true;
}

// 戰鬥結束動畫：從底部往上收回戰鬥對話框
async function closeBattleDrawerAnim() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  isBattleDrawerActive = false;
  if ($battleDrawer && $battleDrawer.classList.contains("open")) {
    $battleDrawer.classList.remove("open");
    if (!reduce) {
      await sleep(BATTLE_DRAWER_MS);
    }
  }
}

async function rollPokerAnim(who, color, card, note, specialPrompt = "") {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $who = $pokerDraw.querySelector(".who");
  const $stage = $pokerDraw.querySelector(".stage-label");
  const $deckStack = $pokerDraw.querySelector(".deck-stack");
  const $drawnWrap = $pokerDraw.querySelector(".drawn-card-wrapper");
  const $drawnFront = $pokerDraw.querySelector(".drawn-face.front");
  const $badge = $pokerDraw.querySelector(".value-badge");
  const $note = $pokerDraw.querySelector(".note");

  $who.innerHTML = colorize(escapeHtml(who)) + " 抽撲克牌";
  $who.style.color = color || "#e8e8e8";

  // 第九版更新：抽牌動畫完結前撲克下方不提前顯示提示
  $note.innerHTML = "";

  $badge.textContent = "";
  $drawnFront.innerHTML = renderPokerCardHtml(card);
  $drawnWrap.style.setProperty("--poker-draw-ms", POKER_DRAW_MS + "ms");
  $drawnWrap.className = "drawn-card-wrapper";

  $pokerDraw.classList.add("show");
  if (!reduce) {
    $stage.textContent = "正在洗牌...";
    $deckStack.className = "deck-stack shuffling";
    await sleep(POKER_SHUFFLE_MS);

    $stage.textContent = "抽出撲克牌！";
    $deckStack.className = "deck-stack recede";
    $drawnWrap.className = "drawn-card-wrapper drawing";
    await sleep(POKER_DRAW_MS);
  } else {
    $deckStack.className = "deck-stack recede";
  }

  $drawnWrap.className = "drawn-card-wrapper landed" + (card.forceAcePierce ? " force-max-green-glow" : "");
  const isLetter = (card.rank === "A" || card.rank === "J" || card.rank === "Q" || card.rank === "K");
  const hint = isLetter ? `（${card.rank} 代表數字 ${card.value}）` : `（點數 ${card.value}）`;
  $stage.textContent = "抽牌結果";
  $badge.textContent = `抽中：${card.suit.name} ${card.label} ${hint}`;

  // 第九版更新：抽牌動畫完結後才顯示特殊效果提示（支援雙行並列），並在此定格停留 1 秒（POKER_HOLD_MS）
  if (specialPrompt) {
    $note.innerHTML = `<span class="poker-special-hint">${specialPrompt}</span>`;
  } else {
    $note.innerHTML = "";
  }

  await sleep(POKER_HOLD_MS);
  $pokerDraw.classList.remove("show");
  await sleep(120);
}

async function rollDiceAnim(who, color, result, note, isForceMaxGreen = false) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $who = $dice.querySelector(".who"), $face = $dice.querySelector(".face"), $note = $dice.querySelector(".note");
  $who.innerHTML = colorize(escapeHtml(who)) + " 擲骰";
  $who.style.color = color || "#e8e8e8";
  $note.innerHTML = colorize(escapeHtml(note || ""));
  $face.classList.remove("landed", "force-max-green-glow");
  $face.style.borderColor = color || "#e8e8e8";
  $dice.classList.add("show");
  if (!reduce) {
    $face.classList.add("rolling");
    const end = Date.now() + DICE_ROLL_MS;
    while (Date.now() < end) {
      $face.textContent = rollD20();
      await sleep(DICE_TICK_MS);
    }
    $face.classList.remove("rolling");
  }
  $face.textContent = result;
  $face.classList.add("landed");
  if (isForceMaxGreen) $face.classList.add("force-max-green-glow");
  await sleep(DICE_HOLD_MS);
  $dice.classList.remove("show");
  await sleep(120);
}

function replayClass(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

async function bossAppearAnim() {
  const $b = document.getElementById("boss-appear");
  replayClass($b, "show");
  await sleep(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 600 : BOSS_APPEAR_MS);
  $b.classList.remove("show");
}

// 第八版更新：魔王過場文字停留5秒，並支援點擊螢幕任意處或按鍵立即跳過該段文字前往下一段
async function storyTextAnim(text, customDuration = STORY_BOSS_LINE_MS) {
  const $t = document.querySelector("#story .text");
  $t.innerHTML = colorize(escapeHtml(text));

  const total = customDuration;
  const showRatio = 0.08;
  const holdRatio = 0.84;

  return new Promise((resolve) => {
    let finished = false;
    let anim = null;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      window.removeEventListener("pointerdown", onPointerSkip, true);
      window.removeEventListener("keydown", onKeySkip, true);
      if (anim) {
        try { anim.cancel(); } catch (e) {}
      }
      $t.style.opacity = "0";
      resolve();
    };

    const onPointerSkip = (e) => {
      e.preventDefault();
      e.stopPropagation();
      cleanup();
    };
    const onKeySkip = (e) => {
      if (!isSkipKeyEvent(e)) return;
      e.preventDefault();
      e.stopPropagation();
      cleanup();
    };

    window.addEventListener("pointerdown", onPointerSkip, { capture: true });
    window.addEventListener("keydown", onKeySkip, { capture: true });

    anim = $t.animate([
      { opacity: 0, offset: 0 },
      { opacity: 1, offset: showRatio },
      { opacity: 1, offset: holdRatio },
      { opacity: 0, offset: 1 },
    ], { duration: total, easing: "ease-in-out", fill: "forwards" });

    anim.finished.then(() => {
      cleanup();
    }).catch(() => {
      cleanup();
    });
  });
}

async function storyBg(from, to, ms) {
  const $s = document.getElementById("story");
  const a = $s.animate([{ backgroundColor: `rgba(0,0,0,${from})` }, { backgroundColor: `rgba(0,0,0,${to})` }],
    { duration: ms, easing: "ease-in-out", fill: "forwards" });
  await a.finished;
}

// 通用黑幕文字消失演出：畫面變暗 → 依序在畫面中心浮現每句文字並漸漸增加透明度直到完全消失 → 畫面亮度回復正常
async function playStorySequence(lines, darkness = DEFEAT_DARKNESS, restoreBrightness = true, options = {}) {
  if (skillExpanded || equipExpanded) {
    skillExpanded = false;
    equipExpanded = false;
    renderStatus();
  }
  const $s = document.getElementById("story");
  const $t = $s ? $s.querySelector(".text") : null;
  if ($t) {
    $t.classList.toggle("dizzy-stun-text", !!options.dizzy);
  }
  $s.getAnimations().forEach(a => a.cancel());
  $s.classList.add("show");
  if (options.alreadyDark) {
    $s.style.backgroundColor = `rgba(0,0,0,${darkness})`;
  } else {
    $s.style.backgroundColor = "rgba(0,0,0,0)";
    await storyBg(0, darkness, 500);
  }
  const lineMs = options.customDuration || STORY_BOSS_LINE_MS;
  for (const line of lines) {
    await storyTextAnim(line, lineMs);
  }
  if ($t) {
    $t.classList.remove("dizzy-stun-text");
  }
  if (restoreBrightness) {
    await storyBg(darkness, 0, 500);
    $s.classList.remove("show");
    $s.getAnimations().forEach(a => a.cancel());
  }
}

// 第 16.1 版新增：《boss劇情》第七節 — 二階段半血（67 HP）亂碼障壁向下掉落至對話框處並漸隱消失動畫（支援點擊跳過）
async function playGarbledCoverDropAnim() {
  const $cover = document.getElementById("enemy-garbled-cover");
  const $track = document.getElementById("enemy-hp-track");
  if (!$track || !$fxFlightLayer) {
    if ($cover) $cover.classList.add("hidden");
    return;
  }
  const tRect = $track.getBoundingClientRect();
  const dRect = $dialogueStage ? $dialogueStage.getBoundingClientRect() : null;
  if ($cover) $cover.classList.add("hidden");
  if (tRect.width <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  const targetY = dRect ? dRect.top : (tRect.bottom + 36);
  const dropDist = Math.max(24, targetY - tRect.bottom);
  const symbols = ["@", "$", "+", "%", "^", "&", "¥", "#", "?", "!"];
  const halfWidth = tRect.width * 0.5;
  const els = [];
  const anims = [];

  for (let i = 0; i < symbols.length; i++) {
    const span = document.createElement("div");
    span.className = "falling-garbled-char";
    span.textContent = symbols[i];
    const sx = tRect.left + (halfWidth * (i + 0.5) / symbols.length);
    const sy = tRect.top + tRect.height * 0.5;
    span.style.left = sx + "px";
    span.style.top = sy + "px";
    $fxFlightLayer.appendChild(span);
    els.push(span);

    const driftX = (Math.random() - 0.5) * 18;
    const rot = (Math.random() - 0.5) * 45;
    const delay = i * 28;
    const a = span.animate([
      { transform: "translate(-50%, -50%) translateY(0px) rotate(0deg)", opacity: 1 },
      { transform: `translate(calc(-50% + ${driftX * 0.5}px), -50%) translateY(${dropDist * 0.55}px) rotate(${rot * 0.5}deg)`, opacity: 0.85, offset: 0.6 },
      { transform: `translate(calc(-50% + ${driftX}px), -50%) translateY(${dropDist}px) rotate(${rot}deg)`, opacity: 0 },
    ], { duration: 820, delay, easing: "cubic-bezier(0.32, 0, 0.67, 0)", fill: "forwards" });
    anims.push(a);
  }

  await waitSkippableMs(1050);
  anims.forEach(a => { try { a.cancel(); } catch (e) {} });
  els.forEach(el => el.remove());
}

// 第 16.1 版新增：《boss劇情》第七節第 3 點 — 二階段擊敗勝利時，於黑幕中央浮現鮮紅色「文字.沙坦」四個大字，出現裂痕、寸寸崩解化為灰燼消散（支援點擊跳過）
async function playTrueNameCollapseAnim(trueNameStr = PHASE2_BOSS_TRUE_NAME) {
  if (skillExpanded || equipExpanded) {
    skillExpanded = false;
    equipExpanded = false;
    renderStatus();
  }
  const $s = document.getElementById("story");
  const $t = $s ? $s.querySelector(".text") : null;
  if (!$s || !$t) return;

  $s.getAnimations().forEach(a => a.cancel());
  $s.style.backgroundColor = "rgba(0,0,0,0)";
  $s.classList.add("show");
  await storyBg(0, DEFEAT_DARKNESS, 450);

  const chars = Array.from(String(trueNameStr || "文字.沙坦"));
  $t.style.opacity = "1";
  $t.innerHTML = `<div class="true-name-collapse-wrap" id="true-name-collapse-wrap"><div class="true-name-collapse-title">${chars.map(c => `<span class="true-name-char">${escapeHtml(c)}</span>`).join("")}</div></div>`;

  const $wrap = document.getElementById("true-name-collapse-wrap");
  const charEls = Array.from($t.querySelectorAll(".true-name-char"));
  const ashDots = [];

  await new Promise(resolve => {
    let finished = false;
    const timers = [];

    const cleanup = () => {
      if (finished) return;
      finished = true;
      timers.forEach(id => clearTimeout(id));
      window.removeEventListener("pointerdown", onPointerSkip, true);
      window.removeEventListener("keydown", onKeySkip, true);
      ashDots.forEach(d => d.remove());
      $t.style.opacity = "0";
      $t.innerHTML = "";
      resolve();
    };

    const onPointerSkip = (e) => {
      e.preventDefault();
      e.stopPropagation();
      cleanup();
    };
    const onKeySkip = (e) => {
      if (!isSkipKeyEvent(e)) return;
      e.preventDefault();
      e.stopPropagation();
      cleanup();
    };

    window.addEventListener("pointerdown", onPointerSkip, { capture: true });
    window.addEventListener("keydown", onKeySkip, { capture: true });

    // 階段 1（550ms）：字元出現裂痕並劇烈震顫
    timers.push(setTimeout(() => {
      if (finished) return;
      if ($wrap) $wrap.classList.add("cracking");
    }, 550));

    // 階段 2（1450ms）：寸寸崩解化為灰燼消散
    timers.push(setTimeout(() => {
      if (finished) return;
      charEls.forEach((el, idx) => {
        const rect = el.getBoundingClientRect();
        if ($fxFlightLayer && rect.width > 0) {
          for (let k = 0; k < 7; k++) {
            const ash = document.createElement("div");
            ash.className = "fx-flying-dot";
            ash.style.setProperty("--dot-color", k % 2 === 0 ? "#ff1744" : "#9ca3af");
            ash.style.setProperty("--dot-size", (4 + (k % 3) * 2) + "px");
            const sx = rect.left + rect.width * (0.2 + Math.random() * 0.6);
            const sy = rect.top + rect.height * (0.2 + Math.random() * 0.6);
            const dx = (Math.random() - 0.5) * 80;
            const dy = -25 - Math.random() * 65;
            ash.style.left = sx + "px";
            ash.style.top = sy + "px";
            $fxFlightLayer.appendChild(ash);
            ashDots.push(ash);
            ash.animate([
              { transform: "translate(-50%, -50%) scale(1)", opacity: 0.95 },
              { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.15)`, opacity: 0 },
            ], { duration: 1050 + idx * 80, easing: "ease-out", fill: "forwards" });
          }
        }
        el.animate([
          { opacity: 1, transform: "scale(1) translateY(0px)", filter: "blur(0px)" },
          { opacity: 0, transform: `scale(0.35) translateY(22px) rotate(${(idx % 2 === 0 ? 1 : -1) * 18}deg)`, filter: "blur(4px)" },
        ], { duration: 920, delay: idx * 90, easing: "ease-in", fill: "forwards" });
      });
    }, 1450));

    timers.push(setTimeout(() => {
      cleanup();
    }, 2850));
  });
}

async function playStartText() {
  const $s = document.getElementById("story");
  $s.classList.add("show");
  $s.getAnimations().forEach(a => a.cancel());
  $s.style.backgroundColor = "rgba(0,0,0,1)";
  const prologueLines = (typeof START_PROLOGUE_TEXTS !== "undefined" && Array.isArray(START_PROLOGUE_TEXTS) && START_PROLOGUE_TEXTS.length > 0)
    ? START_PROLOGUE_TEXTS
    : [START_TEXT];
  for (const line of prologueLines) {
    await storyTextAnim(line);
  }
  await storyBg(1, 0, 500);
  $s.classList.remove("show");
  $s.getAnimations().forEach(a => a.cancel());
}

async function playDefeatText(customLines) {
  if (window.AnimStage) window.AnimStage.playHeroDefeat();
  if (skillExpanded || equipExpanded) {
    skillExpanded = false;
    equipExpanded = false;
    renderStatus();
  }
  const $s = document.getElementById("story");
  await sleep(DEFEAT_WAIT_MS);
  $s.getAnimations().forEach(a => a.cancel());
  $s.style.backgroundColor = "rgba(0,0,0,0)";
  $s.classList.add("show");
  await storyBg(0, DEFEAT_DARKNESS, DEFEAT_DARKEN_MS);
  const lines = Array.isArray(customLines) && customLines.length > 0 ? customLines : [DEFEAT_TEXT];
  for (const line of lines) {
    await storyTextAnim(line);
  }
  showScreen($title, () => {
    $s.classList.remove("show");
    $s.getAnimations().forEach(a => a.cancel());
  });
}

async function swordAnim() {
  const $sword = document.getElementById("sword");
  if ($sword) {
    replayClass($sword, "show");
    await sleep(SWORD_MS);
    $sword.classList.remove("show");
  }
}

// 第八版／第十二版升級：在敵人面板上劈砍動畫（支援普通白刀光與各技能專屬刀光變體，不震動螢幕）
const ALL_SLASH_CLASSES = [
  "slash-hit",
  "slash-x-red",
  "slash-enh-red",
  "slash-enh-yellow",
  "slash-enh-green",
  "slash-enh-green-red",
  "slash-enh-green-yellow",
  "slash-overload-25x",
];

// 建議 ③（移除十字星，僅保留飛散粒子）：於強化普攻終點（右下角）或直接攻擊技能交叉中心爆開同屬性飛散粒子
function spawnSlashImpactSparks(cls) {
  const $ep = document.getElementById("enemy-panel");
  if (!$ep || !cls || cls === "slash-hit") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  let isCross = (cls === "slash-x-red");
  let colors = ["#ff4d4d"];
  if (cls === "slash-enh-yellow") {
    colors = ["#ffd23f"];
  } else if (cls === "slash-enh-green") {
    colors = ["#38d399"];
  } else if (cls === "slash-enh-green-red") {
    colors = ["#38d399", "#ff4d4d"];
  } else if (cls === "slash-enh-green-yellow") {
    colors = ["#38d399", "#ffd23f"];
  }

  const wrap = document.createElement("div");
  wrap.className = "slash-impact-sparks-wrap";
  const vectors = isCross
    ? [
        [-42, -28], [42, -28], [-44, 28], [44, 28],
        [0, -36], [0, 36], [-56, 0], [56, 0], [-26, -34], [26, 34],
      ]
    : [
        [-38, -26], [-18, -36], [-48, -8], [-28, 16],
        [14, -24], [-10, 24], [-34, -14], [18, 14],
      ];
  const sx = isCross ? "50%" : "90%";
  const sy = isCross ? "50%" : "82%";

  const centerBurstHtml = isCross
    ? `<div class="slash-x-center-burst"></div><div class="slash-x-center-ring"></div>`
    : "";
  wrap.innerHTML = centerBurstHtml + vectors.map(([dx, dy], idx) => {
    const c = colors[idx % colors.length];
    return `<div class="slash-impact-spark" style="--sx:${sx};--sy:${sy};--dx:${dx}px;--dy:${dy}px;--spark-color:${c};"></div>`;
  }).join("");
  $ep.appendChild(wrap);
  setTimeout(() => { wrap.remove(); }, 460);
}

async function enemyPanelSlashAnim(variantClass = "slash-hit", extraClasses = []) {
  const $ep = document.getElementById("enemy-panel");
  if (!$ep) return;
  const w = $ep.clientWidth || 600;
  const h = $ep.clientHeight || 96;
  const diagAngle = (Math.atan2(h, w) * 180 / Math.PI).toFixed(2);
  const diagLen = Math.ceil(Math.hypot(w, h) * 1.06);
  $ep.style.setProperty("--ep-diag-angle", `${diagAngle}deg`);
  $ep.style.setProperty("--ep-diag-len", `${diagLen}px`);

  $ep.classList.remove(...ALL_SLASH_CLASSES);
  void $ep.offsetWidth;
  const cls = variantClass || "slash-hit";
  $ep.classList.add(cls, ...extraClasses);
  if (cls !== "slash-hit") {
    const sparkDelay = (cls === "slash-x-red") ? 95 : 105;
    setTimeout(() => { spawnSlashImpactSparks(cls); }, sparkDelay);
  }
  const dur = (cls === "slash-hit") ? 300 : ((cls === "slash-x-red") ? 480 : 440);
  await sleep(dur);
  $ep.classList.remove(...ALL_SLASH_CLASSES);
}

// 第十版（v10）升級：敵人面板受擊反饋（護盾破碎 ➔ shatter-ice-shield；護盾完全擋下 ➔ glow-ice-shield；扣HP ➔ glow-red；0傷防禦 ➔ glow-gold）
async function enemyHitAnim(lostHp, shieldState = "none") {
  const $ep = document.getElementById("enemy-panel");
  if (!$ep) return;
  const $eShTrack = document.getElementById("enemy-sh-track");
  $ep.classList.remove("glow-gold", "glow-red", "glow-ice-shield", "shatter-ice-shield");
  if ($eShTrack) $eShTrack.classList.remove("shield-track-glow", "shield-track-shatter");
  void $ep.offsetWidth;

  let waitMs = HIT_MS;
  if (shieldState === "shatter") {
    replayClass($ep, "shatter-ice-shield");
    if ($eShTrack) replayClass($eShTrack, "shield-track-shatter");
    waitMs = 760;
  } else if (shieldState === "block") {
    replayClass($ep, "glow-ice-shield");
    if ($eShTrack) replayClass($eShTrack, "shield-track-glow");
    waitMs = 650;
  } else if (lostHp) {
    replayClass($ep, "glow-red");
  } else {
    replayClass($ep, "glow-gold");
  }
  await sleep(waitMs);
  $ep.classList.remove("glow-gold", "glow-red", "glow-ice-shield", "shatter-ice-shield");
  if ($eShTrack) $eShTrack.classList.remove("shield-track-glow", "shield-track-shatter");
}

// 第十版／第十二版升級：勇者受擊反饋（支援原本藍色護盾與技能黃色護盾之光效與碎裂碎片區分）
async function heroHitAnim(lostHp, shieldState = "none") {
  const $g = document.getElementById("game");
  const $box = $dialogueStage || $log;
  const $hShTrack = document.getElementById("hero-sh-track");
  ensureDialogueShieldFxLayer();

  $box.classList.remove(
    "glow-gold", "glow-red",
    "glow-ice-shield", "shatter-ice-shield",
    "glow-yellow-shield", "shatter-yellow-shield"
  );
  $g.classList.remove("shake");
  if ($hShTrack) {
    $hShTrack.classList.remove(
      "shield-track-glow", "shield-track-shatter",
      "shield-track-glow-yellow", "shield-track-shatter-yellow"
    );
  }
  void $box.offsetWidth;

  let waitMs = HIT_MS;
  if (shieldState === "shatter-yellow") {
    replayClass($box, "shatter-yellow-shield");
    if ($hShTrack) replayClass($hShTrack, "shield-track-shatter-yellow");
    waitMs = 1520;
  } else if (shieldState === "block-yellow") {
    replayClass($box, "glow-yellow-shield");
    if ($hShTrack) replayClass($hShTrack, "shield-track-glow-yellow");
    waitMs = 1300;
  } else if (shieldState === "shatter") {
    replayClass($box, "shatter-ice-shield");
    replayClass($g, "shake");
    if ($hShTrack) replayClass($hShTrack, "shield-track-shatter");
    waitMs = 760;
  } else if (shieldState === "block") {
    replayClass($box, "glow-ice-shield");
    if ($hShTrack) replayClass($hShTrack, "shield-track-glow");
    waitMs = 650;
  } else if (lostHp) {
    replayClass($box, "glow-red");
    replayClass($g, "shake");
  } else {
    replayClass($box, "glow-gold");
  }
  await sleep(waitMs);
  $box.classList.remove(
    "glow-gold", "glow-red",
    "glow-ice-shield", "shatter-ice-shield",
    "glow-yellow-shield", "shatter-yellow-shield"
  );
  $g.classList.remove("shake");
  if ($hShTrack) {
    $hShTrack.classList.remove(
      "shield-track-glow", "shield-track-shatter",
      "shield-track-glow-yellow", "shield-track-shatter-yellow"
    );
  }
}

/* =========================================================
   1–5 層幕後事件池與爬塔流程（方案 B：營地回 60% 最大生命，殘頁篝火回 45% 最大生命）
   ========================================================= */

function buildFloorDeck(fl) {
  const rawTypes = [...FIXED_FLOOR_CARDS, randomPick(RANDOM_FIFTH_POOL)];
  const monsters = FLOOR_MONSTERS[fl] || FLOOR_MONSTERS[1];
  return rawTypes.map((type, idx) => {
    if (type === "monster") {
      const m = weightedPick(monsters);
      return {
        id: `fl${fl}_card${idx}_${Math.random()}`,
        type: "monster",
        monster: m,
        label: `遭遇${m.name}，迎戰`,
      };
    } else if (type === "camp") {
      return {
        id: `fl${fl}_card${idx}_${Math.random()}`,
        type: "camp",
        label: "在營地生火休息，回復 60% 最大生命",
      };
    } else if (type === "accessory_relic") {
      return {
        id: `fl${fl}_card${idx}_${Math.random()}`,
        type: "accessory_relic",
        label: "發現前人遺留的飾品箱，探索舊物",
      };
    } else {
      return {
        id: `fl${fl}_card${idx}_${Math.random()}`,
        type: "skill_camp",
        label: "發現前人遺留的戰技殘頁，領悟技能",
      };
    }
  });
}

// 從當前樓層事件池隨機抽取 count 個不重複的事件
function drawFromDeck(deck, count) {
  const indices = deck.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices.slice(0, Math.min(count, deck.length)).map(i => deck[i]);
}

function newGame(selectedMode) {
  runSessionId++;
  if (selectedMode === "dice" || selectedMode === "poker") {
    gameMode = selectedMode;
  }
  lastDrawnCard = null;
  equipExpanded = false;
  skillExpanded = false;
  isBattleDrawerActive = false;
  historyLogs = [];
  if ($battleDrawer) $battleDrawer.classList.remove("open");
  if ($battleLog) $battleLog.innerHTML = "";
  closeHistoryModal();
  closeTesterModal();
  closeSkillChoiceModal();
  closeAccessoryChoiceModal();
  if (typeof closeSaveModal === "function") closeSaveModal();
  if (typeof closeExitModal === "function") closeExitModal();
  latestSafeSnapshot = null;
  isAtSafeCheckpoint = false;
  lastHeroHp = HERO_BASE.hp;
  lastEnemyHp = null;
  lastHeroShield = HERO_BASE.shield;
  lastEnemyShield = null;
  lastRenderedEnemyRef = null;
  ensureDialogueShieldFxLayer();

  hero = {
    hp: HERO_BASE.hp,
    baseMaxHp: HERO_BASE.hp,
    maxHp: HERO_BASE.hp,
    shield: 0,
    skillShield: 0,
    maxBattleShield: 0,
    equip: { physWeapon: null, magWeapon: null, armor: null, shield: null, accessory: null, heroSword: null },
    skills: [],
    skillCooldowns: {},
    justReadySkills: {},
    battleStatBonus: 0,
    chargeBuffs: [],
    pendingDesperateBreak: false,
    turnBuff: {},
    usedSkillThisTurn: null,
    trueNameStunActive: false,
    wordSealCleared: false,
  };
  floor = 1;
  round = 1;
  turn = 1;
  floorSkillPageCount = 0;
  lastCampErosionLine = "";
  lastPortalErosionLine = "";
  enemy = null;
  gameOver = false;
  floorDeck = buildFloorDeck(floor);

  $log.innerHTML = "";
  const modeTitle = gameMode === "poker"
    ? "【撲克模式】"
    : "【骰子模式】";
  log(`【勇者與魔王】${modeTitle}`, "big");
  if (typeof START_PROLOGUE_TEXTS !== "undefined" && Array.isArray(START_PROLOGUE_TEXTS) && START_PROLOGUE_TEXTS.length > 1) {
    for (let i = 0; i < START_PROLOGUE_TEXTS.length - 1; i++) {
      log(START_PROLOGUE_TEXTS[i], i === START_PROLOGUE_TEXTS.length - 2 ? "text-curse" : "");
    }
  } else {
    log("你踏入被文字魔王侵蝕的領域。每層共有 6 個回合，擊敗怪物穿戴文字裝備，邁向最深處的文字聖殿。");
  }
  const fInfo = getFloorInfo(floor);
  if (window.AnimStage && typeof window.AnimStage.resetStage === "function") {
    window.AnimStage.resetStage(floor, fInfo.name, 0);
  }
  log(`── 進入第 ${floor} 層【${fInfo.name}】：${fInfo.desc}`, "big");
  presentRound();
}

// 第十六版（v16）：由第 5 層第 6 回合踏入第 6 層【文字聖殿】（純劇情跨層，維持 68 Max HP 平衡）
async function enterBossSanctuary() {
  const mySession = runSessionId;
  isAtSafeCheckpoint = false;
  setChoices([]);
  floor = 6;
  round = 1;
  $log.innerHTML = "";
  renderStatus();
  const enterLines = (typeof SANCTUARY_ENTER_TEXTS !== "undefined" && SANCTUARY_ENTER_TEXTS.length > 0)
    ? SANCTUARY_ENTER_TEXTS
    : [
        "踏入第六層【文字聖殿】，空氣突然變得無比沉重……",
        "純白與漆黑的原典文字拱衛著最深處的王座，王座上的鎖鏈寸寸斷裂，文字魔王緩緩抬起頭。",
      ];
  for (const line of enterLines) {
    log(line, "big");
  }
  await playStorySequence(enterLines);
  if (mySession !== runSessionId) return;
  await bossAppearAnim();
  if (mySession !== runSessionId) return;
  isAtSafeCheckpoint = true;
  latestSafeSnapshot = captureSafeSnapshot("sanctuary_boss1", []);
  writeAutoSave(latestSafeSnapshot);
  setChoices([
    {
      label: typeof BOSS_ENGAGE_BTN_TEXT !== "undefined" ? BOSS_ENGAGE_BTN_TEXT : "【魔王】迎戰！",
      action: () => {
        isAtSafeCheckpoint = false;
        turn++;
        startBattle(BOSS);
      },
    },
  ]);
}

// 顯示當前樓層與回合的選項（完全不提及牌庫／抽取庫；支援讀檔還原相同分岔選項 forcedDrawnIds）
function presentRound(forcedDrawnIds = null, isRestore = false) {
  enemy = null;
  renderStatus();

  // 先決定本回合抽出之選項並擷取安全回合節點快照（於印出本回合 log 之前擷取，避免讀檔時歷史紀錄重複）
  let drawn = [];
  let currentDrawnIds = [];
  if (round < ROUNDS_PER_FLOOR) {
    if (Array.isArray(forcedDrawnIds) && forcedDrawnIds.length > 0) {
      const seenIds = new Set();
      forcedDrawnIds.forEach(cid => {
        if (typeof cid !== "string" || seenIds.has(cid)) return;
        const found = floorDeck.find(c => c.id === cid);
        if (found) {
          seenIds.add(cid);
          drawn.push(found);
        }
      });
    }
    if (drawn.length === 0) {
      drawn = drawFromDeck(floorDeck, 2);
    }
    currentDrawnIds = drawn.map(c => c.id);
  }

  isAtSafeCheckpoint = true;
  latestSafeSnapshot = captureSafeSnapshot("round", currentDrawnIds);
  if (!isRestore) {
    writeAutoSave(latestSafeSnapshot);
  }

  sep();
  const fInfo = getFloorInfo(floor);
  log(`第 ${floor} 層【${fInfo.name}】— 第 ${round} / ${ROUNDS_PER_FLOOR} 回合（總第 ${turn} 回合）。`);

  // 第 6 回合：第 1–4 層為【傳送門 + 寶箱】；第 5 層第 6 回合為踏入第 6 層【文字聖殿】
  if (round === ROUNDS_PER_FLOOR) {
    if (floor < MAX_FLOOR) {
      log("前方浮現通往下一層的文字傳送門，門前擺放著一個散發微光的跨層寶箱。", "big");
      setChoices([
        {
          label: `【傳送門 + 寶箱】開啟第 ${floor} 層跨層寶箱並前往第 ${floor + 1} 層`,
          action: () => {
            isAtSafeCheckpoint = false;
            turn++;
            triggerPortalChestFlow();
          },
        },
      ]);
    } else {
      log("迴廊盡頭矗立著通往第六層【文字聖殿】的巨門，門後散發著令人窒息的原典威壓。", "big");
      setChoices([
        {
          label: typeof SANCTUARY_BTN_TEXT !== "undefined" ? SANCTUARY_BTN_TEXT : "【文字聖殿】踏入文字聖殿",
          action: () => {
            isAtSafeCheckpoint = false;
            turn++;
            enterBossSanctuary();
          },
        },
      ]);
    }
    return;
  }

  // 第 1–5 回合：二選一遭遇（第 5 回合為本層最後一段路途）
  if (drawn.length > 1) {
    log("前方出現了兩條分岔的道路，請選擇你的下一步行動：");
  } else {
    log("前方只剩下本層的最後一段路途：");
  }

  setChoices(
    drawn.map(card => ({
      label: card.label,
      action: () => selectCard(card),
    }))
  );
}

// 玩家選擇一個行動後執行
function selectCard(card) {
  isAtSafeCheckpoint = false;
  const idx = floorDeck.findIndex(c => c.id === card.id);
  if (idx !== -1) floorDeck.splice(idx, 1);
  turn++;

  if (card.type === "monster") {
    startBattle(card.monster);
  } else if (card.type === "camp") {
    camp();
  } else if (card.type === "accessory_relic") {
    triggerAccessoryCardEvent(advanceAfterEvent);
  } else {
    triggerSkillCardEvent();
  }
}

// 完成當前事件後推進到下一回合
function advanceAfterEvent() {
  round++;
  presentRound();
}

/* ===== 營地回復（方案 B：營地回復 60% 最大生命 ＋ 第 16.1 版設定 A 肉身文字化侵蝕黑幕過場［選項 3B］） ===== */
async function camp() {
  setChoices([]);
  const isHalfHeal = hasAccessory("cracked_coin");
  const healTarget = Math.max(1, Math.floor(hero.maxHp * CAMP_HEAL_RATIO * (isHalfHeal ? 0.5 : 1)));
  const beforeHp = hero.hp;
  hero.hp = Math.min(hero.maxHp, hero.hp + healTarget);
  const healed = hero.hp - beforeHp;
  const coinNote = isHalfHeal ? "（【裂紋雙面硬幣】代價：回血量減半）" : "";
  log(`你在營地生火休息（回復 ${isHalfHeal ? "30%" : "60%"} 最大生命）${coinNote}。生命回復 ${healed} 點，現在是 ${hero.hp} / ${hero.maxHp}。`);
  triggerHeroHealVisual(healed);

  const erosionLine = getErosionStoryLine("camp");
  if (erosionLine) {
    const cnt = countTextEquipPieces(hero ? hero.equip : null);
    log(erosionLine, cnt > 0 ? "text-curse" : "hit");
    await playStorySequence([erosionLine]);
  }
  setChoices([{ label: "繼續前進", action: advanceAfterEvent }]);
}

/* ===== 第十一版／第 16.1 版升級：樓層技能牌「戰技殘頁」前代勇者字跡過場 ＋ 黑幕中央 3 長方框選技介面（設定 C・選項 5A） ===== */
function ensureSkillChoiceModal() {
  let $m = document.getElementById("skill-choice-modal");
  if (!$m) {
    $m = document.createElement("div");
    $m.id = "skill-choice-modal";
    $m.className = "hidden";
    $m.setAttribute("role", "dialog");
    $m.setAttribute("aria-modal", "true");
    document.body.appendChild($m);
  }
  return $m;
}

function closeSkillChoiceModal() {
  const $m = document.getElementById("skill-choice-modal");
  if ($m) {
    $m.classList.add("hidden");
    $m.innerHTML = "";
  }
}
/* ===== gemini_v1 新增：前代勇者遺物（飾品）三選一事件與小機率額外拾取視窗 ===== */
function ensureAccessoryChoiceModal() {
  let $m = document.getElementById("accessory-choice-modal");
  if (!$m) {
    $m = document.createElement("div");
    $m.id = "accessory-choice-modal";
    $m.className = "hidden";
    $m.setAttribute("role", "dialog");
    $m.setAttribute("aria-modal", "true");
    document.body.appendChild($m);
  }
  return $m;
}

function closeAccessoryChoiceModal() {
  const $m = document.getElementById("accessory-choice-modal");
  if ($m) {
    $m.classList.add("hidden");
    $m.innerHTML = "";
  }
}

function buildAccessoryCardHtml(acc, idx) {
  const isPoker = acc.mode === "poker";
  const rectCls = isPoker ? "acc-choice-rect acc-suit-poker" : "acc-choice-rect";
  const badgeCls = isPoker ? "acc-badge poker-suit" : "acc-badge";
  const badgeHtml = acc.suitBadge
    ? `<span class="${badgeCls}">${escapeHtml(acc.suitBadge)}</span>`
    : "";
  return `
    <button type="button" class="${rectCls}" data-acc-idx="${idx}">
      <div class="rect-top">
        <span class="rect-name">【${escapeHtml(acc.name)}】</span>
        ${badgeHtml}
      </div>
      <div class="acc-buff-line">✦ 增益：${escapeHtml(acc.buffText)}</div>
      <div class="acc-cost-line">✕ 代價：${escapeHtml(acc.costText)}</div>
      <div class="acc-flavor-line">${escapeHtml(acc.flavor || "")}</div>
    </button>`;
}

async function triggerAccessoryCardEvent(onDone) {
  setChoices([]);
  const pool = getAvailableAccessoryPool();
  const drawCnt = (typeof ACCESSORY_DRAW_COUNT !== "undefined") ? ACCESSORY_DRAW_COUNT : 3;
  const candidates = drawFromDeck(pool, drawCnt);

  if (candidates.length === 0) {
    log("你打開了前人留下的木匣，裡面已經空無一物。", "dim");
    setChoices([{ label: "繼續前進", action: onDone }]);
    return;
  }

  const loreLine = (typeof ACCESSORY_EVENT_LORE_LINES !== "undefined" && ACCESSORY_EVENT_LORE_LINES.length > 0)
    ? randomPick(ACCESSORY_EVENT_LORE_LINES)
    : "你發現了一只未受文字侵蝕的舊木匣，沒有半點冰冷文字的氣息……";
  log(loreLine, "hit");
  await playStorySequence([loreLine]);

  log("飾品箱中靜靜擺放著三件未受文字化的實物飾品（不會加深肉身侵蝕）：", "big");
  candidates.forEach((acc, idx) => {
    const suitTag = acc.suitBadge ? `（${acc.suitBadge}）` : "";
    log(`${idx + 1}. 【${acc.name}】${suitTag}— 增益：${acc.buffText}｜代價：${acc.costText}`);
  });
  const curAcc = getHeroAccessory();
  const curInfo = curAcc
    ? `目前配戴飾品：【${curAcc.name}】（${curAcc.desc}）`
    : "目前配戴飾品：無";
  log(curInfo, "dim");
  renderStatus();

  const $modal = ensureAccessoryChoiceModal();
  const cardsHtml = candidates.map((acc, idx) => buildAccessoryCardHtml(acc, idx)).join("");
  $modal.innerHTML = `
    <div class="skill-choice-container">
      <div class="skill-choice-header">【塵封的飾品箱】請選擇 1 件飾品（或放棄）</div>
      <div class="skill-choice-sub">${escapeHtml(curInfo)}</div>
      <div class="skill-choice-cards">${cardsHtml}</div>
      <button type="button" class="skill-choice-skip-btn" id="btn-acc-skip">放棄（不裝備飾品）</button>
    </div>`;
  $modal.classList.remove("hidden");

  $modal.querySelectorAll(".acc-choice-rect").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.getAttribute("data-acc-idx"), 10);
      const picked = candidates[idx];
      if (!picked) return;
      closeAccessoryChoiceModal();
      const prev = getHeroAccessory();
      equipHeroAccessory(picked);
      if (prev) {
        log(`你卸下了【${prev.name}】，配戴了飾品【${picked.name}】！`, "big");
      } else {
        log(`你配戴了飾品【${picked.name}】！`, "big");
      }
      log(`✦ 增益：${picked.buffText}`, "hit");
      log(`✕ 代價：${picked.costText}`, "text-curse");
      renderStatus();
      setChoices([{ label: "繼續前進", action: onDone }]);
    });
  });

  const $skipBtn = document.getElementById("btn-acc-skip");
  if ($skipBtn) {
    $skipBtn.addEventListener("click", () => {
      closeAccessoryChoiceModal();
      log("你謹慎地闔上了木匣，沒有配戴任何飾品。", "dim");
      renderStatus();
      setChoices([{ label: "繼續前進", action: onDone }]);
    });
  }
}

function offerSingleAccessory(relic, sourceLabel, onDone) {
  if (!relic) {
    onDone();
    return;
  }
  setChoices([]);
  const curAcc = getHeroAccessory();
  const curInfo = curAcc
    ? `目前配戴飾品：【${curAcc.name}】（${curAcc.desc}）`
    : "目前配戴飾品：無";
  const suitTag = relic.suitBadge ? `（${relic.suitBadge}）` : "";
  log(`【意外收穫】${sourceLabel}竟藏著一件未受文字化的實物飾品：【${relic.name}】${suitTag}！`, "big");
  log(`✦ 增益：${relic.buffText}｜✕ 代價：${relic.costText}`);
  log(curInfo, "dim");
  renderStatus();

  const $modal = ensureAccessoryChoiceModal();
  const cardHtml = buildAccessoryCardHtml(relic, 0);
  $modal.innerHTML = `
    <div class="skill-choice-container">
      <div class="skill-choice-header">【意外發現飾品】${escapeHtml(sourceLabel)}</div>
      <div class="skill-choice-sub">${escapeHtml(curInfo)}</div>
      <div class="skill-choice-cards">${cardHtml}</div>
      <button type="button" class="skill-choice-skip-btn" id="btn-acc-single-skip">放棄（保留現有飾品）</button>
    </div>`;
  $modal.classList.remove("hidden");

  const $cardBtn = $modal.querySelector(".acc-choice-rect");
  if ($cardBtn) {
    $cardBtn.addEventListener("click", () => {
      closeAccessoryChoiceModal();
      const prev = getHeroAccessory();
      equipHeroAccessory(relic);
      if (prev) {
        log(`你卸下了【${prev.name}】，配戴了飾品【${relic.name}】！`, "big");
      } else {
        log(`你配戴了飾品【${relic.name}】！`, "big");
      }
      renderStatus();
      onDone();
    });
  }
  const $skipBtn = document.getElementById("btn-acc-single-skip");
  if ($skipBtn) {
    $skipBtn.addEventListener("click", () => {
      closeAccessoryChoiceModal();
      log(`你放棄了飾品【${relic.name}】。`, "dim");
      renderStatus();
      onDone();
    });
  }
}


async function triggerSkillCardEvent() {
  setChoices([]);
  const ownedIds = new Set((hero.skills || []).map(s => s.id));
  const unownedPool = SKILLS.filter(s => !ownedIds.has(s.id));
  const candidates = drawFromDeck(unownedPool, SKILL_DRAW_COUNT);

  // 1. 依當前樓層與本層第幾次抽到殘頁播放前代勇者字跡眉批（選項 2A：同層第 1 次與第 2 次顯示不同字跡，可點擊跳過）
  const rawFloorLore = (typeof SKILL_PAGE_LORE_BY_FLOOR !== "undefined" && SKILL_PAGE_LORE_BY_FLOOR[floor])
    ? SKILL_PAGE_LORE_BY_FLOOR[floor]
    : "";
  let loreLine = "";
  if (Array.isArray(rawFloorLore)) {
    loreLine = rawFloorLore[Math.min(floorSkillPageCount, rawFloorLore.length - 1)] || "";
  } else {
    loreLine = rawFloorLore || "";
  }
  floorSkillPageCount++;
  if (loreLine) {
    log(loreLine, "text-curse");
    await playStorySequence([loreLine]);
  }

  log("你在斷壁殘垣間發現了前人遺留的「戰技殘頁」，上面浮現出三道截然不同的戰技刻印：", "big");
  candidates.forEach((sk, idx) => {
    log(`${idx + 1}. 【${sk.name}】（${sk.categoryLabel}）— ${sk.desc}`);
  });
  if (hero.skills.length > 0) {
    const curNames = hero.skills.map(s => `【${s.name}】`).join("、");
    log(`目前裝備技能（${hero.skills.length} / ${MAX_EQUIPPED_SKILLS}）：${curNames}`, "dim");
  } else {
    log(`目前裝備技能（0 / ${MAX_EQUIPPED_SKILLS}）：尚未裝備任何技能。`, "dim");
  }
  renderStatus();

  // 2. 背景變暗，畫面中心顯示 3 個長方框（內含三個技能詳細描述，點擊長方框直接選擇），下方附「不選擇技能」按鈕
  const renderCandidateChoices = () => {
    setChoices([]);
    const $modal = ensureSkillChoiceModal();
    const curInfo = (hero.skills && hero.skills.length > 0)
      ? `目前裝備技能（${hero.skills.length} / ${MAX_EQUIPPED_SKILLS}）：${hero.skills.map(s => `【${s.name}】`).join("、")}`
      : `目前裝備技能（0 / ${MAX_EQUIPPED_SKILLS}）：尚未裝備任何技能`;

    const cardsHtml = candidates.map((sk, idx) => {
      const actionTag = sk.skipAttack ? "跳過普通攻擊" : "不跳過普通攻擊";
      return `
        <button type="button" class="skill-choice-rect cat-${sk.category}" data-cand-idx="${idx}">
          <div class="rect-top">
            <span class="rect-name">【${escapeHtml(sk.name)}】</span>
            <span class="skill-cat-badge cat-${sk.category}">${escapeHtml(sk.categoryLabel)}｜冷卻 ${sk.cd} 回合｜${actionTag}</span>
          </div>
          <div class="rect-desc">${escapeHtml(sk.desc)}</div>
        </button>`;
    }).join("");

    $modal.innerHTML = `
      <div class="skill-choice-container">
        <div class="skill-choice-header">【戰技殘頁】請點擊選擇要領悟的技能</div>
        <div class="skill-choice-sub">${escapeHtml(curInfo)}</div>
        <div class="skill-choice-cards">${cardsHtml}</div>
        <button type="button" class="skill-choice-skip-btn" id="btn-skip-skill-choice">不選擇技能</button>
      </div>`;
    $modal.classList.remove("hidden");

    $modal.querySelectorAll(".skill-choice-rect").forEach(btn => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.candIdx, 10);
        const picked = candidates[idx];
        if (!picked) return;
        playSkillButtonEnergyRipple(btn, getSkillColorByCategory(picked.category));
        closeSkillChoiceModal();
        onPickSkillCandidate(picked, renderCandidateChoices);
      };
    });

    const $skipBtn = document.getElementById("btn-skip-skill-choice");
    if ($skipBtn) {
      $skipBtn.onclick = () => {
        closeSkillChoiceModal();
        log("你合上戰技殘頁，未領悟新技能，繼續踏上旅途。");
        advanceAfterEvent();
      };
    }
  };

  renderCandidateChoices();
}

async function onPickSkillCandidate(newSkill, backToCandidatesFn) {
  if (hero.skills.length < MAX_EQUIPPED_SKILLS) {
    setChoices([]);
    hero.skills.push({ ...newSkill });
    hero.skillCooldowns[newSkill.id] = 0;
    log(`你成功領悟並裝備了${newSkill.categoryLabel}技能：【${newSkill.name}】！`, "hit");
    renderStatus();
    await playSkillAcquireAnim(newSkill);
    setChoices([{ label: "繼續前進", action: advanceAfterEvent }]);
    return;
  }

  // 已滿 2 個技能槽位：詢問玩家要捨棄哪一個舊技能（被捨棄的舊技能自動回池）
  log(`你目前已裝備 ${MAX_EQUIPPED_SKILLS} 個技能，請選擇要捨棄哪一個舊技能以替換為【${newSkill.name}】：`, "big");
  const replaceChoices = hero.skills.map((oldSk, slotIdx) => ({
    label: `捨棄【${oldSk.name}】，替換為【${newSkill.name}】`,
    btnClass: getSkillCategoryBtnClass(newSkill.category),
    rippleColor: getSkillColorByCategory(newSkill.category),
    action: async () => {
      setChoices([]);
      const removed = hero.skills[slotIdx];
      delete hero.skillCooldowns[removed.id];
      hero.skills[slotIdx] = { ...newSkill };
      hero.skillCooldowns[newSkill.id] = 0;
      log(`你捨棄了【${removed.name}】（已歸還至技能池），並裝備了新技能【${newSkill.name}】！`, "hit");
      renderStatus();
      await playSkillAcquireAnim(newSkill);
      setChoices([{ label: "繼續前進", action: advanceAfterEvent }]);
    },
  }));
  replaceChoices.push({
    label: "返回重新選擇",
    action: () => {
      log("你取消了替換，重新檢視三道戰技殘頁：", "dim");
      backToCandidatesFn();
    },
  });
  setChoices(replaceChoices);
}

/* ===== 第 6 回合：跨層寶箱與傳送門完整動畫鏈（第九版升級，延長開箱 2.8 秒與傳送門 3.0 秒） ===== */
async function triggerPortalChestFlow() {
  isAtSafeCheckpoint = false;
  setChoices([]); // 禁用點擊防跳過

  // 1. 播放開寶箱全螢幕文字動畫（延長至 2.8 秒，變暗＋黃字淡出）
  await playFadeOutTextScreen("古老的寶箱緩緩開啟...", "#ffd23f", false, 2800);

  // 2. 開出秘寶並顯示於 log 中
  const pool = FLOOR_CHEST_ITEMS[floor] || FLOOR_CHEST_ITEMS[1];
  const item = randomPick(pool);
  log(`你打開了第 ${floor} 層的跨層寶箱，從 4 件秘寶中抽出了${SLOT_NAME[item.slot]}：${itemText(item)}！`, "big");

  // 3. 詢問玩家是否替換裝備
  const old = hero.equip[item.slot];
  log(`目前的${SLOT_NAME[item.slot]}：${itemText(old)}。`, "dim");
  renderStatus();

  setChoices([
    {
      label: old ? `替換 ${item.name}（替換掉 ${old.name}）` : `裝備 ${item.name}`,
      action: async () => {
        setChoices([]);
        hero.equip[item.slot] = item;
        log(`你裝備了 ${itemText(item)}。`);
        if (item.textDesc) {
          log(`「${item.textDesc}」`, "text-curse");
        } else {
          log(`「${SLOT_NAME[item.slot]}部位變爲文字了.....但是獲得了更強的力量。」`, "text-curse");
        }
        renderStatus();

        // 4. 若替換，播放裝備紫色「x」字縮小淡出動畫（2.5 秒無二次閃退）
        const match = (item.textDesc && !item.isHeroSword && !item.isTesterItem)
          ? item.textDesc.match(/「(.)」/)
          : null;
        if (match) {
          await playEquipTextAnim(match[1]);
        }

        const proceedToPortal = async () => {
          // 5. 播放傳送門全螢幕文字動畫（延長至 3.0 秒，變暗＋黃字淡出＋白色掃描線雙重閃爍，支援點擊跳過）
          await playFadeOutTextScreen("踏入扭曲的原典傳送門...", "#ffd23f", true, 3000);
          await enterNextFloorPortal();
        };
        const chestChance = (typeof CHEST_ACCESSORY_BONUS_CHANCE !== "undefined") ? CHEST_ACCESSORY_BONUS_CHANCE : 0.15;
        const bonusPool = getAvailableAccessoryPool();
        if (bonusPool.length > 0 && Math.random() < chestChance) {
          offerSingleAccessory(randomPick(bonusPool), `第 ${floor} 層跨層寶箱夾層`, proceedToPortal);
        } else {
          await proceedToPortal();
        }
      }
    },
    {
      label: "不要，保留現有裝備",
      action: async () => {
        setChoices([]);
        log(`你放棄了 ${item.name}。`);
        const proceedToPortal = async () => {
          // 放棄更換時直接播放傳送門動畫（3.0 秒，支援點擊跳過）
          await playFadeOutTextScreen("踏入扭曲的原典傳送門...", "#ffd23f", true, 3000);
          await enterNextFloorPortal();
        };
        const chestChance = (typeof CHEST_ACCESSORY_BONUS_CHANCE !== "undefined") ? CHEST_ACCESSORY_BONUS_CHANCE : 0.15;
        const bonusPool = getAvailableAccessoryPool();
        if (bonusPool.length > 0 && Math.random() < chestChance) {
          offerSingleAccessory(randomPick(bonusPool), `第 ${floor} 層跨層寶箱夾層`, proceedToPortal);
        } else {
          await proceedToPortal();
        }
      }
    }
  ]);
}

async function enterNextFloorPortal() {
  if (window.AnimStage) {
    const _nf = (typeof getFloorInfo === 'function') ? getFloorInfo(floor + 1) : { name: '' };
    await window.AnimStage.playPortalWalk(floor + 1, _nf ? _nf.name : '');
  }
  const portalErosionLine = getErosionStoryLine("portal");
  if (portalErosionLine) {
    await playStorySequence([portalErosionLine]);
  }

  floor++;
  round = 1;
  floorSkillPageCount = 0;
  floorDeck = buildFloorDeck(floor);
  hero.baseMaxHp = (typeof hero.baseMaxHp === "number" ? hero.baseMaxHp : hero.maxHp) + FLOOR_HP_BONUS;
  const oldMax = hero.maxHp;
  recalcHeroMaxHp();
  const actualMaxGain = hero.maxHp - oldMax;
  const isHalfHeal = hasAccessory("cracked_coin");
  const portalHealTarget = isHalfHeal ? Math.max(1, Math.floor(FLOOR_HP_BONUS * 0.5)) : FLOOR_HP_BONUS;
  const beforeHp = hero.hp;
  hero.hp = Math.min(hero.maxHp, hero.hp + portalHealTarget);
  const healed = hero.hp - beforeHp;
  const fInfo = getFloorInfo(floor);

  // 每層清空一次一般對話框（歷史紀錄仍完整保留於 historyLogs）
  $log.innerHTML = "";
  if (portalErosionLine) {
    const cnt = countTextEquipPieces(hero ? hero.equip : null);
    log(portalErosionLine, cnt > 0 ? "text-curse" : "hit");
  }
  log(`你踏入傳送門，成功抵達第 ${floor} 層【${fInfo.name}】！`, "big");
  const coinPortalNote = isHalfHeal ? "（【裂紋雙面硬幣】代價：回血量減半）" : "";
  log(`跨層祝福發動：勇者最大生命 +${actualMaxGain}，並回復 ${healed} 點生命${coinPortalNote}（目前生命 ${hero.hp} / ${hero.maxHp}）。`, "hit");
  log(`── 進入第 ${floor} 層【${fInfo.name}】：${fInfo.desc}`, "big");
  presentRound();
  triggerHeroHealVisual(healed);
}

/* ===== 拾取裝備（替換同部位 + 身體文字化演繹） ===== */
function offerItem(item, onDone) {
  const old = hero.equip[item.slot];
  log(`目前的${SLOT_NAME[item.slot]}：${itemText(old)}。`, "dim");
  renderStatus();
  setChoices([
    {
      label: old ? `拾取 ${item.name}（替換掉 ${old.name}）` : `拾取 ${item.name}`,
      action: async () => {
        setChoices([]);
        hero.equip[item.slot] = item;
        log(`你裝備了 ${itemText(item)}。`);
        if (item.textDesc) {
          log(`「${item.textDesc}」`, "text-curse");
        } else {
          log(`「${SLOT_NAME[item.slot]}部位變爲文字了.....但是獲得了更強的力量。」`, "text-curse");
        }
        renderStatus();

        // 第九版新增：抓取引號中的「x」字進行紫色文字縮小消失動畫（延長至 2.5 秒且無二次閃現）
        const match = (item.textDesc && !item.isHeroSword && !item.isTesterItem)
          ? item.textDesc.match(/「(.)」/)
          : null;
        if (match) {
          await playEquipTextAnim(match[1]);
        }
        onDone();
      },
    },
    {
      label: "不要，保留現有裝備",
      action: () => {
        log(`你放棄了 ${item.name}。`);
        onDone();
      },
    },
  ]);
}

/* =========================================================
   戰鬥系統（拉簾戰鬥對話框、無前綴雙行戰報、極簡上下按鈕）
   ========================================================= */

// 更新渾沌怪與一階段魔王每回合動態排斥弱點（一般渾沌怪防禦減半 ×0.5；一階段魔王防禦減免 30% 即 ×0.7）
function refreshChaosWeakness(announce) {
  if (!enemy || enemy.type !== "chaos" || enemy.isPhase2Boss) return;
  enemy.weakness = Math.random() < 0.5 ? "phys" : "mag";
  const mult = enemy.isBoss ? BOSS_WEAKNESS_MULT : 0.5;
  const descWord = enemy.isBoss ? "降低 30%" : "減半";
  if (enemy.weakness === "phys") {
    enemy.curPhysDef = Math.floor(enemy.physDef * mult);
    enemy.curMagDef = enemy.magDef;
    if (announce) {
      log(`【破綻】${enemy.name}體內的文字結構劇烈排斥，本回合「物理防禦」${descWord}（${enemy.physDef} → ${enemy.curPhysDef}）！`, "hit");
    }
  } else {
    enemy.curPhysDef = enemy.physDef;
    enemy.curMagDef = Math.floor(enemy.magDef * mult);
    if (announce) {
      log(`【破綻】${enemy.name}體內的文字結構劇烈排斥，本回合「魔法防禦」${descWord}（${enemy.magDef} → ${enemy.curMagDef}）！`, "hit");
    }
  }
}

/* =========================================================
   第十一版（v11）：戰鬥二階段按鈕流程（階段1：技能選擇［紅/藍/綠分類邊框］➔ 階段2：物理／魔法攻擊）
   ========================================================= */

function canCastSkill(sk) {
  if (!enemy || !hero || hero.hp <= 0) return { ok: false, reason: "" };
  const cdLeft = (hero.skillCooldowns && hero.skillCooldowns[sk.id]) ? hero.skillCooldowns[sk.id] : 0;
  if (cdLeft > 0) {
    return { ok: false, reason: `(冷卻${cdLeft})` };
  }
  if (sk.hpLimitRatio) {
    const limitHp = Math.floor(hero.maxHp * sk.hpLimitRatio);
    if (hero.hp > limitHp) {
      return { ok: false, reason: `(需生命≤${limitHp})` };
    }
  }
  return { ok: true, reason: "" };
}

// 回合開始：結算上一回合【絕境突破】覺醒狀態，並保留所有尚未消耗的蓄力普攻 Buff（hero.chargeBuffs）
async function beginHeroTurn() {
  if (!enemy || !hero || hero.hp <= 0) return;
  hero.turnBuff = {};
  hero.usedSkillThisTurn = null;
  if ($dialogueStage) {
    $dialogueStage.classList.remove("crystal-wall-active", "charge-dmg-reduce-active");
  }
  if ($status) {
    $status.classList.remove("status-dmg-reduce-active", "status-dmg-reduce-hit");
  }

  // 若上一回合施放了【絕境突破】，於本回合開始時覺醒（不影響已存在的 hero.chargeBuffs，且不跳過後續眩暈判定）
  let desperateRefreshedId = null;
  if (hero.pendingDesperateBreak) {
    hero.pendingDesperateBreak = false;
    let refreshedName = "";
    (hero.skills || []).forEach(sk => {
      if (sk.id !== "desperate_break") {
        hero.skillCooldowns[sk.id] = 0;
        hero.justReadySkills[sk.id] = true;
        desperateRefreshedId = sk.id;
        refreshedName = sk.name;
      }
    });

    const $fromTag = document.getElementById("hero-panel-tag") || $status;
    const statIds = ["hero-stat-physAtk", "hero-stat-physDef", "hero-stat-magAtk", "hero-stat-magDef"];
    const flyPromises = statIds.map(id => {
      const $cell = document.getElementById(id);
      return $cell ? playParticlesBetween($fromTag, $cell, "#38d399", 1, 760) : Promise.resolve();
    });
    await Promise.all(flyPromises);

    hero.battleStatBonus = (hero.battleStatBonus || 0) + 5;
    renderStatus();

    statIds.forEach(id => {
      const $cell = document.getElementById(id);
      if ($cell) {
        replayClass($cell, "stat-flash-green");
        spawnFloatingPlus($cell, "+5", false);
      }
    });

    const refreshMsg = refreshedName ? `，且【${refreshedName}】冷卻時間已完全重置` : "";
    log(`【絕境突破・覺醒】潛能徹底爆發！勇者物攻、物防、魔攻、魔防永久 +5（持續至本場戰鬥結束）${refreshMsg}！`, "hit");
  }

  // 若身上帶有已蓄力的普攻強化 Buff（可為 1 個或多個疊加），提示將於下次普通攻擊觸發
  if (Array.isArray(hero.chargeBuffs) && hero.chargeBuffs.length > 0) {
    const names = hero.chargeBuffs.map(cid => {
      if (cid === "full_focus") return "【全神蓄勢：總傷×2.25】";
      if (cid === "condense_qi") return "【凝神聚氣：基礎攻+25%＋極限穿甲】";
      if (cid === "limit_overload") return "【極限過載：基礎攻×2.0＋穿盾50%】";
      if (cid === "bulwark_convert") return `【壁壘轉化：基礎攻+${Math.max(0, hero.shield)}】`;
      return "";
    }).filter(Boolean);
    if (names.length > 0) {
      log(`【蓄力強化就緒】下次普通攻擊將附加：${names.join(" ＋ ")}！`, "hit");
    }
  }

  renderStatus();

  // 第 16.1 版新增：《boss劇情》第七節第 2 點 — 沙坦露出真名後附加勇者 30% 眩暈 Debuff（「勇者感覺天旋地轉，暫時喪失行動力」，搭配眩暈放大縮小搖動效果）
  if (enemy && enemy.isPhase2Boss && hero.trueNameStunActive) {
    const stunChance = (typeof HERO_TRUE_NAME_STUN_CHANCE !== "undefined") ? HERO_TRUE_NAME_STUN_CHANCE : 0.30;
    if (Math.random() < stunChance) {
      setChoices([]);
      const stunLine = (typeof HERO_TRUE_NAME_STUN_TEXT !== "undefined")
        ? HERO_TRUE_NAME_STUN_TEXT
        : "勇者感覺天旋地轉，暫時喪失行動力";
      log(`【精神污染】${stunLine}！`, "text-curse");
      await playStorySequence([stunLine], DEFEAT_DARKNESS, true, { dizzy: true });
      await finishHeroTurnAndEnemyAct(false);
      return;
    }
  }

  showCombatButtons();
  if (desperateRefreshedId && $choices) {
    const $fromTag = document.getElementById("hero-panel-tag") || $status;
    const $refBtn = $choices.querySelector(`button[data-skill-id="${desperateRefreshedId}"]`);
    if ($refBtn) {
      playParticlesBetween($fromTag, $refBtn, "#38d399", 2, 720).then(() => {
        replayClass($refBtn, "skill-cd-ready");
      });
    }
  }
}

// 第一階段：若已裝備技能且本回合尚未施放技能，先顯示【技能一】、【技能二】、【不使用技能】
function showCombatButtons() {
  if (!enemy || !hero || hero.hp <= 0) return;
  if (!hero.skills || hero.skills.length === 0 || hero.usedSkillThisTurn) {
    showAttackButtons();
    return;
  }

  const stage1Choices = hero.skills.map(sk => {
    const check = canCastSkill(sk);
    const btnText = check.ok ? `【${sk.name}】` : `【${sk.name} ${check.reason}】`;
    const isJustReady = !!(hero.justReadySkills && hero.justReadySkills[sk.id] && check.ok);
    if (isJustReady) {
      delete hero.justReadySkills[sk.id];
    }
    return {
      label: btnText,
      btnClass: getSkillCategoryBtnClass(sk.category),
      rippleColor: getSkillColorByCategory(sk.category),
      cdReadyGlow: isJustReady,
      skillId: sk.id,
      disabled: !check.ok,
      action: () => useCombatSkill(sk),
    };
  });

  stage1Choices.push({
    label: "【不使用技能】",
    action: () => showAttackButtons(),
  });

  setChoices(stage1Choices);
}

// 第二階段：顯示【物理攻擊】與【魔法攻擊】按鈕（建議 ②：若本次普攻帶有技能強化，按鈕外框即時預覽對應紅／黃／綠／雙色發光邊框）
function showAttackButtons() {
  if (!enemy || !hero || hero.hp <= 0) return;
  const wPhys = hero.equip.physWeapon ? hero.equip.physWeapon.name : "徒手";
  const wMag = hero.equip.magWeapon ? hero.equip.magWeapon.name : "基礎魔力";
  const swordObj = getHeroSword();
  const hasSwordMult = !!(swordObj && swordObj.atkMult > 1);
  const swordTag = hasSwordMult ? `［勇者之劍×${swordObj.atkMult}］` : "";

  const hasChargeEnh = Array.isArray(hero.chargeBuffs) && hero.chargeBuffs.length > 0;
  const hasAtkEnh = !!(hero.turnBuff && (hero.turnBuff.applyBurn || hero.turnBuff.defIgnoreRatio > 0 || hero.turnBuff.leechHpRatio > 0));
  const hasDefEnh = !!(hero.turnBuff && hero.turnBuff.leechShieldRatio > 0);

  let previewClass = "";
  let previewRipple = "";
  if (hasChargeEnh && hasAtkEnh) {
    previewClass = "atk-preview-green-red";
    previewRipple = "#ff4d4d";
  } else if (hasChargeEnh && hasDefEnh) {
    previewClass = "atk-preview-green-yellow";
    previewRipple = "#ffd23f";
  } else if (hasAtkEnh) {
    previewClass = "atk-preview-red";
    previewRipple = "#ff4d4d";
  } else if (hasDefEnh) {
    previewClass = "atk-preview-yellow";
    previewRipple = "#ffd23f";
  } else if (hasChargeEnh) {
    previewClass = "atk-preview-green";
    previewRipple = "#38d399";
  }

  const attackChoices = [
    {
      label: `【物理攻擊】使用${wPhys}${swordTag}`,
      btnClass: previewClass,
      rippleColor: previewRipple,
      action: () => heroAttack("phys"),
    },
    {
      label: `【魔法攻擊】使用${wMag}${swordTag}`,
      btnClass: previewClass,
      rippleColor: previewRipple,
      action: () => heroAttack("mag"),
    },
  ];
  if (!hero.usedSkillThisTurn && hero.skills && hero.skills.length > 0) {
    attackChoices.push({
      label: "返回技能選擇",
      action: () => showCombatButtons(),
    });
  }
  setChoices(attackChoices);
}

// 玩家點擊施放技能（第十二版 v12：實裝全 15 招時序分流特效、左藍右黃技能護盾與蓄力 Buff 保留提示）
async function useCombatSkill(sk) {
  if (!enemy || !hero || hero.hp <= 0) return;
  const check = canCastSkill(sk);
  if (!check.ok) return;

  setChoices([]);
  hero.usedSkillThisTurn = sk.id;
  const effSkillCd = hasAccessory("broken_pocket_watch") ? Math.max(1, sk.cd - 1) : sk.cd;
  hero.skillCooldowns[sk.id] = effSkillCd; // 完整冷卻間隔回合制（若配戴【殘破懷錶】則冷卻上限 -1，最低 1）

  // 【焦黑旅人斗篷】代價：僅施放可獲得 +25% 增傷之技能（直接攻擊／強化普攻／蓄力普攻）時額外消耗 4 點生命（最低降至 1 血，不致死；純防禦／回血／非增傷技不扣血）
  const CLOAK_BOOSTED_SKILL_IDS = new Set([
    "shield_slash", "desperate_strike",
    "ink_flame", "flaw_insight", "word_leech", "word_shield_leech",
    "full_focus", "condense_qi", "limit_overload", "bulwark_convert",
  ]);
  if (hasAccessory("charred_traveler_cloak") && CLOAK_BOOSTED_SKILL_IDS.has(sk.id)) {
    const cloakCost = Math.min(Math.max(0, hero.hp - 1), 4);
    if (cloakCost > 0) {
      hero.hp = Math.max(1, hero.hp - cloakCost);
      log(`【焦黑旅人斗篷】代價發動：施放增傷技能額外消耗 ${cloakCost} 點生命（目前生命 ${hero.hp} / ${hero.maxHp}）！`, "text-curse");
      renderStatus();
    }
  }

  const s = calcStats(HERO_BASE, hero.equip, true);
  const highAtk = Math.max(s.physAtk, s.magAtk);
  const highDef = Math.max(s.physDef, s.magDef);

  // ── A. 不跳過攻擊之技能（施放時播放前導特效，若非立即生效則同步飛出光點生成頂部 Buff 標籤） ──
  if (!sk.skipAttack) {
    if (sk.id === "ink_flame") {
      log("勇者施放【墨焰燃蝕】！字元烈焰纏繞武器，本回合攻擊命中且造成傷害後將使敵方陷入 3 回合【燃燒】（每回合結束自動扣除目標當前剩餘生命的 1/8，無傷害上限）！", "hit");
      await Promise.all([
        playDialogueMicroGlow("glow-orange-micro", 680),
        playSkillActivateToBuffAnim($dialogueStage, "#ff4d4d", () => {
          hero.turnBuff.applyBurn = true;
          renderStatus();
        }),
      ]);
    } else if (sk.id === "flaw_insight") {
      log("勇者施放【破綻洞悉】！看穿敵方文字防禦裂隙，本回合發動的物理或魔法攻擊將無視目標 40% 對應防禦力！", "hit");
      await Promise.all([
        playEnemyCrosshairFx("#ff4d4d", 1000),
        playSkillActivateToBuffAnim($enemyPanel, "#ff4d4d", () => {
          hero.turnBuff.defIgnoreRatio = 0.40;
          renderStatus();
        }),
      ]);
    } else if (sk.id === "word_leech") {
      log("勇者施放【文字汲取】！本回合攻擊命中後，本次攻擊實際造成總傷害（含護盾抵扣，不含溢出）的 50% 將轉化為勇者自身生命回復！", "hit");
      await Promise.all([
        playDialogueMicroGlow("glow-green-micro", 680),
        playSkillActivateToBuffAnim($dialogueStage, "#ff4d4d", () => {
          hero.turnBuff.leechHpRatio = 0.50;
          renderStatus();
        }),
      ]);
    } else if (sk.id === "shield_rebuild") {
      // 【護盾重構】：不跳過攻擊，對話框由下往上掃過黃色六角網格光效 ＋ 頂部護盾條閃黃光並浮現黃色「+X」
      await playDialogueSweep("sweep-yellow-grid", 920);
      const shdGain = 4 + Math.floor(highDef * 0.25);
      addHeroSkillShield(shdGain, true);
      logCombatReport(
        true,
        `勇者施放【護盾重構】［不跳過攻擊］ ➔ 立即生成 ${shdGain} 點黃色護盾！（目前護盾 ${hero.shield}）`,
        `基礎 4 + 較高防 ${highDef} × 25% = +${shdGain} 護盾`
      );
      await sleep(360);
    } else if (sk.id === "shield_reflect") {
      log("勇者施放【護盾反震】！啟動防禦共鳴力場，本回合受擊時將以（護盾受傷 × 1 + 生命受傷 × 0.8）發動反擊！", "hit");
      await Promise.all([
        playDialogueMicroGlow("glow-yellow-micro", 680),
        playSkillActivateToBuffAnim($dialogueStage, "#ffd23f", () => {
          hero.turnBuff.reflectActive = true;
          renderStatus();
        }),
      ]);
    } else if (sk.id === "crystal_wall") {
      if ($dialogueStage) $dialogueStage.classList.add("crystal-wall-active");
      addHeroSkillShield(3, true);
      log(`勇者施放【晶化壁壘】！立即補充 3 點黃色護盾（目前護盾 ${hero.shield}）；本回合護盾受到的所有傷害降低 50%、破盾溢出傷害完全無效化，且具穿盾免疫（敵方穿盾攻擊不扣護盾且傷害完全無效化）！`, "hit");
      await playSkillActivateToBuffAnim($dialogueStage, "#ffd23f", () => {
        hero.turnBuff.crystalWall = true;
        renderStatus();
      });
    } else if (sk.id === "word_shield_leech") {
      log("勇者施放【文字汲盾】！本回合攻擊命中後，本次攻擊實際造成總傷害（含護盾抵扣，不含溢出）的 40% 將轉化為勇者自身黃色護盾值！", "hit");
      await Promise.all([
        playDialogueMicroGlow("glow-yellow-micro", 680),
        playSkillActivateToBuffAnim($dialogueStage, "#ffd23f", () => {
          hero.turnBuff.leechShieldRatio = 0.40;
          renderStatus();
        }),
      ]);
    } else if (sk.id === "barrier_revive") {
      // 【屏障復甦】兩段式立即生效結算：1. 掃過綠色波紋 ➔ 結算回血 +X；2. 掃過黃色六角網格 ➔ 結算黃盾 +8
      const healAmt = Math.max(3, Math.floor(hero.maxHp * 0.15));
      const beforeHp = hero.hp;
      await playDialogueSweep("sweep-green-wave", 880);
      hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
      const actualHeal = hero.hp - beforeHp;
      triggerHeroHealVisual(actualHeal);
      await sleep(440);

      await playDialogueSweep("sweep-yellow-grid", 880);
      addHeroSkillShield(8, true);
      log(`勇者施放【屏障復甦】！立即回復 ${actualHeal} 點生命（目前生命 ${hero.hp} / ${hero.maxHp}），並重新生成 8 點黃色護盾（目前護盾 ${hero.shield}）！`, "hit");
      await sleep(520);
    }
    renderStatus();
    showAttackButtons();
    return;
  }

  // ── B. 跳過攻擊之技能（直接結算效果，跳過本回合擲骰／抽牌與普攻階段；蓄力 Buff 附加於下次普攻並支援多層疊加） ──
  if (sk.id === "shield_slash") {
    // 【破盾斬】：敵人面板畫出 X 形交叉紅色刀光，不震動螢幕
    const rawBaseDmg = Math.floor(highAtk * 0.9);
    const hasCloakBoost = hasAccessory("charred_traveler_cloak");
    const baseDmg = hasCloakBoost ? Math.floor(rawBaseDmg * 1.25) : rawBaseDmg;
    const enemyShieldBefore = enemy.shield;
    const enemyHpBefore = enemy.hp;
    const shdBroken = Math.min(enemy.shield, baseDmg * 2);
    const baseUsed = Math.ceil(shdBroken / 2);
    const hpDmg = Math.max(0, baseDmg - baseUsed);

    if (window.AnimStage) window.AnimStage.playHeroSlash(true);
    const slashP = enemyPanelSlashAnim("slash-x-red");
    await sleep(110);
    enemy.shield -= shdBroken;
    const lockHp = (typeof PHASE2_BOSS_HALF_HP_LOCK !== "undefined") ? PHASE2_BOSS_HALF_HP_LOCK : 67;
    let lockedByBarrier = false;
    if (enemy.isPhase2Boss && !enemy.halfHpTriggered && (enemy.hp - hpDmg) < lockHp) {
      enemy.hp = lockHp;
      lockedByBarrier = true;
    } else {
      enemy.hp -= hpDmg;
    }
    const enemyLostHp = enemy.hp < enemyHpBefore;
    let enemyShieldState = "none";
    if (enemyShieldBefore > 0 && enemy.shield === 0 && shdBroken > 0) {
      enemyShieldState = "shatter";
    } else if (shdBroken > 0 && !enemyLostHp && enemy.shield > 0) {
      enemyShieldState = "block";
    }
    renderStatus();
    const parts = [];
    if (shdBroken > 0) parts.push(`護盾 −${shdBroken}`);
    if (hpDmg > 0) parts.push(`生命 −${hpDmg}`);
    const lockSuffix = lockedByBarrier ? `；亂碼障壁鎖血 ${lockHp}，溢出傷害被吸收` : "";
    const cloakTag = hasCloakBoost ? "｜焦黑旅人斗篷+25%" : "";
    const cloakFormula = hasCloakBoost ? " × 1.25" : "";
    const mainLine = `勇者施放【破盾斬】［必中｜雙倍破盾${cloakTag}］ ➔ 造成 ${shdBroken + hpDmg} 點破障重擊！（${parts.join("，") || "0 傷害"}${lockSuffix}）`;
    const formulaLine = `基礎值 ${baseDmg}（較高攻 ${highAtk} × 0.9${cloakFormula}）➔ 破盾消耗 ${baseUsed}（雙倍擊碎 ${shdBroken} 盾），剩餘 ${hpDmg} 直扣生命`;
    logCombatReport(true, mainLine, formulaLine);
    if (hero.chargeBuffs && hero.chargeBuffs.length > 0) {
      log("（※蓄力強化狀態依然保留，將於下次普攻觸發）", "charge-keep-hint");
    }
    const hitP = enemyHitAnim(enemyLostHp, enemyShieldState);
    await Promise.all([slashP, hitP]);
    await sleep(320);
    await finishHeroTurnAndEnemyAct(true);
    return;
  }

  if (sk.id === "desperate_strike") {
    // 【捨身決絕】（直接攻擊技能統一規範）：勇者對話框先閃暗紅光 ➔ 敵人面板畫出 2 倍粗白芯紅邊 X 形交叉刀光，不震動螢幕
    const calcCost = Math.max(1, Math.floor(hero.maxHp * 0.15));
    const actualCost = Math.min(Math.max(0, hero.hp - 1), calcCost);
    hero.hp = Math.max(1, hero.hp - actualCost);
    renderStatus();
    await playDialogueMicroGlow("glow-dark-red", 720);

    const rawTrueDmg = Math.floor(actualCost * 3.2 + highAtk * 1.0);
    const hasCloakBoost = hasAccessory("charred_traveler_cloak");
    const trueDmg = hasCloakBoost ? Math.floor(rawTrueDmg * 1.25) : rawTrueDmg;
    if (window.AnimStage) window.AnimStage.playHeroSlash(true);
    const slashP = enemyPanelSlashAnim("slash-x-red");
    await sleep(110);
    const lockHp = (typeof PHASE2_BOSS_HALF_HP_LOCK !== "undefined") ? PHASE2_BOSS_HALF_HP_LOCK : 67;
    let lockedByBarrier = false;
    if (enemy.isPhase2Boss && !enemy.halfHpTriggered && (enemy.hp - trueDmg) < lockHp) {
      enemy.hp = lockHp;
      lockedByBarrier = true;
    } else {
      enemy.hp -= trueDmg;
    }
    renderStatus();
    const lockSuffix = lockedByBarrier ? `，亂碼障壁鎖血 ${lockHp}` : "";
    const cloakTag = hasCloakBoost ? "｜焦黑旅人斗篷+25%" : "";
    const baseTrueExpr = `消耗生命 ${actualCost} × 3.2 + 較高攻 ${highAtk} × 100%`;
    const mainLine = `勇者施放【捨身決絕】［消耗 ${actualCost} 點生命｜真實傷害${cloakTag}］ ➔ 造成 ${trueDmg} 點真實傷害！（生命 −${trueDmg}${lockSuffix}）`;
    const formulaLine = hasCloakBoost
      ? `（${baseTrueExpr}）× 1.25 = ${trueDmg} 無視防盾真實傷害`
      : `${baseTrueExpr} = ${trueDmg} 無視防盾真實傷害`;
    logCombatReport(true, mainLine, formulaLine);
    if (hero.chargeBuffs && hero.chargeBuffs.length > 0) {
      log("（※蓄力強化狀態依然保留，將於下次普攻觸發）", "charge-keep-hint");
    }
    const hitP = enemyHitAnim(true, "none");
    await Promise.all([slashP, hitP]);
    await sleep(320);
    await finishHeroTurnAndEnemyAct(true);
    return;
  }

  if (sk.id === "full_focus") {
    // 【全神蓄勢】：本回合勇者數值面板（#status）被半透明綠色六角形防護網格覆蓋（減傷 30%），綠光圈聚成綠點飛去變雙 Buff（本回減傷30% ＋ 下次普攻×2.25）
    if ($dialogueStage) $dialogueStage.classList.add("charge-dmg-reduce-active");
    if ($status) $status.classList.add("status-dmg-reduce-active");
    await playChargeCondenseToBuffAnim(() => {
      hero.turnBuff.dmgReduceRatio = 0.30;
      hero.chargeBuffs.push("full_focus");
      renderStatus();
    });
    logCombatReport(
      true,
      "勇者施放【全神蓄勢】［跳過攻擊｜蓄力階段］ ➔ 勇者面板展開綠色六角防護網格（本回合受傷降低 30%），下次普通攻擊造成 2.25 倍最終傷害！",
      "當回合減傷 30% ➔ 下次普攻最終傷害 × 2.25（可與其他蓄力技能疊加）"
    );
    await sleep(320);
    await finishHeroTurnAndEnemyAct(false);
    return;
  }

  if (sk.id === "condense_qi") {
    // 【凝神聚氣】：當回合綠光圈向中心聚成綠點飛去變 Buff，與 Buff 同時在敵人面板閃一下綠色十字準星
    let crosshairP = Promise.resolve();
    await playChargeCondenseToBuffAnim(() => {
      hero.chargeBuffs.push("condense_qi");
      renderStatus();
      crosshairP = playEnemyCrosshairFx("#38d399", 1040);
    });
    logCombatReport(
      true,
      "勇者施放【凝神聚氣】［跳過攻擊｜蓄力階段］ ➔ 鎖定敵方命門，下次普通攻擊基礎攻擊 +25% 且必出極限穿盾破甲！",
      "下次普攻基礎攻擊 × 1.25 ＋ 必出骰子20／撲克同花色K+A穿甲（可與其他蓄力技能疊加）"
    );
    await crosshairP;
    await sleep(200);
    await finishHeroTurnAndEnemyAct(false);
    return;
  }

  if (sk.id === "limit_overload") {
    // 【極限過載】：兩段式（1. 先掃黃色網格並結算護盾「+6」 ➔ 2. 再由綠色光圈聚成綠點飛去變 Buff）
    await playDialogueSweep("sweep-yellow-grid", 880);
    addHeroSkillShield(6, true);
    await sleep(400);

    await playChargeCondenseToBuffAnim(() => {
      hero.chargeBuffs.push("limit_overload");
      renderStatus();
    });
    logCombatReport(
      true,
      `勇者施放【極限過載】［跳過攻擊｜蓄力階段］ ➔ 立即獲得 6 點黃色護盾（目前護盾 ${hero.shield}），下次普通攻擊基礎攻擊翻倍（×2.0）且無視 50% 護盾！`,
      "當回合護盾 +6 ➔ 下次普攻基礎攻擊 × 2.0 ＋ 無視敵方 50% 護盾（可與其他蓄力技能疊加）"
    );
    await sleep(300);
    await finishHeroTurnAndEnemyAct(false);
    return;
  }

  if (sk.id === "bulwark_convert") {
    // 【壁壘轉化】（選項 B）：先掃黃色網格並一次閃黃光結算「+6 後再翻倍」的總增加量 ➔ 再聚成綠點飛去變 Buff
    const beforeShd = hero.shield;
    const newTotalShd = (beforeShd + 6) * 2;
    const addedShd = newTotalShd - beforeShd;

    await playDialogueSweep("sweep-yellow-grid", 880);
    addHeroSkillShield(addedShd, true);
    await sleep(400);

    await playChargeCondenseToBuffAnim(() => {
      hero.chargeBuffs.push("bulwark_convert");
      renderStatus();
    });
    logCombatReport(
      true,
      `勇者施放【壁壘轉化】［跳過攻擊｜蓄力階段］ ➔ 護盾補充並翻倍至 ${hero.shield} 點（+${addedShd}），下次普通攻擊將剩餘護盾 100% 附加至攻擊力！`,
      `（原護盾 ${beforeShd} + 6）× 2 = ${hero.shield} 護盾 ➔ 下次普攻剩餘護盾 100% 轉加基礎攻擊（可與其他蓄力技能疊加）`
    );
    await sleep(300);
    await finishHeroTurnAndEnemyAct(false);
    return;
  }

  if (sk.id === "desperate_break") {
    // 【絕境突破】（選項 B）：1. 先掃過綠色波紋回血「+X」 ➔ 2. 再聚成綠點飛去變待發 Buff（不覆蓋已有的蓄力普攻 Buff）
    const healAmt = Math.max(4, Math.floor(hero.maxHp * 0.20));
    const beforeHp = hero.hp;
    await playDialogueSweep("sweep-green-wave", 880);
    hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
    const actualHeal = hero.hp - beforeHp;
    triggerHeroHealVisual(actualHeal);
    await sleep(400);

    await playChargeCondenseToBuffAnim(() => {
      hero.pendingDesperateBreak = true;
      renderStatus();
    });
    logCombatReport(
      true,
      `勇者施放【絕境突破】［跳過攻擊｜殘血蓄力］ ➔ 立即回復 ${actualHeal} 點生命（${hero.hp}/${hero.maxHp}），下一回合重置另一技能冷卻且全屬性永久 +5！`,
      `當回合回復 20% 最大生命（+${actualHeal} HP）➔ 下回合另一技能 CD 歸零 ＋ 雙攻雙防永久 +5`
    );
    await sleep(300);
    await finishHeroTurnAndEnemyAct(false);
    return;
  }
}

async function startBattle(template) {
  const mySession = runSessionId;
  isAtSafeCheckpoint = false;
  if (template.isPhase2Boss) {
    // 二階段（方案 B）：HP 135，1:1 鏡像複製勇者（排除勇者之劍與測試者 999 裝備），前半血處於【亂碼侵蝕】（攻擊×1.05／吸血+2）
    const mirror = calcMirrorStatsForPhase2(HERO_BASE, hero.equip);
    const baseMirrorPhysAtk = mirror.physAtk + PHASE2_BOSS_BONUS_ATK;
    const baseMirrorMagAtk = mirror.magAtk + PHASE2_BOSS_BONUS_ATK;
    const baseMirrorPhysDef = mirror.physDef + PHASE2_BOSS_BONUS_DEF;
    const baseMirrorMagDef = mirror.magDef + PHASE2_BOSS_BONUS_DEF;
    lastEnemyHp = template.hp;
    enemy = {
      name: template.name,
      trueName: template.trueName,
      type: "chaos",
      typeLabel: template.typeLabel || PHASE2_BOSS_HIDDEN_NAME,
      isBoss: false,
      isPhase2Boss: true,
      hp: template.hp,
      maxHp: template.hp,
      baseMirrorPhysAtk,
      baseMirrorMagAtk,
      physAtk: Math.floor(baseMirrorPhysAtk * PHASE2_BOSS_INIT_MULT),
      magAtk: Math.floor(baseMirrorMagAtk * PHASE2_BOSS_INIT_MULT),
      physDef: baseMirrorPhysDef,
      magDef: baseMirrorMagDef,
      curPhysDef: baseMirrorPhysDef,
      curMagDef: baseMirrorMagDef,
      shield: mirror.shield,
      maxShield: mirror.shield,
      weakness: null,
      halfHpTriggered: false,
      firstAttackDone: false,
      inRage: false,
      burnTurns: 0,
      items: [],
    };
  } else {
    const equip = { physWeapon: null, magWeapon: null, armor: null, shield: null };
    template.items.forEach(it => { equip[it.slot] = it; });
    const baseSt = template.baseStats || { physAtk: 0, magAtk: 0, physDef: 0, magDef: 0, shield: 0 };
    const st = calcStats(baseSt, equip, false);

    enemy = {
      name: template.name,
      type: template.type || "phys",
      typeLabel: template.typeLabel || "怪物",
      introDesc: template.introDesc || "", 
      isBoss: !!template.isBoss,
      isPhase2Boss: false,
      hp: template.hp,
      maxHp: template.hp,
      physAtk: st.physAtk,
      magAtk: st.magAtk,
      physDef: st.physDef,
      magDef: st.magDef,
      curPhysDef: st.physDef,
      curMagDef: st.magDef,
      shield: st.shield,
      maxShield: st.shield,
      weakness: null,
      halfHpTriggered: false,
      burnTurns: 0,
      items: template.items,
    };
  }

  // 每場戰鬥開始時：刷新護盾（全部為藍色初始裝備護盾，技能黃色護盾歸 0）、重置所有已裝備技能冷卻為 0、重置戰鬥內臨時狀態
  hero.battleStatBonus = 0;
  hero.chargeBuffs = [];
  hero.pendingDesperateBreak = false;
  hero.turnBuff = {};
  hero.usedSkillThisTurn = null;
  hero.justReadySkills = {};
  hero.trueNameStunActive = false;
  lastRenderedBuffKeys = new Set();
  if ($dialogueStage) {
    $dialogueStage.classList.remove("crystal-wall-active", "charge-dmg-reduce-active");
  }
  if ($status) {
    $status.classList.remove("status-dmg-reduce-active", "status-dmg-reduce-hit");
  }
  if (hero.skills) {
    hero.skills.forEach(sk => { hero.skillCooldowns[sk.id] = 0; });
  }
  hero.shield = calcStats(HERO_BASE, hero.equip, true).shield;
  hero.skillShield = 0;
  if (hasAccessory("blood_oath_ring")) {
    hero.shield = 0;
  }
  hero.maxBattleShield = hero.shield;
  lastHeroShield = hero.shield;
  lastEnemyShield = enemy.shield;
  ensureDialogueShieldFxLayer();
  setChoices([]);
  renderStatus();

  // 於歷史對話中加入粗體標題「與XXX的戰鬥」
  historyLogs.push({
    kind: "battle_header",
    title: `與 ${enemy.name} 的戰鬥`,
  });

  // 播放「戰鬥開始了！！！」漸隱動畫，並從對話框頂部拉下專屬戰鬥對話框
  if (window.AnimStage && enemy) window.AnimStage.setBattleEnemy(enemy);
  await openBattleDrawerAnim(enemy.name);
  if (mySession !== runSessionId || !enemy) return;

  log(`對手是${enemy.name}！`, "big");
  if (!enemy.isBoss && !enemy.isPhase2Boss && enemy.introDesc) {
    log(enemy.introDesc, "text-curse");
  }

  if (enemy.isBoss) {
    const introLine = typeof BOSS_INTRO_TEXT !== "undefined"
      ? BOSS_INTRO_TEXT
      : "勇者握緊武器，隱約察覺到魔王身上的劍氣與力量有些古怪，似乎根本不屬於這個冰冷的文字世界……";
    log(introLine, "text-curse");
    await playStorySequence([introLine]);
    if (mySession !== runSessionId || !enemy) return;
  } else if (enemy.isPhase2Boss) {
    const p2IntroLines = (typeof PHASE2_INTRO_TEXTS !== "undefined" && PHASE2_INTRO_TEXTS.length > 0)
      ? PHASE2_INTRO_TEXTS
      : [
          "意識墜入精神世界，@$+%^&¥在黑暗中凝聚成形，完全複製了勇者身上的文字武裝！",
          "@$+%^&¥：「這裏是你的意識深處，你一路以來所依賴的文字力量全都屬於我——現在，把你的身體交出來吧！」",
        ];
    for (const line of p2IntroLines) {
      log(line, "text-curse");
    }
    log(`【精神世界】${enemy.name}完全複製了你身上的文字裝備與基礎能力（不包含飾品【勇者之劍】與局內技能），外層覆蓋著無法被秒殺的【亂碼障壁】（鎖血門檻 ${PHASE2_BOSS_HALF_HP_LOCK} 點）並發動【亂碼侵蝕】（攻擊×${PHASE2_BOSS_INIT_MULT}）！`, "text-curse");
    await playStorySequence(p2IntroLines);
    if (mySession !== runSessionId || !enemy) return;
  }

  if (enemy.type === "chaos" && !enemy.isPhase2Boss) {
    refreshChaosWeakness(true);
  }

  // gemini_v1：開戰觸發前勇者飾品效果（染血誓約指環、沉重鐵十字架、紅心溫熱吊墜）
  if (hasAccessory("blood_oath_ring")) {
    log("【染血誓約指環】代價發動：本場戰鬥開局裝備基礎護盾歸零（技能黃盾不受影響）！", "text-curse");
  }
  if (hasAccessory("heavy_iron_cross")) {
    addHeroSkillShield(5, true);
    log(`【沉重鐵十字架】發動：開局額外獲得 +5 點黃色護盾（目前護盾 ${hero.shield}）！`, "hit");
  }
  if (hasAccessory("heart_warm_pendant")) {
    const heartCost = Math.min(Math.max(0, hero.hp - 1), 5);
    if (heartCost > 0) {
      hero.hp = Math.max(1, hero.hp - heartCost);
      log(`【紅心溫熱吊墜】代價發動：開戰扣除 ${heartCost} 點生命（目前生命 ${hero.hp} / ${hero.maxHp}）！`, "text-curse");
    }
  }
  renderStatus();

  // 【殘破懷錶】：所有戰鬥必定由勇者先攻
  if (hasAccessory("broken_pocket_watch")) {
    log("【殘破懷錶】逆轉指針發動：勇者搶得先機，必定先攻！", "hit");
    await beginHeroTurn();
    return;
  }

  // 決定先攻：單數勇者先、雙數對手先（依模式使用 0–20 擲骰或 A–K 抽撲克牌）
  let r;
  if (gameMode === "poker") {
    const card = drawPokerCard();
    lastDrawnCard = card;
    r = card.value;
    await rollPokerAnim("先攻判定", null, card, "單數(A,3,5,7,9,J,K)＝勇者先攻／雙數＝" + enemy.name + "先攻");
    const isHeroFirst = (r % 2 === 1);
    log(`先攻抽牌：${card.fullLabel}，${isHeroFirst ? "單數，勇者先攻！" : "雙數，" + enemy.name + "先攻！"}`);
    if (!isHeroFirst) {
      await enemyAttack();
      if (!enemy || hero.hp <= 0 || enemy.hp <= 0) return;
    }
  } else {
    r = rollD20();
    await rollDiceAnim("先攻判定", null, r, "單數＝勇者先攻／雙數＝" + enemy.name + "先攻");
    const isHeroFirst = (r % 2 === 1);
    log(`先攻骰：${r}，${isHeroFirst ? "單數，勇者先攻！" : "雙數，" + enemy.name + "先攻！"}`);
    if (!isHeroFirst) {
      await enemyAttack();
      if (!enemy || hero.hp <= 0 || enemy.hp <= 0) return;
    }
  }
  await beginHeroTurn();
}

// 計算並套用傷害（支援第十一／十二版技能修飾：破綻洞悉 40% 穿防、全神蓄勢 2.25 倍終傷、極限過載無視 50% 護盾、晶化壁壘護盾減半與破盾溢傷無效化、全神蓄勢受擊 -30%）
function dealDamage(attackerName, atkType, atk, def, target, dice, cardInfo, options = {}) {
  const atkLabel = atkType === "mag" ? "魔法攻擊" : "物理攻擊";
  const defLabel = atkType === "mag" ? "魔防" : "物防";
  const defIgnoreRatio = options.defIgnoreRatio || 0;
  const finalDmgMult = options.finalDmgMult || 1;
  const ignoreHalfShield = !!options.ignoreHalfShield;
  const targetDmgReduceRatio = options.targetDmgReduceRatio || 0;
  const targetCrystalWall = !!options.targetCrystalWall;
  const extraTags = options.extraTags ? [...options.extraTags] : [];

  const baseDefAfterSkill = defIgnoreRatio > 0 ? Math.floor(def * (1 - defIgnoreRatio)) : def;

  // 1. 骰子模式（cardInfo 為 null）
  if (!cardInfo) {
    if (dice === 0) {
      const mainLine = `${attackerName}發動【${atkLabel}】 ➔ 骰出 0 點失手，造成 0 點傷害！`;
      const formulaLine = `骰子 0（失手） = 0 傷害`;
      return { mainLine, formulaLine, dmg: 0, toShield: 0, toHp: 0 };
    }
    const isCrit20 = (dice === 20);
    const ignoreShield = (dice >= DICE_PIERCE_SHIELD_MIN);
    const effDef = isCrit20 ? Math.floor(baseDefAfterSkill * DICE_CRIT_DEF_MULT) : baseDefAfterSkill;
    let dmg = Math.max(0, atk + dice - effDef);
    if (finalDmgMult !== 1) {
      dmg = Math.floor(dmg * finalDmgMult);
    }
    if (targetDmgReduceRatio > 0) {
      dmg = Math.floor(dmg * (1 - targetDmgReduceRatio));
    }

    let toShield = 0;
    let toHp = 0;
    let crystalReduced = false;
    let crystalOverflowBlocked = false;
    let crystalNullifiedPierce = false;
    if (targetCrystalWall && target.shield > 0) {
      if (ignoreShield) {
        crystalNullifiedPierce = true;
        toShield = 0;
        toHp = 0; // 晶化壁壘（2-甲）：敵方穿盾雖未攻擊護盾，仍將貫穿傷害完全無效化
        dmg = 0;
        extraTags.push("晶化壁壘：無視穿盾傷害");
      } else {
        crystalReduced = true;
        const crystalDmg = Math.floor(dmg * 0.5);
        if (crystalDmg >= target.shield) {
          toShield = target.shield;
          target.shield = 0;
          toHp = 0; // 晶化壁壘：破盾溢出傷害完全無效化
          crystalOverflowBlocked = crystalDmg > toShield;
          extraTags.push("晶化壁壘：護盾減傷50%＋溢傷無效化");
        } else {
          toShield = crystalDmg;
          target.shield -= toShield;
          toHp = 0;
          extraTags.push("晶化壁壘：護盾減傷50%");
        }
        dmg = toShield;
      }
    } else if (ignoreShield) {
      toShield = 0;
      toHp = dmg;
      target.hp -= toHp;
    } else if (ignoreHalfShield && target.shield > 0) {
      const bypassedShield = Math.floor(target.shield * 0.5);
      const blockableShield = target.shield - bypassedShield;
      toShield = Math.min(blockableShield, dmg);
      toHp = dmg - toShield;
      target.shield -= toShield;
      target.hp -= toHp;
    } else {
      toShield = Math.min(target.shield, dmg);
      toHp = dmg - toShield;
      target.shield -= toShield;
      target.hp -= toHp;
    }

    if (isCrit20) {
      extraTags.unshift("骰出20：無視50%防禦＋無視護盾");
    } else if (ignoreShield) {
      extraTags.unshift(`骰出${dice}：無視護盾`);
    }
    const tagStr = extraTags.length > 0 ? `［${extraTags.join("｜")}］` : "";

    let mainLine = `${attackerName}發動【${atkLabel}】${tagStr} ➔ 造成 ${dmg} 點傷害！`;
    if (dmg > 0) {
      const parts = [];
      if (toShield > 0) parts.push(`護盾 −${toShield}`);
      if (toHp > 0) parts.push(`生命 −${toHp}`);
      mainLine += `（${parts.join("，")}）`;
    }
    const rollExpr = ignoreShield ? `骰子 ${dice}（穿盾）` : `骰子 ${dice}`;
    const defExpr = (effDef !== def) ? `${defLabel} ${effDef}（原 ${def}）` : `${defLabel} ${def}`;
    let formulaLine = `${atk} + ${rollExpr} − ${defExpr}`;
    if (finalDmgMult !== 1) formulaLine = `（${formulaLine}）× ${finalDmgMult}`;
    if (targetDmgReduceRatio > 0) formulaLine = `（${formulaLine}）× ${Math.round((1 - targetDmgReduceRatio) * 100)}%`;
    if (crystalNullifiedPierce) formulaLine = `（${formulaLine}）［晶化壁壘：無視穿盾傷害］`;
    else if (crystalReduced) formulaLine = `（${formulaLine}）× 50%${crystalOverflowBlocked ? "［溢傷無效化］" : ""}`;
    formulaLine += ` = ${dmg} 傷害`;
    return { mainLine, formulaLine, dmg, toShield, toHp };
  }

  // 2. 撲克模式（方案 B ＋ 第十一／十二版技能修飾）
  const isBlackSuit = (cardInfo.suit.key === "S" || cardInfo.suit.key === "C");
  const suitMatched = (atkType === "phys" && isBlackSuit) || (atkType === "mag" && !isBlackSuit);
  const suitBonus = suitMatched ? POKER_SUIT_ATK_BONUS : 0;
  const effAtk = atk + suitBonus;

  const isAce = (cardInfo.rank === "A") || !!cardInfo.forceAcePierce;
  const isKing = (cardInfo.rank === "K");
  const ignoreShield = (isAce || isKing || !!options.forceIgnoreShield);
  const effDef = isAce ? Math.floor(baseDefAfterSkill * POKER_ACE_DEF_MULT) : baseDefAfterSkill;

  let dmg = Math.max(0, effAtk + dice - effDef);
  if (finalDmgMult !== 1) {
    dmg = Math.floor(dmg * finalDmgMult);
  }
  if (targetDmgReduceRatio > 0) {
    dmg = Math.floor(dmg * (1 - targetDmgReduceRatio));
  }

  let toShield = 0;
  let toHp = 0;
  let crystalReduced = false;
  let crystalOverflowBlocked = false;
  let crystalNullifiedPierce = false;
  if (targetCrystalWall && target.shield > 0) {
    if (ignoreShield) {
      crystalNullifiedPierce = true;
      toShield = 0;
      toHp = 0; // 晶化壁壘（2-甲）：敵方穿盾雖未攻擊護盾，仍將貫穿傷害完全無效化
      dmg = 0;
      extraTags.push("晶化壁壘：無視穿盾傷害");
    } else {
      crystalReduced = true;
      const crystalDmg = Math.floor(dmg * 0.5);
      if (crystalDmg >= target.shield) {
        toShield = target.shield;
        target.shield = 0;
        toHp = 0; // 晶化壁壘：破盾溢出傷害完全無效化
        crystalOverflowBlocked = crystalDmg > toShield;
        extraTags.push("晶化壁壘：護盾減傷50%＋溢傷無效化");
      } else {
        toShield = crystalDmg;
        target.shield -= toShield;
        toHp = 0;
        extraTags.push("晶化壁壘：護盾減傷50%");
      }
      dmg = toShield;
    }
  } else if (ignoreShield) {
    toShield = 0;
    toHp = dmg;
    target.hp -= toHp;
  } else if (ignoreHalfShield && target.shield > 0) {
    const bypassedShield = Math.floor(target.shield * 0.5);
    const blockableShield = target.shield - bypassedShield;
    toShield = Math.min(blockableShield, dmg);
    toHp = dmg - toShield;
    target.shield -= toShield;
    target.hp -= toHp;
  } else {
    toShield = Math.min(target.shield, dmg);
    toHp = dmg - toShield;
    target.shield -= toShield;
    target.hp -= toHp;
  }

  const tags = [];
  if (suitBonus > 0) {
    tags.push(`${isBlackSuit ? "黑花色物攻" : "紅花色魔攻"}+${suitBonus}`);
  }
  if (cardInfo.forceAcePierce && isKing) {
    tags.push("K+A：無視護盾與50%防禦");
  } else if (isAce) {
    tags.push("A：無視護盾與部分防禦");
  } else if (isKing) {
    tags.push("K：無視護盾");
  }
  tags.push(...extraTags);
  const tagStr = tags.length > 0 ? `［${tags.join("｜")}］` : "";

  let mainLine = `${attackerName}發動【${atkLabel}】${tagStr} ➔ 造成 ${dmg} 點傷害！`;
  if (dmg > 0) {
    const parts = [];
    if (toShield > 0) parts.push(`護盾 −${toShield}`);
    if (toHp > 0) parts.push(`生命 −${toHp}`);
    mainLine += `（${parts.join("，")}）`;
  }

  const atkExpr = suitBonus > 0 ? `${effAtk}（${atk}+花色${suitBonus}）` : `${atk}`;
  const rollExpr = ignoreShield
    ? `撲克 ${dice}（${cardInfo.label} 穿盾）`
    : `撲克 ${dice}（${cardInfo.label}）`;
  const defExpr = (effDef !== def) ? `${defLabel} ${effDef}（原 ${def}）` : `${defLabel} ${def}`;
  let formulaLine = `${atkExpr} + ${rollExpr} − ${defExpr}`;
  if (finalDmgMult !== 1) formulaLine = `（${formulaLine}）× ${finalDmgMult}`;
  if (targetDmgReduceRatio > 0) formulaLine = `（${formulaLine}）× ${Math.round((1 - targetDmgReduceRatio) * 100)}%`;
  if (crystalNullifiedPierce) formulaLine = `（${formulaLine}）［晶化壁壘：無視穿盾傷害］`;
  else if (crystalReduced) formulaLine = `（${formulaLine}）× 50%${crystalOverflowBlocked ? "［溢傷無效化］" : ""}`;
  formulaLine += ` = ${dmg} 傷害`;
  return { mainLine, formulaLine, dmg, toShield, toHp };
}

async function heroAttack(atkType) {
  setChoices([]); // 動畫期間鎖定按鈕
  const s = calcStats(HERO_BASE, hero.equip, true);
  const isMag = atkType === "mag";
  let atkVal = isMag ? s.magAtk : s.physAtk;
  const defVal = isMag ? enemy.curMagDef : enemy.curPhysDef;

  // 結算本次普通攻擊攜帶的所有蓄力 Buff（支援多層疊加，採選項 B：先乘後加）與當回合技能增益
  const activeCharges = Array.isArray(hero.chargeBuffs) ? [...hero.chargeBuffs] : [];
  const hasFullFocus = activeCharges.includes("full_focus");
  const hasCondenseQi = activeCharges.includes("condense_qi");
  const hasLimitOverload = activeCharges.includes("limit_overload");
  const hasBulwarkConvert = activeCharges.includes("bulwark_convert");

  const extraTags = [];
  let finalDmgMult = 1;
  let ignoreHalfShield = false;
  let forceMaxRoll = false;
  const $atkStatCell = document.getElementById(isMag ? "hero-stat-magAtk" : "hero-stat-physAtk");

  // 1. 先計算基礎攻擊力乘法加成（凝神聚氣 ×1.25、極限過載 ×2.0）
  activeCharges.forEach(cid => {
    if (cid === "condense_qi") {
      atkVal = Math.floor(atkVal * 1.25);
      forceMaxRoll = true;
      extraTags.push("凝神聚氣：攻擊+25%＋極限穿甲");
    } else if (cid === "limit_overload") {
      atkVal = Math.floor(atkVal * 2.0);
      ignoreHalfShield = true;
      extraTags.push("極限過載：基礎攻×2＋無視50%護盾");
    }
  });

  if (hasLimitOverload && $atkStatCell) {
    replayClass($atkStatCell, "stat-flash-green");
    await sleep(440);
  }

  // 2. 再計算基礎攻擊力加法附加（壁壘轉化：將當前剩餘護盾附加至攻擊力）
  activeCharges.forEach(cid => {
    if (cid === "bulwark_convert") {
      const shdBonus = Math.max(0, hero.shield);
      atkVal += shdBonus;
      extraTags.push(`壁壘轉化：攻擊+${shdBonus}`);
    }
  });

  if (hasBulwarkConvert) {
    const $shTrack = document.getElementById("hero-sh-track");
    if ($shTrack && $atkStatCell) {
      await playParticlesBetween($shTrack, $atkStatCell, "#ffd23f", 1, 680);
      replayClass($atkStatCell, "stat-flash-green");
    }
  }

  // 3. 計算最終總傷害倍率（全神蓄勢 ×2.25）
  activeCharges.forEach(cid => {
    if (cid === "full_focus") {
      finalDmgMult = Math.round(finalDmgMult * 2.25 * 10000) / 10000;
      extraTags.push("全神蓄勢：總傷×2.25");
    }
  });

  const defIgnoreRatio = (hero.turnBuff && hero.turnBuff.defIgnoreRatio) ? hero.turnBuff.defIgnoreRatio : 0;
  if (defIgnoreRatio > 0) {
    extraTags.push("破綻洞悉：無視40%防禦");
  }

  const shownEffDef = defIgnoreRatio > 0 ? Math.floor(defVal * (1 - defIgnoreRatio)) : defVal;
  const rollWord = gameMode === "poker" ? "撲克" : "骰子";
  const labelNote = isMag
    ? `魔攻 ${atkVal} + ${rollWord} − 魔防 ${shownEffDef}`
    : `物攻 ${atkVal} + ${rollWord} − 物防 ${shownEffDef}`;

  let dice, drawnCard = null;
  let pokerSpecialPrompt = "";

  // 註：僅【凝神聚氣】（forceMaxRoll = true）時骰子或撲克外框閃綠光，【全神蓄勢】不閃外框綠光
  if (gameMode === "poker") {
    if (forceMaxRoll) {
      const forcedSuit = isMag
        ? (hasAccessory("diamond_arcane_prism") ? POKER_SUITS[2] : POKER_SUITS[1]) // 戴方塊奧術稜鏡 ➔ ♦方塊 K，否則 ♥紅心 K
        : (hasAccessory("club_ward_amulet") ? POKER_SUITS[3] : POKER_SUITS[0]);    // 戴梅花守護護符 ➔ ♣梅花 K，否則 ♠黑桃 K
      drawnCard = {
        suit: forcedSuit,
        rank: "K",
        value: 13,
        label: `${forcedSuit.symbol}K`,
        fullLabel: `${forcedSuit.name}${forcedSuit.symbol}K`,
        forceAcePierce: true,
      };
    } else {
      drawnCard = drawPokerCard();
    }
    lastDrawnCard = drawnCard;
    dice = drawnCard.value;
    pokerSpecialPrompt = forceMaxRoll
      ? `${isMag ? "魔攻暫時增加！" : "物攻暫時增加！"}<br>【凝神聚氣】K+A 無視護盾與50%防禦！`
      : buildPokerSpecialPrompt(atkType, drawnCard);
    await rollPokerAnim("勇者", HERO_COLOR, drawnCard, labelNote, pokerSpecialPrompt);
  } else {
    dice = forceMaxRoll ? 20 : rollD20();
    await rollDiceAnim("勇者", HERO_COLOR, dice, labelNote, forceMaxRoll);
  }

  // gemini_v1：前勇者飾品普攻結算修飾（裂紋雙面硬幣、沉重鐵十字架、焦黑旅人斗篷、撲克四大花色遺物）
  let effDefIgnoreRatio = defIgnoreRatio;
  let forceIgnoreShield = false;
  let heartRelicHeal = 0;
  let clubRelicTriggered = false;

  // 1. 裂紋雙面硬幣：低點數保底（骰子 0–8 ➔ 10 且免 0 失手；撲克 2–6 ➔ 8，不影響 A=1 穿刺）
  if (hasAccessory("cracked_coin") && !forceMaxRoll) {
    if (gameMode === "dice" && dice >= 0 && dice <= 8) {
      dice = 10;
      extraTags.push("裂紋雙面硬幣：點數保底→10");
    } else if (gameMode === "poker" && dice >= 2 && dice <= 6) {
      dice = 8;
      extraTags.push("裂紋雙面硬幣：點數保底→8");
    }
  }

  // 2. 沉重鐵十字架：普通攻擊點數 -3（最低降至 1，不觸發骰子 0 失手）
  if (hasAccessory("heavy_iron_cross") && !forceMaxRoll && dice > 0) {
    dice = Math.max(1, dice - 3);
    extraTags.push("沉重鐵十字架：點數−3");
  }

  // 3. 焦黑旅人斗篷：強化普攻最終傷害 +25%
  const isSkillEnhancedNormal = (activeCharges.length > 0) || !!(hero.turnBuff && (hero.turnBuff.applyBurn || defIgnoreRatio > 0 || hero.turnBuff.leechHpRatio > 0 || hero.turnBuff.leechShieldRatio > 0));
  if (hasAccessory("charred_traveler_cloak") && isSkillEnhancedNormal) {
    finalDmgMult = Math.round(finalDmgMult * 1.25 * 10000) / 10000;
    extraTags.push("焦黑旅人斗篷：強化普攻+25%");
  }

  // 4. 撲克四大花色專屬遺物
  if (gameMode === "poker" && drawnCard && drawnCard.suit) {
    const skey = drawnCard.suit.key;
    if (hasAccessory("spade_broken_emblem")) {
      if (skey === "S") {
        effDefIgnoreRatio = Math.min(0.85, effDefIgnoreRatio + 0.35);
        if (!isMag) atkVal += 4;
        extraTags.push(isMag ? "黑桃殘鋒徽章：無視35%防禦" : "黑桃殘鋒徽章：無視35%防禦＋物攻+4");
      } else if (skey === "H" || skey === "D") {
        finalDmgMult = Math.round(finalDmgMult * 0.80 * 10000) / 10000;
        extraTags.push("黑桃殘鋒徽章代價：紅花色傷害−20%");
      }
    } else if (hasAccessory("heart_warm_pendant") && skey === "H") {
      heartRelicHeal = 6;
      if (isMag) atkVal += 3;
      extraTags.push(isMag ? "紅心溫熱吊墜：回血6＋魔攻+3" : "紅心溫熱吊墜：回血6");
    } else if (hasAccessory("diamond_arcane_prism") && skey === "D") {
      forceIgnoreShield = true;
      atkVal += (isMag ? 6 : 3);
      extraTags.push(isMag ? "方塊奧術稜鏡：無視護盾＋魔攻+6" : "方塊奧術稜鏡：無視護盾＋物攻+3");
    } else if (hasAccessory("club_ward_amulet") && skey === "C") {
      clubRelicTriggered = true;
      extraTags.push("梅花守護護符：+5黃盾＋冷卻−1");
    }
  }

  const enemyShieldBefore = Math.max(0, enemy.shield);
  const enemyHpBefore = Math.max(0, enemy.hp);
  const heroTarget = { shield: enemy.shield, hp: enemy.hp };
  const report = dealDamage("勇者", atkType, atkVal, defVal, heroTarget, dice, drawnCard, {
    defIgnoreRatio: effDefIgnoreRatio,
    finalDmgMult,
    ignoreHalfShield,
    forceIgnoreShield,
    extraTags,
  });
  const lockHp = (typeof PHASE2_BOSS_HALF_HP_LOCK !== "undefined") ? PHASE2_BOSS_HALF_HP_LOCK : 67;
  if (enemy.isPhase2Boss && !enemy.halfHpTriggered && heroTarget.hp < lockHp) {
    heroTarget.hp = lockHp;
    report.mainLine += `（亂碼障壁鎖血 ${lockHp}，溢出傷害被吸收！）`;
  }
  // 嚴格計算敵人「實際減少的生命值（不含溢出）」與「本次普攻實際造成的總傷害（含護盾抵扣，不含溢出）」，供【墨焰燃蝕】、【文字汲取】、【文字汲盾】與【染血誓約指環】使用
  const actualEnemyHpLost = Math.max(0, enemyHpBefore - Math.max(0, heroTarget.hp));
  const actualEnemyTotalDmg = report.toShield + actualEnemyHpLost;
  const enemyLostHp = actualEnemyHpLost > 0;
  let enemyShieldState = "none";
  if (enemyShieldBefore > 0 && heroTarget.shield === 0 && report.toShield > 0) {
    enemyShieldState = "shatter";
  } else if (report.toShield > 0 && !enemyLostHp && heroTarget.shield > 0) {
    enemyShieldState = "block";
  }

  // 決定本次普攻刀光樣式（第十四版統一規範：普通攻擊為左下➔右上 1倍白光；所有強化普攻一律為左上➔右下 2倍粗白芯紅/黃/綠光，跨類別疊加為雙色融合，雙蓄力疊加升級為 2.5倍粗）
  const hasChargeEnh = activeCharges.length > 0;
  const hasAtkEnh = !!(hero.turnBuff && (hero.turnBuff.applyBurn || defIgnoreRatio > 0 || hero.turnBuff.leechHpRatio > 0));
  const hasDefEnh = !!(hero.turnBuff && hero.turnBuff.leechShieldRatio > 0);

  let slashVariant = "slash-hit";
  const slashExtraClasses = [];
  if (hasChargeEnh && hasAtkEnh) {
    slashVariant = "slash-enh-green-red";
  } else if (hasChargeEnh && hasDefEnh) {
    slashVariant = "slash-enh-green-yellow";
  } else if (hasAtkEnh) {
    slashVariant = "slash-enh-red";
  } else if (hasDefEnh) {
    slashVariant = "slash-enh-yellow";
  } else if (hasChargeEnh) {
    slashVariant = "slash-enh-green";
  }
  if (activeCharges.length >= 2) {
    slashExtraClasses.push("slash-overload-25x");
  }

  const attackHit = !(gameMode === "dice" && dice === 0);
  if (window.AnimStage) window.AnimStage.playHeroSlash(attackHit);
  const slashP = enemyPanelSlashAnim(slashVariant, slashExtraClasses);
  await sleep(slashVariant === "slash-hit" ? 85 : 115);
  enemy.shield = heroTarget.shield;
  enemy.hp = heroTarget.hp;

  // 命中結算時消耗的 Buff（所有蓄力普攻 Buff ＋ 破綻洞悉，以及若失手未命中時的普攻附加 Buff）化為對應顏色光點飛走
  const flySpecsOnHit = [];
  if (activeCharges.length > 0) {
    flySpecsOnHit.push({ keyPrefix: "charge_", color: "#38d399" });
    hero.chargeBuffs = [];
  }
  if (defIgnoreRatio > 0) {
    flySpecsOnHit.push({ keyPrefix: "turn_flaw_insight", color: "#ff4d4d" });
    delete hero.turnBuff.defIgnoreRatio;
  }
  if (!attackHit && hero.turnBuff) {
    if (hero.turnBuff.applyBurn) {
      flySpecsOnHit.push({ keyPrefix: "turn_ink_flame", color: "#ff4d4d" });
      delete hero.turnBuff.applyBurn;
    }
    if (hero.turnBuff.leechHpRatio) {
      flySpecsOnHit.push({ keyPrefix: "turn_word_leech", color: "#ff4d4d" });
      delete hero.turnBuff.leechHpRatio;
    }
    if (hero.turnBuff.leechShieldRatio) {
      flySpecsOnHit.push({ keyPrefix: "turn_word_shield_leech", color: "#ffd23f" });
      delete hero.turnBuff.leechShieldRatio;
    }
  }
  const buffFlyP = flySpecsOnHit.length > 0 ? playSpecificBuffsFlyAwayAnim(flySpecsOnHit) : Promise.resolve();
  renderStatus();

  // 【破綻洞悉】命中時：敵人面板對應防禦數字閃紅光
  if (defIgnoreRatio > 0) {
    const $eDefCell = document.getElementById(isMag ? "enemy-stat-magDef" : "enemy-stat-physDef");
    if ($eDefCell) replayClass($eDefCell, "stat-flash-red");
  }

  logCombatReport(true, report.mainLine, report.formulaLine);
  const hitP = enemyHitAnim(enemyLostHp, enemyShieldState);
  await Promise.all([slashP, hitP, buffFlyP]);
  await sleep(260);

  // gemini_v1：普攻命中後結算前勇者飾品效果（染血誓約指環、紅心溫熱吊墜、梅花守護護符）
  if (attackHit && actualEnemyTotalDmg > 0 && hasAccessory("blood_oath_ring")) {
    const ringHeal = Math.max(1, Math.ceil(actualEnemyTotalDmg * 0.15));
    const beforeHp = hero.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + ringHeal);
    const actualHeal = hero.hp - beforeHp;
    if (actualHeal > 0) {
      log(`【染血誓約指環】發動：吸取實際造成傷害（${actualEnemyTotalDmg} 點）的 15%，回復 ${actualHeal} 點生命（目前生命 ${hero.hp} / ${hero.maxHp}）！`, "hit");
      triggerHeroHealVisual(actualHeal);
    }
    renderStatus();
  }
  if (heartRelicHeal > 0) {
    const beforeHp = hero.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + heartRelicHeal);
    const actualHeal = hero.hp - beforeHp;
    if (actualHeal > 0) {
      log(`【紅心溫熱吊墜】發動：抽到 ♥紅心，立即回復 ${actualHeal} 點生命（目前生命 ${hero.hp} / ${hero.maxHp}）！`, "hit");
      triggerHeroHealVisual(actualHeal);
    }
    renderStatus();
  }
  if (clubRelicTriggered) {
    addHeroSkillShield(5, true);
    let cdReducedCount = 0;
    if (hero.skills && hero.skillCooldowns) {
      hero.skills.forEach(sk => {
        if ((hero.skillCooldowns[sk.id] || 0) > 0) {
          hero.skillCooldowns[sk.id] = Math.max(0, hero.skillCooldowns[sk.id] - 1);
          if (hero.skillCooldowns[sk.id] === 0) {
            hero.justReadySkills[sk.id] = true;
          }
          cdReducedCount++;
        }
      });
    }
    const cdMsg = cdReducedCount > 0 ? "，且冷卻中技能冷卻額外 −1 回合" : "";
    log(`【梅花守護護符】發動：抽到 ♣梅花，獲得 +5 點黃色護盾（目前護盾 ${hero.shield}）${cdMsg}！`, "hit");
    renderStatus();
  }

  // 結算攻擊命中後的附加技能效果（墨焰燃蝕、文字汲取、文字汲盾），並讓對應 Buff 標籤化為光點飛走
  if (attackHit && hero.turnBuff) {
    if (hero.turnBuff.applyBurn) {
      const burnFlyP = playSpecificBuffsFlyAwayAnim([{ keyPrefix: "turn_ink_flame", color: "#ff4d4d" }]);
      delete hero.turnBuff.applyBurn;
      if (enemy.hp > 0 && actualEnemyTotalDmg > 0) {
        enemy.burnTurns = 3;
        const nextTickVal = Math.max(1, Math.floor(enemy.hp / 8));
        log(`【墨焰燃蝕】${enemy.name}被字元烈焰引燃，陷入【燃燒】狀態（每回合結束扣除 1/8 當前剩餘生命，無傷害上限［預計扣除 ${nextTickVal} 點］，持續 3 回合）！`, "hit");
        renderStatus();
        await Promise.all([burnFlyP, playEnemyFlameHitFx(1280)]);
      } else {
        if (enemy.hp > 0 && actualEnemyTotalDmg <= 0) {
          log(`【墨焰燃蝕】因本次攻擊未造成傷害，未能引燃${enemy.name}！`, "dim");
        }
        renderStatus();
        await burnFlyP;
      }
    }
    if (hero.turnBuff.leechHpRatio) {
      const leechRatio = hero.turnBuff.leechHpRatio;
      const leechFlyP = playSpecificBuffsFlyAwayAnim([{ keyPrefix: "turn_word_leech", color: "#ff4d4d" }]);
      delete hero.turnBuff.leechHpRatio;
      renderStatus();
      if (actualEnemyTotalDmg > 0) {
        const healAmt = Math.floor(actualEnemyTotalDmg * leechRatio);
        if (healAmt > 0) {
          const $hpTrack = document.getElementById("hero-hp-track") || $status;
          await Promise.all([leechFlyP, playParticlesBetween($enemyPanel, $hpTrack, "#38d399", 7, 840)]);
          const beforeHp = hero.hp;
          hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
          const actualHealed = hero.hp - beforeHp;
          log(`【文字汲取】勇者將本次攻擊實際造成的 ${actualEnemyTotalDmg} 點總傷害轉化為生機（50%），回復 ${actualHealed} 點生命（目前生命 ${hero.hp} / ${hero.maxHp}）！`, "hit");
          triggerHeroHealVisual(actualHealed);
        } else {
          await leechFlyP;
        }
      } else {
        await leechFlyP;
      }
    }
    if (hero.turnBuff.leechShieldRatio) {
      const shdRatio = hero.turnBuff.leechShieldRatio;
      const shdFlyP = playSpecificBuffsFlyAwayAnim([{ keyPrefix: "turn_word_shield_leech", color: "#ffd23f" }]);
      delete hero.turnBuff.leechShieldRatio;
      renderStatus();
      if (actualEnemyTotalDmg > 0) {
        const shdAmt = Math.floor(actualEnemyTotalDmg * shdRatio);
        if (shdAmt > 0) {
          const $shTrack = document.getElementById("hero-sh-track") || $status;
          await Promise.all([shdFlyP, playParticlesBetween($enemyPanel, $shTrack, "#ffd23f", 7, 840)]);
          addHeroSkillShield(shdAmt, true);
          log(`【文字汲盾】勇者將本次攻擊實際造成的 ${actualEnemyTotalDmg} 點總傷害轉化為屏障（40%），獲得 ${shdAmt} 點黃色護盾（目前護盾 ${hero.shield}）！`, "hit");
        } else {
          await shdFlyP;
        }
      } else {
        await shdFlyP;
      }
    }
  }

  await finishHeroTurnAndEnemyAct(attackHit);
}

// 勇者完成本回合行動（普攻或跳過攻擊技能）後的統一結算流程：燃燒扣血（1/8 當前剩餘生命，無傷害上限）➔ 階段判定 ➔ 技能 CD 遞減 ➔ 敵方行動
async function finishHeroTurnAndEnemyAct(didAttackAction) {
  if (!enemy) return;

  // 二階段：勇者第一次攻擊出手後的專屬劇情（文字消失效果 ＋ 同步寫入戰鬥對話框）
  if (didAttackAction && enemy.isPhase2Boss && !enemy.firstAttackDone) {
    enemy.firstAttackDone = true;
    const firstStrikeLine = typeof PHASE2_FIRST_STRIKE_TEXT !== "undefined"
      ? PHASE2_FIRST_STRIKE_TEXT
      : `${enemy.name}：「甚麼？！那把沒有文字化的舊劍裡，竟然還藏著前勇者那混蛋的殘魂？！死後竟敢還來礙事！！！」`;
    log(firstStrikeLine, "text-curse");
    await playStorySequence([firstStrikeLine]);
  }

  if (enemy.hp <= 0) { await winBattle(); return; }

  // 結算敵方身上的【燃燒】持續傷害（每回合結束自動扣除目標當前剩餘生命值的 1/8 真實傷害，無傷害上限；二階段未露真名前受 67 點鎖血保護）
  if (enemy.burnTurns && enemy.burnTurns > 0 && enemy.hp > 0) {
    const burnBeforeHp = enemy.hp;
    const burnDmg = Math.max(1, Math.floor(enemy.hp / 8));
    const lockHp = (typeof PHASE2_BOSS_HALF_HP_LOCK !== "undefined") ? PHASE2_BOSS_HALF_HP_LOCK : 67;
    let burnLockedByBarrier = false;
    if (enemy.isPhase2Boss && !enemy.halfHpTriggered && (enemy.hp - burnDmg) < lockHp) {
      enemy.hp = lockHp;
      burnLockedByBarrier = true;
    } else {
      enemy.hp = Math.max(0, enemy.hp - burnDmg);
    }
    const actualBurnDmg = Math.max(0, burnBeforeHp - enemy.hp);
    enemy.burnTurns--;
    renderStatus();
    const burnLockNote = burnLockedByBarrier ? `；亂碼障壁鎖血 ${lockHp}，溢出傷害被吸收` : "";
    log(`【燃燒】字元烈焰持續灼燒${enemy.name}（扣除 1/8 當前生命），造成 ${actualBurnDmg} 點真實傷害（剩餘持續 ${enemy.burnTurns} 回合${burnLockNote}）！`, "hit");
    await Promise.all([playEnemyFlameHitFx(1280), enemyHitAnim(true, "none")]);
    await sleep(220);
    if (enemy.hp <= 0) { await winBattle(); return; }
  }

  // 一階段魔王半血掙扎加劇（首次進入半血時保底於緊接之敵方回合觸發意識掙扎演出，並將後續每回合機率提升至 30%）
  if (enemy.isBoss && !enemy.halfHpTriggered && enemy.hp <= enemy.maxHp * BOSS_STRUGGLE_HP_RATIO) {
    enemy.halfHpTriggered = true;
    enemy.forceNextStruggle = true;
  }

  // 二階段半血（HP <= 67）斬碎亂碼障壁、亂碼遮罩向下掉落消失、揭露真名「文字.沙坦」、進入狂暴狀態並為勇者附加 30% 眩暈精神污染
  const halfLockVal = (typeof PHASE2_BOSS_HALF_HP_LOCK !== "undefined") ? PHASE2_BOSS_HALF_HP_LOCK : Math.floor(enemy.maxHp * PHASE2_BOSS_RAGE_HP_RATIO);
  if (enemy.isPhase2Boss && !enemy.halfHpTriggered && enemy.hp <= halfLockVal) {
    enemy.halfHpTriggered = true;
    enemy.firstAttackDone = true;
    await playGarbledCoverDropAnim();
    triggerRageCrimsonFlash();
    if (window.AnimStage) window.AnimStage.triggerBoss2Awaken();
    enemy.name = enemy.trueName || PHASE2_BOSS_TRUE_NAME;
    enemy.typeLabel = "真魔王";
    enemy.inRage = true;
    hero.trueNameStunActive = true;
    enemy.physAtk = Math.floor(enemy.baseMirrorPhysAtk * PHASE2_BOSS_RAGE_MULT);
    enemy.magAtk = Math.floor(enemy.baseMirrorMagAtk * PHASE2_BOSS_RAGE_MULT);
    enemy.shield += PHASE2_BOSS_RAGE_SHIELD;
    enemy.maxShield = Math.max(enemy.maxShield, enemy.shield);
    if ($battleDrawerTitle) {
      $battleDrawerTitle.innerHTML = colorize(`與 ${escapeHtml(enemy.name)} 的戰鬥`);
    }
    const halfHpLines = (typeof PHASE2_HALF_HP_TEXTS !== "undefined" && PHASE2_HALF_HP_TEXTS.length > 0)
      ? PHASE2_HALF_HP_TEXTS
      : [
          "致命的劍光斬在@$+%^&¥身上，卻被一層扭曲的亂碼屏障硬生生擋在半途——只要它的真名還隱藏在亂碼之下，世上就沒有任何力量能將它徹底抹殺！",
          "剎那間，【勇者之劍】中的殘魂與勇者的意志產生共鳴，金光硬生生撕裂了外層的亂碼屏障，扯出了刻在核心上的血紅真名——「文字.沙坦」！",
          "勇者看著那四個字元，心中瞬間明瞭：在文字構築的世界裡，一旦看穿了它的真名「文字.沙坦」，它就不再是無形的詛咒，而是能夠被一劍抹除的文字！",
          "文字.沙坦：「竟然被你看見了我的真名……那麼你就非死不可了！！」",
          "文字.沙坦徹底撕下偽裝進入狂暴狀態，周身湧起漆黑的原典黑盾，殺意暴漲！",
        ];
    halfHpLines.forEach((line, idx) => {
      log(line, idx < 2 ? "big" : (idx === 2 ? "hit" : "text-curse"));
    });
    log(`【狂暴】${enemy.name}物理與魔法攻擊力提升為 ${PHASE2_BOSS_RAGE_MULT} 倍（物攻 ${enemy.physAtk}／魔攻 ${enemy.magAtk}），重鑄了 ${PHASE2_BOSS_RAGE_SHIELD} 點原典黑盾，且真名精神污染使勇者每回合有 30% 機率陷入天旋地轉！`, "text-curse");
    renderStatus();
    const $eTitleEl = document.getElementById("enemy-panel-title");
    if ($eTitleEl) {
      replayClass($eTitleEl, "true-name-shatter-reveal");
    }
    await playStorySequence(halfHpLines);
  }

  // 完整冷卻間隔回合制：遞減「非本回合剛施放」之技能冷卻時間（若由 1 歸 0 則標記下回合微光提醒）
  if (hero && hero.skills) {
    hero.skills.forEach(sk => {
      if (sk.id !== hero.usedSkillThisTurn && (hero.skillCooldowns[sk.id] || 0) > 0) {
        hero.skillCooldowns[sk.id]--;
        if (hero.skillCooldowns[sk.id] === 0) {
          hero.justReadySkills[sk.id] = true;
        }
      }
    });
  }

  await enemyAttack();
  if (!enemy || hero.hp <= 0 || enemy.hp <= 0) return;

  // 渾沌怪與一階段魔王每回合結束後動態切換排斥弱點（二階段不減防）
  if (enemy.type === "chaos" && !enemy.isPhase2Boss) {
    refreshChaosWeakness(true);
  }
  await beginHeroTurn();
}

// 回合結束清理本回合持續型 Buff（全神蓄勢 30% 免傷、護盾反震、晶化壁壘），並讓對應 Buff 標籤化為光點飛走
async function consumeEndOfTurnHeroBuffs() {
  if (!hero || !hero.turnBuff) return;
  const flySpecs = [];
  if (hero.turnBuff.dmgReduceRatio && hero.turnBuff.dmgReduceRatio > 0) {
    flySpecs.push({ keyPrefix: "turn_dmg_reduce", color: "#38d399" });
    delete hero.turnBuff.dmgReduceRatio;
  }
  if (hero.turnBuff.reflectActive) {
    flySpecs.push({ keyPrefix: "turn_reflect", color: "#ffd23f" });
    delete hero.turnBuff.reflectActive;
  }
  if (hero.turnBuff.crystalWall) {
    flySpecs.push({ keyPrefix: "turn_crystal_wall", color: "#ffd23f" });
    delete hero.turnBuff.crystalWall;
  }
  if ($dialogueStage) {
    $dialogueStage.classList.remove("crystal-wall-active", "charge-dmg-reduce-active");
  }
  if ($status) {
    $status.classList.remove("status-dmg-reduce-active", "status-dmg-reduce-hit");
  }
  if (flySpecs.length > 0) {
    const flyP = playSpecificBuffsFlyAwayAnim(flySpecs);
    renderStatus();
    await flyP;
  } else {
    renderStatus();
  }
}

async function enemyAttack() {
  // 一階段魔王掙扎判定（初期 15%，半血以下 30%，首次達半血保底觸發；隨機 4 句求救低語＋結果 A/B 文字消失效果）
  let berserkBonus = 0;
  if (enemy.isBoss) {
    const struggleChance = (enemy.hp <= enemy.maxHp * BOSS_STRUGGLE_HP_RATIO)
      ? BOSS_STRUGGLE_CHANCE_LOW_HP
      : BOSS_STRUGGLE_CHANCE_BASE;
    const shouldStruggle = enemy.forceNextStruggle || (Math.random() < struggleChance);
    enemy.forceNextStruggle = false;
    if (shouldStruggle) {
      const whisperPool = (typeof BOSS_STRUGGLE_WHISPERS !== "undefined" && BOSS_STRUGGLE_WHISPERS.length > 0)
        ? BOSS_STRUGGLE_WHISPERS
        : [BOSS_STRUGGLE_TEXT];
      const whisperLine = randomPick(whisperPool);
      log(whisperLine, "text-curse");
      if (Math.random() < 0.5) {
        enemy.hp = Math.max(0, enemy.hp - BOSS_STRUGGLE_SELF_DMG);
        if (window.AnimStage) await window.AnimStage.playBossSelfStab();
        log(`${BOSS_STRUGGLE_SELF_HIT_TEXT}（${enemy.name}生命 −${BOSS_STRUGGLE_SELF_DMG}，目前生命 ${enemy.hp} / ${enemy.maxHp}）`, "text-curse");
        renderStatus();
        await playStorySequence([whisperLine, BOSS_STRUGGLE_SELF_HIT_TEXT]);
        await consumeEndOfTurnHeroBuffs();
        if (enemy.hp <= 0) await winBattle();
        return;
      } else {
        berserkBonus = BOSS_STRUGGLE_BERSERK_ATK;
        log(`${BOSS_STRUGGLE_BERSERK_TEXT}（本回合${enemy.name}攻擊力臨時 +${BOSS_STRUGGLE_BERSERK_ATK}！）`, "text-curse");
        await playStorySequence([whisperLine, BOSS_STRUGGLE_BERSERK_TEXT]);
      }
    }
  }

  const s = calcStats(HERO_BASE, hero.equip, true);
  let atkType = "phys";
  if (enemy.type === "mag") {
    atkType = "mag";
  } else if (enemy.type === "chaos") {
    atkType = Math.random() < 0.5 ? "phys" : "mag";
  }

  const isMag = atkType === "mag";
  const atkVal = (isMag ? enemy.magAtk : enemy.physAtk) + berserkBonus;
  const defVal = isMag ? s.magDef : s.physDef;
  const rollWord = gameMode === "poker" ? "撲克" : "骰子";
  const labelNote = isMag
    ? `魔法攻擊 ${atkVal} + ${rollWord} − 勇者魔防 ${defVal}`
    : `物理攻擊 ${atkVal} + ${rollWord} − 勇者物防 ${defVal}`;

  let dice, drawnCard = null;
  if (gameMode === "poker") {
    drawnCard = drawPokerCard();
    lastDrawnCard = drawnCard;
    dice = drawnCard.value;
    const enemyPokerPrompt = buildPokerSpecialPrompt(atkType, drawnCard);
    await rollPokerAnim(enemy.name, ENEMY_COLORS[enemy.name], drawnCard, labelNote, enemyPokerPrompt);
  } else {
    dice = rollD20();
    await rollDiceAnim(enemy.name, ENEMY_COLORS[enemy.name], dice, labelNote);
  }

  const heroShieldBefore = hero.shield;
  const yellowShieldBefore = Math.max(0, Math.min(heroShieldBefore, hero.skillShield || 0));
  const target = { shield: hero.shield, hp: hero.hp };
  const hpBefore = hero.hp;
  const targetDmgReduceRatio = (hero.turnBuff && hero.turnBuff.dmgReduceRatio) ? hero.turnBuff.dmgReduceRatio : 0;
  const targetCrystalWall = !!(hero.turnBuff && hero.turnBuff.crystalWall);
  const extraEnemyTags = [];
  if (targetDmgReduceRatio > 0) {
    extraEnemyTags.push(`全神蓄勢：減傷${Math.round(targetDmgReduceRatio * 100)}%`);
  }

  const enemyDidHit = !(gameMode === "dice" && dice === 0);
  if (window.AnimStage) window.AnimStage.playEnemyAttack(enemyDidHit);
  const report = dealDamage(enemy.name, atkType, atkVal, defVal, target, dice, drawnCard, {
    targetDmgReduceRatio,
    targetCrystalWall,
    extraTags: extraEnemyTags,
  });

  // 檢查是否觸發神聖誓約【勇者之劍】殘魂免疫致命傷（方案 B：最多 2 次，鎖 1 血並重鑄滿額護盾，每次倍率下降 0.15）
  const acc = getHeroSword();
  if (target.hp <= 0 && acc && acc.isHeroSword && acc.blocksLeft > 0) {
    acc.blocksLeft--;
    acc.atkMult = Math.max(1.0, Math.round((acc.atkMult - HERO_SWORD_BLOCK_DECAY) * 100) / 100);
    hero.shield = calcStats(HERO_BASE, hero.equip, true).shield;
    hero.skillShield = 0;
    hero.maxBattleShield = Math.max(hero.maxBattleShield || 0, hero.shield);
    hero.hp = 1; // 保留 1 點生命（鎖 1 血並重鑄護盾）
    logCombatReport(false, report.mainLine, report.formulaLine);
    renderStatus();

    // 觸發「受到攻擊後生命值沒有減少」的視覺特效（面板周圍閃金光）
    await heroHitAnim(false);
    await consumeEndOfTurnHeroBuffs();

    // 畫面變暗並在中心顯示文字消失效果（同步寫入戰鬥對話框；第 2 次擋死依魔王當下名稱動態防劇透）
    if (acc.blocksLeft > 0) {
      const b1Lines = (typeof HERO_SWORD_BLOCK1_TEXTS !== "undefined" && HERO_SWORD_BLOCK1_TEXTS.length > 0)
        ? HERO_SWORD_BLOCK1_TEXTS
        : [HERO_SWORD_BLOCK_TEXT];
      for (const line of b1Lines) {
        log(line, "hit");
      }
      log(`（【勇者之劍】攻擊倍率降至 ×${acc.atkMult}，勇者保留 1 點生命並重鑄滿額護盾）`, "hit");
      renderStatus();
      await playStorySequence(b1Lines);
    } else {
      const baseB2 = (typeof HERO_SWORD_BLOCK2_TEXTS !== "undefined" && HERO_SWORD_BLOCK2_TEXTS.length > 0)
        ? HERO_SWORD_BLOCK2_TEXTS
        : [HERO_SWORD_BLOCK_TEXT, HERO_SWORD_VANISH_TEXT];
      const tauntSuffix = typeof HERO_SWORD_BLOCK2_TAUNT_SUFFIX !== "undefined"
        ? HERO_SWORD_BLOCK2_TAUNT_SUFFIX
        : "：「那礙事的亡魂終於徹底消散了，看你這具殘破的血肉還有甚麼手段抵擋我！」";
      const tauntLine = `${enemy.name}${tauntSuffix}`;
      const b2Lines = [...baseB2, tauntLine];
      for (const line of baseB2) {
        log(line, "hit");
      }
      log(`（【勇者之劍】攻擊倍率降至 ×${acc.atkMult}，勇者保留 1 點生命並重鑄滿額護盾）`, "hit");
      log(tauntLine, "text-curse");
      renderStatus();
      await playStorySequence(b2Lines);
    }
    return;
  }

  // 優先扣除最外層（右側）的黃色技能護盾，黃色護盾扣完才扣原本的藍色護盾
  const yellowUsed = Math.min(yellowShieldBefore, report.toShield);
  hero.skillShield = Math.max(0, yellowShieldBefore - yellowUsed);

  logCombatReport(false, report.mainLine, report.formulaLine);
  hero.shield = target.shield;
  hero.hp = target.hp;

  // 二階段前半血【亂碼侵蝕】吸血機制（目前依 config.js 的 PHASE2_BOSS_LIFESTEAL 參數控制，預設為 0 停用）
  if (enemy && enemy.isPhase2Boss && !enemy.inRage && report.toHp > 0 && hero.hp > 0) {
    const beforeEnemyHp = enemy.hp;
    enemy.hp = Math.min(enemy.maxHp, enemy.hp + PHASE2_BOSS_LIFESTEAL);
    const healedEnemy = enemy.hp - beforeEnemyHp;
    if (healedEnemy > 0) {
      log(`【亂碼侵蝕】${enemy.name}吞噬了飛濺的血肉文字，回復 ${healedEnemy} 點生命（目前生命 ${enemy.hp} / ${enemy.maxHp}）！`, "text-curse");
    }
  }

  renderStatus();

  const heroLostHp = hero.hp < hpBefore;
  let heroShieldState = "none";
  if (targetCrystalWall) {
    // 【晶化壁壘】：護盾擊碎時播放黃盾碎裂特效，未碎則播放黃色護盾網格光效
    heroShieldState = (heroShieldBefore > 0 && hero.shield === 0 && report.toShield > 0) ? "shatter-yellow" : "block-yellow";
  } else if (heroShieldBefore > 0 && hero.shield === 0 && report.toShield > 0) {
    heroShieldState = (yellowUsed > 0) ? "shatter-yellow" : "shatter";
  } else if (yellowShieldBefore > 0 && hero.skillShield === 0 && yellowUsed > 0 && !heroLostHp) {
    heroShieldState = "shatter-yellow";
  } else if (report.toShield > 0 && !heroLostHp && hero.shield > 0) {
    heroShieldState = (yellowUsed > 0) ? "block-yellow" : "block";
  }

  // 若處於【全神蓄勢】免傷 30% 保護中，受擊瞬間勇者數值面板（#status）上的綠色六角防護網格同步閃耀
  if (targetDmgReduceRatio > 0 && $status) {
    $status.classList.add("status-dmg-reduce-hit");
  }

  // 檢查是否於受擊同時觸發【護盾反震】黃色圓形波紋（與對話框閃紅光／金光／藍光／黃光完全同步）
  const canReflect = !!(
    enemy &&
    enemy.hp > 0 &&
    hero.hp > 0 &&
    hero.turnBuff &&
    hero.turnBuff.reflectActive &&
    (report.toShield > 0 || report.toHp > 0)
  );
  const reflectDmg = canReflect ? Math.floor(report.toShield * 1.0 + report.toHp * 0.8) : 0;

  if (reflectDmg > 0) {
    const eShieldBefore = enemy.shield;
    const eHpBefore = enemy.hp;
    const eShdHit = Math.min(enemy.shield, reflectDmg);
    const eHpHit = reflectDmg - eShdHit;

    await Promise.all([
      heroHitAnim(heroLostHp, heroShieldState),
      playReflectWaveAnim(async () => {
        enemy.shield -= eShdHit;
        const lockHp = (typeof PHASE2_BOSS_HALF_HP_LOCK !== "undefined") ? PHASE2_BOSS_HALF_HP_LOCK : 67;
        let reflectLockedByBarrier = false;
        if (enemy.isPhase2Boss && !enemy.halfHpTriggered && (enemy.hp - eHpHit) < lockHp) {
          enemy.hp = lockHp;
          reflectLockedByBarrier = true;
        } else {
          enemy.hp -= eHpHit;
        }
        renderStatus();

        const parts = [];
        if (eShdHit > 0) parts.push(`護盾 −${eShdHit}`);
        if (eHpHit > 0) parts.push(`生命 −${eHpHit}`);
        const reflectLockSuffix = reflectLockedByBarrier ? `；亂碼障壁鎖血 ${lockHp}，溢出傷害被吸收` : "";
        logCombatReport(
          true,
          `勇者觸發【護盾反震】 ➔ 反擊造成 ${reflectDmg} 點傷害！（${parts.join("，")}${reflectLockSuffix}）`,
          `護盾受傷 ${report.toShield} × 1 + 生命受傷 ${report.toHp} × 0.8 = ${reflectDmg} 反擊傷害`
        );
        let eShdState = "none";
        if (eShieldBefore > 0 && enemy.shield === 0 && eShdHit > 0) {
          eShdState = "shatter";
        } else if (eShdHit > 0 && enemy.hp === eHpBefore && enemy.shield > 0) {
          eShdState = "block";
        }
        await enemyHitAnim(enemy.hp < eHpBefore, eShdState);
      }),
    ]);

    await consumeEndOfTurnHeroBuffs();

    await sleep(180);
    if (enemy && enemy.hp <= 0) {
      await winBattle();
      return;
    }
    // 若反震傷害把二階段魔王打到半血鎖血門檻 67 點，立即觸發半血揭露真名
    const lockHpCheck = (typeof PHASE2_BOSS_HALF_HP_LOCK !== "undefined") ? PHASE2_BOSS_HALF_HP_LOCK : 67;
    if (enemy && enemy.isPhase2Boss && !enemy.halfHpTriggered && enemy.hp <= lockHpCheck) {
      enemy.halfHpTriggered = true;
      enemy.firstAttackDone = true;
      await playGarbledCoverDropAnim();
      triggerRageCrimsonFlash();
      if (window.AnimStage) window.AnimStage.triggerBoss2Awaken();
      enemy.name = enemy.trueName || PHASE2_BOSS_TRUE_NAME;
      enemy.typeLabel = "真魔王";
      enemy.inRage = true;
      hero.trueNameStunActive = true;
      enemy.physAtk = Math.floor(enemy.baseMirrorPhysAtk * PHASE2_BOSS_RAGE_MULT);
      enemy.magAtk = Math.floor(enemy.baseMirrorMagAtk * PHASE2_BOSS_RAGE_MULT);
      enemy.shield += PHASE2_BOSS_RAGE_SHIELD;
      enemy.maxShield = Math.max(enemy.maxShield, enemy.shield);
      if ($battleDrawerTitle) {
        $battleDrawerTitle.innerHTML = colorize(`與 ${escapeHtml(enemy.name)} 的戰鬥`);
      }
      const halfHpLines = (typeof PHASE2_HALF_HP_TEXTS !== "undefined" && PHASE2_HALF_HP_TEXTS.length > 0)
        ? PHASE2_HALF_HP_TEXTS
        : [];
      halfHpLines.forEach((line, idx) => {
        log(line, idx < 2 ? "big" : (idx === 2 ? "hit" : "text-curse"));
      });
      log(`【狂暴】${enemy.name}物理與魔法攻擊力提升為 ${PHASE2_BOSS_RAGE_MULT} 倍（物攻 ${enemy.physAtk}／魔攻 ${enemy.magAtk}），重鑄了 ${PHASE2_BOSS_RAGE_SHIELD} 點原典黑盾，且真名精神污染使勇者每回合有 30% 機率陷入天旋地轉！`, "text-curse");
      renderStatus();
      const $eTitleEl = document.getElementById("enemy-panel-title");
      if ($eTitleEl) replayClass($eTitleEl, "true-name-shatter-reveal");
      await playStorySequence(halfHpLines);
    }
    return;
  }

  await heroHitAnim(heroLostHp, heroShieldState);

  if (hero.hp <= 0) {
    if ($status) $status.classList.remove("status-dmg-reduce-active", "status-dmg-reduce-hit");
    loseGame();
    return;
  }

  await consumeEndOfTurnHeroBuffs();
}

async function winBattle() {
  setChoices([]);
  if (window.AnimStage) window.AnimStage.playEnemyDefeat();

  // 一階段魔王被擊敗：收回戰鬥拉簾並進入前代勇者真相過場（第十六版 v16）
  if (enemy.isBoss) {
    await closeBattleDrawerAnim();
    enemy = null;
    renderStatus();

    // 隱藏彩蛋：全程未穿戴任何文字裝備（完全徒手／初始狀態，共 5 句文字消失效果）
    if (isCompletelyUnarmed()) {
      clearAutoSave();
      latestSafeSnapshot = null;
      isAtSafeCheckpoint = false;
      log("【隱藏彩蛋】你全程沒有借助任何文字裝備的力量，以純粹的血肉之軀擊倒了文字魔王，揭開了他是前代勇者的真相！", "big");
      for (const line of UNARMED_EGG_TEXTS) {
        log(line, "hit");
      }
      await playStorySequence(UNARMED_EGG_TEXTS);
      if (window.AnimStage) window.AnimStage.playHeroVictory();
      log("【特殊完勝結局：純粹血肉之奇蹟】你連精神世界的心魔都無從誕生，徹底粉碎了文字魔王的詛咒！", "big");
      setChoices([
        { label: "再玩一次", action: showReplayModeChoices },
        { label: "返回標題畫面", action: goTitle },
      ]);
      return;
    }

    // 正常路線：文字魔王倒下後，勇者發現其身分為「前代勇者」，獲得【勇者之劍】（與一般飾品獨立共存，共 8 句文字消失效果）
    const swordItem = { ...HERO_SWORD_ITEM };
    hero.equip.heroSword = swordItem;
    const healGain = Math.max(1, Math.floor(hero.maxHp * HERO_SWORD_HEAL_RATIO));
    const beforeHp = hero.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + healGain);
    const actualHealed = hero.hp - beforeHp;
    const clearLines = (hero.skills && hero.skills.length > 0)
      ? PHASE1_CLEAR_TEXTS
      : (typeof PHASE1_CLEAR_TEXTS_NO_SKILL !== "undefined" ? PHASE1_CLEAR_TEXTS_NO_SKILL : PHASE1_CLEAR_TEXTS);
    sep();
    for (let i = 0; i < clearLines.length; i++) {
      log(clearLines[i], i === 0 ? "big" : "text-curse");
      if (i === 3) {
        log(`你獲得了前勇者的遺物飾品：【${swordItem.name}】（${swordItem.desc}）！勇者生命回復 ${actualHealed} 點（目前生命 ${hero.hp} / ${hero.maxHp}）！`, "hit");
      }
    }
    renderStatus();
    triggerHeroHealVisual(actualHealed);

    await playStorySequence(clearLines);

    sep();
    log(`── 意識墜入精神世界，${PHASE2_BOSS_HIDDEN_NAME}降臨！`, "big");
    await bossAppearAnim();
    await startBattle(PHASE2_BOSS);
    return;
  }

  // 二階段（文字.沙坦）被擊敗：收回戰鬥拉簾、清空頂部字印徽章、先播放「文字.沙坦」真名裂痕崩解灰燼動畫，再依【勇者之劍】是否仍有剩餘殘魂播放對應勝利結局文字消失動畫
  if (enemy.isPhase2Boss) {
    clearAutoSave();
    latestSafeSnapshot = null;
    isAtSafeCheckpoint = false;
    await closeBattleDrawerAnim();
    enemy = null;
    hero.trueNameStunActive = false;
    hero.wordSealCleared = true;
    renderStatus();
    sep();
    const swordObj = getHeroSword();
    const hasRemainingSoul = !!(swordObj && swordObj.isHeroSword && swordObj.blocksLeft > 0);
    const victoryLines = (hasRemainingSoul && typeof PHASE2_VICTORY_WITH_SOUL_TEXTS !== "undefined")
      ? PHASE2_VICTORY_WITH_SOUL_TEXTS
      : PHASE2_VICTORY_TEXTS;
    for (const line of victoryLines) {
      log(line, "big");
    }
    await playTrueNameCollapseAnim(PHASE2_BOSS_TRUE_NAME);
    await playStorySequence(victoryLines, DEFEAT_DARKNESS, true, { alreadyDark: true });
    if (window.AnimStage) window.AnimStage.playHeroVictory();
    log(`【勝利結局：血肉重鑄】你成功擊潰真魔王「${PHASE2_BOSS_TRUE_NAME}」，奪回血肉之身並拯救了村落！`, "big");
    setChoices([
      { label: "再玩一次", action: showReplayModeChoices },
      { label: "返回標題畫面", action: goTitle },
    ]);
    return;
  }

  // 常規小怪擊敗：保留敵人面板在 0 HP 狀態讓玩家看清血條歸零與白色殘影，先播放全螢幕黃字文字消失轉場（2.2秒），結束後回到戰鬥框顯示「繼續前進」按鈕
  const defeatedEnemy = enemy;
  const isNarrowVictory = hero.hp < (hero.maxHp * 0.25);
  const defeatMsg = isNarrowVictory ? `險勝${defeatedEnemy.name}….` : `打敗${defeatedEnemy.name}了`;

  await playFadeOutTextScreen(defeatMsg, "#ffd23f", false, 2200);

  if ($battleLog) {
    const vDiv = document.createElement("div");
    vDiv.className = "combat-report victory-report";
    vDiv.innerHTML = `<div class="line-main" style="color: #ffd23f; font-weight: bold; font-size: 15px;">${escapeHtml(defeatMsg)}</div>`;
    $battleLog.appendChild(vDiv);
    $battleLog.scrollTop = $battleLog.scrollHeight;
  }

  setChoices([
    {
      label: "繼續前進",
      action: async () => {
        setChoices([]);
        enemy = null;
        renderStatus();
        await closeBattleDrawerAnim();
        log(defeatMsg, "big");
        const drop = randomPick(defeatedEnemy.items);
        log(`${defeatedEnemy.name}掉落了一件${SLOT_NAME[drop.slot]}：${itemText(drop)}。`);
        const afterDrop = () => {
          const chaosChance = (typeof CHAOS_ACCESSORY_DROP_CHANCE !== "undefined") ? CHAOS_ACCESSORY_DROP_CHANCE : 0.15;
          const bonusPool = getAvailableAccessoryPool();
          if (defeatedEnemy.type === "chaos" && bonusPool.length > 0 && Math.random() < chaosChance) {
            offerSingleAccessory(randomPick(bonusPool), `擊敗渾沌怪「${defeatedEnemy.name}」後`, advanceAfterEvent);
          } else {
            advanceAfterEvent();
          }
        };
        offerItem(drop, afterDrop);
      }
    }
  ]);
}

function loseGame() {
  gameOver = true;
  clearAutoSave();
  latestSafeSnapshot = null;
  isAtSafeCheckpoint = false;
  hero.hp = 0;
  const wasPhase2 = !!(enemy && enemy.isPhase2Boss);
  const wasPhase1Boss = !!(enemy && enemy.isBoss);
  const killerName = enemy ? enemy.name : "魔王";
  if (wasPhase2) {
    const p2DefeatLines = PHASE2_DEFEAT_TEXTS.map((line, idx) =>
      (idx === 0 && killerName !== PHASE2_BOSS_TRUE_NAME)
        ? line.replace(PHASE2_BOSS_TRUE_NAME, killerName)
        : line
    );
    for (const line of p2DefeatLines) {
      log(line, "text-curse");
    }
    log("【敗北結局：文字魔王】你的意識被徹底吞噬，肉身化為冰冷文字，成為王座上靜候下一位挑戰者的新任文字魔王……", "text-curse");
    enemy = null;
    renderStatus();
    setChoices([]);
    playDefeatText(p2DefeatLines);
    return;
  }
  if (wasPhase1Boss) {
    const p1DefeatLines = (typeof PHASE1_DEFEAT_TEXTS !== "undefined" && PHASE1_DEFEAT_TEXTS.length > 0)
      ? PHASE1_DEFEAT_TEXTS
      : [`勇者倒下了……被${killerName}擊敗，意識逐漸被冰冷的文字吞噬。而魔王坐回了他的王座，平靜得像甚麼也沒發生過.....`];
    for (const line of p1DefeatLines) {
      log(line, "text-curse");
    }
    log("【遊戲結束】止步於第 6 層【文字聖殿】。", "big");
    enemy = null;
    renderStatus();
    setChoices([]);
    playDefeatText(p1DefeatLines);
    return;
  }
  const eqCount = countTextEquipPieces(hero ? hero.equip : null);
  const normalDefeatLines = (eqCount === 0 && typeof NORMAL_DEFEAT_UNARMED_TEXTS !== "undefined" && NORMAL_DEFEAT_UNARMED_TEXTS.length > 0)
    ? NORMAL_DEFEAT_UNARMED_TEXTS
    : ((typeof NORMAL_DEFEAT_EQUIPPED_TEXTS !== "undefined" && NORMAL_DEFEAT_EQUIPPED_TEXTS.length > 0)
        ? NORMAL_DEFEAT_EQUIPPED_TEXTS
        : [`勇者倒下了……被${killerName}擊敗，意識逐漸被冰冷的文字吞噬。`]);
  for (const line of normalDefeatLines) {
    log(line, "text-curse");
  }
  log(`【遊戲結束】止步於第 ${floor} 層第 ${round} 回合。`, "big");
  enemy = null;
  renderStatus();
  setChoices([]);
  playDefeatText(normalDefeatLines);
}

/* =========================================================
   標題畫面、介紹畫面與轉場
   ========================================================= */
const $title = document.getElementById("title-screen");
const $intro = document.getElementById("intro-screen");
const $compendium = document.getElementById("compendium-screen");
const $game = document.getElementById("game");
const $fade = document.getElementById("fade");
let transitioning = false;

document.documentElement.style.setProperty("--fade-ms", FADE_MS + "ms");
document.documentElement.style.setProperty("--sword-ms", SWORD_MS + "ms");
document.documentElement.style.setProperty("--boss-ms", BOSS_APPEAR_MS + "ms");
document.documentElement.style.setProperty("--boss-from", BOSS_SCALE_FROM);
document.documentElement.style.setProperty("--boss-to", BOSS_SCALE_TO);
document.documentElement.style.setProperty("--hit-ms", HIT_MS + "ms");
document.documentElement.style.setProperty("--gold", GOLD_GLOW);
document.documentElement.style.setProperty("--red", RED_GLOW);
document.documentElement.style.setProperty("--scan-ms", SCAN_MS + "ms");
document.documentElement.style.setProperty("--battle-intro-ms", BATTLE_INTRO_MS + "ms");
document.documentElement.style.setProperty("--battle-drawer-ms", BATTLE_DRAWER_MS + "ms");
document.getElementById("title-logo").textContent = TITLE_TEXT;
document.getElementById("title-sub").textContent = TITLE_SUB;
document.getElementById("intro-box").innerHTML = colorize(
  "<h2>【遊戲背景】</h2>" + INTRO_STORY.map(t => `<p>${t}</p>`).join("") +
  "<h2>【基本玩法】</h2><ul>" + INTRO_RULES.map(t => `<li>${t}</li>`).join("") + "</ul>"
);

function showScreen(target, beforeShow) {
  if (target !== $game) {
    updateEndgameStageBackground(true);
  }
  if (transitioning) return;
  transitioning = true;
  $fade.classList.add("on");
  setTimeout(() => {
    [$title, $intro, $compendium, $game].filter(Boolean).forEach(el => el.classList.add("hidden"));
    if (beforeShow) beforeShow();
    if (target === $title && typeof refreshTitleContinueButton === "function") {
      refreshTitleContinueButton();
    }
    target.classList.remove("hidden");
    target.classList.remove("enter");
    void target.offsetWidth;
    target.classList.add("enter");
    $fade.classList.remove("on");
    setTimeout(() => { transitioning = false; }, FADE_MS);
  }, Math.max(FADE_MS, SCAN_MS));
}

const $titleMainMenu = document.getElementById("title-main-menu");
const $titleModeMenu = document.getElementById("title-mode-menu");

function resetTitleMenu() {
  if ($titleMainMenu && $titleModeMenu) {
    $titleMainMenu.classList.remove("hidden");
    $titleModeMenu.classList.add("hidden");
  }
  if (typeof refreshTitleContinueButton === "function") {
    refreshTitleContinueButton();
  }
}

function openTitleModeSelect() {
  if ($titleMainMenu && $titleModeMenu) {
    $titleMainMenu.classList.add("hidden");
    $titleModeMenu.classList.remove("hidden");
  }
}

// 通關後按下「再玩一次」時，顯示兩個模式按鈕供玩家選擇
function showReplayModeChoices() {
  log(MODE_PROMPT_TEXT, "big");
  setChoices([
    { label: MODE_DICE_BTN_TEXT, action: () => { newGame("dice"); playStartText(); } },
    { label: MODE_POKER_BTN_TEXT, action: () => { newGame("poker"); playStartText(); } },
    { label: "返回標題畫面", action: goTitle },
  ]);
}

function goTitle() {
  runSessionId++;
  showScreen($title, resetTitleMenu);
}
function goIntro() { showScreen($intro, () => { document.getElementById("intro-box").scrollTop = 0; }); }
function goGameWithMode(selectedMode) {
  showScreen($game, () => {
    resetTitleMenu();
    newGame(selectedMode);
    playStartText();
  });
}

// 標題畫面按下「開始遊戲」：展開【骰子模式】與【撲克模式】兩個按鈕
document.getElementById("btn-start").onclick = openTitleModeSelect;
document.getElementById("btn-mode-dice").onclick = () => goGameWithMode("dice");
document.getElementById("btn-mode-poker").onclick = () => goGameWithMode("poker");
document.getElementById("btn-mode-back").onclick = resetTitleMenu;

document.getElementById("btn-intro").onclick = goIntro;
document.getElementById("btn-back").onclick = goTitle;
// 介紹畫面按下「開始遊戲」：切換回標題畫面並直接展開雙模式選擇按鈕
document.getElementById("btn-intro-start").onclick = () => showScreen($title, openTitleModeSelect);


/* ===== 第十二版（v12）新增：遊戲開始頁面「技能圖鑑」渲染與分類篩選邏輯 ===== */
let currentCompendiumFilter = "all";

function renderCompendium(filterCat = "all") {
  currentCompendiumFilter = filterCat;
  const $box = document.getElementById("compendium-box");
  const $tabs = document.getElementById("compendium-tabs");
  if (!$box || typeof SKILLS === "undefined") return;

  if ($tabs) {
    $tabs.querySelectorAll(".comp-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.cat === filterCat);
    });
  }

  const catMeta = [
    { key: "attack", title: "⚔️ 【攻擊類技能】（共 5 種｜紅色邊框：專注破盾、燃血真傷、1/8當前生命燃燒、破防與吸血）" },
    { key: "defense", title: "🛡️ 【防禦類技能】（共 5 種｜黃色邊框：專注生成黃色技能護盾、反震波紋、晶化減傷保護與雙回）" },
    { key: "charge", title: "⚡ 【蓄力類技能】（共 5 種｜綠色邊框：當回合聚氣成點化為常駐 Buff，下次普攻或下回合爆發）" },
  ];

  let html = "";
  catMeta.forEach(group => {
    if (filterCat !== "all" && filterCat !== group.key) return;
    const list = SKILLS.filter(s => s.category === group.key);
    html += `<div class="comp-section-header cat-${group.key}">${escapeHtml(group.title)}</div>`;
    list.forEach((sk, idx) => {
      const actionTag = sk.skipAttack ? "跳過普通攻擊" : "不跳過普通攻擊";
      html += `
        <div class="skill-detail-card cat-${sk.category}">
          <div class="skill-detail-title">
            <span>${idx + 1}. 【${escapeHtml(sk.name)}】</span>
            <span class="skill-cat-badge cat-${sk.category}">${escapeHtml(sk.categoryLabel)}｜冷卻 ${sk.cd} 回合｜${actionTag}</span>
          </div>
          <div class="skill-detail-desc">${escapeHtml(sk.desc)}</div>
        </div>`;
    });
  });

  $box.innerHTML = html;
  $box.scrollTop = 0;
}

function goCompendium() {
  if (!$compendium) return;
  showScreen($compendium, () => {
    renderCompendium("all");
  });
}

const $btnCompendium = document.getElementById("btn-compendium");
if ($btnCompendium) $btnCompendium.onclick = goCompendium;
const $btnCompendiumBack = document.getElementById("btn-compendium-back");
if ($btnCompendiumBack) $btnCompendiumBack.onclick = goTitle;
const $btnCompendiumStart = document.getElementById("btn-compendium-start");
if ($btnCompendiumStart) $btnCompendiumStart.onclick = () => showScreen($title, openTitleModeSelect);

const $compTabs = document.getElementById("compendium-tabs");
if ($compTabs) {
  $compTabs.querySelectorAll(".comp-tab").forEach(btn => {
    btn.onclick = () => {
      btn.blur();
      renderCompendium(btn.dataset.cat || "all");
    };
  });
}

/* =========================================================
   待辦 #22 新增：遊戲存檔／讀檔系統（方案 1A：安全回合節點存檔＋自動存檔＋手動 3 槽＋.json 匯出／匯入）
   ========================================================= */
const SAVE_VERSION = 1;
const GAME_VERSION = "gemini_v3";
const SAVE_STORAGE_KEY = "brave_vs_demon_saves_v1";
const SAVE_MANUAL_SLOT_COUNT = 3;
const SAVE_HISTORY_MAX_ITEMS = 180;

let saveStorageRestricted = false;
let memorySaveStore = { auto: null, slots: [null, null, null] };
let saveModalContext = "title"; // "title" | "game"
let pendingSaveConfirm = null;  // { key: string, timerId: number }
let saveToastTimer = null;

const $saveModal = document.getElementById("save-modal");
const $saveModalNotice = document.getElementById("save-modal-notice");
const $saveModalToast = document.getElementById("save-modal-toast");
const $saveSlotsContainer = document.getElementById("save-slots-container");
const $btnCloseSave = document.getElementById("btn-close-save");
const $btnSaveImport = document.getElementById("btn-save-import");
const $btnSaveExportCurrent = document.getElementById("btn-save-export-current");
const $btnSaveGoTitle = document.getElementById("btn-save-go-title");
const $saveImportInput = document.getElementById("save-import-input");
const $btnContinue = document.getElementById("btn-continue");
const $btnTitleSaves = document.getElementById("btn-title-saves");

function deepCloneJson(val) {
  if (val === undefined || val === null) return null;
  try {
    return JSON.parse(JSON.stringify(val));
  } catch (e) {
    return null;
  }
}

function createEmptySaveStore() {
  return { auto: null, slots: [null, null, null] };
}

function formatSaveTimestamp(isoStr) {
  if (!isoStr) return "未知時間";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "未知時間";
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatSaveFilenameStamp(isoStr) {
  const d = isoStr ? new Date(isoStr) : new Date();
  const safeD = Number.isNaN(d.getTime()) ? new Date() : d;
  const pad = n => String(n).padStart(2, "0");
  return `${safeD.getFullYear()}${pad(safeD.getMonth() + 1)}${pad(safeD.getDate())}_${pad(safeD.getHours())}${pad(safeD.getMinutes())}`;
}

function buildSaveSummaryFromState(st, checkpointType) {
  const fInfo = getFloorInfo(st.floor);
  const eqCount = countTextEquipPieces(st.hero ? st.hero.equip : null);
  const erosionPct = Math.min(100, Math.round((eqCount / 4) * 100));
  const hasAcc = !!(st.hero && st.hero.equip && st.hero.equip.accessory && !st.hero.equip.accessory.isHeroSword);
  return {
    gameMode: st.gameMode === "poker" ? "poker" : "dice",
    floor: st.floor,
    floorName: fInfo ? fInfo.name : `第 ${st.floor} 層`,
    round: st.round,
    turn: st.turn,
    hp: Math.max(1, st.hero ? st.hero.hp : HERO_BASE.hp),
    maxHp: Math.max(10, st.hero ? st.hero.maxHp : HERO_BASE.hp),
    erosionPct,
    skillCount: (st.hero && Array.isArray(st.hero.skills)) ? st.hero.skills.length : 0,
    hasAccessory: hasAcc,
    checkpointType: checkpointType === "sanctuary_boss1" ? "sanctuary_boss1" : "round",
  };
}

function captureSafeSnapshot(checkpointType = "round", currentDrawnIds = []) {
  if (!hero) return null;
  const safeCheckpoint = checkpointType === "sanctuary_boss1" ? "sanctuary_boss1" : "round";
  const heroEquip = hero.equip || {};
  const cleanHero = deepCloneJson({
    hp: Math.max(1, hero.hp),
    baseMaxHp: typeof hero.baseMaxHp === "number" ? hero.baseMaxHp : hero.maxHp,
    maxHp: hero.maxHp,
    shield: 0,
    skillShield: 0,
    maxBattleShield: 0,
    equip: {
      physWeapon: heroEquip.physWeapon || null,
      magWeapon: heroEquip.magWeapon || null,
      armor: heroEquip.armor || null,
      shield: heroEquip.shield || null,
      accessory: heroEquip.accessory || null,
      heroSword: heroEquip.heroSword || null,
    },
    skills: Array.isArray(hero.skills) ? hero.skills : [],
    skillCooldowns: hero.skillCooldowns || {},
    justReadySkills: {},
    battleStatBonus: 0,
    chargeBuffs: [],
    pendingDesperateBreak: false,
    turnBuff: {},
    usedSkillThisTurn: null,
    trueNameStunActive: false,
    wordSealCleared: !!hero.wordSealCleared,
  });

  const cleanState = {
    gameMode: gameMode === "poker" ? "poker" : "dice",
    floor: Number.isInteger(floor) ? floor : 1,
    round: Number.isInteger(round) ? round : 1,
    turn: Number.isInteger(turn) && turn >= 1 ? turn : 1,
    floorSkillPageCount: Number.isInteger(floorSkillPageCount) && floorSkillPageCount >= 0 ? floorSkillPageCount : 0,
    lastCampErosionLine: typeof lastCampErosionLine === "string" ? lastCampErosionLine : "",
    lastPortalErosionLine: typeof lastPortalErosionLine === "string" ? lastPortalErosionLine : "",
    lastDrawnCard: deepCloneJson(lastDrawnCard),
    floorDeck: Array.isArray(floorDeck) ? deepCloneJson(floorDeck) : [],
    currentDrawnIds: Array.isArray(currentDrawnIds) ? currentDrawnIds.filter(id => typeof id === "string") : [],
    hero: cleanHero,
    historyLogs: Array.isArray(historyLogs) ? deepCloneJson(historyLogs.slice(-SAVE_HISTORY_MAX_ITEMS)) : [],
  };

  return {
    saveVersion: SAVE_VERSION,
    gameVersion: GAME_VERSION,
    savedAt: new Date().toISOString(),
    checkpointType: safeCheckpoint,
    summary: buildSaveSummaryFromState(cleanState, safeCheckpoint),
    state: cleanState,
  };
}

function isValidFloorDeckCard(card) {
  if (!card || typeof card !== "object") return false;
  if (typeof card.id !== "string" || !card.id) return false;
  if (typeof card.label !== "string" || !card.label) return false;
  const validTypes = ["monster", "camp", "accessory_relic", "skill_camp"];
  if (!validTypes.includes(card.type)) return false;
  if (card.type === "monster") {
    if (!card.monster || typeof card.monster !== "object") return false;
    if (typeof card.monster.name !== "string" || typeof card.monster.hp !== "number" || !Array.isArray(card.monster.items)) {
      return false;
    }
  }
  return true;
}

function validateAndNormalizeSave(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "存檔格式錯誤：根節點必須是有效物件。" };
  }
  if (raw.saveVersion !== SAVE_VERSION) {
    return { ok: false, error: `存檔版本不相容（檔案版本：${raw.saveVersion ?? "未知"}，支援版本：${SAVE_VERSION}）。` };
  }
  const checkpointType = raw.checkpointType;
  if (checkpointType !== "round" && checkpointType !== "sanctuary_boss1") {
    return { ok: false, error: "存檔節點類型無效，無法安全還原。" };
  }
  const rawState = raw.state;
  if (!rawState || typeof rawState !== "object" || Array.isArray(rawState)) {
    return { ok: false, error: "存檔缺少遊戲狀態資料（state）。" };
  }
  if (rawState.gameMode !== "dice" && rawState.gameMode !== "poker") {
    return { ok: false, error: "存檔的遊戲模式無效（僅支援骰子或撲克模式）。" };
  }
  const fl = Number(rawState.floor);
  const rd = Number(rawState.round);
  const tn = Number(rawState.turn);
  if (!Number.isInteger(fl) || fl < 1 || fl > 6) {
    return { ok: false, error: "存檔樓層數值異常（必須介於 1～6 層）。" };
  }
  if (!Number.isInteger(rd) || rd < 1 || rd > ROUNDS_PER_FLOOR) {
    return { ok: false, error: `存檔回合數值異常（必須介於 1～${ROUNDS_PER_FLOOR} 回合）。` };
  }
  if (!Number.isInteger(tn) || tn < 1) {
    return { ok: false, error: "存檔總回合數值異常。" };
  }
  if (checkpointType === "sanctuary_boss1" && fl !== 6) {
    return { ok: false, error: "文字聖殿節點之樓層數值不符。" };
  }
  if (checkpointType === "round" && fl === 6) {
    return { ok: false, error: "第 6 層存檔節點類型異常。" };
  }

  const rawHero = rawState.hero;
  if (!rawHero || typeof rawHero !== "object" || !rawHero.equip || typeof rawHero.equip !== "object") {
    return { ok: false, error: "存檔缺少勇者或裝備資料。" };
  }

  // 正規化六槽裝備，並對前代勇者飾品補齊最新資料庫欄位
  const rawEq = rawHero.equip;
  const normItemOrNull = (it) => {
    if (!it || typeof it !== "object" || Array.isArray(it)) return null;
    const cloned = deepCloneJson(it);
    ["physAtk", "magAtk", "physDef", "magDef", "shield"].forEach(k => {
      if (cloned[k] !== undefined && (typeof cloned[k] !== "number" || !Number.isFinite(cloned[k]))) {
        cloned[k] = 0;
      }
    });
    return cloned;
  };
  const normEquip = {
    physWeapon: normItemOrNull(rawEq.physWeapon),
    magWeapon: normItemOrNull(rawEq.magWeapon),
    armor: normItemOrNull(rawEq.armor),
    shield: normItemOrNull(rawEq.shield),
    accessory: null,
    heroSword: null,
  };

  if (rawEq.accessory && typeof rawEq.accessory === "object") {
    if (typeof rawEq.accessory.id === "string" && typeof ACCESSORIES !== "undefined" && Array.isArray(ACCESSORIES)) {
      const latestAcc = ACCESSORIES.find(a => a.id === rawEq.accessory.id);
      if (latestAcc) {
        normEquip.accessory = { ...deepCloneJson(latestAcc) };
      }
    } else if (rawEq.accessory.isHeroSword) {
      normEquip.heroSword = { ...deepCloneJson(HERO_SWORD_ITEM), ...deepCloneJson(rawEq.accessory), isHeroSword: true };
    }
  }
  if (rawEq.heroSword && typeof rawEq.heroSword === "object") {
    const baseSword = typeof HERO_SWORD_ITEM !== "undefined" ? deepCloneJson(HERO_SWORD_ITEM) : { slot: "accessory", name: "勇者之劍", isHeroSword: true };
    normEquip.heroSword = {
      ...baseSword,
      ...deepCloneJson(rawEq.heroSword),
      isHeroSword: true,
      atkMult: typeof rawEq.heroSword.atkMult === "number" ? rawEq.heroSword.atkMult : baseSword.atkMult,
      blocksLeft: Number.isInteger(rawEq.heroSword.blocksLeft) ? Math.max(0, rawEq.heroSword.blocksLeft) : baseSword.blocksLeft,
    };
  }

  // 過濾並同步最新 SKILLS 定義（最多 MAX_EQUIPPED_SKILLS 個）
  const normSkills = [];
  const seenSkillIds = new Set();
  if (Array.isArray(rawHero.skills) && typeof SKILLS !== "undefined" && Array.isArray(SKILLS)) {
    for (const sk of rawHero.skills) {
      if (!sk || typeof sk.id !== "string" || seenSkillIds.has(sk.id)) continue;
      const latestSk = SKILLS.find(item => item.id === sk.id);
      if (latestSk) {
        seenSkillIds.add(latestSk.id);
        normSkills.push({ ...deepCloneJson(latestSk) });
        if (normSkills.length >= MAX_EQUIPPED_SKILLS) break;
      }
    }
  }

  const normCooldowns = {};
  normSkills.forEach(sk => { normCooldowns[sk.id] = 0; });

  // 重算 baseMaxHp / maxHp（套用殘破懷錶 -10% 規則）並夾緊 hp 於 [1, maxHp]
  const expectedBaseMax = HERO_BASE.hp + (Math.min(fl, MAX_FLOOR) - 1) * FLOOR_HP_BONUS;
  const rawBaseMax = Number(rawHero.baseMaxHp);
  const safeBaseMaxHp = (Number.isFinite(rawBaseMax) && rawBaseMax >= 10) ? Math.floor(rawBaseMax) : expectedBaseMax;
  const hasBrokenWatch = !!(normEquip.accessory && normEquip.accessory.id === "broken_pocket_watch");
  const safeMaxHp = hasBrokenWatch ? Math.max(10, Math.floor(safeBaseMaxHp * 0.90)) : safeBaseMaxHp;
  const rawHp = Number(rawHero.hp);
  const safeHp = Number.isFinite(rawHp) ? Math.max(1, Math.min(safeMaxHp, Math.floor(rawHp))) : safeMaxHp;

  const normHero = {
    hp: safeHp,
    baseMaxHp: safeBaseMaxHp,
    maxHp: safeMaxHp,
    shield: 0,
    skillShield: 0,
    maxBattleShield: 0,
    equip: normEquip,
    skills: normSkills,
    skillCooldowns: normCooldowns,
    justReadySkills: {},
    battleStatBonus: 0,
    chargeBuffs: [],
    pendingDesperateBreak: false,
    turnBuff: {},
    usedSkillThisTurn: null,
    trueNameStunActive: false,
    wordSealCleared: !!rawHero.wordSealCleared,
  };

  // 檢核 floorDeck，若為探索回合卻空或無效則安全自動重建
  let normFloorDeck = [];
  if (Array.isArray(rawState.floorDeck)) {
    normFloorDeck = rawState.floorDeck.filter(isValidFloorDeckCard).map(deepCloneJson);
  }
  if (checkpointType === "round" && fl < 6 && rd < ROUNDS_PER_FLOOR && normFloorDeck.length === 0) {
    normFloorDeck = buildFloorDeck(fl);
  }

  // 過濾 currentDrawnIds（確保存在於 normFloorDeck 且最多 2 項）
  const deckIdSet = new Set(normFloorDeck.map(c => c.id));
  const normDrawnIds = [];
  if (checkpointType === "round" && fl < 6 && rd < ROUNDS_PER_FLOOR && Array.isArray(rawState.currentDrawnIds)) {
    for (const cid of rawState.currentDrawnIds) {
      if (typeof cid === "string" && deckIdSet.has(cid) && !normDrawnIds.includes(cid)) {
        normDrawnIds.push(cid);
        if (normDrawnIds.length >= 2) break;
      }
    }
  }

  // 檢核 historyLogs（最多保留最近 SAVE_HISTORY_MAX_ITEMS 筆）
  let normHistory = [];
  if (Array.isArray(rawState.historyLogs)) {
    normHistory = rawState.historyLogs
      .filter(entry => entry && typeof entry === "object" && typeof entry.kind === "string")
      .slice(-SAVE_HISTORY_MAX_ITEMS)
      .map(deepCloneJson);
  }

  const normState = {
    gameMode: rawState.gameMode,
    floor: fl,
    round: rd,
    turn: tn,
    floorSkillPageCount: Number.isInteger(rawState.floorSkillPageCount) && rawState.floorSkillPageCount >= 0 ? rawState.floorSkillPageCount : 0,
    lastCampErosionLine: typeof rawState.lastCampErosionLine === "string" ? rawState.lastCampErosionLine : "",
    lastPortalErosionLine: typeof rawState.lastPortalErosionLine === "string" ? rawState.lastPortalErosionLine : "",
    lastDrawnCard: (rawState.lastDrawnCard && typeof rawState.lastDrawnCard === "object") ? deepCloneJson(rawState.lastDrawnCard) : null,
    floorDeck: normFloorDeck,
    currentDrawnIds: normDrawnIds,
    hero: normHero,
    historyLogs: normHistory,
  };

  const safeSavedAt = (typeof raw.savedAt === "string" && !Number.isNaN(new Date(raw.savedAt).getTime()))
    ? raw.savedAt
    : new Date().toISOString();

  const normalizedRecord = {
    saveVersion: SAVE_VERSION,
    gameVersion: typeof raw.gameVersion === "string" ? raw.gameVersion : GAME_VERSION,
    savedAt: safeSavedAt,
    checkpointType,
    summary: buildSaveSummaryFromState(normState, checkpointType),
    state: normState,
  };

  return { ok: true, record: normalizedRecord };
}

function getSaveStore() {
  try {
    const rawStr = window.localStorage.getItem(SAVE_STORAGE_KEY);
    saveStorageRestricted = false;
    if (!rawStr) {
      memorySaveStore = createEmptySaveStore();
      return deepCloneJson(memorySaveStore);
    }
    const parsed = JSON.parse(rawStr);
    const store = createEmptySaveStore();
    if (parsed && typeof parsed === "object") {
      if (parsed.auto) {
        const res = validateAndNormalizeSave(parsed.auto);
        if (res.ok) store.auto = res.record;
      }
      if (Array.isArray(parsed.slots)) {
        for (let i = 0; i < SAVE_MANUAL_SLOT_COUNT; i++) {
          if (parsed.slots[i]) {
            const res = validateAndNormalizeSave(parsed.slots[i]);
            if (res.ok) store.slots[i] = res.record;
          }
        }
      }
    }
    memorySaveStore = deepCloneJson(store);
    return store;
  } catch (e) {
    saveStorageRestricted = true;
    return deepCloneJson(memorySaveStore) || createEmptySaveStore();
  }
}

function persistSaveStore(store) {
  const safeStore = {
    auto: store && store.auto ? store.auto : null,
    slots: [0, 1, 2].map(i => (store && Array.isArray(store.slots) && store.slots[i]) ? store.slots[i] : null),
  };
  memorySaveStore = deepCloneJson(safeStore);
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(safeStore));
    saveStorageRestricted = false;
    return true;
  } catch (e) {
    saveStorageRestricted = true;
    return false;
  }
}

function writeAutoSave(record) {
  if (!record) return false;
  const validated = validateAndNormalizeSave(record);
  if (!validated.ok) return false;
  const store = getSaveStore();
  store.auto = validated.record;
  const ok = persistSaveStore(store);
  refreshTitleContinueButton();
  return ok;
}

function clearAutoSave() {
  const store = getSaveStore();
  if (store.auto !== null) {
    store.auto = null;
    persistSaveStore(store);
  }
  refreshTitleContinueButton();
}

function saveCurrentToSlot(slotIdx) {
  if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= SAVE_MANUAL_SLOT_COUNT) {
    return { ok: false, error: "無效的存檔槽位。" };
  }
  if (!latestSafeSnapshot) {
    return { ok: false, error: "目前尚無可供儲存的安全回合節點。" };
  }
  const recordToSave = deepCloneJson(latestSafeSnapshot);
  recordToSave.savedAt = new Date().toISOString();
  const validated = validateAndNormalizeSave(recordToSave);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }
  const store = getSaveStore();
  store.slots[slotIdx] = validated.record;
  const persisted = persistSaveStore(store);
  refreshTitleContinueButton();
  return {
    ok: true,
    persisted,
    record: validated.record,
  };
}

function deleteSaveSlot(slotIdx) {
  if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= SAVE_MANUAL_SLOT_COUNT) {
    return { ok: false, error: "無效的存檔槽位。" };
  }
  const store = getSaveStore();
  store.slots[slotIdx] = null;
  persistSaveStore(store);
  refreshTitleContinueButton();
  return { ok: true };
}

function getLatestSaveEntry() {
  const store = getSaveStore();
  if (store.auto) {
    return { slotKey: "auto", record: store.auto };
  }
  let best = null;
  let bestTime = -1;
  store.slots.forEach((rec, idx) => {
    if (!rec) return;
    const t = new Date(rec.savedAt).getTime();
    const score = Number.isNaN(t) ? 0 : t;
    if (score >= bestTime) {
      bestTime = score;
      best = { slotKey: idx, record: rec };
    }
  });
  return best;
}

function refreshTitleContinueButton() {
  if (!$btnContinue) return;
  const latest = getLatestSaveEntry();
  if (!latest || !latest.record || !latest.record.summary) {
    $btnContinue.classList.add("hidden");
    $btnContinue.textContent = "";
    return;
  }
  const sum = latest.record.summary;
  const modeLabel = sum.gameMode === "poker" ? "撲克模式" : "骰子模式";
  const stageLabel = (latest.record.checkpointType === "sanctuary_boss1" || sum.floor === 6)
    ? "第 6 層・文字聖殿"
    : `第 ${sum.floor} 層・第 ${sum.round} 回合`;
  $btnContinue.innerHTML = `<span class="continue-main">繼續冒險</span><span class="continue-sub">${escapeHtml(stageLabel)}・${escapeHtml(modeLabel)}</span>`;
  $btnContinue.classList.remove("hidden");
}

function loadFromSaveRecord(rawRecord) {
  const validated = validateAndNormalizeSave(rawRecord);
  if (!validated.ok) {
    showSaveToast(validated.error || "讀檔失敗：存檔格式異常。", true);
    return false;
  }
  if (transitioning) return false;

  const record = validated.record;
  const st = record.state;

  const applyRestoredState = () => {
    closeHistoryModal();
    closeTesterModal();
    closeSkillChoiceModal();
    closeAccessoryChoiceModal();
    closeSaveModal();

    runSessionId++;
    isBattleDrawerActive = false;
    if ($battleIntroOverlay) $battleIntroOverlay.classList.remove("active");
    if ($battleDrawer) $battleDrawer.classList.remove("open");
    if ($battleLog) $battleLog.innerHTML = "";
    if ($log) $log.innerHTML = "";
    setChoices([]);

    enemy = null;
    gameOver = false;
    equipExpanded = false;
    skillExpanded = false;
    lastRenderedBuffKeys = new Set();
    lastEnemyHp = null;
    lastEnemyShield = null;
    lastRenderedEnemyRef = null;
    if ($dialogueStage) {
      $dialogueStage.classList.remove("crystal-wall-active", "charge-dmg-reduce-active");
    }
    if ($status) {
      $status.classList.remove("status-dmg-reduce-active", "status-dmg-reduce-hit");
    }

    gameMode = st.gameMode;
    floor = st.floor;
    round = st.round;
    turn = st.turn;
    floorSkillPageCount = st.floorSkillPageCount;
    lastCampErosionLine = st.lastCampErosionLine;
    lastPortalErosionLine = st.lastPortalErosionLine;
    lastDrawnCard = deepCloneJson(st.lastDrawnCard);
    floorDeck = deepCloneJson(st.floorDeck);
    hero = deepCloneJson(st.hero);
    recalcHeroMaxHp();
    hero.hp = Math.max(1, Math.min(hero.maxHp, hero.hp));
    lastHeroHp = hero.hp;
    lastHeroShield = calcStats(HERO_BASE, hero.equip, true).shield;
    historyLogs = deepCloneJson(st.historyLogs);
    ensureDialogueShieldFxLayer();

    const fInfo = getFloorInfo(floor);
    if (window.AnimStage && typeof window.AnimStage.resetStage === "function") {
      window.AnimStage.resetStage(floor, fInfo.name, countTextEquipPieces(hero.equip));
    }
    currentEndgameBgStage = "";
    updateEndgameStageBackground(false);

    const modeName = gameMode === "poker" ? "撲克模式" : "骰子模式";
    if (record.checkpointType === "sanctuary_boss1") {
      isAtSafeCheckpoint = true;
      latestSafeSnapshot = deepCloneJson(record);
      renderStatus();
      log(`【讀取存檔】已還原至第 6 層【${fInfo.name}】王座前（${modeName}），文字魔王正靜候你的挑戰。`, "big");
      setChoices([
        {
          label: typeof BOSS_ENGAGE_BTN_TEXT !== "undefined" ? BOSS_ENGAGE_BTN_TEXT : "【魔王】迎戰！",
          action: () => {
            isAtSafeCheckpoint = false;
            turn++;
            startBattle(BOSS);
          },
        },
      ]);
    } else {
      log(`【讀取存檔】已還原至第 ${floor} 層【${fInfo.name}】第 ${round} / ${ROUNDS_PER_FLOOR} 回合（${modeName}）。`, "hit");
      presentRound(st.currentDrawnIds, true);
    }
  };

  if ($game && $game.classList.contains("hidden")) {
    closeSaveModal();
    showScreen($game, () => {
      resetTitleMenu();
      applyRestoredState();
    });
  } else {
    applyRestoredState();
  }
  return true;
}

function loadSaveSlot(slotKey) {
  const store = getSaveStore();
  let rec = null;
  if (slotKey === "auto") {
    rec = store.auto;
  } else if (Number.isInteger(slotKey) && slotKey >= 0 && slotKey < SAVE_MANUAL_SLOT_COUNT) {
    rec = store.slots[slotKey];
  }
  if (!rec) {
    showSaveToast("該存檔槽位目前為空，無法讀取。", true);
    return false;
  }
  return loadFromSaveRecord(rec);
}

function loadLatestSave() {
  const latest = getLatestSaveEntry();
  if (!latest || !latest.record) return false;
  return loadFromSaveRecord(latest.record);
}

function exportRecordJson(record, slotTag = "save") {
  const validated = validateAndNormalizeSave(record);
  if (!validated.ok) {
    showSaveToast(validated.error || "無法匯出無效存檔。", true);
    return false;
  }
  try {
    const rec = validated.record;
    const sum = rec.summary;
    const stamp = formatSaveFilenameStamp(rec.savedAt);
    const filename = `勇者與魔王_${slotTag}_F${sum.floor}R${sum.round}_${stamp}.json`;
    const jsonText = JSON.stringify(rec, null, 2);
    const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { URL.revokeObjectURL(url); }, 2000);
    showSaveToast(`已匯出存檔檔案：${filename}`, false);
    return true;
  } catch (e) {
    showSaveToast("匯出存檔檔案時發生錯誤，請稍後再試。", true);
    return false;
  }
}

function exportCurrentJson() {
  if (!latestSafeSnapshot) {
    showSaveToast("目前沒有可匯出的安全進度。", true);
    return false;
  }
  return exportRecordJson(latestSafeSnapshot, "目前進度");
}

function importFromJsonString(jsonStr, options = {}) {
  const autoLoad = options.autoLoad !== false;
  if (typeof jsonStr !== "string" || !jsonStr.trim()) {
    const err = "匯入失敗：檔案內容為空。";
    showSaveToast(err, true);
    return { ok: false, error: err };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonStr);
  } catch (e) {
    const err = "匯入失敗：檔案不是有效的 JSON 格式。";
    showSaveToast(err, true);
    return { ok: false, error: err };
  }
  const validated = validateAndNormalizeSave(parsed);
  if (!validated.ok) {
    const err = `匯入失敗：${validated.error}`;
    showSaveToast(err, true);
    return { ok: false, error: err };
  }
  writeAutoSave(validated.record);
  if (autoLoad) {
    loadFromSaveRecord(validated.record);
  } else {
    renderSaveModal();
    showSaveToast("存檔已驗證並匯入至自動存檔！", false);
  }
  return { ok: true, record: validated.record };
}

function clearPendingSaveConfirm() {
  if (pendingSaveConfirm && pendingSaveConfirm.timerId) {
    clearTimeout(pendingSaveConfirm.timerId);
  }
  pendingSaveConfirm = null;
}

function armSaveConfirm(confirmKey) {
  clearPendingSaveConfirm();
  const timerId = setTimeout(() => {
    pendingSaveConfirm = null;
    if ($saveModal && !$saveModal.classList.contains("hidden")) {
      renderSaveModal();
    }
  }, 3500);
  pendingSaveConfirm = { key: confirmKey, timerId };
  renderSaveModal();
}

function showSaveToast(message, isError = false) {
  if (!$saveModalToast) return;
  if (saveToastTimer) clearTimeout(saveToastTimer);
  $saveModalToast.textContent = message;
  $saveModalToast.classList.toggle("is-error", !!isError);
  $saveModalToast.classList.remove("hidden");
  saveToastTimer = setTimeout(() => {
    if ($saveModalToast) $saveModalToast.classList.add("hidden");
  }, 4200);
}

function buildSaveCardMetaHtml(record) {
  const sum = record.summary;
  const modeLabel = sum.gameMode === "poker" ? "撲克模式" : "骰子模式";
  const stageStr = (record.checkpointType === "sanctuary_boss1" || sum.floor === 6)
    ? `第 6 層【${sum.floorName}】王座前`
    : `第 ${sum.floor} 層【${sum.floorName}】・第 ${sum.round} / ${ROUNDS_PER_FLOOR} 回合`;
  const accStr = sum.hasAccessory ? "有" : "無";
  return `
    <div class="save-slot-meta">
      <span>📍 ${escapeHtml(stageStr)}</span>
      <span>🎲 ${escapeHtml(modeLabel)}</span>
      <span>❤️ 生命 ${sum.hp}/${sum.maxHp}</span>
      <span>🖋 侵蝕 ${sum.erosionPct}%</span>
      <span>⚡ 技能 ${sum.skillCount}/${MAX_EQUIPPED_SKILLS}</span>
      <span>💍 飾品 ${accStr}</span>
    </div>`;
}

function renderSaveModal() {
  if (!$saveSlotsContainer) return;
  const store = getSaveStore();
  const inGame = (saveModalContext === "game");
  const canSaveHere = inGame && !!latestSafeSnapshot && !gameOver;

  // 頂部狀態提示（無痕／受限環境 ＋ 戰鬥／事件中安全節點提示）
  if ($saveModalNotice) {
    const notices = [];
    let isWarn = false;
    if (saveStorageRestricted) {
      notices.push("⚠️ 瀏覽器目前限制本機存檔，建議使用下方「匯出／匯入 .json」保存進度。");
      isWarn = true;
    }
    if (inGame && !isAtSafeCheckpoint && latestSafeSnapshot && !gameOver) {
      notices.push("⚔️ 目前處於戰鬥或事件中：手動存檔將保存本回合開始前的安全節點，戰鬥／事件結束後會自動更新。");
    } else if (inGame && !latestSafeSnapshot) {
      notices.push("ℹ️ 本局已結束或尚未進入安全回合節點，目前僅提供讀檔或匯入存檔。");
    }
    if (notices.length > 0) {
      $saveModalNotice.innerHTML = notices.map(t => `<div>${escapeHtml(t)}</div>`).join("");
      $saveModalNotice.classList.toggle("is-warn", isWarn);
      $saveModalNotice.classList.remove("hidden");
    } else {
      $saveModalNotice.textContent = "";
      $saveModalNotice.classList.add("hidden");
    }
  }

  let html = "";

  // 1. 自動存檔卡片
  const autoRec = store.auto;
  html += `
    <div class="save-slot-card is-auto${autoRec ? " has-data" : ""}">
      <div class="save-slot-top">
        <span class="save-slot-title">⭐ 自動存檔（每回合自動更新）</span>
        <span class="save-slot-time">${autoRec ? escapeHtml(formatSaveTimestamp(autoRec.savedAt)) : "尚無紀錄"}</span>
      </div>
      ${autoRec ? buildSaveCardMetaHtml(autoRec) : '<div class="save-slot-empty">目前沒有自動存檔紀錄。</div>'}
      <div class="save-slot-actions">
        <button type="button" class="save-act-btn btn-load" data-save-action="load-auto"${autoRec ? "" : " disabled"}>讀取</button>
        <button type="button" class="save-act-btn btn-export" data-save-action="export-auto"${autoRec ? "" : " disabled"}>匯出 .json</button>
      </div>
    </div>`;

  // 2. 手動存檔槽位 1～3
  for (let i = 0; i < SAVE_MANUAL_SLOT_COUNT; i++) {
    const rec = store.slots[i];
    const saveKey = `overwrite-${i}`;
    const delKey = `delete-${i}`;
    const isConfirmingSave = !!(pendingSaveConfirm && pendingSaveConfirm.key === saveKey);
    const isConfirmingDel = !!(pendingSaveConfirm && pendingSaveConfirm.key === delKey);
    const saveBtnLabel = isConfirmingSave ? "確認覆蓋？" : (rec ? "覆蓋儲存" : "儲存至此槽");
    const delBtnLabel = isConfirmingDel ? "確認刪除？" : "刪除";

    html += `
      <div class="save-slot-card${rec ? " has-data" : ""}">
        <div class="save-slot-top">
          <span class="save-slot-title">📌 手動存檔槽 ${i + 1}</span>
          <span class="save-slot-time">${rec ? escapeHtml(formatSaveTimestamp(rec.savedAt)) : "空槽位"}</span>
        </div>
        ${rec ? buildSaveCardMetaHtml(rec) : '<div class="save-slot-empty">尚無存檔資料（點擊「儲存至此槽」可保留當前安全節點）。</div>'}
        <div class="save-slot-actions">
          ${inGame ? `<button type="button" class="save-act-btn btn-save${isConfirmingSave ? " is-confirming" : ""}" data-save-action="save-slot" data-slot-idx="${i}"${canSaveHere ? "" : " disabled"}>${saveBtnLabel}</button>` : ""}
          <button type="button" class="save-act-btn btn-load" data-save-action="load-slot" data-slot-idx="${i}"${rec ? "" : " disabled"}>讀取</button>
          <button type="button" class="save-act-btn btn-export" data-save-action="export-slot" data-slot-idx="${i}"${rec ? "" : " disabled"}>匯出 .json</button>
          <button type="button" class="save-act-btn btn-delete${isConfirmingDel ? " is-confirming" : ""}" data-save-action="delete-slot" data-slot-idx="${i}"${rec ? "" : " disabled"}>${delBtnLabel}</button>
        </div>
      </div>`;
  }

  $saveSlotsContainer.innerHTML = html;

  // 綁定卡片內按鈕事件
  $saveSlotsContainer.querySelectorAll("button[data-save-action]").forEach(btn => {
    btn.onclick = () => {
      const action = btn.dataset.saveAction;
      const idx = parseInt(btn.dataset.slotIdx, 10);
      if (action === "load-auto") {
        clearPendingSaveConfirm();
        loadSaveSlot("auto");
      } else if (action === "export-auto") {
        clearPendingSaveConfirm();
        const curStore = getSaveStore();
        if (curStore.auto) exportRecordJson(curStore.auto, "自動存檔");
      } else if (action === "save-slot") {
        const curStore = getSaveStore();
        const hasExisting = !!(curStore.slots[idx]);
        const confirmKey = `overwrite-${idx}`;
        if (hasExisting && (!pendingSaveConfirm || pendingSaveConfirm.key !== confirmKey)) {
          armSaveConfirm(confirmKey);
          return;
        }
        clearPendingSaveConfirm();
        const res = saveCurrentToSlot(idx);
        if (res.ok) {
          renderSaveModal();
          const msg = res.persisted
            ? `已成功儲存至「手動存檔槽 ${idx + 1}」！`
            : `已暫存至「手動存檔槽 ${idx + 1}」（瀏覽器限制本機儲存，建議同步匯出 .json）。`;
          showSaveToast(msg, false);
        } else {
          showSaveToast(res.error || "儲存失敗。", true);
        }
      } else if (action === "load-slot") {
        clearPendingSaveConfirm();
        loadSaveSlot(idx);
      } else if (action === "export-slot") {
        clearPendingSaveConfirm();
        const curStore = getSaveStore();
        if (curStore.slots[idx]) exportRecordJson(curStore.slots[idx], `槽位${idx + 1}`);
      } else if (action === "delete-slot") {
        const confirmKey = `delete-${idx}`;
        if (!pendingSaveConfirm || pendingSaveConfirm.key !== confirmKey) {
          armSaveConfirm(confirmKey);
          return;
        }
        clearPendingSaveConfirm();
        deleteSaveSlot(idx);
        renderSaveModal();
        showSaveToast(`已刪除「手動存檔槽 ${idx + 1}」。`, false);
      }
    };
  });

  // 底部工具列：標題模式隱藏「匯出目前進度」與「返回標題畫面」
  if ($btnSaveExportCurrent) {
    $btnSaveExportCurrent.classList.toggle("hidden", !canSaveHere);
  }
  if ($btnSaveGoTitle) {
    $btnSaveGoTitle.classList.toggle("hidden", !inGame);
    const isConfirmTitle = !!(pendingSaveConfirm && pendingSaveConfirm.key === "go-title");
    $btnSaveGoTitle.classList.toggle("is-confirming", isConfirmTitle);
    $btnSaveGoTitle.textContent = isConfirmTitle ? "確認返回標題？（安全進度已自動保留）" : "🏠 返回標題畫面";
  }
}

function openSaveModal(context = "game") {
  if (!$saveModal) return;
  saveModalContext = (context === "title") ? "title" : "game";
  clearPendingSaveConfirm();
  if ($saveModalToast) $saveModalToast.classList.add("hidden");
  renderSaveModal();
  $saveModal.classList.remove("hidden");
}

function closeSaveModal() {
  clearPendingSaveConfirm();
  if ($saveModal) $saveModal.classList.add("hidden");
}

if ($btnCloseSave) {
  $btnCloseSave.onclick = closeSaveModal;
}
if ($saveModal) {
  $saveModal.addEventListener("click", e => {
    if (e.target === $saveModal) closeSaveModal();
  });
}
if ($btnSaveImport && $saveImportInput) {
  $btnSaveImport.onclick = () => {
    clearPendingSaveConfirm();
    $saveImportInput.value = "";
    $saveImportInput.click();
  };
  $saveImportInput.addEventListener("change", e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importFromJsonString(String(reader.result || ""), { autoLoad: true });
    };
    reader.onerror = () => {
      showSaveToast("讀取本機存檔檔案失敗，請確認檔案可正常存取。", true);
    };
    reader.readAsText(file, "utf-8");
    $saveImportInput.value = "";
  });
}
if ($btnSaveExportCurrent) {
  $btnSaveExportCurrent.onclick = () => {
    clearPendingSaveConfirm();
    exportCurrentJson();
  };
}
if ($btnSaveGoTitle) {
  $btnSaveGoTitle.onclick = () => {
    const confirmKey = "go-title";
    if (!pendingSaveConfirm || pendingSaveConfirm.key !== confirmKey) {
      armSaveConfirm(confirmKey);
      return;
    }
    clearPendingSaveConfirm();
    if (latestSafeSnapshot && !gameOver) {
      writeAutoSave(latestSafeSnapshot);
    }
    runSessionId++;
    isBattleDrawerActive = false;
    if ($battleIntroOverlay) $battleIntroOverlay.classList.remove("active");
    if ($battleDrawer) $battleDrawer.classList.remove("open");
    enemy = null;
    closeSaveModal();
    goTitle();
  };
}
if ($btnContinue) {
  $btnContinue.onclick = () => {
    loadLatestSave();
  };
}
if ($btnTitleSaves) {
  $btnTitleSaves.onclick = () => openSaveModal("title");
}

// 初始化標題畫面「繼續冒險」按鈕狀態，並掛載公開 API 供測試與待辦 #23 離線下載整合
refreshTitleContinueButton();
window.SaveSystem = {
  getStore: getSaveStore,
  saveToSlot: saveCurrentToSlot,
  loadSlot: loadSaveSlot,
  loadLatest: loadLatestSave,
  deleteSlot: deleteSaveSlot,
  clearAutoSave,
  exportRecordJson,
  exportCurrentJson,
  importFromJsonString,
  openModal: openSaveModal,
  closeModal: closeSaveModal,
  refreshTitleContinueButton,
};

/* =========================================================
   遊戲內「退出」視窗模組（存檔並退出／直接退出放棄本局／返回）
   ========================================================= */
const $exitModal = document.getElementById("exit-modal");
const $btnCloseExit = document.getElementById("btn-close-exit");
const $exitModalNotice = document.getElementById("exit-modal-notice");
const $exitModalToast = document.getElementById("exit-modal-toast");
const $exitMenuView = document.getElementById("exit-menu-view");
const $exitSlotsView = document.getElementById("exit-slots-view");
const $btnExitSave = document.getElementById("btn-exit-save");
const $btnExitDirect = document.getElementById("btn-exit-direct");
const $btnExitCancel = document.getElementById("btn-exit-cancel");
const $btnExitSlotsBack = document.getElementById("btn-exit-slots-back");
const $exitSlotList = document.getElementById("exit-slot-list");
const $btnExitExportJson = document.getElementById("btn-exit-export-json");

let pendingExitConfirm = null;
let exitToastTimer = null;

function clearPendingExitConfirm() {
  if (pendingExitConfirm && pendingExitConfirm.timerId) {
    clearTimeout(pendingExitConfirm.timerId);
  }
  pendingExitConfirm = null;
}

function showExitToast(message, isError = false) {
  if (!$exitModalToast) return;
  if (exitToastTimer) clearTimeout(exitToastTimer);
  $exitModalToast.textContent = message;
  $exitModalToast.classList.toggle("is-error", !!isError);
  $exitModalToast.classList.remove("hidden");
  exitToastTimer = setTimeout(() => {
    if ($exitModalToast) $exitModalToast.classList.add("hidden");
  }, 4000);
}

function armExitConfirm(confirmKey, onExpireRender) {
  clearPendingExitConfirm();
  const timerId = setTimeout(() => {
    pendingExitConfirm = null;
    if ($exitModal && !$exitModal.classList.contains("hidden") && typeof onExpireRender === "function") {
      onExpireRender();
    }
  }, 3500);
  pendingExitConfirm = { key: confirmKey, timerId };
  if (typeof onExpireRender === "function") onExpireRender();
}

function exitToTitleClean(clearAuto) {
  clearPendingExitConfirm();
  closeExitModal();
  closeSaveModal();
  closeHistoryModal();
  closeTesterModal();
  closeSkillChoiceModal();
  closeAccessoryChoiceModal();
  if (clearAuto) {
    clearAutoSave();
    latestSafeSnapshot = null;
    isAtSafeCheckpoint = false;
  }
  runSessionId++;
  isBattleDrawerActive = false;
  if ($battleIntroOverlay) $battleIntroOverlay.classList.remove("active");
  if ($battleDrawer) $battleDrawer.classList.remove("open");
  enemy = null;
  goTitle();
}

function renderExitNotice() {
  if (!$exitModalNotice) return;
  const notices = [];
  let isWarn = false;
  if (saveStorageRestricted) {
    notices.push("⚠️ 瀏覽器目前限制本機存檔，建議於「存檔並退出」內順便匯出 .json 備份。");
    isWarn = true;
  }
  if (!isAtSafeCheckpoint && latestSafeSnapshot && !gameOver) {
    notices.push("⚔️ 目前正處於戰鬥或事件中：「存檔並退出」將保存本回合開始前的安全節點。");
  } else if (gameOver || !latestSafeSnapshot) {
    notices.push("ℹ️ 本局已結束或尚未進入安全節點，目前僅提供「直接退出」或「返回遊戲」。");
  }
  if (notices.length > 0) {
    $exitModalNotice.innerHTML = notices.map(t => `<div>${escapeHtml(t)}</div>`).join("");
    $exitModalNotice.classList.toggle("is-warn", isWarn);
    $exitModalNotice.classList.remove("hidden");
  } else {
    $exitModalNotice.textContent = "";
    $exitModalNotice.classList.add("hidden");
  }
}

function renderExitMenuView() {
  if ($exitMenuView) $exitMenuView.classList.remove("hidden");
  if ($exitSlotsView) $exitSlotsView.classList.add("hidden");
  renderExitNotice();

  const canSaveHere = !!latestSafeSnapshot && !gameOver;
  if ($btnExitSave) $btnExitSave.disabled = !canSaveHere;

  if ($btnExitDirect) {
    const isConfirming = !!(pendingExitConfirm && pendingExitConfirm.key === "direct-exit");
    $btnExitDirect.classList.toggle("is-confirming", isConfirming);
    const $main = $btnExitDirect.querySelector(".exit-btn-main");
    const $sub = $btnExitDirect.querySelector(".exit-btn-sub");
    if ($main) {
      $main.textContent = isConfirming ? "⚠️ 確認直接退出（放棄本局）？" : "🚪 直接退出（放棄本局）";
    }
    if ($sub) {
      $sub.textContent = isConfirming
        ? "再次點擊將清除本局自動存檔並返回標題（手動存檔槽 1–3 不受影響）"
        : "清除本局自動存檔並返回標題（手動存檔槽 1–3 保留）";
    }
  }
}

function renderExitSlotPicker() {
  if (!$exitSlotList) return;
  if ($exitMenuView) $exitMenuView.classList.add("hidden");
  if ($exitSlotsView) $exitSlotsView.classList.remove("hidden");
  renderExitNotice();

  const store = getSaveStore();
  let html = "";

  // 1. 自動存檔槽
  const autoRec = store.auto;
  html += `
    <div class="save-slot-card is-auto${autoRec ? " has-data" : ""}">
      <div class="save-slot-top">
        <span class="save-slot-title">⭐ 自動存檔</span>
        <span class="save-slot-time">${autoRec ? escapeHtml(formatSaveTimestamp(autoRec.savedAt)) : "尚無紀錄"}</span>
      </div>
      ${autoRec ? buildSaveCardMetaHtml(autoRec) : '<div class="save-slot-empty">儲存至自動存檔，標題頁將顯示「繼續冒險」。</div>'}
      <div class="save-slot-actions">
        <button type="button" class="save-act-btn btn-save" data-exit-slot="auto">存至自動存檔並退出</button>
      </div>
    </div>`;

  // 2. 手動存檔槽 1～3
  for (let i = 0; i < SAVE_MANUAL_SLOT_COUNT; i++) {
    const rec = store.slots[i];
    const confirmKey = `exit-overwrite-${i}`;
    const isConfirming = !!(pendingExitConfirm && pendingExitConfirm.key === confirmKey);
    const btnLabel = isConfirming ? "確認覆蓋並退出？" : (rec ? "覆蓋此槽並退出" : "存至此槽並退出");

    html += `
      <div class="save-slot-card${rec ? " has-data" : ""}">
        <div class="save-slot-top">
          <span class="save-slot-title">📌 手動存檔槽 ${i + 1}</span>
          <span class="save-slot-time">${rec ? escapeHtml(formatSaveTimestamp(rec.savedAt)) : "空槽位"}</span>
        </div>
        ${rec ? buildSaveCardMetaHtml(rec) : '<div class="save-slot-empty">空槽位，點擊即可儲存當前安全節點並返回標題。</div>'}
        <div class="save-slot-actions">
          <button type="button" class="save-act-btn btn-save${isConfirming ? " is-confirming" : ""}" data-exit-slot="${i}">${btnLabel}</button>
        </div>
      </div>`;
  }

  $exitSlotList.innerHTML = html;

  $exitSlotList.querySelectorAll("button[data-exit-slot]").forEach(btn => {
    btn.onclick = () => {
      const target = btn.dataset.exitSlot;
      if (!latestSafeSnapshot || gameOver) {
        showExitToast("目前沒有可儲存的安全進度。", true);
        return;
      }
      if (target === "auto") {
        clearPendingExitConfirm();
        writeAutoSave(latestSafeSnapshot);
        exitToTitleClean(false);
        return;
      }
      const idx = parseInt(target, 10);
      const curStore = getSaveStore();
      const hasExisting = !!(curStore.slots[idx]);
      const confirmKey = `exit-overwrite-${idx}`;
      if (hasExisting && (!pendingExitConfirm || pendingExitConfirm.key !== confirmKey)) {
        armExitConfirm(confirmKey, renderExitSlotPicker);
        return;
      }
      clearPendingExitConfirm();
      const res = saveCurrentToSlot(idx);
      if (res.ok) {
        writeAutoSave(latestSafeSnapshot);
        exitToTitleClean(false);
      } else {
        showExitToast(res.error || "儲存失敗。", true);
      }
    };
  });
}

function openExitModal() {
  if (!$exitModal) return;
  clearPendingExitConfirm();
  if ($exitModalToast) $exitModalToast.classList.add("hidden");
  renderExitMenuView();
  $exitModal.classList.remove("hidden");
}

function closeExitModal() {
  clearPendingExitConfirm();
  if ($exitModal) $exitModal.classList.add("hidden");
}

if ($btnCloseExit) $btnCloseExit.onclick = closeExitModal;
if ($btnExitCancel) $btnExitCancel.onclick = closeExitModal;
if ($exitModal) {
  $exitModal.addEventListener("click", e => {
    if (e.target === $exitModal) closeExitModal();
  });
}
if ($btnExitSave) {
  $btnExitSave.onclick = () => {
    if (!latestSafeSnapshot || gameOver) {
      showExitToast("目前沒有可儲存的安全進度。", true);
      return;
    }
    clearPendingExitConfirm();
    renderExitSlotPicker();
  };
}
if ($btnExitDirect) {
  $btnExitDirect.onclick = () => {
    const confirmKey = "direct-exit";
    if (!pendingExitConfirm || pendingExitConfirm.key !== confirmKey) {
      armExitConfirm(confirmKey, renderExitMenuView);
      return;
    }
    exitToTitleClean(true);
  };
}
if ($btnExitSlotsBack) {
  $btnExitSlotsBack.onclick = () => {
    clearPendingExitConfirm();
    renderExitMenuView();
  };
}
if ($btnExitExportJson) {
  $btnExitExportJson.onclick = () => {
    const ok = exportCurrentJson();
    if (ok) {
      showExitToast("已匯出 .json 存檔備份，可接著選擇槽位退出！", false);
    } else {
      showExitToast("目前沒有可匯出的安全進度。", true);
    }
  };
}

window.ExitModal = {
  open: openExitModal,
  close: closeExitModal,
  exitDirect: () => exitToTitleClean(true),
  saveAndExit: (slotKey = "auto") => {
    if (!latestSafeSnapshot || gameOver) return false;
    if (slotKey === "auto") {
      writeAutoSave(latestSafeSnapshot);
      exitToTitleClean(false);
      return true;
    }
    const res = saveCurrentToSlot(slotKey);
    if (!res.ok) return false;
    writeAutoSave(latestSafeSnapshot);
    exitToTitleClean(false);
    return true;
  },
};

/* =========================================================
   待辦 #23 新增：方案 2B — 一鍵下載單檔離線版 ＋ PWA 離線安裝與自動更新（gemini_v3）
   ========================================================= */
const OFFLINE_FILENAME = "勇者與魔王_v3_離線版.html";
const $btnInstallPwa = document.getElementById("btn-install-pwa");
const $btnDownloadOffline = document.getElementById("btn-download-offline");
const $titleToast = document.getElementById("title-toast");
const $pwaUpdateBanner = document.getElementById("pwa-update-banner");
const $btnPwaApplyUpdate = document.getElementById("btn-pwa-apply-update");
const $btnPwaDismissUpdate = document.getElementById("btn-pwa-dismiss-update");

let titleToastTimer = null;
let isDownloadingOffline = false;
let deferredInstallPrompt = null;
let swRegistrationRef = null;
let pendingWaitingWorker = null;
let swControllerReloading = false;

function showTitleToast(message, variant = "info", durationMs = 6000) {
  if (!$titleToast) return;
  if (titleToastTimer) clearTimeout(titleToastTimer);
  $titleToast.textContent = message;
  $titleToast.classList.remove("hidden", "is-ok", "is-error");
  if (variant === "ok") $titleToast.classList.add("is-ok");
  else if (variant === "error") $titleToast.classList.add("is-error");
  if (durationMs > 0) {
    titleToastTimer = setTimeout(() => {
      if ($titleToast) $titleToast.classList.add("hidden");
    }, durationMs);
  }
}

function isSingleFileRuntime() {
  return !document.querySelector('script[src="game.js"]') && !document.querySelector('link[href="style.css"]');
}

function isStandalonePwaMode() {
  try {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
      || window.navigator.standalone === true;
  } catch (e) {
    return false;
  }
}

function isIosSafariBrowser() {
  const ua = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isIos && isSafari;
}

function isPwaOriginSupported() {
  const proto = window.location.protocol;
  const host = window.location.hostname;
  return proto === "https:" || host === "localhost" || host === "127.0.0.1";
}

async function buildCleanOfflineHtml() {
  // 情況 A：單一檔案版運行時 — 深層複製目前 documentElement 並徹底淨化執行期髒狀態
  if (isSingleFileRuntime()) {
    try {
      const clone = document.documentElement.cloneNode(true);
      clone.removeAttribute("style");

      // 清除外部 PWA 連結（單檔離線版無外部依賴）
      clone.querySelectorAll('link[rel="manifest"], link[rel="icon"], link[rel="apple-touch-icon"]').forEach(el => el.remove());

      // 移除動態產生之覆蓋層與彈窗
      ["skill-choice-modal", "accessory-choice-modal", "endgame-bg-fx"].forEach(id => {
        const el = clone.querySelector("#" + id);
        if (el) el.remove();
      });
      clone.querySelectorAll(".rage-crimson-flash-overlay, .fx-flying-dot, .skill-energy-ripple, .float-plus-badge, .falling-garbled-char").forEach(el => el.remove());

      const bodyEl = clone.querySelector("body");
      if (bodyEl) {
        bodyEl.className = "";
        bodyEl.removeAttribute("style");
      }

      // 恢復標題畫面與主選單至乾淨初始狀態
      const titleEl = clone.querySelector("#title-screen");
      if (titleEl) {
        titleEl.classList.remove("hidden", "enter");
      }
      const titleMainMenu = clone.querySelector("#title-main-menu");
      if (titleMainMenu) titleMainMenu.classList.remove("hidden");
      const titleModeMenu = clone.querySelector("#title-mode-menu");
      if (titleModeMenu) titleModeMenu.classList.add("hidden");

      const hideIds = [
        "intro-screen", "compendium-screen", "game",
        "save-modal", "exit-modal", "history-modal", "tester-modal",
        "equip-anim-overlay", "text-fade-overlay", "skill-acquire-overlay",
        "btn-continue", "btn-install-pwa", "title-toast", "pwa-update-banner",
      ];
      hideIds.forEach(id => {
        const el = clone.querySelector("#" + id);
        if (el) {
          el.classList.add("hidden");
          el.classList.remove("enter", "show", "animating", "card-in", "with-scanline", "is-ok", "is-error");
        }
      });

      const continueBtn = clone.querySelector("#btn-continue");
      if (continueBtn) continueBtn.textContent = "";
      const toastEl = clone.querySelector("#title-toast");
      if (toastEl) toastEl.textContent = "";
      const dlBtn = clone.querySelector("#btn-download-offline");
      if (dlBtn) dlBtn.removeAttribute("disabled");

      const clearIds = [
        "status", "log", "battle-log", "choices",
        "history-content", "tester-floor-list", "save-slots-container", "exit-slot-list",
        "fx-flight-layer", "title-logo", "title-sub", "intro-box", "compendium-box",
        "battle-drawer-title",
      ];
      clearIds.forEach(id => {
        const el = clone.querySelector("#" + id);
        if (el) {
          el.innerHTML = "";
          el.removeAttribute("style");
        }
      });

      const enemyPanelEl = clone.querySelector("#enemy-panel");
      if (enemyPanelEl) {
        enemyPanelEl.className = "hidden";
        enemyPanelEl.removeAttribute("style");
        enemyPanelEl.innerHTML = '<div class="enemy-panel-slash" aria-hidden="true"></div>';
      }

      const dialogueStageEl = clone.querySelector("#dialogue-stage");
      if (dialogueStageEl) {
        dialogueStageEl.className = "";
        dialogueStageEl.removeAttribute("style");
        const fxLayer = dialogueStageEl.querySelector("#dialogue-fx-layer");
        if (fxLayer) fxLayer.remove();
      }

      const battleDrawerEl = clone.querySelector("#battle-drawer");
      if (battleDrawerEl) battleDrawerEl.classList.remove("open");
      const battleIntroEl = clone.querySelector("#battle-intro-overlay");
      if (battleIntroEl) battleIntroEl.classList.remove("active");
      const fadeEl = clone.querySelector("#fade");
      if (fadeEl) fadeEl.classList.remove("on");
      const storyEl = clone.querySelector("#story");
      if (storyEl) {
        storyEl.classList.remove("show");
        storyEl.removeAttribute("style");
        const stText = storyEl.querySelector(".text");
        if (stText) {
          stText.innerHTML = "";
          stText.removeAttribute("style");
        }
      }
      const diceEl = clone.querySelector("#dice");
      if (diceEl) diceEl.classList.remove("show");
      const pokerEl = clone.querySelector("#poker-draw");
      if (pokerEl) {
        pokerEl.classList.remove("show");
        pokerEl.querySelectorAll(".deck-card, .drawn-face.back, .drawn-face.front").forEach(el => {
          el.innerHTML = "";
        });
      }
      const animWrap = clone.querySelector("#anim-stage-wrap");
      if (animWrap) animWrap.classList.remove("collapsed");
      const animLabel = clone.querySelector("#anim-stage-label");
      if (animLabel) animLabel.textContent = "第 1 層【殘墨林徑】｜探索中｜勇者侵蝕 0%";

      // 檢核魔王 Base64 圖片完整存在
      const bossImg = clone.querySelector("#boss-appear img");
      const bossSrc = bossImg ? (bossImg.getAttribute("src") || "") : "";
      if (!bossSrc.startsWith("data:image/webp;base64,") || bossSrc.length < 20000) {
        return { ok: false, error: "封裝檢核失敗：未偵測到完整的內嵌圖片資源。" };
      }

      const html = "<!DOCTYPE html>\n" + clone.outerHTML;
      return { ok: true, html, filename: OFFLINE_FILENAME };
    } catch (e) {
      return { ok: false, error: "封裝單檔離線版時發生異常，請稍後再試。" };
    }
  }

  // 情況 C：多檔版且 file: 協定（瀏覽器基於安全政策阻擋跨檔 fetch）
  if (window.location.protocol === "file:") {
    return {
      ok: false,
      error: "目前為本機多檔模式（瀏覽器限制跨檔讀取）：請直接開啟或分享同資料夾內的「index_單一檔案版.html」即可完整離線遊玩！",
    };
  }

  // 情況 B：多檔版且 http: / https:（例如 GitHub Pages 或本機伺服器）— 並行抓取 7 檔並組裝乾淨單檔 HTML
  const assetUrls = [
    "./index.html",
    "./style.css",
    "./config.js",
    "./data.js",
    "./sprites_v2.js",
    "./anim_stage.js",
    "./game.js",
  ];
  try {
    const texts = await Promise.all(
      assetUrls.map(async (url) => {
        const res = await fetch(url, { cache: "no-cache" });
        if (!res.ok) throw new Error(`無法載入 ${url}（HTTP ${res.status}）`);
        return await res.text();
      })
    );
    const [rawIndex, rawCss, rawConfig, rawData, rawSprites, rawAnim, rawGame] = texts;

    const styleCloseTag = "</sty" + "le>";
    const scriptCloseTag = "</scr" + "ipt>";

    let merged = rawIndex.replace(/<!--\s*PWA_EXTERNAL_LINKS_START\s*-->[\s\S]*?<!--\s*PWA_EXTERNAL_LINKS_END\s*-->\s*/g, "");
    merged = merged.replace(/<link\s+rel="stylesheet"\s+href="style\.css"\s*\/?>/i, () => `<style>\n${rawCss}\n${styleCloseTag}`);

    const scriptPairs = [
      ["config.js", rawConfig],
      ["data.js", rawData],
      ["sprites_v2.js", rawSprites],
      ["anim_stage.js", rawAnim],
      ["game.js", rawGame],
    ];
    for (const [srcName, code] of scriptPairs) {
      const re = new RegExp(`<script\\s+src="${srcName.replace(".", "\\.")}"\\s*><\\/scr` + `ipt>`, "i");
      if (!re.test(merged)) {
        return { ok: false, error: `封裝失敗：找不到腳本載入標籤 ${srcName}。` };
      }
      merged = merged.replace(re, () => `<script>\n${code}\n${scriptCloseTag}`);
    }

    if (!merged.includes("data:image/webp;base64,")) {
      return { ok: false, error: "封裝檢核失敗：未偵測到內嵌魔王圖片資源。" };
    }

    return { ok: true, html: merged, filename: OFFLINE_FILENAME };
  } catch (e) {
    return {
      ok: false,
      error: `封裝離線單檔版失敗（${e && e.message ? e.message : "網路連線異常"}），請確認連線後再試。`,
    };
  }
}

async function downloadOfflineSingleFile() {
  if (isDownloadingOffline) return { ok: false, error: "正在打包下載中，請稍候。" };
  isDownloadingOffline = true;
  if ($btnDownloadOffline) $btnDownloadOffline.disabled = true;
  showTitleToast("⏳ 正在封裝離線單檔版（v3），請稍候……", "info", 0);

  try {
    const res = await buildCleanOfflineHtml();
    if (!res.ok) {
      showTitleToast(`⚠️ ${res.error}`, "error", 9000);
      return res;
    }
    const blob = new Blob([res.html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = res.filename || OFFLINE_FILENAME;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { URL.revokeObjectURL(url); }, 3000);
    showTitleToast(
      `✅ 已開始下載「${res.filename || OFFLINE_FILENAME}」！雙擊檔案即可完全離線遊玩；若要跨裝置延續進度，可透過「存檔管理 → 匯出 .json」。`,
      "ok",
      8500
    );
    return { ok: true, filename: res.filename || OFFLINE_FILENAME };
  } catch (e) {
    const err = "觸發下載離線單檔版時發生異常，請稍後再試。";
    showTitleToast(`⚠️ ${err}`, "error", 7000);
    return { ok: false, error: err };
  } finally {
    isDownloadingOffline = false;
    if ($btnDownloadOffline) $btnDownloadOffline.disabled = false;
  }
}

function showPwaUpdateBanner(waitingWorker) {
  pendingWaitingWorker = waitingWorker || pendingWaitingWorker;
  if ($pwaUpdateBanner && pendingWaitingWorker) {
    $pwaUpdateBanner.classList.remove("hidden");
  }
}

function hidePwaUpdateBanner() {
  if ($pwaUpdateBanner) $pwaUpdateBanner.classList.add("hidden");
}

async function promptPwaInstall() {
  if (isStandalonePwaMode()) {
    showTitleToast("✅ 你目前已在已安裝的離線 App 模式中遊玩！", "ok", 5000);
    return { ok: true, outcome: "already-installed" };
  }
  if (deferredInstallPrompt) {
    try {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice && choice.outcome === "accepted") {
        if ($btnInstallPwa) $btnInstallPwa.classList.add("hidden");
        showTitleToast("✅ 已接受安裝離線 App！安裝完成後可從桌面直接離線遊玩並自動更新。", "ok", 7000);
        return { ok: true, outcome: "accepted" };
      }
      showTitleToast("ℹ️ 已取消安裝，之後隨時可再點此按鈕安裝離線 App。", "info", 5000);
      return { ok: false, outcome: "dismissed" };
    } catch (e) {
      showTitleToast("⚠️ 無法開啟安裝對話框，請透過瀏覽器選單手動『安裝應用程式』。", "error", 6500);
      return { ok: false, outcome: "error" };
    }
  }
  if (isIosSafariBrowser() && window.location.protocol === "https:") {
    showTitleToast(
      "📱 iOS 安裝步驟：點擊 Safari 工具列的「分享」按鈕（方框向上箭頭）→ 往下滑選擇「加入主畫面」→ 點擊「新增」，即可離線遊玩並自動更新！",
      "info",
      11000
    );
    return { ok: true, outcome: "ios-guide" };
  }
  showTitleToast("ℹ️ 請透過瀏覽器網址列右側或選單中的「安裝應用程式／加入主畫面」進行安裝。", "info", 6500);
  return { ok: false, outcome: "unavailable" };
}

async function checkForUpdates() {
  if (!swRegistrationRef || typeof swRegistrationRef.update !== "function") {
    return { ok: false, hasUpdate: false };
  }
  try {
    await swRegistrationRef.update();
    if (swRegistrationRef.waiting) {
      showPwaUpdateBanner(swRegistrationRef.waiting);
      return { ok: true, hasUpdate: true };
    }
    return { ok: true, hasUpdate: false };
  } catch (e) {
    return { ok: false, hasUpdate: false };
  }
}

function initPwaAndOfflineControls() {
  if ($btnDownloadOffline) {
    $btnDownloadOffline.onclick = () => {
      downloadOfflineSingleFile();
    };
  }
  if ($btnInstallPwa) {
    $btnInstallPwa.onclick = () => {
      promptPwaInstall();
    };
  }
  if ($btnPwaApplyUpdate) {
    $btnPwaApplyUpdate.onclick = () => {
      if (pendingWaitingWorker) {
        pendingWaitingWorker.postMessage({ type: "SKIP_WAITING" });
      } else if (swRegistrationRef && swRegistrationRef.waiting) {
        swRegistrationRef.waiting.postMessage({ type: "SKIP_WAITING" });
      }
      hidePwaUpdateBanner();
    };
  }
  if ($btnPwaDismissUpdate) {
    $btnPwaDismissUpdate.onclick = hidePwaUpdateBanner;
  }

  // 單一檔案版或非安全協定（file:）下不註冊 Service Worker，避免無謂 console 報錯
  if (isSingleFileRuntime() || !isPwaOriginSupported()) {
    return;
  }

  // iOS Safari（HTTPS 且尚未安裝為獨立 App）：顯示安裝按鈕，點擊呈現加入主畫面步驟
  if (isIosSafariBrowser() && window.location.protocol === "https:" && !isStandalonePwaMode() && $btnInstallPwa) {
    $btnInstallPwa.classList.remove("hidden");
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if ($btnInstallPwa && !isStandalonePwaMode()) {
      $btnInstallPwa.classList.remove("hidden");
    }
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if ($btnInstallPwa) $btnInstallPwa.classList.add("hidden");
    showTitleToast("🎉 《勇者與魔王》離線 App 安裝完成！往後斷網也能開啟，連網時自動檢查更新。", "ok", 7500);
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (swControllerReloading) return;
      swControllerReloading = true;
      window.location.reload();
    });

    navigator.serviceWorker.register("./sw.js").then((reg) => {
      swRegistrationRef = reg;
      if (reg.waiting && navigator.serviceWorker.controller) {
        showPwaUpdateBanner(reg.waiting);
      }
      reg.addEventListener("updatefound", () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener("statechange", () => {
          if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
            showPwaUpdateBanner(newWorker);
          }
        });
      });
    }).catch(() => {
      // 忽略受限瀏覽器環境下的 SW 註冊失敗，維持純網頁與單檔下載正常運作
    });
  }
}

initPwaAndOfflineControls();
window.OfflineSystem = {
  version: GAME_VERSION,
  isSingleFileRuntime,
  buildCleanOfflineHtml,
  downloadOfflineSingleFile,
  promptPwaInstall,
  checkForUpdates,
};
