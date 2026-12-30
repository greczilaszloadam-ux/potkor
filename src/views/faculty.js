import { h, download, tabs } from '../dom.js';
import { week } from '../week.js';
import { workload, solve, cases, prepare } from '../engine.js';
import { toCsv, clock } from '../exports.js';

const memos = new WeakMap(); // one per dataset, so a look at another one loses nothing
let memo;
let worker = null;
let planner = null;
let job = 0;

export function facultyView(ctx) {
  const { t, ds: base, state } = ctx;
  if (!memos.has(base)) memos.set(base, { moves: [], nextOnly: true, weights: {}, open: 0, pair: null, plans: null, step: null, side: 'after' });
  memo = memos.get(base);
  planner?.terminate();
  const again = () => ctx.set({});
  const fresh = { open: 0, pair: null, plans: null, step: null };
  const raw = ({ courses, cohorts, sections, seasons, term }) => ({ courses, cohorts, seasons, term, sections });
  const shifted = memo.moves.length
    ? { ...raw(base), sections: base.sections.map((s) => { const m = memo.moves.findLast((x) => x.section === s.id); return m ? { ...s, meetings: [m.to] } : s; }) }
    : raw(base);
  const ds = memo.moves.length ? prepare(shifted) : base;

  if (!base.cohorts.length) return h('section', { class: 'panel' }, h('h1', {}, t.noPlanTitle), h('p', { class: 'lead', style: { 'margin-top': '1.1rem' } }, t.noPlanSub),
    h('p', {}, h('button', { onclick: () => ctx.set({ v: 'import' }) }, t.nav.import), ' ', h('button', { onclick: () => ctx.set({ v: 'student' }) }, t.nav.student)));
  const all = cases(ds);
  const shown = memo.nextOnly ? all.filter((k) => k.next) : all;
  const onTrack = ds.cohorts.filter((c) => solve(ds, c.id, workload(ds, c.id, [])).fits).length;
  const slot = (m) => `${t.days[m.day - 1]} ${clock(m.start)}`;
  const name = (code) => ctx.course(code);
  const kindOf = (k) => (!k.result.possible ? 'imp' : !k.result.fits ? 'no' : k.result.swaps ? 'swap' : 'ok');
  const say = (k) => (kindOf(k) === 'no' ? t.cell.no(k.result.lostCredits) : t.cell[kindOf(k)]);

  const bad = shown.filter((k) => !k.result.fits).length;
  const head = h('section', { class: `panel ${bad ? 'no' : 'yes'}` },
    h('div', { class: 'verdict' }, h('h1', {}, t.facTitle(bad, shown.length)),
      shown.length <= 200 && h('div', { class: 'dots', 'aria-hidden': 'true' }, shown.map((_, i) => h('i', { class: i < bad ? 'bad' : null }))),
      h('p', {}, t.onTrack(onTrack, ds.cohorts.length))),
    h('div', { class: 'switch', role: 'group', 'aria-label': t.matrix }, [[true, t.next], [false, t.every]].map(([v, label]) =>
      h('button', { 'aria-pressed': String(memo.nextOnly === v), onclick: () => { Object.assign(memo, { nextOnly: v, ...fresh }); again(); } }, label))),
    memo.moves.length > 0 && h('div', { class: 'applied' }, h('strong', {}, t.applied), h('ol', {}, memo.moves.map((m) => h('li', {}, `${name(m.code)}: ${slot(m.from)} → ${slot(m.to)}`))), h('button', { onclick: () => { Object.assign(memo, { moves: [], ...fresh }); again(); } }, t.reset)),
    h('p', { class: 'note', style: { 'margin-top': '1.25rem' } }, t.facSub));

  // Ranked moves, computed off the main thread
  const list = h('div', { class: 'moves' }, h('p', { class: 'wait' }, t.computing));
  const canMove = base.sections.some((s) => s.busy);
  const showMoves = (moves) => {
    if (!moves.length) return list.replaceChildren(h('p', {}, t.noMoves));
    const top = moves.slice(0, 6);
    const pick = top[Math.min(memo.open, top.length - 1)];
    const part = (m) => { const s = ds.sections[ds.index.get(m.section)]; return t.parts[s.part] ?? s.part; };
    const pair = pick.solved.find((k) => `${k.cohort}|${k.failed}` === memo.pair) ?? pick.solved[0];
    const draw = (set, moved) => {
      const load = workload(set, pair.cohort, [pair.failed]);
      const res = solve(set, pair.cohort, load);
      const blocks = [];
      const put = (s, kind, tag) => s.meetings.forEach((meeting) => blocks.push({ meeting, kind, label: tag, title: name(s.code), sub: t.parts[s.part] ?? s.part }));
      const ids = new Set(res.chosen.flatMap((c) => c.sections));
      for (const s of set.sections) {
        if (ids.has(s.id)) put(s, s.id === pick.section && moved ? 'moved' : s.code === pair.failed ? 'retake' : 'own', s.code === pair.failed ? t.retake : null);
        else if (s.id === pick.section) put(s, 'ghost', t.left);
        else if (res.dropped.flat().includes(s.code) && set.byCourse.get(s.code).filter((i) => set.sections[i].part === s.part).length === 1) put(s, 'ghost', t.left);
      }
      return week(blocks, { days: t.days, weeksLabel: t.weeks, caption: `${ctx.cohort(pair.cohort)}. ${moved ? t.after : t.before}.` });
    };
    const after = prepare({ ...raw(ds), sections: ds.sections.map((s) => (s.id === pick.section ? { ...s, meetings: [pick.slots[0]] } : s)) });
    list.replaceChildren(
      h('ol', { class: 'ranked' }, top.map((m, i) => h('li', {}, h('button', { 'aria-pressed': String(m === pick), onclick: () => { memo.open = i; memo.pair = null; showMoves(moves); } },
        h('b', {}, `+${m.gain}`), h('span', {}, h('strong', {}, `${name(m.code)}, ${part(m)}`), h('span', {}, `${slot(m.from)} → ${m.slots.slice(0, 3).map(slot).join(` ${t.or} `)}`),
          h('small', {}, [t.solves(m.solved.length), m.broken.length ? t.breaks(m.broken.length) : null].filter(Boolean).join(' · '))))))),
      h('div', { class: 'diff' },
        h('div', { class: 'diff-top' }, h('div', {}, h('label', { for: 'pair' }, t.showFor), h('select', { id: 'pair', onchange: (e) => { memo.pair = e.target.value; showMoves(moves); } },
          pick.solved.map((k) => h('option', { value: `${k.cohort}|${k.failed}`, selected: k === pair }, `${ctx.cohort(k.cohort)}, ${t.retake}: ${name(k.failed)}`)))),
        h('div', { class: 'switch', role: 'group', 'aria-label': t.moves }, [['before', t.before], ['after', t.after]].map(([side, label]) =>
          h('button', { id: `side-${side}`, 'aria-pressed': String(memo.side === side), onclick: () => { memo.side = side; showMoves(moves); document.getElementById(`side-${side}`)?.focus(); } }, label)))),
        memo.side === 'before' ? draw(ds, false) : draw(after, true),
        h('p', {}, h('button', { onclick: () => { memo.moves.push({ section: pick.section, code: pick.code, from: pick.from, to: pick.slots[0] }); Object.assign(memo, fresh); again(); } }, t.apply), ' ',
          h('button', { class: 'plain', onclick: () => download('second-lap-moves.csv', 'text/csv', toCsv([t.csvMove, ...moves.map((m) => [`${name(m.code)} (${m.code}), ${part(m)}`, slot(m.from), m.slots.map(slot).join(' / '), m.solved.map((k) => `${k.cohort}: ${name(k.failed)}`).join('; '), m.broken.map((k) => `${k.cohort}: ${name(k.failed)}`).join('; ')])])) }, t.csvMoves))));
  };
  const compute = () => {
    worker?.terminate();
    worker = new Worker('src/worker.js', { type: 'module' });
    const id = ++job;
    worker.onmessage = ({ data }) => { if (data.id === job) showMoves(data.moves); };
    worker.onerror = (e) => { console.error(e.message); list.replaceChildren(h('p', { role: 'alert' }, t.failed)); };
    worker.postMessage({ id, data: shifted, nextOnly: memo.nextOnly, weights: memo.weights });
  };
  if (canMove) compute();

  // Several classes moved together
  const plan = h('div', { class: 'plan' });
  const partOf = (id) => { const s = ds.sections[ds.index.get(id)]; return t.parts[s.part] ?? s.part; };
  const search = () => {
    planner?.terminate();
    planner = new Worker('src/worker.js', { type: 'module' });
    const wait = h('p', { class: 'wait', role: 'status' }, t.planning(1));
    plan.replaceChildren(wait);
    planner.onmessage = ({ data }) => {
      if (data.step) { wait.textContent = t.planning(Math.min(data.step + 1, 3)); return; }
      Object.assign(memo, { plans: data, step: null });
      showPlans();
      plan.querySelector('[aria-pressed=true]')?.focus();
    };
    planner.onerror = (e) => { console.error(e.message); plan.replaceChildren(h('p', { role: 'alert' }, t.failed)); };
    planner.postMessage({ data: shifted, nextOnly: memo.nextOnly, weights: memo.weights, plan: true });
  };
  function showPlans() {
    if (!memo.plans) return plan.replaceChildren(h('p', {}, h('button', { onclick: search }, t.planGo)));
    const { plans, now } = memo.plans;
    if (!plans.length) return plan.replaceChildren(h('p', { role: 'status' }, t.noPlan));
    const pick = plans[memo.step ?? plans.length - 1];
    const bar = (left) => h('i', { style: { height: `${(left / now) * 70}%` } });
    plan.replaceChildren(
      h('div', { class: 'steps' }, h('div', { class: 'step' }, h('b', {}, now), bar(now), h('span', {}, t.before)),
        plans.map((p, i) => h('button', { class: 'step', 'aria-pressed': String(p === pick), onclick: () => { memo.step = i; showPlans(); plan.querySelectorAll('button.step')[i].focus(); } },
          h('b', {}, p.left), bar(p.left), h('span', {}, t.planStep(p.moves.length))))),
      h('div', { class: 'together' }, h('h3', {}, t.planTitle(pick.moves.length, pick.left)),
        h('ul', {}, pick.moves.map((m) => h('li', {}, h('strong', {}, `${name(m.code)}, ${partOf(m.section)}`), h('span', {}, `${slot(m.from)} → ${slot(m.to)}`)))),
        pick.broken.length > 0 && h('p', {}, `${t.breaks(pick.broken.length)}: ${pick.broken.map((k) => `${k.cohort}, ${name(k.failed)}`).join('; ')}`),
        pick.moves.length > 1 && h('p', { class: 'note' }, t.planAll),
        h('p', {}, h('button', { onclick: () => { memo.moves.push(...pick.moves); Object.assign(memo, fresh); again(); } }, t.planApply), ' ',
          h('button', { class: 'plain', onclick: () => download('second-lap-plan.csv', 'text/csv', toCsv([t.csvMove.slice(0, 3), ...pick.moves.map((m) => [`${name(m.code)} (${m.code}), ${partOf(m.section)}`, slot(m.from), slot(m.to)])])) }, t.planCsv))));
  }
  showPlans();

  // Matrix
  const rows = [...new Set(shown.map((k) => k.failed))].sort((a, b) => base.course.get(a).sem - base.course.get(b).sem || name(a).localeCompare(name(b), state.l));
  const cols = ds.cohorts.filter((c) => shown.some((k) => k.cohort === c.id));
  const at = new Map(shown.map((k) => [`${k.cohort}|${k.failed}`, k]));
  const table = h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': t.matrix }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, t.course), canMove && h('th', { scope: 'col' }, t.repeaters), cols.map((c) => h('th', { scope: 'col', title: ctx.cohort(c.id) }, c.name ? ctx.text(c.name) : c.id)))),
    h('tbody', {}, rows.map((code) => h('tr', {}, h('th', { scope: 'row' }, name(code), h('small', {}, t.semester(base.course.get(code).sem))),
      canMove && h('td', {}, h('input', { type: 'number', min: 0, max: 999, 'aria-label': `${t.repeaters}: ${name(code)}`, value: memo.weights[code] ?? '', onchange: (e) => {
        if (e.target.value === '' || !e.target.checkValidity()) delete memo.weights[code];
        else memo.weights[code] = Number(e.target.value);
        Object.assign(memo, fresh);
        planner?.terminate();
        showPlans();
        list.replaceChildren(h('p', { class: 'wait' }, t.computing));
        compute();
      } })),
      cols.map((c) => {
        const k = at.get(`${c.id}|${code}`);
        return h('td', {}, k && h('button', { class: `cell ${kindOf(k)}`, title: `${ctx.cohort(c.id)}: ${say(k)}`, 'aria-label': `${name(code)}, ${ctx.cohort(c.id)}: ${say(k)}`, onclick: () => ctx.set({ v: 'student', g: c.id, f: [code], full: [] }) },
          { ok: '✓', swap: '⇄', no: k.result.lostCredits ? `−${k.result.lostCredits}` : '0', imp: '✕' }[kindOf(k)]));
      }))))));

  return [
    head,
    h('div', { class: 'body' }, tabs('faculty', t.nav.faculty, [
      ['moves', t.moves, canMove && h('section', {}, h('p', { class: 'note' }, t.movesSub), list)],
      ['plan', t.plan, canMove && h('section', {}, h('p', { class: 'note' }, t.planSub), plan)],
      ['matrix', t.matrix, h('section', {},
        h('p', { class: 'legend' }, h('span', {}, h('i', { class: 'cell ok' }, '✓'), t.legendOk), h('span', {}, h('i', { class: 'cell swap' }, '⇄'), t.legendSwap), h('span', {}, h('i', { class: 'cell no' }, '−4'), t.legendNo)),
        h('p', { class: 'note' }, canMove ? t.repeatersHint : t.noBusy), table,
        h('p', {}, h('button', { class: 'plain', onclick: () => download('second-lap-retakes.csv', 'text/csv', toCsv([[t.course, ...cols.map((c) => c.id)], ...rows.map((code) => [`${name(code)} (${code})`, ...cols.map((c) => { const k = at.get(`${c.id}|${code}`); return k ? say(k) : ''; })])])) }, t.csv)))],
    ])),
  ];
}
