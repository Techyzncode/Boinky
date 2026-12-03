// Synthesised sound effects (Web Audio) - no audio files needed.
window.SFX = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const opt = { sound: true, voice: true, volume: 0.55 };
  let ctx = null, master = null, noiseBuf = null, woo = null;

  function ac() {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = opt.volume;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      master.connect(comp);
      comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const on = () => opt.sound && opt.volume > 0.001;

  function env(g, t, peak, a, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  function tone({ type = 'sine', f0, f1, dur = 0.2, vol = 0.2, a = 0.01, delay = 0, vib = 0, vibRate = 6, lp = 0 }) {
    if (!on()) return;
    const c = ac(), t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    env(g, t, vol, a, Math.max(0.02, dur - a));
    let node = o;
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); node = f; }
    node.connect(g);
    g.connect(master);
    if (vib) {
      const l = c.createOscillator(); l.frequency.value = vibRate;
      const lg = c.createGain(); lg.gain.value = vib;
      l.connect(lg); lg.connect(o.frequency);
      l.start(t); l.stop(t + dur + 0.1);
    }
    o.start(t);
    o.stop(t + dur + 0.1);
  }

  function noise({ dur = 0.5, vol = 0.1, lp = 600, a = 0.05, delay = 0, am = 0 }) {
    if (!on()) return;
    const c = ac(), t = c.currentTime + delay;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
    const g = c.createGain(); env(g, t, vol, a, Math.max(0.02, dur - a));
    s.connect(f); f.connect(g);
    if (am) {
      const amg = c.createGain(); amg.gain.value = 0.5;
      const l = c.createOscillator(); l.frequency.value = am;
      const lg = c.createGain(); lg.gain.value = 0.5;
      l.connect(lg); lg.connect(amg.gain);
      g.connect(amg); amg.connect(master);
      l.start(t); l.stop(t + dur + 0.1);
    } else g.connect(master);
    s.start(t);
    s.stop(t + dur + 0.1);
  }

  // continuous "wooooo" voice while flying after a throw; pitch follows vertical speed
  function wooStart() {
    if (!on() || woo) return;
    const c = ac(), t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 430;
    const s = c.createOscillator(); s.type = 'sine'; s.frequency.value = 860;
    const l = c.createOscillator(); l.frequency.value = 6.5;
    const lg = c.createGain(); lg.gain.value = 16;
    l.connect(lg); lg.connect(o.frequency); lg.connect(s.frequency);
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 480; f1.Q.value = 3;   // "oo" vowel formants
    const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 850; f2.Q.value = 5;
    const sg = c.createGain(); sg.gain.value = 0.18;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55, t + 0.08);
    o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g); s.connect(sg); sg.connect(g);
    g.connect(master);
    o.start(t); s.start(t); l.start(t);
    woo = { o, s, l, g };
  }
  function wooUpdate(vy) {
    if (!woo) return;
    const c = ac();
    const f = clamp(440 - vy * 0.16, 190, 950);
    woo.o.frequency.setTargetAtTime(f, c.currentTime, 0.05);
    woo.s.frequency.setTargetAtTime(f * 2, c.currentTime, 0.05);
  }
  function wooStop() {
    if (!woo || !ctx) return;
    const t = ctx.currentTime, w = woo;
    woo = null;
    w.g.gain.cancelScheduledValues(t);
    w.g.gain.setValueAtTime(Math.max(w.g.gain.value, 0.0002), t);
    w.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    for (const n of [w.o, w.s, w.l]) n.stop(t + 0.25);
  }

  return {
    configure(o) {
      Object.assign(opt, o);
      if (master) master.gain.value = opt.volume;
      if (!opt.sound) wooStop();
    },
    // robot babble while a speech bubble appears
    talk(text, mood) {
      if (!opt.voice) return;
      const n = clamp(Math.ceil(Array.from(text).length / 3), 2, 10);
      const base = mood === 'happy' ? 720 : 560;
      for (let i = 0; i < n; i++) {
        const f = base * (0.75 + Math.random() * 0.7);
        tone({ type: 'square', f0: f, f1: f * (0.9 + Math.random() * 0.3), dur: 0.055, vol: 0.04, lp: 1800, delay: i * 0.068 });
      }
    },
    bip() { tone({ type: 'square', f0: 880, f1: 1400, dur: 0.08, vol: 0.08, lp: 3500 }); tone({ type: 'square', f0: 1400, f1: 1800, dur: 0.07, vol: 0.06, lp: 3500, delay: 0.08 }); },
    hup() { tone({ type: 'triangle', f0: 300, f1: 620, dur: 0.12, vol: 0.12 }); },
    whoop() { tone({ type: 'sine', f0: 280, f1: 1100, dur: 0.35, vol: 0.18, vib: 20, vibRate: 10 }); },
    land(v) {
      if (v > 1300) tone({ type: 'sine', f0: 260, f1: 85, dur: 0.42, vol: clamp(v / 9000, 0.08, 0.3), vib: 28, vibRate: 16 }); // boing
      else if (v > 500) tone({ type: 'sine', f0: 170, f1: 110, dur: 0.09, vol: 0.07 });
    },
    chime() { tone({ type: 'triangle', f0: 1046.5, dur: 0.2, vol: 0.13 }); tone({ type: 'triangle', f0: 1568, dur: 0.35, vol: 0.13, delay: 0.1 }); tone({ type: 'sine', f0: 2093, dur: 0.4, vol: 0.04, delay: 0.1 }); },
    zoom() { tone({ type: 'sawtooth', f0: 180, f1: 1500, dur: 0.55, vol: 0.07, lp: 2200 }); },
    wheee() { tone({ type: 'sine', f0: 1300, f1: 320, dur: 0.7, vol: 0.13, vib: 25, vibRate: 8 }); },
    yawn() { tone({ type: 'sawtooth', f0: 480, f1: 230, dur: 1.0, vol: 0.09, lp: 900, vib: 8, vibRate: 4, a: 0.15 }); },
    snore() { noise({ dur: 1.1, vol: 0.04, lp: 350, a: 0.4 }); tone({ type: 'sine', f0: 75, f1: 60, dur: 1.1, vol: 0.04, a: 0.4 }); },
    purr() { noise({ dur: 0.9, vol: 0.08, lp: 300, am: 24, a: 0.1 }); },
    dizzy() { tone({ type: 'sine', f0: 900, f1: 300, dur: 0.8, vol: 0.12, vib: 70, vibRate: 9 }); },
    alarm() { [880, 1175, 880, 1175, 1568].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.11, vol: 0.08, lp: 3000, delay: i * 0.14 })); },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.18, vol: 0.13, delay: i * 0.11 }));
      [1046, 1318, 1568].forEach((f) => tone({ type: 'triangle', f0: f, dur: 0.7, vol: 0.05, delay: 0.48 }));
    },
    pop() { tone({ type: 'sine', f0: 600, f1: 1100, dur: 0.06, vol: 0.08 }); },
    wooStart, wooUpdate, wooStop,
  };
})();
