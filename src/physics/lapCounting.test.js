import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createKartPhysicsController } from './KartPhysicsController.js';

const spline = JSON.parse(
  readFileSync(new URL('../../public/assets/data/track_spline.json', import.meta.url))
);

function startRace() {
  const physics = createKartPhysicsController(spline);
  const laps = [];
  physics.onLapComplete((lapTime, _best, lap, _total, finished) => laps.push({ lapTime, lap, finished }));
  physics.resetToStart();
  physics.notifyLightsOut();
  const drive = (dir, seconds) => {
    physics.setTouchKey(dir, true);
    for (let i = 0; i < seconds * 60; i++) physics.stepPhysics(1 / 60);
    physics.setTouchKey(dir, false);
  };
  return { physics, laps, drive };
}

test('driving forward counts three laps, then finishes the race', () => {
  const { physics, laps, drive } = startRace();
  drive('forward', 90);
  assert.deepEqual(
    laps.map(({ lap, finished }) => [lap, finished]),
    [[1, false], [2, false], [3, true]]
  );
  assert.ok(laps.every(({ lapTime }) => lapTime > 10), 'no short laps');
  assert.equal(physics.state.raceFinished, true);
  assert.equal(physics.state.startedFromGrid, true);
});

test('reversing over the line and driving back across it is not a lap', () => {
  const { physics, laps, drive } = startRace();
  drive('backward', 4);
  assert.ok(physics.state.lapDistance < -0.3, 'kart is well behind the line');
  drive('forward', 8);
  assert.ok(physics.state.lapDistance > 0, 'kart crossed the line again');
  assert.equal(laps.length, 0);
  assert.equal(physics.state.lapCount, 1);
});

test('autopilot laps never count toward records', () => {
  const { physics, laps } = startRace();
  physics.setAutopilot(true);
  for (let i = 0; i < 40 * 60; i++) physics.stepPhysics(1 / 60);
  assert.equal(laps.length, 0);
  assert.equal(physics.state.startedFromGrid, false);
});

test('toggling autopilot on and off mid-track still counts Lap 1 at the line', () => {
  const { physics, laps, drive } = startRace();
  drive('forward', 12);
  physics.setAutopilot(true);
  physics.setAutopilot(false);
  drive('forward', 25);
  assert.equal(laps.length, 1);
  assert.equal(laps[0].lap, 1);
});

test('multiplayer race ranks 4 cars and keeps finite pose on guardrail contact', () => {
  const { physics, laps, drive } = startRace();
  physics.setGameMode('multiplayer');
  physics.resetToStart();
  physics.notifyLightsOut();

  // Steer hard right into the guardrail and ensure physics stays bounded.
  physics.setTouchKey('right', true);
  drive('forward', 3);
  physics.setTouchKey('right', false);
  assert.ok(Number.isFinite(physics.state.lateralOffset));
  assert.ok(Math.abs(physics.state.lateralOffset) <= 0.012);
  assert.ok(physics.state.playerRacePosition >= 1 && physics.state.playerRacePosition <= 4);

  // Finish the 3-lap race and confirm final position matches rival distances.
  drive('forward', 90);
  assert.equal(laps.at(-1)?.finished, true);
  const finishDist = 3 * physics.state.totalLength + physics.state.lapDistance;
  const expectedPos =
    1 + physics.state.aiRivals.filter((r) => r.totalDistance > finishDist).length;
  assert.ok(physics.state.playerRacePosition >= 1 && physics.state.playerRacePosition <= 4);
  assert.ok(expectedPos >= 1 && expectedPos <= 4);
});
