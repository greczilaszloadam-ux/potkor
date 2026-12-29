// Files and links the user can take away. Pure string building.

const pad = (n) => String(n).padStart(2, '0');
export const clock = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

// A leading = + - or @ would run as a formula in a spreadsheet.
const cell = (v) => {
  const s = String(v ?? '').replace(/^[=+\-@\t]/, "'$&");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows) => '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

const text = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
/** RFC 5545 wants lines of at most 75 bytes. */
function foldLine(line) {
  const out = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const bytes = new TextEncoder().encode(ch).length;
    if (size + bytes > 74) {
      out.push(cur);
      cur = ' ';
      size = 1;
    }
    cur += ch;
    size += bytes;
  }
  return [...out, cur].join('\r\n');
}

/**
 * Weekly calendar of a plan. The times come from an earlier term, so `note` is
 * written into every event and `mark` in front of every title.
 * `monday` is the first teaching Monday (YYYY-MM-DD).
 */
export function toIcs({ events, monday, weeks, note, mark, stamp, timezone }) {
  const [y, m, d] = monday.split('-').map(Number);
  const date = (week, day, min) => {
    const t = new Date(Date.UTC(y, m - 1, d + (week - 1) * 7 + day - 1, 0, min));
    return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00`;
  };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Second Lap//EN', 'CALSCALE:GREGORIAN'];
  if (timezone) lines.push(`X-WR-TIMEZONE:${timezone}`);
  let n = 0;
  const add = (e, week, rule) => {
    lines.push(
      'BEGIN:VEVENT', `UID:${monday}-${++n}@second-lap`, `DTSTAMP:${stamp}`,
      `DTSTART:${date(week, e.day, e.start)}`, `DTEND:${date(week, e.day, e.end)}`,
      ...(rule ? [rule] : []), `SUMMARY:${text(`${mark} ${e.title}`)}`,
      ...(e.room ? [`LOCATION:${text(e.room)}`] : []), `DESCRIPTION:${text(note)}`, 'STATUS:TENTATIVE', 'END:VEVENT',
    );
  };
  for (const e of events) {
    if (Array.isArray(e.weeks)) e.weeks.forEach((w) => add(e, w));
    else if (e.weeks) {
      const first = e.weeks === 'odd' ? 1 : 2;
      add(e, first, `RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=${Math.floor((weeks - first) / 2) + 1}`);
    } else add(e, 1, `RRULE:FREQ=WEEKLY;COUNT=${weeks}`);
  }
  return [...lines, 'END:VCALENDAR'].map(foldLine).join('\r\n') + '\r\n';
}

/** Link state lives in the hash, so it never reaches a server. */
export function toHash(state) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(state)) {
    if (Array.isArray(v) ? v.length : v) p.set(k, Array.isArray(v) ? JSON.stringify(v) : v);
  }
  return `#${p}`;
}
export function fromHash(hash) {
  const out = {};
  for (const [k, v] of new URLSearchParams(hash.replace(/^#/, ''))) {
    if (!v.startsWith('[')) out[k] = v;
    else {
      try {
        out[k] = JSON.parse(v).filter((x) => typeof x === 'string');
      } catch {
        // A damaged link falls back to the default view.
      }
    }
  }
  return out;
}
