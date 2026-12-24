// ---------------------------------------------------------------------------
// GAME KHELBO PORTAL HOMEPAGE CONTROLLER (CrazyGames-Style Multi-Game 3D Portal)
// Game #1: Desk Racer
// Game #2: Wizard Chess 3D & Game #3: Chor Dakat Police Babu
// Game #4: BuildCity & Game #5: Dune Rover
// ---------------------------------------------------------------------------
const bootedGames = new Set();
let deskRacerMode = null;

function showGameMessage(stage, text, role, canReload = false) {
  const panel = document.createElement('div');
  panel.className = 'game-message';
  panel.setAttribute('role', role);
  const message = document.createElement('p');
  message.textContent = text;
  panel.append(message);
  const addButton = (label, onClick) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gk-back-home-btn';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    panel.append(btn);
  };
  if (canReload) addButton('RELOAD', () => window.location.reload());
  addButton('HOME', () => navigateTo(''));
  stage.append(panel);
  return panel;
}

// Downloads a game's code the first time it is opened, then starts it.
async function bootGame(game, load, start) {
  bootedGames.add(game);
  const stage = document.getElementById(`${game}-stage`);
  const loadingPanel = showGameMessage(stage, 'Loading game…', 'status');
  try {
    const gameModule = await load();
    loadingPanel.remove();
    // The player left during the download, so start it next time instead.
    if (document.body.dataset.activeGame !== game) {
      bootedGames.delete(game);
      return;
    }
    await start(gameModule);
    // The player left while the game was initializing; pause it immediately.
    if (document.body.dataset.activeGame !== game) {
      GAMES[game].control()?.onExitToHome();
    }
  } catch (err) {
    loadingPanel.remove();
    console.error(`Failed to start ${game}:`, err);
    // A failed start can leave a game half set up, so offer a reload instead of retrying in place.
    showGameMessage(
      stage,
      'This game could not start. Check your connection and that your browser supports WebGL 2, then reload.',
      'alert',
      true
    );
  }
}

const GAMES = {
  'desk-racer': {
    link: ['play', '1'],
    control: () => window.__deskRacerControl,
    load: () => import('./deskRacer.js'),
    start: async ({ initDeskRacer }) => {
      await initDeskRacer();
      if (document.body.dataset.activeGame !== 'desk-racer') return;
      if (window.__deskRacerControl && deskRacerMode) {
        window.__deskRacerControl.onEnterGame(deskRacerMode);
      }
    },
  },
  'wizard-chess': {
    link: ['game', 'chess'],
    control: () => window.__wizardChessControl,
    load: () => import('./chess/wizardChessEngine.js'),
    start: ({ initWizardChess }) => initWizardChess(),
  },
  'chor-dakat': {
    link: ['game', 'chordakat'],
    control: () => window.__chorDakatControl,
    load: () => import('./chordakat/ChorDakatApp.tsx'),
    start: ({ mountChorDakatGame }) => {
      const mountRoot = document.getElementById('chor-dakat-react-root');
      if (mountRoot) mountChorDakatGame(mountRoot, () => navigateTo(''));
    },
  },
  buildcity: frameGame('buildcity', 'buildcity'),
  'dune-rover': frameGame('dune-rover', 'dunerover'),
  pathfinder: frameGame('pathfinder', 'pathfinder'),
  'hoppers-hollow': frameGame('hoppers-hollow', 'hoppershollow'),
  'moto-rush': frameGame('moto-rush', 'motorush'),
  'level-hard': frameGame('level-hard', 'levelhard'),
  'ring-rush': frameGame('ring-rush', 'ringrush'),
  slingtails: frameGame('slingtails', 'slingtails'),
};

// BuildCity and Dune Rover are separate static pages (public/<id>) shown in a frame.
// shortcut: leaving unloads the frame to stop its sound and loop, so an unsaved run restarts; keep it alive if a game gets pause.
function frameGame(id, query) {
  const page = `/${id}/index.html`;
  const control = {
    onEnterGame: () => {
      const frame = document.getElementById(`${id}-frame`);
      if (frame && !frame.src.includes(`/${id}/`)) {
        frame.src = page;
        frame.addEventListener('load', () => frame.focus(), { once: true }); // keyboard controls need focus inside the frame
      }
    },
    onExitToHome: () => {
      const frame = document.getElementById(`${id}-frame`);
      if (frame?.src.includes(`/${id}/`)) frame.src = 'about:blank';
    },
  };
  return { link: ['game', query], control: () => control, load: async () => ({}), start: () => control.onEnterGame() };
}

// Shows one game, or the home page when game is ''. Other games are paused.
function showGame(game, mode = null) {
  for (const [id, { control }] of Object.entries(GAMES)) {
    if (id !== game) control()?.onExitToHome();
    document.getElementById(`${id}-stage`)?.classList.toggle('hidden', id !== game);
  }
  document.getElementById('portal-home-view')?.classList.toggle('hidden', Boolean(game));
  document.body.classList.toggle('in-game-mode', Boolean(game));
  document.body.classList.remove('cinematic-ui-hidden');
  document.body.dataset.activeGame = game;
  if (!game) return;

  if (game === 'desk-racer') deskRacerMode = mode;
  const { load, start, control } = GAMES[game];
  if (!bootedGames.has(game)) bootGame(game, load, start);
  else control()?.onEnterGame(mode);
}

function setupWizardChessMobileSheet() {
  const btnMobileControls = document.getElementById('btn-mobile-controls');
  const mobileSheetBackdrop = document.getElementById('mobile-sheet-backdrop');
  const hudRight = document.querySelector('#wizard-chess-stage #hud-right');
  const btnMobileSheetClose = document.getElementById('btn-mobile-sheet-close');
  const mobileSheetHandleWrap = document.getElementById('mobile-sheet-handle-wrap');
  const btnMobileShowUI = document.getElementById('btn-mobile-show-ui');

  function setMobileSheetOpen(open) {
    const isOpen = Boolean(open);
    if (btnMobileControls) {
      btnMobileControls.classList.toggle('active', isOpen);
      btnMobileControls.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      btnMobileControls.textContent = isOpen ? 'Close' : 'Controls';
    }
    if (mobileSheetBackdrop) {
      mobileSheetBackdrop.classList.toggle('open', isOpen);
    }
    if (hudRight) {
      hudRight.classList.toggle('mobile-sheet-open', isOpen);
    }
  }

  if (btnMobileControls) {
    btnMobileControls.addEventListener('click', (e) => {
      e.stopPropagation();
      const currentlyOpen = hudRight && hudRight.classList.contains('mobile-sheet-open');
      setMobileSheetOpen(!currentlyOpen);
    });
  }
  if (mobileSheetBackdrop) {
    mobileSheetBackdrop.addEventListener('click', (e) => {
      e.stopPropagation();
      setMobileSheetOpen(false);
    });
  }
  if (btnMobileSheetClose) {
    btnMobileSheetClose.addEventListener('click', (e) => {
      e.stopPropagation();
      setMobileSheetOpen(false);
    });
  }
  if (mobileSheetHandleWrap) {
    mobileSheetHandleWrap.addEventListener('click', (e) => {
      e.stopPropagation();
      setMobileSheetOpen(false);
    });
  }
  ['btn-side-toggle', 'btn-ai-move', 'btn-reset', 'btn-hide-ui'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('click', () => setMobileSheetOpen(false));
    }
  });
  if (btnMobileShowUI) {
    // The button only shows once chess has started, so toggleUI exists.
    btnMobileShowUI.addEventListener('click', () => window.wizardChess?.toggleUI(false));
  }
}

// Returns '' for the home page.
function gameFromUrl() {
  const params = new URLSearchParams(window.location.search);
  for (const [id, { link }] of Object.entries(GAMES)) {
    if (params.get(link[0]) === link[1]) return id;
  }
  if (params.get('screenshot') === '1') return 'desk-racer';
  return '';
}

// Adds a history entry. Other query options, such as ?cam=2, stay in the link.
function navigateTo(game, mode) {
  const url = new URL(window.location.href);
  ['game', 'play', 'screenshot'].forEach((name) => url.searchParams.delete(name));
  url.hash = '';
  if (game) url.searchParams.set(...GAMES[game].link);
  if (url.href !== window.location.href) window.history.pushState(null, '', url);
  showGame(game, mode);
}

function setupPortalHomepage() {
  setupWizardChessMobileSheet();

  // Cards and buttons that open a game, e.g. [data-launch-wizard-chess]
  for (const game of Object.keys(GAMES)) {
    document.querySelectorAll(`[data-launch-${game}]`).forEach((el) => {
      const launch = (e) => {
        if (e.target && e.target.closest && e.target.closest('a[href]')) return;
        e.preventDefault();
        navigateTo(game, el.getAttribute('data-launch-mode') || null);
      };
      el.addEventListener('click', launch);
      el.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'Space') launch(e);
      });
    });
  }

  // Back to GAME KHELBO Homepage buttons inside either game's HUD / dialogs
  const backButtons = document.querySelectorAll('[data-back-to-portal]');
  backButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      navigateTo('');
    });
  });

  // Search & category filter on the GAME KHELBO homepage
  const searchInput = document.getElementById('portal-search-input');
  const gameCards = Array.from(document.querySelectorAll('.portal-games-grid .portal-game-card'));
  const emptySearchState = document.getElementById('portal-search-empty');
  const clearSearchBtn = document.getElementById('portal-clear-search-btn');
  const countPill = document.getElementById('portal-games-count-pill');
  const navItems = document.querySelectorAll('.portal-nav-btn');
  const sectionHeading = document.getElementById('portal-grid-heading');
  let activeCategoryFilter = 'all';

  // Counts come from the cards, so adding a game needs no number changes.
  const inCategory = (card, cat) => cat === 'all' || (card.getAttribute('data-game-cat') || '').split(' ').includes(cat);
  const countFor = (btn) => gameCards.filter((card) => inCategory(card, btn.getAttribute('data-cat-filter') || 'all')).length;
  const categoryTitle = (btn) => `${btn.getAttribute('data-cat-title') || 'All Games on GAME KHELBO'} (${countFor(btn)})`;
  navItems.forEach((btn) => {
    const countEl = btn.querySelector('.portal-nav-count');
    if (countEl) countEl.textContent = countFor(btn);
  });
  document.querySelectorAll('[data-game-total]').forEach((el) => (el.textContent = gameCards.length));
  const allGamesBtn = Array.from(navItems).find((b) => (b.getAttribute('data-cat-filter') || 'all') === 'all');
  if (sectionHeading && allGamesBtn) sectionHeading.textContent = categoryTitle(allGamesBtn);

  // Each poster /thumble/<id>.webp has a muted gameplay loop beside it, fetched on first preview.
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hasHover = window.matchMedia('(hover: hover)').matches;

  function playPreview(card) {
    if (reducedMotion.matches || navigator.connection?.saveData) return;
    let video = card.querySelector('.card-thumb-video');
    if (!video) {
      const poster = card.querySelector('.card-thumb-photo');
      video = document.createElement('video');
      video.className = 'card-thumb-photo card-thumb-video';
      video.muted = video.loop = video.playsInline = true;
      video.setAttribute('aria-hidden', 'true');
      video.addEventListener('playing', () => video.classList.add('is-playing'));
      video.src = poster.getAttribute('src').replace('.webp', '.webm');
      poster.after(video);
    }
    // Rejects when paused before loading or unsupported; the poster stays visible.
    video.play().catch(() => {});
  }

  function stopPreview(card) {
    const video = card.querySelector('.card-thumb-video');
    if (!video) return;
    video.pause();
    video.classList.remove('is-playing');
  }

  gameCards.forEach((card) => {
    card.addEventListener('focus', () => card.matches(':focus-visible') && playPreview(card));
    card.addEventListener('blur', () => stopPreview(card));
    // Opening a game hides the portal without a pointerleave.
    card.addEventListener('click', () => stopPreview(card));
    if (!hasHover) return;
    card.addEventListener('pointerenter', () => playPreview(card));
    card.addEventListener('pointermove', (e) => {
      const box = card.getBoundingClientRect();
      card.style.setProperty('--tilt-x', `${(0.5 - (e.clientY - box.top) / box.height) * 6}deg`);
      card.style.setProperty('--tilt-y', `${((e.clientX - box.left) / box.width - 0.5) * 6}deg`);
    });
    card.addEventListener('pointerleave', () => stopPreview(card));
  });

  // Touch screens have no hover, so a card previews while its thumbnail is mid-screen.
  if (!hasHover) {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          const card = entry.target.closest('.portal-game-card');
          if (entry.isIntersecting) playPreview(card);
          else stopPreview(card);
        }),
      { rootMargin: '-45% 0px -45% 0px' }
    );
    gameCards.forEach((card) => observer.observe(card.querySelector('.game-card-thumb')));
  }

  function filterPortalGames() {
    const q = searchInput ? searchInput.value.trim().toLowerCase() : '';
    let visibleCount = 0;

    gameCards.forEach((card) => {
      const keywords = (card.getAttribute('data-game-keywords') || card.textContent || '').toLowerCase();
      const matchesCat = inCategory(card, activeCategoryFilter);
      const matchesSearch = !q || keywords.includes(q);
      const show = matchesCat && matchesSearch;
      card.classList.toggle('hidden', !show);
      if (show) visibleCount++;
    });

    if (countPill) {
      countPill.textContent = `${visibleCount} ${visibleCount === 1 ? 'GAME' : 'GAMES'} AVAILABLE`;
    }
    if (emptySearchState) {
      emptySearchState.classList.toggle('hidden', visibleCount > 0);
    }
  }

  if (searchInput) {
    searchInput.addEventListener('input', filterPortalGames);
  }
  if (clearSearchBtn) {
    clearSearchBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      activeCategoryFilter = 'all';
      navItems.forEach((b) => {
        const isAll = (b.getAttribute('data-cat-filter') || 'all') === 'all';
        b.classList.toggle('active', isAll);
      });
      if (sectionHeading && allGamesBtn) sectionHeading.textContent = categoryTitle(allGamesBtn);
      filterPortalGames();
      if (searchInput) searchInput.focus();
    });
  }

  // Category sidebar filter pills on homepage
  navItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      navItems.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeCategoryFilter = btn.getAttribute('data-cat-filter') || 'all';
      if (sectionHeading) sectionHeading.textContent = categoryTitle(btn);
      filterPortalGames();
    });
  });

  // Open the game named in the link, and follow the browser's Back and Forward buttons.
  const showGameFromUrl = () => {
    const game = gameFromUrl();
    if (game !== (document.body.dataset.activeGame || '')) showGame(game);
  };
  filterPortalGames(); // fills the "N GAMES AVAILABLE" label
  window.addEventListener('popstate', showGameFromUrl);
  showGameFromUrl();
}

setupPortalHomepage();

