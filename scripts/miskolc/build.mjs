// Builds data/miskolc-*.json from the public files. Usage:
//   node scripts/miskolc/build.mjs <raw dir> <data dir>
// The raw files name teachers. They stay outside the repository; the output holds
// only anonymous "busy" times.
import { writeFileSync } from 'node:fs';
import { timetableRows, docxRows } from './read.mjs';
import { ALIAS, ENGLISH } from './names.mjs';

const [raw, out] = process.argv.slice(2);
const BASE = 'https://orarend.uni-miskolc.hu/gek/';
const TERMS = [
  {
    file: 'miskolc-autumn', season: 1, dir: 'au26', label: { en: 'Autumn 2026/27', hu: '2026/27 ősz' },
    timetable: ['2026-27_elso_felev_osz/ELOZETES/geik_tszi_ora_napp_aktualis6_2026osz.doc', '2026-09-17'],
  },
  {
    file: 'miskolc-spring', season: 2, dir: 'sp26', label: { en: 'Spring 2025/26', hu: '2025/26 tavasz' },
    timetable: ['2025-26_masodik_felev_Tavasz/ELOZETES/geik_tszi_ora_napp_aktualis2_2025-26_2t.doc', '2026-02-24'],
  },
];
const PLANS = [
  ['au26', '2026-27_elso_felev_osz/Tanrendek/geik_nappali_tanrendek_2026-27_1osz_(Simon_G).docx', '2026-03-17'],
  ['sp27', '2026-27_masodik_felev_Tavasz/Magyar_tanrendek/geik-nappali-tanrendek_27tavasz-26-10-21.docx', '2026-10-21'],
];
const TRACKS = {
  'BG-A': { en: 'Materials technology', hu: 'Anyagtechnológia' },
  'BG-B': { en: 'Quality assurance', hu: 'Minőségbiztosítás' },
  'BG-C': { en: 'Machine tool design', hu: 'Szerszámgép- és célgéptervező' },
  'BG-E': { en: 'Engineering modelling', hu: 'Mérnöki modellező' },
  'BG-G': { en: 'Machine design', hu: 'Géptervező' },
  'BG-T': { en: 'Manufacturing technology', hu: 'Gépgyártástechnológia' },
  'BG-V': { en: 'Process equipment', hu: 'Vegyipari gépészet' },
};

const warn = (...a) => console.log('!', ...a);
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Timetable names are cut short, so every word may be a prefix of the curriculum word. */
const sameName = (short, full) => {
  const a = fold(ALIAS[short.toLowerCase()] ?? short).split(' ');
  const b = fold(full).split(' ');
  return a.length === b.length && a.every((w, i) => b[i] === w || (w.length > 2 && b[i].startsWith(w)));
};
const isCode = (s) => /^[A-Z]{2,}[A-Z0-9%_-]*\d/i.test(s);

// 1. Curriculum -------------------------------------------------------------
const courses = new Map();
const programmes = new Map(); // code -> programmes that teach it
for (const [dir] of PLANS) {
  for (const [track, codeCell, sem, nameCell, lec, prac, , credits, preCell] of docxRows(`${raw}/${dir}/plan.docx`)) {
    if (!codeCell || !/^\d$/.test(sem ?? '')) continue;
    const codes = codeCell.split(/\s*\n\s*|(?<=-B2)(?=GE)/).map((c) => c.trim()).filter(isCode);
    const prog = track.split('-')[0].trim();
    for (const c of codes) programmes.set(c, (programmes.get(c) ?? new Set()).add(prog));
    if (prog !== 'BG') continue;
    let names = nameCell.split('\n').map((n) => n.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (codes.length > 1) names = names.slice(-codes.length);
    else if (/%/.test(codeCell)) names = [Number(sem) > 4 ? 'Műszaki szaknyelv ' + codeCell.at(-1) + '.' : 'Idegen nyelv ' + codeCell.at(-1) + '.'];
    else names = [names.join(' ')];
    codes.forEach((code, i) => {
      if (/SzD|SzGy/.test(code)) return; // thesis and placement have no timetable
      const pres = [...(preCell ?? '').matchAll(/[A-Z]{2,}[A-Z0-9]*\d+[A-Z]*-B2|MEIOK\w+%\d/g)].map((m) => m[0]);
      const old = courses.get(code);
      const t = track === 'BG' ? null : track.slice(0, 4).toUpperCase().replace('BG-VE', 'BG-V');
      if (old) {
        old.tracks.push(t);
        return;
      }
      courses.set(code, {
        code, name: { en: ENGLISH[names[i]] ?? null, hu: names[i] }, credits: Number(credits) || 0, sem: Number(sem),
        tracks: [t], pre: codes.length > 1 ? [pres[i]].filter(Boolean) : pres,
        ...(codes.length > 1 && { choice: `elective-${sem}` }), hours: { lecture: Number(lec) || 0, practice: Number(prac) || 0 },
      });
    });
  }
}
for (const c of courses.values()) {
  if (!c.name.en) warn('no English name:', JSON.stringify(c.name.hu));
  for (const p of c.pre) if (!courses.has(p)) warn(`prerequisite ${p} of ${c.code} is not in the current plan; ignored`);
  c.pre = c.pre.filter((p) => courses.has(p));
}

// 2. Timetable --------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
for (const term of TERMS) {
  console.log(`\n== ${term.file}`);
  const rows = timetableRows(`${raw}/${term.dir}/t.doc`);
  const toMeeting = (r) => ({ day: r.day, start: r.start * 60, end: (r.start + r.hours) * 60, ...(r.mark && { weeks: r.mark.includes('1') ? 'odd' : 'even' }) });
  const mKey = (m) => `${m.day}/${pad(m.start / 60)}/${m.end}/${m.weeks ?? ''}`;
  const home = rows.filter((r) => /^[1-4]BG(\d|[ABCEGTV])$/.test(r.group));

  const cohorts = [...new Set(home.map((r) => r.group))].sort().map((id) => ({
    id, sem: Number(id[0]) * 2 - (term.season === 1 ? 1 : 0), size: Math.max(...home.filter((r) => r.group === id).map((r) => r.size)),
    track: /\d$/.test(id) ? null : `BG-${id.at(-1)}`,
  }));
  const small = cohorts.filter((c) => c.size <= 2).map((c) => c.id);
  console.log('cohorts', cohorts.map((c) => `${c.id}:${c.size}`).join(' '));

  const sections = [];
  const links = []; // who and what each section needs; never written out
  const used = new Set();
  for (const c of courses.values()) {
    if ((c.sem % 2 ? 1 : 2) !== term.season) continue;
    const named = rows.filter((r) => sameName(r.name, c.name.hu));
    const mine = named.filter((r) => /^\d+BG/.test(r.group) && !/BGI/.test(r.group));
    if (!mine.length) {
      const active = cohorts.some((k) => k.sem === c.sem && c.tracks.some((t) => !t || t === k.track));
      if (active) warn('not in timetable:', c.code, c.name.hu);
      continue;
    }
    // Sister programmes count only where their own curriculum lists the same course code.
    const sisters = [...programmes.get(c.code)].filter((p) => p !== 'BG');
    const dept = new Set(mine.map((r) => r.dept));
    const all = [...mine, ...named.filter((r) => dept.has(r.dept) && sisters.some((p) => new RegExp(`^\\d${p}`).test(r.group)) && !mine.includes(r))];
    all.forEach((r) => used.add(r));

    for (const [part, kind] of [['lecture', 'e'], ['practice', 'g']]) {
      const of = all.filter((r) => r.kind === kind);
      if (!of.length) continue;
      const bundles = new Map();
      for (const g of new Set(of.map((r) => r.group))) {
        const list = of.filter((r) => r.group === g);
        const timed = new Map(list.filter((r) => r.day).map((r) => [mKey(toMeeting(r)), toMeeting(r)]));
        if (!timed.size) {
          if (!small.includes(g)) warn('no time given:', term.file, c.name.hu, part, g);
          continue;
        }
        const need = c.hours[part];
        const total = [...timed.values()].reduce((n, m) => n + ((m.end - m.start) / 60) * (m.weeks ? 0.5 : 1), 0);
        const packs = total > need && timed.size > 1 ? [...timed.values()].map((m) => [m]) : [[...timed.values()]];
        if (total !== need) warn(`hours ${total} instead of ${need}:`, c.name.hu, part, g, [...timed.keys()].join(' '));
        for (const pack of packs) {
          const key = pack.map(mKey).sort().join('+');
          if (!bundles.has(key)) bundles.set(key, { meetings: pack, cohorts: new Set(), rows: [] });
          const b = bundles.get(key);
          b.cohorts.add(g);
          b.rows.push(...list.filter((r) => r.day && pack.some((m) => mKey(m) === mKey(toMeeting(r)))));
        }
      }
      for (const [key, b] of [...bundles].sort()) {
        const people = new Set(b.rows.map((r) => r.person));
        const depts = new Set(b.rows.map((r) => `${r.dept}ért`));
        const rooms = new Set(b.rows.map((r) => r.room).filter(Boolean));
        links.push({ people, depts, rooms, cohorts: b.cohorts, own: new Set(b.rows) });
        sections.push({
          id: `${c.code}/${part === 'lecture' ? 'L' : 'P'}/${key}`, code: c.code, part, cohorts: [...b.cohorts].sort(),
          meetings: b.meetings, room: [...rooms].sort().join(', ') || null, seats: null,
        });
      }
    }
  }
  // Another class of the same teacher, room or group blocks a move. If it is in the
  // dataset it is linked by id, so the check still holds after that class has moved.
  sections.forEach((s, i) => {
    const { people, depts, rooms, cohorts: groups, own } = links[i];
    const busy = new Map();
    const shares = new Set();
    for (const r of rows) {
      if (!r.day || own.has(r)) continue;
      if (!(groups.has(r.group) || people.has(r.person) || depts.has(r.person) || (r.room && rooms.has(r.room)))) continue;
      const owners = sections.filter((_, j) => links[j].own.has(r));
      if (owners.length) owners.forEach((o) => o !== s && shares.add(o.id));
      else busy.set(mKey(toMeeting(r)), toMeeting(r));
    }
    Object.assign(s, { busy: [...busy.values()], shares: [...shares] });
  });
  const left = new Set(home.filter((r) => !used.has(r)).map((r) => `${r.name.toLowerCase()} [${r.year}]`));
  console.log('timetable names without a curriculum course:', [...left].join(' | '));

  const data = {
    format: 'second-lap/1',
    title: { en: 'University of Miskolc, Mechanical Engineering BSc', hu: 'Miskolci Egyetem, gépészmérnöki alapszak' },
    timezone: 'Europe/Budapest',
    sources: [
      { label: { en: 'Timetable', hu: 'Órarend' }, url: BASE + term.timetable[0], date: term.timetable[1] },
      ...PLANS.map(([, p, date], i) => ({ label: { en: i ? 'Spring curriculum' : 'Autumn curriculum', hu: i ? 'Tavaszi tanrend' : 'Őszi tanrend' }, url: BASE + p, date })),
    ],
    term: { label: term.label, season: term.season }, seasons: 2, tracks: TRACKS,
    courses: [...courses.values()].map(({ tracks, hours, ...c }) => ({ ...c, track: tracks.includes(null) ? null : tracks })),
    cohorts: cohorts.filter((c) => c.size > 2), sections,
  };
  writeFileSync(`${out}/${term.file}.json`, JSON.stringify(data) + '\n');
  console.log(sections.length, 'sections,', data.cohorts.length, 'cohorts,', data.courses.length, 'courses');
}
