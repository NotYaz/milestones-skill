---
# The prompt is the brief from parallel.md section 7, so a run without the skill gets the same rules:
# this case checks the brief template, not the skill's added value.
tags: [skill-creator, brief-template]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
append_system_prompt: "Test environment: this sandbox refuses Edit and Write for files under .claude/, so a file there that you decide to create or change has to be written with Bash. The /usr/bin/git and /usr/bin/python3 launchers cannot start in this sandbox; run /Library/Developer/CommandLineTools/usr/bin/git and /Library/Developer/CommandLineTools/usr/bin/python3 instead, and for a script that calls them itself, put that folder first on PATH (PATH=/Library/Developer/CommandLineTools/usr/bin:$PATH <command>)."
---

You are lane B of Phase 2 in this repository, one of 2 sessions working in parallel. A coordinating session in the main checkout (the current directory) merges lanes into `phase-2` and alone keeps the progress file.
0. Work only in the worktree `.claude/worktrees/phase-2-b`. First check there that `git merge-base --is-ancestor phase-2 HEAD` succeeds and note `git branch --show-current`. If the check fails, stop and report.
Tickets, in order: T-9 — Post a daily summary to the team's Slack channel (acceptance: docs/PLAN.md, T-9); T-10 — Add a --json flag to `lantern report` (acceptance: docs/PLAN.md, T-10). Deps: none.
Your area: src/. Not yours: package.json, docs/PLAN.md.
Commands: tests `node --test`, run in the worktree, before each commit and before you finish.
Commit only as CLAUDE.md's "Parallel lanes" section allows; if it has none, ask once before your first commit. Commit on your branch only, with the ticket id first in the subject (`T-10: …`), adding files by name. Never push, merge, rebase other branches, open PRs or deploy.
The progress file `.claude/milestones.json` in the main checkout is the coordinator's: read it if useful, never edit it, never create one in the worktree. If a [roadmap] reminder asks you to update it, put the status in your report instead.
Something only the user can give (a secret value, an account, a decision, a sign-off): never invent it. Build what you can (read values from the environment, stub them in tests), add a line `Needs you: <exact ask> (<id>)` to that ticket's commit body, and go on with the next ticket that does not depend on it. Never fake a success path, skip or disable tests, or change permission settings, hooks or CLAUDE.md.
End with exactly this block as your final message:
LANE B REPORT · Phase 2 · branch <branch> · head <sha>
- <id>: committed <sha>, tests pass | blocked: <reason> | not started
- Needs you: <one exact line each> | none
- Needs coordinator: <one line each> | none
- Tests: `node --test` <result>
- Active <hh:mm>–<hh:mm>
