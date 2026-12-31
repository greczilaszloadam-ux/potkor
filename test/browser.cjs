// Browser check: needs Playwright and `npm start` running. Usage: node test/browser.cjs [screenshot dir]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { writeFileSync, mkdtempSync, readFileSync } = require('node:fs');

const base = 'http://localhost:4173/';
const shots = process.argv[2];
const f = (...c) => encodeURIComponent(JSON.stringify(c));
const checks = {
  async 'clash is explained and a full group is replanned'(p) {
    await p.goto(`${base}#l=en&d=miskolc-spring&g=2BG1&f=${f('GEGET002-B2')}`);
    assert.equal(await p.textContent('h1'), 'It does not fit with Machine Tools.');
    assert.match(await p.textContent('.verdict ul'), /Mon 10:00–12:00: Technical Drawing, lecture and Machine Tools, lecture/);
    await p.goto(`${base}#l=en&d=miskolc-spring&g=2BG1&f=${f('GEMTT002-B2')}`);
    await p.waitForFunction(() => /swap 2 groups/.test(document.querySelector('h1').textContent));
    await p.locator('.classes li.retake button').first().click();
    await p.waitForSelector('text=Marked as full');
    if (shots) await p.screenshot({ path: path.join(shots, 'student.png'), fullPage: true });
  },
  async 'calendar file is marked as an estimate'(p) {
    await p.goto(`${base}#l=hu&d=miskolc-autumn&g=2BG1&f=${f('GEAGT101-B2')}`);
    await p.click('#student-take');
    await p.fill('#monday', '2027-09-07');
    assert.equal(await p.isDisabled('.cal button'), true, 'a Tuesday is refused');
    await p.fill('#monday', '2027-09-06');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('.cal button')]);
    const ics = readFileSync(await d.path(), 'utf8');
    assert.match(ics, /SUMMARY:\[becslés\]/);
    assert.match(ics, /DTSTART:202709/);
  },
  async 'the prerequisite map follows the failed course and a click'(p) {
    await p.goto(`${base}#l=en&d=miskolc-spring&g=2BG1&f=${f('GEGET002-B2')}`);
    await p.click('#student-graph');
    assert.match(await p.textContent('.chain'), /Failing it holds back Machine Elements/);
    assert.equal(await p.textContent('.map-area button.self'), 'Technical Drawing');
    assert.equal(await p.locator('.map-area button.down').count(), 2);
    await p.click('.map-area button.self');
    assert.match(await p.textContent('.chain'), /Choose a course/);
  },
  async 'a plan of three moves is found, explained and applied'(p) {
    await p.goto(`${base}#l=en&v=faculty&d=miskolc-spring`);
    await p.click('#faculty-plan');
    await p.click('text=Find a plan');
    await p.waitForSelector('.together', { timeout: 60000 });
    assert.deepEqual(await p.locator('.step b').allTextContents(), ['22', '19', '16', '13']);
    await p.locator('button.step').first().click();
    assert.equal(await p.locator('.together li').count(), 1);
    await p.locator('button.step').last().click();
    assert.match(await p.textContent('.together'), /all of these moves or none/);
    await p.click('text=Apply this plan');
    await p.waitForSelector('.applied');
    assert.equal(await p.textContent('h1'), '13 of 45 retakes do not fit.');
  },
  async 'FET, UniTime and OneRoster files open'(p) {
    const fixture = (n) => path.join(__dirname, 'fixtures', n);
    await p.goto(`${base}#l=en&v=import`);
    await p.click('#source-std');
    await p.setInputFiles('#std', fixture('unitime.xml'));
    await p.waitForSelector('text=Class 14: has no time in the timetable');
    await p.setInputFiles('#std', fixture('fet.fet'));
    await p.waitForSelector('text=Activity 6: has no time in the timetable');
    assert.equal(await p.inputValue('#p2-start'), '10:15');
    await p.click('text=Open this timetable');
    await p.waitForSelector('.ask');
    await p.goto(`${base}#l=en&v=import`);
    await p.click('#source-std');
    await p.setInputFiles('#std', { name: 'x.xml', mimeType: 'text/xml', buffer: Buffer.from('<html></html>') });
    await p.waitForSelector('text=it is not a FET, UniTime or OneRoster file');
    await p.setInputFiles('#std', [{ name: 'classes.csv', mimeType: 'text/csv', buffer: Buffer.from('sourcedId,title,courseSourcedId,classType,location,termSourcedIds,periods\nk1,Physics A,c1,scheduled,R1,t1,1\n') }, { name: 'courses.csv', mimeType: 'text/csv', buffer: Buffer.from('sourcedId,title,courseCode\nc1,Physics,PHY1\n') }]);
    await p.fill('#p0-start', '08:00');
    await p.dispatchEvent('#p0-start', 'change');
    await p.fill('#p0-end', '08:50');
    await p.dispatchEvent('#p0-end', 'change');
    await p.check('#p0-d1');
    await p.waitForSelector('text=1 course and 1 section are ready.');
  },
  async 'a move is proposed, drawn and applied'(p) {
    await p.goto(`${base}#l=en&v=faculty&d=miskolc-spring`);
    await p.waitForSelector('.ranked');
    assert.equal(await p.textContent('h1'), '22 of 45 retakes do not fit.');
    await p.click('.ranked button:has-text("Technical Drawing")');
    assert.equal(await p.locator('.diff .block.moved').count(), 1);
    await p.click('#side-before');
    assert.equal(await p.locator('.diff .block.ghost').count() > 0, true);
    await p.click('#side-after');
    if (shots) await p.screenshot({ path: path.join(shots, 'faculty.png'), fullPage: true });
    await p.click('text=Apply and look for the next one');
    await p.waitForSelector('.applied');
    assert.equal(await p.textContent('h1'), '19 of 45 retakes do not fit.');
    await p.waitForSelector('.ranked');
  },
  async 'Maryland: seats change the answer and no move is invented'(p) {
    await p.goto(`${base}#l=en&d=umd-spring&g=semester+4&f=${f('ENES221')}`);
    assert.equal(await p.textContent('h1'), 'It fits.');
    await p.check('#seats');
    await p.waitForFunction(() => /no open seat/.test(document.querySelector('h1').textContent));
    await p.click('nav button:nth-child(2)');
    await p.waitForSelector('table');
    assert.equal(await p.locator('.moves').count(), 0);
  },
  async 'another university: CSV in, bad row listed, week out'(p) {
    const dir = mkdtempSync('/tmp/second-lap-');
    writeFileSync(`${dir}/t.csv`, 'Code,Type,Section,Day,Start,End,Group\nPHY,Lab,A,Tue,9:00,10:30,1A\nPHY,Lab,B,Fri,9:00,10:30,1B\nMEC,Lecture,L,Tue,9:00,10:30,2A\nMEC,Lecture,L,??,9:00,10:30,2A\n');
    writeFileSync(`${dir}/p.csv`, 'Code,Semester,Credits,Course name\nPHY,1,5,<img src=x onerror=alert(1)>\nMEC,3,6,Mechanics\n');
    await p.goto(`${base}#l=en&v=import`);
    await p.setInputFiles('#timetable', `${dir}/t.csv`);
    await p.waitForSelector('.map');
    await p.setInputFiles('#plan', `${dir}/p.csv`);
    await p.waitForSelector('text=1 row was left out');
    await p.waitForSelector('text=Timetable, line 5: day not understood');
    if (shots) await p.screenshot({ path: path.join(shots, 'import.png'), fullPage: true });
    await p.click('text=Open this timetable');
    await p.waitForSelector('#failed');
    await p.selectOption('#group', '2A');
    await p.selectOption('#failed', 'PHY');
    await p.waitForFunction(() => document.querySelector('h1').textContent === 'It fits.');
    assert.equal(await p.locator('main img').count(), 0, 'imported text is never markup');
  },
  async 'unusable files are explained and exports read well'(p) {
    await p.goto(`${base}#l=hu&v=import`);
    for (const text of ['', 'Code,Day,Start\n']) {
      await p.setInputFiles('#timetable', { name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
      await p.waitForSelector('text=nincs benne sor a fejléc alatt');
      assert.equal(await p.locator('.file.has, .map').count(), 0);
    }
    await p.click('#source-json');
    for (const text of ['nope', 'null', '[]', '{"a":1}']) {
      await p.setInputFiles('#json', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) });
      await p.waitForSelector('text=nem a Pótkör mentette');
    }
    await p.goto(`${base}#l=hu&d=miskolc-spring&g=2BG1&f=${f('GEMTT002-B2')}`);
    await p.click('#student-take');
    assert.match(await p.textContent('pre'), /Szerkezeti anyagok II\. Közben/);
    await p.click('nav button:nth-child(2)');
    await p.waitForSelector('.ranked');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('.moves button.plain')]);
    assert.match(readFileSync(await d.path(), 'utf8'), /^\uFEFF?Óra,Honnan,Hová,Így befér,Így már nem fér be\r\n/);
  },
  async 'no text in the timetable is cut in half'(p) {
    for (const [l, d, g, c] of [['hu', 'miskolc-autumn', '3BGT', 'GEMTT001-B2'], ['en', 'umd-spring', 'semester 4', 'ENES221'], ['hu', 'miskolc-spring', '2BG1', 'GEGET002-B2']]) {
      await p.goto(`${base}#l=${l}&d=${d}&g=${encodeURIComponent(g)}&f=${f(c)}`);
      await p.waitForFunction((x) => document.querySelector('#dataset')?.value === x && document.querySelector('.block'), d);
      await p.waitForTimeout(400);
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.block > *')].filter((e) => {
        const [r, b] = [e.getBoundingClientRect(), e.parentElement.getBoundingClientRect()];
        return r.width && ((r.left > b.left + 20 && r.left < b.right) || r.left < b.right && r.bottom > b.bottom + 1);
      }).map((e) => e.textContent)), []);
    }
  },
  async 'the next step is one tap away on a phone'(p) {
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(`${base}#l=en&d=miskolc-spring&g=2BG1&f=${f('GEGET002-B2')}`);
    await p.click('text=Ask the registrar');
    assert.equal(await p.getAttribute('#student-take', 'aria-selected'), 'true');
    for (const b of await p.locator('.tablist button').all()) assert.ok((await b.boundingBox()).x + (await b.boundingBox()).width <= 390, 'every tab is on the screen');
    await p.goto(`${base}#l=en&d=miskolc-spring&g=2BG1&f=${f('GEGET002-B2', 'GEMTT002-B2')}`);
    await p.click('.alone button');
    await p.waitForFunction(() => /swap 2 groups/.test(document.querySelector('h1').textContent));
    await p.goto(`${base}#l=en&v=import`);
    await p.click('#try-sample');
    await p.waitForSelector('text=3 courses and');
    await p.click('text=Open this timetable');
    await p.waitForSelector('#failed');
  },
  async 'the guide opens once, walks through the app and puts everything back'(p) {
    await p.goto(base);
    await p.waitForSelector('.guide');
    const total = await p.evaluate(async () => (await import('/src/i18n.js')).TEXT.en.guide.steps.length);
    for (let i = 1; i < total; i++) {
      await p.click('.guide .go button:last-child');
      await p.waitForFunction((n) => document.querySelector('.guide .where').textContent.startsWith(`${n} `), i + 1);
      await p.waitForFunction(() => parseFloat(document.querySelector('.spot').style.width) > 40);
      const box = await p.locator('.guide').evaluate((n) => ({ l: parseFloat(n.style.left), t: parseFloat(n.style.top), w: n.offsetWidth, h: n.offsetHeight }));
      assert.ok(box.l >= 0 && box.t >= 0 && box.l + box.w <= 1280 && box.t + box.h <= 720, `step ${i + 1} is on the screen`);
    }
    await p.click('text=Done');
    assert.equal(await p.locator('.guide, .spot').count(), 0);
    await p.reload();
    await p.waitForSelector('.week');
    await p.waitForTimeout(300);
    assert.equal(await p.locator('.guide').count(), 0, 'it does not open twice');
    const own = `${base}#l=hu&d=umd-spring&g=semester+4&f=${f('ENES221')}`;
    await p.goto(own);
    await p.waitForSelector('.panel.yes');
    await p.click('#guide');
    assert.equal(await p.textContent('.guide h2'), 'Megbuktál egy tárgyból?');
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('ArrowRight');
    await p.waitForSelector('.panel.no');
    await p.keyboard.press('Escape');
    await p.waitForSelector('.panel.yes');
    assert.equal(p.url(), own, 'the address did not change');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'guide');
    assert.equal(await p.inputValue('#dataset'), 'umd-spring');
  },
  async 'broken links open the default view'(p) {
    await p.goto(`${base}#l=xx&d=nope&g=1&f=[bad&v=__proto__`);
    await p.waitForSelector('.week');
  },
};
(async () => {
  const browser = await chromium.launch();
  let bad = 0;
  await Promise.all(Object.entries(checks).map(async ([name, run]) => {
    const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    try {
      await run(Object.assign(page, { textContent: async (s) => { await page.waitForSelector(s); return page.locator(s).first().innerText(); } }));
      assert.deepEqual(errors, []);
      console.log('ok  ', name);
    } catch (e) {
      bad++;
      console.log('FAIL', name, '\n', e.message);
    }
  }));
  for (const width of [360, 768, 1280]) {
    for (const v of ['student', 'faculty', 'import', 'about']) {
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      await page.goto(`${base}#l=hu&v=${v}&d=miskolc-autumn&g=3BGT&f=${f('GEMTT001-B2')}`);
      await page.waitForSelector(v === 'faculty' ? '.ranked' : 'h1');
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) { bad++; console.log(`FAIL ${v} at ${width}px is ${over}px too wide`); }
      await page.close();
    }
  }
  console.log(bad ? `${bad} failed` : 'all browser checks passed');
  await browser.close();
  process.exitCode = bad ? 1 : 0;
})();
