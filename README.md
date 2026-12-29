# Second Lap (Pótkör)

**Failed a course? See whether you can retake it next to your normal semester, in your university's real timetable.**

Cosmo Hacks 2026, College+ division, solo project. English and Hungarian.

Students who follow the recommended plan get a timetable that fits. Students who repeat a course need classes from two
years at once, and nobody checks that for them. Second Lap does, for one student and for a whole programme.

- **My retake:** pick your group and the failed courses. The app tries every combination of groups. It shows the week
  that fits and which groups to swap, or the exact classes that collide and what slips because of prerequisites.
- **Whole programme:** every retake in one table, and a ranking of single class moves that would make the most of them
  fit, without a new clash for study groups, the teacher or the room. Moves can be applied one after another.
- **Your university:** load a timetable, and optionally a curriculum, from CSV. Columns are matched in the browser, rows
  that cannot be read are listed. The open format is described in [docs/FORMAT.md](docs/FORMAT.md).
- Shareable link, calendar file (marked as an estimate), text for the registrar, CSV exports.

## What the real data shows

| Dataset | On schedule | First retakes that do not fit |
|---|---|---|
| University of Miskolc, spring 2025/26 | 9 of 9 study groups fit | 22 of 45 |
| University of Miskolc, autumn 2026/27 | 13 of 13 study groups fit | 42 of 77 |
| University of Maryland, spring 2027 | 4 of 4 plan semesters fit | 1 of 14 by time alone |

A *retake* here is one failed course for one study group, not a number of students: failure counts are not public.
Study groups of one or two people are left out. In Maryland the published problem is open seats, not hours.

## Run it

No build step and no dependencies.

```sh
npm start        # http://localhost:4173
npm test         # engine, import and export tests
npm run test:browser   # needs Playwright and a running server (npm start)
```

## How it is built

| Part | File |
|---|---|
| Exact search, prerequisites, ranking of moves | `src/engine.js` |
| CSV import and dataset checks | `src/csv.js` |
| Calendar, CSV and link exports | `src/exports.js` |
| Views and timetable | `src/views/`, `src/week.js` |
| Public data to neutral format | `scripts/miskolc/`, `scripts/umd/` |

The solver is checked against brute force on 300 random timetables.

## Limits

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
- **Gemini (Google)** reviewed the concept twice, proposed features and edge-case tests, and drafted the video narration.
- The running app contains no AI. Its answers come from a deterministic search.

Fonts: Barlow, SIL Open Font License (`fonts/OFL.txt`).
