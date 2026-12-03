// Boinky landing page: 3D robot (three.js), intro, scroll choreography, typing demo, downloads.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ▼▼ change this to your GitHub "user/repo" ▼▼
const REPO = 'abhishektyagi2912/Boinky';
// ▲▲

const FILES = {
  win: 'Boinky-Setup.exe',
  'mac-arm': 'Boinky-mac-arm64.dmg',
  'mac-intel': 'Boinky-mac-x64.dmg',
};
const dlUrl = (f) => `https://github.com/${REPO}/releases/latest/download/${f}`;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const isMobile = () => innerWidth < 900;

// ================================================================== downloads
function setupDownloads() {
  const ua = navigator.userAgent;
  const os = /Mac|iPhone|iPad/.test(navigator.platform || ua) ? 'mac' : /Win/.test(navigator.platform || ua) ? 'win' : 'other';
  document.getElementById('dlWin').href = dlUrl(FILES.win);
  document.getElementById('dlMacArm').href = dlUrl(FILES['mac-arm']);
  document.getElementById('dlMacIntel').href = dlUrl(FILES['mac-intel']);
  document.getElementById('ghLink').href = `https://github.com/${REPO}`;
  const hero = document.getElementById('heroDownload');
  if (os === 'win') {
    hero.href = dlUrl(FILES.win);
    document.getElementById('heroLabel').textContent = 'Download for Windows';
    document.getElementById('heroIcon').textContent = '⊞';
    document.getElementById('dlWin').classList.add('rec');
  } else if (os === 'mac') {
    hero.href = dlUrl(FILES['mac-arm']);
    document.getElementById('heroLabel').textContent = 'Download for Mac';
    document.getElementById('heroIcon').textContent = '';
    document.getElementById('dlMacArm').classList.add('rec');
  }
  fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
    .then((r) => (r.ok ? r.json() : null))
    .then((rel) => {
      if (!rel) return;
      const when = new Date(rel.published_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
      document.getElementById('relInfo').textContent = `Latest: ${rel.tag_name} · released ${when}`;
    })
    .catch(() => {});
}

// ================================================================== reveal on scroll
function setupReveal() {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 });
  document.querySelectorAll('.reveal').forEach((el) => { if (!el.closest('.hero')) io.observe(el); });
}

// ================================================================== confetti
const Confetti = (() => {
  const cv = document.getElementById('confetti');
  const g = cv.getContext('2d');
  let parts = [];
  const resize = () => { const d = Math.min(devicePixelRatio, 2); cv.width = innerWidth * d; cv.height = innerHeight * d; g.setTransform(d, 0, 0, d, 0, 0); };
  resize();
  addEventListener('resize', resize);
  const COLORS = ['#ff9a3d', '#5aa9ff', '#ff7cc4', '#5fe07a', '#ffd84d', '#a77bff'];
  return {
    burst(x, y, n = 80) {
      for (let i = 0; i < n; i++) parts.push({ x, y, vx: rand(-420, 420), vy: rand(-900, -300), r: rand(0, 6), vr: rand(-12, 12), w: rand(6, 11), h: rand(3, 6), c: pick(COLORS), age: 0, life: rand(1.6, 2.6) });
    },
    step(dt) {
      if (!parts.length) return;
      g.clearRect(0, 0, innerWidth, innerHeight);
      parts = parts.filter((p) => (p.age += dt) < p.life);
      for (const p of parts) {
        p.vy += 1500 * dt; p.vx *= Math.pow(0.4, dt);
        p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        g.globalAlpha = Math.min(1, (p.life - p.age) * 2);
        g.save(); g.translate(p.x, p.y); g.rotate(p.r);
        g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.age * 9)), p.w, p.h);
        g.restore();
      }
      g.globalAlpha = 1;
      if (!parts.length) g.clearRect(0, 0, innerWidth, innerHeight);
    },
  };
})();

// ================================================================== tiny sounds (only after you interact)
const Sfx = (() => {
  let ctx = null;
  const ac = () => { if (!ctx) ctx = new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  function tone(type, f0, f1, dur, vol, delay = 0, vib = 0) {
    const c = ac(), t = c.currentTime + delay;
    const o = c.createOscillator(), gn = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 14; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
    o.connect(gn); gn.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  return {
    boing: () => tone('sine', 260, 85, 0.45, 0.25, 0, 30),
    whoop: () => tone('sine', 280, 1100, 0.35, 0.15, 0, 20),
    chime: () => { tone('triangle', 1046, 0, 0.2, 0.12); tone('triangle', 1568, 0, 0.35, 0.12, 0.1); },
    bip: () => { tone('square', 880, 1400, 0.08, 0.05); tone('square', 1400, 1800, 0.07, 0.04, 0.08); },
  };
})();

// ================================================================== 3D robot
function start3D() {
  const canvas = document.getElementById('scene');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    document.body.classList.add('no-webgl');
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.2, 10);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 5, 5); scene.add(key);
  const rim = new THREE.PointLight(0xff8a2a, 28, 12); rim.position.set(-3, 1.5, -2.5); scene.add(rim);
  const rim2 = new THREE.PointLight(0x86d6ff, 14, 12); rim2.position.set(3.5, -1, -2); scene.add(rim2);

  // ---- materials
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf5f6f9, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.2 });
  const grey = new THREE.MeshPhysicalMaterial({ color: 0xc9ccd4, roughness: 0.35, metalness: 0.2, clearcoat: 0.6 });
  const black = new THREE.MeshPhysicalMaterial({ color: 0x07080b, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
  const orange = new THREE.MeshPhysicalMaterial({ color: 0xff7a1a, roughness: 0.25, clearcoat: 1, emissive: 0xff5a00, emissiveIntensity: 0.25 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xeaf7ff });

  // ---- glow sprite texture
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(134,214,255,.9)'); gr.addColorStop(0.35, 'rgba(134,214,255,.35)'); gr.addColorStop(1, 'rgba(134,214,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();

  // ---- build Boinky
  const root = new THREE.Group();   // position in the page
  const bot = new THREE.Group();    // jumps / spins
  const body = new THREE.Group();   // squash & stretch
  root.add(bot); bot.add(body); scene.add(root);

  const head = new THREE.Mesh(new RoundedBoxGeometry(1.75, 1.42, 1.35, 8, 0.55), white);
  body.add(head);

  // front surface of the rounded head (half size 0.875 x 0.71 x 0.675, corner radius 0.55):
  // the visor and eyes are wrapped onto it so the head never pokes through them.
  const headZ = (x, y) => {
    const r = 0.55, dx = Math.max(Math.abs(x) - 0.325, 0), dy = Math.max(Math.abs(y) - 0.16, 0);
    return 0.125 + Math.sqrt(Math.max(r * r - dx * dx - dy * dy, 0));
  };
  const VW = 1.24, VH = 0.64, VY = -0.02; // visor size / height on the face
  const visorGeo = new THREE.PlaneGeometry(VW, VH, 64, 32);
  { const pos = visorGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, headZ(pos.getX(i), pos.getY(i) + VY) + 0.012);
    visorGeo.computeVertexNormals(); }
  const visorMask = (() => { // stadium-shaped cut-out
    const c = document.createElement('canvas'); c.width = 512; c.height = 264;
    const g = c.getContext('2d'); g.fillStyle = '#fff';
    g.beginPath(); g.roundRect(4, 4, 504, 256, 128); g.fill();
    return new THREE.CanvasTexture(c);
  })();
  const visorMat = black.clone(); visorMat.alphaMap = visorMask; visorMat.alphaTest = 0.5; visorMat.side = THREE.DoubleSide;
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.y = VY;
  body.add(visor);

  const face = new THREE.Group(); face.position.set(0, VY, 0); body.add(face);
  const mkEye = (x) => {
    const e = new THREE.Group(); e.position.set(x, 0, headZ(x, VY) + 0.03); e.scale.z = 0.35;
    const pill = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.16, 8, 20), eyeMat);
    const spin = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 8, 40, Math.PI * 1.45), eyeMat);
    const happy = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.027, 8, 32, Math.PI), eyeMat);
    happy.position.y = -0.04;
    spin.visible = happy.visible = false;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(0.55, 0.55, 1); glow.position.z = -0.01;
    e.add(glow, pill, spin, happy);
    face.add(e);
    return { e, pill, spin, happy, glow };
  };
  const eyes = [mkEye(-0.225), mkEye(0.225)];

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 40), grey);
    ear.rotation.z = Math.PI / 2; ear.position.set(s * 0.9, -0.04, 0);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 32), white);
    cap.rotation.z = Math.PI / 2; cap.position.set(s * 0.99, -0.04, 0);
    body.add(ear, cap);
  }
  const antenna = new THREE.Group(); antenna.position.y = 0.66; body.add(antenna);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 16), grey); stick.position.y = 0.2; antenna.add(stick);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 40, 40), orange); ball.position.y = 0.48; antenna.add(ball);
  const ballLight = new THREE.PointLight(0xff8a2a, 0, 3); ballLight.position.y = 0.48; antenna.add(ballLight);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -1.18;
  root.add(shadow);

  // ---- state
  const S = {
    mode: 'idle', modeUntil: 0, // idle | think | happy
    pos: new THREE.Vector3(6, 0, 0), target: new THREE.Vector3(), scale: 1, targetScale: 1,
    jumpY: 0, jumpV: 0, spin: 0, spinV: 0,
    sq: 0, sqV: 0, ant: 0, antV: 0,
    look: new THREE.Vector2(), lookT: new THREE.Vector2(),
    blinkAt: 2, spinRot: 0, introT: -1, keyRate: 0, ballGlow: 0,
  };
  const mouse = { x: 0, y: 0, moved: false };
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.moved = true; });

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  // world size of the viewport at z=0
  const viewHalf = () => {
    const h = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    return { w: h * camera.aspect, h };
  };

  // choose where Boinky stands based on which section is on screen
  const sections = [...document.querySelectorAll('[data-bot]')];
  function updateTarget() {
    let best = null, bestScore = -1;
    for (const s of sections) {
      const r = s.getBoundingClientRect();
      const vis = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      const score = vis / Math.min(innerHeight, r.height || 1);
      if (score > bestScore) { bestScore = score; best = s; }
    }
    const [x, y, sc] = best.dataset.bot.split(',').map(Number);
    const v = viewHalf();
    if (isMobile()) {
      S.target.set(0, v.h * 0.42, 0);
      S.targetScale = 0.62;
    } else {
      S.target.set(x * v.w, y * v.h, 0);
      S.targetScale = sc;
    }
  }

  // ---- interactions
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function hit(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(head, false).length > 0 || ray.intersectObject(visor, false).length > 0;
  }
  let taps = [];
  addEventListener('pointerdown', (e) => {
    if (!hit(e.clientX, e.clientY)) return;
    const t = performance.now() / 1000;
    if (taps.length && t - taps[taps.length - 1] > 0.45) taps = [];
    taps.push(t);
    if (taps.length >= 3) {
      taps = [];
      api.say('📝 notes & reminders open on your desktop!', 2.4);
      Sfx.chime();
      api.happy(1.6);
    } else if (taps.length === 2) {
      S.jumpV = 7; S.spinV = Math.PI * 2 / 0.75; Sfx.whoop();
    } else {
      S.jumpV = 4.5; S.sqV += 6; S.antV += 8; Sfx.boing();
      api.say(pick(['hehe!', 'boop!', 'hi! 👋', 'that tickles!', 'beep boop 🤖']), 1.4);
      api.happy(0.9);
    }
  });
  addEventListener('pointermove', (e) => { document.body.style.cursor = hit(e.clientX, e.clientY) ? 'pointer' : ''; });

  // ---- bubble that follows the antenna
  const bubble = document.getElementById('botBubble');
  let bubbleUntil = 0;
  const tmp = new THREE.Vector3();

  const api = {
    say(text, dur = 2) { bubble.textContent = text; bubble.classList.add('show'); bubbleUntil = performance.now() / 1000 + dur; },
    think(rate) { S.mode = 'think'; S.keyRate = rate; S.antV += rand(-3, 3); S.sqV -= 1.5; },
    happy(dur = 1.8) { S.mode = 'happy'; S.modeUntil = performance.now() / 1000 + dur; S.ballGlow = 1; },
    idle() { S.mode = 'idle'; },
    gotIt() {
      api.happy(2);
      S.jumpV = 5.5; S.sqV += 5;
      api.say(pick(['Got it! 💡', 'Aha! ✨', 'Makes sense!', 'On it!']), 2);
      Sfx.chime();
      head.getWorldPosition(tmp); tmp.project(camera);
      Confetti.burst((tmp.x * 0.5 + 0.5) * innerWidth, (-tmp.y * 0.5 + 0.5) * innerHeight - 40, 70);
    },
    intro() { S.introT = 0; },
  };

  // ---- loop
  const clock = new THREE.Clock();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    updateTarget();

    // intro: drop from the sky with a bounce
    let introY = 0, eyeOpen = 1;
    if (S.introT >= 0) {
      S.introT += dt;
      const u = clamp(S.introT / 1.1, 0, 1);
      const bounce = (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
      introY = (1 - bounce(u)) * 7;
      eyeOpen = clamp((S.introT - 1.0) / 0.25, 0, 1);
      if (S.introT > 0.4 && !S.landed) { S.landed = true; S.sqV += 9; }
      if (S.introT > 1.3 && !S.greeted) { S.greeted = true; S.ballGlow = 1; api.say("hi! I'm Boinky 👋", 2.6); }
    }

    S.pos.lerp(S.target, 1 - Math.pow(0.02, dt));
    S.scale = lerp(S.scale, S.targetScale, 1 - Math.pow(0.02, dt));
    root.position.copy(S.pos);
    root.scale.setScalar(S.scale);

    // jump physics
    S.jumpV -= 18 * dt;
    S.jumpY += S.jumpV * dt;
    if (S.jumpY < 0) { if (S.jumpV < -3) S.sqV += -S.jumpV * 1.4; S.jumpY = 0; S.jumpV = 0; }
    S.spin += S.spinV * dt;
    if (S.spin >= Math.PI * 2) { S.spin = 0; S.spinV = 0; }

    const hover = Math.sin(t * 2.2) * 0.08 + 0.05;
    bot.position.y = hover + S.jumpY + introY;
    bot.rotation.x = -S.spin;

    // squash & stretch
    let sqT = S.mode === 'think' ? 0.06 : 0;
    S.sqV += ((sqT - S.sq) * 260 - S.sqV * 12) * dt;
    S.sq += S.sqV * dt;
    body.scale.set(1 + S.sq * 0.5, 1 - S.sq, 1 + S.sq * 0.5);

    // look at the mouse
    if (mouse.moved) {
      tmp.copy(root.position); tmp.project(camera);
      const sx = (tmp.x * 0.5 + 0.5) * innerWidth, sy = (-tmp.y * 0.5 + 0.5) * innerHeight;
      S.lookT.set(clamp((mouse.x - sx) / 500, -1, 1), clamp((mouse.y - sy) / 400, -1, 1));
    } else {
      S.lookT.set(Math.sin(t * 0.5) * 0.4, Math.sin(t * 0.37) * 0.2);
    }
    if (S.mode === 'think') S.lookT.set(0.25, 0.1);
    S.look.lerp(S.lookT, 1 - Math.pow(0.004, dt));
    body.rotation.y = S.look.x * 0.55;
    body.rotation.x = -0.06 + S.look.y * 0.1; // keep the head up so it looks friendly, not glaring
    body.rotation.z = (S.mode === 'think' ? 0.12 : 0) + Math.sin(t * 1.3) * 0.03;
    face.position.x = S.look.x * 0.06;
    face.position.y = VY - S.look.y * 0.015;

    // antenna spring
    let antT = Math.sin(t * 1.7) * 0.06 - (S.pos.x - S.target.x) * 0.15;
    if (S.mode === 'think') antT += Math.sin(t * 16) * 0.08;
    S.antV += ((antT - S.ant) * 90 - S.antV * 4) * dt;
    S.ant += S.antV * dt;
    antenna.rotation.z = S.ant;

    // eyes
    const now = t;
    if (S.mode === 'happy' && now > S.modeUntil) S.mode = 'idle';
    let blink = 1;
    if (now > S.blinkAt) { S.blinkAt = now + (Math.random() < 0.2 ? 0.3 : rand(2, 5)); S.blinkStart = now; }
    const bu = (now - (S.blinkStart || -9)) / 0.15;
    if (bu >= 0 && bu <= 1) blink = 1 - Math.sin(Math.PI * bu) * 0.92;
    S.spinRot += dt * (6 + S.keyRate * 0.5);
    for (const [i, e] of eyes.entries()) {
      e.pill.visible = S.mode === 'idle';
      e.spin.visible = S.mode === 'think';
      e.happy.visible = S.mode === 'happy';
      e.pill.scale.set(1, blink * eyeOpen, 1);
      e.spin.rotation.z = -S.spinRot - i * 0.8;
      e.glow.material.opacity = (S.mode === 'think' ? 1 : 0.8) * eyeOpen;
    }

    // antenna glow
    S.ballGlow = Math.max(S.mode === 'think' ? 0.5 + 0.4 * Math.sin(t * 6) : 0, S.ballGlow - dt * 0.8);
    orange.emissiveIntensity = 0.25 + S.ballGlow * 1.6;
    ballLight.intensity = S.ballGlow * 6;

    // shadow under the robot
    const lift = bot.position.y;
    shadow.material.opacity = clamp(0.85 - lift * 0.18, 0.1, 0.85);
    shadow.scale.setScalar(clamp(1 - lift * 0.08, 0.5, 1.05));

    // bubble follows the antenna ball
    ball.getWorldPosition(tmp); tmp.project(camera);
    bubble.style.left = (tmp.x * 0.5 + 0.5) * innerWidth + 'px';
    bubble.style.top = (-tmp.y * 0.5 + 0.5) * innerHeight - 22 + 'px';
    if (performance.now() / 1000 > bubbleUntil) bubble.classList.remove('show');

    Confetti.step(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return api;
}

// ================================================================== typing demo
function setupDemo(bot) {
  const ta = document.getElementById('demo');
  const keys = [];
  let total = 0, lastKey = 0, thinking = false;
  ta.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.key.length > 1 && !['Backspace', 'Enter'].includes(e.key)) return;
    const t = performance.now() / 1000;
    keys.push(t); total++; lastKey = t;
    while (keys.length && t - keys[0] > 10) keys.shift();
    const wpm = Math.round((keys.length / 5) * 6);
    document.getElementById('wpm').textContent = wpm;
    document.getElementById('keys').textContent = total;
    document.getElementById('demoState').textContent = 'Boinky is thinking…';
    thinking = true;
    bot && bot.think(wpm);
  });
  setInterval(() => {
    if (thinking && performance.now() / 1000 - lastKey > 1.2) {
      thinking = false;
      document.getElementById('demoState').textContent = '✓ got it!';
      if (bot) { if (total >= 4) bot.gotIt(); else bot.idle(); }
    }
  }, 150);
}

// ================================================================== boot
setupDownloads();
setupReveal();
const bot = start3D();
setupDemo(bot);

const ready = () => {
  document.body.classList.add('ready');
  setTimeout(() => {
    document.querySelectorAll('.hero .reveal').forEach((el) => el.classList.add('in'));
    bot && bot.intro();
  }, 350);
};
if (document.readyState === 'complete') setTimeout(ready, 700); else addEventListener('load', () => setTimeout(ready, 700));
