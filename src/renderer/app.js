// Boinky - renderer: brain, physics and animation.
(() => {
  'use strict';

  const api = window.beep || { on() {}, setIgnore() {}, showMenu() {} };
  const $ = (id) => document.getElementById(id);
  const E = {};
  for (const id of ['mascot', 'bot', 'head', 'face', 'antenna', 'ballGlow', 'ping', 'earL', 'earR', 'eyeL', 'eyeR',
    'glowColor', 'shadow', 'bubble', 'bubble-text', 'zzz',
    'island', 'island-title', 'island-sub', 'pill', 'bs0', 'bs1', 'bs2', 'bs3']) {
    E[id.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = $(id);
  }
  const spinL = E.eyeL.querySelector('.spin');
  const spinR = E.eyeR.querySelector('.spin');

  // ------------------------------------------------------------------ helpers
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const now = () => performance.now() / 1000;
  const easeOutCubic = (u) => 1 - Math.pow(1 - u, 3);
  const easeInOut = (u) => 0.5 - Math.cos(Math.PI * u) / 2;
  const smooth = (a, b, u) => { const x = clamp((u - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  function spring(o, k, target, stiff, damp, dt) {
    const v = k + 'V';
    o[v] += ((target - o[k]) * stiff - o[v] * damp) * dt;
    o[k] += o[v] * dt;
  }
  const f1 = (n) => n.toFixed(1);

  // ------------------------------------------------------------------ config
  const SIZES = { small: 88, medium: 118, large: 158 };
  const G = 2600;               // gravity px/s²
  const FEET = 212 / 220;       // feet line inside the SVG box
  const SLEEP_AFTER = 150;      // seconds idle before napping
  const TYPING_HOLD = 1.4;      // seconds after last key that still count as typing

  const GOTIT = ['Got it!', 'Aha! 💡', 'Makes sense!', 'On it! ✨', 'Ooh, nice!', 'Understood ✓'];
  const POKES = ['hehe!', 'hi! 👋', 'boop!', 'that tickles!', 'hey you :)', 'beep!'];

  let geo = { width: innerWidth, height: innerHeight, floor: innerHeight, menuH: 0, hasNotch: false, platform: /Mac/.test(navigator.platform) ? 'darwin' : 'win32', hook: true };
  let cfg = { home: 'ground', size: 'medium', quiet: false, sound: true, voice: true, volume: 0.55, musicDance: false, accent: 'orange' };
  let focusState = null; // { kind, endsAt, total } from main

  const ACCENTS = {
    orange: ['#ffd7ad', '#ff9a3d', '#f06a12', '#b84605'],
    blue: ['#d3e9ff', '#5aa9ff', '#1f6fe0', '#0b3f91'],
    pink: ['#ffd6ee', '#ff7cc4', '#e8389b', '#9c1a63'],
    green: ['#d8ffdd', '#5fe07a', '#22a845', '#0d6a28'],
    purple: ['#ebdcff', '#a77bff', '#7442e0', '#43218f'],
    red: ['#ffd3cf', '#ff6b5e', '#e0261b', '#8f120b'],
  };
  function applyAccent(name) {
    const c = ACCENTS[name] || ACCENTS.orange;
    [E.bs0, E.bs1, E.bs2, E.bs3].forEach((s, i) => s.setAttribute('stop-color', c[i]));
    E.ballGlow.setAttribute('fill', c[1]);
    E.ping.setAttribute('stroke', c[1]);
  }
  let W = SIZES.medium, H = W * 1.1;
  let ready = false;

  function applySize() {
    W = SIZES[cfg.size] || SIZES.medium;
    H = W * 1.1;
    E.mascot.style.width = W + 'px';
    E.mascot.style.height = H + 'px';
    E.mascot.style.transformOrigin = `50% ${FEET * 100}%`;
  }
  applySize();

  // ------------------------------------------------------------------ state
  const B = {
    x: innerWidth / 2, y: innerHeight, vx: 0, vy: 0, grounded: true, facing: 1,
    mode: 'roam', modeStart: 0, modeEnd: 0,
    act: 'idle', actEnd: 0, jump: null, tiltDir: 1,
    loc: 'world', fly: null, islandStay: 0, wantSleep: false,
    scale: 1, scaleTarget: 1,
    sq: 0, sqV: 0, lift: 0, liftV: 0, tilt: 0, tiltV: 0, ant: 0, antV: 0, turn: 0, turnV: 0,
    sit: 0, walkAmt: 0, phase: 0, flip: 0, flipping: 0, nod: 0,
    lookX: 0, lookY: 0, wx: 0, wy: 0, nextWander: 0,
    blinkStart: -1, nextBlink: 2,
    eyeOverride: null, eyeUntil: 0,
    spinRot: 0, glow: 0, pingT: -9,
    pendingSay: null, milestone: null,
    nextThought: 40, nextReminder: 10, petSaid: false,
    wooing: false, alarm: null, beat: -9, danceDir: 1, nextSnore: 0, musicSaid: false, focusHalf: false,
  };

  const I = {
    cx: -999, cy: -999, cursorMoved: -99, hover: false, hoverStart: 0, ignore: true,
    dragging: false, down: null, off: { x: 0, y: 0 }, hist: [], pokes: [], taps: [],
    keys: [], lastKey: -99, sessionKeys: 0, idle: 0,
  };

  const wpm = () => Math.round((I.keys.length / 5) * 6); // keys in last 10s -> words per minute

  // ------------------------------------------------------------------ speech
  const BUB = { chars: [], shown: 0, until: 0, dots: false, w: 0, h: 0, s: 0.8, sV: 0, last: '' };
  let islandSay = { text: '', until: 0 };

  function say(text, dur = 2.6) {
    const t = now();
    islandSay = { text, until: t + dur + 1 };
    if (cfg.quiet) return;
    if (B.loc === 'world') SFX.talk(text, B.mode === 'gotit' ? 'happy' : '');
    BUB.chars = Array.from(text);
    BUB.shown = 0;
    BUB.until = t + dur + BUB.chars.length * 0.03;
    BUB.dots = false;
    BUB.s = 0.75;
  }
  function showDots() { BUB.dots = true; BUB.until = Infinity; BUB.s = 0.75; }
  function hideBubble() { BUB.dots = false; BUB.until = 0; }
  function queueThought(text, delay = 1.1) {
    B.pendingSay = { at: now() + delay, text };
    if (!cfg.quiet) showDots();
  }

  // ------------------------------------------------------------------ island
  const isMac = () => geo.platform === 'darwin';
  function islandBox(open) {
    const notch = isMac() && geo.hasNotch;
    const mh = geo.menuH;
    const cx = geo.width / 2;
    const top = notch ? 0 : (isMac() ? mh + 6 : 8);
    if (!open) {
      // collapsed: hides completely behind the physical notch
      return notch ? { cx, top, w: 150, h: mh, r: '0 0 12px 12px', show: true } : { cx, top, w: 120, h: 34, r: '17px', show: false };
    }
    const h = (notch ? mh : 0) + 68;
    return { cx, top, w: 350, h, r: notch ? '0 0 32px 32px' : '34px', show: true };
  }
  function seat() {
    const b = islandBox(true);
    return { x: b.cx - b.w / 2 + 46, y: b.top + b.h - 7, scale: 54 / W };
  }

  // ------------------------------------------------------------------ modes
  function toRoam(t) {
    B.mode = 'roam';
    B.act = 'idle';
    B.actEnd = t + rand(0.6, 1.6);
    if (BUB.dots && !B.pendingSay) hideBubble();
  }

  function startThink(t) {
    B.mode = 'think';
    B.modeStart = t;
    I.sessionKeys = Math.max(1, I.sessionKeys);
    if (B.act !== 'crouch' && B.act !== 'air') { B.act = 'sit'; B.vx = 0; }
    B.pendingSay = null;
    if (B.loc === 'world') showDots();
  }

  function gotIt(t) {
    B.mode = 'gotit';
    B.modeStart = t;
    B.modeEnd = t + 2.1;
    B.pingT = t;
    const msg = B.milestone || pick(GOTIT);
    SFX.chime();
    const hx = B.x, hy = B.y - H * 0.8 * B.scale;
    if (B.milestone) FX.confetti(hx, hy, 50, 0.8); else FX.stars(hx, hy, 6);
    B.milestone = null;
    say(msg, 1.9);
    if (B.loc === 'world' && B.grounded) prepJump(t, 0, -560, false);
    else B.sqV += 5;
  }

  function goSleep(t) {
    B.mode = 'sleep';
    B.modeStart = t;
    B.modeEnd = t + 3;
    B.wantSleep = false;
    B.act = 'sit';
    B.vx = 0;
    hideBubble();
    B.pendingSay = null;
  }

  function wake(t, line) {
    toRoam(t);
    B.eyeOverride = 'wide';
    B.eyeUntil = t + 0.8;
    SFX.yawn();
    say(line || pick(['*yawn* 🥱', 'oh! hi 👋', "I wasn't sleeping!", "I'm up, I'm up!"]), 2);
    if (B.loc === 'world' && B.grounded) prepJump(t, 0, -600, false);
    else B.sqV += 6;
    B.antV += 400;
    if (B.loc === 'island') B.islandStay = t + rand(5, 9);
  }

  function prepJump(t, vx, vy, flip) {
    if (!B.grounded || B.loc !== 'world') return;
    B.act = 'crouch';
    B.actEnd = t + 0.13;
    B.jump = { vx, vy, flip };
  }

  function launch() {
    const j = B.jump || { vx: 0, vy: -500 };
    B.grounded = false;
    B.vx = j.vx;
    B.vy = j.vy;
    B.act = 'air';
    B.flipping = j.flip ? (j.vx >= 0 ? 1 : -1) : 0;
    if (j.flip) SFX.whoop(); else if (j.vy < -900) SFX.hup();
    B.sqV -= 7;
    B.antV += 150;
  }

  function land(t, v) {
    B.y = geo.floor;
    B.grounded = true;
    B.vy = 0;
    B.vx = 0;
    B.flip = 0;
    B.flipping = 0;
    B.sqV += Math.min(v * 0.006, 10);
    B.antV += Math.min(v * 0.25, 450) * (Math.random() < 0.5 ? -1 : 1);
    if (B.wooing) { B.wooing = false; SFX.wooStop(); }
    SFX.land(v);
    B.act = 'idle';
    if (B.mode === 'roam') B.actEnd = t + rand(0.5, 1.4);
    if (v > 2300 && B.mode === 'roam') {
      B.mode = 'dizzy';
      B.modeEnd = t + 2.3;
      SFX.dizzy();
      FX.stars(B.x, B.y - H * 0.8, 8);
      say(pick(['@_@', 'ow ow ow', 'the world is spinning… 😵‍💫']), 1.8);
    } else if (v > 1500 && B.mode === 'roam' && Math.random() < 0.35) {
      say(pick(['oof!', 'nailed it!', 'ta-da! ✨', 'stuck the landing 🏅']), 1.3);
    }
  }

  function goIsland(t) {
    const s = seat();
    hideBubble();
    if (B.wooing) { B.wooing = false; SFX.wooStop(); }
    SFX.zoom();
    B.loc = 'flying';
    B.grounded = false;
    B.vx = B.vy = 0;
    B.flip = 0;
    B.flipping = 0;
    B.fly = { t0: t + 0.16, dur: 0.85, x0: B.x, y0: B.y, x1: s.x, y1: s.y, s0: B.scale, s1: s.scale, spin: Math.random() < 0.5 ? (B.x < s.x ? 1 : -1) : 0, u: 0 };
  }

  function arriveIsland(t) {
    const s = seat();
    B.loc = 'island';
    B.x = s.x; B.y = s.y;
    B.scale = B.scaleTarget = s.scale;
    B.flip = 0;
    B.grounded = true;
    B.sqV += 6;
    B.antV += 300;
    B.islandStay = t + rand(8, 15);
    if (B.wantSleep) goSleep(t);
  }

  function dropOut(t) {
    B.loc = 'world';
    B.grounded = false;
    B.vx = rand(-160, 160);
    B.vy = 120;
    B.scaleTarget = 1;
    B.act = 'air';
    SFX.wheee();
    if (Math.random() < 0.5) say(pick(['wheee!', 'exploring time!', 'be right back!', 'going for a walk 🚶']), 1.6);
  }

  function poke(t) {
    I.pokes = I.pokes.filter((p) => t - p < 3);
    I.pokes.push(t);
    if (B.mode === 'sleep') { wake(t, 'five more minutes… 😴'); return; }
    if (I.pokes.length >= 6) {
      I.pokes = [];
      B.mode = 'dizzy';
      B.modeEnd = t + 2;
      SFX.dizzy();
      FX.stars(B.x, B.y - H * 0.8 * B.scale, 8);
      say('okay okay! 😵‍💫', 1.6);
      return;
    }
    B.eyeOverride = 'happy';
    B.eyeUntil = t + 1;
    B.antV += 350;
    SFX.bip();
    say(pick(POKES), 1.6);
    if (B.loc === 'world' && B.grounded && B.mode === 'roam') prepJump(t, rand(-60, 60), -620, false);
    else B.sqV += 5;
  }

  // 1 tap = poke, 2 taps = backflip, 3 taps = open notes / reminders / focus panel
  let tapTimer = null;
  function tap(t) {
    if (B.mode === 'alarm') { dismissAlarm(t); return; }
    if (I.taps.length && t - I.taps[I.taps.length - 1] > 0.45) I.taps = [];
    I.taps.push(t);
    clearTimeout(tapTimer);
    const n = I.taps.length;
    if (n === 1) poke(t);
    else if (n === 2) tapTimer = setTimeout(() => backflip(now()), 330);
    else { I.taps = []; openPanel(t); }
  }

  function backflip(t) {
    if (B.loc === 'world' && B.grounded && (B.mode === 'roam' || B.mode === 'think')) {
      B.mode = 'roam';
      prepJump(t, 0.001, -950, true);
      if (Math.random() < 0.5) say(pick(['backflip! 🤸', 'did you see that?!', '10/10 landing']), 1.6);
    } else { B.sqV += 6; SFX.whoop(); }
  }

  function openPanel(t) {
    SFX.pop();
    B.eyeOverride = 'happy';
    B.eyeUntil = t + 1.2;
    B.sqV += 5;
    api.openPanel({ x: (geo.ox || 0) + B.x, y: (geo.oy || 0) + B.y - H * 0.95 * B.scale });
  }

  // ---- reminders: Boinky jumps around with an alarm until you click it
  function startAlarm(text) {
    const t = now();
    if (B.mode === 'drag') return;
    if (B.loc !== 'world') dropOut(t);
    B.mode = 'alarm';
    B.modeStart = t;
    B.alarm = { text, until: t + 15, nextRing: t };
    B.pendingSay = null;
    say('⏰ ' + text, 15);
  }

  function dismissAlarm(t) {
    B.alarm = null;
    toRoam(t);
    SFX.chime();
    B.eyeOverride = 'happy';
    B.eyeUntil = t + 1.2;
    say(pick(['okay! 👍', 'on it, boss!', 'reminded ✓', 'you got this 💪']), 1.8);
  }

  // ---- focus timer (started from the panel)
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function onFocus(f) {
    const t = now();
    const was = focusState;
    focusState = f.active;
    B.focusHalf = false;
    if (f.active && !was) {
      SFX.pop();
      say(f.active.kind === 'break' ? '☕ break time! relax' : "🎯 focus mode! I'll keep quiet", 2.5);
    }
    if (f.done === 'focus') {
      SFX.fanfare();
      FX.confetti(B.loc === 'world' ? B.x : geo.width / 2, B.loc === 'world' ? B.y - H * 0.6 : 60, 110, 1.1);
      B.eyeOverride = 'happy';
      B.eyeUntil = t + 2.5;
      if (B.mode !== 'alarm') say('Focus done! 🎉 take a short break ☕', 4);
      if (B.loc === 'world' && B.grounded && B.mode === 'roam') prepJump(t, 0.001, -950, true);
    } else if (f.done === 'break') {
      SFX.chime();
      say('break over! back to it 💪', 3);
    } else if (f.stopped && was) {
      say('focus stopped', 1.5);
    }
  }

  function ponder(t, text) {
    B.act = 'ponder';
    B.actEnd = t + 4.4;
    B.vx = 0;
    B.nextThought = t + rand(45, 110);
    queueThought(text || Thoughts.random(), 1.2);
  }

  // ------------------------------------------------------------------ roaming brain
  function chooseAct(t) {
    const minX = W * 0.42, maxX = geo.width - W * 0.42;
    const nearL = B.x < minX + 160, nearR = B.x > maxX - 160;
    const cursorNear = t - I.cursorMoved < 3 && I.cy > geo.floor - 420 && Math.abs(I.cx - B.x) > 90;
    const focusing = focusState && focusState.kind === 'focus';
    const table = focusing
      // during a focus session Boinky mostly sits quietly with you
      ? [['idle', 20], ['sit', 45], ['walk', 10], ['look', 8], ['curious', 4]]
      : [
        ['idle', 16], ['walk', 26], ['run', 4], ['hop', 8], ['bigjump', 7], ['sit', 11],
        ['curious', 7], ['dance', 2], ['look', 6],
        ['chase', cursorNear ? 14 : 0], ['ponder', t > B.nextThought ? 8 : 0],
      ];
    let r = Math.random() * table.reduce((s, [, w]) => s + w, 0);
    let act = 'idle';
    for (const [a, w] of table) { if ((r -= w) <= 0) { act = a; break; } }

    const dir = nearL ? 1 : nearR ? -1 : pick([-1, 1]);
    B.act = act;
    switch (act) {
      case 'walk': B.vx = dir * rand(70, 115); B.facing = dir; B.actEnd = t + rand(2, 5); break;
      case 'run': B.vx = dir * rand(240, 320); B.facing = dir; B.actEnd = t + rand(0.7, 1.4); break;
      case 'hop': prepJump(t, rand(-140, 140), -rand(560, 720), false); break;
      case 'bigjump': prepJump(t, dir * rand(160, 380), -rand(1050, 1400), Math.random() < 0.4); break;
      case 'sit': B.actEnd = t + rand(4, 9); break;
      case 'curious': B.tiltDir = pick([-1, 1]); B.actEnd = t + rand(1.8, 3); if (Math.random() < 0.25) say('?', 1.2); break;
      case 'dance': B.actEnd = t + 3.4; B.eyeOverride = 'happy'; B.eyeUntil = t + 3.4; if (Math.random() < 0.4) say('♪ ♫ ♪', 2); break;
      case 'look': B.actEnd = t + rand(1.5, 2.5); B.wx = pick([-1, 1]); B.wy = -0.2; B.nextWander = t + 0.8; break;
      case 'chase': B.actEnd = t + 6; break;
      case 'ponder': ponder(t); break;
      default: B.actEnd = t + rand(1.5, 4);
    }
  }

  function brain(t) {
    if (B.mode === 'drag' || B.loc === 'flying') return;
    const typing = t - I.lastKey < TYPING_HOLD;

    // island homing: thinking/sleeping happens in the island
    if (cfg.home === 'island' && B.loc === 'world' && B.grounded && B.act !== 'crouch' &&
        (B.mode === 'think' || B.wantSleep)) {
      goIsland(t);
      return;
    }

    // focus halfway cheer
    if (focusState && focusState.kind === 'focus' && !B.focusHalf && focusState.endsAt - Date.now() < focusState.total / 2) {
      B.focusHalf = true;
      if (B.mode === 'roam') say('halfway there 💪', 2.2);
    }

    switch (B.mode) {
      case 'alarm': {
        const a = B.alarm;
        if (!a || t > a.until) { B.alarm = null; toRoam(t); break; }
        if (t >= a.nextRing) { SFX.alarm(); a.nextRing = t + 2.2; B.antV += 400; }
        if (B.loc === 'world' && B.grounded && B.act !== 'crouch') prepJump(t, rand(-90, 90), -rand(520, 720), false);
        break;
      }
      case 'think':
        if (!typing) { if (I.sessionKeys >= 4) gotIt(t); else toRoam(t); }
        break;
      case 'gotit':
        if (typing && I.lastKey > B.modeStart + 0.5) startThink(t);
        else if (t > B.modeEnd) toRoam(t);
        break;
      case 'sleep':
        if ((I.idle < 1 || typing) && t > B.modeEnd) wake(t);
        break;
      case 'dizzy':
        if (t > B.modeEnd) toRoam(t);
        break;
      default: // roam
        if (typing) { startThink(t); break; }
        if (I.idle >= SLEEP_AFTER) {
          if (cfg.home === 'island' && B.loc === 'world') B.wantSleep = true;
          else if (B.grounded) goSleep(t);
          break;
        }
        // dance to the music playing on the PC
        if (Music.active && B.loc === 'world' && B.grounded && B.act !== 'crouch') {
          if (B.act !== 'dance') {
            B.act = 'dance';
            if (!B.musicSaid) { B.musicSaid = true; say(pick(['♪ I love this song!', 'is that music?! 💃', 'dance break! 🕺']), 2.2); }
          }
          B.actEnd = t + 1.5;
          B.vx = 0;
        }
        if (!Music.active) B.musicSaid = false;

        if (B.loc === 'island') {
          if (cfg.home !== 'island' || t > B.islandStay) dropOut(t);
          else if (t > B.nextThought && !focusState) { B.nextThought = t + rand(40, 90); queueThought(Thoughts.random(), 0.3); }
        } else if (B.grounded && B.act !== 'crouch' && t >= B.actEnd) {
          chooseAct(t);
        }
        if (t > B.nextReminder && !focusState) {
          B.nextReminder = t + 5;
          const r = Thoughts.reminder();
          if (r) {
            if (B.loc === 'world' && B.grounded && B.act !== 'crouch') ponder(t, r);
            else queueThought(r, 0.5);
          }
        }
    }
  }

  // ------------------------------------------------------------------ physics
  function physics(t, dt) {
    const minX = W * 0.42, maxX = geo.width - W * 0.42;

    if (B.loc === 'flying') {
      const f = B.fly;
      const u = clamp((t - f.t0) / f.dur, 0, 1);
      f.u = u;
      if (t < f.t0) return; // crouching
      if (u >= 1) { arriveIsland(t); return; }
      const s = seat();
      f.x1 = s.x; f.y1 = s.y; f.s1 = s.scale;
      B.x = lerp(f.x0, f.x1, easeInOut(u));
      B.y = lerp(f.y0, f.y1, easeOutCubic(u));
      B.scale = lerp(f.s0, f.s1, smooth(0.35, 1, u));
      B.flip = f.spin * 360 * smooth(0.1, 0.8, u);
      return;
    }

    if (B.loc === 'island') {
      const s = seat();
      B.x = s.x; B.y = s.y;
      B.scaleTarget = s.scale;
      B.vx = 0;
      B.grounded = true;
      return;
    }

    B.scaleTarget = 1;
    if (B.mode === 'drag') return;

    if (B.act === 'crouch') {
      B.vx = 0;
      if (t >= B.actEnd) launch();
      return;
    }

    if (!B.grounded) {
      B.vy += G * dt;
      B.vx *= Math.pow(0.75, dt);
      B.x += B.vx * dt;
      B.y += B.vy * dt;
      if (B.x < minX) { B.x = minX; B.vx = Math.abs(B.vx) * 0.55; B.antV += 250; }
      else if (B.x > maxX) { B.x = maxX; B.vx = -Math.abs(B.vx) * 0.55; B.antV -= 250; }
      const ceil = geo.menuH + H * FEET * B.scale + 4;
      if (B.y < ceil) { B.y = ceil; B.vy = Math.abs(B.vy) * 0.25; }
      if (B.flipping) {
        B.flip += B.flipping * 820 * dt;
        if (Math.abs(B.flip) >= 360) { B.flip = 0; B.flipping = 0; }
      }
      if (Math.abs(B.vx) > 30) B.facing = Math.sign(B.vx);
      if (B.wooing) SFX.wooUpdate(B.vy);
      if (B.y >= geo.floor) land(t, B.vy);
      return;
    }

    B.y = geo.floor;
    const moving = B.mode === 'roam' && (B.act === 'walk' || B.act === 'run' || B.act === 'chase');
    if (moving) {
      if (B.act === 'chase') {
        const dx = I.cx - B.x;
        if (Math.abs(dx) < 70) {
          B.act = 'idle'; B.actEnd = t + rand(1.5, 3); B.vx = 0;
          B.eyeOverride = 'happy'; B.eyeUntil = t + 1.2;
          say(pick(['found you!', 'hi! 👋', 'boop!', 'gotcha 😄']), 1.6);
        } else if (t - I.cursorMoved > 4) {
          B.act = 'idle'; B.actEnd = t + 1; B.vx = 0;
        } else {
          B.vx = Math.sign(dx) * 170;
        }
      }
      B.x += B.vx * dt;
      if (B.x < minX) { B.x = minX; B.vx = Math.abs(B.vx); }
      if (B.x > maxX) { B.x = maxX; B.vx = -Math.abs(B.vx); }
      if (B.vx) B.facing = Math.sign(B.vx);
    } else {
      B.vx = 0;
    }
    B.x = clamp(B.x, minX, maxX);
  }

  // ------------------------------------------------------------------ animation springs
  function animate(t, dt) {
    const walking = B.loc === 'world' && B.grounded && B.mode === 'roam' && B.vx !== 0 &&
      (B.act === 'walk' || B.act === 'run' || B.act === 'chase');
    B.walkAmt += ((walking ? 1 : 0) - B.walkAmt) * Math.min(1, dt * 10);
    if (walking) B.phase += Math.abs(B.vx) * dt * 0.085;

    const settled = B.grounded || B.loc === 'island';
    const sitting = settled && (B.loc === 'island' || B.mode === 'think' || B.mode === 'sleep' || (B.mode === 'roam' && B.act === 'sit'));
    B.sit += ((sitting ? 1 : 0) - B.sit) * Math.min(1, dt * 6);

    // squash & stretch
    let sqT = 0.012 * Math.sin(t * 2.2);
    if (B.mode === 'sleep') sqT = 0.05 + 0.03 * Math.sin(t * 1.6);
    if (B.act === 'crouch' || (B.loc === 'flying' && t < B.fly.t0)) sqT = 0.28;
    else if (B.loc === 'flying') sqT = -0.12 * (1 - B.fly.u);
    else if (!B.grounded && B.loc === 'world' && B.mode !== 'drag') sqT = -clamp(Math.abs(B.vy) / 5000, 0, 0.13);
    if (B.mode === 'drag') sqT = -0.08;
    spring(B, 'sq', sqT, 280, 13, dt);

    // head height (sitting lowers it, walking bobs it, typing nods it)
    // hover gently; settle down onto the ground when sitting / sleeping; bob when moving
    let liftT = (1 - B.sit) * (7 + 3.5 * Math.sin(t * 2.4)) + Math.abs(Math.sin(B.phase)) * 6 * B.walkAmt;
    if (B.act === 'dance' && B.mode === 'roam' && B.grounded) {
      liftT += Music.active ? Math.exp(-(t - B.beat) * 7) * 14 : Math.abs(Math.sin(t * 9)) * 9;
    }
    if (B.mode === 'sleep' && t > B.nextSnore) { B.nextSnore = t + 3.4; SFX.snore(); }
    B.nod *= Math.pow(0.001, dt);
    liftT -= B.nod * 3.5;
    spring(B, 'lift', liftT, 220, 18, dt);

    // head tilt
    let tiltT;
    if (B.mode === 'think') tiltT = 7 + Math.sin(t * 1.3) * 2;
    else if (B.mode === 'sleep') tiltT = 10 + Math.sin(t * 1.6) * 1.5;
    else if (B.mode === 'dizzy') tiltT = Math.sin(t * 9) * 12;
    else if (B.mode === 'drag') tiltT = clamp(B.vx * 0.012, -25, 25);
    else if (B.act === 'curious') tiltT = 13 * B.tiltDir;
    else if (B.act === 'dance') tiltT = Math.sin(t * 4.5) * 11;
    else if (B.act === 'ponder') tiltT = -7;
    else tiltT = B.facing * 2.5 * B.walkAmt + (B.grounded ? 0 : clamp(B.vx * 0.01, -8, 8));
    spring(B, 'tilt', tiltT, 160, 12, dt);

    // antenna (bouncy)
    let antT = clamp(-B.vx * 0.025, -22, 22) + Math.sin(t * 1.7) * 2;
    if (B.mode === 'think') antT += Math.sin(t * 16) * 3 * clamp(wpm() / 60, 0.3, 1.4);
    if (B.mode === 'dizzy') antT += Math.sin(t * 12) * 15;
    spring(B, 'ant', antT, 120, 5, dt);

    // eyes look target
    let lx, ly;
    const ex = B.x, ey = B.y - H * 0.55 * B.scale;
    if (B.mode === 'drag') { lx = clamp(B.vx / 800, -1, 1); ly = 0.7; }
    else if (B.act === 'ponder' && B.mode === 'roam') { lx = 0.75; ly = -0.9; }
    else if (t - I.cursorMoved < 3 || I.hover) {
      const dx = I.cx - ex, dy = I.cy - ey;
      const d = Math.hypot(dx, dy) || 1;
      const m = Math.min(1, d / 220);
      lx = (dx / d) * m; ly = (dy / d) * m;
    } else if (walking) { lx = B.facing * 0.85; ly = 0.1; }
    else {
      if (t > B.nextWander) { B.wx = rand(-1, 1); B.wy = rand(-0.6, 0.5); B.nextWander = t + rand(1.2, 3.5); }
      lx = B.wx; ly = B.wy;
    }
    B.lookX += (lx - B.lookX) * Math.min(1, dt * 14);
    B.lookY += (ly - B.lookY) * Math.min(1, dt * 14);

    const turnT = walking ? B.facing : clamp(B.lookX * 0.4, -0.4, 0.4);
    spring(B, 'turn', turnT, 140, 16, dt);

    // loading spinner speed follows your typing speed
    B.spinRot = (B.spinRot + dt * (320 + wpm() * 7)) % 360;

    // antenna glow
    let glowT = 0;
    if (B.mode === 'think') glowT = 0.45 + 0.35 * Math.sin(t * 6);
    else if (B.mode === 'gotit') glowT = 1;
    else if (B.mode === 'sleep') glowT = 0.12 + 0.1 * Math.sin(t * 1.6);
    B.glow += (glowT - B.glow) * Math.min(1, dt * 8);

    if (B.loc !== 'flying') B.scale += (B.scaleTarget - B.scale) * Math.min(1, dt * 9);

    // blink
    if (t >= B.nextBlink) {
      B.blinkStart = t;
      B.nextBlink = t + (Math.random() < 0.2 ? 0.3 : rand(2, 6));
    }

    // petting (hover still for a while)
    if (I.hover && !I.dragging && B.mode === 'roam' && t - I.hoverStart > 1.2) {
      B.eyeOverride = 'heart';
      B.eyeUntil = t + 0.3;
      if (!B.petSaid) {
        B.petSaid = true;
        SFX.purr();
        FX.hearts(B.x, B.y - H * 0.85 * B.scale, 4);
        say(pick(['hehe ♥', 'aww 🥰', 'more pets please']), 1.8);
      }
    }
    if (!I.hover) B.petSaid = false;

    if (B.pendingSay && t >= B.pendingSay.at) { say(B.pendingSay.text, 3.2); B.pendingSay = null; }
  }

  // ------------------------------------------------------------------ rendering
  let lastEyeClass = '', lastGlow = '';

  // no legs: the head is lowered so its bottom sits just above the ground, and it hovers
  const HEAD_DROP = 44;

  function render(t) {
    const sc = B.scale;
    const c = H * 0.5;
    E.mascot.style.transform =
      `translate3d(${f1(B.x - W / 2)}px, ${f1(B.y - H * FEET)}px, 0) scale(${sc.toFixed(3)}) ` +
      `translate(0px, ${f1(-c)}px) rotate(${f1(B.flip)}deg) translate(0px, ${f1(c)}px)`;

    // head
    const sx = 1 + B.sq * 0.55, sy = 1 - B.sq;
    E.head.setAttribute('transform', `translate(0 ${f1(HEAD_DROP - B.lift)}) translate(100 166) rotate(${f1(B.tilt)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(-100 -166)`);
    E.antenna.setAttribute('transform', `rotate(${f1(B.ant)} 100 57)`);
    E.face.setAttribute('transform', `translate(${f1(B.turn * 9)} 0)`);
    E.earL.setAttribute('transform', `translate(${f1(B.turn * 3)} 0)`);
    E.earR.setAttribute('transform', `translate(${f1(B.turn * 3)} 0)`);

    // shadow stays on the floor
    if (B.loc === 'world' && !B.flip) {
      const distPx = Math.max(0, geo.floor - B.y);
      const k = clamp(1 - distPx / 600, 0.35, 1);
      const dy = distPx / ((W / 200) * sc);
      E.shadow.setAttribute('transform', `translate(100 ${f1(213 + dy)}) scale(${k.toFixed(2)}) translate(-100 -213)`);
      E.shadow.setAttribute('opacity', (0.22 * k).toFixed(3));
    } else {
      E.shadow.setAttribute('opacity', '0');
    }

    // eyes
    let eye = 'open', glow = '#86d6ff', esx = 1, esy = 1;
    if (B.eyeOverride && t < B.eyeUntil && B.eyeOverride !== 'wide') eye = B.eyeOverride;
    else if (B.mode === 'sleep') { eye = 'flat'; glow = '#6f8fb0'; }
    else if (B.mode === 'think') { eye = 'load'; glow = '#9fe4ff'; }
    else if (B.mode === 'gotit') eye = 'happy';
    else if (B.mode === 'alarm') { esx = 1.3; esy = 0.78; glow = '#ffb0a0'; }
    else if (B.act === 'dance' && B.mode === 'roam' && Music.active) eye = 'happy';
    else if (B.mode === 'dizzy') { eye = 'x'; glow = '#ffd36b'; }
    else if (B.mode === 'drag' || (B.eyeOverride === 'wide' && t < B.eyeUntil)) { esx = 1.3; esy = 0.78; }
    if (eye === 'heart') glow = '#ff8fc8';
    if (eye === 'open') {
      const u = (t - B.blinkStart) / 0.15;
      if (u >= 0 && u <= 1) esy *= 1 - Math.sin(Math.PI * u) * 0.9;
      if (B.act === 'ponder' && B.mode === 'roam') esy *= 0.8;
    }
    const cls = 'e-' + eye;
    if (cls !== lastEyeClass) { E.bot.setAttribute('class', cls); lastEyeClass = cls; }
    if (glow !== lastGlow) { E.glowColor.setAttribute('flood-color', glow); lastGlow = glow; }
    const lx = B.lookX * 7, ly = B.lookY * 5;
    const squintL = B.act === 'curious' && B.mode === 'roam' ? (B.tiltDir > 0 ? 0.6 : 1) : 1;
    const squintR = B.act === 'curious' && B.mode === 'roam' ? (B.tiltDir > 0 ? 1 : 0.6) : 1;
    E.eyeL.setAttribute('transform', `translate(${f1(82 + lx)} ${f1(109 + ly)}) scale(${esx.toFixed(2)} ${(esy * squintL).toFixed(2)})`);
    E.eyeR.setAttribute('transform', `translate(${f1(118 + lx)} ${f1(109 + ly)}) scale(${esx.toFixed(2)} ${(esy * squintR).toFixed(2)})`);
    if (eye === 'load') {
      spinL.setAttribute('transform', `rotate(${f1(B.spinRot)})`);
      spinR.setAttribute('transform', `rotate(${f1(B.spinRot + 45)})`);
    } else if (eye === 'x') {
      E.eyeL.querySelector('.xeye').setAttribute('transform', `rotate(${f1(t * 400)})`);
      E.eyeR.querySelector('.xeye').setAttribute('transform', `rotate(${f1(-t * 400)})`);
    }

    // antenna glow + ping ring
    E.ballGlow.setAttribute('opacity', clamp(B.glow, 0, 1).toFixed(2));
    const pu = (t - B.pingT) / 0.7;
    if (pu >= 0 && pu <= 1) {
      E.ping.setAttribute('r', f1(11 + pu * 26));
      E.ping.setAttribute('opacity', (1 - pu).toFixed(2));
    } else E.ping.setAttribute('opacity', '0');

    renderBubble(t);
    renderZzz();
    renderPill();
    renderIsland(t);
  }

  function renderBubble(t) {
    const dt = 1 / 60;
    const inWorld = B.loc === 'world';
    const showDotsNow = BUB.dots && (B.mode === 'think' || B.pendingSay);
    const visible = inWorld && !cfg.quiet && (showDotsNow || (!BUB.dots && t < BUB.until));
    E.bubble.classList.toggle('show', visible);
    if (!visible) { BUB.s = 0.75; return; }
    E.bubble.classList.toggle('dots', !!showDotsNow);
    if (!showDotsNow) {
      if (BUB.shown < BUB.chars.length) BUB.shown = Math.min(BUB.chars.length, BUB.shown + dt * 45);
      const txt = BUB.chars.slice(0, Math.ceil(BUB.shown)).join('');
      if (txt !== BUB.last) { E.bubbleText.textContent = txt; BUB.last = txt; }
    } else BUB.last = '';
    E.bubble.classList.toggle('wrap', BUB.chars.length > 34 && !showDotsNow);
    const bw = E.bubble.offsetWidth, bh = E.bubble.offsetHeight;
    spring(BUB, 's', 1, 300, 14, dt);
    const headTop = B.y - (H * FEET - 6 - HEAD_DROP * (W / 200)) * B.scale;
    const left = clamp(B.x - bw / 2 + W * 0.18, 6, geo.width - bw - 6);
    const top = Math.max(geo.menuH + 4, headTop - bh - 6);
    E.bubble.style.setProperty('--tail', clamp(B.x + W * 0.05 - left, 16, bw - 16) + 'px');
    E.bubble.style.transform = `translate3d(${f1(left)}px, ${f1(top)}px, 0) scale(${BUB.s.toFixed(3)})`;
  }

  function renderZzz() {
    const show = B.mode === 'sleep' && B.loc === 'world';
    E.zzz.classList.toggle('show', show);
    if (show) E.zzz.style.transform = `translate3d(${f1(B.x + W * 0.28)}px, ${f1(B.y - H * 0.65)}px, 0)`;
  }

  let pillText = '';
  function renderPill() {
    const show = !!focusState && B.loc === 'world';
    E.pill.classList.toggle('show', show);
    if (!show) return;
    const txt = `${focusState.kind === 'break' ? '☕' : '🎯'} ${mmss(focusState.endsAt - Date.now())}`;
    if (txt !== pillText) { E.pill.textContent = txt; pillText = txt; }
    const x = clamp(B.x + W * 0.42 * B.scale, 4, geo.width - 80);
    E.pill.style.transform = `translate3d(${f1(x)}px, ${f1(B.y - H * 0.55 * B.scale)}px, 0)`;
  }

  let islandKey = '', islandText = '';
  function renderIsland(t) {
    const enabled = cfg.home === 'island' || B.loc !== 'world';
    const open = B.loc === 'island' || (B.loc === 'flying' && B.fly.u > 0.5);
    const b = islandBox(open);
    const show = open || (b.show && enabled);
    const key = [open, show, b.w, b.h, b.top, b.r, geo.width].join('|');
    if (key !== islandKey) {
      islandKey = key;
      const s = E.island.style;
      s.width = b.w + 'px';
      s.height = b.h + 'px';
      s.top = b.top + 'px';
      s.borderRadius = b.r;
      E.island.classList.toggle('open', open);
      E.island.classList.toggle('visible', show);
    }
    if (!open) return;

    let title, sub, thinking = false, html = false;
    const st = Thoughts.stats();
    if (B.mode === 'alarm' && B.alarm) {
      title = '⏰ ' + B.alarm.text;
      sub = 'click me to dismiss';
    } else if (B.mode === 'think') {
      title = 'Thinking…';
      sub = `${wpm()} wpm · ${I.sessionKeys} keys`;
      thinking = true;
    } else if (B.mode === 'gotit') {
      title = `<span class="ok">✓</span> ${escapeHtml(islandSay.text || 'Got it')}`;
      html = true;
      sub = `${I.sessionKeys} keys · nice work`;
    } else if (B.mode === 'sleep') {
      title = 'Sleeping  zZz';
      sub = 'press any key to wake me';
    } else if (t < islandSay.until && islandSay.text) {
      title = islandSay.text;
      sub = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    } else if (B.pendingSay) {
      title = 'hmm…';
      sub = 'thinking about something';
    } else if (focusState) {
      title = `${focusState.kind === 'break' ? '☕ Break' : '🎯 Focus'}  ${mmss(focusState.endsAt - Date.now())}`;
      sub = focusState.kind === 'break' ? 'relax, stretch, sip water' : 'you got this';
    } else {
      title = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      sub = `${st.keys.toLocaleString()} keys today${st.peakWpm ? ` · best ${st.peakWpm} wpm` : ''}`;
    }
    const k = title + '|' + sub + '|' + thinking;
    if (k !== islandText) {
      islandText = k;
      if (html) E.islandTitle.innerHTML = title; else E.islandTitle.textContent = title;
      E.islandSub.textContent = sub;
      E.island.classList.toggle('thinking', thinking);
    }
  }
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ------------------------------------------------------------------ input
  function hitTest(x, y) {
    if (B.loc === 'island') {
      const b = islandBox(true);
      return x > b.cx - b.w / 2 && x < b.cx + b.w / 2 && y > b.top && y < b.top + b.h;
    }
    if (B.loc === 'flying') return false;
    const w = W * B.scale, h = H * B.scale;
    return x > B.x - w * 0.42 && x < B.x + w * 0.42 && y > B.y - h * 0.97 && y < B.y + 2;
  }

  function updateIgnore() {
    const want = !(I.hover || I.dragging);
    if (want !== I.ignore) { I.ignore = want; api.setIgnore(want); }
  }

  function onCursor(x, y) {
    const t = now();
    if (x !== I.cx || y !== I.cy) { I.cx = x; I.cy = y; I.cursorMoved = t; }
    const hit = hitTest(x, y);
    if (hit && !I.hover) I.hoverStart = t;
    I.hover = hit;
    updateIgnore();
  }

  api.on('cursor', (p) => onCursor(p.x, p.y));
  window.addEventListener('mousemove', (e) => onCursor(e.clientX, e.clientY));

  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !hitTest(e.clientX, e.clientY)) return;
    const t = now();
    I.down = { t, x: e.clientX, y: e.clientY, moved: false };
    I.dragging = true;
    I.hist = [{ t, x: e.clientX, y: e.clientY }];
    I.off = { x: e.clientX - B.x, y: e.clientY - B.y };
    try { document.body.setPointerCapture(e.pointerId); } catch {}
    updateIgnore();
  });

  window.addEventListener('pointermove', (e) => {
    if (!I.dragging) return;
    const t = now();
    if (!I.down.moved && Math.hypot(e.clientX - I.down.x, e.clientY - I.down.y) > 5) {
      I.down.moved = true;
      if (B.loc !== 'world') { B.loc = 'world'; B.scaleTarget = 1; }
      I.off = { x: 0, y: -H * 0.45 };
      B.prevMode = B.mode;
      B.mode = 'drag';
      B.grounded = false;
      B.act = 'air';
      B.flip = 0;
      B.flipping = 0;
      B.pendingSay = null;
      if (B.wooing) { B.wooing = false; SFX.wooStop(); }
      if (B.mode === 'alarm' || B.prevMode === 'alarm') B.alarm = null;
      hideBubble();
      if (Math.random() < 0.4) say(pick(['whoa!', 'where are we going?', 'up up up!']), 1.2);
    }
    if (I.down.moved) {
      const nx = e.clientX - I.off.x, ny = e.clientY - I.off.y;
      I.hist.push({ t, x: nx, y: ny });
      while (I.hist.length > 2 && t - I.hist[0].t > 0.1) I.hist.shift();
      const h0 = I.hist[0];
      const ddt = Math.max(t - h0.t, 0.016);
      B.vx = lerp(B.vx, (nx - h0.x) / ddt, 0.5);
      B.x = clamp(nx, W * 0.42, geo.width - W * 0.42);
      B.y = clamp(ny, geo.menuH + H * FEET, geo.floor);
    }
    onCursor(e.clientX, e.clientY);
  });

  window.addEventListener('pointerup', (e) => {
    if (!I.dragging) return;
    I.dragging = false;
    const t = now();
    if (I.down.moved) {
      const h0 = I.hist[0];
      const ddt = Math.max(t - h0.t, 0.016);
      const vx = clamp((B.x - h0.x) / ddt, -2600, 2600);
      const vy = clamp((B.y - h0.y) / ddt, -2600, 2600);
      B.mode = 'roam';
      B.grounded = false;
      B.act = 'air';
      B.vx = vx;
      B.vy = vy;
      const sp = Math.hypot(vx, vy);
      if (sp > 2000) B.flipping = vx >= 0 ? 1 : -1;
      if (sp > 700) {
        // thrown! sing "wooooo" all the way down
        B.wooing = true;
        SFX.wooStart();
        if (sp > 1300 && !cfg.quiet) { BUB.chars = Array.from(pick(['wooooo!', 'wheeeee!', 'yeeeet!'])); BUB.shown = 0; BUB.until = t + 1.6; BUB.dots = false; }
      } else say(pick(['thanks for the ride', 'whoa', 'nice spot']), 1.4);
    } else {
      tap(t);
    }
    onCursor(e.clientX, e.clientY);
    updateIgnore();
  });

  window.addEventListener('contextmenu', (e) => { e.preventDefault(); api.showMenu(); });

  // keyboard sync (only "a key was pressed" arrives here - never which key)
  function onKey(k, synthetic) {
    const t = now();
    I.lastKey = t;
    I.keys.push(t);
    while (I.keys.length && t - I.keys[0] > 10) I.keys.shift();
    if (!synthetic) {
      const m = Thoughts.key() || Thoughts.wpm(wpm());
      if (m) B.milestone = m;
    }
    I.sessionKeys += synthetic ? 3 : 1;
    B.nod = 1;
    B.antV += rand(-90, 90);
    if (B.loc === 'island') B.islandStay = t + rand(8, 14);
    if (B.mode === 'sleep') wake(t);
    if (B.mode === 'drag') return;
    if (k.enter && B.mode === 'think' && I.sessionKeys >= 4) gotIt(t);
    else if (B.mode === 'roam' || B.mode === 'dizzy') { I.sessionKeys = 1; startThink(t); }
  }
  api.on('key', (k) => onKey(k, false));

  api.on('activity', ({ idle }) => {
    I.idle = idle;
    const msg = Thoughts.activity(idle);
    if (msg && B.mode !== 'think' && B.mode !== 'drag') queueThought(msg, 1.2);
    // fallback when the global keyboard hook isn't available (e.g. no macOS permission yet):
    // input happened but the mouse didn't move -> probably typing
    if (!geo.hook && idle === 0 && now() - I.cursorMoved > 1.2) onKey({ enter: false }, true);
  });

  api.on('geometry', (g) => {
    const first = !ready;
    geo = { ...geo, ...g };
    if (first) {
      ready = true;
      B.x = geo.width * rand(0.3, 0.7);
      B.y = geo.floor;
      B.grounded = true;
      E.mascot.style.visibility = 'visible';
    }
    B.x = clamp(B.x, W * 0.42, geo.width - W * 0.42);
    if (B.loc === 'world' && B.grounded) B.y = geo.floor;
    if (B.loc === 'world' && B.y > geo.floor) B.y = geo.floor;
  });

  api.on('settings', (s) => {
    const prevHome = cfg.home;
    cfg = { ...cfg, ...s };
    applySize();
    if (prevHome !== cfg.home && cfg.home === 'ground' && B.loc === 'island') dropOut(now());
    if (cfg.quiet) hideBubble();
    SFX.configure({ sound: cfg.sound, voice: cfg.voice, volume: cfg.volume });
    applyAccent(cfg.accent);
    const wantMusic = cfg.musicDance && geo.platform === 'win32';
    if (wantMusic && !Music.running) {
      Music.start().then((ok) => say(ok ? "🎧 I'm listening! play some music" : "I can't hear the music 😢", 2.5));
    } else if (!wantMusic && Music.running) Music.stop();
  });

  Music.onBeat = (e) => {
    const t = now();
    B.beat = t;
    if (B.act === 'dance' && B.mode === 'roam') {
      B.sqV += 3 + e * 5;
      B.danceDir *= -1;
      B.tiltV += B.danceDir * 70;
      B.antV += B.danceDir * 200;
      if (Math.random() < 0.6) FX.note(B.x + rand(-0.5, 0.5) * W * B.scale, B.y - H * 0.85 * B.scale);
    }
  };

  api.on('reminder', (r) => startAlarm(r.text));
  api.on('focus', (f) => onFocus(f));

  api.on('cmd', (c) => {
    const t = now();
    if (c === 'poke') poke(t);
    else if (c === 'sleep') { if (cfg.home === 'island' && B.loc === 'world') B.wantSleep = true; else goSleep(t); B.modeEnd = t + 20; }
    else if (c === 'dance' && B.loc === 'world' && B.grounded) { toRoam(t); B.act = 'dance'; B.actEnd = t + 4; B.eyeOverride = 'happy'; B.eyeUntil = t + 4; say('♪ ♫ ♪', 2.5); }
    else if (c === 'synced') say('✓ typing sync is on!', 2.5);
    else if (c === 'reminder-set') { SFX.pop(); say(pick(["⏰ got it, I'll remind you!", "reminder saved ✓", "I won't forget!"]), 2.2); }
    else if (c === 'hello') {
      // grand entrance: fall in from the top of the screen
      B.loc = 'world'; B.grounded = false; B.y = geo.menuH + H; B.vy = 200; B.vx = 0; B.scale = B.scaleTarget = 1;
      setTimeout(() => queueThought("hi! I'm Boinky 👋", 0.2), 900);
      setTimeout(() => queueThought('right-click me for options', 0.4), 4800);
    }
  });

  // ------------------------------------------------------------------ loop
  E.mascot.style.visibility = 'hidden';
  let last = now();
  function frame() {
    const t = now();
    const dt = Math.min(0.05, t - last);
    last = t;
    try {
      if (ready) {
        Music.update(t);
        brain(t);
        physics(t, dt);
        animate(t, dt);
        render(t);
      }
      FX.step(dt);
    } catch (err) { console.error(err); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // debug handle (used by scripts/snap.js for screenshots)
  window.__beep = { B, I, say, gotIt, startThink, goSleep, poke, onKey, geoSet: (g) => { geo = { ...geo, ...g }; ready = true; E.mascot.style.visibility = 'visible'; }, now };
})();
