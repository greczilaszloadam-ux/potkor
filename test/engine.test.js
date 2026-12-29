import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, overlap, closure, delays, workload, solve, explain, cases, rankMoves, spares } from '../src/engine.js';

// Invented mini-programme, used only by the tests.
const at = (day, hour, len = 2, weeks) => ({ day, start: hour * 60, end: (hour + len) * 60, ...(weeks && { weeks }) });
const sec = (id, code, part, cohorts, meetings, extra = {}) => ({ id, code, part, cohorts, meetings, busy: [], ...extra });
const courses = [
  { code: 'MATH1', sem: 1, credits: 5, pre: [] },
  { code: 'DRAW', sem: 1, credits: 4, pre: [] },
  { code: 'MATH2', sem: 2, credits: 5, pre: ['MATH1'] },
  { code: 'FLOW', sem: 3, credits: 3, pre: ['MATH2'] },
  { code: 'GEAR', sem: 3, credits: 4, pre: ['DRAW'] },
  { code: 'STEEL', sem: 3, credits: 5, pre: [] },
  { code: 'PUMP', sem: 5, credits: 4, pre: ['FLOW'] },
];
const base = () => ({
  seasons: 2,
  courses: structuredClone(courses),
  cohorts: [{ id: '1A', sem: 1 }, { id: '2A', sem: 3 }],
  sections: [
    sec('m-l', 'MATH1', 'lecture', ['1A', '1B'], [at(1, 8)]),
    sec('m-a', 'MATH1', 'practice', ['1A'], [at(2, 8)]),
    sec('m-b', 'MATH1', 'practice', ['1B'], [at(3, 8)]),
    sec('d-l', 'DRAW', 'lecture', ['1A', '1B'], [at(4, 8)], { busy: [at(5, 8, 12), at(3, 8, 12), at(1, 8, 12), at(2, 8)] }),
    sec('s-l', 'STEEL', 'lecture', ['2A'], [at(2, 8)]),
    sec('g-l', 'GEAR', 'lecture', ['2A'], [at(5, 8)]),
    sec('f-l', 'FLOW', 'lecture', ['2A'], [at(5, 10)]),
  ],
});
const change = (fn) => {
  const d = base();
  fn(d);
  return prepare(d);
};

test('clash rules: touching, partial, weekend and alternating weeks', () => {
  assert.equal(overlap([at(1, 8)], [at(1, 10)]), false);
  assert.equal(overlap([at(1, 8, 3)], [at(1, 10)]), true);
  assert.equal(overlap([{ day: 1, start: 540, end: 590 }], [{ day: 1, start: 585, end: 635 }]), true);
  assert.equal(overlap([at(7, 8)], [at(7, 9)]), true);
  assert.equal(overlap([at(1, 8, 2, 'odd')], [at(1, 8, 2, 'even')]), false);
  assert.equal(overlap([at(1, 8, 2, 'odd')], [at(1, 8)]), true);
  assert.equal(overlap([at(1, 8, 2, [2, 4])], [at(1, 8, 2, 'odd')]), false);
  assert.equal(overlap([at(1, 8, 2, [2, 5])], [at(1, 8, 2, 'odd')]), true);
});

test('prerequisites block transitively; an OR is met by either course', () => {
  assert.deepEqual([...closure(courses, ['MATH1'])].sort(), ['FLOW', 'MATH2', 'PUMP']);
  const either = [{ code: 'X', pre: [['MATH1', 'STATS']] }];
  assert.deepEqual([...closure(either, ['MATH1'])], []);
  assert.deepEqual([...closure(either, ['MATH1', 'STATS'])], ['X']);
});

test('delays follow the chain and the season in which courses run', () => {
  const slip = (d) => delays(prepare(d), '2A', ['MATH1']).map((x) => `${x.code} ${x.from}>${x.to}`);
  assert.deepEqual(slip(base()), ['MATH1 1>3', 'MATH2 2>4', 'FLOW 3>5', 'PUMP 5>7']);
  const always = base();
  always.courses.forEach((c) => (c.seasons = [1, 2]));
  always.cohorts[1].sem = 2; // retaken at once, because it runs every term
  assert.deepEqual(slip(always), ['MATH1 1>2', 'MATH2 2>3', 'FLOW 3>4']);
});

test('a retake uses another practice group when that avoids a clash', () => {
  const ds = change(() => {});
  const load = workload(ds, '2A', ['MATH1']);
  assert.deepEqual(load.postponed, ['FLOW']);
  const r = solve(ds, '2A', load);
  assert.equal(r.fits, true);
  assert.deepEqual(r.chosen.find((c) => c.code === 'MATH1').sections, ['m-l', 'm-b']);
});

test('full groups and zero open seats are skipped, and the lost course is named', () => {
  const ds = change((d) => (d.sections[2].seats = 0));
  const load = workload(ds, '2A', ['MATH1']);
  assert.equal(solve(ds, '2A', load).fits, true, 'seats are ignored unless asked for');
  for (const options of [{ full: new Set(['m-b']) }, { useSeats: true }]) {
    const r = solve(ds, '2A', load, options);
    assert.deepEqual([r.fits, r.dropped, r.lostCredits], [false, [['STEEL']], 5]);
    assert.deepEqual(explain(ds, '2A', load, options).flat().sort(), ['MATH1', 'STEEL']);
  }
});

test('bundles are never mixed', () => {
  const ds = change((d) => {
    d.sections = [
      sec('l1', 'STEEL', 'lecture', [], [at(1, 8)], { bundle: '1' }),
      sec('d1', 'STEEL', 'discussion', [], [at(1, 9)], { bundle: '1' }),
      sec('l2', 'STEEL', 'lecture', [], [at(2, 8)], { bundle: '2' }),
      sec('d2', 'STEEL', 'discussion', [], [at(3, 8)], { bundle: '2' }),
    ];
  });
  assert.deepEqual(solve(ds, '2A', workload(ds, '2A', [])).chosen[0].sections, ['l2', 'd2']);
});

test('one of several electives is enough, and a corequisite is not left behind', () => {
  const electives = change((d) => {
    d.courses.find((c) => c.code === 'GEAR').choice = 'E';
    d.courses.find((c) => c.code === 'STEEL').choice = 'E';
    d.sections.find((s) => s.id === 'g-l').meetings = [at(2, 8)];
  });
  assert.equal(solve(electives, '2A', workload(electives, '2A', [])).fits, true);
  const co = change((d) => {
    d.courses.find((c) => c.code === 'STEEL').co = ['GEAR'];
    d.sections.find((s) => s.id === 'g-l').meetings = [at(5, 10)];
    d.courses.find((c) => c.code === 'FLOW').credits = 30;
  });
  const r = solve(co, '2A', workload(co, '2A', []));
  assert.deepEqual(r.chosen.map((c) => c.code), ['FLOW']);
});

test('moves respect busy times and report what they solve', () => {
  const ds = change((d) => {
    d.courses.find((c) => c.code === 'GEAR').pre = [];
    d.sections.find((s) => s.id === 'g-l').meetings = [at(4, 8)]; // clashes with the DRAW lecture
    d.sections.push(sec('x', 'OTHER', 'lecture', [], [at(4, 14), at(2, 14)]));
  });
  const all = cases(ds);
  assert.equal(all.filter((k) => !k.result.fits).length, 1);
  const draw = rankMoves(ds, all).find((m) => m.section === 'd-l');
  assert.equal(draw.gain, 1);
  assert.deepEqual(draw.slots.map((s) => [s.day, s.start / 60]), [[2, 14], [4, 14]]);
  const blind = change((d) => delete d.sections[3].busy);
  assert.equal(rankMoves(blind, cases(blind)).some((m) => m.section === 'd-l'), false);
});

test('solver agrees with brute force on random timetables', () => {
  let seed = 7;
  const rnd = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648) >> 8) % n;
  const codes = ['A', 'B', 'C', 'D', 'E'];
  for (let round = 0; round < 300; round++) {
    const cs = codes.map((code) => ({ code, sem: 3, credits: 1 + rnd(5), pre: [] }));
    const sections = codes.flatMap((code) => [
      sec(`${code}l`, code, 'lecture', ['g'], [at(1 + rnd(2), 8 + rnd(5))]),
      ...[0, 1].map((i) => sec(`${code}${i}`, code, 'practice', [i ? 'x' : 'g'], [at(1 + rnd(2), 8 + rnd(6))])),
    ]);
    const ds = prepare({ seasons: 2, courses: cs, cohorts: [{ id: 'g', sem: 3 }], sections });
    const r = solve(ds, 'g', { retake: [], normal: codes.map((c) => [c]) });
    const meet = (id) => sections.find((s) => s.id === id).meetings;
    let best = [-1, 0];
    const go = (i, used, total, swaps) => {
      if (i === 5) {
        if (total > best[0] || (total === best[0] && swaps < best[1])) best = [total, swaps];
        return;
      }
      go(i + 1, used, total, swaps);
      for (const p of [0, 1]) {
        const all = [...used, meet(`${codes[i]}l`), meet(`${codes[i]}${p}`)];
        if (all.some((a, x) => all.some((b, y) => x < y && overlap(a, b)))) continue;
        go(i + 1, all, total + cs[i].credits * 100 + 1, swaps + p);
      }
    };
    go(0, [], 0, 0);
    const got = r.chosen.reduce((n, c) => n + cs.find((x) => x.code === c.code).credits * 100 + 1, 0);
    assert.deepEqual([got, r.swaps], best);
  }
});

test('a corequisite can be retaken alongside, but a blocked one blocks', () => {
  const list = [
    { code: 'A', pre: [] }, { code: 'B', pre: ['A'] }, { code: 'C', pre: [], co: ['A'] }, { code: 'D', pre: [], co: ['B'] },
  ];
  assert.deepEqual([...closure(list, ['A'])].sort(), ['B', 'D']);
});

test('unknown seats are not treated as zero, and spare groups are counted', () => {
  const ds = change((d) => (d.sections[1].seats = null));
  const load = workload(ds, '1A', []);
  const r = solve(ds, '1A', load, { useSeats: true });
  assert.equal(r.fits, true);
  assert.equal(spares(ds, r.chosen, 'm-a'), 1);
  assert.equal(spares(ds, r.chosen, 'm-a', { full: new Set(['m-b']) }), 0);
});
