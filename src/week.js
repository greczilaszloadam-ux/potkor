// The weekly timetable. A block has: { meeting, title, sub, kind, label }
// kind: own | retake | clash | ghost | moved
import { h } from './dom.js';
import { clock } from './exports.js';
import { overlap } from './engine.js';

export function week(blocks, { days, weeksLabel, caption }) {
  const shown = blocks.map((b) => b.meeting);
  const last = Math.max(5, ...shown.map((m) => m.day));
  const from = Math.floor(Math.min(480, ...shown.map((m) => m.start)) / 60) * 60;
  const to = Math.ceil(Math.max(1080, ...shown.map((m) => m.end)) / 60) * 60;
  const pct = (min) => `${((min - from) / (to - from)) * 100}%`;
  const hours = [];
  for (let t = from; t <= to; t += 120) hours.push(t);

  const room = []; // a day with classes side by side gets a wider column
  const column = (day) => {
    const mine = blocks.filter((b) => b.meeting.day === day).sort((a, b) => a.meeting.start - b.meeting.start || a.meeting.end - b.meeting.end);
    // Overlapping blocks sit side by side.
    const lanes = [];
    const placed = mine.map((b) => {
      let lane = lanes.findIndex((end) => end <= b.meeting.start);
      if (lane < 0) lane = lanes.push(0) - 1;
      lanes[lane] = b.meeting.end;
      return { b, lane };
    });
    room[day - 1] = `minmax(0, ${[1, 1, 1.4, 1.9][lanes.length] ?? 2.2}fr)`;
    const touching = ({ b }) => placed.filter((p) => p.b !== b && p.b.meeting.start < b.meeting.end && b.meeting.start < p.b.meeting.end);
    return h('section', { class: 'day', 'aria-label': days[day - 1] },
      h('h4', {}, days[day - 1]),
      h('ol', { class: 'track', style: { '--hours': (to - from) / 60 } },
        placed.map((p) => {
          const near = touching(p);
          const width = near.length ? Math.max(p.lane, ...near.map((n) => n.lane)) + 1 : 1;
          const { meeting: m, title, sub, kind, label } = p.b;
          const real = near.some((n) => overlap([m], [n.b.meeting]));
          // Whole lines of title that fit at the smallest row height; time and room follow only if they fit too.
          const lines = Math.max(1, Math.floor((((m.end - m.start) / 60) * 44 - 17 - (label ? 17 : 0)) / 17.3));
          return h('li', {
            class: `block ${kind}${real && kind !== 'ghost' ? ' hit' : ''}${m.end - m.start < 75 ? ' short' : ''}${width > 1 ? ' narrow' : ''}`,
            style: { '--lines': lines, top: pct(m.start), height: `calc(${((m.end - m.start) / (to - from)) * 100}% - 3px)`, left: `${(near.length ? p.lane / width : 0) * 100}%`, width: `calc(${100 / width}% - 3px)` },
            title: `${title}, ${clock(m.start)}–${clock(m.end)}${sub ? `, ${sub}` : ''}`,
          },
          label && h('em', {}, label),
          h('strong', {}, title),
          h('span', {}, `${clock(m.start)}–${clock(m.end)}${m.weeks ? ` · ${weeksLabel(m.weeks)}` : ''}`),
          sub && h('span', { class: 'sub' }, sub));
        })));
  };
  const columns = Array.from({ length: last }, (_, i) => column(i + 1));
  return h('figure', { class: 'week', style: { '--days': room.join(' ') } },
    h('div', { class: 'hours', 'aria-hidden': 'true' }, hours.map((t) => h('span', { style: { top: pct(t) } }, clock(t)))),
    h('div', { class: 'days' }, columns),
    caption && h('figcaption', {}, caption));
}
