const video = document.querySelector("#camera");
const sceneCanvas = document.querySelector("#scene-canvas");
const fogCanvas = document.querySelector("#fog-canvas");
const gestureCanvas = document.querySelector("#gesture-canvas");
const startButton = document.querySelector("#start-button");
const permissionPanel = document.querySelector("#permission-panel");
const trackingStatus = document.querySelector("#tracking-status");
const soundStatus = document.querySelector("#sound-status");

const sceneCtx = sceneCanvas.getContext("2d", { alpha: false });
const fogCtx = fogCanvas.getContext("2d");
const gestureCtx = gestureCanvas.getContext("2d");

const state = {
  width: 0,
  height: 0,
  dpr: 1,
  lastFinger: null,
  lastPalmAt: 0,
  wipeDrops: [],
  rainDrops: [],
  fogNoise: null,
  fogRestoreAlpha: 0.004,
  audio: null,
  isRubbing: false,
  isTracking: false,
  lastMoveAt: 0,
  handLabel: "",
};

function fitCanvas(canvas, ctx) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width: rect.width, height: rect.height, dpr };
}

function resize() {
  const size = fitCanvas(sceneCanvas, sceneCtx);
  fitCanvas(fogCanvas, fogCtx);
  fitCanvas(gestureCanvas, gestureCtx);
  state.width = size.width;
  state.height = size.height;
  state.dpr = size.dpr;
  state.fogNoise = buildFogTexture(320, 220);
  seedRainDrops();
  drawScene();
  paintFog(true);
}

function buildFogTexture(width, height) {
  const offscreen = document.createElement("canvas");
  const ctx = offscreen.getContext("2d");
  offscreen.width = width;
  offscreen.height = height;

  const image = ctx.createImageData(width, height);
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = 155 + Math.random() * 92;
    image.data[i] = grain;
    image.data[i + 1] = grain;
    image.data[i + 2] = grain;
    image.data[i + 3] = 46 + Math.random() * 62;
  }
  ctx.putImageData(image, 0, 0);
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 900; i += 1) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const radius = 0.3 + Math.random() * 1.6;
    ctx.fillStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.12})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  return offscreen;
}

function seedRainDrops() {
  state.rainDrops = Array.from({ length: 130 }, () => ({
    x: Math.random() * state.width,
    y: Math.random() * state.height,
    length: 8 + Math.random() * 66,
    speed: 0.2 + Math.random() * 1.6,
    alpha: 0.05 + Math.random() * 0.2,
    width: 0.5 + Math.random() * 1.8,
  }));
}

function drawScene(time = 0) {
  const { width, height } = state;
  sceneCtx.clearRect(0, 0, width, height);

  const sky = sceneCtx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#050505");
  sky.addColorStop(0.38, "#141414");
  sky.addColorStop(0.72, "#070707");
  sky.addColorStop(1, "#020202");
  sceneCtx.fillStyle = sky;
  sceneCtx.fillRect(0, 0, width, height);

  drawBlurredLight(width * 0.18, height * 0.34, 70, 0.26);
  drawBlurredLight(width * 0.7, height * 0.42, 110, 0.18);
  drawBlurredLight(width * 0.85, height * 0.2, 46, 0.13);
  drawBlurredLight(width * 0.45, height * 0.78, 150, 0.11);

  sceneCtx.save();
  sceneCtx.fillStyle = "rgba(0,0,0,0.62)";
  sceneCtx.beginPath();
  sceneCtx.moveTo(0, height * 0.76);
  sceneCtx.bezierCurveTo(width * 0.16, height * 0.64, width * 0.25, height * 0.8, width * 0.42, height * 0.68);
  sceneCtx.bezierCurveTo(width * 0.62, height * 0.52, width * 0.72, height * 0.78, width, height * 0.61);
  sceneCtx.lineTo(width, height);
  sceneCtx.lineTo(0, height);
  sceneCtx.closePath();
  sceneCtx.fill();
  sceneCtx.restore();

  sceneCtx.save();
  sceneCtx.strokeStyle = "rgba(255,255,255,0.09)";
  sceneCtx.lineWidth = 1;
  for (let i = 0; i < 12; i += 1) {
    const x = ((i / 11) * width + time * 0.012) % width;
    sceneCtx.beginPath();
    sceneCtx.moveTo(x, height * 0.08);
    sceneCtx.lineTo(x - width * 0.11, height);
    sceneCtx.stroke();
  }
  sceneCtx.restore();
}

function drawBlurredLight(x, y, radius, alpha) {
  const gradient = sceneCtx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(255,255,255,${alpha})`);
  gradient.addColorStop(0.28, `rgba(210,210,210,${alpha * 0.36})`);
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  sceneCtx.fillStyle = gradient;
  sceneCtx.beginPath();
  sceneCtx.arc(x, y, radius, 0, Math.PI * 2);
  sceneCtx.fill();
}

function paintFog(full = false) {
  const { width, height } = state;
  if (full) {
    fogCtx.clearRect(0, 0, width, height);
  }

  fogCtx.save();
  fogCtx.globalCompositeOperation = "source-over";
  fogCtx.globalAlpha = full ? 0.94 : state.fogRestoreAlpha;

  const veil = fogCtx.createLinearGradient(0, 0, width, height);
  veil.addColorStop(0, "rgba(245,245,245,0.92)");
  veil.addColorStop(0.45, "rgba(185,185,185,0.62)");
  veil.addColorStop(1, "rgba(235,235,235,0.86)");
  fogCtx.fillStyle = veil;
  fogCtx.fillRect(0, 0, width, height);

  if (state.fogNoise) {
    const pattern = fogCtx.createPattern(state.fogNoise, "repeat");
    fogCtx.globalAlpha = full ? 0.36 : 0.02;
    fogCtx.fillStyle = pattern;
    fogCtx.fillRect(0, 0, width, height);
  }
  fogCtx.restore();
}

function drawAmbientDrops() {
  const { width, height } = state;
  fogCtx.save();
  fogCtx.globalCompositeOperation = "source-over";
  for (const drop of state.rainDrops) {
    drop.y += drop.speed;
    drop.x += Math.sin(drop.y * 0.02) * 0.05;
    if (drop.y - drop.length > height) {
      drop.y = -30 - Math.random() * height * 0.18;
      drop.x = Math.random() * width;
    }
    const gradient = fogCtx.createLinearGradient(drop.x, drop.y - drop.length, drop.x, drop.y);
    gradient.addColorStop(0, `rgba(255,255,255,0)`);
    gradient.addColorStop(0.42, `rgba(255,255,255,${drop.alpha})`);
    gradient.addColorStop(1, `rgba(255,255,255,0)`);
    fogCtx.strokeStyle = gradient;
    fogCtx.lineWidth = drop.width;
    fogCtx.beginPath();
    fogCtx.moveTo(drop.x, drop.y - drop.length);
    fogCtx.quadraticCurveTo(drop.x + 2.5, drop.y - drop.length * 0.5, drop.x - 0.8, drop.y);
    fogCtx.stroke();
  }
  fogCtx.restore();
}

function wipeLine(from, to, radius) {
  const speed = Math.hypot(to.x - from.x, to.y - from.y);
  fogCtx.save();
  fogCtx.globalCompositeOperation = "destination-out";
  fogCtx.lineCap = "round";
  fogCtx.lineJoin = "round";
  fogCtx.lineWidth = radius * 2;
  fogCtx.strokeStyle = `rgba(0,0,0,${Math.min(0.94, 0.58 + speed / 80)})`;
  fogCtx.beginPath();
  fogCtx.moveTo(from.x, from.y);
  fogCtx.lineTo(to.x, to.y);
  fogCtx.stroke();
  fogCtx.restore();

  addEdgeDrops(to.x, to.y, radius, speed);
  drawGestureTrace(to.x, to.y, radius);
  updateFriction(speed);
}

function wipePalm(points, center, radius) {
  const now = performance.now();
  if (now - state.lastPalmAt < 850) {
    return;
  }
  state.lastPalmAt = now;

  fogCtx.save();
  fogCtx.globalCompositeOperation = "destination-out";
  fogCtx.fillStyle = "rgba(0,0,0,0.9)";
  fogCtx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) {
      fogCtx.moveTo(point.x, point.y);
    } else {
      fogCtx.lineTo(point.x, point.y);
    }
  });
  fogCtx.closePath();
  fogCtx.fill();

  fogCtx.beginPath();
  fogCtx.arc(center.x, center.y, radius * 0.9, 0, Math.PI * 2);
  fogCtx.fill();
  fogCtx.restore();

  for (let i = 0; i < 22; i += 1) {
    const angle = (Math.PI * 2 * i) / 22;
    addEdgeDrops(
      center.x + Math.cos(angle) * radius * (0.42 + Math.random() * 0.52),
      center.y + Math.sin(angle) * radius * (0.42 + Math.random() * 0.52),
      18,
      24 + Math.random() * 34,
    );
  }
  pulseGesture(center.x, center.y, radius);
  updateFriction(50);
}

function addEdgeDrops(x, y, radius, speed) {
  if (speed < 4 && Math.random() > 0.25) {
    return;
  }
  const count = Math.min(6, Math.max(1, Math.floor(speed / 18) + 1));
  for (let i = 0; i < count; i += 1) {
    const side = Math.random() > 0.5 ? 1 : -1;
    state.wipeDrops.push({
      x: x + side * radius * (0.58 + Math.random() * 0.52),
      y: y + (Math.random() - 0.5) * radius,
      vx: (Math.random() - 0.5) * 0.25,
      vy: 0.8 + Math.random() * 2.4,
      length: 10 + Math.random() * 34,
      alpha: 0.34 + Math.random() * 0.32,
      life: 280 + Math.random() * 480,
    });
  }
}

function drawWipeDrops(delta) {
  fogCtx.save();
  fogCtx.globalCompositeOperation = "source-over";
  for (let i = state.wipeDrops.length - 1; i >= 0; i -= 1) {
    const drop = state.wipeDrops[i];
    drop.life -= delta;
    drop.vy += 0.012 * delta;
    drop.x += drop.vx * delta;
    drop.y += drop.vy * (delta / 16);

    const alpha = Math.max(0, Math.min(drop.alpha, drop.life / 420));
    const gradient = fogCtx.createLinearGradient(drop.x, drop.y - drop.length, drop.x, drop.y + 4);
    gradient.addColorStop(0, `rgba(255,255,255,0)`);
    gradient.addColorStop(0.58, `rgba(255,255,255,${alpha})`);
    gradient.addColorStop(1, `rgba(20,20,20,${alpha * 0.28})`);
    fogCtx.strokeStyle = gradient;
    fogCtx.lineWidth = 1.1 + alpha * 2.1;
    fogCtx.beginPath();
    fogCtx.moveTo(drop.x, drop.y - drop.length);
    fogCtx.quadraticCurveTo(drop.x + 2, drop.y - drop.length * 0.25, drop.x, drop.y);
    fogCtx.stroke();

    if (drop.life <= 0 || drop.y > state.height + 80) {
      state.wipeDrops.splice(i, 1);
    }
  }
  fogCtx.restore();
}

function drawGestureTrace(x, y, radius) {
  gestureCtx.clearRect(0, 0, state.width, state.height);
  const gradient = gestureCtx.createRadialGradient(x, y, radius * 0.1, x, y, radius * 1.2);
  gradient.addColorStop(0, "rgba(255,255,255,0.24)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  gestureCtx.fillStyle = gradient;
  gestureCtx.beginPath();
  gestureCtx.arc(x, y, radius * 1.2, 0, Math.PI * 2);
  gestureCtx.fill();
}

function pulseGesture(x, y, radius) {
  gestureCtx.clearRect(0, 0, state.width, state.height);
  gestureCtx.strokeStyle = "rgba(255,255,255,0.22)";
  gestureCtx.lineWidth = 1.5;
  gestureCtx.beginPath();
  gestureCtx.arc(x, y, radius, 0, Math.PI * 2);
  gestureCtx.stroke();
}

function createAudio() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const context = new AudioContext();
  const master = context.createGain();
  const filter = context.createBiquadFilter();
  const noise = context.createBufferSource();
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < data.length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (Math.random() > 0.985 ? 1 : 0.22);
  }

  filter.type = "bandpass";
  filter.frequency.value = 900;
  filter.Q.value = 4.5;
  master.gain.value = 0;
  noise.buffer = buffer;
  noise.loop = true;
  noise.connect(filter);
  filter.connect(master);
  master.connect(context.destination);
  noise.start();

  state.audio = { context, master, filter };
}

function updateFriction(speed) {
  if (!state.audio) {
    return;
  }
  const { context, master, filter } = state.audio;
  const target = Math.min(0.12, Math.max(0.018, speed / 520));
  const frequency = 520 + Math.min(1450, speed * 19);
  master.gain.cancelScheduledValues(context.currentTime);
  filter.frequency.cancelScheduledValues(context.currentTime);
  master.gain.setTargetAtTime(target, context.currentTime, 0.018);
  filter.frequency.setTargetAtTime(frequency, context.currentTime, 0.03);
  state.isRubbing = true;
  state.lastMoveAt = performance.now();
  soundStatus.textContent = "sound on";
}

function stopFriction() {
  if (!state.audio || !state.isRubbing) {
    return;
  }
  const { context, master } = state.audio;
  master.gain.cancelScheduledValues(context.currentTime);
  master.gain.setTargetAtTime(0, context.currentTime, 0.025);
  state.isRubbing = false;
  soundStatus.textContent = "sound off";
}

function landmarkToPoint(landmark) {
  return {
    x: (1 - landmark.x) * state.width,
    y: landmark.y * state.height,
  };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isFingerExtended(landmarks, tip, pip) {
  return landmarks[tip].y < landmarks[pip].y - 0.025;
}

function detectOpenPalm(landmarks) {
  const fingers = [
    isFingerExtended(landmarks, 8, 6),
    isFingerExtended(landmarks, 12, 10),
    isFingerExtended(landmarks, 16, 14),
    isFingerExtended(landmarks, 20, 18),
  ];
  const wrist = landmarkToPoint(landmarks[0]);
  const middleBase = landmarkToPoint(landmarks[9]);
  const palmScale = distance(wrist, middleBase);
  const spread = distance(landmarkToPoint(landmarks[5]), landmarkToPoint(landmarks[17]));
  return fingers.filter(Boolean).length >= 4 && spread > palmScale * 0.62;
}

function palmPolygon(landmarks) {
  const indices = [0, 1, 2, 4, 8, 12, 16, 20, 18, 17, 13, 9, 5];
  return indices.map((index) => landmarkToPoint(landmarks[index]));
}

function palmCenterAndRadius(landmarks) {
  const points = [0, 5, 9, 13, 17].map((index) => landmarkToPoint(landmarks[index]));
  const center = points.reduce((acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }), { x: 0, y: 0 });
  center.x /= points.length;
  center.y /= points.length;
  const radius = Math.max(...points.map((point) => distance(center, point))) * 1.75;
  return { center, radius };
}

function handleHands(results) {
  if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
    state.lastFinger = null;
    state.isTracking = false;
    trackingStatus.textContent = "손 찾는 중";
    return;
  }

  const landmarks = results.multiHandLandmarks[0];
  const handedness = results.multiHandedness?.[0]?.label || "";
  state.handLabel = handedness;
  state.isTracking = true;

  if (detectOpenPalm(landmarks)) {
    const { center, radius } = palmCenterAndRadius(landmarks);
    wipePalm(palmPolygon(landmarks), center, radius);
    state.lastFinger = null;
    trackingStatus.textContent = "palm";
    return;
  }

  const indexTip = landmarkToPoint(landmarks[8]);
  const indexDip = landmarkToPoint(landmarks[7]);
  const radius = Math.max(22, Math.min(54, distance(indexTip, indexDip) * 2.7));
  if (state.lastFinger) {
    wipeLine(state.lastFinger, indexTip, radius);
  }
  state.lastFinger = indexTip;
  trackingStatus.textContent = "finger";
}

async function startCamera() {
  startButton.disabled = true;
  startButton.textContent = "시작 중";

  if (!state.audio) {
    createAudio();
  }
  await state.audio.context.resume();

  const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
  });
  hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.68,
    minTrackingConfidence: 0.58,
  });
  hands.onResults(handleHands);

  const camera = new Camera(video, {
    onFrame: async () => {
      await hands.send({ image: video });
    },
    width: 960,
    height: 540,
  });
  await camera.start();

  permissionPanel.classList.add("is-hidden");
  trackingStatus.textContent = "손 찾는 중";
}

let lastFrame = performance.now();
function animate(now = performance.now()) {
  const delta = Math.min(48, now - lastFrame);
  lastFrame = now;

  drawScene(now);
  paintFog(false);
  drawAmbientDrops();
  drawWipeDrops(delta);

  if (now - state.lastMoveAt > 120) {
    stopFriction();
  }
  if (!state.isTracking) {
    gestureCtx.clearRect(0, 0, state.width, state.height);
  } else {
    gestureCtx.globalCompositeOperation = "destination-out";
    gestureCtx.fillStyle = "rgba(0,0,0,0.05)";
    gestureCtx.fillRect(0, 0, state.width, state.height);
    gestureCtx.globalCompositeOperation = "source-over";
  }

  requestAnimationFrame(animate);
}

startButton.addEventListener("click", () => {
  startCamera().catch((error) => {
    console.error(error);
    startButton.disabled = false;
    startButton.textContent = "다시 시도";
    trackingStatus.textContent = "권한 필요";
  });
});

window.addEventListener("resize", resize);
resize();
requestAnimationFrame(animate);
