import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const gameSource = readFileSync(new URL('../public/pathfinder/game.js', import.meta.url), 'utf8');

function loadPathFinder(savedRaw = null) {
  const mkNode = () => ({
    style: { setProperty() {} },
    classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    children: [],
    dataset: {},
    addEventListener() {},
    setAttribute() {},
    removeAttribute() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
    querySelector: () => mkNode(),
    querySelectorAll: () => [],
    closest: () => mkNode(),
    prepend() {},
    append() {},
    remove() {},
    focus() {},
    animate: () => ({ cancel() {}, reverse() {}, set onfinish(_fn) {} }),
  });
  const cells = Array.from({ length: 16 }, () => mkNode());
  const mkBoardNode = () => ({
    ...mkNode(),
    clientWidth: 320,
    querySelectorAll: (sel) => (sel === '.cell' ? cells : []),
  });
  const saved = new Map(savedRaw === null ? [] : [['pathfinder-web-v1', savedRaw]]);
  const win = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    scrollTo() {},
    scrollX: 0,
    scrollY: 0,
  };
  const doc = {
    documentElement: mkNode(),
    body: mkNode(),
    hidden: false,
    querySelector: (sel) => (sel === '#main' ? { ...mkNode(), querySelector: (s) => (s === '.board' ? mkBoardNode() : mkNode()) } : mkNode()),
    querySelectorAll: () => [],
    addEventListener() {},
    createElement: () => mkNode(),
  };
  const storage = {
    getItem: (k) => saved.get(k) ?? null,
    setItem: (k, v) => saved.set(k, v),
  };
  const fn = new Function(
    'window',
    'document',
    'localStorage',
    'getComputedStyle',
    gameSource +
      '\nreturn { levels, boardData, campaignRows, solution, dailyRows, dailyLevel, store, start, move, pauseTimer, getRoute: () => route };'
  );
  return fn(win, doc, storage, () => ({ gap: '4', backgroundImage: '' }));
}

test('all 130 PathFinder campaign levels and 8 daily symmetries are solvable', () => {
  const pf = loadPathFinder();
  assert.equal(pf.levels.length, 130);
  for (let i = 0; i < pf.levels.length; i++) {
    const board = pf.boardData(pf.campaignRows(pf.levels[i][1], i));
    const sol = pf.solution(board, [board.start]);
    assert.ok(sol && sol.length >= 2, `level ${i + 1} should be solvable`);
  }
  for (let cycle = 0; cycle < 8; cycle++) {
    const day = new Date(Date.UTC(2026, 0, 1 + cycle * 30)).toISOString().slice(0, 10);
    const idx = pf.dailyLevel(day);
    const board = pf.boardData(pf.campaignRows(pf.dailyRows(day), idx));
    assert.ok(pf.solution(board, [board.start]), `daily cycle ${cycle} should be solvable`);
  }
});

test('PathFinder retraces the previous tile on move(), handles damaged saves, and solves 9x9 BFS', (t) => {
  const pf = loadPathFinder(JSON.stringify({ stars: null, daily: 'bad', bestTimes: [], sound: 'yes' }));
  t.after(() => pf.pauseTimer());
  assert.deepEqual(pf.store.stars, {});
  assert.deepEqual(pf.store.daily, {});
  assert.deepEqual(pf.store.bestTimes, {});
  assert.equal(pf.store.sound, true);

  pf.start(0);
  const startCell = pf.getRoute()[0];
  const board = pf.boardData(pf.campaignRows(pf.levels[0][1], 0));
  const nextCell = pf.solution(board, [startCell])[1];
  pf.move(nextCell);
  assert.deepEqual(pf.getRoute(), [startCell, nextCell]);
  pf.move(startCell);
  assert.deepEqual(pf.getRoute(), [startCell], 'moving back onto previous tile should undo');

  // 9x9 board (indices 0..80, crossing 64) not in expertPaths exercises BFS key shifting.
  const rows9 = [
    '#########',
    '#########',
    '#########',
    '#########',
    '#########',
    '#########',
    '#########',
    'S..C....#',
    '#######.D',
  ];
  const b9 = pf.boardData(rows9);
  const sol9 = pf.solution(b9, [b9.start]);
  assert.ok(sol9 && sol9.at(-1) === b9.end, '9x9 BFS should reach cell index 80 without key collision');
});
