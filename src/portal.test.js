import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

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
