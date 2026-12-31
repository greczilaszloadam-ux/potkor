# Devpost text, draft

First draft by Gemini, rewritten and checked. `[TODO]` marks what only the author can write.

## Inspiration
[TODO: your own reason, for example a retake you or a classmate could not fit in.]
In the timetable I tested, every study group on schedule has a week without clashes. For students who repeat a course, almost half of the first chances do not fit.

## What it does
Second Lap shows whether a failed course fits next to a normal semester. It tries every combination of groups and shows the week that fits, or the exact classes that collide and a ready letter to the registrar. A map shows which later courses have to wait. A short tour explains the screens and can be skipped or started again.
For a faculty it checks every retake at once and proposes moves. In the spring 2026 timetable of mechanical engineering at the University of Miskolc, all 9 study groups on schedule have a clash-free week, but 22 of 45 first retakes do not fit. A plan of three moves brings that down to 13.

## How I built it
Plain JavaScript in the browser: no server, no account, nothing uploaded. An exact search answers the student's question. A second search looks for moves and uses only slots where the groups, the teacher and the room are free. The data comes from public timetables of Miskolc and the University of Maryland. Other universities can load CSV, FET, UniTime or OneRoster files. I used Claude for the code and Gemini for reviews and first drafts. The running app contains no AI.

## Challenges
Moving one class changes what is free for the others. The data now records which classes share a teacher, room or group, without any names, so a plan stays valid as a whole. I checked the three-move plan against the original timetable.

## What I learned
Last year's timetable is a guide, not a guarantee: from autumn 2025 to autumn 2026, 73 percent of the lecture slots stayed the same. How many students fail is not public, so the app does not count students.

## What's next
[TODO: feedback from real students and timetable staff.]

---

# Form checklist (checked against the Devpost page and the rules on 31 Dec 2026)

- Deadline: 18 Jan 2027, 16:00 CST (23:00 in Budapest). Registration closes at the same time.
- Project name: Second Lap
- Elevator pitch: Failed a course? See whether you can retake it next to your normal semester, in your university's real timetable.
- Division: College+ (state it first in the video). Team: solo.
- Built with: JavaScript, HTML, CSS, Web Workers, Node.js test runner, Playwright
- AI use: Claude wrote the plan, code, tests and texts, directed by the author. Gemini reviewed the concept and usability and drafted texts. The app itself contains no AI.
- Prior work: none. The repository was started on 29 Dec 2026, inside the build window that opened on 19 Dec.
- [TODO] Repository made public, link added. It must show the commit history.
- [TODO] Video, 2 to 3 minutes, link added.
