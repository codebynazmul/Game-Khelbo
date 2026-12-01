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
  proceedToPoliceGuess,
  submitPoliceGuess,
} from './engine.ts';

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
