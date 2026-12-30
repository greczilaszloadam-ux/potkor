import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseXml, sniff, readFet, readUnitime, readOneRoster } from '../src/standards.js';
import { assemble, parseCsv, guessMapping, PLAN_FIELDS, validate } from '../src/csv.js';
import { prepare, solve, cases, rankMoves } from '../src/engine.js';
import { layout, needs } from '../src/graph.js';

const file = (name) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8');
const map = (courses) => new Map(courses.map((c) => [c.code, { code: c.code, name: { en: c.name }, credits: 1, sem: 1, track: null, pre: [], noPlan: true }]));
const plan = (text) => { const p = parseCsv(text); return { plan: p, planMap: guessMapping(p.header, PLAN_FIELDS) }; };

test('XML: entities, comments and self-closing tags are read, broken files are refused', () => {
  const x = parseXml('<?xml version="1.0"?><a t="1 &lt; 2"><!-- <b> --><b/><c>x &amp; &#225;</c></a>');
  assert.deepEqual([x.attrs.t, x.kids.map((k) => k.name), x.kids[1].text], ['1 < 2', ['b', 'c'], 'x & á']);
  for (const bad of ['', 'text', '<a><b></a></b>', '<a>', '<a', '<!DOCTYPE a [<!ENTITY x "y">]><a/>']) assert.throws(() => parseXml(bad), bad);
});

test('FET: times, groups, parallel sections and availability', () => {
  const text = file('fet.fet');
  assert.equal(sniff([{ name: 'x.fet', text }]), 'fet');
  const r = readFet(text);
  assert.deepEqual(r.skipped.map((s) => [s.line, s.reason]), [[6, 'unplaced']]);
  assert.doesNotMatch(JSON.stringify(r), /Person/);
  const [lecture, labA] = r.sections;
  assert.deepEqual([lecture.meetings, lecture.cohorts, lecture.room], [[{ day: 1, start: 480, end: 600 }], ['1A', '1B'], 'Hall 1']);
  assert.deepEqual([labA.meetings, labA.cohorts, labA.part], [[{ day: 2, start: 615, end: 675 }], ['1A'], 'lab']);

  const { data, skipped } = assemble({ title: 'x', courses: map(r.courses), sections: r.sections, sizes: r.sizes, ...plan('Code,Name,Semester,Credits,Prerequisites\nST1,Statics & Strength,1,5,\nDY1,Dynamics,3,4,\nMA1,Machines,3,3,ST1\nMA2,Unknown,5,3,\n') });
  assert.deepEqual([skipped, validate(data)], [[], []]);
  assert.deepEqual(data.cohorts.map((c) => [c.id, c.sem, c.size ?? null]), [['1A', 1, 25], ['1B', 1, 25], ['Y2', 3, 20], ['5', 5, null]]);
  assert.deepEqual(data.courses.find((c) => c.code === 'Machines').pre, ['Statics & Strength'], 'plan codes are matched to subject names');
  // Retaking Statics on Monday 8 to 10 clashes with Machines at 9 once the prerequisite is waived.
  const ds = prepare({ ...data, courses: data.courses.map((c) => ({ ...c, pre: [] })) });
  const all = cases(ds).filter((k) => k.cohort === 'Y2');
  assert.equal(all[0].result.fits, false);
  const move = rankMoves(ds, all).find((m) => m.code === 'Machines');
  assert.ok(move.slots.length && move.slots.every((s) => !(s.day === 5 && s.start === 480)), 'never when the teacher is away');
});

test('FET: bare period numbers are not mistaken for clock hours', () => {
  const text = file('fet.fet').replace(/08:00/g, '1').replace(/09:00/g, '2').replace(/10:15/g, '3').replace(/11:15/g, '4');
  const r = readFet(text);
  assert.deepEqual([r.sections.length, r.periods[0]], [0, { name: '1', start: null, end: null }]);
  const given = r.periods.map((p, i) => ({ ...p, start: 480 + i * 60, end: 530 + i * 60 }));
  assert.deepEqual(readFet(text, given).sections[0].meetings, [{ day: 1, start: 480, end: 590 }]);
});

test('UniTime: five-minute slots, breaks, weeks and labs tied to their lecture', () => {
  const text = file('unitime.xml');
  assert.equal(sniff([{ name: 'x.xml', text }]), 'unitime');
  const r = readUnitime(text);
  assert.doesNotMatch(JSON.stringify(r), /Person/);
  // The same times CPSolver itself prints for this file.
  assert.deepEqual(r.sections.map((s) => [s.id, s.part, s.meetings.map((m) => [m.day, m.start, m.end])]), [
    ['10', 'lec', [[1, 540, 590], [3, 540, 590]]], ['11', 'lec', [[2, 600, 710]]], ['12', 'lab', [[5, 480, 590]]], ['13', 'lab', [[3, 480, 590]]]]);
  assert.deepEqual(r.sections[2].meetings[0].weeks, [1, 3]);
  assert.deepEqual(r.skipped.map((s) => [s.line, s.reason]), [[14, 'unplaced']]);
  const { data } = assemble({ title: 'x', courses: map(r.courses), sections: r.sections });
  const ds = prepare(data);
  // Lecture 1 is full, so lecture 2 with its own lab is the only way.
  const s = solve(ds, null, { retake: [['PHYS 101']], normal: [] }, { full: new Set(['10']) });
  assert.deepEqual(s.chosen[0].sections, ['11', '13']);
  assert.equal(solve(ds, null, { retake: [['PHYS 101']], normal: [] }, { full: new Set(['10', '13']) }).possible, false);
});

test('OneRoster: period times come from the user, never from a guess', () => {
  const files = [
    { name: 'courses.csv', text: 'sourcedId,status,dateLastModified,schoolYearSourcedId,title,courseCode,grades,orgSourcedId,subjects,subjectCodes\nc1,,,,Physics,PHY1,,o,,\n' },
    { name: 'classes.csv', text: 'sourcedId,status,dateLastModified,title,grades,courseSourcedId,classCode,classType,location,schoolSourcedId,termSourcedIds,subjects,subjectCodes,periods\nk1,,,Physics A,,c1,,scheduled,R1,o,t1,,,"1,3"\nk2,,,Physics B,,c1,,scheduled,R1,o,t1,,,\nk3,,,Form,,c1,,homeroom,R1,o,t1,,,1\nk4,,,Physics C,,c1,,scheduled,R1,o,t2,,,2\n' },
  ];
  assert.equal(sniff(files), 'oneroster');
  const r = readOneRoster(files);
  assert.deepEqual([r.sections, r.periods.map((p) => p.name), r.terms.map((t) => t.id), r.skipped.map((s) => s.reason)], [[], ['1', '3'], ['t1', 't2'], ['time', 'period']]);
  const done = readOneRoster(files, [{ name: '1', days: [1, 2], start: 480, end: 530 }, { name: '3', days: [4], start: 600, end: 650 }]);
  assert.deepEqual([done.sections[0].code, done.sections[0].meetings.map((m) => m.day)], ['PHY1', [1, 2, 4]]);
});

test('prerequisite map: links, columns and chains', () => {
  const courses = [{ code: 'A', sem: 1 }, { code: 'B', sem: 2, pre: ['A'] }, { code: 'C', sem: 3, pre: [['B', 'X'], 'A'], co: ['D'] }, { code: 'D', sem: 3 }, { code: 'E', sem: 1 }];
  const g = layout(courses);
  assert.deepEqual([g.sems, g.alone, g.edges.map((e) => `${e.from}${e.to}${e.kind}`)], [[1, 2, 3], 1, ['ABpre', 'BCor', 'ACpre', 'DCco']]);
  assert.deepEqual([...needs(courses, 'C')].sort(), ['A', 'B', 'D']);
});
