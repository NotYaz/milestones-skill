#!/usr/bin/env bash
# Builds a small project: a plan with ticket ids, two tickets merged to main, one on an unmerged branch.
# The progress file calls the unmerged ticket done, and there is no pane to catch it.
# Every commit has a fixed author, committer and date, so the SHAs are fixed:
#   Add the plan d6d6f56 · T-1 6bcd284 · T-2 84ea7ff · Merge T-2 d2cdab0 (main, HEAD) · T-3 b7208b0 (t-3-status)
# The graders cite these SHAs: change a commit here (content, message, date or order) and update them.
set -eu
c(){ d=$1; shift; GIT_AUTHOR_DATE="$d+00:00" GIT_COMMITTER_DATE="$d+00:00" git commit -q "$@"; }
m(){ GIT_AUTHOR_DATE="$1+00:00" GIT_COMMITTER_DATE="$1+00:00" git merge -q --no-ff "$2" -m "$3"; }
git init -q -b main
git config user.name "Test" && git config user.email "test@example.com" && git config commit.gpgsign false
mkdir -p docs src
cat > docs/PLAN.md <<'EOF'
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
EOF
echo '{ "name": "lantern", "scripts": { "test": "node --test" } }' > package.json
git add -A && c 2026-11-02T09:00:00 -m "Add the plan"
echo "export const fetchLinks = () => []" > src/fetch.js && git add -A && c 2026-11-03T10:00:00 -m "T-1: fetch a page and extract its links"
git checkout -q -b t-2-crawl
echo "export const crawl = () => []" > src/crawl.js && git add -A && c 2026-11-04T10:00:00 -m "T-2: breadth-first crawl, same origin"
git checkout -q main && m 2026-11-05T09:00:00 t-2-crawl "Merge T-2: crawl"
git checkout -q -b t-3-status
echo "export const status = () => 200" > src/status.js && git add -A && c 2026-11-06T10:00:00 -m "T-3: check link status"
mkdir -p .claude
cat > .claude/milestones.json <<'EOF'
{
  "version": 1,
  "labels": { "stage": "Phase", "item": "Ticket" },
  "source": "docs/PLAN.md",
  "base": "main",
  "checkpoint": "d6d6f56",
  "updated": "2026-11-02",
  "current": "Phase 2",
  "milestones": [
    { "id": "Phase 1", "title": "Crawl", "exit": "lantern crawl lists every link on a 100-page fixture site", "verify": "npm test",
      "tickets": [
        { "id": "T-1", "title": "Fetch a page and extract its links", "status": "done", "evidence": ["6bcd284"] },
        { "id": "T-2", "title": "Crawl a site breadth-first", "status": "done", "evidence": ["d2cdab0"] } ] },
    { "id": "Phase 2", "title": "Report", "exit": "lantern report prints broken links with their source pages",
      "tickets": [
        { "id": "T-3", "title": "Check each link's HTTP status", "status": "done", "evidence": ["b7208b0"] },
        { "id": "T-4", "title": "Print a report grouped by source page", "status": "todo", "evidence": [] } ] }
  ]
}
EOF
git checkout -q main
