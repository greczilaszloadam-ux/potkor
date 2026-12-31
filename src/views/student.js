import { h, download, tabs } from '../dom.js';
import { week } from '../week.js';
import { graph } from '../graph.js';
import { workload, solve, explain, delays, retakeable, spares } from '../engine.js';
import { toIcs, clock } from '../exports.js';

const EXAMPLES = {
  'miskolc-spring': [['2BG1', 'GEMTT002-B2'], ['3BGC', 'GEAGT121-B2'], ['2BG1', 'GEGET002-B2']],
  'miskolc-autumn': [['2BG1', 'GEAGT101-B2'], ['2BG1', 'GEMAN203-B2'], ['3BGT', 'GEMTT001-B2']],
  'umd-spring': [['semester 4', 'ENES221'], ['semester 6', 'ENME350'], ['semester 2', 'MATH140']],
};

export function studentView(ctx) {
  const { t, ds, state } = ctx;
  const manual = ds.hasPlan === false || !ds.cohorts.length;
  const options = { full: new Set(state.full), useSeats: state.seats === '1' };
  const load = manual
    ? { retake: state.f.map((f) => [f]), normal: state.pick.filter((c) => !state.f.includes(c)).map((c) => [c]), notOffered: [], postponed: [], unscheduled: [] }
    : workload(ds, state.g, state.f);
  const result = solve(ds, state.g, load, options);
  const core = result.fits ? [] : explain(ds, state.g, load, options);
  const label = (s) => `${ctx.course(s.code)}, ${t.parts[s.part] ?? s.part}`;
  const when = (m) => `${t.days[m.day - 1]} ${clock(m.start)}–${clock(m.end)}${m.weeks ? ` (${t.weeks(m.weeks)})` : ''}`;
  const sec = (id) => ds.sections[ds.index.get(id)];
  const names = (entries) => t.list(entries.map((codes) => codes.map((c) => ctx.course(c)).join(` ${t.or} `)));

  const chooser = (id, codes, chosen, onchange) =>
    h('select', { id, onchange }, h('option', { value: '' }, t.add), codes.filter((c) => !chosen.includes(c)).map((c) => h('option', { value: c }, ctx.course(c) === c ? c : `${ctx.course(c)} (${c})`)));
  const chips = (key, id) => state[key].map((c) => h('span', { class: 'chip' }, ctx.course(c),
    h('button', { 'aria-label': t.remove(ctx.course(c)), onclick: () => ctx.set({ [key]: state[key].filter((x) => x !== c), full: [] }, { focus: id }) }, '×')));
  const addTo = (key, id) => (e) => e.target.value && ctx.set({ [key]: [...state[key], e.target.value], full: [] }, { focus: id });

  const ask = h('div', { class: 'ask' },
    !manual && h('p', {}, h('label', { for: 'group' }, t.askGroup), h('select', { id: 'group', onchange: (e) => ctx.set({ g: e.target.value, f: state.f.filter((f) => ds.course.get(f).sem < ds.cohort.get(e.target.value).sem), full: [] }, { focus: 'group' }) },
      ds.cohorts.map((c) => h('option', { value: c.id, selected: c.id === state.g }, ctx.cohort(c.id))))),
    h('p', {}, h('label', { for: 'failed' }, t.askFailed), chips('f', 'failed'),
      chooser('failed', manual ? [...ds.byCourse.keys()] : retakeable(ds, state.g).map((c) => c.code), state.f, addTo('f', 'failed'))),
    manual && h('p', {}, h('label', { for: 'pick' }, t.pick), chips('pick', 'pick'), chooser('pick', [...ds.byCourse.keys()], [...state.pick, ...state.f], addTo('pick', 'pick'))),
    ds.sections.some((s) => s.seats != null) && h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'seats', checked: options.useSeats, onchange: (e) => ctx.set({ seats: e.target.checked ? '1' : '' }, { focus: 'seats' }) }), t.useSeats),
    EXAMPLES[state.d] && h('p', { class: 'examples' }, h('span', {}, t.examples), EXAMPLES[state.d].map(([g, f]) =>
      h('button', { class: 'link', onclick: () => ctx.set({ g, f: [f], full: [] }) }, ctx.course(f), h('small', {}, `(${solve(ds, g, workload(ds, g, [f]), options).fits ? t.exFits : t.exNot})`)))));

  // Verdict
  const swaps = result.chosen.reduce((n, c) => n + c.swaps, 0);
  const shut = !result.possible && load.retake.filter(([c]) => !solve(ds, state.g, { retake: [[c]], normal: [] }, options).possible);
  let title;
  let sub;
  if (!state.f.length && result.fits) [title, sub] = [t.start, manual ? t.pickNone : t.startSub];
  else if (result.fits) [title, sub] = [swaps ? t.fitsSwap(swaps) : t.fits, t.fitsSub];
  else if (!result.possible) [title, sub] = [shut.length ? t.noSeat(names(shut)) : t.impossible, null];
  else [title, sub] = [t.noFit(names(result.dropped)), result.lostCredits ? t.lose(result.lostCredits) : t.loseZero];

  // The classes behind the clash: sections of the core that hit another core course.
  const coreCodes = new Set(core.flat());
  const pool = ds.sections.filter((s) => coreCodes.has(s.code));
  const hits = pool.filter((s) => pool.some((o) => o.code !== s.code && ds.clash(ds.index.get(s.id), ds.index.get(o.id))));
  const fixed = hits.filter((s) => ds.byCourse.get(s.code).filter((i) => ds.sections[i].part === s.part).length === 1);
  const pairs = [];
  for (const a of fixed) for (const b of fixed) if (a.id < b.id && a.code !== b.code && ds.clash(ds.index.get(a.id), ds.index.get(b.id))) pairs.push(a, b);
  const guilty = [...new Set(pairs)];
  // Two classes at the same time read better as one line: when, then what.
  const same = guilty.length === 2 && guilty.every((s) => s.meetings.length === 1) && when(guilty[0].meetings[0]) === when(guilty[1].meetings[0]);
  // With several failed courses, the ones that fit when taken alone.
  const alone = !result.fits && state.f.length > 1 ? state.f.filter((c) => solve(ds, state.g, manual ? { ...load, retake: [[c]] } : workload(ds, state.g, [c]), options).fits) : [];
  const open = (tab) => () => { document.getElementById(`student-${tab}`).click(); document.getElementById(`student-${tab}`).scrollIntoView({ block: 'start' }); };
  const line = (s) => `${label(s)}: ${s.meetings.map(when).join(', ')}`;

  const chosenIds = result.chosen.flatMap((c) => c.sections);
  const blocks = [];
  const push = (s, kind, tag) => s.meetings.forEach((meeting) => blocks.push({ meeting, kind, label: tag, title: ctx.course(s.code), sub: [t.parts[s.part] ?? s.part, s.room].filter(Boolean).join(' · ') }));
  for (const c of result.chosen) {
    for (const id of c.sections) {
      const s = sec(id);
      const moved = !s.cohorts.includes(state.g) && ds.byCourse.get(s.code).some((i) => ds.sections[i].part === s.part && ds.sections[i].cohorts.includes(state.g));
      push(s, state.f.includes(c.code) ? 'retake' : 'own', state.f.includes(c.code) ? t.retake : moved ? t.swapped : null);
    }
  }
  for (const s of guilty) if (!chosenIds.includes(s.id)) push(s, 'ghost', t.left);

  const hasSeats = ds.sections.some((s) => s.seats != null);
  const rows = result.chosen.map((c) => h('li', { class: state.f.includes(c.code) ? 'retake' : null }, h('strong', {}, ctx.course(c.code)), c.sections.map((id) => {
    const s = sec(id);
    const spare = spares(ds, result.chosen, id, options);
    const choice = ds.byCourse.get(s.code).filter((i) => ds.sections[i].part === s.part).length > 1;
    return h('div', { class: 'row' }, h('span', {}, `${t.parts[s.part] ?? s.part}, ${s.meetings.map(when).join(', ')}`),
      h('small', {}, [s.cohorts.length && s.cohorts.length < 5 ? s.cohorts.join(', ') : null, choice && spare != null ? t.spare(spare) : null, hasSeats ? t.seats(s.seats) : null].filter(Boolean).join(' · ')),
      choice && h('button', { class: 'link', onclick: () => ctx.set({ full: [...state.full, id] }) }, t.full));
  })));

  // What slips
  let slip = null;
  if (!manual && state.f.length) {
    const list = delays(ds, state.g, state.f);
    const end = Math.max(...ds.courses.filter((c) => !c.track || [c.track].flat().includes(ds.cohort.get(state.g).track)).map((c) => c.sem));
    const last = Math.max(end, ...list.map((x) => x.to));
    slip = h('section', { class: 'slip' }, h('p', {}, t.slipSub(end, last)),
      h('div', { class: 'laps', role: 'list', style: { '--n': last } }, list.map((x) =>
        h('div', { role: 'listitem', class: 'lap' }, h('span', { class: 'who' }, ctx.course(x.code)),
          h('span', { class: 'lane', 'aria-label': `${t.semester(x.from)} → ${t.semester(x.to)}` },
            h('i', { class: 'was', style: { 'grid-column': x.from } }, x.from), h('i', { class: 'run', style: { 'grid-column': `${x.from} / ${x.to + 1}` } }), h('i', { class: 'now', style: { 'grid-column': x.to } }, x.to))))),
      h('p', { class: 'note' }, t.slipNote));
  }

  // Take away
  const term = ctx.text(ds.term.label);
  const letter = t.letterBody({
    failed: names(load.retake), group: manual ? ctx.text(ds.title) : ctx.cohort(state.g), term, fits: result.fits,
    swaps: result.chosen.filter((c) => c.swaps).flatMap((c) => c.sections.map(sec)).filter((s) => !s.cohorts.includes(state.g)).map(line),
    clash: (guilty.length ? guilty : hits).map(line), lost: names(result.dropped),
  });
  const copy = (text) => async (e) => {
    const b = e.currentTarget;
    const old = b.textContent;
    await navigator.clipboard.writeText(text);
    b.textContent = t.copied;
    ctx.say(t.copied);
    setTimeout(() => (b.textContent = old), 1500);
  };
  const monday = h('input', { type: 'date', id: 'monday', step: 7, min: '2026-01-05' });
  const count = h('input', { type: 'number', id: 'weeks', min: 1, max: 30, value: 14 });
  const ics = h('button', { disabled: true, onclick: () => download('second-lap.ics', 'text/calendar', toIcs({
    events: chosenIds.map(sec).flatMap((s) => s.meetings.map((m) => ({ ...m, title: label(s), room: s.room }))),
    monday: monday.value, weeks: Number(count.value), mark: t.icsMark, note: t.icsNote(term), timezone: ds.timezone, stamp: new Date().toISOString().replace(/[-:]|\.\d+/g, ''),
  })) }, t.ics);
  const ready = () => { ics.disabled = !(monday.value && monday.checkValidity() && count.value && count.checkValidity()); };
  monday.addEventListener('input', ready);
  count.addEventListener('input', ready);

  if (state.f.length) ctx.say(title);
  const tone = !state.f.length ? 'idle' : result.fits ? 'yes' : 'no';
  return [
    h('section', { class: `panel ${tone}` }, ask,
      h('div', { class: 'verdict' }, h('h1', {}, title), sub && h('p', {}, sub),
        !result.fits && (guilty.length ? [h('p', {}, t.collide), h('ul', {}, same ? h('li', {}, `${when(guilty[0].meetings[0])}: ${t.both(...guilty.map(label))}`) : guilty.map((s) => h('li', {}, line(s))))] : !shut?.length && core.length > 0 && h('p', {}, t.clashSet(names(core)))),
        alone.length > 0 && h('p', { class: 'alone' }, t.alone(alone.length), ' ', alone.map((c) => h('button', { class: 'link', onclick: () => ctx.set({ f: [c], full: [] }, { focus: 'failed' }) }, ctx.course(c)))),
        state.f.length > 0 && result.possible && h('p', {}, h('button', { id: 'next-step', onclick: open('take') }, result.fits ? t.toTake : t.toLetter)),
        load.postponed.length > 0 && h('p', { class: 'note' }, t.postponed(names(load.postponed.map((c) => [c])))),
        load.unscheduled.length > 0 && h('p', { class: 'note' }, t.unscheduled(names(load.unscheduled.map((c) => [c])))),
        state.full.length > 0 && h('p', { class: 'note' }, `${t.fullList}: ${state.full.map((id) => line(sec(id))).join('; ')}. `, h('button', { class: 'link', onclick: () => ctx.set({ full: [] }) }, t.undo)))),
    h('div', { class: 'body' },
      blocks.length > 0 && week(blocks, { days: t.days, weeksLabel: t.weeks, caption: `${manual ? ctx.text(ds.title) : ctx.cohort(state.g)}. ${term}.` }),
      tabs('student', t.nav.student, [
        ['classes', t.courses, rows.length > 0 && h('section', { class: 'classes' }, !hasSeats && h('p', { class: 'note' }, t.noSeats), h('ul', {}, rows))],
        ['slip', t.slip, slip],
        ['graph', t.graph, !manual && graph(ds.courses.filter((c) => !c.track || [c.track].flat().includes(ds.cohort.get(state.g).track)), { t, name: (c) => ctx.course(c), list: t.list, start: state.f[0] })],
        ['take', t.take, state.f.length > 0 && h('section', { class: 'take' },
          ...((parts) => (result.fits ? parts : parts.reverse()))([
            h('div', {}, result.possible && h('div', { class: 'cal' }, h('label', {}, t.icsMonday, monday), h('label', {}, t.icsWeeks, count), ics, h('p', { class: 'note' }, t.icsNote(term))),
            state.d !== 'own' && h('p', {}, h('button', { class: 'plain', onclick: copy(location.href) }, t.link))),
            h('div', {}, h('h3', {}, t.letter), h('pre', {}, letter), h('button', { class: 'plain', onclick: copy(letter) }, t.letterCopy)),
          ]))],
      ])),
  ];
}
