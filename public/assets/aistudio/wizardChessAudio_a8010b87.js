// ============================================================================
// Wizard Chess 3D — Procedural Gothic Stone & Steel Web Audio Engine
// ============================================================================
// Synthesizes realistic stone-on-marble sliding, heavy pedestal thuds,
// weapon-swing whooshes, forged-steel-on-stone melee clashes, cascading
// marble/obsidian shatter debris, and Gothic Cathedral Victory / Defeat
// orchestral brass-organ fanfares & funeral bell tolls using Web Audio API.

const PIECE_MASS = {
  pawn: 0.75,
  knight: 1.0,
  bishop: 1.05,
  rook: 1.35,
  queen: 1.25,
  king: 1.45
};

export function createWizardChessAudio() {
  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {GainNode | null} */
  let masterGain = null;
  /** @type {DynamicsCompressorNode | null} */
  let compressor = null;
  /** @type {AudioBuffer | null} */
  let whiteNoiseBuffer = null;
  /** @type {AudioBuffer | null} */
  let brownNoiseBuffer = null;

  let soundEnabled = true;

  const telemetry = {
    enabled: true,
    moveSoundsPlayed: 0,
    clashSoundsPlayed: 0,
    shatterSoundsPlayed: 0,
    selectSoundsPlayed: 0,
    victorySoundsPlayed: 0,
    defeatSoundsPlayed: 0,
    drawSoundsPlayed: 0,
    checkSoundsPlayed: 0,
    lastEvent: 'none'
  };

  function ensureContext() {
    if (!soundEnabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.003, ctx.currentTime);
        compressor.release.setValueAtTime(0.18, ctx.currentTime);

        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.85, ctx.currentTime);
        masterGain.connect(compressor);
        compressor.connect(ctx.destination);

        buildNoiseBuffers(ctx);
      } catch (e) {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function buildNoiseBuffers(audioCtx) {
    const sampleRate = audioCtx.sampleRate;
    const length = sampleRate * 2; // 2 seconds loopable noise

    whiteNoiseBuffer = audioCtx.createBuffer(1, length, sampleRate);
    const whiteData = whiteNoiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }

    brownNoiseBuffer = audioCtx.createBuffer(1, length, sampleRate);
    const brownData = brownNoiseBuffer.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      brownData[i] = (lastOut + 0.028 * white) / 1.028;
      lastOut = brownData[i];
      brownData[i] *= 3.2; // Normalize brown noise energy
    }
  }

  // Unlock AudioContext on first user gesture
  function unlockAudio() {
    if (soundEnabled) {
      ensureContext();
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
  }

  // --------------------------------------------------------------------------
  // 1. Piece Selection Tap / Sanctum Stone Resonance
  // --------------------------------------------------------------------------
  function playPieceSelectSound(pieceType = 'pawn') {
    telemetry.selectSoundsPlayed += 1;
    telemetry.lastEvent = `select:${pieceType}`;
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;
    const mass = PIECE_MASS[pieceType] || 1.0;
    const baseFreq = 210 / Math.pow(mass, 0.45);

    // Subtle carved stone knock
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * 1.4, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  // --------------------------------------------------------------------------
  // 2. Heavy Stone Pedestal Landing Thud
  // --------------------------------------------------------------------------
  function playStoneLandingThud(pieceType = 'pawn', volumeScale = 1.0) {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;
    const mass = PIECE_MASS[pieceType] || 1.0;

    // Low stone pedestal thud against the marble altar
    const thudOsc = audioCtx.createOscillator();
    const thudGain = audioCtx.createGain();
    thudOsc.type = 'sine';
    const startHz = (128 / Math.pow(mass, 0.38)) * (0.95 + Math.random() * 0.1);
    const endHz = 36 / Math.pow(mass, 0.3);
    thudOsc.frequency.setValueAtTime(startHz, now);
    thudOsc.frequency.exponentialRampToValueAtTime(Math.max(24, endHz), now + 0.19 * mass);

    const peakGain = Math.min(0.55, 0.28 * mass * volumeScale);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(peakGain, now + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22 * mass);

    thudOsc.connect(thudGain);
    thudGain.connect(masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.24 * mass);

    // Crisp marble surface contact click/grit
    if (brownNoiseBuffer) {
      const noiseSrc = audioCtx.createBufferSource();
      noiseSrc.buffer = brownNoiseBuffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340 / Math.pow(mass, 0.25), now);
      filter.Q.setValueAtTime(2.4, now);

      const nGain = audioCtx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.16 * volumeScale, now + 0.005);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      noiseSrc.connect(filter);
      filter.connect(nGain);
      nGain.connect(masterGain);
      noiseSrc.start(now, Math.random() * 0.8);
      noiseSrc.stop(now + 0.095);
    }
  }

  // --------------------------------------------------------------------------
  // 3. Continuous Stone-on-Marble Moving / Gliding Sound Controller
  // --------------------------------------------------------------------------
  function startStoneMoveSound(pieceType = 'pawn', isCapture = false, squaresMoved = 1) {
    telemetry.moveSoundsPlayed += 1;
    telemetry.lastEvent = isCapture ? `move-approach:${pieceType}` : `move:${pieceType}`;

    const audioCtx = ensureContext();
    const mass = PIECE_MASS[pieceType] || 1.0;

    if (!audioCtx || !masterGain || !brownNoiseBuffer || !whiteNoiseBuffer) {
      return {
        update() {},
        stop() {}
      };
    }

    const now = audioCtx.currentTime;
    let stopped = false;

    // Initial stone liftoff / unseating friction thud
    playStoneLandingThud(pieceType, 0.45);

    // Layer A: Deep stone dragging rumble (brown noise through low bandpass)
    const rumbleSrc = audioCtx.createBufferSource();
    rumbleSrc.buffer = brownNoiseBuffer;
    rumbleSrc.loop = true;

    const rumbleFilter = audioCtx.createBiquadFilter();
    rumbleFilter.type = 'bandpass';
    const baseRumbleHz = 115 / Math.pow(mass, 0.35);
    rumbleFilter.frequency.setValueAtTime(baseRumbleHz, now);
    rumbleFilter.Q.setValueAtTime(1.8, now);

    // Layer B: Carved stone grain scraping on polished marble tiles (white noise bandpass)
    const scrapeSrc = audioCtx.createBufferSource();
    scrapeSrc.buffer = whiteNoiseBuffer;
    scrapeSrc.loop = true;

    const scrapeFilter = audioCtx.createBiquadFilter();
    scrapeFilter.type = 'bandpass';
    const baseScrapeHz = 460 / Math.pow(mass, 0.25);
    scrapeFilter.frequency.setValueAtTime(baseScrapeHz, now);
    scrapeFilter.Q.setValueAtTime(3.2, now);

    // Layer C: Low resonant stone body hum
    const bodyOsc = audioCtx.createOscillator();
    bodyOsc.type = 'triangle';
    const baseBodyHz = 68 / Math.pow(mass, 0.3);
    bodyOsc.frequency.setValueAtTime(baseBodyHz, now);

    const bodyGain = audioCtx.createGain();
    bodyGain.gain.setValueAtTime(0.001, now);

    const moveMasterGain = audioCtx.createGain();
    moveMasterGain.gain.setValueAtTime(0.001, now);

    const rumbleSubGain = audioCtx.createGain();
    rumbleSubGain.gain.setValueAtTime(0.34 * Math.pow(mass, 0.3), now);

    const scrapeSubGain = audioCtx.createGain();
    scrapeSubGain.gain.setValueAtTime(0.085, now);

    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleSubGain);
    rumbleSubGain.connect(moveMasterGain);

    scrapeSrc.connect(scrapeFilter);
    scrapeFilter.connect(scrapeSubGain);
    scrapeSubGain.connect(moveMasterGain);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(moveMasterGain);

    moveMasterGain.connect(masterGain);

    const offset = Math.random() * 0.5;
    rumbleSrc.start(now, offset);
    scrapeSrc.start(now, offset);
    bodyOsc.start(now);

    const distFactor = Math.min(1.35, 0.82 + squaresMoved * 0.12);

    return {
      /**
       * @param {number} uNormalized 0..1 progress along trajectory
       * @param {number} heightOffset vertical lift above board surface (e.g. Knight vault)
       */
      update(uNormalized, heightOffset = 0) {
        if (stopped || !ctx) return;
        const t = ctx.currentTime;
        // Bell-shaped velocity profile peaking mid-glide
        const velProfile = Math.sin(Math.max(0.02, Math.min(0.98, uNormalized)) * Math.PI);

        // If a Knight is vaulting high in the air, shift from stone-on-marble scrape to heavy air whoosh
        const airborneBlend = Math.min(1, Math.max(0, heightOffset / 0.14));
        const contactGain = (1 - airborneBlend * 0.55) * (0.14 + 0.32 * velProfile) * distFactor;

        moveMasterGain.gain.setTargetAtTime(Math.max(0.001, contactGain), t, 0.025);
        bodyGain.gain.setTargetAtTime(
          Math.max(0.0005, (1 - airborneBlend * 0.8) * 0.065 * velProfile),
          t,
          0.025
        );

        const freqMod = 0.85 + 0.45 * velProfile + airborneBlend * 0.65;
        rumbleFilter.frequency.setTargetAtTime(baseRumbleHz * freqMod, t, 0.03);
        scrapeFilter.frequency.setTargetAtTime(baseScrapeHz * freqMod, t, 0.03);
      },

      stop(playLanding = true) {
        if (stopped) return;
        stopped = true;
        if (!ctx) return;
        const t = ctx.currentTime;
        try {
          moveMasterGain.gain.cancelScheduledValues(t);
          moveMasterGain.gain.setValueAtTime(Math.max(0.001, moveMasterGain.gain.value), t);
          moveMasterGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.065);
          rumbleSrc.stop(t + 0.075);
          scrapeSrc.stop(t + 0.075);
          bodyOsc.stop(t + 0.075);
        } catch (e) {}

        if (playLanding) {
          playStoneLandingThud(pieceType, isCapture ? 0.72 : 1.0);
        }
      }
    };
  }

  // --------------------------------------------------------------------------
  // 4. War / Melee Combat Sound Sequence:
  //    (a) Battle Engage & Shield-to-Shield Stance
  //    (b) Weapon Cleave Swing Whoosh
  //    (c) Forged-Steel-on-Stone Weapon Clash
  //    (d) Catastrophic Stone Shatter & Cascading Marble Shards
  // --------------------------------------------------------------------------
  function playBattleEngageSound(attackerType = 'knight', defenderType = 'pawn') {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;
    // Ominous low sanctum war-horn / stone pivot swell as defender turns shield-to-shield
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(72, now);
    osc1.frequency.exponentialRampToValueAtTime(58, now + 0.45);
    osc2.frequency.setValueAtTime(108, now);
    osc2.frequency.exponentialRampToValueAtTime(87, now + 0.45);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, now);
    filter.frequency.exponentialRampToValueAtTime(130, now + 0.45);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.5);
    osc2.stop(now + 0.5);
  }

  function playWeaponSwingSound(attackerType = 'queen') {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain || !whiteNoiseBuffer) return;

    const now = audioCtx.currentTime;
    const mass = PIECE_MASS[attackerType] || 1.0;

    // Fast air-cleaving weapon whoosh + metallic blade edge whistle
    const noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = whiteNoiseBuffer;

    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    const startHz = 320 / Math.pow(mass, 0.25);
    const peakHz = 1150 / Math.pow(mass, 0.25);
    bp.frequency.setValueAtTime(startHz, now);
    bp.frequency.exponentialRampToValueAtTime(peakHz, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(240, now + 0.28);
    bp.Q.setValueAtTime(2.6, now);

    const whooshGain = audioCtx.createGain();
    whooshGain.gain.setValueAtTime(0.001, now);
    whooshGain.gain.linearRampToValueAtTime(0.28 * Math.pow(mass, 0.25), now + 0.11);
    whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);

    noiseSrc.connect(bp);
    bp.connect(whooshGain);
    whooshGain.connect(masterGain);

    noiseSrc.start(now, Math.random() * 0.5);
    noiseSrc.stop(now + 0.31);
  }

  function playWeaponClashSound(attackerType = 'queen', defenderType = 'pawn') {
    telemetry.clashSoundsPlayed += 1;
    telemetry.lastEvent = `clash:${attackerType}-vs-${defenderType}`;

    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;
    const atkMass = PIECE_MASS[attackerType] || 1.0;
    const defMass = PIECE_MASS[defenderType] || 1.0;
    const combinedScale = Math.pow((atkMass + defMass) * 0.5, 0.35);

    // 1. Forged Steel Blade-on-Armor / Stone Inharmonic Metallic Ringing Partials
    const baseClangHz = (860 / combinedScale) * (0.96 + Math.random() * 0.08);
    const metallicPartials = [
      { ratio: 1.0, amp: 0.22, decay: 0.32 },
      { ratio: 1.54, amp: 0.20, decay: 0.26 },
      { ratio: 2.31, amp: 0.18, decay: 0.22 },
      { ratio: 3.14, amp: 0.15, decay: 0.18 },
      { ratio: 4.18, amp: 0.11, decay: 0.14 },
      { ratio: 5.42, amp: 0.08, decay: 0.11 }
    ];

    for (const p of metallicPartials) {
      const osc = audioCtx.createOscillator();
      const pGain = audioCtx.createGain();
      osc.type = 'sine';
      const freq = baseClangHz * p.ratio;
      osc.frequency.setValueAtTime(freq * 1.03, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.018);

      pGain.gain.setValueAtTime(0.001, now);
      pGain.gain.linearRampToValueAtTime(p.amp, now + 0.0025);
      pGain.gain.exponentialRampToValueAtTime(0.0008, now + p.decay);

      osc.connect(pGain);
      pGain.connect(masterGain);
      osc.start(now);
      osc.stop(now + p.decay + 0.01);
    }

    // 2. Heavy Stone Armor / Shield Crushing Impact Punch
    const punchOsc = audioCtx.createOscillator();
    const punchGain = audioCtx.createGain();
    punchOsc.type = 'triangle';
    punchOsc.frequency.setValueAtTime(240 / combinedScale, now);
    punchOsc.frequency.exponentialRampToValueAtTime(42, now + 0.15);

    punchGain.gain.setValueAtTime(0.001, now);
    punchGain.gain.linearRampToValueAtTime(0.46, now + 0.004);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    punchOsc.connect(punchGain);
    punchGain.connect(masterGain);
    punchOsc.start(now);
    punchOsc.stop(now + 0.18);

    // 3. High-Energy Spark / Chisel Transient Crack
    if (whiteNoiseBuffer) {
      const crackSrc = audioCtx.createBufferSource();
      crackSrc.buffer = whiteNoiseBuffer;

      const hp = audioCtx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2400, now);
      hp.Q.setValueAtTime(1.4, now);

      const crackGain = audioCtx.createGain();
      crackGain.gain.setValueAtTime(0.001, now);
      crackGain.gain.linearRampToValueAtTime(0.38, now + 0.002);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      crackSrc.connect(hp);
      hp.connect(crackGain);
      crackGain.connect(masterGain);
      crackSrc.start(now, Math.random() * 0.5);
      crackSrc.stop(now + 0.095);
    }
  }

  function playStoneShatterSound(defenderType = 'pawn') {
    telemetry.shatterSoundsPlayed += 1;
    telemetry.lastEvent = `shatter:${defenderType}`;

    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;
    const mass = PIECE_MASS[defenderType] || 1.0;

    // 1. Catastrophic Sub-Bass Stone Statue Fracture Boom
    const boomOsc = audioCtx.createOscillator();
    const boomGain = audioCtx.createGain();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(112 / Math.pow(mass, 0.25), now);
    boomOsc.frequency.exponentialRampToValueAtTime(28, now + 0.42);

    boomGain.gain.setValueAtTime(0.001, now);
    boomGain.gain.linearRampToValueAtTime(0.62, now + 0.01);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    boomOsc.connect(boomGain);
    boomGain.connect(masterGain);
    boomOsc.start(now);
    boomOsc.stop(now + 0.47);

    // 2. Explosive Rock Split & Crumbling Masonry Burst
    if (brownNoiseBuffer) {
      const rockSrc = audioCtx.createBufferSource();
      rockSrc.buffer = brownNoiseBuffer;

      const rockFilter = audioCtx.createBiquadFilter();
      rockFilter.type = 'bandpass';
      rockFilter.frequency.setValueAtTime(520, now);
      rockFilter.frequency.exponentialRampToValueAtTime(180, now + 0.38);
      rockFilter.Q.setValueAtTime(1.2, now);

      const rockGain = audioCtx.createGain();
      rockGain.gain.setValueAtTime(0.001, now);
      rockGain.gain.linearRampToValueAtTime(0.52, now + 0.008);
      rockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      rockSrc.connect(rockFilter);
      rockFilter.connect(rockGain);
      rockGain.connect(masterGain);
      rockSrc.start(now, Math.random() * 0.6);
      rockSrc.stop(now + 0.44);
    }

    // 3. Cascading Stone Shards Clattering & Bouncing Across the Marble Board (12 staggered impacts)
    const shardCount = 12;
    for (let i = 0; i < shardCount; i++) {
      const delay = 0.045 + i * 0.055 + Math.random() * 0.035;
      const tShard = now + delay;
      const distAtten = Math.pow(1 - i / shardCount, 1.35);

      const shardOsc = audioCtx.createOscillator();
      const shardGain = audioCtx.createGain();
      shardOsc.type = i % 2 === 0 ? 'triangle' : 'sine';

      const shardPitch = 460 + Math.random() * 1180;
      shardOsc.frequency.setValueAtTime(shardPitch, tShard);
      shardOsc.frequency.exponentialRampToValueAtTime(shardPitch * 0.58, tShard + 0.055);

      const amp = (0.06 + Math.random() * 0.09) * distAtten;
      shardGain.gain.setValueAtTime(0.0005, tShard);
      shardGain.gain.linearRampToValueAtTime(amp, tShard + 0.003);
      shardGain.gain.exponentialRampToValueAtTime(0.0005, tShard + 0.065);

      shardOsc.connect(shardGain);
      shardGain.connect(masterGain);
      shardOsc.start(tShard);
      shardOsc.stop(tShard + 0.07);
    }
  }

  // --------------------------------------------------------------------------
  // 5. Checkmate Royal Monument Topple & Impact
  // --------------------------------------------------------------------------
  function playKingFallSound(phase = 'impact') {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    if (phase === 'stagger') {
      playBattleEngageSound('king', 'king');
    } else if (phase === 'impact') {
      playStoneLandingThud('king', 1.45);
      playStoneShatterSound('king');
    }
  }

  // --------------------------------------------------------------------------
  // 6. Victory, Defeat (Lose), Draw & Check Warning Sound Effects
  // --------------------------------------------------------------------------

  // Helper to synthesize a warm Gothic Cathedral Brass / Pipe Organ voice note
  function scheduleCathedralOrganBrassNote(audioCtx, destNode, freq, startTime, duration, peakAmp, isDark = false) {
    const oscSaw = audioCtx.createOscillator();
    const oscTri = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    const noteGain = audioCtx.createGain();

    oscSaw.type = 'sawtooth';
    oscTri.type = 'triangle';

    // Slight chorus detuning for rich cathedral pipe organ & brass ensemble depth
    oscSaw.frequency.setValueAtTime(freq * 1.0025, startTime);
    oscTri.frequency.setValueAtTime(freq * 0.9975, startTime);

    filter.type = 'lowpass';
    const baseCutoff = isDark ? freq * 2.4 : freq * 4.8;
    filter.frequency.setValueAtTime(baseCutoff * 0.65, startTime);
    filter.frequency.exponentialRampToValueAtTime(baseCutoff, startTime + Math.min(0.16, duration * 0.35));
    filter.frequency.exponentialRampToValueAtTime(baseCutoff * 0.45, startTime + duration);
    filter.Q.setValueAtTime(1.4, startTime);

    noteGain.gain.setValueAtTime(0.0008, startTime);
    noteGain.gain.linearRampToValueAtTime(peakAmp, startTime + Math.min(0.045, duration * 0.2));
    noteGain.gain.setValueAtTime(peakAmp * 0.85, startTime + duration * 0.65);
    noteGain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    oscSaw.connect(filter);
    oscTri.connect(filter);
    filter.connect(noteGain);
    noteGain.connect(destNode);

    oscSaw.start(startTime);
    oscTri.start(startTime);
    oscSaw.stop(startTime + duration + 0.02);
    oscTri.stop(startTime + duration + 0.02);
  }

  // Helper to synthesize a resonant Cathedral Bell / Sanctum Chime strike
  function scheduleCathedralBellStrike(audioCtx, destNode, fundHz, startTime, decaySec, peakAmp, isMinorBell = false) {
    // Authentic church bell partials (hum, prime, tierce [minor or major], quint, nominal, superquint)
    const partials = [
      { ratio: 0.5, amp: 0.35, decayMul: 1.25 },
      { ratio: 1.0, amp: 1.0, decayMul: 1.0 },
      { ratio: isMinorBell ? 1.189 : 1.25, amp: 0.65, decayMul: 0.78 },
      { ratio: 1.5, amp: 0.48, decayMul: 0.65 },
      { ratio: 2.0, amp: 0.72, decayMul: 0.52 },
      { ratio: 2.98, amp: 0.32, decayMul: 0.35 }
    ];

    for (const p of partials) {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fundHz * p.ratio, startTime);

      const pDecay = decaySec * p.decayMul;
      g.gain.setValueAtTime(0.0005, startTime);
      g.gain.linearRampToValueAtTime(peakAmp * p.amp, startTime + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0005, startTime + pDecay);

      osc.connect(g);
      g.connect(destNode);
      osc.start(startTime);
      osc.stop(startTime + pDecay + 0.02);
    }
  }

  /**
   * Triumphant Gothic Cathedral Victory Fanfare (Played when Player wins by Checkmate)
   */
  function playVictorySound() {
    telemetry.victorySoundsPlayed += 1;
    telemetry.lastEvent = 'victory';

    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;

    // Rising Heroic D-Major Fanfare Progression:
    // Step 1 (0.00s): D5 Power Fifth (D3, A3, D4)
    // Step 2 (0.18s): G Major Lift (G3, D4, G4)
    // Step 3 (0.36s): A Major Dominant Herald (A3, E4, A4)
    // Step 4 (0.56s - 2.35s): Grand D-Major Sanctum Resolution (D3, A3, D4, F#4, A4, D5)
    const fanfareSteps = [
      { t: 0.00, dur: 0.22, freqs: [146.83, 220.00, 293.66], amp: 0.11 },
      { t: 0.18, dur: 0.22, freqs: [196.00, 293.66, 392.00], amp: 0.12 },
      { t: 0.36, dur: 0.24, freqs: [220.00, 329.63, 440.00], amp: 0.13 },
      { t: 0.56, dur: 1.75, freqs: [146.83, 220.00, 293.66, 369.99, 440.00, 587.33], amp: 0.105 }
    ];

    for (const step of fanfareSteps) {
      for (const f of step.freqs) {
        scheduleCathedralOrganBrassNote(audioCtx, masterGain, f, now + step.t, step.dur, step.amp, false);
      }
    }

    // Golden Sanctum Chime Bells ringing over the grand resolution chord
    scheduleCathedralBellStrike(audioCtx, masterGain, 587.33, now + 0.56, 1.55, 0.12, false); // D5
    scheduleCathedralBellStrike(audioCtx, masterGain, 739.99, now + 0.78, 1.40, 0.10, false); // F#5
    scheduleCathedralBellStrike(audioCtx, masterGain, 880.00, now + 1.00, 1.65, 0.13, false); // A5
    scheduleCathedralBellStrike(audioCtx, masterGain, 1174.66, now + 1.22, 1.85, 0.14, false); // D6

    // Deep Timpani Kettle-Drum Accents on the initial call and grand resolution
    for (const drumHit of [
      { t: 0.00, startHz: 118, endHz: 52, amp: 0.36 },
      { t: 0.56, startHz: 146, endHz: 62, amp: 0.44 }
    ]) {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(drumHit.startHz, now + drumHit.t);
      osc.frequency.exponentialRampToValueAtTime(drumHit.endHz, now + drumHit.t + 0.32);

      g.gain.setValueAtTime(0.001, now + drumHit.t);
      g.gain.linearRampToValueAtTime(drumHit.amp, now + drumHit.t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, now + drumHit.t + 0.38);

      osc.connect(g);
      g.connect(masterGain);
      osc.start(now + drumHit.t);
      osc.stop(now + drumHit.t + 0.4);
    }
  }

  /**
   * Somber Gothic Cathedral Defeat Dirge & Iron Funeral Bell Toll (Played when Player loses)
   */
  function playDefeatSound() {
    telemetry.defeatSoundsPlayed += 1;
    telemetry.lastEvent = 'defeat';

    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;

    // Descending Dark D-Minor / Phrygian Dirge:
    // Step 1 (0.00s): D Minor (D3, A3, F4)
    // Step 2 (0.42s): Bb Major7 / Eb Phrygian dark descent (Bb2, F3, D4)
    // Step 3 (0.86s - 2.65s): Deep Abyssal D-Minor Cadence (D2, A2, D3, F3, A3)
    const dirgeSteps = [
      { t: 0.00, dur: 0.48, freqs: [146.83, 220.00, 349.23], amp: 0.11 },
      { t: 0.42, dur: 0.50, freqs: [116.54, 174.61, 293.66], amp: 0.115 },
      { t: 0.86, dur: 1.85, freqs: [73.42, 110.00, 146.83, 174.61, 220.00], amp: 0.105 }
    ];

    for (const step of dirgeSteps) {
      for (const f of step.freqs) {
        scheduleCathedralOrganBrassNote(audioCtx, masterGain, f, now + step.t, step.dur, step.amp, true);
      }
    }

    // Mournful Iron Cathedral Funeral Bell Tolls (Minor-third hum-tone church bells)
    scheduleCathedralBellStrike(audioCtx, masterGain, 293.66, now + 0.00, 1.45, 0.15, true); // D4 toll
    scheduleCathedralBellStrike(audioCtx, masterGain, 220.00, now + 0.86, 2.10, 0.18, true); // Low A3 doom toll

    // Sub-Bass Stone Crypt Doom Boom
    const subOsc = audioCtx.createOscillator();
    const subGain = audioCtx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(82, now + 0.86);
    subOsc.frequency.exponentialRampToValueAtTime(31, now + 2.35);

    subGain.gain.setValueAtTime(0.001, now + 0.86);
    subGain.gain.linearRampToValueAtTime(0.42, now + 0.90);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 2.45);

    subOsc.connect(subGain);
    subGain.connect(masterGain);
    subOsc.start(now + 0.86);
    subOsc.stop(now + 2.5);
  }

  /**
   * Unresolved Suspended Cathedral Chime (Played on Stalemate / Draw)
   */
  function playDrawSound() {
    telemetry.drawSoundsPlayed += 1;
    telemetry.lastEvent = 'draw';

    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;
    // Dsus4 suspended chord (D3, G3, A3, D4)
    for (const f of [146.83, 196.00, 220.00, 293.66]) {
      scheduleCathedralOrganBrassNote(audioCtx, masterGain, f, now, 1.25, 0.09, true);
    }
    scheduleCathedralBellStrike(audioCtx, masterGain, 392.00, now + 0.05, 1.35, 0.11, true);
  }

  /**
   * Urgent Dual-Bell Check Warning Chime (Played when a King is placed in Check)
   */
  function playCheckAlertSound() {
    telemetry.checkSoundsPlayed += 1;
    telemetry.lastEvent = 'check';

    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;
    // Tense tritone/fifth sanctum warning bell pair
    scheduleCathedralBellStrike(audioCtx, masterGain, 587.33, now, 0.55, 0.12, true);
    scheduleCathedralBellStrike(audioCtx, masterGain, 440.00, now + 0.14, 0.75, 0.14, true);
  }

  // --------------------------------------------------------------------------
  // 7. Mute / Toggle Controls
  // --------------------------------------------------------------------------
  function setSoundEnabled(enabled) {
    soundEnabled = Boolean(enabled);
    telemetry.enabled = soundEnabled;
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(soundEnabled ? 0.85 : 0.0001, ctx.currentTime, 0.02);
    }
    const btnSound = document.getElementById('btn-sound-toggle');
    if (btnSound) {
      btnSound.textContent = soundEnabled ? 'Sound: On [M]' : 'Sound: Off [M]';
      btnSound.classList.toggle('active', soundEnabled);
    }
    return soundEnabled;
  }

  function toggleSound(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !soundEnabled;
    const res = setSoundEnabled(next);
    if (res) {
      playPieceSelectSound('knight');
    }
    return res;
  }

  return {
    playPieceSelectSound,
    playStoneLandingThud,
    startStoneMoveSound,
    playBattleEngageSound,
    playWeaponSwingSound,
    playWeaponClashSound,
    playStoneShatterSound,
    playKingFallSound,
    playVictorySound,
    playDefeatSound,
    playDrawSound,
    playCheckAlertSound,
    toggleSound,
    setSoundEnabled,
    isSoundEnabled: () => soundEnabled,
    getTelemetry: () => ({ ...telemetry })
  };
}
