// Boinky's little brain: context-aware thoughts, reminders and daily stats.
// Everything stays on this computer (localStorage). Only key COUNTS are kept, never key contents.
(function () {
  const KEY = 'beep-stats-v1';
  const today = () => new Date().toDateString();
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const MIN = 60 * 1000;

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.date === today()) return s;
    } catch {}
    return { date: today(), keys: 0, peakWpm: 0, greeted: false };
  }
  let st = load();
  let saveTimer = null;
  const save = () => {
    if (saveTimer) return;
    saveTimer = setTimeout(() => { saveTimer = null; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} }, 2000);
  };
  const rollDay = () => { if (st.date !== today()) st = load(); };

  const start = Date.now();
  let activeSince = start;   // start of the current continuous work session
  let lastActive = start;
  let lastStretch = start, lastWater = start, lastEyes = start;

  const MILESTONES = [500, 1000, 2500, 5000, 10000, 20000, 50000];

  const GENERAL = [
    'beep boop 🤖', 'hmm… 🤔', '*recalibrating sensors*', 'I like it here',
    'what are we building today?', "you're doing great ✨", 'my antenna is tingling 📡',
    'do robots dream? 💭', 'found a pixel! …oh, it\'s dust', '*hums quietly*',
    'click me. I dare you 👀', 'bugs fear us 🐛', 'you type, I think. great team.',
    'is this a good spot? yeah, good spot', 'loading wisdom… 12%', 'tiny robot, big ideas',
    'I should get a hat 🎩', 'running on vibes and electricity ⚡', 'brb, counting pixels',
  ];

  function timeThoughts() {
    const d = new Date();
    const h = d.getHours(), day = d.getDay();
    const out = [];
    if (h >= 0 && h < 4) out.push("it's really late… 🌙", 'sleep is a feature, not a bug 😴', 'night owl mode 🦉');
    if (h >= 5 && h < 11) out.push('morning energy ☀️', 'coffee? ☕');
    if (h >= 12 && h < 14) out.push('lunch time? 🍜', 'is that food I sense? 🍕');
    if (h >= 15 && h < 17) out.push('afternoon slump? stretch! 🙆');
    if (h >= 19 && h < 23) out.push('evening session 🌆', "don't forget to rest tonight");
    if (day === 1 && h < 13) out.push('new week, new bugs 🐛');
    if (day === 5 && h >= 15) out.push('almost weekend! 🎉');
    if (day === 0 || day === 6) out.push('working on the weekend? legend 🏆');
    if (st.keys > 3000) out.push(`${st.keys.toLocaleString()} keys today. my eyes are spinning 😵‍💫`);
    out.push(`it's ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} already?`);
    return out;
  }

  window.Thoughts = {
    stats: () => (rollDay(), st),

    // called on every keypress; returns a milestone message or null
    key() {
      rollDay();
      st.keys++;
      save();
      if (MILESTONES.includes(st.keys)) return `⚡ ${st.keys.toLocaleString()} keys today!`;
      return null;
    },

    // new personal best typing speed today
    wpm(w) {
      rollDay();
      if (w >= 60 && w > st.peakWpm + 8) {
        st.peakWpm = w;
        save();
        return pick([`whoa, ${w} wpm! 🔥`, `${w} wpm?! my eyes can't keep up`, `speed record: ${w} wpm 🏎️`]);
      }
      if (w > st.peakWpm) { st.peakWpm = w; save(); }
      return null;
    },

    // called every second with system idle seconds; returns a message or null
    activity(idleSec) {
      const now = Date.now();
      if (idleSec < 2) {
        const gap = now - lastActive;
        lastActive = now;
        if (gap > 5 * MIN) {
          activeSince = now;
          lastStretch = lastEyes = now;
          return pick(['welcome back! 👋', 'oh hey, you\'re back!', 'missed you 🥹']);
        }
        rollDay();
        if (!st.greeted) {
          st.greeted = true;
          save();
          const h = new Date().getHours();
          if (h < 12) return 'good morning! ☀️';
          if (h < 17) return 'good afternoon! 🌤️';
          return 'good evening! 🌙';
        }
      }
      return null;
    },

    // health reminders for long sessions
    reminder() {
      const now = Date.now();
      const active = now - activeSince;
      if (now - lastActive > 2 * MIN) return null; // you're away
      if (active > 50 * MIN && now - lastStretch > 50 * MIN) {
        lastStretch = now;
        return pick([`${Math.round(active / MIN)} min straight! quick stretch? 🙆`, 'stand up, roll those shoulders 🙆']);
      }
      if (now - lastWater > 45 * MIN) {
        lastWater = now;
        return pick(['sip some water? 💧', 'hydration check! 💧']);
      }
      if (active > 20 * MIN && now - lastEyes > 25 * MIN) {
        lastEyes = now;
        return '20-20-20: look far away for 20s 👀';
      }
      return null;
    },

    random() {
      return Math.random() < 0.45 ? pick(timeThoughts()) : pick(GENERAL);
    },
  };
})();
