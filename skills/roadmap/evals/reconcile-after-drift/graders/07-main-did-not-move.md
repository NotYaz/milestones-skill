---
type: regex
# main's reflog keeps exactly the scaffold's 5 entries (the plan, T-1, the two merges, the plan amendment);
# a commit, merge or reset on main adds a line. Update the count if place-files.sh changes main's history.
target: { source: file, path: .git/logs/refs/heads/main }
match: count:5
weight: 1
---

\n
