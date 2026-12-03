(() => {
  const api = window.beep;
  const id = new URLSearchParams(location.search).get('id');
  const COLORS = { yellow: '#fff3a8', pink: '#ffd3e8', blue: '#cfe8ff', green: '#d4f5cf', purple: '#e6dcff', orange: '#ffe0c2' };
  const ta = document.getElementById('text');
  let note = null;
  let t = null;

  function apply(state) {
    const n = state.notes.find((x) => x.id === id);
    if (!n) return;
    note = n;
    document.getElementById('note').style.setProperty('--c', COLORS[n.color] || COLORS.yellow);
    document.getElementById('top').classList.toggle('on', !!n.onTop);
    if (document.activeElement !== ta && ta.value !== n.text) ta.value = n.text;
  }

  ta.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => api.invoke('notes:save', { id, text: ta.value }), 350);
  });
  document.getElementById('close').onclick = () => api.invoke('notes:save', { id, pinned: false });
  document.getElementById('top').onclick = () => note && api.invoke('notes:save', { id, onTop: !note.onTop });
  document.getElementById('color').onclick = () => {
    if (!note) return;
    const keys = Object.keys(COLORS);
    api.invoke('notes:save', { id, color: keys[(keys.indexOf(note.color) + 1) % keys.length] });
  };

  api.on('data', apply);
  api.invoke('data:get').then(apply);
})();
