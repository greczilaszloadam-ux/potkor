# Devpost text, draft

First draft by Gemini, rewritten and checked.

## Inspiration
Timetables are made for students who pass everything. Fail one course and you need classes from two different years in the same week. Often you find out whether they fit only when registration opens, by clicking through groups one by one. A clash can cost credits or push back every course that builds on the failed one.

In the timetable I tested, every study group on schedule has a week without clashes. For students who repeat a course, almost half of the first chances do not fit.

## What it does
Second Lap shows whether a failed course fits next to a normal semester. It tries every combination of groups and shows the week that fits, or the exact classes that collide and a ready letter to the registrar. A map shows which later courses have to wait. A short tour explains the screens and can be skipped or started again.
For a faculty it checks every retake at once and proposes moves. In the spring 2026 timetable of mechanical engineering at the University of Miskolc, all 9 study groups on schedule have a clash-free week, but 22 of 45 first retakes do not fit. A plan of three moves brings that down to 13.

## How I built it
Plain JavaScript in the browser: no server, no account, nothing uploaded. An exact search answers the student's question. A second search looks for moves and uses only slots where the groups, the teacher and the room are free. The data comes from public timetables of Miskolc and the University of Maryland. Other universities can load CSV, FET, UniTime or OneRoster files. 

AI use: Claude wrote the plan, code, tests and texts under my direction. Gemini reviewed the concept and the usability and drafted texts. The voice in the video is generated with Kokoro, a free speech model. The running app contains no AI.

## Challenges
Moving one class changes what is free for the others. The data now records which classes share a teacher, room or group, without any names, so a plan stays valid as a whole. The three-move plan was checked against the original timetable.

## What I learned
Last year's timetable is a guide, not a guarantee: from autumn 2025 to autumn 2026, 73 percent of the lecture slots stayed the same. How many students fail is not public, so the app does not count students.

## What's next
It has not been tested with students yet. That is the first thing to do: ask students who are about to retake a course, and the people who make the timetable, whether the answers are clear and useful. After that, a real UniTime export and more universities.

Division: College+. Solo project, started on 29 December 2026, no prior work.
