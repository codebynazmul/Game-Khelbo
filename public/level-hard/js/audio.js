(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LevelHard = root.LevelHard || {};
    root.LevelHard.createAudio = api.createAudio;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function createAudio() {
    let ctx = null;
    let muted = false;

    function ensureContext() {
      if (ctx) return ctx;
      if (typeof window === 'undefined') return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch (_) {
        return null;
      }
      return ctx;
    }

    function unlock() {
      const c = ensureContext();
      if (c && c.state === 'suspended' && typeof c.resume === 'function') {
        c.resume().catch(() => {});
      }
    }

    function setMuted(val) {
      muted = !!val;
    }

    function isMuted() {
      return muted;
    }

    function playJump() {
      if (muted) return;
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.085);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    function playCrumble() {
      if (muted) return;
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      // Short dry noise click + low wood snap
      const bufSize = Math.floor(c.sampleRate * 0.045);
      const buf = c.createBuffer(1, bufSize, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      }
      const noise = c.createBufferSource();
      noise.buffer = buf;

      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.Q.setValueAtTime(2.5, now);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      noise.start(now);
    }

    function playWarn() {
      if (muted) return;
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(680, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    }

    function playDeath() {
      if (muted) return;
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    function playClear() {
      if (muted) return;
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const freqs = [392.0, 493.88, 587.33, 783.99]; // G major resolving chord
      freqs.forEach((f, idx) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        const start = now + idx * 0.035;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.09, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(start);
        osc.stop(start + 0.44);
      });
    }

    function handleEvent(name) {
      switch (name) {
        case 'jump':
          playJump();
          break;
        case 'crumble':
          playCrumble();
          break;
        case 'warn':
          playWarn();
          break;
        case 'death':
          playDeath();
          break;
        case 'clear':
          playClear();
          break;
        default:
          break;
      }
    }

    return {
      unlock,
      setMuted,
      isMuted,
      handleEvent,
      playJump,
      playCrumble,
      playWarn,
      playDeath,
      playClear,
    };
  }

  return { createAudio };
});
