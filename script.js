/**
 * GAME KHELBO — Next-Gen Gaming Maintenance & Upgrade Hub
 * Pure Vanilla JavaScript (Zero External Dependencies, Ready for Vercel)
 */

(function () {
  'use strict';

  // =========================================================================
  // 1. CONFIGURATION & STATE
  // =========================================================================
  const CONFIG = {
    countdownHours: 36,
    storageKeys: {
      theme: 'game_khelbo_theme_preference',
      sound: 'game_khelbo_sound_enabled',
      targetDate: 'game_khelbo_maintenance_target',
      subscribers: 'game_khelbo_subscribed_emails',
      highScore: 'game_khelbo_arcade_high_score'
    },
    incidentId: 'GAMEKHELBO-PATCH-2026'
  };

  const state = {
    theme: 'dark',
    soundEnabled: true,
    targetDate: null,
    audioCtx: null,
    game: {
      active: false,
      score: 0,
      highScore: 0,
      wave: 1,
      playerX: 280,
      playerSpeed: 7.5,
      rapidFireUntil: 0,
      lasers: [],
      obstacles: [],
      powerups: [],
      particles: [],
      stars: [],
      keys: { left: false, right: false, shoot: false },
      lastShoot: 0,
      animationFrame: null,
      lastSpawn: 0
    }
  };

  // =========================================================================
  // 2. AUDIO SYNTHESIZER (Web Audio API - No External Audio Assets Required)
  // =========================================================================
  function initAudio() {
    const savedSound = localStorage.getItem(CONFIG.storageKeys.sound);
    state.soundEnabled = savedSound !== null ? savedSound === 'true' : true;
    updateSoundUI();

    const soundBtn = document.getElementById('sound-toggle');
    if (soundBtn) {
      soundBtn.addEventListener('click', () => {
        state.soundEnabled = !state.soundEnabled;
        localStorage.setItem(CONFIG.storageKeys.sound, state.soundEnabled.toString());
        updateSoundUI();
        if (state.soundEnabled) playSynthSound(660, 'sine', 0.08);
      });
    }
  }

  function updateSoundUI() {
    const onIcon = document.getElementById('sound-on-icon');
    const offIcon = document.getElementById('sound-off-icon');
    if (onIcon && offIcon) {
      if (state.soundEnabled) {
        onIcon.classList.remove('hidden');
        offIcon.classList.add('hidden');
      } else {
        onIcon.classList.add('hidden');
        offIcon.classList.remove('hidden');
      }
    }
  }

  function getAudioContext() {
    if (!state.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        state.audioCtx = new AudioContext();
      }
    }
    if (state.audioCtx && state.audioCtx.state === 'suspended') {
      state.audioCtx.resume();
    }
    return state.audioCtx;
  }

  function playSynthSound(freq, type = 'sine', duration = 0.1, gainVal = 0.14) {
    if (!state.soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      gain.gain.setValueAtTime(gainVal, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {
      // Ignore audio autoplay restrictions
    }
  }

  function playLaserSound() {
    if (!state.soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(920, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(130, ctx.currentTime + 0.11);
      gain.gain.setValueAtTime(0.11, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.11);
    } catch (e) {}
  }

  function playExplosionSound() {
    if (!state.soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(32, ctx.currentTime + 0.24);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.24);
    } catch (e) {}
  }

  // =========================================================================
  // 3. THEME CONTROLLER
  // =========================================================================
  function initTheme() {
    const savedTheme = localStorage.getItem(CONFIG.storageKeys.theme);
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

    state.theme = savedTheme || (prefersDark ? 'dark' : 'light');
    applyTheme(state.theme);

    const themeToggleBtn = document.getElementById('theme-toggle');
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', () => {
        state.theme = state.theme === 'dark' ? 'light' : 'dark';
        localStorage.setItem(CONFIG.storageKeys.theme, state.theme);
        applyTheme(state.theme);
        playSynthSound(480, 'sine', 0.08);
      });
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const sunIcon = document.getElementById('sun-icon');
    const moonIcon = document.getElementById('moon-icon');

    if (sunIcon && moonIcon) {
      if (theme === 'dark') {
        sunIcon.classList.remove('hidden');
        moonIcon.classList.add('hidden');
      } else {
        sunIcon.classList.add('hidden');
        moonIcon.classList.remove('hidden');
      }
    }
  }

  // =========================================================================
  // 4. COUNTDOWN ENGINE
  // =========================================================================
  function initCountdown() {
    const savedTarget = localStorage.getItem(CONFIG.storageKeys.targetDate);

    if (savedTarget) {
      state.targetDate = new Date(savedTarget);
      if (isNaN(state.targetDate.getTime()) || state.targetDate.getTime() <= Date.now()) {
        state.targetDate = new Date(Date.now() + CONFIG.countdownHours * 3600 * 1000);
        localStorage.setItem(CONFIG.storageKeys.targetDate, state.targetDate.toISOString());
      }
    } else {
      state.targetDate = new Date(Date.now() + CONFIG.countdownHours * 3600 * 1000);
      localStorage.setItem(CONFIG.storageKeys.targetDate, state.targetDate.toISOString());
    }

    const targetDisplay = document.getElementById('target-date-display');
    if (targetDisplay) {
      targetDisplay.textContent = state.targetDate.toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short'
      });
    }

    updateCountdown();
    setInterval(updateCountdown, 1000);
  }

  function updateCountdown() {
    const now = Date.now();
    const diff = state.targetDate.getTime() - now;

    const daysEl = document.getElementById('days');
    const hoursEl = document.getElementById('hours');
    const minutesEl = document.getElementById('minutes');
    const secondsEl = document.getElementById('seconds');

    if (diff <= 0) {
      if (daysEl) daysEl.textContent = '00';
      if (hoursEl) hoursEl.textContent = '00';
      if (minutesEl) minutesEl.textContent = '00';
      if (secondsEl) secondsEl.textContent = '00';
      return;
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    if (daysEl) daysEl.textContent = String(days).padStart(2, '0');
    if (hoursEl) hoursEl.textContent = String(hours).padStart(2, '0');
    if (minutesEl) minutesEl.textContent = String(minutes).padStart(2, '0');
    if (secondsEl) secondsEl.textContent = String(seconds).padStart(2, '0');
  }

  // =========================================================================
  // 5. INTERACTIVE BACKGROUND CANVAS (Constellation Nodes)
  // =========================================================================
  function initBackgroundCanvas() {
    const canvas = document.getElementById('bg-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const particles = [];
    const particleCount = Math.min(Math.floor((width * height) / 13000), 80);
    const mouse = { x: null, y: null, radius: 150 };

    window.addEventListener('resize', () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    });

    window.addEventListener('mousemove', (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    });

    window.addEventListener('mouseleave', () => {
      mouse.x = null;
      mouse.y = null;
    });

    class Particle {
      constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.85;
        this.vy = (Math.random() - 0.5) * 0.85;
        this.radius = Math.random() * 2 + 1;
      }

      update() {
        this.x += this.vx;
        this.y += this.vy;

        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        if (mouse.x !== null && mouse.y !== null) {
          const dx = mouse.x - this.x;
          const dy = mouse.y - this.y;
          const dist = Math.hypot(dx, dy);
          if (dist < mouse.radius && dist > 0) {
            const force = (mouse.radius - dist) / mouse.radius;
            this.x -= (dx / dist) * force * 3.5;
            this.y -= (dy / dist) * force * 3.5;
          }
        }
      }

      draw() {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? 'rgba(6, 182, 212, 0.65)' : 'rgba(99, 102, 241, 0.45)';
        ctx.fill();
      }
    }

    for (let i = 0; i < particleCount; i++) {
      particles.push(new Particle());
    }

    function animate() {
      ctx.clearRect(0, 0, width, height);

      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const lineColor = isDark ? 'rgba(6, 182, 212,' : 'rgba(99, 102, 241,';

      for (let i = 0; i < particles.length; i++) {
        particles[i].update();
        particles[i].draw();

        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.hypot(dx, dy);

          if (dist < 135) {
            ctx.beginPath();
            ctx.strokeStyle = `${lineColor} ${0.22 * (1 - dist / 135)})`;
            ctx.lineWidth = 0.8;
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }

      requestAnimationFrame(animate);
    }

    animate();
  }

  // =========================================================================
  // 6. TOAST NOTIFICATIONS
  // =========================================================================
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let iconSvg = '';
    if (type === 'success') {
      iconSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#10b981" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    } else {
      iconSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#06b6d4" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>';
    }

    toast.innerHTML = `${iconSvg}<span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 4000);
  }

  // =========================================================================
  // 7. CONFETTI BURST ANIMATION
  // =========================================================================
  function triggerConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const pieces = [];
    const colors = ['#9333ea', '#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899'];

    for (let i = 0; i < 100; i++) {
      pieces.push({
        x: canvas.width / 2,
        y: canvas.height * 0.65,
        w: Math.random() * 8 + 4,
        h: Math.random() * 8 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        vx: (Math.random() - 0.5) * 16,
        vy: (Math.random() - 1) * 14 - 4,
        gravity: 0.35,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 10,
        opacity: 1
      });
    }

    const startTime = Date.now();

    function renderConfetti() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const elapsed = Date.now() - startTime;

      let alive = false;
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.rotation += p.rotationSpeed;
        p.opacity = Math.max(0, 1 - elapsed / 2600);

        if (p.opacity > 0) {
          alive = true;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate((p.rotation * Math.PI) / 180);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = p.opacity;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      });

      if (alive) {
        requestAnimationFrame(renderConfetti);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    requestAnimationFrame(renderConfetti);
  }

  // =========================================================================
  // 8. SUBSCRIPTION FORM HANDLER
  // =========================================================================
  function initSubscriptionForm() {
    const form = document.getElementById('subscribe-form');
    const input = document.getElementById('email-input');
    const messageEl = document.getElementById('form-message');
    const submitBtn = document.getElementById('subscribe-btn');

    if (!form || !input) return;

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = input.value.trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailRegex.test(email)) {
        messageEl.className = 'form-feedback error';
        messageEl.textContent = 'Please enter a valid player email address.';
        playSynthSound(220, 'square', 0.15);
        return;
      }

      let subscribers = [];
      try {
        subscribers = JSON.parse(localStorage.getItem(CONFIG.storageKeys.subscribers) || '[]');
      } catch (err) {
        subscribers = [];
      }

      if (subscribers.includes(email)) {
        messageEl.className = 'form-feedback error';
        messageEl.textContent = 'This email is already registered for GAME KHELBO launch alerts.';
        playSynthSound(300, 'triangle', 0.15);
        return;
      }

      submitBtn.disabled = true;
      submitBtn.querySelector('.btn-text').textContent = 'Registering...';

      setTimeout(() => {
        subscribers.push(email);
        localStorage.setItem(CONFIG.storageKeys.subscribers, JSON.stringify(subscribers));

        submitBtn.disabled = false;
        submitBtn.querySelector('.btn-text').textContent = 'Subscribed!';
        messageEl.className = 'form-feedback success';
        messageEl.textContent = "GG! You're on the VIP list. We'll ping you the second GAME KHELBO servers go live.";
        input.value = '';

        triggerConfetti();
        playSynthSound(784, 'sine', 0.3);
        showToast('Player registered! Launch notification & VIP alert enabled.', 'success');
      }, 600);
    });
  }

  // =========================================================================
  // 9. TABS CONTROLLER
  // =========================================================================
  function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanels = document.querySelectorAll('.tab-panel');

    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-tab');

        tabBtns.forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        tabPanels.forEach((p) => p.classList.remove('active'));

        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        const targetPanel = document.getElementById(targetId);
        if (targetPanel) {
          targetPanel.classList.add('active');
        }
        playSynthSound(520, 'sine', 0.06);
      });
    });
  }

  // =========================================================================
  // 10. GAME KHELBO SERVER CLI TERMINAL WIDGET
  // =========================================================================
  function initTerminal() {
    const input = document.getElementById('terminal-input');
    const body = document.getElementById('terminal-body');
    const quickBtns = document.querySelectorAll('.quick-cmd-btn');
    if (!input || !body) return;

    const commands = {
      help: () => [
        'Available Server Commands:',
        '  about        - Learn about GAME KHELBO & sister concern Udvranto',
        '  status       - View live GAME KHELBO server & matchmaking cluster status',
        '  games        - List featured game modes & arcade arenas being upgraded',
        '  tournaments  - View upcoming Season 3 prize pool & tournament schedule',
        '  ping         - Test live game server latency (Asia-South & Global Edge)',
        '  patch        - Inspect v3.0.0 Arena Engine release notes',
        '  bonus        - Claim maintenance waiting room celebration drop',
        '  clear        - Clear terminal console output'
      ],
      about: () => [
        'ABOUT GAME KHELBO:',
        '  GAME KHELBO is a proud sister concern of Udvranto (https://www.udvranto.com).',
        '  Built for competitive esports, browser arcade entertainment, and low-latency multiplayer.',
        '  Parent Organization: www.udvranto.com'
      ],
      udvranto: () => [
        'UDVRANTO OFFICIAL PORTAL:',
        '  GAME KHELBO is a sister concern of Udvranto.',
        '  Visit: https://www.udvranto.com'
      ],
      status: () => [
        'GAME KHELBO SERVER CLUSTER STATUS:',
        '  ● Matchmaking Engine:   [UPGRADING] - Tickrate 128Hz Rollout',
        '  ● Cloud Save Database:  [SYNCED]    - 100% Player Profiles Backed Up',
        '  ● Anti-Cheat Shield:    [ONLINE]    - Kernel Guard v3.2 Active',
        '  ● Global Game CDN:      [WARMING]   - 88% Edge Nodes Ready'
      ],
      games: () => [
        'GAME KHELBO ARENA CATALOG (v3.0):',
        '  - Battle Royale & Squad Tactical Custom Rooms',
        '  - Instant Browser Arcade (Cyber Striker, Speed Drift, Neon Chess, Ludo Pro)',
        '  - Live Ranked 1v1 & Clan Leaderboards',
        '  - Daily Instant Play Challenges & Reward Drops'
      ],
      tournaments: () => [
        'UPCOMING SEASON 3 TOURNAMENTS:',
        '  - GAME KHELBO Champions Cup   | Starts Immediately Post-Upgrade',
        '  - Friday Night Arcade Blitz   | Weekly Instant-Play Leaderboards',
        '  - Squad Showdown Series       | Registration Opens at 100% Completion'
      ],
      ping: () => [
        `PING arena.gamekhelbo.com: 64 bytes - icmp_seq=1 time=${Math.floor(Math.random() * 9 + 11)}ms [Ultra-Low Latency]`
      ],
      patch: () => [
        'PATCH v3.0.0 HIGHLIGHTS:',
        '  + 3x faster browser game loading via WebGL2 & Edge caching',
        '  + Real-time tournament brackets & instant squad invites',
        '  + Upgraded mobile touch controls & cross-device cloud saves'
      ],
      bonus: () => {
        triggerConfetti();
        showToast('GG! Maintenance Arcade Booster Activated!', 'success');
        return [
          '★ BONUS UNLOCKED: Season 3 Early-Bird Supporter Flair activated!',
          '  Jump into the "Play While You Wait" tab to test your high score!'
        ];
      }
    };

    function executeCommand(rawCmd) {
      const trimmed = rawCmd.trim();
      if (!trimmed) return;

      printTerminalLine(`player@gamekhelbo:~$ ${trimmed}`, 'cmd-highlight');
      playSynthSound(650, 'sine', 0.05);

      const cmd = trimmed.toLowerCase();

      if (cmd === 'clear') {
        body.innerHTML = '';
        return;
      }

      if (commands[cmd]) {
        const lines = commands[cmd]();
        lines.forEach((l) => printTerminalLine(l));
      } else {
        printTerminalLine(`Unknown command: '${trimmed}'. Type 'help' to see available commands.`, 'output-dim');
      }
    }

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const rawCmd = input.value;
        input.value = '';
        executeCommand(rawCmd);
      }
    });

    quickBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const cmd = btn.getAttribute('data-cmd');
        if (cmd) executeCommand(cmd);
      });
    });

    function printTerminalLine(text, customClass = '') {
      const line = document.createElement('div');
      line.className = `term-line ${customClass}`;
      line.textContent = text;
      body.appendChild(line);
      body.scrollTop = body.scrollHeight;
    }
  }

  // =========================================================================
  // 11. ENHANCED MINI GAME (GAME KHELBO: CYBER STRIKER ARCADE)
  // =========================================================================
  function initMiniGame() {
    const canvas = document.getElementById('mini-game-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const startBtn = document.getElementById('game-start-btn');
    const overlay = document.getElementById('game-overlay');
    const overlayTitle = document.getElementById('game-overlay-title');
    const overlayMsg = document.getElementById('game-overlay-msg');
    const scoreDisplay = document.getElementById('game-score');
    const highScoreDisplay = document.getElementById('game-high-score');

    const touchLeft = document.getElementById('btn-left');
    const touchRight = document.getElementById('btn-right');
    const touchShoot = document.getElementById('btn-shoot');

    state.game.highScore = parseInt(localStorage.getItem(CONFIG.storageKeys.highScore) || '0', 10);
    if (highScoreDisplay) highScoreDisplay.textContent = state.game.highScore;

    // Create starfield for arcade depth
    for (let i = 0; i < 45; i++) {
      state.game.stars.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        size: Math.random() * 1.8 + 0.5,
        speed: Math.random() * 1.2 + 0.4
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        state.game.keys.left = true;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        state.game.keys.right = true;
      }
      if (e.key === ' ' || e.key === 'Spacebar') {
        if (state.game.active && document.activeElement?.tagName !== 'INPUT') {
          e.preventDefault();
          shootLaser();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        state.game.keys.left = false;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        state.game.keys.right = false;
      }
    });

    if (touchLeft && touchRight && touchShoot) {
      touchLeft.addEventListener('touchstart', (e) => { e.preventDefault(); state.game.keys.left = true; });
      touchLeft.addEventListener('touchend', (e) => { e.preventDefault(); state.game.keys.left = false; });
      touchRight.addEventListener('touchstart', (e) => { e.preventDefault(); state.game.keys.right = true; });
      touchRight.addEventListener('touchend', (e) => { e.preventDefault(); state.game.keys.right = false; });
      touchShoot.addEventListener('touchstart', (e) => { e.preventDefault(); shootLaser(); });

      touchLeft.addEventListener('mousedown', () => { state.game.keys.left = true; });
      touchLeft.addEventListener('mouseup', () => { state.game.keys.left = false; });
      touchLeft.addEventListener('mouseleave', () => { state.game.keys.left = false; });
      touchRight.addEventListener('mousedown', () => { state.game.keys.right = true; });
      touchRight.addEventListener('mouseup', () => { state.game.keys.right = false; });
      touchRight.addEventListener('mouseleave', () => { state.game.keys.right = false; });
      touchShoot.addEventListener('click', () => { shootLaser(); });
    }

    function shootLaser() {
      if (!state.game.active) return;
      const now = Date.now();
      const cooldown = now < state.game.rapidFireUntil ? 110 : 175;
      if (now - state.game.lastShoot < cooldown) return;
      state.game.lastShoot = now;

      if (now < state.game.rapidFireUntil) {
        // Dual blaster mode!
        state.game.lasers.push(
          { x: state.game.playerX - 10, y: canvas.height - 40, speed: 9.5, color: '#f59e0b' },
          { x: state.game.playerX + 10, y: canvas.height - 40, speed: 9.5, color: '#f59e0b' }
        );
      } else {
        state.game.lasers.push({
          x: state.game.playerX,
          y: canvas.height - 40,
          speed: 9,
          color: '#06b6d4'
        });
      }
      playLaserSound();
    }

    if (startBtn) {
      startBtn.addEventListener('click', startGame);
    }

    function startGame() {
      state.game.active = true;
      state.game.score = 0;
      state.game.wave = 1;
      state.game.playerX = canvas.width / 2;
      state.game.rapidFireUntil = 0;
      state.game.lasers = [];
      state.game.obstacles = [];
      state.game.powerups = [];
      state.game.particles = [];
      state.game.lastSpawn = Date.now();
      overlay.style.display = 'none';

      if (scoreDisplay) scoreDisplay.textContent = '0';
      playSynthSound(587, 'sine', 0.2);
      gameLoop();
    }

    function createExplosion(x, y, color) {
      for (let i = 0; i < 15; i++) {
        state.game.particles.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 6.5,
          vy: (Math.random() - 0.5) * 6.5,
          radius: Math.random() * 3.2 + 1,
          color,
          alpha: 1
        });
      }
      playExplosionSound();
    }

    function endGame() {
      state.game.active = false;
      cancelAnimationFrame(state.game.animationFrame);

      if (state.game.score > state.game.highScore) {
        state.game.highScore = state.game.score;
        localStorage.setItem(CONFIG.storageKeys.highScore, state.game.highScore.toString());
        if (highScoreDisplay) highScoreDisplay.textContent = state.game.highScore;
        overlayTitle.textContent = '🏆 New GAME KHELBO Record!';
        triggerConfetti();
      } else {
        overlayTitle.textContent = 'Arena Overrun!';
      }

      overlayMsg.textContent = `GG! You defended the GAME KHELBO core with ${state.game.score} points.`;
      startBtn.textContent = 'Play Again';
      overlay.style.display = 'flex';
      playSynthSound(150, 'sawtooth', 0.35);
    }

    function gameLoop() {
      if (!state.game.active) return;

      if (state.game.keys.left && state.game.playerX > 22) {
        state.game.playerX -= state.game.playerSpeed;
      }
      if (state.game.keys.right && state.game.playerX < canvas.width - 22) {
        state.game.playerX += state.game.playerSpeed;
      }

      const now = Date.now();
      state.game.wave = Math.floor(state.game.score / 25) + 1;
      const spawnRate = Math.max(280, 840 - state.game.score * 7);

      if (now - state.game.lastSpawn > spawnRate) {
        state.game.obstacles.push({
          x: Math.random() * (canvas.width - 44) + 22,
          y: -16,
          radius: Math.random() * 8 + 10,
          speed: Math.random() * 1.8 + 2.1 + state.game.score * 0.035,
          color: Math.random() > 0.45 ? '#ec4899' : '#06b6d4'
        });

        // Occasional Dual-Blaster Power-Up Drop
        if (Math.random() < 0.12 && state.game.powerups.length === 0) {
          state.game.powerups.push({
            x: Math.random() * (canvas.width - 50) + 25,
            y: -15,
            radius: 9,
            speed: 2.3
          });
        }

        state.game.lastSpawn = now;
      }

      // Draw Arena Background
      ctx.fillStyle = '#040711';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle Grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }

      // Starfield
      ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
      state.game.stars.forEach((s) => {
        s.y += s.speed;
        if (s.y > canvas.height) {
          s.y = 0;
          s.x = Math.random() * canvas.width;
        }
        ctx.fillRect(s.x, s.y, s.size, s.size);
      });

      // Wave HUD badge inside canvas
      ctx.fillStyle = 'rgba(6, 182, 212, 0.7)';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText(`WAVE ${state.game.wave}`, 12, 20);
      if (now < state.game.rapidFireUntil) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillText('⚡ DUAL BLASTER ACTIVE', canvas.width - 160, 20);
      }

      // Update & Draw Lasers
      for (let l = state.game.lasers.length - 1; l >= 0; l--) {
        const laser = state.game.lasers[l];
        laser.y -= laser.speed;

        ctx.save();
        ctx.fillStyle = laser.color || '#06b6d4';
        ctx.shadowColor = laser.color || '#06b6d4';
        ctx.shadowBlur = 10;
        ctx.fillRect(laser.x - 2, laser.y, 4, 13);
        ctx.restore();

        if (laser.y < -15) {
          state.game.lasers.splice(l, 1);
        }
      }

      // Draw Player Ship
      const px = state.game.playerX;
      const py = canvas.height - 30;

      ctx.save();
      ctx.fillStyle = now < state.game.rapidFireUntil ? '#f59e0b' : '#9333ea';
      ctx.shadowColor = '#06b6d4';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(px, py - 15);
      ctx.lineTo(px - 15, py + 12);
      ctx.lineTo(px + 15, py + 12);
      ctx.closePath();
      ctx.fill();

      // Thruster flame
      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.moveTo(px - 5, py + 13);
      ctx.lineTo(px, py + 22 + Math.random() * 6);
      ctx.lineTo(px + 5, py + 13);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Update & Draw Powerups
      for (let u = state.game.powerups.length - 1; u >= 0; u--) {
        const pwr = state.game.powerups[u];
        pwr.y += pwr.speed;

        ctx.save();
        ctx.fillStyle = '#f59e0b';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(pwr.x, pwr.y, pwr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const distPlayer = Math.hypot(pwr.x - px, pwr.y - py);
        if (distPlayer < pwr.radius + 14) {
          state.game.rapidFireUntil = Date.now() + 6000;
          state.game.powerups.splice(u, 1);
          playSynthSound(880, 'sine', 0.18);
          continue;
        }

        if (pwr.y > canvas.height + 20) {
          state.game.powerups.splice(u, 1);
        }
      }

      // Update & Draw Obstacles
      for (let i = state.game.obstacles.length - 1; i >= 0; i--) {
        const obs = state.game.obstacles[i];
        obs.y += obs.speed;

        ctx.save();
        ctx.fillStyle = obs.color;
        ctx.shadowColor = obs.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        let hitByLaser = false;
        for (let l = state.game.lasers.length - 1; l >= 0; l--) {
          const laser = state.game.lasers[l];
          const distLaser = Math.hypot(obs.x - laser.x, obs.y - laser.y);
          if (distLaser < obs.radius + 6) {
            createExplosion(obs.x, obs.y, obs.color);
            state.game.obstacles.splice(i, 1);
            state.game.lasers.splice(l, 1);
            state.game.score += 2;
            if (scoreDisplay) scoreDisplay.textContent = state.game.score;
            hitByLaser = true;
            break;
          }
        }

        if (!hitByLaser && state.game.obstacles[i]) {
          const distPlayer = Math.hypot(obs.x - px, obs.y - py);
          if (distPlayer < obs.radius + 12) {
            createExplosion(px, py, '#ec4899');
            endGame();
            return;
          }

          if (obs.y > canvas.height + 25) {
            state.game.obstacles.splice(i, 1);
            state.game.score += 1;
            if (scoreDisplay) scoreDisplay.textContent = state.game.score;
          }
        }
      }

      // Explosion Particles
      for (let p = state.game.particles.length - 1; p >= 0; p--) {
        const part = state.game.particles[p];
        part.x += part.vx;
        part.y += part.vy;
        part.alpha -= 0.035;

        if (part.alpha <= 0) {
          state.game.particles.splice(p, 1);
        } else {
          ctx.save();
          ctx.globalAlpha = part.alpha;
          ctx.fillStyle = part.color;
          ctx.beginPath();
          ctx.arc(part.x, part.y, part.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      state.game.animationFrame = requestAnimationFrame(gameLoop);
    }
  }

  // =========================================================================
  // 12. INCIDENT REFERENCE & COPY TO CLIPBOARD
  // =========================================================================
  function initIncidentCopy() {
    const copyBtn = document.getElementById('copy-ref-btn');
    const incidentCode = document.getElementById('incident-id');

    if (copyBtn && incidentCode) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(incidentCode.textContent.trim());
          showToast('Incident Reference ID copied to clipboard.', 'success');
          playSynthSound(680, 'sine', 0.08);
        } catch (err) {
          const tempInput = document.createElement('input');
          tempInput.value = incidentCode.textContent.trim();
          document.body.appendChild(tempInput);
          tempInput.select();
          document.execCommand('copy');
          document.body.removeChild(tempInput);
          showToast('Incident Reference ID copied.', 'success');
        }
      });
    }
  }

  // =========================================================================
  // 13. FOOTER YEAR
  // =========================================================================
  function initFooter() {
    const yearEl = document.getElementById('current-year');
    if (yearEl) {
      yearEl.textContent = new Date().getFullYear().toString();
    }
  }

  // =========================================================================
  // 14. INITIALIZE ALL ENGINES
  // =========================================================================
  document.addEventListener('DOMContentLoaded', () => {
    initAudio();
    initTheme();
    initCountdown();
    initBackgroundCanvas();
    initSubscriptionForm();
    initTabs();
    initTerminal();
    initMiniGame();
    initIncidentCopy();
    initFooter();
  });
})();
