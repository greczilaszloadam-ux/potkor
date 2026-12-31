// Records the demo video: the running app with captions and, if there is one, a spoken narration.
// Needs Playwright, ffmpeg and `npm start`. Usage:
//   node video/record.cjs --text > lines.json        the sentences, for video/narrate.py
//   node video/record.cjs out.mp4 [narration dir]    the video; without a directory it is silent
const { chromium } = require('playwright');
const { mkdtempSync, writeFileSync, readFileSync, rmSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const path = require('node:path');

const out = path.resolve(process.argv[2] ?? 'rehearsal.mp4');
const voice = process.argv[3] && path.resolve(process.argv[3]);
const base = 'http://localhost:4173/';
const q = (o) => '#' + Object.entries({ l: 'en', ...o }).map(([k, v]) => `${k}=${encodeURIComponent(Array.isArray(v) ? JSON.stringify(v) : v)}`).join('&');
const go = (o) => async (p) => { await p.evaluate((h) => { location.hash = h; window.scrollTo(0, 0); }, q(o)); await p.waitForTimeout(350); };
const to = (sel, off = 90) => (p) => p.evaluate(([s, o]) => scrollTo({ top: document.querySelector(s).getBoundingClientRect().top + scrollY - o, behavior: 'smooth' }), [sel, off]);
const click = (sel) => async (p) => {
  const el = p.locator(sel).first();
  await el.evaluate((n) => { n.style.outline = '3px solid #2563eb'; n.style.outlineOffset = '3px'; });
  await p.waitForTimeout(600);
  await el.click();
  await el.evaluate((n) => { n.style.outline = ''; }).catch(() => {});
};
// [narration, action before it, action halfway through]
const scenes = [
  ['This project is in the College+ division. If you fail a course, you take it again next to your normal semester. Second Lap checks whether both fit into the real timetable.', go({ d: 'miskolc-spring', g: '2BG1' })],
  ['This is mechanical engineering at the University of Miskolc in Hungary, spring 2026. You pick your study group and a course you failed. Second Lap tries every combination of groups. This one fits if you swap two groups.', click('.examples button >> nth=0'), to('.verdict')],
  ['Technical Drawing does not fit. Its lecture collides with Machine Tools on Monday at ten, and there is no other lecture to choose. Even the best week that is left loses four credits.', async (p) => { await p.evaluate(() => scrollTo(0, 0)); await click('.examples button >> nth=2')(p); }],
  ['Failing it also holds back Machine Elements One and Two. The map shows what waits for what.', async (p) => { await to('.tablist', 20)(p); await p.waitForTimeout(500); await click('#student-graph')(p); }],
  ['A faculty can ask the same question for everyone. All nine study groups on schedule have a week without clashes. But 22 of 45 first retakes do not fit.', go({ v: 'faculty', d: 'miskolc-spring' })],
  ['Moving one class can help. If the Technical Drawing lecture goes from Monday ten to Friday ten, three second-year groups can retake it. The groups, the teacher and the room are free.', async (p) => { await click('.ranked button:has-text("Technical Drawing")')(p); await click('#side-before')(p); await to('.moves', 20)(p); }, click('#side-after')],
  ['Some moves only work together, so Second Lap also looks for plans.', async (p) => { await p.evaluate(() => scrollTo(0, 0)); await click('#faculty-plan')(p); await click('.plan button')(p); await p.waitForSelector('.together', { timeout: 60000 }); }],
  ['Here, a Machining Processes class steps aside. Machine Tools takes its place. Automation moves to Friday morning. Now 13 retakes do not fit, instead of 22. The plan was checked against the original timetable: no new clash for groups, teachers or rooms. A better plan may exist, and the page says so.', to('.steps', 20)],
  ['It is not tied to one school. The second example is the University of Maryland. There the hours mostly fit, and open seats are the problem.', async (p) => { await go({ d: 'umd-spring', g: 'semester 4', f: ['ENES221'] })(p); await click('#student-classes')(p); await p.evaluate(() => scrollTo(0, 0)); }, click('#seats')],
  ['Any university can load a CSV file, or a file from FET, UniTime or OneRoster. It is read on your own device and is not uploaded.', go({ v: 'import' }), async (p) => { await click('#source-std')(p); await p.setInputFiles('#std', path.join(__dirname, '../test/fixtures/fet.fet')); }],
  ['A short tour walks new users through all of this. They can skip it, or start it again at any time.', async (p) => { await go({ d: 'miskolc-spring', g: '2BG1' })(p); await click('#guide')(p); await p.waitForTimeout(1200); await click('.guide .go button:last-child')(p); await p.waitForTimeout(1200); await click('.guide .go button:last-child')(p); }],
  ['Last year\u2019s timetable is a guide, not a guarantee. From one autumn to the next, 73 percent of the lecture slots stayed the same. How many students fail is not public, so the app does not count it. The code and the list of AI tools are in the repository. This voice is computer-generated too.', async (p) => { await p.keyboard.press('Escape'); await p.waitForTimeout(200); await go({ v: 'about' })(p); }],
];

// Captions change by sentence.
const split = (text) => text.match(/[^.:]+[.:](?=\s|$)/g).map((s) => s.trim());
if (process.argv[2] === '--text') {
  console.log(JSON.stringify(scenes.flatMap(([text]) => split(text)), null, 1));
  process.exit();
}
const spokenFor = voice ? JSON.parse(readFileSync(path.join(voice, 'seconds.json'), 'utf8')) : null;

(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'lap-'));
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, locale: 'en-US' })).newPage();
  await page.goto(base + q({ d: 'miskolc-spring', g: '2BG1' }));
  await page.waitForSelector('.week');
  await page.addStyleTag({ content: '#cap{position:fixed;inset:auto 0 0;z-index:30;background:#1b1918;color:#fff;font:600 21px/1.35 Host Grotesk,sans-serif;padding:12px 60px 14px;text-align:center;min-height:84px;display:grid;place-items:center}body{padding-bottom:110px}' });
  await page.evaluate(() => { const c = document.createElement('div'); c.id = 'cap'; document.body.append(c); });
  const frames = [];
  const cdp = await page.context().newCDPSession(page);
  let saving = true;
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    if (!saving) return;
    const name = path.join(dir, `${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(name, Buffer.from(data, 'base64'));
    frames.push([name, metadata.timestamp]);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080 });
  const t0 = Date.now();
  const srt = [];
  const said = [];
  const stamp = (ms) => new Date(ms).toISOString().slice(11, 23).replace('.', ',');
  for (const [text, before, half] of scenes) {
    const start = Date.now();
    const sentences = split(text);
    const all = text.split(' ').length;
    let spoken = 0;
    const act = before?.(page);
    for (const s of sentences) {
      const from = Date.now();
      await page.evaluate((x) => { document.getElementById('cap').textContent = x; }, s);
      if (half && spoken < all / 2 && spoken + s.split(' ').length >= all / 2) { await act; await half(page); }
      spoken += s.split(' ').length;
      await page.waitForTimeout(Math.max(200, (spokenFor ? spokenFor[srt.length] + (s.endsWith(':') ? 0.12 : 0.32) : s.split(' ').length / 2.45) * 1000 - (Date.now() - from)));
      said.push(from - t0);
      srt.push(`${srt.length + 1}\n${stamp(from - t0)} --> ${stamp(Date.now() - t0)}\n${s}\n`);
    }
    await act;
    await page.waitForTimeout(450);
    console.log(((start - t0) / 1000).toFixed(1), text.slice(0, 60));
  }
  saving = false;
  const end = Date.now() / 1000;
  await browser.close();
  writeFileSync(path.join(dir, 'list.txt'), frames.map(([n, t], i) => `file '${n}'\nduration ${Math.max(0.001, (frames[i + 1]?.[1] ?? end) - t).toFixed(4)}`).join('\n') + `\nfile '${frames.at(-1)[0]}'\n`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-vf', 'fps=30,scale=1920:1080,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', voice ? `${out}.silent.mp4` : out]);
  if (voice) {
    const inputs = said.flatMap((_, i) => ['-i', path.join(voice, `${i}.wav`)]);
    const mix = `${said.map((ms, i) => `[${i + 1}]adelay=${Math.round(ms)}:all=1[a${i}]`).join(';')};${said.map((_, i) => `[a${i}]`).join('')}amix=inputs=${said.length}:normalize=0,loudnorm=I=-16:TP=-1.5,aresample=48000[a]`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${out}.silent.mp4`, ...inputs, '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out]);
    rmSync(`${out}.silent.mp4`);
  }
  writeFileSync(out.replace(/\.mp4$/, '.srt'), srt.join('\n'));
  console.log('length', (end - t0 / 1000).toFixed(1), 's,', frames.length, 'frames');
})();
