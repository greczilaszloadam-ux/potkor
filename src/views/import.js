import { h, download } from '../dom.js';
import { parseCsv, guessMapping, TIMETABLE_FIELDS, PLAN_FIELDS, buildDataset, validate } from '../csv.js';

const SAMPLE = `Course code,Course name,Section,Type,Day,Start,End,Weeks,Study group,Room,Open seats
PHY101,Physics,L1,Lecture,Mon,09:00,10:30,,,Hall 1,40
PHY101,Physics,A,Lab,Tue,09:00,10:30,odd,1A,Lab 2,0
PHY101,Physics,B,Lab,Fri,13:00,14:30,odd,1B,Lab 2,6
MEC201,Mechanics,L1,Lecture,Tue,09:00,10:30,,2A,Hall 3,12
MAT201,Calculus II,L1,Lecture,Wed,11:00,12:30,,2A,Hall 1,25
`;
const SAMPLE_PLAN = `Course code,Course name,Semester,Credits,Prerequisites
PHY101,Physics,1,5,
MEC201,Mechanics,3,6,
MAT201,Calculus II,3,5,
`;
const form = { files: {}, names: {}, maps: {}, name: '', seasons: 2, season: 1, problem: '' };

export function importView(ctx) {
  const { t } = ctx;
  const again = (focus) => ctx.set({}, { focus });
  const read = (kind, fields) => async (e) => {
    const [file] = e.target.files;
    if (!file) return;
    form.names[kind] = file.name;
    form.files[kind] = parseCsv(await file.text());
    form.maps[kind] = guessMapping(form.files[kind].header, fields);
    form.problem = '';
    if (kind === 'timetable') form.name = file.name.replace(/\.[^.]+$/, '');
    again(kind);
  };
  const readJson = async (e) => {
    const [file] = e.target.files;
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const bad = validate(data);
      if (bad.length) throw new Error(bad.slice(0, 3).join('; '));
      ctx.use({ sources: [], term: { label: '', season: 1 }, seasons: 2, ...data });
    } catch (err) {
      form.problem = err.message;
      again('json');
    }
  };
  const mapping = (kind, fields) => form.files[kind] && h('div', { class: 'map' }, Object.entries(fields).map(([field, { required }]) =>
    h('label', {}, h('span', {}, t.impFields[field], required && h('small', {}, ` ${t.required}`)),
      h('select', { id: `${kind}-${field}`, onchange: (e) => { form.maps[kind][field] = Number(e.target.value); again(`${kind}-${field}`); } },
        h('option', { value: -1, selected: form.maps[kind][field] < 0 }, t.none),
        form.files[kind].header.map((c, i) => h('option', { value: i, selected: form.maps[kind][field] === i }, `${c || i + 1}${form.files[kind].rows[0]?.[i] ? ` (${form.files[kind].rows[0][i].slice(0, 24)})` : ''}`))))));
  const complete = (kind, fields) => !form.files[kind] || Object.entries(fields).every(([f, { required }]) => !required || form.maps[kind][f] >= 0);

  let result = null;
  if (form.files.timetable && complete('timetable', TIMETABLE_FIELDS) && complete('plan', PLAN_FIELDS)) {
    result = buildDataset({ title: form.name || t.nav.import, timetable: form.files.timetable, timetableMap: form.maps.timetable, plan: form.files.plan, planMap: form.maps.plan, seasons: form.seasons, season: form.season });
  }
  const file = (id, label, accept, onchange, sub) => h('label', { class: 'file' }, h('strong', {}, label), sub && h('small', {}, sub), h('input', { type: 'file', id, accept, onchange }), form.names[id] && h('span', {}, form.names[id]));
  return h('div', { class: 'import' },
    h('h1', {}, t.impTitle), h('p', {}, t.impSub),
    h('p', { class: 'samples' }, h('button', { class: 'link', onclick: () => download('timetable-sample.csv', 'text/csv', SAMPLE) }, `${t.impSample}: ${t.impFile}`), ' ',
      h('button', { class: 'link', onclick: () => download('curriculum-sample.csv', 'text/csv', SAMPLE_PLAN) }, `${t.impSample}: ${t.impPlan}`)),
    h('div', { class: 'files' },
      h('div', {}, file('timetable', t.impFile, '.csv,.tsv,.txt', read('timetable', TIMETABLE_FIELDS)), form.files.timetable && h('h2', {}, t.impMap), mapping('timetable', TIMETABLE_FIELDS)),
      h('div', {}, file('plan', t.impPlan, '.csv,.tsv,.txt', read('plan', PLAN_FIELDS), t.impPlanSub), form.files.plan && h('h2', {}, t.impMap), mapping('plan', PLAN_FIELDS))),
    form.files.timetable && h('div', { class: 'row3' },
      h('label', {}, t.impName, h('input', { type: 'text', value: form.name, onchange: (e) => { form.name = e.target.value; again(); } })),
      h('label', {}, t.impParts, h('select', { id: 'seasons', onchange: (e) => { form.seasons = Number(e.target.value); form.season = Math.min(form.season, form.seasons); again('seasons'); } }, [1, 2, 3, 4].map((n) => h('option', { value: n, selected: n === form.seasons }, n)))),
      h('label', {}, t.impSeason, h('select', { id: 'season', onchange: (e) => { form.season = Number(e.target.value); again('season'); } }, t.impSeasons.slice(0, form.seasons).map((s, i) => h('option', { value: i + 1, selected: i + 1 === form.season }, s))))),
    result && h('div', { class: 'ready' }, h('p', { role: 'status' }, h('strong', {}, t.impRead(result.data.courses.length, result.data.sections.length))),
      result.skipped.length > 0 && h('details', { open: result.skipped.length < 6 }, h('summary', {}, t.impSkipped(result.skipped.length)), h('ul', {}, result.skipped.slice(0, 200).map((s) => h('li', {}, t.impLine(s.file, s.line, t.reasons[s.reason]))))),
      result.data.sections.length > 0 && h('p', {}, h('button', { onclick: () => ctx.use(result.data) }, t.impGo), ' ',
        h('button', { class: 'plain', onclick: () => download('second-lap.json', 'application/json', JSON.stringify(result.data, null, 1)) }, t.impSave))),
    h('div', { class: 'json' }, file('json', t.impJson, '.json', readJson)),
    form.problem && h('p', { role: 'alert', class: 'problem' }, `${t.impBad}: ${form.problem}`));
}
