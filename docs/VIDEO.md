# Demo video, narration

372 words, 2:22. First draft by Gemini, rewritten and checked against the app. The voice is Kokoro, a free model that runs locally
(`video/narrate.py`). `video/record.cjs` plays this text over the running app, with captions, and writes an `.srt` file.

1. This project is in the College+ division. If you fail a course, you take it again next to your normal semester. Second Lap checks whether both fit into the real timetable.
2. This is mechanical engineering at the University of Miskolc in Hungary, spring 2026. You pick your study group and a course you failed. Second Lap tries every combination of groups. This one fits if you swap two groups.
3. Technical Drawing does not fit. Its lecture collides with Machine Tools on Monday at ten, and there is no other lecture to choose. Even the best week that is left loses four credits.
4. Failing it also holds back Machine Elements One and Two. The map shows what waits for what.
5. A faculty can ask the same question for everyone. All nine study groups on schedule have a week without clashes. But 22 of 45 first retakes do not fit.
6. Moving one class can help. If the Technical Drawing lecture goes from Monday ten to Friday ten, three second-year groups can retake it. The groups, the teacher and the room are free.
7. Some moves only work together, so Second Lap also looks for plans.
8. Here, a Machining Processes class steps aside. Machine Tools takes its place. Automation moves to Friday morning. Now 13 retakes do not fit, instead of 22. The plan was checked against the original timetable: no new clash for groups, teachers or rooms. A better plan may exist, and the page says so.
9. It is not tied to one school. The second example is the University of Maryland. There the hours mostly fit, and open seats are the problem.
10. Any university can load a CSV file, or a file from FET, UniTime or OneRoster. It is read on your own device and is not uploaded.
11. A short tour walks new users through all of this. They can skip it, or start it again at any time.
12. Last year’s timetable is a guide, not a guarantee. From one autumn to the next, 73 percent of the lecture slots stayed the same. How many students fail is not public, so the app does not count it. The code and the list of AI tools are in the repository. This voice is computer-generated too.
