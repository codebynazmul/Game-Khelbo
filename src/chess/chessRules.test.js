import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllLegalMoves, getLegalMovesForPiece, isInsufficientMaterial, isKingInCheck } from './chessRules.js';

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

test('en passant takes a pawn that just moved two squares, and only then', () => {
  const empty = '........';
  const board = parse(['....k...', empty, empty, '...pP...', empty, empty, empty, '....K...']);
  const before = structuredClone(board);
  const targets = () => getLegalMovesForPiece(3, 4, board).filter((m) => m.enPassant);

  assert.deepEqual(targets(), [], 'not without a double step');
  board[3][3].enPassant = true;
  assert.deepEqual(targets(), [{ r: 2, c: 3, capture: true, enPassant: true }]);

  // Taking would open the row to the rook, so it is not allowed.
  board[3][0] = { type: 'rook', color: 'b', hasMoved: true };
  board[3][7] = board[7][4];
  board[7][4] = null;
  assert.deepEqual(targets(), []);
  board[7][4] = board[3][7];
  board[3][7] = null;
  board[3][0] = null;
  delete board[3][3].enPassant;
  assert.deepEqual(board, before);
});

test('kings alone, or with one bishop or knight, cannot win', () => {
  const empty = '........';
  const withRow4 = (row4) => parse(['....k...', empty, empty, empty, row4, empty, empty, '....K...']);
  assert.equal(isInsufficientMaterial(withRow4(empty)), true);
  assert.equal(isInsufficientMaterial(withRow4('...n....')), true);
  assert.equal(isInsufficientMaterial(withRow4('...B....')), true);
  assert.equal(isInsufficientMaterial(withRow4('...P....')), false);
  assert.equal(isInsufficientMaterial(withRow4('...Nn...')), false);
});

test('black castling, black en passant, and getAllLegalMoves enPassant flag work', () => {
  const empty = '........';
  const castleBoard = parse(['r...k..r', empty, empty, empty, empty, empty, empty, '....K...']);
  const blackCastles = getLegalMovesForPiece(0, 4, castleBoard)
    .map((m) => m.castle)
    .filter(Boolean)
    .sort();
  assert.deepEqual(blackCastles, ['k', 'q']);

  const epBoard = parse(['....k...', empty, empty, empty, '...pP...', empty, empty, '....K...']);
  epBoard[4][4].enPassant = true;
  const allBlack = getAllLegalMoves('b', epBoard);
  const epMove = allBlack.find((m) => m.fromR === 4 && m.fromC === 3 && m.toR === 5 && m.toC === 4);
  assert.equal(epMove?.enPassant, true);
});
