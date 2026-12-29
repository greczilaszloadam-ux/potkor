import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, guessMapping, TIMETABLE_FIELDS, PLAN_FIELDS, parseDays, parseTime, parseWeeks, parsePre, buildDataset, validate } from '../src/csv.js';
import { toCsv, toIcs, toHash, fromHash } from '../src/exports.js';
import { prepare, workload, solve } from '../src/engine.js';

test('csv: separators, quotes, BOM', () => {
  assert.deepEqual(parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi"""\r\n\r\n').rows, [['x;1', 'say "hi"']]);
  assert.deepEqual(parseCsv('a,b\n"two\nlines",2').rows, [['two\nlines', '2']]);
  assert.deepEqual(parseCsv('a\tb\n1\t2').header, ['a', 'b']);
});

test('days, times and weeks in several notations', () => {
  assert.deepEqual(parseDays('Mon/Wed'), [1, 3]);
  assert.deepEqual(parseDays('MWF'), [1, 3, 5]);
  assert.deepEqual(parseDays('TuTh'), [2, 4]);
  assert.deepEqual(parseDays('Csütörtök'), [4]);
  assert.deepEqual(parseDays('SZ'), [3]);
  assert.equal(parseDays('T'), null);
  assert.equal(parseDays(''), null);
  assert.deepEqual(['8:00', '0830', '1:30pm', '12:05 AM', '14.15', '8', '08:00:00'].map(parseTime), [480, 510, 810, 5, 855, 480, 480]);
  assert.deepEqual(['25:00', '13pm', 'TBA', ''].map(parseTime), [null, null, null, null]);
  assert.deepEqual([parseWeeks('Páratlan'), parseWeeks('1-3, 7'), parseWeeks(''), parseWeeks('soon')], ['odd', [1, 2, 3, 7], undefined, null]);
  assert.deepEqual(parsePre('A, B or C'), ['A', ['B', 'C']]);
  assert.deepEqual(parsePre('–'), []);
});

const timetable = parseCsv(`Course Code,Course Title,Section,Type,Day,Start Time,End Time,Study Group,Open Seats
P1,Physics,L1,Lecture,Mon,9:00am,9:50am,,12
P1,Physics,D1,Discussion,Tu,9:00,9:50,1A,0
P1,Physics,D2,Discussion,Fr,9:00,9:50,1B,4
M3,Mechanics,L1,Lecture,Tue,9:00,9:50,2A,3
M3,Mechanics,L1,Lecture,Someday,9:00,9:50,2A,3
M3,Mechanics,L1,Lecture,Thu,11:00,10:00,2A,3`);
const plan = parseCsv('Code,Semester,Credits,Prerequisites\nP1,1,4,\nM3,3,5,-');

test('import: a foreign file becomes a solvable dataset and bad rows are listed', () => {
  const { data, skipped } = buildDataset({
    title: 'Test', timetable, timetableMap: guessMapping(timetable.header, TIMETABLE_FIELDS),
    plan, planMap: guessMapping(plan.header, PLAN_FIELDS),
  });
  assert.deepEqual(skipped.map((s) => [s.line, s.reason]), [[6, 'day'], [7, 'time']]);
  assert.deepEqual(validate(data), []);
  const ds = prepare(data);
  const r = solve(ds, '2A', workload(ds, '2A', ['P1']), { useSeats: true });
  assert.equal(r.fits, true);
  assert.deepEqual(r.chosen.find((c) => c.code === 'P1').sections, ['P1 L1 lecture', 'P1 D2 discussion']);
});

test('import works without a plan, and broken JSON is refused', () => {
  const { data } = buildDataset({ title: 'T', timetable, timetableMap: guessMapping(timetable.header, TIMETABLE_FIELDS) });
  assert.equal(data.hasPlan, false);
  assert.deepEqual(validate({ ...data, courses: [] }).length > 0, true);
  assert.deepEqual(validate({}), ['format']);
});

test('exports: spreadsheet formulas are defused, calendar is folded and marked', () => {
  assert.equal(toCsv([['=1+1', 'a"b', 'x,y']]), '\uFEFF\'=1+1,"a""b","x,y"\r\n');
  const ics = toIcs({
    monday: '2027-09-06', weeks: 14, mark: '[estimate]', note: 'Times come from an earlier term; check them. '.repeat(3), stamp: '20270101T000000Z',
    events: [
      { day: 2, start: 480, end: 600, title: 'Statika, előadás', room: 'A1' },
      { day: 1, start: 480, end: 600, title: 'Lab', weeks: 'even' },
      { day: 7, start: 480, end: 600, title: 'Block', weeks: [3] },
    ],
  });
  assert.ok(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  assert.match(ics, /DTSTART:20270907T080000/);
  assert.match(ics, /DTSTART:20270913T080000\r\nDTEND:20270913T100000\r\nRRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=7/);
  assert.match(ics, /DTSTART:20270926T080000/);
  assert.match(ics, /SUMMARY:\[estimate\] Statika\\, előadás/);
  assert.equal(ics.match(/DESCRIPTION:Times/g).length, 3);
});

test('links survive a round trip and damaged ones do not throw', () => {
  const s = { d: 'miskolc', g: '2BG1', f: ['GEMAN114-B2', 'A&B'] };
  assert.deepEqual(fromHash(toHash(s)), s);
  assert.deepEqual(fromHash('#g=x&f=[oops'), { g: 'x' });
});
