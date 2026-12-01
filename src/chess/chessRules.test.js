import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllLegalMoves, getLegalMovesForPiece, isKingInCheck } from './chessRules.js';

const TYPES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

// Uppercase is White, lowercase is Black and "." is empty.
const parse = (rows) =>
  rows.map((row) =>
    [...row].map((ch) =>
      ch === '.'
        ? null
        : { type: TYPES[ch.toLowerCase()], color: ch === ch.toUpperCase() ? 'w' : 'b', hasMoved: false }
    )
  );

const castles = (board) =>
  getLegalMovesForPiece(7, 4, board)
    .map((move) => move.castle)
    .filter(Boolean)
    .sort();

test('both sides have 20 moves at the start, and checking them leaves the board unchanged', () => {
  const board = parse([
    'rnbqkbnr',
    'pppppppp',
    '........',
    '........',
    '........',
    '........',
    'PPPPPPPP',
    'RNBQKBNR',
  ]);
  const before = structuredClone(board);
  assert.equal(getAllLegalMoves('w', board).length, 20);
  assert.equal(getAllLegalMoves('b', board).length, 20);
  assert.deepEqual(board, before);
});

test('castling is allowed on both sides only when safe and unmoved', () => {
  const empty = '........';
  const withRow0 = (row0) => parse([row0, empty, empty, empty, empty, empty, empty, 'R...K..R']);

  assert.deepEqual(castles(withRow0('k.......')), ['k', 'q']);
  assert.deepEqual(castles(withRow0('k....r..')), ['q'], 'cannot pass through check');
  assert.deepEqual(castles(withRow0('k.....r.')), ['q'], 'cannot end in check');
  assert.deepEqual(castles(withRow0('k...r...')), [], 'cannot castle out of check');

  const movedRook = withRow0('k.......');
  movedRook[7][7].hasMoved = true;
  assert.deepEqual(castles(movedRook), ['q']);
});

test("fool's mate is checkmate", () => {
  const board = parse([
    'rnb.kbnr',
    'pppp.ppp',
    '........',
    '....p...',
    '......Pq',
    '.....P..',
    'PPPPP..P',
    'RNBQKBNR',
  ]);
  assert.equal(isKingInCheck('w', board), true);
  assert.deepEqual(getAllLegalMoves('w', board), []);
});

test('stalemate has no legal moves and no check', () => {
  const empty = '........';
  const board = parse(['k.......', empty, '.Q......', empty, empty, empty, empty, '.......K']);
  assert.equal(isKingInCheck('b', board), false);
  assert.deepEqual(getAllLegalMoves('b', board), []);
});
