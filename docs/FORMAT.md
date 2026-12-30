# Second Lap data format, version 1

One JSON file describes one programme in one teaching term. Nothing in it depends on a
country, a student information system or a fixed class length.

```jsonc
{
  "format": "second-lap/1",
  "title": { "en": "…", "hu": "…" },
  "sources": [{ "label": "…", "url": "https://…", "date": "2026-09-17" }],
  "term": { "label": "…", "season": 1 },        // season: which part of the year
  "seasons": 2,                                  // semesters 2, trimesters 3, quarters 4
  "courses": [{
    "code": "GEMET002-B2", "name": { "en": "…", "hu": "…" }, "credits": 5,
    "sem": 3,                                    // place in the recommended plan
    "track": null,                               // specialisation, a list of them, or null for everyone
    "pre": ["A", ["B", "C"]],                    // A AND (B OR C)
    "co": ["D"],                                 // must be done, or taken in the same term
    "choice": null,                              // same label = take one of these
    "seasons": [1]                               // when it runs; default: the season of "sem"
  }],
  "cohorts": [{ "id": "2BG1", "sem": 3, "track": null, "size": 22 }],
  "sections": [{
    "id": "s17", "code": "GEMET002-B2",
    "part": "lecture",                           // a student needs one section of each part
    "config": null, "parent": null,              // one configuration per student; a lab may belong to one lecture
    "bundle": null,                              // …or one whole bundle, if bundles are used
    "cohorts": ["2BG1"],                         // home groups; empty if the university has none
    "meetings": [{ "day": 1, "start": 600, "end": 720, "weeks": "odd" }],
    "room": "A1/204", "seats": null,             // seats: open places, null if unknown
    "busy": [], "fixed": false,                  // other times its room, teacher and groups are taken
    "shares": ["s18"]                            // sections here with the same room, teacher or groups
  }]
}
```

- `day` is ISO: 1 Monday to 7 Sunday. `start` and `end` are minutes after midnight, local time.
- `weeks` is `"odd"`, `"even"` or a list such as `[1,2,3]`. Leave it out for every week.
- A missing value means *unknown*. The app shows it as unknown and never fills it in.
- `busy` and `shares` together must be complete, or left out: without them the app proposes no moves.
- No personal data: people appear only as anonymous `busy` times.
