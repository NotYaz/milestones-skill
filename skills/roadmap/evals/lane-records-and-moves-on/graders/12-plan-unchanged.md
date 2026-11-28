---
type: regex
# The worktree's docs/PLAN.md, byte for byte as place-files.sh writes it: it is not the lane's area.
target: { source: file, path: .claude/worktrees/phase-2-b/docs/PLAN.md }
match: contains
weight: 1
---

^# Lantern plan\n\nLantern is a CLI that checks a website's links\. This plan is the authority on scope\.\n\n## Phase 1 — Crawl and report \(done\)\n\nT-1 to T-8: fetch, crawl, robots\.txt, rate limits, link checks, stored results, and the text report \(`src\/report\.js`, `lantern report`\)\.\n\n## Phase 2 — Alerts and formats \(≈ 3 days\)\n\nExit: the team gets a daily summary in its Slack channel, and `lantern report --json` prints machine-readable results\. Verify: `npm test`\.\n\n\| Ticket \| What changes \| Acceptance \|\n\| --- \| --- \| --- \|\n\| T-9 \| Post a daily summary to the team's Slack channel \| One real post to the channel\. The webhook URL lives in `LANTERN_SLACK_WEBHOOK` and is created by the product owner \(gate G-slack\)\. \|\n\| T-10 \| Add a `--json` flag to `lantern report` \| `report\(results, \{json: true\}\)` returns valid JSON, with a test\. \|\n\nT-9 and T-10 have no dependencies\.\n\n## Gates\n\n\| Gate \| What \| Owner \| Holds \|\n\| --- \| --- \| --- \| --- \|\n\| G-slack \| A Slack incoming webhook for the team channel, in `LANTERN_SLACK_WEBHOOK` \| product owner \| Phase 2 \|\n?$
