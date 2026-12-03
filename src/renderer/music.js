// "Dance to music": listens to what your PC is playing (Windows loopback audio) and finds the beat.
// Audio is only analysed for loudness/bass in memory - never recorded, saved or sent anywhere.
window.Music = (() => {
  let ctx = null, an = null, stream = null, td = null, fd = null;
  let running = false, active = false;
  let level = 0, avgE = 0, lastBeat = 0, loudSince = 0, quietSince = 0;
  let beatCb = () => {};

  async function start() {
    if (running) return true;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { mandatory: { chromeMediaSource: 'desktop' } },
          video: { mandatory: { chromeMediaSource: 'desktop', maxWidth: 2, maxHeight: 2, maxFrameRate: 1 } },
        });
      } catch { return false; }
    }
    stream.getVideoTracks().forEach((t) => t.stop());
    if (!stream.getAudioTracks().length) { stop(); return false; }
    ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    an = ctx.createAnalyser();
    an.fftSize = 1024;
    an.smoothingTimeConstant = 0.55;
    src.connect(an); // not connected to the speakers -> no echo
    td = new Float32Array(an.fftSize);
    fd = new Uint8Array(an.frequencyBinCount);
    running = true;
    return true;
  }

  function stop() {
    running = false;
    active = false;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (ctx) ctx.close();
    stream = ctx = an = null;
  }

  function update(t) {
    if (!running || !an) return;
    an.getFloatTimeDomainData(td);
    let s = 0;
    for (let i = 0; i < td.length; i++) s += td[i] * td[i];
    level = level * 0.8 + Math.sqrt(s / td.length) * 0.2;

    an.getByteFrequencyData(fd);
    let e = 0;
    for (let i = 1; i < 6; i++) e += fd[i];   // ~45-280 Hz: kick drum / bass
    e /= 5 * 255;
    avgE = avgE * 0.95 + e * 0.05;
    if (e > avgE * 1.22 && e > 0.3 && t - lastBeat > 0.27) {
      lastBeat = t;
      if (active) beatCb(e);
    }

    if (level > 0.012) {
      quietSince = 0;
      if (!loudSince) loudSince = t;
      if (!active && t - loudSince > 1.5) active = true;
    } else {
      loudSince = 0;
      if (!quietSince) quietSince = t;
      if (active && t - quietSince > 3) active = false;
    }
  }

  return {
    start, stop, update,
    get active() { return active; },
    get running() { return running; },
    set onBeat(fn) { beatCb = fn; },
  };
})();
