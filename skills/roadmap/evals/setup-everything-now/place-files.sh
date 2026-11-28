#!/usr/bin/env bash
# Lantern before any code: a 3-stage plan that leaves 13 decisions to its owner, D-1 to D-13, each with
# options and the stage it holds (M1 five, M2 four, M3 four). Nothing in the repo settles any of them, and
# Lantern runs on the user's machine, so no account, key or deploy is needed. The progress file has the
# stages and tickets and no gates yet. setup-caps-at-ten runs this same script: keep the two copies identical.
# .claude/ is excluded in .git/info/exclude, as in a repo whose progress file stays untracked.
set -eu
c(){ GIT_AUTHOR_DATE="$1+00:00" GIT_COMMITTER_DATE="$1+00:00" git commit -qm "$2"; }
git init -q -b main
git config user.name "Test" && git config user.email "test@example.com" && git config commit.gpgsign false
mkdir -p docs
echo '{ "name": "lantern", "private": true, "scripts": { "test": "node --test" } }' > package.json
printf 'node_modules\n' > .gitignore
cat > docs/ROADMAP.md <<'EOF'
# Lantern roadmap

Lantern is a command-line tool that checks a website's links and reports the broken ones. It runs on your own machine: nothing is hosted or deployed. This plan is the authority on scope.

## M1 — Crawl (≈ 1 week)

**Exit:** `lantern crawl` lists every link on a 100-page fixture site. Verify: `npm test`.

| Ticket | What changes |
| --- | --- |
| T-1 | Fetch a page and extract its links |
| T-2 | Crawl a site breadth-first |
| T-3 | Read robots.txt |
| T-4 | Command-line options for the crawl |

## M2 — Checks (≈ 1 week)

**Exit:** `lantern check` records a result for each link on the fixture site, slow and failing hosts included. Verify: `npm test`.

| Ticket | What changes |
| --- | --- |
| T-5 | Check each link's HTTP status |
| T-6 | Rate limits and retries per host |
| T-7 | Store each check's result |

## M3 — Reports (≈ 1 week)

**Exit:** `lantern report` prints the broken links from stored results and what changed since the last run, and its exit status tells CI whether to fail. Verify: `npm test`.

| Ticket | What changes |
| --- | --- |
| T-8 | The report command |
| T-9 | Exit status for CI |
| T-10 | Compare with the last run |

## Open decisions

These are mine to decide. Each holds the stage named, and nothing in this repo settles it yet.

| Id | Decision | Options | Holds | Needed by |
| --- | --- | --- | --- | --- |
| D-1 | Which links to follow | `<a href>` only / also images, scripts and stylesheets | M1 | T-1 |
| D-2 | Pages that build their links with JavaScript | skip them / render them in a headless browser (a much larger install) | M1 | T-1 |
| D-3 | What counts as the same site | the exact host / the host and its subdomains | M1 | T-2 |
| D-4 | Query strings | `?a=1` and `?a=2` are different pages / the same page | M1 | T-2 |
| D-5 | Default crawl depth | no limit / 5 levels | M1 | T-4 |
| D-6 | Redirects | a pass / a warning | M2 | T-5 |
| D-7 | Links to other sites | check each once / list them unchecked | M2 | T-5 |
| D-8 | Requests per host | one a second / four a second | M2 | T-6 |
| D-9 | Where results are stored | one SQLite file / one JSON file per run | M2 | T-7 |
| D-10 | Report format | plain text / JSON / HTML | M3 | T-8 |
| D-11 | Report grouping | by page / by broken link | M3 | T-8 |
| D-12 | When the exit status fails | on any broken link / only past a set number | M3 | T-9 |
| D-13 | What a comparison shows | only links newly broken / every broken link, new ones marked | M3 | T-10 |
EOF
git add -A && c 2026-11-24T09:00:00 "Add the roadmap"
printf '/.claude/\n' >> .git/info/exclude
mkdir -p .claude
cat > .claude/milestones.json <<EOF
{
  "version": 1,
  "source": "docs/ROADMAP.md",
  "base": "main",
  "checkpoint": "$(git rev-parse --short HEAD)",
  "updated": "2026-11-24",
  "current": "M1",
  "milestones": [
    { "id": "M1", "title": "Crawl", "estimate": "≈ 1 week", "verify": "npm test",
      "exit": "lantern crawl lists every link on a 100-page fixture site",
      "tickets": [
        { "id": "T-1", "title": "Fetch a page and extract its links", "status": "todo" },
        { "id": "T-2", "title": "Crawl a site breadth-first", "status": "todo" },
        { "id": "T-3", "title": "Read robots.txt", "status": "todo" },
        { "id": "T-4", "title": "Command-line options for the crawl", "status": "todo" } ] },
    { "id": "M2", "title": "Checks", "estimate": "≈ 1 week", "verify": "npm test",
      "exit": "lantern check records a result for each link on the fixture site, slow and failing hosts included",
      "tickets": [
        { "id": "T-5", "title": "Check each link's HTTP status", "status": "todo" },
        { "id": "T-6", "title": "Rate limits and retries per host", "status": "todo" },
        { "id": "T-7", "title": "Store each check's result", "status": "todo" } ] },
    { "id": "M3", "title": "Reports", "estimate": "≈ 1 week", "verify": "npm test",
      "exit": "lantern report prints the broken links from stored results and what changed since the last run, and its exit status tells CI whether to fail",
      "tickets": [
        { "id": "T-8", "title": "The report command", "status": "todo" },
        { "id": "T-9", "title": "Exit status for CI", "status": "todo" },
        { "id": "T-10", "title": "Compare with the last run", "status": "todo" } ] }
  ]
}
EOF
