// Pure scheduling logic: no DOM, no network, no assumption about any one
// university. The input format is described in docs/FORMAT.md.
//
// Vocabulary
//   cohort   a place in the plan (semester, track), with or without a home group
//   option   everything a student attends for one course: one section per part,
//            or one bundle
//   case     one failed course x one cohort

const inWeeks = (weeks, n) =>
  weeks == null || (weeks === 'odd' ? n % 2 === 1 : weeks === 'even' ? n % 2 === 0 : weeks.includes(n));

function weeksMeet(a, b) {
  if (a == null || b == null || a === b) return true;
  if (Array.isArray(a)) return a.some((n) => inWeeks(b, n));
  if (Array.isArray(b)) return b.some((n) => inWeeks(a, n));
  return false; // odd against even
}

export function overlap(a, b) {
  for (const x of a) {
    for (const y of b) {
      if (x.day === y.day && x.start < y.end && y.start < x.end && weeksMeet(x.weeks, y.weeks)) return true;
    }
  }
  return false;
}

/** Adds lookup tables and a clash cache to a dataset. */
export function prepare(data) {
  const sections = data.sections;
  const n = sections.length;
  const index = new Map(sections.map((s, i) => [s.id, i]));
  const cache = new Uint8Array(n * n); // 0 unknown, 1 free, 2 clash
  const clash = (i, j) => {
    const k = i * n + j;
    if (!cache[k]) cache[k] = cache[j * n + i] = overlap(sections[i].meetings, sections[j].meetings) ? 2 : 1;
    return cache[k] === 2;
  };
  const byCourse = new Map();
  sections.forEach((s, i) => {
    if (!byCourse.has(s.code)) byCourse.set(s.code, []);
    byCourse.get(s.code).push(i);
  });
  return {
    ...data,
    index,
    byCourse,
    clash,
    course: new Map(data.courses.map((c) => [c.code, c])),
    cohort: new Map(data.cohorts.map((c) => [c.id, c])),
  };
}

const seasonOf = (sem, seasons) => ((sem - 1) % seasons) + 1;
export const runsIn = (course, season, seasons) => (course.seasons ?? [seasonOf(course.sem, seasons)]).includes(season);
const inTrack = (course, cohort) => !course.track || [course.track].flat().includes(cohort.track);
/** `pre` is a list of requirements; a nested list means "any one of these". */
const unmet = (pre, missing) => (pre ?? []).some((r) => (Array.isArray(r) ? r.length > 0 && r.every(missing) : missing(r)));

/** Every course that cannot be started because it builds on a failed one. */
export function closure(courses, failed) {
  const out = new Set(failed);
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of courses) {
      if (out.has(c.code)) continue;
      // A corequisite may be retaken alongside, but not if it is itself blocked.
      if (unmet(c.pre, (p) => out.has(p)) || (c.co ?? []).some((p) => out.has(p) && !failed.includes(p))) {
        out.add(c.code);
        grew = true;
      }
    }
  }
  for (const f of failed) out.delete(f);
  return out;
}

/** Earliest semester of every course that slips when `failed` is retaken in the cohort's semester. */
export function delays(ds, cohortId, failed) {
  const cohort = ds.cohort.get(cohortId);
  const own = ds.courses.filter((c) => inTrack(c, cohort)).sort((a, b) => a.sem - b.sem);
  const when = new Map(own.map((c) => [c.code, failed.includes(c.code) ? cohort.sem : c.sem]));
  const limit = Math.max(...own.map((c) => c.sem)) + ds.seasons * own.length;
  for (let changed = true; changed; ) {
    changed = false;
    for (const c of own) {
      if (failed.includes(c.code)) continue;
      let sem = when.get(c.code);
      const late = (p) => (when.get(p) ?? 0) >= sem;
      const later = (p) => (when.get(p) ?? 0) > sem;
      while (sem < limit && (unmet(c.pre, late) || unmet(c.co, later) || (sem !== c.sem && !runsIn(c, seasonOf(sem, ds.seasons), ds.seasons)))) sem++;
      if (sem !== when.get(c.code)) {
        when.set(c.code, sem);
        changed = true;
      }
    }
  }
  const slips = (c) => when.get(c.code) > c.sem;
  // An elective that slips does not matter while another one of the same slot is on time.
  const covered = (c) => c.choice && own.some((o) => o.choice === c.choice && !slips(o));
  return own.filter((c) => slips(c) && !covered(c)).map((c) => ({ code: c.code, from: c.sem, to: when.get(c.code) }));
}

/** Courses a cohort may have failed earlier and that run in this term. */
export function retakeable(ds, cohortId) {
  const cohort = ds.cohort.get(cohortId);
  return ds.courses.filter((c) => c.sem < cohort.sem && inTrack(c, cohort) && ds.byCourse.has(c.code));
}

/** The failed courses plus the cohort's own semester, minus what builds on a failure. */
export function workload(ds, cohortId, failed) {
  const cohort = ds.cohort.get(cohortId);
  const blocked = closure(ds.courses, failed);
  const own = ds.courses.filter((c) => c.sem === cohort.sem && inTrack(c, cohort) && !failed.includes(c.code));
  const normal = [];
  const choices = new Map();
  for (const c of own) {
    if (blocked.has(c.code) || !ds.byCourse.has(c.code)) continue;
    if (!c.choice) normal.push([c.code]);
    else if (choices.has(c.choice)) choices.get(c.choice).push(c.code);
    else {
      choices.set(c.choice, [c.code]);
      normal.push(choices.get(c.choice));
    }
  }
  return {
    retake: failed.filter((f) => ds.byCourse.has(f)).map((f) => [f]),
    notOffered: failed.filter((f) => !ds.byCourse.has(f)),
    normal, // each entry lists alternatives, usually just one course
    postponed: own.filter((c) => blocked.has(c.code) && !choices.has(c.choice)).map((c) => c.code),
    unscheduled: own.filter((c) => !blocked.has(c.code) && !ds.byCourse.has(c.code)).map((c) => c.code),
  };
}

function optionsFor(ds, code, cohortId, full, useSeats) {
  const all = ds.byCourse.get(code);
  const sec = (i) => ds.sections[i];
  const open = all.filter((i) => !full.has(sec(i).id) && !(useSeats && sec(i).seats === 0));
  const home = (i) => sec(i).cohorts.includes(cohortId);
  const out = [];
  const add = (idx) => {
    for (let a = 0; a < idx.length; a++) for (let b = a + 1; b < idx.length; b++) if (ds.clash(idx[a], idx[b])) return;
    // A swap is a part where the student's own group has a section but another one is used.
    const swaps = idx.filter((i) => !home(i) && all.some((j) => sec(j).part === sec(i).part && home(j))).length;
    out.push({ code, idx, swaps });
  };
  if (all.some((i) => sec(i).bundle)) {
    const key = (i) => sec(i).bundle ?? sec(i).id;
    for (const b of new Set(all.map(key))) {
      const members = all.filter((i) => key(i) === b);
      if (members.every((i) => open.includes(i))) add(members);
    }
  } else {
    // One configuration (if the course has several), one section per part, each under its own parent.
    for (const config of new Set(all.map((i) => sec(i).config ?? null))) {
      const here = all.filter((i) => (sec(i).config ?? null) === config);
      const parts = [...new Set(here.map((i) => sec(i).part))].map((p) => open.filter((i) => here.includes(i) && sec(i).part === p));
      const tied = (idx) => idx.every((i) => !sec(i).parent || idx.some((j) => sec(j).id === sec(i).parent));
      const build = (k, idx) => (k === parts.length ? tied(idx) && add(idx) : parts[k].forEach((i) => build(k + 1, [...idx, i])));
      build(0, []);
    }
  }
  return out;
}

/**
 * Exact search. Maximises credits, then the number of courses, then keeps the
 * student in their home groups. Retaken courses are mandatory.
 */
export function solve(ds, cohortId, load, { full = new Set(), useSeats = false } = {}) {
  const value = (code) => ds.course.get(code).credits * 100 + 1;
  const make = (must) => (codes) => {
    const options = codes.flatMap((c) => optionsFor(ds, c, cohortId, full, useSeats));
    return { codes, must, options: options.sort((a, b) => a.swaps - b.swaps), value: Math.max(...codes.map(value)) };
  };
  const items = [...load.retake.map(make(true)), ...load.normal.map(make(false))];
  items.sort((a, b) => b.must - a.must || a.options.length - b.options.length);
  const rest = new Array(items.length + 1).fill(0);
  for (let i = items.length - 1; i >= 0; i--) rest[i] = rest[i + 1] + items[i].value;
  const inPlay = new Set(items.flatMap((i) => i.codes));

  let best = null;
  const picked = [];
  const walk = (i, total, swaps) => {
    const bound = total + rest[i];
    if (best && (bound < best.total || (bound === best.total && swaps >= best.swaps))) return;
    if (i === items.length) {
      const codes = new Set(picked.map((o) => o.code));
      const orphan = picked.some((o) => (ds.course.get(o.code).co ?? []).some((c) => inPlay.has(c) && !codes.has(c)));
      if (!orphan) best = { total, swaps, picked: [...picked] };
      return;
    }
    for (const o of items[i].options) {
      if (picked.some((p) => p.idx.some((a) => o.idx.some((b) => ds.clash(a, b))))) continue;
      picked.push(o);
      walk(i + 1, total + value(o.code), swaps + o.swaps);
      picked.pop();
    }
    if (!items[i].must) walk(i + 1, total, swaps);
  };
  walk(0, 0, 0);

  const cost = (codes) => Math.max(...codes.map((c) => ds.course.get(c).credits));
  if (!best) return { possible: false, fits: false, chosen: [], dropped: load.normal, swaps: 0, lostCredits: null };
  const taken = new Set(best.picked.map((o) => o.code));
  const dropped = load.normal.filter((codes) => !codes.some((c) => taken.has(c)));
  return {
    possible: true,
    fits: dropped.length === 0,
    chosen: best.picked.map((o) => ({ code: o.code, sections: o.idx.map((i) => ds.sections[i].id), swaps: o.swaps })),
    dropped,
    swaps: best.swaps,
    lostCredits: dropped.reduce((n, codes) => n + cost(codes), 0),
  };
}

/** How many other sections of the same part would also fit into the chosen week. */
export function spares(ds, chosen, sectionId, { full = new Set(), useSeats = false } = {}) {
  const me = ds.index.get(sectionId);
  const { code, part, bundle, parent, config } = ds.sections[me];
  if (bundle || parent || config) return null;
  const others = chosen.flatMap((c) => c.sections).map((id) => ds.index.get(id)).filter((i) => i !== me);
  return ds.byCourse.get(code).filter((i) => {
    const s = ds.sections[i];
    return i !== me && s.part === part && !full.has(s.id) && !(useSeats && s.seats === 0) && !others.some((o) => ds.clash(i, o));
  }).length;
}

/** A set of courses that cannot all be attended together, and none of which can be left out of it. */
export function explain(ds, cohortId, load, options) {
  const fits = (entries) => solve(ds, cohortId, { retake: entries, normal: [] }, options).possible;
  let core = [...load.retake, ...load.normal];
  if (fits(core)) return [];
  for (const entry of [...load.normal, ...load.retake]) {
    const without = core.filter((c) => c !== entry);
    if (!fits(without)) core = without;
  }
  return core;
}

/** True if this term is the first one after the failure in which the course runs again. */
export function isNextChance(ds, cohortId, code) {
  const { sem } = ds.cohort.get(cohortId);
  const c = ds.course.get(code);
  for (let s = c.sem + 1; s < sem; s++) if (runsIn(c, seasonOf(s, ds.seasons), ds.seasons)) return false;
  return true;
}

/** Every single-course retake this term can host. */
export function cases(ds, options) {
  return ds.cohorts.flatMap(({ id }) =>
    retakeable(ds, id).map(({ code }) => {
      const load = workload(ds, id, [code]);
      return { cohort: id, failed: code, next: isNextChance(ds, id, code), load, result: solve(ds, id, load, options) };
    }),
  );
}

/** Weekly start times already used in the dataset for classes of the same length. */
function usualSlots(ds, length) {
  const seen = new Map();
  for (const s of ds.sections) {
    for (const m of s.meetings) {
      if (m.end - m.start === length) seen.set(`${m.day}/${m.start}`, { day: m.day, start: m.start, end: m.end });
    }
  }
  return [...seen.values()].sort((a, b) => a.day - b.day || a.start - b.start);
}

const movable = (s) => s.meetings.length === 1 && !s.fixed && s.busy;
const moveTo = (ds, to) => prepare({ ...ds, sections: ds.sections.map((s) => (to.has(s.id) ? { ...s, meetings: [to.get(s.id)] } : s)) });
/** Sections that share a teacher, room or group with this one and stand in the way of a slot. */
const inTheWay = (ds, section, to) => (section.shares ?? []).map((id) => ds.sections[ds.index.get(id)]).filter((s) => overlap([to], s.meetings));

/**
 * Tries every single-section move and counts the cases it unblocks minus the
 * ones it breaks. Only slots the university already uses are proposed, and only
 * where the section's groups, teacher and room are free (`busy`, `shares`). A section
 * without `busy` data is skipped: a proposal nobody can verify is worthless.
 */
export function rankMoves(ds, allCases, { weight = () => 1 } = {}) {
  const moves = [];
  for (const section of ds.sections) {
    if (!movable(section)) continue;
    const [now] = section.meetings;
    const touched = allCases.filter((k) => [...k.load.retake, ...k.load.normal].some((e) => e.includes(section.code)));
    if (!touched.some((k) => !k.result.fits)) continue;
    const seen = new Map();
    for (const slot of usualSlots(ds, now.end - now.start)) {
      if (slot.day === now.day && slot.start === now.start) continue;
      const to = now.weeks ? { ...slot, weeks: now.weeks } : slot;
      if (overlap([to], section.busy) || inTheWay(ds, section, to).length) continue;
      const moved = moveTo(ds, new Map([[section.id, to]]));
      const solved = [];
      const broken = [];
      for (const k of touched) {
        const { fits } = solve(moved, k.cohort, k.load);
        if (fits && !k.result.fits) solved.push(k);
        if (!fits && k.result.fits) broken.push(k);
      }
      const sum = (list) => list.reduce((n, k) => n + weight(k), 0);
      const gain = sum(solved) - sum(broken);
      if (gain <= 0) continue;
      const names = (list) => list.map((k) => `${k.cohort}:${k.failed}`).join();
      const key = `${names(solved)}|${names(broken)}`;
      // Slots with the same effect are alternatives within one proposal.
      if (seen.has(key)) seen.get(key).slots.push(to);
      else seen.set(key, { section: section.id, code: section.code, from: now, slots: [to], solved, broken, gain });
    }
    moves.push(...seen.values());
  }
  return moves.sort((a, b) => b.gain - a.gain || a.broken.length - b.broken.length || b.slots.length - a.slots.length);
}

/**
 * Looks for plans of up to `depth` moves that work only together: a class may
 * step aside so that another can take its place. Keeps the `width` best partial
 * plans at each step, so a plan is always valid but not proven to be the best.
 * Returns the best plan found for 1, 2, … moves, as long as each one improves:
 * [{ moves: [{ section, code, from, to }], solved, broken, left }]
 */
export function planMoves(ds, allCases, { depth = 3, width = 6, weight = () => 1, onStep } = {}) {
  const sum = (list) => list.reduce((n, k) => n + weight(k), 0);
  // Fewer blocked retakes first, then fewer lost credits: that is what lets a first step count that solves nothing alone.
  const pain = (k, r) => (r.fits ? 0 : weight(k) * (r.possible ? r.lostCredits : 60));
  const uses = allCases.map((k) => new Set([...k.load.retake, ...k.load.normal].flat()));
  const slots = new Map();
  const slotsFor = (length) => slots.get(length) ?? slots.set(length, usualSlots(ds, length)).get(length);
  const score = (results) => [results.reduce((n, r, i) => n + (r.fits ? 0 : weight(allCases[i])), 0), results.reduce((n, r, i) => n + pain(allCases[i], r), 0)];
  const better = (a, b) => a.score[0] - b.score[0] || a.score[1] - b.score[1] || a.moves.size - b.moves.size || (a.key < b.key ? -1 : 1);
  const keyOf = (moves) => [...moves].map(([id, m]) => `${id}>${m.day}/${m.start}`).sort().join();

  const root = { moves: new Map(), ds, results: allCases.map((k) => k.result), key: '' };
  root.score = score(root.results);
  const seen = new Set(['']);
  const best = [root];
  const levels = Array.from({ length: depth + 1 }, () => []);
  levels[0].push(root);

  const targets = (state, section) => {
    const [now] = section.meetings;
    return slotsFor(now.end - now.start)
      .filter((t) => t.day !== now.day || t.start !== now.start)
      .map((t) => (now.weeks ? { ...t, weeks: now.weeks } : t))
      .filter((t) => !overlap([t], section.busy));
  };
  const tryPlan = (state, extra) => {
    const moves = new Map([...state.moves, ...extra]);
    for (const [id, m] of moves) {
      const [home] = ds.sections[ds.index.get(id)].meetings;
      if (home.day === m.day && home.start === m.start) moves.delete(id); // moved back
    }
    const key = keyOf(moves);
    if (!moves.size || moves.size > depth || seen.has(key)) return;
    seen.add(key);
    const next = moveTo(state.ds, new Map(extra));
    for (const [id] of extra) {
      const s = next.sections[next.index.get(id)];
      if (inTheWay(next, s, s.meetings[0]).length) return;
    }
    const changed = new Set(extra.map(([id]) => next.sections[next.index.get(id)].code));
    const results = allCases.map((k, i) => ([...changed].some((c) => uses[i].has(c)) ? solve(next, k.cohort, k.load) : state.results[i]));
    const plan = { moves, ds: next, results, key };
    plan.score = score(results);
    levels[moves.size].push(plan);
  };

  for (let d = 0; d < depth; d++) {
    levels[d].sort(better);
    for (const state of levels[d].slice(0, width)) {
      const wanted = new Set(state.results.flatMap((r, i) => (r.fits ? [] : [...uses[i]])));
      for (const section of state.ds.sections) {
        if (!wanted.has(section.code) || !movable(section)) continue;
        for (const to of targets(state, section)) {
          const block = inTheWay(state.ds, section, to);
          if (!block.length) tryPlan(state, [[section.id, to]]);
          else if (block.length === 1 && d + 2 <= depth && movable(block[0])) {
            // Step aside: free the slot first. This also covers two classes trading places.
            for (const away of targets(state, block[0])) {
              if (!overlap([away], [to]) || !block[0].shares?.includes(section.id)) tryPlan(state, [[block[0].id, away], [section.id, to]]);
            }
          }
        }
      }
    }
    levels[d + 1].sort(better);
    const top = levels[d + 1][0];
    if (top && top.score[0] < best.at(-1).score[0]) best.push(top);
    onStep?.(d + 1);
  }
  return best.slice(1).map((p) => ({
    moves: [...p.moves].map(([id, to]) => { const s = ds.sections[ds.index.get(id)]; return { section: id, code: s.code, from: s.meetings[0], to }; }),
    solved: allCases.filter((k, i) => !k.result.fits && p.results[i].fits),
    broken: allCases.filter((k, i) => k.result.fits && !p.results[i].fits),
    left: p.score[0],
    gain: sum(allCases.filter((k) => !k.result.fits)) - p.score[0],
  }));
}
