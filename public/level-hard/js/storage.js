(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LevelHard = root.LevelHard || {};
    root.LevelHard.createStorage = api.createStorage;
    root.LevelHard.STORAGE_KEY = api.STORAGE_KEY;
    root.LevelHard.SESSION_ONLY_NOTICE = api.SESSION_ONLY_NOTICE;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const STORAGE_KEY = 'level-hard-progress-v1';
  const SESSION_ONLY_NOTICE = 'Progress saved for this session only.';
  const MAX_LEVEL = 100;

  function defaultState() {
    return { highestUnlocked: 1, campaignComplete: false };
  }

  function sanitize(raw) {
    if (!raw || typeof raw !== 'object') return defaultState();
    const n = raw.highestUnlocked;
    const validNum =
      typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_LEVEL;
    const validComplete = typeof raw.campaignComplete === 'boolean';
    if (!validNum || !validComplete) return defaultState();
    return {
      highestUnlocked: raw.campaignComplete ? MAX_LEVEL : n,
      campaignComplete: raw.campaignComplete,
    };
  }

  function getDefaultBackend() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function createStorage(backendArg) {
    const backend = backendArg === undefined ? getDefaultBackend() : backendArg;
    let state = defaultState();
    let sessionOnly = false;

    function snapshot() {
      return {
        highestUnlocked: state.highestUnlocked,
        campaignComplete: state.campaignComplete,
        sessionOnly,
        notice: sessionOnly ? SESSION_ONLY_NOTICE : '',
      };
    }

    function load() {
      if (!backend) {
        sessionOnly = true;
        return snapshot();
      }
      try {
        const text = backend.getItem(STORAGE_KEY);
        if (!text) {
          state = defaultState();
        } else {
          state = sanitize(JSON.parse(text));
        }
        sessionOnly = false;
      } catch (err) {
        // Distinguish unavailable storage (SecurityError/etc.) from corrupt JSON.
        if (err instanceof SyntaxError) {
          state = defaultState();
        } else {
          sessionOnly = true;
        }
      }
      return snapshot();
    }

    function save(nextState) {
      if (nextState) {
        state = sanitize(nextState);
      }
      if (!backend) {
        sessionOnly = true;
        return snapshot();
      }
      try {
        backend.setItem(
          STORAGE_KEY,
          JSON.stringify({
            highestUnlocked: state.highestUnlocked,
            campaignComplete: state.campaignComplete,
          })
        );
      } catch (_) {
        sessionOnly = true;
      }
      return snapshot();
    }

    function recordClear(levelNumber) {
      if (typeof levelNumber !== 'number' || levelNumber < 1 || levelNumber > MAX_LEVEL) {
        return snapshot();
      }
      if (levelNumber >= MAX_LEVEL) {
        state = { highestUnlocked: MAX_LEVEL, campaignComplete: true };
      } else {
        state = {
          highestUnlocked: Math.max(state.highestUnlocked, levelNumber + 1),
          campaignComplete: state.campaignComplete,
        };
      }
      return save();
    }

    function isUnlocked(levelNumber) {
      return (
        typeof levelNumber === 'number' &&
        Number.isInteger(levelNumber) &&
        levelNumber >= 1 &&
        levelNumber <= state.highestUnlocked
      );
    }

    function isCleared(levelNumber) {
      if (state.campaignComplete) return levelNumber >= 1 && levelNumber <= MAX_LEVEL;
      return levelNumber >= 1 && levelNumber < state.highestUnlocked;
    }

    function clearedCount() {
      if (state.campaignComplete) return MAX_LEVEL;
      return Math.max(0, state.highestUnlocked - 1);
    }

    return {
      load,
      save,
      recordClear,
      isUnlocked,
      isCleared,
      clearedCount,
      getState: snapshot,
    };
  }

  return { createStorage, STORAGE_KEY, SESSION_ONLY_NOTICE };
});
