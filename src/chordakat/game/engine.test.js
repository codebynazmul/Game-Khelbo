import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BotDifficulty,
  GameMode,
  Role,
  RoundPhase,
  advanceFromRoundResult,
  advanceFromScoreboard,
  confirmPlayerPeeked,
  createNewMatch,
  getBotStrategy,
  getLeaderboard,
  proceedToPoliceGuess,
  submitPoliceGuess,
} from './engine.ts';
import {
  computeAggregatedStats,
  loadActiveMatchState,
  loadMatchHistory,
  loadSettings,
  recordCompletedMatch,
  saveActiveMatchState,
} from './storage.ts';

test('a full match scores caught and escaped rounds, then ends', () => {
  let state = createNewMatch({
    mode: GameMode.VS_BOTS,
    difficulty: BotDifficulty.EASY,
    totalRounds: 3,
    timerEnabled: false,
  });
  const expectedTotals = { 0: 0, 1: 0, 2: 0, 3: 0 };

  for (const caught of [true, false, true]) {
    const points = {
      [Role.BABU]: 1000,
      [Role.DAKAT]: 500,
      [Role.POLICE]: caught ? 800 : 0,
      [Role.CHOR]: caught ? 0 : 800,
    };
    for (const id of [0, 1, 2, 3]) expectedTotals[id] += points[state.currentRoles[id]];

    state = proceedToPoliceGuess(confirmPlayerPeeked(state, 0));
    assert.equal(submitPoliceGuess(state, state.babuPlayerId), state, 'Babu is not a suspect');

    const guess = state.suspectPlayerIds.find(
      (id) => (state.currentRoles[id] === Role.CHOR) === caught
    );
    state = submitPoliceGuess(state, guess);
    assert.equal(state.lastRoundResult.policeGuessedCorrectly, caught);
    assert.deepEqual(state.totalScores, expectedTotals);
    assert.equal(submitPoliceGuess(state, guess), state, 'a round cannot be scored twice');

    state = advanceFromScoreboard(advanceFromRoundResult(state));
  }

  assert.equal(state.phase, RoundPhase.MATCH_OVER);
  assert.equal(state.roundHistory.length, 3);
});

test('a tie for first is a draw, not a win for the lower seat', (t) => {
  const saved = new Map();
  globalThis.localStorage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  t.after(() => delete globalThis.localStorage);

  const match = createNewMatch({
    mode: GameMode.VS_BOTS,
    difficulty: BotDifficulty.EASY,
    totalRounds: 3,
    timerEnabled: false,
  });
  const record = (totalScores) => {
    recordCompletedMatch({ ...match, totalScores });
    return loadMatchHistory()[0];
  };

  const tied = { 0: 2000, 1: 900, 2: 2000, 3: 900 };
  assert.deepEqual(
    getLeaderboard({ ...match, totalScores: tied }).map((e) => [e.player.id, e.rank]),
    [[0, 1], [2, 1], [1, 3], [3, 3]]
  );
  const draw = record(tied);
  assert.equal(draw.isDraw, true);
  assert.equal(draw.humanWon, false);
  assert.equal(draw.winnerName, 'Player 1 & Karim (AI)');

  const win = record({ 0: 2500, 1: 900, 2: 2000, 3: 900 });
  assert.equal(win.isDraw, false);
  assert.equal(win.humanWon, true);
  assert.equal(win.winnerName, 'Player 1');
});

test('damaged saved settings and history fall back instead of crashing', (t) => {
  const saved = new Map([
    ['gamekhelbo_cdpb_settings_v1', JSON.stringify({ language: 'fr', soundEnabled: false })],
    ['gamekhelbo_cdpb_history_v1', JSON.stringify([null, 7, { id: 'ok' }])],
  ]);
  globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null };
  t.after(() => delete globalThis.localStorage);

  const settings = loadSettings();
  assert.equal(settings.language, 'en');
  assert.equal(settings.soundEnabled, false);
  assert.deepEqual(loadMatchHistory(), [{ id: 'ok' }]);
});

test('a saved match in progress resumes, and a damaged one is dropped', (t) => {
  const saved = new Map();
  globalThis.localStorage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  t.after(() => delete globalThis.localStorage);

  let state = createNewMatch({
    mode: GameMode.VS_BOTS,
    difficulty: BotDifficulty.MEDIUM,
    totalRounds: 3,
    timerEnabled: true,
  });
  state = proceedToPoliceGuess(confirmPlayerPeeked(state, 0));
  state = advanceFromScoreboard(advanceFromRoundResult(submitPoliceGuess(state, state.suspectPlayerIds[0])));
  state = proceedToPoliceGuess(confirmPlayerPeeked(state, 0));

  saveActiveMatchState(state);
  assert.deepEqual(loadActiveMatchState(), state);

  saveActiveMatchState({ ...state, suspectPlayerIds: [state.babuPlayerId, state.policePlayerId] });
  assert.equal(loadActiveMatchState(), null);
});

test('prototype keys and invalid settings fall back, and stats/bots handle edge cases', (t) => {
  const saved = new Map([
    [
      'gamekhelbo_cdpb_settings_v1',
      JSON.stringify({ language: 'toString', botDifficulty: 'IMPOSSIBLE', defaultRounds: 99 }),
    ],
  ]);
  globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null };
  t.after(() => delete globalThis.localStorage);

  const settings = loadSettings();
  assert.equal(settings.language, 'en');
  assert.equal(settings.botDifficulty, BotDifficulty.MEDIUM);
  assert.equal(settings.defaultRounds, 5);

  const stats = computeAggregatedStats([
    {
      id: 'm1',
      timestamp: 1,
      mode: GameMode.VS_BOTS,
      totalRounds: 3,
      winnerName: 'Player 1',
      winnerScore: 2800,
      humanPlayerScore: 2800,
      humanWon: true,
      humanRoleCounts: { [Role.BABU]: 2, [Role.POLICE]: 1, [Role.DAKAT]: 0, [Role.CHOR]: 0 },
    },
    {
      id: 'm2',
      timestamp: 2,
      mode: GameMode.VS_BOTS,
      totalRounds: 3,
      winnerName: 'Karim',
      winnerScore: 2500,
      humanPlayerScore: 1500,
      humanWon: false,
      humanRoleCounts: { [Role.BABU]: 1, [Role.POLICE]: 0, [Role.DAKAT]: 1, [Role.CHOR]: 1 },
    },
  ]);
  assert.equal(stats.totalGames, 2);
  assert.equal(stats.winRatePercent, 50);
  assert.equal(stats.bestScore, 2800);
  assert.equal(stats.mostPlayedRole, Role.BABU);

  const match = createNewMatch({
    mode: GameMode.VS_BOTS,
    difficulty: BotDifficulty.HARD,
    totalRounds: 3,
    timerEnabled: false,
  });
  for (const diff of [BotDifficulty.EASY, BotDifficulty.MEDIUM, BotDifficulty.HARD]) {
    const pick = getBotStrategy(diff).chooseSuspect(
      match.policePlayerId,
      match.suspectPlayerIds,
      match.currentRoles,
      match.behavioralTells,
      match.roundHistory
    );
    assert.ok(match.suspectPlayerIds.includes(pick));
  }
});
