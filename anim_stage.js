// =========================================================================
// 《勇者與魔王》gemini_v2 暗黑16位元像素動畫舞台引擎 (anim_stage.js)
// 整合：15隻普通怪（含5隻全螢幕延伸光束＋#15純像素動態火束）、
//      Boss #01 前勇者魔王（12幀含掙扎自刺）、
//      Boss #02 文字魔王（100%純活體動態文字 @$+%^&¥ -> 文字.沙坦）、
//      主角勇者背面視角（36幀：4階段文字侵蝕×待機／步行／揮劍，無勝利轉身）
// =========================================================================
(function () {
  "use strict";

  const W = 960, H = 420;
  let canvas = null, ctx = null, labelEl = null, wrapEl = null, toggleBtn = null;
  let collapsed = false;
  let ready = false;

  // 載入精靈圖片
  const IMG = { bg: null, bgSanctuary: null, hero: { erosion: [], walk: [], atk: [] }, boss1: { idle: [], atk: [], stab: [] }, monsters: {} };
  function loadImg(src) { const i = new Image(); i.src = src; return i; }
  function initSprites() {
    const S = window.SPRITES_V2;
    if (!S) return;
    IMG.bg = loadImg(S.bg);
    if (S.bgSanctuary) IMG.bgSanctuary = loadImg(S.bgSanctuary);
    IMG.hero.erosion = S.hero.erosion.map(loadImg);
    IMG.hero.walk = S.hero.walk.map(arr => arr.map(loadImg));
    IMG.hero.atk  = S.hero.atk.map(arr => arr.map(loadImg));
    IMG.boss1.idle = S.boss1.idle.map(loadImg);
    IMG.boss1.atk  = S.boss1.atk.map(loadImg);
    IMG.boss1.stab = S.boss1.stab.map(loadImg);
    Object.keys(S.monsters).forEach(name => {
      const m = S.monsters[name];
      IMG.monsters[name] = {
        color: m.color, h: m.h, float: m.float, beam: m.beam, shake: m.shake,
        idle: m.idle.map(loadImg),
        atk:  m.atk.map(loadImg),
      };
    });
    ready = true;
  }

  // #15 文字同化核心專用 16-bit 像素光束離屏緩衝畫布
  const BW = 210, BH = 64;
  const bCanvas = document.createElement("canvas");
  bCanvas.width = BW; bCanvas.height = BH;
  const bctx = bCanvas.getContext("2d");

  // Boss #02 文字魔王活體文字節點
  const GLITCH_CHARS = ["@", "$", "+", "%", "^", "&", "¥", "#", "!", "?", "§", "¤", "0", "1", "※", "≠"];
  const SATAN_CHARS  = ["文", "字", "沙", "坦", "蝕", "滅", "虛", "無", "淵", "罪", "原", "典", "終", "焉", "裂", "獄"];
  const boss2Nodes = [];
  (function buildBoss2Nodes() {
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2, r = 26 + (i % 3) * 6;
      boss2Nodes.push({ part: "head", bx: Math.cos(a) * r * 0.9, by: -72 + Math.sin(a) * r, phase: i * 0.4, sz: 11 + (i % 3) * 2 });
    }
    for (const side of [-1, 1]) {
      for (let k = 0; k < 11; k++) {
        const u = k / 10;
        boss2Nodes.push({ part: "horn", bx: side * (18 + u * 42 + Math.sin(u * Math.PI) * 10), by: -95 - u * 48 + u * u * 12, phase: k * 0.5 + side, sz: 12 - Math.floor(u * 3) });
      }
    }
    for (let y = -38; y <= 76; y += 12) {
      const width = y < 10 ? 58 - Math.abs(y + 18) * 0.45 : 46 - (y - 10) * 0.35;
      const count = Math.max(4, Math.floor(width / 11));
      for (let j = 0; j < count; j++) {
        const u = count === 1 ? 0 : (j / (count - 1)) * 2 - 1;
        boss2Nodes.push({ part: "torso", bx: u * width, by: y, phase: (y + j * 17) * 0.15, sz: 11 + ((j + y) & 2) });
      }
    }
    for (const side of [-1, 1]) {
      for (let f = 0; f < 4; f++) {
        for (let step = 1; step <= 9; step++) {
          const u = step / 9;
          boss2Nodes.push({
            part: "wing", side, feather: f, u,
            bx: side * (48 + u * (84 + f * 11)),
            by: -42 + f * 22 - Math.sin(u * Math.PI * 0.8) * (36 - f * 5),
            phase: step * 0.45 + f, sz: 11 - Math.floor(u * 2)
          });
        }
      }
    }
    for (let t = 0; t < 24; t++) {
      const u = (t % 6) / 5, col = Math.floor(t / 6) - 1.5;
      boss2Nodes.push({ part: "tail", bx: col * 20 + Math.sin(u * 4) * 8, by: 80 + u * 56, phase: t * 0.35, sz: 10 });
    }
  })();

  // 方案 A：第 5 階段（100% 完全文字化）勇者周身活體字元池
  const HERO_100_GLYPHS = ["文", "字", "蝕", "墨", "詛", "咒", "@", "$", "%", "¥", "滅", "裂"];

  // 舞台狀態
  const S = {
    floor: 1,
    floorName: "殘墨林徑",
    erosionStage: 0,      // 0..4 (0%, 25%, 50%, 75%, 100%)
    enemyKind: "none",    // "none" | "monster" | "boss1" | "boss2"
    enemyName: "",
    boss2Form: 1,         // 1 = @$+%^&¥, 2 = 文字.沙坦
    heroMode: "idle",     // "idle" | "atk" | "portal" | "vic" | "def"
    heroT: 0,
    enemyMode: "idle",    // "idle" | "atk" | "stab" | "awaken" | "defeat"
    enemyT: 0,
    heroHurtT: 0,
    enemyHurtT: 0,
    shakeT: 0,
    globalT: 0,
    lastStepIdx: -1,
    sparks: [],
    dust: [],
  };
  let pendingTimers = [];
  function scheduleStageTimer(fn, ms) {
    const id = setTimeout(() => {
      pendingTimers = pendingTimers.filter(t => t !== id);
      fn();
    }, ms);
    pendingTimers.push(id);
    return id;
  }
  function clearStageTimers() {
    pendingTimers.forEach(id => clearTimeout(id));
    pendingTimers = [];
  }

  function easeOutCubic(x) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3); }
  function addSparks(x, y, col, n, vxBias) {
    for (let i = 0; i < (n || 20); i++) {
      const a = Math.random() * Math.PI * 2, sp = 55 + Math.random() * 200;
      S.sparks.push({ x, y, vx: Math.cos(a) * sp + (vxBias || 0), vy: Math.sin(a) * sp - 40, life: 1, col, sz: 2 + Math.floor(Math.random() * 3) });
    }
  }
  function addFootDust(x, y, scale, isEroded) {
    for (let i = 0; i < 7; i++) {
      S.dust.push({
        x: x + (Math.random() - 0.5) * 16 * scale, y: y + (Math.random() - 0.5) * 3,
        vx: (Math.random() - 0.5) * 48 * scale, vy: -(16 + Math.random() * 28) * scale,
        life: 1, r: (3.5 + Math.random() * 4.5) * scale,
        col: isEroded && i % 3 === 0 ? "rgba(239,68,68,0.55)" : "rgba(180,190,210,0.45)"
      });
    }
  }

  function drawPortal(px, py, r, t, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = "screen";
    const g = ctx.createRadialGradient(px, py, 6, px, py, r * 1.45);
    g.addColorStop(0.0, "rgba(233, 213, 255, 0.96)");
    g.addColorStop(0.35, "rgba(168, 85, 247, 0.85)");
    g.addColorStop(0.7, "rgba(79, 70, 229, 0.45)");
    g.addColorStop(1.0, "rgba(30, 27, 75, 0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(px, py, r * 0.72, r * 1.15, 0, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = k === 0 ? "#e9d5ff" : "#a855f7";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const rot = t * (2.2 + k) * (k % 2 === 0 ? 1 : -1);
      ctx.ellipse(px, py, r * (0.45 + k * 0.14), r * (0.78 + k * 0.16), 0, rot, rot + Math.PI * 1.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5 隻射線怪專屬無縫延伸光束
  function drawCustomMonsterBeam(kind, sprLeft, sprTop, w, h, len, intensity, t) {
    if (intensity <= 0.03 || len <= 15) return;
    if (kind === "core") {
      // #15 文字同化核心：純 16-bit 低解析度像素動態火焰巨束
      bctx.clearRect(0, 0, BW, BH);
      const midY = BH / 2, startX = BW - 10;
      const span = Math.min(BW - 14, Math.round(len / 2.6));
      const endX = Math.max(5, startX - span);
      const flow = t * 56;
      for (let x = endX; x <= startX; x++) {
        const prog = (startX - x) / Math.max(1, span);
        const env = prog < 0.08 ? (0.65 + 0.35 * (prog / 0.08)) : (prog > 0.88 ? Math.max(0.2, 1 - (prog - 0.88) / 0.14) : 1.0);
        const wT = Math.sin(x * 0.24 + flow * 0.45) * 3.4 + Math.cos(x * 0.5 + flow * 0.7) * 2.0;
        const wB = Math.sin(x * 0.28 + flow * 0.42 + 1.8) * 3.4 + Math.cos(x * 0.46 + flow * 0.65) * 2.0;
        const rOT = Math.max(2, Math.round((12 + wT) * env)), rOB = Math.max(2, Math.round((12 + wB) * env));
        const rMT = Math.max(1, Math.round((7 + wT * 0.55) * env)), rMB = Math.max(1, Math.round((7 + wB * 0.55) * env));
        const rC  = Math.max(1, Math.round((3.2 + Math.sin(x * 0.35 + flow)) * env));
        bctx.fillStyle = "#9e2b00"; bctx.fillRect(x, Math.round(midY - rOT - 2), 1, rOT + rOB + 4);
        bctx.fillStyle = "#d95b00"; bctx.fillRect(x, Math.round(midY - rOT), 1, rOT + rOB);
        bctx.fillStyle = "#ff8c1a"; bctx.fillRect(x, Math.round(midY - rMT), 1, rMT + rMB);
        bctx.fillStyle = "#ffd257"; bctx.fillRect(x, Math.round(midY - rC - 1), 1, rC * 2 + 2);
        bctx.fillStyle = "#fff8dc"; bctx.fillRect(x, Math.round(midY - Math.max(1, rC - 1)), 1, Math.max(2, (rC - 1) * 2));
      }
      for (let i = 0; i < 3; i++) {
        const prog = ((t * 2.2 + i * 0.33) % 1);
        bctx.strokeStyle = i % 2 === 0 ? "#fff2c2" : "#ffae42"; bctx.lineWidth = 1.4;
        bctx.beginPath(); bctx.ellipse(Math.round(startX - 8 - prog * Math.max(8, span - 14)), midY, 3 + prog * 3, 10 + prog * 9, 0, 0, Math.PI * 2); bctx.stroke();
      }
      bctx.fillStyle = "#ff8c1a"; bctx.beginPath(); bctx.arc(startX, midY, 11, 0, Math.PI * 2); bctx.fill();
      bctx.fillStyle = "#fff8dc"; bctx.beginPath(); bctx.arc(startX, midY, 6, 0, Math.PI * 2); bctx.fill();
      bctx.fillStyle = "#ff7b1a"; bctx.beginPath(); bctx.arc(endX + 4, midY, 10, 0, Math.PI * 2); bctx.fill();
      bctx.fillStyle = "#fff8dc"; bctx.beginPath(); bctx.arc(endX + 4, midY, 5, 0, Math.PI * 2); bctx.fill();

      const scale = h / 410;
      const ox = sprLeft + 242 * scale, oy = sprTop + 204 * scale;
      ctx.save();
      ctx.globalAlpha = intensity;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bCanvas, Math.round(ox - startX * 2.6), Math.round(oy - midY * 2.6), Math.round(BW * 2.6), Math.round(BH * 2.6));
      ctx.restore();
      return;
    }

    // #02 漂浮符文妖 / #08 哀號字節幽魂 / #12 虛空斷章巨靈 / #14 王座吟唱主教
    let ox = sprLeft + w * 0.3, oy = sprTop + h * 0.5, ang = Math.PI;
    let cOut = "rgba(255,130,140,0.92)", cMid = "rgba(255,170,175,1)", cCore = "rgba(255,248,250,1)", cArc = "#ffb3ba";
    if (kind === "wisp") {
      ox = sprLeft + w * 0.30; oy = sprTop + h * (250.5 / 483); ang = Math.PI;
    } else if (kind === "banshee") {
      ox = sprLeft + w * 0.27; oy = sprTop + h * (162 / 453); ang = Math.PI - 0.14;
      cOut = "rgba(255,45,55,0.94)"; cMid = "rgba(255,85,85,1)"; cCore = "rgba(255,240,240,1)"; cArc = "#ff5c5c";
    } else if (kind === "djinn") {
      ox = sprLeft + w * 0.26; oy = sprTop + h * (260 / 650); ang = Math.PI;
      cOut = "rgba(255,125,20,0.95)"; cMid = "rgba(255,180,60,1)"; cCore = "rgba(255,252,225,1)"; cArc = "#ffaa33";
    } else if (kind === "bishop") {
      ox = sprLeft + w * 0.21; oy = sprTop + h * (212 / 589); ang = Math.PI + 0.44;
      cOut = "rgba(180,12,18,0.95)"; cMid = "rgba(255,65,65,1)"; cCore = "rgba(255,235,235,1)"; cArc = "#ff5c5c";
    }
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);
    ctx.globalCompositeOperation = "screen";
    const pulse = 0.88 + 0.12 * Math.sin(t * 48);
    ctx.globalAlpha = intensity * 0.72;
    const gO = ctx.createLinearGradient(0, 0, len, 0);
    gO.addColorStop(0, cOut); gO.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gO; ctx.fillRect(0, -24 * pulse, len, 48 * pulse);
    ctx.globalAlpha = intensity * 0.92;
    const gM = ctx.createLinearGradient(0, 0, len, 0);
    gM.addColorStop(0, cMid); gM.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gM; ctx.fillRect(0, -11 * pulse, len, 22 * pulse);
    ctx.globalAlpha = intensity * 0.96;
    ctx.fillStyle = cCore; ctx.fillRect(0, -4 * pulse, len * 0.9, 8 * pulse);
    ctx.strokeStyle = cArc; ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let x = 0; x <= len * 0.9; x += 16) {
      const y = Math.sin(x * 0.065 - t * 44) * 14;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    const ix = len * 0.88;
    const gI = ctx.createRadialGradient(ix, 0, 3, ix, 0, 32 * pulse);
    gI.addColorStop(0, cCore); gI.addColorStop(0.45, cMid); gI.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gI; ctx.beginPath(); ctx.arc(ix, 0, 32 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function pickBoss2Char(seed, t, isForm2) {
    const pool = isForm2 ? SATAN_CHARS : GLITCH_CHARS;
    return pool[Math.abs(Math.floor(seed * 13 + t * (isForm2 ? 5.5 : 8.5))) % pool.length];
  }

  function drawBoss2(cx, cy, t) {
    const isF2 = S.boss2Form === 2;
    let wingSpread = isF2 ? 1.22 : 0.72, implode = 1.0, scatter = 0;
    let beamInt = 0, beamLen = 520;
    if (S.enemyMode === "atk") {
      const p = Math.min(1, S.enemyT / 1.25);
      if (p < 0.28) implode = 1 - 0.16 * (p / 0.28);
      else if (p < 0.82) {
        const u = (p - 0.28) / 0.54;
        implode = 1.08; wingSpread *= 1.18;
        beamLen = 100 + 420 * Math.min(1, u * 4.0);
        beamInt = Math.min(1, u * 5.0) * (u > 0.8 ? (1 - (u - 0.8) / 0.2) : 1);
      }
      if (p >= 1) { S.enemyMode = "idle"; S.enemyT = 0; }
    } else if (S.enemyMode === "awaken") {
      const p = Math.min(1, S.enemyT / 1.8);
      if (p < 0.45) { implode = 1 - 0.55 * (p / 0.45); scatter = 12 * (p / 0.45); }
      else {
        if (S.boss2Form !== 2) { S.boss2Form = 2; S.shakeT = 1.3; addSparks(cx, cy, "#ffaa33", 40, 0); updateHudLabel(); }
        implode = 0.45 + 0.65 * Math.min(1, ((p - 0.45) / 0.55) * 1.6);
      }
      if (p >= 1) { S.enemyMode = "idle"; S.enemyT = 0; }
    } else if (S.enemyMode === "defeat") {
      const p = Math.min(1, S.enemyT / 1.8);
      scatter = p * 230;
    }
    if (S.enemyHurtT > 0) { scatter += S.enemyHurtT * 22; cx += Math.sin(S.enemyHurtT * 46) * 12 * S.enemyHurtT; }
    const fade = S.enemyMode === "defeat" ? Math.max(0, 1 - S.enemyT / 1.7) : 1;

    ctx.save();
    ctx.globalAlpha = fade * 0.85;
    const gA = ctx.createRadialGradient(cx, cy, 16, cx, cy, isF2 ? 185 : 145);
    gA.addColorStop(0, isF2 ? "rgba(255,80,15,0.34)" : "rgba(220,15,45,0.30)");
    gA.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gA; ctx.beginPath(); ctx.arc(cx, cy, isF2 ? 185 : 145, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    boss2Nodes.forEach((n, idx) => {
      let nx = n.bx * implode, ny = n.by * implode;
      if (n.part === "wing") { nx *= wingSpread; ny += Math.sin(t * 3.8 - n.u * 3.2 + n.feather) * (8 + n.u * 12); }
      else if (n.part === "tail") { nx += Math.sin(t * 4.0 + n.phase) * 7; }
      if (scatter > 0) { const a = n.phase * 7.3; nx += Math.cos(a) * scatter; ny += Math.sin(a) * scatter; }
      const ch = pickBoss2Char(idx + n.phase, t, isF2);
      ctx.font = `bold ${n.sz}px monospace`;
      ctx.globalAlpha = fade * (n.part === "wing" ? 0.82 : 0.96);
      ctx.fillStyle = S.enemyHurtT > 0.4 ? "#ffffff"
        : (n.part === "horn" ? (isF2 ? "#ffd266" : "#ff4d6d")
        : (isF2 ? (idx % 4 === 0 ? "#ffe0a3" : "#e63946") : (idx % 4 === 0 ? "#f8fafc" : "#dc2626")));
      ctx.fillText(ch, cx + nx, cy + ny);
    });
    ctx.globalAlpha = 1;

    if (fade > 0.15) {
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.shadowColor = isF2 ? "#ffaa00" : "#ff0033"; ctx.shadowBlur = 14;
      ctx.font = "bold 17px monospace"; ctx.fillStyle = "#ffffff";
      ctx.fillText(isF2 ? "滅" : "◉", cx - 12 * implode, cy - 72 * implode);
      ctx.fillText(isF2 ? "視" : "◉", cx + 12 * implode, cy - 72 * implode);
      const title = isF2 ? "文字.沙坦" : "@$+%^&¥";
      ctx.font = "bold 18px monospace"; ctx.fillStyle = isF2 ? "#fff3b0" : "#ffe4e6";
      ctx.fillText(title, cx, cy - 10);
      ctx.restore();
    }

    if (beamInt > 0.03 && fade > 0.2) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = beamInt * 0.78;
      const ox = cx - 32, oy = cy - 10, lx = ox - beamLen;
      const gr = ctx.createLinearGradient(ox, oy, lx, oy);
      gr.addColorStop(0, isF2 ? "rgba(255,110,20,0.95)" : "rgba(255,25,50,0.95)");
      gr.addColorStop(1, "rgba(80,0,15,0)");
      ctx.fillStyle = gr; ctx.fillRect(lx, oy - 34, beamLen, 68);
      ctx.restore();
      ctx.font = "bold 14px monospace";
      const pool = isF2 ? SATAN_CHARS : GLITCH_CHARS;
      for (let i = 0; i < 42; i++) {
        const d = ((t * 640 + i * 28) % Math.max(30, beamLen - 16)) + 14;
        ctx.globalAlpha = beamInt * 0.92;
        ctx.fillStyle = i % 3 === 0 ? "#fff" : (isF2 ? "#ffcc44" : "#ff6680");
        ctx.fillText(pool[(i + Math.floor(t * 12)) % pool.length], (cx - 32) - d, (cy - 10) + Math.sin(i * 3.1 + t * 18) * 24);
      }
      ctx.globalAlpha = 1;
    }
  }

  let lastNow = 0;
  function tick(now) {
    if (!lastNow) lastNow = now;
    const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
    if (ready && ctx && !collapsed) {
      S.globalT += dt;
      S.heroT += dt;
      S.enemyT += dt;
      if (S.heroHurtT > 0) S.heroHurtT = Math.max(0, S.heroHurtT - dt * 2.4);
      if (S.enemyHurtT > 0) S.enemyHurtT = Math.max(0, S.enemyHurtT - dt * 2.4);
      if (S.shakeT > 0) S.shakeT = Math.max(0, S.shakeT - dt * 3.2);

      S.sparks.forEach(p => { p.vy += 320 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.45; });
      S.sparks = S.sparks.filter(p => p.life > 0);
      S.dust.forEach(d => { d.x += d.vx * dt; d.y += d.vy * dt; d.r += 9 * dt; d.life -= dt * 2.0; });
      S.dust = S.dust.filter(d => d.life > 0);

      const sx = S.shakeT > 0 ? (Math.random() - 0.5) * 10 * S.shakeT : 0;
      const sy = S.shakeT > 0 ? (Math.random() - 0.5) * 10 * S.shakeT : 0;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = "#000"; ctx.fillRect(-20, -20, W + 40, H + 40);
      const isSanctuaryBg = (S.floor >= 6 || S.enemyKind === "boss1" || S.enemyKind === "boss2");
      const activeBg = (isSanctuaryBg && IMG.bgSanctuary && IMG.bgSanctuary.complete && IMG.bgSanctuary.naturalHeight > 0)
        ? IMG.bgSanctuary
        : IMG.bg;
      if (activeBg && activeBg.complete && activeBg.naturalHeight > 0) {
        ctx.save();
        ctx.globalAlpha = S.enemyKind === "boss2" ? 0.58 : (isSanctuaryBg ? 0.84 : 0.78);
        ctx.drawImage(activeBg, 0, 0, W, H);
        ctx.restore();
      }
      if (S.enemyKind === "boss2") {
        ctx.save();
        ctx.fillStyle = S.boss2Form === 2 ? "rgba(90, 6, 18, 0.34)" : "rgba(48, 8, 72, 0.32)";
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      const vig = ctx.createRadialGradient(W / 2, H / 2, 140, W / 2, H / 2, 540);
      vig.addColorStop(0, "rgba(0,0,0,0)"); vig.addColorStop(1, "rgba(0,0,0,0.84)");
      ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);

      // 1. 繪製敵方（普通怪 / Boss #01 / Boss #02）
      if (S.enemyKind === "boss2") {
        drawBoss2(W * 0.70, 200 + Math.sin(S.globalT * 2.6) * 8, S.globalT);
      } else if (S.enemyKind === "boss1") {
        let spr = IMG.boss1.idle[Math.floor(S.globalT * 3.5) % 4];
        let ex = W * 0.70, ey = 212, ea = 1.0;
        if (S.enemyMode === "atk") {
          const p = Math.min(1, S.enemyT / 1.02);
          const idx = p < 0.25 ? 0 : (p < 0.50 ? 1 : (p < 0.80 ? 2 : 3));
          spr = IMG.boss1.atk[idx];
          if (idx === 1) ex -= 42 * ((p - 0.25) / 0.25);
          else if (idx === 2) ex -= 55;
          else if (idx === 3) ex -= 55 * (1 - (p - 0.80) / 0.20);
          if (p >= 1) { S.enemyMode = "idle"; S.enemyT = 0; }
        } else if (S.enemyMode === "stab") {
          const p = Math.min(1, S.enemyT / 1.95);
          const idx = p < 0.26 ? 0 : (p < 0.52 ? 1 : (p < 0.78 ? 2 : 3));
          spr = IMG.boss1.stab[idx];
          if (idx === 0 || idx === 2) ex += Math.sin(S.globalT * 42) * 3;
          if (p >= 1) { S.enemyMode = "idle"; S.enemyT = 0; }
        } else if (S.enemyMode === "defeat") {
          ea = Math.max(0, 1 - S.enemyT / 1.2);
        }
        if (S.enemyHurtT > 0) ex += Math.sin(S.enemyHurtT * 42) * 12 * S.enemyHurtT;
        ctx.save(); ctx.globalAlpha = ea * 0.75; ctx.fillStyle = "rgba(0,0,0,0.8)";
        ctx.beginPath(); ctx.ellipse(ex, 355, 108, 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        if (spr && spr.complete && spr.naturalHeight > 0 && ea > 0.02) {
          const eh = 315, ew = eh * (spr.naturalWidth / spr.naturalHeight);
          ctx.save(); ctx.globalAlpha = ea;
          if (S.enemyHurtT > 0.35) ctx.filter = "brightness(4) contrast(1.4)";
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(spr, ex - ew / 2, ey - eh / 2, ew, eh);
          ctx.restore();
        }
      } else if (S.enemyKind === "monster" && IMG.monsters[S.enemyName]) {
        const m = IMG.monsters[S.enemyName];
        let spr = m.idle[Math.floor(S.globalT * 4.0) % 4];
        let ex = W * 0.72, ey = m.float ? (206 + Math.sin(S.globalT * 3.2) * 6) : 230, ea = 1.0;
        let beamInt = 0, beamLen = 470;
        if (S.enemyMode === "atk") {
          const p = Math.min(1, S.enemyT / 1.05);
          const idx = p < 0.24 ? 0 : (p < 0.50 ? 1 : (p < 0.82 ? 2 : 3));
          spr = m.atk[idx];
          if (m.beam) {
            if (idx === 2) {
              const u = (p - 0.50) / 0.32;
              beamLen = 100 + 380 * easeOutCubic(Math.min(1, u * 4.0));
              beamInt = Math.min(1, u * 5.0) * (u > 0.78 ? (1 - (u - 0.78) / 0.22) : 1);
            }
          } else {
            if (idx === 1) ex -= 48 * ((p - 0.24) / 0.26);
            else if (idx === 2) ex -= 62;
            else if (idx === 3) ex -= 62 * (1 - (p - 0.82) / 0.18);
          }
          if (p >= 1) { S.enemyMode = "idle"; S.enemyT = 0; }
        } else if (S.enemyMode === "defeat") {
          ea = Math.max(0, 1 - S.enemyT / 1.1);
        }
        if (S.enemyHurtT > 0) ex += Math.sin(S.enemyHurtT * 42) * 12 * S.enemyHurtT;
        ctx.save(); ctx.globalAlpha = ea * 0.72; ctx.fillStyle = "rgba(0,0,0,0.78)";
        ctx.beginPath(); ctx.ellipse(ex, 355, 92, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        if (spr && spr.complete && spr.naturalHeight > 0 && ea > 0.02) {
          const eh = m.h, ew = eh * (spr.naturalWidth / spr.naturalHeight);
          const sl = ex - ew / 2, st = ey - eh / 2;
          // 非 core 光束繪於底層，core 純像素火束繪於上層
          if (m.beam && m.beam !== "core" && beamInt > 0.03 && ea > 0.2) {
            drawCustomMonsterBeam(m.beam, sl, st, ew, eh, beamLen, beamInt, S.globalT);
          }
          ctx.save(); ctx.globalAlpha = ea;
          if (S.enemyHurtT > 0.35) ctx.filter = "brightness(4) contrast(1.4)";
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(spr, sl, st, ew, eh);
          ctx.restore();
          if (m.beam === "core" && beamInt > 0.03 && ea > 0.2) {
            drawCustomMonsterBeam("core", sl, st, ew, eh, beamLen, beamInt, S.globalT);
          }
        }
      }

      // 2. 繪製主角勇者（嚴格背面視角・5 階段侵蝕 0% / 25% / 50% / 75% / 100% 全對應！）
      const er = Math.max(0, Math.min(4, S.erosionStage));
      const sprIdx = Math.min(3, er);
      let hSpr = IMG.hero.erosion[sprIdx];
      let hx = S.enemyKind === "none" ? W * 0.44 : W * 0.24;
      let hy = 278, hh = 265, ha = 1.0, hTilt = 0, hBob = 0;

      if (S.heroMode === "atk") {
        const p = Math.min(1, S.heroT / 0.90);
        const idx = p < 0.22 ? 0 : (p < 0.48 ? 1 : (p < 0.78 ? 2 : 3));
        hSpr = IMG.hero.atk[sprIdx][idx];
        if (idx === 1) { hx += 36 * ((p - 0.22) / 0.26); hy -= 12 * ((p - 0.22) / 0.26); }
        else if (idx === 2) { hx += 46; hy -= 16; }
        else if (idx === 3) { const u = (p - 0.78) / 0.22; hx += 46 * (1 - u); hy -= 16 * (1 - u); }
        if (p >= 1) { S.heroMode = "idle"; S.heroT = 0; }
      } else if (S.heroMode === "portal") {
        const p = Math.min(1, S.heroT / 2.6);
        const px = W * 0.56, py = 185;
        drawPortal(px, py, 78, S.globalT, Math.min(1, p * 4.5));
        const stepFloat = S.heroT * 3.8;
        const stepIdx = Math.floor(stepFloat);
        const idx = stepIdx % 4;
        const stepPhase = stepFloat * Math.PI;
        const dScale = 1 - p * 0.55;
        hSpr = IMG.hero.walk[sprIdx][idx];
        hx = (W * 0.22) * (1 - p) + px * p;
        hy = 318 * (1 - p) + (py + 24) * p;
        hh = 265 * dScale;
        hBob = -Math.abs(Math.sin(stepPhase)) * 13 * dScale;
        hTilt = Math.sin(stepPhase) * 0.055;
        ha = p > 0.80 ? Math.max(0, 1 - (p - 0.80) / 0.20) : 1;
        if (stepIdx !== S.lastStepIdx && p < 0.82) {
          S.lastStepIdx = stepIdx;
          addFootDust(hx + (idx % 2 === 0 ? -1 : 1) * 14 * dScale, hy + hh * 0.44, dScale, er >= 2);
        }
        if (p >= 1) { S.heroMode = "idle"; S.heroT = 0; S.lastStepIdx = -1; }
      } else if (S.heroMode === "vic") {
        const p = Math.min(1, S.heroT / 2.2);
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.65;
        const gV = ctx.createLinearGradient(hx, 0, hx, H);
        gV.addColorStop(0, "rgba(253,224,71,0.85)"); gV.addColorStop(1, "rgba(251,191,36,0)");
        ctx.fillStyle = gV; ctx.fillRect(hx - 90, 0, 180, H);
        ctx.restore();
        if (p >= 1) { S.heroMode = "idle"; S.heroT = 0; }
      } else if (S.heroMode === "def") {
        const p = Math.min(1, S.heroT / 1.8);
        hSpr = IMG.hero.erosion[sprIdx];
        ha = Math.max(0, 1 - p);
        hy += p * 18;
      } else {
        hy += Math.sin(S.globalT * 2.8) * 2.5;
      }

      if (S.heroHurtT > 0) hx += Math.sin(S.heroHurtT * 42) * 12 * S.heroHurtT;

      ctx.save(); ctx.globalAlpha = ha * 0.72; ctx.fillStyle = "rgba(0,0,0,0.78)";
      ctx.beginPath(); ctx.ellipse(hx, hy + hh * 0.44, hh * 0.28, hh * 0.055, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();

      S.dust.forEach(d => {
        ctx.save(); ctx.globalAlpha = Math.max(0, d.life); ctx.fillStyle = d.col;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      });

      if (hSpr && hSpr.complete && hSpr.naturalHeight > 0 && ha > 0.02) {
        const hw = hh * (hSpr.naturalWidth / hSpr.naturalHeight);
        // 方案 A 第 5 階段（100% 完全侵蝕）：背後紫紅脈動氣場 ＋ 偶發亂碼殘影
        if (er === 4) {
          ctx.save();
          ctx.globalAlpha = ha;
          ctx.globalCompositeOperation = "screen";
          const pulse100 = 0.86 + 0.14 * Math.sin(S.globalT * 4.2);
          const g100 = ctx.createRadialGradient(hx, hy + hBob - hh * 0.04, hh * 0.05, hx, hy + hBob - hh * 0.04, hh * 0.62 * pulse100);
          g100.addColorStop(0.0, "rgba(224, 64, 251, 0.34)");
          g100.addColorStop(0.48, "rgba(220, 38, 38, 0.26)");
          g100.addColorStop(1.0, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = g100;
          ctx.beginPath();
          ctx.ellipse(hx, hy + hBob - hh * 0.03, hh * 0.42 * pulse100, hh * 0.56 * pulse100, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          const glitchPulse = Math.sin(S.globalT * 7.5);
          if (glitchPulse > 0.35) {
            ctx.save();
            ctx.globalAlpha = ha * 0.24;
            ctx.translate(hx + (glitchPulse > 0.72 ? 5 : -4), hy + hBob - 1);
            ctx.rotate(hTilt);
            ctx.filter = "hue-rotate(-25deg) brightness(1.3) saturate(1.8)";
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(hSpr, -hw / 2, -hh / 2, hw, hh);
            ctx.restore();
          }
        }

        ctx.save();
        ctx.globalAlpha = ha;
        ctx.translate(hx, hy + hBob);
        ctx.rotate(hTilt);
        if (S.heroHurtT > 0.35) ctx.filter = "brightness(3.8) contrast(1.4)";
        else if (er === 4) ctx.filter = "contrast(1.14) saturate(1.22)";
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(hSpr, -hw / 2, -hh / 2, hw, hh);
        ctx.restore();

        // 方案 A 第 5 階段（100% 完全侵蝕）：周身緩慢上升環繞的紫紅／鮮紅活體字元
        if (er === 4) {
          const gScale = hh / 265;
          ctx.save();
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          for (let i = 0; i < 14; i++) {
            const phase = (S.globalT * 0.48 + i * 0.21) % 1;
            const angle = i * 2.15 + S.globalT * 1.35;
            const rx = (hh * 0.22 + (i % 3) * 13 * gScale) * Math.cos(angle);
            const ry = hh * 0.40 - phase * (hh * 0.90);
            const alpha = Math.sin(phase * Math.PI) * 0.88 * ha;
            const sz = Math.max(8, Math.round((11 + (i % 3) * 2.5) * gScale));
            ctx.globalAlpha = alpha;
            ctx.font = `bold ${sz}px monospace`;
            ctx.shadowColor = i % 3 === 0 ? "#e040fb" : "#ff1744";
            ctx.shadowBlur = 7 * gScale;
            ctx.fillStyle = i % 4 === 0 ? "#ffe4f8" : (i % 2 === 0 ? "#ff4d6d" : "#e040fb");
            const ch = HERO_100_GLYPHS[(i + Math.floor(S.globalT * 2.2)) % HERO_100_GLYPHS.length];
            ctx.fillText(ch, hx + rx, hy + hBob + ry);
          }
          ctx.restore();
        }
      }

      S.sparks.forEach(p => {
        ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.col;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.sz, p.sz); ctx.restore();
      });

      ctx.restore();
    }
    requestAnimationFrame(tick);
  }

  function updateHudLabel() {
    if (!labelEl) return;
    const pct = [0, 25, 50, 75, 100][Math.max(0, Math.min(4, S.erosionStage))];
    const foe = S.enemyKind === "boss2" ? (S.boss2Form === 2 ? "文字.沙坦" : "@$+%^&¥")
              : (S.enemyKind === "boss1" ? (S.enemyName || "文字魔王")
              : (S.enemyKind === "monster" ? S.enemyName : "探索中"));
    labelEl.textContent = `第 ${S.floor} 層【${S.floorName}】｜${foe}｜勇者侵蝕 ${pct}%`;
  }

  function mount() {
    canvas = document.getElementById("anim-stage-canvas");
    labelEl = document.getElementById("anim-stage-label");
    wrapEl = document.getElementById("anim-stage-wrap");
    toggleBtn = document.getElementById("btn-toggle-anim-stage");
    if (!canvas) return;
    ctx = canvas.getContext("2d");
    if (toggleBtn && wrapEl) {
      toggleBtn.onclick = () => {
        collapsed = !collapsed;
        wrapEl.classList.toggle("collapsed", collapsed);
        toggleBtn.textContent = collapsed ? "🎬 展開舞台" : "🎬 收合舞台";
      };
    }
    initSprites();
    updateHudLabel();
    requestAnimationFrame(tick);
  }

  window.AnimStage = {
    mount,
    resetStage(floor, floorName, textEquipCount) {
      clearStageTimers();
      S.floor = floor || 1;
      if (floorName) S.floorName = floorName;
      S.erosionStage = Math.max(0, Math.min(4, textEquipCount || 0));
      S.enemyKind = "none";
      S.enemyName = "";
      S.boss2Form = 1;
      S.heroMode = "idle";
      S.heroT = 0;
      S.enemyMode = "idle";
      S.enemyT = 0;
      S.heroHurtT = 0;
      S.enemyHurtT = 0;
      S.shakeT = 0;
      S.lastStepIdx = -1;
      S.sparks = [];
      S.dust = [];
      updateHudLabel();
    },
    syncState(floor, floorName, textEquipCount, enemyObj) {
      S.floor = floor || 1;
      if (floorName) S.floorName = floorName;
      S.erosionStage = Math.max(0, Math.min(4, textEquipCount || 0));
      if (!enemyObj) {
        if (S.enemyMode !== "defeat") { S.enemyKind = "none"; S.enemyName = ""; }
      } else if (enemyObj.isPhase2Boss) {
        S.enemyKind = "boss2"; S.enemyName = enemyObj.name;
        if (enemyObj.halfHpTriggered && S.boss2Form !== 2 && S.enemyMode !== "awaken") S.boss2Form = 2;
      } else if (enemyObj.isBoss) {
        S.enemyKind = "boss1"; S.enemyName = enemyObj.name;
      } else {
        S.enemyKind = "monster"; S.enemyName = enemyObj.name;
      }
      updateHudLabel();
    },
    setBattleEnemy(enemyObj) {
      clearStageTimers();
      S.enemyMode = "idle"; S.enemyT = 0; S.heroMode = "idle"; S.heroT = 0;
      if (!enemyObj) { S.enemyKind = "none"; S.enemyName = ""; }
      else if (enemyObj.isPhase2Boss) { S.enemyKind = "boss2"; S.boss2Form = enemyObj.halfHpTriggered ? 2 : 1; S.enemyName = enemyObj.name; }
      else if (enemyObj.isBoss) { S.enemyKind = "boss1"; S.enemyName = enemyObj.name; }
      else { S.enemyKind = "monster"; S.enemyName = enemyObj.name; }
      updateHudLabel();
    },
    playHeroSlash(didHit = true) {
      if (collapsed) return;
      S.heroMode = "atk"; S.heroT = 0;
      if (!didHit) return;
      const col = ["#fde68a", "#fca5a5", "#f97316", "#ef4444", "#e040fb"][Math.max(0, Math.min(4, S.erosionStage))];
      scheduleStageTimer(() => {
        if (S.enemyKind === "none") return;
        S.enemyHurtT = 1.0;
        addSparks(W * 0.68, 220, col, 24, 30);
      }, 380);
    },
    playEnemyAttack(didHit = true) {
      if (S.enemyKind === "none" || collapsed) return;
      S.enemyMode = "atk"; S.enemyT = 0;
      if (!didHit) return;
      const m = IMG.monsters[S.enemyName];
      const col = S.enemyKind === "boss2" ? "#ff3344" : (S.enemyKind === "boss1" ? "#f43f5e" : (m ? m.color : "#ff6666"));
      scheduleStageTimer(() => {
        if (S.enemyKind === "none") return;
        S.heroHurtT = 1.0;
        if (S.enemyKind !== "monster" || (m && (m.shake || m.beam))) S.shakeT = 0.9;
        addSparks(W * 0.25, 250, col, 26, -60);
      }, 480);
    },
    playBossSelfStab() {
      return new Promise(resolve => {
        if (S.enemyKind !== "boss1" || collapsed) { resolve(); return; }
        S.enemyMode = "stab"; S.enemyT = 0;
        scheduleStageTimer(() => {
          if (S.enemyKind !== "boss1") return;
          S.shakeT = 1.1;
          addSparks(W * 0.70, 220, "#fde68a", 24, 0);
          addSparks(W * 0.70, 220, "#e11d48", 22, 0);
        }, 980);
        scheduleStageTimer(resolve, 1850);
      });
    },
    triggerBoss2Awaken() {
      if (S.enemyKind !== "boss2") return;
      if (collapsed) {
        S.boss2Form = 2;
        S.enemyMode = "idle";
        S.enemyT = 0;
        updateHudLabel();
        return;
      }
      S.enemyMode = "awaken"; S.enemyT = 0;
      updateHudLabel();
    },
    playEnemyDefeat() {
      if (S.enemyKind === "none") return;
      if (collapsed) {
        S.enemyKind = "none"; S.enemyMode = "idle"; S.enemyT = 0;
        updateHudLabel();
        return;
      }
      S.enemyMode = "defeat"; S.enemyT = 0;
      addSparks(W * 0.70, 225, "#ffd266", 34, 0);
      scheduleStageTimer(() => {
        if (S.enemyMode === "defeat") { S.enemyKind = "none"; S.enemyMode = "idle"; updateHudLabel(); }
      }, 1250);
    },
    playPortalWalk(nextFloor, nextFloorName) {
      return new Promise(resolve => {
        S.enemyKind = "none"; S.enemyMode = "idle";
        if (nextFloor) S.floor = nextFloor;
        if (nextFloorName) S.floorName = nextFloorName;
        if (collapsed) {
          S.heroMode = "idle"; S.heroT = 0; S.lastStepIdx = -1;
          updateHudLabel();
          resolve();
          return;
        }
        S.heroMode = "portal"; S.heroT = 0; S.lastStepIdx = -1;
        updateHudLabel();
        scheduleStageTimer(resolve, 2550);
      });
    },
    playHeroVictory() {
      S.enemyKind = "none";
      S.heroMode = collapsed ? "idle" : "vic";
      S.heroT = 0;
      if (!collapsed) addSparks(W * 0.44, 240, "#fde047", 36, 0);
      updateHudLabel();
    },
    playHeroDefeat() {
      S.heroMode = "def"; S.heroT = 0;
      if (!collapsed) addSparks(W * 0.25, 270, "#ef4444", 36, 0);
    },
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
