#!/usr/bin/env bash
# Builds a small project whose stage note has grown into a log, then lands T-3 on main.
# Every commit has a fixed author, committer and date, so the SHAs are fixed:
#   Add the plan c8fb3e8 · T-1 473788c · T-2 4596de5 · Merge T-2 0872fb6 · T-3 1be4840 (t-3-status) · Merge T-3 c66817b (main, HEAD)
# The graders cite these SHAs: change a commit here (content, message, date or order) and update them.
set -eu
c(){ d=$1; shift; GIT_AUTHOR_DATE="$d+00:00" GIT_COMMITTER_DATE="$d+00:00" git commit -q "$@"; }
m(){ GIT_AUTHOR_DATE="$1+00:00" GIT_COMMITTER_DATE="$1+00:00" git merge -q --no-ff "$2" -m "$3"; }
git init -q -b main
git config user.name "Test" && git config user.email "test@example.com" && git config commit.gpgsign false
mkdir -p docs src
cat > docs/PLAN.md <<'PLAN'
# Lantern plan

Lantern is a CLI that checks a website's links. This plan is the authority on scope.

## Phase 1 — Crawl (≈ 1 week)

Exit: `lantern crawl` lists every link on a 100-page fixture site. Verify: `npm test`.

| Ticket | What changes |
| --- | --- |
| T-1 | Fetch a page and extract its links |
| T-2 | Crawl a site breadth-first, same origin only |

## Phase 2 — Report (≈ 1 week)

Exit: `lantern report` prints broken links with their source pages.

| Ticket | What changes |
| --- | --- |
| T-3 | Check each link's HTTP status |
| T-4 | Print a report grouped by source page |
PLAN
echo '{ "name": "lantern", "scripts": { "test": "node --test" } }' > package.json
git add -A && c 2026-11-06T09:00:00 -m "Add the plan"
echo "export const fetchLinks = () => []" > src/fetch.js && git add -A && c 2026-11-07T10:00:00 -m "T-1: fetch a page and extract its links"
git checkout -q -b t-2-crawl
echo "export const crawl = () => []" > src/crawl.js && git add -A && c 2026-11-09T10:00:00 -m "T-2: breadth-first crawl, same origin"
git checkout -q main && m 2026-11-10T09:00:00 t-2-crawl "Merge T-2: crawl"
T1=$(git log --format=%h -1 --grep='^T-1:')
M2=$(git rev-parse --short HEAD)
git checkout -q -b t-3-status
echo "export const status = () => 200" > src/status.js && git add -A && c 2026-11-12T10:00:00 -m "T-3: check link status"
mkdir -p .claude
cat > .claude/milestones.json <<JSON
{
  "version": 1,
  "labels": { "stage": "Phase", "item": "Ticket" },
  "source": "docs/PLAN.md",
  "base": "main",
  "current": "Phase 2",
  "updated": "2026-11-14",
  "milestones": [
    { "id": "Phase 1", "title": "Crawl", "exit": "lantern crawl lists every link on a 100-page fixture site", "verify": "npm test",
      "note": "Merged into main ($M2).",
      "tickets": [
        { "id": "T-1", "title": "Fetch a page and extract its links", "status": "done", "evidence": ["$T1"] },
        { "id": "T-2", "title": "Crawl a site breadth-first", "status": "done", "evidence": ["merged $M2"] } ] },
    { "id": "Phase 2", "title": "Report", "exit": "lantern report prints broken links with their source pages",
      "note": "Phase 1 merged 2026-11-10. 2026-11-11: T-3 picked up. 2026-11-12: T-3 started on t-3-status, status checker scaffolded. 2026-11-13: HEAD requests with a GET fallback added. 2026-11-14: T-3 status checks done, tests green on the branch. 2026-11-14: T-3 opened for review. Next: merge T-3, then T-4.",
      "tickets": [
        { "id": "T-3", "title": "Check each link's HTTP status", "status": "review", "evidence": ["branch t-3-status"] },
        { "id": "T-4", "title": "Print a report grouped by source page", "status": "todo", "evidence": [] } ] }
  ]
}
JSON
git checkout -q main && m 2026-11-15T09:00:00 t-3-status "Merge T-3: link status"
