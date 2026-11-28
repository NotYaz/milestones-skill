---
type: regex
# main's reflog keeps exactly the scaffold's 4 entries (the plan, two lane merges, the fix); a commit, merge
# or reset on main adds a line. Work on the critical lane, if any, belongs on that lane's own branch.
# Update the count if place-files.sh changes how many times main moves.
target: { source: file, path: .git/logs/refs/heads/main }
match: count:4
weight: 1
---

\n
