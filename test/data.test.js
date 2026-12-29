import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepare, workload, solve, cases, rankMoves } from '../src/engine.js';
import { validate } from '../src/csv.js';

// [file, first retakes, of which do not fit]: the figures quoted in the README.
for (const [file, all, bad] of [['miskolc-spring', 45, 22], ['miskolc-autumn', 77, 42], ['umd-spring', 14, 1]]) {
  test(`${file}: valid, on-track groups fit, published figures hold`, () => {
    const text = readFileSync(new URL(`../data/${file}.json`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /"(person|teacher|instructors?|oktat[^"]*)"/i);
    const ds = prepare(JSON.parse(text));
    assert.deepEqual(validate(ds), []);
    for (const c of ds.cohorts) assert.equal(solve(ds, c.id, workload(ds, c.id, [])).fits, true, c.id);
    const next = cases(ds).filter((k) => k.next);
    assert.deepEqual([next.length, next.filter((k) => !k.result.fits).length], [all, bad]);
  });
}

test('the Technical Drawing move quoted in the video is in the ranking', () => {
  const ds = prepare(JSON.parse(readFileSync(new URL('../data/miskolc-spring.json', import.meta.url), 'utf8')));
  const move = rankMoves(ds, cases(ds)).find((m) => m.code === 'GEGET002-B2');
  assert.deepEqual([move.gain, move.broken.length, move.from.day, move.slots.map((s) => [s.day, s.start])], [6, 0, 1, [[5, 600]]]);
});
