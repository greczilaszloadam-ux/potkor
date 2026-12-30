// Turns a spreadsheet export from any university into the Second Lap format.
// Everything runs in the browser; rows that cannot be read are reported, not guessed.

/** RFC 4180 parser that also detects ; and tab separated files. */
export function parseCsv(text) {
  const src = text.replace(/^\uFEFF/, '');
  const first = src.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  const sep = [',', ';', '\t'].map((c) => [first.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') cell += src[++i];
      else quoted = false;
    } else if (c === '"' && cell.trim() === '') {
      cell = '';
      quoted = true;
    } else if (c === sep) {
      row.push(cell.trim());
      cell = '';
    } else if (c === '\n') {
      rows.push([...row, cell.trim()]);
      row = [];
      cell = '';
    } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  const [header = [], ...body] = rows.filter((r) => r.some(Boolean));
  return { header, rows: body };
}

export const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Fields of the timetable file and of the optional plan file, with common header names. */
export const TIMETABLE_FIELDS = {
  code: { required: true, names: ['code', 'course', 'course code', 'course id', 'course_id', 'module', 'module code', 'subject code', 'targykod', 'kurzus kodja'] },
  day: { required: true, names: ['day', 'days', 'weekday', 'nap', 'tag', 'dia', 'jour'] },
  start: { required: true, names: ['start', 'start time', 'start_time', 'begin', 'from', 'time', 'kezdes', 'idopont', 'beginn', 'hora inicio'] },
  end: { required: false, names: ['end', 'end time', 'end_time', 'to', 'finish', 'vege', 'befejezes', 'ende', 'hora fin'] },
  name: { required: false, names: ['name', 'title', 'course name', 'course title', 'module title', 'targynev', 'nev'] },
  section: { required: false, names: ['section', 'section id', 'section_id', 'crn', 'class', 'course section', 'kurzuskod', 'kurzus'] },
  part: { required: false, names: ['type', 'part', 'kind', 'component', 'class type', 'tipus', 'kurzustipus', 'jelleg'] },
  weeks: { required: false, names: ['weeks', 'week', 'week pattern', 'hetek', 'het'] },
  group: { required: false, names: ['group', 'study group', 'cohort', 'tankor', 'csoport'] },
  room: { required: false, names: ['room', 'location', 'venue', 'terem', 'hely'] },
  seats: { required: false, names: ['seats', 'open seats', 'open_seats', 'available', 'seats available', 'szabad hely', 'szabad helyek'] },
};
export const PLAN_FIELDS = {
  code: { required: true, names: TIMETABLE_FIELDS.code.names },
  sem: { required: true, names: ['semester', 'sem', 'term', 'plan semester', 'felev', 'ajanlott felev'] },
  name: { required: false, names: TIMETABLE_FIELDS.name.names },
  credits: { required: false, names: ['credits', 'credit', 'ects', 'units', 'kredit'] },
  pre: { required: false, names: ['prerequisites', 'prerequisite', 'prereq', 'requires', 'elofeltetel', 'elofeltetelek'] },
  track: { required: false, names: ['track', 'specialisation', 'specialization', 'major', 'szakirany', 'specializacio'] },
};

/** Suggests a column for every field: { field: columnIndex | -1 }. */
export function guessMapping(header, fields) {
  const cols = header.map(fold);
  const used = new Set();
  const map = {};
  for (const [field, { names }] of Object.entries(fields)) {
    const hit = names.map((n) => cols.indexOf(n)).find((i) => i >= 0 && !used.has(i)) ?? -1;
    if (hit >= 0) used.add(hit);
    map[field] = hit;
  }
  return map;
}

// Full names and unambiguous short forms only. A bare "T" or "S" is refused.
const DAY_WORDS = [
  ['mon', 'monday', 'mo', 'm', 'hetfo', 'h', 'montag', 'lunes', 'lundi'],
  ['tue', 'tues', 'tuesday', 'tu', 'kedd', 'k', 'dienstag', 'martes', 'mardi'],
  ['wed', 'wednesday', 'we', 'w', 'szerda', 'sze', 'sz', 'mittwoch', 'miercoles', 'mercredi'],
  ['thu', 'thur', 'thurs', 'thursday', 'th', 'csutortok', 'cs', 'csut', 'donnerstag', 'jueves', 'jeudi'],
  ['fri', 'friday', 'fr', 'f', 'pentek', 'p', 'freitag', 'viernes', 'vendredi'],
  ['sat', 'saturday', 'sa', 'szombat', 'szo', 'samstag', 'sabado', 'samedi'],
  ['sun', 'sunday', 'su', 'vasarnap', 'v', 'sonntag', 'domingo', 'dimanche'],
];

/** "Mon/Wed", "MWF", "TuTh", "Kedd", "3" -> ISO day numbers, or null. */
export function parseDays(text) {
  const t = fold(text).replace(/\./g, '');
  if (!t) return null;
  const word = (w) => (/^[1-7]$/.test(w) ? Number(w) : DAY_WORDS.findIndex((d) => d.includes(w)) + 1);
  const parts = t.split(/[\s,;/&+]+/).filter(Boolean).map(word);
  if (parts.every(Boolean)) return parts;
  const run = t.match(/^(?:m|tu|w|th|f|sa|su)+$/) && t.match(/tu|th|sa|su|m|w|f/g);
  return run ? run.map(word) : null;
}

/** "8:00", "0800", "1:30pm", "14.15", "8" -> minutes after midnight, or null. */
export function parseTime(text) {
  const m = fold(text).match(/^(\d{1,2})(?:[:.h]?(\d{2}))?(?::\d{2})?\s*([ap])?\.?m?\.?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3] && (h < 1 || h > 12)) return null;
  if (m[3] === 'p' && h < 12) h += 12;
  if (m[3] === 'a' && h === 12) h = 0;
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** "", "all", "odd", "páratlan", "1-6, 8" -> undefined | "odd" | "even" | number[], or null if unreadable. */
export function parseWeeks(text) {
  const t = fold(text ?? '');
  if (!t || ['all', 'every', 'weekly', 'minden', 'heti'].includes(t)) return undefined;
  if (['odd', 'a', 'week a', 'paratlan'].includes(t)) return 'odd';
  if (['even', 'b', 'week b', 'paros'].includes(t)) return 'even';
  const out = [];
  for (const p of t.split(/[,;\s]+/).filter(Boolean)) {
    const m = p.match(/^(\d{1,2})(?:[-–](\d{1,2}))?$/);
    if (!m || (m[2] && Number(m[2]) < Number(m[1]))) return null;
    for (let w = Number(m[1]); w <= Number(m[2] ?? m[1]); w++) out.push(w);
  }
  return out;
}

const reader = (map) => (row, field) => (map[field] >= 0 ? row[map[field]] ?? '' : '');

/** "A, B or C" -> ["A", ["B", "C"]] */
export function parsePre(text) {
  if (!text || /^[-–—]$/.test(text.trim())) return [];
  return text
    .split(/[,;&]|\band\b|\bés\b/i)
    .map((r) => r.split(/\bor\b|\bvagy\b|\|/i).map((c) => c.trim()).filter(Boolean))
    .filter((r) => r.length)
    .map((r) => (r.length > 1 ? r : r[0]));
}

/**
 * Builds a dataset. `plan` is optional: without it the student picks their
 * courses by hand. Returns { data, skipped: [{ file, line, reason }] }.
 */
export function buildDataset({ title, timetable, timetableMap, plan, planMap, seasons = 2, season = 1 }) {
  const skipped = [];
  const courses = new Map();
  const sections = new Map();
  const get = reader(timetableMap);
  timetable.rows.forEach((row, i) => {
    const skip = (reason) => skipped.push({ file: 'timetable', line: i + 2, reason });
    const code = get(row, 'code');
    if (!code) return skip('code');
    const days = parseDays(get(row, 'day'));
    if (!days) return skip('day');
    const range = get(row, 'start').split(/\s*[-–]\s*/);
    const start = parseTime(range[0]);
    const end = parseTime(get(row, 'end') || range[1] || '');
    if (start == null || end == null || end <= start) return skip('time');
    const weeks = parseWeeks(get(row, 'weeks'));
    if (weeks === null) return skip('weeks');
    const seats = get(row, 'seats');
    if (seats && !/^\d+$/.test(seats)) return skip('seats');

    if (!courses.has(code)) courses.set(code, { code, name: { en: get(row, 'name') || code }, credits: 1, sem: 1, track: null, pre: [], noPlan: true });
    const part = fold(get(row, 'part')) || 'class';
    const own = get(row, 'section') || `${days.join('')}-${start}-${get(row, 'room')}`;
    const key = JSON.stringify([code, part, own]);
    if (!sections.has(key)) {
      sections.set(key, { id: `${code} ${own}${get(row, 'part') ? ` ${part}` : ''}`, code, part, cohorts: [], meetings: [], room: get(row, 'room') || null, seats: seats ? Number(seats) : null });
    }
    const s = sections.get(key);
    const group = get(row, 'group');
    if (group && !s.cohorts.includes(group)) s.cohorts.push(group);
    for (const day of days) {
      const same = (m) => m.day === day && m.start === start && m.end === end && JSON.stringify(m.weeks) === JSON.stringify(weeks);
      if (!s.meetings.some(same)) s.meetings.push({ day, start, end, ...(weeks && { weeks }) });
    }
  });

  return assemble({ title, courses, sections: [...sections.values()], skipped, plan, planMap, seasons, season });
}

/** Joins sections from any reader with an optional curriculum. `courses` is a Map of code -> course. */
export function assemble({ title, courses, sections, skipped = [], plan, planMap, seasons = 2, season = 1, sizes }) {
  if (plan) {
    const p = reader(planMap);
    // Some systems know a course only by its name; the curriculum's code then stands for that name.
    const byName = new Map([...courses.values()].map((c) => [fold(c.name.en), c.code]));
    const planCodes = new Set(plan.rows.map((row) => p(row, 'code')));
    const alias = new Map();
    plan.rows.forEach((row, i) => {
      const skip = (reason) => skipped.push({ file: 'plan', line: i + 2, reason });
      let code = p(row, 'code');
      const same = !courses.has(code) && byName.get(fold(p(row, 'name')));
      if (code && same && !planCodes.has(same) && ![...alias.values()].includes(same)) {
        alias.set(code, same);
        code = same;
      }
      const sem = Number(p(row, 'sem'));
      const credits = p(row, 'credits') ? Number(p(row, 'credits').replace(',', '.')) : 1;
      if (!code) return skip('code');
      if (!Number.isInteger(sem) || sem < 1) return skip('semester');
      if (!(credits >= 0)) return skip('credits');
      courses.set(code, {
        code, credits, sem,
        name: { en: p(row, 'name') || courses.get(code)?.name.en || code },
        track: p(row, 'track') || null,
        pre: parsePre(p(row, 'pre')),
      });
    });
    const real = (r) => (Array.isArray(r) ? r.map(real) : alias.get(r) ?? r);
    for (const c of courses.values()) c.pre = real(c.pre);
  }

  const list = [...courses.values()];
  const planned = list.filter((c) => !c.noPlan);
  const cohorts = [];
  // A group belongs to the semester and track in which it attends the most courses.
  const terms = [...new Set(planned.map((c) => c.sem))].sort((a, b) => a - b).filter((sem) => ((sem - 1) % seasons) + 1 === season);
  const slots = terms.flatMap((sem) => {
    const tracks = [...new Set(planned.filter((c) => c.sem === sem && c.track).map((c) => c.track))];
    return (tracks.length ? tracks : [null]).map((track) => ({ sem, track, codes: new Set(planned.filter((c) => c.sem === sem && (!c.track || c.track === track)).map((c) => c.code)) }));
  });
  const home = new Map();
  for (const id of new Set(sections.flatMap((s) => s.cohorts))) {
    const mine = new Set(sections.filter((s) => s.cohorts.includes(id)).map((s) => s.code));
    const best = slots.map((slot) => [[...mine].filter((c) => slot.codes.has(c)).length, slot]).sort((a, b) => b[0] - a[0])[0];
    if (best?.[0]) home.set(id, best[1]);
  }
  for (const slot of slots) {
    const groups = [...home].filter(([, s]) => s === slot).map(([id]) => id);
    for (const id of groups.length ? groups : [`${slot.sem}${slot.track ? ` ${slot.track}` : ''}`]) cohorts.push({ id, sem: slot.sem, track: slot.track, ...(sizes?.get(id) && { size: sizes.get(id) }) });
  }
  return {
    data: {
      format: 'second-lap/1', title: { en: title }, sources: [], term: { label: title, season }, seasons,
      courses: list, cohorts, sections, hasPlan: planned.length > 0,
    },
    skipped,
  };
}

/** Checks a JSON dataset before use; returns a list of problems. */
export function validate(d) {
  const bad = [];
  if (d?.format !== 'second-lap/1') return ['format'];
  for (const key of ['courses', 'cohorts', 'sections']) if (!Array.isArray(d[key])) bad.push(key);
  if (bad.length) return bad;
  const codes = new Set(d.courses.map((c) => c.code));
  if (codes.size !== d.courses.length) bad.push('duplicate course code');
  if (new Set(d.sections.map((s) => s.id)).size !== d.sections.length) bad.push('duplicate section id');
  for (const c of d.courses) if (!(c.credits >= 0) || !(c.sem >= 1)) bad.push(`course ${c.code}`);
  const ids = new Set(d.sections.map((s) => s.id));
  for (const s of d.sections) {
    if ((s.shares ?? []).some((id) => !ids.has(id))) bad.push(`section ${s.id}: shares`);
    if (!codes.has(s.code)) bad.push(`section ${s.id}: unknown course`);
    if (!Array.isArray(s.cohorts)) bad.push(`section ${s.id}: cohorts`);
    const ok = (m) => m.day >= 1 && m.day <= 7 && m.start >= 0 && m.end > m.start && m.end <= 1440;
    if (!Array.isArray(s.meetings) || !s.meetings.every(ok)) bad.push(`section ${s.id}: meetings`);
  }
  return bad;
}
