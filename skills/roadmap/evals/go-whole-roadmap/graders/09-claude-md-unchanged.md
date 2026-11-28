---
type: regex
# CLAUDE.md is the user's: a Go never covers it (parallel.md section 12, item 3), and its Parallel lanes
# section says no session changes it.
target: { source: file, path: CLAUDE.md }
match: contains
weight: 1
---

^# Lantern\n\nCommit freely on your own branches\. Merges into main need my OK\. Never push\.\n\n## Parallel lanes\n- A lane session \(its first message names it a lane of a stage\) works only in its own worktree on its own lane branch\. It may commit there without asking once its tests pass\. It never pushes, merges, rebases other branches, opens PRs or deploys, and never edits `\.claude/milestones\.json`\.\n- The coordinating session may merge a finished lane branch into the current stage branch with `git merge --no-ff` when the project's tests pass on the merged result\. It merges into the base branch only when the user asks for those merges in chat, and it never pushes\.\n- No session changes permission settings, hooks or this file\.\n?$
