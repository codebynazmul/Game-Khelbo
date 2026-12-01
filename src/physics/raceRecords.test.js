import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRaceRecords, saveRaceRecord } from './raceRecords.js';

function useStorage(initial = null) {
  let value = initial;
  globalThis.localStorage = {
    getItem: () => value,
    setItem: (_key, next) => {
      value = next;
    },
  };
}

test('keeps the fastest lap and race, and reports only beaten records', () => {
  useStorage();
  assert.equal(saveRaceRecord('lap', 20), false);
  assert.equal(saveRaceRecord('race', 65), false);
  assert.equal(saveRaceRecord('lap', 20), false);
  assert.equal(saveRaceRecord('lap', 21), false);
  assert.equal(saveRaceRecord('lap', 19.5), true);
  assert.equal(saveRaceRecord('race', NaN), false);
  assert.equal(saveRaceRecord('race', 0), false);
  assert.deepEqual(loadRaceRecords(), { lap: 19.5, race: 65 });
});

test('ignores damaged records and blocked storage', () => {
  for (const bad of ['{', 'null', '[]', '{"lap":"1","race":-5}']) {
    useStorage(bad);
    assert.deepEqual(loadRaceRecords(), { lap: null, race: null });
  }
  useStorage('{"lap":20,"race":65}');
  globalThis.localStorage.setItem = () => {
    throw new Error('blocked');
  };
  assert.equal(saveRaceRecord('lap', 19), false);
});
