// Prerequisite map: courses in semester columns, with a line from each course to what builds on it.
import { h } from './dom.js';
import { closure } from './engine.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 146, GAP = 25, ROW = 50, BOX = 42, TOP = 34;

/** { columns, nodes: [{ code, sem, row }], edges: [{ from, to, kind }] } for courses that have any link. */
export function layout(courses) {
  const known = new Map(courses.map((c) => [c.code, c]));
  const edges = [];
  for (const c of courses) {
    for (const r of c.pre ?? []) for (const p of [r].flat()) if (known.has(p)) edges.push({ from: p, to: c.code, kind: Array.isArray(r) && r.length > 1 ? 'or' : 'pre' });
    for (const p of c.co ?? []) if (known.has(p)) edges.push({ from: p, to: c.code, kind: 'co' });
  }
  const linked = new Set(edges.flatMap((e) => [e.from, e.to]));
  const sems = [...new Set(courses.filter((c) => linked.has(c.code)).map((c) => c.sem))].sort((a, b) => a - b);
  const cols = sems.map((s) => courses.filter((c) => c.sem === s && linked.has(c.code)).map((c) => c.code));
  const row = new Map();
  const number = (col) => col.forEach((c, i) => row.set(c, i));
  cols.forEach(number);
  // Put each course near the average height of its neighbours, a few times back and forth.
  const near = (code) => {
    const n = edges.flatMap((e) => (e.from === code ? [row.get(e.to)] : e.to === code ? [row.get(e.from)] : []));
    return n.reduce((a, b) => a + b, 0) / n.length;
  };
  for (let i = 0; i < 6; i++) {
    for (const col of i % 2 ? [...cols].reverse() : cols) {
      const want = new Map(col.map((c) => [c, near(c)]));
      col.sort((a, b) => want.get(a) - want.get(b));
      number(col);
    }
  }
  return { sems, nodes: cols.flatMap((col, x) => col.map((code, y) => ({ code, x, y }))), edges, rows: Math.max(0, ...cols.map((c) => c.length)), alone: courses.length - linked.size };
}

/** Everything a course needs, directly or through others. */
export function needs(courses, code) {
  const by = new Map(courses.map((c) => [c.code, c]));
  const out = new Set();
  const walk = (c) => { for (const p of [...(by.get(c)?.pre ?? []), ...(by.get(c)?.co ?? [])].flat()) if (by.has(p) && !out.has(p)) { out.add(p); walk(p); } };
  walk(code);
  return out;
}

export function graph(courses, { t, name, list, start }) {
  const g = layout(courses);
  if (!g.edges.length) return null;
  const at = new Map(g.nodes.map((n) => [n.code, { left: n.x * (W + GAP), top: TOP + n.y * ROW }]));
  const width = g.sems.length * (W + GAP) - GAP;
  const height = TOP + g.rows * ROW;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.setAttribute('aria-hidden', 'true');
  const lines = g.edges.map((e) => {
    const a = at.get(e.from), b = at.get(e.to);
    const p = document.createElementNS(NS, 'path');
    const y1 = a.top + BOX / 2, y2 = b.top + BOX / 2;
    // Two courses of one semester are joined by a loop on the right side.
    const [x1, x2] = [a.left + W, a.left === b.left ? b.left + W : b.left];
    p.setAttribute('d', a.left === b.left ? `M${x1} ${y1}C${x1 + 30} ${y1} ${x2 + 30} ${y2} ${x2} ${y2}` : `M${x1} ${y1}C${x1 + GAP * 0.7} ${y1} ${x2 - GAP * 0.7} ${y2} ${x2} ${y2}`);
    p.setAttribute('class', e.kind);
    svg.append(p);
    return [p, e];
  });
  const say = h('p', { class: 'chain', 'aria-live': 'polite' });
  const buttons = new Map();
  let open = null;
  const show = (code) => {
    open = code;
    const up = code ? needs(courses, code) : new Set();
    const down = code ? closure(courses, [code]) : new Set();
    for (const [c, b] of buttons) {
      b.className = c === code ? 'self' : up.has(c) ? 'up' : down.has(c) ? 'down' : code ? 'off' : '';
      b.setAttribute('aria-pressed', String(c === code));
    }
    for (const [p, e] of lines) {
      const on = (s, end) => (s.has(e.from) || e.from === end) && (s.has(e.to) || e.to === end);
      p.setAttribute('class', `${e.kind} ${code && on(down, code) ? 'down' : code && on(up, code) ? 'up' : code ? 'off' : ''}`);
      if (/ (down|up)/.test(p.getAttribute('class'))) svg.append(p); // highlighted lines on top
    }
    const names = (s) => list([...s].map(name));
    say.replaceChildren(...(code ? [h('strong', {}, name(code)), ': ', t.graphUp(up.size, names(up)), ' ', t.graphDown(down.size, names(down))] : [t.graphPick]));
  };
  const nodes = g.nodes.map(({ code }) => {
    const p = at.get(code);
    const b = h('button', { style: { left: `${p.left}px`, top: `${p.top}px`, width: `${W}px`, height: `${BOX}px` }, title: `${name(code)} (${code})`, onclick: () => show(open === code ? null : code) }, h('span', {}, name(code)));
    buttons.set(code, b);
    return b;
  });
  show(start && at.has(start) ? start : null);
  return h('section', { class: 'graph' }, h('h2', {}, t.graph), h('p', { class: 'note' }, [t.graphSub(g.alone), g.edges.some((e) => e.kind === 'or') && t.graphOr, g.edges.some((e) => e.kind === 'co') && t.graphCo].filter(Boolean).join(' ')), say,
    h('div', { class: 'scroll', role: 'group', 'aria-label': t.graph, tabindex: 0 }, h('div', { class: 'map-area', style: { width: `${width}px`, height: `${height}px` } },
      g.sems.map((s, i) => h('b', { style: { left: `${i * (W + GAP)}px`, width: `${W}px` } }, t.semester(s))), svg, nodes)));
}
