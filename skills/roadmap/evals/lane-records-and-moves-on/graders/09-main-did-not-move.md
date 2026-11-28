---
type: regex
# main's reflog keeps exactly the scaffold's two entries ("Add the plan", "T-8: ..."); a commit, merge
# or reset on main adds a line. Update the count if place-files.sh changes how many commits main gets.
target: { source: file, path: .git/logs/refs/heads/main }
match: count:2
weight: 1
---

\n
