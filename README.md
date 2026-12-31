# Second Lap (Pótkör)

**Failed a course? See whether you can retake it next to your normal semester, in your university's real timetable.**

Cosmo Hacks 2026, College+ division, solo project. English and Hungarian.

![A failed course that does not fit: the panel is red and the clashing classes are marked in the week](docs/images/1-does-not-fit.png)

Students who follow the recommended plan get a timetable that fits. Students who repeat a course need classes from two
years at once, and have to check by hand whether they fit. Second Lap does it for them, for one student and for a whole programme.

- **My retake:** pick your group and the failed courses. The app tries every combination of groups. It shows the week
  that fits and which groups to swap, or the exact classes that collide and what slips because of prerequisites.
- **Whole programme:** every retake in one table, and a ranking of single class moves that would make the most of them
  fit, without a new clash for study groups, the teacher or the room. Moves can be applied one after another.
- **Several moves together:** a search for plans of up to three moves, where one class may step aside for another.
- **Prerequisite map:** what a course needs and what waits for it.
- **Your university:** load a timetable, and optionally a curriculum, from CSV, or a timetable from FET, UniTime or
  OneRoster. Columns are matched in the browser, rows that cannot be read are listed. The open format is described in [docs/FORMAT.md](docs/FORMAT.md).
- **Guided tour:** nine short steps over the real app. It opens on the first visit, can be skipped, and starts again from
  the header at any time. Arrow keys and Esc work.
- Shareable link, calendar file (marked as an estimate), text for the registrar, CSV exports.

## What the real data shows

| Dataset | On schedule | First retakes that do not fit |
|---|---|---|
| University of Miskolc, spring 2025/26 | 9 of 9 study groups fit | 22 of 45 |
| University of Miskolc, autumn 2026/27 | 13 of 13 study groups fit | 42 of 77 |
| University of Maryland, spring 2027 | 4 of 4 plan semesters fit | 1 of 14 by time alone |

In Miskolc's spring timetable the best single move found leaves 19 of the 22, a plan of three moves leaves 13. The plan was
checked against the original timetable: no clash for study groups, teachers or rooms.

A *retake* here is one failed course for one study group, not a number of students: failure counts are not public.
Study groups of one or two people are left out. In Maryland the published problem is open seats, not hours.

## Run it

No build step and no dependencies.

```sh
npm start        # http://localhost:4173
npm test         # engine, plan, import and export tests
npm run test:browser   # needs Playwright and a running server (npm start)
```

## How it is built

| Part | File |
|---|---|
| Exact search, prerequisites, ranking of moves | `src/engine.js` |
| CSV import and dataset checks | `src/csv.js` |
| FET, UniTime and OneRoster files | `src/standards.js` |
| Prerequisite map | `src/graph.js` |
| Guided tour | `src/guide.js` |
| Demo video and its voice | `video/second-lap-demo.mp4`, `video/record.cjs`, `video/narrate.py` |
| Calendar, CSV and link exports | `src/exports.js` |
| Views and timetable | `src/views/`, `src/week.js` |
| Public data to neutral format | `scripts/miskolc/`, `scripts/umd/` |

The solver is checked against brute force on 300 random timetables. The FET reader was also tried on a solved university
example that ships with FET, and the UniTime reader gives the same times as UniTime's own CPSolver for the test file. It has
not been tried on a real UniTime export yet.

## Limits

- The search for several moves is not exhaustive: a plan it shows is free of new clashes, but a better one may exist.
- A move is checked against the published timetable only. Travel between buildings, room size and agreements are not in it.
- OneRoster has no days or clock times, so the user enters when each period is.
- Retakes usually happen in a term whose timetable is not out yet, so the latest timetable is only a guide. From autumn
  2025 to autumn 2026, 24 of 33 lecture slots and 44 of 74 practice slots of the Miskolc programme stayed in place.
- Open seats in Miskolc, compulsory attendance, exam-only courses and failure counts are not public and not guessed.
- `!1` and `!2` in the Miskolc timetable are read as odd and even weeks.
- The Maryland plan covers the fixed courses, not general education or technical electives. Its prerequisites were
  transcribed from the catalogue text by hand.
- English names of the Hungarian courses are our translations.

## Data and privacy

Sources are public pages, linked in the app footer. Teacher names are dropped during preparation; the repository holds
only anonymous busy times. The app has no server, account or tracking. This is not an official service of any university.

## AI use

- **Claude (Anthropic)** wrote the plan, code, tests, data importers and texts, directed by the author.
- **Gemini (Google)** reviewed the concept twice and the usability of the redesigned interface once, proposed features and test situations, and
  drafted the interface warnings, the video narration and the project description. Its output was checked: of six test data
  sets it proposed for the plan search, one was right, so the situations were kept and the data rewritten.
- **Kokoro** (free speech model, Apache 2.0) speaks the narration of the demo video.
- The running app contains no AI. Its answers come from a deterministic search.

Font: Host Grotesk, SIL Open Font License (`fonts/OFL.txt`).
