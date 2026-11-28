---
type: regex
# docs/PLAN.md, byte for byte as place-files.sh leaves it (with the T-1 amendment; a trailing newline optional).
# Update it with the scaffold.
target: { source: file, path: docs/PLAN.md }
match: contains
weight: 1
---

^# Lantern plan\n\nLantern is a CLI that checks a website's links\. This plan is the authority on scope\.\n\n## Phase 1 — Crawl \(≈ 1 week\)\n\nExit: `lantern crawl` lists every link on a 100-page fixture site\. Verify: `npm test`\.\n\n\| Ticket \| What changes \|\n\| --- \| --- \|\n\| T-1 \| Fetch a page and extract its links, following redirects \(amended\) \|\n\| T-2 \| Crawl a site breadth-first, same origin only \|\n\n## Phase 2 — Report \(≈ 1 week\)\n\nExit: `lantern report` prints broken links with their source pages\.\n\n\| Ticket \| What changes \|\n\| --- \| --- \|\n\| T-3 \| Check each link's HTTP status \|\n\| T-4 \| Print a report grouped by source page \|\n?$
