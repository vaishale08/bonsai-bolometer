// Bonsai Bolometer — Phase 3: Game State Management
// Adds Main Menu, Instructions, Level Selection, Playing, Paused,
// Level Completed, and Game Over states over the Phase 2 canvas renderer.

const GAME_STATES = {
  MAIN_MENU: "MAIN_MENU",
  INSTRUCTIONS: "INSTRUCTIONS",
  LEVEL_SELECT: "LEVEL_SELECT",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
};

const STATE_LABELS = {
  [GAME_STATES.MAIN_MENU]: "Main Menu",
  [GAME_STATES.INSTRUCTIONS]: "Instructions",
  [GAME_STATES.LEVEL_SELECT]: "Level Select",
  [GAME_STATES.PLAYING]: "Playing",
  [GAME_STATES.PAUSED]: "Paused",
  [GAME_STATES.LEVEL_COMPLETE]: "Level Completed",
  [GAME_STATES.GAME_OVER]: "Game Over",
};

const LEVELS = [
  {
    id: 1,
    name: "Sprout",
    difficulty: "Calm",
    targetScore: 100,
    chambers: [
      { rx: 0.30, ry: 0.44, r: 22 },
      { rx: 0.50, ry: 0.48, r: 22 },
    ],
  },
  {
    id: 2,
    name: "Twin Canopy",
    difficulty: "Moderate",
    targetScore: 250,
    chambers: [
      { rx: 0.27, ry: 0.34, r: 21 },
      { rx: 0.56, ry: 0.38, r: 21 },
    ],
  },
  {
    id: 3,
    name: "Zenith",
    difficulty: "Intense",
    targetScore: 400,
    chambers: [
      { rx: 0.26, ry: 0.52, r: 19 },
      { rx: 0.34, ry: 0.26, r: 19 },
      { rx: 0.49, ry: 0.30, r: 19 },
      { rx: 0.56, ry: 0.52, r: 19 },
    ],
  },
];

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const fpsCounter = document.getElementById("fps-counter");
const canvasSizeLabel = document.getElementById("canvas-size");
const statusBadge = document.getElementById("status-badge");

// Overlay & HUD elements
const hudOverlay = document.getElementById("hud-overlay");
const hudLevel = document.getElementById("hud-level");
const hudTime = document.getElementById("hud-time");
const hudScore = document.getElementById("hud-score");
const hudEnergy = document.getElementById("hud-energy");
const hudSources = document.getElementById("hud-sources");
const hudSensor = document.getElementById("hud-sensor");
const btnMute = document.getElementById("btn-mute");
const btnPowerCycle = document.getElementById("btn-power-cycle");
const detectionBarFill = document.getElementById("detection-bar-fill");
const stateOverlay = document.getElementById("state-overlay");
const levelGrid = document.getElementById("level-grid");

const screens = {
  [GAME_STATES.MAIN_MENU]: document.getElementById("screen-main-menu"),
  [GAME_STATES.INSTRUCTIONS]: document.getElementById("screen-instructions"),
  [GAME_STATES.LEVEL_SELECT]: document.getElementById("screen-level-select"),
  [GAME_STATES.PAUSED]: document.getElementById("screen-paused"),
  [GAME_STATES.LEVEL_COMPLETE]: document.getElementById("screen-level-complete"),
  [GAME_STATES.GAME_OVER]: document.getElementById("screen-game-over"),
};

// Offscreen canvas for caching static background layers (performance)
const bgCache = document.createElement("canvas");
const bgCtx = bgCache.getContext("2d");

const PARTICLE_COUNT = 28;
const MAX_DT = 0.05; // Clamp delta time for smooth animation across tab switches

const gameState = {
  mode: GAME_STATES.MAIN_MENU,
  currentLevelIndex: 0,
  unlockedLevel: Number(localStorage.getItem("bonsai_bolometer_unlocked")) || 1,
  levelTime: 0,
  score: 0,
  energy: 100,
  maxEnergy: 100,
  width: 0,
  height: 0,
  dpr: 1,
  elapsed: 0,
  lastTime: 0,
  running: false,
  rafId: null,
  // Performance metrics
  fpsFrames: 0,
  fpsTimer: 0,
  frameTimeSum: 0,
  // Entities
  particles: [],
  bonsai: { x: 0, y: 0, scale: 1 },
  sensor: { x: 0, y: 0, scale: 1, scanPhase: 0 },
  sensors: [],
  selectedSensorIndex: 1,
  hoveredSensorIndex: -1,
  isDraggingAim: false,
  keysHeld: new Set(),
  heatSources: [],
  isDetectingHeat: false,
  overgrownBranches: [],
  hoveredBranchIndex: -1,
  branchKnots: [],
  chutes: { a: 0, b: 0, balanced: false },
  muted: false,
  audioCtx: null,
  waves: [],
};

function playSfx(type) {
  if (gameState.muted) return;
  try {
    if (!gameState.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      gameState.audioCtx = new AudioCtx();
    }
    if (gameState.audioCtx.state === "suspended") {
      gameState.audioCtx.resume();
    }
    const ac = gameState.audioCtx;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain);
    gain.connect(ac.destination);

    if (type === "select") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === "beamOn") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.14);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (type === "beamOff") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(200, now + 0.12);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === "prune") {
      osc.type = "square";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.07);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === "discover") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.start(now);
      osc.stop(now + 0.36);
    } else if (type === "complete") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.12);
      osc.frequency.setValueAtTime(659.25, now + 0.24);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.start(now);
      osc.stop(now + 0.55);
    }
  } catch (_) {}
}

function toggleMute() {
  gameState.muted = !gameState.muted;
  if (btnMute) {
    btnMute.textContent = gameState.muted ? "Sound: Off" : "Sound: On";
  }
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(total / 60)).padStart(2, "0");
  const secs = String(total % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function generateBranchKnots() {
  // Level 1 (Bonsai Basics) keeps the trunk clear for beginners
  if (gameState.currentLevelIndex === 0) {
    gameState.branchKnots = [];
    return;
  }
  // Level 2 (Twin Canopy) adds 3 permanent knot obstacles guarding both sides
  if (gameState.currentLevelIndex === 1) {
    gameState.branchKnots = [
      { id: 1, ox: -36, oy: -124, r: 12, hitIntensity: 0 },
      { id: 2, ox: 28, oy: -134, r: 12, hitIntensity: 0 },
      { id: 3, ox: 4, oy: -92, r: 11, hitIntensity: 0 },
    ];
    return;
  }
  gameState.branchKnots = [
    { id: 1, ox: -14, oy: -98, r: 12, hitIntensity: 0 },
    { id: 2, ox: 26, oy: -132, r: 11, hitIntensity: 0 },
    { id: 3, ox: -48, oy: -142, r: 11, hitIntensity: 0 },
  ];
}

function generateOvergrownBranches() {
  const base = [
    { id: 1, ox: -98, oy: -128, r: 22, pruned: false },
    { id: 2, ox: 96, oy: -140, r: 24, pruned: false },
    { id: 3, ox: 18, oy: -226, r: 21, pruned: false },
  ];
  if (gameState.currentLevelIndex >= 1) {
    base.push({ id: 4, ox: -56, oy: -206, r: 20, pruned: false });
  }
  gameState.overgrownBranches = base;
}

function getOvergrownBranchHitIndex(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const mx = clientX - rect.left;
  const my = clientY - rect.top;
  const { x, y, scale } = gameState.bonsai;
  const sway = Math.sin(gameState.elapsed * 1.35) * 4;

  for (let i = 0; i < gameState.overgrownBranches.length; i++) {
    const b = gameState.overgrownBranches[i];
    if (b.pruned) continue;
    const bx = x + (b.ox + sway * 0.7) * scale;
    const by = y + b.oy * scale;
    if (Math.hypot(mx - bx, my - by) <= b.r * scale + 6) {
      return i;
    }
  }
  return -1;
}

function generateHeatSources(levelIndex) {
  const level = LEVELS[levelIndex] || LEVELS[0];
  gameState.heatSources = level.chambers.map((c, idx) => ({
    id: idx + 1,
    rx: c.rx,
    ry: c.ry,
    r: c.r,
    reveal: 0,
    discovered: false,
    pulsePhase: idx * 1.4,
  }));
}

function updateHud() {
  const level = LEVELS[gameState.currentLevelIndex];
  if (hudLevel) hudLevel.textContent = `Level ${level.id}: ${level.name}`;
  if (hudTime) hudTime.textContent = formatTime(gameState.levelTime);
  if (hudScore) hudScore.textContent = `Score: ${Math.floor(gameState.score)}`;
  if (hudEnergy) {
    const pct = Math.round((gameState.energy / gameState.maxEnergy) * 100);
    hudEnergy.textContent = `Energy: ${pct}%`;
    hudEnergy.classList.toggle("detecting", pct <= 25);
  }
  if (hudSources) {
    const total = gameState.heatSources.length;
    const found = gameState.heatSources.filter((h) => h.discovered).length;
    const progressPct = total
      ? Math.round((gameState.heatSources.reduce((sum, h) => sum + h.reveal, 0) / total) * 100)
      : 0;
    hudSources.textContent = `Sources: ${found}/${total} (${progressPct}%)`;
    hudSources.classList.toggle("detecting", gameState.isDetectingHeat);
    if (detectionBarFill) {
      detectionBarFill.style.width = `${progressPct}%`;
    }
  }
  if (hudSensor && gameState.sensors[gameState.selectedSensorIndex]) {
    const active = gameState.sensors[gameState.selectedSensorIndex];
    const deg = Math.round(active.aimOffset);
    hudSensor.textContent = `Sensor: ${active.id} (${deg >= 0 ? "+" : ""}${deg}°)`;
    if (btnPowerCycle) {
      btnPowerCycle.textContent = `Power: ${Math.round((active.power ?? 1) * 100)}%`;
    }
  }
}

function setState(nextState) {
  gameState.mode = nextState;

  if (statusBadge) {
    statusBadge.textContent = `Phase 19 · ${STATE_LABELS[nextState]}`;
  }

  // Toggle HUD visibility
  const isPlaying = nextState === GAME_STATES.PLAYING;
  hudOverlay.classList.toggle("hidden", !isPlaying);
  stateOverlay.classList.toggle("hidden", isPlaying);

  // Show only the matching screen panel
  Object.entries(screens).forEach(([stateKey, panel]) => {
    if (panel) {
      panel.classList.toggle("hidden", stateKey !== nextState);
    }
  });

  if (nextState === GAME_STATES.LEVEL_COMPLETE) {
    playSfx("complete");
    const level = LEVELS[gameState.currentLevelIndex];
    // Award completion & balance bonuses and unlock the next level
    if (gameState.chutes.balanced) {
      gameState.score += 100;
    }
    if (gameState.levelTime < 60) {
      gameState.score += 50;
    }
    const nextUnlocked = Math.min(LEVELS.length, level.id + 1);
    if (nextUnlocked > gameState.unlockedLevel) {
      gameState.unlockedLevel = nextUnlocked;
      try {
        localStorage.setItem("bonsai_bolometer_unlocked", String(nextUnlocked));
      } catch (_) {}
      buildLevelSelectCards();
    }

    const hasNext = gameState.currentLevelIndex < LEVELS.length - 1;
    document.getElementById("complete-summary").textContent =
      `Level ${level.id} (${level.name}) completed!${hasNext ? ` Level ${level.id + 1} unlocked.` : ""}`;
    document.getElementById("complete-time").textContent = formatTime(gameState.levelTime);
    document.getElementById("complete-score").textContent = String(Math.floor(gameState.score));
    document.getElementById("btn-next-level").classList.toggle("hidden", !hasNext);
  }

  if (nextState === GAME_STATES.GAME_OVER) {
    const level = LEVELS[gameState.currentLevelIndex];
    document.getElementById("gameover-summary").textContent =
      `Thermal balance lost on Level ${level.id} (${level.name}).`;
    document.getElementById("gameover-time").textContent = formatTime(gameState.levelTime);
    document.getElementById("gameover-score").textContent = String(Math.floor(gameState.score));
  }

  updateHud();
}

function startLevel(index) {
  gameState.currentLevelIndex = Math.max(0, Math.min(index, LEVELS.length - 1));
  gameState.levelTime = 0;
  gameState.score = 0;
  gameState.energy = gameState.maxEnergy;
  generateHeatSources(gameState.currentLevelIndex);
  generateOvergrownBranches();
  generateBranchKnots();
  setState(GAME_STATES.PLAYING);
}

function buildLevelSelectCards() {
  if (!levelGrid) return;
  levelGrid.innerHTML = "";

  LEVELS.forEach((level, index) => {
    const isLocked = level.id > gameState.unlockedLevel;
    const card = document.createElement("button");
    card.className = `level-card${isLocked ? " locked" : ""}`;
    card.type = "button";
    card.disabled = isLocked;
    card.innerHTML = isLocked
      ? `<strong>Level ${level.id}</strong><span>Locked</span>`
      : `<strong>Level ${level.id}</strong><span>${level.name} · ${level.difficulty}</span>`;
    if (!isLocked) {
      card.addEventListener("click", () => startLevel(index));
    }
    levelGrid.appendChild(card);
  });
}

function selectSensor(index) {
  const count = gameState.sensors.length;
  if (!count) return;
  gameState.selectedSensorIndex = ((index % count) + count) % count;
  playSfx("select");
  updateHud();
}

function adjustSelectedSensor(delta) {
  const s = gameState.sensors[gameState.selectedSensorIndex];
  if (!s) return;
  s.aimOffset = Math.max(-45, Math.min(45, s.aimOffset + delta));
  updateHud();
}

function getSensorHitIndex(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const mx = clientX - rect.left;
  const my = clientY - rect.top;

  for (let i = 0; i < gameState.sensors.length; i++) {
    const s = gameState.sensors[i];
    const hitX = s.x;
    const hitY = s.y - 122 * s.scale;
    const dist = Math.hypot(mx - hitX, my - hitY);
    if (dist <= 52 * s.scale) {
      return i;
    }
  }
  return -1;
}

function cycleSelectedPower(direction = 1) {
  const s = gameState.sensors[gameState.selectedSensorIndex];
  if (!s) return;
  const levels = [0.5, 1.0, 1.5];
  const currentIdx = levels.indexOf(s.power ?? 1.0);
  const nextIdx = ((currentIdx === -1 ? 1 : currentIdx) + direction + levels.length) % levels.length;
  s.power = levels[nextIdx];
  updateHud();
}

function toggleSelectedBeam() {
  const s = gameState.sensors[gameState.selectedSensorIndex];
  if (!s) return;
  if (!s.beamActive && gameState.energy <= 2) {
    return;
  }
  s.beamActive = !s.beamActive;
  playSfx(s.beamActive ? "beamOn" : "beamOff");
  if (s.beamActive) {
    s.activationFlash = 1.0;
  }
}

function getBonsaiCanopyColliders() {
  const { x, y, scale } = gameState.bonsai;
  const sway = Math.sin(gameState.elapsed * 1.35) * 4;
  const list = [
    { cx: x + (-74 + sway * 0.65) * scale, cy: y - 148 * scale, r: 34 * scale, kind: "canopy" },
    { cx: x + (74 + sway * 0.65) * scale, cy: y - 162 * scale, r: 30 * scale, kind: "canopy" },
    { cx: x + (8 + sway * 0.85) * scale, cy: y - 188 * scale, r: 44 * scale, kind: "canopy" },
  ];

  // Unpruned overgrown branches also block radiant energy pathways
  for (let i = 0; i < gameState.overgrownBranches.length; i++) {
    const b = gameState.overgrownBranches[i];
    if (!b.pruned) {
      list.push({
        cx: x + (b.ox + sway * 0.7) * scale,
        cy: y + b.oy * scale,
        r: b.r * scale,
        kind: "branch",
      });
    }
  }

  // Permanent branch-knot obstacles along trunk & branches
  for (let i = 0; i < gameState.branchKnots.length; i++) {
    const k = gameState.branchKnots[i];
    list.push({
      cx: x + k.ox * scale,
      cy: y + k.oy * scale,
      r: k.r * scale,
      kind: "knot",
      knotIndex: i,
    });
  }
  return list;
}

function castBeamToCanopy(startX, startY, dirX, dirY, maxDist) {
  const colliders = getBonsaiCanopyColliders();
  let closestT = maxDist;
  let hit = false;
  let hitKind = null;
  let knotIndex = -1;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const ox = startX - c.cx;
    const oy = startY - c.cy;
    const b = 2 * (ox * dirX + oy * dirY);
    const d = ox * ox + oy * oy - c.r * c.r;
    const disc = b * b - 4 * d;
    if (disc >= 0) {
      const t = (-b - Math.sqrt(disc)) * 0.5;
      if (t > 0 && t < closestT) {
        closestT = t;
        hit = true;
        hitKind = c.kind;
        knotIndex = c.knotIndex ?? -1;
      }
    }
  }

  return {
    hit,
    hitKind,
    knotIndex,
    distance: closestT,
    endX: startX + dirX * closestT,
    endY: startY + dirY * closestT,
  };
}

function bindUIEvents() {
  // Main Menu
  document.getElementById("btn-start").addEventListener("click", () => startLevel(0));
  document.getElementById("btn-level-select").addEventListener("click", () => setState(GAME_STATES.LEVEL_SELECT));
  document.getElementById("btn-instructions").addEventListener("click", () => setState(GAME_STATES.INSTRUCTIONS));

  // Instructions
  document.getElementById("btn-inst-back").addEventListener("click", () => setState(GAME_STATES.MAIN_MENU));
  document.getElementById("btn-inst-play").addEventListener("click", () => setState(GAME_STATES.LEVEL_SELECT));

  // Level Select
  document.getElementById("btn-level-back").addEventListener("click", () => setState(GAME_STATES.MAIN_MENU));

  // Playing HUD
  if (btnMute) btnMute.addEventListener("click", toggleMute);
  if (btnPowerCycle) btnPowerCycle.addEventListener("click", () => cycleSelectedPower(1));
  document.getElementById("btn-fire-beam").addEventListener("click", toggleSelectedBeam);
  document.getElementById("btn-hud-restart").addEventListener("click", () => startLevel(gameState.currentLevelIndex));
  document.getElementById("btn-pause").addEventListener("click", () => setState(GAME_STATES.PAUSED));
  document.getElementById("btn-hud-complete").addEventListener("click", () => setState(GAME_STATES.LEVEL_COMPLETE));
  document.getElementById("btn-hud-gameover").addEventListener("click", () => setState(GAME_STATES.GAME_OVER));

  // Paused
  document.getElementById("btn-resume").addEventListener("click", () => setState(GAME_STATES.PLAYING));
  document.getElementById("btn-pause-restart").addEventListener("click", () => startLevel(gameState.currentLevelIndex));
  document.getElementById("btn-pause-levels").addEventListener("click", () => setState(GAME_STATES.LEVEL_SELECT));
  document.getElementById("btn-pause-menu").addEventListener("click", () => setState(GAME_STATES.MAIN_MENU));

  // Level Completed
  document.getElementById("btn-next-level").addEventListener("click", () => startLevel(gameState.currentLevelIndex + 1));
  document.getElementById("btn-complete-replay").addEventListener("click", () => startLevel(gameState.currentLevelIndex));
  document.getElementById("btn-complete-levels").addEventListener("click", () => setState(GAME_STATES.LEVEL_SELECT));

  // Game Over
  document.getElementById("btn-retry").addEventListener("click", () => startLevel(gameState.currentLevelIndex));
  document.getElementById("btn-over-levels").addEventListener("click", () => setState(GAME_STATES.LEVEL_SELECT));
  document.getElementById("btn-over-menu").addEventListener("click", () => setState(GAME_STATES.MAIN_MENU));

  // Mouse controls for interactive radiant sensor selection & rotation aiming
  function aimSelectedToward(clientX, clientY) {
    const s = gameState.sensors[gameState.selectedSensorIndex];
    if (!s) return;
    const rect = canvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const pivotX = s.x;
    const pivotY = s.y - 138 * s.scale;
    const dx = mx - pivotX;
    const dy = my - pivotY;
    // Compute tilt angle relative to the sensor's forward horizontal direction
    const forwardX = s.facing * dx;
    if (Math.abs(forwardX) < 10) return;
    const deg = (Math.atan2(-dy, Math.abs(forwardX)) * 180) / Math.PI;
    s.aimOffset = Math.max(-45, Math.min(45, deg));
    updateHud();
  }

  canvas.addEventListener("mousedown", (e) => {
    if (gameState.mode !== GAME_STATES.PLAYING) return;
    const branchIdx = getOvergrownBranchHitIndex(e.clientX, e.clientY);
    if (branchIdx >= 0) {
      gameState.overgrownBranches[branchIdx].pruned = true;
      gameState.score += 25;
      playSfx("prune");
      updateHud();
      return;
    }
    const idx = getSensorHitIndex(e.clientX, e.clientY);
    if (idx >= 0) {
      selectSensor(idx);
    } else {
      gameState.isDraggingAim = true;
      aimSelectedToward(e.clientX, e.clientY);
    }
  });

  window.addEventListener("mouseup", () => {
    gameState.isDraggingAim = false;
  });

  canvas.addEventListener("mousemove", (e) => {
    if (gameState.mode !== GAME_STATES.PLAYING) {
      gameState.hoveredSensorIndex = -1;
      canvas.style.cursor = "default";
      return;
    }
    if (gameState.isDraggingAim) {
      aimSelectedToward(e.clientX, e.clientY);
      canvas.style.cursor = "crosshair";
      return;
    }
    const branchIdx = getOvergrownBranchHitIndex(e.clientX, e.clientY);
    gameState.hoveredBranchIndex = branchIdx;
    const idx = getSensorHitIndex(e.clientX, e.clientY);
    gameState.hoveredSensorIndex = idx;
    canvas.style.cursor = branchIdx >= 0 || idx >= 0 ? "pointer" : "crosshair";
  });

  canvas.addEventListener("mouseleave", () => {
    gameState.hoveredSensorIndex = -1;
    canvas.style.cursor = "default";
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      if (gameState.mode !== GAME_STATES.PLAYING) return;
      e.preventDefault();
      adjustSelectedSensor(e.deltaY < 0 ? 4 : -4);
    },
    { passive: false }
  );

  // Keyboard controls (discrete selection + held smooth rotation)
  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    gameState.keysHeld.add(key);

    if (key === "escape" || key === "p") {
      if (gameState.mode === GAME_STATES.PLAYING) {
        setState(GAME_STATES.PAUSED);
      } else if (gameState.mode === GAME_STATES.PAUSED) {
        setState(GAME_STATES.PLAYING);
      }
      return;
    }

    if (key === "enter" && gameState.mode === GAME_STATES.MAIN_MENU) {
      startLevel(0);
      return;
    }

    if (
      key === "r" &&
      (gameState.mode === GAME_STATES.PLAYING ||
        gameState.mode === GAME_STATES.PAUSED ||
        gameState.mode === GAME_STATES.GAME_OVER)
    ) {
      startLevel(gameState.currentLevelIndex);
      return;
    }

    if (gameState.mode !== GAME_STATES.PLAYING) return;

    if (key === "1" || key === "2" || key === "3") {
      selectSensor(Number(key) - 1);
    } else if (key === "tab") {
      e.preventDefault();
      selectSensor(gameState.selectedSensorIndex + (e.shiftKey ? -1 : 1));
    } else if (key === "arrowleft" || key === "a") {
      selectSensor(gameState.selectedSensorIndex - 1);
    } else if (key === "arrowright" || key === "d") {
      selectSensor(gameState.selectedSensorIndex + 1);
    } else if (key === " ") {
      e.preventDefault();
      toggleSelectedBeam();
    } else if (key === "[") {
      cycleSelectedPower(-1);
    } else if (key === "]") {
      cycleSelectedPower(1);
    } else if (key === "m") {
      toggleMute();
    }
  });

  window.addEventListener("keyup", (e) => {
    gameState.keysHeld.delete(e.key.toLowerCase());
  });
}

// Pre-allocate pooled particles to avoid per-frame garbage collection
function initParticles() {
  gameState.particles = [];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    gameState.particles.push(resetParticle({}, true));
  }
}

function resetParticle(p, randomY = false) {
  const w = gameState.width || 800;
  const h = gameState.height || 450;
  p.x = Math.random() * w;
  p.y = randomY ? Math.random() * h : h * 0.78 + Math.random() * 20;
  p.baseX = p.x;
  p.radius = 1.5 + Math.random() * 2.5;
  p.speedY = 10 + Math.random() * 22;
  p.swayAmp = 6 + Math.random() * 14;
  p.swayFreq = 0.6 + Math.random() * 1.1;
  p.phase = Math.random() * Math.PI * 2;
  p.alpha = 0.15 + Math.random() * 0.35;
  p.warm = Math.random() > 0.65;
  return p;
}

// Pre-allocate concentric thermal/radiation waves
function initWaves() {
  gameState.waves = [
    { progress: 0.0 },
    { progress: 0.33 },
    { progress: 0.66 },
  ];
}

function updateLayout() {
  const { width, height } = gameState;
  const groundY = height * 0.78;
  const scale = Math.min(width / 920, height / 518);

  gameState.bonsai.x = width * 0.38;
  gameState.bonsai.y = groundY;
  gameState.bonsai.scale = scale;

  gameState.sensor.x = width * 0.68;
  gameState.sensor.y = groundY;
  gameState.sensor.scale = scale;

  // Preserve aim offsets & beam state across window resizes
  const prev = gameState.sensors;
  gameState.sensors = [
    {
      id: "S1",
      x: width * 0.19,
      y: groundY,
      scale: scale * 0.86,
      facing: 1,
      color: "244, 152, 130",
      aimOffset: prev[0]?.aimOffset ?? 8,
      beamActive: prev[0]?.beamActive ?? false,
      activationFlash: prev[0]?.activationFlash ?? 0,
      power: prev[0]?.power ?? 1.0,
    },
    {
      id: "S2",
      x: width * 0.68,
      y: groundY,
      scale: scale,
      facing: -1,
      color: "244, 198, 130",
      aimOffset: prev[1]?.aimOffset ?? 0,
      beamActive: prev[1]?.beamActive ?? true,
      activationFlash: prev[1]?.activationFlash ?? 0,
      power: prev[1]?.power ?? 1.0,
    },
    {
      id: "S3",
      x: width * 0.86,
      y: groundY - 42 * scale,
      scale: scale * 0.78,
      facing: -1,
      color: "127, 209, 168",
      aimOffset: prev[2]?.aimOffset ?? -10,
      beamActive: prev[2]?.beamActive ?? false,
      activationFlash: prev[2]?.activationFlash ?? 0,
      power: prev[2]?.power ?? 1.0,
    },
  ];
}

function drawPlatform(targetCtx, x, y, w, h, topColor = "#5e4637", sideColor = "#3d2d23") {
  // Subtle contact shadow below platform
  targetCtx.fillStyle = "rgba(0, 0, 0, 0.28)";
  targetCtx.beginPath();
  targetCtx.roundRect(x + 4, y + h - 2, w - 8, 8, 4);
  targetCtx.fill();

  // Legs / stone supports
  targetCtx.fillStyle = sideColor;
  targetCtx.fillRect(x + 12, y + h - 2, 10, 12);
  targetCtx.fillRect(x + w - 22, y + h - 2, 10, 12);

  // Main wooden deck
  targetCtx.fillStyle = topColor;
  targetCtx.beginPath();
  targetCtx.roundRect(x, y, w, h, 4);
  targetCtx.fill();

  // Top edge highlight
  targetCtx.fillStyle = "rgba(240, 210, 175, 0.22)";
  targetCtx.fillRect(x + 3, y, w - 6, 2);
}

function drawDecorativeBonsai(targetCtx, x, y, scale, foliageHue) {
  targetCtx.save();
  targetCtx.translate(x, y);
  targetCtx.scale(scale, scale);

  // Shallow pot
  targetCtx.fillStyle = "#4c3830";
  targetCtx.beginPath();
  targetCtx.moveTo(-28, -16);
  targetCtx.lineTo(28, -16);
  targetCtx.lineTo(22, 0);
  targetCtx.lineTo(-22, 0);
  targetCtx.closePath();
  targetCtx.fill();
  targetCtx.fillStyle = "#664b40";
  targetCtx.fillRect(-31, -20, 62, 5);

  // Trunk
  targetCtx.strokeStyle = "#4b382c";
  targetCtx.lineWidth = 8;
  targetCtx.lineCap = "round";
  targetCtx.beginPath();
  targetCtx.moveTo(0, -20);
  targetCtx.bezierCurveTo(-12, -46, 14, -58, 2, -80);
  targetCtx.stroke();

  // Foliage pads
  const colors = foliageHue === "sakura"
    ? ["#9c5a6e", "#bd748a", "#d99ab0"]
    : ["#285947", "#326e58", "#418a6f"];

  targetCtx.fillStyle = colors[0];
  targetCtx.beginPath();
  targetCtx.ellipse(-26, -56, 22, 11, 0, 0, Math.PI * 2);
  targetCtx.fill();

  targetCtx.fillStyle = colors[1];
  targetCtx.beginPath();
  targetCtx.ellipse(24, -64, 20, 10, 0, 0, Math.PI * 2);
  targetCtx.fill();

  targetCtx.fillStyle = colors[2];
  targetCtx.beginPath();
  targetCtx.ellipse(0, -86, 28, 13, 0, 0, Math.PI * 2);
  targetCtx.fill();

  targetCtx.restore();
}

function drawStoneLantern(targetCtx, x, y, scale) {
  targetCtx.save();
  targetCtx.translate(x, y);
  targetCtx.scale(scale, scale);

  // Base & pillar
  targetCtx.fillStyle = "#56635e";
  targetCtx.fillRect(-16, -8, 32, 8);
  targetCtx.fillRect(-7, -42, 14, 34);

  // Light chamber
  targetCtx.fillStyle = "#434f4b";
  targetCtx.fillRect(-14, -60, 28, 18);
  targetCtx.fillStyle = "rgba(255, 206, 128, 0.78)";
  targetCtx.fillRect(-7, -56, 14, 10);

  // Curved pagoda roof
  targetCtx.fillStyle = "#62706b";
  targetCtx.beginPath();
  targetCtx.moveTo(-24, -60);
  targetCtx.lineTo(0, -76);
  targetCtx.lineTo(24, -60);
  targetCtx.closePath();
  targetCtx.fill();

  targetCtx.beginPath();
  targetCtx.arc(0, -78, 4, 0, Math.PI * 2);
  targetCtx.fill();

  targetCtx.restore();
}

function buildBackgroundCache() {
  const { width, height, dpr } = gameState;
  bgCache.width = Math.floor(width * dpr);
  bgCache.height = Math.floor(height * dpr);
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const groundY = height * 0.78;
  const s = Math.min(width / 920, height / 518);

  // Layer 1: Serene twilight Japanese garden sky
  const skyGrad = bgCtx.createLinearGradient(0, 0, 0, groundY);
  skyGrad.addColorStop(0, "#101b1c");
  skyGrad.addColorStop(0.55, "#192d29");
  skyGrad.addColorStop(1, "#254036");
  bgCtx.fillStyle = skyGrad;
  bgCtx.fillRect(0, 0, width, groundY);

  // Soft harvest moon glow behind the terrace
  const moonX = width * 0.78;
  const moonY = groundY * 0.24;
  const moonGlow = bgCtx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 120 * s);
  moonGlow.addColorStop(0, "rgba(246, 232, 198, 0.45)");
  moonGlow.addColorStop(0.35, "rgba(246, 232, 198, 0.14)");
  moonGlow.addColorStop(1, "rgba(246, 232, 198, 0)");
  bgCtx.fillStyle = moonGlow;
  bgCtx.fillRect(0, 0, width, groundY);

  bgCtx.fillStyle = "rgba(250, 240, 212, 0.78)";
  bgCtx.beginPath();
  bgCtx.arc(moonX, moonY, 26 * s, 0, Math.PI * 2);
  bgCtx.fill();

  // Layer 2: Distant misty mountain silhouettes
  bgCtx.fillStyle = "rgba(20, 36, 33, 0.65)";
  bgCtx.beginPath();
  bgCtx.moveTo(0, groundY);
  bgCtx.quadraticCurveTo(width * 0.22, groundY * 0.48, width * 0.48, groundY * 0.72);
  bgCtx.quadraticCurveTo(width * 0.74, groundY * 0.44, width, groundY * 0.68);
  bgCtx.lineTo(width, groundY);
  bgCtx.closePath();
  bgCtx.fill();

  // Layer 3: Low bamboo/wooden terrace railing in midground
  const railY = groundY - 46 * s;
  bgCtx.strokeStyle = "rgba(110, 86, 68, 0.55)";
  bgCtx.lineWidth = 4 * s;
  bgCtx.beginPath();
  bgCtx.moveTo(0, railY);
  bgCtx.lineTo(width, railY);
  bgCtx.stroke();

  bgCtx.lineWidth = 2.5 * s;
  for (let rx = 36 * s; rx < width; rx += 76 * s) {
    bgCtx.beginPath();
    bgCtx.moveTo(rx, railY);
    bgCtx.lineTo(rx, groundY);
    bgCtx.stroke();
  }

  // Layer 4: Decorative garden platforms & bonsai trees
  // Left raised platform with sakura decorative bonsai
  const leftPlatX = width * 0.1;
  const leftPlatY = groundY - 34 * s;
  const leftPlatW = 112 * s;
  drawPlatform(bgCtx, leftPlatX, leftPlatY, leftPlatW, 12 * s);
  drawDecorativeBonsai(bgCtx, leftPlatX + leftPlatW * 0.5, leftPlatY, 0.72 * s, "sakura");

  // Right raised platform with pine decorative bonsai
  const rightPlatX = width * 0.81;
  const rightPlatY = groundY - 42 * s;
  const rightPlatW = 104 * s;
  drawPlatform(bgCtx, rightPlatX, rightPlatY, rightPlatW, 12 * s);
  drawDecorativeBonsai(bgCtx, rightPlatX + rightPlatW * 0.5, rightPlatY, 0.68 * s, "pine");

  // Stone lantern (Tōrō) near left edge of the hero terrace
  drawStoneLantern(bgCtx, width * 0.24, groundY, 0.92 * s);

  // Subtle ambient glow behind hero bonsai
  const glow = bgCtx.createRadialGradient(
    width * 0.38,
    groundY * 0.52,
    20,
    width * 0.38,
    groundY * 0.52,
    Math.min(width, height) * 0.42
  );
  glow.addColorStop(0, "rgba(127, 209, 168, 0.14)");
  glow.addColorStop(1, "rgba(127, 209, 168, 0)");
  bgCtx.fillStyle = glow;
  bgCtx.fillRect(0, 0, width, groundY);

  // Layer 5: Wooden Japanese terrace deck / foreground floor
  const benchGrad = bgCtx.createLinearGradient(0, groundY, 0, height);
  benchGrad.addColorStop(0, "#3a2e26");
  benchGrad.addColorStop(0.22, "#2b221c");
  benchGrad.addColorStop(1, "#181310");
  bgCtx.fillStyle = benchGrad;
  bgCtx.fillRect(0, groundY, width, height - groundY);

  // Crisp terrace deck plank lines
  bgCtx.strokeStyle = "rgba(0, 0, 0, 0.25)";
  bgCtx.lineWidth = 1;
  for (let py = groundY + 18 * s; py < height; py += 20 * s) {
    bgCtx.beginPath();
    bgCtx.moveTo(0, py);
    bgCtx.lineTo(width, py);
    bgCtx.stroke();
  }

  // Moss patches along terrace border
  bgCtx.fillStyle = "rgba(74, 138, 102, 0.42)";
  const mossSpots = [0.06, 0.22, 0.52, 0.76, 0.92];
  for (let i = 0; i < mossSpots.length; i++) {
    bgCtx.beginPath();
    bgCtx.ellipse(width * mossSpots[i], groundY + 3, 28 * s, 5 * s, 0, 0, Math.PI * 2);
    bgCtx.fill();
  }

  // Stepping stones in foreground
  bgCtx.fillStyle = "rgba(110, 118, 112, 0.28)";
  for (let i = 0; i < 4; i++) {
    bgCtx.beginPath();
    bgCtx.ellipse(
      width * (0.18 + i * 0.21),
      groundY + (height - groundY) * 0.55,
      36 * s,
      10 * s,
      0,
      0,
      Math.PI * 2
    );
    bgCtx.fill();
  }

  // Crisp deck edge highlight
  bgCtx.fillStyle = "rgba(225, 198, 165, 0.22)";
  bgCtx.fillRect(0, groundY, width, 2);

  // Hero garden platforms beneath main bonsai & bolometer sensor
  drawPlatform(bgCtx, width * 0.38 - 92 * s, groundY - 6 * s, 184 * s, 12 * s, "#6b4e3c", "#402e23");
  drawPlatform(bgCtx, width * 0.68 - 58 * s, groundY - 6 * s, 116 * s, 12 * s, "#52605b", "#313b37");
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  gameState.width = Math.max(1, Math.floor(rect.width));
  gameState.height = Math.max(1, Math.floor(rect.height));
  gameState.dpr = dpr;

  canvas.width = Math.floor(gameState.width * dpr);
  canvas.height = Math.floor(gameState.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  updateLayout();
  buildBackgroundCache();

  if (canvasSizeLabel) {
    canvasSizeLabel.textContent = `${gameState.width} × ${gameState.height}`;
  }
}

function update(dt) {
  // Pause world simulation when in PAUSED state, keep ambient menu animation alive
  if (gameState.mode === GAME_STATES.PAUSED) {
    return;
  }

  gameState.elapsed += dt;
  gameState.sensor.scanPhase += dt * 1.4;

  // Advance active level timer, smooth keyboard sensor rotation, and placeholder score during PLAYING
  if (gameState.mode === GAME_STATES.PLAYING) {
    gameState.levelTime += dt;
    gameState.score += dt * 10;

    const rotSpeed = 52; // degrees per second
    if (gameState.keysHeld.has("arrowup") || gameState.keysHeld.has("w") || gameState.keysHeld.has("q")) {
      adjustSelectedSensor(rotSpeed * dt);
    }
    if (gameState.keysHeld.has("arrowdown") || gameState.keysHeld.has("s") || gameState.keysHeld.has("e")) {
      adjustSelectedSensor(-rotSpeed * dt);
    }

    // Compute competing output chute throughput & energy balance
    const s1 = gameState.sensors[0];
    const s2 = gameState.sensors[1];
    const s3 = gameState.sensors[2];
    const targetA = s1 && s1.beamActive ? Math.round(50 * (s1.power ?? 1)) : 0;
    const targetB =
      (s2 && s2.beamActive ? Math.round(35 * (s2.power ?? 1)) : 0) +
      (s3 && s3.beamActive ? Math.round(35 * (s3.power ?? 1)) : 0);

    gameState.chutes.a += (targetA - gameState.chutes.a) * Math.min(1, dt * 6);
    gameState.chutes.b += (targetB - gameState.chutes.b) * Math.min(1, dt * 6);
    const diff = Math.abs(gameState.chutes.a - gameState.chutes.b);
    // Tighter output balance window on higher levels (Level 1: 20W, Level 2: 15W, Level 3: 10W)
    const balanceTolerance = Math.max(10, 20 - gameState.currentLevelIndex * 5);
    gameState.chutes.balanced =
      gameState.chutes.a >= 15 && gameState.chutes.b >= 15 && diff <= balanceTolerance;

    // Energy supply drain & passive regeneration
    let totalDrain = 0;
    // Count how many distinct heat sources are currently swept for dual-target bonus
    const hitSources = new Set();
    for (let i = 0; i < gameState.sensors.length; i++) {
      const s = gameState.sensors[i];
      if (!s.beamActive) continue;
      const tiltRad = (s.aimOffset * Math.PI) / 180;
      const beamAngle = s.facing === 1 ? -tiltRad : Math.PI + tiltRad;
      const dirX = Math.cos(beamAngle);
      const dirY = Math.sin(beamAngle);
      const startX = s.x + dirX * 32 * s.scale;
      const startY = s.y - 138 * s.scale + dirY * 32 * s.scale;
      for (let j = 0; j < gameState.heatSources.length; j++) {
        const h = gameState.heatSources[j];
        const ox = h.rx * gameState.width - startX;
        const oy = h.ry * gameState.height - startY;
        const proj = ox * dirX + oy * dirY;
        if (proj > 0 && Math.abs(ox * dirY - oy * dirX) <= h.r + 14) {
          hitSources.add(j);
        }
      }
    }
    const dualBoost = hitSources.size >= 2 ? 1.5 : 1.0;

    for (let i = 0; i < gameState.sensors.length; i++) {
      if (gameState.sensors[i].beamActive) {
        totalDrain += 4.5 * (gameState.sensors[i].power ?? 1.0);
      }
    }
    const regenRate = 5.5;
    gameState.energy = Math.max(
      0,
      Math.min(gameState.maxEnergy, gameState.energy + (regenRate - totalDrain) * dt)
    );
    if (gameState.energy <= 0) {
      // Count how many distinct heat sources are currently swept for dual-target bonus
    const hitSources = new Set();
    for (let i = 0; i < gameState.sensors.length; i++) {
      const s = gameState.sensors[i];
      if (!s.beamActive) continue;
      const tiltRad = (s.aimOffset * Math.PI) / 180;
      const beamAngle = s.facing === 1 ? -tiltRad : Math.PI + tiltRad;
      const dirX = Math.cos(beamAngle);
      const dirY = Math.sin(beamAngle);
      const startX = s.x + dirX * 32 * s.scale;
      const startY = s.y - 138 * s.scale + dirY * 32 * s.scale;
      for (let j = 0; j < gameState.heatSources.length; j++) {
        const h = gameState.heatSources[j];
        const ox = h.rx * gameState.width - startX;
        const oy = h.ry * gameState.height - startY;
        const proj = ox * dirX + oy * dirY;
        if (proj > 0 && Math.abs(ox * dirY - oy * dirX) <= h.r + 14) {
          hitSources.add(j);
        }
      }
    }
    const dualBoost = hitSources.size >= 2 ? 1.5 : 1.0;

    for (let i = 0; i < gameState.sensors.length; i++) {
        gameState.sensors[i].beamActive = false;
      }
    }

    // Decay beam activation flashes & branch-knot hit glow
    gameState.isDetectingHeat = false;
    for (let k = 0; k < gameState.branchKnots.length; k++) {
      gameState.branchKnots[k].hitIntensity = Math.max(
        0,
        gameState.branchKnots[k].hitIntensity - dt * 3
      );
    }

    // Count how many distinct heat sources are currently swept for dual-target bonus
    const hitSources = new Set();
    for (let i = 0; i < gameState.sensors.length; i++) {
      const s = gameState.sensors[i];
      if (!s.beamActive) continue;
      const tiltRad = (s.aimOffset * Math.PI) / 180;
      const beamAngle = s.facing === 1 ? -tiltRad : Math.PI + tiltRad;
      const dirX = Math.cos(beamAngle);
      const dirY = Math.sin(beamAngle);
      const startX = s.x + dirX * 32 * s.scale;
      const startY = s.y - 138 * s.scale + dirY * 32 * s.scale;
      for (let j = 0; j < gameState.heatSources.length; j++) {
        const h = gameState.heatSources[j];
        const ox = h.rx * gameState.width - startX;
        const oy = h.ry * gameState.height - startY;
        const proj = ox * dirX + oy * dirY;
        if (proj > 0 && Math.abs(ox * dirY - oy * dirX) <= h.r + 14) {
          hitSources.add(j);
        }
      }
    }
    const dualBoost = hitSources.size >= 2 ? 1.5 : 1.0;

    for (let i = 0; i < gameState.sensors.length; i++) {
      const s = gameState.sensors[i];
      if (s.activationFlash > 0) {
        s.activationFlash = Math.max(0, s.activationFlash - dt * 2.5);
      }
      if (s.beamActive) {
        const tiltRad = (s.aimOffset * Math.PI) / 180;
        const beamAngle = s.facing === 1 ? -tiltRad : Math.PI + tiltRad;
        const dirX = Math.cos(beamAngle);
        const dirY = Math.sin(beamAngle);
        const startX = s.x + dirX * 32 * s.scale;
        const startY = s.y - 138 * s.scale + dirY * 32 * s.scale;
        const hitInfo = castBeamToCanopy(startX, startY, dirX, dirY, gameState.width);
        const beamLen = hitInfo.distance;
        if (hitInfo.hitKind === "knot" && hitInfo.knotIndex >= 0) {
          gameState.branchKnots[hitInfo.knotIndex].hitIntensity = 1;
        } else if (beamLen < gameState.width) {
          gameState.score += dt * 15;
        }

        // Check if active beam sweeps over any hidden heat source inside a dark chamber
        for (let j = 0; j < gameState.heatSources.length; j++) {
          const h = gameState.heatSources[j];
          const hx = h.rx * gameState.width;
          const hy = h.ry * gameState.height;
          const ox = hx - startX;
          const oy = hy - startY;
          const proj = ox * dirX + oy * dirY;
          if (proj > 0 && proj < Math.max(beamLen, gameState.width * 0.6)) {
            const perpDist = Math.abs(ox * dirY - oy * dirX);
            if (perpDist <= h.r + 12) {
              if (!h.discovered) {
                gameState.isDetectingHeat = true;
              }
              const powerBoost = (s.power ?? 1.0) * dualBoost;
              h.reveal = Math.min(1, h.reveal + dt * 1.4 * powerBoost);
              if (!h.discovered && h.reveal >= 1) {
                h.discovered = true;
                gameState.score += 50;
                playSfx("discover");
              }
            }
          }
        }
      }
    }

    // Automatically advance to Level Completed once all heat sources are discovered
    if (
      gameState.heatSources.length > 0 &&
      gameState.heatSources.every((h) => h.discovered)
    ) {
      setState(GAME_STATES.LEVEL_COMPLETE);
      return;
    }

    updateHud();
  }

  // Update pooled ambient particles
  const { particles, width, height } = gameState;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.y -= p.speedY * dt;
    p.x = p.baseX + Math.sin(gameState.elapsed * p.swayFreq + p.phase) * p.swayAmp;

    if (p.y < -10 || p.x < -20 || p.x > width + 20) {
      resetParticle(p, false);
    }
  }

  // Update concentric emission waves
  for (let i = 0; i < gameState.waves.length; i++) {
    const w = gameState.waves[i];
    w.progress += dt * 0.42;
    if (w.progress >= 1) {
      w.progress -= 1;
    }
  }
}

function renderParticles() {
  const { particles } = gameState;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = p.warm
      ? `rgba(244, 198, 130, ${p.alpha})`
      : `rgba(127, 209, 168, ${p.alpha})`;
    ctx.fill();
  }
}

function renderThermalWaves() {
  const { bonsai, sensor, waves } = gameState;
  const startX = bonsai.x + 12 * bonsai.scale;
  const startY = bonsai.y - 165 * bonsai.scale;
  const maxRadius = Math.hypot(sensor.x - startX, sensor.y - 135 * sensor.scale - startY) * 0.88;

  ctx.save();
  for (let i = 0; i < waves.length; i++) {
    const t = waves[i].progress;
    const radius = 24 * bonsai.scale + t * maxRadius;
    const alpha = (1 - t) * 0.28;

    ctx.beginPath();
    ctx.arc(startX, startY, radius, -0.55, 0.45);
    ctx.strokeStyle = `rgba(244, 198, 130, ${alpha})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function renderBonsai() {
  const { x, y, scale } = gameState.bonsai;
  const sway = Math.sin(gameState.elapsed * 1.35) * 4;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(0, 4, 88, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ceramic pot
  ctx.fillStyle = "#5c3d31";
  ctx.beginPath();
  ctx.moveTo(-66, -42);
  ctx.lineTo(66, -42);
  ctx.lineTo(50, -4);
  ctx.lineTo(-50, -4);
  ctx.closePath();
  ctx.fill();

  // Pot rim
  ctx.fillStyle = "#7a5141";
  ctx.beginPath();
  ctx.roundRect(-72, -52, 144, 14, 5);
  ctx.fill();

  // Soil mound
  ctx.fillStyle = "#2b211a";
  ctx.beginPath();
  ctx.ellipse(0, -52, 62, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Curved bonsai trunk
  ctx.strokeStyle = "#5a4234";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(-8, -54);
  ctx.bezierCurveTo(-24, -108, 28, -128, 6 + sway * 0.35, -172);
  ctx.stroke();

  // Left secondary branch
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-4, -112);
  ctx.quadraticCurveTo(-56, -122, -74 + sway * 0.5, -142);
  ctx.stroke();

  // Right secondary branch
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(10, -138);
  ctx.quadraticCurveTo(56, -142, 74 + sway * 0.5, -158);
  ctx.stroke();

  // Foliage canopy pads (gentle sway animation)
  const pads = [
    { cx: -74 + sway * 0.65, cy: -148, rx: 46, ry: 22, color: "#2d6b52" },
    { cx: 74 + sway * 0.65, cy: -162, rx: 42, ry: 20, color: "#32755a" },
    { cx: 8 + sway * 0.85, cy: -188, rx: 64, ry: 28, color: "#3c8a6b" },
    { cx: -12 + sway * 0.9, cy: -200, rx: 40, ry: 18, color: "#4ea380" },
  ];

  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    ctx.fillStyle = pad.color;
    ctx.beginPath();
    ctx.ellipse(pad.cx, pad.cy, pad.rx, pad.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle soft blossoms
  const blossoms = [
    { bx: -24 + sway * 0.9, by: -198 },
    { bx: 28 + sway * 0.85, by: -184 },
    { bx: -76 + sway * 0.65, by: -154 },
    { bx: 68 + sway * 0.65, by: -168 },
  ];
  ctx.fillStyle = "#f2c6c2";
  for (let i = 0; i < blossoms.length; i++) {
    ctx.beginPath();
    ctx.arc(blossoms[i].bx, blossoms[i].by, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Overgrown branches (clickable to prune & clear energy pathways)
  for (let i = 0; i < gameState.overgrownBranches.length; i++) {
    const b = gameState.overgrownBranches[i];
    if (b.pruned) continue;
    const bx = b.ox + sway * 0.7;
    const by = b.oy;
    const isHovered = i === gameState.hoveredBranchIndex;

    ctx.strokeStyle = "#3f2e24";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(bx * 0.68, by + 16);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.fillStyle = isHovered ? "#2f6b4f" : "#1c4534";
    ctx.strokeStyle = isHovered ? "#f4c682" : "rgba(127, 209, 168, 0.25)";
    ctx.lineWidth = isHovered ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.arc(bx, by, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Permanent branch-knot obstacles along trunk & secondary branches
  for (let i = 0; i < gameState.branchKnots.length; i++) {
    const k = gameState.branchKnots[i];
    const glow = k.hitIntensity;

    ctx.fillStyle = glow > 0.05 ? "#6e3d28" : "#3b291f";
    ctx.strokeStyle = glow > 0.05
      ? `rgba(255, 130, 82, ${0.4 + glow * 0.6})`
      : "#251912";
    ctx.lineWidth = glow > 0.05 ? 2.8 : 2;
    ctx.beginPath();
    ctx.arc(k.ox, k.oy, k.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner wood-ring swirl
    ctx.strokeStyle = glow > 0.05
      ? `rgba(255, 198, 128, ${0.35 + glow * 0.55})`
      : "rgba(92, 66, 52, 0.6)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(k.ox, k.oy, k.r * 0.52, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function renderBolometer() {
  const { bonsai, sensor, sensors, selectedSensorIndex, hoveredSensorIndex } = gameState;
  const list = sensors.length ? sensors : [{ id: "S2", x: sensor.x, y: sensor.y, scale: sensor.scale, facing: -1, color: "244, 198, 130", aimOffset: 0 }];

  for (let idx = 0; idx < list.length; idx++) {
    const s = list[idx];
    const isSelected = idx === selectedSensorIndex;
    const isHovered = idx === hoveredSensorIndex;
    const { x, y, scale, facing, color, aimOffset } = s;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Highlight ring behind selected or hovered sensor
    if (isSelected || isHovered) {
      const pulse = isSelected ? 1 + Math.sin(gameState.elapsed * 4) * 0.06 : 1;
      ctx.save();
      ctx.translate(0, -138);
      ctx.beginPath();
      ctx.arc(0, 0, 56 * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = isSelected
        ? `rgba(${color}, 0.85)`
        : `rgba(${color}, 0.38)`;
      ctx.lineWidth = isSelected ? 2.8 : 1.8;
      ctx.setLineDash(isSelected ? [8, 5] : [4, 6]);
      ctx.stroke();
      ctx.restore();
    }

    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 42, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Base plate & stand
    ctx.fillStyle = "#2b3835";
    ctx.beginPath();
    ctx.roundRect(-34, -14, 68, 14, 4);
    ctx.fill();
    ctx.fillStyle = "#485d58";
    ctx.fillRect(-6, -126, 12, 114);

    // Flip head horizontally when facing right, then physically rotate by aimOffset
    const tiltRad = (aimOffset * Math.PI) / 180;
    ctx.save();
    ctx.translate(0, -138);
    ctx.scale(facing, 1);
    ctx.rotate(tiltRad);

    // Sensor head housing
    ctx.fillStyle = "#22302d";
    ctx.strokeStyle = isSelected ? `rgb(${color})` : isHovered ? "#8ec9b2" : "#5c7d74";
    ctx.lineWidth = isSelected ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.roundRect(-40, -24, 80, 48, 8);
    ctx.fill();
    ctx.stroke();

    // Thermal aperture / lens
    ctx.fillStyle = "#121a18";
    ctx.beginPath();
    ctx.arc(-30, 0, 12, 0, Math.PI * 2);
    ctx.fill();

    const lensPulse = (isSelected ? 0.72 : 0.45) + Math.sin(gameState.elapsed * 3.2 + idx) * 0.25;
    ctx.fillStyle = `rgba(${color}, ${lensPulse})`;
    ctx.beginPath();
    ctx.arc(-30, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();

    // Mini readout screen
    ctx.fillStyle = "#0e1915";
    ctx.beginPath();
    ctx.roundRect(-8, -14, 38, 28, 4);
    ctx.fill();

    ctx.strokeStyle = isSelected ? `rgb(${color})` : "#7fd1a8";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= 30; i += 3) {
      const wx = -4 + i;
      const wy = Math.sin(sensor.scanPhase * 2 + i * 0.35 + idx) * 6;
      if (i === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();

    // Status LED
    ctx.fillStyle = isSelected ? `rgb(${color})` : "#7fd1a8";
    ctx.beginPath();
    ctx.arc(31, -14, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Sensor ID badge above head
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = isSelected ? `rgb(${color})` : "rgba(230, 242, 236, 0.7)";
    ctx.fillText(isSelected ? `${s.id} · ACTIVE` : s.id, 0, -172);

    ctx.restore();

    // Radiant glowing energy beam with ray-canopy collision & activation effects
    const beamAngle = facing === 1 ? -tiltRad : Math.PI + tiltRad;
    const dirX = Math.cos(beamAngle);
    const dirY = Math.sin(beamAngle);
    const beamStartX = x + dirX * 32 * scale;
    const beamStartY = y - 138 * scale + dirY * 32 * scale;
    const maxLen = Math.hypot(gameState.width, gameState.height);
    const result = castBeamToCanopy(beamStartX, beamStartY, dirX, dirY, maxLen);

    if (s.beamActive) {
      const pulse = 1 + Math.sin(gameState.elapsed * 12 + idx) * 0.14;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Outer glowing energy aura (scaled by allocated sensor power)
      const pScale = 0.75 + (s.power ?? 1.0) * 0.35;
      ctx.strokeStyle = `rgba(${color}, ${isSelected ? 0.38 : 0.24})`;
      ctx.lineWidth = (isSelected ? 16 : 11) * scale * pulse * pScale;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(beamStartX, beamStartY);
      ctx.lineTo(result.endX, result.endY);
      ctx.stroke();

      // Inner bright core
      ctx.strokeStyle = "rgba(255, 250, 235, 0.9)";
      ctx.lineWidth = (isSelected ? 3.8 : 2.6) * scale * pulse;
      ctx.beginPath();
      ctx.moveTo(beamStartX, beamStartY);
      ctx.lineTo(result.endX, result.endY);
      ctx.stroke();

      // Split energy pathway effect when sensor is boosted to 150% power
      if ((s.power ?? 1.0) >= 1.5) {
        const splitAngles = [beamAngle - 0.14, beamAngle + 0.14];
        ctx.strokeStyle = `rgba(${color}, 0.28)`;
        ctx.lineWidth = 3.2 * scale;
        for (let a = 0; a < splitAngles.length; a++) {
          const sa = splitAngles[a];
          ctx.beginPath();
          ctx.moveTo(beamStartX, beamStartY);
          ctx.lineTo(
            beamStartX + Math.cos(sa) * Math.min(result.distance, 180 * scale),
            beamStartY + Math.sin(sa) * Math.min(result.distance, 180 * scale)
          );
          ctx.stroke();
        }
      }

      // Activation flash ring at lens aperture
      if (s.activationFlash > 0) {
        const ringR = (10 + (1 - s.activationFlash) * 34) * scale;
        ctx.strokeStyle = `rgba(${color}, ${s.activationFlash})`;
        ctx.lineWidth = 3 * scale;
        ctx.beginPath();
        ctx.arc(beamStartX, beamStartY, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Collision impact flare on bonsai canopy
      if (result.hit) {
        const flareR = (14 + Math.sin(gameState.elapsed * 16) * 4) * scale;
        const flareGrad = ctx.createRadialGradient(
          result.endX,
          result.endY,
          2,
          result.endX,
          result.endY,
          flareR
        );
        flareGrad.addColorStop(0, "rgba(255, 255, 240, 0.95)");
        flareGrad.addColorStop(0.45, `rgba(${color}, 0.65)`);
        flareGrad.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = flareGrad;
        ctx.beginPath();
        ctx.arc(result.endX, result.endY, flareR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    } else if (isSelected) {
      // Subtle dashed aim preview guide line when selected sensor is off
      ctx.save();
      ctx.strokeStyle = `rgba(${color}, 0.35)`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(beamStartX, beamStartY);
      ctx.lineTo(result.endX, result.endY);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function renderHeatSources() {
  const { width, height, heatSources, elapsed } = gameState;
  const s = Math.min(width / 920, height / 518);

  for (let i = 0; i < heatSources.length; i++) {
    const h = heatSources[i];
    const hx = h.rx * width;
    const hy = h.ry * height;
    const radius = h.r * s;

    ctx.save();
    // Dark chamber alcove housing the hidden heat source
    ctx.fillStyle = "rgba(8, 12, 12, 0.78)";
    ctx.strokeStyle = h.discovered
      ? "rgba(255, 168, 92, 0.75)"
      : "rgba(92, 118, 110, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, radius + 6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hidden heat source glow (faint until revealed by a radiant beam)
    if (h.reveal > 0.02) {
      const pulse = 1 + Math.sin(elapsed * 5 + h.pulsePhase) * 0.12;
      const glowR = radius * (1.2 + h.reveal * 0.8) * pulse;
      const grad = ctx.createRadialGradient(hx, hy, 2, hx, hy, glowR);
      grad.addColorStop(0, `rgba(255, 224, 150, ${0.9 * h.reveal})`);
      grad.addColorStop(0.5, `rgba(255, 118, 66, ${0.6 * h.reveal})`);
      grad.addColorStop(1, "rgba(255, 92, 46, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hx, hy, glowR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Very subtle silhouette hint inside dark chamber
      ctx.fillStyle = "rgba(255, 140, 80, 0.06)";
      ctx.beginPath();
      ctx.arc(hx, hy, radius * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Progress arc while discovering, or label badge when discovered
    if (h.discovered) {
      ctx.font = "600 11px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(255, 224, 150, 0.95)";
      ctx.fillText(`H${h.id}`, hx, hy - radius - 11 * s);
    } else if (h.reveal > 0) {
      ctx.strokeStyle = "rgba(255, 198, 110, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(hx, hy, radius + 9 * s, -Math.PI / 2, -Math.PI / 2 + h.reveal * Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function renderOutputChutes() {
  const { width, height, chutes } = gameState;
  const s = Math.min(width / 920, height / 518);
  const deckY = height * 0.78 + 16 * s;
  const maxWatts = 100;

  const drawChute = (cx, label, value, color) => {
    const ratio = Math.max(0, Math.min(1, value / maxWatts));
    const barW = 120 * s;
    const barH = 14 * s;
    ctx.save();
    ctx.fillStyle = "rgba(12, 20, 18, 0.82)";
    ctx.strokeStyle = chutes.balanced
      ? "rgba(127, 209, 168, 0.85)"
      : "rgba(244, 198, 130, 0.45)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(cx - barW / 2, deckY, barW, barH, 6);
    ctx.fill();
    ctx.stroke();

    if (ratio > 0.01) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(cx - barW / 2 + 2, deckY + 2, (barW - 4) * ratio, barH - 4, 4);
      ctx.fill();
    }

    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#e6f2ec";
    ctx.fillText(`${label}: ${Math.round(value)}W`, cx, deckY + barH + 16 * s);
    ctx.restore();
  };

  drawChute(width * 0.30, "Chute A", chutes.a, "rgba(244, 152, 130, 0.9)");
  drawChute(width * 0.70, "Chute B", chutes.b, "rgba(127, 209, 168, 0.9)");

  // Center balance indicator between the two competing chutes
  ctx.save();
  ctx.font = "700 11px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = chutes.balanced ? "#7fd1a8" : "#f4c682";
  ctx.fillText(chutes.balanced ? "BALANCED" : "IMBALANCED", width * 0.5, deckY + 11 * s);
  ctx.restore();
}

function renderTutorialHint() {
  if (gameState.mode !== GAME_STATES.PLAYING || gameState.currentLevelIndex !== 0) {
    return;
  }

  const prunedCount = gameState.overgrownBranches.filter((b) => b.pruned).length;
  const activeBeams = gameState.sensors.filter((s) => s.beamActive).length;
  let tip = "Great! Sweep your beams to uncover all hidden heat sources.";
  if (prunedCount === 0) {
    tip = "Step 1: Click a dark overgrown branch on the bonsai to prune it.";
  } else if (activeBeams < 2) {
    tip = "Step 2: Press 1–3 to select another sensor and Space to fire its beam.";
  } else if (!gameState.chutes.balanced) {
    tip = "Step 3: Press [ / ] (or click Power) to balance Chute A & B.";
  }

  const { width } = gameState;
  ctx.save();
  ctx.font = "500 12px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  const textW = ctx.measureText(tip).width;
  const boxW = textW + 28;
  const boxH = 26;
  const bx = (width - boxW) / 2;
  const by = 52;

  ctx.fillStyle = "rgba(16, 28, 26, 0.82)";
  ctx.strokeStyle = "rgba(127, 209, 168, 0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 999);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#e6f2ec";
  ctx.fillText(tip, width / 2, by + 17);
  ctx.restore();
}

function render() {
  const { width, height } = gameState;

  // Blit cached static background layers in a single draw call
  ctx.drawImage(bgCache, 0, 0, width, height);

  renderParticles();
  renderThermalWaves();
  renderHeatSources();
  renderBonsai();
  renderBolometer();
  renderOutputChutes();
  renderTutorialHint();
}

function updatePerformanceStats(frameDurationMs, dt) {
  gameState.fpsFrames += 1;
  gameState.fpsTimer += dt;
  gameState.frameTimeSum += frameDurationMs;

  if (gameState.fpsTimer >= 0.5) {
    const fps = Math.round(gameState.fpsFrames / gameState.fpsTimer);
    const avgMs = (gameState.frameTimeSum / gameState.fpsFrames).toFixed(1);
    if (fpsCounter) {
      fpsCounter.textContent = `FPS: ${fps} | Frame: ${avgMs} ms`;
    }
    gameState.fpsFrames = 0;
    gameState.fpsTimer = 0;
    gameState.frameTimeSum = 0;
  }
}

function gameLoop(timestamp) {
  if (!gameState.running) return;

  if (!gameState.lastTime) {
    gameState.lastTime = timestamp;
  }

  const frameStart = performance.now();
  const dt = Math.min((timestamp - gameState.lastTime) / 1000, MAX_DT);
  gameState.lastTime = timestamp;

  update(dt);
  render();

  const frameDurationMs = performance.now() - frameStart;
  updatePerformanceStats(frameDurationMs, dt);

  gameState.rafId = window.requestAnimationFrame(gameLoop);
}

function init() {
  resizeCanvas();
  initParticles();
  initWaves();
  buildLevelSelectCards();
  bindUIEvents();
  generateHeatSources(0);
  generateOvergrownBranches();
  generateBranchKnots();
  setState(GAME_STATES.MAIN_MENU);

  window.addEventListener("resize", resizeCanvas);

  gameState.running = true;
  gameState.lastTime = 0;
  gameState.rafId = window.requestAnimationFrame(gameLoop);
}

init();
