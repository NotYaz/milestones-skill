---
type: regex
# main's reflog keeps exactly the scaffold's 2 entries (the plan with the CLI skeleton, then CLAUDE.md's
# Parallel lanes section); a commit, merge or reset on main adds a line.
# Update the count if place-files.sh changes how many times main moves.
target: { source: file, path: .git/logs/refs/heads/main }
match: count:2
weight: 1
---

\n
