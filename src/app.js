import { h } from './dom.js';
import { TEXT } from './i18n.js';
import { prepare } from './engine.js';
import { toHash, fromHash } from './exports.js';
import { studentView } from './views/student.js';
import { facultyView } from './views/faculty.js';
import { importView } from './views/import.js';
import { aboutView } from './views/about.js';
import { startGuide, stopGuide, unseen } from './guide.js';

const DATASETS = [
  ['miskolc-spring', { en: 'Miskolc, spring 2026', hu: 'Miskolc, 2026 tavasz' }],
  ['miskolc-autumn', { en: 'Miskolc, autumn 2026', hu: 'Miskolc, 2026 ősz' }],
  ['umd-spring', { en: 'Maryland, spring 2027', hu: 'Maryland, 2027 tavasz' }],
];
const VIEWS = { student: studentView, faculty: facultyView, import: importView, about: aboutView };
const $ = (id) => document.getElementById(id);

const state = { v: 'student', d: DATASETS[0][0], g: '', f: [], full: [], pick: [], seats: '', l: '' };
const loaded = new Map();

/** What every view receives. */
export const ctx = {
  state,
  get t() { return TEXT[state.l]; },
  get ds() { return loaded.get(state.d); },
  text: (v) => (v && typeof v === 'object' ? v[state.l] ?? v.en ?? Object.values(v)[0] : v ?? ''),
  course(code) { return this.text(this.ds.course.get(code)?.name) || code; },
  cohort(id) {
    const c = this.ds.cohort.get(id);
    const track = c.track && this.ds.tracks?.[c.track];
    return c.name ? this.text(c.name) : `${id} (${this.t.semester(c.sem)}${track ? `, ${this.text(track)}` : ''})`;
  },
  set(patch, { focus } = {}) {
    if (patch.d && patch.d !== state.d) Object.assign(state, { g: '', f: [], full: [], pick: [], seats: '' });
    Object.assign(state, patch);
    const url = this.link();
    if (patch.v) history.pushState(null, '', url);
    else history.replaceState(null, '', url);
    return render(focus);
  },
  link() {
    const { d, ...rest } = state;
    return toHash({ ...rest, d: d === 'own' ? '' : d });
  },
  say: (msg) => { $('live').textContent = msg; },
  use(data) {
    loaded.set('own', prepare(data));
    return this.set({ d: 'own', v: 'student' });
  },
};

async function load(id) {
  if (loaded.has(id)) return;
  const res = await fetch(`data/${id}.json`);
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status}`);
  loaded.set(id, prepare(await res.json()));
}

function readHash() {
  const s = fromHash(location.hash);
  const list = (x) => (Array.isArray(x) ? x : []);
  const word = (x) => (typeof x === 'string' ? x : '');
  state.v = Object.hasOwn(VIEWS, word(s.v)) ? s.v : 'student';
  state.d = DATASETS.some(([id]) => id === s.d) ? s.d : DATASETS[0][0];
  state.l = s.l === 'hu' || s.l === 'en' ? s.l : state.l || (navigator.language?.startsWith('hu') ? 'hu' : 'en');
  Object.assign(state, { g: word(s.g), f: list(s.f), full: list(s.full), pick: list(s.pick), seats: word(s.seats) });
}

/** Drops anything a link may contain that this dataset does not have. */
function tidy(ds) {
  if (!ds.cohort.has(state.g)) state.g = (ds.cohorts.find((c) => c.sem > ds.term.season) ?? ds.cohorts[0])?.id ?? '';
  state.f = state.f.filter((c) => ds.course.has(c));
  state.pick = state.pick.filter((c) => ds.course.has(c));
  state.full = state.full.filter((id) => ds.index.has(id));
}

let turn = 0;
async function render(focus) {
  const mine = ++turn;
  const { t } = ctx;
  document.documentElement.lang = state.l;
  document.title = `${t.name} · ${t.nav[state.v]}`;
  const options = [...DATASETS, ...(loaded.has('own') ? [['own', loaded.get('own').title]] : [])];
  $('top').replaceChildren(
    h('a', { class: 'brand', href: toHash({ v: 'student', l: state.l }) }, h('img', { src: 'icon.svg', alt: '', width: 30, height: 30 }), t.name),
    h('nav', { 'aria-label': t.name }, Object.entries(t.nav).map(([v, label]) =>
      h('button', { 'aria-current': v === state.v ? 'page' : null, onclick: () => ctx.set({ v }) }, label))),
    h('div', { class: 'tools' },
      h('label', {}, h('span', { class: 'sr' }, t.data), h('select', { id: 'dataset', onchange: (e) => ctx.set({ d: e.target.value }, { focus: 'dataset' }) },
        options.map(([id, label]) => h('option', { value: id, selected: id === state.d }, ctx.text(label))))),
      h('button', { id: 'guide', class: 'plain', 'aria-label': t.guide.open, onclick: guide }, h('span', { class: 'long' }, t.guide.open), h('span', { class: 'brief' }, '?')),
      h('button', { id: 'lang', class: 'plain', lang: state.l === 'en' ? 'hu' : 'en', 'aria-label': state.l === 'en' ? 'Magyar' : 'English', onclick: () => ctx.set({ l: state.l === 'en' ? 'hu' : 'en' }, { focus: 'lang' }) }, h('span', { class: 'long' }, state.l === 'en' ? 'Magyar' : 'English'), h('span', { class: 'brief' }, state.l === 'en' ? 'HU' : 'EN'))));
  if (!ctx.ds) $('main').replaceChildren(h('p', { class: 'wait' }, t.loading));
  try {
    await load(state.d);
  } catch (e) {
    console.error(e);
    if (mine === turn) $('main').replaceChildren(h('p', { class: 'wait', role: 'alert' }, t.failed));
    return;
  }
  if (mine !== turn) return;
  tidy(ctx.ds);
  $('main').replaceChildren(...[VIEWS[state.v](ctx)].flat());
  $('main').className = state.v;
  $('foot').replaceChildren(h('p', {}, t.foot), h('ul', {}, ctx.ds.sources.map((s) =>
    h('li', {}, h('a', { href: /^https:/.test(s.url) ? s.url : null, rel: 'noreferrer' }, ctx.text(s.label)), ` ${t[s.asOf ? 'asOf' : 'published'](s.date)}`))));
  if (focus) $(focus)?.focus();
}

const guide = () => startGuide({ state, texts: () => ctx.t, visit: (patch) => { Object.assign(state, patch); return render(); } });

addEventListener('popstate', () => { stopGuide(); readHash(); render(); });
readHash();
// A first visit opens with the guide. A shared link goes straight to what it shows.
const first = !location.hash && unseen();
render().then(() => first && guide());
