// Readers for the two public source formats of the University of Miskolc:
// the fixed-width timetable (.doc) and the curriculum tables (.docx).
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

/**
 * The .doc mixes 8-bit (windows-1250) and UTF-16 text. A UTF-16 unit is real
 * only if it is Latin or the box-drawing line; anything else is two 8-bit characters.
 */
export function docText(path) {
  const b = readFileSync(path);
  const cp1250 = new TextDecoder('windows-1250');
  let out = '';
  for (let i = 0; i + 1 < b.length; i += 2) {
    const lo = b[i];
    const hi = b[i + 1];
    out += hi <= 1 || (hi === 0x25 && lo === 0) ? String.fromCharCode((hi << 8) | lo) : cp1250.decode(b.subarray(i, i + 2));
  }
  return out;
}

const DAYS = { H: 1, K: 2, SZ: 3, CS: 4, P: 5, SZO: 6 };

/** Timetable rows. `person` stays in memory only; nothing may write it out. */
export function timetableRows(path) {
  const rows = [];
  for (const line of docText(path).split(/[\r\n\f]+/)) {
    if (!/^.{4}[A-ZÁ-Ű]{2,3} /.test(line) || line.length < 80 || line.length > 110) continue;
    const at = (a, b) => line.slice(a, b).trim();
    const tail = line.slice(69).match(/^\s*(\d+)\s+(?:!\s+)?(?:(?:(!?[12])\s+)?(H|K|Szo|Sz|Cs|P)\s+)?(\d+)\s+(\d+)(?:\s+([eg]))?(?:\s+(.*))?$/i);
    if (!tail) throw new Error(`Unreadable row: ${line.slice(0, 54)}|${line.slice(62)}`);
    const [, size, mark, day, start, hours, kind = '', room = ''] = tail;
    rows.push({
      year: at(1, 4), prog: at(8, 15), name: at(15, 52), dept: at(52, 56), person: at(56, 62),
      group: at(62, 69).replace(/^G\s*/, '').replace(/\s+/g, ''), size: Number(size),
      day: day ? DAYS[day.toUpperCase()] : null, start: Number(start), hours: Number(hours),
      mark: mark ?? "", kind: kind.toLowerCase(), room: room.replace(/\s+/g, ''), line,
    });
  }
  return rows;
}

function unzip(path, name) {
  const b = readFileSync(path);
  let e = b.length - 22;
  while (b.readUInt32LE(e) !== 0x06054b50) e--;
  let p = b.readUInt32LE(e + 16);
  for (let i = b.readUInt16LE(e + 10); i > 0; i--) {
    const [nl, xl, cl] = [28, 30, 32].map((o) => b.readUInt16LE(p + o));
    if (b.toString('utf8', p + 46, p + 46 + nl) === name) {
      const off = b.readUInt32LE(p + 42);
      const s = off + 30 + b.readUInt16LE(off + 26) + b.readUInt16LE(off + 28);
      return inflateRawSync(b.subarray(s, s + b.readUInt32LE(p + 20))).toString('utf8');
    }
    p += 46 + nl + xl + cl;
  }
  throw new Error(`${name} not found in ${path}`);
}

/** Curriculum table rows as arrays of cell text; paragraphs inside a cell are separated by "\n". */
export function docxRows(path) {
  const plain = (x) =>
    x.replace(/<\/w:p>|<w:br\/>/g, '\n').replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
  const xml = unzip(path, 'word/document.xml');
  return [...xml.matchAll(/<w:tr[ >].*?<\/w:tr>/gs)].map((r) => [...r[0].matchAll(/<w:tc>.*?<\/w:tc>/gs)].map((c) => plain(c[0])));
}
