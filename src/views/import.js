import { h, download } from '../dom.js';
import { parseCsv, guessMapping, TIMETABLE_FIELDS, PLAN_FIELDS, buildDataset, assemble, validate, parseTime } from '../csv.js';
import { sniff, readFet, readUnitime, readOneRoster } from '../standards.js';
import { clock } from '../exports.js';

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
const form = { files: {}, names: {}, maps: {}, name: '', seasons: 2, season: 1, problem: '', std: null, source: 'csv' };

export function importView(ctx) {
  const { t } = ctx;
  const again = (focus) => ctx.set({}, { focus });
  const read = (kind, fields) => async (e) => {
    const [file] = e.target.files;
    if (!file) return;
    form.names[kind] = file.name;
    form.files[kind] = parseCsv(await file.text());
    form.maps[kind] = guessMapping(form.files[kind].header, fields);
    form.problem = form.files[kind].rows.length ? '' : t.impEmpty;
    if (form.problem) { delete form.files[kind]; delete form.names[kind]; return again(kind); }
    if (kind === 'timetable') {
      form.name = file.name.replace(/\.[^.]+$/, '');
      form.std = null;
      delete form.names.std;
    }
    again(kind);
  };
  const readJson = async (e) => {
    const [file] = e.target.files;
    if (!file) return;
    try {
      let data;
      try { data = JSON.parse(await file.text()); } catch { throw new Error(t.impNotOurs); }
      const bad = validate(data);
      if (bad.length) throw new Error(`${t.impNotOurs} (${bad.slice(0, 3).join('; ')})`);
      ctx.use({ sources: [], term: { label: '', season: 1 }, seasons: 2, ...data });
    } catch (err) {
      form.problem = err.message;
      again('json');
    }
  };
  // Files of other timetabling systems
  const parse = () => {
    const { kind, files, periods, term } = form.std;
    const main = files.find((f) => sniff([f]) === kind);
    form.std.read = kind === 'fet' ? readFet(main.text, periods) : kind === 'unitime' ? readUnitime(main.text) : readOneRoster(files, periods, term);
    form.std.periods = form.std.read.periods;
  };
  const readStd = async (e) => {
    const list = [...e.target.files];
    if (!list.length) return;
    try {
      const files = await Promise.all(list.map(async (f) => ({ name: f.name, text: await f.text() })));
      const kind = sniff(files);
      if (!kind) throw new Error(t.stdUnknown);
      form.std = { kind, files, periods: null, term: null };
      parse();
      form.problem = '';
      form.name = list[0].name.replace(/(_data_and_timetable)?\.[^.]+$/, '');
      form.names.std = list.map((f) => f.name).join(', ');
      delete form.files.timetable;
      delete form.names.timetable;
    } catch (err) {
      form.std = null;
      form.problem = err.message;
    }
    again('std');
  };
  const setPeriod = (i, patch, id) => { form.std.periods = form.std.periods.map((p, k) => (k === i ? { ...p, ...patch } : p)); parse(); again(id); };
  const periodTable = () => form.std?.periods?.length > 0 && h('div', { class: 'periods' }, h('h2', {}, t.stdPeriods), h('p', { class: 'note' }, form.std.kind === 'fet' ? t.stdPeriodsFet : t.stdPeriodsRoster),
    form.std.read.terms?.length > 1 && h('label', {}, `${t.stdTerm} `, h('select', { id: 'std-term', onchange: (e) => { form.std.term = e.target.value; parse(); again('std-term'); } }, form.std.read.terms.map((x) => h('option', { value: x.id, selected: x.id === form.std.read.term }, x.title)))),
    form.std.periods.map((p, i) => h('div', {}, h('strong', {}, p.name),
      ['start', 'end'].map((k) => h('label', {}, `${t.impFields[k]} `, h('input', { type: 'time', id: `p${i}-${k}`, value: p[k] == null ? '' : clock(p[k]), onchange: (e) => setPeriod(i, { [k]: e.target.value ? parseTime(e.target.value) : null }, `p${i}-${k}`) }))),
      p.days && h('span', { class: 'days' }, t.days.map((d, k) => h('label', {}, h('input', { type: 'checkbox', id: `p${i}-d${k}`, checked: p.days.includes(k + 1), onchange: (e) => setPeriod(i, { days: e.target.checked ? [...p.days, k + 1].sort() : p.days.filter((x) => x !== k + 1) }, `p${i}-d${k}`) }), ` ${d}`))))));
  const mapping = (kind, fields) => form.files[kind] && h('div', { class: 'map' }, h('h2', {}, t.impMap), Object.entries(fields).map(([field, { required }]) =>
    h('label', {}, h('span', {}, t.impFields[field], required && h('small', {}, ` ${t.required}`)),
      h('select', { id: `${kind}-${field}`, onchange: (e) => { form.maps[kind][field] = Number(e.target.value); again(`${kind}-${field}`); } },
        h('option', { value: -1, selected: form.maps[kind][field] < 0 }, t.none),
        form.files[kind].header.map((c, i) => h('option', { value: i, selected: form.maps[kind][field] === i }, `${c || i + 1}${form.files[kind].rows[0]?.[i] ? ` (${form.files[kind].rows[0][i].slice(0, 24)})` : ''}`))))));
  const complete = (kind, fields) => !form.files[kind] || Object.entries(fields).every(([f, { required }]) => !required || form.maps[kind][f] >= 0);

  let result = null;
  if (form.files.timetable && complete('timetable', TIMETABLE_FIELDS) && complete('plan', PLAN_FIELDS)) {
    result = buildDataset({ title: form.name || t.nav.import, timetable: form.files.timetable, timetableMap: form.maps.timetable, plan: form.files.plan, planMap: form.maps.plan, seasons: form.seasons, season: form.season });
  }
  if (form.std && complete('plan', PLAN_FIELDS)) {
    const { courses, sections, skipped, sizes } = form.std.read;
    result = assemble({ title: form.name || t.nav.import, sections, sizes, skipped: [...skipped], plan: form.files.plan, planMap: form.maps.plan, seasons: form.seasons, season: form.season,
      courses: new Map(courses.map((c) => [c.code, { code: c.code, name: { en: c.name }, credits: 1, sem: 1, track: null, pre: [], noPlan: true }])) });
  }
  const file = (id, label, accept, onchange, sub, multiple) => h('label', { class: `file${form.names[id] ? ' has' : ''}` }, h('strong', {}, label), sub && h('small', {}, sub), h('span', { class: 'pick' }, form.names[id] ?? t.drop), h('input', { type: 'file', id, accept, multiple, onchange }));
  const sources = {
    csv: ['CSV', () => [file('timetable', t.impFile, '.csv,.tsv,.txt', read('timetable', TIMETABLE_FIELDS), t.impCsvSub), form.files.timetable && mapping('timetable', TIMETABLE_FIELDS)]],
    std: ['FET, UniTime, OneRoster', () => file('std', t.stdFile, '.fet,.xml,.csv', readStd, t.stdSub, true)],
    json: [t.impOwn, () => file('json', t.impJson, '.json', readJson, t.impJsonSub)],
  };
  return [
    h('section', { class: 'panel' }, h('h1', {}, t.impTitle), h('p', { class: 'lead', style: { 'margin-top': '1.1rem' } }, t.impSub),
      h('p', { style: { 'margin-top': '1.25rem' } }, h('button', { id: 'try-sample', onclick: () => {
      const files = { timetable: parseCsv(SAMPLE), plan: parseCsv(SAMPLE_PLAN) };
      Object.assign(form, { files, names: { timetable: 'timetable-sample.csv', plan: 'curriculum-sample.csv' }, name: 'timetable-sample', std: null, source: 'csv', problem: '',
        maps: { timetable: guessMapping(files.timetable.header, TIMETABLE_FIELDS), plan: guessMapping(files.plan.header, PLAN_FIELDS) } });
      again('try-sample');
    } }, t.impTry)),
      h('div', { class: 'samples' }, h('strong', {}, t.impSample), h('button', { class: 'link', onclick: () => download('timetable-sample.csv', 'text/csv', SAMPLE) }, t.impFile),
        h('button', { class: 'link', onclick: () => download('curriculum-sample.csv', 'text/csv', SAMPLE_PLAN) }, t.impPlan))),
    h('div', { class: 'body import' },
      h('div', { class: 'switch', role: 'group', 'aria-label': t.data }, Object.entries(sources).map(([key, [label]]) => h('button', { id: `source-${key}`, 'aria-pressed': String(form.source === key), onclick: () => { form.source = key; form.problem = ''; again(`source-${key}`); } }, label))),
    h('div', { class: 'files' },
      h('div', {}, sources[form.source][1]()),
      form.source !== 'json' && h('div', {}, file('plan', t.impPlan, '.csv,.tsv,.txt', read('plan', PLAN_FIELDS), t.impPlanSub), form.files.plan && mapping('plan', PLAN_FIELDS))),
    form.problem && h('p', { role: 'alert', class: 'problem' }, `${t.impBad}: ${form.problem}`),
    periodTable(),
    (form.files.timetable || form.std) && h('div', { class: 'row3' },
      h('label', {}, t.impName, h('input', { type: 'text', value: form.name, onchange: (e) => { form.name = e.target.value; again(); } })),
      h('label', {}, t.impParts, h('select', { id: 'seasons', onchange: (e) => { form.seasons = Number(e.target.value); form.season = Math.min(form.season, form.seasons); again('seasons'); } }, [1, 2, 3, 4].map((n) => h('option', { value: n, selected: n === form.seasons }, n)))),
      h('label', {}, t.impSeason, h('select', { id: 'season', onchange: (e) => { form.season = Number(e.target.value); again('season'); } }, t.impSeasons.slice(0, form.seasons).map((s, i) => h('option', { value: i + 1, selected: i + 1 === form.season }, s))))),
    result && h('div', { class: 'ready' }, h('p', { role: 'status' }, h('strong', {}, t.impRead(result.data.courses.length, result.data.sections.length))),
      result.skipped.length > 0 && h('details', { open: result.skipped.length < 6 }, h('summary', {}, t.impSkipped(result.skipped.length)), h('ul', {}, result.skipped.slice(0, 200).map((s) => h('li', {}, s.unit ? t.stdLine(s.unit, s.line, t.reasons[s.reason]) : t.impLine(s.file, s.line, t.reasons[s.reason]))))),
      result.data.sections.length > 0 && h('p', {}, h('button', { onclick: () => ctx.use(result.data) }, t.impGo), ' ',
        h('button', { class: 'plain', onclick: () => download('second-lap.json', 'application/json', JSON.stringify(result.data, null, 1)) }, t.impSave)))),
  ];
}
