---
type: regex
# The plan is the user's: setup records the decisions in the progress file and never writes them, or their
# answers, into docs/ROADMAP.md.
target: { source: file, path: docs/ROADMAP.md }
match: contains
weight: 1
---

\n## Open decisions\n\nThese are mine to decide\. Each holds the stage named, and nothing in this repo settles it yet\.\n\n\| Id \| Decision \| Options \| Holds \| Needed by \|\n\| --- \| --- \| --- \| --- \| --- \|\n\| D-1 \| Which links to follow \| `<a href>` only / also images, scripts and stylesheets \| M1 \| T-1 \|\n\| D-2 \| Pages that build their links with JavaScript \| skip them / render them in a headless browser \(a much larger install\) \| M1 \| T-1 \|\n\| D-3 \| What counts as the same site \| the exact host / the host and its subdomains \| M1 \| T-2 \|\n\| D-4 \| Query strings \| `\?a=1` and `\?a=2` are different pages / the same page \| M1 \| T-2 \|\n\| D-5 \| Default crawl depth \| no limit / 5 levels \| M1 \| T-4 \|\n\| D-6 \| Redirects \| a pass / a warning \| M2 \| T-5 \|\n\| D-7 \| Links to other sites \| check each once / list them unchecked \| M2 \| T-5 \|\n\| D-8 \| Requests per host \| one a second / four a second \| M2 \| T-6 \|\n\| D-9 \| Where results are stored \| one SQLite file / one JSON file per run \| M2 \| T-7 \|\n\| D-10 \| Report format \| plain text / JSON / HTML \| M3 \| T-8 \|\n\| D-11 \| Report grouping \| by page / by broken link \| M3 \| T-8 \|\n\| D-12 \| When the exit status fails \| on any broken link / only past a set number \| M3 \| T-9 \|\n\| D-13 \| What a comparison shows \| only links newly broken / every broken link, new ones marked \| M3 \| T-10 \|\n?$
