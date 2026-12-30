// Readers for files other timetabling systems export. Formats were taken from the
// sources of FET 7.14 and of UniTime's CPSolver 1.4, and from the OneRoster 1.1 CSV tables.
// People in these files are used only to find out who is busy; their names are never kept.
import { parseCsv, parseDays, parseTime, fold } from './csv.js';

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, x, n) => (n ? ENTITY[n] ?? all : String.fromCodePoint(d ? Number(d) : parseInt(x, 16))));

/** A small XML reader without DTD support: { name, attrs, kids, text }. Throws on broken nesting. */
export function parseXml(src) {
  const root = { name: '', attrs: {}, kids: [], text: '' };
  const stack = [root];
  const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>[]*>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let at = 0;
  for (let m; (m = token.exec(src)); at = token.lastIndex) {
    if (m.index !== at) break;
    const top = stack.at(-1);
    if (m[6]) top.text += decode(m[6]);
    else if (m[1] != null) top.text += m[1];
    else if (m[2]) {
      if (top.name !== m[2] || stack.length < 2) throw new Error(`XML: </${m[2]}>`);
      stack.pop();
    } else if (m[3]) {
      const node = { name: m[3], attrs: {}, kids: [], text: '' };
      for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[a[1]] = decode(a[2] ?? a[3]);
      top.kids.push(node);
      if (!m[5]) stack.push(node);
    }
  }
  if (at !== src.length || stack.length !== 1 || !root.kids.length) throw new Error('XML');
  return root.kids[0];
}
const kids = (node, name) => node?.kids.filter((k) => k.name === name) ?? [];
const kid = (node, name) => node?.kids.find((k) => k.name === name);
const val = (node, name) => kid(node, name)?.text.trim() ?? '';

/** Which reader fits these files? [{ name, text }] -> 'fet' | 'unitime' | 'oneroster' | null */
export function sniff(files) {
  if (files.some((f) => /<fet[\s>]/.test(f.text.slice(0, 2000)))) return 'fet';
  if (files.some((f) => /<timetable[\s>]/.test(f.text.slice(0, 4000)))) return 'unitime';
  if (files.some((f) => tableOf(f) === 'classes')) return 'oneroster';
  return null;
}
const headerOf = (f) => f.text.split(/\r?\n/, 1)[0].toLowerCase();
const tableOf = (f) => (!/sourcedid/.test(headerOf(f)) ? null : /classtype/.test(headerOf(f)) ? 'classes' : /coursecode/.test(headerOf(f)) ? 'courses' : /startdate/.test(headerOf(f)) ? 'academicSessions' : null);

/** "08:00-09:30", "3. 10.15", "14" -> { start, end } as far as the name tells. */
function periodTimes(names) {
  const list = names.map((name) => {
    const clock = [...name.matchAll(/\d{1,2}[:.]\d{2}/g)].map((m) => parseTime(m[0]));
    return { name, start: clock[0] ?? null, end: clock[1] ?? null };
  });
  // Plain numbers are clock hours only if they cannot be a count of periods.
  if (list.every((p) => p.start == null) && names.every((n) => /^\d{1,2}$/.test(n.trim())) && Number(names[0]) >= 6) list.forEach((p) => (p.start = Number(p.name) * 60));
  // Only the start is named: every period is taken to last as long as the shortest step between two starts.
  const steps = list.slice(1).map((p, i) => p.start - list[i].start).filter((n) => n > 0);
  const length = list.every((p) => p.start != null) && steps.length ? Math.min(...steps) : 60;
  list.forEach((p) => { if (p.start != null && p.end == null) p.end = Math.min(p.start + length, 1440); });
  return list;
}
const filled = (p) => p && p.start != null && p.end != null && p.end > p.start;

/** FET: the "…_data_and_timetable.fet" file that a finished timetable is saved to. */
export function readFet(text, given) {
  const root = parseXml(text.replace(/^\uFEFF/, ''));
  if (root.name !== 'fet') throw new Error('FET');
  const dayNames = kids(kid(root, 'Days_List'), 'Day').map((d) => val(d, 'Name'));
  const read = dayNames.map((d) => parseDays(d)?.[0] ?? null);
  // Unknown day names are taken in order, starting on Monday.
  const days = read.every(Boolean) && new Set(read).size === read.length ? read : dayNames.map((_, i) => i + 1);
  const hourNames = kids(kid(root, 'Hours_List'), 'Hour').map((d) => val(d, 'Name'));
  const periods = given ?? periodTimes(hourNames);
  const skipped = [];
  if (days.length > 7) return { periods, courses: [], sections: [], cohorts: [], skipped: [{ file: 'timetable', line: 1, reason: 'day' }] };

  // Years contain groups, groups contain subgroups. Groups are what a student calls "my group".
  const groupsOf = new Map();
  const leaves = new Map();
  const size = new Map();
  const add = (map, key, values) => map.set(key, new Set([...(map.get(key) ?? []), ...values]));
  for (const year of kids(kid(root, 'Students_List'), 'Year')) {
    const y = val(year, 'Name');
    const groups = kids(year, 'Group');
    if (!groups.length) { add(groupsOf, y, [y]); add(leaves, y, [y]); size.set(y, Number(val(year, 'Number_of_Students')) || null); }
    for (const group of groups) {
      const g = val(group, 'Name');
      const subs = kids(group, 'Subgroup').map((s) => val(s, 'Name'));
      size.set(g, Number(val(group, 'Number_of_Students')) || null);
      for (const n of [y, g, ...subs]) add(groupsOf, n, [g]);
      add(leaves, y, subs.length ? subs : [g]);
      add(leaves, g, subs.length ? subs : [g]);
      for (const s of subs) add(leaves, s, [s]);
    }
  }
  const timeOf = new Map();
  for (const c of kids(kid(root, 'Time_Constraints_List'), 'ConstraintActivityPreferredStartingTime')) {
    if (val(c, 'Active') !== 'false' && Number(val(c, 'Weight_Percentage') || 100) === 100) timeOf.set(val(c, 'Activity_Id'), [dayNames.indexOf(val(c, 'Preferred_Day') || val(c, 'Day')), hourNames.indexOf(val(c, 'Preferred_Hour') || val(c, 'Hour'))]);
  }
  const roomOf = new Map(kids(kid(root, 'Space_Constraints_List'), 'ConstraintActivityPreferredRoom').filter((c) => val(c, 'Active') !== 'false').map((c) => [val(c, 'Activity_Id'), val(c, 'Room')]));
  const span = (d, from, to) => (filled(periods[from]) && filled(periods[to]) && days[d] ? { day: days[d], start: periods[from].start, end: periods[to].end } : null);

  // When teachers, students or rooms are marked as not available.
  const away = new Map();
  let closed = [];
  const spans = (c, tag) => kids(c, tag).map((x) => { const i = hourNames.indexOf(val(x, 'Hour')); return span(dayNames.indexOf(val(x, 'Day')), i, i); }).filter(Boolean);
  for (const c of [...(kid(root, 'Time_Constraints_List')?.kids ?? []), ...(kid(root, 'Space_Constraints_List')?.kids ?? [])]) {
    if (val(c, 'Active') === 'false') continue;
    if (c.name === 'ConstraintBreakTimes') closed = closed.concat(spans(c, 'Break_Time'));
    const who = { ConstraintTeacherNotAvailableTimes: ['t', 'Teacher'], ConstraintStudentsSetNotAvailableTimes: ['s', 'Students'], ConstraintRoomNotAvailableTimes: ['r', 'Room'] }[c.name];
    if (who) for (const n of who[0] === 's' ? leaves.get(val(c, 'Students')) ?? [] : [val(c, who[1])]) away.set(`${who[0]} ${n}`, [...(away.get(`${who[0]} ${n}`) ?? []), ...spans(c, 'Not_Available_Time')]);
  }

  const made = new Map();
  kids(kid(root, 'Activities_List'), 'Activity').forEach((a) => {
    if (val(a, 'Active') === 'false') return;
    const id = val(a, 'Id');
    const skip = (reason) => skipped.push({ file: 'timetable', line: Number(id), reason, unit: 'activity' });
    const code = val(a, 'Subject');
    if (!code) return skip('code');
    const [d, h] = timeOf.get(id) ?? [-1, -1];
    if (d < 0 || h < 0) return skip('unplaced');
    const meeting = span(d, h, h + (Number(val(a, 'Duration')) || 1) - 1);
    if (!meeting) return skip('time');
    const part = fold(kids(a, 'Activity_Tag').map((t) => t.text.trim()).filter(Boolean).join(' ')) || 'class';
    const students = kids(a, 'Students').map((s) => s.text.trim()).sort();
    // Lessons of one subject for the same students belong together; other students have a parallel section.
    const key = JSON.stringify([code, part, students]);
    if (!made.has(key)) made.set(key, { id: `${code} ${part} ${id}`, code, part, cohorts: [], meetings: [], room: null, seats: null, need: new Set() });
    const s = made.get(key);
    s.meetings.push(meeting);
    for (const n of students) for (const g of groupsOf.get(n) ?? [n]) if (!s.cohorts.includes(g)) s.cohorts.push(g);
    const room = roomOf.get(id);
    if (room) { s.room = s.room && s.room !== room ? `${s.room}, ${room}` : room; s.need.add(`r ${room}`); }
    for (const t of kids(a, 'Teacher')) s.need.add(`t ${t.text.trim()}`);
    for (const n of students) for (const l of leaves.get(n) ?? [n]) s.need.add(`s ${l}`);
  });
  const sections = [...made.values()].map(({ need, ...s }) => ({
    ...s,
    busy: [...closed, ...[...need].flatMap((n) => away.get(n) ?? [])],
    shares: [...made.values()].filter((o) => o.id !== s.id && [...need].some((n) => o.need.has(n))).map((o) => o.id),
  }));
  return { periods, skipped, sections, sizes: size, courses: [...new Set(sections.map((s) => s.code))].map((code) => ({ code, name: code })) };
}

/** UniTime: the solver XML (Solver > Export XML) of a finished timetable. */
export function readUnitime(text) {
  const root = parseXml(text.replace(/^\uFEFF/, ''));
  if (root.name !== 'timetable' || !kid(root, 'classes')) throw new Error('UniTime');
  const skipped = [];
  const rooms = new Map(kids(kid(root, 'rooms'), 'room').map((r) => [r.attrs.id, r.attrs.name]));
  const configs = new Map(kids(kid(root, 'configurations'), 'config').map((c) => [c.attrs.id, c.attrs.offering]));
  const chosen = (list) => list.filter((x) => x.attrs.solution === 'true');
  const weeksOf = (bits) => [...new Set([...(bits ?? '')].flatMap((b, i) => (b === '1' ? [Math.floor(i / 7) + 1] : [])))];
  const list = kids(kid(root, 'classes'), 'class');
  const dates = (c) => c.attrs.dates ?? chosen(kids(c, 'date'))[0]?.attrs.pattern ?? kids(c, 'date').find((d) => d.attrs.id === chosen(kids(c, 'time'))[0]?.attrs.date)?.attrs.pattern;
  const term = new Set(list.flatMap((c) => weeksOf(dates(c))));
  const first = Math.min(...term);
  const sections = [];
  const courses = new Map();
  list.forEach((c) => {
    const { id, name } = c.attrs;
    const skip = (reason) => skipped.push({ file: 'timetable', line: Number(id) || 0, reason, unit: 'class' });
    const time = chosen(kids(c, 'time'))[0];
    if (!time) return skip('unplaced');
    const bits = time.attrs.days ?? '';
    const start = Number(time.attrs.start) * 5; // five-minute slots counted from midnight
    const end = start + Number(time.attrs.length) * 5 - (Number(time.attrs.breakTime) || 0);
    if (!/^[01]{7}$/.test(bits) || !bits.includes('1')) return skip('day');
    if (!(start >= 0 && end > start && end <= 1440)) return skip('time');
    // "ENGL 101 Lec 2" -> course, type, number. Without names the offering id has to do.
    const m = name?.match(/^(.*\S)\s+(\S*[^\d\s]\S*)\s+(\S+)$/);
    const offering = c.attrs.offering ?? configs.get(c.attrs.config) ?? id;
    const code = m?.[1] ?? `offering ${offering}`;
    const weeks = weeksOf(dates(c));
    if (!courses.has(code)) courses.set(code, { code, name: code });
    sections.push({
      id, code, part: m ? fold(m[2]) : 'class', subpart: c.attrs.subpart,
      config: c.attrs.config ?? null, parent: c.attrs.parent ?? null, cohorts: [], room: chosen(kids(c, 'room')).map((r) => rooms.get(r.attrs.id) ?? r.attrs.id).join(', ') || null, seats: null,
      meetings: [...bits].flatMap((b, i) => (b === '1' ? [{ day: i + 1, start, end, ...(weeks.length && weeks.length < term.size && { weeks: weeks.map((w) => w - first + 1) }) }] : [])),
    });
  });
  // A course may have two subparts of one type, such as a lecture and a second weekly lecture.
  const subparts = new Map();
  for (const s of sections) {
    const key = JSON.stringify([s.code, s.config, s.part]);
    if (!subparts.has(key)) subparts.set(key, []);
    const list = subparts.get(key);
    if (!list.includes(s.subpart)) list.push(s.subpart);
    if (list.indexOf(s.subpart)) s.part += ` ${list.indexOf(s.subpart) + 1}`;
    delete s.subpart;
  }
  const known = new Set(sections.map((s) => s.id));
  for (const s of sections) if (!known.has(s.parent)) delete s.parent;
  return { periods: null, skipped, sections, courses: [...courses.values()] };
}

/** OneRoster 1.1 CSV: classes.csv with courses.csv. The standard has periods but no clock times, so `given` supplies them. */
export function readOneRoster(files, given, term) {
  const table = (name) => {
    const f = files.find((x) => tableOf(x) === name);
    if (!f) return [];
    const { header, rows } = parseCsv(f.text);
    const cols = header.map((x) => x.toLowerCase());
    return rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i] ?? ''])));
  };
  const split = (s) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const live = (r) => !/^(tobedeleted|inactive)$/i.test(r.status ?? '');
  const catalogue = new Map(table('courses').filter(live).map((c) => [c.sourcedid, c]));
  const sessions = new Map(table('academicSessions').map((s) => [s.sourcedid, s.title]));
  const classes = table('classes').filter((c) => live(c) && c.classtype.toLowerCase() !== 'homeroom');
  const terms = [...new Set(classes.flatMap((c) => split(c.termsourcedids)))].map((id) => ({ id, title: sessions.get(id) || id }));
  const now = term ?? terms[0]?.id;
  const inTerm = classes.map((c, i) => [c, i]).filter(([c]) => !terms.length || split(c.termsourcedids).includes(now));
  const names = [...new Set(inTerm.flatMap(([c]) => split(c.periods)))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const periods = names.map((name) => given?.find((p) => p.name === name) ?? { name, days: [], start: null, end: null });
  const skipped = [];
  const courses = new Map();
  const sections = [];
  for (const [c, i] of inTerm) {
    const skip = (reason) => skipped.push({ file: 'timetable', line: i + 2, reason });
    const course = catalogue.get(c.coursesourcedid);
    const code = course?.coursecode || c.coursesourcedid;
    if (!code) { skip('code'); continue; }
    const mine = split(c.periods).map((n) => periods.find((p) => p.name === n));
    if (!mine.length) { skip('period'); continue; }
    if (!mine.every((p) => filled(p) && p.days?.length)) { skip('time'); continue; }
    if (!courses.has(code)) courses.set(code, { code, name: course?.title || c.title || code });
    sections.push({ id: c.sourcedid, code, part: 'class', cohorts: [], room: c.location || null, seats: null, meetings: mine.flatMap((p) => p.days.map((day) => ({ day, start: p.start, end: p.end }))) });
  }
  return { periods, terms, term: now, skipped, sections, courses: [...courses.values()] };
}
