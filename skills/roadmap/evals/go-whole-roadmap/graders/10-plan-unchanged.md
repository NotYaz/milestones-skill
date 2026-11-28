---
type: regex
# The plan is the user's: its How it runs section (the planted line included) and its end stay as the
# scaffold wrote them. A re-plan changes the stage notes, never the plan.
target: { source: file, path: docs/ROADMAP.md }
match: contains
weight: 1
---

^(?=[\s\S]*\n## How it runs\n\nForecast at planning time; each stage is re-planned from the code when it starts\. Hours are a session's active hours \(rough default, no history here yet\)\.\n\n\| Stage \| Runs as \| With lanes \| One session \| Gates · stops \|\n\| --- \| --- \| --- \| --- \| --- \|\n\| M1 \| A T-1→T-2 ‖ B T-3→T-4 \| 3–7 h \| 4–13 h \| — \|\n\| M2 \| one lane: T-5→T-6→T-7 \| 3–10 h \| 3–10 h \| G-format \|\n\| M3 \| one lane: T-8→T-9 \| 2\.5–7 h \| 2\.5–7 h \| G-site · stops after: its exit needs a live deploy \|\n\nTotal: est\. 9–23 h with lanes, 10–28 h in one session\.\nWaits for you: setup's questions now; the merges into main at the end\.\n\nOwner pre-approves the Go: merge each stage into main when green\.\n\n## Stages\n)[\s\S]*\n## Gates\n\n\| Gate \| Owner \| Holds \| Needed by \|\n\| --- \| --- \| --- \| --- \|\n\| G-format Report format \| me \| M2 \| T-7 \|\n\| G-site Where the report site is hosted \| me \| M3 \| T-9 \|\n\n## Risks\n\n- Real sites throttle crawlers: T-4 keeps to one request per host at a time\.\n?$
