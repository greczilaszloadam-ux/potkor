// Builds data/umd-spring.json from api.umd.io responses. Usage:
//   sh scripts/umd/fetch.sh <raw dir>  then  node scripts/umd/build.mjs <raw dir> <data dir> <date>
import { readFileSync, writeFileSync } from 'node:fs';
import { parseDays, parseTime } from '../../src/csv.js';

const [raw, out, date] = process.argv.slice(2);
const SEMESTER = '202701';
// Published four-year plan, Fall 2026. "ENES100 or ENES102" is read as ENES100 first,
// because ENES102 requires MATH140. General education slots have no fixed course.
const PLAN = {
  1: 'ENES100 MATH140 CHEM135', 2: 'ENES102 MATH141 PHYS161 ENME272', 3: 'ENES221 ENME202 MATH241 PHYS260 PHYS261',
  4: 'ENES220 ENES232 MATH246 PHYS270 PHYS271', 5: 'ENME331 ENME350 ENME382 ENME392',
  6: 'ENME332 ENME351 ENME361 ENME371', 7: 'ENME400 ENME472', 8: 'ENME462',
};
// Transcribed from the API's free text; courses outside the plan are left out.
const PRE = {
  ENES102: ['MATH140'], MATH141: ['MATH140'], ENES221: ['ENES102', 'MATH141', 'PHYS161'], MATH241: ['MATH141'],
  PHYS260: ['PHYS161', 'MATH141'], PHYS261: ['PHYS161'], ENES220: ['ENES102', 'MATH141', 'PHYS161'],
  ENES232: ['PHYS161', 'MATH141', 'CHEM135', 'ENES102'], MATH246: ['MATH141'], PHYS270: ['PHYS261', 'MATH241', 'PHYS260'],
  PHYS271: ['PHYS261'], ENME331: ['ENES232', 'ENES221'], ENME350: ['PHYS271', 'PHYS270'], ENME382: ['ENES100'],
  ENME392: ['MATH241', 'ENME202'], ENME332: ['ENME331'], ENME351: ['PHYS271', 'ENME350', 'PHYS270'],
  ENME361: ['ENES220', 'ENES221', 'MATH246', 'ENME202'], ENME371: ['ENES221'], ENME462: ['ENME361'],
  ENME472: ['ENME331', 'ENME361', 'ENME351', 'ENME371'],
};
const CO = {
  PHYS161: ['MATH141'], ENME272: ['MATH141'], ENME202: ['MATH141'], PHYS260: ['PHYS261'], PHYS270: ['PHYS271'], PHYS271: ['PHYS270'],
  ENME382: ['PHYS260', 'MATH241'], ENME371: ['ENME392'], ENME400: ['ENME361'], ENME472: ['ENME332'],
};
const load = (f) => JSON.parse(readFileSync(`${raw}/${f}.json`, 'utf8'));
const courses = [];
const sections = [];
for (const [sem, codes] of Object.entries(PLAN)) {
  for (const code of codes.split(' ')) {
    const [info] = load(`info-${code}`);
    const inFall = Array.isArray(load(`202608-${code}`));
    courses.push({
      code, name: { en: info.name }, credits: Number(info.credits), sem: Number(sem), track: null,
      pre: PRE[code] ?? [], co: CO[code] ?? [], seasons: inFall ? [1, 2] : [2],
    });
    for (const s of load(`${SEMESTER}-${code}`)) {
      const meetings = [];
      let complete = s.meetings.length > 0;
      for (const m of s.meetings) {
        const days = parseDays(m.days ?? '');
        const [start, end] = [parseTime(m.start_time ?? ''), parseTime(m.end_time ?? '')];
        if (!days || start == null || end == null) complete = false;
        else meetings.push(...days.map((day) => ({ day, start, end })));
      }
      if (!complete) {
        console.log('! no published time, left out:', s.section_id);
        continue;
      }
      const room = [...new Set(s.meetings.map((m) => `${m.building} ${m.room}`.trim()).filter(Boolean))].join(', ');
      sections.push({ id: s.section_id, code, part: 'section', cohorts: [], meetings, room: room || null, seats: Number(s.open_seats) });
    }
  }
}
const data = {
  format: 'second-lap/1', title: { en: 'University of Maryland, Mechanical Engineering BS', hu: 'University of Maryland, gépészmérnöki BS' },
  timezone: 'America/New_York',
  sources: [
    { label: { en: 'Class schedule and open seats (umd.io)', hu: 'Órarend és szabad helyek (umd.io)' }, url: `https://api.umd.io/v1/courses/sections?semester=${SEMESTER}`, date, asOf: true },
    { label: { en: 'Four-year plan', hu: 'Négyéves mintaterv' }, url: 'https://eng.umd.edu/sites/clark.umd.edu/files/resource_documents/Mechanical_Fall_2026_Grad_Plan.pdf', date: '2026-12-24', asOf: true },
  ],
  term: { label: { en: 'Spring 2027', hu: '2027 tavasz' }, season: 2 }, seasons: 2,
  courses, cohorts: [2, 4, 6, 8].map((sem) => ({ id: `semester ${sem}`, name: { en: `Semester ${sem}`, hu: `${sem}. félév` }, sem, track: null })), sections,
};
writeFileSync(`${out}/umd-spring.json`, JSON.stringify(data) + '\n');
console.log(courses.length, 'courses,', sections.length, 'sections');
