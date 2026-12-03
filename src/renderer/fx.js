// Particle effects on a full-window canvas: confetti, hearts, music notes, stars.
window.FX = (() => {
  const cv = document.getElementById('fx');
  const g = cv.getContext('2d');
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const COLORS = ['#ff9a3d', '#5aa9ff', '#ff7cc4', '#5fe07a', '#ffd84d', '#a77bff'];
  let parts = [];
  let dirty = false;
  let dpr = 1;

  function resize() {
    dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(innerWidth * dpr);
    cv.height = Math.round(innerHeight * dpr);
  }
  resize();
  addEventListener('resize', resize);

  const text = (x, y, ch, o) => parts.push({ k: 't', ch, x, y, age: 0, rot: 0, vr: 0, grav: 0, sway: 0, ...o });

  return {
    confetti(x, y, n = 70, power = 1) {
      for (let i = 0; i < n; i++) {
        parts.push({
          k: 'c', x, y, vx: rand(-450, 450) * power, vy: rand(-1000, -350) * power, grav: 1500,
          life: rand(1.6, 2.8), age: 0, rot: rand(0, 6), vr: rand(-12, 12), w: rand(5, 10), h: rand(3, 6), col: pick(COLORS),
        });
      }
    },
    hearts(x, y, n = 3) {
      for (let i = 0; i < n; i++) text(x + rand(-20, 20), y, '♥', { vx: rand(-25, 25), vy: rand(-90, -60), life: rand(1.3, 1.9), size: rand(14, 22), col: pick(['#ff6fae', '#ff8fc8', '#ff4f8b']), sway: rand(1, 2) });
    },
    note(x, y) {
      text(x, y, pick(['♪', '♫', '♬']), { vx: rand(-30, 30), vy: rand(-110, -70), life: rand(1.4, 2), size: rand(16, 24), col: pick(COLORS), sway: rand(1.5, 3), vr: rand(-1, 1) });
    },
    stars(x, y, n = 6) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
        const s = rand(120, 220);
        text(x, y, '✦', { vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, grav: 200, life: rand(0.6, 0.9), size: rand(10, 16), col: pick(['#ffd84d', '#fff3a8', '#ffffff']), vr: rand(-6, 6) });
      }
    },
    step(dt) {
      if (!parts.length) {
        if (dirty) { g.clearRect(0, 0, cv.width, cv.height); dirty = false; }
        return;
      }
      dirty = true;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, innerWidth, innerHeight);
      parts = parts.filter((p) => (p.age += dt) < p.life);
      for (const p of parts) {
        p.vy += (p.grav || 0) * dt;
        if (p.k === 'c') { p.vx *= Math.pow(0.4, dt); }
        p.x += (p.vx + (p.sway ? Math.sin(p.age * p.sway * 3) * 30 : 0)) * dt;
        p.y += p.vy * dt;
        p.rot += (p.vr || 0) * dt;
        const fade = Math.min(1, (p.life - p.age) / (p.life * 0.35));
        g.globalAlpha = Math.max(0, fade);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        if (p.k === 'c') {
          g.fillStyle = p.col;
          g.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.age * 9)), p.w, p.h);
        } else {
          g.font = `700 ${p.size}px "Segoe UI Symbol", "Apple Symbols", sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = p.col;
          g.shadowColor = 'rgba(0,0,0,.25)';
          g.shadowBlur = 3;
          g.fillText(p.ch, 0, 0);
        }
        g.restore();
      }
      g.globalAlpha = 1;
    },
  };
})();
