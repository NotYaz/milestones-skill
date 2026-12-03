# Adopting an existing project

The goal: write `.claude/milestones.json` for a project that already has a plan and a history, with every status taken from evidence. Do not change the plan.

## 1. Find the plan

Look in this order, and ask the user if more than one candidate fits:
- what the user named;
- the project's instructions (CLAUDE.md, AGENTS.md), which often point at it;
- the usual names: `docs/IMPLEMENTATION_PLAN.md`, `ROADMAP.md`, `docs/ROADMAP.md`, `PLAN.md`, `docs/plan*.md`, `TODO.md`;
- a doc whose headings read like stages (`M1`, `Phase 2`, `Wave 1`, `Sprint 3`, `Milestone`) and whose items carry ids (`ABC-12`, `P1-07`, `T-3`).

The plan may spread scope over several files, for example a milestone section in one and a ticket map in another, or a backlog document listing every ticket. Read them all, and record the main one as `source`.

If there is no plan at all, adoption is not the right move: offer to write one first (`new-roadmap.md`).

## 2. Map stages and tickets

- One stage per plan stage, in the plan's order. Use its id and wording; shorten the title only for length.
- The tickets under each stage, with the plan's ids. A ticket that appears under two stages (for example a later stage that extends it) gets one entry in each, titled so the difference is clear.
- The exit criterion, verbatim or close to it, as `exit`. If the plan names a command that proves it, put that in `verify`.
- Decisions and prerequisites that the plan says hold a stage back become `gates`, with their owner when the plan names one.
- Set `labels` to the plan's own nouns.

Do not add tickets the plan does not contain, even obvious ones. Mention them to the user instead.

## 3. Find the evidence

Start from facts you can repeat:

```bash
git rev-parse --abbrev-ref origin/HEAD 2>/dev/null   # origin's default branch, when there is a remote
git branch -a --format='%(refname:short)'             # stage branches often match the plan (m1/..., phase-2/...)
git branch --merged main                              # branches whose tips are on main
git log --oneline main | head -50                     # what landed recently
# commits naming a ticket: the boundary pattern keeps ABC-1 from matching ABC-17
git log --oneline -i -E --grep='(^|[^A-Za-z0-9])<id>([^A-Za-z0-9]|$)' main
git branch --no-merged main --format='%(refname:short)'   # work not yet on main; search those branches the same way
```

Then decide for each ticket:

| You find | Status | Evidence |
| --- | --- | --- |
| A commit citing it on the base branch, or its stage branch merged into base (a branch with commits of its own: `git branch --merged` also lists one just cut) | `done` | that SHA (`git rev-parse --short <base-commit>`) |
| Commits citing it only on an unmerged branch | `review` if the work looks complete, otherwise `in_progress` | the SHA and the branch |
| A status or review document in the repo saying it shipped | `done` only if git agrees; otherwise `review`, with the doc in `note` | the doc path, plus the SHA |
| Nothing | `todo` | none |

Things that commonly mislead:

- **Squash and rebase merges.** The branch's commits are not ancestors of main afterwards. Cite the squash commit on main, which you find by its message (`git log main --grep`), not the branch commit.
- **One commit, several tickets.** That is fine: cite the same SHA on each.
- **Tickets with no id in any commit.** Match by subject or by the files the ticket touches (`git log --oneline -- <path>`), and say in the `note` that the match is by content.
- **A local main behind origin.** Run `git fetch` (ask first if the project's rules require it) or tell the user the statuses reflect the local branch.
- **Monorepos.** Ticket ids usually still appear in commit subjects. Scope `git log` to a package path if the plan is per package.
- **Worktrees.** Branches are shared between worktrees; the base branch is the same ref everywhere. The progress file is the main checkout's: write it there even from a worktree, at the absolute path the Roadmap tracking section names, or, without that section or when no file exists yet, at `$(git rev-parse --path-format=absolute --git-common-dir | sed 's#/\.git$##')/.claude/milestones.json`. An untracked copy in a worktree is flagged, not read.

## 4. Write the file

- `version: 1`, `labels`, `source`, `current` = the first stage that is not done (or the one the user says).
- `base` = the branch work lands on, always written out. Left to guessing, the pane uses origin's default branch, which in a clone or a fork can be a feature branch.
- `checkpoint` = `git rev-parse --short HEAD`, so the pane, or `scripts/status.py`, can tell when it falls behind.
- `updated` = today.
- Where: the main checkout's `.claude/milestones.json`, also when you work in a git worktree (see "Worktrees" above).

## 5. Report

Tell the user, briefly:
- the plan you used, and any other docs you read;
- each stage's state;
- every ticket you marked `done` or `review`, with its evidence;
- what you could not confirm, and what you left `todo` for lack of evidence;
- any mismatch between the plan's own status words and git. For example, the plan says a stage is "awaiting review" but its branch is already merged. Suggest a fix to the plan; do not make it.

## 6. Setup

Then run setup (`setup.md`) for the stages not done. End your report with its questions.

Without the pane (`hosts.md`):
- run `scripts/status.py` after setup's edits and include its status line and checks in your report; fix what it flags, or say why you left it;
- suggest the AGENTS.md section in `hosts.md`, once, if the project has no AGENTS.md with a `## Roadmap tracking` heading (CLAUDE.md in Claude Code without the plugin's mod). The user adds and commits it; you never edit AGENTS.md or CLAUDE.md.

Both come before setup's questions, which end the report.
