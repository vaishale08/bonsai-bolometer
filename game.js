// Bonsai Bolometer — Phase 1: Project Setup
// Initializes the HTML5 Canvas, game container sizing, and main game loop.

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const fpsCounter = document.getElementById("fps-counter");
const canvasSizeLabel = document.getElementById("canvas-size");

const gameState = {
  width: 0,
  height: 0,
  elapsed: 0,
  lastTime: 0,
  running: false,
  fpsFrames: 0,
  fpsTimer: 0,
  rafId: null,
};

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  gameState.width = Math.max(1, Math.floor(rect.width));
  gameState.height = Math.max(1, Math.floor(rect.height));

  canvas.width = Math.floor(gameState.width * dpr);
  canvas.height = Math.floor(gameState.height * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (canvasSizeLabel) {
    canvasSizeLabel.textContent = `${gameState.width} × ${gameState.height}`;
  }
}

function update(dt) {
  gameState.elapsed += dt;

  // Update FPS counter once every 0.5 seconds
  gameState.fpsFrames += 1;
  gameState.fpsTimer += dt;
  if (gameState.fpsTimer >= 0.5) {
    const fps = Math.round(gameState.fpsFrames / gameState.fpsTimer);
    if (fpsCounter) {
      fpsCounter.textContent = `FPS: ${fps}`;
    }
    gameState.fpsFrames = 0;
    gameState.fpsTimer = 0;
  }
}

function renderBackgroundGrid(width, height) {
  const gridSize = 40;
  ctx.strokeStyle = "rgba(127, 209, 168, 0.06)";
  ctx.lineWidth = 1;

  ctx.beginPath();
  for (let x = gridSize; x < width; x += gridSize) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = gridSize; y < height; y += gridSize) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
}

function render() {
  const { width, height, elapsed } = gameState;

  // Clear canvas
  ctx.fillStyle = "#1d2a24";
  ctx.fillRect(0, 0, width, height);

  renderBackgroundGrid(width, height);

  // Pulsing placeholder indicator to confirm the main loop is active
  const cx = width / 2;
  const cy = height / 2;
  const pulse = 1 + Math.sin(elapsed * 2.5) * 0.08;

  ctx.save();
  ctx.translate(cx, cy);

  ctx.beginPath();
  ctx.arc(0, 0, 44 * pulse, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(127, 209, 168, 0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fillStyle = "#7fd1a8";
  ctx.fill();

  ctx.fillStyle = "#e6f2ec";
  ctx.font = "600 18px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Bonsai Bolometer", 0, 82);

  ctx.fillStyle = "#8ea89b";
  ctx.font = "400 13px system-ui, -apple-system, sans-serif";
  ctx.fillText("Phase 1 initialized — game loop running", 0, 104);

  ctx.restore();
}

function gameLoop(timestamp) {
  if (!gameState.running) return;

  if (!gameState.lastTime) {
    gameState.lastTime = timestamp;
  }

  // Clamp dt to avoid large jumps when switching tabs
  const dt = Math.min((timestamp - gameState.lastTime) / 1000, 0.1);
  gameState.lastTime = timestamp;

  update(dt);
  render();

  gameState.rafId = window.requestAnimationFrame(gameLoop);
}

function init() {
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  gameState.running = true;
  gameState.lastTime = 0;
  gameState.rafId = window.requestAnimationFrame(gameLoop);
}

init();
