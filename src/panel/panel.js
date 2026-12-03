(() => {
  'use strict';
  const api = window.beep;
  const $ = (id) => document.getElementById(id);
  const NOTE_COLORS = { yellow: '#fff3a8', pink: '#ffd3e8', blue: '#cfe8ff', green: '#d4f5cf', purple: '#e6dcff', orange: '#ffe0c2' };
  const ACCENTS = { orange: '#ff8a2a', blue: '#3b8cff', pink: '#ff5cb0', green: '#34c759', purple: '#8e5cff', red: '#ff4b3e' };
  let S = { notes: [], reminders: [], settings: {}, focus: null, platform: 'win32' };
  let noteColor = 'yellow';
  let focusMin = 25, focusKind = 'focus';

  // ---------------------------------------------------------------- tabs
  function showTab(name) {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === 'tab-' + name));
    const focusEl = { notes: 'noteInput', reminders: 'remText' }[name];
    if (focusEl) setTimeout(() => $(focusEl).focus(), 30);
  }
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('close').onclick = () => api.closePanel();
  addEventListener('keydown', (e) => { if (e.key === 'Escape') api.closePanel(); });

  function greet() {
    const h = new Date().getHours();
    $('greet').textContent = h < 5 ? 'up late? 🌙' : h < 12 ? 'good morning ☀️' : h < 17 ? 'good afternoon 🌤️' : 'good evening 🌆';
  }

  // ---------------------------------------------------------------- notes
  const sw = $('noteColors');
  for (const [name, col] of Object.entries(NOTE_COLORS)) {
    const b = document.createElement('button');
    b.style.background = col;
    b.title = name;
    b.onclick = () => { noteColor = name; [...sw.children].forEach((c) => c.classList.toggle('sel', c === b)); };
    if (name === noteColor) b.classList.add('sel');
    sw.appendChild(b);
  }

  async function addNote() {
    const text = $('noteInput').value.trim();
    if (!text) { $('noteInput').focus(); return; }
    await api.invoke('notes:save', { text, color: noteColor });
    $('noteInput').value = '';
  }
  $('addNote').onclick = addNote;
  $('noteInput').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addNote(); });

  const ago = (ms) => {
    const s = (Date.now() - ms) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
  };
  const autosize = (ta) => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };

  let noteSig = '';
  function renderNotes() {
    const list = $('notes');
    $('notesEmpty').classList.toggle('hidden', S.notes.length > 0);
    const sig = S.notes.map((n) => [n.id, n.color, n.pinned, n.onTop].join(':')).join('|');
    if (sig === noteSig) {
      // only refresh texts of notes you're not currently editing
      for (const n of S.notes) {
        const ta = list.querySelector(`[data-id="${n.id}"] textarea`);
        if (ta && document.activeElement !== ta && ta.value !== n.text) { ta.value = n.text; autosize(ta); }
      }
      return;
    }
    noteSig = sig;
    list.innerHTML = '';
    for (const n of S.notes) {
      const el = document.createElement('div');
      el.className = 'note';
      el.dataset.id = n.id;
      el.style.background = NOTE_COLORS[n.color] || NOTE_COLORS.yellow;
      const ta = document.createElement('textarea');
      ta.value = n.text;
      ta.rows = 1;
      let t = null;
      ta.addEventListener('input', () => { autosize(ta); clearTimeout(t); t = setTimeout(() => api.invoke('notes:save', { id: n.id, text: ta.value }), 350); });
      const meta = document.createElement('div');
      meta.className = 'meta';
      const when = document.createElement('span');
      when.textContent = ago(n.updated || n.created);
      const pin = btn(n.pinned ? '📌' : '📍', n.pinned ? 'Unpin from desktop' : 'Pin to desktop', () => api.invoke('notes:save', { id: n.id, pinned: !n.pinned }));
      if (n.pinned) pin.classList.add('on');
      const color = btn('🎨', 'Change color', () => {
        const keys = Object.keys(NOTE_COLORS);
        api.invoke('notes:save', { id: n.id, color: keys[(keys.indexOf(n.color) + 1) % keys.length] });
      });
      const del = btn('🗑', 'Delete', () => { el.style.opacity = '.3'; api.invoke('notes:delete', n.id); });
      meta.append(when, color, pin, del);
      el.append(ta, meta);
      list.appendChild(el);
      requestAnimationFrame(() => autosize(ta));
    }
  }
  function btn(txt, title, fn) {
    const b = document.createElement('button');
    b.textContent = txt;
    b.title = title;
    b.onclick = fn;
    return b;
  }

  // ---------------------------------------------------------------- reminders
  function addReminder(due) {
    const text = $('remText').value.trim() || "Time's up!";
    if (!due || isNaN(due) || due < Date.now() - 1000) { flash($('remAt')); return; }
    api.invoke('rem:add', { text, due, repeat: $('remDaily').checked ? 'daily' : 'none' });
    $('remText').value = '';
    $('remDaily').checked = false;
  }
  $('remChips').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.min) addReminder(Date.now() + Number(b.dataset.min) * 60000);
    else {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(Number(b.dataset.tomorrow), 0, 0, 0);
      addReminder(d.getTime());
    }
  });
  $('addRem').onclick = () => addReminder(new Date($('remAt').value).getTime());
  $('remText').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = $('remAt').value; addReminder(v ? new Date(v).getTime() : Date.now() + 15 * 60000); } });
  function flash(el) { el.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 250 }); el.focus(); }

  function rel(due) {
    const m = Math.round((due - Date.now()) / 60000);
    const at = new Date(due).toLocaleString([], { weekday: m > 1440 ? 'short' : undefined, hour: 'numeric', minute: '2-digit' });
    if (m < 1) return 'any second · ' + at;
    if (m < 60) return `in ${m} min · ${at}`;
    if (m < 1440) return `in ${Math.floor(m / 60)}h ${m % 60}m · ${at}`;
    return at;
  }

  function renderReminders() {
    const list = $('reminders');
    const items = S.reminders.filter((r) => !r.done).sort((a, b) => a.due - b.due);
    $('remEmpty').classList.toggle('hidden', items.length > 0);
    list.innerHTML = '';
    for (const r of items) {
      const el = document.createElement('div');
      el.className = 'rem';
      el.innerHTML = '<span class="bell">⏰</span><div class="txt"><b></b><small></small></div>';
      el.querySelector('b').textContent = r.text;
      el.querySelector('small').textContent = rel(r.due);
      if (r.repeat === 'daily') { const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = 'DAILY'; el.querySelector('small').append(tag); }
      el.append(btn('✕', 'Delete', () => api.invoke('rem:delete', r.id)));
      list.appendChild(el);
    }
  }

  // ---------------------------------------------------------------- focus
  $('fPresets').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || S.focus) return;
    focusMin = Number(b.dataset.min);
    focusKind = b.dataset.kind || 'focus';
    [...$('fPresets').children].forEach((c) => c.classList.toggle('sel', c === b));
    renderFocus();
  });
  $('fStart').onclick = () => {
    if (S.focus) api.invoke('focus:stop');
    else api.invoke('focus:start', { minutes: focusMin, kind: focusKind });
  };
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function renderFocus() {
    const f = S.focus;
    const C = 326.7;
    if (f) {
      const left = f.endsAt - Date.now();
      $('fTime').textContent = mmss(left);
      $('fLabel').textContent = f.kind === 'break' ? 'break time ☕' : 'focusing…';
      $('ring').style.strokeDashoffset = String(C * (1 - left / f.total));
      $('fStart').textContent = 'Stop';
      $('fStart').classList.add('stop');
    } else {
      $('fTime').textContent = mmss(focusMin * 60000);
      $('fLabel').textContent = focusKind === 'break' ? 'ready for a break' : 'ready to focus';
      $('ring').style.strokeDashoffset = '0';
      $('fStart').textContent = focusKind === 'break' ? 'Start break' : 'Start focus';
      $('fStart').classList.remove('stop');
    }
    $('fPresets').style.opacity = f ? '.4' : '1';
  }

  // ---------------------------------------------------------------- settings
  const acc = $('accents');
  for (const [name, col] of Object.entries(ACCENTS)) {
    const b = document.createElement('button');
    b.style.background = col;
    b.title = name;
    b.dataset.v = name;
    b.onclick = () => api.invoke('settings:set', 'accent', name);
    acc.appendChild(b);
  }
  document.querySelectorAll('[data-set]').forEach((el) => {
    el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
      api.invoke('settings:set', el.dataset.set, el.type === 'range' ? Number(el.value) : el.checked);
    });
  });
  document.querySelectorAll('[data-seg]').forEach((seg) => {
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) api.invoke('settings:set', seg.dataset.seg, b.dataset.v);
    });
  });
  function renderSettings() {
    const s = S.settings;
    document.querySelectorAll('[data-set]').forEach((el) => {
      if (document.activeElement === el) return;
      if (el.type === 'range') el.value = s[el.dataset.set]; else el.checked = !!s[el.dataset.set];
    });
    document.querySelectorAll('[data-seg]').forEach((seg) => {
      [...seg.children].forEach((b) => b.classList.toggle('sel', b.dataset.v === s[seg.dataset.seg]));
    });
    [...acc.children].forEach((b) => b.classList.toggle('sel', b.dataset.v === s.accent));
    document.querySelectorAll('.win-only').forEach((el) => el.classList.toggle('hidden', S.platform !== 'win32'));
    $('homeGround').textContent = S.platform === 'darwin' ? 'Dock' : 'Taskbar';
  }

  // ---------------------------------------------------------------- data flow
  function apply(state) {
    S = state;
    renderNotes();
    renderReminders();
    renderFocus();
    renderSettings();
  }
  api.on('data', apply);
  api.on('focus', (f) => { S.focus = f.active; renderFocus(); });
  api.on('panel:shown', ({ tab, state }) => { greet(); apply(state); if (tab) showTab(tab); else showTab(document.querySelector('.tabs .active').dataset.tab); });
  api.invoke('data:get').then(apply);
  greet();

  setInterval(() => {
    if (S.focus) renderFocus();
    if (document.querySelector('#tab-reminders.active')) renderReminders();
  }, 1000);
})();
