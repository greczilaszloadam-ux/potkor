import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepare, cases, planMoves, solve, overlap, workload } from '../src/engine.js';

const at = (day, h) => ({ day, start: h * 60, end: h * 60 + 120 });
/** classes: [id, course, group, day, hour, busy, shares]. Semester 1 course F was failed; group G is in semester 3. */
const build = (classes, courses, extra = []) => prepare({
  seasons: 2,
  courses: Object.entries(courses).map(([code, sem]) => ({ code, sem, credits: 5, pre: [] })),
  cohorts: [{ id: 'G', sem: 3 }],
  sections: [
    ...classes.map(([id, code, day, hour, busy = [], shares = []]) => ({ id, code, part: 'lecture', cohorts: [], meetings: [at(day, hour)], busy, shares })),
    // Classes outside the plan that only show which slots the university uses.
    ...extra.map(([day, hour], i) => ({ id: `slot${i}`, code: `Z${i}`, part: 'lecture', cohorts: [], meetings: [at(day, hour)], busy: null })),
  ],
});
const run = (ds) => { const all = cases(ds); return [all.filter((k) => !k.result.fits).length, planMoves(ds, all)]; };

// The six situations were proposed by Gemini; five of its data sets did not show what they claimed, so the data is ours.
test('two moves together where no single move helps', () => {
  // F hits A. F may only go to Tuesday 8, where B of the same teacher stands; A is fixed by its busy times.
  const everywhere = [at(2, 8), at(3, 8)];
  const ds = build([['f', 'F', 1, 8, [at(3, 8)], ['b']], ['a', 'A', 1, 8, everywhere], ['b', 'B', 2, 8, [at(1, 8)], ['f']]], { F: 1, A: 3, B: 3 }, [[3, 8]]);
  const [before, plans] = run(ds);
  assert.equal(before, 1);
  assert.equal(plans.length, 1, 'there is no useful plan with a single move');
  assert.deepEqual(plans[0].moves.map((m) => [m.section, m.to.day]).sort(), [['b', 3], ['f', 2]]);
  assert.equal(plans[0].left, 0);
});

test('two classes trade places', () => {
  // F and B share a teacher and may only use each other's slot.
  const ds = build([['f', 'F', 1, 8, [], ['b']], ['a', 'A', 1, 8, [at(2, 8)]], ['b', 'C', 2, 8, [], ['f']]], { F: 1, A: 3, C: 5 });
  const [before, plans] = run(ds);
  assert.equal(before, 1);
  assert.deepEqual(plans[0].moves.map((m) => [m.section, m.to.day]).sort(), [['b', 1], ['f', 2]]);
});

test('a plan stops when another move adds nothing, and is empty when nothing helps', () => {
  const free = build([['f', 'F', 1, 8], ['a', 'A', 1, 8]], { F: 1, A: 3 }, [[2, 8], [3, 8]]);
  const [, plans] = run(free);
  assert.deepEqual(plans.map((p) => [p.moves.length, p.left]), [[1, 0]]);
  const stuck = build([['f', 'F', 1, 8, [at(2, 8)]], ['a', 'A', 1, 8, [at(2, 8)]]], { F: 1, A: 3 }, [[2, 8]]);
  assert.deepEqual(run(stuck), [1, []]);
});

for (const [file, left] of [['miskolc-spring', [19, 16, 13]], ['miskolc-autumn', [36, 34, 32]]]) {
  test(`${file}: published plan, checked move by move`, () => {
    const ds = prepare(JSON.parse(readFileSync(new URL(`../data/${file}.json`, import.meta.url), 'utf8')));
    const plans = planMoves(ds, cases(ds).filter((k) => k.next), { width: 4 });
    assert.deepEqual(plans.map((p) => p.left), left);
    for (const { moves } of plans) {
      const to = new Map(moves.map((m) => [m.section, m.to]));
      const after = prepare({ ...ds, sections: ds.sections.map((s) => (to.has(s.id) ? { ...s, meetings: [to.get(s.id)] } : s)) });
      for (const id of to.keys()) {
        const s = after.sections[after.index.get(id)];
        assert.equal(overlap(s.meetings, s.busy), false);
        for (const o of s.shares) assert.equal(overlap(s.meetings, after.sections[after.index.get(o)].meetings), false, `${id} / ${o}`);
      }
      for (const c of after.cohorts) assert.equal(solve(after, c.id, workload(after, c.id, [])).fits, true, c.id);
    }
  });
}
