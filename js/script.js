
/* ==========================================================
   BABY PARTICLE REVEAL
   Full-colour particle portrait animation
   Image: images/babyimage.jpg
   HTML + CSS + Vanilla JavaScript
   ========================================================== */

(() => {
  'use strict';

  if (window.__babyParticleInitialized) {
  return;
}

window.__babyParticleInitialized = true;

  /* ======================== CONFIGURATION ======================== */

  const CONFIG = {
    imageSrc: 'images/babyimage.jpg',

    // Better image quality
    particlesDesktop: 60000,
    particlesMobile: 30000,
    minCell: 1.2,

    // Background effects
    ambientCount: 45,

    // Faster animation
    intro: 0.8,
    maxDelay: 1.5,
    formDuration: 3.0,

    // Image clarity
    localContrast: 1.45,
    equalise: 0.55,
    cutoff: 0.015
  };

  /* ======================== ELEMENTS ======================== */

  const $ = selector => document.querySelector(selector);

  const canvas = $('#stage');
  const ctx = canvas?.getContext('2d', { alpha: false });

  const bloom = $('#bloom');
  const bctx = bloom?.getContext('2d');

  const statusEl = $('#status');
  const glowEl = $('#glow');
  const replayBtn = $('#replay');
  const soundBtn = $('#sound');

  if (!canvas || !ctx || !bloom || !bctx ||
    !statusEl || !glowEl ||
    !replayBtn || !soundBtn) {
    console.error('Required HTML elements are missing. Check index.html.');
    return;
  }

  const reduceMotion =
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const TS = reduceMotion ? 0.6 : 1;

  const clamp = (v, min = 0, max = 1) =>
    Math.max(min, Math.min(max, v));

  const smooth = x => x * x * (3 - 2 * x);

  const rand = (a, b) =>
    b === undefined ? Math.random() * a :
      a + Math.random() * (b - a);

  const isMobile = () =>
    Math.min(innerWidth, innerHeight) < 700 ||
    /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

  /* ======================== VARIABLES ======================== */

  let W = 0;
  let H = 0;
  let dpr = 1;

  let img = null;
  let quality = 1;
  let adaptTries = 0;

  let phase = 'loading';

  let t0 = 0;
  let last = 0;
  let frame = 0;
  let sumDt = 0;
  let bloomTick = 0;

  let imgRect = { x: 0, y: 0, w: 0, h: 0 };

  // Particle position arrays
  let N = 0;

  let X, Y;
  let TX, TY;
  let VX, VY;

  let SZ, BR;
  let DL, AP, PH;

  // Original image RGB colour arrays
  let CR, CG, CB;

  const pointer = {
    x: -999,
    y: -999,
    active: false,
    lastSpark: 0
  };

  const sparkles = [];
  let ambient = [];

  /* ======================== GLOW SPRITES ======================== */

  function makeSprite(rgb) {
    const c = document.createElement('canvas');

    c.width = 64;
    c.height = 64;

    const g = c.getContext('2d');

    const gradient = g.createRadialGradient(
      32, 32, 0,
      32, 32, 32
    );

    gradient.addColorStop(0, `rgba(${rgb},1)`);
    gradient.addColorStop(0.25, `rgba(${rgb},0.45)`);
    gradient.addColorStop(1, `rgba(${rgb},0)`);

    g.fillStyle = gradient;
    g.fillRect(0, 0, 64, 64);

    return c;
  }

  const spriteGold = makeSprite('255,198,110');
  const spriteWhite = makeSprite('255,246,232');

  /* ======================== CANVAS SETUP ======================== */

  function setupCanvas() {
    dpr = Math.min(
      window.devicePixelRatio || 1,
      isMobile() ? 1.5 : 2
    );

    W = innerWidth;
    H = innerHeight;

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);

    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    bloom.width = Math.max(1, Math.round(W / 6));
    bloom.height = Math.max(1, Math.round(H / 6));
  }

  /* ======================== BACKGROUND PARTICLES ======================== */

  function initAmbient() {
    const count = Math.round(
      CONFIG.ambientCount * (W < 700 ? 0.6 : 1)
    );

    ambient = Array.from({ length: count }, () => ({
      x: rand(W),
      y: rand(H),
      vx: rand(-5, 5),
      vy: -rand(4, 16),
      r: rand(4, 14),
      ph: rand(Math.PI * 2),
      a: rand(0.2, 0.7),
      gold: Math.random() < 0.65
    }));
  }

  /* ======================== IMAGE PROCESSING ======================== */

  function blurPass(src, dst, w, h, r, horizontal) {
    const lines = horizontal ? h : w;
    const len = horizontal ? w : h;

    const step = horizontal ? 1 : w;
    const lineStep = horizontal ? w : 1;

    for (let l = 0; l < lines; l++) {
      const base = l * lineStep;

      let sum = 0;
      let count = 0;

      for (let i = -r; i < len; i++) {
        const add = i + r;
        const remove = i - r - 1;

        if (add < len) {
          sum += src[base + add * step];
          count++;
        }

        if (remove >= 0) {
          sum -= src[base + remove * step];
          count--;
        }

        if (i >= 0) {
          dst[base + i * step] = sum / count;
        }
      }
    }
  }

  function sampleImage(cols, rows) {
    let current = img;

    let cw = img.naturalWidth;
    let ch = img.naturalHeight;

    while (
      cw / 2 >= cols * 1.5 &&
      ch / 2 >= rows * 1.5
    ) {
      cw = Math.floor(cw / 2);
      ch = Math.floor(ch / 2);

      const temp = document.createElement('canvas');

      temp.width = cw;
      temp.height = ch;

      const g = temp.getContext('2d');

      g.imageSmoothingQuality = 'high';
      g.drawImage(current, 0, 0, cw, ch);

      current = temp;
    }

    const off = document.createElement('canvas');

    off.width = cols;
    off.height = rows;

    const g = off.getContext('2d', {
      willReadFrequently: true
    });

    g.imageSmoothingQuality = 'high';

    g.drawImage(current, 0, 0, cols, rows);

    return g.getImageData(
      0, 0, cols, rows
    ).data;
  }

  /* ======================== BUILD COLOUR PARTICLES ======================== */

  function build() {
    const mobile = isMobile();

    const cores = navigator.hardwareConcurrency || 4;

    const budget =
      (mobile
        ? CONFIG.particlesMobile
        : CONFIG.particlesDesktop) *
      quality *
      (cores <= 4 ? 0.8 : 1);

    // Portrait positioning
    // Large full-screen baby portrait
    const topR = H * 0.025;
    const botR = H * 0.025;

    const availableWidth = W * 0.99;
    const availableHeight = H * 0.95;

    const scale = Math.min(
      availableWidth / img.naturalWidth,
      availableHeight / img.naturalHeight
    );

    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;

    const ox = (W - drawW) / 2;
    const oy = topR + (availableHeight - drawH) / 2;

    imgRect = {
      x: ox,
      y: oy,
      w: drawW,
      h: drawH
    };

    // Sampling resolution
    const cell = Math.max(
      CONFIG.minCell,
      Math.sqrt((drawW * drawH) / budget)
    );

    const cols = Math.max(8, Math.floor(drawW / cell));
    const rows = Math.max(8, Math.floor(drawH / cell));

    const cw = drawW / cols;
    const ch = drawH / rows;

    const data = sampleImage(cols, rows);

    const total = cols * rows;

    // Store original RGB colours
    const originalColors = new Uint8Array(total * 3);

    // Luminance is used only for contrast and particle visibility
    const L = new Float32Array(total);

    for (let i = 0; i < total; i++) {
      const red = data[i * 4];
      const green = data[i * 4 + 1];
      const blue = data[i * 4 + 2];

      originalColors[i * 3] = red;
      originalColors[i * 3 + 1] = green;
      originalColors[i * 3 + 2] = blue;

      L[i] = (
        0.2126 * red +
        0.7152 * green +
        0.0722 * blue
      ) / 255;
    }

    // Improve facial contrast
    const radius = Math.max(2, Math.round(cols / 28));

    const temp = new Float32Array(total);
    const blurred = new Float32Array(total);

    blurPass(L, temp, cols, rows, radius, true);
    blurPass(temp, blurred, cols, rows, radius, false);

    const V = new Float32Array(total);

    for (let i = 0; i < total; i++) {
      V[i] = clamp(
        L[i] + CONFIG.localContrast * (L[i] - blurred[i])
      );
    }

    // Histogram equalisation
    const hist = new Float32Array(256);

    for (let i = 0; i < total; i++) {
      hist[(V[i] * 255) | 0]++;
    }

    for (let i = 1; i < 256; i++) {
      hist[i] += hist[i - 1];
    }

    const B = new Float32Array(total);

    for (let i = 0; i < total; i++) {
      const eq = hist[(V[i] * 255) | 0] / total;

      B[i] =
        CONFIG.equalise * eq +
        (1 - CONFIG.equalise) * V[i];
    }

    // Allocate particle arrays
    X = new Float32Array(total);
    Y = new Float32Array(total);

    TX = new Float32Array(total);
    TY = new Float32Array(total);

    VX = new Float32Array(total);
    VY = new Float32Array(total);

    SZ = new Float32Array(total);
    BR = new Float32Array(total);

    DL = new Float32Array(total);
    AP = new Float32Array(total);
    PH = new Float32Array(total);

    CR = new Uint8Array(total);
    CG = new Uint8Array(total);
    CB = new Uint8Array(total);

    const minCell = Math.min(cw, ch);

    let n = 0;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {

        const nx = (x / cols - 0.5) / 0.5;
        const ny = (y / rows - 0.47) / 0.5;

        const distance = Math.hypot(nx, ny);

        // Keep the image edges and facial details
        const mask =
          1 - 0.18 * smooth(
            clamp((distance - 0.82) / 0.45)
          );

        // Brightness enhancement without changing RGB colour
        const rawBrightness = B[y * cols + x] * mask;

        const brightness = Math.pow(
          clamp(rawBrightness),
          0.78
        );

        if (brightness < CONFIG.cutoff) continue;

        // Final target position
        TX[n] = ox + (
          x + 0.5 + rand(-0.35, 0.35)
        ) * cw;

        TY[n] = oy + (
          y + 0.5 + rand(-0.35, 0.35)
        ) * ch;

        SZ[n] = Math.max(
          1.2,
          minCell * (0.65 + 0.45 * brightness)
        );

        BR[n] = clamp(
          0.25 + brightness * 0.75
        );

        // IMPORTANT: preserve the actual photo colours
        const colorIndex = (y * cols + x) * 3;

        CR[n] = originalColors[colorIndex];
        CG[n] = originalColors[colorIndex + 1];
        CB[n] = originalColors[colorIndex + 2];

        // Formation timing
        DL[n] = (
          0.62 * Math.random() +
          0.38 * clamp(distance / 1.2)
        ) * CONFIG.maxDelay * TS;

        AP[n] = rand(CONFIG.intro * 0.9) * TS;
        PH[n] = rand(Math.PI * 2);

        n++;
      }
    }

    N = n;

    scatter();

    console.log('Full-colour particles created:', N);
  }

  /* ======================== SCATTER PARTICLES ======================== */

  function scatter() {
    for (let i = 0; i < N; i++) {
      X[i] = rand(W);
      Y[i] = rand(H);

      VX[i] = rand(-10, 10);
      VY[i] = rand(-10, 10);

      AP[i] = rand(CONFIG.intro * 0.9) * TS;
    }
  }

  /* ======================== ANIMATION TIMELINE ======================== */

  const tFormed = () =>
    (
      CONFIG.maxDelay +
      CONFIG.intro +
      CONFIG.formDuration
    ) * TS + 0.4;

  function start() {
    scatter();

    sparkles.length = 0;

    phase = 'forming';

    t0 = performance.now();

    frame = 0;
    sumDt = 0;

    document.body.classList.remove(
      'intro-on',
      'done'
    );

    glowEl.style.setProperty('--p', 0);

    void document.body.offsetWidth;

    setTimeout(() => {
      document.body.classList.add('intro-on');
    }, 600 * TS);
  }

  function onFormed() {
    phase = 'formed';

    document.body.classList.add('done');

    for (let i = 0; i < 36; i++) {
      spawnSparkles(
        imgRect.x + rand(imgRect.w),
        imgRect.y + rand(imgRect.h),
        1,
        0.7
      );
    }

    chime();
  }

  /* ======================== TITLE ANIMATION ======================== */

  function buildTitle() {
    const text = 'Some smiles are made of magic.';

    titleEl.setAttribute('aria-label', text);
    titleEl.textContent = '';

    text.split(' ').forEach((word, i, arr) => {
      const span = document.createElement('span');

      span.className = 'w';
      span.setAttribute('aria-hidden', 'true');

      span.style.transitionDelay = (i * 0.2) + 's';

      span.textContent = word;

      titleEl.appendChild(span);

      if (i < arr.length - 1) {
        titleEl.appendChild(
          document.createTextNode(' ')
        );
      }
    });
  }

  /* ======================== SPARKLE EFFECTS ======================== */

  function spawnSparkles(x, y, count, power = 1) {
    for (
      let i = 0;
      i < count && sparkles.length < 450;
      i++
    ) {
      const angle = rand(Math.PI * 2);
      const speed = rand(30, 170) * power;

      const life = rand(0.9, 1.8);

      sparkles.push({
        x,
        y,

        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,

        life,
        max: life,

        s: rand(5, 15),
        gold: Math.random() < 0.8
      });
    }
  }

  function burst(x, y) {
    const radius = 130;
    const radiusSquared = radius * radius;

    for (let i = 0; i < N; i++) {
      const dx = X[i] - x;
      const dy = Y[i] - y;

      const distanceSquared = dx * dx + dy * dy;

      if (
        distanceSquared < radiusSquared &&
        distanceSquared > 1
      ) {
        const distance = Math.sqrt(distanceSquared);

        const force =
          (1 - distance / radius) * 260;

        VX[i] += (dx / distance) * force;
        VY[i] += (dy / distance) * force;
      }
    }
  }

  /* ======================== PARTICLE PHYSICS ======================== */

  function update(dt, t) {
    const intro = CONFIG.intro * TS;
    const form = CONFIG.formDuration * TS;

    const radius = 90;
    const radiusSquared = radius * radius;

    const px = pointer.x;
    const py = pointer.y;
    const pointerActive = pointer.active;

    for (let i = 0; i < N; i++) {

      const elapsed = t - (DL[i] + intro);

      if (elapsed < 0) {

        // Random floating phase
        VX[i] += rand(-1, 1) * 30 * dt;
        VY[i] += rand(-1, 1) * 30 * dt;

        VX[i] *= 0.995;
        VY[i] *= 0.995;

        X[i] += VX[i] * dt;
        Y[i] += VY[i] * dt;

        if (X[i] < 0) X[i] += W;
        else if (X[i] > W) X[i] -= W;

        if (Y[i] < 0) Y[i] += H;
        else if (Y[i] > H) Y[i] -= H;

        continue;
      }

      // Move particles towards their original image positions
      const m = smooth(
        clamp(elapsed / form)
      );

      const k = 0.6 + 14 * m * m;

      const c = 2 * Math.sqrt(k) * 0.82;

      const swirl =
        k * 0.35 * (1 - m) *
        (reduceMotion ? 0 : 1);

      const dx = TX[i] - X[i];
      const dy = TY[i] - Y[i];

      VX[i] += (
        dx * k -
        VX[i] * c -
        dy * swirl
      ) * dt;

      VY[i] += (
        dy * k -
        VY[i] * c +
        dx * swirl
      ) * dt;

      // Pointer interaction
      if (pointerActive) {
        const rx = X[i] - px;
        const ry = Y[i] - py;

        const d2 = rx * rx + ry * ry;

        if (d2 < radiusSquared && d2 > 1) {
          const distance = Math.sqrt(d2);

          const force =
            Math.pow(1 - distance / radius, 2) * 900;

          VX[i] += (rx / distance) * force * dt;
          VY[i] += (ry / distance) * force * dt;
        }
      }

      X[i] += VX[i] * dt;
      Y[i] += VY[i] * dt;
    }

    if (
      phase === 'forming' &&
      t > tFormed()
    ) {
      onFormed();
    }
  }

  /* ======================== DRAW ANIMATION ======================== */

  function draw(t, dt) {

    const intro = CONFIG.intro * TS;
    const form = CONFIG.formDuration * TS;

    const settleStart =
      CONFIG.maxDelay * TS +
      intro +
      form * 0.6;

    const sway =
      0.75 * smooth(
        clamp((t - settleStart) / (form * 0.8))
      );

    // Clear canvas
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    // =====================================
    // FULL ORIGINAL RGB PARTICLE PORTRAIT
    // =====================================

    for (let i = 0; i < N; i++) {

      const appearance = clamp(
        (t - AP[i]) / 1.0
      );

      if (appearance <= 0) continue;

      const twinkle =
        0.94 +
        0.06 * Math.sin(t * 2.4 + PH[i] * 5);

      ctx.globalAlpha =
        appearance *
        (0.95 + 0.05 * BR[i]) *
        twinkle;
      const size = SZ[i];

      const sx =
        Math.sin(t * 0.8 + PH[i]) * sway;

      const sy =
        Math.cos(t * 0.65 + PH[i] * 1.7) * sway;

      // Actual colour from the uploaded photograph
      ctx.fillStyle =
        `rgb(${CR[i]}, ${CG[i]}, ${CB[i]})`;

      ctx.fillRect(
        X[i] + sx - size * 0.5,
        Y[i] + sy - size * 0.5,
        size,
        size
      );
    }

    ctx.globalAlpha = 1;

    // =====================================
    // FLOATING BACKGROUND PARTICLES
    // =====================================

    ctx.globalCompositeOperation = 'lighter';

    const ambientIn = smooth(
      clamp((t - 0.5) / 2.5)
    );

    for (const a of ambient) {

      a.x += (
        a.vx + Math.sin(t * 0.4 + a.ph) * 4
      ) * dt;

      a.y += a.vy * dt;

      if (a.y < -20) {
        a.y = H + 20;
        a.x = rand(W);
      }

      if (a.x < -20) a.x = W + 20;
      else if (a.x > W + 20) a.x = -20;

      ctx.globalAlpha =
        a.a *
        ambientIn *
        (
          0.55 +
          0.45 * Math.sin(t * 1.3 + a.ph * 3)
        );

      const sprite = a.gold
        ? spriteGold
        : spriteWhite;

      ctx.drawImage(
        sprite,
        a.x - a.r,
        a.y - a.r,
        a.r * 2,
        a.r * 2
      );
    }

    // =====================================
    // GOLDEN SPARKLES
    // =====================================

    for (let i = sparkles.length - 1; i >= 0; i--) {

      const p = sparkles[i];

      p.life -= dt;

      if (p.life <= 0) {
        sparkles.splice(i, 1);
        continue;
      }

      p.vx *= 0.965;
      p.vy = p.vy * 0.965 + 34 * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const k = p.life / p.max;

      const r = p.s * (0.4 + 0.6 * k);

      ctx.globalAlpha = k;

      ctx.drawImage(
        p.gold ? spriteGold : spriteWhite,
        p.x - r,
        p.y - r,
        r * 2,
        r * 2
      );

      // Four-point sparkle
      ctx.fillStyle = '#fff4d6';

      ctx.fillRect(
        p.x - r * 0.9,
        p.y - 0.4,
        r * 1.8,
        0.8
      );

      ctx.fillRect(
        p.x - 0.4,
        p.y - r * 0.9,
        0.8,
        r * 1.8
      );
    }

    ctx.globalAlpha = 1;

    ctx.globalCompositeOperation = 'source-over';

    // Update bloom layer
    if ((bloomTick++ & 1) === 0) {
      bctx.clearRect(0, 0, bloom.width, bloom.height);

      bctx.drawImage(
        canvas,
        0, 0,
        bloom.width,
        bloom.height
      );
    }

    // Background glow
    const progress = smooth(
      clamp(
        (t - intro) /
        ((CONFIG.maxDelay + CONFIG.formDuration) * TS)
      )
    );

    glowEl.style.setProperty(
      '--p',
      progress.toFixed(3)
    );
  }

  /* ======================== MAIN ANIMATION LOOP ======================== */

  function loop(now) {

    requestAnimationFrame(loop);

    if (!N || phase === 'loading') {
      last = now;
      return;
    }

    const raw = (now - last) / 1000;

    last = now;

    const dt = Math.min(raw, 0.04);

    const t = (now - t0) / 1000;

    frame++;

    if (frame > 10) {
      sumDt += raw;
    }
    
    update(dt, t);
    draw(t, dt);
  }

  /* ======================== SOUND EFFECT ======================== */

  const audio = {
    ctx: null,
    master: null,
    on: false
  };

  const NOTES = [
    659.25,
    783.99,
    880,
    987.77,
    1174.66
  ];

  function initAudio() {

    const AC =
      window.AudioContext ||
      window.webkitAudioContext;

    if (!AC) return false;

    const audioContext = new AC();

    const master = audioContext.createGain();

    master.gain.value = 0;

    const filter = audioContext.createBiquadFilter();

    filter.type = 'lowpass';
    filter.frequency.value = 900;

    filter.connect(master);
    master.connect(audioContext.destination);

    [110, 164.81, 220, 277.18, 329.63].forEach(
      (frequency, i) => {

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        oscillator.detune.value = (i - 2) * 4;

        gain.gain.value = 0.11;

        oscillator.connect(gain);
        gain.connect(filter);

        oscillator.start();
      }
    );

    const lfo = audioContext.createOscillator();
    const lfoGain = audioContext.createGain();

    lfo.frequency.value = 0.08;
    lfoGain.gain.value = 120;

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    lfo.start();

    audio.ctx = audioContext;
    audio.master = master;

    return true;
  }

  function chime() {

    if (!audio.on || !audio.ctx) return;

    const c = audio.ctx;
    const now = c.currentTime;

    const oscillator = c.createOscillator();
    const gain = c.createGain();

    oscillator.type = 'sine';

    oscillator.frequency.value =
      NOTES[(Math.random() * NOTES.length) | 0];

    gain.gain.setValueAtTime(0, now);

    gain.gain.linearRampToValueAtTime(
      0.08,
      now + 0.02
    );

    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + 1.8
    );

    oscillator.connect(gain);
    gain.connect(c.destination);

    oscillator.start(now);
    oscillator.stop(now + 1.9);
  }

  function toggleSound() {

    if (!audio.ctx && !initAudio()) return;

    audio.on = !audio.on;

    soundBtn.setAttribute(
      'aria-pressed',
      String(audio.on)
    );

    audio.ctx.resume();

    const now = audio.ctx.currentTime;

    audio.master.gain.cancelScheduledValues(now);

    audio.master.gain.setValueAtTime(
      audio.master.gain.value,
      now
    );

    audio.master.gain.linearRampToValueAtTime(
      audio.on ? 0.35 : 0,
      now + 1.5
    );

    if (audio.on) chime();
  }

  /* ======================== MOUSE / TOUCH EVENTS ======================== */

  window.addEventListener('pointerdown', e => {

    if (e.target.closest('button')) return;

    pointer.x = e.clientX;
    pointer.y = e.clientY;

    pointer.active = true;

    spawnSparkles(
      e.clientX,
      e.clientY,
      26
    );

    burst(e.clientX, e.clientY);

    chime();
  });

  window.addEventListener('pointermove', e => {

    pointer.x = e.clientX;
    pointer.y = e.clientY;

    pointer.active = true;

    const now = performance.now();

    if (
      e.pointerType === 'mouse' &&
      now - pointer.lastSpark > 70
    ) {
      pointer.lastSpark = now;

      spawnSparkles(
        e.clientX,
        e.clientY,
        1,
        0.4
      );
    }
  });

  const release = () => {
    pointer.active = false;
  };

  window.addEventListener('pointerup', e => {
    if (e.pointerType !== 'mouse') release();
  });

  window.addEventListener('pointercancel', release);

  document.addEventListener('pointerleave', release);

  /* ======================== BUTTON EVENTS ======================== */

  replayBtn.addEventListener('click', () => {
    start();
    chime();
  });

  soundBtn.addEventListener('click', toggleSound);

  /* ======================== RESPONSIVE RESIZE ======================== */

  /* ======================== RESPONSIVE RESIZE ======================== */

let resizeTimer;
let lastW = innerWidth;

window.addEventListener('resize', () => {

  clearTimeout(resizeTimer);

  resizeTimer = setTimeout(() => {

    // Ignore normal browser viewport height changes
    if (Math.abs(innerWidth - lastW) < 80) {
      return;
    }

    lastW = innerWidth;

    if (!img || !img.naturalWidth) return;

    const wasFormed = phase === 'formed';

    try {

      setupCanvas();
      initAmbient();
      build();

      if (wasFormed) {

        for (let i = 0; i < N; i++) {
          X[i] = TX[i];
          Y[i] = TY[i];
          VX[i] = 0;
          VY[i] = 0;
          AP[i] = 0;
        }

      } else {
        start();
      }

    } catch (error) {
      showError(error);
    }

  }, 300);

});

  /* ======================== ERROR HANDLING ======================== */

  function showError(error) {

    statusEl.classList.remove('hide');
    statusEl.classList.add('error');

    statusEl.textContent =
      error && error.name === 'SecurityError'
        ? 'Browser blocked access to the image. Please use VS Code Live Server.'
        : 'Could not load images/babyimage.jpg. Please check the image path.';

    console.error('Baby particle animation error:', error);
  }

  /* ======================== INITIALIZATION ======================== */

  function init() {

    setupCanvas();
    initAmbient();

    requestAnimationFrame(loop);

    img = new Image();

    img.decoding = 'async';

    img.onload = async () => {

      try {

        // Decode the image before processing
        if (img.decode) {
          await img.decode().catch(() => { });
        }

        // Generate particles only once
        build();

        // Start animation immediately
        statusEl.classList.add('hide');

        start();

        console.log('Baby image loaded successfully');
        console.log('Total particles:', N);

      } catch (error) {

        showError(error);

      }
    };

    img.onerror = () => {
      showError(new Error('Image could not be loaded.'));
    };

    img.src = CONFIG.imageSrc;
  }

  init();

})();
