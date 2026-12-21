(function () {
  const { CHAPTERS, LEVELS, getChapterForLevel, createStorage, createEngine, createAudio, createRenderer } =
    window.LevelHard;

  const storage = createStorage();
  const audio = createAudio();
  const canvas = document.getElementById('game-canvas');
  const renderer = createRenderer(canvas);
  const engine = createEngine(null, {
    onEvent: (eventName) => {
      audio.handleEvent(eventName);
      if (eventName === 'clear') {
        handleLevelClear();
      }
    },
  });

  // DOM references
  const menuScreen = document.getElementById('menu-screen');
  const gameScreen = document.getElementById('game-screen');
  const storageNotice = document.getElementById('storage-notice');
  const clearedReadout = document.getElementById('cleared-readout');
  const campaignBadge = document.getElementById('campaign-badge');
  const playPrimaryBtn = document.getElementById('play-primary-btn');
  const chapterTabsEl = document.getElementById('chapter-tabs');
  const chapterHeadingEl = document.getElementById('chapter-heading');
  const chapterDescEl = document.getElementById('chapter-desc');
  const levelGridEl = document.getElementById('level-grid');

  const menuMuteBtn = document.getElementById('menu-mute-btn');
  const gameMuteBtn = document.getElementById('game-mute-btn');
  const pauseMuteBtn = document.getElementById('pause-mute-btn');
  const gamePauseBtn = document.getElementById('game-pause-btn');

  const pauseOverlay = document.getElementById('pause-overlay');
  const pauseLevelLabel = document.getElementById('pause-level-label');
  const resumeBtn = document.getElementById('resume-btn');
  const restartBtn = document.getElementById('restart-btn');
  const backMenuBtn = document.getElementById('back-menu-btn');

  const completeOverlay = document.getElementById('complete-overlay');
  const replay100Btn = document.getElementById('replay-100-btn');
  const completeMenuBtn = document.getElementById('complete-menu-btn');

  const hudLevelEl = document.getElementById('hud-level');
  const hudDeathsEl = document.getElementById('hud-deaths');
  const hudTimeEl = document.getElementById('hud-time');
  const touchLeftBtn = document.getElementById('touch-left-btn');
  const touchRightBtn = document.getElementById('touch-right-btn');
  const touchJumpBtn = document.getElementById('touch-jump-btn');
  let lastHudLevel = '';
  let lastHudDeaths = '';
  let lastHudTime = '';

  let view = 'menu'; // 'menu' | 'game'
  let selectedChapterIdx = 0;
  let currentLevelId = 1;
  let clearTransitionTimer = null;
  let rafId = null;
  let lastFrameTime = null;

  // Track individual movement keys and touch controls so releasing one doesn't kill another
  const heldKeys = new Set();
  const heldTouch = new Set();

  function syncMuteUI() {
    const muted = audio.isMuted();
    const label = muted ? 'Sound: Off' : 'Sound: On';
    [menuMuteBtn, gameMuteBtn, pauseMuteBtn].forEach((btn) => {
      if (!btn) return;
      btn.textContent = label;
      btn.setAttribute('aria-pressed', String(muted));
    });
  }

  function toggleMute() {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
    syncMuteUI();
  }

  function syncInputFromKeys() {
    const left = heldKeys.has('ArrowLeft') || heldKeys.has('KeyA') || heldTouch.has('left');
    const right = heldKeys.has('ArrowRight') || heldKeys.has('KeyD') || heldTouch.has('right');
    const jump = heldKeys.has('Space') || heldKeys.has('KeyW') || heldKeys.has('ArrowUp') || heldTouch.has('jump');
    engine.setInput({ left, right, jump });
  }

  function clearHeldKeys() {
    heldKeys.clear();
    heldTouch.clear();
    [touchLeftBtn, touchRightBtn, touchJumpBtn].forEach((btn) => {
      if (btn) btn.classList.remove('is-pressed');
    });
    engine.clearInputs();
  }

  function bindTouchButton(btn, control) {
    if (!btn) return;
    const press = (ev) => {
      ev.preventDefault();
      audio.unlock();
      if (typeof btn.setPointerCapture === 'function') {
        try { btn.setPointerCapture(ev.pointerId); } catch (_) {}
      }
      heldTouch.add(control);
      btn.classList.add('is-pressed');
      if (engine.state.status === 'playing' || engine.state.status === 'dying') {
        syncInputFromKeys();
      }
    };
    const release = (ev) => {
      if (!heldTouch.has(control)) return;
      ev.preventDefault();
      heldTouch.delete(control);
      btn.classList.remove('is-pressed');
      syncInputFromKeys();
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
  }

  function renderMenu() {
    const prog = storage.getState();
    const cleared = storage.clearedCount();
    clearedReadout.textContent = `${cleared} OF 100 CLEARED`;
    campaignBadge.hidden = !prog.campaignComplete;

    if (prog.sessionOnly && prog.notice) {
      storageNotice.textContent = prog.notice;
      storageNotice.hidden = false;
    } else {
      storageNotice.hidden = true;
    }

    const continueLevel = prog.highestUnlocked;
    const padded = String(continueLevel).padStart(2, '0');
    playPrimaryBtn.textContent =
      continueLevel === 1 && !prog.campaignComplete
        ? 'Play Level 01'
        : `Continue — Level ${padded}`;

    // Chapter tabs
    chapterTabsEl.innerHTML = '';
    CHAPTERS.forEach((ch) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'chapter-tab' + (ch.index === selectedChapterIdx ? ' is-active' : '');
      btn.setAttribute('aria-selected', String(ch.index === selectedChapterIdx));
      btn.innerHTML = `<span class="chapter-tab-num">${ch.code} &middot; ${String(ch.range[0]).padStart(2, '0')}-${String(ch.range[1]).padStart(2, '0')}</span><span class="chapter-tab-name">${ch.name}</span>`;
      btn.addEventListener('click', () => {
        selectedChapterIdx = ch.index;
        renderMenu();
      });
      chapterTabsEl.appendChild(btn);
    });

    // Level grid for selected chapter
    const activeChapter = CHAPTERS[selectedChapterIdx];
    chapterHeadingEl.textContent = `${activeChapter.code} / ${activeChapter.name.toUpperCase()}`;
    chapterDescEl.textContent = activeChapter.description;

    levelGridEl.innerHTML = '';
    for (let id = activeChapter.range[0]; id <= activeChapter.range[1]; id++) {
      const unlocked = storage.isUnlocked(id);
      const isCleared = storage.isCleared(id);
      const isCurrent = unlocked && !prog.campaignComplete && id === prog.highestUnlocked;

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'level-tile';
      if (isCleared) tile.classList.add('is-cleared');
      if (isCurrent) tile.classList.add('is-current');
      if (unlocked) {
        tile.classList.add('is-unlocked');
      } else {
        tile.classList.add('is-locked');
        tile.setAttribute('aria-disabled', 'true');
        tile.tabIndex = -1;
      }

      const icon = isCleared ? '✓' : isCurrent ? '▶' : unlocked ? '' : '🔒';
      tile.setAttribute(
        'aria-label',
        unlocked ? `Level ${id}${isCleared ? ', cleared' : isCurrent ? ', current' : ''}` : `Level ${id}, locked`
      );
      tile.innerHTML = `<span class="level-tile-icon" aria-hidden="true">${icon}</span><span>${String(id).padStart(2, '0')}</span>`;

      const attemptOpen = (ev) => {
        if (!storage.isUnlocked(id)) {
          ev.preventDefault();
          ev.stopPropagation();
          return;
        }
        startLevel(id);
      };

      tile.addEventListener('click', attemptOpen);
      tile.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          if (!storage.isUnlocked(id)) {
            ev.preventDefault();
            ev.stopPropagation();
          }
        }
      });

      levelGridEl.appendChild(tile);
    }
  }

  function showMenu() {
    if (clearTransitionTimer) {
      clearTimeout(clearTransitionTimer);
      clearTransitionTimer = null;
    }
    clearHeldKeys();
    stopLoop();
    view = 'menu';
    menuScreen.hidden = false;
    gameScreen.hidden = true;
    pauseOverlay.hidden = true;
    completeOverlay.hidden = true;
    selectedChapterIdx = getChapterForLevel(storage.getState().highestUnlocked).index;
    renderMenu();
  }

  function startLevel(levelId) {
    if (!storage.isUnlocked(levelId)) return;
    if (clearTransitionTimer) {
      clearTimeout(clearTransitionTimer);
      clearTransitionTimer = null;
    }
    audio.unlock();
    currentLevelId = levelId;
    selectedChapterIdx = getChapterForLevel(levelId).index;
    clearHeldKeys();

    const lvl = LEVELS[levelId - 1];
    engine.enterLevel(lvl);

    view = 'game';
    menuScreen.hidden = true;
    gameScreen.hidden = false;
    pauseOverlay.hidden = true;
    completeOverlay.hidden = true;
    renderer.resize();
    renderFrame();
    startLoop();
  }

  function handleLevelClear() {
    storage.recordClear(currentLevelId);
    if (currentLevelId >= 100) {
      clearTransitionTimer = setTimeout(() => {
        clearTransitionTimer = null;
        if (view === 'game') {
          clearHeldKeys();
          stopLoop();
          completeOverlay.hidden = false;
          replay100Btn.focus();
        }
      }, 420);
    } else {
      const nextId = currentLevelId + 1;
      clearTransitionTimer = setTimeout(() => {
        clearTransitionTimer = null;
        if (view === 'game') {
          startLevel(nextId);
        }
      }, 420);
    }
  }

  function syncPauseOverlay() {
    const paused = engine.state.status === 'paused';
    pauseOverlay.hidden = !paused;
    gamePauseBtn.textContent = paused ? 'Resume (Esc)' : 'Pause (Esc)';
    if (paused) {
      stopLoop();
      const ch = getChapterForLevel(currentLevelId);
      pauseLevelLabel.textContent = `${String(currentLevelId).padStart(2, '0')} / ${ch.name.toUpperCase()}`;
      resumeBtn.focus();
    } else if (view === 'game' && completeOverlay.hidden) {
      startLoop();
    }
  }

  function renderFrame() {
    if (view !== 'game') return;
    const ch = getChapterForLevel(currentLevelId);
    renderer.render(engine, ch);

    const lvlText = `${String(currentLevelId).padStart(2, '0')} / ${ch.name.toUpperCase()}`;
    const deathsText = String(engine.state.deaths).padStart(2, '0');
    const timeText = `${engine.getAttemptTimeSec().toFixed(2).padStart(5, '0')} s`;
    if (lvlText !== lastHudLevel) {
      hudLevelEl.textContent = lvlText;
      lastHudLevel = lvlText;
    }
    if (deathsText !== lastHudDeaths) {
      hudDeathsEl.textContent = deathsText;
      lastHudDeaths = deathsText;
    }
    if (timeText !== lastHudTime) {
      hudTimeEl.textContent = timeText;
      lastHudTime = timeText;
    }
  }

  function startLoop() {
    if (rafId !== null) return;
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function loop(now) {
    if (view !== 'game' || engine.state.status === 'paused') {
      rafId = null;
      return;
    }
    if (lastFrameTime === null) lastFrameTime = now;
    const dt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;

    engine.stepFrame(dt);
    renderFrame();
    rafId = requestAnimationFrame(loop);
  }

  // Event listeners
  const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyR', 'Escape']);

  window.addEventListener('keydown', (ev) => {
    if (view !== 'game') return;

    const modalOpen = !pauseOverlay.hidden || !completeOverlay.hidden;
    if (modalOpen) {
      if (ev.code === 'Escape' && !ev.repeat) {
        ev.preventDefault();
        if (!completeOverlay.hidden) {
          showMenu();
        } else {
          engine.togglePause();
          syncPauseOverlay();
        }
      } else if (ev.code === 'KeyR' && !ev.repeat && completeOverlay.hidden) {
        ev.preventDefault();
        engine.restartByKey();
        syncPauseOverlay();
        renderFrame();
      }
      return;
    }

    if (GAME_KEYS.has(ev.code)) {
      ev.preventDefault();
    }
    audio.unlock();

    if (ev.code === 'Escape' && !ev.repeat) {
      engine.togglePause();
      syncPauseOverlay();
      return;
    }

    if (ev.code === 'KeyR' && !ev.repeat) {
      engine.restartByKey();
      renderFrame();
      return;
    }

    if (ev.code === 'ArrowLeft' || ev.code === 'KeyA' || ev.code === 'ArrowRight' || ev.code === 'KeyD' || ev.code === 'Space' || ev.code === 'KeyW' || ev.code === 'ArrowUp') {
      heldKeys.add(ev.code);
      if (engine.state.status === 'playing' || engine.state.status === 'dying') {
        syncInputFromKeys();
      }
    }
  });

  window.addEventListener('keyup', (ev) => {
    if (heldKeys.has(ev.code)) {
      heldKeys.delete(ev.code);
      syncInputFromKeys();
    }
  });

  // FR-09: Losing focus pauses play and clears held movement keys
  window.addEventListener('blur', () => {
    clearHeldKeys();
    if (view === 'game' && (engine.state.status === 'playing' || engine.state.status === 'dying')) {
      engine.pause(true);
      syncPauseOverlay();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && view === 'game' && (engine.state.status === 'playing' || engine.state.status === 'dying')) {
      clearHeldKeys();
      engine.pause(true);
      syncPauseOverlay();
    }
  });

  playPrimaryBtn.addEventListener('click', () => {
    startLevel(storage.getState().highestUnlocked);
  });
  menuMuteBtn.addEventListener('click', toggleMute);
  gameMuteBtn.addEventListener('click', toggleMute);
  pauseMuteBtn.addEventListener('click', toggleMute);
  gamePauseBtn.addEventListener('click', () => {
    engine.togglePause();
    syncPauseOverlay();
  });
  resumeBtn.addEventListener('click', () => {
    engine.resume();
    syncPauseOverlay();
  });
  restartBtn.addEventListener('click', () => {
    engine.restartByKey();
    syncPauseOverlay();
    renderFrame();
  });
  backMenuBtn.addEventListener('click', showMenu);
  replay100Btn.addEventListener('click', () => startLevel(100));
  completeMenuBtn.addEventListener('click', showMenu);
  bindTouchButton(touchLeftBtn, 'left');
  bindTouchButton(touchRightBtn, 'right');
  bindTouchButton(touchJumpBtn, 'jump');

  // Boot
  storage.load();
  syncMuteUI();
  selectedChapterIdx = getChapterForLevel(storage.getState().highestUnlocked).index;
  renderMenu();

  window.addEventListener('resize', () => {
    if (view === 'game') {
      renderer.resize();
      renderFrame();
    }
  });

  window.addEventListener('beforeunload', stopLoop);
})();
