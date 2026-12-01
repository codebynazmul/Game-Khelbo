// ---------------------------------------------------------------------------
// GAME KHELBO PORTAL HOMEPAGE CONTROLLER (CrazyGames-Style Multi-Game 3D Portal)
// Game #1: Desk Racer
// Game #2: Wizard Chess 3D & Game #3: Chor Dakat Police Babu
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

function enterDeskRacerGame(preselectedMode) {
  if (window.__wizardChessControl) {
    window.__wizardChessControl.onExitToHome();
  }
  const portalHome = document.getElementById('portal-home-view');
  const deskStage = document.getElementById('desk-racer-stage');
  const chessStage = document.getElementById('wizard-chess-stage');
  const chorDakatStage = document.getElementById('chor-dakat-stage');
  if (portalHome) portalHome.classList.add('hidden');
  if (chessStage) chessStage.classList.add('hidden');
  if (chorDakatStage) chorDakatStage.classList.add('hidden');
  if (deskStage) deskStage.classList.remove('hidden');
  document.body.classList.add('in-game-mode');
  document.body.classList.remove('cinematic-ui-hidden');
  document.body.dataset.activeGame = 'desk-racer';

  deskRacerMode = preselectedMode;
  if (!bootedGames.has('desk-racer')) {
    bootGame(
      'desk-racer',
      () => import('./deskRacer.js'),
      async ({ initDeskRacer }) => {
        await initDeskRacer();
        if (window.__deskRacerControl && deskRacerMode) {
          window.__deskRacerControl.onEnterGame(deskRacerMode);
        }
      }
    );
  } else if (window.__deskRacerControl) {
    window.__deskRacerControl.onEnterGame(preselectedMode);
  }
}

function enterWizardChessGame() {
  if (window.__deskRacerControl) {
    window.__deskRacerControl.onExitToHome();
  }
  const portalHome = document.getElementById('portal-home-view');
  const deskStage = document.getElementById('desk-racer-stage');
  const chessStage = document.getElementById('wizard-chess-stage');
  const chorDakatStage = document.getElementById('chor-dakat-stage');
  if (portalHome) portalHome.classList.add('hidden');
  if (deskStage) deskStage.classList.add('hidden');
  if (chorDakatStage) chorDakatStage.classList.add('hidden');
  if (chessStage) chessStage.classList.remove('hidden');
  document.body.classList.add('in-game-mode');
  document.body.classList.remove('cinematic-ui-hidden');
  document.body.dataset.activeGame = 'wizard-chess';

  if (!bootedGames.has('wizard-chess')) {
    bootGame(
      'wizard-chess',
      () => import('./chess/wizardChessEngine.js'),
      ({ initWizardChess }) => initWizardChess()
    );
  } else if (window.__wizardChessControl) {
    window.__wizardChessControl.onEnterGame();
  }
}

function enterChorDakatGame() {
  if (window.__deskRacerControl) {
    window.__deskRacerControl.onExitToHome();
  }
  if (window.__wizardChessControl) {
    window.__wizardChessControl.onExitToHome();
  }
  const portalHome = document.getElementById('portal-home-view');
  const deskStage = document.getElementById('desk-racer-stage');
  const chessStage = document.getElementById('wizard-chess-stage');
  const chorDakatStage = document.getElementById('chor-dakat-stage');
  if (portalHome) portalHome.classList.add('hidden');
  if (deskStage) deskStage.classList.add('hidden');
  if (chessStage) chessStage.classList.add('hidden');
  if (chorDakatStage) chorDakatStage.classList.remove('hidden');
  document.body.classList.add('in-game-mode');
  document.body.classList.remove('cinematic-ui-hidden');
  document.body.dataset.activeGame = 'chor-dakat';

  if (!bootedGames.has('chor-dakat')) {
    bootGame(
      'chor-dakat',
      () => import('./chordakat/ChorDakatApp.tsx'),
      ({ mountChorDakatGame }) => {
        const mountRoot = document.getElementById('chor-dakat-react-root');
        if (mountRoot) mountChorDakatGame(mountRoot, () => navigateTo(''));
      }
    );
  }
}

function exitToPortalHome() {
  if (window.__deskRacerControl) {
    window.__deskRacerControl.onExitToHome();
  }
  if (window.__wizardChessControl) {
    window.__wizardChessControl.onExitToHome();
  }
  const portalHome = document.getElementById('portal-home-view');
  const deskStage = document.getElementById('desk-racer-stage');
  const chessStage = document.getElementById('wizard-chess-stage');
  const chorDakatStage = document.getElementById('chor-dakat-stage');
  document.body.classList.remove('in-game-mode', 'cinematic-ui-hidden');
  document.body.dataset.activeGame = '';
  if (deskStage) deskStage.classList.add('hidden');
  if (chessStage) chessStage.classList.add('hidden');
  if (chorDakatStage) chorDakatStage.classList.add('hidden');
  if (portalHome) portalHome.classList.remove('hidden');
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
    btnMobileShowUI.addEventListener('click', () => {
      if (window.wizardChess && typeof window.wizardChess.toggleUI === 'function') {
        window.wizardChess.toggleUI(false);
      } else {
        document.body.classList.remove('cinematic-ui-hidden');
        const btnHide = document.getElementById('btn-hide-ui');
        if (btnHide) btnHide.textContent = 'Hide UI [H]';
      }
    });
  }
}

const GAME_LINKS = {
  'desk-racer': ['play', '1'],
  'wizard-chess': ['game', 'chess'],
  'chor-dakat': ['game', 'chordakat'],
};

// Returns '' for the home page.
function gameFromUrl() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('game') === 'chess') return 'wizard-chess';
  if (params.get('game') === 'chordakat') return 'chor-dakat';
  if (params.get('screenshot') === '1' || params.get('play') === '1') return 'desk-racer';
  return '';
}

function showGame(game, mode) {
  if (game === 'desk-racer') enterDeskRacerGame(mode);
  else if (game === 'wizard-chess') enterWizardChessGame();
  else if (game === 'chor-dakat') enterChorDakatGame();
  else exitToPortalHome();
}

// Adds a history entry. Other query options, such as ?cam=2, stay in the link.
function navigateTo(game, mode) {
  const url = new URL(window.location.href);
  ['game', 'play', 'screenshot'].forEach((name) => url.searchParams.delete(name));
  url.hash = '';
  if (game) url.searchParams.set(...GAME_LINKS[game]);
  if (url.href !== window.location.href) window.history.pushState(null, '', url);
  showGame(game, mode);
}

function setupPortalHomepage() {
  setupWizardChessMobileSheet();

  // All triggers that enter Desk Racer when clicked
  const deskRacerTriggers = document.querySelectorAll('[data-launch-desk-racer]');
  deskRacerTriggers.forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('a[href]')) return;
      e.preventDefault();
      const mode = el.getAttribute('data-launch-mode') || null;
      navigateTo('desk-racer', mode);
    });
    el.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        if (e.target && e.target.closest && e.target.closest('a[href]')) return;
        e.preventDefault();
        const mode = el.getAttribute('data-launch-mode') || null;
        navigateTo('desk-racer', mode);
      }
    });
  });

  // All triggers that enter Wizard Chess 3D when clicked
  const wizardChessTriggers = document.querySelectorAll('[data-launch-wizard-chess]');
  wizardChessTriggers.forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('a[href]')) return;
      e.preventDefault();
      navigateTo('wizard-chess');
    });
    el.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        if (e.target && e.target.closest && e.target.closest('a[href]')) return;
        e.preventDefault();
        navigateTo('wizard-chess');
      }
    });
  });

  // All triggers that enter Chor Dakat Police Babu when clicked
  const chorDakatTriggers = document.querySelectorAll('[data-launch-chor-dakat]');
  chorDakatTriggers.forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('a[href]')) return;
      e.preventDefault();
      navigateTo('chor-dakat');
    });
    el.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        if (e.target && e.target.closest && e.target.closest('a[href]')) return;
        e.preventDefault();
        navigateTo('chor-dakat');
      }
    });
  });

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

  function filterPortalGames() {
    const q = searchInput ? searchInput.value.trim().toLowerCase() : '';
    let visibleCount = 0;

    gameCards.forEach((card) => {
      const cats = (card.getAttribute('data-game-cat') || '').toLowerCase();
      const keywords = (card.getAttribute('data-game-keywords') || card.textContent || '').toLowerCase();
      const matchesCat = activeCategoryFilter === 'all' || cats.includes(activeCategoryFilter);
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
      if (sectionHeading) {
        sectionHeading.textContent = 'All Games on GAME KHELBO (3)';
      }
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
      const label = btn.getAttribute('data-cat-title') || 'All Games on GAME KHELBO (3)';
      if (sectionHeading) {
        sectionHeading.textContent = label;
      }
      filterPortalGames();
    });
  });

  // Open the game named in the link, and follow the browser's Back and Forward buttons.
  const showGameFromUrl = () => {
    const game = gameFromUrl();
    if (game !== (document.body.dataset.activeGame || '')) showGame(game);
  };
  window.addEventListener('popstate', showGameFromUrl);
  showGameFromUrl();
}

setupPortalHomepage();

