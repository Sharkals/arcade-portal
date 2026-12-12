(() => {
  const canvas = document.querySelector("#game-canvas");
  const ctx = canvas.getContext("2d");
  const wrap = document.querySelector(".canvas-wrap");
  const overlay = document.querySelector("#game-overlay");
  const playButton = document.querySelector("#play-button");
  const playButtonLabel = document.querySelector("#play-button-label");
  const scoreElement = document.querySelector("#score");
  const bestElement = document.querySelector("#best-score");
  const overlayKicker = document.querySelector("#overlay-kicker");
  const overlayTitle = document.querySelector("#overlay-title");
  const overlayCopy = document.querySelector("#overlay-copy");
  const toast = document.querySelector("#toast");
  const palette = {
    background: "#080b16",
    road: "#111326",
    roadLine: "rgba(165, 139, 255, .42)",
    mint: "#55f2c5",
    purple: "#a98aff",
    obstacle: "#ff597e"
  };
  const game = {
    state: "ready",
    lane: 0,
    visualLane: 0,
    score: 0,
    best: Number(localStorage.getItem("arcade-slope-best") || 0),
    speed: 0.28,
    roadOffset: 0,
    obstacles: [],
    spawnClock: 0,
    lastFrame: 0,
    muted: true,
    audioContext: null
  };

  bestElement.textContent = formatScore(game.best);

  function formatScore(value) {
    return String(Math.floor(value)).padStart(4, "0");
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }

  function roadCenter(y, width, height) {
    const progress = (y / height) * 1.3;
    return width * 0.5 + Math.sin(game.roadOffset * 0.38 + progress * 2.2) * (width * 0.09 * progress);
  }

  function roadHalfWidth(y, width, height) {
    const progress = Math.max(0, y / height);
    return width * (0.055 + progress * 0.39);
  }

  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#0b1020");
    bg.addColorStop(1, "#111126");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(width / 2, height * .32, 0, width / 2, height * .32, height * .8);
    glow.addColorStop(0, "rgba(80, 68, 148, .22)");
    glow.addColorStop(1, "rgba(8, 10, 20, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    const horizon = height * .2;
    const baseY = height * 1.1;
    const segments = 28;
    for (let i = 0; i < segments; i++) {
      const t0 = i / segments;
      const t1 = (i + 1) / segments;
      const y0 = horizon + (baseY - horizon) * t0;
      const y1 = horizon + (baseY - horizon) * t1;
      const c0 = roadCenter(y0, width, height);
      const c1 = roadCenter(y1, width, height);
      const w0 = roadHalfWidth(y0, width, height);
      const w1 = roadHalfWidth(y1, width, height);
      ctx.beginPath();
      ctx.moveTo(c0 - w0, y0);
      ctx.lineTo(c0 + w0, y0);
      ctx.lineTo(c1 + w1, y1);
      ctx.lineTo(c1 - w1, y1);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? "#111326" : "#121428";
      ctx.fill();

      ctx.strokeStyle = `rgba(169, 138, 255, ${0.13 + t0 * .3})`;
      ctx.lineWidth = 1 + t0 * 2;
      ctx.beginPath();
      ctx.moveTo(c0 - w0, y0);
      ctx.lineTo(c1 - w1, y1);
      ctx.moveTo(c0 + w0, y0);
      ctx.lineTo(c1 + w1, y1);
      ctx.stroke();
    }

    for (let laneDivider = -1; laneDivider <= 1; laneDivider += 2) {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const y = horizon + (baseY - horizon) * t;
        const center = roadCenter(y, width, height);
        const x = center + roadHalfWidth(y, width, height) * laneDivider / 3;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.setLineDash([6, 12]);
      ctx.lineDashOffset = -game.roadOffset * 32;
      ctx.strokeStyle = "rgba(182, 170, 231, .23)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const horizonGlow = ctx.createLinearGradient(0, horizon - 2, 0, horizon + 16);
    horizonGlow.addColorStop(0, "rgba(93, 220, 207, 0)");
    horizonGlow.addColorStop(1, "rgba(93, 220, 207, .1)");
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, horizon, width, 16);

    for (const obstacle of game.obstacles) drawObstacle(obstacle, width, height, horizon);
    drawPlayer(width, height);
  }

  function drawObstacle(obstacle, width, height, horizon) {
    const progress = 1 - obstacle.depth;
    if (progress < 0 || progress > 1.05) return;
    const y = horizon + progress * (height * .87);
    const roadWidth = roadHalfWidth(y, width, height);
    const center = roadCenter(y, width, height);
    const laneX = center + (obstacle.lane * roadWidth * .31);
    const size = 8 + Math.max(0, progress) * 30;
    const blockW = size * .82;
    const blockH = size * .78;
    ctx.save();
    ctx.shadowColor = "rgba(255, 73, 121, .55)";
    ctx.shadowBlur = 7 + progress * 12;
    ctx.fillStyle = palette.obstacle;
    ctx.beginPath();
    ctx.moveTo(laneX - blockW / 2, y - blockH);
    ctx.lineTo(laneX + blockW / 2, y - blockH);
    ctx.lineTo(laneX + blockW / 2, y);
    ctx.lineTo(laneX - blockW / 2, y);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255, 221, 231, .56)";
    ctx.fillRect(laneX - blockW / 2, y - blockH, blockW, Math.max(1, blockH * .1));
    ctx.restore();
  }

  function drawPlayer(width, height) {
    const y = height * .77;
    const center = roadCenter(y, width, height);
    const x = center + game.visualLane * roadHalfWidth(y, width, height) * .31;
    const size = Math.max(13, Math.min(24, width * .035));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(.14);
    ctx.shadowColor = "rgba(122, 245, 214, .66)";
    ctx.shadowBlur = 19;
    const ball = ctx.createLinearGradient(-size / 2, -size, size / 2, size / 2);
    ball.addColorStop(0, "#e4fff9");
    ball.addColorStop(.42, "#6df5cf");
    ball.addColorStop(1, "#36a9aa");
    ctx.fillStyle = ball;
    ctx.beginPath();
    ctx.roundRect(-size / 2, -size, size, size, size * .22);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,.82)";
    ctx.beginPath();
    ctx.arc(-size * .18, -size * .79, size * .105, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function update(delta) {
    if (game.state !== "playing") return;
    const dt = Math.min(delta / 1000, .04);
    game.score += dt * game.speed * 135;
    game.speed = Math.min(.55, .28 + game.score / 9500);
    game.roadOffset += dt * game.speed;
    game.visualLane += (game.lane - game.visualLane) * Math.min(1, dt * 13);
    game.spawnClock += dt * game.speed;
    if (game.spawnClock > .58) {
      game.spawnClock = 0;
      const lane = Math.floor(Math.random() * 3) - 1;
      game.obstacles.push({ lane, depth: 1 });
    }
    game.obstacles.forEach((obstacle) => {
      const previousDepth = obstacle.depth;
      obstacle.depth -= dt * (game.speed * 1.52);
      if (previousDepth > .345 && obstacle.depth <= .345 && obstacle.lane === game.lane) endGame();
    });
    game.obstacles = game.obstacles.filter((obstacle) => obstacle.depth > -.08);
    scoreElement.textContent = formatScore(game.score);
  }

  function frame(timestamp) {
    const delta = timestamp - (game.lastFrame || timestamp);
    game.lastFrame = timestamp;
    update(delta);
    draw();
    requestAnimationFrame(frame);
  }

  function startGame() {
    game.state = "playing";
    game.lane = 0;
    game.visualLane = 0;
    game.score = 0;
    game.speed = .28;
    game.obstacles = [];
    game.spawnClock = 0;
    game.lastFrame = performance.now();
    scoreElement.textContent = "0000";
    playTone(440, .08);
    overlay.classList.add("hidden");
  }

  function endGame() {
    if (game.state !== "playing") return;
    game.state = "over";
    if (game.score > game.best) {
      game.best = Math.floor(game.score);
      localStorage.setItem("arcade-slope-best", String(game.best));
      bestElement.textContent = formatScore(game.best);
      overlayKicker.textContent = "NEW PERSONAL BEST";
    } else {
      overlayKicker.textContent = "RUN COMPLETE";
    }
    playTone(155, .22, "sawtooth");
    overlayTitle.textContent = `${Math.floor(game.score)} meters`;
    overlayCopy.textContent = "The slope goes on. Ready for another run?";
    playButtonLabel.textContent = "Play again";
    overlay.classList.remove("hidden");
  }

  function move(direction) {
    if (game.state !== "playing") return;
    const nextLane = Math.max(-1, Math.min(1, game.lane + direction));
    if (nextLane !== game.lane) playTone(270 + nextLane * 80, .045, "triangle");
    game.lane = nextLane;
  }

  function playTone(frequency, duration, type = "sine") {
    if (game.muted) return;
    game.audioContext ||= new AudioContext();
    const oscillator = game.audioContext.createOscillator();
    const volume = game.audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(.045, game.audioContext.currentTime);
    volume.gain.exponentialRampToValueAtTime(.001, game.audioContext.currentTime + duration);
    oscillator.connect(volume);
    volume.connect(game.audioContext.destination);
    oscillator.start();
    oscillator.stop(game.audioContext.currentTime + duration);
  }

  playButton.addEventListener("click", startGame);
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (key === "arrowleft" || key === "a") move(-1);
    if (key === "arrowright" || key === "d") move(1);
    if (key === " " && game.state !== "playing") startGame();
  });

  let touchStartX = 0;
  wrap.addEventListener("pointerdown", (event) => {
    touchStartX = event.clientX;
  });
  wrap.addEventListener("pointerup", (event) => {
    if (game.state !== "playing") return;
    const deltaX = event.clientX - touchStartX;
    if (Math.abs(deltaX) > 18) move(deltaX < 0 ? -1 : 1);
    else move(event.clientX < wrap.getBoundingClientRect().left + wrap.clientWidth / 2 ? -1 : 1);
  });

  document.querySelector("#fullscreen-button").addEventListener("click", async () => {
    const frameElement = document.querySelector(".game-frame");
    if (!document.fullscreenElement) {
      await frameElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  });

  document.querySelector("#sound-toggle").addEventListener("click", (event) => {
    game.muted = !game.muted;
    event.currentTarget.classList.toggle("is-muted", !game.muted);
    event.currentTarget.setAttribute("aria-label", game.muted ? "Toggle sound" : "Sound is on");
    showToast(game.muted ? "Sound off" : "Sound on");
  });

  let toastTimer;
  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 1500);
  }

  document.querySelector("#game-search").addEventListener("input", (event) => {
    const query = event.target.value.trim().toLowerCase();
    let visible = 0;
    document.querySelectorAll(".game-card").forEach((card) => {
      const match = card.dataset.name.includes(query);
      card.hidden = !match;
      if (match) visible += 1;
    });
    document.querySelector("#empty-search").hidden = visible > 0;
  });

  document.querySelectorAll(".game-card").forEach((card) => {
    card.addEventListener("click", () => {
      if (card.dataset.action === "play-slope") {
        document.querySelector("#play").scrollIntoView({ behavior: "smooth" });
        if (game.state !== "playing") startGame();
      } else {
        showToast("More arcade favorites are on the way!");
      }
    });
  });

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  requestAnimationFrame(frame);
})();
