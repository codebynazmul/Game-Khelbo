import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';

const rootUrl = new URL('..', import.meta.url);
const readRepo = (rel) => readFileSync(new URL(rel, rootUrl), 'utf8');

test('every iframe game in GAMES has matching page, card, stage, frame, and cover asset', () => {
  const mainJs = readRepo('src/main.js');
  const indexHtml = readRepo('index.html');
  const entries = [...mainJs.matchAll(/frameGame\(\s*'([^']+)'\s*,\s*'([^']+)'\s*\)/g)].map((m) => ({
    id: m[1],
    query: m[2],
  }));

  assert.ok(entries.length >= 5, `expected at least 5 iframe games, found ${entries.length}`);

  for (const { id, query } of entries) {
    const gameHtmlUrl = new URL(`public/${id}/index.html`, rootUrl);
    assert.ok(existsSync(gameHtmlUrl), `missing public/${id}/index.html`);
    assert.ok(statSync(gameHtmlUrl).size > 0, `empty public/${id}/index.html`);

    assert.match(indexHtml, new RegExp(`data-launch-${id}="true"`), `missing data-launch-${id} in index.html`);
    assert.match(indexHtml, new RegExp(`id="${id}-stage"`), `missing #${id}-stage in index.html`);
    assert.match(indexHtml, new RegExp(`id="${id}-frame"`), `missing #${id}-frame in index.html`);

    const card = indexHtml
      .split('<article')
      .slice(1)
      .map((chunk) => chunk.split('</article>')[0])
      .find((chunk) => chunk.includes(`data-launch-${id}="true"`));
    assert.ok(card, `missing card article for ${id}`);
    const imgMatch = card.match(/<img[^>]+src="\/([^"]+)"/);
    if (imgMatch) {
      assert.ok(existsSync(new URL(`public/${imgMatch[1]}`, rootUrl)), `missing cover asset public/${imgMatch[1]}`);
    }

    assert.ok(
      mainJs.includes(`frameGame('${id}', '${query}')`),
      `expected frameGame('${id}', '${query}') in src/main.js`
    );
  }
});

test('every portal card has a thumble poster and gameplay loop', () => {
  const cards = readRepo('index.html').match(/<article[\s\S]*?<\/article>/g);
  assert.ok(cards.length >= 9, `expected at least 9 cards, found ${cards.length}`);
  for (const card of cards) {
    const id = card.match(/id="portal-([a-z-]+)-card"/)[1];
    assert.ok(card.includes(`src="/thumble/${id}.webp"`), `card ${id} does not use its thumble poster`);
    for (const ext of ['webp', 'webm']) {
      const url = new URL(`public/thumble/${id}.${ext}`, rootUrl);
      assert.ok(existsSync(url) && statSync(url).size > 0, `missing public/thumble/${id}.${ext}`);
    }
  }
});

test("Hopper's Hollow guards zero viewport width in resize()", () => {
  const html = readRepo('public/hoppers-hollow/index.html');
  assert.match(
    html,
    /const ratio=max\(1,main\.clientWidth\)\/max\(1,main\.clientHeight\);/,
    'resize() must clamp main.clientWidth to at least 1'
  );
});

test('Moto Rush guards AudioContext creation and zero-size resize()', () => {
  const html = readRepo('public/moto-rush/index.html');
  assert.match(
    html,
    /var Qu=class\{start\(\)\{[\s\S]*?try\{let e=this\.ctx=new\(window\.AudioContext\|\|window\.webkitAudioContext\)[\s\S]*?\}catch\{this\.ctx=null\}/,
    'Qu.start() must catch AudioContext errors'
  );
  assert.match(
    html,
    /function Fp\(\)\{if\(!innerWidth\|\|!innerHeight\)return;/,
    'Fp() must return early when viewport width or height is zero'
  );
});

test('Level Hard assets exist and pausing during death does not double-count deaths', () => {
  const html = readRepo('public/level-hard/index.html');
  const refs = [
    ...html.matchAll(/<script[^>]+src="([^"]+)"/g),
    ...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g),
  ].map((m) => m[1]);

  assert.ok(refs.length >= 7, `expected Level Hard stylesheet and scripts, found ${refs.length}`);
  for (const ref of refs) {
    const assetUrl = new URL(`public/level-hard/${ref}`, rootUrl);
    assert.ok(existsSync(assetUrl), `missing public/level-hard/${ref}`);
    assert.ok(statSync(assetUrl).size > 0, `empty public/level-hard/${ref}`);
  }

  const sandbox = { globalThis: {} };
  vm.runInNewContext(readRepo('public/level-hard/js/levels.js'), sandbox);
  vm.runInNewContext(readRepo('public/level-hard/js/engine.js'), sandbox);
  const { LEVELS, createEngine, DEATH_DELAY_TICKS } = sandbox.globalThis.LevelHard;

  const engine = createEngine(LEVELS[0]);
  engine.state.runner.x = 120;
  engine.state.runner.y = 290;
  engine.stepTick();
  assert.equal(engine.state.status, 'dying');
  assert.equal(engine.state.deaths, 1);

  engine.pause(false);
  assert.equal(engine.state.status, 'paused');
  engine.resume();
  assert.equal(engine.state.status, 'dying');

  for (let i = 0; i < DEATH_DELAY_TICKS + 2; i++) engine.stepTick();
  assert.equal(engine.state.status, 'playing');
  assert.equal(engine.state.deaths, 1);
});

test('Ring Rush lets a focused menu button handle Space, but Space still jumps in play', () => {
  const html = readRepo('public/ring-rush/index.html');
  const guard = html.match(/if\((e\.target\.tagName==='BUTTON'&&.*)\)return;/);
  assert.ok(guard, 'missing focused-button guard in keydown');
  const skips = vm.runInNewContext(`(e, k, mode) => ${guard[1]}`);
  const onButton = { target: { tagName: 'BUTTON' } };
  assert.equal(skips(onButton, 'Space', 'pause'), true);
  assert.equal(skips(onButton, 'Space', 'levels'), true);
  assert.equal(skips(onButton, 'Space', 'play'), false);
  assert.equal(skips({ target: { tagName: 'BODY' } }, 'Space', 'pause'), false);
});

test('Slingtails scripts, font and pictures exist', () => {
  const html = readRepo('public/slingtails/index.html');
  const js = readRepo('public/slingtails/game.js');
  const refs = [
    ...html.matchAll(/<script src="([^"]+)"/g),
    ...html.matchAll(/url\('([^']+)'\)/g),
    ...js.matchAll(/'([\w-]+\.webp)'/g),
  ].map((m) => m[1]);
  assert.ok(refs.length >= 9, `expected 2 scripts, 1 font and 6 pictures, found ${refs.length}`);
  for (const ref of refs) {
    const url = new URL(`public/slingtails/${ref}`, rootUrl);
    assert.ok(existsSync(url) && statSync(url).size > 0, `missing public/slingtails/${ref}`);
  }
});
